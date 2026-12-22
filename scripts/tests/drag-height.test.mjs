import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import {
  findSupportTop, isSupportElement, shouldAutoHeight, footprintSamples,
  SUPPORT_HYSTERESIS, SUPPORT_MAX_RISE, SUPPORT_SAMPLE_DIST
} from '../../public/js/drag-height.js';

const box = (minX, minY, minZ, maxX, maxY, maxZ) => ({ min: { x: minX, y: minY, z: minZ }, max: { x: maxX, y: maxY, z: maxZ } });
// Stół: blat 1000x600, top na 750 mm.
const TABLE = { id: 'table-top', box: box(-500, 720, -300, 500, 750, 300) };
// Kwiatek: 180x450x180, stoi na podłodze (y=0), środek w x=0, z=0.
const flowerAt = (cx, cz, y = 0) => box(cx - 90, y, cz - 90, cx + 90, y + 450, cz + 90);

test('auto-wysokość: kwiatek z podłogi nad blat stołu → y = top blatu (750)', () => {
  const top = findSupportTop({ box: flowerAt(0, 0), candidates: [TABLE], prevTop: 0 });
  assert.equal(top, 750);
});

test('auto-wysokość: kwiatek zsunięty poza obrys blatu → wraca na podłogę (0)', () => {
  const off = findSupportTop({ box: flowerAt(800, 0), candidates: [TABLE], prevTop: 750 });
  assert.equal(off, 0);
});

test('auto-wysokość: kwiatek już na blacie nie spada (nawet z prevTop=0 i z prevTop=750)', () => {
  assert.equal(findSupportTop({ box: flowerAt(0, 0, 750), candidates: [TABLE], prevTop: 750 }), 750);
  assert.equal(findSupportTop({ box: flowerAt(0, 0, 750), candidates: [TABLE], prevTop: 0 }), 750);
});

test('auto-wysokość: histereza przy krawędzi (20 mm) — trzyma blat dopóki nie zjedzie wyraźnie', () => {
  // Środek 15 mm za krawędzią: próbki nowego wejścia (margines +10 mm) nie łapią blatu...
  const edge = flowerAt(515, 0);
  // ...ale utrzymanie dotychczasowej powierzchni z histerezą 20 mm nadal tak.
  assert.equal(findSupportTop({ box: edge, candidates: [TABLE], prevTop: 750 }), 750);
  assert.equal(findSupportTop({ box: edge, candidates: [TABLE], prevTop: 0 }), 0);
  // Jeszcze dalej niż histereza — spada.
  assert.equal(findSupportTop({ box: flowerAt(560, 0), candidates: [TABLE], prevTop: 750 }), 0);
});

test('auto-wysokość: wybiera najwyższą powierzchnię pod obiektem', () => {
  const lowTable = { id: 'low', box: box(-500, 400, -300, 500, 430, 300) };
  const shelf = { id: 'shelf', box: box(-200, 850, -150, 200, 880, 150) };
  assert.equal(findSupportTop({ box: flowerAt(0, 0), candidates: [lowTable, TABLE, shelf], prevTop: 0 }), 880);
});

test('auto-wysokość: nie skacze na powierzchnię wyżej niż maxY obiektu + 600 mm', () => {
  const wardrobe = { id: 'wardrobe-top', box: box(-600, 2370, -300, 600, 2400, 300) };
  assert.equal(2400 > 450 + SUPPORT_MAX_RISE, true);
  assert.equal(findSupportTop({ box: flowerAt(0, 0), candidates: [wardrobe], prevTop: 0 }), 0);
  // Niższa powierzchnia (blat 750 ≤ 1050) jest OK.
  assert.equal(findSupportTop({ box: flowerAt(0, 0), candidates: [TABLE], prevTop: 0 }), 750);
});

test('auto-wysokość: własne elementy/grupa/dywan/wiszące nie są powierzchnią', () => {
  const members = new Set(['flower']);
  const opts = { memberIds: members, groupId: 'g1' };
  assert.equal(isSupportElement({ id: 'flower', type: 'model', groupId: 'g9' }, opts), false, 'sam przeciągany obiekt');
  assert.equal(isSupportElement({ id: 'leg', type: 'panel', groupId: 'g1' }, opts), false, 'własna grupa (nogi/uchwyty)');
  assert.equal(isSupportElement({ id: 'top', type: 'panel', groupId: 'g2' }, opts), true, 'obcy blat szafki');
  assert.equal(isSupportElement({ id: 'model', type: 'model', groupId: 'g2' }, opts), true, 'dekoracja (np. stolik)');
  assert.equal(isSupportElement({ id: 'rug', type: 'model', flat: true }, opts), false, 'dywan');
  assert.equal(isSupportElement({ id: 'lamp', type: 'model', hanging: true }, opts), false, 'wiszacy model');
  assert.equal(isSupportElement({ id: 'conn', type: 'confirmat' }, opts), false, 'łącznik');
});

test('auto-wysokość: włączona tylko w swobodzie/auto, wyłączona przy blokadzie X/Y/Z', () => {
  const axesXZ = ['x', 'z'];
  assert.equal(shouldAutoHeight({ axisLock: 'dominant', axes: axesXZ }), true);
  assert.equal(shouldAutoHeight({ axisLock: 'free', axes: axesXZ }), true);
  assert.equal(shouldAutoHeight({ axisLock: '', axes: axesXZ }), true);
  assert.equal(shouldAutoHeight({ axisLock: 'x', axes: axesXZ }), false);
  assert.equal(shouldAutoHeight({ axisLock: 'y', axes: axesXZ }), false);
  assert.equal(shouldAutoHeight({ axisLock: 'z', axes: axesXZ }), false);
  assert.equal(shouldAutoHeight({ axisLock: 'dominant', axes: ['x', 'y'] }), false, 'widok front/left (ruch z Y)');
});

test('auto-wysokość: 5 próbek footprintu (środek + 4 rogi)', () => {
  const s = footprintSamples(flowerAt(0, 0));
  assert.equal(s.length, 5);
  assert.deepEqual(s[0], { x: 0, z: 0 });
  for (const p of s.slice(1)) assert.ok(Math.abs(p.x) > 50 && Math.abs(p.z) > 50);
});
