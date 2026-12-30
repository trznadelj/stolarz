// S419: linie (zwykłe krawędzie) i płaszczyzny (twarze) — jak w SketchUpie.
// Czysta logika (bez DOM): dane, snap, wykrywanie zamkniętych pętli planarnych, wyciąganie (push/pull) w płytę.
// Linie pomocnicze (guides) NIE tworzą twarzy — tylko state.lines (krawędzie).
import * as THREE from 'three';
import * as store from './store.js';
import { t } from './i18n.js';

export const LINE_SNAP_TOL = 1.5;   // mm — tolerancja łączenia końców (pętla / snap)
export const PLANE_TOL = 2.0;       // mm — tolerancja planarności pętli (twarz)
export const FACE_MIN_AREA = 100;   // mm² — mniejsze pętle nie tworzą twarzy
export const DEFAULT_EXTRUDE_T = 18; // mm — domyślna grubość płyty po wyciągnięciu

const V = (p) => new THREE.Vector3(Number(p && p.x) || 0, Number(p && p.y) || 0, Number(p && p.z) || 0);
const toObj = (v) => ({ x: Math.round(v.x * 100) / 100, y: Math.round(v.y * 100) / 100, z: Math.round(v.z * 100) / 100 });

export function linesOf(state) { return (state && Array.isArray(state.lines)) ? state.lines : []; }
export function facesOf(state) { return (state && Array.isArray(state.faces)) ? state.faces : []; }

export function lineLength(l) {
  if (!l) return 0;
  return Math.round(V(l.b).distanceTo(V(l.a)) * 100) / 100;
}

export function ensureLineData(st) {
  const s = st || store.state;
  if (!s) return null;
  if (!Array.isArray(s.lines)) s.lines = [];
  if (!Array.isArray(s.faces)) s.faces = [];
  if (!Array.isArray(s.hiddenFaces)) s.hiddenFaces = []; // S697: ukryte (usunięte) twarze — pętle, które nie odtwarzają się w rebuildFaces
  return s;
}

// Dodaje linię (krawędź) do projektu. Zwraca element linii.
export function addLine(a, b, opts) {
  const s = ensureLineData();
  if (!s) return null;
  const A = V(a), B = V(b);
  if (A.distanceTo(B) < 0.05) return null;
  const line = { id: store.newId('ln'), a: toObj(A), b: toObj(B) };
  if (opts && opts.kind) line.kind = opts.kind;
  s.lines.push(line);
  return line;
}

// Usuwa linie po id (zwraca liczbę usuniętych). Twarze przeliczane są przez rebuildFaces.
export function removeLines(ids) {
  const s = ensureLineData();
  if (!s) return 0;
  const set = new Set(Array.isArray(ids) ? ids : [ids]);
  const before = s.lines.length;
  s.lines = s.lines.filter((l) => l && !set.has(l.id));
  // twarze, których krawędzie zniknęły, też znikają (przeliczenie niżej i tak je odtworzy)
  s.faces = (s.faces || []).filter((f) => !(f.lineIds || []).some((id) => set.has(id)));
  return before - s.lines.length;
}

// S697: klucz pętli (posortowane id linii) — stabilny między rebuildFaces.
export function faceLoopKey(lineIds) { return (lineIds || []).slice().sort().join(','); }
// S697: usuwa twarz (płaszczyznę), zostawiając linie; zapamiętuje pętlę w hiddenFaces, żeby rebuildFaces jej nie odtworzyło.
export function deleteFace(id) {
  const s = ensureLineData();
  if (!s) return 0;
  const f = (s.faces || []).find((x) => x && x.id === id);
  if (!f) return 0;
  const key = faceLoopKey(f.lineIds);
  if (key) { if (!Array.isArray(s.hiddenFaces)) s.hiddenFaces = []; if (s.hiddenFaces.indexOf(key) < 0) s.hiddenFaces.push(key); }
  s.faces = s.faces.filter((x) => x && x.id !== id);
  return 1;
}
function removeFaces(ids) {
  const s = ensureLineData();
  if (!s) return 0;
  const set = new Set(Array.isArray(ids) ? ids : [ids]);
  const before = s.faces.length;
  s.faces = s.faces.filter((f) => f && !set.has(f.id));
  return before - s.faces.length;
}

// --- geometria: płaszczyzna pętli, pole, normalna (Newell) ---
export function faceNormal(pts) {
  const P = (pts || []).map(V);
  if (P.length < 3) return new THREE.Vector3(0, 1, 0);
  const n = new THREE.Vector3();
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    n.x += (a.y - b.y) * (a.z + b.z);
    n.y += (a.z - b.z) * (a.x + b.x);
    n.z += (a.x - b.x) * (a.y + b.y);
  }
  if (n.lengthSq() < 1e-12) return new THREE.Vector3(0, 1, 0);
  return n.normalize();
}

export function faceArea(pts) {
  const P = (pts || []).map(V);
  if (P.length < 3) return 0;
  const n = faceNormal(pts);
  const c = new THREE.Vector3();
  P.forEach((p) => c.add(p));
  c.multiplyScalar(1 / P.length);
  let sum = 0;
  for (let i = 0; i < P.length; i++) {
    const va = P[i].clone().sub(c), vb = P[(i + 1) % P.length].clone().sub(c);
    sum += va.cross(vb).dot(n);
  }
  return Math.abs(sum) / 2;
}

// Baza płaszczyzny: origin w pierwszym punkcie, u/v w płaszczyźnie, n = normalna.
export function faceBasis(pts) {
  const P = (pts || []).map(V);
  const n = faceNormal(pts);
  const up = Math.abs(n.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(up, n);
  if (u.lengthSq() < 1e-9) u.set(1, 0, 0);
  u.normalize();
  const v = new THREE.Vector3().crossVectors(n, u).normalize();
  return { o: P[0] || new THREE.Vector3(), u, v, n };
}

export function isPlanarLoop(pts, tol) {
  const P = (pts || []).map(V);
  if (P.length < 3) return false;
  const n = faceNormal(pts);
  if (!(n.lengthSq() > 0)) return false;
  const c = new THREE.Vector3();
  P.forEach((p) => c.add(p));
  c.multiplyScalar(1 / P.length);
  const tt = tol != null ? tol : PLANE_TOL;
  return P.every((p) => Math.abs(p.clone().sub(c).dot(n)) <= tt);
}

// --- snap: koniec / środek / krawędź / przecięcie ---
export function pointSegInfo(p, a, b) {
  const A = V(a), B = V(b), P = V(p);
  const ab = B.clone().sub(A);
  const len2 = ab.lengthSq();
  const tt = len2 > 1e-9 ? Math.max(0, Math.min(1, P.clone().sub(A).dot(ab) / len2)) : 0;
  const q = A.clone().addScaledVector(ab, tt);
  return { t: tt, point: q, dist: q.distanceTo(P) };
}

// Najbliższy punkt na krawędziach (koniec / środek / dowolny punkt na linii). Zwraca { point, kind, lineId, dist }.
export function snapToLines(p, lines, tol, opts) {
  const P = V(p);
  const tt = tol != null ? tol : LINE_SNAP_TOL;
  const o = opts || {};
  let best = null;
  (lines || []).forEach((l) => {
    if (!l) return;
    const A = V(l.a), B = V(l.b);
    const da = A.distanceTo(P), db = B.distanceTo(P);
    if (da <= tt && (!best || da < best.dist)) best = { point: A.clone(), kind: 'end', lineId: l.id, dist: da };
    if (db <= tt && (!best || db < best.dist)) best = { point: B.clone(), kind: 'end', lineId: l.id, dist: db };
    const mid = A.clone().add(B).multiplyScalar(0.5);
    const dm = mid.distanceTo(P);
    if (o.midpoints !== false && dm <= tt && (!best || dm < best.dist)) best = { point: mid.clone(), kind: 'mid', lineId: l.id, dist: dm };
    const info = pointSegInfo(P, A, B);
    if (info.dist <= tt && info.t > 0.02 && info.t < 0.98 && (!best || info.dist < best.dist)) best = { point: info.point.clone(), kind: 'on', lineId: l.id, dist: info.dist };
  });
  return best;
}

// Oś (X czerwona, Z zielona pozioma, Y niebieska pion) — rzut punktu na linię osi przez bazę.
export function constrainToAxis(point, base, axis) {
  const P = V(point), B = V(base);
  const ax = axis === 'x' ? new THREE.Vector3(1, 0, 0) : (axis === 'z' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0));
  const d = P.clone().sub(B);
  return B.clone().addScaledVector(ax, d.dot(ax));
}

// S465: wpisywanie dlugosci odcinka z klawiatury (Linia — liczba + Enter).
export function parseLineLength(typed) {
  const s = String(typed == null ? '' : typed).replace(',', '.').trim();
  if (!s || s === '.' || s === '-') return 0;
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// Punkt konca odcinka o zadanej dlugosci: kierunek z ostatniego punktu do kursora (lub osi zablokowanej strzalka).
export function lineTargetAtLength(last, hover, axis, length) {
  const len = Number(length);
  if (!(len > 0.01)) return null;
  const A = V(last);
  let dir = hover ? V(hover).sub(A) : new THREE.Vector3();
  if (axis === 'x' || axis === 'y' || axis === 'z') {
    const ax = axis === 'x' ? new THREE.Vector3(1, 0, 0) : (axis === 'y' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1));
    const d = dir.dot(ax);
    dir = ax.multiplyScalar(d >= 0 ? 1 : -1);
  }
  if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0);
  dir.normalize();
  return A.addScaledVector(dir, len);
}

// --- pętle: wykrywanie zamkniętych pętli z linii (krawędzie dzielone między pętle) ---
function endpointsKey(p, tol) {
  return Math.round(p.x / tol) + ',' + Math.round(p.y / tol) + ',' + Math.round(p.z / tol);
}

// Zwraca listę pętli: [{ lineIds:[...], pts:[{x,y,z}] }] — pętle zamknięte i planarne, ≥3 krawędzie.
export function detectLoops(lines, opts) {
  const o = opts || {};
  const tol = Number(o.tol) || LINE_SNAP_TOL;
  const L = (lines || []).filter((l) => l && l.a && l.b);
  if (L.length < 3) return [];
  // węzły: grupuj końce w odległości tol (przeszukiwanie zachłanne)
  const nodes = [];
  const nodeOf = (p) => {
    const P = V(p);
    for (let i = 0; i < nodes.length; i++) if (nodes[i].p.distanceTo(P) <= tol) return i;
    nodes.push({ p: P.clone() });
    return nodes.length - 1;
  };
  const edges = L.map((l) => ({ id: l.id, u: nodeOf(l.a), v: nodeOf(l.b) })).filter((e) => e.u !== e.v);
  if (edges.length < 3) return [];
  // krawędzie w grafie (zdejmujemy pętle po jednej — pętle rozłączne krawędziowo)
  const adj = new Map();
  const addAdj = (a, b, ei) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push({ to: b, ei }); };
  edges.forEach((e, i) => { addAdj(e.u, e.v, i); addAdj(e.v, e.u, i); });
  const used = new Array(edges.length).fill(false);
  const loops = [];
  const findPath = (from, to, skipEi) => {
    const prev = new Map();
    const q = [from];
    prev.set(from, null);
    while (q.length) {
      const cur = q.shift();
      if (cur === to) break;
      for (const nb of (adj.get(cur) || [])) {
        if (used[nb.ei] || nb.ei === skipEi) continue;
        if (prev.has(nb.to)) continue;
        prev.set(nb.to, { from: cur, ei: nb.ei });
        q.push(nb.to);
      }
    }
    if (!prev.has(to)) return null;
    const path = [];
    let cur = to;
    while (prev.get(cur)) { const st = prev.get(cur); path.push(st.ei); cur = st.from; }
    return path.reverse();
  };
  for (let i = 0; i < edges.length; i++) {
    if (used[i]) continue;
    const e = edges[i];
    const path = findPath(e.v, e.u, i);
    if (!path || !path.length) continue;
    const ids = [e.id].concat(path.map((ei) => edges[ei].id));
    if (new Set(ids).size < 3) continue;
    // kolejność punktów: e.u → e.v, potem ścieżka od e.v do e.u (bez powtórzonego końca)
    const pts = [nodes[e.u].p.clone(), nodes[e.v].p.clone()];
    let cur = e.v;
    for (const ei of path) {
      const ee = edges[ei];
      const next = ee.u === cur ? ee.v : ee.u;
      pts.push(nodes[next].p.clone());
      cur = next;
    }
    // usuń powtórzony koniec (= początek) i ewentualne duplikaty
    let ordered = pts.filter((p, idx, arr) => idx === 0 || p.distanceTo(arr[idx - 1]) > 1e-6);
    if (ordered.length > 1 && ordered[0].distanceTo(ordered[ordered.length - 1]) <= 1e-6) ordered.pop();
    if (ordered.length < 3) continue;
    if (!isPlanarLoop(ordered, o.planeTol)) continue;
    const area = faceArea(ordered);
    if (!(area > FACE_MIN_AREA)) continue;
    // oznacz krawędzie pętli jako użyte
    used[i] = true;
    path.forEach((ei) => { used[ei] = true; });
    loops.push({ lineIds: ids, pts: ordered.map(toObj), area });
  }
  return loops;
}

// Przelicza twarze z linii: auto-tworzenie przy zamknięciu pętli, usuwanie gdy pętla znika.
// Zachowuje id twarzy dla tej samej pętli (klucz = posortowane id linii).
export function rebuildFaces(opts) {
  const s = ensureLineData();
  if (!s) return [];
  const hidden = new Set(Array.isArray(s.hiddenFaces) ? s.hiddenFaces : []); // S697: usunięte twarze nie wracają przy przeliczaniu
  const loops = detectLoops(s.lines, opts).filter((lp) => !hidden.has(faceLoopKey(lp.lineIds)));
  const prev = new Map((s.faces || []).map((f) => [faceLoopKey(f.lineIds), f]));
  const moved = new Set();
  const faces = loops.map((lp) => {
    const n = faceNormal(lp.pts);
    const key = lp.lineIds.slice().sort().join(',');
    const old = prev.get(key);
    if (old) moved.add(key);
    const g = old || { id: store.newId('fc') };
    return { id: g.id, pts: lp.pts, normal: toObj(n), lineIds: lp.lineIds, area: Math.round(lp.area * 100) / 100 };
  });
  s.faces = faces;
  return faces;
}

// Właściwości twarzy do propsów: pole mm² i cm².
export function faceAreaInfo(pts) {
  const a = faceArea(pts);
  return { mm2: Math.round(a), cm2: Math.round(a / 100 * 100) / 100, m2: Math.round(a / 1e6 * 100) / 100 };
}

// --- PUSH/PULL: wyciąga twarz w płytę (panel poly o grubości t) — jak w SketchUpie ---
// Dodaje panel do state.elements (bez grupy), linie i twarz zostają. Zwraca nowy element (albo null).
export function extrudeFace(face, thickness, opts) {
  const s = ensureLineData();
  if (!s || !face || !Array.isArray(face.pts) || face.pts.length < 3) return null;
  const o = opts || {};
  const raw = (thickness == null || thickness === '') ? DEFAULT_EXTRUDE_T : Number(thickness);
  if (!Number.isFinite(raw) || Math.abs(raw) < 0.01) return null;
  // S433: znak grubości = kierunek wyciągania (ujemna = w dół / przeciwnie do dir), nie jest gubiony przez abs().
  // Płyta ma zawsze dodatnią grubość fizyczną (T), a o stronę wyciągnięcia decyduje outDir.
  const signed = raw;
  const T = Math.abs(signed);
  const P = face.pts.map(V);
  const n = faceNormal(face.pts);
  // orientacja normalnej: dla twarzy poziomej wyciągaj w górę (dodatnia grubość = w górę, ujemna = w dół)
  const dir = (Math.abs(n.y) > 0.5 && n.y < 0) ? n.clone().negate() : n.clone();
  const outDir = signed < 0 ? dir.clone().negate() : dir.clone();
  const up = Math.abs(dir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const ub = new THREE.Vector3().crossVectors(up, dir);
  if (ub.lengthSq() < 1e-9) ub.set(1, 0, 0);
  ub.normalize();
  const vb = new THREE.Vector3().crossVectors(dir, ub).normalize();
  const basis = { o: P[0], u: ub, v: vb, n: dir };
  // lokalne 2D punktów pętli w bazie (u, v) — jak el.poly (znormalizowane do środka bbox)
  const uv = P.map((p) => ({ x: p.clone().sub(basis.o).dot(basis.u), y: p.clone().sub(basis.o).dot(basis.v) }));
  const xs = uv.map((q) => q.x), ys = uv.map((q) => q.y);
  const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
  const y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
  const w = Math.round((x1 - x0) * 10) / 10, h = Math.round((y1 - y0) * 10) / 10;
  if (!(w > 0.5 && h > 0.5)) return null;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let poly = uv.map((q) => [Math.round((q.x - cx) * 100) / 100, Math.round((q.y - cy) * 100) / 100]);
  if (signedArea2(poly) < 0) poly = poly.slice().reverse(); // S422: płyta poly zawsze CCW (poprawne normalne/ściany w 3D)
  // środek płyty: środek bbox pętli + kierunek wyciągania * (grubość/2) (ujemna grubość = w drugą stronę)
  const centerLocal = basis.o.clone().addScaledVector(basis.u, cx).addScaledVector(basis.v, cy);
  const center = centerLocal.addScaledVector(outDir, T / 2);
  const m = new THREE.Matrix4().makeBasis(basis.u, basis.v, dir);
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  const eul = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  const mats = (s.materials && s.materials.length) ? s.materials : [];
  const matId = o.materialId || (mats[0] && mats[0].id) || undefined;
  const el = store.newPanel({
    name: o.name || t('lines.extrudeName'), width: w, height: h, thickness: T,
    materialId: matId, grain: 0, poly,
    edgeBanding: { top: true, bottom: true, left: true, right: true },
    transform: { x: Math.round(center.x * 100) / 100, y: Math.round(center.y * 100) / 100, z: Math.round(center.z * 100) / 100, rx: eul.x, ry: eul.y, rz: eul.z }
  });
  el.origin = 'extrude';
  el.solid = true; // S516: bryla wyciagnieta z 2D — zaznaczalna jako element (ma pierwszenstwo przed starym face/liniami, gdy blizej)
  el.extrudeFace = face.id || null;
  el.extrudeSign = signed < 0 ? -1 : 1; // S433: kierunek wyciągnięcia (1 = wzdłuż dir, -1 = przeciwnie)
  s.elements.push(el);
  return el;
}

// S422: pole 2D (znak = orientacja) — do normalizacji kolejności punktów płyty poly (CCW).
export function signedArea2(poly) {
  let a = 0;
  for (let i = 0; i < (poly || []).length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

// S422: baza płyty/twarzy (u, v, n) — jak w extrudeFace (dla poziomej twarzy n w górę) + punkty 2D w kolejności CCW.
export function prismBasis(pts) {
  const P = (pts || []).map(V);
  const n = faceNormal(pts);
  const dir = (Math.abs(n.y) > 0.5 && n.y < 0) ? n.clone().negate() : n.clone();
  const up = Math.abs(dir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  let u = new THREE.Vector3().crossVectors(up, dir);
  if (u.lengthSq() < 1e-9) u.set(1, 0, 0);
  u.normalize();
  const v = new THREE.Vector3().crossVectors(dir, u).normalize();
  const o = P[0] || new THREE.Vector3();
  let uv = P.map((p) => ({ x: p.clone().sub(o).dot(u), y: p.clone().sub(o).dot(v) }));
  if (signedArea2(uv.map((q) => [q.x, q.y])) < 0) uv = uv.reverse();
  return { o, u, v, n: dir, uv };
}

// S422: pełna bryła podglądu wyciągania (push/pull): górna i dolna podstawa + wszystkie ściany boczne,
// jednolita orientacja CCW i poprawne normalne (oświetlenie). Grubość ujemna = w drugą stronę normalnej.
export function facePrismGeometry(pts, thickness) {
  const t = Number(thickness) || 0;
  if (!(Math.abs(t) >= 0.01) || !Array.isArray(pts) || pts.length < 3) return null;
  const depth = Math.abs(t);
  const zShift = t < 0 ? -depth : 0;
  const b = prismBasis(pts);
  const uv = b.uv, nPts = uv.length;
  const pos = [];
  const put = (q, z) => {
    const w = b.o.clone().addScaledVector(b.u, q.x).addScaledVector(b.v, q.y).addScaledVector(b.n, z + zShift);
    pos.push(w.x, w.y, w.z);
  };
  // podstawy: triangulacja ShapeUtils (dowolny wielokąt, także wklęsły)
  const contour = uv.map((q) => new THREE.Vector2(q.x, q.y));
  let tris = [];
  try { tris = THREE.ShapeUtils.triangulateShape(contour, []); } catch (e) { tris = []; }
  if (!tris || !tris.length) { for (let i = 1; i + 1 < nPts; i++) tris.push([0, i, i + 1]); }
  tris.forEach((tri) => {
    let [a, c2, c3] = tri;
    const cr = (uv[c2].x - uv[a].x) * (uv[c3].y - uv[a].y) - (uv[c2].y - uv[a].y) * (uv[c3].x - uv[a].x);
    if (cr < 0) { const tmp = c2; c2 = c3; c3 = tmp; } // wymuś CCW
    // górna podstawa (z = depth, normalna +n): CCW
    put(uv[a], depth); put(uv[c2], depth); put(uv[c3], depth);
    // dolna podstawa (z = 0, normalna −n): CW
    put(uv[a], 0); put(uv[c3], 0); put(uv[c2], 0);
  });
  // ściany boczne: po jednym czworokącie na krawędź (dwa trójkąty, normalna na zewnątrz)
  for (let i = 0; i < nPts; i++) {
    const a = uv[i], c2 = uv[(i + 1) % nPts];
    put(a, 0); put(c2, 0); put(c2, depth);
    put(a, 0); put(c2, depth); put(a, depth);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// S422: snap grubości do siatki przy przeciąganiu (gridSize 0 = brak siatki → 1 mm). Wpis z klawiatury bez snapu.
export function snapThicknessToGrid(t, gridSize) {
  const g = Number(gridSize) || 0;
  const v = Number(t) || 0;
  if (!(g > 0)) return Math.round(v);
  const r = Math.round(v / g) * g;
  return Object.is(r, -0) ? 0 : r;
}
