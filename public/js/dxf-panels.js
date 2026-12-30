// S414: import DXF 2D → płyty (blat/formatki): LWPOLYLINE (zamknięte), POLYLINE + VERTEX/SEQEND (flaga 70=1),
// prostokąty z 4 linii LINE, TEXT/MTEXT jako nazwy płyt. Koła/łuki/SPLINE pomijane (zliczane w podsumowaniu).
// Jednostki: mm; inne $INSUNITS przeliczane na mm (np. cale ×25,4, cm ×10). Czysta funkcja tekstowa (bez DOM/three).
import * as store from './store.js';
import * as i18n from './i18n.js';
import { r2 } from './util.js';
import { readPairs, entitiesFromPairs, lwPolylinePoints, entityLayer, unitScaleFromPairs, gFirst, gNum } from './plan-dxf-import.js';
import { matchMaterialName } from './import-cutlist.js';

const TOL = 0.75;          // mm — tolerancja łączenia końców linii i współliniowości
const MIN_SIDE = 10;       // mm — pomijamy ścinki mniejsze niż 10 mm
const DEFAULT_THICKNESS = 18;

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
// gNum z plan-dxf-import zwraca 0 dla brakującego kodu — tu potrzebujemy „brak” = null (np. TEXT bez kodu 11/21).
function optNum(groups, code) { const v = gFirst(groups, code); if (v == null) return null; const n = Number(String(v).trim()); return Number.isFinite(n) ? n : null; }

function cleanLoop(pts) {
  let p = [];
  (pts || []).forEach((pt) => { if (!p.length || dist(pt, p[p.length - 1]) > TOL) p.push({ x: pt.x, y: pt.y }); });
  if (p.length > 1 && dist(p[0], p[p.length - 1]) <= TOL) p.pop();
  let changed = true, guard = 0;
  while (changed && p.length > 3 && guard++ < 5000) {
    changed = false;
    for (let i = 0; i < p.length; i++) {
      const a = p[(i - 1 + p.length) % p.length], b = p[i], c = p[(i + 1) % p.length];
      const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
      if (Math.abs(cross) <= TOL * Math.max(1, Math.hypot(c.x - a.x, c.y - a.y)) && dot >= 0) { p.splice(i, 1); changed = true; break; }
    }
  }
  return p;
}

// 4 wierzchołki osiowo-równoległe (prostokąt) → { x0, x1, y0, y1 }; inaczej null (płyta poly).
export function rectFromLoop(pts) {
  const p = cleanLoop(pts);
  if (p.length !== 4) return null;
  for (let i = 0; i < 4; i++) {
    const a = p[i], b = p[(i + 1) % 4];
    if (!(Math.abs(a.x - b.x) <= TOL || Math.abs(a.y - b.y) <= TOL)) return null;
  }
  const xs = p.map((q) => q.x), ys = p.map((q) => q.y);
  const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
  const y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
  if (x1 - x0 < MIN_SIDE || y1 - y0 < MIN_SIDE) return null;
  for (const q of p) {
    const onX = Math.abs(q.x - x0) <= TOL || Math.abs(q.x - x1) <= TOL;
    const onY = Math.abs(q.y - y0) <= TOL || Math.abs(q.y - y1) <= TOL;
    if (!onX || !onY) return null;
  }
  return { x0, x1, y0, y1 };
}

// Prostokąty z 4 linii LINE (te same warstwy): pionowe + poziome o zgodnych końcach.
function rectanglesFromLines(segs) {
  const vert = [], hor = [], rest = [];
  (segs || []).forEach((s) => {
    const dx = Math.abs(s.x1 - s.x2), dy = Math.abs(s.y1 - s.y2);
    if (dx <= TOL && dy > TOL) vert.push({ x: (s.x1 + s.x2) / 2, y0: Math.min(s.y1, s.y2), y1: Math.max(s.y1, s.y2), used: false });
    else if (dy <= TOL && dx > TOL) hor.push({ y: (s.y1 + s.y2) / 2, x0: Math.min(s.x1, s.x2), x1: Math.max(s.x1, s.x2), used: false });
    else rest.push(s);
  });
  const rects = [];
  for (let i = 0; i < vert.length; i++) {
    if (vert[i].used) continue;
    for (let j = i + 1; j < vert.length; j++) {
      if (vert[j].used) continue;
      const a = vert[i], b = vert[j];
      if (Math.abs(a.x - b.x) <= TOL) continue;
      if (Math.abs(a.y0 - b.y0) > TOL || Math.abs(a.y1 - b.y1) > TOL) continue;
      const xa = Math.min(a.x, b.x), xb = Math.max(a.x, b.x);
      if (xb - xa < MIN_SIDE || a.y1 - a.y0 < MIN_SIDE) continue;
      const findH = (y, skip) => hor.find((h) => !h.used && h !== skip && Math.abs(h.y - y) <= TOL && Math.abs(h.x0 - xa) <= TOL && Math.abs(h.x1 - xb) <= TOL);
      const h0 = findH(a.y0, null);
      const h1 = h0 ? findH(a.y1, h0) : null;
      if (h0 && h1) { h0.used = true; h1.used = true; a.used = true; b.used = true; rects.push({ x0: xa, x1: xb, y0: a.y0, y1: a.y1 }); break; }
    }
  }
  hor.forEach((h) => { if (!h.used) rest.push({ x1: h.x0, y1: h.y, x2: h.x1, y2: h.y }); });
  vert.forEach((v) => { if (!v.used) rest.push({ x1: v.x, y1: v.y0, x2: v.x, y2: v.y1 }); });
  return { rects, rest };
}

function mtextClean(raw) {
  let s = String(raw == null ? '' : raw);
  s = s.replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;]*;/g, '').replace(/[{}]/g, '');
  return s.replace(/\s+/g, ' ').trim();
}

// Parsuje DXF → płyty. Zwraca { units, scale, panels, layers, counts }.
// panels: { kind: 'rect'|'poly', x0,x1,y0,y1 (mm), points: [[x,y]...] | null, layer, name }
export function parseDxfPanels(text, opts) {
  const o = opts || {};
  const pairs = readPairs(text);
  const header = unitScaleFromPairs(pairs);
  const scale = (o.scale != null && Number(o.scale) > 0) ? Number(o.scale) : (header.scale || 1);
  const entities = entitiesFromPairs(pairs);
  const loops = [];
  const texts = [];
  const linesByLayer = new Map();
  const layers = new Set();
  const counts = { polylines: 0, lineRects: 0, texts: 0, arcs: 0, circles: 0, splines: 0, openPolylines: 0, openLines: 0, tiny: 0, ignored: 0 };
  for (let i = 0; i < entities.length; i++) {
    const ent = entities[i];
    if (ent.type === 'VERTEX' || ent.type === 'SEQEND') continue;
    const layer = entityLayer(ent);
    if (ent.type === 'LWPOLYLINE' || ent.type === 'POLYLINE') {
      let pts = [];
      let closed = false;
      if (ent.type === 'LWPOLYLINE') {
        pts = lwPolylinePoints(ent.groups);
        closed = ((gNum(ent.groups, 70) || 0) & 1) === 1;
      } else {
        const flag = gNum(ent.groups, 70) || 0;
        closed = (flag & 1) === 1;
        for (let j = i + 1; j < entities.length; j++) {
          if (entities[j].type === 'SEQEND') { i = j; break; }
          if (entities[j].type !== 'VERTEX') continue;
          const x = gNum(entities[j].groups, 10), y = gNum(entities[j].groups, 20);
          if (x != null && y != null) pts.push({ x, y });
        }
      }
      pts = pts.map((p) => ({ x: p.x * scale, y: p.y * scale }));
      if (!pts.length) { counts.ignored++; continue; }
      if (!closed && pts.length > 2 && dist(pts[0], pts[pts.length - 1]) <= TOL) { closed = true; pts = pts.slice(0, -1); }
      if (!closed || pts.length < 3) { counts.openPolylines++; continue; }
      const clean = cleanLoop(pts);
      if (clean.length < 3) { counts.tiny++; continue; }
      layers.add(layer);
      loops.push({ pts: clean, layer });
    } else if (ent.type === 'LINE') {
      const x1 = gNum(ent.groups, 10), y1 = gNum(ent.groups, 20), x2 = gNum(ent.groups, 11), y2 = gNum(ent.groups, 21);
      if (x1 == null || y1 == null || x2 == null || y2 == null) { counts.ignored++; continue; }
      const arr = linesByLayer.get(layer) || [];
      linesByLayer.set(layer, arr);
      arr.push({ x1: x1 * scale, y1: y1 * scale, x2: x2 * scale, y2: y2 * scale });
    } else if (ent.type === 'ARC') counts.arcs++;
    else if (ent.type === 'CIRCLE') counts.circles++;
    else if (ent.type === 'SPLINE' || ent.type === 'ELLIPSE') counts.splines++;
    else if (ent.type === 'TEXT' || ent.type === 'MTEXT') {
      const x11 = optNum(ent.groups, 11), y21 = optNum(ent.groups, 21);
      const x = x11 != null ? x11 : optNum(ent.groups, 10);
      const y = y21 != null ? y21 : optNum(ent.groups, 20);
      const s = ent.type === 'MTEXT' ? mtextClean(gFirst(ent.groups, 1)) : String(gFirst(ent.groups, 1) || '').trim();
      if (s && x != null && y != null) { texts.push({ text: s, x: x * scale, y: y * scale, layer }); counts.texts++; }
      else counts.ignored++;
    } else if (ent.type === 'DIMENSION' || ent.type === 'POINT' || ent.type === 'ATTDEF' || ent.type === 'ATTRIB') { /* nie są płytami */ }
    else counts.ignored++;
  }
  const shapes = [];
  loops.forEach((lp) => {
    const r = rectFromLoop(lp.pts);
    if (r) { counts.polylines++; shapes.push({ kind: 'rect', x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1, layer: lp.layer }); return; }
    const xs = lp.pts.map((q) => q.x), ys = lp.pts.map((q) => q.y);
    const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    if (x1 - x0 < MIN_SIDE || y1 - y0 < MIN_SIDE) { counts.tiny++; return; }
    counts.polylines++;
    shapes.push({ kind: 'poly', x0, x1, y0, y1, points: lp.pts.map((q) => [r2(q.x), r2(q.y)]), layer: lp.layer });
  });
  for (const [layer, segs] of linesByLayer) {
    const res = rectanglesFromLines(segs);
    res.rects.forEach((r) => { counts.lineRects++; layers.add(layer); shapes.push({ kind: 'rect', x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1, layer }); });
    counts.openLines += res.rest.length;
  }
  // nazwy z TEXT w obrysie (najbliższy środek), inaczej „Płyta N”
  const usedText = new Set();
  const panels = shapes.map((sh, si) => {
    const cx = (sh.x0 + sh.x1) / 2, cy = (sh.y0 + sh.y1) / 2;
    let best = -1, bestD = Infinity;
    for (let ti = 0; ti < texts.length; ti++) {
      if (usedText.has(ti)) continue;
      const tx = texts[ti];
      if (tx.x < sh.x0 - TOL || tx.x > sh.x1 + TOL || tx.y < sh.y0 - TOL || tx.y > sh.y1 + TOL) continue;
      const d = Math.hypot(tx.x - cx, tx.y - cy);
      if (d < bestD) { bestD = d; best = ti; }
    }
    let name;
    if (best >= 0) { usedText.add(best); name = texts[best].text; }
    else name = i18n.t('dxfPanels.defaultName').split('{n}').join(String(si + 1));
    return { kind: sh.kind, x0: r2(sh.x0), x1: r2(sh.x1), y0: r2(sh.y0), y1: r2(sh.y1), points: sh.points || null, layer: sh.layer, name, textName: best >= 0 };
  });
  return { units: header.units, scale, panels, layers: Array.from(layers), counts, textCount: texts.length };
}

// Dodaje płyty z DXF do projektu (grupa „Import DXF”; płyty leżą płasko, układ jak w rysunku, wyśrodkowany).
export function applyDxfPanels(parsed, opts) {
  const o = opts || {};
  const st = store.state;
  if (!st.elements) st.elements = [];
  if (!st.groups) st.groups = [];
  const panels = (parsed && parsed.panels) || [];
  if (!panels.length) return { elements: 0, groupId: null, groupName: null };
  const mats = st.materials || [];
  const thk = Number(o.thickness) > 0 ? Number(o.thickness) : DEFAULT_THICKNESS;
  const xs = [], ys = [];
  panels.forEach((p) => { xs.push(p.x0, p.x1); ys.push(p.y0, p.y1); });
  const ox = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2;
  const oy = (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2;
  const gname = o.groupName || i18n.t('dxfPanels.group');
  const gid = store.newId('g');
  const defEdge = { top: false, bottom: false, left: false, right: false };
  let n = 0;
  panels.forEach((p) => {
    const cx = r2((p.x0 + p.x1) / 2 - ox), cy = r2((p.y0 + p.y1) / 2 - oy);
    const materialId = o.materialId || matchMaterialName([p.layer || '', p.name || ''].join(' '), mats);
    const over = {
      id: store.newId(), name: p.name, width: r2(p.x1 - p.x0), height: r2(p.y1 - p.y0), thickness: thk,
      materialId, grain: 0, edgeBanding: Object.assign({}, defEdge),
      transform: { x: cx, y: Math.round(thk / 2 * 10) / 10, z: cy, rx: -Math.PI / 2, ry: 0, rz: 0 },
      groupId: gid
    };
    if (p.kind === 'poly' && Array.isArray(p.points) && p.points.length >= 3) {
      over.poly = p.points.map((pt) => [r2(pt[0] - cx), r2(-(pt[1] - cy))]);
    }
    const el = store.newPanel(over);
    el.importSrc = 'dxf';
    if (p.layer) el.dxfLayer = p.layer;
    st.elements.push(el);
    n++;
  });
  st.groups.push({ id: gid, name: gname, memberIds: st.elements.filter((e) => e && e.groupId === gid).map((e) => e.id), importDxf: true });
  return { elements: n, groupId: gid, groupName: gname };
}

// Pełny import z tekstu DXF (parse + dodanie do projektu). Bez pushUndo — to robi UI.
export function importDxfPanelsText(text, opts) {
  const parsed = parseDxfPanels(text, opts);
  if (!parsed.panels.length) return { ok: false, imported: 0, elements: 0, parsed, counts: parsed.counts, errors: [] };
  const res = applyDxfPanels(parsed, opts);
  return { ok: true, imported: res.elements, elements: res.elements, parsed, counts: parsed.counts, units: parsed.units, scale: parsed.scale, groupId: res.groupId, groupName: res.groupName, errors: [] };
}
