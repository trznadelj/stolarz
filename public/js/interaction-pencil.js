// S440: wyciete z public/js/interaction.js — modul pencil (bez zmian logiki; wspolny stan w S).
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
import { collectSnapPoints, fromPlainV, hideSnapIndicator, isEffectivelyVisible, pauseOrbit, quadView, resolvePlaneSnap, resumeOrbit, setPointer, toPlainV, updateSnapIndicator, worldPerPixel } from './interaction-core.js';
import { bindNumSheetFields } from './num-sheet.js'; // S577: W×H i grubość w HUD — na telefonie bottom-sheet (S473)

// S362: marker snapu w kolorze i kształcie zależnym od rodzaju (obwódka = prowadnica, krzyżyk = przecięcie).
export function updatePencilSnapMarker(at, cam, normal, kind) {
  if (!S.pencilMark) return;
  const k = kind || 'corner';
  const r = worldPerPixel(cam, at) * 6;
  const pos = at.clone().addScaledVector(normal, 1.2);
  const col = S.SNAP_KIND_COLORS[k] || S.SNAP_KIND_COLORS.corner;
  S.pencilMark.position.copy(pos);
  S.pencilMark.scale.setScalar(r);
  if (S.pencilMark.material && S.pencilMark.material.color) S.pencilMark.material.color.setHex(col);
  S.pencilMark.visible = true;
  const camQ = (cam && cam.quaternion) ? cam.quaternion : null;
  if (S.pencilMarkRing) {
    S.pencilMarkRing.position.copy(pos);
    S.pencilMarkRing.scale.setScalar(r);
    if (camQ) S.pencilMarkRing.quaternion.copy(camQ);
    if (S.pencilMarkRing.material && S.pencilMarkRing.material.color) S.pencilMarkRing.material.color.setHex(col);
    S.pencilMarkRing.visible = k === 'guide' || k === 'intersection';
  }
  if (S.pencilMarkCross) {
    S.pencilMarkCross.position.copy(pos);
    S.pencilMarkCross.scale.setScalar(r);
    if (camQ) S.pencilMarkCross.quaternion.copy(camQ);
    S.pencilMarkCross.children.forEach((m) => { if (m.material && m.material.color) m.material.color.setHex(0xff3df0); });
    S.pencilMarkCross.visible = k === 'intersection';
  }
}


export function hidePencilSnapMarker() {
  if (S.pencilMark) S.pencilMark.visible = false;
  if (S.pencilMarkRing) S.pencilMarkRing.visible = false;
  if (S.pencilMarkCross) S.pencilMarkCross.visible = false;
}


export function ensurePencilPreview() {
  if (!S.pencilPreview) {
    S.pencilPreview = new THREE.Group();
    const pg = new THREE.PlaneGeometry(1, 1);
    const fill = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(pg), new THREE.LineBasicMaterial({ color: 0xffc107 }));
    S.pencilPreview.add(fill, edges);
    threeScene.add(S.pencilPreview);
  }
  if (!S.pencilSolid) {
    // S341: podgląd bryły (extrude) nowej płyty - jednostkowy box skalujemy do W×H×grubość.
    S.pencilSolid = new THREE.Group();
    const bg = new THREE.BoxGeometry(1, 1, 1);
    const sfill = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.32, depthWrite: false }));
    const sedges = new THREE.LineSegments(new THREE.EdgesGeometry(bg), new THREE.LineBasicMaterial({ color: 0xffc107 }));
    S.pencilSolid.add(sfill, sedges);
    threeScene.add(S.pencilSolid);
  }
  if (!S.pencilMark) {
    S.pencilMark = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: 0x00e5ff, depthTest: false }));
    S.pencilMark.renderOrder = 10;
    threeScene.add(S.pencilMark);
    // S362: obwodka (prowadnica) i krzyżyk (przecięcie prowadnic) - orientowane do kamery.
    S.pencilMarkRing = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.18, 8, 28), new THREE.MeshBasicMaterial({ color: 0x39c2ff, depthTest: false, transparent: true, opacity: 0.95 }));
    S.pencilMarkRing.renderOrder = 11;
    S.pencilMarkRing.visible = false;
    threeScene.add(S.pencilMarkRing);
    S.pencilMarkCross = new THREE.Group();
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xff3df0, depthTest: false });
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.22), crossMat);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 0.22), crossMat);
    crossH.renderOrder = 12; crossV.renderOrder = 12;
    S.pencilMarkCross.add(crossH, crossV);
    S.pencilMarkCross.visible = false;
    threeScene.add(S.pencilMarkCross);
  }
  if (!S.pencilPolySolid) {
    // S357: podgląd bryły płyty o wielokątnym obrysie (ExtrudeGeometry z el.poly, skalowana w Z do grubości).
    S.pencilPolySolid = new THREE.Group();
    S.pencilPolyExtrudeMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
    S.pencilPolyExtrudeEdges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffc107 }));
    S.pencilPolySolid.add(S.pencilPolyExtrudeMesh, S.pencilPolyExtrudeEdges);
    threeScene.add(S.pencilPolySolid);
  }
  if (!S.pencilPolyLine) {
    // S357: podgląd obrysu rysowanego wielokąta (linia: punkty + kursor + domknięcie do pierwszego punktu).
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((MAX_POLY_POINTS + 4) * 3), 3));
    S.pencilPolyLine = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xffc107, depthTest: false }));
    S.pencilPolyLine.renderOrder = 9;
    S.pencilPolyLine.frustumCulled = false;
    threeScene.add(S.pencilPolyLine);
  }
  if (!S.pencilPolyFill) {
    // S357: podgląd wypełnienia wielokąta (ShapeGeometry w układzie płaszczyzny rysowania).
    S.pencilPolyFill = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
    threeScene.add(S.pencilPolyFill);
  }
  S.pencilPreview.visible = true;
  S.pencilSolid.visible = false;
  S.pencilMark.visible = false;
  if (S.pencilMarkRing) S.pencilMarkRing.visible = false;
  if (S.pencilMarkCross) S.pencilMarkCross.visible = false;
  S.pencilPolySolid.visible = false;
  S.pencilPolyLine.visible = false;
  S.pencilPolyFill.visible = false;
}


export function fillTpl(key, vars) {
  let s = i18nText(key);
  if (vars) Object.keys(vars).forEach((k) => { s = s.split('{' + k + '}').join(String(vars[k])); });
  return s;
}


// S341: panel HUD Ołówka (wymiary W×H na żywo / grubość płyty po puszczeniu prostokąta).
// S357: w HUD jest też przełącznik trybu Prostokąt / Wielokąt (jak Odległość/Kąt w Metrze).
export function ensurePencilHud() {
  if (S.pencilHud) return S.pencilHud;
  S.pencilHud = document.createElement('div');
  S.pencilHud.id = 'pencil-hud';
  S.pencilHud.style.cssText = 'position:fixed;left:50%;top:84px;transform:translateX(-50%);background:#1e1f24;border:2px solid #ffc107;color:#fff;padding:6px 14px;border-radius:8px;font:600 16px sans-serif;z-index:9999;pointer-events:none;display:none;text-align:center;white-space:nowrap';
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:6px;justify-content:center;margin-bottom:4px;pointer-events:auto';
  const mk = (mode) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (b.dataset) b.dataset.pencilMode = mode;
    b.style.cssText = 'border:1px solid #525869;background:#2a2c34;color:#e5e7eb;border-radius:7px;padding:2px 10px;font:600 12px system-ui,sans-serif;cursor:pointer';
    b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); setPencilMode(mode); };
    row.appendChild(b);
    return b;
  };
  S.pencilHudModes = { rect: mk('rect'), poly: mk('poly') };
  S.pencilHud.appendChild(row);
  // S360: grupa docelowa w trybie Wielokąt — „Nowa płyta" | „Wytnij" (domyślnie Nowa płyta).
  const rowT = document.createElement('div');
  rowT.style.cssText = 'display:none;gap:6px;justify-content:center;margin-bottom:4px;pointer-events:auto';
  const mkT = (target) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (b.dataset) b.dataset.pencilTarget = target;
    b.style.cssText = 'border:1px solid #525869;background:#2a2c34;color:#e5e7eb;border-radius:7px;padding:2px 10px;font:600 12px system-ui,sans-serif;cursor:pointer';
    b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); setPencilTarget(target); };
    rowT.appendChild(b);
    return b;
  };
  S.pencilHudTargets = { new: mkT('new'), cut: mkT('cut') };
  S.pencilHudTargetRow = rowT;
  S.pencilHud.appendChild(rowT);
  // S376: płaszczyzna rysowania w pustce — Auto | Podłoga (XZ) | Ściana (XY) | Bok (YZ).
  const rowP = document.createElement('div');
  rowP.style.cssText = 'display:flex;gap:6px;justify-content:center;margin-bottom:4px;pointer-events:auto';
  const mkP = (mode) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (b.dataset) b.dataset.pencilPlane = mode;
    b.style.cssText = 'border:1px solid #525869;background:#2a2c34;color:#e5e7eb;border-radius:7px;padding:2px 10px;font:600 12px system-ui,sans-serif;cursor:pointer';
    b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); setPencilPlaneMode(mode); };
    rowP.appendChild(b);
    return b;
  };
  S.pencilHudPlanes = { auto: mkP('auto'), xz: mkP('xz'), xy: mkP('xy'), yz: mkP('yz') };
  S.pencilHud.appendChild(rowP);
  S.pencilHudMain = document.createElement('div');
  S.pencilHudHint = document.createElement('div');
  S.pencilHudHint.style.cssText = 'font:400 12px sans-serif;opacity:.85;margin-top:2px;white-space:normal;max-width:560px';
  // S577: pola W×H (faza dopasowania) i grubości (faza bryły) + duże przyciski — telefon: dotknięcie pola otwiera num-sheet (S473)
  const fields = document.createElement('div');
  fields.id = 'pencil-fields';
  fields.style.cssText = 'display:none;gap:6px;justify-content:center;align-items:center;margin:4px 0;pointer-events:auto;flex-wrap:wrap';
  const mkField = (id, key, min, max, step) => {
    const wrap = document.createElement('label'); wrap.className = 'pencil-field';
    wrap.style.cssText = 'display:inline-flex;align-items:center;gap:4px;font:600 12px system-ui,sans-serif;color:#e5e7eb';
    const cap = document.createElement('span'); cap.textContent = i18nText(key); cap.className = 'pencil-field-cap';
    const inp = document.createElement('input'); inp.id = id; inp.type = 'number'; inp.inputMode = 'decimal'; inp.min = String(min); inp.max = String(max); inp.step = String(step);
    inp.setAttribute('aria-label', i18nText(key)); inp.className = 'pencil-field-input';
    inp.style.cssText = 'width:76px;height:38px;font:700 16px system-ui,sans-serif;text-align:center;border-radius:8px;border:1px solid #525869;background:#14161c;color:#fff';
    wrap.appendChild(cap); wrap.appendChild(inp); fields.appendChild(wrap);
    return { wrap, inp };
  };
  const fw = mkField('pencil-w', 'pencil.field.w', 10, 6000, 10);
  const fh = mkField('pencil-h', 'pencil.field.h', 10, 6000, 10);
  const ft = mkField('pencil-th', 'pencil.field.t', 1, 100, 1);
  S.pencilFieldW = fw.inp; S.pencilFieldH = fh.inp; S.pencilFieldT = ft.inp;
  S.pencilWrapW = fw.wrap; S.pencilWrapH = fh.wrap; S.pencilWrapT = ft.wrap;
  S.pencilFields = fields;
  S.pencilHud.appendChild(fields);
  const actions = document.createElement('div');
  actions.id = 'pencil-actions';
  actions.style.cssText = 'display:flex;gap:6px;justify-content:center;margin-top:4px;pointer-events:auto;flex-wrap:wrap';
  const mkAct = (id, key, handler) => {
    const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = i18nText(key);
    b.style.cssText = 'border:1px solid #525869;background:#2a2c34;color:#e5e7eb;border-radius:8px;padding:6px 12px;font:700 13px system-ui,sans-serif;cursor:pointer;min-height:38px;display:none';
    b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); handler(); };
    actions.appendChild(b); return b;
  };
  S.pencilBtnNext = mkAct('pencil-next', 'pencil.btn.next', () => { if (S.pencil && S.pencil.phase === 'adjust') { S.pencil.adjust = false; startExtrudePhase(); } });
  S.pencilBtnOk = mkAct('pencil-ok', 'pencil.btn.ok', () => { if (S.pencil && S.pencil.phase === 'extrude') applyPencilEnter(); });
  S.pencilBtnCancel = mkAct('pencil-cancel', 'pencil.btn.cancel', () => { cancelPencil(); });
  S.pencilHud.appendChild(actions);
  const onSizeChange = () => { if (S.pencil && S.pencil.phase === 'adjust') applyPencilSizeFields(); };
  fw.inp.onchange = onSizeChange; fh.inp.onchange = onSizeChange;
  ft.inp.onchange = () => { if (S.pencil && S.pencil.phase === 'extrude') applyPencilThicknessField(); };
  const onFieldKey = (ev, fn) => {
    if (!ev) return;
    if (ev.key === 'Enter') { ev.preventDefault(); if (ev.stopPropagation) ev.stopPropagation(); fn(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); if (ev.stopPropagation) ev.stopPropagation(); cancelPencil(); }
  };
  const nextFromField = () => { if (applyPencilSizeFields() && S.pencil) { S.pencil.adjust = false; startExtrudePhase(); } };
  fw.inp.onkeydown = (ev) => onFieldKey(ev, nextFromField);
  fh.inp.onkeydown = (ev) => onFieldKey(ev, nextFromField);
  ft.inp.onkeydown = (ev) => onFieldKey(ev, () => { if (applyPencilThicknessField()) applyPencilEnter(); });
  try { bindNumSheetFields(fields); } catch (e) {} // S577: telefon 390 px — dotknięcie W/H/T otwiera arkusz num-sheet
  S.pencilHud.appendChild(S.pencilHudMain);
  S.pencilHud.appendChild(S.pencilHudHint);
  document.body.appendChild(S.pencilHud);
  return S.pencilHud;
}


export function syncPencilModeHud() {
  if (!S.pencilHudModes) return;
  ['rect', 'poly'].forEach((m) => {
    const b = S.pencilHudModes[m];
    if (!b) return;
    b.textContent = i18nText(m === 'poly' ? 'pencil.mode.poly' : 'pencil.mode.rect');
    const on = S.pencilMode === m;
    b.style.background = on ? '#ffc107' : '#2a2c34';
    b.style.color = on ? '#1e1f24' : '#e5e7eb';
    b.style.borderColor = on ? '#ffc107' : '#525869';
  });
  if (S.pencilHudTargetRow) S.pencilHudTargetRow.style.display = S.pencilMode === 'poly' ? 'flex' : 'none';
  if (S.pencilHudTargets) ['new', 'cut'].forEach((t) => {
    const b = S.pencilHudTargets[t];
    if (!b) return;
    b.textContent = i18nText(t === 'cut' ? 'pencil.target.cut' : 'pencil.target.new');
    const on = S.pencilTarget === t;
    b.style.background = on ? '#ffc107' : '#2a2c34';
    b.style.color = on ? '#1e1f24' : '#e5e7eb';
    b.style.borderColor = on ? '#ffc107' : '#525869';
  });
  // S376: aktywne przyciski płaszczyzny (Auto / Podłoga XZ / Ściana XY / Bok YZ).
  if (S.pencilHudPlanes) ensurePencilPlaneModeLoaded();
  if (S.pencilHudPlanes) ['auto', 'xz', 'xy', 'yz'].forEach((m) => {
    const b = S.pencilHudPlanes[m];
    if (!b) return;
    b.textContent = i18nText(m === 'auto' ? 'pencil.plane.auto' : ('pencil.plane.' + m));
    const on = S.pencilPlaneMode === m;
    b.style.background = on ? '#ffc107' : '#2a2c34';
    b.style.color = on ? '#1e1f24' : '#e5e7eb';
    b.style.borderColor = on ? '#ffc107' : '#525869';
  });
}


// S363: schowaj HUD Ołówka (przy przełączeniu na inne narzędzie).
export function hidePencilHud() {
  hidePencilSnapMarker();
  hidePencilIdleHover();
  if (!S.pencilHud) return false;
  S.pencilHud.style.display = 'none';
  return true;
}


export function showPencilHud(main, hint) {
  if (typeof document === 'undefined') return;
  if (!main && !hint && store.tool !== 'pencil') { if (S.pencilHud) S.pencilHud.style.display = 'none'; return; }
  ensurePencilHud();
  syncPencilModeHud();
  S.pencilHudMain.textContent = main || '';
  S.pencilHudHint.textContent = hint || '';
  // S362: ramka HUD w kolorze rodzaju snapu (prowadnica / przecięcie prowadnic / narożnik).
  const snapCss = (S.pencil && !S.pencil.typed && S.SNAP_KIND_CSS[S.pencil.snapKind]) || null;
  S.pencilHud.style.borderColor = snapCss || '#ffc107';
  S.pencilHud.style.display = 'block';
  syncPencilFields();
}

// S577: pokazywanie/ukrywanie pol i przyciskow HUD zaleznie od fazy (rect/poly = nic, adjust = W×H, extrude = grubosc).
export function syncPencilFields() {
  if (!S.pencilFields) return false;
  const p = S.pencil;
  const phase = p ? p.phase : null;
  const isAdjust = phase === 'adjust', isExtrude = phase === 'extrude';
  S.pencilFields.style.display = (isAdjust || isExtrude) ? 'flex' : 'none';
  if (S.pencilWrapW) S.pencilWrapW.style.display = isAdjust ? 'inline-flex' : 'none';
  if (S.pencilWrapH) S.pencilWrapH.style.display = isAdjust ? 'inline-flex' : 'none';
  if (S.pencilWrapT) S.pencilWrapT.style.display = isExtrude ? 'inline-flex' : 'none';
  if (S.pencilBtnNext) S.pencilBtnNext.style.display = isAdjust ? 'inline-flex' : 'none';
  if (S.pencilBtnOk) S.pencilBtnOk.style.display = isExtrude ? 'inline-flex' : 'none';
  if (S.pencilBtnCancel) S.pencilBtnCancel.style.display = (isAdjust || isExtrude) ? 'inline-flex' : 'none';
  if (typeof document !== 'undefined' && p) {
    const ae = document.activeElement;
    if (isAdjust) {
      const d = p.end.clone().sub(p.start);
      if (S.pencilFieldW && ae !== S.pencilFieldW) S.pencilFieldW.value = String(Math.round(Math.abs(d.dot(p.u))));
      if (S.pencilFieldH && ae !== S.pencilFieldH) S.pencilFieldH.value = String(Math.round(Math.abs(d.dot(p.v))));
    } else if (isExtrude && S.pencilFieldT && ae !== S.pencilFieldT) {
      S.pencilFieldT.value = String(Math.round(Number(p.thickness) || 0));
    }
  }
  return true;
}

// S577: wpisane/zmienione W/H w fazie dopasowania -> nowy prostokat (zachowuje kierunek du/dv).
export function applyPencilSizeFields() {
  const p = S.pencil;
  if (!p || p.phase !== 'adjust') return false;
  const w = parseFloat(S.pencilFieldW ? S.pencilFieldW.value : '');
  const h = parseFloat(S.pencilFieldH ? S.pencilFieldH.value : '');
  if (!Number.isFinite(w) || !Number.isFinite(h) || !validRect(w, h)) { syncPencilFields(); return false; }
  const d = p.end.clone().sub(p.start);
  const signed = applyTypedDims(d.dot(p.u), d.dot(p.v), { w, h });
  p.end.copy(p.start).addScaledVector(p.u, signed.du).addScaledVector(p.v, signed.dv);
  p.snapped = false; p.snapKind = null;
  updatePencilPreview();
  return true;
}

// S577: grubosc z pola HUD (faza bryly).
export function applyPencilThicknessField() {
  const p = S.pencil;
  if (!p || p.phase !== 'extrude' || !S.pencilFieldT) return false;
  const th = parseThickness(S.pencilFieldT.value);
  if (th == null) { syncPencilFields(); return false; }
  p.thickness = clampThickness(th);
  p.typed = '';
  updatePencilPreview();
  return true;
}

// S577: 4 duze uchwyty rogow (DOM). Na telefonie 44 px, na desktopie 26 px (CSS S577).
export function ensurePencilHandles() {
  if (S.pencilHandles) return S.pencilHandles;
  if (typeof document === 'undefined' || !document.body) return [];
  const wrap = document.createElement('div');
  wrap.id = 'pencil-handles';
  wrap.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:10001;pointer-events:none';
  const arr = [];
  for (let i = 0; i < 4; i++) {
    const d = document.createElement('div');
    d.className = 'pencil-handle' + (i === 3 ? ' pencil-handle-end' : '');
    d.style.display = 'none';
    wrap.appendChild(d); arr.push(d);
  }
  document.body.appendChild(wrap);
  S.pencilHandlesWrap = wrap; S.pencilHandles = arr;
  return arr;
}

export function hidePencilHandles() {
  if (S.pencilHandles) S.pencilHandles.forEach((d) => { if (d) d.style.display = 'none'; });
  if (S.pencil) S.pencil.handleScreen = [];
}

export function updatePencilHandles() {
  const p = S.pencil;
  if (!p || (p.phase !== 'rect' && p.phase !== 'adjust')) { hidePencilHandles(); return; }
  const hs = ensurePencilHandles();
  if (!hs || !hs.length) return;
  const d = p.end.clone().sub(p.start);
  const du = d.dot(p.u), dv = d.dot(p.v);
  const pts = [p.start.clone(), p.start.clone().addScaledVector(p.u, du), p.start.clone().addScaledVector(p.v, dv), p.start.clone().addScaledVector(p.u, du).addScaledVector(p.v, dv)];
  p.handleScreen = [];
  pts.forEach((w, i) => {
    const sc = projectToScreen(p.cam, w);
    p.handleScreen.push(sc);
    const el = hs[i];
    if (!el) return;
    el.style.left = Math.round(sc.x) + 'px';
    el.style.top = Math.round(sc.y) + 'px';
    el.style.display = 'block';
  });
}

// S577: faza dopasowania po puszczeniu palca/myszy — rogi do poprawienia, pola W×H, zoom/pan wlaczony.
export function enterAdjustPhase() {
  const p = S.pencil;
  if (!p || p.phase !== 'rect') return false;
  const d = p.end.clone().sub(p.start);
  const w = Math.abs(d.dot(p.u)), h = Math.abs(d.dot(p.v));
  if (!validRect(w, h)) { cancelPencil(); return false; }
  p.phase = 'adjust';
  p.adjust = true;
  p.rectOrigin = p.start.clone();
  p.cornerDrag = null;
  p.handleScreen = [];
  resumeOrbit(); // S577: w fazie dopasowania gesty przesuwania/zoomu dzialaja (palec na uchwycie wylacza orbite na czas przeciagania)
  updatePencilPreview();
  return true;
}



// S357: zapamiętany tryb Ołówka wczytujemy dopiero przy pierwszym użyciu (moduł bywa ewaluowany w testach bez storage).
export function ensurePencilModeLoaded() {
  if (S.pencilModeLoaded) return;
  S.pencilModeLoaded = true;
  S.pencilMode = loadLastMode();
}

// S357: tryb Ołówka (Prostokąt / Wielokąt) — zmiana z HUD; trwająca sesja jest anulowana.
export function setPencilMode(mode) {
  ensurePencilModeLoaded();
  const m = normalizePencilMode(mode);
  if (m === S.pencilMode) return;
  S.pencilMode = m;
  saveLastMode(m);
  if (S.pencil) cancelPencil();
  if (m !== 'poly') S.pencilTarget = 'new';
  S.pencilNotice = null;
  updatePencilHud(0, 0);
}

export function getPencilMode() { return S.pencilMode; }

// S360: tryb docelowy Wielokąta (Nowa płyta / Wytnij z płyty) — zmiana z HUD; trwająca sesja jest anulowana.
export function setPencilTarget(target) {
  ensurePencilModeLoaded();
  const t = normalizePencilTarget(target);
  if (t === S.pencilTarget) return;
  S.pencilTarget = t;
  S.pencilNotice = null;
  if (S.pencil) cancelPencil();
  updatePencilHud(0, 0);
}

export function getPencilTarget() { return S.pencilTarget; }


// S376: tryb płaszczyzny w pustce ('auto'|'xz'|'xy'|'yz') — wczytany leniwie z localStorage; zmiana anuluje sesję.
export function ensurePencilPlaneModeLoaded() {
  if (S.pencilPlaneModeLoaded) return;
  S.pencilPlaneModeLoaded = true;
  S.pencilPlaneMode = loadLastPlaneMode();
}

export function setPencilPlaneMode(mode) {
  ensurePencilPlaneModeLoaded();
  const m = normalizePencilPlaneMode(mode);
  if (m === S.pencilPlaneMode) return;
  S.pencilPlaneMode = m;
  saveLastPlaneMode(m);
  if (S.pencil) cancelPencil();
  S.pencilNotice = null;
  hidePencilIdleHover();
  updatePencilHud(0, 0);
}

export function getPencilPlaneMode() { ensurePencilPlaneModeLoaded(); return S.pencilPlaneMode; }


// S376: etykieta płaszczyzny rysowania w HUD („Płaszczyzna: Podłoga (XZ)” itd.).
export function pencilPlaneBadge(p) {
  if (!p || !p.planeLabelKey) return '';
  return fillTpl('pencil.plane.label', { p: i18nText(p.planeLabelKey) });
}

// S357: HUD Ołówka bez trwającej sesji (przyciski trybu + podpowiedź) — wołane przy wyborze narzędzia.
export function showPencilHudIdle() { ensurePencilModeLoaded(); S.pencilNotice = null; if (store.tool === 'pencil' && !S.pencil) updatePencilHud(0, 0); }


// S362: etykieta rodzaju snapu w HUD ("narożnik" / "prowadnica" / "przecięcie prowadnic").
export function snapKindSuffix(kind, typed) {
  return (!typed && kind && S.SNAP_KIND_KEYS[kind]) ? ' • ' + i18nText(S.SNAP_KIND_KEYS[kind]) : '';
}

export function updatePencilHud(w, h) {
  if (!S.pencil) {
    ensurePencilModeLoaded();
    if (store.tool === 'pencil') {
      ensurePencilPlaneModeLoaded();
      const idleHint = S.pencilNotice ? i18nText(S.pencilNotice) : (S.pencilHoverHint || (S.pencilMode === 'poly' && S.pencilTarget === 'cut' ? i18nText('pencil.hint.idleCut') : i18nText(S.pencilMode === 'poly' ? 'pencil.hint.idlePoly' : 'pencil.hint.idleRect')));
      showPencilHud(i18nText('pencil.hud.idle'), idleHint);
    }
    else showPencilHud('', '');
    return;
  }
  const typed = S.pencil.typed || '';
  if (S.pencil.phase === 'poly') {
    const n = S.pencil.points.length;
    const area = n >= 3 ? Math.abs(polygonArea(S.pencil.points)) : 0;
    const baseMain = S.pencil.cut ? fillTpl('pencil.hud.cut', { n, a: store.round(area, 0) }) : fillTpl('pencil.hud.poly', { n, a: store.round(area, 0) });
    const main = (typed ? fillTpl('pencil.hud.polyTyped', { v: typed }) : baseMain) + snapKindSuffix(S.pencil.snapKind, typed);
    const errKey = S.CUT_ERR_KEYS[S.pencil.error] || (S.pencil.error === 'tooSmall' ? 'pencil.err.small' : (S.pencil.error === 'tooMany' ? 'pencil.err.many' : (S.pencil.error ? 'pencil.err.self' : null)));
    const polyHint = i18nText(n >= 3 ? 'pencil.hint.polyClose' : 'pencil.hint.poly');
    const hint0 = errKey ? i18nText(errKey) : typed ? i18nText('pencil.hint.polyTyped') : (S.pencil.cut ? i18nText('pencil.hint.cut') : polyHint);
    const planeBadge = S.pencil.empty ? pencilPlaneBadge(S.pencil) : '';
    const hint = planeBadge ? planeBadge + ' • ' + hint0 : hint0;
    showPencilHud(main, hint);
    return;
  }
  if (S.pencil.phase === 'adjust') {
    // S577: faza dopasowania — rogi + pola W×H (num-sheet na telefonie), potem grubość
    const dAdj = S.pencil.end.clone().sub(S.pencil.start);
    const wAdj = Math.abs(dAdj.dot(S.pencil.u)), hAdj = Math.abs(dAdj.dot(S.pencil.v));
    const mainAdj = typed ? fillTpl('pencil.hud.sizeTyped', { v: typed }) : fillTpl('pencil.hud.adjust', { w: store.round(wAdj, 1), h: store.round(hAdj, 1) });
    showPencilHud(mainAdj, i18nText('pencil.hint.adjust'));
    return;
  }
  if (S.pencil.phase === 'extrude') {
    const main = typed
      ? fillTpl('pencil.hud.thickTyped', { v: typed })
      : fillTpl('pencil.hud.thick', { t: store.round(S.pencil.thickness, 1) });
    showPencilHud(main, i18nText('pencil.hint.extrude'));
    return;
  }
  const main = (typed
    ? fillTpl('pencil.hud.sizeTyped', { v: typed })
    : fillTpl('pencil.hud.size', { w: store.round(w, 1), h: store.round(h, 1) })) + snapKindSuffix(S.pencil.snapKind, typed);
  const planeBadge = S.pencil.empty ? pencilPlaneBadge(S.pencil) : '';
  const rectHint = S.pencil.touch ? i18nText('pencil.hint.rectTouch') : i18nText('pencil.hint.rect');
  showPencilHud(main, planeBadge ? planeBadge + ' • ' + rectHint : rectHint);
}


export function polyUvToWorld(p, uv) {
  return p.origin.clone().addScaledVector(p.u, uv[0]).addScaledVector(p.v, uv[1]);
}


export function shapeFromPolyLocal(local) {
  const shape = new THREE.Shape();
  (local || []).forEach((pt, i) => { if (i === 0) shape.moveTo(pt[0], pt[1]); else shape.lineTo(pt[0], pt[1]); });
  shape.closePath();
  return shape;
}


// S357: geometria podglądu bryły wielokąta (ExtrudeGeometry z el.poly, depth 1, wyśrodkowana w Z).
export function buildPolyExtrudePreview(pl) {
  const geo = new THREE.ExtrudeGeometry(shapeFromPolyLocal(pl.local), { depth: 1, bevelEnabled: false });
  geo.translate(0, 0, -0.5);
  if (S.pencilPolyExtrudeMesh) {
    if (S.pencilPolyExtrudeMesh.geometry) S.pencilPolyExtrudeMesh.geometry.dispose();
    S.pencilPolyExtrudeMesh.geometry = geo;
  }
  if (S.pencilPolyExtrudeEdges) {
    if (S.pencilPolyExtrudeEdges.geometry) S.pencilPolyExtrudeEdges.geometry.dispose();
    S.pencilPolyExtrudeEdges.geometry = new THREE.EdgesGeometry(geo);
  }
}


// S357: podgląd rysowanego wielokąta - linia (punkty + kursor + domknięcie) i wypełnienie.
export function updatePolyDrawPreview() {
  const p = S.pencil;
  if (!p) return;
  syncPencilGrid();
  const ptsUv = p.points.slice();
  let hover = p.hoverUv || null;
  if (p.closeReady) hover = [0, 0];
  // S360: wpisana długość/kąt — podglądany odcinek kończy się dokładnie wg wpisu (kierunek z kursora).
  p.typedPlaced = null;
  if (p.typed && !p.closeReady) {
    const lastPt = p.points[p.points.length - 1];
    const placed = lastPt ? placeNextPoint(lastPt, p.cursorUv || hover || [lastPt[0] + 1, lastPt[1]], p.typed) : null;
    if (placed) { hover = roundPoint([placed.x, placed.y]); p.typedPlaced = hover; }
  }
  const last = ptsUv[ptsUv.length - 1];
  if (hover && !(last && Math.abs(last[0] - hover[0]) < 0.05 && Math.abs(last[1] - hover[1]) < 0.05)) ptsUv.push(hover);
  // S360: żywy wymiar podglądanego odcinka („300 mm") + kolor wycięcia (czerwony) w trybie Wytnij.
  updatePencilLenLabel(p, p.points[p.points.length - 1], p.closeReady ? null : hover);
  if (S.pencilPolyLine && S.pencilPolyLine.material) S.pencilPolyLine.material.color.setHex(p.cut ? 0xff5252 : 0xffc107);
  if (S.pencilPolyFill && S.pencilPolyFill.material) S.pencilPolyFill.material.color.setHex(p.cut ? 0xff8a80 : 0xffd54a);
  if (S.pencilPreview) S.pencilPreview.visible = false;
  if (S.pencilSolid) S.pencilSolid.visible = false;
  if (S.pencilPolySolid) S.pencilPolySolid.visible = false;
  if (S.pencilPolyLine) {
    const arr = S.pencilPolyLine.geometry.attributes.position.array;
    const total = ptsUv.length + (ptsUv.length >= 2 ? 1 : 0);
    const n = Math.min(total, MAX_POLY_POINTS + 2);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const wp = polyUvToWorld(p, i < ptsUv.length ? ptsUv[i] : p.points[0]);
      arr[k++] = wp.x; arr[k++] = wp.y; arr[k++] = wp.z;
    }
    S.pencilPolyLine.geometry.attributes.position.needsUpdate = true;
    S.pencilPolyLine.geometry.setDrawRange(0, n);
    S.pencilPolyLine.visible = n >= 2;
  }
  if (S.pencilPolyFill) {
    if (S.pencilPolyFill.geometry) S.pencilPolyFill.geometry.dispose();
    if (ptsUv.length >= 3) {
      const sh = new THREE.Shape();
      ptsUv.forEach((uv, i) => { if (i === 0) sh.moveTo(uv[0], uv[1]); else sh.lineTo(uv[0], uv[1]); });
      sh.closePath();
      S.pencilPolyFill.geometry = new THREE.ShapeGeometry(sh);
      S.pencilPolyFill.position.copy(p.origin).addScaledVector(p.normal, 0.6);
      S.pencilPolyFill.quaternion.copy(p.q);
      S.pencilPolyFill.visible = true;
    } else {
      S.pencilPolyFill.geometry = new THREE.BufferGeometry();
      S.pencilPolyFill.visible = false;
    }
  }
  if (S.pencilMark) {
    // S362: rodzaj snapu (narożnik / prowadnica / przecięcie prowadnic) = kształt i kolor markera + HUD.
    const kind = p.closeReady ? 'corner' : (p.snapKind || ((p.pointSnapped || p.snapped) ? 'corner' : null));
    if (kind) updatePencilSnapMarker(p.closeReady ? p.origin : p.end, p.cam, p.normal, kind);
    else hidePencilSnapMarker();
  }
  updatePencilHud(0, 0);
}


export function updatePencilPreview() {
  if (!S.pencil) return;
  if (S.pencil.phase === 'poly') { hidePencilHandles(); updatePolyDrawPreview(); return; }
  syncPencilGrid();
  const d = S.pencil.end.clone().sub(S.pencil.start);
  const du = d.dot(S.pencil.u), dv = d.dot(S.pencil.v);
  const w = Math.abs(du), h = Math.abs(dv);
  const center = S.pencil.start.clone().addScaledVector(S.pencil.u, du / 2).addScaledVector(S.pencil.v, dv / 2);
  if (S.pencil.phase === 'extrude') {
    // S341: po narysowaniu prostokąta - podgląd bryły (extrude) z grubością wzdłuż normalnej.
    hidePencilHandles();
    if (S.pencilPreview) S.pencilPreview.visible = false;
    hidePencilSnapMarker();
    if (S.pencilPolyLine) S.pencilPolyLine.visible = false;
    if (S.pencilPolyFill) S.pencilPolyFill.visible = false;
    if (S.pencil.poly && S.pencil.polyData) {
      // S357: wielokąt - bryła z ExtrudeGeometry, skalowana w Z do grubości i przesuwana wzdłuż normalnej.
      if (S.pencilSolid) S.pencilSolid.visible = false;
      if (S.pencilPolySolid) {
        const c = S.pencil.polyData.center, n = S.pencil.normal, th = S.pencil.thickness;
        S.pencilPolySolid.position.set(c.x + n.x * th / 2, c.y + n.y * th / 2, c.z + n.z * th / 2);
        S.pencilPolySolid.quaternion.copy(S.pencil.q);
        S.pencilPolySolid.scale.set(1, 1, th);
        S.pencilPolySolid.visible = true;
      }
      updatePencilHud(w, h);
      return;
    }
    if (S.pencilPolySolid) S.pencilPolySolid.visible = false;
    if (S.pencilSolid) {
      const pl = extrudePlacement({ start: S.pencil.start, u: S.pencil.u, v: S.pencil.v, normal: S.pencil.normal, du, dv, thickness: S.pencil.thickness });
      S.pencilSolid.position.set(pl.position.x, pl.position.y, pl.position.z);
      S.pencilSolid.quaternion.copy(S.pencil.q);
      S.pencilSolid.scale.set(Math.max(pl.width, 1), Math.max(pl.height, 1), pl.thickness);
      S.pencilSolid.visible = true;
    }
    updatePencilHud(w, h);
    return;
  }
  if (S.pencilSolid) S.pencilSolid.visible = false;
  if (S.pencilPolySolid) S.pencilPolySolid.visible = false;
  if (S.pencilPolyLine) S.pencilPolyLine.visible = false;
  if (S.pencilPolyFill) S.pencilPolyFill.visible = false;
  if (S.pencilPreview) {
    S.pencilPreview.position.copy(center).addScaledVector(S.pencil.normal, 0.6);
    S.pencilPreview.quaternion.copy(S.pencil.q);
    S.pencilPreview.scale.set(Math.max(w, 1), Math.max(h, 1), 1);
    S.pencilPreview.visible = true;
  }
  if (S.pencilMark) {
    if (S.pencil.snapped) updatePencilSnapMarker(S.pencil.end, S.pencil.cam, S.pencil.normal, S.pencil.snapKind || 'corner');
    else hidePencilSnapMarker();
  }
  updatePencilHud(w, h);
  updatePencilHandles(); // S577: duze uchwyty rogow (44 px na telefonie)
}


export function projectToScreen(cam, v) {
  const c = store.$('canvas');
  const r = c && c.getBoundingClientRect ? c.getBoundingClientRect() : { left: 0, top: 0, width: 1, height: 1 };
  const p = v.clone().project(cam);
  return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height };
}


// S360: etykieta długości podglądanego odcinka wielokąta (np. „300 mm" albo „300 mm • ∠ 30°").
export function ensurePencilLenLabel() {
  if (typeof document === 'undefined' || !document.createElement) return null;
  if (S.pencilLenLabel) return S.pencilLenLabel;
  const d = document.createElement('div');
  d.id = 'pencil-len-label';
  d.style.cssText = 'position:fixed;left:0;top:0;transform:translate(-50%,-50%);z-index:10000;pointer-events:none;display:none;background:#1e1f24;border:2px solid #ffc107;color:#fff;padding:3px 8px;border-radius:7px;font:600 13px/1.3 system-ui,sans-serif;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,.35)';
  if (document.body && document.body.appendChild) document.body.appendChild(d);
  S.pencilLenLabel = d;
  return d;
}

export function hidePencilLenLabel() { if (S.pencilLenLabel) S.pencilLenLabel.style.display = 'none'; }

export function updatePencilLenLabel(p, last, hover) {
  if (!p || !last || !hover || p.closeReady) { hidePencilLenLabel(); return; }
  const len = Math.hypot(hover[0] - last[0], hover[1] - last[1]);
  if (len < 0.05) { hidePencilLenLabel(); return; }
  const el = ensurePencilLenLabel();
  if (!el) return;
  let txt = fillTpl('pencil.label.len', { l: store.round(len, 1) });
  if (p.typedPlaced) {
    const parsed = parseLineInput(p.typed);
    if (parsed && parsed.angle != null) txt += ' • ' + fillTpl('pencil.label.angle', { a: parsed.angle });
  }
  el.textContent = txt;
  const mid = polyUvToWorld(p, [(last[0] + hover[0]) / 2, (last[1] + hover[1]) / 2]).addScaledVector(p.normal, 1.5);
  const sc = projectToScreen(p.cam, mid);
  el.style.left = Math.round(sc.x) + 'px';
  el.style.top = Math.round(sc.y) + 'px';
  el.style.display = 'block';
}


// Ekranowy wektor normalnej (normalna * THICKNESS_AXIS_MM) - do przeliczania przeciągania grubości.
export function pencilDragAxis(p) {
  let a;
  if (p.poly && p.polyData) {
    // S357: wielokąt - środek bbox obrysu w świecie (punkt podglądu bryły)
    a = new THREE.Vector3(p.polyData.center.x, p.polyData.center.y, p.polyData.center.z);
  } else {
    const d = p.end.clone().sub(p.start);
    const du = d.dot(p.u), dv = d.dot(p.v);
    a = p.start.clone().addScaledVector(p.u, du / 2).addScaledVector(p.v, dv / 2);
  }
  const b = a.clone().addScaledVector(p.normal, THICKNESS_AXIS_MM);
  const sa = projectToScreen(p.cam, a), sb = projectToScreen(p.cam, b);
  return { x: sb.x - sa.x, y: sb.y - sa.y };
}


export function hidePencilPreviews() {
  if (S.pencilPreview) S.pencilPreview.visible = false;
  if (S.pencilSolid) S.pencilSolid.visible = false;
  hidePencilSnapMarker();
  if (S.pencilPolySolid) S.pencilPolySolid.visible = false;
  if (S.pencilPolyLine) S.pencilPolyLine.visible = false;
  if (S.pencilPolyFill) S.pencilPolyFill.visible = false;
  hidePencilGrid();
  hidePencilLenLabel();
  hidePencilHandles(); // S577
}


// S376: delikatna siatka na płaszczyźnie rysowania w pustce (drobna 50 mm + grubsza 250 mm) — widoczna tylko podczas rysowania.
export function ensurePencilGrid() {
  if (S.pencilGrid) return S.pencilGrid;
  S.pencilGrid = new THREE.Group();
  const mkLines = (step, color, opacity) => {
    const pts = [];
    const n = Math.max(1, Math.round(GRID_EXTENT / step));
    for (let i = -n; i <= n; i++) {
      const c = i * step;
      pts.push(-GRID_EXTENT, c, 0, GRID_EXTENT, c, 0);
      pts.push(c, -GRID_EXTENT, 0, c, GRID_EXTENT, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    const ls = new THREE.LineSegments(g, m);
    ls.renderOrder = 4;
    return ls;
  };
  S.pencilGrid.add(mkLines(GRID_MINOR, 0x8fd8ff, 0.16));
  S.pencilGrid.add(mkLines(GRID_MAJOR, 0x8fd8ff, 0.42));
  S.pencilGrid.visible = false;
  threeScene.add(S.pencilGrid);
  return S.pencilGrid;
}

export function setPencilGridAt(point, u, v, normal, q) {
  const g = ensurePencilGrid();
  g.position.copy(point).addScaledVector(normal, 0.35);
  if (q) g.quaternion.copy(q);
  else g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, v, normal));
  g.visible = true;
  return g;
}

export function hidePencilGrid() { if (S.pencilGrid) S.pencilGrid.visible = false; }

export function syncPencilGrid() {
  if (!S.pencil || !S.pencil.empty || S.pencil.phase === 'extrude') { hidePencilGrid(); return; }
  setPencilGridAt(S.pencil.start, S.pencil.u, S.pencil.v, S.pencil.normal, S.pencil.q);
}


// S376: w pustce brak trafienia w narożnik/prowadnicę → snap do siatki 10 mm (w układzie płaszczyzny rysowania).
export function gridSnapPoint(p, pt) {
  if (!p || !p.plane) return pt;
  const g = snapPointToGrid(toPlainV(pt), { origin: toPlainV(p.start), u: toPlainV(p.u), v: toPlainV(p.v) }, GRID_STEP);
  return g ? fromPlainV(g) : pt;
}


// S376: podpowiedź HUD i podgląd w pustce przed kliknięciem (marker prowadnicy/przecięcia + siatka płaszczyzny).
export function emptyHoverHintText(es) {
  const base = fillTpl('pencil.hint.emptyHover', { p: i18nText(es.planeLabelKey) });
  if (es.kind === 'intersection' || es.kind === 'guide') return i18nText(S.SNAP_KIND_KEYS[es.kind]) + ' • ' + base;
  return base;
}

export function hidePencilIdleHover() {
  if (!S.pencil) { hidePencilGrid(); hidePencilSnapMarker(); }
  if (S.pencilHoverHint != null) { S.pencilHoverHint = null; if (store.tool === 'pencil' && !S.pencil) updatePencilHud(0, 0); }
}

export function updatePencilIdleHover(e) {
  const c = store.$('canvas');
  if (c && c.style) c.style.cursor = 'crosshair';
  if (e.target !== c) { hidePencilIdleHover(); return; }
  ensurePencilModeLoaded();
  if (S.pencilMode === 'poly' && S.pencilTarget === 'cut') { hidePencilIdleHover(); return; }
  const v = quadView(e);
  if (!v) { hidePencilIdleHover(); return; }
  setPointer(e);
  raycaster.setFromCamera(pointer, v.cam);
  const hits = raycaster.intersectObjects(panelMeshes, false);
  const h = hits.find((x) => isEffectivelyVisible(x.object) && x.face);
  if (h) { hidePencilIdleHover(); updateSnapIndicator(''); return; } // na płycie: rysowanie po powierzchni (bez siatki; S472: bez wskaznika)
  const es = resolveEmptyPencilStart(v.cam);
  if (!es) { hidePencilIdleHover(); updateSnapIndicator(''); return; }
  ensurePencilPreview();
  S.pencilPreview.visible = false;
  S.pencilSolid.visible = false;
  setPencilGridAt(es.point, es.u, es.v, es.normal, null);
  if (es.kind === 'guide' || es.kind === 'intersection') updatePencilSnapMarker(es.point, v.cam, es.normal, es.kind);
  else hidePencilSnapMarker();
  const hint = emptyHoverHintText(es);
  if (S.pencilHoverHint !== hint) { S.pencilHoverHint = hint; updatePencilHud(0, 0); }
}


export function cancelPencil() {
  if (!S.pencil) {
    if (store.tool !== 'pencil') showPencilHud('', '');
    return;
  }
  S.pencil = null;
  hidePencilPreviews();
  updatePencilHud(0, 0); // S357: przy aktywnym Ołówku HUD zostaje z przełącznikiem trybu; inaczej się chowa
  resumeOrbit();
}


// S357: punkt kliknięcia na płaszczyźnie rysowania → współrzędne wielokąta w układzie origin/u/v (mm, 0,1).
export function polyUvFromWorld(p, wp) {
  const d = wp.clone().sub(p.origin);
  return roundPoint([d.dot(p.u), d.dot(p.v)]);
}


// S360: obrót lokalny płyty (euler XYZ jak w positionElementGroup) i mapa świat → układ lokalny płyty.
export function panelLocalQuat(el) {
  const t = (el && el.transform) || {};
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0, 'XYZ'));
}

export function panelWorldToLocal(el, wp) {
  if (!el) return null;
  const t = el.transform || {};
  const c = new THREE.Vector3(t.x || 0, t.y || 0, t.z || 0);
  return wp.clone().sub(c).applyQuaternion(panelLocalQuat(el).invert());
}

// S360: czy punkt wielokąta (uv płaszczyzny rysowania) leży w obrysie wycinanej płyty?
export function cutPointInside(p, uv) {
  const el = store.getEl(p.targetId);
  const loc = el ? panelWorldToLocal(el, polyUvToWorld(p, uv)) : null;
  if (!loc) return false;
  return pointInPolygonStrict([loc.x, loc.y], p.outline || [], 0.05);
}


// S360: Enter w trybie wielokąta z wpisaną długością/kątem — wstawia następny punkt dokładnie wg wpisu.
export function applyPolyTypedEnter() {
  const p = S.pencil;
  if (!p || p.phase !== 'poly' || !p.typed) return false;
  const pts = p.points;
  const last = pts[pts.length - 1];
  const refUv = p.cursorUv || p.hoverUv || (last ? [last[0] + 1, last[1]] : [1, 0]);
  const placed = last ? placeNextPoint(last, refUv, p.typed) : null;
  if (!placed) return false; // niepełny/zły wpis — zostaw pole do poprawy
  const uv = roundPoint([placed.x, placed.y]);
  const wpp = worldPerPixel(p.cam, polyUvToWorld(p, uv));
  if (pts.length >= MAX_POLY_POINTS) { p.error = 'tooMany'; updatePencilPreview(); return true; }
  if (last && Math.hypot(uv[0] - last[0], uv[1] - last[1]) <= Math.max(0.1, wpp * 3)) return true;
  const trial = pts.concat([uv]);
  if (trial.length >= 4 && isSelfIntersecting(cleanPolygonPoints(trial))) { p.error = 'selfIntersect'; updatePencilPreview(); return true; }
  if (p.cut && !cutPointInside(p, uv)) { p.error = 'outside'; updatePencilPreview(); return true; }
  p.points = trial;
  p.typed = '';
  p.typedPlaced = null;
  p.error = null;
  p.closeReady = false;
  p.end.copy(polyUvToWorld(p, uv));
  p.hoverUv = uv;
  updatePencilPreview();
  return true;
}


// S360: zamknięcie wielokąta w trybie Wytnij — walidacja w układzie płyty i dopisanie el.cuts (na wylot, bez Push/Pull).
export function finishCutPolygon(p, norm) {
  const el = store.getEl(p.targetId);
  if (!el || el.type !== 'panel') { p.error = 'noPanel'; updatePencilPreview(); return; }
  const n = norm || normalizePolygon(p.points);
  if (!n.ok) { p.error = n.reason; updatePencilPreview(); return; }
  const local = n.points.map((uv) => {
    const l = panelWorldToLocal(el, polyUvToWorld(p, uv));
    return roundPoint([l.x, l.y]);
  });
  // utwardzenia: sprawdź też istniejące otwory blatu (el.cutoutHoles w układzie lokalnym płyty)
  const holes = (Array.isArray(el.cutoutHoles) ? el.cutoutHoles : []).map((c) => {
    const w = Math.max(5, Number(c && c.w) || 0), d = Math.max(5, Number(c && c.d) || 0);
    const x = Number(c && c.x) || 0, y = Number(c && c.y) || 0;
    return [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]];
  });
  // wycięcia blatu (el.cutout / el.cutouts: x od lewej, front od przodu) — też nie mogą nachodzić
  const w0 = Number(el.width) || 0, h0 = Number(el.height) || 0;
  const cutouts = (Array.isArray(el.cutouts) && el.cutouts.length) ? el.cutouts : (el.cutout ? [el.cutout] : []);
  cutouts.forEach((c) => {
    if (!c) return;
    const cw = Math.min(Number(c.w) || 0, w0), cd = Math.min(Number(c.d) || 0, h0);
    if (!(cw > 0 && cd > 0)) return;
    const cx = (Number(c.x) || 0) - w0 / 2;
    const cy = -h0 / 2 + (Number(c.front) || 0) + cd / 2;
    holes.push([[cx - cw / 2, cy - cd / 2], [cx + cw / 2, cy - cd / 2], [cx + cw / 2, cy + cd / 2], [cx - cw / 2, cy + cd / 2]]);
  });
  const val = validateCutPolygon(local, panelOutlinePoints(el), (Array.isArray(el.cuts) ? el.cuts : []).concat(holes));
  if (!val.ok) { p.error = val.reason; updatePencilPreview(); return; }
  store.pushUndo(i18nText('pencil.undoCut'));
  el.cuts = (Array.isArray(el.cuts) ? el.cuts : []).concat([val.points.map((pt) => [pt[0], pt[1]])]);
  S.pencil = null;
  hidePencilPreviews();
  updatePencilHud(0, 0);
  resumeOrbit();
  if (store.hooks.afterStateChange) store.hooks.afterStateChange();
  setSelected(el.id);
}


// S357: kliknięcie w trybie wielokąta — dodaje wierzchołek (albo zamyka kliknięciem w pierwszy punkt).
// S360: wpisana długość/kąt ma pierwszeństwo (punkt ląduje wg wpisu); tryb Wytnij bez snapu, tylko w obrysie płyty.
export function addPolyPointFromEvent(e) {
  const p = S.pencil;
  if (!p || p.phase !== 'poly') return;
  setPointer(e);
  raycaster.setFromCamera(pointer, p.cam);
  const raw = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(p.plane, raw)) return;
  const wpp = worldPerPixel(p.cam, raw);
  let cur = raw;
  if (!p.cut) {
    // S362: kliknięcie wierzchołka łapie ten sam snap co podgląd (narożnik / prowadnica / przecięcie).
    const res = resolvePlaneSnap(raw, p.plane, p.normal, p.cands, wpp * 12);
    cur = res.point;
    if (p.empty && !res.snapped) cur = gridSnapPoint(p, cur); // S376: siatka 10 mm w pustce
  }
  let uv = polyUvFromWorld(p, cur);
  p.error = null;
  const last0 = p.points[p.points.length - 1];
  if (p.typed) {
    const placed = last0 ? placeNextPoint(last0, uv, p.typed) : null;
    if (placed) { uv = roundPoint([placed.x, placed.y]); cur = polyUvToWorld(p, uv); }
    p.typed = '';
    p.typedPlaced = null;
  }
  const first = p.points[0];
  // klik w pierwszy punkt (z min. 3 punktami) zamyka wielokąt
  if (p.points.length >= MIN_POLY_POINTS && Math.hypot(uv[0] - first[0], uv[1] - first[1]) <= wpp * POLY_CLOSE_PX) { closePolygonSession(); return; }
  const last = p.points[p.points.length - 1];
  if (last && Math.hypot(uv[0] - last[0], uv[1] - last[1]) <= Math.max(0.1, wpp * 3)) return; // ten sam wierzchołek (np. początek dwukliku)
  if (p.points.length >= MAX_POLY_POINTS) { p.error = 'tooMany'; updatePencilPreview(); return; }
  const trial = p.points.concat([uv]);
  // zygzak: nowy punkt nie może przecinać już narysowanej krawędzi
  if (trial.length >= 4 && isSelfIntersecting(cleanPolygonPoints(trial))) { p.error = 'selfIntersect'; updatePencilPreview(); return; }
  if (p.cut && !cutPointInside(p, uv)) { p.error = 'outside'; updatePencilPreview(); return; }
  p.points = trial;
  p.end.copy(cur);
  p.hoverUv = uv;
  p.closeReady = false;
  updatePencilPreview();
}


// S357: zamknięcie wielokąta (klik w pierwszy punkt / Enter / dwuklik) → walidacja → faza push/pull.
export function closePolygonSession() {
  if (!S.pencil || S.pencil.phase !== 'poly') return;
  const p = S.pencil;
  const norm = normalizePolygon(p.points);
  if (!norm.ok) { p.error = norm.reason; updatePencilPreview(); return; }
  if (p.cut) { finishCutPolygon(p, norm); return; } // S360: Wytnij — od razu cięcie na wylot (bez Push/Pull)
  const pl = extrudePolyPlacement({ origin: p.origin, u: p.u, v: p.v, normal: p.normal, points: p.points, thickness: p.thickness });
  if (!pl.ok) { p.error = pl.reason; updatePencilPreview(); return; }
  p.points = norm.points.map((pt) => [pt[0], pt[1]]);
  p.polyData = pl;
  p.error = null;
  p.phase = 'extrude';
  p.thickness = clampThickness(p.thickness || loadLastThickness());
  p.typed = '';
  p.drag = null;
  buildPolyExtrudePreview(pl);
  updatePencilPreview();
}


// S341: prostokąt gotowy -> faza push/pull (podgląd bryły z grubością, domyślnie ostatnio użyta / 18 mm).
export function startExtrudePhase() {
  if (!S.pencil) return;
  // S577: po puszczeniu palca/myszy najpierw faza dopasowania (rogi 44 px + pola W×H), potem grubość.
  if (S.pencil.phase === 'rect' && S.pencil.adjust !== false) { enterAdjustPhase(); return; }
  const d = S.pencil.end.clone().sub(S.pencil.start);
  const w = Math.abs(d.dot(S.pencil.u)), h = Math.abs(d.dot(S.pencil.v));
  if (!validRect(w, h)) { cancelPencil(); return; }
  S.pencil.phase = 'extrude';
  S.pencil.thickness = clampThickness(S.pencil.thickness || loadLastThickness());
  S.pencil.typed = '';
  S.pencil.drag = null;
  updatePencilPreview();
}


export function applyPencilEnter() {
  if (!S.pencil) return;
  // S577: faza dopasowania — Enter (lub wpisane W×H) przechodzi do grubości
  if (S.pencil.phase === 'adjust') {
    if (S.pencil.typed) {
      const dimsAdj = parseDims(S.pencil.typed);
      if (!dimsAdj || !validRect(dimsAdj.w, dimsAdj.h)) return;
      const dAdj = S.pencil.end.clone().sub(S.pencil.start);
      const signedAdj = applyTypedDims(dAdj.dot(S.pencil.u), dAdj.dot(S.pencil.v), dimsAdj);
      S.pencil.end.copy(S.pencil.start).addScaledVector(S.pencil.u, signedAdj.du).addScaledVector(S.pencil.v, signedAdj.dv);
      S.pencil.typed = '';
    }
    S.pencil.adjust = false;
    startExtrudePhase();
    return;
  }
  if (S.pencil.phase === 'extrude') {
    if (S.pencil.typed) {
      const t = parseThickness(S.pencil.typed);
      if (t == null) return; // zły wpis - zostaw pole, żeby poprawić
      S.pencil.thickness = t;
      S.pencil.typed = '';
    }
    finishPencil();
    return;
  }
  if (S.pencil.phase === 'poly' && S.pencil.typed) { applyPolyTypedEnter(); return; } // S360: wpisana długość/kąt → wstaw punkt
  if (S.pencil.phase === 'poly') { closePolygonSession(); return; } // S357: Enter zamyka wielokąt (min. 3 punkty)
  if (S.pencil.typed) {
    const dims = parseDims(S.pencil.typed);
    if (!dims || !validRect(dims.w, dims.h)) return; // np. "600x4" w trakcie pisania - czekaj na dalsze cyfry
    const d = S.pencil.end.clone().sub(S.pencil.start);
    const signed = applyTypedDims(d.dot(S.pencil.u), d.dot(S.pencil.v), dims);
    S.pencil.end.copy(S.pencil.start).addScaledVector(S.pencil.u, signed.du).addScaledVector(S.pencil.v, signed.dv);
    S.pencil.snapped = false;
    S.pencil.typed = '';
    S.pencil.adjust = false; // S577: wpisane W×H od razu do grubości (bez dodatkowej fazy dopasowania)
  }
  startExtrudePhase();
}


// Klawiatura Ołówka: cyfry / kropka / "x" (W×H) / Backspace / Enter / Esc. Zwraca true, gdy klawisz zużyty.
export function handlePencilKey(e) {
  if (!S.pencil) return false;
  const tag = e.target && e.target.tagName ? String(e.target.tagName).toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return false;
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const k = e.key;
  // S360: Esc najpierw anuluje wpisywanie długości/kąta (nie cały rysunek wielokąta).
  if (k === 'Escape' && S.pencil.phase === 'poly' && S.pencil.typed) { S.pencil.typed = ''; S.pencil.typedPlaced = null; S.pencil.error = null; updatePencilPreview(); return true; }
  if (k === 'Escape') { cancelPencil(); return true; }
  if (k === 'Enter') { applyPencilEnter(); return true; }
  if (S.pencil.phase === 'poly') {
    // S357: w trybie wielokąta Backspace cofa ostatni punkt.
    // S360: wpisywanie długości/kąta („300", „300<30") — Backspace kasuje znak, Esc anuluje wpis.
    if (k === 'Backspace') {
      if (S.pencil.typed) { S.pencil.typed = typedBackspace(S.pencil.typed); S.pencil.typedPlaced = null; S.pencil.error = null; updatePencilPreview(); }
      else if (S.pencil.points.length > 1) { S.pencil.points.pop(); S.pencil.error = null; S.pencil.closeReady = false; updatePencilPreview(); }
      return true;
    }
    if (/^[0-9]$/.test(k) || k === '.' || k === ',' || k === '<') {
      const next = typedAppend(S.pencil.typed, k, 'poly');
      if (next !== S.pencil.typed) { S.pencil.typed = next; S.pencil.error = null; updatePencilPreview(); }
      return true;
    }
    return false;
  }
  if (k === 'Backspace') { S.pencil.typed = typedBackspace(S.pencil.typed); updatePencilPreview(); return true; }
  if (/^[0-9]$/.test(k) || k === '.' || k === ',') {
    S.pencil.typed = typedAppend(S.pencil.typed, k, S.pencil.phase);
    updatePencilPreview();
    return true;
  }
  if (S.pencil.phase === 'rect' && /^[xX×*]$/.test(k) && S.pencil.typed) {
    S.pencil.typed = typedAppend(S.pencil.typed, k, S.pencil.phase);
    updatePencilPreview();
    return true;
  }
  if (S.pencil.phase === 'adjust' && /^[xX×*]$/.test(k) && S.pencil.typed) {
    S.pencil.typed = typedAppend(S.pencil.typed, k, 'rect');
    updatePencilPreview();
    return true;
  }
  return false;
}


export function finishPencil() {
  const p = S.pencil;
  S.pencil = null;
  hidePencilPreviews();
  updatePencilHud(0, 0);
  resumeOrbit();
  if (!p) return;
  if (p.poly) { finishPolyPencil(p); return; } // S357: płyta o wielokątnym obrysie (el.poly)
  const d = p.end.clone().sub(p.start);
  const du = d.dot(p.u), dv = d.dot(p.v);
  const pl = extrudePlacement({ start: p.start, u: p.u, v: p.v, normal: p.normal, du, dv, thickness: p.thickness });
  const w = pl.width, h = pl.height;
  if (w < MIN_RECT || h < MIN_RECT) { updateDimensions(); return; }
  const t = pl.thickness;
  saveLastThickness(t); // S341: kolejna płyta z Ołówka startuje z ostatnio użytą grubością
  const pos = new THREE.Vector3(pl.position.x, pl.position.y, pl.position.z);
  const eul = new THREE.Euler().setFromQuaternion(p.q, 'XYZ');
  store.pushUndo();
  const matId = (store.state.materials[0] && store.state.materials[0].id) || undefined;
  const el = store.newPanel({
    width: store.round(w, 1), height: store.round(h, 1), thickness: t, materialId: matId,
    edgeBanding: { top: true, bottom: true, left: true, right: true }
  });
  el.transform = { x: store.round(pos.x, 1), y: store.round(pos.y, 1), z: store.round(pos.z, 1), rx: eul.x, ry: eul.y, rz: eul.z };
  store.state.elements.push(el);
  // S420: nowa plyta od razu zaznaczona (uchwyty widoczne) i powrot narzedzia na Przesun.
  store.setMultiSelect([el.id]);
  store.setPickedGroup(false);
  store.setSelectedId(el.id);
  store.hooks.afterStateChange();
  setSelected(el.id);
  if (store.hooks && typeof store.hooks.switchTool === 'function') store.hooks.switchTool('move');
  updateDimensions();
}


// S357: płyta o wielokątnym obrysie — el.poly (lokalne punkty, środek bbox = 0,0), width/height = bbox,
// thickness wzdłuż normalnej; nazwa „Płyta (kształt)", materiał domyślny, zaznaczanie jak zwykła płyta.
export function finishPolyPencil(p) {
  const pl = extrudePolyPlacement({ origin: p.origin, u: p.u, v: p.v, normal: p.normal, points: p.points, thickness: p.thickness });
  if (!pl.ok) { updateDimensions(); return; }
  const t = pl.thickness;
  saveLastThickness(t);
  const pos = new THREE.Vector3(pl.position.x, pl.position.y, pl.position.z);
  const eul = new THREE.Euler().setFromQuaternion(p.q, 'XYZ');
  store.pushUndo();
  const matId = (store.state.materials[0] && store.state.materials[0].id) || undefined;
  const el = store.newPanel({
    name: i18nText('pencil.panel.polyName'),
    width: store.round(pl.width, 1), height: store.round(pl.height, 1), thickness: t, materialId: matId,
    poly: pl.local.map((pt) => [pt[0], pt[1]]),
    edgeBanding: { top: false, bottom: false, left: false, right: false }
  });
  el.transform = { x: store.round(pos.x, 1), y: store.round(pos.y, 1), z: store.round(pos.z, 1), rx: eul.x, ry: eul.y, rz: eul.z };
  store.state.elements.push(el);
  // S420: nowa plyta od razu zaznaczona (uchwyty widoczne) i powrot narzedzia na Przesun.
  store.setMultiSelect([el.id]);
  store.setPickedGroup(false);
  store.setSelectedId(el.id);
  store.hooks.afterStateChange();
  setSelected(el.id);
  if (store.hooks && typeof store.hooks.switchTool === 'function') store.hooks.switchTool('move');
  updateDimensions();
}


// S376: start Ołówka w pustce (kursor nie trafia w płytę/ścianę) — prowadnica/przecięcie w 3D (bez rzutowania na płytę),
// inaczej punkt na płaszczyźnie wybranej w HUD (Auto = podłoga XZ albo ściana wg kamery; XZ/XY/YZ wymuszone).
export function resolveEmptyPencilStart(cam) {
  ensurePencilPlaneModeLoaded();
  const ray = raycaster.ray;
  const camDir = cam.getWorldDirection ? cam.getWorldDirection(new THREE.Vector3()) : new THREE.Vector3(0, 0, -1);
  const guides = store.showGuides !== false ? guidesOf(store.state) : [];
  const res = resolveEmptyStart({
    rayOrigin: toPlainV(ray.origin), rayDir: toPlainV(ray.direction), camDir: toPlainV(camDir),
    mode: S.pencilPlaneMode, guides, showGuides: store.showGuides !== false,
    tolPx: EMPTY_SNAP_PX, wpp: (pt) => worldPerPixel(cam, new THREE.Vector3(pt.x, pt.y, pt.z))
  });
  if (!res) { updateSnapIndicator(''); return null; }
  // S472: Ołówek w pustce — prowadnica/przecięcie → wskaznik guide (siatka pokazywana przy podglądzie)
  updateSnapIndicator((res.kind === 'guide' || res.kind === 'intersection') ? 'guide' : '', res.kind || '');
  const normal = fromPlainV(res.plane.normal);
  return {
    point: fromPlainV(res.point), normal, u: fromPlainV(res.plane.u), v: fromPlainV(res.plane.v),
    plane: new THREE.Plane(normal.clone(), res.plane.constant), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fromPlainV(res.plane.u), fromPlainV(res.plane.v), normal)),
    kind: res.kind, guideIds: res.guideIds || [], snapped: !!res.snapped, planeLabelKey: res.planeLabelKey, planeKind: res.plane.kind, source: res.plane.source
  };
}


// S376: sesja Ołówka w pustce (Prostokąt / Wielokąt) — ta sama mechanika co na powierzchni, tylko inna płaszczyzna.
export function startEmptyPencilSession(v, empty) {
  const cam = v.cam;
  const cands = collectSnapPoints();
  const start = empty.point.clone();
  ensurePencilModeLoaded();
  if (S.pencilMode === 'poly') {
    S.pencil = { cam, plane: empty.plane, normal: empty.normal, u: empty.u, v: empty.v, q: empty.q, origin: start.clone(), points: [[0, 0]], start: start.clone(), end: start.clone(), cands, snapped: !!empty.snapped, thickness: loadLastThickness(), phase: 'poly', typed: '', drag: null, poly: true, error: null, hoverUv: null, closeReady: false, polyData: null, cut: false, targetId: null, outline: null, cursorUv: null, typedPlaced: null, empty: true, planeLabelKey: empty.planeLabelKey };
    S.pencil.snapKind = empty.kind;
    S.pencilNotice = null;
    pauseOrbit();
    ensurePencilPreview();
    updatePencilPreview();
    return;
  }
  S.pencil = { cam, plane: empty.plane, normal: empty.normal, u: empty.u, v: empty.v, q: empty.q, start, end: start.clone(), cands, snapped: !!empty.snapped, thickness: loadLastThickness(), phase: 'rect', typed: '', drag: null, empty: true, planeLabelKey: empty.planeLabelKey };
  S.pencil.snapKind = empty.kind;
  S.pencilNotice = null;
  pauseOrbit();
  ensurePencilPreview();
  updatePencilPreview();
}
