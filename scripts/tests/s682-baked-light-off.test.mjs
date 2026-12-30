// S682: baked light (lightmapy) WYŁĄCZONY domyślnie (decyzja użytkownika 29.12 19:59);
// do porównań włącza się go ?lightmap=1 albo window.__bakedLight = true; ?share/?demo bez flagi = zwykłe światła.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { BAKED_LIGHT_DEFAULT, bakedLightEnabled } from '../../public/js/lightmap.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S682: domyślnie baked light wyłączony (bez location/window) i z flagą ?lightmap=1', () => {
  assert.equal(BAKED_LIGHT_DEFAULT, false, 'domyślnie off');
  assert.equal(BAKED_LIGHT_DEFAULT, false, 'S682: baked light domyślnie wyłączony');
  assert.equal(bakedLightEnabled(), false, 'bez kontekstu DOM = off');
  const loc = { search: '?demo=kuchnia&lightmap=1' };
  globalThis.location = loc;
  try { assert.equal(bakedLightEnabled(), true, '?lightmap=1 włącza'); loc.search = '?demo=kuchnia';
    assert.equal(bakedLightEnabled(), false, 'bez ?lightmap=1 wyłączone'); } finally { delete globalThis.location; }
  globalThis.window = { __bakedLight: true };
  try { assert.equal(bakedLightEnabled(), true, 'window.__bakedLight włącza'); } finally { delete globalThis.window; }
});

test('S682: loader i share-view sprawdzają bakedLightEnabled przed podłączeniem lightmap, badge znika', () => {
  const loader = read('public/js/lightmaps-loader.js');
  assert.ok(loader.includes("import { bakedLightEnabled } from './lightmap.js'"), 'loader import');
  assert.ok(loader.includes('if (!bakedLightEnabled()) { // S682+S681: domyślnie off'), 'loader guard (S682 + S681)');
  assert.ok(loader.includes("registerBakedLightSource({ key: bakedLightKey('demo', key), apply: () => applyDemoLightmaps(slug, target), badge: 'demo' })"), 'loader rejestruje źródło także gdy off (przełącznik dostępny)');
  const share = read('public/js/share-view.js');
  assert.ok(share.includes("import { bakedLightEnabled } from './lightmap.js'"), 'share import');
  assert.ok(share.includes("if (bakedLightEnabled() && manifest.lightmap && typeof manifest.lightmap.file === 'string')"), 'share floor guard');
  assert.ok(share.includes("if (bakedLightEnabled() && manifest.lightmapNight && typeof manifest.lightmapNight.file === 'string')"), 'share night guard');
  assert.ok(share.includes("const wlm = bakedLightEnabled() && manifest.lightmap && manifest.lightmap.walls;"), 'share walls guard');
  assert.ok(share.includes("const flm = bakedLightEnabled() && manifest.lightmap && manifest.lightmap.furniture;"), 'share furniture guard');
  assert.ok(share.includes("if (!bakedLightEnabled()) badge.classList.add('hidden');"), 'badge ukryty gdy off');
});
