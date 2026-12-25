import * as store from './store.js';
import { drawerDims } from './drawer-systems.js';
import { t } from './i18n.js';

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

// Tłumaczenie z prostą podstawianią {zmienna}.
function tf(key, vars) {
  let s = t(key);
  if (vars) Object.keys(vars).forEach((k) => { s = s.split('{' + k + '}').join(String(vars[k])); });
  return s;
}

export function collectPanels(scope) {
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const panels = [];
  let nr = 0;
  store.state.elements.forEach((el) => {
    if (scopeSet && !scopeSet.has(el.id)) return;
    const md = store.materialDef(el.materialId);
    const matName = md ? md.name : '?';
    const w = Math.round(el.width || 0), h = Math.round(el.height || 0);
    if (w <= 0 || h <= 0) return;
    const hasGrain = store.materialHasGrain(md);
    const rotatable = !hasGrain; // płyta jednolita (bez kierunku usłojenia) może być obracana
    if ((el.type === 'panel' || el.type === 'door') && !el.light) {
      nr++;
      const cutListC = (Array.isArray(el.cutouts) && el.cutouts.length) ? el.cutouts : (el.cutout ? [el.cutout] : []);
      const cutSuffix = cutListC.length ? ' (' + cutListC.map((c) => t(c.type === 'sink' ? 'bom.cutSink' : (c.type === 'hob' ? 'bom.cutHob' : 'bom.cutCustom'))).join(', ') + ')' : '';
      panels.push({ nr: 'P' + nr, elId: el.id, name: el.name + cutSuffix, w, h, t: el.thickness || 18, mat: matName, matId: el.materialId, grain: hasGrain ? (el.grain || 0) : 0, grainDir: hasGrain ? ((el.grain === 90) ? 90 : 0) : null, rotatable, edgeBanding: el.edgeBanding ? Object.assign({}, el.edgeBanding) : null, large: !!el.large, poly: !!el.poly });
    } else if (el.type === 'drawer') {
      if (el.dimsV === 2) {
        const dv = drawerDims(el);
        // S217: oklejanie części szuflady wg BOM (front: 4 krawędzie, bok: góra + przód, tył: góra, dno: brak).
        const EB_FRONT = { top: true, bottom: true, left: true, right: true };
        const EB_SIDE = { top: true, bottom: false, left: true, right: false };
        const EB_BACK = { top: true, bottom: false, left: false, right: false };
        const push = (suffix, pw, ph, pt, grain, edging) => {
          nr++;
          panels.push({ nr: 'P' + nr, elId: el.id, name: el.name + ' — ' + suffix, w: Math.round(pw), h: Math.round(ph), t: pt, mat: matName, matId: el.materialId, grain: grain === 90 ? 90 : 0, grainDir: hasGrain ? (grain === 90 ? 90 : 0) : null, rotatable, edgeBanding: edging || null });
        };
        push('front', dv.frontW, dv.frontH, dv.frontT, hasGrain ? store.drawerFrontGrain(el) : 0, EB_FRONT);
        if (!dv.metal) {
          push('bok', dv.boxDepth, dv.sideH, dv.sideT, 0, EB_SIDE);
          push('bok', dv.boxDepth, dv.sideH, dv.sideT, 0, EB_SIDE);
          if (dv.backH > 0) push('tył', dv.backW, dv.backH, dv.sideT, 0, EB_BACK);
        }
        push('dno', dv.bottomW, dv.bottomD, dv.bottomT, 0, null);
      } else {
        nr++;
        panels.push({ nr: 'P' + nr, elId: el.id, name: el.name, w, h, t: el.frontThickness || 18, mat: matName, matId: el.materialId, grain: hasGrain ? store.drawerFrontGrain(el) : 0, grainDir: hasGrain ? (store.drawerFrontGrain(el) === 90 ? 90 : 0) : null, rotatable, edgeBanding: null });
      }
    }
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
  boards.forEach((b) => {
    b.cuts = [];
    if (trim > 0) {
      b.cuts.push({ axis: 'X', cut: trim, desc: t('cut.trimLeft'), items: '' });
      b.cuts.push({ axis: 'X', cut: boardW - trim, desc: t('cut.trimRight'), items: '' });
      b.cuts.push({ axis: 'Y', cut: trim, desc: t('cut.trimBottom'), items: '' });
      b.cuts.push({ axis: 'Y', cut: boardH - trim, desc: t('cut.trimTop'), items: '' });
    }
    const walk = (n) => {
      if (!n || !n.split) return;
      const aIds = idsOf(n.split.a), bIds = idsOf(n.split.b);
      const dir = n.split.axis === 'X' ? t('cut.dirX') : t('cut.dirY');
      const line = r1c(n.split.pos - kerf / 2);
      if (aIds.length && bIds.length) {
        b.cuts.push({ axis: n.split.axis, cut: line, dir, desc: tf('cut.cutDesc', { dir, ids: aIds.join(', ') }), items: aIds.join(', ') });
      } else if (aIds.length || bIds.length) {
        // cięcie oddzielające odpad (druga strona bez formatek) — też trzeba wykonać na pile
        b.cuts.push({ axis: n.split.axis, cut: line, dir, desc: tf('cut.cutWaste', { dir }), items: aIds.concat(bIds).join(', ') });
      }
      walk(n.split.a);
      walk(n.split.b);
    };
    walk(b.root);
    b.cuts.forEach((c, i) => { c.n = i + 1; });
    largestOffcut = Math.max(largestOffcut, largestWaste(b.root));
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
  const attemptOpts = { allowRot, ignoreGrain: !!o.ignoreGrain };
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
  const groups = new Map();
  const oversize = [];
  (panels || []).forEach((p) => {
    // Elementy większe niż arkusz (lub nietypowe formatki L) — do wyceny na wymiar, poza pakowaniem gilotynowym.
    const canRot = allowRot && (p.rotatable !== false || ignoreGrain);
    const fits = (p.w <= boardW && p.h <= boardH) || (canRot && p.h <= boardW && p.w <= boardH);
    if (p.large || !fits) { oversize.push(p); return; }
    const key = p.matId + '|' + p.t;
    if (!groups.has(key)) groups.set(key, { mat: p.mat, matId: p.matId, t: p.t, items: [] });
    groups.get(key).items.push(p);
  });
  const plan = [];
  groups.forEach((g) => {
    const tr = Math.max(0, Number(trim) || 0);
    const boards = packBoards(g.items, boardW, boardH, kerf, tr, allowRot, { criterion, ignoreGrain });
    let usedArea = 0, cutCount = 0;
    boards.forEach((b) => {
      cutCount += (b.cuts || []).length;
      b.placed.forEach((p) => { usedArea += p.w * p.h; });
    });
    plan.push({ mat: g.mat, matId: g.matId, t: g.t, boards, count: boards.length, usedArea, totalArea: boards.length * boardW * boardH, trim: tr, criterion, cuts: cutCount });
  });
  plan.oversize = oversize;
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
  const baseOpts = { criterion: o.criterion, ignoreGrain: !!o.ignoreGrain, allowRot: o.allowRot !== false };
  const halfPlan = planPanels(panels, HALF_BOARD_W, HALF_BOARD_H, kerf, trim, baseOpts);
  const fullPlan = planPanels(panels, DEFAULT_BOARD_W, DEFAULT_BOARD_H, kerf, trim, baseOpts);
  const countBoards = (pl) => pl.reduce((s, g) => s + g.count, 0);
  const halfHalves = countBoards(halfPlan);
  const fullSheets = countBoards(fullPlan);
  const usedArea = halfPlan.reduce((s, g) => s + g.usedArea, 0);
  const hasPanels = (panels || []).length > 0;
  const halfValid = halfPlan.oversize.length === 0 && (!hasPanels || halfHalves > 0);
  const halfCost = halfHalves / 2;
  const halfWaste = halfHalves * HALF_BOARD_W * HALF_BOARD_H - usedArea;
  const fullWaste = fullSheets * DEFAULT_BOARD_W * DEFAULT_BOARD_H - usedArea;
  let mode = 'full';
  if (halfValid && hasPanels) {
    if (halfCost < fullSheets - 1e-9) mode = 'half';
    else if (Math.abs(halfCost - fullSheets) <= 1e-9 && halfWaste <= fullWaste + 1e-6) mode = 'half';
  }
  const plan = mode === 'half' ? halfPlan : fullPlan;
  const boardW = mode === 'half' ? HALF_BOARD_W : DEFAULT_BOARD_W;
  const boardH = mode === 'half' ? HALF_BOARD_H : DEFAULT_BOARD_H;
  const halves = mode === 'half' ? halfHalves : 0;
  const sheets = mode === 'half' ? halfHalves / 2 : fullSheets;
  plan.mode = mode;
  plan.halves = halves;
  plan.sheets = sheets;
  return {
    mode, boardW, boardH, plan, halves, fullSheets,
    halfValid, halfHalves, halfCost, fullCost: fullSheets,
    sheets, sheetEquiv: sheets, usedArea,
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
  const boards = plan.reduce((s, g) => s + g.count, 0);
  const used = plan.reduce((s, g) => s + g.usedArea, 0);
  const total = plan.reduce((s, g) => s + g.totalArea, 0);
  const cuts = plan.reduce((s, g) => s + (g.cuts != null ? g.cuts : g.boards.reduce((s2, b) => s2 + ((b.cuts || []).length), 0)), 0);
  const waste = total ? Math.round((1 - used / total) * 1000) / 10 : 0;
  return { boards, waste, cuts };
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
  const L = ['Nr;Nazwa;Material;Grubosc;Szerokosc;Wysokosc;Plyta;X;Y;Arkusz'];
  let sn = 0;
  plan.forEach((g) => {
    g.boards.forEach((b, bi) => {
      sn++;
      b.placed.forEach((p) => {
        L.push([p.nr, p.name, g.mat, g.t, p.w, p.h, bi + 1, p.x, p.y, sn].join(';'));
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

function dxfText(x, y, str, h) {
  return '0\nTEXT\n8\n0\n10\n' + Math.round(x) + '\n20\n' + Math.round(y) + '\n40\n' + (h || 70) + '\n1\n' + str + '\n';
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
      out += dxfRect(ox, 0, gw, gh, gh);
      b.placed.forEach((p) => {
        out += dxfRect(ox + p.x, p.y, p.w, p.h, gh);
        out += dxfGrainArrow(ox, p, gh);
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
  const bw = boardW * scale, bh = boardH * scale;
  const gap = 16, headerH = 24;
  let totalH = pad;
  plan.forEach((g) => { totalH += headerH + gap + g.boards.length * (bh + gap); });
  canvas.width = Math.max(360, bw + pad * 2);
  canvas.height = Math.max(160, totalH + pad);
  ctx.fillStyle = '#1b1c21';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let y = pad;
  plan.forEach((g) => {
    ctx.fillStyle = '#e8e9ec';
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(g.mat + ' · ' + g.t + ' mm  —  ' + g.count + ' × ' + boardW + '×' + boardH, pad, y + 14);
    y += headerH + gap;
    g.boards.forEach((b) => {
      ctx.fillStyle = '#fbfaf7';
      ctx.fillRect(pad, y, bw, bh);
      ctx.strokeStyle = '#8891a0';
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, y, bw, bh);
      b.placed.forEach((it) => {
        const px = pad + it.x * scale, py = y + it.y * scale, pw = it.w * scale, ph = it.h * scale;
        ctx.fillStyle = it.grain === 90 ? '#e6d8c0' : '#f1e9d7';
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = '#a97b3f';
        ctx.lineWidth = 1;
        ctx.strokeRect(px, py, pw, ph);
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
