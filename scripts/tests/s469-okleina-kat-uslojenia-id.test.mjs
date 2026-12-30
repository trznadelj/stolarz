// S469: (a) okleina — kolor i szerokość taśmy w BOM/liscie zakupow/raporcie produkcyjnym/etykietach;
// (b) rozkroj — kolumna kąta usłojenia (0/90 z placedGrainAngle) w cutCSV; (c) BOM Nr/Kod spójne z etykietą i DXF.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as shopping from '../../public/js/shopping.js';
import * as production from '../../public/js/production.js';
import * as cut from '../../public/js/cut.js';
import * as drilling from '../../public/js/drilling.js';
import * as pp from '../../public/js/production-package.js';
import * as i18n from '../../public/js/i18n.js';
import { resolveEdgeWidth, resolveEdgeColor, DEFAULT_EDGE_TAPE_EXTRA } from '../../public/js/edge-banding.js';
import { panelCode, panelNrPadded } from '../../public/js/panel-ids.js';

function fresh() { resetStore(store); i18n.setLang('pl'); store.setRoom({ width: 4000, height: 2500, depth: 3500 }); }
function buildSzafka() {
  fresh();
  const g = templates.applyTemplate('szafka', { width: 800, height: 720, depth: 560, shelfCount: 2, doors: 2, noHook: true });
  const side = store.state.elements.find((e) => e.groupId === g.gid && e.type === 'panel' && /Bok lewy/.test(e.name));
  side.edgeBanding.color = 'Dąb Sonoma';
  side.edgeBanding.width = 22;
  return { gid: g.gid, side };
}

test('S469 (a): okleina — kolor i szerokość taśmy w BOM, zakupach, raporcie, etykietach i panelu', () => {
  const { side } = buildSzafka();
  const b = bom.computeBOM();
  const row = b.rows.find((r) => r.elId === side.id);
  assert.ok(row, 'wiersz BOM płyty');
  assert.equal(row.edgeColor, 'Dąb Sonoma', 'BOM: kolor taśmy (nadpisany na elemencie)');
  assert.equal(row.edgeWidth, 22, 'BOM: szerokość taśmy 22 mm');
  const other = b.rows.find((r) => r.elType === 'panel' && r.elId !== side.id);
  assert.equal(other.edgeColor, other.mat, 'BOM: domyślny kolor taśmy = materiał płyty (' + other.edgeColor + ')');
  assert.equal(other.edgeWidth, 22, 'BOM: domyślna szerokość taśmy = grubość 18 + 4 = 22 mm');
  // helpers: domyślna szerokość wg grubości, walidacja
  assert.equal(DEFAULT_EDGE_TAPE_EXTRA, 4);
  assert.equal(resolveEdgeWidth({}, 16), 20, '16 mm → taśma 20 mm');
  assert.equal(resolveEdgeWidth({}, 18), 22, '18 mm → taśma 22 mm');
  assert.equal(resolveEdgeWidth({ width: 25 }, 18), 25, 'ręczna szerokość 25 mm');
  assert.equal(resolveEdgeWidth({ width: 999 }, 18), 22, 'błędna szerokość → domyślna');
  assert.equal(resolveEdgeColor({ color: '  Grafit ' }, 'Biała'), 'Grafit', 'kolor trimowany');
  assert.equal(resolveEdgeColor({}, 'Biała'), 'Biała', 'fallback koloru = materiał');
  // BOM CSV: kolumny Kod / Okleina_kolor / Okleina_szerokosc_mm
  const csv = bom.bomCSV(false);
  assert.ok(csv.includes('Masa_kg;Kod;Okleina_kolor;Okleina_szerokosc_mm'), 'CSV: kolumny taśmy i kodu');
  const csvRow = csv.split('\n').find((l) => l.includes(side.name));
  assert.ok(/;SZAFKA-P1-\d+x\d+x\d+;Dąb Sonoma;22$/.test(csvRow), 'CSV wiersz z kolorem/szerokością/kodem: ' + csvRow);
  // BOM HTML: kod w Nr + kolor/szerokość w Okleinie
  const parts = bom.bomPartsTableHTML(false);
  assert.ok(parts.includes('bom-code') && parts.includes('SZAFKA-P1-'), 'BOM HTML: Kod przy Nr');
  assert.ok(parts.includes('bom-tape') && parts.includes('Dąb Sonoma · 22 mm'), 'BOM HTML: kolor i szerokość taśmy');
  const txt = bom.bomText(false);
  assert.ok(txt.includes('Kod: SZAFKA-P1-'), 'BOM tekst: Kod');
  assert.ok(txt.includes('(Dąb Sonoma 22 mm)'), 'BOM tekst: kolor i szerokość taśmy');
  // Lista zakupów: grupowanie po taśmie (kolor + szerokość), nie po grubości płyty 18 mm
  const sh = shopping.computeShopping();
  const ed = sh.groups.find((x) => x.id === 'edging');
  assert.ok(ed && ed.items.length >= 2, 'zakupy: pozycje okleiny');
  assert.ok(ed.items.some((it) => it.name.includes('Dąb Sonoma 22 mm')), 'zakupy: taśma Dąb Sonoma 22 mm');
  assert.ok(ed.items.some((it) => it.name.includes('Biała 22 mm')), 'zakupy: taśma Biała 22 mm');
  assert.equal(ed.items.some((it) => /Okleina .* — 18 mm$/.test(it.name)), false, 'zakupy: koniec z „Okleina — 18 mm”');
  // Raport produkcyjny: kolor + szerokość taśmy
  const list = production.edgeBandListFromRows(b.rows);
  const custom = list.find((e) => e.color === 'Dąb Sonoma');
  assert.ok(custom && custom.width === 22 && custom.meters > 0, 'raport: taśma Dąb Sonoma 22 mm w liście oklein');
  const repHtml = production.productionReportHTML();
  assert.ok(repHtml.includes(i18n.t('prod.edgeWidth')), 'raport HTML: kolumna szerokości taśmy');
  assert.ok(repHtml.includes('Dąb Sonoma') && repHtml.includes('22 mm'), 'raport HTML: kolor + 22 mm');
  const repCsv = production.productionReportCSVFromRows(b.rows, { project: 'Test' });
  assert.ok(repCsv.includes(i18n.t('prod.edgeWidth')), 'raport CSV: nagłówek szerokości taśmy');
  assert.ok(/Dąb Sonoma;22 mm;2 mm;/.test(repCsv), 'raport CSV: wiersz taśmy (kolor;szerokość;grubość)');
  // Etykiety: opis okleiny z kolorem i szerokością taśmy
  const lab = production.panelLabels().find((l) => l.nr === row.nr);
  assert.ok(lab, 'etykieta P1');
  assert.ok(lab.edges.includes('Dąb Sonoma 22 mm'), 'etykieta: kolor i szerokość taśmy: ' + lab.edges);
  assert.equal(lab.edgeWidth, 22, 'etykieta: edgeWidth');
  assert.equal(lab.edgeColor, 'Dąb Sonoma');
  // Zapis/odczyt projektu zachowuje kolor i szerokość taśmy
  const data = JSON.parse(JSON.stringify(store.serializeProject()));
  store.applyProjectData(data);
  const side2 = store.state.elements.find((e) => e.id === side.id);
  assert.equal(side2.edgeBanding.color, 'Dąb Sonoma', 'projekt: kolor taśmy zachowany');
  assert.equal(side2.edgeBanding.width, 22, 'projekt: szerokość taśmy zachowana');
  // Panel właściwości ma pola eb-color / eb-width + i18n
  const P = fs.readFileSync(new URL('../../public/js/props.js', import.meta.url), 'utf8');
  assert.ok(P.includes('id="eb-color"') && P.includes('id="eb-width"'), 'panel: pola kolor/szerokość taśmy');
  assert.ok(P.includes("eb.color = v") && P.includes("eb.width = w"), 'panel: zapis koloru i szerokości');
  for (const k of ['p.edge.color', 'p.edge.width', 'prod.edgeWidth']) assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'i18n ' + k);
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});

test('S469 (b): cutCSV — kolumna kąta usłojenia 0/90 z placedGrainAngle (+ Kod)', () => {
  const plan = [{ mat: 'Dąb', t: 18, boards: [{ placed: [
    { nr: 'P1', code: 'PROJ-P1-600x400x18', name: 'A', w: 600, h: 400, x: 0, y: 0, rotatable: false, grain: 0, rotated: false },
    { nr: 'P2', code: 'PROJ-P2-600x400x18', name: 'B', w: 600, h: 400, x: 600, y: 0, rotatable: false, grain: 90, rotated: false },
    { nr: 'P3', code: 'PROJ-P3-400x600x18', name: 'C', w: 400, h: 600, x: 0, y: 400, rotatable: false, grain: 0, rotated: true },
    { nr: 'P4', code: 'PROJ-P4-400x600x18', name: 'D', w: 400, h: 600, x: 400, y: 400, rotatable: false, grain: 90, rotated: true },
    { nr: 'P5', code: 'PROJ-P5-300x300x18', name: 'E', w: 300, h: 300, x: 800, y: 400, rotatable: true, grain: 0, rotated: false }
  ], cuts: [] }] }];
  const csv = cut.cutCSV(plan);
  const lines = csv.split('\n');
  assert.equal(lines[0], 'Nr;Nazwa;Material;Grubosc;Szerokosc;Wysokosc;Plyta;X;Y;Arkusz;Kat_uslojenia;Kod', 'nagłówek z kątem usłojenia i Kodem');
  const byNr = Object.fromEntries(lines.slice(1).map((l) => l.split(';')).map((c) => [c[0], c]));
  assert.equal(byNr.P1[10], '0', 'grain 0 → 0');
  assert.equal(byNr.P2[10], '90', 'grain 90 → 90');
  assert.equal(byNr.P3[10], '90', 'grain 0 obrócona → 90');
  assert.equal(byNr.P4[10], '0', 'grain 90 obrócona → 0');
  assert.equal(byNr.P5[10], '', 'płyta jednolita (rotatable) → puste');
  assert.equal(byNr.P1[11], 'PROJ-P1-600x400x18', 'Kod w cutCSV');
  // realny plan z płyty z usłojeniem: kąt w CSV i etykieta z kodem w DXF
  fresh();
  const p = store.newPanel({ name: 'Bok', width: 600, height: 400, thickness: 18, materialId: 'm-sonoma18', grain: 90 });
  p.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  store.state.elements = [p];
  const realPlan = cut.computeCutPlan(2800, 2070, 5);
  const rcsv = cut.cutCSV(realPlan);
  const rrow = rcsv.split('\n')[1].split(';');
  assert.equal(rrow[10], '90', 'realny plan: kąt usłojenia 90 (płyta z usłojeniem)');
  assert.ok(rrow[11], 'realny plan: Kod w cutCSV');
  const rd = cut.collectPanels()[0];
  assert.equal(rd.code, rrow[11], 'cut panel code = kolumna Kod');
  assert.ok(cut.cutDXF(realPlan, 2800, 2070).includes(rd.code), 'cutDXF: etykieta z Kodem pozycji');
});

test('S469 (c): BOM Nr/Kod spójne z etykietą, DXF i rozkrojem (ten sam identyfikator)', () => {
  fresh();
  const g = templates.applyTemplate('szafka', { width: 800, height: 720, depth: 560, shelfCount: 2, doors: 2, noHook: true });
  const b = bom.computeBOM();
  const project = store.state.name;
  const firstBoard = b.rows.find((r) => r.elType === 'panel');
  assert.ok(/^SZAFKA-P1-\d+x\d+x\d+$/.test(firstBoard.code), 'BOM: Kod w formacie etykiety: ' + firstBoard.code);
  assert.equal(firstBoard.code, panelCode({ nr: firstBoard.nr, w: firstBoard.w, h: firstBoard.h, t: firstBoard.t }, { project }), 'BOM: Kod = panelCode');
  // etykieta ma ten sam Nr i Kod co BOM
  const labels = production.panelLabels();
  for (const lab of labels) {
    const r = b.rows.find((x) => x.nr === lab.nr);
    assert.ok(r, 'etykieta nr ' + lab.nr + ' istnieje w BOM');
    assert.equal(lab.code, r.code, 'etykieta ' + lab.nr + ': Kod = Kod z BOM');
  }
  const doc = production.panelLabelsHTMLFromRows(b.rows, { project });
  assert.ok(doc.includes('data-code="' + firstBoard.code + '"'), 'HTML etykiet: ten sam kod w barcode');
  const repCsv = production.productionReportCSVFromRows(b.rows, { project });
  assert.ok(repCsv.includes(firstBoard.code), 'raport CSV: ten sam Kod');
  // DXF: nazwa pliku i etykieta w środku z Nr (P01) i Kodem
  const fn = drilling.dxfFileName({ nr: firstBoard.nr, code: firstBoard.code, name: firstBoard.name, w: firstBoard.w, h: firstBoard.h });
  assert.ok(fn.startsWith('P01_') && fn.includes(firstBoard.code), 'DXF nazwa pliku z Nr P01 i Kodem: ' + fn);
  const dxf = drilling.buildPanelDXF({ nr: firstBoard.nr, code: firstBoard.code, name: firstBoard.name, w: firstBoard.w, h: firstBoard.h, t: firstBoard.t, grain: 0, holes: [] });
  assert.ok(dxf.includes(firstBoard.code), 'DXF: etykieta LABEL z Kodem');
  const svg = drilling.drillMapSVG({ nr: firstBoard.nr, code: firstBoard.code, name: firstBoard.name, w: firstBoard.w, h: firstBoard.h, t: firstBoard.t, grain: 0, holes: [] }, (k) => i18n.t(k), 'pl', {});
  assert.ok(svg.includes(panelNrPadded(firstBoard.nr)) && svg.includes(firstBoard.code), 'rysunek/DXF SVG: Nr P01 + Kod');
  assert.ok(pp.panelDrawingFileName(firstBoard, 0).startsWith('P01-') && pp.panelDrawingFileName(firstBoard, 0).includes(firstBoard.code), 'PDF rysunku płyt: P01 + Kod');
  // rozkrój: numery i kody paneli = wiersze BOM (także gdy w projekcie jest rama 'frame' — bom liczy ją w numeracji)
  fresh();
  const pA = store.newPanel({ name: 'Płyta A', width: 600, height: 400, thickness: 18, materialId: 'm-white18' });
  const frame = { id: 'fr1', type: 'frame', name: 'Rama', width: 600, height: 100, depth: 40, materialId: 'm-white18', transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  const pB = store.newPanel({ name: 'Płyta B', width: 500, height: 300, thickness: 18, materialId: 'm-white18' });
  store.state.elements = [pA, frame, pB];
  const bb = bom.computeBOM();
  assert.deepEqual(bb.rows.map((r) => r.nr), ['P1', 'P2', 'P3'], 'BOM: P1 płyta, P2 rama, P3 płyta');
  const panels = cut.collectPanels();
  assert.deepEqual(panels.map((p) => p.nr), ['P1', 'P3'], 'rozkrój: P1 i P3 (rama P2 pominięta w cięciu, ale numer zachowany)');
  for (const p of panels) {
    const r = bb.rows.find((x) => x.nr === p.nr);
    assert.equal(p.code, r.code, 'rozkrój ' + p.nr + ': Kod = Kod z BOM');
  }
  // widok grupowany BOM zachowuje kod (z wielokropkiem dla scalonych)
  const merged = bom.groupRows(b.rows).find((r) => r.qty > 1);
  if (merged) assert.ok(merged.code && merged.code.includes('…'), 'BOM grupowany: kod scalonych pozycji');
});
