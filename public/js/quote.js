// Wycena projektu (kalkulacja kosztów): pozycje materiałów, okuć i robocizny,
// marża, rabat, VAT oraz suma netto/brutto. Źródła: BOM (bom.js) + ceny (pricing.js).
import * as store from './store.js';
import * as bom from './bom.js';
import { t, getLang } from './i18n.js';
import { r2Zero as r2, qtyFmt, money, esc } from './util.js';

function num(n) { return String(r2(n).toFixed(2)).replace('.', ','); }

// S349: preferencja „Doliczaj robociznę” w localStorage (domyślnie włączona — jak dotychczas).
export const LABOR_STORAGE_KEY = 'stolarz_quote_labor';
export function isLaborOn() {
  try { return localStorage.getItem(LABOR_STORAGE_KEY) !== '0'; } catch (e) { return true; }
}
export function setLaborOn(on) {
  try { localStorage.setItem(LABOR_STORAGE_KEY, on ? '1' : '0'); } catch (e) {}
}

// Kwoty brutto per mebel (tylko kwota): udział kosztu bezpośredniego × współczynnik marży/rabatu/VAT.
// Wiersze + wspólne sumują się co do grosza do sumy brutto wyceny.
function buildPerFurniture(scope, p, tt) {
  let fb;
  try { fb = bom.furnitureBreakdown(scope, p); } catch (e) { fb = { rows: [], common: 0 }; }
  const direct = Number(p.direct) || 0;
  const gross = Number(tt.gross) || 0;
  const factor = direct > 0 ? gross / direct : 0;
  const entries = (fb.rows || []).map((r) => ({
    id: r.id,
    name: r.name,
    common: false,
    cents: Math.round((Number(r.direct) || 0) * factor * 100)
  }));
  const commonDirect = Number(fb.common) || 0;
  const commonCents = Math.round(commonDirect * factor * 100);
  const showCommon = commonDirect > 1e-6 || commonCents !== 0;
  if (showCommon) entries.push({ id: null, name: t('quote.perFurniture.common'), common: true, cents: commonCents });
  const totalCents = Math.round(gross * 100);
  const sumCents = entries.reduce((s, e) => s + e.cents, 0);
  const delta = totalCents - sumCents;
  if (delta && entries.length) {
    // Różnica zaokrągleń (grosz) — korygujemy największą pozycję, żeby suma się zgadzała.
    let idx = 0;
    for (let i = 1; i < entries.length; i++) if (entries[i].cents > entries[idx].cents) idx = i;
    entries[idx].cents += delta;
  }
  const rows = entries.filter((e) => !e.common).map((e) => ({ id: e.id, name: e.name, gross: r2(e.cents / 100) }));
  const commonEntry = entries.find((e) => e.common);
  return {
    rows,
    common: commonEntry ? r2(commonEntry.cents / 100) : 0,
    hasCommon: !!commonEntry,
    total: r2(gross)
  };
}

// Kompletna wycena projektu: pozycje wg BOM + podsumowanie (marża / rabat / VAT).
// S349: opts.labor === false → wycena bez robocizny (DIY).
export function computeQuote(scope, opts) {
  const o = opts || {};
  const laborOn = o.labor !== false;
  const p = bom.pricingTotals(scope, { labor: laborOn });
  const matItems = (p.matItems || []).map((it) => ({
    name: it.name + ' ' + it.thickness + ' mm',
    qty: r2(it.qty),
    unit: it.unit || t('shop.unit.m2'),
    unitPrice: r2(it.unitPrice),
    amount: r2(it.amount)
  }));
  const fitItems = (p.fitItems || []).map((it) => ({
    name: it.name,
    qty: r2(it.qty),
    unit: it.unit,
    unitPrice: r2(it.unitPrice),
    amount: r2(it.amount)
  }));
  const laborItems = (p.laborItems || []).map((it) => ({
    name: t('price.labor.' + it.key),
    qty: r2(it.qty),
    unit: it.key === 'edge' ? 'mb' : (it.key === 'cut' ? t('shop.unit.sheet') : t('shop.unit.pcs')),
    unitPrice: r2(it.rate),
    amount: r2(it.amount),
    hours: r2(it.hours)
  }));
  const sections = [
    { id: 'materials', label: t('quote.group.materials'), items: matItems, total: r2(p.matCost) },
    { id: 'fittings', label: t('quote.group.fittings'), items: fitItems, total: r2(p.fittingCost) },
    { id: 'labor', label: t('quote.group.labor'), items: laborItems, total: r2(p.laborCost), hours: r2(p.hours) }
  ].filter((s) => s.items.length > 0 || s.total > 0);
  const totals = {
    direct: r2(p.direct),
    marginPct: p.marginPct,
    margin: r2(p.margin),
    netBeforeDiscount: r2(p.netBeforeDiscount),
    discountPct: p.discountPct,
    discount: r2(p.discount),
    net: r2(p.net),
    vatPct: p.vatPct,
    vat: r2(p.vat),
    gross: r2(p.gross),
    hours: r2(p.hours),
    panelCount: p.panelCount,
    sheets: p.sheets,
    holes: p.holes
  };
  const perFurniture = buildPerFurniture(scope, p, totals);
  return { sections, totals, perFurniture, laborOn, hasItems: sections.length > 0 && (p.panelCount > 0 || p.matCost > 0 || p.fittingCost > 0) };
}

function itemRow(it) {
  const sub = it.hours ? ' <span class="quote-sub">(' + qtyFmt(it.hours) + ' h)</span>' : '';
  return '<tr>' +
    '<td class="quote-name">' + esc(it.name) + sub + '</td>' +
    '<td class="quote-num">' + esc(qtyFmt(it.qty)) + '</td>' +
    '<td class="quote-unit">' + esc(it.unit) + '</td>' +
    '<td class="quote-num">' + esc(money(it.unitPrice)) + '</td>' +
    '<td class="quote-num"><b>' + esc(money(it.amount)) + '</b></td></tr>';
}

function perFurnitureHtml(pf) {
  if (!pf) return '';
  const lines = (pf.rows || []).map((r) => ({ id: r.id, name: r.name, gross: r.gross, common: false }));
  if (pf.hasCommon) lines.push({ id: null, name: t('quote.perFurniture.common'), gross: pf.common, common: true });
  if (!lines.length) return '';
  let html = '<section class="quote-section quote-per-furniture" data-section="per-furniture">';
  html += '<div class="quote-section-head"><h3 class="quote-section-title">' + esc(t('quote.perFurniture.title')) + '</h3>' +
    '<span class="quote-section-total">' + esc(money(pf.total)) + '</span></div>';
  html += '<table class="quote-table quote-furniture-table"><thead><tr>' +
    '<th>' + esc(t('quote.perFurniture.item')) + '</th>' +
    '<th class="quote-num">' + esc(t('quote.perFurniture.amount')) + '</th>' +
    '</tr></thead><tbody>';
  lines.forEach((ln) => {
    const attrs = ln.common ? ' class="quote-common" data-common="1"' : (' data-furniture-id="' + esc(ln.id) + '"');
    html += '<tr' + attrs + '><td class="quote-name">' + esc(ln.name) + '</td>' +
      '<td class="quote-num"><b>' + esc(money(ln.gross)) + '</b></td></tr>';
  });
  html += '</tbody><tfoot><tr class="quote-subtotal"><td>' + esc(t('quote.perFurniture.total')) + '</td>' +
    '<td class="quote-num"><b>' + esc(money(pf.total)) + '</b></td></tr></tfoot></table></section>';
  return html;
}

function sectionHtml(sec) {
  let html = '<section class="quote-section" data-section="' + esc(sec.id) + '">';
  html += '<div class="quote-section-head"><h3 class="quote-section-title">' + esc(sec.label) + '</h3>' +
    '<span class="quote-section-total">' + esc(money(sec.total)) + '</span></div>';
  html += '<table class="quote-table"><thead><tr>' +
    '<th>' + esc(t('quote.col.item')) + '</th>' +
    '<th class="quote-num">' + esc(t('quote.col.qty')) + '</th>' +
    '<th>' + esc(t('quote.col.unit')) + '</th>' +
    '<th class="quote-num">' + esc(t('quote.col.price')) + '</th>' +
    '<th class="quote-num">' + esc(t('quote.col.amount')) + '</th>' +
    '</tr></thead><tbody>';
  sec.items.forEach((it) => { html += itemRow(it); });
  html += '</tbody><tfoot><tr class="quote-subtotal"><td colspan="4">' + esc(t('quote.sum.subtotal')) + ' — ' + esc(sec.label) + '</td>' +
    '<td class="quote-num"><b>' + esc(money(sec.total)) + '</b></td></tr></tfoot></table></section>';
  return html;
}

export function quoteHTML(scope, opts) {
  const q = computeQuote(scope, opts);
  if (!q.hasItems) return '<p class="quote-empty">' + esc(t('quote.empty')) + '</p>';
  const name = (store.state && store.state.name) || t('quote.project');
  const date = new Date().toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'pl-PL');
  const tt = q.totals;
  let html = '<div class="quote-wrap">';
  html += '<p class="quote-hint">' + esc(t(q.laborOn ? 'quote.hint' : 'quote.hintNoLabor')) + '</p>';
  html += '<div class="quote-meta">' +
    '<span><b>' + esc(t('offer.project')) + ':</b> ' + esc(name) + '</span>' +
    '<span><b>' + esc(t('offer.date')) + ':</b> ' + esc(date) + '</span>' +
    (q.laborOn ? '<span><b>' + esc(t('quote.meta.hours')) + ':</b> ' + esc(qtyFmt(tt.hours)) + ' h</span>' : '') +
    '<span><b>' + esc(t('quote.meta.items')) + ':</b> ' + esc(String(tt.panelCount)) + '</span>' +
    '</div>';
  html += '<div class="quote-items">' + q.sections.map(sectionHtml).join('') + perFurnitureHtml(q.perFurniture) + '</div>';
  html += '<div class="quote-summary">';
  html += '<div class="quote-card"><div class="quote-card-label">' + esc(t('price.direct')) + '</div>' +
    '<div class="quote-card-value">' + esc(money(tt.direct)) + '</div></div>';
  html += '<div class="quote-card"><div class="quote-card-label">' + esc(t('price.margin')) + ' (' + esc(String(tt.marginPct)) + '%)</div>' +
    '<div class="quote-card-value quote-plus">+' + esc(money(tt.margin)) + '</div></div>';
  if (tt.discountPct > 0) {
    html += '<div class="quote-card"><div class="quote-card-label">' + esc(t('quote.sum.netBeforeDiscount')) + '</div>' +
      '<div class="quote-card-value">' + esc(money(tt.netBeforeDiscount)) + '</div></div>';
    html += '<div class="quote-card"><div class="quote-card-label">' + esc(t('price.discount')) + ' (' + esc(String(tt.discountPct)) + '%)</div>' +
      '<div class="quote-card-value quote-minus">−' + esc(money(tt.discount)) + '</div></div>';
  }
  html += '<div class="quote-card"><div class="quote-card-label">' + esc(t('price.net')) + '</div>' +
    '<div class="quote-card-value">' + esc(money(tt.net)) + '</div></div>';
  html += '<div class="quote-card"><div class="quote-card-label">' + esc(t('price.vat')) + ' (' + esc(String(tt.vatPct)) + '%)</div>' +
    '<div class="quote-card-value">' + esc(money(tt.vat)) + '</div></div>';
  html += '<div class="quote-card quote-total"><div class="quote-card-label">' + esc(t('quote.sum.gross')) + '</div>' +
    '<div class="quote-card-value">' + esc(money(tt.gross)) + '</div></div>';
  html += '</div>';
  // Pasek z sumą brutto — zawsze widoczny na dole przewijanej wyceny (czytelny dla każdego).
  html += '<div class="quote-bar"><span class="quote-bar-label">' + esc(t('quote.sum.gross')) + '</span>' +
    '<span class="quote-bar-value">' + esc(money(tt.gross)) + '</span></div>';
  html += '</div>';
  return html;
}

export function quoteCSV(scope, opts) {
  const q = computeQuote(scope, opts);
  const L = [t('quote.col.section') + ';' + t('quote.col.item') + ';' + t('quote.col.qty') + ';' + t('quote.col.unit') + ';' + t('quote.col.price') + ';' + t('quote.col.amount')];
  q.sections.forEach((sec) => {
    sec.items.forEach((it) => {
      const nm = it.hours ? it.name + ' (' + r2(it.hours) + ' h)' : it.name;
      L.push([sec.label, nm, num(it.qty), it.unit, num(it.unitPrice), num(it.amount)].map((v) => String(v).replace(/;/g, ',')).join(';'));
    });
    L.push([sec.label, t('quote.sum.subtotal'), '', '', '', num(sec.total)].join(';'));
  });
  const pf = q.perFurniture;
  if (pf) {
    const cell = (v) => String(v == null ? '' : v).replace(/;/g, ',');
    L.push('');
    L.push(t('quote.perFurniture.title') + ';' + t('quote.perFurniture.amount'));
    (pf.rows || []).forEach((r) => L.push(cell(r.name) + ';' + num(r.gross)));
    if (pf.hasCommon) L.push(cell(t('quote.perFurniture.common')) + ';' + num(pf.common));
    L.push(cell(t('quote.perFurniture.total')) + ';' + num(pf.total));
  }
  const tt = q.totals;
  L.push('');
  L.push(t('quote.csv.summary') + ';' + t('quote.col.amount'));
  L.push(t('price.direct') + ';' + num(tt.direct));
  L.push(t('price.margin') + ' ' + tt.marginPct + '%;' + num(tt.margin));
  if (tt.discountPct > 0) {
    L.push(t('quote.sum.netBeforeDiscount') + ';' + num(tt.netBeforeDiscount));
    L.push(t('price.discount') + ' ' + tt.discountPct + '%;' + num(-tt.discount));
  }
  L.push(t('price.net') + ';' + num(tt.net));
  L.push(t('price.vat') + ' ' + tt.vatPct + '%;' + num(tt.vat));
  L.push(t('price.gross') + ';' + num(tt.gross));
  if (q.laborOn) {
    L.push('');
    L.push(t('quote.meta.hours') + ';' + num(tt.hours) + ' h');
  }
  return L.join('\n');
}
