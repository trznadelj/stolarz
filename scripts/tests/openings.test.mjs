import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { WINDOW_TYPES, DEFAULT_WINDOW_TYPE, windowTypeById, windowDims, windowLayout } from '../../public/js/window-types.js';
import * as store from '../../public/js/store.js';
import * as planRender from '../../public/js/plan-render.js';
import { garagePanelPose } from '../../public/js/garage-door.js';
import { applyCoverParts, clampCover } from '../../public/js/appliances.js';

test('okna: typy maja unikalne id, sensowne wymiary i tlumaczenia PL/EN', () => {
  assert.ok(WINDOW_TYPES.length >= 5, 'co najmniej 5 typow okien');
  const ids = new Set();
  for (const wt of WINDOW_TYPES) {
    assert.ok(!ids.has(wt.id), 'duplikat id typu okna: ' + wt.id);
    ids.add(wt.id);
    assert.ok(wt.w > 0 && wt.h > 0 && wt.sill >= 0, 'wymiary typu ' + wt.id);
    assert.ok(wt.sashes >= 1 && wt.sashes <= 3, 'liczba skrzydel ' + wt.id);
    i18n.setLang('pl');
    assert.notEqual(i18n.t(wt.labelKey), wt.labelKey, 'brak PL dla ' + wt.labelKey);
    i18n.setLang('en');
    assert.notEqual(i18n.t(wt.labelKey), wt.labelKey, 'brak EN dla ' + wt.labelKey);
  }
  i18n.setLang('pl');
  assert.equal(windowTypeById('nie-ma').id, DEFAULT_WINDOW_TYPE);
  const d0 = windowDims({});
  assert.equal(d0.w, 1200);
  assert.equal(d0.h, 1200);
  assert.equal(d0.sill, 1000);
  const bal = windowDims({ winType: 'balcony' });
  assert.equal(bal.sill, 0);
  assert.equal(bal.top, bal.h);
  const small = windowDims({ winType: 'small' });
  assert.equal(small.w, 600);
  const wide = windowDims({ winType: 'single', w: 950 });
  assert.equal(wide.w, 950);
  assert.equal(wide.h, windowTypeById('single').h);
});

test('brama segmentowa: konce paneli stykaja sie na zagieciu (otwarte 0..1)', () => {
  const cfg = { N: 5, ph: 440, doorH: 2200, inZ: 1 };
  const TH = 46;
  for (const inZ of [1, -1]) {
    const c = { ...cfg, inZ };
    for (const open of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
      const poses = [];
      for (let j = 0; j < c.N; j++) poses.push(garagePanelPose(j, open, c));
      for (let j = 0; j < poses.length; j++) {
        const p = poses[j];
        const ny = c.inZ * p.tangent.z;
        const nz = -c.inZ * p.tangent.y;
        const cy = p.y - ny * TH / 2, cz = p.z - nz * TH / 2;
        const start = { y: cy - p.tangent.y * p.chord / 2, z: cz - p.tangent.z * p.chord / 2 };
        const end = { y: cy + p.tangent.y * p.chord / 2, z: cz + p.tangent.z * p.chord / 2 };
        assert.ok(Math.abs(start.y - p.start.y) < 1e-6 && Math.abs(start.z - p.start.z) < 1e-6, 'start panelu ' + j);
        assert.ok(Math.abs(end.y - p.end.y) < 1e-6 && Math.abs(end.z - p.end.z) < 1e-6, 'end panelu ' + j);
        assert.ok(p.chord <= c.ph + 1e-6, 'cięciwa nie dłuższa niż panel');
        if (j + 1 < poses.length) {
          const q = poses[j + 1];
          assert.ok(Math.abs(end.y - q.start.y) < 1e-6 && Math.abs(end.z - q.start.z) < 1e-6, 'styk paneli ' + j + '/' + (j + 1) + ' open=' + open);
        }
      }
    }
  }
  const closed = garagePanelPose(0, 0, cfg);
  const opened = garagePanelPose(0, 1, cfg);
  assert.ok(Math.abs(closed.chord - cfg.ph) < 1e-6);
  assert.ok(Math.abs(opened.chord - cfg.ph) < 1e-6);
});

test('rolety/zaluzje: podnoszenie i opuszczanie zmienia geometrie', () => {
  assert.equal(clampCover(-1), 0);
  assert.equal(clampCover(2), 1);
  assert.equal(clampCover(NaN), 0);
  const mesh = () => ({ visible: true, scale: { y: 1 }, position: { y: 0 }, rotation: { x: 0 } });
  const fabric = mesh(), rail = mesh();
  const roller = { kind: 'roller', fabric, rail, fh: 680, top: 720 };
  applyCoverParts(roller, 0);
  assert.equal(fabric.visible, true);
  assert.ok(Math.abs(fabric.scale.y - 1) < 1e-9);
  assert.ok(Math.abs(rail.position.y - 40) < 1e-9);
  applyCoverParts(roller, 0.5);
  assert.ok(Math.abs(fabric.scale.y - 0.5) < 1e-9);
  assert.ok(Math.abs(rail.position.y - 380) < 1e-9);
  applyCoverParts(roller, 1);
  assert.equal(fabric.visible, false);
  assert.ok(Math.abs(rail.position.y - 720) < 1e-9);

  const slats = Array.from({ length: 5 }, mesh);
  const cords = [mesh(), mesh()];
  const blinds = { kind: 'blinds', slats, cords, topSlatY: 734, step: 36, headBottom: 754, tilt: 0.5 };
  applyCoverParts(blinds, 0);
  assert.ok(Math.abs(slats[4].position.y - (734 - 4 * 36)) < 1e-9);
  assert.ok(Math.abs(slats[0].rotation.x - 0.5) < 1e-9);
  assert.ok(Math.abs(cords[0].scale.y - (754 - (734 - 4 * 36))) < 1e-9);
  applyCoverParts(blinds, 1);
  assert.ok(Math.abs(slats[4].position.y - (734 - 4 * 7)) < 1e-9);
  assert.ok(Math.abs(slats[0].rotation.x) < 1e-9);
  assert.ok(Math.abs(cords[1].scale.y - (754 - (734 - 4 * 7))) < 1e-9);
});

test('S127: rozszerzone typy okien (jedno-/dwu-/trzy-, stale, wysokie, balkonowe, tarasowe, z wywietrznikiem)', () => {
  const byId = Object.fromEntries(WINDOW_TYPES.map((t) => [t.id, t]));
  for (const id of ['single', 'double', 'triple', 'fixed', 'high', 'balcony', 'terrace', 'vent', 'small']) {
    assert.ok(byId[id], 'brak typu okna: ' + id);
  }
  // wysokie/portfenetr: do podlogi
  const high = windowDims({ winType: 'high' });
  assert.equal(high.sill, 0);
  assert.equal(high.top, high.h);
  assert.ok(high.h >= 2000, 'portfenetr wysoki');
  // stale: bez skrzydel, nieotwierane
  const fixed = windowLayout({ winType: 'fixed' });
  assert.equal(fixed.kind, 'fixed');
  assert.equal(fixed.panes.length, 1);
  assert.equal(fixed.openable, false);
  assert.equal(fixed.handle, null);
  assert.equal(fixed.leaves.length, 0);
  const pane = fixed.panes[0];
  assert.ok(pane.x0 >= -fixed.w / 2 + fixed.frameT - 0.01 && pane.x1 <= fixed.w / 2 - fixed.frameT + 0.01, 'szyba w ramie');
  assert.ok(pane.y0 >= fixed.frameT - 0.01 && pane.y1 <= fixed.h - fixed.frameT + 0.01, 'szyba miedzy ramami');
  // jedno-/dwu-/trzyskrzydlowe uchylne
  for (const [id, n] of [['single', 1], ['double', 2], ['triple', 3]]) {
    const l = windowLayout({ winType: id });
    assert.equal(l.kind, 'casement');
    assert.equal(l.leaves.length, n, 'skrzydla ' + id);
    assert.equal(l.leaves.filter((x) => x.pivot).length, 1, 'jedno skrzydlo otwierane ' + id);
    assert.ok(l.handle, 'klamka ' + id);
  }
  // wywietrznik
  const vent = windowLayout({ winType: 'vent' });
  assert.equal(vent.vent, true);
  assert.ok(vent.ventRect, 'wywietrznik w ukladzie');
  assert.ok(vent.ventRect.w > 100 && vent.ventRect.y + vent.ventRect.h <= vent.h - vent.frameT + 0.01, 'wywietrznik pod gorna rama');
});

test('S127: drzwi tarasowe - 2-4 szklane panele do podlogi, prog 0, klamka', () => {
  const d = windowDims({ winType: 'terrace' });
  assert.equal(d.sill, 0);
  assert.equal(d.top, d.h);
  assert.ok(d.w >= 2000, 'szeroki modul');
  assert.equal(d.style, 'sliding');
  const l = windowLayout({ winType: 'terrace' });
  assert.equal(l.kind, 'sliding');
  assert.equal(l.leaves.length, 2, 'domyslnie 2 panele');
  assert.equal(l.leaves.filter((x) => x.pivot).length, 1, 'pierwszy panel ruchomy');
  assert.ok(l.leaves[0].travel > 0);
  assert.ok(l.handle, 'klamka w drzwiach tarasowych');
  // panele dochodza do podlogi (dolna rama) i mieszcza sie w swietle
  for (const lf of l.leaves) {
    assert.ok(lf.x >= -l.innerW / 2 - 0.01 && lf.x + lf.w <= l.innerW / 2 + 0.01, 'panel w swietle otworu');
    assert.equal(lf.h, l.innerH);
  }
  // szerszy modul => 3-4 panele, ale nie wiecej niz maxSashes
  assert.equal(windowLayout({ winType: 'terrace', w: 3600 }).leaves.length, 3);
  assert.equal(windowLayout({ winType: 'terrace', w: 4800 }).leaves.length, 4);
  assert.equal(windowLayout({ winType: 'terrace', w: 9000 }).leaves.length, 4);
  // otwieralne (dwuklik) - nie jest stale
  assert.equal(d.openable, true);
});

test('S127: rzut 2D - symbol drzwi tarasowych (panele przesuwne) i podzial skrzydel okna', () => {
  store.setState(store.emptyState('S127'));
  store.setRoom({ width: 5000, height: 2500, depth: 4000 });
  store.setOpenings([{ id: 't1', type: 'window', wall: 'front', pos: 0.5, winType: 'terrace' }]);
  let prims = planRender.buildPlanPrimitives({ dims: false });
  let slideLines = prims.filter((p) => p.g === 'plan-opening' && p.t === 'line' && p.w === 14);
  assert.equal(slideLines.length, 2, 'dwa panele przesuwne w rzucie');
  store.setOpenings([{ id: 'w1', type: 'window', wall: 'back', pos: 0.5, winType: 'triple' }]);
  prims = planRender.buildPlanPrimitives({ dims: false });
  let ticks = prims.filter((p) => p.g === 'plan-opening' && p.t === 'line' && p.w === 6);
  assert.equal(ticks.length, 2, 'trzy skrzydla = dwa slupki w rzucie');
  store.setOpenings([{ id: 'f1', type: 'window', wall: 'back', pos: 0.5, winType: 'fixed' }]);
  prims = planRender.buildPlanPrimitives({ dims: false });
  ticks = prims.filter((p) => p.g === 'plan-opening' && p.t === 'line' && p.w === 6);
  assert.equal(ticks.length, 0, 'okno stale bez podzialu skrzydel');
});
