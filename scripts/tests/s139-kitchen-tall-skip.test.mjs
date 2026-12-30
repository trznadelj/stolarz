// S139: szafki wiszace (i okap) omijaja slupek / lodowke do zabudowy (tall/fridge) w kreatorze kuchni 2D.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import { ROOM_KITCHEN_RUN } from '../../public/js/rooms-data.js';

function baseRun(over) {
  return Object.assign({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: []
  }, over || {});
}
function setup(run) {
  store.setState(store.emptyState('S139'));
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setOpenings([]);
  kitchen.setKitchenRun(run);
}
const overlaps = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 1;
function wallGroupsFromSvg(svg) {
  const out = [];
  const re = /<g class="kt-item"[^>]*data-x0="(\d+)"[^>]*data-x1="(\d+)"[^>]*data-zone="upper"/g;
  let m;
  while ((m = re.exec(svg))) out.push({ x0: Number(m[1]), x1: Number(m[2]) });
  return out;
}

test('S139: dwie szafki wiszace omijaja slupek (lewa i prawa strona), elewacja tez', () => {
  setup(baseRun({
    upperOffset: 0,
    items: [
      { id: 'k-b1', type: 'base-door', width: 600, height: 720, depth: 560 },
      { id: 'k-tall', type: 'tall', width: 600, height: 2100, depth: 560 },
      { id: 'k-b2', type: 'base-door', width: 600, height: 720, depth: 560 }
    ]
  }));
  const r1 = kitchen.addItem('wall-door');
  const r2 = kitchen.addItem('wall-door');
  assert.equal(r1.ok, true, 'pierwsza szafka dodana');
  assert.equal(r2.ok, true, 'druga szafka dodana');
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const tall = lay.baseItems.find((b) => b.tall);
  assert.ok(tall, 'slupek w rzedzie dolnym');
  assert.equal(tall.x0, 600); assert.equal(tall.x1, 1200);
  assert.equal(lay.wallItems.length, 2, 'dwie szafki gornej');
  assert.equal(lay.wallItems[0].x0, 0, 'pierwsza po lewej slowka'); assert.equal(lay.wallItems[0].x1, 600);
  assert.equal(lay.wallItems[1].x0, 1200, 'druga przeskakuje za slupek'); assert.equal(lay.wallItems[1].x1, 1800);
  for (const w of lay.wallItems) assert.equal(overlaps(w.x0, w.x1, tall.x0, tall.x1), false, 'gorna nie nachodzi na slupek');
  assert.equal(lay.warnTallOverlap, false);
  assert.equal(lay.wallSkippedTall, true, 'oznaczony przeskok za slupek');
  assert.equal(tall.type.zone, 'base', 'slupek nie jest w rzedzie gornym');
  // elewacja: grupa gorna nie rysuje sie nad slupkiem
  const svg = kitchen.buildElevationSVG(lay);
  const groups = wallGroupsFromSvg(svg);
  assert.equal(groups.length, 2, 'dwie grupy gornej w SVG');
  for (const g of groups) assert.equal(overlaps(g.x0, g.x1, 600, 1200), false, 'SVG: gorna poza slupkiem');
});

test('S139: okap nad piekarnikiem omija slupek obok', () => {
  setup(baseRun({
    upperOffset: 0,
    items: [
      { id: 'k-tall', type: 'tall', width: 600, height: 2100, depth: 560 },
      { id: 'k-oven', type: 'oven', width: 600, height: 720, depth: 560, agd: true }
    ]
  }));
  const rh = kitchen.addItem('hood');
  assert.equal(rh.ok, true);
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const tall = lay.baseItems.find((b) => b.type.key === 'tall');
  const hood = lay.wallItems[0];
  assert.equal(hood.type.key, 'hood');
  assert.equal(hood.x0, 600, 'okap nad piekarnikiem (za slupkiem)');
  assert.equal(hood.x1, 1200);
  assert.equal(overlaps(hood.x0, hood.x1, tall.x0, tall.x1), false, 'okap nie nad slupkiem');
  assert.equal(lay.warnTallOverlap, false);
  // kolejna szafka wiszaca ladnie za okapem
  const rw = kitchen.addItem('wall-door');
  assert.equal(rw.ok, true);
  const lay2 = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay2.wallItems[1].x0, 1200);
  assert.equal(lay2.wallItems[1].x1, 1800);
});

test('S139: brak miejsca na szafke wiszaca - odmowa z komunikatem, bez zmian w ukladzie', () => {
  setup(baseRun({
    wallLength: 1200, upperOffset: 0,
    items: [
      { id: 'k-b1', type: 'base-door', width: 600, height: 720, depth: 560 },
      { id: 'k-tall', type: 'tall', width: 600, height: 2100, depth: 560 }
    ]
  }));
  const r1 = kitchen.addItem('wall-door');
  assert.equal(r1.ok, true, 'pierwsza miesci sie po lewej stronie slupka');
  const before = kitchen.getKitchenRun().items.length;
  const r2 = kitchen.addItem('wall-door');
  assert.equal(r2.ok, false, 'druga nie ma miejsca do konca sciany');
  assert.equal(r2.reason, 'no-space');
  const run = kitchen.getKitchenRun();
  assert.equal(run.items.length, before, 'run bez zmian po odmowie');
  const lay = kitchen.computeLayout(run);
  assert.equal(lay.wallItems.length, 1);
  assert.equal(lay.wallItems[0].x1 <= run.wallLength, true, 'gorna nie przekracza sciany');
  assert.equal(lay.overLimit, false, 'brak przekroczenia limitu');
  i18n.setLang('pl');
  assert.ok(i18n.t('kt.warn.noWallSpace').length > 0 && i18n.t('kt.warn.noWallSpace') !== 'kt.warn.noWallSpace', 'komunikat PL istnieje');
  i18n.setLang('en');
  assert.ok(i18n.t('kt.warn.noWallSpace').length > 0 && i18n.t('kt.warn.noWallSpace') !== 'kt.warn.noWallSpace', 'komunikat EN istnieje');
  i18n.setLang('pl');
});

test('S139: brak miejsca gdy slupek zajmuje cala dlugosc sciany', () => {
  setup(baseRun({
    wallLength: 600, upperOffset: 0,
    items: [{ id: 'k-tall', type: 'tall', width: 600, height: 2100, depth: 560 }]
  }));
  const r = kitchen.addItem('wall-door');
  assert.equal(r.ok, false, 'brak miejsca nad slupkiem');
  assert.equal(kitchen.getKitchenRun().items.filter((it) => it.type === 'wall-door').length, 0);
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay.wallItems.length, 0);
});

test('S139: normalny ciag bez slupka - uklad bez zmian', () => {
  setup(baseRun({
    upperOffset: 600,
    items: [
      { id: 'k-b1', type: 'base-door', width: 600, height: 720, depth: 560 },
      { id: 'k-sink', type: 'sink', width: 800, height: 720, depth: 560 },
      { id: 'k-w1', type: 'wall-door', width: 600, height: 700, depth: 320 },
      { id: 'k-hood', type: 'hood', width: 600, height: 360, depth: 300 }
    ]
  }));
  const lay0 = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.deepEqual(lay0.wallItems.map((w) => [w.x0, w.x1]), [[600, 1200], [1200, 1800]], 'bez zmian jak dotad');
  assert.equal(lay0.wallSkippedTall, false);
  assert.equal(lay0.warnTallOverlap, false);
  const add = kitchen.addItem('wall-narrow-150');
  assert.equal(add.ok, true);
  assert.equal(add.x0, 1800); assert.equal(add.x1, 1950);
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay.wallSkippedTall, false);
  assert.equal(lay.hasTall, false);
});

test('S139: istniejacy uklad z szafka gorna nad slupkiem jest rozsuwany, lodowka tez omijana', () => {
  setup(baseRun({
    upperOffset: 0,
    items: [
      { id: 'k-tall', type: 'tall', width: 600, height: 2100, depth: 560 },
      { id: 'k-w1', type: 'wall-door', width: 600, height: 700, depth: 320 }
    ]
  }));
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay.wallItems.length, 1);
  assert.equal(lay.wallItems[0].x0, 600, 'stara szafka przesunieta za slupek');
  assert.equal(lay.wallItems[0].shiftedByTall, true);
  assert.equal(lay.wallSkippedTall, true);
  assert.equal(lay.warnTallOverlap, false);
  const svg = kitchen.buildElevationSVG(lay);
  const groups = wallGroupsFromSvg(svg);
  assert.equal(groups.length, 1);
  assert.equal(overlaps(groups[0].x0, groups[0].x1, 0, 600), false, 'SVG nie rysuje gornej nad slupkiem');
  // lodowka do zabudowy traktowana jak slupek
  setup(baseRun({
    upperOffset: 0,
    items: [
      { id: 'k-fridge', type: 'fridge', width: 600, height: 2100, depth: 560 },
      { id: 'k-w1', type: 'wall-door', width: 600, height: 700, depth: 320 }
    ]
  }));
  const layF = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(layF.baseItems.find((b) => b.type.key === 'fridge').tall, true);
  assert.equal(layF.wallItems[0].x0, 600, 'gorna za lodowka');
  assert.equal(layF.wallItems.every((w) => w.type.zone === 'wall'), true, 'tall/fridge nie trafiaja do rzedu gornego');
  // stary przyklad kuchni nadal poprawny
  setup(JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN['Kuchnia'])));
  const ex = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(ex.warnTallOverlap, false);
  for (const w of ex.wallItems) {
    if (w.type && w.type.empty) continue; // S719: puste miejsce górne (dawny upperOffset) może zachodzić na słupek
    for (const t of ex.baseItems.filter((b) => b.tall)) {
      assert.equal(overlaps(w.x0, w.x1, t.x0, t.x1), false, 'przyklad: gorna poza slupkiem');
    }
  }
});
