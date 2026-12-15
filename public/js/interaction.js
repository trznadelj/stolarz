import * as THREE from 'three';
import * as store from './store.js';
import { raycaster, pointer, elementGroups, raycasterMeshes, connectionMeshes, panelMeshes, camera, controls, buildScene, applyHighlight, setSelected, updateDimensions, handleMeshes, updateHandles, showDragArrow, hideDragArrow, isQuadView, getQuadCamera, showFaceHighlight, hideFaceHighlight } from './scene.js';
import { rotateAssembly, rotateGroup } from './templates.js';

let axisLock = 'dominant';
let drag = null;
let stretch = null;

export function setAxisLock(mode) { axisLock = mode || ''; }

function selectScope(targetId) {
  const target = store.getEl(targetId);
  if (!target) return false;
  const isConn = target.type === 'confirmat' || target.type === 'eccentric';
  if (isConn) return false;
  if (!target.groupId) return false;
  const cur = store.getEl(store.selectedId);
  if (cur && cur.groupId === target.groupId) return false;
  return true;
}

function dragMembers(targetId) {
  const el = store.getEl(targetId);
  if (!el) return [];
  const isConn = el.type === 'confirmat' || el.type === 'eccentric';
  if (isConn || !el.groupId) return [el];
  const cur = store.getEl(store.selectedId);
  if (cur && cur.groupId === el.groupId) {
    return store.pickedGroup ? store.state.elements.filter((x) => x.groupId === el.groupId) : [el];
  }
  return store.state.elements.filter((x) => x.groupId === el.groupId);
}

// Zwraca { cam, view } dla kwadrantu pod kursorem (widok 2×2) lub aktywnej kamery (pojedynczy widok).
function quadView(e) {
  if (!isQuadView()) return { cam: camera, view: 'persp' };
  const rect = store.$('canvas').getBoundingClientRect();
  const px = e.clientX - rect.left, py = e.clientY - rect.top;
  const left = px < rect.width / 2, top = py < rect.height / 2;
  if (top && left) return { cam: getQuadCamera('top'), view: 'top' };
  if (top && !left) return { cam: getQuadCamera('left'), view: 'left' };
  if (!top && left) return { cam: getQuadCamera('front'), view: 'front' };
  return { cam: camera, view: 'persp' };
}

// Płaszczyzna przeciągania + dwie osie ruchu dla danego widoku.
function dragPlane(view, el) {
  if (view === 'front') return { normal: new THREE.Vector3(0, 0, 1), offset: -(el.transform.z || 0), axes: ['x', 'y'] };
  if (view === 'left') return { normal: new THREE.Vector3(1, 0, 0), offset: -(el.transform.x || 0), axes: ['z', 'y'] };
  return { normal: new THREE.Vector3(0, 1, 0), offset: -(el.transform.y || 0), axes: ['x', 'z'] };
}

function setPointer(e) {
  const rect = store.$('canvas').getBoundingClientRect();
  if (isQuadView()) {
    const qw = rect.width / 2, qh = rect.height / 2;
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    const ox = px < qw ? 0 : qw;
    const oy = py < qh ? 0 : qh;
    pointer.x = ((px - ox) / qw) * 2 - 1;
    pointer.y = 1 - ((py - oy) / qh) * 2;
    return;
  }
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

export function pick(e) {
  const { cam } = quadView(e);
  setPointer(e);
  raycaster.setFromCamera(pointer, cam);
  const hits = raycaster.intersectObjects(raycasterMeshes, false);
  for (const hit of hits) {
    const o = hit.object;
    if (o.visible === false) continue;
    if (o.userData.isGround) return null;
    const el = store.getEl(o.userData.elId);
    if (!el) continue;
    const isJoint = el.type === 'confirmat' || el.type === 'eccentric';
    if (store.layer === 'panels' && isJoint) continue;
    if (store.layer === 'joints' && !isJoint) continue;
    return { elId: o.userData.elId, point: hit.point, normal: hit.face ? hit.face.normal.clone().transformDirection(o.matrixWorld) : null };
  }
  return null;
}

function pickConnection(e) {
  const { cam } = quadView(e);
  setPointer(e);
  raycaster.setFromCamera(pointer, cam);
  const hits = raycaster.intersectObjects(connectionMeshes, false);
  for (const hit of hits) {
    const o = hit.object;
    if (o.visible === false) continue;
    return { elId: o.userData.elId, point: hit.point };
  }
  return null;
}

function pickHandle(e) {
  const { cam } = quadView(e);
  setPointer(e);
  raycaster.setFromCamera(pointer, cam);
  const hits = raycaster.intersectObjects(handleMeshes, false);
  return hits.length ? hits[0].object : null;
}

export function onPointerDown(e) {
  if (e.target !== store.$('canvas') || e.button !== 0) return;
  const v = quadView(e);
  const handle = (v.view === 'persp') ? pickHandle(e) : null;
  if (handle && handle.userData.handleEl) {
    const el = store.getEl(handle.userData.handleEl);
    if (el) {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(el.transform.y || 0));
      const p = new THREE.Vector3();
      setPointer(e);
      raycaster.setFromCamera(pointer, v.cam);
      raycaster.ray.intersectPlane(plane, p);
      stretch = {
        elId: el.id,
        localCorner: { x: handle.userData.corner.x, y: handle.userData.corner.y, z: handle.userData.corner.z },
        q: handle.userData.quat || new THREE.Quaternion(),
        origX: el.transform.x, origY: el.transform.y, origZ: el.transform.z,
        startX: p.x, startZ: p.z, startScreenY: e.clientY,
        startClientX: e.clientX, startClientY: e.clientY,
        moved: false, pushed: false
      };
    }
    return;
  }
  const hit = e.altKey ? (pickConnection(e) || pick(e)) : pick(e);
  const target = hit && hit.elId ? hit.elId : null;
  const el = target ? store.getEl(target) : null;
  const isConn = el ? (el.type === 'confirmat' || el.type === 'eccentric') : false;
  // Kliknięcie w środek ściany płyty → rozciąganie (zmiana wymiaru wzdłuż dominującej osi, jak uchwyty);
  // chwyt przy krawędzi → przesuwanie. Nie wymaga wcześniejszego zaznaczenia.
  if (store.tool === 'resize' && hit && el && !isConn && ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
    const axes = { x: localAxisVec('x', q), y: localAxisVec('y', q), z: localAxisVec('z', q) };
    const toHit = hit.point.clone().sub(new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z));
    const halves = { x: (el.width || 100) / 2, y: (el.height || 100) / 2, z: (el.type === 'panel' || el.type === 'door') ? (el.thickness || 18) / 2 : (el.depth || 180) / 2 };
    let faceAxis = 'x', bestRatio = -1;
    ['x', 'y', 'z'].forEach((a) => { const ratio = Math.abs(toHit.dot(axes[a])) / (halves[a] || 1); if (ratio > bestRatio) { bestRatio = ratio; faceAxis = a; } });
    const faceSign = toHit.dot(axes[faceAxis]) > 0 ? 1 : -1;
    const half = halves[faceAxis];
    showFaceHighlight(el, faceAxis, faceSign);
    // rozciąganie zawsze prostopadle do dotkniętej ściany (wzdłuż normalnej), niezależnie od wyboru osi w „Ruch"
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(el.transform.y || 0));
    const p = new THREE.Vector3();
    setPointer(e);
    raycaster.setFromCamera(pointer, v.cam);
    if (raycaster.ray.intersectPlane(plane, p)) {
      stretch = {
        elId: el.id,
        localCorner: { x: faceAxis === 'x' ? faceSign * half : 0, y: faceAxis === 'y' ? faceSign * half : 0, z: faceAxis === 'z' ? faceSign * half : 0 },
        q,
        faceAxis,
        faceNormalWorld: axes[faceAxis].clone().multiplyScalar(faceSign),
        origX: el.transform.x, origY: el.transform.y, origZ: el.transform.z,
        startX: p.x, startZ: p.z, startScreenY: e.clientY,
        startClientX: e.clientX, startClientY: e.clientY,
        moved: false, pushed: false
      };
    }
    return;
  }
  const scope = target ? selectScope(target) : false;
  const members = target ? dragMembers(target) : [];
  const dp = dragPlane(v.view, el || { transform: { x: 0, y: 0, z: 0 } });
  const plane = new THREE.Plane(dp.normal, dp.offset);
  const p = new THREE.Vector3();
  setPointer(e);
  raycaster.setFromCamera(pointer, v.cam);
  if (!raycaster.ray.intersectPlane(plane, p)) return;
  const grp = (el && el.groupId) ? store.getGroup(el.groupId) : null;
  const isGroupDrag = members.length > 1;
  const asmOrigin = (grp && grp.assembly && grp.assembly.origin && !isConn && isGroupDrag) ? { x: grp.assembly.origin.x, y: grp.assembly.origin.y, z: grp.assembly.origin.z } : null;
  const mapped = members.map((m) => ({ id: m.id, origX: m.transform.x, origY: m.transform.y, origZ: m.transform.z }));
  const startColliding = mapped.some((m) => { const mem = store.getEl(m.id); return !!(mem && (mem.colliding || mem.outOfRoom)); });
  drag = { elId: target, members: mapped, scope, ctrl: e.ctrlKey || e.metaKey, cam: v.cam, view: v.view, planeNormal: dp.normal, planeOffset: dp.offset, axes: dp.axes, startA1: p[dp.axes[0]], startA2: p[dp.axes[1]], startScreenY: e.clientY, startClientX: e.clientX, startClientY: e.clientY, moved: false, pushed: false, asmOrigin, startColliding, lastGood: new Map(mapped.map((m) => [m.id, { x: m.origX, y: m.origY, z: m.origZ }])) };
}

function localAxisVec(axis, q) {
  const v = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
  return v.applyQuaternion(q);
}

function applyStretch(axis, delta) {
  const el = store.getEl(stretch.elId);
  if (!el) return;
  const lc = stretch.localCorner;
  const sign = axis === 'x' ? lc.x : (axis === 'y' ? lc.y : lc.z);
  const newSize = Math.abs(2 * sign + delta);
  if (newSize < 1) return;
  if (axis === 'x') el.width = store.round(newSize, 1);
  else if (axis === 'y') el.height = store.round(newSize, 1);
  else { if (el.type === 'panel' || el.type === 'door') el.thickness = store.round(newSize, 1); else el.depth = store.round(newSize, 1); }
  const ax = localAxisVec(axis, stretch.q);
  // pozycja = pierwotna + delta/2 (bezwzględnie, nie kumulatywnie) — ciągnięta strona rośnie, przeciwna zostaje
  el.transform.x = store.round(stretch.origX + ax.x * delta / 2, 1);
  el.transform.y = store.round(stretch.origY + ax.y * delta / 2, 1);
  el.transform.z = store.round(stretch.origZ + ax.z * delta / 2, 1);
  buildScene();
  applyHighlight();
  updateHandles();
  store.hooks.refreshProps();
}

function handleStretch(e) {
  const el = store.getEl(stretch.elId);
  if (!el) { stretch = null; return; }
  const screenDist = Math.hypot(e.clientX - stretch.startClientX, e.clientY - stretch.startClientY);
  if (!stretch.moved && screenDist < 5) return;
  if (!stretch.pushed) { store.pushUndo(); stretch.pushed = true; }
  stretch.moved = true;
  let axis, delta;
  if (stretch.faceAxis) {
    // push/pull: rzut ruchu (płaszczyzna podłogi + pion ekranu) na normalną ściany
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(el.transform.y || 0));
    const p = new THREE.Vector3();
    setPointer(e);
    raycaster.setFromCamera(pointer, camera);
    raycaster.ray.intersectPlane(plane, p);
    const dx = p.x - stretch.startX;
    const dz = p.z - stretch.startZ;
    const objPos = new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z);
    const dist = camera.position.distanceTo(objPos);
    const vfov = (camera.fov * Math.PI) / 180;
    const scale = (2 * dist * Math.tan(vfov / 2)) / Math.max(1, store.$('canvas').clientHeight);
    const wy = (stretch.startScreenY - e.clientY) * scale;
    delta = new THREE.Vector3(dx, wy, dz).dot(stretch.faceNormalWorld);
    axis = stretch.faceAxis;
  } else {
    // narożnik: płaszczyzna podłogi + pion ekranu, rzut na lokalne osie
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(el.transform.y || 0));
    const p = new THREE.Vector3();
    setPointer(e);
    raycaster.setFromCamera(pointer, camera);
    raycaster.ray.intersectPlane(plane, p);
    const dx = p.x - stretch.startX;
    const dz = p.z - stretch.startZ;
    const objPos = new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z);
    const dist = camera.position.distanceTo(objPos);
    const vfov = (camera.fov * Math.PI) / 180;
    const scale = (2 * dist * Math.tan(vfov / 2)) / Math.max(1, store.$('canvas').clientHeight);
    const wy = (stretch.startScreenY - e.clientY) * scale;
    const worldDelta = new THREE.Vector3(dx, wy, dz);
    const q = stretch.q || new THREE.Quaternion();
    const axes = { x: localAxisVec('x', q), y: localAxisVec('y', q), z: localAxisVec('z', q) };
    if (axisLock === 'x' || axisLock === 'y' || axisLock === 'z') {
      axis = axisLock;
      delta = worldDelta.dot(axes[axis]);
    } else {
      const candidates = stretch.onlyXY ? ['x', 'y'] : ['x', 'y', 'z'];
      let best = 'x', bestV = -1;
      candidates.forEach((a) => { const v = Math.abs(worldDelta.dot(axes[a])); if (v > bestV) { bestV = v; best = a; } });
      axis = best;
      delta = worldDelta.dot(axes[best]);
    }
  }
  if (store.gridSize > 0) delta = Math.round(delta / store.gridSize) * store.gridSize;
  applyStretch(axis, delta);
}

function updateResizeHover(e) {
  if (e.target !== store.$('canvas')) { hideFaceHighlight(); return; }
  const hit = pick(e);
  if (hit && hit.elId) {
    const el = store.getEl(hit.elId);
    if (el && ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
      const axes = { x: localAxisVec('x', q), y: localAxisVec('y', q), z: localAxisVec('z', q) };
      const toHit = hit.point.clone().sub(new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z));
      const halves = { x: (el.width || 100) / 2, y: (el.height || 100) / 2, z: (el.type === 'panel' || el.type === 'door') ? (el.thickness || 18) / 2 : (el.depth || 180) / 2 };
      let faceAxis = 'x', bestRatio = -1;
      ['x', 'y', 'z'].forEach((a) => { const ratio = Math.abs(toHit.dot(axes[a])) / (halves[a] || 1); if (ratio > bestRatio) { bestRatio = ratio; faceAxis = a; } });
      const faceSign = toHit.dot(axes[faceAxis]) > 0 ? 1 : -1;
      showFaceHighlight(el, faceAxis, faceSign);
      return;
    }
  }
  hideFaceHighlight();
}

export function onPointerMove(e) {
  if (stretch) { handleStretch(e); return; }
  if (!drag || drag.ctrl) {
    if (store.tool === 'resize') updateResizeHover(e);
    return; // Ctrl+klik = zaznaczanie wielokrotne, bez przesuwania
  }
  const el = store.getEl(drag.elId);
  if (!el) return;
  const plane = new THREE.Plane(drag.planeNormal, drag.planeOffset);
  const p = new THREE.Vector3();
  setPointer(e);
  raycaster.setFromCamera(pointer, drag.cam);
  if (!raycaster.ray.intersectPlane(plane, p)) return;
  const ax1 = drag.axes[0], ax2 = drag.axes[1];
  const d1 = p[ax1] - drag.startA1;
  const d2 = p[ax2] - drag.startA2;
  const screenDist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
  if (!drag.moved && screenDist < 5) return;
  if (!drag.pushed) { store.pushUndo(); drag.pushed = true; }
  drag.moved = true;

  // ruch w dwóch osiach widoku + blokada osi
  const delta = { x: 0, y: 0, z: 0 };
  let verticalY = false;
  if (axisLock === ax1) delta[ax1] = d1;
  else if (axisLock === ax2) delta[ax2] = d2;
  else if (axisLock === 'y' && ax1 !== 'y' && ax2 !== 'y' && drag.cam.isPerspectiveCamera) verticalY = true;
  else if (axisLock === 'x' || axisLock === 'y' || axisLock === 'z') { /* oś poza płaszczyzną widoku — brak ruchu */ }
  else if (axisLock === 'dominant' || e.shiftKey) { if (Math.abs(d1) >= Math.abs(d2)) delta[ax1] = d1; else delta[ax2] = d2; }
  else { delta[ax1] = d1; delta[ax2] = d2; }

  if (verticalY) {
    const objPos = new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z);
    const dist = drag.cam.position.distanceTo(objPos);
    const vfov = (drag.cam.fov * Math.PI) / 180;
    const scale = (2 * dist * Math.tan(vfov / 2)) / Math.max(1, store.$('canvas').clientHeight);
    delta.y = (drag.startScreenY - e.clientY) * scale;
  }

  // przyciąganie do krawędzi (tylko swobodny ruch w płaszczyźnie x/z — perspektywa/góra)
  if (store.snapEnabled && !verticalY && ax1 === 'x' && ax2 === 'z' && axisLock !== 'x' && axisLock !== 'z' && axisLock !== 'dominant') {
    const s = snapDrag(drag.elId);
    delta.x += s.dx;
    delta.z += s.dz;
  }

  // przyciąganie do siatki: snapujemy PRZESUNIĘCIE (delta), nie pozycję każdego elementu osobno —
  // dzięki temu cały obiekt przesuwa się razem, a nie „rozpada się" na siatce.
  const snapToGrid = (v) => {
    const g = store.gridSize || 0;
    return g > 0 ? Math.round(v / g) * g : v;
  };
  const sdx = snapToGrid(delta.x);
  const sdy = snapToGrid(delta.y);
  const sdz = snapToGrid(delta.z);
  const applyMovement = (t) => {
    drag.members.forEach((m) => {
      const mem = store.getEl(m.id);
      if (mem) {
        mem.transform.x = store.round(m.origX + sdx * t, 1);
        mem.transform.y = store.round(m.origY + sdy * t, 1);
        mem.transform.z = store.round(m.origZ + sdz * t, 1);
      }
    });
    buildScene();
    applyHighlight();
  };

  const draggedColliding = () => {
    const draggedIds = new Set(drag.members.map((m) => m.id));
    return store.state.elements.some((x) => draggedIds.has(x.id) && (x.colliding || x.outOfRoom));
  };

  applyMovement(1);
  let tFinal = 1;
  if (store.collisionResist && !drag.startColliding && draggedColliding()) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      applyMovement(mid);
      if (draggedColliding()) hi = mid;
      else lo = mid;
    }
    tFinal = lo;
    applyMovement(tFinal);
  }

  if (drag.asmOrigin) {
    const g = store.getGroup(el.groupId);
    if (g && g.assembly && g.assembly.origin) {
      g.assembly.origin.x = store.round(drag.asmOrigin.x + sdx * tFinal, 1);
      g.assembly.origin.y = store.round(drag.asmOrigin.y + sdy * tFinal, 1);
      g.assembly.origin.z = store.round(drag.asmOrigin.z + sdz * tFinal, 1);
    }
  }
  // strzałka przesunięcia
  const m0 = drag.members[0];
  if (m0) {
    const first = store.getEl(m0.id);
    if (first) showDragArrow({ x: m0.origX, y: m0.origY, z: m0.origZ }, { x: first.transform.x, y: first.transform.y, z: first.transform.z });
  }
  updateDimensions();
  store.hooks.refreshProps();
}

export function onPointerUp() {
  hideDragArrow();
  hideFaceHighlight();
  if (stretch) {
    stretch = null;
    updateDimensions();
    return;
  }
  const d = drag;
  drag = null;
  if (!d) { updateDimensions(); return; }
  if (d.moved) {
    if (d.elId && d.elId !== store.selectedId) {
      const el = store.getEl(d.elId);
      if (el) {
        store.setPickedGroup(d.scope);
        store.setMultiSelect([d.elId]);
        setSelected(d.elId);
      }
    }
  } else if (d.elId) {
    if (d.ctrl) {
      const idx = store.multiSelect.indexOf(d.elId);
      if (idx >= 0) store.multiSelect.splice(idx, 1);
      else store.multiSelect.push(d.elId);
      store.setPickedGroup(false);
      setSelected(d.elId);
    } else {
      store.setPickedGroup(d.scope);
      store.setMultiSelect([d.elId]);
      setSelected(d.elId);
    }
  } else {
    store.setMultiSelect([]);
    store.setPickedGroup(false);
    setSelected(null);
  }
  updateDimensions();
}

export function onDoubleClick(e) {
  if (e.target !== store.$('canvas')) return;
  const hit = pick(e);
  if (!hit || !hit.elId) return;
  const el = store.getEl(hit.elId);
  if (!el || (el.type !== 'door' && el.type !== 'drawer')) return;
  el.open = el.open ? 0 : 1;
  store.hooks.refreshProps();
}

function dominantAxis(el, screenDx, screenDy) {
  const origin = new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z);
  // Tylko osie X i Z (podłoga) — Y sterowane osobną opcją.
  const axes = { x: new THREE.Vector3(1, 0, 0), z: new THREE.Vector3(0, 0, 1) };
  let best = 'x', bestScore = -1;
  Object.keys(axes).forEach((name) => {
    const p0 = origin.clone().project(camera);
    const p1 = origin.clone().addScaledVector(axes[name], 100).project(camera);
    const ax = p1.x - p0.x, ay = p1.y - p0.y;
    const score = Math.abs(ax * screenDx + ay * screenDy);
    if (score > bestScore) { bestScore = score; best = name; }
  });
  return best;
}

function snapDrag(elId) {
  const dragged = store.getEl(elId);
  if (!dragged || dragged.type === 'confirmat' || dragged.type === 'eccentric') return { dx: 0, dz: 0 };
  const g = elementGroups.get(elId);
  if (!g) return { dx: 0, dz: 0 };
  const box = new THREE.Box3().setFromObject(g);
  const thresh = 10;
  let bestX = 0, bestZ = 0;
  store.state.elements.forEach((o) => {
    if (o.id === elId) return;
    if (o.type === 'confirmat' || o.type === 'eccentric') return;
    const og = elementGroups.get(o.id);
    if (!og) return;
    const ob = new THREE.Box3().setFromObject(og);
    const xc = [ob.min.x - box.min.x, ob.min.x - box.max.x, ob.max.x - box.min.x, ob.max.x - box.max.x];
    const zc = [ob.min.z - box.min.z, ob.min.z - box.max.z, ob.max.z - box.min.z, ob.max.z - box.max.z];
    xc.forEach((c) => { if (c !== 0 && Math.abs(c) < thresh && (bestX === 0 || Math.abs(c) < Math.abs(bestX))) bestX = c; });
    zc.forEach((c) => { if (c !== 0 && Math.abs(c) < thresh && (bestZ === 0 || Math.abs(c) < Math.abs(bestZ))) bestZ = c; });
  });
  return { dx: bestX, dz: bestZ };
}

export function rotateSelected(axis) {
  if (!store.selectedId) return;
  const el = store.getEl(store.selectedId);
  if (!el) return;
  if (el.groupId && store.pickedGroup) {
    const grp = store.getGroup(el.groupId);
    if (grp && grp.assembly) {
      if (axis === 'y') { rotateAssembly(el.groupId); return; }
    } else if (rotateGroup(el.groupId, axis)) {
      return;
    }
  }
  store.pushUndo();
  const key = axis === 'x' ? 'rx' : (axis === 'y' ? 'ry' : 'rz');
  el.transform[key] = ((el.transform[key] || 0) + Math.PI / 2) % (Math.PI * 2);
  if (el.transform[key] < 0) el.transform[key] += Math.PI * 2;
  store.hooks.afterStateChange();
}
