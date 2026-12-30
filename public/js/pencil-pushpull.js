// S341: Ołówek + push/pull (jak w SketchUpie) - czysta logika bez DOM i three.js.
// Prostokąt rysowany na powierzchni płyty/ściany daje podgląd nowej płyty (bryła),
// przeciągnięcie w głąb (wzdłuż normalnej) lub wpisanie grubości + Enter ustawia grubość,
// a wpisanie W×H + Enter w trakcie rysowania ustawia wymiary prostokąta.
import { getStorage } from './storage.js';

export const DEFAULT_THICKNESS = 18;
export const MIN_THICKNESS = 1;
export const MAX_THICKNESS = 100;
export const MIN_RECT = 10; // minimalny bok prostokąta (mm) - mniejsze przypadkowe kliknięcia są odrzucane
export const THICKNESS_AXIS_MM = 100; // wektor na ekranie: normalna * 100 mm (do przeliczania przeciągania)
export const MIN_AXIS_PX = 3; // gdy normalna jest na ekranie krótsza - fallback na pionowy ruch myszy
export const FALLBACK_MM_PER_PX = 0.5;
export const STORAGE_KEY = 'stolarz.pencil.thickness';

function r1(v) { return Math.round((Number(v) || 0) * 10) / 10; }

// Grubość płyty: liczba skończona, przycięta do [MIN_THICKNESS, MAX_THICKNESS], 1 miejsce po przecinku.
export function clampThickness(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return DEFAULT_THICKNESS;
  return r1(Math.max(MIN_THICKNESS, Math.min(MAX_THICKNESS, n)));
}

// "25", "22.5", "22,5" -> grubość; puste / ujemne / nieliczbowe -> null (Enter nic nie zmienia).
export function parseThickness(text) {
  const s = String(text == null ? '' : text).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = parseFloat(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  return clampThickness(n);
}

// "600x400", "600×400", "600 X 400", "600*400", "600 400" -> { w, h }; pojedyncza liczba -> kwadrat { w:n, h:n }.
// Przelicznik: przecinek = separator dziesiętny ("600,5x400").
export function parseDims(text) {
  const raw = String(text == null ? '' : text).trim().toLowerCase();
  if (!raw) return null;
  if (/^[x×*]|[x×*]$/.test(raw)) return null; // separator na początku/końcu = niepełny wpis
  const parts = raw.split(/\s*[x×*]\s*|\s+/).filter((p) => p.length > 0);
  if (!parts.length || parts.length > 2) return null;
  const nums = parts.map((p) => {
    const t = p.replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(t)) return null;
    const n = parseFloat(t);
    return Number.isFinite(n) && n > 0 ? r1(n) : null;
  });
  if (nums.some((n) => n == null)) return null;
  return nums.length === 1 ? { w: nums[0], h: nums[0] } : { w: nums[0], h: nums[1] };
}

// Czy prostokąt nadaje się na płytę (oba boki >= MIN_RECT).
export function validRect(w, h) {
  const a = Number(w), b = Number(h);
  return Number.isFinite(a) && Number.isFinite(b) && a >= MIN_RECT && b >= MIN_RECT;
}

// Wpisywane W×H zachowuje kierunek, w którym użytkownik ciągnął prostokąt (znak du/dv); zero -> dodatni.
export function applyTypedDims(du, dv, dims) {
  const sw = du < 0 ? -1 : 1, sh = dv < 0 ? -1 : 1;
  return { du: sw * dims.w, dv: sh * dims.h };
}

// Przeciąganie w głąb (push/pull): ruch ekranu (dx,dy) rzutowany na ekranowy kierunek normalnej.
// axis = wektor na ekranie odpowiadający normalnej * THICKNESS_AXIS_MM. Zwraca nową grubość.
export function dragThickness(startThickness, dxPx, dyPx, axisPxX, axisPxY) {
  const start = clampThickness(startThickness);
  const ax = Number(axisPxX) || 0, ay = Number(axisPxY) || 0;
  const dx = Number(dxPx) || 0, dy = Number(dyPx) || 0;
  const len2 = ax * ax + ay * ay;
  if (len2 < MIN_AXIS_PX * MIN_AXIS_PX) {
    // Normalna patrzy w kamerę (krótki rzut): ciągnięcie w górę zwiększa grubość.
    return clampThickness(start - dy * FALLBACK_MM_PER_PX);
  }
  const delta = ((dx * ax + dy * ay) / len2) * THICKNESS_AXIS_MM;
  return clampThickness(start + delta);
}

// Geometria nowej płyty: środek prostokąta na płaszczyźnie (center) i środek bryły (position).
// Płyta rośnie od powierzchni wzdłuż normalnej (position = center + normal * thickness / 2).
export function extrudePlacement(spec) {
  const s = spec || {};
  const start = s.start || { x: 0, y: 0, z: 0 };
  const u = s.u || { x: 1, y: 0, z: 0 };
  const v = s.v || { x: 0, y: 1, z: 0 };
  const normal = s.normal || { x: 0, y: 0, z: 1 };
  const du = Number(s.du) || 0, dv = Number(s.dv) || 0;
  const t = clampThickness(s.thickness);
  const center = {
    x: start.x + u.x * du / 2 + v.x * dv / 2,
    y: start.y + u.y * du / 2 + v.y * dv / 2,
    z: start.z + u.z * du / 2 + v.z * dv / 2
  };
  return {
    width: r1(Math.abs(du)), height: r1(Math.abs(dv)), thickness: t,
    center,
    position: {
      x: center.x + normal.x * t / 2,
      y: center.y + normal.y * t / 2,
      z: center.z + normal.z * t / 2
    }
  };
}

// Ostatnio użyta grubość (localStorage; brak/śmieci -> 18 mm).
export function loadLastThickness(storage) {
  const s = getStorage(storage);
  if (!s) return DEFAULT_THICKNESS;
  try {
    const v = parseThickness(s.getItem(STORAGE_KEY));
    return v == null ? DEFAULT_THICKNESS : v;
  } catch (e) { return DEFAULT_THICKNESS; }
}

export function saveLastThickness(thickness, storage) {
  const v = clampThickness(thickness);
  const s = getStorage(storage);
  if (s) { try { s.setItem(STORAGE_KEY, String(v)); } catch (e) { /* brak miejsca / tryb prywatny */ } }
  return v;
}

// Wpisany tekst (type-to-set): cyfry, kropka/przecinek (raz na liczbę), w fazie prostokąta separator W×H.
// phase: 'rect' | 'extrude'. Zwraca nowy tekst (bez zmian, gdy znak nie należy do wpisywania).
export function typedAppend(text, key, phase) {
  const cur = String(text == null ? '' : text);
  if (/^[0-9]$/.test(key)) return cur + key;
  if (key === '.' || key === ',') {
    const tail = cur.split(/[x×*<]/).pop();
    if (tail.indexOf('.') >= 0 || tail.indexOf(',') >= 0) return cur;
    return cur + '.';
  }
  // S360: w trybie wielokąta wpisujemy długość i kąt: "300" albo "300<30".
  if (phase === 'poly' && key === '<') {
    if (!/^[0-9]+([.,][0-9]*)?$/.test(cur)) return cur;
    return cur + '<';
  }
  if (phase === 'rect' && /^[xX×*]$/.test(key)) {
    if (!cur || /[x×*]$/.test(cur)) return cur;
    return cur + '×';
  }
  return cur;
}

export function typedBackspace(text) {
  return String(text == null ? '' : text).slice(0, -1);
}

// ===== S357: Ołówek — dowolny wielokąt (trójkąt, trapez, dowolny kształt) → nowa płyta =====
export const MIN_POLY_POINTS = 3;
export const MAX_POLY_POINTS = 64;
export const MIN_POLY_AREA = 100; // mm² - mniejsze kształty (np. przypadkowe 3 kliknięcia obok siebie) odrzucane
export const POLY_CLOSE_PX = 12; // promień (px) kliknięcia w pierwszy punkt, które zamyka wielokąt
export const MIN_POINT_DIST = 0.1; // mm - punkty bliższe sobie (po zaokrągleniu 0,1 mm) są scalane
export const STORAGE_KEY_MODE = 'stolarz.pencil.mode';
export const PENCIL_MODES = ['rect', 'poly'];

// Punkt [x, y] zaokrąglony do 0,1 mm.
export function roundPoint(pt) {
  return [r1(pt && pt[0]), r1(pt && pt[1])];
}

// Punkty wielokąta: zaokrąglenie do 0,1 mm, usunięcie kolejnych duplikatów i powtórzonego punktu zamknięcia.
export function cleanPolygonPoints(points) {
  const out = [];
  const src = Array.isArray(points) ? points : [];
  for (const raw of src) {
    if (!raw || raw.length < 2) continue;
    const x = Number(raw[0]), y = Number(raw[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const p = [r1(x), r1(y)];
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev[0] - p[0]) < MIN_POINT_DIST && Math.abs(prev[1] - p[1]) < MIN_POINT_DIST) continue;
    out.push(p);
  }
  // powtórzony pierwszy punkt na końcu (kliknięcie punktu startowego) nie jest osobnym wierzchołkiem
  while (out.length > 1) {
    const a = out[0], b = out[out.length - 1];
    if (Math.abs(a[0] - b[0]) < MIN_POINT_DIST && Math.abs(a[1] - b[1]) < MIN_POINT_DIST) out.pop(); else break;
  }
  return out;
}

// Pole ze znakiem (wzór sznurowy / shoelace); > 0 dla orientacji CCW w układzie (u, v).
export function polygonArea(points) {
  const pts = Array.isArray(points) ? points : [];
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i] || [], b = pts[(i + 1) % pts.length] || [];
    s += (Number(a[0]) || 0) * (Number(b[1]) || 0) - (Number(b[0]) || 0) * (Number(a[1]) || 0);
  }
  return s / 2;
}

// Prostokąt otaczający (bbox) i jego środek — w układzie płaszczyzny rysowania.
export function polygonBBox(points) {
  const pts = Array.isArray(points) ? points : [];
  if (!pts.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, cx: 0, cy: 0 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  pts.forEach((p) => {
    const x = Number(p && p[0]) || 0, y = Number(p && p[1]) || 0;
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  });
  return { minX, minY, maxX, maxY, width: r1(maxX - minX), height: r1(maxY - minY), cx: r1((minX + maxX) / 2), cy: r1((minY + maxY) / 2) };
}

function cross3(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
function onSeg(a, b, c) {
  return c[0] >= Math.min(a[0], b[0]) - 1e-9 && c[0] <= Math.max(a[0], b[0]) + 1e-9 &&
    c[1] >= Math.min(a[1], b[1]) - 1e-9 && c[1] <= Math.max(a[1], b[1]) + 1e-9;
}

// Czy odcinki a-b i c-d się przecinają (także dotykają końcem lub nakładają się).
export function segmentsCross(a, b, c, d) {
  const EPS = 1e-9;
  const d1 = cross3(a, b, c), d2 = cross3(a, b, d), d3 = cross3(c, d, a), d4 = cross3(c, d, b);
  if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) return true;
  if (Math.abs(d1) <= EPS && onSeg(a, b, c)) return true;
  if (Math.abs(d2) <= EPS && onSeg(a, b, d)) return true;
  if (Math.abs(d3) <= EPS && onSeg(c, d, a)) return true;
  if (Math.abs(d4) <= EPS && onSeg(c, d, b)) return true;
  return false;
}

// Samoprzecięcia obrysu (krawędzie niesąsiednie; sąsiednie dzielą wierzchołek).
export function isSelfIntersecting(points) {
  const pts = Array.isArray(points) ? points : [];
  const n = pts.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      const c = pts[j], d = pts[(j + 1) % n];
      if (segmentsCross(a, b, c, d)) return true;
    }
  }
  return false;
}

// Walidacja i normalizacja obrysu wielokąta (punkty w układzie płaszczyzny rysowania, mm).
// Zwraca { ok, reason, points (CCW, po clean), area, width, height, bbox, center }.
// reason: 'tooFew' | 'tooMany' | 'selfIntersect' | 'tooSmall'.
export function normalizePolygon(points) {
  const pts = cleanPolygonPoints(points);
  const bb = polygonBBox(pts);
  if (pts.length < MIN_POLY_POINTS) return { ok: false, reason: 'tooFew', points: pts, area: 0, width: 0, height: 0, bbox: bb, center: { x: bb.cx, y: bb.cy } };
  if (pts.length > MAX_POLY_POINTS) return { ok: false, reason: 'tooMany', points: pts, area: 0, width: 0, height: 0, bbox: bb, center: { x: bb.cx, y: bb.cy } };
  const signed = polygonArea(pts);
  const area = Math.abs(signed);
  const base = { area: r1(area), width: bb.width, height: bb.height, bbox: bb, center: { x: bb.cx, y: bb.cy } };
  if (isSelfIntersecting(pts)) return Object.assign({ ok: false, reason: 'selfIntersect', points: pts }, base);
  if (area < MIN_POLY_AREA) return Object.assign({ ok: false, reason: 'tooSmall', points: pts }, base);
  const ccw = signed < 0 ? pts.slice().reverse() : pts; // spójna orientacja → normalna ekstruzji
  return Object.assign({ ok: true, reason: null, points: ccw }, base);
}

// Punkty w układzie lokalnym płyty (środek bbox = 0,0) — format el.poly dla scene-geometry.polyPanelGeometry.
export function polygonToLocal(points, center) {
  const cx = Number(center && center.x) || 0, cy = Number(center && center.y) || 0;
  return (Array.isArray(points) ? points : []).map((p) => [r1((Number(p[0]) || 0) - cx), r1((Number(p[1]) || 0) - cy)]);
}

// Czy obrys ma już min. 3 punkty (można go zamknąć)?
export function canClosePolygon(points) {
  return cleanPolygonPoints(points).length >= MIN_POLY_POINTS;
}

// Czy kliknięcie w punkt (mm, układ płaszczyzny) trafia w pierwszy punkt i zamyka wielokąt?
// points: [[x,y],...] w mm; tol w mm (w interakcji: worldPerPixel * POLY_CLOSE_PX).
export function shouldClosePolygon(points, point, tol) {
  const pts = Array.isArray(points) ? points : [];
  if (cleanPolygonPoints(pts).length < MIN_POLY_POINTS) return false;
  const px = Array.isArray(point) ? (Number(point[0]) || 0) : (Number(point && point.x) || 0);
  const py = Array.isArray(point) ? (Number(point[1]) || 0) : (Number(point && point.y) || 0);
  const first = pts[0];
  const t = Number.isFinite(Number(tol)) ? Math.max(0, Number(tol)) : 0;
  return Math.hypot(px - first[0], py - first[1]) <= t;
}

// Umiejscowienie nowej płyty o wielokątnym obrysie:
// origin = światowy punkt odpowiadający (0,0) układu płaszczyzny, points = [[x,y],...] w tym układzie (mm).
// Zwraca { ok, width, height (bbox), thickness, area, local (el.poly, środek bbox = 0,0), center, position }.
// position = center + normal * thickness / 2 (płyta rośnie od powierzchni wzdłuż normalnej, jak prostokąt).
export function extrudePolyPlacement(spec) {
  const s = spec || {};
  const origin = s.origin || { x: 0, y: 0, z: 0 };
  const u = s.u || { x: 1, y: 0, z: 0 };
  const v = s.v || { x: 0, y: 1, z: 0 };
  const normal = s.normal || { x: 0, y: 0, z: 1 };
  const t = clampThickness(s.thickness);
  const norm = normalizePolygon(s.points);
  if (!norm.ok) return { ok: false, reason: norm.reason, thickness: t };
  const local = polygonToLocal(norm.points, norm.center);
  const cx = norm.center.x, cy = norm.center.y;
  const center = {
    x: r1(origin.x + u.x * cx + v.x * cy),
    y: r1(origin.y + u.y * cx + v.y * cy),
    z: r1(origin.z + u.z * cx + v.z * cy)
  };
  return {
    ok: true, reason: null,
    width: norm.width, height: norm.height, thickness: t, area: norm.area,
    local, center,
    position: {
      x: r1(center.x + normal.x * t / 2),
      y: r1(center.y + normal.y * t / 2),
      z: r1(center.z + normal.z * t / 2)
    }
  };
}

// Tryb Ołówka: 'rect' (prostokąt) | 'poly' (wielokąt) — zapamiętany w localStorage.
export function normalizePencilMode(mode) { return mode === 'poly' ? 'poly' : 'rect'; }

export function loadLastMode(storage) {
  const s = getStorage(storage);
  if (!s) return 'rect';
  try { return normalizePencilMode(s.getItem(STORAGE_KEY_MODE)); } catch (e) { return 'rect'; }
}

export function saveLastMode(mode, storage) {
  const m = normalizePencilMode(mode);
  const s = getStorage(storage);
  if (s) { try { s.setItem(STORAGE_KEY_MODE, m); } catch (e) { /* brak miejsca / tryb prywatny */ } }
  return m;
}

// ===== S360: Ołówek — wpisywanie długości/kąta przy rysowaniu wielokąta (jak Linia w SketchUpie) =====
// Format: "300" — następny punkt 300 mm od ostatniego w kierunku kursora (na płaszczyźnie rysowania);
// "300<30" — 300 mm pod kątem 30° od osi +X płaszczyzny rysowania (u), w lewo (CCW).
export const MAX_LINE_LEN = 100000; // mm - ochrona przed absurdalnymi wpisami

// "300", "300.5", "30,5<45", "300<30" → { len, angle } (angle = null, gdy brak "<"); zły wpis → null.
export function parseLineInput(text) {
  const raw = String(text == null ? '' : text).replace(/\s+/g, '').replace(/,/g, '.');
  const m = /^(\d+(?:\.\d+)?)(?:<(-?\d+(?:\.\d+)?))?$/.exec(raw);
  if (!m) return null;
  const len = r1(parseFloat(m[1]));
  if (!Number.isFinite(len) || len <= 0 || len > MAX_LINE_LEN) return null;
  let angle = null;
  if (m[2] != null) {
    angle = parseFloat(m[2]);
    if (!Number.isFinite(angle)) return null;
    angle = Math.round(angle * 100) / 100;
  }
  return { len, angle };
}

function pointXY(v) {
  if (Array.isArray(v)) return [Number(v[0]) || 0, Number(v[1]) || 0];
  if (v && typeof v === 'object') return [Number(v.x) || 0, Number(v.y) || 0];
  return [0, 0];
}

// Następny punkt wielokąta z wpisanego tekstu. last/cursor: [x,y] lub {x,y} (mm, płaszczyzna rysowania).
// Zwraca { x, y } (0,1 mm) albo null, gdy wpis jest niepełny/błędny.
export function placeNextPoint(last, cursor, text) {
  const parsed = parseLineInput(text);
  if (!parsed) return null;
  const a = pointXY(last), c = pointXY(cursor);
  let dx, dy;
  if (parsed.angle != null) {
    const rad = parsed.angle * Math.PI / 180;
    dx = Math.cos(rad); dy = Math.sin(rad);
  } else {
    const vx = c[0] - a[0], vy = c[1] - a[1];
    const d = Math.hypot(vx, vy);
    if (d < 1e-9) { dx = 1; dy = 0; } else { dx = vx / d; dy = vy / d; }
  }
  return { x: r1(a[0] + dx * parsed.len), y: r1(a[1] + dy * parsed.len) };
}

// Tryb docelowy Ołówka w trybie Wielokąt: 'new' (nowa płyta, domyślnie) | 'cut' (wytnij z zaznaczonej płyty).
export const PENCIL_TARGETS = ['new', 'cut'];
export function normalizePencilTarget(t) { return t === 'cut' ? 'cut' : 'new'; }

// ===== S360: „Wytnij z płyty" — walidacja wielokąta wycięcia w układzie lokalnym płyty =====
export const MIN_CUT_AREA = MIN_POLY_AREA; // 100 mm²
export const CUT_EDGE_EPS = 0.05; // mm - minimalny odstęp wycięcia od krawędzi obrysu

function distPointSeg(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const l2 = vx * vx + vy * vy;
  let t = l2 > 1e-12 ? ((px - ax) * vx + (py - ay) * vy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

// Czy punkt leży na krawędzi obrysu (lub bliżej niż eps)?
export function pointOnPolygonEdge(pt, poly, eps) {
  const p = pointXY(pt);
  const pts = Array.isArray(poly) ? poly : [];
  const e = eps == null ? CUT_EDGE_EPS : Math.max(0, Number(eps) || 0);
  for (let i = 0; i < pts.length; i++) {
    const a = pointXY(pts[i]), b = pointXY(pts[(i + 1) % pts.length]);
    if (distPointSeg(p[0], p[1], a[0], a[1], b[0], b[1]) <= e) return true;
  }
  return false;
}

// Punkt ściśle wewnątrz wielokąta (nie na krawędzi; z dala od krawędzi o eps).
export function pointInPolygonStrict(pt, poly, eps) {
  const p = pointXY(pt);
  const pts = Array.isArray(poly) ? poly : [];
  if (pts.length < 3) return false;
  const e = eps == null ? CUT_EDGE_EPS : Math.max(0, Number(eps) || 0);
  if (pointOnPolygonEdge(p, pts, e)) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pointXY(pts[i]), b = pointXY(pts[j]);
    const dy = b[1] - a[1];
    const hit = ((a[1] > p[1]) !== (b[1] > p[1])) && (p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (dy || 1e-12) + a[0]);
    if (hit) inside = !inside;
  }
  return inside;
}

// Czy dwa obrysy przecinają się lub stykają (krawędź z krawędzią)?
export function polygonsTouch(a, b) {
  const A = Array.isArray(a) ? a : [], B = Array.isArray(b) ? b : [];
  if (A.length < 2 || B.length < 2) return false;
  for (let i = 0; i < A.length; i++) {
    const a1 = A[i], a2 = A[(i + 1) % A.length];
    for (let j = 0; j < B.length; j++) {
      if (segmentsCross(a1, a2, B[j], B[(j + 1) % B.length])) return true;
    }
  }
  return false;
}

// Obrys płyty w układzie lokalnym: el.poly albo prostokąt width×height (środek 0,0).
export function panelOutlinePoints(el) {
  const e = el || {};
  if (Array.isArray(e.poly)) {
    const p = cleanPolygonPoints(e.poly);
    if (p.length >= 3) return p;
  }
  const w = Number(e.width) || 0, h = Number(e.height) || 0;
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
}

// Walidacja wycięcia (punkty w układzie lokalnym płyty, mm) względem obrysu i istniejących wycięć.
// reason: 'tooFew' | 'tooMany' | 'selfIntersect' | 'tooSmall' | 'outside' | 'crossEdge' | 'overlapCut'.
export function validateCutPolygon(points, outline, existingCuts) {
  const pts = cleanPolygonPoints(points);
  const base = { ok: false, reason: null, points: pts, area: 0 };
  if (pts.length < MIN_POLY_POINTS) return Object.assign(base, { reason: 'tooFew' });
  if (pts.length > MAX_POLY_POINTS) return Object.assign(base, { reason: 'tooMany' });
  if (isSelfIntersecting(pts)) return Object.assign(base, { reason: 'selfIntersect' });
  const area = r1(Math.abs(polygonArea(pts)));
  if (area < MIN_CUT_AREA) return Object.assign(base, { reason: 'tooSmall', area });
  const out = cleanPolygonPoints(outline);
  if (out.length < 3) return Object.assign(base, { reason: 'outside', area });
  // wszystkie wierzchołki ściśle wewnątrz obrysu płyty
  for (const pt of pts) {
    if (!pointInPolygonStrict(pt, out, CUT_EDGE_EPS)) return Object.assign(base, { reason: 'outside', area });
  }
  // krawędzie wycięcia nie mogą przecinać ani dotykać krawędzi obrysu
  if (polygonsTouch(pts, out)) return Object.assign(base, { reason: 'crossEdge', area });
  // kolejne wycięcia: bez przecinania, dotykania i zagnieżdżania
  const cuts = Array.isArray(existingCuts) ? existingCuts : [];
  for (const rawCut of cuts) {
    const cut = cleanPolygonPoints(rawCut);
    if (cut.length < 3) continue;
    if (polygonsTouch(pts, cut)) return Object.assign(base, { reason: 'overlapCut', area });
    if (pointInPolygonStrict(pts[0], cut, CUT_EDGE_EPS) || pointInPolygonStrict(cut[0], pts, CUT_EDGE_EPS)) {
      return Object.assign(base, { reason: 'overlapCut', area });
    }
  }
  return { ok: true, reason: null, points: pts, area };
}
