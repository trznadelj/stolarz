import * as store from './store.js';
import { contourPoints } from './poly-contour.js'; // S593: kontur płyty wielokątnej (z łukami) do rozkroju/DXF
import { drawerDims } from './drawer-systems.js';
import { t } from './i18n.js';
import { tf } from './util.js';
import { panelCode } from './panel-ids.js';
import { computeDrilling, layerForHole } from './drilling.js';
import { isDecorFurniture } from './decor-furniture.js';
import { normalizeFrontStyle, normalizeFrontEdge, ramiakParts, RAMIAK_PANEL_MAT } from './front-style.js'; // S620: ramiak + obróbka frontów

export const DEFAULT_BOARD_W = 2800;
export const DEFAULT_BOARD_H = 2070;
export const DEFAULT_KERF = 5;
export const DEFAULT_TRIM = 10;

// Standardowy format płyty meblowej w PL: 2800 × 2070 mm.
export const HALF_BOARD_W = 1400;
export const HALF_BOARD_H = 2070;

export const BOARD_FORMATS = [
  { id: '2800x2070', w: 2800, h: 2070, nameKey: 'cut.format.std', fraction: 1 },
  { id: '1400x2070', w: HALF_BOARD_W, h: HALF_BOARD_H, nameKey: 'cut.format.half', fraction: 0.5 }
];

// Połowa płyty meblowej 1400×2070 mm (cięcie w poprzek szerokości arkusza 2800×2070).
export function isHalfBoard(w, h) { return Number(w) === HALF_BOARD_W && Number(h) === HALF_BOARD_H; }
export function boardFraction(w, h) {
  const full = DEFAULT_BOARD_W * DEFAULT_BOARD_H;
  return full > 0 ? (Number(w) * Number(h)) / full : 1;
}

// Kryteria optymalizacji:
//  ideal — ułożenie idealne (najmniej arkuszy, potem najbardziej zwarty ostatni arkusz),
//  cuts  — najmniej cięć (najmniej arkuszy, potem najmniej cięć gilotynowych),
//  waste — minimalny odpad (najmniej arkuszy, potem największy pojedynczy odpad do ponownego użycia).
export const CUT_CRITERIA = ['ideal', 'cuts', 'waste'];
export const DEFAULT_CRITERION = 'ideal';

function normCriterion(c) {
  return CUT_CRITERIA.indexOf(c) >= 0 ? c : DEFAULT_CRITERION;
}

export function collectPanels(scope) {
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const panels = [];
  let nr = 0;
  store.state.elements.forEach((el) => {
    if (scopeSet && !scopeSet.has(el.id)) return;
    if (isDecorFurniture(el)) return; // S599: dekoracje ruchome poza rozkrojem
    const md = store.materialDef(el.materialId);
    const matName = md ? md.name : '?';
    const w = Math.round(el.width || 0), h = Math.round(el.height || 0);
    if (w <= 0 || h <= 0) return;
    const hasGrain = store.materialHasGrain(md);
    const rotatable = !hasGrain; // płyta jednolita (bez kierunku usłojenia) może być obracana
    // S469: ramy (frame) mają pozycję w BOM — liczymy numer, żeby P w rozkroju = P w BOM/etykiecie.
    if (el.type === 'frame') { nr++; return; }
    if ((el.type === 'panel' || el.type === 'door') && !el.light && !el.softPanel) { // S434: tkaniny (softPanel) poza rozkrojem, jak w BOM (S416)
      const cutListC = (Array.isArray(el.cutouts) && el.cutouts.length) ? el.cutouts : (el.cutout ? [el.cutout] : []);
      const cutSuffix = cutListC.length ? ' (' + cutListC.map((c) => t(c.type === 'sink' ? 'bom.cutSink' : (c.type === 'hob' ? 'bom.cutHob' : 'bom.cutCustom'))).join(', ') + ')' : '';
      const fStyleC = normalizeFrontStyle(el.frontStyle), fEdgeC = normalizeFrontEdge(el.frontEdge);
      const machC = fEdgeC !== 'straight' ? t('front.edge.' + fEdgeC) : ''; // S620: obróbka/uwaga w liście cięcia
      const isRamiakC = (el.type === 'door' || el.type === 'panel') && fStyleC === 'ramiak' && !el.glassFront;
      if (isRamiakC) {
        // S620: ramiak w rozkroju = 4 listwy ramy (18 mm) + płycina MDF 6 mm (osobne pozycje, jak w BOM)
        const sp = ramiakParts(el.width, el.height, el.thickness || 18);
        const barKeys = { left: 'front.part.frame.left', right: 'front.part.frame.right', top: 'front.part.frame.top', bottom: 'front.part.frame.bottom' };
        const ebR = el.noEdgeBands ? null : (el.edgeBanding ? Object.assign({}, el.edgeBanding) : null);
        sp.bars.forEach((b, bi) => {
          nr++;
          const bw = Math.round(b.w), bh = Math.round(b.h), bt = Math.round(el.thickness || 18);
          panels.push({ nr: 'P' + nr, code: panelCode({ nr: 'P' + nr, w: bw, h: bh, t: bt }, { project: store.state && store.state.name }), elId: el.id, name: el.name + ' — ' + t(barKeys[b.id] || 'front.part.frame.left'), w: bw, h: bh, t: bt, mat: matName, matId: el.materialId, grain: hasGrain ? (el.grain || 0) : 0, grainDir: hasGrain ? ((el.grain === 90) ? 90 : 0) : null, rotatable, edgeBanding: ebR, machining: machC, origW: bw, origH: bh, part: 'frame' });
        });
        const mdfMd = store.materialDef(RAMIAK_PANEL_MAT) || { name: 'MDF 6 mm' };
        nr++;
        const pw = Math.round(sp.panel.w), ph = Math.round(sp.panel.h), pt = sp.panel.t;
        panels.push({ nr: 'P' + nr, code: panelCode({ nr: 'P' + nr, w: pw, h: ph, t: pt }, { project: store.state && store.state.name }), elId: el.id, name: el.name + ' — ' + tf('front.part.mdfPanel', { t: pt }), w: pw, h: ph, t: pt, mat: mdfMd.name, matId: RAMIAK_PANEL_MAT, grain: 0, grainDir: null, rotatable: true, edgeBanding: null, machining: machC, origW: pw, origH: ph, part: 'panel' });
      } else {
        nr++;
        panels.push({ nr: 'P' + nr, code: panelCode({ nr: 'P' + nr, w, h, t: el.thickness || 18 }, { project: store.state && store.state.name }), elId: el.id, name: el.name + cutSuffix, w, h, t: el.thickness || 18, mat: matName, matId: el.materialId, grain: hasGrain ? (el.grain || 0) : 0, grainDir: hasGrain ? ((el.grain === 90) ? 90 : 0) : null, rotatable, edgeBanding: el.noEdgeBands ? null : (el.edgeBanding ? Object.assign({}, el.edgeBanding) : null), large: !!el.large, poly: !!el.poly, polyContour: el.poly ? contourPoints(el.poly, el.polyRadii) : null, polyWarning: el.poly ? t('cut.polyWarning') : '', machining: machC, frontEdge: fEdgeC !== 'straight' ? fEdgeC : '', origW: w, origH: h });
      }
    } else if (el.type === 'drawer') {
      if (el.dimsV === 2) {
        const dv = drawerDims(el);
        // S457: front szuflady w materiale frontów (jeśli różny od korpusu).
        const frontMatId = el.frontMaterial || el.materialId;
        const frontMd = frontMatId !== el.materialId ? store.materialDef(frontMatId) : md;
        const frontMatName = frontMd ? frontMd.name : matName;
        const frontHasGrain = store.materialHasGrain(frontMd);
        // S217: oklejanie części szuflady wg BOM (front: 4 krawędzie, bok: góra + przód, tył: góra, dno: brak).
        const EB_FRONT = { top: true, bottom: true, left: true, right: true };
        const EB_SIDE = { top: true, bottom: false, left: true, right: false };
        const EB_BACK = { top: true, bottom: false, left: false, right: false };
        const push = (suffix, pw, ph, pt, grain, edging, isFront, holePart) => {
          nr++;
          const pm = isFront && frontMd ? frontMd : md;
          const pMatId = isFront ? frontMatId : el.materialId;
          const pMatName = isFront ? frontMatName : matName;
          const pHasGrain = isFront ? frontHasGrain : hasGrain;
          panels.push({ nr: 'P' + nr, code: panelCode({ nr: 'P' + nr, w: Math.round(pw), h: Math.round(ph), t: pt }, { project: store.state && store.state.name }), elId: el.id, name: el.name + ' — ' + suffix, w: Math.round(pw), h: Math.round(ph), t: pt, mat: pMatName, matId: pMatId, grain: grain === 90 ? 90 : 0, grainDir: pHasGrain ? (grain === 90 ? 90 : 0) : null, rotatable: pHasGrain ? false : rotatable, edgeBanding: edging || null, holePart: holePart || null, origW: Math.round(pw), origH: Math.round(ph) });
        };
        push('front', dv.frontW, dv.frontH, dv.frontT, frontHasGrain ? store.drawerFrontGrain(el) : 0, EB_FRONT, true, 'front');
        if (!dv.metal) {
          push('bok', dv.boxDepth, dv.sideH, dv.sideT, 0, EB_SIDE, false, 'side1');
          push('bok', dv.boxDepth, dv.sideH, dv.sideT, 0, EB_SIDE, false, 'side2');
          if (dv.backH > 0) push('tył', dv.backW, dv.backH, dv.sideT, 0, EB_BACK, false, 'back');
        }
        push('dno', dv.bottomW, dv.bottomD, dv.bottomT, 0, null, false, 'bottom');
      } else {
        nr++;
        const fId = el.frontMaterial || el.materialId;
        const fMd = fId !== el.materialId ? store.materialDef(fId) : md;
        const fHasGrain = store.materialHasGrain(fMd);
        panels.push({ nr: 'P' + nr, code: panelCode({ nr: 'P' + nr, w, h, t: el.frontThickness || 18 }, { project: store.state && store.state.name }), elId: el.id, name: el.name, w, h, t: el.frontThickness || 18, mat: fMd ? fMd.name : matName, matId: fId, grain: fHasGrain ? store.drawerFrontGrain(el) : 0, grainDir: fHasGrain ? (store.drawerFrontGrain(el) === 90 ? 90 : 0) : null, rotatable: fHasGrain ? false : rotatable, edgeBanding: null, holePart: 'front', origW: w, origH: h });
      }
    }
  });
  // S569: otwory i wyciecia z computeDrilling trafiaja na formatke (DXF/CNC i podglad rozkroju).
  let drillMap = {};
  try { drillMap = computeDrilling(store.state.elements, scopeSet, { groups: store.state.groups }); } catch (e) { drillMap = {}; }
  panels.forEach((p) => {
    p.holes = [];
    const d = p.elId ? drillMap[p.elId] : null;
    if (!d) return;
    if (d.drawer && p.holePart) p.holes = d.drawer[p.holePart] || d.whole || [];
    else if (Array.isArray(d.whole)) p.holes = d.whole;
  });
  return panels;
}

function r1c(v) { return Math.round(v * 10) / 10; }

// Pakowanie gilotynowe: wolne prostokąty w każdym arkuszu, każde cięcie przez cały
// bieżący prostokąt (drzewo cięć = kolejność cięć na pile). Rzaz wliczany w każdym cięciu.
// opts: { allowRot, ignoreGrain }
function packAttempt(items, cmp, rule, boardW, boardH, kerf, trim, opts) {
  const o = opts || {};
  const allowRot = o.allowRot !== false;
  const ignoreGrain = !!o.ignoreGrain;
  const collectWaste = !!o.collectWaste; // S611: odpadki (wolne prostokąty) do magazynu resztek
  const margin = trim > 0 ? trim + kerf / 2 : 0; // cięcie formatujące pochłania rzaz za linią trim
  const W = boardW - 2 * margin, H = boardH - 2 * margin;
  if (W <= 0 || H <= 0) return null;
  const sorted = items.slice().sort(cmp);
  const boards = [];
  const makeBoard = () => {
    const root = { x: margin, y: margin, w: W, h: H, free: true };
    const b = { root, free: [root], placed: [] };
    boards.push(b);
    return b;
  };
  const fits = (fr, cw, ch) => cw <= fr.w + 0.001 && ch <= fr.h + 0.001;
  const canRotate = (item) => allowRot && (item.rotatable !== false || ignoreGrain);
  const optionsFor = (item) => {
    const opts2 = [{ w: item.w, h: item.h, rot: false }];
    if (canRotate(item) && item.w !== item.h) opts2.push({ w: item.h, h: item.w, rot: true });
    return opts2;
  };
  for (const item of sorted) {
    let best = null;
    for (let bi = 0; bi < boards.length; bi++) {
      const b = boards[bi];
      for (let fi = 0; fi < b.free.length; fi++) {
        const fr = b.free[fi];
        for (const op of optionsFor(item)) {
          const cw = op.w + kerf, ch = op.h + kerf;
          if (!fits(fr, cw, ch)) continue;
          const lw = fr.w - cw, lh = fr.h - ch;
          const shortS = Math.min(lw, lh), longS = Math.max(lw, lh);
          let score;
          if (rule === 0) score = [shortS, longS];
          else if (rule === 1) score = [lw * lh, shortS];
          else score = [longS, shortS];
          if (!best || score[0] < best.score[0] - 1e-6 || (Math.abs(score[0] - best.score[0]) < 1e-6 && score[1] < best.score[1] - 1e-6)) {
            best = { bi, fr, o: op, cw, ch, score };
          }
        }
      }
    }
    if (!best) {
      const nb = makeBoard();
      const fr = nb.root;
      for (const op of optionsFor(item)) {
        const cw = op.w + kerf, ch = op.h + kerf;
        if (fits(fr, cw, ch)) { best = { bi: boards.length - 1, fr, o: op, cw, ch, score: [0, 0] }; break; }
      }
      if (!best) { boards.pop(); continue; } // element większy niż arkusz — pomijamy
    }
    const b = boards[best.bi], fr = best.fr, op = best.o, cw = best.cw, ch = best.ch;
    const fi = b.free.indexOf(fr);
    if (fi >= 0) b.free.splice(fi, 1);
    const placed = Object.assign({}, item, { x: fr.x, y: fr.y, w: op.w, h: op.h, rotated: !!op.rot });
    b.placed.push(placed);
    const itemNode = { x: fr.x, y: fr.y, w: cw, h: ch, item: placed };
    const lw = fr.w - cw, lh = fr.h - ch;
    const vertFirst = rule === 2 ? true : (rule === 1 ? lw >= lh : lw <= lh);
    delete fr.free;
    if (vertFirst) {
      const right = lw > 1 ? { x: fr.x + cw, y: fr.y, w: lw, h: fr.h, free: true } : null;
      const bottom = lh > 1 ? { x: fr.x, y: fr.y + ch, w: cw, h: lh, free: true } : null;
      if (right) b.free.push(right);
      if (bottom) b.free.push(bottom);
      if (right && bottom) {
        fr.split = { axis: 'X', pos: fr.x + cw, a: { x: fr.x, y: fr.y, w: cw, h: fr.h, split: { axis: 'Y', pos: fr.y + ch, a: itemNode, b: bottom } }, b: right };
      } else if (right) {
        fr.split = { axis: 'X', pos: fr.x + cw, a: itemNode, b: right };
      } else if (bottom) {
        fr.split = { axis: 'Y', pos: fr.y + ch, a: itemNode, b: bottom };
      } else {
        fr.leafItem = placed;
      }
    } else {
      const bottom = lh > 1 ? { x: fr.x, y: fr.y + ch, w: fr.w, h: lh, free: true } : null;
      const right = lw > 1 ? { x: fr.x + cw, y: fr.y, w: lw, h: ch, free: true } : null;
      if (bottom) b.free.push(bottom);
      if (right) b.free.push(right);
      if (bottom && right) {
        fr.split = { axis: 'Y', pos: fr.y + ch, a: { x: fr.x, y: fr.y, w: fr.w, h: ch, split: { axis: 'X', pos: fr.x + cw, a: itemNode, b: right } }, b: bottom };
      } else if (bottom) {
        fr.split = { axis: 'Y', pos: fr.y + ch, a: itemNode, b: bottom };
      } else if (right) {
        fr.split = { axis: 'X', pos: fr.x + cw, a: itemNode, b: right };
      } else {
        fr.leafItem = placed;
      }
    }
  }
  const idsOf = (n) => {
    if (!n) return [];
    if (n.item) return [n.item.nr];
    if (n.leafItem) return [n.leafItem.nr];
    if (n.split) return idsOf(n.split.a).concat(idsOf(n.split.b));
    return [];
  };
  // Największy pojedynczy prostokąt odpadu (bez formatek) — im większy, tym łatwiej go wykorzystać.
  const largestWaste = (n) => {
    if (!n) return 0;
    if (n.split) return Math.max(largestWaste(n.split.a), largestWaste(n.split.b));
    if (n.item || n.leafItem) return 0;
    return Math.max(0, n.w || 0) * Math.max(0, n.h || 0);
  };
  let largestOffcut = 0;
  // S639: prostokąt strefy (dla „sterowania piłą” — wymiary części przed/po cięciu).
  const rectOf = (n) => (n ? { x: r1c(n.x), y: r1c(n.y), w: r1c(n.w), h: r1c(n.h) } : null);
  boards.forEach((b) => {
    b.cuts = [];
    const fullRect = { x: 0, y: 0, w: boardW, h: boardH };
    if (trim > 0) {
      b.cuts.push({ axis: 'X', cut: trim, desc: t('cut.trimLeft'), items: '', kind: 'trim', kerf, edge: 'left', region: fullRect });
      b.cuts.push({ axis: 'X', cut: boardW - trim, desc: t('cut.trimRight'), items: '', kind: 'trim', kerf, edge: 'right', region: fullRect });
      b.cuts.push({ axis: 'Y', cut: trim, desc: t('cut.trimBottom'), items: '', kind: 'trim', kerf, edge: 'bottom', region: fullRect });
      b.cuts.push({ axis: 'Y', cut: boardH - trim, desc: t('cut.trimTop'), items: '', kind: 'trim', kerf, edge: 'top', region: fullRect });
    }
    const walk = (n) => {
      if (!n || !n.split) return;
      const aIds = idsOf(n.split.a), bIds = idsOf(n.split.b);
      const dir = n.split.axis === 'X' ? t('cut.dirX') : t('cut.dirY');
      const line = r1c(n.split.pos - kerf / 2);
      const meta = { kerf, region: rectOf(n), a: rectOf(n.split.a), b: rectOf(n.split.b) };
      if (aIds.length && bIds.length) {
        b.cuts.push(Object.assign({ axis: n.split.axis, cut: line, dir, desc: tf('cut.cutDesc', { dir, ids: aIds.join(', ') }), items: aIds.join(', '), kind: 'cut', aItems: aIds, bItems: bIds }, meta));
      } else if (aIds.length || bIds.length) {
        // cięcie oddzielające odpad (druga strona bez formatek) — też trzeba wykonać na pile
        b.cuts.push(Object.assign({ axis: n.split.axis, cut: line, dir, desc: tf('cut.cutWaste', { dir }), items: aIds.concat(bIds).join(', '), kind: 'waste', aItems: aIds, bItems: bIds, waste: aIds.length ? { w: r1c(n.split.b ? n.split.b.w : 0), h: r1c(n.split.b ? n.split.b.h : 0) } : { w: r1c(n.split.a ? n.split.a.w : 0), h: r1c(n.split.a ? n.split.a.h : 0) } }, meta));
      }
      walk(n.split.a);
      walk(n.split.b);
    };
    walk(b.root);
    b.cuts.forEach((c, i) => { c.n = i + 1; });
    largestOffcut = Math.max(largestOffcut, largestWaste(b.root));
    if (collectWaste) b.waste = (b.free || []).map((fr) => ({ x: Math.round(fr.x), y: Math.round(fr.y), w: Math.floor(fr.w), h: Math.floor(fr.h) })).filter((fr) => fr.w > 0 && fr.h > 0);
    delete b.root; delete b.free;
  });
  const lastY = boards.length ? Math.max(0, ...boards[boards.length - 1].placed.map((p) => p.y + p.h)) : 0;
  let usedArea = 0, cutCount = 0;
  boards.forEach((b) => {
    cutCount += b.cuts.length;
    b.placed.forEach((p) => { usedArea += p.w * p.h; });
  });
  const totalArea = boards.length * boardW * boardH;
  const metrics = {
    boards: boards.length, cuts: cutCount, usedArea, wasteArea: Math.max(0, totalArea - usedArea),
    largestOffcut, lastY
  };
  return { boards, metrics };
}

// Wynik próby wg kryterium — zawsze najpierw mniej arkuszy (1 arkusz = 1e9 pkt).
function scoreAttempt(m, criterion) {
  const base = m.boards * 1e9;
  if (criterion === 'cuts') return base + m.cuts * 1e4 + m.lastY;
  if (criterion === 'waste') return base - m.largestOffcut + m.lastY;
  return base + m.lastY;
}

export function packItems(items, boardW, boardH, kerf, trim, allowRot, opts) {
  return packBoards(items, boardW, boardH, kerf, trim, allowRot !== false, opts);
}

function packBoards(items, boardW, boardH, kerf, trim, allowRot, opts) {
  const o = opts || {};
  const criterion = normCriterion(o.criterion);
  if (!items.length) return [];
  const tr = Math.max(0, Number(trim) || 0);
  const mg = tr > 0 ? tr + kerf / 2 : 0;
  if (boardW - 2 * mg <= 0 || boardH - 2 * mg <= 0) return [];
  const orders = [
    (a, b) => (Math.max(b.w, b.h) - Math.max(a.w, a.h)) || (b.w * b.h - a.w * a.h) || (b.w - a.w),
    (a, b) => (b.w * b.h - a.w * a.h) || (Math.max(b.w, b.h) - Math.max(a.w, a.h)),
    (a, b) => (b.h - a.h) || (b.w - a.w),
    (a, b) => (b.w - a.w) || (b.h - a.h)
  ];
  let best = null;
  const attemptOpts = { allowRot, ignoreGrain: !!o.ignoreGrain, collectWaste: !!o.collectWaste };
  for (let oi = 0; oi < orders.length; oi++) {
    for (let rule = 0; rule < 3; rule++) {
      const res = packAttempt(items, orders[oi], rule, boardW, boardH, kerf, tr, attemptOpts);
      if (!res) continue;
      const score = scoreAttempt(res.metrics, criterion);
      if (!best || score < best.score) best = { score, res };
    }
  }
  if (!best) return [];
  const out = best.res.boards;
  out.criterion = criterion;
  out.metrics = best.res.metrics;
  return out;
}

export function planPanels(panels, boardW, boardH, kerf, trim, opts) {
  const o = opts || {};
  const criterion = normCriterion(o.criterion);
  const ignoreGrain = !!o.ignoreGrain;
  const allowRot = o.allowRot !== false;
  const allowLong = o.allowLong !== false; // S576: w trybie połówek nie twórz długich arkuszy dla paneli, które mieszczą się na pełnej płycie
  const collectWaste = !!o.collectWaste;
  const remList = Array.isArray(o.remnants) ? o.remnants : [];
  const groups = new Map();
  const longGroups = [];
  const oversize = [];
  (panels || []).forEach((p) => {
    const canRot = allowRot && (p.rotatable !== false || ignoreGrain);
    const fits = (p.w <= boardW && p.h <= boardH) || (canRot && p.h <= boardW && p.w <= boardH);
    // S576: elementy dłuższe niż arkusz (np. blat/cokół 3200 mm) — osobny długi arkusz na wymiar (1 kawałek, z otworami i CUTOUT).
    if (!fits && !p.large && allowLong) {
      const placed = Object.assign({}, p, { x: 0, y: 0, w: p.w, h: p.h, rotated: false });
      longGroups.push({ mat: p.mat, matId: p.matId, t: p.t, grain: store.materialHasGrain(store.materialDef(p.matId)), boards: [{ placed: [placed], cuts: [] }], count: 1, usedArea: p.w * p.h, totalArea: p.w * p.h, trim: 0, criterion, cuts: 0, long: true, bw: p.w, bh: p.h });
      return;
    }
    // Jawnie 'large' lub nietypowe formatki L — do wyceny na wymiar i do raportu unplaced (nie są po cichu pomijane).
    if (p.large || !fits) { oversize.push(p); return; }
    const key = p.matId + '|' + p.t;
    if (!groups.has(key)) groups.set(key, { mat: p.mat, matId: p.matId, t: p.t, grain: store.materialHasGrain(store.materialDef(p.matId)), items: [] });
    groups.get(key).items.push(p);
  });
  const plan = [];
  const remnantUse = []; // S611: zużyte resztki (po jednej pozycji na sztukę)
  groups.forEach((g) => {
    const tr = Math.max(0, Number(trim) || 0);
    let items = g.items;
    // S611: najpierw próbujemy zmieścić formatki w resztkach (ten sam materiał i grubość), resztę na arkuszach.
    const remCopies = [];
    remList.forEach((r) => {
      if (!r || r.use === false) return;
      if (Number(r.w) <= 0 || Number(r.h) <= 0) return;
      const sameMat = r.matId ? r.matId === g.matId : r.mat === g.mat;
      if (!sameMat || Math.abs((Number(r.t) || 0) - g.t) > 0.01) return;
      const q = Math.max(1, Math.min(50, Math.round(Number(r.qty) || 1)));
      for (let k = 0; k < q; k++) remCopies.push(r);
    });
    if (remCopies.length && items.length) {
      const sorted = items.slice().sort((a, b) => (b.w * b.h - a.w * a.h) || (Math.max(b.w, b.h) - Math.max(a.w, a.h)));
      const assigned = new Map();
      const remaining = [];
      for (const it of sorted) {
        let done = false;
        for (let ri = 0; ri < remCopies.length && !done; ri++) {
          const r = remCopies[ri];
          const canRot = allowRot && (it.rotatable !== false || ignoreGrain);
          const fits = (it.w <= Number(r.w) && it.h <= Number(r.h)) || (canRot && it.h <= Number(r.w) && it.w <= Number(r.h));
          if (!fits) continue;
          const cur = assigned.get(ri) || [];
          const trial = cur.concat([it]);
          const tb = packBoards(trial, Number(r.w), Number(r.h), kerf, 0, allowRot, { criterion, ignoreGrain, collectWaste });
          if (tb && tb.length === 1 && tb[0].placed.length === trial.length) { assigned.set(ri, trial); done = true; }
        }
        if (!done) remaining.push(it);
      }
      remCopies.forEach((r, ri) => {
        const list = assigned.get(ri);
        if (!list || !list.length) return;
        const boards = packBoards(list, Number(r.w), Number(r.h), kerf, 0, allowRot, { criterion, ignoreGrain, collectWaste });
        if (!boards || !boards.length) return;
        let usedArea = 0, cutCount = 0;
        boards.forEach((b) => { cutCount += (b.cuts || []).length; b.placed.forEach((p) => { usedArea += p.w * p.h; }); });
        plan.push({ mat: g.mat, matId: g.matId, t: g.t, grain: g.grain === true || r.grain === true, bw: Number(r.w), bh: Number(r.h), boards: [boards[0]], count: 1, usedArea, totalArea: Number(r.w) * Number(r.h), trim: 0, criterion, cuts: cutCount, remnant: true, remnantId: r.id || null });
        remnantUse.push({ id: r.id || null, matId: g.matId, mat: r.mat || g.mat, t: g.t, w: Number(r.w), h: Number(r.h), items: list.length });
      });
      items = remaining;
    }
    if (!items.length) return;
    const boards = packBoards(items, boardW, boardH, kerf, tr, allowRot, { criterion, ignoreGrain, collectWaste });
    let usedArea = 0, cutCount = 0;
    boards.forEach((b) => {
      cutCount += (b.cuts || []).length;
      b.placed.forEach((p) => { usedArea += p.w * p.h; });
    });
    plan.push({ mat: g.mat, matId: g.matId, t: g.t, grain: g.grain === true, boards, count: boards.length, usedArea, totalArea: boards.length * boardW * boardH, trim: tr, criterion, cuts: cutCount });
  });
  longGroups.forEach((g) => plan.push(g));
  plan.oversize = oversize;
  plan.unplaced = oversize;
  plan.unplacedCount = oversize.length;
  plan.longBoards = longGroups.length;
  plan.remnantUse = remnantUse;
  plan.remnantsUsed = remnantUse.length;
  plan.criterion = criterion;
  plan.boardW = boardW;
  plan.boardH = boardH;
  return plan;
}

export function computeCutPlan(boardW, boardH, kerf, scope, trim, opts) {
  return planPanels(collectPanels(scope), boardW, boardH, kerf, trim, opts);
}

// Tryb auto: zawsze sprawdza połówkę 1400×2070 (z zachowaniem usłojenia i reguł obrotu).
// Jeśli formatki mieszczą się na jednej połówce — wybiera połówkę (0,5 płyty).
// W przeciwnym razie porównuje wariant połówkowy (N połówek = N/2 płyty) z pełną płytą 2800×2070
// wg kosztu (równowartość pełnych płyt), a przy równym koszcie — wg odpadu.
export function chooseCutMode(panels, opts) {
  const o = opts || {};
  const kerf = o.kerf != null ? Number(o.kerf) : DEFAULT_KERF;
  const trim = Math.max(0, Number(o.trim) || 0);
  const remnants = Array.isArray(o.remnants) ? o.remnants.filter((r) => r && r.use !== false && Number(r.qty || 1) > 0) : [];
  const common = { criterion: o.criterion, ignoreGrain: !!o.ignoreGrain, allowRot: o.allowRot !== false, collectWaste: !!o.collectWaste };
  const baseOpts = Object.assign({}, common, remnants.length ? { remnants } : {});
  const halfPlan = planPanels(panels, HALF_BOARD_W, HALF_BOARD_H, kerf, trim, Object.assign({}, baseOpts, { allowLong: false }));
  const fullPlan = planPanels(panels, DEFAULT_BOARD_W, DEFAULT_BOARD_H, kerf, trim, baseOpts);
  const countBoards = (pl) => pl.reduce((s, g) => s + (g.long || g.remnant ? 0 : g.count), 0);
  const countLong = (pl) => pl.reduce((s, g) => s + (g.long ? g.count : 0), 0);
  const planTotalArea = (pl) => pl.reduce((s, g) => s + (g.remnant ? 0 : (Number(g.totalArea) || 0)), 0);
  const halfHalves = countBoards(halfPlan);
  const fullSheets = countBoards(fullPlan);
  const longBoards = countLong(fullPlan);
  const usedArea = halfPlan.reduce((s, g) => s + (g.remnant ? 0 : g.usedArea), 0);
  const hasPanels = (panels || []).length > 0;
  const halfValid = halfPlan.oversize.length === 0 && (!hasPanels || halfHalves > 0);
  const halfCost = halfHalves / 2;
  const halfWaste = planTotalArea(halfPlan) - usedArea;
  const fullWaste = planTotalArea(fullPlan) - usedArea;
  let mode = 'full';
  if (halfValid && hasPanels) {
    if (halfCost < fullSheets - 1e-9) mode = 'half';
    else if (Math.abs(halfCost - fullSheets) <= 1e-9 && halfWaste <= fullWaste + 1e-6) mode = 'half';
  }
  const plan = mode === 'half' ? halfPlan : fullPlan;
  const boardW = mode === 'half' ? HALF_BOARD_W : DEFAULT_BOARD_W;
  const boardH = mode === 'half' ? HALF_BOARD_H : DEFAULT_BOARD_H;
  const halves = mode === 'half' ? halfHalves : 0;
  const sheets = (mode === 'half' ? halfHalves / 2 : fullSheets) + longBoards;
  // S611: oszczędność z resztek — porównanie z tym samym trybem bez resztek.
  let savedSheets = 0, baselineSheets = sheets, remnantGroups = 0, remnantUsedArea = 0;
  if (plan.some((g) => g.remnant)) {
    const noRem = common;
    const basePlan = mode === 'half'
      ? planPanels(panels, HALF_BOARD_W, HALF_BOARD_H, kerf, trim, Object.assign({}, noRem, { allowLong: false }))
      : planPanels(panels, DEFAULT_BOARD_W, DEFAULT_BOARD_H, kerf, trim, noRem);
    baselineSheets = mode === 'half' ? countBoards(basePlan) / 2 + countLong(basePlan) : countBoards(basePlan) + countLong(basePlan);
    savedSheets = Math.max(0, Math.round((baselineSheets - sheets) * 10) / 10);
    remnantGroups = plan.filter((g) => g.remnant).length;
    remnantUsedArea = plan.reduce((s, g) => s + (g.remnant ? g.usedArea : 0), 0);
  }
  plan.mode = mode;
  plan.halves = halves;
  plan.sheets = sheets;
  return {
    mode, boardW, boardH, plan, halves, fullSheets, longBoards,
    halfValid, halfHalves, halfCost, fullCost: fullSheets,
    sheets, sheetEquiv: sheets, usedArea,
    savedSheets, baselineSheets, remnantGroups, remnantUsedArea, remnantUse: plan.remnantUse || [],
    unplaced: plan.oversize || [], unplacedCount: (plan.oversize || []).length,
    wasteArea: mode === 'half' ? halfWaste : fullWaste
  };
}

export function computeCutPlanAuto(kerf, scope, trim, opts) {
  const o = Object.assign({}, opts || {});
  o.kerf = kerf != null ? kerf : DEFAULT_KERF;
  o.trim = trim;
  return chooseCutMode(collectPanels(scope), o);
}

export function cutSummary(plan) {
  const boards = plan.reduce((s, g) => s + (g.remnant ? 0 : g.count), 0);
  const used = plan.reduce((s, g) => s + (g.remnant ? 0 : g.usedArea), 0);
  const total = plan.reduce((s, g) => s + (g.remnant ? 0 : g.totalArea), 0);
  const cuts = plan.reduce((s, g) => s + (g.cuts != null ? g.cuts : g.boards.reduce((s2, b) => s2 + ((b.cuts || []).length), 0)), 0);
  const waste = total ? Math.round((1 - used / total) * 1000) / 10 : 0;
  const remnants = plan.filter((g) => g.remnant).length;
  return { boards, waste, cuts, remnants };
}

export function cutListCSV(plan) {
  const L = ['Arkusz;Material;Grubosc;Krok;Os;Linia;Opis'];
  let sn = 0;
  plan.forEach((g) => {
    g.boards.forEach((b) => {
      sn++;
      (b.cuts || []).forEach((c) => {
        L.push([sn, g.mat, g.t, c.n || '', c.axis, c.cut, c.desc].join(';'));
      });
    });
  });
  return L.join('\n');
}

export function cutCSV(plan) {
  // S593: kolumna ostrzeżenia tylko gdy plan zawiera płyty wielokątne (bez zmian formatu dla zwykłych płyt)
  let hasPoly = false, hasMach = false;
  plan.forEach((g) => g.boards.forEach((b) => b.placed.forEach((p) => { if (p.poly || p.polyWarning) hasPoly = true; if (p.machining) hasMach = true; })));
  const L = ['Nr;Nazwa;Material;Grubosc;Szerokosc;Wysokosc;Plyta;X;Y;Arkusz;Kat_uslojenia;Kod' + (hasPoly ? ';Ostrzezenie' : '') + (hasMach ? ';Obrobka' : '')];
  let sn = 0;
  plan.forEach((g) => {
    g.boards.forEach((b, bi) => {
      sn++;
      b.placed.forEach((p) => {
        // S469: kąt usłojenia na arkuszu (0/90 z placedGrainAngle; puste dla płyt jednolitych) + Kod jak w BOM/etykiecie.
        const ga = placedGrainAngle(p);
        L.push([p.nr, p.name, g.mat, g.t, p.w, p.h, bi + 1, p.x, p.y, sn, ga == null ? '' : ga, p.code || ''].concat(hasPoly ? [p.polyWarning || ''] : []).concat(hasMach ? [p.machining || ''] : []).join(';'));
      });
    });
  });
  return L.join('\n');
}

function dxfRect(x, y, w, h, boardH) {
  const x0 = Math.round(x), x1 = Math.round(x + w);
  const y0 = Math.round(boardH - (y + h)), y1 = Math.round(boardH - y);
  return '0\nLWPOLYLINE\n8\n0\n90\n4\n70\n1\n43\n0\n' +
    '10\n' + x0 + '\n20\n' + y0 + '\n' +
    '10\n' + x1 + '\n20\n' + y0 + '\n' +
    '10\n' + x1 + '\n20\n' + y1 + '\n' +
    '10\n' + x0 + '\n20\n' + y1 + '\n';
}

// S593: kontur płyty wielokątnej w DXF (LWPOLYLINE, zamknięty) — punkty lokalne płyty (środek bbox = 0,0) wokół (cx, cy).
function dxfPoly(cx, cy, pts) {
  let s = '0\nLWPOLYLINE\n8\n0\n90\n' + pts.length + '\n70\n1\n43\n0\n';
  pts.forEach((pt) => { s += '10\n' + Math.round(cx + pt[0]) + '\n20\n' + Math.round(cy + pt[1]) + '\n'; });
  return s;
}

function dxfText(x, y, str, h) {
  return '0\nTEXT\n8\n0\n10\n' + Math.round(x) + '\n20\n' + Math.round(y) + '\n40\n' + (h || 70) + '\n1\n' + str + '\n';
}

// S569: otwory i wyciecia na arkuszu DXF (warstwy jak buildPanelDXF: DRILL_5/8/10/15/35, GROOVE, CUTOUT).
function dxfHoleCircle(x, y, r, layer) {
  return '0\nCIRCLE\n8\n' + layer + '\n10\n' + r1c(x) + '\n20\n' + r1c(y) + '\n40\n' + r1c(r) + '\n';
}
function dxfCutoutRect(x, y, w, h, r, layer) {
  const rr = Math.max(0, Math.min(r || 0, w / 2 - 0.01, h / 2 - 0.01));
  let s = '0\nLWPOLYLINE\n8\n' + layer + '\n90\n' + (rr > 0.01 ? 8 : 4) + '\n70\n1\n43\n0\n';
  if (rr <= 0.01) {
    s += '10\n' + r1c(x) + '\n20\n' + r1c(y) + '\n10\n' + r1c(x + w) + '\n20\n' + r1c(y) + '\n10\n' + r1c(x + w) + '\n20\n' + r1c(y + h) + '\n10\n' + r1c(x) + '\n20\n' + r1c(y + h) + '\n';
    return s;
  }
  const b = 0.4142135623730951, x0 = x, x1 = x + w, y0 = y, y1 = y + h;
  [[x0 + rr, y0, 0], [x1 - rr, y0, b], [x1, y0 + rr, 0], [x1, y1 - rr, b], [x1 - rr, y1, 0], [x0 + rr, y1, b], [x0, y1 - rr, 0], [x0, y0 + rr, b]].forEach((v) => { s += '10\n' + r1c(v[0]) + '\n20\n' + r1c(v[1]) + '\n'; if (v[2]) s += '42\n' + v[2] + '\n'; });
  return s;
}
function panelPointLocal(p, x, y) {
  if (!p.rotated) return [x, y];
  const ow = p.origW || p.h;
  return [y, ow - x];
}
function dxfPanelFeatures(ox, p, gh) {
  const holes = Array.isArray(p.holes) ? p.holes : [];
  if (!holes.length) return '';
  let out = '';
  const baseY = gh - (p.y + p.h);
  holes.forEach((hole) => {
    if (!hole) return;
    if (hole.type === 'cutout') {
      const x0 = Number(hole.x0) || 0, y0 = Number(hole.y0) || 0, w = Number(hole.w) || 0, h = Number(hole.h) || 0;
      let rx = x0, ry = y0, rw = w, rh = h;
      if (p.rotated) { const ow = p.origW || p.h; rx = y0; ry = ow - (x0 + w); rw = h; rh = w; }
      out += dxfCutoutRect(ox + p.x + rx, baseY + ry, rw, rh, hole.r || 0, 'CUTOUT');
      return;
    }
    if (hole.type === 'groove') {
      let x1 = Number(hole.x1) || 0, y1 = Number(hole.y1) || 0, x2 = Number(hole.x2) || 0, y2 = Number(hole.y2) || 0;
      const hw = (Number(hole.width) || 4) / 2;
      const segs = Math.abs(x2 - x1) < 0.01 ? [[x1 - hw, y1, x2 - hw, y2], [x1 + hw, y1, x2 + hw, y2]] : [[x1, y1 - hw, x2, y2 - hw], [x1, y1 + hw, x2, y2 + hw]];
      segs.forEach((s) => { const a = panelPointLocal(p, s[0], s[1]), b = panelPointLocal(p, s[2], s[3]); out += '0\nLINE\n8\nGROOVE\n10\n' + r1c(ox + p.x + a[0]) + '\n20\n' + r1c(baseY + a[1]) + '\n11\n' + r1c(ox + p.x + b[0]) + '\n21\n' + r1c(baseY + b[1]) + '\n'; });
      return;
    }
    const pt = panelPointLocal(p, Number(hole.x) || 0, Number(hole.y) || 0);
    out += dxfHoleCircle(ox + p.x + pt[0], baseY + pt[1], (Number(hole.dia) || 5) / 2, layerForHole(hole));
  });
  return out;
}

// Efektywny kąt usłojenia na arkuszu (0 = poziomo, 90 = pionowo), null gdy brak usłojenia.
export function placedGrainAngle(p) {
  if (!p || p.rotatable === true) return null; // płyta jednolita — brak kierunku usłojenia
  const base = (p.grain === 90 ? 90 : 0);
  return p.rotated ? (base === 90 ? 0 : 90) : base;
}

// Grot kierunku usłojenia w układzie DXF (Y odwrócone: boardH - y).
function dxfGrainArrow(ox, p, boardH) {
  const angle = placedGrainAngle(p);
  if (angle == null) return '';
  const cx = ox + p.x + p.w / 2, cy = boardH - (p.y + p.h / 2);
  const len = Math.min(p.w, p.h) * 0.35;
  const dx = angle === 0 ? len : 0, dy = angle === 90 ? len : 0;
  const x1 = cx - dx, y1 = cy - dy, x2 = cx + dx, y2 = cy + dy;
  // grot (2 linie) na końcu strzałki
  const ax = x2, ay = y2;
  const s = len * 0.22;
  const px1 = angle === 0 ? ax - s : ax - s * 0.7, py1 = angle === 0 ? ay - s : ay - s;
  const px2 = angle === 0 ? ax - s : ax + s * 0.7, py2 = angle === 0 ? ay + s : ay - s;
  return '0\nLINE\n8\nGRAIN\n10\n' + r1c(x1) + '\n20\n' + r1c(y1) + '\n11\n' + r1c(x2) + '\n21\n' + r1c(y2) + '\n' +
    '0\nLINE\n8\nGRAIN\n10\n' + r1c(ax) + '\n20\n' + r1c(ay) + '\n11\n' + r1c(px1) + '\n21\n' + r1c(py1) + '\n' +
    '0\nLINE\n8\nGRAIN\n10\n' + r1c(ax) + '\n20\n' + r1c(ay) + '\n11\n' + r1c(px2) + '\n21\n' + r1c(py2) + '\n';
}

export function cutDXF(plan, boardW, boardH) {
  let out = '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n';
  let xOffset = 0;
  const gap = 300;
  plan.forEach((g) => {
    const gw = g.bw || boardW, gh = g.bh || boardH;
    g.boards.forEach((b, bi) => {
      const ox = xOffset;
      if (!g.long) out += dxfRect(ox, 0, gw, gh, gh); // S576: długi arkusz = obrys samego panelu (bez podwójnego konturu)
      b.placed.forEach((p) => {
        if (p.poly && Array.isArray(p.polyContour) && p.polyContour.length >= 3) out += dxfPoly(ox + p.x + p.w / 2, gh - (p.y + p.h / 2), p.polyContour);
        else out += dxfRect(ox + p.x, p.y, p.w, p.h, gh);
        out += dxfPanelFeatures(ox, p, gh);
        out += dxfGrainArrow(ox, p, gh);
        if (p.code || p.nr) out += dxfText(ox + p.x + 10, gh - p.y - 22, p.code || p.nr, 16);
      });
      out += dxfText(ox + gw / 2, gh + 100, g.mat + ' ' + g.t + 'mm — plyta ' + (bi + 1), 70);
      xOffset += gw + gap;
    });
  });
  out += '0\nENDSEC\n0\nEOF\n';
  return out;
}

export function renderCut(canvas, plan, boardW, boardH) {
  const ctx = canvas.getContext('2d');
  const scale = 0.28;
  const pad = 20;
  const gap = 16, headerH = 24;
  const dimsOf = (g) => [Number(g && g.bw) || boardW, Number(g && g.bh) || boardH];
  let maxW = boardW;
  let totalH = pad;
  plan.forEach((g) => {
    const gd = dimsOf(g);
    maxW = Math.max(maxW, gd[0]);
    totalH += headerH + gap + g.boards.length * (gd[1] * scale + gap);
  });
  canvas.width = Math.max(360, maxW * scale + pad * 2);
  canvas.height = Math.max(160, totalH + pad);
  ctx.fillStyle = '#1b1c21';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let y = pad;
  plan.forEach((g) => {
    const gd = dimsOf(g), gbw = gd[0], gbh = gd[1];
    const bw = gbw * scale, bh = gbh * scale;
    ctx.fillStyle = '#e8e9ec';
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(g.mat + ' · ' + g.t + ' mm  —  ' + g.count + ' × ' + gbw + '×' + gbh + (g.long ? ' (długi arkusz)' : ''), pad, y + 14);
    y += headerH + gap;
    g.boards.forEach((b) => {
      ctx.fillStyle = '#fbfaf7';
      ctx.fillRect(pad, y, bw, bh);
      ctx.strokeStyle = '#8891a0';
      ctx.lineWidth = 2;
      if (!g.long) ctx.strokeRect(pad, y, bw, bh);
      b.placed.forEach((it) => {
        const px = pad + it.x * scale, py = y + it.y * scale, pw = it.w * scale, ph = it.h * scale;
        ctx.fillStyle = it.grain === 90 ? '#e6d8c0' : '#f1e9d7';
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = '#a97b3f';
        ctx.lineWidth = 1;
        ctx.strokeRect(px, py, pw, ph);
        // S569: otwory i wyciecia na podgladzie rozkroju
        const holesC = Array.isArray(it.holes) ? it.holes : [];
        if (holesC.length) {
          const baseYC = py + it.h * scale;
          holesC.forEach((hole) => {
            if (!hole) return;
            if (hole.type === 'cutout') {
              const x0 = Number(hole.x0) || 0, y0 = Number(hole.y0) || 0, cw = Number(hole.w) || 0, ch = Number(hole.h) || 0;
              let rx = x0, ry = y0, rw = cw, rh = ch;
              if (it.rotated) { const ow = it.origW || it.h; rx = y0; ry = ow - (x0 + cw); rw = ch; rh = cw; }
              ctx.fillStyle = '#2a2b31';
              ctx.fillRect(px + rx * scale, baseYC - (ry + rh) * scale, rw * scale, rh * scale);
              ctx.strokeStyle = '#8a6a3f';
              ctx.lineWidth = 1;
              ctx.strokeRect(px + rx * scale, baseYC - (ry + rh) * scale, rw * scale, rh * scale);
              return;
            }
            if (hole.type === 'groove') return;
            const pt = panelPointLocal(it, Number(hole.x) || 0, Number(hole.y) || 0);
            ctx.beginPath();
            ctx.arc(px + pt[0] * scale, baseYC - pt[1] * scale, Math.max(0.8, ((Number(hole.dia) || 5) / 2) * scale), 0, Math.PI * 2);
            ctx.fillStyle = '#4a4038';
            ctx.fill();
          });
        }
        // kierunek usłojenia (grot) dla płyt drewnopodobnych
        const ga = placedGrainAngle(it);
        if (ga != null) {
          ctx.strokeStyle = '#8a5a2b';
          ctx.lineWidth = 1;
          const cx = px + pw / 2, cy = py + ph / 2;
          const len = Math.min(pw, ph) * 0.28;
          const dx = ga === 0 ? len : 0, dy = ga === 90 ? len : 0;
          ctx.beginPath();
          ctx.moveTo(cx - dx, cy - dy);
          ctx.lineTo(cx + dx, cy + dy);
          ctx.stroke();
          const s = len * 0.25;
          ctx.beginPath();
          ctx.moveTo(cx + dx, cy + dy);
          ctx.lineTo(cx + dx - (ga === 0 ? s : s * 0.7), cy + dy - (ga === 0 ? s : s));
          ctx.moveTo(cx + dx, cy + dy);
          ctx.lineTo(cx + dx - (ga === 0 ? s : -s * 0.7), cy + dy - (ga === 0 ? -s : s));
          ctx.stroke();
        }
        if (pw > 30 && ph > 14) {
          ctx.fillStyle = '#3a2f28';
          ctx.textAlign = 'center';
          ctx.font = 'bold 10px system-ui';
          ctx.fillText(it.nr, px + pw / 2, py + ph / 2 - 1);
          if (pw > 60 && ph > 30) { ctx.font = '9px system-ui'; ctx.fillText(it.w + '×' + it.h, px + pw / 2, py + ph / 2 + 10); }
        }
      });
      y += bh + gap;
    });
    y += gap;
  });
}
