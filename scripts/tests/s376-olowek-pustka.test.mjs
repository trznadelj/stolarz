// S376: Ołówek poza płytami — rysowanie po prowadnicach i w pustce (jak w SketchUpie).
// Czysta logika: wybór płaszczyzny (prowadnica / przecięcie prowadnic / Auto wg kamery / XZ, XY, YZ),
// start na prowadnicy w 3D (bez rzutowania na płytę), rzut punktu, siatka 10 mm, orientacja płyty (euler XYZ).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as guides from '../../public/js/guides.js';
import * as E from '../../public/js/pencil-empty.js';
import * as pp from '../../public/js/pencil-pushpull.js';
import { resetStore, resetStorage } from './helpers.mjs';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTERACTION = readInteractionSrc();
const SW = read('public/sw.js');
const APP = readAppSrc();

const X = { x: 1, y: 0, z: 0 }, Y = { x: 0, y: 1, z: 0 }, Z = { x: 0, y: 0, z: 1 };
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps == null ? 1e-6 : eps), (msg || '') + ' (' + a + ' vs ' + b + ')');
const nearVec = (a, b, eps, msg) => { near(a.x, b.x, eps, msg + ' x'); near(a.y, b.y, eps, msg + ' y'); near(a.z, b.z, eps, msg + ' z'); };

function memStorage(initial) {
  const m = new Map(Object.entries(initial || {}));
  return {
    getItem(k) { return m.has(String(k)) ? m.get(String(k)) : null; },
    setItem(k, v) { m.set(String(k), String(v)); },
    removeItem(k) { m.delete(String(k)); }
  };
}

test('S376: płaszczyzny XZ/XY/YZ i Auto wg kamery — normalne, baza u/v (u×v = normal), stała, etykiety', () => {
  assert.equal(E.normalizePencilPlaneMode('XZ'), 'xz');
  assert.equal(E.normalizePencilPlaneMode('xy'), 'xy');
  assert.equal(E.normalizePencilPlaneMode('yz'), 'yz');
  assert.equal(E.normalizePencilPlaneMode('auto'), 'auto');
  assert.equal(E.normalizePencilPlaneMode('diagonal'), 'auto');
  assert.equal(E.normalizePencilPlaneMode(null), 'auto');
  const st = memStorage();
  assert.equal(E.loadLastPlaneMode(st), 'auto', 'domyślnie Auto');
  assert.equal(E.saveLastPlaneMode('yz', st), 'yz');
  assert.equal(st.getItem(E.PENCIL_PLANE_STORAGE_KEY), 'yz');
  assert.equal(E.loadLastPlaneMode(st), 'yz');
  assert.equal(E.loadLastPlaneMode(memStorage({ [E.PENCIL_PLANE_STORAGE_KEY]: 'bzdura' })), 'auto');
  assert.equal(E.saveLastPlaneMode('bzdura', memStorage()), 'auto');

  // Podłoga (XZ): normalna +Y, baza jak planeBasisFor (u = -X, v = +Z)
  const xz = E.planeFromMode('xz', { x: 10, y: 50, z: 20 });
  nearVec(xz.normal, Y, 1e-9); nearVec(xz.u, { x: -1, y: 0, z: 0 }, 1e-9); nearVec(xz.v, Z, 1e-9);
  assert.deepEqual(xz.origin, { x: 10, y: 50, z: 20 });
  near(xz.constant, -50, 1e-6, 'y = 50 → y - 50 = 0');
  assert.equal(xz.kind, 'xz'); assert.equal(xz.source, 'forced'); assert.equal(xz.labelKey, 'pencil.plane.xz'); assert.equal(xz.mode, 'xz');
  // Ściana (XY): normalna +Z, baza u = +X, v = +Y
  const xy = E.planeFromMode('xy', { x: 0, y: 100, z: 30 });
  nearVec(xy.normal, Z, 1e-9); nearVec(xy.u, X, 1e-9); nearVec(xy.v, Y, 1e-9);
  near(xy.constant, -30, 1e-6); assert.equal(xy.kind, 'xy'); assert.equal(xy.labelKey, 'pencil.plane.xy');
  // Bok (YZ): normalna +X, baza u = -Z, v = +Y
  const yz = E.planeFromMode('yz', { x: 100, y: 0, z: 0 });
  nearVec(yz.normal, X, 1e-9); nearVec(yz.u, { x: 0, y: 0, z: -1 }, 1e-9); nearVec(yz.v, Y, 1e-9);
  near(yz.constant, -100, 1e-6); assert.equal(yz.kind, 'yz'); assert.equal(yz.labelKey, 'pencil.plane.yz');
  for (const p of [xz, xy, yz]) {
    const c = guides.cross(p.u, p.v);
    nearVec(c, p.normal, 1e-6, 'u×v = normal');
    near(guides.dot(p.normal, p.origin) + p.constant, 0, 1e-3, 'punkt leży na płaszczyźnie');
  }

  // Auto: kamera patrzy stromo w dół → podłoga XZ; patrzy w poziomie → ściana zwrócona ku kamerze
  const top = E.autoPlaneNormal({ x: 0, y: -1, z: -0.05 });
  nearVec(top.normal, Y, 1e-9); assert.equal(top.kind, 'xz'); assert.equal(top.labelKey, 'pencil.plane.xz');
  const front = E.autoPlaneNormal({ x: 0, y: -0.2, z: -0.98 });
  near(front.normal.y, 0, 1e-9, 'ściana wg kamery jest pionowa');
  near(front.normal.z, 1, 1e-3, 'normalna ściany przeciwna do kierunku patrzenia');
  near(Math.hypot(front.normal.x, front.normal.y, front.normal.z), 1, 1e-6);
  assert.equal(front.kind, 'xy'); assert.equal(front.labelKey, 'pencil.plane.autoWall');
  const side = E.autoPlaneNormal({ x: -0.9, y: -0.1, z: -0.3 });
  nearVec(side.normal, E.autoWallNormal({ x: -0.9, y: -0.1, z: -0.3 }), 1e-9);
  assert.ok(side.normal.x > 0.9, 'kamera z lewej → ściana z normalną +X');
  const autoPlane = E.planeFromMode('auto', { x: 0, y: 0, z: 0 }, { camDir: { x: 0, y: -1, z: 0 } });
  assert.equal(autoPlane.source, 'auto'); assert.equal(autoPlane.kind, 'xz');
  assert.equal(E.autoPlaneNormal({ x: 0, y: 0, z: 0 }).kind, 'xz', 'zerowy kierunek → podłoga');
  assert.equal(E.kindFromNormal({ x: 0.1, y: 0.9, z: 0.2 }), 'xz');
  assert.equal(E.kindFromNormal({ x: 0.2, y: 0.1, z: 0.9 }), 'xy');
  assert.equal(E.kindFromNormal({ x: 0.9, y: 0.1, z: 0.2 }), 'yz');
});

test('S376: płaszczyzna z prowadnic — przecięcie (rozpięta na kierunkach) i pojedyncza prowadnica (pionowa przez nią)', () => {
  // przecięcie prowadnic X i Z na podłodze: płaszczyzna pozioma przez punkt przecięcia
  const p = E.planeFromDirections({ x: 0, y: 100, z: 0 }, X, Z);
  assert.ok(p);
  nearVec(p.normal, Y, 1e-9, 'normalna +Y (dominująca oś dodatnia)');
  nearVec(p.u, X, 1e-9, 'u wzdłuż pierwszej prowadnicy');
  nearVec(p.v, { x: 0, y: 0, z: -1 }, 1e-9);
  near(p.constant, -100, 1e-6);
  nearVec(guides.cross(p.u, p.v), p.normal, 1e-6, 'prawoskrętna baza');
  near(guides.dot(X, p.normal), 0, 1e-9); near(guides.dot(Z, p.normal), 0, 1e-9);
  assert.equal(p.source, 'intersection'); assert.equal(p.labelKey, 'pencil.plane.guideIx');
  // prowadnice ukośne (obrócona płaszczyzna pozioma)
  const d1 = guides.normalizeDir({ x: 1, y: 0, z: 1 }), d2 = guides.normalizeDir({ x: 1, y: 0, z: -1 });
  const rot = E.planeFromDirections({ x: 50, y: 0, z: 50 }, d1, d2);
  near(guides.dot(d1, rot.normal), 0, 1e-6); near(guides.dot(d2, rot.normal), 0, 1e-6);
  nearVec(guides.cross(rot.u, rot.v), rot.normal, 1e-6);
  near(guides.dot(rot.normal, rot.origin) + rot.constant, 0, 1e-3);
  assert.equal(rot.kind, 'xz');
  // przecięcie pionowej ściany i poziomej podłogi (X i Y): płaszczyzna pionowa (XY), normalna +Z
  const wall = E.planeFromDirections({ x: 0, y: 0, z: 40 }, X, Y);
  nearVec(wall.normal, Z, 1e-9); assert.equal(wall.kind, 'xy');
  nearVec(wall.v, Y, 1e-9);
  // prowadnice równoległe → brak jednoznacznej płaszczyzny
  assert.equal(E.planeFromDirections({ x: 0, y: 0, z: 0 }, X, { x: -1, y: 0, z: 0 }), null);
  assert.equal(E.guidePlaneFromPair({ x: 0, y: 0, z: 0 }, { dir: X }, { dir: Z }).source, 'intersection');

  // jedna prowadnica pozioma (wzdłuż X) → pionowa płaszczyzna przez nią (normalna +Z), lokalne Y w górę
  const g = E.guidePlaneFromSingle({ x: 0, y: 100, z: 50 }, { dir: X }, { camDir: { x: 0, y: -0.2, z: -0.98 } });
  nearVec(g.normal, Z, 1e-9); nearVec(g.u, X, 1e-9); nearVec(g.v, Y, 1e-9);
  near(g.constant, -50, 1e-6, 'płaszczyzna z = 50 zawiera prowadnicę');
  assert.equal(g.source, 'guide'); assert.equal(g.labelKey, 'pencil.plane.guide'); assert.equal(g.kind, 'xy');
  nearVec(guides.cross(g.u, g.v), g.normal, 1e-6);
  // prowadnica pozioma ukośna (1,0,1) → pionowa płaszczyzna przez jej rzut, v nadal w górę
  const gd = E.guidePlaneFromSingle({ x: 0, y: 0, z: 0 }, { dir: { x: 1, y: 0, z: 1 } }, {});
  near(gd.v.y, 1, 1e-6, 'lokalne Y w górę'); near(guides.dot(gd.normal, { x: 1, y: 0, z: 1 }), 0, 1e-6, 'płaszczyzna zawiera prowadnicę');
  nearVec(guides.cross(gd.u, gd.v), gd.normal, 1e-6);
  // prowadnica wzdłuż -X: normalna -Z, v nadal +Y
  const gn = E.guidePlaneFromSingle({ x: 0, y: 0, z: 0 }, { dir: { x: -1, y: 0, z: 0 } }, {});
  nearVec(gn.normal, { x: 0, y: 0, z: -1 }, 1e-9); nearVec(gn.v, Y, 1e-9);
  // prowadnica pionowa → ściana wg kamery (Auto) przez punkt prowadnicy
  const gv = E.guidePlaneFromSingle({ x: 30, y: 200, z: 40 }, { dir: Y }, { camDir: { x: 0, y: -0.2, z: -0.98 } });
  near(gv.normal.y, 0, 1e-9); nearVec(gv.normal, { x: 0, y: 0, z: 1 }, 1e-6);
  near(guides.dot(gv.normal, gv.origin) + gv.constant, 0, 1e-3);
  assert.equal(gv.source, 'guide');
  assert.equal(E.guidePlaneFromSingle({ x: 0, y: 0, z: 0 }, null, {}), null);
});

test('S376: rzut punktu na płaszczyznę, przecięcie promienia i start na prowadnicy w 3D (bez rzutowania na płytę)', () => {
  const floor = E.planeFromMode('xz', { x: 0, y: 100, z: 0 });
  assert.deepEqual(E.projectPointOnPlane({ x: 50, y: 180, z: 30 }, floor), { x: 50, y: 100, z: 30 });
  assert.deepEqual(E.projectPointOnPlane({ x: 50, y: -20, z: 30 }, floor), { x: 50, y: 100, z: 30 });
  const wall = E.planeFromMode('xy', { x: 0, y: 0, z: 200 });
  assert.deepEqual(E.projectPointOnPlane({ x: 10, y: 20, z: 500 }, wall), { x: 10, y: 20, z: 200 });
  assert.equal(E.projectPointOnPlane({ x: 0, y: 0, z: 0 }, null), null);

  const hit = E.intersectRayPlane({ x: 0, y: 500, z: 0 }, { x: 0, y: -1, z: 0 }, E.planeFromMode('xz', { x: 0, y: 0, z: 0 }));
  assert.ok(hit); nearVec(hit.point, { x: 0, y: 0, z: 0 }, 1e-6); near(hit.t, 500, 1e-6);
  assert.equal(E.intersectRayPlane({ x: 0, y: 500, z: 0 }, { x: 0, y: 1, z: 0 }, E.planeFromMode('xz', { x: 0, y: 0, z: 0 })), null, 'promień w drugą stronę (za kamerą)');
  assert.equal(E.intersectRayPlane({ x: 0, y: 500, z: 0 }, { x: 1, y: 0, z: 0 }, E.planeFromMode('xz', { x: 0, y: 0, z: 0 })), null, 'promień równoległy do płaszczyzny');

  // prowadnica X przez początek: promień z góry w x=250 trafia w (250, 0, 0) z odległością 0
  const gx = guides.createGuide({ id: 'gx', type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' });
  const gz = guides.createGuide({ id: 'gz', type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'z' });
  const c1 = E.rayGuideClosest({ x: 250, y: 500, z: 0 }, { x: 0, y: -1, z: 0 }, gx);
  assert.deepEqual(c1.point, { x: 250, y: 0, z: 0 });
  near(c1.distance, 0, 1e-6); near(c1.rayT, 500, 1e-6); assert.equal(c1.guideId, 'gx');
  // prostopadłe prowadnice mijające się w 3D: promień (x=0, z=0) a prowadnica Z w x=200 → odległość 200
  const c2 = E.rayGuideClosest({ x: 0, y: 100, z: 0 }, { x: 0, y: -1, z: 0 }, gz);
  // gz leży w x=0,z=0 — promień z góry trafia w nią w (0,0,0)
  near(c2.distance, 0, 1e-6); assert.deepEqual(c2.point, { x: 0, y: 0, z: 0 });
  const gzOff = guides.createGuide({ id: 'gz2', type: 'axis', origin: { x: 200, y: 0, z: 0 }, axis: 'z' });
  const c3 = E.rayGuideClosest({ x: 0, y: 100, z: 0 }, { x: 0, y: -1, z: 0 }, gzOff);
  assert.deepEqual(c3.point, { x: 200, y: 0, z: 0 }); near(c3.distance, 200, 1e-6);

  // przecięcie dwóch prowadnic w 3D (guideIntersections) ma pierwszeństwo przed punktem na prowadnicy
  const cands = E.emptyGuideCandidates({ x: 5, y: 500, z: 8 }, { x: 0, y: -1, z: 0 }, [gx, gz]);
  const ixC = cands.find((c) => c.kind === 'intersection');
  assert.ok(ixC); assert.deepEqual(ixC.point, { x: 0, y: 0, z: 0 }); assert.deepEqual(ixC.guideIds, ['gx', 'gz']);
  assert.ok(cands.some((c) => c.kind === 'guide' && c.guideId === 'gx'));
  const pickIx = E.pickEmptyGuideSnap({ x: 5, y: 500, z: 8 }, { x: 0, y: -1, z: 0 }, [gx, gz], { maxDist: 400 });
  assert.equal(pickIx.kind, 'intersection'); assert.deepEqual(pickIx.point, { x: 0, y: 0, z: 0 });
  assert.equal(E.pickEmptyGuideSnap({ x: 150, y: 500, z: 3 }, { x: 0, y: -1, z: 0 }, [gx, gz], { maxDist: 0.01 }), null, 'poza progiem');
  // tolerancja w pikselach: wpp = 2 mm/px, 12 px → 24 mm
  const pickG = E.pickEmptyGuideSnap({ x: 150, y: 500, z: 3 }, { x: 0, y: -1, z: 0 }, [gx], { tolPx: 12, wpp: () => 2 });
  assert.equal(pickG.kind, 'guide'); assert.deepEqual(pickG.point, { x: 150, y: 0, z: 0 });
  assert.equal(E.pickEmptyGuideSnap({ x: 150, y: 500, z: 30 }, { x: 0, y: -1, z: 0 }, [gx], { tolPx: 12, wpp: () => 2 }), null, '30 mm > 24 mm (12 px)');
  // prowadnica za kamerą nie snapuje
  assert.equal(E.pickEmptyGuideSnap({ x: 0, y: 500, z: 0 }, { x: 0, y: 1, z: 0 }, [gx], { maxDist: 10 }), null);
  // równoległa prowadnica (snap punktu na prowadnicy, nie na wprost)
  const gx2 = guides.createGuide({ id: 'gx2', type: 'axis', origin: { x: 0, y: 0, z: 40 }, axis: 'x' });
  const par = E.pickEmptyGuideSnap({ x: 100, y: 500, z: 0 }, { x: 0, y: -1, z: 0 }, [gx, gx2], { maxDist: 200 });
  assert.equal(par.kind, 'guide'); assert.deepEqual(par.point, { x: 100, y: 0, z: 0 }, 'równoległe prowadnice nie mają przecięcia');
});

test('S376: resolveEmptyStart — start na prowadnicy/przecięciu, wymuszona płaszczyzna, Auto podłoga/ściana, brak trafienia', () => {
  const gx = guides.createGuide({ id: 'gx', type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' });
  const gz = guides.createGuide({ id: 'gz', type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'z' });
  const camDir = { x: 0, y: -0.3, z: -0.95 };

  // 1) przecięcie dwóch prowadnic w 3D → punkt startu = przecięcie, płaszczyzna rozpięta na kierunkach
  const ix = E.resolveEmptyStart({ rayOrigin: { x: 5, y: 500, z: 8 }, rayDir: { x: 0, y: -1, z: 0 }, camDir, mode: 'auto', guides: [gx, gz], wpp: () => 2, tolPx: 12 });
  assert.ok(ix); assert.equal(ix.kind, 'intersection'); assert.equal(ix.snapped, true);
  assert.deepEqual(ix.point, { x: 0, y: 0, z: 0 });
  assert.deepEqual(ix.guideIds, ['gx', 'gz']);
  nearVec(ix.plane.normal, Y, 1e-9); assert.equal(ix.plane.source, 'intersection');
  assert.equal(ix.planeLabelKey, 'pencil.plane.guideIx'); assert.equal(ix.startLabelKey, 'snap.kind.intersection');
  // 2) pojedyncza prowadnica w 3D → start na niej, płaszczyzna pionowa przez prowadnicę
  const one = E.resolveEmptyStart({ rayOrigin: { x: 150, y: 500, z: 4 }, rayDir: { x: 0, y: -1, z: 0 }, camDir, mode: 'auto', guides: [gx], wpp: () => 2, tolPx: 12 });
  assert.ok(one); assert.equal(one.kind, 'guide'); assert.deepEqual(one.point, { x: 150, y: 0, z: 0 });
  nearVec(one.plane.normal, Z, 1e-9); nearVec(one.plane.v, Y, 1e-9);
  assert.equal(one.plane.source, 'guide'); assert.equal(one.planeLabelKey, 'pencil.plane.guide');
  assert.equal(one.startLabelKey, 'snap.kind.guide');
  // 2b) start tuż nad prowadnicą na wysokości y=120 (prowadnica pozioma podniesiona) — punkt startu zostaje w 3D na prowadnicy
  const gHigh = guides.createGuide({ id: 'gh', type: 'axis', origin: { x: 0, y: 120, z: 0 }, axis: 'x' });
  const hi = E.resolveEmptyStart({ rayOrigin: { x: 80, y: 520, z: 3 }, rayDir: { x: 0, y: -1, z: 0 }, camDir, mode: 'auto', guides: [gHigh], wpp: () => 2, tolPx: 12 });
  assert.equal(hi.point.y, 120, 'start na prowadnicy w 3D, bez rzutowania na podłogę/płytę');
  assert.deepEqual(hi.point, { x: 80, y: 120, z: 0 });
  // 3) wymuszona płaszczyzna (HUD): punkt startu na prowadnicy, ale orientacja z przycisku Ściana (XY)
  const forced = E.resolveEmptyStart({ rayOrigin: { x: 150, y: 500, z: 4 }, rayDir: { x: 0, y: -1, z: 0 }, camDir, mode: 'xy', guides: [gx], wpp: () => 2, tolPx: 12 });
  assert.equal(forced.kind, 'guide'); assert.deepEqual(forced.point, { x: 150, y: 0, z: 0 });
  nearVec(forced.plane.normal, Z, 1e-9); assert.equal(forced.plane.source, 'forced'); assert.equal(forced.planeLabelKey, 'pencil.plane.xy');
  // 4) brak prowadnic i powierzchni: Auto przy kamerze z góry → podłoga XZ (y = 0)
  const floor = E.resolveEmptyStart({ rayOrigin: { x: 10, y: 500, z: 20 }, rayDir: { x: 0, y: -1, z: 0 }, camDir: { x: 0, y: -1, z: 0 }, mode: 'auto', guides: [] });
  assert.ok(floor); assert.equal(floor.kind, null); assert.equal(floor.snapped, false);
  assert.deepEqual(floor.point, { x: 10, y: 0, z: 20 });
  nearVec(floor.plane.normal, Y, 1e-9); near(floor.plane.constant, 0, 1e-6);
  assert.equal(floor.planeLabelKey, 'pencil.plane.xz'); assert.equal(floor.plane.source, 'auto');
  // 4b) Auto przy kamerze z przodu → ściana wg kamery (normalna pozioma przeciwna do patrzenia)
  const wall = E.resolveEmptyStart({ rayOrigin: { x: 50, y: 100, z: 500 }, rayDir: { x: 0, y: -0.2, z: -0.98 }, camDir: { x: 0, y: -0.2, z: -0.98 }, mode: 'auto', guides: [] });
  assert.ok(wall); near(wall.point.z, 0, 1e-6, 'punkt na ścianie z=0'); near(wall.point.x, 50, 1e-6);
  nearVec(wall.plane.normal, { x: 0, y: 0, z: 1 }, 1e-6); assert.equal(wall.planeLabelKey, 'pencil.plane.autoWall');
  // 5) wymuszona płaszczyzna bez prowadnic: YZ (x = 0) — punkt przecięcia promienia z płaszczyzną
  const yz = E.resolveEmptyStart({ rayOrigin: { x: 300, y: 100, z: 200 }, rayDir: { x: -1, y: 0, z: 0 }, camDir, mode: 'yz', guides: [] });
  assert.deepEqual(yz.point, { x: 0, y: 100, z: 200 }); nearVec(yz.plane.normal, X, 1e-9);
  assert.equal(yz.planeLabelKey, 'pencil.plane.yz'); assert.equal(yz.plane.source, 'forced');
  // 6) prowadnice wyłączone (showGuides=false) → prowadnica ignorowana, start na płaszczyźnie Auto
  const noG = E.resolveEmptyStart({ rayOrigin: { x: 5, y: 500, z: 8 }, rayDir: { x: 0, y: -1, z: 0 }, camDir: { x: 0, y: -1, z: 0 }, mode: 'auto', guides: [gx, gz], showGuides: false });
  assert.equal(noG.kind, null); near(noG.point.y, 0, 1e-6);
  // 7) prowadnica daleko od kursora → zwykły start na płaszczyźnie (nie łapie odległej prowadnicy)
  const far = E.resolveEmptyStart({ rayOrigin: { x: 300, y: 500, z: 300 }, rayDir: { x: 0, y: -1, z: 0 }, camDir: { x: 0, y: -1, z: 0 }, mode: 'auto', guides: [gx, gz], wpp: () => 2, tolPx: 12 });
  assert.equal(far.kind, null); assert.deepEqual(far.point, { x: 300, y: 0, z: 300 });
  // 8) promień równoległy do wymuszonej płaszczyzny → brak startu (null)
  assert.equal(E.resolveEmptyStart({ rayOrigin: { x: 0, y: 100, z: 0 }, rayDir: { x: 0, y: 0, z: -1 }, camDir, mode: 'xz', guides: [] }), null);
  assert.equal(E.resolveEmptyStart({ rayOrigin: null, rayDir: { x: 0, y: -1, z: 0 }, camDir, mode: 'auto', guides: [] }), null);
});

test('S376: siatka 10 mm i transform płyty na pionowych/obróconych płaszczyznach (euler XYZ z bazy u/v/normal)', () => {
  // siatka 10 mm w układzie płaszczyzny (origin/u/v); domyślnie GRID_STEP = 10
  const floor = E.planeFromMode('xz', { x: 0, y: 0, z: 0 });
  assert.equal(E.GRID_STEP, 10);
  assert.deepEqual(E.snapPointToGrid({ x: 13, y: 0, z: 27 }, floor), { x: 10, y: 0, z: 30 });
  assert.deepEqual(E.snapPointToGrid({ x: -14, y: 0, z: 24 }, floor), { x: -10, y: 0, z: 20 });
  assert.deepEqual(E.snapPointToGrid({ x: 13, y: 0, z: 27 }, floor, 50), { x: 0, y: 0, z: 50 });
  // siatka przesuwa się z punktem startu (prowadnica w punkcie 100,0,100)
  const gPlane = E.guidePlaneFromSingle({ x: 100, y: 100, z: 100 }, { dir: X }, {});
  // płaszczyzna pionowa z=100: u=+X, v=+Y; punkt (112, 104, 100) → względem startu (12, 4) → (10, 0) → (110, 100, 100)
  assert.deepEqual(E.snapPointToGrid({ x: 112, y: 104, z: 100 }, { origin: { x: 100, y: 100, z: 100 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 1, z: 0 } }), { x: 110, y: 100, z: 100 });
  assert.equal(E.snapPointToGrid({ x: 1, y: 1, z: 1 }, null), null);
  assert.ok(gPlane && E.GRID_MINOR === 50 && E.GRID_MAJOR === 250 && E.GRID_EXTENT === 1500);

  // euler XYZ z bazy = to samo co THREE.Euler().setFromQuaternion(makeBasis(u, v, normal), 'XYZ')
  const bases = [
    E.planeFromMode('xy', { x: 0, y: 0, z: 200 }), // ściana pionowa
    E.planeFromMode('xz', { x: 0, y: 0, z: 0 }), // podłoga
    E.planeFromMode('yz', { x: 50, y: 0, z: 0 }), // bok
    E.planeFromDirections({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 1 }, { x: 1, y: 0, z: -1 }), // obrócona podłoga z przecięcia prowadnic
    E.guidePlaneFromSingle({ x: 0, y: 100, z: 50 }, { dir: X }, {}) // pionowa płaszczyzna prowadnicy
  ];
  bases.forEach((pl, i) => {
    const eu = E.eulerFromBasis(pl.u, pl.v, pl.normal);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
      new THREE.Vector3(pl.u.x, pl.u.y, pl.u.z), new THREE.Vector3(pl.v.x, pl.v.y, pl.v.z), new THREE.Vector3(pl.normal.x, pl.normal.y, pl.normal.z)));
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    near(eu.x, e.x, 1e-6, 'euler x #' + i); near(eu.y, e.y, 1e-6, 'euler y #' + i); near(eu.z, e.z, 1e-6, 'euler z #' + i);
    // obrót z tych kątów odtwarza lokalne osie płyty (X→u, Y→v, Z→normal) — poprawne pionowe/obrócone płyty
    const er = new THREE.Euler(eu.x, eu.y, eu.z, 'XYZ');
    const ax = (x, y, z) => new THREE.Vector3(x, y, z).applyEuler(er);
    assert.ok(ax(1, 0, 0).distanceTo(new THREE.Vector3(pl.u.x, pl.u.y, pl.u.z)) < 1e-6, 'oś X płyty = u #' + i);
    assert.ok(ax(0, 1, 0).distanceTo(new THREE.Vector3(pl.v.x, pl.v.y, pl.v.z)) < 1e-6, 'oś Y płyty = v #' + i);
    assert.ok(ax(0, 0, 1).distanceTo(new THREE.Vector3(pl.normal.x, pl.normal.y, pl.normal.z)) < 1e-6, 'oś Z płyty = normal #' + i);
  });

  // umiejscowienie płyty na ścianie (XY) i na obróconej płaszczyźnie z prowadnic
  const wallPl = E.planeFromMode('xy', { x: 0, y: 0, z: 200 });
  const a = pp.extrudePlacement({ start: { x: 0, y: 0, z: 200 }, u: wallPl.u, v: wallPl.v, normal: wallPl.normal, du: 600, dv: 400, thickness: 18 });
  assert.deepEqual(a.center, { x: 300, y: 200, z: 200 });
  assert.deepEqual(a.position, { x: 300, y: 200, z: 209 }, 'płyta rośnie od płaszczyzny wzdłuż normalnej (+Z)');
  const rotPl = E.planeFromDirections({ x: 0, y: 300, z: 0 }, { x: 1, y: 0, z: 1 }, { x: 1, y: 0, z: -1 });
  const b = pp.extrudePlacement({ start: { x: 0, y: 300, z: 0 }, u: rotPl.u, v: rotPl.v, normal: rotPl.normal, du: 400, dv: 200, thickness: 18 });
  const c = { x: b.center.x - 0, y: b.center.y - 300, z: b.center.z - 0 };
  near(guides.dot(c, rotPl.normal), 0, 1e-6, 'środek płyty leży w płaszczyźnie rysowania');
  nearVec({ x: b.position.x - b.center.x, y: b.position.y - b.center.y, z: b.position.z - b.center.z }, guides.scale(rotPl.normal, 9), 1e-6, 'przesunięcie bryły = normalna * grubość/2');
  nearVec({ x: b.position.x - b.center.x, y: b.position.y - b.center.y, z: b.position.z - b.center.z }, guides.scale(rotPl.normal, 9), 1e-6);
});

test('S376: interaction.js — start w pustce, siatka/hover, HUD płaszczyzn i zachowane snapy S362', () => {
  const imp = INTERACTION.split('\n').find((l) => l.includes("from './pencil-empty.js'")) || '';
  ['normalizePencilPlaneMode', 'loadLastPlaneMode', 'saveLastPlaneMode', 'resolveEmptyStart', 'snapPointToGrid', 'GRID_STEP', 'GRID_MINOR', 'GRID_MAJOR', 'GRID_EXTENT', 'EMPTY_SNAP_PX'].forEach((k) => {
    assert.ok(new RegExp('\\b' + k + '\\b').test(imp), 'import z pencil-empty.js: ' + k);
  });
  // start w pustce w onPointerDown (gdy brak trafienia w płytę): najpierw próba prowadnic 3D / płaszczyzny z HUD
  assert.ok(INTERACTION.includes('function resolveEmptyPencilStart(cam)') && INTERACTION.includes('function startEmptyPencilSession(v, empty)'));
  assert.ok(INTERACTION.includes('const empty = resolveEmptyPencilStart(cam);') && INTERACTION.includes('if (empty) startEmptyPencilSession(v, empty);'));
  assert.ok(INTERACTION.includes('if (!h) {') && INTERACTION.includes('mode: pencilPlaneMode, guides, showGuides: store.showGuides !== false'));
  assert.ok(INTERACTION.includes('empty: true, planeLabelKey: empty.planeLabelKey'), 'sesje Prostokąta i Wielokąta w pustce pamiętają płaszczyznę');
  assert.ok((INTERACTION.match(/empty: true, planeLabelKey/g) || []).length >= 2, 'oba tryby (rect i poly)');
  assert.ok(INTERACTION.includes('pencilMode === \'poly\' && pencilTarget === \'cut\') { pencilNotice = \'pencil.err.cutNoPanel\'; updatePencilHud(0, 0); return; }'), 'Wytnij nie rysuje w pustce');
  // siatka podglądu na płaszczyźnie rysowania — tylko w pustce i tylko podczas rysowania (poza push/pull)
  assert.ok(INTERACTION.includes('function ensurePencilGrid()') && INTERACTION.includes('function setPencilGridAt(point, u, v, normal, q)'));
  assert.ok(INTERACTION.includes('function syncPencilGrid()') && INTERACTION.includes('if (!pencil || !pencil.empty || pencil.phase === \'extrude\') { hidePencilGrid(); return; }'));
  assert.ok(INTERACTION.includes('GRID_MINOR, 0x8fd8ff, 0.16') && INTERACTION.includes('GRID_MAJOR, 0x8fd8ff, 0.42'), 'drobna i grubsza siatka');
  assert.ok(INTERACTION.includes('function updatePencilIdleHover(e)') && INTERACTION.includes('if (store.tool === \'pencil\' && !pencil) { updatePencilIdleHover(e); return; }'), 'podgląd płaszczyzny/markera przed kliknięciem');
  assert.ok(INTERACTION.includes('hidePencilGrid();') && INTERACTION.includes('function hidePencilIdleHover()'));
  assert.ok(INTERACTION.includes('function emptyHoverHintText(es)') && INTERACTION.includes('pencil.hint.emptyHover'));
  // snap do siatki 10 mm w pustce (rect + poly podgląd i klik), z zachowaniem kolejności: narożnik/prowadnica mają pierwszeństwo
  assert.ok(INTERACTION.includes('function gridSnapPoint(p, pt)') && INTERACTION.includes('snapPointToGrid(toPlainV(pt)'));
  assert.ok(INTERACTION.includes('if (pencil.empty && !res.snapped) { pencil.end.copy(gridSnapPoint(pencil, pencil.end)); pencil.snapped = true; pencil.snapKind = \'grid\'; }'));
  assert.ok(INTERACTION.includes('if (pencil.empty && !snappedP) { const gp = gridSnapPoint(pencil, curP); if (gp) { curP = gp; snappedP = true; kindP = \'grid\'; } }'));
  assert.ok(INTERACTION.includes('if (p.empty && !res.snapped) cur = gridSnapPoint(p, cur);'));
  assert.ok(INTERACTION.includes("grid: 'snap.kind.grid'") && INTERACTION.includes("grid: 0x9fb3c8") && INTERACTION.includes("grid: '#9fb3c8'"), 'rodzaj snapu „siatka”');
  // S362 nadal bez zmian: te same linie snapa na płaszczyźnie (narożnik / prowadnica / przecięcie prowadnic)
  assert.match(INTERACTION, /const resP = resolvePlaneSnap\(hp, pencil\.plane, pencil\.normal, pencil\.cands, wppP \* 12\);/);
  assert.match(INTERACTION, /const res = resolvePlaneSnap\(p, pencil\.plane, pencil\.normal, pencil\.cands, wpp \* 12\);/);
  assert.match(INTERACTION, /const res = resolvePlaneSnap\(raw, p\.plane, p\.normal, p\.cands, wpp \* 12\);/);
  assert.match(INTERACTION, /const snapStart = resolvePlaneSnap\(h\.point, plane, normal, cands, wpp \* 12\);/);
  assert.ok((INTERACTION.match(/resolvePlaneSnap\(/g) || []).length >= 6, 'snap płaszczyzny nadal wspólny dla Prostokąta i Wielokąta (w tym pustka)');
  // HUD: przyciski płaszczyzny Auto | Podłoga (XZ) | Ściana (XY) | Bok (YZ) + etykieta płaszczyzny w podpowiedzi
  assert.ok(INTERACTION.includes("pencilHudPlanes = { auto: mkP('auto'), xz: mkP('xz'), xy: mkP('xy'), yz: mkP('yz') }"));
  assert.ok(INTERACTION.includes('b.dataset.pencilPlane = mode') && INTERACTION.includes('export function setPencilPlaneMode(mode)'));
  assert.ok(INTERACTION.includes('export function getPencilPlaneMode()') && INTERACTION.includes('saveLastPlaneMode(m)'));
  assert.ok(INTERACTION.includes("b.textContent = i18nText(m === 'auto' ? 'pencil.plane.auto' : ('pencil.plane.' + m))"));
  assert.ok(INTERACTION.includes('function pencilPlaneBadge(p)') && INTERACTION.includes("fillTpl('pencil.plane.label', { p: i18nText(p.planeLabelKey) })"));
  assert.ok(INTERACTION.includes('const planeBadge = pencil.empty ? pencilPlaneBadge(pencil) : \'\';'));
  assert.ok(INTERACTION.includes('pencilPlaneMode = loadLastPlaneMode()') && INTERACTION.includes('if (pencil) cancelPencil();'), 'zmiana płaszczyzny anuluje trwającą sesję');

  assert.ok(SW.includes('./js/pencil-empty.js'), 'service worker cache zawiera pencil-empty.js');
  const appLines = APP.split('\n').length;
  const sceneLines = read('public/js/scene.js').split('\n').length;
  assert.ok(appLines < 5400, 'app.js < 5400 (jest ' + appLines + ')');
  assert.ok(sceneLines < 5450, 'scene.js < 5450 (jest ' + sceneLines + ')');
});

test('S376: i18n PL/EN płaszczyzn i siatki + parytet; przełącznik płaszczyzny w interakcji (localStorage)', async () => {
  const keys = ['pencil.plane.auto', 'pencil.plane.xz', 'pencil.plane.xy', 'pencil.plane.yz', 'pencil.plane.label', 'pencil.plane.guide',
    'pencil.plane.guideIx', 'pencil.plane.autoWall', 'pencil.hint.emptyHover', 'snap.kind.grid'];
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && en && pl !== k && en !== k, 'i18n PL/EN: ' + k);
  }
  for (const k of ['pencil.plane.xz', 'pencil.plane.xy', 'pencil.plane.yz', 'pencil.plane.label', 'pencil.plane.guide', 'pencil.plane.guideIx',
    'pencil.plane.autoWall', 'pencil.hint.emptyHover', 'snap.kind.grid']) {
    assert.notEqual(i18n.tIn(k, 'pl'), i18n.tIn(k, 'en'), 'różne tłumaczenia PL/EN: ' + k);
  }
  assert.match(i18n.tIn('pencil.plane.label', 'pl'), /\{p\}/);
  assert.match(i18n.tIn('pencil.hint.emptyHover', 'en'), /\{p\}/);
  i18n.setLang('pl');
  assert.equal(i18n.t('pencil.plane.xz'), 'Podłoga (XZ)');
  assert.equal(i18n.t('pencil.plane.label'), 'Płaszczyzna: {p}');
  assert.equal(i18n.t('snap.kind.grid'), 'siatka');
  i18n.setLang('en');
  assert.equal(i18n.t('pencil.plane.yz'), 'Side (YZ)');
  assert.equal(i18n.t('snap.kind.grid'), 'grid');
  i18n.setLang('pl');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet PL/EN zachowany');

  // przełącznik płaszczyzny w interakcji: zapamiętany wybór, normalizacja, brak wycieku między testami
  if (typeof globalThis.window.addEventListener !== 'function') globalThis.window.addEventListener = () => {};
  const inter = await import('../../public/js/interaction.js');
  resetStore(store); resetStorage(); i18n.setLang('pl');
  assert.equal(typeof inter.setPencilPlaneMode, 'function');
  assert.equal(typeof inter.getPencilPlaneMode, 'function');
  assert.equal(inter.getPencilPlaneMode(), 'auto', 'domyślnie Auto');
  inter.setPencilPlaneMode('xy');
  assert.equal(inter.getPencilPlaneMode(), 'xy');
  assert.equal(localStorage.getItem(E.PENCIL_PLANE_STORAGE_KEY), 'xy', 'wybór zapisany w localStorage');
  inter.setPencilPlaneMode('bzdura');
  assert.equal(inter.getPencilPlaneMode(), 'auto', 'nieznany tryb → Auto');
  inter.setPencilPlaneMode('xz');
  assert.equal(inter.getPencilPlaneMode(), 'xz');
  resetStorage();
});
