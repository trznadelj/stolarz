// S302: kuchnia szałwiowa — doniczki na parapecie nie wchodzą w baterie (czarną i wbudowaną w zlew) ani w siebie.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM, KUCHNIA_SZAWLOWA_WINDOW } from '../../public/js/demo-kuchnia-szawlowa.js';
import { elementGroups } from './stubs/scene-stub.mjs';

function addElement(el) {
  el.id = el.id || store.newId();
  if (store.state.elements.indexOf(el) < 0) store.state.elements.push(el);
  let g = null;
  if (el.type === 'appliance') {
    g = new THREE.Group();
    applianceGroup(el, g);
  } else if (el.type === 'panel') {
    g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.thickness || 18), new THREE.MeshBasicMaterial()));
  }
  if (g) {
    g.position.set(el.transform.x, el.transform.y || 0, el.transform.z);
    g.rotation.set(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0);
    elementGroups.set(el.id, g);
  }
  return el;
}

function faucetPartBoxOf(el) {
  const g = elementGroups.get(el.id);
  g.updateMatrixWorld(true);
  const b = new THREE.Box3();
  const tmp = new THREE.Box3();
  g.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.userData.faucetPart && o.userData.sinkPart !== 'faucet') return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    b.union(tmp);
  });
  return b;
}

function decorBox(el) {
  const ry = Math.abs(((el.transform && el.transform.ry) || 0) % Math.PI);
  const turned = Math.abs(ry - Math.PI / 2) < 0.05;
  const hx = (turned ? el.depth : el.width) / 2;
  const hz = (turned ? el.width : el.depth) / 2;
  const t = el.transform;
  return new THREE.Box3(
    new THREE.Vector3(t.x - hx, t.y, t.z - hz),
    new THREE.Vector3(t.x + hx, t.y + el.height, t.z + hz)
  );
}

test('S302: kuchnia szałwiowa — doniczki na parapecie nie przecinają baterii ani siebie', () => {
  resetStore(store);
  elementGroups.clear();
  i18n.setLang('pl');
  store.setRoom({ width: KUCHNIA_SZAWLOWA_ROOM.width, height: KUCHNIA_SZAWLOWA_ROOM.height, depth: KUCHNIA_SZAWLOWA_ROOM.depth });
  buildKuchniaSzawlowa();
  const els = store.state.elements || [];
  els.forEach((el) => { if (el.type === 'appliance' || el.type === 'panel') addElement(el); });
  const standalone = els.find((e) => e.appliance === 'faucet');
  const sink = els.find((e) => e.appliance === 'sink');
  assert.ok(standalone, 'czarna bateria w demo');
  assert.ok(sink, 'zlew w demo');
  const sinkFb = faucetPartBoxOf(sink);
  const standaloneFb = faucetPartBoxOf(standalone);
  const pots = els.filter((e) => ['donica.glb', 'monstera-mala.glb'].indexOf(e.model) >= 0 || (e.appliance === 'wow-olive-branch' && e.transform && e.transform.y === KUCHNIA_SZAWLOWA_WINDOW.sill - 2)); // S421: gałąź oliwna zamiast kwiatka
  assert.equal(pots.length, 3, 'trzy doniczki na parapecie');
  const sillTop = KUCHNIA_SZAWLOWA_WINDOW.sill - 2;
  const boxes = pots.map((el) => {
    const b = decorBox(el);
    assert.equal(el.transform.y, sillTop, el.name + ': stoi na parapecie');
    assert.equal(b.intersectsBox(sinkFb), false, el.name + ': poza bryłą wbudowanej baterii zlewu ' + JSON.stringify([b.min, b.max, sinkFb.min, sinkFb.max]));
    assert.equal(b.intersectsBox(standaloneFb), false, el.name + ': poza bryłą czarnej baterii');
    // prawy odcinek deski parapetu: z -160..610, deska x -1200..-1000, ściana x >= -1200
    assert.ok(b.min.z >= -160 - 1 && b.max.z <= 610 + 1, el.name + ': w granicach deski parapetu (z ' + Math.round(b.min.z) + '..' + Math.round(b.max.z) + ')');
    assert.ok(b.max.z > -185, el.name + ': cała doniczka na prawo od wbudowanej baterii (koniec z ' + Math.round(b.max.z) + ')');
    assert.ok(b.min.x >= -1200 - 1, el.name + ': nie wchodzi w ścianę lewą');
    return b;
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      assert.equal(boxes[i].intersectsBox(boxes[j]), false, 'doniczki nie nachodzą na siebie: ' + pots[i].name + ' vs ' + pots[j].name);
    }
  }
  // Czarna bateria i wbudowana bateria zlewu są w przerwie parapetu (jak w S248)
  assert.ok(standaloneFb.max.z < -160 + 1, 'czarna bateria w przerwie parapetu');
});
