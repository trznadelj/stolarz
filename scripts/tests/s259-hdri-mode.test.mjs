// S259: osobny tryb HDRI w menu trybu renderowania (miedzy Normalny a Foto) - PBR + mapa HDRI z pliku
// (srodowisko, odbicia, miekkie cienie), ACES + ekspozycja, bez SSAO i pelnych modeli Foto.
// Test statyczny: HTML/JS/i18n + lokalny plik HDRI. Brak przegladarki (szybki).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { pickStartupRenderMode, RENDER_MODE_KEY } from '../../public/js/perf-auto.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const SCENE = read('public/js/scene.js');
const PERF = read('public/js/perf-auto.js');

test('S259: menu renderowania ma osobny tryb HDRI miedzy Normalny a Foto (ikona + etykiety PL/EN)', () => {
  const menu = HTML.slice(HTML.indexOf('id="render-menu"'), HTML.indexOf('id="btn-bw"'));
  const pHdri = menu.indexOf('data-render="hdri"');
  assert.ok(pHdri >= 0, 'przycisk data-render="hdri" w #render-menu');
  assert.ok(menu.indexOf('data-render="normal"') < pHdri, 'HDRI po Normalnym');
  assert.ok(pHdri < menu.indexOf('data-render="photo"'), 'HDRI przed Foto');
  const btn = menu.slice(pHdri, menu.indexOf('</button>', pHdri));
  assert.match(btn, /class="menu-ico"[^>]*>🌅</, 'ikona HDRI (🌅) w menu-main');
  assert.match(btn, /data-i18n="render\.hdri"/);
  assert.match(btn, /data-i18n="render\.desc\.hdri"/);
  i18n.setLang('pl');
  assert.equal(i18n.t('render.hdri'), 'HDRI');
  assert.match(i18n.t('render.desc.hdri'), /HDRI/);
  i18n.setLang('en');
  assert.equal(i18n.t('render.hdri'), 'HDRI');
  assert.match(i18n.t('render.desc.hdri'), /HDRI/);
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  i18n.setLang('pl');
});

test('S259: app.js - tryb hdri w RENDER_MODES/labelce/ikonice i galaz setRenderMode (PBR + HDRI, bez modeli Foto)', () => {
  assert.match(APP, /const RENDER_MODES = \[[^\]]*'hdri'/);
  assert.match(APP, /'hdri': 'render\.hdri'/);
  assert.match(APP, /m === 'hdri' \? '🌅'/);
  assert.match(APP, /mode === 'hdri'/);
  const a = APP.indexOf("else if (mode === 'hdri')");
  assert.ok(a > 0, 'galaz hdri w setRenderMode');
  const branch = APP.slice(a, APP.indexOf('} else {', a));
  assert.match(branch, /scene\.stopRaytrace\(\)/);
  assert.match(branch, /scene\.setFastRender\(false\)/);
  assert.match(branch, /scene\.setHdriMode\(true\)/);
  assert.match(branch, /scene\.setPhotoreal\(true\)/);
  assert.match(branch, /scene\.setRenderModels\(false\)/, 'HDRI bez pelnych modeli Foto');
  // Normalny/Foto/Szybki/Raytracing wylaczaja tryb HDRI
  assert.match(APP, /scene\.setHdriMode\(false\); scene\.setPhotoreal\(false\)/);
  assert.match(APP, /scene\.setHdriMode\(false\); scene\.setPhotoreal\(true\)/);
  // reczny wybor HDRI zapamietany i respektowany na starcie (perf-auto)
  assert.match(PERF, /'hdri'/);
  assert.equal(pickStartupRenderMode({ storedMode: 'hdri', profile: { weak: true } }).mode, 'hdri');
  assert.equal(pickStartupRenderMode({ storedMode: 'hdri' }).manual, true);
  assert.equal(RENDER_MODE_KEY, 'stolarz_render_mode');
});

test('S259: scene.js - tryb HDRI ustawia env map, ACES i ekspozycje bez SSAO', () => {
  assert.match(SCENE, /let hdriMode = false;/);
  assert.match(SCENE, /export function setHdriMode\(v\)/);
  assert.match(SCENE, /export function isHdriMode\(\)/);
  assert.match(SCENE, /const HDRI_EXPOSURE = 0\.62;/);
  // SSAO: tryb HDRI nie wlacza SSAO
  const w = SCENE.indexOf('function wantsSsaoNow()');
  const body = SCENE.slice(w, SCENE.indexOf('function applyComposerSamples', w));
  assert.match(body, /if \(hdriMode\) return false;/, 'HDRI bez SSAO');
  // setPhotoreal: ACES + expozycja zalezna od trybu HDRI + env z HDRI
  const sp = SCENE.indexOf('export function setPhotoreal(v)');
  const spBody = SCENE.slice(sp, SCENE.indexOf('function applyFastLook()', sp));
  assert.match(spBody, /renderer\.toneMapping = THREE\.ACESFilmicToneMapping/);
  assert.match(spBody, /hdriMode \? HDRI_EXPOSURE : PHOTO_EXPOSURE/);
  assert.match(spBody, /scene\.environment = hdrTexture \|\| envTexture/);
  assert.match(spBody, /loadStudioHDR\(\)/);
  // updateSun zachowuje ACES/ekspozycje HDRI w trybie Foto/HDRI
  const us = SCENE.indexOf('export function\* updateSunSteps()');
  const usBody = SCENE.slice(us, us + 14000);
  assert.match(usBody, /renderer\.toneMapping = THREE\.ACESFilmicToneMapping; \/\/ S259/);
  assert.match(usBody, /hdriMode \? HDRI_EXPOSURE : PHOTO_EXPOSURE/);
  // statystyki renderu raportuja tryb/tone mapping/ekspozycje (test przegladarkowy)
  assert.match(SCENE, /hdri: hdriMode,/);
  assert.match(SCENE, /toneMapping: renderer\.toneMapping,/);
  assert.match(SCENE, /exposure: Math\.round\(renderer\.toneMappingExposure \* 1000\) \/ 1000,/);
});

test('S259: lokalny plik HDRI (dziala offline) jest pierwszy na liscie ladowania', () => {
  const f = new URL('../../public/hdri/daylight.hdr', import.meta.url);
  assert.ok(fs.existsSync(f), 'public/hdri/daylight.hdr istnieje');
  const buf = fs.readFileSync(f);
  assert.ok(buf.length > 100000, 'plik HDRI ma sensowny rozmiar (' + buf.length + ' B)');
  assert.match(buf.slice(0, 40).toString('latin1'), /^#\?RADIANCE/, 'naglowek Radiance HDR');
  const ld = SCENE.indexOf('function loadStudioHDR()');
  const ldBody = SCENE.slice(ld, SCENE.indexOf('export function setPhotoreal', ld));
  const pLocal = ldBody.indexOf("'./hdri/daylight.hdr'");
  const pRemote = ldBody.indexOf('https://dl.polyhaven.org');
  assert.ok(pLocal >= 0, 'lokalny HDRI na liscie');
  assert.ok(pRemote < 0 || pLocal < pRemote, 'lokalny HDRI probowany przed siecia (brak 404/opoznien)');
});

test('S259: HDRI = czyste IBL (bez lamp, cieni i SSAO), Foto = pelne swiatlo (cienie + SSAO)', () => {
  const a = SCENE.indexOf('function applyHdriIblLook()');
  assert.ok(a > 0, 'applyHdriIblLook w scene.js');
  const ibl = SCENE.slice(a, SCENE.indexOf('function applyFastLook()', a));
  assert.match(ibl, /renderer\.shadowMap\.enabled = false/, 'HDRI bez cieni');
  assert.match(ibl, /renderer\.toneMapping = THREE\.ACESFilmicToneMapping/);
  assert.match(ibl, /renderer\.toneMappingExposure = HDRI_EXPOSURE/);
  assert.match(ibl, /scene\.environment = hdrTexture \|\| envTexture/, 'swiatlo tylko z mapy srodowiskowej');
  assert.match(ibl, /if \(!o\.isLight \|\| o === hemiLight \|\| o === ambientLight\) return;\n\s+o\.intensity = 0;/, 'lampy/slonce/kierunkowe zgaszone w HDRI');
  assert.match(SCENE, /function\* updateDaylightSteps\(\) \{[\s\S]{0,400}if \(hdriMode\) return;/, 'HDRI: bez swiatel okien');
  assert.match(SCENE, /export function\* updateNightLightsSteps\(\) \{[\s\S]{0,700}if \(hdriMode\) return;/, 'HDRI: bez lamp/LED');
  // Foto: cienie wlaczone + SSAO (wantsSsaoNow) + pelne swiatlo
  assert.match(SCENE, /renderer\.shadowMap\.enabled = !hdriMode/);
  assert.match(SCENE, /if \(hdriMode\) return false; \/\/ S259: tryb HDRI = PBR \+ HDRI bez SSAO/);
  // opisy trybow w i18n
  i18n.setLang('pl');
  assert.match(i18n.t('render.desc.hdri'), /czyste światło z mapy HDRI \(bez lamp i cieni\)/);
  assert.match(i18n.t('render.desc.photo'), /pełne światło \+ SSAO \+ cienie/);
  i18n.setLang('en');
  assert.match(i18n.t('render.desc.hdri'), /pure HDRI map lighting/i);
  assert.match(i18n.t('render.desc.photo'), /full lighting \+ SSAO \+ shadows/i);
  i18n.setLang('pl');
});

