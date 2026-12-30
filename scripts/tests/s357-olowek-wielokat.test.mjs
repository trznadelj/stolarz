// S357: Ołówek — dowolny wielokąt (trójkąt, trapez, dowolny kształt) → płyta o nietypowym obrysie.
// Czysta logika: punkty (0,1 mm, duplikaty), pole, bbox, samoprzecięcia, walidacja, zamykanie,
// ekstruzja (ExtrudeGeometry + el.poly), tryb Ołówka w localStorage; geometria polyPanelGeometry + krawędzie X-ray;
// project-schema (zapis/wczytanie el.poly); i18n PL/EN; źródła interaction/app/props/scene/bom/cut; limity.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as i18n from '../../public/js/i18n.js';
import * as pp from '../../public/js/pencil-pushpull.js';
import * as geom from '../../public/js/scene-geometry.js';
import { edgeGeometry } from '../../public/js/scene-edges.js';
import * as schema from '../../public/js/project-schema.js';
import * as store from '../../public/js/store.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps == null ? 0.01 : eps), (msg || '') + ': ' + a + ' != ' + b);

function memStorage(initial) {
  const m = new Map(Object.entries(initial || {}));
  return {
    getItem(k) { return m.has(String(k)) ? m.get(String(k)) : null; },
    setItem(k, v) { m.set(String(k), String(v)); },
    removeItem(k) { m.delete(String(k)); }
  };
}

const PLANE = { origin: { x: 0, y: 0, z: 0 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 1, z: 0 }, normal: { x: 0, y: 0, z: 1 } };
const TRAPEZ = [[0, 0], [400, 0], [300, 200], [100, 200]];

test('S357: punkty wielokąta — zaokrąglenie 0,1 mm, duplikaty i punkt zamknięcia', () => {
  assert.deepEqual(pp.roundPoint([12.345, 7.86]), [12.3, 7.9]);
  assert.deepEqual(pp.roundPoint(null), [0, 0]);
  // zaokrąglenie + sąsiednie duplikaty + powtórzony pierwszy punkt na końcu
  assert.deepEqual(pp.cleanPolygonPoints([[0, 0], [100.04, 0], [100.04, 0.02], [0, 50], [0, 0]]), [[0, 0], [100, 0], [0, 50]]);
  assert.deepEqual(pp.cleanPolygonPoints([[1, 1], [1.02, 1.01], [2, 2], [2, 2], [1, 1]]), [[1, 1], [2, 2]]);
  // poprawne punkty zostają (kolejność bez zmian, bez odwracania)
  assert.deepEqual(pp.cleanPolygonPoints(TRAPEZ), TRAPEZ);
  // śmieci: null, NaN, nie-liczby, krótkie pary
  assert.deepEqual(pp.cleanPolygonPoints(null), []);
  assert.deepEqual(pp.cleanPolygonPoints([[0, 0], [NaN, 5], [3, 4], [1, 'x'], [5, 6], [7]]), [[0, 0], [3, 4], [5, 6]]);
  // wiele powtórzeń punktu startowego na końcu (np. klikanie w pierwszy punkt)
  assert.deepEqual(pp.cleanPolygonPoints([[0, 0], [100, 0], [50, 80], [0, 0], [0, 0]]), [[0, 0], [100, 0], [50, 80]]);
});

test('S357: pole (shoelace), bbox i środek obrysu', () => {
  assert.equal(pp.polygonArea([[0, 0], [400, 0], [400, 300], [0, 300]]), 120000);
  assert.equal(pp.polygonArea([[0, 0], [0, 300], [400, 300], [400, 0]]), -120000, 'orientacja CW = pole ujemne');
  assert.equal(pp.polygonArea([[0, 0], [100, 0], [0, 60]]), 3000);
  assert.equal(pp.polygonArea(TRAPEZ), 60000, 'trapez: (400+200)/2 * 200');
  assert.equal(pp.polygonArea([[0, 0], [10, 0]]), 0);
  assert.equal(pp.polygonArea(null), 0);
  assert.deepEqual(pp.polygonBBox([[10, 5], [110, 5], [60, 80]]), { minX: 10, minY: 5, maxX: 110, maxY: 80, width: 100, height: 75, cx: 60, cy: 42.5 });
  assert.deepEqual(pp.polygonBBox(TRAPEZ), { minX: 0, minY: 0, maxX: 400, maxY: 200, width: 400, height: 200, cx: 200, cy: 100 });
  assert.deepEqual(pp.polygonBBox([]), { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, cx: 0, cy: 0 });
});

test('S357: samoprzecięcia obrysu (kokardka, zygzak, styk wierzchołków vs wklęsły poprawny)', () => {
  assert.equal(pp.isSelfIntersecting([[0, 0], [100, 0], [100, 100], [0, 100]]), false, 'prostokąt');
  assert.equal(pp.isSelfIntersecting([[0, 0], [100, 0], [0, 60]]), false, 'trójkąt');
  assert.equal(pp.isSelfIntersecting(TRAPEZ), false, 'trapez (wypukły)');
  assert.equal(pp.isSelfIntersecting([[0, 0], [200, 0], [200, 100], [100, 40], [0, 100]]), false, 'wklęsły bez przecięć');
  assert.equal(pp.isSelfIntersecting([[0, 0], [100, 100], [100, 0], [0, 100]]), true, 'kokardka');
  assert.equal(pp.isSelfIntersecting([[0, 0], [200, 0], [200, 100], [100, -60], [0, 100]]), true, 'zygzak przecina podstawę');
  assert.equal(pp.isSelfIntersecting([[0, 0], [100, 0], [100, 100], [0, 100], [100, 0]]), true, 'powtórzony wierzchołek poza sąsiedztwem');
  assert.equal(pp.segmentsCross([0, 0], [10, 0], [5, -5], [5, 5]), true);
  assert.equal(pp.segmentsCross([0, 0], [10, 0], [0, 5], [10, 5]), false);
  assert.equal(pp.segmentsCross([0, 0], [10, 0], [10, 0], [20, 5]), true, 'styk końcem');
});

test('S357: normalizePolygon — walidacja (tooFew/tooSmall/selfIntersect/tooMany) i orientacja CCW', () => {
  let r = pp.normalizePolygon([[0, 0], [100, 0]]);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'tooFew');
  assert.equal(pp.normalizePolygon([[0, 0], [0.04, 0], [100, 0]]).reason, 'tooFew', 'duplikaty liczone po zaokrągleniu');
  r = pp.normalizePolygon([[0, 0], [5, 0], [0, 5]]); // 12,5 mm²
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'tooSmall');
  r = pp.normalizePolygon([[0, 0], [100, 100], [100, 0], [0, 100]]);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'selfIntersect');
  // trapez
  r = pp.normalizePolygon(TRAPEZ);
  assert.equal(r.ok, true);
  assert.equal(r.reason, null);
  assert.equal(r.area, 60000);
  assert.equal(r.width, 400);
  assert.equal(r.height, 200);
  assert.deepEqual(r.center, { x: 200, y: 100 });
  assert.deepEqual(r.points, TRAPEZ);
  assert.ok(pp.polygonArea(r.points) > 0, 'wynik zawsze CCW');
  // wejście CW → odwrócone do CCW, pole dodatnie, środek i wymiary bez zmian
  r = pp.normalizePolygon([[0, 0], [0, 80], [120, 80], [120, 0]]);
  assert.equal(r.ok, true);
  assert.equal(r.area, 9600);
  assert.equal(pp.polygonArea(r.points), 9600);
  assert.deepEqual(r.center, { x: 60, y: 40 });
  assert.deepEqual(r.points, [[120, 0], [120, 80], [0, 80], [0, 0]]);
  // powtórzony punkt zamknięcia i duplikaty nie psują walidacji
  r = pp.normalizePolygon([[0, 0], [100, 0], [100.02, 0], [100, 100], [0, 100], [0, 0]]);
  assert.equal(r.ok, true);
  assert.equal(r.points.length, 4);
  assert.equal(r.area, 10000);
  // próg minimalnego pola: 10×10 mm = 100 mm² przechodzi, 9,9×10 nie
  assert.equal(pp.normalizePolygon([[0, 0], [10, 0], [10, 10], [0, 10]]).ok, true);
  assert.equal(pp.normalizePolygon([[0, 0], [9.9, 0], [9.9, 10], [0, 10]]).reason, 'tooSmall');
  // trójkąt
  r = pp.normalizePolygon([[0, 0], [200, 0], [0, 120]]);
  assert.equal(r.ok, true);
  assert.equal(r.area, 12000);
  assert.equal(r.width, 200);
  assert.equal(r.height, 120);
  // limit punktów
  const many = [];
  for (let i = 0; i < pp.MAX_POLY_POINTS + 1; i++) { const a = (i / (pp.MAX_POLY_POINTS + 1)) * Math.PI * 2; many.push([Math.cos(a) * 500, Math.sin(a) * 500]); }
  const rm = pp.normalizePolygon(many);
  assert.equal(rm.ok, false);
  assert.equal(rm.reason, 'tooMany');
  assert.equal(pp.MAX_POLY_POINTS, 64);
});

test('S357: zamykanie obrysu (canClosePolygon/shouldClosePolygon) i punkty lokalne el.poly', () => {
  assert.equal(pp.canClosePolygon([[0, 0], [10, 0]]), false);
  assert.equal(pp.canClosePolygon([[0, 0], [10, 0], [10, 10]]), true);
  assert.equal(pp.canClosePolygon([[0, 0], [0, 0], [10, 0]]), false, 'duplikat nie liczy się jako 3. punkt');
  assert.equal(pp.canClosePolygon(TRAPEZ), true);
  assert.equal(pp.shouldClosePolygon([[0, 0], [100, 0], [100, 100]], [3, 4], 10), true);
  assert.equal(pp.shouldClosePolygon([[0, 0], [100, 0], [100, 100]], [20, 0], 10), false);
  assert.equal(pp.shouldClosePolygon([[0, 0], [100, 0]], [1, 1], 10), false, 'min. 3 punkty, żeby zamknąć');
  assert.equal(pp.shouldClosePolygon([[0, 0], [100, 0], [100, 100]], { x: 0, y: 5 }, 5), true);
  assert.equal(pp.shouldClosePolygon(TRAPEZ, [0, 0], 0), true);
  assert.equal(pp.POLY_CLOSE_PX, 12);
  // lokalne punkty: środek bbox = 0,0 (format el.poly), zaokrąglenie 0,1 mm
  assert.deepEqual(pp.polygonToLocal(TRAPEZ, { x: 200, y: 100 }), [[-200, -100], [200, -100], [100, 100], [-100, 100]]);
  assert.deepEqual(pp.polygonToLocal([[0, 0], [100.04, 0], [0, 60.06]], { x: 50, y: 30 }), [[-50, -30], [50, -30], [-50, 30.1]]);
  assert.deepEqual(pp.polygonToLocal(null, null), []);
});

test('S357: extrudePolyPlacement — płyta z wielokąta (trapez, trójkąt, płaszczyzna podłogi, grubość)', () => {
  const pl = pp.extrudePolyPlacement({ origin: PLANE.origin, u: PLANE.u, v: PLANE.v, normal: PLANE.normal, points: TRAPEZ, thickness: 18 });
  assert.equal(pl.ok, true);
  assert.equal(pl.width, 400);
  assert.equal(pl.height, 200);
  assert.equal(pl.thickness, 18);
  assert.equal(pl.area, 60000);
  assert.deepEqual(pl.local, [[-200, -100], [200, -100], [100, 100], [-100, 100]]);
  assert.deepEqual(pl.center, { x: 200, y: 100, z: 0 });
  assert.deepEqual(pl.position, { x: 200, y: 100, z: 9 }, 'płyta rośnie od powierzchni wzdłuż normalnej o połowę grubości');
  // lokalne punkty mają środek bbox w 0,0 i mieszczą się w width×height
  pl.local.forEach((pt) => { assert.ok(Math.abs(pt[0]) <= pl.width / 2 + 0.05); assert.ok(Math.abs(pt[1]) <= pl.height / 2 + 0.05); });
  // wejście CW → wynik CCW, środek/pozycja policzone z bbox
  const pl2 = pp.extrudePolyPlacement({ origin: { x: 1000, y: 500, z: 0 }, u: PLANE.u, v: PLANE.v, normal: PLANE.normal, points: [[0, 0], [0, 80], [120, 80], [120, 0]], thickness: 25 });
  assert.equal(pl2.ok, true);
  assert.deepEqual(pl2.center, { x: 1060, y: 540, z: 0 });
  assert.equal(pl2.position.z, 12.5);
  assert.equal(pp.polygonArea(pl2.local) > 0, true);
  assert.deepEqual(pl2.local.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), [[-60, -40], [-60, 40], [60, -40], [60, 40]]);
  // podłoga: normalna +Y, baza u=(-1,0,0), v=(0,0,1) jak z planeBasisFor
  const pl3 = pp.extrudePolyPlacement({ origin: { x: 0, y: 0, z: 0 }, u: { x: -1, y: 0, z: 0 }, v: { x: 0, y: 0, z: 1 }, normal: { x: 0, y: 1, z: 0 }, points: [[0, 0], [400, 0], [0, 300]], thickness: 18 });
  assert.equal(pl3.ok, true);
  assert.deepEqual(pl3.center, { x: -200, y: 0, z: 150 });
  assert.deepEqual(pl3.position, { x: -200, y: 9, z: 150 });
  assert.deepEqual(pl3.local, [[-200, -150], [200, -150], [-200, 150]]);
  // grubość przycinana do [1, 100]; współrzędne zaokrąglone do 0,1 mm
  const pl4 = pp.extrudePolyPlacement({ origin: PLANE.origin, u: PLANE.u, v: PLANE.v, normal: PLANE.normal, points: [[0, 0], [100.04, 0], [0, 60.06]], thickness: 999 });
  assert.equal(pl4.thickness, 100);
  assert.equal(pl4.width, 100);
  assert.equal(pl4.height, 60.1);
  assert.equal(pl4.position.z, 50);
  assert.equal(pp.extrudePolyPlacement({ origin: PLANE.origin, u: PLANE.u, v: PLANE.v, normal: PLANE.normal, points: TRAPEZ, thickness: 0 }).thickness, 1);
  // odrzucone obrysy: zwraca ok:false + reason (nic nie tworzymy)
  const bad = pp.extrudePolyPlacement({ origin: PLANE.origin, u: PLANE.u, v: PLANE.v, normal: PLANE.normal, points: [[0, 0], [10, 0]], thickness: 18 });
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'tooFew');
  const bad2 = pp.extrudePolyPlacement({ origin: PLANE.origin, u: PLANE.u, v: PLANE.v, normal: PLANE.normal, points: [[0, 0], [100, 100], [100, 0], [0, 100]], thickness: 18 });
  assert.equal(bad2.ok, false);
  assert.equal(bad2.reason, 'selfIntersect');
});

test('S357: tryb Ołówka (Prostokąt/Wielokąt) — zapamiętany w localStorage', () => {
  assert.equal(pp.normalizePencilMode('poly'), 'poly');
  assert.equal(pp.normalizePencilMode('rect'), 'rect');
  assert.equal(pp.normalizePencilMode('xyz'), 'rect');
  assert.equal(pp.normalizePencilMode(null), 'rect');
  assert.equal(pp.STORAGE_KEY_MODE, 'stolarz.pencil.mode');
  assert.equal(pp.loadLastMode(memStorage()), 'rect', 'brak zapisu → prostokąt');
  assert.equal(pp.loadLastMode(memStorage({ [pp.STORAGE_KEY_MODE]: 'poly' })), 'poly');
  assert.equal(pp.loadLastMode(memStorage({ [pp.STORAGE_KEY_MODE]: 'abc' })), 'rect');
  const st = memStorage();
  assert.equal(pp.saveLastMode('poly', st), 'poly');
  assert.equal(st.getItem(pp.STORAGE_KEY_MODE), 'poly');
  assert.equal(pp.loadLastMode(st), 'poly');
  assert.equal(pp.saveLastMode('bzdura', st), 'rect');
  assert.equal(pp.loadLastMode(st), 'rect');
  const broken = { getItem() { throw new Error('no'); }, setItem() { throw new Error('quota'); } };
  assert.equal(pp.loadLastMode(broken), 'rect');
  assert.equal(pp.saveLastMode('poly', broken), 'poly', 'zablokowany storage nie wywala zapisu');
});

test('S357: geometria płyty wielokątnej (polyPanelGeometry) — trójkąt/trapez, UV 0..1, krawędzie X-ray', () => {
  const pl = pp.extrudePolyPlacement({ origin: PLANE.origin, u: PLANE.u, v: PLANE.v, normal: PLANE.normal, points: TRAPEZ, thickness: 18 });
  const el = { id: 'poly-s357', type: 'panel', name: 'Płyta (kształt)', width: pl.width, height: pl.height, thickness: 18, materialId: 'm-sonoma18', poly: pl.local, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  const g = geom.polyPanelGeometry(el);
  g.computeBoundingBox();
  const bb = g.boundingBox;
  near(bb.max.x - bb.min.x, 400, 0.05, 'szerokość bbox');
  near(bb.max.y - bb.min.y, 200, 0.05, 'wysokość bbox');
  near(bb.min.z, -9, 0.01, 'płyta wyśrodkowana w grubości');
  near(bb.max.z, 9, 0.01);
  assert.ok(g.attributes.position.count > 12, 'ExtrudeGeometry: licа + ściany boczne');
  // UV znormalizowane 0..1 w obrysie (tekstury oklein jak na płycie prostokątnej)
  const uv = g.attributes.uv;
  let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
  for (let i = 0; i < uv.count; i++) { umin = Math.min(umin, uv.getX(i)); umax = Math.max(umax, uv.getX(i)); vmin = Math.min(vmin, uv.getY(i)); vmax = Math.max(vmax, uv.getY(i)); }
  near(umin, 0, 1e-6); near(umax, 1, 1e-6); near(vmin, 0, 1e-6); near(vmax, 1, 1e-6);
  // krawędzie (X-ray / „Krawędzie”) liczone z geometrii bazowej płyty poly
  const eg = edgeGeometry(g);
  assert.ok(eg && eg.attributes.position.count > 0, 'krawędzie z geometrii poly');
  // trójkąt i inny trapez — bbox i grubość
  for (const pts of [[[0, 0], [200, 0], [0, 120]], [[0, 0], [300, 0], [220, 150], [80, 150]]]) {
    const p2 = pp.extrudePolyPlacement({ origin: PLANE.origin, u: PLANE.u, v: PLANE.v, normal: PLANE.normal, points: pts, thickness: 22 });
    const g2 = geom.polyPanelGeometry({ width: p2.width, height: p2.height, thickness: 22, poly: p2.local });
    g2.computeBoundingBox();
    near(g2.boundingBox.max.x - g2.boundingBox.min.x, p2.width, 0.05);
    near(g2.boundingBox.max.y - g2.boundingBox.min.y, p2.height, 0.05);
    near(g2.boundingBox.max.z - g2.boundingBox.min.z, 22, 0.01);
  }
});

test('S357: project-schema — el.poly zapisuje się i wczytuje (sanityzacja, zaokrąglenie, duplikaty)', () => {
  const proj = schema.normalizeProject({
    name: 'Wielokąt', version: 2,
    elements: [
      { id: 'e1', type: 'panel', name: 'Płyta (kształt)', width: 400, height: 200, thickness: 18, materialId: 'm-sonoma18', poly: [[-200, -100.04], [200, -100], [100, 100], [-100, 100], [-200, -100]] },
      { id: 'e2', type: 'panel', name: 'Zły', width: 400, height: 200, thickness: 18, poly: [[0, 0], [10, 0]] },
      { id: 'e3', type: 'panel', name: 'Prostokąt', width: 600, height: 400, thickness: 18, poly: 'nie' },
      { id: 'e4', type: 'panel', name: 'Kształt', width: 400, height: 200, thickness: 18, poly: [[0, 0], [400, 0], [300, 200], [100, 200]] }
    ]
  });
  const els = proj.elements;
  assert.deepEqual(els[0].poly, [[-200, -100], [200, -100], [100, 100], [-100, 100]], '0,1 mm + usunięty punkt zamknięcia');
  assert.equal(els[0].width, 400);
  assert.equal(els[0].height, 200);
  assert.equal(els[0].thickness, 18);
  assert.equal(els[0].materialId, 'm-sonoma18');
  assert.equal(els[0].name, 'Płyta (kształt)');
  assert.equal(els[1].poly, undefined, 'za mało punktów → zostaje prostokąt');
  assert.equal(els[1].width, 400);
  assert.equal(els[2].poly, undefined, 'nie-tablica → odrzucone');
  assert.equal(els[3].poly.length, 4);
  // pełna runda: serializeProject → JSON → normalizeProject
  const round = schema.normalizeProject(JSON.parse(JSON.stringify(schema.serializeProject({ ...proj, elements: [els[3]] }))));
  assert.equal(round.elements.length, 1);
  assert.deepEqual(round.elements[0].poly, [[0, 0], [400, 0], [300, 200], [100, 200]]);
  // złe wartości w punktach są pomijane (nie wywracają obrysu)
  const weird = schema.normalizeProject({ elements: [{ id: 'e5', type: 'panel', width: 300, height: 200, thickness: 18, poly: [[0, 0], [null, 5], [300, 0], [150, 'x'], [150, 150], [0, 200]] }] });
  assert.deepEqual(weird.elements[0].poly, [[0, 0], [300, 0], [150, 150], [0, 200]]);
});

test('S357: store.newPanel — płyta wielokątna ma type panel, el.poly i wymiary bbox (zaznaczanie/move/rotate/kopiowanie)', () => {
  const el = store.newPanel({ name: i18n.tIn('pencil.panel.polyName', 'pl'), width: 400, height: 200, thickness: 18, poly: [[-200, -100], [200, -100], [100, 100], [-100, 100]], edgeBanding: { top: false, bottom: false, left: false, right: false } });
  assert.equal(el.type, 'panel');
  assert.equal(el.name, 'Płyta (kształt)');
  assert.equal(el.width, 400);
  assert.equal(el.height, 200);
  assert.equal(el.thickness, 18);
  assert.equal(el.poly.length, 4);
  assert.ok(el.transform && typeof el.transform.x === 'number', 'transform jak zwykła płyta (move/rotate)');
  assert.equal(el.materialId, store.emptyState().materials[0].id, 'materiał domyślny (np. Dąb Sonoma)');
});

test('S357: i18n — klucze Ołówka-wielokąta PL/EN, parytet i podpowiedzi', () => {
  const keys = ['pencil.mode.rect', 'pencil.mode.poly', 'pencil.hud.poly', 'pencil.hud.idle', 'pencil.hint.poly', 'pencil.hint.polyClose',
    'pencil.hint.idleRect', 'pencil.hint.idlePoly', 'pencil.err.self', 'pencil.err.small', 'pencil.err.many', 'pencil.panel.polyName', 'p.polyHint'];
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
    assert.notEqual(pl, en, k + ' PL != EN');
  }
  const hudPl = i18n.tIn('pencil.hud.poly', 'pl');
  assert.match(hudPl, /\{n\}/);
  assert.match(hudPl, /\{a\}/);
  assert.match(i18n.tIn('pencil.mode.poly', 'pl'), /Wielokąt/);
  assert.match(i18n.tIn('pencil.hint.poly', 'pl'), /Klikaj|Kliknij/);
  assert.match(i18n.tIn('pencil.hint.poly', 'pl'), /Backspace/);
  assert.match(i18n.tIn('pencil.hint.poly', 'pl'), /Esc/);
  assert.match(i18n.tIn('pencil.hint.poly', 'en'), /Enter/);
  assert.match(i18n.tIn('pencil.hint.polyClose', 'pl'), /pierwszy punkt/);
  assert.match(i18n.tIn('pencil.hint.polyClose', 'en'), /first point/);
  assert.match(i18n.tIn('pencil.hint.idlePoly', 'en'), /first point/);
  assert.match(i18n.tIn('pencil.panel.polyName', 'pl'), /^Płyta \(kształt\)$/);
  assert.match(i18n.tIn('pencil.panel.polyName', 'en'), /custom shape/);
  assert.match(i18n.tIn('tool.pencilHint', 'pl'), /wielokąt/i);
  assert.match(i18n.tIn('tool.pencilHint', 'en'), /polygon/i);
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S357: interaction.js — tryb Wielokąt w HUD, klikanie punktów, zamykanie (klik/Enter/dwuklik), push/pull', () => {
  const src = readInteractionSrc();
  assert.match(src, /pencilMode = loadLastMode\(\)/);
  assert.match(src, /export function setPencilMode\(mode\)/);
  assert.match(src, /export function getPencilMode\(\)/);
  assert.match(src, /export function showPencilHudIdle\(\)/);
  assert.match(src, /dataset\.pencilMode = mode/, 'przyciski trybu w HUD');
  assert.match(src, /i18nText\(m === 'poly' \? 'pencil\.mode\.poly' : 'pencil\.mode\.rect'\)/);
  assert.match(src, /pencilMode = m;\s*saveLastMode\(m\);\s*if \(pencil\) cancelPencil\(\);/, 'zmiana trybu zapisuje wybór i anuluje sesję');
  // start sesji wielokąta: origin + pierwszy punkt w (0,0), faza 'poly'
  assert.match(src, /if \(pencilMode === 'poly'\) \{\s*pencil = \{ cam, plane, normal, u: basis\.u, v: basis\.v, q, origin: start\.clone\(\), points: \[\[0, 0\]\], start: start\.clone\(\), end: start\.clone\(\), cands, snapped: !!snapped, thickness: loadLastThickness\(\), phase: 'poly'/);
  // klik w sesji wielokąta dodaje punkt; puszczenie nic nie robi
  assert.match(src, /if \(store\.tool === 'pencil' && pencil && pencil\.phase === 'poly'\) \{ addPolyPointFromEvent\(e\); return; \}/);
  assert.match(src, /if \(pencil\.phase === 'poly'\) return; \/\/ S357/);
  assert.match(src, /function addPolyPointFromEvent\(e\)/);
  // zamykanie: klik w pierwszy punkt, Enter, dwuklik
  assert.match(src, /if \(p\.points\.length >= MIN_POLY_POINTS && Math\.hypot\(uv\[0\] - first\[0\], uv\[1\] - first\[1\]\) <= wpp \* POLY_CLOSE_PX\) \{ closePolygonSession\(\); return; \}/);
  assert.match(src, /export function onDoubleClick\(e\) \{\s*\/\/ S357[^\n]*\n\s*if \(store\.tool === 'pencil' && pencil && pencil\.phase === 'poly'\) \{ closePolygonSession\(\); return; \}/);
  assert.match(src, /if \(pencil\.phase === 'poly'\) \{ closePolygonSession\(\); return; \}/, 'Enter zamyka wielokąt');
  assert.match(src, /if \(pencil\.points\.length > 1\) \{ pencil\.points\.pop\(\); pencil\.error = null; pencil\.closeReady = false; updatePencilPreview\(\); \}/, 'Backspace cofa punkt');
  assert.match(src, /function closePolygonSession\(\)/);
  assert.match(src, /p\.phase = 'extrude';\s*p\.thickness = clampThickness\(p\.thickness \|\| loadLastThickness\(\)\);\s*p\.typed = '';\s*p\.drag = null;\s*buildPolyExtrudePreview\(pl\);/);
  assert.match(src, /function updatePolyDrawPreview\(\)/);
  assert.match(src, /pencil\.closeReady = pencil\.points\.length >= MIN_POLY_POINTS/, 'przyciąganie do pierwszego punktu (zamknięcie)');
  assert.match(src, /polyUvFromWorld\(pencil, curP\)/);
  // podgląd bryły: ExtrudeGeometry z el.poly + skala Z do grubości, pozycja wzdłuż normalnej
  assert.match(src, /new THREE\.ExtrudeGeometry\(shapeFromPolyLocal\(pl\.local\), \{ depth: 1, bevelEnabled: false \}\)/);
  assert.match(src, /pencilPolySolid\.scale\.set\(1, 1, th\)/);
  assert.match(src, /pencilPolySolid\.position\.set\(c\.x \+ n\.x \* th \/ 2, c\.y \+ n\.y \* th \/ 2, c\.z \+ n\.z \* th \/ 2\)/);
  // zapis płyty: el.poly (lokalne punkty), nazwa „Płyta (kształt)”, grubość i materiał
  assert.match(src, /function finishPolyPencil\(p\)/);
  assert.match(src, /name: i18nText\('pencil\.panel\.polyName'\)/);
  assert.match(src, /poly: pl\.local\.map\(\(pt\) => \[pt\[0\], pt\[1\]\]\)/);
  assert.match(src, /if \(p\.poly\) \{ finishPolyPencil\(p\); return; \}/);
  assert.match(src, /saveLastThickness\(t\)/);
  // HUD: liczba punktów + pole, podpowiedzi, błędy
  assert.match(src, /fillTpl\('pencil\.hud\.poly', \{ n, a: store\.round\(area, 0\) \}\)/);
  assert.match(src, /i18nText\(n >= 3 \? 'pencil\.hint\.polyClose' : 'pencil\.hint\.poly'\)/);
  assert.match(src, /i18nText\(pencilMode === 'poly' \? 'pencil\.hint\.idlePoly' : 'pencil\.hint\.idleRect'\)/);
  assert.match(src, /'pencil\.err\.self' :/);
  assert.match(src, /i18nText\('pencil\.hint\.extrude'\)/, 'push/pull grubości z HUD także dla wielokąta');
  assert.match(src, /i18nText\('pencil\.hint\.rect'\)/, 'tryb prostokąta bez zmian');
  // oś przeciągania grubości: środek bbox bryły wielokąta
  assert.match(src, /if \(p\.poly && p\.polyData\) \{/);
});

test('S357: integracja app/props/scene/bom/cut + limity app.js/scene.js', () => {
  const app = readAppSrc();
  assert.match(app, /if \(t === 'pencil' && interaction\.showPencilHudIdle\) interaction\.showPencilHudIdle\(\).*S357/);
  const props = read('public/js/props.js');
  assert.match(props, /el\.poly && \(field === 'width' \|\| field === 'height'\)/, 'zmiana wymiarów skaluje obrys');
  assert.match(props, /el\.poly = el\.poly\.map\(\(pt\) =>/);
  assert.ok(/t\('p\.polyHint'\)/.test(props) || /T\('p\.polyHint'\)/.test(read('public/js/poly-edit.js')), 'podpowiedź p.polyHint (S593: przeniesiona do poly-edit.js)');
  const scene = read('public/js/scene.js');
  assert.match(scene, /el\.poly \? polyPanelGeometry\(el\)/, 'scene.js buduje płytę poly z wielokąta');
  assert.match(scene, /panel\.userData\.isPanelPlate = true/);
  assert.match(scene, /panel\.userData\.edgeSourceGeometry = pbase/, 'krawędzie X-ray z geometrii bazowej');
  assert.match(read('public/js/scene-geometry.js'), /export function polyPanelGeometry\(el\)/);
  assert.match(read('public/js/scene-geometry.js'), /extrudePanelWithBevel\(shape, t/, 'ExtrudeGeometry z THREE.Shape');
  assert.match(read('public/js/project-schema.js'), /function normalizePoly\(raw\)/);
  assert.match(read('public/js/bom.js'), /poly: !!el\.poly/);
  assert.match(read('public/js/cut.js'), /poly: !!el\.poly/);
  assert.match(read('public/js/hints.js'), /prostokąt lub wielokąt/i);
  assert.match(read('public/js/ui-controls.js'), /rectangle or polygon/i);
  const sw = read('public/sw.js');
  assert.match(sw, /"\.\/js\/pencil-pushpull\.js"/, 'manifest SW zawiera moduł Ołówka');
  const appLines = app.split('\n').length;
  const sceneLines = scene.split('\n').length;
  assert.ok(appLines < 5400, 'app.js ' + appLines + ' linii');
  assert.ok(sceneLines < 5450, 'scene.js ' + sceneLines + ' linii');
});
