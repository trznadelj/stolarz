import * as store from './store.js';
import * as pricing from './pricing.js';
import { t } from './i18n.js';

function furnitureLabel(el) {
  if (!el.groupId) return '—';
  const g = store.getGroup(el.groupId);
  return g ? g.name : '—';
}

export function computeBOM() {
  const rows = [];
  const hardware = { confirmat: 0, eccentric: 0, hinge: 0, suspension: 0 };
  const matMap = new Map();
  let nr = 0;
  store.state.elements.forEach((el) => {
    const md = store.materialDef(el.materialId);
    const matName = md ? md.name : '?';
    const furn = furnitureLabel(el);
    if ((el.type === 'panel' || el.type === 'door') && !el.light) {
      const edges = [];
      if (el.edgeBanding.top) edges.push(t('p.edge.top'));
      if (el.edgeBanding.bottom) edges.push(t('p.edge.bottom'));
      if (el.edgeBanding.left) edges.push(t('p.edge.left'));
      if (el.edgeBanding.right) edges.push(t('p.edge.right'));
      const grain = (el.grain === 90) ? t('p.grain.v') : t('p.grain.h');
      rows.push({ nr: 'P' + (++nr), kind: el.type === 'door' ? (t('n.door') + ' (' + t('n.panel') + ')') : t('n.panel'), name: el.name, w: el.width, h: el.height, t: el.thickness, mat: matName, matId: el.materialId, grain, edges: edges.length ? edges.join(', ') : '—', furniture: furn, elType: el.type, transform: el.transform });
      if (el.type === 'door') hardware.hinge += el.hingeCount || 0;
      if (md) {
        if (!matMap.has(md.id)) matMap.set(md.id, { name: md.name, thickness: md.thickness, kind: md.kind, count: 0, area: 0 });
        const m = matMap.get(md.id);
        m.count++;
        m.area += (el.width * el.height) / 1000000;
      }
    } else if (el.type === 'drawer') {
      rows.push({ nr: 'P' + (++nr), kind: t('n.drawer'), name: el.name, w: el.width, h: el.height, t: el.depth, mat: matName, matId: el.materialId, grain: '', edges: 'korpus + front', furniture: furn, elType: el.type, transform: el.transform });
    } else if (el.type === 'frame') {
      rows.push({ nr: 'P' + (++nr), kind: t('n.frame'), name: el.name, w: el.width, h: el.height, t: el.depth, mat: matName, matId: el.materialId, grain: '', edges: '', furniture: furn, elType: el.type, transform: el.transform });
    } else if (el.type === 'confirmat' || el.type === 'eccentric') {
      hardware[el.type] += 1;
    }
  });
  store.state.hardware.forEach((h) => { hardware[h.type] = (hardware[h.type] || 0) + h.count; });
  return { rows, hardware, materials: Array.from(matMap.values()) };
}

export function groupRows(rows) {
  const map = new Map();
  rows.forEach((r) => {
    const key = [r.kind, r.w, r.h, r.t, r.mat, r.grain, r.edges, r.furniture].join('|');
    if (map.has(key)) map.get(key).qty++;
    else map.set(key, Object.assign({}, r, { qty: 1 }));
  });
  return Array.from(map.values());
}

export function bomHTML(grouped) {
  const r = computeBOM();
  const rows = grouped ? groupRows(r.rows) : r.rows;
  if (!rows.length) return '<p>' + t('bom.empty') + '</p>';
  let html = '<table class="bom"><thead><tr><th>Nr</th>';
  if (grouped) html += '<th>' + t('bom.qty') + '</th>';
  html += '<th>' + t('bom.element') + '</th><th>' + t('bom.name') + '</th><th>' + t('bom.furniture') + '</th><th>' + t('bom.width') + '</th><th>' + t('bom.height') + '</th><th>' + t('bom.thickness') + '</th><th>' + t('bom.material') + '</th><th>' + t('bom.grain') + '</th><th>' + t('bom.edges') + '</th></tr></thead><tbody>';
  rows.forEach((x) => {
    html += '<tr><td>' + (x.nr || '—') + '</td>';
    if (grouped) html += '<td>' + (x.qty || 1) + '</td>';
    html += '<td>' + store.escapeHtml(x.kind) + '</td><td>' + store.escapeHtml(x.name) + '</td><td>' + store.escapeHtml(x.furniture) + '</td><td>' + x.w + '</td><td>' + x.h + '</td><td>' + x.t + '</td><td>' + store.escapeHtml(x.mat) + '</td><td>' + (x.grain || '—') + '</td><td>' + store.escapeHtml(x.edges || '') + '</td></tr>';
  });
  html += '</tbody></table>';

  const hw = [];
  Object.keys(r.hardware).forEach((k) => { if (r.hardware[k] > 0) hw.push(t('hw.' + k) + ': ' + r.hardware[k] + ' ' + t('bom.pieces')); });
  html += '<h3 style="margin-top:16px">' + t('bom.fittings') + '</h3><p>' + (hw.length ? hw.join(' &nbsp;•&nbsp; ') : t('bom.none')) + '</p>';

  if (r.materials.length) {
    html += '<h3>' + t('bom.materials') + '</h3><table class="bom"><thead><tr><th>' + t('bom.material') + '</th><th>' + t('bom.type') + '</th><th>' + t('bom.thickness') + '</th><th>' + t('bom.boardCount') + '</th><th>' + t('bom.area') + '</th></tr></thead><tbody>';
    r.materials.forEach((m) => {
      html += '<tr><td>' + store.escapeHtml(m.name) + '</td><td>' + (m.kind === 'wood' ? t('bom.wood') : t('bom.plain')) + '</td><td>' + m.thickness + '</td><td>' + m.count + '</td><td>' + store.round(m.area, 3) + '</td></tr>';
    });
    html += '</tbody></table>';
  }
  return html;
}

export function bomText(grouped) {
  const r = computeBOM();
  const rows = grouped ? groupRows(r.rows) : r.rows;
  const L = [t('bom.titleText') + store.state.name, ''];
  rows.forEach((x) => {
    const q = grouped ? ' [' + (x.qty || 1) + '×]' : '';
    L.push(x.kind + ': ' + x.name + ' — ' + x.w + ' x ' + x.h + ' x ' + x.t + ' mm | ' + x.mat + ' | ' + x.furniture + ' | ' + t('bom.grainLabel') + ': ' + (x.grain || '—') + ' | ' + t('bom.edgesLabel') + ': ' + (x.edges || '—') + q);
  });
  L.push('');
  L.push(t('bom.fittings') + ':');
  Object.keys(r.hardware).forEach((k) => { if (r.hardware[k] > 0) L.push('  ' + t('hw.' + k) + ': ' + r.hardware[k] + ' ' + t('bom.pieces')); });
  if (r.materials.length) {
    L.push('');
    L.push(t('bom.materials') + ':');
    r.materials.forEach((m) => L.push('  ' + m.name + ' (' + m.thickness + ' mm): ' + m.count + ' ' + t('bom.boardCount').toLowerCase() + ', ' + store.round(m.area, 3) + ' m²'));
  }
  return L.join('\n');
}

export function bomCSV(grouped) {
  const r = computeBOM();
  const rows = grouped ? groupRows(r.rows) : r.rows;
  const L = ['Ilosc;Element;Nazwa;Mebel;Szerokosc;Wysokosc;Grubosc;Material;Uslojenie;Okleina'];
  rows.forEach((x) => { L.push([grouped ? (x.qty || 1) : 1, x.kind, x.name, x.furniture, x.w, x.h, x.t, x.mat, x.grain, x.edges].join(';')); });
  L.push('');
  L.push('Okucia;Ilosc');
  Object.keys(r.hardware).forEach((k) => { if (r.hardware[k] > 0) L.push(store.HW_NAMES[k] + ';' + r.hardware[k]); });
  return L.join('\n');
}

export function pricingTotals() {
  let matCost = 0;
  let hingeCost = 0;
  const hw = { confirmat: 0, eccentric: 0, suspension: 0 };
  let panelCount = 0;
  store.state.elements.forEach((el) => {
    const md = store.materialDef(el.materialId);
    if (md && ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0 && !el.light) {
      matCost += ((el.width || 0) * (el.height || 0) / 1e6) * (md.price || 0);
      panelCount++;
    }
    if (el.type === 'confirmat') hw.confirmat++;
    else if (el.type === 'eccentric') hw.eccentric++;
    else if (el.type === 'door') {
      const model = pricing.hingeModel(el.hingeModel);
      hingeCost += (el.hingeCount || 0) * (model.price || 0);
    }
  });
  store.state.hardware.forEach((h) => { hw[h.type] = (hw[h.type] || 0) + h.count; });
  let fittingCost = hingeCost;
  Object.keys(hw).forEach((k) => { fittingCost += hw[k] * ((pricing.PRICES.hardware[k]) || 0); });
  const hours = Math.max(0.5, Math.round(panelCount * pricing.PRICES.laborPerPanel * 10) / 10);
  const laborCost = hours * pricing.PRICES.laborRate;
  const direct = matCost + fittingCost + laborCost;
  const marginPct = Number(pricing.PRICES.marginPct) || 0;
  const vatPct = Number(pricing.PRICES.vatPct) || 0;
  const margin = direct * marginPct / 100;
  const net = direct + margin;
  const vat = net * vatPct / 100;
  const gross = net + vat;
  return { matCost, fittingCost, laborCost, hours, direct, marginPct, vatPct, margin, net, vat, gross, panelCount };
}
export function getPricingSettings() { return { marginPct: pricing.PRICES.marginPct, vatPct: pricing.PRICES.vatPct }; }
export function setPricingSettings(marginPct, vatPct) {
  pricing.PRICES.marginPct = Math.max(0, Math.min(300, Number(marginPct) || 0));
  pricing.PRICES.vatPct = Math.max(0, Math.min(100, Number(vatPct) || 0));
}
export function pricingHTML() {
  const p = pricingTotals();
  const zl = (n) => Math.round(n).toLocaleString('pl-PL') + ' zł';
  return '<h3 style="margin-top:16px">' + t('price.title') + '</h3><table class="bom"><tbody>' +
    '<tr><td>' + t('price.materials') + '</td><td style="text-align:right">' + zl(p.matCost) + '</td></tr>' +
    '<tr><td>' + t('price.fittings') + '</td><td style="text-align:right">' + zl(p.fittingCost) + '</td></tr>' +
    '<tr><td>' + t('price.labor') + ' (' + p.hours + ' h)</td><td style="text-align:right">' + zl(p.laborCost) + '</td></tr>' +
    '<tr><td>' + t('price.direct') + '</td><td style="text-align:right">' + zl(p.direct) + '</td></tr>' +
    '<tr><td>' + t('price.margin') + ' (' + p.marginPct + '%)</td><td style="text-align:right">' + zl(p.margin) + '</td></tr>' +
    '<tr><td>' + t('price.net') + '</td><td style="text-align:right">' + zl(p.net) + '</td></tr>' +
    '<tr><td>' + t('price.vat') + ' (' + p.vatPct + '%)</td><td style="text-align:right">' + zl(p.vat) + '</td></tr>' +
    '<tr><td><b>' + t('price.gross') + '</b></td><td style="text-align:right"><b>' + zl(p.gross) + '</b></td></tr>' +
    '</tbody></table>';
}
export function offerHTML(opts) {
  const o = opts || {};
  const p = pricingTotals();
  const r = computeBOM();
  const furn = [];
  const seen = new Set();
  r.rows.forEach((x) => { if (x.furniture && x.furniture !== '-' && !seen.has(x.furniture)) { seen.add(x.furniture); furn.push(x.furniture); } });
  const zl = (n) => (Math.round(n * 100) / 100).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' zł';
  const esc = store.escapeHtml;
  const pname = (store.state && store.state.name) || 'Projekt';
  const date = new Date().toLocaleDateString('pl-PL');
  let html = '<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><title>Oferta — ' + esc(pname) + '</title>';
  html += '<style>body{font-family:Arial,Helvetica,sans-serif;color:#222;margin:36px;max-width:820px}h1{font-size:22px;margin:0 0 4px}.meta{color:#666;font-size:12px;margin-bottom:24px}h2{font-size:15px;margin:22px 0 8px;border-bottom:1px solid #ccc;padding-bottom:4px}table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:7px 8px;border-bottom:1px solid #e2e2e2;text-align:left}td.r,th.r{text-align:right}tr.tot td{font-weight:700;font-size:15px;border-top:2px solid #222}.foot{margin-top:34px;font-size:11px;color:#777}ul{margin:4px 0 0 18px;padding:0;font-size:13px;line-height:1.6}</style></head><body>';
  html += '<h1>' + t('offer.title') + '</h1><div class="meta">' + t('offer.project') + ': ' + esc(pname) + ' &nbsp;|&nbsp; ' + t('offer.date') + ': ' + date + '</div>';
  if (o.contractor || o.client) {
    html += '<div class="meta">';
    if (o.contractor) html += t('offer.contractor') + ': <b>' + esc(o.contractor) + '</b>';
    if (o.contractor && o.client) html += ' &nbsp;|&nbsp; ';
    if (o.client) html += t('offer.client') + ': <b>' + esc(o.client) + '</b>';
    html += '</div>';
  }
  html += '<h2>' + t('offer.scope') + '</h2>';
  html += furn.length ? '<ul>' + furn.map((f) => '<li>' + esc(f) + '</li>').join('') + '</ul>' : '<p>—</p>';
  html += '<h2>' + t('offer.costs') + '</h2><table><tbody>';
  html += '<tr><td>' + t('offer.materials') + '</td><td class="r">' + zl(p.matCost) + '</td></tr>';
  html += '<tr><td>' + t('offer.fittings') + '</td><td class="r">' + zl(p.fittingCost) + '</td></tr>';
  html += '<tr><td>' + t('offer.labor') + ' (' + p.hours + ' h)</td><td class="r">' + zl(p.laborCost) + '</td></tr>';
  html += '<tr><td>' + t('offer.net') + '</td><td class="r">' + zl(p.net) + '</td></tr>';
  html += '<tr><td>' + t('offer.vat') + ' (' + p.vatPct + '%)</td><td class="r">' + zl(p.vat) + '</td></tr>';
  html += '<tr class="tot"><td>' + t('offer.gross') + '</td><td class="r">' + zl(p.gross) + '</td></tr>';
  html += '</tbody></table>';
  html += '<div class="foot">' + t('offer.foot') + '</div></body></html>';
  return html;
}
