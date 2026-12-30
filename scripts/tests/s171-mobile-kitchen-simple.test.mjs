// S171: skladanie kuchni na telefonie proste jak gra — kroki, duze kafelki-klocki,
// bottom sheet z duzymi przyciskami, zwijanie panelu, tapy >= 48 px, brak regresji desktopu/S142.
import test from 'node:test';
import { kitchenSource } from './kitchen-src.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import { resetStore } from './helpers.mjs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const CSS = read('public/style.css');
const KITCHEN = kitchenSource();
const s171Start = CSS.indexOf('/* === S171: skladanie kuchni');
// Blok S171 konczy sie na nastepnym markerze sekcji - inaczej skan wciagalby bloki dopisane pozniej (S245/S250/...)
const s171Next = s171Start >= 0 ? CSS.indexOf('/* === ', s171Start + 10) : -1;
const s171End = s171Next > 0 ? s171Next : CSS.length;
const S171 = s171Start >= 0 ? CSS.slice(s171Start, s171End) : '';

test('S171: flow krok 1 Dodaj -> krok 2 Ustaw wymiary -> krok 3 Wstaw do projektu', () => {
  assert.ok(S171.length > 1000, 'blok S171 w style.css');
  assert.ok(KITCHEN.includes('function mobileFlowHTML'), 'gorny pasek krokow w kitchen.js');
  assert.ok(KITCHEN.includes("T('kd.step1')") && KITCHEN.includes("T('kd.step2')"), 'tytuly krokow 1 i 2');
  assert.ok(KITCHEN.includes("T('kd.step1Short')") && KITCHEN.includes("T('kd.step2Short')") && KITCHEN.includes("T('kd.step3Short')"), 'krotkie etykiety 3 krokow w pasku');
  assert.ok(KITCHEN.includes('kd-step-chip') && KITCHEN.includes('kd-tab-n'), 'numerowane kroki 1/2/3');
  assert.ok(KITCHEN.includes('id="kt-insert"') && KITCHEN.includes('kd-insert-step'), 'krok 3 to duzy przycisk Wstaw do projektu');
  assert.match(S171, /\.kd-actions #kt-insert[^{]*\{[^}]*flex:\s*1 1 100%[^}]*min-height:\s*60px/, 'Wstaw do projektu: pelna szerokosc, min. 60 px');
});

test('S171: krok 1 — duze kafelki-klocki (3 w rzedzie, >=84x84), 6 najczestszych + Wiecej', () => {
  const common = KITCHEN.match(/const MOBILE_COMMON = \[([^\]]+)\]/);
  assert.ok(common, 'lista najczestszych typow');
  const keys = common[1].split(',').map((s) => s.trim().replace(/['"]/g, '')).filter(Boolean);
  assert.ok(keys.length >= 4 && keys.length <= 6, 'pierwszy ekran: 4-6 kafelkow, jest ' + keys.length);
  for (const need of ['base-door', 'drawers', 'sink', 'tall', 'wall-door', 'hood']) {
    assert.ok(keys.includes(need), 'kafelek na pierwszym ekranie: ' + need);
  }
  assert.ok(KITCHEN.includes("'kd.groupBase'") && KITCHEN.includes("'kd.groupTall'") && KITCHEN.includes("'kd.groupWall'"), 'grupy Dolne/Wysokie/Górne');
  assert.ok(KITCHEN.includes('id="kt-more"') && KITCHEN.includes('aria-expanded'), 'przycisk Wiecej typow');
  assert.ok(KITCHEN.includes('kt-pal-btn kt-tile'), 'kafelki uzywaja tej samej klasy palety (tap = dodaje)');
  assert.ok(KITCHEN.includes('function mobileTileHTML') && KITCHEN.includes('kt-tile-ico') && KITCHEN.includes('kt-tile-name'), 'kafelek: ikona + krotka nazwa');
  assert.match(S171, /\.kt-tiles \{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(3,/, '3 kafelki w rzedzie');
  const tile = S171.match(/\.kt-pal-btn\.kt-tile \{([^}]*)\}/);
  assert.ok(tile, 'regula kafelka');
  const mh = tile[1].match(/min-height:\s*(\d+)px/);
  const mw = tile[1].match(/min-width:\s*(\d+)px/);
  assert.ok(mh && Number(mh[1]) >= 84, 'kafelek min. 84 px wysokosci');
  assert.ok(mw && Number(mw[1]) >= 84, 'kafelek min. 84 px szerokosci');
  assert.match(S171, /\.kd-more-tiles \{[^}]*min-height:\s*48px/, 'Wiecej typow to duzy tap');
  assert.ok(KITCHEN.includes('MOBILE_TILE_ICONS'), 'ikony kafelkow');
});

test('S171: krok 2 — bottom sheet z duzymi przyciskami (szerokosc -/+, 1/2 drzwi, usun, przesun, Zwin)', () => {
  assert.ok(KITCHEN.includes('function mobileSheetHTML'), 'bottom sheet w kitchen.js');
  assert.ok(KITCHEN.includes('data-sheet-act="w"') && KITCHEN.includes('data-d="-1"') && KITCHEN.includes('data-d="1"'), 'duze przyciski -/+ szerokosci');
  assert.ok(KITCHEN.includes('data-sheet-act="step"') && KITCHEN.includes('[50, 100]'), 'kroki 50/100 mm');
  assert.ok(KITCHEN.includes('data-sheet-act="doors"'), 'drzwi 1/2');
  assert.ok(KITCHEN.includes('data-sheet-act="move"'), 'przesun w lewo/prawo');
  assert.ok(KITCHEN.includes('data-sheet-act="del"') && KITCHEN.includes('kd-delbtn'), 'czerwony duzy Usun');
  assert.ok(KITCHEN.includes('data-sheet-act="collapse"') && KITCHEN.includes('data-sheet-act="expand"'), 'Zwin / Rozwin');
  assert.ok(KITCHEN.includes("id=\"kt-sheet-w\" type=\"number\"") && KITCHEN.includes('inputmode="decimal"') && KITCHEN.includes('enterkeyhint="done"'), 'duze pole liczby z inputmode');
  assert.match(S171, /\.kd-big \{[^}]*min-height:\s*54px[^}]*min-width:\s*48px/, 'duze przyciski panelu >= 54 px');
  assert.match(S171, /\.kd-chip \{[^}]*min-height:\s*48px/, 'kroki 50/100 >= 48 px');
  assert.match(S171, /\.kd-sheet-fold \{[^}]*min-height:\s*48px/, 'Zwin >= 48 px');
  assert.match(S171, /\.kd-delbtn \{[^}]*min-height:\s*54px/, 'Usun >= 54 px');
  assert.match(S171, /\.kd-sheet-anim \{[^}]*animation:\s*kd-sheet-up/, 'animacja wysuwania');
  assert.match(S171, /@keyframes kd-sheet-up/, 'klatki animacji panelu');
  assert.ok(KITCHEN.includes('sheetCollapsed') && KITCHEN.includes('kd-sheet-min'), 'panel zwijany do paska');
  assert.ok(KITCHEN.includes('sheetOpen = true') && KITCHEN.includes('kt-sel-frame'), 'tap na szafke: zaznaczenie + panel');
  assert.match(CSS, /\.kd-canvas svg \.kt-sel-frame[^}]*stroke-width:\s*9px/, 'duza ramka zaznaczenia');
});

test('S171: tapy w bloku S171 maja >= 48 px', () => {
  const vals = [...S171.matchAll(/min-height:\s*(\d+)px/g)].map((m) => Number(m[1]));
  assert.ok(vals.length >= 15, 'reguly min-height w S171');
  const small = vals.filter((v) => v < 48);
  assert.deepEqual(small, [], 'zadne min-height w S171 < 48 px: ' + small.join(','));
  assert.match(S171, /\.kd-mflow-row \.kd-micon \{[^}]*min-width:\s*48px;[^}]*min-height:\s*50px/, 'Cofnij/Ponow >= 48 px');
  assert.match(S171, /\.kd-mflow-row \.kd-mflow-gear, \.kd-mflow-row \.kd-mclose \{[^}]*width:\s*48px;[^}]*height:\s*48px/, 'gear i zamkniecie 48x48');
  assert.match(S171, /\.kd-mflow \.kd-tabs \.kd-tab[^{]*\{[^}]*min-height:\s*48px/, 'kroki u gory >= 48 px');
});

test('S171: zero drobiazgow — ukryte podpowiedzi/statusy, Zaawansowane schowane, bez malych ikonek', () => {
  assert.match(S171, /\.kd-mhint, \.kd-center \.kd-status \{[^}]*display:\s*none\s*!important/, 'podpowiedz i status ukryte na telefonie');
  assert.match(S171, /\.kd-suggest-sec[^{]*\{[^}]*display:\s*none\s*!important/, 'sugerowane wysokosci ukryte');
  assert.match(S171, /\.kd-body\.kd-mtab-settings \.kd-sel-sec \{[^}]*display:\s*none\s*!important/, 'duplikat edycji szafki ukryty w ustawieniach');
  assert.ok(KITCHEN.includes('<details class="kd-adv">'), 'Zaawansowane pozostaje schowane w details');
  assert.match(S171, /\.kd-actions \.kd-hist-btn, \.kd-actions \.kd-more-btn, \.kd-actions \.kd-extra, \.kd-actions #kt-svg, \.kd-actions #kt-png, \.kd-actions #kt-close \{[^}]*display:\s*none\s*!important/, 'male ikonki paska ukryte');
  assert.ok(KITCHEN.includes("id=\"kt-undo-m\"") && KITCHEN.includes("id=\"kt-redo-m\""), 'Cofnij/Ponow zawsze widoczne na gorze');
});

test('S171: desktop bez zmian — nowe elementy tylko w media query mobilnym, S142 dziala', () => {
  // reguly bazowe (przed S168) ukrywaja nowe elementy na desktopie
  const base = CSS.slice(0, CSS.indexOf('S168: dopracowanie interfejsu pod telefon'));
  assert.match(base, /\.kd-mflow, \.kd-sheet, \.kt-pal-mobile, \.kd-mpal-foot, \.kd-insert-step \{[^}]*display:\s*none/, 'bazowo ukryte na desktopie');
  // blok S171: najwyzej @media, zbalansowane nawiasy
  assert.match(S171.slice(0, S171.indexOf('{')), /@media/);
  let depth = 0;
  for (let i = 0; i < S171.length; i++) {
    if (S171[i] === '{') depth++;
    else if (S171[i] === '}') depth--;
  }
  assert.equal(depth, 0, 'zbalansowane nawiasy w S171');
  const tops = S171.split('\n').filter((l) => /^[^ @/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'tylko @media na najwyzszym poziomie S171');
  // stary desktopowy pasek akcji i paleta zostaja
  assert.ok(KITCHEN.includes('kt-pal-desktop') && KITCHEN.includes('id="kt-undo"') && KITCHEN.includes('id="kt-redo"') && KITCHEN.includes('id="kt-insert"'), 'desktopowy pasek akcji i paleta bez zmian');
  assert.ok(KITCHEN.includes('function afterAddOnMobile') && KITCHEN.includes("mobileTab = 'draw'") && KITCHEN.includes('mobileAddInfo = {') && KITCHEN.includes('revealId = it.id'), 'S142: przeskok do podgladu i migniecie nowej szafki zostaje');
  assert.ok(KITCHEN.includes('sheetOpen = false;') && KITCHEN.includes('if (!kState.mobileAddInfo || !isNarrowKitchenView())'), 'po dodaniu panel zamkniety, pasek Dodano zostaje');
});

test('S171: klucze i18n nowego flow (PL/EN)', () => {
  for (const key of ['kd.stepOf', 'kd.step1', 'kd.step2', 'kd.step1Short', 'kd.step2Short', 'kd.step3Short', 'kd.runSettings', 'kd.moreTypes', 'kd.lessTypes', 'kd.groupBase', 'kd.groupTall', 'kd.groupWall', 'kd.sheet.collapse', 'kd.sheet.expand', 'kd.sheet.step', 'kd.sheet.door1', 'kd.sheet.door2']) {
    assert.ok(i18n.tIn(key, 'pl').length > 0, 'PL: ' + key);
    assert.ok(i18n.tIn(key, 'en').length > 0, 'EN: ' + key);
  }
  assert.equal(i18n.tIn('kd.sheet.collapse', 'pl'), 'Zwiń');
  assert.equal(i18n.tIn('kd.step1', 'pl'), 'Dodaj szafki');
  assert.equal(i18n.tIn('kd.step2', 'pl'), 'Ustaw wymiary');
  assert.equal(i18n.tIn('kd.step1', 'en'), 'Add cabinets');
  assert.equal(i18n.tIn('kd.sheet.collapse', 'en'), 'Fold');
});

// ── test integracyjny na atrapie DOM (jak S142) ──
function makeClassList() {
  const set = new Set();
  return {
    add(...cs) { cs.forEach((c) => set.add(c)); },
    remove(...cs) { cs.forEach((c) => set.delete(c)); },
    contains(c) { return set.has(c); },
    toggle(c, force) { if (force === undefined) { if (set.has(c)) set.delete(c); else set.add(c); } else if (force) set.add(c); else set.delete(c); }
  };
}
function makeEl(id) {
  const listeners = {};
  const el = {
    id, dataset: {}, style: {}, scrollTop: 0, textContent: '', value: '', checked: false, disabled: false,
    classList: makeClassList(), onclick: null, scrollCalls: 0, lastScrollOpts: null,
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    _fire(type, ev) {
      if (type === 'click' && typeof el.onclick === 'function') el.onclick(ev || {});
      (listeners[type] || []).forEach((fn) => fn(ev || {}));
    },
    closest() { return null; },
    contains() { return false; },
    setAttribute() {}, removeAttribute() {}, appendChild() {},
    scrollIntoView(opts) { el.scrollCalls++; el.lastScrollOpts = opts || null; }
  };
  return el;
}
function makeHost() {
  const host = {
    _html: '', _els: {}, _pal: [], _tabs: [], _items: {}, _body: makeEl('kd-body'),
    querySelector(sel) {
      if (!sel) return null;
      if (sel === '.kd-body') return host._body;
      if (sel === '.kd-added-banner') return null;
      if (sel.indexOf('#') === 0) {
        const id = sel.slice(1);
        if (!host._els[id]) host._els[id] = makeEl(id);
        return host._els[id];
      }
      if (sel.indexOf('.kd-canvas [data-kt-id=') === 0) {
        const m = sel.match(/data-kt-id="([^"]+)"/);
        const id = m ? m[1] : 'x';
        if (!host._items[id]) host._items[id] = makeEl('svg-' + id);
        return host._items[id];
      }
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '.kt-pal-btn') return host._pal;
      if (sel === '.kd-tab') return host._tabs;
      return [];
    }
  };
  const makePal = () => ['base-door', 'sink', 'wall-door'].map((type) => { const b = makeEl('pal-' + type); b.dataset.type = type; return b; });
  const makeTabs = () => ['draw', 'items', 'settings'].map((key) => { const b = makeEl('tab-' + key); b.dataset.kdtab = key; return b; });
  host._pal = makePal();
  host._tabs = makeTabs();
  Object.defineProperty(host, 'innerHTML', {
    get() { return host._html; },
    set(v) { host._html = String(v); host._els = {}; host._pal = makePal(); host._tabs = makeTabs(); host._items = {}; }
  });
  return host;
}
function installFakeDom() {
  const ov = makeEl('overlay-kitchen');
  ov.classList.add('hidden');
  const host = makeHost();
  ov.querySelector = (sel) => (sel === '#kitchen-editor' ? host : null);
  const doc = {
    documentElement: { lang: 'pl' },
    body: { appendChild() {}, removeChild() {} },
    getElementById(id) { return id === 'overlay-kitchen' ? ov : null; },
    createElement() { return makeEl('created'); },
    querySelectorAll() { return []; },
    addEventListener() {}, removeEventListener() {}
  };
  return { doc, ov, host };
}
function withViewport(narrow, fn) {
  const prevWindow = globalThis.window;
  const prevMM = prevWindow ? prevWindow.matchMedia : undefined;
  globalThis.window = globalThis;
  globalThis.matchMedia = (q) => ({ matches: narrow && /max-width:\s*860px/.test(String(q)) });
  try { return fn(); } finally {
    if (prevMM === undefined) { try { delete globalThis.matchMedia; } catch (e) { globalThis.matchMedia = undefined; } }
    else globalThis.matchMedia = prevMM;
    globalThis.window = prevWindow;
  }
}

test('S171: waski ekran — kafelki, tap na szafke otwiera bottom sheet, +100 zmienia szerokosc, Zwin zwija panel', () => {
  resetStore(store);
  store.state.materials = [{ id: 'm-white18', name: 'Bialy 18' }];
  kitchen.setKitchenRun({ items: [], wall: 'back', wallLength: 3000, ceilingHeight: 2500 });
  const { doc, host } = installFakeDom();
  const origDoc = globalThis.document;
  globalThis.document = doc;
  try {
    withViewport(true, () => {
      i18n.setLang('pl');
      kitchen.renderAll();
      assert.match(host.innerHTML, /class="kd-mflow"/, 'gorny pasek krokow');
      assert.match(host.innerHTML, /class="kd-body kd-mtab-draw"/, 'start na rysunku (S142)');
      assert.match(host.innerHTML, /kt-pal-mobile/, 'mobilna paleta kafelkow w HTML');
      assert.match(host.innerHTML, /id="kt-more"/, 'Wiecej typow');
      assert.match(host.innerHTML, /id="kt-undo-m"/, 'mobilne Cofnij');
      assert.match(host.innerHTML, /id="kt-insert"[^>]*>.*kd-insert-step/, 'krok 3 w przycisku Wstaw');

      // krok 1: paleta kafelkow, tap dodaje od razu i wraca do rysunku
      const itemsTab = host._tabs.find((b) => b.dataset.kdtab === 'items');
      itemsTab.onclick();
      assert.match(host.innerHTML, /class="kd-body kd-mtab-items"/, 'krok 1 Dodaj');
      const btn = host._pal.find((b) => b.dataset.type === 'base-door');
      assert.ok(btn, 'kafelek Szafka');
      btn._fire('click', {});
      const run = kitchen.getKitchenRun();
      assert.equal(run.items.length, 1);
      const id = run.items[0].id;
      assert.match(host.innerHTML, /class="kd-body kd-mtab-draw"/, 'po dodaniu krok 2');
      assert.match(host.innerHTML, /kd-added-banner/, 'pasek Dodano (S142)');
      assert.doesNotMatch(host.innerHTML, /id="kd-sheet"/, 'po dodaniu panel jeszcze zamkniety');
      assert.equal(host.querySelector('.kd-canvas [data-kt-id="' + id + '"]').classList.contains('kt-new'), true, 'migniecie nowej szafki');

      // tap na szafke w elewacji = zaznaczenie + bottom sheet
      const canvas = host.querySelector('#kd-canvas');
      const target = { closest: (sel) => (sel === '[data-kt-id]' ? { getAttribute: () => id } : null) };
      canvas._fire('click', { target });
      assert.match(host.innerHTML, /id="kd-sheet"/, 'bottom sheet otwarty po tapnieciu szafki');
      assert.match(host.innerHTML, /class="kd-sheet[^"]*kd-sheet-anim/, 'animacja wysuwania');
      assert.match(host.innerHTML, /data-sheet-act="w"/, 'przyciski -/+');
      assert.match(host.innerHTML, /id="kt-sheet-w"/, 'duze pole szerokosci');
      assert.match(host.innerHTML, /kt-sel-frame/, 'duza ramka zaznaczenia');

      // +100 mm
      const sheet = host.querySelector('#kd-sheet');
      sheet._fire('click', { target: { closest: (sel) => (sel === 'button[data-sheet-act]' ? { dataset: { sheetAct: 'w', d: '1' } } : null) } });
      assert.equal(kitchen.getKitchenRun().items[0].width, 700, 'szerokosc +100 mm');

      // Zwin -> panel zwiniety do paska
      const sheet2 = host.querySelector('#kd-sheet');
      sheet2._fire('click', { target: { closest: (sel) => (sel === 'button[data-sheet-act]' ? { dataset: { sheetAct: 'collapse' } } : null) } });
      assert.match(host.innerHTML, /kd-sheet-min/, 'panel zwiniety');
      assert.match(host.innerHTML, /data-sheet-act="expand"/, 'mozna rozwinac');
      // Rozwin
      const sheet3 = host.querySelector('#kd-sheet');
      sheet3._fire('click', { target: { closest: (sel) => (sel === 'button[data-sheet-act]' ? { dataset: { sheetAct: 'expand' } } : null) } });
      assert.doesNotMatch(host.innerHTML, /kd-sheet-min/, 'panel rozwiniiety');

      // drzwi 1
      const sheet4 = host.querySelector('#kd-sheet');
      sheet4._fire('click', { target: { closest: (sel) => (sel === 'button[data-sheet-act]' ? { dataset: { sheetAct: 'doors', val: '1' } } : null) } });
      assert.equal(kitchen.getKitchenRun().items[0].doors, 1, 'drzwi 1');

      // kroki 50/100
      const sheet5 = host.querySelector('#kd-sheet');
      sheet5._fire('click', { target: { closest: (sel) => (sel === 'button[data-sheet-act]' ? { dataset: { sheetAct: 'step', val: '50' } } : null) } });
      assert.match(host.innerHTML, /data-sheet-act="step" data-val="50">50 mm/, 'przelaczenie kroku');
    });
  } finally { globalThis.document = origDoc; }
});
