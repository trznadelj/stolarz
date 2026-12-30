// S735: (1) perf Prezentacji — SSAO w Normalnym tylko przy jawnej 'Wysokiej', start auto od DPR 1.0;
// (2) licznik FPS jako opcja w menu Tryb renderowania (#fps-toggle -> #fps-badge, localStorage, domyslnie OFF);
// (3) X-ray dostepny w Prezentacji (uzupelnia s275).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFpsPref, writeFpsPref, computeFps, formatFps, installFpsCounter, FPS_STORAGE_KEY, FPS_BADGE_ID, FPS_UPDATE_MS } from '../../public/js/fps-counter.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('S735/perf: SSAO w Prezentacji tylko przy jawnej "Wysokiej" (Normalny Auto/Niska bez SSAO), auto start od DPR 1.0', () => {
  const sc = read('public/js/scene.js');
  const i = sc.indexOf('function wantsSsaoNow()');
  const block = sc.slice(i, i + 600);
  assert.match(block, /if \(qualityProfile !== 'high'\) return false;/, 'SSAO w Prezentacji tylko dla profilu high');
  assert.match(block, /if \(photoreal\) return true;/, 'Foto/HDRI nadal z SSAO');
  assert.ok(!/if \(store\.workMode === 'presentation' && store\.xray\)/.test(sc), 'X-ray w Prezentacji nie jest wymuszanie wylaczany');
  assert.match(sc, /let autoTier = 2; \/\/ S735/, 'start auto od tier 2 (DPR 1.0)');
  assert.match(sc, /autoTier = 2; \/\/ S735/, 'setQualityProfile resetuje auto do tier 2');
  assert.ok(sc.split('\n').length <= 5085, 'scene.js <= 5085 linii (zapas S549)');
});

test('S735/fps: modul — pref w localStorage (dom. OFF), liczenie i format', () => {
  const mem = new Map();
  const st = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  assert.equal(FPS_STORAGE_KEY, 'stolarz_fps');
  assert.equal(FPS_BADGE_ID, 'fps-badge');
  assert.equal(readFpsPref(st), false, 'domyslnie OFF');
  writeFpsPref(st, true); assert.equal(readFpsPref(st), true);
  writeFpsPref(st, false); assert.equal(readFpsPref(st), false);
  assert.equal(readFpsPref(null), false, 'brak storage -> OFF');
  assert.equal(computeFps(30, 500), 60);
  assert.equal(computeFps(1, 1000), 1);
  assert.equal(computeFps(0, 500), 0);
  assert.equal(computeFps(10, 0), 0);
  assert.equal(formatFps(59.6), 'FPS 60');
  assert.equal(formatFps(0), 'FPS —');
});

test('S735/fps: dzialanie z fake DOM — OFF bez loopa, przelacznik wlacza/wylacza, licznik ~2x/s', () => {
  const mkEl = (id) => { const cls = new Set(); const attrs = {}; return { id, textContent: '', attrs, onclick: null, classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, f) => { if (f) cls.add(c); else cls.delete(c); } }, setAttribute: (k, v) => { attrs[k] = String(v); }, getAttribute: (k) => attrs[k] }; };
  const btn = mkEl('fps-toggle'); const badge = mkEl('fps-badge');
  const mem = new Map(); const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  const doc = { getElementById: (id) => (id === 'fps-toggle' ? btn : (id === 'fps-badge' ? badge : null)), createElement: () => mkEl('x'), body: { appendChild: () => {} } };
  let rafCb = null; let rafCount = 0; let tNow = 0;
  const win = { localStorage: storage, performance: { now: () => tNow }, requestAnimationFrame: (cb) => { rafCb = cb; rafCount++; return rafCount; }, cancelAnimationFrame: () => { rafCb = null; } };
  const ctl = installFpsCounter({ doc, win, storage });
  assert.ok(ctl, 'instalacja');
  assert.equal(ctl.isOn(), false, 'domyslnie OFF');
  assert.equal(badge.classList.contains('hidden'), true, 'badge ukryty gdy OFF');
  assert.equal(rafCount, 0, 'brak petli rAF gdy OFF (nie obciaza)');
  assert.equal(btn.getAttribute('aria-pressed'), 'false');
  btn.onclick();
  assert.equal(ctl.isOn(), true);
  assert.equal(storage.getItem('stolarz_fps'), '1', 'zapamietane w localStorage');
  assert.equal(btn.getAttribute('aria-pressed'), 'true');
  assert.equal(btn.classList.contains('active'), true);
  assert.equal(badge.classList.contains('hidden'), false);
  // symuluj 60 klatek po 16 ms w oknie 500 ms -> ~FPS 60 (aktualizacja ~2x/s)
  let t = 0; rafCb && (rafCb(0));
  for (let k = 1; k <= 60; k++) { t = k * (1000 / 60); tNow = t; const cb = rafCb; rafCb = null; if (cb) cb(t); }
  assert.match(badge.textContent, /^FPS \d+$/, 'licznik pokazuje FPS: ' + badge.textContent);
  const n = Number(badge.textContent.split(' ')[1]); assert.ok(n >= 50 && n <= 70, 'FPS ~60 (jest ' + n + ')');
  btn.onclick();
  assert.equal(ctl.isOn(), false);
  assert.equal(storage.getItem('stolarz_fps'), '0');
  assert.equal(badge.classList.contains('hidden'), true);
  if (rafCb) { const cb = rafCb; rafCb = null; cb(t + 16); }
  assert.equal(ctl.isRunning(), false, 'petla zatrzymana po wylaczeniu');
});

test('S735/fps: UI — przelacznik w menu Tryb renderowania, i18n PL/EN, badge w CSS, app.js podpina', () => {
  const H = read('public/index.html');
  const rm = H.slice(H.indexOf('id="render-menu"'), H.indexOf('id="render-menu"') + 9000);
  assert.ok(rm.includes('id="fps-toggle"'), '#fps-toggle w #render-menu');
  assert.ok(rm.indexOf('id="fps-toggle"') < rm.indexOf('id="render-quality-item"'), 'FPS w glownym menu (przed Jakoscia obrazu)');
  assert.ok(rm.includes('data-i18n="fps.label"') && rm.includes('data-i18n="fps.desc"'), 'i18n etykiety FPS');
  assert.match(rm, /<button id="fps-toggle" type="button" class="view-toggle menu-row-toggle" aria-pressed="false">/);
  const i18n = read('public/js/i18n.js');
  assert.ok(i18n.includes("'fps.label': 'FPS', 'fps.desc': 'frame rate counter in the corner'"), 'EN');
  assert.ok(i18n.includes("'fps.label': 'FPS', 'fps.desc': 'licznik klatek w rogu ekranu'"), 'PL');
  const css = read('public/style.css');
  assert.ok(css.includes('.fps-badge { position: fixed; right: 8px; bottom: calc(8px + env(safe-area-inset-bottom, 0px));'), 'badge w rogu (desktop+mobile safe-area)');
  assert.ok(css.includes('.fps-badge.hidden { display: none; }'));
  const app = read('public/app.js');
  assert.ok(app.includes("import { installFpsCounter } from './js/fps-counter.js';") && app.includes('installFpsCounter();'), 'app.js podpina licznik');
});
