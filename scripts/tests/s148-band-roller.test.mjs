// S148: pas płytek (ściany + dolna krawędź w panelu Pomieszczenie) i roleta/żaluzje (wymiary + snap do okna).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as decorations from '../../public/js/decorations.js';
import * as catalog from '../../public/js/element-catalog.js';
import * as i18n from '../../public/js/i18n.js';
import { resetStore } from './helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const ROOM = { width: 4000, height: 2600, depth: 3500 };
const TH = 20;

function freshRoom() {
  resetStore(store);
  store.setRoom(Object.assign({}, ROOM));
}

function roller(over) {
  return Object.assign({
    id: 'r1', type: 'appliance', appliance: 'roller', name: 'Roleta',
    width: 1200, height: 800, depth: 70,
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  }, over || {});
}

test('S148: pas płytek — domyślne ściany (wszystkie) i dolna krawędź 0', () => {
  assert.deepEqual(catalog.BAND_WALL_KEYS, ['front', 'back', 'left', 'right']);
  assert.deepEqual(catalog.bandWallSelection({}), ['front', 'back', 'left', 'right']);
  assert.deepEqual(catalog.bandWallSelection({ walls: [] }), ['front', 'back', 'left', 'right']);
  assert.deepEqual(catalog.bandWallSelection({ walls: ['bogus'] }), ['front', 'back', 'left', 'right']);
  assert.deepEqual(catalog.bandWallSelection({ walls: ['left'] }), ['left']);
  assert.equal(catalog.bandBottomMm({}), 0);
  assert.equal(catalog.bandBottomMm({ bottom: 860 }), 860);
  assert.equal(catalog.bandBottomMm({ bottom: -50 }), 0);
});

test('S148: pas płytek — formularz zapisuje walls/bottom do store.wallBand i zachowuje spans', () => {
  const prev = { enabled: true, height: 700, color: '#a8c8d8', style: 'bottleGreen', walls: ['left'], bottom: 860, spans: { left: [-800, 800] } };
  const next = catalog.applyBandForm(prev, { enabled: true, height: 650, bottom: 900, color: '#112233', walls: ['left', 'right'], style: 'marble' });
  assert.equal(next.bottom, 900);
  assert.deepEqual(next.walls, ['left', 'right']);
  assert.equal(next.height, 650);
  assert.equal(next.color, '#112233');
  assert.equal(next.style, 'marble');
  assert.deepEqual(next.spans, { left: [-800, 800] });
  // Bez ścian w formularzu — zachowuje poprzednie; pusta lista ścian nigdy nie jest zapisywana.
  const keep = catalog.applyBandForm(next, { enabled: true, height: 650, bottom: 0 });
  assert.deepEqual(keep.walls, ['left', 'right']);
  const none = catalog.applyBandForm(next, { enabled: true, height: 650, bottom: 0, walls: [] });
  assert.deepEqual(none.walls, ['front', 'back', 'left', 'right']);
  store.setWallBand(next);
  assert.equal(store.wallBand.bottom, 900);
  assert.deepEqual(store.wallBand.walls, ['left', 'right']);
  assert.deepEqual(store.wallBand.spans, { left: [-800, 800] });
  store.setWallBand({ enabled: false, height: 1200, color: '#a8c8d8' });
});

test('S148: panel Pomieszczenie ma kontrolki ścian i dolnej krawędzi pasa płytek', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  for (const id of ['band-options', 'band-wall-front', 'band-wall-back', 'band-wall-left', 'band-wall-right', 'band-bottom']) {
    assert.ok(html.includes('id="' + id + '"'), 'brak kontrolki #' + id);
  }
  assert.ok(html.includes('data-i18n="room.bandBottomHint"'), 'brak podpowiedzi dolnej krawędzi');
  const app = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  assert.ok(app.includes("band-wall-' + k"), 'brak podpięcia checkboxów ścian');
  assert.ok(app.includes("$('band-bottom').oninput = applyBand"), 'brak podpięcia dolnej krawędzi');
});

test('S148: i18n PL/EN — klucze pasa płytek i dopasowania rolety', () => {
  assert.equal(i18n.checkI18nParity().ok, true, 'brak parzystości PL/EN');
  for (const key of ['room.bandWalls', 'room.bandBottom', 'room.bandBottomHint', 'p.coverFit', 'p.coverFitHint', 'p.coverFitNone']) {
    assert.ok(i18n.tIn(key, 'pl') !== key && i18n.tIn(key, 'pl').length > 0, 'PL: ' + key);
    assert.ok(i18n.tIn(key, 'en') !== key && i18n.tIn(key, 'en').length > 0, 'EN: ' + key);
  }
  assert.ok(i18n.tIn('room.bandBottomHint', 'pl').includes('860'));
  assert.ok(i18n.tIn('room.bandBottomHint', 'en').includes('860'));
  assert.ok(i18n.tIn('p.coverFit', 'pl').toLowerCase().includes('okna'));
  assert.ok(i18n.tIn('p.coverFit', 'en').toLowerCase().includes('window'));
});

test('S148: roleta — dopasowanie do okna na ścianie (x/y/w/h, wallGap) — tył i lewa', () => {
  freshRoom();
  const winBack = store.addOpening('window', 'back', 0.5, 1200, { winType: 'double' }); // c=0, y=1000..2200
  const fit = decorations.fitCoverToOpening(ROOM, winBack, { depth: 70 });
  assert.ok(fit, 'fit zwraca wynik');
  assert.equal(fit.width, 1240, 'szerokość okna + 2×20 mm zapasu');
  assert.equal(fit.height, 1200, 'domyślnie wysokość okna');
  assert.equal(fit.wall, 'back');
  assert.equal(fit.along, 0);
  assert.equal(fit.x, 0, 'środek X = środek okna');
  assert.equal(fit.y, 1000, 'dół = górna krawędź okna (2200) − wysokość (1200)');
  assert.ok(Math.abs(fit.z - (-ROOM.depth / 2 + TH + 10 + 35)) < 1e-6, 'z: lico ściany + wallGap + pół głębokości');
  assert.equal(fit.ry, 0, 'tył: przodem do wnętrza (+Z)');
  assert.equal(fit.wallGap, 10);

  const el = roller();
  decorations.applyCoverFit(el, fit);
  assert.equal(el.width, 1240);
  assert.equal(el.height, 1200);
  assert.equal(el.transform.x, fit.x);
  assert.equal(el.transform.y, fit.y);
  assert.equal(el.transform.z, fit.z);
  assert.equal(el.transform.ry, 0);
  assert.equal(el.wallGap, 10);

  const winLeft = store.addOpening('window', 'left', 0.5, 900, { winType: 'small', sill: 300, h: 1000 });
  const fl = decorations.fitCoverToOpening(ROOM, winLeft, { depth: 60, overlap: 0 });
  assert.ok(fl);
  assert.equal(fl.width, 900, 'overlap 0 = dokładnie szerokość okna');
  assert.equal(fl.height, 1000);
  assert.equal(fl.wall, 'left');
  assert.equal(fl.x, -ROOM.width / 2 + TH + 10 + 30, 'lewa ściana: x = lico + gap + pół głębokości');
  assert.equal(fl.z, 0);
  assert.equal(fl.y, 300, 'góra okna 1300 − wysokość 1000 = 300');
  assert.ok(Math.abs(fl.ry - Math.PI / 2) < 1e-9);
});

test('S148: roleta — snap do okna przy przeciąganiu (blisko → dopasuj, daleko → null)', () => {
  freshRoom();
  const win = store.addOpening('window', 'back', 0.5, 1200, { winType: 'double' }); // x −600..600, y 1000..2200
  const far = roller({ transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
  assert.equal(decorations.snapCoverToOpening(ROOM, far, store.openings), null, 'środek pokoju — za daleko od ściany');

  const near = roller({ transform: { x: 250, y: 0, z: -1500, rx: 0, ry: 0, rz: 0 } });
  const snap = decorations.snapCoverToOpening(ROOM, near, store.openings);
  assert.ok(snap, 'blisko okna na ścianie — snap');
  assert.equal(snap.openingId, win.id);
  assert.equal(snap.x, 0, 'środek X do środka okna');
  assert.equal(snap.width, 1240, 'szerokość = szerokość okna + zapas');
  assert.equal(snap.height, 1200, 'wysokość = wysokość okna');
  assert.equal(snap.y, 1000, 'góra = górna krawędź okna');
  decorations.applyCoverFit(near, snap);
  assert.equal(near.width, 1240);
  assert.equal(near.transform.y, 1000);
  assert.equal(near.wallGap, 10);

  const offAlong = roller({ transform: { x: 1500, y: 0, z: -1700, rx: 0, ry: 0, rz: 0 } });
  assert.equal(decorations.snapCoverToOpening(ROOM, offAlong, store.openings), null, 'przy ścianie, ale poza oknem wzdłuż ściany');

  // Żaluzje działają analogicznie.
  const blinds = roller({ appliance: 'blinds', depth: 60, transform: { x: 150, y: 0, z: -1650, rx: 0, ry: 0, rz: 0 } });
  assert.equal(decorations.isCoverElement(blinds), true);
  const sb = decorations.snapCoverToOpening(ROOM, blinds, store.openings);
  assert.ok(sb && sb.x === 0 && sb.depth === 60);
});

test('S148: okna — wybór po ścianie i pominięcie drzwi', () => {
  freshRoom();
  const winBack = store.addOpening('window', 'back', 0.5, 1200, { winType: 'double' });
  const winLeft = store.addOpening('window', 'left', 0.5, 800, { winType: 'single' });
  store.addOpening('door', 'front', 0.5);
  const any = decorations.coverWindowForPoint(ROOM, store.openings, 0, 0);
  assert.ok(any, 'jest kandydat');
  assert.notEqual(any.opening.type, 'door', 'drzwi nie są brane pod uwagę');
  const onLeft = decorations.coverWindowForPoint(ROOM, store.openings, -ROOM.width / 2, 0, { wall: 'left' });
  assert.equal(onLeft.opening.id, winLeft.id);
  const onBack = decorations.coverWindowForPoint(ROOM, store.openings, 0, -ROOM.depth / 2, { wall: 'back' });
  assert.equal(onBack.opening.id, winBack.id);
  // Okno na innej ścianie: dopasowanie do lewej, tylko jeśli wskażemy tę ścianę.
  const leftFit = decorations.fitCoverToOpening(ROOM, winLeft, { depth: 70 });
  assert.equal(leftFit.wall, 'left');
  assert.equal(leftFit.x, -ROOM.width / 2 + TH + 10 + 35);
});
