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
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM } from '../../public/js/demo-kuchnia-szawlowa.js';

const MAX = 110;
const DEG = Math.PI / 180;

function buildDemo() {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  kitchen.setKitchenRun(null);
  scene.doorPivots.clear();
  scene.clearSwingLimitCache();
  store.setRoom({ ...KUCHNIA_SZAWLOWA_ROOM });
  buildKuchniaSzawlowa();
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


