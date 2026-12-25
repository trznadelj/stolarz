// S234b: monolit blatu L/U ze słupkiem/wysoką w ciągu — wszystkie odcinki blatu (wiele pętli),
// brak fałszywej kolizji blat–korpus kuchni, BOM zgodny z geometrią.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';
import * as scene from '../../public/js/scene.js';
import { polyPanelGeometry } from '../../public/js/scene-geometry.js';

const CORNER = (id) => ({ id, type: 'corner', width: 900, height: 720, depth: 560, armB: 900 });
const SINK = (id) => ({ id, type: 'sink', width: 800, height: 720, depth: 560 });
const DRAWERS = (id, w) => ({ id, type: 'drawers', width: w || 600, height: 720, depth: 560 });
const BASE = (id, w) => ({ id, type: 'base-door', width: w || 600, height: 720, depth: 560 });
const TALL = (id) => ({ id, type: 'tall', width: 600, height: 2100, depth: 560 });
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
const topEls = () => (store.state.elements || []).filter((e) => e && e.isCountertop);
const blatRows = () => bom.computeBOM().rows.filter((r) => /^Blat/i.test(r.name || ''));
function inPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (((a.z > z) !== (b.z > z)) && (x < (b.x - a.x) * (z - a.z) / ((b.z - a.z) || 1e-9) + a.x)) inside = !inside;
  }
  return inside;
}
function wallPoint(run, s, depth) {
  const W = 3000, D = 4000, t = 20;
  const g = run.wall === 'left' ? { ox: -W / 2 + t, oz: -D / 2 + t, ux: 0, uz: 1, nx: 1, nz: 0 }
    : run.wall === 'right' ? { ox: W / 2 - t, oz: D / 2 - t, ux: 0, uz: -1, nx: -1, nz: 0 }
    : run.wall === 'front' ? { ox: W / 2 - t, oz: D / 2 - t, ux: -1, uz: 0, nx: 0, nz: -1 }
    : { ox: -W / 2 + t, oz: -D / 2 + t, ux: 1, uz: 0, nx: 0, nz: 1 };
  return { x: g.ox + g.ux * s + g.nx * depth, z: g.oz + g.uz * s + g.nz * depth };
}
function setupUTall() {
  setup();
  kitchen.setKitchenRun(mkRun('r-left', 'left', WL_SIDE, [CORNER('c1'), SINK('s1'), DRAWERS('d1')], 0));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const back = kitchen.addKitchenRun({ wall: 'back' });
  back.id = 'r-back'; back.wallLength = WL_BACK; back.offset = 900;
  back.items.push(DRAWERS('d2', 600), BASE('b1', 560));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const right = kitchen.addKitchenRun({ wall: 'right' });
  right.id = 'r-right'; right.wallLength = WL_SIDE; right.alignEnd = false; right.offset = 60;
  right.items.push(BASE('r1', 600), BASE('r2', 600), TALL('t1'), BASE('r3', 600), BASE('r4', 600), CORNER('rc1'));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return { back, right };
}

test('S234b: U ze słupkiem AGD — monolit ma 2 pętle i blat nad każdym odcinkiem (bez dziury)', () => {
  const { right } = setupUTall();
  const lay = kitchen.computeLayout(right);
  const runs = kitchen.getKitchenRuns();
  const plan = kitchen.buildCountertopPlan(runs, right, lay);
  assert.equal(plan.shape, 'U');
  assert.equal(plan.loops.length, 2, 'U ze słupkiem: 2 pętle (główny U + odcięty odcinek)');
  assert.deepEqual(plan.joints.map((j) => j.id), ['A-B', 'B-C'], 'łączenia głównego U bez zmian');
  const mainLoop = plan.loops[0], extra = plan.loops[1];
  assert.equal(mainLoop.bbox.width, 2960);
  assert.equal(mainLoop.bbox.depth, 2300);
  assert.equal(extra.bbox.width, 620, 'odcięty odcinek na prawej ścianie: głębokość blatu 620');
  assert.equal(extra.bbox.depth, 1200, 'odcięty odcinek nad 2 szafkami 600 = 1200');

  const els = topEls();
  assert.equal(els.length, 2, '2 elementy blatu: główny U + odcięty odcinek');
  assert.equal(topGroups().length, 1, 'jeden komplet (grupa monolitu)');
  assert.ok(topGroups()[0].kitchenMonolith);
  assert.deepEqual(topGroups()[0].kitchenJoints, ['A-B', 'B-C']);
  const mainEl = els.find((e) => !e.sectionLabel);
  const extraEl = els.find((e) => e.sectionLabel);
  assert.ok(mainEl && extraEl, 'główny + odcinek z etykietą');
  assert.equal(mainEl.width, 2960); assert.equal(mainEl.height, 2300);
  assert.equal(extraEl.width, 620); assert.equal(extraEl.height, 1200);
  assert.equal(extraEl.sectionLabel, 'D', 'numeracja odcinka po literach ciągów');
  assert.equal(mainEl.joints.length, 2, 'łącza tylko na głównej pętli');
  assert.equal(extraEl.joints.length, 0);

  // każda szafka pod blatem ma nad sobą blat (punkt środka rzutu w którejś pętli), a słupek nie ma
  const loopsWorld = plan.loops.map((l) => l.polyWorld);
  const tallItem = right.items.find((it) => it.type === 'tall');
  const baseItems = lay.baseItems;
  baseItems.forEach((b) => {
    if (b.type.zone !== 'base' || b.tall) return;
    const sc = (b.x0 + b.x1) / 2;
    const p = wallPoint(right, 60 + sc, 300);
    assert.ok(loopsWorld.some((poly) => inPoly(p.x, p.z, poly)), 'blat nad szafką ' + b.item.id + ' (' + b.type.key + ')');
  });
  // nad słupkiem nie ma blatu (celowe przerwanie)
  const tallB = baseItems.find((b) => b.item.id === tallItem.id);
  const pt = wallPoint(right, 60 + (tallB.x0 + tallB.x1) / 2, 300);
  assert.ok(!loopsWorld.some((poly) => inPoly(pt.x, pt.z, poly)), 'nad słupkiem AGD jest przerwa w blacie');

  // geometria 3D każdej płyty ma właściwą grubość i nie ma dziury w głównym obrysie
  els.forEach((e) => {
    const g = polyPanelGeometry(e); g.computeBoundingBox();
    assert.ok(Math.abs((g.boundingBox.max.z - g.boundingBox.min.z) - 38) < 0.5, 'grubość 38 mm: ' + e.name);
  });
  const extraGeom = polyPanelGeometry(extraEl); extraGeom.computeBoundingBox();
  assert.ok(Math.abs((extraGeom.boundingBox.max.x - extraGeom.boundingBox.min.x) - 620) < 1, '3D: odcinek 620 szerokości');

  // Rzut 2D: obie pętle monolitu
  const ov = kitchen.buildRunsOverviewSVG(runs, 'r-right');
  assert.match(ov, /class="kt-ov-blat"[^>]*data-loops="2"/, 'plan: 2 pętle monolitu');
  assert.equal((ov.match(/class="kt-ov-blat-loop"/g) || []).length, 2, 'plan: 2 polygony blatu');
  assert.match(ov, /data-joint="A-B" data-angle="90" data-kind="butt"/);
  assert.match(ov, /data-joint="B-C" data-angle="90" data-kind="butt"/);

  // BOM zgodny z geometrią: 2 pozycje blatowe o wymiarach elementów
  const rows = blatRows();
  assert.equal(rows.length, 2, 'BOM: 2 pozycje blatu (główny U + odcinek)');
  const dimsEl = els.map((e) => e.width + 'x' + e.height).sort();
  const dimsBom = rows.map((r) => r.w + 'x' + r.h).sort();
  assert.deepEqual(dimsBom, dimsEl, 'BOM wymiaruje się z geometrią');
  assert.equal(rows.filter((r) => r.jointCount === 2).length, 1, 'BOM: główny blat z 2 łączami prostymi 90°');
  assert.equal(rows.filter((r) => r.section === 'D' && r.jointCount === 0).length, 1, 'BOM: odcinek D bez łączy');
  assert.ok(rows.some((r) => /90/.test(r.name) && /A-B/.test(r.name)));
});

test('S234b: L ze słupkiem w lewym ciągu — odcięty odcinek też jest w monolicie i BOM', () => {
  setup();
  kitchen.setKitchenRun(mkRun('r-left', 'left', WL_SIDE, [CORNER('c1'), SINK('s1'), TALL('t0'), DRAWERS('d1')], 0));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const back = kitchen.addKitchenRun({ wall: 'back' });
  back.id = 'r-back'; back.wallLength = WL_BACK; back.offset = 900;
  back.items.push(DRAWERS('d2', 600), BASE('b1', 560));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const runs = kitchen.getKitchenRuns();
  const left = runs.find((r) => r.id === 'r-left');
  const plan = kitchen.buildCountertopPlan(runs, kitchen.getKitchenRun(), kitchen.computeLayout(kitchen.getKitchenRun()));
  assert.equal(plan.shape, 'L');
  assert.equal(plan.loops.length, 2, 'L ze słupkiem: główny L + odcięty odcinek');
  assert.equal(plan.joints.length, 1);
  assert.equal(plan.joints[0].id, 'A-B');
  const els = topEls();
  assert.equal(els.length, 2, '2 elementy blatu w L');
  assert.ok(els.some((e) => e.sectionLabel), 'odcięty odcinek ma etykietę');
  assert.equal(blatRows().length, 2, 'BOM: 2 pozycje blatowe');
  // odcięty odcinek leży nad szafkami za słupkiem
  const extra = plan.loops.find((l) => l !== plan.loops[0]);
  assert.ok(extra.bbox.width === 620 && extra.bbox.depth > 500, 'odcięty odcinek ma realny obrys');
  assert.ok(plan.loops[0].bbox.width > 1000, 'główny L nadal pełny');
  // 2D plan ma 2 pętle
  const ov = kitchen.buildRunsOverviewSVG(runs, 'r-back');
  assert.match(ov, /data-loops="2"/);
  assert.equal((ov.match(/class="kt-ov-blat-loop"/g) || []).length, 2);
});

test('S234b/S234d: blat nie koliduje z korpusami kuchni ani z blatem wyspy (fałszywa kolizja AABB), prawdziwe kolizje zostają', () => {
  const { right } = setupUTall();
  const mono = topEls().find((e) => !e.sectionLabel);
  const tallItem = right.items.find((it) => it.type === 'tall');
  const tallGroup = (store.state.groups || []).find((g) => g && g.kitchenItemId === tallItem.id);
  assert.ok(tallGroup, 'grupa słupka AGD');
  const tallEls = (store.state.elements || []).filter((e) => e.groupId === tallGroup.id);
  assert.ok(tallEls.length > 0);
  tallEls.forEach((te) => {
    assert.equal(scene.collisionPairExempt(mono, te), true, 'blat vs korpus własnego ciągu (słupek AGD) — wyłączone');
  });
  const extra = topEls().find((e) => e.sectionLabel);
  assert.equal(scene.collisionPairExempt(mono, extra), true, 'pętle tego samego monolitu nie kolidują');
  // S234d: blat U (AABB z wnęką) vs blat wyspy z innej grupy — geometrycznie się nie przecinają, nie kolidują
  const islGroup = { id: 'g-island-top-test', name: 'Blat wyspy', kitchenRun: true, kitchenPart: 'countertop' };
  store.state.groups.push(islGroup);
  const islandTop = { id: 'island-top-test', groupId: islGroup.id, type: 'panel', isCountertop: true, monolith: false, width: 1500, height: 600, thickness: 38 };
  store.state.elements.push(islandTop);
  assert.equal(scene.collisionPairExempt(mono, islandTop), true, 'blat U vs blat wyspy (różne grupy) — wyłączone');
  assert.equal(scene.collisionPairExempt(extra, islandTop), true, 'odcinek U vs blat wyspy — wyłączone');
  // zwykłe kawałki blatu też nie kolidują z korpusami
  const anyCab = (store.state.elements || []).find((e) => e.groupId === tallGroup.id && e.type === 'panel');
  assert.equal(scene.collisionPairExempt(anyCab, mono), true);
  // prawdziwe kolizje: mebel poza kuchnią / dwa korpusy / dekoracja
  assert.equal(scene.collisionPairExempt(mono, { id: 'x', groupId: null }), false, 'obcy mebel nadal koliduje');
  assert.equal(scene.collisionPairExempt({ id: 'a', groupId: null }, { id: 'b', groupId: null }), false, 'zwykłe pary nadal sprawdzane');
  assert.equal(scene.collisionPairExempt(anyCab, tallEls.find((e) => e.id !== anyCab.id)), false, 'dwa korpusy kuchni nadal mogą kolidować');
  const SRC = fs.readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
  assert.ok(SRC.includes('collisionPairExempt(solids[i], solids[j])'), 'detectCollisions używa wyjątku blat–korpus');
});

