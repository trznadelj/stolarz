import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as render from '../../public/js/plan-render.js';
import * as elevations from '../../public/js/plan-elevations.js';
import {
  PARTER_OPENINGS, PARTER_DOORS, PARTER_STAIRS, PARTER_LABELS, parterWallSegments,
  MIESZKANIE, MIESZKANIE_OPENINGS, MIESZKANIE_DOORS, MIESZKANIE_LABELS, mieszkanieWallSegments
} from '../../public/js/rooms-data.js';

const approx = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 1 : tol);

function setupParter() {
  resetStore(store);
  store.setRoom({ width: 11450, height: 2700, depth: 8950 });
  PARTER_OPENINGS.forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
  parterWallSegments().forEach((w) => store.addPlanWall(Object.assign({ t: 120, h: 0 }, w)));
  store.setPlanStairs(PARTER_STAIRS);
  store.setPlanLabels(PARTER_LABELS);
  store.state.elements = PARTER_DOORS.map((d, i) => ({
    id: 'door' + i, type: 'door', width: d.w, height: 2050, thickness: d.th || 40,
    transform: { x: d.x, y: 1025, z: d.z, rx: 0, ry: d.ry || 0, rz: 0 }
  }));
  store.state.groups = [];
}

function setupMieszkanie() {
  resetStore(store);
  store.setRoom({ width: MIESZKANIE.w, height: MIESZKANIE.h, depth: MIESZKANIE.d });
  MIESZKANIE_OPENINGS.forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
  mieszkanieWallSegments().forEach((w) => store.addPlanWall(Object.assign({ t: 120, h: 0 }, w)));
  store.setPlanLabels(MIESZKANIE_LABELS);
  store.state.elements = MIESZKANIE_DOORS.map((d, i) => ({
    id: 'door' + i, type: 'door', width: d.w, height: 2050, thickness: 40, hingeSide: d.hingeSide || 'left',
    transform: { x: d.x, y: 1025, z: d.z, rx: 0, ry: d.ry || 0, rz: 0 }
  }));
  store.state.groups = [];
}

test('plan-render: drzwi wewnetrzne Parteru — skrzydlo + luk, bez podwojenia drzwi zewnetrznych', () => {
  setupParter();
  const model = render.computePlanModel();
  // 8 drzwi w danych: 4 wewnetrzne + wejsciowe i 3 tarasowe (te rysuja otwory scian zewnetrznych)
  assert.equal(model.doors.length, 4);
  const prims = render.buildPlanPrimitives({ model, dims: false, grid: false, title: false });
  const doorPrims = prims.filter((p) => p.g === 'plan-door');
  assert.equal(doorPrims.length, 8);
  const leaves = doorPrims.filter((p) => p.t === 'line');
  const arcs = doorPrims.filter((p) => p.t === 'poly');
  assert.equal(leaves.length, 4);
  assert.equal(arcs.length, 4);
  for (const line of leaves) {
    const len = Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
    assert.ok(approx(len, 800, 110) || approx(len, 900, 110) || approx(len, 1000, 110), 'dlugosc skrzydla = szerokosc drzwi');
    assert.equal(line.ga['data-type'], 'door');
    assert.equal(line.ga['data-wall'], 'internal');
  }
  for (const arc of arcs) {
    const w = Number(arc.ga['data-w']);
    const tip = arc.pts[arc.pts.length - 1];
    // koniec luku pokrywa sie z wolnym koncem skrzydla, a caly luk jest okregiem o promieniu = szerokosc drzwi
    const leaf = leaves.find((l) => l.ga['data-w'] === arc.ga['data-w'] && approx(l.x2, tip[0], 0.5) && approx(l.y2, tip[1], 0.5));
    assert.ok(leaf, 'luk laczy sie ze skrzydlem');
    for (const q of arc.pts) {
      assert.ok(approx(Math.hypot(q[0] - leaf.x1, q[1] - leaf.y1), w, 0.5), 'luk ma promien rowny szerokosci drzwi');
    }
  }
  // drzwi zewnetrzne nadal rysowane jako otwory (front = wejsciowe, back = tarasowe)
  assert.ok(prims.some((p) => p.g === 'plan-opening' && p.ga && p.ga['data-type'] === 'door' && p.ga['data-wall'] === 'front'));
  assert.ok(prims.some((p) => p.g === 'plan-opening' && p.ga && p.ga['data-type'] === 'door' && p.ga['data-wall'] === 'back'));
});

test('plan-render: drzwi wewnetrzne Mieszkania — skrzydlo pokoju dziennego otwarte w druga strone (S198)', () => {
  setupMieszkanie();
  const model = render.computePlanModel();
  assert.equal(model.doors.length, 3);
  const prims = render.buildPlanPrimitives({ model, dims: false, grid: false, title: false });
  const leaves = prims.filter((p) => p.g === 'plan-door' && p.t === 'line');
  assert.equal(leaves.length, 3);
  // S198: drzwi przedpokoj -> pokoj dzienny (x=400, z=500) maja ry=0 — w 3D skrzydlo otwiera sie w druga strone (do przedpokoju),
  // a rzut 2D rysuje zawias po nowej stronie (x=10 po S318) i nadal kieruje luk do wiekszego pomieszczenia (pokoj, z < 500).
  // S318: skrzydlo 780 mm w otworze 800 mm — zawias 10 mm od krawedzi otworu (x=10, nie 0).
  const leaf = leaves.find((l) => (approx(l.x1, 10, 1) && approx(l.y1, 500, 1)) || (approx(l.x2, 10, 1) && approx(l.y2, 500, 1)));
  assert.ok(leaf, 'skrzydlo drzwi przy x=400/z=500 (zawias x=10)');
  const zs = [leaf.y1, leaf.y2];
  assert.ok(Math.min(...zs) < 400 && Math.max(...zs) <= 500.5, 'rzut: skrzydlo po stronie pokoju (z < 500)');
});

test('plan-render: linie pomocnicze wymiarow scian dzialowych i zewnetrznych', () => {
  resetStore(store);
  store.setRoom({ width: 4000, height: 2600, depth: 3000 });
  store.addPlanWall({ x1: -1800, z1: 0, x2: -400, z2: 0, t: 120, h: 0 });
  store.addPlanWall({ x1: 400, z1: 0, x2: 1800, z2: 0, t: 120, h: 0 });
  store.state.elements = [{ id: 'd1', type: 'door', width: 800, height: 2050, thickness: 40, transform: { x: 0, y: 1025, z: 0, rx: 0, ry: 0, rz: 0 } }];
  const model = render.computePlanModel();
  const prims = render.buildPlanPrimitives({ model, dims: true, grid: false, title: false });
  const exts = prims.filter((p) => p.g === 'plan-dims' && p.t === 'line' && p.stroke === render.PLAN.ext);
  // wewnetrzne: off = t/2 + 150 = 210; linia od t/2 + 8 = 68 do off + 55 = 265
  for (const x of [-1800, -400, 400, 1800]) {
    const hit = exts.find((p) => approx(p.x1, x, 0.5) && approx(p.x2, x, 0.5) && approx(Math.min(p.y1, p.y2), 68) && approx(Math.max(p.y1, p.y2), 265));
    assert.ok(hit, 'linia pomocnicza pionowa sciany dzialowej przy x=' + x);
  }
  // zewnetrzne (gorna strona): od 8 mm od lica sciany do DIM_OFF_TOTAL + 55 za linia wymiarowa
  const topY0 = -(1500 + 120 + 8), topY1 = -(1500 + 120 + render.DIM_OFF_TOTAL + 55);
  const outer = exts.find((p) => approx(p.x1, -2000, 0.5) && approx(p.x2, -2000, 0.5) && approx(Math.max(p.y1, p.y2), Math.max(topY0, topY1)) && approx(Math.min(p.y1, p.y2), Math.min(topY0, topY1)));
  assert.ok(outer, 'linia pomocnicza wymiaru zewnetrznego z odstepem 8 mm i przedluzeniem');
});

test('plan-render: elewacje — linia wymiaru szerokosci mebla siega dolnej krawedzi mebla', () => {
  resetStore(store);
  store.setRoom({ width: 3000, height: 2500, depth: 3000 });
  // szafka wiszaca (y0 = 1500) przy scianie tylnej
  store.state.elements = [{ id: 'f1', type: 'drawer', width: 600, height: 400, depth: 400, frontThickness: 18, transform: { x: 0, y: 1700, z: -1400, rx: 0, ry: 0, rz: 0 } }];
  store.state.groups = [];
  const svg = elevations.buildElevationsSVG(elevations.computeElevationModel());
  // X(a0)=710+1200=1910; Y(y0)=3640-1500=2140 -> start 8 mm pod meblem (2148), koniec 34 mm za linia (3814)
  assert.ok(svg.includes('x1="1910" y1="2148" x2="1910" y2="3814"'), 'linia pomocnicza od dolu szafki wiszacej');
});
