// S268: kot w kuchni przykladowej reaguje na klik (miau + podskok) - takze poza Prezentacja.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as scene from '../../public/js/scene.js';
import { isCatElement, resetCatSoundState, CAT_SOUND_FILES } from '../../public/js/cat-walk.js';
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM } from '../../public/js/demo-kuchnia-szawlowa.js';

const INTERACTION_SRC = fs.readFileSync(new URL('../../public/js/interaction.js', import.meta.url), 'utf8');
const SCENE_SRC = fs.readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');

test('S268: pokeCat na kocie odtwarza meow (mock audio) i ustawia reakcje', () => {
  resetCatSoundState();
  resetStore(store);
  const cat = { id: 's268-cat', type: 'model', model: 'kot.glb', catWalk: true, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  store.setState({ elements: [cat] });
  assert.ok(fs.existsSync(new URL('../../public/' + CAT_SOUND_FILES.meow, import.meta.url)), 'plik miau istnieje');
  const made = [];
  class FakeAudio {
    constructor(src) { this.src = src; this.playCount = 0; made.push(this); }
    addEventListener() {}
    play() { this.playCount++; return Promise.resolve(); }
  }
  const prevAudio = globalThis.Audio;
  globalThis.Audio = FakeAudio;
  try {
    const res = scene.pokeCat('s268-cat');
    assert.ok(res, 'pokeCat zwraca reakcje');
    assert.equal(res.kind, 'meow');
    assert.equal(res.msgKey, 'cat.meow');
    assert.equal(made.length, 1, 'utworzono jeden element Audio');
    assert.equal(made[0].src, 'sounds/kot-miauczy.mp3');
    assert.equal(made[0].playCount, 1, 'meow odtworzone');
  } finally {
    if (prevAudio === undefined) delete globalThis.Audio; else globalThis.Audio = prevAudio;
    resetCatSoundState();
  }
});

test('S268: kot jest klikalny w picku (resolvePickHits zwraca kota, S252 go nie blokuje)', async () => {
  globalThis.addEventListener = globalThis.addEventListener || (() => {});
  globalThis.removeEventListener = globalThis.removeEventListener || (() => {});
  const interaction = await import('../../public/js/interaction.js');
  resetStore(store);
  store.setLayers(null);
  store.setState({ elements: [{ id: 's268-cat', type: 'model', model: 'kot.glb', catWalk: true }] });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(260, 300, 500), new THREE.MeshBasicMaterial());
  mesh.userData.elId = 's268-cat';
  mesh.position.set(0, 150, 0);
  const g = new THREE.Group();
  g.add(mesh);
  g.updateMatrixWorld(true);
  const cam = new THREE.PerspectiveCamera(50, 1, 1, 5000);
  cam.position.set(0, 150, 1500);
  cam.lookAt(0, 150, 0);
  cam.updateMatrixWorld(true);
  const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2(0, 0), cam);
  const hits = rc.intersectObjects([mesh], false);
  assert.ok(hits.length >= 1, 'promien trafia kota');
  const res = interaction.resolvePickHits(hits);
  assert.ok(res.hit, 'kot wybrany w picku');
  assert.equal(res.hit.object.userData.elId, 's268-cat');
  assert.equal(res.blocked, false);
  assert.equal(interaction.isEffectivelyVisible(mesh), true);
  // Ukryty rodzic (izolacja) nadal poprawnie ukrywa kota (S252).
  g.visible = false;
  const hidden = interaction.resolvePickHits(hits);
  assert.equal(hidden.hit, null);
  g.visible = true;
});

test('S268: w demie kuchnia-szawlowa kot jest elementem kota (catWalk) na podlodze', () => {
  resetStore(store);
  store.setRoom({ width: KUCHNIA_SZAWLOWA_ROOM.width, height: KUCHNIA_SZAWLOWA_ROOM.height, depth: KUCHNIA_SZAWLOWA_ROOM.depth });
  buildKuchniaSzawlowa();
  const cats = (store.state.elements || []).filter(isCatElement);
  assert.equal(cats.length, 1, 'jeden kot w kuchni szalwiowej');
  const cat = cats[0];
  assert.equal(cat.model, 'kot.glb');
  assert.equal(cat.catWalk, true, 'kot chodzi w Prezentacji');
  assert.equal(cat.catWalkArea, 'floor');
  assert.equal(cat.transform.y || 0, 0, 'kot na podlodze');
  assert.ok(Math.abs(cat.transform.x) < KUCHNIA_SZAWLOWA_ROOM.width / 2 - 100, 'kot w pokoju (x)');
  assert.ok(Math.abs(cat.transform.z) < KUCHNIA_SZAWLOWA_ROOM.depth / 2 - 100, 'kot w pokoju (z)');
});

test('S268: klik w kota poza Prezentacja tez wywoluje pokeCat, reakcja dziala w kazdym trybie', () => {
  const up = INTERACTION_SRC.slice(INTERACTION_SRC.indexOf('export function onPointerUp'));
  assert.match(up, /isCatElement\(lampEl\)[\s\S]{0,400}pokeCat\(d\.elId\)/, 'onPointerUp: klik w kota -> pokeCat');
  assert.match(SCENE_SRC, /const presenting = store\.workMode === 'presentation';/);
  assert.match(SCENE_SRC, /const wants = walking \|\| !!st\.react \|\| st\.msgTime > 0;/, 'reakcja dziala takze poza Prezentacja');
  assert.match(SCENE_SRC, /else if \(presenting && area === 'floor' && el\.catWalk === true\) baseY = 0/, 'chodzenie tylko w Prezentacji');
});
