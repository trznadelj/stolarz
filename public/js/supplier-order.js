// S482: JEDNO „Zamówienie do hurtowni” — łączy płyty (Nr/Kod, wymiary, materiał, okleina kolor+szerokość taśmy, usłojenie),
// okucia (SKU + ilości) i pełną listę zakupów pod jednym nagłówkiem (nr zamówienia, data, projekt).
// HTML do druku + CSV; nie zastępuje istniejących eksportów (BOM, rozkrój, etykiety, lista zakupów).
import * as store from './store.js';
import * as bom from './bom.js';
import * as shopping from './shopping.js';
import { t, getLang } from './i18n.js';

const SLUG_RE = /[^0-9A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż]+/g;

function parseOrderDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v).trim());
  if (m) { const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])); return isNaN(d.getTime()) ? null : d; }
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}
function isoOf(d) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function displayDate(d) {
  return d.toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'pl-PL');
}
function money(n) {
  return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' zł';
}
function csvNum(n) { return String(Math.round((Number(n) || 0) * 100) / 100).replace('.', ','); }
function csvCell(v) { return String(v == null ? '' : v).replace(/;/g, ',').replace(/\r?\n/g, ' '); }

// S482: numer zamówienia = projekt + data (ZAM-RRRRMMDD-Projekt).
export function supplierOrderNumber(projectName, date) {
  const d = parseOrderDate(date) || new Date();
  const slug = String(projectName || '').trim().replace(SLUG_RE, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'Projekt';
  return 'ZAM-' + isoOf(d).replace(/-/g, '') + '-' + slug;
}

// Jeden nagłówek dokumentu: nr zamówienia, data, projekt.
export function supplierHeader(scope, opts) {
  const o = opts || {};
  const d = parseOrderDate(o.date) || new Date();
  const project = (o.project != null && String(o.project).trim()) ? String(o.project).trim() : ((store.state && store.state.name) || 'Projekt');
  const number = (o.number != null && String(o.number).trim()) ? String(o.number).trim() : supplierOrderNumber(project, d);
  return { number, date: displayDate(d), dateIso: isoOf(d), project };
}

const isBoardRow = (r) => !!r && Number(r.w) > 0 && Number(r.h) > 0 && r.part !== 'agd' && r.part !== 'install' && r.elType !== 'appliance' && r.elType !== 'model';

// Płyty: zgrupowane formatki ×N z pełnym rozwinięciem Nr/Kod (panel-ids), wymiarami, okleiną (kolor+szerokość taśmy) i usłojeniem.
export function supplierBoards(scope, opts) {
  const o = opts || {};
  const b = bom.computeBOM(scope);
  const raw = (b.rows || []).filter(isBoardRow);
  const rows = o.grouped === false ? raw : bom.groupRows(raw);
  return rows.map((r) => {
    const items = (Array.isArray(r.items) && r.items.length)
      ? r.items.map((it) => ({ nr: it.nr || '', code: it.code || '', elId: it.elId || '', name: it.name || '' }))
      : [{ nr: r.nr || '', code: r.code || '', elId: r.elId || '', name: r.name || '' }];
    const nrs = (Array.isArray(r.nrs) && r.nrs.length) ? r.nrs.slice() : items.map((it) => it.nr).filter(Boolean);
    const codes = (Array.isArray(r.codes) && r.codes.length) ? r.codes.slice() : items.map((it) => it.code).filter(Boolean);
    const elIds = (Array.isArray(r.elIds) && r.elIds.length) ? r.elIds.slice() : (r.elId ? [r.elId] : items.map((it) => it.elId).filter(Boolean));
    return {
      nr: nrs.join(', '), code: codes.join(', '), nrs, codes, elIds, items,
      name: r.name || '', kind: r.kind || '', furniture: r.furniture || '',
      qty: Number(r.qty) > 0 ? Number(r.qty) : 1,
      w: r.w, h: r.h, t: r.t, mat: r.mat || '', grain: r.grain || '',
      edges: r.edges || '', edgeColor: r.edgeColor || '', edgeWidth: r.edgeWidth || ''
    };
  });
}

// Okucia z BOM/listy zakupów — SKU + ilości (zawiasy, prowadnice, uchwyty, łączniki, zawieszenia itd.).
export function supplierFittings(scope, opts) {
  const sh = shopping.computeShopping(scope, opts);
  const grp = (sh.groups || []).find((g) => g && g.id === 'fittings');
  return (grp ? grp.items : []).map((it) => ({
    name: it.name || '', sku: it.sku || '', qty: it.qty, unit: it.unit || '',
    unitPrice: it.unitPrice, total: it.total, note: it.note || ''
  }));
}

export function supplierShopping(scope, opts) {
  return shopping.computeShopping(scope, opts);
}

export function supplierData(scope, opts) {
  return {
    header: supplierHeader(scope, opts),
    boards: supplierBoards(scope, opts),
    fittings: supplierFittings(scope, opts),
    shopping: supplierShopping(scope, opts)
  };
}

// Eksport HTML (do druku / PDF) — jeden nagłówek + sekcje: Płyty, Okucia, Lista zakupów.
export function supplierOrderHTML(scope, opts) {
  const o = opts || {};
  const d = supplierData(scope, o);
  const esc = store.escapeHtml;
  const lang = getLang() === 'en' ? 'en' : 'pl';
  let html = '<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8"><title>' + esc(t('supplier.title')) + ' — ' + esc(d.header.project) + '</title>';
  html += '<style>body{font-family:Arial,Helvetica,sans-serif;color:#222;margin:30px;max-width:960px}h1{font-size:21px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 8px;border-bottom:1px solid #ccc;padding-bottom:4px}h3{font-size:13px;margin:14px 0 4px}.meta{font-size:12px;color:#555;margin-bottom:4px}.meta b{color:#222}table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:8px}th,td{padding:3px 5px;border-bottom:1px solid #e3e3e3;text-align:left;vertical-align:top}th{background:#f4f4f4;font-weight:bold}.r{text-align:right}.c{text-align:center}.code{font-family:Consolas,monospace;font-size:10px;color:#444}.sku{font-family:Consolas,monospace;font-size:10px}.tot td{font-weight:bold;border-top:2px solid #333}.foot{margin-top:24px;color:#777;font-size:10px}.empty{color:#777;font-size:12px}.doc-head{border-bottom:2px solid #222;padding-bottom:8px;margin-bottom:12px}</style></head><body>';
  html += '<div class="doc-head"><h1>' + esc(t('supplier.title')) + '</h1>';
  html += '<div class="meta" data-order-number="' + esc(d.header.number) + '"><b>' + esc(t('supplier.number')) + ':</b> ' + esc(d.header.number) + ' &nbsp;|&nbsp; <b>' + esc(t('supplier.date')) + ':</b> ' + esc(d.header.date) + ' &nbsp;|&nbsp; <b>' + esc(t('supplier.project')) + ':</b> ' + esc(d.header.project) + '</div></div>';

  // 1) PŁYTY
  html += '<h2>' + esc(t('supplier.boards')) + ' <small>(' + d.boards.length + ')</small></h2>';
  if (!d.boards.length) html += '<p class="empty">' + esc(t('supplier.empty')) + '</p>';
  else {
    html += '<table class="boards"><thead><tr>' +
      '<th>' + esc(t('supplier.col.nr')) + '</th><th>' + esc(t('supplier.col.code')) + '</th><th>' + esc(t('supplier.col.name')) + '</th>' +
      '<th>' + esc(t('supplier.col.dims')) + '</th><th>' + esc(t('supplier.col.material')) + '</th><th>' + esc(t('supplier.col.grain')) + '</th>' +
      '<th>' + esc(t('supplier.col.edging')) + '</th><th class="c">' + esc(t('supplier.col.qty')) + '</th></tr></thead><tbody>';
    d.boards.forEach((r) => {
      const nrsHtml = r.items.map((it) => esc(it.nr)).join('<br>');
      const codesHtml = r.items.map((it) => esc(it.code)).join('<br>');
      const edging = esc(r.edges || '—') + (r.edgeColor ? ' · ' + esc(r.edgeColor) + ' ' + esc(String(r.edgeWidth)) + ' mm' : '');
      html += '<tr data-nr="' + esc(r.nr) + '" data-code="' + esc(r.code) + '" data-el-ids="' + esc(r.elIds.join(',')) + '">' +
        '<td class="nr">' + nrsHtml + '</td>' +
        '<td class="code">' + codesHtml + '</td>' +
        '<td>' + esc(r.name) + (r.furniture && r.furniture !== '—' ? '<br><small>' + esc(r.furniture) + '</small>' : '') + '</td>' +
        '<td>' + esc(String(r.w)) + ' × ' + esc(String(r.h)) + ' × ' + esc(String(r.t)) + '</td>' +
        '<td>' + esc(r.mat) + '</td>' +
        '<td>' + esc(r.grain || '—') + '</td>' +
        '<td>' + edging + '</td>' +
        '<td class="c">×' + esc(String(r.qty)) + '</td></tr>';
    });
    html += '</tbody></table>';
  }

  // 2) OKUCIA (SKU + ilości)
  html += '<h2>' + esc(t('supplier.fittings')) + ' <small>(' + d.fittings.length + ')</small></h2>';
  if (!d.fittings.length) html += '<p class="empty">' + esc(t('supplier.noFittings')) + '</p>';
  else {
    html += '<table class="fittings"><thead><tr><th>' + esc(t('supplier.col.name')) + '</th><th>' + esc(t('supplier.col.sku')) + '</th>' +
      '<th class="c">' + esc(t('supplier.col.qty')) + '</th><th>' + esc(t('supplier.col.unit')) + '</th>' +
      '<th class="r">' + esc(t('supplier.col.unitPrice')) + '</th><th class="r">' + esc(t('supplier.col.total')) + '</th></tr></thead><tbody>';
    d.fittings.forEach((f) => {
      html += '<tr><td>' + esc(f.name) + '</td><td><span class="sku">' + esc(f.sku || '—') + '</span></td>' +
        '<td class="c">' + esc(String(f.qty)) + '</td><td>' + esc(f.unit) + '</td>' +
        '<td class="r">' + esc(money(f.unitPrice)) + '</td><td class="r">' + esc(money(f.total)) + '</td></tr>';
    });
    html += '</tbody></table>';
  }

  // 3) LISTA ZAKUPÓW (pełna, z cenami i sumami)
  html += '<h2>' + esc(t('supplier.shopping')) + '</h2>';
  const sh = d.shopping;
  if (!sh.groups || !sh.groups.length) html += '<p class="empty">' + esc(t('supplier.empty')) + '</p>';
  else {
    sh.groups.forEach((g) => {
      html += '<h3>' + esc(g.label) + '</h3><table class="shop"><thead><tr><th>' + esc(t('supplier.col.item')) + '</th><th>' + esc(t('supplier.col.sku')) + '</th>' +
        '<th class="c">' + esc(t('supplier.col.qty')) + '</th><th>' + esc(t('supplier.col.unit')) + '</th>' +
        '<th class="r">' + esc(t('supplier.col.unitPrice')) + '</th><th class="r">' + esc(t('supplier.col.total')) + '</th></tr></thead><tbody>';
      g.items.forEach((it) => {
        html += '<tr><td>' + esc(it.name) + (it.note ? '<br><small>' + esc(it.note) + '</small>' : '') + '</td>' +
          '<td><span class="sku">' + esc(it.sku || '—') + '</span></td>' +
          '<td class="c">' + esc(String(it.qty)) + '</td><td>' + esc(it.unit) + '</td>' +
          '<td class="r">' + esc(money(it.unitPrice)) + '</td><td class="r">' + esc(money(it.total)) + '</td></tr>';
      });
      html += '</tbody></table>';
    });
    html += '<table class="totals"><tbody>' +
      '<tr><td>' + esc(t('supplier.total.net')) + '</td><td class="r">' + esc(money(sh.totals.net)) + '</td></tr>' +
      '<tr><td>' + esc(t('supplier.total.vat')) + ' (' + esc(String(sh.totals.vatPct)) + '%)</td><td class="r">' + esc(money(sh.totals.vat)) + '</td></tr>' +
      '<tr class="tot"><td>' + esc(t('supplier.total.gross')) + '</td><td class="r">' + esc(money(sh.totals.gross)) + '</td></tr>' +
      '</tbody></table>';
  }
  html += '<div class="foot">' + esc(t('supplier.foot')) + '</div></body></html>';
  return html;
}

// Eksport CSV — jeden nagłówek (nr/data/projekt) + sekcje Płyty / Okucia / Lista zakupów.
export function supplierOrderCSV(scope, opts) {
  const o = opts || {};
  const d = supplierData(scope, o);
  const L = [];
  L.push([t('supplier.title'), d.header.number, t('supplier.date'), d.header.date, t('supplier.project'), d.header.project].map(csvCell).join(';'));
  L.push('');
  L.push('Nr;Kod;Nazwa;Mebel;Szerokosc;Wysokosc;Grubosc;Material;Uslojenie;Okleina;Okleina_kolor;Okleina_szerokosc_mm;Ilosc;ElIds;Kody');
  d.boards.forEach((r) => {
    L.push([r.nr, r.code, r.name, r.furniture, r.w, r.h, r.t, r.mat, r.grain, r.edges, r.edgeColor, r.edgeWidth || '', r.qty, r.elIds.join(', '), r.codes.join(', ')].map(csvCell).join(';'));
  });
  L.push('');
  L.push('Okucia;Nazwa;SKU;Ilosc;Jednostka;Cena jedn. netto;Suma netto');
  d.fittings.forEach((f) => {
    L.push(['Okucia', f.name, f.sku, csvNum(f.qty), f.unit, csvNum(f.unitPrice), csvNum(f.total)].map(csvCell).join(';'));
  });
  L.push('');
  L.push(t('supplier.shopping'));
  L.push('Grupa;Pozycja;SKU;Ilosc;Jednostka;Cena jedn. netto;Suma netto');
  (d.shopping.groups || []).forEach((g) => {
    g.items.forEach((it) => {
      L.push([g.label, it.name, it.sku || '', csvNum(it.qty), it.unit, csvNum(it.unitPrice), csvNum(it.total)].map(csvCell).join(';'));
    });
  });
  L.push('');
  L.push('Netto;' + csvNum(d.shopping.totals.net));
  L.push('VAT ' + d.shopping.totals.vatPct + '%;' + csvNum(d.shopping.totals.vat));
  L.push('Brutto;' + csvNum(d.shopping.totals.gross));
  L.push('');
  L.push(csvCell(t('supplier.foot')));
  return L.join('\n');
}

// Aliasy czytelne dla konsumentów (eksport „Zamówienie”).
export const orderNumber = supplierOrderNumber;
export const orderHTML = supplierOrderHTML;
export const orderCSV = supplierOrderCSV;
export const orderData = supplierData;
