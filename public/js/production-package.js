// S195: paczka produkcyjna (ZIP) — rysunki płyt PDF (S163), instrukcja, etykiety,
// lista części CSV, rozkrój DXF/CSV i karta pomiaru. Wszystko offline, bez backendu.
import * as store from './store.js';
import * as bom from './bom.js';
import * as quote from './quote.js';
import * as supplierOrder from './supplier-order.js';
import * as production from './production.js';
import * as cut from './cut.js';
import * as drilling from './drilling.js';
import { t, getLang } from './i18n.js';
import { asciiFold, escXml } from './format.js';
import { svgToPdf, zipFiles } from './package-zip.js';
import { buildAssemblySteps } from './assembly-steps.js';
import { buildDiagramParts } from './assembly-diagram.js';
import { buildLetters, ikeaStepCardHTML, goodPracticeHTML } from './assembly-ikea.js';
import { hingeJigHTML } from './hinge-jig.js';
import { normalizeMeta, contentHash, versionLabel } from './versioning.js';
import { normalizeMeasurement, measurementCSV, measurementPrintHTML, measurementHasData } from './measurement.js';
import { panelNrPadded } from './panel-ids.js';

export function slugify(s, fallback) {
  const out = asciiFold(String(s || '')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return out || (fallback || 'projekt');
}

const padNr = panelNrPadded; // S469: wspólny format numeru (panel-ids.js)

// S495: etykiety cięcia w CSV (z istniejącego generatora panelLabelsFromRows — Nr/Kod/dane etykiety).
export function labelsCSVFromRows(rows, opts) {
  const o = opts || {};
  const labels = production.panelLabelsFromRows(rows, o);
  const L = ['Nr;Kod;Nazwa;Wymiary;Material;Uslojenie;Okleina;Okleina_kolor;Okleina_szerokosc_mm;Ilosc;Mebel'];
  labels.forEach((l) => {
    L.push([l.nr, l.code, l.name, l.dimsText, l.material, l.grain || '', l.edges || '', l.edgeColor || '', l.edgeWidth || '', l.qty || 1, l.furniture || ''].map(csvCell).join(';'));
  });
  return L.join('\n');
}

export function isBoardRow(r) {
  if (!r) return false;
  if (r.decorFurniture) return false; // S599: dekoracje ruchome (stół, krzesła) poza paczką produkcyjną
  if (r.part === 'agd' || r.elType === 'appliance' || r.elType === 'model') return false;
  return Number(r.w) > 0 && Number(r.h) > 0;
}

function grainOf(r) {
  if (r && (r.grainDir === 0 || r.grainDir === 90)) return r.grainDir;
  const g = String((r && r.grain) || '');
  if (/poziom|horiz/i.test(g)) return 0;
  if (/pion|vert/i.test(g)) return 90;
  return null;
}

export function panelDrawingSvg(row) {
  const panel = {
    nr: row.nr, code: row.code || '', name: row.name, w: row.w, h: row.h, t: row.t,
    grain: grainOf(row),
    holes: Array.isArray(row.holes) ? row.holes : [],
    edges: row.edgeBanding,
    edgesText: row.edges
  };
  return drilling.drillMapSVG(panel, t, getLang(), { mono: true });
}

export function panelDrawingPdf(row) {
  const svg = panelDrawingSvg(row);
  return svgToPdf(svg, {});
}

export function panelDrawingFileName(row, index) {
  const nr = padNr(row.nr || ('P' + (index + 1)));
  const nm = slugify(row.name || 'plyta', 'plyta');
  // S469: numer z BOM + kod pozycji (jak na etykiecie) w nazwie rysunku PDF.
  const code = row && row.code ? '-' + String(row.code).replace(/[^A-Za-z0-9._-]+/g, '-') : '';
  return nr + code + '-' + nm + '.pdf';
}

function boardRowsOf(rows) {
  return (rows || []).filter(isBoardRow);
}

export function buildInstructionHTML(rows, opts) {
  const o = opts || {};
  const list = rows || [];
  const steps = buildAssemblySteps(list, { hardware: o.hardware || {} });
  const parts = buildDiagramParts(list);
  const letters = buildLetters(list);
  const project = o.project || '';
  const date = o.date || '';
  const title = t('asm.title');
  const isMetalFrame = list.some((r) => r && r.mechanism === 'metal-frame');
  const hasHinges = Number((o.hardware || {}).hinge || 0) > 0 || Number((o.hardware || {}).flapHinge || 0) > 0;
  const esc = escXml;
  const needsConfirmat = Number((o.hardware || {}).confirmat) > 0;
  let cards = '';
  steps.forEach((s, i) => {
    cards += ikeaStepCardHTML(s, i + 1, { parts, letters, index: i });
  });
  const cover = production.assemblyExplodedSVGFromRows(list, { offset: 60, print: true });
  return '<!doctype html><html lang="' + (getLang() === 'en' ? 'en' : 'pl') + '"><head><meta charset="utf-8"><title>' + esc(title) + (project ? ' — ' + esc(project) : '') + '</title><style>' +
    '@page{size:A4;margin:10mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff;margin:0;padding:0}' +
    '.no-print{display:flex;gap:12px;align-items:center;padding:6mm 8mm}.no-print button{font-size:16px;font-weight:700;padding:10px 18px;cursor:pointer}' +
    '.doc{padding:0 8mm 8mm}.doc h1{font-size:20pt;margin:0 0 2mm}.doc .meta{font-size:10pt;color:#333;margin:0 0 5mm}' +
    '.cover{text-align:center;break-after:page;page-break-after:always}.cover svg{display:block;width:100%;height:auto;max-height:215mm;margin:0 auto}' +
    '.ikea-step{break-inside:avoid;page-break-inside:avoid;border:1.5px solid #111;border-radius:3mm;padding:3mm 4mm 4mm;margin:0 0 4mm}' +
    '.ikea-step-head{display:flex;align-items:center;gap:3mm;margin-bottom:2mm}.ikea-step-no{display:inline-flex;align-items:center;justify-content:center;min-width:12mm;height:12mm;border:2px solid #111;border-radius:50%;font-size:17pt;font-weight:800}' +
    '.ikea-step-head .step-title{font-size:14pt;font-weight:800}.ikea-fig svg{display:block;width:100%;height:auto;max-height:170mm}' +
    '.pr-remember{margin:0 0 5mm;break-after:page;page-break-after:always}.pr-remember h2{font-size:16pt;border-bottom:1.5px solid #111;padding-bottom:1mm;margin:0 0 2mm}' +
    '.remember-sub{font-size:10pt;color:#333;margin:0 0 4mm}.remember-grid{display:grid;grid-template-columns:1fr 1fr;gap:3mm}' +
    '.remember-item{display:flex;align-items:center;gap:3mm;border:1.5px solid #111;padding:3mm;break-inside:avoid}.remember-item .tip-icon{width:20mm;height:16mm;flex:0 0 auto}.remember-text{font-size:10.5pt;font-weight:700;line-height:1.25}' +
    '.step-tips{border-top:1px dashed #111;margin-top:2mm;padding-top:1.5mm}.step-tip{display:flex;align-items:center;gap:2.5mm;font-size:9.5pt;font-weight:700;line-height:1.25;margin:1mm 0}.step-tip .tip-icon{width:12mm;height:10mm;flex:0 0 auto}' +
    '.doc h2{font-size:13pt;border-bottom:1.5px solid #111;padding-bottom:1mm;margin:6mm 0 3mm}' +
    '.tool-note{border:1.5px solid #111;padding:2mm 3mm;margin:0 0 4mm;font-size:9.5pt;font-weight:700}' +
    '.step-text{font-size:9.5pt;font-weight:600;line-height:1.3;margin:1mm 0}.step-extra{margin:1mm 0}.metal-cuts{width:100%;border-collapse:collapse;font-size:9pt}.metal-cuts th,.metal-cuts td{border:1px solid #111;padding:1mm 2mm;text-align:left}' +
    '@media print{.no-print{display:none!important}}' +
    '</style></head><body><div class="no-print"><button type="button" onclick="window.print()">🖨 ' + esc(t('asm.print')) + '</button><span>' + esc(title) + (project ? ' — ' + esc(project) : '') + (date ? ' · ' + esc(date) : '') + '</span></div>' +
    '<div class="doc"><h1>' + esc(title) + '</h1><p class="meta">' + (project ? esc(project) + ' · ' : '') + list.length + ' ' + esc(t('prod.pcs')) + (date ? ' · ' + esc(date) : '') + '</p>' +
    (needsConfirmat ? '<p class="tool-note">' + esc(t('asm.s170.drill.confirmatBit')) + '</p>' : '') +
    '<div class="cover">' + (cover || '') + '</div>' +
    (isMetalFrame ? '' : goodPracticeHTML({ rows: list, hardware: o.hardware || {} })) +
    (hasHinges && !isMetalFrame ? hingeJigHTML() : '') +
    '<h2>' + esc(t('asm.stepsTitle') || t('asm.title')) + '</h2>' + cards + '</div></body></html>';
}

function sheetMapFromPlan(plan) {
  const sheetMap = {};
  let sn = 0;
  (plan || []).forEach((g) => {
    (g.boards || []).forEach((bd) => {
      sn++;
      (bd.placed || []).forEach((p) => {
        sheetMap[p.nr] = { sheet: sn, mat: g.mat, t: g.t, x: Math.round(p.x), y: Math.round(p.y), rotated: !!p.rotated };
      });
    });
  });
  (plan && plan.oversize ? plan.oversize : []).forEach((p) => { sheetMap[p.nr] = { custom: true, mat: p.mat, t: p.t }; });
  return sheetMap;
}

export function packageFolderName(project, date) {
  return 'projekt-' + slugify(project) + '-' + (date || new Date().toISOString().slice(0, 10));
}

export function packageFileName(project, date) {
  return packageFolderName(project, date) + '.zip';
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  if (/[";\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function readmeText(o, rows, labels, fileList) {
  const meta = normalizeMeta(o.meta || {});
  const L = [];
  L.push('PACZKA PRODUKCYJNA — ' + (o.project || 'projekt'));
  L.push('Data: ' + o.date);
  L.push('Wersja: ' + versionLabel(meta) + (meta.hash ? ' · hash ' + meta.hash : ''));
  if (meta.approvedBy) L.push('Zatwierdził: ' + meta.approvedBy + (meta.approvedAt ? ' · ' + meta.approvedAt : ''));
  L.push('Płyty: ' + labels.length + ' · pliki: ' + fileList.length);
  L.push('');
  L.push('Zawartość:');
  L.push('  - README.txt');
  fileList.forEach((f) => L.push('  - ' + f.name));
  L.push('');
  L.push('BOM: bom.csv + bom.html (nagłówek: firma, data, wersja, „Dokument informacyjny — lista elementów do wyceny”, przeznaczenie).');
  L.push('Lista części (raport produkcyjny): lista-czesci.csv (CSV, średnik, UTF-8).');
  L.push('Rozkrój: rozklad-plyt.dxf + rozklad-plyt.csv (arkusze 2800×2070, rzaz ' + cut.DEFAULT_KERF + ' mm).');
  L.push('Etykiety cięcia: etykiety.html (do druku) + etykiety.csv (Nr/Kod/wymiary/okleina).');
  L.push('Rysunki płyt: rysunki-plyt/*.pdf (wektorowy z mapą wierceń) + *.svg, po jednym na płytę.');
  L.push('Instrukcja składania: instrukcja-skladania.html (IKEA-style, do druku/PDF).');
  L.push('Zamówienie do hurtowni: zamowienie.html + zamowienie.csv (płyty z Nr/Kodem, okucia SKU, lista zakupów).');
  L.push('Wycena: wycena.csv (pozycje, marża/rabat/VAT, sumy).');
  if (o.measurementIncluded) L.push('Karta pomiaru: karta-pomiaru.csv + karta-pomiaru.html do druku.');
  L.push('');
  L.push('Wygenerowano w Stolarzu — offline, bez backendu.');
  return L.join('\n');
}

// Buduje komplet plików paczki i ZIP. scope — zakres BOM (null = cały projekt).
export async function buildProductionPackage(scope, opts) {
  const o = opts || {};
  const b = o.bom || bom.computeBOM(scope);
  const rows = (o.rows || b.rows || []).filter((r) => r && !r.decorFurniture); // S599: bez wierszy dekoracji ruchomych
  const date = o.date || new Date().toISOString().slice(0, 10);
  const project = o.project || (store.state && store.state.name) || 'projekt';
  const folder = packageFolderName(project, date);
  const warnings = [];

  let plan = o.cutPlan || null;
  if (!plan) {
    try { plan = cut.computeCutPlan(cut.DEFAULT_BOARD_W, cut.DEFAULT_BOARD_H, cut.DEFAULT_KERF, scope, undefined, o.cutOpts); }
    catch (e) { warnings.push('cut: ' + (e && e.message)); }
  }
  const sheetMap = o.sheetMap || sheetMapFromPlan(plan);
  const labels = production.panelLabelsFromRows(rows, Object.assign({}, o, { project, date, sheetMap }));
  const files = [];
  const meta = normalizeMeta((o.projectData && o.projectData.versioning) || (store.state && store.state.versioning) || {});
  const docOpts = Object.assign({}, o.docOpts || {}, { company: o.company || o.contractor || (o.docOpts && o.docOpts.company) || '', project, date, version: o.version || (meta && meta.version) || 1, mode: o.mode || 'workshop' });

  // Etykiety (HTML do druku / PDF)
  files.push({ name: folder + '/etykiety.html', data: production.panelLabelsHTMLFromRows(rows, Object.assign({}, o, { project, date, sheetMap })) });

  // Lista części CSV (raport produkcyjny)
  files.push({ name: folder + '/lista-czesci.csv', data: production.productionReportCSVFromRows(rows, Object.assign({}, o, { project, date, sheetMap })) });

  // S495: BOM CSV + HTML (te same generatory co eksport BOM; nagłówek dokumentu z S493)
  try {
    files.push({ name: folder + '/bom.csv', data: bom.bomCSV(true, scope, docOpts) });
    files.push({ name: folder + '/bom.html', data: bom.bomHTML(true, scope, docOpts) });
  } catch (e) { warnings.push('bom: ' + (e && e.message)); }

  // S495: etykiety cięcia CSV (HTML wyżej)
  try {
    files.push({ name: folder + '/etykiety.csv', data: labelsCSVFromRows(rows, Object.assign({}, o, { project, date, sheetMap })) });
  } catch (e) { warnings.push('etykiety csv: ' + (e && e.message)); }

  // S495: zamówienie do hurtowni (HTML + CSV) i wycena (CSV)
  try {
    const supOpts = Object.assign({}, docOpts, { project, date });
    files.push({ name: folder + '/zamowienie.html', data: supplierOrder.supplierOrderHTML(scope, supOpts) });
    files.push({ name: folder + '/zamowienie.csv', data: supplierOrder.supplierOrderCSV(scope, supOpts) });
  } catch (e) { warnings.push('zamowienie: ' + (e && e.message)); }
  try {
    files.push({ name: folder + '/wycena.csv', data: quote.quoteCSV(scope, { labor: o.labor !== false }) });
  } catch (e) { warnings.push('wycena: ' + (e && e.message)); }

  // Instrukcja składania (IKEA-style HTML do druku)
  files.push({ name: folder + '/instrukcja-skladania.html', data: buildInstructionHTML(rows, { hardware: o.hardware || b.hardware || {}, project, date }) });

  // Rysunki płyt PDF (każda płyta = jeden PDF, lico + rewers jeśli są otwory po obu stronach)
  const boardRows = boardRowsOf(rows);
  boardRows.forEach((row, i) => {
    try {
      const pdfName = panelDrawingFileName(row, i);
      const pdf = panelDrawingPdf(row);
      files.push({ name: folder + '/rysunki-plyt/' + pdfName, data: pdf });
      // S495: rysunek płyty także jako SVG (jesli generator dostępny — panelDrawingSvg)
      try {
        const svg = panelDrawingSvg(row);
        if (svg) files.push({ name: folder + '/rysunki-plyt/' + pdfName.replace(/.pdf$/i, '.svg'), data: svg });
      } catch (e) { warnings.push('svg ' + (row.nr || i) + ': ' + (e && e.message)); }
    } catch (e) {
      warnings.push('pdf ' + (row.nr || i) + ': ' + (e && e.message));
    }
  });

  // Rozkrój: DXF + CSV
  if (plan && plan.length) {
    try {
      files.push({ name: folder + '/rozklad-plyt.dxf', data: cut.cutDXF(plan, cut.DEFAULT_BOARD_W, cut.DEFAULT_BOARD_H) });
      files.push({ name: folder + '/rozklad-plyt.csv', data: cut.cutCSV(plan) });
    } catch (e) { warnings.push('dxf: ' + (e && e.message)); }
  }

  // Karta pomiaru — jeśli w projekcie są dane
  const mea = o.measurement || (store.state && store.state.measurement) || null;
  let measurementIncluded = false;
  if (measurementHasData(mea)) {
    measurementIncluded = true;
    files.push({ name: folder + '/karta-pomiaru.csv', data: measurementCSV(mea, { project, date }) });
    files.push({ name: folder + '/karta-pomiaru.html', data: measurementPrintHTML(mea, { project, date }) });
  }

  // Projekt źródłowy (do ponownego wczytania / fallback linku)
  if (o.projectData) {
    try { files.push({ name: folder + '/projekt.json', data: JSON.stringify(o.projectData) }); } catch (e) {}
  }

  const readme = readmeText({ project, date, meta, plan, measurementIncluded }, rows, labels, files.map((f) => ({ name: f.name.slice(folder.length + 1) })));
  files.unshift({ name: folder + '/README.txt', data: readme });

  const zip = await zipFiles(files, { date: o.zipDate || new Date(), deflate: o.deflate !== false });
  return {
    folder,
    fileName: folder + '.zip',
    files,
    labels,
    rows,
    plan,
    warnings,
    bytes: zip,
    size: zip.length
  };
}
