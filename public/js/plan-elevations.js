// Elewacje ścian "na płasko" (arkusz 2×2): dla każdej z 4 ścian pomieszczenia — widok prosto na ścianę,
// otwory, meble/grupy przy ścianie (rzut na ścianę), skos, wymiary i poziomy. Styl spójny z rzutem 2D.
import * as store from './store.js';
import * as i18n from './i18n.js';
import { collectFurniture, normalizeOpenings, slopeInfo, ceilHeightAt, PLAN } from './plan-render.js';

const T = (k) => i18n.t(k);
const FONT = "'Segoe UI', Arial, sans-serif";
const WALL_KEYS = ['back', 'front', 'left', 'right'];
const WALL_LABEL_KEYS = { back: 'elv.wall.back', front: 'elv.wall.front', left: 'elv.wall.left', right: 'elv.wall.right' };
const ITEM_WALL_DIST = 420;
let bound = false;

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
function fmt(n) { return String(Math.round(Number(n) || 0)); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function computeElevationModel() {
  const room = store.room || {};
  const w = Math.max(600, Number(room.width) || 3000);
  const d = Math.max(600, Number(room.depth) || 4000);
  const h = Math.max(1200, Number(room.height) || 2500);
  const slope = slopeInfo(w, h);
  const openingsAll = normalizeOpenings(w, d, h);
  const furniture = collectFurniture();
  const wallLen = (key) => (key === 'front' || key === 'back') ? w : d;
  const toA = (key, x, z) => key === 'back' ? x + w / 2 : (key === 'front' ? w / 2 - x : (key === 'left' ? d / 2 - z : z + d / 2));
  const topAt = (key, a) => {
    if (!(slope.drop > 0)) return h;
    if (key === 'left') return h;
    if (key === 'right') return h - slope.drop;
    const x = key === 'back' ? (a - w / 2) : (w / 2 - a);
    return ceilHeightAt({ w, h, slope }, x);
  };
  const walls = WALL_KEYS.map((key) => {
    const L = wallLen(key);
    const openings = openingsAll.filter((o) => o.wall === key).map((o) => {
      const ac = toA(key, o.cx, o.cz);
      const a0 = clamp(ac - o.len / 2, 0, L), a1 = clamp(ac + o.len / 2, 0, L);
      const topLim = topAt(key, (a0 + a1) / 2);
      const y1 = clamp(o.top, 0, Math.max(0, topLim));
      const y0 = clamp(o.sill, 0, y1);
      return { id: o.id, type: o.type, a0, a1, w: a1 - a0, y0, y1, h: y1 - y0, sill: o.sill, top: o.top, pos: o.pos };
    }).filter((o) => o.a1 - o.a0 > 20 && o.y1 - o.y0 > 20);
    const items = [];
    for (const f of furniture) {
      const b = f.box;
      const dist = key === 'back' ? b.minZ + d / 2 : (key === 'front' ? d / 2 - b.maxZ : (key === 'left' ? b.minX + w / 2 : w / 2 - b.maxX));
      if (dist > ITEM_WALL_DIST || dist < -250) continue;
      let a0, a1;
      if (key === 'back') { a0 = b.minX + w / 2; a1 = b.maxX + w / 2; }
      else if (key === 'front') { a0 = w / 2 - b.maxX; a1 = w / 2 - b.minX; }
      else if (key === 'left') { a0 = d / 2 - b.maxZ; a1 = d / 2 - b.minZ; }
      else { a0 = b.minZ + d / 2; a1 = b.maxZ + d / 2; }
      a0 = clamp(a0, 0, L); a1 = clamp(a1, 0, L);
      if (a1 - a0 < 40) continue;
      const y0 = Math.max(0, b.minY), y1 = Math.min(b.maxY, topAt(key, (a0 + a1) / 2));
      if (y1 - y0 < 40) continue;
      items.push({ id: f.id, name: f.name || '', a0, a1, y0, y1, w: a1 - a0, h: y1 - y0, dist });
    }
    items.sort((p, q) => p.a0 - q.a0 || q.y1 - p.y1);
    items.forEach((it, i) => { it.num = i + 1; });
    const lvlCount = new Map();
    const bump = (y) => { const k = Math.round(y / 10) * 10; if (k <= 10 || k >= h - 10) return; lvlCount.set(k, (lvlCount.get(k) || 0) + 1); };
    items.forEach((it) => { bump(it.y0); bump(it.y1); });
    const levels = [...lvlCount.entries()].filter(([, c]) => c >= 2).sort((p, q) => q[1] - p[1]).slice(0, 5).map(([y]) => y).sort((p, q) => p - q);
    const sampleA = [0, L / 2, L];
    if (slope.drop > 0 && (key === 'back' || key === 'front')) {
      const br = key === 'back' ? w - slope.run : slope.run;
      if (br > 0 && br < L) sampleA.push(br);
    }
    const maxY = Math.max(...sampleA.map((a) => topAt(key, a)));
    return { key, length: L, maxY, topAt: (a) => topAt(key, a), openings, items, levels };
  });
  return {
    w, d, h, slope, walls,
    name: (store.state && store.state.name) || '',
    area: (w * d) / 1e6
  };
}

function wallSlopeSpan(key, model) {
  const { w, h, slope } = model;
  if (!(slope.drop > 0)) return null;
  if (key === 'left') return null;
  if (key === 'right') return { a0: 0, a1: model.d };
  const L = w;
  if (slope.run >= w) return { a0: 0, a1: L };
  if (key === 'back') return { a0: Math.max(0, w - slope.run), a1: L };
  return { a0: 0, a1: Math.min(L, slope.run) };
}

export function buildElevationsSVG(modelArg) {
  const model = modelArg || computeElevationModel();
  const { w, d, h, slope, walls } = model;
  const maxL = Math.max(w, d);
  const LEFT = 430, RIGHT = 260, TOP = 580, BOTTOM = 440, GAP = 260;
  const ML = 280, MT = 560, MR = 280, MB = 220;
  const CW = maxL + LEFT + RIGHT;
  const CH = TOP + h + BOTTOM;
  const sheetW = ML + 2 * CW + GAP + MR;
  const sheetH = MT + 2 * CH + GAP + MB;

  const out = [];
  const line = (x1, y1, x2, y2, stroke, sw, dash, opacity, cls) =>
    out.push('<line x1="' + r2(x1) + '" y1="' + r2(y1) + '" x2="' + r2(x2) + '" y2="' + r2(y2) + '" stroke="' + (stroke || PLAN.wallLine) + '" stroke-width="' + (sw || 6) + '" stroke-linecap="round"' +
      (dash ? ' stroke-dasharray="' + dash + '"' : '') + (opacity != null ? ' opacity="' + opacity + '"' : '') + (cls ? ' class="' + cls + '"' : '') + '/>');
  const rect = (x, y, ww, hh, o) => {
    o = o || {};
    out.push('<rect x="' + r2(x) + '" y="' + r2(y) + '" width="' + r2(ww) + '" height="' + r2(hh) + '"' + (o.rx ? ' rx="' + o.rx + '"' : '') + ' fill="' + (o.fill || 'none') + '" stroke="' + (o.stroke || 'none') + '"' + (o.stroke && o.stroke !== 'none' ? ' stroke-width="' + (o.sw || 6) + '"' : '') + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + '/>');
  };
  const poly = (pts, o) => {
    o = o || {};
    out.push((o.closed ? '<polygon' : '<polyline') + ' points="' + pts.map((p) => r2(p[0]) + ',' + r2(p[1])).join(' ') + '" fill="' + (o.fill || 'none') + '" stroke="' + (o.stroke || 'none') + '"' + (o.stroke && o.stroke !== 'none' ? ' stroke-width="' + (o.sw || 6) + '" stroke-linejoin="round"' : '') + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + '/>');
  };
  const circle = (cx, cy, r, o) => { o = o || {}; out.push('<circle cx="' + r2(cx) + '" cy="' + r2(cy) + '" r="' + r2(r) + '" fill="' + (o.fill || 'none') + '" stroke="' + (o.stroke || 'none') + '"' + (o.stroke && o.stroke !== 'none' ? ' stroke-width="' + (o.sw || 5) + '"' : '') + '/>'); };
  const txt = (x, y, s, size, o) => {
    o = o || {};
    out.push('<text x="' + r2(x) + '" y="' + r2(y) + '" font-size="' + (size || 56) + '" font-family="' + FONT + '" fill="' + (o.fill || '#111827') + '" font-weight="' + (o.weight || 400) + '" text-anchor="' + (o.anchor || 'middle') + '" dominant-baseline="central"' +
      (o.rot ? ' transform="rotate(' + o.rot + ' ' + r2(x) + ' ' + r2(y) + ')"' : '') + '>' + esc(s) + '</text>');
  };

  // Tło arkusza + nagłówek
  out.push('<rect x="0" y="0" width="' + r2(sheetW) + '" height="' + r2(sheetH) + '" fill="' + PLAN.paper + '"/>');
  txt(ML, 200, T('elv.title') + ' — ' + (model.name || 'Projekt'), 140, { anchor: 'start', weight: 700, fill: '#0f172a' });
  let sub = T('elv.room') + ': ' + fmt(w) + ' × ' + fmt(d) + ' × ' + fmt(h) + ' mm';
  if (slope.drop > 0) sub += '  ·  ' + T('elv.slope') + ' ' + fmt(slope.drop) + ' mm (' + fmt(slope.low) + '–' + fmt(h) + ')';
  sub += '  ·  ' + T('elv.units');
  txt(ML, 350, sub, 78, { anchor: 'start', weight: 500, fill: PLAN.muted });

  walls.forEach((wall, wi) => {
    const col = wi % 2, row = Math.floor(wi / 2);
    const cellX = ML + col * (CW + GAP);
    const cellY = MT + row * (CH + GAP);
    const ox = cellX + LEFT;
    const floorY = cellY + TOP + h;
    const L = wall.length;
    const X = (a) => ox + a;
    const Y = (y) => floorY - y;
    const maxY = wall.maxY;

    // komórka arkusza
    rect(cellX + 16, cellY + 12, CW - 32, CH - 24, { fill: '#ffffff', stroke: '#d5dae1', sw: 6, rx: 34 });

    out.push('<g class="elv-wall" data-wall="' + wall.key + '" data-len="' + fmt(L) + '" data-h="' + fmt(h) + '" data-slope="' + fmt(slope.drop) + '">');

    // nagłówek komórki
    txt(cellX + 54, cellY + 54, T(WALL_LABEL_KEYS[wall.key]) + '  ·  ' + fmt(L) + ' × ' + fmt(maxY) + ' mm', 90, { anchor: 'start', weight: 700, fill: '#111827' });

    // obrys ściany (z linią skosu u góry)
    const aPts = [0];
    if (slope.drop > 0 && (wall.key === 'back' || wall.key === 'front') && slope.run < w && slope.run > 0) {
      const br = wall.key === 'back' ? w - slope.run : slope.run;
      if (br > 10 && br < L - 10) aPts.push(br);
    }
    aPts.push(L);
    const topPts = aPts.map((a) => [a, wall.topAt(a)]);
    const wallPts = [[0, 0], [L, 0]].concat(topPts.slice().reverse()).map((p) => [X(p[0]), Y(p[1])]);
    poly(wallPts, { closed: true, fill: '#f5f6f8', stroke: '#1f2937', sw: 10 });
    line(X(0), Y(0), X(L), Y(0), '#111827', 16);

    // linia skosu (bursztynowa, kreskowana) + opis
    const sp = wallSlopeSpan(wall.key, model);
    if (sp && sp.a1 - sp.a0 > 10) {
      const p1 = [X(sp.a0), Y(wall.topAt(sp.a0))], p2 = [X(sp.a1), Y(wall.topAt(sp.a1))];
      poly([p1, p2], { stroke: PLAN.slope, sw: 13, dash: '70 45' });
      const midA = (sp.a0 + sp.a1) / 2;
      txt(X(midA), Y(wall.topAt(midA)) + 78, T('elv.slope') + ' ' + fmt(slope.drop) + ' mm', 62, { weight: 700, fill: PLAN.slope });
    }

    // poziomy (podłoga, blat, itd.) — linie kreskowane + wartości przy lewej krawędzi
    for (const lvl of wall.levels) {
      const yy = Y(lvl);
      line(X(0), yy, X(L), yy, '#cbd5e1', 5, '55 45');
      txt(X(0) - 46, yy, fmt(lvl), 46, { anchor: 'end', fill: PLAN.muted, weight: 500 });
    }

    // wymiar wysokości ściany (po lewej)
    const vx = X(0) - 300;
    line(vx, Y(0), vx, Y(maxY), PLAN.dim, 8);
    line(vx - 26, Y(0) + 26, vx + 26, Y(0) - 26, PLAN.dim, 8);
    line(vx - 26, Y(maxY) + 26, vx + 26, Y(maxY) - 26, PLAN.dim, 8);
    line(X(0) - 8, Y(maxY), vx - 35, Y(maxY), PLAN.ext, 4, '55 45');
    line(X(0) - 8, Y(0), vx - 35, Y(0), PLAN.ext, 4, '55 45');
    txt(vx - 70, (Y(0) + Y(maxY)) / 2, fmt(maxY), 72, { rot: -90, weight: 700, fill: PLAN.dimText });

    // otwory (okna/drzwi/bramy) z wymiarami pionowymi
    for (const o of wall.openings) {
      out.push('<g class="elv-opening" data-type="' + esc(o.type) + '" data-wall="' + wall.key + '" data-w="' + fmt(o.w) + '" data-h="' + fmt(o.h) + '" data-sill="' + fmt(o.sill) + '">');
      const ax = X(o.a0), ay = Y(o.y1), aw = o.w, ah = o.h;
      rect(ax, ay, aw, ah, { fill: '#ffffff', stroke: '#111827', sw: 9 });
      if (o.type === 'window') {
        rect(ax + 42, ay + 42, Math.max(1, aw - 84), Math.max(1, ah - 84), { fill: 'none', stroke: PLAN.winLine, sw: 7 });
        if (aw >= 850) line(ax + aw / 2, ay + 44, ax + aw / 2, ay + ah - 44, PLAN.winLine, 6);
        line(ax + 46, ay + ah / 2, ax + aw - 46, ay + ah / 2, '#9dc7e8', 4);
      } else if (o.type === 'garage') {
        for (let yy = o.y0 + 250; yy < o.y1 - 40; yy += 250) line(ax + 30, Y(yy), ax + aw - 30, Y(yy), PLAN.garageLine, 5);
      } else {
        rect(ax + 38, ay + 38, Math.max(1, aw - 76), Math.max(1, ah - 38), { fill: 'none', stroke: PLAN.doorLine, sw: 7 });
        circle(ax + aw - 96, Y(Math.min(o.y1 - 80, Math.max(o.y0 + 900, o.h * 0.5))), 20, { fill: PLAN.doorLine });
      }
      // etykieta otworu
      const nm = T('room.' + (o.type === 'window' ? 'window' : (o.type === 'garage' ? 'garage' : 'door')));
      const oyLabel = (Y(o.y1) - 70 > Y(wall.topAt((o.a0 + o.a1) / 2)) + 30) ? Y(o.y1) - 70 : Y(o.y1) + 84;
      txt(X((o.a0 + o.a1) / 2), oyLabel, nm + ' ' + fmt(o.w) + ' × ' + fmt(o.h), 50, { weight: 600, fill: '#334155' });
      // wymiary pionowe: od podłogi do dołu otworu i wysokość otworu
      const dxLeft = X(o.a0) - 48 > X(0) + 40;
      const dx = dxLeft ? X(o.a0) - 48 : X(o.a0) + o.w + 48;
      const tickV = (yy) => line(dx - 22, Y(yy) + 22, dx + 22, Y(yy) - 22, PLAN.dim, 7);
      // linie pomocnicze od krawędzi otworu do linii wymiarowej (z odstępem i przedłużeniem)
      const exFrom = dxLeft ? X(o.a0) - 8 : X(o.a0) + o.w + 8;
      const exTo = dxLeft ? dx - 35 : dx + 35;
      line(exFrom, Y(0), exTo, Y(0), PLAN.ext, 4, '55 45');
      line(exFrom, Y(o.y1), exTo, Y(o.y1), PLAN.ext, 4, '55 45');
      if (o.y0 > 10) line(exFrom, Y(o.y0), exTo, Y(o.y0), PLAN.ext, 4, '55 45');
      line(dx, Y(0), dx, Y(o.y1), PLAN.dim, 5);
      tickV(0); tickV(o.y1);
      if (o.y0 > 10) {
        line(dx, Y(o.y0), dx, Y(o.y1), PLAN.dim, 5);
        tickV(o.y0);
        txt(dx - 38, (Y(o.y0) + Y(o.y1)) / 2, fmt(o.h), 46, { rot: -90, weight: 600, fill: PLAN.dimText });
        txt(dx - 38, (Y(0) + Y(o.y0)) / 2, fmt(o.y0), 46, { rot: -90, weight: 600, fill: PLAN.dimText });
      } else {
        txt(dx - 38, (Y(0) + Y(o.y1)) / 2, fmt(o.y1), 46, { rot: -90, weight: 600, fill: PLAN.dimText });
      }
      out.push('</g>');
    }

    // meble / grupy przy ścianie (rzut na ścianę)
    const itemsDraw = wall.items.slice().sort((a, b) => (b.w * b.h) - (a.w * a.h));
    for (const it of itemsDraw) {
      const y1 = Math.min(it.y1, wall.topAt((it.a0 + it.a1) / 2));
      if (y1 - it.y0 < 30) continue;
      out.push('<g class="elv-item" data-num="' + it.num + '" data-name="' + esc(it.name) + '" data-w="' + fmt(it.w) + '" data-h="' + fmt(y1 - it.y0) + '">');
      const ix = X(it.a0), iy = Y(y1), iw = it.w, ih = y1 - it.y0;
      rect(ix, iy, iw, ih, { fill: '#e8eff8', stroke: '#475569', sw: 8, rx: 6 });
      circle(ix + 50, iy + 50, 38, { fill: '#1d4ed8' });
      txt(ix + 50, iy + 50, String(it.num), 50, { weight: 700, fill: '#ffffff' });
      const nm = it.name.length > 22 ? it.name.slice(0, 21) + '…' : it.name;
      if (nm && iw >= 300 && ih >= 200) {
        const fs = Math.round(clamp(Math.min(iw * 0.86 / (Math.max(1, nm.length) * 0.56), ih * 0.30), 40, 70));
        const cx = ix + iw / 2, midY = iy + ih / 2;
        const two = ih >= 380 && iw >= 360;
        txt(cx, two ? midY - 30 : midY, nm, fs, { weight: 600, fill: '#22324a' });
        if (two) txt(cx, midY + fs * 0.75 + 26, fmt(iw) + ' × ' + fmt(ih), 48, { weight: 500, fill: PLAN.muted });
      }
      out.push('</g>');
    }

    // łańcuch wymiarów u góry: odcinki ściany + otwory (rozstaw i szerokości)
    const chainY = cellY + 370;
    const ivs = wall.openings.map((o) => [o.a0, o.a1]);
    let segs = [];
    {
      const sorted = ivs.map(([a, b]) => [clamp(Math.min(a, b), 0, L), clamp(Math.max(a, b), 0, L)]).filter(([a, b]) => b - a > 1).sort((p, q) => p[0] - q[0]);
      let cur = 0;
      for (const [a, b] of sorted) { if (a > cur + 1) segs.push({ a: cur, b: a }); const s = Math.max(a, cur); if (b > s + 1) segs.push({ a: s, b }); cur = Math.max(cur, b); }
      if (L > cur + 1) segs.push({ a: cur, b: L });
      if (!segs.length) segs.push({ a: 0, b: L });
    }
    const hasOpen = wall.openings.length > 0;
    const boundSet = new Set([0, L]);
    if (hasOpen) {
      line(X(0), chainY, X(L), chainY, PLAN.dim, 6);
      segs.forEach((s) => { boundSet.add(Math.round(s.a * 10) / 10); boundSet.add(Math.round(s.b * 10) / 10); });
      for (const s of segs) {
        const len = s.b - s.a; if (len < 15) continue;
        line(X(s.a) - 22, chainY + 22, X(s.a) + 22, chainY - 22, PLAN.dim, 7);
        line(X(s.b) - 22, chainY + 22, X(s.b) + 22, chainY - 22, PLAN.dim, 7);
        const lbl = fmt(len);
        const narrow = len < (58 * 0.56 * lbl.length * 1.25);
        txt(X((s.a + s.b) / 2), chainY - 56, lbl, narrow ? 48 : 62, { fill: PLAN.dimText, weight: 600 });
      }
      for (const b of boundSet) {
        let topEdge = wall.topAt(b);
        for (const o of wall.openings) {
          if (Math.abs(o.a0 - b) < 1 || Math.abs(o.a1 - b) < 1) topEdge = Math.max(topEdge, o.y1);
        }
        line(X(b), Y(topEdge) - 8, X(b), chainY - 30, PLAN.ext, 4, '55 45');
      }
    }
    // wymiar całkowity długości ściany (nad łańcuchem)
    const totY = cellY + 175;
    line(X(0), totY, X(L), totY, PLAN.dim, 8);
    line(X(0) - 26, totY + 26, X(0) + 26, totY - 26, PLAN.dim, 8);
    line(X(L) - 26, totY + 26, X(L) + 26, totY - 26, PLAN.dim, 8);
    line(X(0), Y(wall.topAt(0)) - 12, X(0), totY + 36, PLAN.ext, 4, '55 45');
    line(X(L), Y(wall.topAt(L)) - 12, X(L), totY + 36, PLAN.ext, 4, '55 45');
    txt(X(L / 2), totY + 62, fmt(L), 76, { weight: 700, fill: PLAN.dimText });

    // łańcuch szerokości mebli pod ścianą
    if (wall.items.length) {
      const cy = floorY + 140;
      const bs = new Set([0, L]);
      wall.items.forEach((it) => { if (it.a0 > 1 && it.a0 < L - 1) bs.add(Math.round(it.a0)); if (it.a1 > 1 && it.a1 < L - 1) bs.add(Math.round(it.a1)); });
      const arr = [...bs].sort((a, b) => a - b);
      line(X(0), cy, X(L), cy, PLAN.dim, 6);
      for (const b of arr) {
        line(X(b) - 22, cy + 22, X(b) + 22, cy - 22, PLAN.dim, 7);
        // linia pomocnicza od dolnej krawędzi mebla (lub podłogi) do linii wymiarowej i za nią
        let yBottom = null;
        wall.items.forEach((it) => {
          if (Math.abs(it.a0 - b) < 1 || Math.abs(it.a1 - b) < 1) {
            const yb = Y(it.y0);
            yBottom = yBottom == null ? yb : Math.max(yBottom, yb);
          }
        });
        if (yBottom == null) yBottom = floorY;
        line(X(b), yBottom + 8, X(b), cy + 34, PLAN.ext, 4, '55 45');
      }
      for (let i = 0; i < arr.length - 1; i++) {
        const a = arr[i], b = arr[i + 1], len = b - a;
        if (len < 30) continue;
        const lbl = fmt(len);
        const narrow = len < (52 * 0.56 * lbl.length * 1.25);
        txt(X((a + b) / 2), cy + 58, lbl, narrow ? 42 : 56, { fill: PLAN.dimText, weight: 600 });
      }
    }

    out.push('</g>');
  });

  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r2(sheetW) + ' ' + r2(sheetH) + '" width="1900" height="' + Math.round(1900 * sheetH / sheetW) + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(T('elv.title')) + '">' + out.join('') + '</svg>';
}

export function exportSVGString() { return buildElevationsSVG(computeElevationModel()); }

function svgDataURL(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }

export async function elevationsPNGDataURL(targetW) {
  const svg = exportSVGString();
  const m = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  const vbW = m ? parseFloat(m[1]) : 1900;
  const vbH = m ? parseFloat(m[2]) : 1600;
  const Wd = targetW || 2400;
  const Hd = Math.max(200, Math.round(Wd * vbH / vbW));
  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('svg load'));
    img.src = svgDataURL(svg);
  });
  const cv = document.createElement('canvas');
  cv.width = Wd; cv.height = Hd;
  const cx = cv.getContext('2d');
  cx.fillStyle = PLAN.paper; cx.fillRect(0, 0, Wd, Hd);
  cx.drawImage(img, 0, 0, Wd, Hd);
  return cv.toDataURL('image/png');
}

function safeBaseName() {
  const raw = ((store.state && store.state.name) || 'projekt').replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_');
  return (raw || 'projekt') + '_elewacje';
}

export function downloadElevationsSVG() {
  const svg = exportSVGString();
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = safeBaseName() + '.svg';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function downloadElevationsPNG() {
  const url = await elevationsPNGDataURL(2400);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeBaseName() + '.png';
  document.body.appendChild(a); a.click(); a.remove();
}

export function printElevations() {
  try { window.print(); } catch (e) {}
}

export function renderElevations() {
  const host = document.getElementById('elev-canvas');
  if (!host) return;
  host.innerHTML = buildElevationsSVG();
}

export function openElevations() {
  const ov = document.getElementById('overlay-elevations');
  if (!ov) return;
  renderElevations();
  ov.classList.remove('hidden');
}

export function closeElevations() {
  const ov = document.getElementById('overlay-elevations');
  if (ov) ov.classList.add('hidden');
}

export function initElevations() {
  if (bound) return;
  bound = true;
  const $ = (id) => document.getElementById(id);
  ['btn-elevations', 'btn-plan-elev'].forEach((id) => {
    const b = $(id);
    if (b) b.addEventListener('click', (e) => { if (e && e.preventDefault) e.preventDefault(); openElevations(); });
  });
  const ov = $('overlay-elevations');
  if (!ov) return;
  const bc = $('elev-close'); if (bc) bc.addEventListener('click', closeElevations);
  const bs = $('elev-svg'); if (bs) bs.addEventListener('click', downloadElevationsSVG);
  const bp = $('elev-png'); if (bp) bp.addEventListener('click', () => { downloadElevationsPNG().catch(() => {}); });
  const bprint = $('elev-print'); if (bprint) bprint.addEventListener('click', printElevations);
  ov.addEventListener('click', (e) => { if (e.target === ov) closeElevations(); });
}
