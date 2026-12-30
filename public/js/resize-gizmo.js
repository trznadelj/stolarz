import * as THREE from 'three';

// S340: gizmo rozciągania zaznaczonej płyty (uchwyty-strzałki ±X/±Y/±Z przy ściankach)
// + czysta logika zmiany wymiaru (snap do długości sąsiedniej płyty, kroki Shift/Alt, type-to-set).
export const GIZMO_TYPES = ['panel', 'door', 'drawer', 'frame'];
export const GIZMO_SHIFT_STEP = 10;
export const GIZMO_ALT_STEP = 1;
export const GIZMO_MIN_SIZE = 1;
export const GIZMO_HOVER_COLOR = 0xffd166;
const GIZMO_GAP = 4; // odstęp podstawy strzałki od ścianki płyty (mm)
const GIZMO_AXIS_COLORS = { x: 0xef4444, y: 0x22c55e, z: 0x3b82f6 };

export function isGizmoType(el) {
  return !!el && GIZMO_TYPES.indexOf(el.type) >= 0;
}

// Lokalne wymiary bryły płyty: X = szerokość, Y = wysokość, Z = grubość (płyta/drzwi) lub głębokość.
export function gizmoDims(el) {
  const w = Number(el.width) || 100;
  const h = Number(el.height) || 100;
  const z = (el.type === 'panel' || el.type === 'door') ? (Number(el.thickness) || 18) : (Number(el.depth) || 180);
  return { x: w, y: h, z };
}

// Które pole elementu zmienia dany uchwyt.
export function gizmoField(el, axis) {
  if (axis === 'x') return 'width';
  if (axis === 'y') return 'height';
  return (el.type === 'panel' || el.type === 'door') ? 'thickness' : 'depth';
}

export function quatForEl(el) {
  const tr = (el && el.transform) || {};
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(tr.rx || 0, tr.ry || 0, tr.rz || 0, 'XYZ'));
}

export function localAxisWorld(axis, q) {
  const v = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
  return v.applyQuaternion(q || new THREE.Quaternion());
}

export function gizmoArrowLength(dims, axis) {
  if (axis === 'z') return 46;
  return Math.min(92, Math.max(40, (dims[axis] || 0) * 0.17));
}

// 6 uchwytów (3 osie × 2 strony): opis w świecie (z uwzględnieniem obrotu płyty) i lokalnie.
export function gizmoHandleSpecs(el) {
  if (!isGizmoType(el)) return [];
  const dims = gizmoDims(el);
  const q = quatForEl(el);
  const tr = el.transform || {};
  const pos = new THREE.Vector3(tr.x || 0, tr.y || 0, tr.z || 0);
  const specs = [];
  ['x', 'y', 'z'].forEach((axis) => {
    const len = gizmoArrowLength(dims, axis);
    const half = dims[axis] / 2;
    [-1, 1].forEach((sign) => {
      const localBase = new THREE.Vector3();
      localBase[axis] = sign * (half + GIZMO_GAP); // start strzałki tuż za ścianką — nie zasłania płyty
      const localDir = new THREE.Vector3();
      localDir[axis] = sign;
      const baseWorld = localBase.clone().applyQuaternion(q).add(pos);
      const dirWorld = localDir.clone().applyQuaternion(q).normalize();
      specs.push({
        axis, sign, field: gizmoField(el, axis), len, size: dims[axis], quat: q,
        baseWorld, dirWorld, color: GIZMO_AXIS_COLORS[axis]
      });
    });
  });
  return specs;
}

// Buduje grupę strzałek (trzon + grot) i zwraca też płaską listę meshy do raycastu uchwytów.
export function createGizmoHandles(el) {
  const group = new THREE.Group();
  group.name = 'resize-gizmo';
  const meshes = [];
  const specs = gizmoHandleSpecs(el);
  const up = new THREE.Vector3(0, 1, 0);
  specs.forEach((s) => {
    const mat = new THREE.MeshBasicMaterial({ color: s.color, depthTest: false, depthWrite: false, transparent: true, opacity: 0.96, fog: false, toneMapped: false });
    const arrow = new THREE.Group();
    arrow.position.copy(s.baseWorld);
    arrow.quaternion.setFromUnitVectors(up, s.dirWorld);
    const coneH = Math.min(18, s.len * 0.42);
    const shaftLen = Math.max(2, s.len - coneH);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, shaftLen, 10), mat);
    shaft.position.y = shaftLen / 2;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(11, coneH, 16), mat);
    cone.position.y = shaftLen + coneH / 2;
    [shaft, cone].forEach((m) => {
      m.renderOrder = 2500;
      m.userData.gizmoHandle = true;
      m.userData.gizmoEl = el.id;
      m.userData.gizmoAxis = s.axis;
      m.userData.gizmoSign = s.sign;
      m.userData.gizmoField = s.field;
      m.userData.gizmoBaseColor = s.color;
      m.userData.gizmoDir = s.dirWorld.clone();
      m.userData.gizmoQuat = s.quat.clone();
      m.userData.gizmoLen = s.len;
      arrow.add(m);
      meshes.push(m);
    });
    group.add(arrow);
  });
  return { group, meshes, specs };
}

// 8 kostek narożnych (widoki ortho) — przeniesione z scene.js, żeby scene zostało cienkie.
export function createCornerHandles(el) {
  const group = new THREE.Group();
  const meshes = [];
  const q = quatForEl(el);
  const tr = el.transform || {};
  const pos = new THREE.Vector3(tr.x || 0, tr.y || 0, tr.z || 0);
  const hw = (el.width || 100) / 2;
  const hh2 = (el.height || 100) / 2;
  const ht = (el.type === 'panel' || el.type === 'door') ? (el.thickness || 18) / 2 : (el.depth || 180) / 2;
  const mat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, depthTest: false });
  const s = 40; // duże, łatwe do chwycenia punkty powiększania (czytelne z odległości pokoju)
  const cs = [
    [-hw, -hh2, -ht], [hw, -hh2, -ht], [-hw, hh2, -ht], [hw, hh2, -ht],
    [-hw, -hh2, ht], [hw, -hh2, ht], [-hw, hh2, ht], [hw, hh2, ht]
  ];
  cs.forEach((c) => {
    const w = new THREE.Vector3(c[0], c[1], c[2]).applyQuaternion(q).add(pos);
    const h = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mat);
    h.position.copy(w);
    h.userData.isHandle = true;
    h.userData.handleEl = el.id;
    h.userData.corner = { x: c[0], y: c[1], z: c[2] };
    h.userData.quat = q;
    group.add(h);
    meshes.push(h);
  });
  return { group, meshes };
}

export function buildResizeHandles(el, opts) {
  if (opts && opts.gizmo) {
    const gz = createGizmoHandles(el);
    return { group: gz.group, meshes: gz.meshes };
  }
  return createCornerHandles(el);
}

// Gizmo tylko w Meblu/Pokoju, w widoku perspektywicznym; nigdy w Prezentacji, Rzucie ani TV.
export function gizmoAllowedInMode(workMode, activeView, bodyClassName) {
  if (workMode !== 'construction' && workMode !== 'furniture') return false;
  if (activeView !== 'persp') return false;
  const cls = ' ' + String(bodyClassName || '') + ' ';
  if (cls.indexOf(' mode-plan ') >= 0 || cls.indexOf(' tv-mode ') >= 0) return false;
  return true;
}

export function projectPx(pt, cam, rect) {
  const v = new THREE.Vector3(pt.x, pt.y, pt.z).project(cam);
  return { x: (v.x * 0.5 + 0.5) * rect.width, y: (-v.y * 0.5 + 0.5) * rect.height, z: v.z };
}

// Przesunięcie wzdłuż osi (mm) z ruchu kursora: rzut lokalnej osi na ekran + worldUnitsPerPixel w odwrocie.
export function axisDragDelta(o) {
  const L = 100;
  const cam = o.cam, rect = o.rect;
  const a = projectPx(o.anchor, cam, rect);
  const b = projectPx(new THREE.Vector3(o.anchor.x, o.anchor.y, o.anchor.z).addScaledVector(o.axisWorld, L), cam, rect);
  const sx = b.x - a.x, sy = b.y - a.y;
  const len = Math.hypot(sx, sy);
  if (len >= 4) {
    const dx = (o.x - o.startX), dy = (o.y - o.startY);
    return ((dx * sx + dy * sy) / len) * (L / len);
  }
  // Oś patrzy w kamerę (rzut to punkt) — ruch w poziomie, znak wg uchwytu (w prawo = rośnie).
  return (o.x - o.startX) * (o.wpp || 0) * (o.sign >= 0 ? 1 : -1);
}

// Kandydaci snapu: długości (width/height/grubość/głębokość) innych płyt/drzwi/szuflad/ram.
export function gizmoSnapCandidates(elements, el, axis) {
  const field = gizmoField(el, axis);
  const seen = new Map();
  (elements || []).forEach((o) => {
    if (!o || o.id === el.id || !isGizmoType(o)) return;
    if (gizmoField(o, axis) !== field) return;
    const val = Number(o[field]);
    if (!(val >= GIZMO_MIN_SIZE)) return;
    if (!seen.has(val)) seen.set(val, { value: val, name: o.name || '', id: o.id });
  });
  return Array.from(seen.values());
}

export function pickGizmoSnap(rawSize, candidates, tolMm) {
  if (!(tolMm > 0)) return null;
  let best = null, bd = tolMm + 1e-9;
  (candidates || []).forEach((c) => {
    if (!c || !(c.value >= GIZMO_MIN_SIZE)) return;
    const d = Math.abs(c.value - rawSize);
    if (d <= tolMm && d < bd) { bd = d; best = c; }
  });
  return best;
}

// Shift = krok 10 mm, Alt = krok 1 mm (bez snapu do sąsiadów), domyślnie siatka (gridSize, min 1 mm).
export function quantizeGizmoSize(v, o) {
  const x = Number(v) || 0;
  if (o && o.shiftKey) return Math.round(x / GIZMO_SHIFT_STEP) * GIZMO_SHIFT_STEP;
  if (o && o.altKey) return Math.round(x / GIZMO_ALT_STEP) * GIZMO_ALT_STEP;
  const g = o && Number(o.gridSize) > 0 ? Number(o.gridSize) : 1;
  return Math.round(x / g) * g;
}

export function resolveGizmoSize(o) {
  const origSize = Math.max(0.001, Number(o.origSize) || 0);
  const sign = o.sign >= 0 ? 1 : -1;
  const rawDelta = Number(o.rawDelta) || 0;
  let rawSize = origSize + sign * rawDelta;
  if (rawSize < GIZMO_MIN_SIZE) rawSize = GIZMO_MIN_SIZE;
  const shiftKey = !!o.shiftKey, altKey = !!o.altKey;
  let size = quantizeGizmoSize(rawSize, { shiftKey, altKey, gridSize: o.gridSize });
  let snap = null;
  if (!shiftKey && !altKey) {
    snap = pickGizmoSnap(rawSize, o.candidates || [], o.tolMm != null ? o.tolMm : 0);
    if (snap) size = snap.value;
  }
  if (!(size >= GIZMO_MIN_SIZE)) size = GIZMO_MIN_SIZE;
  return { size, deltaLocal: sign * (size - origSize), snap };
}

// Wspólna matematyka rozciągania (gizmo, narożniki, type-to-set): zmienia wymiar i przesuwa środek
// o połowę przyrostu wzdłuż lokalnej osi (ściana po przeciwnej stronie zostaje na miejscu).
export function stretchElement(el, g) {
  if (!el || !g) return null;
  const axis = g.axis;
  const sign = g.sign >= 0 ? 1 : -1;
  const origSize = Number(g.origSize);
  const deltaLocal = Number(g.deltaLocal) || 0;
  const newSize = Math.abs(sign * origSize + deltaLocal);
  if (!(newSize >= GIZMO_MIN_SIZE)) return null;
  const field = g.field || gizmoField(el, axis);
  el[field] = Math.round(newSize * 10) / 10;
  const q = g.q || quatForEl(el);
  const ax = localAxisWorld(axis, q);
  const tr = el.transform;
  tr.x = Math.round((g.origX + ax.x * deltaLocal / 2) * 10) / 10;
  tr.y = Math.round((g.origY + ax.y * deltaLocal / 2) * 10) / 10;
  tr.z = Math.round((g.origZ + ax.z * deltaLocal / 2) * 10) / 10;
  return { size: el[field], field };
}
