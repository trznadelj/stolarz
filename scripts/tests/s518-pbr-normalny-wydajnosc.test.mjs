// S518: regresja wydajnosci trybu normalnego w kuchniach — PBR 512 px domyslnie w przegladarce (1024 na ?pbr=1024),
// cache mikrostruktur per dekor (przelaczanie trybow nie regeneruje tekstur), brak regeneracji przy kazdym buildScene.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as materials from '../../public/js/materials.js';
import { ensureRefMaterials } from '../../public/js/demo-kuchnie-ref.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const MAT_SRC = read('public/js/materials.js');

test('S518: domyslny rozmiar PBR w przegladarce — 512 px normalnie, 1024 tylko na ?pbr=1024', () => {
  assert.equal(materials.defaultBrowserMicroSize(''), 512, 'brak parametru → 512');
  assert.equal(materials.defaultBrowserMicroSize('?demo=kuchnia-wow'), 512, 'demo → 512');
  assert.equal(materials.defaultBrowserMicroSize('?pbr=1024'), 0, 'jawny ?pbr=1024 → pelne 1024');
  assert.equal(materials.defaultBrowserMicroSize('?demo=wow&pbr=1024&x=1'), 0, 'parametr gdziekolwiek');
  assert.ok(MAT_SRC.includes('const MICRO_BROWSER = (typeof location !== \'undefined\' && location && typeof location.search === \'string\');'), 'detekcja przegladarki');
  assert.ok(MAT_SRC.includes('let microSizeOverride = MICRO_BROWSER ? defaultBrowserMicroSize(location.search) : 0;'), 'browser default 512 / Node default 1024');
  assert.ok(MAT_SRC.includes('microSizeOverride].join'), 'rozmiar w kluczu cache');
});

test('S518: brak regeneracji mikrostruktur przy przebudowie sceny / przelaczeniu trybow (cache per dekor)', () => {
  resetStore(store); i18n.setLang('pl'); ensureRefMaterials();
  materials.setMicroSize(512);
  const a = materials.materialFor({ materialId: 'm-ref-04-top', width: 1200, height: 600 }); // lastryko
  assert.ok(a.aoMap && a.normalMap.image.width === 512 && a.map.image.width === 512, '512 px w normalnym trybie');
  const srcBefore = { ao: a.aoMap.source.uuid, map: a.map.source.uuid, norm: a.normalMap.source.uuid };
  // symulacja przelaczenia trybu (kolejne buildScene/materialFor tego samego materialu)
  const b = materials.materialFor({ materialId: 'm-ref-04-top', width: 1200, height: 600 });
  const c = materials.materialFor({ materialId: 'm-ref-04-top', width: 800, height: 400 });
  assert.equal(b.aoMap.source.uuid, srcBefore.ao, 'cache: to samo zrodlo ORM po przebudowie');
  assert.equal(b.map.source.uuid, srcBefore.map, 'cache: to samo zrodlo albedo');
  assert.equal(b.normalMap.source.uuid, srcBefore.norm, 'cache: to samo zrodlo normal');
  assert.equal(c.aoMap.source.uuid, srcBefore.ao, 'cache dziala tez dla innych wymiarow elementu');
  // pelne 1024 na zyczenie: setMicroSize(0) → nowy material spoza cache generuje 1024
  materials.setMicroSize(0);
  const hi = materials.materialFor({ materialId: 'm-ref-03-top', width: 1200, height: 600 });
  assert.ok(hi.aoMap && hi.normalMap.image.width === 1024, 'na zyczenie 1024 px');
  materials.setMicroSize(512);
});

test('S518: przeleczanie demo → normalny nie zmienia rozmiaru (S503/S505 nie nadpisuja defaultu w dol)', () => {
  const ref = read('public/js/demo-kuchnie-ref.js');
  const demos = read('public/js/app-demos.js');
  // S503/S505 przywracaja poprzedni rozmiar (prev), wiec w przegladarce zostaje 512 — brak regeneracji na 1024
  assert.ok(ref.includes('setMicroSize(prevMicro || 0)'), 'ref przywraca poprzedni rozmiar');
  assert.ok(demos.includes('materials.setMicroSize(prev || 0)'), 'demo loadery przywracaja poprzedni rozmiar');
  // brak resetu do 0 na stale w normalnym trybie (poza jawnym setMicroSize(0)/?pbr=1024)
  assert.ok(!demos.includes('materials.setMicroSize(0)'), 'brak twardego resetu do 1024 w app-demos');
});
