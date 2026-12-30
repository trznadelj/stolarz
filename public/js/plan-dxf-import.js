// Import rzutu 2D z pliku DXF (ASCII): LINE, LWPOLYLINE, POLYLINE (z VERTEX),
// ARC/CIRCLE/SPLINE (aproksymacja odcinkami) oraz bloki (INSERT, także zagnieżdżone).
// Współrzędne X/Y z DXF trafiają do rzutu jako X/Z (mm, po przeliczeniu $INSUNITS).
// Warstwy techniczne (GRID, DIMS, LABELS, OPENINGS, FURNITURE...) są domyślnie pomijane,
// żeby ponowny import pliku wyeksportowanego ze Stolarza nie robił ścian z wymiarów i mebli.
// Czysta funkcja tekstowa — bez DOM i three.js.
import { r2 } from './util.js';

const DEFAULT_SKIP_LAYERS = ['GRID', 'DIMS', 'LABELS', 'OPENINGS', 'FURNITURE', 'ANNOTATIONS', 'TEXT', 'DEFPOINTS'];

// $INSUNITS (kod 70): 1=cale, 2=stopy, 4=mm, 5=cm, 6=m, 7=km.
const UNIT_MM = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 7: 1000000 };

export function readPairs(text) {
  const lines = String(text == null ? '' : text).replace(/^\uFEFF/, '').split(/\r?\n/);
  const pairs = [];
  let i = 0;
  while (i < lines.length) {
    const raw = lines[i].trim();
    if (!/^-?\d+$/.test(raw)) { i++; continue; }
    const code = parseInt(raw, 10);
    const val = i + 1 < lines.length ? lines[i + 1] : '';
    pairs.push([code, val]);
    i += 2;
  }
  return pairs;
}

export function unitScaleFromPairs(pairs) {
  for (let i = 0; i < pairs.length - 1; i++) {
    if (pairs[i][0] === 9 && String(pairs[i][1]).trim() === '$INSUNITS') {
      for (let j = i + 1; j < Math.min(pairs.length, i + 6); j++) {
        if (pairs[j][0] === 70) {
          const code = parseInt(String(pairs[j][1]).trim(), 10);
          if (UNIT_MM[code]) return { units: code, scale: UNIT_MM[code] };
          return { units: code, scale: 1 };
        }
      }
    }
  }
  return { units: 0, scale: 1 };
}

export function entitiesFromPairs(pairs) {
  const entities = [];
  let inEntities = false;
  let cur = null;
  for (let i = 0; i < pairs.length; i++) {
    const [code, val] = pairs[i];
    const v = String(val).trim();
    if (code === 0 && v === 'SECTION') {
      const next = pairs[i + 1];
      if (next && next[0] === 2 && String(next[1]).trim().toUpperCase() === 'ENTITIES') { inEntities = true; i++; }
      continue;
    }
    if (code === 0 && v === 'ENDSEC') {
      if (inEntities) { if (cur) entities.push(cur); cur = null; }
      inEntities = false;
      continue;
    }
    if (!inEntities) continue;
    if (code === 0) {
      if (cur) entities.push(cur);
      cur = { type: v.toUpperCase(), groups: [] };
    } else if (cur) {
      cur.groups.push([code, val]);
    }
  }
  if (inEntities && cur) entities.push(cur);
  return entities;
}

// Bloki z sekcji BLOCKS: nazwa (kod 2), punkt bazowy (10/20/30) i encje do ENDBLK.
function blocksFromPairs(pairs) {
  const blocks = new Map();
  let inBlocks = false;
  let curBlock = null;
  let curEnt = null;
  for (let i = 0; i < pairs.length; i++) {
    const [code, val] = pairs[i];
    const v = String(val).trim();
    const vu = v.toUpperCase();
    if (code === 0 && vu === 'SECTION') {
      const next = pairs[i + 1];
      if (next && next[0] === 2 && String(next[1]).trim().toUpperCase() === 'BLOCKS') { inBlocks = true; i++; }
      continue;
    }
    if (code === 0 && vu === 'ENDSEC') {
      if (inBlocks) {
        if (curEnt && curBlock) curBlock.entities.push(curEnt);
        if (curBlock && curBlock.name) blocks.set(curBlock.name.toUpperCase(), curBlock);
        curEnt = null; curBlock = null; inBlocks = false;
      }
      continue;
    }
    if (!inBlocks) continue;
    if (code === 0) {
      if (curEnt && curBlock) curBlock.entities.push(curEnt);
      curEnt = null;
      if (vu === 'BLOCK') {
        curBlock = { name: '', base: { x: 0, y: 0, z: 0 }, entities: [] };
      } else if (vu === 'ENDBLK') {
        if (curBlock && curBlock.name) blocks.set(curBlock.name.toUpperCase(), curBlock);
        curBlock = null;
      } else if (curBlock) {
        curEnt = { type: vu, groups: [] };
      }
    } else if (curEnt) {
      curEnt.groups.push([code, val]);
    } else if (curBlock) {
      if (code === 2) curBlock.name = v;
      else if (code === 10) { const n = Number(v); if (Number.isFinite(n)) curBlock.base.x = n; }
      else if (code === 20) { const n = Number(v); if (Number.isFinite(n)) curBlock.base.y = n; }
      else if (code === 30) { const n = Number(v); if (Number.isFinite(n)) curBlock.base.z = n; }
    }
  }
  if (curBlock && curBlock.name) blocks.set(curBlock.name.toUpperCase(), curBlock);
  return blocks;
}

export function gFirst(groups, code) {
  for (const g of groups) if (g[0] === code) return g[1];
  return null;
}
export function gNum(groups, code) {
  const v = gFirst(groups, code);
  const n = Number(String(v == null ? '' : v).trim());
  return Number.isFinite(n) ? n : null;
}

export function lwPolylinePoints(groups) {
  const pts = [];
  let last = null;
  for (const [code, val] of groups) {
    if (code === 10) {
      const x = Number(String(val).trim());
      if (Number.isFinite(x)) { last = { x, y: 0 }; pts.push(last); }
    } else if (code === 20 && last) {
      const y = Number(String(val).trim());
      if (Number.isFinite(y)) last.y = y;
    }
  }
  return pts;
}

export function entityLayer(ent) {
  const v = gFirst(ent.groups, 8);
  return v == null ? '0' : String(v).trim();
}

// --- przekształcenia afiniczne (INSERT: przesunięcie punktu bazowego, skala, obrót) ---
// Macierz: x' = a*x + b*y + e; y' = c*x + d*y + f.
function affineCompose(m, n) {
  return {
    a: m.a * n.a + m.b * n.c, b: m.a * n.b + m.b * n.d, e: m.a * n.e + m.b * n.f + m.e,
    c: m.c * n.a + m.d * n.c, d: m.c * n.b + m.d * n.d, f: m.c * n.e + m.d * n.f + m.f
  };
}
function applyAffine(m, x, y) {
  if (!m) return { x, y };
  return { x: m.a * x + m.b * y + m.e, y: m.c * x + m.d * y + m.f };
}

// --- aproksymacja krzywych odcinkami ---
function arcPoints(cx, cy, r, startDeg, endDeg, stepDeg) {
  let sweep = endDeg - startDeg;
  while (sweep <= 0) sweep += 360;
  if (sweep > 360) sweep = 360;
  const step = Math.max(1, Number(stepDeg) || 15);
  const count = Math.max(2, Math.ceil(sweep / step));
  const pts = [];
  for (let i = 0; i <= count; i++) {
    const a = (startDeg + sweep * (i / count)) * Math.PI / 180;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return pts;
}

function circlePoints(cx, cy, r, stepDeg) {
  const step = Math.max(1, Number(stepDeg) || 15);
  const count = Math.max(8, Math.ceil(360 / step));
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = (360 * i / count) * Math.PI / 180;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return pts;
}

function collectSpline(groups) {
  const ctrl = [], fit = [], knots = [], weights = [];
  let lastC = null, lastF = null;
  for (const [code, val] of groups) {
    const n = Number(String(val).trim());
    if (code === 10 && Number.isFinite(n)) { lastC = { x: n, y: 0 }; ctrl.push(lastC); }
    else if (code === 20 && lastC && Number.isFinite(n)) lastC.y = n;
    else if (code === 11 && Number.isFinite(n)) { lastF = { x: n, y: 0 }; fit.push(lastF); }
    else if (code === 21 && lastF && Number.isFinite(n)) lastF.y = n;
    else if (code === 40 && Number.isFinite(n)) knots.push(n);
    else if (code === 41 && Number.isFinite(n)) weights.push(n);
  }
  return {
    ctrl, fit, knots, weights,
    degree: gNum(groups, 71),
    flag: gNum(groups, 70) || 0
  };
}

// Ocena wymiernej B-splajny (de Boor) w punkcie u.
function evalBSpline(ctrl, knots, degree, weights, u) {
  const n = ctrl.length - 1;
  const p = Math.max(1, Math.min(degree || 3, n));
  let k = p;
  while (k < n && knots[k + 1] <= u) k++;
  if (k > n) k = n;
  const d = [];
  for (let j = 0; j <= p; j++) {
    const idx = Math.min(n, Math.max(0, k - p + j));
    const w = (weights && weights[idx] > 0) ? weights[idx] : 1;
    d.push({ x: ctrl[idx].x * w, y: ctrl[idx].y * w, w });
  }
  for (let r = 1; r <= p; r++) {
    for (let j = p; j >= r; j--) {
      const i = k - p + j;
      const denom = knots[i + p - r + 1] - knots[i];
      const alpha = denom !== 0 ? (u - knots[i]) / denom : 0;
      d[j] = {
        x: (1 - alpha) * d[j - 1].x + alpha * d[j].x,
        y: (1 - alpha) * d[j - 1].y + alpha * d[j].y,
        w: (1 - alpha) * d[j - 1].w + alpha * d[j].w
      };
    }
  }
  const res = d[p];
  if (Math.abs(res.w) > 1e-12) return { x: res.x / res.w, y: res.y / res.w };
  return { x: res.x, y: res.y };
}

function sampleBSpline(ctrl, knots, degree, weights, steps) {
  const n = ctrl.length - 1;
  const p = Math.max(1, Math.min(degree || 3, n));
  if (!ctrl.length) return [];
  if (ctrl.length === 1) return [{ x: ctrl[0].x, y: ctrl[0].y }];
  if (!knots || knots.length < n + p + 2) return null;
  const uMin = knots[p], uMax = knots[n + 1];
  if (!(uMax > uMin)) return null;
  const count = Math.max(8, Math.min(256, Math.round(steps || 12 * ctrl.length)));
  const pts = [];
  for (let i = 0; i <= count; i++) {
    const u = uMin + (uMax - uMin) * (i / count);
    pts.push(evalBSpline(ctrl, knots, p, weights, Math.min(u, uMax - 1e-9)));
  }
  return pts;
}

// Prosty fallback (splajn bez poprawnych węzłów): gładka krzywa Catmull-Rom przez punkty.
function catmullRomPoints(pts, closed, stepsPerSeg) {
  if (!pts || pts.length < 2) return pts || [];
  const steps = Math.max(2, Number(stepsPerSeg) || 6);
  const out = [];
  const n = pts.length;
  const at = (i) => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      out.push({
        x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
      });
    }
  }
  if (!closed) out.push({ x: pts[n - 1].x, y: pts[n - 1].y });
  return out;
}

function splinePoints(groups, opts) {
  const sp = collectSpline(groups);
  const closed = (sp.flag & 1) === 1;
  let pts = null;
  if (sp.ctrl.length >= 2) {
    const steps = opts.splineSteps || 12 * sp.ctrl.length;
    pts = sampleBSpline(sp.ctrl, sp.knots, sp.degree, sp.weights, steps);
    if (!pts || pts.length < 2) pts = catmullRomPoints(sp.ctrl, closed, 6);
  } else if (sp.fit.length >= 2) {
    pts = catmullRomPoints(sp.fit, closed, 6);
  }
  return { pts: pts || [], closed };
}

// Zwraca listę odcinków (pojedyncze segmenty z polilinii) w mm.
export function parseDXF(text, opts) {
  const o = opts || {};
  const pairs = readPairs(text);
  const header = unitScaleFromPairs(pairs);
  const scale = o.scale != null && Number(o.scale) > 0 ? Number(o.scale) : header.scale;
  const minLen = o.minLen != null ? Number(o.minLen) : 10;
  const skipSet = new Set((o.skipLayers || DEFAULT_SKIP_LAYERS).map((s) => String(s).toUpperCase()));
  const arcStep = Number(o.arcStepDeg) > 0 ? Number(o.arcStepDeg) : 15;
  const tol = 0.5;

  const entities = entitiesFromPairs(pairs);
  const blocks = blocksFromPairs(pairs);
  const rawSegments = [];
  const layers = new Set();
  const skippedLayers = new Set();
  let ignoredEntities = 0;
  let skippedByLayer = 0;
  let inserts = 0;
  let arcs = 0;
  let splines = 0;

  const addSeg = (x1, y1, x2, y2, layer) => {
    const ax = x1 * scale, az = y1 * scale, bx = x2 * scale, bz = y2 * scale;
    const len = Math.hypot(bx - ax, bz - az);
    if (!(len >= minLen)) return;
    rawSegments.push({ x1: ax, z1: az, x2: bx, z2: bz, len, layer });
    layers.add(layer);
  };
  const addChain = (pts, closed, layer) => {
    if (!pts || pts.length < 2) return;
    for (let i = 0; i + 1 < pts.length; i++) addSeg(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, layer);
    if (closed && pts.length > 2) addSeg(pts[pts.length - 1].x, pts[pts.length - 1].y, pts[0].x, pts[0].y, layer);
  };

  const processEntities = (list, ctx, depth) => {
    for (let i = 0; i < list.length; i++) {
      const ent = list[i];
      if (ent.type === 'VERTEX' || ent.type === 'SEQEND') continue;
      const rawLayer = entityLayer(ent);
      const layer = (ctx && ctx.layer && rawLayer === '0') ? ctx.layer : rawLayer;
      if (skipSet.has(layer.toUpperCase())) {
        if (['LINE', 'LWPOLYLINE', 'POLYLINE', 'ARC', 'CIRCLE', 'SPLINE', 'INSERT'].indexOf(ent.type) >= 0) { skippedByLayer++; skippedLayers.add(layer); }
        continue;
      }
      const m = ctx ? ctx.m : null;
      const xf = (p) => applyAffine(m, p.x, p.y);
      if (ent.type === 'LINE') {
        const x1 = gNum(ent.groups, 10), y1 = gNum(ent.groups, 20), x2 = gNum(ent.groups, 11), y2 = gNum(ent.groups, 21);
        if (x1 == null || y1 == null || x2 == null || y2 == null) { ignoredEntities++; continue; }
        const a = xf({ x: x1, y: y1 }), b = xf({ x: x2, y: y2 });
        addSeg(a.x, a.y, b.x, b.y, layer);
      } else if (ent.type === 'LWPOLYLINE') {
        let pts = lwPolylinePoints(ent.groups);
        if (m) pts = pts.map(xf);
        const flag = gNum(ent.groups, 70) || 0;
        addChain(pts, (flag & 1) === 1, layer);
      } else if (ent.type === 'POLYLINE') {
        const flag = gNum(ent.groups, 70) || 0;
        let pts = [];
        let j = i + 1;
        for (; j < list.length; j++) {
          if (list[j].type === 'SEQEND') break;
          if (list[j].type !== 'VERTEX') continue;
          const x = gNum(list[j].groups, 10), y = gNum(list[j].groups, 20);
          if (x != null && y != null) pts.push({ x, y });
        }
        if (m) pts = pts.map(xf);
        addChain(pts, (flag & 1) === 1, layer);
        i = j;
      } else if (ent.type === 'ARC') {
        const cx = gNum(ent.groups, 10), cy = gNum(ent.groups, 20), r = gNum(ent.groups, 40);
        const a0 = gNum(ent.groups, 50), a1 = gNum(ent.groups, 51);
        if (cx == null || cy == null || r == null || a0 == null || a1 == null || !(r > 0)) { ignoredEntities++; continue; }
        let pts = arcPoints(cx, cy, r, a0, a1, arcStep);
        if (m) pts = pts.map(xf);
        addChain(pts, false, layer);
        arcs++;
      } else if (ent.type === 'CIRCLE') {
        const cx = gNum(ent.groups, 10), cy = gNum(ent.groups, 20), r = gNum(ent.groups, 40);
        if (cx == null || cy == null || r == null || !(r > 0)) { ignoredEntities++; continue; }
        let pts = circlePoints(cx, cy, r, arcStep);
        if (m) pts = pts.map(xf);
        addChain(pts, true, layer);
        arcs++;
      } else if (ent.type === 'SPLINE') {
        const sp = splinePoints(ent.groups, { splineSteps: o.splineSteps });
        if (!sp.pts || sp.pts.length < 2) { ignoredEntities++; continue; }
        let pts = sp.pts;
        if (m) pts = pts.map(xf);
        addChain(pts, sp.closed, layer);
        splines++;
      } else if (ent.type === 'INSERT') {
        if (depth >= 8) { ignoredEntities++; continue; }
        const name = String(gFirst(ent.groups, 2) || '').trim();
        const block = blocks.get(name.toUpperCase());
        if (!block) { ignoredEntities++; continue; }
        const insX = gNum(ent.groups, 10) || 0, insY = gNum(ent.groups, 20) || 0;
        const sxRaw = gNum(ent.groups, 41);
        const sx = sxRaw != null ? sxRaw : 1;
        const syRaw = gNum(ent.groups, 42);
        const sy = syRaw != null ? syRaw : sx;
        const rot = (gNum(ent.groups, 50) || 0) * Math.PI / 180;
        const cos = Math.cos(rot), sin = Math.sin(rot);
        const bx = block.base.x || 0, by = block.base.y || 0;
        const local = {
          a: cos * sx, b: -sin * sy,
          c: sin * sx, d: cos * sy,
          e: insX - (cos * sx * bx - sin * sy * by),
          f: insY - (sin * sx * bx + cos * sy * by)
        };
        const combined = m ? affineCompose(m, local) : local;
        inserts++;
        processEntities(block.entities, { m: combined, layer }, depth + 1);
      } else if (ent.type === 'ELLIPSE') {
        ignoredEntities++;
      } else {
        // TEXT/MTEXT/POINT itd. — nie są ścianami, pomijamy po cichu.
      }
    }
  };

  processEntities(entities, null, 0);

  // Deduplikacja identycznych odcinków (np. podwójne linie ścian w DXF z innych programów).
  const keyOf = (s) => {
    const a = [Math.round(s.x1 / tol), Math.round(s.z1 / tol)];
    const b = [Math.round(s.x2 / tol), Math.round(s.z2 / tol)];
    const ka = a.join(',') + '|' + b.join(',');
    const kb = b.join(',') + '|' + a.join(',');
    return ka < kb ? ka : kb;
  };
  const seen = new Set();
  const segments = [];
  let duplicates = 0;
  for (const s of rawSegments) {
    const k = keyOf(s);
    if (seen.has(k)) { duplicates++; continue; }
    seen.add(k);
    segments.push({ x1: r2(s.x1), z1: r2(s.z1), x2: r2(s.x2), z2: r2(s.z2), len: r2(s.len), layer: s.layer });
  }

  return {
    units: header.units,
    scale,
    segments,
    layers: Array.from(layers),
    skippedLayers: Array.from(skippedLayers),
    skippedByLayer,
    duplicates,
    ignoredEntities,
    inserts,
    arcs,
    splines
  };
}

// Gotowe ściany działowe dla store.addPlanWall ({x1,z1,x2,z2,t,h}).
export function dxfWalls(text, opts) {
  const o = opts || {};
  const res = parseDXF(text, o);
  const t = Number(o.thickness) > 0 ? Number(o.thickness) : 120;
  const walls = res.segments.map((s) => ({ x1: s.x1, z1: s.z1, x2: s.x2, z2: s.z2, t, h: 0 }));
  return Object.assign({}, res, { walls });
}
