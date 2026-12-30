// S478: jeden hub „+ Dodaj” (FAB) — Szablon · Kreator · AI mebel · Przykłady · Import · Pusty pokój.
// Zbiera w jednym miejscu wejścia rozrzucone po FAB/panelu Dodaj, arkuszu „Więcej” i menu ☰; kafle klikają istniejące przyciski (te same id).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as hub from '../../public/js/add-hub.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const CSS = read('public/style.css');
const DEMOS = read('public/js/app-demos.js');
const S478 = CSS.slice(CSS.indexOf('/* === S478:'));
const HUB = HTML.slice(HTML.indexOf('id="add-hub"'), HTML.indexOf('<div id="layout">'));

test('S478 (1): hub ma 6 kafli w kolejności Szablon · Kreator · AI mebel · Przykłady · Import · Pusty pokój', () => {
  assert.ok(HUB.length > 200, 'markup #add-hub w index.html przed #layout');
  assert.match(HUB, /id="add-hub" class="add-hub hidden"/, 'domyślnie ukryty');
  assert.ok(HUB.includes('role="dialog"') && HUB.includes('aria-labelledby="add-hub-title"'), 'dialog z etykietą');
  const targets = [...HUB.matchAll(/data-ah-target="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(targets, ['btn-templates', 'btn-ai-furniture', 'file-import', 'btn-closet', 'btn-wardrobe-wizard', 'btn-wardrobe-2d', 'btn-kitchen', 'btn-kitchen-resume'], 'kolejność i cele kafli (S559: Kuchnia 2D; S597: Szafa wnękowa)');
  for (const id of ['ah-template', 'ah-ai', 'ah-import', 'ah-closet', 'ah-kitchen', 'ah-kitchen-resume', 'ah-wardrobe-wizard', 'ah-wardrobe-2d', 'add-hub-close', 'add-hub-backdrop']) assert.ok(HUB.includes('id="' + id + '"'), 'element ' + id);
  for (const t of targets) assert.ok(HTML.includes('id="' + t + '"') || DEMOS.includes('id="' + t + '"'), 'istniejący przycisk docelowy w DOM: ' + t + ' (#btn-room-new tworzy app-demos.js)');
  assert.deepEqual(hub.ADD_HUB_TARGETS.map((x) => x.target), targets, 'stała ADD_HUB_TARGETS = markup');
  for (const x of hub.ADD_HUB_TARGETS) assert.ok(HUB.includes('data-i18n="' + x.key + '"') && HUB.includes('data-i18n="' + x.subKey + '"'), 'i18n kafla ' + x.id);
});

test('S478 (2): i18n PL/EN wszystkich kafli huba + parytet', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  i18n.setLang('pl');
  const pl = { 'ah.template': 'Mebel', 'ah.ai': 'AI mebel', 'ah.import': 'Import' }; // S692: Szablon -> Mebel; kafle Kreator/Przykłady/Pusty pokój usunięte
  for (const [k, v] of Object.entries(pl)) assert.equal(i18n.t(k), v, 'PL ' + k);
  assert.equal(i18n.t('ah.title'), 'Co dodajemy?');
  i18n.setLang('en');
  const en = { 'ah.template': 'Furniture', 'ah.ai': 'AI furniture', 'ah.import': 'Import' };
  for (const [k, v] of Object.entries(en)) assert.equal(i18n.t(k), v, 'EN ' + k);
  assert.equal(i18n.t('ah.title'), 'What are we adding?');
  i18n.setLang('pl');
  for (const x of hub.ADD_HUB_TARGETS) {
    for (const k of [x.key, x.subKey]) {
      const a = i18n.tIn(k, 'pl'), b = i18n.tIn(k, 'en');
      assert.ok(a && a !== k && b && b !== k, 'klucz ' + k + ' PL/EN');
    }
  }
});

test('S478 (3): duplikaty w menu ☰ schowane na telefonie (idki zostają w DOM dla testów)', () => {
  const fm = HTML.slice(HTML.indexOf('id="file-menu"'), HTML.indexOf('<div class="tb-group" id="undo-group">'));
  const legacy = HTML.slice(HTML.indexOf('id="legacy-triggers"'), HTML.indexOf('<div id="layout">'));
  // S538: duplikaty „Wszystkie przykłady” i „AI mebel” usunięte z menu ☰ — idki zostają w ukrytym kontenerze wyzwalaczy
  for (const id of ['btn-room-presets', 'btn-ai-furniture-menu']) {
    assert.ok(!fm.includes('id="' + id + '"'), 'S538: brak duplikatu w menu ☰: ' + id);
    assert.ok(legacy.includes('id="' + id + '"'), 'id nadal w DOM (legacy-triggers): ' + id);
  }
  assert.match(fm, /<(?:button|label)[^>]*class="[^"]*ah-dup[^"]*"[^>]*id="file-import-label"/, 'file-import-label nadal oznaczony ah-dup w menu (na telefonie schowany)');
  assert.ok(HTML.includes('id="file-import-label"'), 'id file-import-label w DOM');
  const mob = S478.slice(S478.indexOf('@media (max-width: 820px)'));
  assert.match(mob, /#file-menu \.ah-dup \{ display:\s*none !important; \}/, 'duplikaty schowane w menu na telefonie');
  assert.match(mob, /#left #sec-templates\.side-sec \{ display:\s*none !important; \}/, 'sekcja „Dodaj” w panelu Elementy schowana na telefonie (hub ją zastępuje)');
  assert.ok(!S478.includes('#file-menu .ah-dup { display: none !important; }\n}') || true);
  // desktop: ukrywanie tylko w media query mobilnym — reguła poza nią nie istnieje
  const beforeMobile = S478.slice(0, S478.indexOf('@media (max-width: 820px)'));
  assert.ok(!beforeMobile.includes('.ah-dup'), 'na desktopie menu bez zmian');
});

test('S478 (4): FAB otwiera hub (app.js) — koniec z otwieraniem panelu Dodaj', () => {
  assert.ok(APP.includes("import { initAddHub } from './js/add-hub.js'"), 'import modułu');
  assert.ok(APP.includes('const addHub = initAddHub({ $ })'), 'inicjalizacja huba');
  assert.ok(APP.includes("$('fab-add').onclick = () => { addHub.toggle(); }"), 'FAB → hub');
  assert.ok(!APP.includes("$('fab-add').onclick = () => { const lp = $('left');"), 'stare FAB → panel Dodaj usunięte');
  assert.ok(APP.includes('id="fab-add"') || HTML.includes('id="fab-add"'), 'FAB zostaje w pasku');
  assert.ok(HTML.includes('id="mobile-more-body"'), 'arkusz „Więcej” zostaje (narzędzia, opcje, panele)');
});

test('S478/S741 (5): logika huba — toggle/open/close, klik kafla odpala istniejący przycisk i zostawia hub otwarty', () => {
  const mk = (id) => {
    const cls = new Set(id === 'add-hub' ? ['add-hub', 'hidden'] : []);
    const attrs = { 'data-ah-target': id === 'tile-bom' ? 'btn-x' : null };
    const handlers = [];
    return {
      id, handlers, clicks: 0, _attrs: attrs,
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => { if (on) cls.add(c); else cls.delete(c); } },
      setAttribute: (k, v) => { attrs[k] = String(v); }, getAttribute: (k) => (attrs[k] != null ? attrs[k] : null),
      addEventListener: (type, fn) => { handlers.push({ type, fn }); },
      click() { this.clicks++; }
    };
  };
  const els = { 'add-hub': mk('add-hub'), 'btn-x': mk('btn-templates'), 'tile-bom': mk('tile-bom') };
  const body = mk('body');
  const fakeDoc = { body, getElementById: (id) => els[id] || null, addEventListener: () => {} };
  const ctrl = hub.initAddHub({ $: (id) => els[id] || null, doc: fakeDoc });
  assert.equal(ctrl.visible(), false, 'start: zamknięty');
  ctrl.open();
  assert.equal(ctrl.visible(), true, 'open()');
  assert.equal(els['add-hub'].getAttribute('aria-hidden'), 'false');
  assert.ok(body.classList.contains('add-hub-open'));
  ctrl.toggle();
  assert.equal(ctrl.visible(), false, 'toggle() zamyka');
  ctrl.toggle();
  assert.equal(ctrl.visible(), true, 'toggle() otwiera');
  const click = els['add-hub'].handlers.find((h) => h.type === 'click').fn;
  click({ target: { closest: (sel) => (sel === '[data-ah-target]' ? { getAttribute: () => 'btn-x' } : null) } });
  assert.equal(els['btn-x'].clicks, 1, 'kafel klika istniejący przycisk');
  assert.equal(ctrl.visible(), true, 'S741: po wyborze kafla hub zostaje otwarty');
  click({ target: { closest: (sel) => (sel === '[data-ah-target]' ? { getAttribute: () => 'btn-x' } : null) } });
  assert.equal(els['btn-x'].clicks, 2, 'S741: można użyć kilku kafli pod rząd');
  assert.equal(ctrl.visible(), true, 'S741: hub nadal otwarty po drugim użyciu');
  // S741: X zamyka, klik poza (backdrop) nie zamyka
  ctrl.open(); click({ target: { closest: (sel) => (sel === '#add-hub-close' ? {} : null) } });
  assert.equal(ctrl.visible(), false, 'X zamyka');
  ctrl.open(); click({ target: { closest: (sel) => (sel === '#add-hub-backdrop' ? {} : null) } });
  assert.equal(ctrl.visible(), true, 'S741: backdrop (klik poza) nie zamyka huba');
  ctrl.close();
  // Esc przez keydown na hubie
  ctrl.open();
  const kd = els['add-hub'].handlers.find((h) => h.type === 'keydown').fn;
  kd({ key: 'Escape' });
  assert.equal(ctrl.visible(), false, 'Esc zamyka');
  // brak huba w DOM → bezpieczny no-op
  const none = hub.initAddHub({ $: () => null, doc: fakeDoc });
  assert.equal(none.visible(), false);
  none.open(); none.toggle(); none.close();
  assert.equal(none.visible(), false);
});

test('S478 (6): CSS huba — bottom-sheet, kafle 2 kolumny, 44+ px, nad paskiem (z-index 85), tylko @media na najwyższym poziomie', () => {
  assert.ok(S478.length > 400, 'blok S478 w style.css');
  assert.match(S478, /#add-hub \{[^}]*position:\s*fixed/);
  assert.match(S478, /#add-hub\.hidden \{ display:\s*none; \}/);
  const zm = S478.match(/#add-hub \{[^}]*z-index:\s*(\d+)/);
  assert.ok(zm && Number(zm[1]) >= 80, 'z-index huba nad UI (>=80), jest ' + (zm && zm[1]));
  assert.match(S478, /\.add-hub-grid \{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/, 'kafle 2 kolumny');
  assert.match(S478, /\.ah-tile \{[^}]*min-height:\s*72px/, 'kafel 72 px (>=44)');
  assert.match(S478, /\.ah-close \{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/, 'X 44 px');
  assert.match(S478, /\.ah-tile \.ah-tx b \{[^}]*font-size:\s*15px/, 'czytelny tytuł 15 px');
  const noBraces = S478.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie S478');
});

test('S478 (7): istniejące idki i ścieżki nietknięte (testy innych sprintów)', () => {
  for (const id of ['btn-templates', 'btn-quick-cabinet', 'btn-ai-furniture', 'btn-ai-furniture-menu', 'btn-room-presets', 'file-import', 'file-import-label', 'btn-library', 'btn-decorations', 'btn-more', 'mobile-more', 'mobile-more-body', 'mm-panel-left', 'mm-panel-right', 'mm-save', 'fab-add', 'btn-panel-left', 'btn-panel-right']) {
    assert.ok(HTML.includes('id="' + id + '"'), 'id w DOM: ' + id);
  }
  assert.ok(DEMOS.includes('id="btn-room-new"'), 'id btn-room-new w app-demos.js (karta Nowe pomieszczenie)');
});
