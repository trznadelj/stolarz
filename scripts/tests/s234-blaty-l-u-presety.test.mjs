// S234/S234c: blat L/U jako komplet z łączeniami prostymi 90° (monolith; mitra 45° tylko opcjonalnie) + presety
// (kamień 20 mm, drewno 28–40, laminat 38), BOM, 3D (ExtrudeGeometry z fazą), 2D (plan/elewacja).
import test from 'node:test';
import { kitchenSource } from './kitchen-src.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';
import * as presets from '../../public/js/countertop-presets.js';
import { polyPanelGeometry, addCountertopJointMarkers } from '../../public/js/scene-geometry.js';

const CORNER = (id, armB) => ({ id, type: 'corner', width: 900, height: 720, depth: 560, armB: armB || 900 });
const SINK = (id) => ({ id, type: 'sink', width: 800, height: 720, depth: 560 });
const DRAWERS = (id, w) => ({ id, type: 'drawers', width: w || 600, height: 720, depth: 560 });
const BASE = (id, w) => ({ id, type: 'base-door', width: w || 600, height: 720, depth: 560 });
const WL_SIDE = 3960, WL_BACK = 2960;

function mkRun(id, wall, wallLength, items, offset, extra) {
  return Object.assign({
    id, wall, wallLength, offset: offset || 0, upperOffset: 0, alignEnd: false,
    ceilingHeight: 2500, items: items || []
  }, extra || {});
}
function setup() {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  store.setRoom({ width: 3000, height: 2500, depth: 4000 });
}
const topGroups = () => (store.state.groups || []).filter((g) => g && g.kitchenPart === 'countertop');
const topPanelOf = (grp) => (store.state.elements || []).find((e) => e.groupId === grp.id && e.isCountertop);
const blatRows = () => bom.computeBOM().rows.filter((r) => /^Blat/i.test(r.name || ''));
function setAll(vals) {
  kitchen.getKitchenRuns().forEach((r) => kitchen.setRunBlatSettings(r, vals));
}
function setupL() {
  setup();
  kitchen.setKitchenRun(mkRun('r-left', 'left', WL_SIDE, [CORNER('c1', 900), SINK('s1'), DRAWERS('d1')], 0));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const back = kitchen.addKitchenRun({ wall: 'back' });
  back.id = 'r-back'; back.wallLength = WL_BACK; back.offset = 900;
  back.items.push(DRAWERS('d2', 600), BASE('b1', 560));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return back;
}
function setupU() {
  const back = setupL();
  const right = kitchen.addKitchenRun({ wall: 'right' });
  right.id = 'r-right'; right.wallLength = WL_SIDE; right.alignEnd = false;
  right.items.push(BASE('rb1', 600), BASE('rb2', 600), CORNER('rc1', 900));
  right.offset = WL_SIDE - 2100;
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return { back, right };
}

test('S234a: presety blatów — laminat 38, drewno 28–40, kamień 20; profile krawędzi i normalizacja', () => {
  const byId = Object.fromEntries(presets.COUNTERTOP_PRESETS.map((p) => [p.id, p]));
  assert.equal(byId.laminat38.thickness, 38);
  assert.equal(byId.drewno40.minThickness, 28);
  assert.equal(byId.drewno40.maxThickness, 40);
  assert.equal(byId.drewno40.thickness, 40);
  assert.equal(byId.kamien20.thickness, 20);
  assert.deepEqual(presets.BLAT_EDGE_PROFILES.map((p) => p.id), ['flat', 'chamfer45', 'round3', 'round10']);
  assert.equal(presets.normalizeBlatThickness(99, 'drewno40'), 40, 'drewno maks. 40');
  assert.equal(presets.normalizeBlatThickness(10, 'drewno40'), 28, 'drewno min. 28');
  assert.equal(presets.normalizeBlatThickness(35, 'drewno40'), 35, 'drewno 28–40 zakres');
  assert.equal(presets.normalizeBlatThickness(99, 'kamien20'), 20, 'kamień 20');
  assert.equal(presets.normalizeBlatThickness(99, 'laminat38'), 38, 'laminat 38');
  assert.equal(presets.normalizeBlatMode(undefined), 'monolith', 'domyślnie L/U jako komplet');
  assert.equal(presets.normalizeBlatMode('pieces'), 'pieces');
  assert.equal(presets.normalizeBlatMode('xxx'), 'monolith');
  assert.equal(presets.edgeBevelFor('flat', 38), null);
  assert.ok(presets.edgeBevelFor('chamfer45', 20).bevelSegments === 1);
  assert.ok(presets.edgeBevelFor('round10', 40).bevelThickness <= 10);
  // i18n PL/EN
  i18n.setLang('pl');
  assert.match(i18n.t('kt.blat.preset.kamien20'), /20 mm/);
  assert.match(i18n.t('kt.blat.edge.chamfer45'), /45/);
  i18n.setLang('en');
  assert.match(i18n.t('kt.blat.preset.drewno40'), /40/);
  i18n.setLang('pl');
});

test('S234b: L — jeden blat (monolith), obrys L, łączenie proste 90° A-B, BOM i 2D z łączeniami', () => {
  setupL();
  const tops = topGroups();
  assert.equal(tops.length, 1, 'L: jeden blat zamiast kawałków (narożny + ciągi)');
  const grp = tops[0];
  assert.equal(grp.kitchenMonolith, true, 'grupa monolitu');
  assert.equal(grp.kitchenBlatShape, 'L');
  assert.deepEqual(grp.kitchenJoints, ['A-B'], 'łącze A-B');
  const p = topPanelOf(grp);
  assert.equal(p.monolith, true);
  assert.equal(p.countertopShape, 'L');
  assert.equal(p.width, 2060, 'gabaryt X: 900 (narożny) + 1160 (tył) = 2060');
  assert.equal(p.height, 2300, 'gabaryt Z: 900 (narożny) + 1400 (lewy) = 2300');
  assert.equal(p.thickness, 38, 'domyślny laminat 38');
  assert.equal(p.edgeProfile, 'flat');
  assert.equal(p.joints.length, 1);
  assert.equal(p.joints[0].id, 'A-B');
  assert.equal(p.joints[0].angle, 90, 'łącze proste 90°');
  assert.equal(p.joints[0].kind, 'butt');
  assert.equal(p.joints[0].is45, false, 'brak ukosu 45°');
  assert.equal(p.joints[0].is90, true);
  assert.ok(p.poly.length >= 6, 'wielokąt L (rzeczywisty obrys, nie prostokąt)');
  const bb = new THREE.Box3().setFromBufferAttribute(new THREE.BufferAttribute(new Float32Array(p.poly.flatMap((v) => [v[0], v[1], 0])), 3));
  assert.ok(bb.max.x - bb.min.x > 2000, 'obrys L w układzie płyty');
  // BOM: jeden blat L, łącze proste 90° A-B
  const rows = blatRows();
  assert.equal(rows.length, 1, 'BOM: 1 blat L (komplet)');
  assert.equal(rows[0].w, 2060); assert.equal(rows[0].h, 2300);
  assert.equal(rows[0].t, 38);
  assert.equal(rows[0].monolith, true);
  assert.equal(rows[0].shape, 'L');
  assert.deepEqual(rows[0].joints, ['A-B']);
  assert.equal(rows[0].jointCount, 1);
  assert.match(rows[0].name, /90/);
  assert.doesNotMatch(rows[0].name, /45°/, 'brak 45° w opisie łącza');
  assert.match(rows[0].name, /A-B/);
  // 2D: plan zbiorczy + elewacja pokazują łącze proste 90°
  const runs = kitchen.getKitchenRuns();
  const ov = kitchen.buildRunsOverviewSVG(runs, 'r-back');
  assert.match(ov, /class="kt-ov-blat"[^>]*data-monolith="1"[^>]*data-shape="L"/, 'plan: obrys blatu L');
  assert.match(ov, /class="kt-ov-joint" data-joint="A-B" data-angle="90" data-kind="butt"/, 'plan: prosta linia łącza 90° A-B');
  const elev = kitchen.buildElevationSVG(kitchen.computeLayout(kitchen.getKitchenRun()));
  assert.match(elev, /class="kt-joint-elev" data-joint="A-B" data-angle="90" data-kind="butt"/, 'elewacja: znacznik łącza 90°');
  assert.match(elev, /A-B 90°/);
});

test('S234c: U — jeden blat U, DWA łączenia proste 90° (A-B, B-C), poprawny gabaryt i obrys z wycięciem', () => {
  setupU();
  const tops = topGroups();
  assert.equal(tops.length, 1, 'U: jeden blat komplet');
  const grp = tops[0], p = topPanelOf(grp);
  assert.equal(grp.kitchenBlatShape, 'U');
  assert.deepEqual(grp.kitchenJoints, ['A-B', 'B-C'], 'U: 2 łącza A-B i B-C');
  assert.equal(p.monolith, true);
  assert.equal(p.width, 2960, 'gabaryt X: cała szerokość ściany (3000 - 2*20)');
  assert.equal(p.height, 2300, 'gabaryt Z: 2300');
  assert.equal(p.joints.length, 2);
  assert.deepEqual(p.joints.map((j) => j.id), ['A-B', 'B-C']);
  assert.ok(p.joints.every((j) => j.angle === 90 && !j.is45 && j.is90 && j.kind === 'butt'), 'oba łącza proste 90°');
  assert.ok(p.poly.length >= 8, 'obrys U (wielokąt z wcięciem)');
  // wycięcie zlewu pozostaje w monolicie
  const cutholes = p.cutoutHoles || [];
  assert.ok(cutholes.some((c) => c.type === 'sink'), 'wycięcie zlewu w blacie U');
  const sinkHole = cutholes.find((c) => c.type === 'sink');
  assert.ok(sinkHole.w > 400 && sinkHole.d > 350, 'wymiary wycięcia zlewu zachowane');
  const geom = polyPanelGeometry(p);
  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  assert.ok(Math.abs((bb.max.z - bb.min.z) - 38) < 0.5, '3D: grubość monolitu 38 mm (ExtrudeGeometry)');
  assert.ok(bb.max.x - bb.min.x > 2900, '3D: obrys U w X');
  // 3D: widoczne linie łączeń prostych 90° na górnej powierzchni
  const jg = new THREE.Group();
  addCountertopJointMarkers(jg, p);
  const markers = jg.children.filter((c) => c.userData.isJointMarker);
  assert.equal(markers.length, 2, '3D: 2 widoczne łącza na blacie U');
  assert.deepEqual(markers.map((m) => m.userData.jointId), ['A-B', 'B-C']);
  assert.ok(markers.every((m) => m.position.z > 19), 'łącza na górnej powierzchni blatu');
  // BOM
  const rows = blatRows();
  assert.equal(rows.length, 1, 'BOM: 1 blat U');
  assert.equal(rows[0].shape, 'U');
  assert.equal(rows[0].jointCount, 2, 'BOM: 2 łącza dla U');
  assert.deepEqual(rows[0].joints, ['A-B', 'B-C']);
  assert.match(rows[0].name, /90/);
  assert.doesNotMatch(rows[0].name, /45°/);
  // plan: dwie proste linie 90°
  const ov = kitchen.buildRunsOverviewSVG(kitchen.getKitchenRuns(), 'r-back');
  assert.match(ov, /data-shape="U"/);
  assert.match(ov, /data-joint="A-B" data-angle="90" data-kind="butt"/);
  assert.match(ov, /data-joint="B-C" data-angle="90" data-kind="butt"/);
  // zlew (dekoracja) i płyta/wiercenia/okucia działają jak wcześniej
  const gSink = (store.state.groups || []).find((g) => g && g.kitchenPart === 'agd-sink');
  assert.ok(gSink, 'zlew w 3D nadal wstawiony');
  const sinkEl = (store.state.elements || []).find((e) => e.groupId === gSink.id);
  assert.equal(sinkEl.transform.y, 858, 'zlew na górnej powierzchni blatu 38 mm (S566 K-15: blat 820–858)');
  const b = bom.computeBOM();
  assert.ok(b.hardware.confirmat + b.hardware.eccentric > 0, 'okucia/łączniki nadal liczone');
  assert.ok((store.state.groups || []).some((g) => g.kitchenKind === 'szafka-pod-zlew'), 'szafki nadal w 3D');
});

test('S234d: presety grubości/krawędzi wpływają na 3D i BOM (20 kamień, 40 dąb R10)', () => {
  setupU();
  kitchen.setActiveKitchenRun('r-left'); // zlew jest w lewym ciągu — wstawienie odświeża jego wysokość
  setAll({ preset: 'kamien20' });
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  let grp = topGroups()[0], p = topPanelOf(grp);
  assert.equal(p.thickness, 20, 'kamień: grubość 20');
  assert.equal(p.edgeProfile, 'chamfer45', 'kamień: krawędź ścięta 45°');
  assert.equal(p.transform.y, 830, 'środek blatu 20 mm: 820 + 10');
  let geom = polyPanelGeometry(p); geom.computeBoundingBox();
  assert.ok(Math.abs((geom.boundingBox.max.z - geom.boundingBox.min.z) - 20) < 0.5, '3D: bryła 20 mm');
  let row = blatRows()[0];
  assert.equal(row.t, 20, 'BOM: grubość 20');
  assert.match(row.edgeProfileLabel, /45/);
  let mats = bom.computeBOM().materials.filter((m) => m.name === row.mat);
  assert.ok(mats.some((m) => m.thickness === 20), 'BOM materiałów: blat jako płyta 20 mm');
  let sinkEl = (store.state.elements || []).find((e) => e.type === 'model' && e.appliance === 'zlew');
  // dekoracja zlewu to appliance/model — szukamy grupy agd-sink
  const gS = (store.state.groups || []).find((g) => g.kitchenPart === 'agd-sink');
  sinkEl = (store.state.elements || []).find((e) => e.groupId === gS.id);
  assert.equal(sinkEl.transform.y, 840, 'zlew na górze blatu 20 mm (820 + 20)'); // S566 K-15

  setAll({ preset: 'drewno40' });
  setAll({ edge: 'round10' });
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  grp = topGroups()[0]; p = topPanelOf(grp);
  assert.equal(p.thickness, 40, 'drewno: grubość 40');
  assert.equal(p.edgeProfile, 'round10', 'drewno: krawędź R10');
  assert.equal(p.transform.y, 840, 'środek blatu 40 mm: 820 + 20');
  geom = polyPanelGeometry(p); geom.computeBoundingBox();
  assert.ok(Math.abs((geom.boundingBox.max.z - geom.boundingBox.min.z) - 40) < 0.6, '3D: bryła 40 mm z fazą R10');
  row = blatRows()[0];
  assert.equal(row.t, 40, 'BOM: grubość 40');
  assert.match(row.edgeProfileLabel, /R10/);
  // drewno można ustawić 28–40
  setAll({ thickness: 32 });
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  assert.equal(topPanelOf(topGroups()[0]).thickness, 32, 'drewno 32 mm w zakresie');
  assert.equal(blatRows()[0].t, 32);
  // poza zakresem -> clamp
  setAll({ thickness: 5 });
  assert.equal(kitchen.getKitchenRun().topThickness, 28, 'drewno min. 28');
});

test('S234e: tryb pieces = dotychczasowe kawałki; monolith domyślny tylko dla L/U; pojedynczy ciąg bez zmian', () => {
  setup();
  const piecesRun = { blatMode: 'pieces' };
  kitchen.setKitchenRun(mkRun('r-left', 'left', WL_SIDE, [CORNER('c1', 900), SINK('s1'), DRAWERS('d1')], 0, piecesRun));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const back = kitchen.addKitchenRun({ wall: 'back' });
  back.id = 'r-back'; back.wallLength = WL_BACK; back.offset = 900; back.blatMode = 'pieces';
  back.items.push(DRAWERS('d2', 600), BASE('b1', 560));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  let tops = topGroups();
  assert.equal(tops.length, 3, 'pieces: narożny 900×900 + 2 zwykłe blaty (bez monolitu)');
  assert.ok(tops.every((g) => !g.kitchenMonolith), 'brak monolitu w trybie pieces');
  assert.ok(tops.some((g) => g.kitchenCorner && topPanelOf(g).width === 900 && topPanelOf(g).height === 900), 'blat narożny 900×900');
  // powrót do monolitu: znowu jeden blat L
  setAll({ mode: 'monolith' });
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  assert.equal(topGroups().length, 1, 'powrót do kompletu: 1 blat L');
  assert.equal(topGroups()[0].kitchenMonolith, true);
});

test('S234f: UI kreatora — wybór trybu L/U, presetu grubości i profilu krawędzi; i18n', () => {
  const SRC = kitchenSource();
  assert.ok(SRC.includes("id=\"kt-blat-mode\""), 'UI: wybór pieces/monolith');
  assert.ok(SRC.includes("id=\"kt-blat-preset\""), 'UI: preset grubości');
  assert.ok(SRC.includes("id=\"kt-blat-thickness\""), 'UI: grubość');
  assert.ok(SRC.includes("id=\"kt-blat-edge\""), 'UI: profil krawędzi');
  assert.ok(SRC.includes("id=\"kt-blat-joint\""), 'UI: typ łączenia (proste 90° / mitra 45°)');
  assert.ok(SRC.includes("sidebarInput(host, 'kt-blat-mode'"), 'binding trybu');
  assert.ok(SRC.includes("sidebarInput(host, 'kt-blat-preset'"), 'binding presetu');
  assert.ok(SRC.includes("sidebarInput(host, 'kt-blat-thickness'"), 'binding grubości');
  assert.ok(SRC.includes("sidebarInput(host, 'kt-blat-edge'"), 'binding krawędzi');
  assert.ok(SRC.includes("sidebarInput(host, 'kt-blat-joint'"), 'binding typu łączenia');
  assert.ok(SRC.includes("blatMode: 'pieces'") || SRC.includes('normalizeBlatMode(cur.blatMode)'), 'nowy ciąg dziedziczy ustawienia blatu');
  const i18nSrc = fs.readFileSync(new URL('../../public/js/i18n.js', import.meta.url), 'utf8');
  assert.ok(i18nSrc.includes("'kt.blat.preset.laminat38': 'Laminate 38 mm'"), 'i18n EN laminat');
  assert.ok(i18nSrc.includes("'kt.blat.preset.kamien20': 'Kwarc/terrazzo 20 mm'"), 'i18n PL kamień');
  assert.ok(i18nSrc.includes("'bom.countertopMonolith'"), 'i18n BOM monolit');
});

test('S234c: mitra 45° tylko po świadomym wyborze (domyślnie łącze proste 90°)', () => {
  setupL();
  // domyślnie: proste 90°, bez 45°
  assert.equal(kitchen.getKitchenRun().blatJoint, 'butt');
  assert.equal(topPanelOf(topGroups()[0]).joints[0].angle, 90);
  assert.equal(topPanelOf(topGroups()[0]).joints[0].kind, 'butt');
  assert.doesNotMatch(blatRows()[0].name, /45°/);
  // świadomy wybór mitry -> dopiero teraz 45°
  setAll({ joint: 'miter' });
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const p = topPanelOf(topGroups()[0]);
  assert.equal(p.joints[0].angle, 45, 'mitra: 45°');
  assert.equal(p.joints[0].kind, 'miter');
  assert.equal(p.joints[0].is45, true);
  assert.match(blatRows()[0].name, /45°/, 'BOM: mitra opisana jako 45°');
  // powrót do domyślnego 90°
  setAll({ joint: 'butt' });
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const p2 = topPanelOf(topGroups()[0]);
  assert.equal(p2.joints[0].angle, 90);
  assert.equal(p2.joints[0].kind, 'butt');
  assert.doesNotMatch(blatRows()[0].name, /45°/);
});

