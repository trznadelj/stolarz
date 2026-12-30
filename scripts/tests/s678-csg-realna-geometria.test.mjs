// S678: Boole/CSG — bryły inne niż płyty/drzwi używają realnej geometrii elementu (walce, modele, AGD, dekoracje),
// nie tylko bounding boxa; płyty/drzwi/szuflady nadal box (dokładny); fallback box bez dostawcy.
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

test('S678: geometryFromObjectGroup — łączy siatki dzieci w lokalnym układzie grupy (z transformami)', () => {
  const g = new THREE.Group();
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 100, 16), new THREE.MeshBasicMaterial());
  cyl.position.set(10, 0, 0);
  const box = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshBasicMaterial());
  box.position.set(-100, 0, 0);
  g.add(cyl); g.add(box);
  // ukryta siatka nie wchodzi do bryły
  const hidden = new THREE.Mesh(new THREE.BoxGeometry(500, 500, 500), new THREE.MeshBasicMaterial());
  hidden.visible = false; g.add(hidden);
  g.position.set(999, 999, 999); g.updateMatrixWorld(true);
  const geo = csgOps.geometryFromObjectGroup(g);
  assert.ok(geo && geo.attributes.position.count > 24, 'geometria z siatek dzieci');
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  assert.ok(Math.abs(bb.max.x - (10 + 60)) < 0.5, 'walec: prawa krawędź x≈70 (lokalnie, bez pozycji grupy)');
  assert.ok(Math.abs(bb.min.x - (-100 - 10)) < 0.5, 'box: lewa krawędź x≈-110');
  assert.ok(bb.max.x < 80 && bb.min.x > -120, 'transform grupy (999) NIE jest w geometrii lokalnej');
  assert.ok(Math.abs(bb.max.y - 50) < 0.5 && Math.abs(bb.min.y + 50) < 0.5, 'wysokość walca 100 w lokalnym y');
  assert.ok(geo.attributes.normal && geo.attributes.normal.count === geo.attributes.position.count, 'normalne');
  assert.ok(geo.index && geo.index.count >= 3, 'indeksy');
});

test('S678: walec (AGD) ∩ box — wynik ma obrys walca (średnica 120), nie bboxa elementu (400×40×300)', () => {
  fresh();
  const mat = store.state.materials[0].id;
  const A = { id: 'A', type: 'appliance', appliance: 'cooktop', name: 'Płyta', width: 400, height: 40, depth: 300, materialId: mat, grain: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  const B = { id: 'B', type: 'door', name: 'B', width: 300, height: 100, depth: 300, thickness: 300, materialId: mat, grain: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  store.state.elements = [A, B];
  store.setMultiSelect(['A', 'B']);
  // realna geometria A = walec r=60, h=200 (zamiast boxa 400×40×300)
  csgOps.setElementMeshGeomProvider((el) => (el && el.id === 'A') ? new THREE.CylinderGeometry(60, 60, 200, 24) : null);
  try {
    const res = csgOps.runBoolean('intersect');
    assert.equal(res.ok, true, 'CSG ok: ' + JSON.stringify(res));
    const el = res.element;
    assert.ok(Math.abs(el.width - 120) < 2, 'szerokość wyniku ≈120 (średnica walca), a nie 300/400: ' + el.width);
    assert.ok(Math.abs(el.depth - 120) < 2, 'głębokość ≈120 (średnica walca), a nie 300: ' + el.depth);
    assert.ok(Math.abs(el.height - 100) < 2, 'wysokość ograniczona boxem (100): ' + el.height);
    // walec ma więcej wierzchołków niż box (24 wierzchołki)
    assert.ok(el.meshGeom.positions.length / 3 > 24, 'wynik z realnej siatki walca (więcej niż box): ' + (el.meshGeom.positions.length / 3));
  } finally { csgOps.setElementMeshGeomProvider(null); }
});

test('S678: płyty/drzwi/szuflady nadal box (dokładny), nawet gdy dostawca istnieje; fallback bez dostawcy', () => {
  fresh();
  const mat = store.state.materials[0].id;
  let called = 0;
  csgOps.setElementMeshGeomProvider((el) => { called++; return new THREE.CylinderGeometry(10, 10, 10, 8); });
  try {
    for (const type of ['panel', 'door', 'drawer']) {
      assert.equal(csgOps.isBoxExactSolid({ type }), true, type + ': box dokładny');
      const el = { id: type, type, width: 600, height: 720, thickness: 18, depth: 560, materialId: mat, grain: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
      const g = csgOps.elementSolidGeometry(el);
      assert.ok(g && g.attributes.position.count === 24, type + ': geometria box (24 wierzchołki)');
      g.computeBoundingBox();
      const bb = g.boundingBox;
      const expZ = (type === 'panel' || type === 'door') ? 18 : 560; // płyty/drzwi: thickness; szuflada: depth
      assert.ok(Math.abs((bb.max.x - bb.min.x) - 600) < 0.5 && Math.abs((bb.max.z - bb.min.z) - expZ) < 0.5 && Math.abs((bb.max.y - bb.min.y) - 720) < 0.5, type + ': wymiary boxa wg thickness/depth');
    }
    assert.equal(called, 0, 'dostawca niewołany dla płyt/drzwi/szuflad');
    assert.equal(csgOps.isBoxExactSolid({ type: 'appliance' }), false);
    assert.equal(csgOps.isBoxExactSolid({ type: 'model' }), false);
    // appliance bez grupy w scenie (dostawca null) → fallback box
    csgOps.setElementMeshGeomProvider(() => null);
    const appEl = { id: 'ap', type: 'appliance', appliance: 'cooktop', width: 400, height: 40, depth: 300, materialId: mat, grain: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
    const gb = csgOps.elementSolidGeometry(appEl);
    assert.ok(gb && gb.attributes.position.count === 24, 'brak geometrii realnej → fallback box');
  } finally { csgOps.setElementMeshGeomProvider(null); }
});

test('S678: integracja scene.js — dostawca realnej geometrii z elementGroups; transformacja elementu zachowana', () => {
  assert.ok(SCENE.includes('geometryFromMeshGeom, geometryFromObjectGroup, setElementMeshGeomProvider'), 'scene importuje dostawcę');
  assert.ok(SCENE.includes("function csgMeshGeomFor(el) { const g = el && elementGroups.get(el.id); if (!g) return null; const plate = !!(el && (el.type === 'panel' || el.type === 'door' || el.type === 'drawer')); return geometryFromObjectGroup(g, plate ? { skipHardware: true } : null); }"), 'dostawca z elementGroups (S696: płyty bez okuć)');
  assert.ok(SCENE.includes('setElementMeshGeomProvider(csgMeshGeomFor);'), 'rejestracja dostawcy');
  assert.ok(SCENE.split('\n').length <= 5085, 'scene.js <= 5085 linii (jest ' + SCENE.split('\n').length + ')');
  // element z realną geometrią + transform (obrót 90° wokół Y i przesunięcie) — bryła w świecie
  fresh();
  csgOps.setElementMeshGeomProvider(() => new THREE.BoxGeometry(100, 20, 60));
  try {
    const el = { id: 'x', type: 'appliance', width: 100, height: 20, depth: 60, transform: { x: 500, y: 0, z: 0, rx: 0, ry: Math.PI / 2, rz: 0 } };
    const g = csgOps.elementSolidGeometry(el);
    g.computeBoundingBox();
    const bb = g.boundingBox;
    assert.ok(Math.abs(bb.max.x - bb.min.x - 60) < 0.5 && Math.abs(bb.max.z - bb.min.z - 100) < 0.5, 'obrót ry=90° zamienia X/Z bryły');
    assert.ok(Math.abs((bb.max.x + bb.min.x) / 2 - 500) < 0.5, 'środek przesunięty x=500');
  } finally { csgOps.setElementMeshGeomProvider(null); }
});
