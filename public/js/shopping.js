// Lista zakupów (DIY) — konkretne pozycje z ilościami i orientacyjnymi cenami.
// Źródła: BOM (bom.js), rozkrój płyt (cut.js), ceny (pricing.js).
import * as store from './store.js';
import * as bom from './bom.js';
import * as cut from './cut.js';
import * as pricing from './pricing.js';
import { t } from './i18n.js';
import { drawerSystemFor, drawerDims } from './drawer-systems.js';
import { slidingSystemById } from './sliding-systems.js';
import { handleById } from './handles.js';
import { eccentricVariant, throughVariant } from './connectors.js';
import { confirmatSku, eccentricSku, throughSku, hingeSku, runnerSku, handleSku, slidingSku, hardwareSku } from './fitting-skus.js';

function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function zl(n) { return r2(n).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' zł'; }
function qtyFmt(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('pl-PL', { maximumFractionDigits: 2 }); }
function shopPrice(key, fallback) {
  const sp = pricing.PRICES.shop || {};
  const v = sp[key];
  return v != null ? Number(v) : fallback;
}
function scopedElements(scope) {
  const set = store.scopeIds ? store.scopeIds(scope) : null;
  return (store.state.elements || []).filter((el) => !set || set.has(el.id));
}

// Długość okleiny w mm per grubość płyty.
function edgeLengthsByThickness(els) {
  const byT = new Map();
  const add = (th, mm) => {
    if (!(mm > 0)) return;
    const k = Math.round(Number(th) || 18);
    byT.set(k, (byT.get(k) || 0) + mm);
  };
  els.forEach((el) => {
    if ((el.type === 'panel' || el.type === 'door') && !el.light) {
      const eb = el.edgeBanding || {};
      const w = Number(el.width) || 0, h = Number(el.height) || 0;
      let len = 0;
      if (eb.top) len += w;
      if (eb.bottom) len += w;
      if (eb.left) len += h;
      if (eb.right) len += h;
      add(el.thickness || 18, len);
    } else if (el.type === 'drawer') {
      if (el.dimsV === 2) {
        const dv = drawerDims(el);
        add(dv.frontT, 2 * (dv.frontW + dv.frontH));
        if (!dv.metal) {
          add(dv.sideT, 2 * (dv.boxDepth + dv.sideH));
          if (dv.backH > 0) add(dv.sideT, dv.backW);
        }
      } else {
        const w = Number(el.width) || 0, h = Number(el.height) || 0;
        add(el.thickness || el.frontThickness || 18, 2 * (w + h));
      }
    }
  });
  return byT;
}

export function computeShopping(scope, opts) {
  const o = opts || {};
  const boardMode = o.boardMode === 'cut' ? 'cut' : 'sheets';
  const els = scopedElements(scope);
  const b = bom.computeBOM(scope);
  const groups = [];
  const addGroup = (id, label, items) => { if (items.length) groups.push({ id, label, items }); };

  // 1) PŁYTY — arkusze 2800×2070 wg rozkroju per materiał albo wariant cięty na wymiar (m²).
  const bw = cut.DEFAULT_BOARD_W, bh = cut.DEFAULT_BOARD_H, kerf = cut.DEFAULT_KERF;
  const boardArea = (bw * bh) / 1e6;
  const plan = cut.computeCutPlan(bw, bh, kerf, scope);
  const boardItems = [];
  const matById = (id) => (store.state.materials || []).find((m) => m.id === id) || null;
  const matByName = (name, t2) => (store.state.materials || []).find((m) => m.name === name && Math.abs((m.thickness || 18) - t2) < 0.01) || null;
  const isBackMat = (md, matName, th) => (md && md.id === 'm-mdf3') || (th <= 5 && /mdf|hdf/i.test(matName || ''));
  const seenBoards = new Set();
  plan.forEach((g) => {
    const md = matById(g.matId) || matByName(g.mat, g.t);
    if (isBackMat(md, g.mat, g.t)) return; // plecy osobno (sekcja Okucia)
    const priceM2 = pricing.boardPriceM2(md);
    const sheets = g.count;
    const area = r2((g.usedArea || 0) / 1e6);
    seenBoards.add(g.mat + '|' + g.t);
    if (boardMode === 'cut') {
      boardItems.push({
        group: 'boards', name: t('shop.item.boardCut') + ': ' + g.mat + ' ' + g.t + ' mm',
        qty: area, unit: t('shop.unit.m2'), unitPrice: r2(priceM2), total: r2(area * priceM2),
        note: t('shop.note.formats') + ': ' + sheets
      });
    } else {
      const up = r2(boardArea * priceM2);
      boardItems.push({
        group: 'boards', name: t('shop.item.boardSheet') + ': ' + g.mat + ' ' + g.t + ' mm',
        qty: sheets, unit: t('shop.unit.sheet'), unitPrice: up, total: r2(sheets * up),
        note: bw + '×' + bh + ' mm'
      });
    }
  });
  // Formatki większe niż arkusz / nietypowe (np. blat narożny L) — do wyceny na wymiar (wg m² materiału).
  (plan.oversize || []).forEach((p) => {
    const md = matById(p.matId) || matByName(p.mat, p.t);
    const priceM2 = pricing.boardPriceM2(md);
    const area = r2(((Number(p.w) || 0) * (Number(p.h) || 0)) / 1e6);
    boardItems.push({
      group: 'boards', name: t('shop.item.boardCustom') + ': ' + p.name,
      qty: area, unit: t('shop.unit.m2'), unitPrice: r2(priceM2), total: r2(area * priceM2),
      note: t('shop.note.custom') + ' (' + p.w + '×' + p.h + ' mm)'
    });
  });
  // Fallback: materiały z BOM, których nie objął rozkrój (np. same ramy).
  (b.materials || []).forEach((m) => {
    if (seenBoards.has(m.name + '|' + m.thickness)) return;
    if (isBackMat(matById(m.id), m.name, m.thickness)) return;
    const md = matById(m.id) || matByName(m.name, m.thickness);
    const priceM2 = pricing.boardPriceM2(md);
    const area = r2(m.area || 0);
    seenBoards.add(m.name + '|' + m.thickness);
    if (boardMode === 'cut') {
      boardItems.push({ group: 'boards', name: t('shop.item.boardCut') + ': ' + m.name + ' ' + m.thickness + ' mm', qty: area, unit: t('shop.unit.m2'), unitPrice: r2(priceM2), total: r2(area * priceM2), note: t('shop.note.formats') + ': 1' });
    } else {
      const up = r2(boardArea * priceM2);
      const sheets = Math.max(1, Math.ceil(area / boardArea));
      boardItems.push({ group: 'boards', name: t('shop.item.boardSheet') + ': ' + m.name + ' ' + m.thickness + ' mm', qty: sheets, unit: t('shop.unit.sheet'), unitPrice: up, total: r2(sheets * up), note: bw + '×' + bh + ' mm' });
    }
  });
  addGroup('boards', t('shop.group.boards'), boardItems);

  // 2) OKLEINA — mb wg krawędzi/okleiny z BOM.
  const edgeByT = edgeLengthsByThickness(els);
  const edgeItems = [];
  let edgeMeters = 0;
  Array.from(edgeByT.keys()).sort((a, c) => a - c).forEach((th) => {
    const mb = r2(edgeByT.get(th) / 1000);
    if (mb <= 0) return;
    edgeMeters += mb;
    const up = r2(shopPrice('edgeTapePerM', 3.0));
    edgeItems.push({ group: 'edging', name: t('shop.item.edgeTape') + ' — ' + th + ' mm', qty: mb, unit: t('shop.unit.mb'), unitPrice: up, total: r2(mb * up), note: '' });
  });
  addGroup('edging', t('shop.group.edging'), edgeItems);

  // 3) OKUCIA — z BOM: konfirmaty, mimośrody, zawiasy wg modelu, prowadnice, drzwi przesuwne, uchwyty, zawieszenia, cargo, plecy.
  const fitItems = [];
  const hw = b.hardware || {};
  if (hw.confirmat > 0) {
    const up = r2(pricing.PRICES.hardware.confirmat);
    fitItems.push({ group: 'fittings', sku: confirmatSku(), name: t('shop.item.confirmat'), qty: hw.confirmat, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(hw.confirmat * up), note: '' });
  }
  if (b.eccentricVariants && b.eccentricVariants.length) {
    b.eccentricVariants.forEach(([id, cnt]) => {
      const v = eccentricVariant(id);
      const up = r2(pricing.eccentricPrice(v.id));
      fitItems.push({ group: 'fittings', sku: eccentricSku(id), name: t('shop.item.eccentric') + ' Ø' + v.camDia + ' × ' + v.boltLen + ' mm', qty: cnt, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(cnt * up), note: '' });
    });
  } else if (hw.eccentric > 0) {
    const up = r2(pricing.PRICES.hardware.eccentric);
    fitItems.push({ group: 'fittings', sku: eccentricSku(null), name: t('shop.item.eccentric'), qty: hw.eccentric, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(hw.eccentric * up), note: '' });
  }
  const throughList = (b.throughVariants || []);
  let throughInVariants = 0;
  throughList.forEach(([id, cnt]) => {
    const v = throughVariant(id);
    const up = r2(pricing.throughPrice(v.id));
    throughInVariants += cnt;
    fitItems.push({ group: 'fittings', sku: throughSku(id), name: t('shop.item.through') + ' M' + v.boltDia + ' × ' + v.length + ' mm', qty: cnt, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(cnt * up), note: '' });
  });
  const legacyThrough = Math.max(0, (Number(hw.through) || 0) - throughInVariants);
  if (legacyThrough > 0) {
    const up = r2((pricing.PRICES.hardware && pricing.PRICES.hardware.through) || 0.8);
    fitItems.push({ group: 'fittings', sku: throughSku(null), name: t('shop.item.through'), qty: legacyThrough, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(legacyThrough * up), note: '' });
  }
  // zawiasy wg typów/modeli
  const hingeMap = new Map();
  els.forEach((el) => {
    if (el.type !== 'door' || el.light) return;
    const cnt = Number(el.hingeCount) || 0;
    if (cnt <= 0) return;
    const model = pricing.hingeModel(el.hingeModel);
    hingeMap.set(model.id, (hingeMap.get(model.id) || 0) + cnt);
  });
  hingeMap.forEach((cnt, id) => {
    const model = pricing.hingeModel(id);
    const up = r2(pricing.hingePrice(model) || 0);
    fitItems.push({ group: 'fittings', sku: hingeSku(model), name: t('shop.item.hinge') + ': ' + model.name, qty: cnt, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(cnt * up), note: '' });
  });
  // prowadnice szuflad wg systemu i długości (tylko standardowe długości z katalogu)
  (b.runners || []).forEach((x) => {
    const id = x.id != null ? x.id : x[0];
    const length = x.length != null ? x.length : x[1];
    const cnt = x.count != null ? x.count : x[2];
    const sys = drawerSystemFor({ runner: id });
    const up = r2(pricing.runnerPrice(sys, length) || 0);
    fitItems.push({ group: 'fittings', sku: runnerSku(sys, length), name: t('shop.item.runner') + ': ' + sys.name + ' ' + length + ' mm', qty: cnt, unit: t('shop.unit.set'), unitPrice: up, total: r2(cnt * up), note: '' });
  });
  // systemy drzwi przesuwnych
  (b.sliding || []).forEach(([id, cnt]) => {
    const sys = slidingSystemById(id);
    const up = r2(pricing.slidingPrice(sys) || 0);
    fitItems.push({ group: 'fittings', sku: slidingSku(sys), name: t('shop.item.sliding') + ': ' + sys.name, qty: cnt, unit: t('shop.unit.set'), unitPrice: up, total: r2(cnt * up), note: '' });
  });
  // uchwyty
  (b.handles || []).forEach(([id, cnt]) => {
    const hs = handleById(id);
    const up = r2(pricing.handlePrice(hs) || 0);
    fitItems.push({ group: 'fittings', sku: handleSku(id), name: t('shop.item.handle') + ': ' + hs.name, qty: cnt, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(cnt * up), note: '' });
  });
  if (hw.suspension > 0) {
    const up = r2(pricing.PRICES.hardware.suspension);
    fitItems.push({ group: 'fittings', sku: hardwareSku('suspension'), name: t('shop.item.suspension'), qty: hw.suspension, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(hw.suspension * up), note: '' });
  }
  if (hw.cargo > 0) {
    const up = r2(pricing.PRICES.hardware.cargo);
    fitItems.push({ group: 'fittings', sku: hardwareSku('cargo'), name: t('shop.item.cargo'), qty: hw.cargo, unit: t('shop.unit.set'), unitPrice: up, total: r2(hw.cargo * up), note: '' });
  }
  if (hw.waste > 0) {
    const up = r2(pricing.PRICES.hardware.waste || shopPrice('waste', 240));
    fitItems.push({ group: 'fittings', sku: hardwareSku('waste'), name: t('shop.item.waste'), qty: hw.waste, unit: t('shop.unit.set'), unitPrice: up, total: r2(hw.waste * up), note: '' });
  }
  if (hw.gasLift > 0) {
    const up = r2(pricing.PRICES.hardware.gasLift || 35);
    fitItems.push({ group: 'fittings', sku: hardwareSku('gasLift'), name: t('shop.item.gasLift'), qty: hw.gasLift, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(hw.gasLift * up), note: '' });
  }
  if (hw.legs > 0) {
    const up = r2(pricing.PRICES.hardware.legs || shopPrice('leg', 13));
    fitItems.push({ group: 'fittings', sku: hardwareSku('legs'), name: t('shop.item.adjustableLeg'), qty: hw.legs, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(hw.legs * up), note: '' });
  }
  // nóżki (elementy nazwane jak nóżki w szablonach)
  const legRx = /(nóżk|nozk|nóżka|nozka|\bleg\b|bed leg)/i;
  const legCount = (b.rows || []).filter((row) => legRx.test(String(row.name || ''))).length;
  if (legCount > 0) {
    const up = r2(shopPrice('leg', 13));
    fitItems.push({ group: 'fittings', name: t('shop.item.leg'), qty: legCount, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(legCount * up), note: t('shop.note.est') });
  }
  // plecy (HDF/MDF 3 mm) — area z BOM
  let backArea = 0;
  (b.rows || []).forEach((row) => {
    const md = matById(row.matId) || matByName(row.mat, row.t);
    if (isBackMat(md, row.mat, row.t)) backArea += ((Number(row.w) || 0) * (Number(row.h) || 0)) / 1e6;
  });
  if (backArea > 0) {
    const backMd = matById('m-mdf3');
    const backOv = pricing.shopOverride('backPerM2');
    const up = r2(backOv != null ? backOv : (backMd ? pricing.boardPriceM2(backMd) || shopPrice('backPerM2', 20) : shopPrice('backPerM2', 20)));
    const area = r2(backArea);
    fitItems.push({ group: 'fittings', name: t('shop.item.back'), qty: area, unit: t('shop.unit.m2'), unitPrice: up, total: r2(area * up), note: '' });
  }
  addGroup('fittings', t('shop.group.fittings'), fitItems);

  // 3b) AGD KUCHENNE (zlew, piekarnik, płyta, okap itd.) — elementy oznaczone kitchenRun.
  const agdItems = [];
  const AGD_PRICE = { oven: ['ovenBuilt', 1800], cooktop: ['inductionHob', 900], sink: ['kitchenSink', 450], hoodbuilt: ['hoodBuilt', 600], dishwasher: ['dishwasher', 1600] };
  const agdSeen = new Map();
  els.forEach((el) => {
    if (!el || !el.kitchenRun) return;
    if (el.type !== 'appliance' && el.type !== 'model') return;
    const key = (el.appliance || el.model || el.name) + '|' + Math.round(el.width || 0) + 'x' + Math.round(el.height || 0) + 'x' + Math.round(el.depth || 0);
    if (!agdSeen.has(key)) agdSeen.set(key, { el, qty: 0 });
    agdSeen.get(key).qty++;
  });
  agdSeen.forEach(({ el, qty }) => {
    const mdef = AGD_PRICE[el.appliance] || ['agd', 0];
    const up = r2(shopPrice(mdef[0], mdef[1]));
    agdItems.push({
      group: 'agd', name: el.name + ' (' + Math.round(el.width || 0) + '×' + Math.round(el.height || 0) + '×' + Math.round(el.depth || 0) + ' mm)',
      qty, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(qty * up), note: t('shop.note.est')
    });
  });
  addGroup('agd', t('shop.group.agd'), agdItems);

  // 4) AKCESORIA — klej, kołki, taśma.
  const accItems = [];
  if (edgeMeters > 0) {
    const qty = Math.max(1, Math.ceil(edgeMeters / 40));
    const up = r2(shopPrice('glue', 24));
    accItems.push({ group: 'accessories', name: t('shop.item.glue'), qty, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(qty * up), note: t('shop.note.est') });
  }
  const connCnt = (Number(hw.confirmat) || 0) + (Number(hw.eccentric) || 0);
  if (connCnt > 0) {
    const up = r2(shopPrice('dowel', 0.18));
    accItems.push({ group: 'accessories', name: t('shop.item.dowel'), qty: connCnt, unit: t('shop.unit.pcs'), unitPrice: up, total: r2(connCnt * up), note: t('shop.note.est') });
  }
  if (backArea > 0) {
    const qty = Math.max(1, Math.ceil(backArea / 3));
    const up = r2(shopPrice('tapeRoll', 14));
    accItems.push({ group: 'accessories', name: t('shop.item.tape'), qty, unit: t('shop.unit.roll'), unitPrice: up, total: r2(qty * up), note: t('shop.note.est') });
  }
  addGroup('accessories', t('shop.group.accessories'), accItems);

  let net = 0;
  groups.forEach((g) => g.items.forEach((it) => { net += it.total; }));
  net = r2(net);
  const ps = bom.getPricingSettings();
  const vatPct = Number(ps.vatPct) || 0;
  const vat = r2(net * vatPct / 100);
  const gross = r2(net + vat);
  return { groups, totals: { net, vat, vatPct, gross }, boardMode };
}

export function shopHTML(scope, opts) {
  const data = computeShopping(scope, opts);
  const esc = store.escapeHtml;
  if (!data.groups.length) return '<p>' + esc(t('shop.empty')) + '</p>';
  let html = '<p class="shop-note">' + esc(t('shop.note')) + '</p>';
  html += '<p class="hint shop-sku-note">' + esc(t('shop.skuNote')) + '</p>';
  html += '<table class="bom shop-table"><thead><tr>' +
    '<th>' + esc(t('shop.col.group')) + '</th><th>' + esc(t('shop.col.item')) + '</th><th>' + esc(t('shop.col.qty')) + '</th><th>' + esc(t('shop.col.unit')) + '</th><th>' + esc(t('shop.col.price')) + '</th><th>' + esc(t('shop.col.total')) + '</th></tr></thead><tbody>';
  data.groups.forEach((g) => {
    g.items.forEach((it, idx) => {
      const note = it.note ? ' <span class="shop-sub">(' + esc(it.note) + ')</span>' : '';
      const skuHtml = it.sku ? ' <span class="shop-sku">[' + esc(t('shop.sku')) + ': ' + esc(it.sku) + ']</span>' : '';
      html += '<tr data-group="' + g.id + '">' +
        '<td>' + (idx === 0 ? '<b>' + esc(g.label) + '</b>' : '') + '</td>' +
        '<td>' + esc(it.name) + note + skuHtml + '</td>' +
        '<td style="text-align:right">' + esc(qtyFmt(it.qty)) + '</td>' +
        '<td>' + esc(it.unit) + '</td>' +
        '<td style="text-align:right">' + esc(zl(it.unitPrice)) + '</td>' +
        '<td style="text-align:right">' + esc(zl(it.total)) + '</td></tr>';
    });
  });
  html += '</tbody></table>';
  html += '<table class="bom shop-sum" style="margin-top:12px;max-width:420px;margin-left:auto"><tbody>' +
    '<tr><td>' + esc(t('shop.sum.net')) + '</td><td style="text-align:right">' + esc(zl(data.totals.net)) + '</td></tr>' +
    '<tr><td>' + esc(t('shop.sum.vat')) + ' (' + data.totals.vatPct + '%)</td><td style="text-align:right">' + esc(zl(data.totals.vat)) + '</td></tr>' +
    '<tr><td><b>' + esc(t('shop.sum.gross')) + '</b></td><td style="text-align:right"><b>' + esc(zl(data.totals.gross)) + '</b></td></tr>' +
    '</tbody></table>';
  return html;
}

export function shopCSV(scope, opts) {
  const data = computeShopping(scope, opts);
  const L = ['Grupa;Pozycja;SKU;Ilosc;Jednostka;Cena jedn. netto;Suma netto'];
  data.groups.forEach((g) => {
    g.items.forEach((it) => {
      L.push([g.label, it.name, it.sku || '', String(r2(it.qty)).replace('.', ','), it.unit, String(r2(it.unitPrice)).replace('.', ','), String(r2(it.total)).replace('.', ',')].join(';'));
    });
  });
  L.push('');
  L.push('Netto;' + String(data.totals.net).replace('.', ','));
  L.push('VAT ' + data.totals.vatPct + '%;' + String(data.totals.vat).replace('.', ','));
  L.push('Brutto;' + String(data.totals.gross).replace('.', ','));
  L.push('');
  L.push(t('shop.note'));
  return L.join('\n');
}
