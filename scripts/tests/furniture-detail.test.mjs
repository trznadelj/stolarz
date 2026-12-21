import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as drilling from '../../public/js/drilling.js';
import {
  furnitureTarget, targetBox, explodeOffsets, connectorRows, holeSummary, drillingMarkers, groupPartRows, elementBox
} from '../../public/js/furniture-detail-model.js';
import { resetStore } from './helpers.mjs';

function makeCabinet(over, kind) {
  resetStore(store);
  templates.applyTemplate(kind || 'szafka', Object.assign({ width: 800, height: 720, depth: 560, shelfCount: 2, doors: 2, drawers: 0, topOverlap: 'top' }, over || {}));
  const gid = store.state.groups[0].id;
  const els = store.state.elements;
  const target = furnitureTarget(els, store.state.groups, els[0].id);
  return { gid, els, target };
}

test('furniture-detail: target mebla = cała grupa, pojedynczy element bez grupy, brak zaznaczenia', () => {
  const { gid, els, target } = makeCabinet();
  assert.equal(target.isGroup, true);
  assert.equal(target.groupId, gid);
  assert.equal(target.name, 'Szafka');
  assert.equal(target.members.length, els.length);
  assert.ok(target.members.every((e) => e.groupId === gid));
  assert.equal(furnitureTarget(els, store.state.groups, null), null);
  assert.equal(furnitureTarget(els, store.state.groups, 'brak'), null);
  // pojedyncza płyta spoza grupy
  const p = store.newPanel({ name: 'Samotna' });
  store.state.elements.push(p);
  const single = furnitureTarget(store.state.elements, store.state.groups, p.id);
  assert.equal(single.isGroup, false);
  assert.equal(single.groupId, null);
  assert.deepEqual(single.members.map((m) => m.id), [p.id]);
  assert.equal(single.name, 'Samotna');
});

test('furniture-detail: gabaryty mebla (targetBox) i AABB elementu z obrotem', () => {
  const { target } = makeCabinet();
  const box = targetBox(target.members);
  assert.ok(box);
  assert.ok(Math.abs(box.size.x - 800) < 2, 'szerokość: ' + box.size.x);
  assert.ok(Math.abs(box.size.y - 720) < 2, 'wysokość: ' + box.size.y);
  assert.ok(box.size.z >= 560 && box.size.z <= 600, 'głębokość: ' + box.size.z);
  // bok szafki obrócony o 90° wokół Y: grubość 18 na X, głębokość 560 na Z
  const side = target.members.find((e) => e.name === 'Bok lewy');
  const sb = elementBox(side);
  assert.ok(Math.abs(sb.size.x - 18) < 0.5, 'bok X: ' + sb.size.x);
  assert.ok(Math.abs(sb.size.z - 560) < 0.5, 'bok Z: ' + sb.size.z);
  assert.ok(Math.abs(sb.size.y - 684) < 0.5, 'bok Y: ' + sb.size.y);
  // łączniki nie zmieniają gabarytu
  const onlyConn = target.members.filter((e) => ['confirmat', 'eccentric', 'through'].includes(e.type));
  assert.equal(targetBox(onlyConn), null);
});

test('furniture-detail: rozkład (explodeOffsets) — boki na zewnątrz, góra/dół w pionie, fronty do przodu, półki naprzemiennie', () => {
  const { target } = makeCabinet();
  const zero = explodeOffsets(target.members, 0);
  target.members.forEach((e) => { const v = zero[e.id]; assert.ok(v); assert.equal(Math.hypot(v.x, v.y, v.z), 0, 'factor 0: ' + e.name); });
  const off = explodeOffsets(target.members, 1);
  const byName = (n) => target.members.find((e) => e.name === n);
  const L = byName('Bok lewy'), R = byName('Bok prawy'), Top = byName('Wierzch'), Bot = byName('Dno'), Back = byName('Tył');
  assert.ok(off[L.id].x < -100 && Math.abs(off[L.id].y) < 1 && Math.abs(off[L.id].z) < 1, 'lewy bok w −X: ' + JSON.stringify(off[L.id]));
  assert.ok(off[R.id].x > 100 && Math.abs(off[R.id].y) < 1, 'prawy bok w +X');
  assert.ok(off[Top.id].y > 100 && Math.abs(off[Top.id].x) < 1, 'wierzch w +Y');
  assert.ok(off[Bot.id].y < -100 && Math.abs(off[Bot.id].x) < 1, 'dno w −Y');
  assert.ok(off[Back.id].z < -100 && Math.abs(off[Back.id].x) < 1, 'tył w −Z');
  const door = byName('Drzwi lewe');
  assert.ok(off[door.id].z > 150 && Math.abs(off[door.id].x) < 1 && Math.abs(off[door.id].y) < 1, 'drzwi do przodu: ' + JSON.stringify(off[door.id]));
  const shelves = target.members.filter((e) => e.name === 'Półka');
  assert.equal(shelves.length, 2);
  assert.ok(off[shelves[0].id].y * off[shelves[1].id].y < 0, 'półki w przeciwne strony');
  // połowa suwaka = połowa przesunięcia
  const half = explodeOffsets(target.members, 0.5);
  assert.ok(Math.abs(half[L.id].x - off[L.id].x / 2) < 1e-6);
  // łączniki jadą z elementami (nie zostają w środku)
  const conn = target.members.find((e) => e.type === 'confirmat');
  const cv = off[conn.id];
  assert.ok(Math.hypot(cv.x, cv.y, cv.z) > 10, 'łącznik w rozkładzie: ' + JSON.stringify(cv));
  // wartość poza zakresem jest przycinana do 0..1
  const clamped = explodeOffsets(target.members, 5);
  assert.ok(Math.abs(clamped[L.id].x - off[L.id].x) < 1e-6);
});

test('furniture-detail: lista łączników (typ, SKU, liczba) z connectors.js/fitting-skus.js', () => {
  const { target } = makeCabinet();
  const rows = connectorRows(target.members);
  const conf = rows.find((r) => r.type === 'confirmat');
  const ecc = rows.find((r) => r.type === 'eccentric');
  assert.ok(conf && ecc);
  assert.equal(conf.sku, 'confirmat-7x50');
  assert.equal(conf.name, 'Konfirmat');
  assert.equal(conf.count, target.members.filter((e) => e.type === 'confirmat').length);
  assert.equal(ecc.sku, 'ecc-15-34');
  assert.equal(ecc.count, target.members.filter((e) => e.type === 'eccentric').length);
  assert.ok(conf.count + ecc.count === rows.reduce((s, r) => s + r.count, 0));
  // wariant mimośrodu zmienia SKU
  const { target: t2 } = makeCabinet({ connectionTop: 'eccentric', connectionVariant: 'ecc-12-24' });
  const ecc2 = connectorRows(t2.members).find((r) => r.type === 'eccentric');
  assert.equal(ecc2.sku, 'ecc-12-24');
});

test('furniture-detail: wiercenia — podsumowanie (średnica, głębokość, liczba) i markery 3D', () => {
  const { target, els } = makeCabinet();
  const scope = new Set(target.members.map((m) => m.id));
  const dm = drilling.computeDrilling(els, scope, { groups: store.state.groups });
  const sum = holeSummary(dm, target.members, 'pl');
  assert.ok(sum.total > 50, 'liczba otworów: ' + sum.total);
  assert.equal(sum.rows.reduce((s, r) => s + r.count, 0), sum.total);
  const edge = sum.rows.find((r) => r.type === 'confirmat-edge');
  assert.ok(edge && edge.dia === 5 && edge.depth === 34 && edge.count >= 4, 'konfirmat krawędź: ' + JSON.stringify(edge));
  assert.ok(edge.label.includes('Konfirmat'));
  const cam = sum.rows.find((r) => r.type === 'eccentric-cam');
  assert.ok(cam && cam.dia === 15 && cam.depth === 14);
  const markers = drillingMarkers(dm, target.members);
  assert.equal(markers.length, sum.total);
  assert.ok(markers.every((m) => Array.isArray(m.pos) && m.pos.length === 3 && m.pos.every(Number.isFinite)));
  assert.ok(markers.every((m) => m.pos.every((v) => Math.abs(v) < 2000)));
  // płyta z systemem 32 ma markery w lokalnym układzie płyty (x od −w/2 do w/2)
  const side = target.members.find((e) => e.name === 'Bok lewy');
  const sm = markers.filter((m) => m.elId === side.id);
  assert.ok(sm.length > 10);
  assert.ok(sm.every((m) => m.pos[0] >= -side.width / 2 - 1 && m.pos[0] <= side.width / 2 + 1));
  // szafka z szufladą: otwory szuflady liczone (front/boki/tył/dno), bez podwójnego liczenia
  const { target: t2, els: els2 } = makeCabinet({ drawers: 2, doors: 1, shelfCount: 1 });
  const scope2 = new Set(t2.members.map((m) => m.id));
  const dm2 = drilling.computeDrilling(els2, scope2, { groups: store.state.groups });
  const sum2 = holeSummary(dm2, t2.members, 'pl');
  const mk2 = drillingMarkers(dm2, t2.members);
  assert.ok(sum2.total > sum.total, 'szuflada dodaje otwory');
  assert.equal(mk2.length, sum2.total);
  assert.ok(mk2.some((m) => { const e = t2.members.find((x) => x.id === m.elId); return e && e.type === 'drawer'; }), 'markery szuflady');
});

test('furniture-detail: tabela części (BOM) — nazwa, wymiary, materiał, okleina, szt., suma', () => {
  const { target, els } = makeCabinet();
  const scope = new Set(target.members.map((m) => m.id));
  const b = bom.computeBOM(scope);
  const grouped = groupPartRows(b.rows.filter((r) => r.elId && scope.has(r.elId)));
  assert.equal(grouped.totalQty, 9, '7 płyt + 2 drzwi');
  assert.equal(grouped.rows.length, 8, '2 identyczne półki grupowane');
  const side = grouped.rows.find((r) => r.name === 'Bok lewy');
  assert.ok(side);
  assert.equal(side.w, 560); assert.equal(side.h, 684); assert.equal(side.t, 18);
  assert.ok(side.mat.length > 0 && side.edges.length > 0);
  const shelf = grouped.rows.find((r) => r.name === 'Półka');
  assert.equal(shelf.qty, 2);
  const door = grouped.rows.find((r) => r.name === 'Drzwi lewe');
  assert.ok(door && door.w > 300);
  assert.ok(grouped.totalArea > 3 && grouped.totalArea < 5, 'powierzchnia: ' + grouped.totalArea);
  for (const r of grouped.rows) {
    assert.equal(r.area, (r.w * r.h * r.qty) / 1e6);
    assert.ok(r.qty >= 1);
  }
  // pusty BOM
  const empty = groupPartRows([]);
  assert.deepEqual(empty, { rows: [], totalQty: 0, totalArea: 0 });
});
