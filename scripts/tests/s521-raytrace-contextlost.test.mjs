// S521: regresja ray tracingu w lazienkach — kontekst WebGL tracony przy ciezkich scenach (PBR 512/1024),
// a kazda porazka pokazywala mylny komunikat "wymaga WebGL 2". Test: rozroznienie przyczyn, nasluch contextlost,
// brak map mikrostruktur PBR w pathtracerze + zwalnianie cache PBR na czas ray tracingu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as materials from '../../public/js/materials.js';
import { ensureRefMaterials } from '../../public/js/demo-kuchnie-ref.js';
import * as raytrace from '../../public/js/raytrace.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const RT_SRC = read('public/js/raytrace.js');
const SCENE_SRC = read('public/js/scene.js');
const APP_SRC = read('public/js/app-runtime.js');

test('S521: supported(renderer) uzywa kontekstu renderera (bez tworzenia dodatkowego WebGL), rozroznia brak WebGL2', () => {
  assert.equal(raytrace.supported({ capabilities: { isWebGL2: true } }), true, 'renderer WebGL2 → true');
  assert.equal(raytrace.supported({ capabilities: { isWebGL2: false } }), false, 'renderer bez WebGL2 → false');
  assert.equal(typeof raytrace.supported(null), 'boolean', 'brak renderera → boolean bez wyjatku (fallback na probe canvasu)');
  assert.equal(raytrace.isContextLost(), false, 'swiezy stan: kontekst nie utracony');
  assert.ok(RT_SRC.includes("if (!supported(renderer)) return { ok: false, reason: 'no-webgl2' };"), 'start korzysta z renderera');
  assert.ok(RT_SRC.includes("if (isContextLost()) return { ok: false, reason: 'context-lost' };"), 'osobny powod context-lost');
  assert.ok(RT_SRC.includes("addEventListener('webglcontextlost'") && RT_SRC.includes("addEventListener('webglcontextrestored'"), 'nasluch utraty/odzyskania kontekstu');
  assert.ok(RT_SRC.includes("if (lost) return { ok: false, reason: 'context-lost' };"), 'wyjatek przy utraconym kontekscie → context-lost');
  assert.ok(SCENE_SRC.includes('export function raytraceSupported() { return raytrace.supported(renderer); }'), 'scene przekazuje renderer');
  assert.ok(SCENE_SRC.includes('export function isRaytraceContextLost()'), 'scene eksponuje stan kontekstu');
  assert.ok(SCENE_SRC.includes('glContextLost = true;') && SCENE_SRC.includes('glContextLost = false;'), 'flaga glContextLost w scene.js');
});

test('S521: komunikat bledu rozroznia brak WebGL2 / utrate kontekstu / blad pathtracera (PL+EN)', () => {
  i18n.setLang('pl');
  const plLost = i18n.t('raytrace.contextLost'), plFail = i18n.t('raytrace.failed'), plNo = i18n.t('raytrace.unsupported');
  i18n.setLang('en');
  const enLost = i18n.t('raytrace.contextLost'), enFail = i18n.t('raytrace.failed'), enNo = i18n.t('raytrace.unsupported');
  for (const [k, v] of [['pl.contextLost', plLost], ['pl.failed', plFail], ['pl.unsupported', plNo], ['en.contextLost', enLost], ['en.failed', enFail], ['en.unsupported', enNo]]) {
    assert.ok(typeof v === 'string' && v.length > 10 && v !== 'raytrace.' + k.split('.')[1], 'klucz i18n: ' + k);
  }
  assert.notEqual(plLost, plNo, 'utrata kontekstu != brak WebGL2 (PL)');
  assert.notEqual(enLost, enNo, 'utrata kontekstu != brak WebGL2 (EN)');
  assert.ok(plLost.toLowerCase().includes('kontekst') && plFail.toLowerCase().includes('ray tracing'), 'tresc komunikatow PL');
  assert.ok(APP_SRC.includes("if (r && r.reason === 'no-webgl2') alert(ctx.i18n.t('raytrace.unsupported'));"), 'mapowanie no-webgl2');
  assert.ok(APP_SRC.includes("else if (r && r.reason === 'context-lost') alert(ctx.i18n.t('raytrace.contextLost'));"), 'mapowanie context-lost');
  assert.ok(APP_SRC.includes("alert(ctx.i18n.t('raytrace.failed'));"), 'ogolny blad');
  // w bloku obslugi bledu startu nie ma juz bezwarunkowego alertu 'raytrace.unsupported'
  const blk = APP_SRC.slice(APP_SRC.indexOf('if (!r || !r.ok) {', APP_SRC.indexOf('startRaytrace')));
  assert.equal((blk.slice(0, 700).match(/raytrace\.unsupported/g) || []).length, 1, 'unsupported tylko dla no-webgl2');
});

test('S521: ray tracing bez map mikrostruktur PBR — strip/restore i zwalnianie cache PBR', () => {
  // strip/restore na przykladzie materialu sceny
  const scene = new THREE.Scene();
  const nor = new THREE.Texture(), orm = new THREE.Texture(), alb = new THREE.Texture();
  const mat = new THREE.MeshStandardMaterial({ map: alb, normalMap: nor, roughnessMap: orm, aoMap: orm });
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat));
  const n = raytrace.stripMicroMaps(scene);
  assert.equal(n, 1, 'jeden material do uproszczenia');
  assert.equal(mat.normalMap, null, 'normalMap usunieta z pathtracera');
  assert.equal(mat.roughnessMap, null, 'roughnessMap usunieta');
  assert.equal(mat.aoMap, null, 'aoMap usunieta');
  assert.equal(mat.map, alb, 'albedo zostaje');
  assert.equal(raytrace.restoreMicroMaps(), 1, 'przywrocenie map');
  assert.equal(mat.normalMap, nor, 'normalMap wraca');
  assert.equal(mat.aoMap, orm, 'aoMap wraca');
  assert.ok(RT_SRC.includes('ptMaterial.textures.setTextures(renderer, 1024, 1024, textures)'), 'mniejszy pakiet tekstur pathtracera (1024)');
  assert.ok(RT_SRC.includes('stripMicroMaps(scene);') && RT_SRC.includes('finally {') && RT_SRC.includes('restoreMicroMaps();'), 'generate zawsze przywraca mapy');
  // cache mikrostruktur PBR: wejscie w raytrace zdejmuje 512 → 256 i zwalnia tekstury, wyjscie wraca do 512
  resetStore(store); i18n.setLang('pl'); ensureRefMaterials();
  materials.setMicroSize(512);
  const m = materials.materialFor({ materialId: 'm-ref-04-top', width: 1200, height: 600 });
  assert.ok(m.aoMap && m.normalMap, 'material z mikrostruktura PBR');
  assert.ok(materials.microCacheSize() > 0, 'cache PBR niepusty');
  assert.equal(materials.enterRaytraceMode(), 256, 'w raytrace 256 px');
  assert.equal(materials.microCacheSize(), 0, 'cache PBR zwolniony przy wejsciu');
  assert.equal(materials.isRaytraceMicroMode(), true);
  assert.equal(materials.leaveRaytraceMode(), 512, 'po wyjsciu wraca 512 px');
  assert.equal(materials.isRaytraceMicroMode(), false);
  assert.ok(RT_SRC.includes('enterRaytraceMode();') && RT_SRC.includes('leaveRaytraceMode();'), 'raytrace.js wlacza/wylacza tryb PBR');
  assert.ok(materials.defaultBrowserMicroSize('?demo=lazienka') === 512, 'domyslny PBR w przegladarce nadal 512 (S518)');
  assert.ok(RT_SRC.includes('if (isContextLost()) { active = false; return false; }'), 'renderSample bezpieczny po utracie kontekstu');
});
