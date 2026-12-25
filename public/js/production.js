// Dokumenty produkcyjne: lista oklein (metry bieżące per kolor/grubość), katalog okuć
// z pozycjami otworów, rysunek złożeniowy (widok rozstrzelony) z numeracją pozycji powiązaną z BOM.
// Czysta matematyka + generowanie tekstu (SVG/HTML), bez three.js.
//
// Funkcje *_FromRows pracują na wierszach BOM (computeBOM), funkcje *_Scope są cienkimi
// opakowaniami wywołującymi computeBOM — dzięki temu moduł działa i na stronie głównej,
// i na stronie instrukcji składania (assembly), gdzie dostępne są tylko wiersze BOM.
import * as store from './store.js';
import { computeBOM } from './bom.js';
import { drawerSystemFor, normalizeRunnerLength } from './drawer-systems.js';
import { holeTypeLabel } from './drilling.js';
import { t, getLang } from './i18n.js';
import { asciiFold, escXml } from './format.js';

// Domyślna grubość okleiny (mm), gdy element nie ma jej wprost.
export const DEFAULT_EDGE_THICKNESS = 2;

function edgeThickness(row) {
  const eb = row.edgeBanding || {};
  const n = Number(eb.thickness);
  return n > 0 ? n : DEFAULT_EDGE_THICKNESS;
}
function edgeColorName(row) {
  const eb = row.edgeBanding || {};
  if (eb.color) return String(eb.color);
  return row.mat || '?';
}

// Długości obrzeży (mm) dla jednego wiersza BOM (płyta/drzwi).
function rowEdgeLengths(row) {
  const eb = row.edgeBanding || {};
  const w = Number(row.w) || 0, h = Number(row.h) || 0;
  return [
    eb.top ? { edge: 'top', len: w } : null,
    eb.bottom ? { edge: 'bottom', len: w } : null,
    eb.left ? { edge: 'left', len: h } : null,
    eb.right ? { edge: 'right', len: h } : null
  ].filter(Boolean);
}

// ---------- lista oklein: metry bieżące per kolor / grubość ----------
export function edgeBandListFromRows(rows) {
  const map = new Map();
  const add = (color, thickness, mm) => {
    const key = color + '|' + thickness;
    if (!map.has(key)) map.set(key, { color, thickness, meters: 0, count: 0 });
    const e = map.get(key);
    e.meters += mm / 1000;
    e.count++;
  };
  for (const r of rows || []) {
    if (!r) continue;
    if (r.part === 'panel' || r.elType === 'panel' || r.elType === 'door') {
      const color = edgeColorName(r);
      const th = edgeThickness(r);
      rowEdgeLengths(r).forEach((e) => add(color, th, e.len));
    } else if (r.elType === 'drawer') {
      // wiersze części szuflady (front/bok/tył/dno) — front ma okleinę 4 krawędzie,
      // boki/tył górne krawędzie. Upraszczamy do pełnego obwodu wg part.
      const w = Number(r.w) || 0, h = Number(r.h) || 0;
      const color = edgeColorName(r);
      const th = edgeThickness(r);
      if (r.part === 'front') add(color, th, 2 * (w + h));
      else if (r.part === 'bok') add(color, th, w + 2 * h);
      else if (r.part === 'tył') add(color, th, w);
    }
  }
  const out = Array.from(map.values()).map((r) => ({ color: r.color, thickness: r.thickness, meters: Math.round(r.meters * 100) / 100, count: r.count }));
  out.sort((a, b) => (b.meters - a.meters) || (a.thickness - b.thickness) || (a.color < b.color ? -1 : 1));
  return out;
}

export function edgeBandList(scope) {
  return edgeBandListFromRows(computeBOM(scope).rows);
}

// ---------- lista prowadnic: system + standardowa długość ----------
export function runnerListFromRows(rows) {
  const map = new Map();
  const seen = new Set();
  for (const r of rows || []) {
    if (!r || !r.runner) continue;
    const elKey = r.elId || (r.furniture + '|' + String(r.name || '').replace(/ — (front|bok|tył|dno)$/, ''));
    if (seen.has(elKey)) continue;
    seen.add(elKey);
    const sys = drawerSystemFor({ runner: r.runner });
    const raw = r.runnerLength != null ? Number(r.runnerLength) : (r.part === 'bok' && Number(r.w) > 0 ? Number(r.w) : 0);
    const length = normalizeRunnerLength(sys, raw || 500);
    const key = sys.id + '|' + length;
    const e = map.get(key);
    if (e) e.count++;
    else map.set(key, { id: sys.id, name: sys.name, length, count: 1 });
  }
  return Array.from(map.values()).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || (a.length - b.length));
}

export function runnerList(scope) {
  return runnerListFromRows(computeBOM(scope).rows);
}

export function runnerListHTMLFromRows(rows) {
  const list = runnerListFromRows(rows);
  if (!list.length) return '';
  let html = '<table class="bom"><thead><tr><th>' + t('bom.name') + '</th><th>' + t('prod.runnerLength') + '</th><th>' + t('bom.qty') + '</th></tr></thead><tbody>';
  list.forEach((r) => { html += '<tr><td>' + store.escapeHtml(r.name) + '</td><td>' + r.length + ' mm</td><td>' + r.count + ' ' + t('bom.pairs') + '</td></tr>'; });
  html += '</tbody></table>';
  return html;
}

export function runnerListHTML(scope) {
  return runnerListHTMLFromRows(computeBOM(scope).rows);
}

// ---------- katalog okuć z pozycjami otworów ----------
// Wiersze BOM mają pole `holes` (mapa wierceń z drilling.js). Zwracamy płaską listę pozycji.
export function hardwareCatalogFromRows(rows) {
  const entries = [];
  for (const r of rows || []) {
    const holes = Array.isArray(r.holes) ? r.holes : [];
    for (const h of holes) {
      if (['system32', 'groove', 'cutout'].indexOf(h.type) >= 0) continue;
      entries.push({ nr: r.nr, name: r.name, type: h.type, dia: h.dia, depth: h.depth, x: h.x, y: h.y, side: h.side, edge: h.edge });
    }
  }
  return entries;
}

export function hardwareCatalogByTypeFromRows(rows) {
  const map = new Map();
  for (const e of hardwareCatalogFromRows(rows)) {
    if (!map.has(e.type)) map.set(e.type, []);
    map.get(e.type).push(e);
  }
  return Array.from(map.entries()).map(([type, list]) => ({ type, count: list.length, items: list }));
}

export function hardwareCatalog(scope) {
  return hardwareCatalogFromRows(computeBOM(scope).rows);
}

// ---------- rysunek złożeniowy (widok rozstrzelony) ----------
// Numeracja pozycji = nr z BOM. Offset rozstrzelenia wzdłuż dominującej osi części.
export function assemblyExplodedFromRows(rows, opts) {
  const o = opts || {};
  const offset = Number(o.offset) || 60;
  const parts = [];
  for (const r of rows || []) {
    if (!r || !r.transform || !r.w || !r.h) continue;
    const tr = r.transform;
    const x = tr.x || 0, y = tr.y || 0, z = tr.z || 0;
    let dir;
    if (Math.abs(tr.rx || 0) > 45 || Math.abs(tr.rz || 0) > 45) dir = [1, 0, 0];
    else if (r.elType === 'door') dir = [0, 0, 1];
    else if (Math.abs(tr.ry || 0) > 45) dir = [0, 1, 0];
    else dir = [0, 0, 1];
    parts.push({
      nr: r.nr, name: r.name, w: r.w, h: r.h, t: r.t || 18,
      x, y, z, rx: tr.rx || 0, ry: tr.ry || 0, rz: tr.rz || 0,
      ex: x + dir[0] * offset, ey: y + dir[1] * offset, ez: z + dir[2] * offset
    });
  }
  return parts;
}

export function assemblyExploded(scope, opts) {
  return assemblyExplodedFromRows(computeBOM(scope).rows, opts);
}

// Widok rozstrzelony jako SVG (rzut izometryczny) z numerami pozycji.
export function assemblyExplodedSVGFromRows(rows, opts) {
  const parts = assemblyExplodedFromRows(rows, opts);
  if (!parts.length) return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 80"><text x="10" y="40" font-size="12">' + t('prod.empty') + '</text></svg>';
  const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
  const iso = (x, y, z) => [(x - z) * c, (x + z) * s - y];
  const pts = parts.map((p) => {
    const hw = p.w / 2, hh = p.h / 2, ht = p.t / 2;
    const ctr = iso(p.ex, p.ey, p.ez);
    return {
      nr: p.nr, name: p.name, cx: ctr[0], cy: ctr[1],
      box: [iso(p.ex - hw, p.ey - hh, p.ez - ht), iso(p.ex + hw, p.ey - hh, p.ez - ht), iso(p.ex + hw, p.ey + hh, p.ez - ht), iso(p.ex - hw, p.ey + hh, p.ez - ht),
        iso(p.ex - hw, p.ey - hh, p.ez + ht), iso(p.ex + hw, p.ey - hh, p.ez + ht), iso(p.ex + hw, p.ey + hh, p.ez + ht), iso(p.ex - hw, p.ey + hh, p.ez + ht)]
    };
  });
  const all = [];
  pts.forEach((p) => p.box.forEach((b) => all.push(b)));
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  all.forEach((b) => { minx = Math.min(minx, b[0]); maxx = Math.max(maxx, b[0]); miny = Math.min(miny, b[1]); maxy = Math.max(maxy, b[1]); });
  const printPal = !!(opts && opts.print);
  const VW = 640, VH = 400, pad = 30;
  const W = Math.max(1, maxx - minx), H = Math.max(1, maxy - miny);
  const scale = Math.min((VW - pad * 2) / W, (VH - pad * 2) / H);
  const ox = (VW - W * scale) / 2 - minx * scale;
  const oy = (VH - H * scale) / 2 - miny * scale;
  const T = (p) => [p[0] * scale + ox, p[1] * scale + oy];
  const FACES = [[0, 1, 2, 3], [4, 5, 6, 7], [3, 2, 6, 7], [0, 1, 5, 4], [0, 3, 7, 4], [1, 2, 6, 5]];
  let svg = '<svg class="exploded" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + VW + ' ' + VH + '">';
  for (let pass = 0; pass < 2; pass++) {
    pts.forEach((p) => {
      for (let fi = 0; fi < 6; fi++) {
        const isTop = fi === 1;
        if ((pass === 0) === isTop) continue;
        const idx = FACES[fi];
        const pgon = idx.map((i) => T(p.box[i]).map((v) => v.toFixed(1)).join(',')).join(' ');
        svg += '<polygon points="' + pgon + '" fill="' + (printPal ? (isTop ? '#f1f3f5' : '#e2e5e9') : (isTop ? '#8b93a1' : '#6b7280')) + '" stroke="' + (printPal ? '#444444' : '#25272e') + '" stroke-width="1"/>';
      }
    });
  }
  pts.forEach((p) => {
    const tp = T([p.cx, p.cy]);
    svg += '<circle cx="' + tp[0].toFixed(1) + '" cy="' + tp[1].toFixed(1) + '" r="9" fill="' + (printPal ? '#ffffff' : '#f2c66d') + '" stroke="' + (printPal ? '#333333' : '#1c1d20') + '" stroke-width="1"/>';
    svg += '<text x="' + tp[0].toFixed(1) + '" y="' + (tp[1] + 4).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#1c1d20">' + p.nr + '</text>';
  });
  svg += '</svg>';
  return svg;
}

export function assemblyExplodedSVG(scope, opts) {
  return assemblyExplodedSVGFromRows(computeBOM(scope).rows, opts);
}

// ---------- HTML listy oklein ----------
export function edgeBandHTMLFromRows(rows) {
  const list = edgeBandListFromRows(rows);
  if (!list.length) return '<p>' + t('prod.empty') + '</p>';
  let html = '<table class="bom"><thead><tr><th>' + t('prod.edgeColor') + '</th><th>' + t('prod.edgeThickness') + '</th><th>' + t('prod.edgeMeters') + '</th><th>' + t('prod.edgePcs') + '</th></tr></thead><tbody>';
  list.forEach((r) => { const mstr = getLang() === 'pl' ? String(r.meters).replace('.', ',') : String(r.meters); html += '<tr><td>' + store.escapeHtml(r.color) + '</td><td>' + r.thickness + ' mm</td><td>' + mstr + ' ' + t('prod.mb') + '</td><td>' + r.count + '</td></tr>'; });
  html += '</tbody></table>';
  return html;
}

export function edgeBandHTML(scope) {
  return edgeBandHTMLFromRows(computeBOM(scope).rows);
}

// ---------- etykiety płyt: kod pozycji, kod kreskowy Code 128, arkusz etykiet ----------
// Wzorce szerokości pasków/przerw (w modułach) dla wartości 0–106 wg specyfikacji Code 128.
// 0–102 = znaki, 103/104/105 = Start A/B/C, 106 = Stop.
const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112'
];
const CODE128_START_B = 104;
const CODE128_STOP = 106;

function sanitizeBarcodeText(text) {
  const folded = asciiFold(String(text == null ? '' : text));
  let out = '';
  for (const ch of folded) {
    const c = ch.charCodeAt(0);
    out += (c >= 32 && c <= 126) ? ch : '?';
  }
  return out;
}

// Kodowanie tekstu do Code 128 (podzbiór B: znaki ASCII 32–126), z sumą kontrolną.
export function code128Runs(text) {
  const value = sanitizeBarcodeText(text);
  if (!value) return { ok: false, value: '', checksum: 0, symbols: [], runs: [], modules: 0 };
  const data = Array.from(value).map((ch) => ch.charCodeAt(0) - 32);
  const symbols = [CODE128_START_B].concat(data);
  let sum = CODE128_START_B;
  data.forEach((v, i) => { sum += v * (i + 1); });
  const checksum = sum % 103;
  symbols.push(checksum, CODE128_STOP);
  const runs = [];
  let modules = 0;
  symbols.forEach((sym) => {
    const pat = CODE128_PATTERNS[sym];
    for (let i = 0; i < pat.length; i++) {
      const width = Number(pat[i]);
      runs.push({ bar: i % 2 === 0, width });
      modules += width;
    }
  });
  return { ok: true, value, checksum, symbols, runs, modules };
}

// Kod kreskowy jako SVG (białe tło, czarne paski, czytelny tekst pod kodem).
export function code128SVG(text, opts) {
  const o = opts || {};
  const enc = code128Runs(text);
  if (!enc.ok) return '';
  const mod = Number(o.module) || 2;
  const barH = Number(o.height) || 44;
  const showText = o.showText !== false;
  const quiet = Number.isFinite(Number(o.quiet)) ? Number(o.quiet) : 10;
  const totalMod = enc.modules + quiet * 2;
  const W = totalMod * mod;
  const H = barH + (showText ? 14 : 0);
  const aria = escXml(t('prod.label.barcode')) + ': ' + escXml(enc.value);
  let svg = '<svg class="barcode" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + aria + '" data-code="' + escXml(enc.value) + '">';
  svg += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#ffffff"/>';
  let x = quiet * mod;
  enc.runs.forEach((run) => {
    if (run.bar) svg += '<rect x="' + x.toFixed(2) + '" y="0" width="' + (run.width * mod).toFixed(2) + '" height="' + barH + '" fill="#000000"/>';
    x += run.width * mod;
  });
  if (showText) svg += '<text x="' + (W / 2).toFixed(1) + '" y="' + (barH + 11) + '" text-anchor="middle" font-family="monospace" font-size="10" fill="#000000">' + escXml(enc.value) + '</text>';
  svg += '</svg>';
  return svg;
}

// Kod pozycji na etykiecie: PROJEKT-P1-600x720x18 (same znaki ASCII, czytelne dla skanera).
export function labelCode(row, opts) {
  const o = opts || {};
  const base = asciiFold(o.projectCode || o.project || 'STOLARZ').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 12).replace(/-+$/g, '');
  const proj = base || 'STOLARZ';
  const nr = sanitizeBarcodeText(row && row.nr ? row.nr : 'P0').toUpperCase().replace(/[^A-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'P0';
  const w = Math.round(Number(row && row.w) || 0);
  const h = Math.round(Number(row && row.h) || 0);
  const th = Math.round(Number(row && row.t) || 0);
  return [proj, nr, w + 'x' + h + 'x' + th].join('-');
}

// Opis okleiny na etykiecie: krawędzie + kolor + grubość (dla części szuflad tekst z BOM).
export function labelEdgeText(row) {
  const eb = (row && row.edgeBanding) || {};
  const sides = ['top', 'bottom', 'left', 'right'].filter((s) => !!eb[s]);
  if (sides.length) {
    const sideNames = sides.map((s) => t('p.edge.' + s)).join(', ');
    return sideNames + ' · ' + edgeColorName(row) + ' ' + edgeThickness(row) + ' mm';
  }
  const fallback = row && row.edges != null ? String(row.edges).trim() : '';
  if (fallback && fallback !== '—' && fallback !== '-' && fallback !== '–') return fallback;
  return t('prod.label.noEdging');
}

function sheetText(sheet) {
  if (!sheet) return t('prod.label.noSheet');
  if (sheet.custom) return t('prod.label.sheetCustom');
  let s = t('prod.label.sheetPos').replace('{sheet}', String(sheet.sheet)).replace('{x}', String(sheet.x)).replace('{y}', String(sheet.y));
  if (sheet.rotated) s += ' (' + t('prod.label.sheetRotated') + ')';
  return s;
}

function isBoardRow(r) {
  if (!r) return false;
  if (r.part === 'agd' || r.elType === 'appliance' || r.elType === 'model') return false;
  return Number(r.w) > 0 && Number(r.h) > 0;
}

function buildLabel(row, opts) {
  const o = opts || {};
  const w = Number(row.w) || 0, h = Number(row.h) || 0, th = Number(row.t) || 0;
  const sheet = o.sheetMap ? (o.sheetMap[row.nr] || null) : null;
  const code = labelCode(row, o);
  const eb = row.edgeBanding || {};
  const sides = ['top', 'bottom', 'left', 'right'].filter((s) => !!eb[s]);
  return {
    nr: row.nr || '',
    code,
    name: row.name || row.kind || '',
    kind: row.kind || '',
    w, h, t: th,
    dimsText: Math.round(w) + ' × ' + Math.round(h) + ' × ' + Math.round(th) + ' mm',
    material: row.mat || '',
    grain: row.grain && row.grain !== '—' ? row.grain : '',
    edges: labelEdgeText(row),
    edgeColor: edgeColorName(row),
    edgeThickness: edgeThickness(row),
    edgeSides: sides,
    furniture: row.furniture && row.furniture !== '—' ? row.furniture : '',
    qty: Number(row.qty) > 0 ? Number(row.qty) : 1,
    sheet,
    sheetText: sheetText(sheet),
    holesCount: Array.isArray(row.holes) ? row.holes.length : 0,
    barcodeSVG: code128SVG(code, o.barcode)
  };
}

export function panelLabelsFromRows(rows, opts) {
  return (rows || []).filter(isBoardRow).map((r) => buildLabel(r, opts));
}

export function panelLabels(scope, opts) {
  const o = Object.assign({ project: (store.state && store.state.name) || '' }, opts || {});
  return panelLabelsFromRows(computeBOM(scope).rows, o);
}

function labelHTML(l) {
  const esc = store.escapeHtml;
  let html = '<div class="lbl" data-nr="' + esc(l.nr) + '" data-code="' + esc(l.code) + '">';
  html += '<div class="lbl-top"><span class="lbl-nr">' + esc(l.nr) + '</span><span class="lbl-name">' + esc(l.name) + '</span></div>';
  html += '<div class="lbl-dim">' + esc(l.dimsText) + '</div>';
  html += '<div class="lbl-row"><span class="lbl-k">' + esc(t('prod.label.material')) + ':</span> ' + esc(l.material || '—');
  if (l.grain) html += ' · ' + esc(t('prod.label.grain')) + ': ' + esc(l.grain);
  html += '</div>';
  html += '<div class="lbl-row"><span class="lbl-k">' + esc(t('prod.label.edges')) + ':</span> ' + esc(l.edges || '—') + '</div>';
  html += '<div class="lbl-row"><span class="lbl-k">' + esc(t('prod.label.qty')) + ':</span> ' + esc(String(l.qty || 1)) + ' ' + esc(t('prod.pcs')) + '</div>';
  if (l.furniture) html += '<div class="lbl-row"><span class="lbl-k">' + esc(t('prod.label.furniture')) + ':</span> ' + esc(l.furniture) + '</div>';
  html += '<div class="lbl-row lbl-sheet">' + esc(l.sheetText) + '</div>';
  html += '<div class="lbl-code">' + l.barcodeSVG + '</div>';
  html += '</div>';
  return html;
}

export function labelsGridHTMLFromRows(rows, opts) {
  const labels = panelLabelsFromRows(rows, opts);
  if (!labels.length) return '<p class="lbl-empty">' + store.escapeHtml(t('prod.labelsEmpty')) + '</p>';
  return '<div class="lbl-grid">' + labels.map(labelHTML).join('') + '</div>';
}

export function labelsGridHTML(scope, opts) {
  const o = Object.assign({ project: (store.state && store.state.name) || '' }, opts || {});
  return labelsGridHTMLFromRows(computeBOM(scope).rows, o);
}

function labelsDocumentCSS() {
  return '@page{size:A4;margin:8mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;margin:0;padding:0;color:#111;background:#fff}' +
    '.lbl-toolbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:6mm 8mm 4mm}.lbl-toolbar button{font-size:16px;font-weight:700;padding:10px 18px;cursor:pointer}' +
    '.lbl-toolbar span{font-size:13px;color:#333}.lbl-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4mm;padding:0 8mm 8mm}' +
    '.lbl{border:1.5px solid #111;border-radius:3mm;padding:3mm 4mm;min-height:52mm;display:flex;flex-direction:column;gap:1mm;break-inside:avoid;page-break-inside:avoid;background:#fff}' +
    '.lbl-top{display:flex;align-items:baseline;gap:2.5mm}.lbl-nr{font-size:16pt;font-weight:800;border:1.5px solid #111;border-radius:1.5mm;padding:0 2mm;line-height:1.25}' +
    '.lbl-name{font-size:12pt;font-weight:700;line-height:1.2}.lbl-dim{font-size:15pt;font-weight:800;letter-spacing:.01em}' +
    '.lbl-row{font-size:8.5pt;line-height:1.25}.lbl-k{font-weight:700}.lbl-sheet{font-weight:700}' +
    '.lbl-code{margin-top:auto;padding-top:1mm}.lbl-code svg{display:block;width:100%;height:8mm}.lbl-empty{font-size:14pt;margin:0 8mm}' +
    '.lbl-sum{break-before:page;page-break-before:always;padding:0 8mm 8mm}.lbl-sum h2{font-size:15pt;margin:0 0 3mm}' +
    '.lbl-sum table{width:100%;border-collapse:collapse;font-size:9.5pt}.lbl-sum th,.lbl-sum td{border:1px solid #111;padding:1.5mm 2mm;text-align:left}.lbl-sum th{background:#eee}' +
    '@media print{.no-print{display:none!important}.lbl-grid{padding:0}.lbl-sum{padding:0}}';
}

// Kompletny dokument etykiet do druku / zapisu PDF (nowa karta, print przez przycisk lub Ctrl+P).
export function panelLabelsHTMLFromRows(rows, opts) {
  const o = opts || {};
  const lang = getLang();
  const labels = panelLabelsFromRows(rows, o);
  const project = o.project || (store.state && store.state.name) || '';
  const date = o.date || new Date().toLocaleDateString(lang === 'en' ? 'en-GB' : 'pl-PL');
  const title = t('prod.labelsTitle');
  const esc = store.escapeHtml;
  const grid = labels.length
    ? '<div class="lbl-grid">' + labels.map(labelHTML).join('') + '</div>'
    : '<p class="lbl-empty">' + esc(t('prod.labelsEmpty')) + '</p>';
  const summary = labels.length ? ('<section class="lbl-sum"><h2>' + esc(t('prod.labelsSummary')) + '</h2>' +
    '<table><thead><tr><th>#</th><th>' + esc(t('prod.label.nr')) + '</th><th>' + esc(t('prod.label.name')) + '</th><th>' + esc(t('prod.label.dims')) + '</th><th>' + esc(t('prod.label.material')) + '</th><th>' + esc(t('prod.label.edges')) + '</th><th>' + esc(t('prod.label.qty')) + '</th><th>' + esc(t('prod.label.code')) + '</th></tr></thead><tbody>' +
    labels.map((l, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(l.nr) + '</td><td>' + esc(l.name) + '</td><td>' + esc(l.dimsText) + '</td><td>' + esc(l.material || '—') + '</td><td>' + esc(l.edges || '—') + '</td><td>' + esc(String(l.qty || 1)) + '</td><td>' + esc(l.code) + '</td></tr>').join('') +
    '</tbody></table></section>') : '';
  return '<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8"><title>' + esc(title) + (project ? ' — ' + esc(project) : '') + '</title><style>' + labelsDocumentCSS() + '</style></head><body>' +
    '<div class="lbl-toolbar no-print"><button type="button" onclick="window.print()">🖨 ' + esc(t('prod.printPdf')) + '</button><span>' + esc(title) + (project ? ' — ' + esc(project) : '') + ' · ' + esc(date) + ' · ' + labels.length + ' ' + esc(t('prod.pcs')) + '</span></div>' +
    grid + summary + '</body></html>';
}

export function panelLabelsHTML(scope, opts) {
  const o = Object.assign({ project: (store.state && store.state.name) || '' }, opts || {});
  return panelLabelsHTMLFromRows(computeBOM(scope).rows, o);
}

// ---------- raport produkcyjny: podsumowanie, tabela elementów, okleiny, okucia, rysunek ----------
function reportNum(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return v.toLocaleString(getLang() === 'en' ? 'en-GB' : 'pl-PL', { maximumFractionDigits: 2 });
}
function csvNum(n) {
  return String(Math.round((Number(n) || 0) * 100) / 100).replace('.', ',');
}

export function productionReportFromRows(rows, opts) {
  const o = opts || {};
  const list = rows || [];
  const labels = panelLabelsFromRows(list, o);
  const parts = labels.map((l) => ({
    nr: l.nr, name: l.name, kind: l.kind, furniture: l.furniture,
    w: l.w, h: l.h, t: l.t, dimsText: l.dimsText,
    material: l.material, grain: l.grain, edges: l.edges,
    sheetText: l.sheetText, holesCount: l.holesCount, code: l.code
  }));
  const area = parts.reduce((s, p) => s + (p.w * p.h) / 1000000, 0);
  const edgeBands = edgeBandListFromRows(list);
  const edgeMeters = edgeBands.reduce((s, e) => s + e.meters, 0);
  const runners = runnerListFromRows(list);
  const hardware = hardwareCatalogByTypeFromRows(list);
  const hardwareCount = hardware.reduce((s, g) => s + g.count, 0);
  const runnerPairs = runners.reduce((s, r) => s + r.count, 0);
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  return {
    project: o.project || '',
    date: o.date || new Date().toISOString().slice(0, 10),
    parts,
    labels,
    edgeBands,
    runners,
    hardware,
    totals: {
      parts: parts.length,
      area: round2(area),
      edgeMeters: round2(edgeMeters),
      hardware: hardwareCount,
      runners: runnerPairs
    },
    assemblySVG: assemblyExplodedSVGFromRows(list, { offset: 60 })
  };
}

export function productionReport(scope, opts) {
  const o = Object.assign({ project: (store.state && store.state.name) || '' }, opts || {});
  return productionReportFromRows(computeBOM(scope).rows, o);
}

export function productionReportHTMLFromRows(rows, opts) {
  const o = opts || {};
  const rep = productionReportFromRows(rows, o);
  const esc = store.escapeHtml;
  const lang = getLang();
  if (!rep.parts.length && !rep.edgeBands.length && !rep.hardware.length) return '<p class="hint">' + esc(t('prod.reportEmpty')) + '</p>';
  let html = '<div class="prod-report">';
  html += '<p class="prod-meta"><b>' + esc(t('prod.project')) + ':</b> ' + esc(rep.project || '—') + ' &nbsp;·&nbsp; <b>' + esc(t('prod.date')) + ':</b> ' + esc(rep.date) + '</p>';
  html += '<div class="prod-cards">';
  const cards = [
    [t('prod.sum.parts'), String(rep.totals.parts), ''],
    [t('prod.sum.area'), reportNum(rep.totals.area), ' m²'],
    [t('prod.sum.edge'), reportNum(rep.totals.edgeMeters), ' ' + t('prod.mb')],
    [t('prod.sum.hardware'), String(rep.totals.hardware), ' ' + t('prod.pcs')],
    [t('prod.sum.runners'), String(rep.totals.runners), ' ' + t('bom.pairs')]
  ];
  cards.forEach((c) => {
    html += '<div class="prod-card"><div class="prod-card-label">' + esc(c[0]) + '</div><div class="prod-card-value">' + esc(c[1]) + esc(c[2]) + '</div></div>';
  });
  html += '</div>';

  html += '<section class="prod-section" data-section="parts"><h3>' + esc(t('prod.partsTitle')) + '</h3>';
  if (!rep.parts.length) html += '<p>' + esc(t('prod.empty')) + '</p>';
  else {
    html += '<table class="bom prod-table"><thead><tr>' +
      '<th>' + esc(t('prod.col.nr')) + '</th><th>' + esc(t('prod.col.name')) + '</th><th>' + esc(t('prod.col.furniture')) + '</th>' +
      '<th>' + esc(t('prod.col.dims')) + '</th><th>' + esc(t('prod.col.material')) + '</th><th>' + esc(t('prod.col.edges')) + '</th>' +
      '<th>' + esc(t('prod.col.sheet')) + '</th><th>' + esc(t('prod.col.holes')) + '</th><th>' + esc(t('prod.col.code')) + '</th></tr></thead><tbody>';
    rep.parts.forEach((p) => {
      html += '<tr data-nr="' + esc(p.nr) + '"><td><b>' + esc(p.nr) + '</b></td><td>' + esc(p.name) + '</td><td>' + esc(p.furniture || '—') + '</td>' +
        '<td>' + esc(p.dimsText) + '</td><td>' + esc(p.material || '—') + '</td><td>' + esc(p.edges || '—') + '</td>' +
        '<td>' + esc(p.sheetText) + '</td><td>' + p.holesCount + '</td><td><code>' + esc(p.code) + '</code></td></tr>';
    });
    html += '</tbody></table>';
  }
  html += '</section>';

  html += '<section class="prod-section" data-section="edges"><h3>' + esc(t('prod.edgeTitle')) + '</h3>' + edgeBandHTMLFromRows(rows) + '</section>';
  if (rep.runners.length) html += '<section class="prod-section" data-section="runners"><h3>' + esc(t('prod.runnersTitle')) + '</h3>' + runnerListHTMLFromRows(rows) + '</section>';
  if (rep.hardware.length) {
    html += '<section class="prod-section" data-section="hardware"><h3>' + esc(t('prod.fittingsTitle')) + '</h3>' +
      '<table class="bom prod-table"><thead><tr><th>' + esc(t('prod.hwType')) + '</th><th>' + esc(t('prod.hwCount')) + '</th><th>' + esc(t('prod.hwPositions')) + '</th></tr></thead><tbody>';
    rep.hardware.forEach((g) => {
      const pos = g.items.slice(0, 12).map((it) => esc(it.nr) + ': ' + (Math.round((Number(it.x) || 0) * 10) / 10) + ', ' + (Math.round((Number(it.y) || 0) * 10) / 10)).join(' · ') + (g.items.length > 12 ? ' …' : '');
      html += '<tr><td>' + esc(holeTypeLabel(g.type, lang)) + '</td><td>' + g.count + '</td><td class="prod-pos">' + pos + '</td></tr>';
    });
    html += '</tbody></table></section>';
  }
  html += '<section class="prod-section" data-section="assembly"><h3>' + esc(t('prod.assemblyTitle')) + '</h3><div class="prod-drawing">' + rep.assemblySVG + '</div></section>';
  html += '</div>';
  return html;
}

export function productionReportHTML(scope, opts) {
  const o = Object.assign({ project: (store.state && store.state.name) || '' }, opts || {});
  return productionReportHTMLFromRows(computeBOM(scope).rows, o);
}

export function productionReportCSVFromRows(rows, opts) {
  const rep = productionReportFromRows(rows, opts);
  const L = [[t('prod.col.nr'), t('prod.col.name'), t('prod.col.furniture'), t('prod.col.dims'), t('prod.col.material'), t('prod.col.grain'), t('prod.col.edges'), t('prod.col.sheet'), t('prod.col.holes'), t('prod.col.code')].join(';')];
  rep.parts.forEach((p) => {
    L.push([p.nr, p.name, p.furniture, [Math.round(p.w), Math.round(p.h), Math.round(p.t)].join('x'), p.material, p.grain, p.edges, p.sheetText, p.holesCount, p.code]
      .map((v) => String(v == null ? '' : v).replace(/;/g, ',')).join(';'));
  });
  if (rep.edgeBands.length) {
    L.push('');
    L.push([t('prod.edgeColor'), t('prod.edgeThickness'), t('prod.edgeMeters'), t('prod.edgePcs')].join(';'));
    rep.edgeBands.forEach((e) => L.push([e.color, e.thickness + ' mm', csvNum(e.meters), e.count].join(';')));
  }
  return L.join('\n');
}

export function productionReportCSV(scope, opts) {
  const o = Object.assign({ project: (store.state && store.state.name) || '' }, opts || {});
  return productionReportCSVFromRows(computeBOM(scope).rows, o);
}
