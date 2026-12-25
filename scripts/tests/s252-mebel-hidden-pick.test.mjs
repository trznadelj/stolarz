// S252: tryb Mebel — klikniecie w niewidoczny (ukryty przez izolacje) mebel nie zmienia zaznaczenia.
// Raycaster three r160 nie sprawdza widocznosci rodzica, wiec pick musi filtrowac sam.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';

globalThis.addEventListener = globalThis.addEventListener || (() => {});
globalThis.removeEventListener = globalThis.removeEventListener || (() => {});
const fakeCanvas = {
  clientWidth: 100, clientHeight: 100, style: {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 })
};
const origGetById = document.getElementById.bind(document);
document.getElementById = (id) => (id === 'canvas' ? fakeCanvas : origGetById(id));

const src = fs.readFileSync(new URL('../../public/js/interaction.js', import.meta.url), 'utf8');
const interaction = await import('../../public/js/interaction.js');

function makeMesh(elId, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(40, 40, 4), new THREE.MeshBasicMaterial());
  mesh.userData.elId = elId;
  mesh.position.set(0, 0, z);
  return mesh;
}
function makeGroup(mesh, visible = true) {
  const g = new THREE.Group();
  g.visible = visible;
  g.add(mesh);
  g.updateMatrixWorld(true);
  return g;
}
function rayHits(meshes) {
  const cam = new THREE.PerspectiveCamera(50, 1, 1, 1000);
  cam.position.set(0, 0, 200);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2(0, 0), cam);
  return rc.intersectObjects(meshes, false);
}
function setupState() {
  store.setState({ elements: [{ id: 'mebel-a', type: 'panel' }, { id: 'mebel-b', type: 'panel' }] });
  store.setLayers(null);
}

test('S252: Raycaster r160 trafia mesh w ukrytej grupie (dlatego potrzebny wlasny filtr widocznosci)', () => {
  setupState();
  const hiddenMesh = makeMesh('mebel-b', 10); // blizej kamery
  const visibleMesh = makeMesh('mebel-a', 0);
  makeGroup(hiddenMesh, false); // izolacja Mebel: elementGroup.visible = false
  makeGroup(visibleMesh, true);
  hiddenMesh.updateMatrixWorld(true);
  visibleMesh.updateMatrixWorld(true);
  const hits = rayHits([hiddenMesh, visibleMesh]);
  assert.ok(hits.length >= 2, 'promien trafia oba meble');
  assert.equal(hits[0].object, hiddenMesh, 'ukryty rodzic nie zatrzymuje Raycastera — trafienie ukrytego jest pierwsze');
});

test('S252: pick pomija mebel z ukrytego elementGroup i wybiera widoczny mebel pod kursorem', () => {
  setupState();
  const hiddenMesh = makeMesh('mebel-b', 10);
  const visibleMesh = makeMesh('mebel-a', 0);
  makeGroup(hiddenMesh, false);
  makeGroup(visibleMesh, true);
  hiddenMesh.updateMatrixWorld(true);
  visibleMesh.updateMatrixWorld(true);
  const hits = rayHits([hiddenMesh, visibleMesh]);
  const res = interaction.resolvePickHits(hits);
  assert.ok(res.hit, 'jest trafienie');
  assert.equal(res.hit.object, visibleMesh, 'wybrany zostaje widoczny mebel, nie ukryty');
  assert.equal(res.blocked, false);
  assert.equal(interaction.pickHitFromList(hits).object, visibleMesh);
});

test('S252: klik tylko w ukryty mebel -> brak wyboru i flaga blocked (brak zmiany zaznaczenia)', () => {
  setupState();
  const hiddenMesh = makeMesh('mebel-b', 10);
  makeGroup(hiddenMesh, false);
  hiddenMesh.updateMatrixWorld(true);
  const hits = rayHits([hiddenMesh]);
  assert.ok(hits.length >= 1);
  const res = interaction.resolvePickHits(hits);
  assert.equal(res.hit, null, 'ukryty mebel nie jest wybierany');
  assert.equal(res.blocked, true, 'klik w ukryty mebel blokuje odznaczenie aktywnego');
});

test('S252: widoczny mebel klika sie normalnie', () => {
  setupState();
  const visibleMesh = makeMesh('mebel-a', 0);
  makeGroup(visibleMesh, true);
  visibleMesh.updateMatrixWorld(true);
  const hits = rayHits([visibleMesh]);
  const res = interaction.resolvePickHits(hits);
  assert.ok(res.hit);
  assert.equal(res.hit.object, visibleMesh);
  assert.equal(res.blocked, false);
});

test('S252: warstwa ukryta/nieklikalna nadal jest przelotna (nie blokuje klikniecia)', () => {
  setupState();
  const mesh = makeMesh('mebel-a', 0);
  makeGroup(mesh, true);
  mesh.updateMatrixWorld(true);
  const hits = rayHits([mesh]);
  store.setLayers({ panels: { visible: false, selectable: true } });
  const hiddenLayerRes = interaction.resolvePickHits(hits);
  assert.equal(hiddenLayerRes.hit, null, 'ukryta warstwa nie jest wybierana');
  assert.equal(hiddenLayerRes.blocked, false, 'ukryta warstwa jest przelotna, nie blokuje');
  store.setLayers({ panels: { visible: true, selectable: false } });
  const unselectableRes = interaction.resolvePickHits(hits);
  assert.equal(unselectableRes.hit, null);
  assert.equal(unselectableRes.blocked, false);
  store.setLayers(null);
});

test('S252: isEffectivelyVisible sprawdza cala sciezke rodzicow i wlasna flage', () => {
  setupState();
  const m1 = makeMesh('mebel-a', 0);
  assert.equal(interaction.isEffectivelyVisible(m1), true);
  m1.visible = false;
  assert.equal(interaction.isEffectivelyVisible(m1), false);
  const m2 = makeMesh('mebel-b', 0);
  const mid = new THREE.Group();
  const top = new THREE.Group();
  top.visible = false;
  mid.add(m2); top.add(mid);
  assert.equal(interaction.isEffectivelyVisible(m2), false, 'ukryty dziadek ukrywa wnuka');
  top.visible = true;
  assert.equal(interaction.isEffectivelyVisible(m2), true);
});

test('S252: source — pick/pointerdown korzysta z filtra widocznosci i blokady w trybie Mebel', () => {
  assert.match(src, /export function isEffectivelyVisible\(o\)/);
  assert.match(src, /export function resolvePickHits\(hits\)/);
  assert.match(src, /const res = resolvePickHits\(hits\);/);
  assert.match(src, /if \(!hit && pickBlocked && store\.workMode === 'construction'\) return;/);
  assert.match(src, /hits\.find\(\(x\) => isEffectivelyVisible\(x\.object\)\)/);
  assert.ok(!/o\.visible === false\) continue/.test(src), 'brak starej kontroli tylko wlasnej flagi visible');
});
