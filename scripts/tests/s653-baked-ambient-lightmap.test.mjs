// S653: baked ambient light — lightmapa podłogi z Blendera (Cycles top ortho) czytana w three.js.
// Pokrycie: parsowanie wpisu w manifeście, mapowanie UV0 podłogi (plan top), materiał lightMap,
// polityka świateł (scene.environment=null, mniej świateł), fallback bez pliku, publikacja kuchni.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as lm from '../../public/js/lightmap.js';
import { parseShareManifest, parseShareLightmap } from '../../public/js/share-manifest.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const SHARE_VIEW = read('public/js/share-view.js');
const GLTF_EXPORT = read('public/js/gltf-export.js');
const GLTF = read('public/js/gltf.js');

const GOOD = { id: 'kuchnia', title: 'Kuchnia', demo: 'kuchnia', generatedAt: '2026-12-21T10:00:00.000Z', hdri: 'hdri.hdr', photos: ['photo-1.jpg'], night: false, notes: 'test' };
const LM = { file: 'lightmap.jpg', width: 1024, height: 896, bounds: { minX: -2000, maxX: 2000, minZ: -1750, maxZ: 1750 }, intensity: 1, source: 'cycles-top-ambient' };

test('S653: lightmap — UV0 podłogi mapuje świat na obraz z góry (X w prawo, +Z na dole)', () => {
  const b = lm.normalizeLightmapBounds(LM.bounds, { width: 4000, depth: 3500 });
  assert.deepEqual(b, LM.bounds);
  // narożniki: lewy-górny = tył pokoju (-X, -Z) -> u=0, v=1; prawy-dolny = przód (+X, +Z) -> u=1, v=0
  assert.deepEqual(lm.floorUvForWorld(b.minX, b.minZ, b), [0, 1], 'tył-lewo: u=0, v=1 (góra obrazu)');
  assert.deepEqual(lm.floorUvForWorld(b.maxX, b.maxZ, b), [1, 0], 'przód-prawo: u=1, v=0 (dół obrazu)');
  assert.deepEqual(lm.floorUvForWorld(0, 0, b), [0.5, 0.5], 'środek pokoju = środek obrazu');
  const [x, z] = lm.worldForFloorUv(0.25, 0.75, b);
  assert.ok(Math.abs(x - (-1000)) < 1e-6 && Math.abs(z - (-875)) < 1e-6, 'odwrotne mapowanie UV -> świat');
  // brak bounds -> wymiary pokoju
  const d = lm.normalizeLightmapBounds(null, { width: 4000, depth: 3500 });
  assert.deepEqual(d, { minX: -2000, maxX: 2000, minZ: -1750, maxZ: 1750 });
  assert.equal(lm.lightmapFitsRoom(b, { width: 4000, depth: 3500 }), true);
  assert.equal(lm.lightmapFitsRoom(b, { width: 3000, depth: 3500 }), false, 'inne wymiary pokoju = niedopasowana lightmapa');
  // proporcje RT: 1024x896 dla 4000x3500
  assert.ok(LM.width >= LM.height && Math.abs(LM.width / LM.height - 4000 / 3500) < 0.01);
});

test('S653: materiał podłogi dostaje lightMap (channel 0 = UV0), intensywność z manifestu, czyszczenie', () => {
  const mat = { lightMap: null, lightMapIntensity: 1, needsUpdate: false };
  const tex = { channel: 1 };
  assert.equal(lm.applyFloorLightmap(mat, tex, { intensity: 1.5 }), true);
  assert.equal(mat.lightMap, tex, 'materiał ma lightMap');
  assert.equal(tex.channel, lm.LIGHTMAP_CHANNEL_UV0, 'lightMap czyta UV0 (channel=0)');
  assert.equal(mat.lightMapIntensity, 1.5);
  assert.equal(mat.needsUpdate, true, 'rekompilacja shadera po zmianie');
  assert.equal(lm.hasFloorLightmap(mat), true);
  // intensywność ograniczona do 0..4; brak wartości -> 1
  lm.applyFloorLightmap(mat, tex, { intensity: 99 });
  assert.equal(mat.lightMapIntensity, 4);
  lm.applyFloorLightmap(mat, tex, {});
  assert.equal(mat.lightMapIntensity, 1);
  // czyszczenie (powrót do świateł czasu rzeczywistego)
  assert.equal(lm.clearFloorLightmap(mat), true);
  assert.equal(mat.lightMap, null);
  assert.equal(lm.hasFloorLightmap(mat), false);
  assert.equal(lm.clearFloorLightmap({}), false);
  assert.equal(lm.applyFloorLightmap(null, tex, {}), false);
  // polityka świateł: przy lightmapie mniej światła środowiskowego/dir niż dotychczasowy dzień share
  const p = lm.LIGHTMAP_LIGHT_POLICY.day;
  assert.ok(p.hemi < 0.08 && p.dir < 0.5, 'mniej hemi/dir niż SHARE_DAY (0.08/0.35)');
  assert.ok(p.exposure > 0 && p.exposure < 1.2);
});

test('S653: manifest ?share — wpis lightmap (walidacja, fallback bez wpisu)', () => {
  const m0 = parseShareManifest(GOOD);
  assert.equal(m0.lightmap, undefined, 'stary manifest bez lightmapy działa jak dotąd');
  assert.ok(!('lightmap' in m0), 'brak klucza lightmap, gdy nie podano (zgodność deepEqual)');
  const m1 = parseShareManifest({ ...GOOD, lightmap: LM });
  assert.deepEqual(m1.lightmap, LM);
  assert.deepEqual(parseShareLightmap(LM), LM);
  assert.deepEqual(parseShareLightmap({ file: 'lightmap.jpg', bounds: LM.bounds, intensity: 9 }).intensity, 4, 'intensywność ograniczona do 4');
  assert.equal(parseShareLightmap({ file: 'lightmap.jpg', bounds: LM.bounds }).intensity, 1, 'domyślna intensywność 1');
  assert.equal(parseShareLightmap(null), null);
  assert.equal(parseShareLightmap('lightmap.jpg'), null);
  assert.equal(parseShareLightmap({ file: '../lightmap.jpg' }), null, 'zła ścieżka pliku');
  assert.equal(parseShareLightmap({ file: 'lightmap.jpg', width: 16, height: 16 }), null, 'za mały obraz');
  assert.equal(parseShareLightmap({ file: 'lightmap.jpg', width: 20000, height: 1024 }), null, 'za duży obraz');
  assert.equal(parseShareLightmap({ file: 'lightmap.jpg', bounds: { minX: 10, maxX: 10, minZ: 0, maxZ: 10 } }), null, 'złe bounds');
  assert.equal(parseShareLightmap({ file: 'lightmap.jpg', bounds: [1, 2, 3, 4] }), null);
  assert.equal(parseShareManifest({ ...GOOD, lightmap: { file: '../x.jpg' } }).lightmap, undefined, 'błędny wpis = ignorowany (zwykłe oświetlenie)');
});

test('S653: publikowana lightmapa kuchni (manifest + plik + granice pokoju)', () => {
  const raw = read('public/share/kuchnia/manifest.json');
  const m = parseShareManifest(raw);
  assert.ok(m && m.lightmap, 'manifest kuchni ma wpis lightmap');
  assert.equal(m.lightmap.file, 'lightmap.jpg');
  const jpg = new URL('../../public/share/kuchnia/lightmap.jpg', import.meta.url);
  assert.ok(fs.existsSync(jpg), 'public/share/kuchnia/lightmap.jpg istnieje');
  const size = fs.statSync(jpg).size;
  assert.ok(size > 20000 && size < 1200000, 'rozsądny rozmiar lightmapy (' + Math.round(size / 1024) + ' kB)');
  const info = JSON.parse(read('public/share/kuchnia/manifest.json'));
  assert.ok(info.lightmap.width >= 512 && info.lightmap.height >= 256 && info.lightmap.width <= 2048, 'rozmiar obrazu');
  assert.equal(m.lightmap.bounds.maxX - m.lightmap.bounds.minX, 4000, 'bounds X = szerokość pokoju kuchni');
  assert.equal(m.lightmap.bounds.maxZ - m.lightmap.bounds.minZ, 3500, 'bounds Z = głębokość pokoju kuchni');
  const head = fs.readFileSync(jpg).subarray(0, 2);
  assert.equal(head[0], 0xFF); assert.equal(head[1], 0xD8, 'to JPEG');
});

test('S653: three.js — setShareLightmap, środowisko wyłączone, mniej świateł, fallback i reset', () => {
  assert.ok(SCENE.includes("import { applyFloorLightmap, clearFloorLightmap, applySurfaceLightmap") && SCENE.includes("LIGHTMAP_LIGHT_POLICY } from './lightmap.js'"), 'import modułu (S660 rozszerza o ściany)');
  assert.ok(SCENE.includes('let shareLightmapTexture = null;'));
  assert.ok(SCENE.includes('export function setShareLightmap(tex, meta)'), 'eksport setShareLightmap');
  assert.ok(SCENE.includes('export function resetShareLightmap()'), 'eksport resetShareLightmap');
  assert.ok(SCENE.includes('export function hasShareLightmap()'), 'eksport hasShareLightmap');
  assert.ok(SCENE.includes('return withShareLightmap(mat); // S653: lightmapa podłogi'), 'materiał podłogi dostaje lightMap');
  assert.ok(SCENE.includes('applyFloorLightmap(o.material, a.tex, a.meta)'), 'istniejąca podłoga dostaje lightMap po wczytaniu (S661: aktywna dzień/noc)');
  assert.ok(SCENE.includes('scene.environment = null;\n        scene.environmentIntensity = 0;'), 'środowisko wyłączone przy lightmapie');
  assert.ok(SCENE.includes('const lmDay = !!(shareLightmapTexture && shareLightmapMeta && !shareLightmapMeta.night && !night)'));
  assert.ok(SCENE.includes('if (hemiLight) hemiLight.intensity = night ? 0.008 : (lmDay ? LMP.hemi :'));
  assert.ok(SCENE.includes('if (dirLight) dirLight.intensity = night ? 0.02 : (lmDay ? LMP.dir :'));
  assert.ok(SCENE.includes('try { resetShareLightmap(); } catch (e) {}'), 'reset prezentacji czyści lightmapę');
  assert.ok(SHARE_VIEW.includes("scene.setShareLightmap(tex, manifest.lightmap)"), 'share-view podłącza lightmapę z manifestu');
  assert.ok(SHARE_VIEW.includes("zostaje standardowe oświetlenie"), 'brak/błąd lightmapy = fallback bez błędu');
  assert.ok(SHARE_VIEW.includes('window.__shareLightmap = true'));
  assert.ok(SCENE.split('\n').length <= 5085, 'scene.js <= 5085 linii (jest ' + SCENE.split('\n').length + ')');
});

test('S653: eksport GLB ma tylko UV0 (TEXCOORD_0) — lightmapa używa UV0 podłogi (bez UV2)', () => {
  assert.ok(GLTF_EXPORT.includes("g.getAttribute('uv')") && GLTF_EXPORT.includes('uvs, uvs2') && GLTF_EXPORT.includes('indices'), 'gltf-export eksportuje UV0 (+ UV2 od S660)');
  assert.ok(GLTF.includes('TEXCOORD_0'), 'gltf.js zapisuje TEXCOORD_0');
  assert.ok(GLTF.includes('TEXCOORD_1'), 'S660: gltf.js zapisuje też TEXCOORD_1 (UV2 ścian/meble)');
});
