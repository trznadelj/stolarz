import * as THREE from 'three';
import * as store from './store.js';
import { raycaster, pointer, elementGroups, raycasterMeshes, connectionMeshes, panelMeshes, camera, controls, buildScene, applyHighlight, setSelected, updateDimensions, handleMeshes, updateHandles, showDragArrow, hideDragArrow, isQuadView, getQuadCamera, showFaceHighlight, hideFaceHighlight, pickOpening, toggleOpening, setHoverElement, toggleLamp, toggleCurtain, isLampElement, isCurtainElement, markShadowsDirty, elementWorldBox, positionElementGroup, scene as threeScene } from './scene.js';
import { rotateAssembly, rotateGroup } from './templates.js';
import { t as i18nText } from './i18n.js';
import { findSupportTop, isSupportElement, shouldAutoHeight, SUPPORT_HYSTERESIS } from './drag-height.js';
import { wallDockLimit } from './wall-geometry.js';

let axisLock = 'dominant';
let drag = null;
let stretch = null;
let pencil = null;
let pencilPreview = null;
let pencilMark = null;
let typedHint = null;
let snapGuide = null;
let snapGuideLabel = null;
let measure = null;
let measureVis = null;
let measureLabelEl = null;

export function clearMeasure() { measure = null; clearMeasureVisual(); }
function clearMeasureVisual() {
  if (measureVis) { threeScene.remove(measureVis); measureVis = null; }
  if (measureLabelEl) { measureLabelEl.remove(); measureLabelEl = null; }
}
function snapMeasurePoint(pt, elId) {
  const g = elementGroups.get(elId);
  if (!g) return null;
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  const xs = [box.min.x, box.max.x], ys = [box.min.y, box.max.y], zs = [box.min.z, box.max.z];
  const segs = [];
  for (const y of ys) for (const z of zs) segs.push([new THREE.Vector3(xs[0], y, z), new THREE.Vector3(xs[1], y, z)]);
  for (const x of xs) for (const z of zs) segs.push([new THREE.Vector3(x, ys[0], z), new THREE.Vector3(x, ys[1], z)]);
  for (const x of xs) for (const y of ys) segs.push([new THREE.Vector3(x, y, zs[0]), new THREE.Vector3(x, y, zs[1])]);
  let best = null, bd = Infinity;
  const line = new THREE.Line3();
  for (const [a, b] of segs) {
    line.set(a, b);
    const q = new THREE.Vector3();
    line.closestPointToPoint(pt, true, q);
    const d = q.distanceTo(pt);
    if (d < bd) { bd = d; best = q; }
  }
  return bd <= 90 ? best : null;
}
function showMeasureVisual(a, b, cam) {
  clearMeasureVisual();
  const g = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: 0xffd166, depthTest: false });
  // Metr mierzy GŁÓWNY wymiar (oś X, Y lub Z), nie przekątną — linia też wyrównana do osi
  const ddx = b.x - a.x, ddy = b.y - a.y, ddz = b.z - a.z;
  const adx = Math.abs(ddx), ady = Math.abs(ddy), adz = Math.abs(ddz);
  let axis, dist, bb;
  if (adx >= ady && adx >= adz) { axis = 'X'; dist = adx; bb = new THREE.Vector3(b.x, a.y, a.z); }
  else if (ady >= adx && ady >= adz) { axis = 'Y'; dist = ady; bb = new THREE.Vector3(a.x, b.y, a.z); }
  else { axis = 'Z'; dist = adz; bb = new THREE.Vector3(a.x, a.y, b.z); }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a.clone(), bb.clone()]), mat);
  line.renderOrder = 2000; g.add(line);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xffd166, depthTest: false });
  for (const p of [a, bb]) { const m = new THREE.Mesh(new THREE.SphereGeometry(12, 12, 12), dotMat); m.position.copy(p); m.renderOrder = 2001; g.add(m); }
  threeScene.add(g);
  measureVis = g;
  const mid = a.clone().add(bb).multiplyScalar(0.5);
  const c = cam || camera;
  const v = mid.clone().project(c);
  const wrap = store.$('viewport-wrap');
  const r = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0, width: 1, height: 1 };
  const lbl = document.createElement('div');
  lbl.id = 'measure-label';
  lbl.textContent = Math.round(dist) + ' mm (' + (dist / 10).toFixed(1) + ' cm) · ' + axis;
  lbl.style.cssText = 'position:absolute;z-index:9999;pointer-events:none;background:rgba(16,17,21,.9);color:#ffd166;border:1px solid rgba(255,209,102,.5);border-radius:6px;padding:4px 8px;font:600 12px system-ui;white-space:nowrap;transform:translate(-50%,-140%)';
  lbl.style.left = ((v.x * 0.5 + 0.5) * r.width) + 'px';
  lbl.style.top = ((-v.y * 0.5 + 0.5) * r.height) + 'px';
  if (wrap) wrap.appendChild(lbl);
  measureLabelEl = lbl;
}

// Podpowiedź „wpisz wymiar” podczas rozciągania (type-to-set jak w SketchUpie).
function showTypedHint(text) {
  if (typeof document === 'undefined') return;
  if (!typedHint) {
    typedHint = document.createElement('div');
    typedHint.style.cssText = 'position:fixed;left:50%;top:84px;transform:translateX(-50%);background:#1e1f24;border:2px solid #ffc107;color:#fff;padding:6px 14px;border-radius:8px;font:600 16px sans-serif;z-index:9999;pointer-events:none;display:none';
    document.body.appendChild(typedHint);
  }
  typedHint.textContent = text || '';
  typedHint.style.display = text ? 'block' : 'none';
}

function applyTypedStretch(v) {
  if (!stretch) return;
  const axis = stretch.lastAxis || stretch.faceAxis || 'x';
  const lc = stretch.localCorner;
  const sign = axis === 'x' ? lc.x : (axis === 'y' ? lc.y : lc.z);
  const origSize = Math.abs(2 * sign);
  if (!(v >= 1) || origSize < 0.01) return;
  const delta = (sign >= 0 ? 1 : -1) * (v - origSize);
  applyStretch(axis, delta);
  updateDimensions();
  store.hooks.refreshProps();
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (!stretch || !stretch.moved) return;
    const k = e.key;
    if (/^[0-9]$/.test(k)) {
      stretch.typed = (stretch.typed || '') + k;
      showTypedHint('Wymiar: ' + stretch.typed + ' mm — Enter ustawia, Esc anuluje');
      e.preventDefault();
      return;
    }
    if (k === '.' || k === ',') {
      if (stretch.typed && stretch.typed.indexOf('.') < 0 && stretch.typed.indexOf(',') < 0) stretch.typed += '.';
      showTypedHint('Wymiar: ' + (stretch.typed || '') + ' mm — Enter ustawia, Esc anuluje');
      e.preventDefault();
      return;
    }
    if (k === 'Backspace') {
      stretch.typed = (stretch.typed || '').slice(0, -1);
      showTypedHint(stretch.typed ? ('Wymiar: ' + stretch.typed + ' mm') : '');
      e.preventDefault();
      return;
    }
    if (k === 'Enter' && stretch.typed) {
      applyTypedStretch(parseFloat(String(stretch.typed).replace(',', '.')));
      stretch.typed = '';
      showTypedHint('');
      e.preventDefault();
      return;
    }
    if (k === 'Escape') {
      stretch.typed = '';
      showTypedHint('');
    }
  });
}

export function setAxisLock(mode) { axisLock = mode || ''; }

function pauseOrbit() { if (controls) controls.enabled = false; }
function resumeOrbit() { if (controls) controls.enabled = true; }

function selectScope(targetId) {
  const target = store.getEl(targetId);
  if (!target) return false;
  const isConn = target.type === 'confirmat' || target.type === 'eccentric' || target.type === 'through';
  if (isConn) return false;
  if (!target.groupId) return false;
  const cur = store.getEl(store.selectedId);
  if (cur && cur.groupId === target.groupId) return false;
  return true;
}

function dragMembers(targetId) {
  const el = store.getEl(targetId);
  if (!el) return [];
  const isConn = el.type === 'confirmat' || el.type === 'eccentric' || el.type === 'through';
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

function pickHitAt(clientX, clientY, cam, rect) {
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, cam);
  const hits = raycaster.intersectObjects(raycasterMeshes, false);
  for (const hit of hits) {
    const o = hit.object;
    if (o.visible === false) continue;
    if (o.userData.isGround) return null;
    const el = store.getEl(o.userData.elId);
    if (!el) continue;
    const lid = store.layerOfElement(el);
    const lcfg = store.layers && store.layers[lid];
    if (lcfg && (lcfg.visible === false || lcfg.selectable === false)) continue;
    return hit;
  }
  return null;
}

function isTouchPick(e) {
  if (e && (e.pointerType === 'touch' || e.pointerType === 'pen')) return true;
  if (e && e.pointerType === 'mouse') return false;
  try {
    return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  } catch (err) {
    return false;
  }
}

function elementScreenInfo(elId, cam, rect) {
  const g = elementGroups.get(elId);
  if (!g) return null;
  const box = new THREE.Box3().setFromObject(g);
  if (box.isEmpty()) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const v = new THREE.Vector3();
  for (let i = 0; i < 8; i++) {
    v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam);
    if (!isFinite(v.x) || !isFinite(v.y)) continue;
    const sx = rect.left + ((v.x + 1) / 2) * rect.width;
    const sy = rect.top + ((1 - v.y) / 2) * rect.height;
    if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
    if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
  }
  if (!isFinite(minX) || !isFinite(minY)) return null;
  const w = Math.max(0, maxX - minX), h = Math.max(0, maxY - minY);
  return { area: w * h, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

// Wybór dotykiem / rysikiem: zbieramy trafienia w promieniu ~22 px od palca i wybieramy
// element zajmujacy najwiecej miejsca pod palcem (z lekkim preferowaniem duzych plyt,
// a nie drobnicy typu konfirmaty), zamiast pierwszego trafionego piksela.
function pickTouch(e, cam, rect) {
  const radius = 22;
  const samples = [[0, 0, 3.2]];
  const rings = [[7, 8, 1.65], [14, 8, 1.0], [22, 12, 0.4]];
  rings.forEach(([r, n, w]) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      samples.push([Math.cos(a) * r, Math.sin(a) * r, w]);
    }
  });
  const cx = e.clientX, cy = e.clientY;
  const cands = new Map();
  for (const [dx, dy, w] of samples) {
    const x = cx + dx, y = cy + dy;
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue;
    const hit = pickHitAt(x, y, cam, rect);
    if (!hit || !hit.object.userData.elId) continue;
    const elId = hit.object.userData.elId;
    const dist = Math.hypot(dx, dy);
    let c = cands.get(elId);
    if (!c) { c = { elId, score: 0, bestDist: Infinity, bestWeight: -1, hit, el: store.getEl(elId) }; cands.set(elId, c); }
    c.score += w;
    if (dist < c.bestDist || (dist === c.bestDist && w > c.bestWeight)) { c.bestDist = dist; c.bestWeight = w; c.hit = hit; }
  }
  if (!cands.size) return null;
  let best = null, bestScore = -Infinity;
  cands.forEach((c) => {
    const el = c.el;
    let score = c.score;
    if (!el) return;
    // konfirmaty / mimośrody: nie zabieraj wyboru płytom, chyba że faktycznie celujemy w okucie
    const tiny = (el.type === 'confirmat' || el.type === 'eccentric' || el.type === 'through');
    if (tiny && !e.altKey) score *= 0.35;
    const info = elementScreenInfo(c.elId, cam, rect);
    if (info) {
      score += Math.min(1.8, Math.max(0, Math.log10(1 + info.area / 900) * 0.35)); // wiekszy element = lekkie preferowanie
      score -= Math.min(0.5, Math.hypot(info.cx - cx, info.cy - cy) / 600); // blizej srodka elementu = lepiej
    }
    if (score > bestScore) { bestScore = score; best = c; }
  });
  if (!best) return null;
  const o = best.hit.object;
  return { elId: best.elId, point: best.hit.point, normal: best.hit.face ? best.hit.face.normal.clone().transformDirection(o.matrixWorld) : null };
}

export function pick(e) {
  const { cam } = quadView(e);
  if (isQuadView() || !isTouchPick(e)) {
    setPointer(e);
    raycaster.setFromCamera(pointer, cam);
    const hits = raycaster.intersectObjects(raycasterMeshes, false);
    for (const hit of hits) {
      const o = hit.object;
      if (o.visible === false) continue;
      if (o.userData.isGround) return null;
      const el = store.getEl(o.userData.elId);
      if (!el) continue;
      const lid = store.layerOfElement(el);
      const lcfg = store.layers && store.layers[lid];
      if (lcfg && (lcfg.visible === false || lcfg.selectable === false)) continue;
      return { elId: o.userData.elId, point: hit.point, normal: hit.face ? hit.face.normal.clone().transformDirection(o.matrixWorld) : null };
    }
    return null;
  }
  return pickTouch(e, cam, store.$('canvas').getBoundingClientRect());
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

// --- Ołówek (jak w SketchUpie): rysowanie prostokąta na powierzchni → nowa płyta ---
function planeBasisFor(n) {
  const ref = Math.abs(n.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(ref, n).normalize();
  const v = new THREE.Vector3().crossVectors(n, u).normalize();
  return { u, v };
}

function worldPerPixel(cam, worldPoint) {
  const h = Math.max(1, store.$('canvas').clientHeight);
  if (cam.isPerspectiveCamera) return (2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.distanceTo(worldPoint)) / h;
  return ((cam.top - cam.bottom) / cam.zoom) / h;
}

// Punkty wnioskowania (inference): narożniki i środki krawędzi wszystkich płyt.
function collectSnapPoints() {
  const pts = [];
  const tmp = new THREE.Box3();
  store.state.elements.forEach((el) => {
    if (['panel', 'door', 'drawer', 'frame'].indexOf(el.type) < 0) return;
    const g = elementGroups.get(el.id);
    if (!g) return;
    g.updateMatrixWorld(true);
    tmp.setFromObject(g);
    if (tmp.isEmpty()) return;
    const xs = [tmp.min.x, tmp.max.x], ys = [tmp.min.y, tmp.max.y], zs = [tmp.min.z, tmp.max.z];
    const c = tmp.getCenter(new THREE.Vector3());
    xs.forEach((x) => ys.forEach((y) => zs.forEach((z) => pts.push(new THREE.Vector3(x, y, z)))));
    const mids = [
      [c.x, ys[0], zs[0]], [c.x, ys[0], zs[1]], [c.x, ys[1], zs[0]], [c.x, ys[1], zs[1]],
      [xs[0], c.y, zs[0]], [xs[0], c.y, zs[1]], [xs[1], c.y, zs[0]], [xs[1], c.y, zs[1]],
      [xs[0], ys[0], c.z], [xs[0], ys[1], c.z], [xs[1], ys[0], c.z], [xs[1], ys[1], c.z]
    ];
    mids.forEach((m) => pts.push(new THREE.Vector3(m[0], m[1], m[2])));
  });
  return pts;
}

function snapOnPlane(point, plane, cands, maxDist) {
  let best = null, bestD = maxDist;
  const proj = new THREE.Vector3();
  for (const c of cands) {
    if (Math.abs(plane.distanceToPoint(c)) > maxDist) continue;
    plane.projectPoint(c, proj);
    const d = proj.distanceTo(point);
    if (d < bestD) { bestD = d; best = proj.clone(); }
  }
  return best;
}

function ensurePencilPreview() {
  if (!pencilPreview) {
    pencilPreview = new THREE.Group();
    const pg = new THREE.PlaneGeometry(1, 1);
    const fill = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(pg), new THREE.LineBasicMaterial({ color: 0xffc107 }));
    pencilPreview.add(fill, edges);
    threeScene.add(pencilPreview);
  }
  if (!pencilMark) {
    pencilMark = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0x00e5ff, depthTest: false }));
    pencilMark.renderOrder = 10;
    threeScene.add(pencilMark);
  }
  pencilPreview.visible = true;
  pencilMark.visible = false;
}

function updatePencilPreview() {
  if (!pencil || !pencilPreview) return;
  const d = pencil.end.clone().sub(pencil.start);
  const du = d.dot(pencil.u), dv = d.dot(pencil.v);
  const w = Math.abs(du), h = Math.abs(dv);
  const center = pencil.start.clone().addScaledVector(pencil.u, du / 2).addScaledVector(pencil.v, dv / 2);
  pencilPreview.position.copy(center).addScaledVector(pencil.normal, 0.6);
  pencilPreview.quaternion.copy(pencil.q);
  pencilPreview.scale.set(Math.max(w, 1), Math.max(h, 1), 1);
  pencilPreview.visible = true;
  if (pencilMark) {
    pencilMark.visible = !!pencil.snapped;
    if (pencil.snapped) {
      const r = worldPerPixel(pencil.cam, pencil.end) * 6;
      pencilMark.position.copy(pencil.end).addScaledVector(pencil.normal, 1.2);
      pencilMark.scale.setScalar(r);
    }
  }
}

function finishPencil() {
  const p = pencil;
  pencil = null;
  if (pencilPreview) pencilPreview.visible = false;
  if (pencilMark) pencilMark.visible = false;
  if (!p) return;
  const d = p.end.clone().sub(p.start);
  const du = d.dot(p.u), dv = d.dot(p.v);
  const w = Math.abs(du), h = Math.abs(dv);
  if (w < 10 || h < 10) { updateDimensions(); return; }
  const center = p.start.clone().addScaledVector(p.u, du / 2).addScaledVector(p.v, dv / 2);
  const t = p.thickness || 18;
  const pos = center.clone().addScaledVector(p.normal, t / 2);
  const eul = new THREE.Euler().setFromQuaternion(p.q, 'XYZ');
  store.pushUndo();
  const matId = (store.state.materials[0] && store.state.materials[0].id) || undefined;
  const el = store.newPanel({
    width: store.round(w, 1), height: store.round(h, 1), thickness: t, materialId: matId,
    edgeBanding: { top: true, bottom: true, left: true, right: true }
  });
  el.transform = { x: store.round(pos.x, 1), y: store.round(pos.y, 1), z: store.round(pos.z, 1), rx: eul.x, ry: eul.y, rz: eul.z };
  store.state.elements.push(el);
  store.setMultiSelect([el.id]);
  store.setPickedGroup(false);
  store.setSelectedId(el.id);
  store.hooks.afterStateChange();
  setSelected(el.id);
  updateDimensions();
}

export function onPointerDown(e) {
  if (e.target !== store.$('canvas') || e.button !== 0) return;
  const v = quadView(e);
  if (store.tool !== 'measure' && measure) clearMeasure();
  hideSnapGuide();
  // Narzędzie Metr: pierwszy klik = punkt A, drugi = punkt B, trzeci = nowy pomiar
  if (store.tool === 'measure') {
    setPointer(e);
    raycaster.setFromCamera(pointer, v.cam);
    const hits = raycaster.intersectObjects(raycasterMeshes, false);
    let pt = null;
    if (hits.length) {
      pauseOrbit(); // na obiekcie: bez przesuwania kamery (LPM = pan tylko na pustym tle)
      pt = hits[0].point.clone();
      const elId = hits[0].object.userData.elId;
      if (elId) { const sn = snapMeasurePoint(pt, elId); if (sn) pt = sn; }
    } else {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const p0 = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(plane, p0)) pt = p0;
    }
    if (!pt) return;
    pt.x = Math.round(pt.x / 5) * 5; pt.y = Math.round(pt.y / 5) * 5; pt.z = Math.round(pt.z / 5) * 5;
    if (!measure || measure.b) { measure = { a: pt, b: null }; clearMeasureVisual(); }
    else { measure.b = pt; showMeasureVisual(measure.a, measure.b, v.cam); }
    return;
  }
  // Kliknięcie w drzwi/okno pomieszczenia — otwórz/zamknij zamiast zaznaczania mebli.
  setPointer(e);
  raycaster.setFromCamera(pointer, v.cam);
  const opId = pickOpening(raycaster);
  if (opId) { pauseOrbit(); toggleOpening(opId); return; }
  // Tryb Prezentacja: tylko oglądanie (bez zaznaczania, uchwytów skalowania i przesuwania mebli).
  // Kliknięcie w lampę włącznikiem przełącza jej światło (jak w kinie / na pokazie).
  if (store.workMode === 'presentation') {
    const hitP = pick(e);
    if (hitP && hitP.elId) {
      const lel = store.getEl(hitP.elId);
      if (lel && isLampElement(lel)) { pauseOrbit(); toggleLamp(lel.id); }
      else if (lel && isCurtainElement(lel)) { pauseOrbit(); toggleCurtain(lel.id); }
    }
    return;
  }
  const handle = (v.view === 'persp') ? pickHandle(e) : null;
  if (handle && handle.userData.handleEl) {
    const el = store.getEl(handle.userData.handleEl);
    if (el) {
      pauseOrbit();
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
  if (store.tool === 'pencil') {
    setPointer(e);
    const cam = v.cam;
    raycaster.setFromCamera(pointer, cam);
    const hits = raycaster.intersectObjects(panelMeshes, false);
    const h = hits.find((x) => x.object.visible !== false && x.face);
    if (!h) return;
    const normal = h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, h.point);
    const basis = planeBasisFor(normal);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(basis.u, basis.v, normal));
    const cands = collectSnapPoints();
    const wpp = worldPerPixel(cam, h.point);
    const snapped = snapOnPlane(h.point, plane, cands, wpp * 12);
    const start = snapped || h.point.clone();
    pencil = { cam, plane, normal, u: basis.u, v: basis.v, q, start, end: start.clone(), cands, snapped: !!snapped, thickness: 18 };
    pauseOrbit();
    ensurePencilPreview();
    updatePencilPreview();
    return;
  }
  const hit = e.altKey ? (pickConnection(e) || pick(e)) : pick(e);
  const target = hit && hit.elId ? hit.elId : null;
  const el = target ? store.getEl(target) : null;
  const isConn = el ? (el.type === 'confirmat' || el.type === 'eccentric' || el.type === 'through') : false;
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
        faceSign,
        origX: el.transform.x, origY: el.transform.y, origZ: el.transform.z,
        startX: p.x, startZ: p.z, startScreenY: e.clientY,
        startClientX: e.clientX, startClientY: e.clientY,
        moved: false, pushed: false
      };
      pauseOrbit();
    }
    return;
  }
  const scope = target ? selectScope(target) : false;
  const members = target ? dragMembers(target) : [];
  const dp = dragPlane(v.view, el || { transform: { x: 0, y: 0, z: 0 } });
  // W perspektywie prowadź po płaszczyźnie przez punkt chwytu (nie przez origin mebla) —
  // chwycony punkt podąża za kursorem 1:1, łatwiej trafić w ścianę i narożnik.
  if (el && hit && hit.point && v.cam && v.cam.isPerspectiveCamera && dp.axes[0] === 'x' && dp.axes[1] === 'z') {
    dp.offset = -hit.point.y;
  }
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
  const boxIds = members.filter(isSnapSolid).map((m) => m.id);
  const startBox = (members.length > 1 && boxIds.length) ? memberBodyBox(boxIds) : null;
  // Auto-wysokość (S117): bbox przeciąganych elementów + bboxy powierzchni (bez własnej grupy).
  const autoMemberIds = new Set(mapped.map((m) => m.id));
  const autoGroupId = (el && el.groupId) || null;
  const autoBox0 = new THREE.Box3();
  members.forEach((m) => {
    const g = elementGroups.get(m.id);
    if (!g) return;
    const b = new THREE.Box3().setFromObject(g);
    if (!b.isEmpty()) autoBox0.union(b);
  });
  const autoBoxOk = !autoBox0.isEmpty();
  const autoCandidates = [];
  if (autoBoxOk) {
    store.state.elements.forEach((o) => {
      if (!isSupportElement(o, { memberIds: autoMemberIds, groupId: autoGroupId })) return;
      const og = elementGroups.get(o.id);
      if (!og) return;
      const b = new THREE.Box3().setFromObject(og);
      if (!b.isEmpty()) autoCandidates.push({ id: o.id, box: b });
    });
  }
  drag = { elId: target, members: mapped, scope, ctrl: e.ctrlKey || e.metaKey, cam: v.cam, view: v.view, planeNormal: dp.normal, planeOffset: dp.offset, axes: dp.axes, startA1: p[dp.axes[0]], startA2: p[dp.axes[1]], startScreenY: e.clientY, startClientX: e.clientX, startClientY: e.clientY, moved: false, pushed: false, asmOrigin, startColliding, startBox, roomSnap: null, autoBox0: autoBoxOk ? autoBox0 : null, autoCandidates, autoTop: autoBoxOk ? autoBox0.min.y : 0, lastGood: new Map(mapped.map((m) => [m.id, { x: m.origX, y: m.origY, z: m.origZ }])) };
  if (target) {
    drag.collision = dragCollisionBases();
    drag._draggedIds = new Set(drag.members.map((m) => m.id));
    drag.collision.forEach((c) => { c.dragged = drag._draggedIds.has(c.id); });
    pauseOrbit();
  }
}

function localAxisVec(axis, q) {
  const v = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
  return v.applyQuaternion(q);
}

function worldUnitsPerPixel(cam, objPos) {
  const h = Math.max(1, store.$('canvas').clientHeight);
  if (cam && cam.isPerspectiveCamera) {
    const dist = cam.position.distanceTo(objPos);
    return (2 * dist * Math.tan((cam.fov * Math.PI) / 360)) / h;
  }
  if (cam && cam.isOrthographicCamera) return ((cam.top - cam.bottom) / (cam.zoom || 1)) / h;
  return 0;
}

function applyStretch(axis, delta) {
  const el = store.getEl(stretch.elId);
  if (!el) return;
  stretch.lastAxis = axis;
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
  if (stretch.typed) return; // trwa wpisywanie wymiaru z klawiatury — mysz nie zmienia rozmiaru
  const screenDist = Math.hypot(e.clientX - stretch.startClientX, e.clientY - stretch.startClientY);
  if (!stretch.moved && screenDist < 5) return;
  if (!stretch.pushed) { store.pushUndo('Rozciągnięcie'); stretch.pushed = true; }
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
    const scale = worldUnitsPerPixel(camera, objPos);
    const wy = (stretch.startScreenY - e.clientY) * scale;
    // normalna świata wskazuje na zewnątrz ściany; applyStretch liczy przyrost wzdłuż lokalnej +osi,
    // więc dla ściany odwróconej (faceSign = −1, np. po obrocie płyty o 90° w X) trzeba zmienić znak
    delta = new THREE.Vector3(dx, wy, dz).dot(stretch.faceNormalWorld) * (stretch.faceSign || 1);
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
    const scale = worldUnitsPerPixel(camera, objPos);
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

// --- S120: lekki ruch podczas przeciągania (bez buildScene na każdy ruch myszy) ---
// Migawka brył kolizji liczona raz przy pointerdown (światBox + pozycja z chwili startu). Podczas ruchu
// sprawdzamy kolizje czysto na bboxach (przesunięcie o deltę), bez przebudowy geometrii.
const DRAG_SOLID_TYPES = ['panel', 'door', 'drawer', 'frame', 'model'];
function dragCollisionBases() {
  const out = [];
  store.state.elements.forEach((e) => {
    if (DRAG_SOLID_TYPES.indexOf(e.type) < 0 || (e.type === 'model' && e.flat) || e.noCollide) return;
    const box = elementWorldBox(e.id);
    if (!box || box.isEmpty()) return;
    out.push({
      id: e.id, box,
      x: e.transform.x || 0, y: e.transform.y || 0, z: e.transform.z || 0,
      sliding: e.type === 'door' && e.doorType === 'sliding'
    });
  });
  return out;
}
function boxesOverlapShifted(a, ax, ay, az, b, bx, by, bz, eps) {
  const ox = Math.min(a.max.x + ax, b.max.x + bx) - Math.max(a.min.x + ax, b.min.x + bx);
  if (ox <= eps) return false;
  const oy = Math.min(a.max.y + ay, b.max.y + by) - Math.max(a.min.y + ay, b.min.y + by);
  if (oy <= eps) return false;
  const oz = Math.min(a.max.z + az, b.max.z + bz) - Math.max(a.min.z + az, b.min.z + bz);
  return oz > eps;
}
// Tanie kolizje na bboxach dla przeciąganych elementów w chwili t (0..1). Zwraca zbiory id.
function dragCollisionState(d, t, sdx, sdy, sdz) {
  const dx = sdx * t, dy = sdy * t, dz = sdz * t;
  const list = d.collision || [];
  const eps = 1;
  const colliding = new Set();
  const outOfRoom = new Set();
  for (let i = 0; i < list.length; i++) {
    const A = list[i];
    const ax = A.dragged ? dx : 0, ay = A.dragged ? dy : 0, az = A.dragged ? dz : 0;
    for (let j = i + 1; j < list.length; j++) {
      const B = list[j];
      if (!A.dragged && !B.dragged) continue;
      if (A.sliding && B.sliding) continue;
      const bx = B.dragged ? dx : 0, by = B.dragged ? dy : 0, bz = B.dragged ? dz : 0;
      if (boxesOverlapShifted(A.box, ax, ay, az, B.box, bx, by, bz, eps)) {
        if (A.dragged) colliding.add(A.id);
        if (B.dragged) colliding.add(B.id);
      }
    }
  }
  const room = store.room || {};
  const hw = (room.width || 0) / 2, hd = (room.depth || 0) / 2, hh = room.height > 0 ? room.height : 2400;
  const walls = store.planWalls || [];
  for (let k = 0; k < list.length; k++) {
    const E = list[k];
    if (!E.dragged) continue;
    if (hw > 0 && hd > 0) {
      const b = E.box;
      if (b.min.x + dx < -hw - eps || b.max.x + dx > hw + eps ||
          b.min.z + dz < -hd - eps || b.max.z + dz > hd + eps ||
          b.min.y + dy < -eps || b.max.y + dy > hh + eps) outOfRoom.add(E.id);
    }
    if (walls.length) {
      const tb = E.box.clone().translate(new THREE.Vector3(dx, dy, dz));
      if (store.wallHit(tb, 10)) colliding.add(E.id);
    }
  }
  return { colliding, outOfRoom, hit: colliding.size > 0 || outOfRoom.size > 0 };
}
// Przenosi istniejące grupy elementów (bez odbudowy sceny).
function moveDragGroups(members) {
  members.forEach((m) => {
    const mem = store.getEl(m.id);
    const g = elementGroups.get(m.id);
    if (mem && g) positionElementGroup(mem, g);
  });
}
// Cienie w trakcie przeciągania: max co ~120 ms (po puszczeniu buildScene wymusza pełną aktualizację).
function markDragShadowsThrottled(d) {
  const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (!d.lastShadowAt || now - d.lastShadowAt >= 120) {
    d.lastShadowAt = now;
    markShadowsDirty();
  }
}

export function onPointerMove(e) {
  if (store.workMode === 'presentation') return;
  // Podswietlenie calego mebla pod kursorem w trybie Ustawianie (delikatny niebieski)
  if (!drag && !stretch && !pencil && store.workMode === 'furniture' && (!e.pointerType || e.pointerType === 'mouse')) {
    if (e.target === store.$('canvas')) {
      const hit = pick(e);
      const hEl = hit && hit.elId ? store.getEl(hit.elId) : null;
      setHoverElement(hEl ? hEl.id : null);
    } else {
      setHoverElement(null);
    }
  }
  if (pencil) {
    setPointer(e);
    raycaster.setFromCamera(pointer, pencil.cam);
    const p = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(pencil.plane, p)) return;
    const wpp = worldPerPixel(pencil.cam, p);
    const snapped = snapOnPlane(p, pencil.plane, pencil.cands, wpp * 12);
    pencil.end.copy(snapped || p);
    pencil.snapped = !!snapped;
    updatePencilPreview();
    return;
  }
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
  if (!drag.pushed) { store.pushUndo('Przesunięcie'); drag.pushed = true; }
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
    const scale = worldUnitsPerPixel(drag.cam, objPos);
    delta.y = (drag.startScreenY - e.clientY) * scale;
  }

  // przyciąganie do krawędzi (tylko swobodny ruch w płaszczyźnie x/z — perspektywa/góra)
  if (store.snapEnabled && !verticalY && ax1 === 'x' && ax2 === 'z' && axisLock !== 'x' && axisLock !== 'z' && axisLock !== 'dominant') {
    const s = snapDrag(drag.elId);
    delta.x += s.dx;
    delta.z += s.dz;
  }

  // przyciąganie do siatki: wyrównujemy pozycję przeciąganego obiektu do siatki (jego kotwicy),
  // a cała grupa przesuwa się o tę samą deltę — nie „rozpada się" na siatce.
  const alignToGrid = (dv, orig) => {
    const g = store.gridSize || 0;
    return g > 0 ? (Math.round((orig + dv) / g) * g - orig) : dv;
  };
  const anchorMember = drag.members[0] || { origX: 0, origY: 0, origZ: 0 };
  let sdx = alignToGrid(delta.x, anchorMember.origX || 0);
  let sdy = alignToGrid(delta.y, anchorMember.origY || 0);
  let sdz = alignToGrid(delta.z, anchorMember.origZ || 0);

  // przyciąganie na żywo do ścian pokoju i narożnika (widok perspektywy / góra / quad)
  let roomSnap = null;
  if (store.snapEnabled && !verticalY && ax1 === 'x' && ax2 === 'z' && canRoomSnapDrag(drag) &&
      !e.shiftKey && axisLock !== 'x' && axisLock !== 'z' && axisLock !== 'dominant') {
    if (drag.startBox) {
      const anchorPos = new THREE.Vector3(anchorMember.origX || 0, anchorMember.origY || 0, anchorMember.origZ || 0);
      const threshold = roomSnapThreshold(drag.cam, anchorPos, 14);
      const candBox = drag.startBox.clone().translate(new THREE.Vector3(sdx, sdy, sdz));
      const rs = roomSnapForBox(candBox, threshold, drag.roomSnap);
      if (rs) {
        sdx += rs.dx;
        sdz += rs.dz;
        drag.roomSnap = {
          x: rs.x ? { side: rs.x.side, t: rs.x.t || threshold } : null,
          z: rs.z ? { side: rs.z.side, t: rs.z.t || threshold } : null
        };
        roomSnap = rs;
      } else {
        drag.roomSnap = null;
      }
    }
  } else {
    drag.roomSnap = null;
  }

  // Auto-wysokość (S117): w swobodnym ruchu w XZ obiekt sam staje na najwyższej powierzchni pod nim
  // (blat szafki/stół/półka → y = top powierzchni, podłoga y=0). Przy zablokowanej osi X/Y/Z — stara logika.
  if (drag.autoBox0 && !verticalY && shouldAutoHeight({ axisLock, axes: drag.axes })) {
    const probe = drag.autoBox0.clone().translate(new THREE.Vector3(sdx, 0, sdz));
    const top = findSupportTop({ box: probe, candidates: drag.autoCandidates, prevTop: drag.autoTop, hysteresis: SUPPORT_HYSTERESIS });
    sdy = top - drag.autoBox0.min.y;
    drag.autoTop = top;
  }

  const applyMovement = (t) => {
    drag.members.forEach((m) => {
      const mem = store.getEl(m.id);
      if (mem) {
        mem.transform.x = store.round(m.origX + sdx * t, 1);
        mem.transform.y = store.round(m.origY + sdy * t, 1);
        mem.transform.z = store.round(m.origZ + sdz * t, 1);
      }
    });
    // lekki ruch: przesuwamy istniejące grupy zamiast odbudowywać całą scenę
    moveDragGroups(drag.members);
  };

  let tFinal = 1;
  let finalState = null;
  if (drag.collision) {
    const stateAt1 = dragCollisionState(drag, 1, sdx, sdy, sdz);
    if (store.collisionResist && !drag.startColliding && stateAt1.hit) {
      let lo = 0, hi = 1;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (dragCollisionState(drag, mid, sdx, sdy, sdz).hit) hi = mid;
        else lo = mid;
      }
      tFinal = lo;
      finalState = dragCollisionState(drag, tFinal, sdx, sdy, sdz);
    } else {
      finalState = stateAt1;
    }
  } else {
    applyMovement(1);
  }
  if (drag.collision) {
    applyMovement(tFinal);
    // znaczniki kolizji dla przeciąganych na czas drag (pełny detectCollisions po puszczeniu)
    drag.members.forEach((m) => {
      if (!drag._draggedIds || !drag.collision.some((c) => c.id === m.id)) return;
      const mem = store.getEl(m.id);
      if (!mem) return;
      mem.colliding = finalState ? finalState.colliding.has(m.id) : false;
      mem.outOfRoom = finalState ? finalState.outOfRoom.has(m.id) : false;
    });
    markDragShadowsThrottled(drag);
  }
  if (roomSnap && tFinal < 0.999) roomSnap = null; // kolizja nie pozwoliła dojechać do ściany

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
  if (roomSnap) updateSnapGuide(roomSnap, e);
  else hideSnapGuide();
  updateDimensions();
  store.hooks.refreshProps();
}

const SNAP_SOLID_TYPES = ['panel', 'door', 'drawer', 'frame', 'model'];

function isSnapSolid(el) {
  return !!el && SNAP_SOLID_TYPES.indexOf(el.type) >= 0 && !(el.type === 'model' && el.flat) && !el.noCollide;
}

// Bryła mebla bez okuć (jak w detekcji kolizji) — do przyciągania licem do ściany.
function memberBodyBox(ids) {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  let any = false;
  (ids || []).forEach((id) => {
    const g = elementGroups.get(id);
    if (!g) return;
    g.updateMatrixWorld(true);
    g.traverse((o) => {
      if (!o.isMesh || o.userData.isHardware || o.userData.noCollide) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      box.union(tmp);
      any = true;
    });
  });
  return any && !box.isEmpty() ? box : null;
}

// Próg przyciągania do ścian: stały kątowo (px), więc w perspektywie z oddali jest łaskawszy,
// a z bliska precyzyjny. Zwraca milimetry.
function roomSnapThreshold(cam, anchorPos, px) {
  const wpp = worldUnitsPerPixel(cam, anchorPos);
  const th = wpp > 0 ? wpp * (px || 14) : 60;
  return Math.max(36, Math.min(120, th));
}

function wallCandidate(min, max, half, limit) {
  const cands = [
    { side: 'min', wall: -half, gap: min + half },
    { side: 'max', wall: half, gap: half - max }
  ];
  let best = null;
  for (const c of cands) {
    if (c.gap < -2 || c.gap > limit) continue;
    if (!best || Math.abs(c.gap) < Math.abs(best.gap)) best = c;
  }
  return best;
}

function heldWallCandidate(min, max, half, lock) {
  if (!lock) return null;
  const gap = lock.side === 'min' ? min + half : half - max;
  if (gap > lock.t * 1.05) return null; // odjechaliśmy od ściany — puść
  return { side: lock.side, wall: lock.side === 'min' ? -half : half, gap, t: lock.t };
}

// Zwraca poprawkę {dx,dz} dokującą mebel do ścian lub narożnika pokoju.
// prev = poprzednie przyciągnięcie (histereza — nie „drga” przy drobnym ruchu).
function roomSnapForBox(box, threshold, prev) {
  const room = store.room || {};
  const hw = (room.width || 0) / 2, hd = (room.depth || 0) / 2;
  if (!box || !(hw > 0 && hd > 0)) return null;
  // Krawedz bryly dockujemy 10 mm od lica sciany (wallDockLimit), zeby tyl plyty nie byl rowno ze sciana (z-fighting).
  const lx = wallDockLimit(hw), lz = wallDockLimit(hd);
  let cx = heldWallCandidate(box.min.x, box.max.x, lx, prev && prev.x);
  let cz = heldWallCandidate(box.min.z, box.max.z, lz, prev && prev.z);
  if (!cx && !cz) {
    // narożnik: obie osie blisko ścian → dociągnij obie naraz (z lekkim zapasem progu)
    const bx = wallCandidate(box.min.x, box.max.x, lx, threshold * 1.5);
    const bz = wallCandidate(box.min.z, box.max.z, lz, threshold * 1.5);
    if (bx && bz) {
      cx = Object.assign({ t: threshold * 1.5 }, bx);
      cz = Object.assign({ t: threshold * 1.5 }, bz);
      return { dx: -cx.gap, dz: -cz.gap, x: cx, z: cz, corner: true, xWall: cx.wall, zWall: cz.wall };
    }
    cx = wallCandidate(box.min.x, box.max.x, lx, threshold);
    if (cx) cx.t = threshold;
    cz = wallCandidate(box.min.z, box.max.z, lz, threshold);
    if (cz) cz.t = threshold;
  } else {
    if (!cx) { cx = wallCandidate(box.min.x, box.max.x, lx, threshold); if (cx) cx.t = threshold; }
    if (!cz) { cz = wallCandidate(box.min.z, box.max.z, lz, threshold); if (cz) cz.t = threshold; }
  }
  if (!cx && !cz) return null;
  return { dx: cx ? -cx.gap : 0, dz: cz ? -cz.gap : 0, x: cx, z: cz, corner: !!(cx && cz), xWall: cx ? cx.wall : null, zWall: cz ? cz.wall : null };
}

function ensureSnapGuide() {
  if (snapGuide) return snapGuide;
  const g = new THREE.Group();
  g.renderOrder = 1990;
  const mkLine = () => {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }));
    line.renderOrder = 1991;
    line.visible = false;
    g.add(line);
    return line;
  };
  const lineX = mkLine(); // ściana przy stałym X (linia wzdłuż Z)
  const lineZ = mkLine(); // ściana przy stałym Z (linia wzdłuż X)
  const ring = new THREE.Mesh(new THREE.RingGeometry(58, 78, 40),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 1992;
  ring.visible = false;
  g.add(ring);
  g.userData = { lineX, lineZ, ring };
  g.visible = false;
  threeScene.add(g);
  snapGuide = g;
  return g;
}

function updateSnapGuide(snap, e) {
  if (!snap) { hideSnapGuide(); return; }
  const g = ensureSnapGuide();
  const room = store.room || {};
  const hw = (room.width || 0) / 2, hd = (room.depth || 0) / 2;
  const y = 3;
  const { lineX, lineZ, ring } = g.userData;
  if (snap.xWall != null) {
    lineX.geometry.setFromPoints([new THREE.Vector3(snap.xWall, y, -hd), new THREE.Vector3(snap.xWall, y, hd)]);
    lineX.visible = true;
  } else lineX.visible = false;
  if (snap.zWall != null) {
    lineZ.geometry.setFromPoints([new THREE.Vector3(-hw, y, snap.zWall), new THREE.Vector3(hw, y, snap.zWall)]);
    lineZ.visible = true;
  } else lineZ.visible = false;
  if (snap.corner) {
    ring.position.set(snap.xWall, y + 1, snap.zWall);
    ring.visible = true;
  } else ring.visible = false;
  g.visible = true;
  if (!snapGuideLabel && typeof document !== 'undefined') {
    snapGuideLabel = document.createElement('div');
    snapGuideLabel.id = 'snap-guide-label';
    snapGuideLabel.style.cssText = 'position:absolute;z-index:9998;pointer-events:none;background:rgba(16,17,21,.9);color:#4fc3f7;border:1px solid rgba(79,195,247,.55);border-radius:6px;padding:3px 8px;font:600 12px system-ui;white-space:nowrap;transform:translate(-50%,150%)';
    const wrap = store.$('viewport-wrap');
    if (wrap) wrap.appendChild(snapGuideLabel);
  }
  if (snapGuideLabel) {
    snapGuideLabel.textContent = i18nText(snap.corner ? 'snap.roomCorner' : 'snap.wall');
    snapGuideLabel.style.color = snap.corner ? '#ffd166' : '#4fc3f7';
    snapGuideLabel.style.borderColor = snap.corner ? 'rgba(255,209,102,.55)' : 'rgba(79,195,247,.55)';
    const wrap = store.$('viewport-wrap');
    const r = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0 };
    if (e) {
      snapGuideLabel.style.left = (e.clientX - r.left) + 'px';
      snapGuideLabel.style.top = (e.clientY - r.top) + 'px';
    }
    snapGuideLabel.style.display = 'block';
  }
}

function hideSnapGuide() {
  if (snapGuide) snapGuide.visible = false;
  if (snapGuideLabel && snapGuideLabel.style.display !== 'none') snapGuideLabel.style.display = 'none';
}

function canRoomSnapDrag(d) {
  if (!d || !d.elId || !(d.members && d.members.length > 1)) return false;
  if (store.workMode !== 'furniture' && store.workMode !== 'construction') return false;
  const el = store.getEl(d.elId);
  if (!el || !el.groupId) return false;
  if (el.type === 'confirmat' || el.type === 'eccentric') return false;
  return true;
}

// Inteligentne wstawianie mebli: po przeciągnięciu mebel dociska się licem do ściany
// (także w narożniku - obie osie) albo staje na blacie innego mebla.
function smartSnapDrag(d) {
  if (!d || !d.moved || (store.workMode !== 'furniture' && store.workMode !== 'construction')) return;
  const el = store.getEl(d.elId);
  if (!el || !el.groupId) return;
  if (!d.members || d.members.length <= 1) return; // tylko cały mebel, nie pojedyncza płyta
  const gid = el.groupId;
  const memberIds = new Set(d.members.map((m) => m.id));
  const members = store.state.elements.filter((x) => memberIds.has(x.id));
  const boxIds = members.filter(isSnapSolid).map((m) => m.id);
  const box = memberBodyBox(boxIds);
  if (!box) return;
  let dx = 0, dz = 0, dy = 0;
  // ściany i narożnik pokoju (ten sam próg i logika co przyciąganie na żywo)
  const anchor = d.members[0] || { origX: 0, origY: 0, origZ: 0 };
  const threshold = roomSnapThreshold(d.cam, new THREE.Vector3(anchor.origX || 0, anchor.origY || 0, anchor.origZ || 0), 16);
  const rs = roomSnapForBox(box, threshold, null);
  if (rs) { dx = rs.dx; dz = rs.dz; }
  if (!dx && !dz) {
    // stanie na innym meblu (np. szafka na blacie)
    const ogids = new Set();
    store.state.elements.forEach((m) => { if (m.groupId && m.groupId !== gid) ogids.add(m.groupId); });
    let best = null;
    ogids.forEach((og) => {
      const ob = new THREE.Box3();
      let oany = false;
      store.state.elements.forEach((m) => {
        if (m.groupId !== og) return;
        if (['panel', 'door', 'drawer', 'frame'].indexOf(m.type) < 0) return;
        const g = elementGroups.get(m.id);
        if (!g) return;
        ob.union(new THREE.Box3().setFromObject(g));
        oany = true;
      });
      if (!oany || ob.isEmpty()) return;
      const gapY = box.min.y - ob.max.y;
      if (gapY > 0.5 && gapY <= 40) {
        const ox = Math.min(box.max.x, ob.max.x) - Math.max(box.min.x, ob.min.x);
        const oz = Math.min(box.max.z, ob.max.z) - Math.max(box.min.z, ob.min.z);
        if (ox > 80 && oz > 80 && (!best || gapY < best.gapY)) best = { gapY };
      }
    });
    if (best) dy = -best.gapY;
  }
  if (!dx && !dz && !dy) return;
  members.forEach((m) => {
    m.transform.x = store.round((m.transform.x || 0) + dx, 1);
    m.transform.y = store.round((m.transform.y || 0) + dy, 1);
    m.transform.z = store.round((m.transform.z || 0) + dz, 1);
  });
  const grpSnap = store.getGroup(gid);
  if (grpSnap && grpSnap.assembly && grpSnap.assembly.origin) {
    grpSnap.assembly.origin.x = store.round(grpSnap.assembly.origin.x + dx, 1);
    grpSnap.assembly.origin.y = store.round(grpSnap.assembly.origin.y + dy, 1);
    grpSnap.assembly.origin.z = store.round(grpSnap.assembly.origin.z + dz, 1);
  }
  return true;
}

export function onPointerUp(e) {
  resumeOrbit();
  if (pencil) { finishPencil(); return; }
  hideDragArrow();
  hideSnapGuide();
  hideFaceHighlight();
  if (stretch) {
    showTypedHint('');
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
    // Kliknięcie w lampę: Alt+klik zawsze, albo zwykły klik w już zaznaczoną lampę → włącz/wyłącz światło.
    // (Pierwszy klik w trybie edycji tylko zaznacza lampę — nie gasi jej przypadkiem.)
    const lampEl = store.getEl(d.elId);
    const wasSelectedOnly = store.selectedId === d.elId && store.multiSelect.length === 1 && store.multiSelect[0] === d.elId;
    if (lampEl && isLampElement(lampEl) && ((e && e.altKey) || wasSelectedOnly)) {
      store.setPickedGroup(d.scope);
      store.setMultiSelect([d.elId]);
      setSelected(d.elId);
      toggleLamp(d.elId);
      updateDimensions();
      return;
    }
    // Kliknięcie w zasłonę: Alt+klik albo klik w już zaznaczone zasłony → rozsuń/zasuń (jak lampy).
    if (lampEl && isCurtainElement(lampEl) && ((e && e.altKey) || wasSelectedOnly)) {
      store.setPickedGroup(d.scope);
      store.setMultiSelect([d.elId]);
      setSelected(d.elId);
      toggleCurtain(d.elId);
      updateDimensions();
      return;
    }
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
  if (d.moved) {
    smartSnapDrag(d);
    // pełna aktualizacja po puszczeniu: właściwe kolizje (czerwone), materiały, cienie i ray tracing
    buildScene();
    applyHighlight();
    updateDimensions();
    if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  } else {
    updateDimensions();
  }
}

export function onDoubleClick(e) {
  if (e.target !== store.$('canvas')) return;
  const hit = pick(e);
  if (!hit || !hit.elId) return;
  const el = store.getEl(hit.elId);
  if (!el) return;
  // Łóżko ze stelażem podnoszonym: podwójny klik podnosi/opuszcza stelaż z materacem
  if (el.liftPart) {
    const gid = el.groupId;
    const parts = store.state.elements.filter((x) => x.liftPart && (gid ? x.groupId === gid : x.id === el.id));
    const target = parts.some((x) => x.open) ? 0 : 1;
    parts.forEach((x) => { x.open = target; });
    store.hooks.refreshProps();
    return;
  }
  if (el.type === 'appliance' && (el.appliance === 'roller' || el.appliance === 'blinds')) {
    el.open = (Number(el.open) || 0) >= 0.5 ? 0 : 1;
    store.hooks.refreshProps();
    return;
  }
  if (el.type !== 'door' && el.type !== 'drawer') return;
  el.open = el.open ? 0 : 1;
  store.hooks.refreshProps();
}

function snapDrag(elId) {
  const dragged = store.getEl(elId);
  if (!dragged || dragged.type === 'confirmat' || dragged.type === 'eccentric' || dragged.type === 'through') return { dx: 0, dz: 0 };
  const g = elementGroups.get(elId);
  if (!g) return { dx: 0, dz: 0 };
  const box = new THREE.Box3().setFromObject(g);
  const thresh = 10;
  const draggedGroup = dragged.groupId || null;
  let bestX = 0, bestZ = 0;
  store.state.elements.forEach((o) => {
    if (o.id === elId) return;
    if (draggedGroup && o.groupId === draggedGroup) return; // nie przyciągaj mebla do własnych płyt
    if (o.type === 'confirmat' || o.type === 'eccentric' || o.type === 'through') return;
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
  store.pushUndo('Obrót');
  const key = axis === 'x' ? 'rx' : (axis === 'y' ? 'ry' : 'rz');
  el.transform[key] = ((el.transform[key] || 0) + Math.PI / 2) % (Math.PI * 2);
  if (el.transform[key] < 0) el.transform[key] += Math.PI * 2;
  store.hooks.afterStateChange();
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointercancel', () => { resumeOrbit(); hideSnapGuide(); }, true);
}
