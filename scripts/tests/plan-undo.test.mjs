// S146: cofanie/ponawianie w trybie Rzut 2D (sciany, nazwy, otwory) - wspolna historia z glownym undo.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as plan from '../../public/js/plan.js';
import * as i18n from '../../public/js/i18n.js';

if (typeof globalThis.window.addEventListener !== 'function') globalThis.window.addEventListener = function () {};

const ROOM = { width: 4000, height: 2500, depth: 3000 };

function makeCtx() {
  return new Proxy({}, {
    get(target, prop) {
      if (prop === 'measureText') return () => ({ width: 10 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return () => {};
    },
    set() { return true; }
  });
}

function makeCanvas(w, h) {
  const listeners = {};
  const ctx = makeCtx();
  return {
    width: w,
    height: h,
    getContext() { return ctx; },
    getBoundingClientRect() { return { left: 0, top: 0, width: w, height: h }; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    fire(type, ev) { (listeners[type] || []).forEach((fn) => fn(ev || {})); }
  };
}

// Mocuje plan.initPlan z przechwyceniem listenerow window (mousemove/mouseup), zeby symulowac gest myszy.
function initWithWindowCapture(canvas, onChange) {
  const win = {};
  const origAdd = globalThis.addEventListener;
  globalThis.addEventListener = function (type, fn, opts) {
    if (type === 'mousemove' || type === 'mouseup') (win[type] = win[type] || []).push(fn);
    else return origAdd.call(globalThis, type, fn, opts);
  };
  try { plan.initPlan(canvas, onChange || (() => {})); }
  finally { globalThis.addEventListener = origAdd; }
  return {
    move(e) { (win.mousemove || []).forEach((fn) => fn(e)); },
    up(e) { (win.mouseup || []).forEach((fn) => fn(e)); }
  };
}

function ev(x, y, extra) {
  return Object.assign({
    clientX: x, clientY: y, button: 0, shiftKey: false, altKey: false,
    preventDefault() {}
  }, extra || {});
}

// Wspolrzedne kanwy -> swiat wg widoku planu (margin 1000 mm, zoom 1).
function viewScale(canvas) {
  const m = 1000;
  const bw = ROOM.width + 2 * m;
  const bd = ROOM.depth + 2 * m;
  const base = Math.min((canvas.width - 48) / bw, (canvas.height - 48) / bd);
  return base * 1;
}

test('store: undo/redo przywraca sciany dzialowe i nazwy pomieszczen z rzutu', () => {
  resetStore(store);
  store.setRoom(ROOM);
  store.pushUndo('Dodanie sciany');
  store.addPlanWall({ x1: 0, z1: 0, x2: 1500, z2: 0, t: 120, h: 0 });
  assert.equal(store.planWalls.length, 1);
  store.undo();
  assert.equal(store.planWalls.length, 0, 'undo usuwa dodana sciane');
  store.redo();
  assert.equal(store.planWalls.length, 1, 'redo przywraca sciane');
  assert.equal(store.planWalls[0].x2, 1500);

  store.pushUndo(i18n.t('plan.undoLabel'));
  store.addPlanLabel({ x: 500, z: 400, name: 'Salon' });
  assert.equal(store.planLabels.length, 1);
  store.undo();
  assert.equal(store.planLabels.length, 0, 'undo usuwa nazwe');
  store.redo();
  assert.equal(store.planLabels.length, 1);
  assert.equal(store.planLabels[0].name, 'Salon');
});

test('store: undo/redo przywraca otwory (przesuniecie, rozmiar, typ, dodanie, usuniecie)', () => {
  resetStore(store);
  store.setRoom(ROOM);
  const o = store.addOpening('window', 'back', 0.5, 1200, { winType: 'double' });

  store.pushUndo(i18n.t('opening.undoMove'));
  store.updateOpening(o.id, { pos: 0.25 });
  assert.equal(store.getOpening(o.id).pos, 0.25);
  store.undo();
  assert.equal(store.getOpening(o.id).pos, 0.5, 'undo cofa przesuniecie');
  store.redo();
  assert.equal(store.getOpening(o.id).pos, 0.25, 'redo ponawia przesuniecie');

  store.pushUndo(i18n.t('opening.undoType'));
  store.updateOpening(o.id, { winType: 'single', w: undefined, h: undefined, sill: undefined });
  store.undo();
  assert.equal(store.getOpening(o.id).winType, 'double');
  assert.equal(store.getOpening(o.id).w, 1200);
  store.redo();
  assert.equal(store.getOpening(o.id).winType, 'single');

  store.pushUndo(i18n.t('opening.undoAdd'));
  const added = store.addOpening('door', 'front', 0.4);
  assert.equal(store.openings.length, 2);
  store.undo();
  assert.equal(store.openings.length, 1, 'undo usuwa dodany otwor');
  assert.equal(store.getOpening(added.id), null);
  store.redo();
  assert.equal(store.openings.length, 2, 'redo przywraca otwor');
  assert.ok(store.getOpening(added.id));

  store.pushUndo(i18n.t('opening.undoDelete'));
  store.removeOpening(added.id);
  assert.equal(store.getOpening(added.id), null);
  store.undo();
  assert.ok(store.getOpening(added.id), 'undo przywraca usuniety otwor');
  store.redo();
  assert.equal(store.getOpening(added.id), null);
});

test('store: sciany, nazwy i otwory dziela jedna historie undo/redo', () => {
  resetStore(store);
  store.setRoom(ROOM);
  const o = store.addOpening('window', 'back', 0.5, 1000, { winType: 'double' });

  store.pushUndo('Dodanie sciany');
  store.addPlanWall({ x1: -500, z1: -500, x2: 500, z2: -500, t: 120, h: 0 });
  store.pushUndo(i18n.t('opening.undoMove'));
  store.updateOpening(o.id, { pos: 0.3 });

  store.undo();
  assert.equal(store.getOpening(o.id).pos, 0.5, '1. undo cofa ruch otworu');
  assert.equal(store.planWalls.length, 1, 'sciana z poprzedniej operacji zostaje');
  store.undo();
  assert.equal(store.planWalls.length, 0, '2. undo cofa sciane');
  assert.equal(store.getOpening(o.id).pos, 0.5);

  store.redo();
  assert.equal(store.planWalls.length, 1, '1. redo przywraca sciane');
  store.redo();
  assert.equal(store.getOpening(o.id).pos, 0.3, '2. redo ponawia ruch otworu');
});

test('rzut: czyszczenie scian i cofniecie ostatniej sciany zapisuja historie', () => {
  resetStore(store);
  store.setRoom(ROOM);
  store.pushUndo('s1'); store.addPlanWall({ x1: 0, z1: 0, x2: 100, z2: 0, t: 120, h: 0 });
  store.pushUndo('s2'); store.addPlanWall({ x1: 100, z1: 0, x2: 200, z2: 0, t: 120, h: 0 });
  // Symulacja przycisku "Cofnij sciane": pushUndo + removeLastPlanWall.
  store.pushUndo(i18n.t('plan.undoWall'));
  assert.ok(store.removeLastPlanWall());
  assert.equal(store.planWalls.length, 1);
  store.undo();
  assert.equal(store.planWalls.length, 2, 'undo przywraca ostatnia sciane');
  store.redo();
  assert.equal(store.planWalls.length, 1);
  // Symulacja "Wyczysc sciany".
  store.pushUndo(i18n.t('plan.clearWalls'));
  store.clearPlanWalls();
  assert.equal(store.planWalls.length, 0);
  store.undo();
  assert.equal(store.planWalls.length, 1, 'undo przywraca sciany po czyszczeniu');
});

test('rzut: przeciagniecie otworu na canvasie zapisuje stan sprzed zmiany i undo je cofa', () => {
  resetStore(store);
  store.setRoom(ROOM);
  plan.resetPlanView();
  plan.setPlanTool('select');
  const o = store.addOpening('window', 'back', 0.5, 1200, { winType: 'double' });
  const cv = makeCanvas(800, 600);
  const w = initWithWindowCapture(cv, () => {});
  const s = viewScale(cv);
  const cx = 400, cy = 300 - 1500 * s; // srodek okna na scianie back (z = -1500)
  cv.fire('mousedown', ev(cx, cy));
  w.move(ev(cx + 60, cy));
  w.up(ev(cx + 60, cy));
  const moved = store.getOpening(o.id).pos;
  assert.notEqual(moved, 0.5, 'otwor zostal przeciagniety');
  assert.equal(store.undoStack.length, 1, 'przeciagniecie zapisalo jeden wpis historii');
  store.undo();
  assert.equal(store.getOpening(o.id).pos, 0.5, 'undo przywraca pozycje otworu');
  store.redo();
  assert.equal(store.getOpening(o.id).pos, moved, 'redo ponawia pozycje otworu');
});

test('rzut: dodanie sciany i nazwy narzedziami rzutu zapisuje historie (undo usuwa, redo przywraca)', () => {
  resetStore(store);
  store.setRoom(ROOM);
  plan.resetPlanView();
  plan.setPlanTool('select');
  const cv = makeCanvas(800, 600);
  initWithWindowCapture(cv, () => {});
  const s = viewScale(cv);
  const px = (x) => 400 + x * s;
  const pz = (z) => 300 + z * s;

  plan.setPlanTool('wall');
  cv.fire('mousedown', ev(px(0), pz(0)));
  cv.fire('mousedown', ev(px(1000), pz(0)));
  assert.equal(store.planWalls.length, 1, 'sciana dodana w rzucie');
  store.undo();
  assert.equal(store.planWalls.length, 0, 'undo usuwa sciane dodana w rzucie');
  store.redo();
  assert.equal(store.planWalls.length, 1, 'redo przywraca sciane');

  plan.setPlanTool('label');
  const prevPrompt = globalThis.window.prompt;
  globalThis.window.prompt = () => 'Salon';
  try {
    cv.fire('mousedown', ev(px(200), pz(200)));
  } finally {
    globalThis.window.prompt = prevPrompt;
  }
  assert.equal(store.planLabels.length, 1, 'nazwa dodana w rzucie');
  store.undo();
  assert.equal(store.planLabels.length, 0, 'undo usuwa nazwe dodana w rzucie');
  store.redo();
  assert.equal(store.planLabels.length, 1, 'redo przywraca nazwe');
  plan.setPlanTool('select');
});
