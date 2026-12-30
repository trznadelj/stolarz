// S648: usunięcie bake HDRI z repo — brak plików bake-env/bake-ui/public/bake, flagi ?bake=1, BAKE_UI_ENABLED,
// bakeExamples, UI bake w menu/panelu/props i kluczy i18n; scena bez importów bake-env i bez gałęzi bake.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const exists = (p) => fs.existsSync(new URL(p, ROOT));
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const APP = readAppSrc();
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const PROPS = read('public/js/props.js');
const DEMOS = read('public/js/app-demos.js');
const REF = read('public/js/demo-kuchnie-ref.js');

test('S648: pliki i katalog bake usunięte', () => {
  assert.equal(exists('public/js/bake-env.js'), false, 'brak public/js/bake-env.js');
  assert.equal(exists('public/js/bake-ui.js'), false, 'brak public/js/bake-ui.js');
  assert.equal(exists('public/bake'), false, 'brak katalogu public/bake (day.hdr/night.hdr)');
  // brak plików testów dedykowanych bake
  for (const t of ['s578-bake-hdri.test.mjs', 's591-bake-wyglad.test.mjs', 's595-bake-runda2.test.mjs', 's600-bake-flaga-noc.test.mjs', 's636-bake-runda3.test.mjs']) {
    assert.equal(exists('scripts/tests/' + t), false, 'usunięty test ' + t);
  }
});

test('S648: brak referencji bake w scene.js (importy, stałe, funkcje, gałęzie)', () => {
  assert.ok(!/from '\.\/bake-env\.js'/.test(SCENE), 'scene bez importu bake-env');
  for (const sym of ['bakeSlug', 'bakeEnabled', 'bakeEnvFor', 'ensureBakeEnv', 'setBakeEnv', 'setBakeLighting', 'getBakeState', 'disposeBakeEnvironments', 'applyBakeLights', 'gradeBakeEquirect', 'BAKE_SUN_MUL', 'BAKE_DAY_EXPOSURE', 'BAKE_PHOTO_EXPOSURE', 'BAKE_NIGHT_EXPOSURE', 'BAKE_UI_ENABLED', 'bakeNightEnv', 'bakeFast', 'bakeEnv']) {
    assert.ok(!SCENE.includes(sym), 'brak ' + sym + ' w scene.js');
  }
  assert.ok(!/\bbake\b/i.test(SCENE), 'scene.js bez słowa bake');
  assert.ok(SCENE.includes('else renderer.toneMappingExposure = night ? PHOTO_NIGHT_EXPOSURE : PHOTO_EXPOSURE;'), 'Foto noc bez bake: PHOTO_NIGHT_EXPOSURE');
  assert.ok(SCENE.includes('renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = PHOTO_NIGHT_EXPOSURE;'), 'updateSunSteps: Foto noc PHOTO_NIGHT_EXPOSURE');
  assert.ok(SCENE.split('\n').length <= 5085, 'scene.js <= 5085 linii (jest ' + SCENE.split('\n').length + ')');
});

test('S648: brak bake w UI/app/props/i18n (menu, panel, props, flaga ?bake=1, klucze)', () => {
  assert.ok(!HTML.includes('render-bake-item') && !HTML.includes('bake-panel') && !HTML.includes('bake-env-toggle') && !HTML.includes('render-bake-sub'), 'index.html bez UI bake');
  assert.ok(!HTML.includes('data-i18n="bake.'), 'index.html bez kluczy bake');
  assert.ok(!CSS.includes('render-bake-item') && !CSS.includes('bake-panel') && !CSS.includes('bake-env-toggle'), 'style.css bez stylow bake');
  assert.ok(!PROPS.includes('getBakeState') && !PROPS.includes('setBakeLighting') && !PROPS.includes('p-bake-env') && !PROPS.includes('syncBakeUi'), 'props bez bake');
  assert.ok(!APP.includes('bakeUi') && !APP.includes('bake-ui') && !APP.includes('bakeUi.syncBakeUi'), 'app bez bake-ui');
  assert.ok(!DEMOS.includes('clearBake') && !DEMOS.includes('setBakeEnv'), 'app-demos bez clearBake');
  assert.ok(!REF.includes('setBakeEnv'), 'demo-kuchnie-ref bez setBakeEnv');
  assert.ok(!/bake=1/.test(APP) && !/bake=1/.test(HTML), 'brak flagi ?bake=1');
  assert.ok(APP.split('\n').length < 5400, 'app.js < 5400 linii (jest ' + APP.split('\n').length + ')');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN po usunięciu kluczy bake');
  i18n.setLang('pl');
  for (const k of ['bake.option', 'bake.title', 'bake.unavailable', 'bake.unavailableTip', 'bake.state.on', 'bake.state.off', 'bake.hint', 'bake.loaded', 'bake.missing', 'bake.state.unavailable']) {
    assert.equal(i18n.t(k), k, 'brak klucza ' + k + ' (PL)');
  }
  i18n.setLang('en');
  assert.equal(i18n.t('bake.option'), 'bake.option', 'brak klucza bake.option (EN)');
  const i18nSrc = read('public/js/i18n.js');
  assert.ok(!/'bake\./.test(i18nSrc), 'i18n.js bez kluczy bake.*');
});
