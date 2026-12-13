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
      rows.push({ nr: 'P' + (++nr), kind: el.type === 'door' ? (t('n.door') + ' (' + t('n.panel') + ')') : t('n.panel'), name: el.name, w: el.width, h: el.height, t: el.thickness, mat: matName, matId: el.materialId, grain, edges: edges.length ? edges.join(', ') : '—', furniture: furn });
      if (el.type === 'door') hardware.hinge += el.hingeCount || 0;
      if (md) {
        if (!matMap.has(md.id)) matMap.set(md.id, { name: md.name, thickness: md.thickness, kind: md.kind, count: 0, area: 0 });
        const m = matMap.get(md.id);
        m.count++;
        m.area += (el.width * el.height) / 1000000;
      }
    } else if (el.type === 'drawer') {
      rows.push({ nr: 'P' + (++nr), kind: t('n.drawer'), name: el.name, w: el.width, h: el.height, t: el.depth, mat: matName, matId: el.materialId, grain: '', edges: 'korpus + front', furniture: furn });
    } else if (el.type === 'frame') {
      rows.push({ kind: t('n.frame'), name: el.name, w: el.width, h: el.height, t: el.depth, mat: matName, matId: el.materialId, grain: '', edges: '', furniture: furn });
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

export function pricingHTML() {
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
  const total = matCost + fittingCost + laborCost;
  const zl = (n) => Math.round(n) + ' zł';
  return '<h3 style="margin-top:16px">' + t('price.title') + '</h3><table class="bom"><tbody>' +
    '<tr><td>' + t('price.materials') + '</td><td style="text-align:right">' + zl(matCost) + '</td></tr>' +
    '<tr><td>' + t('price.fittings') + '</td><td style="text-align:right">' + zl(fittingCost) + '</td></tr>' +
    '<tr><td>' + t('price.labor') + ' (' + hours + ' h)</td><td style="text-align:right">' + zl(laborCost) + '</td></tr>' +
    '<tr><td><b>' + t('price.total') + '</b></td><td style="text-align:right"><b>' + zl(total) + '</b></td></tr>' +
    '</tbody></table>';
}
