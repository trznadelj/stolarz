// S253: Rzut 2D na telefonie - pinch-to-zoom, pan jednym palcem, przyciski +/- i reset.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as plan from '../../public/js/plan.js';

if (typeof globalThis.window.addEventListener !== 'function') globalThis.window.addEventListener = function () {};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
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
    style: {},
    getContext() { return ctx; },
    getBoundingClientRect() { return { left: 0, top: 0, width: w, height: h }; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    fire(type, ev) { (listeners[type] || []).forEach((fn) => fn(ev)); }
  };
}

// Wspolrzedne kanwy -> swiat wg widoku planu (margin 1000 mm, zoom 1).
function viewScale(canvas) {
  const m = 1000;
  const bw = ROOM.width + 2 * m;
  const bd = ROOM.depth + 2 * m;
  const base = Math.min((canvas.width - 48) / bw, (canvas.height - 48) / bd);
  return base;
}

const touch = (x, y, id) => ({ clientX: x, clientY: y, identifier: id || 1 });
const tev = (touches, changed) => ({
  touches: touches || [],
  changedTouches: changed || touches || [],
  cancelable: true,
  defaultPrevented: false,
  preventDefault() { this.defaultPrevented = true; }
});

function setup() {
  resetStore(store);
  store.setRoom(ROOM);
  plan.resetPlanView();
  plan.setPlanTool('select');
  const cv = makeCanvas(800, 600);
  plan.initPlan(cv, () => {});
  return cv;
}

function assertNear(actual, expected, eps, msg) {
  assert.ok(Math.abs(actual - expected) <= eps, (msg || '') + ' (' + actual + ' != ' + expected + ')');
}

test('S253: pinch dwoma palcami zmienia skale wzgledem srodka miedzy palcami', () => {
  const cv = setup();
  const s = viewScale(cv);
  // Srodek pinch poza srodkiem ekranu: (300,200), dystans 100 px.
  cv.fire('touchstart', tev([touch(250, 200, 1), touch(350, 200, 2)]));
  assert.equal(plan.getPlanViewState(cv).zoom, 1, 'start zoomu = 1');
  // Rozsuwamy palce do dystansu 200 px (2x), srodek bez zmian.
  cv.fire('touchmove', tev([touch(200, 200, 1), touch(400, 200, 2)]));
  const st = plan.getPlanViewState(cv);
  assertNear(st.zoom, 2, 1e-9, 'pinch 2x podnosi skale do 2');
  assert.equal(st.panned, true, 'pinch ustawia panned');
  // Swiat pod srodkiem (300,200) zostaje pod srodkiem po zoomie.
  const wx = (300 - 400) / s;
  const wz = (200 - 300) / s;
  const s2 = s * 2;
  assertNear(st.center.x, wx - (300 - 400) / s2, 1e-6, 'anchor X');
  assertNear(st.center.z, wz - (200 - 300) / s2, 1e-6, 'anchor Z');
  cv.fire('touchend', tev([], [touch(200, 200, 1), touch(400, 200, 2)]));
});

test('S253: pinch ma zakres 0.3x-5x', () => {
  const cv = setup();
  cv.fire('touchstart', tev([touch(300, 300, 1), touch(500, 300, 2)])); // 200 px
  cv.fire('touchmove', tev([touch(0, 300, 1), touch(800, 300, 2)])); // 800 px -> 4x
  assertNear(plan.getPlanViewState(cv).zoom, 4, 1e-9, '4x w zakresie');
  cv.fire('touchmove', tev([touch(-1000, 300, 1), touch(1800, 300, 2)])); // ogromny pinch
  assertNear(plan.getPlanViewState(cv).zoom, 5, 1e-9, 'gorny limit 5x');
  cv.fire('touchend', tev([], [touch(-1000, 300, 1), touch(1800, 300, 2)]));

  plan.resetPlanView();
  cv.fire('touchstart', tev([touch(200, 300, 1), touch(400, 300, 2)])); // 200 px
  cv.fire('touchmove', tev([touch(299, 300, 1), touch(301, 300, 2)])); // 2 px -> 0.01x
  assertNear(plan.getPlanViewState(cv).zoom, 0.3, 1e-9, 'dolny limit 0.3x');
  cv.fire('touchend', tev([], [touch(299, 300, 1), touch(301, 300, 2)]));
});

test('S253: pan jednym palcem przesuwa offset planu, nie zmienia zoomu', () => {
  const cv = setup();
  const s = viewScale(cv);
  cv.fire('touchstart', tev([touch(400, 300, 1)]));
  cv.fire('touchmove', tev([touch(450, 340, 1)]));
  const st = plan.getPlanViewState(cv);
  assert.equal(st.zoom, 1, 'pan nie zmienia zoomu');
  assert.equal(st.panned, true);
  assertNear(st.center.x, -50 / s, 1e-6, 'pan X');
  assertNear(st.center.z, -40 / s, 1e-6, 'pan Z');
  cv.fire('touchend', tev([], [touch(450, 340, 1)]));
});

test('S253: otwor nadal da sie przeciagnac jednym palcem (bez kolizji z panem/pinch)', () => {
  resetStore(store);
  store.setRoom(ROOM);
  plan.resetPlanView();
  plan.setPlanTool('select');
  const o = store.addOpening('window', 'back', 0.5, 1200, { winType: 'double' });
  const cv = makeCanvas(800, 600);
  plan.initPlan(cv, () => {});
  const s = viewScale(cv);
  const cx = 400, cy = 300 - 1500 * s;
  cv.fire('touchstart', tev([touch(cx, cy, 1)]));
  cv.fire('touchmove', tev([touch(cx + 60, cy, 1)]));
  cv.fire('touchend', tev([], [touch(cx + 60, cy, 1)]));
  const moved = store.getOpening(o.id).pos;
  assert.notEqual(moved, 0.5, 'otwor przesuniety dotykiem');
  assert.equal(store.undoStack.length, 1, 'jeden wpis undo');
  const st = plan.getPlanViewState(cv);
  assert.equal(st.zoom, 1, 'przeciaganie otworu nie zoomuje');
  assert.equal(st.panned, false, 'przeciaganie otworu nie panuje planem');
});

test('S253: drugi palec w trakcie przeciagania otworu zaczyna pinch i anuluje drag', () => {
  resetStore(store);
  store.setRoom(ROOM);
  plan.resetPlanView();
  plan.setPlanTool('select');
  const o = store.addOpening('window', 'back', 0.5, 1200, { winType: 'double' });
  const cv = makeCanvas(800, 600);
  plan.initPlan(cv, () => {});
  const s = viewScale(cv);
  const cx = 400, cy = 300 - 1500 * s;
  cv.fire('touchstart', tev([touch(cx, cy, 1)])); // zaczyna drag otworu
  cv.fire('touchstart', tev([touch(300, 300, 1), touch(500, 300, 2)]));
  cv.fire('touchmove', tev([touch(200, 300, 1), touch(600, 300, 2)]));
  assert.equal(store.getOpening(o.id).pos, 0.5, 'otwor nie przesunal sie w pinch');
  assert.ok(plan.getPlanViewState(cv).zoom > 1, 'pinch zoomuje');
  cv.fire('touchend', tev([], [touch(200, 300, 1), touch(600, 300, 2)]));
});

test('S253: zoomPlanBy (przyciski +/-) i resetPlanView', () => {
  const cv = setup();
  assertNear(plan.zoomPlanBy(1.25), 1.25, 1e-9, '+ dziala');
  assertNear(plan.getPlanViewState(cv).zoom, 1.25, 1e-9);
  assertNear(plan.zoomPlanBy(0.8), 1, 1e-9, '- dziala');
  plan.zoomPlanBy(5);
  assertNear(plan.zoomPlanBy(5), 5, 1e-9, '+ nie przekracza 5x');
  plan.zoomPlanBy(0.001);
  assertNear(plan.getPlanViewState(cv).zoom, 0.3, 1e-9, '- nie schodzi pod 0.3x');
  plan.resetPlanView();
  const st = plan.getPlanViewState(cv);
  assertNear(st.zoom, 1, 1e-9, 'reset wraca do 100%');
  assert.equal(st.panned, false, 'reset wraca do srodka');
});

test('S253/S686: UI ma reset 44px w rogu (bez +/- od S686) oraz touch-action na kontenerze', () => {
  const html = readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const css = readFileSync(path.join(ROOT, 'public/style.css'), 'utf8');
  const ui = readFileSync(path.join(ROOT, 'public/js/plan-ui.js'), 'utf8');
  assert.match(html, /id="plan-zoom-ctl"/);
  assert.ok(!html.includes('id="plan-zoom-in"') && !html.includes('id="plan-zoom-out"'), 'S686: przyciski +/- usunięte');
  assert.match(html, /id="plan-zoom-reset"/);
  assert.ok(!ui.includes('zoomPlanBy(1.25)') && !ui.includes('zoomPlanBy(0.8)'), 'S686: brak handlerów +/-');
  assert.match(ui, /plan\.resetPlanView\(\)/);
  assert.match(ui, /plan\.resetPlanView\(\)/);
  assert.match(css, /#plan-full\s*\{[^}]*touch-action:\s*none/);
  assert.match(css, /\.plan-zoom-ctl button\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px/);
  assert.match(css, /\.plan-zoom-ctl\s*\{[^}]*right:\s*14px;[^}]*bottom:/);
});
