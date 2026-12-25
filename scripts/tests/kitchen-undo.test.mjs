// S138: kreator kuchni 2D — Cofnij/Ponów (przyciski + Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y).
// Testy: czysta logika stosu migawek, integracja z kreatorem (DOM/zdarzenia) i skróty klawiszowe.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import { resetStore } from './helpers.mjs';
import { normalizeSinkType } from '../../public/js/sink-types.js';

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
    classList: makeClassList(),
    onclick: null,
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    _fire(type, ev) {
      if (type === 'click' && typeof el.onclick === 'function') el.onclick(ev || {});
      (listeners[type] || []).forEach((fn) => fn(ev || {}));
    },
    closest() { return null; },
    contains() { return false; },
    setAttribute() {},
    removeAttribute() {},
    appendChild() {}
  };
  return el;
}

function makeHost() {
  const host = {
    _html: '', _els: {}, _pal: [], scrollTop: 0,
    querySelector(sel) {
      if (sel && sel[0] === '#') {
        const id = sel.slice(1);
        if (!host._els[id]) host._els[id] = makeEl(id);
        return host._els[id];
      }
      return null;
    },
    querySelectorAll(sel) { return sel === '.kt-pal-btn' ? host._pal : []; }
  };
  const makePal = () => ['base-door', 'sink'].map((type) => {
    const b = makeEl('pal-' + type);
    b.dataset.type = type;
    return b;
  });
  host._pal = makePal();
  Object.defineProperty(host, 'innerHTML', {
    get() { return host._html; },
    set(v) { host._html = String(v); host._els = {}; host._pal = makePal(); }
  });
  return host;
}

function installFakeDom() {
  const listeners = {};
  const ov = makeEl('overlay-kitchen');
  ov.classList.add('hidden');
  const host = makeHost();
  ov.querySelector = (sel) => (sel === '#kitchen-editor' ? host : null);
  ov.appendChild = () => {};
  const doc = {
    documentElement: { lang: 'pl' },
    body: { appendChild() {}, removeChild() {} },
    getElementById(id) { return id === 'overlay-kitchen' ? ov : null; },
    createElement() { return makeEl('created'); },
    querySelectorAll() { return []; },
    addEventListener(type, fn, capture) { (listeners[type] = listeners[type] || []).push({ fn, capture: !!capture }); },
    removeEventListener() {},
    _listeners: listeners
  };
  return { doc, ov, host };
}

function keyEvent(key, opts) {
  return Object.assign({
    key, code: 'Key' + String(key).toUpperCase(), ctrlKey: true, shiftKey: false, altKey: false, metaKey: false,
    defaultPrevented: false, stopped: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
    stopImmediatePropagation() { this.stopped = true; }
  }, opts || {});
}

function seedKitchen() {
  resetStore(store);
  store.state.materials = [
    { id: 'm-white18', name: 'Biały 18' },
    { id: 'm-oak', name: 'Dąb' }
  ];
  store.state.groups = [];
  store.state.elements = [];
  kitchen.setKitchenRun({ items: [], wall: 'back', wallLength: 3000, ceilingHeight: 2500 });
}

function paletteClick(host, type) {
  const btn = host._pal.find((b) => b.dataset.type === type);
  assert.ok(btn, 'brak przycisku palety ' + type);
  btn._fire('click', {});
}

function listAction(host, act, id) {
  const list = host.querySelector('#kd-list');
  const btn = { dataset: { act, id } };
  const target = { closest: (sel) => (sel === 'button[data-act]' ? btn : null) };
  list._fire('click', { target });
}

test('S138: czysta logika historii — push/undo/redo, deep copy, limit 50', () => {
  const h = kitchen.createKitchenHistory(50);
  assert.equal(h.canUndo(), false);
  assert.equal(h.canRedo(), false);
  const a = { items: [{ id: 'k1', width: 600 }], nested: { wall: 'back' } };
  h.push(a);
  a.items[0].width = 999; // mutacja po push nie może zmienić migawki
  a.nested.wall = 'left';
  assert.equal(h.canUndo(), true);
  assert.deepEqual(h.sizes(), { undo: 1, redo: 0 });
  const cur = { items: [{ id: 'k1', width: 999 }], nested: { wall: 'left' } };
  const prev = h.undo(cur);
  assert.deepEqual(prev, { items: [{ id: 'k1', width: 600 }], nested: { wall: 'back' } });
  assert.equal(h.canUndo(), false);
  assert.equal(h.canRedo(), true);
  assert.equal(h.undo(cur), null, 'puste cofnięcie zwraca null');
  const nxt = h.redo(prev);
  assert.deepEqual(nxt, cur);
  assert.equal(h.canUndo(), true);
  assert.equal(h.canRedo(), false);
  // nowy push czyści stos ponowień
  h.push(cur);
  assert.equal(h.canRedo(), false);
  assert.deepEqual(h.sizes(), { undo: 2, redo: 0 });
  h.clear();
  assert.deepEqual(h.sizes(), { undo: 0, redo: 0 });

  const lim = kitchen.createKitchenHistory(50);
  for (let i = 0; i < 60; i++) lim.push({ n: i });
  assert.deepEqual(lim.sizes(), { undo: 50, redo: 0 });
  const first = lim.undo({ n: 100 });
  assert.equal(first.n, 59);
  assert.equal(kitchen.KITCHEN_HISTORY_LIMIT, 50);
});

test('S138: operacje modułów zapisują historię (dodanie, szerokość, duplikacja, usunięcie, kolejność)', () => {
  seedKitchen();
  const { doc, host } = installFakeDom();
  const origDoc = globalThis.document;
  globalThis.document = doc;
  try {
    kitchen.renderAll();
    // start: przyciski nieaktywne
    assert.match(host.innerHTML, /id="kt-undo"[^>]*disabled/, 'Cofnij disabled na starcie');
    assert.match(host.innerHTML, /id="kt-redo"[^>]*disabled/, 'Ponów disabled na starcie');
    assert.match(host.innerHTML, /↶/, 'ikona cofania w pasku');
    assert.match(host.innerHTML, /↷/, 'ikona ponawiania w pasku');

    paletteClick(host, 'base-door');
    let run = kitchen.getKitchenRun();
    assert.equal(run.items.length, 1);
    assert.equal(kitchen.canKitchenUndo(), true);
    assert.doesNotMatch(host.innerHTML, /id="kt-undo"[^>]*disabled/, 'Cofnij aktywny po zmianie');
    assert.match(host.innerHTML, /id="kt-redo"[^>]*disabled/, 'Ponów nadal disabled');

    // zmiana szerokości zaznaczonego modułu
    const wEl = host.querySelector('#kt-sel-w');
    wEl.value = '800';
    wEl._fire('change', {});
    run = kitchen.getKitchenRun();
    assert.equal(run.items[0].width, 800);
    assert.equal(kitchen.undoKitchen(), true);
    assert.equal(kitchen.getKitchenRun().items[0].width, 600);

    // druga szafka + zmiana panelu (przycisk DOM)
    paletteClick(host, 'base-door');
    const list = host.querySelector('#kd-list');
    const btns = host.querySelector('#kt-undo');
    btns.onclick();
    assert.equal(kitchen.getKitchenRun().items.length, 1, 'przycisk Cofnij usuwa dodaną szafkę');
    const redoBtn = host.querySelector('#kt-redo');
    redoBtn.onclick();
    assert.equal(kitchen.getKitchenRun().items.length, 2, 'przycisk Ponów przywraca szafkę');

    // duplikacja / usunięcie / kolejność
    run = kitchen.getKitchenRun();
    const idA = run.items[0].id, idB = run.items[1].id;
    listAction(host, 'dup', idA);
    assert.equal(kitchen.getKitchenRun().items.length, 3);
    assert.equal(kitchen.undoKitchen(), true);
    assert.equal(kitchen.getKitchenRun().items.length, 2);

    listAction(host, 'del', idA);
    assert.equal(kitchen.getKitchenRun().items.length, 1);
    assert.equal(kitchen.undoKitchen(), true);
    assert.equal(kitchen.getKitchenRun().items.length, 2);

    listAction(host, 'left', idB);
    assert.equal(kitchen.getKitchenRun().items[0].id, idB, 'przesunięcie w lewo');
    assert.equal(kitchen.undoKitchen(), true);
    assert.equal(kitchen.getKitchenRun().items[0].id, idA);

    // reorderItem (drag&drop)
    assert.equal(kitchen.reorderItem(idB, idA, false), true);
    assert.equal(kitchen.getKitchenRun().items[0].id, idB);
    assert.equal(kitchen.undoKitchen(), true);
    assert.equal(kitchen.getKitchenRun().items[0].id, idA);
    assert.equal(kitchen.redoKitchen(), true);
    assert.equal(kitchen.getKitchenRun().items[0].id, idB);
  } finally {
    globalThis.document = origDoc;
  }
});

test('S138: parametry (drzwi, typ zlewu), ściana, materiał i czyszczenie historii', () => {
  seedKitchen();
  const { doc, host } = installFakeDom();
  const origDoc = globalThis.document;
  globalThis.document = doc;
  try {
    kitchen.renderAll();
    paletteClick(host, 'base-door');
    // drzwi
    const doors = host.querySelector('#kt-sel-doors');
    doors.value = '1';
    doors._fire('change', {});
    assert.equal(kitchen.getKitchenRun().items[0].doors, 1);
    assert.equal(kitchen.undoKitchen(), true);
    assert.equal(kitchen.getKitchenRun().items[0].doors, 2);

    // typ zlewu
    paletteClick(host, 'sink');
    let sink = kitchen.getKitchenRun().items.find((x) => x.type === 'sink');
    assert.ok(sink);
    const st = host.querySelector('#kt-sel-sinktype');
    st.value = 'ceramic';
    st._fire('change', {});
    sink = kitchen.getKitchenRun().items.find((x) => x.type === 'sink');
    assert.equal(normalizeSinkType(sink.sinkType), 'ceramic');
    assert.equal(kitchen.undoKitchen(), true);
    sink = kitchen.getKitchenRun().items.find((x) => x.type === 'sink');
    assert.equal(normalizeSinkType(sink.sinkType), 'bowl');

    // ściana
    const wall = host.querySelector('#kt-wall');
    wall.value = 'left';
    wall._fire('change', {});
    assert.equal(kitchen.getKitchenRun().wall, 'left');
    assert.equal(kitchen.undoKitchen(), true);
    assert.equal(kitchen.getKitchenRun().wall, 'back');

    // materiał całej kuchni
    const beforeMat = kitchen.getKitchenRun().material;
    const mat = host.querySelector('#kt-mat-all');
    mat.value = 'm-oak';
    mat._fire('change', {});
    assert.equal(kitchen.getKitchenRun().material, 'm-oak');
    assert.equal(kitchen.getKitchenRun().bodyMaterial, 'm-oak');
    assert.equal(kitchen.undoKitchen(), true);
    assert.equal(kitchen.getKitchenRun().material, beforeMat);
    assert.equal(kitchen.getKitchenRun().bodyMaterial, beforeMat);
    assert.equal(kitchen.redoKitchen(), true);
    assert.equal(kitchen.getKitchenRun().material, 'm-oak');

    // "Przykład" czyści historię
    host.querySelector('#kt-example').onclick();
    assert.equal(kitchen.canKitchenUndo(), false, 'Przykład czyści historię');
    assert.equal(kitchen.canKitchenRedo(), false);

    // nowy projekt / setKitchenRun czyści historię
    paletteClick(host, 'base-door');
    assert.equal(kitchen.canKitchenUndo(), true);
    kitchen.setKitchenRun({ items: [], wall: 'back', wallLength: 3000, ceilingHeight: 2500 });
    assert.equal(kitchen.canKitchenUndo(), false, 'nowy run czyści historię');
  } finally {
    globalThis.document = origDoc;
  }
});

test('S138: skróty Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y tylko przy otwartym kreatorze', () => {
  seedKitchen();
  const { doc, ov, host } = installFakeDom();
  const origDoc = globalThis.document;
  globalThis.document = doc;
  try {
    kitchen.renderAll();
    kitchen.initKitchen();
    const kd = (doc._listeners.keydown || []).find((l) => l.capture);
    assert.ok(kd, 'initKitchen rejestruje nasłuch keydown w fazie capture');
    const dispatchKey = (e) => (doc._listeners.keydown || []).forEach((l) => l.fn(e));

    paletteClick(host, 'base-door');
    assert.equal(kitchen.getKitchenRun().items.length, 1);

    // overlay ukryty: skrót nie działa i nie blokuje appki
    ov.classList.add('hidden');
    let ev = keyEvent('z');
    dispatchKey(ev);
    assert.equal(kitchen.getKitchenRun().items.length, 1, 'poza kreatorem Ctrl+Z nie cofa kuchni');
    assert.equal(ev.defaultPrevented, false);
    assert.equal(ev.stopped, false);

    // otwarty: Ctrl+Z cofa
    ov.classList.remove('hidden');
    ev = keyEvent('z');
    dispatchKey(ev);
    assert.equal(kitchen.getKitchenRun().items.length, 0);
    assert.equal(ev.defaultPrevented, true, 'skrót przechwycony w kreatorze');
    assert.equal(ev.stopped, true, 'zdarzenie nie trafia do appki');

    // Ctrl+Shift+Z ponawia
    ev = keyEvent('z', { shiftKey: true });
    dispatchKey(ev);
    assert.equal(kitchen.getKitchenRun().items.length, 1);
    assert.equal(ev.defaultPrevented, true);

    // Ctrl+Z, potem Ctrl+Y ponawia
    dispatchKey(keyEvent('z'));
    assert.equal(kitchen.getKitchenRun().items.length, 0);
    ev = keyEvent('y');
    dispatchKey(ev);
    assert.equal(kitchen.getKitchenRun().items.length, 1);
    assert.equal(ev.defaultPrevented, true);

    // pusty stos nadal przechwytuje Ctrl+Z przy otwartym kreatorze (nie cofa appki)
    while (kitchen.canKitchenUndo()) kitchen.undoKitchen();
    const before = kitchen.kitchenHistorySizes();
    ev = keyEvent('z');
    dispatchKey(ev);
    assert.equal(ev.defaultPrevented, true);
    assert.deepEqual(kitchen.kitchenHistorySizes(), before);
  } finally {
    globalThis.document = origDoc;
  }
});
