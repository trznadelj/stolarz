import * as store from './store.js';
import * as pricing from './pricing.js';
import { t } from './i18n.js';
import { drawerSystemFor, drawerDims, runnerSpec } from './drawer-systems.js';
import { slidingSystemById } from './sliding-systems.js';
import { handleById } from './handles.js';
import { computeDrilling } from './drilling.js';
import { isConnType, eccentricVariant, throughVariant } from './connectors.js';
import { confirmatSku, eccentricSku, throughSku, hingeSku, runnerSku, handleSku, slidingSku, hardwareSku } from './fitting-skus.js';
import * as cut from './cut.js';

function cutoutDesc(cut) {
  if (!cut) return '';
  const list = Array.isArray(cut) ? cut : [cut];
  return list.filter(Boolean).map((c) => t(c.type === 'sink' ? 'bom.cutSink' : (c.type === 'hob' ? 'bom.cutHob' : 'bom.cutCustom'))).join(', ');
}

function runnerLabel(r) {
  return drawerSystemFor({ runner: r.id }).name + ' ' + r.length + ' mm';
}

function sortRunners(list) {
  return list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || (a.length - b.length));
}

function furnitureLabel(el) {
  if (!el.groupId) return '—';
  const g = store.getGroup(el.groupId);
  return g ? g.name : '—';
}

export function computeBOM(scope) {
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const rows = [];
  const hardware = { confirmat: 0, eccentric: 0, through: 0, hinge: 0, suspension: 0, legs: 0, gasLift: 0 };
  const eccVariants = new Map();
  const addEccVariant = (vid, cnt) => { const id = eccentricVariant(vid).id; eccVariants.set(id, (eccVariants.get(id) || 0) + cnt); };
  const throughVariants = new Map();
  const addThroughVariant = (vid, cnt) => { const id = throughVariant(vid).id; throughVariants.set(id, (throughVariants.get(id) || 0) + cnt); };
  const matMap = new Map();
  const runnerMap = new Map();
  const slidingMap = new Map();
  const cargoGroups = new Set();
  const wasteGroups = new Set();
  const handleMap = new Map();
  const hingeMap = new Map();
  let nr = 0;
  let nAgd = 0;
  store.state.elements.forEach((el) => {
    if (scopeSet && !scopeSet.has(el.id)) return;
    const md = store.materialDef(el.materialId);
    const matName = md ? md.name : '?';
    const furn = furnitureLabel(el);
    if ((el.type === 'panel' || el.type === 'door') && !el.light) {
      const edges = [];
      const eb = el.edgeBanding || {};
      if (eb.top) edges.push(t('p.edge.top'));
      if (eb.bottom) edges.push(t('p.edge.bottom'));
      if (eb.left) edges.push(t('p.edge.left'));
      if (eb.right) edges.push(t('p.edge.right'));
      const grain = store.materialHasGrain(md) ? ((el.grain === 90) ? t('p.grain.v') : t('p.grain.h')) : '—';
      const cutSrc = (Array.isArray(el.cutouts) && el.cutouts.length) ? el.cutouts : el.cutout;
      const cutSuffix = cutSrc ? ' (' + cutoutDesc(cutSrc) + ')' : '';
      rows.push({ nr: 'P' + (++nr), kind: el.type === 'door' ? (t('n.door') + ' (' + t('n.panel') + ')') : t('n.panel'), name: el.name + cutSuffix, w: el.width, h: el.height, t: el.thickness, mat: matName, matId: el.materialId, grain, edges: edges.length ? edges.join(', ') : '—', furniture: furn, elType: el.type, transform: el.transform, elId: el.id, part: 'panel', partIndex: 0, grainDir: store.materialHasGrain(md) ? (el.grain === 90 ? 90 : 0) : null, edgeBanding: el.edgeBanding || {} });
      if (el.type === 'door') {
        hardware.hinge += el.hingeCount || 0;
        if (el.hingeCount > 0) {
          const hm = pricing.hingeModel(el.hingeModel);
          hingeMap.set(hm.id, (hingeMap.get(hm.id) || 0) + (el.hingeCount || 0));
        }
        if (el.doorType === 'flap' || el.hingeType === 'flap') hardware.gasLift += 2; // 2 siłowniki gazowe na front uchylny
      }
      if (el.type === 'door' && el.doorType === 'sliding') { const ss = slidingSystemById(el.slideSystem); slidingMap.set(ss.id, (slidingMap.get(ss.id) || 0) + 1); }
      if (md) {
        if (!matMap.has(md.id)) matMap.set(md.id, { name: md.name, thickness: md.thickness, kind: md.kind, count: 0, area: 0 });
        const m = matMap.get(md.id);
        m.count++;
        m.area += (el.width * el.height) / 1000000;
      }
    } else if (el.type === 'drawer') {
      const spec = runnerSpec(el);
      const dsys = spec.sys;
      const rLen = spec.length;
      const rKey = dsys.id + '|' + rLen;
      const rEntry = runnerMap.get(rKey);
      if (rEntry) rEntry.count++;
      else runnerMap.set(rKey, { id: dsys.id, length: rLen, count: 1 });
      if (el.dimsV === 2 && !dsys.metal) { const ck = el.connector === 'eccentric' ? 'eccentric' : 'confirmat'; hardware[ck] = (hardware[ck] || 0) + 12; if (ck === 'eccentric') addEccVariant(el.connectorVariant, 12); }
      if (el.dimsV === 2) {
        const dv = drawerDims(el);
        let sideIdx = 0;
        const pushPart = (kind, suffix, w, h, th, edges, part, partIndex, grainDir) => {
          const gd = (grainDir === 0 || grainDir === 90) ? grainDir : null;
          const grainLabel = gd == null ? '' : (gd === 90 ? t('p.grain.v') : t('p.grain.h'));
          rows.push({ nr: 'P' + (++nr), kind, name: el.name + ' — ' + suffix, w: store.round(w, 1), h: store.round(h, 1), t: th, mat: matName, matId: el.materialId, grain: grainLabel, edges, runner: dsys.id, runnerLength: rLen, furniture: furn, elType: 'drawer', transform: el.transform, elId: el.id, part: part || suffix, partIndex: partIndex || 0, grainDir: gd });
          if (md) {
            const key = md.id + '|' + th;
            if (!matMap.has(key)) matMap.set(key, { name: md.name, thickness: th, kind: md.kind, count: 0, area: 0 });
            const m = matMap.get(key);
            m.count++; m.area += (w * h) / 1000000;
          }
        };
        pushPart(t('n.drawerFront'), 'front', dv.frontW, dv.frontH, dv.frontT, '4 krawędzie', 'front', 0, store.materialHasGrain(md) ? store.drawerFrontGrain(el) : null);
        if (!dv.metal) {
          pushPart(t('n.drawerSide'), 'bok', dv.boxDepth, dv.sideH, dv.sideT, 'góra + przód', 'bok', sideIdx++);
          pushPart(t('n.drawerSide'), 'bok', dv.boxDepth, dv.sideH, dv.sideT, 'góra + przód', 'bok', sideIdx++);
          if (dv.backH > 0) pushPart(t('n.drawerBack'), 'tył', dv.backW, dv.backH, dv.sideT, 'góra', 'tył', 0);
        }
        pushPart(t('n.drawerBottom'), 'dno', dv.bottomW, dv.bottomD, dv.bottomT, '—', 'dno', 0);
      } else {
        rows.push({ nr: 'P' + (++nr), kind: t('n.drawer'), name: el.name, w: el.width, h: el.height, t: el.depth, mat: matName, matId: el.materialId, grain: '', edges: 'korpus + front · ' + dsys.name, runner: dsys.id, runnerLength: rLen, furniture: furn, elType: el.type, transform: el.transform, elId: el.id, part: 'whole', partIndex: 0, grainDir: null });
      }
    } else if (el.type === 'frame') {
      rows.push({ nr: 'P' + (++nr), kind: t('n.frame'), name: el.name, w: el.width, h: el.height, t: el.depth, mat: matName, matId: el.materialId, grain: '', edges: '', furniture: furn, elType: el.type, transform: el.transform });
    } else if (isConnType(el.type)) {
      hardware[el.type] += 1;
      if (el.type === 'eccentric') addEccVariant(el.variant, 1);
      if (el.type === 'through') addThroughVariant(el.variant, 1);
    } else if (el.type === 'leg') {
      hardware.legs += 1;
    }
    if ((el.type === 'appliance' || el.type === 'model') && el.kitchenRun) {
      rows.push({ nr: 'A' + (++nAgd), kind: t('bom.agd'), name: el.name, w: el.width, h: el.height, t: el.depth, mat: '—', matId: el.materialId, grain: '—', edges: '—', furniture: furn, elType: el.type, transform: el.transform, elId: el.id, part: 'agd', partIndex: 0, grainDir: null });
    }
    if (el.type === 'appliance' && el.appliance === 'cargo-basket' && el.groupId) cargoGroups.add(el.groupId);
    if (el.type === 'appliance' && el.appliance === 'waste-bin' && el.groupId) wasteGroups.add(el.groupId);
    if (el.type === 'appliance' && el.appliance === 'gas-lift') hardware.gasLift += 1; // siłownik gazowy stelaża podnoszonego (łóżko)
    if (el.handle !== false && ((el.type === 'door' && el.doorType !== 'sliding') || el.type === 'drawer')) {
      const hs = handleById(el.handleModel);
      if (hs.type !== 'none') handleMap.set(hs.id, (handleMap.get(hs.id) || 0) + 1);
    }
  });
  if (cargoGroups.size) hardware.cargo = (hardware.cargo || 0) + cargoGroups.size;
  if (wasteGroups.size) hardware.waste = (hardware.waste || 0) + wasteGroups.size;
  if (!scopeSet) store.state.hardware.forEach((h) => { hardware[h.type] = (hardware[h.type] || 0) + h.count; });
  // mapy wierceń per płyta (te same pozycje co otwory CSG w scenie 3D)
  let drillMap = {};
  try { drillMap = computeDrilling(store.state.elements, scopeSet, { groups: store.state.groups }); } catch (e) { console.warn('drilling:', e); }
  rows.forEach((r) => {
    r.holes = [];
    const d = r.elId ? drillMap[r.elId] : null;
    if (!d) return;
    if (d.drawer) {
      if (r.part === 'front') r.holes = d.drawer.front || [];
      else if (r.part === 'bok') r.holes = (r.partIndex === 1 ? d.drawer.side2 : d.drawer.side1) || [];
      else if (r.part === 'tył') r.holes = d.drawer.back || [];
      else if (r.part === 'dno') r.holes = d.drawer.bottom || [];
      else r.holes = d.whole || [];
    } else r.holes = d.whole || [];
  });
  return { rows, hardware, eccentricVariants: Array.from(eccVariants.entries()), throughVariants: Array.from(throughVariants.entries()), materials: Array.from(matMap.values()), runners: sortRunners(Array.from(runnerMap.values())), sliding: Array.from(slidingMap.entries()), handles: Array.from(handleMap.entries()), hinges: Array.from(hingeMap.entries()) };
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

export function bomHTML(grouped, scope) {
  const r = computeBOM(scope);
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
  const skuTag = (sku) => (sku ? ' [SKU: ' + store.escapeHtml(sku) + ']' : '');
  Object.keys(r.hardware).forEach((k) => {
    if (!(r.hardware[k] > 0)) return;
    const sku = hardwareSku(k);
    hw.push(t('hw.' + k) + ': ' + r.hardware[k] + ' ' + t('bom.pieces') + skuTag(k === 'confirmat' ? sku : ''));
  });
  if (r.eccentricVariants && r.eccentricVariants.length) hw.push(t('bom.eccVariants') + ': ' + r.eccentricVariants.map(([id, cnt]) => { const v = eccentricVariant(id); return 'Ø' + v.camDia + '×' + v.boltLen + ' mm: ' + cnt + ' ' + t('bom.pieces') + skuTag(eccentricSku(id)); }).join(', '));
  if (r.throughVariants && r.throughVariants.length) hw.push(t('bom.throughVariants') + ': ' + r.throughVariants.map(([id, cnt]) => { const v = throughVariant(id); return 'M' + v.boltDia + '×' + v.length + ' mm: ' + cnt + ' ' + t('bom.pieces') + skuTag(throughSku(id)); }).join(', '));
  if (r.hinges && r.hinges.length) hw.push(t('bom.hinges') + ': ' + r.hinges.map(([id, cnt]) => { const m = pricing.hingeModel(id); return cnt + ' ' + t('bom.pieces') + ' ' + store.escapeHtml(m.name) + skuTag(hingeSku(m)); }).join(', '));
  if (r.runners && r.runners.length) hw.push(t('bom.runners') + ': ' + r.runners.map((x) => x.count + ' ' + t('bom.pairs') + ' ' + store.escapeHtml(runnerLabel(x)) + skuTag(runnerSku(x.id, x.length))).join(', '));
  if (r.sliding && r.sliding.length) hw.push(t('bom.sliding') + ': ' + r.sliding.map(([id, cnt]) => cnt + ' ' + t('bom.leaves') + ' ' + store.escapeHtml(slidingSystemById(id).name) + skuTag(slidingSku(id))).join(', '));
  if (r.handles && r.handles.length) hw.push(t('bom.handles') + ': ' + r.handles.map(([id, cnt]) => cnt + ' ' + t('bom.pieces') + ' ' + store.escapeHtml(handleById(id).name) + skuTag(handleSku(id))).join(', '));
  html += '<h3 style="margin-top:16px">' + t('bom.fittings') + '</h3><p>' + (hw.length ? hw.join(' &nbsp;•&nbsp; ') : t('bom.none')) + '</p>';
  if (hw.length) html += '<p class="hint">' + store.escapeHtml(t('bom.skuNote')) + '</p>';

  if (r.materials.length) {
    html += '<h3>' + t('bom.materials') + '</h3><table class="bom"><thead><tr><th>' + t('bom.material') + '</th><th>' + t('bom.type') + '</th><th>' + t('bom.thickness') + '</th><th>' + t('bom.boardCount') + '</th><th>' + t('bom.area') + '</th></tr></thead><tbody>';
    r.materials.forEach((m) => {
      html += '<tr><td>' + store.escapeHtml(m.name) + '</td><td>' + (m.kind === 'wood' ? t('bom.wood') : t('bom.plain')) + '</td><td>' + m.thickness + '</td><td>' + m.count + '</td><td>' + store.round(m.area, 3) + '</td></tr>';
    });
    html += '</tbody></table>';
  }
  return html;
}

export function bomText(grouped, scope) {
  const r = computeBOM(scope);
  const rows = grouped ? groupRows(r.rows) : r.rows;
  const L = [t('bom.titleText') + store.state.name, ''];
  rows.forEach((x) => {
    const q = grouped ? ' [' + (x.qty || 1) + '×]' : '';
    L.push(x.kind + ': ' + x.name + ' — ' + x.w + ' x ' + x.h + ' x ' + x.t + ' mm | ' + x.mat + ' | ' + x.furniture + ' | ' + t('bom.grainLabel') + ': ' + (x.grain || '—') + ' | ' + t('bom.edgesLabel') + ': ' + (x.edges || '—') + q);
  });
  L.push('');
  L.push(t('bom.fittings') + ':');
  const skuTxt = (sku) => (sku ? ' [SKU: ' + sku + ']' : '');
  Object.keys(r.hardware).forEach((k) => { if (r.hardware[k] > 0) L.push('  ' + t('hw.' + k) + ': ' + r.hardware[k] + ' ' + t('bom.pieces') + skuTxt(k === 'confirmat' ? confirmatSku() : '')); });
  if (r.eccentricVariants && r.eccentricVariants.length) L.push('  ' + t('bom.eccVariants') + ': ' + r.eccentricVariants.map(([id, cnt]) => { const v = eccentricVariant(id); return 'Ø' + v.camDia + '×' + v.boltLen + ' mm: ' + cnt + skuTxt(eccentricSku(id)); }).join(', '));
  if (r.throughVariants && r.throughVariants.length) L.push('  ' + t('bom.throughVariants') + ': ' + r.throughVariants.map(([id, cnt]) => { const v = throughVariant(id); return 'M' + v.boltDia + '×' + v.length + ' mm: ' + cnt + skuTxt(throughSku(id)); }).join(', '));
  if (r.hinges && r.hinges.length) (r.hinges).forEach(([id, cnt]) => { const m = pricing.hingeModel(id); L.push('  ' + t('bom.hinges') + ': ' + cnt + ' ' + t('bom.pieces') + ' ' + m.name + skuTxt(hingeSku(m))); });
  (r.runners || []).forEach((x) => L.push('  ' + t('bom.runners') + ': ' + x.count + ' ' + t('bom.pairs') + ' ' + runnerLabel(x) + skuTxt(runnerSku(x.id, x.length))));
  (r.sliding || []).forEach(([id, cnt]) => L.push('  ' + t('bom.sliding') + ': ' + cnt + ' ' + t('bom.leaves') + ' ' + slidingSystemById(id).name + skuTxt(slidingSku(id))));
  (r.handles || []).forEach(([id, cnt]) => L.push('  ' + t('bom.handles') + ': ' + cnt + ' ' + t('bom.pieces') + ' ' + handleById(id).name + skuTxt(handleSku(id))));
  if (r.materials.length) {
    L.push('');
    L.push(t('bom.materials') + ':');
    r.materials.forEach((m) => L.push('  ' + m.name + ' (' + m.thickness + ' mm): ' + m.count + ' ' + t('bom.boardCount').toLowerCase() + ', ' + store.round(m.area, 3) + ' m²'));
  }
  return L.join('\n');
}

export function bomCSV(grouped, scope) {
  const r = computeBOM(scope);
  const rows = grouped ? groupRows(r.rows) : r.rows;
  const L = ['Ilosc;Element;Nazwa;Mebel;Szerokosc;Wysokosc;Grubosc;Material;Uslojenie;Okleina'];
  rows.forEach((x) => { L.push([grouped ? (x.qty || 1) : 1, x.kind, x.name, x.furniture, x.w, x.h, x.t, x.mat, x.grain, x.edges].join(';')); });
  L.push('');
  L.push('Okucia;Ilosc;SKU');
  Object.keys(r.hardware).forEach((k) => { if (r.hardware[k] > 0) L.push(store.HW_NAMES[k] + ';' + r.hardware[k] + ';' + (k === 'confirmat' ? confirmatSku() : '')); });
  (r.eccentricVariants || []).forEach(([id, cnt]) => { const v = eccentricVariant(id); L.push(t('bom.eccVariants') + ' Ø' + v.camDia + '×' + v.boltLen + ' mm;' + cnt + ';' + eccentricSku(id)); });
  (r.throughVariants || []).forEach(([id, cnt]) => { const v = throughVariant(id); L.push(t('bom.throughVariants') + ' M' + v.boltDia + '×' + v.length + ' mm;' + cnt + ';' + throughSku(id)); });
  (r.hinges || []).forEach(([id, cnt]) => { const m = pricing.hingeModel(id); L.push(m.name + ';' + cnt + ';' + hingeSku(m)); });
  (r.runners || []).forEach((x) => L.push(runnerLabel(x) + ';' + x.count + ';' + runnerSku(x.id, x.length)));
  (r.sliding || []).forEach(([id, cnt]) => L.push(slidingSystemById(id).name + ';' + cnt + ';' + slidingSku(id)));
  (r.handles || []).forEach(([id, cnt]) => L.push(handleById(id).name + ';' + cnt + ';' + handleSku(id)));
  return L.join('\n');
}

function edgeLenMm(el) {
  if ((el.type === 'panel' || el.type === 'door') && !el.light) {
    const eb = el.edgeBanding || {};
    const w = Number(el.width) || 0, h = Number(el.height) || 0;
    let len = 0;
    if (eb.top) len += w;
    if (eb.bottom) len += w;
    if (eb.left) len += h;
    if (eb.right) len += h;
    return len;
  }
  if (el.type === 'drawer') {
    if (el.dimsV === 2) {
      const dv = drawerDims(el);
      let len = 2 * (dv.frontW + dv.frontH);
      if (!dv.metal) { len += 2 * 2 * (dv.boxDepth + dv.sideH); if (dv.backH > 0) len += 2 * dv.backW; }
      return len;
    }
    const w = Number(el.width) || 0, h = Number(el.height) || 0;
    return 2 * (w + h);
  }
  return 0;
}

function countDrillHoles(drillMap) {
  let n = 0;
  Object.keys(drillMap || {}).forEach((k) => {
    const d = drillMap[k];
    if (!d) return;
    if (d.drawer) {
      ['front', 'side1', 'side2', 'back', 'bottom'].forEach((key) => { if (Array.isArray(d.drawer[key])) n += d.drawer[key].length; });
    } else if (Array.isArray(d.whole)) n += d.whole.length;
  });
  return n;
}

export function pricingTotals(scope) {
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  let matCost = 0;
  let hingeCost = 0;
  let runnerCost = 0;
  let slidingCost = 0;
  let handleCost = 0;
  const hw = { confirmat: 0, eccentric: 0, through: 0, suspension: 0, legs: 0, gasLift: 0 };
  let eccentricCost = 0;
  let throughCost = 0;
  let throughElCount = 0;
  const matItemsMap = new Map();
  const addMatItem = (md, th, area) => {
    if (!md || !(area > 0)) return;
    const t2 = Math.round(Number(th) || md.thickness || 18);
    const key = md.id + '|' + t2;
    const priceM2 = pricing.boardPriceM2(md);
    let it = matItemsMap.get(key);
    if (!it) { it = { key, name: md.name, thickness: t2, qty: 0, unit: t('shop.unit.m2'), unitPrice: Math.round(priceM2 * 100) / 100, amount: 0 }; matItemsMap.set(key, it); }
    it.qty += area;
    it.amount += area * priceM2;
  };
  const eccCnt = new Map();
  const addEcc = (cnt, vid, gid) => {
    const v = eccentricVariant(vid);
    hw.eccentric += cnt;
    const amt = cnt * pricing.eccentricPrice(v.id);
    eccentricCost += amt;
    addGroupCost(gid, amt);
    eccCnt.set(v.id, (eccCnt.get(v.id) || 0) + cnt);
  };
  const throughCnt = new Map();
  const addThrough = (cnt, vid, gid) => {
    const v = throughVariant(vid);
    hw.through += cnt;
    throughElCount += cnt;
    const amt = cnt * pricing.throughPrice(v.id);
    throughCost += amt;
    addGroupCost(gid, amt);
    throughCnt.set(v.id, (throughCnt.get(v.id) || 0) + cnt);
  };
  const hingeCnt = new Map();
  const runnerCnt = new Map();
  const slidingCnt = new Map();
  const handleCnt = new Map();
  const runnerMapP = new Map();
  const cargoGroupsP = new Set();
  const wasteGroupsP = new Set();
  // Koszt bezpośredni per mebel (klucz: groupId; '' = luźne elementy/wspólne).
  const groupCost = new Map();
  const addGroupCost = (gid, amount) => {
    const v = Number(amount) || 0;
    if (!v) return;
    const key = gid || '';
    groupCost.set(key, (groupCost.get(key) || 0) + v);
  };
  const panelByGroup = new Map();
  const addPanel = (gid, n) => {
    const key = gid || '';
    panelByGroup.set(key, (panelByGroup.get(key) || 0) + (Number(n) || 0));
  };
  const edgeByGroup = new Map();
  const addEdge = (gid, mm) => {
    const v = Number(mm) || 0;
    if (!v) return;
    const key = gid || '';
    edgeByGroup.set(key, (edgeByGroup.get(key) || 0) + v);
  };
  let panelCount = 0;
  let edgeMm = 0;
  store.state.elements.forEach((el) => {
    if (scopeSet && !scopeSet.has(el.id)) return;
    const md = store.materialDef(el.materialId);
    if (md && ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0 && !el.light) {
      const area = ((el.width || 0) * (el.height || 0)) / 1e6;
      const matAmt = area * pricing.boardPriceM2(md);
      matCost += matAmt;
      addGroupCost(el.groupId, matAmt);
      addMatItem(md, el.type === 'drawer' ? (el.frontThickness || md.thickness) : (el.thickness || md.thickness), area);
      panelCount++;
      addPanel(el.groupId, 1);
      const elEdge = edgeLenMm(el);
      edgeMm += elEdge;
      addEdge(el.groupId, elEdge);
    }
    if (el.type === 'appliance' && el.appliance === 'cargo-basket' && el.groupId) cargoGroupsP.add(el.groupId);
    if (el.type === 'appliance' && el.appliance === 'waste-bin' && el.groupId) wasteGroupsP.add(el.groupId);
    if (el.type === 'appliance' && el.appliance === 'gas-lift') { hw.gasLift += 1; addGroupCost(el.groupId, pricing.PRICES.hardware.gasLift || 0); } // siłownik gazowy stelaża podnoszonego (łóżko)
    if (el.handle !== false && ((el.type === 'door' && el.doorType !== 'sliding') || el.type === 'drawer')) {
      const hs = handleById(el.handleModel);
      const handleAmt = pricing.handlePrice(hs) || 0;
      handleCost += handleAmt;
      addGroupCost(el.groupId, handleAmt);
      handleCnt.set(hs.id, (handleCnt.get(hs.id) || 0) + 1);
    }
    if (el.type === 'confirmat') { hw.confirmat++; addGroupCost(el.groupId, pricing.PRICES.hardware.confirmat || 0); }
    else if (el.type === 'eccentric') addEcc(1, el.variant, el.groupId);
    else if (el.type === 'through') addThrough(1, el.variant, el.groupId);
    else if (el.type === 'leg') { hw.legs++; addGroupCost(el.groupId, pricing.PRICES.hardware.legs || 0); }
    else if (el.type === 'drawer') {
      const specP = runnerSpec(el);
      const dsysP = specP.sys;
      const rPriceP = pricing.runnerPrice(dsysP, specP.length) || 0;
      runnerCost += rPriceP;
      addGroupCost(el.groupId, rPriceP);
      const rKeyP = dsysP.id + '|' + specP.length;
      const rEntryP = runnerMapP.get(rKeyP);
      if (rEntryP) rEntryP.count++;
      else runnerMapP.set(rKeyP, { id: dsysP.id, length: specP.length, count: 1, unitPrice: rPriceP });
      runnerCnt.set(dsysP.id, (runnerCnt.get(dsysP.id) || 0) + 1);
      if (el.dimsV === 2 && !dsysP.metal) { const ck = el.connector === 'eccentric' ? 'eccentric' : 'confirmat'; if (ck === 'eccentric') addEcc(12, el.connectorVariant, el.groupId); else { hw.confirmat += 12; addGroupCost(el.groupId, 12 * (pricing.PRICES.hardware.confirmat || 0)); } }
      if (el.dimsV === 2) {
        const dv = drawerDims(el);
        let extraArea = 0, extraCount = 0;
        if (!dv.metal) {
          const sideArea = 2 * dv.boxDepth * dv.sideH + dv.backW * dv.backH;
          extraArea += sideArea; extraCount += 3;
          if (md) addMatItem(md, dv.sideT, sideArea / 1e6);
        }
        const bottomArea = dv.bottomW * dv.bottomD;
        extraArea += bottomArea; extraCount += 1;
        if (md) {
          const extraAmt = (extraArea / 1e6) * pricing.boardPriceM2(md);
          matCost += extraAmt;
          addGroupCost(el.groupId, extraAmt);
          addMatItem(md, dv.bottomT, bottomArea / 1e6);
        }
        panelCount += extraCount;
        addPanel(el.groupId, extraCount);
      }
    }
    else if (el.type === 'door') {
      const model = pricing.hingeModel(el.hingeModel);
      const hcnt = Number(el.hingeCount) || 0;
      const hingeAmt = hcnt * pricing.hingePrice(model);
      hingeCost += hingeAmt;
      addGroupCost(el.groupId, hingeAmt);
      if (hcnt > 0) hingeCnt.set(model.id, (hingeCnt.get(model.id) || 0) + hcnt);
      if (el.doorType === 'flap' || el.hingeType === 'flap') { hw.gasLift += 2; addGroupCost(el.groupId, 2 * (pricing.PRICES.hardware.gasLift || 0)); }
      if (el.doorType === 'sliding') {
        const ss = slidingSystemById(el.slideSystem);
        const slAmt = pricing.slidingPrice(ss) || 0;
        slidingCost += slAmt;
        addGroupCost(el.groupId, slAmt);
        slidingCnt.set(ss.id, (slidingCnt.get(ss.id) || 0) + 1);
      }
    }
  });
  if (!scopeSet) store.state.hardware.forEach((h) => { if (h.type === 'eccentric') addEcc(h.count, null); else hw[h.type] = (hw[h.type] || 0) + h.count; });
  if (cargoGroupsP.size) {
    hw.cargo = (hw.cargo || 0) + cargoGroupsP.size;
    const cargoUnit = pricing.PRICES.hardware.cargo || 0;
    cargoGroupsP.forEach((gid) => addGroupCost(gid, cargoUnit));
  }
  if (wasteGroupsP.size) {
    hw.waste = (hw.waste || 0) + wasteGroupsP.size;
    const wasteUnit = pricing.PRICES.hardware.waste || 0;
    wasteGroupsP.forEach((gid) => addGroupCost(gid, wasteUnit));
  }
  const legacyThrough = Math.max(0, hw.through - throughElCount);
  let fittingCost = hingeCost + runnerCost + slidingCost + handleCost + throughCost;
  Object.keys(hw).forEach((k) => { if (k === 'eccentric' || k === 'through') return; fittingCost += hw[k] * ((pricing.PRICES.hardware[k]) || 0); });
  fittingCost += eccentricCost;
  fittingCost += legacyThrough * ((pricing.PRICES.hardware.through) || 0);

  // Pozycje wyceny: okucia z nazwami i cenami jednostkowymi (suma = fittingCost).
  const fitItems = [];
  const addFit = (key, name, qty, unit, unitPrice) => {
    const q = Number(qty) || 0, up = Number(unitPrice) || 0;
    if (q <= 0) return;
    fitItems.push({ key, name, qty: Math.round(q * 100) / 100, unit, unitPrice: Math.round(up * 100) / 100, amount: Math.round(q * up * 100) / 100 });
  };
  if (hw.confirmat > 0) addFit('confirmat', t('shop.item.confirmat'), hw.confirmat, t('shop.unit.pcs'), pricing.PRICES.hardware.confirmat);
  eccCnt.forEach((cnt, id) => {
    const v = eccentricVariant(id);
    addFit('eccentric', t('shop.item.eccentric') + ' Ø' + v.camDia + ' × ' + v.boltLen + ' mm', cnt, t('shop.unit.pcs'), pricing.eccentricPrice(v.id));
  });
  throughCnt.forEach((cnt, id) => {
    const v = throughVariant(id);
    addFit('through', t('shop.item.through') + ' M' + v.boltDia + ' × ' + v.length + ' mm', cnt, t('shop.unit.pcs'), pricing.throughPrice(v.id));
  });
  if (legacyThrough > 0) addFit('through', t('shop.item.through'), legacyThrough, t('shop.unit.pcs'), pricing.PRICES.hardware.through);
  hingeCnt.forEach((cnt, id) => {
    const model = pricing.hingeModel(id);
    addFit('hinge', t('shop.item.hinge') + ': ' + model.name, cnt, t('shop.unit.pcs'), pricing.hingePrice(model));
  });
  runnerMapP.forEach((x) => {
    const sys = drawerSystemFor({ runner: x.id });
    addFit('runner', t('shop.item.runner') + ': ' + sys.name + ' ' + x.length + ' mm', x.count, t('shop.unit.set'), x.unitPrice);
  });
  slidingCnt.forEach((cnt, id) => {
    const sys = slidingSystemById(id);
    addFit('sliding', t('shop.item.sliding') + ': ' + sys.name, cnt, t('shop.unit.set'), pricing.slidingPrice(sys) || 0);
  });
  handleCnt.forEach((cnt, id) => {
    const hs = handleById(id);
    addFit('handle', t('shop.item.handle') + ': ' + hs.name, cnt, t('shop.unit.pcs'), pricing.handlePrice(hs));
  });
  if (hw.suspension > 0) addFit('suspension', t('shop.item.suspension'), hw.suspension, t('shop.unit.pcs'), pricing.PRICES.hardware.suspension);
  if (hw.cargo > 0) addFit('cargo', t('shop.item.cargo'), hw.cargo, t('shop.unit.set'), pricing.PRICES.hardware.cargo);
  if (hw.waste > 0) addFit('waste', t('shop.item.waste'), hw.waste, t('shop.unit.set'), pricing.PRICES.hardware.waste);
  if (hw.gasLift > 0) addFit('gasLift', t('shop.item.gasLift'), hw.gasLift, t('shop.unit.pcs'), pricing.PRICES.hardware.gasLift);
  if (hw.legs > 0) addFit('legs', t('shop.item.adjustableLeg'), hw.legs, t('shop.unit.pcs'), pricing.PRICES.hardware.legs);

  // --- Robocizna pozycyjna (oklejanie / cięcie / wiercenie / montaż) ---
  let sheets = 0;
  try {
    const plan = cut.computeCutPlan(cut.DEFAULT_BOARD_W, cut.DEFAULT_BOARD_H, cut.DEFAULT_KERF, scope);
    plan.forEach((g) => { sheets += g.count; });
    if (plan.oversize) sheets += plan.oversize.length;
  } catch (e) {}
  if (!sheets && panelCount) {
    const areaM2 = store.state.elements.reduce((s, el) => {
      if (scopeSet && !scopeSet.has(el.id)) return s;
      return s + ((el.width || 0) * (el.height || 0)) / 1e6;
    }, 0);
    sheets = Math.max(1, Math.ceil(areaM2 / ((cut.DEFAULT_BOARD_W * cut.DEFAULT_BOARD_H) / 1e6)));
  }
  let holes = 0;
  let drillMapP = null;
  try {
    drillMapP = computeDrilling(store.state.elements, scopeSet, { groups: store.state.groups });
    holes = countDrillHoles(drillMapP);
  } catch (e) {}
  const holesByGroup = new Map();
  if (drillMapP) {
    Object.keys(drillMapP).forEach((id) => {
      const d = drillMapP[id];
      if (!d) return;
      let n = 0;
      if (d.drawer) ['front', 'side1', 'side2', 'back', 'bottom'].forEach((k) => { if (Array.isArray(d.drawer[k])) n += d.drawer[k].length; });
      else if (Array.isArray(d.whole)) n += d.whole.length;
      if (!n) return;
      const e = store.getEl ? store.getEl(id) : null;
      const key = (e && e.groupId) || '';
      holesByGroup.set(key, (holesByGroup.get(key) || 0) + n);
    });
  }
  const allocate = (weights, totalAmt) => {
    const amt = Number(totalAmt) || 0;
    if (!(amt > 0) || !weights || !weights.size) return;
    let sum = 0;
    weights.forEach((w) => { if (w > 0) sum += w; });
    if (!(sum > 0)) return;
    weights.forEach((w, key) => { if (w > 0) addGroupCost(key, amt * w / sum); });
  };
  const edgeM = edgeMm / 1000;
  const lab = pricing.PRICES.labor;
  const laborItems = [];
  let hours = 0.5;
  let laborCost = 0;
  if (lab && pricing.PRICES.laborEnabled !== false) {
    const addItem = (key, qty, unit, rate, hPerUnit) => {
      const amount = Math.round(qty * rate * 100) / 100;
      const hh = qty * hPerUnit;
      laborItems.push({ key, qty: Math.round(qty * 100) / 100, unit, rate, amount, hours: Math.round(hh * 100) / 100 });
      hours += hh;
      laborCost += amount;
    };
    addItem('edge', edgeM, 'mb', Number(lab.edgePerM) || 0, Number(lab.edgeHoursPerM) || 0);
    addItem('cut', sheets, 'szt.', Number(lab.cutPerSheet) || 0, Number(lab.cutHoursPerSheet) || 0);
    addItem('drill', holes, 'szt.', Number(lab.drillPerHole) || 0, Number(lab.drillHoursPerHole) || 0);
    addItem('assembly', panelCount, 'szt.', Number(lab.assemblyPerItem) || 0, Number(lab.assemblyHoursPerItem) || 0);
    hours = Math.max(0.1, Math.round(hours * 10) / 10);
    laborCost = Math.round(laborCost * 100) / 100;
    const itemAmt = (key) => { const it = laborItems.find((x) => x.key === key); return it ? it.amount : 0; };
    allocate(edgeByGroup, itemAmt('edge'));
    allocate(panelByGroup, itemAmt('cut'));
    allocate(holesByGroup, itemAmt('drill'));
    allocate(panelByGroup, itemAmt('assembly'));
  } else {
    // tryb wsteczny: jedna stawka godzinowa × czas na element
    hours = Math.max(0.5, Math.round(panelCount * pricing.PRICES.laborPerPanel * 10) / 10);
    laborCost = hours * pricing.PRICES.laborRate;
    allocate(panelByGroup, laborCost);
  }
  const direct = matCost + fittingCost + laborCost;
  const marginPct = Number(pricing.PRICES.marginPct) || 0;
  const discountPct = Math.max(0, Math.min(100, Number(pricing.PRICES.discountPct) || 0));
  const vatPct = Number(pricing.PRICES.vatPct) || 0;
  const margin = direct * marginPct / 100;
  const netBeforeDiscount = direct + margin;
  const discount = netBeforeDiscount * discountPct / 100;
  const net = netBeforeDiscount - discount;
  const vat = net * vatPct / 100;
  const gross = net + vat;
  const matItems = Array.from(matItemsMap.values()).map((it) => ({ key: it.key, name: it.name, thickness: it.thickness, qty: it.qty, unit: it.unit, unitPrice: it.unitPrice, amount: Math.round(it.amount * 100) / 100 }));
  const runners = sortRunners(Array.from(runnerMapP.values())).map((x) => Object.assign({}, x, { total: Math.round(x.count * x.unitPrice * 100) / 100 }));
  return { matCost, fittingCost, laborCost, hours, direct, marginPct, discountPct, vatPct, margin, netBeforeDiscount, discount, net, vat, gross, panelCount, laborItems, matItems, fitItems, runners, edgeM, sheets, holes, laborRate: pricing.PRICES.laborRate, laborPerPanel: pricing.PRICES.laborPerPanel, byGroup: groupCost };
}

// Koszt bezpośredni per mebel/grupa (bez marży, rabatu i VAT).
// Zwraca wiersze w kolejności grup projektu + wspólne (luźne elementy, okucia globalne, reszta zaokrągleń).
// Suma direct wierszy + common === totals.direct (z pricingTotals).
export function furnitureBreakdown(scope, totals) {
  const p = totals || pricingTotals(scope);
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const tracked = (p && p.byGroup) || new Map();
  const getDirect = (gid) => Number(tracked.get(gid) || 0) || 0;
  const groups = (store.state && Array.isArray(store.state.groups)) ? store.state.groups : [];
  const elements = (store.state && Array.isArray(store.state.elements)) ? store.state.elements : [];
  const groupEls = new Set();
  elements.forEach((el) => {
    if (scopeSet && !scopeSet.has(el.id)) return;
    if (el && el.groupId) groupEls.add(el.groupId);
  });
  const rows = [];
  const seen = new Set();
  const unnamed = t('quote.perFurniture.unnamed');
  groups.forEach((g) => {
    if (!g || !g.id) return;
    if (scopeSet && !groupEls.has(g.id)) return;
    seen.add(g.id);
    rows.push({ id: g.id, name: g.name || unnamed, direct: getDirect(g.id) });
  });
  groupEls.forEach((gid) => {
    if (seen.has(gid)) return;
    seen.add(gid);
    rows.push({ id: gid, name: unnamed, direct: getDirect(gid) });
  });
  const sumRows = rows.reduce((s, r) => s + r.direct, 0);
  let common = (Number(p.direct) || 0) - sumRows;
  if (Math.abs(common) < 1e-6) common = 0;
  return { rows, common };
}
export function getPricingSettings() { return { marginPct: pricing.PRICES.marginPct, discountPct: pricing.PRICES.discountPct, vatPct: pricing.PRICES.vatPct }; }
export function setPricingSettings(marginPct, vatPct, discountPct) {
  if (marginPct !== undefined) pricing.PRICES.marginPct = Math.max(0, Math.min(300, Number(marginPct) || 0));
  if (vatPct !== undefined) pricing.PRICES.vatPct = Math.max(0, Math.min(100, Number(vatPct) || 0));
  if (discountPct !== undefined) pricing.PRICES.discountPct = Math.max(0, Math.min(100, Number(discountPct) || 0));
}
function laborBreakdownRows(p, cellAttr, zl) {
  if (!p.laborItems || !p.laborItems.length) return '';
  const zl2 = zl || ((n) => Math.round(n) + ' zł');
  return p.laborItems.map((it) => '<tr><td style="padding-left:18px">' + t('price.labor.' + it.key) + ' — ' + it.qty + ' ' + store.escapeHtml(it.unit) + ' × ' + it.rate + ' zł</td><td' + (cellAttr || ' style="text-align:right"') + '>' + zl2(it.amount) + '</td></tr>').join('');
}

function runnerBreakdownRows(p, cellAttr, zl) {
  if (!p.runners || !p.runners.length) return '';
  return p.runners.map((x) => '<tr><td style="padding-left:18px">' + t('bom.runners') + ' — ' + x.count + ' ' + t('bom.pairs') + ' ' + store.escapeHtml(runnerLabel(x)) + ' × ' + zl(x.unitPrice) + '</td><td' + (cellAttr || ' style="text-align:right"') + '>' + zl(x.total) + '</td></tr>').join('');
}

export function pricingHTML(scope) {
  const p = pricingTotals(scope);
  const zl = (n) => Math.round(n).toLocaleString('pl-PL') + ' zł';
  return '<h3 style="margin-top:16px">' + t('price.title') + '</h3><table class="bom"><tbody>' +
    '<tr><td>' + t('price.materials') + '</td><td style="text-align:right">' + zl(p.matCost) + '</td></tr>' +
    '<tr><td>' + t('price.fittings') + '</td><td style="text-align:right">' + zl(p.fittingCost) + '</td></tr>' +
    runnerBreakdownRows(p, ' style="text-align:right"', zl) +
    '<tr><td>' + t('price.labor') + ' (' + p.hours + ' h)</td><td style="text-align:right">' + zl(p.laborCost) + '</td></tr>' +
    laborBreakdownRows(p, ' style="text-align:right"', zl) +
    '<tr><td>' + t('price.direct') + '</td><td style="text-align:right">' + zl(p.direct) + '</td></tr>' +
    '<tr><td>' + t('price.margin') + ' (' + p.marginPct + '%)</td><td style="text-align:right">' + zl(p.margin) + '</td></tr>' +
    (p.discount > 0 ? '<tr><td>' + t('price.discount') + ' (' + p.discountPct + '%)</td><td style="text-align:right">−' + zl(p.discount) + '</td></tr>' : '') +
    '<tr><td>' + t('price.net') + '</td><td style="text-align:right">' + zl(p.net) + '</td></tr>' +
    '<tr><td>' + t('price.vat') + ' (' + p.vatPct + '%)</td><td style="text-align:right">' + zl(p.vat) + '</td></tr>' +
    '<tr><td><b>' + t('price.gross') + '</b></td><td style="text-align:right"><b>' + zl(p.gross) + '</b></td></tr>' +
    '</tbody></table>';
}
export function offerHTML(opts) {
  const o = opts || {};
  const scope = o.scope || null;
  const p = pricingTotals(scope);
  const r = computeBOM(scope);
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
  html += laborBreakdownRows(p, ' class="r"', zl);
  if (p.discount > 0) html += '<tr><td>' + t('offer.discount') + ' (' + p.discountPct + '%)</td><td class="r">−' + zl(p.discount) + '</td></tr>';
  html += '<tr><td>' + t('offer.net') + '</td><td class="r">' + zl(p.net) + '</td></tr>';
  html += '<tr><td>' + t('offer.vat') + ' (' + p.vatPct + '%)</td><td class="r">' + zl(p.vat) + '</td></tr>';
  html += '<tr class="tot"><td>' + t('offer.gross') + '</td><td class="r">' + zl(p.gross) + '</td></tr>';
  html += '</tbody></table>';
  html += '<div class="foot">' + t('offer.foot') + '</div></body></html>';
  return html;
}
