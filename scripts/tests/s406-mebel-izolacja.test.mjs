// S406: izolacja mebla w trybie Mebel — prawdziwe funkcje scene.js (bez WebGL, hook referencji grup).
// Grupa widoczna, inna grupa ukryta, pokój/szkic ukryte, updateRoomVisibility nie przywraca pokoju w izolacji,
// po clearIsolation pokój wraca; helpery (handles/dims/axes/grid) widoczne w Meblu (helpers:false), AR ukrywa.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as scene from '../../public/js/scene.js';

const grp = () => new THREE.Group();
function setup() {
  try { scene.clearIsolation(); } catch (e) {}
  resetStore(store);
  store.setWorkMode('construction');
  store.setRoom({ width: 3000, height: 2500, depth: 4000 });
  const el = (id, groupId) => ({ id, type: 'panel', name: id, groupId, width: 500, height: 500, thickness: 18, materialId: store.state.materials[0].id, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
  store.state.elements = [el('l1'), el('l2'), el('a1', 'g1'), el('a2', 'g1'), el('b1', 'g2')];
  store.state.groups = [{ id: 'g1', name: 'G1', memberIds: ['a1', 'a2'] }, { id: 'g2', name: 'G2', memberIds: ['b1'] }];
  const world = new THREE.Scene();
  scene.elementGroups.clear();
  const groups = {};
  store.state.elements.forEach((e) => { const g = grp(); groups[e.id] = g; scene.elementGroups.set(e.id, g); });
  const refs = {
    scene: world,
    roomGroup: grp(), roomSketch: grp(), handlesGroup: grp(), dimensionGroup: grp(), axesGroup: grp(), gridHelper: grp()
  };
  refs.roomGroup.visible = false; refs.roomSketch.visible = true; // typowo w Meblu: szkic widoczny zamiast pełnego pokoju
  [refs.handlesGroup, refs.dimensionGroup, refs.axesGroup, refs.gridHelper].forEach((g) => { g.visible = true; });
  scene.__setIsolationRefsForTests(refs);
  return { groups, refs, world };
}
const vis = (groups) => Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, g.visible]));

test('S406: isolateElements w Meblu — grupa widoczna, inne grupy ukryte, pokój i szkic ukryte, helpery widoczne', () => {
  const { groups, refs } = setup();
  scene.isolateElements(['a1', 'a2'], { helpers: false });
  assert.deepEqual(vis(groups), { l1: false, l2: false, a1: true, a2: true, b1: false }, 'widoczna tylko wybrana grupa');
  assert.equal(refs.roomGroup.visible, false, 'pełny pokój ukryty');
  assert.equal(refs.roomSketch.visible, false, 'szkic pokoju ukryty');
  assert.equal(refs.handlesGroup.visible, true, 'uchwyty zostają w Meblu');
  assert.equal(refs.dimensionGroup.visible, true, 'wymiary zostają');
  assert.equal(refs.axesGroup.visible, true, 'osie zostają');
  assert.equal(refs.gridHelper.visible, true, 'siatka zostaje');
  scene.clearIsolation();
  assert.deepEqual(vis(groups), { l1: true, l2: true, a1: true, a2: true, b1: true }, 'po clearIsolation wszystkie elementy wracają');
  assert.equal(refs.roomGroup.visible, false, 'pokój wg stanu sprzed izolacji (w Meblu szkic)');
  assert.equal(refs.roomSketch.visible, true, 'szkic pokoju wraca');
});

test('S406: updateRoomVisibility nie przywraca szkicu/pokoju podczas izolacji; po clearIsolation pokój wraca', () => {
  const { refs } = setup();
  // przed izolacją: w Meblu updateRoomVisibility normalnie pokazuje szkic
  scene.updateRoomVisibility({ x: 0, y: 1600, z: 0 });
  scene.__setIsolationRefsForTests(refs); // updateRoomVisibility mógł przebudować szkic — wracamy do referencji testowych
  assert.equal(refs.roomSketch.visible, true, 'normalnie w Meblu szkic widoczny');
  scene.isolateElements(['a1', 'a2'], { helpers: false });
  assert.equal(refs.roomSketch.visible, false);
  // pętla renderu woła updateRoomVisibility co klatkę — nie może przywrócić szkicu
  for (let i = 0; i < 5; i++) scene.updateRoomVisibility({ x: 500, y: 1600, z: 500 });
  assert.equal(refs.roomSketch.visible, false, 'izolacja: updateRoomVisibility nie pokazuje szkicu');
  assert.equal(refs.roomGroup.visible, false, 'izolacja: pełny pokój też ukryty');
  scene.clearIsolation();
  assert.equal(refs.roomSketch.visible, true, 'po clearIsolation szkic wraca (snapshot)');
  scene.updateRoomVisibility({ x: 500, y: 1600, z: 500 });
  assert.equal(refs.roomGroup.visible, true, 'po clear normalne działanie: pokój wraca (w teście photoreal=true → pełny pokój)');
  assert.equal(refs.roomSketch.visible, false, 'po clear normalne działanie: bez szkicu gdy photoreal');
  // inny tryb (Pokój): pokój pełny wraca po clear
  store.setWorkMode('furniture');
  refs.roomGroup.visible = true; refs.roomSketch.visible = false;
  scene.isolateElements(['b1'], { helpers: false });
  assert.equal(refs.roomGroup.visible, false);
  scene.updateRoomVisibility({ x: 0, y: 1600, z: 0 });
  assert.equal(refs.roomGroup.visible, false, 'izolacja: pokój nie wraca');
  scene.clearIsolation();
  assert.equal(refs.roomGroup.visible, true, 'po clearIsolation pełny pokój wraca');
  store.setWorkMode('construction');
});

test('S406: zmiana zaznaczenia (kolejne isolateElements) i reapply po buildScene z zapamiętanymi opts', () => {
  const { groups, refs } = setup();
  scene.isolateElements(['l1', 'l2'], { helpers: false });
  assert.deepEqual(vis(groups), { l1: true, l2: true, a1: false, a2: false, b1: false });
  // zmiana zaznaczenia na grupę g2 (snapshot bazowy bez zmian)
  scene.isolateElements(['b1'], { helpers: false });
  assert.deepEqual(vis(groups), { l1: false, l2: false, a1: false, a2: false, b1: true });
  assert.equal(refs.roomSketch.visible, false);
  assert.equal(refs.handlesGroup.visible, true);
  // symulacja buildScene: stare grupy usunięte, nowe obiekty w elementGroups (wszystkie widoczne)
  const newGroups = {};
  Object.keys(groups).forEach((id) => { newGroups[id] = grp(); newGroups[id].visible = true; });
  scene.elementGroups.clear();
  Object.keys(newGroups).forEach((id) => scene.elementGroups.set(id, newGroups[id]));
  // reapplyIsolation z zapamiętanym helpers:false
  const kept = scene.__reapplyIsolationForTests();
  assert.deepEqual(kept, ['b1'], 'reapply pamięta aktywne ids');
  assert.deepEqual(vis(newGroups), { l1: false, l2: false, a1: false, a2: false, b1: true }, 'po buildScene izolacja nadal działa');
  assert.equal(refs.roomSketch.visible, false, 'pokój nadal ukryty po reapply');
  assert.equal(refs.handlesGroup.visible, true, 'helpers:false zapamiętane po reapply');
  // clear po reapply przywraca pokój (bazowy stan sprzed izolacji zachowany)
  scene.clearIsolation();
  assert.equal(refs.roomSketch.visible, true, 'po clear szkic wraca (także po reapply)');
  Object.values(newGroups).forEach((g) => assert.equal(g.visible, true, 'po clear wszystkie nowe grupy widoczne'));
});

test('S406: AR bez opts (helpers domyślnie true) — ukrywa też pomocniki; clear przywraca', () => {
  const { groups, refs } = setup();
  scene.isolateElements(['a1', 'a2']); // AR: bez drugiego argumentu
  assert.equal(groups.a1.visible, true); assert.equal(groups.a2.visible, true); assert.equal(groups.l1.visible, false);
  assert.equal(refs.handlesGroup.visible, false, 'AR ukrywa uchwyty');
  assert.equal(refs.dimensionGroup.visible, false, 'AR ukrywa wymiary');
  assert.equal(refs.axesGroup.visible, false, 'AR ukrywa osie');
  assert.equal(refs.gridHelper.visible, false, 'AR ukrywa siatkę');
  assert.equal(refs.roomGroup.visible, false); assert.equal(refs.roomSketch.visible, false);
  scene.clearIsolation();
  assert.equal(refs.handlesGroup.visible, true); assert.equal(refs.dimensionGroup.visible, true);
  assert.equal(refs.axesGroup.visible, true); assert.equal(refs.gridHelper.visible, true);
  assert.equal(refs.roomSketch.visible, true, 'pokój/szkic przywrócone');
  // helpers:false po AR (przełączenie zakresu) przywraca pomocniki
  scene.isolateElements(['a1'], { helpers: false });
  assert.equal(refs.handlesGroup.visible, true);
  scene.clearIsolation();
});
