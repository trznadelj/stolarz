// S211: tryb renderowania Szybki (bez swiatel) - minimalny renderer (bez cieni/HDRI/lamp/postprocessingu).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { FAST_PIXEL_RATIO, computeFastDpr } from '../../public/js/quality.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFile(new URL(p, ROOT), 'utf8');
const HTML = await read('public/index.html');
const APP = await readAppSrc();
const SCENE = await read('public/js/scene.js');

test('S211: opcja Szybki (bez swiatel) w menu renderowania + nazwy PL/EN', () => {
  assert.match(HTML, /<button data-render="fast">/);
  const i = HTML.indexOf('data-render="fast"');
  const btn = HTML.slice(i, HTML.indexOf('</button>', i));
  assert.match(btn, /data-i18n="render\.fast"/);
  assert.match(btn, /data-i18n="render\.desc\.fast"/);
  i18n.setLang('pl');
  assert.equal(i18n.t('render.fast'), 'Szybki (bez świateł)');
  assert.match(i18n.t('render.desc.fast'), /bez cieni/i);
  i18n.setLang('en');
  assert.equal(i18n.t('render.fast'), 'Fast (no lights)');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  i18n.setLang('pl');
});

test('S211: tryb wlacza sie natychmiast (bez withLightBusy), powrot obsluguje Normalny/Foto/Raytracing', () => {
  assert.match(APP, /const RENDER_MODES = \['normal', 'fast', 'photo'/);
  assert.match(APP, /'fast': 'render\.fast'/);
  const a = APP.indexOf("if (mode === 'fast')");
  assert.ok(a > 0, 'galaz fast w setRenderMode');
  const fastBranch = APP.slice(a, APP.indexOf("} else if (mode === 'normal')", a));
  assert.match(fastBranch, /scene\.setFastRender\(true\)/);
  assert.ok(!/withLightBusy\s*\(/.test(fastBranch), 'zmiana na Szybki bez withLightBusy (natychmiastowa)');
  assert.match(APP, /scene\.setFastRender\(false\)/, 'powrot do pelnych trybow wylacza tryb Szybki');
  assert.ok(APP.indexOf('scene.setFastRender(false)') < APP.indexOf("else if (mode === 'photo')"), 'Normalny wylacza tryb Szybki');
});

test('S211: minimalny renderer - shadowMap off, environment null, Ambient + 1 Directional, bez lamp', () => {
  const s = SCENE.indexOf('function applyFastLook()');
  assert.ok(s > 0);
  const look = SCENE.slice(s, SCENE.indexOf('export function updateGridVisibility()', s));
  assert.match(look, /scene\.environment = nightFast \? ensureDarkEnvTexture\(\) : null/); // S600: dzien null, noc ciemne env
  assert.match(look, /ambientLight\.visible = true/);
  assert.match(look, /dirLight\.visible = true/);
  assert.match(look, /hemiLight\.visible = false/);
  assert.match(look, /sunLight\.visible = false/);
  assert.match(SCENE, /renderer\.shadowMap\.enabled = false/);
  assert.match(look, /renderer\.toneMapping = nightFast \? THREE\.ACESFilmicToneMapping : THREE\.NoToneMapping/); // S600: dzien NoToneMapping, noc ACES
  assert.match(look, /ssaoPass\.enabled = false/);
  assert.match(look, /fxaaPass\.enabled = false/);
  // guardy: w trybie Szybkim nie powstaja lampki, LED sufitu (RectAreaLight), swiatlo okien (SpotLight) ani slonce
  assert.match(SCENE, /export function\* updateNightLightsSteps\(\) \{\n  if \(typeof fastRender !== 'undefined' && fastRender\) \{/);
  assert.match(SCENE, /export function\* updateSunSteps\(\) \{\n  if \(!sunLight\) return;\n  if \(typeof fastRender !== 'undefined' && fastRender\)/);
  assert.match(SCENE, /if \(typeof fastRender !== 'undefined' && fastRender\) return; \/\/ S211: tryb Szybki - zero SpotLight/);
  // renderFrame omija kompozytor (FXAA/SSAO/OutputPass) i rysuje bezposrednio
  assert.match(SCENE, /if \(fastRender\) \{ renderer\.render\(scene, camera\); return; \}/);
  // markShadowsDirty nic nie zleca w trybie Szybkim
  assert.match(SCENE, /export function markShadowsDirty\(\) \{[\s\S]*?if \(fastRender\)/);
});

test('S211: niski pixelRatio i lzejsza podloga w trybie Szybkim', () => {
  assert.ok(FAST_PIXEL_RATIO >= 0.5 && FAST_PIXEL_RATIO <= 1, 'DPR 0.5-1');
  assert.ok(computeFastDpr(2) <= 1 && computeFastDpr(2) >= 0.75, 'HiDPI ograniczony do <=1');
  assert.equal(computeFastDpr(1), 0.75);
  assert.match(SCENE, /q\.dpr = computeFastDpr\(/);
  assert.match(SCENE, /q\.msaa = 0; q\.ssao = false; q\.fxaa = false; q\.shadowSize = 0;/);
  const f = SCENE.indexOf('function floorMaterial(w, d)');
  const floor = SCENE.slice(f, SCENE.indexOf('function wallMaterial()', f));
  assert.match(floor, /Math\.min\(preset\.size \|\| 1024, 512\)/, 'tekstura podlogi <= 512 w trybie Szybkim');
  assert.match(floor, /const roughCanvas = fast \? null/, 'brak mapy roughness w trybie Szybkim');
  assert.match(SCENE, /refreshFloorForFastMode\(\)/);
});

test('S211: powrot przywraca cienie, swiatla i pelny wyglad', () => {
  const s = SCENE.indexOf('export function setFastRender(v)');
  const fn = SCENE.slice(s, SCENE.indexOf('export function updateGridVisibility()', s));
  assert.match(fn, /renderer\.shadowMap\.enabled = true/);
  assert.match(fn, /fastHiddenLights\.forEach\(\(l\) => \{ l\.visible = true; \}\)/);
  assert.match(fn, /setPhotoreal\(photoreal\)/);
  assert.match(fn, /refreshFloorForFastMode\(\)/);
  assert.match(SCENE, /if \(fastRender\) \{ applyFastLook\(\); updateGridVisibility\(\); applyQuality\(\); updateSize\(\); return; \}/);
});
