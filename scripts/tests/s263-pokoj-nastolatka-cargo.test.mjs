// S263: Pok?j nastolatka ? kosze cargo w szafie przesuwnej z kreatora mebla wysuwaj? si?
// (modu? cargo nie ma frontu pullout, wi?c kosze jad? w?asnym otwarciem el.open = 1).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as cabinet from '../../public/js/cabinet.js';
import * as templates from '../../public/js/templates.js';
import * as cm from '../../public/js/cabinet-model.js';
import { ROOM_FURNISH, MIESZKANIE_FURNISH } from '../../public/js/rooms-data.js';

function teenWardrobe() {
  const key = Object.keys(ROOM_FURNISH).find((k) => k.includes('nastolatka'));
  const f = (ROOM_FURNISH[key] || []).find((x) => x && x.cabinet && x.cabinet.type === 'przesuwna');
  assert.ok(f, 'Pok?j nastolatka: szafa przesuwna z kreatora');
  return f;
}

function placeWardrobe() {
  resetStore(store);
  const f = teenWardrobe();
  const grp = cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, ry: f.ry, y: f.y, openDoors: f.openDoors, material: f.material });
  const els = store.state.elements.filter((e) => e.groupId === grp.id);
  return { f, grp, els };
}

test('S263: Pok?j nastolatka ? szafa ma modu? cargo z koszami, a kosze maj? typ z wysuwaniem (cargoTravel)', () => {
  const f = teenWardrobe();
  const cargoMods = [];
  f.cabinet.sections.forEach((s) => (s.modules || []).forEach((m) => { if (m.type === 'cargo') cargoMods.push(m); }));
  assert.ok(cargoMods.length >= 1, 'modu?y cargo w danych szafy: ' + cargoMods.length);
  assert.ok(cargoMods.some((m) => (m.count || 1) >= 2), 'modu? cargo z koszami (count >= 2)');

  const { els } = placeWardrobe();
  const baskets = els.filter((e) => e.type === 'appliance' && e.appliance === 'cargo-basket');
  assert.ok(baskets.length >= 2, 'szafa generuje kosze cargo: ' + baskets.length);
  baskets.forEach((b) => {
    assert.ok(Number(b.cargoTravel) > 300, 'kosz ma wysuw > 300 mm: ' + b.cargoTravel);
    assert.ok(b.cargoGroup, 'kosz ma wsp?ln? grup? cargo');
  });
  assert.equal(new Set(baskets.map((b) => b.cargoGroup)).size, 1, 'kosze jednego modu?u maj? wsp?ln? grup?');
  assert.equal(baskets.some((b) => b.cargoMaxima), false, 'zwyk?e kosze (nie Maxima)');
});

test('S263: otwarcie cargo (el.open = 1) wysuwa kosze o > 0.3 m (animacja sceny)', async () => {
  const { els } = placeWardrobe();
  const baskets = els.filter((e) => e.type === 'appliance' && e.appliance === 'cargo-basket');
  const sc = await import('../../public/js/scene.js');
  const pivots = new Map();
  baskets.forEach((b) => {
    const pivot = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } };
    pivots.set(b.id, pivot);
    sc.doorPivots.set(b.id, pivot);
  });
  // otwarcie przez dwuklik/panel (helper) ? brak frontu pullout => otwieraj? si? same kosze
  if (typeof globalThis.addEventListener !== 'function') globalThis.addEventListener = () => {};
  if (typeof document.addEventListener !== 'function') document.addEventListener = () => {};
  const { toggleCargoOpen } = await import('../../public/js/interaction.js');
  assert.equal(toggleCargoOpen(baskets[0]), true, 'toggleCargoOpen obs?uguje kosz cargo');
  baskets.forEach((b) => assert.equal(b.open, 1, 'kosz otwarty: ' + b.name));
  for (let i = 0; i < 300; i++) sc.updateAnimations();
  baskets.forEach((b) => {
    const pz = pivots.get(b.id).position.z;
    assert.ok(pz / 1000 > 0.3, 'wysuw kosza > 0.3 m: ' + Math.round(pz) + ' mm');
    assert.ok(pz <= (b.cargoTravel || 0) + 1, 'wysuw nie przekracza cargoTravel: ' + Math.round(pz));
  });
  // zamkni?cie wraca do zera
  assert.equal(toggleCargoOpen(baskets[0]), true);
  baskets.forEach((b) => assert.equal(b.open, 0, 'kosz zamkni?ty'));
  for (let i = 0; i < 300; i++) sc.updateAnimations();
  baskets.forEach((b) => {
    assert.ok(Math.abs(pivots.get(b.id).position.z) < 1, 'kosz wr?ci? do korpusu: ' + Math.round(pivots.get(b.id).position.z));
    sc.doorPivots.delete(b.id);
  });
});

test('S263: szablony cargo z frontem pullout nadal je?d?? z frontem (regresja)', () => {
  resetStore(store);
  const els = templates.generateFor('szafka-cargo', { width: 300, height: 2100, depth: 560, materialId: 'm-white18', shelfCount: 5, legs: 0 });
  const front = els.find((e) => e.type === 'door' && e.doorType === 'pullout');
  const baskets = els.filter((e) => e.appliance === 'cargo-basket');
  assert.ok(front, 'front pullout w szablonie cargo');
  assert.ok(baskets.length >= 1, 'kosze w szablonie cargo');
  assert.ok(baskets.every((b) => b.cargoGroup && b.cargoGroup === front.cargoGroup), 'front i kosze w tej samej grupie cargo');
  assert.ok(baskets.every((b) => b.cargoTravel > 300), 'kosze maj? cargoTravel');
});

// S263b: cargo w szafkach ze skrzydlami na zawiasach ? kosze odsuniete od zawiasow (nie nachodza),
// a po otwarciu (el.open = 1) wysuwaja sie o > 0.3 m.
function hingeArmZone(door) {
  const sign = door.hingeSide === 'right' ? 1 : -1;
  const innerEdge = door.transform.x + sign * (door.width / 2 - 23.5); // ramie zawiasu (11 mm) 18 mm od krawedzi skrzydla
  return sign < 0 ? { side: 'left', edge: innerEdge } : { side: 'right', edge: innerEdge };
}

test('S263b: kosze cargo w szafkach z zawiasami nie nachodza na zawiasy (przyklady: Lazienka, Pralnia, Przedpokoj, Mieszkanie)', () => {
  resetStore(store);
  const all = [];
  Object.entries(ROOM_FURNISH).forEach(([room, list]) => (list || []).forEach((f, i) => { if (f && f.cabinet) all.push({ room: room + '#' + i, f }); }));
  (MIESZKANIE_FURNISH || []).forEach((f, i) => { if (f && f.cabinet) all.push({ room: 'Mieszkanie#' + i, f }); });
  let checked = 0;
  for (const { room, f } of all) {
    const cfg = templates.generateFor('mebel-generyczny', cm.normalizeCabinetConfig(f.cabinet));
    const baskets = cfg.filter((e) => e.type === 'appliance' && e.appliance === 'cargo-basket');
    if (!baskets.length) continue;
    const doors = cfg.filter((e) => e.type === 'door' && e.doorType !== 'sliding' && e.doorType !== 'pullout' && (e.hingeCount || 0) > 0);
    if (!doors.length) continue;
    checked += 1;
    for (const d of doors) {
      const z = hingeArmZone(d);
      for (const b of baskets) {
        const x0 = b.transform.x - b.width / 2, x1 = b.transform.x + b.width / 2;
        if (z.side === 'left') {
          assert.ok(x0 >= z.edge - 0.01, room + ': kosz ' + Math.round(x0) + ' nie wchodzi w lewy zawias (krawedz ramienia ' + Math.round(z.edge) + ')');
        } else {
          assert.ok(x1 <= z.edge + 0.01, room + ': kosz ' + Math.round(x1) + ' nie wchodzi w prawy zawias (krawedz ramienia ' + Math.round(z.edge) + ')');
        }
      }
    }
  }
  assert.ok(checked >= 3, 'sprawdzono szafki z zawiasami i cargo: ' + checked);
});

test('S263b: otwarcie kosza cargo w szafce z zawiasami wysuwa go o > 0.3 m', async () => {
  const cands = Object.values(ROOM_FURNISH).flat().concat(MIESZKANIE_FURNISH || []).filter((x) => x && x.cabinet && x.cabinet.type === 'skrzydlowa' && (x.cabinet.sections || []).some((s) => (s.modules || []).some((m) => m.type === 'cargo')));
  const f = cands.sort((a, b) => (b.cabinet.depth || 0) - (a.cabinet.depth || 0))[0];
  assert.ok(f, 'przyklad szafki skrzydlowej z cargo');
  const grp = cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, ry: f.ry, material: f.material });
  const groupEls = store.state.elements.filter((e) => e.groupId === grp.id);
  const baskets = groupEls.filter((e) => e.type === 'appliance' && e.appliance === 'cargo-basket');
  assert.ok(baskets.length >= 1, 'kosze cargo w szafce z zawiasami');
  const sc = await import('../../public/js/scene.js');
  const piv = new Map();
  baskets.forEach((b) => {
    const p = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } };
    piv.set(b.id, p);
    sc.doorPivots.set(b.id, p);
    b.open = 1;
  });
  for (let i = 0; i < 300; i++) sc.updateAnimations();
  baskets.forEach((b) => {
    const pz = piv.get(b.id).position.z;
    assert.ok(pz / 1000 > 0.3, 'wysuw kosza z szafki z zawiasami > 0.3 m: ' + Math.round(pz));
    sc.doorPivots.delete(b.id);
  });
});
