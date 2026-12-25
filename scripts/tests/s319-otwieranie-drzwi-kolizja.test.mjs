// S319: kolizja skrzydel drzwi przy otwieraniu (Kuchnia w U, uwaga 20261225-204020-6e8a).
// Gdy jedne drzwi/skrzydlo sa otwarte, otwieranie drugiego zatrzymuje sie na kontakcie z otwartym skrzydlem
// (dynamiczne przeszkody), a gdy pierwsze jest zamkniete - drugie otwiera sie pelniej. Dziala w obie strony.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import * as scene from '../../public/js/scene.js';
import { doorSwingLimit, doorLeafRect, doorLeafRectsOverlap, doorMaxOpenAngleWithOpenDoors } from '../../public/js/door-swing.js';
import { buildKuchniaU, KUCHNIA_U_ROOM } from '../../public/js/demo-kuchnia-u.js';

const MAX = 110;
const DEG = Math.PI / 180;

function buildDemo() {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  kitchen.setKitchenRun(null);
  scene.doorPivots.clear();
  scene.clearSwingLimitCache();
  store.setRoom({ ...KUCHNIA_U_ROOM });
  buildKuchniaU();
}

// Geometria skrzydla jak w scene.maxOpenAngleFor / doorSwingLimit (pivot na wewnetrznej stronie frontu).
function doorGeom(el) {
  const t = el.transform || {};
  const thk = el.thickness || 18;
  return { x: t.x || 0, z: t.z || 0, width: el.width, thickness: thk, rx: t.rx || 0, ry: t.ry || 0, rz: t.rz || 0, hingeSide: el.hingeSide, pivotZ: -thk / 2, y: t.y || 0, height: el.height || 0 };
}

function leafOf(el, openFrac) {
  return doorLeafRect(doorGeom(el), openFrac, { maxAngle: MAX, hingeOut: el.thickness || 18 });
}

function mkPivot(el) {
  const p = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } };
  scene.doorPivots.set(el.id, p);
  return p;
}

function angleDeg(pivot) { return Math.abs(pivot.rotation.y) / DEG; }

function run(n) { for (let i = 0; i < n; i++) scene.updateAnimations(); }

test('S319: doorSwingLimit z otwartym skrzydlem (openLeaves) - kontakt zatrzymuje, symetrycznie', () => {
  // Para sasiednich skrzydel z Kuchni w U (dwie szafki, zawiasy przy wspolnej krawedzi):
  // drzwi prawe szafki 600 (x=169) i drzwi lewe szafki 560 (x=462).
  const A = { transform: { x: 169, y: 460, z: -1411, ry: 0 }, width: 291, height: 714, thickness: 18, hingeSide: 'right' };
  const B = { transform: { x: 462, y: 460, z: -1411, ry: 0 }, width: 271, height: 714, thickness: 18, hingeSide: 'left' };
  const gA = doorGeom(A), gB = doorGeom(B);

  // 1) Skrzydlo A otwarte 90 stopni ogranicza skrzydlo B (kontakt posredni, nie 110).
  const leafA = leafOf(A, 90 / MAX);
  const resB = doorSwingLimit(gB, [], { maxAngle: MAX, step: 1, hingeOut: 18, openLeaves: [leafA], openLeafMargin: 1 });
  assert.equal(resB.blocked, true, 'otwarte skrzydlo A blokuje sasiada B');
  assert.ok(resB.angle > 1 && resB.angle < MAX, 'kat kontaktu posredni: ' + resB.angle);
  assert.ok(resB.obstacle && resB.obstacle.label !== undefined, 'przeszkoda to otwarte skrzydlo');
  const contact = resB.angle;
  // do kontaktu-1 nie ma przenikania, od kontaktu jest
  assert.equal(doorLeafRectsOverlap(doorLeafRect(gB, (contact - 1) / MAX, { maxAngle: MAX, hingeOut: 18 }), leafA, 0), false, 'o 1 st. mniej - brak kontaktu');
  assert.equal(doorLeafRectsOverlap(doorLeafRect(gB, contact / MAX, { maxAngle: MAX, hingeOut: 18 }), leafA, 0), true, 'w kontakcie - przenikanie');

  // 2) Gdy A zamkniete (brak otwartych skrzydel) - B otwiera sie pelniej (pelne 110).
  const resFree = doorSwingLimit(gB, [], { maxAngle: MAX, step: 1, hingeOut: 18, openLeaves: [], openLeafMargin: 1 });
  assert.equal(resFree.blocked, false, 'brak otwartego skrzydla = brak blokady');
  assert.equal(resFree.angle, MAX);
  assert.ok(resFree.angle > contact);

  // 3) W druga strone: otwarte skrzydlo B (90 stopni) blokuje skrzydlo A.
  const leafB = leafOf(B, 90 / MAX);
  const resA = doorSwingLimit(gA, [], { maxAngle: MAX, step: 1, hingeOut: 18, openLeaves: [leafB], openLeafMargin: 1 });
  assert.equal(resA.blocked, true, 'w druga strone tez blokuje');
  assert.ok(resA.angle > 1 && resA.angle < MAX, 'kat kontaktu (druga strona): ' + resA.angle);
  const resAFree = doorSwingLimit(gA, [], { maxAngle: MAX, step: 1, hingeOut: 18, openLeaves: [], openLeafMargin: 1 });
  assert.equal(resAFree.blocked, false);
  assert.equal(resAFree.angle, MAX);

  // 4) Skrzydlo na innej wysokosci (szafka dolna vs gorna) - brak kolizji.
  const leafHigh = Object.assign({}, leafA, { yLo: 1500, yHi: 2200 });
  const resHigh = doorSwingLimit(gB, [], { maxAngle: MAX, step: 1, hingeOut: 18, openLeaves: [leafHigh], openLeafMargin: 1 });
  assert.equal(resHigh.blocked, false, 'skrzydlo na innej wysokosci nie blokuje');

  // 5) Kierunkowo z demo: otwarte drzwi sciany tylnej (30 st.) blokuja skrzydlo narozne Magic Corner.
  const corner = { transform: { x: 889, y: 460, z: -1020, ry: -Math.PI / 2 }, width: 636, height: 714, thickness: 18, hingeSide: 'right' };
  const back = { transform: { x: 739, y: 460, z: -1411, ry: 0 }, width: 271, height: 714, thickness: 18, hingeSide: 'right' };
  const resCorner = doorSwingLimit(doorGeom(corner), [], { maxAngle: MAX, step: 1, hingeOut: 18, openLeaves: [leafOf(back, 30 / MAX)], openLeafMargin: 1 });
  assert.equal(resCorner.blocked, true, 'otwarte skrzydlo sciany tylnej blokuje narozne');
  assert.ok(resCorner.angle > 1 && resCorner.angle < 30, 'kat kontaktu naroznego: ' + resCorner.angle);
  const resCornerFree = doorSwingLimit(doorGeom(corner), [], { maxAngle: MAX, step: 1, hingeOut: 18, openLeaves: [], openLeafMargin: 1 });
  assert.equal(resCornerFree.blocked, false);
  assert.equal(resCornerFree.angle, MAX);
});

test('S319: Kuchnia w U - animacja: drugie skrzydlo zatrzymuje sie na otwartym, po zamknieciu pierwszego otwiera sie dalej', () => {
  buildDemo();
  const els = store.state.elements;
  const corner = els.find((e) => e.type === 'door' && Math.abs(e.transform.x - 889) < 2 && (e.hingeCount || 0) > 0);
  const back = els.find((e) => e.type === 'door' && Math.abs(e.transform.x - 739) < 2);
  assert.ok(corner && back, 'skrzydlo narozne Magic Corner i sasiednie drzwi w demo Kuchnia w U');
  const pc = mkPivot(corner), pb = mkPivot(back);

  // Drzwi sciany tylnej otwarte 30 stopni.
  back.open = 30 / MAX;
  run(400);
  assert.ok(Math.abs(angleDeg(pb) - 30) < 0.5, 'pierwsze skrzydlo otwarte ~30 stopni: ' + angleDeg(pb));

  // Otwieramy skrzydlo narozne (drugie) - zatrzymuje sie na kontakcie z otwartym skrzydlem.
  corner.open = 1;
  run(400);
  const stop = angleDeg(pc);
  assert.ok(stop > 1 && stop < 30, 'drugie skrzydlo zatrzymane na kontakcie (nie 110): ' + stop);
  assert.ok(Math.abs(angleDeg(pb) - 30) < 1, 'otwarte skrzydlo nie jest wypychane: ' + angleDeg(pb));
  assert.equal(doorLeafRectsOverlap(leafOf(corner, corner._open), leafOf(back, back._open), 0), false, 'brak przenikania skrzydel na kontakcie');
  // limit dynamiczny wg geometrii = kat zatrzymania
  const dynLim = doorMaxOpenAngleWithOpenDoors(corner, [{ el: back, open: back._open }], { baseLimit: scene.maxOpenAngleFor(corner), maxAngle: MAX, step: 1, margin: 1 });
  assert.ok(Math.abs(stop - dynLim) < 1.5, 'animacja zatrzymala sie na limicie dynamicznym: ' + stop + ' vs ' + dynLim);

  // Pierwsze skrzydlo zamyka sie - drugie otwiera sie dalej (pelniej).
  back.open = 0;
  run(500);
  assert.ok(angleDeg(pb) < 1, 'pierwsze skrzydlo zamkniete: ' + angleDeg(pb));
  assert.ok(angleDeg(pc) > 100, 'gdy pierwsze zamkniete, drugie otwiera sie pelniej: ' + angleDeg(pc));
  assert.equal(doorLeafRectsOverlap(leafOf(corner, corner._open), leafOf(back, back._open), 0), false, 'brak przenikania po otwarciu');
  scene.doorPivots.clear();
});

test('S319: Kuchnia w U - kolizja dziala w obie strony (drugie skrzydlo blokuje pierwsze)', () => {
  buildDemo();
  const els = store.state.elements;
  const b1 = els.find((e) => e.type === 'door' && Math.abs(e.transform.x - 169) < 2);
  const b2 = els.find((e) => e.type === 'door' && Math.abs(e.transform.x - 462) < 2);
  assert.ok(b1 && b2, 'para sasiednich skrzydel (szafki 600 i 560, zawiasy przy wspolnej krawedzi)');
  const p1 = mkPivot(b1), p2 = mkPivot(b2);

  // Pierwsze skrzydlo otwarte w pelni.
  b1.open = 1;
  run(400);
  assert.ok(angleDeg(p1) > 100, 'pierwsze skrzydlo otwarte: ' + angleDeg(p1));
  // Drugie (sasiednie) - zatrzymuje sie na kontakcie z otwartym skrzydlem, nie przenika.
  b2.open = 1;
  run(400);
  const stop2 = angleDeg(p2);
  assert.ok(stop2 > 1 && stop2 < 100, 'drugie skrzydlo zatrzymane na kontakcie: ' + stop2);
  assert.ok(angleDeg(p1) > 100, 'pierwsze skrzydlo nadal otwarte: ' + angleDeg(p1));
  assert.equal(doorLeafRectsOverlap(leafOf(b1, b1._open), leafOf(b2, b2._open), 0), false, 'brak przenikania (b1/b2)');
  // Pierwsze zamkniete -> drugie otwiera sie do pelna.
  b1.open = 0;
  run(500);
  assert.ok(angleDeg(p1) < 1, 'pierwsze zamkniete: ' + angleDeg(p1));
  assert.ok(angleDeg(p2) > 100, 'po zamknieciu pierwszego drugie otwiera sie pelniej: ' + angleDeg(p2));
  assert.ok(angleDeg(p2) > stop2 + 10, 'wyraznie wiekszy kat niz przy otwartym sasiadzie');

  // Odwrotna kolejnosc: drugie pierwsze, potem pierwsze.
  b1.open = 0; b2.open = 0;
  run(500);
  assert.ok(angleDeg(p1) < 1 && angleDeg(p2) < 1, 'oba zamkniete');
  b2.open = 1;
  run(400);
  assert.ok(angleDeg(p2) > 100, 'drugie otwarte w pelni: ' + angleDeg(p2));
  b1.open = 1;
  run(400);
  assert.ok(angleDeg(p1) > 1 && angleDeg(p1) < 100, 'pierwsze zatrzymane na kontakcie z drugim: ' + angleDeg(p1));
  assert.ok(angleDeg(p2) > 100, 'drugie nadal otwarte: ' + angleDeg(p2));
  assert.equal(doorLeafRectsOverlap(leafOf(b1, b1._open), leafOf(b2, b2._open), 0), false, 'brak przenikania (odwrotna kolejnosc)');
  scene.doorPivots.clear();
});
