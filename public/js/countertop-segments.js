// S408: blat monolityczny L/U (el.poly + el.joints) dzielony na odcinki (deski) między łączeniami.
// Odcinki służą tylko do zaznaczania pojedynczej deski (klik) i podglądu jej wymiarów —
// model (poly, joints, BOM, plan 2D) zostaje bez zmian: monolit = jeden element.
// Współrzędne odcinków są w układzie płyty elementu (jak el.poly), mm.
import * as THREE from 'three';

const SNAP_TOL = 3;     // mm — punkt łączenia w granicach tej odległości od wierzchołka trafia w wierzchołek
const MIN_AREA = 400;   // mm² — pomijamy ścinki

export function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function pointInPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = (pts || []).length - 1; i < (pts || []).length; j = i++) {
    const a = pts[i], b = pts[j];
    const hit = ((a[1] > y) !== (b[1] > y)) && (x < ((b[0] - a[0]) * (y - a[1])) / ((b[1] - a[1]) || 1e-12) + a[0]);
    if (hit) inside = !inside;
  }
  return inside;
}

// Wstawia koniec łączenia do cyklu obrysu (wierzchołek albo rzut na najbliższą krawędź).
// Końce łączeń w planie bywają 20 mm od rzeczywistej krawędzi płyty (narożnik 128×60 ma głębokość 620)
// — dlatego punkt jest snapowany do granicy obrysu.
function insertOnCycle(cyc, x, y) {
  const n = cyc.length;
  let vi = -1, vd = Infinity;
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(cyc[i][0] - x, cyc[i][1] - y);
    if (d < SNAP_TOL && d < vd) { vd = d; vi = i; }
  }
  if (vi >= 0) return { poly: cyc, idx: vi };
  let bestD = Infinity, bestI = -1, bestT = 0, bx = 0, by = 0;
  for (let i = 0; i < n; i++) {
    const a = cyc[i], b = cyc[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len2));
    const px = a[0] + dx * t, py = a[1] + dy * t;
    const d = Math.hypot(px - x, py - y);
    if (d < bestD) { bestD = d; bestI = i; bestT = t; bx = px; by = py; }
  }
  if (bestI < 0) return { poly: cyc, idx: 0 };
  if (bestT <= 1e-4) return { poly: cyc, idx: bestI };
  if (bestT >= 1 - 1e-4) return { poly: cyc, idx: (bestI + 1) % n };
  const poly = cyc.slice();
  poly.splice(bestI + 1, 0, [bx, by]);
  return { poly, idx: bestI + 1 };
}

// Tnie obrys łączeniem (odcinek między dwoma punktami na granicy) na dwa kawałki.
function splitBySeam(poly, x1, y1, x2, y2) {
  let cyc = poly.map((p) => [Number(p[0]), Number(p[1])]);
  const r1 = insertOnCycle(cyc, x1, y1); cyc = r1.poly; const i1 = r1.idx;
  const r2 = insertOnCycle(cyc, x2, y2); cyc = r2.poly; const i2 = r2.idx;
  const n = cyc.length;
  if (i1 === i2) return null;
  if ((i1 + 1) % n === i2 || (i2 + 1) % n === i1) return null; // łączenie pokrywa się z krawędzią
  const A = [], B = [];
  for (let k = i1; ; k = (k + 1) % n) { A.push(cyc[k]); if (k === i2) break; }
  for (let k = i2; ; k = (k + 1) % n) { B.push(cyc[k]); if (k === i1) break; }
  const out = [A, B].filter((p) => Math.abs(polyArea(p)) > MIN_AREA);
  return out.length === 2 ? out : null;
}

function segInfo(poly) {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
  const y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
  return { poly, x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, area: Math.abs(polyArea(poly)) };
}

// Dzieli obrys blatu (poly) łączeniami (joints z el.joints: x1,y1,x2,y2 w układzie płyty) na odcinki.
export function buildCountertopSegments(poly, joints) {
  if (!Array.isArray(poly) || poly.length < 4) return [];
  if (!Array.isArray(joints) || !joints.length) return [];
  let parts = [poly.map((p) => [Number(p[0]), Number(p[1])])];
  for (const j of joints) {
    const x1 = Number(j.x1), y1 = Number(j.y1), x2 = Number(j.x2), y2 = Number(j.y2);
    if (![x1, y1, x2, y2].every(Number.isFinite)) continue;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const next = [];
    let cut = false;
    for (const part of parts) {
      if (!pointInPoly(mx, my, part)) { next.push(part); continue; }
      const sp = splitBySeam(part, x1, y1, x2, y2);
      if (sp) { next.push(sp[0], sp[1]); cut = true; } else next.push(part);
    }
    if (cut) parts = next;
  }
  if (parts.length < 2) return [];
  const segs = parts.map(segInfo).sort((a, b) => (a.cx - b.cx) || (b.cy - a.cy));
  segs.forEach((s, i) => { s.index = i; s.id = 'seg' + (i + 1); });
  return segs;
}

// Odcinki blatu dla elementu ([] dla zwykłych płyt, blatów prostych i starych projektów bez łączeń/poly).
export function countertopSegments(el) {
  if (!el || !el.monolith || !Array.isArray(el.poly) || !Array.isArray(el.joints) || !el.joints.length) return [];
  return buildCountertopSegments(el.poly, el.joints);
}

// Indeks odcinka pod punktem w układzie płyty (mm), albo -1.
export function segmentIndexAt(el, lx, ly) {
  const segs = countertopSegments(el);
  for (const s of segs) { if (pointInPoly(lx, ly, s.poly)) return s.index; }
  return -1;
}

// Wycięcia (zlew/płyta) należące do odcinka (środek otworu w odcinku) — w układzie płyty elementu.
export function segmentCutoutHoles(el, seg) {
  const holes = Array.isArray(el && el.cutoutHoles) ? el.cutoutHoles : [];
  if (!seg) return [];
  return holes.filter((h) => h && Number.isFinite(Number(h.x)) && Number.isFinite(Number(h.y)) && pointInPoly(Number(h.x), Number(h.y), seg.poly));
}

// Punkt świata → układ płyty elementu (el.transform: pozycja + obrót XYZ). x,y = płaszczyzna płyty.
export function plateLocalPoint(el, wx, wy, wz) {
  const t = (el && el.transform) || {};
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Number(t.rx) || 0, Number(t.ry) || 0, Number(t.rz) || 0, 'XYZ')).invert();
  const v = new THREE.Vector3((Number(wx) || 0) - (Number(t.x) || 0), (Number(wy) || 0) - (Number(t.y) || 0), (Number(wz) || 0) - (Number(t.z) || 0));
  v.applyQuaternion(q);
  return { x: v.x, y: v.y, z: v.z };
}
