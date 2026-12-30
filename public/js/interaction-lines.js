// S440: wyciete z public/js/interaction.js — modul lines (bez zmian logiki; wspolny stan w S).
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
import * as followMe from './follow-me.js'; // S479: Follow Me — profil z linii wzdluz prowadnicy/linii
import * as guidesScene from './guides-scene.js'; // S422: zaznaczanie linii pomocniczych (dlugosc/etykieta)
import { resolveCountertopSegment, selectCountertopSegment, selectCountertopWhole } from './blat-selection.js';
import { pickGuideAtScreen, GUIDE_PICK_TOL_PX } from './guide-picking.js'; // S424: trafianie w linie pomocnicze
import { selectedMeasurements, fmtMm, guideMeasure } from './line-labels.js'; // S437: dlugosc zaznaczonej linii w HUD
import { setGuideHighlight, guidesSceneVisible } from './guides-scene.js'; // S424: podswietlenie linii
import { S } from './interaction-core.js';
import { collectSnapPoints, isEffectivelyVisible, pauseOrbit, pickWithMeta, quadView, resumeOrbit, setPointer, showTypedHint, updateSnapIndicator, worldPerPixel } from './interaction-core.js';
import { resolveSnap } from './snap-core.js'; // S472: guide > line w jednym wyniku
import { snapLineToAxis, LINE_AXIS_TOL_DEG_DESKTOP, LINE_AXIS_TOL_DEG_TOUCH } from './draw-ux.js'; // S577: osie X/Y/Z dla Linii
import { clearGuideSelection, deleteSelectedGuide } from './interaction-guide.js';

let followMeTyped = ''; // S479: wpisywana dlugosc w narzedziu Follow Me

export function linesRefreshAll() {
  try { linesScene.refreshLinesScene(); } catch (e) {}
  try { guidesScene.syncGuides(threeScene); } catch (e) {} // S422: podświetlenie/etykiety linii pomocniczych
  if (store.hooks && store.hooks.refreshProps) { try { store.hooks.refreshProps(); } catch (e) {} }
}


export function lineAxisLabel(ax) { return ax === 'x' ? 'X' : (ax === 'z' ? 'Z' : (ax === 'y' ? 'Y' : '')); }


export function setLinePreview(a, b) {
  if (!S.lineChain) return;
  if (!a || !b) { if (S.lineChain.preview) S.lineChain.preview.visible = false; return; }
  if (!S.lineChain.preview) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 1, 6), new THREE.MeshBasicMaterial({ color: 0xff8a1f }));
    m.visible = false; m.renderOrder = 945; threeScene.add(m); S.lineChain.preview = m;
  }
  const A = a.clone(), B = b.clone();
  const len = A.distanceTo(B);
  if (!(len > 0.5)) { S.lineChain.preview.visible = false; return; }
  S.lineChain.preview.geometry.dispose();
  S.lineChain.preview.geometry = new THREE.CylinderGeometry(2.6, 2.6, len, 6);
  S.lineChain.preview.position.copy(A).add(B).multiplyScalar(0.5);
  S.lineChain.preview.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  S.lineChain.preview.visible = true;
}


export function disposeLinePreview() {
  if (S.lineChain && S.lineChain.preview) {
    try { threeScene.remove(S.lineChain.preview); S.lineChain.preview.geometry.dispose(); S.lineChain.preview.material.dispose(); } catch (e) {}
    S.lineChain.preview = null;
  }
}


export function lineSnapCandidates() {
  const pts = [];
  try { collectSnapPoints().forEach((p) => pts.push(p)); } catch (e) {}
  try {
    linesMod.linesOf(store.state).forEach((l) => { pts.push(new THREE.Vector3(l.a.x, l.a.y, l.a.z)); pts.push(new THREE.Vector3(l.b.x, l.b.y, l.b.z)); });
  } catch (e) {}
  try {
    const gs = guidesOf(store.state);
    gs.forEach((g) => { const ep = guideEndpoints(g); if (ep) { pts.push(new THREE.Vector3(ep.a.x, ep.a.y, ep.a.z)); pts.push(new THREE.Vector3(ep.b.x, ep.b.y, ep.b.z)); } });
    guideIntersections(gs).forEach((p) => pts.push(new THREE.Vector3(p.x, p.y, p.z)));
  } catch (e) {}
  return pts;
}


// Inferencja jak w SketchUpie: powierzchnia elementu / linia / podłoga lub płaszczyzna przez ostatni punkt; potem snap do końca/środka/krawędzi i osi.
export function lineSnapPoint(e) {
  const v = quadView(e);
  setPointer(e);
  raycaster.setFromCamera(pointer, v.cam);
  let p = null, plane = 'point';
  const hits = raycaster.intersectObjects(raycasterMeshes, false);
  const h = hits.find((x) => isEffectivelyVisible(x.object));
  if (h) { p = h.point.clone(); plane = 'surface'; }
  if (!p) {
    try { const m = raycaster.intersectObjects(linesScene.linePickObjects(), false); if (m.length) { p = m[0].point.clone(); plane = 'line'; } } catch (err) {}
  }
  if (!p) {
    const ray = raycaster.ray;
    const g0 = new THREE.Vector3();
    if (ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), g0)) { p = g0.clone(); plane = 'ground'; }
    else if (S.lineChain && S.lineChain.last) {
      const dir = v.cam.getWorldDirection(new THREE.Vector3()).negate();
      const g1 = new THREE.Vector3();
      if (ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(dir, S.lineChain.last), g1)) p = g1.clone();
    }
    if (!p && S.lineChain && S.lineChain.last) p = S.lineChain.last.clone();
  }
  if (!p) return null;
  if (S.lineChain && S.lineChain.last && S.lineChain.axis) p = linesMod.constrainToAxis(p, S.lineChain.last, S.lineChain.axis);
  const wpp = worldPerPixel(v.cam, p);
  const tol = Math.max(wpp * 14, linesMod.LINE_SNAP_TOL);
  const pxPerMm = wpp > 0 ? wpp : 1;
  // S472: zbierz kandydatow wszystkich systemow na tej samej zasadzie (px) i wybierz jednego.
  const cands = [];
  try {
    const s1 = linesMod.snapToLines(p, linesMod.linesOf(store.state), tol);
    if (s1) { const d = s1.point.distanceTo(p); cands.push({ type: 'line', kind: s1.kind, point: s1.point.clone(), mmDist: d, pxDist: d / pxPerMm }); }
  } catch (err) {}
  if (store.showGuides !== false) {
    try {
      const gs = guidesOf(store.state);
      if (gs.length) {
        guideIntersections(gs).forEach((gp) => {
          const q = new THREE.Vector3(gp.x, gp.y, gp.z); const d = q.distanceTo(p);
          if (d <= tol) cands.push({ type: 'guide', kind: 'intersection', point: q, mmDist: d, pxDist: d / pxPerMm });
        });
        gs.forEach((g) => {
          const sp = snapPointOnGuides({ x: p.x, y: p.y, z: p.z }, [g], tol);
          if (sp) { const q = new THREE.Vector3(sp.point.x, sp.point.y, sp.point.z); const d = q.distanceTo(p); if (d <= tol) cands.push({ type: 'guide', kind: 'guide', point: q, mmDist: d, pxDist: d / pxPerMm }); }
          const ep = guideEndpoints(g);
          if (ep) [ep.a, ep.b].forEach((e) => { const q = new THREE.Vector3(e.x, e.y, e.z); const d = q.distanceTo(p); if (d <= tol) cands.push({ type: 'guide', kind: 'guide', point: q, mmDist: d, pxDist: d / pxPerMm }); });
        });
      }
    } catch (err) {}
  }
  let bestNode = null, bd = tol;
  lineSnapCandidates().forEach((c) => { const d = c.distanceTo(p); if (d <= bd) { bd = d; bestNode = c; } });
  if (bestNode) cands.push({ type: 'line', kind: 'node', point: bestNode.clone(), mmDist: bd, pxDist: bd / pxPerMm });
  const best = (typeof resolveSnap === 'function') ? resolveSnap(cands, { tolPx: Math.max(14, tol / pxPerMm) }) : null; // S472
  let snapped = null;
  if (best) {
    updateSnapIndicator(best.type, best.kind);
    p = best.point.clone();
    snapped = best.type === 'guide' ? 'node' : best.kind; // HUD Linii: dotychczasowe etykiety (koniec/środek/krawędź/węzeł)
  } else {
    updateSnapIndicator('');
  }
  // S577: brak snapu do wezla/prowadnicy -> przyciagnij kierunek odcinka do osi X/Y/Z (mniej przypadkowych „klinow”)
  if (!snapped && S.lineChain && S.lineChain.last && !S.lineChain.axis) {
    const tdeg = (e && e.pointerType === 'touch') ? LINE_AXIS_TOL_DEG_TOUCH : LINE_AXIS_TOL_DEG_DESKTOP;
    const axp = snapLineToAxis({ x: S.lineChain.last.x, y: S.lineChain.last.y, z: S.lineChain.last.z }, { x: p.x, y: p.y, z: p.z }, tdeg);
    if (axp.axis) { p = new THREE.Vector3(axp.x, axp.y, axp.z); snapped = 'axis'; updateSnapIndicator('line', 'axis'); }
  }
  return { point: p, snapped, plane };
}


// S508: wspolrzedne punktu w HUD (X/Y/Z w mm, 1 miejsce po przecinku, bez -0)
export function linePointText(pt) {
  if (!pt) return '';
  const f = (v) => String(Math.round((Number(v) || 0) * 10) / 10 || 0);
  return 'X ' + f(pt.x) + ' · Y ' + f(pt.y) + ' · Z ' + f(pt.z);
}

export function lineHudText(len) {
  const ax = S.lineChain && S.lineChain.axis ? (' · ' + lineAxisLabel(S.lineChain.axis)) : '';
  if (S.lineChain && S.lineChain.last) {
    // S437: jawne domykanie petli — podpowiedz widoczna od 2. krawedzi (można juz zamknac trojkat)
    const closeTxt = ((S.lineChain.count || 0) >= 2) ? (' · ' + i18nText('tool.lineClose')) : '';
    // S508: na biezaco wspolrzedne konca (albo punktu startu przed pierwszym odcinkiem)
    const pt = S.lineChain.hover || S.lineChain.last;
    const coordTxt = pt ? (' · ' + linePointText(pt)) : '';
    return i18nText('tool.lineHud').replace('{len}', String(len != null ? len : 0)) + ax + coordTxt + closeTxt;
  }
  return i18nText('tool.lineStart') + ax;
}


// S437: HUD zaznaczonej linii z dlugoscia (wczesniej tylko panel props, brak odczytu na HUD).
export function showLineSelectionHud() {
  const ids = store.selectedLineIds || [];
  if (!ids.length) { showTypedHint(''); return; }
  const m = selectedMeasurements(store.state, ids, []);
  if (!m.items.length) { showTypedHint(''); return; }
  showTypedHint(i18nText('lines.selTitle') + ': ' + fmtMm(m.total) + ' · ' + i18nText('guide.selected.hint'));
}


// S465: cel odcinka z wpisana dlugoscia (kierunek z ostatniego punktu do kursora/os), podglad i HUD na zywo.
function typedLineAim() {
  const c = S.lineChain;
  if (!c || !c.last) return null;
  const typedLen = linesMod.parseLineLength(c.typed);
  const raw = c.hoverRaw || c.hover || c.last;
  const target = typedLen > 0 ? (linesMod.lineTargetAtLength(c.last, raw, c.axis, typedLen) || raw) : raw;
  return { typedLen, raw, target };
}
function refreshLineTypedPreview() {
  const c = S.lineChain;
  if (!c) return;
  const aim = typedLineAim();
  c.hover = aim.target.clone();
  setLinePreview(c.last, aim.target);
  const len = aim.typedLen > 0 ? Math.round(aim.typedLen) : Math.round(c.last.distanceTo(aim.target));
  let hud = lineHudText(len);
  if (aim.typedLen > 0) hud += ' · ' + i18nText('tool.lineTypeHint');
  showTypedHint(hud);
}

export function updateLineToolMove(e) {
  if (store.tool !== 'line') return;
  const snap = lineSnapPoint(e);
  if (!snap) return;
  const planeKey = snap.plane === 'surface' ? 'tool.linePlaneSurface' : (snap.plane === 'line' ? 'tool.linePlaneLine' : (snap.plane === 'ground' ? 'tool.linePlaneGround' : 'tool.linePlanePoint'));
  const planeTxt = i18nText(planeKey);
  if (!S.lineChain) { showTypedHint(i18nText('tool.lineStart') + ' · ' + planeTxt); return; }
  S.lineChain.hoverRaw = snap.point.clone();
  const aim = typedLineAim();
  S.lineChain.hover = aim.target.clone();
  setLinePreview(S.lineChain.last, aim.target);
  const len = aim.typedLen > 0 ? Math.round(aim.typedLen) : (S.lineChain.last ? Math.round(S.lineChain.last.distanceTo(aim.target)) : 0);
  // domykanie pętli: koniec wraca do początku łańcucha (≥2 krawędzie) → zielony podgląd + podpowiedź
  const closing = !!(aim.typedLen <= 0 && S.lineChain.chainStart && (S.lineChain.count || 0) >= 2 && aim.target.distanceTo(S.lineChain.chainStart) <= linesMod.LINE_SNAP_TOL * 2 + 1);
  if (S.lineChain.preview && S.lineChain.preview.material && S.lineChain.preview.material.color) S.lineChain.preview.material.color.setHex(closing ? 0x2ecc71 : 0xff8a1f);
  const snapKey = snap.snapped === 'end' ? 'tool.lineSnapEnd' : (snap.snapped === 'mid' ? 'tool.lineSnapMid' : (snap.snapped === 'on' ? 'tool.lineSnapOn' : (snap.snapped === 'node' ? 'tool.lineSnapNode' : (snap.snapped === 'axis' ? 'snap.kind.axis' : ''))));
  let hud = lineHudText(len) + ' · ' + planeTxt; // lineHudText zawiera juz "domknij petle -> twarz" od 2. krawedzi
  if (aim.typedLen > 0) hud += ' · ' + i18nText('tool.lineTypeHint');
  else if (snapKey) hud += ' · ' + i18nText(snapKey);
  showTypedHint(hud);
}


export function endLineChain() {
  disposeLinePreview();
  S.lineChain = null;
  showTypedHint('');
  try { linesScene.refreshLinesScene(); } catch (e) {}
}


export function cancelLine() {
  if (S.lineChain) endLineChain();
  if (S.pushPullState) {
    if (S.pushPullState.drag) cancelPushPullDrag();
    S.pushPullState.typed = ''; S.pushPullState.hoverFaceId = null;
    disposePushPreview();
  }
  try { linesScene.setHoverFace(null); } catch (e) {}
  try { showTypedHint(''); } catch (e) {}
}


// S465: dodaje odcinek od ostatniego punktu do celu (klik lub wpisana dlugosc + Enter) — wspolna logika undo/twarz/HUD.
function addLineSegmentTo(targetPoint) {
  const c = S.lineChain;
  if (!c || !c.last) return false;
  const a = c.last.clone(), b = targetPoint.clone();
  if (a.distanceTo(b) < 0.5) return false;
  store.pushUndo(i18nText('lines.undoAdd'));
  linesMod.ensureLineData(store.state);
  const facesBefore = (linesMod.facesOf(store.state) || []).length;
  const ln = linesMod.addLine(a, b);
  if (ln) linesMod.rebuildFaces(); // auto-twarz, gdy pętla się zamknęła
  const madeFace = !!(ln && (linesMod.facesOf(store.state) || []).length > facesBefore); // S463: pętla domknięta → twarz powstała
  store.setSelectedLineIds([]); store.setSelectedFaceId(null);
  c.last = b;
  c.axis = null;
  c.count = madeFace ? 0 : ((c.count || 0) + 1); // S423/S463: po utworzeniu twarzy nie pokazuj dalej „domknij pętle”
  c.hover = b.clone();
  c.hoverRaw = b.clone();
  c.typed = '';
  setLinePreview(null);
  linesRefreshAll();
  // S437: po dodaniu odcinka pokaz jego dlugosc (zamiast 0 mm) + podpowiedz domykania
  if (madeFace) showTypedHint(i18nText('tool.lineHud').replace('{len}', String(Math.round(a.distanceTo(b)))) + ' · ' + i18nText('tool.lineFaceReady'));
  else showTypedHint(lineHudText(Math.round(a.distanceTo(b))));
  return true;
}

export function handleLineToolDown(e, v) {
  const snap = lineSnapPoint(e);
  if (!snap) return;
  pauseOrbit();
  if (!S.lineChain) {
    S.lineChain = { last: snap.point.clone(), axis: null, preview: null, hover: snap.point.clone(), hoverRaw: snap.point.clone(), chainStart: snap.point.clone(), count: 0, typed: '' };
    showTypedHint(lineHudText(0));
    return;
  }
  addLineSegmentTo(snap.point);
}


// --- zaznaczanie linii i twarzy kliknięciem (Mebel/Pokój, poza narzędziem Linia) ---
export function pickLineOrFace(e) {
  const v = quadView(e);
  setPointer(e);
  raycaster.setFromCamera(pointer, v.cam);
  try { const m = raycaster.intersectObjects(linesScene.linePickObjects(), false); if (m.length) return { kind: 'line', id: m[0].object.userData.lineId, dist: m[0].distance }; } catch (err) {}
  try {
    // S422: linie pomocnicze (prowadnice) — klikalne jak krawędzie (raycast po liniach z progiem)
    const prevThr = raycaster.params && raycaster.params.Line ? raycaster.params.Line.threshold : 1;
    if (raycaster.params && raycaster.params.Line) raycaster.params.Line.threshold = 14;
    const mg = raycaster.intersectObjects(guidesScene.guidePickObjects(), false);
    if (raycaster.params && raycaster.params.Line) raycaster.params.Line.threshold = prevThr;
    if (mg.length && mg[0].object.userData && mg[0].object.userData.guideId) return { kind: 'guide', id: mg[0].object.userData.guideId, dist: mg[0].distance };
  } catch (err) {}
  try { const m2 = raycaster.intersectObjects(linesScene.facePickObjects(), false); if (m2.length) return { kind: 'face', id: m2[0].object.userData.faceId, dist: m2[0].distance }; } catch (err) {}
  return null;
}


// S516: bryla (wyciagnieta z 2D / Follow Me / CSG) ma pierwszenstwo przed starym face/liniami tylko gdy jest BLIZEJ w ray'u.
export function preferSolidHit(el, solidDist, pickDist, eps) {
  if (!el) return false;
  const isSolid = !!(el.solid || el.origin === 'extrude' || el.origin === 'followme' || el.type === 'csg');
  if (!isSolid) return false;
  const sd = Number(solidDist), pd = Number(pickDist);
  if (!Number.isFinite(sd) || !Number.isFinite(pd)) return false;
  const e0 = eps != null ? Number(eps) : 0.5;
  return sd + e0 < pd;
}

export function handleLineFaceClick(e) {
  let hit = pickLineOrFace(e);
  // S516: po Wyciagnij/Follow Me linie i twarz zostaja w 2D, a nowa bryla jest z przodu — jesli bryla jest blizej,
  // nie zaznaczaj starej twarzy/linii, tylko przepusc klik do normalnego picku elementu (bryla zaznaczalna).
  if (hit && store.tool !== 'followme' && (hit.kind === 'line' || hit.kind === 'face') && hit.dist != null) {
    try {
      const meta = pickWithMeta(e);
      const eh = meta && meta.hit;
      if (eh && eh.elId && eh.point) {
        const vv = quadView(e);
        const solidDist = vv && vv.cam && vv.cam.position ? vv.cam.position.distanceTo(eh.point) : null;
        if (preferSolidHit(store.getEl(eh.elId), solidDist, hit.dist)) hit = null;
      }
    } catch (err) {}
  }
  if (hit && hit.kind === 'guide') {
    // S422: linia pomocnicza — zaznaczalna (Shift+klik = wiele), długość w etykiecie i propsach
    pauseOrbit();
    const cur = (store.selectedGuideIds || []).slice();
    if (e.shiftKey) {
      const gi = cur.indexOf(hit.id);
      if (gi >= 0) cur.splice(gi, 1); else cur.push(hit.id);
    } else { cur.length = 0; cur.push(hit.id); }
    store.setSelectedLineIds([]);
    if (store.tool !== 'followme') store.setSelectedFaceId(null); // S479: w Follow Me prowadnica to sciezka, profil (twarz) zostaje
    store.setSelectedGuideIds(cur);
    store.setSelectedId(null); store.setMultiSelect([]);
    linesRefreshAll();
    const gm = selectedMeasurements(store.state, [], cur); // S437: dlugosc zaznaczonych prowadnic w HUD
    showTypedHint(gm.items.length ? (i18nText('lines.selTitle') + ': ' + fmtMm(gm.total)) : '');
    return true;
  }
  if (hit && hit.kind === 'line') {
    pauseOrbit();
    const cur = (store.selectedLineIds || []).slice();
    if (e.shiftKey) {
      const i = cur.indexOf(hit.id);
      if (i >= 0) cur.splice(i, 1); else cur.push(hit.id);
    } else { cur.length = 0; cur.push(hit.id); }
    if (store.tool !== 'followme') store.setSelectedFaceId(null); // S479: w Follow Me profil (twarz) zostaje, linie to sciezka
    if (store.tool === 'followme') store.setSelectedGuideId(null); // sciezka z linii ma pierwszenstwo przed prowadnica
    store.setSelectedGuideIds([]);
    store.setSelectedLineIds(cur);
    store.setSelectedId(null); store.setMultiSelect([]);
    try { updateHandles(); updateDimensions(); } catch (err) {}
    linesRefreshAll();
    if (store.tool !== 'followme') showLineSelectionHud(); // w Follow Me HUD pokazuje profil/sciezke/dlugosc
    return true;
  }
  if (hit && hit.kind === 'face') {
    pauseOrbit();
    store.setSelectedLineIds([]); store.setSelectedGuideIds([]);
    store.setSelectedFaceId(hit.id);
    store.setSelectedId(null); store.setMultiSelect([]);
    try { updateHandles(); updateDimensions(); } catch (err) {}
    linesRefreshAll();
    showTypedHint(''); // S437: twarz nie pokazuje HUD dlugosci zaznaczonej linii
    return true;
  }
  if ((store.selectedLineIds || []).length || store.selectedFaceId || (store.selectedGuideIds || []).length) {
    store.setSelectedLineIds([]); store.setSelectedFaceId(null); store.setSelectedGuideIds([]);
    linesRefreshAll();
    showTypedHint('');
  }
  return false;
}


export function deleteSelectedLines() {
  const ids = (store.selectedLineIds || []).slice();
  if (!ids.length) return 0;
  store.pushUndo(i18nText('lines.undoDelete'));
  linesMod.removeLines(ids);
  linesMod.rebuildFaces();
  store.setSelectedLineIds([]); store.setSelectedFaceId(null);
  linesRefreshAll();
  showTypedHint('');
  return ids.length;
}


// S697: usuwa zaznaczoną twarz (płaszczyznę) — linie zostają; z undo.
export function deleteSelectedFace() {
  const id = store.selectedFaceId;
  if (!id) return 0;
  const s = store.state;
  const face = s && Array.isArray(s.faces) ? s.faces.find((f) => f && f.id === id) : null;
  if (!face) { store.setSelectedFaceId(null); linesRefreshAll(); return 0; }
  store.pushUndo(i18nText('lines.undoDeleteFace'));
  const n = linesMod.deleteFace(id);
  store.setSelectedFaceId(null);
  linesRefreshAll();
  showTypedHint('');
  return n;
}

// S422: usunięcie zaznaczonych linii pomocniczych (prowadnic) — z undo.
export function deleteSelectedGuides() {
  const ids = (store.selectedGuideIds || []).slice();
  if (!ids.length || !store.state || !Array.isArray(store.state.guides)) return 0;
  store.pushUndo(i18nText('lines.undoDeleteGuide'));
  const before = store.state.guides.length;
  store.state.guides = store.state.guides.filter((g) => !g || ids.indexOf(g.id) < 0);
  store.setSelectedGuideIds([]);
  linesRefreshAll();
  return before - store.state.guides.length;
}


// --- Push/Pull: najedź na twarz (podświetlona), kliknij i przeciągnij wzdłuż normalnej albo wpisz grubość + Enter ---
export function ensurePushPullState() {
  if (!S.pushPullState) S.pushPullState = { drag: null, typed: '', hoverFaceId: null, preview: null };
  return S.pushPullState;
}


export function faceById(id) {
  const s = store.state;
  if (!s || !Array.isArray(s.faces) || !id) return null;
  return s.faces.find((f) => f && f.id === id) || null;
}


export function orientedFaceNormal(face) {
  const n = linesMod.faceNormal(face.pts);
  if (Math.abs(n.y) > 0.5 && n.y < 0) return n.clone().negate();
  return n;
}


export function faceCenter(face) {
  const c = new THREE.Vector3();
  face.pts.forEach((p) => c.add(new THREE.Vector3(p.x, p.y, p.z)));
  return c.multiplyScalar(1 / face.pts.length);
}


export function disposePushPreview() {
  if (S.pushPullState && S.pushPullState.preview) {
    const m = S.pushPullState.preview;
    try { threeScene.remove(m); m.geometry.dispose(); m.material.dispose(); } catch (e) {}
    S.pushPullState.preview = null;
  }
  if (S.pushPullState) S.pushPullState.previewKey = '';
}


// S437: budowa bryły podglądu (wydzielona — test runtime sceny/meshy dla trójkąta i trapezu).
export function buildPushPreview(face, thickness) {
  const t = Number(thickness) || 0;
  if (!face || Math.abs(t) < 0.5) return null;
  // S422: pełna bryła podglądu (podstawa dolna/górna + wszystkie ściany boczne, poprawne normalne) —
  // wcześniej ExtrudeGeometry dla trójkąta/trapezu rysowało tylko jedną ścianę.
  const geo = linesMod.facePrismGeometry(face.pts, t);
  if (!geo) return null;
  const mat = new THREE.MeshStandardMaterial({ color: 0x7fbcff, roughness: 0.55, metalness: 0.0, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 935;
  const wrap = new THREE.Group();
  wrap.add(m);
  try {
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x1f4f86, transparent: true, opacity: 0.85 });
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
    edges.renderOrder = 936;
    wrap.add(edges);
  } catch (e) {}
  wrap.userData.isPushPreview = true;
  return wrap;
}


// S437: eksport dla testów runtime (scena + meshe podglądu), bez dotykania globalnej sceny.
export function __pushPreviewForTests(face, thickness) { return buildPushPreview(face, thickness); }


export function setPushPreview(face, thickness) {
  const st = ensurePushPullState();
  disposePushPreview();
  const t = Number(thickness) || 0;
  const key = (face && face.id ? face.id : '') + '|' + Math.round(t * 100) / 100;
  if (!face || Math.abs(t) < 0.5) return;
  const wrap = buildPushPreview(face, t);
  if (!wrap) return;
  threeScene.add(wrap);
  st.preview = wrap;
  st.previewKey = key;
}


// S437: wartość grubości z wpisu z klawiatury (albo domyślna), wspólna dla HUD i podglądu.
export function pushPullTypedValue(st) {
  const typed = st && st.typed;
  return (typed !== '' && typed !== '-') ? (Number(typed) || 0) : linesMod.DEFAULT_EXTRUDE_T;
}


// S423: HUD po włączeniu narzędzia Wyciągnij (P) — podpowiedź: kliknij twarz, wpisz grubość.
export function showPushPullStartHint() {
  if (store.tool !== 'pushpull') return;
  showTypedHint(i18nText('tool.pushpullStart'));
}


export function pushPullHudText(thickness) {
  const st = ensurePushPullState();
  const typed = st.typed;
  const val = typed !== '' && typed !== '-' ? typed : String(Math.round(thickness || 0));
  let out = i18nText('tool.pushHud').replace('{t}', val);
  // S422: informacja o skoku siatki (gdy wpis z klawiatury — bez snapu, pokazujemy wpisaną wartość)
  const g = Number(store.gridSize) || 0;
  if (g > 0 && typed === '') out += ' · ' + i18nText('tool.pushGrid').replace('{g}', String(g));
  return out;
}


export function pushPullThicknessFromEvent(e, drag) {
  const v = quadView(e);
  setPointer(e);
  raycaster.setFromCamera(pointer, v.cam);
  // rzut promienia na oś normalnej przez środek twarzy
  const ray = raycaster.ray;
  const w0 = drag.center.clone();
  const d1 = drag.normal;
  const w = ray.origin.clone().sub(w0);
  const a = ray.direction.dot(ray.direction), b = ray.direction.dot(d1), c = d1.dot(d1);
  const d = ray.direction.dot(w), ee = d1.dot(w);
  const den = a * c - b * b;
  let s = den > 1e-9 ? (b * ee - c * d) / den : 0;
  const tParam = den > 1e-9 ? (a * ee - b * d) / den : ee / c;
  if (s < 0) s = 0;
  const pointOnAxis = w0.clone().addScaledVector(d1, tParam);
  const along = pointOnAxis.clone().sub(w0).dot(d1);
  // S422: grubość przy przeciąganiu skacze do siatki (store.gridSize; 0 = brak siatki). Wpis z klawiatury bez snapu.
  return linesMod.snapThicknessToGrid(along, store.gridSize);
}


export function updatePushPullMove(e) {
  if (store.tool !== 'pushpull') return;
  const st = ensurePushPullState();
  if (st.drag) {
    const t = pushPullThicknessFromEvent(e, st.drag);
    if (t !== st.drag.thickness) { st.drag.thickness = t; st.drag.moved = true; }
    if (st.drag.moved) setPushPreview(st.drag.face, st.drag.typed !== '' && st.drag.typed !== '-' ? Number(st.drag.typed) || 0 : st.drag.thickness);
    showTypedHint(pushPullHudText(st.drag.typed !== '' && st.drag.typed !== '-' ? Number(st.drag.typed) || 0 : st.drag.thickness));
    return;
  }
  // hover na twarz
  const v = quadView(e);
  setPointer(e);
  raycaster.setFromCamera(pointer, v.cam);
  let fid = null;
  try { const m = raycaster.intersectObjects(linesScene.facePickObjects(), false); if (m.length) fid = m[0].object.userData.faceId; } catch (err) {}
  if (fid !== st.hoverFaceId) { st.hoverFaceId = fid; try { linesScene.setHoverFace(fid); } catch (err) {} }
  if (fid) {
    // S437: podgląd bryły także na hover z wpisaną grubością (np. 37 + podgląd przed Enter).
    const val = pushPullTypedValue(st);
    const face = faceById(fid);
    const key = (face && face.id ? face.id : '') + '|' + Math.round(val * 100) / 100;
    if (face && st.previewKey !== key) setPushPreview(face, val);
    showTypedHint(pushPullHudText(val));
  } else if (st.preview && !st.drag) {
    disposePushPreview();
  }
}


export function finishPushPullDrag() {
  const st = S.pushPullState;
  if (!st || !st.drag) return;
  const d = st.drag;
  const typedOk = d.typed !== '' && d.typed !== '-' && Math.abs(Number(d.typed) || 0) > 0.01;
  if (!d.moved && !typedOk) { st.drag = null; disposePushPreview(); showTypedHint(''); resumeOrbit(); return; } // sam klik = tylko zaznaczenie twarzy
  let t = d.thickness;
  if (typedOk) t = Number(d.typed);
  if (!Number.isFinite(t) || Math.abs(t) < 1) t = linesMod.DEFAULT_EXTRUDE_T; // przeciągnięcie bez ruchu → domyślna grubość 18 mm
  const fid = d.faceId;
  st.drag = null;
  disposePushPreview();
  showTypedHint('');
  resumeOrbit();
  commitPushPull(fid, t);
}


export function cancelPushPullDrag() {
  const st = S.pushPullState;
  if (!st) return;
  st.drag = null; st.typed = '';
  disposePushPreview();
  showTypedHint('');
  resumeOrbit();
}


export function commitPushPull(faceId, thickness) {
  const face = faceById(faceId);
  const st = ensurePushPullState();
  st.typed = '';
  st.drag = null;
  disposePushPreview();
  showTypedHint('');
  if (!face) return null;
  store.pushUndo(i18nText('lines.undoExtrude'));
  const el = linesMod.extrudeFace(face, thickness);
  if (!el) return null;
  store.setSelectedLineIds([]); store.setSelectedFaceId(null);
  st.hoverFaceId = null;
  try { linesScene.setHoverFace(null); } catch (e) {}
  store.setSelectedId(el.id); store.setMultiSelect([el.id]); store.setPickedGroup(false);
  store.setTool('move');
  try { if (store.hooks && typeof store.hooks.setTool === 'function') store.hooks.setTool('move'); } catch (e) {} // S423: po wyciągnięciu wróć na Przesuń (płyta zaznaczona)
  try { store.hooks.afterStateChange(); } catch (e) {}
  try { setSelected(el.id); } catch (e) {}
  return el;
}


export function handlePushPullDown(e, v) {
  const st = ensurePushPullState();
  const hit = pickLineOrFace(e);
  if (hit && hit.kind === 'face') {
    const face = faceById(hit.id);
    if (!face) return;
    pauseOrbit();
    store.setSelectedLineIds([]);
    store.setSelectedFaceId(face.id);
    st.typed = '';
    st.drag = { faceId: face.id, face, center: faceCenter(face), normal: orientedFaceNormal(face), thickness: 0, moved: false, typed: '' };
    refreshPropsSafe();
    return;
  }
  // klik w pustkę → odznacz twarz
  if (store.selectedFaceId || st.hoverFaceId) {
    store.setSelectedFaceId(null); st.hoverFaceId = null; st.typed = '';
    try { linesScene.setHoverFace(null); } catch (err) {}
    refreshPropsSafe();
  }
}


export function refreshPropsSafe() { if (store.hooks && store.hooks.refreshProps) { try { store.hooks.refreshProps(); } catch (e) {} } }


// S479: Follow Me — narzedzie w Meblu: zaznacz profil (twarz z linii) + sciezke (prowadnica lub proste linie),
// wpisz dlugosc (dla prowadnicy; domyslnie 600 mm) i Enter. Esc czysci wpisana dlugosc.
export function cancelFollowMe() {
  followMeTyped = '';
  if (store.tool === 'followme') showTypedHint('');
}

export function showFollowMeHud(extra) {
  const n = parseFloat(String(followMeTyped).replace(',', '.'));
  const len = Number.isFinite(n) && n > 0 ? n : followMe.FOLLOWME_DEFAULT_LEN;
  let msg = i18nText('followme.hud').replace('{l}', String(Math.round(len)));
  if (extra) msg = extra + ' · ' + msg;
  showTypedHint(msg);
}

export function executeFollowMeFromTool() {
  const n = parseFloat(String(followMeTyped).replace(',', '.'));
  const typedLen = Number.isFinite(n) && n > 0 ? n : undefined;
  const res = followMe.runFollowMe({ length: typedLen, defaultLength: followMe.FOLLOWME_DEFAULT_LEN });
  if (!res.ok) { showTypedHint(followMe.followMeResultText(res)); return res; }
  followMeTyped = '';
  store.setSelectedLineIds([]); store.setSelectedFaceId(null); store.setSelectedGuideIds([]); store.setSelectedGuideId(null);
  store.setSelectedId(res.element.id); store.setMultiSelect([res.element.id]); store.setPickedGroup(false);
  try { linesMod.rebuildFaces(); } catch (e) {}
  linesRefreshAll();
  try { if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange(); } catch (e) {}
  try { store.setTool('move'); if (store.hooks && typeof store.hooks.setTool === 'function') store.hooks.setTool('move'); } catch (e) {}
  try { setSelected(res.element.id); } catch (e) {}
  showTypedHint(followMe.followMeResultText(res));
  return res;
}

export function onLinesKey(e) {
  const tag = e.target && e.target.tagName ? String(e.target.tagName).toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) return;
  // S697: Ctrl+X usuwa zaznaczoną twarz (i linie/prowadnice) jak Delete — z undo.
  if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key || '').toLowerCase() === 'x' && !S.lineChain) {
    const nL = (store.selectedLineIds || []).length, nG = (store.selectedGuideIds || []).length, oneG = !!store.selectedGuideId, fid = store.selectedFaceId;
    if (fid || nL || nG || oneG) {
      e.preventDefault(); if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      if (fid) deleteSelectedFace();
      if (nL) deleteSelectedLines();
      if (nG) deleteSelectedGuides(); else if (oneG) deleteSelectedGuide();
      return;
    }
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  // narzędzie Linia: strzałki blokują oś (→X, ←Z, ↑Y pion), cyfry = wpisanie długości odcinka, Enter dodaje odcinek, Esc kończy
  if (store.tool === 'line' && S.lineChain) {
    const swallow = () => { e.preventDefault(); if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation(); };
    const key = e.key || '', code = e.code || '';
    const ax = key === 'ArrowRight' ? 'x' : (key === 'ArrowLeft' ? 'z' : (key === 'ArrowUp' ? 'y' : (key === 'ArrowDown' ? '' : null)));
    if (ax != null) {
      swallow();
      S.lineChain.axis = (ax && S.lineChain.axis !== ax) ? ax : null;
      // S465: surowy kierunek kursora zostaje przycięty do wybranej osi (potem wpisana długość idzie dokładnie po osi)
      const base = S.lineChain.hoverRaw || S.lineChain.hover || S.lineChain.last;
      S.lineChain.hoverRaw = S.lineChain.axis ? linesMod.constrainToAxis(base, S.lineChain.last, S.lineChain.axis) : base;
      refreshLineTypedPreview();
      return;
    }
    if (/^[0-9]$/.test(key) || /^(Digit|Numpad)[0-9]$/.test(code)) { // S465: wpisywanie długości (liczba + Enter)
      swallow();
      const dk = /^[0-9]$/.test(key) ? key : code.slice(-1);
      S.lineChain.typed = (S.lineChain.typed || '') + dk;
      refreshLineTypedPreview();
      return;
    }
    if (key === '.' || key === ',' || code === 'Period' || code === 'NumpadDecimal') {
      swallow();
      const t = S.lineChain.typed || '';
      if (t.indexOf('.') < 0 && t.indexOf(',') < 0) { S.lineChain.typed = t + '.'; refreshLineTypedPreview(); }
      return;
    }
    if (key === 'Backspace' || code === 'Backspace') {
      swallow();
      if (S.lineChain.typed) { S.lineChain.typed = S.lineChain.typed.slice(0, -1); refreshLineTypedPreview(); }
      return;
    }
    if (key === 'Escape' || code === 'Escape') { swallow(); endLineChain(); return; }
    if (key === 'Enter' || code === 'Enter' || code === 'NumpadEnter') {
      swallow();
      const typedLen = linesMod.parseLineLength(S.lineChain.typed);
      if (typedLen > 0) {
        const base = S.lineChain.hoverRaw || S.lineChain.hover || S.lineChain.last;
        const target = linesMod.lineTargetAtLength(S.lineChain.last, base, S.lineChain.axis, typedLen);
        if (target) addLineSegmentTo(target);
      } else {
        endLineChain();
      }
      return;
    }
  }
  // S479: Follow Me — cyfry = dlugosc (dla prowadnicy), Enter = wykonaj, Esc = wyczysc wpis
  if (store.tool === 'followme') {
    const swallowKey = () => { e.preventDefault(); if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation(); };
    const k0 = e.key || '', c0 = e.code || '';
    if (/^[0-9]$/.test(k0) || /^(Digit|Numpad)[0-9]$/.test(c0)) {
      swallowKey();
      const dk = /^[0-9]$/.test(k0) ? k0 : c0.slice(-1);
      followMeTyped = String(followMeTyped || '') + dk;
      showFollowMeHud();
      return;
    }
    if (k0 === '.' || k0 === ',' || c0 === 'Period' || c0 === 'NumpadDecimal') {
      swallowKey();
      if (!/[.,]/.test(String(followMeTyped || ''))) { followMeTyped = String(followMeTyped || '') + '.'; showFollowMeHud(); }
      return;
    }
    if (k0 === 'Backspace' || c0 === 'Backspace') {
      swallowKey();
      followMeTyped = String(followMeTyped || '').slice(0, -1);
      showFollowMeHud();
      return;
    }
    if (k0 === 'Enter' || c0 === 'Enter' || c0 === 'NumpadEnter') { swallowKey(); executeFollowMeFromTool(); return; }
    if (k0 === 'Escape' || c0 === 'Escape') { swallowKey(); cancelFollowMe(); return; }
  }
  // Push/Pull: wpisywanie grubości + Enter (na najechanej/zaznaczonej twarzy) lub w trakcie przeciągania
  if (store.tool === 'pushpull') {
    const st = ensurePushPullState();
    const target = st.drag ? st.drag : st;
    // S437: klawisze obslugiwane przez Wyciagnij nie moga odpalac skrotow trybow (1-4) ani narzedzi w app.js.
    const swallowKey = () => { e.preventDefault(); if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation(); };
    if (e.key === 'Escape') { swallowKey(); if (st.drag) cancelPushPullDrag(); else { store.setSelectedFaceId(null); st.hoverFaceId = null; st.typed = ''; disposePushPreview(); try { linesScene.setHoverFace(null); } catch (err) {} refreshPropsSafe(); } return; }
    if (/^[0-9]$/.test(e.key)) { swallowKey(); target.typed = (target.typed || '') + e.key; updatePushPullHudAfterTyping(); return; }
    if (e.key === '-' && !(target.typed || '')) { swallowKey(); target.typed = '-'; updatePushPullHudAfterTyping(); return; }
    if (e.key === 'Backspace') { swallowKey(); target.typed = (target.typed || '').slice(0, -1); updatePushPullHudAfterTyping(); return; }
    if (e.key === 'Enter') {
      swallowKey();
      if (st.drag) { finishPushPullDrag(); return; }
      const fid = st.hoverFaceId || store.selectedFaceId;
      if (fid) {
        const typedT = Number(st.typed);
        commitPushPull(fid, (st.typed !== '' && st.typed !== '-' && Number.isFinite(typedT) && Math.abs(typedT) > 0.01) ? typedT : linesMod.DEFAULT_EXTRUDE_T);
      }
      return;
    }
  }
  // Delete/Backspace — usuń zaznaczone linie (krawędzie) i linie pomocnicze
  if ((e.key === 'Delete' || e.key === 'Backspace') && !S.lineChain) {
    const nL = (store.selectedLineIds || []).length, nG = (store.selectedGuideIds || []).length;
    const oneGuide = !!store.selectedGuideId; // S427: linia pomocnicza zaznaczona kliknięciem w trybie Przesuń
    if (nL || nG || oneGuide) {
      e.preventDefault();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      if (nL) deleteSelectedLines();
      if (nG) deleteSelectedGuides(); else if (oneGuide) deleteSelectedGuide();
      return;
    }
    if (store.selectedFaceId && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation(); deleteSelectedFace(); return; } // S697: Delete/Backspace usuwa twarz (linie zostają)
  }
  if (e.key === 'Escape' && !S.lineChain && !(S.pushPullState && S.pushPullState.drag)) {
    if ((store.selectedLineIds || []).length || store.selectedFaceId || (store.selectedGuideIds || []).length || store.selectedGuideId) { store.setSelectedLineIds([]); store.setSelectedFaceId(null); store.setSelectedGuideIds([]); if (store.selectedGuideId) clearGuideSelection(); try { linesScene.setHoverFace(null); } catch (err) {} linesRefreshAll(); }
  }
}


export function updatePushPullHudAfterTyping() {
  const st = ensurePushPullState();
  if (st.drag) {
    const typed = st.drag.typed !== '' && st.drag.typed !== '-' ? Number(st.drag.typed) || 0 : st.drag.thickness;
    setPushPreview(st.drag.face, typed);
    showTypedHint(pushPullHudText(typed));
  } else {
    const val = pushPullTypedValue(st);
    const fid = st.hoverFaceId || store.selectedFaceId;
    const face = fid ? faceById(fid) : null;
    if (face) setPushPreview(face, val); else disposePushPreview();
    showTypedHint(pushPullHudText(val));
  }
}


// Do testów / integracji: programowe wstawienie linii + przeliczenie twarzy.
export function addProjectLine(a, b) {
  linesMod.ensureLineData(store.state);
  const ln = linesMod.addLine(a, b);
  if (ln) linesMod.rebuildFaces();
  linesRefreshAll();
  return ln;
}
