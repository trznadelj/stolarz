// S694: kolejność modułów szafy/mebla/kuchni przy ścianie — zawsze od lewej do prawej
// tak, jak patrzy osoba stojąca w pokoju na ścianę (zgodnie z podglądem 2D).
// Zapisane projekty kuchni (bez wallOrder === 'ltr') zachowują stare mapowanie.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as wardrobe from '../../public/js/wardrobe.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as cabinet from '../../public/js/cabinet.js';
import * as model from '../../public/js/cabinet-model.js';
import * as presets from '../../public/js/cabinet-presets.js';
import * as templates from '../../public/js/templates.js';

function setup() {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
}

// Widok w pokoju na ścianę: lewa krawędź = +
//   front: +X, back: -X, left: +Z, right: -Z
const LEFT_IS_MAX = { front: 'x', back: 'x', left: 'z', right: 'z' };
const LEFT_IS_MIN = { front: false, back: true, left: false, right: true };

function assertLeftToRight(wall, first, last, label) {
  const axis = LEFT_IS_MAX[wall];
  const isMin = LEFT_IS_MIN[wall];
  const ok = isMin ? (first[axis] < last[axis]) : (first[axis] > last[axis]);
  assert.ok(ok, label + ' (' + wall + '): pierwszy moduł ' + axis + '=' + first[axis].toFixed(1) + ', ostatni ' + axis + '=' + last[axis].toFixed(1));
}

test('S694 (1): szafa przesuwna przy każdej ścianie — sekcje od lewej do prawej widza, offset 0 od lewej krawędzi', () => {
  for (const wall of ['left', 'right', 'front', 'back']) {
    setup();
    const run = wardrobe.ensureWardrobeRun();
    Object.assign(run, {
      wall, offset: 0, width: 2400,
      sections: ['hanging', 'shelves', 'hanging'],
      sectionModules: [
        [{ id: 'a', type: 'rail', height: 0 }],
        [{ id: 'b', type: 'shelf', height: 0 }, { id: 'c', type: 'shelf', height: 0 }],
        [{ id: 'd', type: 'rail', height: 0 }]
      ]
    });
    wardrobe.insertWardrobeIntoProject();
    const grp = store.state.groups[store.state.groups.length - 1];
    const els = store.state.elements.filter((e) => e.groupId === grp.id);
    const rails = els.filter((e) => e.type === 'panel' && /Drążek na ubrania/.test(e.name || ''));
    const shelves = els.filter((e) => e.type === 'panel' && /^Półka/.test(e.name || '') && e.width < 1000);
    assert.equal(rails.length, 2, 'dwa drążki (sekcja 1 i 3)');
    assert.ok(shelves.length >= 1, 'półki w sekcji 2');
    const r1 = { x: rails[0].transform.x, z: rails[0].transform.z };
    const r2 = { x: rails[1].transform.x, z: rails[1].transform.z };
    const sh = { x: shelves[0].transform.x, z: shelves[0].transform.z };
    assertLeftToRight(wall, r1, sh, 'sekcja 1 (drążek) przed sekcją 2 (półki)');
    assertLeftToRight(wall, sh, r2, 'sekcja 2 (półki) przed sekcją 3 (drążek)');
    // offset 0 = początek od lewej krawędzi ściany (front-left/back-right etc.), a nie od prawej
    const origin = grp.assembly.origin;
    if (wall === 'left') assert.ok(origin.z > 0, 'lewa ściana: środek szafy blisko przodu (+Z = lewa strona widza)');
    if (wall === 'right') assert.ok(origin.z < 0, 'prawa ściana: środek szafy blisko tyłu (-Z = lewa strona widza)');
    if (wall === 'front') assert.ok(origin.x > 0, 'ściana front: środek szafy po lewej stronie widza (+X)');
    if (wall === 'back') assert.ok(origin.x < 0, 'ściana tył: środek szafy po lewej stronie widza (-X)');
  }
});

test('S694 (2): kuchnia — nowy ciąg ltr ma moduły od lewej do prawej na każdej ścianie', () => {
  for (const wall of ['left', 'right', 'front', 'back']) {
    setup();
    const mk = (type, w) => ({ id: store.newId('k'), type, width: w, height: 720, depth: 560 });
    const run = {
      id: 'r-' + wall, wall, wallOrder: 'ltr',
      wallLength: (wall === 'left' || wall === 'right') ? 3960 : 2960,
      offset: 0, upperOffset: 0, ceilingHeight: 2500,
      items: [mk('base-door', 400), mk('drawers', 600), mk('sink', 800)],
      blatMode: 'pieces'
    };
    kitchen.setKitchenRun(run);
    kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
    const gs = (store.state.groups || []).filter((g) => g && g.kitchenRun && g.assembly);
    const g1 = gs.find((g) => /^K1 /.test(g.name));
    const g2 = gs.find((g) => /^K2 /.test(g.name));
    const g3 = gs.find((g) => /^K3 /.test(g.name));
    assert.ok(g1 && g2 && g3, 'trzy moduły w projekcie (' + wall + ')');
    assertLeftToRight(wall, g1.assembly.origin, g2.assembly.origin, 'K1 przed K2');
    assertLeftToRight(wall, g2.assembly.origin, g3.assembly.origin, 'K2 przed K3');
    assert.deepEqual(kitchen.getKitchenRun().items.map((it) => it.type), ['base-door', 'drawers', 'sink'], 'kolejność w danych bez zmian');
  }
});

test('S694 (3): kuchnia — zapisany ciąg bez wallOrder (legacy) zachowuje stare mapowanie', () => {
  setup();
  const mk = (type, w) => ({ id: store.newId('k'), type, width: w, height: 720, depth: 560 });
  const run = {
    id: 'old-left', wall: 'left', wallLength: 3960, offset: 0, upperOffset: 0,
    ceilingHeight: 2500, items: [mk('base-door', 400), mk('drawers', 600), mk('sink', 800)], blatMode: 'pieces'
  };
  kitchen.setKitchenRun(run);
  assert.equal(kitchen.getKitchenRun().wallOrder, 'legacy', 'stary ciąg oznaczony jako legacy');
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gs = (store.state.groups || []).filter((g) => g && g.kitchenRun && g.assembly);
  const g1 = gs.find((g) => /^K1 /.test(g.name));
  const g3 = gs.find((g) => /^K3 /.test(g.name));
  assert.ok(g1 && g3, 'moduły w projekcie');
  // stary kierunek lewej ściany: początek przy tyle (z<0), koniec przy przodzie (z>0)
  assert.ok(g1.assembly.origin.z < g3.assembly.origin.z, 'legacy: K1 przy tyle, K3 przy przodzie — jak przed S694');
  assert.ok(g1.assembly.origin.z < 0, 'legacy: K1 po stronie tylnej');
});

test('S694 (4): nowy projekt kuchni domyślnie ltr; kolejny ciąg dziedziczy kierunek', () => {
  setup();
  const first = kitchen.ensureKitchenRun();
  assert.equal(first.wallOrder, 'ltr', 'domyślny ciąg nowego projektu = od lewej do prawej');
  const second = kitchen.addKitchenRun({ wall: 'left' });
  assert.equal(second.wallOrder, 'ltr', 'kolejny ciąg nowego projektu też ltr');
});

test('S694 (6): zapisana szafa i mebel bez wallOrder zachowują stare mapowanie', () => {
  setup();
  store.state.wardrobeRun = { width: 2400, depth: 600, height: 2400, doors: 3, wall: 'left', offset: 0, sections: ['hanging', 'shelves'], wallLength: 3460 };
  const run = wardrobe.ensureWardrobeRun();
  assert.equal(run.wallOrder, 'legacy', 'stara szafa bez znacznika = legacy');
  wardrobe.insertWardrobeIntoProject();
  const grp = store.state.groups[store.state.groups.length - 1];
  assert.ok(grp.assembly.origin.z < 0, 'stara szafa na lewej ścianie zostaje przy tyle (z<0)');
  setup();
  const tpl = templates.getTemplate('komoda');
  const params = Object.assign({}, tpl.defaults, { materialId: 'm-white18' });
  const cfg = model.normalizeCabinetConfig(presets.getCabinetPreset('komoda').build(params));
  cfg.wall = 'left'; cfg.offset = 0; cfg.wallOrder = 'legacy';
  store.state.cabinetConfig = cfg;
  cabinet.insertCabinetIntoProject();
  const cgrp = (store.state.groups || []).find((g) => g && g.cabinetRun);
  assert.ok(cgrp.assembly.origin.z < 0, 'stary mebel na lewej ścianie zostaje przy tyle (z<0)');
});

test('S694 (5): mebel na wymiar (mebel-generyczny) — offset 0 od lewej strony widza na każdej ścianie', () => {
  for (const wall of ['left', 'right', 'front', 'back']) {
    setup();
    const tpl = templates.getTemplate('komoda');
    const params = Object.assign({}, tpl.defaults, { materialId: 'm-white18' });
    const cfg = model.normalizeCabinetConfig(presets.getCabinetPreset('komoda').build(params));
    cfg.wall = wall;
    cfg.offset = 0;
    store.state.cabinetConfig = cfg;
    cabinet.insertCabinetIntoProject();
    const grp = (store.state.groups || []).find((g) => g && g.cabinetRun);
    assert.ok(grp, 'grupa mebla (' + wall + ')');
    const o = grp.assembly.origin;
    if (wall === 'left') assert.ok(o.z > 0, 'lewa ściana: początek od przodu (+Z)');
    if (wall === 'right') assert.ok(o.z < 0, 'prawa ściana: początek od tyłu (-Z)');
    if (wall === 'front') assert.ok(o.x > 0, 'front: początek od +X');
    if (wall === 'back') assert.ok(o.x < 0, 'tył: początek od -X');
  }
});
