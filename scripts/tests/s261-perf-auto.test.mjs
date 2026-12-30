import { readAppSrc } from './app-src.mjs';
// S261: autodetekcja najlepszego trybu renderowania na starcie (slaby telefon -> tryb Szybki).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import {
  RENDER_MODE_KEY, SLOW_FRAME_MS, MEASURE_FRAMES,
  classifyGpu, detectPerfProfile, measureFrameTime, pickStartupRenderMode, isSoftwareRenderer
} from '../../public/js/perf-auto.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFile(new URL(p, ROOT), 'utf8');
const HTML = await read('public/index.html');
const APP = await readAppSrc();

const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 6a) AppleWebKit/537.36 Mobile Safari/537.36';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';

test('S261: heurystyka GPU - slabe i mocne klasy', () => {
  assert.equal(classifyGpu('Mali-G52 MP2'), 'weak');
  assert.equal(classifyGpu('Adreno (TM) 650'), 'weak');
  assert.equal(classifyGpu('PowerVR Rogue GE8320'), 'weak');
  assert.equal(classifyGpu('Apple GPU'), 'weak');
  assert.equal(classifyGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'), 'weak');
  assert.equal(classifyGpu('llvmpipe (LLVM 15.0 256 bits)'), 'weak');
  assert.equal(isSoftwareRenderer('Google SwiftShader'), true);
  assert.equal(classifyGpu('NVIDIA GeForce RTX 3060'), 'strong');
  assert.equal(classifyGpu('AMD Radeon RX 6700 XT'), 'strong');
  assert.equal(classifyGpu('Apple M1'), 'strong');
  assert.equal(classifyGpu('Intel Iris Xe Graphics'), 'strong');
  assert.equal(classifyGpu(''), 'unknown');
  assert.equal(classifyGpu('WebKit WebGL'), 'unknown');
});

test('S261: slabe telefony (Mali/Adreno/Apple GPU, deviceMemory 2-4) -> fast', () => {
  const cases = [
    { gpuRenderer: 'Mali-G57 MC2', deviceMemory: 2, hardwareConcurrency: 4, devicePixelRatio: 2, userAgent: ANDROID_UA },
    { gpuRenderer: 'Adreno (TM) 610', deviceMemory: 4, hardwareConcurrency: 8, devicePixelRatio: 2.5, userAgent: ANDROID_UA },
    { gpuRenderer: 'Apple GPU', deviceMemory: 4, hardwareConcurrency: 6, devicePixelRatio: 3, userAgent: IPHONE_UA },
    { gpuRenderer: 'Adreno 506', deviceMemory: 2, hardwareConcurrency: 8, devicePixelRatio: 2, userAgent: ANDROID_UA },
    { gpuRenderer: 'Mali-T820', deviceMemory: 3, hardwareConcurrency: 4, devicePixelRatio: 1.5, userAgent: ANDROID_UA }
  ];
  for (const info of cases) {
    const p = detectPerfProfile(info);
    assert.equal(p.weak, true, JSON.stringify(info) + ' -> ' + JSON.stringify(p));
    assert.equal(p.tier, 'fast');
  }
  // nieznany GPU, ale malo pamieci i rdzeni + mobile -> tez fast
  const mid = detectPerfProfile({ gpuRenderer: 'ANGLE (Unknown)', deviceMemory: 3, hardwareConcurrency: 4, devicePixelRatio: 2, userAgent: ANDROID_UA });
  assert.equal(mid.weak, true);
  assert.equal(mid.tier, 'fast');
});

test('S261: mocny desktop (RTX/Radeon/Apple M, deviceMemory 8+) -> nie fast', () => {
  const cases = [
    { gpuRenderer: 'NVIDIA GeForce RTX 3060', deviceMemory: 8, hardwareConcurrency: 16, devicePixelRatio: 1, userAgent: DESKTOP_UA },
    { gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)', deviceMemory: 8, hardwareConcurrency: 12, devicePixelRatio: 1.25, userAgent: DESKTOP_UA },
    { gpuRenderer: 'AMD Radeon RX 6600', deviceMemory: 16, hardwareConcurrency: 12, devicePixelRatio: 1, userAgent: DESKTOP_UA },
    { gpuRenderer: 'Apple M2', deviceMemory: 8, hardwareConcurrency: 8, devicePixelRatio: 2, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15' },
    { gpuRenderer: 'ANGLE (Unknown)', deviceMemory: 16, hardwareConcurrency: 16, devicePixelRatio: 1, userAgent: DESKTOP_UA }
  ];
  for (const info of cases) {
    const p = detectPerfProfile(info);
    assert.equal(p.weak, false, JSON.stringify(info) + ' -> ' + JSON.stringify(p));
    assert.equal(p.tier, 'normal');
  }
});

test('S261: SwiftShader / llvmpipe (softwarowy render) -> zawsze fast', () => {
  const sw = detectPerfProfile({ gpuRenderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)))', deviceMemory: 16, hardwareConcurrency: 16, devicePixelRatio: 1, userAgent: DESKTOP_UA });
  assert.equal(sw.weak, true);
  assert.equal(sw.tier, 'fast');
  const ll = detectPerfProfile({ gpuRenderer: 'llvmpipe (LLVM 15.0.7, 256 bits)', deviceMemory: 8, hardwareConcurrency: 8, userAgent: DESKTOP_UA });
  assert.equal(ll.weak, true);
});

test('S261: pomiar klatek - wolne klatki (>45 ms) przelaczaja na fast, szybkie zostawiaja normal', async () => {
  assert.ok(SLOW_FRAME_MS >= 35 && SLOW_FRAME_MS <= 60);
  assert.ok(MEASURE_FRAMES >= 30 && MEASURE_FRAMES <= 60, 'krotki pomiar 40-60 klatek');
  const run = (ms) => {
    let t = 0;
    return measureFrameTime({ frames: 40, raf: (cb) => cb(0), now: () => { const v = t; t += ms; return v; } });
  };
  const slowAvg = await run(60);
  assert.ok(slowAvg > SLOW_FRAME_MS && slowAvg < 61, 'sredni czas klatki ~60 ms: ' + slowAvg);
  const fastAvg = await run(16);
  assert.ok(fastAvg < SLOW_FRAME_MS, 'sredni czas klatki ~16 ms: ' + fastAvg);
  assert.equal(await measureFrameTime({ frames: 40, raf: null, now: () => 0 }), null, 'brak RAF -> null bez wyjatku');

  // nawet mocny GPU przelacza na fast, gdy klatki sa wolne
  const strong = { gpuRenderer: 'NVIDIA GeForce RTX 4090', deviceMemory: 16, hardwareConcurrency: 16, devicePixelRatio: 1, userAgent: DESKTOP_UA };
  assert.equal(detectPerfProfile(strong).tier, 'normal');
  const slow = detectPerfProfile(Object.assign({}, strong, { avgFrameMs: slowAvg }));
  assert.equal(slow.weak, true);
  assert.equal(slow.tier, 'fast');
  assert.ok(slow.reasons.includes('frames-slow'));
  const ok = detectPerfProfile(Object.assign({}, strong, { avgFrameMs: fastAvg }));
  assert.equal(ok.weak, false);
  assert.equal(ok.tier, 'normal');
});

test('S261: wybor startowy szanuje reczny wybor z localStorage (bez nadpisywania)', () => {
  const weakProfile = detectPerfProfile({ gpuRenderer: 'Mali-G52', deviceMemory: 2, hardwareConcurrency: 4, userAgent: ANDROID_UA });
  const strongProfile = detectPerfProfile({ gpuRenderer: 'RTX 3060', deviceMemory: 8, hardwareConcurrency: 16, userAgent: DESKTOP_UA });
  for (const mode of ['normal', 'fast', 'photo', 'ray-fast', 'ray-smooth', 'ray-best']) {
    const r = pickStartupRenderMode({ storedMode: mode, profile: weakProfile });
    assert.equal(r.mode, mode, 'reczny wybor ' + mode + ' zachowany');
    assert.equal(r.manual, true);
    assert.equal(r.auto, false);
    assert.equal(r.toast, false);
  }
  const rStrong = pickStartupRenderMode({ storedMode: 'fast', profile: strongProfile });
  assert.equal(rStrong.mode, 'fast', 'reczny Szybki na mocnym sprzecie tez zachowany');
  assert.equal(rStrong.manual, true);
  // brak wyboru lub 'auto' -> autodetekcja
  const aWeak = pickStartupRenderMode({ storedMode: '', profile: weakProfile });
  assert.equal(aWeak.mode, 'fast');
  assert.equal(aWeak.auto, true);
  assert.equal(aWeak.toast, true);
  const aAuto = pickStartupRenderMode({ storedMode: 'auto', profile: weakProfile });
  assert.equal(aAuto.mode, 'fast');
  assert.equal(aAuto.auto, true);
  const aStrong = pickStartupRenderMode({ storedMode: '', profile: strongProfile });
  assert.equal(aStrong.mode, 'normal');
  assert.equal(aStrong.auto, true);
  assert.equal(aStrong.toast, false);
  // smieciowy wpis ignorowany -> autodetekcja
  const junk = pickStartupRenderMode({ storedMode: 'zepsuty', profile: weakProfile });
  assert.equal(junk.mode, 'fast');
  assert.equal(junk.manual, false);
});

test('S261: app.js - autodetekcja na starcie, persystencja recznego wyboru, toast, pozycja Auto', () => {
  assert.match(APP, /import \* as perfAuto from '\.\/js\/perf-auto\.js';/);
  assert.match(APP, /perfAuto\.RENDER_MODE_KEY/);
  assert.match(APP, /perfAuto\.pickStartupRenderMode\(/);
  assert.match(APP, /perfAuto\.detectPerfProfile\(perfAuto\.collectDeviceInfo\(window\)\)/);
  assert.match(APP, /localStorage\.setItem\(perfAuto\.RENDER_MODE_KEY/);
  assert.match(APP, /localStorage\.getItem\(perfAuto\.RENDER_MODE_KEY/);
  assert.match(APP, /function chooseRenderMode\(mode\)/);
  assert.match(APP, /render\.autoFastToast/);
  assert.match(APP, /perfAuto\.measureFrameTime\(/);
  assert.match(APP, /applyAutoStartup = \(\) =>/);
  assert.match(APP, /applyAutoStartup\(\);/);
  // reczny wybor w trakcie pomiaru klatek przerywa auto-przelaczenie
  const s = APP.indexOf('perfAuto.measureFrameTime({ frames: perfAuto.MEASURE_FRAMES');
  assert.ok(s > 0);
  const tail = APP.slice(s, s + 700);
  assert.match(tail, /readStoredRenderMode\(\)/);
  assert.match(tail, /applyRenderUI\('fast'\)/);
  assert.match(tail, /showToast\(i18n\.t\('render\.autoFastToast'\)\)/);

  assert.match(HTML, /<button data-render="auto">/);
  assert.match(HTML, /data-i18n="render\.auto"/);
  assert.match(HTML, /data-i18n="render\.desc\.auto"/);
  i18n.setLang('pl');
  assert.equal(i18n.t('render.auto'), 'Auto');
  assert.match(i18n.t('render.autoFastToast'), /Szybki/i);
  i18n.setLang('en');
  assert.equal(i18n.t('render.auto'), 'Auto');
  assert.match(i18n.t('render.autoFastToast'), /Fast/i);
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  i18n.setLang('pl');
  assert.equal(RENDER_MODE_KEY, 'stolarz_render_mode');
});

test('S261: brak regresji S211 - slaby start uzywa setFastRender(true)/setPhotoreal(false)', async () => {
  const a = APP.indexOf("if (mode === 'fast')");
  assert.ok(a > 0, 'galaz fast w setRenderMode');
  const fastBranch = APP.slice(a, APP.indexOf("} else if (mode === 'normal')", a));
  assert.match(fastBranch, /scene\.setFastRender\(true\)/);
  assert.match(fastBranch, /scene\.setPhotoreal\(false\)/);
  assert.ok(!/withLightBusy\s*\(/.test(fastBranch), 'fast bez withLightBusy');
  assert.match(APP, /scene\.setFastRender\(false\)/);
  // S211 nadal wybiera fast natywnie (DPR 0.75 z quality.js)
  const q = await read('public/js/quality.js');
  assert.match(q, /FAST_PIXEL_RATIO = 0\.75/);
});
