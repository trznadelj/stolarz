import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';
// S408: uwagi użytkownika 27.12 (druga partia) — kuchnia U (blat: zaznaczanie pojedynczego odcinka),
// łazienka (szuflada bez dziury pod umywalką, słupek z 3 półkami), garaż (słońce nie prześwituje przez zamknięte drzwi).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as templates from '../../public/js/templates.js';
import * as cm from '../../public/js/cabinet-model.js';
import { SINK_GEOM } from '../../public/js/sink-types.js';
import { drawerDims } from '../../public/js/drawer-systems.js';
import { ROOM_FURNISH, ROOM_OPENINGS } from '../../public/js/rooms-data.js';
import * as cs from '../../public/js/countertop-segments.js';
import * as bs from '../../public/js/blat-selection.js';
import { buildBlatSegmentMeshes, blatSegmentWorldBox } from '../../public/js/scene-blat-segments.js';
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM } from '../../public/js/demo-kuchnia-szawlowa.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const countertops = () => (store.state.elements || []).filter((e) => e && e.isCountertop);

function buildU() {
  resetStore(store);
  store.setSelectedSegment(null);
  store.setRoom({ width: KUCHNIA_SZAWLOWA_ROOM.width, height: KUCHNIA_SZAWLOWA_ROOM.height, depth: KUCHNIA_SZAWLOWA_ROOM.depth });
  return buildKuchniaSzawlowa();
}

test('S408: blat U monolitu dzielony na 3 odcinki (deski) — równe pola, wymiary deski, wycięcia po deskach', () => {
  buildU();
  const main = countertops().find((e) => cs.countertopSegments(e).length > 1);
  assert.ok(main, 'główny blat U (monolit z łączeniami) w Kuchni U');
  assert.equal(main.monolith, true);
  const segs = cs.countertopSegments(main);
  assert.equal(segs.length, 3, 'blat U = 3 odcinki (lewe ramię, tył, prawe ramię)');
  // suma pól odcinków = pole obrysu (podział bez dziur i nakładek)
  const polyArea = Math.abs(cs.polyArea(main.poly));
  const sumArea = segs.reduce((a, s) => a + s.area, 0);
  assert.ok(Math.abs(sumArea - polyArea) < 1, 'suma pól odcinków = pole blatu (' + Math.round(sumArea) + ' vs ' + Math.round(polyArea) + ')');
  segs.forEach((s) => {
    assert.ok(s.w > 500 && s.h > 500, 'odcinek ma sensowne wymiary: ' + Math.round(s.w) + '×' + Math.round(s.h));
    assert.ok(s.poly.length >= 4, 'odcinek ma własny obrys');
  });
  assert.ok(segs[0].h > segs[2].h, 'lewe ramię dłuższe niż prawe (Kuchnia U: słupek AGD skraca prawy blat)');
  assert.ok(segs[1].w > segs[1].h, 'środkowy odcinek (tył) szerszy niż głębszy');
  // punkt w układzie płyty → indeks odcinka
  segs.forEach((s) => assert.equal(cs.segmentIndexAt(main, s.cx, s.cy), s.index, 'środek odcinka ' + s.index));
  assert.equal(cs.segmentIndexAt(main, 9000, 9000), -1, 'poza blatem → -1');
  // wycięcie zlewu należy do odcinka z lewym ramieniem (nie do całego blatu)
  const withSink = segs.filter((s) => cs.segmentCutoutHoles(main, s).some((h) => h.type === 'sink'));
  assert.equal(withSink.length, 1, 'wycięcie zlewu tylko w jednym odcinku');
  assert.equal(withSink[0].index, 0, 'zlew w lewym ramieniu (ściana lewa)');
});

test('S408: blat U szałwiowej — 3 deski (620×3760, 1200×620, 620×2480) i wycięcie płyty w prawym ramieniu', () => {
  resetStore(store);
  store.setSelectedSegment(null);
  buildKuchniaSzawlowa();
  await0();
  const tops = countertops();
  assert.equal(tops.length, 1, 'Kuchnia szałwiowa: jeden blat U (monolit)');
  const main = tops[0];
  const segs = cs.countertopSegments(main);
  assert.equal(segs.length, 3);
  const dims = segs.map((s) => Math.round(s.w) + '×' + Math.round(s.h)).sort();
  assert.deepEqual(dims, ['1200×620', '620×2480', '620×3760'], 'wymiary pojedynczych desek blatu U');
  const segHob = segs.filter((s) => cs.segmentCutoutHoles(main, s).some((h) => h.type === 'hob'));
  assert.equal(segHob.length, 1, 'wycięcie płyty indukcyjnej w jednym odcinku');
  assert.equal(segHob[0].index, 2, 'płyta w prawym ramieniu');
});
function await0() {}

test('S408: klik w odcinek blatu w Kuchni U zaznacza tylko 1 element (grupa blatu nie wymusza wszystkich)', () => {
  buildU();
  const main = countertops().find((e) => cs.countertopSegments(e).length > 1);
  const grp = store.getGroup(main.groupId);
  assert.equal(grp.kitchenMonolith, true, 'grupa monolitu blatu');
  const members = (store.state.elements || []).filter((e) => e.groupId === grp.id);
  assert.ok(members.length >= 1, 'grupa blatu (monolit + odcinki): ' + members.length);
  // klik w lewe ramię (odcinek 0)
  const idx = bs.selectCountertopSegment(main.id, 0);
  assert.equal(idx, 0);
  assert.equal(store.selectedId, main.id, 'zaznaczony blat');
  assert.deepEqual(store.multiSelect, [main.id], 'tylko 1 element w zaznaczeniu (nie cała grupa)');
  assert.equal(store.pickedGroup, false, 'grupa blatu nie wymusza zaznaczenia wszystkich elementów');
  assert.deepEqual(store.selectedSegment, { elId: main.id, index: 0 }, 'zaznaczony odcinek 0');
  // klik w prawy odcinek (bez podanego indeksu — z punktu świata, jak przy dotyku)
  const segs = cs.countertopSegments(main);
  const t = main.transform;
  const hit = { x: t.x + segs[2].cx, y: t.y, z: t.z - segs[2].cy };
  const rIdx = bs.resolveCountertopSegment(main.id, null, hit);
  assert.equal(rIdx, 2, 'punkt świata w prawym ramieniu → odcinek 2');
  bs.selectCountertopSegment(main.id, rIdx);
  assert.equal(store.multiSelect.length, 1, 'nadal tylko 1 element');
  assert.equal(store.selectedSegment.index, 2, 'przełączony odcinek');
  // dyrektywny indeks z bryły (userData.blatSeg) ma pierwszeństwo
  assert.equal(bs.resolveCountertopSegment(main.id, 1, hit), 1, 'userData.blatSeg wygrywa z punktem');
});

test('S408: cały blat = dwuklik / przycisk / zakres (pickedGroup), potem klik wraca do pojedynczego odcinka', () => {
  buildU();
  const main = countertops().find((e) => cs.countertopSegments(e).length > 1);
  bs.selectCountertopSegment(main.id, 1);
  assert.equal(bs.selectCountertopWhole(main.id), true, 'cały blat dostępny (grupa blatowa)');
  assert.equal(store.pickedGroup, true, 'zakres grupy = cały blat');
  assert.equal(store.selectedSegment, null, 'bez wyboru pojedynczego odcinka');
  assert.equal(store.selectedId, main.id);
  // ponowny klik w deskę → znowu pojedynczy odcinek
  bs.selectCountertopSegment(main.id, 0);
  assert.equal(store.pickedGroup, false);
  assert.equal(store.multiSelect.length, 1);
  // element spoza monolitu (zwykły blat) nie jest przechwytywany przez wybór odcinka
});

test('S408: bryły odcinków (scena) — 3 meshe z własnym materiałem i userData.blatSeg; wymiary świata pojedynczej deski', () => {
  buildU();
  const main = countertops().find((e) => cs.countertopSegments(e).length > 1);
  const pmat = new THREE.MeshStandardMaterial({ color: 0xccaa88 });
  const built = buildBlatSegmentMeshes(main, pmat);
  assert.ok(built && built.meshes.length === 3, 'osobna bryła na każdy odcinek blatu U');
  built.meshes.forEach((m, i) => {
    assert.equal(m.userData.blatSeg, i, 'userData.blatSeg = indeks odcinka');
    assert.equal(m.userData.isPanelPlate, true);
    assert.equal(m.castShadow, true);
    if (i > 0) assert.notEqual(m.material, pmat, 'odcinek ' + i + ': własny materiał (podświetlenie tylko tej deski)');
  });
  assert.equal(built.meshes[0].material, pmat, 'pierwszy odcinek używa materiału elementu');
  // obrys mesha = obrys odcinka (w układzie płyty); 3 bryły pokrywają cały blat
  const bb = new THREE.Box3();
  built.meshes.forEach((m) => bb.union(new THREE.Box3().setFromBufferAttribute(m.geometry.attributes.position)));
  const w = bb.max.x - bb.min.x, d = bb.max.y - bb.min.y;
  assert.ok(Math.abs(w - main.width) < 25, 'szerokość brył ≈ szerokość blatu (' + Math.round(w) + ' vs ' + main.width + ')');
  assert.ok(Math.abs(d - main.height) < 25, 'głębokość brył ≈ głębokość blatu (' + Math.round(d) + ' vs ' + main.height + ')');
  assert.equal(buildBlatSegmentMeshes(Object.assign({}, main, { monolith: false }), pmat), null, 'zwykły blat bez podziału');
  // pudełko świata zaznaczonego odcinka (wymiary pojedynczej deski)
  const g = new THREE.Group();
  const t = main.transform || {};
  g.position.set(t.x || 0, t.y || 0, t.z || 0);
  g.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
  g.updateMatrixWorld(true);
  const segs = cs.countertopSegments(main);
  const box = blatSegmentWorldBox(main, { elId: main.id, index: 1 }, g, segs);
  assert.ok(box, 'pudełko odcinka 1');
  const sz = box.getSize(new THREE.Vector3());
  const horizontal = (seg) => sz.x >= Math.min(seg.w, seg.h) - 5 && sz.z >= Math.min(seg.w, seg.h) - 5 && Math.abs(sz.y - (main.thickness || 18)) < 2;
  assert.ok(Math.abs(sz.x - segs[1].w) < 10, 'długość deski w X: ' + Math.round(sz.x) + ' vs ' + Math.round(segs[1].w));
  assert.ok(Math.abs(sz.z - segs[1].h) < 10, 'głębokość deski w Z: ' + Math.round(sz.z) + ' vs ' + Math.round(segs[1].h));
  assert.ok(horizontal(segs[1]), 'grubość deski w pionie = grubość blatu');
  assert.equal(blatSegmentWorldBox(main, null, g, segs), null, 'brak zaznaczonego odcinka → null (cały blat)');
  assert.equal(blatSegmentWorldBox(main, { elId: 'inny', index: 0 }, g, segs), null, 'odcinek innego elementu ignorowany');
});

test('S408: podłączenie w scenie/interakcji/propsach — segmenty blatu, dwuklik = cały blat, przycisk „Cały blat”', () => {
  const SCENE = read('public/js/scene.js');
  assert.ok(SCENE.includes("from './scene-blat-segments.js'"), 'scene.js importuje moduł brył odcinków');
  assert.ok(SCENE.includes('buildBlatSegmentMeshes(el, pmat)'), 'scene.js buduje osobne bryły odcinków blatu');
  assert.ok(/o\.userData\.blatSeg != null && o\.userData\.blatSeg !== segIdx/.test(SCENE), 'applyHighlight: podświetla tylko zaznaczony odcinek');
  assert.ok(SCENE.includes('blatSegmentWorldBox(el, store.selectedSegment'), 'updateDimensions: wymiary pojedynczej deski');
  assert.ok(SCENE.split('\n').length < 5100, 'scene.js < 5100 linii (' + SCENE.split('\n').length + ')');
  const INTER = readInteractionSrc();
  assert.ok(INTER.includes("from './blat-selection.js'"), 'interaction.js używa blat-selection');
  assert.ok(INTER.includes('resolveCountertopSegment(d.elId, d.hitSeg, d.hitPoint)'), 'klik: odcinek z bryły/punktu trafienia');
  assert.ok(/onDoubleClick[\s\S]{0,900}selectCountertopWhole\(el\.id\)/.test(INTER), 'dwuklik na blacie = cały blat');
  assert.ok(/hitSeg: \(hit && hit\.seg != null\) \? hit\.seg : null/.test(INTER), 'pointerdown zapamiętuje odcinek trafienia');
  assert.ok(INTER.includes('store.setSelectedSegment(null)'), 'ctrl+klik/dek selekcja czyści odcinek');
  const PROPS = read('public/js/props.js');
  assert.ok(PROPS.includes("from './blat-selection.js'") && PROPS.includes("from './countertop-segments.js'"), 'propsy liczą odcinki blatu');
  assert.ok(PROPS.includes('btn-blat-whole'), 'przycisk „Cały blat” w propsach');
  assert.ok(PROPS.includes("t('p.blatSegment')") && PROPS.includes("t('p.blatSegmentHint')"), 'podpowiedź o odcinku blatu');
  const STORE = read('public/js/store.js');
  assert.ok(STORE.includes('export let selectedSegment') && STORE.includes('export function setSelectedSegment'), 'store: selectedSegment');
  i18n.setLang('pl');
  const plSeg = i18n.t('p.blatSegment'), plHint = i18n.t('p.blatSegmentHint'), plBtn = i18n.t('p.blatWholeBtn');
  i18n.setLang('en');
  const enSeg = i18n.t('p.blatSegment'), enHint = i18n.t('p.blatSegmentHint'), enBtn = i18n.t('p.blatWholeBtn');
  i18n.setLang('pl');
  assert.ok(plSeg && plSeg !== 'p.blatSegment' && enSeg && enSeg !== 'p.blatSegment' && plSeg !== enSeg, 'i18n p.blatSegment PL/EN');
  assert.ok(plHint && plHint !== 'p.blatSegmentHint' && enHint && enHint !== 'p.blatSegmentHint', 'i18n p.blatSegmentHint PL/EN');
  assert.ok(plBtn && plBtn !== 'p.blatWholeBtn' && enBtn && enBtn !== 'p.blatWholeBtn', 'i18n p.blatWholeBtn PL/EN');
  assert.ok(readAppSrc().split('\n').length < 5400, 'app.js < 5400 linii');
});

test('S422 Łazienka: szafka pod umywalką — pełne fronty 2 szuflad, płytka umywalka, niska skrzynia górnej szuflady (bez dziury)', () => {
  resetStore(store);
  const laz = ROOM_FURNISH['Łazienka'];
  const van = laz.find((f) => f.kind === 'szafka-pod-umywalke');
  const sink = laz.find((f) => f.dec === 'zlew');
  assert.ok(van && sink, 'szafka pod umywalkę i zlew w Łazience');
  assert.equal(van.overrides.basinClearance, 0, 'bez rezerwy odsłaniającej misę — fronty pełnej wysokości');
  assert.equal(van.overrides.siphonCutout, false, 'bez wycięcia w dnie szuflady');
  assert.equal(sink.sinkType, 'ceramic', 'ceramiczna umywalka');
  assert.equal(sink.w, 480); assert.equal(sink.d, 400);
  assert.ok(Number(sink.basinDepth) <= 130, 'płytka misa (≤ 130 mm): ' + sink.basinDepth);
  const tpl = templates.getTemplate('szafka-pod-umywalke');
  const els = templates.generateFor('szafka-pod-umywalke', Object.assign({}, tpl.defaults, van.overrides, { materialId: van.material }));
  const top = els.find((e) => e.name === 'Wierzch');
  assert.ok(top && top.cutout, 'wycięcie w blacie szafki pod misę');
  assert.equal(top.cutout.w, 440); assert.equal(top.cutout.d, 360);
  const dr = els.filter((e) => e.type === 'drawer').sort((a, b) => b.transform.y - a.transform.y);
  assert.equal(dr.length, 2, '2 szuflady');
  assert.ok(Math.abs(dr[0].height - dr[1].height) < 0.01, 'fronty obu szuflad równe (pełna wysokość)');
  dr.forEach((d) => assert.ok(!d.siphonCutout, 'szuflada bez wycięcia (bez dziury): ' + d.name));
  const h = Number(van.overrides.height) || tpl.defaults.height;
  const basinBottomLocal = h - Number(sink.basinDepth);
  const topBoxTop = dr[0].transform.y - dr[0].height / 2 + 22 + drawerDims(dr[0]).sideH;
  assert.ok(topBoxTop <= basinBottomLocal - 5, 'skrzynia górnej szuflady mieści się pod dnem misy (' + Math.round(topBoxTop) + ' ≤ ' + Math.round(basinBottomLocal) + ')');
  assert.equal(dr[0].boxHeight, 110, 'niska skrzynia górnej szuflady przy pełnym froncie');
  const bottom = dr[1].transform.y - dr[1].height / 2;
  assert.ok(bottom >= -0.5, 'szuflada w korpusie (' + Math.round(bottom) + ')');
  assert.equal(dr[1].organizer, true, 'dolna szuflada z przegródkami (S285)');
  // domyślny szablon (stare projekty) bez zmian: górna szuflada z wycięciem pod syfon
  const defEls = templates.generateFor('szafka-pod-umywalke', Object.assign({}, tpl.defaults, { materialId: 'm-whitegloss18' }));
  const defDr = defEls.filter((e) => e.type === 'drawer').sort((a, b) => b.transform.y - a.transform.y);
  assert.ok(defDr[0].siphonCutout && defDr[0].siphonCutout.w >= 180, 'domyślnie: górna szuflada z wycięciem (stare projekty)');
  assert.ok(!defDr[1].siphonCutout, 'domyślnie: dolna bez wycięcia');
  assert.ok(SINK_GEOM.basinDepth >= 120);
});

test('S408 Łazienka: słupek przy pralce ma 3 półki (usunięta dolna) + kosz na dole', () => {
  resetStore(store);
  const tall = ROOM_FURNISH['Łazienka'].find((f) => f.cabinet);
  assert.ok(tall, 'wysoka szafka (słupek) w Łazience');
  const cfg = cm.normalizeCabinetConfig(tall.cabinet);
  const els = templates.generateFor('mebel-generyczny', cfg);
  const shelves = els.filter((e) => e.type === 'panel' && /Półka|Shelf/i.test(e.name || ''));
  assert.equal(shelves.length, 3, '3 półki w słupku: ' + shelves.map((s) => Math.round(s.transform.y)).join(','));
  const cargo = els.filter((e) => e.type === 'appliance' && e.appliance === 'cargo-basket');
  assert.ok(cargo.length >= 1, 'kosz (cargo) na dole zostaje');
  assert.deepEqual(cfg.warnings || [], [], 'bez ostrzeżeń układu');
});

test('S408 Garaż: zamknięte drzwi i brama rzucają cień — słońce nie prześwitnie przez szczeliny', () => {
  const SCENE = read('public/js/scene.js');
  // skrzydło drzwi (wszystkie pokoje, w tym Garaż): castShadow
  assert.ok(/leaf\.castShadow = true; leaf\.receiveShadow = true;/.test(SCENE), 'skrzydło drzwi rzuca cień (castShadow)');
  // brama segmentowa: panele na pełną szerokość/wysokość (bez szczelin 8/6 mm między panelami)
  assert.ok(/new THREE\.Mesh\(new THREE\.BoxGeometry\(doorW, ph, 46\), doorMat\)/.test(SCENE), 'panele bramy bez szczelin');
  assert.ok(!/BoxGeometry\(doorW - 8, ph - 6, 46\)/.test(SCENE), 'stare szczelinowe panele usunięte');
  assert.ok(/pm\.castShadow = true; pm\.receiveShadow = true;/.test(SCENE), 'panele bramy rzucają cień');
  // Garaż ma drzwi na ścianie lewej i bramę na froncie — oba przechodzą przez ten sam kod skrzydła
  const ops = ROOM_OPENINGS['Garaż'] || [];
  assert.ok(ops.some((o) => o.type === 'door') && ops.some((o) => o.type === 'garage'), 'Garaż: drzwi + brama w otworach');
  // ściany z otworami rzucają cień (S275) — cień ściany + skrzydła zamyka światło
  assert.ok((SCENE.match(/castShadow = true; \/\/ S275/g) || []).length >= 4, 'ściany/sufit rzucają cień');
});
