// S528: tryb TV (Samsung/Tizen) — domyslnie BEZ 3D/WebGL (TV sie zawieszal / wymagal power cycle),
// lekki ekran "Stolarz TV" z przyciskiem "Wlacz 3D", ultra-light 3D (bez PBR/HDRI, DPR 1, antialias off,
// limit tekstur, bez cieni) + watchdog rozmiaru sceny.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as tv from '../../public/js/tv-mode.js';
import * as materials from '../../public/js/materials.js';
import { ensureRefMaterials } from '../../public/js/demo-kuchnie-ref.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = read('public/app.js');
const SCENE = read('public/js/scene.js');
const TVJS = read('public/js/tv-mode.js');
const MAT = read('public/js/materials.js');
const DEMOS = read('public/js/app-demos.js');
const TIZEN_UA = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/6.0 TV Safari/537.36';
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36';

test('S528: TV domyslnie = tryb lekki (bez 3D); 3D tylko po ?tv3d=1 / swiadomym kliknieciu', () => {
  assert.equal(tv.tvLiteRequired('', { userAgent: TIZEN_UA, hoverNone: true }), true, 'Tizen bez parametrow → lekki TV (bez WebGL)');
  assert.equal(tv.tvLiteRequired('?tv=1', { userAgent: TIZEN_UA, hoverNone: true }), true, 'Tizen ?tv=1 tez lekki');
  assert.equal(tv.tvLiteRequired('?tv3d=1', { userAgent: TIZEN_UA, hoverNone: true }), false, '?tv3d=1 → 3D ultra-light');
  assert.equal(tv.tvLiteRequired('?tv3d=true&x=1', { userAgent: TIZEN_UA, hoverNone: true }), false, 'tv3d=true');
  assert.equal(tv.tv3dEnabled('?tv3d=1'), true);
  assert.equal(tv.tv3dEnabled('?tv3d=0'), false);
  assert.equal(tv.tvLiteRequired('?tv=1', { userAgent: CHROME_UA, hoverNone: false }), false, 'desktop ?tv=1 = jawny podglad/debug (bez blokady 3D)');
  assert.equal(tv.tvLiteRequired('', { userAgent: CHROME_UA, hoverNone: false }), false, 'zwykly desktop nietkniety');
  assert.equal(tv.tvLiteRequired('?tvdiag=1', { userAgent: CHROME_UA, hoverNone: false }), false, '?tvdiag=1 = diagnostyka z 3D');
  const u = tv.tvEnable3dUrl('http://127.0.0.1:8090/?tv=1');
  assert.ok(u.includes('tv3d=1'), 'URL wlaczenia 3D ma ?tv3d=1: ' + u);
});

test('S528: watchdog rozmiaru sceny na TV — limit elementow', () => {
  assert.equal(tv.TV_MAX_ELEMENTS, 150, 'limit TV_MAX_ELEMENTS');
  assert.equal(tv.tvSceneAllowed(0), true);
  assert.equal(tv.tvSceneAllowed(150), true, 'na granicy dozwolone');
  assert.equal(tv.tvSceneAllowed(151), false, 'powyzej limitu → blokada');
  assert.equal(tv.tvSceneAllowed(500), false);
  assert.equal(tv.tvSceneAllowed(NaN), false);
  assert.equal(tv.tvSceneAllowed(200, 300), true, 'wlasny limit');
  assert.ok(DEMOS.includes('ctx.tvMode.tvSceneAllowed'), 'app-demos uzywa watchdoga');
  assert.ok(DEMOS.includes('Scena zbyt duza dla TV'), 'komunikat watchdoga');
  assert.ok(DEMOS.includes('ctx.store.applyProjectData(ctx.store.emptyState())'), 'scena > limitu nie zostaje wczytana');
});

test('S528: ekran lekki "Stolarz TV" + przycisk Wlacz 3D; boot bez WebGL przed kliknieciem', () => {
  assert.ok(TVJS.includes('export function initTvLite('), 'initTvLite');
  assert.ok(TVJS.includes('export function buildTvLiteDom('), 'buildTvLiteDom');
  assert.ok(TVJS.includes('Stolarz TV'), 'naglowek ekranu lekkiego');
  assert.ok(TVJS.includes('Włącz 3D (eksperymentalne, może być wolne)'), 'przycisk wlaczenia 3D');
  assert.ok(TVJS.includes('data-tv-lite="enable3d"'), 'akcja enable3d');
  assert.ok(TVJS.includes("id = 'tv-lite'"), 'kontener #tv-lite');
  assert.ok(TVJS.includes('PROJEKTY I SZABLONY (2D)'), 'lista 2D projektow/szablonow');
  // app.js: gate PRZED scene.initThree(), bez petli reload (tylko location.replace po kliknieciu)
  const gateIdx = APP.indexOf('tvMode.tvLiteRequired(location.search');
  const initIdx = APP.indexOf('scene.initThree();', gateIdx - 2000);
  assert.ok(gateIdx > 0, 'gate tvLiteRequired w boot');
  assert.ok(initIdx > gateIdx, 'gate jest przed scene.initThree (brak WebGL na starcie TV)');
  assert.ok(APP.includes('window.__tvLite = tvMode.initTvLite({'), 'start ekranu lekkiego');
  assert.match(APP, /location\.replace\(tvMode\.tvEnable3dUrl\(location\.href, slug\)\)/, '3D dopiero po kliknieciu (jawne przejscie z tv3d=1)'); // S534: + slug wybranego pokoju
  assert.ok(!/location\.reload/.test(APP), 'brak petli location.reload w app.js');
  assert.ok(!/setInterval\([^)]*reload/i.test(TVJS + APP), 'brak automatycznego reloadu TV');
});

test('S528: ultra-light 3D na TV — bez PBR/HDRI, DPR 1, antialias off, limit tekstur, bez cieni', () => {
  assert.ok(SCENE.includes('const tvLight = isTvUltraLight();'), 'flaga tvLight w initThree');
  assert.ok(SCENE.includes("renderer = new THREE.WebGLRenderer({ canvas: store.$('canvas'), antialias: !tvLight })"), 'antialias off na TV');
  assert.ok(SCENE.includes('renderer.setPixelRatio(tvLight ? 1 : Math.min(window.devicePixelRatio, 2))'), 'DPR 1 na TV');
  assert.ok(SCENE.includes('renderer.shadowMap.enabled = !tvLight;'), 'cienie wylaczone');
  assert.ok(SCENE.includes('if (tvLight) { try { setMicroEnabled(false);'), 'PBR wylaczone na TV');
  assert.ok(SCENE.includes('caps.maxTextureSize = 1024'), 'limit tekstur 1024');
  assert.ok(SCENE.includes('if (isTvUltraLight()) return; // S528: TV — bez HDRI'), 'brak HDRI na TV');
  assert.ok(SCENE.includes('const want = isTvUltraLight() ? false : !!v;'), 'brak trybu foto na TV'); // S600: want
  assert.ok(SCENE.includes('if (!isTvUltraLight()) syncContactShadows(scene)'), 'brak cieni kontaktowych na TV');
  assert.ok(SCENE.includes('if (tvLight) { q.dpr = 1; q.msaa = 0; q.ssao = false; q.fxaa = false; q.shadowSize = 0; }'), 'jakosc TV: DPR 1, bez MSAA/SSAO/FXAA/cieni');
  assert.ok(SCENE.includes('if (glContextLost) return;'), 'po utracie kontekstu renderFrame nie rysuje w kolko');
  assert.ok(SCENE.split('\n').length < 5100, 'scene.js < 5100 linii');
  // materialy: brak PBR naprawde bez map normal/ORM
  resetStore(store); i18n.setLang('pl'); ensureRefMaterials();
  materials.setMicroSize(512);
  const before = materials.materialFor({ materialId: 'm-ref-04-top', width: 1200, height: 600 });
  assert.ok(before.normalMap && before.roughnessMap, 'normalnie material ma PBR');
  assert.equal(materials.setMicroEnabled(false), false);
  assert.equal(materials.isMicroEnabled(), false);
  const lite = materials.materialFor({ materialId: 'm-ref-04-top', width: 1200, height: 600 });
  assert.equal(lite.normalMap, null, 'TV: bez normalMap');
  assert.equal(lite.roughnessMap, null, 'TV: bez roughnessMap');
  assert.equal(lite.aoMap || null, null, 'TV: bez aoMap');
  assert.ok(lite.map, 'zostaje podstawowa tekstura koloru');
  assert.ok(MAT.includes('if (!microEnabled) return null;'), 'microTextures zwraca null bez PBR');
  assert.ok(MAT.includes('export function setMicroEnabled'), 'API setMicroEnabled');
  materials.setMicroEnabled(true);
  assert.equal(materials.isMicroEnabled(), true);
});
