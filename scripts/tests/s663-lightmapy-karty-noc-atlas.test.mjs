// S663: lightmapy — karty Przykładów (loadRoomPreset/loadMieszkanieSample), nocny atlas ścian kuchni (manifest+index),
// grunt pod atlas mebli (prototyp lightMap channel=1 + UV1 box-projection na elementach).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as lm from '../../public/js/lightmap.js';
import { parseShareManifest, parseShareLightmap } from '../../public/js/share-manifest.js';
import { parseLightmapIndex, lightmapMetaFor, lightmapEntryFor } from '../../public/js/lightmaps.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const exists = (p) => fs.existsSync(new URL(p, ROOT));
const APP_DEMOS = read('public/js/app-demos.js');
const APP_SHARE = read('public/js/app-share.js');
const SCENE = read('public/js/scene.js');
const SHARE_VIEW = read('public/js/share-view.js');
const LOADER = read('public/js/lightmaps-loader.js');
const INDEX_RAW = read('public/lightmaps/index.json');
const LM = { file: 'lightmap.jpg', width: 1024, height: 896, bounds: { minX: -2000, maxX: 2000, minZ: -1750, maxZ: 1750 }, intensity: 1, source: 'cycles-top-ambient' };
const GOOD = { id: 'kuchnia', title: 'Kuchnia', demo: 'kuchnia', generatedAt: '2026-12-21T10:00:00.000Z', hdri: 'hdri.hdr', photos: ['photo-1.jpg'], night: false, notes: 'test' };

test('S663: karty Przykładów — lightmapy pokoi demo ładowane w loadRoomPreset i loadMieszkanieSample (z resetem)', () => {
  assert.ok(APP_DEMOS.includes("import('./lightmaps-loader.js').then((m) => { m.resetDemoLightmaps(); return m.applyDemoLightmaps(p.name); })"), 'loadRoomPreset (Salon/Sypialnia/Łazienka) woła loader z resetem');
  assert.ok(APP_DEMOS.includes("import('./lightmaps-loader.js').then((m) => { m.resetDemoLightmaps(); return m.applyDemoLightmaps('mieszkanie'); })"), 'loadMieszkanieSample woła loader z resetem');
  assert.ok(APP_SHARE.includes("applyDemoLightmaps(req.slug, target)"), 'deep link ?demo= nadal przez loader');
  const src = readAppSrc();
  assert.ok(src.split('\n').length < 5400, 'readAppSrc < 5400 (jest ' + src.split('\n').length + ')');
  // hook po applySampleCamera w obu loaderach (żeby kamera/światła były już ustawione)
  const iPreset = APP_DEMOS.indexOf('const loadRoomPreset = (p, opts) => {');
  const iHook = APP_DEMOS.indexOf("applyDemoLightmaps(p.name)", iPreset);
  assert.ok(iHook > iPreset && APP_DEMOS.slice(iPreset, iHook).includes('ctx.applySampleCamera(ctx.scene, p.name)'), 'hook po applySampleCamera w loadRoomPreset');
  const iMieszk = APP_DEMOS.indexOf('const loadMieszkanieSample = () => {');
  const iHook2 = APP_DEMOS.indexOf("applyDemoLightmaps('mieszkanie')", iMieszk);
  assert.ok(iHook2 > iMieszk && APP_DEMOS.slice(iMieszk, iHook2).includes('ctx.applySampleCamera(ctx.scene, ctx.store.state.name)'), 'hook po applySampleCamera w loadMieszkanieSample');
  assert.ok(LOADER.includes('resetDemoLightmaps') && LOADER.includes('if (!activeSlug) return false;'), 'reset czyści tylko aktywne lightmapy demo');
});

test('S663: nocny atlas ścian kuchni — manifest.lightmapNight.walls + index.json + plik JPEG', () => {
  const m = parseShareManifest(read('public/share/kuchnia/manifest.json'));
  assert.ok(m.lightmapNight && m.lightmapNight.walls, 'manifest kuchni: lightmapNight.walls');
  assert.equal(m.lightmapNight.walls.file, 'lightmap-walls-night.jpg');
  assert.equal(m.lightmapNight.walls.width, 1280); assert.equal(m.lightmapNight.walls.height, 800);
  assert.equal(m.lightmapNight.walls.tileWidth, 640); assert.equal(m.lightmapNight.walls.tileHeight, 400);
  assert.equal(m.lightmapNight.walls.span, 4000);
  const wj = new URL('../../public/share/kuchnia/' + m.lightmapNight.walls.file, import.meta.url);
  assert.ok(fs.existsSync(wj), 'public/share/kuchnia/lightmap-walls-night.jpg istnieje');
  const sz = fs.statSync(wj).size;
  assert.ok(sz > 8000 && sz < 1500000, 'rozsądny rozmiar nocnego atlasu (' + Math.round(sz / 1024) + ' kB)');
  const head = fs.readFileSync(wj).subarray(0, 2);
  assert.equal(head[0], 0xFF); assert.equal(head[1], 0xD8, 'to JPEG');
  // index.json — kuchnia ma walls dzień i noc
  const idx = parseLightmapIndex(INDEX_RAW);
  const e = lightmapEntryFor(idx, 'kuchnia');
  assert.ok(e.day.walls && e.day.walls.file === 'share/kuchnia/lightmap-walls.jpg', 'index: kuchnia day.walls');
  assert.ok(e.night.walls && e.night.walls.file === 'share/kuchnia/lightmap-walls-night.jpg', 'index: kuchnia night.walls');
  assert.equal(lightmapMetaFor(e, 'night').walls.file, 'share/kuchnia/lightmap-walls-night.jpg');
  assert.ok(exists('public/share/kuchnia/lightmap-walls.jpg'), 'dzienny atlas ścian nadal jest');
  // share-view i loader podłączają ściany
  assert.ok(SHARE_VIEW.includes('scene.setShareWallLightmapNight(tex, manifest.lightmapNight)'), 'share-view: nocne ściany');
  assert.ok(LOADER.includes('scene.setShareWallLightmap(wd, dayMeta)') && LOADER.includes('scene.setShareWallLightmapNight(wn, nightMeta)'), 'loader: ściany dzień/noc z indexu');
});

test('S663: grunt pod atlas mebli — manifest.lightmap.furniture, UV1 box-projection, lightMap channel=1', () => {
  const fmeta = { file: 'lightmap-furniture.jpg', width: 1024, height: 1024, intensity: 1.1 };
  const parsed = parseShareLightmap({ ...LM, furniture: fmeta });
  assert.deepEqual(parsed.furniture, fmeta, 'manifest: furniture sparsowane');
  assert.ok(!('furniture' in parseShareLightmap(LM)), 'bez furniture klucz nieobecny (zgodność)');
  assert.equal(parseShareLightmap({ ...LM, furniture: { file: '../x.jpg' } }).furniture, undefined, 'zły plik ignorowany');
  assert.equal(parseShareLightmap({ ...LM, furniture: { file: 'f.jpg', width: 10, height: 10 } }).furniture, undefined, 'za mały obraz ignorowany');
  assert.equal(parseShareLightmap({ ...LM, furniture: { file: 'f.jpg', intensity: 9 } }).intensity, 1, 'intensywność bazowa bez zmian');
  const m = parseShareManifest({ ...GOOD, lightmap: { ...LM, furniture: fmeta } });
  assert.deepEqual(m.lightmap.furniture, fmeta);
  assert.equal(lm.LIGHTMAP_FURNITURE, 'furniture');
  // UV1 mebla: box-projection deterministyczne, w [0,1]
  const pos = new Float32Array([0, 0, 0, 600, 0, 0, 600, 0, 500]);
  const nor = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]);
  const a = lm.furnitureUv1ForGeometry(pos, nor, 3);
  const b = lm.boxUv1FromArrays(pos, nor, 3);
  assert.deepEqual(Array.from(a), Array.from(b), 'ta sama funkcja co eksport GLB (TEXCOORD_1)');
  for (let i = 0; i < a.length; i++) assert.ok(a[i] >= 0 && a[i] <= 1 && Number.isFinite(a[i]));
  // integracja w scene.js / share-view
  assert.ok(SCENE.includes('furnitureUv1ForGeometry, pickActiveLightmap'), 'scene importuje helper UV1 mebli');
  assert.ok(SCENE.includes('export function setShareFurnitureLightmap(tex, meta)'), 'eksport setShareFurnitureLightmap');
  assert.ok(SCENE.includes('export function resetShareFurnitureLightmap()'), 'eksport resetShareFurnitureLightmap');
  assert.ok(SCENE.includes('function applyShareFurnitureLightmap()'), 'nakładanie lightMap na elementy');
  assert.ok(SCENE.includes("geo.setAttribute('uv1', new THREE.BufferAttribute(furnitureUv1ForGeometry(pos.array, nrm ? nrm.array : null, pos.count), 2))"), 'UV1 z box-projection na geometrii mebla');
  assert.ok(SCENE.includes("if (mat && applySurfaceLightmap(mat, shareFurnitureLightmapTexture, shareFurnitureLightmapMeta)) any = true;"), 'lightMap channel=1 na materiałach mebli');
  assert.ok(SCENE.includes('try { applyShareFurnitureLightmap(); } catch (e) {} } // S663: atlas mebli po buildScene'), 'buildScene nakłada atlas mebli');
  assert.ok(SCENE.includes('try { resetShareFurnitureLightmap(); } catch (e) {}'), 'reset prezentacji czyści atlas mebli');
  assert.ok(SHARE_VIEW.includes('scene.setShareFurnitureLightmap(tex, manifest.lightmap)'), 'share-view: opcjonalny atlas mebli z manifestu');
  assert.ok(SCENE.split('\n').length <= 5085, 'scene.js <= 5085 linii (jest ' + SCENE.split('\n').length + ')');
});
