import test from 'node:test';
import assert from 'node:assert/strict';
import '../tests/helpers.mjs';
import * as store from '../../public/js/store.js';
import { parseDXF, dxfWalls } from '../../public/js/plan-dxf-import.js';
import { planDXF } from '../../public/js/plan-dxf.js';

// Minimalny DXF ASCII z sekcją ENTITIES (grupy kod/wartość w liniach).
function dxf(entities, units) {
  const head = '0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n' + (units == null ? 4 : units) + '\n0\nENDSEC\n';
  return head + '0\nSECTION\n2\nENTITIES\n' + entities + '0\nENDSEC\n0\nEOF\n';
}
const line = (layer, x1, y1, x2, y2) =>
  '0\nLINE\n8\n' + layer + '\n10\n' + x1 + '\n20\n' + y1 + '\n11\n' + x2 + '\n21\n' + y2 + '\n';

test('dxf-import: LINE zamienia się na odcinek ściany (mm) i pomija warstwy techniczne', () => {
  const text = dxf(
    line('WALLS', 0, 0, 4000, 0) +
    line('0', 4000, 0, 4000, 3000) +
    line('GRID', 0, 0, 1000, 0) +
    line('DIMS', 0, 100, 4000, 100) +
    line('LABELS', 10, 10, 20, 20)
  );
  const res = parseDXF(text);
  assert.equal(res.scale, 1);
  assert.equal(res.segments.length, 2);
  assert.equal(res.segments[0].len, 4000);
  assert.equal(res.segments[1].len, 3000);
  assert.deepEqual(res.segments[1], { x1: 4000, z1: 0, x2: 4000, z2: 3000, len: 3000, layer: '0' });
  assert.deepEqual(res.segments.map((s) => s.layer), ['WALLS', '0']);
  assert.ok(res.skippedByLayer >= 2);
  assert.ok(res.skippedLayers.includes('GRID'));
});

test('dxf-import: LWPOLYLINE zamknięta daje pełny obwód, otwarta — łańcuch odcinków', () => {
  const lw = (closed) => '0\nLWPOLYLINE\n8\nA-WALL\n90\n4\n70\n' + (closed ? 1 : 0) + '\n' +
    '10\n0\n20\n0\n10\n3000\n20\n0\n10\n3000\n20\n2000\n10\n0\n20\n2000\n';
  const closed = parseDXF(dxf(lw(true)));
  assert.equal(closed.segments.length, 4);
  assert.equal(closed.segments.reduce((s, x) => s + x.len, 0), 10000);
  assert.equal(closed.layers[0], 'A-WALL');
  const open = parseDXF(dxf(lw(false)));
  assert.equal(open.segments.length, 3);
  assert.equal(open.segments.reduce((s, x) => s + x.len, 0), 8000);
});

test('dxf-import: POLYLINE z VERTEX (stary format) i $INSUNITS w centymetrach', () => {
  const poly = '0\nPOLYLINE\n8\nWALLS\n70\n1\n' +
    '0\nVERTEX\n8\nWALLS\n10\n0\n20\n0\n' +
    '0\nVERTEX\n8\nWALLS\n10\n400\n20\n0\n' +
    '0\nVERTEX\n8\nWALLS\n10\n400\n20\n300\n' +
    '0\nVERTEX\n8\nWALLS\n10\n0\n20\n300\n' +
    '0\nSEQEND\n8\nWALLS\n';
  const res = parseDXF(dxf(poly, 5)); // cm → mm
  assert.equal(res.scale, 10);
  assert.equal(res.segments.length, 4);
  assert.equal(res.segments[0].len, 4000);
  assert.equal(res.segments[1].len, 3000);
  assert.equal(res.segments.reduce((s, x) => s + x.len, 0), 14000);
});

test('dxf-import: deduplikacja podwójnych linii i filtr minLen', () => {
  const text = dxf(
    line('WALLS', 0, 0, 2000, 0) +
    line('WALLS', 2000, 0, 0, 0) + // ten sam odcinek w drugą stronę
    line('WALLS', 0, 500, 3, 500) // za krótki (3 mm)
  );
  const res = parseDXF(text);
  assert.equal(res.segments.length, 1);
  assert.equal(res.duplicates, 1);
});

test('dxf-import: dxfWalls ustawia grubość i h=0 (store.addPlanWall)', () => {
  const text = dxf(line('WALLS', 0, 0, 1500, 0) + line('WALLS', 1500, 0, 1500, 2500));
  const res = dxfWalls(text, { thickness: 180 });
  assert.equal(res.walls.length, 2);
  assert.deepEqual(res.walls[0], { x1: 0, z1: 0, x2: 1500, z2: 0, t: 180, h: 0 });
  store.clearPlanWalls();
  res.walls.forEach((w) => store.addPlanWall(w));
  assert.equal(store.planWalls.length, 2);
});

// DXF z sekcją BLOCKS (definicje bloków) + ENTITIES.
function dxfWithBlocks(blocks, entities, units) {
  const head = '0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n' + (units == null ? 4 : units) + '\n0\nENDSEC\n';
  return head +
    '0\nSECTION\n2\nBLOCKS\n' + blocks + '0\nENDSEC\n' +
    '0\nSECTION\n2\nENTITIES\n' + entities + '0\nENDSEC\n0\nEOF\n';
}
const block = (name, body) => '0\nBLOCK\n8\n0\n2\n' + name + '\n70\n0\n10\n0\n20\n0\n30\n0\n' + body + '0\nENDBLK\n8\n0\n';
const arcEnt = (layer, cx, cy, r, a0, a1) =>
  '0\nARC\n8\n' + layer + '\n10\n' + cx + '\n20\n' + cy + '\n40\n' + r + '\n50\n' + a0 + '\n51\n' + a1 + '\n';
const circleEnt = (layer, cx, cy, r) =>
  '0\nCIRCLE\n8\n' + layer + '\n10\n' + cx + '\n20\n' + cy + '\n40\n' + r + '\n';
const insertEnt = (layer, name, x, y, sx, sy, rot) =>
  '0\nINSERT\n8\n' + layer + '\n2\n' + name + '\n10\n' + x + '\n20\n' + y + '\n41\n' + sx + '\n42\n' + sy + '\n50\n' + (rot || 0) + '\n';

test('dxf-import: ARC aproksymowany odcinkami (ćwierć okręgu)', () => {
  const res = parseDXF(dxf(arcEnt('WALLS', 0, 0, 1000, 0, 90)));
  assert.equal(res.arcs, 1);
  assert.equal(res.ignoredEntities, 0);
  // 90° / 15° = 6 odcinków
  assert.equal(res.segments.length, 6);
  const total = res.segments.reduce((s, x) => s + x.len, 0);
  assert.ok(Math.abs(total - Math.PI * 1000 / 2) < 12, 'długość łuku ' + total);
  const xs = res.segments.flatMap((s) => [s.x1, s.x2]);
  const zs = res.segments.flatMap((s) => [s.z1, s.z2]);
  assert.ok(Math.min(...xs) >= 0 && Math.max(...xs) <= 1000);
  assert.ok(Math.min(...zs) >= 0 && Math.max(...zs) <= 1000);
  assert.ok(res.segments.some((s) => Math.abs(s.x1 - 1000) < 1 && Math.abs(s.z1) < 1), 'brak początku łuku (1000,0)');
  assert.ok(res.segments.some((s) => Math.abs(s.x2) < 1 && Math.abs(s.z2 - 1000) < 1), 'brak końca łuku (0,1000)');
  // mniejszy krok = więcej odcinków
  const fine = parseDXF(dxf(arcEnt('WALLS', 0, 0, 1000, 0, 90)), { arcStepDeg: 5 });
  assert.equal(fine.segments.length, 18);
});

test('dxf-import: CIRCLE daje zamknięty wielokąt przybliżający okrąg', () => {
  const res = parseDXF(dxf(circleEnt('WALLS', 500, 500, 500)));
  assert.equal(res.arcs, 1);
  assert.equal(res.segments.length, 24);
  const total = res.segments.reduce((s, x) => s + x.len, 0);
  assert.ok(Math.abs(total - 2 * Math.PI * 500) < 15, 'obwód ' + total);
});

test('dxf-import: SPLINE (B-splajn z węzłami) i fallback przez punkty kontrolne', () => {
  const spline = (closed, knots, pts) => '0\nSPLINE\n8\nWALLS\n70\n' + (closed ? 1 : 0) + '\n71\n3\n' +
    (knots ? '40\n' + knots.join('\n40\n') + '\n' : '') +
    pts.map((p) => '10\n' + p[0] + '\n20\n' + p[1] + '\n').join('');
  const b = parseDXF(dxf(spline(0, [0, 0, 0, 0, 1, 1, 1, 1], [[0, 0], [1000, 0], [1000, 1000], [0, 1000]])));
  assert.equal(b.splines, 1);
  assert.equal(b.ignoredEntities, 0);
  assert.ok(b.segments.length >= 8, 'segmentów: ' + b.segments.length);
  assert.ok(b.segments.some((s) => Math.abs(s.x1) < 5 && Math.abs(s.z1) < 5), 'początek splajnu');
  assert.ok(b.segments.some((s) => Math.abs(s.x2) < 5 && Math.abs(s.z2 - 1000) < 5), 'koniec splajnu');
  const len = b.segments.reduce((s, x) => s + x.len, 0);
  assert.ok(len > 1500, 'długość splajnu ' + len);
  // splajn bez węzłów — fallback Catmull-Rom przez punkty kontrolne
  const f = parseDXF(dxf(spline(0, null, [[0, 0], [1000, 0], [1000, 1000], [0, 1000]])));
  assert.equal(f.splines, 1);
  assert.ok(f.segments.length > 3);
  assert.ok(f.segments.some((s) => Math.abs(s.x1) < 5 && Math.abs(s.z1) < 5));
  assert.ok(f.segments.some((s) => Math.abs(s.x2) < 5 && Math.abs(s.z2 - 1000) < 5));
  // zamknięty splajn (flaga 1) ma odcinek zamykający
  const c = parseDXF(dxf(spline(1, [0, 0, 0, 0, 1, 1, 1, 1], [[0, 0], [1000, 0], [1000, 1000], [0, 1000]])));
  assert.equal(c.splines, 1);
  const first = c.segments[0], last = c.segments[c.segments.length - 1];
  assert.ok(Math.abs(first.x1 - last.x2) < 5 && Math.abs(first.z1 - last.z2) < 5, 'brak zamknięcia splajnu');
});

test('dxf-import: INSERT wstawia blok (skala, obrót, warstwa dziedziczona)', () => {
  const blocks = block('WALLUNIT', line('0', 0, 0, 1000, 0));
  const res = parseDXF(dxfWithBlocks(blocks, insertEnt('WALLS', 'WALLUNIT', 2000, 500, 2, 2, 90)));
  assert.equal(res.inserts, 1);
  assert.equal(res.ignoredEntities, 0);
  assert.equal(res.segments.length, 1);
  const s = res.segments[0];
  assert.ok(Math.abs(s.x1 - 2000) < 0.01 && Math.abs(s.z1 - 500) < 0.01, JSON.stringify(s));
  assert.ok(Math.abs(s.x2 - 2000) < 0.01 && Math.abs(s.z2 - 2500) < 0.01, JSON.stringify(s));
  assert.equal(s.len, 2000);
  assert.equal(s.layer, 'WALLS');
});

test('dxf-import: INSERT z punktem bazowym, zagnieżdżony i pomijanie warstwy', () => {
  // blok z punktem bazowym (100,0): linia 100,0 -> 1100,0 po wstawieniu w 0,0 daje 0,0 -> 1000,0
  const b1 = '0\nBLOCK\n8\n0\n2\nBASE\n70\n0\n10\n100\n20\n0\n30\n0\n' + line('0', 100, 0, 1100, 0) + '0\nENDBLK\n8\n0\n';
  const base = parseDXF(dxfWithBlocks(b1, insertEnt('WALLS', 'BASE', 0, 0, 1, 1, 0)));
  assert.equal(base.segments.length, 1);
  assert.ok(Math.abs(base.segments[0].x1) < 0.01 && Math.abs(base.segments[0].x2 - 1000) < 0.01);
  // blok zagnieżdżony: OUTER wstawia INNER w (500,0), a OUTER wstawiony w (1000,1000)
  const inner = block('INNER', line('0', 0, 0, 100, 0));
  const outer = block('OUTER', line('0', 0, 0, 0, 100) + insertEnt('0', 'INNER', 500, 0, 1, 1, 0));
  const nested = parseDXF(dxfWithBlocks(inner + outer, insertEnt('WALLS', 'OUTER', 1000, 1000, 1, 1, 0)));
  assert.equal(nested.inserts, 2);
  assert.equal(nested.segments.length, 2);
  // blok na warstwie technicznej GRID jest pomijany w całości
  const skipped = parseDXF(dxfWithBlocks(blocksOf('WALLUNIT2', line('0', 0, 0, 1000, 0)), insertEnt('GRID', 'WALLUNIT2', 0, 0, 1, 1, 0)));
  assert.equal(skipped.segments.length, 0);
  assert.ok(skipped.skippedByLayer >= 1);
  assert.ok(skipped.skippedLayers.includes('GRID'));
});
function blocksOf(name, body) { return block(name, body); }

test('dxf-import: round-trip z eksportem planDXF (obrys pomieszczenia 4000×3000)', () => {
  store.setRoom(4000, 2600, 3000);
  store.clearPlanWalls();
  store.clearOpenings();
  store.setPlanStairs([]);
  store.setPlanLabels([]);
  store.setState(store.emptyState());
  const out = planDXF();
  const res = parseDXF(out);
  assert.equal(res.segments.length, 4);
  assert.equal(res.segments.reduce((s, x) => s + x.len, 0), 14000);
  assert.ok(res.segments.every((s) => s.layer === 'WALLS'));
});
