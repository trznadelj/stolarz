// Wspólny renderer rzutu 2D (styl techniczny "papier"): model + prymitywy w mm.
// Te same prymitywy rysuje canvas (plan.js) i eksport SVG (buildPlanSVG) — spójny styl i wymiary.
import * as store from './store.js';
import { windowDims, windowLayout } from './window-types.js';
import { tileSpecFor, lamelSlatsFor, bandWallSelection } from './element-catalog.js';
import { r2, esc, clamp } from './util.js';
import { fmt0 as fmt } from './format.js';
import { openingLen } from './nlp-geometry.js';
export { openingLen };

export const PLAN = {
  paper: '#fbfaf6', floor: '#ffffff', wall: '#465161', wallLine: '#111827',
  grid: '#8a96a8', dim: '#2563eb', dimText: '#1d4ed8', ext: '#94a3b8',
  furnFill: 'rgba(148,163,184,0.18)', furnLine: '#5b6b82', furnText: '#334155',
  winFill: '#eaf4fb', winLine: '#0f6cbd', doorLine: '#8a4b12', garageLine: '#475569',
  stairsFill: '#f8fafc', stairsLine: '#475569', label: '#0f172a', slope: '#b45309',
  title: '#374151', muted: '#64748b'
};
// S220: paleta do druku/PDF — papier biały, pokój biały, ściany jasnoszare z ciemnym obrysem.
export const PLAN_PRINT = Object.assign({}, PLAN, {
  paper: '#ffffff', floor: '#ffffff', wall: '#e5e7eb', wallLine: '#111827',
  grid: '#c2c8d0', furnFill: 'rgba(148,163,184,0.14)'
});
// S651: paleta podkładu renderowanego (rzut na wierzchu renderu 3D) — bez wypełnienia podłogi.
export const PLAN_OVERLAY = Object.assign({}, PLAN, { floor: 'none' });
export const WALL_T = 120;
export const PLAN_MARGIN = 1000;
export const DIM_OFF_CHAIN = 190;
export const DIM_OFF_TOTAL = 410;
export const PLAN_FONT = "'Segoe UI', Arial, sans-serif";

// Obrót punktu wg kolejności XYZ (jak THREE.Euler 'XYZ').
function rotXYZ(x, y, z, rx, ry, rz) {
  let c = Math.cos(rz), s = Math.sin(rz);
  let x1 = x * c - y * s, y1 = x * s + y * c; x = x1; y = y1;
  c = Math.cos(ry); s = Math.sin(ry);
  x1 = x * c + z * s; const z1 = -x * s + z * c; x = x1; z = z1;
  c = Math.cos(rx); s = Math.sin(rx);
  y1 = y * c - z * s; const z2 = y * s + z * c; y = y1; z = z2;
  return [x, y, z];
}

// AABB elementu (płyty/drzwi/szuflady/ramy) w świecie 3D — do rzutu i elewacji.
// S240: rzut i elewacje zawsze w stanie ZAMKNIĘTYM — ignorujemy el.open / el._open
// (stan animacji 3D: otwarte drzwi, wysunięta szuflada, cargo, okno dachowe).
export function elementBox(el) {
  if (!el || el.light) return null;
  const t = el.transform || {};
  const w = Number(el.width) || 0, h = Number(el.height) || 0;
  let x0, x1, y0, y1, z0, z1;
  if (el.type === 'panel' || el.type === 'door') {
    const th = Number(el.thickness) || 18;
    x0 = -w / 2; x1 = w / 2; y0 = -h / 2; y1 = h / 2; z0 = -th / 2; z1 = th / 2;
  } else if (el.type === 'drawer') {
    const dp = Number(el.depth) || 400, ft = Number(el.frontThickness) || 18;
    x0 = -w / 2; x1 = w / 2; y0 = -h / 2; y1 = h / 2;
    if (el.dimsV === 2) {
      // S240: transform = płaszczyzna frontu korpusu (z = 0); skrzynia za frontem (-z), front na +z.
      z0 = -dp; z1 = ft;
    } else {
      z0 = -dp / 2; z1 = dp / 2 + ft;
    }
  } else if (el.type === 'frame') {
    const dp = Number(el.depth) || 18;
    x0 = -w / 2; x1 = w / 2; y0 = -h / 2; y1 = h / 2; z0 = -dp / 2; z1 = dp / 2;
  } else return null;
  if (!(x1 > x0) || !(y1 > y0) || !(z1 > z0)) return null;
  const rx = Number(t.rx) || 0, ry = Number(t.ry) || 0, rz = Number(t.rz) || 0;
  const tx = Number(t.x) || 0, ty = Number(t.y) || 0, tz = Number(t.z) || 0;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
    const p = rotXYZ(x, y, z, rx, ry, rz);
    const wx = p[0] + tx, wy = p[1] + ty, wz = p[2] + tz;
    if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
    if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

// S608: 8 naroznikow bryly elementu w swiecie (obrocone rx/ry/rz) — dokladny rzut prostopadly na dowolna sciane.
export function elementCorners(el) {
  if (!el || el.light) return null;
  const t = el.transform || {};
  const w = Number(el.width) || 0, h = Number(el.height) || 0;
  let x0, x1, y0, y1, z0, z1;
  if (el.type === 'panel' || el.type === 'door') {
    const th = Number(el.thickness) || 18;
    x0 = -w / 2; x1 = w / 2; y0 = -h / 2; y1 = h / 2; z0 = -th / 2; z1 = th / 2;
  } else if (el.type === 'drawer') {
    const dp = Number(el.depth) || 400, ft = Number(el.frontThickness) || 18;
    x0 = -w / 2; x1 = w / 2; y0 = -h / 2; y1 = h / 2;
    if (el.dimsV === 2) { z0 = -dp; z1 = ft; } else { z0 = -dp / 2; z1 = dp / 2 + ft; }
  } else if (el.type === 'frame') {
    const dp = Number(el.depth) || 18;
    x0 = -w / 2; x1 = w / 2; y0 = -h / 2; y1 = h / 2; z0 = -dp / 2; z1 = dp / 2;
  } else return null;
  if (!(x1 > x0) || !(y1 > y0) || !(z1 > z0)) return null;
  const rx = Number(t.rx) || 0, ry = Number(t.ry) || 0, rz = Number(t.rz) || 0;
  const tx = Number(t.x) || 0, ty = Number(t.y) || 0, tz = Number(t.z) || 0;
  const pts = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
    const p = rotXYZ(x, y, z, rx, ry, rz);
    pts.push({ x: p[0] + tx, y: p[1] + ty, z: p[2] + tz });
  }
  return pts;
}

function unionBox(a, b) {
  a.minX = Math.min(a.minX, b.minX); a.maxX = Math.max(a.maxX, b.maxX);
  a.minY = Math.min(a.minY, b.minY); a.maxY = Math.max(a.maxY, b.maxY);
  a.minZ = Math.min(a.minZ, b.minZ); a.maxZ = Math.max(a.maxZ, b.maxZ);
  return a;
}

// Meble: grupy (nazwane bryły) + pojedyncze płyty/szuflady bez grupy (bez drzwi w otworach i dekoracji).
export function collectFurniture() {
  const els = (store.state && store.state.elements) || [];
  const groups = (store.state && store.state.groups) || [];
  const gmap = new Map(); const loose = [];
  for (const el of els) {
    // S239: słup konstrukcyjny (appliance column) — element dekoracyjny, obrys z transformu.
    if (el.type === 'appliance' && el.appliance === 'column') {
      const t = el.transform || {};
      const tx = Number(t.x) || 0, tz = Number(t.z) || 0;
      const cw = Math.max(20, Number(el.width) || 300), cd = Math.max(20, Number(el.depth) || 300);
      const ch = Math.max(20, Number(el.height) || 2500);
      loose.push({ id: el.id, box: { minX: tx - cw / 2, maxX: tx + cw / 2, minY: 0, maxY: ch, minZ: tz - cd / 2, maxZ: tz + cd / 2 }, name: el.name || 'Słup konstrukcyjny', kind: 'column' });
      continue;
    }
    const b = elementBox(el);
    if (!b) continue;
    if (el.groupId) {
      const cur = gmap.get(el.groupId);
      if (!cur) gmap.set(el.groupId, { id: el.groupId, box: Object.assign({}, b) });
      else unionBox(cur.box, b);
    } else if (el.type !== 'door') {
      // S239: słup konstrukcyjny (obudowa) — osobny symbol w rzucie.
      const isCol = el.type === 'appliance' && el.appliance === 'column';
      loose.push({ id: el.id, box: b, name: isCol ? (el.name || 'Słup') : '', kind: isCol ? 'column' : undefined });
    }
  }
  const names = new Map(groups.map((g) => [g.id, g.name || '']));
  const out = [];
  for (const [id, g] of gmap) out.push({ id, name: names.get(id) || '', box: g.box });
  for (const l of loose) out.push(l);
  return out.filter((f) => f.box.maxX - f.box.minX > 20 && f.box.maxZ - f.box.minZ > 20);
}

export function openingHeights(o, roomH) {
  const hh = Number(roomH) || 2500;
  if (o.type === 'window') {
    const d = windowDims(o);
    const sill = Math.min(d.sill, Math.max(0, hh - 200));
    const h = Math.min(d.h, Math.max(200, hh - sill));
    return { h, sill, top: Math.min(hh, sill + h) };
  }
  if (o.type === 'garage') return { h: Math.min(2200, hh), sill: 0, top: Math.min(2200, hh) };
  return { h: Math.min(2000, hh), sill: 0, top: Math.min(2000, hh) };
}

// Otwory przypisane do ścian (bez dachowych) z geometrią w świecie i pozycją wzdłuż ściany (0..L).
export function normalizeOpenings(w, d, h) {
  const arr = [];
  let idx = 0;
  for (const o of (store.openings || [])) {
    if (!o || o.type === 'roof') continue;
    const wall = ['front', 'back', 'left', 'right'].indexOf(o.wall) >= 0 ? o.wall : 'front';
    const L = (wall === 'front' || wall === 'back') ? w : d;
    const len = openingLen(o);
    const pos = clamp(Number(o.pos) || 0.5, 0.02, 0.98);
    const c = (pos - 0.5) * L;
    const dims = openingHeights(o, h);
    const cx = (wall === 'front' || wall === 'back') ? c : (wall === 'left' ? -w / 2 : w / 2);
    const cz = (wall === 'front' || wall === 'back') ? (wall === 'front' ? d / 2 : -d / 2) : c;
    const a0 = c - len / 2 + L / 2, a1 = c + len / 2 + L / 2;
    arr.push({
      idx: idx++, id: o.id || ('o' + idx), o, type: o.type, wall, pos, len, w: len,
      h: dims.h, sill: dims.sill, top: dims.top,
      cx, cz, c0: c, a0: clamp(a0, 0, L), a1: clamp(a1, 0, L), L
    });
  }
  return arr;
}

// Drzwi wewnętrzne (luźne elementy typu 'door') — skrzydła drzwi zewnętrznych rysują otwory, więc je pomijamy.
function matchesExteriorDoorOpening(openings, w, d, wallT, x, z) {
  for (const o of openings || []) {
    if (o.type !== 'door') continue;
    if (o.wall === 'front' || o.wall === 'back') {
      const wz = o.wall === 'front' ? d / 2 : -d / 2;
      if (Math.abs(z - wz) > wallT + 160) continue;
      if (x >= o.cx - o.len / 2 - 120 && x <= o.cx + o.len / 2 + 120) return true;
    } else {
      const wx = o.wall === 'left' ? -w / 2 : w / 2;
      if (Math.abs(x - wx) > wallT + 160) continue;
      if (z >= o.cz - o.len / 2 - 120 && z <= o.cz + o.len / 2 + 120) return true;
    }
  }
  return false;
}

export function collectInternalDoors(w, d, openings) {
  const out = [];
  for (const el of ((store.state && store.state.elements) || [])) {
    if (!el || el.type !== 'door' || el.light || el.groupId) continue;
    const t = el.transform || {};
    const x = Number(t.x) || 0, z = Number(t.z) || 0;
    const ww = Number(el.width) || 0;
    if (ww < 200) continue;
    if (matchesExteriorDoorOpening(openings, w, d, WALL_T, x, z)) continue;
    out.push({ id: el.id || '', x, z, w: ww, ry: Number(t.ry) || 0, th: Number(el.thickness) || 40, hingeSide: el.hingeSide === 'right' ? 'right' : 'left' });
  }
  return out;
}

// Odległość od punktu wzdłuż kierunku do najbliższej ściany działowej lub krawędzi pomieszczenia.
function rayClearance(p, dir, w, d, walls) {
  let best = Infinity;
  if (dir[0] > 1e-6) best = Math.min(best, (w / 2 - p[0]) / dir[0]);
  else if (dir[0] < -1e-6) best = Math.min(best, (-w / 2 - p[0]) / dir[0]);
  if (dir[1] > 1e-6) best = Math.min(best, (d / 2 - p[1]) / dir[1]);
  else if (dir[1] < -1e-6) best = Math.min(best, (-d / 2 - p[1]) / dir[1]);
  for (const pw of walls || []) {
    const sx = pw.x2 - pw.x1, sz = pw.z2 - pw.z1;
    const den = dir[0] * sz - dir[1] * sx;
    if (Math.abs(den) < 1e-9) continue;
    const qx = pw.x1 - p[0], qz = pw.z1 - p[1];
    const t = (qx * sz - qz * sx) / den;
    const u = (qx * dir[1] - qz * dir[0]) / den;
    if (t > 1 && u >= -0.02 && u <= 1.02 && t < best) best = t;
  }
  return Number.isFinite(best) ? best : 0;
}

export function chainSegments(L, intervals) {
  const ivs = (intervals || []).map(([a, b]) => [clamp(Math.min(a, b), 0, L), clamp(Math.max(a, b), 0, L)])
    .filter(([a, b]) => b - a > 1).sort((p, q) => p[0] - q[0]);
  const segs = [];
  let cur = 0;
  for (const [a, b] of ivs) {
    if (a > cur + 1) segs.push({ a: cur, b: a, kind: 'wall' });
    const s = Math.max(a, cur);
    if (b > s + 1) segs.push({ a: s, b, kind: 'opening' });
    cur = Math.max(cur, b);
  }
  if (L > cur + 1) segs.push({ a: cur, b: L, kind: 'wall' });
  if (!segs.length) segs.push({ a: 0, b: L, kind: 'wall' });
  return segs;
}

export function slopeInfo(w, h) {
  const hh = Number(h) || 2500;
  const drop = Math.max(0, Math.min(Number(store.slope) || 0, hh - 200));
  const angle = Math.max(5, Math.min(85, Number(store.slopeAngle) || 40)) * Math.PI / 180;
  const run = drop > 0 ? drop / Math.tan(angle) : 0;
  return { drop, angle, run, low: hh - drop };
}

export function ceilHeightAt(model, x) {
  const { w, h, slope } = model;
  if (!(slope.drop > 0)) return h;
  if (slope.run >= w) return h - (slope.drop * (x + w / 2)) / w;
  if (x <= w / 2 - slope.run) return h;
  return h - (slope.drop * (x - (w / 2 - slope.run))) / slope.run;
}

export function computePlanModel() {
  const room = store.room || {};
  const w = Math.max(600, Number(room.width) || 3000);
  const d = Math.max(600, Number(room.depth) || 4000);
  const h = Math.max(1200, Number(room.height) || 2500);
  const openings = normalizeOpenings(w, d, h);
  const doors = collectInternalDoors(w, d, openings);
  const dims = {
    top: chainSegments(w, openings.filter((o) => o.wall === 'back').map((o) => [o.a0, o.a1])),
    bottom: chainSegments(w, openings.filter((o) => o.wall === 'front').map((o) => [o.a0, o.a1])),
    left: chainSegments(d, openings.filter((o) => o.wall === 'left').map((o) => [o.a0, o.a1])),
    right: chainSegments(d, openings.filter((o) => o.wall === 'right').map((o) => [o.a0, o.a1]))
  };
  const walls = [];
  for (const pw of (store.planWalls || [])) {
    if (!pw || pw.lintel) continue;
    const x1 = Number(pw.x1) || 0, z1 = Number(pw.z1) || 0, x2 = Number(pw.x2) || 0, z2 = Number(pw.z2) || 0;
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 1) continue;
    walls.push({ x1, z1, x2, z2, t: Math.max(40, Number(pw.t) || 120), len });
  }
  const labels = (store.planLabels || []).filter((l) => l && l.name).map((l) => ({ x: Number(l.x) || 0, z: Number(l.z) || 0, name: String(l.name) }));
  const stairs = (store.planStairs || []).filter(Boolean);
  const furniture = collectFurniture();
  const slope = slopeInfo(w, h);
  const name = (store.state && store.state.name) || '';
  const area = (w * d) / 1e6;
  return { w, d, h, wallT: WALL_T, openings, doors, dims, walls, labels, stairs, furniture, slope, name, area };
}

export function planWorldExtents(model) {
  let minX = -model.w / 2, maxX = model.w / 2, minZ = -model.d / 2, maxZ = model.d / 2;
  const add = (x, z) => { if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; };
  for (const pw of model.walls) { add(pw.x1, pw.z1); add(pw.x2, pw.z2); }
  for (const st of model.stairs) {
    add(Math.min(st.x1, st.x2), Math.min(st.z1, st.z2));
    add(Math.max(st.x1, st.x2), Math.max(st.z1, st.z2));
  }
  for (const lb of model.labels) add(lb.x, lb.z);
  for (const f of model.furniture) { add(f.box.minX, f.box.minZ); add(f.box.maxX, f.box.maxZ); }
  return { minX, maxX, minZ, maxZ };
}

// ───────────────────────── Prymitywy (wspólne dla canvas i SVG) ─────────────────────────

function addStairs(P, stairs, push, pal) {
  const C = pal || PLAN;
  stairs.forEach((st) => {
    const xa = Math.min(st.x1, st.x2) + 40, xb = Math.max(st.x1, st.x2) - 40;
    const za = Math.min(st.z1, st.z2) + 40, zb = Math.max(st.z1, st.z2) - 40;
    if (xb - xa < 100 || zb - za < 100) return;
    const landing = Math.min(900, (zb - za) * 0.32);
    const mid = xa + (xb - xa) * 0.38;
    const step = 260;
    const leftZones = 3;
    const leftEnd = za + landing + step * leftZones;
    const g = 'plan-stairs';
    push({ t: 'rect', x: xa, y: za, w: xb - xa, h: zb - za, fill: C.stairsFill, stroke: C.stairsLine, sw: 7, g });
    push({ t: 'line', x1: xa, y1: za + landing, x2: xb, y2: za + landing, stroke: C.stairsLine, w: 6, g });
    push({ t: 'line', x1: mid, y1: za + landing, x2: mid, y2: leftEnd, stroke: C.stairsLine, w: 6, g });
    push({ t: 'line', x1: xa, y1: leftEnd, x2: mid, y2: leftEnd, stroke: C.stairsLine, w: 6, g });
    for (let i = 1; i <= leftZones; i++) {
      const z = za + landing + step * i;
      push({ t: 'line', x1: xa + 15, y1: z, x2: mid - 20, y2: z, stroke: C.stairsLine, w: 5, g });
    }
    for (let z = za + landing + step; z < zb - 20; z += step) {
      push({ t: 'line', x1: mid + 20, y1: z, x2: xb - 15, y2: z, stroke: C.stairsLine, w: 5, g });
    }
    const ax = (mid + xb) / 2, ay0 = zb - 120, ay1 = za + landing + 110;
    push({ t: 'line', x1: ax, y1: ay0, x2: ax, y2: ay1, stroke: C.stairsLine, w: 7, g });
    push({ t: 'line', x1: ax - 70, y1: ay1 + 120, x2: ax, y2: ay1, stroke: C.stairsLine, w: 7, g });
    push({ t: 'line', x1: ax + 70, y1: ay1 + 120, x2: ax, y2: ay1, stroke: C.stairsLine, w: 7, g });
  });
}

export function buildPlanPrimitives(opts) {
  opts = opts || {};
  const model = opts.model || computePlanModel();
  const { w, d, h, wallT, openings, walls, labels, stairs, furniture, slope } = model;
  const doors = model.doors || [];
  const pal = opts.overlay ? PLAN_OVERLAY : (opts.print ? PLAN_PRINT : PLAN);
  const P = [];
  const push = (p) => P.push(p);
  const rect = (x, y, ww, hh, o) => push(Object.assign({ t: 'rect', x, y, w: ww, h: hh }, o || {}));
  const line = (x1, y1, x2, y2, o) => push(Object.assign({ t: 'line', x1, y1, x2, y2, cap: 'butt' }, o || {}));
  const poly = (pts, o) => push(Object.assign({ t: 'poly', pts, closed: false }, o || {}));
  const text = (x, y, str, size, o) => push(Object.assign({ t: 'text', x, y, text: String(str), size, fill: '#111827', weight: 400, anchor: 'middle', rot: 0 }, o || {}));

  // Podłoga pomieszczenia (papier wokół rysuje canvas / tło SVG).
  if (!opts.overlay) rect(-w / 2, -d / 2, w, d, { fill: pal.floor, stroke: 'none' });

  // Tło rysunku (import) pod siatką i ścianami.
  const bg = opts.overlay ? null : opts.bg;
  if (!opts.print && bg && bg.visible !== false && bg.image) {
    const sc = Number(bg.scale) || 1;
    const iw = (Number(bg.w) || 0) * sc, ih = (Number(bg.h) || 0) * sc;
    if (iw > 0 && ih > 0) {
      push({
        t: 'image', x: Number(bg.cx) || 0, y: Number(bg.cz) || 0, w: iw, h: ih,
        rot: Number(bg.rot) || 0, opacity: bg.opacity != null ? clamp(Number(bg.opacity), 0, 1) : 0.6,
        href: bg.image, img: opts.bgImg || null, g: 'plan-bgimg'
      });
    }
  }

  // Siatka 1 m × 1 m (kreskowana, tylko wewnątrz pomieszczenia).
  if (opts.grid) {
    for (let x = -w / 2 + 1000; x < w / 2 - 1; x += 1000) {
      line(x, -d / 2, x, d / 2, { stroke: PLAN.grid, w: 8, dash: [55, 40], g: 'plan-grid' });
    }
    for (let z = -d / 2 + 1000; z < d / 2 - 1; z += 1000) {
      line(-w / 2, z, w / 2, z, { stroke: PLAN.grid, w: 8, dash: [55, 40], g: 'plan-grid' });
    }
  }

  // S239: pas wykończenia ścian (płytki / lamele / kamień) — pasek przy ścianie z wzorem (fugi / listwy).
  {
    const wb = store.wallBand;
    if (wb && wb.enabled && (Number(wb.height) || 0) > 0) {
      const sp = tileSpecFor(wb);
      const wallsSel = bandWallSelection(wb);
      const sw = 110; // szerokość pasa na rysunku (mm)
      const col = sp.color || '#a8c8d8';
      const lineCol = sp.bandType === 'lamel' ? '#4b3a28' : (sp.groutColor || '#8a8a8a');
      const gaB = { 'data-band-type': sp.bandType || 'tiles', 'data-pattern': sp.pattern || 'plain' };
      const B = (p) => push(Object.assign({ g: 'plan-band', ga: gaB }, p));
      const addStrip = (key) => {
        if (wallsSel.indexOf(key) < 0) return;
        const range = wb.spans && wb.spans[key];
        const horiz = key === 'front' || key === 'back';
        let a0 = horiz ? -w / 2 : -d / 2, a1 = horiz ? w / 2 : d / 2;
        if (Array.isArray(range) && range.length >= 2) {
          const r0 = Number(range[0]), r1 = Number(range[1]);
          if (isFinite(r0) && isFinite(r1)) { a0 = Math.max(a0, Math.min(r0, r1)); a1 = Math.min(a1, Math.max(r0, r1)); }
        }
        if (a1 - a0 < 10) return;
        const y0 = key === 'front' ? d / 2 - sw : -d / 2;
        const x0 = key === 'right' ? w / 2 - sw : -w / 2;
        if (horiz) B({ t: 'rect', x: a0, y: y0, w: a1 - a0, h: sw, fill: col, stroke: lineCol, sw: 3, opacity: 0.55 });
        else B({ t: 'rect', x: x0, y: a0, w: sw, h: a1 - a0, fill: col, stroke: lineCol, sw: 3, opacity: 0.55 });
        const pattern = sp.bandType === 'lamel' ? 'lamel' : sp.pattern;
        const marks = [];
        let markW = 3;
        if (pattern === 'lamel') {
          markW = Math.max(6, (sp.slatW || 30) * 0.6);
          lamelSlatsFor(a0, a1, sp).forEach((s) => marks.push({ s: s.cx, w: markW }));
        } else {
          const step = Math.max(60, sp.tileW || 300);
          const period = Math.max(1, sp.periodW || step * 2);
          const start = a0 + (((period - (a0 % period)) % period));
          for (let s = start; s <= a1; s += step) marks.push({ s, w: 3 });
          if (pattern === 'plain' && sp.bond && sp.bond !== 'stack') {
            for (let s = start + step / 2; s <= a1; s += step) marks.push({ s, w: 2 });
          }
        }
        marks.forEach((mk) => {
          if (horiz) B({ t: 'line', x1: mk.s, y1: y0, x2: mk.s, y2: y0 + sw, stroke: lineCol, w: mk.w });
          else B({ t: 'line', x1: x0, y1: mk.s, x2: x0 + sw, y2: mk.s, stroke: lineCol, w: mk.w });
        });
      };
      ['front', 'back', 'left', 'right'].forEach(addStrip);
    }
  }

  // Skos (jeśli jest): linia zmiany wysokości sufitu + opis.
  if (slope.drop > 0) {
    const xl = slope.run >= w ? -w / 2 : w / 2 - slope.run;
    if (xl > -w / 2 + 20) {
      line(xl, -d / 2 + 10, xl, d / 2 - 10, { stroke: pal.slope, w: 9, dash: [80, 50], g: 'plan-slope' });
    }
    const lx = slope.run >= w ? -w / 2 + 420 : (xl + w / 2) / 2;
    text(lx, -d / 2 + 190, 'SKOS ' + fmt(slope.low) + '–' + fmt(h) + ' mm', 58, { fill: pal.slope, weight: 700, g: 'plan-slope' });
  }

  addStairs(P, stairs, push, pal);

  // Meble (obrysy grup: lekki fill + obrys).
  for (const f of furniture) {
    const bx = f.box.minX, bz = f.box.minZ, bw = f.box.maxX - f.box.minX, bh = f.box.maxZ - f.box.minZ;
    if (f.kind === 'column') {
      push({ t: 'rect', x: bx, y: bz, w: bw, h: bh, fill: 'rgba(70,81,97,0.55)', stroke: pal.wallLine, sw: 8, g: 'plan-column', ga: { 'data-column': '1' } });
      line(bx, bz, bx + bw, bz + bh, { stroke: pal.wallLine, w: 5, g: 'plan-column' });
      line(bx + bw, bz, bx, bz + bh, { stroke: pal.wallLine, w: 5, g: 'plan-column' });
      continue;
    }
    push({ t: 'rect', x: bx, y: bz, w: bw, h: bh, rx: 14, fill: pal.furnFill, stroke: pal.furnLine, sw: 7, g: 'plan-furniture' });
  }
  // Etykiety mebli: małe, bez nakładania, tylko dla większych brył.
  {
    const placed = [];
    for (const lb of labels) placed.push({ x0: lb.x - 0.56 * 112 * String(lb.name).length / 2 - 20, x1: lb.x + 0.56 * 112 * String(lb.name).length / 2 + 20, y0: lb.z - 80, y1: lb.z + 80 });
    const sorted = furniture.filter((f) => f.name).slice().sort((a, b) => {
      const aa = (a.box.maxX - a.box.minX) * (a.box.maxZ - a.box.minZ);
      const bb = (b.box.maxX - b.box.minX) * (b.box.maxZ - b.box.minZ);
      return bb - aa;
    });
    for (const f of sorted) {
      const bx = f.box.minX, bz = f.box.minZ, bw = f.box.maxX - f.box.minX, bh = f.box.maxZ - f.box.minZ;
      if (Math.min(bw, bh) < 260 || Math.max(bw, bh) < 420) continue;
      let nm = String(f.name).trim();
      if (!nm) continue;
      if (nm.length > 18) nm = nm.slice(0, 17) + '…';
      let fs = Math.min(bh * 0.30, (bw - 70) / (0.56 * Math.max(1, nm.length)), 68);
      if (fs < 36) continue;
      const tw = nm.length * 0.56 * fs, th = fs * 1.22;
      const cands = [0, -bh * 0.22, bh * 0.22, -bh * 0.38, bh * 0.38];
      let ok = null;
      for (const dy of cands) {
        const cx = bx + bw / 2, cy = bz + bh / 2 + dy;
        if (cy - th / 2 < bz + 10 || cy + th / 2 > bz + bh - 10) continue;
        if (cx - tw / 2 < bx + 10 || cx + tw / 2 > bx + bw - 10) continue;
        const r = { x0: cx - tw / 2 - 16, x1: cx + tw / 2 + 16, y0: cy - th / 2 - 8, y1: cy + th / 2 + 8 };
        const hit = placed.some((q) => !(r.x1 < q.x0 || r.x0 > q.x1 || r.y1 < q.y0 || r.y0 > q.y1));
        if (!hit) { ok = { cx, cy, fs }; break; }
      }
      if (!ok) continue;
      const tx0 = ok.cx - tw / 2 - 12, ty0 = ok.cy - th / 2 - 4;
      placed.push({ x0: tx0, x1: tx0 + tw + 24, y0: ty0, y1: ty0 + th + 8 });
      text(ok.cx, ok.cy, nm, ok.fs, { fill: pal.furnText, weight: 600, g: 'plan-furniture' });
    }
  }

  // Ściany zewnętrzne: 4 pasy o grubości wallT na zewnątrz obrysu pomieszczenia.
  push({ t: 'rect', x: -w / 2 - wallT, y: -d / 2 - wallT, w: w + 2 * wallT, h: wallT, fill: pal.wall, stroke: 'none', g: 'plan-walls' });
  push({ t: 'rect', x: -w / 2 - wallT, y: d / 2, w: w + 2 * wallT, h: wallT, fill: pal.wall, stroke: 'none', g: 'plan-walls' });
  push({ t: 'rect', x: -w / 2 - wallT, y: -d / 2, w: wallT, h: d, fill: pal.wall, stroke: 'none', g: 'plan-walls' });
  push({ t: 'rect', x: w / 2, y: -d / 2, w: wallT, h: d, fill: pal.wall, stroke: 'none', g: 'plan-walls' });

  // Ściany działowe (planWalls) — pas o zadanej grubości.
  for (const pw of walls) {
    const nx = -(pw.z2 - pw.z1) / pw.len, nz = (pw.x2 - pw.x1) / pw.len;
    const ht = pw.t / 2;
    const pts = [
      [pw.x1 + nx * ht, pw.z1 + nz * ht],
      [pw.x2 + nx * ht, pw.z2 + nz * ht],
      [pw.x2 - nx * ht, pw.z2 - nz * ht],
      [pw.x1 - nx * ht, pw.z1 - nz * ht]
    ];
    poly(pts, { closed: true, fill: pal.wall, stroke: pal.wallLine, sw: 6, g: 'plan-walls' });
  }
  // Czyste narożniki: obrys zewnętrzny i wewnętrzny bez szwów.
  push({ t: 'rect', x: -w / 2 - wallT, y: -d / 2 - wallT, w: w + 2 * wallT, h: d + 2 * wallT, fill: 'none', stroke: pal.wallLine, sw: 10, g: 'plan-walls' });
  push({ t: 'rect', x: -w / 2, y: -d / 2, w, h: d, fill: 'none', stroke: pal.wallLine, sw: 8, g: 'plan-walls' });

  // Otwory (okna/drzwi/bramy) — wyłamanie w ścianie + symbol techniczny.
  for (const o of openings) {
    const ga = { 'data-type': o.type, 'data-wall': o.wall, 'data-w': fmt(o.len), 'data-pos': String(o.pos) };
    const O = (p) => push(Object.assign({ g: 'plan-opening', ga }, p));
    const isH = o.wall === 'front' || o.wall === 'back';
    const inward = o.wall === 'front' ? [0, -1] : (o.wall === 'back' ? [0, 1] : (o.wall === 'left' ? [1, 0] : [-1, 0]));
    if (isH) {
      const zI = o.wall === 'front' ? d / 2 : -d / 2;
      const zO = o.wall === 'front' ? d / 2 + wallT : -d / 2 - wallT;
      const x0 = o.cx - o.len / 2, x1 = o.cx + o.len / 2;
      const yTop = Math.min(zI, zO), hh = wallT;
      O({ t: 'rect', x: x0, y: yTop, w: o.len, h: hh, fill: o.type === 'window' ? pal.winFill : pal.floor, stroke: 'none' });
      O({ t: 'line', x1: x0, y1: zI, x2: x0, y2: zO, stroke: pal.wallLine, w: 8 });
      O({ t: 'line', x1: x1, y1: zI, x2: x1, y2: zO, stroke: pal.wallLine, w: 8 });
      if (o.type === 'window') {
        const lay = windowLayout(o.o);
        const z34 = zI + (zO - zI) * 0.30, z66 = zI + (zO - zI) * 0.70;
        if (lay.kind === 'sliding') {
          // drzwi tarasowe/przesuwne: naprzemienne panele na dwóch torach
          const n = lay.leaves.length;
          for (let li = 0; li < n; li++) {
            const lx0 = x0 + (x1 - x0) * li / n, lx1 = x0 + (x1 - x0) * (li + 1) / n;
            const zl = li % 2 === 0 ? z34 : z66;
            O({ t: 'line', x1: lx0, y1: zl, x2: lx1, y2: zl, stroke: pal.winLine, w: 14 });
          }
        } else {
          O({ t: 'line', x1: x0, y1: z34, x2: x1, y2: z34, stroke: pal.winLine, w: 11 });
          O({ t: 'line', x1: x0, y1: z66, x2: x1, y2: z66, stroke: pal.winLine, w: 11 });
          // podział na skrzydła (słupki) — linie poprzeczne w świetle otworu
          const n = lay.kind === 'fixed' ? 0 : lay.sashes;
          for (let si = 1; si < n; si++) {
            const mx = x0 + (x1 - x0) * si / n;
            O({ t: 'line', x1: mx, y1: Math.min(zI, zO), x2: mx, y2: Math.max(zI, zO), stroke: pal.winLine, w: 6 });
          }
        }
      } else if (o.type === 'garage') {
        const z34 = zI + (zO - zI) * 0.34, z66 = zI + (zO - zI) * 0.66;
        O({ t: 'line', x1: x0, y1: z34, x2: x1, y2: z34, stroke: pal.garageLine, w: 9 });
        O({ t: 'line', x1: x0, y1: z66, x2: x1, y2: z66, stroke: pal.garageLine, w: 9 });
      } else {
        const hx = x0, hz = zI;
        const px = hx + inward[0] * o.len, pz = hz + inward[1] * o.len;
        O({ t: 'line', x1: hx, y1: hz, x2: px, y2: pz, stroke: pal.doorLine, w: 17, cap: 'round' });
        const put = arcPts(hx, hz, o.len, [1, 0], inward);
        O({ t: 'poly', pts: put, closed: false, stroke: pal.doorLine, w: 7, opacity: 0.85 });
      }
    } else {
      const xI = o.wall === 'left' ? -w / 2 : w / 2;
      const xO = o.wall === 'left' ? -w / 2 - wallT : w / 2 + wallT;
      const z0 = o.cz - o.len / 2, z1 = o.cz + o.len / 2;
      const xLeft = Math.min(xI, xO);
      O({ t: 'rect', x: xLeft, y: z0, w: wallT, h: o.len, fill: o.type === 'window' ? pal.winFill : pal.floor, stroke: 'none' });
      O({ t: 'line', x1: xI, y1: z0, x2: xO, y2: z0, stroke: pal.wallLine, w: 8 });
      O({ t: 'line', x1: xI, y1: z1, x2: xO, y2: z1, stroke: pal.wallLine, w: 8 });
      if (o.type === 'window') {
        const lay = windowLayout(o.o);
        const x30 = xI + (xO - xI) * 0.30, x70 = xI + (xO - xI) * 0.70;
        if (lay.kind === 'sliding') {
          const n = lay.leaves.length;
          for (let li = 0; li < n; li++) {
            const lz0 = z0 + (z1 - z0) * li / n, lz1 = z0 + (z1 - z0) * (li + 1) / n;
            const xl = li % 2 === 0 ? x30 : x70;
            O({ t: 'line', x1: xl, y1: lz0, x2: xl, y2: lz1, stroke: pal.winLine, w: 14 });
          }
        } else {
          O({ t: 'line', x1: x30, y1: z0, x2: x30, y2: z1, stroke: pal.winLine, w: 11 });
          O({ t: 'line', x1: x70, y1: z0, x2: x70, y2: z1, stroke: pal.winLine, w: 11 });
          const n = lay.kind === 'fixed' ? 0 : lay.sashes;
          for (let si = 1; si < n; si++) {
            const mz = z0 + (z1 - z0) * si / n;
            O({ t: 'line', x1: Math.min(xI, xO), y1: mz, x2: Math.max(xI, xO), y2: mz, stroke: pal.winLine, w: 6 });
          }
        }
      } else if (o.type === 'garage') {
        const x34 = xI + (xO - xI) * 0.34, x66 = xI + (xO - xI) * 0.66;
        O({ t: 'line', x1: x34, y1: z0, x2: x34, y2: z1, stroke: pal.garageLine, w: 9 });
        O({ t: 'line', x1: x66, y1: z0, x2: x66, y2: z1, stroke: pal.garageLine, w: 9 });
      } else {
        const hx = xI, hz = z0;
        const px = hx + inward[0] * o.len, pz = hz + inward[1] * o.len;
        O({ t: 'line', x1: hx, y1: hz, x2: px, y2: pz, stroke: pal.doorLine, w: 17, cap: 'round' });
        const put = arcPts(hx, hz, o.len, [0, 1], inward);
        O({ t: 'poly', pts: put, closed: false, stroke: pal.doorLine, w: 7, opacity: 0.85 });
      }
    }
  }

  // Etykiety otworów (wymiary okna/drzwi) przy włączonych wymiarach — wewnątrz pomieszczenia przy ścianie.
  if (opts.dims !== false) {
    for (const o of openings) {
      const off = 260;
      let tx, tz;
      if (o.wall === 'front') { tx = o.cx; tz = d / 2 - off; }
      else if (o.wall === 'back') { tx = o.cx; tz = -d / 2 + off; }
      else if (o.wall === 'left') { tx = -w / 2 + off; tz = o.cz; }
      else { tx = w / 2 - off; tz = o.cz; }
      const label = o.type === 'window' ? (fmt(o.len) + '×' + fmt(o.h)) : fmt(o.len);
      push({
        t: 'text', x: tx, y: tz, text: label, size: 56,
        fill: o.type === 'window' ? pal.winLine : (o.type === 'garage' ? pal.garageLine : pal.doorLine),
        weight: 600, g: 'plan-opening-label',
        ga: { 'data-type': o.type, 'data-wall': o.wall, 'data-pos': String(o.pos), 'data-w': fmt(o.len), 'data-h': fmt(o.h) }
      });
    }
  }

  // Drzwi wewnętrzne: skrzydło + łuk otwarcia (kierunek otwarcia w stronę z większym prześwitem).
  for (const dr of doors) {
    const dxv = Math.cos(dr.ry), dzv = -Math.sin(dr.ry);
    const nx = -dzv, nz = dxv;
    const half = dr.w / 2;
    const sPos = rayClearance([dr.x, dr.z], [nx, nz], w, d, walls);
    const sNeg = rayClearance([dr.x, dr.z], [-nx, -nz], w, d, walls);
    const side = sNeg > sPos ? -1 : 1;
    const ox = nx * side, oz = nz * side;
    const hs = dr.hingeSide === 'right' ? 1 : -1; // S460: zawias po stronie hingeSide
    const hx = dr.x + dxv * half * hs, hz = dr.z + dzv * half * hs;
    const tipX = hx + ox * dr.w, tipZ = hz + oz * dr.w;
    const ga = { 'data-type': 'door', 'data-wall': 'internal', 'data-w': fmt(dr.w) };
    push({ t: 'line', x1: hx, y1: hz, x2: tipX, y2: tipZ, stroke: pal.doorLine, w: 18, cap: 'round', g: 'plan-door', ga });
    // S665: przy zawiasie prawym zamknięte skrzydło biegnie od zawiasu w stronę -dir (nie przez ścianę) — łuk w prawą stronę otworu
    const cdx = hs > 0 ? -dxv : dxv, cdz = hs > 0 ? -dzv : dzv;
    const arc = arcPts(hx, hz, dr.w, [cdx, cdz], [ox, oz]);
    push({ t: 'poly', pts: arc, closed: false, stroke: pal.doorLine, w: 7, opacity: 0.85, g: 'plan-door', ga });
  }

  // Wymiary ścian działowych + wymiary zewnętrzne (4 strony).
  if (opts.dims !== false) {
    // ściany działowe
    for (const pw of walls) {
      if (pw.len < 150) continue;
      let nx = -(pw.z2 - pw.z1) / pw.len, nz = (pw.x2 - pw.x1) / pw.len;
      const mx = (pw.x1 + pw.x2) / 2, mz = (pw.z1 + pw.z2) / 2;
      if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; }
      const off = pw.t / 2 + 150;
      const ax = pw.x1 + nx * off, az = pw.z1 + nz * off, bx = pw.x2 + nx * off, bz = pw.z2 + nz * off;
      // Linie pomocnicze od krawędzi ściany (z odstępem ~8 mm) do linii wymiarowej i trochę za nią.
      const e0 = pw.t / 2 + 8, e1 = off + 55;
      push({ t: 'line', x1: pw.x1 + nx * e0, y1: pw.z1 + nz * e0, x2: pw.x1 + nx * e1, y2: pw.z1 + nz * e1, stroke: pal.ext, w: 4, dash: [55, 45], g: 'plan-dims' });
      push({ t: 'line', x1: pw.x2 + nx * e0, y1: pw.z2 + nz * e0, x2: pw.x2 + nx * e1, y2: pw.z2 + nz * e1, stroke: pal.ext, w: 4, dash: [55, 45], g: 'plan-dims' });
      push({ t: 'line', x1: ax, y1: az, x2: bx, y2: bz, stroke: pal.dim, w: 6, g: 'plan-dims' });
      push({ t: 'line', x1: ax - 24, y1: az + 24, x2: ax + 24, y2: az - 24, stroke: pal.dim, w: 7, g: 'plan-dims' });
      push({ t: 'line', x1: bx - 24, y1: bz + 24, x2: bx + 24, y2: bz - 24, stroke: pal.dim, w: 7, g: 'plan-dims' });
      const label = fmt(pw.len);
      const fs = 56, tw = label.length * 0.56 * fs + 34;
      const tx = (ax + bx) / 2, ty = (az + bz) / 2;
      push({ t: 'rect', x: tx - tw / 2, y: ty - fs * 0.8, w: tw, h: fs * 1.6, rx: 10, fill: 'rgba(251,250,246,0.92)', stroke: 'none', g: 'plan-dims' });
      text(tx, ty, label, fs, { fill: pal.dimText, weight: 600, g: 'plan-dims' });
    }

    const map = (side, along, off) => {
      if (side === 'top') return [-w / 2 + along, -(d / 2 + wallT) - off];
      if (side === 'bottom') return [-w / 2 + along, (d / 2 + wallT) + off];
      if (side === 'left') return [-(w / 2 + wallT) - off, -d / 2 + along];
      return [(w / 2 + wallT) + off, -d / 2 + along];
    };
    const D = (p) => push(Object.assign({ g: 'plan-dims' }, p));
    const tick = (side, along, off) => {
      const a = map(side, along - 26, off - 26), b = map(side, along + 26, off + 26);
      D({ t: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: pal.dim, w: 8 });
    };
    const ext = (side, along, offTo) => {
      const a = map(side, along, 8), b = map(side, along, offTo);
      D({ t: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: pal.ext, w: 4, dash: [55, 45] });
    };
    const sideSpec = [['top', w], ['bottom', w], ['left', d], ['right', d]];
    for (const [side, L] of sideSpec) {
      const segs = model.dims[side];
      const hasOpen = segs.some((s) => s.kind === 'opening');
      const vert = side === 'left' || side === 'right';
      if (hasOpen) {
        const p0 = map(side, 0, DIM_OFF_CHAIN), p1 = map(side, L, DIM_OFF_CHAIN);
        D({ t: 'line', x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], stroke: pal.dim, w: 6 });
        for (const b of new Set(segs.flatMap((s) => [Math.round(s.a), Math.round(s.b)]))) ext(side, b, DIM_OFF_CHAIN + 55);
        for (const s of segs) {
          tick(side, s.a, DIM_OFF_CHAIN); tick(side, s.b, DIM_OFF_CHAIN);
          const len = s.b - s.a;
          if (len < 20) continue;
          const p = map(side, (s.a + s.b) / 2, DIM_OFF_CHAIN + (vert ? 74 : 70));
          const lbl = fmt(len);
          const narrow = vert || len < (64 * 0.56 * lbl.length * 1.25);
          text(p[0], p[1], lbl, narrow ? 56 : 68, { rot: narrow ? -90 : 0, fill: pal.dimText, weight: 600, g: 'plan-dims' });
        }
      }
      // S215: wymiar zewnętrzny tylko raz na kierunek (góra = szerokość, lewa = głębokość) — mniej szumu na płótnie.
      if (side === 'top' || side === 'left') {
        const t0 = map(side, 0, DIM_OFF_TOTAL), t1 = map(side, L, DIM_OFF_TOTAL);
        D({ t: 'line', x1: t0[0], y1: t0[1], x2: t1[0], y2: t1[1], stroke: pal.dim, w: 8 });
        tick(side, 0, DIM_OFF_TOTAL); tick(side, L, DIM_OFF_TOTAL);
        ext(side, 0, DIM_OFF_TOTAL + 55); ext(side, L, DIM_OFF_TOTAL + 55);
        const pm = map(side, L / 2, DIM_OFF_TOTAL + 82);
        text(pm[0], pm[1], fmt(L), 86, { rot: vert ? -90 : 0, fill: pal.dimText, weight: 700, g: 'plan-dims' });
      }
    }
  }

  // Nazwy pomieszczeń (z lekkim tłem, żeby były czytelne nad meblami).
  for (const lb of labels) {
    const nm = String(lb.name);
    const fs = 96, tw = nm.length * 0.56 * fs + 70;
    // S215: nazwa nie wychodzi za ściany (nie nachodzi na wymiary zewnętrzne).
    const margin = 30;
    const minX = -w / 2 + tw / 2 + margin, maxX = w / 2 - tw / 2 - margin;
    const cx = minX <= maxX ? clamp(Number(lb.x) || 0, minX, maxX) : 0;
    const minZ = -d / 2 + fs * 0.8 + margin, maxZ = d / 2 - fs * 0.8 - margin;
    const cz = minZ <= maxZ ? clamp(Number(lb.z) || 0, minZ, maxZ) : 0;
    push({ t: 'rect', x: cx - tw / 2, y: cz - fs * 0.75, w: tw, h: fs * 1.5, rx: 18, fill: 'rgba(255,255,255,0.86)', stroke: 'none', g: 'plan-labels' });
    text(cx, cz, nm, fs, { weight: 700, fill: pal.label, g: 'plan-labels' });
  }

  // Tytuł / opis arkusza pod wymiarem.
  if (opts.title !== false) {
    const ext = planWorldExtents(model);
    const tx = (ext.minX + ext.maxX) / 2;
    const tz = Math.max(d / 2, ext.maxZ) + wallT + 660;
    const titleStr = (model.name || 'Projekt') + '  ·  RZUT 2D';
    const subStr = fmt(w) + ' × ' + fmt(d) + ' mm  ·  ' + model.area.toFixed(2).replace('.', ',') + ' m²  ·  wymiary w mm';
    text(tx, tz, titleStr, 86, { weight: 700, fill: pal.title, g: 'plan-title' });
    text(tx, tz + 110, subStr, 62, { weight: 500, fill: pal.muted, g: 'plan-title' });
  }

  return P;
}

function arcPts(cx, cz, r, fromDir, toDir) {
  const a1 = Math.atan2(fromDir[1], fromDir[0]);
  const a2 = Math.atan2(toDir[1], toDir[0]);
  let diff = a2 - a1;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const pts = [];
  const N = 16;
  for (let i = 0; i <= N; i++) {
    const ang = a1 + (diff * i) / N;
    pts.push([cx + Math.cos(ang) * r, cz + Math.sin(ang) * r]);
  }
  return pts;
}

// ───────────────────────── Backend SVG ─────────────────────────

export function primitivesToSVG(prims, vb, opts) {
  opts = opts || {};
  const outW = opts.width || 1800;
  const outH = Math.max(200, Math.round(outW * vb.height / vb.width));
  const P = [];
  P.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + r2(vb.x) + ' ' + r2(vb.y) + ' ' + r2(vb.width) + ' ' + r2(vb.height) + '" width="' + outW + '" height="' + outH + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(opts.ariaLabel || 'Rzut 2D') + '">');
  const paper = opts.paper || PLAN.paper;
  P.push('<rect x="' + r2(vb.x) + '" y="' + r2(vb.y) + '" width="' + r2(vb.width) + '" height="' + r2(vb.height) + '" fill="' + paper + '"/>');
  let curGroup = null;
  const closeGroup = () => { if (curGroup !== null) { P.push('</g>'); curGroup = null; } };
  const openGroup = (p) => {
    const key = p.g ? (p.g + '|' + JSON.stringify(p.ga || {})) : '';
    if (key === curGroup) return;
    closeGroup();
    if (key) {
      let attrs = '';
      if (p.ga) for (const k of Object.keys(p.ga)) attrs += ' ' + k + '="' + esc(p.ga[k]) + '"';
      P.push('<g class="' + esc(p.g) + '"' + attrs + '>');
      curGroup = key;
    }
  };
  const dash = (p) => (p.dash ? ' stroke-dasharray="' + p.dash.map((d) => r2(d)).join(' ') + '"' : '');
  const op = (p) => (p.opacity != null ? ' opacity="' + p.opacity + '"' : '');
  for (const p of prims) {
    openGroup(p);
    if (p.t === 'line') {
      P.push('<line x1="' + r2(p.x1) + '" y1="' + r2(p.y1) + '" x2="' + r2(p.x2) + '" y2="' + r2(p.y2) + '" stroke="' + (p.stroke || '#111827') + '" stroke-width="' + r2(p.w != null ? p.w : 6) + '" stroke-linecap="' + (p.cap || 'butt') + '"' + dash(p) + op(p) + '/>');
    } else if (p.t === 'rect') {
      P.push('<rect x="' + r2(p.x) + '" y="' + r2(p.y) + '" width="' + r2(p.w) + '" height="' + r2(p.h) + '"' + (p.rx ? ' rx="' + r2(p.rx) + '"' : '') + ' fill="' + (p.fill || 'none') + '" stroke="' + (p.stroke || 'none') + '"' + (p.stroke && p.stroke !== 'none' ? ' stroke-width="' + r2(p.sw != null ? p.sw : 6) + '"' : '') + dash(p) + op(p) + '/>');
    } else if (p.t === 'poly') {
      const pts = p.pts.map((q) => r2(q[0]) + ',' + r2(q[1])).join(' ');
      const tag = p.closed ? 'polygon' : 'polyline';
      P.push('<' + tag + ' points="' + pts + '" fill="' + (p.fill || 'none') + '" stroke="' + (p.stroke || 'none') + '"' + (p.stroke && p.stroke !== 'none' ? ' stroke-width="' + r2(p.sw != null ? p.sw : 6) + '" stroke-linejoin="round"' : '') + dash(p) + op(p) + '/>');
    } else if (p.t === 'circle') {
      P.push('<circle cx="' + r2(p.cx) + '" cy="' + r2(p.cy) + '" r="' + r2(p.r) + '" fill="' + (p.fill || 'none') + '" stroke="' + (p.stroke || 'none') + '"' + (p.stroke && p.stroke !== 'none' ? ' stroke-width="' + r2(p.sw != null ? p.sw : 6) + '"' : '') + op(p) + '/>');
    } else if (p.t === 'text') {
      P.push('<text x="' + r2(p.x) + '" y="' + r2(p.y) + '" font-size="' + r2(p.size) + '" font-family="' + PLAN_FONT + '" fill="' + (p.fill || '#111827') + '" font-weight="' + (p.weight || 400) + '" text-anchor="' + (p.anchor || 'middle') + '" dominant-baseline="central"' +
        (p.rot ? ' transform="rotate(' + p.rot + ' ' + r2(p.x) + ' ' + r2(p.y) + ')"' : '') + op(p) + '>' + esc(p.text) + '</text>');
    } else if (p.t === 'image') {
      if (p.href) {
        P.push('<image x="' + r2(p.x - p.w / 2) + '" y="' + r2(p.y - p.h / 2) + '" width="' + r2(p.w) + '" height="' + r2(p.h) + '" preserveAspectRatio="none"' + (p.rot ? ' transform="rotate(' + p.rot + ' ' + r2(p.x) + ' ' + r2(p.y) + ')"' : '') + ' opacity="' + (p.opacity != null ? p.opacity : 1) + '" href="' + p.href + '"/>');
      }
    }
  }
  closeGroup();
  P.push('</svg>');
  return P.join('');
}

export function buildPlanSVG(opts) {
  opts = opts || {};
  const print = !!opts.print;
  const model = opts.model || computePlanModel();
  const bg = print ? null : (opts.bg || store.planBg || null);
  const prims = buildPlanPrimitives({ model, dims: opts.dims !== false, grid: opts.grid !== false, bg, bgImg: null, title: opts.title !== false, print });
  const ext = planWorldExtents(model);
  const margin = PLAN_MARGIN;
  const vb = { x: ext.minX - margin, y: ext.minZ - margin, width: (ext.maxX - ext.minX) + 2 * margin, height: (ext.maxZ - ext.minZ) + 2 * margin };
  return primitivesToSVG(prims, vb, { width: opts.width || 1800, ariaLabel: 'Rzut 2D ' + (model.name || ''), paper: print ? PLAN_PRINT.paper : PLAN.paper });
}

// ───────────────────────── Backend canvas ─────────────────────────

export function drawPlanPrimitives(ctx, prims, s, tx, ty) {
  ctx.save();
  ctx.setTransform(s, 0, 0, s, tx, ty);
  ctx.lineJoin = 'round';
  for (const p of prims) {
    ctx.save();
    if (p.opacity != null) ctx.globalAlpha = p.opacity;
    if (p.t === 'line') {
      ctx.strokeStyle = p.stroke || '#111827';
      ctx.lineWidth = p.w != null ? p.w : 6;
      ctx.lineCap = p.cap || 'butt';
      ctx.setLineDash(p.dash || []);
      ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke();
    } else if (p.t === 'rect') {
      ctx.beginPath();
      if (p.rx && ctx.roundRect) ctx.roundRect(p.x, p.y, p.w, p.h, Math.min(p.rx, Math.abs(p.w) / 2, Math.abs(p.h) / 2)); else ctx.rect(p.x, p.y, p.w, p.h);
      if (p.fill && p.fill !== 'none') { ctx.fillStyle = p.fill; ctx.fill(); }
      if (p.stroke && p.stroke !== 'none') { ctx.strokeStyle = p.stroke; ctx.lineWidth = p.sw != null ? p.sw : 6; ctx.setLineDash(p.dash || []); ctx.stroke(); }
    } else if (p.t === 'poly') {
      if (!p.pts || !p.pts.length) { ctx.restore(); continue; }
      ctx.beginPath();
      ctx.moveTo(p.pts[0][0], p.pts[0][1]);
      for (let i = 1; i < p.pts.length; i++) ctx.lineTo(p.pts[i][0], p.pts[i][1]);
      if (p.closed) ctx.closePath();
      if (p.fill && p.fill !== 'none') { ctx.fillStyle = p.fill; ctx.fill(); }
      if (p.stroke && p.stroke !== 'none') { ctx.strokeStyle = p.stroke; ctx.lineWidth = p.sw != null ? p.sw : 6; ctx.setLineDash(p.dash || []); ctx.lineJoin = 'round'; ctx.stroke(); }
    } else if (p.t === 'circle') {
      ctx.beginPath(); ctx.arc(p.cx, p.cy, p.r, 0, Math.PI * 2);
      if (p.fill && p.fill !== 'none') { ctx.fillStyle = p.fill; ctx.fill(); }
      if (p.stroke && p.stroke !== 'none') { ctx.strokeStyle = p.stroke; ctx.lineWidth = p.sw != null ? p.sw : 6; ctx.stroke(); }
    } else if (p.t === 'text') {
      ctx.font = (p.weight || 400) + ' ' + p.size + 'px ' + PLAN_FONT;
      ctx.fillStyle = p.fill || '#111827';
      ctx.textAlign = p.anchor === 'middle' ? 'center' : (p.anchor === 'end' ? 'right' : 'left');
      ctx.textBaseline = 'middle';
      ctx.translate(p.x, p.y);
      if (p.rot) ctx.rotate(p.rot * Math.PI / 180);
      ctx.fillText(p.text, 0, 0);
    } else if (p.t === 'image') {
      if (p.img && p.img.complete && p.img.naturalWidth) {
        ctx.translate(p.x, p.y);
        if (p.rot) ctx.rotate(p.rot * Math.PI / 180);
        ctx.drawImage(p.img, -p.w / 2, -p.h / 2, p.w, p.h);
      }
    }
    ctx.restore();
  }
  ctx.restore();
}
