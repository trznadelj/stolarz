// S440: wyciete z public/js/interaction.js — modul core (bez zmian logiki; wspolny stan w S).
import * as THREE from 'three';
import * as store from './store.js';
import { raycaster, pointer, elementGroups, raycasterMeshes, connectionMeshes, panelMeshes, camera, controls, buildScene, applyHighlight, setSelected, updateDimensions, handleMeshes, updateHandles, showDragArrow, hideDragArrow, isQuadView, getQuadCamera, showFaceHighlight, hideFaceHighlight, pickOpening, isWalking, toggleOpening, setHoverElement, toggleLamp, toggleCurtain, toggleCeilingLights, toggleLightsNearSwitch, pokeCat, isLampElement, isCurtainElement, isSwitchElement, isCatElement, markShadowsDirty, elementWorldBox, positionElementGroup, scene as threeScene } from './scene.js';
import { rotateAssembly, rotateGroup } from './templates.js';
import { membersForScope, kitchenRunIdOf } from './selection-hierarchy.js'; // S693: zaznaczanie hierarchiczne (kuchnia -> szafka -> element)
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
import { MOVE_TYPED_MAX } from './move-typed.js'; // S699: type-to-set przesuwania
import { resolveSnap } from './snap-core.js'; // S472: wspolny priorytet snapow + jeden wynik
import { moveTargetInfo, moveAxisVec, moveDeltaAlongAxis, resolveMoveAxisDelta, moveOffsetForAxis, projectMovePoint, MOVE_HOVER_COLOR, MOVE_TOUCH_PX, MOVE_LEN } from './move-gizmo.js'; // S450: strzalki przesuwania X/Y/Z
import { pointSegmentDistPx } from './guide-picking.js'; // S463: pick strzalek ruchu w pikselach (44 px celu dotykowego)
import * as linesMod from './lines.js';
import * as linesScene from './lines-scene.js'; // S419: linie (krawedzie) i plaszczyzny (twarze) + push/pull
import * as guidesScene from './guides-scene.js'; // S422: zaznaczanie linii pomocniczych (dlugosc/etykieta)
import { resolveCountertopSegment, selectCountertopSegment, selectCountertopWhole } from './blat-selection.js';
import { pickGuideAtScreen, GUIDE_PICK_TOL_PX } from './guide-picking.js'; // S424: trafianie w linie pomocnicze
import { selectedMeasurements, fmtMm, guideMeasure } from './line-labels.js'; // S437: dlugosc zaznaczonej linii w HUD
import { setGuideHighlight, guidesSceneVisible } from './guides-scene.js'; // S424: podswietlenie linii
import { guidePlaneSnap } from './interaction-guide.js';
import { applyStretch, localAxisVec } from './interaction-pointer.js';
export const S = {
  axisLock: 'dominant',
  drag: null,
  stretch: null,
  pencil: null,
  pencilPreview: null,
  pencilSolid: null,
  pencilMark: null,
  pencilMarkRing: null,
  pencilMarkCross: null,
  pencilHud: null,
  pencilHudMain: null,
  pencilHudHint: null,
  pencilMode: 'rect',
  pencilModeLoaded: false,
  pencilHudModes: null,
  pencilPolyLine: null,
  pencilPolyFill: null,
  pencilPolySolid: null,
  pencilPolyExtrudeMesh: null,
  pencilPolyExtrudeEdges: null,
  pencilTarget: 'new',
  pencilHudTargets: null,
  pencilHudTargetRow: null,
  pencilLenLabel: null,
  pencilNotice: null,
  pencilPlaneMode: 'auto',
  pencilPlaneModeLoaded: false,
  pencilHudPlanes: null,
  pencilGrid: null,
  pencilHoverHint: null,
  typedHint: null,
  gizmoHover: null,
  gizmoBubble: null,
  rotate: null,
  rotateHover: null,
  moveDrag: null,
  moveHover: null,
  measureMode: 'dist',
  measureHud: null,
  measureHudBtns: null,
  measureHudHint: null,
  anglePreviewAt: 0,
  snapGuide: null,
  snapGuideLabel: null,
  magnetGuideCtl: null,
  measure: null,
  measureVis: null,
  guideSession: null,
  guidePreview: null,
  guidePreviewLine: null,
  guidePreviewLeader: null,
  guidePreviewDot: null,
  guideHoverMark: null,
  guideHoverId: null,
  guideSelectedHudEl: null,
  guideSelectedHudMain: null,
  guideSelectedHudHint: null,
  guideHud: null,
  guideHudMain: null,
  guideHudHint: null,
  guideHudBtn: null,
  offsetSession: null,
  offsetPreview: null,
  offsetBaseLine: null,
  offsetNewLine: null,
  offsetHud: null,
  offsetHudMain: null,
  offsetHudHint: null,
  DBLCLICK_SELECT_DELAY_MS: 320,
  pendingClick: null,
  lastDeferredClick: null,
  measureLabelEl: null,
  measureStartVis: null,
  measureHover: null,
  SNAP_KIND_KEYS: { corner: 'snap.kind.corner', guide: 'snap.kind.guide', intersection: 'snap.kind.intersection', grid: 'snap.kind.grid', edge: 'snap.kind.edge', axis: 'snap.kind.axis', square: 'snap.kind.square' },
  SNAP_KIND_COLORS: { corner: 0x00e5ff, guide: 0x39c2ff, intersection: 0xff3df0, grid: 0x9fb3c8, edge: 0x7ee787, axis: 0xffd166, square: 0xffffff },
  SNAP_KIND_CSS: { corner: '#00e5ff', guide: '#39c2ff', intersection: '#ff3df0', grid: '#9fb3c8', edge: '#7ee787', axis: '#ffd166', square: '#ffffff' },
  GUIDE_HIT_TOL_PX: 7,
  CUT_ERR_KEYS: { outside: 'pencil.err.cutOutside', crossEdge: 'pencil.err.cutEdge', overlapCut: 'pencil.err.cutOverlap', face: 'pencil.err.cutFace', noPanel: 'pencil.err.cutNoPanel', notOnPanel: 'pencil.err.cutNotOnPanel', soft: 'pencil.err.cutSoft' },
  DRAG_SOLID_TYPES: ['panel', 'door', 'drawer', 'frame', 'model'],
  SNAP_SOLID_TYPES: ['panel', 'door', 'drawer', 'frame', 'model'],
  lineChain: null,
  pushPullState: null,
};
export const ctx = {};
export function isDblclickTarget(el) {
  if (!el) return false;
  if (el.liftPart) return true;
  if (el.type === 'appliance' && (el.appliance === 'roller' || el.appliance === 'blinds')) return true;
  return el.type === 'door' || el.type === 'drawer';
}

export function cancelPendingClick() { if (S.pendingClick) { clearTimeout(S.pendingClick.timer); S.pendingClick = null; } }

export function restoreSelection(prev) {
  if (!prev) return;
  store.setPickedGroup(!!prev.pickedGroup);
  store.setMultiSelect((prev.multiSelect || []).slice());
  setSelected(prev.selectedId || null);
  updateDimensions();
}


// Podpowiedź „wpisz wymiar” podczas rozciągania (type-to-set jak w SketchUpie).
export function showTypedHint(text) {
  if (typeof document === 'undefined') return;
  if (!S.typedHint) {
    S.typedHint = document.createElement('div');
    S.typedHint.style.cssText = 'position:fixed;left:50%;top:84px;transform:translateX(-50%);background:#1e1f24;border:2px solid #ffc107;color:#fff;padding:6px 14px;border-radius:8px;font:600 16px sans-serif;z-index:9999;pointer-events:none;display:none';
    document.body.appendChild(S.typedHint);
  }
  S.typedHint.textContent = text || '';
  S.typedHint.style.display = text ? 'block' : 'none';
}


// S340: dymek gizmo — żywy wymiar przy uchwycie („640 mm”), informacja o snapie i wpisywanym wymiarze.
export function ensureGizmoBubble() {
  if (typeof document === 'undefined' || !document.createElement) return null;
  if (S.gizmoBubble) return S.gizmoBubble;
  const d = document.createElement('div');
  d.id = 'gizmo-bubble';
  d.style.cssText = 'position:fixed;left:0;top:0;z-index:10000;pointer-events:none;display:none;background:#1e1f24;border:2px solid #ffc107;color:#fff;padding:6px 10px;border-radius:8px;font:600 14px/1.35 system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.35);white-space:nowrap';
  if (document.body && document.body.appendChild) document.body.appendChild(d);
  S.gizmoBubble = d;
  return d;
}

export function hideGizmoBubble() { if (S.gizmoBubble) S.gizmoBubble.style.display = 'none'; }

export function fmtGizmoMm(v) { return String(Math.round((Number(v) || 0) * 10) / 10); }

export function gizmoSizeLabel() {
  if (!S.stretch) return '';
  const axis = S.stretch.gizmoAxis;
  const field = S.stretch.gizmoField;
  const key = axis === 'x' ? 'p.width' : (axis === 'y' ? 'p.height' : (field === 'thickness' ? 'p.thickness' : 'p.depth'));
  return i18nText(key);
}

export function updateGizmoBubble() {
  if (!S.stretch || !S.stretch.gizmo) return;
  const el = store.getEl(S.stretch.elId);
  const b = ensureGizmoBubble();
  if (!el || !b) return;
  const size = el[S.stretch.gizmoField] != null ? el[S.stretch.gizmoField] : S.stretch.origSize;
  let html = '<b>' + fmtGizmoMm(size) + ' mm</b> <span style="opacity:.75;font-weight:500">' + store.escapeHtml(gizmoSizeLabel()) + '</span>';
  if (S.stretch.typed) {
    html += '<div style="font-weight:500;font-size:12px;color:#ffd166">' + store.escapeHtml(i18nText('gizmo.typedPrefix') + S.stretch.typed + i18nText('gizmo.typedHint')) + '</div>';
  } else if (S.stretch.snap) {
    html += '<div style="font-weight:500;font-size:12px;color:#7dd3fc">' + store.escapeHtml(i18nText('gizmo.snap') + ': ' + fmtGizmoMm(S.stretch.snap.value) + ' mm' + (S.stretch.snap.name ? ' · ' + S.stretch.snap.name : '')) + '</div>';
  } else {
    html += '<div style="font-weight:500;font-size:12px;opacity:.6">' + store.escapeHtml(i18nText('gizmo.hint')) + '</div>';
  }
  b.innerHTML = html;
  b.style.display = 'block';
  const vw = (typeof window !== 'undefined' && window.innerWidth) || 1280;
  const vh = (typeof window !== 'undefined' && window.innerHeight) || 720;
  const w = b.offsetWidth || 170, hh = b.offsetHeight || 46;
  const x = Math.min(Math.max(6, (S.stretch.lastClientX || 0) + 18), Math.max(6, vw - w - 6));
  const y = Math.min(Math.max(6, (S.stretch.lastClientY || 0) - hh - 12), Math.max(6, vh - hh - 6));
  b.style.left = Math.round(x) + 'px';
  b.style.top = Math.round(y) + 'px';
}


export function clearGizmoHover() {
  if (!S.gizmoHover) return;
  const o = S.gizmoHover;
  S.gizmoHover = null;
  if (o.material && o.material.color && o.userData.gizmoBaseColor != null) o.material.color.setHex(o.userData.gizmoBaseColor);
}

export function canvasCursorGrab(on) {
  const cv = store.$('canvas');
  if (!cv || !cv.style) return;
  if (on) cv.style.cursor = 'grab';
  else if (cv.style.cursor === 'grab') cv.style.cursor = '';
}

// Uchwyty gizmo mają pierwszeństwo przed klikaniem w płytę (raycast tylko po handleMeshes).
export function pickGizmoHandle(e) {
  if (isQuadView() || !handleMeshes.length) return null; // gizmo buduje updateHandles tylko w persp
  const wm = store.workMode;
  if (wm !== 'construction' && wm !== 'furniture') return null;
  const { cam } = quadView(e);
  setPointer(e);
  raycaster.setFromCamera(pointer, cam);
  const hits = raycaster.intersectObjects(handleMeshes, false);
  for (const h of hits) {
    const o = h.object;
    if (!o || !o.userData || !o.userData.gizmoHandle) continue;
    if (!isEffectivelyVisible(o)) continue;
    return o;
  }
  return null;
}

export function updateGizmoHover(e) {
  if (e.target !== store.$('canvas')) { clearGizmoHover(); canvasCursorGrab(false); return; }
  const mesh = pickGizmoHandle(e);
  const ok = mesh && mesh.userData.gizmoEl === store.selectedId ? mesh : null;
  if (S.gizmoHover && (!ok || S.gizmoHover.userData.gizmoAxis !== ok.userData.gizmoAxis || S.gizmoHover.userData.gizmoSign !== ok.userData.gizmoSign)) clearGizmoHover();
  if (ok) {
    if (ok.material && ok.material.color && ok.userData.gizmoBaseColor != null) ok.material.color.setHex(0xffd166);
    S.gizmoHover = ok;
    canvasCursorGrab(true);
  } else {
    canvasCursorGrab(false);
  }
}



// S450: gizmo PRZESUWANIA — podświetlenie strzałki osi pod kursorem (dotyk też: szerszy walec chwytu).
export function pickMoveHandle(e) {
  if (store.tool !== 'move' || isQuadView() || !handleMeshes.length) return null;
  const wm = store.workMode;
  if (wm !== 'construction' && wm !== 'furniture') return null;
  const { cam } = quadView(e);
  // S463: pick w pikselach — cel dotykowy min. 44 px (promien MOVE_TOUCH_PX) niezaleznie od zoomu i od dlugosci strzalki.
  const cv = store.$('canvas');
  const rect = (cv && typeof cv.getBoundingClientRect === 'function') ? cv.getBoundingClientRect() : null;
  if (cam && rect && rect.width > 0 && rect.height > 0 && e && e.clientX != null) {
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    const byAxis = {};
    handleMeshes.forEach((m) => {
      const u = m && m.userData;
      if (!u || !u.moveHandle || u.movePick || u.moveEl !== store.selectedId) return;
      if (!byAxis[u.moveAxis]) byAxis[u.moveAxis] = m;
    });
    let best = null, bestD = MOVE_TOUCH_PX + 0.001;
    Object.keys(byAxis).forEach((axis) => {
      const m = byAxis[axis], u = m.userData;
      const a3 = u.moveAnchor, d3 = u.moveDir;
      if (!a3 || !d3) return;
      const len = Number(u.moveLen) || MOVE_LEN;
      const a = projectMovePoint(a3, cam, rect);
      const b = projectMovePoint(new THREE.Vector3(a3.x, a3.y, a3.z).addScaledVector(d3, len), cam, rect);
      if (!a || !b) return;
      if (a.z > 1.5 && b.z > 1.5) return;
      const d = pointSegmentDistPx(px, py, a.x, a.y, b.x, b.y);
      if (d < bestD) { bestD = d; best = m; }
    });
    if (best) return best;
  }
  // fallback 3D: raycast po mesha (gdy brak projekcji/szerokosci canvasa)
  setPointer(e);
  raycaster.setFromCamera(pointer, cam);
  const hits = raycaster.intersectObjects(handleMeshes, false);
  for (const h of hits) {
    const o = h.object;
    if (!o || !o.userData || !o.userData.moveHandle || o.userData.moveEl !== store.selectedId) continue;
    if (!isEffectivelyVisible(o)) continue;
    return o;
  }
  return null;
}

export function clearMoveHover() {
  if (!S.moveHover) return;
  const m = S.moveHover;
  S.moveHover = null;
  if (m.material && m.material.color && m.baseColor != null) m.material.color.setHex(m.baseColor);
}

export function updateMoveHover(e) {
  if (e.target !== store.$('canvas')) {
    const had = !!S.moveHover;
    clearMoveHover();
    if (had && !S.gizmoHover) canvasCursorGrab(false);
    return;
  }
  // S463: uchwyty resize-gizmo (krawedzie/grubosc) maja priorytet nad strzalkami ruchu.
  if (S.gizmoHover) { clearMoveHover(); return; }
  const mesh = pickMoveHandle(e);
  const ok = mesh && mesh.userData.moveEl === store.selectedId ? mesh : null;
  if (S.moveHover && (!ok || S.moveHover.axis !== ok.userData.moveAxis)) {
    clearMoveHover();
    if (!ok && !S.gizmoHover) canvasCursorGrab(false);
  }
  if (ok) {
    if (!S.moveHover) {
      const mat = ok.userData.moveArrowMat || ok.material;
      if (mat && mat.color && ok.userData.moveBaseColor != null) {
        mat.color.setHex(MOVE_HOVER_COLOR);
        S.moveHover = { material: mat, axis: ok.userData.moveAxis, baseColor: ok.userData.moveBaseColor };
      }
    }
    canvasCursorGrab(true);
  }
}

// S356: narzędzie Obróć — pierścienie obrotu wokół X/Y/Z (podświetlenie, przeciąganie, wpisywanie kąta).
export function pickRotateHandle(e) {
  if (isQuadView() || !handleMeshes.length) return null; // pierścienie buduje updateHandles tylko w persp
  const { cam } = quadView(e);
  setPointer(e);
  raycaster.setFromCamera(pointer, cam);
  const hits = raycaster.intersectObjects(handleMeshes, false);
  for (const h of hits) {
    const o = h.object;
    if (!o || !o.userData || !o.userData.rotateHandle) continue;
    if (!isEffectivelyVisible(o)) continue;
    return o;
  }
  return null;
}

export function clearRotateHover() {
  if (!S.rotateHover) return;
  const o = S.rotateHover;
  S.rotateHover = null;
  if (o.material && o.material.color && o.userData.rotateBaseColor != null) o.material.color.setHex(o.userData.rotateBaseColor);
}

export function updateRotateHover(e) {
  if (e.target !== store.$('canvas')) { clearRotateHover(); canvasCursorGrab(false); return; }
  const mesh = pickRotateHandle(e);
  const ok = mesh && mesh.userData.rotateEl === store.selectedId ? mesh : null;
  if (S.rotateHover && (!ok || S.rotateHover.userData.rotateAxis !== ok.userData.rotateAxis)) clearRotateHover();
  if (ok) {
    if (ok.material && ok.material.color && ok.userData.rotateBaseColor != null) ok.material.color.setHex(ROTATE_HOVER_COLOR);
    S.rotateHover = ok;
    canvasCursorGrab(true);
  } else {
    canvasCursorGrab(false);
  }
}

export function updateRotateBubble() {
  if (!S.rotate) return;
  const b = ensureGizmoBubble();
  if (!b) return;
  const axisName = String(S.rotate.axis || '').toUpperCase();
  let html = '<b>' + formatRotateDeg(S.rotate.angleDeg) + '</b> <span style="opacity:.75;font-weight:500">' + store.escapeHtml(i18nText('rotate.axis') + ' ' + axisName) + '</span>';
  if (S.rotate.typed) {
    html += '<div style="font-weight:500;font-size:12px;color:#ffd166">' + store.escapeHtml(i18nText('rotate.typedPrefix') + S.rotate.typed + i18nText('rotate.typedHint')) + '</div>';
  } else {
    html += '<div style="font-weight:500;font-size:12px;opacity:.65">' + store.escapeHtml(i18nText('rotate.hint')) + '</div>';
  }
  b.innerHTML = html;
  b.style.display = 'block';
  const vw = (typeof window !== 'undefined' && window.innerWidth) || 1280;
  const vh = (typeof window !== 'undefined' && window.innerHeight) || 720;
  const w = b.offsetWidth || 170, hh = b.offsetHeight || 46;
  const x = Math.min(Math.max(6, (S.rotate.lastClientX || 0) + 18), Math.max(6, vw - w - 6));
  const y = Math.min(Math.max(6, (S.rotate.lastClientY || 0) - hh - 12), Math.max(6, vh - hh - 6));
  b.style.left = Math.round(x) + 'px';
  b.style.top = Math.round(y) + 'px';
}

export function applyRotateAngle() {
  if (!S.rotate) return;
  const rad = S.rotate.angleDeg * Math.PI / 180;
  if (S.rotate.members.length === 1) {
    applyElementRotation(S.rotate.members[0], S.rotate.axis, rad, S.rotate.origs[S.rotate.members[0].id]);
  } else {
    applyGroupRotation(S.rotate.members, S.rotate.axis, rad, S.rotate.origs, S.rotate.center);
  }
  S.rotate.members.forEach((m) => { const g = elementGroups.get(m.id); if (g) positionElementGroup(m, g); });
  if (markShadowsDirty) markShadowsDirty();
  updateDimensions();
}

export function startRotateDrag(e, mesh, cam) {
  const el = store.getEl(store.selectedId);
  const info = rotateTargetInfo(el, store.state.elements, store.pickedGroup, { scope: store.selectionScope, groups: store.state.groups });
  if (!info) return null;
  const axis = mesh.userData.rotateAxis;
  if (!isRotateAxis(axis)) return null;
  const center = info.center;
  setPointer(e);
  raycaster.setFromCamera(pointer, cam);
  const hit = rayHitOnAxisPlane(raycaster.ray, center, axis);
  if (!hit) return null;
  const startVec = hit.clone().sub(center);
  if (startVec.lengthSq() < 1e-6) return null;
  const origs = {};
  info.members.forEach((m) => { origs[m.id] = { x: m.transform.x || 0, y: m.transform.y || 0, z: m.transform.z || 0, rx: m.transform.rx || 0, ry: m.transform.ry || 0, rz: m.transform.rz || 0 }; });
  clearRotateHover();
  pauseOrbit();
  S.rotate = {
    axis, center, startVec, cam, members: info.members, origs,
    elId: store.selectedId,
    lastClientX: e.clientX, lastClientY: e.clientY,
    rawDeg: 0, angleDeg: 0, moved: false, pushed: false, typed: '', typedApplied: false
  };
  const cv = store.$('canvas');
  if (cv && cv.style) cv.style.cursor = 'grabbing';
  updateRotateBubble();
  return S.rotate;
}

export function handleRotateMove(e) {
  S.rotate.lastClientX = e.clientX; S.rotate.lastClientY = e.clientY;
  if (S.rotate.typedApplied) return;
  setPointer(e);
  raycaster.setFromCamera(pointer, S.rotate.cam);
  const hit = rayHitOnAxisPlane(raycaster.ray, S.rotate.center, S.rotate.axis);
  if (!hit) return;
  const cur = hit.clone().sub(S.rotate.center);
  if (cur.lengthSq() < 1e-6) return;
  const rawDeg = signedAngleAroundAxis(S.rotate.startVec, cur, S.rotate.axis) * 180 / Math.PI;
  S.rotate.rawDeg = rawDeg;
  const deg = quantizeRotateDeg(rawDeg, { shiftKey: e.shiftKey, altKey: e.altKey });
  if (!S.rotate.moved && deg === 0 && Math.abs(rawDeg) < 2) return;
  if (deg === 0 && !S.rotate.pushed) { S.rotate.angleDeg = 0; updateRotateBubble(); return; }
  if (!S.rotate.pushed) { store.pushUndo(i18nText('rotate.undo')); S.rotate.pushed = true; }
  S.rotate.moved = true;
  S.rotate.angleDeg = deg;
  applyRotateAngle();
  updateRotateBubble();
}

export function applyTypedRotate(v) {
  if (!S.rotate || v == null || !Number.isFinite(Number(v))) return;
  if (!S.rotate.pushed) { store.pushUndo(i18nText('rotate.undo')); S.rotate.pushed = true; }
  S.rotate.typedApplied = true;
  S.rotate.moved = true;
  S.rotate.angleDeg = Number(v);
  applyRotateAngle();
  if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
}

export function cancelRotateDrag() {
  if (!S.rotate) return;
  const r = S.rotate;
  r.members.forEach((m) => {
    const o = r.origs[m.id];
    if (o && m.transform) {
      m.transform.x = o.x; m.transform.y = o.y; m.transform.z = o.z;
      m.transform.rx = o.rx; m.transform.ry = o.ry; m.transform.rz = o.rz;
    }
    const g = elementGroups.get(m.id);
    if (g) positionElementGroup(m, g);
  });
  if (r.pushed) store.cancelLastUndo();
  S.rotate = null;
  hideGizmoBubble();
  const cv = store.$('canvas');
  if (cv && cv.style && cv.style.cursor === 'grabbing') cv.style.cursor = '';
  buildScene();
  applyHighlight();
  if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  resumeOrbit();
  updateDimensions();
}


export function startGizmoStretch(e, mesh) {
  const el = store.getEl(mesh.userData.gizmoEl);
  if (!el || mesh.userData.gizmoEl !== store.selectedId) return null;
  const axis = mesh.userData.gizmoAxis;
  const sign = mesh.userData.gizmoSign >= 0 ? 1 : -1;
  const q = mesh.userData.gizmoQuat || quatForEl(el);
  const dims = gizmoDims(el);
  const lc = { x: 0, y: 0, z: 0 };
  lc[axis] = sign * (dims[axis] / 2);
  clearGizmoHover();
  pauseOrbit();
  S.stretch = {
    elId: el.id, q, localCorner: lc, faceAxis: axis, lastAxis: axis, gizmo: true,
    gizmoAxis: axis, gizmoSign: sign, gizmoField: gizmoField(el, axis),
    axisWorld: (mesh.userData.gizmoDir || localAxisVec(axis, q)).clone().normalize(),
    origSize: dims[axis],
    origX: el.transform.x, origY: el.transform.y, origZ: el.transform.z,
    origDims: { width: el.width, height: el.height, thickness: el.thickness, depth: el.depth },
    startX: 0, startZ: 0, startScreenY: e.clientY,
    startClientX: e.clientX, startClientY: e.clientY, lastClientX: e.clientX, lastClientY: e.clientY,
    moved: false, pushed: false, typed: '', snap: null
  };
  const cv = store.$('canvas');
  if (cv && cv.style) cv.style.cursor = 'grabbing';
  updateGizmoBubble();
  return S.stretch;
}


export function applyTypedStretch(v) {
  if (!S.stretch) return;
  const axis = S.stretch.lastAxis || S.stretch.faceAxis || 'x';
  const lc = S.stretch.localCorner;
  const sign = axis === 'x' ? lc.x : (axis === 'y' ? lc.y : lc.z);
  const origSize = Math.abs(2 * sign);
  if (!(v >= 1) || origSize < 0.01) return;
  if (!S.stretch.pushed) { store.pushUndo(S.stretch.gizmo ? i18nText('gizmo.undo') : 'Rozciągnięcie'); S.stretch.pushed = true; }
  const delta = (sign >= 0 ? 1 : -1) * (v - origSize);
  applyStretch(axis, delta);
  S.stretch.moved = true;
  S.stretch.currentSize = v;
  S.stretch.snap = null; // S350: wpisany wymiar kasuje nieaktualny snap (dymek nie pokazuje starego „przyciągnięto”)
  S.stretch.typedApplied = true;
  updateDimensions();
  store.hooks.refreshProps();
}


// Esc w trakcie rozciągania: przywróć pierwotne wymiary/pozycję i zdejmij migawkę undo (jeśli już była).
export function cancelStretchDrag() {
  if (!S.stretch) return;
  const s = S.stretch;
  const el = store.getEl(s.elId);
  if (el && s.origDims) {
    if (s.origDims.width != null) el.width = s.origDims.width;
    if (s.origDims.height != null) el.height = s.origDims.height;
    if (s.origDims.thickness != null) el.thickness = s.origDims.thickness;
    if (s.origDims.depth != null) el.depth = s.origDims.depth;
    el.transform.x = s.origX; el.transform.y = s.origY; el.transform.z = s.origZ;
  }
  if (s.pushed) store.cancelLastUndo();
  S.stretch = null;
  showTypedHint('');
  hideGizmoBubble();
  const cv = store.$('canvas');
  if (cv && cv.style && cv.style.cursor === 'grabbing') cv.style.cursor = '';
  if (el) {
    buildScene();
    applyHighlight();
    updateHandles();
    if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  }
  resumeOrbit();
  updateDimensions();
}



// S450: przeciąganie strzałki przesuwania — ruch TYLKO po jej osi, snap do siatki, undo po zakończeniu.
// S699: tekst HUD type-to-set przesunięcia — „O ile po X: 250 mm → Enter ustawia (Esc anuluje)”.
export function moveTypedText(axis, typed) {
  return i18nText('move.typedLabel').replace('{axis}', String(axis || 'x').toUpperCase()) + String(typed || '') + i18nText('move.typedSuffix');
}

export function updateMoveBubble() {
  if (!S.moveDrag) return;
  const b = ensureGizmoBubble();
  if (!b) return;
  const md = S.moveDrag;
  const val = Math.round((md.delta || 0) * 10) / 10;
  b.innerHTML = '<b>' + String(md.axis || '').toUpperCase() + ': ' + (val > 0 ? '+' : '') + val + ' mm</b>' + (md.typed ? '<div style="font-weight:500;font-size:12px;color:#ffd166">' + store.escapeHtml(moveTypedText(md.axis, md.typed)) + '</div>' : ''); // S699: HUD wpisywania
  b.style.display = 'block';
  const vw = (typeof window !== 'undefined' && window.innerWidth) || 1280;
  const vh = (typeof window !== 'undefined' && window.innerHeight) || 720;
  const w = b.offsetWidth || 120, hh = b.offsetHeight || 34;
  const x = Math.min(Math.max(6, (md.lastClientX || 0) + 18), Math.max(6, vw - w - 6));
  const y = Math.min(Math.max(6, (md.lastClientY || 0) - hh - 12), Math.max(6, vh - hh - 6));
  b.style.left = Math.round(x) + 'px';
  b.style.top = Math.round(y) + 'px';
}

export function startMoveDrag(e, mesh, cam) {
  if (store.tool !== 'move') return null;
  const el = store.getEl(store.selectedId);
  if (!el || !mesh || mesh.userData.moveEl !== store.selectedId) return null;
  const axis = mesh.userData.moveAxis;
  const axisWorld = moveAxisVec(axis);
  if (!axisWorld) return null;
  const info = moveTargetInfo(el, store.state.elements, store.pickedGroup, { multiSelect: store.multiSelect, scope: store.selectionScope, groups: store.state.groups, boxOf: (id) => elementWorldBox(id) });
  if (!info) return null;
  clearMoveHover();
  pauseOrbit();
  const members = info.members.map((m) => ({ id: m.id, origX: m.transform.x || 0, origY: m.transform.y || 0, origZ: m.transform.z || 0 }));
  S.moveDrag = {
    axis, axisWorld, elId: store.selectedId, members, anchor: info.anchor.clone(), group: info.group, cam,
    startClientX: e.clientX, startClientY: e.clientY, lastClientX: e.clientX, lastClientY: e.clientY,
    moved: false, pushed: false, delta: 0, rawDelta: 0, typed: '', typedApplied: false // S699: type-to-set
  };
  const cv = store.$('canvas');
  if (cv && cv.style) cv.style.cursor = 'grabbing';
  updateMoveBubble();
  return S.moveDrag;
}

export function handleMoveDrag(e) {
  const md = S.moveDrag;
  if (!md) return;
  if (md.typedApplied || md.typed) return; // S699/S714: wpisywanie/podgląd na żywo — mysz go nie nadpisuje
  md.lastClientX = e.clientX; md.lastClientY = e.clientY;
  const screenDist = Math.hypot(e.clientX - md.startClientX, e.clientY - md.startClientY);
  if (!md.moved && screenDist < 4) return;
  if (!md.pushed) { store.pushUndo('Przesunięcie'); md.pushed = true; }
  md.moved = true;
  const rect = store.$('canvas').getBoundingClientRect();
  const wpp = worldPerPixel(md.cam, md.anchor);
  const rawDelta = moveDeltaAlongAxis({ cam: md.cam, rect, anchor: md.anchor, axisWorld: md.axisWorld, startX: md.startClientX, startY: md.startClientY, x: e.clientX, y: e.clientY, wpp });
  const first = md.members[0] || { origX: 0, origY: 0, origZ: 0 };
  const origVal = md.axis === 'x' ? first.origX : (md.axis === 'y' ? first.origY : first.origZ);
  const res = resolveMoveAxisDelta({ rawDelta, orig: origVal, gridSize: store.gridSize });
  md.rawDelta = rawDelta;
  md.delta = res.delta;
  updateSnapIndicator(Number(store.gridSize) > 0 ? 'grid' : '', 'grid'); // S472: move-gizmo — snap do siatki w HUD
  const off = moveOffsetForAxis(md.axis, res.delta);
  md.members.forEach((m) => {
    const mem = store.getEl(m.id);
    if (!mem || !mem.transform) return;
    mem.transform.x = store.round(m.origX + off.x, 1);
    mem.transform.y = store.round(m.origY + off.y, 1);
    mem.transform.z = store.round(m.origZ + off.z, 1);
    const g = elementGroups.get(m.id);
    if (g) positionElementGroup(mem, g);
  });
  showDragArrow(md.anchor, { x: md.anchor.x + off.x, y: md.anchor.y + off.y, z: md.anchor.z + off.z });
  updateDimensions();
  if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  updateMoveBubble();
}

export function finishMoveDrag() {
  const md = S.moveDrag;
  if (!md) return false;
  S.moveDrag = null;
  try { hideDragArrow(); } catch (e) {} // S714: headless/testy
  hideGizmoBubble();
  try { hideSnapIndicator(); } catch (e) {} // S472
  clearMoveHover();
  const cv = store.$('canvas');
  if (cv && cv.style && cv.style.cursor === 'grabbing') cv.style.cursor = '';
  return !!md.moved;
}

// Esc/pointercancel w trakcie przeciągania strzałki: przywróć pozycje i zdejmij migawkę undo.
export function cancelMoveDrag() {
  const md = S.moveDrag;
  if (!md) return false;
  S.moveDrag = null;
  md.members.forEach((m) => {
    const mem = store.getEl(m.id);
    if (!mem || !mem.transform) return;
    mem.transform.x = m.origX; mem.transform.y = m.origY; mem.transform.z = m.origZ;
    const g = elementGroups.get(m.id);
    if (g) positionElementGroup(mem, g);
  });
  if (md.pushed) store.cancelLastUndo();
  try { hideDragArrow(); } catch (e) {} // S714: headless/testy
  hideGizmoBubble();
  try { hideSnapIndicator(); } catch (e) {} // S472
  clearMoveHover();
  const cv = store.$('canvas');
  if (cv && cv.style && cv.style.cursor === 'grabbing') cv.style.cursor = '';
  try { buildScene(); applyHighlight(); updateDimensions(); updateHandles(); } catch (e) {} // S714: headless/testy
  if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  resumeOrbit();
  return true;
}

// S714: podgląd na żywo podczas wpisywania dystansu (strzałki gizmo) — element przesuwa się od razu o bieżącą wartość (bez undo/pushed).
export function previewTypedMoveDrag(value) {
  const md = S.moveDrag;
  if (!md || !Array.isArray(md.members) || !md.members.length) return false;
  const num = Number(value);
  const delta = Number.isFinite(num) ? Math.round(Math.max(-MOVE_TYPED_MAX, Math.min(MOVE_TYPED_MAX, num)) * 10) / 10 : 0;
  md.delta = delta;
  const off = moveOffsetForAxis(md.axis, delta);
  md.members.forEach((m) => {
    const el = store.getEl(m.id);
    if (!el || !el.transform) return;
    el.transform.x = store.round((Number(m.origX) || 0) + off.x, 1);
    el.transform.y = store.round((Number(m.origY) || 0) + off.y, 1);
    el.transform.z = store.round((Number(m.origZ) || 0) + off.z, 1);
    const g = elementGroups.get(m.id);
    if (g) positionElementGroup(el, g);
  });
  try { showDragArrow(md.anchor, { x: md.anchor.x + off.x, y: md.anchor.y + off.y, z: md.anchor.z + off.z }); } catch (e) {}
  updateDimensions();
  if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  updateMoveBubble();
  return true;
}

// S699/S714: zatwierdzenie wpisanego dystansu (Enter) — undo tylko raz, ze stanu sprzed przeciągania (nie z podglądu).
export function applyTypedMoveDrag(value) {
  const md = S.moveDrag;
  if (!md || !Array.isArray(md.members) || !md.members.length) return false;
  const num = Number(value);
  if (!Number.isFinite(num)) return false;
  const delta = Math.round(Math.max(-MOVE_TYPED_MAX, Math.min(MOVE_TYPED_MAX, num)) * 10) / 10;
  if (!md.pushed) {
    // S714: przy podglądzie na żywo element jest już przesunięty — undo musi objąć pozycję wyjściową (orig).
    md.members.forEach((m) => { const el = store.getEl(m.id); if (el && el.transform) { el.transform.x = Number(m.origX) || 0; el.transform.y = Number(m.origY) || 0; el.transform.z = Number(m.origZ) || 0; } });
    store.pushUndo('Przesunięcie'); md.pushed = true;
  }
  md.moved = true; md.typedApplied = true; md.delta = delta;
  const off = moveOffsetForAxis(md.axis, delta);
  md.members.forEach((m) => {
    const el = store.getEl(m.id);
    if (!el || !el.transform) return;
    el.transform.x = store.round((Number(m.origX) || 0) + off.x, 1);
    el.transform.y = store.round((Number(m.origY) || 0) + off.y, 1);
    el.transform.z = store.round((Number(m.origZ) || 0) + off.z, 1);
    const g = elementGroups.get(m.id);
    if (g) positionElementGroup(el, g);
  });
  try { showDragArrow(md.anchor, { x: md.anchor.x + off.x, y: md.anchor.y + off.y, z: md.anchor.z + off.z }); } catch (e) {} // S699: bezpieczne w headless/testach
  updateDimensions();
  if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  updateMoveBubble();
  return true;
}

// S581: liczbowe przesuniecie zaznaczenia wzdluz osi strzalki (tap w strzalke: num-sheet na telefonie / pole na desktopie).
// md = migawka S.moveDrag (members z origX/Y/Z, axis) — ten sam efekt co przeciagniecie strzalki: undo + przebudowa sceny.
export function applyMoveDistance(md, deltaRaw) {
  const m0 = md || S.moveDrag;
  if (!m0 || !Array.isArray(m0.members) || !m0.members.length) return false;
  const raw = Number(deltaRaw);
  if (!Number.isFinite(raw) || Math.abs(raw) < 0.05) return false;
  const delta = Math.round(raw * 10) / 10;
  const off = moveOffsetForAxis(m0.axis, delta);
  const targets = [];
  m0.members.forEach((m) => { const el = store.getEl(m.id); if (el && el.transform) targets.push({ m, el }); });
  if (!targets.length) return false;
  store.pushUndo('Przesunięcie');
  targets.forEach(({ m, el }) => {
    el.transform.x = store.round((Number(m.origX) || 0) + off.x, 1);
    el.transform.y = store.round((Number(m.origY) || 0) + off.y, 1);
    el.transform.z = store.round((Number(m.origZ) || 0) + off.z, 1);
    const g = elementGroups.get(m.id);
    if (g) positionElementGroup(el, g);
  });
  try { buildScene(); } catch (e) {}
  try { applyHighlight(); } catch (e) {}
  try { updateDimensions(); } catch (e) {}
  try { updateHandles(); } catch (e) {}
  if (store.hooks && typeof store.hooks.refreshProps === 'function') { try { store.hooks.refreshProps(); } catch (e) {} }
  return true;
}

export function setAxisLock(mode) { S.axisLock = mode || ''; }


export function pauseOrbit() { if (controls) controls.enabled = false; }

export function resumeOrbit() { if (controls) controls.enabled = true; }


export function selectScope(targetId) {
  const target = store.getEl(targetId);
  if (!target) return false;
  const isConn = target.type === 'confirmat' || target.type === 'eccentric' || target.type === 'through';
  if (isConn) return false;
  if (!target.groupId) return false;
  const groups = store.state.groups || [];
  const cur = store.getEl(store.selectedId);
  const rid = kitchenRunIdOf(target, groups);
  if (rid) { if (cur && kitchenRunIdOf(cur, groups) === rid && store.selectionScope === 'element') return false; return true; }
  if (cur && cur.groupId === target.groupId) return store.selectionScope !== 'element';
  return true;
}


export function dragMembers(targetId) {
  const el = store.getEl(targetId);
  if (!el) return [];
  const isConn = el.type === 'confirmat' || el.type === 'eccentric' || el.type === 'through';
  if (isConn || !el.groupId) return [el];
  const elements = store.state.elements || [], groups = store.state.groups || [];
  const cur = store.getEl(store.selectedId);
  const rid = kitchenRunIdOf(el, groups);
  let scope = 'group';
  if (rid) scope = (cur && kitchenRunIdOf(cur, groups) === rid) ? store.selectionScope : 'kitchen';
  else if (cur && cur.groupId === el.groupId) scope = (store.selectionScope === 'element') ? 'element' : 'group';
  return membersForScope(el, elements, groups, scope);
}


// Zwraca { cam, view } dla kwadrantu pod kursorem (widok 2×2) lub aktywnej kamery (pojedynczy widok).
export function quadView(e) {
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
export function dragPlane(view, el) {
  if (view === 'front') return { normal: new THREE.Vector3(0, 0, 1), offset: -(el.transform.z || 0), axes: ['x', 'y'] };
  if (view === 'left') return { normal: new THREE.Vector3(1, 0, 0), offset: -(el.transform.x || 0), axes: ['z', 'y'] };
  return { normal: new THREE.Vector3(0, 1, 0), offset: -(el.transform.y || 0), axes: ['x', 'z'] };
}


export function setPointer(e) {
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


// S252: Raycaster (three r160) sprawdza tylko warstwy, nie `visible` — a izolacja (np. AR)
// ukrywa CALY elementGroup (rodzica meshy). Sprawdzamy widocznosc cala sciezke rodzicow.
export function isEffectivelyVisible(o) {
  for (let p = o; p; p = p.parent) if (p.visible === false) return false;
  return true;
}


export function layerHidden(el) {
  const lid = store.layerOfElement(el);
  const lcfg = store.layers && store.layers[lid];
  return !!(lcfg && (lcfg.visible === false || lcfg.selectable === false));
}


// S252: pierwsze trafienie, ktore faktycznie mozna wybrac — pomija obiekty ukryte
// (takze przez ukrytego rodzica, np. izolacja AR) oraz warstwy wylaczone/nieklikalne.
// `blocked` = promien trafil w mebel ukryty przez izolacje (widoczny wg warstwy, ale z ukrytym
// rodzicem) — taki klik nie moze zmienic zaznaczenia (inaczej odznaczylby aktywny mebel).
export function resolvePickHits(hits) {
  let blocked = false;
  for (const hit of hits || []) {
    const o = hit && hit.object;
    if (!o) continue;
    const el = store.getEl(o.userData.elId);
    if (!isEffectivelyVisible(o)) {
      if (el && !layerHidden(el)) blocked = true;
      continue;
    }
    if (o.userData.isGround) return { hit: null, blocked: false };
    if (!el) continue;
    if (layerHidden(el)) continue;
    return { hit, blocked: false };
  }
  return { hit: null, blocked };
}


export function pickHitFromList(hits) {
  return resolvePickHits(hits).hit;
}


export function pickHitAt(clientX, clientY, cam, rect) {
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, cam);
  const hits = raycaster.intersectObjects(raycasterMeshes, false);
  return pickHitFromList(hits);
}


export function isTouchPick(e) {
  if (e && (e.pointerType === 'touch' || e.pointerType === 'pen')) return true;
  if (e && e.pointerType === 'mouse') return false;
  try {
    return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  } catch (err) {
    return false;
  }
}


export function elementScreenInfo(elId, cam, rect) {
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
export function pickTouch(e, cam, rect) {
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


export function pickWithMeta(e) {
  const { cam } = quadView(e);
  if (isQuadView() || !isTouchPick(e)) {
    setPointer(e);
    raycaster.setFromCamera(pointer, cam);
    const hits = raycaster.intersectObjects(raycasterMeshes, false);
    const res = resolvePickHits(hits);
    if (!res.hit) return { hit: null, blocked: res.blocked };
    const o = res.hit.object;
    return { hit: { elId: o.userData.elId, point: res.hit.point, normal: res.hit.face ? res.hit.face.normal.clone().transformDirection(o.matrixWorld) : null, seg: (o.userData.blatSeg != null ? o.userData.blatSeg : null) }, blocked: false };
  }
  const t = pickTouch(e, cam, store.$('canvas').getBoundingClientRect());
  if (t) return { hit: t, blocked: false };
  setPointer(e);
  raycaster.setFromCamera(pointer, cam);
  const res = resolvePickHits(raycaster.intersectObjects(raycasterMeshes, false));
  return { hit: null, blocked: res.blocked };
}


export function pick(e) {
  return pickWithMeta(e).hit;
}


export function pickConnection(e) {
  const { cam } = quadView(e);
  setPointer(e);
  raycaster.setFromCamera(pointer, cam);
  const hits = raycaster.intersectObjects(connectionMeshes, false);
  for (const hit of hits) {
    const o = hit.object;
    if (!isEffectivelyVisible(o)) continue;
    return { elId: o.userData.elId, point: hit.point };
  }
  return null;
}


export function pickHandle(e) {
  const { cam } = quadView(e);
  setPointer(e);
  raycaster.setFromCamera(pointer, cam);
  const hits = raycaster.intersectObjects(handleMeshes, false);
  const h = hits.find((x) => isEffectivelyVisible(x.object));
  return h ? h.object : null;
}


// --- Ołówek (jak w SketchUpie): rysowanie prostokąta na powierzchni → nowa płyta ---
export function planeBasisFor(n) {
  const ref = Math.abs(n.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(ref, n).normalize();
  const v = new THREE.Vector3().crossVectors(n, u).normalize();
  return { u, v };
}


export function worldPerPixel(cam, worldPoint) {
  const h = Math.max(1, store.$('canvas').clientHeight);
  if (cam.isPerspectiveCamera) return (2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.distanceTo(worldPoint)) / h;
  return ((cam.top - cam.bottom) / cam.zoom) / h;
}


// Punkty wnioskowania (inference): narożniki i środki krawędzi wszystkich płyt.
export function collectSnapPoints() {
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
  if (store.showGuides !== false) {
    guideIntersections(guidesOf(store.state)).forEach((p) => pts.push(new THREE.Vector3(p.x, p.y, p.z))); // S352: przeciecia prowadnic
  }
  return pts;
}


export function snapOnPlane(point, plane, cands, maxDist) {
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


// --- S352: Prowadnica (linia pomocnicza w stylu SketchUp) ---
export function toPlainV(v) { return { x: v.x, y: v.y, z: v.z }; }

export function fromPlainV(p) { return new THREE.Vector3(p.x, p.y, p.z); }


// S472: wskaznik aktywnego snapu w HUD (jeden dla wszystkich narzedzi i przeciagan).
let snapIndicatorEl = null, snapIndicatorState = '';
const SNAP_INDICATOR_KEYS = { resize: 'snap.type.resize', guide: 'snap.type.guide', line: 'snap.type.line', magnet: 'snap.type.magnet', grid: 'snap.type.grid' };
const SNAP_INDICATOR_ALIASES = { handle: 'resize', gizmo: 'resize', guideix: 'guide', intersection: 'guide', room: 'magnet', wall: 'magnet', face: 'magnet', align: 'magnet', contact: 'magnet', end: 'line', mid: 'line', on: 'line', node: 'line', corner: 'line', edge: 'line', point: 'line', siatka: 'grid' };
export function snapIndicatorLabel(type) { const key = SNAP_INDICATOR_KEYS[type]; return key ? i18nText(key) : ''; }
export function updateSnapIndicator(type, kind) {
  if (typeof document === 'undefined' || !document.createElement) return;
  const raw = String(type == null ? '' : type).toLowerCase();
  const t = SNAP_INDICATOR_KEYS[raw] ? raw : (SNAP_INDICATOR_ALIASES[raw] || '');
  const state = t ? (t + '|' + (kind || '')) : '';
  if (state === snapIndicatorState) return;
  if (!snapIndicatorEl) {
    snapIndicatorEl = document.createElement('div');
    snapIndicatorEl.id = 'snap-indicator';
    snapIndicatorEl.style.cssText = 'position:fixed;left:50%;bottom:150px;transform:translateX(-50%);background:#10233a;border:2px solid #39c2ff;color:#eaf7ff;padding:5px 12px;border-radius:8px;font:700 13px system-ui,sans-serif;z-index:9998;pointer-events:none;display:none;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.35)';
    if (document.body && document.body.appendChild) document.body.appendChild(snapIndicatorEl);
  }
  snapIndicatorState = state;
  if (!t) { snapIndicatorEl.style.display = 'none'; return; }
  snapIndicatorEl.textContent = i18nText('snap.active') + ': ' + snapIndicatorLabel(t);
  snapIndicatorEl.style.display = 'block';
}
export function hideSnapIndicator() { updateSnapIndicator(''); }
function getSnapIndicator() { return snapIndicatorState; }

// S472: wybor snapu z zabezpieczeniem dla eval-testow (gdy resolveSnap nie jest wstrzykniety — bierz najblizszy).
function resolveSnapSafe(list, opts) {
  if (typeof resolveSnap === 'function') return resolveSnap(list, opts);
  const tol = opts && Number.isFinite(Number(opts.tolPx)) ? Number(opts.tolPx) : 24;
  let best = null;
  (list || []).forEach((c) => { if (!c || !(c.pxDist <= tol + 1e-9)) return; if (!best || c.pxDist < best.pxDist) best = c; });
  return best ? Object.assign({}, best, { snapped: true }) : null;
}

// S472: wspolny wybor snapu na płaszczyźnie rysowania — prowadnica (guide) > linia/narożnik (line), jeden score px.
export function resolvePlaneSnap(raw, plane, normal, cands, maxDist) {
  const std = snapOnPlane(raw, plane, cands, maxDist);
  const gs = guidePlaneSnap(raw, plane, normal, maxDist);
  const pxPerMm = maxDist > 0 ? (maxDist / 12) : 1; // maxDist = wpp * 12 px w wywolaniach
  const list = [];
  if (gs && gs.point) {
    const gp = fromPlainV(gs.point);
    const mm = gp.distanceTo(raw);
    list.push({ type: 'guide', kind: gs.kind === 'intersection' ? 'intersection' : 'guide', point: gp, mmDist: mm, pxDist: pxPerMm > 0 ? mm / pxPerMm : mm });
  }
  if (std) {
    const mm = std.distanceTo(raw);
    list.push({ type: 'line', kind: 'corner', point: std, mmDist: mm, pxDist: pxPerMm > 0 ? mm / pxPerMm : mm });
  }
  const best = resolveSnapSafe(list, { tolPx: 12 });
  if (best) {
    updateSnapIndicator(best.type, best.kind);
    return { point: best.point.clone(), kind: best.kind, snapped: true, type: best.type };
  }
  updateSnapIndicator('');
  return { point: raw.clone(), kind: null, snapped: false, type: null };
}
export const DBLCLICK_SELECT_DELAY_MS = S.DBLCLICK_SELECT_DELAY_MS; // zgodnosc API
