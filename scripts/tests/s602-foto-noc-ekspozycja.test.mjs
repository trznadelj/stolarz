// S602: Foto+Noc ciemna (brak dziennego IBL z wyscigu HDRI, ekspozycja nocna) + etykieta trybu Szybki po auto-Szybkim.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const APP = read('public/app.js');
const HTML = read('public/index.html');

test('S602: Foto+Noc — ciemne env (bez dziennego HDRI), zero slonca, nocna ekspozycja', () => {
  // 1) Wyscig loadera HDRI: callback nie moze nadpisac nocnego dark env dziennym hdrTexture.
  assert.ok(SCENE.includes("if (photoreal && !iconMode && !roomIconMode && !shareEnvTexture && !isNightNow() && !fastRender) scene.environment = hdrTexture;"), 'loadStudioHDR: nie ustawiaj dziennego HDRI noca (S602)');
  // 2) Nocna ekspozycja Foto jako stala (ACES 0.40 z dark env = prawie czarna noc)
  const mConst = SCENE.match(/const PHOTO_NIGHT_EXPOSURE = ([0-9.]+);/);
  assert.ok(mConst, 'stala PHOTO_NIGHT_EXPOSURE istnieje');
  const exp = Number(mConst[1]);
  assert.ok(exp > 0 && exp < 0.74, 'PHOTO_NIGHT_EXPOSURE < PHOTO_EXPOSURE (0.74) (jest ' + exp + ')');
  assert.ok(SCENE.includes('const PHOTO_NIGHT_EXPOSURE = ' + exp + '; // S605:'), 'komentarz S605 przy stalej (pomiar kuchnia-ref)');
  // 3) setPhotoreal: noc uzywa PHOTO_NIGHT_EXPOSURE
  assert.ok(SCENE.includes('else renderer.toneMappingExposure = night ? PHOTO_NIGHT_EXPOSURE : PHOTO_EXPOSURE;'), 'setPhotoreal: noc = PHOTO_NIGHT_EXPOSURE');
  // 4) updateSunSteps: Foto+Noc — dark env, zero slonca, ACES + PHOTO_NIGHT_EXPOSURE
  const ph = SCENE.slice(SCENE.indexOf('} else if (photoreal && !iconMode) {'));
  assert.ok(ph.includes('// S600: Foto+Noc — ciemne srodowisko, zero slonca, niska ekspozycja (nie bialy dzien)'), 'galaz Foto noc');
  assert.ok(ph.includes('scene.environment = ensureDarkEnvTexture(); scene.environmentIntensity = 0.02;'), 'Foto noc: dark env');
  assert.ok(ph.includes('if (sunLight) sunLight.intensity = 0;'), 'Foto noc: slonce off');
  assert.ok(ph.includes('renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = PHOTO_NIGHT_EXPOSURE;'), 'Foto noc: ACES + PHOTO_NIGHT_EXPOSURE');
  // 5) dzien: bez zmian
  assert.ok(SCENE.includes('renderer.toneMappingExposure = PHOTO_EXPOSURE;'), 'Foto dzien nadal PHOTO_EXPOSURE 0.74');
  // 6) w updateDaylightSteps okna nie swieca noca (dayActive bez zmian), a tryb Foto nie zostaje w Fast
  assert.ok(SCENE.includes('const dayActive = !isNightNow() && s.enabled !== false && info.altitude > -0.02;'), 'daylight: tylko dzien');
  assert.ok(SCENE.includes('if (want && fastRender) setFastRender(false);'), 'Foto wychodzi z auto-Szybkiego');
  // 7) brak tymczasowego hooka testowego
  assert.ok(!SCENE.includes('__s602Exp'), 'brak tymczasowego window.__s602Exp');
  assert.ok(SCENE.split('\n').length <= 5085, 'scene.js <= 5085 linii (jest ' + SCENE.split('\n').length + ')');
});

test('S602: P2 — render-label nie wraca do "Normalny" po applyI18n (auto-Szybki pokazuje Szybki)', () => {
  // przyczyna: data-i18n="render.normal" na #render-label — i18n.applyI18n (boot, zmiana jezyka) nadpisywal etykiete
  assert.ok(!/id="render-label"[^>]*data-i18n=/.test(HTML), 'render-label bez data-i18n (nie resetuje sie do Normalny)');
  assert.ok(HTML.includes('<span id="render-label">Normalny</span>'), 'render-label istnieje (tekst startowy)');
  assert.ok(APP.includes("lb.textContent = i18n.t(RENDER_LABEL_KEY[m] || 'render.normal'); lb.dataset.renderMode = m;"), 'applyRenderUI zapamietuje tryb w dataset.renderMode');
  assert.ok(APP.includes("const rl = $('render-label'); if (rl && rl.dataset.renderMode) { rl.textContent = i18n.t(RENDER_LABEL_KEY[rl.dataset.renderMode] || 'render.normal');"), 'zmiana jezyka odtwarza etykiete z biezacego trybu');
  // auto-Szybki na starcie: applyAutoStartup -> applyRenderUI(fast) ustawia etykiete Szybki
  const boot = read('public/js/app-runtime.js');
  assert.ok(boot.includes("ctx.applyRenderUI('fast');\n      showToast(ctx.i18n.t('render.autoFastToast'));"), 'auto-Szybki ustawia etykiete fast');
  assert.ok(APP.includes("const lb = $('render-label');\n  if (lb) {"), 'applyRenderUI ustawia label');
});
