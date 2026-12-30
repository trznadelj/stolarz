// S251: pelny ekran na telefonie + przycisk Wstecz nie wychodzi ze Stolarza.
// Test szybki (bez przegladarki): manifest, kontroler pelnego ekranu (mock), straznik Wstecz (popstate), rejestr warstw, statycznie HTML/CSS/JS.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as navBack from '../../public/js/nav-back.js';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();
const MANIFEST = JSON.parse(read('public/manifest.json'));
const s251Start = CSS.indexOf('S251: pelny ekran');
const S251 = s251Start >= 0 ? CSS.slice(s251Start) : '';

function makeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), dump: () => Object.fromEntries(m) };
}
function makeHist() {
  return {
    pushStateCalls: [], backCalls: 0,
    pushState(state, title, url) { this.pushStateCalls.push({ state, title, url }); },
    back() { this.backCalls++; }
  };
}
function makeWin(extra = {}) {
  const listeners = {};
  return Object.assign({
    location: { href: 'https://stolarz.app/' },
    navigator: {},
    matchMedia: () => ({ matches: false }),
    addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); },
    removeEventListener(t, f) { listeners[t] = (listeners[t] || []).filter((x) => x !== f); },
    fire(t, ev) { (listeners[t] || []).slice().forEach((f) => f(ev || {})); }
  }, extra);
}
function makeFullscreenDoc(opts = {}) {
  const doc = {
    fullscreenElement: null,
    listeners: {},
    addEventListener(t, f) { (doc.listeners[t] = doc.listeners[t] || []).push(f); },
    fire(t) { (doc.listeners[t] || []).slice().forEach((f) => f()); },
    exitFullscreen() { doc.fullscreenElement = null; return Promise.resolve(); }
  };
  doc.documentElement = {
    requestFullscreen() {
      if (opts.reject) return Promise.reject(new Error('denied'));
      doc.fullscreenElement = doc.documentElement;
      return Promise.resolve();
    }
  };
  return doc;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test('S251: manifest — display fullscreen + display_override [fullscreen, standalone], poprawny JSON', () => {
  assert.ok(MANIFEST && typeof MANIFEST === 'object', 'manifest to obiekt');
  assert.equal(MANIFEST.display, 'fullscreen');
  assert.deepEqual(MANIFEST.display_override, ['fullscreen', 'standalone']);
  assert.equal(MANIFEST.start_url, './');
  assert.ok(Array.isArray(MANIFEST.icons) && MANIFEST.icons.length >= 2);
});

test('S251: isStandalone — display-mode standalone/fullscreen oraz iOS navigator.standalone', () => {
  assert.equal(navBack.isStandalone({ matchMedia: (q) => ({ matches: q.includes('standalone') }), navigator: {} }), true);
  assert.equal(navBack.isStandalone({ matchMedia: (q) => ({ matches: q.includes('fullscreen') }), navigator: {} }), true);
  assert.equal(navBack.isStandalone({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } }), true, 'iOS');
  assert.equal(navBack.isStandalone({ matchMedia: () => ({ matches: false }), navigator: {} }), false, 'zwykla karta');
  assert.equal(navBack.isStandalone(null), false);
});

test('S251: przycisk pelnego ekranu wywoluje requestFullscreen (mock) i zapamietuje wybor', async () => {
  const doc = makeFullscreenDoc();
  const storage = makeStorage();
  const states = [];
  const hints = [];
  const ctrl = navBack.createFullscreenController({
    win: makeWin(), doc, el: doc.documentElement, storage,
    onState: (on) => states.push(on), onHint: (m) => hints.push(m)
  });
  const btn = { listeners: {}, addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); } };
  ctrl.bind(btn);
  assert.equal(ctrl.supported(), true);
  btn.listeners.click[0]({ preventDefault() {} });
  await tick();
  assert.equal(doc.fullscreenElement, doc.documentElement, 'requestFullscreen wywolane');
  assert.equal(storage.getItem('stolarz_fullscreen'), '1', 'wybor zapamietany');
  assert.equal(states[states.length - 1], true, 'onState(true)');
  // drugie klikniecie = wyjscie z pelnego ekranu
  btn.listeners.click[0]({ preventDefault() {} });
  await tick();
  assert.equal(doc.fullscreenElement, null, 'exitFullscreen wywolane');
  assert.equal(storage.getItem('stolarz_fullscreen'), '0', 'wyjscie zapamietane');
  assert.equal(states[states.length - 1], false);
  assert.equal(hints.length, 0);
});

test('S251: brak API (iOS Safari) — nie blokuje, pokazuje podpowiedz; webkitRequestFullscreen dziala', async () => {
  const storage = makeStorage();
  const hints = [];
  const ctrl = navBack.createFullscreenController({
    win: makeWin(), doc: { documentElement: {} }, el: { }, storage, onHint: (m) => hints.push(m)
  });
  assert.equal(ctrl.supported(), false);
  const ok = await ctrl.toggle();
  assert.equal(ok, false);
  assert.equal(hints.length, 1, 'podpowiedz o ekranie glownym');
  assert.match(hints[0], /ekranu głównego|Home Screen/);
  // prefiks WebKit
  let called = 0;
  const webkitEl = { webkitRequestFullscreen() { called++; } };
  assert.equal(await navBack.requestFullscreen(webkitEl), true);
  assert.equal(called, 1);
});

test('S251: restore() — zapamietany pelny ekran probuje od razu, a po odmowie wlacza sie na pierwszym tapnieciu', async () => {
  const storage = makeStorage();
  storage.setItem('stolarz_fullscreen', '1');
  const doc = makeFullscreenDoc({ reject: true });
  const gesture = { listeners: {}, addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); } };
  const ctrl = navBack.createFullscreenController({ win: makeWin(), doc, el: doc.documentElement, storage, gestureTarget: gesture });
  ctrl.restore();
  await tick();
  assert.equal(doc.fullscreenElement, null, 'bez gestu sie nie udalo');
  assert.ok(gesture.listeners.pointerdown && gesture.listeners.pointerdown.length > 0, 'uzbrojone auto-fullscreen');
  // symuluj gest na canvas (juz nie odmawia)
  doc.documentElement.requestFullscreen = function () { doc.fullscreenElement = doc.documentElement; return Promise.resolve(); };
  gesture.listeners.pointerdown[0]();
  await tick();
  assert.equal(doc.fullscreenElement, doc.documentElement, 'pelny ekran po pierwszym tapniecu');
});

test('S251: Back zamyka najwyzsza warstwe (rejestr) i nie wychodzi ze strony', () => {
  const win = makeWin();
  const hist = makeHist();
  const toasts = [];
  const guard = navBack.createBackGuard({ win, history: hist, location: win.location, standalone: false, onToast: (m) => toasts.push(m), now: () => 1000 });
  let overlayOpen = true;
  let menuOpen = true;
  const closed = [];
  guard.registerLayer({ name: 'menu', open: () => menuOpen, close: () => { menuOpen = false; closed.push('menu'); return true; } });
  guard.registerLayer({ name: 'overlay', open: () => overlayOpen, close: () => { overlayOpen = false; closed.push('overlay'); return true; } });
  guard.start();
  assert.equal(hist.pushStateCalls.length, 1, 'pushState na starcie');
  assert.deepEqual(hist.pushStateCalls[0].state, { stolarz: 'root' });
  guard.handlePop();
  assert.deepEqual(closed, ['overlay'], 'najwyzsza warstwa (ostatnio zarejestrowana) zamknieta');
  assert.equal(overlayOpen, false);
  assert.equal(menuOpen, true);
  assert.equal(hist.pushStateCalls.length, 2, 'pushState z powrotem');
  assert.equal(hist.backCalls, 0, 'nie wychodzi');
  assert.equal(toasts.length, 0, 'bez toastu gdy zamknieto warstwe');
  guard.handlePop();
  assert.deepEqual(closed, ['overlay', 'menu']);
  assert.equal(toasts.length, 0);
  guard.handlePop(); // widok glowny
  assert.equal(toasts.length, 1, 'toast o podwojnym Wstecz');
  assert.equal(toasts[0], 'Naciśnij Wstecz jeszcze raz, aby wyjść');
  assert.equal(hist.backCalls, 0);
});

test('S251: podwojny Back w ciagu 2 s pozwala wyjsc; po dluzszej przerwie znowu toast', () => {
  const win = makeWin();
  const hist = makeHist();
  const toasts = [];
  let t = 10000;
  const guard = navBack.createBackGuard({ win, history: hist, location: win.location, standalone: false, onToast: (m) => toasts.push(m), now: () => t, doubleMs: 2000 });
  guard.start();
  guard.handlePop();
  assert.equal(toasts.length, 1);
  assert.equal(hist.backCalls, 0);
  t += 5000; // za pozno
  guard.handlePop();
  assert.equal(toasts.length, 2, 'po 5 s znowu podpowiedz');
  assert.equal(hist.backCalls, 0);
  t += 1500; // w ciagu 2 s
  guard.handlePop();
  assert.equal(hist.backCalls, 1, 'drugie Wstecz pozwala wyjsc');
  assert.equal(toasts.length, 2, 'bez dodatkowego toastu');
});

test('S251: PWA standalone — Wstecz zamyka warstwy, w widoku glownym nic nie robi', () => {
  const win = makeWin();
  const hist = makeHist();
  const toasts = [];
  let overlayOpen = true;
  const guard = navBack.createBackGuard({ win, history: hist, location: win.location, standalone: true, onToast: (m) => toasts.push(m) });
  guard.registerLayer({ name: 'overlay', open: () => overlayOpen, close: () => { overlayOpen = false; return true; } });
  guard.start();
  assert.equal(hist.pushStateCalls.length, 0, 'brak pushState w PWA');
  guard.handlePop();
  assert.equal(overlayOpen, false, 'overlay zamkniety');
  assert.equal(hist.pushStateCalls.length, 0);
  guard.handlePop();
  assert.equal(toasts.length, 0, 'bez toastu w PWA');
  assert.equal(hist.backCalls, 0, 'nie wywoluje history.back');
});

test('S251: rejestracja warstw — closeTopLayer pomija zamkniete, unregister dziala', () => {
  const guard = navBack.createBackGuard({ win: makeWin(), history: makeHist(), standalone: false });
  const log = [];
  let a = false, b = true;
  const offA = guard.registerLayer({ name: 'a', open: () => a, close: () => { log.push('a'); return true; } });
  guard.registerLayer({ name: 'b', open: () => b, close: () => { log.push('b'); b = false; return true; } });
  assert.equal(guard.layers().length, 2);
  assert.equal(guard.closeTopLayer(), true);
  assert.deepEqual(log, ['b'], 'pomija zamknieta warstwe a');
  assert.equal(guard.closeTopLayer(), false, 'brak otwartych warstw');
  offA();
  assert.equal(guard.layers().length, 1, 'unregister');
  // warstwa ktora zwraca false nie blokuje kolejnych
  guard.registerLayer({ name: 'refuse', open: () => true, close: () => false });
  let c = true;
  guard.registerLayer({ name: 'c', open: () => c, close: () => { c = false; log.push('c'); return true; } });
  assert.equal(guard.closeTopLayer(), true);
  assert.deepEqual(log, ['b', 'c']);
});

test('S251: HTML — przelacznik "Pelny ekran" w menu (...) i na ekranie startowym', () => {
  const moreStart = HTML.indexOf('id="mobile-more"');
  const moreEnd = HTML.indexOf('</div>\n</div>', HTML.indexOf('id="mobile-more-body"'));
  const moreHtml = HTML.slice(moreStart, moreEnd > 0 ? moreEnd : moreStart + 4000);
  assert.ok(moreHtml.includes('id="btn-fullscreen"'), 'przycisk w menu ...');
  assert.ok(moreHtml.includes('data-i18n="fs.label"'), 'etykieta i18n');
  assert.match(moreHtml, /id="btn-fullscreen-lbl"/);
  const introStart = HTML.indexOf('id="overlay-intro"');
  const introEnd = HTML.indexOf('id="overlay-projects"');
  const introHtml = HTML.slice(introStart, introEnd);
  assert.ok(introHtml.includes('id="btn-fullscreen-intro"'), 'przelacznik na ekranie startowym');
  assert.ok(introHtml.includes('aria-pressed="false"'), 'stan przelacznika');
  assert.ok(introHtml.includes('class="fs-toggle"'));
  assert.ok(!/orientation\.lock/.test(APP + HTML), 'orientacja zostaje wolna');
});

test('S251: i18n — klucze pelnego ekranu i Wstecz po polsku i angielsku', () => {
  assert.equal(i18n.tIn('fs.label', 'pl'), 'Pełny ekran');
  assert.equal(i18n.tIn('fs.label', 'en'), 'Full screen');
  assert.equal(i18n.tIn('fs.exit', 'pl'), 'Wyjdź z pełnego ekranu');
  assert.match(i18n.tIn('fs.backHint', 'pl'), /Wstecz jeszcze raz/);
  assert.match(i18n.tIn('fs.backHint', 'en'), /Back again/);
  assert.match(i18n.tIn('fs.unsupported', 'pl'), /ekranu głównego/);
  assert.ok(i18n.tIn('fs.unsupported', 'en').length > 10);
});

test('S251: app.js — integracja navBack (import, kontroler, straznik, warstwy), CSS zbalansowany', () => {
  assert.ok(APP.includes("import * as navBack from './js/nav-back.js';"), 'import modulu');
  assert.ok(APP.includes('navBack.createFullscreenController('), 'kontroler pelnego ekranu');
  assert.ok(APP.includes("fsController.bind($('btn-fullscreen'))"));
  assert.ok(APP.includes("fsController.bind($('btn-fullscreen-intro'))"));
  assert.ok(APP.includes('fsController.restore()'));
  assert.ok(APP.includes('navBack.createBackGuard('), 'straznik Wstecz');
  assert.ok(APP.includes('backGuard.start()'));
  for (const layer of ["name: 'presentation-mode'", "name: 'mobile-more'", "name: 'file-menu'", "name: 'overlays'", "name: 'active-tool'", "name: 'side-panels'"]) {
    assert.ok(APP.includes(layer), 'warstwa ' + layer);
  }
  assert.ok(/matchMedia/.test(read('public/js/nav-back.js')), 'detekcja display-mode');
  assert.ok(s251Start > 0, 'blok CSS S251');
  let depth = 0;
  for (const ch of S251) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy');
  assert.match(S251, /\.fs-toggle/);
  assert.match(S251, /#btn-fullscreen/);
});
