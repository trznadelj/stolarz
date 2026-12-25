// S220: wydruki bez ciemnych tla i rzuty dopasowane do kartki.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as render from '../../public/js/plan-render.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function setupPlan() {
  resetStore(store);
  store.setState(store.emptyState('S220'));
  store.setRoom({ width: 3600, height: 2600, depth: 5200 });
  store.addOpening('window', 'back', 0.3, 1800);
  store.addOpening('door', 'front', 0.75, 900);
  store.addPlanWall({ x1: 0, z1: -2600, x2: 0, z2: 0, t: 120 });
  store.setPlanLabels([{ x: 0, z: 1000, name: 'SALON' }]);
  const dark = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#101010"/></svg>');
  store.setPlanBg({ image: dark, w: 3600, h: 5200, cx: 0, cz: 0, scale: 1, rot: 0, opacity: 0.8, visible: true });
}

function luminance(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16), g = parseInt(full.slice(2, 4), 16), b = parseInt(full.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114;
}

test('S220: rzut do druku — biale tlo, jasne sciany, bez tla uzytkownika', () => {
  setupPlan();
  const svg = render.buildPlanSVG({ print: true, width: 1800 });
  assert.ok(svg.startsWith('<svg'), 'SVG');
  assert.ok(svg.includes('fill="#ffffff"'), 'papier bialy');
  assert.ok(svg.includes('fill="#e5e7eb"'), 'sciany jasnoszare');
  assert.ok(!svg.includes('#465161'), 'brak ciemnych scian (#465161)');
  assert.ok(!svg.includes('#fbfaf6'), 'brak kremowego papieru');
  assert.ok(!svg.includes('<image'), 'bez tla uzytkownika w druku');
  assert.ok(!svg.includes('#101010'), 'bez ciemnego tla importu');

  // ekran bez zmian: kremowy papier, ciemne sciany, tlo uzytkownika nadal jest
  const screen = render.buildPlanSVG({ width: 1800 });
  assert.ok(screen.includes('fill="#fbfaf6"'));
  assert.ok(screen.includes('#465161'));
  assert.ok(screen.includes('<image'), 'tlo uzytkownika zostaje na ekranie');
});

test('S220: rzut do druku ma viewBox i skaluje sie do kartki (plan-ui)', () => {
  setupPlan();
  const svg = render.buildPlanSVG({ print: true });
  assert.match(svg, /viewBox="[\d.\-]+ [\d.\-]+ [\d.]+ [\d.]+"/);
  assert.match(svg, /preserveAspectRatio="xMidYMid meet"/);
  const ui = read('public/js/plan-ui.js');
  assert.match(ui, /exportSVGString\(\{\s*print:\s*true\s*\}\)/, 'druk uzywa trybu print');
  assert.match(ui, /@page\{size:A4 landscape;margin:10mm\}/, 'A4 landscape');
  assert.match(ui, /svg\{[^}]*width:auto[^}]*height:auto[^}]*max-width:100%[^}]*max-height:160mm|svg\{[^}]*max-height:\d+mm/, 'svg dopasowane do strony');
  assert.match(ui, /break-inside:avoid/, 'bez lamania rysunku');
});

test('S220: paleta print nie zmienia widoku ekranowego (PLAN bez zmian)', () => {
  assert.equal(render.PLAN.paper, '#fbfaf6');
  assert.equal(render.PLAN.wall, '#465161');
  assert.equal(render.PLAN_PRINT.paper, '#ffffff');
  assert.equal(render.PLAN_PRINT.floor, '#ffffff');
  assert.ok(luminance(render.PLAN_PRINT.wall) > 200, 'sciany w druku jasne');
  assert.ok(luminance(render.PLAN_PRINT.wallLine) < 60, 'obrys ciemny');
  assert.ok(luminance(render.PLAN_PRINT.paper) > 250);
});

test('S220: style.css — wydruki nakladek maja biale tla i ukryte kontrolki', () => {
  const css = read('public/style.css');
  const printBlocks = css.match(/@media print\s*\{[\s\S]*?\n\}/g) || [];
  const all = printBlocks.join('\n');
  assert.ok(all.includes('--panel:#fff'), 'zmienne ciemne nadpisane na biale w druku');
  assert.ok(all.includes('#overlay-bom .dialog-body') || all.includes('.dialog-body'), 'dialogi biale');
  assert.ok(all.includes('#overlay-elevations .elev-canvas svg') && /max-height:\s*1\d\dmm/.test(all), 'elewacje dopasowane do A4 landscape');
  assert.ok(all.includes('rect:first-child') && all.includes('fill: #fff'), 'tlo arkusza elewacji biale w druku');
  assert.ok(/\.bom-actions[^{]*\{[^}]*display:\s*none\s*!important/.test(all), 'kontrolki listy czesci ukryte');
  assert.ok(all.includes('.bom-nr') && all.includes('background: #fff !important'), 'numerki pozycji jasne');
});

test('S220: assembly.html — brak ciemnych teł w @media print i druk przez tryb B&W', () => {
  const html = read('public/assembly.html');
  const m = html.match(/@media print \{[\s\S]*?\n  \}/);
  assert.ok(m, '@media print w assembly.html');
  const block = m[0];
  assert.ok(!/#1b1c21/.test(block), 'brak ciemnego tla #1b1c21 w druku');
  assert.match(block, /\.step-diagram\s*\{[^}]*background:\s*#fff/);
  assert.match(block, /\.drill-map\s*\{[^}]*background:\s*#fff/);
  const js = read('public/js/assembly-standalone.js');
  assert.match(js, /\?print=1/, 'przycisk Drukuj przechodzi w dokument B&W');
});

test('S220: instrukcja/paczka — rysunki plyt mono i jasny rysunek zlozeniowy', () => {
  const pp = read('public/js/production-package.js');
  assert.match(pp, /drillMapSVG\(panel,[^\n]*mono:\s*true/);
  assert.match(pp, /assemblyExplodedSVGFromRows\(list,\s*\{\s*offset:\s*60,\s*print:\s*true\s*\}\)/);
  const prod = read('public/js/production.js');
  assert.ok(prod.includes('printPal'));
  assert.ok(prod.includes('#e2e5e9'), 'jasne wypelnienie w druku');
});

test('S220: dokumenty do druku (karta, etykiety, pomiar, instrukcja) — biale tlo', () => {
  const docs = {
    market: read('public/js/market-card.js'),
    labels: read('public/js/production.js'),
    measure: read('public/js/measurement.js'),
    instruction: read('public/js/production-package.js'),
  };
  for (const [k, src] of Object.entries(docs)) {
    assert.ok(/background:\s*#fff|background:#fff/.test(src), k + ': biale tlo');
    assert.ok(!/background:\s*#1b1c21|background:#1b1c21|background:\s*#101010/.test(src), k + ': brak ciemnego tla');
    assert.ok(src.includes('@page'), k + ': regula @page');
  }
});

import * as furniturePrint from '../../public/js/furniture-print.js';
import * as i18n from '../../public/js/i18n.js';

function setupOneFurniture() {
  resetStore(store);
  store.setState(store.emptyState('S220b'));
  i18n.setLang('pl');
  const gid = store.newId('g');
  const a = store.newPanel({ name: 'Bok', width: 600, height: 720, thickness: 18, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
  const b = store.newPanel({ name: 'Polka', width: 600, height: 18, thickness: 500, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
  a.groupId = gid; b.groupId = gid;
  store.state.elements = [a, b];
  store.state.groups = [{ id: gid, name: 'Szafka 600', memberIds: [a.id, b.id] }];
  return { gid, a, b };
}

test('S220b: jeden mebel — druk rysunku mebla zamiast planu pomieszczenia', () => {
  setupOneFurniture();
  const one = furniturePrint.singleFurnitureProject(store.state.elements, store.state.groups);
  assert.ok(one, 'wykryty pojedynczy mebel');
  assert.equal(one.name, 'Szafka 600');
  assert.equal(one.members.length, 2);

  const html = furniturePrint.buildFurniturePrintHTML(one, { lang: 'pl' });
  assert.ok(html.includes('<h1>Szafka 600</h1>'), 'tytul = nazwa mebla');
  assert.ok(html.includes('fd-drawing-svg'), 'rysunek 2D mebla');
  assert.ok(html.includes('600 mm'), 'wymiar szerokosci');
  assert.ok(html.includes('720 mm'), 'wymiar wysokosci');
  assert.ok(html.includes('background:#fff'), 'biale tlo');
  assert.ok(html.includes('@page{size:A4 landscape;margin:10mm}'), 'A4 landscape');
  assert.ok(/max-height:160mm/.test(html) && /max-width:100%/.test(html), 'skala do kartki');
  assert.ok(!/#1b1c21|#101010|#17181c/.test(html), 'brak ciemnych tel');
  assert.ok(!/plan-walls|plan-dims|RZUT 2D/.test(html), 'bez planu i wymiarow pomieszczenia');
});

test('S220b: wiele mebli lub urzadzony pokoj — zostaje plan pomieszczenia', () => {
  setupOneFurniture();
  // drugi mebel = druga grupa
  const g2 = store.newId('g');
  const c = store.newPanel({ name: 'Regal bok', width: 400, height: 1800, thickness: 18, transform: { x: 2000, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
  c.groupId = g2;
  store.state.elements.push(c);
  store.state.groups.push({ id: g2, name: 'Regal', memberIds: [c.id] });
  assert.equal(furniturePrint.singleFurnitureProject(store.state.elements, store.state.groups), null, 'dwie grupy -> plan');

  // jeden mebel + luzne drzwi pokoju = urzadzony pokoj -> plan
  setupOneFurniture();
  store.state.elements.push({ id: 'roomdoor', type: 'door', name: 'Drzwi', width: 900, height: 2050, thickness: 40, transform: { x: 0, y: 1025, z: 2400, rx: 0, ry: 0, rz: 0 } });
  assert.equal(furniturePrint.singleFurnitureProject(store.state.elements, store.state.groups), null, 'luzne drzwi -> plan');

  // plan-ui wybiera rysunek mebla tylko gdy singleFurnitureProject zwroci mebel; inaczej S220 plan
  const ui = read('public/js/plan-ui.js');
  assert.match(ui, /singleFurnitureProject\(/, 'plan-ui sprawdza jeden mebel');
  assert.match(ui, /buildFurniturePrintHTML\(/, 'plan-ui buduje dokument mebla');
  assert.ok(ui.includes('exportSVGString({ print: true })'), 'fallback: plan pomieszczenia S220');
});
