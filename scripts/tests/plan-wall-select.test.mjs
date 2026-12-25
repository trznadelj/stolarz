import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as plan from '../../public/js/plan.js';
import * as i18n from '../../public/js/i18n.js';

const approx = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 0.01 : tol);

// ——— Minimalny canvas + zdarzenia okna do testów interakcji rzutu ———
const winListeners = {};
if (typeof globalThis.addEventListener !== 'function') {
  globalThis.addEventListener = (type, fn, capture) => {
    const key = type + (capture ? ':capture' : '');
    (winListeners[key] = winListeners[key] || []).push(fn);
  };
  globalThis.removeEventListener = (type, fn, capture) => {
    const key = type + (capture ? ':capture' : '');
    winListeners[key] = (winListeners[key] || []).filter((f) => f !== fn);
  };
}
function dispatchWin(type, ev) {
  for (const key of [type, type + ':capture']) {
    for (const fn of (winListeners[key] || []).slice()) fn(ev);
  }
}
const ctx2d = new Proxy({}, {
  get(target, prop) {
    if (prop === 'measureText') return (s) => ({ width: String(s || '').length * 7 });
    if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} });
    return () => {};
  },
  set() { return true; }
});
function makeCanvas(w, h) {
  const listeners = {};
  return {
    width: w || 1200, height: h || 800, style: {},
    getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height }; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    dispatch(type, ev) { (listeners[type] || []).forEach((fn) => fn(ev)); },
    getContext() { return ctx2d; }
  };
}
// Odwzorowanie planBounds/view() z plan.js (do przeliczenia mm -> piksele canvasu).
function viewOf(canvas) {
  const w = (store.room && store.room.width) || 3000, d = (store.room && store.room.depth) || 3000;
  const b = { minX: -w / 2, maxX: w / 2, minZ: -d / 2, maxZ: d / 2 };
  (store.planWalls || []).forEach((pw) => {
    b.minX = Math.min(b.minX, pw.x1, pw.x2); b.maxX = Math.max(b.maxX, pw.x1, pw.x2);
    b.minZ = Math.min(b.minZ, pw.z1, pw.z2); b.maxZ = Math.max(b.maxZ, pw.z1, pw.z2);
  });
  const m = 1000, pad = 24;
  const minX = b.minX - m, maxX = b.maxX + m, minZ = b.minZ - m, maxZ = b.maxZ + m;
  const bw = maxX - minX, bd = maxZ - minZ;
  const s = Math.min((canvas.width - 2 * pad) / bw, (canvas.height - 2 * pad) / bd);
  const cxW = (minX + maxX) / 2, czW = (minZ + maxZ) / 2;
  return {
    s,
    px: (x) => canvas.width / 2 + (x - cxW) * s,
    pz: (z) => canvas.height / 2 + (z - czW) * s
  };
}
function clickWorld(canvas, x, z, type) {
  const v = viewOf(canvas);
  const ev = {
    type: type || 'mousedown', button: 0, clientX: v.px(x), clientY: v.pz(z),
    shiftKey: false, altKey: false, ctrlKey: false, metaKey: false,
    preventDefault() {}, target: canvas
  };
  canvas.dispatch(ev.type, ev);
  return ev;
}
function setupBasic() {
  resetStore(store);
  store.setRoom({ width: 4000, height: 2600, depth: 3000 });
  store.setWorkMode('plan');
  const w1 = { x1: -800, z1: 0, x2: 800, z2: 0, t: 120, h: 0 };
  const w2 = { x1: 0, z1: -600, x2: 0, z2: 600, t: 180, h: 0 };
  store.addPlanWall(w1);
  store.addPlanWall(w2);
  return { w1, w2 };
}

test('S147: hit-test muru dzialowego z punktu (grubosc/2 + margines w px)', () => {
  const { w1, w2 } = setupBasic();
  // w1: pozioma z=0, t=120 -> polowa 60 mm
  assert.equal(plan.planWallHitAt(-400, 50, { marginPx: 0, scale: 1 }).wall, w1, 'wewnatrz pasa sciany');
  assert.equal(plan.planWallHitAt(-400, 61, { marginPx: 0, scale: 1 }), null, 'poza pasem bez marginesu');
  assert.equal(plan.planWallHitAt(-400, 65, { scale: 1, marginPx: 9 }).wall, w1, 'margines 9 px przy skali 1 px/mm');
  assert.equal(plan.planWallHitAt(-400, 70, { scale: 1, marginPx: 9 }), null);
  // przy skali 0.1 px/mm margines 9 px = 90 mm -> punkt 140 mm od osi (80 mm od lica) trafia
  assert.equal(plan.planWallHitAt(-400, 140, { scale: 0.1, marginPx: 9 }).wall, w1);
  assert.equal(plan.planWallHitAt(-400, 151, { scale: 0.1, marginPx: 9 }), null);
  // w2 pionowa t=180 -> polowa 90
  assert.equal(plan.planWallHitAt(80, -300, { scale: 1, marginPx: 0 }).wall, w2);
  assert.equal(plan.planWallHitAt(91, -300, { scale: 1, marginPx: 0 }), null);
  // poza koncami odcinka (koniec x=800) z marginesem
  assert.equal(plan.planWallHitAt(850, 0, { scale: 1, marginPx: 9 }).wall, w1, 'koncowka sciany: Polowa grubosci + margines');
  assert.equal(plan.planWallHitAt(870, 0, { scale: 1, marginPx: 9 }), null, '70 mm za koncem > 60 + 9 mm');
  // w poblizu skrzyzowania (0,0) blizej osi w2? obie maja dystans 0 -> pierwsza (w1)
  assert.ok(plan.planWallHitAt(0, 0, { scale: 1 }).wall);
});

test('S147: hit-test 4 scian pomieszczenia + wspolny hitWallAt', () => {
  setupBasic();
  assert.equal(plan.roomWallHitAt(0, -1560, { marginPx: 0 }).side, 'back');
  assert.equal(plan.roomWallHitAt(0, 1560, { marginPx: 0 }).side, 'front');
  assert.equal(plan.roomWallHitAt(-2060, 0, { marginPx: 0 }).side, 'left');
  assert.equal(plan.roomWallHitAt(2060, 0, { marginPx: 0 }).side, 'right');
  assert.equal(plan.roomWallHitAt(0, 0, { marginPx: 0 }), null, 'srodek pokoju to nie sciana');
  // margines 9 px przy skali 0.1 px/mm = 90 mm od lica wewnetrznego
  assert.equal(plan.roomWallHitAt(0, -1470, { marginPx: 0 }), null);
  assert.equal(plan.roomWallHitAt(0, -1470, { scale: 0.1, marginPx: 9 }).side, 'back');
  // wspolny hit: mur dzialowy wygrywa z pasem sciany pokoju tam, gdzie lezy blizej
  const hit = plan.hitWallAt(0, -1560, { marginPx: 0 });
  assert.equal(hit.kind, 'roomWall');
  assert.equal(plan.hitWallAt(0, 0, { marginPx: 0 }).kind, 'planWall');
});

test('S147: klik w rzucie zaznacza mur dzialowy i sciane pomieszczenia, Esc odznacza', () => {
  const { w1 } = setupBasic();
  const canvas = makeCanvas();
  plan.initPlan(canvas, () => {});
  plan.setPlanTool('select');
  // klik w srodek w1 (z=0) -> zaznaczony mur dzialowy
  clickWorld(canvas, -200, 0);
  let sel = plan.getSelectedWall();
  assert.ok(sel, 'mur zaznaczony');
  assert.equal(sel.kind, 'planWall');
  assert.equal(sel.wall, w1);
  // Esc odznacza
  assert.equal(plan.handlePlanWallKey({ key: 'Escape', target: { tagName: 'CANVAS' } }), true);
  assert.equal(plan.getSelectedWall(), null);
  // klik w pas sciany pokoju (back) -> roomWall
  clickWorld(canvas, 500, -1560);
  sel = plan.getSelectedWall();
  assert.ok(sel, 'sciana pokoju zaznaczona');
  assert.equal(sel.kind, 'roomWall');
  assert.equal(sel.side, 'back');
  assert.equal(plan.roomWallLength('back', store.room), 4000);
  // klik w pusty srodek pokoju -> odznaczenie
  clickWorld(canvas, 900, 900);
  assert.equal(plan.getSelectedWall(), null);
});

test('S147: otwor ma priorytet nad sciana pod nim (klik w okno zaznacza okno)', () => {
  setupBasic();
  const o = store.addOpening('window', 'back', 0.5, 1200, { winType: 'double' });
  const canvas = makeCanvas();
  let changes = 0;
  plan.initPlan(canvas, () => { changes++; });
  plan.setPlanTool('select');
  // klik w okno na scianie tylnej (srodek okna + pas sciany)
  clickWorld(canvas, 0, -1560);
  assert.equal(plan.getSelectedOpeningId(), o.id, 'zaznaczone okno');
  assert.equal(plan.getSelectedWall(), null, 'sciana pod oknem nie jest zaznaczona');
  // klik obok okna, w ta sama sciane -> sciana pokoju
  clickWorld(canvas, 1500, -1560);
  assert.equal(plan.getSelectedOpeningId(), null);
  const sel = plan.getSelectedWall();
  assert.ok(sel && sel.kind === 'roomWall' && sel.side === 'back');
  // ponowny klik w okno -> wraca okno i czysci zaznaczenie sciany
  clickWorld(canvas, 0, -1560);
  assert.equal(plan.getSelectedOpeningId(), o.id);
  assert.equal(plan.getSelectedWall(), null);
});

test('S147: edycja grubosci i wysokosci zaznaczonej sciany + undo/redo', () => {
  const { w1 } = setupBasic();
  const canvas = makeCanvas();
  let changes = 0;
  plan.initPlan(canvas, () => { changes++; });
  plan.setPlanTool('select');
  clickWorld(canvas, -400, 0);
  assert.equal(plan.getSelectedWall().wall, w1);
  assert.equal(w1.t, 120);
  assert.equal(w1.h, 0);
  // grubosc
  plan.setPlanWallProps({ t: 240 }, 'plan.wall.undoThickness');
  assert.equal(store.planWalls.find((w) => w === w1).t, 240);
  // wysokosc (0 = pelna -> 1400)
  plan.setPlanWallProps({ h: 1400 }, 'plan.wall.undoHeight');
  assert.equal(w1.h, 1400);
  assert.ok(changes >= 2, 'zmiana wlasciwosci powiadamia o zmianie');
  // undo wraca wysokosc, potem grubosc
  store.undo();
  assert.equal(store.planWalls[0].h, 0);
  assert.equal(store.planWalls[0].t, 240);
  store.undo();
  assert.equal(store.planWalls[0].t, 120);
  store.redo();
  assert.equal(store.planWalls[0].t, 240);
  // walidacja zakresow
  plan.selectPlanWall({ kind: 'planWall', wall: store.planWalls[0] });
  plan.setPlanWallProps({ t: 10 });
  assert.equal(store.planWalls[0].t, 40, 'grubosc min 40 mm');
  plan.setPlanWallProps({ t: 900 });
  assert.equal(store.planWalls[0].t, 500, 'grubosc max 500 mm');
  plan.setPlanWallProps({ h: -20 });
  assert.equal(store.planWalls[0].h, 0, 'wysokosc min 0 (pelna)');
});

test('S147: Delete usuwa zaznaczony mur, undo go przywraca; sciany pokoju nie usuwa', () => {
  const { w1, w2 } = setupBasic();
  const canvas = makeCanvas();
  plan.initPlan(canvas, () => {});
  plan.setPlanTool('select');
  clickWorld(canvas, -400, 0);
  assert.equal(plan.getSelectedWall().wall, w1);
  assert.equal(plan.handlePlanWallKey({ key: 'Delete', target: { tagName: 'CANVAS' } }), true);
  assert.equal(store.planWalls.length, 1);
  assert.equal(store.planWalls[0], w2);
  assert.equal(plan.getSelectedWall(), null);
  // undo przywraca usunieta sciane
  store.undo();
  assert.equal(store.planWalls.length, 2);
  assert.ok(store.planWalls.some((w) => approx(w.x1, w1.x1) && approx(w.x2, w1.x2) && approx(w.t, 120)), 'mur wrocil');
  // Backspace tez dziala na zaznaczonym murze
  plan.setPlanTool('select');
  const w3 = store.planWalls.find((w) => approx(w.z1, 0) && approx(w.z2, 0));
  plan.selectPlanWall({ kind: 'planWall', wall: w3 });
  assert.equal(plan.handlePlanWallKey({ key: 'Backspace', target: { tagName: 'CANVAS' } }), true);
  assert.equal(store.planWalls.length, 1);
  // sciana pomieszczenia nie jest usuwana Delete (klawisz przechwycony, mur zostaje)
  plan.selectPlanWall({ kind: 'roomWall', side: 'front' });
  const before = store.planWalls.length;
  assert.equal(plan.handlePlanWallKey({ key: 'Delete', target: { tagName: 'CANVAS' } }), true);
  assert.equal(store.planWalls.length, before);
  assert.ok(plan.getSelectedWall() && plan.getSelectedWall().kind === 'roomWall');
  // w polu tekstowym Delete nie dziala
  assert.equal(plan.handlePlanWallKey({ key: 'Delete', target: { tagName: 'INPUT' } }), false);
});

test('S147: przeciaganie konca sciany (uchwyt) zmienia dlugosc i undo przywraca', () => {
  setupBasic();
  const canvas = makeCanvas();
  let changes = 0;
  plan.initPlan(canvas, () => { changes++; });
  plan.setPlanTool('select');
  clickWorld(canvas, -200, 0);
  const w = plan.getSelectedWall().wall;
  assert.equal(w.x2, 800);
  // mousedown przy uchwycie konca x2,z2 = (800, 0)
  const v = viewOf(canvas);
  const endPx = { x: v.px(800), y: v.pz(0) };
  // cel: (1100, 300) -> snap do siatki 10 mm
  const target = { x: v.px(1100), y: v.pz(300) };
  const down = { button: 0, clientX: endPx.x, clientY: endPx.y, shiftKey: false, altKey: false, preventDefault() {}, target: canvas };
  canvas.dispatch('mousedown', down);
  dispatchWin('mousemove', { clientX: target.x, clientY: target.y, shiftKey: false, altKey: false });
  dispatchWin('mouseup', { button: 0, clientX: target.x, clientY: target.y });
  assert.ok(approx(w.x2, 1100, 10), 'x2 przesuniety: ' + w.x2);
  assert.ok(approx(w.z2, 300, 10), 'z2 przesuniety: ' + w.z2);
  assert.ok(approx(w.x1, -800, 0.01) && approx(w.z1, 0, 0.01), 'drugi koniec bez zmian');
  assert.ok(changes >= 1);
  store.undo();
  assert.ok(store.planWalls.some((x) => approx(x.x1, -800) && approx(x.x2, 800) && approx(x.z2, 0)), 'undo przywraca koniec');
});

test('S147: i18n klucze sciany maja PL i EN', () => {
  for (const lang of ['pl', 'en']) {
    i18n.setLang(lang);
    for (const key of ['plan.wall.panelTitle', 'plan.wall.roomTitle', 'plan.wall.length', 'plan.wall.thickness', 'plan.wall.height', 'plan.wall.endpoints', 'plan.wall.delHint', 'plan.wall.delete', 'plan.wall.roomBtn', 'plan.wall.roomInfo', 'plan.wall.slopeInfo', 'plan.wall.tag', 'plan.wall.undoMove', 'plan.wall.undoThickness', 'plan.wall.undoHeight', 'plan.wall.undoDelete']) {
      assert.notEqual(i18n.t(key), key, 'brak tlumaczenia ' + lang + ' dla ' + key);
    }
  }
  i18n.setLang('pl');
});
