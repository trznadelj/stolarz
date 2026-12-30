// S730: lokalne tekstury PBR CC0 (Poly Haven / ambientCG) — zestawy w public/textures/pbr, leniwe ladowanie w pbr-sets.js,
// integracja w materials.js z fallbackiem (Kronospan / proceduralny PBR) gdy brak plikow, offline lub w Node/testach.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { PBR_LOCAL_SETS, PBR_DEFAULT_MATERIALS, pbrMode, pbrDefaultOn, pbrSetUrl, pbrSetConfig, pbrSetState, getLoadedPbrSet, requestPbrSet, isPbrLocalDisabled } from '../../public/js/pbr-sets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const P = (p) => path.join(ROOT, p);
const PBR_DIR = 'public/textures/pbr';

test('S730: zestawy PBR — pliki WebP istnienie, naglowek RIFF/WEBP, rozmiary, suma', () => {
  const sets = [...new Set(Object.values(PBR_LOCAL_SETS).map((c) => c.set))].sort();
  assert.deepEqual(sets, ['black-walnut', 'brass', 'oak-veneer-01', 'oak-veneer-02', 'terrazzo', 'travertine']);
  let total = 0, count = 0;
  for (const set of sets) {
    for (const kind of ['albedo', 'normal', 'roughness']) {
      const f = path.join(ROOT, PBR_DIR, set, kind + '.webp');
      assert.ok(fs.existsSync(f), 'brak ' + set + '/' + kind + '.webp');
      const buf = fs.readFileSync(f);
      assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', set + '/' + kind + ': RIFF');
      assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', set + '/' + kind + ': WEBP');
      assert.ok(buf.length > 500 && buf.length < 500 * 1024, set + '/' + kind + ' rozsadny rozmiar (' + buf.length + 'B)');
      total += buf.length; count++;
    }
  }
  assert.ok(fs.existsSync(path.join(ROOT, PBR_DIR, 'brass', 'metalness.webp')), 'brass: metalness.webp');
  total += fs.statSync(path.join(ROOT, PBR_DIR, 'brass', 'metalness.webp')).size; count++;
  assert.equal(count, 19, '19 plikow webp (6 zestawow x 3 mapy + metalness)');
  assert.ok(total < 3 * 1024 * 1024, 'suma < 3 MB (jest ' + Math.round(total / 1024) + ' KB)');
  const src = read(PBR_DIR + '/SOURCES.md');
  assert.match(src, /CC0/); assert.match(src, /Poly Haven/); assert.match(src, /ambientCG/);
});

test('S730/S732: mapowanie i tryby — domyslnie PBR tylko trawertyn; ?pbrtex=1 wszystkie; ?pbrtex=0 off', () => {
  // S732: domyslnie tylko trawertyn (ocena Krytyka S731: reszta lepiej na starym pipeline)
  assert.deepEqual([...PBR_DEFAULT_MATERIALS], ['m-travertine18', 'm-travertine-honed18', 'm-travertine-slab10']);
  assert.equal(pbrMode(), 'default');
  assert.equal(pbrDefaultOn('m-travertine18'), true);
  assert.equal(pbrDefaultOn('m-sonoma18'), false);
  assert.equal(pbrSetConfig('m-travertine18').set, 'travertine');
  assert.equal(pbrSetConfig('m-travertine-honed18').set, 'travertine');
  assert.equal(pbrSetConfig('m-travertine-slab10').set, 'travertine');
  for (const id of ['m-sonoma18', 'm-oak-natural18', 'm-walnut18', 'm-wenge18', 'm-terrazzo18', 'm-terrazzo-light18', 'm-brass18']) {
    assert.equal(pbrSetConfig(id), null, 'S732 domyslnie bez PBR: ' + id);
    assert.equal(pbrSetState(id), 'disabled', 'S732 stan disabled: ' + id);
  }
  // ?pbrtex=1 (localStorage) -> PBR dla WSZYSTKICH skonfigurowanych materialow
  try {
    localStorage.setItem('stolarz_pbrtex', '1');
    assert.equal(pbrMode(), 'all');
    for (const id of ['m-sonoma18', 'm-oak-natural18', 'm-walnut18', 'm-wenge18', 'm-travertine18', 'm-terrazzo18', 'm-terrazzo-light18', 'm-brass18']) {
      const cfg = pbrSetConfig(id);
      assert.ok(cfg && cfg.set, 'konfiguracja dla ' + id + ' w trybie all');
      assert.ok(cfg.repeatMm >= 300 && cfg.repeatMm <= 1500, id + ': repeatMm ' + cfg.repeatMm);
      assert.ok(cfg.normalScale > 0 && cfg.normalScale <= 2, id + ': normalScale');
    }
    assert.equal(pbrSetConfig('m-brass18').metalnessMap, true);
    assert.equal(pbrSetConfig('m-terrazzo18').tint, 'md');
    assert.ok(pbrSetConfig('m-wenge18').tintMix > 0 && pbrSetConfig('m-wenge18').tintMix < 1);
    assert.equal(pbrSetConfig('m-nie-ma'), null);
    // ?pbrtex=0 -> off (nawet trawertyn wraca do starego pipeline)
    localStorage.setItem('stolarz_pbrtex', '0');
    assert.equal(pbrMode(), 'off');
    assert.equal(isPbrLocalDisabled(), true);
    assert.equal(pbrSetConfig('m-travertine18'), null);
    assert.equal(pbrSetConfig('m-sonoma18'), null);
  } finally { try { localStorage.removeItem('stolarz_pbrtex'); } catch (e) {} }
  // URL ?pbrtex=1 -> all (location w przegladarce / shimie testowym)
  const prevLoc = globalThis.location;
  try {
    globalThis.location = { search: '?pbrtex=1' };
    assert.equal(pbrMode(), 'all');
    assert.ok(pbrSetConfig('m-sonoma18') && pbrSetConfig('m-sonoma18').set === 'oak-veneer-01');
    globalThis.location = { search: '?pbrtex=0' };
    assert.equal(pbrMode(), 'off');
    assert.equal(pbrSetConfig('m-travertine18'), null);
  } finally { if (prevLoc === undefined) { try { delete globalThis.location; } catch (e) {} } else globalThis.location = prevLoc; }
  assert.equal(pbrMode(), 'default');
  assert.equal(pbrSetConfig('m-sonoma18'), null);
  assert.equal(pbrSetConfig('m-nie-ma'), null);
  const s = read('public/js/pbr-sets.js');
  assert.ok(s.includes("PBR_LOCAL_BASE = 'textures/pbr/'"));
  assert.ok(s.includes('tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace'), 'albedo sRGB, dane linear');
  assert.ok(s.includes('tex.wrapS = tex.wrapT = THREE.RepeatWrapping'), 'wrap Repeat');
  assert.ok(s.includes('anisotropy = 8'));
  assert.ok(s.includes('pbrtex|pbrlocal'), 'mozna wylaczyc ?pbrtex=0');
  assert.ok(s.includes('stolarz_pbrtex'), 'mozna wylaczyc localStorage');
  assert.equal(pbrSetUrl('oak-veneer-01', 'albedo'), 'textures/pbr/oak-veneer-01/albedo.webp');
});

test('S730: leniwe ladowanie — w Node/testach nie laduje tekstur, nie ma top-level loadera, fallback bez bledu', () => {
  const s = read('public/js/pbr-sets.js');
  // brak ładowania przy imporcie: jedyne new THREE.TextureLoader jest w requestPbrSet
  assert.equal((s.match(/new THREE\.TextureLoader\(\)/g) || []).length, 1);
  const iReq = s.indexOf('export function requestPbrSet');
  assert.ok(s.indexOf('new THREE.TextureLoader()') > iReq, 'TextureLoader tylko w requestPbrSet');
  assert.ok(s.includes('process.versions.node') && s.includes('window.Image'), 'bramka: brak pobierania w Node/testach');
  assert.ok(s.includes('failedSets.add(cfg.set)'), 'blad pobrania -> failed -> fallback');
  // w Node: domyslnie sonoma = 'disabled' (S732), trawertyn = 'idle'; request nic nie pobiera, brak zaladowanych tekstur
  assert.equal(pbrSetState('m-sonoma18'), 'disabled');
  assert.equal(pbrSetState('m-travertine18'), 'idle');
  assert.equal(getLoadedPbrSet('m-sonoma18'), null);
  assert.equal(requestPbrSet('m-sonoma18'), null);
  assert.equal(requestPbrSet('m-travertine18'), null, 'Node: bez pobierania tekstur');
  assert.equal(getLoadedPbrSet('m-travertine18'), null);
  try {
    localStorage.setItem('stolarz_pbrtex', '1');
    assert.equal(pbrSetState('m-sonoma18'), 'idle');
    assert.equal(requestPbrSet('m-sonoma18'), null);
  } finally { try { localStorage.removeItem('stolarz_pbrtex'); } catch (e) {} }
});

test('S730: materials.js — lokalne PBR pierwszenstwo (map/normalMap/roughnessMap), fallback Kronospan/procedura zostaje', () => {
  const M = read('public/js/materials.js');
  assert.ok(M.includes("from './pbr-sets.js'"), 'import pbr-sets');
  assert.ok(M.includes('pbrSetConfig(md.id)') && M.includes('requestPbrSet(md.id)') && M.includes('getLoadedPbrSet(md.id)'), 'uzycie pbr-sets');
  assert.ok(M.includes('setPbrOnLoaded('), 'odswiezenie sceny po zaladowaniu zestawu');
  assert.ok(M.includes("const local = (localCfg && localState === 'loaded') ? getLoadedPbrSet(md.id) : null;"));
  assert.ok(M.includes('orientedTexture(local.map, rad, rx, ry)'), 'drewno: albedo PBR');
  assert.ok(M.includes('orientedTexture(local.normalMap, rad, rx, ry)'), 'drewno: normal PBR');
  assert.ok(M.includes('orientedTexture(local.roughnessMap, rad, rx, ry)'), 'drewno: roughness PBR');
  assert.ok(M.includes('const map = orientedTexture(local ? local.map'), 'kamien/laminat: albedo PBR');
  assert.ok(M.includes('local.metalnessMap'), 'brass: metalnessMap PBR');
  assert.ok(M.includes('allowKrono'), 'Kronospan pomijany gdy lokalne PBR; fallback przy failed/disabled/unavailable');
  assert.ok(M.includes('const micro = (local || localPending || ktex) ? null : microTextures(md);') || M.includes('const micro = ktex ? null : microTextures(md);'), 'stary fallback mikrostruktury zostaje');
  assert.ok(M.includes('if (md.brass && !local) { mat.map = null;'), 'brass: stary fallback zostaje (gdy brak lokalnego PBR)');
  assert.ok(M.includes('if (md.brass && local) {'), 'brass: wariant z lokalnym PBR (metalness 1.0)');
});
