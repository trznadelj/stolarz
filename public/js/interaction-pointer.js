// S440: wyciete z public/js/interaction.js — modul pointer (bez zmian logiki; wspolny stan w S).
import * as THREE from 'three';
import * as store from './store.js';
import { raycaster, pointer, elementGroups, raycasterMeshes, connectionMeshes, panelMeshes, camera, controls, buildScene, applyHighlight, setSelected, updateDimensions, handleMeshes, updateHandles, showDragArrow, hideDragArrow, isQuadView, getQuadCamera, showFaceHighlight, hideFaceHighlight, pickOpening, isWalking, toggleOpening, setHoverElement, toggleLamp, toggleCurtain, toggleCeilingLights, toggleLightsNearSwitch, pokeCat, isLampElement, isCurtainElement, isSwitchElement, isCatElement, markShadowsDirty, elementWorldBox, positionElementGroup, invalidate, scene as threeScene } from './scene.js';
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
import { membersForScope, kitchenRunMembersOf, kitchenRunIdOf, nextClickScope, defaultScopeFor, clickLevelFor } from './selection-hierarchy.js'; // S693: zaznaczanie hierarchiczne kuchnia -> szafka -> element
import * as linesMod from './lines.js';
import * as linesScene from './lines-scene.js'; // S419: linie (krawedzie) i plaszczyzny (twarze) + push/pull
import * as guidesScene from './guides-scene.js'; // S422: zaznaczanie linii pomocniczych (dlugosc/etykieta)
import { resolveCountertopSegment, selectCountertopSegment, selectCountertopWhole } from './blat-selection.js';
import { pickGuideAtScreen, GUIDE_PICK_TOL_PX } from './guide-picking.js'; // S424: trafianie w linie pomocnicze
import { selectedMeasurements, fmtMm, guideMeasure } from './line-labels.js'; // S437: dlugosc zaznaczonej linii w HUD
import { setGuideHighlight, guidesSceneVisible } from './guides-scene.js'; // S424: podswietlenie linii
import { S } from './interaction-core.js';
import { applyMoveDistance, cancelPendingClick, clearGizmoHover, clearMoveHover, clearRotateHover, collectSnapPoints, dragMembers, dragPlane, finishMoveDrag, handleMoveDrag, handleRotateMove, hideGizmoBubble, hideSnapIndicator, isDblclickTarget, isEffectivelyVisible, pauseOrbit, pick, pickConnection, pickGizmoHandle, pickHandle, pickMoveHandle, pickRotateHandle, pickWithMeta, planeBasisFor, quadView, resolvePlaneSnap, restoreSelection, resumeOrbit, selectScope, setPointer, showTypedHint, startGizmoStretch, startMoveDrag, startRotateDrag, updateGizmoBubble, updateGizmoHover, updateMoveHover, updateRotateHover, updateSnapIndicator, worldPerPixel } from './interaction-core.js';
import { resolveSnap } from './snap-core.js'; // S472: prowadnica > magnes > siatka w jednym wyniku
import { cancelGuide, cancelOffset, clearGuideSelection, commitGuide, handleOffsetPointerDown, pickGuideAtEvent, selectGuide, setGuideHover, startGuideSession, updateGuideHover, updateGuideHoverPick, updateGuidePointer, updateOffsetPointer } from './interaction-guide.js';
import { finishPushPullDrag, handleLineFaceClick, handleLineToolDown, handlePushPullDown, showFollowMeHud, updateLineToolMove, updatePushPullMove } from './interaction-lines.js';
import { clearMeasure, clearMeasureVisual, ensureMeasureHover, measurePointFromHit, showAngleArm, showAngleVisual, showMeasureStart, showMeasureVisual, updateMeasureHud } from './interaction-measure.js';
import { addPolyPointFromEvent, cancelPencil, closePolygonSession, ensurePencilModeLoaded, ensurePencilPreview, finishPencil, gridSnapPoint, panelLocalQuat, pencilDragAxis, polyUvFromWorld, resolveEmptyPencilStart, startEmptyPencilSession, startExtrudePhase, updatePencilHud, updatePencilIdleHover, updatePencilPreview } from './interaction-pencil.js';
import { snapRectUV, snapRectCornerMove, rectTolPx, RECT_GRID_MM, rectCorners, snapLineToAxis, LINE_AXIS_TOL_DEG_DESKTOP, LINE_AXIS_TOL_DEG_TOUCH } from './draw-ux.js'; // S577: pewny snap prostokata i osie Linii
import { openMoveDistanceInput } from './move-numeric.js'; // S581: tap w strzalke → liczbowe wpisanie dystansu (num-sheet)

const invalidateFrame = () => { try { if (typeof invalidate === 'function') invalidate(); } catch (e) {} }; // S665: bezpieczne unieważnienie klatki bramki renderu (harnessy testów bez scene.js)
// S577: wspolrzedne (u,v) kandydatow wzgledem origin — do wyrownania prostokata do krawedzi innych plyt.
function pencilCandUV(p, origin) {
  const o0 = origin || p.start;
  const cu = [], cv = [];
  (p.cands || []).forEach((c) => { const d = c.clone().sub(o0); cu.push(d.dot(p.u)); cv.push(d.dot(p.v)); });
  return { u: cu, v: cv };
}

// S577: ktory uchwyt rogu jest pod palcem/kursorem (-1 = zaden). Uchwyty 44 px na telefonie → promien 28 px.
function pencilHandleHit(e) {
  const p = S.pencil;
  if (!p || !Array.isArray(p.handleScreen) || !p.handleScreen.length) return -1;
  const r = (e && e.pointerType === 'touch') || (p && p.touch) ? 28 : 18;
  let best = -1, bd = r + 0.001;
  p.handleScreen.forEach((h, i) => {
    if (!h) return;
    const d = Math.hypot((e.clientX || 0) - h.x, (e.clientY || 0) - h.y);
    if (d <= bd) { bd = d; best = i; }
  });
  return best;
}

// S577: przeciaganie rogu w fazie dopasowania — staly rog + kursor, snap krawedzi/siatki, nowy prostokat.
export function updatePencilCornerDrag(e) {
  const p = S.pencil;
  if (!p || !p.cornerDrag) return;
  setPointer(e);
  raycaster.setFromCamera(pointer, p.cam);
  const raw = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(p.plane, raw)) return;
  const wpp = worldPerPixel(p.cam, raw);
  const touch = e.pointerType === 'touch' || p.touch;
  const ro = p.rectOrigin || p.start;
  const snapRes = resolvePlaneSnap(raw, p.plane, p.normal, p.cands, wpp * (touch ? 24 : 12));
  let pu, pv, kind = snapRes.snapped ? (snapRes.kind || 'corner') : null;
  if (snapRes.snapped) {
    const relS = snapRes.point.clone().sub(ro);
    pu = relS.dot(p.u); pv = relS.dot(p.v);
  } else {
    const rawRel = raw.clone().sub(ro);
    const uvs = pencilCandUV(p, ro);
    const sn = snapRectCornerMove({ fixedU: p.cornerDrag.fixedU, fixedV: p.cornerDrag.fixedV, pu: rawRel.dot(p.u), pv: rawRel.dot(p.v), candU: uvs.u, candV: uvs.v, tolMm: wpp * rectTolPx(touch), gridStep: RECT_GRID_MM });
    pu = sn.umin; pv = sn.vmin;
    const umax = sn.umax, vmax = sn.vmax;
    p.start.copy(ro).addScaledVector(p.u, sn.umin).addScaledVector(p.v, sn.vmin);
    p.end.copy(ro).addScaledVector(p.u, umax).addScaledVector(p.v, vmax);
    p.snapped = !!sn.kind; p.snapKind = sn.kind;
    if (sn.kind) updateSnapIndicator(sn.kind === 'edge' ? 'line' : (sn.kind === 'grid' ? 'grid' : ''), sn.kind);
    updatePencilPreview();
    return;
  }
  // snap do naroznika/prowadnicy: prostokat z rogu stalego i punktu snapu
  const fixed = { u: p.cornerDrag.fixedU, v: p.cornerDrag.fixedV };
  const umin = Math.min(fixed.u, pu), umax = Math.max(fixed.u, pu);
  const vmin = Math.min(fixed.v, pv), vmax = Math.max(fixed.v, pv);
  p.start.copy(ro).addScaledVector(p.u, umin).addScaledVector(p.v, vmin);
  p.end.copy(ro).addScaledVector(p.u, umax).addScaledVector(p.v, vmax);
  p.snapped = true; p.snapKind = kind;
  updatePencilPreview();
}

// S693: zaznaczenie z drabinki kuchnia -> szafka -> element (albo grupa -> element); ustawia poziom, multiSelect i selectedId.
function applyClickSelection(el) {
  if (!el) return 'element';
  const elements = store.state.elements || [], groups = store.state.groups || [];
  const cur = store.getEl(store.selectedId);
  const scope = nextClickScope(el, cur, elements, groups, store.selectionScope);
  const members = membersForScope(el, elements, groups, scope);
  store.setSelectedSegment(null);
  store.setPickedGroup(scope !== 'element');
  store.setSelectionScope(scope); // S693: kolejność: pickedGroup potem jawny poziom (kuchnia/grupa/element)
  store.setMultiSelect(scope === 'element' ? [el.id] : members.map((m) => m.id));
  setSelected(el.id);
  return scope;
}

export function onPointerDown(e) {
  invalidateFrame(); // S665: klik/start przeciągania unieważnia klatkę bramki renderu
  if (typeof isWalking === 'function' && isWalking()) return; // S250: w trybie chodzenia canvas sluzy do rozgladania (scene.js), nie do zaznaczania
  if (e.target !== store.$('canvas') || e.button !== 0) return;
  cancelPendingClick(); // S229: nowy klik anuluje odroczone zaznaczenie poprzedniego
  const v = quadView(e);
  if (store.tool !== 'measure' && S.measure) clearMeasure();
  hideSnapGuide();
  if (store.tool !== 'guide' && S.guideSession) cancelGuide();
  if (store.tool !== 'offset' && S.offsetSession) cancelOffset();
  if (store.tool === 'measure' && S.pencil) cancelPencil(); // S341: przejście na Metr kończy sesję Ołówka
  // S359: Offset obrysu płyty - klik zatwierdza bieżący offset albo wybiera płytę pod kursorem.
  if (store.tool === 'offset') { handleOffsetPointerDown(e, v); return; }
  // S357: Ołówek — wielokąt: każde kliknięcie dodaje wierzchołek (klik w pierwszy punkt / Enter / dwuklik zamyka).
  if (store.tool === 'pencil' && S.pencil && S.pencil.phase === 'poly') { addPolyPointFromEvent(e); return; }
  // S341: Ołówek w fazie push/pull (po narysowaniu prostokąta) - LPM startuje przeciąganie grubości w głąb.
  if (store.tool === 'pencil' && S.pencil && S.pencil.phase === 'extrude') {
    S.pencil.drag = { startX: e.clientX, startY: e.clientY, startThickness: S.pencil.thickness, moved: false, axis: pencilDragAxis(S.pencil) };
    return;
  }
  hideMagnetGuide();
  // Narzędzie Metr: pierwszy klik = punkt A, drugi = punkt B, trzeci = nowy pomiar
  if (store.tool === 'measure') {
    updateMeasureHud();
    setPointer(e);
    raycaster.setFromCamera(pointer, v.cam);
    const hits = raycaster.intersectObjects(raycasterMeshes, false);
    let pt = null, elId = null;
    const h0 = hits.find((x) => isEffectivelyVisible(x.object));
    if (h0) {
      pauseOrbit(); // na obiekcie: bez przesuwania kamery (LPM = pan tylko na pustym tle)
      pt = h0.point.clone();
      elId = h0.object.userData.elId || null;
    } else {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const p0 = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(plane, p0)) pt = p0;
    }
    if (!pt) return;
    pt = measurePointFromHit(pt, elId, v.cam).pt;
    if (S.measureMode === 'angle') {
      // S356: kątomierz — klik 1: wierzchołek, klik 2: pierwsze ramię, klik 3: drugie ramię (kąt w °).
      if (!S.measure || S.measure.mode !== 'angle' || S.measure.b) {
        S.measure = { mode: 'angle', v: pt, a: null, b: null };
        clearMeasureVisual(); showMeasureStart(pt);
      } else if (!S.measure.a) {
        S.measure.a = pt;
        showAngleArm(S.measure.v, S.measure.a);
      } else {
        S.measure.b = pt;
        showAngleVisual(S.measure.v, S.measure.a, S.measure.b, v.cam);
      }
      updateMeasureHud();
      return;
    }
    if (!S.measure || S.measure.mode !== 'dist' || S.measure.b) { S.measure = { mode: 'dist', a: pt, b: null }; clearMeasureVisual(); showMeasureStart(pt); }
    else { S.measure.b = pt; showMeasureVisual(S.measure.a, S.measure.b, v.cam); }
    updateMeasureHud();
    return;
  }
  // S479: Follow Me — klik w prowadnice wybiera sciezke, klik w twarz/linie wybiera profil/sciezke (twarz zostaje).
  if (store.tool === 'followme') {
    if (v.view !== 'persp') return;
    const gh = pickGuideAtEvent(e);
    if (gh) { pauseOrbit(); store.setSelectedLineIds([]); selectGuide(gh.id); showFollowMeHud(); return; }
    if (handleLineFaceClick(e)) { showFollowMeHud(); return; }
    showFollowMeHud();
    return;
  }
  // S340: uchwyty gizmo zaznaczonej płyty mają pierwszeństwo (raycast po uchwytach, potem otwory/płyta).
  // S577: na telefonie nie ma hovera — drugi tap w narzedziu Prowadnica ustawia cel w miejscu tapniecia, zanim zatwierdzi
  if (store.tool === 'guide' && S.guideSession && e.pointerType === 'touch') updateGuidePointer(e);
  if (store.tool === 'guide') {
    if (!S.guideSession) {
      const gh = pickGuideAtEvent(e);
      if (gh) { pauseOrbit(); selectGuide(gh.id); return; }
    }
    if (S.guideSession) { commitGuide(); return; }
    if (store.selectedGuideId) clearGuideSelection();
    startGuideSession(e, v);
    return;
  }
  // S419: narzędzie Linia (klik–klik łańcuch krawędzi) i Push/Pull (wyciąganie twarzy)
  if (store.tool === 'line' && v.view === 'persp') { handleLineToolDown(e, v); return; }
  if (store.tool === 'pushpull') { handlePushPullDown(e, v); return; }
  // S356: narzędzie Obróć — przeciągnięcie po pierścieniu obraca element/grupę; bez trafienia w pierścień zwykłe zaznaczanie.
  if (store.tool === 'rotate' && v.view === 'persp') {
    const rr = pickRotateHandle(e);
    if (rr && startRotateDrag(e, rr, v.cam)) return;
  }
  if (v.view === 'persp') {
    // S463: uchwyty resize-gizmo (krawedzie/grubosc) maja priorytet nad strzalkami przesuwania.
    const gz = pickGizmoHandle(e);
    if (gz && startGizmoStretch(e, gz)) return;
    const mv = pickMoveHandle(e);
    if (mv && startMoveDrag(e, mv, v.cam)) return;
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
      else if (lel && isSwitchElement(lel)) { pauseOrbit(); toggleLightsNearSwitch(lel.id, (lel.appliance === 'wall-switch' || lel.appliance === 'socket-switch') ? 3000 : 4000); /* S407: przelacznik przy drzwiach gasi tez kinkiety w pokoju */ }
      else if (lel && isCatElement(lel)) { pauseOrbit(); pokeCat(lel.id); }
      // S318: w Prezentacji pojedynczy klik w skrzydlo/szuflade otwiera i zamyka (drzwi w Mieszkaniu/Pokoju).
      else if (lel && (lel.type === 'door' || lel.type === 'drawer')) { pauseOrbit(); lel.open = lel.open ? 0 : 1; store.hooks.refreshProps(); }
    }
    return;
  }
  if (store.tool === 'move') { // S424: klik w linie pomocnicza zaznacza ja (zamiast elementu pod spodem)
    const gh = pickGuideAtEvent(e);
    if (gh) { pauseOrbit(); selectGuide(gh.id); return; }
    if (store.selectedGuideId) clearGuideSelection();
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
      S.stretch = {
        elId: el.id,
        localCorner: { x: handle.userData.corner.x, y: handle.userData.corner.y, z: handle.userData.corner.z },
        q: handle.userData.quat || new THREE.Quaternion(),
        origX: el.transform.x, origY: el.transform.y, origZ: el.transform.z,
        origDims: { width: el.width, height: el.height, thickness: el.thickness, depth: el.depth },
        startX: p.x, startZ: p.z, startScreenY: e.clientY,
        startClientX: e.clientX, startClientY: e.clientY,
        moved: false, pushed: false
      };
    }
    return;
  }
  if (store.tool === 'pencil') {
    // S577: faza dopasowania — przeciaganie rogow (duze uchwyty) zamiast nowego rysunku; klik poza uchwytem = orbita/pan
    if (S.pencil && S.pencil.phase === 'adjust') {
      const hi = pencilHandleHit(e);
      if (hi >= 0) {
        pauseOrbit();
        const p0 = S.pencil;
        if (!p0.rectOrigin) p0.rectOrigin = p0.start.clone();
        const ro = p0.rectOrigin;
        const c0 = { u: p0.start.clone().sub(ro).dot(p0.u), v: p0.start.clone().sub(ro).dot(p0.v) };
        const c3 = { u: p0.end.clone().sub(ro).dot(p0.u), v: p0.end.clone().sub(ro).dot(p0.v) };
        const corners = [c0, { u: c3.u, v: c0.v }, { u: c0.u, v: c3.v }, c3];
        const fixed = corners[3 - hi] || { u: 0, v: 0 };
        p0.cornerDrag = { index: hi, fixedU: fixed.u, fixedV: fixed.v };
        return;
      }
      return;
    }
    setPointer(e);
    const cam = v.cam;
    S.pencilHoverHint = null; // S376: podpowiedź hover nie może zostać po starcie sesji
    raycaster.setFromCamera(pointer, cam);
    const hits = raycaster.intersectObjects(panelMeshes, false);
    const h = hits.find((x) => isEffectivelyVisible(x.object) && x.face);
    if (!h) {
      // S376: Ołówek działa też poza płytami — start na prowadnicy/przecięciu w 3D albo na płaszczyźnie z HUD.
      ensurePencilModeLoaded();
      if (S.pencilMode === 'poly' && S.pencilTarget === 'cut') { S.pencilNotice = 'pencil.err.cutNoPanel'; updatePencilHud(0, 0); return; }
      const empty = resolveEmptyPencilStart(cam);
      if (empty) startEmptyPencilSession(v, empty);
      if (S.pencil) S.pencil.touch = e.pointerType === 'touch';
      return;
    }
    const normal = h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, h.point);
    const basis = planeBasisFor(normal);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(basis.u, basis.v, normal));
    const cands = collectSnapPoints();
    const wpp = worldPerPixel(cam, h.point);
    // S362: start rysunku łapie narożnik / prowadnicę / przecięcie prowadnic (z rzutowaniem na płaszczyznę).
    const snapStart = resolvePlaneSnap(h.point, plane, normal, cands, wpp * 12);
    ensurePencilModeLoaded();
    // S360: tryb Wytnij — rysujemy na licu zaznaczonej płyty (prostokątnej lub poly); cięcie na wylot, bez Push/Pull.
    let cutTarget = null, cutOutline = null;
    if (S.pencilMode === 'poly' && S.pencilTarget === 'cut') {
      const sel = store.getEl(store.selectedId);
      if (!sel || sel.type !== 'panel') { S.pencilNotice = 'pencil.err.cutNoPanel'; updatePencilHud(0, 0); return; }
      if (sel.soft === 'pillow') { S.pencilNotice = 'pencil.err.cutSoft'; updatePencilHud(0, 0); return; }
      const hitElId = (h.object && h.object.userData && h.object.userData.elId) || null;
      if (hitElId !== sel.id) { S.pencilNotice = 'pencil.err.cutNotOnPanel'; updatePencilHud(0, 0); return; }
      const localN = normal.clone().applyQuaternion(panelLocalQuat(sel).invert());
      if (Math.abs(localN.z) < 0.9) { S.pencilNotice = 'pencil.err.cutFace'; updatePencilHud(0, 0); return; }
      cutTarget = sel;
      cutOutline = panelOutlinePoints(sel);
    }
    const start = cutTarget ? h.point.clone() : snapStart.point.clone();
    const snapped = cutTarget ? false : snapStart.snapped;
    // S357: tryb wielokąta — pierwszy klik ustawia punkt startowy (origin), kolejne kliknięcia dodają wierzchołki.
    if (S.pencilMode === 'poly') {
      S.pencil = { cam, plane, normal, u: basis.u, v: basis.v, q, origin: start.clone(), points: [[0, 0]], start: start.clone(), end: start.clone(), cands, snapped: !!snapped, thickness: loadLastThickness(), phase: 'poly', typed: '', drag: null, poly: true, error: null, hoverUv: null, closeReady: false, polyData: null, cut: !!cutTarget, targetId: cutTarget ? cutTarget.id : null, outline: cutOutline, cursorUv: null, typedPlaced: null };
      S.pencil.snapKind = cutTarget ? null : snapStart.kind; // S362: rodzaj snapu startu (narożnik / prowadnica / przecięcie)
      S.pencilNotice = null;
      pauseOrbit();
      ensurePencilPreview();
      updatePencilPreview();
      return;
    }
    // S341: faza 'rect' (prostokąt + wymiary W×H na żywo), po puszczeniu faza 'extrude' (push/pull grubości).
    S.pencil = { cam, plane, normal, u: basis.u, v: basis.v, q, start, end: start.clone(), cands, snapped: !!snapped, thickness: loadLastThickness(), phase: 'rect', typed: '', drag: null };
    S.pencil.snapKind = snapStart.kind; // S362: rodzaj snapu startu (narożnik / prowadnica / przecięcie)
    S.pencil.touch = e.pointerType === 'touch'; // S577: wieksza tolerancja snapu i wieksze uchwyty na dotyku
    pauseOrbit();
    ensurePencilPreview();
    updatePencilPreview();
    return;
  }
  // S419: klik w linię (krawędź) lub twarz (płaszczyznę) — zaznaczenie obiektu (Shift+klik = multi linii).
  if (store.workMode !== 'presentation' && ['move', 'resize', 'rotate', 'guide', 'offset'].indexOf(store.tool) >= 0) { if (handleLineFaceClick(e)) return; }
  let hit = null, pickBlocked = false;
  if (e.altKey) {
    hit = pickConnection(e);
    if (!hit) { const r = pickWithMeta(e); hit = r.hit; pickBlocked = r.blocked; }
  } else {
    const r = pickWithMeta(e); hit = r.hit; pickBlocked = r.blocked;
  }
  // S252: klik w niewidoczny mebel (np. izolacja AR) nie zmienia zaznaczenia — nie odznaczaj aktywnego.
  if (!hit && pickBlocked && store.workMode === 'construction') return;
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
      S.stretch = {
        elId: el.id,
        localCorner: { x: faceAxis === 'x' ? faceSign * half : 0, y: faceAxis === 'y' ? faceSign * half : 0, z: faceAxis === 'z' ? faceSign * half : 0 },
        q,
        faceAxis,
        faceNormalWorld: axes[faceAxis].clone().multiplyScalar(faceSign),
        faceSign,
        origX: el.transform.x, origY: el.transform.y, origZ: el.transform.z,
        origDims: { width: el.width, height: el.height, thickness: el.thickness, depth: el.depth },
        startX: p.x, startZ: p.z, startScreenY: e.clientY,
        startClientX: e.clientX, startClientY: e.clientY,
        moved: false, pushed: false
      };
      pauseOrbit();
    }
    return;
  }
  if (store.tool === 'rotate') {
    // S356: w narzędziu Obróć klik tylko zaznacza (nie przesuwa elementu); obrót = przeciągnięcie pierścienia.
    if (target) {
      applyClickSelection(store.getEl(target)); // S693: drabinka kuchnia -> szafka -> element także w narzędziu Obróć
      if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
    } else {
      store.setMultiSelect([]);
      store.setPickedGroup(false);
      store.setSelectionScope('element');
      setSelected(null);
    }
    updateDimensions();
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
  S.drag = { elId: target, members: mapped, scope, ctrl: e.ctrlKey || e.metaKey, typed: '', typedApplied: false, lastDelta: null, verticalY: false, hitSeg: (hit && hit.seg != null) ? hit.seg : null, hitPoint: (hit && hit.point) ? { x: hit.point.x, y: hit.point.y, z: hit.point.z } : null, cam: v.cam, view: v.view, planeNormal: dp.normal, planeOffset: dp.offset, axes: dp.axes, startA1: p[dp.axes[0]], startA2: p[dp.axes[1]], startScreenY: e.clientY, startClientX: e.clientX, startClientY: e.clientY, moved: false, pushed: false, asmOrigin, startColliding, startBox, roomSnap: null, autoBox0: autoBoxOk ? autoBox0 : null, autoCandidates, autoTop: autoBoxOk ? autoBox0.min.y : 0, lastGood: new Map(mapped.map((m) => [m.id, { x: m.origX, y: m.origY, z: m.origZ }])) };
  if (target) {
    S.drag.collision = dragCollisionBases();
    S.drag._draggedIds = new Set(S.drag.members.map((m) => m.id));
    S.drag.collision.forEach((c) => { c.dragged = S.drag._draggedIds.has(c.id); });
    S.drag.magnet = null;
    S.drag.guideBox0 = null; // S361: bryła dla magnesu do prowadnic
    const snapMembers = S.drag.members.filter((m) => isSnapSolid(store.getEl(m.id)));
    if (store.snapEnabled && snapMembers.length) {
      const box0 = memberBodyBox(snapMembers.map((m) => m.id));
      S.drag.guideBox0 = box0;
      const draggedIds = new Set(S.drag.members.map((m) => m.id));
      const targets = box0 ? collectSnapTargets(store.state.elements, draggedIds, (id) => elementWorldBox(id)) : [];
      if (targets.length) S.drag.magnet = { box0, targets, prev: null };
    }
    pauseOrbit();
  }
}


export function localAxisVec(axis, q) {
  const v = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
  return v.applyQuaternion(q);
}


export function worldUnitsPerPixel(cam, objPos) {
  const h = Math.max(1, store.$('canvas').clientHeight);
  if (cam && cam.isPerspectiveCamera) {
    const dist = cam.position.distanceTo(objPos);
    return (2 * dist * Math.tan((cam.fov * Math.PI) / 360)) / h;
  }
  if (cam && cam.isOrthographicCamera) return ((cam.top - cam.bottom) / (cam.zoom || 1)) / h;
  return 0;
}


export function applyStretch(axis, delta) {
  const el = store.getEl(S.stretch.elId);
  if (!el) return;
  S.stretch.lastAxis = axis;
  const lc = S.stretch.localCorner;
  const sign = axis === 'x' ? lc.x : (axis === 'y' ? lc.y : lc.z);
  // S340: wspólna matematyka z resize-gizmo.js — wymiar rośnie, przeciwna ściana zostaje na miejscu.
  const res = stretchElement(el, {
    axis, sign: sign >= 0 ? 1 : -1, origSize: Math.abs(2 * sign), deltaLocal: delta,
    origX: S.stretch.origX, origY: S.stretch.origY, origZ: S.stretch.origZ, q: S.stretch.q
  });
  if (!res) return;
  buildScene();
  applyHighlight();
  updateHandles();
  store.hooks.refreshProps();
}


export function handleStretch(e) {
  const el = store.getEl(S.stretch.elId);
  if (!el) { S.stretch = null; return; }
  if (S.stretch.typed) return; // trwa wpisywanie wymiaru z klawiatury — mysz nie zmienia rozmiaru
  if (S.stretch.gizmo && S.stretch.typedApplied) return; // wymiar wpisany Enterem — mysz go nie nadpisuje
  const screenDist = Math.hypot(e.clientX - S.stretch.startClientX, e.clientY - S.stretch.startClientY);
  if (!S.stretch.moved && screenDist < 5) return;
  if (!S.stretch.pushed) { store.pushUndo(S.stretch.gizmo ? i18nText('gizmo.undo') : 'Rozciągnięcie'); S.stretch.pushed = true; }
  S.stretch.moved = true;
  if (S.stretch.gizmo) {
    // S340: przeciąganie strzałki gizmo — rzut lokalnej osi (z obrotem płyty) na ekran, snap do sąsiadów, Shift/Alt.
    S.stretch.lastClientX = e.clientX; S.stretch.lastClientY = e.clientY;
    const rect = store.$('canvas').getBoundingClientRect();
    const anchor = new THREE.Vector3(S.stretch.origX, S.stretch.origY, S.stretch.origZ);
    const wpp = worldUnitsPerPixel(camera, anchor);
    const rawDelta = axisDragDelta({ cam: camera, rect, anchor, axisWorld: S.stretch.axisWorld, sign: S.stretch.gizmoSign, startX: S.stretch.startClientX, startY: S.stretch.startClientY, x: e.clientX, y: e.clientY, wpp });
    const candidates = store.snapEnabled === false ? [] : gizmoSnapCandidates(store.state.elements, el, S.stretch.gizmoAxis);
    const res = resolveGizmoSize({
      origSize: S.stretch.origSize, sign: S.stretch.gizmoSign, rawDelta, shiftKey: e.shiftKey, altKey: e.altKey,
      gridSize: store.gridSize, candidates, tolMm: Math.max(2, Math.min(60, wpp * 8))
    });
    S.stretch.snap = res.snap;
    updateSnapIndicator(res.snap ? 'resize' : (Number(store.gridSize) > 0 ? 'grid' : ''), res.snap ? 'size' : 'grid'); // S472: resize ma priorytet
    applyStretch(S.stretch.gizmoAxis, res.deltaLocal);
    S.stretch.currentSize = res.size;
    updateGizmoBubble();
    return;
  }
  let axis, delta;
  if (S.stretch.faceAxis) {
    // push/pull: rzut ruchu (płaszczyzna podłogi + pion ekranu) na normalną ściany
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(el.transform.y || 0));
    const p = new THREE.Vector3();
    setPointer(e);
    raycaster.setFromCamera(pointer, camera);
    raycaster.ray.intersectPlane(plane, p);
    const dx = p.x - S.stretch.startX;
    const dz = p.z - S.stretch.startZ;
    const objPos = new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z);
    const scale = worldUnitsPerPixel(camera, objPos);
    const wy = (S.stretch.startScreenY - e.clientY) * scale;
    // normalna świata wskazuje na zewnątrz ściany; applyStretch liczy przyrost wzdłuż lokalnej +osi,
    // więc dla ściany odwróconej (faceSign = −1, np. po obrocie płyty o 90° w X) trzeba zmienić znak
    delta = new THREE.Vector3(dx, wy, dz).dot(S.stretch.faceNormalWorld) * (S.stretch.faceSign || 1);
    axis = S.stretch.faceAxis;
  } else {
    // narożnik: płaszczyzna podłogi + pion ekranu, rzut na lokalne osie
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(el.transform.y || 0));
    const p = new THREE.Vector3();
    setPointer(e);
    raycaster.setFromCamera(pointer, camera);
    raycaster.ray.intersectPlane(plane, p);
    const dx = p.x - S.stretch.startX;
    const dz = p.z - S.stretch.startZ;
    const objPos = new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z);
    const scale = worldUnitsPerPixel(camera, objPos);
    const wy = (S.stretch.startScreenY - e.clientY) * scale;
    const worldDelta = new THREE.Vector3(dx, wy, dz);
    const q = S.stretch.q || new THREE.Quaternion();
    const axes = { x: localAxisVec('x', q), y: localAxisVec('y', q), z: localAxisVec('z', q) };
    if (S.axisLock === 'x' || S.axisLock === 'y' || S.axisLock === 'z') {
      axis = S.axisLock;
      delta = worldDelta.dot(axes[axis]);
    } else {
      const candidates = S.stretch.onlyXY ? ['x', 'y'] : ['x', 'y', 'z'];
      let best = 'x', bestV = -1;
      candidates.forEach((a) => { const v = Math.abs(worldDelta.dot(axes[a])); if (v > bestV) { bestV = v; best = a; } });
      axis = best;
      delta = worldDelta.dot(axes[best]);
    }
  }
  if (store.gridSize > 0) delta = Math.round(delta / store.gridSize) * store.gridSize;
  applyStretch(axis, delta);
}


export function updateResizeHover(e) {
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

export function dragCollisionBases() {
  const out = [];
  store.state.elements.forEach((e) => {
    if (S.DRAG_SOLID_TYPES.indexOf(e.type) < 0 || (e.type === 'model' && e.flat) || e.noCollide) return;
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

export function boxesOverlapShifted(a, ax, ay, az, b, bx, by, bz, eps) {
  const ox = Math.min(a.max.x + ax, b.max.x + bx) - Math.max(a.min.x + ax, b.min.x + bx);
  if (ox <= eps) return false;
  const oy = Math.min(a.max.y + ay, b.max.y + by) - Math.max(a.min.y + ay, b.min.y + by);
  if (oy <= eps) return false;
  const oz = Math.min(a.max.z + az, b.max.z + bz) - Math.max(a.min.z + az, b.min.z + bz);
  return oz > eps;
}

// Tanie kolizje na bboxach dla przeciąganych elementów w chwili t (0..1). Zwraca zbiory id.
export function dragCollisionState(d, t, sdx, sdy, sdz) {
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
export function moveDragGroups(members) {
  members.forEach((m) => {
    const mem = store.getEl(m.id);
    const g = elementGroups.get(m.id);
    if (mem && g) positionElementGroup(mem, g);
  });
}

// Cienie w trakcie przeciągania: max co ~120 ms (po puszczeniu buildScene wymusza pełną aktualizację).
export function markDragShadowsThrottled(d) {
  const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (!d.lastShadowAt || now - d.lastShadowAt >= 120) {
    d.lastShadowAt = now;
    markShadowsDirty();
  }
}


export function onPointerMove(e) {
  if (typeof isWalking === 'function' && isWalking()) return; // S250: chodzenie — bez kursora-lapki i bez zaznaczania
  if (store.workMode === 'presentation') {
    // Kursor "łapki" nad elementami klikalnymi w Prezentacji (lampy, zasłony, przełączniki światła).
    if (e.target === store.$('canvas') && (!e.pointerType || e.pointerType === 'mouse')) {
      const c = store.$('canvas');
      if (c && c.style) {
        const hit = pick(e);
        const hel = hit && hit.elId ? store.getEl(hit.elId) : null;
        c.style.cursor = (hel && (isLampElement(hel) || isCurtainElement(hel) || isSwitchElement(hel) || isCatElement(hel) || hel.type === 'door' || hel.type === 'drawer')) ? 'pointer' : '';
      }
    }
    return;
  }
  // S665: ruch myszką w trakcie przeciągania (drag mebla, strzałki gizmo, obrót, scale, ołówek, prowadnica, offset, linie, push-pull, metr) unieważnia klatkę
  if ((e && (e.buttons || e.pressure > 0)) || S.moveDrag || S.rotate || S.stretch || S.pencil || S.guideSession || S.measure || store.tool === 'pencil' || store.tool === 'guide' || store.tool === 'offset' || store.tool === 'line' || store.tool === 'pushpull' || store.tool === 'measure') invalidateFrame();
  // S450: trwajace przeciaganie strzalki przesuwania ma pierwszenstwo.
  if (S.moveDrag) { handleMoveDrag(e); return; }
  // S356: trwające przeciąganie pierścienia obrotu ma pierwszeństwo.
  if (S.rotate) { handleRotateMove(e); return; }
  // S359: Offset obrysu płyty - ruch myszy zmienia odległość (na zewnątrz +, do środka -) i podgląd/HUD na żywo.
  if (store.tool === 'offset') { updateOffsetPointer(e); return; }
  // S376: Ołówek w pustce — podgląd płaszczyzny (siatka) i snapu prowadnic przed kliknięciem.
  if (store.tool === 'pencil' && !S.pencil) { updatePencilIdleHover(e); return; }
  // S184: Metr — podświetlenie celu (snap do narożników/krawędzi/środków lub siatki) przed kliknięciem.
  if (store.tool === 'line') updateLineToolMove(e); // S419
  if (store.tool === 'pushpull') updatePushPullMove(e); // S419
  if (store.tool === 'guide') {
    if (S.guideSession) { setGuideHover(null); updateGuidePointer(e); } else { updateGuideHoverPick(e); updateGuideHover(e); }
    return;
  }
  if (store.tool === 'measure') {
    const c = store.$('canvas');
    if (c && c.style) c.style.cursor = 'crosshair';
    const hv = ensureMeasureHover();
    if (e.target !== c || !quadView(e)) { hv.visible = false; return; }
    const v = quadView(e);
    setPointer(e);
    raycaster.setFromCamera(pointer, v.cam);
    const hits = raycaster.intersectObjects(raycasterMeshes, false);
    let pt = null, elId = null;
    const h0 = hits.find((x) => isEffectivelyVisible(x.object));
    if (h0) { pt = h0.point.clone(); elId = h0.object.userData.elId || null; }
    else {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const p0 = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(plane, p0)) pt = p0;
    }
    if (!pt) { hv.visible = false; return; }
    const res = measurePointFromHit(pt, elId, v.cam);
    hv.position.copy(res.pt);
    hv.visible = true;
    const r = Math.max(10, worldPerPixel(v.cam, res.pt) * 7);
    hv.scale.setScalar(r / 16);
    hv.material.color.setHex(res.kind && S.SNAP_KIND_COLORS[res.kind] ? S.SNAP_KIND_COLORS[res.kind] : (res.snapped ? 0x00e5ff : 0xffd166)); // S362: kolor wg rodzaju snapu
    // S356: kątomierz — podgląd kąta na żywo, gdy mamy wierzchołek i pierwsze ramię (throttling ~40 ms).
    if (S.measureMode === 'angle' && S.measure && S.measure.mode === 'angle' && S.measure.v && S.measure.a && !S.measure.b) {
      const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      if (nowMs - S.anglePreviewAt >= 40) { S.anglePreviewAt = nowMs; showAngleVisual(S.measure.v, S.measure.a, res.pt, v.cam); }
    }
    return;
  }
  // S356: narzędzie Obróć — podświetlenie pierścienia pod kursorem i kursor „grab”.
  if (store.tool === 'move') updateGuideHoverPick(e); // S424: hover linii pomocniczej
  if (store.tool === 'rotate') { updateRotateHover(e); return; }
  // S340: podświetlenie uchwytu gizmo + kursor „grab” (tylko gdy nic nie przeciągamy).
  if (S.stretch || S.drag || S.pencil) { clearGizmoHover(); clearMoveHover(); } else { updateGizmoHover(e); updateMoveHover(e); } // S450: takze strzalki przesuwania
  // Podswietlenie calego mebla pod kursorem w trybie Ustawianie (delikatny niebieski)
  if (!S.drag && !S.stretch && !S.pencil && store.workMode === 'furniture' && (!e.pointerType || e.pointerType === 'mouse')) {
    if (e.target === store.$('canvas')) {
      const hit = pick(e);
      const hEl = hit && hit.elId ? store.getEl(hit.elId) : null;
      setHoverElement(hEl ? hEl.id : null);
    } else {
      setHoverElement(null);
    }
  }
  if (S.pencil) {
    if (S.pencil.phase === 'adjust') {
      if (S.pencil.cornerDrag) updatePencilCornerDrag(e);
      return; // S577: w fazie dopasowania ruch palca poza uchwytem obraca/przesuwa widok (OrbitControls)
    }
    if (S.pencil.phase === 'extrude') {
      // S341: push/pull - przeciągnięcie w głąb (wzdłuż normalnej) ustawia grubość płyty.
      if (S.pencil.drag) {
        const dx = e.clientX - S.pencil.drag.startX, dy = e.clientY - S.pencil.drag.startY;
        if (!S.pencil.drag.moved && Math.hypot(dx, dy) < 3) return;
        S.pencil.drag.moved = true;
        S.pencil.typed = '';
        S.pencil.thickness = dragThickness(S.pencil.drag.startThickness, dx, dy, S.pencil.drag.axis.x, S.pencil.drag.axis.y);
        updatePencilPreview();
      }
      return;
    }
    if (S.pencil.phase === 'poly') {
      // S357: wielokąt — podgląd odcinka do kursora; snap jak w prostokącie + przyciąganie do pierwszego punktu przy zamykaniu.
      // S360: w trybie Wytnij bez snapu (punkty zostają na płycie); wpisana długość/kąt ustala podglądany punkt.
      setPointer(e);
      raycaster.setFromCamera(pointer, S.pencil.cam);
      const hp = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(S.pencil.plane, hp)) return;
      const wppP = worldPerPixel(S.pencil.cam, hp);
      let curP = hp;
      let snappedP = false;
      let kindP = null;
      if (!S.pencil.cut) {
        // S362: wspólny snap na płaszczyźnie (narożnik / prowadnica / przecięcie prowadnic).
        const resP = resolvePlaneSnap(hp, S.pencil.plane, S.pencil.normal, S.pencil.cands, wppP * 12);
        curP = resP.point; snappedP = resP.snapped; kindP = resP.kind;
      }
      // S376: w pustce bez lepszego snapu — siatka 10 mm na płaszczyźnie rysowania.
      if (S.pencil.empty && !snappedP) { const gp = gridSnapPoint(S.pencil, curP); if (gp) { curP = gp; snappedP = true; kindP = 'grid'; } }
      if (S.pencil.empty && snappedP && kindP === 'grid') updateSnapIndicator('grid', 'grid'); // S472: siatka w HUD
      S.pencil.pointSnapped = snappedP;
      S.pencil.snapKind = kindP;
      S.pencil.closeReady = S.pencil.points.length >= MIN_POLY_POINTS && curP.distanceTo(S.pencil.origin) <= wppP * POLY_CLOSE_PX;
      if (S.pencil.closeReady) { curP = S.pencil.origin.clone(); S.pencil.snapKind = 'corner'; }
      S.pencil.end.copy(curP);
      const cursorUv = polyUvFromWorld(S.pencil, curP);
      S.pencil.cursorUv = cursorUv;
      S.pencil.hoverUv = cursorUv; // S360: podgląd wpisanej długości/kąta liczy updatePolyDrawPreview z cursorUv
      if (S.pencil.typed) S.pencil.closeReady = false;
      updatePencilPreview();
      return;
    }
    setPointer(e);
    raycaster.setFromCamera(pointer, S.pencil.cam);
    const p = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(S.pencil.plane, p)) return;
    const wpp = worldPerPixel(S.pencil.cam, p);
    // S362: wspólny snap na płaszczyźnie (narożnik / prowadnica / przecięcie prowadnic).
    const res = resolvePlaneSnap(p, S.pencil.plane, S.pencil.normal, S.pencil.cands, wpp * 12);
    S.pencil.end.copy(res.point);
    S.pencil.snapped = res.snapped;
    S.pencil.snapKind = res.kind;
    if (S.pencil.empty && !res.snapped) { S.pencil.end.copy(gridSnapPoint(S.pencil, S.pencil.end)); S.pencil.snapped = true; S.pencil.snapKind = 'grid'; } // S376: siatka 10 mm w pustce
    if (S.pencil.empty && !res.snapped) updateSnapIndicator('grid', 'grid'); // S472: HUD
    // S577: pewny snap prostokata — krawedzie istniejacych plyt, kwadrat (Shift), siatka 10 mm (takze na powierzchni)
    if (!res.snapped) {
      const d0 = S.pencil.end.clone().sub(S.pencil.start);
      const touchNow = e.pointerType === 'touch' || S.pencil.touch;
      const uvs = pencilCandUV(S.pencil);
      const sn = snapRectUV({ du: d0.dot(S.pencil.u), dv: d0.dot(S.pencil.v), candU: uvs.u, candV: uvs.v, tolMm: wpp * rectTolPx(touchNow), gridStep: RECT_GRID_MM, square: !!e.shiftKey });
      S.pencil.end.copy(S.pencil.start).addScaledVector(S.pencil.u, sn.du).addScaledVector(S.pencil.v, sn.dv);
      S.pencil.snapped = !!sn.kind;
      S.pencil.snapKind = sn.kind;
      if (sn.kind) updateSnapIndicator(sn.kind === 'edge' ? 'line' : (sn.kind === 'grid' ? 'grid' : ''), sn.kind);
    }
    updatePencilPreview();
    return;
  }
  if (S.stretch) { handleStretch(e); return; }
  if (!S.drag) {
    if (store.tool === 'resize') updateResizeHover(e);
    return;
  }
  if (S.drag.typedApplied || S.drag.typed) return; // S699/S714: wpisywanie/podgląd na żywo — mysz go nie nadpisuje
  if (S.drag.ctrl && !S.drag.ctrlDuplicated) {
    // S339: Ctrl+przeciaganie = duplikat w miejscu (tez z magnesem); Ctrl+klik bez ruchu = multi-selekcja.
    if (Math.hypot(e.clientX - S.drag.startClientX, e.clientY - S.drag.startClientY) < 5) return;
    if (!beginCtrlDuplicate(S.drag)) return;
  }
  const el = store.getEl(S.drag.elId);
  if (!el) return;
  const plane = new THREE.Plane(S.drag.planeNormal, S.drag.planeOffset);
  const p = new THREE.Vector3();
  setPointer(e);
  raycaster.setFromCamera(pointer, S.drag.cam);
  if (!raycaster.ray.intersectPlane(plane, p)) return;
  const ax1 = S.drag.axes[0], ax2 = S.drag.axes[1];
  const d1 = p[ax1] - S.drag.startA1;
  const d2 = p[ax2] - S.drag.startA2;
  const screenDist = Math.hypot(e.clientX - S.drag.startClientX, e.clientY - S.drag.startClientY);
  if (!S.drag.moved && screenDist < 5) return;
  if (!S.drag.pushed) { store.pushUndo('Przesunięcie'); S.drag.pushed = true; }
  S.drag.moved = true;

  // ruch w dwóch osiach widoku + blokada osi
  const delta = { x: 0, y: 0, z: 0 };
  let verticalY = false;
  if (S.axisLock === ax1) delta[ax1] = d1;
  else if (S.axisLock === ax2) delta[ax2] = d2;
  else if (S.axisLock === 'y' && ax1 !== 'y' && ax2 !== 'y' && S.drag.cam.isPerspectiveCamera) verticalY = true;
  else if (S.axisLock === 'x' || S.axisLock === 'y' || S.axisLock === 'z') { /* oś poza płaszczyzną widoku — brak ruchu */ }
  else if (S.axisLock === 'dominant' || e.shiftKey) { if (Math.abs(d1) >= Math.abs(d2)) delta[ax1] = d1; else delta[ax2] = d2; }
  else { delta[ax1] = d1; delta[ax2] = d2; }

  if (verticalY) {
    const objPos = new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z);
    const scale = worldUnitsPerPixel(S.drag.cam, objPos);
    delta.y = (S.drag.startScreenY - e.clientY) * scale;
  }

  // przyciąganie do krawędzi (tylko swobodny ruch w płaszczyźnie x/z — perspektywa/góra)
  if (store.snapEnabled && !verticalY && !S.drag.magnet && ax1 === 'x' && ax2 === 'z' && S.axisLock !== 'x' && S.axisLock !== 'z' && S.axisLock !== 'dominant') {
    const s = snapDrag(S.drag.elId);
    delta.x += s.dx;
    delta.z += s.dz;
  }

  // przyciąganie do siatki: wyrównujemy pozycję przeciąganego obiektu do siatki (jego kotwicy),
  // a cała grupa przesuwa się o tę samą deltę — nie „rozpada się" na siatce.
  const alignToGrid = (dv, orig) => {
    const g = store.gridSize || 0;
    return g > 0 ? (Math.round((orig + dv) / g) * g - orig) : dv;
  };
  const anchorMember = S.drag.members[0] || { origX: 0, origY: 0, origZ: 0 };
  let sdx = alignToGrid(delta.x, anchorMember.origX || 0);
  let sdy = alignToGrid(delta.y, anchorMember.origY || 0);
  let sdz = alignToGrid(delta.z, anchorMember.origZ || 0);

  // S339: magnes (snap) plyt - licowanie lic, wyrownanie krawedzi (X/Y/Z) i srodki innych plyt.
  // S361: wybor magnes plyty vs prowadnica — jak w Ołówku wygrywa bliższy snap.
  let magnetSnap = null;
  if (store.snapEnabled && S.drag.magnet && !e.altKey && !canRoomSnapDrag(S.drag)) {
    const mAxes = verticalY ? ['y'] : magnetAxes(S.drag, ax1, ax2, d1, d2, S.axisLock, e.shiftKey);
    if (mAxes.length) {
      const anchorPos = new THREE.Vector3(anchorMember.origX || 0, anchorMember.origY || 0, anchorMember.origZ || 0);
      const threshold = thresholdForPixels(worldUnitsPerPixel(S.drag.cam, anchorPos), 12, 3, 30);
      const boxNow = S.drag.magnet.box0.clone().translate(new THREE.Vector3(sdx, sdy, sdz));
      const snap = computeSnap(boxNow, S.drag.magnet.targets, { axes: mAxes, threshold, prev: S.drag.magnet.prev });
      if (snap.snapped) magnetSnap = snap;
    }
  }
  if (S.drag.magnet && !magnetSnap) S.drag.magnet.prev = null;

  // S361: magnes do prowadnic (offset/axis/line) podczas przeciągania płyt/mebli.
  let guideSnap = null;
  if (store.snapEnabled && !e.altKey && store.showGuides !== false && S.drag.guideBox0) {
    const gAxes = verticalY ? ['y'] : magnetAxes(S.drag, ax1, ax2, d1, d2, S.axisLock, e.shiftKey);
    const gList = guidesOf(store.state);
    if (gAxes.length && gList.length) {
      const anchorPos = new THREE.Vector3(anchorMember.origX || 0, anchorMember.origY || 0, anchorMember.origZ || 0);
      const threshold = thresholdForPixels(worldUnitsPerPixel(S.drag.cam, anchorPos), 12, 3, 30);
      const boxNow = S.drag.guideBox0.clone().translate(new THREE.Vector3(sdx, sdy, sdz));
      const gs = snapBoxToGuides(boxNow, gList, { axes: gAxes, threshold });
      if (gs && gs.snapped) guideSnap = gs;
    }
  }

  // przyciąganie na żywo do ścian pokoju i narożnika (widok perspektywy / góra / quad)
  let roomSnap = null;
  let roomDelta = null;
  if (store.snapEnabled && !verticalY && ax1 === 'x' && ax2 === 'z' && canRoomSnapDrag(S.drag) &&
      !e.shiftKey && S.axisLock !== 'x' && S.axisLock !== 'z' && S.axisLock !== 'dominant') {
    if (S.drag.startBox) {
      const anchorPos = new THREE.Vector3(anchorMember.origX || 0, anchorMember.origY || 0, anchorMember.origZ || 0);
      const threshold = roomSnapThreshold(S.drag.cam, anchorPos, 14);
      const candBox = S.drag.startBox.clone().translate(new THREE.Vector3(sdx, sdy, sdz));
      const rs = roomSnapForBox(candBox, threshold, S.drag.roomSnap);
      if (rs) {
        roomDelta = { dx: rs.dx, dz: rs.dz };
        S.drag.roomSnap = {
          x: rs.x ? { side: rs.x.side, t: rs.x.t || threshold } : null,
          z: rs.z ? { side: rs.z.side, t: rs.z.t || threshold } : null
        };
        roomSnap = rs;
      } else {
        S.drag.roomSnap = null;
      }
    }
  } else {
    S.drag.roomSnap = null;
  }

  // S472: JEDEN wybor w score px — prowadnica > magnes (płyty/ściana) > siatka; aktywny snap w HUD.
  const dragWpp = worldUnitsPerPixel(S.drag.cam, new THREE.Vector3(anchorMember.origX || 0, anchorMember.origY || 0, anchorMember.origZ || 0));
  const wppD = dragWpp > 0 ? dragWpp : 1;
  const snapCands = [];
  if (guideSnap) { const gd = Number(guideSnap.distance) || 0; snapCands.push({ type: 'guide', kind: 'guide', delta: { dx: guideSnap.dx, dy: guideSnap.dy, dz: guideSnap.dz }, mmDist: gd, pxDist: gd / wppD }); }
  if (magnetSnap) { const md = Math.hypot(magnetSnap.dx, magnetSnap.dy, magnetSnap.dz); snapCands.push({ type: 'magnet', kind: 'magnet', delta: { dx: magnetSnap.dx, dy: magnetSnap.dy, dz: magnetSnap.dz }, mmDist: md, pxDist: md / wppD, axes: magnetSnap.axes }); }
  if (roomDelta) { const rd = Math.hypot(roomDelta.dx, roomDelta.dz); snapCands.push({ type: 'magnet', kind: 'room', delta: { dx: roomDelta.dx, dy: 0, dz: roomDelta.dz }, mmDist: rd, pxDist: rd / wppD }); }
  if (store.snapEnabled !== false && Number(store.gridSize) > 0) snapCands.push({ type: 'grid', kind: 'grid', pxDist: 0 });
  const chosenSnap = (typeof resolveSnap === 'function') ? resolveSnap(snapCands, { tolPx: 1000 }) : null; // S472 (bezpieczne w eval-testach)
  let activeGuide = null;
  if (chosenSnap) {
    updateSnapIndicator(chosenSnap.type, chosenSnap.kind);
    if (chosenSnap.type === 'guide' && chosenSnap.delta) {
      sdx += chosenSnap.delta.dx; sdy += chosenSnap.delta.dy; sdz += chosenSnap.delta.dz;
      activeGuide = guideSnap;
      if (magnetSnap) { magnetSnap = null; S.drag.magnet.prev = null; }
      if (roomDelta) { roomDelta = null; roomSnap = null; S.drag.roomSnap = null; }
    } else if (chosenSnap.type === 'magnet' && chosenSnap.kind === 'magnet' && magnetSnap) {
      sdx += magnetSnap.dx; sdy += magnetSnap.dy; sdz += magnetSnap.dz;
      S.drag.magnet.prev = magnetSnap.axes;
    } else if (chosenSnap.type === 'magnet' && chosenSnap.kind === 'room' && roomDelta) {
      sdx += roomDelta.dx; sdz += roomDelta.dz;
    }
  } else {
    updateSnapIndicator('');
  }

  // Auto-wysokość (S117): w swobodnym ruchu w XZ obiekt sam staje na najwyższej powierzchni pod nim
  // (blat szafki/stół/półka → y = top powierzchni, podłoga y=0). Przy zablokowanej osi X/Y/Z — stara logika.
  // S511: auto-wysokosc (stawianie na gornej powierzchni innego obiektu) tylko w Pokoju (meble).
  // W Meblu plyty/elementy zostaja na podlodze / w swojej plaszczyznie — nie stackuja sie jeden na drugim.
  if (store.workMode === 'furniture' && S.drag.autoBox0 && !verticalY && shouldAutoHeight({ axisLock: S.axisLock, axes: S.drag.axes })) {
    const probe = S.drag.autoBox0.clone().translate(new THREE.Vector3(sdx, 0, sdz));
    const top = findSupportTop({ box: probe, candidates: S.drag.autoCandidates, prevTop: S.drag.autoTop, hysteresis: SUPPORT_HYSTERESIS });
    sdy = top - S.drag.autoBox0.min.y;
    S.drag.autoTop = top;
  }

  const applyMovement = (t) => {
    S.drag.members.forEach((m) => {
      const mem = store.getEl(m.id);
      if (mem) {
        mem.transform.x = store.round(m.origX + sdx * t, 1);
        mem.transform.y = store.round(m.origY + sdy * t, 1);
        mem.transform.z = store.round(m.origZ + sdz * t, 1);
      }
    });
    // lekki ruch: przesuwamy istniejące grupy zamiast odbudowywać całą scenę
    moveDragGroups(S.drag.members);
  };

  let tFinal = 1;
  let finalState = null;
  if (S.drag.collision) {
    const stateAt1 = dragCollisionState(S.drag, 1, sdx, sdy, sdz);
    if (store.collisionResist && !S.drag.startColliding && stateAt1.hit) {
      let lo = 0, hi = 1;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (dragCollisionState(S.drag, mid, sdx, sdy, sdz).hit) hi = mid;
        else lo = mid;
      }
      tFinal = lo;
      finalState = dragCollisionState(S.drag, tFinal, sdx, sdy, sdz);
    } else {
      finalState = stateAt1;
    }
  } else {
    applyMovement(1);
  }
  if (S.drag.collision) {
    applyMovement(tFinal);
    // znaczniki kolizji dla przeciąganych na czas drag (pełny detectCollisions po puszczeniu)
    S.drag.members.forEach((m) => {
      if (!S.drag._draggedIds || !S.drag.collision.some((c) => c.id === m.id)) return;
      const mem = store.getEl(m.id);
      if (!mem) return;
      mem.colliding = finalState ? finalState.colliding.has(m.id) : false;
      mem.outOfRoom = finalState ? finalState.outOfRoom.has(m.id) : false;
    });
    markDragShadowsThrottled(S.drag);
  }
  if (roomSnap && tFinal < 0.999) roomSnap = null; // kolizja nie pozwoliła dojechać do ściany

  if (S.drag.asmOrigin) {
    const g = store.getGroup(el.groupId);
    if (g && g.assembly && g.assembly.origin) {
      g.assembly.origin.x = store.round(S.drag.asmOrigin.x + sdx * tFinal, 1);
      g.assembly.origin.y = store.round(S.drag.asmOrigin.y + sdy * tFinal, 1);
      g.assembly.origin.z = store.round(S.drag.asmOrigin.z + sdz * tFinal, 1);
    }
  }
  // strzałka przesunięcia
  const m0 = S.drag.members[0];
  if (m0) {
    const first = store.getEl(m0.id);
    if (first) showDragArrow({ x: m0.origX, y: m0.origY, z: m0.origZ }, { x: first.transform.x, y: first.transform.y, z: first.transform.z });
  }
  if (roomSnap) updateSnapGuide(roomSnap, e);
  else hideSnapGuide();
  if (activeGuide && tFinal >= 0.999) updateMagnetGuideForGuide(activeGuide, e);
  else if (magnetSnap && tFinal >= 0.999) updateMagnetGuide(magnetSnap, e);
  else hideMagnetGuide();
  S.drag.lastDelta = { x: sdx * tFinal, y: sdy * tFinal, z: sdz * tFinal }; S.drag.verticalY = verticalY; // S699: oś dominująca / podnoszenie Y
  updateDimensions();
  store.hooks.refreshProps();
}

export function isSnapSolid(el) {
  return !!el && S.SNAP_SOLID_TYPES.indexOf(el.type) >= 0 && !(el.type === 'model' && el.flat) && !el.noCollide;
}


// Bryła mebla bez okuć (jak w detekcji kolizji) — do przyciągania licem do ściany.
export function memberBodyBox(ids) {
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
export function roomSnapThreshold(cam, anchorPos, px) {
  const wpp = worldUnitsPerPixel(cam, anchorPos);
  const th = wpp > 0 ? wpp * (px || 14) : 60;
  return Math.max(36, Math.min(120, th));
}


export function wallCandidate(min, max, half, limit) {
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


export function heldWallCandidate(min, max, half, lock) {
  if (!lock) return null;
  const gap = lock.side === 'min' ? min + half : half - max;
  if (gap > lock.t * 1.05) return null; // odjechaliśmy od ściany — puść
  return { side: lock.side, wall: lock.side === 'min' ? -half : half, gap, t: lock.t };
}


// Zwraca poprawkę {dx,dz} dokującą mebel do ścian lub narożnika pokoju.
// prev = poprzednie przyciągnięcie (histereza — nie „drga” przy drobnym ruchu).
export function roomSnapForBox(box, threshold, prev) {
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


export function ensureSnapGuide() {
  if (S.snapGuide) return S.snapGuide;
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
  S.snapGuide = g;
  return g;
}


export function updateSnapGuide(snap, e) {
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
  if (!S.snapGuideLabel && typeof document !== 'undefined') {
    S.snapGuideLabel = document.createElement('div');
    S.snapGuideLabel.id = 'snap-guide-label';
    S.snapGuideLabel.style.cssText = 'position:absolute;z-index:9998;pointer-events:none;background:rgba(16,17,21,.9);color:#4fc3f7;border:1px solid rgba(79,195,247,.55);border-radius:6px;padding:3px 8px;font:600 12px system-ui;white-space:nowrap;transform:translate(-50%,150%)';
    const wrap = store.$('viewport-wrap');
    if (wrap) wrap.appendChild(S.snapGuideLabel);
  }
  if (S.snapGuideLabel) {
    S.snapGuideLabel.textContent = i18nText(snap.corner ? 'snap.roomCorner' : 'snap.wall');
    S.snapGuideLabel.style.color = snap.corner ? '#ffd166' : '#4fc3f7';
    S.snapGuideLabel.style.borderColor = snap.corner ? 'rgba(255,209,102,.55)' : 'rgba(79,195,247,.55)';
    const wrap = store.$('viewport-wrap');
    const r = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0 };
    if (e) {
      S.snapGuideLabel.style.left = (e.clientX - r.left) + 'px';
      S.snapGuideLabel.style.top = (e.clientY - r.top) + 'px';
    }
    S.snapGuideLabel.style.display = 'block';
  }
}


export function hideSnapGuide() {
  if (S.snapGuide) S.snapGuide.visible = false;
  if (S.snapGuideLabel && S.snapGuideLabel.style.display !== 'none') S.snapGuideLabel.style.display = 'none';
}


export function canRoomSnapDrag(d) {
  if (!d || !d.elId || !(d.members && d.members.length > 1)) return false;
  if (store.workMode !== 'furniture' && store.workMode !== 'construction') return false;
  const el = store.getEl(d.elId);
  if (!el || !el.groupId) return false;
  if (el.type === 'confirmat' || el.type === 'eccentric') return false;
  return true;
}


// Inteligentne wstawianie mebli: po przeciągnięciu mebel dociska się licem do ściany
// (także w narożniku - obie osie) albo staje na blacie innego mebla.
export function smartSnapDrag(d) {
  if (!d || !d.moved || (store.workMode !== 'furniture' && store.workMode !== 'construction')) return;
  const el = store.getEl(d.elId);
  if (!el) return;
  // S148: roleta/żaluzje — przyciągnij do okna na ścianie, gdy upuszczone blisko niego.
  if (isCoverElement(el)) {
    if (d.members && d.members.length !== 1) return;
    const fit = snapCoverToOpening(store.room, el, store.openings, { depth: el.depth });
    if (fit) applyCoverFit(el, fit);
    return;
  }
  if (!el.groupId) return;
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
  if (typeof isWalking === 'function' && isWalking()) return; // S250: nie wlaczaj z powrotem OrbitControls w trybie chodzenia
  if (S.pushPullState && S.pushPullState.drag) { finishPushPullDrag(); return; } // S419: push/pull — puszczenie zatwierdza wyciągnięcie
  if (S.pencil) {
    // S341: puszczenie prostokąta -> podgląd bryły z grubością (push/pull); puszczenie w fazie bryły -> zatwierdzenie.
    if (S.pencil.phase === 'poly') return; // S357: wielokąt - kliknięcia dodają punkty, puszczenie nic nie zmienia
    if (S.pencil.phase === 'rect') { startExtrudePhase(); return; }
    if (S.pencil.phase === 'adjust') {
      // S577: koniec przeciagania rogu — zostajemy w dopasowaniu, orbita znow wlaczona
      if (S.pencil.cornerDrag) { S.pencil.cornerDrag = null; resumeOrbit(); }
      return;
    }
    S.pencil.drag = null;
    finishPencil();
    return;
  }
  // S450: puszczenie strzalki przesuwania zatwierdza ruch (undo jest juz w historii).
  if (S.moveDrag) {
    const mdTap = S.moveDrag; // S581: migawka do liczbowego wpisania dystansu po tapnieciu strzalki
    const moved = finishMoveDrag();
    hideSnapIndicator(); // S472
    resumeOrbit();
    if (moved) {
      clearGizmoHover();
      buildScene();
      applyHighlight();
      updateDimensions();
      updateHandles();
      if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
    } else {
      updateDimensions();
      // S581: tap w os/strzalke bez przeciagania = pole liczbowe dystansu (telefon: num-sheet S473, desktop: pole + Enter)
      if (store.tool === 'move' && typeof openMoveDistanceInput === 'function') {
        try {
          openMoveDistanceInput({ axis: mdTap.axis, value: '', onApply: (dist) => { if (typeof applyMoveDistance === 'function') { applyMoveDistance(mdTap, dist); clearGizmoHover(); } } });
        } catch (e) {}
      }
    }
    return;
  }
  // S356: puszczenie pierścienia obrotu zatwierdza kąt (wpisany Enterem zostaje).
  if (S.rotate) {
    const r = S.rotate;
    S.rotate = null;
    hideGizmoBubble();
    hideSnapIndicator(); // S472
    clearRotateHover();
    const cvr = store.$('canvas');
    if (cvr && cvr.style && cvr.style.cursor === 'grabbing') cvr.style.cursor = '';
    resumeOrbit();
    if (r.moved) {
      buildScene();
      applyHighlight();
      updateDimensions();
      if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
    }
    return;
  }
  resumeOrbit();
  hideDragArrow();
  hideSnapGuide();
  hideMagnetGuide();
  hideFaceHighlight();
  hideSnapIndicator(); // S472: po przeciaganiu/rozciaganiu HUD snapu znika do nastepnego ruchu
  if (S.stretch) {
    const wasGizmo = !!S.stretch.gizmo;
    showTypedHint('');
    if (wasGizmo) hideGizmoBubble();
    clearGizmoHover();
    const cv0 = store.$('canvas');
    if (cv0 && cv0.style && cv0.style.cursor === 'grabbing') cv0.style.cursor = '';
    S.stretch = null;
    updateDimensions();
    return;
  }
  const d = S.drag;
  S.drag = null;
  if (!d) { updateDimensions(); return; }
  if (d.moved) {
    cancelPendingClick();
    S.lastDeferredClick = null;
    if (d.elId && d.elId !== store.selectedId) {
      const el = store.getEl(d.elId);
      if (el) {
        const elements = store.state.elements || [], groups = store.state.groups || [];
        const scope = defaultScopeFor(el, groups); // S693: po przeciągnięciu całej kuchni zaznaczona cała kuchnia
        store.setPickedGroup(scope !== 'element');
        store.setSelectionScope(scope);
        store.setMultiSelect(scope === 'element' ? [d.elId] : membersForScope(el, elements, groups, scope).map((m) => m.id));
        setSelected(d.elId);
      }
    }
  } else if (d.elId) {
    // Kliknięcie w lampę: Alt+klik zawsze, albo zwykły klik w już zaznaczoną lampę → włącz/wyłącz światło.
    // (Pierwszy klik w trybie edycji tylko zaznacza lampę — nie gasi jej przypadkiem.)
    const lampEl = store.getEl(d.elId);
    // S268: kot reaguje na klik (miau/mruczenie + podskok) takze poza Prezentacja - w edycji dodatkowo zaznacza.
    if (lampEl && isCatElement(lampEl) && !d.ctrl) {
      store.setPickedGroup(d.scope);
      store.setMultiSelect([d.elId]);
      setSelected(d.elId);
      pokeCat(d.elId);
      updateDimensions();
      return;
    }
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
    // Kliknięcie w przełącznik światła: Alt+klik albo klik w już zaznaczony przełącznik → gaś/zapal światło na górze.
    // (Pierwszy klik w edycji tylko zaznacza przełącznik - nie gasi światła przypadkiem.)
    if (lampEl && isSwitchElement(lampEl) && ((e && e.altKey) || wasSelectedOnly)) {
      store.setPickedGroup(d.scope);
      store.setMultiSelect([d.elId]);
      setSelected(d.elId);
      toggleLightsNearSwitch(lampEl.id, (lampEl.appliance === 'wall-switch' || lampEl.appliance === 'socket-switch') ? 3000 : 4000); // S407
      updateDimensions();
      return;
    }
    if (d.ctrl) {
      cancelPendingClick();
      const cel = store.getEl(d.elId), elements = store.state.elements || [], groups = store.state.groups || [];
      const cur = store.getEl(store.selectedId);
      const lvl = clickLevelFor(cel, cur, elements, groups, store.selectionScope); // S693: multi-select na poziomie aktualnego poziomu
      const ids = membersForScope(cel, elements, groups, lvl).map((m) => m.id);
      if (!ids.length) ids.push(d.elId);
      ids.forEach((id) => { const idx = store.multiSelect.indexOf(id); if (idx >= 0) store.multiSelect.splice(idx, 1); else store.multiSelect.push(id); });
      store.setPickedGroup(false);
      store.setSelectionScope('element');
      store.setSelectedSegment(null); // S408: ctrl+klik = wiele elementów, bez zaznaczenia odcinka
      setSelected(d.elId);
    } else if (store.workMode === 'furniture' && isDblclickTarget(store.getEl(d.elId))) {
      // S229: w Pokoju klik na drzwiach/szufladzie/klamce: poczekaj na ewentualny drugi klik (dwuklik otwiera/zamyka).
      if (S.pendingClick && S.pendingClick.elId !== d.elId) cancelPendingClick();
      if (!S.pendingClick) {
        const prev = { selectedId: store.selectedId, multiSelect: (store.multiSelect || []).slice(), pickedGroup: store.pickedGroup };
        const elId = d.elId, scope = d.scope;
        const timer = setTimeout(() => {
          if (!S.pendingClick || S.pendingClick.timer !== timer) return;
          S.pendingClick = null;
          S.lastDeferredClick = { prev, elId, at: Date.now() };
          if (store.workMode !== 'furniture' || !store.getEl(elId)) return;
          const cel = store.getEl(elId);
          if (cel) applyClickSelection(cel); // S693: hierarchiczne zaznaczenie (kuchnia -> szafka -> element)
          updateDimensions();
        }, S.DBLCLICK_SELECT_DELAY_MS);
        S.pendingClick = { timer, prev, elId };
      }
    } else {
      cancelPendingClick();
      const clickEl = store.getEl(d.elId);
      if (clickEl && clickEl.monolith && clickEl.isCountertop) {
        // S408: blat L/U (monolit) — klik zaznacza tylko kliknięty odcinek (deskę), bez zakresu grupy.
        // Cały blat = dwuklik (onDoubleClick) / PPM / przycisk „Zaznacz cały blat” w panelu właściwości.
        const segIdx = resolveCountertopSegment(d.elId, d.hitSeg, d.hitPoint);
        selectCountertopSegment(d.elId, segIdx);
        setSelected(d.elId);
      } else {
        // S693: drabinka kuchnia (cały ciąg) -> szafka/mebel (grupa) -> element składowy; zwykła grupa: grupa -> element.
        applyClickSelection(clickEl);
      }
    }
  } else {
    cancelPendingClick();
    S.lastDeferredClick = null;
    store.setMultiSelect([]);
    store.setPickedGroup(false);
    store.setSelectionScope('element');
    setSelected(null);
  }
  if (d.moved) {
    smartSnapDrag(d);
    // pełna aktualizacja po puszczeniu: właściwe kolizje (czerwone), materiały, cienie i ray tracing
    buildScene();
    // S339: po puszczeniu wykryj styk plyt i utworz polaczenie (jak "Polacz").
    if (d.magnet && autoConnectAfterDrop(d.members.map((m) => m.id)).created) buildScene();
    applyHighlight();
    updateDimensions();
    if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  } else {
    updateDimensions();
  }
  invalidateFrame(); // S665: koniec przeciągania/przeliczenie po puszczeniu myszy
}


// S263: wysuw koszy cargo ? jesli w grupie jest front pullout, otwiera sie front; inaczej kosze
// wysuwaja sie same (np. modul cargo w szafie przesuwnej z kreatora mebla).
export function toggleCargoOpen(el) {
  if (!el) return false;
  const all = store.state.elements || [];
  const front = (el.cargoGroup && all.find((x) => x && x.doorType === 'pullout' && x.cargoGroup === el.cargoGroup)) || all.find((x) => x && x.doorType === 'pullout' && x.groupId === el.groupId);
  if (front) { front.open = front.open ? 0 : 1; return true; }
  const members = (el.cargoGroup ? all.filter((x) => x && x.cargoGroup === el.cargoGroup) : [el]).filter((x) => x && x.type === 'appliance');
  if (!members.length) return false;
  const target = members.some((x) => x.open) ? 0 : 1;
  members.forEach((x) => { x.open = target; });
  return true;
}


export function onDoubleClick(e) {
  // S357: dwuklik w trakcie rysowania wielokąta zamyka kształt (min. 3 punkty) → faza grubości.
  if (store.tool === 'pencil' && S.pencil && S.pencil.phase === 'poly') { closePolygonSession(); return; }
  if (e.target !== store.$('canvas')) return;
  const hit = pick(e);
  if (!hit || !hit.elId) return;
  const el = store.getEl(hit.elId);
  if (!el) return;
  // S408: dwuklik na blacie L/U (monolit) — zaznacz cały blat (całą grupę blatową), zdejmij wybór odcinka.
  if (el.monolith && el.isCountertop && selectCountertopWhole(el.id)) {
    cancelPendingClick();
    setSelected(el.id);
    return;
  }
  // S229: dwuklik w Pokoju (furniture) — otwiera/zamyka od razu, bez zaznaczania i bez nakładki.
  // Anuluje odroczone zaznaczenie z pierwszego kliku (a przy wolnym dwukliku przywraca poprzedni wybór).
  if (S.pendingClick || (S.lastDeferredClick && S.lastDeferredClick.elId === el.id && Date.now() - S.lastDeferredClick.at < 1000)) {
    const slowPrev = (S.lastDeferredClick && S.lastDeferredClick.elId === el.id && Date.now() - S.lastDeferredClick.at < 1000) ? S.lastDeferredClick.prev : null;
    const prev = slowPrev || (S.pendingClick && S.pendingClick.elId === el.id ? S.pendingClick.prev : null);
    cancelPendingClick();
    S.lastDeferredClick = null;
    if (prev) restoreSelection(prev);
  }
  // Łóżko ze stelażem podnoszonym: podwójny klik podnosi/opuszcza stelaż z materacem
  if (el.liftPart) {
    const gid = el.groupId;
    const parts = store.state.elements.filter((x) => x.liftPart && (gid ? x.groupId === gid : x.id === el.id));
    const target = parts.some((x) => x.open) ? 0 : 1;
    parts.forEach((x) => { x.open = target; });
    store.hooks.refreshProps();
    return;
  }
  // S263: dwuklik na koszu cargo/segregacji ? wysuwa (lub chowa) kosze / front pullout.
  if (el.type === 'appliance' && (el.appliance === 'cargo-basket' || el.appliance === 'waste-bin')) {
    if (toggleCargoOpen(el)) store.hooks.refreshProps();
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


// S339: dozwolone osie magnesu zaleznosci od trybu ruchu (Shift / dominant = tylko dominujaca os).
export function magnetAxes(d, ax1, ax2, d1, d2, lock, shift) {
  if (lock === 'x' || lock === 'y' || lock === 'z') {
    return d.axes.indexOf(lock) >= 0 ? [lock] : [];
  }
  if (shift || lock === 'dominant') return [Math.abs(d1) >= Math.abs(d2) ? ax1 : ax2];
  return d.axes.slice();
}


export function updateMagnetGuide(snap, e) {
  if (!snap || !snap.snapped) { hideMagnetGuide(); return; }
  if (!S.magnetGuideCtl) S.magnetGuideCtl = createMagnetGuide(threeScene);
  S.magnetGuideCtl.update(describeGuides(snap), snap, e, store.$('viewport-wrap'));
}


// S361: podświetlenie prowadnicy + etykieta "Przyciągnięto: prowadnica" (ten sam renderer co magnes płyt).
export function updateMagnetGuideForGuide(gs, e) {
  if (!gs || !gs.snapped || !gs.guide) { hideMagnetGuide(); return; }
  if (!S.magnetGuideCtl) S.magnetGuideCtl = createMagnetGuide(threeScene);
  const ends = guideEndpoints(gs.guide, GUIDE_EXTENT);
  const lines = ends ? [{ axis: 'guide', from: ends.a, to: ends.b, kind: 'guide' }] : [];
  const points = gs.point ? [{ x: gs.point.x, y: gs.point.y, z: gs.point.z, axis: 'guide', kind: 'guide' }] : [];
  S.magnetGuideCtl.update({ lines, points }, { snapped: true, contact: false, labelKey: 'snap.guide' }, e, store.$('viewport-wrap'));
}


export function hideMagnetGuide() {
  if (S.magnetGuideCtl) S.magnetGuideCtl.hide();
}


// S339: Ctrl+przeciaganie tworzy kopie w miejscu i przeciaga wlasnie ja (z magnesem).
export function beginCtrlDuplicate(d) {
  if (!d || d.ctrlDuplicated) return false;
  if (store.workMode === 'presentation') return false;
  const srcIds = d.members.map((m) => m.id);
  store.pushUndo('Duplikowanie');
  d.pushed = true;
  const res = duplicateForDrag(srcIds);
  if (!res || !res.ids.length) return false;
  const srcSet = new Set(srcIds);
  d.ctrlDuplicated = true;
  d.ctrl = false;
  const oldMembers = d.members;
  d.members = srcIds.map((id, i) => {
    const orig = oldMembers[i];
    return { id: res.ids[i], origX: orig.origX, origY: orig.origY, origZ: orig.origZ };
  });
  d.elId = res.ids[res.ids.length - 1];
  const hasGroup = srcIds.some((id) => { const e = store.getEl(id); const ne = e && e.groupId; return !!(ne && res.groupMap.has(ne)); });
  store.setPickedGroup(hasGroup);
  if (hasGroup) {
    const first = store.getEl(res.ids[0]);
    const ng = first && first.groupId ? store.getGroup(first.groupId) : null;
    d.asmOrigin = (ng && ng.assembly && ng.assembly.origin) ? { x: ng.assembly.origin.x, y: ng.assembly.origin.y, z: ng.assembly.origin.z } : null;
  } else {
    d.asmOrigin = null;
  }
  store.setMultiSelect(res.ids.slice());
  store.setSelectedId(d.elId);
  // Kolizje: kopia startuje w miejscu oryginalu, wiec oryginaly traktujemy jak przeciagane (nie blokuja kopii).
  d.collision = dragCollisionBases();
  d._draggedIds = new Set(res.ids);
  d.collision.forEach((c) => { c.dragged = d._draggedIds.has(c.id) || srcSet.has(c.id); });
  if (d.magnet) d.magnet.prev = null;
  buildScene();
  applyHighlight();
  updateDimensions();
  return true;
}


export function snapDrag(elId) {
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
  if (store.selectionScope === 'kitchen' && el.groupId) {
    // S693: obrót zaznaczonej kuchni (cały ciąg) przez wspólny środek — wszystkie szafki razem.
    const elements = store.state.elements || [], groups = store.state.groups || [];
    const members = kitchenRunMembersOf(el, elements, groups).filter((m) => m && m.transform);
    if (members.length > 1) {
      store.pushUndo('Obrót');
      const origs = {}; let cx = 0, cy = 0, cz = 0;
      members.forEach((m) => { const t = m.transform; origs[m.id] = { x: t.x || 0, y: t.y || 0, z: t.z || 0, rx: t.rx || 0, ry: t.ry || 0, rz: t.rz || 0 }; cx += t.x || 0; cy += t.y || 0; cz += t.z || 0; });
      cx /= members.length; cy /= members.length; cz /= members.length;
      applyGroupRotation(members, axis, Math.PI / 2, origs, { x: cx, y: cy, z: cz });
      store.hooks.afterStateChange();
      return;
    }
  }
  if (el.groupId && store.pickedGroup && store.selectionScope !== 'kitchen') {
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


// S699: oś dla type-to-set w trakcie przeciągania mebla: zablokowana oś / podnoszenie Y / dominująca oś ruchu.
export function dragTypedAxis() {
  if (!S.drag) return 'x';
  const lock = S.axisLock;
  if (lock === 'x' || lock === 'y' || lock === 'z') return lock;
  if (S.drag.verticalY) return 'y';
  const d = S.drag.lastDelta || null;
  const axes = Array.isArray(S.drag.axes) ? S.drag.axes : ['x', 'z'];
  if (d) {
    let best = axes[0] || 'x', bv = Math.abs(d[best] || 0);
    axes.forEach((a) => { const v = Math.abs(d[a] || 0); if (v > bv) { bv = v; best = a; } });
    return best;
  }
  return axes[0] || 'x';
}

// S714: podgląd na żywo wpisywanego dystansu (przeciąganie mebla) — od razu przesuwa o bieżącą wartość od pozycji wyjściowej (bez undo).
export function previewTypedDragMove(axis, value) {
  if (!S.drag) return false;
  if (axis !== 'x' && axis !== 'y' && axis !== 'z') return false;
  const num = Number(value);
  const delta = Number.isFinite(num) ? Math.round(Math.max(-50000, Math.min(50000, num)) * 10) / 10 : 0;
  const off = { x: 0, y: 0, z: 0 }; off[axis] = delta;
  S.drag.members.forEach((m) => {
    const mem = store.getEl(m.id);
    if (!mem || !mem.transform) return;
    mem.transform.x = store.round((Number(m.origX) || 0) + off.x, 1);
    mem.transform.y = store.round((Number(m.origY) || 0) + off.y, 1);
    mem.transform.z = store.round((Number(m.origZ) || 0) + off.z, 1);
  });
  moveDragGroups(S.drag.members);
  const el = store.getEl(S.drag.elId);
  if (el && el.groupId && S.drag.asmOrigin) {
    const g = store.getGroup(el.groupId);
    if (g && g.assembly && g.assembly.origin) {
      g.assembly.origin.x = store.round(S.drag.asmOrigin.x + off.x, 1);
      g.assembly.origin.y = store.round(S.drag.asmOrigin.y + off.y, 1);
      g.assembly.origin.z = store.round(S.drag.asmOrigin.z + off.z, 1);
    }
  }
  const m0 = S.drag.members[0];
  if (m0) { const first = store.getEl(m0.id); if (first) try { showDragArrow({ x: m0.origX, y: m0.origY, z: m0.origZ }, { x: first.transform.x, y: first.transform.y, z: first.transform.z }); } catch (e) {} }
  S.drag.lastDelta = off;
  updateDimensions();
  if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  return true;
}

// S699/S714: zatwierdzenie wpisanego dystansu (Enter) — undo tylko raz, ze stanu sprzed przeciągania (nie z podglądu).
export function applyTypedDragMove(axis, value) {
  if (!S.drag) return false;
  if (axis !== 'x' && axis !== 'y' && axis !== 'z') return false;
  const num = Number(value);
  if (!Number.isFinite(num)) return false;
  const delta = Math.round(Math.max(-50000, Math.min(50000, num)) * 10) / 10;
  if (!S.drag.pushed) {
    // S714: przy podglądzie na żywo element jest już przesunięty — undo musi objąć pozycję wyjściową (orig).
    S.drag.members.forEach((m) => { const mem = store.getEl(m.id); if (mem && mem.transform) { mem.transform.x = m.origX; mem.transform.y = m.origY; mem.transform.z = m.origZ; } });
    moveDragGroups(S.drag.members);
    store.pushUndo('Przesunięcie'); S.drag.pushed = true;
  }
  S.drag.moved = true; S.drag.typedApplied = true;
  const off = { x: 0, y: 0, z: 0 }; off[axis] = delta;
  S.drag.members.forEach((m) => {
    const mem = store.getEl(m.id);
    if (!mem || !mem.transform) return;
    mem.transform.x = store.round(m.origX + off.x, 1);
    mem.transform.y = store.round(m.origY + off.y, 1);
    mem.transform.z = store.round(m.origZ + off.z, 1);
  });
  moveDragGroups(S.drag.members);
  const el = store.getEl(S.drag.elId);
  if (el && el.groupId && S.drag.asmOrigin) {
    const g = store.getGroup(el.groupId);
    if (g && g.assembly && g.assembly.origin) {
      g.assembly.origin.x = store.round(S.drag.asmOrigin.x + off.x, 1);
      g.assembly.origin.y = store.round(S.drag.asmOrigin.y + off.y, 1);
      g.assembly.origin.z = store.round(S.drag.asmOrigin.z + off.z, 1);
    }
  }
  const m0 = S.drag.members[0];
  if (m0) { const first = store.getEl(m0.id); if (first) try { showDragArrow({ x: m0.origX, y: m0.origY, z: m0.origZ }, { x: first.transform.x, y: first.transform.y, z: first.transform.z }); } catch (e) {} }
  S.drag.lastDelta = off;
  updateDimensions();
  if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  return true;
}

// S699: Esc w trakcie przeciągania bez wpisanej liczby — anuluj przeciąganie (przywróć pozycje, zdejmij undo).
export function cancelDirectDrag() {
  const d = S.drag;
  if (!d) return false;
  S.drag = null;
  d.members.forEach((m) => {
    const mem = store.getEl(m.id);
    if (!mem || !mem.transform) return;
    mem.transform.x = m.origX; mem.transform.y = m.origY; mem.transform.z = m.origZ;
    const g = elementGroups.get(m.id);
    if (g) positionElementGroup(mem, g);
  });
  if (d.pushed) store.cancelLastUndo();
  try { hideDragArrow(); hideSnapGuide(); hideMagnetGuide(); hideSnapIndicator(); } catch (e) {} // S699: headless/testy
  showTypedHint('');
  const cv = store.$('canvas'); if (cv && cv.style && cv.style.cursor === 'grabbing') cv.style.cursor = '';
  try { buildScene(); applyHighlight(); updateDimensions(); updateHandles(); } catch (e) {}
  if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  resumeOrbit();
  return true;
}
