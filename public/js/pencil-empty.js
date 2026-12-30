// S376: Ołówek poza płytami — rysowanie po prowadnicach i w pustce (jak w SketchUpie).
// Czysta logika (bez DOM i three.js): wybór płaszczyzny rysowania (prowadnica / przecięcie prowadnic /
// Auto wg kamery / wymuszona XZ, XY, YZ), start na prowadnicy w 3D (bez rzutowania na płytę),
// rzutowanie punktu na płaszczyznę, siatka 10 mm i orientacja płyty (euler XYZ z bazy u/v/normal).
import { getStorage } from './storage.js';
import { asVec, add, sub, scale, dot, cross, length, normalizeDir, dominantAxis, roundVec, guideIntersection } from './guides.js';

// Tryby płaszczyzny w HUD Ołówka: 'auto' (wg kamery / prowadnic) | 'xz' (Podłoga) | 'xy' (Ściana) | 'yz' (Bok).
export const PENCIL_PLANE_MODES = ['auto', 'xz', 'xy', 'yz'];
export const PENCIL_PLANE_STORAGE_KEY = 'stolarz.pencil.plane';
export const AUTO_FLOOR_VIEW = 0.25; // S465: |kierunek kamery · Y| >= 0.25 (~14°) → Auto wybiera podłogę XZ (domyślny widok 3/4 ma ~0.27)
export const EMPTY_SNAP_PX = 12; // promień snapu do prowadnic w 3D (px)
export const GRID_STEP = 10; // snap do siatki na płaszczyźnie rysowania (mm)
export const GRID_MINOR = 50; // podziałka drobnej siatki (mm)
export const GRID_MAJOR = 250; // podziałka grubszej siatki (mm)
export const GRID_EXTENT = 1500; // połowa boku siatki wokół punktu startu (mm)

const EPS = 1e-6;

function r1(v) { return Math.round((Number(v) || 0) * 10) / 10; }
function round(n, d) { const m = Math.pow(10, d == null ? 1 : d); const x = Number(n); return Number.isFinite(x) ? (Math.round(x * m) / m || 0) : 0; }
function clampUnit(v) { return Math.max(-1, Math.min(1, v)); }

// --- Tryb płaszczyzny (zapamiętany w localStorage; domyślnie 'auto') ---
export function normalizePencilPlaneMode(mode) {
  const m = String(mode == null ? '' : mode).toLowerCase();
  return PENCIL_PLANE_MODES.indexOf(m) >= 0 ? m : 'auto';
}

export function loadLastPlaneMode(storage) {
  const s = getStorage(storage);
  if (!s) return 'auto';
  try { return normalizePencilPlaneMode(s.getItem(PENCIL_PLANE_STORAGE_KEY)); } catch (e) { return 'auto'; }
}

export function saveLastPlaneMode(mode, storage) {
  const m = normalizePencilPlaneMode(mode);
  const s = getStorage(storage);
  if (s) { try { s.setItem(PENCIL_PLANE_STORAGE_KEY, m); } catch (e) { /* brak miejsca / tryb prywatny */ } }
  return m;
}

// --- Baza płaszczyzny (ta sama konwencja co planeBasisFor w interaction.js: u×v = normal) ---
export function planeBasisForNormal(normal) {
  const n = normalizeDir(normal);
  if (!n) return null;
  const ref = Math.abs(n.y) > 0.9 ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 };
  const u = normalizeDir(cross(ref, n));
  const v = u ? normalizeDir(cross(n, u)) : null;
  if (!u || !v) return null;
  return { u, v };
}

// 'xz' = płaszczyzna pozioma (normalna Y), 'xy' = ściana (normalna Z), 'yz' = bok (normalna X).
export function kindFromNormal(normal) {
  const ax = dominantAxis(normal);
  if (ax === 'y') return 'xz';
  if (ax === 'z') return 'xy';
  if (ax === 'x') return 'yz';
  return 'auto';
}

export const MODE_NORMALS = Object.freeze({
  xz: Object.freeze({ x: 0, y: 1, z: 0 }),
  xy: Object.freeze({ x: 0, y: 0, z: 1 }),
  yz: Object.freeze({ x: 1, y: 0, z: 0 })
});

// Płaszczyzna przez punkt o zadanej normalnej; opcjonalny hintU wyznacza kierunek lokalnej osi X (u).
export function planeFromNormalPoint(normal, point, hintU) {
  const n = normalizeDir(normal), o = asVec(point);
  if (!n || !o) return null;
  let u = null, v = null;
  const hu = normalizeDir(hintU);
  if (hu && Math.abs(dot(hu, n)) < 0.999) {
    u = normalizeDir(sub(hu, scale(n, dot(hu, n))));
    v = u ? normalizeDir(cross(n, u)) : null;
  }
  if (!u || !v) {
    const b = planeBasisForNormal(n);
    if (!b) return null;
    u = b.u; v = b.v;
  }
  return {
    origin: roundVec(o, 1), normal: roundVec(n, 6), u: roundVec(u, 6), v: roundVec(v, 6),
    constant: round(-dot(n, o), 3)
  };
}

// Pionowa ściana zwrócona ku kamerze (normalna pozioma, przeciwna do poziomego kierunku patrzenia).
export function autoWallNormal(camDir) {
  const d = normalizeDir(camDir);
  if (!d) return { x: 0, y: 0, z: 1 };
  const h = Math.hypot(d.x, d.z);
  if (h < 1e-6) return { x: 0, y: 0, z: 1 };
  return { x: -d.x / h, y: 0, z: -d.z / h };
}

// Auto płaszczyzna wg kamery: patrzymy stromo w dół → podłoga XZ (y = 0), inaczej ściana wg kamery.
export function autoPlaneNormal(camDir) {
  const d = normalizeDir(camDir);
  if (!d || Math.abs(d.y) >= AUTO_FLOOR_VIEW) {
    return { normal: { x: 0, y: 1, z: 0 }, kind: 'xz', source: 'auto', labelKey: 'pencil.plane.xz' };
  }
  return { normal: autoWallNormal(d), kind: 'xy', source: 'auto', labelKey: 'pencil.plane.autoWall' };
}

// Płaszczyzna przez punkt wg trybu: 'auto' (wg kamery), 'xz' (podłoga), 'xy' (ściana), 'yz' (bok).
export function planeFromMode(mode, point, opts) {
  const m = normalizePencilPlaneMode(mode);
  const o = asVec(point);
  if (!o) return null;
  let normal, kind, source, labelKey;
  if (m === 'auto') {
    const a = autoPlaneNormal(opts && opts.camDir);
    normal = a.normal; kind = a.kind; source = 'auto'; labelKey = a.labelKey;
  } else {
    normal = MODE_NORMALS[m]; kind = m; source = 'forced'; labelKey = 'pencil.plane.' + m;
  }
  const plane = planeFromNormalPoint(normal, o);
  if (!plane) return null;
  return Object.assign(plane, { kind, source, labelKey, mode: m });
}

// Płaszczyzna w pustce (bez prowadnic): przez początek układu (podłoga y=0 / ściana z=0 / bok x=0 — jak na scenie).
export function basePlaneForMode(mode, opts) {
  const m = normalizePencilPlaneMode(mode);
  let normal, kind, source, labelKey;
  if (m === 'auto') {
    const a = autoPlaneNormal(opts && opts.camDir);
    normal = a.normal; kind = a.kind; source = 'auto'; labelKey = a.labelKey;
  } else {
    normal = MODE_NORMALS[m]; kind = m; source = 'forced'; labelKey = 'pencil.plane.' + m;
  }
  const plane = planeFromNormalPoint(normal, { x: 0, y: 0, z: 0 });
  if (!plane) return null;
  return Object.assign(plane, { kind, source, labelKey, mode: m });
}

// --- Płaszczyzna z prowadnic ---
// Przecięcie dwóch prowadnic: płaszczyzna rozpięta na ich kierunkach (normalna = d1 × d2).
export function planeFromDirections(point, d1, d2) {
  const o = asVec(point), a = normalizeDir(d1), b = normalizeDir(d2);
  if (!o || !a || !b) return null;
  let n = normalizeDir(cross(a, b));
  if (!n) return null; // prowadnice równoległe — brak jednoznacznej płaszczyzny
  const ax = dominantAxis(n);
  if (ax && n[ax] < -EPS) n = scale(n, -1);
  const u = a;
  const v = normalizeDir(cross(n, u));
  if (!v) return null;
  return {
    origin: roundVec(o, 1), normal: roundVec(n, 6), u: roundVec(u, 6), v: roundVec(v, 6),
    constant: round(-dot(n, o), 3), kind: kindFromNormal(n), source: 'intersection', labelKey: 'pencil.plane.guideIx'
  };
}

export function guidePlaneFromPair(point, g1, g2) {
  return planeFromDirections(point, g1 && g1.dir, g2 && g2.dir);
}

// Jedna prowadnica: płaszczyzna pionowa przez prowadnicę (normalna pozioma, prostopadła do jej rzutu).
// Prowadnica pionowa (brak składowej poziomej) → ściana wg kamery (Auto).
export function guidePlaneFromSingle(point, guide, opts) {
  const o = asVec(point), d = normalizeDir(guide && guide.dir);
  if (!o || !d) return null;
  const hx = d.x, hz = d.z;
  const hl = Math.hypot(hx, hz);
  if (hl > 1e-4) {
    const u = { x: hx / hl, y: 0, z: hz / hl };
    let n = normalizeDir(cross(u, { x: 0, y: 1, z: 0 }));
    if (!n) return null;
    let v = normalizeDir(cross(n, u));
    if (!v) return null;
    if (v.y < -EPS) { v = scale(v, -1); n = scale(n, -1); } // lokalne Y w górę (jak na ścianie)
    return {
      origin: roundVec(o, 1), normal: roundVec(n, 6), u: roundVec(u, 6), v: roundVec(v, 6),
      constant: round(-dot(n, o), 3), kind: kindFromNormal(n), source: 'guide', labelKey: 'pencil.plane.guide'
    };
  }
  const plane = planeFromNormalPoint(autoWallNormal(opts && opts.camDir), o);
  if (!plane) return null;
  return Object.assign(plane, { kind: kindFromNormal(plane.normal), source: 'guide', labelKey: 'pencil.plane.guide' });
}

// --- Rzutowanie i przecięcia ---
export function projectPointOnPlane(point, plane) {
  const p = asVec(point), n = normalizeDir(plane && plane.normal), o = asVec(plane && (plane.origin || plane.point));
  if (!p || !n || !o) return null;
  const dist = dot(sub(p, o), n);
  return roundVec(sub(p, scale(n, dist)), 1);
}

// Przecięcie promienia z płaszczyzną (tylko przed kamerą, t > 0). Zwraca { point, t } albo null.
export function intersectRayPlane(rayOrigin, rayDir, plane) {
  const o = asVec(rayOrigin), d = normalizeDir(rayDir), n = normalizeDir(plane && plane.normal);
  if (!o || !d || !n) return null;
  const denom = dot(d, n);
  if (Math.abs(denom) < 1e-9) return null;
  const po = asVec(plane.origin || plane.point);
  let t;
  if (po) t = dot(n, sub(po, o)) / denom;
  else if (Number.isFinite(Number(plane.constant))) t = -(dot(n, o) + Number(plane.constant)) / denom;
  else return null;
  if (!(t > 0)) return null;
  return { point: add(o, scale(d, t)), t };
}

// Najbliższy punkt na prowadnicy względem promienia kamery (3D, bez rzutowania na żadną płytę).
export function rayGuideClosest(rayOrigin, rayDir, guide) {
  const ro = asVec(rayOrigin), rd = normalizeDir(rayDir);
  const go = asVec(guide && guide.origin), gd = normalizeDir(guide && guide.dir);
  if (!ro || !rd || !go || !gd) return null;
  const w0 = sub(ro, go);
  const a = dot(rd, rd), b = dot(rd, gd), c = dot(gd, gd), d = dot(rd, w0), e = dot(gd, w0);
  const denom = a * c - b * b;
  let s, t;
  if (denom < 1e-9) { s = 0; t = dot(sub(go, ro), gd); }
  else { s = (b * e - c * d) / denom; t = (a * e - b * d) / denom; }
  if (s < 0) { s = 0; t = dot(sub(ro, go), gd); } // prowadnica za kamerą → najbliższy punkt względem kamery
  const point = add(go, scale(gd, t));
  const onRay = add(ro, scale(rd, s));
  return { point: roundVec(point, 1), distance: length(sub(point, onRay)), rayT: s, guideId: (guide && guide.id) || '' };
}

function rayToPoint(rayOrigin, rayDir, point) {
  const ro = asVec(rayOrigin), rd = normalizeDir(rayDir), p = asVec(point);
  if (!ro || !rd || !p) return null;
  const rayT = dot(sub(p, ro), rd);
  const onRay = add(ro, scale(rd, rayT));
  return { rayT, distance: length(sub(p, onRay)) };
}

// Kandydaci startu w pustce: przecięcia prowadnic (3D) i najbliższe punkty na prowadnicach.
// Każdy kandydat: { point, kind: 'intersection'|'guide', guideId, guideIds, dirs, distance, rayT }.
export function emptyGuideCandidates(rayOrigin, rayDir, guides, opts) {
  const o = opts || {};
  const tol = o.intersectionTol == null ? 0.5 : Math.abs(Number(o.intersectionTol) || 0);
  const list = (Array.isArray(guides) ? guides : []).filter((g) => asVec(g && g.origin) && normalizeDir(g && g.dir));
  const out = [];
  if (!asVec(rayOrigin) || !normalizeDir(rayDir) || !list.length) return out;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const p = guideIntersection(list[i], list[j], tol);
      if (!p) continue;
      const rp = rayToPoint(rayOrigin, rayDir, p);
      if (!rp || !(rp.rayT > 0)) continue;
      out.push({
        point: roundVec(p, 1), kind: 'intersection',
        guideId: list[i].id || '', guideIds: [list[i].id || '', list[j].id || ''],
        dirs: [normalizeDir(list[i].dir), normalizeDir(list[j].dir)],
        distance: rp.distance, rayT: rp.rayT
      });
    }
  }
  list.forEach((g) => {
    const c = rayGuideClosest(rayOrigin, rayDir, g);
    if (!c || !(c.rayT > 0)) return;
    out.push({
      point: c.point, kind: 'guide', guideId: c.guideId, guideIds: [c.guideId],
      dirs: [normalizeDir(g.dir)], distance: c.distance, rayT: c.rayT
    });
  });
  return out;
}

// Najlepszy start z prowadnic: przecięcie prowadnic ma pierwszeństwo, potem punkt na prowadnicy.
// Tolerancja w pikselach (opts.wpp = funkcja punkt→mm/px, jak worldPerPixel) albo w mm (opts.maxDist).
export function pickEmptyGuideSnap(rayOrigin, rayDir, guides, opts) {
  const o = opts || {};
  const tolPx = o.tolPx == null ? EMPTY_SNAP_PX : Math.max(0, Number(o.tolPx) || 0);
  const wpp = typeof o.wpp === 'function' ? o.wpp : null;
  const maxDist = Number.isFinite(Number(o.maxDist)) ? Number(o.maxDist) : Infinity;
  const cands = emptyGuideCandidates(rayOrigin, rayDir, guides, o);
  let bestIx = null, bestG = null;
  cands.forEach((c) => {
    const scaleMm = wpp ? Math.max(1e-6, Number(wpp(c.point)) || 1) : 1;
    const lim = wpp ? tolPx * scaleMm : maxDist;
    if (!(c.distance <= lim)) return;
    const score = c.distance / scaleMm;
    const cand = { point: c.point, kind: c.kind, guideId: c.guideId, guideIds: c.guideIds, dirs: c.dirs, distance: c.distance, pixelDist: round(score, 3) };
    if (c.kind === 'intersection') { if (!bestIx || score < bestIx.pixelDist) bestIx = cand; }
    else if (!bestG || score < bestG.pixelDist) bestG = cand;
  });
  return bestIx || bestG || null;
}

// Start Ołówka w pustce (kursor nie trafia w żadną powierzchnię).
// Wejście: { rayOrigin, rayDir, camDir, mode, guides, showGuides, tolPx, wpp }.
// Zwraca { point, kind: 'guide'|'intersection'|null, guideId, guideIds, snapped, plane, planeLabelKey, mode } albo null.
export function resolveEmptyStart(input) {
  const o = input || {};
  const ro = asVec(o.rayOrigin), rd = normalizeDir(o.rayDir);
  if (!ro || !rd) return null;
  const mode = normalizePencilPlaneMode(o.mode);
  const guides = Array.isArray(o.guides) ? o.guides : [];
  const useGuides = o.showGuides !== false && guides.length > 0;
  // 1) W pobliżu prowadnica / przecięcie dwóch prowadnic (3D — bez rzutowania na płytę).
  const gs = useGuides ? pickEmptyGuideSnap(ro, rd, guides, { tolPx: o.tolPx, wpp: o.wpp, maxDist: o.maxDist, intersectionTol: o.intersectionTol }) : null;
  if (gs) {
    const point = roundVec(gs.point, 1);
    let plane = null;
    if (mode !== 'auto') {
      plane = planeFromMode(mode, point, { camDir: o.camDir });
    } else if (gs.kind === 'intersection') {
      plane = (gs.dirs && gs.dirs.length >= 2) ? planeFromDirections(point, gs.dirs[0], gs.dirs[1]) : null;
    } else {
      plane = (gs.dirs && gs.dirs.length >= 1) ? guidePlaneFromSingle(point, { dir: gs.dirs[0] }, { camDir: o.camDir }) : null;
    }
    if (!plane) plane = planeFromMode('auto', point, { camDir: o.camDir });
    if (!plane) return null;
    return {
      point, kind: gs.kind, guideId: gs.guideId || null, guideIds: gs.guideIds || [],
      snapped: true, plane, planeLabelKey: plane.labelKey, startLabelKey: gs.kind === 'intersection' ? 'snap.kind.intersection' : 'snap.kind.guide',
      mode
    };
  }
  // 2) Brak prowadnic: punkt na płaszczyźnie wybranej w HUD (Auto = podłoga XZ albo ściana wg kamery).
  let plane;
  if (mode !== 'auto') {
    plane = basePlaneForMode(mode, { camDir: o.camDir });
    const hit = plane ? intersectRayPlane(ro, rd, plane) : null;
    if (!hit) return null;
    const through = planeFromMode(mode, hit.point, { camDir: o.camDir });
    return { point: roundVec(hit.point, 1), kind: null, guideId: null, guideIds: [], snapped: false, plane: through, planeLabelKey: through.labelKey, startLabelKey: null, mode };
  }
  plane = basePlaneForMode('auto', { camDir: o.camDir });
  let hit = plane ? intersectRayPlane(ro, rd, plane) : null;
  // S465: Auto w pustce — gdy kamera jest nad podloga i patrzy w dol (lub sciana wg kamery wypada gleboko pod podloga),
  // wybierz podloge XZ. Wczesniej defaultowy widok 3/4 wybieral "Sciane wg kamery" i plyta ladowala pod podloga.
  if (hit && plane && plane.kind !== 'xz') {
    const d = normalizeDir(o.camDir);
    const floor = planeFromNormalPoint(MODE_NORMALS.xz, { x: 0, y: 0, z: 0 });
    const fh = floor ? intersectRayPlane(ro, rd, floor) : null;
    const lookingDown = !!(d && d.y <= -AUTO_FLOOR_VIEW);
    const underFloor = hit.point.y < -50;
    if (fh && ro.y >= 0 && (lookingDown || underFloor)) {
      plane = Object.assign(floor, { kind: 'xz', source: 'auto', labelKey: 'pencil.plane.xz', mode: 'auto' });
      hit = fh;
    }
  }
  if (!hit) {
    // np. kamera pod podłogą y=0 → Auto próbuje ściany wg kamery.
    const wall = planeFromNormalPoint(autoWallNormal(o.camDir), { x: 0, y: 0, z: 0 });
    if (wall) {
      const h2 = intersectRayPlane(ro, rd, wall);
      if (h2) {
        plane = Object.assign(wall, { kind: kindFromNormal(wall.normal), source: 'auto', labelKey: 'pencil.plane.autoWall', mode: 'auto' });
        hit = h2;
      }
    }
  }
  if (!hit) return null;
  const through = planeFromNormalPoint(plane.normal, hit.point);
  const outPlane = Object.assign({}, through, { kind: plane.kind, source: plane.source, labelKey: plane.labelKey, mode: 'auto' });
  return { point: roundVec(hit.point, 1), kind: null, guideId: null, guideIds: [], snapped: false, plane: outPlane, planeLabelKey: outPlane.labelKey, startLabelKey: null, mode: 'auto' };
}

// Snap do siatki na płaszczyźnie rysowania (10 mm w układzie origin/u/v — siatka przesuwa się z punktem startu).
export function snapPointToGrid(point, plane, step) {
  const p = asVec(point), o = asVec(plane && (plane.origin || plane.point));
  const u = normalizeDir(plane && plane.u), v = normalizeDir(plane && plane.v);
  if (!p || !o || !u || !v) return null;
  const st = Number(step) > 0 ? Number(step) : GRID_STEP;
  const rel = sub(p, o);
  const su = Math.round(dot(rel, u) / st) * st;
  const sv = Math.round(dot(rel, v) / st) * st;
  return roundVec(add(o, add(scale(u, su), scale(v, sv))), 1);
}

// Kąt euler XYZ (radiany) z bazy lokalnej płyty [u v normal] — zgodny z THREE.Euler().setFromQuaternion(makeBasis).
export function eulerFromBasis(u, v, n) {
  const U = asVec(u), V = asVec(v), N = asVec(n);
  if (!U || !V || !N) return null;
  const m13 = N.x, m23 = N.y, m33 = N.z, m12 = V.x, m11 = U.x, m32 = V.z, m22 = V.y;
  const y = Math.asin(clampUnit(m13));
  let x, z;
  if (Math.abs(m13) < 0.9999999) { x = Math.atan2(-m23, m33); z = Math.atan2(-m12, m11); }
  else { x = Math.atan2(m32, m22); z = 0; }
  return { x, y, z };
}
