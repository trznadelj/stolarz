import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as geom from '../../public/js/plan-openings.js';
import * as render from '../../public/js/plan-render.js';
import * as i18n from '../../public/js/i18n.js';
import { windowDims } from '../../public/js/window-types.js';

const approx = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 0.01 : tol);

test('okna: windowDims uwzglednia nadpisania w/h/sill (parapet 0 tez)', () => {
  const d0 = windowDims({ winType: 'single', w: 950, h: 1400, sill: 800 });
  assert.equal(d0.w, 950);
  assert.equal(d0.h, 1400);
  assert.equal(d0.sill, 800);
  assert.equal(d0.top, 2200);
  const bal = windowDims({ winType: 'balcony', sill: 0 });
  assert.equal(bal.sill, 0);
  const zero = windowDims({ winType: 'double', sill: 0 });
  assert.equal(zero.sill, 0, 'parapet 0 nie moze wrocic do domyslnego 1000');
  const bad = windowDims({ winType: 'double', h: -5, sill: -10 });
  assert.equal(bad.h, 1200);
  assert.equal(bad.sill, 1000);
});

test('otwory: konwersja pozycji store (0..1) <-> odleglosc srodka od poczatku sciany (mm)', () => {
  const room = { width: 4000, height: 2500, depth: 3000 };
  const o = { id: 'w1', type: 'window', wall: 'back', winType: 'double', pos: 0.25 };
  assert.equal(geom.wallLen('front', room), 4000);
  assert.equal(geom.wallLen('back', room), 4000);
  assert.equal(geom.wallLen('left', room), 3000);
  assert.equal(geom.wallLen('right', room), 3000);
  assert.equal(geom.openingCenterMm(o, room), 1000);
  assert.equal(geom.posFromCenter(2000, 'back', room), 0.5);
  assert.equal(geom.posFromCenter(750, 'left', room), 0.25);
  assert.equal(geom.openingCenterMm({ ...o, wall: 'left', pos: 0.5 }, room), 1500);
  assert.equal(geom.openingCenterMm({ ...o, pos: 2 }, room), 4000, 'pos poza zakresem jest ograniczany do sciany');
  assert.equal(geom.openingBounds(o, room).start, 400);
  assert.equal(geom.openingBounds(o, room).end, 1600);
});

test('otwory: snap 10 mm i clamp srodka do sciany', () => {
  const room = { width: 4000, height: 2500, depth: 3000 };
  const o = { id: 'w1', type: 'window', wall: 'back', winType: 'double', pos: 0.5 };
  assert.equal(geom.snapMm(1234, 10), 1230);
  assert.equal(geom.snapMm(1235, 10), 1240);
  assert.equal(geom.snapMm(1199), 1200);
  const lo = geom.clampOpeningCenter(o, -500, room, [o]);
  assert.equal(lo.center, 600);
  assert.equal(lo.clamped, true);
  assert.ok(approx(lo.pos, 0.15, 1e-6));
  const hi = geom.clampOpeningCenter(o, 9999, room, [o]);
  assert.equal(hi.center, 3400);
  assert.ok(approx(hi.pos, 0.85, 1e-6));
  const mid = geom.clampOpeningCenter(o, 2000, room, [o]);
  assert.equal(mid.center, 2000);
  assert.equal(mid.clamped, false);
  const res = geom.resolveOpeningCenter(o, 1234, room, [o], { snap: true, step: 10 });
  assert.equal(res.ok, true);
  assert.equal(res.center, 1230);
  assert.equal(res.clamped, true);
});

test('otwory: clamp przy przeciaganiu nie nachodzi na inny otwor i nie przeskakuje przez niego', () => {
  const room = { width: 6000, height: 2500, depth: 3000 };
  resetStore(store);
  store.setRoom(room);
  const a = store.addOpening('window', 'back', 0.5, 1200, { winType: 'double' }); // srodek 3000, [2400..3600]
  const b = store.addOpening('window', 'back', 1 / 6, 1200, { winType: 'double' }); // srodek 1000, [400..1600]
  // bez drag: mozna przeskoczyc na druga strone otworu a (srodek 5000)
  const jump = geom.resolveOpeningCenter(b, 5000, room, store.openings, { snap: false });
  assert.equal(jump.ok, true);
  assert.equal(jump.center, 5000);
  assert.equal(geom.overlapsAny(b, jump.center, 1200, room, store.openings), false);
  // z drag: zostaje w swoim przedziale i zatrzymuje sie na krawedzi otworu a
  const drag = geom.resolveOpeningCenter(b, 5000, room, store.openings, { snap: false, drag: true });
  assert.equal(drag.ok, true);
  assert.equal(drag.center, 1800, 'b [1200..2400] styka sie z a [2400..3600]');
  assert.equal(geom.overlapsAny(b, drag.center, 1200, room, store.openings), false);
  // za sciana -> clamp do krawedzi sciany
  const edge = geom.resolveOpeningCenter(b, -999, room, store.openings, { snap: false, drag: true });
  assert.equal(edge.center, 600);
  assert.equal(edge.clamped, true);
  // nachodzenie wprost
  assert.equal(geom.overlapsAny(b, 3000, 1200, room, store.openings), true);
  const styk = geom.freeCenterIntervals(b, 1200, room, store.openings);
  assert.ok(styk.some(([x0, x1]) => approx(x0, 600, 0.01) && approx(x1, 1800, 0.01)));
  assert.ok(styk.some(([x0, x1]) => approx(x0, 4200, 0.01) && approx(x1, 5400, 0.01)));
});

test('otwory: walidacja rozmiaru okna (szerokosc, wysokosc, parapet, nachodzenie)', () => {
  const room = { width: 4000, height: 2500, depth: 3000 };
  resetStore(store);
  store.setRoom(room);
  const a = store.addOpening('window', 'back', 0.25, 1200, { winType: 'double' }); // srodek 1000
  const b = store.addOpening('window', 'back', 0.625, 1200, { winType: 'double' }); // srodek 2500
  assert.ok(geom.validateOpeningSize(a, { w: 150, h: 1200, sill: 1000 }, room, store.openings).errors.includes('wMin'));
  assert.ok(geom.validateOpeningSize(a, { w: 5000, h: 1200, sill: 1000 }, room, store.openings).errors.includes('wMax'));
  assert.ok(geom.validateOpeningSize(a, { w: 1200, h: 2200, sill: 1000 }, room, store.openings).errors.includes('hMax'));
  assert.ok(geom.validateOpeningSize(a, { w: 1200, h: 1500, sill: 1000 }, room, store.openings).ok, '1500 + 1000 = 2500 miesci sie');
  assert.ok(geom.validateOpeningSize(a, { w: 1200, h: 2200, sill: 0 }, room, store.openings).ok);
  assert.ok(geom.validateOpeningSize(a, { w: 1200, h: 100, sill: 0 }, room, store.openings).errors.includes('hMin'));
  assert.ok(geom.validateOpeningSize(a, { w: 1200, h: 1200, sill: -1 }, room, store.openings).errors.includes('sillMin'));
  assert.ok(geom.validateOpeningSize(a, { w: NaN, h: 1200, sill: 1000 }, room, store.openings).errors.includes('num'));
  // szerokosc 2000 w b (srodek 2500) nachodzi na a [400..1600]: b [1500..3500]
  assert.ok(geom.validateOpeningSize(b, { w: 2000, h: 1200, sill: 1000 }, room, store.openings).errors.includes('wOverlap'));
  // szerokosc 1800: b [1600..3400] styka sie z a [400..1600]
  const touch = geom.validateOpeningSize(b, { w: 1800, h: 1200, sill: 1000 }, room, store.openings);
  assert.equal(touch.ok, true);
  // poszerzenie przy krawedzi sciany: przesuwa srodek do wolnego miejsca
  resetStore(store);
  store.setRoom(room);
  const c = store.addOpening('window', 'back', 0.15, 600, { winType: 'double' }); // srodek 600
  const grow = geom.validateOpeningSize(c, { w: 1400, h: 1200, sill: 1000 }, room, store.openings);
  assert.equal(grow.ok, true);
  assert.equal(grow.center, 700);
});

test('store: updateOpening/removeOpening + undo/redo przywraca otwory', () => {
  const room = { width: 4000, height: 2500, depth: 3000 };
  resetStore(store);
  store.setRoom(room);
  const o = store.addOpening('window', 'back', 0.5, 1200, { winType: 'double' });
  store.pushUndo('Zmiana otworu');
  store.updateOpening(o.id, { pos: 0.25, w: 1000, h: 1300, sill: 800 });
  assert.equal(store.getOpening(o.id).pos, 0.25);
  assert.equal(store.getOpening(o.id).w, 1000);
  store.updateOpening(o.id, { w: undefined });
  assert.equal('w' in store.getOpening(o.id), false, 'undefined usuwa nadpisanie');
  store.undo();
  assert.equal(store.getOpening(o.id).pos, 0.5);
  assert.equal(store.getOpening(o.id).w, 1200);
  assert.equal('h' in store.getOpening(o.id), false);
  store.redo();
  assert.equal(store.getOpening(o.id).pos, 0.25);
  assert.equal(store.getOpening(o.id).h, 1300);
  assert.equal(store.getOpening(o.id).sill, 800);
  assert.equal(store.removeOpening(o.id).id, o.id);
  assert.equal(store.getOpening(o.id), null);
});

test('plan-render: etykieta otworu z wymiarami + nadpisania w/h/sill w modelu', () => {
  const room = { width: 4000, height: 2500, depth: 3000 };
  resetStore(store);
  store.setRoom(room);
  const o = store.addOpening('window', 'back', 0.5, 1200, { winType: 'double' });
  let model = render.computePlanModel();
  let prims = render.buildPlanPrimitives({ model, dims: true, grid: false, title: false });
  const lab = prims.find((p) => p.g === 'plan-opening-label');
  assert.ok(lab, 'etykieta otworu na rysunku');
  assert.ok(lab.text.includes('1200×1200'), 'wymiary okna: ' + lab.text);
  const primsNo = render.buildPlanPrimitives({ model, dims: false, grid: false, title: false });
  assert.equal(primsNo.some((p) => p.g === 'plan-opening-label'), false, 'bez wymiarow brak etykiet');
  store.updateOpening(o.id, { w: 1000, h: 1400, sill: 800 });
  model = render.computePlanModel();
  const op = model.openings.find((x) => x.id === o.id);
  assert.equal(op.len, 1000);
  assert.equal(op.h, 1400);
  assert.equal(op.sill, 800);
  prims = render.buildPlanPrimitives({ model, dims: true, grid: false, title: false });
  assert.equal(prims.find((p) => p.g === 'plan-opening-label').text, '1000×1400');
});

test('i18n: wszystkie komunikaty bledow otworu maja PL i EN', () => {
  for (const lang of ['pl', 'en']) {
    i18n.setLang(lang);
    for (const key of Object.values(geom.OPENING_ERROR_KEYS)) {
      assert.notEqual(i18n.t(key), key, 'brak tlumaczenia ' + lang + ' dla ' + key);
    }
    for (const key of ['opening.width', 'opening.height', 'opening.sill', 'opening.posCenter', 'opening.hint', 'opening.posClamped', 'opening.undoMove', 'opening.undoSize', 'opening.undoType', 'opening.undoAdd', 'opening.undoDelete']) {
      assert.notEqual(i18n.t(key), key, 'brak tlumaczenia ' + lang + ' dla ' + key);
    }
  }
  i18n.setLang('pl');
});
