import * as THREE from 'three';
import { membersForScope } from './selection-hierarchy.js'; // S693: zaznaczanie hierarchiczne

// S356: narzędzie „Obróć" (rotate, jak w SketchUpie) — pierścienie obrotu wokół osi X/Y/Z w środku bryły
// + czysta matematyka obrotu (kąt wokół osi świata, snap 15°/90°/Alt, wpisywanie kąta, kąt między ramionami).
export const ROTATE_AXIS_COLORS = { x: 0xef4444, y: 0x22c55e, z: 0x3b82f6 };
export const ROTATE_SNAP_STEP = 15;   // domyślny snap (stopnie)
export const ROTATE_COARSE_STEP = 90; // Shift: krok 90°
export const ROTATE_ALT_STEP = 0.1;   // Alt: swobodnie (krok 0,1°)
export const ROTATE_MIN_RADIUS = 72;
export const ROTATE_MAX_RADIUS = 750;
export const ROTATE_GROUP_MAX_RADIUS = 900;
export const ROTATE_HOVER_COLOR = 0xffd166;

const AXIS_VECS = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1)
};

export function rotateAxisVec(axis) {
  const v = AXIS_VECS[axis] || AXIS_VECS.z;
  return v.clone();
}

export function isRotateAxis(axis) {
  return axis === 'x' || axis === 'y' || axis === 'z';
}

// Każdy element z transformacją (poza łącznikami) można obrócić.
export function isRotateTarget(el) {
  if (!el || !el.transform) return false;
  return ['confirmat', 'eccentric', 'through'].indexOf(el.type) < 0;
}

export function rotateDims(el) {
  const w = Number(el.width) || 100;
  const h = Number(el.height) || 100;
  const z = (el.type === 'panel' || el.type === 'door')
    ? (Number(el.thickness) || 18)
    : (Number(el.depth) || Number(el.thickness) || 180);
  return { x: w, y: h, z };
}

export function rotateCenter(el) {
  const t = (el && el.transform) || {};
  return new THREE.Vector3(Number(t.x) || 0, Number(t.y) || 0, Number(t.z) || 0);
}

// Promień pierścieni: otacza bryłę elementu (połowa przekątnej), z sensownymi granicami.
export function rotateRadiusForDims(d) {
  const halfDiag = 0.5 * Math.sqrt((d.x || 0) * (d.x || 0) + (d.y || 0) * (d.y || 0) + (d.z || 0) * (d.z || 0));
  const r = halfDiag * 1.1;
  return Math.min(ROTATE_MAX_RADIUS, Math.max(ROTATE_MIN_RADIUS, r));
}

export function elementRotateRadius(el) {
  return rotateRadiusForDims(rotateDims(el));
}

// Wybór celu obrotu: pojedynczy element albo cała grupa (groupId + pickedGroup, jak przy przeciąganiu).
// Zwraca { members, center, radius, group } lub null.
export function rotateTargetInfo(el, elements, pickedGroup, opts) {
  if (!isRotateTarget(el)) return null;
  const list = Array.isArray(elements) ? elements : [];
  const o = opts || {};
  let members = [el];
  let group = false;
  if (o.scope && o.groups) {
    const sc = membersForScope(el, list, o.groups, o.scope).filter((x) => isRotateTarget(x));
    if (sc.length) { members = sc; group = sc.length > 1; }
  } else if (pickedGroup && el.groupId) {
    const gm = list.filter((x) => x && x.groupId === el.groupId && isRotateTarget(x));
    if (gm.length) { members = gm; group = gm.length > 1; }
  }
  if (members.length === 1) {
    return { members, center: rotateCenter(el), radius: elementRotateRadius(el), group: false };
  }
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  members.forEach((m) => {
    const c = rotateCenter(m);
    const d = rotateDims(m);
    minX = Math.min(minX, c.x - d.x / 2); maxX = Math.max(maxX, c.x + d.x / 2);
    minY = Math.min(minY, c.y - d.y / 2); maxY = Math.max(maxY, c.y + d.y / 2);
    minZ = Math.min(minZ, c.z - d.z / 2); maxZ = Math.max(maxZ, c.z + d.z / 2);
  });
  const center = new THREE.Vector3((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
  const halfDiag = 0.5 * Math.sqrt((maxX - minX) * (maxX - minX) + (maxY - minY) * (maxY - minY) + (maxZ - minZ) * (maxZ - minZ));
  const radius = Math.min(ROTATE_GROUP_MAX_RADIUS, Math.max(ROTATE_MIN_RADIUS, halfDiag * 1.08));
  return { members, center, radius, group };
}

// 3 pierścienie (X czerwony, Y zielony, Z niebieski) w środku bryły; płaskie meshe do raycastu.
export function createRotateGizmo(center, radius, opts) {
  const o = opts || {};
  const group = new THREE.Group();
  group.name = 'rotate-gizmo';
  const meshes = [];
  const specs = [];
  const c = new THREE.Vector3(center.x, center.y, center.z);
  const r = Math.max(1, Number(radius) || 120);
  const tube = Math.max(5, r * 0.03);
  ['x', 'y', 'z'].forEach((axis) => {
    const color = ROTATE_AXIS_COLORS[axis];
    const mat = new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true, opacity: 0.9, fog: false, toneMapped: false });
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), rotateAxisVec(axis));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 72), mat);
    ring.position.copy(c);
    ring.quaternion.copy(quat);
    ring.renderOrder = 2500;
    ring.userData.rotateHandle = true;
    ring.userData.rotateAxis = axis;
    ring.userData.rotateBaseColor = color;
    if (o.elId) ring.userData.rotateEl = o.elId;
    group.add(ring);
    meshes.push(ring);
    specs.push({ axis, color, quat, radius: r, center: c.clone() });
  });
  return { group, meshes, specs };
}

// Kwaternion z transformacji elementu (Euler XYZ — tak jak renderuje scena).
export function quatFromTransform(tr) {
  const t = tr || {};
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0, 'XYZ'));
}

// Obrót kwaternionu wokół osi świata (pre-multiplikacja): qNew = Q(axis, angle) * qOld.
export function rotateQuaternionAroundAxis(qOld, axis, angle) {
  const q = new THREE.Quaternion().setFromAxisAngle(rotateAxisVec(axis), angle);
  return q.multiply(qOld || new THREE.Quaternion());
}

export function rotatePointAroundAxis(p, pivot, axis, angle) {
  const v = new THREE.Vector3(p.x - pivot.x, p.y - pivot.y, p.z - pivot.z);
  v.applyAxisAngle(rotateAxisVec(axis), angle);
  return { x: pivot.x + v.x, y: pivot.y + v.y, z: pivot.z + v.z };
}

function cleanEulerVal(v) {
  const x = Number(v) || 0;
  return Math.abs(x) < 1e-9 ? 0 : x;
}

// Obraca element o kąt (radiany) wokół osi świata; zapisuje rx/ry/rz (Euler XYZ).
// orig = { rx, ry, rz } — stan początkowego przeciągania (żeby nie kumulować błędów).
export function applyElementRotation(el, axis, angle, orig) {
  if (!el || !el.transform || !isRotateAxis(axis)) return null;
  const base = orig || el.transform;
  const qOld = quatFromTransform(base);
  const qNew = rotateQuaternionAroundAxis(qOld, axis, angle);
  const e = new THREE.Euler().setFromQuaternion(qNew, 'XYZ');
  el.transform.rx = cleanEulerVal(e.x);
  el.transform.ry = cleanEulerVal(e.y);
  el.transform.rz = cleanEulerVal(e.z);
  return el.transform;
}

// Obraca całą grupę wokół wspólnego środka (pozycje + orientacje członków).
// origs = { [id]: { x, y, z, rx, ry, rz } }.
export function applyGroupRotation(members, axis, angle, origs, pivot) {
  if (!Array.isArray(members) || !isRotateAxis(axis) || !pivot) return false;
  const map = origs || {};
  members.forEach((m) => {
    if (!m || !m.transform) return;
    const o = map[m.id] || m.transform;
    const p = rotatePointAroundAxis({ x: o.x || 0, y: o.y || 0, z: o.z || 0 }, pivot, axis, angle);
    m.transform.x = p.x;
    m.transform.y = p.y;
    m.transform.z = p.z;
    applyElementRotation(m, axis, angle, o);
  });
  return true;
}

// Tolerancja: domyślnie snap 15°, Shift = 90°, Alt = swobodnie (0,1°).
export function quantizeRotateDeg(deg, opts) {
  const d = Number(deg) || 0;
  const o = opts || {};
  if (o.altKey) return Math.round(d / ROTATE_ALT_STEP) * ROTATE_ALT_STEP;
  const step = o.shiftKey ? ROTATE_COARSE_STEP : ROTATE_SNAP_STEP;
  const r = Math.round(d / step) * step;
  return Object.is(r, -0) ? 0 : r;
}

export function parseRotateDeg(str) {
  const s = String(str == null ? '' : str).trim().replace(',', '.').replace(/[°\s]/g, '');
  if (!s || !/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : null;
}

export function formatRotateDeg(deg) {
  const v = Math.round((Number(deg) || 0) * 10) / 10;
  const s = Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : v.toFixed(1);
  return s + '°';
}

// Przechwycenie klawiszy podczas przeciągania pierścienia (jak S350):
// cyfry/./Backspace budują kąt, Enter ustawia, Esc anuluje; X/R/R* nie przełączają narzędzia.
export function typedRotateKey(typed, key) {
  const cur = typed || '';
  if (/^[0-9]$/.test(key)) return { typed: cur + key, action: 'input' };
  if (key === '.' || key === ',') {
    if (cur && !/[.,]/.test(cur)) return { typed: cur + '.', action: 'input' };
    return { typed: cur, action: 'input' };
  }
  if (key === 'Backspace') return { typed: cur.slice(0, -1), action: 'input' };
  if (key === 'Enter') {
    if (!cur) return { typed: cur, action: 'noop' };
    const value = parseRotateDeg(cur);
    return { typed: cur, action: value == null ? 'noop' : 'apply', value };
  }
  if (key === 'Escape') return { typed: cur, action: 'cancel' };
  if (/^[xX*rR]$/.test(key)) return { typed: cur, action: 'swallow' };
  return null;
}

// Rzut promienia na płaszczyznę prostopadłą do osi obrotu przez środek bryły.
export function rayHitOnAxisPlane(ray, center, axis) {
  const c = new THREE.Vector3(center.x, center.y, center.z);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(rotateAxisVec(axis), c);
  const out = new THREE.Vector3();
  return ray.intersectPlane(plane, out) ? out : null;
}

// Znakowany kąt (radiany) od v1 do v2 wokół osi (dodatni = obrót prawoskrętny wokół osi).
export function signedAngleAroundAxis(v1, v2, axis) {
  const a = rotateAxisVec(axis);
  const p1 = v1.clone().addScaledVector(a, -v1.dot(a));
  const p2 = v2.clone().addScaledVector(a, -v2.dot(a));
  if (p1.lengthSq() < 1e-9 || p2.lengthSq() < 1e-9) return 0;
  p1.normalize(); p2.normalize();
  const sin = new THREE.Vector3().crossVectors(p1, p2).dot(a);
  const cos = p1.dot(p2);
  return Math.atan2(sin, cos);
}

// Kąt (radiany) w trakcie przeciągania: między początkowym a bieżącym promieniem na płaszczyźnie pierścienia.
export function dragRotateAngleRad(ray, center, axis, startVec) {
  const hit = rayHitOnAxisPlane(ray, center, axis);
  if (!hit) return null;
  const c = new THREE.Vector3(center.x, center.y, center.z);
  const cur = hit.sub(c);
  return signedAngleAroundAxis(startVec, cur, axis);
}

// Kątomierz (S356): kąt w wierzchołku między ramionami (stopnie, 0–180).
export function angleAtVertexDeg(vertex, a, b) {
  if (!vertex || !a || !b) return null;
  const ux = a.x - vertex.x, uy = a.y - vertex.y, uz = a.z - vertex.z;
  const vx = b.x - vertex.x, vy = b.y - vertex.y, vz = b.z - vertex.z;
  const lu = Math.sqrt(ux * ux + uy * uy + uz * uz);
  const lv = Math.sqrt(vx * vx + vy * vy + vz * vz);
  if (lu < 1e-6 || lv < 1e-6) return null;
  let cos = (ux * vx + uy * vy + uz * vz) / (lu * lv);
  cos = Math.max(-1, Math.min(1, cos));
  return Math.acos(cos) * 180 / Math.PI;
}

export function formatAngleDeg(deg) {
  if (deg == null || deg === '') return '—';
  const v = Number(deg);
  if (!Number.isFinite(v)) return '—';
  return v.toFixed(1) + '°';
}
