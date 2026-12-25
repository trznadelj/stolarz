import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as drc from '../../public/js/drc.js';
import { t } from '../../public/js/i18n.js';
import { ROOM_KITCHEN_RUN } from '../../public/js/rooms-data.js';
import {
  KITCHEN_SINK, SINK_GEOM, SINK_CUTOUT, SINK_TYPES,
  kitchenSinkSize, sinkCutoutFor, sinkTubRect
} from '../../public/js/sink-types.js';

const RIM_TYPES = ['bowl', 'bowl15', 'double', 'drainer', 'ceramic'];
const WIDTHS = [600, 500, 450];

function items(...list) {
  let n = 0;
  return list.map(([type, width, extra]) => Object.assign({ id: 'k' + (++n) + '-' + type, type, width, height: 720, depth: 560 }, extra || {}));
}

function setupRoom(list, sinkType, wall) {
  store.setState(store.emptyState('S152'));
  const W = 5200, D = 5200;
  store.setRoom({ width: W, height: 2500, depth: D });
  store.setOpenings([]);
  const run = JSON.parse(JSON.stringify({
    wall: wall || 'back', wallLength: W, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-sonoma18', bodyMaterial: 'm-sonoma18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: list
  }));
  const sinkIt = run.items.find((i) => i.type === 'sink');
  if (sinkIt && sinkType) sinkIt.sinkType = sinkType;
  kitchen.setKitchenRun(run);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const top = store.state.elements.find((e) => e.isCountertop);
  const sink = store.state.elements.find((e) => e.appliance === 'sink');
  return { top, sink, run };
}

// Środek wycięcia w układzie świata (ten sam obrót, co w scenie: Euler XYZ z transform elementu).
function cutoutWorldCenter(top, c) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(top.transform.rx || 0, top.transform.ry || 0, top.transform.rz || 0, 'XYZ'));
  const lx = c.x - top.width / 2;
  const ly = -top.height / 2 + c.front + c.d / 2;
  return new THREE.Vector3(lx, ly, 0).applyQuaternion(q).add(new THREE.Vector3(top.transform.x, top.transform.y, top.transform.z));
}

function cutoutMarginIssues() {
  const key = t('drc.cutoutMargin');
  return drc.runDRC().filter((i) => String(i.text || '').indexOf(key) === 0);
}

test('S152: zlew w kuchni — rozmiar zlewu i wycięcia rosną razem z szafką (600/500/450)', () => {
  assert.deepEqual(kitchenSinkSize(600), { w: 560, d: 460 });
  assert.deepEqual(kitchenSinkSize(500), { w: 460, d: 460 });
  assert.deepEqual(kitchenSinkSize(450), { w: 410, d: 460 });
  assert.deepEqual(kitchenSinkSize(300), { w: 300, d: 460 });

  for (const w of WIDTHS) {
    const sink = kitchenSinkSize(w);
    for (const type of RIM_TYPES) {
      const c = sinkCutoutFor(type, sink.w, sink.d);
      const rimW = type === 'ceramic' ? SINK_GEOM.rimWceramic : SINK_GEOM.rimW;
      // wycięcie mniejsze od zewnętrznych wymiarów zlewu (ramka zakrywa krawędź otworu)
      assert.equal(c.w, sink.w - 2 * SINK_CUTOUT.rimOverlap, type + '/' + w + ': szerokość wycięcia');
      assert.equal(c.d, sink.d - 2 * SINK_CUTOUT.rimOverlap, type + '/' + w + ': głębokość wycięcia');
      assert.ok(c.w < sink.w && c.d < sink.d, type + '/' + w + ': wycięcie mniejsze od zlewu');
      assert.ok((sink.w - c.w) / 2 < rimW, type + '/' + w + ': zakładka ramki (' + ((sink.w - c.w) / 2) + ' < ' + rimW + ')');
      // ...ale większe od światła misy (ramka nie wchodzi do wanny)
      const tub = sinkTubRect(type, sink.w, sink.d);
      const innerW = tub.x1 - tub.x0, innerD = tub.z1 - tub.z0;
      assert.ok(c.w > innerW && c.d > innerD, type + '/' + w + ': wycięcie większe od światła misy (' + c.w + '>' + innerW + ', ' + c.d + '>' + innerD + ')');
    }
    // undermount: bez ramki — dziura mniejsza od wanny (blat zakrywa górną krawędź misy), ale większa od wnętrza misy
    const u = sinkCutoutFor('undermount', sink.w, sink.d);
    const tub = sinkTubRect('undermount', sink.w, sink.d);
    const tubW = tub.x1 - tub.x0, tubD = tub.z1 - tub.z0;
    assert.equal(u.w, tubW - SINK_CUTOUT.underGap, 'undermount/' + w + ': szerokość wycięcia = wanna − ' + SINK_CUTOUT.underGap);
    assert.equal(u.d, tubD - SINK_CUTOUT.underGap, 'undermount/' + w + ': głębokość wycięcia = wanna − ' + SINK_CUTOUT.underGap);
    assert.ok(u.w < tubW && u.d < tubD, 'undermount/' + w + ': dziura nie większa od wanny');
    assert.ok(u.w > tubW - 16 && u.d > tubD - 16, 'undermount/' + w + ': blat nie wchodzi do wnętrza misy (ścianka 8 mm)');
  }
});

test('S152: wycięcie pod zlew jest mniejsze od zlewu, wycentrowane i bez błędów marginesu DRC (600/500/450)', () => {
  for (const w of WIDTHS) {
    for (const type of ['bowl', 'ceramic', 'undermount']) {
      const { top, sink } = setupRoom(items(['cargo', 300], ['sink', w], ['drawers', 600]), type, 'back');
      assert.ok(top && sink, type + '/' + w + ': blat i zlew');
      const sinkSize = kitchenSinkSize(w);
      assert.ok(Math.abs(sink.width - sinkSize.w) < 0.01 && Math.abs(sink.depth - sinkSize.d) < 0.01, type + '/' + w + ': dekoracja zlewu ' + sinkSize.w + '×' + sinkSize.d);
      const c = top.cutouts.find((x) => x.type === 'sink');
      assert.ok(c, type + '/' + w + ': wycięcie pod zlew');
      const exp = sinkCutoutFor(type, sinkSize.w, sinkSize.d);
      assert.equal(c.w, exp.w, type + '/' + w + ': szerokość wycięcia');
      assert.equal(c.d, exp.d, type + '/' + w + ': głębokość wycięcia');
      assert.ok(c.w < sinkSize.w && c.d < sinkSize.d, type + '/' + w + ': wycięcie mniejsze od zlewu');
      const wc = cutoutWorldCenter(top, c);
      assert.ok(Math.abs(wc.x - sink.transform.x) <= 1, type + '/' + w + ': środek wycięcia X = środek zlewu (' + wc.x.toFixed(1) + ' vs ' + sink.transform.x.toFixed(1) + ')');
      assert.ok(Math.abs(wc.z - sink.transform.z) <= 1, type + '/' + w + ': środek wycięcia Z = środek zlewu (' + wc.z.toFixed(1) + ' vs ' + sink.transform.z.toFixed(1) + ')');
      assert.ok(c.front >= 40 && top.height - (c.front + c.d) >= 40, type + '/' + w + ': wycięcie nie bliżej niż 40 mm od krawędzi blatu');
      assert.deepEqual(cutoutMarginIssues(), [], type + '/' + w + ': brak błędu DRC o marginesie wycięcia');
    }
  }
});

test('S152: wycięcie pod zlew wycentrowane na każdej ścianie (obrót blatu i zlewu)', () => {
  for (const wall of ['back', 'front', 'left', 'right']) {
    const { top, sink } = setupRoom(items(['cargo', 300], ['sink', 600], ['drawers', 600]), 'bowl', wall);
    assert.ok(top && sink, wall + ': blat i zlew');
    const c = top.cutouts.find((x) => x.type === 'sink');
    assert.ok(c, wall + ': wycięcie pod zlew');
    const wc = cutoutWorldCenter(top, c);
    assert.ok(Math.abs(wc.x - sink.transform.x) <= 1, wall + ': środek wycięcia X = środek zlewu (' + wc.x.toFixed(1) + ' vs ' + sink.transform.x.toFixed(1) + ')');
    assert.ok(Math.abs(wc.z - sink.transform.z) <= 1, wall + ': środek wycięcia Z = środek zlewu (' + wc.z.toFixed(1) + ' vs ' + sink.transform.z.toFixed(1) + ')');
  }
});

test('S152: demo Kuchnia i Kuchnia z wyspą — brak 20 mm przesunięcia wycięcia względem zlewu (600/500)', () => {
  for (const key of Object.keys(ROOM_KITCHEN_RUN)) {
    for (const type of ['bowl', 'ceramic', 'drainer', 'undermount']) {
      store.setState(store.emptyState('S152 demo'));
      store.setRoom({ width: 5400, height: 2600, depth: 4400 });
      store.setOpenings([]);
      const run = JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN[key]));
      run.items.find((i) => i.type === 'sink').sinkType = type;
      kitchen.setKitchenRun(run);
      kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
      const top = store.state.elements.find((e) => e.isCountertop);
      const sink = store.state.elements.find((e) => e.appliance === 'sink');
      const c = top.cutouts.find((x) => x.type === 'sink');
      assert.ok(c, key + '/' + type + ': wycięcie pod zlew');
      const exp = sinkCutoutFor(type, KITCHEN_SINK.width, KITCHEN_SINK.depth);
      assert.equal(c.w, exp.w, key + '/' + type + ': szerokość wycięcia');
      assert.equal(c.d, exp.d, key + '/' + type + ': głębokość wycięcia');
      assert.ok(c.w < KITCHEN_SINK.width && c.d < KITCHEN_SINK.depth, key + '/' + type + ': wycięcie mniejsze od zlewu');
      const wc = cutoutWorldCenter(top, c);
      assert.ok(Math.abs(wc.x - sink.transform.x) <= 1, key + '/' + type + ': wycięcie X pod zlewem (' + wc.x.toFixed(1) + ' vs ' + sink.transform.x.toFixed(1) + ')');
      assert.ok(Math.abs(wc.z - sink.transform.z) <= 1, key + '/' + type + ': wycięcie Z pod zlewem (' + wc.z.toFixed(1) + ' vs ' + sink.transform.z.toFixed(1) + ')');
      if (type !== 'undermount') {
        assert.deepEqual(cutoutMarginIssues(), [], key + '/' + type + ': brak błędu DRC o marginesie wycięcia');
      }
    }
  }
});
