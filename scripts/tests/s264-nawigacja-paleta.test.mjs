// S264: paleta "Nawigacja" w belce zamiast przyciskow obracania #view-rot-left/right.
// Paleta (#nav-wrap / #nav-btn / #nav-menu): Obróć w lewo/prawo (tap = 15°, przytrzymanie = dalej),
// separator, tryb nawigacji Orbita/Chodzenie (tylko Prezentacja; to samo co pill #pres-nav / __presNavSet).
// Test statyczny: HTML/CSS/JS + i18n; brak przeglądarki (szybki). Zrzuty i klikanie: s264-*-browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();
const topbarHtml = HTML.slice(HTML.indexOf('<header id="topbar">'), HTML.indexOf('</header>'));
const navHtml = topbarHtml.slice(topbarHtml.indexOf('id="nav-wrap"'), topbarHtml.indexOf('id="view-rot-right"'));
const s264Start = CSS.indexOf('/* === S264: paleta');
const s249Start = CSS.indexOf('/* S249: TRYB TELEWIZORA', s264Start);
const S264 = s264Start >= 0 ? CSS.slice(s264Start, s249Start > s264Start ? s249Start : CSS.length) : '';

test('S264: paleta Nawigacja jest w belce - przycisk + menu z pozycjami obrotu i trybu', () => {
  assert.ok(topbarHtml.includes('id="nav-wrap"'), 'nav-wrap w topbarze');
  assert.match(topbarHtml, /id="nav-btn"[^>]*aria-haspopup="true"[^>]*aria-expanded="false"/, 'przycisk palety z aria');
  assert.ok(topbarHtml.includes('data-i18n="nav.label"'), 'podpis Nawigacja tlumaczony');
  assert.ok(topbarHtml.includes('id="nav-menu"') && topbarHtml.includes('role="menu"'), 'menu palety');
  for (const id of ['nav-rot-left', 'nav-rot-right', 'nav-orbit', 'nav-walk']) {
    assert.ok(navHtml.includes('id="' + id + '"'), 'pozycja ' + id + ' w palecie');
  }
  assert.equal((navHtml.match(/id="nav-rot-left"/g) || []).length, 1, 'jeden obrot w lewo');
  assert.equal((navHtml.match(/id="nav-rot-right"/g) || []).length, 1, 'jeden obrot w prawo');
  assert.ok(navHtml.includes('class="file-sep'), 'separator w palecie');
  assert.ok(navHtml.includes('data-nav-mode="orbit"') && navHtml.includes('data-nav-mode="walk"'), 'tryby nawigacji w palecie');
  assert.ok(navHtml.includes('data-i18n="presnav.orbit"') && navHtml.includes('data-i18n="presnav.walk"'), 'te same etykiety co pill');
  assert.ok(navHtml.includes('nav-pres-only'), 'pozycje trybu oznaczone jako tylko-Prezentacja');
  // paleta po Widoku/renderze (kolejnosc S184/S254 bez zmian), przed ukrytym view-rot-right
  assert.ok(topbarHtml.indexOf('id="nav-wrap"') > topbarHtml.indexOf('id="render-wrap"'), 'paleta po render-wrap');
  assert.ok(topbarHtml.indexOf('id="nav-wrap"') < topbarHtml.indexOf('id="view-rot-right"'), 'paleta przed view-rot-right');
});

test('S264: przyciski obracania znikaja z belki (ukryte globalnie), zostaja w DOM dla zgodnosci', () => {
  assert.match(CSS, /#view-rot-left, #view-rot-right, \.view-rot-btn \{ display:\s*none !important; \}/, 'globalnie ukryte przyciski obracania');
  assert.ok(HTML.includes('id="view-rot-left"') && HTML.includes('id="view-rot-right"'), 'stare wezly zostaja w DOM');
  // w Prezentacji paleta jest widoczna (tryb chodzenia), a stare przyciski nadal na liscie ukrywanych
  const presHide = APP.match(/presentation:\s*\[([^\]]*)\]/);
  assert.ok(presHide, 'MODE_TOOLBAR_HIDE.presentation');
  assert.match(presHide[1], /'view-rot-left'/, 'Prezentacja ukrywa view-rot-left');
  assert.ok(!presHide[1].includes("'nav-wrap'"), 'Prezentacja pokazuje palete (tryb chodzenia)');
  const planHide = APP.match(/plan:\s*\[([^\]]*)\]/);
  assert.ok(planHide && planHide[1].includes("'nav-wrap'"), 'Rzut ukrywa palete (jak obrot)');
  assert.match(APP, /'render-wrap', 'nav-wrap', 'btn-xray'[^\n]*'view-rot-left', 'view-rot-right'[^\n]*assist-wrap/, 'reset widocznosci przywraca palete i stare przyciski (kolejnosc S184 zachowana)');
});

test('S264: JS - obrot w palecie (tap 15°, przytrzymanie = dalej) i przelaczanie Orbita/Chodzenie', () => {
  assert.ok(APP.includes("bindViewRotateButton($('nav-rot-left'), -1);"), 'obrot w lewo w palecie');
  assert.ok(APP.includes("bindViewRotateButton($('nav-rot-right'), 1);"), 'obrot w prawo w palecie');
  assert.ok(APP.includes('scene.rotateView(dir * 15)'), 'tap obraca o 15° (jak wczesniej)');
  assert.ok(APP.includes("scene.rotateView(dir * 90 * (dt / 1000))"), 'przytrzymanie obraca dalej');
  assert.ok(APP.includes("const navBtnEl = $('nav-btn'), navMenuEl = $('nav-menu')"), 'JS wiaze palete');
  assert.ok(APP.includes("e.target.closest('#nav-menu')") && APP.includes("e.target.closest('#nav-btn')"), 'zamykanie poza paleta');
  assert.ok(APP.includes("nm.querySelectorAll('.nav-pres-only').forEach((el) => el.classList.toggle('hidden', !inPres));"), 'tryb chodzenia widoczny tylko w Prezentacji');
  assert.ok(APP.includes("nm.querySelectorAll('[data-nav-mode]').forEach((b) => {"), 'synchronizacja aktywnych pozycji trybu');
  assert.ok(APP.includes("const m = e.target.closest && e.target.closest('[data-nav-mode]');"), 'klik trybu w palecie');
  assert.ok(APP.includes('setPresNavMode(m.dataset.navMode);'), 'paleta uzywa tego samego __presNavSet/setPresNavMode co pill S250');
  assert.ok(APP.includes("window.__presNavSet = (m) => setPresNavMode(m);"), 'skrot S250 nadal dziala');
  assert.ok(HTML.includes('id="pres-nav"'), 'pill #pres-nav zostaje w DOM (mobile Prezentacja, S250)');
  // skroty klawiatury bez zmian
  assert.ok(APP.includes("if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')"), 'strzalki obracaja widok');
  assert.ok(APP.includes("e.preventDefault(); if (window.__presNavSet) window.__presNavSet(scene.isWalking() ? 'orbit' : 'walk'); return;"), 'skrot V nadal przelacza chodzenie');
});

test('S264: CSS mobilny - paleta w pasku nie przelewa sie, menu jako panel na dole', () => {
  assert.ok(s264Start > 0, 'blok S264 w style.css');
  assert.ok(S264.length > 700, 'blok S264 ma reguly');
  assert.match(S264.slice(0, S264.indexOf('{')), /@media/, 'blok w media queries');
  let depth = 0;
  for (const ch of S264) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy');
  const tops = S264.split('\n').filter((l) => /^[^ @\/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'tylko @media na najwyzszym poziomie');
  assert.match(S264, /#topbar #nav-wrap \{ display: block !important; order: 22; flex: none; position: relative; \}/, 'paleta w rzedzie 1 paska (order 22 obok render 21)');
  assert.match(S264, /#nav-wrap > #nav-btn \{ width: var\(--tap\) !important; height: var\(--tap\) !important; padding: 0 !important; \}/, 'tap 44 px, sama ikona');
  assert.match(S264, /#nav-label \{ display: none !important; \}/, 'etykieta ukryta na telefonie');
  assert.match(S264, /#nav-wrap \.file-menu-items \{ position: fixed; left: 8px; right: 8px; top: auto; bottom: calc\(8px \+ env\(safe-area-inset-bottom\)\); width: auto; min-width: 0; max-width: none; max-height: 72dvh; overflow-y: auto; z-index: 95; box-shadow: 0 -8px 30px rgba\(0, 0, 0, \.6\); \}/, 'menu jako panel na dole');
  assert.match(S264, /#nav-wrap \.file-menu-items > button \{ min-height: var\(--tap\); padding: 9px 12px; font-size: 15px; \}/, 'pozycje >= 44 px');
  assert.match(S264, /body\.mode-presentation #nav-wrap \{ order: 3; \}/, 'Prezentacja: paleta po prawej obok Widoku');
  assert.match(S264, /#topbar\.name-editing #nav-wrap \{ display: none !important; \}/, 'edycja nazwy chowa palete');
  // desktop: przycisk z ikona i etykieta; pill #pres-nav ukryty, bo tryb nawigacji jest w palecie
  assert.match(CSS, /#nav-btn \{ width: 72px; height: 46px;/, 'desktopowy przycisk palety');
  assert.match(CSS, /#nav-wrap \.file-menu-items \{ min-width: 210px; \}/, 'czytelne menu na desktopie');
  assert.match(S264, /@media \(min-width: 821px\) \{\s*body:not\(\.tv-mode\) \.pres-nav \{ display: none !important; \}\s*\}/, 'desktop: pill ukryty (brak nakladania na palete); mobile zostaje');
});

test('S264: i18n PL/EN - etykiety palety, tryby i parytet', () => {
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  const keys = ['nav.label', 'nav.title', 'nav.rotate', 'nav.rotLeft', 'nav.rotRight', 'nav.rotLeftSub', 'nav.rotRightSub', 'nav.mode', 'nav.orbitSub', 'nav.walkSub', 'presnav.orbit', 'presnav.walk'];
  for (const k of keys) {
    i18n.setLang('pl'); const pl = i18n.t(k);
    i18n.setLang('en'); const en = i18n.t(k);
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
    assert.notEqual(pl, en, k + ': PL i EN rozne');
  }
  i18n.setLang('pl');
  assert.equal(i18n.t('nav.label'), 'Nawigacja');
  assert.equal(i18n.t('nav.rotLeft'), 'Obróć w lewo');
  assert.equal(i18n.t('nav.rotRight'), 'Obróć w prawo');
  assert.equal(i18n.t('presnav.orbit'), 'Orbita');
  assert.equal(i18n.t('presnav.walk'), 'Chodzenie');
  i18n.setLang('en');
  assert.equal(i18n.t('nav.label'), 'Navigation');
  assert.equal(i18n.t('presnav.orbit'), 'Orbit');
  assert.equal(i18n.t('presnav.walk'), 'Walk');
  i18n.setLang('pl');
});
