// S440: wyciete z public/js/interaction.js — modul guide (bez zmian logiki; wspolny stan w S).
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
import { setGuideHighlight, guidesSceneVisible } from './guides-scene.js';
import { panelFacePlaneForGuide } from './guides.js'; // S465: lico cienkiej plyty dla offsetu prowadnicy // S424: podswietlenie linii
import { S } from './interaction-core.js';
import { cancelPendingClick, collectSnapPoints, fromPlainV, isEffectivelyVisible, layerHidden, pauseOrbit, pick, planeBasisFor, quadView, resolvePlaneSnap, resumeOrbit, setPointer, toPlainV, worldPerPixel } from './interaction-core.js';
import { fillTpl } from './interaction-pencil.js';

export function guideSnapPoint(point, plane, normal, maxDist) {
  if (store.showGuides === false) return null;
  const list = guidesOf(store.state);
  if (!list.length) return null;
  const res = snapPointOnGuides(toPlainV(point), list, maxDist, { normal: toPlainV(normal), constant: plane.constant });
  return res ? fromPlainV(res.point) : null;
}


export function guidePlaneSnap(point, plane, normal, maxDist) {
  if (store.showGuides === false) return null;
  const list = guidesOf(store.state);
  if (!list.length) return null;
  return snapGuidesOnPlane(toPlainV(point), list, maxDist, { normal: toPlainV(normal), constant: plane.constant });
}


export function guideCandidates() {
  return collectSnapPoints();
}


// Kierunki krawedzi elementu, przy ktorych stoi snap startu (tylko krawedzie lezace w plaszczyznie sciany).
export function guideEdgeDirs(start, el, normal, cam) {
  if (!el || !el.transform) return [];
  const w = Number(el.width) || 0, h = Number(el.height) || 0;
  const d = Number(el.depth != null ? el.depth : el.thickness) || 0;
  if (w <= 0 || h <= 0 || d <= 0) return [];
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
  const local = start.clone().sub(new THREE.Vector3(el.transform.x || 0, el.transform.y || 0, el.transform.z || 0)).applyQuaternion(q.clone().invert());
  const tol = Math.max(1.5, Math.min(8, worldPerPixel(cam, start) * 5));
  // S427: płyta poly (trapez itd.) — kierunki rzeczywistych krawędzi obrysu, nie pudełka.
  if (Array.isArray(el.poly) && el.poly.length >= 3) {
    const dirsL = polyEdgeDirsAt(toPlainV(local), el.poly, d / 2, toPlainV(normal), tol);
    return dirsL.map((dl) => new THREE.Vector3(dl.x, dl.y, dl.z).applyQuaternion(q).normalize());
  }
  const half = { x: w / 2, y: h / 2, z: d / 2 };
  const axes = { x: new THREE.Vector3(1, 0, 0).applyQuaternion(q), y: new THREE.Vector3(0, 1, 0).applyQuaternion(q), z: new THREE.Vector3(0, 0, 1).applyQuaternion(q) };
  const found = [];
  ['x', 'y', 'z'].forEach((axis) => {
    const props = ['x', 'y', 'z'].filter((k) => k !== axis);
    let hit = false;
    [-1, 1].forEach((s1) => {
      [-1, 1].forEach((s2) => {
        if (hit) return;
        const along = Math.max(-half[axis], Math.min(half[axis], local[axis]));
        const dist = Math.hypot(local[props[0]] - s1 * half[props[0]], local[props[1]] - s2 * half[props[1]], local[axis] - along);
        if (dist <= tol) { found.push(axes[axis]); hit = true; }
      });
    });
  });
  return edgeDirsForAxes(found, toPlainV(normal)).map(fromPlainV);
}

// Najbliższe trafienie w płytę/ścianę w zasięgu tolerancji (promień do lokalnego pudełka siatki).
export function pickPanelNearRay(ray, tolWorld) {
  const tol = Math.max(0, Number(tolWorld) || 0);
  if (!ray || !(tol > 0)) return null;
  let best = null;
  const inv = new THREE.Matrix4();
  const localRay = new THREE.Ray();
  const box = new THREE.Box3(), exp = new THREE.Box3();
  const p = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3();
  panelMeshes.forEach((mesh) => {
    if (!mesh || !mesh.isMesh || !mesh.geometry || !isEffectivelyVisible(mesh)) return;
    const el = mesh.userData && mesh.userData.elId ? store.getEl(mesh.userData.elId) : null;
    if (el && layerHidden(el)) return;
    if (el && Array.isArray(el.poly) && el.poly.length >= 3) return; // S427: poly ma własne krawędzie (nie pudełko AABB)
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    if (!mesh.geometry.boundingBox) return;
    mesh.updateWorldMatrix(true, false);
    inv.copy(mesh.matrixWorld).invert();
    localRay.copy(ray).applyMatrix4(inv);
    const sc = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld);
    const scMax = Math.max(Math.abs(sc.x), Math.abs(sc.y), Math.abs(sc.z), 1e-6);
    const tolLocal = tol / scMax;
    box.copy(mesh.geometry.boundingBox);
    exp.copy(box).expandByScalar(tolLocal);
    if (!localRay.intersectBox(exp, p)) return;
    q.copy(p); box.clampPoint(p, q);
    // ściana lokalnego pudełka najbardziej wysunięta w stronę promienia → normalna trafienia
    let ax = 'z', sign = 1, outMax = -Infinity;
    ['x', 'y', 'z'].forEach((a) => {
      const dMin = box.min[a] - p[a], dMax = p[a] - box.max[a];
      const o = Math.max(dMin, dMax);
      if (o > outMax) { outMax = o; ax = a; sign = dMax >= dMin ? 1 : -1; }
    });
    if (outMax < -1e-6) {
      const d = localRay.direction;
      ax = Math.abs(d.x) >= Math.abs(d.y) && Math.abs(d.x) >= Math.abs(d.z) ? 'x' : (Math.abs(d.y) >= Math.abs(d.z) ? 'y' : 'z');
      sign = d[ax] > 0 ? -1 : 1;
    }
    q[ax] = sign > 0 ? box.max[ax] : box.min[ax];
    n.set(0, 0, 0); n[ax] = sign;
    const world = q.clone().applyMatrix4(mesh.matrixWorld);
    const front = world.clone().sub(ray.origin).dot(ray.direction);
    if (!(front > 0)) return;
    const d = ray.distanceToPoint(world);
    if (d > tol) return;
    if (!best || d < best.distance - 1e-6) {
      best = { point: world, normal: n.clone().transformDirection(mesh.matrixWorld).normalize(), object: mesh, distance: d };
    }
  });
  return best;
}


// Punkt startowy prowadnicy: snap do naroznikow/srodkow/krawedzi (collectSnapPoints + snapOnPlane + prowadnice).
// S508: wspolrzedne punktu w HUD Prowadnicy / Linii (X/Y/Z w mm)
export function guidePointText(pt) {
  if (!pt) return '';
  const f = (v) => String(Math.round((Number(v) || 0) * 10) / 10 || 0);
  return 'X ' + f(pt.x) + ' · Y ' + f(pt.y) + ' · Z ' + f(pt.z);
}

export function snapGuideToGrid(pt, normal, step) {
  const n = fromPlainV(normal || { x: 0, y: 1, z: 0 });
  const b = planeBasisFor(n);
  const g = snapPointToGrid(toPlainV(pt), { origin: { x: 0, y: 0, z: 0 }, u: toPlainV(b.u), v: toPlainV(b.v) }, step || GRID_STEP);
  return g ? fromPlainV(g) : null;
}

export function guideStartFromEvent(e, cam) {
  setPointer(e);
  raycaster.setFromCamera(pointer, cam);
  const hits = raycaster.intersectObjects(panelMeshes, false);
  const h = hits.find((x) => isEffectivelyVisible(x.object) && x.face) || null;
  let plane = null, normal = null, hitPoint = null, el = null, dirs = [], emptyGrid = false;
  if (h) {
    hitPoint = h.point.clone();
    normal = h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize();
    plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, hitPoint);
    el = h.object.userData.elId ? store.getEl(h.object.userData.elId) : null;
  } else {
    // S363: zapas trafienia px→mm — klik na granicy sylwetki płyty (raycast w tło) łapie tę płytę.
    const yPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const ref = new THREE.Vector3();
    const refOk = raycaster.ray.intersectPlane(yPlane, ref);
    const tolWorld = Math.max(1.5, worldPerPixel(cam, refOk ? ref : cam.position) * GUIDE_HIT_TOL_PX);
    const near = pickPanelNearRay(raycaster.ray, tolWorld);
    if (near) {
      hitPoint = near.point.clone();
      normal = near.normal.clone();
      plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, hitPoint);
      el = near.object.userData.elId ? store.getEl(near.object.userData.elId) : null;
    }
  }
  if (!hitPoint) {
    // S508: pusta scena (brak plyt/elementow) — pozwol rysowac prowadnice po podlodze XZ / scianie wg kamery,
    // z siatka 10 mm (start i koniec przyciete do siatki).
    try {
      const camDir = (cam && cam.getWorldDirection) ? cam.getWorldDirection(new THREE.Vector3()) : new THREE.Vector3(0, -1, 0);
      const res = resolveEmptyStart({
        rayOrigin: toPlainV(raycaster.ray.origin), rayDir: toPlainV(raycaster.ray.direction), camDir: toPlainV(camDir),
        mode: 'auto', guides: store.showGuides !== false ? guidesOf(store.state) : [], tolPx: EMPTY_SNAP_PX,
        wpp: (pt) => worldPerPixel(cam, fromPlainV(pt))
      });
      if (res && res.plane) {
        const n = fromPlainV(res.plane.normal);
        const gp = snapGuideToGrid(fromPlainV(res.point), n, GRID_STEP);
        hitPoint = gp || fromPlainV(res.point);
        normal = n;
        plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, hitPoint);
        const b = planeBasisFor(normal);
        dirs = [fromPlainV(b.u), fromPlainV(b.v)];
        emptyGrid = true;
      }
    } catch (err) {}
  }
  if (hitPoint && el && el.transform) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
    // S465: klik w krawedz cienkiej plyty trafia w sciane boczna (18 mm) — offset licz w plaszczyznie duzego lica
    // (gorna/dolna powierzchnia), a punkt startu osadz na tym licu (y = wierzch blatu, nie 150 mm nad nim).
    const fix = panelFacePlaneForGuide(toPlainV(hitPoint), toPlainV(normal), el, (cam && cam.position) ? toPlainV(cam.position) : null);
    if (fix) {
      hitPoint = fromPlainV(fix.point);
      normal = fromPlainV(fix.normal);
      plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, hitPoint);
    }
    const axes = [new THREE.Vector3(1, 0, 0).applyQuaternion(q), new THREE.Vector3(0, 1, 0).applyQuaternion(q), new THREE.Vector3(0, 0, 1).applyQuaternion(q)];
    dirs = edgeDirsForAxes(axes, toPlainV(normal)).map(fromPlainV);
  }
  if (hitPoint && dirs.length < 2) { const b = planeBasisFor(normal); dirs = [b.u, b.v]; }
  if (!hitPoint) {
    plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const p0 = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, p0)) return null;
    const g0 = snapGuideToGrid(p0, new THREE.Vector3(0, 1, 0), GRID_STEP);
    hitPoint = g0 || p0.clone(); normal = new THREE.Vector3(0, 1, 0);
    dirs = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)];
    emptyGrid = true;
  }
  const wpp = worldPerPixel(cam, hitPoint);
  const maxDist = Math.max(10, wpp * 12);
  const cands = guideCandidates();
  const snap = resolvePlaneSnap(hitPoint, plane, normal, cands, maxDist);
  let start = snap.point.clone();
  if (el && el.transform && !snap.snapped) {
    // S363: start tuż przy krawędzi płyty snapuje do dokładnej krawędzi (100, a nie 99,4 mm).
    const w = Number(el.width) || 0, hh = Number(el.height) || 0, d = Number(el.depth != null ? el.depth : el.thickness) || 0;
    if (w > 0 && hh > 0 && d > 0) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
      const pos = new THREE.Vector3(el.transform.x || 0, el.transform.y || 0, el.transform.z || 0);
      const local = start.clone().sub(pos).applyQuaternion(q.clone().invert());
      const edgeTol = Math.max(1, Math.min(8, wpp * 5));
      const polyL = Array.isArray(el.poly) && el.poly.length >= 3 ? el.poly : null;
      if (polyL) {
        // S427: ukośne krawędzie płyty poly — start prowadnicy snapuje do rzeczywistego obrysu (nie pudełka).
        const ps = snapPointToPolyEdge(toPlainV(local), polyL, d / 2, edgeTol);
        if (ps) start = fromPlainV(ps.point).applyQuaternion(q).add(pos);
      } else {
        const snapped = snapPointToBoxEdge(toPlainV(local), { x: w / 2, y: hh / 2, z: d / 2 }, edgeTol);
        if (snapped) start = fromPlainV(snapped.point).applyQuaternion(q).add(pos);
      }
    }
  }
  const edgeDirs = el ? guideEdgeDirs(start, el, normal, cam) : [];
  return { point: start, plane, normal, dirs, edgeDirs, cands, cam, snapped: !!snap.snapped, snapKind: snap.kind, hostId: (el && el.id) || null, emptyGrid }; // S420: gospodarz do przyciecia linii; S508: emptyGrid
}


export function ensureGuideHover() {
  if (!S.guideHoverMark) {
    S.guideHoverMark = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0x00e5ff, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 }));
    S.guideHoverMark.renderOrder = 2004;
    S.guideHoverMark.visible = false;
    threeScene.add(S.guideHoverMark);
  }
  return S.guideHoverMark;
}


export function hideGuideHover() { if (S.guideHoverMark) S.guideHoverMark.visible = false; }


export function ensureGuidePreview() {
  if (!S.guidePreview) {
    S.guidePreview = new THREE.Group();
    S.guidePreviewLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineDashedMaterial({ color: 0x39c2ff, dashSize: 55, gapSize: 32, transparent: true, opacity: 0.98, depthTest: false, depthWrite: false })
    );
    S.guidePreviewLine.renderOrder = 930;
    S.guidePreviewLeader = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false })
    );
    S.guidePreviewLeader.renderOrder = 931;
    S.guidePreviewDot = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe066, depthTest: false, depthWrite: false, transparent: true }));
    S.guidePreviewDot.renderOrder = 932;
    S.guidePreview.add(S.guidePreviewLine, S.guidePreviewLeader, S.guidePreviewDot);
    threeScene.add(S.guidePreview);
  }
  S.guidePreview.visible = true;
  return S.guidePreview;
}


export function setGuidePreviewLine(line, a, b) {
  line.geometry.setFromPoints([a.clone(), b.clone()]);
  if (line.computeLineDistances) line.computeLineDistances();
  line.visible = true;
}


export function ensureGuideHud() {
  if (S.guideHud || typeof document === 'undefined') return S.guideHud;
  S.guideHud = document.createElement('div');
  S.guideHud.id = 'guide-hud';
  S.guideHud.style.cssText = 'position:fixed;left:50%;top:84px;transform:translateX(-50%);background:#1e1f24;border:2px solid #39c2ff;color:#fff;padding:10px 18px;border-radius:10px;font:700 20px system-ui,sans-serif;line-height:1.25;z-index:9999;pointer-events:none;display:none;text-align:center;white-space:nowrap;box-shadow:0 6px 20px rgba(0,0,0,.45)';
  S.guideHudMain = document.createElement('div');
  S.guideHudHint = document.createElement('div');
  S.guideHudHint.style.cssText = 'font:500 13px system-ui,sans-serif;opacity:.9;margin-top:4px;white-space:normal';
  S.guideHud.appendChild(S.guideHudMain);
  S.guideHud.appendChild(S.guideHudHint);
  S.guideHudBtn = document.createElement('button');
  S.guideHudBtn.id = 'guide-hud-panel-btn';
  S.guideHudBtn.type = 'button';
  S.guideHudBtn.className = 'primary';
  S.guideHudBtn.style.cssText = 'display:none;margin-top:8px;min-height:40px;padding:8px 16px;border-radius:9px;border:0;background:#e0a33b;color:#1e1f24;font:700 14px system-ui,sans-serif;cursor:pointer;pointer-events:auto;width:100%';
  S.guideHudBtn.onclick = (ev) => { if (ev && ev.preventDefault) ev.preventDefault(); if (ev && ev.stopPropagation) ev.stopPropagation(); if (S.guideHudBtn && S.guideHudBtn.disabled) return; createPanelFromGuides(); refreshGuideHud(); };
  S.guideHud.appendChild(S.guideHudBtn);
  document.body.appendChild(S.guideHud);
  return S.guideHud;
}


export function showGuideHud(main, hint, opts) {
  if (!main && !hint) { if (S.guideHud) S.guideHud.style.display = 'none'; return; }
  const h = ensureGuideHud();
  if (!h) return;
  if (S.guideHudMain) S.guideHudMain.textContent = main || '';
  if (S.guideHudHint) S.guideHudHint.textContent = hint || '';
  const o = opts || {};
  if (S.guideHudBtn) {
    S.guideHudBtn.style.display = o.button ? 'block' : 'none';
    S.guideHudBtn.disabled = !o.enabled;
    S.guideHudBtn.classList.toggle('active', !!o.enabled);
    S.guideHudBtn.setAttribute('aria-disabled', o.enabled ? 'false' : 'true');
    S.guideHudBtn.textContent = i18nText('guide.hud.createPanel');
  }
  h.style.display = 'block';
}


// S411: HUD linii pomocniczej poza sesją rysowania — licznik n/4 i przycisk „Utwórz płytę z linii”.
export function refreshGuideHud() {
  if (typeof document === 'undefined') return false;
  if (!store || store.tool !== 'guide' || S.guideSession) { if (S.guideHud) S.guideHud.style.display = 'none'; return false; }
  const prog = guideProgress(guidesOf(store.state));
  const main = i18nText('guide.hud.progress').replace('{n}', String(prog.count)).replace('{total}', String(prog.total));
  let hint;
  if (prog.ok) hint = i18nText('guide.hud.ready');
  else if (prog.count < 4) hint = i18nText('guide.hud.needMore').replace('{k}', String(4 - prog.count)) + ' · ' + i18nText('guide.hud.clickEdge'); // S420: wyrazna podpowiedz
  else hint = i18nText('guide.panelErr.' + (prog.reason || 'noRectangle')).replace('{n}', String(prog.count));
  hint += ' · ' + i18nText('guide.hud.axisKeys'); // S418: zawsze widoczna podpowiedz strzalek (pion = gora)
  showGuideHud(main, hint, { button: true, enabled: prog.ok });
  return true;
}


export function hideGuideHud() { if (S.guideHud) S.guideHud.style.display = 'none'; }


// ===== S424: zaznaczanie i usuwanie pojedynczej linii pomocniczej (S417) =====
export function guideViewFromEvent(e) {
  const c = store.$('canvas');
  if (!c || !e) return null;
  const rect = c.getBoundingClientRect();
  const quad = isQuadView();
  const w = quad ? rect.width / 2 : rect.width;
  const h = quad ? rect.height / 2 : rect.height;
  const lx = e.clientX - rect.left, ly = e.clientY - rect.top;
  const ox = (quad && lx >= w) ? w : 0;
  const oy = (quad && ly >= h) ? h : 0;
  const v = quadView(e);
  if (!v || !v.cam) return null;
  return { cam: v.cam, view: { w, h, px: lx - ox, py: ly - oy } };
}

export function pickGuideAtEvent(e) {
  if (typeof pickGuideAtScreen !== 'function' || typeof guidesSceneVisible !== 'function') return null;
  if (!store.state || !guidesSceneVisible()) return null;
  const list = guidesOf(store.state);
  if (!list.length) return null;
  const gv = guideViewFromEvent(e);
  if (!gv) return null;
  return pickGuideAtScreen(list, gv.cam, gv.view, GUIDE_PICK_TOL_PX);
}

export function setGuideHover(id) {
  const next = id || null;
  if (next === S.guideHoverId) return;
  S.guideHoverId = next;
  if (typeof setGuideHighlight === 'function') setGuideHighlight(S.guideHoverId, store.selectedGuideId || null);
}

export function ensureGuideSelectedHud() {
  if (S.guideSelectedHudEl || typeof document === 'undefined') return S.guideSelectedHudEl;
  S.guideSelectedHudEl = document.createElement('div');
  S.guideSelectedHudEl.id = 'guide-selected-hud';
  S.guideSelectedHudEl.style.cssText = 'position:fixed;left:50%;bottom:96px;transform:translateX(-50%);background:#1e1f24;border:2px solid #ffa63d;color:#fff;padding:8px 16px;border-radius:10px;font:700 15px system-ui,sans-serif;z-index:9998;pointer-events:none;display:none;max-width:92vw;text-align:center;box-shadow:0 6px 20px rgba(0,0,0,.45)';
  S.guideSelectedHudMain = document.createElement('div');
  S.guideSelectedHudHint = document.createElement('div');
  S.guideSelectedHudHint.style.cssText = 'font:500 13px system-ui,sans-serif;opacity:.9;margin-top:2px;white-space:normal';
  S.guideSelectedHudEl.appendChild(S.guideSelectedHudMain);
  S.guideSelectedHudEl.appendChild(S.guideSelectedHudHint);
  document.body.appendChild(S.guideSelectedHudEl);
  return S.guideSelectedHudEl;
}

export function updateGuideSelectedHud() {
  const id = store.selectedGuideId;
  const exists = !!(id && store.state && guidesOf(store.state).some((g) => g && g.id === id));
  if (!exists) { if (S.guideSelectedHudEl) S.guideSelectedHudEl.style.display = 'none'; return; }
  const h = ensureGuideSelectedHud();
  if (!h) return;
  if (S.guideSelectedHudMain) {
    const g = guidesOf(store.state).find((x) => x && x.id === id);
    // S437: dlugosc zaznaczonej linii pomocniczej od razu w HUD (nie tylko w propsach)
    S.guideSelectedHudMain.textContent = i18nText('guide.selected.hud') + (g ? (' · ' + fmtMm(guideMeasure(g))) : '');
  }
  if (S.guideSelectedHudHint) S.guideSelectedHudHint.textContent = i18nText('guide.selected.hint');
  h.style.display = 'block';
}

export function updateGuideHoverPick(e) {
  const c = store.$('canvas');
  if (!c) return;
  const clearCursor = () => { if (c.style && c.style.cursor === 'pointer') c.style.cursor = ''; };
  if (!e || e.target !== c || (e.pointerType && e.pointerType !== 'mouse') || S.drag || S.stretch || S.rotate || S.pencil) {
    setGuideHover(null); clearCursor(); updateGuideSelectedHud(); return;
  }
  const hit = pickGuideAtEvent(e);
  setGuideHover(hit ? hit.id : null);
  if (c.style) {
    if (hit && store.tool === 'move') c.style.cursor = 'pointer';
    else clearCursor();
  }
  updateGuideSelectedHud();
}

export function selectGuide(id) {
  if (!id || !store.state || !guidesOf(store.state).some((g) => g && g.id === id)) return false;
  cancelPendingClick();
  store.setMultiSelect([]);
  store.setPickedGroup(false);
  setSelected(null);
  store.setSelectedGuideId(id);
  if (typeof setGuideHighlight === 'function') setGuideHighlight(S.guideHoverId, id);
  updateGuideSelectedHud();
  return true;
}

export function clearGuideSelection() {
  if (!store.selectedGuideId) return false;
  store.setSelectedGuideId(null);
  if (typeof setGuideHighlight === 'function') setGuideHighlight(S.guideHoverId, null);
  updateGuideSelectedHud();
  return true;
}

export function deleteSelectedGuide() {
  const id = store.selectedGuideId;
  if (!id || !store.state) return false;
  const exists = guidesOf(store.state).some((g) => g && g.id === id);
  if (!exists) { clearGuideSelection(); return false; }
  store.pushUndo(i18nText('guide.removeUndo'));
  if (typeof removeGuide === 'function') removeGuide(store.state, id);
  store.setSelectedGuideId(null);
  if (typeof setGuideHighlight === 'function') setGuideHighlight(S.guideHoverId, null);
  updateGuideSelectedHud();
  if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange();
  if (typeof refreshGuideHud === 'function') refreshGuideHud(); // S430: przelicz licznik n/4 i przycisk Utworz plyte po usunieciu linii
  if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  if (store.hooks && typeof store.hooks.toast === 'function') store.hooks.toast(i18nText('guide.removed'));
  return true;
}


export function updateGuideHover(e) {
  const c = store.$('canvas');
  if (c && c.style) c.style.cursor = 'crosshair';
  const hv = ensureGuideHover();
  if (e.target !== c) { hv.visible = false; return; }
  const v = quadView(e);
  if (!v) { hv.visible = false; return; }
  const res = guideStartFromEvent(e, v.cam);
  if (!res) { hv.visible = false; return; }
  hv.position.copy(res.point);
  hv.visible = true;
  hv.scale.setScalar(Math.max(4, worldPerPixel(v.cam, res.point) * 5));
  hv.material.color.setHex(res.snapKind ? S.SNAP_KIND_COLORS[res.snapKind] : 0xffd166);
}


export function updateGuidePointer(e) {
  if (!S.guideSession) return;
  setPointer(e);
  const rect = store.$('canvas').getBoundingClientRect();
  S.guideSession.cursorPx = { x: e.clientX - rect.left, y: e.clientY - rect.top }; // S424: kierunek zgadywany z pozycji kursora na ekranie
  raycaster.setFromCamera(pointer, S.guideSession.cam);
  const p = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(S.guideSession.plane, p)) {
    if (S.guideSession.gridStep > 0) { const gp = snapGuideToGrid(p, S.guideSession.normal, S.guideSession.gridStep); if (gp) p.copy(gp); } // S508: siatka 10 mm
    S.guideSession.target.copy(p);
  }
  updateGuidePreview();
}


export function updateGuidePreview() {
  const s = S.guideSession;
  if (!s) return;
  ensureGuidePreview();
  const move = s.target.clone().sub(s.start);
  const moved = move.length() >= 0.5;
  const wpp = worldPerPixel(s.cam, s.start);
  if (S.guidePreviewDot) {
    S.guidePreviewDot.position.copy(s.start);
    S.guidePreviewDot.scale.setScalar(Math.max(2, wpp * 4));
    S.guidePreviewDot.visible = true;
  }
  if (s.axisLock) {
    // S418: blokada osi strzalkami (-> X, <- Z, gora Y/pion, dol = auto). Pion dziala z dowolnej plaszczyzny.
    const axDir = axisDir(s.axisLock);
    if (!axDir) return;
    const ax = { type: 'axis', origin: toPlainV(s.start), dir: axDir, axis: s.axisLock };
    s.mode = 'axis';
    s.axis = s.axisLock;
    s.dir = fromPlainV(axDir);
    s.origin = s.start.clone();
    s.offset = 0;
    s.offsetVec = new THREE.Vector3();
    const epL = guideEndpoints(ax, GUIDE_EXTENT);
    if (epL) setGuidePreviewLine(S.guidePreviewLine, fromPlainV(epL.a), fromPlainV(epL.b));
    if (S.guidePreviewLeader) S.guidePreviewLeader.visible = false;
    if (S.guidePreviewDot) S.guidePreviewDot.visible = true;
    showGuideHud(fillTpl('guide.hud.axisLock', { a: s.axisLock.toUpperCase() }) + ' · ' + guidePointText(s.start), i18nText('guide.hud.axisLockHint')); // S508: wspolrzedne
    return;
  }

  if (s.edgeDirs && s.edgeDirs.length) {
    // S358: start na krawedzi -> od razu tryb offset (bez czekania na ruch myszy).
    const edgeDir = chooseParallelDir(s.edgeDirs.map(toPlainV), toPlainV(move), toPlainV(s.normal));
    if (!edgeDir) return;
    const typedVal = s.typed ? parseGuideLength(s.typed) : null;
    s.mode = 'offset';
    s.axis = null;
    s.dir = fromPlainV(edgeDir);
    if (!typedVal && !moved) {
      s.origin = s.start.clone();
      s.offset = 0;
      s.offsetVec = new THREE.Vector3();
      if (S.guidePreviewLine) S.guidePreviewLine.visible = false;
      if (S.guidePreviewLeader) S.guidePreviewLeader.visible = false;
      showGuideHud(i18nText('guide.hud.offsetPrompt') + ' · ' + guidePointText(s.start), i18nText('guide.hint.offsetPrompt') + ' · ' + i18nText('guide.hud.axisKeys')); // S508: wspolrzedne
      return;
    }
    // S437: przy wpisanej odleglosci bez ruchu myszy wybierz strone zgodna z istniejacymi prowadnicami (ten sam prostokat).
    const preferDir = (typedVal != null && !moved) ? preferredOffsetDir(edgeDir, toPlainV(s.normal), toPlainV(s.start), guidesOf(store.state)) : null;
    const off = offsetGuideFromDrag({ start: toPlainV(s.start), edgeDir, planeNormal: toPlainV(s.normal), target: toPlainV(s.target), offset: typedVal != null ? typedVal : undefined, preferDir: preferDir || undefined });
    if (!off) return;
    s.dir = fromPlainV(off.dir);
    s.origin = fromPlainV(off.origin);
    s.offset = off.offset;
    s.offsetVec = fromPlainV(off.offsetVec);
    const ep = guideEndpoints(off, GUIDE_EXTENT);
    if (ep) setGuidePreviewLine(S.guidePreviewLine, fromPlainV(ep.a), fromPlainV(ep.b));
    if (S.guidePreviewLeader) {
      if (s.offsetVec.length() > 0.05) setGuidePreviewLine(S.guidePreviewLeader, s.start, s.start.clone().add(s.offsetVec));
      else S.guidePreviewLeader.visible = false;
    }
    if (S.guidePreviewDot) S.guidePreviewDot.visible = true;
    const main = (s.typed ? fillTpl('guide.hud.offsetTyped', { v: s.typed }) : fillTpl('guide.hud.offset', { d: store.round(off.offset, 1) })) + ' · ' + guidePointText(off.origin); // S508: wspolrzedne konca
    showGuideHud(main, i18nText('guide.hint.offset') + ' · ' + i18nText('guide.hud.axisKeys'));
    return;
  }
  // S358/S418/S424: start na plaszczyznie (nie krawedz) -> os zgadywana z pozycji kursora na ekranie
  // (kierunek od startu do kursora; w gore = pion Y), a gdy kursor stoi — z przeciecia z plaszczyzna.
  let screenAx = null;
  if (s.cursorPx && s.cam && !isQuadView()) {
    const rect = store.$('canvas').getBoundingClientRect();
    const projectPx = (pt) => { const q = fromPlainV(pt).project(s.cam); return { x: (q.x + 1) / 2 * rect.width, y: (1 - q.y) / 2 * rect.height, z: q.z }; };
    screenAx = inferGuideAxisFromScreen(projectPx, toPlainV(s.start), s.cursorPx);
  }
  const inferredAx = screenAx || inferGuideAxisFromCursor(toPlainV(s.start), toPlainV(s.target));
  const ax = inferredAx
    ? { type: 'axis', origin: toPlainV(s.start), dir: inferredAx.dir, axis: inferredAx.axis }
    : axisGuideFromDrag(toPlainV(s.start), toPlainV(s.target));
  if (!ax) return;
  s.mode = 'axis';
  s.dir = fromPlainV(ax.dir);
  s.origin = s.start.clone();
  s.axis = ax.axis;
  s.offset = 0;
  s.offsetVec = new THREE.Vector3();
  const ep = guideEndpoints(ax, GUIDE_EXTENT);
  if (ep) setGuidePreviewLine(S.guidePreviewLine, fromPlainV(ep.a), fromPlainV(ep.b));
  if (S.guidePreviewLeader) S.guidePreviewLeader.visible = false;
  if (S.guidePreviewDot) S.guidePreviewDot.visible = true;
  showGuideHud(fillTpl('guide.hud.axisPrompt', { a: ax.axis.toUpperCase() }) + ' · ' + guidePointText(s.start), i18nText('guide.hint.axis')); // S508: wspolrzedne
}


export function startGuideSession(e, v) {
  // S424: klik w canvas odbiera fokus polu formularza, zeby cyfry (np. 100) trafialy do wpisywania odstepu
  if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function') { try { document.activeElement.blur(); } catch (err) {} }
  const res = guideStartFromEvent(e, v.cam);
  if (!res) return false;
  S.guideSession = {
    cam: v.cam, start: res.point.clone(), target: res.point.clone(), plane: res.plane, normal: res.normal.clone(),
    dirs: res.dirs, edgeDirs: res.edgeDirs || [], cands: res.cands, typed: '', mode: initialGuideMode(res.edgeDirs), axis: null, axisLock: null, offset: 0, hostId: res.hostId || null,
    gridStep: res.emptyGrid ? GRID_STEP : 0 // S508: na pustej scenie koniec prowadnicy snapuje do siatki 10 mm
  };
  hideGuideHover();
  pauseOrbit();
  ensureGuidePreview();
  updateGuidePreview();
  return true;
}


export function cancelGuide() {
  S.guideSession = null;
  if (S.guidePreview) S.guidePreview.visible = false;
  hideGuideHover();
  resumeOrbit();
  if (store.tool === 'guide') refreshGuideHud(); else showGuideHud('', '');
}


export function commitGuide() {
  const s = S.guideSession;
  if (!s) return false;
  updateGuidePreview();
  if (!s.mode) return false;
  let raw = null;
  if (s.mode === 'offset') {
    if (!(s.offset >= GUIDE_MIN_OFFSET)) return false;
    raw = { type: 'offset', origin: toPlainV(s.origin), dir: toPlainV(s.dir), offset: store.round(s.offset, 1) };
  } else if (s.mode === 'axis') {
    raw = { type: 'axis', origin: toPlainV(s.start), dir: toPlainV(s.dir), axis: s.axis };
  }
  const g = createGuide(raw);
  if (!g) return false;
  if (s.hostId) g.hostId = s.hostId; // S420: linia trzyma sie plyty gospodarza
  store.pushUndo(i18nText('guide.undo'));
  if (!Array.isArray(store.state.guides)) store.state.guides = [];
  store.state.guides.push(g);
  cancelGuide();
  if (store.hooks && typeof store.hooks.afterStateChange === 'function') store.hooks.afterStateChange();
  return true;
}


export function clearAllGuides() {
  cancelGuide();
  const list = guidesOf(store.state);
  const n = list.length;
  if (!n) return 0;
  store.pushUndo(i18nText('guide.clearUndo'));
  store.state.guides = [];
  if (store.tool === 'guide') refreshGuideHud();
  if (store.hooks && typeof store.hooks.afterStateChange === 'function') store.hooks.afterStateChange();
  return n;
}


// S362: „Płyta z prowadnic" — z 4 prowadnic tworzących prostokąt (2 równoległe + 2 prostopadłe w jednej płaszczyźnie)
// tworzy płytę w tym prostokącie (grubość: ostatnio używana / 18 mm, materiał domyślny). Undo jak dla zwykłej płyty.
export function createPanelFromGuides(opts) {
  const o = opts || {};
  const list = guidesOf(store.state);
  const status = guideRectangleStatus(list);
  if (!status.ok) return { ok: false, reason: status.reason || 'noRectangle', count: status.count || 0 };
  const rect = status.rect;
  if (!validRect(rect.width, rect.height)) return { ok: false, reason: 'noRectangle', count: status.count || 0 };
  const t = clampThickness(o.thickness != null ? o.thickness : loadLastThickness());
  if (o.dryRun) return { ok: true, dryRun: true, rect, width: rect.width, height: rect.height, thickness: t };
  const sp = guideRectPanelSpec(rect, t);
  if (!sp) return { ok: false, reason: 'noRectangle', count: status.count || 0 };
  const pos = sp.position;
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(sp.u.x, sp.u.y, sp.u.z),
    new THREE.Vector3(sp.v.x, sp.v.y, sp.v.z),
    new THREE.Vector3(sp.normal.x, sp.normal.y, sp.normal.z)
  ));
  const eul = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  const matId = (store.state.materials && store.state.materials[0] && store.state.materials[0].id) || undefined;
  saveLastThickness(t);
  store.pushUndo(i18nText('guide.panelUndo'));
  const panelOver = {
    name: i18nText('guide.panelName'),
    width: sp.width, height: sp.height, thickness: t,
    edgeBanding: { top: true, bottom: true, left: true, right: true }
  };
  if (matId) panelOver.materialId = matId;
  const el = store.newPanel(panelOver);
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
  return { ok: true, elId: el.id, width: el.width, height: el.height, thickness: t };
}


export function handleGuideKey(e) {
  if (!S.guideSession) {
    // S463: po kliknieciu istniejacej prowadnicy (brak sesji) cyfry nie moga odpalic globalnych skrotow trybow (1-4 → Rzut).
    if (store.tool === 'guide' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const k0 = e.key || '', c0 = e.code || '';
      if (/^[0-9]$/.test(k0) || k0 === '.' || k0 === ',' || /^(Digit|Numpad)[0-9]$/.test(c0) || c0 === 'Period' || c0 === 'NumpadDecimal') return true;
    }
    return false;
  }
  const tag = e.target && e.target.tagName ? String(e.target.tagName).toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    // S424: aktywne wpisywanie odstepu wygrywa z fokusem w polu formularza (np. po wyborze szablonu)
    if (e.target && typeof e.target.blur === 'function') { try { e.target.blur(); } catch (err) {} }
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const k = e.key || '';
  const code = e.code || '';
  if (k === 'Escape' || code === 'Escape') { cancelGuide(); return true; }
  if (k === 'Enter' || code === 'Enter' || code === 'NumpadEnter') { commitGuide(); return true; }
  // S418/S424: blokada osi strzalkami - -> X, <- Z, gora = pion (Y), dol = zdejmij blokade (auto).
  if (k === 'ArrowRight' || code === 'ArrowRight') { S.guideSession.axisLock = 'x'; S.guideSession.typed = ''; updateGuidePreview(); return true; }
  if (k === 'ArrowLeft' || code === 'ArrowLeft') { S.guideSession.axisLock = 'z'; S.guideSession.typed = ''; updateGuidePreview(); return true; }
  if (k === 'ArrowUp' || code === 'ArrowUp') { S.guideSession.axisLock = 'y'; S.guideSession.typed = ''; updateGuidePreview(); return true; }
  if (k === 'ArrowDown' || code === 'ArrowDown') { S.guideSession.axisLock = null; S.guideSession.typed = ''; updateGuidePreview(); return true; }

  if (k === 'Backspace' || code === 'Backspace') { if (S.guideSession && S.guideSession.edgeDirs.length) { S.guideSession.typed = guideTypedBackspace(S.guideSession.typed); updateGuidePreview(); } return true; }
  if (/^[0-9]$/.test(k) || k === '.' || k === ',') {
    if (S.guideSession && S.guideSession.edgeDirs.length) { S.guideSession.typed = guideTypedAppend(S.guideSession.typed, k); updateGuidePreview(); }
    return true;
  }
  // S424: CDP / klawiatury numeryczne moga podac tylko e.code (Digit1, Numpad1) bez e.key
  if (/^(Digit|Numpad)[0-9]$/.test(code) || code === 'Period' || code === 'NumpadDecimal') {
    const dk = /^(Digit|Numpad)[0-9]$/.test(code) ? code.slice(-1) : '.';
    if (S.guideSession && S.guideSession.edgeDirs.length) { S.guideSession.typed = guideTypedAppend(S.guideSession.typed, dk); updateGuidePreview(); }
    return true;
  }
  return false;
}// ===== S359: Offset obrysu płyty (F) =====

// Jak w SketchUpie: zaznacz płytę (prostokątną lub el.poly), przeciągnij na zewnątrz (+) lub do środka (-),
// wpisz mm + Enter, klik/Enter zatwierdza, Esc anuluje. Wynik modyfikuje el (undo).
export function offsetErrKey(reason) {
  if (reason === 'selfIntersect') return 'offset.err.selfIntersect';
  if (reason === 'tooMany') return 'offset.err.tooMany';
  if (reason === 'notPanel') return 'offset.err.notPanel';
  return 'offset.err.tooSmall';
}


export function ensureOffsetHud() {
  if (S.offsetHud || typeof document === 'undefined') return S.offsetHud;
  S.offsetHud = document.createElement('div');
  S.offsetHud.id = 'offset-hud';
  S.offsetHud.style.cssText = 'position:fixed;left:50%;top:84px;transform:translateX(-50%);background:#1e1f24;border:2px solid #ff9800;color:#fff;padding:10px 18px;border-radius:10px;font:700 20px system-ui,sans-serif;line-height:1.25;z-index:9999;pointer-events:none;display:none;text-align:center;white-space:nowrap;box-shadow:0 6px 20px rgba(0,0,0,.45)';
  S.offsetHudMain = document.createElement('div');
  S.offsetHudHint = document.createElement('div');
  S.offsetHudHint.style.cssText = 'font:500 13px system-ui,sans-serif;opacity:.9;margin-top:4px;white-space:normal';
  S.offsetHud.appendChild(S.offsetHudMain);
  S.offsetHud.appendChild(S.offsetHudHint);
  document.body.appendChild(S.offsetHud);
  return S.offsetHud;
}


export function showOffsetHud(main, hint) {
  if (!main && !hint) { if (S.offsetHud) S.offsetHud.style.display = 'none'; return; }
  const h = ensureOffsetHud();
  if (!h) return;
  if (S.offsetHudMain) S.offsetHudMain.textContent = main || '';
  if (S.offsetHudHint) S.offsetHudHint.textContent = hint || '';
  h.style.display = 'block';
}


export function ensureOffsetPreview() {
  if (!threeScene) return null; // np. testy czyste bez sceny (brak DOM/WebGL)
  if (!S.offsetPreview) {
    S.offsetPreview = new THREE.Group();
    S.offsetBaseLine = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x49b6ff, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false }));
    S.offsetNewLine = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffb020, transparent: true, opacity: 1, depthTest: false, depthWrite: false }));
    S.offsetBaseLine.renderOrder = 940;
    S.offsetNewLine.renderOrder = 941;
    S.offsetBaseLine.frustumCulled = false;
    S.offsetNewLine.frustumCulled = false;
    S.offsetPreview.add(S.offsetBaseLine, S.offsetNewLine);
    threeScene.add(S.offsetPreview);
  }
  S.offsetPreview.visible = true;
  return S.offsetPreview;
}


export function setOffsetLinePoints(line, localPts, center, q, zLocal) {
  if (!line) return;
  const pts = (localPts || []).map((p) => new THREE.Vector3(p[0], p[1], zLocal).applyQuaternion(q).add(center));
  line.geometry.dispose();
  line.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  line.visible = pts.length >= 3;
}


export function offsetQuatFor(el) {
  const t = (el && el.transform) || {};
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0, 'XYZ'));
}


export function startOffsetSession(el, cam) {
  if (!el || el.type !== 'panel') return false;
  const outline = panelOutline(el).points;
  if (!outline || outline.length < 3) return false;
  const t = el.transform || {};
  S.offsetSession = {
    elId: el.id, cam: cam || null,
    q: offsetQuatFor(el),
    center: new THREE.Vector3(t.x || 0, t.y || 0, t.z || 0),
    outline: outline.map((p) => [p[0], p[1]]),
    dist: 0, typed: '', typedPointer: null, error: null, appliedDist: 0
  };
  pauseOrbit();
  ensureOffsetPreview();
  const c = store.$('canvas'); if (c && c.style) c.style.cursor = 'crosshair';
  updateOffsetPreview();
  return true;
}


// S359: włączenie narzędzia Offset z zaznaczoną płytą od razu pokazuje obrys równoległy; bez płyty - podpowiedź.
export function startOffsetForSelection() {
  if (store.tool !== 'offset') return false;
  const el = store.selectedId ? store.getEl(store.selectedId) : null;
  if (el && el.type === 'panel') {
    if (S.offsetSession && S.offsetSession.elId === el.id) { updateOffsetPreview(); return true; }
    return startOffsetSession(el, null);
  }
  if (S.offsetSession) cancelOffset();
  showOffsetHud(i18nText('offset.hudIdle'), i18nText('offset.hintIdle'));
  return false;
}


export function cancelOffset() {
  S.offsetSession = null;
  if (S.offsetPreview) S.offsetPreview.visible = false;
  if (store.tool === 'offset') showOffsetHud(i18nText('offset.hudIdle'), i18nText('offset.hintIdle'));
  else showOffsetHud('', '');
  const c = store.$('canvas'); if (c && c.style && c.style.cursor === 'crosshair') c.style.cursor = '';
  resumeOrbit();
}


export function updateOffsetPreview() {
  const s = S.offsetSession;
  if (!s) return;
  const el = store.getEl(s.elId);
  if (!el || el.type !== 'panel') { cancelOffset(); return; }
  const typedVal = s.typed ? parseOffsetInput(s.typed) : null;
  const d = typedVal != null ? typedVal : s.dist;
  s.appliedDist = d;
  ensureOffsetPreview();
  const hz = Math.max(1, Number(el.thickness) || 18) / 2;
  setOffsetLinePoints(S.offsetBaseLine, s.outline, s.center, s.q, hz + 0.6);
  const res = offsetPanel(el, d);
  if (res.ok) {
    // nowy obrys: dla poly punkty lokalne + shift (stary środek obrysu), dla prostokąta nowe W×H
    const pts = res.poly ? res.poly.map((p) => [p[0] + res.shift.x, p[1] + res.shift.y]) : rectOutline(res.width, res.height);
    setOffsetLinePoints(S.offsetNewLine, pts, s.center, s.q, hz + 1.2);
    if (S.offsetNewLine && S.offsetNewLine.material && S.offsetNewLine.material.color) S.offsetNewLine.material.color.setHex(0xffb020);
    s.error = null;
  } else {
    if (S.offsetNewLine) S.offsetNewLine.visible = false;
    s.error = res.reason || 'tooSmall';
  }
  const main = s.typed ? fillTpl('offset.hudTyped', { v: s.typed }) : fillTpl('offset.hud', { d: store.round(d, 1) });
  const hint = s.error ? i18nText(offsetErrKey(s.error)) : (s.typed ? i18nText('offset.hintTyped') : i18nText('offset.hint'));
  showOffsetHud(main, hint);
}


export function updateOffsetPointer(e) {
  const c = store.$('canvas');
  if (!c || e.target !== c) return;
  if (!S.offsetSession) { if (c.style) c.style.cursor = 'crosshair'; return; }
  if (c.style) c.style.cursor = 'crosshair';
  const s = S.offsetSession;
  const v = quadView(e);
  if (!v) return;
  s.cam = v.cam;
  const el = store.getEl(s.elId);
  if (!el || el.type !== 'panel') { cancelOffset(); return; }
  const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(s.q).normalize();
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, s.center);
  setPointer(e);
  raycaster.setFromCamera(pointer, s.cam);
  const p = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(plane, p)) return;
  const rel = p.clone().sub(s.center);
  const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(s.q);
  const ay = new THREE.Vector3(0, 1, 0).applyQuaternion(s.q);
  const local = [rel.dot(ax), rel.dot(ay)];
  if (s.typed) {
    // ruch myszy (> 4 px) od momentu wpisania liczby wraca do sterowania myszą
    const pt = s.typedPointer;
    if (pt && Math.hypot((e.clientX || 0) - pt.x, (e.clientY || 0) - pt.y) < 4) return;
    s.typed = '';
    s.typedPointer = null;
  }
  const step = e.altKey ? FINE_STEP : SNAP_STEP; // Alt = 1 mm, domyślnie 10 mm
  s.dist = signedOffsetFromPoint(s.outline, local, step);
  updateOffsetPreview();
}


export function commitOffset() {
  const s = S.offsetSession;
  if (!s) return false;
  const el = store.getEl(s.elId);
  if (!el || el.type !== 'panel') { cancelOffset(); return false; }
  const typedVal = s.typed ? parseOffsetInput(s.typed) : null;
  const d = store.round(typedVal != null ? typedVal : s.dist, 1);
  const res = offsetPanel(el, d);
  if (!res.ok) { s.error = res.reason || 'tooSmall'; updateOffsetPreview(); return false; }
  if (Math.abs(d) < 1e-9) { cancelOffset(); return false; } // offset 0 nic nie zmienia - bez śmiecia w undo
  store.pushUndo(i18nText('offset.undo'));
  const floorBefore = panelWorldYRange(el); // S361: płyta stojąca na podłodze rośnie w górę (nie wchodzi w podłogę = fałszywy colliding)
  applyPanelOffset(el, d);
  if (floorBefore) anchorPanelOnFloor(el, floorBefore.minY);
  cancelOffset();
  if (store.hooks && typeof store.hooks.afterStateChange === 'function') store.hooks.afterStateChange();
  if (store.hooks && typeof store.hooks.refreshProps === 'function') store.hooks.refreshProps();
  updateDimensions();
  return true;
}


export function handleOffsetPointerDown(e, v) {
  if (S.offsetSession) { commitOffset(); return; }
  const hit = pick(e);
  let el = hit && hit.elId ? store.getEl(hit.elId) : null;
  if (!el || el.type !== 'panel') {
    // promień mógł trafić w łącznik/okucie - szukaj płyty pod kursorem
    el = null;
    if (v && v.cam) {
      setPointer(e);
      raycaster.setFromCamera(pointer, v.cam);
      const hits = raycaster.intersectObjects(panelMeshes, false);
      const h = hits.find((x) => isEffectivelyVisible(x.object) && x.object.userData && x.object.userData.elId);
      if (h) el = store.getEl(h.object.userData.elId);
    }
  }
  if (!el || el.type !== 'panel') {
    showOffsetHud(i18nText('offset.hudIdle'), i18nText('offset.err.notPanel'));
    return;
  }
  store.setPickedGroup(false);
  store.setMultiSelect([el.id]);
  setSelected(el.id);
  if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps();
  updateDimensions();
  startOffsetSession(el, v ? v.cam : null);
}


export function handleOffsetKey(e) {
  if (store.tool !== 'offset' || !S.offsetSession) return false;
  const tag = e.target && e.target.tagName ? String(e.target.tagName).toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return false;
  if (e.ctrlKey || e.metaKey) return false; // Ctrl+Z/Y itd. zostają dla undo/redo
  const k = e.key;
  if (k === 'Escape') { cancelOffset(); return true; }
  if (k === 'Enter') {
    if (S.offsetSession.typed) {
      const val = parseOffsetInput(S.offsetSession.typed);
      if (val == null) return true; // niepełny wpis (np. "-") - czekaj
      S.offsetSession.dist = val;
      S.offsetSession.typed = '';
      S.offsetSession.typedPointer = null;
      updateOffsetPreview();
    }
    commitOffset();
    return true;
  }
  if (k === 'Backspace') {
    S.offsetSession.typed = typedOffsetBackspace(S.offsetSession.typed);
    if (!S.offsetSession.typed) S.offsetSession.typedPointer = null;
    updateOffsetPreview();
    return true;
  }
  if (/^[0-9]$/.test(k) || k === '.' || k === ',' || k === '-') {
    const next = typedOffsetAppend(S.offsetSession.typed, k);
    if (next === S.offsetSession.typed) return true; // np. drugi minus/średnik - ignoruj
    S.offsetSession.typed = next;
    S.offsetSession.typedPointer = { x: e.clientX || 0, y: e.clientY || 0 };
    updateOffsetPreview();
    return true;
  }
  return false;
}
