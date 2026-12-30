// S661: lightmapy dzień/noc — manifest.lightmapNight w ?share (kuchnia) + public/lightmaps/index.json dla pokoi demo
// (mieszkanie, salon, sypialnia, łazienka, kuchnia) bez ruszania public/share (test s310 bez zmian).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as lm from '../../public/js/lightmap.js';
import { parseShareManifest, parseShareLightmap } from '../../public/js/share-manifest.js';
import { parseLightmapIndex, demoLightmapSlug, lightmapEntryFor, lightmapMetaFor, LIGHTMAPS_INDEX_URL, DEMO_LIGHTMAP_KEYS } from '../../public/js/lightmaps.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const exists = (p) => fs.existsSync(new URL(p, ROOT));
const SCENE = read('public/js/scene.js');
const SHARE_VIEW = read('public/js/share-view.js');
const LOADER = read('public/js/lightmaps-loader.js');
const APP_SHARE = read('public/js/app-share.js');
const INDEX_RAW = read('public/lightmaps/index.json');

const GOOD = { id: 'kuchnia', title: 'Kuchnia', demo: 'kuchnia', generatedAt: '2026-12-21T10:00:00.000Z', hdri: 'hdri.hdr', photos: ['photo-1.jpg'], night: false, notes: 'test' };
const LM = { file: 'lightmap.jpg', width: 1024, height: 896, bounds: { minX: -2000, maxX: 2000, minZ: -1750, maxZ: 1750 }, intensity: 1, source: 'cycles-top-ambient' };
const LMN = { file: 'lightmap-night.jpg', width: 1024, height: 896, bounds: { minX: -2000, maxX: 2000, minZ: -1750, maxZ: 1750 }, intensity: 1, source: 'cycles-top-ambient-night' };

test('S661: index.json lightmap — 5 pokoi, bounds i intensywności wg S659', () => {
  assert.equal(LIGHTMAPS_INDEX_URL, 'lightmaps/index.json');
  const idx = parseLightmapIndex(INDEX_RAW);
  assert.ok(idx, 'index.json poprawny');
  // S668: jedno pomieszczenie w pełni — aktywna tylko kuchnia; mieszkanie/salon/sypialnia/łazienka wyłączone (disabledRooms)
  assert.deepEqual(Object.keys(idx.rooms), ['kuchnia'], 'aktywny tylko wpis kuchnia');
  const rawIdx = JSON.parse(INDEX_RAW);
  assert.deepEqual((rawIdx.disabledRooms || []).slice().sort(), ['lazienka', 'mieszkanie', 'salon', 'sypialnia'], 'wyłączone pokoje oznaczone');
  const expected = {
    kuchnia: { b: [-2000, 2000, -1750, 1750], day: 1, night: 1 }
  };
  for (const [slug, e] of Object.entries(expected)) {
    const r = idx.rooms[slug];
    assert.deepEqual([r.bounds.minX, r.bounds.maxX, r.bounds.minZ, r.bounds.maxZ], e.b, slug + ': bounds');
    assert.equal(r.day.intensity, e.day, slug + ': intensity dzień');
    assert.equal(r.night.intensity, e.night, slug + ': intensity noc');
    assert.equal(r.day.bounds.minX, e.b[0], 'meta dnia dziedziczy bounds');
    for (const [kind, slot] of [['day', r.day], ['night', r.night]]) {
      const rel = 'public/' + slot.file;
      assert.ok(exists(rel), slug + ' ' + kind + ': plik ' + slot.file + ' w repo');
      const fd = fs.openSync(new URL(rel, ROOT), 'r'); const b = Buffer.alloc(4); fs.readSync(fd, b, 0, 4, 0); fs.closeSync(fd);
      assert.equal(b[0], 0xFF); assert.equal(b[1], 0xD8, slug + ' ' + kind + ': JPEG');
      assert.ok(slot.width >= 512 && slot.height >= 512, slug + ' ' + kind + ': wymiary');
    }
  }
  // pokoje wyłączone: brak wpisu w indexie (pliki mogą zostać w repo na przyszłość; brak katalogów public/share — s310)
  for (const slug of ['mieszkanie', 'salon', 'sypialnia', 'lazienka']) {
    assert.equal(idx.rooms[slug], undefined, slug + ': wpis wyłączony w index.json');
    assert.ok(!exists('public/share/' + slug), 'brak katalogu public/share/' + slug + ' (s310)');
  }
  assert.ok(exists('public/share/kuchnia/lightmap-night.jpg'), 'kuchnia: nocna lightmapa w share');
});

test('S661: parser index — walidacja, mapowanie sluga demo, meta dla sceny', () => {
  assert.equal(parseLightmapIndex(null), null);
  assert.equal(parseLightmapIndex('nie-json'), null);
  assert.equal(parseLightmapIndex({ rooms: {} }), null);
  assert.equal(parseLightmapIndex({ rooms: { zle: { bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 10 }, day: { file: 'x.jpg' } } } }), null, 'złe bounds odrzucone');
  assert.equal(parseLightmapIndex({ rooms: { ok: { bounds: { minX: -1, maxX: 1, minZ: -1, maxZ: 1 }, day: { file: '../x.jpg' } } } }), null, 'niebezpieczna ścieżka odrzucona');
  const ok = parseLightmapIndex({ rooms: { test: { bounds: { minX: -100, maxX: 100, minZ: -50, maxZ: 50 }, day: { file: 'lightmaps/test/day.jpg', width: 256, height: 128, intensity: 9 } } } });
  assert.ok(ok && ok.rooms.test);
  assert.equal(ok.rooms.test.day.intensity, 4, 'intensywność ograniczona do 4');
  assert.equal(ok.rooms.test.day.width, 256);
  assert.equal(ok.rooms.test.night, null, 'brak nocy = null (dzień też nocą)');
  // slug → klucz index
  assert.equal(demoLightmapSlug('mieszkanie-blok', { kind: 'mieszkanie', name: 'Mieszkanie w bloku' }), 'mieszkanie');
  assert.equal(demoLightmapSlug('mieszkanie', { kind: 'mieszkanie' }), 'mieszkanie');
  assert.equal(demoLightmapSlug('salon', { kind: 'preset', name: 'Salon' }), 'salon');
  assert.equal(demoLightmapSlug('lazienka', { kind: 'preset', name: 'Łazienka' }), 'lazienka');
  assert.equal(demoLightmapSlug('sypialnia', { kind: 'preset', name: 'Sypialnia' }), 'sypialnia');
  assert.equal(demoLightmapSlug('kuchnia-ref-01', { kind: 'kuchnia-ref-01', name: 'Biały minimalizm z wyspą' }), 'kuchnia-ref-01');
  const idx = parseLightmapIndex(INDEX_RAW);
  assert.equal(lightmapEntryFor(idx, 'kuchnia-ref-01'), null, 'ref-01 bez lightmapy w index');
  assert.ok(!lightmapEntryFor(idx, 'nieznany'));
  const e = lightmapEntryFor(idx, 'kuchnia');
  assert.equal(lightmapMetaFor(e, 'night').file, 'share/kuchnia/lightmap-night.jpg');
  assert.equal(lightmapMetaFor(e, 'night').intensity, 1);
  assert.deepEqual(lightmapMetaFor(e, 'day').bounds, e.bounds);
  assert.equal(lightmapEntryFor(idx, 'salon'), null, 'S668: salon wyłączony w index.json');
  assert.equal(lightmapMetaFor(null, 'day'), null);
});

test('S661: pickActiveLightmap — noc → nocna (jeśli jest), dzień → dzienna, fallback', () => {
  const d = { file: 'd.jpg', intensity: 1 }, n = { file: 'n.jpg', intensity: 1.2 };
  assert.deepEqual(lm.pickActiveLightmap('D', d, 'N', n, false), { tex: 'D', meta: d, night: false });
  assert.deepEqual(lm.pickActiveLightmap('D', d, 'N', n, true), { tex: 'N', meta: n, night: true }, 'noc: nocna lightmapa');
  assert.deepEqual(lm.pickActiveLightmap('D', d, null, null, true), { tex: 'D', meta: d, night: false }, 'brak nocnej: dzienna też nocą (stare manifesty)');
  assert.equal(lm.pickActiveLightmap(null, null, 'N', n, false), null, 'brak dziennej w dzień → null');
  assert.equal(lm.pickActiveLightmap(null, null, null, null, false), null);
});

test('S661: manifest.lightmapNight — parsowanie, kuchnia noc, stare manifesty bez zmian', () => {
  const m = parseShareManifest({ ...GOOD, lightmap: LM, lightmapNight: LMN });
  assert.deepEqual(m.lightmapNight, LMN);
  assert.deepEqual(parseShareLightmap(LMN), LMN);
  const old = parseShareManifest(GOOD);
  assert.ok(!('lightmapNight' in old), 'brak lightmapNight gdy nie podano (zgodność starych manifestów)');
  assert.equal(parseShareManifest({ ...GOOD, lightmapNight: { file: '../z.jpg' } }).lightmapNight, undefined, 'błędny wpis ignorowany');
  const kuchnia = parseShareManifest(read('public/share/kuchnia/manifest.json'));
  assert.ok(kuchnia.lightmapNight && kuchnia.lightmapNight.file === 'lightmap-night.jpg', 'kuchnia: manifest.lightmapNight');
  assert.equal(kuchnia.lightmapNight.intensity, 1.0);
  assert.deepEqual(kuchnia.lightmapNight.bounds, kuchnia.lightmap.bounds, 'te same bounds co dzień');
});

test('S661: three.js / share-view / loader — nocna lightmapa, przełączanie dzień-noc, demo ?demo=', () => {
  assert.ok(SCENE.includes('pickActiveLightmap, LIGHTMAP_LIGHT_POLICY } from'), 'scene importuje pickActiveLightmap');
  assert.ok(SCENE.includes('export function setShareLightmapNight(tex, meta)'), 'eksport setShareLightmapNight');
  assert.ok(SCENE.includes('export function setShareWallLightmapNight(tex, meta)'), 'eksport setShareWallLightmapNight');
  assert.ok(SCENE.includes('export function refreshShareLightmapForTime()'), 'przełączanie dzień/noc');
  assert.ok(SCENE.includes("const key = isNightNow() ? 'night' : 'day'"), 'klucz dzień/noc wg isNightNow');
  assert.ok(SCENE.includes('try { refreshShareLightmapForTime(); } catch (e) {} // S661: lightmapa dzień/noc'), 'updateSunSteps przełącza lightmapę');
  assert.ok(SCENE.includes('function activeFloorLm() { return pickActiveLightmap('), 'aktywna podłoga dzień/noc');
  assert.ok(SCENE.includes('function activeWallLm() {'), 'aktywne ściany dzień/noc');
  assert.ok(SCENE.includes('for (const t of [shareLightmapTexture, shareLightmapNightTexture])'), 'reset zwalnia obie tekstury');
  assert.ok(SHARE_VIEW.includes('scene.setShareLightmapNight(tex, manifest.lightmapNight)'), 'share-view podłącza nocną lightmapę');
  assert.ok(SHARE_VIEW.includes('scene.setShareWallLightmapNight(tex, manifest.lightmapNight)'), 'share-view: nocne ściany jeśli są');
  assert.ok(LOADER.includes('fetch(LIGHTMAPS_INDEX_URL'), 'loader czyta index.json');
  assert.ok(LOADER.includes('scene.setShareLightmap(dayTex, dayMeta)') && LOADER.includes('scene.setShareLightmapNight(nightTex, nightMeta)'), 'loader ustawia dzień+ noc');
  assert.ok(LOADER.includes('zwykłe oświetlenie'), 'fallback bez pliku/idx');
  assert.ok(LOADER.includes('export function resetDemoLightmaps()'), 'reset przy zmianie pokoju');
  assert.ok(APP_SHARE.includes("import('./lightmaps-loader.js')") && APP_SHARE.includes('applyDemoLightmaps(req.slug, target)'), 'app-share: ?demo podłącza lightmapy');
  assert.ok(SCENE.split('\n').length <= 5085, 'scene.js <= 5085 linii (jest ' + SCENE.split('\n').length + ')');
});
