// S374: uwagi 2026-12-27 (druga tura) — łazienka (wazon), poddasze (szafa na całą ścianę, ramki, monstera),
// sypialnia hotelowa (łóżko bez szuflad, kolory, szersza szafka, pilot, oferta hotelowa), salon wariant 2 (kolory, pilot),
// kuchnia w U (uskok blatu) + przycisk „Rozszerz na szerokość wnęki”.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as templates from '../../public/js/templates.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as decorations from '../../public/js/decorations.js';
import * as printArt from '../../public/js/print-art.js';
import { computeNicheFit } from '../../public/js/niche-fit.js';
import { ROOM_FURNISH } from '../../public/js/rooms-data.js';

const byDec = (room, id) => (ROOM_FURNISH[room] || []).filter((f) => f && f.dec === id);
const byKind = (room, kind) => (ROOM_FURNISH[room] || []).filter((f) => f && f.kind === kind);

test('S374: nowe dekoracje — pilot do TV (proc) i oferta hotelowa (print) + i18n', () => {
  const p = decorations.decorationById('pilot');
  assert.ok(p && p.proc === 'pilot', 'pilot proceduralny');
  assert.equal(p.cat, 'electronics');
  assert.ok(p.width > 30 && p.depth > 120 && p.height < 40, 'pilot leżący na blacie: ' + [p.width, p.height, p.depth]);
  const o = decorations.decorationById('oferta-hotelowa');
  assert.ok(o && o.proc === 'print' && o.art === 'hotel-offer#0', 'oferta hotelowa = druk 2D');
  assert.equal(o.cat, 'decor');
  assert.ok(printArt.PRINT_KINDS.includes('hotel-offer'), 'hotel-offer w PRINT_KINDS');
  assert.ok(Math.abs(printArt.printAspect('hotel-offer#0') - 600 / 820) < 0.001, 'proporcje karty 600×820');
  assert.equal(i18n.tIn('dec.pilot', 'pl'), 'Pilot do TV');
  assert.equal(i18n.tIn('dec.pilot', 'en'), 'TV remote');
  assert.equal(i18n.tIn('dec.ofertaHotelowa', 'pl'), 'Oferta hotelowa');
  assert.equal(i18n.tIn('dec.ofertaHotelowa', 'en'), 'Hotel offer card');
  assert.ok(i18n.tIn('a.fitNiche', 'pl').includes('wnęki'), 'etykieta przycisku wnęki PL');
  assert.ok(/niche/i.test(i18n.tIn('a.fitNiche', 'en')), 'etykieta przycisku wnęki EN');
});

test('S374 Łazienka z wanną: wazon z kwiatami mniejszy (h=300), nie zasłania lustra', () => {
  const v = byDec('Łazienka z wanną', 'galaz-oliwna');
  assert.equal(v.length, 1, 'bukiet na szafce pod umywalką');
  assert.equal(v[0].h, 300, 'skalowany wazon 300 mm (było 480)');
  assert.ok(v[0].y === 1000, 'stoi na blacie umywalki');
});

test('S374 Poddasze — szafa pod skos: 4 skrzydła na całą szerokość ściany (3960), skos po prawej', () => {
  const w = byKind('Poddasze — szafa pod skos', 'szafa-przesuwna')[0];
  assert.ok(w, 'szafa przesuwna');
  assert.equal(w.overrides.width, 3960, 'szerokość = 4000 - 2×20');
  assert.equal(w.x, 0, 'wyśrodkowana na ścianie');
  assert.equal(w.overrides.doors, 4, '4 skrzydła');
  assert.equal(w.overrides.slopedTop.low, 910, 'niski bok pod skosem ~910');
  assert.equal(w.overrides.slopedTop.side, 'right', 'skos po prawej');
  assert.equal(w.overrides.interiorModules.length, 4, '4 piony wnętrza');
  resetStore(store);
  const tp = templates.getTemplate('szafa-przesuwna');
  const els = templates.generateFor('szafa-przesuwna', Object.assign({}, tp.defaults, w.overrides, { materialId: w.material }));
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 4, 'wygenerowane 4 skrzydła');
  assert.ok(doors.filter((e) => e.cutDoor).length >= 2, 'skrzydła w strefie skosu ścięte');
  const shelvesRight = els.filter((e) => e.type === 'panel' && /Półka|Shelf/i.test(e.name || '') && Math.abs(e.transform.x - 1478) < 30);
  assert.ok(shelvesRight.length >= 2, 'półki w niskim prawym pionie');
  assert.ok(shelvesRight.every((e) => e.transform.y < 1000), 'półki mieszczą się pod skosem (y < 1000)');
});

test('S374 Poddasze: ramka gniazdo+włącznik przy każdej szafce nocnej (jeden poziom)', () => {
  const frames = byDec('Poddasze — szafa pod skos', 'ramka-gniazdo-wlacznik');
  assert.equal(frames.length, 2, '2 ramki');
  assert.equal(frames[0].y, 760, 'wysokość 760');
  assert.equal(frames[1].y, 760, 'ta sama wysokość');
  assert.equal(byDec('Poddasze — szafa pod skos', 'gniazdko-podwojne').length, 0, 'bez osobnych gniazdek');
  assert.equal(byDec('Poddasze — szafa pod skos', 'wlacznik-swiatla').length, 0, 'bez osobnych włączników');
});

test('S374 Poddasze: duża monstera w wolnym narożniku pod oknami', () => {
  const m = byDec('Poddasze — szafa pod skos', 'monstera-srednia');
  assert.equal(m.length, 1, 'monstera (proc) dodana');
  assert.ok(m[0].x >= 700 && m[0].x <= 1400 && m[0].z >= 900 && m[0].z <= 1500, 'w prawym przednim narożniku: ' + m[0].x + ',' + m[0].z);
});

test('S374 Sypialnia hotelowa: łóżko bez szuflad ma pełny front (bez dziury)', () => {
  const bed = byKind('Sypialnia hotelowa', 'lozko-pojemnik')[0];
  assert.ok(bed, 'łóżko z pojemnikiem');
  assert.equal(bed.overrides.drawers, 0, 'bez szuflad');
  resetStore(store);
  const tp = templates.getTemplate('lozko-pojemnik');
  const els = templates.generateFor('lozko-pojemnik', Object.assign({}, tp.defaults, bed.overrides, { materialId: bed.material }));
  assert.equal(els.filter((e) => e.type === 'drawer').length, 0, 'brak szuflad');
  const front = els.find((e) => e.type === 'panel' && e.name === i18n.t('n.footboard') && e.height > 200);
  assert.ok(front, 'pełny front zamyka skrzynię łóżka');
});

test('S374 Sypialnia hotelowa: orzech w szafie i szafce wejściowej, szafka na całą wnękę', () => {
  const ward = byKind('Sypialnia hotelowa', 'mebel-generyczny')[0];
  assert.equal(ward.cabinet.materialId, 'm-walnut18', 'szafa przesuwna w orzechu');
  const hall = byKind('Sypialnia hotelowa', 'szafka-przedpokoj')[0];
  assert.equal(hall.material, 'm-walnut18', 'szafka wejściowa w orzechu');
  assert.equal(hall.overrides.width, 1420, 'szerokość wnęki 1420');
  assert.equal(hall.z, 1370, 'wyśrodkowana we wnęce');
  const sw = byDec('Sypialnia hotelowa', 'przelacznik')[0];
  assert.equal(sw.x, -1740, 'przełącznik odsunięty od szerszej szafki');
});

test('S374 Sypialnia hotelowa: pilot zamiast suszarki, oferta hotelowa zamiast książek', () => {
  assert.equal(byDec('Sypialnia hotelowa', 'suszarka-do-wlosow').length, 0, 'suszarka zdjęta z biurka');
  const p = byDec('Sypialnia hotelowa', 'pilot');
  assert.equal(p.length, 1, 'pilot na biurku');
  assert.equal(p[0].y, 750, 'na blacie biurka');
  assert.equal(byDec('Sypialnia hotelowa', 'ksiazki').filter((f) => f.z > 1500 && f.x > -700 && f.x < 500).length, 0, 'bez książek na komodzie');
  const o = byDec('Sypialnia hotelowa', 'oferta-hotelowa');
  assert.equal(o.length, 1, 'oferta hotelowa na komodzie');
  assert.equal(o[0].y, 840, 'na blacie komody');
});

test('S374 Salon — wariant 2: pilot zamiast trzech wazonów, fotele w tkaninie sofy', () => {
  assert.equal(byDec('Salon — wariant 2', 'wazon').length, 0, 'bez wazonów na ławie');
  const p = byDec('Salon — wariant 2', 'pilot');
  assert.equal(p.length, 1, 'pilot na ławie');
  assert.equal(p[0].y, 420, 'na blacie ławy');
  const fot = byDec('Salon — wariant 2', 'fotel');
  assert.equal(fot.length, 2);
  fot.forEach((f) => assert.equal(f.color, '#8e939b', 'fotel w kolorze sofy 3-osobowej'));
});


test('S374 computeNicheFit: szerokość między szafą a ścianą (Sypialnia hotelowa) i między ścianami', () => {
  const res = computeNicheFit({
    selfBox: { minX: -2280, maxX: -1820, minZ: 660, maxZ: 2080 },
    obstacles: [{ minX: -2280, maxX: -1660, minZ: -1550, maxZ: 650 }],
    room: { width: 4600, depth: 4200 }, axis: 'z'
  });
  assert.ok(res, 'wynik dla wnęki');
  assert.equal(res.width, 1420, 'szerokość wnęki 1420');
  assert.equal(res.center, 1370, 'środek wnęki z=1370');
  const simple = computeNicheFit({ selfBox: { minX: -500, maxX: 500, minZ: -200, maxZ: 200 }, obstacles: [], room: { width: 4000, depth: 4000 }, axis: 'x' });
  assert.equal(simple.width, 3960, 'między ścianami: 4000 - 2×20');
  assert.equal(simple.center, 0, 'wyśrodkowany');
  const noFit = computeNicheFit({ selfBox: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 }, obstacles: [{ minX: -100, maxX: -60, minZ: -100, maxZ: 100 }, { minX: 60, maxX: 100, minZ: -100, maxZ: 100 }], room: { width: 4000, depth: 4000 }, axis: 'x' });
  assert.equal(noFit, null, 'za wąska wnęka → null');
});
