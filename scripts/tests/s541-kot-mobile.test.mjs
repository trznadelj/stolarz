// S541: dotkniecie kota na telefonie nie mrozi aplikacji — pick kota po bounding boxie zamiast raycastu
// po ~222 tys. trojkatow szkieletu (Mesh.raycast liczyl skinning w JS dla kazdego wierzcholka, a pickTouch
// robi 29 probek na dotyk). Reakcja kota (miau/podskok/dymek) bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import * as THREE from 'three';
import { catBoxRaycast } from '../../public/js/scene-cat.js';
import { isCatElement, createCatState, reactCatState, stepCatWalk, catVisualPose } from '../../public/js/cat-walk.js';

const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const PICK_SRC = await readFile(new URL('../../public/js/scene-cat.js', import.meta.url), 'utf8');
const INTERACTION_SRC = await readFile(new URL('../../public/js/interaction-core.js', import.meta.url), 'utf8');
const APP_SRC = await readFile(new URL('../../public/app.js', import.meta.url), 'utf8');
const LP_SRC = await readFile(new URL('../../public/js/mobile-long-press.js', import.meta.url), 'utf8');

test('S541: kot w scenie dostaje szybki raycast po bbox (pick nie liczy 222k trojkatow)', () => {
  assert.match(SCENE_SRC, /import \{[^}]*catBoxRaycast[^}]*\} from '\.\/scene-cat\.js'/, 'scene.js importuje catBoxRaycast z scene-cat.js');
  assert.match(SCENE_SRC, /if \(el\.model === CAT_MODEL\) o\.raycast = catBoxRaycast;/, 'tylko siatki kota podmieniaja raycast');
  assert.match(PICK_SRC, /intersectBox\s*\(/, 'pick kota testuje bounding box');
  assert.match(PICK_SRC, /applyMatrix4\(mesh\.matrixWorld\)/, 'bbox w przestrzeni swiata (pozycja/obrot/skala)');
  assert.doesNotMatch(PICK_SRC, /applyBoneTransform|Mesh\.prototype\.raycast/, 'bez raycastu po trojkatach szkieletu');
  assert.match(INTERACTION_SRC, /export function pickTouch/, 'pickTouch (29 probek) zostaje, ale trafia w tani raycast kota');
});

test('S541: catBoxRaycast trafia w bbox w przestrzeni swiata, szanuje near/far i nie psuje wyniku picka', () => {
  const geo = new THREE.BoxGeometry(2, 2, 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  mesh.position.set(10, 2, 0);
  mesh.scale.set(1, 1, 1);
  mesh.updateMatrixWorld(true);
  // promien z przodu w osi Z, w srodek przesunietego boxa
  const rc = new THREE.Raycaster(new THREE.Vector3(10, 2, 10), new THREE.Vector3(0, 0, -1));
  assert.equal(rc.near, 0);
  const hits = [];
  catBoxRaycast.call(mesh, rc, hits);
  assert.equal(hits.length, 1, 'jedno trafienie w box');
  assert.equal(hits[0].object, mesh);
  assert.ok(Math.abs(hits[0].point.x - 10) < 1e-6 && Math.abs(hits[0].point.y - 2) < 1e-6, 'punkt trafienia w przestrzeni swiata');
  assert.ok(Math.abs(hits[0].point.z - 1) < 1e-6, 'przednia sciana boxa (z=1)');
  assert.ok(Math.abs(hits[0].distance - 9) < 1e-6, 'distance wzdloz promienia');
  assert.equal(hits[0].face, null, 'face null (guardy w pickWithMeta/pickTouch obsluguja)');
  // nietrafienie obok
  const miss = [];
  const rcMiss = new THREE.Raycaster(new THREE.Vector3(50, 50, 10), new THREE.Vector3(0, 0, -1));
  catBoxRaycast.call(mesh, rcMiss, miss);
  assert.equal(miss.length, 0, 'promien obok boxa nie trafia');
  // far za blisko
  const nearRc = new THREE.Raycaster(new THREE.Vector3(10, 2, 10), new THREE.Vector3(0, 0, -1), 9.5, 100);
  const nearHits = [];
  catBoxRaycast.call(mesh, nearRc, nearHits);
  assert.equal(nearHits.length, 0, 'raycaster.near respektowany');
});

test('S541: bbox raycast jest wielokrotnie szybszy od raycastu po trojkatach (dowod na przyczyne mrozenia)', () => {
  // ~40 tys. trojkatow (mniej niz kot ~222k, a i tak obrazuje roznice)
  const geo = new THREE.SphereGeometry(1, 200, 100);
  geo.computeBoundingBox(); // rozgrzewka: boundingBox liczony raz i cache'owany (jak w grze po pierwszym picku)
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  mesh.position.set(0, 0, 0);
  mesh.updateMatrixWorld(true);
  const rc = new THREE.Raycaster(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, -1));
  const warm = [];
  catBoxRaycast.call(mesh, rc, warm); // rozgrzewka JIT + cache bbox
  const raw = [];
  const t0 = performance.now();
  THREE.Mesh.prototype.raycast.call(mesh, rc, raw);
  const rawMs = performance.now() - t0;
  const fast = [];
  const t1 = performance.now();
  catBoxRaycast.call(mesh, rc, fast);
  const fastMs = performance.now() - t1;
  assert.ok(raw.length >= 1 && fast.length >= 1, 'oba raycasty trafiaja');
  assert.ok(fastMs < 25, 'bbox raycast natychmiastowy po rozgrzewce (' + fastMs.toFixed(2) + ' ms)');
  assert.ok(fastMs < rawMs, 'bbox szybszy od trojkatow (bbox ' + fastMs.toFixed(2) + ' ms vs trojkaty ' + rawMs.toFixed(2) + ' ms)');
});

test('S541: reakcja kota na klik bez zmian — miau (paw/podskok) i mruczenie (idle/merdanie), kot rozpoznawany po modelu', () => {
  const el = { id: 's541-cat', type: 'model', model: 'kot.glb', catWalk: true, transform: { x: 0, y: 0, z: 0, ry: 0 } };
  assert.equal(isCatElement(el), true);
  const st = createCatState(0.5);
  st.x = 0; st.z = 0;
  const r1 = reactCatState(st, 0);
  assert.equal(r1.kind, 'meow');
  assert.equal(r1.msgKey, 'cat.meow');
  stepCatWalk(st, 0.016, null);
  const p1 = catVisualPose(st);
  assert.equal(p1.clip, 'paw', 'miau = klip paw (podskok)');
  assert.ok(st.msgTime > 0 && st.react, 'dymek i reakcja ustawione');
  st.react = null; st.msgTime = 0;
  const r2 = reactCatState(st, 0);
  assert.equal(r2.kind, 'purr');
  assert.equal(r2.msgKey, 'cat.purr');
  stepCatWalk(st, 0.016, null);
  assert.equal(catVisualPose(st).clip, 'idle', 'mruczenie = idle (merdanie)');
});

test('S541: w Prezentacji long-press nie robi drugiego picka (tap = jeden pick, nie dwa)', () => {
  assert.match(APP_SRC, /isIgnored: \(\) => scene\.getView\(\) === 'iso' \|\| store\.workMode === 'presentation'/, 'long-press w Prezentacji pominity (bez podwojnego pickTouch)');
  assert.match(LP_SRC, /if \(o\.isIgnored && o\.isIgnored\(\)\) return;[\s\S]{0,80}o\.pick/, 'isIgnored zwraca przed pickiem');
});

test('S541: limity plikow po zmianie (scene.js < 5100)', () => {
  const sceneLines = SCENE_SRC.split('\n').filter((l, i, a) => i < a.length - 1 || l.length > 0).length;
  assert.ok(sceneLines < 5100, 'scene.js ma ' + sceneLines + ' linii (< 5100)');
});
