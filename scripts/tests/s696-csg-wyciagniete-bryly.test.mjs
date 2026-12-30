// S696: Boole/CSG — wyciągnięte bryły (płyta poly/kontur, trapez, skos cut, wycięcia) NIE są boxem:
// isBoxExactSolid true tylko dla prostokątnych płyt/drzwi/szuflad; reszta idzie z realnej siatki (meshGeomProvider), box tylko fallback.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as csgOps from '../../public/js/csg-ops.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');

function fresh() {
  resetStore(store); i18n.setLang('pl');
  store.state.elements = []; store.state.groups = []; store.state.hardware = [];
  store.setSelectedId(null); store.setMultiSelect([]); store.setPickedGroup(false);
}

// Trapez: dół 600, góra 300, wysokość 400, grubość 18 — wyciągnięta bryła (poly).
const TRAP = [[-300, -200], [300, -200], [150, 200], [-150, 200]];
function trapezoidGeom(thickness) {
  const sh = new THREE.Shape();
  TRAP.forEach((p, i) => { if (i === 0) sh.moveTo(p[0], p[1]); else sh.lineTo(p[0], p[1]); });
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: thickness || 18, bevelEnabled: false });
  g.translate(0, 0, -(thickness || 18) / 2);
  return g;
}

test('S696 (1): isBoxExactSolid — tylko prostokątne płyty/drzwi/szuflady; poly/skos/wycięcia/poduszka/blat = realna bryła', () => {
  assert.equal(csgOps.isBoxExactSolid({ type: 'panel' }), true);
  assert.equal(csgOps.isBoxExactSolid({ type: 'door' }), true);
  assert.equal(csgOps.isBoxExactSolid({ type: 'drawer' }), true);
  const shapes = {
    poly: { type: 'panel', poly: TRAP },
    polyDoor: { type: 'door', poly: TRAP },
    cut: { type: 'panel', cut: { left: 60, right: 0 } },
    cutout: { type: 'panel', cutout: { x: 200, y: 100, w: 300, d: 200, r: 5 } },
    cutouts: { type: 'panel', cutouts: [{ x: 200, y: 100, w: 300, d: 200 }] },
    cuts: { type: 'panel', cuts: [[[0, 0], [100, 0], [100, 100]]] },
    pillow: { type: 'panel', soft: 'pillow' },
    tableTop: { type: 'panel', tableTop: true },
    monolith: { type: 'panel', monolith: true, poly: TRAP },
    polyRadii: { type: 'panel', polyRadii: [10, 0, 0, 0], poly: TRAP },
    points: { type: 'panel', points: TRAP },
    outline: { type: 'panel', outline: TRAP },
    contour: { type: 'panel', contour: TRAP },
    trapez: { type: 'panel', trapez: { bottom: 600, top: 300, height: 400 } },
    slopedTop: { type: 'door', slopedTop: { low: 900, high: 2000 } }
  };
  for (const [name, el] of Object.entries(shapes)) {
    assert.equal(csgOps.isBoxExactSolid(el), false, name + ': NIE box (realna geometria)');
    assert.equal(csgOps.hasNonBoxShape(el), true, name + ': hasNonBoxShape');
  }
  assert.equal(csgOps.isBoxExactSolid({ type: 'panel', poly: [] }), false, 'nawet puste poly (scena i tak liczy polyPanelGeometry)');
  assert.equal(csgOps.isBoxExactSolid({ type: 'appliance' }), false, 'AGD nadal realna siatka');
});

test('S696 (2): trapez (poly) − box → obrys trapezu (górna krawędź węższa), nie box; provider wołany tylko dla poly', () => {
  fresh();
  const mat = store.state.materials[0].id;
  const A = { id: 'A', type: 'panel', name: 'Trapez', width: 600, height: 400, thickness: 18, materialId: mat, grain: 0, poly: TRAP.map((p) => p.slice()), transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  const B = { id: 'B', type: 'panel', name: 'Góra', width: 600, height: 100, thickness: 18, materialId: mat, grain: 0, transform: { x: 0, y: 150, z: 0, rx: 0, ry: 0, rz: 0 } };
  store.state.elements = [A, B];
  store.setMultiSelect(['A', 'B']);
  const calls = [];
  csgOps.setElementMeshGeomProvider((el) => {
    calls.push(el.id);
    if (el.id === 'A') return trapezoidGeom(18);
    return null;
  });
  try {
    const res = csgOps.runBoolean('diff');
    assert.equal(res.ok, true, 'CSG trapez − box: ' + JSON.stringify(res));
    assert.deepEqual(calls, ['A'], 'provider tylko dla płyty poly (prostokątny box B bez wołania)');
    const el = res.element;
    const pos = el.meshGeom.positions;
    assert.ok(pos.length / 3 > 24, 'wynik ma więcej wierzchołków niż box (24): ' + (pos.length / 3));
    // lokalnie wynik wycentrowany: y ∈ [-150, 150] (trapez − górny pas = y -200..100 przed centrowaniem)
    let minX = Infinity, maxX = -Infinity, maxY = -Infinity, minY = Infinity;
    for (let i = 0; i < pos.length; i += 3) { minX = Math.min(minX, pos[i]); maxX = Math.max(maxX, pos[i]); minY = Math.min(minY, pos[i + 1]); maxY = Math.max(maxY, pos[i + 1]); }
    assert.ok(Math.abs((maxY - minY) - 300) < 1, 'wysokość wyniku 300 (400 − 100): ' + (maxY - minY));
    assert.ok(Math.abs((maxX - minX) - 600) < 1, 'szerokość u dołu 600: ' + (maxX - minX));
    // górna krawędź (y≈maxY) jest węższa: trapez ma tam ±187.5 (x≈±300 − 0.5·...); box miałby ±300
    let topMaxX = 0;
    for (let i = 0; i < pos.length; i += 3) { if (pos[i + 1] > maxY - 2) topMaxX = Math.max(topMaxX, Math.abs(pos[i])); }
    assert.ok(topMaxX > 150 && topMaxX < 230, 'górna krawędź węższa niż box (|x| ≈187, nie 300): ' + topMaxX);
    // przy dole pełna szerokość 300
    let botMaxX = 0;
    for (let i = 0; i < pos.length; i += 3) { if (pos[i + 1] < minY + 2) botMaxX = Math.max(botMaxX, Math.abs(pos[i])); }
    assert.ok(botMaxX > 290, 'dół pełna szerokość 300: ' + botMaxX);
  } finally { csgOps.setElementMeshGeomProvider(null); }
});

test('S696 (3): prostokątna płyta/drzwi/szuflada — box bez wołania providera (nawet gdy dostawca istnieje)', () => {
  fresh();
  const mat = store.state.materials[0].id;
  let called = 0;
  csgOps.setElementMeshGeomProvider(() => { called++; return trapezoidGeom(18); });
  try {
    for (const type of ['panel', 'door', 'drawer']) {
      const el = { id: type, type, width: 600, height: 400, thickness: 18, depth: 500, materialId: mat, grain: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
      const g = csgOps.elementSolidGeometry(el);
      assert.equal(g.attributes.position.count, 24, type + ': box (24 wierzchołki)');
    }
    assert.equal(called, 0, 'prostokątne płyty/drzwi/szuflady bez providera');
  } finally { csgOps.setElementMeshGeomProvider(null); }
});

test('S696 (4): geometryFromObjectGroup — okleina (isEdgeBand) zawsze pomijana; skipHardware pomija uchwyty/zawiasy tylko dla płyt', () => {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(600, 400, 18), new THREE.MeshBasicMaterial());
  panel.userData.isPanelPlate = true;
  const band = new THREE.Mesh(new THREE.BoxGeometry(600, 400, 19), new THREE.MeshBasicMaterial());
  band.userData.isEdgeBand = true; band.userData.isHardware = true;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(100, 20, 40), new THREE.MeshBasicMaterial());
  handle.userData.isHardware = true; handle.position.set(0, 0, 40);
  g.add(panel); g.add(band); g.add(handle);
  g.updateMatrixWorld(true);
  const withHw = csgOps.geometryFromObjectGroup(g);
  withHw.computeBoundingBox();
  assert.ok(Math.abs(withHw.boundingBox.max.z - 60) < 1, 'bez skipHardware: uchwyt w bryle (z≈60)');
  const noHw = csgOps.geometryFromObjectGroup(g, { skipHardware: true });
  noHw.computeBoundingBox();
  assert.ok(Math.abs(noHw.boundingBox.max.z - 9) < 1, 'skipHardware: tylko płyta (z≈9), bez okleiny i uchwytu');
  assert.ok(Math.abs(noHw.boundingBox.max.x - 300) < 1 && Math.abs(noHw.boundingBox.max.y - 200) < 1, 'wymiary płyty 600×400');
});

test('S696 (5): integracja scene.js — elementGroups ma wyciągnięte bryły (polyPanelGeometry), provider je znajdzie', () => {
  assert.ok(SCENE.includes("function csgMeshGeomFor(el) { const g = el && elementGroups.get(el.id); if (!g) return null; const plate = !!(el && (el.type === 'panel' || el.type === 'door' || el.type === 'drawer')); return geometryFromObjectGroup(g, plate ? { skipHardware: true } : null); }"), 'provider z elementGroups + skipHardware dla płyt (S696)');
  assert.ok(SCENE.includes('setElementMeshGeomProvider(csgMeshGeomFor);'), 'rejestracja dostawcy');
  assert.ok(SCENE.includes('elementGroups.set(el.id, g);'), 'grupy elementów w elementGroups (klucz el.id)');
  assert.ok(SCENE.includes('el.poly ? polyPanelGeometry(el) : (el.cut ? cutPanelGeometry(el) : (el.soft'), 'płyta poly/skos budowana realną geometrią');
  assert.ok(SCENE.includes("el.poly ? polyPanelGeometry(el) : (el.cut ? cutPanelGeometry(el) : new THREE.BoxGeometry(el.width, el.height, el.thickness))"), 'skrzydło przesuwne poly/skos realną geometrią');
  assert.ok(SCENE.split('\n').length <= 5085, 'scene.js <= 5085 linii (jest ' + SCENE.split('\n').length + ')');
  // trapez o grubości 18 w lokalnym układzie płyty — objętość mniejsza niż box 600×400×18
  const tg = trapezoidGeom(18);
  tg.computeBoundingBox();
  assert.ok(Math.abs((tg.boundingBox.max.x - tg.boundingBox.min.x) - 600) < 1, 'trapez bbox 600');
  assert.ok(tg.boundingBox.max.y > 199 && tg.boundingBox.max.y < 201, 'trapez bbox 400');
  assert.ok(tg.attributes.position.count > 24, 'trapez ma więcej niż box wierzchołków: ' + tg.attributes.position.count);
});
