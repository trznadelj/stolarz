// S468 (persona Stolarz po S467):
// 1) pełny BOM okuć w podglądzie kreatora „Szafka z płyt” (kołki, bolce, typ/rozmiar zawiasu i mimośrodu, uchwyty, cokół/plecy);
// 2) legenda liczb: elementy mebla / okucia (szt.) / łączniki (nie pary) / elementy zestawu — spójne opisy w UI i BOM;
// 3) gabaryty na modelu bez ozdobnych pasków okleiny (901/801/419 → 900/800/418: 800 to korpus, +18 to front).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStorage, resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as qc from '../../public/js/quick-cabinet.js';
import * as bom from '../../public/js/bom.js';
import { visualBox } from '../../public/js/scene-mesh-helpers.js';
import { solidBox } from '../../public/js/scene-dims.js';
import { targetBox } from '../../public/js/furniture-detail-model.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
function fresh() { resetStore(store); resetStorage(); i18n.setLang('pl'); store.setRoom({ width: 4000, height: 2500, depth: 3500 }); }
const FIX = { width: 900, height: 800, depth: 400, thickness: 18, shelves: 3, doors: 2, plinth: 100, back: 'hdf', connTop: 'eccentric', connBottom: 'eccentric' };

test('S468 (1): kreator „Szafka z płyt” — podgląd ma pełny BOM okuć (kołki, bolce, typ/rozmiar zawiasu i mimośrodu, uchwyty)', () => {
  fresh();
  const pv = qc.quickCabinetPreview(FIX);
  assert.ok(/płyt: 9/.test(pv.main) && /drzwi: 2/.test(pv.main) && /łączników: 8/.test(pv.main) && /zawiasów: 4/.test(pv.main), 'podsumowanie: ' + pv.main);
  assert.ok(pv.parts.includes('półki 3 × 864 × 386'), 'półki w podglądzie: ' + pv.parts);
  assert.ok(pv.parts.includes('cokół 864 × 100 × 18'), 'cokół w podglądzie');
  assert.ok(pv.parts.includes('plecy HDF 4 mm'), 'plecy w podglądzie');
  const keys = pv.fittings.map((r) => r.key);
  assert.deepEqual(keys, ['eccentric', 'dowel', 'shelfPin', 'hinge', 'handle'], 'wszystkie pozycje okuć: ' + keys.join(','));
  const byKey = Object.fromEntries(pv.fittings.map((r) => [r.key, r]));
  assert.equal(byKey.eccentric.qty, 8, 'mimośród 8 szt.');
  assert.ok(byKey.eccentric.text.includes('Mimośród Ø15×34: 8 szt.'), 'mimośród z rozmiarem: ' + byKey.eccentric.text);
  assert.ok(byKey.dowel.text.includes('Kołek meblowy Ø8×30: 16 szt.') && byKey.dowel.text.includes('po 2 na mimośród'), 'kołki: ' + byKey.dowel.text);
  assert.ok(byKey.shelfPin.text.includes('Bolec podpółkowy: 12 szt.') && byKey.shelfPin.text.includes('po 4 na półkę'), 'bolce podpółkowe: ' + byKey.shelfPin.text);
  assert.ok(byKey.hinge.text.includes('Zawias Blum Clip top 110°: 4 szt.') && byKey.hinge.text.includes('2 + 2 — po 2 na skrzydło'), 'zawias z typem i uzasadnieniem: ' + byKey.hinge.text);
  assert.ok(byKey.handle.text.includes('Uchwyt łukowy czarny 128 mm: 2 szt.'), 'uchwyt (bez podwojonego „Uchwyt”): ' + byKey.handle.text);
  assert.equal(byKey.handle.text.startsWith('Uchwyt Uchwyt'), false, 'brak duplikatu słowa Uchwyt');
  assert.ok(pv.fittingsText.includes(' · '), 'linia podglądu łączy pozycje');
  assert.ok(pv.hwTitle && pv.note && pv.note.includes('BOM'), 'nagłówek + notka o pełnym BOM: ' + pv.note);
  // po zbudowaniu BOM ma te same pozycje (zgodność podgląd ↔ Lista części)
  const built = qc.buildQuickCabinet(FIX);
  const gid = store.newId('g'); built.elements.forEach((e) => { e.groupId = gid; });
  store.state.elements = built.elements;
  store.state.groups = [{ id: gid, name: 'Szafka z płyt', memberIds: built.elements.map((e) => e.id), assembly: { kind: 'mebel-generyczny', params: {} } }];
  const b = bom.computeBOM();
  assert.equal(b.hardware.shelfPin, 12, 'BOM: bolce podpółkowe 12 (3 półki × 4)');
  assert.equal(b.hardware.dowel, 16, 'BOM: kołki 16 (2 na mimośród)');
  assert.equal(b.hardware.eccentric, 8, 'BOM: mimośród 8');
  assert.equal(b.hardware.hinge, 4, 'BOM: zawiasy 4');
  const fl = bom.fittingsList();
  for (const k of ['eccentric', 'dowel', 'shelfPin', 'hinge', 'handle']) assert.ok(fl.some((r) => r.key === k), 'fittingsList ma pozycję ' + k);
  const fh = bom.bomFittingsHTML();
  assert.ok(/Mimośród Ø15 × 34 mm/.test(fh.replace(/\s+/g, ' ')), 'BOM HTML: mimośród z rozmiarem');
  assert.ok(/Zawias Blum Clip top 110°/.test(fh), 'BOM HTML: typ zawiasu');
  // wariant z plecami z płyty → konfirmaty w podglądzie; bez półek → brak bolców
  fresh();
  const pv2 = qc.quickCabinetPreview({ width: 600, height: 720, depth: 500, shelves: 0, doors: 2, plinth: 0, back: 'board', connTop: 'eccentric', connBottom: 'confirmat' });
  const k2 = pv2.fittings.map((r) => r.key);
  assert.ok(k2.includes('confirmat') && k2.includes('eccentric'), 'konfirmaty i mimośród w podglądzie: ' + k2.join(','));
  assert.equal(k2.includes('shelfPin'), false, '0 półek → brak bolców podpółkowych');
  assert.ok(pv2.parts.includes('cokół —') && pv2.parts.includes('plecy płyta T'), 'cokół/plecy: — / płyta T');
  // i18n PL/EN
  for (const k of ['qc.hw.listTitle', 'qc.hw.confirmat', 'qc.hw.eccentric', 'qc.hw.through', 'qc.hw.dowel', 'qc.hw.shelfPin', 'qc.hw.hinge', 'qc.hw.hingePerDoor', 'qc.hw.handle', 'qc.prevNote']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'i18n ' + k);
  }
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});

test('S468 (2): legenda liczb — elementy mebla vs okucia (szt.) vs łączniki (nie pary) vs elementy zestawu', () => {
  fresh();
  const built = qc.buildQuickCabinet(FIX);
  const gid = store.newId('g'); built.elements.forEach((e) => { e.groupId = gid; });
  store.state.elements = built.elements;
  store.state.groups = [{ id: gid, name: 'Szafka z płyt', memberIds: built.elements.map((e) => e.id), assembly: { kind: 'mebel-generyczny', params: {} } }];
  const solids = built.elements.filter((e) => ['panel', 'door', 'drawer', 'frame'].indexOf(e.type) >= 0).length;
  const conns = built.elements.filter((e) => ['confirmat', 'eccentric', 'through'].indexOf(e.type) >= 0).length;
  const b = bom.computeBOM();
  let hwSum = Object.keys(b.hardware).reduce((s, k) => s + (Number(b.hardware[k]) || 0), 0);
  hwSum += (b.handles || []).reduce((s, x) => s + (Number(x[1]) || 0), 0);
  const s = bom.bomSummary();
  assert.equal(solids, 11, 'ELEMENTY (badge / BOM Płyty): 11 = 9 płyt + 2 drzwi');
  assert.equal(conns, 8, 'łączniki w zestawie: 8 (lista Połączenia w panelu)');
  assert.equal(built.elements.length, 19, 'Elementy zestawu w panelu: 19 = 11 + 8 łączników');
  assert.equal(hwSum, 42, 'OKUCIA (badge / BOM): 42 sztuki = 8 mimośrodów + 16 kołków + 12 bolców + 4 zawiasy + 2 uchwyty');
  assert.equal(s.parts, 11, 'BOM KPI Płyty = 11 elementów mebla');
  assert.equal(s.fitQty, 42, 'BOM KPI Okucia = 42 szt.');
  assert.equal(s.pairs, 6, 'BOM Łączenia = 6 par (4 pary łączników + 2 pary zawiasów) — NIE 8 łączników');
  assert.equal(s.connectorPairs, 4); assert.equal(s.hingePairs, 2);
  // opisy/etykiety w UI (tooltipy + rozkład w panelu zestawu)
  const H = read('public/index.html');
  for (const k of ['side.elementsTitle', 'side.hardwareTitle', 'bom.tab.partsTitle', 'bom.tab.fittingsTitle', 'bom.tab.jointsTitle', 'bom.tab.priceTitle']) {
    assert.ok(H.includes('data-i18n-title="' + k + '"'), 'index.html: tooltip ' + k);
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'i18n ' + k);
  }
  assert.ok(/bez łączników/.test(i18n.tIn('side.elementsTitle', 'pl')), 'ELEMENTY: bez łączników i okuć');
  assert.ok(/łączna liczba sztuk/.test(i18n.tIn('side.hardwareTitle', 'pl')), 'OKUCIA: łączna liczba sztuk');
  assert.ok(/par/.test(i18n.tIn('bom.tab.jointsTitle', 'pl')), 'Łączenia: pary');
  const P = read('public/js/props.js');
  assert.ok(P.includes('p.partsBreak'), 'panel zestawu: rozkład elementów');
  assert.ok(P.includes("t('c.listBreak')"), 'lista połączeń: dopisek „liczba łączników”');
  const brk = i18n.t('p.partsBreak').replace('{parts}', String(solids)).replace('{conn}', String(conns));
  assert.equal(brk, '11 płyt/frontów + 8 łączników', 'rozkład elementów zestawu PL');
  assert.equal(i18n.tIn('c.listBreak', 'pl'), 'liczba łączników');
  assert.equal(i18n.tIn('c.listBreak', 'en'), 'connector count');
  // KPI BOM mają tooltipy z definicją liczby
  const kpi = bom.bomKpisHTML();
  assert.ok(kpi.includes(i18n.t('bom.kpi.partsTitle')) && kpi.includes(i18n.t('bom.kpi.fittingsTitle')) && kpi.includes(i18n.t('bom.kpi.jointsTitle')), 'KPI: tooltipy liczb');
  assert.ok(kpi.includes(i18n.t('bom.kpi.pairsBreak').replace('{conn}', String(s.connectorPairs)).replace('{hinge}', String(s.hingePairs))), 'KPI: rozbicie par łączniki + zawiasy bez zmian');
});

test('S468 (3): gabaryty na modelu bez pasków okleiny — 900/800/418 zamiast 901/801/419 (front +18 do głębokości)', () => {
  // panel 900×800×18 z paskami okleiny jak addEdgeBands (1.2 mm szerokości, +0.8 na grubości, isEdgeBand/isHardware)
  function panelGroup(w, h, t, x, y, z, rx, ry, bands) {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), new THREE.MeshBasicMaterial());
    mesh.position.set(x, y, z); mesh.rotation.set(rx || 0, ry || 0, 0);
    g.add(mesh);
    if (bands) {
      const defs = [[w, 1.2, t + 0.8, 0, h / 2, 0], [w, 1.2, t + 0.8, 0, -h / 2, 0], [1.2, h, t + 0.8, -w / 2, 0, 0], [1.2, h, t + 0.8, w / 2, 0, 0]];
      defs.forEach(([bw, bh, bd, bx2, by2, bz2]) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), new THREE.MeshBasicMaterial());
        m.position.set(bx2, by2, bz2); m.userData.isHardware = true; m.userData.isEdgeBand = true; mesh.add(m);
      });
    }
    return g;
  }
  const sizeOf = (b) => { const v = new THREE.Vector3(); b.getSize(v); return [v.x, v.y, v.z].map((n) => Math.round(n * 10) / 10); };
  const g0 = panelGroup(900, 800, 18, 0, 400, 0, 0, 0, true);
  assert.deepEqual(sizeOf(visualBox(g0)), [900, 800, 18], 'visualBox: dokładne wymiary płyty (bez pasków okleiny)');
  const old = sizeOf(new THREE.Box3().setFromObject(g0));
  assert.ok(old[0] > 900.5 && old[1] > 800.5, 'stary setFromObject dawał +1.2 mm (901/801) — źródło błędu: ' + old.join('×'));
  // szafka 900×800×400 z 2 drzwiami: bryła 900 × 800 × 418 (400 korpus + 18 front), bez +1 mm
  const groups = new Map(); const els = [];
  const add = (id, type, g) => { els.push({ id, type, transform: { x: 0, y: 0, z: 0 } }); groups.set(id, g); };
  add('sideL', 'panel', panelGroup(400, 800, 18, -441, 400, 0, 0, Math.PI / 2, true));
  add('sideR', 'panel', panelGroup(400, 800, 18, 441, 400, 0, 0, Math.PI / 2, true));
  add('top', 'panel', panelGroup(864, 400, 18, 0, 791, 0, Math.PI / 2, 0, true));
  add('bottom', 'panel', panelGroup(864, 400, 18, 0, 109, 0, -Math.PI / 2, 0, true));
  add('doorL', 'door', panelGroup(446, 696, 18, -225, 450, 209, 0, 0, true));
  add('doorR', 'door', panelGroup(446, 696, 18, 225, 450, 209, 0, 0, true));
  const getEl = (id) => els.find((e) => e.id === id);
  const sb = solidBox(els.map((e) => e.id), getEl, groups);
  const sz = sizeOf(sb).map((n) => Math.round(n));
  assert.deepEqual(sz, [900, 800, 418], 'solidBox: 900 × 800 × 418 (nie 901/801/419)');
  // zgodność z gabarytem w „Szczegółach mebla” (targetBox — czysta matematyka, bez pasków)
  fresh();
  const built = qc.buildQuickCabinet(FIX);
  const tb = targetBox(built.elements);
  const tsz = [tb.size.x, tb.size.y, tb.size.z].map((n) => Math.round(n));
  assert.deepEqual(tsz, [900, 800, 418], 'Szczegóły mebla: 900 × 800 × 418');
  // źródła: wymiary i rysunek techniczny korzystają z visualBox (bez isHardware/isEdgeBand)
  const SMH = read('public/js/scene-mesh-helpers.js');
  assert.ok(SMH.includes('export function visualBox'), 'visualBox w scene-mesh-helpers');
  assert.match(SMH, /visualBox[\s\S]*?isHardware \|\| o\.userData\.isEdgeBand/, 'visualBox pomija okleinę/okucia');
  assert.ok(read('public/js/scene-dims.js').includes('visualBox(g)'), 'solidBox używa visualBox');
  const CT = read('public/js/capture-tools.js');
  assert.ok(CT.includes('visualBox(g)'), 'rysunek techniczny używa visualBox');
  assert.equal(CT.includes('setFromObject(g)'), false, 'rysunek techniczny bez setFromObject(g) (paski okleiny)');
  assert.ok(CT.includes('Wymiary gabarytowe (z frontami)'), 'opis: gabaryt z frontami');
});
