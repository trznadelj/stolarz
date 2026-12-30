// S481: wydajnosc — InstancedMesh dla powtarzalnych malych okuc (bolce polek: 8 meshy → 2 instancje na polke).
// Pomiar WOW: 200 elementow, 12 polek (wg isShelfPanel) → 96 meshy bolcow → 24 instancje (oszczednosc 72 meshy).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as scene from '../../public/js/scene.js';
import * as bom from '../../public/js/bom.js';
import * as wow from '../../public/js/demo-kuchnia-wow.js';
import { isShelfPanel } from '../../public/js/drilling.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE_SRC = read('public/js/scene.js');

function shelfElement(name) {
  const mat = store.state.materials[0].id;
  const el = store.newPanel({ name: name || 'Półka 1', width: 600, height: 400, thickness: 18, materialId: mat, grain: 0 });
  el.transform = { x: 0, y: 500, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 }; // polka pozioma
  return el;
}

function shelfInstances(g) {
  const out = [];
  g.traverse((o) => { if (o.isMesh && o.userData && o.userData.isShelfPin) out.push(o); });
  return out;
}

test('S481: elementGroup polki — 2 InstancedMesh (po 4 bolce) zamiast 8 osobnych meshy; macierze i elId', () => {
  resetStore(store); i18n.setLang('pl');
  store.state.elements = [];
  const el = shelfElement('Półka 1');
  store.state.elements.push(el);
  const g = scene.elementGroup(el);
  const pins = shelfInstances(g);
  assert.equal(pins.length, 2, 'tylko 2 meshe bolcow (trzpienie + lbki)');
  const shafts = pins.find((p) => !p.userData.isShelfPinHead);
  const caps = pins.find((p) => p.userData.isShelfPinHead);
  assert.ok(shafts && shafts.isInstancedMesh, 'trzpienie: InstancedMesh');
  assert.ok(caps && caps.isInstancedMesh, 'lbki: InstancedMesh');
  assert.equal(shafts.count, 4, '4 instancje trzpieni');
  assert.equal(caps.count, 4, '4 instancje lbek');
  assert.equal(shafts.userData.isHardware, true);
  assert.equal(shafts.userData.isShelfPinInstanced, true);
  assert.equal(shafts.userData.elId, el.id, 'userData.elId na instancji (raycast/pick)');
  assert.equal(caps.userData.elId, el.id);
  assert.ok(shafts.material === caps.material, 'wspolny material → zaznaczenie/xray podswietla oba');
  // macierze instancji: 4 naroza (x = ±(w/2+3) dla trzpienia, ±(w/2-2.2) dla lbka)
  g.updateMatrixWorld(true);
  const m = new THREE.Matrix4(); const pos = new THREE.Vector3(); const q = new THREE.Quaternion(); const sc = new THREE.Vector3();
  const xsS = [], xsC = [];
  for (let i = 0; i < 4; i++) {
    shafts.getMatrixAt(i, m); m.decompose(pos, q, sc); xsS.push(Math.round(pos.x));
    caps.getMatrixAt(i, m); m.decompose(pos, q, sc); xsC.push(Math.round(pos.x));
  }
  assert.deepEqual(xsS.slice().sort((a, b) => a - b), [-303, -303, 303, 303], 'trzpienie na ±(300+3)');
  assert.deepEqual(xsC.slice().sort((a, b) => a - b), [-298, -298, 298, 298], 'lbki na ±(300-2.2)');
  // raycast/picking: promien w trzpien trafia w InstancedMesh z elId (bez rozwijania na osobne meshe)
  const scn = new THREE.Scene(); scn.add(g); scn.updateMatrixWorld(true);
  const m0 = new THREE.Matrix4(); shafts.getMatrixAt(0, m0);
  const pinWorld = new THREE.Vector3().setFromMatrixPosition(m0).applyMatrix4(g.matrixWorld); // pozycja swiatowa 1. trzpienia
  const rc = new THREE.Raycaster();
  rc.set(new THREE.Vector3(pinWorld.x + 40, pinWorld.y, pinWorld.z), new THREE.Vector3(-1, 0, 0)); // z boku w os trzpienia
  const hits = rc.intersectObjects([shafts, caps], false);
  assert.ok(hits.length > 0 && hits[0].object.isInstancedMesh, 'raycast trafia w InstancedMesh');
  assert.equal(hits[0].object.userData.elId, el.id, 'trafienie niesie elId elementu');
  // brak starych pojedynczych meshy bolcow
  assert.equal(pins.filter((p) => !p.isInstancedMesh).length, 0, 'zero pojedynczych meshy bolcow');
  assert.ok(SCENE_SRC.includes('new THREE.InstancedMesh(new THREE.CylinderGeometry(2.4, 2.4, 12, 12), pinMat, 4)'), 'scene.js: InstancedMesh trzpieni');
  assert.ok(SCENE_SRC.includes('new THREE.InstancedMesh(new THREE.CylinderGeometry(3.1, 3.1, 1.6, 12), pinMat, 4)'), 'scene.js: InstancedMesh lbek');
  assert.ok(SCENE_SRC.split('\n').length < 5100, 'scene.js < 5100 linii');
});

test('S481: pomiar Kuchni WOW i brak regresji BOM po instancjonowaniu polek', () => {
  resetStore(store); i18n.setLang('pl');
  wow.buildKuchniaWow();
  const els = store.state.elements || [];
  const by = {};
  els.forEach((e) => { by[e.type] = (by[e.type] || 0) + 1; });
  assert.ok(els.length >= 150, 'WOW: co najmniej 150 elementow (pomiar: ' + els.length + ')');
  assert.ok((by.panel || 0) >= 60, 'WOW: co najmniej 60 plyt (pomiar: ' + (by.panel || 0) + ')');
  assert.ok((by.door || 0) >= 10, 'WOW: co najmniej 10 drzwi (pomiar: ' + (by.door || 0) + ')');
  const shelves = els.filter(isShelfPanel);
  assert.ok(shelves.length >= 10, 'WOW: co najmniej 10 polek z bolcami (pomiar: ' + shelves.length + ')');
  const beforePinMeshes = shelves.length * 8;
  const afterInstances = shelves.length * 2;
  assert.ok(beforePinMeshes - afterInstances >= 60, 'oszczednosc meshy na polkach WOW: ' + (beforePinMeshes - afterInstances));
  // BOM przed i po zbudowaniu grup polek (instancing nie zmienia danych elementow)
  const ids = new Set(els.map((e) => e.id));
  const bomBefore = JSON.stringify(bom.computeBOM(ids));
  const groups = shelves.map((el) => scene.elementGroup(el));
  const totalInst = groups.reduce((a, g) => a + shelfInstances(g).length, 0);
  assert.equal(totalInst, afterInstances, 'kazda polka: 2 instancje bolcow (WOW: ' + totalInst + ')');
  const bomAfter = JSON.stringify(bom.computeBOM(ids));
  assert.equal(bomAfter, bomBefore, 'BOM bez zmian po instancjonowaniu (te same dane)');
  assert.equal((store.state.elements || []).length, els.length, 'elementGroup nie zmienia listy elementow');
});
