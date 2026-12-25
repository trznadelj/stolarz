// S142: kreator kuchni na telefonie — po dodaniu modulu z palety automatycznie pokaz podglad
// (zakladka Rysunek), mignij nowa szafke w elewacji i pokaz pasek "Dodano" z powrotem do palety.
// Na szerokim ekranie zachowanie bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import { resetStore } from './helpers.mjs';

function makeClassList() {
  const set = new Set();
  return {
    add(...cs) { cs.forEach((c) => set.add(c)); },
    remove(...cs) { cs.forEach((c) => set.delete(c)); },
    contains(c) { return set.has(c); },
    toggle(c, force) {
      if (force === undefined) { if (set.has(c)) set.delete(c); else set.add(c); }
      else if (force) set.add(c); else set.delete(c);
    }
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
  const makePal = () => ['base-door', 'sink', 'wall-door'].map((type) => {
    const b = makeEl('pal-' + type);
    b.dataset.type = type;
    return b;
  });
  const makeTabs = () => ['draw', 'items', 'settings'].map((key) => {
    const b = makeEl('tab-' + key);
    b.dataset.kdtab = key;
    return b;
  });
  host._pal = makePal();
  host._tabs = makeTabs();
  Object.defineProperty(host, 'innerHTML', {
    get() { return host._html; },
    set(v) {
      host._html = String(v);
      host._els = {};
      host._pal = makePal();
      host._tabs = makeTabs();
      host._items = {};
    }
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
    addEventListener() {},
    removeEventListener() {}
  };
  return { doc, ov, host };
}

function seedKitchen() {
  resetStore(store);
  store.state.materials = [{ id: 'm-white18', name: 'Bialy 18' }];
  kitchen.setKitchenRun({ items: [], wall: 'back', wallLength: 3000, ceilingHeight: 2500 });
}

function paletteClick(host, type) {
  const btn = host._pal.find((b) => b.dataset.type === type);
  assert.ok(btn, 'brak przycisku palety ' + type);
  btn._fire('click', {});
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

test('S142: waski ekran — dodanie szafki z palety przeskakuje do podgladu i podswietla nowa szafke', () => {
  seedKitchen();
  const { doc, host } = installFakeDom();
  const origDoc = globalThis.document;
  globalThis.document = doc;
  try {
    withViewport(true, () => {
      i18n.setLang('pl');
      assert.equal(kitchen.isNarrowKitchenView(), true, 'waski ekran wykryty przez matchMedia');
      kitchen.renderAll();
      // uzytkownik jest na zakladce z paleta (Elementy)
      host._tabs.find((b) => b.dataset.kdtab === 'items').onclick();
      assert.equal(host._body.classList.contains('kd-mtab-items'), true);

      paletteClick(host, 'base-door');
      const run = kitchen.getKitchenRun();
      assert.equal(run.items.length, 1);
      const id = run.items[0].id;

      // automatyczny powrot do podgladu (zakladka Rysunek)
      assert.match(host.innerHTML, /class="kd-body kd-mtab-draw"/, 'body przelaczone na Rysunek');
      assert.match(host.innerHTML, /class="kd-tab active" data-kdtab="draw"/, 'zakladka Rysunek aktywna');
      // scroll do elewacji (smooth)
      const canvas = host.querySelector('#kd-canvas');
      assert.equal(canvas.scrollCalls, 1, 'scrollIntoView wywolane na podgladzie');
      assert.equal(canvas.lastScrollOpts && canvas.lastScrollOpts.behavior, 'smooth');
      // nowa szafka podswietlona
      assert.equal(host.querySelector('.kd-canvas [data-kt-id="' + id + '"]').classList.contains('kt-new'), true, 'nowa szafka ma klase kt-new');
      // pasek "Dodano" z powrotem do palety
      assert.match(host.innerHTML, /kd-added-banner/);
      assert.match(host.innerHTML, /Dodano: Szafka z drzwiami \(600 mm\)/);
      // powrot do palety jednym kliknieciem
      host.querySelector('#kt-add-another').onclick();
      assert.match(host.innerHTML, /class="kd-body kd-mtab-items"/, 'powrot do palety');
      assert.doesNotMatch(host.innerHTML, /kd-added-banner/, 'pasek znika po powrocie do palety');
    });
  } finally { globalThis.document = origDoc; }
});

test('S142: szeroki ekran — brak auto-przelaczenia, brak scrolla i paska (desktop bez zmian)', () => {
  seedKitchen();
  const { doc, host } = installFakeDom();
  const origDoc = globalThis.document;
  globalThis.document = doc;
  try {
    withViewport(false, () => {
      i18n.setLang('pl');
      assert.equal(kitchen.isNarrowKitchenView(), false, 'szeroki ekran nierozpoznany jako waski');
      kitchen.renderAll();
      host._tabs.find((b) => b.dataset.kdtab === 'items').onclick();
      paletteClick(host, 'base-door');
      const run = kitchen.getKitchenRun();
      assert.equal(run.items.length, 1);
      assert.equal(host._body.classList.contains('kd-mtab-items'), true, 'zostaje na Elementach');
      const canvas = host.querySelector('#kd-canvas');
      assert.equal(canvas.scrollCalls, 0, 'brak scrollIntoView na desktopie');
      assert.equal(host.querySelector('.kd-canvas [data-kt-id="' + run.items[0].id + '"]').classList.contains('kt-new'), false);
      assert.doesNotMatch(host.innerHTML, /kd-added-banner/);
    });
  } finally { globalThis.document = origDoc; }
});

test('S142: waski ekran — brak miejsca na szafke wiszaca pokazuje ostrzezenie w podgladzie', () => {
  seedKitchen();
  kitchen.setKitchenRun({
    wall: 'back', wallLength: 600, ceilingHeight: 2500,
    items: [{ id: 'k-tall', type: 'tall', width: 600, height: 2100, depth: 560 }]
  });
  const { doc, host } = installFakeDom();
  const origDoc = globalThis.document;
  globalThis.document = doc;
  try {
    withViewport(true, () => {
      i18n.setLang('pl');
      kitchen.renderAll();
      host._tabs.find((b) => b.dataset.kdtab === 'items').onclick();
      paletteClick(host, 'wall-door');
      assert.equal(kitchen.getKitchenRun().items.length, 1, 'szafka wiszaca nie dodana');
      assert.match(host.innerHTML, /class="kd-body kd-mtab-draw"/, 'przeskok do podgladu, zeby bylo widac ostrzezenie');
      assert.match(host.innerHTML, /kd-warn/, 'czerwone ostrzezenie w statusie');
      assert.doesNotMatch(host.innerHTML, /kd-added-banner/, 'brak paska Dodano przy odmowie');
    });
  } finally { globalThis.document = origDoc; }
});

test('S142: klucze i18n paska Dodano istnieja po PL i EN', () => {
  assert.ok(i18n.tIn('kt.added', 'pl').includes('Dodano'));
  assert.ok(i18n.tIn('kt.added', 'en').includes('Added'));
  assert.ok(i18n.tIn('kt.addAnother', 'pl').length > 0);
  assert.ok(i18n.tIn('kt.addAnother', 'en').length > 0);
});
