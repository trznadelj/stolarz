// S503: stabilnosc kuchni referencyjnych — lzejsze PBR (512 px) w czasie ladowania demo, powrot do 1024;
// ref-05 buduje sie bez wyjatkow/NaN; ref-03/04/05 korzystaja z ograniczonego rozmiaru mikrostrktur.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as materials from '../../public/js/materials.js';
import { REF_MATERIALS, ensureRefMaterials, buildRefKitchen, REF_KITCHENS } from '../../public/js/demo-kuchnie-ref.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const MAT_SRC = read('public/js/materials.js');
const REF_SRC = read('public/js/demo-kuchnie-ref.js');

test('S503: setMicroSize — 512 px w czasie ladowania ref, potem powrot do 1024 px; test map', () => {
  resetStore(store); i18n.setLang('pl'); ensureRefMaterials();
  assert.equal(materials.getMicroSize(), 0, 'domyslnie pelne 1024 px');
  assert.equal(materials.setMicroSize(512), 512, 'override 512');
  const m512 = materials.materialFor({ materialId: 'm-ref-03-top', width: 1200, height: 600 });
  assert.ok(m512.aoMap && m512.aoMap.isDataTexture, 'ref-03 kompozyt: nadal mikrostrktura PBR');
  assert.equal(m512.normalMap.image.width, 512, 'w lazzie ref: normal 512 px (4x mniej pamieci)');
  assert.equal(m512.roughnessMap.image.width, 512, 'w lazzie ref: ORM 512 px');
  assert.equal(m512.map.image.width, 512, 'w lazzie ref: albedo 512 px');
  assert.equal(materials.setMicroSize(0), 0, 'powrot do 1024');
  const m1024 = materials.materialFor({ materialId: 'm-ref-04-top', width: 1200, height: 600 });
  assert.ok(m1024.aoMap, 'ref-04 lastryko: mikrostrktura PBR');
  assert.equal(m1024.normalMap.image.width, 1024, 'po starcie: normal 1024 px');
  assert.equal(m1024.map.image.width, 1024, 'po starcie: albedo 1024 px');
  assert.ok(MAT_SRC.includes('export function setMicroSize(n)') && MAT_SRC.includes("microLayersFor(md, microSizeOverride ? { size: microSizeOverride } : undefined)"), 'materials.js: override rozmiaru');
  assert.ok(MAT_SRC.includes('microSizeOverride].join'), 'materials.js: override w kluczu cache');
});

test('S503: loadRefKitchen ogranicza PBR do 512 px przed buildem i przywraca poprzedni rozmiar', () => {
  const iLoad = REF_SRC.indexOf('export function loadRefKitchen');
  const body = REF_SRC.slice(iLoad, iLoad + 5200);
  assert.ok(body.includes('setMicroSize(512)'), 'loadRefKitchen: 512 px przed buildRefKitchen');
  assert.ok(body.indexOf('setMicroSize(512)') < body.indexOf('buildRefKitchen(kind)'), 'override ustawiony przed budowa');
  assert.ok(body.includes('setMicroSize(prevMicro || 0)'), 'przywrocenie poprzedniego rozmiaru po budowie');
  assert.ok(body.indexOf('setMicroSize(prevMicro || 0)') > body.indexOf('scene.buildScene'), 'przywrocone po buildScene');
  assert.ok(REF_SRC.includes("import { getMicroSize, setMicroSize } from './materials.js'"), 'import z materials.js');
});

test('S503: kuchnie ref-03/04/05 buduja sie bez wyjatkow i NaN (ref-05 crash headless — brak zlych transformacji)', () => {
  for (const kind of ['kuchnia-ref-03', 'kuchnia-ref-04', 'kuchnia-ref-05']) {
    resetStore(store); i18n.setLang('pl');
    store.setRoom({ width: 4000, height: 2600, depth: 3500 });
    let runs = null;
    assert.doesNotThrow(() => { runs = buildRefKitchen(kind); }, kind + ': buildRefKitchen bez wyjatku');
    const els = store.state.elements || [];
    assert.ok(els.length > 20, kind + ': elementy zbudowane (' + els.length + ')');
    let bad = 0;
    els.forEach((e) => {
      if (!e) return;
      ['width', 'height', 'depth', 'thickness'].forEach((k) => { if (e[k] != null && !Number.isFinite(Number(e[k]))) bad++; });
      const t = e.transform || {};
      ['x', 'y', 'z', 'rx', 'ry', 'rz'].forEach((k) => { if (t[k] != null && !Number.isFinite(Number(t[k]))) bad++; });
    });
    assert.equal(bad, 0, kind + ': zero NaN/Infinity w wymiarach i transformacjach');
    assert.ok(REF_KITCHENS.some((d) => d.kind === kind), kind + ': definicja w REF_KITCHENS');
  }
  // ref-05 ma kilka materialow z recepta PBR (dab + akcesoria) — diagnostyka liczby recept
  const ref05 = REF_KITCHENS.find((d) => d.kind === 'kuchnia-ref-05');
  assert.ok(ref05 && ref05.topMat === 'm-ref-05-top', 'ref-05: blat dab olejowany');
  assert.ok(REF_MATERIALS.some((m) => m.id === 'm-ref-05-top'), 'ref-05: material w REF_MATERIALS');
});
