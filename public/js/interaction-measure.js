// S440: wyciete z public/js/interaction.js — modul measure (bez zmian logiki; wspolny stan w S).
import * as THREE from 'three';
import * as store from './store.js';
import { raycaster, pointer, elementGroups, raycasterMeshes, connectionMeshes, panelMeshes, camera, controls, buildScene, applyHighlight, setSelected, updateDimensions, handleMeshes, updateHandles, showDragArrow, hideDragArrow, isQuadView, getQuadCamera, showFaceHighlight, hideFaceHighlight, pickOpening, isWalking, toggleOpening, setHoverElement, toggleLamp, toggleCurtain, toggleCeilingLights, toggleLightsNearSwitch, pokeCat, isLampElement, isCurtainElement, isSwitchElement, isCatElement, markShadowsDirty, elementWorldBox, positionElementGroup, scene as threeScene } from './scene.js';
import { rotateAssembly, rotateGroup } from './templates.js';
import { t as i18nText } from './i18n.js';
import { findSupportTop, isSupportElement, shouldAutoHeight, SUPPORT_HYSTERESIS } from './drag-height.js';
import { wallDockLimit } from './wall-geometry.js';
import { isCoverElement, snapCoverToOpening, applyCoverFit } from './decorations.js';
import { MIN_RECT, THICKNESS_AXIS_MM, clampThickness, parseDims, parseThickness, applyTypedDims, dragThickness, extrudePlacement, loadLastThickness, saveLastThickness, validRect, typedAppend, typedBackspace, MIN_POLY_POINTS, MAX_POLY_POINTS, POLY_CLOSE_PX, normalizePolygon, extrudePolyPlacement, roundPoint, cleanPolygonPoints, polygonArea, isSelfIntersecting, loadLastMode, saveLastMode, normalizePencilMode, parseLineInput, placeNextPoint, normalizePencilTarget, validateCutPolygon, panelOutlinePoints, pointInPolygonStrict } from './pencil-pushpull.js';
import { GUIDE_MIN_OFFSET, GUIDE_EXTENT, guideEndpoints, createGuide, guidesOf, guideIntersections, offsetGuideFromDrag, axisGuideFromDrag, chooseParallelDir, initialGuideMode, axisDir, inferGuideAxisFromCursor, inferGuideAxisFromScreen, edgeDirsForAxes, snapPointOnGuides, snapGuidesOnPlane, guideRectangleStatus, guideRectPanelSpec, guideProgress, snapBoxToGuides, parseGuideLength, typedAppend as guideTypedAppend, typedBackspace as guideTypedBackspace, snapPointToBoxEdge, removeGuide, snapPointToPolyEdge, polyEdgeDirsAt, preferredOffsetDir } from './guides.js'; // S427: krawędzie poly (trapez) — snap startu i kierunek prowadnicy // S362: snapGuidesOnPlane + guideRectangleStatus ('Płyta z prowadnic'); S363: snapPointToBoxEdge (dokładny start na krawędzi)
import { normalizePencilPlaneMode, loadLastPlaneMode, saveLastPlaneMode, resolveEmptyStart, snapPointToGrid, GRID_STEP, GRID_MINOR, GRID_MAJOR, GRID_EXTENT, EMPTY_SNAP_PX } from './pencil-empty.js'; // S376: Ołówek w pustce — prowadnice 3D, płaszczyzny XZ/XY/YZ, siatka 10 mm
import { SNAP_STEP, FINE_STEP, rectOutline, panelOutline, offsetPolygon, offsetPanel, applyPanelOffset, panelWorldYRange, anchorPanelOnFloor, parseOffsetInput, typedOffsetAppend, typedOffsetBackspace, signedOffsetFromPoint } from './panel-offset.js'; // S359: Offset obrysu płyty (F), S361: zakotwiczenie na podłodze
import { computeSnap, collectSnapTargets, describeGuides, thresholdForPixels } from './snap-magnet.js';
import { createMagnetGuide } from './snap-magnet-guide.js';
import { autoConnectAfterDrop } from './auto-contact.js';
import { duplicateForDrag } from './drag-duplicate.js';
import { quatForEl, gizmoDims, gizmoField, gizmoSnapCandidates, resolveGizmoSize, axisDragDelta, stretchElement } from './resize-gizmo.js'; // S340: gizmo rozciągania płyt
import { rotateTargetInfo, applyElementRotation, applyGroupRotation, quantizeRotateDeg, formatRotateDeg, typedRotateKey, rayHitOnAxisPlane, signedAngleAroundAxis, isRotateAxis, ROTATE_HOVER_COLOR, angleAtVertexDeg, formatAngleDeg } from './rotate-gizmo.js'; // S356: narzędzie Obróć + kątomierz
import * as linesMod from './lines.js';
import * as linesScene from './lines-scene.js'; // S419: linie (krawedzie) i plaszczyzny (twarze) + push/pull
import * as guidesScene from './guides-scene.js'; // S422: zaznaczanie linii pomocniczych (dlugosc/etykieta)
import { resolveCountertopSegment, selectCountertopSegment, selectCountertopWhole } from './blat-selection.js';
import { pickGuideAtScreen, GUIDE_PICK_TOL_PX } from './guide-picking.js'; // S424: trafianie w linie pomocnicze
import { selectedMeasurements, fmtMm, guideMeasure } from './line-labels.js'; // S437: dlugosc zaznaczonej linii w HUD
import { setGuideHighlight, guidesSceneVisible } from './guides-scene.js'; // S424: podswietlenie linii
import { S } from './interaction-core.js';
import { collectSnapPoints, fromPlainV, toPlainV, updateSnapIndicator, worldPerPixel } from './interaction-core.js';
import { resolveSnap } from './snap-core.js'; // S472: jeden wynik snapu (guide > line > grid)
import { cancelPencil } from './interaction-pencil.js';

export function clearMeasure() { S.measure = null; clearMeasureVisual(); if (S.measureHover) S.measureHover.visible = false; S.measureMode = 'dist'; hideMeasureHud(); cancelPencil(); }

// S356: tryb Metra — odległość (2 punkty) albo kątomierz (wierzchołek + 2 ramiona).
export function setMeasureMode(mode) {
  S.measureMode = mode === 'angle' ? 'angle' : 'dist';
  S.measure = null;
  clearMeasureVisual();
  if (S.measureHover) S.measureHover.visible = false;
  updateMeasureHud();
}

export function toggleMeasureMode() { setMeasureMode(S.measureMode === 'angle' ? 'dist' : 'angle'); }

export function getMeasureMode() { return S.measureMode; }

export function showMeasureHud() { updateMeasureHud(); }

export function ensureMeasureHud() {
  if (typeof document === 'undefined' || !document.createElement || !document.body) return null;
  if (S.measureHud) return S.measureHud;
  const wrap = document.createElement('div');
  wrap.id = 'measure-hud';
  wrap.style.cssText = 'position:fixed;left:50%;top:84px;transform:translateX(-50%);display:flex;gap:6px;align-items:center;background:#1e1f24;border:1px solid #3f424c;border-radius:10px;padding:5px 8px;z-index:9998;font:600 13px system-ui,sans-serif;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.35)';
  const mk = (mode, key) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (b.dataset) b.dataset.measureMode = mode;
    b.style.cssText = 'border:1px solid #525869;background:#2a2c34;color:#e5e7eb;border-radius:7px;padding:3px 10px;font:600 13px system-ui,sans-serif;cursor:pointer';
    b.textContent = i18nText(key);
    b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); setMeasureMode(mode); };
    wrap.appendChild(b);
    return b;
  };
  const bDist = mk('dist', 'measure.mode.dist');
  const bAngle = mk('angle', 'measure.mode.angle');
  S.measureHudHint = document.createElement('span');
  S.measureHudHint.style.cssText = 'opacity:.8;font-weight:500;margin-left:4px;white-space:nowrap';
  wrap.appendChild(S.measureHudHint);
  document.body.appendChild(wrap);
  S.measureHud = wrap;
  S.measureHudBtns = { dist: bDist, angle: bAngle };
  return S.measureHud;
}

export function updateMeasureHud() {
  const h = ensureMeasureHud();
  if (!h) return;
  h.style.display = '';
  if (S.measureHudBtns) {
    const sync = (b, on) => { if (!b || !b.style) return; b.style.background = on ? '#2563eb' : '#2a2c34'; b.style.borderColor = on ? '#60a5fa' : '#525869'; };
    sync(S.measureHudBtns.dist, S.measureMode !== 'angle');
    sync(S.measureHudBtns.angle, S.measureMode === 'angle');
    if (S.measureHudBtns.dist) S.measureHudBtns.dist.textContent = i18nText('measure.mode.dist');
    if (S.measureHudBtns.angle) S.measureHudBtns.angle.textContent = i18nText('measure.mode.angle') + ' (A)';
  }
  if (S.measureHudHint) {
    let t = '';
    if (S.measureMode === 'angle') {
      if (!S.measure || !S.measure.a) t = i18nText('measure.hint.angleVertex');
      else if (!S.measure.b) t = i18nText('measure.hint.angleArm');
      else t = i18nText('measure.hint.angleDone');
    } else t = i18nText('measure.hint.dist');
    S.measureHudHint.textContent = t;
  }
}

export function hideMeasureHud() { if (S.measureHud) S.measureHud.style.display = 'none'; }

export function disposeMeasureGroup(g) {
  if (!g || typeof g.traverse !== 'function') return;
  g.traverse((o) => {
    if (o.geometry && typeof o.geometry.dispose === 'function') o.geometry.dispose();
    if (o.material && typeof o.material.dispose === 'function') o.material.dispose();
  });
}

export function clearMeasureVisual() {
  if (S.measureVis) { disposeMeasureGroup(S.measureVis); threeScene.remove(S.measureVis); S.measureVis = null; }
  if (S.measureStartVis) { disposeMeasureGroup(S.measureStartVis); threeScene.remove(S.measureStartVis); S.measureStartVis = null; }
  if (S.measureLabelEl) { S.measureLabelEl.remove(); S.measureLabelEl = null; }
}

export function snapMeasurePoint(pt, elId, maxDist) {
  const g = elementGroups.get(elId);
  if (!g) return null;
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  const xs = [box.min.x, box.max.x], ys = [box.min.y, box.max.y], zs = [box.min.z, box.max.z];
  const c = box.getCenter(new THREE.Vector3());
  const lim = maxDist || 90;
  // Środki ścian (środki bryły) — też łapiemy.
  const centers = [
    [xs[0], c.y, c.z], [xs[1], c.y, c.z], [c.x, ys[0], c.z], [c.x, ys[1], c.z], [c.x, c.y, zs[0]], [c.x, c.y, zs[1]]
  ];
  let bestC = null, bdC = lim;
  for (const m of centers) { const v = new THREE.Vector3(m[0], m[1], m[2]); const d = v.distanceTo(pt); if (d < bdC) { bdC = d; bestC = v; } }
  if (bestC) return bestC;
  const segs = [];
  for (const y of ys) for (const z of zs) segs.push([new THREE.Vector3(xs[0], y, z), new THREE.Vector3(xs[1], y, z)]);
  for (const x of xs) for (const z of zs) segs.push([new THREE.Vector3(x, ys[0], z), new THREE.Vector3(x, ys[1], z)]);
  for (const x of xs) for (const y of ys) segs.push([new THREE.Vector3(x, y, zs[0]), new THREE.Vector3(x, y, zs[1])]);
  let best = null, bd = lim;
  const line = new THREE.Line3();
  for (const [a, b] of segs) {
    line.set(a, b);
    const q = new THREE.Vector3();
    line.closestPointToPoint(pt, true, q);
    const d = q.distanceTo(pt);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

// S184: Metr — snap do narożników/krawędzi/środków (wspólne punkty elementów) z większym promieniem, potem siatka 5 mm.
export function measurePointFromHit(pt, elId, cam) {
  const maxDist = Math.max(45, worldPerPixel(cam || camera, pt) * 18);
  const pxPerMm = maxDist > 0 ? (maxDist / 18) : 1; // maxDist = wpp * 18 px
  const cands = [];
  // S362: Metr łapie też prowadnice — przecięcia i punkty na prowadnicy (S472: typ guide).
  if (store.showGuides !== false) {
    const list = guidesOf(store.state);
    if (list.length) {
      for (const p of guideIntersections(list)) {
        const v = new THREE.Vector3(p.x, p.y, p.z); const d = v.distanceTo(pt);
        cands.push({ type: 'guide', kind: 'intersection', point: v, mmDist: d, pxDist: d / pxPerMm });
      }
      const gs = snapPointOnGuides(toPlainV(pt), list, maxDist);
      if (gs) { const gp = fromPlainV(gs.point); const d = gp.distanceTo(pt); cands.push({ type: 'guide', kind: 'guide', point: gp, mmDist: d, pxDist: d / pxPerMm }); }
    }
  }
  collectSnapPoints().forEach((c) => { const d = c.distanceTo(pt); cands.push({ type: 'line', kind: 'corner', point: c.clone(), mmDist: d, pxDist: d / pxPerMm }); });
  if (elId) { const sn = snapMeasurePoint(pt, elId, maxDist); if (sn) { const d = sn.distanceTo(pt); cands.push({ type: 'line', kind: 'edge', point: sn, mmDist: d, pxDist: d / pxPerMm }); } }
  const g = pt.clone();
  g.x = Math.round(g.x / 5) * 5; g.y = Math.round(g.y / 5) * 5; g.z = Math.round(g.z / 5) * 5;
  cands.push({ type: 'grid', kind: 'grid', point: g, mmDist: 5, pxDist: 0 }); // fallback: siatka 5 mm
  const best = (typeof resolveSnap === 'function') ? resolveSnap(cands, { tolPx: 18 }) : null; // S472
  if (best && best.type !== 'grid') { updateSnapIndicator(best.type, best.kind); return { pt: best.point, snapped: true, kind: best.kind || 'corner', type: best.type }; }
  updateSnapIndicator('grid', 'grid');
  return { pt: g, snapped: false, kind: 'grid' };
}

export function ensureMeasureHover() {
  if (!S.measureHover) {
    S.measureHover = new THREE.Mesh(new THREE.SphereGeometry(16, 16, 12), new THREE.MeshBasicMaterial({ color: 0x00e5ff, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 }));
    S.measureHover.renderOrder = 2003;
    S.measureHover.visible = false;
    threeScene.add(S.measureHover);
  }
  return S.measureHover;
}

export function showMeasureStart(a) {
  clearMeasureVisual();
  const g = new THREE.Group();
  // S185: jasna taśma krawiecka z ciemną obwódką — czytelna na ciemnym i jasnym tle.
  const ink = new THREE.MeshBasicMaterial({ color: 0x0f172a, depthTest: false, depthWrite: false });
  const tape = new THREE.MeshBasicMaterial({ color: 0xf8fafc, depthTest: false, depthWrite: false });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(21, 16, 12), ink);
  halo.position.copy(a); halo.renderOrder = 2001; g.add(halo);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(17, 16, 12), tape);
  dot.position.copy(a); dot.renderOrder = 2002; g.add(dot);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(31, 5, 8, 28), ink);
  ring.position.copy(a); ring.rotation.x = Math.PI / 2; ring.renderOrder = 2001; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(31, 2.5, 8, 28), tape);
  ring2.position.copy(a); ring2.rotation.x = Math.PI / 2; ring2.renderOrder = 2002; g.add(ring2);
  threeScene.add(g);
  S.measureStartVis = g;
}

export function showMeasureVisual(a, b, cam) {
  clearMeasureVisual();
  const g = new THREE.Group();
  // S185: metr krawiecki — jasna taśma z ciemną obwódką i podziałką (100 mm / 500 mm).
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const total = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const dir = new THREE.Vector3(dx, dy, dz);
  const len = dir.length();
  const ink = new THREE.MeshBasicMaterial({ color: 0x0f172a, depthTest: false, depthWrite: false });
  const tape = new THREE.MeshBasicMaterial({ color: 0xf8fafc, depthTest: false, depthWrite: false });
  if (len > 0.01) {
    dir.normalize();
    const outline = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.4, len, 12), ink);
    outline.position.copy(a).addScaledVector(dir, len / 2);
    outline.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    outline.renderOrder = 1999; g.add(outline);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, len, 12), tape);
    bar.position.copy(outline.position);
    bar.quaternion.copy(outline.quaternion);
    bar.renderOrder = 2000; g.add(bar);
    // Podziałka co 100 mm (co 500 mm dłuższa kreska).
    const ticks = Math.min(80, Math.floor(len / 100));
    if (ticks > 0) {
      const tickGroup = new THREE.Group();
      tickGroup.position.copy(a);
      tickGroup.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
      for (let i = 1; i <= ticks; i++) {
        const major = i % 5 === 0;
        const tick = new THREE.Mesh(new THREE.BoxGeometry(4, major ? 17 : 9, 4), ink);
        tick.position.set(i * 100, 0, 0);
        tick.renderOrder = 2001;
        tickGroup.add(tick);
      }
      g.add(tickGroup);
    }
    // Groty na obu końcach (skierowane na zewnątrz).
    const coneOut = new THREE.ConeGeometry(13, 32, 12);
    const coneIn = new THREE.ConeGeometry(9, 25, 12);
    const addCone = (pos, outDir) => {
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), outDir);
      const o = new THREE.Mesh(coneOut, ink); o.position.copy(pos); o.quaternion.copy(q); o.renderOrder = 2000; g.add(o);
      const m = new THREE.Mesh(coneIn, tape); m.position.copy(pos); m.quaternion.copy(q); m.renderOrder = 2001; g.add(m);
    };
    addCone(a.clone().addScaledVector(dir, -16), dir.clone().negate());
    addCone(b.clone().addScaledVector(dir, 16), dir.clone());
  }
  // Uchwyty (kule) na końcach pomiaru.
  for (const p of [a, b]) {
    const halo = new THREE.Mesh(new THREE.SphereGeometry(21, 16, 12), ink); halo.position.copy(p); halo.renderOrder = 2001; g.add(halo);
    const m = new THREE.Mesh(new THREE.SphereGeometry(17, 16, 12), tape); m.position.copy(p); m.renderOrder = 2002; g.add(m);
  }
  threeScene.add(g);
  S.measureVis = g;
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const c = cam || camera;
  const v = mid.clone().project(c);
  const wrap = store.$('viewport-wrap');
  const r = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0, width: 1, height: 1 };
  const lbl = document.createElement('div');
  lbl.id = 'measure-label';
  lbl.className = 'measure-tape-label';
  lbl.innerHTML = '<div class="mt-total">' + Math.round(total) + ' mm</div>' +
    '<div class="mt-deltas"><span>ΔX ' + Math.round(dx) + ' mm</span><span>ΔY ' + Math.round(dy) + ' mm</span><span>ΔZ ' + Math.round(dz) + ' mm</span></div>';
  lbl.style.left = ((v.x * 0.5 + 0.5) * r.width) + 'px';
  lbl.style.top = ((-v.y * 0.5 + 0.5) * r.height) + 'px';
  if (wrap) wrap.appendChild(lbl);
  S.measureLabelEl = lbl;
}

// S356: kątomierz — wspólne elementy rysunku (taśma z obwódką, znaczniki punktów).
export function addMeasureMarker(g, p, ink, tape) {
  const halo = new THREE.Mesh(new THREE.SphereGeometry(21, 16, 12), ink); halo.position.copy(p); halo.renderOrder = 2001; g.add(halo);
  const m = new THREE.Mesh(new THREE.SphereGeometry(17, 16, 12), tape); m.position.copy(p); m.renderOrder = 2002; g.add(m);
}

export function addMeasureSegment(g, a, b, ink, tape) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 0.01) return;
  dir.normalize();
  const outline = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.4, len, 12), ink);
  outline.position.copy(a).addScaledVector(dir, len / 2);
  outline.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  outline.renderOrder = 1999; g.add(outline);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, len, 12), tape);
  bar.position.copy(outline.position);
  bar.quaternion.copy(outline.quaternion);
  bar.renderOrder = 2000; g.add(bar);
}

export function showAngleArm(vertex, a) {
  clearMeasureVisual();
  const g = new THREE.Group();
  const ink = new THREE.MeshBasicMaterial({ color: 0x0f172a, depthTest: false, depthWrite: false });
  const tape = new THREE.MeshBasicMaterial({ color: 0xf8fafc, depthTest: false, depthWrite: false });
  addMeasureSegment(g, vertex, a, ink, tape);
  addMeasureMarker(g, vertex, ink, tape);
  addMeasureMarker(g, a, ink, tape);
  threeScene.add(g);
  S.measureVis = g;
}

export function showAngleVisual(vertex, a, b, cam) {
  clearMeasureVisual();
  const g = new THREE.Group();
  const ink = new THREE.MeshBasicMaterial({ color: 0x0f172a, depthTest: false, depthWrite: false });
  const tape = new THREE.MeshBasicMaterial({ color: 0xf8fafc, depthTest: false, depthWrite: false });
  addMeasureSegment(g, vertex, a, ink, tape);
  addMeasureSegment(g, vertex, b, ink, tape);
  let deg = angleAtVertexDeg(vertex, a, b);
  if (deg == null) deg = 0;
  let labelPos = null;
  const u = new THREE.Vector3().subVectors(a, vertex);
  const w = new THREE.Vector3().subVectors(b, vertex);
  const lu = u.length(), lw = w.length();
  if (lu > 0.01 && lw > 0.01) {
    const un = u.clone().normalize(), wn = w.clone().normalize();
    const cross = new THREE.Vector3().crossVectors(un, wn);
    const cl = cross.length();
    const ang = Math.acos(Math.max(-1, Math.min(1, un.dot(wn))));
    const r = Math.max(18, Math.min(lu, lw) * 0.32);
    if (cl > 1e-4) {
      const n = cross.clone().multiplyScalar(1 / cl);
      const yAx = new THREE.Vector3().crossVectors(n, un).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(un, yAx, n));
      const arcHalo = new THREE.Mesh(new THREE.TorusGeometry(r, 6.4, 8, 40, Math.max(0.02, ang)), ink);
      arcHalo.position.copy(vertex); arcHalo.quaternion.copy(q); arcHalo.renderOrder = 2000; g.add(arcHalo);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(r, 3.6, 8, 40, Math.max(0.02, ang)), tape);
      arc.position.copy(vertex); arc.quaternion.copy(q); arc.renderOrder = 2001; g.add(arc);
      labelPos = vertex.clone().addScaledVector(un.clone().add(wn).normalize(), r + 40);
    }
  }
  addMeasureMarker(g, vertex, ink, tape);
  addMeasureMarker(g, a, ink, tape);
  addMeasureMarker(g, b, ink, tape);
  threeScene.add(g);
  S.measureVis = g;
  if (!labelPos) labelPos = vertex.clone().add(new THREE.Vector3(0, 40, 0));
  const c = cam || camera;
  const v = labelPos.clone().project(c);
  const wrap = store.$('viewport-wrap');
  const rct = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0, width: 1, height: 1 };
  const lbl = document.createElement('div');
  lbl.id = 'measure-label';
  lbl.className = 'measure-tape-label';
  lbl.innerHTML = '<div class="mt-total">' + formatAngleDeg(deg) + '</div><div class="mt-deltas"><span>' + store.escapeHtml(i18nText('measure.angle')) + '</span></div>';
  lbl.style.left = ((v.x * 0.5 + 0.5) * rct.width) + 'px';
  lbl.style.top = ((-v.y * 0.5 + 0.5) * rct.height) + 'px';
  if (wrap) wrap.appendChild(lbl);
  S.measureLabelEl = lbl;
}
