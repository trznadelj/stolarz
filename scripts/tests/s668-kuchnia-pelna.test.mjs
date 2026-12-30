// S668: baked ambient light — jedno pomieszczenie w pełni (KUCHNIA): podłoga + ściany dzień/noc + meble (lightmap-furniture),
// mieszkanie/salon/sypialnia/łazienka wyłączone w public/lightmaps/index.json; ?share=kuchnia i ?demo=kuchnia podłączają meble.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { parseShareManifest, parseShareLightmap } from '../../public/js/share-manifest.js';
import { parseLightmapIndex, lightmapEntryFor, lightmapMetaFor } from '../../public/js/lightmaps.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const exists = (p) => fs.existsSync(new URL(p, ROOT));
const SCENE = read('public/js/scene.js');
const SHARE_VIEW = read('public/js/share-view.js');
const LOADER = read('public/js/lightmaps-loader.js');

function jpegDims(p) {
  const b = fs.readFileSync(p);
  assert.equal(b[0], 0xFF); assert.equal(b[1], 0xD8, p + ': JPEG');
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xFF) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xC0 && m <= 0xC3) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

test('S668: index.json — aktywne tylko kuchnia (4 pokoje wyłączone), kuchnia ma podłogę+ściany+meble dzień/noc', () => {
  const raw = JSON.parse(read('public/lightmaps/index.json'));
  assert.deepEqual(Object.keys(raw.rooms), ['kuchnia'], 'jedyny aktywny wpis: kuchnia');
  assert.deepEqual((raw.disabledRooms || []).slice().sort(), ['lazienka', 'mieszkanie', 'salon', 'sypialnia'], 'wyłączone pokoje');
  const idx = parseLightmapIndex(raw);
  assert.ok(idx && Object.keys(idx.rooms).join(',') === 'kuchnia');
  for (const slug of ['mieszkanie', 'salon', 'sypialnia', 'lazienka']) assert.equal(lightmapEntryFor(idx, slug), null, slug + ': brak aktywnej lightmapy');
  const e = lightmapEntryFor(idx, 'kuchnia');
  for (const kind of ['day', 'night']) {
    const meta = lightmapMetaFor(e, kind);
    assert.ok(meta.file && meta.walls && meta.furniture, kind + ': podłoga + ściany + meble');
    assert.ok(meta.walls.file.includes('lightmap-walls'), kind + ': atlas ścian');
    assert.ok(meta.furniture.file.includes('lightmap-furniture'), kind + ': atlas mebli');
    for (const slot of [meta, meta.walls, meta.furniture]) {
      const rel = 'public/' + slot.file;
      assert.ok(exists(rel), kind + ': plik ' + slot.file);
      const d = jpegDims(new URL(rel, ROOT));
      assert.ok(d && d.width === slot.width && d.height === slot.height, kind + ': wymiary ' + slot.file + ' = ' + slot.width + '×' + slot.height);
    }
  }
  // pliki wyłączonych pokoi mogą zostać (nieaktywne), ale nie w public/share
  for (const slug of ['mieszkanie', 'salon', 'sypialnia', 'lazienka']) assert.ok(!exists('public/share/' + slug), slug + ': brak public/share');
});

test('S668: manifest kuchni — lightmap.furniture + lightmapNight.furniture (meble dzień/noc)', () => {
  const m = parseShareManifest(read('public/share/kuchnia/manifest.json'));
  assert.ok(m.lightmap && m.lightmap.furniture, 'lightmap.furniture');
  assert.equal(m.lightmap.furniture.file, 'lightmap-furniture.jpg');
  assert.equal(m.lightmap.furniture.width, 64); assert.equal(m.lightmap.furniture.height, 64);
  assert.ok(m.lightmap.furniture.intensity > 0 && m.lightmap.furniture.intensity <= 4);
  assert.ok(m.lightmapNight && m.lightmapNight.furniture, 'lightmapNight.furniture');
  assert.equal(m.lightmapNight.furniture.file, 'lightmap-furniture-night.jpg');
  assert.ok(m.lightmapNight.walls && m.lightmap.walls, 'ściany dzień i noc nadal są');
  for (const f of ['lightmap-furniture.jpg', 'lightmap-furniture-night.jpg']) {
    const p = new URL('../../public/share/kuchnia/' + f, import.meta.url);
    assert.ok(fs.existsSync(p), 'public/share/kuchnia/' + f);
    const d = jpegDims(p);
    assert.equal(d.width, 64); assert.equal(d.height, 64, f + ': 64×64 probka ambientu');
    const sz = fs.statSync(p).size;
    assert.ok(sz > 300 && sz < 60000, f + ': rozmiar ' + sz + ' B');
  }
});

test('S668: ?share=kuchnia i ?demo=kuchnia — meble z lightMap (channel=1, UV1) + fallback; pełny łańcuch', () => {
  assert.ok(SCENE.includes('function applyShareFurnitureLightmap()'), 'applyShareFurnitureLightmap (prototyp S663)');
  assert.ok(SCENE.includes("geo.setAttribute('uv1', new THREE.BufferAttribute(furnitureUv1ForGeometry(pos.array, nrm ? nrm.array : null, pos.count), 2))"), 'UV1 z box-projection na geometrii mebla');
  assert.ok(SCENE.includes('if (mat && applySurfaceLightmap(mat, shareFurnitureLightmapTexture, shareFurnitureLightmapMeta)) any = true;'), 'lightMap (channel=1) na materiałach mebli');
  assert.ok(SCENE.includes('try { applyShareFurnitureLightmap(); } catch (e) {} } // S663: atlas mebli po buildScene'), 'atlas mebli nakładany po buildScene');
  assert.ok(SHARE_VIEW.includes('scene.setShareFurnitureLightmap(tex, manifest.lightmap)'), '?share: meble z manifest.lightmap.furniture');
  assert.ok(LOADER.includes('dayMeta.furniture && dayMeta.furniture.file') && LOADER.includes('scene.setShareFurnitureLightmap(ft, dayMeta.furniture)'), '?demo=kuchnia: meble z index.json');
  // parse: furniture w lightmapNight + walidacja
  const lm = { file: 'l.jpg', width: 1024, height: 896, bounds: { minX: -1, maxX: 1, minZ: -1, maxZ: 1 }, intensity: 1 };
  const parsed = parseShareLightmap({ ...lm, furniture: { file: 'f.jpg', width: 64, height: 64, intensity: 0.5 } });
  assert.equal(parsed.furniture.intensity, 0.5);
  assert.equal(parseShareLightmap({ ...lm, furniture: { file: '../f.jpg' } }).furniture, undefined, 'zła ścieżka ignorowana');
  // brak pliku = brak wywołania (fallback): loader sprawdza slot przed ładowaniem
  assert.ok(LOADER.includes("if (dayMeta.furniture && dayMeta.furniture.file) { const ft = await loadTexture(lightmapAssetUrl(dayMeta.furniture.file)); if (ft) scene.setShareFurnitureLightmap(ft, dayMeta.furniture); }"), 'brak pliku → brak setShareFurnitureLightmap (fallback)');
});
