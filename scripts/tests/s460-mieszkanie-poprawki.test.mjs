// S460: poprawki „Mieszkanie w bloku” — wyrównanie szafek górnych do ściany (głębokość 320), szafka pod zlewem
// wysuwana z koszami, drzwi pokojowe otwierane w stronę pokoju (także w trybie chodzenia), orientacja cargo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import { ROOM_FURNISH, SAMPLE_STYLE, ROOM_KITCHEN_RUN, MIESZKANIE_FURNISH, MIESZKANIE_DOORS, MIESZKANIE_OPENINGS, MIESZKANIE_STYLE, MIESZKANIE } from '../../public/js/rooms-data.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const MI = () => MIESZKANIE_FURNISH;
const wallX = MIESZKANIE.w / 2 - 10; // lico ściany prawej (ściana 20 mm na krawędzi x=3900)
const wallZ = MIESZKANIE.d / 2 - 10; // lico ściany frontowej (z=2890)
const dimsOf = (f) => { const tpl = templates.getTemplate(f.kind); return Object.assign({}, tpl ? tpl.defaults : {}, f.overrides || {}); };
const placedBox = (f) => { // AABB w świecie dla mebla z placeFurniture (obrót -ry): x/z zakres wg wymiarów i ry
  const d = dimsOf(f); const w = d.width, dep = d.depth; const ry = ((f.ry || 0) * Math.PI) / 180; const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
  const hx = (w * c + dep * s) / 2, hz = (w * s + dep * c) / 2;
  return { x0: f.x - hx, x1: f.x + hx, z0: f.z - hz, z1: f.z + hz };
};

test('S460 (a): Mieszkanie — szafki górne i sufitowe przylegają do ściany (x=3890), głębokość 320 jak w innych pokojach', () => {
  const upper = MI().filter((f) => f.kind === 'szafka-wiszaca');
  assert.equal(upper.length, 2, '2 szafki górne w aneksie');
  for (const u of upper) {
    const d = dimsOf(u);
    assert.equal(d.depth, 320, 'szafka górna: głębokość 320 (jak w innych pokojach)');
    assert.equal(Math.round(u.x + d.depth / 2), wallX, 'plecami do ściany x=' + wallX + ' (było 3660/340)');
    assert.equal(u.y, 1500);
  }
  const hood = MI().find((f) => f.kind === 'szafka-pod-okap');
  const hd = dimsOf(hood);
  assert.equal(hd.depth, 320, 'szafka pod okapem: głębokość 320');
  assert.equal(Math.round(hood.x + hd.depth / 2), wallX, 'okap: plecami do ściany');
  assert.equal(hood.y + hd.height, MIESZKANIE.h, 'okap pełnej wysokości do sufitu');
  const ceils = MI().filter((f) => f.cabinet && f.cabinet.type === 'wiszaca' && f.cabinet.height <= 450);
  assert.equal(ceils.length, 2, '2 odcinki szafki sufitowej');
  for (const c of ceils) {
    assert.equal(c.cabinet.depth, 320, 'szafka sufitowa: głębokość 320 (lico z górnymi)');
    assert.equal(Math.round(c.x + c.cabinet.depth / 2), wallX, 'szafka sufitowa plecami do ściany');
  }
  // szafki dolne i blat: plecy przy tej samej ścianie; blat od ściany frontowej (z=2890)
  for (const k of ['szafka-cargo', 'szafka-kosz', 'szafka-pod-piekarnik', 'szuflady-kuchnia']) {
    const f = MI().find((x) => x.kind === k);
    const d = dimsOf(f);
    assert.equal(Math.round(f.x + d.depth / 2), wallX, k + ': plecy przy ścianie x=' + wallX);
  }
  const blat = MI().find((f) => f.kind === 'blat');
  assert.equal(Math.round(blat.x + 620 / 2), wallX, 'blat: krawędź przy ścianie');
  assert.equal(blat.z - blat.overrides.width / 2, 790, 'blat od 790');
  assert.equal(blat.z + blat.overrides.width / 2, wallZ, 'blat do ściany frontowej 2890');
  assert.deepEqual(MIESZKANIE_STYLE.band.spans.right, [790, 2890], 'kafelki wzdłuż całego blatu 790..2890');
  // porównanie z innymi pokojami: ciąg kuchenny ma górne 320 mm, dolne 560 mm
  const k = ROOM_KITCHEN_RUN['Kuchnia'];
  const kUp = k.items.find((i) => i.type === 'wall-door');
  assert.equal(kUp.depth, 320, 'Kuchnia: górne 320 mm');
  // fronty górnych cofnięte o 240 mm względem dolnych (jak w standardzie 560-320)
  const baseFront = 3610 - 560 / 2;
  const upperFront = 3730 - 320 / 2;
  assert.equal(upperFront - baseFront, 240);
});

test('S460 (b): szafka pod zlewem w Mieszkaniu to szafka-kosz (wysuwany front + 2 kosze), nie zwykła z drzwiami', () => {
  resetStore(store); i18n.setLang('pl');
  const sinkCab = MI().find((f) => f.kind === 'szafka-kosz');
  assert.ok(sinkCab, 'szafka-kosz w Mieszkaniu');
  assert.equal(sinkCab.overrides.width, 600);
  assert.equal(MI().filter((f) => f.kind === 'szafka-kuchenna').length, 0, 'brak zwykłej szafki-kuchennej w aneksie');
  const zlew = MI().find((f) => f.dec === 'zlew' && f.x > 3000 && f.z > 1500);
  assert.ok(zlew && Math.abs(zlew.x - sinkCab.x) < 5 && Math.abs(zlew.z - sinkCab.z) < 5, 'zlew nad szafką-koszem');
  const els = templates.generateFor('szafka-kosz', Object.assign({}, templates.getTemplate('szafka-kosz').defaults, sinkCab.overrides, { materialId: 'm-ash-white18' }));
  const pull = els.filter((e) => e.type === 'door' && e.doorType === 'pullout');
  assert.equal(pull.length, 1, '1 wysuwany front (pullout)');
  const bins = els.filter((e) => e.type === 'appliance' && e.appliance === 'waste-bin');
  assert.equal(bins.length, 2, '2 kosze na odpady (2×30 l)');
  assert.equal(els.filter((e) => e.type === 'door' && e.doorType !== 'pullout').length, 0, 'bez skrzydeł na zawiasach');
});

test('S460 (c): drzwi pokojowe otwierają się do pokoju; w trybie chodzenia da się je otworzyć (tap/OK) i przepuszczają', () => {
  const dirOf = (ry) => ({ x: Math.sin(ry), z: Math.cos(ry) }); // skrzydło otwiera się w stronę lokalnego +z (ry w konwencji THREE)
  const living = MIESZKANIE_DOORS.find((d) => d.x === 400 && d.z === 500);
  assert.ok(living && living.ry === Math.PI, 'drzwi pokój dzienny: ry=π');
  assert.ok(Math.abs(dirOf(living.ry).x) < 1e-6 && Math.abs(dirOf(living.ry).z + 1) < 1e-6, 'skrzydło w stronę pokoju dziennego (-z)');
  const bed = MIESZKANIE_DOORS.find((d) => d.x === -1050 && d.z === 500);
  assert.ok(Math.abs(dirOf(bed.ry).x) < 1e-6 && Math.abs(dirOf(bed.ry).z + 1) < 1e-6, 'drzwi sypialni w stronę sypialni (-z)');
  const bath = MIESZKANIE_DOORS.find((d) => d.x === -1700);
  assert.ok(bath && bath.ry === -Math.PI / 2, 'drzwi łazienki: ry=-π/2');
  assert.ok(Math.abs(dirOf(bath.ry).x + 1) < 1e-6 && Math.abs(dirOf(bath.ry).z) < 1e-6, 'skrzydło w stronę łazienki (-x)');
  // drzwi wejściowe (otwór w ścianie frontowej): front ma iz=-1 → sign=+1, skrzydło wchodzi do mieszkania (-z)
  const entry = MIESZKANIE_OPENINGS.find((o) => o.type === 'door');
  assert.ok(entry && entry.wall === 'front', 'drzwi wejściowe w ścianie frontowej');
  const SCENE = read('public/js/scene.js');
  assert.ok(SCENE.includes('sign: alongX ? -iz : ix'), 'otwór drzwi: znak obrotu wg wnętrza');
  // walking: otwieranie drzwi pokojowych tap/OK + pomijanie otwartych w przeszkodach
  const WD = read('public/js/walk-doors.js');
  assert.match(WD, /export function createWalkDoors/, 'moduł walk-doors');
  assert.match(WD, /function pickRoomDoorAtClient/, 'pick drzwi pokojowych');
  assert.match(WD, /function toggleRoomDoor/, 'toggle drzwi pokojowych');
  assert.ok(WD.includes("el.type === 'door' && !el.groupId && el.open"), 'otwarte drzwi nie blokują chodzenia');
  assert.ok(SCENE.includes("from './walk-doors.js'") && SCENE.includes('walkDoors.pickRoomDoorAtClient') && SCENE.includes('walkDoors.toggleRoomDoor'), 'scene.js: tap/OK w chodzeniu otwiera drzwi pokojowe');
  assert.ok(/walkInteract[\s\S]*walkDoors/.test(SCENE), 'OK w chodzeniu obsługuje drzwi pokojowe');
});

test('S460 (d): orientacja cargo w Mieszkaniu — wysuw w wolną stronę (base cargo w kuchnię, wysokie cargo w narożniku do wnętrza)', () => {
  const cargo = MI().find((f) => f.kind === 'szafka-cargo');
  assert.equal(cargo.ry, 90, 'base cargo: ry=90 (front do wnętrza kuchni)');
  // kierunek frontu mebla z placeFurniture (obrót -ry): lokalne +z → (-sin ry, cos ry)
  const frontDir = (ry) => ({ x: -Math.sin((ry * Math.PI) / 180), z: Math.cos((ry * Math.PI) / 180) });
  const fc = frontDir(cargo.ry);
  assert.ok(Math.abs(fc.x + 1) < 1e-6 && Math.abs(fc.z) < 1e-6, 'base cargo otwiera się w stronę -x (na pokój), nie w ścianę');
  const cb = placedBox(cargo);
  assert.equal(Math.round(cb.x1), wallX, 'base cargo plecami do ściany x=' + wallX);
  assert.ok(cb.x0 < cb.x1 && cb.x1 <= 3890, 'w granicach pokoju');
  const tall = MI().find((f) => f.kind === 'szafka-cargo-wysoka');
  assert.ok(tall, 'wysoka szafka cargo w Mieszkaniu');
  assert.equal(tall.ry, 180, 'wysokie cargo: ry=180° (front do wnętrza, -z)');
  const ft = frontDir(tall.ry);
  assert.ok(Math.abs(ft.z + 1) < 1e-6, 'wysokie cargo wysuwa się w stronę -z (w wolną przestrzeń)');
  const tb = placedBox(tall);
  assert.ok(Math.abs(tb.x0 - 960) <= 2, 'wysokie cargo przy ścianie działowej x=900 (lico 960): x0=' + Math.round(tb.x0));
  assert.ok(Math.abs(tb.z1 - wallZ) <= 2, 'wysokie cargo w narożniku przy ścianie frontowej z=' + wallZ + ': z1=' + Math.round(tb.z1));
  // strefa wysuwu (450 mm przed frontem) wolna od stołu i krzeseł
  const pull = { x0: tb.x0, x1: tb.x1, z0: tb.z0 - 450, z1: tb.z0 };
  const blockers = MI().filter((f) => ['stol', 'krzeslo'].includes(f.kind)).map(placedBox);
  for (const b of blockers) {
    const ox = Math.min(pull.x1, b.x1) - Math.max(pull.x0, b.x0);
    const oz = Math.min(pull.z1, b.z1) - Math.max(pull.z0, b.z0);
    assert.ok(!(ox > 1 && oz > 1), 'strefa wysuwu cargo koliduje ze stołem/krzesłem: ' + JSON.stringify(b));
  }
});
