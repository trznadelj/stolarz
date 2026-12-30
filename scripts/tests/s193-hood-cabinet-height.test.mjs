// S193: szafka nad okapem w kreatorze kuchni — 700 mm jak inne szafki wiszące, jeden rząd frontów, hoodFull ignorowane.
import test from 'node:test';
import { kitchenSource } from './kitchen-src.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as templates from '../../public/js/templates.js';

function baseRun(items) {
  return {
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: items || []
  };
}
function setup(run) {
  store.setState(store.emptyState('S193'));
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setOpenings([]);
  kitchen.setKitchenRun(run);
}

test('S193: typy okapowe mają 700 mm jak szafka wisząca (wall-door)', () => {
  const wall = kitchen.KITCHEN_TYPES.find((t) => t.key === 'wall-door');
  assert.ok(wall);
  assert.equal(wall.h, 700);
  ['hood', 'hood-500-1', 'hood-600-1', 'hood-900-2'].forEach((key) => {
    const t = kitchen.KITCHEN_TYPES.find((x) => x.key === key);
    assert.ok(t, 'typ ' + key);
    assert.equal(t.kind, 'szafka-pod-okap');
    assert.equal(t.h, wall.h, key + ': 700 mm jak wall-door');
  });
});

test('S193: addItem hood daje 700 mm, ten sam górny poziom co wall-door', () => {
  setup(baseRun([]));
  const r = kitchen.addItem('hood');
  assert.equal(r.ok, true);
  const it = kitchen.getKitchenRun().items.find((x) => x.type === 'hood');
  assert.equal(it.height, 700);
  kitchen.addItem('wall-door');
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const hood = lay.wallItems.find((w) => w.type.key === 'hood');
  const wall = lay.wallItems.find((w) => w.type.key === 'wall-door');
  assert.equal(hood.height, 700);
  assert.equal(hood.effH, 700);
  assert.equal(wall.height, 700);
  assert.equal(kitchen.WALL_BASE_Y + hood.effH, kitchen.WALL_BASE_Y + wall.effH, 'ta sama wysokość / górna krawędź');
  const svg = kitchen.buildElevationSVG(lay);
  assert.match(svg, /data-type="hood"[^>]*data-height="700"/);
  assert.ok(!/data-height="1050"/.test(svg));
});

test('S193: hoodFull ignorowane w układzie, elewacji i 3D — jeden rząd frontów', () => {
  setup(baseRun([{ id: 'k-hood', type: 'hood', width: 600, height: 700, depth: 300 }]));
  const lay0 = kitchen.computeLayout(kitchen.getKitchenRun());
  const svg0 = kitchen.buildElevationSVG(lay0);
  kitchen.getKitchenRun().items[0].hoodFull = true;
  const lay1 = kitchen.computeLayout(kitchen.getKitchenRun());
  const svg1 = kitchen.buildElevationSVG(lay1);
  assert.equal(lay1.wallItems[0].height, 700);
  assert.equal(lay1.wallItems[0].effH, 700);
  assert.equal(lay1.wallItems[0].hoodFull, undefined, 'brak pola hoodFull w układzie (S491)');
  assert.equal(svg1, svg0, 'włączenie hoodFull nic nie zmienia w elewacji');
  // 3D: 2 fronty, nie 4
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gh = (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenItemId === 'k-hood');
  assert.ok(gh);
  const els = store.state.elements.filter((e) => e.groupId === gh.id);
  assert.equal(els.filter((e) => e.type === 'door').length, 2, 'jeden rząd: 2 fronty');
  assert.ok(els.filter((e) => e.type === 'door').every((d) => Math.abs(d.height - 694) < 0.01));
  assert.ok(els.some((e) => e.type === 'panel' && Math.abs(e.height - 664) < 0.01), 'bok 664');
  assert.ok(!els.some((e) => e.type === 'door' && (Math.abs(e.height - 358) < 2 || Math.abs(e.height - 682) < 2)), 'brak podziału dolny/górny');
  assert.ok(els.some((e) => e.appliance === 'hoodbuilt'), 'okap podszafkowy nadal jest');
  // szablon: hoodFull ignorowane
  const a = templates.generateFor('szafka-pod-okap', { materialId: 'm-white18', width: 600, height: 700, depth: 300, thickness: 18, doors: 2, hood: true, hoodFull: true });
  const b = templates.generateFor('szafka-pod-okap', { materialId: 'm-white18', width: 600, height: 700, depth: 300, thickness: 18, doors: 2, hood: true });
  assert.equal(a.filter((e) => e.type === 'door').length, 2);
  assert.deepEqual(a.filter((e) => e.type === 'door').map((e) => Math.round(e.height)), b.filter((e) => e.type === 'door').map((e) => Math.round(e.height)));
});

test('S193: okap podszafkowy (postOkap) działa i można go wyłączyć', () => {
  const on = templates.generateFor('szafka-pod-okap', { materialId: 'm-white18', width: 600, height: 700, depth: 300, thickness: 18, doors: 2, hood: true });
  assert.equal(on.filter((e) => e.appliance === 'hoodbuilt').length, 1);
  const off = templates.generateFor('szafka-pod-okap', { materialId: 'm-white18', width: 600, height: 700, depth: 300, thickness: 18, doors: 2, hood: false });
  assert.equal(off.filter((e) => e.appliance === 'hoodbuilt').length, 0);
});

test('S193: stare projekty z hoodFull i 360 mm działają — migracja do 700, jeden rząd', () => {
  setup(baseRun([{ id: 'k-old', type: 'hood', width: 600, height: 360, depth: 300, hoodFull: true }]));
  const run = kitchen.getKitchenRun();
  assert.equal(run.items[0].height, 700, '360 → 700');
  const lay = kitchen.computeLayout(run);
  assert.equal(lay.wallItems[0].height, 700);
  assert.equal(lay.wallItems[0].hoodFull, undefined, 'brak pola hoodFull w układzie (S491)');
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gh = (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenItemId === 'k-old');
  assert.ok(gh, 'grupa w 3D');
  const els = store.state.elements.filter((e) => e.groupId === gh.id);
  assert.equal(els.filter((e) => e.type === 'door').length, 2, '2 fronty zamiast 4');
  assert.ok(els.some((e) => e.appliance === 'hoodbuilt'));
  // S425: martwy checkbox usunięty z panelu
  const kSrc = kitchenSource();
  assert.ok(!kSrc.includes('kt-sel-hoodfull') && !kSrc.includes('it.hoodFull = v'), 'brak checkboxa hoodFull (S425)');
});
