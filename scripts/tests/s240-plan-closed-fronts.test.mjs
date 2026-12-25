// S240: Rzut 2D i elewacje zawsze w stanie zamknietym (bez wysunietej szuflady / otwartych drzwi z 3D).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as render from '../../public/js/plan-render.js';
import * as elevations from '../../public/js/plan-elevations.js';
import * as presets from '../../public/js/cabinet-presets.js';
import * as templates from '../../public/js/templates.js';

function setupCabinet(openAll) {
  resetStore(store);
  store.setState(store.emptyState('S240'));
  store.setRoom({ width: 3600, height: 2600, depth: 3600 });
  const cfg = presets.getCabinetPreset('komoda-mix').build({ width: 600, height: 640, depth: 560, thickness: 18, drawers: 1, doors: 1, shelfCount: 1, legs: 80, drawersBottom: true, backType: 'mdf' });
  const els = templates.generateFor('mebel-generyczny', cfg);
  const gid = store.newId('g');
  els.forEach((e) => {
    e.groupId = gid;
    if (openAll && (e.type === 'drawer' || e.type === 'door')) { e.open = 1; e._open = 1; }
  });
  store.state.elements = els;
  store.state.groups = [{ id: gid, name: 'Komoda', memberIds: els.map((e) => e.id) }];
  return els;
}

test('S240: szuflada z open=1/_open=1 daje w planie gabaryt zamknietej szafki (nie dluzszy)', () => {
  const els = setupCabinet(false);
  const drawer = els.find((e) => e.type === 'drawer');
  assert.ok(drawer, 'szuflada w szablonie');
  assert.equal(drawer.dimsV, 2, 'szuflada nowego modelu');
  const closed = render.elementBox(drawer);
  drawer.open = 1; drawer._open = 1;
  const opened = render.elementBox(drawer);
  assert.deepEqual(opened, closed, 'stan open nie zmienia geometrii planu');
  // lokalnie: skrzynia za frontem (-depth..0), front +frontThickness
  const dp = Number(drawer.depth), ft = Number(drawer.frontThickness) || 18;
  assert.ok(Math.abs((closed.maxZ - closed.minZ) - (dp + ft)) < 0.01, 'glebokosc = skrzynia + front');

  const fOpen = render.computePlanModel().furniture[0].box;
  const fOpen2 = render.collectFurniture()[0].box;
  const openedBox = fOpen2 || fOpen;
  assert.ok(openedBox, 'bryla mebla w planie');
  const depth = openedBox.maxZ - openedBox.minZ;
  assert.ok(depth <= 600, 'glebokosc mebla w planie <= ~560+fronty, jest ' + depth);
  assert.ok(openedBox.maxZ <= 305, 'szuflada nie wystaje poza front szafki, maxZ=' + openedBox.maxZ);
});

test('S240: otwarte drzwi (takze kuchenne/cargo) nie wystaja poza obrys w planie', () => {
  setupCabinet(false);
  const closedFurn = JSON.stringify(render.collectFurniture().map((f) => f.box));
  const closedElv = JSON.stringify(elevations.computeElevationModel().walls.map((w) => w.items.map((it) => [it.a0, it.a1, it.y0, it.y1])));

  // otwieramy wszystko: drzwi zawiasowe, pullout/cargo, szuflady, okna
  setupCabinet(true);
  const els = store.state.elements;
  els.forEach((e) => { if (e.type === 'door' || e.type === 'drawer') { e.open = 1; e._open = 1; } });
  store.addOpening('window', 'back', 0.5, 1200);
  store.openings.forEach((o) => { o.open = 1; o._open = 1; });
  const openFurn = JSON.stringify(render.collectFurniture().map((f) => f.box));
  assert.equal(openFurn, closedFurn, 'plan: bryly mebla identyczne przy open=1');
  const openElv = JSON.stringify(elevations.computeElevationModel().walls.map((w) => w.items.map((it) => [it.a0, it.a1, it.y0, it.y1])));
  assert.equal(openElv, closedElv, 'elewacje: fronty zamkniete, te same prostokaty');

  // drzwi z otwarta pozycja nie wychodza poza szafke (maxZ <= 305)
  const box = render.collectFurniture()[0].box;
  assert.ok(box.maxZ <= 305 && box.minZ >= -305, 'obrys mebla bez wysuniecia: ' + JSON.stringify([box.minZ, box.maxZ]));
});

test('S240: plan SVG zawiera wymiary zamknietej bryly (bez wydluzonej szuflady)', () => {
  setupCabinet(true);
  const svg = render.buildPlanSVG({ print: true });
  const m = svg.match(/class="plan-furniture">\s*<rect[^>]*width="([\d.]+)" height="([\d.]+)"/);
  assert.ok(m, 'prostokat mebla w SVG planu');
  assert.ok(Math.abs(parseFloat(m[1]) - 600) < 2, 'szerokosc 600: ' + m[1]);
  assert.ok(parseFloat(m[2]) <= 600 && parseFloat(m[2]) >= 540, 'glebokosc zamknietej bryly ~578, nie 828: ' + m[2]);
  const box = render.collectFurniture()[0].box;
  assert.ok(box.maxZ - box.minZ < 600, 'glebokosc w planie nie zawyza sie od szuflady');
});
