// S593: płyty wielokątne — kontur (el.poly), edycja wierzchołków, łuki (polyRadii), okleina krawędzi,
// BOM/rozkrój/DXF (LWPOLYLINE + ostrzeżenie cięcie ręczne/CNC), integracja z props/Ołówkiem.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as cut from '../../public/js/cut.js';
import * as bom from '../../public/js/bom.js';
import {
  POLY_SNAP, POLY_TOUCH_PX, POLY_MIN_VERTS, polyValid, polyBBox, polyArea, normalizePoly, rectPolyPoints,
  moveVertex, insertVertex, insertMidVertex, deleteVertex, nearestEdge, clampCornerRadius, contourPoints
} from '../../public/js/poly-contour.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S593: kontur — snap 10 mm, przesuwanie/dodawanie/usuwanie wierzchołka, min. 3', () => {
  assert.equal(POLY_SNAP, 10);
  assert.equal(POLY_TOUCH_PX, 44);
  assert.equal(POLY_MIN_VERTS, 3);
  const rect = rectPolyPoints(600, 400);
  assert.ok(polyValid(rect));
  assert.deepEqual(polyBBox(rect), { minX: -300, maxX: 300, minY: -200, maxY: 200, w: 600, h: 400, cx: 0, cy: 0 });
  assert.equal(Math.round(polyArea(rect)), 240000);
  // snap 10 mm
  const mv = moveVertex(rect, 1, 334, -206, 10);
  assert.deepEqual(mv[1], [330, -210], 'snap 10 mm');
  assert.deepEqual(rect[1], [300, -200], 'stary kontur nietkniety');
  // dodanie wierzchołka na krawędzi (dwuklik) — rzut na odcinek + snap
  const ins = insertVertex(rect, 0, 0, -198);
  assert.equal(ins.poly.length, 5, 'dodany wierzchołek');
  assert.deepEqual(ins.point, [0, -200], 'na krawędzi dolnej');
  const mid = insertMidVertex(rect, 1);
  assert.equal(mid.poly.length, 5);
  assert.deepEqual(mid.poly[2], [300, 0], 'środek prawej krawędzi');
  // usuwanie (min. 3)
  const del = deleteVertex(ins.poly, [0, 0, 0, 0, 0], 2);
  assert.equal(del.poly.length, 4);
  assert.equal(deleteVertex(rect, [0, 0, 0, 0], 0).poly.length, 3, 'z 4 → 3');
  assert.equal(deleteVertex([[0, 0], [10, 0], [0, 10]], [], 1), null, 'nie schodzi poniżej 3');
  // najbliższa krawędź (dla dwukliku)
  const near = nearestEdge(rect, 0, -205);
  assert.equal(near.edge, 0);
  assert.ok(near.dist <= 5);
});

test('S593: zaokrąglenie narożnika (łuki) — clamp promienia i ekspansja konturu', () => {
  const rect = rectPolyPoints(600, 400);
  assert.equal(clampCornerRadius(rect, 0, 10000) <= 0.45 * 400 + 1e-6, true, 'promień ograniczony do 45% krótszej krawędzi');
  const r = clampCornerRadius(rect, 0, 80);
  assert.equal(r, 80);
  const rad = [80, 0, 0, 0];
  const pts = contourPoints(rect, rad);
  assert.ok(pts.length > 4, 'łuk generuje dodatkowe punkty (' + pts.length + ')');
  assert.ok(polyValid(pts));
  // wszystkie punkty łuku w odległości <= promień od środka łuku — kontur nie wychodzi poza bbox
  const bb = polyBBox(pts);
  assert.ok(bb.minX >= -300.01 && bb.maxX <= 300.01 && bb.minY >= -200.01 && bb.maxY <= 200.01, 'łuk wewnątrz bbox');
  // bez promieni kontur = oryginalne punkty
  assert.deepEqual(contourPoints(rect, [0, 0, 0, 0]), rect);
  // normalizacja: środek bbox → 0,0, CCW
  const shifted = [[10, 20], [110, 20], [110, 80], [10, 80]];
  const norm = normalizePoly(shifted, [0, 0, 0, 0]);
  assert.equal(norm.bbox.cx, 60);
  assert.equal(norm.poly[0][0], -50);
  assert.equal(norm.poly[0][1], -30);
  assert.ok(norm.shift.x === 60 && norm.shift.y === 50);
});

test('S593: 3D/BOM — geometria poly z łukami, okleina krawędzi, BOM opis kształtu i bounding', () => {
  const geo = read('public/js/scene-geometry.js');
  assert.ok(geo.includes("from './poly-contour.js'"), 'scene-geometry importuje poly-contour');
  assert.ok(geo.includes('const contour = contourPoints(el.poly || [], el.polyRadii);'), 'polyPanelGeometry używa łuków (polyRadii)');
  assert.ok(geo.includes('export function addPolyEdgeBands(mesh, el, isIconMode)'), 'okleina krawędzi poly');
  assert.ok(geo.includes('strip.rotation.z = Math.atan2(dy, dx);'), 'paski wzdłuż krawędzi obrysu');
  const scene = read('public/js/scene.js');
  assert.ok(scene.includes('import { cutPanelGeometry, polyPanelGeometry') && scene.includes('addPolyEdgeBands'), 'scene importuje addPolyEdgeBands');
  assert.ok(scene.includes('if (el.poly) addPolyEdgeBands(panel, el, iconMode || vrMode);'), 'scene dodaje okleinę do płyt poly');
  assert.ok(scene.split('\n').length < 5100, 'scene.js < 5100 linii');
  const bomSrc = read('public/js/bom.js');
  assert.ok(bomSrc.includes('export function polyOutline(el)') && bomSrc.includes('export function polyAreaMm2(poly)'), 'BOM: polyOutline/polyAreaMm2');
  assert.ok(bomSrc.includes('bom.polyInfo') && bomSrc.includes('polyVerts'), 'BOM: opis kształtu (liczba wierzchołków, pole)');
  assert.ok(i18n.tIn('bom.polyInfo', 'pl').includes('{n}') && i18n.tIn('bom.polyInfo', 'pl').includes('{a}'), 'BOM: i18n opisu kształtu');
});

test('S593: rozkrój/DXF — bounding box, ostrzeżenie i LWPOLYLINE konturem', () => {
  resetStore(store); i18n.setLang('pl');
  const mat = store.state.materials[0];
  store.state.elements = [{
    id: 'poly-p1', type: 'panel', name: 'Trapez testowy', materialId: mat.id, width: 600, height: 400, thickness: 18,
    poly: [[-300, -200], [300, -200], [150, 200], [-150, 200]], polyRadii: [0, 0, 0, 0], grain: 0,
    transform: { x: 0, y: 500, z: 0, rx: 0, ry: 0, rz: 0 }
  }];
  const panels = cut.collectPanels();
  assert.equal(panels.length, 1);
  assert.equal(panels[0].poly, true, 'flaga poly');
  assert.equal(panels[0].polyContour.length, 4, 'kontur w danych rozkroju');
  assert.ok(panels[0].polyWarning && /wielokątna|wielokatna/i.test(panels[0].polyWarning), 'ostrzeżenie o płycie wielokątnej');
  assert.equal(panels[0].w, 600); assert.equal(panels[0].h, 400); // bounding box w rozkroju
  assert.equal(i18n.tIn('cut.polyWarning', 'pl').includes('ręczne/CNC'), true, 'i18n PL cut.polyWarning');
  assert.equal(/manual\/CNC/i.test(i18n.tIn('cut.polyWarning', 'en')), true, 'i18n EN cut.polyWarning');
  const plan = cut.computeCutPlan(cut.DEFAULT_BOARD_W, cut.DEFAULT_BOARD_H, cut.DEFAULT_KERF);
  const dxf = cut.cutDXF(plan, cut.DEFAULT_BOARD_W, cut.DEFAULT_BOARD_H);
  assert.ok(dxf.includes('LWPOLYLINE'), 'DXF ma LWPOLYLINE');
  assert.ok(dxf.includes('90\n4\n70\n1'), 'LWPOLYLINE z 4 punktami konturu poly (zamknięty 70=1)');
  // kontur poly w DXF: punkty obrysu (x = +300, y = ±200)
  assert.ok(/10\n\d+\n20\n-?\d+/.test(dxf), 'współrzędne konturu w DXF');
  const csv = cut.cutCSV(plan);
  assert.ok(csv.includes('Ostrzezenie') || csv.includes('Ostrzeżenie'), 'CSV ma kolumnę ostrzeżenia');
  const csv2 = cut.cutCSV(plan).split('\n').slice(1).join('\n');
  assert.ok(/wielok|polygon/i.test(csv2), 'CSV zawiera ostrzeżenie o płycie wielokątnej');
  const cutSrc = read('public/js/cut.js');
  assert.ok(cutSrc.includes('function dxfPoly(cx, cy, pts)'), 'dxfPoly LWPOLYLINE');
  assert.ok(cutSrc.includes('polyContour: el.poly ? contourPoints(el.poly, el.polyRadii) : null'), 'collectPanels: kontur poly');
  const standalone = read('public/js/cut-standalone.js');
  assert.ok(standalone.includes('p.polyContour') && standalone.includes('cut.polyWarning'), 'cut-standalone: kontur + ostrzeżenie');
});

test('S593: edycja konturu w props/Ołówku — przyciski, uchwyty 44 px, snap 10, dwuklik, długie przytrzymanie, promień', () => {
  const props = read('public/js/props.js');
  assert.ok(props.includes("import * as polyEdit from './poly-edit.js'"), 'props importuje poly-edit');
  assert.ok(props.includes('polyEdit.polyPanelHtml(el, t)') && props.includes('polyEdit.bindPolyProps(el)'), 'props podpina edytor konturu');
  const pe = read('public/js/poly-edit.js');
  assert.ok(pe.includes('POLY_TOUCH_PX') && pe.includes('const sz = POLY_TOUCH_PX;'), 'uchwyt 44 px (POLY_TOUCH_PX)');
  assert.ok(pe.includes('moveVertex(lastPts, idx, loc.x, loc.y, POLY_SNAP)'), 'przeciąganie ze snapem 10 mm');
  assert.ok(pe.includes("addEventListener('dblclick', onCanvasDblClick"), 'dwuklik na krawędzi dodaje wierzchołek');
  assert.ok(pe.includes('}, 550);') && pe.includes('deleteVertex(el3.poly, rad, idx)'), 'długie przytrzymanie usuwa wierzchołek');
  assert.ok(pe.includes('btn-poly-to-contour') && pe.includes('btn-poly-edit') && pe.includes('p-poly-radius'), 'UI: Zamień na kontur / Edytuj kontur / promień narożnika');
  assert.ok(pe.includes('rectPolyPoints(el.width, el.height)'), 'prostokąt → kontur (po Ołówku)');
  const i18nSrc = read('public/js/i18n.js');
  for (const k of ['poly.editBtn', 'poly.toContour', 'poly.hint', 'poly.radiusHint', 'poly.delVertex']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'i18n para: ' + k);
  }
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});
