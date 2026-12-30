// S275: lustro w Meblu bylo czarne (metalness 1 bez srodowiska), a w Prezentacji odbijalo HDRI/niebo.
// Teraz material lustra ma fallback studia + probe CubeCamera odbijajaca wnetrze pomieszczenia.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S275/S407: material lustra + planar reflection (kamera odbita, render target, skala odbicia)', () => {
  const mat = read('public/js/materials.js');
  assert.match(mat, /mat\.userData\.isMirror = true;/);
  assert.ok(!/color: 0xffffff, roughness: 0\.05, metalness: 1\.0/.test(mat), 'stare czarne lustro usuniete');
  assert.match(mat, /md\.kind === 'mirror'[\s\S]*?metalness: 0\.92/);
  assert.match(mat, /envMapIntensity: 1\.0/);
  const sc = read('public/js/scene.js');
  assert.match(sc, /function registerMirrorMeshes\(root\)/);
  assert.match(sc, /import \{ createMirrorSystem \} from '\.\/mirror-planar\.js'/);
  assert.match(sc, /registerMirrorMeshes\(g\);/);
  assert.match(sc, /updateMirrorProbe\(false\)/);
  assert.match(sc, /mirrorSystem\.register\(root\)/);
  assert.match(sc, /mirrorSystem\.update\(\)/);
  const mp = read('public/js/mirror-planar.js');
  assert.match(mp, /export function mirrorVirtualPose/);
  assert.match(mp, /new THREE\.WebGLRenderTarget\(rw, rh/);
  assert.match(mp, /texture2DProj\( tDiffuse, vUv \)/);
  assert.match(mp, /mirrorVirtualPose\(camPos, camQuat, mirrorPos, normal\)/);
  assert.match(mp, /meshes hidden|e\.mesh\.visible = false/);
  const app = read('public/js/appliances.js');
  assert.match(app, /mirrorMat\.userData\.isMirror = true/);
});
