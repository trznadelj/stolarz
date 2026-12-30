// S439: rysunek elewacji (SVG) i eksport SVG/PNG kreatora kuchni (przeniesione z kitchen.js).
import * as store from '../store.js';
import * as templates from '../templates.js';
import { KITCHEN_SINK, kitchenSinkSize, sinkCutoutFor } from '../sink-types.js';
import { normalizeLift } from '../aventos.js';
import {
  FRONT_STYLES, FRONT_PROFILES, FRONT_FINISHES, FRONT_EDGES, SHAKER_RECESS, MILLED_DEPTH,
  normalizeFrontStyle, normalizeFrontProfile, normalizeFrontEdge, normalizeFinish, shakerFrameWidth, milledProfilePath
} from '../front-style.js';
import { HOOD_BUILT_H } from '../cabinet-presets.js';
import { createSvgExporter } from '../svg-export.js';
import { r1 as r2 } from '../util.js';
import { fmt0 as fmt } from '../format.js';
import {
  T, esc, tt, wallGeom, runWallGeom, layoutOff, PLINTH_H, WALL_BASE_Y, BASE_MAX_H, TOP_DEPTH, ELEV_PAD, counterMetrics,
  resolveBlatMode, isSinkUnit, ISLAND_HOKER_MAX
} from './kitchen-core.js';
import { kState } from './kitchen-state.js';
import { ensureKitchenRuns, ensureKitchenRun, buildCountertopPlan } from './kitchen-runs.js';
import { corner128DoorSide } from './kitchen-corner.js';
import { isPlinthSupport, fridgeHingeSide } from './kitchen-items.js';
import { computeLayout, openingConflicts } from './kitchen-layout.js';
import { podPiekarnikLayout } from '../cabinet-presets.js';

// ───────────────────────── Rysunek elewacji (SVG, mm) ─────────────────────────

// S448: kolory materiałów i wykończenia w elewacji 2D (wcześniej rysunek był zawsze biały).
function hexRgb(hex) {
  const h = String(hex || '').replace('#', '').trim();
  const s = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
function mixHex(hex, target, ratio) {
  const a = hexRgb(hex), b = hexRgb(target) || [255, 255, 255];
  if (!a) return target;
  const t = Math.max(0, Math.min(1, Number(ratio) || 0));
  const c = (i) => Math.round(a[i] * (1 - t) + b[i] * t).toString(16).padStart(2, '0');
  return '#' + c(0) + c(1) + c(2);
}
function materialFill(id, fallback, lighten) {
  const md = id ? store.materialDef(id) : null;
  const col = md && md.color ? md.color : fallback;
  return mixHex(col, '#ffffff', lighten);
}

// Drzwi szafki: z parametru elementu albo z typu (1/2). S158: podnosnik = jeden front uchylny (HF: dwa fronty).
export function itemDoors(item, tp) {
  if (normalizeLift(item && item.lift)) return 1;
  const v = item && item.doors != null && item.doors !== '' ? Number(item.doors) : Number(tp && tp.params && tp.params.doors);
  return Number.isFinite(v) ? Math.max(0, Math.min(2, Math.round(v))) : 0;
}

// S158: podnosnik Blum Aventos na szafce kuchennej ('' | 'hk' | 'hl' | 'hf').
export function itemLift(item) { return normalizeLift(item && item.lift); }
export function liftCapable(tp) { return !!(tp && tp.kind === 'szafka-wiszaca' && tp.front === 'doors' && !tp.glass); }
// S237: styl frontu / profil frezu / wykończenie — element nadpisuje ustawienie ciągu.
export function itemFrontStyle(item, run) { return normalizeFrontStyle((item && item.frontStyle) || (run && run.frontStyle)); }
export function itemFrontProfile(item, run) { return normalizeFrontProfile((item && item.frontProfile) || (run && run.frontProfile)); }
export function itemFrontEdge(item, run) { return normalizeFrontEdge((item && item.frontEdge) || (run && run.frontEdge)); } // S620
export function itemFinish(item, run) { return normalizeFinish((item && item.finish) || (run && run.finish)); }
// S237: szafka wisząca ze szklanymi skrzydłami (wall-glass) — szkło 5 mm, zawiasy szklane, LED w środku.
export function itemGlassFront(item, tp) { return !!(tp && tp.glass) || !!(item && item.glassFront === true); }

// Wycięcia blatu wynikające z szafek w danym przebiegu blatu (zlew → zlew, piekarnik z AGD → płyta).
export function counterCutoutsFor(baseItems, cr) {
  const cuts = [];
  const W = cr.x1 - cr.x0;
  const add = (type, w, d, defFront, cxAbs, opts) => {
    let x = cxAbs - cr.x0;
    // keepCenter: wycięcie pod zlew trzymamy idealnie pod zlewem (S152) — bez dociągania do marginesu 40 mm,
    // bo przy szafce zlewu na końcu ciągu przesuwało ono otwór o 20 mm w bok względem zlewu.
    const keepCenter = !!(opts && opts.keepCenter);
    const minX = 40 + w / 2, maxX = W - 40 - w / 2;
    if (!keepCenter && maxX >= minX) x = Math.max(minX, Math.min(maxX, x));
    let front = defFront;
    const maxFront = TOP_DEPTH - 40 - d;
    if (maxFront >= 40) front = Math.max(40, Math.min(defFront, maxFront));
    cuts.push({ type, w, d, r: 10, x: Math.round(x * 10) / 10, front });
  };
  // S569: jedna plyta indukcyjna na ciag - gdy jest szafka 'hob', piekarnik nie doklada drugiej plyty/wyciecia.
  const hasHobInCr = baseItems.some((x) => x && x.type && x.type.key === 'hob' && x.item && x.item.agd !== false && ((x.x0 + x.x1) / 2) >= cr.x0 - 0.5 && ((x.x0 + x.x1) / 2) <= cr.x1 + 0.5);
  baseItems.forEach((b) => {
    if (!b || b.item.id == null) return;
    const cx = (b.x0 + b.x1) / 2;
    if (cx < cr.x0 - 0.5 || cx > cr.x1 + 0.5) return;
    if (b.type.key === 'oven' && b.item.agd !== false && hasHobInCr) return; // S569: plyta tylko nad hob
    if (isSinkUnit(b.type) && b.item.sinkDecor !== false) {
      // Wycięcie mniejsze od zewnętrznych wymiarów zlewu (ramka przykrywa krawędź; undermount mniejszy od wanny),
      // rozmiar liczony z tej samej szerokości zlewu co dekoracja (kitchenSinkSize) i wyśrodkowany pod nią.
      const sink = kitchenSinkSize(b.width);
      const c = sinkCutoutFor(b.item.sinkType, sink.w, sink.d);
      const front = TOP_DEPTH / 2 - KITCHEN_SINK.zOffset - c.d / 2; // środek wycięcia = środek zlewu (zOffset od środka blatu)
      add('sink', c.w, c.d, front, cx, { keepCenter: true });
    } else if ((b.type.key === 'oven' || b.type.key === 'hob') && b.item.agd !== false) add('hob', 560, 490, 60, cx); // S557: plyta tez nad szafka-pod-plyte
  });
  return cuts;
}

export function buildElevationSVG(layoutArg) {
  const lay = layoutArg || computeLayout(ensureKitchenRun());
  if (!lay) return '';
  const run = lay.run;
  const cm = counterMetrics(run);
  const cBottom = cm.bottom, cTop = cm.top, cThick = cm.thickness;
  const roomH = lay.roomH;
  const spanDraw = Math.max(lay.span, 600);
  const L = ELEV_PAD.L, R = ELEV_PAD.R, TOP = ELEV_PAD.TOP, BOT = ELEV_PAD.BOT;
  const drawOff = layoutOff(run);
  const vbW = L + spanDraw + R;
  const vbH = TOP + roomH + BOT;
  const X = (x) => L + x;
  const Y = (y) => TOP + (roomH - y);
  const P = [];
  const push = (s) => { if (s) P.push(s); };

  const line = (x1, y1, x2, y2, stroke, w, dash) =>
    '<line x1="' + r2(x1) + '" y1="' + r2(y1) + '" x2="' + r2(x2) + '" y2="' + r2(y2) + '" stroke="' + stroke + '" stroke-width="' + (w || 1.4) + '"' +
    (dash ? ' stroke-dasharray="' + dash + '"' : '') + ' vector-effect="non-scaling-stroke" stroke-linecap="round"/>';
  const mline = (xa, ya, xb, yb, stroke, w, dash) => line(X(xa), Y(ya), X(xb), Y(yb), stroke, w, dash);
  const poly = (pts, o) => {
    o = o || {};
    return '<polygon points="' + pts.map((p) => r2(X(p[0])) + ',' + r2(Y(p[1]))).join(' ') + '" fill="' + (o.fill || 'none') + '" stroke="' + (o.stroke || 'none') + '" stroke-width="' + (o.sw || 1.5) + '" vector-effect="non-scaling-stroke"' + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') + '/>';
  };
  const mrect = (x0, x1, y0, y1, o) => {
    o = o || {};
    const x = Math.min(x0, x1), w = Math.abs(x1 - x0), yb = Math.min(y0, y1), h = Math.abs(y1 - y0);
    return '<rect x="' + r2(X(x)) + '" y="' + r2(Y(yb + h)) + '" width="' + r2(w) + '" height="' + r2(h) + '" fill="' + (o.fill || 'none') + '" stroke="' + (o.stroke || 'none') + '" stroke-width="' + (o.sw || 1.6) + '" rx="' + (o.rx || 0) + '" vector-effect="non-scaling-stroke"' + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') + '/>';
  };
  const txt = (x, y, str, size, o) => {
    o = o || {};
    return '<text x="' + r2(x) + '" y="' + r2(y) + '" font-size="' + size + '" font-family="\'Segoe UI\', Arial, sans-serif" fill="' + (o.fill || '#111827') + '" font-weight="' + (o.weight || 400) + '" text-anchor="' + (o.anchor || 'start') + '"' +
      (o.rot ? ' transform="rotate(' + o.rot + ' ' + r2(x) + ' ' + r2(y) + ')"' : '') + (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + '>' + esc(str) + '</text>';
  };
  const tick = (x, y, col) => line(x - 14, y + 20, x + 14, y - 20, col || '#2563eb', 2.2);
  const arrow = (x, y, dir, col) => {
    const d = dir === 'left' ? 1 : -1;
    return '<polygon points="' + r2(x) + ',' + r2(y) + ' ' + r2(x + d * 34) + ',' + r2(y - 13) + ' ' + r2(x + d * 34) + ',' + r2(y + 13) + '" fill="' + (col || '#2563eb') + '"/>';
  };
  // S237: linie stylu frontu na elewacji — rama shaker (4 listwy + płyta wpuszczona) i profil MDF frezowanego.
  const frontDeco = (target, xa, xb, ya, yb, style, profile) => {
    const wD = xb - xa, hD = yb - ya;
    if (!(wD > 40 && hD > 40)) return;
    if (style === 'shaker') {
      const fr = Math.min(shakerFrameWidth(wD, hD), wD * 0.34, hD * 0.34);
      target.push('<g class="kt-front-deco" data-style="shaker" data-frame="' + fmt(fr) + '" data-recess="' + SHAKER_RECESS + '">' +
        mrect(xa + fr, xb - fr, ya + fr, yb - fr, { fill: 'none', stroke: '#6b7280', sw: 1.2 }) + '</g>');
    } else if (style === 'milled') {
      const pr = normalizeFrontProfile(profile);
      const pts = milledProfilePath(wD, hD, pr);
      const cxD = (xa + xb) / 2, cyD = (ya + yb) / 2;
      const poly = pts.map((p) => r2(X(cxD + p[0])) + ',' + r2(Y(cyD + p[1]))).join(' ');
      target.push('<g class="kt-front-deco" data-style="milled" data-profile="' + pr + '" data-depth="' + MILLED_DEPTH + '"><polygon points="' + poly + '" fill="none" stroke="#6b7280" stroke-width="1.4" vector-effect="non-scaling-stroke"/></g>');
    }
  };

  // S448: kolory korpusów/frontów i blatu wg materiałów ciągu + połysk na frontach.
  const firstMat = (store.state && store.state.materials && store.state.materials[0]) || null;
  const bodyMatId = run.material || run.bodyMaterial || (firstMat ? firstMat.id : null);
  const topMatId = run.topMaterial || bodyMatId;
  const bodyFill = materialFill(bodyMatId, '#f2f1ec', 0.64);
  const topFill = materialFill(topMatId, '#e7c79a', 0.18);
  const bodyMatName = ((bodyMatId && store.materialDef(bodyMatId)) || {}).name || bodyMatId || '—';
  const topMatName = ((topMatId && store.materialDef(topMatId)) || {}).name || topMatId || '—';
  const glossBand = (target, xa, xb, ya, yb) => {
    const wD = xb - xa, hD = yb - ya;
    if (!(wD > 40 && hD > 40)) return;
    const pts = [[xa + wD * 0.10, yb - 4], [xa + wD * 0.24, yb - 4], [xa + wD * 0.46, ya + 4], [xa + wD * 0.32, ya + 4]];
    target.push('<g class="kt-finish-gloss" data-finish="gloss"><polygon points="' + pts.map((p) => r2(X(p[0])) + ',' + r2(Y(p[1]))).join(' ') + '" fill="#ffffff" opacity="0.55"/></g>');
  };

  // Tło + obszar ściany
  push('<rect x="0" y="0" width="' + r2(vbW) + '" height="' + r2(vbH) + '" fill="#ffffff"/>');
  const wallEnd = Math.max(spanDraw, lay.wallLength || 0, lay.totalRun || 0);
  push(mrect(0, wallEnd, 0, roomH, { fill: '#f5f6f8', stroke: '#d1d5db', sw: 1.2 }));
  if (lay.wallLength > 0 && lay.totalRun > lay.wallLength + 0.5) {
    push(mrect(lay.wallLength, lay.totalRun, 0, roomH, { fill: '#fee2e2', stroke: 'none', opacity: 0.75 }));
  }
  // linie pomocnicze poziomów
  [PLINTH_H, cBottom, cTop, WALL_BASE_Y].forEach((yy) => {
    if (yy < roomH) push(mline(0, yy, wallEnd, yy, '#dbe2ea', 1, '6 6'));
  });
  // podłoga i sufit
  push(mline(0, 0, wallEnd, 0, '#111827', 2.6));
  push(mline(0, roomH, wallEnd, roomH, '#4b5563', 1.8));
  push(mline(0, 0, 0, roomH, '#9ca3af', 1.2));
  push(mline(wallEnd, 0, wallEnd, roomH, '#9ca3af', 1.2));
  if (lay.wallLength > 0 && Math.abs(lay.wallLength - wallEnd) > 1) {
    push(mline(lay.wallLength, 0, lay.wallLength, roomH, '#94a3b8', 1.4, '8 6'));
    push(txt(X(lay.wallLength) - 12, Y(roomH) + 54, T('kt.wallLimit') + ' ' + fmt(lay.wallLength), 46, { anchor: 'end', fill: '#64748b' }));
  }

  const selId = kState.selectedId;
  const conflictIds = new Set((lay.openingConflicts || []).map((c) => c.itemId));

  // ── S232: otwory (okna/drzwi) na ścianie — kontekst jak w plannerach IKEA/2020 ──
  (lay.openings || []).forEach((op) => {
    const ox0 = op.x0 - drawOff, ox1 = op.x1 - drawOff;
    if (ox1 <= 0 || ox0 >= wallEnd) return;
    const xa = Math.max(0, ox0), xb = Math.min(wallEnd, ox1);
    if (xb - xa < 5) return;
    const g = [];
    g.push('<g class="kt-opening" data-opening-id="' + esc(op.id) + '" data-opening-type="' + esc(op.type) + '" data-x0="' + fmt(op.x0) + '" data-x1="' + fmt(op.x1) + '">');
    if (op.type === 'window') {
      g.push(mrect(xa, xb, op.y0, op.y1, { fill: '#e0f2fe', stroke: '#475569', sw: 3 }));
      g.push(mrect(xa + 40, xb - 40, op.y0 + 40, op.y1 - 40, { fill: '#bfdbfe', stroke: '#64748b', sw: 1.6 }));
      const mx = (xa + xb) / 2;
      if (xb - xa > 500) g.push(mline(mx, op.y0 + 40, mx, op.y1 - 40, '#64748b', 1.4));
      g.push(mline(xa - 40, op.y0, xb + 40, op.y0, '#475569', 3));
    } else {
      g.push(mrect(xa, xb, op.y0, op.y1, { fill: '#eef2f7', stroke: '#334155', sw: 3 }));
      g.push(mrect(xa + 34, xb - 34, op.y0 + 30, op.y1 - 20, { fill: '#f8fafc', stroke: '#94a3b8', sw: 1.4 }));
      g.push('<circle cx="' + r2(X(xb - Math.min(120, (xb - xa) * 0.22))) + '" cy="' + r2(Y(op.y0 + Math.min(1050, (op.y1 - op.y0) * 0.5))) + '" r="16" fill="#475569"/>');
      g.push(mline(xa, 0, xb, 0, '#334155', 3.4));
    }
    g.push('</g>');
    push(g.join(''));
  });

  // ── Elementy dolne ──
  lay.baseItems.forEach((b) => {
    const tp = b.type;
    if (b.counterOnly) return; // blat rysowany zbiorczo
    const x0 = b.x0, x1 = b.x1, w = b.width;
    const yB = b.bodyBottom, yT = b.bodyTop;
    const cx = (x0 + x1) / 2;
    const g = [];
    // S717: puste miejsce dolne — slot bez korpusu, tylko obrys z etykietą.
    if (tp.empty) {
      const eY0 = 0, eY1 = PLINTH_H + b.height;
      g.push('<g class="kt-item kt-empty" data-kt-id="' + esc(b.item.id) + '" data-run="' + esc(run.id || '') + '" data-kt-drag="1" data-type="' + tp.key + '" data-num="K' + b.num + '" data-x0="' + fmt(x0) + '" data-x1="' + fmt(x1) + '" data-width="' + fmt(w) + '" data-height="' + fmt(b.height) + '" data-zone="lower" data-empty="1">');
      g.push('<title>' + esc('K' + b.num + ' ' + T(tp.labelKey) + ' ' + fmt(w) + '×' + fmt(b.height) + ' mm') + '</title>');
      g.push(mrect(x0, x1, eY0, eY1, { fill: '#f8fafc', stroke: '#94a3b8', sw: 1.7, dash: '12 9' }));
      const empTxt = T('kt.emptySpace');
      const eFs = Math.min(40, Math.max(18, Math.floor((w - 20) / (0.56 * Math.max(1, empTxt.length)))));
      g.push(txt(X(cx), Y((eY0 + eY1) / 2) + eFs * 0.35, empTxt, eFs, { anchor: 'middle', fill: '#64748b', weight: 600 }));
      g.push(txt(X(cx), Y(eY0) - 14, 'K' + b.num + ' · ' + fmt(w), Math.max(20, Math.min(30, eFs * 0.75)), { anchor: 'middle', fill: '#64748b' }));
      if (selId && b.item.id === selId) g.push(mrect(x0, x1, eY0, eY1, { fill: 'none', stroke: '#e0a33b', sw: 4.2, cls: 'kt-sel-frame' }));
      g.push('</g>');
      push(g.join(''));
      return;
    }
    const finB0 = itemFinish(b.item, run);
    const doorFront = tp.front === 'doors' || tp.front === 'sink' || tp.front === 'corner' || tp.front === 'corner128';
    const nd0 = doorFront ? (tp.front === 'corner' ? 2 : (tp.front === 'corner128' ? 1 : itemDoors(b.item, tp))) : null;
    g.push('<g class="kt-item' + (conflictIds.has(b.item.id) ? ' kt-conflict' : '') + '" data-kt-id="' + esc(b.item.id) + '" data-run="' + esc(run.id || '') + '" data-kt-drag="1" data-type="' + tp.key + '" data-num="K' + b.num + '" data-x0="' + fmt(x0) + '" data-x1="' + fmt(x1) + '" data-width="' + fmt(w) + '" data-height="' + fmt(b.height) + '" data-zone="lower"' + (nd0 != null ? ' data-doors="' + nd0 + '"' : '') + ' data-finish="' + esc(finB0) + '"' + (conflictIds.has(b.item.id) ? ' data-conflict="1"' : '') + '>');
    g.push('<title>' + esc('K' + b.num + ' ' + T(tp.labelKey) + ' ' + fmt(w) + '×' + fmt(b.height) + '×' + fmt(b.depth) + ' mm') + '</title>');
    if (isPlinthSupport(tp)) {
      g.push(mrect(x0, x1, 0, PLINTH_H, { fill: '#4b5563', stroke: 'none' }));
    }
    g.push(mrect(x0, x1, yB, yT, { fill: bodyFill, stroke: '#111827', sw: 2 }));
    const fL = (xa, ya, xb, yb, o) => { o = o || {}; g.push(mline(xa, ya, xb, yb, o.stroke || '#374151', o.w || 1.3, o.dash)); };
    const barV = (hx, hy, bw, bh) => '<rect x="' + r2(X(hx - bw / 2)) + '" y="' + r2(Y(hy + bh / 2)) + '" width="' + r2(bw) + '" height="' + r2(bh) + '" rx="' + r2(bw / 2) + '" fill="#1f2937"/>';
    const barH = (hx, hy, bw, bh) => '<rect x="' + r2(X(hx - bw / 2)) + '" y="' + r2(Y(hy + bh / 2)) + '" width="' + r2(bw) + '" height="' + r2(bh) + '" rx="' + r2(bh / 2) + '" fill="#1f2937"/>';
    const hgt = yT - yB;
    if (tp.front === 'doors' || tp.front === 'sink' || tp.front === 'corner' || tp.front === 'corner128') {
      const masked = tp.kind === 'szafka-slepy' && b.item.mask === true;
      const side128 = tp.front === 'corner128' ? corner128DoorSide(run, lay, b) : null;
      const nd = nd0; // S448: 0 drzwi = otwarte półki (bez sztucznego fallbacku na 2 skrzydła)
      const drawCornerInner = () => {
        // S233: karuzela 3/4 za skrzydłem — obrotowe półki (łuk) ze słupkiem
        const rr = Math.min(w * 0.30, hgt * 0.36);
        const ry0 = Y(yB + hgt * 0.46);
        g.push('<circle cx="' + r2(X(cx)) + '" cy="' + r2(ry0) + '" r="' + r2(rr) + '" fill="none" stroke="#9ca3af" stroke-width="1.4" stroke-dasharray="10 6"/>');
        g.push(mline(cx, yB + hgt * 0.46 - rr, cx, yB + hgt * 0.46 + rr, '#9ca3af', 1.2, '6 5'));
      };
      if (tp.front === 'corner128') {
        // S233d: narożna 128×60 = JEDNO skrzydło + stały front (drugi bok bez drzwi, zawiasów i uchwytu)
        fL(cx, yB + 3, cx, yT - 3, { w: 1.6 });
        g.push(barV(side128 === 'left' ? cx - 34 : cx + 34, yB + hgt * 0.55, 12, 90));
        const fx0 = side128 === 'left' ? cx + 2 : x0 + 2;
        const fx1 = side128 === 'left' ? x1 - 2 : cx - 2;
        g.push(mrect(fx0, fx1, yB + 2, yT - 2, { fill: '#f1f3f5', stroke: 'none', opacity: 0.9 }));
        fL(fx0 + 16, yB + 18, fx1 - 16, yT - 18, { stroke: '#cbd5e1', dash: '8 6' });
        fL(fx1 - 16, yB + 18, fx0 + 16, yT - 18, { stroke: '#cbd5e1', dash: '8 6' });
        drawCornerInner();
      } else if (masked) {
        // S233: ślepy narożnik z panelem maskującym — pełny front bez drzwi i uchwytów
        fL(x0 + 10, yB + 10, x1 - 10, yT - 10, { stroke: '#9ca3af', dash: '8 6' });
        fL(x1 - 10, yB + 10, x0 + 10, yT - 10, { stroke: '#9ca3af', dash: '8 6' });
      } else if (nd === 0) {
        // S448: 0 drzwi („same półki") — otwarte wnętrze z półkami zamiast dwóch skrzydeł
        const shRaw = b.item.shelfCount != null && b.item.shelfCount !== '' ? b.item.shelfCount : (tp.params && tp.params.shelfCount != null ? tp.params.shelfCount : 1);
        const shN = Math.max(1, Math.round(Number(shRaw) || 1));
        for (let k = 1; k <= shN; k++) fL(x0 + 4, yB + (hgt * k) / (shN + 1), x1 - 4, yB + (hgt * k) / (shN + 1), { stroke: '#9ca3af', w: 1.2, dash: '10 8' });
      } else if (nd === 1) {
        g.push(barV(x1 - 62, yB + hgt * 0.55, 12, 90));
      } else {
        fL(cx, yB + 3, cx, yT - 3, { w: 1.6 });
        g.push(barV(cx - 28, yB + hgt * 0.55, 12, 90));
        g.push(barV(cx + 28, yB + hgt * 0.55, 12, 90));
      }
      // S237: rama shaker / profil MDF frezowanego na skrzydłach (2D elewacja).
      const stB = itemFrontStyle(b.item, run), prB = itemFrontProfile(b.item, run);
      if (stB !== 'flat' && !masked && tp.front !== 'corner' && tp.front !== 'corner128' && nd > 0) {
        if (nd === 1) frontDeco(g, x0 + 2, x1 - 2, yB + 2, yT - 2, stB, prB);
        else { frontDeco(g, x0 + 2, cx - 2, yB + 2, yT - 2, stB, prB); frontDeco(g, cx + 2, x1 - 2, yB + 2, yT - 2, stB, prB); }
      }
      if (finB0 === 'gloss' && nd > 0) glossBand(g, x0 + 2, x1 - 2, yB + 2, yT - 2);
      if (tp.front === 'corner') {
        fL(x0 + 10, yB + 10, x1 - 10, yT - 10, { stroke: '#9ca3af', dash: '8 6' });
        fL(x1 - 10, yB + 10, x0 + 10, yT - 10, { stroke: '#9ca3af', dash: '8 6' });
      }
    } else if (tp.front === 'drawers') {
      const n = Math.max(1, Math.round((tp.params && tp.params.drawers) || 4));
      for (let i = 1; i < n; i++) fL(x0 + 2, yB + (hgt * i) / n, x1 - 2, yB + (hgt * i) / n, { w: 1.4 });
      for (let i = 0; i < n; i++) {
        const topY = yB + hgt - (hgt * i) / n;
        g.push(barH(cx, topY - 42, Math.min(210, w * 0.36), 13));
      }
      if (finB0 === 'gloss') glossBand(g, x0 + 2, x1 - 2, yB + 2, yT - 2);
    } else if (tp.front === 'pullout') {
      g.push(barV(cx, yT - 120, 14, 130));
      fL(x0 + 2, yB + 12, x1 - 2, yB + 12, { stroke: '#6b7280', w: 1.1 });
    } else if (tp.front === 'oven') {
      // S566 (K-02): ta sama geometria co 3D/BOM — szuflada, półka nośna, piekarnik 595 mm do blatu.
      const plt = podPiekarnikLayout({ width: w, height: hgt, depth: 560, thickness: 18, legsOn: true, legs: PLINTH_H, drawerHeight: b.item && b.item.drawerHeight });
      const baseOff = yB - PLINTH_H;
      const drTop = baseOff + plt.drawerY1;
      const shelfBot = baseOff + plt.shelfY0, shelfTop = baseOff + plt.shelfY1;
      fL(x0 + 2, drTop, x1 - 2, drTop, { w: 1.4 });
      g.push(barH(cx, drTop - 32, Math.min(230, w * 0.45), 14));
      fL(x0 + 2, shelfBot, x1 - 2, shelfBot, { stroke: '#9ca3af', w: 1.1 });
      fL(x0 + 2, shelfTop, x1 - 2, shelfTop, { stroke: '#9ca3af', w: 1.1 });
      const ox0 = x0 + 26, ox1 = x1 - 26, oy0 = baseOff + plt.ovenBottom, oy1 = baseOff + plt.ovenTop;
      g.push(mrect(ox0, ox1, oy0, oy1, { fill: '#f8fafc', stroke: '#374151', sw: 1.8 }));
      g.push(mrect(ox0 + 8, ox1 - 8, oy1 - 82, oy1 - 8, { fill: '#e5e7eb', stroke: '#6b7280', sw: 1.2 }));
      g.push(mrect(ox0 + 12, ox1 - 12, oy0 + 26, oy1 - 100, { fill: '#eef2f7', stroke: '#9ca3af', sw: 1.2 }));
      g.push(barH(cx, oy1 - 108, Math.min(300, w * 0.6), 14));
      const btn = (bx) => '<circle cx="' + r2(X(bx)) + '" cy="' + r2(Y(oy1 - 44)) + '" r="8" fill="#6b7280"/>';
      g.push(btn(ox0 + 46)); g.push(btn(ox0 + 78));
    } else if (tp.front === 'dishwasher') {
      const stripH = 68;
      g.push(mrect(x0 + 4, x1 - 4, yT - stripH, yT - 4, { fill: '#e5e7eb', stroke: '#374151', sw: 1.4 }));
      g.push(mrect(x0 + 30, x0 + 120, yT - stripH + 20, yT - stripH + 46, { fill: '#111827', stroke: 'none', rx: 4 }));
      const kx = x1 - 96, ky = yT - stripH + 34;
      g.push('<circle cx="' + r2(X(kx)) + '" cy="' + r2(Y(ky)) + '" r="10" fill="#4b5563"/>');
      g.push('<circle cx="' + r2(X(kx + 34)) + '" cy="' + r2(Y(ky)) + '" r="10" fill="#4b5563"/>');
      g.push(barH(cx, yT - 118, Math.min(280, w * 0.52), 15));
      fL(x0 + 6, yB + 24, x1 - 6, yB + 24, { stroke: '#6b7280', w: 1.2 });
    } else if (tp.front === 'tall') {
      const ndT = itemDoors(b.item, tp);
      if (ndT === 0) {
        const shT = b.item.shelfCount != null && b.item.shelfCount !== '' ? b.item.shelfCount : (tp.params && tp.params.shelfCount != null ? tp.params.shelfCount : 5);
        const nT = Math.max(1, Math.round(Number(shT) || 1));
        for (let k = 1; k <= nT; k++) fL(x0 + 4, yB + (hgt * k) / (nT + 1), x1 - 4, yB + (hgt * k) / (nT + 1), { stroke: '#9ca3af', w: 1.2, dash: '10 8' });
      } else if (ndT === 1) {
        g.push(barV(x1 - 62, yB + hgt * 0.52, 12, 100));
      } else {
        fL(cx, yB + 4, cx, yT - 4, { w: 1.6 });
        g.push(barV(cx - 28, yB + hgt * 0.52, 12, 100));
        g.push(barV(cx + 28, yB + hgt * 0.52, 12, 100));
      }
      if (ndT > 0) {
        fL(x0 + 3, yB + 300, x1 - 3, yB + 300, { stroke: '#9ca3af', w: 1.1, dash: '10 8' });
        g.push(barH(cx, yB + 330, Math.min(220, w * 0.4), 13));
      }
      // S237: rama shaker / profil MDF frezowanego na froncie wysokiej szafki.
      const stT = itemFrontStyle(b.item, run), prT = itemFrontProfile(b.item, run);
      if (stT !== 'flat' && ndT > 0) {
        if (ndT === 1) frontDeco(g, x0 + 2, x1 - 2, yB + 2, yT - 2, stT, prT);
        else { frontDeco(g, x0 + 2, cx - 2, yB + 2, yT - 2, stT, prT); frontDeco(g, cx + 2, x1 - 2, yB + 2, yT - 2, stT, prT); }
      }
      if (finB0 === 'gloss' && ndT > 0) glossBand(g, x0 + 2, x1 - 2, yB + 2, yT - 2);
    } else if (tp.front === 'larder') {
      // S238: spiżarka 600 — drzwi (1 lub 2) + linie półek (6 na 2100) + uchwyty
      const ndL = itemDoors(b.item, tp);
      if (ndL === 1) g.push(barV(x1 - 62, yB + hgt * 0.52, 12, 100));
      else if (ndL >= 2) { fL(cx, yB + 4, cx, yT - 4, { w: 1.6 }); g.push(barV(cx - 28, yB + hgt * 0.52, 12, 100)); g.push(barV(cx + 28, yB + hgt * 0.52, 12, 100)); }
      const nS = b.item.shelfCount != null && b.item.shelfCount !== '' ? Math.max(1, Math.round(Number(b.item.shelfCount))) : Math.max(4, Math.min(8, Math.round((hgt - 200) / 310)));
      for (let i = 1; i <= nS; i++) { const sy = yB + (hgt * i) / (nS + 1); fL(x0 + 6, sy, x1 - 6, sy, { stroke: '#9ca3af', w: 1.1, dash: '10 8' }); }
      const stS = itemFrontStyle(b.item, run), prS = itemFrontProfile(b.item, run);
      if (stS !== 'flat' && ndL > 0) {
        if (ndL === 1) frontDeco(g, x0 + 2, x1 - 2, yB + 2, yT - 2, stS, prS);
        else { frontDeco(g, x0 + 2, cx - 2, yB + 2, yT - 2, stS, prS); frontDeco(g, cx + 2, x1 - 2, yB + 2, yT - 2, stS, prS); }
      }
      if (finB0 === 'gloss' && ndL > 0) glossBand(g, x0 + 2, x1 - 2, yB + 2, yT - 2);
    } else if (tp.front === 'tall-cargo') {
      // S238: cargo wysokie 300 — front wysuwany na całą wysokość + kosze (linie przerywane) + uchwyt
      const nB = b.item.shelfCount != null && b.item.shelfCount !== '' ? Math.max(2, Math.round(Number(b.item.shelfCount))) : Math.max(4, Math.min(6, Math.round((hgt - 200) / 380)));
      g.push(barV(x1 - 52, yB + hgt * 0.72, 14, 130));
      for (let i = 0; i < nB; i++) {
        const cyB = yB + 90 + ((hgt - 180) * (i + 0.5)) / nB;
        fL(x0 + 10, cyB - 54, x1 - 10, cyB - 54, { stroke: '#9ca3af', w: 1.1, dash: '10 8' });
        fL(x0 + 10, cyB + 54, x1 - 10, cyB + 54, { stroke: '#9ca3af', w: 1.1, dash: '10 8' });
      }
    } else if (tp.front === 'fridge-under') {
      // S238: lodówka podblatowa — kratka wentylacyjna 100 mm u dołu, drzwi 600×714 nad nią, uchwyt poziomy u góry
      const ventH = Math.min(100, Math.max(60, hgt * 0.12));
      g.push(mrect(x0 + 3, x1 - 3, yB + 3, yB + ventH - 2, { fill: '#e5e7eb', stroke: '#374151', sw: 1.4 }));
      for (let i = 0; i < 4; i++) { const sy = yB + 16 + i * Math.max(12, (ventH - 26) / 3); fL(x0 + 18, sy, x1 - 18, sy, { stroke: '#6b7280', w: 1.2 }); }
      fL(x0 + 2, yB + ventH, x1 - 2, yB + ventH, { w: 1.6 });
      g.push(barH(cx, yT - 56, Math.min(300, w * 0.46), 14));
      fL(x0 + 4, yB + ventH + 6, x1 - 4, yB + ventH + 6, { stroke: '#9ca3af', w: 1.0, dash: '8 6' });
    } else if (tp.front === 'fridge') {
      // S295: lodówka do zabudowy jak w 3D — kratka wentylacyjna u dołu, nisza z dwoma frontami
      // (chłodziarka ~64% / zamrażarka), szczelina, pionowe uchwyty przy szczelinie po stronie wolnej od ciągu.
      const fc = tp.params || {};
      const nicheB2 = Math.max(0, Math.min(300, Number(fc.nicheBottom != null ? fc.nicheBottom : 100)));
      const nicheH2 = Math.max(1000, Math.min(hgt - 36 - nicheB2 - 80, Number(fc.nicheHeight) || 1780));
      const ventH = Math.max(40, nicheB2 - 6);
      g.push(mrect(x0 + 3, x1 - 3, yB + 3, yB + ventH, { fill: '#e5e7eb', stroke: '#374151', sw: 1.4 }));
      for (let i = 0; i < 4; i++) { const sy = yB + 14 + (i * Math.max(10, (ventH - 24) / 3)); fL(x0 + 18, sy, x1 - 18, sy, { stroke: '#6b7280', w: 1.2 }); }
      const fridgeBottom = yB + nicheB2 + 4;
      const fridgeTop = yB + nicheB2 + nicheH2 - 2;
      const frH2 = fridgeTop - fridgeBottom;
      const splitY = fridgeBottom + Math.round((frH2 - 4) * 0.64);
      fL(x0 + 3, splitY, x1 - 3, splitY, { w: 1.8 });
      const frHinge = fridgeHingeSide(b, lay, b.item);
      const hx = frHinge === 'left' ? x1 - 62 : x0 + 62;
      g.push(barV(hx, splitY - 142, 12, 140));
      g.push(barV(hx, splitY + 142, 12, 140));
      // górny front (nad niszą lodówki) — delikatna linia podziału, jak w obudowie
      const topZone = hgt - nicheB2 - nicheH2;
      if (topZone > 40) fL(x0 + 3, yT - topZone, x1 - 3, yT - topZone, { w: 1.2, dash: '10 6' });
    } else if (tp.front === 'tall-oven' || tp.front === 'tall-oven-cargo') {
      // S582: strefy AGD slupka liczone od podlogi (slupek ma nozki 100 + cokol, corpus 100..2100 — jak w 3D)
      const yB = 0;
      // Słupek z piekarnikiem / mikrofalą (S140): okna AGD na wysokości + fronty wokół (dół = szuflada, góra nad AGD)
      const sl = templates.tallOvenSlots(b.height, templates.normalizeTallOvenConfig(b.item && b.item.agdConfig), 18);
      const topFrontBottom = yB + sl.topFront.y0;
      fL(x0 + 2, topFrontBottom, x1 - 2, topFrontBottom, { w: 1.4 });
      // uchwyty poziome: górna krawędź frontu dolnego i dolna krawędź frontu górnego
      if (!tp.cargoCombi) g.push(barH(cx, yB + (sl.ovenBottom != null ? sl.ovenBottom : sl.mwBottom) - 48, Math.min(230, w * 0.42), 14));
      if (sl.topFront.y1 - sl.topFront.y0 >= 80) g.push(barH(cx, topFrontBottom + 46, Math.min(230, w * 0.42), 14));
      if (sl.ovenBottom != null) {
        const ox0 = x0 + 4, ox1 = x1 - 4, oy0 = yB + sl.ovenBottom, oy1 = yB + sl.ovenTop;
        g.push(mrect(ox0, ox1, oy0, oy1, { fill: '#f8fafc', stroke: '#374151', sw: 1.8 }));
        g.push(mrect(ox0 + 8, ox1 - 8, oy0 + 10, oy1 - 10, { fill: '#e5e7eb', stroke: '#6b7280', sw: 1.2 }));
        g.push(mrect(ox0 + 12, ox1 - 12, oy0 + 42, oy1 - 96, { fill: '#eef2f7', stroke: '#9ca3af', sw: 1.2 }));
        g.push(barH(cx, oy1 - 78, Math.min(320, w * 0.62), 14));
        const btn = (bx) => '<circle cx="' + r2(X(bx)) + '" cy="' + r2(Y(oy0 + 62)) + '" r="8" fill="#6b7280"/>';
        g.push(btn(ox0 + 46)); g.push(btn(ox0 + 78));
        g.push(mrect(ox1 - 112, ox1 - 34, oy0 + 48, oy0 + 74, { fill: '#111827', stroke: 'none', rx: 3 }));
      }
      if (sl.mwBottom != null) {
        const mx0 = x0 + 4, mx1 = x1 - 4, my0 = yB + sl.mwBottom, my1 = yB + sl.mwTop;
        g.push(mrect(mx0, mx1, my0, my1, { fill: '#f8fafc', stroke: '#374151', sw: 1.8 }));
        const glW = (mx1 - mx0) * 0.62;
        g.push(mrect(mx0 + 12, mx0 + 6 + glW, my0 + 26, my1 - 32, { fill: '#eef2f7', stroke: '#9ca3af', sw: 1.2 }));
        g.push(mrect(mx0 + glW + 20, mx1 - 14, my0 + 30, my1 - 70, { fill: '#e5e7eb', stroke: '#6b7280', sw: 1.1 }));
        g.push(barV(mx0 + glW + 9, (my0 + my1) / 2, 12, Math.min(220, (my1 - my0) * 0.52)));
        g.push('<circle cx="' + r2(X(mx0 + glW + (mx1 - mx0 - glW) / 2)) + '" cy="' + r2(Y(my0 + 40)) + '" r="9" fill="#4b5563"/>');
      }
      if (sl.warmerBottom != null) {
        const wx0 = x0 + 4, wx1 = x1 - 4, wy0 = yB + sl.warmerBottom, wy1 = yB + sl.warmerTop;
        g.push(mrect(wx0, wx1, wy0, wy1, { fill: '#f8fafc', stroke: '#374151', sw: 1.8 }));
        g.push(barH(cx, wy1 - 34, Math.min(300, w * 0.5), 12));
        g.push('<circle cx="' + r2(X(wx1 - 46)) + '" cy="' + r2(Y((wy0 + wy1) / 2)) + '" r="8" fill="#4b5563"/>');
      }
      // linia półki nad AGD (pod frontem górnym)
      fL(x0 + 2, yB + sl.topZoneStart, x1 - 2, yB + sl.topZoneStart, { stroke: '#9ca3af', w: 1.1, dash: '10 8' });
      if (tp.cargoCombi) {
        // S238: kombi cargo+AGD — front wysuwany z koszami pod piekarnikiem (do półki pod AGD)
        const cargoTop = yB + (sl.ovenBottom != null ? sl.ovenBottom : sl.mwBottom) - 3;
        const cH = Math.max(200, cargoTop - yB);
        const nCB = Math.max(2, Math.min(5, Math.round((cH - 80) / 230)));
        g.push(barH(cx, cargoTop - 40, Math.min(260, w * 0.5), 15));
        for (let i = 0; i < nCB; i++) {
          const cyB = yB + 60 + ((cH - 120) * (i + 0.5)) / nCB;
          fL(x0 + 12, cyB - 54, x1 - 12, cyB - 54, { stroke: '#9ca3af', w: 1.1, dash: '10 8' });
          fL(x0 + 12, cyB + 54, x1 - 12, cyB + 54, { stroke: '#9ca3af', w: 1.1, dash: '10 8' });
        }
      }
    }
    // etykieta: numer, wymiary, typ
    const shortName = T(tp.shortKey || tp.labelKey);
    const bodyH = yT - yB;
    const fsN = w >= 420 ? 60 : (w >= 260 ? 48 : 38);
    const fsD = w >= 420 ? 44 : 34;
    let fsT = 38;
    const estW = shortName.length * 0.56 * fsT;
    if (estW > w - 28) fsT = Math.max(20, Math.floor((w - 28) / (0.56 * Math.max(1, shortName.length))));
    const cxSvg = X(cx);
    if (bodyH >= 250) {
      let by = Y(yT) + 22 + fsN;
      g.push(txt(cxSvg, by, 'K' + b.num, fsN, { anchor: 'middle', weight: 700 }));
      by += fsD + 10;
      g.push(txt(cxSvg, by, fmt(w) + '×' + fmt(b.height), fsD, { anchor: 'middle', fill: '#374151', weight: 600 }));
      by += fsT + 10;
      g.push(txt(cxSvg, by, shortName, fsT, { anchor: 'middle', fill: '#6b7280' }));
    } else if (bodyH >= 120) {
      const by = Y(yT) + 18 + fsN * 0.8;
      g.push(txt(cxSvg, by, 'K' + b.num, fsN, { anchor: 'middle', weight: 700 }));
    }
    if (selId && b.item.id === selId) g.push(mrect(x0, x1, yB, yT, { fill: 'none', stroke: '#e0a33b', sw: 4.2, cls: 'kt-sel-frame' }));
    g.push('</g>');
    push(g.join(''));
  });

  // ── Elementy górne (przycinane skosem) ──
  lay.wallItems.forEach((w) => {
    if (w.effH < 1) return;
    const tp = w.type;
    const x0 = w.x0, x1 = w.x1, wd = w.width;
    const yB = WALL_BASE_Y;
    const cx = (x0 + x1) / 2;
    const h0 = Math.max(0, w.h0), h1 = Math.max(0, w.h1);
    const yT0 = yB + h0, yT1 = yB + h1;
    const effH = w.effH;
    const g = [];
    // S717: puste miejsce górne — slot bez szafki, tylko obrys z etykietą.
    if (tp.empty) {
      g.push('<g class="kt-item kt-empty" data-kt-id="' + esc(w.item.id) + '" data-run="' + esc(run.id || '') + '" data-kt-drag="1" data-type="' + tp.key + '" data-num="K' + w.num + '" data-x0="' + fmt(x0) + '" data-x1="' + fmt(x1) + '" data-width="' + fmt(wd) + '" data-height="' + fmt(effH) + '" data-nominal="' + fmt(w.height) + '" data-zone="upper" data-empty="1">');
      g.push('<title>' + esc('K' + w.num + ' ' + T(tp.labelKey) + ' ' + fmt(wd) + '×' + fmt(w.height) + '×' + fmt(w.depth) + ' mm') + '</title>');
      g.push(mrect(x0, x1, yB, yB + effH, { fill: '#f8fafc', stroke: '#94a3b8', sw: 1.7, dash: '12 9' }));
      const empTxt = T('kt.emptySpace');
      const eFs = Math.min(40, Math.max(18, Math.floor((wd - 20) / (0.56 * Math.max(1, empTxt.length)))));
      g.push(txt(X(cx), Y(yB + effH / 2) + eFs * 0.35, empTxt, eFs, { anchor: 'middle', fill: '#64748b', weight: 600 }));
      g.push(txt(X(cx), Y(yB) - 14, 'K' + w.num + ' · ' + fmt(wd), Math.max(20, Math.min(30, eFs * 0.75)), { anchor: 'middle', fill: '#64748b' }));
      if (selId && w.item.id === selId) g.push(mrect(x0, x1, yB, yB + effH, { fill: 'none', stroke: '#e0a33b', sw: 4.2, cls: 'kt-sel-frame' }));
      g.push('</g>');
      push(g.join(''));
      return;
    }
    const finW0 = itemFinish(w.item, run);
    const doorUpper = tp.front === 'doors' || tp.front === 'hood';
    const ndW0 = doorUpper ? itemDoors(w.item, tp) : null;
    g.push('<g class="kt-item' + (conflictIds.has(w.item.id) ? ' kt-conflict' : '') + '" data-kt-id="' + esc(w.item.id) + '" data-run="' + esc(run.id || '') + '" data-kt-drag="1" data-type="' + tp.key + '" data-num="K' + w.num + '" data-x0="' + fmt(x0) + '" data-x1="' + fmt(x1) + '" data-width="' + fmt(wd) + '" data-height="' + fmt(effH) + '" data-nominal="' + fmt(w.height) + '" data-zone="upper"' + (ndW0 != null ? ' data-doors="' + ndW0 + '"' : '') + ' data-finish="' + esc(finW0) + '"' + (conflictIds.has(w.item.id) ? ' data-conflict="1"' : '') + '>');
    g.push('<title>' + esc('K' + w.num + ' ' + T(tp.labelKey) + ' ' + fmt(wd) + '×' + fmt(w.height) + (w.clipped ? ' → ' + fmt(effH) : '') + '×' + fmt(w.depth) + ' mm') + '</title>');
    if (Math.abs(yT0 - yT1) > 0.5) g.push(poly([[x0, yB], [x1, yB], [x1, yT1], [x0, yT0]], { fill: bodyFill, stroke: '#111827', sw: 2 }));
    else g.push(mrect(x0, x1, yB, yB + effH, { fill: bodyFill, stroke: '#111827', sw: 2 }));
    const fL = (xa, ya, xb, yb, o) => { o = o || {}; g.push(mline(xa, ya, xb, yb, o.stroke || '#374151', o.w || 1.3, o.dash)); };
    const barV = (hx, hy, bw, bh) => '<rect x="' + r2(X(hx - bw / 2)) + '" y="' + r2(Y(hy + bh / 2)) + '" width="' + r2(bw) + '" height="' + r2(bh) + '" rx="' + r2(bw / 2) + '" fill="#1f2937"/>';
    const barH = (hx, hy, bw, bh) => '<rect x="' + r2(X(hx - bw / 2)) + '" y="' + r2(Y(hy + bh / 2)) + '" width="' + r2(bw) + '" height="' + r2(bh) + '" rx="' + r2(bh / 2) + '" fill="#1f2937"/>';
    const yTopMin = yB + effH;
    if (tp.front === 'doors' || tp.front === 'hood') {
      const topEff = Math.max(yB + 40, yTopMin - 4);
      const ndW = ndW0;
      const lift = liftCapable(tp) ? itemLift(w.item) : '';
      if (ndW === 0) {
        // S448: 0 drzwi — otwarte półki także w szafce wiszącej
        const shW = w.item.shelfCount != null && w.item.shelfCount !== '' ? w.item.shelfCount : (tp.params && tp.params.shelfCount != null ? tp.params.shelfCount : 1);
        const shN = Math.max(1, Math.round(Number(shW) || 1));
        for (let k = 1; k <= shN; k++) fL(x0 + 4, yB + (effH * k) / (shN + 1), x1 - 4, yB + (effH * k) / (shN + 1), { stroke: '#9ca3af', w: 1.2, dash: '10 8' });
      } else if (lift) {
        // S158: klapa Aventos - front na całą szerokość, siłowniki w narożnikach górnych, HF z podziałem na 2 fronty.
        if (lift === 'hf') {
          const sy = yB + effH * 0.62;
          fL(x0 + 2, sy, x1 - 2, sy, { w: 1.5 });
        }
        const sk = Math.min(70, effH * 0.22);
        g.push(mline(x0 + Math.min(24, wd * 0.1), topEff - 6, x0 + Math.min(24, wd * 0.1) + 26, topEff - sk, '#374151', 2.6));
        g.push(mline(x1 - Math.min(24, wd * 0.1), topEff - 6, x1 - Math.min(24, wd * 0.1) - 26, topEff - sk, '#374151', 2.6));
        if (effH > 130) g.push(barH(cx, yB + 34, Math.min(190, wd * 0.35), 11));
      } else if (ndW === 1) {
        if (effH > 200) g.push(barV(x1 - 56, yB + effH * 0.5, 11, 78));
      } else {
        fL(cx, yB + 3, cx, topEff, { w: 1.6 });
        if (effH > 200) { g.push(barV(cx - 26, yB + effH * 0.5, 11, 78)); g.push(barV(cx + 26, yB + effH * 0.5, 11, 78)); }
      }
      // S237: szklane skrzydła (wall-glass) — tafla + taśma LED pod górną płytą; shaker/frez na drewnianych frontach.
      const glW = itemGlassFront(w.item, tp);
      const stW = itemFrontStyle(w.item, run), prW = itemFrontProfile(w.item, run);
      if (glW) {
        g.push(mrect(x0 + 3, x1 - 3, yB + 3, topEff, { fill: '#e0f2fe', stroke: 'none', opacity: 0.5, cls: 'kt-glass-front' }));
        g.push('<g class="kt-inner-led" data-led="inside">' + mline(x0 + 26, topEff - 34, x1 - 26, topEff - 34, '#f59e0b', 1.8, '10 6') + '</g>');
      } else if (stW !== 'flat' && !lift && ndW > 0) {
        if (ndW === 1) frontDeco(g, x0 + 2, x1 - 2, yB + 2, topEff - 2, stW, prW);
        else { frontDeco(g, x0 + 2, cx - 2, yB + 2, topEff - 2, stW, prW); frontDeco(g, cx + 2, x1 - 2, yB + 2, topEff - 2, stW, prW); }
      }
      if (finW0 === 'gloss' && ndW > 0) glossBand(g, x0 + 2, x1 - 2, yB + 2, topEff - 2);
      if (tp.front === 'hood') {
        // S206: okap ~62 mm, gorna krawedz dokladnie przy dnie szafki (ten sam poziom co 3D/BOM).
        g.push(mrect(x0 + Math.min(80, wd * 0.14), x1 - Math.min(80, wd * 0.14), yB - HOOD_BUILT_H, yB, { fill: '#cbd5e1', stroke: '#374151', sw: 1.6 }));
        g.push(mline(x0 + Math.min(80, wd * 0.14) + 20, yB - HOOD_BUILT_H / 2, x1 - Math.min(80, wd * 0.14) - 20, yB - HOOD_BUILT_H / 2, '#64748b', 1.2, '7 5'));
      }
    } else if (tp.front === 'drawers') {
      const n = Math.max(1, Math.round((tp.params && tp.params.drawers) || 2));
      for (let i = 1; i < n; i++) fL(x0 + 2, yB + (effH * i) / n, x1 - 2, yB + (effH * i) / n, { w: 1.4 });
      for (let i = 0; i < n; i++) {
        const topY = yB + effH - (effH * i) / n;
        g.push(barH(cx, topY - 36, Math.min(200, wd * 0.34), 12));
      }
      if (finW0 === 'gloss') glossBand(g, x0 + 2, x1 - 2, yB + 2, yB + effH - 2);
    }
    const liftLabel = liftCapable(tp) ? itemLift(w.item) : '';
    const shortName = T(tp.shortKey || tp.labelKey) + (liftLabel ? ' · Aventos ' + liftLabel.toUpperCase() : '');
    const fsN = wd >= 420 ? 54 : (wd >= 260 ? 44 : 36);
    const fsD = wd >= 420 ? 40 : 32;
    let fsT = 34;
    if (shortName.length * 0.56 * fsT > wd - 24) fsT = Math.max(18, Math.floor((wd - 24) / (0.56 * Math.max(1, shortName.length))));
    const cxSvg = X(cx);
    let by = Y(yTopMin) + 18 + fsN;
    if (effH >= 230) {
      g.push(txt(cxSvg, by, 'K' + w.num, fsN, { anchor: 'middle', weight: 700 }));
      by += fsD + 8;
      g.push(txt(cxSvg, by, fmt(wd) + '×' + fmt(effH), fsD, { anchor: 'middle', fill: '#374151', weight: 600 }));
      by += fsT + 8;
      g.push(txt(cxSvg, by, shortName, fsT, { anchor: 'middle', fill: '#6b7280' }));
    } else if (effH >= 110) {
      g.push(txt(cxSvg, by, 'K' + w.num, fsN, { anchor: 'middle', weight: 700 }));
    }
    if (selId && w.item.id === selId) g.push(poly([[x0, yB], [x1, yB], [x1, yT1], [x0, yT0]], { fill: 'none', stroke: '#e0a33b', sw: 4.2, cls: 'kt-sel-frame' }));
    g.push('</g>');
    push(g.join(''));
  });

  // ── Blat (ciągły po przebiegach) ──
  lay.counterRuns.forEach((cr) => {
    push(mrect(cr.x0, cr.x1, cBottom, cTop, { fill: topFill, stroke: '#111827', sw: 1.8 }));
    const cuts = counterCutoutsFor(lay.baseItems, cr);
    cuts.forEach((c) => {
      const xa = cr.x0 + c.x - c.w / 2, xb = cr.x0 + c.x + c.w / 2;
      push('<g class="kt-cut" data-cut="' + c.type + '" data-x="' + r2(c.x) + '">');
      push(mrect(xa, xb, cBottom, cTop, { fill: c.type === 'sink' ? '#cfe3f5' : '#f5d6cf', stroke: '#1d4ed8', sw: 1.7, dash: '10 6' }));
      push(txt(X((xa + xb) / 2), Y(cTop) - 14, c.type === 'sink' ? T('kt.cutSink') : T('kt.cutHob'), 34, { anchor: 'middle', fill: '#1d4ed8', weight: 700 }));
      push('</g>');
    });
  });

  // S234/S234c: łącza monolitu na blacie L/U (także w elewacji) — proste 90° (mitra tylko opcjonalnie).
  try {
    const allR = ensureKitchenRuns();
    if (allR.length > 1 && resolveBlatMode(run) === 'monolith' && lay.counterRuns && lay.counterRuns.length) {
      const planE = buildCountertopPlan(allR, run, lay);
      if (planE && (planE.shape === 'L' || planE.shape === 'U') && planE.joints.length) {
        const roomE = store.room || {};
        const Wd = Number(roomE.width) || 3000, Dd = Number(roomE.depth) || 4000;
        const gwE = runWallGeom(run, Wd, Dd);
        const offE = layoutOff(run);
        const projS = (x, z) => (gwE.ux * (x - gwE.ox) + gwE.uz * (z - gwE.oz)) - offE;
        const crMin = Math.min.apply(null, lay.counterRuns.map((c) => c.x0));
        const crMax = Math.max.apply(null, lay.counterRuns.map((c) => c.x1));
        planE.joints.forEach((j) => {
          if (j.runA !== run.id && j.runB !== run.id) return;
          const s1 = projS(j.x1, j.z1), s2 = projS(j.x2, j.z2);
          let sx = Math.min(s1, s2);
          sx = Math.max(crMin, Math.min(crMax, sx));
          const dir = (sx - crMin < crMax - sx) ? 1 : -1;
          const jKind = j.kind || 'butt';
          push('<g class="kt-joint-elev" data-joint="' + esc(j.id) + '" data-angle="' + (j.angle || 90) + '" data-kind="' + esc(jKind) + '" data-s="' + fmt(sx) + '">');
          if (jKind === 'miter') push(mline(sx, cBottom, sx + dir * cThick, cTop, '#7c4a03', 2.4, '7 5'));
          else push(mline(sx, cBottom, sx, cTop, '#7c4a03', 2.4, '7 5'));
          push(txt(X(sx + dir * 12), Y(cTop) - 10, j.id + ' ' + (j.angle || 90) + '°', 30, { anchor: dir > 0 ? 'start' : 'end', fill: '#7c4a03', weight: 700 }));
          push('</g>');
        });
      }
    }
  } catch (e) {}

  // ── Zlewy: bateria nad blatem ──
  lay.baseItems.forEach((b) => {
    if (!isSinkUnit(b.type) || b.item.sinkDecor === false) return;
    const cx = (b.x0 + b.x1) / 2;
    push(mline(cx, cTop, cx, cTop + 150, '#374151', 2.4));
    push(mline(cx, cTop + 150, cx + 110, cTop + 150, '#374151', 2.4));
    push(mline(cx + 110, cTop + 150, cx + 110, cTop + 108, '#374151', 2.4));
    push(mrect(cx - Math.min(210, b.width * 0.3), cx + Math.min(210, b.width * 0.3), cTop - 4, cTop + 8, { fill: '#d1d5db', stroke: '#6b7280', sw: 1.1, rx: 3 }));
  });

  // ── Linia skosu ──
  if (lay.slopeOn) {
    const s0 = Math.min(spanDraw, lay.slopeStart || 0);
    const s1 = Math.min(spanDraw, lay.slopeEnd != null ? lay.slopeEnd : spanDraw);
    if (s0 > 0.5) push(mline(0, lay.slopeAt(0), s0, lay.slopeAt(s0), '#b45309', 2, '6 6'));
    if (s1 < spanDraw - 0.5) push(mline(s1, lay.slopeAt(s1), spanDraw, lay.slopeAt(spanDraw), '#b45309', 2, '6 6'));
    const yL = lay.slopeAt(s0), yR = lay.slopeAt(s1);
    push(mline(s0, yL, s1, yR, '#b45309', 2.6, '14 9'));
    const lx = (s0 + s1) / 2;
    const partial = (lay.slopeStart || 0) > 0.5 || (lay.slopeEnd != null && lay.slopeEnd < spanDraw - 0.5);
    push(txt(X(lx), Y((yL + yR) / 2) - 26, T('kt.dim.slope') + ': ' + fmt(lay.slopeLow) + '–' + fmt(lay.slopeHigh) + ' mm' + (partial ? ' (' + fmt(s0) + '–' + fmt(s1) + ')' : ''), 48, { anchor: 'middle', fill: '#b45309', weight: 700 }));
  }

  // ── Łańcuchy wymiarów poziome ──
  const chain = (ySvg, segs, rowKey) => {
    if (!segs.length) return;
    const xA = X(segs[0].x0), xB = X(segs[segs.length - 1].x1);
    push(line(xA, ySvg, xB, ySvg, '#2563eb', 1.7));
    const seenExt = new Set();
    segs.forEach((sg, i) => {
      const sx0 = X(sg.x0), sx1 = X(sg.x1);
      if (i === 0) { push(tick(sx0, ySvg)); }
      push(tick(sx1, ySvg));
      [sx0, sx1].forEach((sx) => {
        const key = Math.round(sx);
        if (seenExt.has(key)) return; seenExt.add(key);
        push(line(sx, TOP + 6, sx, ySvg - 22, '#94a3b8', 1, '5 5'));
      });
      const segW = sg.x1 - sg.x0;
      const label = sg.label != null ? sg.label : fmt(segW);
      if (segW < 170) {
        push(txt((sx0 + sx1) / 2, ySvg - 12, label, 42, { anchor: 'start', fill: '#1d4ed8', weight: 600, rot: -90 }));
      } else {
        const fs = Math.min(58, Math.max(34, Math.round(segW * 0.42)));
        push(txt((sx0 + sx1) / 2, ySvg - 16, label, fs, { anchor: 'middle', fill: '#1d4ed8', weight: 600 }));
      }
    });
    if (rowKey) push(txt(L - 220, ySvg + 18, T(rowKey), 46, { anchor: 'end', fill: '#6b7280', weight: 600 }));
  };
  const overallY = 210;
  if (lay.totalRun > 0) {
    push(line(X(0), overallY, X(lay.totalRun), overallY, '#1d4ed8', 2));
    push(tick(X(0), overallY)); push(tick(X(lay.totalRun), overallY));
    push(arrow(X(0), overallY, 'left'));
    push(arrow(X(lay.totalRun), overallY, 'right'));
    push(line(X(0), TOP + 6, X(0), overallY - 22, '#94a3b8', 1, '5 5'));
    push(line(X(lay.totalRun), TOP + 6, X(lay.totalRun), overallY - 22, '#94a3b8', 1, '5 5'));
    push(txt(X(lay.totalRun / 2), overallY - 20, T('kt.dim.total') + ': ' + fmt(lay.totalRun) + ' mm', 62, { anchor: 'middle', fill: '#1d4ed8', weight: 700 }));
  }
  if (lay.baseItems.some((b) => !b.counterOnly)) {
    chain(365, lay.baseItems.filter((b) => !b.counterOnly).map((b) => ({ x0: b.x0, x1: b.x1 })), 'kt.lower');
  }
  if (lay.wallItems.length) {
    chain(520, lay.wallItems.map((w) => ({ x0: w.x0, x1: w.x1 })), 'kt.upper');
  }

  // ── Łańcuch pionowy po lewej ──
  const bands = [];
  const normalBase = lay.baseItems.filter((b) => !b.tall && !b.counterOnly);
  const hasBase = normalBase.length > 0;
  const hasCounter = lay.counterRuns.length > 0;
  const hasWall = lay.wallItems.length > 0;
  const maxBaseBodyTop = hasBase ? Math.max.apply(null, normalBase.map((b) => b.bodyTop)) : 0;
  if (!lay.baseItems.length && !hasWall) {
    bands.push({ y0: 0, y1: PLINTH_H, key: 'kt.dim.plinth' });
    bands.push({ y0: PLINTH_H, y1: PLINTH_H + BASE_MAX_H, key: 'kt.dim.body' });
    bands.push({ y0: PLINTH_H + BASE_MAX_H, y1: cTop, key: 'kt.dim.top', value: cThick });
    bands.push({ y0: cTop, y1: WALL_BASE_Y, key: 'kt.dim.gap' });
    const refTop = Math.min(roomH, WALL_BASE_Y + 700);
    if (refTop > WALL_BASE_Y) bands.push({ y0: WALL_BASE_Y, y1: refTop, key: 'kt.dim.wall' });
    if (refTop < roomH) bands.push({ y0: refTop, y1: roomH, key: 'kt.dim.toCeil' });
  } else {
    if (hasBase) {
      bands.push({ y0: 0, y1: PLINTH_H, key: 'kt.dim.plinth' });
      if (maxBaseBodyTop > PLINTH_H) bands.push({ y0: PLINTH_H, y1: maxBaseBodyTop, key: 'kt.dim.body' });
    }
    const baseTop = hasBase ? Math.min(maxBaseBodyTop, cTop) : (hasCounter ? cBottom : 0);
    if (hasCounter) bands.push({ y0: baseTop, y1: cTop, key: 'kt.dim.top', value: cThick });
    const topLevel = hasCounter ? cTop : (hasBase ? maxBaseBodyTop : 0);
    if (hasWall) {
      if (topLevel < WALL_BASE_Y) bands.push({ y0: topLevel, y1: WALL_BASE_Y, key: 'kt.dim.gap' });
      const wTop = Math.min(roomH, WALL_BASE_Y + lay.maxWallEffH);
      if (wTop > WALL_BASE_Y + 0.5) bands.push({ y0: WALL_BASE_Y, y1: wTop, key: 'kt.dim.wall' });
      if (wTop < roomH - 0.5) bands.push({ y0: wTop, y1: roomH, key: 'kt.dim.toCeil' });
    } else {
      if (topLevel < roomH - 0.5) bands.push({ y0: topLevel, y1: roomH, key: 'kt.dim.toCeil' });
    }
    if (!bands.length && lay.baseItems.length) {
      bands.push({ y0: 0, y1: Math.min(roomH, Math.max.apply(null, lay.baseItems.map((b) => b.bodyTop))), key: 'kt.dim.body' });
    }
  }
  const xLine = X(0) - 215;
  if (bands.length) {
    push(line(xLine, Y(0), xLine, Y(roomH), '#2563eb', 1.7));
    const bounds = new Set();
    bands.forEach((b) => { bounds.add(Math.round(b.y0)); bounds.add(Math.round(b.y1)); });
    bounds.forEach((yy) => {
      const ySvg = Y(yy);
      push(line(xLine - 13, ySvg + 14, xLine + 13, ySvg - 14, '#1d4ed8', 2));
    });
    const labels = bands.map((b) => ({
      text: T(b.key) + ' ' + fmt(b.value != null ? b.value : (b.y1 - b.y0)),
      targetY: (Y(b.y0) + Y(b.y1)) / 2
    }));
    labels.sort((a, b) => a.targetY - b.targetY);
    const minGap = 72;
    let prev = -1e9;
    labels.forEach((l) => { l.y = Math.max(l.targetY, prev + minGap); prev = l.y; });
    const maxAllowed = Y(0) + 36;
    for (let i = labels.length - 1; i >= 0; i--) {
      const lim = (i === labels.length - 1) ? maxAllowed : (labels[i + 1].y - minGap);
      if (labels[i].y > lim) labels[i].y = lim;
    }
    labels.forEach((l) => {
      push(line(xLine - 8, l.targetY, 430, l.y, '#93c5fd', 1.2));
      push('<circle cx="' + r2(xLine) + '" cy="' + r2(l.targetY) + '" r="5" fill="#2563eb"/>');
      push(txt(18, l.y + 16, l.text, 46, { fill: '#1f2937', weight: 600 }));
    });
  }

  // ── S232: ostrzeżenia o kolizji z otworem („szafka nad oknem”) ──
  const warnSeen = new Set();
  (lay.openingConflicts || []).forEach((c) => {
    if (warnSeen.has(c.itemId)) return;
    warnSeen.add(c.itemId);
    const bb = lay.baseItems.find((x) => x.item.id === c.itemId);
    const ww = bb ? null : lay.wallItems.find((x) => x.item.id === c.itemId);
    if (!bb && !ww) return;
    const x1 = bb ? bb.x1 : ww.x1;
    const yT = bb ? bb.bodyTop : WALL_BASE_Y + ww.effH;
    const cx = X(x1) - 46, cy = Y(yT) + 46;
    push('<g class="kt-wide-warn" data-warn-item="' + esc(c.itemId) + '"><circle cx="' + r2(cx) + '" cy="' + r2(cy) + '" r="42" fill="#dc2626"/><text x="' + r2(cx) + '" y="' + r2(cy + 18) + '" font-size="60" font-weight="800" font-family="Arial" fill="#fff" text-anchor="middle">!</text></g>');
  });

  // ── S232: uchwyt zmiany szerokości zaznaczonej szafki (przeciągnij / wpisz mm) ──
  const selBase = selId ? lay.baseItems.find((b) => b.item.id === selId && !b.counterOnly) : null;
  const selWall = (!selBase && selId) ? lay.wallItems.find((w) => w.item.id === selId) : null;
  if (selBase || selWall) {
    const hx1 = selBase ? selBase.x1 : selWall.x1;
    const hyB = selBase ? selBase.bodyBottom : WALL_BASE_Y;
    const hyT = selBase ? selBase.bodyTop : WALL_BASE_Y + selWall.effH;
    const hy = (hyB + hyT) / 2;
    push('<g class="kt-resize" data-kt-resize="' + esc(selId) + '" data-x1="' + fmt(hx1) + '">' +
      '<rect x="' + r2(X(hx1) - 90) + '" y="' + r2(Y(hyT)) + '" width="180" height="' + r2(Math.max(1, Y(hyB) - Y(hyT))) + '" fill="transparent"/>' +
      '<rect x="' + r2(X(hx1) - 24) + '" y="' + r2(Y(hy) - 140) + '" width="48" height="280" rx="24" fill="#e0a33b" stroke="#7c4a03" stroke-width="4"/>' +
      '<path d="M' + r2(X(hx1) - 8) + ' ' + r2(Y(hy) - 60) + ' l-24 60 M' + r2(X(hx1) + 8) + ' ' + r2(Y(hy) - 60) + ' l24 60 M' + r2(X(hx1) - 8) + ' ' + r2(Y(hy) + 60) + ' l-24 -60 M' + r2(X(hx1) + 8) + ' ' + r2(Y(hy) + 60) + ' l24 -60" stroke="#7c4a03" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '</g>');
  }

  // ── Nagłówek rysunku ──
  push(txt(X(0), 96, T('kt.elevTitle'), 82, { weight: 700, fill: '#111827' }));
  const wallName = T('room.wall.' + run.wall);
  push(txt(X(wallEnd), 96, wallName + ' • ' + fmt(lay.totalRun) + ' mm' + (lay.overLimit ? ' • !' : ''), 56, { anchor: 'end', fill: lay.overLimit ? '#b91c1c' : '#374151', weight: 600 }));
  push(txt(X(0), 164, T('kt.subtitle'), 42, { fill: '#6b7280' }));
  // S448: legenda materiałów (korpusy/fronty vs blat) — zmiana materiału jest widoczna w elewacji 2D.
  push('<g class="kt-mat-legend" data-body-material="' + esc(bodyMatId || '') + '" data-top-material="' + esc(topMatId || '') + '" data-run-finish="' + esc(normalizeFinish(run.finish)) + '">' +
    '<rect x="30" y="224" width="34" height="34" rx="4" fill="' + bodyFill + '" stroke="#6b7280" stroke-width="2"/>' +
    txt(76, 252, T('kt.matBody') + ': ' + bodyMatName, 40, { fill: '#374151', weight: 600 }) +
    '<rect x="700" y="224" width="34" height="34" rx="4" fill="' + topFill + '" stroke="#6b7280" stroke-width="2"/>' +
    txt(746, 252, T('kt.matTop') + ': ' + topMatName, 40, { fill: '#374151', weight: 600 }) +
    '</g>');

  if (!lay.baseItems.length && !lay.wallItems.length) {
    push(txt(X(spanDraw / 2), Y(roomH * 0.55), T('kt.empty'), 74, { anchor: 'middle', fill: '#6b7280' }));
    push(txt(X(spanDraw / 2), Y(roomH * 0.55) + 84, T('kt.emptyHint'), 48, { anchor: 'middle', fill: '#9ca3af' }));
  }

  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r2(vbW) + ' ' + r2(vbH) + '" width="1800" height="' + Math.round(1800 * vbH / vbW) + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(T('kt.elevTitle')) + '">' +
    '<style>.kt-item{cursor:grab;touch-action:none}.kt-item:active{cursor:grabbing}.kt-item:hover{filter:brightness(.97)}.kt-dragging{opacity:.4}.kt-drop-before>rect:first-of-type,.kt-drop-before>polygon:first-of-type,.kt-drop-after>rect:first-of-type,.kt-drop-after>polygon:first-of-type{stroke:#2563eb !important;stroke-width:6px !important;stroke-dasharray:16 8}.kt-item.kt-hover>rect:first-of-type,.kt-item.kt-hover>polygon:first-of-type{stroke:#2563eb !important;stroke-width:4px !important}.kt-item.kt-active>rect:first-of-type,.kt-item.kt-active>polygon:first-of-type{stroke:#e0a33b !important;stroke-width:5px !important}.kt-item.kt-drop-blocked{opacity:.5}</style>' + P.join('') + '</svg>';
}

// ───────────────────────── Eksport SVG / PNG ─────────────────────────

export function exportSVGString() { return buildElevationSVG(computeLayout(ensureKitchenRun())); }

const exporter = createSvgExporter({ getSvg: () => exportSVGString(), name: () => store.state && store.state.name, suffix: '_kuchnia_elewacja', pngWidth: 2200, fallbackVbH: 1200 });
export const elevationPNGDataURL = exporter.elevationPNGDataURL;
export const downloadElevationSVG = exporter.downloadElevationSVG;
export const downloadElevationPNG = exporter.downloadElevationPNG;

