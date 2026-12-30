// S470: po zbudowaniu mebla z kreatora (Szybka szafka z płyt) jest stały, wyraźny pasek „Co dalej?”:
// Lista części / Zakupy / Rozkrój / Instrukcja — prowadzą do istniejących widoków Warsztatu (te same przyciski co hub).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as buildNext from '../../public/js/build-next.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const QC = read('public/js/quick-cabinet.js');
const BN = read('public/js/build-next.js');
const CSS = read('public/style.css');
const S470 = CSS.slice(CSS.indexOf('/* === S470:'));
const bar = HTML.slice(HTML.indexOf('id="build-next"'), HTML.indexOf('id="readonly-banner"'));

test('S470 (1): pasek #build-next w index.html — 4 wejścia na istniejące widoki + Zamknij', () => {
  assert.ok(bar.includes('id="build-next"'), 'pasek w DOM');
  assert.match(bar, /class="build-next hidden"/, 'domyślnie ukryty');
  assert.ok(bar.includes('role="region"') && bar.includes('data-i18n-aria-label="bn.aria"'), 'region z etykietą');
  const targets = [...bar.matchAll(/data-bn-target="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(targets, ['btn-bom', 'btn-shop', 'btn-cut-menu', 'btn-assembly-menu'], 'kolejność: Lista części, Zakupy, Rozkrój, Instrukcja');
  for (const id of ['bn-bom', 'bn-shop', 'bn-cut', 'bn-assembly', 'bn-close']) assert.ok(bar.includes('id="' + id + '"'), 'przycisk ' + id);
  for (const t of targets) assert.ok(HTML.includes('id="' + t + '"'), 'cel istnieje w DOM: ' + t);
  assert.ok(bar.includes('data-i18n="btn.bom"') && bar.includes('data-i18n="shop.btn"') && bar.includes('data-i18n="btn.cutMenu"') && bar.includes('data-i18n="btn.assemblyMenu"'), 'etykiety z istniejących kluczy i18n');
});

test('S470 (2): bez duplikowania ścieżek — te same cele co kafle hubu Warsztatu', () => {
  for (const t of ['btn-bom', 'btn-shop', 'btn-cut-menu', 'btn-assembly-menu']) {
    assert.ok(HTML.includes('data-ws-open="' + t + '"'), 'hub Warsztatu już otwiera ' + t);
  }
  assert.ok(!/overlay-/.test(BN), 'moduł nie tworzy nowych okien (tylko klika istniejące przyciski)');
  assert.ok(APP.includes("const buildNext = initBuildNext({ $ });"), 'inicjalizacja w app.js');
  assert.ok(APP.includes("import { initBuildNext } from './js/build-next.js';"), 'import w app.js');
});

test('S470 (3): kreator woła afterBuild, app.js pokazuje pasek po zbudowaniu', () => {
  const iHook = QC.indexOf('if (typeof c.afterBuild === \'function\') c.afterBuild(');
  const iReturn = QC.indexOf('return { gid, elements: built.elements', iHook);
  assert.ok(iHook > 0, 'addQuickCabinet woła c.afterBuild');
  assert.ok(iReturn > iHook, 'afterBuild po dodaniu do projektu (przed return)');
  assert.ok(APP.includes('afterBuild: () => buildNext.show()'), 'app.js przekazuje show() do kreatora');
});

test('S470 (4): logika paska — show/hide, klik w przycisk odpala cel, X zamyka', () => {
  const makeEl = (id) => {
    const classes = new Set(id === 'build-next' ? ['build-next', 'hidden'] : []);
    const attrs = {};
    const handlers = [];
    return {
      id, handlers,
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c), toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); } },
      setAttribute: (k, v) => { attrs[k] = String(v); },
      getAttribute: (k) => attrs[k] || null,
      addEventListener: (type, fn) => { handlers.push({ type, fn }); },
      click: function () { this.clicks = (this.clicks || 0) + 1; }
    };
  };
  const els = { 'build-next': makeEl('build-next'), 'btn-bom': makeEl('btn-bom'), 'btn-shop': makeEl('btn-shop'), 'btn-cut-menu': makeEl('btn-cut-menu'), 'btn-assembly-menu': makeEl('btn-assembly-menu') };
  const body = makeEl('body');
  const fakeDoc = { body, getElementById: (id) => els[id] || null };
  const ctrl = buildNext.initBuildNext({ $: (id) => els[id] || null, doc: fakeDoc });
  assert.equal(ctrl.visible(), false, 'start: ukryty');
  ctrl.show();
  assert.equal(ctrl.visible(), true, 'po show widoczny');
  assert.equal(els['build-next'].getAttribute('aria-hidden'), 'false');
  assert.ok(body.classList.contains('build-next-on'));
  const clickHandler = els['build-next'].handlers.find((h) => h.type === 'click').fn;
  for (const target of ['btn-bom', 'btn-shop', 'btn-cut-menu', 'btn-assembly-menu']) {
    const fakeBtn = { closest: (sel) => (sel === '[data-bn-target]' ? { getAttribute: () => target } : null) };
    clickHandler({ target: fakeBtn });
  }
  assert.equal(els['btn-bom'].clicks, 1, 'Lista części → #btn-bom');
  assert.equal(els['btn-shop'].clicks, 1, 'Zakupy → #btn-shop');
  assert.equal(els['btn-cut-menu'].clicks, 1, 'Rozkrój → #btn-cut-menu');
  assert.equal(els['btn-assembly-menu'].clicks, 1, 'Instrukcja → #btn-assembly-menu');
  clickHandler({ target: { closest: (sel) => (sel === '#bn-close' ? {} : null) } });
  assert.equal(ctrl.visible(), false, 'X zamyka pasek');
  assert.equal(body.classList.contains('build-next-on'), false);
  // brak paska w DOM → bezpieczny fallback
  const none = buildNext.initBuildNext({ $: () => null, doc: fakeDoc });
  assert.equal(none.visible(), false);
  assert.equal(buildNext.BUILD_NEXT_TARGETS.length, 4);
  assert.equal(buildNext.BUILD_NEXT_TARGETS[0].target, 'btn-bom');
});

test('S470 (5): i18n PL/EN paska + parytet', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  i18n.setLang('pl');
  assert.equal(i18n.t('bn.title'), 'Mebel gotowy — co dalej?');
  assert.equal(i18n.t('bn.close'), 'Zamknij');
  assert.equal(i18n.t('btn.bom'), 'Lista części');
  assert.equal(i18n.t('shop.btn'), 'Lista zakupów');
  assert.equal(i18n.t('btn.cutMenu'), 'Rozkrój');
  assert.equal(i18n.t('btn.assemblyMenu'), 'Instrukcja składania');
  i18n.setLang('en');
  assert.equal(i18n.t('bn.title'), 'Furniture ready — what next?');
  assert.equal(i18n.t('bn.close'), 'Close');
  assert.equal(i18n.t('btn.bom'), 'Parts list');
  assert.equal(i18n.t('shop.btn'), 'Shopping list');
  assert.equal(i18n.t('btn.cutMenu'), 'Cutting');
  assert.equal(i18n.t('btn.assemblyMenu'), 'Assembly instructions');
  i18n.setLang('pl');
});

test('S470 (6): CSS paska — nad dołem ekranu, pod oknami (z-index < 50), 44 px, na telefonie siatka 2x2', () => {
  assert.ok(S470.length > 300, 'blok S470 w style.css');
  const base = S470.slice(S470.indexOf('.build-next {'), S470.indexOf('.build-next.hidden'));
  assert.match(base, /position:\s*fixed/);
  const zm = base.match(/z-index:\s*(\d+)/);
  assert.ok(zm && Number(zm[1]) < 50, 'z-index pod overlayami (50), jest ' + (zm && zm[1]));
  assert.match(S470, /\.build-next\.hidden \{ display:\s*none; \}/, 'ukrywanie');
  assert.match(S470, /\.build-next \.bn-btn \{[^}]*min-height:\s*44px/, 'przyciski >= 44 px');
  assert.match(S470, /\.build-next \.bn-close \{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/, 'X >= 44 px');
  assert.match(S470, /@media \(max-width: 820px\)/, 'reguły mobilne');
  assert.match(S470, /\.build-next \.bn-actions \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/, 'na telefonie 2x2');
  // tylko @media na najwyższym poziomie bloku (testy S168/S171/S245/S398 skanują ogon style.css)
  const noBraces = S470.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie S470');
});
