// S195: paczka produkcyjna (ZIP) — rysunki płyt PDF (S163), instrukcja, etykiety,
// lista części CSV, rozkrój DXF/CSV i karta pomiaru. Wszystko offline, bez backendu.
import * as store from './store.js';
import { computeBOM } from './bom.js';
import * as production from './production.js';
import * as cut from './cut.js';
import * as drilling from './drilling.js';
import { t, getLang } from './i18n.js';
import { asciiFold, escXml } from './format.js';
import { svgToPdf, zipFiles } from './package-zip.js';
import { buildAssemblySteps } from './assembly-steps.js';
import { buildDiagramParts } from './assembly-diagram.js';
import { buildLetters, ikeaStepCardHTML, goodPracticeHTML } from './assembly-ikea.js';
import { normalizeMeta, contentHash, versionLabel } from './versioning.js';
import { normalizeMeasurement, measurementCSV, measurementPrintHTML, measurementHasData } from './measurement.js';

export function slugify(s, fallback) {
  const out = asciiFold(String(s || '')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return out || (fallback || 'projekt');
}

function padNr(nr) {
  return String(nr || '').replace(/^P(\d+)$/i, (_, d) => 'P' + String(d).padStart(2, '0'));
}

export function isBoardRow(r) {
  if (!r) return false;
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
    nr: row.nr, name: row.name, w: row.w, h: row.h, t: row.t,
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
  return nr + '-' + nm + '.pdf';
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
    '@media print{.no-print{display:none!important}}' +
    '</style></head><body><div class="no-print"><button type="button" onclick="window.print()">🖨 ' + esc(t('asm.print')) + '</button><span>' + esc(title) + (project ? ' — ' + esc(project) : '') + (date ? ' · ' + esc(date) : '') + '</span></div>' +
    '<div class="doc"><h1>' + esc(title) + '</h1><p class="meta">' + (project ? esc(project) + ' · ' : '') + list.length + ' ' + esc(t('prod.pcs')) + (date ? ' · ' + esc(date) : '') + '</p>' +
    (needsConfirmat ? '<p class="tool-note">' + esc(t('asm.s170.drill.confirmatBit')) + '</p>' : '') +
    '<div class="cover">' + (cover || '') + '</div>' +
    goodPracticeHTML() +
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
  fileList.forEach((f) => L.push('  - ' + f.name));
  L.push('');
  L.push('Rysunki płyt: PDF wektorowy z mapą wierceń (S163), po jednym na płytę.');
  L.push('Instrukcja i etykiety: HTML gotowe do druku (Ctrl+P → zapisz jako PDF).');
  L.push('Lista części: CSV (średnik, UTF-8).');
  if (o.plan) L.push('Rozkrój: DXF + CSV (arkusze 2800×2070, rzaz ' + cut.DEFAULT_KERF + ' mm).');
  if (o.measurementIncluded) L.push('Karta pomiaru: CSV + HTML do druku.');
  L.push('');
  L.push('Wygenerowano w Stolarzu — offline, bez backendu.');
  return L.join('\n');
}

// Buduje komplet plików paczki i ZIP. scope — zakres BOM (null = cały projekt).
export async function buildProductionPackage(scope, opts) {
  const o = opts || {};
  const b = o.bom || computeBOM(scope);
  const rows = o.rows || b.rows || [];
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

  // Etykiety (HTML do druku / PDF)
  files.push({ name: folder + '/etykiety.html', data: production.panelLabelsHTMLFromRows(rows, Object.assign({}, o, { project, date, sheetMap })) });

  // Lista części CSV
  files.push({ name: folder + '/lista-czesci.csv', data: production.productionReportCSVFromRows(rows, Object.assign({}, o, { project, date, sheetMap })) });

  // Instrukcja składania (IKEA-style HTML do druku)
  files.push({ name: folder + '/instrukcja-skladania.html', data: buildInstructionHTML(rows, { hardware: o.hardware || b.hardware || {}, project, date }) });

  // Rysunki płyt PDF (każda płyta = jeden PDF, lico + rewers jeśli są otwory po obu stronach)
  const boardRows = boardRowsOf(rows);
  boardRows.forEach((row, i) => {
    try {
      const pdf = panelDrawingPdf(row);
      files.push({ name: folder + '/rysunki-plyt/' + panelDrawingFileName(row, i), data: pdf });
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

  const meta = normalizeMeta((o.projectData && o.projectData.versioning) || (store.state && store.state.versioning) || {});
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
