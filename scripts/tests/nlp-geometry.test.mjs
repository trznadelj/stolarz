import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../../public/js/nlp-geometry.js';

const room = { width: 4000, height: 2500, depth: 5000 };
const mkBox = (cx, cz, w, d, h) => ({
  min: { x: cx - w / 2, y: 0, z: cz - d / 2 },
  max: { x: cx + w / 2, y: h == null ? 720 : h, z: cz + d / 2 }
});

test('normalizacja landmarków i narożników', () => {
  assert.equal(g.normalizeLandmark('pod oknem'), 'pod_oknem');
  assert.equal(g.normalizeLandmark('przy oknie'), 'pod_oknem');
  assert.equal(g.normalizeLandmark('prawa ściana'), 'prawa_sciana');
  assert.equal(g.normalizeLandmark('przy lewej ścianie'), 'lewa_sciana');
  assert.equal(g.normalizeLandmark('w rogu'), 'rog');
  assert.equal(g.normalizeLandmark('przy lodówce'), 'przy');
  assert.equal(g.normalizeLandmark('gdzieś'), null);
  assert.equal(g.normalizeCorner('lewy przedni'), 'lewy_przod');
  assert.equal(g.normalizeCorner('prawy_tyl'), 'prawy_tyl');
  assert.equal(g.normalizeCorner('narożnik'), null);
});

test('rotatedFootprint zamienia wymiary przy 90 stopniach', () => {
  const b = mkBox(0, 0, 800, 300, 720);
  assert.deepEqual(g.rotatedFootprint(b, 0), { w: 800, d: 300, h: 720 });
  const r90 = g.rotatedFootprint(b, 90);
  assert.ok(Math.abs(r90.w - 300) < 1e-6 && Math.abs(r90.d - 800) < 1e-6);
  const r180 = g.rotatedFootprint(b, 180);
  assert.ok(Math.abs(r180.w - 800) < 1e-6 && Math.abs(r180.d - 300) < 1e-6);
});

test('move_to pod_oknem: front, środek okna, plecami do ściany', () => {
  const box = mkBox(0, 0, 800, 300, 720);
  const res = g.resolveMoveTo({
    intent: { landmark: 'pod_oknem' },
    room,
    openings: [{ id: 'w1', type: 'window', wall: 'front', pos: 0.5, w: 1200 }],
    box, currentRotationDeg: 0, boxes: []
  });
  assert.equal(res.ok, true);
  assert.equal(res.wall, 'front');
  assert.equal(res.ryDeg, 180);
  assert.equal(res.cx, 0);
  assert.equal(Math.round(res.cz), 2350);
  assert.deepEqual(res.warnings, []);
});

test('move_to pod_oknem: okno na lewej ścianie obraca mebel o 90°', () => {
  const box = mkBox(0, 0, 800, 300, 720);
  const res = g.resolveMoveTo({
    intent: { landmark: 'pod_oknem' },
    room,
    openings: [{ id: 'w1', type: 'window', wall: 'left', pos: 0.25, w: 1000 }],
    box, currentRotationDeg: 0, boxes: []
  });
  assert.equal(res.ok, true);
  assert.equal(res.wall, 'left');
  assert.equal(res.ryDeg, 90);
  assert.equal(Math.round(res.cx), -1850);
  assert.equal(Math.round(res.cz), -1250);
  assert.ok(Math.abs(res.w - 300) < 1 && Math.abs(res.d - 800) < 1);
});

test('move_to pod_oknem: wysokie biuro/ szafa zasłaniająca okno daje warning', () => {
  const box = mkBox(0, 0, 800, 600, 2200);
  const res = g.resolveMoveTo({
    intent: { landmark: 'pod_oknem' },
    room,
    openings: [{ id: 'w1', type: 'window', wall: 'front', pos: 0.5, w: 1200 }],
    box, currentRotationDeg: 0, boxes: []
  });
  assert.equal(res.ok, true);
  assert.equal(res.warnings.includes('blocks_window'), true);
});

test('move_to prawa_sciana: orientacja 270° i środek ściany', () => {
  const box = mkBox(0, 0, 800, 300, 720);
  const res = g.resolveMoveTo({
    intent: { landmark: 'prawa_sciana' }, room: { width: 4000, height: 2500, depth: 5000 },
    openings: [], box, currentRotationDeg: 0, boxes: []
  });
  assert.equal(res.ok, true);
  assert.equal(res.wall, 'right');
  assert.equal(res.ryDeg, 270);
  assert.equal(Math.round(res.cx), 1850);
  assert.equal(Math.round(res.cz), 0);
});

test('move_to pod_oknem: przesuwa wzdłuż ściany, gdy miejsce zajęte', () => {
  const box = mkBox(0, 0, 800, 300, 720);
  const other = mkBox(0, 2350, 800, 300, 720);
  const res = g.resolveMoveTo({
    intent: { landmark: 'pod_oknem' }, room,
    openings: [{ id: 'w1', type: 'window', wall: 'front', pos: 0.5, w: 1200 }],
    box, currentRotationDeg: 0, boxes: [{ id: 'other', min: other.min, max: other.max }]
  });
  assert.equal(res.ok, true);
  assert.notEqual(Math.round(res.cx), 0);
  assert.equal(res.wall, 'front');
  assert.equal(Math.round(res.cz), 2350);
  const cand = mkBox(res.cx, res.cz, res.w, res.d, res.h);
  assert.equal(g.boxesOverlap(cand, other, 2), false);
  assert.equal(g.insideRoom(cand, room, 1), true);
});

test('move_to rog: wybiera dłuższą ścianę i przylega do obu ścian', () => {
  const r = { width: 3000, height: 2500, depth: 4000 };
  const box = mkBox(0, 0, 800, 300, 720);
  const res = g.resolveMoveTo({
    intent: { landmark: 'rog', corner: 'lewy_przod' }, room: r,
    openings: [], box, currentRotationDeg: 0, boxes: []
  });
  assert.equal(res.ok, true);
  assert.equal(res.corner, 'lewy_przod');
  assert.equal(res.wall, 'left');
  assert.equal(res.ryDeg, 90);
  assert.equal(Math.round(res.cx), -1350);
  assert.equal(Math.round(res.cz), 1600);
  const cand = mkBox(res.cx, res.cz, res.w, res.d, res.h);
  assert.ok(Math.abs(cand.min.x - (-1500)) < 1);
  assert.ok(Math.abs(cand.max.z - 2000) < 1);
});

test('move_to rog: zachowuje dotychczasową ścianę, jeśli już pasuje', () => {
  const r = { width: 3000, height: 2500, depth: 4000 };
  const box = mkBox(0, 0, 800, 300, 720);
  const res = g.resolveMoveTo({
    intent: { landmark: 'rog', corner: 'prawy_przod' }, room: r,
    openings: [], box, currentRotationDeg: 180, boxes: []
  });
  // prawy_przod: ściany front (180°) i right (270°) — obecny obrót 180 pasuje do front.
  assert.equal(res.ok, true);
  assert.equal(res.wall, 'front');
  assert.equal(res.ryDeg, 180);
});

test('move_to przy lodówce: dostawia obok kotwicy przy tej samej ścianie', () => {
  const anchor = { min: { x: -1500, y: 0, z: -2500 }, max: { x: -900, y: 1800, z: -1850 } };
  const box = mkBox(0, 0, 800, 300, 720);
  const res = g.resolveMoveTo({
    intent: { landmark: 'przy', anchor: 'lodowka' }, room,
    openings: [], box, currentRotationDeg: 0,
    boxes: [{ id: 'fridge', min: anchor.min, max: anchor.max }],
    anchorBox: anchor
  });
  assert.equal(res.ok, true);
  assert.equal(res.wall, 'back');
  assert.equal(res.ryDeg, 0);
  assert.equal(Math.round(res.cz), -2350);
  const cand = mkBox(res.cx, res.cz, res.w, res.d, res.h);
  assert.equal(g.boxesOverlap(cand, anchor, 2), false);
  assert.ok(cand.min.x >= -900); // obok kotwicy (po prawej stronie), bez nakładania
});

test('move_to przy meblu w środku pokoju: dostawia w +X', () => {
  const anchor = { min: { x: -300, y: 0, z: -300 }, max: { x: 300, y: 720, z: 300 } };
  const box = mkBox(0, 0, 800, 300, 720);
  const res = g.resolveMoveTo({
    intent: { landmark: 'przy', anchor: 'stol' },
    room: { width: 4000, height: 2500, depth: 5000 },
    openings: [], box, currentRotationDeg: 0,
    boxes: [{ id: 't', min: anchor.min, max: anchor.max }], anchorBox: anchor
  });
  assert.equal(res.ok, true);
  assert.equal(res.wall, null);
  assert.equal(Math.round(res.cx), 710);
  assert.equal(Math.round(res.cz), 0);
});

test('move_to pod_oknem bez okna zwraca czytelny błąd', () => {
  const box = mkBox(0, 0, 800, 300, 720);
  const res = g.resolveMoveTo({ intent: { landmark: 'pod_oknem' }, room, openings: [], box, currentRotationDeg: 0, boxes: [] });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'no_window');
});

test('move_to nie wchodzi w ścianę ani w inne meble na ścianie', () => {
  const box = mkBox(0, 0, 800, 300, 720);
  // okno+drzwi na prawej ścianie: mebel 800 szeroki ma się zmieścić obok drzwi
  const res = g.resolveMoveTo({
    intent: { landmark: 'prawa_sciana' }, room,
    openings: [{ type: 'door', wall: 'right', pos: 0.5, w: 900 }],
    box, currentRotationDeg: 0, boxes: []
  });
  assert.equal(res.ok, true);
  const cand = mkBox(res.cx, res.cz, res.w, res.d, res.h);
  assert.equal(g.insideRoom(cand, room, 1), true);
});

test('resolveTarget: szafka, stół, lodówka i preferencja zaznaczenia', () => {
  const elements = [
    { id: 'a1', type: 'panel', groupId: 'g1' },
    { id: 'a2', type: 'door', groupId: 'g1' },
    { id: 'b1', type: 'panel', groupId: 'g2' },
    { id: 'c1', type: 'panel', groupId: 'g3' },
    { id: 'f1', type: 'appliance', appliance: 'fridge', name: 'Lodówka' }
  ];
  const groups = [
    { id: 'g1', name: 'Szafka', assembly: { kind: 'szafka' } },
    { id: 'g2', name: 'Stół', assembly: { kind: 'stol' } },
    { id: 'g3', name: 'Szafka', assembly: { kind: 'szafka' } }
  ];
  const r1 = g.resolveTarget({ elements, groups, query: 'szafkę' });
  assert.equal(r1.ok, true);
  assert.equal(r1.groupId, 'g1');
  assert.deepEqual(r1.ids, ['a1', 'a2']);
  const r2 = g.resolveTarget({ elements, groups, query: 'stół' });
  assert.equal(r2.ok, true);
  assert.equal(r2.groupId, 'g2');
  const r3 = g.resolveTarget({ elements, groups, query: 'lodówce' });
  assert.equal(r3.ok, true);
  assert.equal(r3.elementId, 'f1');
  const r4 = g.resolveTarget({ elements, groups, query: 'szafkę', selectedId: 'c1' });
  assert.equal(r4.groupId, 'g3');
  const r5 = g.resolveTarget({ elements, groups, query: 'nie-ma-takiego' });
  assert.equal(r5.ok, false);
});
