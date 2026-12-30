// S337: poprawki UI z testu "Szafka z płyt" (S335):
// szczegóły pojedynczego elementu, pary płyt na liście łączników, filtr X-ray,
// kotwica płyty Półka bez bolców (bbox 582 -> 564) i wyjaśnienie par w BOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import * as scene from '../../public/js/scene.js';
import * as bom from '../../public/js/bom.js';
import * as connectors from '../../public/js/connectors.js';
import { furnitureTarget, targetBox, elementBox } from '../../public/js/furniture-detail-model.js';
import { xrayConnFactor, XRAY_CONN_DIM } from '../../public/js/scene-connector-helpers.js';
import { bodyBox } from '../../public/js/scene-mesh-helpers.js';
import { resetStore, resetStorage } from './helpers.mjs';
import * as THREE from 'three';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S337: szczegóły elementu dostępne bez groupId (pasek zaznaczenia, menu kontekstowe, tytuł/sekcje)', () => {
  const bar = read('public/js/sel-toolbar.js');
  assert.doesNotMatch(bar, /toggle\('hidden',\s*!el\.groupId\)/, 'przycisk szczegółów nie jest ukrywany brakiem groupId');
  assert.match(bar, /dbtn\.classList\.toggle\('hidden', isConn\)/, 'ukryty tylko dla łączników (bez bryły do podglądu)');
  const app = readAppSrc();
  assert.match(app, /fd\.btnElement/, 'menu kontekstowe pojedynczego elementu ma Szczegóły');
  assert.match(app, /\['panel', 'door', 'drawer', 'frame'\]\.indexOf\(el\.type\) >= 0\) \{\s*\/\/ S337/, 'gałąź menu dla pojedynczego elementu');
  const fd = read('public/js/furniture-detail.js');
  assert.match(fd, /target\.isGroup \? 'fd\.title' : 'fd\.titleElement'/, 'tytuł zależny od grupy/elementu');
  assert.match(fd, /target\.isGroup \? 'fd\.parts' : 'fd\.partsSingle'/, 'nagłówek sekcji elementów');
  assert.match(fd, /bom\.fittingsList\(scope\)/, 'sekcja okuć w szczegółach');
  const html = read('public/index.html');
  assert.match(fd, /partsWrap && partsWrap\.parentElement/, 'nagłówek części znajdowany przez opakowanie');
  assert.match(html, /id="fd-fittings-table"/, 'tabela okuć w oknie szczegółów');
  assert.equal((html.match(/<details class="fd-sec" open>/g) || []).length, 3, 'nadal 3 sekcje otwarte domyślnie');
  // model celu: pojedyncza płyta (bez grupy) daje cel z jednym członkiem
  resetStore(store); resetStorage(); i18n.setLang('pl');
  const p = store.newPanel({ name: 'Półka' });
  store.state.elements.push(p);
  const single = furnitureTarget(store.state.elements, store.state.groups, p.id);
  assert.ok(single && single.isGroup === false && single.members.length === 1 && single.members[0].id === p.id, 'cel pojedynczego elementu');
  const b = targetBox(single.members);
  assert.equal(Math.round(b.size.x), 600, 'gabaryt pojedynczej płyty');
  // i18n parytet
  for (const k of ['fd.titleElement', 'fd.btnElement', 'fd.partsSingle', 'fd.fittingsList', 'fd.noFittings']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'klucz ' + k + ' PL/EN');
  }
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S337: lista łączników w grupie pokazuje parę płyt i liczbę punktów (22 mimośrody rozróżnialne)', () => {
  const els = [
    { id: 'a', type: 'panel', name: 'Bok lewy' },
    { id: 'b', type: 'panel', name: 'Dół' },
    { id: 'c', type: 'panel', name: 'Góra' },
    { id: 'k1', type: 'eccentric', name: 'Mimośród Ø15×34', panelIds: ['a', 'b'] },
    { id: 'k2', type: 'eccentric', name: 'Mimośród Ø15×34', panelIds: ['b', 'a'] },
    { id: 'k3', type: 'eccentric', name: 'Mimośród Ø15×34', panelIds: ['a', 'c'] },
    { id: 'k4', type: 'eccentric', name: 'Mimośród Ø15×34', panelIds: [] }
  ];
  assert.equal(connectors.connectorPairKey(els[3]), connectors.connectorPairKey(els[4]), 'kolejność płyt nie zmienia klucza pary');
  assert.notEqual(connectors.connectorPairKey(els[3]), connectors.connectorPairKey(els[5]), 'różne pary = różne klucze');
  assert.equal(connectors.connectorPairLabel(els[3], els), 'Bok lewy ↔ Dół');
  assert.equal(connectors.connectorPairLabel(els[4], els), 'Dół ↔ Bok lewy');
  assert.equal(connectors.connectorPairLabel(els[6], els), '');
  const src = read('public/js/props.js');
  assert.match(src, /connectorPairKey, connectorPairLabel/, 'props importuje helpery par');
  assert.match(src, /memberLabel\(m\)/, 'etykiety pozycji listy elementów');
  assert.match(src, /t\('c\.pairPts'\)/, 'liczba punktów na styku');
  assert.equal(i18n.tIn('c.pairPts', 'pl'), '{n} pkt');
  assert.equal(i18n.tIn('c.pairPts', 'en'), '{n} pts');
});

test('S337: X-ray — filtr/wyróżnienie łączników ( wszystkie / wybrane / typ )', () => {
  const sel = new Set(['k1']);
  const ecc = { id: 'k1', type: 'eccentric' };
  const ecc2 = { id: 'k2', type: 'eccentric' };
  const conf = { id: 'k3', type: 'confirmat' };
  assert.equal(xrayConnFactor('all', ecc, new Set()), 1, 'all bez zaznaczenia = pełna jasność');
  assert.equal(xrayConnFactor('all', ecc, sel), 1, 'wybrany łącznik wyróżniony');
  assert.equal(xrayConnFactor('all', ecc2, sel), XRAY_CONN_DIM, 'pozostałe przygaszone przy zaznaczonym łączniku');
  assert.equal(xrayConnFactor('eccentric', ecc, new Set()), 1, 'filtr typu: mimośród jasny');
  assert.equal(xrayConnFactor('eccentric', conf, new Set()), XRAY_CONN_DIM, 'filtr typu: inne przygaszone');
  assert.equal(xrayConnFactor('selected', ecc, sel), 1, 'tylko wybrane: wybrany jasny');
  assert.equal(xrayConnFactor('selected', ecc2, sel), XRAY_CONN_DIM, 'tylko wybrane: reszta przygaszona');
  assert.equal(xrayConnFactor('bogus', ecc, new Set()), 1, 'nieznany tryb = all');
  assert.equal(scene.getXrayConnFilter(), 'all');
  scene.setXrayConnFilter('eccentric');
  assert.equal(scene.getXrayConnFilter(), 'eccentric');
  scene.setXrayConnFilter('nope');
  assert.equal(scene.getXrayConnFilter(), 'all');
  const sc = read('public/js/scene.js');
  assert.match(sc, /export function setXrayConnFilter\(mode\)/, 'scene eksportuje setter filtra');
  assert.match(read('public/js/scene-connector-helpers.js'), /xrayConnFactor\(xrayConnFilterMode, el, sel\)/, 'helper używa wspólnego xrayConnFactor');
  assert.match(sc, /applyXrayConnHighlightImpl\(connectionMeshes, store, isConnType, vrMode\)/, 'wywołanie w updateConnectionVisibility');
  assert.match(read('public/js/scene-connector-helpers.js'), /export function applyXrayConnHighlightImpl/, 'logika przygaszania w helperze');
  const html = read('public/index.html');
  assert.match(html, /id="xray-conn-filter"/, 'select filtra w menu Widok');
  for (const v of ['all', 'selected', 'eccentric', 'confirmat', 'through']) assert.ok(html.includes('value="' + v + '"'), 'opcja ' + v);
  assert.match(readAppSrc(), /scene\.setXrayConnFilter\(xrayConnSel\.value\)/, 'app wiąże select');
  assert.match(read('public/style.css'), /\.xray-conn-filter/, 'CSS filtra');
  for (const k of ['xray.filter', 'xray.filter.all', 'xray.filter.selected', 'xray.filter.eccentric', 'xray.filter.confirmat', 'xray.filter.through']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'klucz ' + k + ' PL/EN');
  }
});

test('S337: kotwica płyty Półka nie liczy bolców podpółkowych (bbox 564, nie 582) — koniec kolizji z bokiem', () => {
  resetStore(store);
  const shelf = {
    id: 'polka1', type: 'panel', name: 'Półka', width: 564, height: 500, thickness: 18, materialId: 'm-sonoma18',
    transform: { x: 100, y: 200, z: 100, rx: Math.PI / 2, ry: 0, rz: 0 },
    edgeBanding: { top: true, bottom: true, left: false, right: false }
  };
  const side = {
    id: 'bokp1', type: 'panel', name: 'Bok prawy', width: 500, height: 720, thickness: 18, materialId: 'm-sonoma18',
    transform: { x: 291, y: 360, z: 0, rx: 0, ry: Math.PI / 2, rz: 0 },
    edgeBanding: { top: false, bottom: false, left: false, right: false }
  };
  store.state.elements.push(shelf, side);
  for (const el of [shelf, side]) {
    const g = scene.elementGroup(el);
    scene.elementGroups.set(el.id, g);
    g.updateMatrixWorld(true);
  }
  // Bolce nadal są w scenie (funkcja isShelfPanel działa), ale nie wchodzą do bryły/kotwicy.
  let pinCount = 0;
  scene.elementGroups.get(shelf.id).traverse((o) => { if (o.userData && o.userData.isShelfPin) pinCount++; });
  assert.ok(pinCount > 0, 'bolce podpółkowe nadal generowane w 3D');
  const bb = bodyBox(scene.elementGroups.get(shelf.id));
  const size = bb.getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.x - 564) < 1e-6, 'bryła płyty ma 564 mm (nie 582): ' + size.x);
  const a = scene.elementAnchor(shelf.id);
  assert.ok(a && Math.abs(a.offset.x - 282) < 1e-6, 'offset X kotwicy = połowa szerokości (282), nie 291: ' + (a && a.offset.x));
  // Pole X = -282 ustawia lewy narożnik bryły na -282; prawy koniec 282 — styk z bokiem, bez wnikania.
  const newCenterX = -282 + a.offset.x;
  const maxX = newCenterX + 282;
  assert.ok(Math.abs(maxX - 282) < 1e-6, 'prawy koniec płyty = 282, brak kolizji z bokiem: ' + maxX);
});

test('S337: BOM rozdziela pary łączeń na łączniki i zawiasy (dialog 11 styków vs BOM 12 par)', () => {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  templates.applyTemplate('szafka', { width: 800, height: 720, depth: 560, shelfCount: 1, doors: 1, drawers: 0, topOverlap: 'top', connectionTop: 'eccentric', connectionBottom: 'confirmat' });
  const s = bom.bomSummary();
  assert.equal(s.hingePairs, 1, 'BOM liczy parę zawiasów');
  assert.equal(s.connectorPairs, s.pairs - 1, 'liczba par łączników = pary - zawiasy');
  const html = bom.bomKpisHTML();
  assert.ok(html.includes(i18n.t('bom.kpi.pairsBreak').replace('{conn}', String(s.connectorPairs)).replace('{hinge}', String(s.hingePairs))), 'KPI pokazuje rozbicie par: łączniki + zawiasy');
  assert.match(read('public/js/connections.js'), /styków \(par płyt do połączenia\)/, 'dialog łączenia mówi o parach płyt');
  assert.ok(i18n.tIn('bom.kpi.pairsBreak', 'pl').includes('{conn}') && i18n.tIn('bom.kpi.pairsBreak', 'en').includes('{hinge}'), 'klucz rozbicia PL/EN');
  // bez drzwi nie ma zawiasów i nie ma dopisku
  resetStore(store); resetStorage();
  templates.applyTemplate('szafka', { width: 800, height: 720, depth: 560, shelfCount: 1, doors: 0, drawers: 0, topOverlap: 'top', connectionTop: 'eccentric', connectionBottom: 'confirmat' });
  const s2 = bom.bomSummary();
  assert.equal(s2.hingePairs, 0);
  assert.equal(s2.connectorPairs, s2.pairs);
  assert.ok(!bom.bomKpisHTML().includes('łączn.'), 'bez zawiasów brak dopisku');
});
