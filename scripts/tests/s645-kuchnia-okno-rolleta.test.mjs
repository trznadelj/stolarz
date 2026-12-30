// S645: demo Kuchnia — okno przeniesione z tylnej ściany (ciąg kuchenny) na prawą (nie koliduje z zabudową);
// żaluzje/roleta dopasowane do okna: pozycja przy ścianie, szerokość z zapasem, pełna wysokość okna.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as rooms from '../../public/js/rooms-data.js';
import * as dec from '../../public/js/decorations.js';
import * as kitchen from '../../public/js/kitchen.js';

const ROOM = { width: 4000, height: 2500, depth: 3500 };

test('S645 (1): Kuchnia — okno na prawej ścianie, zero konfliktów z ciągiem kuchennym na ścianie tylnej', () => {
  const ops = rooms.ROOM_OPENINGS['Kuchnia'] || [];
  const backWin = ops.find((o) => o.type === 'window' && o.wall === 'back');
  const win = ops.find((o) => o.type === 'window' && o.wall === 'right');
  assert.ok(backWin, 'S667: okno na tylnej scianie wrocilo');
  assert.equal(backWin.pos, 0.2675);
  assert.equal(backWin.w, 1200);
  assert.ok(win, 'S645: prawe okno zostaje');
  assert.ok(win, 'okno w otworach demo Kuchnia');
  assert.equal(win.pos, 0.5, 'na środku prawej ściany');
  assert.equal(win.w, 1200, 'szerokość okna 1200');
  // symulacja wczytania pokoju z otworami i ciągiem kuchennym: brak kolizji z zabudową
  resetStore(store);
  store.setRoom(ROOM);
  (ops || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w, o));
  const run = Object.assign({}, rooms.ROOM_KITCHEN_RUN['Kuchnia']);
  kitchen.setKitchenRun(run);
  const lay = kitchen.computeLayout(run);
  assert.equal((lay.openingConflicts || []).length, 0, 'brak konfliktów ciągu z oknem/drzwiami: ' + JSON.stringify(lay.openingConflicts || []));
  const winRect = dec.wallOpeningRect(ROOM, win);
  assert.equal(winRect.wall, 'right');
  assert.ok(Math.abs(winRect.c) < 1 && Math.abs(winRect.halfW - 600) < 1, 'okno 1200 na środku prawej ściany');
  assert.ok(winRect.y0 === 1000 && winRect.y1 === 2200, 'okno 1000–2200 mm');
});

test('S645 (2): żaluzje na oknie — dopasowane pozycją i rozmiarem do otworu (pełna wysokość i szerokość okna)', () => {
  const win = (rooms.ROOM_OPENINGS['Kuchnia'] || []).find((o) => o.type === 'window' && o.wall === 'right');
  const fit = dec.fitCoverToOpening(ROOM, win, { depth: 60 });
  assert.ok(fit, 'fitCoverToOpening zwraca dopasowanie');
  const cover = (rooms.ROOM_FURNISH['Kuchnia'] || []).find((f) => f.dec === 'zaluzje' || f.dec === 'roleta');
  assert.ok(cover, 'osłona okna (żaluzje) w demo Kuchnia');
  // pozycja przy ścianie i na środku okna
  assert.ok(Math.abs(cover.x - fit.x) < 2, 'x osłony przy ścianie (' + cover.x + ' vs ' + fit.x + ')');
  assert.ok(Math.abs(cover.z - fit.z) < 2, 'z osłony = środek okna (' + cover.z + ' vs ' + fit.z + ')');
  assert.ok(Math.abs(cover.y - fit.y) < 2, 'y osłony = dół okna/top osłony = góra okna (' + cover.y + ' vs ' + fit.y + ')');
  assert.equal(cover.ry, -90, 'obrót na prawą ścianę');
  assert.ok(cover.w >= fit.width, 'szerokość osłony >= okno + zapas (' + cover.w + ' >= ' + fit.width + ')');
  assert.ok(cover.h >= fit.height, 'wysokość osłony pokrywa całe okno (' + cover.h + ' >= ' + fit.height + ')');
  assert.equal(cover.h, 1200, 'pełna wysokość okna 1200 (było 800 — nie pokrywało dołu)');
  // pokrycie w układzie ściany: wzdłuż (z) i w pionie (y)
  const winRect = dec.wallOpeningRect(ROOM, win);
  const half = cover.w / 2;
  assert.ok(cover.z - half <= winRect.c - winRect.halfW + 1 && cover.z + half >= winRect.c + winRect.halfW - 1, 'osłona zakrywa całą szerokość okna');
  assert.ok(cover.y <= winRect.y0 + 1 && cover.y + cover.h >= winRect.y1 - 1, 'osłona zakrywa okno od parapetu do góry (' + cover.y + '..' + (cover.y + cover.h) + ' vs ' + winRect.y0 + '..' + winRect.y1 + ')');
  // głębokość nie wchodzi w ścianę: prawa ściana wewn. x=1980, osłona 1940±30 -> 1910..1970 (10 mm od ściany)
  const innerX = ROOM.width / 2 - 20;
  assert.ok(cover.x + (cover.d || 60) / 2 <= innerX - 8, 'osłona nie wchodzi w ścianę (przy ścianie 10 mm)');
});
