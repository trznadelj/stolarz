// S422: uwagi użytkownika 27.12 (c) — Łazienka (szafka pod umywalką jak IKEA, dozownik na blacie,
// otwieranie wysokiej szafki) i Salon — wariant 2 (blat RTV nad bokami).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as templates from '../../public/js/templates.js';
import * as cabinet from '../../public/js/cabinet.js';
import { drawerDims } from '../../public/js/drawer-systems.js';
import { doorMaxOpenAngle } from '../../public/js/door-swing.js';
import { ROOM_FURNISH } from '../../public/js/rooms-data.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S422 Łazienka: dozownik (dzbanek) stoi na blacie obok umywalki, a nie w misie', () => {
  const laz = ROOM_FURNISH['Łazienka'];
  const van = laz.find((f) => f.kind === 'szafka-pod-umywalke');
  const sink = laz.find((f) => f.dec === 'zlew');
  const doz = laz.find((f) => f.dec === 'dozownik-grafit');
  assert.ok(van && sink && doz, 'szafka, umywalka i dozownik w Łazience');
  const topY = van.y + Number(van.overrides.height || 520);
  assert.equal(doz.y, topY, 'dozownik na wysokości blatu szafki');
  const sinkX0 = sink.x - sink.w / 2, sinkX1 = sink.x + sink.w / 2;
  assert.ok(doz.x - 55 >= sinkX1 + 10, 'dozownik obok (na prawo od) umywalki, nie na misie (' + doz.x + ' > ' + sinkX1 + ')');
  const cabX1 = van.x + Number(van.overrides.width || 800) / 2;
  assert.ok(doz.x + 55 <= cabX1, 'dozownik mieści się na blacie szafki (' + (doz.x + 55) + ' ≤ ' + cabX1 + ')');
  const sinkZ0 = sink.z - sink.d / 2, sinkZ1 = sink.z + sink.d / 2;
  assert.ok(doz.z - 55 >= sinkZ0 - 5 && doz.z + 55 <= sinkZ1 + 5, 'dozownik w głębokości blatu');
  assert.ok(!(doz.x > sinkX0 && doz.x < sinkX1 && doz.z > sinkZ0 && doz.z < sinkZ1), 'dozownik poza obrysem umywalki');
});

test('S422 Łazienka: szafka pod umywalką wygląda jak IKEA — pełne fronty, płytka ceramiczna misa, niska górna skrzynia', () => {
  resetStore(store);
  i18n.setLang('pl');
  const laz = ROOM_FURNISH['Łazienka'];
  const van = laz.find((f) => f.kind === 'szafka-pod-umywalke');
  const sink = laz.find((f) => f.dec === 'zlew');
  const tpl = templates.getTemplate('szafka-pod-umywalke');
  const els = templates.generateFor('szafka-pod-umywalke', Object.assign({}, tpl.defaults, van.overrides, { materialId: van.material }));
  const dr = els.filter((e) => e.type === 'drawer').sort((a, b) => b.transform.y - a.transform.y);
  assert.equal(dr.length, 2);
  // pełne fronty: górna krawędź górnej szuflady tuż pod blatem (bez 190 mm odkrytej misy)
  const h = Number(van.overrides.height) || tpl.defaults.height;
  assert.ok(h - (dr[0].transform.y + dr[0].height / 2) <= 4, 'górny front dochodzi do blatu');
  assert.ok(Math.abs(dr[0].height - dr[1].height) < 0.01, 'oba fronty równe');
  dr.forEach((d) => assert.ok(!d.siphonCutout, 'bez wycięcia w dnie: ' + d.name));
  // ceramiczna, płytka misa i niska skrzynia górnej szuflady pod nią
  assert.equal(sink.sinkType, 'ceramic'); assert.equal(sink.sinkColor, 'white');
  const basinBottom = h - Number(sink.basinDepth);
  const boxTop = dr[0].transform.y - dr[0].height / 2 + 22 + drawerDims(dr[0]).sideH;
  assert.ok(boxTop <= basinBottom - 5, 'skrzynia pod misą: ' + boxTop + ' ≤ ' + basinBottom);
  assert.ok(drawerDims(dr[0]).sideH < drawerDims(dr[1]).sideH || drawerDims(dr[0]).sideH === 110, 'górna skrzynia płytsza');
  // wycięcie w blacie dopasowane do mniejszej umywalki
  const top = els.find((e) => e.name === 'Wierzch');
  assert.equal(top.cutout.w, 440); assert.equal(top.cutout.d, 360);
  // podłączenie w aplikacji: basinDepth przekazywane z dekoracji i używane w geometrii zlewu
  const APP = readAppSrc();
  const APPL = read('public/js/appliances.js');
  const TPL = read('public/js/templates.js');
  assert.ok(APP.includes("'sinkDrainSide', 'basinDepth'"), 'placeDecoration przekazuje basinDepth');
  assert.ok(APPL.includes('Number(el.basinDepth)'), 'geometria zlewu używa el.basinDepth');
  assert.ok(TPL.includes('p.topDrawerBoxH') && TPL.includes('p.sinkCutoutW'), 'szablon szafki pod umywalkę czyta nowe parametry');
});

test('S422 Łazienka: drzwi wysokiej szafki przy ścianie frontowej otwierają się (było 0°)', () => {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: 2500, height: 2500, depth: 3000 });
  const tall = ROOM_FURNISH['Łazienka'].find((f) => f.cabinet);
  assert.ok(tall, 'wysoka szafka w Łazience');
  assert.ok(tall.z <= 1310, 'szafka odsunięta od ściany frontowej (z=' + tall.z + ')');
  const grp = cabinet.placeCabinetConfig(tall.cabinet, { x: tall.x, z: tall.z, ry: tall.ry, material: tall.material });
  const door = store.state.elements.find((e) => e.type === 'door' && e.groupId === grp.id);
  assert.ok(door, 'skrzydło wysokiej szafki');
  const lim = doorMaxOpenAngle(door, { room: store.room }, { maxAngle: 110, step: 1 });
  assert.ok(!lim.blocked && lim.angle >= 90, 'skrzydło otwiera się swobodnie: ' + lim.angle + '°');
  // dawna pozycja z=1325 (skrzydło na styku ze ścianą) blokowała się na 0° — kontrola regresji
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: 2500, height: 2500, depth: 3000 });
  const old = cabinet.placeCabinetConfig(tall.cabinet, { x: tall.x, z: 1325, ry: tall.ry, material: tall.material });
  const oldDoor = store.state.elements.find((e) => e.type === 'door' && e.groupId === old.id);
  const oldLim = doorMaxOpenAngle(oldDoor, { room: store.room }, { maxAngle: 110, step: 1 });
  assert.equal(oldLim.angle, 0, 'stara pozycja (1325) faktycznie nie dawała się otworzyć');
});

test('S422 Salon — wariant 2: blat szafki RTV nad bokami (topOverlap: top)', () => {
  resetStore(store);
  i18n.setLang('pl');
  const rtv = ROOM_FURNISH['Salon — wariant 2'].find((f) => f.kind === 'rtv');
  assert.equal(rtv.overrides.topOverlap, 'top', 'blat nakładany na boki');
  const tpl = templates.getTemplate('rtv');
  const els = templates.generateFor('rtv', Object.assign({}, tpl.defaults, rtv.overrides, { materialId: rtv.material }));
  const top = els.find((e) => e.name === 'Wierzch');
  const sides = els.filter((e) => e.name === 'Bok lewy' || e.name === 'Bok prawy');
  assert.equal(sides.length, 2);
  const W = tpl.defaults.width;
  assert.equal(top.width, W, 'blat pełnej szerokości (nakładany na boki)');
  const sideTop = Math.max(...sides.map((s) => s.transform.y + s.height / 2));
  const topBottom = top.transform.y - top.thickness / 2;
  assert.ok(topBottom >= sideTop - 0.5, 'spód blatu nad górną krawędzią boków (' + topBottom + ' ≥ ' + sideTop + ')');
});
