// S593: płyty wielokątne — model konturu (el.poly = [[x,y],...] mm, lokalnie, środek bbox = 0,0),
// edycja wierzchołków, zaokrąglanie narożników (el.polyRadii[idx] = promień mm), ekspansja łuków do poligonu.

export const POLY_SNAP = 10;       // snap przeciągania wierzchołka [mm]
export const POLY_TOUCH_PX = 44;   // minimalny uchwyt dotykowy [px]
export const POLY_MIN_VERTS = 3;

export function polyValid(poly) { return Array.isArray(poly) && poly.length >= POLY_MIN_VERTS && poly.every((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1]))); }
export function roundMm(v) { return Math.round((Number(v) || 0) * 10) / 10; }
export function snapMm(v, step) { const s = Math.max(1, Number(step) || POLY_SNAP); return Math.round((Number(v) || 0) / s) * s; }

export function polyBBox(poly) {
  const pts = Array.isArray(poly) ? poly : [];
  if (!pts.length) return { minX: 0, maxX: 0, minY: 0, maxY: 0, w: 0, h: 0, cx: 0, cy: 0 };
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) { const x = Number(p[0]) || 0, y = Number(p[1]) || 0; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

export function polyArea(poly) {
  let a = 0; const pts = Array.isArray(poly) ? poly : [];
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += (Number(p[0]) || 0) * (Number(q[1]) || 0) - (Number(q[0]) || 0) * (Number(p[1]) || 0); }
  return Math.abs(a) / 2;
}

// Normalizuje kontur: środek bbox → (0,0), zaokrąglone mm, CCW. Zwraca { poly, radii, bbox, shift }.
export function normalizePoly(poly, radii) {
  let pts = (Array.isArray(poly) ? poly : []).map((p) => [roundMm(p[0]), roundMm(p[1])]);
  let rad = (Array.isArray(radii) ? radii : []).map((r) => Math.max(0, roundMm(r)));
  while (rad.length < pts.length) rad.push(0);
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }
  if (area < 0) { pts = pts.slice().reverse(); rad = rad.slice().reverse(); }
  const bb = polyBBox(pts);
  const out = pts.map((p) => [roundMm(p[0] - bb.cx), roundMm(p[1] - bb.cy)]);
  return { poly: out, radii: rad.slice(0, out.length), bbox: bb, shift: { x: bb.cx, y: bb.cy } };
}

export function rectPolyPoints(width, height) {
  const w = Math.max(10, Number(width) || 0), h = Math.max(10, Number(height) || 0);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
}

// Przesuwa wierzchołek z snapem do siatki 10 mm. Zwraca nową tablicę punktów.
export function moveVertex(poly, idx, x, y, snap) {
  if (!Array.isArray(poly) || idx < 0 || idx >= poly.length) return poly;
  const s = snap == null ? POLY_SNAP : snap;
  const out = poly.map((p) => [Number(p[0]) || 0, Number(p[1]) || 0]);
  out[idx] = [s > 0 ? snapMm(x, s) : roundMm(x), s > 0 ? snapMm(y, s) : roundMm(y)];
  return out;
}

// Wstawia wierzchołek na krawędzi (idx → idx+1) w punkcie najbliższym (x,y) (rzut na odcinek).
export function insertVertex(poly, edgeIdx, x, y) {
  if (!Array.isArray(poly) || poly.length < 2) return { poly, radii: [], index: -1 };
  const n = poly.length, i = ((Math.round(Number(edgeIdx) || 0) % n) + n) % n, j = (i + 1) % n;
  const ax = Number(poly[i][0]) || 0, ay = Number(poly[i][1]) || 0, bx = Number(poly[j][0]) || 0, by = Number(poly[j][1]) || 0;
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
  let t = ((Number(x) || 0) - ax) * dx + ((Number(y) || 0) - ay) * dy; t = Math.max(0.05, Math.min(0.95, t / len2));
  const px = snapMm(ax + dx * t, POLY_SNAP), py = snapMm(ay + dy * t, POLY_SNAP);
  const out = poly.map((p) => [Number(p[0]) || 0, Number(p[1]) || 0]);
  out.splice(i + 1, 0, [px, py]);
  return { poly: out, index: i + 1, edge: i, point: [px, py] };
}

// Wstawia wierzchołek w połowie krawędzi (przycisk „+ wierzchołek").
export function insertMidVertex(poly, edgeIdx) {
  const n = Array.isArray(poly) ? poly.length : 0; if (n < 2) return { poly, radii: [], index: -1 };
  const i = ((Math.round(Number(edgeIdx) || 0) % n) + n) % n, j = (i + 1) % n;
  const px = (Number(poly[i][0]) + Number(poly[j][0])) / 2, py = (Number(poly[i][1]) + Number(poly[j][1])) / 2;
  const out = poly.map((p) => [Number(p[0]) || 0, Number(p[1]) || 0]);
  out.splice(i + 1, 0, [roundMm(px), roundMm(py)]);
  return { poly: out, index: i + 1, edge: i };
}

// Usuwa wierzchołek (min. 3). Zwraca { poly, radii, index } lub null gdy nie można.
export function deleteVertex(poly, radii, idx) {
  if (!Array.isArray(poly) || poly.length <= POLY_MIN_VERTS || idx < 0 || idx >= poly.length) return null;
  const rad = Array.isArray(radii) ? radii.slice() : [];
  while (rad.length < poly.length) rad.push(0);
  const out = poly.map((p) => [Number(p[0]) || 0, Number(p[1]) || 0]);
  out.splice(idx, 1); rad.splice(idx, 1);
  return { poly: out, radii: rad, index: Math.min(idx, out.length - 1) };
}

// Najbliższa krawędź konturu do punktu (x,y) — do dwukliku „dodaj wierzchołek".
export function nearestEdge(poly, x, y) {
  if (!Array.isArray(poly) || poly.length < 2) return null;
  const n = poly.length; let best = null, bd = Infinity;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = poly[i][0], ay = poly[i][1], bx = poly[j][0], by = poly[j][1];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
    let t = ((x - ax) * dx + (y - ay) * dy) / len2; t = Math.max(0, Math.min(1, t));
    const px = ax + dx * t, py = ay + dy * t, d = Math.hypot(x - px, y - py);
    if (d < bd) { bd = d; best = { edge: i, dist: d, t, x: px, y: py }; }
  }
  return best;
}

// Promień zaokrąglenia narożnika ograniczony długością sąsiednich krawędzi (max 45% krótszej).
export function clampCornerRadius(poly, idx, r) {
  const n = Array.isArray(poly) ? poly.length : 0;
  if (n < 3 || idx < 0 || idx >= n) return 0;
  const p = poly[idx], a = poly[(idx - 1 + n) % n], b = poly[(idx + 1) % n];
  const la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(p[0] - b[0], p[1] - b[1]);
  return Math.max(0, Math.min(Number(r) || 0, 0.45 * Math.min(la, lb)));
}

// Ekspansja łuków: kontur z zaokrąglonymi narożnikami (polyRadii) → poligon punktów (do geometrii 3D/DXF/cut).
export function contourPoints(poly, radii) {
  if (!polyValid(poly)) return Array.isArray(poly) ? poly.map((p) => [Number(p[0]) || 0, Number(p[1]) || 0]) : [];
  const rad = Array.isArray(radii) ? radii : [];
  if (!rad.some((r) => Number(r) > 0.01)) return poly.map((p) => [Number(p[0]) || 0, Number(p[1]) || 0]);
  const n = poly.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = poly[i], a = poly[(i - 1 + n) % n], b = poly[(i + 1) % n];
    const r = clampCornerRadius(poly, i, rad[i] || 0);
    if (!(r > 0.01)) { out.push([p[0], p[1]]); continue; }
    const v1x = a[0] - p[0], v1y = a[1] - p[1], v2x = b[0] - p[0], v2y = b[1] - p[1];
    const l1 = Math.hypot(v1x, v1y) || 1, l2 = Math.hypot(v2x, v2y) || 1;
    const u1x = v1x / l1, u1y = v1y / l1, u2x = v2x / l2, u2y = v2y / l2;
    const dot = Math.max(-1, Math.min(1, u1x * u2x + u1y * u2y));
    const ang = Math.acos(dot); // kąt między ramionami
    const half = ang / 2;
    if (half < 1e-3 || Math.abs(Math.PI - ang) < 1e-3) { out.push([p[0], p[1]]); continue; }
    const tanHalf = Math.tan(half);
    let dist = r / Math.max(1e-4, tanHalf);
    dist = Math.min(dist, 0.49 * l1, 0.49 * l2);
    const rr = dist * tanHalf;
    const s1 = [p[0] + u1x * dist, p[1] + u1y * dist], s2 = [p[0] + u2x * dist, p[1] + u2y * dist];
    // środek łuku: wzdłuż dwusiecznej w odległości rr / sin(half) od narożnika
    const bx = u1x + u2x, by = u1y + u2y, bl = Math.hypot(bx, by) || 1;
    const cd = rr / Math.max(1e-4, Math.sin(half));
    const cx = p[0] + (bx / bl) * cd, cy = p[1] + (by / bl) * cd;
    const a1 = Math.atan2(s1[1] - cy, s1[0] - cx), a2 = Math.atan2(s2[1] - cy, s2[0] - cx);
    let da = a2 - a1; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    const steps = Math.max(2, Math.min(24, Math.ceil(Math.abs(da) / (Math.PI / 16))));
    for (let k = 0; k <= steps; k++) { const aa = a1 + da * (k / steps); out.push([roundMm(cx + Math.cos(aa) * rr), roundMm(cy + Math.sin(aa) * rr)]); }
  }
  return out;
}

export function contoursEqual(a, b, eps) { const e = eps == null ? 0.01 : eps; if (!a || !b || a.length !== b.length) return false; return a.every((p, i) => Math.abs(p[0] - b[i][0]) <= e && Math.abs(p[1] - b[i][1]) <= e); }
