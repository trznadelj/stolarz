// S410: uwagi użytkownika 27.12 (trzecia partia) - Łazienka: szafka wisząca z 2 półkami (3 przegrody),
// Kuchnia szałwiowa (U): szafka bez drzwi w prawym górnym rogu (przedłużenie rzędu górnego do ściany).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as templates from '../../public/js/templates.js';
import { ROOM_FURNISH } from '../../public/js/rooms-data.js';
import { buildKuchniaSzawlowa } from '../../public/js/demo-kuchnia-szawlowa.js';

test('S410 Łazienka: szafka wisząca ma 2 półki (3 przegrody) - usunięta dolna półka', () => {
  resetStore(store);
  const cab = ROOM_FURNISH['Łazienka'].find((f) => f.kind === 'szafka-wiszaca');
  assert.ok(cab, 'szafka wisząca nad blatem w Łazience');
  assert.equal(cab.overrides.shelfCount, 2, 'shelfCount = 2 (usunięta najniższa półka z 3)');
  const tpl = templates.getTemplate('szafka-wiszaca');
  const els = templates.generateFor('szafka-wiszaca', Object.assign({}, tpl.defaults, cab.overrides, { materialId: cab.material }));
  const shelves = els.filter((e) => e.type === 'panel' && /Półka|Shelf/i.test(e.name || ''));
  assert.equal(shelves.length, 2, '2 półki w szafce: ' + shelves.map((s) => Math.round(s.transform.y)).join(','));
  // półki są rozłożone równomiernie w korpusie (bez zbitej dolnej półki)
  const ys = shelves.map((s) => s.transform.y).sort((a, b) => a - b);
  assert.ok(ys[0] > 150 && ys[1] - ys[0] > 150, 'odstępy między półkami: ' + ys.map((y) => Math.round(y)).join(','));
});

// S413 (uwaga 20261227-170050-9428): S410 dodał szafkę bez drzwi z otwartymi półkami w rogu — użytkownik zauważył,
// że „do tego miejsca w rogu nie da się dostać” (róg jest ślepy: front zasłania szafka prawej ściany).
// Poprawka: szafka zostaje jako przedłużenie rzędu (do ściany), ale bez otwartych półek — zamknięta stałym frontem.
test('S413 Kuchnia szałwiowa: ślepy róg zamknięty stałym frontem zamiast otwartych półek', () => {
  resetStore(store);
  const runs = buildKuchniaSzawlowa();
  const back = runs.find((r) => r.wall === 'back');
  assert.ok(back, 'ciąg tylny');
  const lay = kitchen.computeLayout(back);
  const corner = lay.wallItems[lay.wallItems.length - 1];
  assert.ok(corner, 'ostatnia szafka górna w rzędzie tylnym');
  assert.equal(corner.item.doors, 0, 'szafka narożna bez drzwi');
  assert.equal(corner.item.shelfCount, 0, 'bez otwartych półek (nieprzystępny ślepy róg)');
  const usedEnd = (Number(back.offset) || 0) + lay.upperEnd;
  const wl = Number(back.wallLength) || 0;
  assert.ok(usedEnd <= wl - 1, 'nie wychodzi za ścianę: ' + usedEnd + ' vs ' + wl);
  assert.ok(usedEnd >= wl - 6, 'wypełnia róg do ściany: ' + usedEnd + ' vs ' + wl);
  assert.ok(corner.width >= 250 && corner.width <= 400, 'szerokość szafki w rogu: ' + corner.width);
  const gs = (store.state.groups || []).filter((g) => g.kitchenRun && g.kitchenWall === 'back' && g.kitchenItemId === corner.item.id);
  const g = gs.find((x) => !x.kitchenPart);
  assert.ok(g, 'grupa szafki narożnej w scenie');
  const ms = (store.state.elements || []).filter((e) => e.groupId === g.id);
  assert.ok(ms.length >= 10, 'korpus szafki narożnej: ' + ms.length);
  const doors = ms.filter((e) => /drzwi|door|front/i.test(e.name || '') || e.type === 'door');
  assert.equal(doors.length, 0, 'brak drzwi w szafce narożnej');
  const shelves = ms.filter((e) => e.type === 'panel' && /Półka|Shelf|półk|shelf/i.test(e.name || ''));
  assert.equal(shelves.length, 0, 'brak otwartych półek w ślepym rogu');
  const fronts = (store.state.elements || []).filter((e) => e && e.name === 'Front rogu (ślepy)');
  assert.equal(fronts.length, 1, 'jeden stały front rogu');
  const f = fronts[0];
  assert.equal(f.type, 'panel');
  assert.equal(f.materialId, 'm-sage18', 'kolor frontów (szałwia)');
  assert.ok(Math.abs(f.width - (corner.width - 6)) <= 1, 'szerokość frontu = szerokość szafki - 6 mm: ' + f.width);
  assert.ok(f.height >= 1000 && f.thickness === 18, 'front pełnej wysokości 18 mm: ' + f.height);
  assert.ok(Math.abs(f.transform.z + 1551) < 1, 'front w płaszczyźnie drzwi (z=-1551): ' + f.transform.z);
  assert.ok(Math.abs(f.transform.x - 1030) < 1, 'wyśrodkowany w rogu: ' + f.transform.x);
});

test('S413 Kuchnia szałwiowa: róg jest ślepy — stoi za szafką prawej ściany (dlatego bez otwartych półek)', () => {
  resetStore(store);
  const runs = buildKuchniaSzawlowa();
  const back = runs.find((r) => r.wall === 'back');
  const right = runs.find((r) => r.wall === 'right');
  const B = kitchen.computeLayout(back);
  const R = kitchen.computeLayout(right);
  const corner = B.wallItems[B.wallItems.length - 1];
  assert.equal(corner.item.doors, 0);
  const D = 3800, T = kitchen.WALL_T;
  const ru = R.wallItems[R.wallItems.length - 1];
  const rightZ1 = D / 2 - T - (right.offset + ru.x1);
  const cornerFrontZ = -D / 2 + T + 320 + 9;
  assert.ok(Math.abs(rightZ1 + 1520) < 1, 'ostatnia szafka prawej ściany z=-1520');
  assert.ok(Math.abs(cornerFrontZ + 1551) < 1, 'front rogu z=-1551');
  assert.ok(rightZ1 > cornerFrontZ, 'szafka prawej ściany zasłania przód rogu (ślepy narożnik)');
  assert.equal(corner.item.shelfCount, 0);
  const fronts = (store.state.elements || []).filter((e) => e && e.name === 'Front rogu (ślepy)');
  assert.equal(fronts.length, 1);
});
