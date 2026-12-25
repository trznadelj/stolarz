import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as drilling from '../../public/js/drilling.js';
import { cutoutPanelGeometry } from '../../public/js/scene-geometry.js';
import { KITCHEN_SINK, SINK_TYPES, sinkCutoutFor } from '../../public/js/sink-types.js';

function setupRoom(wall, items, opts) {
  const o = opts || {};
  store.setState(store.emptyState('S129'));
  store.setRoom({ width: o.W || 3640, height: 2500, depth: o.D || 3640 });
  store.setOpenings([]);
  const mk = (type, w, extra) => Object.assign({ id: 'k-' + type, type, width: w, height: 720, depth: 560 }, extra || {});
  const run = JSON.parse(JSON.stringify({
    wall, wallLength: 3640, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-sonoma18', bodyMaterial: 'm-sonoma18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items
  }));
  kitchen.setKitchenRun(run);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const top = (store.state.elements || []).find((e) => e.isCountertop);
  const sink = (store.state.elements || []).find((e) => e.appliance === 'sink');
  return { top, sink, run };
}

function filmRun(sinkType) {
  const it = (type, w, extra) => Object.assign({ id: 'k-' + type, type, width: w, height: 720, depth: 560 }, extra || {});
  return [
    it('cargo', 300), it('sink', 900, { sinkDecor: true, sinkType: sinkType || 'bowl' }),
    it('oven', 600, { agd: true }), it('drawers', 600, { drawers: 4 }), it('base-door', 600), it('fridge', 600)
  ];
}

// Środek wycięcia w układzie świata (ten sam obrót, co w scenie: Euler XYZ z transform elementu).
function cutoutWorldCenter(top, c) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(top.transform.rx || 0, top.transform.ry || 0, top.transform.rz || 0, 'XYZ'));
  const lx = c.x - top.width / 2;
  const ly = -top.height / 2 + c.front + c.d / 2;
  return new THREE.Vector3(lx, ly, 0).applyQuaternion(q).add(new THREE.Vector3(top.transform.x, top.transform.y, top.transform.z));
}

// Ile trójkątów geometrii leży w środku prostokąta wycięcia (powinno być 0 — dziura na wylot).
function trisInsideCutout(geom, cut, w, h) {
  const pos = geom.attributes.position;
  const idx = geom.index;
  const n = idx ? idx.count / 3 : pos.count / 3;
  const cx = cut.x - w / 2, cy = -h / 2 + cut.front + cut.d / 2;
  let inside = 0, total = 0;
  for (let i = 0; i < n; i++) {
    const a = idx ? idx.getX(i * 3) : i * 3, b = idx ? idx.getX(i * 3 + 1) : i * 3 + 1, c = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;
    const x = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const y = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    total++;
    if (Math.abs(x - cx) < cut.w / 2 - 4 && Math.abs(y - cy) < cut.d / 2 - 4) inside++;
  }
  return { inside, total };
}

test('S129: kuchnia z kreatora — wycięcie pod zlew jest pod zlewem na każdej ścianie (także lewej/prawej)', () => {
  for (const wall of ['back', 'front', 'left', 'right']) {
    const { top, sink } = setupRoom(wall, filmRun('bowl'));
    assert.ok(top, wall + ': blat w projekcie');
    assert.ok(sink, wall + ': zlew w projekcie');
    assert.ok(Array.isArray(top.cutouts) && top.cutouts.length >= 2, wall + ': blat ma cutouts');
    const c = top.cutouts.find((x) => x.type === 'sink');
    assert.ok(c, wall + ': wycięcie pod zlew');
    // S152: wycięcie mniejsze od zlewu (ramka zakrywa krawędź) i wyśrodkowane pod zlewem.
    const exp = sinkCutoutFor('bowl', KITCHEN_SINK.width, KITCHEN_SINK.depth);
    assert.equal(c.w, exp.w, wall + ': szerokość wycięcia ' + exp.w);
    assert.equal(c.d, exp.d, wall + ': głębokość wycięcia ' + exp.d);
    assert.ok(c.w < KITCHEN_SINK.width && c.d < KITCHEN_SINK.depth, wall + ': wycięcie mniejsze od zlewu');
    const expFront = kitchen.TOP_DEPTH / 2 - KITCHEN_SINK.zOffset - exp.d / 2;
    assert.ok(Math.abs(c.front - expFront) < 0.2, wall + ': wycięcie wyśrodkowane w głębi blatu (' + c.front + ' vs ' + expFront + ')');
    const wc = cutoutWorldCenter(top, c);
    assert.ok(Math.abs(wc.x - sink.transform.x) < 1, wall + ': wycięcie X pod zlewem (' + wc.x.toFixed(0) + ' vs ' + sink.transform.x.toFixed(0) + ')');
    assert.ok(Math.abs(wc.z - sink.transform.z) < 1, wall + ': wycięcie Z pod zlewem (' + wc.z.toFixed(0) + ' vs ' + sink.transform.z.toFixed(0) + ')');
  }
});

test('S129: geometria blatu ma faktyczny otwór pod zlew (cutoutPanelGeometry), nie tylko kolor', () => {
  const { top } = setupRoom('left', filmRun('bowl'));
  const c = top.cutouts.find((x) => x.type === 'sink');
  const g = cutoutPanelGeometry(top);
  g.computeBoundingBox();
  const bb = g.boundingBox;
  assert.ok(Math.abs(bb.min.x + top.width / 2) < 0.5 && Math.abs(bb.max.x - top.width / 2) < 0.5, 'bbox X blatu');
  assert.ok(Math.abs(bb.min.y + top.height / 2) < 0.5 && Math.abs(bb.max.y - top.height / 2) < 0.5, 'bbox Y blatu');
  assert.ok(Math.abs(bb.min.z + (top.thickness || 18) / 2) < 0.5 && Math.abs(bb.max.z - (top.thickness || 18) / 2) < 0.5, 'bbox Z (grubość)');
  const { inside, total } = trisInsideCutout(g, c, top.width, top.height);
  assert.ok(total > 20, 'geometria blatu ma siatkę (' + total + ' trójkątów)');
  assert.equal(inside, 0, 'w środku wycięcia pod zlew nie ma żadnego trójkąta (dziura na wylot)');
  // wycięcie pod płytę też jest otworem
  const h = top.cutouts.find((x) => x.type === 'hob');
  assert.ok(h, 'wycięcie pod płytę');
  const hob = trisInsideCutout(g, h, top.width, top.height);
  assert.equal(hob.inside, 0, 'w środku wycięcia pod płytę też nie ma geometrii');
});

test('S129: wycięcie nie znika po zmianie materiału całej kuchni ani przy zmianie typu zlewu', () => {
  const { top, sink } = setupRoom('left', filmRun('bowl'));
  const before = JSON.stringify(top.cutouts);
  const gBefore = trisInsideCutout(cutoutPanelGeometry(top), top.cutouts.find((x) => x.type === 'sink'), top.width, top.height);
  kitchen.applyRunMaterial('m-green18');
  const topAfter = store.state.elements.find((e) => e.isCountertop);
  assert.equal(JSON.stringify(topAfter.cutouts), before, 'cutouts blatu bez zmian po applyRunMaterial');
  const cAfter = topAfter.cutouts.find((x) => x.type === 'sink');
  const wcAfter = cutoutWorldCenter(topAfter, cAfter);
  assert.ok(Math.abs(wcAfter.x - sink.transform.x) < 1 && Math.abs(wcAfter.z - sink.transform.z) < 1, 'wycięcie nadal pod zlewem po zmianie materiału');
  const gAfter = trisInsideCutout(cutoutPanelGeometry(topAfter), cAfter, topAfter.width, topAfter.height);
  assert.equal(gAfter.inside, 0, 'geometria nadal ma otwór po zmianie materiału');
  assert.equal(gBefore.inside, 0);

  for (const st of SINK_TYPES) {
    const r = setupRoom('left', filmRun(st.id));
    const c = r.top.cutouts.find((x) => x.type === 'sink');
    assert.ok(c, st.id + ': wycięcie pod zlew');
    const exp = sinkCutoutFor(st.id, KITCHEN_SINK.width, KITCHEN_SINK.depth);
    assert.ok(c.w === exp.w && c.d === exp.d, st.id + ': wycięcie ' + exp.w + '×' + exp.d + ' (jest ' + c.w + '×' + c.d + ')');
    const wc = cutoutWorldCenter(r.top, c);
    assert.ok(Math.abs(wc.x - r.sink.transform.x) < 1 && Math.abs(wc.z - r.sink.transform.z) < 1, st.id + ': wycięcie pod zlewem po zmianie typu zlewu');
    assert.equal(trisInsideCutout(cutoutPanelGeometry(r.top), c, r.top.width, r.top.height).inside, 0, st.id + ': otwór w geometrii');
  }
});

test('S129: wycięcie pod zlew w BOM, rozkroju i wierceniach (rysunek/CNC)', () => {
  const { top } = setupRoom('left', filmRun('bowl'));
  const c = top.cutouts.find((x) => x.type === 'sink');
  const b = bom.computeBOM();
  const row = b.rows.find((r) => r.elId === top.id);
  assert.ok(row, 'wiersz BOM blatu');
  assert.ok(/zlew/i.test(row.name), 'BOM: opis wycięcia pod zlew (' + row.name + ')');
  const panels = cut.collectPanels();
  const cp = panels.find((p) => p.w === Math.round(top.width) && p.h === Math.round(top.height) && /zlew/i.test(p.name));
  assert.ok(cp, 'rozkrój: blat z dopiskiem o wycięciu pod zlew');
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  const holes = ((dm[top.id] && dm[top.id].whole) || []).filter((h) => h.type === 'cutout');
  assert.equal(holes.length, top.cutouts.length, 'wiercenia/rysunek: wycięcia blatu');
  const hc = holes.find((h) => Math.round(h.w) === Math.round(c.w) && Math.round(h.h) === Math.round(c.d));
  assert.ok(hc, 'wycięcie ' + c.w + '×' + c.d + ' w wierceniach');
  assert.ok(Math.abs(hc.x - c.x) < 0.2, 'środek wycięcia X w układzie płyty (' + hc.x + ' vs ' + c.x + ')');
  assert.ok(Math.abs(hc.y - (c.front + c.d / 2)) < 0.2, 'środek wycięcia Y w układzie płyty');
});
