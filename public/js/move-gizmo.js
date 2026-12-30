import * as THREE from 'three';
import { membersForScope } from './selection-hierarchy.js'; // S693: zaznaczanie hierarchiczne

// S450: trójwymiarowe strzałki PRZESUWANIA (X czerwona, Y zielona, Z niebieska) przy zaznaczeniu
// (środek elementu albo środek całej grupy). Różne od resize-gizmo (strzałki rozciągania na ściankach):
// grubsze, w środku, z ciemną piastą, renderowane wyżej.
export const MOVE_AXIS_COLORS = { x: 0xef4444, y: 0x22c55e, z: 0x3b82f6 };
export const MOVE_HOVER_COLOR = 0xffd166;
export const MOVE_AXIS_NAMES = ['x', 'y', 'z'];
export const MOVE_LEN = 110; // mm — długość strzałki od punktu zaczepienia
export const MOVE_SHAFT_R = 7;
export const MOVE_CONE_R = 20;
export const MOVE_CONE_H = 34;
export const MOVE_HUB_R = 15;
export const MOVE_PICK_R = 28; // mm — minimalny promień chwytu (domyślnie, gdy brak kamery)
export const MOVE_TOUCH_PX = 22; // S463: promień celu dotykowego na ekranie (22 px → 44 px średnicy)
export const MOVE_MIN_VISUAL_PX = 40; // S463: minimalna rzutowana długość strzalki na ekranie (czytelnosc osi Z)
export const MOVE_MAX_STRETCH = 4.5; // S463: maks. wydluzenie strzalki (os patrzaca w kamere)

const AXIS_VECS = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1)
};

export function moveAxisVec(axis) {
  const v = AXIS_VECS[axis];
  return v ? v.clone() : null;
}

function isMoveAxis(axis) {
  return axis === 'x' || axis === 'y' || axis === 'z';
}

// Wektor przesunięcia w świecie dla jednej osi (pozostałe osie = 0 — blokada).
export function moveOffsetForAxis(axis, delta) {
  const d = Number(delta) || 0;
  return { x: axis === 'x' ? d : 0, y: axis === 'y' ? d : 0, z: axis === 'z' ? d : 0 };
}

// Punkt zaczepienia zaznaczenia: pojedynczy element = środek transformacji;
// cała grupa = środek bryły (boxOf albo przybliżenie z wymiarów, gdy brak boxOf).
export function moveTargetInfo(el, elements, pickedGroup, opts) {
  const o = opts || {};
  if (!el || !el.transform) return null;
  const multi = Array.isArray(o.multiSelect) ? o.multiSelect : null;
  if (multi && multi.length > 1 && !pickedGroup) return null; // multi-select (bez grupy) → schowaj strzałki
  let members = [el];
  let group = false;
  if (o.scope && o.groups) {
    const sc = membersForScope(el, elements, o.groups, o.scope).filter((x) => x && x.transform);
    if (sc.length) { members = sc; group = sc.length > 1; }
  } else if (pickedGroup && el.groupId) {
    const gm = (elements || []).filter((x) => x && x.groupId === el.groupId && x.transform);
    if (gm.length > 1) { members = gm; group = true; }
  }
  if (!group) {
    const t = el.transform;
    return { members: [el], group: false, elId: el.id, anchor: new THREE.Vector3(Number(t.x) || 0, Number(t.y) || 0, Number(t.z) || 0) };
  }
  const box = new THREE.Box3();
  members.forEach((m) => {
    let b = (typeof o.boxOf === 'function') ? o.boxOf(m.id) : null;
    if (b && !b.isEmpty()) { box.union(b); return; }
    const t = m.transform || {};
    const w = Number(m.width) || 100, h = Number(m.height) || 100;
    const d = (m.type === 'panel' || m.type === 'door') ? (Number(m.thickness) || 18) : (Number(m.depth) || Number(m.thickness) || 180);
    const c = new THREE.Vector3(Number(t.x) || 0, Number(t.y) || 0, Number(t.z) || 0);
    box.union(new THREE.Box3(c.clone().sub(new THREE.Vector3(w / 2, h / 2, d / 2)), c.clone().add(new THREE.Vector3(w / 2, h / 2, d / 2))));
  });
  const anchor = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
  return { members, group: true, elId: el.id, anchor };
}

// S463: rzut punktu 3D do pikseli canvasa (wspolny dla doboru dlugosci strzalek i pickowania).
export function projectMovePoint(pt, cam, rect) {
  if (!pt || !cam || !rect) return null;
  const v = new THREE.Vector3(pt.x, pt.y, pt.z).project(cam);
  return { x: (v.x * 0.5 + 0.5) * rect.width, y: (-v.y * 0.5 + 0.5) * rect.height, z: v.z };
}

// S463: mm na piksel w punkcie zaczepienia (persp: z odleglosci, ortho: z zakresu/zoom).
export function moveWorldPerPixel(cam, anchor, viewH) {
  const h = Math.max(1, Number(viewH) || 1);
  if (cam && cam.isPerspectiveCamera) return (2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.distanceTo(anchor)) / h;
  if (cam && cam.isOrthographicCamera) return ((cam.top - cam.bottom) / (cam.zoom || 1)) / h;
  return 0;
}

// S463: promien chwytu w mm taki, by na ekranie mial min. px (domyslnie 22 px → 44 px srednicy).
export function movePickRadius(cam, anchor, viewH, px) {
  const wpp = moveWorldPerPixel(cam, anchor, viewH);
  const want = (px != null ? Number(px) : MOVE_TOUCH_PX) * wpp;
  return Math.max(MOVE_PICK_R, Number.isFinite(want) ? want : 0);
}

// S463: dlugosc strzalki — gdy os rzutuje sie bardzo krotko (Z patrzaca w kamere), wydluzamy ja na ekranie.
export function moveVisualLength(anchor, axis, cam, rect) {
  if (!cam || !rect) return MOVE_LEN;
  const dir = moveAxisVec(axis);
  const a = projectMovePoint(anchor, cam, rect);
  const b = projectMovePoint(new THREE.Vector3(anchor.x, anchor.y, anchor.z).addScaledVector(dir, MOVE_LEN), cam, rect);
  if (!a || !b) return MOVE_LEN;
  const px = Math.hypot(b.x - a.x, b.y - a.y);
  if (px < MOVE_MIN_VISUAL_PX) {
    const k = px >= 1 ? Math.min(MOVE_MAX_STRETCH, MOVE_MIN_VISUAL_PX / px) : MOVE_MAX_STRETCH;
    return MOVE_LEN * k;
  }
  return MOVE_LEN;
}

export function moveHandleSpecs(info, opts) {
  const o = opts || {};
  const a = info && info.anchor ? info.anchor : new THREE.Vector3();
  const viewH = (o.rect && o.rect.height) || o.viewH || 0;
  return MOVE_AXIS_NAMES.map((axis) => {
    const len = moveVisualLength(a, axis, o.cam, o.rect);
    return {
      axis, color: MOVE_AXIS_COLORS[axis], dir: moveAxisVec(axis),
      anchor: new THREE.Vector3(a.x, a.y, a.z),
      len, factor: len / MOVE_LEN, // S463: wydluzona os (Z) dostaje tez grubszy trzon/grot
      pickR: movePickRadius(o.cam, a, viewH, o.touchPx)
    };
  });
}

// Buduje grupę 3 strzałek (trzon + grot + piasta + niewidoczny walec pod dotyk/raycast).
export function createMoveGizmo(info, opts) {
  const o = opts || {};
  const group = new THREE.Group();
  group.name = 'move-gizmo';
  const meshes = [];
  const specs = moveHandleSpecs(info, o);
  const up = new THREE.Vector3(0, 1, 0);
  const anchor = specs.length ? specs[0].anchor : new THREE.Vector3();
  // ciemna piasta w punkcie zaczepienia — wizualnie odróżnia gizmo przesuwania od strzałek rozciągania
  const hubMat = new THREE.MeshBasicMaterial({ color: 0x1e1f24, depthTest: false, depthWrite: false, transparent: true, opacity: 0.92, fog: false, toneMapped: false });
  const hub = new THREE.Mesh(new THREE.SphereGeometry(MOVE_HUB_R, 18, 12), hubMat);
  hub.position.copy(anchor);
  hub.renderOrder = 2600;
  hub.userData.moveHub = true;
  group.add(hub);

  specs.forEach((s) => {
    const mat = new THREE.MeshBasicMaterial({ color: s.color, depthTest: false, depthWrite: false, transparent: true, opacity: 0.97, fog: false, toneMapped: false });
    const arrow = new THREE.Group();
    arrow.position.copy(s.anchor);
    arrow.quaternion.setFromUnitVectors(up, s.dir);
    const coneH = Math.min(MOVE_CONE_H * Math.min(2, Math.sqrt(Math.max(1, s.factor || 1))), s.len * 0.42);
    const thick = Math.min(2, Math.sqrt(Math.max(1, s.factor || 1)));
    const shaftLen = Math.max(2, s.len - coneH);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(MOVE_SHAFT_R * thick, MOVE_SHAFT_R * thick, shaftLen, 12), mat);
    shaft.position.y = shaftLen / 2;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(MOVE_CONE_R * thick, coneH, 18), mat);
    cone.position.y = shaftLen + coneH / 2;
    // niewidoczny, szerszy walec chwytu (dotyk/mysz) — raycast łapie go nawet przy cienkiej strzałce
    const pickMat = new THREE.MeshBasicMaterial({ color: s.color, transparent: true, opacity: 0, depthTest: false, depthWrite: false, colorWrite: false, fog: false, toneMapped: false });
    const pickR = Number(s.pickR) || MOVE_PICK_R;
    const pick = new THREE.Mesh(new THREE.CylinderGeometry(pickR, pickR, s.len, 12), pickMat);
    pick.position.y = s.len / 2;
    const parts = [[shaft, false], [cone, false], [pick, true]];
    parts.forEach(([m, isPick]) => {
      m.renderOrder = isPick ? 2599 : 2601;
      m.userData.moveHandle = true;
      m.userData.moveAxis = s.axis;
      m.userData.moveBaseColor = s.color;
      m.userData.moveDir = s.dir.clone();
      m.userData.moveAnchor = s.anchor.clone();
      m.userData.moveEl = o.elId || null;
      m.userData.moveArrowMat = mat; // wspolny material widocznej strzalki (podswietlenie hover dziala tez z uchwytu dotyku)
      m.userData.movePick = isPick;
      m.userData.moveLen = s.len;
      m.userData.movePickR = pickR;
      arrow.add(m);
      meshes.push(m);
    });
    group.add(arrow);
  });
  return { group, meshes, specs };
}

// Ruch kursora (px) → przesunięcie wzdłuż osi świata (mm). Rzutujemy oś na ekran (jak resize-gizmo.axisDragDelta),
// a gdy oś patrzy w kamerę — używamy worldUnitsPerPixel z ruchem poziomym.
export function moveDeltaAlongAxis(o) {
  const L = 100;
  const cam = o.cam, rect = o.rect;
  const a = projectMovePoint(o.anchor, cam, rect);
  const b = projectMovePoint(new THREE.Vector3(o.anchor.x, o.anchor.y, o.anchor.z).addScaledVector(o.axisWorld, L), cam, rect);
  const sx = b.x - a.x, sy = b.y - a.y;
  const len = Math.hypot(sx, sy);
  const dx = (o.x - o.startX), dy = (o.y - o.startY);
  if (len >= 4) return ((dx * sx + dy * sy) / len) * (L / len);
  return dx * (o.wpp || 0);
}

// Snap do siatki jak przy zwykłym przesuwaniu: wyrównuje pozycję kotwicy (pierwszego elementu) do siatki.
export function resolveMoveAxisDelta(o) {
  const raw = Number(o.rawDelta) || 0;
  const orig = Number(o.orig) || 0;
  const g = Number(o.gridSize) || 0;
  const delta = g > 0 ? (Math.round((orig + raw) / g) * g - orig) : raw;
  return { delta, rawDelta: raw, snapped: g > 0 && Math.abs(delta - raw) > 1e-9 };
}
