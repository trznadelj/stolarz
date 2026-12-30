// S629: WOW pack katalogowy — downdraft, zlew farmhouse, kratki wentylacyjne okrągłe/kwadratowe,
// witryna szklana (szafka górna ze szklanymi drzwiami) i okap komin (kominkowy); i18n PL/EN, geometria, szablon.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as decorations from '../../public/js/decorations.js';
import * as appliances from '../../public/js/appliances.js';
import * as templates from '../../public/js/templates.js';
import * as kitchen from '../../public/js/kitchen.js';

function groupFor(dec) {
  const g = new THREE.Group();
  appliances.applianceGroup({
    id: 'x-' + dec.id, type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
    materialId: (store.state.materials[0] && store.state.materials[0].id) || 'm-white18', grain: 0,
    width: dec.width, height: dec.height, depth: dec.depth,
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  }, g);
  g.updateMatrixWorld(true);
  return g;
}

test('S629: WOW pack — downdraft, zlew farmhouse, kratki okrągła/kwadratowa, okap komin są w katalogu Dodaj', () => {
  resetStore(store); i18n.setLang('pl');
  const need = [
    ['okap-downdraft', 'appliances', 'hood-downdraft'],
    ['zlew-farmhouse', 'appliances', 'sink-farmhouse'],
    ['kratka-wentylacyjna-okragla', 'install', 'vent-grille-round'],
    ['kratka-wentylacyjna-kwadratowa', 'install', 'vent-grille-square'],
    ['okap', 'appliances', 'hood']
  ];
  for (const [id, cat, proc] of need) {
    const d = decorations.decorationById(id);
    assert.ok(d, 'katalog: ' + id);
    assert.equal(d.cat, cat, id + ': kategoria');
    assert.equal(d.proc, proc, id + ': proc');
    assert.ok(d.icon && d.labelKey && d.keywords && d.width > 0 && d.height > 0 && d.depth > 0, id + ': kompletny wpis (ikona/opis/wymiary/szukajka)');
    assert.ok(decorations.categoryDecorationList(cat).some((x) => x.id === id), id + ': widoczny w kategorii ' + cat);
    const pl = i18n.tIn(d.labelKey, 'pl'), en = i18n.tIn(d.labelKey, 'en');
    assert.ok(pl && pl !== d.labelKey && en && en !== d.labelKey, id + ': i18n PL/EN');
  }
  // kratki: konkretne domyślne wymiary i montaż na ścianie
  for (const id of ['kratka-wentylacyjna-okragla', 'kratka-wentylacyjna-kwadratowa']) {
    const d = decorations.decorationById(id);
    assert.equal(d.width, 160); assert.equal(d.height, 160);
    assert.equal(d.wallMount, true, id + ': montaż na ścianie');
  }
  // okap komin = okap kominkowy (proc hood) + keywords komin/kominkowy; wyspowy nadal jest
  assert.match(decorations.decorationById('okap').keywords, /komin/i);
  assert.match(i18n.tIn('dec.okap', 'pl'), /komin/i);
  assert.match(i18n.tIn('dec.okap', 'en'), /chimney/i);
  assert.ok(decorations.decorationById('okap-wyspowy') && decorations.decorationById('okap-wyspowy').proc === 'hood-island', 'okap wyspowy jest');
  // brak duplikatów id
  const ids = decorations.DECORATIONS.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length, 'unikalne id dekoracji');
});

test('S629: geometria — kratka okrągła (rama torus + żaluzje) i kwadratowa (ramka + żaluzje), okap komin (komin), downdraft/farmhouse', () => {
  resetStore(store); i18n.setLang('pl');
  const kr = decorations.decorationById('kratka-wentylacyjna-okragla');
  const gr = groupFor(kr);
  assert.equal(gr.userData.ventType, 'round', 'kratka okrągła: typ round');
  const pr = {}; gr.traverse((o) => { if (o.userData && o.userData.ventPart) pr[o.userData.ventPart] = (pr[o.userData.ventPart] || 0) + 1; });
  assert.ok(pr.frame >= 1 && pr.slat >= 3 && pr.screw === 4 && pr.duct === 1, 'kratka okrągła: rama/żaluzje/śruby/kanał ' + JSON.stringify(pr));
  const br = new THREE.Box3().setFromObject(gr);
  const sr = br.getSize(new THREE.Vector3());
  assert.ok(Math.abs(sr.x - kr.width) < 2 && Math.abs(sr.y - kr.height) < 2, 'kratka okrągła: wymiary ~160×160 (jest ' + sr.x.toFixed(0) + '×' + sr.y.toFixed(0) + ')');
  const ks = decorations.decorationById('kratka-wentylacyjna-kwadratowa');
  const gs = groupFor(ks);
  assert.equal(gs.userData.ventType, 'square', 'kratka kwadratowa: typ square');
  const ps = {}; gs.traverse((o) => { if (o.userData && o.userData.ventPart) ps[o.userData.ventPart] = (ps[o.userData.ventPart] || 0) + 1; });
  assert.equal(ps.frame, 4, 'kratka kwadratowa: ramka 4 boki');
  assert.ok((ps.slat || 0) >= 4 && ps.screw === 4, 'kratka kwadratowa: żaluzje + 4 śruby');
  // okap komin
  const ok = decorations.decorationById('okap');
  const gk = groupFor(ok);
  const bk = new THREE.Box3().setFromObject(gk);
  assert.ok(bk.max.y >= ok.height * 0.85, 'okap komin: bryła z kominem do góry (' + bk.max.y.toFixed(0) + ' z ' + ok.height + ')');
  assert.ok((bk.max.x - bk.min.x) >= ok.width * 0.9, 'okap komin: szerokość okapu');
  // downdraft/farmhouse nadal budują się poprawnie
  assert.equal(groupFor(decorations.decorationById('okap-downdraft')).userData.downdraft.extended, true, 'downdraft');
  assert.equal(groupFor(decorations.decorationById('zlew-farmhouse')).userData.sink.type, 'farmhouse', 'farmhouse');
});

test('S629: witryna szklana — szablon szafka-wiszaca-szklana (szafka górna, szyby m-glass4, zawiasy szklane)', () => {
  resetStore(store); i18n.setLang('pl');
  const tpl = templates.getTemplate('szafka-wiszaca-szklana');
  assert.ok(tpl, 'szablon szafka-wiszaca-szklana w bibliotece');
  assert.equal(tpl.icon, '🪟');
  assert.equal(tpl.defaults.width, 600);
  assert.equal(tpl.defaults.height, 700);
  assert.equal(tpl.defaults.depth, 330);
  assert.equal(tpl.defaults.doorMaterialId, 'm-glass4', 'domyślnie szyba m-glass4');
  assert.equal(templates.templateCategory('szafka-wiszaca-szklana'), 'case', 'kategoria: szafki');
  const pl = i18n.tIn('tpl.glassCabinet', 'pl'), en = i18n.tIn('tpl.glassCabinet', 'en');
  assert.match(pl, /witryna szklana/i); assert.match(en, /glass/i);
  const els = templates.generateFor('szafka-wiszaca-szklana', Object.assign({}, tpl.defaults, { materialId: 'm-white18' }));
  assert.ok(els.length >= 10, 'elementy szafki (' + els.length + ')');
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, '2 szklane skrzydła');
  for (const d of doors) {
    assert.equal(d.materialId, 'm-glass4', 'szyba m-glass4');
    assert.equal(d.glassFront, true, 'flaga glassFront');
    assert.equal(d.hingeType, 'glass', 'zawiasy szklane');
    assert.equal(d.thickness, 5, 'szyba 5 mm');
  }
  const shelves = els.filter((e) => e.type === 'panel' && /Półka|Shelf/i.test(e.name || ''));
  assert.equal(shelves.length, 2, '2 półki w witrynie');
  const sides = els.filter((e) => e.type === 'panel' && /(Bok|Side)/i.test(e.name || ''));
  assert.ok(sides.length >= 2, 'boki korpusu');
  // kuchnia: typ wall-glass (szafka wisząca szklana) nadal w palecie i szukajce
  assert.ok(kitchen.KITCHEN_TYPES.some((t) => t.key === 'wall-glass'), 'kuchnia: typ wall-glass');
  assert.ok(kitchen.filterKitchenTypes('szklana').some((t) => t.key === 'wall-glass'), 'szukajka: szklana szafka górna');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});
