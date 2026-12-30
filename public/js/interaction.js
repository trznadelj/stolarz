// S440: interaction.js — hub po podziale na moduly (API eksportowane bez zmian).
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
import * as mCore from './interaction-core.js';
import * as mMeasure from './interaction-measure.js';
import * as mPencil from './interaction-pencil.js';
import * as mGuide from './interaction-guide.js';
import * as mPointer from './interaction-pointer.js';
import * as mLines from './interaction-lines.js';
import { S, ctx } from './interaction-core.js';
import { onLinesKey } from './interaction-lines.js';
import { typedMoveKey, parseMoveTyped } from './move-typed.js'; // S699/S714: type-to-set przesuwania z podglądem na żywo
Object.assign(ctx, mCore, mMeasure, mPencil, mGuide, mPointer, mLines);
export { DBLCLICK_SELECT_DELAY_MS, isDblclickTarget, setAxisLock, isEffectivelyVisible, resolvePickHits, pickHitFromList, pick } from './interaction-core.js';
export { clearMeasure, setMeasureMode, toggleMeasureMode, getMeasureMode, showMeasureHud } from './interaction-measure.js';
export { pickPanelNearRay, refreshGuideHud, hideGuideHud, selectGuide, clearGuideSelection, deleteSelectedGuide, cancelGuide, clearAllGuides, createPanelFromGuides, startOffsetForSelection, cancelOffset } from './interaction-guide.js';
export { hidePencilHud, setPencilMode, getPencilMode, setPencilTarget, getPencilTarget, setPencilPlaneMode, getPencilPlaneMode, showPencilHudIdle, cancelPencil } from './interaction-pencil.js';
export { onPointerDown, onPointerMove, onPointerUp, toggleCargoOpen, onDoubleClick, rotateSelected } from './interaction-pointer.js';
export { cancelLine, deleteSelectedLines, deleteSelectedGuides, deleteSelectedFace, __pushPreviewForTests, showPushPullStartHint, addProjectLine, cancelFollowMe, showFollowMeHud, executeFollowMeFromTool } from './interaction-lines.js'; // S697: deleteSelectedFace
// S440: rejestracja listenerow z oryginalnego pliku (kolejnosc jak wczesniej).

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  // S350: przechwycenie w fazie capture — cyfry/wymiar nie odpalają skrótów trybów (1–4) i narzędzi (X, Backspace itd.).
  window.addEventListener('keydown', (e) => {
    if (!S.stretch || !(S.stretch.moved || S.stretch.gizmo)) return;
    const k = e.key;
    const swallow = () => { e.preventDefault(); if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation(); };
    if (/^[0-9]$/.test(k)) {
      S.stretch.typed = (S.stretch.typed || '') + k;
      if (S.stretch.gizmo) ctx.updateGizmoBubble(); else ctx.showTypedHint('Wymiar: ' + S.stretch.typed + ' mm — Enter ustawia, Esc anuluje');
      swallow();
      return;
    }
    if (k === '.' || k === ',') {
      if (S.stretch.typed && S.stretch.typed.indexOf('.') < 0 && S.stretch.typed.indexOf(',') < 0) S.stretch.typed += '.';
      if (S.stretch.gizmo) ctx.updateGizmoBubble(); else ctx.showTypedHint('Wymiar: ' + (S.stretch.typed || '') + ' mm — Enter ustawia, Esc anuluje');
      swallow();
      return;
    }
    if (k === 'Backspace') {
      S.stretch.typed = (S.stretch.typed || '').slice(0, -1);
      if (S.stretch.gizmo) ctx.updateGizmoBubble(); else ctx.showTypedHint(S.stretch.typed ? ('Wymiar: ' + S.stretch.typed + ' mm') : '');
      swallow();
      return;
    }
    if (k === 'Enter' && !S.stretch.typed) { swallow(); return; }
    if (k === 'Enter' && S.stretch.typed) {
      ctx.applyTypedStretch(parseFloat(String(S.stretch.typed).replace(',', '.')));
      if (S.stretch) { S.stretch.typed = ''; S.stretch.typedApplied = true; if (S.stretch.gizmo) ctx.updateGizmoBubble(); else ctx.showTypedHint(''); }
      swallow();
      return;
    }
    if (k === 'Escape') {
      ctx.cancelStretchDrag();
      swallow();
      return;
    }
    // S350: X/× w trakcie rozciągania nie może przełączyć narzędzia (np. Rozciągnij).
    if (/^[xX*]$/.test(k)) swallow();
  }, true);
}

// S356: Obróć — wpisywanie kąta w trakcie przeciągania pierścienia (capture jak S350; nie zmienia trybu/narzędzia).
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('keydown', (e) => {
    if (!S.rotate) return;
    if (e.key === 'Shift' || e.key === 'Alt') {
      // zmiana modyfikatora w trakcie przeciągania: natychmiast przelicz snap (15°/90°/swobodnie)
      if (S.rotate.moved && !S.rotate.typedApplied) {
        S.rotate.angleDeg = quantizeRotateDeg(S.rotate.rawDeg, { shiftKey: e.shiftKey, altKey: e.altKey });
        ctx.applyRotateAngle();
        ctx.updateRotateBubble();
      }
      return;
    }
    const res = typedRotateKey(S.rotate.typed, e.key);
    if (!res) return;
    const swallow = () => { e.preventDefault(); if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation(); };
    if (res.action === 'cancel') { ctx.cancelRotateDrag(); swallow(); return; }
    if (res.action === 'apply') {
      ctx.applyTypedRotate(res.value);
      if (S.rotate) { S.rotate.typed = ''; ctx.updateRotateBubble(); }
      swallow();
      return;
    }
    if (res.action === 'swallow' || res.action === 'noop') { swallow(); return; }
    // input: cyfry, kropka/przecinek, Backspace
    S.rotate.typed = res.typed;
    ctx.updateRotateBubble();
    swallow();
  }, true);
}

// S341: Ołówek + push/pull - wpisywanie wymiarów W×H (faza prostokąta) i grubości (faza bryły).
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('keydown', (e) => {
    if (!ctx.handlePencilKey(e)) return;
    e.preventDefault();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
  });
}

// S352: Prowadnica - wpisywanie odległości (type-to-set), Enter zatwierdza, Esc anuluje.
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('keydown', (e) => {
    if (!ctx.handleGuideKey(e)) return;
    e.preventDefault();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
  });
}

// S359: Offset obrysu płyty - wpisywanie odległości (type-to-set), Enter zatwierdza, Esc anuluje.
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('keydown', (e) => {
    if (!ctx.handleOffsetKey(e)) return;
    e.preventDefault();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
  });
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pointercancel', () => { if (S.guideSession) ctx.cancelGuide(); if (S.lineChain) ctx.endLineChain(); if (S.pushPullState && S.pushPullState.drag) ctx.cancelPushPullDrag(); if (S.rotate) ctx.cancelRotateDrag(); if (S.moveDrag) ctx.cancelMoveDrag(); ctx.resumeOrbit(); ctx.hideSnapGuide(); ctx.hideMagnetGuide(); if (S.stretch) { S.stretch = null; ctx.showTypedHint(''); ctx.hideGizmoBubble(); } ctx.clearGizmoHover(); ctx.clearRotateHover(); }, true);
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('keydown', onLinesKey);
// S699: type-to-set w trakcie przesuwania (przeciaganie mebla / strzalki gizmo / podnoszenie w Y) — liczba + Enter = dystans mm.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('keydown', (e) => {
    const md = S.moveDrag, dg = S.drag;
    if (!md && !dg) return;
    if (dg && !md && !dg.moved && !dg.typed) return; // przeciaganie dopiero po ruszeniu (albo gdy juz wpisujemy)
    const tag = (e.target && e.target.tagName ? String(e.target.tagName) : '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    const cur = md ? (md.typed || '') : (dg.typed || '');
    const res = typedMoveKey(cur, e.key);
    if (!res) return;
    const swallow = () => { e.preventDefault(); if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation(); };
    if (res.action === 'input' || res.action === 'backspace') {
      const pv0 = parseMoveTyped(res.typed); const pv = pv0 == null ? 0 : pv0; // S714: podgląd na żywo (0 = pozycja startowa)
      if (md) { md.typed = res.typed; md.typedApplied = !!res.typed; ctx.previewTypedMoveDrag(pv); ctx.updateMoveBubble(); }
      else {
        dg.typed = res.typed; dg.typedApplied = !!res.typed;
        if (res.typed && !dg.typedAxis) dg.typedAxis = ctx.dragTypedAxis();
        const ax = dg.typedAxis || ctx.dragTypedAxis();
        if (!res.typed) dg.typedAxis = null;
        ctx.previewTypedDragMove(ax, pv);
        ctx.showTypedHint(res.typed ? ctx.moveTypedText(ax, res.typed) : '');
      }
      swallow(); return;
    }
    if (res.action === 'apply') {
      if (md) { ctx.applyTypedMoveDrag(res.value); if (S.moveDrag) { S.moveDrag.typed = ''; ctx.updateMoveBubble(); } }
      else { const ax = dg.typedAxis || ctx.dragTypedAxis(); ctx.applyTypedDragMove(ax, res.value); if (S.drag) { S.drag.typed = ''; S.drag.typedAxis = null; } ctx.showTypedHint(''); }
      swallow(); return;
    }
    if (res.action === 'cancel') {
      // S714: Esc anuluje wpisywanie i podgląd na żywo — wraca do pozycji sprzed wpisywania/dragu.
      if (md) { ctx.cancelMoveDrag(); swallow(); return; }
      if (dg) { ctx.cancelDirectDrag(); swallow(); return; }
      return;
    }
    if (res.action === 'swallow') { swallow(); return; }
  }, true);
}

// S450: Esc w trakcie przeciagania strzalki przesuwania anuluje ruch (przywraca pozycje).
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('keydown', (e) => {
    if (!S.moveDrag || e.key !== 'Escape') return;
    e.preventDefault();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
    ctx.cancelMoveDrag();
  }, true);
}
