// S359: Offset obrysu płyty (F) + kształty w dialogu „Nowa płyta” (trójkąt / trapez pod skos / narożnik wycięty).
// Czysta logika: offset prostokąta i wielokąta (prawdziwy równoległy + fallback skalowania), typed/snap/walidacja,
// kształty (el.poly wg S357, bbox, lokalne punkty), panel-add (dialog + addPanelNow), i18n PL/EN, źródła, limity.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as po from '../../public/js/panel-offset.js';
import * as pa from '../../public/js/panel-add.js';
import * as pp from '../../public/js/pencil-pushpull.js';
import * as store from '../../public/js/store.js';
import * as geom from '../../public/js/scene-geometry.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps == null ? 0.01 : eps), (msg || '') + ': ' + a + ' != ' + b);
const SQ = [[-100, -100], [100, -100], [100, 100], [-100, 100]];
const TRAP = [[-200, -100], [200, -100], [100, 100], [-100, 100]];

function resetStoreAll() {
  store.setState(store.emptyState());
  store.clearHistory();
  store.setSelectedId(null);
  store.setMultiSelect([]);
  store.setPickedGroup(false);
}

test('S359: offset prostokąta - width/height rosną o 2*offset, środek bez zmian, walidacja', () => {
  assert.deepEqual(po.rectOutline(600, 400), [[-300, -200], [300, -200], [300, 200], [-300, 200]]);
  let r = po.offsetRect(600, 400, 12);
  assert.equal(r.ok, true);
  assert.equal(r.width, 624);
  assert.equal(r.height, 424);
  r = po.offsetRect(600, 400, -10);
  assert.equal(r.ok, true);
  assert.equal(r.width, 580);
  assert.equal(r.height, 380);
  assert.equal(po.offsetRect(600, 400, 0).width, 600);
  // zbyt duży offset do środka -> płyta by zniknęła
  r = po.offsetRect(600, 400, -200);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'tooSmall');
  assert.equal(po.offsetRect(600, 600, -296).reason, 'tooSmall');
  assert.equal(po.offsetRect(600, 600, -295).ok, true, 'min. bok 10 mm jeszcze przechodzi');
  assert.equal(po.offsetRect(600, 600, -295).width, 10);

  const el = store.newPanel({ width: 600, height: 400, thickness: 18, transform: { x: 100, y: 200, z: 300, rx: 0, ry: 0, rz: 0 } });
  el.connectors = [{ type: 'confirmat', x: 50, y: 20 }];
  const res = po.applyPanelOffset(el, 15);
  assert.equal(res.ok, true);
  assert.equal(el.width, 630);
  assert.equal(el.height, 430);
  assert.deepEqual({ x: el.transform.x, y: el.transform.y, z: el.transform.z }, { x: 100, y: 200, z: 300 }, 'środek bez zmian');
  assert.deepEqual(el.connectors, [{ type: 'confirmat', x: 50, y: 20 }], 'otwory/łączniki zostają w tych samych współrzędnych lokalnych');
  assert.equal(el.poly, undefined, 'prostokąt nie dostaje el.poly');

  const patched = po.offsetPanel(el, 5);
  assert.equal(patched.kind, 'rect');
  assert.equal(patched.poly, null);
  assert.deepEqual(patched.shift, { x: 0, y: 0 });
  assert.equal(po.offsetPanel({ type: 'door', width: 500, height: 700 }, 10).reason, 'notPanel');
  assert.equal(po.panelOutline(el).kind, 'rect');
});

test('S359: offset wielokąta - prawdziwy równoległy (kwadrat, trapez, trójkąt, wklęsły L)', () => {
  // kwadrat +10: każda krawędź 10 mm na zewnątrz
  let r = po.offsetPolygon(SQ, 10);
  assert.equal(r.ok, true);
  assert.equal(r.method, 'miter');
  assert.equal(r.width, 220);
  assert.equal(r.height, 220);
  assert.equal(r.area, 48400);
  r.points.forEach((p) => { near(Math.abs(p[0]), 110); near(Math.abs(p[1]), 110); });
  // kwadrat -20: 160×160
  r = po.offsetPolygon(SQ, -20);
  assert.equal(r.ok, true);
  assert.equal(r.width, 160);
  assert.equal(r.height, 160);
  assert.equal(r.area, 25600);
  // trapez: podstawa i góra równoległe do oryginału, wysokość +20
  r = po.offsetPolygon(TRAP, 10);
  assert.equal(r.ok, true);
  assert.equal(r.method, 'miter');
  assert.equal(r.height, 220);
  assert.ok(r.width > 400, 'trapez szerszy po offsecie na zewnątrz');
  assert.ok(r.area > 60000);
  const ys = r.points.map((p) => p[1]);
  near(Math.min(...ys), -110);
  near(Math.max(...ys), 110);
  // trójkąt: ostry wierzchołek -> dłuższy miter, ale nadal poprawny
  r = po.offsetPolygon([[-300, -200], [300, -200], [0, 200]], 10);
  assert.equal(r.ok, true);
  assert.equal(r.method, 'miter');
  near(Math.min(...r.points.map((p) => p[1])), -210);
  assert.ok(r.points.every((p) => p[1] <= 217), 'wierzchołek nie ucieka w nieskończoność (miter limit)');
  // wklęsły L: offset na zewnątrz zwiększa pole i bbox
  const L = [[0, 0], [200, 0], [200, 100], [100, 100], [100, 200], [0, 200]];
  r = po.offsetPolygon(L, 10);
  assert.equal(r.ok, true);
  assert.equal(r.method, 'miter');
  assert.ok(r.area > 30000, 'pole L rośnie');
  assert.equal(r.width, 220);
  assert.equal(r.height, 220);
  // zbyt duży offset do środka -> obrys by zniknął (walidacja, nie odwrócony kwadrat)
  r = po.offsetPolygon(SQ, -120);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'tooSmall');
  r = po.offsetPolygon(SQ, -99);
  assert.equal(r.ok, false, '2×2 mm = za małe pole');
  r = po.offsetPolygon(SQ, -95);
  assert.equal(r.ok, true, '10×10 mm = 100 mm² przechodzi');
  assert.equal(r.width, 10);
  // zły obrys wejściowy
  assert.equal(po.offsetPolygon([[0, 0], [10, 0]], 5).ok, false);
  assert.equal(po.offsetPolygon([[0, 0], [100, 100], [100, 0], [0, 100]], 5).reason, 'selfIntersect');
  // offset 0 -> bez zmian
  r = po.offsetPolygon(SQ, 0);
  assert.equal(r.ok, true);
  assert.equal(r.method, 'none');
  assert.equal(r.area, 40000);
});

test('S359: offset wielokąta - fallback skalowania od centroidu, gdy miter się załamie', () => {
  // kolinearne wierzchołki -> sąsiednie krawędzie równoległe, miter niemożliwy
  const col = [[0, 0], [200, 0], [400, 0], [400, 200], [0, 200]];
  const base = pp.polygonArea(col);
  let r = po.offsetPolygon(col, 10);
  assert.equal(r.ok, true);
  assert.equal(r.method, 'scale', 'fallback na skalowanie od centroidu');
  assert.ok(r.area > base, 'pole rośnie');
  assert.ok(r.width > 400 && r.height > 200);
  assert.ok(pp.polygonArea(r.points) > 0, 'wynik CCW');
  // fallback też jest walidowany: za duży do środka -> odrzucone
  r = po.offsetPolygon(col, -400);
  assert.equal(r.ok, false);
  assert.ok(r.reason === 'tooSmall' || r.reason === 'selfIntersect');
  // bezpośrednio funkcja skalująca
  const s = po.offsetPolygonScaled(SQ, 10);
  assert.equal(s.ok, true);
  assert.equal(s.method, 'scale');
  assert.ok(s.area > 40000);
});

test('S359: offset płyty poly (el.poly) - lokalne punkty, bbox, przesunięcie środka, obrót', () => {
  const el = store.newPanel({
    width: 400, height: 200, thickness: 18,
    poly: [[-200, -100], [200, -100], [100, 100], [-100, 100]],
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  });
  const out = po.offsetPanel(el, 10);
  assert.equal(out.ok, true);
  assert.equal(out.kind, 'poly');
  assert.equal(out.width, 432.4);
  assert.equal(out.height, 220);
  assert.equal(out.poly.length, 4);
  // bbox nowego el.poly wyśrodkowany w 0,0
  const bb = pp.polygonBBox(out.poly);
  near(bb.cx, 0); near(bb.cy, 0);
  assert.ok(pp.normalizePolygon(out.poly).ok, 'el.poly poprawny (CCW, bez samoprzecięć)');
  // oryginał niezmieniony
  assert.equal(el.width, 400);
  assert.equal(el.poly[0][0], -200);

  // obrót: środek bboxa przesuwa się w lokalnym X (trapez nie jest symetryczny w X wokół centroidu?)
  // -> sprawdzamy, że geometria świata zostaje w miejscu: nowy środek + q*nowe_lokalne == stary środek + q*stare_lokalne
  const el2 = store.newPanel({
    width: 400, height: 200, thickness: 18,
    poly: [[-200, -100], [200, -100], [100, 100], [-100, 100]],
    transform: { x: 50, y: 60, z: 70, rx: 0.3, ry: -0.8, rz: 1.1 }
  });
  const oldPoly = el2.poly.map((p) => [p[0], p[1]]);
  const oldT = { ...el2.transform };
  const res2 = po.applyPanelOffset(el2, 10);
  assert.equal(res2.ok, true);
  const raw = po.offsetPolygon(oldPoly, 10);
  assert.equal(raw.ok, true);
  const bb2 = pp.polygonBBox(el2.poly);
  near(bb2.cx, 0); near(bb2.cy, 0);
  near(el2.width, raw.width); near(el2.height, raw.height);
  // dla każdego narożnika: nowy świat = stary świat + q*(raw - stary lokalny)
  for (let i = 0; i < oldPoly.length; i++) {
    const oldW = po.rotateEulerXYZ({ x: oldPoly[i][0], y: oldPoly[i][1], z: 0 }, oldT.rx, oldT.ry, oldT.rz);
    const oldWorld = { x: oldT.x + oldW.x, y: oldT.y + oldW.y, z: oldT.z + oldW.z };
    const exp = po.rotateEulerXYZ({ x: raw.points[i][0], y: raw.points[i][1], z: 0 }, oldT.rx, oldT.ry, oldT.rz);
    const newW = po.rotateEulerXYZ({ x: el2.poly[i][0], y: el2.poly[i][1], z: 0 }, el2.transform.rx, el2.transform.ry, el2.transform.rz);
    const newWorld = { x: el2.transform.x + newW.x, y: el2.transform.y + newW.y, z: el2.transform.z + newW.z };
    near(newWorld.x, oldT.x + exp.x, 0.05, 'oś X narożnika ' + i);
    near(newWorld.y, oldT.y + exp.y, 0.05, 'oś Y narożnika ' + i);
    near(newWorld.z, oldT.z + exp.z, 0.05, 'oś Z narożnika ' + i);
    assert.ok(Number.isFinite(oldWorld.x));
  }
  // za duży offset do środka -> el bez zmian
  const before = JSON.stringify(el2.poly);
  const bad = po.applyPanelOffset(el2, -500);
  assert.equal(bad.ok, false);
  assert.equal(JSON.stringify(el2.poly), before);
});

test('S359: snap 10 mm / Alt 1 mm, wpisywanie liczby, znak + zewnątrz / - do środka', () => {
  assert.equal(po.SNAP_STEP, 10);
  assert.equal(po.FINE_STEP, 1);
  assert.equal(po.snapOffset(13.4, 10), 10);
  assert.equal(po.snapOffset(17, 10), 20);
  assert.equal(po.snapOffset(-17, 10), -20);
  assert.equal(po.snapOffset(13.4, 1), 13);
  assert.equal(po.snapOffset(-13.4, 1), -13);
  // odległość od obrysu ze znakiem (punkt w układzie lokalnym)
  assert.equal(po.pointInPolygon([0, 0], SQ), true);
  assert.equal(po.pointInPolygon([150, 0], SQ), false);
  assert.equal(po.distanceToOutline([150, 0], SQ), 50);
  assert.equal(po.distanceToOutline([0, 0], SQ), 100);
  assert.equal(po.signedOffsetFromPoint(SQ, [150, 0], 10), 50, 'na zewnątrz +');
  assert.equal(po.signedOffsetFromPoint(SQ, [0, 0], 10), -100, 'do środka -');
  assert.equal(po.signedOffsetFromPoint(SQ, [147, 0], 10), 50, 'snap 10 mm');
  assert.equal(po.signedOffsetFromPoint(SQ, [146, 0], 10), 50);
  assert.equal(po.signedOffsetFromPoint(SQ, [144, 0], 10), 40);
  assert.equal(po.signedOffsetFromPoint(SQ, [147, 0], 1), 47, 'Alt = 1 mm');
  assert.equal(po.signedOffsetFromPoint(SQ, [50, 0], 10), -50);
  assert.equal(po.signedOffsetFromPoint(SQ, [0, 0], 10), -100);
  // parsowanie wpisu
  assert.equal(po.parseOffsetInput('12'), 12);
  assert.equal(po.parseOffsetInput('12,5'), 12.5);
  assert.equal(po.parseOffsetInput('-12.5'), -12.5);
  assert.equal(po.parseOffsetInput('  -8 '), -8);
  assert.equal(po.parseOffsetInput('.5'), 0.5);
  assert.equal(po.parseOffsetInput('-'), null);
  assert.equal(po.parseOffsetInput(''), null);
  assert.equal(po.parseOffsetInput('abc'), null);
  assert.equal(po.parseOffsetInput('12mm'), null);
  // klawisze wpisywania
  assert.equal(po.typedOffsetAppend('', '-'), '-');
  assert.equal(po.typedOffsetAppend('-', '1'), '-1');
  assert.equal(po.typedOffsetAppend('-1', '2'), '-12');
  assert.equal(po.typedOffsetAppend('12', '-'), '12', 'minus tylko na początku');
  assert.equal(po.typedOffsetAppend('12', '.'), '12.');
  assert.equal(po.typedOffsetAppend('12.', '.'), '12.');
  assert.equal(po.typedOffsetAppend('12', ','), '12.');
  assert.equal(po.typedOffsetAppend('-', '.'), '-0.');
  assert.equal(po.typedOffsetBackspace('-12'), '-1');
  assert.equal(po.typedOffsetBackspace(''), '');
});

test('S359: kształty płyt - trójkąt, trapez pod skos, narożnik wycięty (el.poly wg S357)', () => {
  assert.deepEqual(po.SHAPE_KINDS, ['rect', 'triangle', 'trapez', 'corner']);
  assert.equal(po.normalizeShapeKind('TRAPEZ'), 'trapez');
  assert.equal(po.normalizeShapeKind('bzdura'), 'rect');
  assert.equal(po.normalizeShapeKind(null), 'rect');

  // prostokąt: bez el.poly
  let b = po.buildShapePoly('rect', { width: 600, height: 400 });
  assert.equal(b.ok, true);
  assert.equal(b.poly, null);
  assert.equal(b.width, 600);
  assert.equal(b.height, 400);

  // trójkąt: podstawa w x, wierzchołek na środku góry
  b = po.buildShapePoly('triangle', { width: 400, height: 300 });
  assert.equal(b.ok, true);
  assert.equal(b.shape, 'triangle');
  assert.equal(b.width, 400);
  assert.equal(b.height, 300);
  assert.equal(b.poly.length, 3);
  assert.equal(b.area, 60000);
  assert.deepEqual(b.poly, [[-200, -150], [200, -150], [0, 150]]);
  assert.ok(pp.normalizePolygon(b.poly).ok);
  const bbt = pp.polygonBBox(b.poly);
  near(bbt.cx, 0); near(bbt.cy, 0);

  // trapez pod skos: szersza podstawa na dole, węższa góra
  b = po.buildShapePoly('trapez', { width: 600, top: 400, height: 400 });
  assert.equal(b.ok, true);
  assert.equal(b.width, 600);
  assert.equal(b.height, 400);
  assert.equal(b.area, 200000);
  assert.deepEqual(b.poly, [[-300, -200], [300, -200], [200, 200], [-200, 200]]);
  assert.ok(pp.normalizePolygon(b.poly).ok);
  // górna szersza niż dolna -> przycinana do dolnej
  b = po.buildShapePoly('trapez', { width: 400, top: 900, height: 300 });
  assert.equal(b.ok, true);
  assert.equal(b.width, 400);
  assert.deepEqual(b.poly, [[-200, -150], [200, -150], [200, 150], [-200, 150]]);
  // domyślne wymiary trapezu
  b = po.buildShapePoly('trapez', {});
  assert.equal(b.ok, true);
  assert.equal(b.width, 600);
  assert.equal(b.height, 400);

  // narożnik wycięty: prawy górny narożnik ścięty (cutX w poziomie, cutY w pionie)
  b = po.buildShapePoly('corner', { width: 600, height: 400, cutX: 150, cutY: 150 });
  assert.equal(b.ok, true);
  assert.equal(b.width, 600);
  assert.equal(b.height, 400);
  assert.equal(b.poly.length, 5);
  assert.equal(b.area, 240000 - (150 * 150) / 2);
  assert.ok(pp.normalizePolygon(b.poly).ok);
  assert.ok(b.poly.some((p) => p[0] === 300 && p[1] === 50), 'punkt cięcia na prawym boku');
  assert.ok(b.poly.some((p) => p[0] === 150 && p[1] === 200), 'punkt cięcia na górnym boku');
  const bbc = pp.polygonBBox(b.poly);
  near(bbc.cx, 0); near(bbc.cy, 0);
  // cięcia za duże -> przycinane, kształt nadal poprawny
  b = po.buildShapePoly('corner', { width: 600, height: 400, cutX: 9999, cutY: 9999 });
  assert.equal(b.ok, true);
  assert.ok(pp.normalizePolygon(b.poly).ok);
  assert.ok(b.poly.every((p) => Math.abs(p[0]) <= 300.01 && Math.abs(p[1]) <= 200.01));

  // wymiary przycinane do 20..6000
  b = po.buildShapePoly('triangle', { width: 1, height: 99999 });
  assert.equal(b.ok, true);
  assert.equal(b.width, 20);
  assert.equal(b.height, 6000);

  // shapeFields: widoczność pól i etykiety
  assert.equal(po.shapeFields('rect').top, false);
  assert.equal(po.shapeFields('rect').labels.width, 'p.width');
  assert.equal(po.shapeFields('triangle').labels.width, 'shape.base');
  assert.equal(po.shapeFields('trapez').top, true);
  assert.equal(po.shapeFields('trapez').cutX, false);
  assert.equal(po.shapeFields('trapez').labels.width, 'shape.bottom');
  assert.equal(po.shapeFields('corner').cutX, true);
  assert.equal(po.shapeFields('corner').cutY, true);

  // podgląd SVG: punkty obrysu w viewBox
  const prev = po.shapePreviewPoints('triangle', { width: 400, height: 300 });
  assert.equal(prev.ok, true);
  assert.equal(prev.points.length, 3);
  const svg = pa.shapePreviewSvgPoints(prev.points);
  assert.equal(svg.split(' ').length, 3);
  const pair = svg.split(' ')[0].split(',').map(Number);
  assert.ok(Math.abs(pair[0]) <= 151 && Math.abs(pair[1]) <= 101, 'podgląd mieści się w viewBox');
  assert.equal(pa.shapePreviewSvgPoints([]), '');

  // shapeDialogDims: pola zależne od kształtu
  assert.deepEqual(pa.shapeDialogDims('trapez', { width: 600, height: 400, thickness: 18, top: 400, cutX: 1, cutY: 2 }), { shape: 'trapez', width: 600, height: 400, thickness: 18, top: 400 });
  assert.deepEqual(pa.shapeDialogDims('corner', { width: 600, height: 400, thickness: 18, top: 400, cutX: 150, cutY: 120 }), { shape: 'corner', width: 600, height: 400, thickness: 18, cutX: 150, cutY: 120 });
  assert.equal(pa.shapeDialogDims('triangle', { width: 400, height: 300 }).top, undefined);
});

test('S359: dialog „Nowa płyta” - addPanelNow tworzy panel z el.poly i wymiarami bbox', () => {
  i18n.setLang('pl');
  resetStoreAll();
  const ctx = { afterStateChange() {}, setSelected() {} };
  // prostokąt: jak dotychczas, bez el.poly
  let el = pa.addPanelNow(ctx, { shape: 'rect', width: 600, height: 400, thickness: 18 });
  assert.ok(el);
  assert.equal(el.type, 'panel');
  assert.equal(el.width, 600);
  assert.equal(el.height, 400);
  assert.equal(el.thickness, 18);
  assert.equal(el.poly, undefined);
  assert.match(el.name, /^Płyta \d+$/);
  // trójkąt: el.poly (3 pkt), bbox, nazwa z i18n
  el = pa.addPanelNow(ctx, { shape: 'triangle', width: 400, height: 300, thickness: 18 });
  assert.ok(el);
  assert.equal(el.type, 'panel');
  assert.equal(el.width, 400);
  assert.equal(el.height, 300);
  assert.equal(el.poly.length, 3);
  assert.equal(el.name, 'Płyta (trójkąt)');
  assert.equal(el.edgeBanding.top, false);
  assert.equal(el.edgeBanding.left, false);
  assert.ok(pp.normalizePolygon(el.poly).ok);
  // geometria płyty poly (scene-geometry) buduje się z el.poly i ma bbox = width×height
  const g = geom.polyPanelGeometry(el);
  g.computeBoundingBox();
  near(g.boundingBox.max.x - g.boundingBox.min.x, 400, 0.1, 'bbox X geometrii trójkąta');
  near(g.boundingBox.max.y - g.boundingBox.min.y, 300, 0.1, 'bbox Y geometrii trójkąta');
  near(g.boundingBox.max.z - g.boundingBox.min.z, 18, 0.05, 'grubość geometrii');
  const bb = pp.polygonBBox(el.poly);
  assert.ok(Math.abs(bb.cx) < 0.05 && Math.abs(bb.cy) < 0.05, 'el.poly wyśrodkowany w 0,0');
  assert.equal(el.transform.y, 150, 'płyta stoi na podłodze (środek Y = H/2)');
  assert.ok(Number.isFinite(el.transform.x) && Number.isFinite(el.transform.z), 'pozycja ustawiona w widoku');
  // trapez
  el = pa.addPanelNow(ctx, { shape: 'trapez', width: 600, top: 400, height: 300, thickness: 22 });
  assert.ok(el);
  assert.equal(el.name, 'Płyta (trapez)');
  assert.equal(el.width, 600);
  assert.equal(el.height, 300);
  assert.equal(el.thickness, 22);
  assert.equal(el.poly.length, 4);
  assert.equal(el.area, undefined, 'pole nie jest zapisywane w el');
  // narożnik wycięty
  el = pa.addPanelNow(ctx, { shape: 'corner', width: 600, height: 400, cutX: 150, cutY: 150, thickness: 18 });
  assert.ok(el);
  assert.equal(el.name, 'Płyta (narożnik wycięty)');
  assert.equal(el.poly.length, 5);
  assert.equal(el.width, 600);
  assert.equal(el.height, 400);
  // wszystkie elementy w state
  assert.equal(store.state.elements.length, 4);
  // brak kształtu = prostokąt (zgodność wstecz)
  el = pa.addPanelNow(ctx, { width: 500, height: 300, thickness: 18 });
  assert.equal(el.poly, undefined);
  assert.equal(el.width, 500);
  // panel-add nie wywala się bez DOM (openPanelAddDialog w testach czystych)
  assert.equal(pa.openPanelAddDialog(ctx), null, 'brak DOM -> dodaje płytę bezpośrednio');
  assert.equal(store.state.elements.length, 6);
});

test('S359: i18n PL/EN - klucze offsetu i kształtów, parytet, tytuł „Nowa płyta”', () => {
  const keys = ['tool.offset', 'tool.desc.offset', 'tool.offsetTitle', 'tool.offsetHint',
    'offset.hud', 'offset.hudTyped', 'offset.hudIdle', 'offset.hintIdle', 'offset.hint', 'offset.hintTyped', 'offset.undo',
    'offset.err.notPanel', 'offset.err.tooSmall', 'offset.err.selfIntersect', 'offset.err.tooMany',
    'shape.label', 'shape.rect', 'shape.triangle', 'shape.trapez', 'shape.corner', 'shape.base', 'shape.bottom', 'shape.top',
    'shape.cutX', 'shape.cutY', 'shape.preview', 'shape.err', 'shape.panel.triangle', 'shape.panel.trapez', 'shape.panel.corner'];
  const sameOk = ['tool.offset', 'offset.hud', 'offset.hudTyped', 'offset.undo'];
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
    if (sameOk.indexOf(k) < 0) assert.notEqual(pl, en, k + ' PL != EN');
  }
  assert.match(i18n.tIn('offset.hud', 'pl'), /Offset: \{d\} mm/);
  assert.match(i18n.tIn('offset.hudTyped', 'en'), /\{v\}/);
  assert.match(i18n.tIn('tool.offsetHint', 'pl'), /Snap 10 mm/);
  assert.match(i18n.tIn('tool.offsetHint', 'pl'), /Alt = 1 mm/);
  assert.match(i18n.tIn('shape.trapez', 'pl'), /Trapez pod skos/);
  assert.match(i18n.tIn('shape.trapez', 'en'), /trapezoid/i);
  assert.match(i18n.tIn('shape.corner', 'pl'), /Narożnik wycięty/);
  assert.match(i18n.tIn('shape.corner', 'en'), /corner/i);
  assert.equal(i18n.tIn('p.addPanel', 'pl'), 'Nowa płyta', 'tytuł dialogu');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet PL/EN');
  i18n.setLang('pl');
  assert.equal(i18n.t('shape.triangle'), 'Trójkąt');
  i18n.setLang('en');
  assert.equal(i18n.t('shape.triangle'), 'Triangle');
  i18n.setLang('pl');
});

test('S359: UI - menu Narzędzia (#tool-offset), skrót F, cmd „tool offset”, dialog z kształtami', () => {
  const HTML = read('public/index.html');
  const APP = readAppSrc();
  const CMD = read('public/js/app-command.js');
  const INTER = readInteractionSrc();
  const PANEL_ADD = read('public/js/panel-add.js');
  const UI_CONTROLS = read('public/js/ui-controls.js');
  const SCENE = read('public/js/scene.js');

  // menu Narzędzia: przycisk Offset z tooltipem i opisem
  assert.ok(HTML.includes('id="tool-offset"'), 'przycisk #tool-offset w #tool-menu');
  assert.ok(HTML.includes('data-i18n-title="tool.offsetTitle"') && HTML.includes('title="Offset (F)"'), 'tooltip Offset (F)');
  assert.ok(HTML.includes('data-i18n="tool.offset"') && HTML.includes('data-i18n="tool.desc.offset"'), 'etykieta i opis');
  const menuStart = HTML.indexOf('id="tool-menu"');
  const offsetPos = HTML.indexOf('id="tool-offset"');
  assert.ok(menuStart > 0 && offsetPos > menuStart && offsetPos < HTML.indexOf('</div>', HTML.indexOf('id="tool-guide"')), 'Offset w menu Narzędzia');
  // skrót F w Meblu/Pokoju, Shift+F nadal kadruje
  assert.match(APP, /KeyF[^\n]*store\.workMode === 'construction' \|\| store\.workMode === 'furniture'[^\n]*setToolUI\('offset'\)/, 'F = Offset w Meblu/Pokoju');
  assert.match(APP, /KeyF[^\n]*scene\.frameRoom\(\)/, 'Shift+F / inne tryby kadrują');
  // app.js: TOOL_META, lista przycisków, cancel/start, hint
  assert.match(APP, /offset: \{ icon: '[^']+', key: 'tool\.offset' \}/);
  assert.match(APP, /'tool-measure', 'tool-guide', 'tool-offset'\]/);
  assert.match(APP, /if \(t !== 'offset' && interaction\.cancelOffset\) interaction\.cancelOffset\(\);/);
  assert.match(APP, /if \(t === 'offset' && interaction\.startOffsetForSelection\) interaction\.startOffsetForSelection\(\);/);
  assert.match(APP, /if \(\$\('tool-offset'\)\) \$\('tool-offset'\)\.onclick = \(\) => setToolUI\('offset'\);/);
  assert.match(APP, /t === 'offset'\) hint\.textContent = i18n\.t\('tool\.offsetHint'\)/);
  // komenda: tool offset
  assert.match(CMD, /'guide'\]\.indexOf\(t\) < 0 && t !== 'offset'/, 'cmd tool offset dozwolone');
  assert.match(CMD, /narzędzia: move, resize, rotate, pencil, measure, guide, offset/);
  assert.match(CMD, /interaction\.startOffsetForSelection\(\)/);
  assert.match(CMD, /interaction\.cancelOffset\(\)/);
  // interaction.js: narzędzie Offset (sesja, podgląd, HUD, typed, snap, undo, walidacja)
  assert.ok(INTER.includes("from './panel-offset.js'"), 'import logiki offsetu');
  assert.match(INTER, /if \(store\.tool === 'offset'\) \{ handleOffsetPointerDown\(e, v\); return; \}/, 'klik w trybie Offset');
  assert.match(INTER, /if \(store\.tool === 'offset'\) \{ updateOffsetPointer\(e\); return; \}/, 'ruch myszy w trybie Offset');
  assert.match(INTER, /export function startOffsetForSelection\(\)/);
  assert.match(INTER, /export function cancelOffset\(\)/);
  assert.match(INTER, /function updateOffsetPreview\(\)/);
  assert.match(INTER, /function updateOffsetPointer\(e\)/);
  assert.match(INTER, /function commitOffset\(\)/);
  assert.match(INTER, /function handleOffsetKey\(e\)/);
  assert.match(INTER, /function handleOffsetPointerDown\(e, v\)/);
  assert.match(INTER, /offsetHud\.id = 'offset-hud'/, 'HUD offsetu');
  assert.match(INTER, /fillTpl\('offset\.hud', \{ d: store\.round\(d, 1\) \}\)/, 'live dymek „Offset: 12 mm”');
  assert.match(INTER, /fillTpl\('offset\.hudTyped', \{ v: s\.typed \}\)/, 'dymek przy wpisywaniu');
  assert.match(INTER, /const step = e\.altKey \? FINE_STEP : SNAP_STEP;/, 'snap 10 mm, Alt = 1 mm');
  assert.match(INTER, /store\.pushUndo\(i18nText\('offset\.undo'\)\)/, 'undo');
  assert.match(INTER, /applyPanelOffset\(el, d\)/);
  assert.match(INTER, /if \(k === 'Escape'\) \{ cancelOffset\(\); return true; \}/, 'Esc anuluje');
  assert.match(INTER, /if \(k === 'Enter'\)[\s\S]{0,320}commitOffset\(\)/, 'Enter zatwierdza');
  assert.match(INTER, /typedOffsetAppend\(offsetSession\.typed, k\)/, 'wpisywanie liczby');
  assert.match(INTER, /signedOffsetFromPoint\(s\.outline, local, step\)/, 'offset z pozycji myszy (+ zewnątrz / - do środka)');
  assert.match(INTER, /if \(!res\.ok\) \{ s\.error = res\.reason \|\| 'tooSmall'; updateOffsetPreview\(\); return false; \}/, 'walidacja przed zatwierdzeniem');
  assert.match(INTER, /window\.addEventListener\('keydown'[\s\S]{0,260}handleOffsetKey\(e\)/, 'klawiatura offsetu');
  // dialog „Nowa płyta”: wybór kształtu, pola warunkowe, podgląd
  assert.ok(HTML.includes('<h2 data-i18n="p.addPanel">Nowa płyta</h2>'), 'tytuł „Nowa płyta”');
  assert.ok(HTML.includes('id="ap-shape"'), 'wybór kształtu');
  assert.match(HTML, /<option value="rect" data-i18n="shape\.rect">/);
  assert.match(HTML, /<option value="triangle" data-i18n="shape\.triangle">/);
  assert.match(HTML, /<option value="trapez" data-i18n="shape\.trapez">/);
  assert.match(HTML, /<option value="corner" data-i18n="shape\.corner">/);
  assert.ok(HTML.includes('id="ap-top"') && HTML.includes('id="ap-cutx"') && HTML.includes('id="ap-cuty"'), 'pola trapezu i narożnika');
  assert.ok(HTML.includes('id="ap-shape-prev-poly"') && HTML.includes('id="ap-shape-prev"'), 'podgląd SVG');
  assert.ok(HTML.indexOf('id="ap-shape"') < HTML.indexOf('id="ap-w"'), 'kształt wybierany przed wymiarami');
  assert.match(PANEL_ADD, /buildShapePoly\(shape, d\)/);
  assert.match(PANEL_ADD, /if \(poly\) \{\s*over\.poly = poly;/, 'panel z el.poly');
  assert.match(PANEL_ADD, /i18n\.t\('shape\.panel\.' \+ shape\)/);
  assert.match(PANEL_ADD, /shapeSel\.onchange = syncShapeUi/);
  assert.match(PANEL_ADD, /prevPoly\.setAttribute\('points'/, 'podgląd kształtu na żywo');
  assert.match(PANEL_ADD, /shapeFields\(kind\)/);
  assert.match(PANEL_ADD, /f\.labels\.width/, 'etykiety pól zależne od kształtu');
  // ściągawka + limity
  assert.match(UI_CONTROLS, /<code>F<\/code> offset obrysu płyty \(Mebel\/Pokój\)/);
  assert.match(UI_CONTROLS, /tool \[move\|resize\|pencil\|measure\|guide\|offset\]/);
  assert.ok(APP.split(/\r?\n/).length < 5400, 'app.js < 5400 linii');
  assert.ok(SCENE.split(/\r?\n/).length < 5450, 'scene.js < 5450 linii');
});
