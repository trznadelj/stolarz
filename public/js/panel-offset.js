// S359: Offset obrysu płyty (F) + gotowe kształty płyt (trójkąt / trapez pod skos / narożnik wycięty).
// Czysta logika (bez THREE/DOM) - używana przez interaction.js (narzędzie Offset) i panel-add.js (dialog „Nowa płyta”).
import { normalizePolygon, polygonArea, polygonBBox, polygonToLocal, roundPoint, MIN_POLY_POINTS } from './pencil-pushpull.js';

export const SNAP_STEP = 10; // mm - domyślny snap odległości offsetu
export const FINE_STEP = 1; // mm - z Alt (precyzyjnie)
export const MIN_OFFSET_SIZE = 10; // mm - minimalny bok płyty po offsecie (taka sama zasada jak MIN_RECT)
export const MITER_LIMIT = 8; // maks. długość załamania (miter) względem |offset|

function r1(v) { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0; }
function numOr(v, def) { const n = Number(v); return Number.isFinite(n) ? n : def; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// Obrys prostokąta w układzie lokalnym płyty (bbox środek = 0,0), CCW.
export function rectOutline(width, height) {
  const w = Math.max(0, numOr(width, 0)) / 2, h = Math.max(0, numOr(height, 0)) / 2;
  return [[-w, -h], [w, -h], [w, h], [-w, h]];
}

// Obrys płyty w układzie lokalnym: el.poly (jeśli jest) albo prostokąt width x height.
export function panelOutline(el) {
  if (el && Array.isArray(el.poly) && el.poly.length >= MIN_POLY_POINTS) {
    return { kind: 'poly', points: el.poly.map((p) => [numOr(p && p[0], 0), numOr(p && p[1], 0)]) };
  }
  return { kind: 'rect', points: rectOutline(el && el.width, el && el.height) };
}

// Prostokąt: offset zmienia tylko szerokość/wysokość (rosną o 2*offset), środek bez zmian.
export function offsetRect(width, height, dist) {
  const d = numOr(dist, 0);
  const w0 = numOr(width, 0), h0 = numOr(height, 0);
  const w = r1(w0 + 2 * d), h = r1(h0 + 2 * d);
  if (!(w >= MIN_OFFSET_SIZE) || !(h >= MIN_OFFSET_SIZE)) {
    return { ok: false, reason: 'tooSmall', width: w, height: h };
  }
  return { ok: true, reason: null, width: w, height: h };
}

function perimeter(pts) {
  let p = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    p += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return p;
}

function areaCentroid(pts) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const cr = p[0] * q[1] - q[0] * p[1];
    a += cr; cx += (p[0] + q[0]) * cr; cy += (p[1] + q[1]) * cr;
  }
  a /= 2;
  if (Math.abs(a) < 1e-9) {
    let sx = 0, sy = 0;
    pts.forEach((p) => { sx += p[0]; sy += p[1]; });
    return { x: sx / pts.length, y: sy / pts.length, area: 0 };
  }
  return { x: cx / (6 * a), y: cy / (6 * a), area: a };
}

function packOffset(norm, pts, d, method) {
  const n2 = normalizePolygon(pts);
  if (!n2.ok) return { ok: false, reason: n2.reason, method };
  return {
    ok: true, reason: null, method,
    points: n2.points, area: n2.area, width: n2.width, height: n2.height,
    bbox: n2.bbox, center: n2.center, distance: d
  };
}

// Fallback: skalowanie obrysu od centroidu (gdy równoległy offset się załamie).
// Skala z przybliżonej zmiany pola: A' = A + P*d, więc s = sqrt((A + P*d) / A).
export function offsetPolygonScaled(points, dist) {
  const norm = normalizePolygon(points);
  if (!norm.ok) return { ok: false, reason: norm.reason, method: 'scale' };
  const d = numOr(dist, 0);
  const pts = norm.points;
  const c = areaCentroid(pts);
  const A = Math.abs(c.area) || norm.area;
  const P = perimeter(pts);
  if (!(A > 0)) return { ok: false, reason: 'tooSmall', method: 'scale' };
  const target = A + P * d;
  if (!(target > 0)) return { ok: false, reason: 'tooSmall', method: 'scale' };
  const s = Math.sqrt(target / A);
  if (!(s > 0.02)) return { ok: false, reason: 'tooSmall', method: 'scale' };
  const scaled = pts.map((p) => [c.x + (p[0] - c.x) * s, c.y + (p[1] - c.y) * s]);
  return packOffset(norm, scaled, d, 'scale');
}

// Prawdziwy offset równoległy wielokąta: każda krawędź przesuwana o dist po normalnej zewnętrznej (dla CCW),
// nowe wierzchołki = przecięcia sąsiednich krawędzi. Gdy miter się załamie (krawędzie równoległe,
// za długi miter, wynik się przecina lub znika) -> fallback na skalowanie od centroidu.
// Zwraca { ok, points (CCW), method: 'miter'|'scale'|'none', area, width, height, bbox, center }.
export function offsetPolygon(points, dist) {
  const norm = normalizePolygon(points);
  if (!norm.ok) return { ok: false, reason: norm.reason, method: 'miter' };
  const d = numOr(dist, 0);
  if (Math.abs(d) < 1e-9) {
    return { ok: true, reason: null, method: 'none', points: norm.points, area: norm.area, width: norm.width, height: norm.height, bbox: norm.bbox, center: norm.center, distance: 0 };
  }
  const pts = norm.points;
  const n = pts.length;
  const lines = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dx, dy);
    if (L < 1e-9) continue;
    // normalna zewnętrzna dla CCW: (dy, -dx)/L
    const nx = dy / L, ny = -dx / L;
    lines.push({ ax: a[0] + nx * d, ay: a[1] + ny * d, dx, dy, nx, ny, L });
  }
  if (lines.length !== n) return offsetPolygonScaled(norm.points, d);
  const out = [];
  let broken = false;
  for (let i = 0; i < n && !broken; i++) {
    const prev = lines[(i - 1 + n) % n], cur = lines[i];
    const denom = prev.dx * cur.dy - prev.dy * cur.dx;
    const scale = prev.L * cur.L;
    if (Math.abs(denom) < 1e-9 * Math.max(1, scale)) { broken = true; break; }
    const t = ((cur.ax - prev.ax) * cur.dy - (cur.ay - prev.ay) * cur.dx) / denom;
    const x = prev.ax + prev.dx * t, y = prev.ay + prev.dy * t;
    if (!Number.isFinite(x) || !Number.isFinite(y)) { broken = true; break; }
    const miter = Math.hypot(x - pts[i][0], y - pts[i][1]);
    if (miter > MITER_LIMIT * Math.abs(d)) { broken = true; break; }
    out.push([x, y]);
  }
  // Odbicie/odwrócenie orientacji (offset do środka większy niż pół płyty) = obrys by zniknął -> fallback.
  if (!broken && polygonArea(out) <= 0) broken = true;
  // Krawędź nie może obrócić kierunku (inaczej offset "przeskoczył" na drugą stronę i kształt by zniknął).
  if (!broken) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ex = pts[j][0] - pts[i][0], ey = pts[j][1] - pts[i][1];
      const ox = out[j][0] - out[i][0], oy = out[j][1] - out[i][1];
      if (ex * ox + ey * oy <= 1e-9) { broken = true; break; }
    }
  }
  if (!broken) {
    const res = packOffset(norm, out, d, 'miter');
    if (res.ok) return res;
  }
  return offsetPolygonScaled(norm.points, d);
}

// Offset płyty (prostokąt lub poly) - wynik bez modyfikowania elementu.
// Dla poly zwraca nowe el.poly (bbox środek = 0,0) oraz shift = przesunięcie środka obrysu w starym układzie lokalnym
// (trzeba je dodać do transform pozycji, obrócone kwaternionem elementu, żeby kształt został w miejscu).
export function offsetPanel(el, dist) {
  if (!el || el.type !== 'panel') return { ok: false, reason: 'notPanel', distance: numOr(dist, 0) };
  const d = r1(numOr(dist, 0));
  if (el.poly && Array.isArray(el.poly) && el.poly.length >= MIN_POLY_POINTS) {
    const off = offsetPolygon(el.poly, d);
    if (!off.ok) return { ok: false, reason: off.reason, kind: 'poly', distance: d };
    const bb = polygonBBox(off.points);
    const local = polygonToLocal(off.points, { x: bb.cx, y: bb.cy });
    return {
      ok: true, reason: null, kind: 'poly', method: off.method, distance: d,
      width: bb.width, height: bb.height, poly: local, shift: { x: bb.cx, y: bb.cy }, area: off.area
    };
  }
  const r = offsetRect(el.width, el.height, d);
  if (!r.ok) return { ok: false, reason: r.reason, kind: 'rect', distance: d };
  return { ok: true, reason: null, kind: 'rect', method: 'rect', distance: d, width: r.width, height: r.height, poly: null, shift: { x: 0, y: 0 } };
}

// Obrót wektora przez kąty Eulera XYZ (ta sama konwencja co THREE.Euler(..., 'XYZ')).
export function rotateEulerXYZ(v, rx, ry, rz) {
  const x = numOr(v && v.x, 0), y = numOr(v && v.y, 0), z = numOr(v && v.z, 0);
  const ax = numOr(rx, 0), ay = numOr(ry, 0), az = numOr(rz, 0);
  const cz = Math.cos(az), sz = Math.sin(az);
  const x1 = x * cz - y * sz, y1 = x * sz + y * cz, z1 = z;
  const cy = Math.cos(ay), sy = Math.sin(ay);
  const x2 = x1 * cy + z1 * sy, y2 = y1, z2 = -x1 * sy + z1 * cy;
  const cx = Math.cos(ax), sx = Math.sin(ax);
  const y3 = y2 * cx - z2 * sx, z3 = y2 * sx + z2 * cx;
  return { x: x2, y: y3, z: z3 };
}

// Mutuje element (płyta prostokątna lub poly). Środek płyty bez zmian dla prostokąta;
// dla poly środek bboxa jest utrzymany przez korektę transform pozycji.
// Otwory/łączniki (confirmat/eccentric/through) mają własne współrzędne lokalne - nie są ruszane.
export function applyPanelOffset(el, dist) {
  const res = offsetPanel(el, dist);
  if (!res.ok) return res;
  el.width = res.width;
  el.height = res.height;
  if (res.kind === 'poly') {
    el.poly = res.poly.map((p) => [p[0], p[1]]);
    const sh = res.shift || { x: 0, y: 0 };
    if (Math.abs(sh.x) > 1e-6 || Math.abs(sh.y) > 1e-6) {
      const t = el.transform || (el.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
      const w = rotateEulerXYZ({ x: sh.x, y: sh.y, z: 0 }, t.rx, t.ry, t.rz);
      t.x = r1(numOr(t.x, 0) + w.x);
      t.y = r1(numOr(t.y, 0) + w.y);
      t.z = r1(numOr(t.z, 0) + w.z);
      el.transform = t;
    }
  }
  return res;
}

// Snap odległości do kroku (10 mm domyślnie, 1 mm z Alt). Zwraca 0,1 mm.
export function snapOffset(dist, step) {
  const d = numOr(dist, 0);
  const s = Number(step) > 0 ? Number(step) : SNAP_STEP;
  return r1(Math.round(d / s) * s);
}

// Czy punkt (układ lokalny) jest wewnątrz obrysu?
export function pointInPolygon(pt, points) {
  const x = numOr(pt && pt[0], 0), y = numOr(pt && pt[1], 0);
  let inside = false;
  const pts = Array.isArray(points) ? points : [];
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = numOr(pts[i][0], 0), yi = numOr(pts[i][1], 0);
    const xj = numOr(pts[j][0], 0), yj = numOr(pts[j][1], 0);
    const hit = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-12) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

function distToSegment(px, py, a, b) {
  const ax = a[0], ay = a[1], bx = b[0], by = b[1];
  const dx = bx - ax, dy = by - ay;
  const L2 = dx * dx + dy * dy;
  let t = L2 > 1e-12 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function distanceToOutline(pt, points) {
  const x = numOr(pt && pt[0], 0), y = numOr(pt && pt[1], 0);
  const pts = Array.isArray(points) ? points : [];
  if (pts.length < 2) return 0;
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = distToSegment(x, y, pts[i], pts[(i + 1) % pts.length]);
    if (d < best) best = d;
  }
  return best;
}

// Odległość ze znakiem od obrysu dla pozycji kursora (układ lokalny): na zewnątrz = +, do środka = -, ze snapem.
export function signedOffsetFromPoint(points, pt, step) {
  const pts = Array.isArray(points) ? points : [];
  if (pts.length < MIN_POLY_POINTS) return 0;
  const dist = distanceToOutline(pt, pts);
  const sign = pointInPolygon(pt, pts) ? -1 : 1;
  return snapOffset(sign * dist, step);
}

// Parsowanie wpisywanego offsetu (minus na początku, przecinek jako separator dziesiętny). Zwraca liczbę lub null.
export function parseOffsetInput(text) {
  const s = String(text == null ? '' : text).trim().replace(',', '.');
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? r1(n) : null;
}

// Klawisze wpisywania offsetu: cyfry, kropka/przecinek, minus tylko na początku, Backspace.
export function typedOffsetAppend(text, key) {
  const cur = String(text || '');
  const k = String(key || '');
  if (k === ',') return typedOffsetAppend(cur, '.');
  if (k === '.') {
    if (cur.indexOf('.') >= 0) return cur;
    return (cur === '' || cur === '-') ? cur + '0.' : cur + '.';
  }
  if (k === '-') return cur === '' ? '-' : cur;
  if (/^[0-9]$/.test(k)) return cur + k;
  return cur;
}

export function typedOffsetBackspace(text) {
  return String(text || '').slice(0, -1);
}

// ---------- Gotowe kształty płyt (dialog „Nowa płyta”) ----------
export const SHAPE_KINDS = ['rect', 'triangle', 'trapez', 'corner'];
export const SHAPE_DEFAULTS = {
  rect: { width: 600, height: 400 },
  triangle: { width: 600, height: 400 },
  trapez: { bottom: 600, top: 400, height: 400 },
  corner: { width: 600, height: 400, cutX: 150, cutY: 150 }
};

export function normalizeShapeKind(kind) {
  const k = String(kind || '').toLowerCase();
  return SHAPE_KINDS.indexOf(k) >= 0 ? k : 'rect';
}

// Buduje obrys płyty wg wybranego kształtu. Zwraca { ok, shape, poly (lokalne, bbox środek=0,0; null dla prostokąta), width, height, area, reason }.
// Wymiary są przycinane do sensownych zakresów (20..6000 mm), a cięcia narożnika muszą być mniejsze od boków.
export function buildShapePoly(shape, raw) {
  const kind = normalizeShapeKind(shape);
  const def = SHAPE_DEFAULTS[kind];
  const d = raw || {};
  const wDef = kind === 'trapez' ? def.bottom : def.width;
  const w = r1(clamp(numOr(d.width, wDef), 20, 6000));
  const h = r1(clamp(numOr(d.height, def.height), 20, 6000));
  if (kind === 'rect') return { ok: true, reason: null, shape: 'rect', poly: null, width: w, height: h, area: w * h };
  let pts;
  if (kind === 'triangle') {
    pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [0, h / 2]];
  } else if (kind === 'trapez') {
    const bottom = w;
    const top = r1(clamp(numOr(d.top, def.top), 20, bottom));
    pts = [[-bottom / 2, -h / 2], [bottom / 2, -h / 2], [top / 2, h / 2], [-top / 2, h / 2]];
  } else {
    // narożnik wycięty: prostokąt w x h ze ściętym prawym górnym narożnikiem (cięcie cutX w poziomie, cutY w pionie)
    const cutX = r1(clamp(numOr(d.cutX, def.cutX), 1, Math.max(1, w - 10)));
    const cutY = r1(clamp(numOr(d.cutY, def.cutY), 1, Math.max(1, h - 10)));
    pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2 - cutY], [w / 2 - cutX, h / 2], [-w / 2, h / 2]];
  }
  const norm = normalizePolygon(pts);
  if (!norm.ok) return { ok: false, reason: norm.reason, shape: kind };
  const bb = norm.bbox;
  const local = polygonToLocal(norm.points, norm.center);
  return { ok: true, reason: null, shape: kind, poly: local, width: bb.width, height: bb.height, area: norm.area };
}

// Opis pól formularza dla kształtu (dialog „Nowa płyta”): które pola są widoczne i jakie mają etykiety (i18n).
export function shapeFields(kind) {
  const k = normalizeShapeKind(kind);
  return {
    rect: { width: true, height: true, top: false, cutX: false, cutY: false, labels: { width: 'p.width', height: 'p.height' } },
    triangle: { width: true, height: true, top: false, cutX: false, cutY: false, labels: { width: 'shape.base', height: 'p.height' } },
    trapez: { width: true, height: true, top: true, cutX: false, cutY: false, labels: { width: 'shape.bottom', height: 'p.height' } },
    corner: { width: true, height: true, top: false, cutX: true, cutY: true, labels: { width: 'p.width', height: 'p.height' } }
  }[k];
}

// Podgląd kształtu (punkty obrysu, lokalne) - do rysowania w SVG w dialogu.
export function shapePreviewPoints(shape, dims) {
  const built = buildShapePoly(shape, dims);
  if (!built.ok) return { ok: false, reason: built.reason };
  return { ok: true, shape: built.shape, points: built.poly || rectOutline(built.width, built.height), width: built.width, height: built.height };
}

// S361: pionowy zakres bryły płyty w świecie (dół/góra) — uwzględnia obrót i grubość.
export function panelWorldYRange(el) {
  if (!el || !el.transform) return null;
  const t = el.transform;
  const o = panelOutline(el);
  const th = Number(el.thickness != null ? el.thickness : (el.depth != null ? el.depth : 18)) || 0;
  const hz = th / 2;
  let minY = Infinity, maxY = -Infinity;
  o.points.forEach((p) => {
    [-hz, hz].forEach((z) => {
      const w = rotateEulerXYZ({ x: p[0], y: p[1], z }, t.rx || 0, t.ry || 0, t.rz || 0);
      const y = (Number(t.y) || 0) + w.y;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    });
  });
  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) return null;
  return { minY, maxY, height: maxY - minY };
}

// S361: płyta stojąca na podłodze (dół ~ y=0) po offsecie dalej stoi na podłodze:
// rośnie/skurcza się w górę zamiast wchodzić w podłogę (to dawało fałszywe outOfRoom/czerwone colliding).
export function anchorPanelOnFloor(el, floorMinY) {
  if (!el || !el.transform) return 0;
  const ref = Number(floorMinY);
  if (!Number.isFinite(ref) || Math.abs(ref) > 1) return 0;
  const r = panelWorldYRange(el);
  if (!r) return 0;
  const lift = ref - r.minY;
  if (Math.abs(lift) < 0.05) return 0;
  el.transform.y = r1((Number(el.transform.y) || 0) + lift);
  return r1(lift);
}

// S361: applyPanelOffset + zachowanie podparcia na podłodze (dla narzędzia F).
export function applyPanelOffsetGrounded(el, dist) {
  const before = panelWorldYRange(el);
  const res = applyPanelOffset(el, dist);
  if (!res.ok) return res;
  res.floorLift = before ? anchorPanelOnFloor(el, before.minY) : 0;
  return res;
}
