// S340: gizmo rozciągania płyt (uchwyty ±X/±Y/±Z na ściankach, żywy wymiar w dymku, wpisywanie wymiaru,
// snap do długości sąsiedniej płyty, Shift = krok 10 mm, Alt = 1 mm, Esc anuluje, ukrycie w Prezentacji/Rzucie/TV).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as gz from '../../public/js/resize-gizmo.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const INTERACT = readInteractionSrc();
const APP = readAppSrc();
const SW = read('public/sw.js');
const GIZMO_SRC = read('public/js/resize-gizmo.js');

function mkPanel(over) {
  const el = store.newPanel(Object.assign({ name: 'Bok', width: 600, height: 400, thickness: 18 }, over || {}));
  el.transform = Object.assign({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }, (over && over.transform) || {});
  return el;
}

function near(a, b, eps) { assert.ok(Math.abs(a - b) <= (eps || 0.011), a + ' ≈ ' + b); }

function makeCam() {
  const cam = new THREE.PerspectiveCamera(50, 1280 / 720, 1, 20000);
  cam.position.set(0, 0, 1200);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

test('S340: geometria gizmo — 6 strzałek ±X/±Y/±Z tuż za ściankami płyty (poza bryłą)', () => {
  const el = mkPanel({ width: 600, height: 400, thickness: 18 });
  const specs = gz.gizmoHandleSpecs(el);
  assert.equal(specs.length, 6, '3 osie × 2 strony');
  for (const axis of ['x', 'y', 'z']) {
    const s = specs.filter((h) => h.axis === axis);
    assert.equal(s.length, 2, axis + ': dwa uchwyty');
    assert.deepEqual(s.map((h) => h.sign).sort(), [-1, 1], axis + ': ±');
    const field = axis === 'x' ? 'width' : (axis === 'y' ? 'height' : 'thickness');
    assert.ok(s.every((h) => h.field === field), axis + ': pole ' + field);
    const dim = axis === 'x' ? 600 : (axis === 'y' ? 400 : 18);
    s.forEach((h) => {
      assert.equal(h.size, dim, axis + ': wymiar bazowy');
      const c = h.baseWorld[axis];
      near(c, h.sign * (dim / 2 + 4), 0.001); // start tuż za ścianką (gap 4 mm)
      assert.ok(Math.abs(c) > dim / 2, axis + ': podstawa poza bryłą płyty');
      near(h.dirWorld[axis], h.sign, 0.001);
      assert.ok(h.len >= 40, axis + ': długość strzałki');
      // grot wychodzi na zewnątrz ścianki
      assert.ok(Math.abs(c) + h.len > dim / 2 + 20, axis + ': grot na zewnątrz ścianki');
    });
  }
  // Szuflada/rama: oś Z zmienia głębokość (depth), nie grubość.
  const dr = { type: 'drawer', width: 500, height: 150, depth: 500, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  assert.equal(gz.gizmoField(dr, 'z'), 'depth');
  assert.equal(gz.gizmoDims(dr).z, 500);
  const drZ = gz.gizmoHandleSpecs(dr).filter((h) => h.axis === 'z');
  assert.ok(drZ.every((h) => h.field === 'depth'), 'szuflada: Z = głębokość');
});

test('S340: grupa meshy gizmo — małe strzałki z priorytetowym userData, widoczne ponad płytą', () => {
  const el = mkPanel({ width: 640, height: 720, thickness: 18 });
  const { group, meshes, specs } = gz.createGizmoHandles(el);
  assert.equal(group.name, 'resize-gizmo');
  assert.equal(group.children.length, 6, '6 strzałek');
  assert.equal(meshes.length, 12, 'trzon + grot na każdą strzałkę');
  assert.equal(specs.length, 6);
  for (const m of meshes) {
    assert.equal(m.userData.gizmoHandle, true, 'userData.gizmoHandle (raycast uchwytów)');
    assert.equal(m.userData.gizmoEl, el.id);
    assert.ok(['x', 'y', 'z'].includes(m.userData.gizmoAxis));
    assert.equal(Math.abs(m.userData.gizmoSign), 1);
    assert.ok(m.userData.gizmoDir && m.userData.gizmoQuat, 'oś i obrót w userData');
    assert.equal(m.material.depthTest, false, 'rysowane nad płytą');
    assert.ok(m.renderOrder >= 2500);
    assert.ok(m.geometry.type === 'CylinderGeometry' || m.geometry.type === 'ConeGeometry');
  }
  // różne kolory osi (X czerwony, Y zielony, Z niebieski)
  const col = (axis) => meshes.find((m) => m.userData.gizmoAxis === axis).userData.gizmoBaseColor;
  assert.notEqual(col('x'), col('y'));
  assert.notEqual(col('y'), col('z'));
});

test('S340: obrót płyty — osie uchwytów i zmiana wymiaru liczone w świecie (ry=90°, rx=90°)', () => {
  const el = mkPanel({ width: 600, height: 400, thickness: 18 });
  el.transform.ry = Math.PI / 2;
  const sx = gz.gizmoHandleSpecs(el).filter((h) => h.axis === 'x' && h.sign > 0)[0];
  near(sx.dirWorld.x, 0, 1e-6);
  near(sx.dirWorld.z, -1, 1e-6); // lokalne +X po obrocie o 90° w Y wskazuje światowe −Z
  near(sx.baseWorld.z, -(300 + 4), 0.01);
  near(sx.baseWorld.x, 0, 0.01);
  const sy = gz.gizmoHandleSpecs(el).filter((h) => h.axis === 'y' && h.sign > 0)[0];
  near(sy.dirWorld.y, 1, 1e-6); // oś Y bez zmian przy obrocie w Y

  const elX = mkPanel({ width: 600, height: 400, thickness: 18 });
  elX.transform.rx = Math.PI / 2; // sam obrót w X: lokalne +Z → światowe −Y
  const sz = gz.gizmoHandleSpecs(elX).filter((h) => h.axis === 'z' && h.sign > 0)[0];
  near(sz.dirWorld.y, -1, 1e-6);
  assert.equal(sz.field, 'thickness');

  // rozciąganie +X obróconej płyty (ry=90°) przesuwa środek wzdłuż światowego −Z, szerokość rośnie
  const el2 = mkPanel({ width: 600, height: 400, thickness: 18, transform: { x: 100, y: 200, z: 50, ry: Math.PI / 2 } });
  const r = gz.stretchElement(el2, { axis: 'x', sign: 1, origSize: 600, deltaLocal: 40, origX: 100, origY: 200, origZ: 50, q: gz.quatForEl(el2) });
  assert.ok(r);
  assert.equal(el2.width, 640, 'szerokość 600 → 640');
  near(el2.transform.x, 100, 0.001);
  near(el2.transform.z, 30, 0.001); // środek o 20 mm w kierunku −Z; ściana −X została na miejscu
  near(el2.transform.y, 200, 0.001);
});

test('S340: zmiana wymiaru — tylko ciągnięta strona rośnie, przeciwna zostaje (X/Y/Z, ±)', () => {
  const el = mkPanel({ width: 600, height: 400, thickness: 18, transform: { x: 100, y: 200, z: 50 } });
  const base = () => ({ axis: 'x', sign: 1, origSize: 600, deltaLocal: 0, origX: 100, origY: 200, origZ: 50, q: new THREE.Quaternion() });

  let r = gz.stretchElement(el, Object.assign(base(), { deltaLocal: 40 }));
  assert.equal(r.field, 'width');
  assert.equal(el.width, 640);
  near(el.transform.x, 120, 0.001);
  near(el.transform.y, 200, 0.001);
  near(el.transform.z, 50, 0.001);
  // ściana −X (przeciwna) nadal na x = 100 − 300 = −200
  near(el.transform.x - el.width / 2, -200, 0.001);

  // uchwyt −X: przesunięcie w kierunku −X (deltaLocal < 0) rośnie w lewo, prawa ściana zostaje
  r = gz.stretchElement(el, { axis: 'x', sign: -1, origSize: 640, deltaLocal: -30, origX: 120, origY: 200, origZ: 50, q: new THREE.Quaternion() });
  assert.equal(el.width, 670);
  near(el.transform.x, 105, 0.001);
  near(el.transform.x + el.width / 2, 440, 0.001); // prawa ściana na 120 + 320 = 440

  // Y (+): wysokość 400 → 425, środek w górę o 12.5
  r = gz.stretchElement(el, { axis: 'y', sign: 1, origSize: 400, deltaLocal: 25, origX: 105, origY: 200, origZ: 50, q: new THREE.Quaternion() });
  assert.equal(r.field, 'height');
  assert.equal(el.height, 425);
  near(el.transform.y, 212.5, 0.001);

  // Z (+): grubość płyty 18 → 20, środek w przód o 1
  r = gz.stretchElement(el, { axis: 'z', sign: 1, origSize: 18, deltaLocal: 2, origX: 105, origY: 212.5, origZ: 50, q: new THREE.Quaternion() });
  assert.equal(r.field, 'thickness');
  assert.equal(el.thickness, 20);
  near(el.transform.z, 51, 0.001);

  // Szuflada: Z zmienia depth
  const dr = { type: 'drawer', width: 500, height: 150, depth: 500, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  r = gz.stretchElement(dr, { axis: 'z', sign: 1, origSize: 500, deltaLocal: 60, origX: 0, origY: 0, origZ: 0 });
  assert.equal(r.field, 'depth');
  assert.equal(dr.depth, 560);
  near(dr.transform.z, 30, 0.001);

  // minimalny wymiar 1 mm (nie schodzi do 0 / ujemnych)
  const thin = mkPanel({ width: 100, height: 100, thickness: 18 });
  r = gz.stretchElement(thin, { axis: 'z', sign: 1, origSize: 18, deltaLocal: -17, origX: 0, origY: 0, origZ: 0 });
  assert.equal(thin.thickness, 1, 'minimum 1 mm');
});

test('S340: snap do długości sąsiedniej płyty (kandydaci, tolerancja, pierwszeństwo)', () => {
  const el = mkPanel({ name: 'Półka', width: 600, height: 400, thickness: 18 });
  const a = mkPanel({ name: 'Bok 2', width: 640, height: 720, thickness: 18 });
  const b = mkPanel({ name: 'Półka 2', width: 640, height: 720, thickness: 18 });
  const d = store.newDoor({ name: 'Front', width: 700, height: 700, thickness: 18 });
  const dr = { type: 'drawer', name: 'Szuflada', width: 450, height: 150, depth: 500 };
  const dec = { type: 'model', name: 'Dekor', width: 999, height: 999, depth: 999 };
  const els = [el, a, b, d, dr, dec];

  const cx = gz.gizmoSnapCandidates(els, el, 'x');
  assert.deepEqual(cx.map((c) => c.value), [640, 700, 450], 'szerokości sąsiadów (bez dekoracji, bez duplikatu 640)');
  assert.equal(cx[0].name, 'Bok 2');
  const cy = gz.gizmoSnapCandidates(els, el, 'y');
  assert.deepEqual(cy.map((c) => c.value), [720, 700, 150], 'wysokości sąsiadów');
  const cz = gz.gizmoSnapCandidates(els, el, 'z');
  assert.deepEqual(cz.map((c) => c.value), [18], 'grubości płyt/drzwi (szuflada ma depth, nie thickness)');

  // raw 635, tol 10 → snap do 640 (Półka 2 / Bok 2)
  let res = gz.resolveGizmoSize({ origSize: 600, sign: 1, rawDelta: 35, candidates: cx, tolMm: 10, gridSize: 1 });
  assert.ok(res.snap, 'snap znaleziony');
  assert.equal(res.size, 640);
  assert.equal(res.deltaLocal, 40);
  assert.equal(res.snap.value, 640);
  assert.equal(res.snap.name, 'Bok 2');

  // granica tolerancji: 630 (=640−10) łapie, 629 już nie
  res = gz.resolveGizmoSize({ origSize: 600, sign: 1, rawDelta: 30, candidates: cx, tolMm: 10, gridSize: 1 });
  assert.equal(res.snap && res.snap.value, 640, 'dokładnie na granicy tolerancji');
  res = gz.resolveGizmoSize({ origSize: 600, sign: 1, rawDelta: 29, candidates: cx, tolMm: 10, gridSize: 1 });
  assert.equal(res.snap, null, 'poza tolerancją');
  assert.equal(res.size, 629);

  // wybór najbliższego kandydata: raw 695 → 700 (nie 640)
  res = gz.resolveGizmoSize({ origSize: 600, sign: 1, rawDelta: 95, candidates: cx, tolMm: 10, gridSize: 1 });
  assert.equal(res.snap.value, 700);
  assert.equal(res.snap.name, 'Front');

  // uchwyt −X: rawDelta < 0, rawSize = orig + sign*rawDelta
  res = gz.resolveGizmoSize({ origSize: 600, sign: -1, rawDelta: -38, candidates: cx, tolMm: 10, gridSize: 1 });
  assert.equal(res.snap.value, 640);
  assert.equal(res.deltaLocal, -40, 'przyrost lokalny ujemny dla uchwytu −X');

  // Shift = krok 10 mm (bez snapu), Alt = 1 mm (bez snapu)
  res = gz.resolveGizmoSize({ origSize: 600, sign: 1, rawDelta: 44, candidates: cx, tolMm: 10, gridSize: 1, shiftKey: true });
  assert.equal(res.size, 640, 'Shift: 644 → 640');
  assert.equal(res.snap, null);
  res = gz.resolveGizmoSize({ origSize: 600, sign: 1, rawDelta: 46, candidates: cx, tolMm: 10, gridSize: 1, shiftKey: true });
  assert.equal(res.size, 650, 'Shift: 646 → 650');
  res = gz.resolveGizmoSize({ origSize: 600, sign: 1, rawDelta: 43.6, candidates: cx, tolMm: 10, gridSize: 1, altKey: true });
  assert.equal(res.size, 644, 'Alt: 643.6 → 644 (1 mm)');
  assert.equal(res.snap, null, 'Alt nie przysnapowuje do sąsiada');

  // domyślna siatka (gridSize) i minimalny wymiar
  res = gz.resolveGizmoSize({ origSize: 600, sign: 1, rawDelta: 23, candidates: [], tolMm: 0, gridSize: 5 });
  assert.equal(res.size, 625, 'siatka 5 mm');
  res = gz.resolveGizmoSize({ origSize: 18, sign: 1, rawDelta: -40, candidates: [], tolMm: 0, gridSize: 1 });
  assert.equal(res.size, 1, 'minimum 1 mm');
  assert.equal(res.deltaLocal, -17);
});

test('S340: axisDragDelta — przeciąganie wzdłuż osi w ekranie (obrót uwzględniony) + zapas worldUnitsPerPixel', () => {
  const cam = makeCam();
  const rect = { left: 0, top: 0, width: 1280, height: 720 };
  const anchor = new THREE.Vector3(0, 0, 0);

  // oś +X idzie w prawo na ekranie
  const a = gz.projectPx(anchor, cam, rect), b = gz.projectPx(new THREE.Vector3(100, 0, 0), cam, rect);
  const pxPerMm = (b.x - a.x) / 100;
  assert.ok(pxPerMm > 0.1, 'oś X widoczna w ekranie');
  let d = gz.axisDragDelta({ cam, rect, anchor, axisWorld: new THREE.Vector3(1, 0, 0), sign: 1, startX: a.x, startY: a.y, x: a.x + pxPerMm * 40, y: a.y, wpp: 2 });
  near(d, 40, 0.05);
  d = gz.axisDragDelta({ cam, rect, anchor, axisWorld: new THREE.Vector3(1, 0, 0), sign: 1, startX: a.x, startY: a.y, x: a.x - pxPerMm * 25, y: a.y, wpp: 2 });
  near(d, -25, 0.05);

  // oś +Y: ruch myszy w górę = dodatnie przesunięcie wzdłuż +Y
  const c = gz.projectPx(new THREE.Vector3(0, 100, 0), cam, rect);
  const pxPerMmY = Math.hypot(c.x - a.x, c.y - a.y) / 100;
  d = gz.axisDragDelta({ cam, rect, anchor, axisWorld: new THREE.Vector3(0, 1, 0), sign: 1, startX: a.x, startY: a.y, x: a.x, y: a.y - pxPerMmY * 35, wpp: 2 });
  near(d, 35, 0.05);

  // oś obrócona razem z płytą (ry=90° → oś X = światowe −Z): ruch w lewo na ekranie
  const rotatedAxis = new THREE.Vector3(0, 0, -1);
  const anchorZ = new THREE.Vector3(100, 60, 0); // poza środkiem ekranu, żeby oś Z miała rzut
  const r0 = gz.projectPx(anchorZ, cam, rect), r1 = gz.projectPx(new THREE.Vector3(100, 60, -100), cam, rect);
  const sdx = r1.x - r0.x, sdy = r1.y - r0.y; // −Z idzie w lewo (ujemne x ekranu)
  const slen = Math.hypot(sdx, sdy);
  assert.ok(sdx < -1, 'oś Z widoczna');
  const step = (slen / 100) * 30; // 30 mm wzdłuż osi = tyle pikseli wzdłuż rzutu osi
  d = gz.axisDragDelta({ cam, rect, anchor: anchorZ, axisWorld: rotatedAxis, sign: 1, startX: r0.x, startY: r0.y, x: r0.x + (sdx / slen) * step, y: r0.y + (sdy / slen) * step, wpp: 2 });
  near(d, 30, 0.05);

  // oś patrzy w kamerę (Z w stronę kamery) — rzut to punkt: zapas na worldUnitsPerPixel (w prawo = rośnie)
  const wpp = 1.5;
  d = gz.axisDragDelta({ cam, rect, anchor, axisWorld: new THREE.Vector3(0, 0, 1), sign: 1, startX: 600, startY: 360, x: 620, y: 360, wpp });
  near(d, 30, 0.001);
  d = gz.axisDragDelta({ cam, rect, anchor, axisWorld: new THREE.Vector3(0, 0, 1), sign: -1, startX: 600, startY: 360, x: 620, y: 360, wpp });
  near(d, -30, 0.001, 'uchwyt −Z: w prawo = delta lokalny ujemny → grubość rośnie');
});

test('S340: widoczność gizmo — tylko Mebel/Pokój + persp; ukryte w Prezentacji, Rzucie, TV, innych widokach', () => {
  assert.equal(gz.gizmoAllowedInMode('construction', 'persp', ''), true, 'Mebel + persp');
  assert.equal(gz.gizmoAllowedInMode('furniture', 'persp', ''), true, 'Pokój + persp');
  assert.equal(gz.gizmoAllowedInMode('presentation', 'persp', ''), false, 'Prezentacja');
  assert.equal(gz.gizmoAllowedInMode('plan', 'persp', ''), false, 'Rzut (tryb)');
  assert.equal(gz.gizmoAllowedInMode('construction', 'top', ''), false, 'widok z góry');
  assert.equal(gz.gizmoAllowedInMode('construction', 'front', ''), false, 'widok z przodu');
  assert.equal(gz.gizmoAllowedInMode('construction', 'side', ''), false, 'widok z boku');
  assert.equal(gz.gizmoAllowedInMode('construction', 'iso', ''), false, 'izo');
  assert.equal(gz.gizmoAllowedInMode('construction', 'quad', ''), false, 'kwadranty');
  assert.equal(gz.gizmoAllowedInMode('construction', 'persp', 'mode-plan'), false, 'klasa mode-plan');
  assert.equal(gz.gizmoAllowedInMode('furniture', 'persp', 'tv-mode'), false, 'klasa tv-mode');
  assert.equal(gz.gizmoAllowedInMode('furniture', 'persp', 'tv-home-open tv-mode'), false, 'TV z podklasami');

  // źródła: scene.updateHandles buduje gizmo przed kostkami narożnymi, setView i zmiana trybu odświeżają uchwyty
  assert.match(SCENE, /import \{ buildResizeHandles, gizmoAllowedInMode \} from '\.\/resize-gizmo\.js'/, 'scene.js importuje moduł gizmo');
  const uh = SCENE.slice(SCENE.indexOf('export function updateHandles()'), SCENE.indexOf('// S212: generator'));
  assert.ok(uh.includes('buildResizeHandles(el, { gizmo: gizmoAllowedInMode(store.workMode, activeView, bodyCls) })'), 'updateHandles: buduje gizmo lub kostki');
  assert.ok(uh.includes('built.meshes.forEach((m) => handleMeshes.push(m))'), 'meshe w handleMeshes (raycast uchwytów)');
  assert.ok(GIZMO_SRC.includes('export function buildResizeHandles(el, opts)'), 'moduł: gizmo w persp, kostki w ortho');
  assert.ok(GIZMO_SRC.indexOf('createGizmoHandles(el)') < GIZMO_SRC.indexOf('createCornerHandles(el);'), 'gizmo zamiast kostek narożnych w persp');
  assert.ok(uh.includes('handlesGroup.updateMatrixWorld(true)'), 'macierze gotowe do raycastu');
  assert.match(SCENE, /camera = r\.camera;\s*updateHandles\(\); \/\/ S340/, 'setView odświeża uchwyty (persp ↔ ortho)');
  assert.match(APP, /scene\.updateDimensions\(\);\s*if \(scene\.updateHandles\) scene\.updateHandles\(\); \/\/ S340/, 'applyWorkMode odświeża uchwyty (Rzut/Prezentacja)');
});

test('S340: interaction — raycast uchwytów ma pierwszeństwo, małe strzałki poza płytą, dymek i typowanie', () => {
  const pd = INTERACT.slice(INTERACT.indexOf('export function onPointerDown(e)'), INTERACT.indexOf('export function onPointerMove(e)'));
  const gzCall = pd.indexOf('pickGizmoHandle(e)');
  assert.ok(gzCall > 0, 'onPointerDown: pickGizmoHandle');
  assert.ok(gzCall < pd.indexOf('pickOpening(raycaster)'), 'uchwyty przed otworami');
  assert.ok(gzCall < pd.indexOf('pickWithMeta(e)'), 'uchwyty przed zwykłym wyborem płyty');
  assert.ok(gzCall < pd.indexOf('pickHandle(e)'), 'uchwyty przed kostkami narożnymi');
  assert.match(pd, /if \(gz && startGizmoStretch\(e, gz\)\) return;/, 'złapanie uchwytu zaczyna rozciąganie gizmo');

  assert.ok(INTERACT.includes('raycaster.intersectObjects(handleMeshes, false)'), 'raycast po handleMeshes');
  assert.ok(INTERACT.includes("if (!o || !o.userData || !o.userData.gizmoHandle) continue;"), 'tylko meshe gizmo');
  assert.ok(INTERACT.includes("if (isQuadView() || !handleMeshes.length) return null;"), 'gizmo tylko w persp (brak w kwadrantach)');
  assert.ok(INTERACT.includes("if (wm !== 'construction' && wm !== 'furniture') return null;"), 'gizmo tylko Mebel/Pokój');

  // dymek z wymiarem
  assert.ok(INTERACT.includes("d.id = 'gizmo-bubble'"), 'dymek gizmo');
  assert.ok(INTERACT.includes("fmtGizmoMm(size) + ' mm</b> <span"), 'żywy wymiar w mm w dymku');
  assert.ok(INTERACT.includes("i18nText('gizmo.typedPrefix') + stretch.typed + i18nText('gizmo.typedHint')"), 'podpowiedź wpisywania w dymku');
  assert.ok(INTERACT.includes("i18nText('gizmo.snap')"), 'informacja o snapie');
  assert.ok(INTERACT.includes("i18nText('gizmo.hint')"), 'podpowiedź Shift/Alt');

  // przeciąganie: rzut osi, snap kandydatów, Shift/Alt, siatka, minimalny wymiar
  assert.ok(INTERACT.includes('axisDragDelta({ cam: camera, rect, anchor, axisWorld: stretch.axisWorld'), 'kierunek z osi gizmo');
  assert.ok(INTERACT.includes('gizmoSnapCandidates(store.state.elements, el, stretch.gizmoAxis)'), 'kandydaci snapu z sąsiadów');
  assert.ok(INTERACT.includes('shiftKey: e.shiftKey, altKey: e.altKey'), 'Shift/Alt przekazane');
  assert.ok(INTERACT.includes('resolveGizmoSize({'), 'wspólna logika wymiaru');

  // type-to-set: wpisywanie od razu po złapaniu uchwytu, Enter ustawia, Esc anuluje (przywraca + zdejmuje undo)
  const kd = INTERACT; // S440: kod w modulach — sprawdzamy cala tresc
  assert.ok(kd.includes('if (!stretch || !(stretch.moved || stretch.gizmo)) return;'), 'wpisywanie działa od razu na gizmo');
  assert.ok(kd.includes("if (k === 'Enter' && stretch.typed)") && kd.includes('applyTypedStretch(parseFloat(String(stretch.typed).replace(\',\', \'.\')))'), 'Enter → applyTypedStretch');
  assert.ok(kd.includes("stretch.typedApplied = true;"), 'po Enter mysz nie nadpisuje wymiaru');
  assert.ok(kd.includes("if (k === 'Escape') {\n      cancelStretchDrag();"), 'Esc anuluje rozciąganie');
  assert.ok(INTERACT.includes('function cancelStretchDrag()'), 'funkcja anulowania');
  assert.ok(INTERACT.includes('if (s.pushed) store.cancelLastUndo();'), 'anulowanie zdejmuje migawkę undo');
  assert.ok(INTERACT.includes('el.transform.x = s.origX; el.transform.y = s.origY; el.transform.z = s.origZ;'), 'anulowanie przywraca pozycję');
  assert.ok(INTERACT.includes("store.pushUndo(stretch.gizmo ? i18nText('gizmo.undo') : 'Rozciągnięcie')"), 'undo z etykietą i18n');
  assert.ok(INTERACT.includes("if (stretch.gizmo && stretch.typedApplied) return;"), 'blokada myszy po wpisaniu wymiaru');
  // istniejący type-to-set liczy wymiar z narożnika (localCorner) — gizmo ustawia localCorner na uchwycie ±os
  assert.ok(INTERACT.includes('const origSize = Math.abs(2 * sign);'), 'type-to-set korzysta z istniejącej matematyki');
  assert.ok(GIZMO_SRC.includes('export function stretchElement(el, g)'), 'wspólna funkcja zmiany wymiaru');
  // krzyżyk hover + kursor grab
  assert.ok(INTERACT.includes('function updateGizmoHover(e)'), 'podświetlenie uchwytu pod kursorem');
  assert.ok(INTERACT.includes("cv.style.cursor = 'grab'"), 'kursor grab nad uchwytem');
});

test('S340: store.cancelLastUndo — zdejmuje tylko ostatnią migawkę (równoległe stosy zostają w parze)', () => {
  resetStore(store);
  store.pushUndo('pierwsza');
  store.pushUndo('druga');
  assert.equal(store.undoStack.length, 2);
  store.cancelLastUndo();
  assert.equal(store.undoStack.length, 1, 'została pierwsza migawka');
  store.cancelLastUndo();
  assert.equal(store.undoStack.length, 0, 'stos pusty');
  store.cancelLastUndo();
  assert.equal(store.undoStack.length, 0, 'bezpieczne na pustym stosie');
});

test('S340: type-to-set — wpisany wymiar ustawia dokładnie nowy rozmiar (obie strony ±)', () => {
  // applyTypedStretch: delta = sign*(v - origSize), potem wspólne stretchElement
  const el = mkPanel({ width: 600, height: 400, thickness: 18, transform: { x: 100, y: 200, z: 50 } });
  let sign = 1, orig = 600, v = 655;
  let delta = sign * (v - orig);
  gz.stretchElement(el, { axis: 'x', sign, origSize: orig, deltaLocal: delta, origX: 100, origY: 200, origZ: 50, q: new THREE.Quaternion() });
  assert.equal(el.width, 655, 'wpisane 655 mm');
  near(el.transform.x, 100 + 27.5, 0.001, 'lewa ściana została na 100−300');

  sign = -1; orig = 655; v = 500;
  delta = sign * (v - orig); // (−1)*(500−655) = +155? uwaga: znak wg localCorner
  // localCorner = −orig/2; delta = sign*(v−orig) = -1*(500-655)=+155; nowy = |−655 + 155| = 500 ✓
  gz.stretchElement(el, { axis: 'x', sign: -1, origSize: orig, deltaLocal: delta, origX: el.transform.x, origY: 200, origZ: 50, q: new THREE.Quaternion() });
  assert.equal(el.width, 500);
  near(el.transform.x + el.width / 2, 455, 0.02, 'prawa ściana została na 455');
});

test('S340: i18n PL/EN, sw.js i limity linii', () => {
  const parity = i18n.checkI18nParity();
  assert.equal(parity.ok, true, 'parytet kluczy PL/EN');
  for (const lang of ['pl', 'en']) {
    i18n.setLang(lang);
    for (const k of ['gizmo.typedPrefix', 'gizmo.typedHint', 'gizmo.hint', 'gizmo.snap', 'gizmo.undo']) {
      const v = i18n.t(k);
      assert.ok(v && v !== k, lang + ': klucz ' + k);
    }
    assert.match(i18n.t('gizmo.hint'), /Shift/);
    assert.match(i18n.t('gizmo.hint'), /Alt/);
  }
  i18n.setLang('pl');
  assert.ok(i18n.t('gizmo.undo') !== 'Resize', 'PL: polska etykieta');
  assert.ok(SW.includes('./js/resize-gizmo.js'), 'sw.js: nowy moduł w pre-cache');
  const appLines = APP.split(/\r?\n/).length, sceneLines = SCENE.split(/\r?\n/).length;
  assert.ok(appLines < 5400, 'app.js < 5400 (jest ' + appLines + ')');
  assert.ok(sceneLines < 5450, 'scene.js < 5450 (jest ' + sceneLines + ')');
});
