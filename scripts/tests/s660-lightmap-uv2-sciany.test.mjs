// S660: baked ambient light etap 2 — UV2 (TEXCOORD_1) ścian i mebli: atlas ścian 2×2 (UV1, lightMap channel=1),
// eksport GLB z TEXCOORD_1 (box-projection, gdy brak uv1), manifest.lightmap.walls, fallback bez pliku.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as lm from '../../public/js/lightmap.js';
import { parseShareManifest, parseShareLightmap } from '../../public/js/share-manifest.js';
import { encodeGLB } from '../../public/js/gltf.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const SHARE_VIEW = read('public/js/share-view.js');
const GLTF_EXPORT = read('public/js/gltf-export.js');
const GLTF = read('public/js/gltf.js');

const GOOD = { id: 'kuchnia', title: 'Kuchnia', demo: 'kuchnia', generatedAt: '2026-12-21T10:00:00.000Z', hdri: 'hdri.hdr', photos: ['photo-1.jpg'], night: false, notes: 'test' };
const LM = { file: 'lightmap.jpg', width: 1024, height: 896, bounds: { minX: -2000, maxX: 2000, minZ: -1750, maxZ: 1750 }, intensity: 1, source: 'cycles-top-ambient' };
const WALLS = { file: 'lightmap-walls.jpg', width: 1280, height: 800, tileWidth: 640, tileHeight: 400, span: 4000 };

test('S660: UV1 ścian — atlas 2×2 (back|right / front|left), mapowanie świat→UV', () => {
  assert.equal(lm.LIGHTMAP_CHANNEL_UV1, 1, 'lightMap ścian czyta UV1 (channel=1)');
  const room = { width: 4000, height: 2500, depth: 3500 };
  // back: środek ściany (x=0, y=h/2) → środek górnego-lewego kafla
  assert.deepEqual(lm.wallAtlasUv('back', 0, 1250, -1750, room, WALLS), [0.25, 0.75]);
  // back: lewy-dolny narożnik ściany (x=-2000, y=0) → dolny-lewy narożnik kafla
  assert.deepEqual(lm.wallAtlasUv('back', -2000, 0, -1750, room, WALLS), [0, 0.5]);
  // right: (z=0 → środek x kafla), góra (y=h) → górna krawędź atlasu
  assert.deepEqual(lm.wallAtlasUv('right', 2000, 2500, 0, room, WALLS), [0.75, 1]);
  // front: prawo = -X (obrót o 180°), dół kafli; left: prawo = -Z
  assert.deepEqual(lm.wallAtlasUv('front', -2000, 0, 1750, room, WALLS), [0.5, 0]);
  assert.deepEqual(lm.wallAtlasUv('front', 2000, 0, 1750, room, WALLS), [0, 0]);
  // left: zakres atlasu 4000 mm (szerszy niż ściana 3500) → krawędź ściany z=-1750 to prawo kafla (u=0.5+0.5*0.9375)
  assert.equal(lm.wallAtlasUv('left', -2000, 0, -1750, room, WALLS)[0], 0.5 + 0.5 * 0.9375);
  assert.equal(lm.wallAtlasUv('left', -2000, 0, -1750, room, WALLS)[1], 0);
  // S680: wallNormal w scene.js to normalna zewnętrzna (front z=+d/2 n.z=+1, back n.z=-1, right x=+w/2 n.x=+1, left n.x=-1)
  assert.equal(lm.wallFromNormal(0, 1), 'front');
  assert.equal(lm.wallFromNormal(0, -1), 'back');
  assert.equal(lm.wallFromNormal(1, 0), 'right');
  assert.equal(lm.wallFromNormal(-1, 0), 'left');
});

test('S660: materiał ściany dostaje lightMap (UV1), czyszczenie i fallback', () => {
  const mat = { lightMap: null, lightMapIntensity: 1, needsUpdate: false };
  const tex = { channel: 0 };
  assert.equal(lm.applySurfaceLightmap(mat, tex, { intensity: 0.8 }), true);
  assert.equal(mat.lightMap, tex, 'materiał ma lightMap');
  assert.equal(tex.channel, 1, 'lightMap czyta UV1 (channel=1)');
  assert.equal(mat.lightMapIntensity, 0.8);
  assert.equal(mat.needsUpdate, true);
  lm.applySurfaceLightmap(mat, tex, { intensity: 99 });
  assert.equal(mat.lightMapIntensity, 4, 'intensywność ograniczona do 4');
  assert.equal(lm.clearSurfaceLightmap(mat), true);
  assert.equal(mat.lightMap, null);
  assert.equal(lm.applySurfaceLightmap(null, tex, {}), false, 'brak materiału = bezpiecznie');
  // podłoga (UV0) i ściany (UV1) to różne kanały
  assert.equal(lm.LIGHTMAP_CHANNEL_UV0, 0);
  assert.notEqual(lm.LIGHTMAP_CHANNEL_UV0, lm.LIGHTMAP_CHANNEL_UV1);
});

test('S660: boxUv1 — deterministyczne UV2 dla każdego obiektu (meble) w [0,1], bez zer i NaN', () => {
  // 6 wierzchołków 2 trójkątów w płaszczyźnie XZ (normalna Y) — box-projection na X/Z
  const pos = new Float32Array([0, 0, 0, 100, 0, 0, 100, 0, 50, 0, 0, 0, 100, 0, 50, 0, 0, 50]);
  const nor = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]);
  const a = lm.boxUv1FromArrays(pos, nor, 6);
  const b = lm.boxUv1FromArrays(pos, nor, 6);
  assert.deepEqual(Array.from(a), Array.from(b), 'deterministyczne (bez losowości)');
  assert.equal(a.length, 12);
  for (let i = 0; i < a.length; i++) { assert.ok(Number.isFinite(a[i]) && a[i] >= 0 && a[i] <= 1, 'UV w [0,1]'); }
  // zakres rozpięty (nie wszystkie w jednym punkcie)
  const us = [a[0], a[2], a[4]], vs = [a[1], a[3], a[5]];
  assert.ok(Math.max(...us) - Math.min(...us) > 0.9, 'u pokrywa zakres');
  assert.ok(Math.max(...vs) - Math.min(...vs) > 0.9, 'v pokrywa zakres');
  // pionowa ściana (normalna X) → projekcja na Z/Y
  const pos2 = new Float32Array([0, 0, 0, 0, 200, 0, 0, 200, 80]);
  const nor2 = new Float32Array([1, 0, 0, 1, 0, 0, 1, 0, 0]);
  const c = lm.boxUv1FromArrays(pos2, nor2, 3);
  assert.deepEqual(Array.from(c), [0, 0, 0, 1, 1, 1], 'ściana YZ: u=z, v=y');
});

test('S660: eksport GLB — TEXCOORD_1 dla każdej siatki (uv1 z geometrii lub box-projection)', () => {
  assert.ok(GLTF_EXPORT.includes("g.getAttribute('uv1') || g.getAttribute('uv2')"), 'czyta uv1/uv2 z geometrii');
  assert.ok(GLTF_EXPORT.includes('boxUv1FromArrays(positions, normals, count)'), 'fallback box-projection dla mebli');
  assert.ok(GLTF_EXPORT.includes('uvs2'), 'UV2 trafia do meshy');
  assert.ok(GLTF.includes('primitive.attributes.TEXCOORD_1'), 'gltf.js zapisuje TEXCOORD_1');
  // funkcjonalnie: encodeGLB z uvs2 ma atrybut TEXCOORD_1 i drugi dostępnik VEC2
  const positions = new Float32Array([0, 0, 0, 100, 0, 0, 100, 100, 0]);
  const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1]);
  const uvs2 = lm.boxUv1FromArrays(positions, normals, 3);
  const buf = encodeGLB([{ name: 'panel', positions, normals, uvs, uvs2, indices: null, material: { color: [1, 1, 1, 1], roughness: 0.5, metallic: 0, name: 'm' } }]);
  const bytes = new Uint8Array(buf);
  const jsonLen = new DataView(buf).getUint32(12, true);
  const json = new TextDecoder('utf-8').decode(bytes.subarray(20, 20 + jsonLen));
  const gltf = JSON.parse(json);
  const attrs = gltf.meshes[0].primitives[0].attributes;
  assert.ok(attrs.TEXCOORD_0 != null, 'TEXCOORD_0 nadal jest');
  assert.ok(attrs.TEXCOORD_1 != null, 'TEXCOORD_1 dodany');
  const acc = gltf.accessors[attrs.TEXCOORD_1];
  assert.equal(acc.type, 'VEC2'); assert.equal(acc.count, 3);
});

test('S660: manifest ?share — lightmap.walls (walidacja, fallback)', () => {
  const m = parseShareManifest({ ...GOOD, lightmap: { ...LM, walls: WALLS } });
  assert.deepEqual(m.lightmap.walls, WALLS);
  const parsed = parseShareLightmap({ ...LM, walls: WALLS });
  assert.deepEqual(parsed.walls, WALLS);
  assert.ok(!('walls' in parseShareLightmap(LM)), 'bez walls klucz nieobecny (zgodność S653)');
  // niepoprawny walls ignorowany, reszta lightmapy działa
  const bad = parseShareLightmap({ ...LM, walls: { file: '../x.jpg' } });
  assert.equal(bad.walls, undefined);
  assert.equal(bad.file, 'lightmap.jpg');
  const bad2 = parseShareLightmap({ ...LM, walls: { file: 'w.jpg', width: 10, height: 10 } });
  assert.equal(bad2.walls, undefined);
  assert.deepEqual(parseShareLightmap({ ...LM, walls: { file: 'lightmap-walls.jpg', width: 1280, height: 800 } }).walls,
    { file: 'lightmap-walls.jpg', width: 1280, height: 800, tileWidth: 640, tileHeight: 400, span: 0 }, 'domyślne tileWidth/Height = połowa atlasu');
});

test('S660: three.js — ściany z lightMap UV1 (setShareWallLightmap), fallback, reset, publish', () => {
  assert.ok(SCENE.includes('applySurfaceLightmap, clearSurfaceLightmap, wallAtlasUv, wallFromNormal'), 'import helperów S660');
  assert.ok(SCENE.includes('let shareWallLightmapTexture = null'), 'stan lightmapy ścian');
  assert.ok(SCENE.includes('export function setShareWallLightmap(tex, meta)'), 'eksport setShareWallLightmap');
  assert.ok(SCENE.includes('export function resetShareWallLightmap()'), 'eksport resetShareWallLightmap');
  assert.ok(SCENE.includes('export function hasShareWallLightmap()'), 'eksport hasShareWallLightmap');
  assert.ok(SCENE.includes("g.setAttribute('uv1', new THREE.BufferAttribute(arr, 2))"), 'UV1 generowane na ścianach (atlas)');
  assert.ok(SCENE.includes('if (mat && applySurfaceLightmap(mat, a.tex, a.meta)) any = true;'), 'lightMap na materiałach ścian (S661: aktywna dzień/noc)');
  assert.ok(SCENE.includes('try { resetShareWallLightmap(); } catch (e) {}'), 'reset prezentacji czyści ściany');
  assert.ok(SCENE.includes('try { applyShareWallLightmap(); } catch (e) {} // S660'), 'updateRoom nakłada lightmapę ścian');
  assert.ok(SCENE.includes('if (shareWallLightmapTexture && shareWallLightmapMeta && !night && !lmDay) { renderer.toneMappingExposure = LMP.exposure;'), 'mniej świateł przy lightmapie ścian');
  assert.ok(SHARE_VIEW.includes("scene.setShareWallLightmap(tex, manifest.lightmap)"), 'share-view podłącza atlas ścian');
  assert.ok(SHARE_VIEW.includes('zostaje standardowe oświetlenie'), 'brak/błąd = fallback bez błędu');
  assert.ok(SCENE.split('\n').length <= 5085, 'scene.js <= 5085 linii (jest ' + SCENE.split('\n').length + ')');
  // publikowany atlas kuchni
  const m = parseShareManifest(read('public/share/kuchnia/manifest.json'));
  assert.ok(m && m.lightmap && m.lightmap.walls, 'manifest kuchni ma lightmap.walls');
  const wj = new URL('../../public/share/kuchnia/' + m.lightmap.walls.file, import.meta.url);
  assert.ok(fs.existsSync(wj), 'plik atlasu ścian istnieje');
  const sz = fs.statSync(wj).size;
  assert.ok(sz > 15000 && sz < 1500000, 'rozsądny rozmiar atlasu (' + Math.round(sz / 1024) + ' kB)');
  const head = fs.readFileSync(wj).subarray(0, 2);
  assert.equal(head[0], 0xFF); assert.equal(head[1], 0xD8, 'to JPEG');
  assert.equal(m.lightmap.walls.width, 1280); assert.equal(m.lightmap.walls.height, 800);
});
