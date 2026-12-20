import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as production from '../../public/js/production.js';
import * as i18n from '../../public/js/i18n.js';
import { resetStore } from './helpers.mjs';

function buildCabinet() {
  resetStore(store);
  templates.applyTemplate('szafka-kuchenna', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1 });
  return bom.computeBOM();
}

test('production: lista oklein — metry bieżące per kolor/grubość', () => {
  const b = buildCabinet();
  const list = production.edgeBandListFromRows(b.rows);
  assert.ok(list.length > 0, 'brak oklein');
  let totalM = 0;
  for (const r of list) {
    assert.ok(r.color, 'brak koloru');
    assert.ok(r.thickness > 0, 'brak grubości');
    assert.ok(r.meters > 0, 'metry > 0');
    assert.ok(r.count > 0, 'count > 0');
    totalM += r.meters;
  }
  // płyta 600×720 z okleiną (góra+dół) daje co najmniej 2×0.6 m
  assert.ok(totalM > 1, 'totalM=' + totalM);
  // sortowanie malejąco po metrach
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].meters >= list[i].meters);
});

test('production: katalog okuć — zawiasy 35 mm z pozycjami', () => {
  const b = buildCabinet();
  const byType = production.hardwareCatalogByTypeFromRows(b.rows);
  const hinge = byType.find((g) => g.type === 'hinge-cup');
  assert.ok(hinge, 'brak zawiasów 35 mm');
  assert.equal(hinge.items[0].dia, 35);
  assert.ok(hinge.items.every((i) => Number.isFinite(i.x) && Number.isFinite(i.y)));
});

test('production: rysunek złożeniowy — numeracja pozycji powiązana z BOM', () => {
  const b = buildCabinet();
  const parts = production.assemblyExplodedFromRows(b.rows, { offset: 60 });
  assert.ok(parts.length >= 4, 'parts=' + parts.length);
  const nrs = new Set(parts.map((p) => p.nr));
  // numery pozycji = numery BOM (P1, P2, ...)
  const bomNrs = new Set(b.rows.map((r) => r.nr));
  for (const n of nrs) assert.ok(bomNrs.has(n), 'pozycja ' + n + ' nie ma w BOM');
  // każda część ma offset rozstrzelenia
  for (const p of parts) {
    assert.ok(p.ex !== p.x || p.ey !== p.y || p.ez !== p.z, 'brak rozstrzelenia: ' + p.nr);
  }
  const svg = production.assemblyExplodedSVGFromRows(b.rows, { offset: 60 });
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('</svg>'));
});

test('production: scope wrappery korzystają z computeBOM', () => {
  const b = buildCabinet();
  const viaRows = production.edgeBandListFromRows(b.rows);
  const viaScope = production.edgeBandList();
  assert.equal(viaRows.length, viaScope.length);
});

function buildCabinetWithDrawer() {
  resetStore(store);
  templates.applyTemplate('szafka-kuchenna', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1 });
  const dr = store.newDrawer({ name: 'Szuflada testowa', dimsV: 2, width: 500, height: 150, depth: 450, runner: 'lm-rolkowa', runnerLength: 500 });
  store.state.elements.push(dr);
  return bom.computeBOM();
}

test('production: etykiety płyt — dane, kod pozycji i kod kreskowy', () => {
  i18n.setLang('pl');
  const b = buildCabinetWithDrawer();
  const rows = b.rows;
  const labels = production.panelLabelsFromRows(rows, {
    project: 'Kuchnia Test',
    date: '2026-01-02',
    sheetMap: { P1: { sheet: 1, x: 12, y: 34, rotated: true }, P2: { custom: true } }
  });
  const boardRows = rows.filter((r) => r.part !== 'agd' && r.elType !== 'appliance' && r.w > 0 && r.h > 0);
  assert.equal(labels.length, boardRows.length);
  assert.ok(labels.length >= 4, 'labels=' + labels.length);
  const byNr = new Map(labels.map((l) => [l.nr, l]));
  const p1 = byNr.get('P1');
  assert.ok(p1, 'brak etykiety P1');
  assert.ok(/^KUCHNIA-TEST-P1-\d+x\d+x\d+$/.test(p1.code), 'code=' + p1.code);
  assert.equal(p1.code, 'KUCHNIA-TEST-P1-' + Math.round(rows[0].w) + 'x' + Math.round(rows[0].h) + 'x' + Math.round(rows[0].t));
  assert.ok(p1.dimsText.includes('×') && p1.dimsText.endsWith('mm'));
  assert.ok(p1.name.length > 0);
  assert.ok(p1.material.length > 0);
  assert.ok(p1.edges.length > 0);
  assert.ok(p1.sheet && p1.sheet.rotated === true);
  assert.ok(p1.sheetText.includes('Arkusz 1') && p1.sheetText.includes('obrócone'));
  assert.ok(byNr.get('P2').sheetText.includes('na wymiar'));
  for (const l of labels) {
    assert.ok(l.code.length > 0 && /^[\x20-\x7E]+$/.test(l.code), 'kod ASCII: ' + l.code);
    assert.ok(l.barcodeSVG.startsWith('<svg') && l.barcodeSVG.includes('</svg>'));
    assert.ok(l.barcodeSVG.includes('<rect'));
    assert.ok(l.barcodeSVG.includes('data-code="' + l.code + '"'));
  }
  assert.equal(new Set(labels.map((x) => x.nr)).size, labels.length);
  // część szuflady (bez edgeBanding) też ma etykietę z wymiarami i krawędziami
  const drawerLabel = labels.find((l) => /Szuflada testowa/.test(l.name));
  assert.ok(drawerLabel, 'brak etykiety części szuflady');
  assert.ok(drawerLabel.edges.length > 0);
  // AGD nie trafia na etykiety płyt
  resetStore(store);
  templates.applyTemplate('szafka-kuchenna', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1 });
  store.state.elements.push({ id: 'agd1', type: 'appliance', appliance: 'oven', name: 'Piekarnik', width: 600, height: 600, depth: 560, kitchenRun: true, transform: { x: 0, y: 0, z: 0 } });
  const labels2 = production.panelLabelsFromRows(bom.computeBOM().rows, {});
  assert.ok(labels2.every((l) => !/Piekarnik/.test(l.name)), 'AGD nie powinno być na etykietach płyt');
});

test('production: kod kreskowy Code 128 — wzorce, suma kontrolna i SVG', () => {
  const text = 'P1-600x720x18';
  const enc = production.code128Runs(text);
  assert.equal(enc.ok, true);
  assert.equal(enc.value, text);
  assert.equal(enc.symbols[0], 104);
  assert.equal(enc.symbols[enc.symbols.length - 1], 106);
  const data = Array.from(text).map((ch) => ch.charCodeAt(0) - 32);
  assert.deepEqual(enc.symbols.slice(1, 1 + data.length), data);
  assert.equal(enc.checksum, (104 + data.reduce((s, v, i) => s + v * (i + 1), 0)) % 103);
  assert.equal(enc.symbols[enc.symbols.length - 2], enc.checksum);
  assert.equal(enc.modules, 11 * (data.length + 2) + 13);
  assert.equal(enc.runs.reduce((s, r) => s + r.width, 0), enc.modules);
  assert.equal(enc.runs[0].bar, true);
  // polskie znaki są składane do ASCII (kody czytelne dla skanera)
  const pl = production.code128Runs('Żółć P1');
  assert.equal(pl.ok, true);
  assert.equal(pl.value, 'Zolc P1');
  assert.equal(production.code128Runs('').ok, false);
  const svg = production.code128SVG(text, { module: 1, height: 30 });
  assert.ok(svg.startsWith('<svg') && svg.includes('</svg>'));
  assert.ok(svg.includes('data-code="' + text + '"'));
  assert.ok(svg.includes('>' + text + '</text>'));
  assert.ok((svg.match(/<rect/g) || []).length > 10, 'brak pasków');
  assert.equal(production.code128SVG(''), '');
});

test('production: raport produkcyjny — podsumowanie, tabele, rysunek, CSV i etykiety do druku', () => {
  i18n.setLang('pl');
  const b = buildCabinetWithDrawer();
  const rows = b.rows;
  const rep = production.productionReportFromRows(rows, { project: 'Projekt Test', date: '2026-01-02' });
  assert.equal(rep.project, 'Projekt Test');
  assert.equal(rep.date, '2026-01-02');
  assert.ok(rep.parts.length >= 4);
  assert.equal(rep.parts.length, rep.labels.length);
  assert.ok(rep.totals.area > 0);
  assert.ok(rep.totals.edgeMeters > 0);
  assert.ok(rep.totals.hardware > 0);
  assert.ok(rep.totals.runners >= 1);
  assert.deepEqual(rep.edgeBands, production.edgeBandListFromRows(rows));
  assert.ok(rep.assemblySVG.startsWith('<svg'));
  const viaScope = production.productionReport();
  assert.equal(viaScope.totals.parts, rep.parts.length);
  const html = production.productionReportHTMLFromRows(rows, { project: 'Projekt Test', date: '2026-01-02' });
  assert.ok(html.includes('Projekt Test'));
  assert.ok(html.includes('data-section="parts"'));
  assert.ok(html.includes('data-section="edges"'));
  assert.ok(html.includes('data-section="assembly"'));
  assert.ok(html.includes(i18n.t('prod.edgeTitle')));
  assert.ok(html.includes(i18n.t('prod.assemblyTitle')));
  assert.ok(html.includes('P1') && html.includes('P2'));
  assert.ok(html.includes('<svg'));
  const csv = production.productionReportCSVFromRows(rows, { project: 'Projekt Test', date: '2026-01-02' });
  const lines = csv.split('\n');
  assert.ok(lines[0].split(';').length >= 9);
  assert.ok(lines.some((l) => l.startsWith('P1;')));
  assert.ok(csv.includes('PROJEKT-TEST-P1-'));
  assert.ok(csv.includes(i18n.t('prod.edgeColor')));
  // raport po EN
  i18n.setLang('en');
  const en = production.productionReportHTMLFromRows(rows, { project: 'Test' });
  assert.ok(en.includes('Parts (boards)'));
  assert.ok(en.includes(i18n.t('prod.partsTitle')));
  // arkusz etykiet do druku (PL, z pozycją na arkuszu)
  i18n.setLang('pl');
  const doc = production.panelLabelsHTMLFromRows(rows, { project: 'Projekt Test', date: '2026-01-02', sheetMap: { P1: { sheet: 1, x: 10, y: 20, rotated: false } } });
  assert.ok(doc.startsWith('<!doctype html>'));
  assert.ok(doc.includes('@page'));
  assert.ok(doc.includes('window.print()'));
  assert.ok(doc.includes('class="lbl-grid"'));
  assert.ok(doc.includes('data-code="PROJEKT-TEST-P1-'));
  assert.ok(doc.includes('<svg'));
  assert.ok(doc.includes('Arkusz 1 · poz. 10, 20 mm'));
  assert.ok(doc.includes(i18n.t('prod.labelsTitle')));
  // dokument etykiet po EN
  i18n.setLang('en');
  const docEn = production.panelLabelsHTMLFromRows(rows, { project: 'Projekt Test', date: '2026-01-02' });
  assert.ok(docEn.includes('lang="en"') && docEn.includes('Board labels'));
  assert.ok(docEn.includes('Sheet: —'));
  i18n.setLang('pl');
  // pusty projekt
  resetStore(store);
  assert.ok(production.productionReportHTMLFromRows([], {}).includes(i18n.t('prod.reportEmpty')));
  assert.ok(production.panelLabelsHTMLFromRows([], {}).includes(i18n.t('prod.labelsEmpty')));
});
