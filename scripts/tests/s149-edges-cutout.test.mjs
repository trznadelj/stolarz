// S149: „Krawędzie" (edge highlight) na płytach z wycięciami — linie także na ExtrudeGeometry/CSG,
// bez sztucznych promienistych linii na łukach (próg 28°) i bez bałaganu z triangulacji CSG.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as geom from '../../public/js/scene-geometry.js';
import { edgeGeometry, makeEdgeLines, wantsEdgeLines, edgeSourceOf, EDGE_THRESHOLD_DEG } from '../../public/js/scene-edges.js';

const EPS = 0.01;

function segments(edgeGeom) {
  const p = edgeGeom.attributes.position;
  const out = [];
  for (let i = 0; i < p.count; i += 2) {
    out.push({
      a: [p.getX(i), p.getY(i), p.getZ(i)],
      b: [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]
    });
  }
  return out;
}

function isVertical(s) { return Math.abs(s.a[2] - s.b[2]) > EPS; }

function cutoutCase() {
  const top = {
    id: 'top-s149', type: 'panel', width: 3060, height: 600, thickness: 30, materialId: 'm-sonoma18',
    cutouts: [{ type: 'sink', w: 560, d: 460, r: 40, x: 500, front: 40 }],
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  };
  const c = top.cutouts[0];
  const w = top.width, h = top.height, t = top.thickness;
  const cx = c.x - w / 2, cy = -h / 2 + c.front + c.d / 2;
  const hole = { x0: cx - c.w / 2, x1: cx + c.w / 2, y0: cy - c.d / 2, y1: cy + c.d / 2, r: c.r };
  return { top, geom: geom.cutoutPanelGeometry(top), w, h, t, hole };
}

// Czy punkt (x,y) leży na obrysie zaokrąglonego wycięcia (proste boki + łuki narożników).
function onHoleOutline(x, y, hole) {
  const { x0, x1, y0, y1, r } = hole;
  if (Math.abs(y - y0) < 0.5 && x > x0 - 0.5 && x < x1 + 0.5) return true;
  if (Math.abs(y - y1) < 0.5 && x > x0 - 0.5 && x < x1 + 0.5) return true;
  if (Math.abs(x - x0) < 0.5 && y > y0 - 0.5 && y < y1 + 0.5) return true;
  if (Math.abs(x - x1) < 0.5 && y > y0 - 0.5 && y < y1 + 0.5) return true;
  // Punkty z quadraticCurveTo (kontrola w narożniku) leżą do ~2,5 mm od okręgu wpisanego — stąd tolerancja 3.
  const corners = [[x0 + r, y0 + r], [x1 - r, y0 + r], [x1 - r, y1 - r], [x0 + r, y1 - r]];
  for (const [ccx, ccy] of corners) {
    const dx = Math.abs(x - ccx), dy = Math.abs(y - ccy);
    if (dx <= r + 0.5 && dy <= r + 0.5 && Math.abs(Math.hypot(dx, dy) - r) <= 3) return true;
  }
  return false;
}

test('S149: próg krawędzi 28° (odcina łuki wycięć 15° i walce CSG 22,5°), bez zmiany BoxGeometry', () => {
  assert.equal(EDGE_THRESHOLD_DEG, 28);
  const box = new THREE.BoxGeometry(600, 700, 18);
  const e28 = segments(edgeGeometry(box, 28));
  const e1 = segments(edgeGeometry(box, 1));
  assert.equal(e28.length, 12, 'blat bez wycięć: 12 krawędzi (jak dotąd)');
  assert.equal(e1.length, 12, 'BoxGeometry identycznie przy progu 1° i 28°');
  assert.equal(e28.filter(isVertical).length, 4, '4 pionowe krawędzie płyty');
  assert.equal(e28.filter((s) => !isVertical(s)).length, 8, '4 góra + 4 dół');
});

test('S149: blat z zaokrąglonym wycięciem — obrys otworu jest, na łukach brak promienistych linii', () => {
  const { geom: g, w, h, t, hole } = cutoutCase();
  const segs = segments(edgeGeometry(g));
  assert.equal(segs.length, 68, '68 segmentów (obrys zewn. + obrys otworu na górze/dole, bez łukowych pionów)');

  const verticals = segs.filter(isVertical);
  assert.equal(verticals.length, 4, 'tylko 4 pionowe narożniki płyty');
  for (const s of verticals) {
    for (const p of [s.a, s.b]) {
      assert.ok(Math.abs(Math.abs(p[0]) - w / 2) < 0.01 && Math.abs(Math.abs(p[1]) - h / 2) < 0.01, 'pion tylko na narożniku zewnętrznym');
    }
  }
  // brak pionowych segmentów w obrębie wycięcia (dawne „promieniste" linie z curveSegments: 6)
  const inHoleV = verticals.filter((s) => {
    const x = (s.a[0] + s.b[0]) / 2, y = (s.a[1] + s.b[1]) / 2;
    return x > hole.x0 && x < hole.x1 && y > hole.y0 && y < hole.y1;
  });
  assert.equal(inHoleV.length, 0, 'zero pionowych linii na łukach wycięcia');

  // przy progu 1° (stare zachowanie) te linie by się pojawiły — sanity check progu
  const segs1 = segments(edgeGeometry(g, 1));
  const holeV1 = segs1.filter((s) => {
    if (!isVertical(s)) return false;
    const x = (s.a[0] + s.b[0]) / 2, y = (s.a[1] + s.b[1]) / 2;
    return Math.hypot(x - (-1030), y - (-30)) < 400;
  });
  assert.ok(holeV1.length >= 20, 'próg 1° dawał promieniste linie na łuku (min. 20)');

  // obrys otworu widoczny na górze (z=+t/2) i dole (z=-t/2)
  for (const z of [t / 2, -t / 2]) {
    const face = segs.filter((s) => !isVertical(s) && Math.abs(s.a[2] - z) < EPS && Math.abs(s.b[2] - z) < EPS);
    const rim = face.filter((s) => onHoleOutline(s.a[0], s.a[1], hole) && onHoleOutline(s.b[0], s.b[1], hole));
    assert.equal(rim.length, 28, 'obrys otworu na ściance z=' + z + ': 4 proste + 4 łuki × 6 segmentów');
    for (const [label, pred] of [
      ['dół otworu', (s) => Math.abs(s.a[1] - hole.y0) < 0.5 && Math.abs(s.b[1] - hole.y0) < 0.5 && Math.abs(s.a[0] - s.b[0]) > 20],
      ['góra otworu', (s) => Math.abs(s.a[1] - hole.y1) < 0.5 && Math.abs(s.b[1] - hole.y1) < 0.5 && Math.abs(s.a[0] - s.b[0]) > 20],
      ['lewy bok', (s) => Math.abs(s.a[0] - hole.x0) < 0.5 && Math.abs(s.b[0] - hole.x0) < 0.5 && Math.abs(s.a[1] - s.b[1]) > 20],
      ['prawy bok', (s) => Math.abs(s.a[0] - hole.x1) < 0.5 && Math.abs(s.b[0] - hole.x1) < 0.5 && Math.abs(s.a[1] - s.b[1]) > 20]
    ]) {
      assert.ok(rim.some(pred), 'krawędź obrysu otworu: ' + label + ' (z=' + z + ')');
    }
    // brak śmieci w środku ścianki (segmenty nie na obrysie zewnętrznym ani otworze)
    const junk = face.filter((s) => {
      const onOuter = (p) => Math.abs(Math.abs(p[0]) - w / 2) < 0.5 || Math.abs(Math.abs(p[1]) - h / 2) < 0.5;
      return !onOuter(s.a) && !onOuter(s.b) && !(onHoleOutline(s.a[0], s.a[1], hole) && onHoleOutline(s.b[0], s.b[1], hole));
    });
    assert.equal(junk.length, 0, 'brak krawędzi w środku ścianki (z=' + z + ')');
  }
});

test('S149: prostokątne wycięcie (r=0) ma widoczne pionowe krawędzie otworu', () => {
  const top = {
    id: 'top-r0', type: 'panel', width: 1200, height: 600, thickness: 18, materialId: 'm-sonoma18',
    cutouts: [{ type: 'hob', w: 560, d: 480, r: 0, x: 600, front: 60 }]
  };
  const g = geom.cutoutPanelGeometry(top);
  const segs = segments(edgeGeometry(g));
  assert.equal(segs.length, 24, '12 zewnętrznych + 12 otworu (4 proste + 4 pionowe na każdej ściance)');
  const cx = 600 - 600, cy = -300 + 60 + 240;
  const x0 = cx - 280, x1 = cx + 280, y0 = cy - 240, y1 = cy + 240;
  const holeV = segs.filter((s) => {
    if (!isVertical(s)) return false;
    const x = s.a[0], y = s.a[1];
    return (Math.abs(x - x0) < 0.5 || Math.abs(x - x1) < 0.5) && y > y0 - 0.5 && y < y1 + 0.5;
  });
  assert.equal(holeV.length, 4, '4 pionowe krawędzie prostokątnego otworu');
});

test('S149: skos, obrys poly i poduszka dostają krawędzie bez eksplozji segmentów', () => {
  const cut = geom.cutPanelGeometry({ width: 600, height: 700, thickness: 18, cut: { left: 100, right: 20 } });
  assert.equal(segments(edgeGeometry(cut)).length, 12, 'płyta ze skosem: 12 krawędzi');
  const poly = geom.polyPanelGeometry({ width: 600, height: 700, thickness: 18, poly: [[-300, -350], [300, -350], [300, 350], [0, 350], [0, 0], [-300, 0]] });
  assert.equal(segments(edgeGeometry(poly)).length, 18, 'płyta L: 18 krawędzi (6 pionów + obrys góra/dół)');
  const pillow = geom.pillowGeometry({ width: 600, height: 380, thickness: 130 });
  const pe = segments(edgeGeometry(pillow));
  assert.ok(pe.length > 0 && pe.length <= 40, 'poduszka: czytelny obrys (16), nie 726 segmentów z beveli: ' + pe.length);
  assert.equal(pe.length, 16, 'poduszka: 16 segmentów przy progu 28°');
});

test('S149: płyta po CSG (otwory pod łączniki) — krawędzie z geometrii bazowej, bez bałaganu', () => {
  store.setState(store.emptyState('S149'));
  store.setRoom({ width: 3640, height: 2500, depth: 3640 });
  store.setOpenings([]);
  const els = templates.generateFor('szafka-kuchenna', {
    width: 600, height: 720, depth: 560, materialId: 'm-white18',
    doors: 2, drawers: 0, shelfCount: 1, connectionTop: 'confirmat', connectionBottom: 'confirmat'
  });
  store.state.elements = els;
  const panel = els.find((e) => e.type === 'panel');
  assert.ok(panel, 'płyta szafki');
  const pbase = new THREE.BoxGeometry(panel.width, panel.height, panel.thickness);
  const csg = geom.panelHolesGeometry(panel, pbase);
  assert.notEqual(csg, pbase, 'CSG zwraca nową geometrię');
  assert.ok(segments(edgeGeometry(csg)).length > 100, 'CSG bezpośrednio daje setki krawędzi-śmieci (triangulacja)');
  // tak jak w scene.js: mesh z CSG pamięta geometrię bazową
  const mesh = { isMesh: true, geometry: csg, userData: { isPanelPlate: true, edgeSourceGeometry: pbase } };
  assert.equal(wantsEdgeLines(mesh), true, 'płyta CSG dostaje linie krawędzi');
  assert.equal(edgeSourceOf(mesh), pbase, 'źródłem krawędzi jest geometria sprzed CSG');
  const lines = makeEdgeLines(edgeSourceOf(mesh));
  assert.ok(lines && lines.isLineSegments, 'LineSegments utworzone');
  assert.equal(lines.geometry.attributes.position.count / 2, 12, '12 krawędzi bazowej płyty (bez bałaganu CSG)');
  assert.equal(lines.renderOrder, 2);

  // ikony i małe okucia bez zmian
  assert.equal(wantsEdgeLines({ isMesh: true, geometry: new THREE.BoxGeometry(1, 1, 1), userData: { iconHull: true } }), false, 'iconHull pomijany');
  assert.equal(wantsEdgeLines({ isMesh: true, geometry: new THREE.CylinderGeometry(1, 1, 1, 16), userData: {} }), false, 'wałek okucia pomijany');
  assert.equal(wantsEdgeLines({ isMesh: true, geometry: new THREE.BoxGeometry(1, 1, 1), userData: {} }), true, 'BoxGeometry jak dotąd');
});

test('S149: źródła scene.js — płyty oznaczone, krawędzie z edgeSourceOf, bramka VR bez zmian', () => {
  const src = fs.readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
  assert.match(src, /if \(store\.edgeHighlight && !isConnType\(el\.type\) && !vrMode\) \{/, 'bramka trybu Krawędzie (test VR) bez zmian');
  assert.match(src, /panel\.userData\.isPanelPlate = true;/, 'płyta oznaczona isPanelPlate');
  assert.match(src, /panel\.userData\.edgeSourceGeometry = pbase;/, 'płyta pamięta geometrię bazową dla CSG');
  assert.match(src, /if \(wantsEdgeLines\(o\)\) boxes\.push\(o\);/, 'zbieranie meshy przez wantsEdgeLines');
  assert.match(src, /const lines = makeEdgeLines\(edgeSourceOf\(o\)\);/, 'linie z makeEdgeLines(edgeSourceOf)');
  assert.match(src, /if \(el\.poly \|\| el\.cut\) panel\.userData\.isPanelPlate = true;/, 'skrzydło przesuwne poly/cięte też dostaje krawędzie');
});
