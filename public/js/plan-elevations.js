// Elewacje ścian "na płasko" (arkusz 2×2): dla każdej z 4 ścian pomieszczenia — widok prosto na ścianę,
// otwory, meble/grupy przy ścianie (rzut na ścianę), skos, wymiary i poziomy. Styl spójny z rzutem 2D.
import * as store from './store.js';
import * as i18n from './i18n.js';
import { normalizeOpenings, slopeInfo, ceilHeightAt, elementCorners, openingLen, openingHeights, PLAN } from './plan-render.js';
import { getSelectedWall } from './plan.js'; // S608: wybor sciany z rzutu 2D
import { esc, r2, clamp } from './util.js';
import { fmt0 as fmt } from './format.js';
import { createSvgExporter } from './svg-export.js';

const T = (k) => i18n.t(k);
const FONT = "'Segoe UI', Arial, sans-serif";
const WALL_KEYS = ['back', 'front', 'left', 'right'];
const WALL_LABEL_KEYS = { back: 'elv.wall.back', front: 'elv.wall.front', left: 'elv.wall.left', right: 'elv.wall.right' };
const ITEM_WALL_DIST = 420;
let bound = false;
let selectedWallKey = null; // S608: wybrana sciana (null = wszystkie)

// S608: lokalny uklad sciany bazowej (a wzdluz sciany od naroznika, dist do srodka pokoju) — jak dotychczas.
function wallBasis(key, w, d) {
  if (key === 'back') return { x1: -w / 2, z1: -d / 2, dx: 1, dz: 0, nx: 0, nz: 1 };
  if (key === 'front') return { x1: w / 2, z1: d / 2, dx: -1, dz: 0, nx: 0, nz: -1 };
  if (key === 'left') return { x1: -w / 2, z1: d / 2, dx: 0, dz: -1, nx: 1, nz: 0 };
  return { x1: w / 2, z1: -d / 2, dx: 0, dz: 1, nx: -1, nz: 0 };
}

// Rzut prostopadly naroznikow bryly (elementCorners) na sciane w lokalnym ukladzie (x1,z1,dx,dz,nx,nz).
function projectPts(wall, pts) {
  let a0 = Infinity, a1 = -Infinity, y0 = Infinity, y1 = -Infinity, minAbs = Infinity, maxS = -Infinity;
  for (const p of pts) {
    const av = (p.x - wall.x1) * wall.dx + (p.z - wall.z1) * wall.dz;
    const sv = (p.x - wall.x1) * wall.nx + (p.z - wall.z1) * wall.nz;
    if (av < a0) a0 = av; if (av > a1) a1 = av;
    if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
    if (Math.abs(sv) < minAbs) minAbs = Math.abs(sv);
    if (sv > maxS) maxS = sv;
  }
  return { a0, a1, y0, y1, minAbs, maxS };
}

// S608: meble/grupy przy scianie — dokladny rzut prostopadly obroconych brylow (rx/ry/rz), takze pod katem do sciany.
function collectWallItems(wall, elements, groups, L) {
  const items = [];
  const accMap = new Map();
  const gnames = new Map((groups || []).map((g) => [g.id, g.name || '']));
  const addPts = (id, name, pts) => {
    const pr = projectPts(wall, pts);
    if (pr.minAbs > ITEM_WALL_DIST || pr.maxS < -250) return; // bryla daleko od sciany / gleboko za nia
    const a0 = clamp(pr.a0, 0, L), a1 = clamp(pr.a1, 0, L);
    const y0 = Math.max(0, pr.y0), y1 = Math.min(wall.maxY, pr.y1, wall.topAt((a0 + a1) / 2));
    if (a1 - a0 < 40 || y1 - y0 < 40) return;
    const cur = accMap.get(id);
    if (!cur) accMap.set(id, { id, name, a0, a1, y0, y1, dist: pr.minAbs });
    else { if (a0 < cur.a0) cur.a0 = a0; if (a1 > cur.a1) cur.a1 = a1; if (y0 < cur.y0) cur.y0 = y0; if (y1 > cur.y1) cur.y1 = y1; if (pr.minAbs < cur.dist) cur.dist = pr.minAbs; if (!cur.name && name) cur.name = name; }
  };
  for (const el of elements) {
    if (!el || el.light) continue;
    if (el.type === 'door' && !el.groupId) continue;
    const pts = elementCorners(el);
    if (!pts) continue;
    if (el.groupId) addPts(el.groupId, gnames.get(el.groupId) || el.name || '', pts);
    else addPts(el.id, el.name || '', pts);
  }
  for (const it of accMap.values()) items.push({ id: it.id, name: it.name || '', a0: it.a0, a1: it.a1, y0: it.y0, y1: it.y1, w: it.a1 - it.a0, h: it.y1 - it.y0, dist: it.dist });
  return items;
}

// S608: czesci (fronty drzwi/szuflad, panele, okleina, uchwyty) przy scianie — do rysowania obrysow w elewacji.
function collectParts(wall, elements, L) {
  const out = [];
  for (const el of elements) {
    if (!el || el.light) continue;
    if (el.type === 'door' && !el.groupId) continue;
    const pts = elementCorners(el);
    if (!pts) continue;
    const pr = projectPts(wall, pts);
    if (pr.minAbs > ITEM_WALL_DIST || pr.maxS < -250) continue;
    const a0 = clamp(pr.a0, 0, L), a1 = clamp(pr.a1, 0, L);
    const y0 = Math.max(0, pr.y0), y1 = Math.min(wall.maxY, pr.y1, wall.topAt((a0 + a1) / 2));
    if (a1 - a0 < 60 || y1 - y0 < 60) continue;
    out.push({ type: el.type, a0, a1, y0, y1, dist: pr.minAbs, handle: el.handleModel || el.handle || null, hingeSide: el.hingeSide || null, edge: el.edgeBanding || null });
  }
  return out;
}

export function computeElevationModel() {
  const room = store.room || {};
  const w = Math.max(600, Number(room.width) || 3000);
  const d = Math.max(600, Number(room.depth) || 4000);
  const h = Math.max(1200, Number(room.height) || 2500);
  const slope = slopeInfo(w, h);
  const openingsAll = normalizeOpenings(w, d, h);
  const elements = (store.state && store.state.elements) || []; // S608: bryly/czesci do rzutu i obrysow
  const groups = (store.state && store.state.groups) || [];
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
    const basis = wallBasis(key, w, d);
    const items = collectWallItems({ x1: basis.x1, z1: basis.z1, dx: basis.dx, dz: basis.dz, nx: basis.nx, nz: basis.nz, maxY: h, topAt: (a) => topAt(key, a) }, elements, groups, L);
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
    const wobj = { key, kind: 'room', label: T(WALL_LABEL_KEYS[key]), x1: basis.x1, z1: basis.z1, dx: basis.dx, dz: basis.dz, nx: basis.nx, nz: basis.nz, length: L, maxY, topAt: (a) => topAt(key, a), openings, items, levels, parts: [] };
    wobj.parts = collectParts(wobj, elements, L);
    return wobj;
  });
  // S608: dowolne sciany (planWalls, takze ukosne / pomieszczenia wielokatne) — lokalny uklad sciany:
  // p0=(x1,z1), t=(dx,dz), n=(-dz,dx) skierowana do srodka pokoju; a = rzut na t, dist = odleglosc od sciany.
  (store.planWalls || []).forEach((pw, pi) => {
    if (!pw || pw.lintel) return;
    const x1 = Number(pw.x1) || 0, z1 = Number(pw.z1) || 0, x2 = Number(pw.x2) || 0, z2 = Number(pw.z2) || 0;
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 1) return;
    const dx = (x2 - x1) / len, dz = (z2 - z1) / len;
    let nx = -dz, nz = dx;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    if (nx * (0 - mx) + nz * (0 - mz) < 0) { nx = -nx; nz = -nz; }
    const hw = Number(pw.h) > 0 ? Math.max(600, Math.min(h, Number(pw.h))) : h;
    const key = 'pw-' + pi;
    const wtop = () => hw;
    const ops = [];
    for (const o of (store.openings || [])) {
      if (!o || o.type === 'roof' || o.wall !== key) continue;
      const ln = openingLen(o);
      const pos = clamp(Number(o.pos) || 0.5, 0.02, 0.98);
      const ac = pos * len;
      const dims = openingHeights(o, hw);
      const a0 = clamp(ac - ln / 2, 0, len), a1 = clamp(ac + ln / 2, 0, len);
      const y1 = clamp(dims.top, 0, hw), y0 = clamp(dims.sill, 0, y1);
      if (a1 - a0 > 20 && y1 - y0 > 20) ops.push({ id: o.id || ('o' + ops.length), type: o.type, a0, a1, w: a1 - a0, y0, y1, h: y1 - y0, sill: dims.sill, top: dims.top, pos });
    }
    const deg = Math.round(Math.atan2(z2 - z1, x2 - x1) * 180 / Math.PI);
    const label = T('elv.wall.custom') + ' ' + (pi + 1) + ((Math.abs(deg % 90) > 2 && Math.abs(deg % 90) < 88) ? ' (' + T('elv.wall.diag') + ' ' + deg + '°)' : '');
    const wobj = { key, kind: 'planWall', index: pi, label, x1, z1, x2, z2, dx, dz, nx, nz, angleDeg: deg, length: len, maxY: hw, topAt: wtop, openings: ops, items: [], levels: [], parts: [] };
    wobj.items = collectWallItems(wobj, elements, groups, len);
    wobj.items.sort((p, q) => p.a0 - q.a0 || q.y1 - p.y1);
    wobj.items.forEach((it, i) => { it.num = i + 1; });
    const lvlCount = new Map();
    const bump = (y) => { const k = Math.round(y / 10) * 10; if (k <= 10 || k >= hw - 10) return; lvlCount.set(k, (lvlCount.get(k) || 0) + 1); };
    wobj.items.forEach((it) => { bump(it.y0); bump(it.y1); });
    wobj.levels = [...lvlCount.entries()].filter(([, c]) => c >= 2).sort((p, q) => q[1] - p[1]).slice(0, 5).map(([y]) => y).sort((p, q) => p - q);
    wobj.parts = collectParts(wobj, elements, len);
    walls.push(wobj);
  });
  return {
    w, d, h, slope, walls,
    name: (store.state && store.state.name) || '',
    area: (w * d) / 1e6
  };
}

function wallSlopeSpan(key, model) {
  if (WALL_KEYS.indexOf(key) < 0) return null; // S608: dowolna sciana — bez skosu bazowego
  const { w, h, slope } = model;
  if (!(slope.drop > 0)) return null;
  if (key === 'left') return null;
  if (key === 'right') return { a0: 0, a1: model.d };
  const L = w;
  if (slope.run >= w) return { a0: 0, a1: L };
  if (key === 'back') return { a0: Math.max(0, w - slope.run), a1: L };
  return { a0: 0, a1: Math.min(L, slope.run) };
}

export function buildElevationsSVG(modelArg, opts) {
  const model = modelArg || computeElevationModel();
  const { w, d, h, slope, walls } = model;
  const opt = opts || {};
  const pickKey = opt.wallKey != null ? String(opt.wallKey) : ''; // S608: elewacja wybranej sciany
  let shown = pickKey ? walls.filter((x) => x && x.key === pickKey) : walls;
  if (!shown.length) shown = walls;
  const maxL = Math.max(w, d);
  const LEFT = 430, RIGHT = 260, TOP = 580, BOTTOM = 440, GAP = 260;
  const ML = 280, MT = 560, MR = 280, MB = 220;
  const CW = maxL + LEFT + RIGHT;
  const CH = TOP + h + BOTTOM;
  const cols = shown.length <= 1 ? 1 : 2; // S608: 4 sciany = 2x2 jak dotad; wybrana sciana = 1 arkusz
  const rows = Math.max(1, Math.ceil(shown.length / cols));
  const sheetW = ML + cols * CW + (cols - 1) * GAP + MR;
  const sheetH = MT + rows * CH + (rows - 1) * GAP + MB;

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

  shown.forEach((wall, wi) => {
    const col = wi % cols, row = Math.floor(wi / cols);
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
    txt(cellX + 54, cellY + 54, (wall.label || T(WALL_LABEL_KEYS[wall.key] || 'elv.wall.custom')) + '  ·  ' + fmt(L) + ' × ' + fmt(maxY) + ' mm', 90, { anchor: 'start', weight: 700, fill: '#111827' });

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
      // S608: obrysy frontow/uchwytow/oklein czesci mebla (rzut prostopadly na sciane)
      const itemParts = (wall.parts || []).filter((p) => {
        const pa = Math.max(p.a0, it.a0), pb = Math.min(p.a1, it.a1);
        const p0 = Math.max(p.y0, it.y0), p1 = Math.min(p.y1, y1);
        return (pb - pa) >= 40 && (p1 - p0) >= 40;
      }).sort((p, q) => q.dist - p.dist);
      for (const pt of itemParts) {
        const pa = Math.max(pt.a0, it.a0), pb = Math.min(pt.a1, it.a1);
        const p0 = Math.max(pt.y0, it.y0), p1 = Math.min(pt.y1, y1);
        const px = X(pa), pw = pb - pa, ph = p1 - p0, py = Y(p1);
        if (pw < 40 || ph < 40) continue;
        if (pt.type === 'panel' && Math.min(pw, ph) < 60) continue;
        out.push('<g class="elv-part" data-type="' + esc(pt.type) + '" data-w="' + fmt(pw) + '" data-h="' + fmt(ph) + '">');
        if (pt.type === 'drawer') {
          rect(px + 10, py + 10, Math.max(1, pw - 20), Math.max(1, ph - 20), { fill: 'none', stroke: '#64748b', sw: 4, rx: 4 });
          const hw = Math.min(pw * 0.5, 280), hx = px + (pw - hw) / 2, hy = py + Math.min(76, Math.max(26, ph * 0.22));
          line(hx, hy, hx + hw, hy, '#334155', 9, null, null, 'elv-handle');
        } else if (pt.type === 'door') {
          rect(px + 10, py + 10, Math.max(1, pw - 20), Math.max(1, ph - 20), { fill: 'none', stroke: '#64748b', sw: 4, rx: 4 });
          const onRight = pt.hingeSide !== 'right';
          const hx = onRight ? px + pw - Math.max(36, Math.min(70, pw * 0.14)) : px + Math.max(36, Math.min(70, pw * 0.14));
          const hy = py + ph * 0.55;
          circle(hx, hy, 15, { fill: '#334155' });
          line(hx, hy - 28, hx, hy + 28, '#334155', 8, null, null, 'elv-handle');
        } else {
          rect(px + 8, py + 8, Math.max(1, pw - 16), Math.max(1, ph - 16), { fill: 'none', stroke: '#93a1b5', sw: 3 });
          const eb = pt.edge || {};
          const has = (k) => eb[k] != null && eb[k] !== '' && eb[k] !== false;
          if (has('top')) line(px + 6, py + 6, px + pw - 6, py + 6, '#b08a5a', 6, null, 0.6);
          if (has('bottom')) line(px + 6, py + ph - 6, px + pw - 6, py + ph - 6, '#b08a5a', 6, null, 0.6);
          if (has('left')) line(px + 6, py + 6, px + 6, py + ph - 6, '#b08a5a', 6, null, 0.6);
          if (has('right')) line(px + pw - 6, py + 6, px + pw - 6, py + ph - 6, '#b08a5a', 6, null, 0.6);
        }
        out.push('</g>');
      }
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

    // S608: wymiar wysokosci zabudowy (najwyzszy mebel przy scianie)
    if (wall.items.length) {
      const topItem = Math.max(...wall.items.map((it) => Math.min(it.y1, wall.topAt((it.a0 + it.a1) / 2))));
      if (topItem > 50) {
        const bx = X(L) + 120;
        line(bx, Y(0), bx, Y(topItem), PLAN.dim, 6);
        line(bx - 20, Y(0) + 20, bx + 20, Y(0) - 20, PLAN.dim, 6);
        line(bx - 20, Y(topItem) + 20, bx + 20, Y(topItem) - 20, PLAN.dim, 6);
        line(X(L) + 8, Y(topItem), bx - 30, Y(topItem), PLAN.ext, 4, '55 45');
        txt(bx + 56, (Y(0) + Y(topItem)) / 2, fmt(topItem), 58, { rot: -90, weight: 700, fill: PLAN.dimText });
      }
    }
    out.push('</g>');
  });

  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r2(sheetW) + ' ' + r2(sheetH) + '" width="1900" height="' + Math.round(1900 * sheetH / sheetW) + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(T('elv.title')) + '">' + out.join('') + '</svg>';
}

export function exportSVGString(opts) {
  const o = opts || {};
  const key = o.wallKey !== undefined ? o.wallKey : selectedWallKey;
  return buildElevationsSVG(computeElevationModel(), { wallKey: key });
}

const exporter = createSvgExporter({
  getSvg: () => exportSVGString(),
  name: () => store.state && store.state.name,
  suffix: '_elewacje',
  pngWidth: 2400,
  fallbackVbW: 1900,
  fallbackVbH: 1600,
  background: PLAN.paper
});

export function elevationsPNGDataURL(targetW) { return exporter.elevationPNGDataURL(targetW); }
export function downloadElevationsSVG() { return exporter.downloadElevationSVG(); }
export function downloadElevationsPNG() { return exporter.downloadElevationPNG(); }

export function printElevations() {
  try { window.print(); } catch (e) {}
}

export function renderElevations() {
  const host = document.getElementById('elev-canvas');
  if (!host) return;
  const model = computeElevationModel();
  const sel = document.getElementById('elev-wall-select');
  if (sel) { // S608: lista scian (4 pokoju + dowolne sciany planWalls)
    const cur = selectedWallKey || '';
    sel.innerHTML = '<option value="">' + esc(T('elv.wall.all')) + '</option>' + model.walls.map((w) => '<option value="' + esc(w.key) + '">' + esc(w.label || T(WALL_LABEL_KEYS[w.key] || 'elv.wall.custom')) + '</option>').join('');
    sel.value = model.walls.some((w) => w.key === cur) ? cur : '';
    selectedWallKey = sel.value || null;
  }
  host.innerHTML = buildElevationsSVG(model, { wallKey: selectedWallKey });
  const note = document.getElementById('elev-empty');
  if (note) {
    const any = model.walls.some((w) => w.items && w.items.length);
    note.classList.toggle('hidden', any);
    note.textContent = any ? '' : T('elv.empty'); // S564: empty-state zamiast pustych 4 scian
  }
}

export function planWallKey(wall) { const i = (store.planWalls || []).indexOf(wall); return i >= 0 ? 'pw-' + i : null; }
export function wallKeyFromPlanSelection(sel) { if (!sel) return null; if (sel.kind === 'roomWall') return sel.side; if (sel.kind === 'planWall') return planWallKey(sel.wall); return null; }

export function openElevations(wallKey) {
  const ov = document.getElementById('overlay-elevations');
  if (!ov) return;
  if (wallKey !== undefined) selectedWallKey = wallKey || null; // S608: sciana z rzutu 2D / listy
  else { let pk = null; try { pk = wallKeyFromPlanSelection(getSelectedWall()); } catch (e) {} if (pk) selectedWallKey = pk; }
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
  const wsel = $('elev-wall-select'); // S608: wybor sciany z listy
  if (wsel) wsel.addEventListener('change', () => { selectedWallKey = wsel.value || null; renderElevations(); });
  const web = $('wall-elev-btn'); // S608: elewacja zaznaczonej sciany z rzutu 2D
  if (web) web.addEventListener('click', (e) => { if (e && e.preventDefault) e.preventDefault(); let pk = null; try { pk = wallKeyFromPlanSelection(getSelectedWall()); } catch (err) {} if (pk) selectedWallKey = pk; openElevations(pk || undefined); });
  ov.addEventListener('click', (e) => { if (e.target === ov) closeElevations(); });
}
