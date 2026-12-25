// S275: lustro w Meblu bylo czarne (metalness 1 bez srodowiska), a w Prezentacji odbijalo HDRI/niebo.
// Teraz material lustra ma fallback studia + probe CubeCamera odbijajaca wnetrze pomieszczenia.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { pickMirrorProbeTarget, shouldRefreshMirrorProbe } from '../../public/js/mirror-probe.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S275: lustro - probka CubeCamera wybiera najwieksze lustro i stoi przed tafla (po stronie pokoju)', () => {
  const entries = [
    { cx: 100, cy: 1000, cz: -1000, nx: 0, ny: 0, nz: 1, area: 500 * 700 },
    { cx: 0, cy: 1200, cz: 500, nx: 0, ny: 0, nz: -1, area: 900 * 1000 }
  ];
  const p = pickMirrorProbeTarget(entries);
  assert.ok(p, 'wybrano lustro');
  assert.equal(p.area, 900000, 'najwieksze lustro');
  assert.equal(p.z, 470, 'probka 30 mm przed tafla w strone pomieszczenia');
  const small = pickMirrorProbeTarget(entries.slice(0, 1), { offset: 50 });
  assert.equal(small.z, -950);
  assert.equal(pickMirrorProbeTarget([]), null);
});

test('S275: odswiezanie probki lustra - throttling i ruch kamery/lustra', () => {
  const pose = { x: 0, y: 0, z: 0 };
  assert.equal(shouldRefreshMirrorProbe(null, pose, { x: 0, y: 0, z: 0 }, 1000), true, 'brak probki = odswiez');
  const last = { t: 1000, px: 0, py: 0, pz: 0, cx: 0, cy: 0, cz: 0 };
  assert.equal(shouldRefreshMirrorProbe(last, pose, { x: 0, y: 0, z: 0 }, 1100), false, 'throttle 200 ms');
  assert.equal(shouldRefreshMirrorProbe(last, pose, { x: 300, y: 0, z: 0 }, 1500), true, 'kamera sie ruszyla');
  assert.equal(shouldRefreshMirrorProbe(last, pose, { x: 10, y: 0, z: 0 }, 1500), false, 'maly ruch bez probki');
  assert.equal(shouldRefreshMirrorProbe(last, { x: 4, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, 1500), false);
});

test('S275: material lustra nie jest calkowicie metaliczny bez envMap, a scene podpina CubeCamera', () => {
  const mat = read('public/js/materials.js');
  assert.match(mat, /mat\.userData\.isMirror = true;/);
  assert.ok(!/color: 0xffffff, roughness: 0\.05, metalness: 1\.0/.test(mat), 'stare czarne lustro usuniete');
  assert.match(mat, /md\.kind === 'mirror'[\s\S]*?metalness: 0\.92/);
  assert.match(mat, /envMapIntensity: 1\.0/);
  const sc = read('public/js/scene.js');
  assert.match(sc, /function registerMirrorMeshes\(root\)/);
  assert.match(sc, /new THREE\.WebGLCubeRenderTarget\(256/);
  assert.match(sc, /new THREE\.CubeCamera\(10, 40000, mirrorProbeRT\)/);
  assert.match(sc, /registerMirrorMeshes\(g\);/);
  assert.match(sc, /mirrorMeshes\.forEach\(\(m\) => \{ m\.visible = false; \}\)/, 'lustra ukryte na czas probki');
  assert.match(sc, /updateMirrorProbe\(false\)/);
  assert.match(sc, /m\.envMap = mirrorProbeRT\.texture;/, 'material lustra dostaje odbicie wnetrza');
  const app = read('public/js/appliances.js');
  assert.match(app, /mirrorMat\.userData\.isMirror = true/);
});

