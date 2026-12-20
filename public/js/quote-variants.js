// Warianty A/B wyceny — zapis snapshotu wyceny (materiały, okucia, robocizna, marża,
// rabat, VAT, liczba płyt) w localStorage i tabelaryczne porównanie dwóch wariantów.
import * as store from './store.js';
import * as quote from './quote.js';
import { t, getLang } from './i18n.js';

export const STORAGE_KEY = 'stolarz_quote_variants_v1';
export const MAX_VARIANTS = 8;

function r2(n) { const v = Math.round((Number(n) || 0) * 100) / 100; return Object.is(v, -0) ? 0 : v; }
function getStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
  } catch (e) {}
  return null;
}
function esc(s) { return store.escapeHtml ? store.escapeHtml(String(s == null ? '' : s)) : String(s == null ? '' : s); }
function money(n) {
  const cur = t('quote.currency');
  return r2(n).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + cur;
}
function qtyFmt(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('pl-PL', { maximumFractionDigits: 2 }); }

export function variantLetter(i) {
  const n = Math.max(0, Math.floor(Number(i) || 0));
  return String.fromCharCode(65 + (n % 26));
}

function normalizeList(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v) => v && typeof v === 'object' && v.id && v.totals && typeof v.totals === 'object');
}

export function listVariants() {
  const st = getStorage();
  if (!st) return [];
  try {
    const raw = JSON.parse(st.getItem(STORAGE_KEY) || '[]');
    return normalizeList(raw);
  } catch (e) {
    return [];
  }
}

function writeList(list) {
  const st = getStorage();
  if (!st) return false;
  try { st.setItem(STORAGE_KEY, JSON.stringify(normalizeList(list))); return true; } catch (e) { return false; }
}

// Snapshot bieżącej wyceny: kwoty materiałów/okuć/robocizny, marża, rabat, VAT, brutto,
// liczba arkuszy płyt i elementów + pozycje materiałów i robocizny (do porównania BOM).
export function captureVariant(label, scope) {
  const q = quote.computeQuote(scope);
  const sec = (id) => q.sections.find((s) => s.id === id) || { items: [], total: 0 };
  const mats = sec('materials');
  const fits = sec('fittings');
  const lab = sec('labor');
  const tt = q.totals || {};
  const list = listVariants();
  const name = label || ((t('variants.namePrefix') || 'Wariant') + ' ' + variantLetter(list.length));
  return {
    id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: String(name),
    createdAt: Date.now(),
    project: (store.state && store.state.name) || '',
    materials: r2(mats.total),
    fittings: r2(fits.total),
    labor: r2(lab.total),
    totals: {
      direct: r2(tt.direct), marginPct: Number(tt.marginPct) || 0, margin: r2(tt.margin),
      netBeforeDiscount: r2(tt.netBeforeDiscount), discountPct: Number(tt.discountPct) || 0, discount: r2(tt.discount),
      net: r2(tt.net), vatPct: Number(tt.vatPct) || 0, vat: r2(tt.vat), gross: r2(tt.gross),
      hours: r2(tt.hours), panelCount: Number(tt.panelCount) || 0, sheets: Number(tt.sheets) || 0
    },
    settings: {
      marginPct: Number(tt.marginPct) || 0,
      discountPct: Number(tt.discountPct) || 0,
      vatPct: Number(tt.vatPct) || 0
    },
    items: {
      materials: (mats.items || []).map((it) => ({ name: it.name, qty: r2(it.qty), unit: it.unit || '', unitPrice: r2(it.unitPrice), amount: r2(it.amount) })),
      fittings: (fits.items || []).map((it) => ({ name: it.name, qty: r2(it.qty), unit: it.unit || '', unitPrice: r2(it.unitPrice), amount: r2(it.amount) })),
      labor: (lab.items || []).map((it) => ({ name: it.name, qty: r2(it.qty), unit: it.unit || '', unitPrice: r2(it.unitPrice), amount: r2(it.amount), hours: r2(it.hours) }))
    }
  };
}

export function saveVariant(label, scope) {
  const list = listVariants();
  const v = captureVariant(label, scope);
  list.push(v);
  while (list.length > MAX_VARIANTS) list.shift();
  writeList(list);
  return v;
}

export function removeVariant(id) {
  const list = listVariants().filter((v) => v.id !== id);
  writeList(list);
  return list;
}

export function clearVariants() { writeList([]); }

const COMPARE_KEYS = ['materials', 'fittings', 'labor', 'direct', 'margin', 'net', 'vat', 'gross', 'sheets', 'panelCount', 'hours'];

function valueOf(v, key) {
  if (!v) return 0;
  if (key === 'materials' || key === 'fittings' || key === 'labor') return Number(v[key]) || 0;
  return Number(v.totals && v.totals[key]) || 0;
}

// Porównanie dwóch wariantów (obiekty lub id): wartości A/B i różnica B − A.
export function compareVariants(aOrId, bOrId) {
  const list = listVariants();
  const resolve = (x) => (typeof x === 'string' ? list.find((v) => v.id === x) : x);
  const a = resolve(aOrId), b = resolve(bOrId);
  if (!a || !b) return null;
  const rows = {};
  COMPARE_KEYS.forEach((key) => {
    const av = valueOf(a, key), bv = valueOf(b, key);
    rows[key] = { a: av, b: bv, delta: key === 'panelCount' || key === 'sheets' ? (bv - av) : r2(bv - av) };
  });
  return { a, b, rows };
}

const ROWS = [
  ['materials', 'variants.row.materials', 'money'],
  ['fittings', 'variants.row.fittings', 'money'],
  ['labor', 'variants.row.labor', 'money'],
  ['direct', 'variants.row.direct', 'money'],
  ['margin', 'variants.row.margin', 'money'],
  ['net', 'variants.row.net', 'money'],
  ['vat', 'variants.row.vat', 'money'],
  ['gross', 'variants.row.gross', 'money'],
  ['sheets', 'variants.row.sheets', 'int'],
  ['panelCount', 'variants.row.panelCount', 'int'],
  ['hours', 'variants.row.hours', 'num']
];

function fmtVal(v, kind) {
  if (kind === 'money') return money(v);
  if (kind === 'int') return String(Math.round(Number(v) || 0));
  return qtyFmt(v);
}
function fmtDelta(d, kind) {
  const n = Number(d) || 0;
  const sign = n > 0 ? '+' : (n < 0 ? '−' : '');
  if (kind === 'money') return sign ? sign + money(Math.abs(n)) : money(0);
  if (kind === 'int') return (n > 0 ? '+' : '') + Math.round(n);
  return (n > 0 ? '+' : '') + qtyFmt(n);
}
function fmtDate(ts) {
  try {
    return new Date(Number(ts) || Date.now()).toLocaleString(getLang() === 'en' ? 'en-GB' : 'pl-PL', { dateStyle: 'short', timeStyle: 'short' });
  } catch (e) { return ''; }
}

// HTML panelu wariantów: lista zapisanych, wybór A/B i tabela różnic (przyjazna dla każdego).
export function variantsHTML(aId, bId) {
  const list = listVariants();
  if (!list.length) return '<p class="hint">' + esc(t('variants.empty')) + '</p>';
  let html = '<div class="quote-variants-box">';
  html += '<h3 class="quote-section-title">' + esc(t('variants.title')) + '</h3>';
  html += '<p class="hint">' + esc(t('variants.hint')) + '</p>';
  html += '<ul class="variant-list">';
  list.forEach((v) => {
    html += '<li class="variant-item"><b>' + esc(v.name) + '</b> — ' + esc(fmtDate(v.createdAt)) + ' — <b>' + esc(money(v.totals.gross)) + '</b> ' +
      '<button type="button" class="variant-del" data-id="' + esc(v.id) + '">' + esc(t('variants.del')) + '</button></li>';
  });
  html += '</ul>';
  if (list.length < 2) {
    html += '<p class="hint">' + esc(t('variants.one')) + '</p></div>';
    return html;
  }
  let idA = (aId && list.some((v) => v.id === aId)) ? aId : list[list.length - 2].id;
  let idB = (bId && list.some((v) => v.id === bId)) ? bId : list[list.length - 1].id;
  if (idA === idB) idA = list.find((v) => v.id !== idB).id;
  const cmp = compareVariants(idA, idB);
  const selectHtml = (id, cls) => '<select class="variant-select ' + cls + '" id="' + cls + '">' +
    list.map((v) => '<option value="' + esc(v.id) + '"' + (v.id === id ? ' selected' : '') + '>' + esc(v.name) + ' — ' + esc(fmtDate(v.createdAt)) + ' — ' + esc(money(v.totals.gross)) + '</option>').join('') + '</select>';
  html += '<div class="variant-pickers">' +
    '<label class="variant-pick"><span>' + esc(t('variants.col.a')) + '</span> ' + selectHtml(idA, 'variant-a-select') + '</label>' +
    '<label class="variant-pick"><span>' + esc(t('variants.col.b')) + '</span> ' + selectHtml(idB, 'variant-b-select') + '</label>' +
    '</div>';
  html += '<table class="bom variant-table"><thead><tr>' +
    '<th>' + esc(t('variants.col.item')) + '</th>' +
    '<th style="text-align:right">' + esc(t('variants.col.a')) + '</th>' +
    '<th style="text-align:right">' + esc(t('variants.col.b')) + '</th>' +
    '<th style="text-align:right">' + esc(t('variants.col.delta')) + '</th></tr></thead><tbody>';
  ROWS.forEach(([key, labelKey, kind]) => {
    const r = cmp.rows[key];
    html += '<tr data-row="' + key + '"><td>' + esc(t(labelKey)) + '</td>' +
      '<td style="text-align:right">' + esc(fmtVal(r.a, kind)) + '</td>' +
      '<td style="text-align:right">' + esc(fmtVal(r.b, kind)) + '</td>' +
      '<td style="text-align:right"><b>' + esc(fmtDelta(r.delta, kind)) + '</b></td></tr>';
  });
  html += '</tbody></table>';
  html += '<p class="hint">' + esc(t('variants.settings')) + ': ' +
    esc(t('quote.margin')) + ' ' + esc(String(cmp.a.settings.marginPct)) + '% / ' + esc(String(cmp.b.settings.marginPct)) + '% · ' +
    esc(t('quote.discount')) + ' ' + esc(String(cmp.a.settings.discountPct)) + '% / ' + esc(String(cmp.b.settings.discountPct)) + '% · ' +
    esc(t('quote.vat')) + ' ' + esc(String(cmp.a.settings.vatPct)) + '% / ' + esc(String(cmp.b.settings.vatPct)) + '%</p>';
  html += '</div>';
  return html;
}
