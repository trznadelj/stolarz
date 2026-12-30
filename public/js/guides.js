// S352: Prowadnice (linie pomocnicze w stylu SketchUp) - czysta logika bez DOM/three.js.
// Prowadnica to nieskonczona linia w przestrzeni: { id, type, origin, dir, axis?, offset? }.
// Typy: 'offset' (rownolegla do krawedzi w odleglosci offset), 'axis' (wzdluz osi X/Y/Z), 'line' (przez dwa punkty).
import * as THREE from 'three'; // S465: obrot lica cienkiej plyty (panelFacePlaneForGuide)
export const GUIDE_COLOR = '#39c2ff';
export const GUIDE_COLOR_HEX = 0x39c2ff;
export const GUIDE_EXTENT = 20000; // polowa dlugosci rysowanego odcinka (mm) - prowadnica jest nieskonczona
export const GUIDE_STORAGE_KEY = 'stolarz_show_guides';
export const GUIDE_TYPES = Object.freeze(['offset', 'axis', 'line']);
export const GUIDE_AXES = Object.freeze(['x', 'y', 'z']);
export const GUIDE_MIN_OFFSET = 1;
export const GUIDE_MAX_OFFSET = 100000;

const EPS = 1e-6;

function fin(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.trim() !== '') return Number(v);
  return NaN;
}
function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function round(n, d) { const m = Math.pow(10, d == null ? 1 : d); const x = Number(n); return Number.isFinite(x) ? (Math.round(x * m) / m || 0) : 0; }

export function vec(x, y, z) { return { x: fin(x) || 0, y: fin(y) || 0, z: fin(z) || 0 }; }
export function asVec(v) {
  if (!v) return null;
  const x = fin(v.x), y = fin(v.y), z = fin(v.z);
  return [x, y, z].every(Number.isFinite) ? { x, y, z } : null;
}
export function add(a, b) { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; }
export function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
export function scale(a, s) { return { x: a.x * s, y: a.y * s, z: a.z * s }; }
export function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
export function cross(a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; }
export function length(a) { return Math.hypot(a.x, a.y, a.z); }
export function normalizeDir(v, fallback) {
  const p = asVec(v);
  if (!p) return fallback ? normalizeDir(fallback) : null;
  const l = length(p);
  if (l < EPS) return fallback ? normalizeDir(fallback) : null;
  return { x: p.x / l, y: p.y / l, z: p.z / l };
}
export function axisDir(axis) {
  const a = String(axis || '').toLowerCase();
  if (a === 'x') return { x: 1, y: 0, z: 0 };
  if (a === 'y') return { x: 0, y: 1, z: 0 };
  if (a === 'z') return { x: 0, y: 0, z: 1 };
  return null;
}
export function dominantAxis(v) {
  const p = asVec(v);
  if (!p) return null;
  const ax = Math.abs(p.x), ay = Math.abs(p.y), az = Math.abs(p.z);
  if (ax >= ay && ax >= az) return 'x';
  if (ay >= ax && ay >= az) return 'y';
  return 'z';
}
export function roundVec(v, digits) { return { x: round(v.x, digits), y: round(v.y, digits), z: round(v.z, digits) }; }

export function clampGuideOffset(v, max) {
  const n = fin(v);
  if (!Number.isFinite(n) || n < GUIDE_MIN_OFFSET) return 0;
  return round(Math.min(n, max != null && Number.isFinite(Number(max)) ? Number(max) : GUIDE_MAX_OFFSET), 1);
}
export function parseGuideLength(text) {
  if (text == null) return null;
  const s = String(text).trim().replace(',', '.').replace(/\s*mm$/i, '').trim();
  if (!/^\d+(?:\.\d+)?$/.test(s)) return null;
  const n = clampGuideOffset(s);
  return n > 0 ? n : null;
}
export function typedAppend(text, key) {
  const cur = String(text || '');
  if (cur.length >= 10) return cur;
  if (/^[0-9]$/.test(key)) return cur + key;
  if (key === '.' || key === ',') return /[.,]/.test(cur) ? cur : cur + '.';
  return cur;
}
export function typedBackspace(text) { return String(text || '').slice(0, -1); }

export function projectOnPlane(v, normal) {
  const p = asVec(v), n = normalizeDir(normal);
  if (!p || !n) return null;
  const d = dot(p, n);
  return { x: p.x - n.x * d, y: p.y - n.y * d, z: p.z - n.z * d };
}

export function guideEndpoints(guide, halfExtent) {
  const d = normalizeDir(guide && guide.dir), o = asVec(guide && guide.origin);
  if (!d || !o) return null;
  const h = Math.abs(Number.isFinite(Number(halfExtent)) ? Number(halfExtent) : GUIDE_EXTENT);
  return { a: add(o, scale(d, -h)), b: add(o, scale(d, h)) };
}

// Kierunki krawedzi lezace w plaskiej scianie (z lokalnych osi elementu).
export function edgeDirsForAxes(axes, normal) {
  const n = normalizeDir(normal);
  if (!n || !Array.isArray(axes)) return [];
  const out = [];
  axes.forEach((a) => {
    const d = normalizeDir(a);
    if (d && Math.abs(dot(d, n)) < 0.5) out.push(d);
  });
  return out.slice(0, 2);
}

// Wybierz krawedz najbardziej prostopadla do ruchu (prowadnica bedzie do niej rownolegla).
export function chooseParallelDir(dirs, moveVec, normal) {
  if (!Array.isArray(dirs) || !dirs.length) return null;
  const m = projectOnPlane(moveVec, normal) || asVec(moveVec) || vec(0, 0, 0);
  let best = null, bestAbs = Infinity;
  dirs.forEach((d) => {
    const u = normalizeDir(d);
    if (!u) return;
    const a = Math.abs(dot(m, u));
    if (a < bestAbs - EPS) { bestAbs = a; best = u; }
  });
  return best || normalizeDir(dirs[0]);
}

// S358: domyslny kierunek przesuniecia prowadnicy (gdy nie ma ruchu myszy) - prostopadly do krawedzi,
// zwrocony w strone dodatniej osi (dominujaca skladowa dodatnia).
export function defaultOffsetDir(edgeDir, planeNormal) {
  const e = normalizeDir(edgeDir), n = normalizeDir(planeNormal);
  if (!e || !n) return null;
  let p = normalizeDir(cross(n, e));
  if (!p) return null;
  const ax = dominantAxis(p);
  if (ax && p[ax] < -EPS) p = scale(p, -1);
  const out = roundVec(p, 6);
  return { x: out.x || 0, y: out.y || 0, z: out.z || 0 };
}

// S437: strona offsetu przy wpisaniu odleglosci bez ruchu myszy - zgodna z istniejacymi prowadnicami
// rownoleglymi w tej samej plaszczyznie (po Delete i ponownym dodaniu linii wraca na te sama strone prostokata).
export function preferredOffsetDir(edgeDir, planeNormal, start, guides, opts) {
  const def = defaultOffsetDir(edgeDir, planeNormal);
  const e = normalizeDir(edgeDir), n = normalizeDir(planeNormal), s = asVec(start);
  if (!def || !e || !n || !s || !Array.isArray(guides)) return def;
  const d0 = def, d1 = scale(def, -1);
  const planeTol = (opts && opts.planeTol != null) ? Number(opts.planeTol) : 2;
  let score0 = 0, score1 = 0;
  guides.forEach((g) => {
    if (!g || !g.dir) return;
    const gd = normalizeDir(g.dir);
    if (!gd || Math.abs(dot(gd, e)) < 0.98) return; // tylko rownolegle
    const go = asVec(g.origin);
    if (!go) return;
    const rel = sub(go, s);
    if (Math.abs(dot(rel, n)) > planeTol) return; // inna plaszczyzna
    const p = projectOnPlane(rel, n);
    if (!p) return;
    const perp = sub(p, scale(e, dot(p, e)));
    if (length(perp) < 0.25) return;
    if (dot(perp, d0) > 0) score0 += 1; else score1 += 1;
  });
  const chosen = score1 > score0 ? d1 : d0;
  return { x: chosen.x || 0, y: chosen.y || 0, z: chosen.z || 0 }; // bez -0 w porownaniach
}

// S465: klik w krawedz cienkiej plyty (panel/door) czesto trafia w sciane boczna (18 mm) — offset ma byc
// liczony wzgledem duzego lica plyty (gorna/dolna powierzchnia), a start osadzony na tym licu.
// Zwraca { point, normal } po korekcie albo null (bez zmian: juz na licu, gruby element, inny typ).
export function panelFacePlaneForGuide(hitPoint, faceNormal, el, camPos) {
  if (!el || !el.transform || (el.type !== 'panel' && el.type !== 'door')) return null;
  const th = Number(el.thickness) || 18;
  const w = Number(el.width) || 0, h = Number(el.height) || 0;
  if (!(w > th * 1.5 && h > th * 1.5)) return null;
  const t = el.transform;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0, 'XYZ'));
  const inv = q.clone().invert();
  const p = asVec(hitPoint), n = normalizeDir(faceNormal);
  if (!p || !n) return null;
  const localN = new THREE.Vector3(n.x, n.y, n.z).applyQuaternion(inv);
  if (Math.abs(localN.z) >= 0.5) return null; // juz na duzym licu (normalna wzdluz grubosci)
  const axZ = new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
  const cam = asVec(camPos);
  const toCam = cam ? new THREE.Vector3(cam.x - p.x, cam.y - p.y, cam.z - p.z) : new THREE.Vector3(0, 1, 0);
  const sign = axZ.dot(toCam) >= 0 ? 1 : -1; // lico po stronie kamery (np. wierzch blatu)
  const pos = new THREE.Vector3(Number(t.x) || 0, Number(t.y) || 0, Number(t.z) || 0);
  const localHit = new THREE.Vector3(p.x, p.y, p.z).sub(pos).applyQuaternion(inv);
  localHit.z = sign * th / 2;
  const wp = localHit.applyQuaternion(q).add(pos);
  const wn = axZ.clone().multiplyScalar(sign);
  return { point: roundVec(wp, 2), normal: roundVec(wn, 6) };
}

// S358: tryb startowy prowadnicy - start na krawedzi = od razu offset, na plaszczyznie = os.
export function initialGuideMode(edgeDirs) {
  return Array.isArray(edgeDirs) && edgeDirs.length > 0 ? 'offset' : 'axis';
}

// Prowadnica rownolegla do krawedzi: start + skladowa prostopadla do krawedzi w plaszczyznie sciany.
// offset (opcjonalnie) wymusza dokladna odleglosc (type-to-set), zachowujac strone ruchu.
export function offsetGuideFromDrag(input) {
  const o = input || {};
  const s = asVec(o.start), t = asVec(o.target), e = normalizeDir(o.edgeDir);
  const n = normalizeDir(o.planeNormal, { x: 0, y: 0, z: 1 });
  if (!s || !t || !e || !n) return null;
  const raw = sub(t, s);
  const inPlane = projectOnPlane(raw, n) || raw;
  const along = dot(inPlane, e);
  let perp = sub(inPlane, scale(e, along));
  let dist = length(perp);
  const forced = o.offset != null ? clampGuideOffset(o.offset) : 0;
  if (forced > 0) {
    let dir = dist > 1e-4 ? scale(perp, 1 / dist) : (normalizeDir(o.preferDir) || defaultOffsetDir(e, n));
    if (!dir) return null;
    perp = scale(dir, forced);
    dist = forced;
  }
  const origin = add(s, perp);
  return {
    type: 'offset',
    origin: roundVec(origin, 1),
    dir: roundVec(e, 6),
    offset: round(dist, 1),
    start: roundVec(s, 1),
    offsetVec: roundVec(perp, 1)
  };
}

// S418: inferencja osi z pozycji kursora (kierunek od punktu startowego do kursora, jak w SketchUpie).
export function inferGuideAxisFromCursor(start, cursor) {
  const s = asVec(start), t = asVec(cursor);
  if (!s || !t) return null;
  const diff = sub(t, s);
  if (length(diff) < 0.25) return null; // brak ruchu — brak wniosku (HUD pokaze domyslna os)
  const ax = dominantAxis(diff);
  const dir = ax ? axisDir(ax) : null;
  if (!ax || !dir) return null;
  return { axis: ax, dir };
}
// S424: os z pozycji kursora NA EKRANIE — wybieramy os, ktorej rzut na ekran jest najblizszy
// kierunkowi od punktu startu do kursora (mysz w gore = pion Y, w prawo = X itd.).
// project: (vec) -> { x, y, z? } w pikselach canvas; cursor: { x, y } w pikselach canvas.
export function inferGuideAxisFromScreen(project, start, cursor, opts) {
  if (typeof project !== 'function') return null;
  const s = asVec(start);
  if (!s || !cursor) return null;
  const cx = fin(cursor.x), cy = fin(cursor.y);
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  const c = { x: cx, y: cy };
  const p0 = project(s);
  if (!p0 || !isFinite(p0.x) || !isFinite(p0.y)) return null;
  if (p0.z != null && Math.abs(p0.z) > 1) return null; // punkt za kamera / poza widokiem
  const minPx = (opts && opts.minPx != null) ? opts.minPx : 12;
  const mx = c.x - p0.x, my = c.y - p0.y;
  const ml = Math.hypot(mx, my);
  if (ml < minPx) return null; // brak ruchu — brak wniosku
  let best = null, bestScore = -Infinity;
  ['x', 'y', 'z'].forEach((ax) => {
    const d = axisDir(ax);
    if (!d) return;
    const p1 = project(add(s, scale(d, 1000)));
    if (!p1 || !isFinite(p1.x) || !isFinite(p1.y)) return;
    const axx = p1.x - p0.x, axy = p1.y - p0.y;
    const al = Math.hypot(axx, axy);
    if (al < 1e-6) return; // os patrzy w kamere — brak kierunku na ekranie
    const score = (axx * mx + axy * my) / (al * ml);
    if (score > bestScore) { bestScore = score; best = { axis: ax, dir: d, score }; }
  });
  if (!best || best.score < 0.25) return null;
  return { axis: best.axis, dir: best.dir };
}
export function axisGuideFromDrag(start, target) {
  const s = asVec(start), t = asVec(target);
  if (!s || !t) return null;
  const inferred = inferGuideAxisFromCursor(s, t);
  const ax = inferred ? inferred.axis : dominantAxis(sub(t, s));
  if (!ax) return null;
  return { type: 'axis', origin: roundVec(s, 1), dir: axisDir(ax), axis: ax };
}

export function lineGuideFromPoints(a, b) {
  const p1 = asVec(a), p2 = asVec(b);
  if (!p1 || !p2) return null;
  const d = normalizeDir(sub(p2, p1));
  if (!d) return null;
  return { type: 'line', origin: roundVec(p1, 1), dir: roundVec(d, 6) };
}

export function makeGuideId() {
  return 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function normalizeGuide(raw, index) {
  if (!isObj(raw)) return null;
  const origin = asVec(raw.origin);
  const dir = normalizeDir(raw.dir);
  if (!origin || !dir) return null;
  const type = GUIDE_TYPES.indexOf(raw.type) >= 0 ? raw.type : 'line';
  const out = {
    id: (typeof raw.id === 'string' && raw.id.trim()) ? raw.id.trim() : ('g' + (index != null ? index + 1 : '1')),
    type,
    origin: roundVec(origin, 1),
    dir: roundVec(dir, 6)
  };
  if (type === 'axis') {
    const ax = GUIDE_AXES.indexOf(raw.axis) >= 0 ? raw.axis : dominantAxis(dir);
    if (ax) out.axis = ax;
  }
  if (type === 'offset') out.offset = clampGuideOffset(raw.offset);
  return out;
}

export function normalizeGuides(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (let i = 0; i < raw.length && out.length < 2000; i++) {
    const g = normalizeGuide(raw[i], i);
    if (g) out.push(g);
  }
  return out;
}

// Fabryka kanonicznej prowadnicy (rozne warianty wejscia: punkt+kierunek, os, dwa punkty, offset z przeciagniecia).
export function createGuide(input) {
  if (!isObj(input)) return null;
  const id = (typeof input.id === 'string' && input.id.trim()) ? input.id.trim() : makeGuideId();
  let type = GUIDE_TYPES.indexOf(input.type) >= 0 ? input.type : '';
  if (!type) type = input.axis ? 'axis' : (input.a && input.b ? 'line' : (input.start && input.edgeDir ? 'offset' : 'line'));
  if (type === 'axis') {
    const origin = asVec(input.origin) || asVec(input.start);
    const ax = GUIDE_AXES.indexOf(input.axis) >= 0 ? input.axis : null;
    let dir = normalizeDir(input.dir) || (ax ? axisDir(ax) : null);
    if (!dir && origin && input.target) dir = axisDir(dominantAxis(sub(asVec(input.target) || origin, origin)));
    if (!origin || !dir) return null;
    return normalizeGuide({ id, type, origin, dir, axis: ax || dominantAxis(dir) });
  }
  if (type === 'offset') {
    if (input.start && input.edgeDir) {
      const r = offsetGuideFromDrag(input);
      if (!r || r.offset < GUIDE_MIN_OFFSET) return null;
      return normalizeGuide({ id, type, origin: r.origin, dir: r.dir, offset: r.offset });
    }
    const origin = asVec(input.origin) || asVec(input.start), dir = normalizeDir(input.dir), off = clampGuideOffset(input.offset);
    if (!origin || !dir || !off) return null;
    return normalizeGuide({ id, type, origin, dir, offset: off });
  }
  if (input.a && input.b) {
    const r = lineGuideFromPoints(input.a, input.b);
    if (!r) return null;
    return normalizeGuide({ id, ...r });
  }
  const origin = asVec(input.origin) || asVec(input.start);
  const target = asVec(input.target);
  const dir = normalizeDir(input.dir) || (origin && target ? normalizeDir(sub(target, origin)) : null);
  if (!origin || !dir) return null;
  return normalizeGuide({ id, type: 'line', origin, dir });
}

export function guidesOf(state) { return state && Array.isArray(state.guides) ? state.guides : []; }
export function ensureGuides(state) {
  if (!state) return null;
  if (!Array.isArray(state.guides)) state.guides = [];
  return state.guides;
}
export function addGuide(state, guide) {
  const g = createGuide(guide);
  if (!state || !g) return null;
  ensureGuides(state).push(g);
  return g;
}
export function removeGuide(state, id) {
  const list = guidesOf(state);
  const i = list.findIndex((g) => g && g.id === id);
  if (i < 0) return null;
  return list.splice(i, 1)[0];
}
export function clearGuides(state) {
  if (!state || !Array.isArray(state.guides)) return 0;
  const n = state.guides.length;
  state.guides = [];
  return n;
}

// --- Snap do prowadnic ---
export function closestPointOnGuide(guide, point) {
  const o = asVec(guide && guide.origin), d = normalizeDir(guide && guide.dir), p = asVec(point);
  if (!o || !d || !p) return null;
  return add(o, scale(d, dot(sub(p, o), d)));
}

function planeDistance(plane, p) {
  if (!plane || !p) return Infinity;
  const n = normalizeDir(plane.normal || plane.n);
  if (!n) return Infinity;
  const d = dot(p, n);
  if (Number.isFinite(Number(plane.constant))) return d + Number(plane.constant);
  if (Number.isFinite(Number(plane.d))) return d - Number(plane.d);
  const q = asVec(plane.point || plane.origin);
  return q ? d - dot(q, n) : Infinity;
}

// Najblizszy punkt na dowolnej prowadnicy (opcjonalnie: prowadnica musi przechodzic blisko plaszczyzny).
export function snapPointOnGuides(point, guides, maxDist, plane) {
  const p = asVec(point), lim = Math.max(0, Number(maxDist) || 0);
  if (!p || !Array.isArray(guides) || !guides.length) return null;
  let best = null, bd = lim + EPS;
  guides.forEach((g) => {
    const cp = closestPointOnGuide(g, p);
    if (!cp) return;
    if (plane && Math.abs(planeDistance(plane, cp)) > lim * 0.75 + 0.5) return;
    const dist = length(sub(cp, p));
    if (dist <= bd) { bd = dist; best = { point: cp, guideId: (g && g.id) || '', distance: dist }; }
  });
  return best;
}

// Przecięcie dwoch nieskonczonych prostych 3D (null gdy rownolegle lub sie mijaja).
export function guideIntersection(a, b, tol) {
  const o1 = asVec(a && a.origin), o2 = asVec(b && b.origin);
  const d1 = normalizeDir(a && a.dir), d2 = normalizeDir(b && b.dir);
  if (!o1 || !o2 || !d1 || !d2) return null;
  const c = dot(d1, d2), denom = 1 - c * c;
  if (Math.abs(denom) < 1e-5) return null;
  const w0 = sub(o1, o2);
  const d = dot(d1, w0), e = dot(d2, w0);
  const t = (c * e - d) / denom;
  const s = (e - c * d) / denom;
  const p1 = add(o1, scale(d1, t)), p2 = add(o2, scale(d2, s));
  const limit = tol == null ? 0.5 : Math.abs(Number(tol) || 0);
  if (length(sub(p1, p2)) > limit) return null;
  return roundVec(scale(add(p1, p2), 0.5), 1);
}

// S362: tolerancja glebokosci (mm) - prowadnica w innej plaszczyznie niz rysowana powierzchnia
// nadal jest rzutowana na plaszczyzne rysowania, jesli jest blizej niz tyle.
export const GUIDE_PLANE_TOL = 150;

function planeNormalOf(plane) {
  if (!plane) return null;
  return normalizeDir(plane.normal || plane.n);
}

// Rzut prowadnicy na plaszczyzne: linia (rownolegla/pochyla) albo punkt (prostopadla do plaszczyzny).
function projectGuideOnPlane(guide, plane) {
  const o = asVec(guide && guide.origin), d = normalizeDir(guide && guide.dir), n = planeNormalOf(plane);
  if (!o || !d || !n) return null;
  const dist = planeDistance(plane, o);
  if (!Number.isFinite(dist)) return null;
  const po = sub(o, scale(n, dist));
  const pd = sub(d, scale(n, dot(d, n)));
  const plen = length(pd);
  if (plen > 1e-4) return { origin: po, dir: scale(pd, 1 / plen), kind: 'line' };
  return { origin: po, dir: null, kind: 'point' };
}

// Przecięcie rzutowanych prowadnic: linia+linia, linia+punkt (prowadnica prostopadla do plaszczyzny), punkt+punkt.
function projectedGuideIntersection(A, B) {
  const pa = A.pg, pb = B.pg;
  if (pa.dir && pb.dir) return guideIntersection({ origin: pa.origin, dir: pa.dir }, { origin: pb.origin, dir: pb.dir }, 0.5);
  if (!pa.dir && !pb.dir) return length(sub(pa.origin, pb.origin)) <= 0.5 ? pa.origin : null;
  const pt = pa.dir ? pb.origin : pa.origin;
  const ln = pa.dir ? pa : pb;
  const cp = add(ln.origin, scale(ln.dir, dot(sub(pt, ln.origin), ln.dir)));
  return length(sub(cp, pt)) <= 0.5 ? pt : null;
}

// S362: snap do prowadnic NA PLASZCZYZNIE rysowania (jak w SketchUpie).
// Prowadnice sa rzutowane na plaszczyzne (z tolerancja glebokosci), dzieki czemu snap dziala takze,
// gdy prowadnica lezy na innej glebokosci (np. na krawedzi/tylnej sciance). Zwraca tez rodzaj:
// kind: 'intersection' (przeciecie dwoch prowadnic) | 'guide' (punkt na prowadnicy).
export function snapGuidesOnPlane(point, guides, maxDist, plane, opts) {
  const p = asVec(point), lim = Math.max(0, Number(maxDist) || 0);
  const n = planeNormalOf(plane);
  if (!p || !n || !Array.isArray(guides) || !guides.length || !(lim > 0)) return null;
  const o = opts || {};
  const pTol = Math.max(0, Number(o.planeTol != null ? o.planeTol : GUIDE_PLANE_TOL) || 0);
  const proj = [];
  guides.forEach((g, idx) => {
    const pg = projectGuideOnPlane(g, plane);
    if (!pg) return;
    const cp = closestPointOnGuide(g, p);
    if (!cp) return;
    if (Math.abs(planeDistance(plane, cp)) > pTol) return;
    proj.push({ g, pg, id: (g && g.id) || ('g' + idx) });
  });
  if (!proj.length) return null;
  // 1) przecięcia prowadnic (rzutowanych) - najsilniejszy snap
  let bestIx = null, bdIx = lim + EPS;
  for (let i = 0; i < proj.length; i++) {
    for (let j = i + 1; j < proj.length; j++) {
      const A = proj[i], B = proj[j];
      const ip = projectedGuideIntersection(A, B);
      if (!ip) continue;
      const d = length(sub(ip, p));
      if (d <= bdIx) { bdIx = d; bestIx = { point: roundVec(ip, 1), guideId: A.id, guideIds: [A.id, B.id], distance: d, kind: 'intersection' }; }
    }
  }
  if (bestIx) return bestIx;
  // 2) najblizszy punkt na rzutowanej prowadnicy
  let best = null, bd = lim + EPS;
  proj.forEach(({ g, pg, id }) => {
    let cp;
    if (pg.dir) cp = add(pg.origin, scale(pg.dir, dot(sub(p, pg.origin), pg.dir)));
    else cp = pg.origin;
    const d = length(sub(cp, p));
    if (d <= bd) { bd = d; best = { point: roundVec(cp, 1), guideId: id, distance: d, kind: 'guide' }; }
  });
  return best;
}

// --- S362: prostokat z 4 prowadnic ("Plyta z prowadnic") ---
function guidePairIntersections(guides, tol) {
  const out = [];
  if (!Array.isArray(guides)) return out;
  for (let i = 0; i < guides.length; i++) {
    for (let j = i + 1; j < guides.length; j++) {
      const p = guideIntersection(guides[i], guides[j], tol);
      if (!p) continue;
      if (!out.some((q) => length(sub(q.point, p)) < 0.2)) out.push({ point: p, ids: [(guides[i] && guides[i].id), (guides[j] && guides[j].id)] });
      if (out.length >= 60) return out;
    }
  }
  return out;
}

// Cztery punkty tworzace prostokat (kolejnosc: 0, 2, 1, 3). Zwraca null gdy to nie prostokat.
function rectFrom4Points(a, b, c, d, minSide) {
  const pts = [a, b, c, d];
  const splits = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];
  const minS = Math.max(0.5, Number(minSide) || 1);
  for (let s = 0; s < splits.length; s++) {
    const p0 = pts[splits[s][0][0]], p1 = pts[splits[s][0][1]], p2 = pts[splits[s][1][0]], p3 = pts[splits[s][1][1]];
    const m1 = scale(add(p0, p1), 0.5), m2 = scale(add(p2, p3), 0.5);
    if (length(sub(m1, m2)) > 0.5) continue; // przekatne nie dziela sie w polowie
    const d1 = length(sub(p1, p0)), d2 = length(sub(p3, p2));
    if (Math.abs(d1 - d2) > 0.5) continue; // przekatne roznej dlugosci = nie prostokat
    const u = sub(p2, p0), v = sub(p1, p2);
    const lu = length(u), lv = length(v);
    if (lu < minS || lv < minS) continue;
    if (Math.abs(dot(u, v)) > 0.002 * lu * lv + 0.5) continue; // boki nieprostopadle
    if (length(sub(p3, add(p0, v))) > 0.5) continue;
    return { corners: [p0, p2, p1, p3], center: m1, width: lu, height: lv, u: scale(u, 1 / lu), v: scale(v, 1 / lv) };
  }
  return null;
}

function pointOnGuideNear(g, p, tol) {
  const cp = closestPointOnGuide(g, p);
  return !!cp && length(sub(cp, p)) <= tol;
}

// S363: kanoniczna orientacja prostokata z prowadnic — na scianie (normalna pozioma) wysokosc w gore (+Y),
// na plaszczyznie poziomej szerokosc w prawo (+X). Dzieki temu osiowo wyrownane prowadnice daja płyte
// z szerokoscia poziom i zerowym obrotem (a nie 250×300 z rz=90 zaleznie od kolejnosci par prowadnic).
function canonicalRectAxes(u, v, normal) {
  const flip = (a) => ({ x: -a.x, y: -a.y, z: -a.z });
  const opts = [
    { d: u, kind: 'u' }, { d: flip(u), kind: 'u' },
    { d: v, kind: 'v' }, { d: flip(v), kind: 'v' }
  ];
  const horizontal = Math.abs(normal.y) > 0.7;
  let best = null, bestScore = -Infinity;
  opts.forEach((o) => {
    const s = horizontal ? o.d.x : o.d.y;
    if (s > bestScore + 1e-6) { bestScore = s; best = o; }
  });
  if (!best) return null;
  let nu, nv;
  if (horizontal) { nu = best.d; nv = normalizeDir(cross(normal, nu)); }
  else { nv = best.d; nu = normalizeDir(cross(nv, normal)); }
  if (!nu || !nv) return null;
  return { u: nu, v: nv, widthAlongU: horizontal ? best.kind === 'u' : best.kind !== 'u' };
}

// S363: snap punktu startu Prowadnicy do najblizszej krawedzi prostopadloscianu (w ukladzie lokalnym płyty).
// Klik tuż obok krawedzi (np. 99,4 mm) trafia wtedy dokladnie w krawedz (100 mm) — offsety i wymiary sa rowne.
export function snapPointToBoxEdge(point, half, tol) {
  const p = asVec(point), h = asVec(half), t = Math.max(0, Number(tol) || 0);
  if (!p || !h || !(t > 0)) return null;
  const out = { x: p.x, y: p.y, z: p.z };
  let count = 0, sum = 0;
  ['x', 'y', 'z'].forEach((a) => {
    if (!(Math.abs(h[a]) > EPS)) return;
    let bestV = null, bestD = Infinity;
    [-1, 1].forEach((s) => {
      const v = s * h[a], d = Math.abs(p[a] - v);
      if (d < bestD - EPS) { bestD = d; bestV = v; }
    });
    if (bestD <= t) { out[a] = bestV; count++; sum += bestD * bestD; }
  });
  // krawędź = co najmniej dwie ściany (np. ściana płyty + sąsiednia krawędź); samo zbliżenie do ściany to nie krawędź
  if (count < 2) return null;
  return { point: out, distance: Math.sqrt(sum) };
}

// S427: krawędzie płyty poly (el.poly w lokalnym XY, grubość w Z) — start Prowadnicy i kierunki krawędzi (ukośne boki trapezu).
export function polyOutlineSegments(poly, halfDepth) {
  const hd = Math.max(0, Number(halfDepth) || 0);
  const pts = Array.isArray(poly) ? poly.filter((p) => Array.isArray(p) && p.length >= 2) : [];
  if (pts.length < 3) return [];
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    [-hd, hd].forEach((z) => {
      const A = { x: Number(a[0]) || 0, y: Number(a[1]) || 0, z }, B = { x: Number(b[0]) || 0, y: Number(b[1]) || 0, z };
      out.push({ a: A, b: B, dir: normalizeDir(sub(B, A)) });
    });
  }
  return out;
}
export function closestPointOnSegment(p, a, b) {
  const ab = sub(b, a), l2 = dot(ab, ab);
  let t = l2 > EPS ? dot(sub(p, a), ab) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return add(a, scale(ab, t));
}
// Snap punktu startu Prowadnicy do rzeczywistego obrysu płyty poly (w układzie lokalnym płyty).
export function snapPointToPolyEdge(point, poly, halfDepth, tol) {
  const p = asVec(point), t = Math.max(0, Number(tol) || 0);
  if (!p || !(t > 0)) return null;
  let best = null;
  polyOutlineSegments(poly, halfDepth).forEach((sg) => {
    const cp = closestPointOnSegment(p, sg.a, sg.b);
    const d = length(sub(p, cp));
    if (d <= t && (!best || d < best.distance - EPS)) best = { point: cp, dir: sg.dir, distance: d };
  });
  return best;
}
// Kierunki krawędzi poly leżących w płaszczyźnie (start prowadnicy → offset równolegle do ukośnej krawędzi).
export function polyEdgeDirsAt(point, poly, halfDepth, normal, tol) {
  const p = asVec(point), n = normalizeDir(normal), t = Math.max(0, Number(tol) || 0);
  if (!p || !(t > 0)) return [];
  const out = [];
  polyOutlineSegments(poly, halfDepth).forEach((sg) => {
    const cp = closestPointOnSegment(p, sg.a, sg.b);
    if (length(sub(p, cp)) > t) return;
    const d = normalizeDir(sg.dir);
    if (!d) return;
    if (n && Math.abs(dot(d, n)) >= 0.5) return;
    if (!out.some((x) => Math.abs(dot(x, d)) > 0.9985)) out.push(d);
  });
  return out;
}
// S362: wykrywa prostokat utworzony przez 4 prowadnice (2 rownolegle + 2 prostopadle, w jednej plaszczyznie).
// Zwraca { corners, center, width, height, u, v, normal, plane, guideIds, area } albo null.
// S420: tolerancyjne wykrywanie prostokata z 4 prowadnic (offset z krawedzi / punkty w roznych glebokosciach).
// Dwie pary linii rownoleglych (2 kierunki prawie prostopadle), rzutowanych na wspolna plaszczyzne.
function detectGuideRectangleLoose(list, tol, minSide) {
  const minS = Math.max(0.5, Number(minSide) || 1);
  const classes = [];
  list.forEach((g) => {
    const d = normalizeDir(g && g.dir), o = asVec(g && g.origin);
    if (!d || !o) return;
    let cls = null;
    for (let i = 0; i < classes.length; i++) {
      if (Math.abs(dot(classes[i].dir, d)) >= 0.9985) { cls = classes[i]; break; }
    }
    if (!cls) { cls = { dir: d, items: [] }; classes.push(cls); }
    cls.items.push({ g, o, d });
  });
  const planeTol = Infinity; // S424: prowadnice z roznych glebokosci / plaszczyzn rzutujemy na wspolna plaszczyzne
  let best = null;
  for (let i = 0; i < classes.length; i++) {
    for (let j = i + 1; j < classes.length; j++) {
      const A = classes[i], B = classes[j];
      if (A.items.length < 2 || B.items.length < 2) continue;
      const c = dot(A.dir, B.dir);
      if (Math.abs(c) > 0.07) continue; // S424: kierunki musza byc prostopadle (do ~4 stopni)
      const u = A.dir;
      const v = normalizeDir(sub(B.dir, scale(u, dot(B.dir, u))));
      const n = normalizeDir(cross(u, v));
      if (!v || !n) continue;
      const P = A.items[0].o;
      const off = (it, axis) => dot(sub(it.o, P), axis);
      const normDist = (it) => Math.abs(dot(sub(it.o, P), n));
      const aItems = A.items.filter((it) => normDist(it) <= planeTol).map((it) => ({ it, t: off(it, v) })).sort((x, y) => x.t - y.t);
      const bItems = B.items.filter((it) => normDist(it) <= planeTol).map((it) => ({ it, t: off(it, u) })).sort((x, y) => x.t - y.t);
      if (aItems.length < 2 || bItems.length < 2) continue;
      const aMin = aItems[0], aMax = aItems[aItems.length - 1];
      const bMin = bItems[0], bMax = bItems[bItems.length - 1];
      const width = bMax.t - bMin.t, height = aMax.t - aMin.t;
      if (width < minS || height < minS) continue;
      const corner = (bu, av) => add(P, add(scale(u, bu), scale(v, av)));
      const corners = [corner(bMin.t, aMin.t), corner(bMax.t, aMin.t), corner(bMax.t, aMax.t), corner(bMin.t, aMax.t)];
      const center = scale(corners.reduce((acc, q) => add(acc, q), { x: 0, y: 0, z: 0 }), 0.25);
      const area = width * height;
      if (!best || area > best.area + EPS) {
        best = { corners, center, width, height, u, v, area, guideIds: [aMin.it.g.id, aMax.it.g.id, bMin.it.g.id, bMax.it.g.id].filter((id) => typeof id === 'string') };
      }
    }
  }
  return best;
}

export function detectGuideRectangle(guides, opts) {
  const o = opts || {};
  const list = (Array.isArray(guides) ? guides : []).filter((g) => asVec(g && g.origin) && normalizeDir(g && g.dir));
  if (list.length < 4) return null;
  const tol = o.tol == null ? 0.5 : Math.abs(Number(o.tol) || 0);
  const minSide = o.minSide == null ? 1 : Number(o.minSide) || 1;
  const ix = guidePairIntersections(list, tol);
  const pts = ix.slice(0, 24).map((x) => x.point);
  // S420: przy mniej niz 4 przecieciach nadal probujemy fallback (linie z roznych glebokosci).
  const n = pts.length;
  let best = null;
  for (let a = 0; a < n - 3; a++) {
    for (let b = a + 1; b < n - 2; b++) {
      for (let c = b + 1; c < n - 1; c++) {
        for (let d = c + 1; d < n; d++) {
          const r = rectFrom4Points(pts[a], pts[b], pts[c], pts[d], minSide);
          if (!r) continue;
          // kazdy bok musi lezec na prowadnicy (4 rozne prowadnice)
          const ids = new Set();
          let okSides = true;
          for (let k = 0; k < 4; k++) {
            const p0 = r.corners[k], p1 = r.corners[(k + 1) % 4];
            const sup = list.filter((g) => pointOnGuideNear(g, p0, tol) && pointOnGuideNear(g, p1, tol));
            if (!sup.length) { okSides = false; break; }
            sup.forEach((g, si) => ids.add((g && g.id) || ('g' + list.indexOf(g))));
          }
          if (!okSides || ids.size < 4) continue;
          r.area = r.width * r.height;
          if (!best || r.area > best.area + EPS) {
            r.guideIds = Array.from(ids);
            best = r;
          }
        }
      }
    }
  }
  if (!best) best = detectGuideRectangleLoose(list, tol, minSide); // S420: fallback dla linii z krawedzi / roznych glebokosci
  if (!best) return null;
  let normal = normalizeDir(cross(best.u, best.v));
  if (!normal) return null;
  // spojna orientacja: grubosc rosnie w strone dodatniej osi dominujacej (np. do gory dla płyty poziomej)
  const ax = dominantAxis(normal);
  let v = best.v;
  if (ax && normal[ax] < -EPS) { normal = scale(normal, -1); v = scale(v, -1); }
  const plane = { normal, constant: -dot(normal, best.center) };
  // S363: kanoniczne osie i wymiary (szerokosc poziomo na scianie / wzdluz X na płaszczyznie poziomej).
  const axes = canonicalRectAxes(best.u, v, normal) || { u: best.u, v, widthAlongU: true };
  const width = axes.widthAlongU ? best.width : best.height;
  const height = axes.widthAlongU ? best.height : best.width;
  return {
    corners: best.corners.map((p) => roundVec(p, 1)),
    center: roundVec(best.center, 1),
    width: round(width, 1), height: round(height, 1),
    u: roundVec(axes.u, 6), v: roundVec(axes.v, 6), normal: roundVec(normal, 6),
    plane: { normal: roundVec(normal, 6), constant: round(plane.constant, 3) },
    guideIds: best.guideIds, area: round(best.area, 1)
  };
}

// S362: geometria płyty tworzonej z prostokąta prowadnic (środek bryły = prostokąt + normalna * grubość/2).
export function guideRectPanelSpec(rect, thickness) {
  const r = rect || {};
  const c = asVec(r.center), u = normalizeDir(r.u), v = normalizeDir(r.v), n = normalizeDir(r.normal);
  const t = Number(thickness) > 0 ? Number(thickness) : 18;
  if (!c || !u || !v || !n) return null;
  const half = t / 2;
  return {
    width: round(Number(r.width) || 0, 1), height: round(Number(r.height) || 0, 1), thickness: round(t, 1),
    center: roundVec(c, 1),
    position: roundVec(add(c, scale(n, half)), 1),
    u: roundVec(u, 6), v: roundVec(v, 6), normal: roundVec(n, 6)
  };
}

// S362: diagnoza dlaczego nie ma prostokata (komunikat dla uzytkownika).
export function guideRectangleStatus(guides, opts) {
  const list = (Array.isArray(guides) ? guides : []).filter((g) => asVec(g && g.origin) && normalizeDir(g && g.dir));
  if (!list.length) return { ok: false, reason: 'noGuides', count: 0 };
  if (list.length < 4) return { ok: false, reason: 'needFour', count: list.length };
  const tol = opts && opts.tol != null ? Math.abs(Number(opts.tol) || 0) : 0.5;
  const ix = guidePairIntersections(list, tol);
  const rect = detectGuideRectangle(list, opts);
  if (!rect) return { ok: false, reason: ix.length < 4 ? 'noIntersections' : 'noRectangle', count: list.length };
  return { ok: true, reason: null, count: list.length, rect };
}

// S411: postęp budowy prostokąta z linii pomocniczych dla HUD (licznik /4 + gotowość przycisku).
export function guideProgress(guides, opts) {
  const list = (Array.isArray(guides) ? guides : []).filter((g) => asVec(g && g.origin) && normalizeDir(g && g.dir));
  const status = guideRectangleStatus(list, opts);
  const count = Math.min(4, list.length);
  return { count, total: 4, ok: !!status.ok, reason: status.reason || null, status };
}
export function guideIntersections(guides, tol) {
  const out = [];
  if (!Array.isArray(guides)) return out;
  for (let i = 0; i < guides.length; i++) {
    for (let j = i + 1; j < guides.length; j++) {
      const p = guideIntersection(guides[i], guides[j], tol);
      if (!p) continue;
      if (!out.some((q) => Math.abs(q.x - p.x) < 0.2 && Math.abs(q.y - p.y) < 0.2 && Math.abs(q.z - p.z) < 0.2)) out.push(p);
      if (out.length >= 200) return out;
    }
  }
  return out;
}

// S361: punkty wnioskowania przeciaganej bryly (narozniki, srodki krawedzi, srodki lic, srodek).
export function boxGuidePoints(box) {
  const min = asVec(box && box.min), max = asVec(box && box.max);
  if (!min || !max) return [];
  const xs = [min.x, max.x], ys = [min.y, max.y], zs = [min.z, max.z];
  const cx = (min.x + max.x) / 2, cy = (min.y + max.y) / 2, cz = (min.z + max.z) / 2;
  const pts = [];
  xs.forEach((x) => ys.forEach((y) => zs.forEach((z) => pts.push({ x, y, z }))));
  // srodki krawedzi
  xs.forEach((x) => ys.forEach((y) => pts.push({ x, y, z: cz })));
  xs.forEach((x) => zs.forEach((z) => pts.push({ x, y: cy, z })));
  ys.forEach((y) => zs.forEach((z) => pts.push({ x: cx, y, z })));
  // srodki lic i srodek bryly
  xs.forEach((x) => pts.push({ x, y: cy, z: cz }));
  ys.forEach((y) => pts.push({ x: cx, y, z: cz }));
  zs.forEach((z) => pts.push({ x: cx, y: cy, z }));
  pts.push({ x: cx, y: cy, z: cz });
  return pts;
}

// S361: snap przeciaganej bryly do prowadnic (offset/axis/line).
// Zwraca poprawe tylko w dozwolonych osiach ruchu (axes); osie nieruchome musza byc juz zgodne.
// Wykorzystuje closestPointOnGuide (ta sama matematyka co snapPointOnGuides dla Olowka/Metra).
export function snapBoxToGuides(box, guides, opts) {
  const o = opts || {};
  const threshold = Math.max(0, Number(o.threshold == null ? 12 : o.threshold) || 0);
  const axes = (Array.isArray(o.axes) ? o.axes : GUIDE_AXES).filter((a) => GUIDE_AXES.indexOf(a) >= 0);
  if (!box || !Array.isArray(guides) || !guides.length || !(threshold > 0) || !axes.length) return null;
  const min = asVec(box.min), max = asVec(box.max);
  if (!min || !max) return null;
  const center = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
  const radius = length(sub(max, center)) + threshold; // polowa przekatnej + prog: filtr wstepny
  const fixedTol = o.fixedTol == null ? 0.75 : Math.max(0, Number(o.fixedTol) || 0);
  const pts = boxGuidePoints(box);
  let best = null, bestDist = threshold + EPS;
  guides.forEach((g) => {
    const gc = closestPointOnGuide(g, center);
    if (!gc || length(sub(gc, center)) > radius) return;
    pts.forEach((pt) => {
      const cp = closestPointOnGuide(g, pt);
      if (!cp) return;
      const d = sub(cp, pt);
      let fixedBad = false;
      GUIDE_AXES.forEach((ax) => {
        if (axes.indexOf(ax) < 0 && Math.abs(d[ax]) > fixedTol) fixedBad = true;
      });
      if (fixedBad) return;
      const dist = Math.hypot(axes.indexOf('x') >= 0 ? d.x : 0, axes.indexOf('y') >= 0 ? d.y : 0, axes.indexOf('z') >= 0 ? d.z : 0);
      if (dist > bestDist) return;
      bestDist = dist;
      best = {
        snapped: true,
        guideId: (g && g.id) || '',
        guide: g,
        distance: dist,
        dx: axes.indexOf('x') >= 0 ? d.x : 0,
        dy: axes.indexOf('y') >= 0 ? d.y : 0,
        dz: axes.indexOf('z') >= 0 ? d.z : 0,
        from: pt,
        point: cp
      };
    });
  });
  return best;
}
