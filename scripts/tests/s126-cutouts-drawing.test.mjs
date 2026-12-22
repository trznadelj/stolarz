import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as drilling from '../../public/js/drilling.js';
import { normalizeCutout, panelCutouts, setPanelCutouts, minCutoutMargin } from '../../public/js/panel-cutouts.js';
import { furnitureDrawingSVG } from '../../public/js/detail-drawing.js';
import { panelWorkingDrawingSVG } from '../../public/js/working-drawing.js';
import { t, setLang } from '../../public/js/i18n.js';
import { targetBox } from '../../public/js/furniture-detail-model.js';
import { resetStore } from './helpers.mjs';

test('S126: wycięcia płyty — normalizacja, puste wiersze i zapis na panelu', () => {
  assert.equal(normalizeCutout({ w: 0, d: 0 }, 1000, 600), null);
  assert.equal(normalizeCutout({ w: 100, d: 10 }, 1000, 600), null);
  const c = normalizeCutout({ type: 'custom', x: 500, front: 80, w: 300, d: 200, r: 12 }, 1000, 600);
  assert.equal(c.type, 'custom');
  assert.equal(c.w, 300); assert.equal(c.d, 200); assert.equal(c.r, 12);
  assert.equal(normalizeCutout({ x: 10, front: 10, w: 5000, d: 5000 }, 1000, 600).w, 1000);
  const p = store.newPanel({ name: 'Płyta', width: 1000, height: 600, thickness: 18 });
  assert.deepEqual(panelCutouts(p), []);
  setPanelCutouts(p, [{ type: 'custom', x: 500, front: 100, w: 300, d: 200, r: 10 }]);
  assert.equal(p.cutouts.length, 1);
  assert.equal(p.cutout.w, 300);
  assert.equal(panelCutouts(p).length, 1);
  assert.equal(minCutoutMargin(p.cutouts[0], 1000, 600), 100);
  setPanelCutouts(p, []);
  assert.equal(p.cutouts, undefined);
  assert.equal(p.cutout, undefined);
});

test('S126: blat (szablon) — wiele ręcznych wycięć w 3D/BOM/rozkroju/CNC/rysunku', () => {
  resetStore(store);
  templates.applyTemplate('blat', { width: 2400, depth: 620, thickness: 38, height: 840, cutType: 'none' });
  const gid = store.state.groups[0].id;
  templates.updateAssemblyParams(gid, {
    cutType: 'none', cutW: null, cutD: null, cutR: null, cutX: null, cutFront: null,
    cutouts: [
      { type: 'custom', x: 600, front: 80, w: 500, d: 300, r: 12 },
      { type: 'custom', x: 1700, front: 100, w: 400, d: 250, r: 0 }
    ]
  });
  const top = store.state.elements.find((e) => e.isCountertop);
  assert.ok(top, 'brak blatu');
  assert.equal(top.cutouts.length, 2);
  assert.equal(top.cutout.w, 500);

  const b = bom.computeBOM();
  const row = b.rows.find((r) => r.elId === top.id);
  assert.ok(row, 'brak wiersza BOM blatu');
  assert.ok(/wycięciem|cutout/i.test(row.name), 'BOM bez opisu wycięcia: ' + row.name);

  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  const holes = ((dm[top.id] && dm[top.id].whole) || []).filter((h) => h.type === 'cutout');
  assert.equal(holes.length, 2);
  assert.equal(Math.round(holes[0].w), 500);
  assert.equal(Math.round(holes[1].w), 400);

  const panels = cut.collectPanels();
  const cp = panels.find((p) => p.name.startsWith(top.name));
  assert.ok(cp, 'brak blatu na liście rozkroju');
  assert.ok(/wycięciem|cutout/i.test(cp.name), 'rozkrój bez opisu wycięcia: ' + cp.name);

  const wsvg = panelWorkingDrawingSVG({ nr: cp.nr, name: top.name, w: cp.w, h: cp.h, t: cp.t, grain: 0, holes }, { format: 'A3' });
  assert.ok(wsvg.includes('stroke-dasharray="2.4 1.6"'), 'rysunek płyty bez obrysu wycięcia');
  assert.ok(wsvg.includes('500×300'), 'rysunek płyty bez wymiaru wycięcia');
});

test('S126: wycięcia usuwalne — pusta lista znosi otwory w blacie', () => {
  resetStore(store);
  templates.applyTemplate('blat', { width: 2000, depth: 600, thickness: 38, height: 840, cutType: 'none' });
  const gid = store.state.groups[0].id;
  templates.updateAssemblyParams(gid, { cutouts: [{ type: 'custom', x: 1000, front: 80, w: 300, d: 200, r: 5 }] });
  let top = store.state.elements.find((e) => e.isCountertop);
  assert.equal(top.cutouts.length, 1);
  templates.updateAssemblyParams(gid, { cutouts: [], cutType: 'none' });
  top = store.state.elements.find((e) => e.isCountertop);
  assert.equal(top.cutout, undefined);
  assert.equal(top.cutouts, undefined);
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  assert.equal(((dm[top.id] && dm[top.id].whole) || []).filter((h) => h.type === 'cutout').length, 0);
});

test('S126: rysunek techniczny 2D — widoki ortho, wymiary i wycięcie w blacie', () => {
  resetStore(store);
  setLang('pl');
  templates.applyTemplate('blat', {
    width: 2400, depth: 620, thickness: 38, height: 840, cutType: 'none',
    cutouts: [{ type: 'custom', x: 1200, front: 80, w: 600, d: 300, r: 10 }]
  });
  const gid = store.state.groups[0].id;
  const members = store.state.elements.filter((e) => e.groupId === gid);
  const svg = furnitureDrawingSVG(members);
  assert.ok(svg.startsWith('<svg '), 'brak SVG');
  assert.ok(svg.includes('viewBox="0 0 '), 'brak viewBox');
  assert.ok(svg.includes('Przód') && svg.includes('Bok') && svg.includes('Góra'), 'brak opisów widoków');
  assert.ok(svg.includes('2400 mm'), 'brak szerokości');
  assert.ok(svg.includes('620 mm'), 'brak głębokości');
  assert.ok(svg.includes('Grubość blatu: 38 mm'), 'brak grubości blatu');
  assert.ok(svg.includes('<polygon'), 'brak wycięcia w widoku z góry');
  assert.ok(svg.includes('Wycięcie 600×300'), 'brak opisu wycięcia');
  assert.ok((svg.match(/<rect /g) || []).length >= 2, 'brak obrysów widoków');
  setLang('en');
  const svgEn = furnitureDrawingSVG(members);
  assert.ok(svgEn.includes('Front') && svgEn.includes('Side') && svgEn.includes('Top'));
  assert.ok(svgEn.includes('Countertop thickness: 38 mm'));
  setLang('pl');
});

test('S126: rysunek techniczny 2D — szafka ma wymiary gabarytowe', () => {
  resetStore(store);
  setLang('pl');
  templates.applyTemplate('szafka', { width: 800, height: 720, depth: 560, shelfCount: 2, doors: 2, drawers: 0 });
  const gid = store.state.groups[0].id;
  const members = store.state.elements.filter((e) => e.groupId === gid);
  const svg = furnitureDrawingSVG(members);
  const tb = targetBox(members);
  assert.ok(svg.includes(Math.round(tb.size.x) + ' mm'), 'brak szerokości szafki');
  assert.ok(svg.includes(Math.round(tb.size.y) + ' mm'), 'brak wysokości szafki');
  assert.ok(svg.includes(Math.round(tb.size.z) + ' mm'), 'brak głębokości szafki');
  assert.ok(!svg.includes('Grubość blatu'), 'szafka nie ma blatu - bez opisu grubości blatu');
  assert.ok((svg.match(/<rect /g) || []).length >= 6, 'za mało elementów w widokach');
});

test('S126: klucze i18n dla wycięć i rysunku 2D', () => {
  setLang('pl');
  assert.equal(t('a.cutouts'), 'Wycięcia');
  assert.ok(t('fd.drawing').length > 0);
  setLang('en');
  assert.equal(t('a.cutouts'), 'Cutouts');
  assert.equal(t('fd.drawing'), '2D technical drawing');
  setLang('pl');
});
