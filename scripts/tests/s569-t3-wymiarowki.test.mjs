// S569: poprawki T3 — wymiarówki produkcyjne: jedna płyta na piekarnik+hob, mechanizmy w BOM,
// DXF z otworami i wycięciami, kratka lodówki w BOM, podgląd szybkiej szafki, głębokość AGD w BOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as kitchen from '../../public/js/kitchen.js';
import { buildQuickCabinet, quickCabinetPreview } from '../../public/js/quick-cabinet.js';

function baseRun(items) {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 }); store.state.name = 'S569';
  kitchen.setKitchenRun({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: items || []
  });
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return store.state.elements || [];
}

test('S569 P0-1: piekarnik + hob — jedna płyta indukcyjna, jedno wycięcie hob, jeden wiersz AGD', () => {
  const els = baseRun([
    { id: 'x1', type: 'oven', width: 600, height: 720, depth: 560 },
    { id: 'x2', type: 'hob', width: 600, height: 720, depth: 560 }
  ]);
  const cooktops = els.filter((e) => e.appliance === 'cooktop');
  assert.equal(cooktops.length, 1, 'dokładnie 1 płyta indukcyjna (było 2)');
  const top = els.find((e) => (e.isCountertop || /^Blat/.test(e.name || '')) && e.cutouts && e.cutouts.length);
  assert.ok(top, 'blat z wycięciem');
  const hobs = top.cutouts.filter((c) => c.type === 'hob');
  assert.equal(hobs.length, 1, 'dokładnie 1 wycięcie pod płytę (było 2)');
  const b = bom.computeBOM();
  const ctRows = b.rows.filter((r) => /Kuchenka indukcyjna/i.test(r.name || ''));
  assert.equal(ctRows.length, 1, 'BOM: 1 płyta indukcyjna');
  const topRow = b.rows.find((r) => /Blat/i.test(r.name || ''));
  assert.equal((String(topRow.name).match(/płytę indukcyjną/g) || []).length, 1, 'nazwa blatu: jedno wycięcie hob: ' + topRow.name);

  // oven bez hob nadal ma płytę; hob bez oven też ma płytę
  const elsOven = baseRun([{ id: 'y1', type: 'oven', width: 600, height: 720, depth: 560 }]);
  assert.equal(elsOven.filter((e) => e.appliance === 'cooktop').length, 1, 'sam piekarnik: płyta jest');
  assert.equal(elsOven.find((e) => /^Blat/.test(e.name || '')).cutouts.filter((c) => c.type === 'hob').length, 1, 'sam piekarnik: wycięcie jest');
  const elsHob = baseRun([{ id: 'y2', type: 'hob', width: 600, height: 720, depth: 560 }]);
  assert.equal(elsHob.filter((e) => e.appliance === 'cooktop').length, 1, 'sam hob: płyta jest');
  assert.equal(elsHob.find((e) => /^Blat/.test(e.name || '')).cutouts.filter((c) => c.type === 'hob').length, 1, 'sam hob: wycięcie jest');
  // agd:false dalej wyłącza
  const elsNo = baseRun([{ id: 'y3', type: 'hob', width: 600, height: 720, depth: 560, agd: false }]);
  assert.equal(elsNo.filter((e) => e.appliance === 'cooktop').length, 0, 'agd:false bez płyty');
});

test('S569 P0-2: narożna 128×60 — karuzela/LeMans/Magic w wierszach BOM i w wycenie', () => {
  const cases = [
    ['szafka-narozna-128', 'karuzela34_128', /Karuzela/i],
    ['szafka-narozna-128-lemans', 'lemans_128', /LeMans/i],
    ['szafka-narozna-128-magic', 'magicCorner_128', /Magic/i]
  ];
  for (const [kind, hwKey, re] of cases) {
    resetStore(store); i18n.setLang('pl');
    templates.applyTemplate(kind, {});
    const b = bom.computeBOM();
    const mechRows = b.rows.filter((r) => r.mechanism);
    assert.equal(mechRows.length, 1, kind + ': 1 wiersz mechanizmu w BOM (było 0)');
    assert.match(mechRows[0].name, re, kind + ': nazwa mechanizmu');
    assert.ok(mechRows[0].w > 0 && mechRows[0].h > 0 && mechRows[0].depth > 0, kind + ': wymiary mechanizmu');
    assert.equal(mechRows[0].t, 0, kind + ': mechanizm nie ma grubości płyty (t=0), głębokość w depth');
    assert.ok(b.hardware[hwKey] >= 1, kind + ': okucie ' + hwKey + ' w BOM: ' + b.hardware[hwKey]);
    const totals = bom.pricingTotals(null);
    const items = totals.fitItems || [];
    const found = JSON.stringify(items).match(/karuzela34|lemans|magicCorner|Karuzela|LeMans|Magic/i);
    assert.ok(found, kind + ': mechanizm w wycenie/listy zakupów');
  }
});

test('S569 P0-3: DXF rozkroju ma otwory (CIRCLE) i wycięcia (CUTOUT) — nie tylko prostokąty', () => {
  resetStore(store); i18n.setLang('pl');
  store.state.name = 'S569';
  templates.applyTemplate('szafka', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1 });
  // blat z wycięciem pod zlew/płytę
  store.state.elements.push({
    id: store.newId(), type: 'panel', name: 'Blat kamienny z wycięciem', width: 1200, height: 600, thickness: 38,
    materialId: 'm-white18', grain: 0, noEdgeBands: true,
    cutouts: [{ type: 'hob', w: 560, d: 490, r: 10, x: 600, front: 60 }],
    transform: { x: 0, y: 900, z: 0, rx: 0, ry: 0, rz: 0 }
  });
  const panels = cut.collectPanels(null);
  const blat = panels.find((p) => /Blat/.test(p.name));
  assert.ok(blat && blat.holes.some((h) => h.type === 'cutout'), 'blat w rozkroju ma otwór cutout');
  const doorP = panels.find((p) => /Drzwi/.test(p.name));
  assert.ok(doorP && doorP.holes.some((h) => h.type === 'hinge-cup'), 'drzwi mają miski zawiasów w rozkroju');
  const sideP = panels.find((p) => /Bok lewy/.test(p.name));
  assert.ok(sideP && sideP.holes.some((h) => h.type === 'system32'), 'bok ma otwory system32');
  const plan = cut.computeCutPlan(2800, 2070, 5, null, 10);
  const dxf = cut.cutDXF(plan, 2800, 2070);
  assert.ok(dxf.includes('0\nCIRCLE\n8\nDRILL_35'), 'DXF: miski zawiasów Ø35 (CIRCLE DRILL_35)');
  assert.ok(dxf.includes('0\nCIRCLE\n8\nDRILL_5'), 'DXF: otwory Ø5 (system32/konfirmaty)');
  assert.ok(dxf.includes('0\nLWPOLYLINE\n8\nCUTOUT\n90\n8'), 'DXF: wycięcie blatu CUTOUT (zaokrąglony prostokąt)');
  const circ = (dxf.match(/0\nCIRCLE\n8\nDRILL_/g) || []).length;
  const totalHoles = panels.reduce((s, p) => s + (p.holes || []).filter((h) => h.type !== 'cutout' && h.type !== 'groove').length, 0);
  assert.equal(circ, totalHoles, 'DXF: liczba CIRCLE = liczba otworów formatek (' + circ + ' / ' + totalHoles + ')');
  // blat bez wycięcia nadal ma tylko prostokąty (kompatybilność)
  const dxfPlain = cut.cutDXF([{ mat: 'Biała', matId: 'm-white18', t: 18, boards: [{ placed: [{ nr: 'P1', name: 'X', w: 500, h: 300, x: 0, y: 0, rotatable: true, grain: 0, rotated: false }], cuts: [] }], count: 1 }], 2800, 2070);
  assert.ok(!dxfPlain.includes('CIRCLE'), 'płyta bez otworów: bez CIRCLE');
});

test('S569 P1: kratka wentylacyjna lodówki jest w BOM (wiersz AGD)', () => {
  const els = baseRun([{ id: 'f1', type: 'fridge', width: 600, height: 2100, depth: 560 }]);
  const vent = els.find((e) => e.appliance === 'fridge-vent');
  assert.ok(vent, 'kratka w 3D');
  const b = bom.computeBOM();
  const row = b.rows.find((r) => r.elId === vent.id);
  assert.ok(row, 'kratka w wierszach BOM (było brak)');
  assert.match(row.name, /Kratka wentylacyjna/i);
  assert.equal(row.w, 594); assert.equal(row.h, 94);
  assert.equal(row.depth, 18, 'głębokość kratki w depth');
});

test('S569 P2: podgląd szybkiej szafki pokazuje 8 elementów w BOM (6 płyt + 2 drzwi)', () => {
  resetStore(store); i18n.setLang('pl');
  const pv = quickCabinetPreview({ width: 600, height: 720, depth: 500, shelves: 1, doors: 2, plinth: 0, back: 'hdf' });
  const built = buildQuickCabinet({ width: 600, height: 720, depth: 500, shelves: 1, doors: 2, plinth: 0, back: 'hdf', thickness: 18 });
  const total = built.panels.length + built.doors.length;
  assert.equal(total, 8, '6 płyt + 2 drzwi = 8');
  assert.ok(pv.main.includes('płyt: 6'), 'podgląd: płyt 6: ' + pv.main);
  assert.ok(pv.main.includes('drzwi: 2'), 'podgląd: drzwi 2: ' + pv.main);
  assert.ok(pv.main.includes('elementów w BOM: ' + total), 'podgląd: jawny total: ' + pv.main);
  i18n.setLang('en');
  const pvEn = quickCabinetPreview({ width: 600, height: 720, depth: 500, shelves: 1, doors: 2, plinth: 0, back: 'hdf' });
  assert.ok(pvEn.main.includes('items in BOM: 8'), 'EN total: ' + pvEn.main);
  i18n.setLang('pl');
});

test('S569 P2: pozycje AGD mają t=0 (grubość płyty) i depth (głębokość), bez mylenia w API/eksportach', () => {
  const els = baseRun([{ id: 'f1', type: 'fridge', width: 600, height: 2100, depth: 560 }, { id: 's1', type: 'sink', width: 800, height: 720, depth: 560 }]);
  const b = bom.computeBOM();
  const fridgeRow = b.rows.find((r) => /Lodówka do zabudowy/i.test(r.name || ''));
  assert.ok(fridgeRow, 'wiersz lodówki');
  assert.equal(fridgeRow.t, 0, 'AGD: t nie udaje grubości płyty');
  assert.equal(fridgeRow.depth, 560, 'AGD: głębokość w depth');
  assert.ok(/ \(z wycięciem pod zlew\)/.test(b.rows.find((r) => /Blat/.test(r.name || '')).name || ''), 'blat z wycięciem zlewu');
  const html = bom.bomHTML(false, null);
  assert.ok(html.includes('560 × 560') || html.includes('560 × 1770 × 560') || /1770[\s\S]{0,80}560/.test(html), 'HTML pokazuje głębokość 560 jako trzeci wymiar');
  const text = bom.bomText(false, null);
  assert.match(text, /Lodówka do zabudowy[^\n]*1770 x 560/, 'tekst BOM: głębokość 560');
  assert.match(text, /Lodówka do zabudowy[^\n]*560 x 1770 x 560/, 'tekst BOM: W×H×gł.');
});
