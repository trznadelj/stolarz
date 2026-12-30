// S267: liczba zawiasów wg wysokości frontu (praktyka) + wąskie skrzydła (maks. 3) + szafki wiszące (górne) 2 zamiast 3.
// Kuchnia zielona (preset „Kuchnia”): słupek 444×1961 → 3 zamiast 5; szafki górne 1044 → 2 zamiast 3. (S295: słupek stoi na nóżkach 100 mm → front 1861.)
// Kuchnia szałwiowa (?demo=kuchnia-szawlowa): słupek 331×2494 → 3; szafki górne 1044 → 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as templates from '../../public/js/templates.js';
import { ROOM_KITCHEN_RUN } from '../../public/js/rooms-data.js';
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM } from '../../public/js/demo-kuchnia-szawlowa.js';
import { hingeCountForHeight, hingeCountForDoor, isWallCabinetKind, HINGE_NARROW_MAX_W } from '../../public/js/hinge.js';

const doors = () => (store.state.elements || []).filter((e) => e && e.type === 'door');
const groupOf = (d) => (store.state.groups || []).find((g) => g.id === d.groupId) || {};

function buildPresetKuchnia() {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  kitchen.setKitchenRun(JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN['Kuchnia'])));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
}

function buildDemoSzawlowa() {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: KUCHNIA_SZAWLOWA_ROOM.width, height: KUCHNIA_SZAWLOWA_ROOM.height, depth: KUCHNIA_SZAWLOWA_ROOM.depth });
  return buildKuchniaSzawlowa();
}

test('S267: reguła wg wysokości frontu (mm): <=900 → 2, 900–1600 → 3, 1600–2000 → 4, >2000 → 5', () => {
  const cases = [[300, 2], [600, 2], [900, 2], [901, 3], [1200, 3], [1600, 3], [1601, 4], [1800, 4], [2000, 4], [2001, 5], [2400, 5], [2500, 5], [2700, 5]];
  for (const [h, n] of cases) assert.equal(hingeCountForHeight(h, 600), n, 'h=' + h + ' mm → ' + n);
  // bez podanej szerokości (starsze wywołania) — sama wysokość
  assert.equal(hingeCountForHeight(714), 2);
  assert.equal(hingeCountForHeight(1961), 4);
  assert.equal(hingeCountForHeight(2494), 5);
});

test('S267/S615: wąskie skrzydło (<=500 mm) — do 2000 mm maks. 3, powyżej 2000 mm 4 (do 2200) lub 5', () => {
  assert.equal(HINGE_NARROW_MAX_W, 500);
  assert.equal(hingeCountForHeight(1961, 444), 3, 'słupek 444×1961 (kuchnia zielona) → 3');
  assert.equal(hingeCountForHeight(2494, 331), 5, 'S615: słupek 331×2494 (kuchnia szałwiowa) → 5 zawiasów');
  assert.equal(hingeCountForHeight(2000, 500), 3, 'granica 2000 mm wąskie → 3');
  assert.equal(hingeCountForHeight(2001, 500), 4, 'S615: >2000 wąskie → 4');
  assert.equal(hingeCountForHeight(2200, 444), 4, 'do 2200 wąskie → 4');
  assert.equal(hingeCountForHeight(2201, 444), 5, 'powyżej 2200 wąskie → 5');
  assert.equal(hingeCountForHeight(2100, 500), 4, 'granica 500 mm, 2100 → 4');
  assert.equal(hingeCountForHeight(2100, 501), 5, 'szersze skrzydło → wg wysokości (5)');
  assert.equal(hingeCountForHeight(1600, 444), 3);
  assert.equal(hingeCountForHeight(900, 444), 2);
});

test('S267: szafki wiszące (górne) — 2 zawiasy na skrzydło (po rodzaju szafki)', () => {
  resetStore(store);
  i18n.setLang('pl');
  assert.equal(isWallCabinetKind('szafka-wiszaca'), true);
  assert.equal(isWallCabinetKind('szafka-pod-okap'), true);
  assert.equal(isWallCabinetKind('szafka'), false);
  assert.equal(hingeCountForHeight(1044, 291, { wall: true }), 2);
  assert.equal(hingeCountForHeight(1044, 291), 3, 'bez flagi szafki wiszącej → wg wysokości');
  assert.equal(hingeCountForDoor({ height: 1044, width: 291, wallFront: true }), 2);
  assert.equal(hingeCountForDoor({ height: 1044, width: 291 }), 3);
  for (const kind of ['szafka-wiszaca', 'szafka-pod-okap']) {
    const els = templates.generateFor(kind, { width: 600, height: 1050, depth: 320, doors: 2, shelfCount: 1 });
    const ds = els.filter((e) => e.type === 'door');
    assert.ok(ds.length >= 2, kind + ': drzwi wygenerowane');
    for (const d of ds) {
      assert.equal(d.hingeCount, 2, kind + ': szafka górna 1044 mm → 2 zawiasy (' + d.width + '×' + d.height + ')');
      assert.equal(d.wallFront, true, kind + ': flaga szafki wiszącej (DRC/props)');
      assert.equal(hingeCountForDoor(d), 2, kind + ': DRC/props liczą tak samo');
    }
  }
});

test('S267: kuchnia zielona (preset „Kuchnia”): słupek 444×1961 → 3 (nie 5), szafki górne 1044 → 2 (nie 3)', () => {
  buildPresetKuchnia();
  const ds = doors();
  // S295: słupek (2500) stoi na nóżkach 100 mm jak szafki dolne → korpus 2400, front skrzydła 1861 (było 1961)
  const tall = ds.find((d) => Math.round(d.height) === 1861);
  assert.ok(tall, 'słupek 1861 mm w presecie Kuchnia');
  assert.equal(Math.round(tall.width), 444);
  assert.equal(tall.hingeCount, 3, 'wysoki front 1861 mm w wąskiej szafce → 3 zawiasy (było 5)');
  assert.notEqual(tall.wallFront, true, 'słupek to nie szafka wisząca');
  const wall = ds.filter((d) => { const g = groupOf(d); return g.kitchenKind === 'szafka-wiszaca' || g.kitchenKind === 'szafka-pod-okap'; });
  assert.ok(wall.length >= 5, 'szafki górne w presecie: ' + wall.length);
  for (const d of wall) {
    assert.equal(Math.round(d.height), 1044, 'front górnej szafki 1044 mm');
    assert.equal(d.wallFront, true, 'flaga szafki wiszącej');
    assert.equal(d.hingeCount, 2, 'górna szafka → 2 zawiasy zamiast 3 (' + d.width + '×' + d.height + ')');
    assert.equal(hingeCountForDoor(d), 2);
  }
  for (const d of ds.filter((x) => Math.round(x.height) === 714 && x.hingeCount > 0)) assert.equal(d.hingeCount, 2, 'front dolny 714 mm → 2 (bez regresji)');
});

test('S267/S615: kuchnia szałwiowa (?demo=kuchnia-szawlowa): słupek 2494 → 5 (wysokie wąskie), szafki górne 1044 → 2', () => {
  buildDemoSzawlowa();
  const ds = doors();
  const tall = ds.filter((d) => d.height > 2000);
  assert.ok(tall.length >= 2, 'wysokie fronty słupka w demie: ' + tall.length);
  for (const d of tall) {
    assert.ok(d.hingeCount >= 4, 'S615: wysoki wąski front ' + Math.round(d.width) + '×' + Math.round(d.height) + ' → min. 4 zawiasy (jest ' + d.hingeCount + ')');
    assert.equal(d.hingeCount, hingeCountForDoor(d));
  }
  const wall = ds.filter((d) => { const g = groupOf(d); return g.kitchenKind === 'szafka-wiszaca' || g.kitchenKind === 'szafka-pod-okap'; });
  assert.ok(wall.length >= 5, 'szafki górne w demie: ' + wall.length);
  for (const d of wall) {
    assert.equal(d.hingeCount, 2, 'górna szafka 1044 mm → 2 zawiasy (' + Math.round(d.width) + '×' + Math.round(d.height) + ')');
    assert.equal(d.wallFront, true);
  }
  for (const d of ds) {
    const lim = d.height > 2000 ? 5 : 3;
    assert.ok(d.hingeCount <= lim, 'front ' + Math.round(d.width) + '×' + Math.round(d.height) + ' ma ' + d.hingeCount + ' zawiasów (limit ' + lim + ')');
  }
});
