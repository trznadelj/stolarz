// S576: P0 T3 — rozkrój/DXF nie gubi paneli dłuższych niż arkusz (blat 3200 z cutoutami i cokół 3200 po K-08).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as production from '../../public/js/production.js';

function kitchen3200() {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2500, depth: 3500 });
  store.state.name = 'NOWY-PROJEKT';
  kitchen.ensureKitchenRun();
  for (const k of ['base-door', 'drawers', 'sink', 'oven', 'hob', 'fridge', 'tall']) {
    const r = kitchen.addItem(k);
    assert.equal(r.ok, true, 'addItem ' + k);
  }
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
}

const placedPanels = (plan) => {
  const out = [];
  (plan || []).forEach((g) => (g.boards || []).forEach((b) => (b.placed || []).forEach((p) => out.push({ p, g, b }))));
  return out;
};

test('S576 P0: kuchnia 3200 — blat i cokół w planie rozkroju (długie arkusze), BOM=collect=etykiety=plan', () => {
  kitchen3200();
  const b = bom.computeBOM();
  const panels = cut.collectPanels();
  const labels = production.panelLabels();
  const auto = cut.computeCutPlanAuto(cut.DEFAULT_KERF);
  const placed = placedPanels(auto.plan);
  const boardRows = b.rows.filter((r) => r.nr && /^P/.test(r.nr));
  assert.equal(panels.length, 88, 'collectPanels: 85 (77 + 8 belek górnych K-10)');
  assert.equal(labels.length, 88, 'etykiety: 85');
  assert.equal(placed.length, 88, 'plan placed: 85 = collect/etykiety');
  assert.equal(auto.unplacedCount, 0, 'unplaced: 0');
  assert.equal(auto.plan.oversize.length, 0, 'oversize: 0');
  assert.equal(boardRows.length, 88, 'BOM: 85 wierszy płyt');
  assert.equal(b.rows.length, 93, 'BOM: 85 paneli + 5 AGD');

  const blat = placed.find((x) => /^Blat/.test(x.p.name));
  assert.ok(blat, 'Blat w planie');
  assert.equal(blat.p.w, 3200); assert.equal(blat.p.h, 620); assert.equal(blat.p.t, 38);
  assert.equal(blat.g.long, true, 'blat na długim arkuszu');
  assert.equal(blat.g.bw, 3200); assert.equal(blat.g.bh, 620);
  assert.equal(blat.p.x, 0); assert.equal(blat.p.y, 0);
  assert.equal(blat.b.placed.length, 1, 'blat w jednym kawałku');
  const cutouts = (blat.p.holes || []).filter((h) => h.type === 'cutout');
  assert.equal(cutouts.length, 2, 'blat ma 2 cutouty (zlew + płyta) w planie');

  const cokol = placed.find((x) => /^Cokół/.test(x.p.name) && x.p.w >= 3000);
  assert.ok(cokol, 'Cokół w planie');
  assert.equal(cokol.p.w, 3200); // S582 (K-08): cokół ciągły pod szafki dolne + słupek
  assert.equal(cokol.p.h, 100); assert.equal(cokol.p.t, 18);
  assert.equal(cokol.g.long, true, 'cokół na długim arkuszu');
  assert.equal(cokol.g.bw, 3200); assert.equal(cokol.g.bh, 100);

  assert.equal(auto.sheets, 8, 'arkusze: 6 standardowych + 2 długie');
  assert.equal(auto.longBoards, 2, '2 długie arkusze');
  const placedNrs = new Set(placed.map((x) => x.p.nr));
  const missing = panels.filter((p) => !placedNrs.has(p.nr)).map((p) => p.nr);
  assert.deepEqual(missing, [], 'brakujące panele w planie: ' + missing.join(', '));
});

test('S576 P0: DXF kuchni 3200 zawiera blat i cokół na długich arkuszach oraz CUTOUT (6 wycięć), z otworami', () => {
  kitchen3200();
  const auto = cut.computeCutPlanAuto(cut.DEFAULT_KERF);
  const dxf = cut.cutDXF(auto.plan, cut.DEFAULT_BOARD_W, cut.DEFAULT_BOARD_H);
  const panels = cut.collectPanels();
  const blat = panels.find((p) => /^Blat/.test(p.name));
  const cokol = panels.find((p) => /^Cokół/.test(p.name) && p.w >= 3000);
  assert.ok(dxf.includes(blat.code), 'DXF: kod blatu ' + blat.code);
  assert.ok(dxf.includes(cokol.code), 'DXF: kod cokołu ' + cokol.code);
  assert.ok(new RegExp('-P\\d+-3200x620x38').test(dxf), 'DXF: kod 3200x620x38');
  assert.ok(new RegExp('-P\\d+-3200x100x18').test(dxf), 'DXF: kod 3200x100x18');
  const cutouts = (dxf.match(/0\nLWPOLYLINE\n8\nCUTOUT\n90\n8\n/g) || []).length;
  const cutoutHoles = panels.reduce((s, p) => s + (p.holes || []).filter((h) => h.type === 'cutout').length, 0);
  assert.equal(cutouts, cutoutHoles, 'DXF: CUTOUT = wycięcia formatek (' + cutouts + '/' + cutoutHoles + ')');
  assert.ok(cutouts >= 6, 'DXF: 2 wycięcia blatu + wentylacja/syfon (>=6): ' + cutouts);
  const circles = (dxf.match(/0\nCIRCLE\n8\nDRILL_/g) || []).length;
  const holes = panels.reduce((s, p) => s + (p.holes || []).filter((h) => h.type !== 'cutout' && h.type !== 'groove').length, 0);
  assert.equal(circles, holes, 'DXF: CIRCLE = otwory formatek (' + circles + '/' + holes + ')');
  // 87 paneli + 6 obrysów arkuszy standardowych + 6 CUTOUT (długie arkusze bez podwójnego obrysu)
  const lwp = (dxf.match(/LWPOLYLINE/g) || []).length;
  assert.equal(lwp, 88 + 6 + cutouts, 'LWPOLYLINE = 85 paneli + 6 arkuszy + CUTOUT, jest ' + lwp);
});

test('S576: unplaced raportowane (plan.unplaced + auto.unplaced) — panel large nie ginie po cichu', () => {
  resetStore(store); i18n.setLang('pl');
  store.state.name = 'S576';
  const big = {
    id: store.newId(), type: 'panel', name: 'Panel specjalny L', width: 500, height: 400, thickness: 18,
    materialId: 'm-white18', grain: 0, large: true, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  };
  store.state.elements.push(big);
  const plan = cut.computeCutPlan(2800, 2070, 5, null, 10);
  assert.equal(plan.unplacedCount, 1, 'plan.unplacedCount = 1');
  assert.ok(Array.isArray(plan.unplaced) && plan.unplaced.length === 1, 'plan.unplaced lista');
  assert.equal(plan.unplaced[0].name, 'Panel specjalny L');
  assert.equal(plan.oversize.length, 1, 'plan.oversize zgodne');
  const auto = cut.computeCutPlanAuto(5);
  assert.equal(auto.unplacedCount, 1, 'auto.unplacedCount = 1');
  assert.equal(auto.unplaced[0].name, 'Panel specjalny L');
  resetStore(store); i18n.setLang('pl'); store.state.name = 'S576';
  store.state.elements.push({ id: store.newId(), type: 'panel', name: 'Blat 3200', width: 3200, height: 620, thickness: 38, materialId: 'm-sonoma18', grain: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
  const plan2 = cut.computeCutPlan(2800, 2070, 5, null, 10);
  assert.equal(plan2.unplacedCount, 0, 'blat 3200 nie jest unplaced');
  assert.equal(plan2.filter((g) => g.long).length, 1, '1 długi arkusz');
  assert.equal(plan2.find((g) => g.long).boards[0].placed[0].name, 'Blat 3200');
});
