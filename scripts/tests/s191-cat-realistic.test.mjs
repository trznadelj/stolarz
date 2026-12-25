// S191: realistyczny kot (ragdoll-pet) — model z animacjami, SkeletonUtils/AnimationMixer, klipy i zachowanie S183.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import './helpers.mjs';
import {
  CAT_MODEL, CAT_MODEL_YAW, CAT_PAUSE_CLIPS, CAT_DEFAULTS,
  isCatElement, catWalkActive, catClipFor, catPauseClip, createCatState,
  stepCatWalk, reactCatState, buildCatPath, catVisualPose, turnTowardAngle,
  CAT_VISUAL_SCALE, catVisualHeight
} from '../../public/js/cat-walk.js';
import { DECORATIONS } from '../../public/js/decorations.js';

const ROOT = new URL('../../', import.meta.url);
const MODEL_PATH = new URL('../../public/models/kot.glb', import.meta.url);
const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const SKELETON_SRC = await readFile(new URL('../../public/vendor/three/addons/utils/SkeletonUtils.js', import.meta.url), 'utf8');
const NOTICES = await readFile(new URL('../../THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8');
const SW = await readFile(new URL('../../public/sw.js', import.meta.url), 'utf8');
const ROOMS_SRC = await readFile(new URL('../../public/js/rooms-data.js', import.meta.url), 'utf8');

function parseGlb(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'nagłówek glTF');
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
}

const ROOM = { width: 4000, height: 2500, depth: 3500 };
const OBSTACLES = [{ x1: -1900, x2: 1900, z1: -1650, z2: -900 }, { x1: 450, x2: 1850, z1: 600, z2: 1400 }];

test('S191: kot.glb to realistyczny model ze szkieletem i klipami (ragdoll-pet, pełna jakość + Draco)', async () => {
  assert.equal(CAT_MODEL, 'kot.glb');
  const info = await stat(MODEL_PATH);
  assert.ok(info.size > 1_000_000, 'model nie jest już low-poly (mamy pełny ragdoll): ' + info.size);
  assert.ok(info.size < 4_000_000, 'model nie jest za ciężki dla PWA (Draco): ' + info.size);
  const glb = parseGlb(await readFile(MODEL_PATH));
  const names = (glb.animations || []).map((a) => a.name).sort();
  for (const need of ['idle', 'walk', 'sit', 'groom', 'paw']) assert.ok(names.includes(need), 'brak klipu ' + need);
  assert.ok((glb.skins || []).length >= 1 && glb.skins[0].joints.length >= 20, 'szkielet (skinned mesh) obecny');
  let tris = 0;
  for (const m of glb.meshes || []) for (const p of m.primitives) {
    tris += p.indices != null ? glb.accessors[p.indices].count / 3 : glb.accessors[p.attributes.POSITION].count / 3;
  }
  assert.ok(tris >= 100000 && tris <= 300000, 'pełna jakość ragdoll (~222k trójkątów), jest ' + Math.round(tris));
  assert.ok((glb.extensionsUsed || []).includes('KHR_draco_mesh_compression'), 'geometria skompresowana Draco');
  const meshes = (glb.meshes || []).map((m) => m.name);
  assert.ok(meshes.includes('cat_skin') && meshes.includes('cat_eyes') && meshes.includes('cat_whiskers'), 'siatki kota');
});

test('S191: SkeletonUtils.clone i AnimationMixer podłączone w scenie, kot używa klipów', () => {
  assert.match(SKELETON_SRC, /export function clone\(source\)/);
  assert.match(SKELETON_SRC, /isSkinnedMesh/);
  assert.match(SKELETON_SRC, /skeleton\.bones = sourceBones\.map/);
  assert.match(SCENE_SRC, /function modelBounds\(obj\)/, 'bbox pozie bind dla SkinnedMesh — kot nie pływa');
  assert.match(SCENE_SRC, /const b0 = modelBounds\(clone\)/);
  assert.match(SCENE_SRC, /const b1 = modelBounds\(clone\)/);
  assert.doesNotMatch(SCENE_SRC, /const b0 = new THREE\.Box3\(\)\.setFromObject\(clone\)/, 'Box3 na skinned meshu dawał zły rozmiar/offset');
  assert.match(SCENE_SRC, /import \{ clone as skeletonClone \} from 'three\/addons\/utils\/SkeletonUtils\.js'/);
  assert.match(SCENE_SRC, /const clone = skeletonClone\(modelSrc\)/, 'klon kota ze szkieletem');
  assert.match(SCENE_SRC, /import \{ DRACOLoader \} from 'three\/addons\/loaders\/DRACOLoader\.js'/);
  assert.match(SCENE_SRC, /draco\.setDecoderPath\('\.\/vendor\/three\/addons\/libs\/draco\/gltf\/'\)/);
  assert.match(SCENE_SRC, /gltfLoader\.setDRACOLoader\(draco\)/);
  assert.match(SCENE_SRC, /new THREE\.AnimationMixer\(g\)/, 'mixer na grupie kota');
  assert.match(SCENE_SRC, /modelAnimations\.set\(filename, gltf\.animations/, 'klipy zapisane z GLTF');
  assert.match(SCENE_SRC, /rig\.actions\.set\(clip\.name, rig\.mixer\.clipAction\(clip\)\)/);
  assert.match(SCENE_SRC, /function playCatClip\(rig, name, dt\)/);
  assert.match(SCENE_SRC, /function resetCatClip\(rig\)/);
  assert.match(SCENE_SRC, /skeleton\.pose\(\)/, 'powrót do pozy bazowej po wyłączeniu catWalk');
  assert.match(SCENE_SRC, /playCatClip\(rig, pose\.clip \|\| catClipFor\(st\), dt\)/);
  assert.match(SCENE_SRC, /resetCatClip\(oldRig\)/);
  assert.match(SCENE_SRC, /CAT_VISUAL_SCALE/, 'kot skalowany wizualnie 0.7× w auto-skalowaniu');
  assert.match(SCENE_SRC, /stepCatWalk\(st, dt, path, \{ bobAmp: 0 \}\)/, 'bez proceduralnego boba (stopy na podłodze)');
  assert.match(SCENE_SRC, /area === 'floor' && el\.catWalk === true\) baseY = 0/, 'chodzący kot na podłodze zawsze y=0');
});

test('S191: klipy — chód walk, pauza idle/sit/groom losowo, klik paw lub idle', () => {
  assert.deepEqual(CAT_PAUSE_CLIPS, ['idle', 'sit', 'groom']);
  assert.equal(catPauseClip(() => 0.0), 'idle');
  assert.equal(catPauseClip(() => 0.5), 'sit');
  assert.equal(catPauseClip(() => 0.99), 'groom');
  const st = createCatState(0.5);
  assert.equal(catClipFor(st), 'idle');
  st.moving = true;
  assert.equal(catClipFor(st), 'walk');
  st.moving = false; st.walking = false; st.pauseClip = 'sit';
  assert.equal(catClipFor(st), 'sit');
  reactCatState(st, 0.2);
  assert.equal(catClipFor(st), 'paw', 'klik (miau) → paw');
  reactCatState(st, 0.2);
  assert.equal(catClipFor(st), 'idle', 'drugi klik (mruczenie) → idle');
});

test('S191: pauza losuje klip z listy i stan niesie pole clip', () => {
  const path = buildCatPath(ROOM, OBSTACLES);
  const st = createCatState(0.5);
  st.x = path.pts[0].x; st.z = path.pts[0].z;
  st.nextPause = 0.01;
  stepCatWalk(st, 0.05, path, { pauses: true, rand: () => 0.9 });
  assert.equal(st.walking, false);
  assert.equal(st.pauseClip, 'groom');
  assert.equal(st.clip, 'groom');
  // W trakcie chodu klip to walk.
  const st2 = createCatState(0.5);
  st2.x = path.pts[0].x; st2.z = path.pts[0].z;
  for (let i = 0; i < 10; i++) stepCatWalk(st2, 0.05, path, { pauses: false });
  assert.equal(st2.clip, 'walk');
  assert.ok(st2.phase > 0);
});

test('S191: orientacja modelu +Z i zachowanie S183 (trasa, catWalk, el.transform nietknięty)', () => {
  assert.equal(CAT_MODEL_YAW, Math.PI / 2, 'ragdoll patrzy w +Z — obrót +90° względem starej figurki');
  const cat = { id: 'k1', type: 'model', model: 'kot.glb', catWalk: true, catWalkArea: 'floor', transform: { x: -1100, y: 0, z: 300, rx: 0, ry: 0.3, rz: 0 } };
  const base = JSON.parse(JSON.stringify(cat.transform));
  assert.equal(isCatElement(cat), true);
  assert.equal(catWalkActive(cat, 'presentation'), true);
  assert.equal(catWalkActive(cat, 'furniture'), false);
  const path = buildCatPath(ROOM, OBSTACLES);
  assert.ok(path.pts.length >= 4);
  const st = createCatState(0.5);
  st.x = path.pts[0].x; st.z = path.pts[0].z;
  for (let i = 0; i < 120; i++) stepCatWalk(st, 0.05, path, { pauses: false });
  const pose = catVisualPose(st);
  for (const k of ['dx', 'dz', 'dy', 'rotY', 'roll', 'pitch']) assert.ok(Number.isFinite(pose[k]), k);
  assert.equal(pose.clip, 'walk');
  assert.deepEqual(cat.transform, base, 'el.transform bez zmian');
  assert.ok(CAT_DEFAULTS.speed >= 150 && CAT_DEFAULTS.speed <= 250);
  // Scena nie przypisuje el.transform w updateAnimations.
  const ua = SCENE_SRC.indexOf('export function updateAnimations()');
  const uaEnd = SCENE_SRC.indexOf('let dimensionGroup = null;', ua);
  const anim = SCENE_SRC.slice(ua, uaEnd);
  assert.doesNotMatch(anim, /\.transform\.(x|y|z|ry)\s*=/);
  assert.match(anim, /positionElementGroup\(el, g\)/);
  assert.match(anim, /pose\.rotY \+ CAT_MODEL_YAW/);
});

test('S191: płynny obrót — ograniczona prędkość kątowa zamiast skoku o 90°', () => {
  assert.ok(CAT_DEFAULTS.turnRate >= Math.PI && CAT_DEFAULTS.turnRate <= Math.PI * 2, 'turnRate ~180-360°/s: ' + CAT_DEFAULTS.turnRate);
  // 90° w jedną stronę: nie skacze od razu, idzie najkrótszą drogą i dochodzi do celu.
  assert.ok(Math.abs(turnTowardAngle(0, Math.PI / 2, 0.1) - 0.1) < 1e-9);
  assert.ok(Math.abs(turnTowardAngle(0, -Math.PI / 2, 0.1) + 0.1) < 1e-9);
  const path = buildCatPath(ROOM, OBSTACLES);
  const st = createCatState(0.5);
  st.x = path.pts[0].x; st.z = path.pts[0].z;
  const dt = 1 / 60;
  const maxStep = CAT_DEFAULTS.turnRate * dt + 1e-6;
  let prevRot = st.rotY, prevHead = st.heading, maxRotDelta = 0, maxHeadDelta = 0;
  for (let i = 0; i < 600; i++) {
    stepCatWalk(st, dt, path, { pauses: false });
    const dr = Math.abs(st.rotY - prevRot), dh = Math.abs(st.heading - prevHead);
    maxRotDelta = Math.max(maxRotDelta, dr);
    maxHeadDelta = Math.max(maxHeadDelta, dh);
    assert.ok(dr <= maxStep + 1e-9, 'obrót kota nie skacze (Δ ' + dr.toFixed(3) + ' > ' + maxStep.toFixed(3) + ')');
    assert.ok(dh <= maxStep + 1e-9, 'kierunek kota nie skacze (Δ ' + dh.toFixed(3) + ' > ' + maxStep.toFixed(3) + ')');
    prevRot = st.rotY; prevHead = st.heading;
  }
  assert.ok(maxRotDelta > 0 && maxHeadDelta > 0, 'kot faktycznie się obraca');
});

test('S191: dekoracja kot ma proporcje kota (400-440 mm) i atrybucja jest w notices + sw.js', () => {
  const cat = DECORATIONS.find((d) => d.id === 'kot');
  assert.ok(cat && cat.model === 'kot.glb');
  assert.ok(cat.height >= 400 && cat.height <= 440, 'wysokość kota ' + cat.height);
  assert.ok(cat.depth > cat.width, 'dłuższy z ogonem niż szeroki');
  // S191: wizualnie 0.7× (420 → ~294 mm) — kot nie jest za duży względem mebli.
  assert.ok(Math.abs(CAT_VISUAL_SCALE - 0.7) < 1e-9);
  const vh = catVisualHeight({ type: 'model', model: 'kot.glb', height: 420 });
  assert.ok(vh >= 285 && vh <= 300, 'wizualna wysokość kota ~290-300 mm, jest ' + vh);
  assert.equal(catVisualHeight({ type: 'model', model: 'pies.glb', height: 420 }), 420, 'inne modele bez skalowania');
  // Presety pokojów: żaden kot nie może mieć y > 0 (lewitacja).
  const catLines = ROOMS_SRC.split(/\r?\n/).filter((l) => /dec:\s*'kot'/.test(l));
  assert.ok(catLines.length >= 3, 'kot w presetach pokoi');
  for (const l of catLines) assert.doesNotMatch(l, /\by:\s*[1-9]/, 'kot w rooms-data bez y>0: ' + l.trim());
  assert.match(NOTICES, /ragdoll-pet/i);
  assert.match(NOTICES, /lin-pycom/);
  assert.match(NOTICES, /CC BY 4\.0/);
  assert.match(NOTICES, /blink/);
  assert.match(NOTICES, /Draco/);
  assert.match(SW, /"\/models\/kot\.glb"|\.\/models\/kot\.glb/);
  assert.match(SW, /\.\/vendor\/three\/addons\/loaders\/DRACOLoader\.js/);
  assert.match(SW, /\.\/vendor\/three\/addons\/libs\/draco\/gltf\/draco_decoder\.wasm/);
  assert.match(SW, /\.\/vendor\/three\/addons\/utils\/SkeletonUtils\.js/);
});
