import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from './fxaa.js';
import { resolveQuality, nextQuality, normalizeQualityProfile, DEFAULT_QUALITY, QUALITY_STORAGE_KEY, FAST_PIXEL_RATIO, computeFastDpr } from './quality.js';
import { BwShader } from './bw.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import * as store from './store.js';
import { createWalkDoors } from './walk-doors.js'; // S460: drzwi pokojowe w trybie chodzenia
import * as floorLib from './floor-library.js';
import { applyFloorLightmap, clearFloorLightmap, applySurfaceLightmap, clearSurfaceLightmap, wallAtlasUv, wallFromNormal, furnitureUv1ForGeometry, pickActiveLightmap, LIGHTMAP_LIGHT_POLICY } from './lightmap.js'; import { kitchenRunMembersOf } from './selection-hierarchy.js'; // S653/S660 + S693: baked ambient, zaznaczanie hierarchiczne
import { materialFor, preloadKrono, setCleanMaterials, setMicroEnabled } from './materials.js';
import { buildHinge } from './hinge.js';
import { drawerDims } from './drawer-systems.js';
import * as raytrace from './raytrace.js';
import { sunInfo } from './sun.js';
import { ceilingLightStrips, ceilingLightAreas, ceilingLightFills, ceilingLightColor, normalizeCeilingLight, CEILING_LIGHT_DEFAULT, CEILING_LIGHT_MAX_FILLS } from './ceiling-light.js';
import { cutPanelGeometry, polyPanelGeometry, cutoutPanelGeometry, panelHolesGeometry, pillowGeometry, addEdgeBands, addPolyEdgeBands, addCountertopJointMarkers } from './scene-geometry.js'; import { geometryFromMeshGeom, geometryFromObjectGroup, setElementMeshGeomProvider } from './csg-ops.js'; // S512/S678: elementy CSG + realna geometria brył
import { makeEdgeLines, wantsEdgeLines, edgeSourceOf, holeRingsForPanel, xrayEdgeGeometry } from './scene-edges.js';
import { connMaterial, collisionMaterial, lightMaterial, iconOutlineMaterial, runnerMaterial, xrayConnectorMaterial, XRAY_CONN_RENDER_ORDER, XRAY_CONN_SCALE } from './scene-materials.js';
import { addKlamka, makeHandleGroup, addHandleTo } from './scene-handles.js';
import { addDoorHardware } from './hardware-small.js';
import { connectorSpec, isConnType } from './connectors.js';
import { eccentricCamLayout } from './drilling.js';
import { connectorHolesForPanel, isShelfPanel } from './drilling.js';
import { windowDims, windowLayout } from './window-types.js';
import { SILL_DEPTH, SILL_OFFSET, SILL_THICK } from './window-sill.js';
import { garagePanelPose } from './garage-door.js';
import { liftPose, liftStrutPose } from './lift-pose.js';
import { buildBlatSegmentMeshes, blatSegmentWorldBox } from './scene-blat-segments.js'; // S408: blat L/U — bryły odcinków (deski)
import { liftStrutCount } from './aventos.js';
import { walkPickTap } from './walk-tap.js'; // S598: tap/klik w trybie chodzenia (lampki)
import { isLampElement, isCurtainElement, isCeilingLampElement, isSwitchElement, isCatElement, renderModelFor, renderModelFilenames, snapWallHang, wallHangOpeningConflicts } from './decorations.js';
import { createSceneDynamics } from './scene-dynamic.js'; const dynTracker = createSceneDynamics();
import { catArea, catVisualHeight, catVisualPose, catClipFor, stepCatWalk, createCatState, reactCatState, buildCatPath, buildCatCounterPath, playCatSound, CAT_MODEL, CAT_MODEL_YAW, CAT_VISUAL_SCALE } from './cat-walk.js';
import { tIn, getLang } from './i18n.js';
import { wallSurfaceMaterialOptions } from './wall-geometry.js';
import { tileSpecFor, tileGridFor, lamelSlatsFor, bandRangeFor } from './element-catalog.js'; import { drawZelligeTile } from './zellige-texture.js'; // S372: zellige na canvasie
import { withLightBusy } from './light-busy.js';
import { addLightFixtureParts, lightProfileFor } from './light-kit-3d.js';
import { lampEffectiveOn, screenNightOn } from './light-kit.js';
import { setupTvNewsScreen, registerTvNewsScreen, clearTvNewsScreens, animateTvNewsScreens, TV_NEWS_EMISSIVE } from './tv-news.js'; // S317: ekran TV z newsem
import { doorSwingLimit, doorSwingObstacles, drawerSlideLimit, doorMaxOpenAngleWithOpenDoors } from './door-swing.js';
import { SHARE_BOUNCE_ENABLED, collectBounceSpec } from './share-bounce.js';
import { styledFrontGroup } from './front-geometry.js';
import { createWalker, WALK_FOV, WALK_EYE_HEIGHT, WALK_PLAYER_RADIUS, walkBounds, walkStartPose, collectWalkObstacles, walkObstacleBox, resolveWalkPosition } from './walk-mode.js';
import { createMirrorSystem } from './mirror-planar.js'; // S407: lustro płaskie (planar reflection)
import { makeOrthoCam, orthoBasis, zoomOrthoToCursor, focusElement as focusElementImpl, elementAnchor as elementAnchorImpl } from './scene-camera-helpers.js';
import { getHingeEnv, refreshMirrorTextures, enhanceHingeMaterials } from './scene-hinge-helpers.js';
import { makeTextSprite, buildDimensionGroup, buildRoomDims, buildFurnitureDims, solidBox, furnitureDimsVisible } from './scene-dims.js';
import { tintCollidingGroup, bodyBox, addDrawerOrganizer, flatPolyXZ, polysOverlap2D } from './scene-mesh-helpers.js';
import { emptyHintAllowed } from './empty-hint-gate.js'; // S423: nakładka pustego stanu nie zasłania canvas przy Linii/Ołówku
import { buildRoomSketch } from './scene-room-sketch.js';
import { clampCameraY, collideCameraWalls } from './scene-camera-collision.js';
import { buildStudioEnv, skyGradientTexture } from './scene-env-helpers.js'; // S383: gradient nieba w tle ikon
import { createExterior, applyExteriorNight, makeWindowGlassMaterial, makeRoofGlassMaterial } from './scene-exterior.js'; // S399/S422b: otoczenie tylko przez okna (brak przełącznika)
import { syncExteriorPortal, applyExteriorStencil } from './exterior-portal.js'; // S422: otoczenie tylko przez okna (stencil portale)
import { computeConnectorAttachments, applyXrayConnHighlightImpl, setXrayConnFilterMode, getXrayConnFilterMode } from './scene-connector-helpers.js';
import { createPendingPanelHoles } from './scene-pending-holes.js';
import { pickWallHangSpot as pickWallHangSpotImpl } from './scene-wall-pick.js';
import { applyLayerVisibility as applyLayerVisibilityImpl } from './scene-layer-helpers.js';
import { makeAxesGroup, positionAxesGroup, makeGridHelper } from './scene-axes.js';
import { canRotateView as canRotateViewImpl, rotateView as rotateViewImpl, rotateViewStep as rotateViewStepImpl, snapViewToRightAngle as snapViewToRightAngleImpl, fitOrtho as fitOrthoImpl, dollyQuadPersp as dollyQuadPerspImpl, setupQuadCameras as setupQuadCamerasImpl, setViewImpl, frameIcon as frameIconImpl, hideHelpers as hideHelpersImpl, getCamState as getCamStateImpl, setCamState as setCamStateImpl, frameRoom as frameRoomImpl } from './scene-view.js';
import { clearCatPathCache, catStateFor, disposeCatRig, catPathFor, catBoxRaycast } from './scene-cat.js'; // S541: kot — pick po bbox
import { swingBoxFor as swingBoxForImpl, drawerMaxTravelFor as drawerMaxTravelForImpl } from './scene-swing.js';
import { isNightNow, raytraceEnvIntensity, setShareGrade as setShareGradeImpl, NIGHT_LIGHT_POLICY } from './scene-light-helpers.js'; // S698: polityka nocy
import { lightingPresetForScene, kelvinHex, applyLightingPresetLook } from './lighting-presets.js'; // S476: preset świateł sceny (ciepły key 3000–3200 K, fill 0.3)
import { syncContactShadows } from './contact-shadow.js'; // S476: cień kontaktowy (plama AO pod zabudową)
import { applyComposerSamples as applyComposerSamplesImpl, refreshRenderStats as refreshRenderStatsImpl } from './scene-quality-helpers.js';
import { ensureRenderModelsImpl } from './scene-models.js';
import { jump as jumpImpl, panCamera as panCameraImpl } from './scene-camera-move.js';
import { buildResizeHandles, gizmoAllowedInMode } from './resize-gizmo.js'; // S340: uchwyty rozciągania (gizmo)
import { createRotateGizmo, rotateTargetInfo } from './rotate-gizmo.js'; // S356: pierścienie obrotu (narzędzie Obróć)
import { createMoveGizmo, moveTargetInfo } from './move-gizmo.js'; // S450: strzałki przesuwania X/Y/Z przy zaznaczeniu
import { syncGuides } from './guides-scene.js'; // S352: linie pomocnicze (prowadnice)
import { syncLines } from './lines-scene.js'; // S419: linie (krawędzie) i płaszczyzny (twarze)
export { panelHolesGeometry };
export { isLampElement, isCurtainElement, isCeilingLampElement, isSwitchElement, isCatElement };

export let renderer, scene, camera, controls, raycaster, pointer;
let perspCam = null;
let orthoCam = null;
let activeView = 'persp';
const quadOrthos = { top: null, left: null, front: null };
let iconMode = false, glContextLost = false; // S521: glContextLost = utrata kontekstu WebGL (raytrace: brak WebGL2 vs context lost)
let roomIconMode = false; // miniatury pomieszczeń przykładowych: czyste jasne tło studyjne, bez HDRI
let composer = null;
let ssaoPass = null;
let bwPass = null;
// S266: filtr czarno-bialy w trybie 4 widokow — wlasny tor per kwadrant (scena -> OutputPass -> BwShader).
let quadBwSceneRT = null;
let quadBwLdrRT = null;
let quadBwOutputPass = null;
let quadBwPass = null;
let presGradePass = null;
let shareGradePass = null;
let fxaaPass = null;
// Jakość obrazu / adaptacja FPS (prezentacja + Widok kinowy):
let qualityProfile = DEFAULT_QUALITY; // 'auto' | 'high' | 'low' (localStorage stolarz_quality)
let autoTier = 2; // S735: start od tier 2 (DPR 1.0) zamiast max 1.5x — auto podnosi po >50 FPS; wczesniej start max dawal ~6x wolniejsza klatke w Prezentacji
let autoQState = { tier: 0, down: 0, up: 0, cooldown: 0 };
let lastQuality = null;
let shadowUpdates = 0; // ile razy zleciliśmy przerysowanie map cienia (statystyki/testy)
// S212: kolejka map cienia — zamiast renderować wszystkie naraz, aktualizujemy po jednym świetle na klatkę.
let shadowDirtyAll = false;
let shadowPending = new Set();
let sceneBuildIncomplete = false; // buildScene przerwany anulowaniem — następne zadanie dokończy przebudowę
let lastDeviceDpr = 1;
let qFrames = 0, qAccum = 0, qLastT = 0, qFps = 0, qWarmUntil = 0;
let lastStatsAt = 0;
let hemiLight = null;
let dirLight = null;
let ambientLight = null;
let sunLight = null;
let rayFillLight = null;
let daylightGroup = null; // światła dzienne z okien (miękkie SpotLighty pełniące rolę area lightów okien)
let daylightDefs = []; // otwory okienne (pozycja, kierunek do wnętrza, rozmiar) - wypełniane w updateRoom
export const elementGroups = new Map();
export const raycasterMeshes = [];
export const connectionMeshes = [];
export const panelMeshes = [];
export const handleMeshes = [];
export const doorPivots = new Map();
// S407: lustro płaskie — kamera odbita + render target (mirror-planar.js). Odbicie skaluje się z odległością.
const mirrorSystem = createMirrorSystem({
  getRenderer: () => renderer, getScene: () => scene, getCamera: () => camera,
  isDisabled: () => iconMode || roomIconMode || vrMode || !!(raytrace && raytrace.isActive && raytrace.isActive())
});
let exteriorGroup = null;
let exteriorGroundMat = null;
let exteriorSkyMat = null; // S422b: otoczenie zawsze włączone (maskowane stencil do okien)
function registerMirrorMeshes(root) { mirrorSystem.register(root); }
function updateMirrorProbe() { return mirrorSystem.update(); }
// S275/S399: otoczenie za oknem (grunt + kopuła nieba + drzewa/krzewy/płot/budynki) — moduł scene-exterior.js.
function ensureExterior() {
  if (!scene) return;
  if (!exteriorGroup) {
    const ex = createExterior(scene, { room: store.room, skyTexture: skyGradientTexture() });
    exteriorGroup = ex.group; exteriorGroundMat = ex.groundMat; exteriorSkyMat = ex.skyMat; try { applyExteriorStencil(exteriorGroup); } catch (e) {} // S422: otoczenie tylko w obszarze okien
  }
  // S297/S311/S422b: otoczenie zawsze włączone — poza oknami nic nie narysuje (maska stencil portali okien).
  exteriorGroup.visible = !!store.showRoom && !roomIconMode && !iconMode;
}
const coverParts = new Map(); // id elementu -> części rolety/żaluzji do animacji podnoszenia
const catRigs = new Map(); // S183: id elementu -> { group, sprite, canvas, tex } (dymek + grupa)
let catPathDirty = true;
const attachedConnectors = new Set();

// S130: otwory wiercone (CSG) w płytach liczone leniwie (S284: kolejka w scene-pending-holes.js).
const pendingPanelHoles = createPendingPanelHoles({ elementGroups, panelHolesGeometry, markShadowsDirty, raytrace });
export function pendingPanelHolesCount() { return pendingPanelHoles.count(); }

const modelCache = new Map();
const modelAnimations = new Map(); // S191: nazwa pliku -> klipy animacji z GLTF (dla kota)
const modelLoading = new Set();
let modelsRefreshRaf = 0; // S437: zbiorcza odbudowa sceny po wczytaniu partii modeli (54 GLB nie odbudowuje sceny 54 razy)
// S191: kot.glb jest skompresowany Draco (pełna jakość ragdoll-pet, ~2,3 MB).
const gltfLoader = new GLTFLoader();
try {
  const draco = new DRACOLoader();
  draco.setDecoderPath('./vendor/three/addons/libs/draco/gltf/');
  gltfLoader.setDRACOLoader(draco);
} catch (e) { /* starsze/przeglądarki bez dekodera - zwykłe GLB nadal działa */ }
// Ekrany monitorów/telewizorów (dekoracje): nocą delikatnie świecą, sterowane suwakiem jasności lampek.
// Model GLB telewizora ma ekran (przód bryły) na lokalnej +Z; mat16 to panel tylny (normalna -Z) — S333.
const SCREEN_MODELS = {
  'telewizor.glb': { material: 'mat16', normal: [0, 0, 1] }
};
// S204: maksymalna szerokość/głębokość modelu dekoracji w mm (wysokość pozostaje wg el.height).
const MODEL_MAX_WIDTH = { 'monstera-duza.glb': 1000 };
const SCREEN_NIGHT_EMISSIVE = 0x86b4e6;
const SCREEN_NIGHT_EMISSIVE_INTENSITY = 1.5;
const SCREEN_LIGHT_COLOR = 0x9fc6ff;
const SCREEN_LIGHT_BASE = 36000;
const SCREEN_LIGHT_BASE_PHOTO = 46000;
const SCREEN_LIGHT_RANGE = 1800;
// Domyślny mnożnik jasności listwy LED pod szafką wiszącą (emissive + światło punktowe).
// Ma być subtelna; suwak jasności lampek (0–200%) nadal skaluje ją od zera do 2× bazy.
const UNDER_CABINET_LED_SCALE = 0.35;
// Oświetlenie sufitowe LED (cove/halo): emissive taśm delikatny w dzień, mocniejszy nocą;
// nocą światło powierzchniowe RectAreaLight per taśma (S194) + max 2 delikatne światła wypełniające.
const CEILING_EMISSIVE_DAY = 0.35;
const CEILING_EMISSIVE_NIGHT = 2.2;
const CEILING_LIGHT_FILL_RANGE = 5200; // zasięg miękkiego światła wypełniającego (mm)
// S223: cove/karnisz — gradientowa poświata na suficie przy ścianach (wash), gaśnie ku środkowi pokoju.
const CEILING_WASH_DAY = 0.16; // widoczność gradientu w dzień (mnożnik jasności i lampFactor)
const CEILING_WASH_NIGHT = 0.565; // nocą równa poświata sufitu (ambient zamiast punktowych plam), bez przepaleń
const CEILING_WASH_DEPTH = 1500; // zasięg gradientu od ściany (mm)
const CEILING_WASH_FLOOR = 1.0; // równa poświata całego sufitu (gradient dają area lighty przy ścianach)
const CEILING_WALL_THICKNESS = 20; // grubość ściany/sufitu w scene.js (mm)
const CEILING_COVE_COLOR = 0xf2ece2; // biel/off-white profilu karnisza
let lastRtStatusText = '';
let rtBadgeShown = false; // czy w biezacym uruchomieniu ray tracingu pokazano juz plakietke (po pierwszej probce)
let rtCompiledMarked = false; // czy zapisano juz flage stolarz_rt_compiled w localStorage
// Warianty modeli dekoracji: live (lekki, widok roboczy) vs render (ładniejszy, tryb Foto/raytrace i eksport GLB do Blendera).
// Domyślnie scene używa wariantu live; renderModels włącza scene.setRenderModels(true) (np. ?render=1).
let renderModels = false;
export function isRenderModels() { return renderModels; }
export function setRenderModels(v) {
  const next = !!v; if (next === renderModels) return false; renderModels = next;
  if (next) { const needed = []; (store.state.elements || []).forEach((el) => { const mf = (el && el.type === 'model' && el.model) ? renderModelFor(el.model) : null; if (mf && needed.indexOf(mf) < 0 && !modelCache.has(mf) && !modelLoading.has(mf)) needed.push(mf); }); if (needed.length) loadModels(needed); } // S646: w Foto laduj tylko warianty render uzywane w scenie (bez calego katalogu i zbednych buildScene)
  if (scene) buildScene(); return true;
}
// Włącza warianty render i czeka, aż ich pliki GLB się wczytają (do eksportu/raytrace).
export function ensureRenderModels() {
  return ensureRenderModelsImpl({ setRenderModels, renderModelFilenames, modelCache, modelLoading, loadModels });
}

// S437: jedna odbudowa sceny na klatkę, gdy w tym samym czasie wczytuje się wiele modeli GLB.
function scheduleModelsRefresh() {
  if (modelsRefreshRaf) return;
  const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (f) => setTimeout(f, 16);
  modelsRefreshRaf = raf(() => {
    modelsRefreshRaf = 0;
    try { buildScene(); if (!iconMode) updateNightLights(); } catch (e) {}
  });
}
export function registerImportedModel(key, group) { if (!key || !group) return false; modelCache.set(key, group); modelAnimations.set(key, []); scheduleModelsRefresh(); return true; } export function hasImportedModel(key) { return modelCache.has(key); } // S623: model OBJ/FBX w cache sceny
// Ładuje modele GLB (dekoracje) i odświeża scenę po załadowaniu.
export function loadModels(filenames) {
  (filenames || []).forEach((filename) => {
    if (!filename || modelCache.has(filename) || modelLoading.has(filename)) return;
    modelLoading.add(filename);
    gltfLoader.load('models/' + filename, (gltf) => {
      modelCache.set(filename, gltf.scene);
      modelAnimations.set(filename, gltf.animations || []);
      modelLoading.delete(filename); if (!modelLoading.size) scheduleModelsRefresh(); // S646: jedna przebudowa sceny po wczytaniu calej paczki modeli
    }, undefined, () => { modelLoading.delete(filename); });
  });
}

// ---- Jakość obrazu: MSAA w composerze, SSAO, DPR, cienie, adaptacja FPS ----
// Zleca przerysowanie map cienia (shadowMap.autoUpdate=false). Wywoływane po każdej zmianie sceny/światła.
export function markShadowsDirty() {
  try { dynTracker.markDirty(); } catch (e) {} // S665: każda zmiana sceny/światła unieważnia klatkę bramki (S647)
  if (!renderer) return;
  if (fastRender) { renderer.shadowMap.needsUpdate = false; return; } // S211: w Szybkim cienie nie istnieja
  // S212: nie zlecamy wszystkich map cieni w jednej klatce — oznaczamy komplet do odświeżenia,
  // a pumpShadowQueue() oddaje po jednym świetle na klatkę (między klatkami UI żyje).
  if (!shadowDirtyAll) shadowUpdates++;
  shadowDirtyAll = true;
  renderer.shadowMap.needsUpdate = false;
}

// Zbiera światła rzucające cień i wyłącza im autoUpdate (cieniami sterujemy per światło).
function collectShadowLights() {
  const arr = [];
  if (!scene) return arr;
  scene.traverse((o) => {
    if (!o.isLight || !o.castShadow || !o.shadow) return;
    if (o.shadow.autoUpdate !== false) o.shadow.autoUpdate = false;
    arr.push(o);
  });
  return arr;
}

// S212: budżetowany render map cienia. Wywoływane na początku renderFrame — ustawia needsUpdate
// tylko dla jednego światła (PointLight = 6 ścian), reszta czeka na kolejne klatki.
export function pumpShadowQueue() {
  if (!renderer || fastRender || !renderer.shadowMap.enabled) return 0;
  if (raytrace.isActive && raytrace.isActive()) return 0;
  if (shadowDirtyAll) {
    shadowDirtyAll = false;
    shadowPending = new Set(collectShadowLights());
  }
  if (!shadowPending.size) return 0;
  let done = 0;
  while (shadowPending.size) {
    const light = shadowPending.values().next().value;
    shadowPending.delete(light);
    if (!light || !light.shadow || !light.castShadow) continue;
    if (light.visible === false || (typeof light.intensity === 'number' && light.intensity <= 0)) {
      // światło wyłączone (np. dzień): nie marnujemy klatki na jego mapę cienia
      light.shadow.needsUpdate = false;
      continue;
    }
    light.shadow.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
    done++;
    break; // 1 światło na klatkę (budżet ~ ułamki sekundy na mapę 512/2048)
  }
  return done;
}

function wantsSsaoNow() {
  if (iconMode || roomIconMode) return !!roomIconMode;
  if (photoreal) return true;
  if (shareEnvTexture) return false;
  if (store.workMode !== 'presentation') return false; if (qualityProfile !== 'high') return false; // S735: SSAO w Prezentacji tylko przy jawnej 'Wysokiej jakosci' (Auto/Niska w Normalnym = bez SSAO — glowny koszt ~6x wolniejszej klatki)
  const night = isNightNow() && !shareEnvTexture;
  return !night;
}

function applyComposerSamples(samples) { applyComposerSamplesImpl(composer, samples); }
export function isMobileLike() { try { return /(android|iphone|ipad|ipod|mobile)/i.test((typeof navigator !== 'undefined' && navigator.userAgent) || ''); } catch (e) { return false; } } export function isTvUltraLight() { try { return typeof document !== 'undefined' && document.body && document.body.classList.contains('tv-mode'); } catch (e) { return false; } }
function effectiveQuality() {
  const tvLight = isTvUltraLight(); const iconLike = iconMode || roomIconMode;
  const presentation = iconLike ? true : store.workMode === 'presentation';
  const prof = iconLike ? 'high' : qualityProfile;
  const wantSsao = iconLike ? !!roomIconMode : wantsSsaoNow();
  const q = resolveQuality({
    profile: prof,
    tier: autoTier,
    deviceDpr: (typeof window !== 'undefined' && window.devicePixelRatio) || 1,
    presentation,
    wantSsao
  });
  if (fastRender) {
    // S211: tryb Szybki - niski DPR, bez MSAA/SSAO/FXAA i bez map cienia
    q.dpr = computeFastDpr((typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    q.msaa = 0; q.ssao = false; q.fxaa = false; q.shadowSize = 0;
  }
  if (tvLight) { q.dpr = 1; q.msaa = 0; q.ssao = false; q.fxaa = false; q.shadowSize = 0; } // S528: TV zawsze 1:1, bez postprocessingu i cieni
  const mobileLike = isMobileLike(); // S540: telefon — DPR ≤ 1.5, mniej MSAA; tryb Szybki i tak ma 0.75. Desktop bez zmian.
  if (mobileLike) { if (!iconLike) q.dpr = Math.min(q.dpr, 1.5); if (q.msaa > 2) q.msaa = 2; }
  const caps = renderer.capabilities || {};
  const maxSamples = caps.isWebGL2 ? (caps.maxSamples || 0) : 0;
  let msaa = q.msaa;
  if (maxSamples < 2) msaa = 0;
  else msaa = Math.min(msaa, maxSamples);
  let fxaa = q.fxaa;
  if (q.msaa > 0 && msaa === 0) fxaa = true; // GPU bez MSAA -> FXAA jako fallback
  return { profile: prof, tier: q.tier, dpr: q.dpr, msaa, msaaRequested: q.msaa, ssao: q.ssao, shadowSize: q.shadowSize, fxaa, presentation };
}

function applyQuality() {
  if (!renderer) return;
  if (raytrace.isActive && raytrace.isActive()) return; // pathtracer rzadzi własną rozdzielczością
  const q = effectiveQuality();
  // W VR nie ruszamy pixelRatio ani kompozytora/SSAO/FXAA (render idzie prosto na warstwę XR; zmiana RT w trakcie sesji psuje obraz).
  if (!vrMode) {
    if (Math.abs(renderer.getPixelRatio() - q.dpr) > 1e-4) renderer.setPixelRatio(q.dpr);
    if (composer) {
      if (Math.abs((composer._pixelRatio || 0) - q.dpr) > 1e-4) composer.setPixelRatio(q.dpr);
      applyComposerSamples(q.msaa);
    }
    if (ssaoPass) {
      ssaoPass.enabled = !!q.ssao;
      const wrap = store.$('viewport-wrap');
      if (wrap) ssaoPass.setSize(wrap.clientWidth || 2, wrap.clientHeight || 2);
    }
    if (fxaaPass) {
      fxaaPass.enabled = !!q.fxaa;
      const cw = renderer.domElement ? renderer.domElement.width : 1;
      const ch = renderer.domElement ? renderer.domElement.height : 1;
      fxaaPass.uniforms.resolution.value.set(1 / Math.max(1, cw), 1 / Math.max(1, ch));
    }
    // mapa cienia słońca: w VR zostaje rozmiar ustawiony przy wejściu (1024), nie nadpisujemy go jakością 2D
    if (q.shadowSize > 0 && sunLight && sunLight.shadow.mapSize.x !== q.shadowSize) {
      sunLight.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
      markShadowsDirty();
    }
  }
  lastQuality = q;
  refreshRenderStats();
}
export function getQualityProfile() { return qualityProfile; }
export function setQualityProfile(p) {
  qualityProfile = normalizeQualityProfile(p);
  try { localStorage.setItem(QUALITY_STORAGE_KEY, qualityProfile); } catch (e) {}
  autoTier = 2; // S735: start auto od DPR 1.0 (tier 2), nie od max 1.5x
  autoQState = { tier: 0, down: 0, up: 0, cooldown: 0 };
  resetQualityMeter();
  applyQuality();
  const s = refreshRenderStats();
  if (typeof window !== 'undefined' && window.dispatchEvent) {
    try { window.dispatchEvent(new CustomEvent('stolarz-quality', { detail: s })); } catch (e) {}
  }
  return qualityProfile;
}
export function getRenderStats() {
  if (!renderer) return null;
  const q = lastQuality || {};
  const cv = renderer.domElement;
  const rt = composer && composer.renderTarget1;
  const iconLike = iconMode || roomIconMode;
  return {
    profile: iconLike ? 'high' : qualityProfile,
    tier: (!iconLike && qualityProfile === 'auto') ? autoTier : -1,
    autoTier,
    dpr: Math.round(renderer.getPixelRatio() * 1000) / 1000,
    width: cv ? cv.width : 0,
    height: cv ? cv.height : 0,
    targetWidth: rt ? rt.width : 0,
    targetHeight: rt ? rt.height : 0,
    msaa: rt ? rt.samples : 0,
    msaaRequested: q.msaaRequested != null ? q.msaaRequested : 0,
    ssao: !!(ssaoPass && ssaoPass.enabled),
    shadowSize: (sunLight && sunLight.shadow.mapSize.x) || 0,
    shadowAutoUpdate: !!(renderer.shadowMap && renderer.shadowMap.autoUpdate),
    shadowUpdates,
    fxaa: !!(fxaaPass && fxaaPass.enabled),
    fps: Math.round(qFps * 10) / 10,
    mode: store.workMode,
    presentation: store.workMode === 'presentation',
    raytracing: !!(raytrace.isActive && raytrace.isActive()),
    fast: fastRender,
    hdri: false,
    toneMapping: renderer.toneMapping,
    exposure: Math.round(renderer.toneMappingExposure * 1000) / 1000,
    shadowMap: !!(renderer.shadowMap && renderer.shadowMap.enabled),
    deviceDpr: Math.round(((typeof window !== 'undefined' && window.devicePixelRatio) || 1) * 1000) / 1000
  };
}

function refreshRenderStats() { return refreshRenderStatsImpl(getRenderStats); }

function resetQualityMeter() {
  qFrames = 0; qAccum = 0; qLastT = 0; qFps = 0;
  qWarmUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 3500;
}

function qualitySample(fps) {
  qFps = fps;
  if (iconMode || roomIconMode) return autoQState;
  if (qualityProfile !== 'auto') return autoQState;
  if (store.workMode !== 'presentation') return autoQState;
  if (raytrace.isActive && raytrace.isActive()) return autoQState;
  const next = nextQuality(autoQState, fps);
  autoQState = { tier: next.tier, down: next.down, up: next.up, cooldown: next.cooldown };
  if (next.changed) {
    autoTier = next.tier;
    applyQuality();
  }
  refreshRenderStats();
  return autoQState;
}

function qualityTick() {
  const now = performance.now();
  if (now - lastStatsAt > 500) { lastStatsAt = now; refreshRenderStats(); }
  if (!qLastT) { qLastT = now; return; }
  const dt = now - qLastT;
  qLastT = now;
  if (dt <= 0 || dt > 1000) { qFrames = 0; qAccum = 0; return; } // karta w tle / długa pauza
  if ((raytrace.isActive && raytrace.isActive()) || modelsLoading() || (typeof document !== 'undefined' && document.hidden)) {
    qFrames = 0; qAccum = 0; return;
  }
  if (now < qWarmUntil) return; // rozgrzewka (kompilacja shaderów, wczytywanie modeli)
  qFrames++; qAccum += dt;
  if (qAccum >= 1500) {
    const fps = (qFrames * 1000) / qAccum;
    qFrames = 0; qAccum = 0;
    qualitySample(fps);
  }
}

// Po zmianie trybu pracy (edytor/prezentacja/rzut): reset pomiaru i przeliczenie jakości.
export function onWorkModeChange() {
  resetQualityMeter();
  applyQuality();
  refreshRenderStats();
}

let rectAreaLibReady = false;
function ensureRectAreaLightLib() {
  if (rectAreaLibReady) return;
  try { RectAreaLightUniformsLib.init(); rectAreaLibReady = true; } catch (e) { /* fallback: bez LTC */ }
}
export function initThree() { if (typeof window !== 'undefined') { if (window.__stolarzInitThreeDone) { console.warn('[scene] initThree pominiety (S529)'); return; } window.__stolarzInitThreeDone = true; (window.__stolarzBootStats = window.__stolarzBootStats || { boot: 0, initThree: 0, buildScene: 0 }).initThree++; } // S529
  const tvLight = isTvUltraLight(); // S528: TV = ultra-light (PBR/HDRI/cienie off, DPR 1, antialias off, limit tekstur 1024)
  if (tvLight) { try { setMicroEnabled(false); } catch (e) {} }
  // S621: preloadKrono() usunięte z initThree — tekstury Kronospan ładowane na żądanie (materials.js, gdy dekor jest użyty)
  ensureRectAreaLightLib(); // LTC textures dla RectAreaLight (S194) — raz, przed kompilacją materiałów
  renderer = new THREE.WebGLRenderer({ canvas: store.$('canvas'), antialias: !tvLight });
  renderer.setPixelRatio(tvLight ? 1 : Math.min(window.devicePixelRatio, 2));
  if (tvLight) { try { const caps = renderer.capabilities || {}; if ((caps.maxTextureSize || 0) > 1024) caps.maxTextureSize = 1024; caps.maxAnisotropy = 1; } catch (e) {} } // limit tekstur na TV
  renderer.shadowMap.enabled = !tvLight;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Cienie liczymy tylko po zmianach sceny/oświetlenia (markShadowsDirty) — scena w prezentacji jest statyczna.
  renderer.shadowMap.autoUpdate = false;
  markShadowsDirty();
  qualityProfile = normalizeQualityProfile((() => { try { return localStorage.getItem(QUALITY_STORAGE_KEY); } catch (e) { return null; } })());
  lastDeviceDpr = window.devicePixelRatio || 1;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x17181c);
  scene.fog = new THREE.Fog(0x17181c, 4000, 12000);

  // near=10, far=20000 (zamiast 0.1/30000) — dużo lepsza precyzja bufora głębi (koniec z migotaniem z-fighting)
  perspCam = new THREE.PerspectiveCamera(50, 1, 20, 300000);
  perspCam.position.set(1400, 1200, 1600);
  orthoCam = new THREE.OrthographicCamera(-1500, 1500, 1500, -1500, 10, 40000);
  camera = perspCam;

  hemiLight = new THREE.HemisphereLight(0xffffff, 0x33333a, 0.9);
  scene.add(hemiLight);
  ambientLight = new THREE.AmbientLight(0xffffff, 0.3); // bazowe światło, żeby wnętrze zamkniętego pokoju nie było czarne (też w raytrace)
  scene.add(ambientLight);
  // Wypełnienie dla pathtracera (AmbientLight nie jest przez niego obsługiwany):
  // niewidoczne w normalnym renderze (visible=false), ale generator pathtracera je zbiera.
  rayFillLight = new THREE.PointLight(0xfff2e2, 0, 0, 2);
  rayFillLight.visible = false;
  scene.add(rayFillLight);
  dirLight = new THREE.DirectionalLight(0xffffff, 1.6);
  dirLight.position.set(1200, 2200, 1400);
  dirLight.castShadow = false; // wypełniające — cienie rzuca słońce (sunLight), żeby zmieniały położenie
  dirLight.userData.isFillLight = true; // w raytrace pomijane (światło wypełniające, nie źródło)
  scene.add(dirLight);
  sunLight = new THREE.DirectionalLight(0xffffff, 0);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -5000; sunLight.shadow.camera.right = 5000;
  sunLight.shadow.camera.top = 5000; sunLight.shadow.camera.bottom = -5000;
  sunLight.shadow.camera.near = 100;
  sunLight.shadow.camera.far = 15000;
  sunLight.shadow.camera.updateProjectionMatrix(); // wymagane po zmianie frustum — inaczej mapa cienia jest pusta
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 1.5;
  scene.add(sunLight);
  scene.add(sunLight.target);
  // środowisko (odbicia PBR) — potrzebne m.in. dla materiału „lustro"
  if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
  if (!envTexture) envTexture = pmrem.fromScene(buildStudioEnv(), 0.05).texture;
  scene.environment = envTexture;
  scene.environmentIntensity = 0.5;

  updateGrid();
  initAxes();

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 400, 0);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.55;
  controls.minDistance = 200;
  controls.maxDistance = 80000;
  // LPM na pustym tle = przesuwanie widoku (pan); na obiekcie interaction wyłącza OrbitControls (pauseOrbit).
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  // dotyk: 1 palec = obrót kamery (na elemencie przeciąganie — interaction wyłącza OrbitControls),
  // 2 palce = zoom + przesuwanie (pan)
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  // S250: rozgladanie w trybie chodzenia — przeciagniecie LPM (mysz) albo palcem po scenie (prawa strona).
  const walkCanvas = renderer.domElement;
  walkCanvas.addEventListener('pointerdown', (e) => {
    if (!walker) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
    if (isTouch) {
      walkTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { walkCanvas.setPointerCapture(e.pointerId); } catch (err) {}
      if (walkTouches.size >= 2) {
        // S250: pinch dwoma palcami na scenie (prawa strona) = lornetka (FOV 66 -> 35), nie obrot.
        const pts = Array.from(walkTouches.entries()).slice(0, 2);
        const dist = Math.hypot(pts[0][1].x - pts[1][1].x, pts[0][1].y - pts[1][1].y);
        walkPinch = { ids: [pts[0][0], pts[1][0]], startDist: Math.max(1, dist), startFov: walker.fovTarget };
        walkLookPointer = null;
        e.preventDefault();
        return;
      }
    }
    if (walkLookPointer != null) return;
    walkLookPointer = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, touch: isTouch };
    try { walkCanvas.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  walkCanvas.addEventListener('pointermove', (e) => {
    if (!walker) return;
    if (walkTouches.has(e.pointerId)) walkTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (walkPinch && walkPinch.ids.indexOf(e.pointerId) >= 0) {
      const a = walkTouches.get(walkPinch.ids[0]), b = walkTouches.get(walkPinch.ids[1]);
      if (a && b) {
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        walker.setFov(walkPinch.startFov * walkPinch.startDist / Math.max(1, dist));
      }
      e.preventDefault();
      return;
    }
    if (!walkLookPointer || e.pointerId !== walkLookPointer.id) return;
    const dx = e.clientX - walkLookPointer.x, dy = e.clientY - walkLookPointer.y;
    walkLookPointer.x = e.clientX; walkLookPointer.y = e.clientY;
    if (Math.hypot(e.clientX - walkLookPointer.sx, e.clientY - walkLookPointer.sy) > 6) walkLookPointer.moved = true;
    walker.look(dx, dy, walkLookPointer.touch);
    applyWalkCamera();
    e.preventDefault();
  });
  const endWalkLook = (e) => {
    const pid = e ? e.pointerId : null;
    // S275: tapniecie (bez przeciagania) w trybie chodzenia otwiera/zamyka okno lub drzwi pod palcem.
    if (e && e.type === 'pointerup' && walkLookPointer && pid === walkLookPointer.id && !walkLookPointer.moved && !walkPinch) {
      const opHit = pickOpeningAtClient(e.clientX, e.clientY);
      if (opHit) toggleOpening(opHit); else { const doorId = walkDoors && walkDoors.pickRoomDoorAtClient(e.clientX, e.clientY); if (doorId) walkDoors.toggleRoomDoor(doorId); else { const wt = walkPickTap({ clientX: e.clientX, clientY: e.clientY, rect: walkCanvas.getBoundingClientRect(), camera, meshes: raycasterMeshes, visible: vrVisible }); if (wt) applyWalkTap(wt); } } // S598: tap w lampkę (także telefon)
    }
    if (pid != null && walkTouches.has(pid)) walkTouches.delete(pid);
    if (walkPinch && pid != null && walkPinch.ids.indexOf(pid) >= 0) {
      const otherId = walkPinch.ids[0] === pid ? walkPinch.ids[1] : walkPinch.ids[0];
      walkPinch = null;
      const other = walkTouches.get(otherId);
      walkLookPointer = other ? { id: otherId, x: other.x, y: other.y, touch: true } : null;
    } else if (walkLookPointer && (pid == null || pid === walkLookPointer.id)) {
      walkLookPointer = null;
    }
    if (pid != null) { try { walkCanvas.releasePointerCapture(pid); } catch (err) {} }
  };
  walkCanvas.addEventListener('pointerup', endWalkLook);
  walkCanvas.addEventListener('pointercancel', endWalkLook);
  // S301: zgubione pointerup (pilot/wskaznik Samsunga) nie moze zostawiac aktywnego 'walkLookPointer'.
  walkCanvas.addEventListener('lostpointercapture', (e) => {
    if (!walker || !e) return;
    const pid = e.pointerId;
    if (pid != null && walkTouches.has(pid)) walkTouches.delete(pid);
    if (walkPinch && pid != null && walkPinch.ids.indexOf(pid) >= 0) walkPinch = null;
    if (walkLookPointer && (pid == null || walkLookPointer.id === pid)) walkLookPointer = null;
  });
  // S250: kółko w trybie chodzenia — w górę/dół krok do przodu/tyłu (~0.25 m na klik, z hamowaniem);
  // Shift+kółko = lornetka (FOV 66 -> 35). Zoom orbity/quad nie dziala w chodzeniu.
  walkCanvas.addEventListener('wheel', (e) => {
    if (!walker) return;
    e.preventDefault();
    if (e.shiftKey) walker.zoomByWheel(e.deltaY);
    else walker.wheel(e.deltaY);
  }, { passive: false });
  // Po ręcznym obrocie (PPM / 1 palec) dociągnij widok do najbliższego 90°, jeśli jest blisko.
  controls.addEventListener('end', () => {
    if (!canRotateView()) return;
    // Dokończ od razu resztkę bezwładności tłumienia, żeby snap ocenił finalny kąt.
    const damp = controls.enableDamping;
    if (damp) {
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = damp;
    }
    snapViewToRightAngle();
  });

  raycaster = new THREE.Raycaster();
  pointer = new THREE.Vector2();
  updateSize();
  // MSAA w compositorze (WebGL2): domyślny target EffectComposer nie ma próbek, więc antialias renderera nie działał.
  const composerRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true }); // S422: stencil dla portali otoczenia
  composer = new EffectComposer(renderer, composerRT);
  composer.addPass(new RenderPass(scene, camera));
  ssaoPass = new SSAOPass(scene, camera, store.$('viewport-wrap').clientWidth, store.$('viewport-wrap').clientHeight);
  // AO (kontaktowe cienie w narożnikach/meandrach) w jednostkach mm sceny
  ssaoPass.kernelRadius = 50;
  ssaoPass.minDistance = 1;
  ssaoPass.maxDistance = 150;
  ssaoPass.enabled = false;
  composer.addPass(ssaoPass);
  composer.addPass(new OutputPass());
  presGradePass = new ShaderPass(PresGradeShader);
  presGradePass.enabled = false;
  composer.addPass(presGradePass);
  shareGradePass = new ShaderPass(ShareGradeShader);
  shareGradePass.enabled = false;
  composer.addPass(shareGradePass);
  bwPass = new ShaderPass(BwShader);
  bwPass.enabled = false;
  composer.addPass(bwPass);
  // FXAA na końcu łańcucha (tryb Niska / fallback bez MSAA) — działa na gotowym obrazie LDR.
  fxaaPass = new ShaderPass(FXAAShader);
  fxaaPass.enabled = false;
  composer.addPass(fxaaPass);
  composer.setSize(store.$('viewport-wrap').clientWidth, store.$('viewport-wrap').clientHeight);
  // S250b: niezawodne przeliczanie kanwy przy zmianach layoutu (Prezentacja/kinowy/panele) — zwlaszcza Firefox,
  // gdzie samo zdarzenie resize bywa spoznione lub nie przychodzi po zmianie klas body.
  if (typeof ResizeObserver !== 'undefined') {
    const wrapEl = store.$('viewport-wrap');
    if (wrapEl) { const ro = new ResizeObserver(() => { updateSize(); }); ro.observe(wrapEl); }
  }
  // S250b: po utracie/odzyskaniu kontekstu WebGL odswiez cienie/jakosc/rozmiar (Firefox potrafi zgubic bufor).
  // S521: flaga utraty kontekstu — raytrace rozroznia "brak WebGL2" od "context lost" (mylny komunikat w lazienkach).
  renderer.domElement.addEventListener('webglcontextlost', (e) => { try { e.preventDefault(); } catch (err) {} glContextLost = true; }, false);
  renderer.domElement.addEventListener('webglcontextrestored', () => { glContextLost = false; try { markShadowsDirty(); applyQuality(); updateSize(); } catch (err) {} }, false);
  setPhotoreal(false);
  applyQuality();
  window.__renderStats = getRenderStats();
  // S211: HDRI ladujemy leniwie - dopiero w trybie Foto/raytrace (szybszy start w trybie Normalny/Szybki).

  // Zoom w widoku 2×2: działa w każdym kwadrancie (ortho skalowanie frustum, perspektywa dolly).
  renderer.domElement.addEventListener('wheel', (e) => {
    const rect = renderer.domElement.getBoundingClientRect();
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    const factor = e.deltaY > 0 ? 1.1 : 0.9;
    if (activeView === 'quad') {
      // w 2×2 zoom obsługuje własny handler (per kwadrant, podąża za kursorem w rzutach)
      const left = px < rect.width / 2, top = py < rect.height / 2;
      const qw = rect.width / 2, qh = rect.height / 2;
      const ox = left ? 0 : qw, oy = top ? 0 : qh;
      const ndcX = ((px - ox) / qw) * 2 - 1;
      const ndcY = 1 - ((py - oy) / qh) * 2;
      if (top && left) zoomOrthoToCursor(quadOrthos.top, null, ndcX, ndcY, factor);
      else if (top && !left) zoomOrthoToCursor(quadOrthos.left, null, ndcX, ndcY, factor);
      else if (!top && left) zoomOrthoToCursor(quadOrthos.front, null, ndcX, ndcY, factor);
      else dollyQuadPersp(factor);
    } else if (activeView !== 'persp') {
      // pojedynczy widok płaski (góra/przód/bok): zoom podąża za kursorem
      const ndcX = (px / rect.width) * 2 - 1;
      const ndcY = 1 - (py / rect.height) * 2;
      zoomOrthoToCursor(orthoCam, controls.target, ndcX, ndcY, factor);
    }
    e.preventDefault();
  }, { passive: false });
}

const pressedKeys = new Set();
export function setKey(code, down) { if (down) pressedKeys.add(code); else pressedKeys.delete(code); }

// S250: tryb chodzenia (pierwsza osoba) w Prezentacji. walker = null poza trybem.
let walker = null;
let walkDoors = null; // S460: helper otwierania drzwi pokojowych w chodzeniu (moduł walk-doors.js)
let walkSaved = null;      // S334: widok orbity sprzed wejscia w chodzenie (przywracany po wyjsciu; zgubione w refaktorze S326)
let walkLastT = 0;
let walkLookPointer = null; // aktywny palec/kursor rozgladania na canvasie
const walkTouches = new Map(); // aktywne dotkniecia na canvasie (pinch dwoma palcami = lornetka)
let walkPinch = null;         // { ids:[a,b], startDist, startFov } — trwajacy pinch

export function isWalking() { return !!walker; }
export function getWalkInfo() {
  if (!walker) return null;
  const st = walker.state();
  st.fov = perspCam ? perspCam.fov : st.fov;
  st.camY = camera ? camera.position.y : null;
  st.obstacles = walker.obstacles.length;
  st.bounds = walker.bounds || null;
  return st;
}

// Wchodzi/wychodzi z trybu chodzenia. Wejscie: kamera na wysokosci oczu (1,6 m), FOV 66,
// start przy kamerze Prezentacji (rzutowanej do wnetrza) i wzrok w glab pokoju.
// Wyjscie: przywraca poprzedni widok orbity (pozycja, cel, FOV).
export function setWalkMode(on) {
  if (!perspCam || !controls) return false;
  if (on) {
    if (walker) return true;
    if (store.workMode !== 'presentation' && store.workMode !== 'furniture') return false; // S581: chodzenie takze w Pokoju (wylaczone w Rzucie/Meblu)
    if (!walkDoors) walkDoors = createWalkDoors({ getRenderer: () => renderer, getCamera: () => camera, getRaycaster: () => raycaster, getMeshes: () => raycasterMeshes, store, getWalker: () => walker, elementWorldBox, walkObstacleBox, collectWalkObstacles, raytrace, refreshProps: store.hooks && store.hooks.refreshProps });
    if (camera !== perspCam) setView('persp'); // chodzenie zawsze w perspektywie
    walkSaved = {
      pos: perspCam.position.clone(),
      target: controls.target.clone(),
      fov: perspCam.fov,
      order: perspCam.rotation.order
    };
    const room = store.room || {};
    const dir = new THREE.Vector3().subVectors(controls.target, perspCam.position);
    const pose = walkStartPose({
      room,
      openings: store.openings || [],
      cam: { x: perspCam.position.x, z: perspCam.position.z, dir: { x: dir.x, z: dir.z } }
    });
    const obstacles = walkDoors.buildWalkObstacles();
    const bounds = walkBounds(room, undefined, store.openings || []); // S373: lzejsze podejscie do drzwi/bramy
    const eye = Math.min(WALK_EYE_HEIGHT, Math.max(600, (Number(room.height) || 2400) - 200));
    pressedKeys.clear(); // S301: klawisz trzymany przed wejsciem (albo keyup zgubiony na pilocie) nie rusza sam
    walker = createWalker({
      x: pose.x, z: pose.z, yaw: pose.yaw, pitch: pose.pitch,
      eye, bounds, obstacles, radius: WALK_PLAYER_RADIUS, keys: pressedKeys
    });
    const start = resolveWalkPosition(walker.x, walker.z, walker.radius, bounds, obstacles);
    walker.x = start.x; walker.z = start.z;
    controls.enabled = false;
    perspCam.fov = WALK_FOV;
    perspCam.rotation.order = 'YXZ';
    perspCam.updateProjectionMatrix();
    walkLookPointer = null;
    walkTouches.clear();
    walkPinch = null;
    walkLastT = 0;
    applyWalkCamera();
    return true;
  }
  if (!walker) return false;
  walker = null;
  if (walkLookPointer && renderer && renderer.domElement) {
    try { renderer.domElement.releasePointerCapture(walkLookPointer.id); } catch (err) {}
  }
  walkLookPointer = null;
  walkTouches.clear();
  walkPinch = null;
  pressedKeys.clear();
  if (walkSaved) {
    perspCam.position.copy(walkSaved.pos);
    controls.target.copy(walkSaved.target);
    perspCam.fov = walkSaved.fov;
    perspCam.rotation.order = walkSaved.order || 'XYZ';
    perspCam.updateProjectionMatrix();
    walkSaved = null;
  }
  controls.enabled = true;
  controls.update();
  return true;
}

function applyWalkCamera() {
  if (!walker || !perspCam) return;
  perspCam.position.set(walker.x, walker.eye, walker.z);
  perspCam.rotation.set(walker.pitch, walker.yaw, 0, 'YXZ');
  const fov = walker.fov;
  if (Math.abs(perspCam.fov - fov) > 1e-4) { perspCam.fov = fov; perspCam.updateProjectionMatrix(); }
  perspCam.updateMatrixWorld(true);
}

function updateWalk() {
  if (!walker) return;
  const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const dt = walkLastT ? (now - walkLastT) / 1000 : 0;
  walkLastT = now;
  if (dt > 0) walker.step(dt);
  applyWalkCamera();
}
export function walkSetJoy(mx, mf) { if (walker) walker.setJoy(mx, mf); }
export function walkToggleCrouch() { if (!walker) return false; const c = walker.toggleCrouch(); applyWalkCamera(); return c; }
// S301: OK na pilocie w trybie chodzenia — otworz/zamknij drzwi lub okno na wprost (srodek ekranu).
export function walkInteract() {
  if (!walker || !renderer || !renderer.domElement || !renderer.domElement.getBoundingClientRect) return false;
  const r = renderer.domElement.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const op = pickOpeningAtClient(r.left + r.width / 2, r.top + r.height / 2);
  if (op) { toggleOpening(op); return true; }
  const doorId = walkDoors && walkDoors.pickRoomDoorAtClient(r.left + r.width / 2, r.top + r.height / 2);
  if (doorId) { walkDoors.toggleRoomDoor(doorId); return true; }
  const wt = walkPickTap({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, rect: r, camera, meshes: raycasterMeshes, visible: vrVisible }); // S598: lampka/zasłona/przełącznik pod celownikiem
  return !!(wt && applyWalkTap(wt));
}
function applyWalkTap(t) { if (!t) return false; if (t.kind === 'lamp') return toggleLamp(t.elId); if (t.kind === 'curtain') return toggleCurtain(t.elId); if (t.kind === 'switch') { const el = store.getEl(t.elId); if (el) { toggleLightsNearSwitch(el.id, (el.appliance === 'wall-switch' || el.appliance === 'socket-switch') ? 3000 : 4000); return true; } return false; } if (t.kind === 'cat') { pokeCat(t.elId); return true; } return false; }
export function jump() { jumpImpl(); }

function panCamera() { panCameraImpl({ walker, camera, controls, store, pressedKeys, clampCameraY, collideCameraWalls }); }

// S266: kwadrantowy tor B&W — render sceny do celu w rozdzielczosci kwadrantu,
function ensureQuadBwTargets(pw, ph) {
  if (!quadBwSceneRT) {
    quadBwSceneRT = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true }); // S422: stencil portali w widoku BW
    quadBwSceneRT.texture.name = 'S266.quadBw.scene';
    quadBwLdrRT = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType });
    quadBwLdrRT.texture.name = 'S266.quadBw.ldr';
    quadBwOutputPass = new OutputPass();
    quadBwPass = new ShaderPass(BwShader);
    quadBwPass.uniforms.strength.value = 1.0;
  } else if (quadBwSceneRT.width !== pw || quadBwSceneRT.height !== ph) {
    quadBwSceneRT.setSize(pw, ph);
    quadBwLdrRT.setSize(pw, ph);
  }
}
function renderQuadViewBw(cam, pw, ph) {
  // 1) scena do celu (bez tone mappingu — jak RenderPass w composerze)
  renderer.setRenderTarget(quadBwSceneRT);
  renderer.render(scene, cam);
  // 2) OutputPass: tone mapping + przestrzen kolorow (jak w widoku pojedynczym)
  quadBwOutputPass.renderToScreen = false;
  quadBwOutputPass.render(renderer, quadBwLdrRT, quadBwSceneRT);
  // 3) BwShader na ekran — viewport/scissor kwadrantu ustawia renderQuad
  quadBwPass.uniforms.texelSize.value.set(1 / pw, 1 / ph);
  quadBwPass.renderToScreen = true;
  quadBwPass.render(renderer, null, quadBwLdrRT);
  renderer.setRenderTarget(null);
}

function renderQuad() {
  const wrap = store.$('viewport-wrap');
  const W = wrap.clientWidth || 2, H = wrap.clientHeight || 2;
  const w = Math.floor(W / 2), h = Math.floor(H / 2);
  const views = [
    { cam: quadOrthos.top, x: 0, y: h },     // góra (lewy górny)
    { cam: quadOrthos.left, x: w, y: h },    // lewo (prawy górny)
    { cam: quadOrthos.front, x: 0, y: 0 },   // przód (lewy dolny)
    { cam: perspCam, x: w, y: 0 }            // perspektywa (prawy dolny)
  ];
  const bwOn = !!store.bwMode;
  const oldBg = bwOn ? scene.background : null;
  const oldFog = bwOn ? scene.fog : null;
  if (bwOn) { scene.background = new THREE.Color(0xffffff); scene.fog = null; } // biale tlo (papier) jak w widoku pojedynczym
  renderer.setScissorTest(true);
  if (bwOn) {
    const pr = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
    const pw = Math.max(1, Math.floor(w * pr));
    const ph = Math.max(1, Math.floor(h * pr));
    ensureQuadBwTargets(pw, ph);
    for (const v of views) {
      updateRoomVisibility(v.cam.position); // schowaj ścianę od strony danej kamery (jak w widoku pojedynczym)
      renderer.setViewport(v.x, v.y, w, h);
      renderer.setScissor(v.x, v.y, w, h);
      renderQuadViewBw(v.cam, pw, ph);
    }
  } else {
    for (const v of views) {
      updateRoomVisibility(v.cam.position); // schowaj ścianę od strony danej kamery (jak w widoku pojedynczym)
      renderer.setViewport(v.x, v.y, w, h);
      renderer.setScissor(v.x, v.y, w, h);
      renderer.render(scene, v.cam);
    }
  }
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  if (bwOn) { scene.background = oldBg; scene.fog = oldFog; }
  updateRoomVisibility();
}

let framePrepErrLogged = false;
export function renderFrame() { if (glContextLost) return; // S528: po utracie kontekstu nie rysujemy w kolko
  // S250b: blad w ktorejs z funkcji przygotowawczych nie moze zablokowac samego rysowania klatki
  // (wczesniej wyjatek w panCamera/qualityTick/updateAnimations oznaczal „zamrozony”/czarny ekran w Prezentacji).
  try {
    if (walker) updateWalk(); // S250: najpierw krok chodzenia (pozycja/rozgladanie), potem reszta
    panCamera();
    qualityTick();
    pumpShadowQueue(); // S212: mapy cienia porcjami (1 światło / klatkę)
    updateMirrorProbe(false); // S275: odbicie wnetrza w lustrach (CubeCamera, throttled)
    const tvPainted = animateTvNewsScreens(); // S317: ticker/zegar na ekranie TV z newsem
    if (tvPainted) dynTracker.markDirty(); // S665: TV unieważnia klatkę po odmalowaniu
  } catch (err) {
    if (!framePrepErrLogged) { framePrepErrLogged = true; try { console.error('[renderFrame] prep:', err); } catch (e) {} }
  }
  try { syncGuides(scene); } catch (err) {} // S352: prowadnice widoczne tylko w trybach edycji
  try { syncLines(scene); } catch (err) {} // S419: linie (krawędzie) i twarze (auto-pętle) widoczne w edycji
  try { syncExteriorPortal(scene, exteriorGroup); } catch (err) {} // S422: otoczenie tylko przez okna (maska stencil)
  if (activeView === 'quad') { if (bwPass) bwPass.enabled = false; renderQuad(); return; }
  if (raytrace.isActive()) {
    // w raytracingu pass czarno-bialy jest wylaczony (raytrace renderuje wlasnym pipeline)
    if (bwPass) bwPass.enabled = false;
    if (raytrace.shouldRebuild()) raytrace.rebuild(scene, renderer);
    if (raytrace.renderSample(camera, renderer)) {
      const status = store.$('raytrace-status');
      if (status && raytrace.getInfo) {
        const info = raytrace.getInfo();
        // Przed pierwsza probka (samples >= 1) zostaw baner rozgrzewki/kompilacji shaderow.
        if (rtBadgeShown || info.samples >= 1) {
          rtBadgeShown = true;
          if (!rtCompiledMarked) {
            rtCompiledMarked = true;
            try { localStorage.setItem('stolarz_rt_compiled', '1'); } catch (e) {}
          }
          const txt = 'Raytracing: ' + info.w + '×' + info.h + ' · ' + info.spp + ' spp' + (info.auto ? ' · auto ' + Math.round(info.scale * 100) + '%' : '');
          if (txt !== lastRtStatusText) {
            lastRtStatusText = txt;
            status.classList.remove('hidden');
            status.classList.remove('rt-warm');
            status.classList.add('rt-badge');
            status.textContent = txt;
          }
        }
      }
      return;
    }
  }
  if (fastRender) { renderer.render(scene, camera); return; } // S211: tryb Szybki - bez kompozytora, SSAO, FXAA i tone mappingu
  if (composer) {
    composer.passes[0].camera = camera;
    if (ssaoPass) {
      ssaoPass.camera = camera;
      ssaoPass.ssaoMaterial.uniforms['cameraNear'].value = camera.near;
      ssaoPass.ssaoMaterial.uniforms['cameraFar'].value = camera.far;
      ssaoPass.ssaoMaterial.uniforms['cameraProjectionMatrix'].value.copy(camera.projectionMatrix);
      ssaoPass.ssaoMaterial.uniforms['cameraInverseProjectionMatrix'].value.copy(camera.projectionMatrixInverse);
    }
    const bwOn = !!store.bwMode && !raytrace.isActive();
    if (bwPass) {
      bwPass.enabled = bwOn;
      if (bwOn) {
        const rw = (composer.renderTarget1 && composer.renderTarget1.width) || 1;
        const rh = (composer.renderTarget1 && composer.renderTarget1.height) || 1;
        bwPass.uniforms.texelSize.value.set(1 / rw, 1 / rh);
      }
    }
    // w B&W: biale tlo (papier) i bez mgly — latamy tylko na czas renderu
    const oldBg = bwOn ? scene.background : null;
    const oldFog = bwOn ? scene.fog : null;
    if (bwOn) { scene.background = new THREE.Color(0xffffff); scene.fog = null; }
    if (fxaaPass && fxaaPass.enabled) {
      const cw = renderer.domElement.width || 1, ch = renderer.domElement.height || 1;
      fxaaPass.uniforms.resolution.value.set(1 / cw, 1 / ch);
    }
    composer.render();
    if (bwOn) { scene.background = oldBg; scene.fog = oldFog; }
  } else {
    renderer.render(scene, camera);
  }
}

export async function startRaytrace() {
  if (!equirectTexture && !hdrTried) loadStudioHDR();
  // Ukryj siatkę/osie — pokój zostaje (raytrace z pomieszczeniem).
  if (gridHelper) gridHelper.visible = false;
  if (axesGroup) axesGroup.visible = false;
  const status = store.$('raytrace-status');
  if (status) { status.classList.remove('hidden'); status.classList.remove('rt-badge'); }
  lastRtStatusText = '';
  rtBadgeShown = false;
  // Raytracing: kanwa w 1:1 css px — pathtracer i tak renderuje w ograniczonej rozdzielczosci wewnetrznej i skaluje wynik
  renderer.setPixelRatio(1);
  updateSize();
  const r = await raytrace.start(scene, camera, renderer, equirectTexture);
  if (r && r.ok && raytrace.setEnvIntensity) raytrace.setEnvIntensity(raytraceEnvIntensity());
  // Status zostaje widoczny (baner kompilacji/generowania) az do pierwszej probki - renderFrame podmieni go na plakietke.
  if (!r || !r.ok) {
    if (status) status.classList.add('hidden');
    applyQuality();
    updateSize();
    if (gridHelper) gridHelper.visible = true;
    if (axesGroup) axesGroup.visible = true;
  }
  return r;
}
export function stopRaytrace() {
  raytrace.stop();
  resetQualityMeter();
  applyQuality();
  updateSize();
  if (roomGroup) roomGroup.visible = true;
  if (axesGroup) axesGroup.visible = true;
  updateRoomVisibility();
  updateGridVisibility();
  const status = store.$('raytrace-status');
  if (status) { status.classList.add('hidden'); status.classList.remove('rt-badge'); status.classList.remove('rt-warm'); }
  lastRtStatusText = '';
  rtBadgeShown = false;
}
export function isRaytracing() { return raytrace.isActive(); }
export function raytraceSupported() { return raytrace.supported(renderer); } export function isRaytraceContextLost() { return !!(glContextLost || (raytrace.isContextLost && raytrace.isContextLost())); }
export function setRayQuality(n) { raytrace.setSamplesPerFrame(n); }
export function setDenoise(v) { raytrace.setDenoise(v); }
export function setDenoiseStrength(v) { raytrace.setDenoiseStrength(v); }
export function getDenoiseStrength() { return raytrace.getDenoiseStrength ? raytrace.getDenoiseStrength() : 'strong'; }
export function setAutoQuality(v) { if (raytrace.setAutoQuality) raytrace.setAutoQuality(v); }
export function getAutoQuality() { return raytrace.getAutoQuality ? raytrace.getAutoQuality() : true; }
export function updateSize() {
  // W trakcie sesji XR rozmiarem i viewportami steruje WebXR (warstwa gogli) — nie ruszamy canvasa ani kompozytora.
  if (vrMode && renderer && renderer.xr && renderer.xr.isPresenting) return;
  const w = store.$('viewport-wrap').clientWidth;
  const h = store.$('viewport-wrap').clientHeight;
  // S250b: w trakcie zmiany trybu/pelnego ekranu layout moze chwilowo dac 0x0 (np. Firefox) — wtedy NIE zerujemy
  // bufora kanwy (czarny/„zamrozony” obraz). Zostaje ostatni poprawny rozmiar; ResizeObserver poprawi po ulozeniu.
  if (!(w > 0) || !(h > 0)) return;
  renderer.setSize(w, h, false);
  if (composer) {
    const pr = renderer.getPixelRatio();
    if (Math.abs((composer._pixelRatio || 0) - pr) > 1e-4) composer.setPixelRatio(pr);
    composer.setSize(w, h);
  }
  if (ssaoPass) ssaoPass.setSize(w, h);
  if (fxaaPass) fxaaPass.uniforms.resolution.value.set(1 / Math.max(1, renderer.domElement.width), 1 / Math.max(1, renderer.domElement.height));
  if (activeView === 'quad') {
    perspCam.aspect = w / h;
    perspCam.updateProjectionMatrix();
    setupQuadCameras();
  } else if (activeView === 'persp') {
    perspCam.aspect = w / h;
    perspCam.updateProjectionMatrix();
  } else {
    fitOrtho();
  }
  // DPR może się zmienić po przeniesieniu okna na inny monitor (HiDPI <-> 1x).
  const devDpr = window.devicePixelRatio || 1;
  if (Math.abs(devDpr - lastDeviceDpr) > 1e-3) { lastDeviceDpr = devDpr; applyQuality(); }
  refreshRenderStats();
}

let photoreal = true;
const PHOTO_EXPOSURE = 0.74; const PHOTO_NIGHT_EXPOSURE = 0.05; // S605: Foto+Noc (dark env, zero slonca) — pomiar kuchnia-ref: 0.03=30, 0.05=47, 0.4=165, 3.6=237 YAVG; 0.05 = poziom nocy Normalnego
// S211: tryb Szybki (bez swiatel) - minimalny renderer: AmbientLight + 1 DirectionalLight, bez cieni/HDRI/postprocessingu.
let fastRender = false;
let fastHiddenLights = null;
// Tryb VR (WebXR): tryb Foto dziala, ale bez panoramy HDRI w tle (w goglach panorama wyglada jak stanie na nabrzezu zamiast w pokoju) i bez pobierania venice.
let vrMode = false;
const VR_BG = 0x171a20;
export function setVrMode(v) {
  vrMode = !!v;
  // W VR czyścimy materiały PBR z oznaczeń diagnostycznych (X-ray itd.) — patrz elementGroup/setCleanMaterials.
  try { setCleanMaterials(vrMode); } catch (e) {}
  if (vrMode && scene && scene.background && scene.background.isTexture) scene.background = new THREE.Color(VR_BG);
}
export function isVrMode() { return vrMode; }
let pmrem = null;
let envTexture = null;
let hdrTexture = null;
let hdrTried = false;
let hdrLoading = false;
let equirectTexture = null;
// Oświetlenie offline (?share=<id>): HDRI z pipeline'u offline ma pierwszeństwo przed HDRI sieciowym/studiem.
let shareEnvTexture = null;
let shareLightmapTexture = null; // S653: baked ambient light (lightmapa podłogi z Blendera, Cycles)
let shareLightmapMeta = null, shareLightmapNightTexture = null, shareLightmapNightMeta = null, shareLightmapAppliedKey = ''; // S661: dzienna/nocna lightmapa podłogi
let shareWallLightmapTexture = null, shareWallLightmapMeta = null, shareWallLightmapNightTexture = null, shareWallLightmapNightMeta = null; // S660/S661: lightmapa ścian (UV1, atlas 2×2, dzień/noc)
let shareFurnitureLightmapTexture = null, shareFurnitureLightmapMeta = null; // S663: atlas mebli (UV1, prototyp)
let shareEnvIntensity = 1.0;
let shareEnvNight = false; // ?share=<id> z manifest.night: HDRI nocny (ciemne niebo + ciepłe lampy) ma zostać środowiskiem także w trybie nocnym
let presEnvTexture = null; // przyciemnione studio dla prezentacji (three r160 nie ma scene.environmentIntensity)
// S212: czarne środowisko PMREM zamiast null nocą — stały wariant ENVMAP w materiałach (brak rekompilacji shaderów dzień/noc).
let darkEnvTexture = null;
function ensureDarkEnvTexture() {
  if (!darkEnvTexture && renderer) {
    try {
      if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
      darkEnvTexture = pmrem.fromScene(new THREE.Scene(), 0).texture;
    } catch (e) { darkEnvTexture = null; }
  }
  return darkEnvTexture;
}
// Lekki grade po OutputPass tylko w prezentacji (AgX bazowo jest płaski i chłodny):
// kontrast + nasycenie + ciepły balans jak "AgX Medium High Contrast".
const PresGradeShader = {
  uniforms: { tDiffuse: { value: null }, contrast: { value: 1.42 }, saturation: { value: 1.28 }, warm: { value: 0.015 }, lift: { value: 0.0 }, pivot: { value: 0.5 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float contrast; uniform float saturation; uniform float warm; uniform float lift; uniform float pivot;
    varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, saturation);
      c += warm * vec3(1.0, 0.25, -0.9);
      c = (c - pivot) * contrast + pivot + lift;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }
  `
};
// Tryb ?share=<id> (HDRI offline): w three r160 scene.environmentIntensity jest ignorowane, więc intensywność
// środowiska pieczemy w danych HDRI przed PMREM (setEnvironmentTexture), jasność regulujemy ekspozycją,
// a głębię barw lekkim grade (kontrast/nasycenie) — jak render Cycles (photo-*.jpg).
// Dla porównania: prezentacja dzień ma średnią jasność ~166 (AgX); wcześniejszy pomiar trybu share dawał ~184,6.
const SHARE_DAY = { exposure: 0.74, bg: 0x9a968f, hemi: 0.08, ambient: 0.02, dir: 0.35, contrast: 1.22, saturation: 1.12 };
const SHARE_NIGHT = { exposure: 0.95, contrast: 1.15, saturation: 1.08 };
const ShareGradeShader = {
  uniforms: { tDiffuse: { value: null }, contrast: { value: 1.22 }, saturation: { value: 1.12 }, warm: { value: 0.0 }, lift: { value: 0.0 }, pivot: { value: 0.5 } },
  vertexShader: PresGradeShader.vertexShader,
  fragmentShader: PresGradeShader.fragmentShader
};
function setShareGrade(enabled, night) { setShareGradeImpl(shareGradePass, enabled, night ? SHARE_NIGHT : SHARE_DAY); }
// Wygląd prezentacji w dzień (bez ?share): jak render Cycles — AgX + kontrast/nasycenie/ciepły balans jak "AgX Medium High Contrast",
// mniej płaskiego wypełnienia (hemi/ambient/dir), ciepłe słońce, przyciemnione środowisko studyjne (r160 nie ma environmentIntensity),
// stonowane tło zamiast błękitu. Uwaga: tryby edycji (konstrukcja/ustawianie/rzut) oraz noc pozostają bez zmian.
const PRES_DAY = { exposure: 1.24, hemi: 0.28, ambient: 0.05, dir: 0.5, env: 0.28, sunMul: 1.65, dayMul: 0.42, bg: 0xb8bdc2 }; // S422b: neutralne tło zamiast błękitu nieba // S275: niebo za oknem (bylo szare)

// three r160 nie ma scene.environmentIntensity (wlasciwosc jest ignorowana). Zeby moc przyciemnic
// HDRI offline bez przepalania bieli, wklejamy intensywnosc w dane tekstury przed PMREM.
const HAS_SCENE_ENV_INTENSITY = ('environmentIntensity' in THREE.Scene.prototype);
function scaleEquirectTexture(tex, scale) {
  if (!tex || !(scale > 0) || Math.abs(scale - 1) < 1e-4) return tex;
  const img = tex.image;
  const data = img && img.data;
  if (!data || !data.length) return tex;
  const half = tex.type === THREE.HalfFloatType;
  const isFloat = tex.type === THREE.FloatType;
  if (!half && !isFloat) return tex;
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const v = data[i + c];
      data[i + c] = half ? THREE.DataUtils.toHalfFloat(THREE.DataUtils.fromHalfFloat(v) * scale) : v * scale;
    }
  }
  tex.needsUpdate = true;
  return tex;
}

// Ustawia wlasne srodowisko HDRI (ekwiredystansowe) jako scene.environment przez PMREMGenerator.
export function setEnvironmentTexture(tex, opts) {
  if (!renderer || !scene || !tex) return false;
  if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  const intensity = opts && typeof opts.intensity === 'number' ? opts.intensity : 1.0;
  // W r160 skalujemy dane HDRI przed PMREM; w nowszych three wystarczy scene.environmentIntensity.
  if (!HAS_SCENE_ENV_INTENSITY) scaleEquirectTexture(tex, intensity);
  const next = pmrem.fromEquirectangular(tex).texture;
  if (shareEnvTexture && shareEnvTexture.dispose) shareEnvTexture.dispose();
  shareEnvTexture = next;
  shareEnvIntensity = HAS_SCENE_ENV_INTENSITY ? intensity : 1.0;
  shareEnvNight = !!(opts && opts.night);
  scene.environment = shareEnvTexture;
  scene.environmentIntensity = shareEnvIntensity;
  if (photoreal) updateShareBounce();
  return true;
}
export function hasShareEnvironment() { return !!shareEnvTexture; }
export function isShareNight() { return !!(shareEnvTexture && shareEnvNight); }
export function resetShareEnvironment() { // S553: reset prezentacji HDRI (?share=) — zwalnia teksture, noc/bounce, przywraca domyslne env
  if (shareEnvTexture && shareEnvTexture.dispose) { try { shareEnvTexture.dispose(); } catch (e) {} } shareEnvTexture = null; shareEnvNight = false; shareEnvIntensity = 1.0; try { disposeShareBounce(); } catch (e) {} if (scene) { if (photoreal && !fastRender && !iconMode && !roomIconMode) { scene.environment = hdrTexture || envTexture || null; scene.environmentIntensity = hdrTexture ? 0.44 : 0.38; } else { scene.environment = envTexture || null; scene.environmentIntensity = 0.5; } } if (renderer && shareGradePass) { try { shareGradePass.enabled = false; } catch (e) {} } try { resetShareLightmap(); } catch (e) {} try { resetShareWallLightmap(); } catch (e) {} try { resetShareFurnitureLightmap(); } catch (e) {} return true; }

// S653: baked ambient light — lightmapa podłogi z Blendera (Cycles top ortho). Zastępuje światło środowiskowe:
// gdy aktywna w dniu, setPhotoreal ustawia scene.environment=null i mniej świateł (LIGHTMAP_LIGHT_POLICY).
export function hasShareLightmap() { return !!shareLightmapTexture || !!shareLightmapNightTexture; }
export function getShareLightmapMeta() { const a = activeFloorLm(); return a ? a.meta : shareLightmapMeta; }
function activeFloorLm() { return pickActiveLightmap(shareLightmapTexture, shareLightmapMeta, shareLightmapNightTexture, shareLightmapNightMeta, isNightNow()); }
function prepLmTex(tex, ch) { try { tex.channel = ch; tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true; } catch (e) {} }
function withShareLightmap(mat) { const a = activeFloorLm(); if (mat && a) applyFloorLightmap(mat, a.tex, a.meta); return mat; }
function applyShareLightmapToFloor() { const a = activeFloorLm(); if (!roomGroup || !a) return false; let any = false; roomGroup.traverse((o) => { if (o && o.isMesh && o.userData && o.userData.isGround) { applyFloorLightmap(o.material, a.tex, a.meta); any = true; } }); return any; }
export function setShareLightmap(tex, meta) { if (!tex) return false; if (shareLightmapTexture && shareLightmapTexture !== tex && shareLightmapTexture.dispose) { try { shareLightmapTexture.dispose(); } catch (e) {} } shareLightmapTexture = tex; shareLightmapMeta = meta || { file: '', intensity: 1 }; prepLmTex(tex, 0); applyShareLightmapToFloor(); try { setPhotoreal(photoreal); } catch (e) {} markShadowsDirty(); return true; }
export function setShareLightmapNight(tex, meta) { if (!tex) return false; if (shareLightmapNightTexture && shareLightmapNightTexture !== tex && shareLightmapNightTexture.dispose) { try { shareLightmapNightTexture.dispose(); } catch (e) {} } shareLightmapNightTexture = tex; shareLightmapNightMeta = meta || { file: '', intensity: 1 }; prepLmTex(tex, 0); if (isNightNow()) applyShareLightmapToFloor(); try { setPhotoreal(photoreal); } catch (e) {} markShadowsDirty(); return true; }
export function refreshShareLightmapForTime() { const key = isNightNow() ? 'night' : 'day'; if (key === shareLightmapAppliedKey) return false; shareLightmapAppliedKey = key; applyShareLightmapToFloor(); applyShareWallLightmap(); return true; } // S661: przełączenie dzień/noc
export function resetShareLightmap() {
  for (const t of [shareLightmapTexture, shareLightmapNightTexture]) { if (t && t.dispose) { try { t.dispose(); } catch (e) {} } }
  shareLightmapTexture = null; shareLightmapMeta = null; shareLightmapNightTexture = null; shareLightmapNightMeta = null; shareLightmapAppliedKey = '';
  if (roomGroup) roomGroup.traverse((o) => { if (o && o.isMesh && o.userData && o.userData.isGround) clearFloorLightmap(o.material); });
  return true;
}
export function hasShareWallLightmap() { return !!shareWallLightmapTexture || !!shareWallLightmapNightTexture; }
function activeWallLm() { const n = isNightNow(); if (n && shareWallLightmapNightTexture) return { tex: shareWallLightmapNightTexture, meta: shareWallLightmapNightMeta || shareWallLightmapMeta || {} }; return shareWallLightmapTexture ? { tex: shareWallLightmapTexture, meta: shareWallLightmapMeta || {} } : null; }
// S660/S661: UV1 (TEXCOORD_1) + lightMap (channel=1) na ścianach — atlas 2×2 elewacji wnętrza (dzień/noc), analogicznie do podłogi.
function applyShareWallLightmap() {
  const a = activeWallLm(); if (!roomGroup || !a) return false;
  let any = false; const room = store.room || {}; roomGroup.updateMatrixWorld(true);
  roomGroup.traverse((m) => {
    if (!m || !m.isMesh || !m.userData || m.userData.isOpeningGroup) return;
    const n = m.userData.wallNormal; if (!n || (!n.x && !n.z)) return;
    const wall = wallFromNormal(n.x, n.z), g = m.geometry; if (!g || !g.attributes || !g.attributes.position) return;
    const pos = g.attributes.position, arr = new Float32Array(pos.count * 2), v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); const uv = wallAtlasUv(wall, v.x, v.y, v.z, room, (a.meta && a.meta.walls) ? a.meta.walls : a.meta); arr[i * 2] = uv[0]; arr[i * 2 + 1] = uv[1]; }
    g.setAttribute('uv1', new THREE.BufferAttribute(arr, 2)); g.attributes.uv1.needsUpdate = true;
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => { if (mat && applySurfaceLightmap(mat, a.tex, a.meta)) any = true; });
  });
  return any;
}
export function setShareWallLightmap(tex, meta) { if (!tex) return false; if (shareWallLightmapTexture && shareWallLightmapTexture !== tex && shareWallLightmapTexture.dispose) { try { shareWallLightmapTexture.dispose(); } catch (e) {} } shareWallLightmapTexture = tex; shareWallLightmapMeta = meta || {}; prepLmTex(tex, 1); applyShareWallLightmap(); try { setPhotoreal(photoreal); } catch (e) {} markShadowsDirty(); return true; }
export function setShareWallLightmapNight(tex, meta) { if (!tex) return false; if (shareWallLightmapNightTexture && shareWallLightmapNightTexture !== tex && shareWallLightmapNightTexture.dispose) { try { shareWallLightmapNightTexture.dispose(); } catch (e) {} } shareWallLightmapNightTexture = tex; shareWallLightmapNightMeta = meta || {}; prepLmTex(tex, 1); if (isNightNow()) applyShareWallLightmap(); markShadowsDirty(); return true; }
export function resetShareWallLightmap() { for (const t of [shareWallLightmapTexture, shareWallLightmapNightTexture]) { if (t && t.dispose) { try { t.dispose(); } catch (e) {} } } shareWallLightmapTexture = null; shareWallLightmapMeta = null; shareWallLightmapNightTexture = null; shareWallLightmapNightMeta = null; if (roomGroup) roomGroup.traverse((m) => { if (m && m.isMesh && m.userData && m.userData.wallNormal) (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => clearSurfaceLightmap(mat)); }); return true; }

// S663: prototype lightMap (channel=1) na materiałach elementów mebli — UV1 z box-projection geometrii (jak TEXCOORD_1 w GLB).
function applyShareFurnitureLightmap() {
  if (!shareFurnitureLightmapTexture || !elementGroups) return false;
  let any = false;
  elementGroups.forEach((g) => { if (!g || !g.traverse) return; g.traverse((m) => { if (!m || !m.isMesh || !m.geometry || !m.userData || m.userData.isLampGlow) return; const geo = m.geometry; if (!geo.attributes || !geo.attributes.position) return; if (!geo.attributes.uv1) { const pos = geo.attributes.position, nrm = geo.attributes.normal; geo.setAttribute('uv1', new THREE.BufferAttribute(furnitureUv1ForGeometry(pos.array, nrm ? nrm.array : null, pos.count), 2)); } (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => { if (mat && applySurfaceLightmap(mat, shareFurnitureLightmapTexture, shareFurnitureLightmapMeta)) any = true; }); }); });
  return any;
}
export function hasShareFurnitureLightmap() { return !!shareFurnitureLightmapTexture; }
export function setShareFurnitureLightmap(tex, meta) { if (!tex) return false; if (shareFurnitureLightmapTexture && shareFurnitureLightmapTexture !== tex && shareFurnitureLightmapTexture.dispose) { try { shareFurnitureLightmapTexture.dispose(); } catch (e) {} } shareFurnitureLightmapTexture = tex; shareFurnitureLightmapMeta = meta || {}; prepLmTex(tex, 1); applyShareFurnitureLightmap(); markShadowsDirty(); return true; }
export function resetShareFurnitureLightmap() { if (shareFurnitureLightmapTexture && shareFurnitureLightmapTexture.dispose) { try { shareFurnitureLightmapTexture.dispose(); } catch (e) {} } shareFurnitureLightmapTexture = null; shareFurnitureLightmapMeta = null; if (elementGroups) elementGroups.forEach((g) => { if (g && g.traverse) g.traverse((m) => { if (m && m.isMesh) (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => clearSurfaceLightmap(mat)); }); }); return true; }
// S207: przyblizony color bleed w trybie ?share=<id> (HDRI offline). Real-time PBR + HDRI nie liczy GI,
// wiec dodajemy miekkie, kolorowe swiatla odbite: HemisphereLight (kolor scian/akcentu + kolor podlogi)
// i 1-2 PointLight (akcent mebli, cieplo podlogi). Noc: te same kolory, polowa intensywnosci - lampy zostaja.
// Wylaczenie: ?bounce=0 albo setShareBounceEnabled(false); stale SHARE_BOUNCE_ENABLED w share-bounce.js.
let shareBounceGroup = null;
let shareBounceHemi = null;
let shareBounceEnabled = SHARE_BOUNCE_ENABLED;
let shareBounceBootChecked = false;

export function setShareBounceEnabled(v) {
  shareBounceEnabled = !!v;
  updateShareBounce();
  return shareBounceEnabled;
}

function shareBounceAllowed() {
  if (!shareBounceBootChecked) {
    shareBounceBootChecked = true;
    try {
      const q = new URLSearchParams((typeof location !== 'undefined' && location.search) || '');
      const v = q.get('bounce');
      if (v === '0' || v === 'off' || v === 'false') shareBounceEnabled = false;
    } catch (e) { /* brak location - ignoruj */ }
  }
  // Tylko tryb HDRI offline (share) w prezentacji/foto; edycja, ikony, VR i tryb foto z pathtracerem bez zmian.
  return !!(shareBounceEnabled && photoreal && shareEnvTexture && !iconMode && !roomIconMode && !vrMode);
}

function disposeShareBounce() {
  if (shareBounceGroup) {
    if (scene) scene.remove(shareBounceGroup);
    const pts = shareBounceGroup.userData.points || [];
    for (const pl of pts) { if (pl) pl.intensity = 0; }
  }
  shareBounceGroup = null;
  shareBounceHemi = null;
}

function updateShareBounce() {
  if (!scene) return;
  if (!shareBounceAllowed()) { disposeShareBounce(); return; }
  const spec = collectBounceSpec(store, { night: !!shareEnvNight });
  if (!shareBounceGroup) {
    shareBounceGroup = new THREE.Group();
    shareBounceGroup.name = 'shareBounce';
    shareBounceGroup.userData.isShareBounce = true;
    shareBounceHemi = new THREE.HemisphereLight(spec.hemi.sky, spec.hemi.ground, spec.hemi.intensity);
    shareBounceHemi.userData.isShareBounce = true;
    shareBounceHemi.userData.isFillLight = true; // pathtracer (tryb foto) pomija
    shareBounceHemi.position.set(0, 0, 0);
    shareBounceGroup.add(shareBounceHemi);
    shareBounceGroup.userData.points = [];
    scene.add(shareBounceGroup);
  }
  shareBounceHemi.color.set(spec.hemi.sky);
  shareBounceHemi.groundColor.set(spec.hemi.ground);
  shareBounceHemi.intensity = spec.hemi.intensity;
  const pts = shareBounceGroup.userData.points;
  for (let i = 0; i < spec.points.length; i++) {
    const p = spec.points[i];
    let pl = pts[i];
    if (!pl) {
      pl = new THREE.PointLight(p.color, p.intensity, p.distance, 2);
      pl.userData.isShareBounce = true;
      pl.userData.isFillLight = true; // pathtracer (tryb foto) pomija
      pl.castShadow = false;
      shareBounceGroup.add(pl);
      pts[i] = pl;
    }
    pl.userData.shareBounceRole = p.role;
    pl.color.set(p.color);
    pl.intensity = p.intensity;
    pl.distance = p.distance;
    pl.position.set(p.x, p.y, p.z);
    pl.visible = true;
  }
  for (let i = spec.points.length; i < pts.length; i++) {
    const pl = pts[i];
    if (pl) { pl.visible = false; pl.intensity = 0; }
  }
}
export function isPhotoreal() { return photoreal; }
export function getView() { return activeView; }
export function isQuadView() { return activeView === 'quad'; }
export function getQuadCamera(which) {
  if (which === 'top') return quadOrthos.top;
  if (which === 'left') return quadOrthos.left;
  if (which === 'front') return quadOrthos.front;
  return perspCam;
}
export function setView(mode) {
  const r = setViewImpl(mode, { perspCam, orthoCam, quadOrthos, controls, stopRaytrace, updateSize, setActiveView: (v) => { activeView = v; } });
  camera = r.camera;
  updateHandles(); // S340: gizmo tylko w perspektywie, w ortho wracają kostki narożne
}

function canRotateView() { return canRotateViewImpl(activeView); }
export function rotateView(deg) { return rotateViewImpl(camera, controls, activeView, deg); }

// Obrót o jeden skok (15°) w lewo (dir < 0) lub w prawo (dir > 0).
export function rotateViewStep(dir) { return rotateViewStepImpl(camera, controls, activeView, dir); }

// Dociągnij widok do najbliższej wielokrotności 90°, jeśli ręczny obrót skończył się blisko niej.
export function snapViewToRightAngle(maxDeg) { return snapViewToRightAngleImpl(camera, controls, activeView, maxDeg); }

function fitOrtho() { fitOrthoImpl(orthoCam, activeView); }

function dollyQuadPersp(factor) { dollyQuadPerspImpl(perspCam, controls, factor); }

// 4 kamery dla widoku 2×2: góra, lewo, przód, perspektywa.
function setupQuadCameras() { setupQuadCamerasImpl(quadOrthos); }
export function getCamState() { return getCamStateImpl(camera, controls); }
export function setCamState(st) { setCamStateImpl(camera, controls, st); }
export function hideHelpers() { hideHelpersImpl(axesGroup, roomGroup); }
export function frameIcon() { frameIconImpl(elementGroups, camera, controls); }

// Ustawia kamerę perspektywiczną tak, żeby pomieszczenie (lub meble) były dobrze widoczne — widok 3/4 z przodu.
export function frameRoom(opts) { frameRoomImpl(opts, { perspCam, controls, scene, updateSun, elementGroups, updateRoomVisibility }); }
export function setRoomIconMode(v) {
  roomIconMode = !!v;
  if (roomIconMode && scene && !iconMode) { scene.background = skyGradientTexture(); scene.fog = null; }
  if (roomIconMode && exteriorGroup) exteriorGroup.visible = false; // S311: miniatury pokoi bez zielonego gruntu w tle
}

export function modelsLoading() { return modelLoading.size > 0; }
export function modelReady(filename) { return modelCache.has(filename); }

export function setIconMode(v) {
  iconMode = !!v;
  if (iconMode) {
    hdrTried = true; // bez HDRI w trybie ikon
    if (scene) scene.background = new THREE.Color(0x5b6778);
  }
}

// Ładuje prawdziwe HDRI (oświetlenie obrazowe) dla trybu foto; przy braku sieci zostaje studio proceduralne.
function loadStudioHDR() {
  if (isTvUltraLight()) return; // S528: TV — bez HDRI (pamiec)
  if (hdrTried || hdrLoading || shareEnvTexture || vrMode) return;
  if (fastRender) return; // S211: tryb Szybki nie laduje HDRI
  hdrLoading = true;
  hdrTried = true;
  if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
  const urls = [
    './hdri/daylight.hdr', // S259: lokalny HDRI (dziala offline/PWA, bez czekania na siec)
    'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/venice_sunset_1k.hdr',
    'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloppenheim_02_1k.hdr',
    'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kiara_1_dawn_1k.hdr',
    'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/forest_slope_1k.hdr'
  ];
  const attempt = (i) => {
    if (i >= urls.length) { hdrLoading = false; return; }
    new RGBELoader().load(urls[i], (tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      equirectTexture = tex;
      hdrTexture = pmrem.fromEquirectangular(tex).texture;
      hdrLoading = false;
      if (photoreal && !iconMode && !roomIconMode && !shareEnvTexture && !isNightNow() && !fastRender) scene.environment = hdrTexture; // S602: nie nadpisuj nocnego dark env dziennym HDRI (wyscig loadera)
      // S422b: panorama HDRI służy tylko jako środowisko świateł (scene.environment) — tłem pozostaje neutralny kolor
    }, undefined, () => attempt(i + 1));
  };
  attempt(0);
}

export function setPhotoreal(v) {
  const want = isTvUltraLight() ? false : !!v; // S528: TV — brak trybu foto/HDRI
  if (want && fastRender) setFastRender(false); // S600: Foto nie moze zostac w wygladzie Szybkiego (bialy dzien noca)
  photoreal = want;
  if (presGradePass) presGradePass.enabled = false;
  if (fastRender) { applyFastLook(); updateGridVisibility(); applyQuality(); updateSize(); return; }
  // Tryb VR: zawsze wygląd jak w prezentacji (PBR, słońce + miękkie wypełnienie/studio env, bez panoramy HDRI w tle).
  // Szczegóły (dzień/noc) ustawia updateSun — nie nadpisujemy ich ustawieniami trybu Foto (ACES/HDRI → przepalone biele).
  if (vrMode) {
    if (!iconMode) updateSun();
    updateGridVisibility();
    applyQuality();
    markShadowsDirty();
    updateSize();
    return;
  }
  if (photoreal) {
    if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
    if (!envTexture) envTexture = pmrem.fromScene(buildStudioEnv(), 0.05).texture;
    if (iconMode) {
      // Ikony: jednolite, czyste tło studyjne bez HDRI (bez „ulicy” za meblem)
      scene.environment = envTexture;
      scene.environmentIntensity = 0.85;
      scene.background = new THREE.Color(0x5b6778);
    } else {
      const night = isNightNow() && (!shareEnvTexture || shareEnvNight); // HDRI offline świeci też nocą (to gotowe oświetlenie pomieszczenia)
      if (night) {
        if (shareEnvNight && shareEnvTexture) {
          // Noc z offline HDRI nocnym: środowisko zostaje (pomieszczenie już oświetlone lampami w HDRI)
          scene.environment = shareEnvTexture;
          scene.environmentIntensity = shareEnvIntensity;
        } else {
          // Noc: bez HDRI/studia — wnętrze oświetlają tylko lampy
          scene.environment = null;
          scene.environmentIntensity = 0.02;
        }
        scene.background = new THREE.Color(0x070b12);
      } else if (shareLightmapTexture && shareLightmapMeta && !shareLightmapMeta.night) {
        // S653: baked ambient light — lightmapa podłogi zamiast światła środowiskowego
        scene.environment = null;
        scene.environmentIntensity = 0;
        scene.background = new THREE.Color(0x9fb8cf);
      } else if (shareWallLightmapTexture && shareWallLightmapMeta && !night) {
        // S660: lightmapa ścian (UV2) — bez środowiska, jak przy podłodze
        scene.environment = null;
        scene.environmentIntensity = 0;
        scene.background = new THREE.Color(0x9fb8cf);
      } else if (shareEnvTexture) {
        scene.environment = shareEnvTexture;
        scene.environmentIntensity = shareEnvIntensity;
        scene.background = new THREE.Color(0x9fb8cf);
      } else {
        scene.environment = hdrTexture || envTexture;
        scene.environmentIntensity = hdrTexture ? 0.44 : 0.38;
        if (!hdrTexture && !roomIconMode && !shareEnvTexture && !vrMode) loadStudioHDR();
        scene.background = vrMode ? new THREE.Color(VR_BG) : (roomIconMode ? skyGradientTexture() : new THREE.Color(0xb8bdc2)); // S422b: neutralne tło
      }
      scene.fog = null;
      renderer.shadowMap.enabled = true; // S259/S578: Foto = cienie (tryb HDRI usunięty)
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      const lmDay = !!(shareLightmapTexture && shareLightmapMeta && !shareLightmapMeta.night && !night); // S653: baked ambient light
      const LMP = LIGHTMAP_LIGHT_POLICY.day;
      if (lmDay) renderer.toneMappingExposure = LMP.exposure;
      else if (shareEnvTexture) renderer.toneMappingExposure = night ? SHARE_NIGHT.exposure : SHARE_DAY.exposure;
      else renderer.toneMappingExposure = night ? PHOTO_NIGHT_EXPOSURE : PHOTO_EXPOSURE; // S600: noc ciemna
      if (hemiLight) hemiLight.intensity = night ? 0.008 : (lmDay ? LMP.hemi : (shareEnvTexture ? SHARE_DAY.hemi : 0.1));
      // HDRI offline niesie własne światło — wtedy mniej sztucznego wypełnienia kierunkowego.
      if (dirLight) dirLight.intensity = night ? 0.02 : (lmDay ? LMP.dir : (shareEnvTexture ? SHARE_DAY.dir : 1.45));
      if (shareWallLightmapTexture && shareWallLightmapMeta && !night && !lmDay) { renderer.toneMappingExposure = LMP.exposure; if (hemiLight) hemiLight.intensity = LMP.hemi; if (dirLight) dirLight.intensity = LMP.dir; } // S660: ściany z lightmapą
      setShareGrade(!!shareEnvTexture, night); // grade tylko w trybie HDRI offline
    }
  } else {
    renderer.shadowMap.enabled = true; // S259: wyjscie z HDRI/Foto przywraca cienie (Normalny)
    scene.environment = null;
    scene.environmentIntensity = 1.0;
    if (shareGradePass) shareGradePass.enabled = false;
    const night = isNightNow();
    scene.background = night ? new THREE.Color(0x070b12) : new THREE.Color(0x17181c);
    scene.fog = night ? null : new THREE.Fog(0x17181c, 4000, 12000);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.0;
    if (hemiLight) hemiLight.intensity = night ? 0.008 : 0.9;
    if (dirLight) dirLight.intensity = night ? 0.02 : 1.6;
  }
  if (!iconMode) updateNightLights(); if (!iconMode && !roomIconMode) updateSun(); // S595: takze Foto (noc/dzien) zawsze przez updateSunSteps
  updateShareBounce();
  updateGridVisibility();
  applyQuality();
  markShadowsDirty();
  updateSize();
}

// S211: minimalne oswietlenie trybu Szybkiego - AmbientLight + 1 DirectionalLight, zero HDRI/PMREM/cieni/postprocessingu.
function applyFastLook() {
  if (!scene || !renderer) return;
  const nightFast = isNightNow(); // S600: Noc takze w trybie Szybkim (auto-Szybki na telefonie) — ciemna, bez slonca
  scene.environment = nightFast ? ensureDarkEnvTexture() : null;
  scene.environmentIntensity = 1.0;
  scene.background = (roomIconMode || iconMode) ? skyGradientTexture() : new THREE.Color(nightFast ? 0x070b12 : 0x17181c);
  scene.fog = (roomIconMode || iconMode || nightFast) ? null : new THREE.Fog(0x17181c, 4000, 12000);
  renderer.toneMapping = nightFast ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = nightFast ? NIGHT_LIGHT_POLICY.fast.exposure : 1.0; // S698: ciemniejsza noc w Szybkim
  if (ambientLight) { ambientLight.visible = true; ambientLight.intensity = nightFast ? NIGHT_LIGHT_POLICY.fast.ambient : 1.15; ambientLight.color.setHex(0xffffff); }
  if (dirLight) { dirLight.visible = true; dirLight.intensity = nightFast ? NIGHT_LIGHT_POLICY.fast.dir : 2.0; dirLight.color.setHex(0xffffff); dirLight.position.set(1200, 2200, 1400); }
  if (hemiLight) { hemiLight.visible = false; hemiLight.intensity = 0; }
  if (sunLight) { sunLight.visible = false; sunLight.intensity = 0; }
  if (presGradePass) presGradePass.enabled = false;
  if (shareGradePass) shareGradePass.enabled = false;
  if (ssaoPass) ssaoPass.enabled = false;
  if (fxaaPass) fxaaPass.enabled = false;
}

// S211: podmienia material podlogi na wersje dla trybu Szybkiego (mniejsza tekstura, bez mapy roughness) i z powrotem.
function refreshFloorForFastMode() {
  if (!roomGroup) return;
  const floor = roomGroup.children.find((c) => c && c.userData && c.userData.isGround);
  if (!floor || !floor.geometry || !floor.geometry.parameters) return;
  const w = floor.geometry.parameters.width, d = floor.geometry.parameters.height;
  if (!(w > 0) || !(d > 0)) return;
  const old = floor.material;
  floor.material = floorMaterial(w, d);
  if (old) {
    if (old.map) old.map.dispose();
    if (old.roughnessMap) old.roughnessMap.dispose();
    if (old.dispose) old.dispose();
  }
}

export function isFastRender() { return fastRender; }

// S211: przelacznik trybu Szybkiego (bez swiatel). Natychmiastowy: bez withLightBusy, bez przebudowy sceny.
export function setFastRender(v) {
  const next = !!v;
  if (!renderer || !scene) { fastRender = next; return fastRender; }
  if (next === fastRender) {
    if (next) { applyFastLook(); applyQuality(); updateSize(); }
    return fastRender;
  }
  fastRender = next;
  if (fastRender) {
    // Usun grupy swiatel dynamicznych (lampy, LED sufitu, swiatlo z okien, pathtracer fill).
    if (daylightGroup) { scene.remove(daylightGroup); daylightGroup = null; }
    if (nightLightsGroup) { scene.remove(nightLightsGroup); nightLightsGroup = null; }
    if (rayFillLight) rayFillLight.intensity = 0;
    // Schowaj pozostale swiatla (Point/Spot/RectArea/Hemisphere/Sun) - zostaje tylko Ambient + Directional.
    fastHiddenLights = [];
    scene.traverse((o) => {
      if (!o.isLight) return;
      if (o === ambientLight || o === dirLight) return;
      if (o.visible) { o.visible = false; fastHiddenLights.push(o); }
    });
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.needsUpdate = false;
    applyFastLook();
    refreshFloorForFastMode();
    applyQuality();
    updateSize();
  } else {
    renderer.shadowMap.enabled = true;
    if (fastHiddenLights) { fastHiddenLights.forEach((l) => { l.visible = true; }); fastHiddenLights = null; }
    refreshFloorForFastMode();
    // Przywroc pelny wyglad (HDRI, lampy, cienie, tonemapping) wg biezacego trybu Normalny/Foto.
    setPhotoreal(photoreal);
  }
  return fastRender;
}

// S678: dostawca realnej geometrii bryły CSG — z grupy elementu w scenie (elementGroups), w lokalnym układzie elementu.
function csgMeshGeomFor(el) { const g = el && elementGroups.get(el.id); if (!g) return null; const plate = !!(el && (el.type === 'panel' || el.type === 'door' || el.type === 'drawer')); return geometryFromObjectGroup(g, plate ? { skipHardware: true } : null); } // S696: płyty/drzwi/szuflady z konturem bez okuć/oklein
setElementMeshGeomProvider(csgMeshGeomFor);

export function updateGridVisibility() {
  if (!gridHelper) return;
  const roomRendered = !!(store.showRoom && store.room && store.room.width > 0 && store.room.depth > 0);
  gridHelper.visible = !photoreal && !roomRendered; if (axesGroup) axesGroup.visible = !(window.__stolarzCleanRender || store.workMode === 'presentation'); // S385: osie XYZ tylko w edycji (koniec artefaktów ✓/kresek w prezentacji i ikonach)
}

import { applianceGroup, applyCoverParts, roundedBoxGeometry } from './appliances.js';

// S191: bbox modelu do auto-skalowania. Dla SkinnedMesh (kot) Box3.setFromObject liczy
// pozę szkieletu (zły rozmiar i offset stopy) — bierzemy bounding box geometrii w pozie bind.
function modelBounds(obj) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3();
  let any = false;
  obj.traverse((o) => {
    if (!o || !o.isMesh || !o.geometry) return;
    if (!o.isSkinnedMesh) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    box.union(b);
    any = true;
  });
  if (any) return box;
  return new THREE.Box3().setFromObject(obj);
}

export function elementGroup(el) {
  const g = new THREE.Group();
  if (el.type === 'confirmat') {
    // S179: konfirmat 7×50 (NTP/Hex 4) — realistyczna stalowa śruba wg rysunku technicznego.
    // Łeb stożkowy Ø9,5 (h 2,8) z gniazdem Hex 4 (w świetle 4 mm, gł. 4 mm), wpuszczony równo z licem
    // (czoło łba 0,6 mm pod powierzchnią płyty: z = 19,4 przy licu z = 20). Szyjka Ø7 pod łbem,
    // trzpień Ø7 (rdzeń Ø4,6) z grubym gwintem o skoku 4,6 mm (9 zwojów) i stożkowym czubkiem.
    // Długość całkowita 50 mm: z 19,4 (czoło łba) do -30,6 (czubek). Płyta 18 mm: od 19,4 do 2 (17,4 mm) w licu,
    // potem 32,6 mm w krawędzi drugiej płyty (otwór Ø5×34 od z=2 do -32 — zapas 1,4 mm).
    const cs = connectorSpec(el);
    const headR = (cs.headDia || 9.5) / 2;
    const H = cs.headHeight || 2.8;
    const shaftR = (cs.shaftDia || 7) / 2;
    const coreR = (cs.coreDia || 4.6) / 2;
    const totL = cs.length || 50;
    const pitch = cs.threadPitch || 4.6;
    const turns = cs.threadTurns || 9;
    const thH = cs.threadHeight || 1.6;
    const headTopZ = 20 - (cs.headRecess != null ? cs.headRecess : 0.6); // 19,4 — 0,6 mm pod licem
    const headBotZ = headTopZ - H;                       // 16,6
    const neckLen = 5.0;                                  // szyjka Ø7 pod łbem
    const threadTopZ = headBotZ - neckLen;                // 11,6 — początek gwintu
    const tipEndZ = headTopZ - totL;                      // -30,6 (L = 50 mm)
    const tipLen = 3.8;
    const threadEndZ = tipEndZ + tipLen;                  // -26,8 — koniec gwintu (9 zwojów co 4,6 mm)
    const hexR = (cs.hexAF || 4) / Math.sqrt(3);          // promień opisany sześciokąta (w świetle 4 mm)
    const hexDepth = cs.hexDepth || 4;
    const m = connMaterial(0xb9bec6);                     // stal ocynkowana — jasny metal
    m.roughness = 0.35;
    m.metalness = 0.8;
    const socketMat = connMaterial(0x15171b);             // gniazdo Hex 4 — ciemniejsze
    socketMat.roughness = 0.55;
    socketMat.metalness = 0.35;
    socketMat.side = THREE.DoubleSide;
    const holeMat = connMaterial(0x0a0a0a);
    // otwór w płycie — prawdziwy (CSG) gdy łącznik jest przypięty do płyt; w przeciwnym razie ciemne walce
    // (Ø8 w licu na wylot płyty 18 mm + Ø5×34 w krawędzi drugiej płyty)
    const attached = attachedConnectors.has(el.id);
    if (!attached) {
      const hFace = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 18, 16), holeMat);
      hFace.rotation.x = Math.PI / 2;
      hFace.position.z = 11;
      hFace.userData.isConnHole = true;
      const edgeDepth = cs.edgeDepth || 34;
      const hEdge = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, edgeDepth, 14), holeMat);
      hEdge.rotation.x = Math.PI / 2;
      hEdge.position.z = 2 - edgeDepth / 2;
      hEdge.userData.isConnHole = true;
      g.add(hFace, hEdge);
    }
    // 1) łeb: ścięty stożek Ø9,5 przy licu → Ø7 przy szyjce (otwarty — czoło z otworem Hex 4 to osobny mesh)
    const head = new THREE.Mesh(new THREE.CylinderGeometry(headR, shaftR, H, 40, 1, true), m);
    head.rotation.x = Math.PI / 2;
    head.position.z = headTopZ - H / 2;
    head.userData.isConfirmatHead = true;
    // czoło łba: pierścień Ø9,5 z sześciokątnym otworem Hex 4 (prawdziwe wgłębienie, nie namalowany sześciokąt)
    const topShape = new THREE.Shape();
    topShape.absarc(0, 0, headR, 0, Math.PI * 2, false);
    const hexHole = new THREE.Path();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * hexR;
      const py = Math.sin(a) * hexR;
      if (i === 0) hexHole.moveTo(px, py); else hexHole.lineTo(px, py);
    }
    hexHole.closePath();
    topShape.holes.push(hexHole);
    const headTop = new THREE.Mesh(new THREE.ShapeGeometry(topShape), m);
    headTop.position.z = headTopZ;
    headTop.userData.isConfirmatHeadTop = true;
    // 2) gniazdo Hex 4: ciemne ścianki (sześciokąt, 6 boków) na głębokość 4 mm + dno
    const sockWall = new THREE.Mesh(new THREE.CylinderGeometry(hexR, hexR, hexDepth, 6, 1, true, Math.PI * 2 / 3), socketMat);
    sockWall.rotation.x = Math.PI / 2;
    sockWall.position.z = headTopZ - hexDepth / 2;
    sockWall.userData.isConfirmatSocket = true;
    const sockBottom = new THREE.Mesh(new THREE.CircleGeometry(hexR, 6), socketMat);
    sockBottom.rotation.z = Math.PI / 6;
    sockBottom.position.z = headTopZ - hexDepth;
    sockBottom.userData.isConfirmatSocketBottom = true;
    // 3) szyjka Ø7 pod łbem
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(shaftR, shaftR, neckLen, 32), m);
    neck.rotation.x = Math.PI / 2;
    neck.position.z = headBotZ - neckLen / 2;
    neck.userData.isConfirmatNeck = true;
    // 4) rdzeń gwintu Ø4,6 (od szyjki do początku czubka)
    const bodyLen = threadTopZ - threadEndZ;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(coreR, coreR, bodyLen, 24), m);
    body.rotation.x = Math.PI / 2;
    body.position.z = (threadTopZ + threadEndZ) / 2;
    body.userData.isConfirmatThread = true;
    body.userData.isConfirmatCore = true;
    // gruby gwint konfirmatu: zwoje-pierścienie w kształcie stożka ściętego (Ø7 → Ø4,6, skok 4,6 mm) —
    // od strony łba ostrze (Ø7), ku czubkowi skos do rdzenia, między zwojami widoczny rdzeń Ø4,6
    const threadRings = [];
    for (let i = 0; i < turns; i++) {
      const zTop = threadTopZ - i * pitch;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(shaftR, coreR, thH, 28), m);
      ring.rotation.x = Math.PI / 2;
      ring.position.z = zTop - thH / 2;
      ring.userData.isConfirmatThread = true;
      ring.userData.isConfirmatThreadRing = true;
      threadRings.push(ring);
    }
    // 5) czubek stożkowy (rdzeń Ø4,6 → punkt)
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(coreR, 0.35, tipLen, 24), m);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = threadEndZ - tipLen / 2;
    tip.userData.isConfirmatTip = true;
    g.add(body, tip, neck, head, headTop, sockWall, sockBottom);
    threadRings.forEach((r) => g.add(r));
    g.userData.isConfirmat = true;
  } else if (el.type === 'through') {
    const spec = connectorSpec(el);
    const bd = spec.boltDia || 6;
    const len = spec.length || 60;
    const metal = connMaterial(0x9aa0ad);
    const dark = connMaterial(0x444444);
    const holeMat = connMaterial(0x0a0a0a);
    const attached = attachedConnectors.has(el.id);
    const hole = new THREE.Mesh(new THREE.CylinderGeometry((spec.holeDia || 6.5) / 2, (spec.holeDia || 6.5) / 2, len + 8, 14), holeMat);
    hole.rotation.x = Math.PI / 2;
    hole.userData.isConnHole = true;
    if (!attached) g.add(hole);
    // śruba przelotowa: trzpień wzdłuż +Z, łeb na +Z, nakrętka i podkładki na -Z
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(bd / 2, bd / 2, len, 14), metal);
    shaft.rotation.x = Math.PI / 2;
    g.add(shaft);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(bd * 0.95, bd * 0.95, 3.2, 6), metal);
    head.rotation.x = Math.PI / 2;
    head.position.z = len / 2 + 1.6;
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(bd * 0.38, bd * 0.38, 1.2, 6), dark);
    socket.rotation.x = Math.PI / 2;
    socket.position.z = len / 2 + 3.4;
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(bd * 0.95, bd * 0.95, 4.8, 6), metal);
    nut.rotation.x = Math.PI / 2;
    nut.position.z = -len / 2 - 2.4;
    const washer1 = new THREE.Mesh(new THREE.CylinderGeometry(bd * 1.25, bd * 1.25, 1.2, 18), metal);
    washer1.rotation.x = Math.PI / 2;
    washer1.position.z = -len / 2 + 0.6;
    const washer2 = new THREE.Mesh(new THREE.CylinderGeometry(bd * 1.25, bd * 1.25, 1.2, 18), metal);
    washer2.rotation.x = Math.PI / 2;
    washer2.position.z = len / 2 - 0.6;
    g.add(head, socket, nut, washer1, washer2);
  } else if (el.type === 'eccentric') {
    const spec = connectorSpec(el);
    const attached = attachedConnectors.has(el.id);
    const camDia = spec.camDia || 15;
    const camDepth = spec.camDepth || 14;
    const camR = camDia / 2 - 0.15;
    const camDist = spec.camDist != null ? spec.camDist : 34;
    const tunnelDia = spec.tunnelDia || 8;
    const faceDia = spec.faceDia || 5;
    const faceDepth = spec.faceDepth || 12;
    const screwDia = spec.screwDia || 5;
    const screwDepth = spec.screwDepth || 12;
    const dow = spec.dowels || { dia: 8, len: 30, holeDepth: 12.5, offset: 30 };
    // S173 — Minifix 15 w układzie łącznika: +Z = oś śruby wchodząca w LICO płyty A (śruba Ø5×12 w licu A),
    // -Z = tunel Ø8×34 w KRAWĘDZI płyty B (koniec tunelu = środek kieszeni 34 mm od krawędzi),
    // +X = normalna wewnętrznego lica płyty B (kieszeń Ø15×14 i tarcza z krzyżakiem od wnętrza; oś tarczy = X, prostopadła do śruby),
    // +Y = linia złącza (kołki ±30 mm). Płytę B z krawędzią znajdujemy tak samo jak drilling.js (eccentricCamLayout).
    let lay = null;
    for (const p of store.state.elements) {
      if (!p || p.type !== 'panel' || p.light) continue;
      const L = eccentricCamLayout(p, el);
      if (L) { lay = L; break; }
    }
    const panelT = lay ? lay.thickness : 18;
    const innerX = panelT / 2;   // wewnętrzne lico płyty B (w układzie łącznika x = +t/2)
    const metal = connMaterial(0x9aa0ad);
    const camMat = connMaterial(0x5b616c);
    const dark = connMaterial(0x16181c);
    const sleeveMat = connMaterial(0x1b1c20);
    const holeMat = connMaterial(0x0a0a0a);
    const wood = connMaterial(0xd2ad78);
    if (!attached) {
      // tunel Ø8×34 w krawędzi B (oś Z: z=0..-camDist) + kieszeń Ø15×14 w licu B (oś X, od x=+t/2 w głąb płyty)
      const tunnelHole = new THREE.Mesh(new THREE.CylinderGeometry(tunnelDia / 2, tunnelDia / 2, camDist, 18), holeMat);
      tunnelHole.rotation.x = Math.PI / 2;
      tunnelHole.position.set(0, 0, -camDist / 2);
      tunnelHole.userData.isConnHole = true;
      const camHole = new THREE.Mesh(new THREE.CylinderGeometry(camDia / 2, camDia / 2, camDepth, 28), holeMat);
      camHole.rotation.z = Math.PI / 2;
      camHole.position.set(innerX - camDepth / 2, 0, -camDist);
      camHole.userData.isConnHole = true;
      g.add(tunnelHole, camHole);
    }
    // tarcza Ø15 w kieszeni w licu B, równo z licem (oś X, prostopadła do śruby); środek 34 mm od krawędzi B
    const camLen = Math.max(2, camDepth - 0.8);
    const cam = new THREE.Mesh(new THREE.CylinderGeometry(camR, camR, camLen, 36), camMat);
    cam.rotation.z = Math.PI / 2;
    cam.position.set(innerX - camLen / 2, 0, -camDist);
    g.add(cam);
    // krzyżak Phillips na licu tarczy (widoczny od wnętrza szafki, strona +X)
    const crossLen = Math.min(9, camDia * 0.62);
    const crossA = new THREE.Mesh(new THREE.BoxGeometry(0.4, crossLen, 1.7), dark);
    const crossB = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.7, crossLen), dark);
    crossA.position.set(innerX + 0.25, 0, -camDist);
    crossB.position.set(innerX + 0.25, 0, -camDist);
    g.add(crossA, crossB);
    // okno tarczy od strony tunelu — w nie wchodzi kołnierz śruby (przy osi Z, koniec tunelu)
    const camSlot = new THREE.Mesh(new THREE.BoxGeometry(Math.min(7, camLen * 0.6), 5.6, 3.0), dark);
    camSlot.position.set(innerX - camLen / 2, 0, -camDist + camR - 2.2);
    g.add(camSlot);
    // śruba MM11-34-EU: gwint Ø5×12 w LICU płyty A (z=0..+12) → czarna tuleja w tunelu → stalowy kołnierz Ø8 przy tarczy (z≈-27..-34)
    const thread = new THREE.Mesh(new THREE.CylinderGeometry(screwDia / 2, screwDia / 2, screwDepth, 14), metal);
    thread.rotation.x = Math.PI / 2;
    thread.position.set(0, 0, screwDepth / 2);
    g.add(thread);
    for (let i = 0; i < 4; i++) {
      const rg = new THREE.Mesh(new THREE.CylinderGeometry(screwDia / 2 + 0.45, screwDia / 2 + 0.45, 1.1, 14), metal);
      rg.rotation.x = Math.PI / 2;
      rg.position.set(0, 0, 1.6 + i * (screwDepth - 3) / 3);
      g.add(rg);
    }
    const collarLen = 7;
    const sleeveLen = Math.max(4, camDist - collarLen);
    const sleeveR = Math.max(3.1, tunnelDia / 2 - 0.4);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(sleeveR, sleeveR, sleeveLen, 18), sleeveMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0, -sleeveLen / 2);
    g.add(sleeve);
    const collarR = Math.max(3.4, tunnelDia / 2 - 0.15);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(collarR, collarR, collarLen, 22), metal);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0, -camDist + collarLen / 2);
    g.add(collar);
    // 2 kołki Ø8 w tej samej osi Z co śruba (krawędź B → lico A), ±30 mm wzdłuż linii złącza (Y), kolor drewna.
    // S176: kołek cofnięty w otworach Ø8×12,5 — w 3D sięga tylko do gł. otworu (koniec 0,5 mm pod dnem otworu),
    // więc w płycie 18 mm zostaje ~5,5 mm materiału i kołek nie przebija płyty na wylot.
    const dOff = dow.offset != null ? dow.offset : 30;
    const dHole = dow.holeDepth != null ? dow.holeDepth : 12.5;
    const dHalf = Math.max(3, Math.min((dow.len || 30) / 2, dHole - 0.5));
    const dLen = 2 * dHalf;
    for (const s of [-1, 1]) {
      const dg = new THREE.CylinderGeometry((dow.dia || 8) / 2 - 0.05, (dow.dia || 8) / 2 - 0.05, dLen, 18);
      const dm = new THREE.Mesh(dg, wood);
      dm.rotation.x = Math.PI / 2;
      dm.position.set(0, s * dOff, 0);
      dm.userData.isDowel = true;
      dm.userData.dowelHalfLen = dHalf;
      dm.userData.dowelHoleDepth = dHole;
      g.add(dm);
    }
  } else {
    const mat = (!iconMode && !vrMode && !window.__stolarzCleanRender && (el.colliding || el.outOfRoom)) ? collisionMaterial() : materialFor(el); // ikony/miniatury/VR: właściwy materiał bez czerwonych oznaczeń kolizji
    if (el.type === 'door' && el.doorType === 'pullout') {
      // Front cargo: płaska płyta wysuwana w Z razem z koszami (bez zawiasów).
      const pivot = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.thickness), mat);
      panel.castShadow = true; panel.receiveShadow = true;
      addEdgeBands(panel, el, iconMode || vrMode);
      pivot.add(panel);
      if (el.handle !== false) {
        addHandleTo(panel, el, true, Math.min(400, el.width * 0.5), 0, el.height * 0.05, el.thickness / 2, (store.getEffectiveHandleMode ? store.getEffectiveHandleMode() : (store.state && store.state.handleMode)));
      }
      g.add(pivot);
      doorPivots.set(el.id, pivot);
    } else if (el.type === 'door' && el.doorType === 'sliding') {
      // Drzwi przesuwne: płaska płyta, suwa się w X (bez zawiasów). Obsługa skrzydła ściętego (poly / ukośne cięcie).
      const pivot = new THREE.Group();
      const dGeom = el.poly ? polyPanelGeometry(el) : (el.cut ? cutPanelGeometry(el) : new THREE.BoxGeometry(el.width, el.height, el.thickness));
      const panel = new THREE.Mesh(dGeom, mat);
      if (el.poly || el.cut) panel.userData.isPanelPlate = true; // S149: krawędzie także na skrzydle poly/ciętym
      panel.castShadow = true; panel.receiveShadow = true;
      if (el.poly) addPolyEdgeBands(panel, el, iconMode || vrMode); else if (!el.cut) addEdgeBands(panel, el, iconMode || vrMode);
      pivot.add(panel);
      if (el.mirror && !el.poly && !el.cut) {
        // Lustrzana tafla na skrzydle (lustro 4 mm na płycie): przesuwa się razem ze skrzydłem.
        const mirrorM = materialFor({ materialId: 'm-mirror', width: el.width, height: el.height, thickness: 4 });
        const pane = new THREE.Mesh(new THREE.BoxGeometry(Math.max(40, el.width - 70), Math.max(40, el.height - 70), 4), mirrorM);
        pane.position.z = (el.thickness || 18) / 2 + 2;
        pane.receiveShadow = true;
        pane.userData.isHardware = true;
        pivot.add(pane);
      }
      g.add(pivot);
      doorPivots.set(el.id, pivot);
    } else if (el.type === 'door') {
      const hingeSign = el.hingeSide === 'right' ? 1 : -1;
      const isFlap = el.doorType === 'flap';
      // S271: drzwi wpuszczone (doorMount === 'internal') - oś obrotu na LICU frontu (krawędź przednia).
      const hType0 = el.hingeType || 'cup';
      const isInsetDoor = el.doorMount === 'internal' && !isFlap && (hType0 === 'cup' || hType0 === 'cup-inset' || hType0 === 'cup-half' || hType0 === 'cup-push');
      const pivot = new THREE.Group();
      // S237: front shaker (rama + płyta wpuszczona) / MDF frezowany (pole z profilem) — grupa zamiast płaskiej płyty.
      // Zawiasy, uchwyty i okleina dokładane są do panelu/grupy tak jak dla płaskiego frontu.
      const styled = (!isFlap && !el.glassFront) ? styledFrontGroup(el, mat) : null;
      const panel = styled || new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.thickness), mat);
      if (isFlap) {
        // front uchylny (klapa górna): zawiasy przy górnej krawędzi, otwieranie do góry
        panel.position.y = -el.height / 2;
      } else {
        panel.position.x = -hingeSign * (el.width / 2);
        panel.position.z = (el.thickness || 18) / 2; // oś obrotu = przegub zawiasu na wewnętrznej ściance drzwi
        if (isInsetDoor) panel.position.z = -(el.thickness || 18) / 2; // S271: front wpuszczony - środek płyty w el.transform.z
      }
      panel.castShadow = true; panel.receiveShadow = true;
      addEdgeBands(panel, el, iconMode || vrMode);
      pivot.add(panel);
      if (el.hingeCount > 0) {
        for (let i = 0; i < el.hingeCount; i++) {
          if (isFlap) {
            const sign = el.hingeCount >= 2 ? (i % 2 === 0 ? -1 : 1) : hingeSign;
            const hy = (el.height / 2) - 45 - Math.floor(i / 2) * 70;
            const hg = buildHinge(el, sign, hy);
            enhanceHingeMaterials(hg.door, renderer, envTexture); enhanceHingeMaterials(hg.fixed, renderer, envTexture);
            panel.add(hg.door);
            hg.fixed.position.y -= el.height / 2;
            g.add(hg.fixed);
          } else {
            const span = Math.max(1, el.hingeCount - 1);
            const hy = (el.height / 2) - 80 - i * ((el.height - 160) / span);
            const hg = buildHinge(el, hingeSign, hy);
            enhanceHingeMaterials(hg.door, renderer, envTexture); enhanceHingeMaterials(hg.fixed, renderer, envTexture);
            panel.add(hg.door);
            g.add(hg.fixed);
          }
        }
      }
      if (isFlap || el.hingeType === 'flap') {
        // siłowniki gazowe (2 szt. na front uchylny) — widoczny mały walec + tłoczysko
        const strutMat = new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.75, roughness: 0.35 });
        const rodMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.9, roughness: 0.2 });
        const strutXs = liftStrutCount(el.liftType, el.width) >= 4 ? [-1, -0.34, 0.34, 1] : [-1, 1];
        for (const sx of strutXs) {
          const sg = new THREE.Group();
          const body = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, Math.min(160, Math.max(70, el.height * 0.28)), 12), strutMat);
          body.userData.isHardware = true; body.castShadow = true;
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 70, 10), rodMat);
          rod.position.y = body.geometry.parameters.height / 2 + 35;
          rod.userData.isHardware = true;
          sg.add(body, rod);
          sg.position.set(sx * (el.width / 2 - 65), -el.height * 0.12, -el.thickness / 2 - 24);
          sg.rotation.z = sx * 0.18;
          g.add(sg);
        }
      }
      if (el.handle !== false) {
        if (el.hingeCount > 0) {
          addHandleTo(panel, el, false, Math.min(400, el.height * 0.55), -hingeSign * (el.width / 2 - 30), el.handleY != null ? Number(el.handleY) || 0 : (isFlap ? -el.height * 0.36 : -el.height * 0.05), el.thickness / 2, (store.getEffectiveHandleMode ? store.getEffectiveHandleMode() : (store.state && store.state.handleMode))); // S295: el.handleY (mm od środka frontu) — np. uchwyty skrzydeł lodówki przy szczelinie
        } else {
          // drzwi pomieszczenia: klamka (lever) z dwóch stron
          const ux = -hingeSign * (el.width / 2 - 70);
          const hy = -el.height * 0.03;
          addKlamka(panel, true, 1, ux, hy, el.thickness / 2 + 4);
          addKlamka(panel, true, -1, ux, hy, el.thickness / 2 + 4);
        }
      }
      addDoorHardware(panel, el, { iconMode: iconMode || vrMode });
      if (isFlap) pivot.position.set(0, el.height / 2, 0);
      else pivot.position.set(hingeSign * (el.width / 2), 0, -(el.thickness || 18) / 2);
      if (isInsetDoor) pivot.position.set(hingeSign * (el.width / 2), 0, (el.thickness || 18) / 2); // S271: oś na licu frontu
      g.add(pivot);
      doorPivots.set(el.id, pivot);
    } else if (el.type === 'panel') {
      const pmat = el.light ? lightMaterial() : mat;
      const blatSeg = (!el.light && el.monolith) ? buildBlatSegmentMeshes(el, pmat) : null; // S408: blat L/U — osobne bryły desek
      const pbase = el.tableTop ? roundedBoxGeometry(el.width, el.height, el.thickness, Math.min(el.edgeRadius || 6, Math.min(el.width, el.height) / 4), 3) : (blatSeg ? blatSeg.pbase : (el.poly ? polyPanelGeometry(el) : (el.cut ? cutPanelGeometry(el) : (el.soft === 'pillow' ? pillowGeometry(el) : ((el.cutout || (Array.isArray(el.cutouts) && el.cutouts.length) || (Array.isArray(el.cuts) && el.cuts.length)) ? cutoutPanelGeometry(el) : new THREE.BoxGeometry(el.width, el.height, el.thickness))))));
      const pgeom = blatSeg ? pbase : panelHolesGeometry(el, pbase, { defer: true });
      const panel = blatSeg ? blatSeg.meshes[0] : new THREE.Mesh(pgeom, pmat);
      if (blatSeg) blatSeg.meshes.forEach((m) => g.add(m));
      panel.userData.isPanelPlate = true;
      // S149: krawędzie z geometrii bazowej (CSG wierci tylko otwory i ma poszatkowaną triangulację)
      panel.userData.edgeSourceGeometry = pbase;
      // S178: pierścienie otworów CSG (Ø5/Ø8/Ø15/Ø35) do X-ray — obrys na licu/krawędzi i dno kieszeni
      const panelHoles = connectorHolesForPanel(el, store.state.elements);
      if (panelHoles.length && !blatSeg) panel.userData.holeRings = holeRingsForPanel(panelHoles, el.width, el.height, el.thickness);
      panel.castShadow = true; panel.receiveShadow = true;
      if (el.light || el.tableTop) {} else if (el.poly) addPolyEdgeBands(panel, el, iconMode || vrMode); else addEdgeBands(panel, el, iconMode || vrMode);
      // S234: blat L/U — widoczne łączenia 45° (A-B, B-C) na górnej powierzchni.
      if (el.monolith) addCountertopJointMarkers(panel, el);
      g.add(panel);
      // S178: półka na bolcach podpółkowych — 4 metalowe bolce w otworach Ø5 boków (system 32), pod spodem półki
      if (isShelfPanel(el) && !iconMode && !vrMode) {
        const pt = el.thickness || 18;
        const rxS = (el.transform && el.transform.rx) || 0;
        const sinS = Math.sin(rxS);
        const zUnder = Math.abs(sinS) > 0.5 ? (pt / 2) * Math.sign(sinS) : -pt / 2;
        const pinMat = new THREE.MeshStandardMaterial({ color: 0xb9bec7, metalness: 0.85, roughness: 0.28 });
        const pinHalfW = (el.width || 0) / 2;
        const pinY = Math.max(10, (el.height || 0) / 2 - 37);
        // S481: 8 bolcow polki (4 trzpienie + 4 lbki) jako 2 InstancedMesh zamiast 8 osobnych meshy.
        // Ten sam material i geometria → 2 draw calls na polke; raycast/pick dziala (userData.elId na instancji),
        // zaznaczenie/xray podswietla material wspolny dla instancji.
        const shaftInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.4, 2.4, 12, 12), pinMat, 4);
        const capInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(3.1, 3.1, 1.6, 12), pinMat, 4);
        const dummyPin = new THREE.Object3D();
        let pinIdx = 0;
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            dummyPin.rotation.set(0, 0, Math.PI / 2);
            dummyPin.position.set(sx * (pinHalfW + 3), sy * pinY, zUnder);
            dummyPin.updateMatrix();
            shaftInst.setMatrixAt(pinIdx, dummyPin.matrix);
            dummyPin.position.set(sx * (pinHalfW - 2.2), sy * pinY, zUnder);
            dummyPin.updateMatrix();
            capInst.setMatrixAt(pinIdx, dummyPin.matrix);
            pinIdx++;
          }
        }
        shaftInst.instanceMatrix.needsUpdate = true;
        capInst.instanceMatrix.needsUpdate = true;
        shaftInst.frustumCulled = false; capInst.frustumCulled = false;
        shaftInst.userData.isShelfPin = true; shaftInst.userData.isShelfPinInstanced = true; shaftInst.userData.isHardware = true;
        capInst.userData.isShelfPin = true; capInst.userData.isShelfPinHead = true; capInst.userData.isShelfPinInstanced = true; capInst.userData.isHardware = true;
        shaftInst.userData.shelfPinCount = 4; capInst.userData.shelfPinCount = 4;
        g.add(shaftInst, capInst);
        g.userData.hasShelfPins = true;
      }
      if (!blatSeg && pgeom === pbase && pbase.userData && pbase.userData.pendingPanelHoles) pendingPanelHoles.register(panel, el);
      if (el.light) {
        // Listwa LED pod szafką wiszącą: domyślnie subtelna (mnożnik lightScale). Starsze projekty
        // bez lightScale rozpoznajemy po zestawie szafka-wiszaca; inne listwy (np. góra szafy) bez zmian.
        let ledScale = 1;
        if (typeof el.lightScale === 'number') ledScale = Math.max(0, el.lightScale);
        else if (el.groupId) {
          const ledGrp = store.getGroup(el.groupId);
          if (ledGrp && ledGrp.assembly && ledGrp.assembly.kind === 'szafka-wiszaca') ledScale = UNDER_CABINET_LED_SCALE;
        }
        // listwa LED: światło LINIOWE — rząd punktów świetlnych wzdłuż szerokości listwy (zamiast jednego punktu)
        // S237: taśma WEWNĄTRZ szafki (lightInside) — oszczędnie: 1 mały PointLight o krótszym zasięgu.
        const inside = !!el.lightInside;
        const lw = Math.max(200, el.width || 1000);
        const n = inside ? 1 : Math.max(3, Math.min(9, Math.round(lw / 280) + 1));
        const prof = lightProfileFor(el);
        const total = (inside ? 420 : 1300) * ledScale * prof.intensityMul;
        // S276b: w dzien listwa LED domyslnie zgaszona (swieci w nocy albo po jawnym kliknieciu)
        const litLed = lampEffectiveOn(el, isNightNow());
        for (let li = 0; li < n; li++) {
          const fx = n === 1 ? 0 : (-0.5 + li / (n - 1)) * (lw - 120);
          const pl = new THREE.PointLight(prof.light, total / n, inside ? 650 : 2600, 1.0);
          pl.position.set(fx, inside ? -55 : -80, inside ? 0 : 190);
          pl.userData.isLampLight = true;
          pl.userData.lampBaseIntensity = total / n;
          pl.intensity = litLed ? lampIntensity(total / n) : 0;
          g.add(pl);
        }
        // sama listwa świeci (emissive) — również sterowana globalnym regulatorem jasności
        if (panel.material && panel.material.emissive && panel.material.emissive.setHex) panel.material.emissive.setHex(prof.emissive);
        panel.userData.isLampMesh = true;
        panel.userData.lampBaseEmissive = ((panel.material && panel.material.emissiveIntensity) || 3.5) * ledScale * prof.emissiveMul;
        if (panel.material) panel.material.emissiveIntensity = litLed ? lampIntensity(panel.userData.lampBaseEmissive) : 0;
        // S160: profil ALU + mleczny dyfuzor / tasma COB / czujnik PIR-dotyk-IR / sciemniacz
        addLightFixtureParts(g, el);
      }
    } else if (el.type === 'drawer') {
      const pivot = new THREE.Group();
      const mk = (bw, bh, bd, x, y, z, mm) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mm);
        m.position.set(x, y, z);
        m.castShadow = true; m.receiveShadow = true;
        return m;
      };
      // S457: front szuflady może mieć własny materiał (frontMaterial), skrzynia zostaje na materiale korpusu.
      const frontEl = el.frontMaterial ? Object.assign({}, el, { materialId: el.frontMaterial }) : el;
      const frontMat = materialFor(frontEl, store.drawerFrontGrain(el));
      if (el.dimsV === 2) {
        // Realistyczna szuflada: front zewnętrzny + skrzynia wg stelaża (światła, grubości, wysokości).
        // Lokalnie: płaszczyzna frontu korpusu w z = 0, front na +z, skrzynia za frontem (−z).
        const dv = drawerDims(el);
        const metalMat = () => {
          if (!scene.userData.metalBoxMat) scene.userData.metalBoxMat = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.65, roughness: 0.35 });
          return scene.userData.metalBoxMat;
        };
        // front (pełny, nakładany) — nakładka nie wchodzi do kolizji z bokami korpusu (jak drzwi)
        const frontMesh = mk(dv.frontW, dv.frontH, dv.frontT, 0, 0, dv.frontT / 2, frontMat);
        frontMesh.userData.noCollide = true;
        pivot.add(frontMesh);
        const yB = -dv.frontH / 2 + 22; // dół skrzyni 22 mm nad dolną krawędzią frontu (nad dnem korpusu)
        // Wycięcie pod syfon (górna szuflada umywalki): otwór w dnie i tyle skrzyni na środku szerokości.
        const sc = el.siphonCutout && el.siphonCutout.w > 20 && el.siphonCutout.d > 20 ? el.siphonCutout : null;
        const cutW = sc ? Math.max(20, Math.min(dv.bottomW - 20, sc.w)) : 0;
        const cutD = sc ? Math.max(20, Math.min(dv.bottomD - 30, sc.d)) : 0;
        const addBottomBox = (bmat) => {
          const by = yB + dv.bottomT / 2;
          if (!cutW || !cutD) { pivot.add(mk(dv.bottomW, dv.bottomT, dv.bottomD, 0, by, -dv.boxDepth / 2, bmat)); return; }
          const sw = Math.max(0, (dv.bottomW - cutW) / 2);
          if (sw > 1) {
            pivot.add(mk(sw, dv.bottomT, dv.bottomD, -(cutW / 2 + sw / 2), by, -dv.boxDepth / 2, bmat));
            pivot.add(mk(sw, dv.bottomT, dv.bottomD, (cutW / 2 + sw / 2), by, -dv.boxDepth / 2, bmat));
          }
          const fl = Math.max(1, dv.bottomD - cutD);
          pivot.add(mk(cutW, dv.bottomT, fl, 0, by, -dv.boxDepth + fl / 2, bmat));
        };
        if (dv.metal) {
          const mm = metalMat();
          const sideY = yB + dv.sideH / 2;
          const zc = -dv.boxDepth / 2;
          pivot.add(mk(dv.sideT, dv.sideH, dv.boxDepth, -(dv.boxOuterW / 2 - dv.sideT / 2), sideY, zc, mm));
          pivot.add(mk(dv.sideT, dv.sideH, dv.boxDepth, (dv.boxOuterW / 2 - dv.sideT / 2), sideY, zc, mm));
          // tył metalowy (niższy) + dno 16 mm do wycięcia
          const mBH = Math.max(20, dv.sideH - 18);
          if (cutW) {
            const msw = Math.max(0, (dv.boxInnerW - cutW) / 2);
            if (msw > 1) {
              pivot.add(mk(msw, mBH, 8, -(cutW / 2 + msw / 2), yB + dv.sideH - mBH / 2, -dv.boxDepth + 4, mm));
              pivot.add(mk(msw, mBH, 8, (cutW / 2 + msw / 2), yB + dv.sideH - mBH / 2, -dv.boxDepth + 4, mm));
            }
          } else {
            pivot.add(mk(dv.boxInnerW, mBH, 8, 0, yB + dv.sideH - mBH / 2, -dv.boxDepth + 4, mm));
          }
          addBottomBox(mat);
        } else {
          const sideY = yB + dv.sideH / 2;
          const zc = -dv.boxDepth / 2;
          // boki skrzyni (płyta) — od frontu do tyłu
          pivot.add(mk(dv.sideT, dv.sideH, dv.boxDepth, -(dv.boxOuterW / 2 - dv.sideT / 2), sideY, zc, mat));
          pivot.add(mk(dv.sideT, dv.sideH, dv.boxDepth, (dv.boxOuterW / 2 - dv.sideT / 2), sideY, zc, mat));
          // tył (między bokami, na dnie)
          if (cutW) {
            const bsw = Math.max(0, (dv.backW - cutW) / 2);
            if (bsw > 1) {
              pivot.add(mk(bsw, dv.backH, dv.sideT, -(cutW / 2 + bsw / 2), yB + dv.bottomT + dv.backH / 2, -dv.boxDepth + dv.sideT / 2, mat));
              pivot.add(mk(bsw, dv.backH, dv.sideT, (cutW / 2 + bsw / 2), yB + dv.bottomT + dv.backH / 2, -dv.boxDepth + dv.sideT / 2, mat));
            }
          } else {
            pivot.add(mk(dv.backW, dv.backH, dv.sideT, 0, yB + dv.bottomT + dv.backH / 2, -dv.boxDepth + dv.sideT / 2, mat));
          }
          // dno (między bokami) — z wycięciem pod syfon w górnej szufladzie
          addBottomBox(mat);
        }
        if (el.organizer) addDrawerOrganizer(pivot, dv, yB, mk); // S285: przegródki w szufladzie (jadą z szufladą)
        // Prowadnice (stelaż) — widoczne metalowe szyny po bokach / pod dnem skrzyni
        const railBar = (bw, bh, bd, x, y, z) => { const m = mk(bw, bh, bd, x, y, z, runnerMaterial()); m.userData.isHardware = true; return m; };
        if (dv.metal) {
          // system metalowy: szyny nośne przy bokach skrzynki
          for (const sx of [-1, 1]) pivot.add(railBar(14, 34, dv.boxDepth * 0.86, sx * (dv.boxOuterW / 2 + 8), yB + 46, -dv.boxDepth * 0.5));
        } else if (dv.sys.kind === 'undermount') {
          // prowadnica ukryta pod dnem (Blum TANDEM / MOVENTO)
          for (const sx of [-1, 1]) pivot.add(railBar(30, 22, dv.boxDepth * 0.94, sx * (dv.boxOuterW / 2 - dv.sideT - 20), yB - 12, -dv.boxDepth * 0.5));
        } else {
          // prowadnica boczna rolkowa / kulkowa (Leroy Merlin, Häfele): szyna + wózek
          for (const sx of [-1, 1]) {
            pivot.add(railBar(12, 38, dv.boxDepth * 0.92, sx * (dv.boxOuterW / 2 + 6), yB + 36, -dv.boxDepth * 0.5));
            pivot.add(railBar(22, 12, dv.boxDepth * 0.55, sx * (dv.boxOuterW / 2 + 12), yB + 22, -dv.boxDepth * 0.32));
          }
        }
        // uchwyt szuflady wg katalogu (front na z=0..frontT)
        if (el.handle !== false) { const hgh = makeHandleGroup(el, true, Math.min(400, dv.frontW * 0.5), (store.getEffectiveHandleMode ? store.getEffectiveHandleMode() : (store.state && store.state.handleMode))); hgh.position.set(0, 0, dv.frontT); hgh.traverse((o) => { o.userData.noCollide = true; }); pivot.add(hgh); }
        g.add(pivot);
        doorPivots.set(el.id, pivot);
      } else {
        // Zapisane starsze projekty / szuflady wewnętrzne (stary model: jedna bryła + front).
        const bt = el.boardThickness || el.thickness || 18;
        const ft = el.frontThickness || bt;
        const w = el.width, h = el.height, d = el.depth;
        const innerW = Math.max(1, w - 2 * bt);
        const innerD = Math.max(1, d - 2 * bt);
        pivot.add(mk(w, h, ft, 0, 0, d / 2 + ft / 2, frontMat));
        pivot.add(mk(bt, h, d, -(w / 2 - bt / 2), 0, 0, mat));
        pivot.add(mk(bt, h, d, (w / 2 - bt / 2), 0, 0, mat));
        pivot.add(mk(innerW, h, bt, 0, 0, -d / 2 + bt / 2, mat));
        pivot.add(mk(innerW, bt, innerD, 0, -h / 2 + bt / 2, 0, mat));
        // stara szuflada (wewnętrzna / zapisane projekty): widoczne szyny prowadnic po bokach
        for (const sx of [-1, 1]) { const rm = mk(10, 32, d * 0.9, sx * (w / 2 + 5), 0, 0, runnerMaterial()); rm.userData.isHardware = true; pivot.add(rm); }
        if (el.handle !== false) addHandleTo(pivot, el, true, Math.min(400, w * 0.5), 0, 0, d / 2 + ft, (store.getEffectiveHandleMode ? store.getEffectiveHandleMode() : (store.state && store.state.handleMode)));
        g.add(pivot);
        doorPivots.set(el.id, pivot);
      }
    } else if (el.type === 'leg') {
      // Regulowana nóżka meblowa (szafki kuchenne): czarny trzpień + stopa + płytka mocująca.
      const legH = Math.max(10, el.height || 100);
      const r = Math.max(10, (el.diameter || 50) / 2);
      const legMat = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.55, metalness: 0.35 });
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, 14, 16), legMat);
      foot.position.y = -legH / 2 + 7;
      const shaftLen = Math.max(4, legH - 26);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, shaftLen, 14), legMat);
      shaft.position.y = -legH / 2 + 14 + shaftLen / 2;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 0.85, 12, 16), legMat);
      top.position.y = legH / 2 - 6;
      [foot, shaft, top].forEach((m) => { m.castShadow = true; m.receiveShadow = true; m.userData.isHardware = true; m.userData.noCollide = true; g.add(m); });
    } else if (el.type === 'frame') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.depth || 18), mat);
      box.castShadow = true; box.receiveShadow = true;
      g.add(box);
    } else if (el.type === 'appliance') {
      const pivot = new THREE.Group();
      const cover = applianceGroup(el, pivot);
      g.add(pivot);
      if (!iconMode && !vrMode && !window.__stolarzCleanRender && (el.blocksOpening || el.colliding || el.outOfRoom)) tintCollidingGroup(pivot);
      if (cover) coverParts.set(el.id, cover);
      if (el.appliance === 'cargo-basket' || el.appliance === 'waste-bin' || el.appliance === 'carousel' || el.appliance === 'lemans' || el.appliance === 'magic-corner' || el.appliance === 'magic-front' || el.appliance === 'lemans2' || el.appliance === 'magic2-rear' || el.appliance === 'magic2-front') doorPivots.set(el.id, pivot); // S157/S233: kosze, segregacja i mechanizmy narożnej
      // Lampy proceduralne (plafon, żyrandol, lampa wisząca): klosz/żarówki sterowane włącznikiem (el.lightOn)
      if (isLampElement(el)) {
        const k = lampEffectiveOn(el, isNightNow()) ? lampFactor() : 0;
        pivot.traverse((o) => {
          if (!o.isMesh || !o.userData.isLampGlow) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => { if (m && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = (m.userData && typeof m.userData.lampBaseEmissive === 'number') ? m.userData.lampBaseEmissive * k : 1 * k; });
          o.userData.isLampMesh = true;
          o.userData.lampBaseEmissive = 1;
          o.userData.lampNoBrightness = true;
        });
      }
    } else if (el.type === 'model') {
      const modelFile = renderModels ? (renderModelFor(el.model) || el.model) : el.model;
      const modelSrc = modelCache.get(modelFile) || modelCache.get(el.model);
      if (modelSrc) {
        // S191: klon ze szkieletem (SkinnedMesh kota) - zwykły clone(true) współdzieli kości.
        const clone = skeletonClone(modelSrc);
        if (el.rot) clone.rotation.set(el.rot.rx || 0, el.rot.ry || 0, el.rot.rz || 0);
        const b0 = modelBounds(clone);
        const s0 = b0.getSize(new THREE.Vector3());
        if (el.flat) {
          const targetW = el.width || 1000;
          if (s0.x > 0.0001) clone.scale.multiplyScalar(targetW / s0.x);
        } else if (s0.y > 0.0001) {
          // S191: kot ragdoll wizualnie 0.7× (420 → ~294 mm) — nie za duży względem mebli.
          const targetH = (el.height || 450) * (el.model === CAT_MODEL ? CAT_VISUAL_SCALE : 1);
          clone.scale.multiplyScalar(targetH / s0.y);
          // S204: limit szerokości/głębokości roślin (np. duża monstera) — wysokość wg el.height, ale liście nie mogą
          // wchodzić w sąsiednie meble (kolizja) ani przytłaczać pokoju. Skalowanie tylko X/Z.
          const maxW = MODEL_MAX_WIDTH[el.model];
          if (maxW) {
            const s1 = modelBounds(clone).getSize(new THREE.Vector3());
            if (s1.x > maxW) clone.scale.x *= maxW / s1.x;
            if (s1.z > maxW) clone.scale.z *= maxW / s1.z;
          }
        }
        const b1 = modelBounds(clone);
        const c1 = b1.getCenter(new THREE.Vector3());
        clone.position.set(-c1.x, el.hanging ? -b1.max.y : -b1.min.y, -c1.z);
        const colliding = !vrMode && !!(el.colliding || el.outOfRoom);
        const blockedOpening = !vrMode && !iconMode && !window.__stolarzCleanRender && !!el.blocksOpening;
        clone.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (el.model === CAT_MODEL) o.raycast = catBoxRaycast; } }); // S541: kot — pick po bbox
        if (colliding || blockedOpening) tintCollidingGroup(clone);
        // Lampy GLB (lampka, lampa sufitowa): żarówka/klosz z własnym materiałem emissive (włącznik el.lightOn).
        if (isLampElement(el)) {
          const glowMat = el.model === 'lampka.glb' ? 'mat21' : 'Light';
          const base = el.model === 'lampka.glb' ? 1.8 : 1.5;
          const k = lampEffectiveOn(el, isNightNow()) ? lampFactor() : 0;
          clone.traverse((o) => {
            if (!o.isMesh) return;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            if (!mats.some((m) => m && m.name === glowMat)) return;
            const mkGlow = (m) => {
              if (!m || !m.clone) return m;
              const c = m.clone();
              if (c.emissive && c.emissive.setHex) c.emissive.setHex(0xffc56e);
              if (typeof c.emissiveIntensity === 'number') c.emissiveIntensity = base * k;
              return c;
            };
            o.material = Array.isArray(o.material) ? o.material.map(mkGlow) : mkGlow(o.material);
            o.userData.isLampMesh = true;
            o.userData.lampBaseEmissive = base;
          });
        }
        // Ekran telewizora: własna kopia materiału + znacznik do nocnego podświetlenia.
        const scrCfg = SCREEN_MODELS[modelFile] || SCREEN_MODELS[el.model];
        if (scrCfg) {
          clone.traverse((o) => {
            if (!o.isMesh) return;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            if (!mats.some((m) => m && m.name === scrCfg.material)) return;
            const sm = Array.isArray(o.material) ? o.material.map((m) => (m && m.clone ? m.clone() : m)) : (o.material && o.material.clone ? o.material.clone() : o.material);
            o.material = sm;
            const mat = Array.isArray(sm) ? sm[0] : sm;
            o.userData.isScreenMesh = true;
            o.userData.screenElId = el.id; // S286: ekran zna swój element (TV „pracuje do 24”)
            o.userData.screenNormal = new THREE.Vector3(scrCfg.normal[0], scrCfg.normal[1], scrCfg.normal[2]);
            o.userData.screenOffset = Math.max(160, Math.min(340, (el.height || 600) * 0.3));
            o.userData.screenBaseEmissive = (el.tvStandby === true) ? 0x000000 : ((mat && mat.emissive) ? mat.emissive.getHex() : 0x000000); // S519: telewizor w standby (hotel) — ekran ciemny
            o.userData.screenBaseIntensity = (el.tvStandby === true) ? 0 : ((mat && typeof mat.emissiveIntensity === 'number') ? mat.emissiveIntensity : 1);
            if (el.tvNews && mat) { // S317/S333: ekran TV z proceduralnym newsem (Mieszkanie w bloku) — helper w tv-news.js
              const news = setupTvNewsScreen(o, mat);
              if (news) {
                const screenMesh = (news.mesh && news.mesh !== o) ? news.mesh : o; // S333: plansza 16:9 przed ścianką +Z; mat16 (tył) przestaje być ekranem
                if (screenMesh !== o) { o.userData.isScreenMesh = false; screenMesh.userData.isScreenMesh = true; screenMesh.userData.screenElId = el.id; screenMesh.userData.screenNormal = new THREE.Vector3(0, 0, 1); screenMesh.userData.screenOffset = o.userData.screenOffset; }
                screenMesh.userData.tvNews = true; screenMesh.userData.tvNewsCanvas = news.canvas; screenMesh.userData.tvNewsTexture = news.texture;
                screenMesh.userData.screenBaseEmissive = 0xffffff; screenMesh.userData.screenBaseIntensity = TV_NEWS_EMISSIVE;
                registerTvNewsScreen(news);
              }
            }
          });
        }
        g.add(clone);
      } else {
        if (!modelCache.has(modelFile) && !modelLoading.has(modelFile)) loadModels([modelFile]); const box = new THREE.Mesh(new THREE.BoxGeometry(el.width || 180, el.height || 450, el.depth || 180), mat); // S646: tylko wybrany wariant (render w Foto, live w Normalny) — bez podwojnego ladowania i churnu buildScene
        box.castShadow = true; box.receiveShadow = true;
        g.add(box);
      }
    } else if (el.type === 'csg') {
      // S512: wynik operacji logicznej (CSG) — geometria z el.meshGeom (pozycje/normalne/indeksy, mm, lokalnie)
      const cgeo = geometryFromMeshGeom(el.meshGeom) || new THREE.BoxGeometry(el.width || 100, el.height || 100, el.depth || 100);
      const cm = new THREE.Mesh(cgeo, mat); cm.castShadow = true; cm.receiveShadow = true; g.add(cm);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(el.width || 100, el.height || 100, el.thickness || 18), mat);
      box.castShadow = true; box.receiveShadow = true;
      g.add(box);
    }
  }

  if (store.edgeHighlight && !isConnType(el.type) && !vrMode) {
    const boxes = [];
    g.traverse((o) => { if (wantsEdgeLines(o)) boxes.push(o); });
    boxes.forEach((o) => {
      if (iconMode) {
        // Ikony: kontur (inverted hull) — ciągłe, wyraźne krawędzie (cienkie linie w headless się rwą)
        const hull = new THREE.Mesh(o.geometry, iconOutlineMaterial());
        hull.scale.set(1.03, 1.03, 1.03);
        hull.userData.iconHull = true;
        o.add(hull);
      } else {
        // polygonOffset na ściankach — linie krawędzi nie walczą z powierzchnią o głębokość
        if (o.material && o.material.isMeshStandardMaterial) { o.material.polygonOffset = true; o.material.polygonOffsetFactor = 1; o.material.polygonOffsetUnits = 1; }
        if (store.xray) {
          const eg = xrayEdgeGeometry(o);
          if (eg) {
            const xlines = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x0b2239, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }));
            xlines.renderOrder = 4;
            xlines.userData.isEdgeLines = true;
            xlines.userData.isXrayEdgeLines = true;
            o.add(xlines);
          }
        } else {
          const lines = makeEdgeLines(edgeSourceOf(o));
          if (lines) o.add(lines);
        }
      }
    });
  }
  // S180: X-ray rysuje obrys płyty + pierścienie otworów (lico/krawędź + dno kieszeni), także bez trybu Krawędzie.
  // depthTest false — linie widoczne przez półprzezroczyste płyty (inaczej znikają pod licem).
  if (store.xray && !store.edgeHighlight && !isConnType(el.type) && !vrMode) {
    const boxes = [];
    g.traverse((o) => { if (wantsEdgeLines(o)) boxes.push(o); });
    boxes.forEach((o) => {
      if (o.material && o.material.isMeshStandardMaterial) { o.material.polygonOffset = true; o.material.polygonOffsetFactor = 1; o.material.polygonOffsetUnits = 1; }
      const eg = xrayEdgeGeometry(o);
      if (eg) {
        const xlines = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x0b2239, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }));
        xlines.renderOrder = 4;
        xlines.userData.isEdgeLines = true;
        xlines.userData.isXrayEdgeLines = true;
        o.add(xlines);
      }
    });
  }
  // S188: w X-ray łączniki (konfirmaty, mimośrody Minifix, przelotowe) jaskrawe, bez cieniowania,
  // z depthTest:false i wysokim renderOrder — widoczne przez półprzezroczyste płyty i ściany.
  if (store.xray && !vrMode && !iconMode && isConnType(el.type)) {
    g.traverse((o) => {
      if (!o.isMesh || o.userData.isConnHole) return;
      o.material = xrayConnectorMaterial(o.userData && o.userData.isDowel ? 'dowel' : el.type);
      o.renderOrder = XRAY_CONN_RENDER_ORDER;
      o.castShadow = false;
      o.receiveShadow = false;
      o.scale.multiplyScalar(XRAY_CONN_SCALE);
    });
    g.userData.isXrayConnector = true;
  }
  g.traverse((o) => { if (o.isMesh) o.userData.elId = el.id; });
  registerMirrorMeshes(g); // S275: lustra - envMap / probka wnetrza
  // Elementy wiszące na ścianie (obrazy): zawsze przy ścianie, przodem do pomieszczenia.
  positionElementGroup(el, g);
  g.userData.elId = el.id;
  return g;
}

// Ustawia pozycję/obrót istniejącej grupy elementu wg el.transform (w tym zawieszenie na ścianie).
// Używane przez elementGroup (pełna budowa) i przez lekki ruch podczas przeciągania (bez buildScene).
export function positionElementGroup(el, g) {
  if (!el || !g) return;
  // Wysokość zawieszenia (środek) jest pamiętana w el.hangCenterY — auto-wysokość przy przeciąganiu
  // w XZ nie ściąga obrazu na podłogę; po każdej zmianie transform.y wracamy do zapamiętanej wysokości.
  if (el.wallHung && store.room && !(Number(el.hangCenterY) > 0)) {
    el.hangCenterY = (Number(el.transform.y) || 0) + (Number(el.height) || 780) / 2;
  }
  const wallSnap = (el.wallHung && store.room) ? snapWallHang(el, store.room) : null;
  if (wallSnap) {
    if (Number(el.transform.y) !== wallSnap.y) el.transform.y = wallSnap.y;
    g.position.set(wallSnap.x, wallSnap.y, wallSnap.z);
    g.rotation.set(0, wallSnap.ry, 0);
  } else {
    g.position.set(el.transform.x, el.transform.y, el.transform.z);
    g.rotation.set(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0);
  }
}

// Wybiera ścianę i miejsce (wzdłuż ściany) dla nowego obrazu (S284: logika w scene-wall-pick.js).
export function pickWallHangSpot() {
  return pickWallHangSpotImpl(store, camera, wallMeshes, controls);
}

export function elementAnchor(id) {
  return elementAnchorImpl(id, elementGroups, (eid) => store.getEl(eid));
}

let faceHighlightMesh = null;

export function showFaceHighlight(el, faceAxis, sign) {
  if (faceHighlightMesh && faceHighlightMesh.userData.key === el.id + faceAxis + sign) return;
  hideFaceHighlight();
  const w = el.width || 100, h = el.height || 100;
  const t = (el.type === 'panel' || el.type === 'door') ? (el.thickness || 18) : (el.depth || 180);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
  const pos = new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z);
  let sx, sy, sz, ox = 0, oy = 0, oz = 0;
  const thk = 3;
  if (faceAxis === 'z') { sx = w; sy = h; sz = thk; oz = sign * (t / 2 + 1); }
  else if (faceAxis === 'y') { sx = w; sy = thk; sz = t; oy = sign * (h / 2 + 1); }
  else { sx = thk; sy = h; sz = t; ox = sign * (w / 2 + 1); }
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial({ color: 0x4f8cff, transparent: true, opacity: 0.45, depthTest: false }));
  const local = new THREE.Vector3(ox, oy, oz).applyQuaternion(q).add(pos);
  mesh.position.copy(local);
  mesh.quaternion.copy(q);
  mesh.userData.key = el.id + faceAxis + sign;
  faceHighlightMesh = mesh;
  scene.add(mesh);
}

export function hideFaceHighlight() {
  if (faceHighlightMesh) { scene.remove(faceHighlightMesh); faceHighlightMesh = null; }
}

export function updateHandles() { dynTracker.markDirty();
  if (handlesGroup) { scene.remove(handlesGroup); handlesGroup = null; }
  handleMeshes.length = 0;
  if (store.workMode === 'presentation') return; // prezentacja bez uchwytów skalowania
  const el = store.getEl(store.selectedId);
  const bodyCls = (typeof document !== 'undefined' && document.body && typeof document.body.className === 'string') ? document.body.className : '';
  const gizmoOk = gizmoAllowedInMode(store.workMode, activeView, bodyCls);
  // S356: narzędzie Obróć — 3 pierścienie X/Y/Z w środku bryły (element lub cała grupa); ukryte w Prezentacji/Rzucie/TV.
  if (store.tool === 'rotate' && gizmoOk) {
    const info = rotateTargetInfo(el, store.state.elements, store.pickedGroup, { scope: store.selectionScope, groups: store.state.groups });
    if (!info) return;
    const rot = createRotateGizmo(info.center, info.radius, { elId: el.id });
    handlesGroup = rot.group;
    rot.meshes.forEach((m) => handleMeshes.push(m));
    scene.add(handlesGroup);
    handlesGroup.updateMatrixWorld(true);
    return;
  }
  if (!el) return; // S420: uchwyty takze przy zaznaczeniu calego zestawu (na wybranym elemencie)
  // S340: w persp (Mebel/Pokój) gizmo ze strzałkami ±X/±Y/±Z (poza Prezentacją/Rzutem/TV), w ortho 8 kostek narożnych.
  if (['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0) {
    const built = buildResizeHandles(el, { gizmo: gizmoAllowedInMode(store.workMode, activeView, bodyCls) });
    handlesGroup = built.group;
    built.meshes.forEach((m) => handleMeshes.push(m));
    scene.add(handlesGroup);
    handlesGroup.updateMatrixWorld(true);
  }
  // S450: trójwymiarowe strzałki przesuwania w środku zaznaczenia (element albo cała grupa) — Mebel/Pokój, persp, narzędzie Przesuń.
  if (gizmoOk && store.tool === 'move') {
    const minfo = moveTargetInfo(el, store.state.elements, store.pickedGroup, { multiSelect: store.multiSelect, scope: store.selectionScope, groups: store.state.groups, boxOf: (id) => elementWorldBox(id) });
    if (minfo) {
      // S463: kamera+rect → adaptacyjna dlugosc strzalek (czytelna Z) i promien chwytu 44 px na ekranie
      let mvOpts = { elId: el.id };
      try {
        const cv = (store.$ && typeof store.$ === 'function') ? store.$('canvas') : null;
        const rect = cv && typeof cv.getBoundingClientRect === 'function' ? cv.getBoundingClientRect() : null;
        if (camera && rect && rect.width > 0 && rect.height > 0) mvOpts = { elId: el.id, cam: camera, rect };
      } catch (e) {}
      const mv = createMoveGizmo(minfo, mvOpts);
      if (!handlesGroup) { handlesGroup = new THREE.Group(); handlesGroup.name = 'handles-group'; scene.add(handlesGroup); }
      handlesGroup.add(mv.group);
      mv.meshes.forEach((m) => handleMeshes.push(m));
      handlesGroup.updateMatrixWorld(true);
    }
  }
}

// S212: generator — przebudowa sceny porcjami (co 4 elementy yield), żeby strona żyła między porcjami.
export function* buildSceneSteps() {
  // S735: X-ray dziala takze w Prezentacji (jawny przelacznik w Trybie renderowania; domyslnie off per-mode w displayByMode).
  sceneBuildIncomplete = true;
  pendingPanelHoles.bumpGen();
  pendingPanelHoles.clear();
  computeConnectorAttachments(store.state.elements, isConnType, attachedConnectors);
  const clearGroups = () => {
    elementGroups.forEach((g) => scene.remove(g));
    elementGroups.clear();
    raycasterMeshes.length = 0;
    connectionMeshes.length = 0;
    panelMeshes.length = 0;
    doorPivots.clear();
    clearSwingLimitCache();
    coverParts.clear();
    clearTvNewsScreens(); // S317: ekrany news odtworzą się przy addElements
    catRigs.forEach((rig) => disposeCatRig(rig));
    catRigs.clear();
    clearCatPathCache();
    catPathDirty = true;
  };
  const addElements = function* () {
    const els = store.state.elements;
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      const g = elementGroup(el);
      elementGroups.set(el.id, g);
      scene.add(g);
      g.traverse((o) => {
        if (o.isMesh) {
          raycasterMeshes.push(o);
          if (isConnType(el.type)) connectionMeshes.push(o);
          else panelMeshes.push(o);
        }
      });
      if ((i & 3) === 3) yield; // porcja: 4 elementy
    }
  };
  clearGroups();
  yield* addElements();
  if (detectCollisions()) {
    clearGroups();
    yield* addElements();
  }
  if (!isTvUltraLight()) syncContactShadows(scene); // S476/S528: na TV bez cieni kontaktowych
  applyLayerVisibility();
  updateConnectionVisibility();
  reapplyIsolation(); // S150: xray/krawędzie/zmiana materiału nie mogą zgubić aktywnej izolacji
  if (store.state.elements.length) store.resetEmptyHint(); // S415: powrot do pustego po usunieciu elementow znów pokaze nakladke
  updateEmptyHintVisibility(); // S311/S415/S423: ikony/miniatury, zamknięta nakładka i narzędzia rysujące (Linia/Ołówek/Wyciągnij)
  raytrace.markDirty();
  markShadowsDirty();
  if (pendingPanelHoles.count()) pendingPanelHoles.schedule();
  sceneBuildIncomplete = false;
}

let __lastBuildSceneAt = 0; export function buildScene() { // S529: blokada lawiny buildScene w TV
  const now = Date.now(); const tv = typeof document !== 'undefined' && document.body && document.body.classList && document.body.classList.contains('tv-mode'); if (tv && now - __lastBuildSceneAt < 120) { console.warn('[scene] buildScene pominiete (S529)'); return; } __lastBuildSceneAt = now; if (typeof window !== 'undefined') (window.__stolarzBootStats = window.__stolarzBootStats || { boot: 0, initThree: 0, buildScene: 0 }).buildScene++;
  for (const _ of buildSceneSteps()) { /* synchroniczne wykonanie (zgodność dla starych wywołań i testów) */ } dynTracker.rebuild(store.state.elements); if (scene && scene.userData) scene.userData.dynamic = dynTracker.list(); try { applyShareFurnitureLightmap(); } catch (e) {} } // S663: atlas mebli po buildScene

// S337: filtr/wyróżnienie łączników w X-ray (menu Widok -> X-ray — łączniki).
export function setXrayConnFilter(mode) { setXrayConnFilterMode(mode); updateConnectionVisibility(); }
export function getXrayConnFilter() { return getXrayConnFilterMode(); }
export function updateConnectionVisibility() {
  const selId = store.selectedId;
  const jl = store.layers && store.layers.joints;
  const jointsVisible = !!(jl && jl.visible);
  connectionMeshes.forEach((m) => { m.visible = jointsVisible || (!vrMode && store.xray) || m.userData.elId === selId; });
  applyXrayConnHighlightImpl(connectionMeshes, store, isConnType, vrMode);
  markShadowsDirty();
}

// Warstwy: widoczność i zaznaczalność kategorii (meble/płyty, drzwi, łączenia, dekoracje).
export function applyLayerVisibility() {
  return applyLayerVisibilityImpl(store, elementGroups, { updateConnectionVisibility, updateHandles, updateDimensions, markShadowsDirty });
}

// AR montaż (S111) + tryb Mebel (S406): izolacja zaznaczonego mebla — ukrywa resztę elementów i pokój.
// opts.helpers !== false → ukrywa też pomocniki edytora (AR); helpers:false (Mebel) zostawia handles/dims/axes/grid.
// S150/S342/S406: izolacja przeżywa buildScene — reapplyIsolation nakłada ją ponownie z zapamiętanymi opts.
let isolationBase = null; // stan sprzed izolacji: pokój, szkic, pomocniki
let isolationIds = null;
let isolationOpts = null;
export function isolateElements(ids, opts) {
  const set = new Set(ids || []);
  isolationIds = Array.from(set);
  const helpers = !(opts && opts.helpers === false);
  isolationOpts = { helpers };
  if (!isolationBase) isolationBase = {
    roomVisible: roomGroup ? roomGroup.visible : true, sketchVisible: roomSketch ? roomSketch.visible : false,
    handlesVisible: handlesGroup ? handlesGroup.visible : true, dimVisible: dimensionGroup ? dimensionGroup.visible : true,
    axesVisible: axesGroup ? axesGroup.visible : true, gridVisible: gridHelper ? gridHelper.visible : false
  };
  elementGroups.forEach((g, id) => { g.visible = set.has(id); });
  if (roomGroup) roomGroup.visible = false;
  if (roomSketch) roomSketch.visible = false;
  if (handlesGroup) handlesGroup.visible = helpers ? false : isolationBase.handlesVisible;
  if (dimensionGroup) dimensionGroup.visible = helpers ? false : isolationBase.dimVisible;
  if (axesGroup) axesGroup.visible = helpers ? false : isolationBase.axesVisible;
  if (gridHelper) gridHelper.visible = helpers ? false : isolationBase.gridVisible;
  markShadowsDirty();
}
export function clearIsolation() {
  const had = !!(isolationBase || isolationIds);
  isolationIds = null; isolationOpts = null;
  if (!had) return;
  if (isolationBase) {
    const b = isolationBase; isolationBase = null;
    if (roomGroup) roomGroup.visible = b.roomVisible;
    if (roomSketch) roomSketch.visible = b.sketchVisible;
    if (handlesGroup) handlesGroup.visible = b.handlesVisible;
    if (dimensionGroup) dimensionGroup.visible = b.dimVisible;
    if (axesGroup) axesGroup.visible = b.axesVisible;
    if (gridHelper) gridHelper.visible = b.gridVisible;
  }
  applyLayerVisibility(); // normalna widoczność elementów wg warstw (po buildScene grupy są nowe)
  markShadowsDirty();
}
// S150/S406: buildScene tworzy nowe grupy — snapshot pomocników/pokoju zostaje, grupy dostają izolację ponownie.
function reapplyIsolation() {
  if (!isolationIds) return;
  const ids = isolationIds.filter((id) => elementGroups.has(id));
  if (!ids.length) { clearIsolation(); return; }
  isolateElements(ids, isolationOpts || undefined);
}

// S406: hooki testowe (bez WebGL) — referencje grup i ponowne nałożenie izolacji po buildScene.
export function __setIsolationRefsForTests(r) { r = r || {}; if (r.scene) scene = r.scene; roomGroup = r.roomGroup || null; roomSketch = r.roomSketch || null; handlesGroup = r.handlesGroup || null; dimensionGroup = r.dimensionGroup || null; axesGroup = r.axesGroup || null; gridHelper = r.gridHelper || null; }
export function __reapplyIsolationForTests() { reapplyIsolation(); return isolationIds ? isolationIds.slice() : null; }

// Strzałka pokazująca o ile przesunięto obiekt (podczas przeciągania).
export function showDragArrow(from, to) {
  hideDragArrow();
  const dx = (to.x || 0) - (from.x || 0), dz = (to.z || 0) - (from.z || 0);
  const dist = Math.hypot(dx, dz);
  if (dist < 1) return;
  const dir = new THREE.Vector3(dx, 0, dz).normalize();
  dragArrow = new THREE.Group();
  const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(from.x, from.y || 0, from.z), dist, 0xffcc33, 100, 48);
  dragArrow.add(arrow);
  const label = makeTextSprite(Math.round(dist) + ' mm', 0xffcc33);
  const ly = Math.max(from.y || 0, to.y || 0) + 260;
  label.position.set((from.x + to.x) / 2, ly, (from.z + to.z) / 2);
  label.scale.set(360, 90, 1);
  dragArrow.add(label);
  scene.add(dragArrow);
}

export function hideDragArrow() {
  if (dragArrow) { scene.remove(dragArrow); dragArrow = null; }
}

// Bryła świata elementu (bez okuć) — używane m.in. przez planer „Zaprojektuj wnętrze (AI)” do omijania istniejących mebli.
export function elementWorldBox(id) {
  const g = elementGroups.get(id);
  if (!g) return null;
  const b = bodyBox(g);
  return b.isEmpty() ? null : b;
}

// S234b: blat (monolit L/U i zwykłe płyty blatów) nie koliduje z korpusami kuchni pod sobą —
// AABB monolitu obejmuje wnękę U, w której stoi słupek/wysoka, choć geometria blatu ma tam wycięcie.
// Prawdziwe kolizje (meble poza kuchnią, ściany, pokój, drzwi) nadal są wykrywane.
export function collisionPairExempt(a, b) {
  if (!a || !b) return false;
  const ga = a.groupId && store.getGroup ? store.getGroup(a.groupId) : null;
  const gb = b.groupId && store.getGroup ? store.getGroup(b.groupId) : null;
  const topA = !!(a.isCountertop || (ga && ga.kitchenPart === 'countertop'));
  const topB = !!(b.isCountertop || (gb && gb.kitchenPart === 'countertop'));
  if (topA && topB) return true; // S234d: żadne blaty kuchni nie „kolidują” (monolit U/L, wyspa, półwysep, pętle)
  const cabA = !!(ga && ga.kitchenRun && ga.kitchenItemId && ga.kitchenPart !== 'countertop');
  const cabB = !!(gb && gb.kitchenRun && gb.kitchenItemId && gb.kitchenPart !== 'countertop');
  return (topA && cabB) || (topB && cabA);
}

function detectCollisions() {
  let changed = false;
  const solidTypes = ['panel', 'door', 'drawer', 'frame', 'model'];
  const solids = store.state.elements.filter((e) => solidTypes.indexOf(e.type) >= 0 && !(e.type === 'model' && e.flat) && !e.noCollide && !(e.type === 'panel' && e.materialId === 'm-mdf3' && Number(e.thickness) <= 3)); // S532: plecy MDF 3 mm (z=-d/2-1.5, outOfRoom przy scianie) nie licza sie do kolizji
  const eps = 1;
  const colliding = new Set();
  const outOfRoom = new Set();
  const boxes = solids.map((e) => ({ id: e.id, box: bodyBox(elementGroups.get(e.id)), sliding: e.type === 'door' && e.doorType === 'sliding' }));
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (boxes[i].sliding && boxes[j].sliding) continue; // drzwi przesuwne mogą na siebie nachodzić
      if (collisionPairExempt(solids[i], solids[j])) continue; // S234b: blat vs korpus kuchni
      const a = boxes[i].box, b = boxes[j].box;
      const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
      const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
      const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
      if (ox > eps && oy > eps && oz > eps) {
        // S423: płyty poly (trójkąt/trapez) — rzeczywisty obrys XZ zamiast samego AABB (stykające się po przekątnej nie kolidują → bez czerwonego)
        if (solids[i].poly || solids[j].poly) {
          const fa = flatPolyXZ(solids[i]), fb = flatPolyXZ(solids[j]);
          if (fa && fb) {
            if (Math.min(fa.yMax, fb.yMax) - Math.max(fa.yMin, fb.yMin) <= eps) continue;
            if (!polysOverlap2D(fa.pts, fb.pts)) continue;
          }
        }
        colliding.add(boxes[i].id); colliding.add(boxes[j].id);
      }
    }
  }
  const room = store.room;
  if (room && room.width > 0 && room.depth > 0) {
    const hw = room.width / 2, hd = room.depth / 2, hh = room.height > 0 ? room.height : 2400;
    boxes.forEach((b) => {
      if (b.box.min.x < -hw - eps || b.box.max.x > hw + eps ||
          b.box.min.z < -hd - eps || b.box.max.z > hd + eps ||
          b.box.min.y < -eps || b.box.max.y > hh + eps) {
        outOfRoom.add(b.id);
      }
    });
  }
  // kolizje ze ścianami działowymi z planu (planWalls) — elementy wchodzące w ścianę oznaczamy jak kolizję
  if ((store.planWalls || []).length) boxes.forEach((b) => { if (store.wallHit(b.box, 10)) colliding.add(b.id); });
  // dekoracje wiszące na ścianie (el.wallHung) na otworze okna/drzwi lub w skosie — znacznik do podświetlenia jak kolizja
  const blocking = new Set();
  if (room && room.width > 0 && room.depth > 0) {
    const wopts = { slope: store.slope || 0, slopeAngle: store.slopeAngle || 40 };
    store.state.elements.forEach((e) => {
      if (!e.wallHung || !e.transform) return;
      if (wallHangOpeningConflicts(room, e, store.openings, wopts).length) blocking.add(e.id);
    });
  }
  store.state.elements.forEach((e) => {
    const bo = blocking.has(e.id);
    if (e.blocksOpening !== bo) { e.blocksOpening = bo; changed = true; }
  });
  solids.forEach((e) => {
    const v = colliding.has(e.id);
    if (e.colliding !== v) { e.colliding = v; changed = true; }
    const o = outOfRoom.has(e.id);
    if (e.outOfRoom !== o) { e.outOfRoom = o; changed = true; }
  });
  return changed;
}

// S182: limity otwierania drzwi i wysuwu szuflad (kolizja ze ścianą pomieszczenia, ścianą działową i innym meblem).
export const DOOR_SWING_MAX_DEG = 110;
const swingLimitCache = new Map();
const swingBoxCache = new Map();
const drawerLimitCache = new Map();
export function clearSwingLimitCache() { swingLimitCache.clear(); swingBoxCache.clear(); drawerLimitCache.clear(); }

function swingBoxFor(id) { return swingBoxForImpl(id, swingBoxCache, elementWorldBox); }

function swingObstacleBoxesFor(el) {
  const boxes = [], decor = [];
  const els = (store.state && store.state.elements) || [];
  const elGrp0 = el && el.groupId ? store.getGroup(el.groupId) : null;
  const elRunId = elGrp0 && elGrp0.kitchenRunId ? elGrp0.kitchenRunId : null;
  els.forEach((x) => {
    if (!x || x.id === el.id) return;
    if (x.noCollide || isConnType(x.type)) return;
    if (x.appliance === 'sink') return; // S244c: misa zlewu siedzi pod blatem w korpusie szafki pod zlewem (inna grupa niż szafka) - nie blokuje skrzydeł
    if (el.groupId && x.groupId === el.groupId) return;
    // S244b: blat kuchni (monolit U ma AABB na cały pokój) nie blokuje skrzydeł szafek tego samego ciągu.
    if (x.isCountertop) { const xg = x.groupId ? store.getGroup(x.groupId) : null; if (!elRunId || (xg && xg.kitchenRunId === elRunId)) return; }
    const b = swingBoxFor(x.id);
    if (!b) return;
    // S306: sasiadujaca szafka kuchenna — maly margines czystosci (skrzydla w zabudowie mija sie kilka mm).
    const xg = x.groupId ? store.getGroup(x.groupId) : null;
    if (x.groupId) boxes.push({ el: x, b, tight: !!(xg && xg.kitchenRunId) });
    else decor.push({ el: x, b });
  });
  return { boxes, decor };
}

function swingInputFor(el) {
  const ob = swingObstacleBoxesFor(el);
  return { room: store.room, planWalls: store.planWalls, boxes: ob.boxes, decorBoxes: ob.decor };
}

// Maksymalny kąt otwarcia skrzydła (stopnie, 0..110) bez wchodzenia w ścianę lub inny mebel.
export function maxOpenAngleFor(el) {
  if (!el || el.type !== 'door') return DOOR_SWING_MAX_DEG;
  // S233: skrzydło skośne narożnej 900×900 otwiera się w pokój (limit AABB nie modeluje frontu 45°)
  if (el.cornerSwing === true) return DOOR_SWING_MAX_DEG;
  const hit = swingLimitCache.get(el.id);
  if (hit !== undefined) return hit;
  const w = Number(el.width) || 0;
  if (w <= 0) { swingLimitCache.set(el.id, DOOR_SWING_MAX_DEG); return DOOR_SWING_MAX_DEG; }
  const t = el.transform || {};
  const obs = doorSwingObstacles(el, swingInputFor(el));
  const step = 1;
  // S244b: hingeOut = grubość skrzydła - skrzydło odjeżdża od sąsiada przy otwieraniu; bez tego krawędź przy zawiasie światrowała w sąsiednią szafkę (limit 1-20° = drzwi prawie się nie otwierały).
  const swingDoor = { x: t.x || 0, z: t.z || 0, width: w, thickness: el.thickness || 18, rx: t.rx || 0, ry: t.ry || 0, rz: t.rz || 0, hingeSide: el.hingeSide, pivotZ: -(el.thickness || 18) / 2 };
  if (el.doorMount === 'internal') swingDoor.pivotZ = (el.thickness || 18) / 2; // S271: front wpuszczony - oś na licu
  // S275: 20 mm marginesu czystosci + geste probki - skrzydlo nie przechodzi juz przez naroznik biurka/sciany.
  const res = doorSwingLimit(swingDoor, obs, { maxAngle: DOOR_SWING_MAX_DEG, step, hingeOut: (el.thickness || 18), clearance: 60 });
  const lim = res.blocked ? Math.max(0, res.angle - step) : DOOR_SWING_MAX_DEG;
  swingLimitCache.set(el.id, lim);
  return lim;
}

// Maksymalny wysuw szuflady (mm) bez kolizji ze ścianą / innym meblem.
export function drawerMaxTravelFor(el) { return drawerMaxTravelForImpl(el, { elementGroups, doorPivots, elementWorldBox, swingInputFor, drawerLimitCache }); }

// ───────────────────────── S183: Kot-chodzik ─────────────────────────

function ensureCatRig(el, g) {
  let rig = catRigs.get(el.id);
  if (rig && rig.group === g) return rig;
  if (rig) disposeCatRig(rig);
  rig = { group: g, sprite: null, canvas: null, tex: null, drawnKey: null, drawnText: null };
  if (typeof document !== 'undefined' && document.createElement) {
    const cv = document.createElement('canvas');
    cv.width = 320; cv.height = 128;
    const ctx = cv.getContext ? cv.getContext('2d') : null;
    if (ctx) {
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(500, 200, 1);
      sp.renderOrder = 30;
      sp.visible = false;
      g.add(sp);
      rig.sprite = sp; rig.canvas = cv; rig.tex = tex;
    }
  }
  // S191: animacje szkieletu (walk/idle/sit/groom/paw) z modelu ragdoll-pet.
  const clips = modelAnimations.get(CAT_MODEL) || [];
  if (clips.length && typeof THREE.AnimationMixer === 'function') {
    try {
      rig.mixer = new THREE.AnimationMixer(g);
      rig.actions = new Map();
      clips.forEach((clip) => { if (clip && clip.name) rig.actions.set(clip.name, rig.mixer.clipAction(clip)); });
      rig.clipName = null;
    } catch (e) { rig.mixer = null; rig.actions = null; rig.clipName = null; }
  }
  catRigs.set(el.id, rig);
  return rig;
}

// S191: płynne przełączanie klipów kota (crossfade) + reset do pozycji bazowej po wyłączeniu catWalk.
function playCatClip(rig, name, dt) {
  if (!rig || !rig.mixer || !rig.actions) return;
  if (dt > 0) rig.mixer.update(dt);
  let next = name;
  if (!rig.actions.has(next)) next = rig.actions.has('idle') ? 'idle' : null;
  if (!next || rig.clipName === next) return;
  const action = rig.actions.get(next);
  if (!action) return;
  const prev = rig.clipName ? rig.actions.get(rig.clipName) : null;
  try {
    action.reset();
    action.enabled = true;
    action.setEffectiveTimeScale(1);
    action.setEffectiveWeight(1);
    if (next === 'paw' || next === 'run') {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
    }
    action.fadeIn(0.22).play();
    if (prev && prev !== action) prev.fadeOut(0.22);
    rig.clipName = next;
  } catch (e) { /* animacja to dodatek wizualny */ }
}

function resetCatClip(rig) {
  if (!rig || rig.clipName === null) return;
  rig.clipName = null;
  if (rig.mixer) { try { rig.mixer.stopAllAction(); } catch (e) {} }
  if (rig.group) {
    rig.group.traverse((o) => {
      if (o && o.isSkinnedMesh && o.skeleton && typeof o.skeleton.pose === 'function') {
        try { o.skeleton.pose(); } catch (e) {}
      }
    });
  }
}

function catBubbleText(key) {
  try { return tIn(key, getLang() === 'en' ? 'en' : 'pl'); } catch (e) { return key; }
}

function drawCatBubble(rig, text) {
  const cv = rig.canvas; if (!cv) return;
  const ctx = cv.getContext ? cv.getContext('2d') : null; if (!ctx) return;
  ctx.clearRect(0, 0, cv.width, cv.height);
  const x = 16, y = 12, w = cv.width - 32, h = 78, r = 26;
  ctx.fillStyle = 'rgba(255,255,255,0.97)';
  ctx.strokeStyle = 'rgba(38,42,52,0.9)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(cv.width * 0.54, y + h);
  ctx.lineTo(cv.width * 0.46, y + h + 28);
  ctx.lineTo(cv.width * 0.42, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#20242e';
  ctx.font = 'bold 54px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cv.width / 2, y + h / 2 + 2);
  if (rig.tex) rig.tex.needsUpdate = true;
}

function syncCatSprite(rig, el, st) {
  if (!rig || !rig.sprite) return;
  const show = !!(st.msgKey && st.msgTime > 0);
  rig.sprite.visible = show;
  if (!show) return;
  const text = catBubbleText(st.msgKey);
  if (rig.drawnKey !== st.msgKey || rig.drawnText !== text) {
    drawCatBubble(rig, text);
    rig.drawnKey = st.msgKey;
    rig.drawnText = text;
  }
  const age = Math.max(0, 2.2 - st.msgTime);
  const pop = Math.min(1, age / 0.12);
  const s = 0.75 + 0.25 * pop;
  rig.sprite.scale.set(500 * s, 200 * s, 1);
  const mat = rig.sprite.material;
  if (mat) mat.opacity = Math.max(0, Math.min(1, st.msgTime / 0.4));
  rig.sprite.position.set(0, catVisualHeight(el) + 130 + age * 14, 0);
}

// Klik w kota w Prezentacji: miau (podskok) albo mruczenie (merdanie) + dymek i cichy dźwięk WebAudio.
export function pokeCat(elId) {
  const el = store.getEl(elId);
  if (!el || !isCatElement(el)) return null;
  const st = catStateFor(elId);
  if (!st.active) {
    st.x = Number(el.transform.x) || 0;
    st.z = Number(el.transform.z) || 0;
    st.heading = -(Number(el.transform.ry) || 0);
    st.rotY = st.heading;
  }
  let viewerYaw = null;
  if (camera) viewerYaw = Math.atan2(camera.position.z - st.z, camera.position.x - st.x);
  const res = reactCatState(st, viewerYaw);
  const win = (typeof window !== 'undefined') ? window : null;
  playCatSound(res.kind, win);
  raytrace.markDirty();
  return res;
}

// S233: pozosta mechanizmu narożnej (karuzela 3/4, LeMans, Magic corner) wg otwarcia drzwi (0..1).
// Zwraca kąt obrotu pivotu (rad) albo wysuw przedniego kosza (mm, magic-front).
export function cornerMechanismPose(el, open) {
  if (!el) return null;
  const op = Math.max(0, Math.min(1, Number(open) || 0));
  if (el.appliance === 'magic-front') return { translateX: 0, translateZ: op * (el.cargoTravel || 420), rotateY: 0, maxDeg: 0 };
  if (el.appliance === 'magic2-front') return { translateX: 0, translateZ: op * (el.cargoTravel || 480), rotateY: 0, maxDeg: 0 };
  if (el.appliance === 'carousel') {
    const hingeSign = el.mechHingeSide === 'right' ? 1 : -1;
    const maxDeg = Number(el.mechAngle) || 70;
    return { translateX: 0, translateZ: 0, rotateY: hingeSign * op * (Math.PI * maxDeg / 180), maxDeg };
  }
  if (el.appliance === 'lemans' || el.appliance === 'magic-corner') {
    // S233/S277: obrót wokół zawiasu skrzydła + pełny wysuw (teleskop) wzdłuż normalnej frontu (transform.ry).
    const hingeSign = el.mechHingeSide === 'right' ? 1 : -1;
    const maxDeg = Number(el.mechAngle) || 100;
    const travel = el.mechTravel != null ? Number(el.mechTravel) : 0;
    // transform.ry obraca układ elementu, więc lokalne +z = normalna frontu — wysuw wprost w +z.
    return { translateX: 0, translateZ: op * travel, rotateY: hingeSign * op * (Math.PI * maxDeg / 180), maxDeg };
  }
  if (el.appliance === 'lemans2' || el.appliance === 'magic2-rear') {
    // S277: 2 osie — najpierw obrót ~90° wokół słupka, potem wysuw teleskopowy 480 mm przez skrzydło (po otwarciu drzwi).
    const hingeSign = el.mechHingeSide === 'right' ? 1 : -1;
    const maxDeg = Number(el.mechAngle) || 90;
    const travel = el.mechTravel != null ? Number(el.mechTravel) : 480;
    const swing = Math.max(0, Math.min(1, op / 0.75));
    const ext = Math.max(0, Math.min(1, (op - 0.75) / 0.25));
    return { translateX: 0, translateZ: ext * travel, rotateY: hingeSign * swing * (Math.PI * maxDeg / 180), maxDeg };
  }
  return null;
}

export function updateAnimations() {
  let moving = false;
  // S319: migawka aktualnie otwartych skrzydel - inne drzwi to dynamiczne przeszkody przy otwieraniu.
  const openDoorSnapshot = [];
  (store.state.elements || []).forEach((el) => {
    if (!el || el.type !== 'door') return;
    if (el.doorType === 'pullout' || el.doorType === 'sliding' || el.doorType === 'flap') return;
    if (el._open === undefined) el._open = el.open || 0;
    if ((Number(el._open) || 0) > 0.02) openDoorSnapshot.push({ el, open: el._open });
  });
  store.state.elements.forEach((el) => { if (!dynTracker.isDynamic(el)) return; // S647: statyczne elementy nie sa przerabiane w klatkach animacji
    const pivot = doorPivots.get(el.id); if (!pivot) return; if ((el.type === 'door' || el.type === 'drawer') && !(Number(el.open) || 0) && !(Number(el._open) || 0)) return; // S647: zamkniete drzwi/szuflady statyczne do startu animacji
    if (el._open === undefined) el._open = el.open || 0;
    let target = el.open || 0;
    if (el.type === 'door' && el.doorType !== 'pullout' && el.doorType !== 'sliding' && el.doorType !== 'flap') {
      // S182: skrzydło zatrzymuje się na kolizji ze ścianą lub innym meblem (max kąt wg geometrii/DRC).
      let lim = maxOpenAngleFor(el);
      // S319: drugie skrzydlo zatrzymuje sie na kolizji z otwartym skrzydlem innego skrzydla (w obie strony).
      // Limit dynamiczny dotyczy tylko skrzydla, ktore sie otwiera (el.open > _open) - otwarte skrzydlo nie jest wypychane/zamykane.
      if (openDoorSnapshot.length && (Number(el.open) || 0) > (Number(el._open) || 0) + 1e-6) {
        lim = Math.min(lim, doorMaxOpenAngleWithOpenDoors(el, openDoorSnapshot, { baseLimit: lim, maxAngle: DOOR_SWING_MAX_DEG, step: 1, margin: 1 }));
      }
      target = Math.min(target, lim / DOOR_SWING_MAX_DEG);
    } else if (el.type === 'drawer') {
      // S182: szuflada nie wysuwa się w ścianę / inny mebel.
      const travel = (el.depth || 300) * 0.7;
      if (travel > 0) target = Math.min(target, Math.max(0, drawerMaxTravelFor(el)) / travel);
    }
    el._open += (target - el._open) * 0.15;
    if (Math.abs(target - el._open) > 0.01) moving = true;
    if (el.type === 'door' && el.doorType === 'pullout') {
      pivot.position.z = el._open * (el.cargoTravel || 420);
    } else if (el.type === 'door' && el.doorType === 'sliding') {
      const dir = el.slideDir || 1;
      const travel = (el.slideTravel != null) ? el.slideTravel : (el.width * 0.75);
      pivot.position.x = el._open * dir * travel;
    } else if (el.type === 'appliance' && (el.appliance === 'cargo-basket' || el.appliance === 'waste-bin')) {
      // S263: kosze cargo w meblu z kreatora (szafa przesuwna, skrzydlowa) nie maja frontu pullout ?
      // wysuwaja sie same (dwuklik na koszu ustawia el.open). Z frontem pullout jada razem z nim.
      const front = (el.cargoGroup && store.state.elements.find((x) => x.doorType === 'pullout' && x.cargoGroup === el.cargoGroup)) || store.state.elements.find((x) => x.groupId === el.groupId && x.doorType === 'pullout');
      const travel = (front && front.cargoTravel) || el.cargoTravel || 420;
      const target = front ? (front._open || 0) * travel : (el._open || 0) * travel;
      if (Math.abs(pivot.position.z - target) > 0.5) moving = true;
      pivot.position.z = target;
    } else if (el.type === 'door') {
      if (el.doorType === 'flap') {
        pivot.rotation.x = -el._open * (Math.PI * 92 / 180);
        pivot.rotation.y = 0;
      } else {
        const hingeSign = el.hingeSide === 'right' ? 1 : -1;
        pivot.rotation.y = hingeSign * el._open * (Math.PI * DOOR_SWING_MAX_DEG / 180);
      }
    } else if (el.type === 'appliance' && (el.appliance === 'carousel' || el.appliance === 'lemans' || el.appliance === 'magic-corner' || el.appliance === 'magic-front' || el.appliance === 'lemans2' || el.appliance === 'magic2-rear' || el.appliance === 'magic2-front')) {
      // S233: mechanizmy narożnej (karuzela 3/4, LeMans, Magic corner) — ruch sterowany otwarciem drzwi w tej samej grupie.
      const door = (store.state.elements || []).find((x) => x && x.groupId === el.groupId && x.type === 'door' && x.doorType !== 'pullout' && x.doorType !== 'sliding');
      const op = door ? Math.max(0, Math.min(1, Number(door._open) || 0)) : Math.max(0, Math.min(1, Number(el._open) || 0));
      el._open = op;
      const pose = cornerMechanismPose(el, op);
      if (pose) {
        if (el.appliance === 'magic-front' || el.appliance === 'magic2-front') pivot.position.z = pose.translateZ;
        else {
          pivot.position.x = pose.translateX || 0;
          pivot.position.z = pose.translateZ || 0;
          pivot.rotation.y = pose.rotateY;
        }
      }
      if (op > 0.01 && op < 0.99) moving = true;
    } else if (el.type === 'drawer') {
      pivot.position.z = el._open * ((el.depth || 300) * 0.7);
    }
  });
  // Łóżko ze stelażem podnoszonym (lift-up): obrót wokół zawiasu przy zagłówku (oś lokalna zestawu)
  const liftOpenByGroup = new Map();
  store.state.elements.forEach((el) => {
    if (!el.liftPart || !dynTracker.isDynamic(el)) return;
    const g = elementGroups.get(el.id);
    if (!g) return;
    if (el._liftOpen === undefined) el._liftOpen = 0;
    const target = el.open ? 1 : 0;
    if (Math.abs(target - el._liftOpen) > 0.004) { el._liftOpen += (target - el._liftOpen) * 0.12; moving = true; }
    else el._liftOpen = target;
    if (el.groupId) liftOpenByGroup.set(el.groupId, el._liftOpen);
    const grp = el.groupId ? store.getGroup(el.groupId) : null;
    const pose = liftPose(el, grp);
    g.position.copy(pose.position);
    g.quaternion.copy(pose.quaternion);
  });
  // Siłowniki gazowe stelaża podnoszonego: podstawa na ramie łóżka, tłoczysko podąża za podnoszoną ramą.
  store.state.elements.forEach((el) => {
    if (!el.liftStrut || !dynTracker.isDynamic(el)) return;
    const g = elementGroups.get(el.id);
    if (!g) return;
    const grp = el.groupId ? store.getGroup(el.groupId) : null;
    const open = liftOpenByGroup.has(el.groupId) ? liftOpenByGroup.get(el.groupId) : (Number(el._liftOpen) || 0);
    if (el._liftOpen == null || Math.abs(el._liftOpen - open) > 0.002) { el._liftOpen = open; moving = true; }
    const pose = liftStrutPose(el, grp, open);
    if (!pose || !(pose.length > 1)) return;
    g.position.copy(pose.base);
    g.quaternion.copy(pose.quaternion);
    g.scale.set(1, pose.length, 1);
  });
  // Otwieranie drzwi/okien pomieszczenia (pivoty z updateRoom).
  openingPivots.forEach((op, id) => {
    const o = (store.openings || []).find((x) => x.id === id);
    if (!o) return;
    if (o._open === undefined) o._open = o.open || 0;
    // brama garażowa otwiera się wolniej niż drzwi/okna (płynne ~6–8 s)
    const openSpeed = (op.type === 'garage-section' || op.type === 'garage') ? 0.010 : 0.15;
    const openTarget = o.open || 0;
    o._open += (openTarget - o._open) * openSpeed;
    if (Math.abs(openTarget - o._open) > 0.01) moving = true; else o._open = openTarget;
    if (op.type === 'garage-section') {
      // Brama segmentowa: panele tworzą połączony łańcuch na wspólnej ścieżce
      // (pion → łuk → poziom). Każdy panel jest odcinkiem między punktami linii zawiasów,
      // więc końce stykają się także na zagięciu; długość panelu dopasowuje się do cięciwy.
      const tOpen = Math.max(0, Math.min(1, o._open));
      const N = op.N, ph = op.ph, H = op.doorH, inZ = op.inZ;
      const gap = 6;
      const baseH = Math.max(1, ph - gap);
      for (let j = 0; j < N; j++) {
        const pm = op.panels[j];
        const pose = garagePanelPose(j, tOpen, { N, ph, doorH: H, inZ });
        pm.scale.y = Math.max(0.05, (pose.chord - gap) / baseH);
        pm.position.set((op.doorW || 0) / 2, pose.y, pose.z);
        pm.rotation.x = pose.rx;
      }
    } else if (op.type === 'garage') {
      // brama garażowa (ściany boczne): podnosi się do góry (panel wjeżdża w nadproże)
      const baseY = op.baseY != null ? op.baseY : (op.baseY = op.pivot.position.y);
      op.pivot.position.y = baseY + o._open * (op.lift || 1800);
    } else {
      if (op.type === 'window-slide') {
        // skrzydło przesuwne (drzwi tarasowe): odsuwa się wzdłuż ściany po swoim torze
        op.pivot.position.x = (op.baseX || 0) + op.sign * o._open * (op.travel || 0);
        op.pivot.position.z = op.baseZ || 0;
        return;
      }
      const ang = op.type === 'window' ? (Math.PI * 45 / 180) : (op.type === 'roof' ? (Math.PI * 34 / 180) : (Math.PI * 100 / 180));
      if (op.axis === 'z') op.pivot.rotation.z = op.sign * o._open * ang;
      else op.pivot.rotation.y = op.sign * o._open * ang;
    }
  });
  // Osłony okien (rolety/żaluzje): płynne podnoszenie/opuszczanie wg el.open (0..1).
  // Zasłony: płynne rozsuwanie na boki / zasuwanie wg el.curtainOpen (0 = spięte, 1 = rozsunięte).
  store.state.elements.forEach((el) => {
    if (el.type !== 'appliance' || (el.appliance !== 'roller' && el.appliance !== 'blinds' && el.appliance !== 'curtains')) return; if (!dynTracker.isDynamic(el)) return;
    const parts = coverParts.get(el.id);
    if (!parts) return;
    if (el.appliance === 'curtains') {
      const target = el.curtainOpen ? 1 : 0;
      if (el._curtain === undefined) el._curtain = target;
      if (Math.abs(target - el._curtain) > 0.002) { el._curtain += (target - el._curtain) * 0.16; moving = true; }
      else if (el._curtain !== target) { el._curtain = target; moving = true; }
      applyCoverParts(parts, el._curtain);
      return;
    }
    if (el._open === undefined) el._open = el.open || 0;
    const target = Math.max(0, Math.min(1, Number(el.open) || 0));
    if (Math.abs(target - el._open) > 0.002) { el._open += (target - el._open) * 0.18; moving = true; }
    else if (el._open !== target) { el._open = target; moving = true; }
    applyCoverParts(parts, el._open);
  });
  // S183: kot-chodzik - chod po waypointach i reakcje na klik (bazowy el.transform bez zmian).
  // S268: reakcja na klik (miau/mruczenie + podskok) dziala w kazdym trybie, chodzenie nadal tylko w Prezentacji.
  const catNow = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000;
  const presenting = store.workMode === 'presentation';
  store.state.elements.forEach((el) => {
    if (!isCatElement(el)) return;
    const g = elementGroups.get(el.id);
    if (!g) return;
    const st = catStateFor(el.id);
    const walking = presenting && el.catWalk === true;
    const wants = walking || !!st.react || st.msgTime > 0;
    if (!wants) {
      if (st.active) { st.active = false; st.msgKey = null; st.msgTime = 0; st.react = null; st.lastT = null; }
      positionElementGroup(el, g);
      const oldRig = catRigs.get(el.id);
      if (oldRig) { resetCatClip(oldRig); if (oldRig.sprite) oldRig.sprite.visible = false; }
      return;
    }
    const dtRaw = st.lastT == null ? 1 / 60 : (catNow - st.lastT);
    st.lastT = catNow;
    const dt = Math.max(0, Math.min(0.12, dtRaw));
    st.active = true;
    let path = null;
    if (walking) {
      path = catPathFor(el);
    } else {
      st.x = Number(el.transform.x) || 0;
      st.z = Number(el.transform.z) || 0;
      st.heading = -(Number(el.transform.ry) || 0);
      st.walking = false;
      st.pathRef = null;
      st.inited = false;
    }
    // S191: szkielet ma wlasny ruch ciala - wylaczamy proceduralny bob, zeby lapy nie odrywaly sie od podlogi.
    stepCatWalk(st, dt, path, { bobAmp: 0 });
    if (st.moving || st.react || st.msgTime > 0) moving = true; // S665: chodzący kot unieważnia klatkę
    const pose = catVisualPose(st);
    const area = catArea(el);
    let baseY = Number(el.transform.y) || 0;
    if (area === 'counter' && path && path.pts && path.pts.length >= 2 && path.y) baseY = path.y;
    else if (presenting && area === 'floor' && el.catWalk === true) baseY = 0; // chodzacy kot po podlodze zawsze na y=0
    g.position.set(st.x, baseY + pose.dy, st.z);
    // S191: model ragdoll-pet patrzy w +Z - stala korekta obrotu wizualnego.
    g.rotation.set(pose.pitch, pose.rotY + CAT_MODEL_YAW, pose.roll);
    const rig = ensureCatRig(el, g);
    playCatClip(rig, pose.clip || catClipFor(st), dt);
    syncCatSprite(rig, el, st);
  });
  if (!moving && store.state.elements && store.state.elements.some((el) => el && el.tvNews)) moving = true; // S665: TV (ticker/zegar) — klatki dopóki ekran aktywny
  if (moving) { raytrace.markDirty(); markShadowsDirty(); } return moving; // S647: moving → bramka renderu
}

export function shouldRenderFrame(moving) { const act = dynTracker.active(store.state.elements, store.workMode === 'presentation'); if (scene && scene.userData) scene.userData.dynamic = act; if (walker) { dynTracker.shouldRender(camera, renderer, { active: act, moving: true, force: true }); return true; } return dynTracker.shouldRender(camera, renderer, { active: act, moving: !!moving, force: raytrace.isActive() }); } // S665: chodzenie renderuje każdą klatkę
export function invalidate() { dynTracker.markDirty(); } let dimensionGroup = null; let dragArrow = null; // S647: bramka — render tylko gdy dirty/kamera/ruch dynamiczny (zero klatek bezczynnosci bez dynamicznych)

let roomGroup = null;
let wallMeshes = [];
let floorHidden = false; // S113: AR — przełącznik podłogi (ukrycie mesha podłogi w pokoju)
let wallsHidden = false; // S113: AR — przełącznik ścian (ściany + sufit + okna/osłony w ścianach)

// Otwory (drzwi/okna): siatki klikalne + pivoty do animacji otwierania.
export const openingMeshes = [];
export const openingPivots = new Map(); // openingId -> { pivot, type, sign, axis }

export function toggleOpening(id) {
  const o = (store.openings || []).find((x) => x.id === id);
  if (!o) return;
  if (o.type === 'window' && !windowDims(o).openable) return; // okno stałe nie ma skrzydła
  o.open = o.open ? 0 : 1;
  raytrace.markDirty();
}

// S275: otwor (okno/drzwi) pod punktem ekranu - uzywane przy tapnieciu w trybie chodzenia Prezentacji.
function pickOpeningAtClient(clientX, clientY) {
  if (!renderer || !camera || !raycaster || !renderer.domElement || !renderer.domElement.getBoundingClientRect) return null;
  const r = renderer.domElement.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const p = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(p, camera);
  return pickOpening(raycaster);
}
// Zwraca id otworu (drzwi/okna) pod kursorem, jeśli trafiono w jego skrzydło/szybę.
export function pickOpening(ray) {
  const hits = ray.intersectObjects(openingMeshes, false);
  for (const hit of hits) {
    const o = hit.object;
    if (o.visible === false) continue;
    if (o.userData.openingId) return o.userData.openingId;
  }
  return null;
}

let handlesGroup = null;

let axesGroup = null;

let gridHelper = null;
let groundPlane = null;
let roomSketch = null;   // tryb konstrukcji: szkic pomieszczenia (obrys + siatka 10 cm / 1 m)
let sketchKey = '';

function initAxes() {
  axesGroup = makeAxesGroup(makeTextSprite);
  scene.add(axesGroup);
}

function updateAxes() {
  positionAxesGroup(axesGroup, store.room);
}

export function updateGrid() {
  if (gridHelper) { scene.remove(gridHelper); gridHelper = null; }
  gridHelper = makeGridHelper(store.room);
  scene.add(gridHelper);
  updateAxes();
  updateGridVisibility();
}

function floorMaterial(w, d) {
  // Podłoga z biblioteki presetów (S197): panele Egger-style, płytki, mikrocement, jodełka + "własny kolor".
  // Stare projekty (floorColor + floorType, bez floorPreset) trafiają do najbliższego presetu.
  const preset = floorLib.resolvePreset({ preset: store.floorPreset, type: store.floorType, color: store.floorColor });
  // S211: tryb Szybki - polowa rozdzielczosc tekstury (max 512 px), bez mapy roughness i bez anizotropii.
  const fast = fastRender;
  const size = fast ? Math.min(preset.size || 1024, 512) : (preset.size || 1024);
  const colorCanvas = floorLib.buildFloorCanvas(preset, { kind: 'color', size });
  const roughCanvas = fast ? null : floorLib.buildFloorCanvas(preset, { kind: 'roughness', size: Math.min(size, 1024) });
  const rep = floorLib.floorRepeat(preset, w, d);
  const maxAniso = (renderer && renderer.capabilities) ? renderer.capabilities.getMaxAnisotropy() : 1;
  const tex = new THREE.CanvasTexture(colorCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rep.x, rep.y);
  if (preset.rotation) { tex.center.set(0.5, 0.5); tex.rotation = preset.rotation; }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = fast ? 1 : Math.min(8, maxAniso);
  const rtex = fast ? null : new THREE.CanvasTexture(roughCanvas);
  if (rtex) {
    rtex.wrapS = rtex.wrapT = THREE.RepeatWrapping;
    rtex.repeat.set(rep.x, rep.y);
    if (preset.rotation) { rtex.center.set(0.5, 0.5); rtex.rotation = preset.rotation; }
    rtex.colorSpace = THREE.NoColorSpace;
    rtex.anisotropy = Math.min(8, maxAniso);
  }
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughnessMap: rtex,
    roughness: Math.min(1, (preset.roughness == null ? 0.5 : preset.roughness) * 1.3),
    metalness: 0.0
  });
  mat.userData.floorPreset = preset.id;
  return withShareLightmap(mat); // S653: lightmapa podłogi (jeśli aktywna)
}

function wallMaterial() {
  // DoubleSide: ściany/sufit widoczne od środka pomieszczenia (sufit znika przy patrzeniu z góry dzięki updateRoomVisibility).
  return new THREE.MeshStandardMaterial({ color: store.wallColor || 0xe9e3d6, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide, ...wallSurfaceMaterialOptions() });
}

// Tekstura płytek ściennych wg katalogu (S133): blok płytek (format × ułożenie) z fugą i wzorem
// (gładkie / marmur / lastryko). Powtórzenie ustawiane per ściana (repeat), żeby płytki miały stałą wielkość w mm.
function makeWallTileTexture(spec) {
  const sp = spec && spec.tileW ? spec : tileSpecFor({});
  // S239: układanie płytek wg siatki (wiązanie cegiełkowe metro 1/2, 1/3 albo prosto) + kamień (trawertyn/piaskowiec).
  const grid = tileGridFor(sp);
  let cvW = 512, cvH = Math.max(64, Math.round(512 * sp.periodH / sp.periodW));
  if (cvH > 1024) { const f = 1024 / cvH; cvH = 1024; cvW = Math.max(64, Math.round(cvW * f)); }
  const cv = document.createElement('canvas');
  cv.width = cvW; cv.height = cvH;
  const ctx = cv.getContext('2d');
  const hex = String(sp.color || '#f1f2ef').replace('#', '');
  const R = parseInt(hex.slice(0, 2), 16) || 241, G = parseInt(hex.slice(2, 4), 16) || 242, B = parseInt(hex.slice(4, 6), 16) || 239;
  // fuga: jasna/ciemna z katalogu; szerokość ~2-3 mm w skali płytki
  ctx.fillStyle = sp.groutColor || '#d7d5cf';
  ctx.fillRect(0, 0, cvW, cvH);
  const groutMm = sp.format === 'mosaic25' ? 1.6 : Math.max(2, Math.min(4, sp.tileW * 0.012));
  const pxPerMm = cvW / sp.periodW;
  const pyPerMm = cvH / sp.periodH;
  const gap = Math.max(1.5, groutMm * pxPerMm);
  const gapY = Math.max(1.5, groutMm * pyPerMm);
  // deterministyczny generator (stabilny wygląd tekstury między buildami)
  const rnd = (a, b, c) => {
    let h = (Math.imul(a + 1, 374761393) + Math.imul(b + 1, 668265263) + Math.imul(c + 1, 2246822519)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const chipPalette = ['#c96a4b', '#3f6f6a', '#d8b25a', '#8a8f96', '#f7f4ec', '#5a5f66', '#b98b6a'];
  const isStone = sp.pattern === 'stone';
  for (const tile of grid) {
    const tx = tile.col, ty = tile.row;
    const tone = 0.955 + rnd(tx, ty, 1) * (isStone ? 0.12 : 0.09);
    const dr = Math.round((rnd(tx, ty, 2) - 0.5) * (isStone ? 16 : 10)), dg = Math.round((rnd(tx, ty, 3) - 0.5) * (isStone ? 14 : 10)), db = Math.round((rnd(tx, ty, 4) - 0.5) * (isStone ? 12 : 10));
    const cr = Math.max(0, Math.min(255, Math.round(R * tone) + dr)), cg = Math.max(0, Math.min(255, Math.round(G * tone) + dg)), cb = Math.max(0, Math.min(255, Math.round(B * tone) + db));
    const x = tile.x * pxPerMm + gap / 2, y = tile.y * pyPerMm + gapY / 2;
    const w = Math.max(1, tile.w * pxPerMm - gap), h = Math.max(1, tile.h * pyPerMm - gapY);
    // baza płytki: delikatny gradient (połysk glazury; kamień matowy)
    const gr = ctx.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, 'rgb(' + Math.min(255, cr + (isStone ? 7 : 12)) + ',' + Math.min(255, cg + (isStone ? 6 : 12)) + ',' + Math.min(255, cb + (isStone ? 5 : 10)) + ')');
    gr.addColorStop(0.5, 'rgb(' + cr + ',' + cg + ',' + cb + ')');
    gr.addColorStop(1, 'rgb(' + Math.max(0, cr - (isStone ? 12 : 10)) + ',' + Math.max(0, cg - (isStone ? 11 : 10)) + ',' + Math.max(0, cb - (isStone ? 9 : 8)) + ')');
    ctx.fillStyle = gr;
    ctx.fillRect(x, y, w, h);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    if (sp.zellige) drawZelligeTile(ctx, x, y, w, h, tx, ty, rnd); // S372: zellige — plamy szkliwa, rant, smuga światła
    if (sp.pattern === 'marble') {
      // marmur: kilka rozmytych żyłek w chłodnym szarym i ciepłym beżu
      const lw = Math.max(1, Math.min(w, h) * 0.028);
      for (let v = 0; v < 4; v++) {
        const a = rnd(tx * 5 + v, ty * 3 + 7, 5), b = rnd(tx * 3 + 11, ty * 5 + v, 6), c = rnd(tx + v * 7, ty + 13, 7);
        ctx.strokeStyle = v % 2 ? 'rgba(126,132,138,0.5)' : 'rgba(176,166,150,0.42)';
        ctx.lineWidth = lw * (0.6 + c * 0.9);
        ctx.beginPath();
        ctx.moveTo(x - w * 0.1, y + h * (0.1 + 0.8 * a));
        ctx.bezierCurveTo(x + w * (0.25 + 0.2 * c), y + h * (0.05 + 0.9 * b), x + w * (0.6 + 0.2 * b), y + h * (0.1 + 0.8 * a), x + w * 1.1, y + h * (0.15 + 0.75 * c));
        ctx.stroke();
      }
    } else if (sp.pattern === 'terrazzo') {
      // lastryko: kolorowe okruchy (elipsy) na jasnym tle
      const nChips = 16;
      for (let k = 0; k < nChips; k++) {
        const px = x + rnd(tx * 17 + k, ty * 13 + 3, 8) * w;
        const py = y + rnd(tx * 11 + 5, ty * 19 + k, 9) * h;
        const rr = Math.min(w, h) * (0.035 + rnd(tx + k, ty + 2, 10) * 0.075);
        ctx.fillStyle = chipPalette[Math.floor(rnd(tx * 7 + k, ty * 5 + k, 11) * chipPalette.length) % chipPalette.length];
        ctx.beginPath();
        ctx.ellipse(px, py, rr * (0.8 + rnd(k, tx, 12) * 0.5), rr * (0.6 + rnd(k, ty, 13) * 0.5), rnd(tx + k, ty + k, 14) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (isStone) {
      // kamień (trawertyn / piaskowiec): poziome pasma, delikatne żyłki i porowate plamy (ciepłe, matowe)
      const strata = sp.stone === 'sandstone' ? 5 : 8;
      for (let k = 0; k < strata; k++) {
        const yy = y + h * ((k + 0.5) / strata) + (rnd(tx + k, ty + 3, 21) - 0.5) * h / strata * 0.6;
        ctx.strokeStyle = k % 2 ? 'rgba(120,100,76,0.26)' : 'rgba(250,240,222,0.30)';
        ctx.lineWidth = Math.max(1, h * (0.010 + rnd(tx + k, ty, 22) * 0.018));
        ctx.beginPath();
        ctx.moveTo(x - w * 0.05, yy);
        ctx.bezierCurveTo(x + w * 0.3, yy + (rnd(tx, ty + k, 23) - 0.5) * h * 0.06, x + w * 0.65, yy + (rnd(tx + k, ty, 24) - 0.5) * h * 0.06, x + w * 1.05, yy);
        ctx.stroke();
      }
      const nPores = 14;
      for (let k = 0; k < nPores; k++) {
        const px = x + rnd(tx * 13 + k, ty * 7 + 5, 25) * w;
        const py = y + rnd(tx * 5 + 3, ty * 17 + k, 26) * h;
        const rr = Math.max(0.8, Math.min(w, h) * (0.008 + rnd(tx + k, ty + 1, 27) * 0.022));
        ctx.fillStyle = 'rgba(112,92,66,0.20)';
        ctx.beginPath();
        ctx.ellipse(px, py, rr * (1.2 + rnd(k, tx, 28) * 0.8), rr * 0.55, (rnd(tx + k, ty + k, 29) - 0.5) * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // połysk glazury (ukośna smuga) — tylko płytki ceramiczne, kamień jest matowy
    if (!isStone) {
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.beginPath(); ctx.moveTo(x + w * 0.15, y); ctx.lineTo(x + w * 0.45, y); ctx.lineTo(x + w * 0.2, y + h); ctx.lineTo(x - w * 0.1, y + h); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (renderer && renderer.capabilities) tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

// Noc: po zachodzie słońca albo gdy słońce wyłączone przełącznikiem Dzień/Noc

// Swiatlo dzienne z okien: dla kazdego otworu okiennego (zwyklego i dachowego) miekki SpotLight
// skierowany do wnetrza pomieszczenia. Intensywnosc zalezy od wysokosci slonca i orientacji okna,
// barwa miesza chlodne swiatlo nieba z cieplym sloncem. W trybie foto najwieksze okna rzucaja miekkie cienie.
// S212: generator — światła okien powstają porcjami; nocą zostają w scenie z intensywnością 0
// (stała liczba świateł dzień/noc = brak rekompilacji shaderów przy przełączaniu Dzień/Noc).
function* updateDaylightSteps() {
  if (!scene) return;
  if (daylightGroup) { scene.remove(daylightGroup); daylightGroup = null; markShadowsDirty(); }
  if (typeof fastRender !== 'undefined' && fastRender) return; // S211: tryb Szybki - zero SpotLight z okien
  if (!sunLight || iconMode || roomIconMode || !store.showRoom) return;
  if (!daylightDefs.length) return;
  const s = store.sun || {};
  const info = sunInfo(s);
  const dayActive = !isNightNow() && s.enabled !== false && info.altitude > -0.02;
  const dayFactor = Math.max(0, Math.min(1, info.dayFactor));
  const room = store.room || {};
  const diag = Math.max(2500, Math.hypot(room.width || 0, room.depth || 0) + 1500);
  const hlen = Math.hypot(info.dir.x, info.dir.z);
  const skyCol = new THREE.Color(0xdbe8ff);
  const warmCol = new THREE.Color(info.color).lerp(new THREE.Color(kelvinHex(lightingPresetForScene(store.state && store.state.name).keyKelvin)), 0.7); // S476: key z okna wg presetu (3000–3200 K)
  const presLook = (!photoreal && !iconMode && !roomIconMode && !shareEnvTexture && store.workMode === 'presentation') || (vrMode && !iconMode && !roomIconMode);
  const g = new THREE.Group();
  g.name = 'daylight';
  const defs = daylightDefs.slice().sort((a, b) => (b.w * b.h) - (a.w * a.h)).slice(0, 8);
  for (let idx = 0; idx < defs.length; idx++) {
    const d = defs[idx];
    const facing = hlen > 0.05 ? Math.max(0, (d.nx * info.dir.x + d.nz * info.dir.z) / hlen) : 0.5;
    const areaFactor = Math.max(0.35, Math.min(2.0, (d.w * d.h) / 1200000));
    const dayScale = 0.35 + 0.65 * dayFactor;
    const base = (dayActive ? 1 : 0) * 2400000 * areaFactor * dayScale * (0.55 + 0.45 * facing) * ((vrMode || presLook) ? PRES_DAY.dayMul : (photoreal ? 1.0 : 0.85));
    const mixW = presLook ? Math.min(1, 0.6 + 0.3 * facing) : (0.35 + 0.35 * facing);
    const color = skyCol.clone().lerp(warmCol, mixW);
    const angle = Math.min(Math.PI / 2, 1.12);
    const sl = new THREE.SpotLight(color, base, 0, angle, 0.9, 2);
    sl.position.set(d.x, d.y, d.z);
    sl.target.position.set(d.x + d.nx * diag, d.y + d.ny * diag, d.z + d.nz * diag);
    sl.userData.isFillLight = true; // pathtracer pomija (korzysta z HDRI przez otwory okien)
    sl.userData.isDaylight = true;
    if (photoreal && idx < 3) {
      // miekkie cienie z okien (rama/skrzydla, meble) tylko w trybie foto i dla najwiekszych okien
      sl.castShadow = true;
      sl.shadow.mapSize.set(1024, 1024);
      sl.shadow.camera.near = 40;
      sl.shadow.camera.far = diag + 4000;
      sl.shadow.bias = -0.002;
      sl.shadow.normalBias = 2;
    }
    g.add(sl);
    g.add(sl.target);
    yield; // porcja: 1 światło okna
  }
  if (!g.children.length) return;
  daylightGroup = g;
  scene.add(g);
  markShadowsDirty();
}

function updateDaylight() {
  for (const _ of updateDaylightSteps()) { /* synchronicznie */ }
}

// Aktualizuje słońce (kierunek geogr. + data + godzina) i przełącza na sztuczne światło nocą.
export function* updateSunSteps() {
  if (!sunLight) return;
  if (typeof fastRender !== 'undefined' && fastRender) { applyFastLook(); return; } // S211: tryb Szybki - stale swiatlo (Ambient + 1 Directional)
  if (sceneBuildIncomplete) yield* buildSceneSteps(); // S212: dokończ przerwaną przebudowę sceny
  lampCutApplied = false; // updateSun ustawia bazowe natezenia od nowa
  const s = store.sun || {};
  const info = sunInfo(s);
  const on = s.enabled !== false && info.altitude > -0.02;
  sunLight.intensity = on ? info.intensity : 0;
  sunLight.color.setHex(info.color);
  sunLight.position.set(info.dir.x * 6000, info.dir.y * 6000, info.dir.z * 6000);
  sunLight.target.position.set(0, 0, 0);
  // zasięg cienia dopasowany do rozmiaru pomieszczenia (duże mieszkania / parter)
  const room = store.room || {};
  const span = Math.max(5000, Math.max(room.width || 0, room.depth || 0) * 0.75 + 1500);
  const sc = sunLight.shadow.camera;
  if (sc && Math.abs(sc.right - span) > 1) {
    sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span;
    sc.updateProjectionMatrix();
  }
  // Noc: po zachodzie słońca albo gdy słońce jest wyłączone przełącznikiem (Dzień/Noc)
  const night = isNightNow() && (!shareEnvTexture || shareEnvNight); // HDRI offline to gotowe oświetlenie pomieszczenia (świeci też nocą); nocny HDRI zostaje w trybie nocnym
  const vrDay = vrMode && !iconMode && !roomIconMode && !night;
  const presLook = vrDay || (!photoreal && !iconMode && !roomIconMode && !shareEnvTexture && store.workMode === 'presentation' && !night);
  if (presLook) sunLight.intensity = on ? info.intensity * PRES_DAY.sunMul : 0;
  // niebo za oknem: jasne w dzień, ciemne w nocy (we wszystkich trybach)
  if (scene.background && scene.background.isColor) {
    if (vrMode) scene.background.setHex(VR_BG);
    else if (night) scene.background.setHex(NIGHT_LIGHT_POLICY.bg); // S698: neutralne ciemne tło nocy (bez zielono-niebieskiego castu)
    else scene.background.setHex(PRES_DAY.bg); // S422b: tło neutralne (jednolity kolor) — świat na zewnątrz tylko przez okna
  }
  applyExteriorNight(exteriorSkyMat, exteriorGroundMat, night); // S275/S399: grunt i kopuła nieba za oknem dnia/nocy
  if (night) {
    const NP = NIGHT_LIGHT_POLICY, presNight = store.workMode === 'presentation' && !vrMode;
    if (hemiLight) { hemiLight.intensity = presNight ? NP.presentation.hemi : NP.normal.hemi; hemiLight.color.setHex(0xffffff); hemiLight.groundColor.setHex(0x33333a); }
    if (ambientLight) { ambientLight.intensity = presNight ? NP.presentation.ambient : NP.normal.ambient; ambientLight.color.setHex(0xffffff); }
    if (dirLight) { dirLight.intensity = presNight ? NP.presentation.dir : NP.normal.dir; dirLight.color.setHex(0xffffff); }
    if (!photoreal && !iconMode) {
      scene.environment = (shareEnvNight && shareEnvTexture) ? shareEnvTexture : ensureDarkEnvTexture();
      scene.environmentIntensity = (shareEnvNight && shareEnvTexture) ? shareEnvIntensity : (presNight ? NP.presentation.envIntensity : NP.normal.envIntensity);
      renderer.toneMapping = (shareEnvNight && shareEnvTexture) ? THREE.ACESFilmicToneMapping : (presNight ? THREE.AgXToneMapping : THREE.NoToneMapping);
      renderer.toneMappingExposure = (shareEnvNight && shareEnvTexture) ? 0.95 : (presNight ? NP.presentation.exposure : NP.normal.exposure);
      if (presGradePass) presGradePass.enabled = false; // S698: bez dziennego grade (przepalenie + grade dawały zielonkawy cast)
      if (shareGradePass && !(shareEnvNight && shareEnvTexture)) shareGradePass.enabled = false;
    }
  } else if (presLook) {
    // Prezentacja (dzień): wygląd jak render Cycles — AgX, mniej płaskiego wypełnienia, ciepłe słońce, delikatne env.
    if (!presEnvTexture) { if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer); presEnvTexture = pmrem.fromScene(buildStudioEnv(PRES_DAY.env), 0.05).texture; }
    scene.environment = presEnvTexture; scene.environmentIntensity = 1.0;
      if (hemiLight) { hemiLight.intensity = PRES_DAY.hemi; hemiLight.color.setHex(0xfff2e2); hemiLight.groundColor.setHex(0x453d34); } if (ambientLight) { ambientLight.intensity = PRES_DAY.ambient; ambientLight.color.setHex(0xffead6); }
      if (dirLight) { dirLight.intensity = PRES_DAY.dir; dirLight.color.setHex(0xffedd8); }
      applyLightingPresetLook(lightingPresetForScene(store.state && store.state.name), { hemiLight, ambientLight, dirLight, renderer });
      renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = PRES_DAY.exposure; if (presGradePass && !vrMode) presGradePass.enabled = true;
  } else {
    if (presGradePass) presGradePass.enabled = false; if (shareGradePass) shareGradePass.enabled = false;
    if (hemiLight) { hemiLight.intensity = info.dayFactor > 0.1 ? 0.9 : 0.7; hemiLight.color.setHex(0xffffff); hemiLight.groundColor.setHex(0x33333a); } if (ambientLight) { ambientLight.intensity = info.dayFactor > 0.1 ? 0.3 : 0.5; ambientLight.color.setHex(0xffffff); }
    if (dirLight) { dirLight.intensity = 1.6; dirLight.color.setHex(0xffffff); }
    if (!photoreal && !iconMode) { scene.environment = ensureDarkEnvTexture(); scene.environmentIntensity = 1.0; renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1.0; }
  }
  // VR: wygląd jak w prezentacji (dzień) albo noc z lampami + delikatnym studiem (żeby nie było czarne).
  // Nie wchodzimy w blok trybu Foto (ACES/HDRI panora ma) — w goglach dawał przepalone biele i gubił tekstury.
  if (vrMode && !iconMode && !roomIconMode) {
    scene.fog = null;
    if (!presEnvTexture) { if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer); presEnvTexture = pmrem.fromScene(buildStudioEnv(PRES_DAY.env), 0.05).texture; }
    scene.environment = presEnvTexture; scene.environmentIntensity = 1.0;
    if (night) {
      // Noc w VR: lampy (updateNightLights) + delikatne studio i mały ambient — wnętrze czytelne, ale wieczorowe.
      if (hemiLight) { hemiLight.intensity = 0.06; hemiLight.color.setHex(0xfff2e2); hemiLight.groundColor.setHex(0x2a2520); }
      if (ambientLight) { ambientLight.intensity = 0.02; ambientLight.color.setHex(0xffead6); }
      if (dirLight) { dirLight.intensity = 0.12; dirLight.color.setHex(0xffedd8); }
      renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 0.95;
      if (scene.background && scene.background.isColor) scene.background.setHex(0x0b0e14);
    } else {
      // Dzień: wartości z gałęzi presLook (AgX, PRES_DAY, słońce z sunMul); tło zostaje VR_BG (bez panoramy HDRI).
      renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = PRES_DAY.exposure;
      if (scene.background && scene.background.isColor) scene.background.setHex(VR_BG);
    }
    if (shareGradePass) shareGradePass.enabled = false;
  } else if (photoreal && !iconMode) {
    if (night) {
      if (shareEnvNight && shareEnvTexture) {
        // Noc z pipeline'u offline: nocny HDRI (lampy + ciemne niebo) zostaje jako scene.environment
        scene.environment = shareEnvTexture; scene.environmentIntensity = shareEnvIntensity; scene.background = new THREE.Color(0x070b12); if (dirLight) dirLight.intensity = 0.02;
        renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = SHARE_NIGHT.exposure; if (presGradePass) presGradePass.enabled = false; setShareGrade(true, true);
      } else {
        // S600: Foto+Noc — ciemne srodowisko, zero slonca, niska ekspozycja (nie bialy dzien)
        scene.environment = ensureDarkEnvTexture(); scene.environmentIntensity = 0.02; scene.background = new THREE.Color(0x070b12); if (dirLight) dirLight.intensity = 0.02; if (sunLight) sunLight.intensity = 0;
        renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = PHOTO_NIGHT_EXPOSURE; if (presGradePass) presGradePass.enabled = false; if (shareGradePass) shareGradePass.enabled = false; if (hemiLight) hemiLight.intensity = NIGHT_LIGHT_POLICY.photo.hemi; if (ambientLight) ambientLight.intensity = NIGHT_LIGHT_POLICY.photo.ambient; // S698: Foto+Noc wg polityki
      }
    } else {
      const dayF = Math.max(0, Math.min(1, info.dayFactor));
      if (shareEnvTexture) {
        // ?share=<id> (HDRI offline) w dzień: HDRI niesie światło pomieszczenia — mniej sztucznego wypełnienia,
        // przyciemniona ekspozycja jak render Cycles + lekki grade (kontrast/nasycenie), żeby czuć głębię HDRI.
        scene.environment = shareEnvTexture;
        scene.environmentIntensity = shareEnvIntensity;
        scene.background = new THREE.Color(SHARE_DAY.bg);
        if (hemiLight) { hemiLight.intensity = SHARE_DAY.hemi; hemiLight.color.setHex(0xffffff); hemiLight.groundColor.setHex(0x33333a); }
        if (ambientLight) { ambientLight.intensity = SHARE_DAY.ambient; ambientLight.color.setHex(0xffffff); }
        if (dirLight) dirLight.intensity = SHARE_DAY.dir;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = SHARE_DAY.exposure;
        if (presGradePass) presGradePass.enabled = false;
        setShareGrade(true, false);
      } else {
        scene.environment = hdrTexture || envTexture;
        scene.environmentIntensity = (hdrTexture ? 0.44 : 0.38) * (0.6 + 0.4 * dayF);
        if (vrMode) scene.background = new THREE.Color(VR_BG);
        else scene.background = new THREE.Color(0xb8bdc2); // S422b: neutralne tło (bez panoramy HDRI)
        if (dirLight) dirLight.intensity = 1.45;
        renderer.toneMapping = THREE.ACESFilmicToneMapping; // S259: ACES takze w trybie HDRI
        renderer.toneMappingExposure = PHOTO_EXPOSURE;
        if (shareGradePass) shareGradePass.enabled = false;
      }
    }
  }
  if (raytrace && raytrace.setEnvIntensity) raytrace.setEnvIntensity(raytraceEnvIntensity());
  yield; // S212: porcja — parametry słońca/nieba
  yield* updateDaylightSteps(); // S212: światła okien porcjami
  yield* updateNightLightsSteps(); // S212: lampy/LED/ekrany porcjami
  applyNightLampCut();
  try { refreshShareLightmapForTime(); } catch (e) {} // S661: lightmapa dzień/noc
  raytrace.markDirty();
  markShadowsDirty();
  updateShareBounce();
  applyQuality();
}

export function updateSun() {
  for (const _ of updateSunSteps()) { /* synchronicznie (zgodność) */ } dynTracker.markDirty();
}

// Globalna jasność lampek i świateł LED (0..LAMP_BRIGHTNESS_MAX, 1 = baza) — wspólny mnożnik dla wszystkich sztucznych
// źródeł światła (lampki, lampy sufitowe, listwy LED). Wartość trzymana w store.lampBrightness.
function lampFactor() {
  const v = store.lampBrightness;
  const x = (typeof v === 'number') ? Math.max(0, Math.min(store.LAMP_BRIGHTNESS_MAX, v)) : 1;
  // S203: percepcja jasności jest logarytmiczna — suwak liniowy dawał za jasne nocne lampki
  // (10% = 0,1 mocy wyglądało jak sporo światła). Poniżej 100% skalujemy kwadratowo:
  // 10% → 1% mocy (ledwo widoczna poświata), 50% → 25% (nastrojowo), 100% → 100%.
  // Powyżej 100% zostaje zakres liniowy do 200% (2x baza), żeby nie przepalać sceny.
  return x <= 1 ? x * x : x;
}
function lampIntensity(base) { return base * lampFactor(); }

// Ustawia globalną jasność lampek i natychmiast aktualizuje światła oraz (jeśli aktywny) ray tracing.
export function* setLampBrightnessSteps(v) {
  if (typeof v === 'number') store.setLampBrightness(v);
  if (sceneBuildIncomplete) yield* buildSceneSteps(); // S212: dokończ przerwaną przebudowę sceny
  yield* applyLampBrightnessSteps();
}

export function setLampBrightness(v) {
  for (const _ of setLampBrightnessSteps(v)) { /* synchronicznie */ }
}

// Włącznik pojedynczej lampy (klik w lampę / przycisk w panelu właściwości): przełącza el.lightOn
// i odbudowuje scenę (emissive klosza + światło punktowe nocą). Stan zapisuje się w projekcie.
export function toggleLamp(elId) {
  const el = store.getEl(elId);
  if (!el || !isLampElement(el)) return false;
  el.lightOn = el.lightOn === false;
  withLightBusy(() => (function* () {
    yield* buildSceneSteps();
    yield* updateNightLightsSteps();
    if (store.hooks && typeof store.hooks.refreshProps === 'function') { try { store.hooks.refreshProps(); } catch (e) {} }
    if (store.hooks && typeof store.hooks.draftSoon === 'function') { try { store.hooks.draftSoon(); } catch (e) {} }
  })(), { key: 'lamp-toggle', heavy: true });
  return true;
}

// Przełącznik przy drzwiach (S153): gasi/zapala całe światło na górze - taśmy LED sufitu (store.ceilingLight)
// oraz lampy sufitowe (plafon, żyrandol, lampa wisząca, lampa-sufitowa.glb). Lampki stojące/nocne zostają bez zmian.
// Stan "włączone" = LED sufitu włączony albo któraś lampa sufitowa świeci; wtedy gasimy wszystko, w przeciwnym razie zapalamy.
// Jasność LED (ceilingLight.brightness) jest zachowywana przy gaszeniu i przywracana przy zapalaniu (stan w projekcie).
export function toggleCeilingLights() {
  const cl = normalizeCeilingLight(store.ceilingLight);
  const els = (store.state && store.state.elements) || [];
  const ceilLamps = els.filter(isCeilingLampElement);
  const anyOn = cl.enabled || ceilLamps.some((el) => el.lightOn !== false);
  const on = !anyOn;
  const next = Object.assign({}, cl, { enabled: on });
  if (on && !(next.brightness > 0)) next.brightness = CEILING_LIGHT_DEFAULT.brightness;
  store.setCeilingLight(next);
  ceilLamps.forEach((el) => { el.lightOn = on; });
  withLightBusy(() => (function* () {
    yield* buildSceneSteps();
    yield; // porcja: pokój
    updateRoom(); // taśmy LED sufitu i światła taśm są budowane od nowa w pokoju (wg ceilingLight.enabled)
    yield;
    yield* updateNightLightsSteps();
    if (store.hooks && typeof store.hooks.syncCeilingLight === 'function') { try { store.hooks.syncCeilingLight(); } catch (e) {} }
    if (store.hooks && typeof store.hooks.refreshProps === 'function') { try { store.hooks.refreshProps(); } catch (e) {} }
    if (store.hooks && typeof store.hooks.draftSoon === 'function') { try { store.hooks.draftSoon(); } catch (e) {} }
  })(), { key: 'ceiling-toggle', heavy: true });
  return true;
}

// S199: ścienny przycisk światła - gasi/zapala lampy (dekoracyjne) w promieniu ~3 m od przycisku.
// Gdy w pobliżu nie ma żadnej lampy, działa jak dotychczasowy przełącznik (toggleCeilingLights).
export function toggleLightsNearSwitch(elId, radius = 3000) {
  const sw = store.getEl(elId);
  if (!sw) return false;
  const els = (store.state && store.state.elements) || [];
  const sx = (sw.transform && sw.transform.x) || 0, sz = (sw.transform && sw.transform.z) || 0;
  const near = els.filter((el) => {
    if (!isLampElement(el) || !el.transform) return false;
    const dx = (el.transform.x || 0) - sx, dz = (el.transform.z || 0) - sz;
    return Math.hypot(dx, dz) <= radius;
  });
  if (!near.length) return toggleCeilingLights();
  const on = !near.some((el) => el.lightOn !== false);
  near.forEach((el) => { el.lightOn = on; });
  withLightBusy(() => (function* () {
    yield* buildSceneSteps();
    yield;
    updateRoom();
    yield;
    yield* updateNightLightsSteps();
    if (store.hooks && typeof store.hooks.refreshProps === 'function') { try { store.hooks.refreshProps(); } catch (e) {} }
    if (store.hooks && typeof store.hooks.draftSoon === 'function') { try { store.hooks.draftSoon(); } catch (e) {} }
  })(), { key: 'wall-switch-toggle', heavy: true });
  return true;
}

// Zasłony (klik w zasłonę / przycisk w panelu właściwości): przełącza el.curtainOpen.
// Animacja rozsuwania odbywa się płynnie w updateAnimations (bez przebudowy sceny).
export function toggleCurtain(elId) {
  const el = store.getEl(elId);
  if (!el || !isCurtainElement(el)) return false;
  el.curtainOpen = !el.curtainOpen;
  if (store.hooks && typeof store.hooks.refreshProps === 'function') { try { store.hooks.refreshProps(); } catch (e) {} }
  if (store.hooks && typeof store.hooks.draftSoon === 'function') { try { store.hooks.draftSoon(); } catch (e) {} }
  raytrace.markDirty();
  return true;
}

// --- S110: VR — interakcje spustem (drzwi/szuflady mebla, lampy, zasłony) ---
// Czy obiekt jest widoczny w scenie (także gdy ukryty jest rodzic — warstwy, ściany pokoju w VR).
function vrVisible(o) {
  for (let p = o; p; p = p.parent) if (p.visible === false) return false;
  return true;
}

// Elementy otwierane spustem: drzwi, szuflady, stelaż podnoszony, rolety/żaluzje (jak runOpenClose w app.js).
function vrOpenable(el) {
  return !!(el && (el.type === 'door' || el.type === 'drawer' || el.liftPart ||
    (el.type === 'appliance' && (el.appliance === 'roller' || el.appliance === 'blinds'))));
}

// Akcja spustu VR dla trafionego elementu (null = nieinteraktywny): lampa → światło, zasłona → rozsuń/zasuń,
// drzwi/szuflady → cała szafka (wszystkie otwierane elementy tej samej grupy — jak „otwórz szafkę” z pickedGroup).
export function vrActionFor(el) {
  if (!el) return null;
  if (isLampElement(el)) return { kind: 'lamp', elId: el.id, ids: [el.id] };
  if (isCurtainElement(el)) return { kind: 'curtain', elId: el.id, ids: [el.id] };
  const group = el.groupId ? store.state.elements.filter((x) => x.groupId === el.groupId) : [el];
  const ids = group.filter(vrOpenable).map((x) => x.id);
  if (!ids.length) return null;
  return { kind: 'open', elId: el.id, ids };
}

// Promień kontrolera VR (world, mm): pierwszy widoczny mebel decyduje — interaktywny daje cel,
// nieinteraktywny zasłania dalsze obiekty (nie przestrzeliwujemy przez szafę w lampę za nią).
// Zwraca { kind, elId, ids, distance, point } albo null.
export function vrPickInteractive(rc) {
  if (!rc || !raycasterMeshes.length) return null;
  const hits = rc.intersectObjects(raycasterMeshes, false);
  for (const hit of hits) {
    const o = hit.object;
    if (!vrVisible(o)) continue;
    const el = store.getEl(o.userData.elId);
    if (!el) continue;
    const act = vrActionFor(el);
    if (!act) return null;
    return Object.assign({ distance: hit.distance, point: hit.point }, act);
  }
  return null;
}

// Wykonuje akcję spustu dla celu z vrPickInteractive (ponowny spust zamyka drzwi / gasi lampę / zasuwa zasłonę).
export function vrApplyInteractive(t) {
  if (!t) return null;
  if (t.kind === 'lamp') return toggleLamp(t.elId) ? t : null;
  if (t.kind === 'curtain') return toggleCurtain(t.elId) ? t : null;
  if (t.kind !== 'open') return null;
  const els = (t.ids || []).map((id) => store.getEl(id)).filter(Boolean);
  if (!els.length) return null;
  const desired = els.some((x) => !!x.open) ? 0 : 1; // którekolwiek otwarte → zamknij wszystkie
  els.forEach((x) => { x.open = desired; });
  if (store.hooks && typeof store.hooks.refreshProps === 'function') { try { store.hooks.refreshProps(); } catch (e) {} }
  return t;
}

// S212: generator — jasność lampek porcjami (co 16 obiektów yield). Nocną moc świateł lamp skalujemy
// przez nightK (światła lamp istnieją też w dzień z intensywnością 0 — stała liczba świateł).
function* applyLampBrightnessSteps() {
  if (!scene) return;
  const f = lampFactor();
  const night = isNightNow();
  const nightK = night ? 1 : 0;
  const c = ceilingLightConfig();
  const ceilOnNow = c.enabled && c.factor > 0 && !!(store.showRoom && store.room);
  const objs = [];
  scene.traverse((o) => { objs.push(o); });
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    if (o.isLight && o.userData.isLampLight && typeof o.userData.lampBaseIntensity === 'number') {
      const lel = o.userData.lampElId ? store.getEl(o.userData.lampElId) : null;
      const fbOff = o.userData.isCeilingFallback && ceilOnNow;
      // S276b: w nocy lampy domyslnie ON (poza lightOn:false), w dzien domyslnie OFF (ON tylko po kliknieciu: lightOn:true)
      const litLamp = night ? !(lel && lel.lightOn === false) : !!(lel && lel.lightOn === true);
      o.intensity = o.userData.lampBaseIntensity * (litLamp ? f : 0) * (fbOff ? 0 : 1);
    }
    if (o.isLight && o.userData.isCeilingLight && typeof o.userData.ceilingBaseIntensity === 'number') {
      o.intensity = o.userData.ceilingBaseIntensity * c.factor * f * nightK * (c.enabled ? 1 : 0);
    }
    if (o.isMesh && o.userData.isScreenMesh) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const isNews = !!o.userData.tvNews; // S333: news zawsze podświetlony (jak w updateScreenGlow)
      const base = (typeof o.userData.screenBaseIntensity === 'number') ? o.userData.screenBaseIntensity : 1;
      if (night && (isNews || screenNightOn(typeof store.getEl === 'function' ? store.getEl(o.userData.screenElId) : null, store.sun))) {
        mats.forEach((m) => { if (m && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = isNews ? Math.max(base, SCREEN_NIGHT_EMISSIVE_INTENSITY * f) : SCREEN_NIGHT_EMISSIVE_INTENSITY * f; });
      } else {
        mats.forEach((m) => { if (m && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = isNews ? base : base * (f > 0 ? 1 : 0); });
      }
      continue;
    }
    if (o.isMesh && o.userData.isLampMesh && typeof o.userData.lampBaseEmissive === 'number') {
      const el = store.getEl(o.userData.elId);
      // S276b: w dzien emisja lamp/LED domyslnie 0 (tylko tryb nocy albo jawne lightOn:true)
      const litMesh = night ? !(el && el.lightOn === false) : !!(el && el.lightOn === true);
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { if (m && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = o.userData.lampBaseEmissive * (litMesh ? f : 0); });
    }
    if (o.isMesh && o.userData.isCeilingLightMesh) {
      const intensity = (night ? CEILING_EMISSIVE_NIGHT : CEILING_EMISSIVE_DAY) * c.factor * f;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { if (m && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = intensity; });
    }
    if ((i & 15) === 15) yield; // porcja: 16 obiektów
  }
  applyNightLampCut();
  raytrace.markDirty();
}

function applyLampBrightness() {
  for (const _ of applyLampBrightnessSteps()) { /* synchronicznie */ }
}

// Noc + jasnosc lampek 0%: gasimy resztki nocnego wypelnienia (hemi/ambient/dir), zeby zostaly tylko zarysy.
// Zapisuje wartosci ustawione przez updateSun i przywraca je, gdy jasnosc wroci powyzej zera.
let lampCutApplied = false;
let lampCutSaved = null;
function applyNightLampCut() {
  if (typeof fastRender !== 'undefined' && fastRender) return; // S211: tryb Szybki nie gasi swojego minimalnego swiatla
  const off = isNightNow() && lampFactor() === 0;
  if (off) {
    if (!lampCutApplied) {
      lampCutSaved = {
        hemi: hemiLight ? hemiLight.intensity : null,
        ambient: ambientLight ? ambientLight.intensity : null,
        dir: dirLight ? dirLight.intensity : null
      };
      lampCutApplied = true;
    }
    if (hemiLight) hemiLight.intensity = 0;
    if (ambientLight) ambientLight.intensity = 0;
    if (dirLight) dirLight.intensity = 0;
  } else if (lampCutApplied) {
    if (hemiLight && lampCutSaved && lampCutSaved.hemi != null) hemiLight.intensity = lampCutSaved.hemi;
    if (ambientLight && lampCutSaved && lampCutSaved.ambient != null) ambientLight.intensity = lampCutSaved.ambient;
    if (dirLight && lampCutSaved && lampCutSaved.dir != null) dirLight.intensity = lampCutSaved.dir;
    lampCutApplied = false;
    lampCutSaved = null;
  }
}

// Ekrany monitorów/telewizorów: nocą podbijamy emissive ekranu (dzień bez zmian).
// S333: ekran z newsem (tvNews) jest ZAWSZE podświetlony — w dzień bazową emisją (czytelny w świetle dnia,
// także przy suwaku lampek na 0), a nocą co najmniej bazową („TV do 24” i suwak go nie gaszą).
function updateScreenGlow(night) {
  if (!scene) return;
  const f = lampFactor();
  scene.traverse((o) => {
    if (!o.isMesh || !o.userData.isScreenMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const isNews = !!o.userData.tvNews;
    const baseE = (typeof o.userData.screenBaseEmissive === 'number') ? o.userData.screenBaseEmissive : 0x000000;
    const baseI = (typeof o.userData.screenBaseIntensity === 'number') ? o.userData.screenBaseIntensity : 1;
    if (night) {
      const on = isNews || screenNightOn(typeof store.getEl === 'function' ? store.getEl(o.userData.screenElId) : null, store.sun);
      o.userData.isLampMesh = on;
      o.userData.lampBaseEmissive = SCREEN_NIGHT_EMISSIVE_INTENSITY;
      mats.forEach((m) => {
        if (!m) return;
        if (m.emissive && m.emissive.setHex) m.emissive.setHex(on ? (o.userData.tvNews ? 0xffffff : SCREEN_NIGHT_EMISSIVE) : baseE);
        if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = isNews ? Math.max(baseI, o.userData.lampBaseEmissive * f) : (on ? o.userData.lampBaseEmissive * f : 0);
      });
    } else {
      o.userData.isLampMesh = false;
      delete o.userData.lampBaseEmissive;
      mats.forEach((m) => {
        if (!m) return;
        if (m.emissive && m.emissive.setHex) m.emissive.setHex(baseE);
        if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = isNews ? baseI : baseI * (f > 0 ? 1 : 0);
      });
    }
  });
}

// Oświetlenie sufitowe LED: konfiguracja z domyślnymi wartościami i mnożnikiem jasności (0..1).
function ceilingLightConfig() {
  const c = normalizeCeilingLight(store.ceilingLight);
  return Object.assign({}, c, { factor: c.brightness / 100 });
}
// Emissive taśm sufitowych: w dzień delikatny element, nocą wyraźny (nadal nie razi jak jarzeniówka).
function applyCeilingLightGlow(night) {
  if (!scene) return;
  const c = ceilingLightConfig();
  const intensity = (night ? CEILING_EMISSIVE_NIGHT : CEILING_EMISSIVE_DAY) * c.factor * lampFactor();
  const washOpacity = (night ? CEILING_WASH_NIGHT : CEILING_WASH_DAY) * c.factor * lampFactor();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.isCeilingLightMesh) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { if (m && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = intensity; });
    } else if (o.userData.isCeilingLightWash) { // S223: gradient na suficie przy ścianach (ambient cove)
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { if (m && typeof m.opacity === 'number') m.opacity = washOpacity; });
    }
  });
}
// Szybka aktualizacja (suwak jasności w panelu): emissive taśm + natężenie istniejących świateł punktowych,
// bez przebudowy pomieszczenia.
export function applyCeilingLight() {
  if (!scene) return;
  applyCeilingLightGlow(isNightNow());
  const c = ceilingLightConfig();
  scene.traverse((o) => {
    if (o.isLight && o.userData.isCeilingLight && typeof o.userData.ceilingBaseIntensity === 'number') {
      o.intensity = o.userData.ceilingBaseIntensity * c.factor * lampFactor();
    }
  });
  raytrace.markDirty();
}

// Nocą (w każdym trybie): punktowe światła w miejscach lamp (lampka, lampa-sufitowa) — ciepłe, o ograniczonym zasięgu.
let nightLightsGroup = null;
// S212: generator — lampy/LED/ekrany tworzone porcjami (1 światło na yield). Światła istnieją też w dzień
// z intensywnością 0 (stała liczba świateł i cieni dzień/noc → brak rekompilacji shaderów przy zmianie pory).
export function* updateNightLightsSteps() {
  if (typeof fastRender !== 'undefined' && fastRender) { // S211: tryb Szybki - nie tworzymy PointLight/SpotLight/RectArea (lampki, LED sufitu, ekrany)
    if (nightLightsGroup) { scene.remove(nightLightsGroup); nightLightsGroup = null; }
    return;
  }
  if (nightLightsGroup) { scene.remove(nightLightsGroup); nightLightsGroup = null; markShadowsDirty(); }
  const s = store.sun || {};
  const info = sunInfo(s);
  const night = s.enabled === false || info.dayFactor < 0.28;
  updateScreenGlow(night); // S286: ekrany (TV) swieca w nocy tez w HDRI
  const nightK = night ? 1 : 0;
  applyCeilingLightGlow(night);
  const g = new THREE.Group();
  const LAMP_DY = { 'lampka.glb': 280, 'lampa-sufitowa.glb': -160 };
  const LAMP_PROC_DY = { 'ceiling-plafond': -0.62, 'ceiling-chandelier': -0.42, 'ceiling-globe': -0.5, 'ceiling-pendant': -0.86, 'ceiling-ring': -0.72, 'wall-lamp': 0.44, 'floor-lamp': 0.88, 'table-lamp': 0.76, 'led-strip': 0.35, 'wow-pendant': -0.87, 'wow-sconce': 0.62 }; // S381: oprawy WOW v2
  let anyLamp = false;
  const els = store.state.elements || [];
  for (let ei = 0; ei < els.length; ei++) {
    const el = els[ei];
    let dy = null;
    if (el.type === 'model' && el.model && LAMP_DY[el.model] != null) dy = LAMP_DY[el.model];
    else if (el.type === 'appliance' && LAMP_PROC_DY[el.appliance] != null) dy = LAMP_PROC_DY[el.appliance] * (el.height || 400);
    if (dy == null) continue;
    anyLamp = true;
    const isPhoto = photoreal && !iconMode;
    // Świat jest w milimetrach — natężenie światła punktowego skaluje się z d² (1,5 m = 1500 jedn.)
    const lampBase = isPhoto ? 3200000 : 2600000;
    // S212: zgaszona lampa też dostaje światło (intensywność 0) — liczba świateł nie skacze przy przełączaniu.
    // S276b: dzien - swieci tylko lampa jawnie wlaczona (lightOn:true); noc - domyslnie ON (poza lightOn:false)
    const litLamp = night ? el.lightOn !== false : el.lightOn === true;
    const pl = new THREE.PointLight(0xffc98f, litLamp ? lampIntensity(lampBase) : 0, 4200, 2);
    pl.position.set(el.transform.x || 0, (el.transform.y || 0) + dy, el.transform.z || 0);
    // lampy rzucają cienie (PointLight → 6 ścian mapy cienia)
    pl.castShadow = true;
    pl.shadow.mapSize.set(512, 512);
    pl.shadow.camera.near = 180; // klipsuje własną geometrię lampy (klosz), żeby nie zasłaniała światła
    pl.shadow.camera.far = 4200;
    pl.shadow.bias = -0.004;
    pl.userData.isLampLight = true;
    pl.userData.lampBaseIntensity = lampBase;
    pl.userData.lampElId = el.id;
    g.add(pl);
    yield; // porcja: 1 lampa
  }
  // Oświetlenie sufitowe LED (cove/halo): S194 — światło powierzchniowe RectAreaLight per taśma (tylko nocą).
  // Każda taśma świeci całą powierzchnią w dół (bez plam po pojedynczych punktach).
  // Gdy włączone i nie ma lampek, zastępuje domyślne światło pod sufitem — wnętrze oświetla wtedy sama poświata cove.
  const clCfg = ceilingLightConfig();
  const clStrips = (clCfg.enabled && store.showRoom && store.room)
    ? ceilingLightStrips(store.room, clCfg, { slope: store.slope || 0 })
    : [];
  const ceilingOn = clStrips.length > 0 && clCfg.factor > 0;
  // S212: taśmy liczymy zawsze (także wyłączone), światła dostają intensywność 0 — stała liczba RectAreaLight.
  const clCfgAll = Object.assign({}, clCfg, { enabled: true });
  const clAll = (store.showRoom && store.room)
    ? ceilingLightStrips(store.room, clCfgAll, { slope: store.slope || 0 })
    : [];
  if (clAll.length) {
    ensureRectAreaLightLib();
    const isPhoto = photoreal && !iconMode;
    const opts = { slope: store.slope || 0, photo: isPhoto };
    const clK = nightK * (clCfg.enabled ? 1 : 0);
    const areas = ceilingLightAreas(store.room, clCfgAll, opts);
    for (let ai = 0; ai < areas.length; ai++) {
      const a = areas[ai];
      const rl = new THREE.RectAreaLight(a.color, a.intensity * lampFactor(), a.width, a.height);
      rl.position.set(a.x, a.y, a.z);
      rl.rotation.set(a.rotationX, 0, a.rotationZ);
      rl.intensity = a.intensity * lampFactor() * clK;
      rl.userData.isCeilingLight = true;
      rl.userData.ceilingBaseIntensity = a.baseIntensity;
      g.add(rl);
      if ((ai & 1) === 1) yield; // porcja: 2 taśmy
    }
    // 1–2 delikatne światła wypełniające (bez cieni, w środku pomieszczenia) — tylko miękkie rozproszenie.
    // W raytrace pomijane (isFillLight), bo pathtracer liczy światło z RectAreaLight fizycznie.
    const fills = ceilingLightFills(store.room, clCfgAll, opts).slice(0, CEILING_LIGHT_MAX_FILLS);
    for (let fi = 0; fi < fills.length; fi++) {
      const f = fills[fi];
      const fl = new THREE.PointLight(f.color, f.intensity * lampFactor(), CEILING_LIGHT_FILL_RANGE, 2);
      fl.position.set(f.x, f.y, f.z);
      fl.castShadow = false;
      fl.intensity = f.intensity * lampFactor() * clK;
      fl.userData.isCeilingLight = true;
      fl.userData.ceilingBaseIntensity = f.baseIntensity;
      fl.userData.isFillLight = true;
      g.add(fl);
      yield;
    }
  }
  if (!anyLamp) {
    // brak lamp — jedno łagodne światło pod sufitem, żeby dało się ocenić wnętrze nocą
    const r = store.room || {};
    const isPhoto = photoreal && !iconMode;
    const lampBase = isPhoto ? 4500000 : 4000000;
    const pl = new THREE.PointLight(0xffc98f, nightK * (ceilingOn ? 0 : lampIntensity(lampBase)), 5000, 2);
    pl.position.set(0, Math.max(1800, (r.height || 2500) * 0.82), 0);
    pl.castShadow = true;
    pl.shadow.mapSize.set(512, 512);
    pl.shadow.camera.near = 120;
    pl.shadow.camera.far = 5000;
    pl.shadow.bias = -0.004;
    pl.userData.isLampLight = true;
    pl.userData.lampBaseIntensity = lampBase;
    pl.userData.isCeilingFallback = true;
    g.add(pl);
    yield;
  }
  // Ekrany monitorów/telewizorów: delikatne chłodne światło przed ekranem (sterowane tym samym suwakiem).
  if (scene) {
    const isPhoto = photoreal && !iconMode;
    const screenBase = isPhoto ? SCREEN_LIGHT_BASE_PHOTO : SCREEN_LIGHT_BASE;
    scene.updateMatrixWorld(true);
    const screens = [];
    scene.traverse((o) => { if (o.isMesh && o.userData.isScreenMesh) screens.push(o); });
    for (let si = 0; si < screens.length; si++) {
      const o = screens[si];
      let visible = true;
      for (let p = o; p; p = p.parent) { if (p.visible === false) { visible = false; break; } }
      if (!visible) continue;
      const pos = new THREE.Vector3();
      o.getWorldPosition(pos);
      const n = o.userData.screenNormal;
      const normal = (n && n.isVector3 ? n.clone() : new THREE.Vector3((n && n.x) || 0, (n && n.y) || 0, (n && n.z) || 1)).transformDirection(o.matrixWorld).normalize();
      pos.addScaledVector(normal, o.userData.screenOffset || 170);
      const pl = new THREE.PointLight(SCREEN_LIGHT_COLOR, nightK * ((o.userData.tvNews || screenNightOn(typeof store.getEl === 'function' ? store.getEl(o.userData.screenElId) : null, store.sun)) ? lampIntensity(screenBase) : 0), SCREEN_LIGHT_RANGE, 2);
      pl.position.copy(pos);
      pl.userData.isLampLight = true;
      pl.userData.lampBaseIntensity = screenBase;
      pl.userData.isScreenLight = true;
      g.add(pl);
      yield;
    }
  }
  nightLightsGroup = g;
  scene.add(g);
  markShadowsDirty();
}

export function updateNightLights() {
  for (const _ of updateNightLightsSteps()) { /* synchronicznie (zgodność) */ }
}

// S212: generator nad updateRoom (porcja: pokój) — pozwala odmalować klatkę przed ciężką przebudową.
export function* updateRoomSteps() {
  yield;
  updateRoom();
  yield;
}

// S223: scalanie boxów w jedną geometrię (profil karnisza / taśma LED = 1 draw call zamiast 4).
function mergeCeilingBoxes(boxes) {
  const chunks = boxes.map((b) => {
    const g = new THREE.BoxGeometry(b.w, b.h, b.d).toNonIndexed();
    g.translate(b.x || 0, b.y || 0, b.z || 0);
    return g;
  });
  let n = 0;
  for (const g of chunks) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of chunks) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return geo;
}

// S223: gradientowa poświata na suficie przy ścianach (alpha 1 przy ścianie → 0 w środku pokoju).
function makeCeilingWashTexture(w, d, css, depth) {
  const S = 256; // S223c: większa tekstura + dithering = brak pasów (banding) na dużym suficie
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(S, S);
  const hex = String(css || '#ffc98a').replace('#', '');
  const R = parseInt(hex.slice(0, 2), 16) || 255;
  const G = parseInt(hex.slice(2, 4), 16) || 201;
  const B = parseInt(hex.slice(4, 6), 16) || 138;
  const innerW = Math.max(1, w - CEILING_WALL_THICKNESS);
  const innerD = Math.max(1, d - CEILING_WALL_THICKNESS);
  const reach = Math.max(120, Math.min(depth || CEILING_WASH_DEPTH, Math.min(innerW, innerD) / 2));
  for (let j = 0; j < S; j++) {
    const z = ((j + 0.5) / S - 0.5) * innerD;
    const dz = innerD / 2 - Math.abs(z);
    for (let i = 0; i < S; i++) {
      const x = ((i + 0.5) / S - 0.5) * innerW;
      const dx = innerW / 2 - Math.abs(x);
      const dist = Math.min(dx, dz);
      let t = 1 - dist / reach;
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      t = t * t * (3 - 2 * t); // smoothstep — miękki, bez widocznej krawędzi
      const a = CEILING_WASH_FLOOR + (1 - CEILING_WASH_FLOOR) * Math.pow(t, 1.15); // środek sufitu też podświetlony
      const k = (j * S + i) * 4;
      const dither = ((i * 73856093) ^ (j * 19349663)) & 3; // deterministyczny szum ±1.5/255 przeciw bandingowi
      img.data[k] = R; img.data[k + 1] = G; img.data[k + 2] = B;
      img.data[k + 3] = Math.max(0, Math.min(255, Math.round(255 * a + (dither - 1.5))));
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

export function updateRoom() {
  markShadowsDirty(); dynTracker.markDirty();
  if (roomGroup) { scene.remove(roomGroup); roomGroup = null; }
  wallMeshes = [];
  openingPivots.clear();
  openingMeshes.length = 0;
  daylightDefs = [];
  if (daylightGroup) { scene.remove(daylightGroup); daylightGroup = null; }
  if (rayFillLight) rayFillLight.intensity = 0;
  if (!store.showRoom || !store.room) { if (exteriorGroup) exteriorGroup.visible = false; if (store.state && store.state.elements) updateNightLights(); return; }
  const w = store.room.width || 0, h = store.room.height || 0, d = store.room.depth || 0;
  if (w <= 0 || d <= 0) { if (store.state && store.state.elements) updateNightLights(); return; }
  const hh = h > 0 ? h : 2400;
  if (rayFillLight) {
    rayFillLight.position.set(0, hh * 0.55, 0);
    rayFillLight.intensity = 60;
    rayFillLight.updateMatrixWorld(true);
  }
  roomGroup = new THREE.Group();
  roomGroup.position.set(0, 0, 0);
  ensureExterior(); // S275: grunt za oknem (widok zamiast pustki)

  const fmDef = floorLib.deferredFloorMaterial(w, d, floorLib.resolvePreset({ preset: store.floorPreset, type: store.floorType, color: store.floorColor }), store.floorColor, floorMaterial, () => roomGroup, !iconMode && !roomIconMode); // S621: 1. podłoga bez canvasu tekstury (upgrade po idle)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), fmDef || floorMaterial(w, d));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.5;
  floor.receiveShadow = true;
  floor.userData.isGround = true;
  floor.visible = !floorHidden; // S113: zachowaj stan przełącznika podłogi (AR)
  roomGroup.add(floor);

  const wallMat = wallMaterial();
  // Pas płytek: opcjonalnie tylko wybrane ściany (walls: ['back'] itd.) i zakres wzdłuż ściany (spans: { back: [x0, x1] }
  // w mm od środka ściany), z dolną krawędzią (bottom — np. kafelki nad blatem w kuchni).
  // Brak walls = wszystkie ściany; brak spans = cała długość ściany; brak bottom = od podłogi (stare zachowanie).
  const bandRaw = (store.wallBand && store.wallBand.enabled && (Number(store.wallBand.height) || 0) > 0) ? store.wallBand : null;
  const bandFor = (wallKey) => {
    if (!bandRaw) return null;
    if (Array.isArray(bandRaw.walls) && bandRaw.walls.length && bandRaw.walls.indexOf(wallKey) < 0) return null;
    // S239b: band.height = GÓRNA krawędź pasa (patrz bandRangeFor); bottom = dolna krawędź.
    const br = bandRangeFor(bandRaw, hh);
    if (!br) return null;
    const top = br.top, bottom = br.bottom;
    let range = null;
    const sp = bandRaw.spans && bandRaw.spans[wallKey];
    if (Array.isArray(sp) && sp.length >= 2) {
      const a = Number(sp[0]), b = Number(sp[1]);
      if (isFinite(a) && isFinite(b)) range = [Math.min(a, b), Math.max(a, b)];
    }
    return { top, bottom, range };
  };
  const bandMat = bandRaw ? { band: true } : null; // znacznik: materiał płytek ściennych (tworzony per ściana z właściwym powtórzeniem)
  const bandSpec = bandRaw ? tileSpecFor(bandRaw) : null;
  const bandIsLamel = !!(bandSpec && bandSpec.bandType === 'lamel');
  const bandTileTex = (bandSpec && !bandIsLamel) ? makeWallTileTexture(bandSpec) : null;
  const bandRough = (bandSpec && bandSpec.pattern === 'stone') ? 0.78 : (bandSpec && bandSpec.zellige ? 0.18 : 0.3); // S372: zellige = szkliwo (niższa chropowatość)
  const tilePeriodW = bandSpec ? bandSpec.periodW : 1200;
  const tilePeriodH = bandSpec ? bandSpec.periodH : 1200;
  const bandMaterialFor = (uLen, vLen) => {
    if (bandIsLamel) return new THREE.MeshStandardMaterial({ color: 0x2b2925, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide, ...wallSurfaceMaterialOptions() });
    const tex = bandTileTex.clone();
    tex.needsUpdate = true;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(Math.max(0.25, (uLen || 1000) / tilePeriodW), Math.max(0.25, (vLen || 1000) / tilePeriodH));
    return new THREE.MeshStandardMaterial({ map: tex, roughness: bandRough, metalness: 0.0, side: THREE.DoubleSide, ...wallSurfaceMaterialOptions() });
  };
  const bandShapeMat = () => {
    if (bandIsLamel) return new THREE.MeshStandardMaterial({ color: 0x2b2925, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide, ...wallSurfaceMaterialOptions() });
    const tex = bandTileTex.clone();
    tex.needsUpdate = true;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1 / tilePeriodW, 1 / tilePeriodH); // ShapeGeometry: UV w mm
    return new THREE.MeshStandardMaterial({ map: tex, roughness: bandRough, metalness: 0.0, side: THREE.DoubleSide, ...wallSurfaceMaterialOptions() });
  };
  const th = 20;
  const mkWall = (w2, h2, d2, x, y, z, nx, ny, nz, mat) => {
    const useMat = (mat === bandMat) ? bandMaterialFor(Math.max(w2, d2), h2) : (mat || wallMat);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2), useMat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.castShadow = true; // S275: sciany/sufit rzucaja cien - slonce nie wpada przez nie do wnetrza
    mesh.userData.wallNormal = { x: nx, y: ny, z: nz };
    roomGroup.add(mesh);
    wallMeshes.push(mesh);
  };

  // Ściany z otworami (okna/drzwi) — segmenty wokół otworów, żeby był widok za oknem i wpadało światło.
  const oDoorW = 900, oDoorH = 2000, oGarageW = 2600, oGarageH = 2200;
  const slopeDrop = Math.min(store.slope || 0, hh - 200);
  const slopeAngle = Math.max(5, Math.min(85, store.slopeAngle || 40)) * Math.PI / 180;
  const slopeRun = slopeDrop / Math.tan(slopeAngle); // zasięg poziomy skosu
  // Wysokość sufitu (Y) w punkcie x — spójna z ceilingYAt w app.js.
  const ceilTop = (x) => {
    if (slopeDrop <= 0) return hh;
    if (slopeRun >= w) return hh - (slopeDrop * (x + w / 2)) / w;
    if (x <= w / 2 - slopeRun) return hh;
    return hh - (slopeDrop * (x - (w / 2 - slopeRun))) / slopeRun;
  };
  const wallDefs = [
    { key: 'front', len: w, ox: 0, oz: d / 2, nx: 0, nz: 1, alongX: true, topH: hh },
    { key: 'back', len: w, ox: 0, oz: -d / 2, nx: 0, nz: -1, alongX: true, topH: hh },
    { key: 'left', len: d, ox: -w / 2, oz: 0, nx: -1, nz: 0, alongX: false, topH: hh },
    { key: 'right', len: d, ox: w / 2, oz: 0, nx: 1, nz: 0, alongX: false, topH: hh - slopeDrop }
  ];
  const byWall = { front: [], back: [], left: [], right: [] };
  for (const o of (store.openings || [])) { if (o.type === 'roof') continue; (byWall[o.wall] || byWall.front).push(o); }

  // Ściany front/back dopasowane do skosu (górna krawędź pod kątem skosu, nie prostokąt).
  const mkShapedAlongX = (wd) => {
    const side = wd.nz; // +1 front, -1 back
    const half = wd.len / 2;
    const z = side * (d / 2 - th / 2);
    const openings = byWall[wd.key] || [];
    const addHoles = (shape, bottom, xa, xb) => {
      for (const o of openings) {
        const c = ((o.pos || 0.5) - 0.5) * wd.len;
        const wdims = o.type === 'window' ? windowDims(o) : null;
        const oLen = o.w || (o.type === 'garage' ? oGarageW : (wdims ? wdims.w : oDoorW));
        const x0 = Math.max(c - oLen / 2, xa), x1 = Math.min(c + oLen / 2, xb);
        if (x1 - x0 < 0.5) continue;
        let y0 = 0, y1;
        if (wdims) { y0 = wdims.sill; y1 = Math.min(hh, wdims.sill + wdims.h); }
        else if (o.type === 'garage') y1 = oGarageH;
        else y1 = oDoorH;
        if (y1 <= bottom) continue;
        const hole = new THREE.Path();
        hole.moveTo(x0, Math.max(y0, bottom));
        hole.lineTo(x1, Math.max(y0, bottom));
        hole.lineTo(x1, y1);
        hole.lineTo(x0, y1);
        hole.closePath();
        shape.holes.push(hole);
      }
    };
    const draw = (bottom, topFn, mat, xa, xb) => {
      const a = Math.max(-half, xa == null ? -half : xa);
      const b = Math.min(half, xb == null ? half : xb);
      if (b - a < 0.5) return;
      const tl = topFn(a), tr = topFn(b);
      if (Math.max(tl, tr) - bottom < 0.5) return;
      const shape = new THREE.Shape();
      shape.moveTo(a, bottom);
      shape.lineTo(b, bottom);
      shape.lineTo(b, Math.max(tr, bottom));
      const bx = w / 2 - slopeRun;
      if (slopeRun < w && bx > a + 0.5 && bx < b - 0.5) shape.lineTo(bx, Math.max(topFn(bx), bottom));
      shape.lineTo(a, Math.max(tl, bottom));
      shape.closePath();
      addHoles(shape, bottom, a, b);
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
      mesh.position.set(0, 0, z);
      mesh.receiveShadow = true;
      mesh.castShadow = true; // S275: cien sciany z otworami
      mesh.userData.wallNormal = { x: 0, y: 0, z: side };
      wallMeshes.push(mesh);
      roomGroup.add(mesh);
    };
    const bnd = bandFor(wd.key);
    if (bnd) {
      const clampX = (v) => Math.max(-half, Math.min(half, v));
      const r0 = bnd.range ? clampX(bnd.range[0]) : -half;
      const r1 = bnd.range ? clampX(bnd.range[1]) : half;
      if (r0 > -half + 0.5) draw(0, ceilTop, wallMat, -half, r0);
      if (r1 < half - 0.5) draw(0, ceilTop, wallMat, r1, half);
      if (r1 - r0 >= 0.5) {
        if (bnd.bottom > 0.5) draw(0, (x) => Math.min(bnd.bottom, ceilTop(x)), wallMat, r0, r1);
        draw(bnd.bottom, (x) => Math.min(bnd.top, ceilTop(x)), bandShapeMat(), r0, r1);
        draw(bnd.top, ceilTop, wallMat, r0, r1);
      }
    } else {
      draw(0, ceilTop, wallMat);
    }
  };

  for (const wd of wallDefs) {
    if (wd.alongX && slopeDrop > 0) { mkShapedAlongX(wd); continue; }
    const opens = (byWall[wd.key] || []).slice().sort((a, b) => ((a.pos || 0.5) - (b.pos || 0.5)));
    const half = wd.len / 2;
    const ranges = opens.map((o) => {
      const c = ((o.pos || 0.5) - 0.5) * wd.len;
      const wdims = o.type === 'window' ? windowDims(o) : null;
      const oLen = o.w || (o.type === 'garage' ? oGarageW : (wdims ? wdims.w : oDoorW));
      return { o, wdims, c0: c - oLen / 2, c1: c + oLen / 2 };
    });
    const wdBand = bandFor(wd.key);
    const seg = (c0, c1, y0, y1) => {
      if (c1 - c0 < 0.5 || y1 - y0 < 0.5) return;
      const addPiece = (a0, a1, yy0, yy1, mat) => {
        if (a1 - a0 < 0.5 || yy1 - yy0 < 0.5) return;
        const cc = (a0 + a1) / 2; // środek segmentu wzdłuż ściany (nie środek całej ściany!)
        if (wd.alongX) mkWall(a1 - a0, yy1 - yy0, th, cc, (yy0 + yy1) / 2, wd.oz, wd.nx, 0, wd.nz, mat);
        else mkWall(th, yy1 - yy0, a1 - a0, wd.ox, (yy0 + yy1) / 2, cc, wd.nx, 0, wd.nz, mat);
      };
      const paint = (a0, a1, withBand) => {
        if (a1 - a0 < 0.5) return;
        if (!withBand || !wdBand) { addPiece(a0, a1, y0, y1, wallMat); return; }
        const lo = Math.max(y0, wdBand.bottom), hi = Math.min(y1, wdBand.top);
        if (hi - lo < 0.5) { addPiece(a0, a1, y0, y1, wallMat); return; }
        if (lo > y0 + 0.5) addPiece(a0, a1, y0, lo, wallMat);
        addPiece(a0, a1, lo, hi, bandMat);
        if (y1 > hi + 0.5) addPiece(a0, a1, hi, y1, wallMat);
      };
      if (!wdBand || !wdBand.range) { paint(c0, c1, !!wdBand); return; }
      const r0 = Math.max(c0, wdBand.range[0]), r1 = Math.min(c1, wdBand.range[1]);
      if (r1 - r0 < 0.5) { paint(c0, c1, false); return; }
      if (r0 > c0 + 0.5) paint(c0, r0, false);
      paint(r0, r1, true);
      if (c1 > r1 + 0.5) paint(r1, c1, false);
    };
    let cur = -half;
    ranges.forEach((r) => {
      seg(cur, r.c0, 0, wd.topH);
      const wTop = r.wdims ? Math.min(hh, r.wdims.sill + r.wdims.h) : 0;
      const top = r.o.type === 'window' ? wTop : (r.o.type === 'garage' ? oGarageH : oDoorH);
      seg(r.c0, r.c1, top, wd.topH);
      if (r.o.type === 'window') seg(r.c0, r.c1, 0, r.wdims.sill);
      cur = r.c1;
    });
    seg(cur, half, 0, wd.topH);
  }

  // S239: lamele (panel ścienny) jako wykończenie pasa za blatem — pionowe listwy przed ścianą.
  if (bandRaw && bandIsLamel) {
    const slatMat = new THREE.MeshStandardMaterial({ color: bandSpec.color || '#c8a97e', roughness: 0.55, metalness: 0.0 });
    const gLamel = new THREE.Group();
    gLamel.name = 'band-lamel';
    const sd = Math.max(6, Number(bandSpec.slatDepth) || 18);
    for (const wd of wallDefs) {
      const bnd = bandFor(wd.key);
      if (!bnd) continue;
      const half = wd.len / 2;
      const a = bnd.range ? Math.max(-half, bnd.range[0]) : -half;
      const b2 = bnd.range ? Math.min(half, bnd.range[1]) : half;
      if (b2 - a < 10) continue;
      const slats = lamelSlatsFor(a, b2, bandSpec);
      if (!slats.length) continue;
      const sh = Math.max(10, bnd.top - bnd.bottom);
      const cy = (bnd.top + bnd.bottom) / 2;
      slats.forEach((s) => {
        const m = wd.alongX
          ? new THREE.Mesh(new THREE.BoxGeometry(s.x1 - s.x0, sh, sd), slatMat)
          : new THREE.Mesh(new THREE.BoxGeometry(sd, sh, s.x1 - s.x0), slatMat);
        if (wd.alongX) m.position.set(s.cx, cy, wd.oz - wd.nz * (th / 2 + sd / 2));
        else m.position.set(wd.ox - wd.nx * (th / 2 + sd / 2), cy, s.cx);
        m.castShadow = true; m.receiveShadow = true;
        m.userData.bandLamel = true;
        m.userData.wallNormal = { x: wd.nx, y: 0, z: wd.nz };
        gLamel.add(m);
      });
    }
    if (gLamel.children.length) roomGroup.add(gLamel);
  }

  // Listwy przypodłogowe: pasek przy podłodze wzdłuż każdej ściany (przerywany drzwiami/bramą).
  const bb = store.baseboard && store.baseboard.enabled ? store.baseboard : null;
  if (bb && bb.height > 0) {
    const bbH = Math.min(bb.height, hh);
    const bbT = 14; // grubość listwy
    const bbMat = new THREE.MeshStandardMaterial({ color: bb.color || '#e8e2d6', roughness: 0.45, metalness: 0.0 });
    const mkBoard = (wd, c0, c1) => {
      if (c1 - c0 < 0.5) return;
      const cc = (c0 + c1) / 2;
      const off = th / 2 + bbT / 2;
      const m = wd.alongX
        ? new THREE.Mesh(new THREE.BoxGeometry(c1 - c0, bbH, bbT), bbMat)
        : new THREE.Mesh(new THREE.BoxGeometry(bbT, bbH, c1 - c0), bbMat);
      if (wd.alongX) m.position.set(cc, bbH / 2, wd.oz - wd.nz * off);
      else m.position.set(wd.ox - wd.nx * off, bbH / 2, cc);
      m.receiveShadow = true;
      m.userData.wallNormal = { x: wd.nx, y: 0, z: wd.nz };
      wallMeshes.push(m);
      roomGroup.add(m);
    };
    for (const wd of wallDefs) {
      const half = wd.len / 2;
      const gaps = (byWall[wd.key] || [])
        .filter((o) => o.type === 'door' || o.type === 'garage')
        .map((o) => {
          const c = ((o.pos || 0.5) - 0.5) * wd.len;
          const oLen = o.w || (o.type === 'garage' ? oGarageW : oDoorW);
          return { c0: c - oLen / 2, c1: c + oLen / 2 };
        })
        .sort((a, b) => a.c0 - b.c0);
      let cur = -half;
      gaps.forEach((g) => { mkBoard(wd, cur, g.c0); cur = g.c1; });
      mkBoard(wd, cur, half);
    }
    // listwy przypodłogowe przy ścianach działowych z planu (planWalls) — po obu stronach, bez nadproży
    (store.planWalls || []).forEach((pw) => {
      if (pw.lintel) return;
      const dx = pw.x2 - pw.x1, dz = pw.z2 - pw.z1;
      const len = Math.hypot(dx, dz);
      if (len < 1) return;
      const ang = Math.atan2(dz, dx);
      const wt = pw.t || 120;
      const bh2 = Math.min(bbH, pw.h || hh);
      for (const side of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(len, bh2, bbT), bbMat);
        const nx = -Math.sin(ang) * side, nz = Math.cos(ang) * side;
        m.position.set((pw.x1 + pw.x2) / 2 + nx * (wt / 2 + bbT / 2 + 1), bh2 / 2, (pw.z1 + pw.z2) / 2 + nz * (wt / 2 + bbT / 2 + 1));
        m.rotation.y = -ang;
        m.receiveShadow = true;
        roomGroup.add(m);
      }
    });
  }

  // Ściany z planu (wielopokojowe mieszkanie): odcinki z store.planWalls → bryły w 3D.
  (store.planWalls || []).forEach((pw) => {
    const dx = pw.x2 - pw.x1, dz = pw.z2 - pw.z1;
    const len = Math.hypot(dx, dz);
    if (len < 1) return;
    const wallT = pw.t || 120;
    const wallH = pw.h || hh;
    const lintelY0 = pw.lintel ? Math.min(pw.y0 || 2050, wallH - 10) : 0;
    const segH = Math.max(10, wallH - lintelY0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, segH, wallT), wallMat);
    m.position.set((pw.x1 + pw.x2) / 2, lintelY0 + segH / 2, (pw.z1 + pw.z2) / 2);
    m.rotation.y = -Math.atan2(dz, dx);
    m.receiveShadow = true;
    m.castShadow = true; // S275: cien sciany dzialowej
    m.userData.wallNormal = { x: 0, y: 0, z: 0 };
    roomGroup.add(m);
  });

  // Schody z planu (klatka niesymetryczna): długi bieg po prawej + 3 stopnie od strony pokoju.
  (store.planStairs || []).forEach((st) => {
    const xa = Math.min(st.x1, st.x2), xb = Math.max(st.x1, st.x2);
    const za = Math.min(st.z1, st.z2), zb = Math.max(st.z1, st.z2);
    const landing = Math.min(900, (zb - za) * 0.32);
    const mid = xa + (xb - xa) * 0.38;
    const steps = 8;
    const run = Math.max(80, (zb - za - landing - 100) / steps);
    const rise = (hh * 0.42) / steps;
    for (let i = 0; i < steps; i++) {
      const z = zb - 50 - run * (i + 0.5);
      const right = new THREE.Mesh(new THREE.BoxGeometry(xb - mid - 30, rise, run), wallMat);
      right.position.set((mid + xb) / 2, rise * i + rise / 2, z);
      right.receiveShadow = true; right.castShadow = true;
      roomGroup.add(right);
    }
    const land = new THREE.Mesh(new THREE.BoxGeometry(xb - xa - 30, rise, landing), wallMat);
    land.position.set((xa + xb) / 2, rise * steps + rise / 2, za + 50 + landing / 2);
    land.receiveShadow = true; land.castShadow = true;
    roomGroup.add(land);
    for (let k = 0; k < 3; k++) {
      const z = za + 50 + landing + run * (k + 0.5);
      const stepL = new THREE.Mesh(new THREE.BoxGeometry(mid - xa - 30, rise, run), wallMat);
      stepL.position.set((xa + mid) / 2, rise * (steps + k) + rise / 2, z);
      stepL.receiveShadow = true; stepL.castShadow = true;
      roomGroup.add(stepL);
    }
  });

  // sufit (płaski, ze skosem zwykłym lub łamanym); okna dachowe wycinane w skosie.
  const roofGlassMat = makeRoofGlassMaterial(); // S386/S399: szyba dachowa mniej kryjąca
  const roofFrameMat = new THREE.MeshStandardMaterial({ color: 0x6b5b45, roughness: 0.5, metalness: 0.2 });
  const mkSlopedCeiling = (L, angle, cx, cy) => {
    const roofs = (store.openings || []).filter((o) => o.type === 'roof');
    if (!roofs.length) {
      const ceil = new THREE.Mesh(new THREE.BoxGeometry(L, th, d), wallMat);
      ceil.position.set(cx, cy, 0);
      ceil.rotation.z = -angle;
      ceil.receiveShadow = true;
      ceil.castShadow = true; // S275: skos/sufit rzuca cien
      ceil.userData.wallNormal = { x: 0, y: 1, z: 0 };
      ceil.userData.isSlope = true;
      wallMeshes.push(ceil);
      roomGroup.add(ceil);
      return;
    }
    const g = new THREE.Group(); // lokalny układ skosu: +x w dół skosu, +y na zewnątrz, +z = głębokość
    g.position.set(cx, cy, 0);
    g.rotation.z = -angle;
    roomGroup.add(g);
    const frameT = 70, frameTh = th + 12;
    // segment skosu w lokalnym układzie: s0..s1 wzdłuż skosu, z0..z1 w poprzek (domyślnie cała głębokość)
    const addSeg = (s0, s1, z0, z1) => {
      const len = s1 - s0;
      const za = z0 == null ? -d / 2 : z0, zb = z1 == null ? d / 2 : z1;
      const zdLen = zb - za;
      if (len < 0.5 || zdLen < 0.5) return;
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, th, zdLen), wallMat);
      m.position.set((s0 + s1) / 2, 0, (za + zb) / 2);
      m.receiveShadow = true;
      m.castShadow = true; // S275: skos rzuca cien
      m.userData.wallNormal = { x: 0, y: 1, z: 0 };
      m.userData.isSlope = true; // połać skosu zawsze widoczna (także z góry — inaczej wygląda jak ucięta)
      wallMeshes.push(m);
      g.add(m);
    };
    const bar = (fw, fh, fd, fx, fz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, fd), roofFrameMat); m.position.set(fx, 0, fz); m.receiveShadow = true; g.add(m); };
    const sorted = roofs.slice().sort((a, b) => ((a.pos || 0.5) - (b.pos || 0.5)));
    // Okna dachowe: pojedyncze — pos wzdłuż skosu (0 = góra, 1 = dół); kilka — obok siebie w poprzek połaci
    // (wzdłuż Z), równomiernie na środku skosu (typowy układ dwóch okien w sypialni na poddaszu).
    const wins = [];
    const roofWinH = Math.max(240, Math.min(1000, L - 200)); // wzdłuż skosu (odpowiednik okna dachowego ~100 cm)
    if (sorted.length === 1) {
      const o = sorted[0];
      const roofWinW = Math.max(400, Math.min(780, d - 300)); // w poprzek (typowa szerokość okna dachowego 78 cm)
      const c = (o.pos || 0.5) * (L - roofWinH);
      const s0 = -L / 2 + c, s1 = s0 + roofWinH;
      wins.push({ o, s0, s1, z0: -roofWinW / 2, z1: roofWinW / 2 });
    } else if (sorted.length > 1) {
      const n = sorted.length, gap = 200, margin = 140;
      const roofWinW = Math.max(400, Math.min(780, (d - 2 * margin - (n - 1) * gap) / n));
      const total = n * roofWinW + (n - 1) * gap;
      const zStart = -total / 2;
      const s0 = -L / 2 + (L - roofWinH) / 2, s1 = s0 + roofWinH;
      for (let k = 0; k < n; k++) {
        const z0 = zStart + k * (roofWinW + gap);
        wins.push({ o: sorted[k], s0, s1, z0, z1: z0 + roofWinW });
      }
    }
    // połać skosu z wyciętymi otworami okien (wspólne pasy wzdłuż skosu, w poprzek uzupełniane do krawędzi)
    const sCuts = Array.from(new Set([-L / 2, L / 2].concat(wins.reduce((acc, w) => acc.concat([w.s0, w.s1]), [])))).sort((a, b) => a - b);
    for (let i = 0; i < sCuts.length - 1; i++) {
      const a = sCuts[i], b = sCuts[i + 1];
      if (b - a < 0.5) continue;
      const midS = (a + b) / 2;
      const active = wins.filter((w) => midS > w.s0 && midS < w.s1).sort((p, q) => p.z0 - q.z0);
      if (!active.length) { addSeg(a, b); continue; }
      let zc = -d / 2;
      for (const w of active) {
        addSeg(a, b, zc, w.z0);
        if (w.z1 > zc) zc = w.z1;
      }
      addSeg(a, b, zc, d / 2);
    }
    for (const win of wins) {
      const o = win.o, s0 = win.s0, s1 = win.s1, z0 = win.z0, z1 = win.z1;
      const roofWinW = z1 - z0, wH = s1 - s0, mid = (s0 + s1) / 2, zMid = (z0 + z1) / 2;
      // rama zewnętrzna (stała)
      bar(frameT, frameTh, roofWinW, s0, zMid);
      bar(frameT, frameTh, roofWinW, s1, zMid);
      bar(wH, frameTh, frameT, mid, z0);
      bar(wH, frameTh, frameT, mid, z1);
      // okno obrotowe (jak Fakro/Velux): obrót wokół poziomej osi przez ŚRODEK skrzydła
      // (górna połowa chowa się do wnętrza, dolna wychodzi na zewnątrz)
      const sMid = (s0 + s1) / 2;
      const sash = new THREE.Group();
      sash.position.set(sMid, th * 0.32, zMid);
      const sashInner = new THREE.Group();
      sashInner.position.set(-wH / 2, 0, 0);
      sash.add(sashInner);
      const sw = Math.max(100, wH - frameT), sd = Math.max(100, roofWinW - frameT), barT = 46;
      const sashBar = (bw, bh, bd, bx, bz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), roofFrameMat); m.position.set(bx, 0, bz); m.castShadow = true; sashInner.add(m); };
      const glass = new THREE.Mesh(new THREE.BoxGeometry(sw, 8, sd), roofGlassMat);
      glass.position.set(frameT / 2 + sw / 2, 0, 0);
      glass.userData.openingId = o.id;
      sashInner.add(glass);
      openingMeshes.push(glass);
      sashBar(sw, 30, barT, frameT / 2 + sw / 2, -roofWinW / 2 + frameT / 2 + barT / 2);
      sashBar(sw, 30, barT, frameT / 2 + sw / 2, roofWinW / 2 - frameT / 2 - barT / 2);
      sashBar(barT, 30, sd, frameT / 2 + barT / 2, 0);
      sashBar(barT, 30, sd, frameT + sw - barT / 2, 0);
      const rHandle = new THREE.Mesh(new THREE.BoxGeometry(70, 26, 20), new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.8, roughness: 0.3 }));
      rHandle.position.set(frameT + sw - 100, 0, 0); sashInner.add(rHandle);
      g.add(sash);
      openingPivots.set(o.id, { pivot: sash, type: 'roof', sign: 1, axis: 'z' });
      // okno dachowe: miękkie światło dzienne wpadające przez połać skosu
      daylightDefs.push({ x: cx + sMid * Math.cos(angle) + th * 0.5 * Math.sin(angle), y: cy - sMid * Math.sin(angle) + th * 0.5 * Math.cos(angle), z: zMid, nx: -Math.sin(angle), ny: -Math.cos(angle), nz: 0, w: roofWinW * 0.85, h: Math.min(wH, 1200) * 0.85 });
    }
  };
  if (slopeDrop > 0) {
    if (slopeRun >= w) {
      // zwykły skos na całą szerokość
      const angle = Math.atan2(slopeDrop, w);
      const L = Math.sqrt(w * w + slopeDrop * slopeDrop);
      mkSlopedCeiling(L, angle, 0, hh - slopeDrop / 2);
    } else {
      // skos łamany: płaski sufit + skos od ścianki kolankowej
      const flatW = w - slopeRun;
      mkWall(flatW, th, d, -slopeRun / 2, hh, 0, 0, 1, 0); // płaski sufit
      if (wallMeshes.length) wallMeshes[wallMeshes.length - 1].userData.isSlope = true; // skos łamany: płaski sufit zawsze widoczny (inaczej dach wygląda niepełnie)
      const L = Math.sqrt(slopeRun * slopeRun + slopeDrop * slopeDrop);
      const angle = Math.atan2(slopeDrop, slopeRun);
      mkSlopedCeiling(L, angle, w / 2 - slopeRun / 2, hh - slopeDrop / 2);
    }
  } else {
    mkWall(w, th, d, 0, hh, 0, 0, 1, 0);
  }

  // otwory: drzwi i okna (znaczniki komunikacji)
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.65, metalness: 0.0 });
  const glassMat = makeWindowGlassMaterial(); // S386/S399: szyba mniej kryjąca (widok za oknem)
  const arcMat = new THREE.MeshBasicMaterial({ color: 0x8a6a48, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  for (const o of (store.openings || [])) {
    if (o.type === 'roof') continue; // okno dachowe rysowane razem ze skosem
    // Normalna ścianki otworu - żeby skrzydło/okno znikało razem ze ścianą od strony kamery (przekrój).
    const wallN = o.wall === 'back' ? { x: 0, y: 0, z: -1 } : o.wall === 'left' ? { x: -1, y: 0, z: 0 } : o.wall === 'right' ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 };
    const pos = o.pos || 0.5;
    let cx, cz, ix, iz, alongX; // środek otworu, kierunek do wnętrza, orientacja wzdłuż ściany
    if (o.wall === 'back') { cx = (pos - 0.5) * w; cz = -d / 2; ix = 0; iz = 1; alongX = true; }
    else if (o.wall === 'left') { cx = -w / 2; cz = (pos - 0.5) * d; ix = 1; iz = 0; alongX = false; }
    else if (o.wall === 'right') { cx = w / 2; cz = (pos - 0.5) * d; ix = -1; iz = 0; alongX = false; }
    else { cx = (pos - 0.5) * w; cz = d / 2; ix = 0; iz = -1; alongX = true; }
    if (o.type === 'door' || o.type === 'garage') {
      const isGarage = o.type === 'garage';
      const doorW = isGarage ? 2600 : 900, doorH = isGarage ? 2200 : 2000;
      // Skrzydło na zawiasie (pivot), żeby dało się je otworzyć.
      const pivot = new THREE.Group();
      pivot.userData.wallNormal = wallN; pivot.userData.isOpeningGroup = true;
      wallMeshes.push(pivot);
      if (alongX) pivot.position.set(cx - doorW / 2, 0, cz + iz * 17);
      else pivot.position.set(cx + ix * 17, 0, cz - doorW / 2);
      if (isGarage && alongX) {
        // Brama segmentowa: 5 paneli na zawiasach — przy otwieraniu jadą do góry i układają się poziomo pod sufitem
        const gapM = new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 0.7 });
        const N = 5, ph = doorH / N;
        const panels = [];
        for (let j = 0; j < N; j++) {
          const pm = new THREE.Mesh(new THREE.BoxGeometry(doorW, ph, 46), doorMat); // S408: pełne panele (bez szczelin) — słońce nie prześwituje przez zamkniętą bramę
          pm.position.set(doorW / 2, (j + 0.5) * ph, 0);
          pm.castShadow = true; pm.receiveShadow = true;
          pm.userData.openingId = o.id;
          const gr = new THREE.Mesh(new THREE.BoxGeometry(doorW - 8, 10, 50), gapM);
          gr.position.set(0, -ph / 2 + 12, 0);
          pm.add(gr);
          pivot.add(pm);
          openingMeshes.push(pm);
          panels.push(pm);
        }
        roomGroup.add(pivot);
        openingPivots.set(o.id, { pivot, type: 'garage-section', panels, N, ph, doorH, inZ: iz, doorW });
      } else {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(alongX ? doorW : 12, doorH, alongX ? 12 : doorW), doorMat);
        if (alongX) leaf.position.set(doorW / 2, doorH / 2, 0);
        else leaf.position.set(0, doorH / 2, doorW / 2);
        leaf.userData.openingId = o.id;
        leaf.castShadow = true; leaf.receiveShadow = true; // S408: zamknięte skrzydło rzuca cień — słońce nie wpada przez drzwi
        pivot.add(leaf);
        if (!isGarage) {
          // S276: lepszy model drzwi wejsciowych (uwaga 20261225-132815-5832): oscieznica (futryny + nadproze),
          // skrzydlo z dwoma plynieniami po obu stronach + klamka. Cieple drewno, ciemniejsza rama.
          const frameMat = new THREE.MeshStandardMaterial({ color: 0x6b4e35, roughness: 0.6, metalness: 0.03 });
          const trimMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3d, roughness: 0.62, metalness: 0.02 });
          const fw = 60, fd = 40;
          const mkFrame = (bw, bh, bd, fx, fy, fz) => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), frameMat);
            m.position.set(fx, fy, fz); m.castShadow = true; m.receiveShadow = true;
            m.userData.openingId = o.id; m.userData.wallNormal = wallN; wallMeshes.push(m); roomGroup.add(m); return m; // S311: oscieznica znika razem z ukrywaną ścianą
          };
          if (alongX) {
            mkFrame(fw, doorH + fw, fd, cx - doorW / 2 - fw / 2, (doorH + fw) / 2, cz);
            mkFrame(fw, doorH + fw, fd, cx + doorW / 2 + fw / 2, (doorH + fw) / 2, cz);
            mkFrame(doorW + 2 * fw, fw, fd, cx, doorH + fw / 2, cz);
          } else {
            mkFrame(fd, doorH + fw, fw, cx, (doorH + fw) / 2, cz - doorW / 2 - fw / 2);
            mkFrame(fd, doorH + fw, fw, cx, (doorH + fw) / 2, cz + doorW / 2 + fw / 2);
            mkFrame(fd, fw, doorW + 2 * fw, cx, doorH + fw / 2, cz);
          }
          // plynienia (dwa prostokatne panele na obu licach skrzydla)
          const addDoorPanel = (u, y, pw, ph) => {
            const bar = 24, dp = 4;
            const put = (bw, bh, uu, yy, side) => {
              const m = alongX
                ? new THREE.Mesh(new THREE.BoxGeometry(bw, bh, dp), trimMat)
                : new THREE.Mesh(new THREE.BoxGeometry(dp, bh, bw), trimMat);
              if (alongX) m.position.set(uu, yy, side * 7.5);
              else m.position.set(side * 7.5, yy, uu);
              m.castShadow = true; m.receiveShadow = true; m.userData.openingId = o.id; leaf.add(m);
            };
            for (const side of [-1, 1]) {
              put(pw, bar, u, y + ph / 2 - bar / 2, side);
              put(pw, bar, u, y - ph / 2 + bar / 2, side);
              put(bar, ph - 2 * bar, u - pw / 2 + bar / 2, y, side);
              put(bar, ph - 2 * bar, u + pw / 2 - bar / 2, y, side);
            }
          };
          // S276b: plynienia w lokalnym ukladzie skrzydla (srodek skrzydla = 0,0; wczesniej uklad swiata -> ramki dryfowaly obok drzwi)
          addDoorPanel(0, 1480 - doorH / 2, doorW - 200, 820);
          addDoorPanel(0, 540 - doorH / 2, doorW - 200, 640);
          // klamka (lever) z dwoch stron skrzydla, przy krawedzi przeciwnej do zawiasu
          const hy = doorH * 0.5;
          if (alongX) { addKlamka(pivot, true, iz, doorW - 70, hy, 10); addKlamka(pivot, true, -iz, doorW - 70, hy, 10); }
          else { addKlamka(pivot, false, ix, doorW - 70, hy, 10); addKlamka(pivot, false, -ix, doorW - 70, hy, 10); }
        }
        if (isGarage) {
          const grooveMat = new THREE.MeshStandardMaterial({ color: 0x6d5238, roughness: 0.7, metalness: 0.05 });
          for (let gi = 1; gi <= 4; gi++) {
            const gy = -doorH / 2 + (gi * doorH) / 5;
            const gr = new THREE.Mesh(new THREE.BoxGeometry(alongX ? doorW - 24 : 16, 14, alongX ? 16 : doorW - 24), grooveMat);
            gr.position.set(0, gy, 0);
            leaf.add(gr);
          }
        }
        roomGroup.add(pivot);
        if (isGarage) {
          openingPivots.set(o.id, { pivot, type: 'garage', sign: 1, lift: doorH * 0.86 });
        } else {
          openingPivots.set(o.id, { pivot, type: 'door', sign: alongX ? -iz : ix });
          // łuk otwarcia (ćwiartka koła na podłodze)
          const arc = new THREE.Mesh(new THREE.RingGeometry(0.02, doorW, 40, 1, 0, Math.PI / 2), arcMat);
          arc.rotation.x = -Math.PI / 2;
          // środek łuku przy zawiasie (końcu drzwi), nie w środku skrzydła
          arc.position.set(alongX ? (cx - doorW / 2 + ix * 17) : (cx + ix * 17), 0.7, alongX ? (cz + iz * 17) : (cz - doorW / 2 + iz * 17));
          arc.userData.wallNormal = wallN;
          wallMeshes.push(arc);
          roomGroup.add(arc);
        }
        openingMeshes.push(leaf);
      }
    } else {
      const wdims = windowDims(o);
      const winW = wdims.w, winH = wdims.h, sillY = wdims.sill;
      // Okno: rama zewnętrzna (białe PVC) i skrzydła wg wybranego typu (jedno-/dwu-/trzyskrzydłowe, stałe, wysokie, balkonowe/tarasowe, z wywietrznikiem, małe).
      // Układ (skrzydła, panele przesuwne, szyba stała, klamka, wywietrznik) liczy windowLayout() — wspólny z testami.
      // S286: opcjonalna stalowa/ciemna rama okna (o.winFrame === 'steel') — np. witraż przy drzwiach w Przedpokoju
      const winFrameMat = (o.winFrame === 'steel') ? new THREE.MeshStandardMaterial({ color: 0x3c4046, roughness: 0.38, metalness: 0.55 }) : new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.45, metalness: 0.05 });
      const winMetalMat = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.8, roughness: 0.3 });
      const wg = new THREE.Group(); // lokalny układ okna: X wzdłuż ściany, Y w górę, +Z do wnętrza
      if (alongX) { wg.position.set(cx, sillY, cz + iz * 15); wg.rotation.y = iz > 0 ? 0 : Math.PI; }
      else { wg.position.set(cx + ix * 15, sillY, cz); wg.rotation.y = ix > 0 ? Math.PI / 2 : -Math.PI / 2; }
      wg.userData.wallNormal = wallN; wg.userData.isOpeningGroup = true;
      wallMeshes.push(wg);
      roomGroup.add(wg);
      const frameT = 60, frameD = 70;
      const fb = (bw, bh, bx, by) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, frameD), winFrameMat); m.position.set(bx, by, 0); m.castShadow = true; m.receiveShadow = true; wg.add(m); return m; };
      fb(winW, frameT, 0, winH - frameT / 2);
      fb(winW, frameT, 0, frameT / 2);
      fb(frameT, Math.max(10, winH - 2 * frameT), -winW / 2 + frameT / 2, winH / 2);
      fb(frameT, Math.max(10, winH - 2 * frameT), winW / 2 - frameT / 2, winH / 2);
      let lay = windowLayout(o);
      if (!o.winType && lay.kind === 'casement' && lay.innerW < 520) {
        // zgodność ze starym renderem wąskich okien bez wybranego typu: pojedyncze skrzydło
        lay = windowLayout(Object.assign({}, o, { winType: 'single', w: winW, h: winH, sill: sillY }));
      }
      const innerW = lay.innerW, innerH = lay.innerH;
      const sashT = lay.sashT;
      // skrzydło: rama + szyba; origin przy lewej krawędzi skrzydła, rysowane od x=0..w0
      const mkSash = (w0) => {
        const sg = new THREE.Group();
        const bars = [[w0, sashT, w0 / 2, sashT / 2], [w0, sashT, w0 / 2, innerH - sashT / 2], [sashT, Math.max(10, innerH - 2 * sashT), sashT / 2, innerH / 2], [sashT, Math.max(10, innerH - 2 * sashT), w0 - sashT / 2, innerH / 2]];
        bars.forEach(([bw, bh, bx, by]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, frameD + 8), winFrameMat); m.position.set(bx, by, 0); m.castShadow = true; m.receiveShadow = true; sg.add(m); });
        const gl = new THREE.Mesh(new THREE.BoxGeometry(Math.max(10, w0 - 2 * sashT + 10), Math.max(10, innerH - 2 * sashT + 10), 8), glassMat);
        gl.position.set(w0 / 2, innerH / 2, 0);
        gl.userData.openingId = o.id;
        sg.add(gl);
        openingMeshes.push(gl);
        return sg;
      };
      const mkHandle = (hw, hh) => {
        const hnd = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, 26), winMetalMat);
        hnd.castShadow = true;
        return hnd;
      };
      if (lay.kind === 'fixed') {
        // Okno stałe: szyba wprost w ramie, bez skrzydeł i klamki (nie otwiera się).
        const pane = lay.panes[0];
        const gl = new THREE.Mesh(new THREE.BoxGeometry(Math.max(10, pane.w + 6), Math.max(10, pane.h + 6), 8), glassMat);
        gl.position.set(pane.x0 + pane.w / 2, frameT + pane.h / 2, 0);
        gl.userData.openingId = o.id;
        wg.add(gl);
        openingMeshes.push(gl);
      } else if (lay.kind === 'sliding') {
        // Drzwi tarasowe/przesuwne: 2–4 szklane panele do podłogi na naprzemiennych torach; pierwszy panel odsuwany.
        lay.leaves.forEach((lf, si) => {
          const pnl = new THREE.Group();
          pnl.position.set(lf.x, frameT, lf.track * 18);
          pnl.add(mkSash(lf.w));
          if (si === 0 && lay.handle) {
            const hnd = mkHandle(lay.handle.w, lay.handle.h);
            hnd.position.set(lf.w - sashT / 2, lay.handle.y, frameD / 2 + 16);
            pnl.add(hnd);
          }
          wg.add(pnl);
          if (lf.pivot) {
            openingPivots.set(o.id, { pivot: pnl, type: 'window-slide', sign: lf.track >= 0 ? 1 : -1, baseX: lf.x, baseZ: lf.track * 18, travel: lf.travel || lf.w * 0.92 });
          }
        });
      } else {
        // Skrzydła uchylne: pierwsze skrzydło na zawiasie przy lewej krawędzi (otwiera się do wnętrza), reszta stała.
        lay.leaves.forEach((lf, si) => {
          if (lf.pivot) {
            const pivot = new THREE.Group();
            pivot.position.set(lf.x, frameT, 0);
            pivot.add(mkSash(lf.w));
            if (lay.handle) {
              const hnd = mkHandle(lay.handle.w, lay.handle.h);
              hnd.position.set(lf.w - sashT / 2, lay.handle.y, frameD / 2 + 10);
              pivot.add(hnd);
            }
            wg.add(pivot);
            openingPivots.set(o.id, { pivot, type: 'window', sign: -1 });
          } else {
            const sash = mkSash(lf.w);
            sash.position.set(lf.x, frameT, 0);
            wg.add(sash);
          }
        });
        if (lay.ventRect) {
          // Wywietrznik (trickle vent) w górnej części ramy: ciemny panel z listwami.
          const vr = lay.ventRect;
          const ventMat = new THREE.MeshStandardMaterial({ color: 0x4d5359, roughness: 0.5, metalness: 0.2 });
          const vent = new THREE.Mesh(new THREE.BoxGeometry(vr.w, vr.h, 14), ventMat);
          vent.position.set(vr.x + vr.w / 2, vr.y + vr.h / 2, frameD / 2 + 6);
          wg.add(vent);
          for (let vi = 0; vi < 3; vi++) {
            const slat = new THREE.Mesh(new THREE.BoxGeometry(vr.w - 16, 3, 16), winFrameMat);
            slat.position.set(vr.x + vr.w / 2, vr.y + 5 + vi * 7, frameD / 2 + 8);
            wg.add(slat);
          }
        }
      }
      // parapet (dolna półka wystająca do wewnątrz) — tylko dla okien z parapetem (nie dla drzwi balkonowych)
      if (sillY > 0) {
        // głębokość/grubość/odstęp parapetu ze wspólnych stałych (window-sill.js) — liczy na nich rozstaw zlewu i baterii
        const sillDepth = SILL_DEPTH, sillT = SILL_THICK, sillOff = SILL_OFFSET;
        const sill = new THREE.Mesh(new THREE.BoxGeometry(alongX ? winW + 40 : sillDepth, sillT, alongX ? sillDepth : winW + 40), wallMat);
        sill.position.set(cx + ix * (sillDepth / 2 + sillOff), sillY - sillT / 2, cz + iz * (sillDepth / 2 + sillOff));
        sill.userData.isSill = true;
        roomGroup.add(sill);
      }
      // wnęka (ościeżnica): nadproże + boki, wpuszczone do wewnątrz
      const reveal = 90, ft = 20, ri = reveal / 2 + 6;
      const mk = (fw, fh, fd, fx, fy, fz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, fd), wallMat); m.position.set(fx, fy, fz); m.receiveShadow = true; roomGroup.add(m); };
      mk(alongX ? winW + 2 * ft : reveal, ft, alongX ? reveal : winW + 2 * ft, cx + ix * ri, sillY + winH + ft / 2, cz + iz * ri);
      mk(alongX ? ft : reveal, winH, alongX ? reveal : ft, cx - (alongX ? winW / 2 + ft / 2 : 0) + ix * ri, sillY + winH / 2, cz - (alongX ? 0 : winW / 2 + ft / 2) + iz * ri);
      mk(alongX ? ft : reveal, winH, alongX ? reveal : ft, cx + (alongX ? winW / 2 + ft / 2 : 0) + ix * ri, sillY + winH / 2, cz + (alongX ? 0 : winW / 2 + ft / 2) + iz * ri);
      // okno: miękkie światło dzienne (szeroki penumbra = rola area lightu okna)
      daylightDefs.push({ x: cx + ix * 70, y: sillY + winH / 2, z: cz + iz * 70, nx: ix, ny: 0, nz: iz, w: winW * 0.85, h: winH * 0.85 });
    }
  }

  // Oświetlenie sufitowe LED (S223): prawdziwy cove — niski biały profil (karnisz) przy ścianie,
  // taśma LED schowana na górze profilu (skierowana w górę, niewidoczna wprost z dołu)
  // + gradientowa poświata ("wash") na suficie przy ścianach, wygaszająca się ku środkowi pokoju.
  if (store.ceilingLight && store.ceilingLight.enabled) {
    const clCfg = normalizeCeilingLight(store.ceilingLight);
    const clStrips = ceilingLightStrips(store.room, clCfg, { slope: store.slope || 0 });
    if (clStrips.length) {
      const clHex = ceilingLightColor(clCfg.color).hex;
      const clCss = ceilingLightColor(clCfg.color).css;
      const clGroup = new THREE.Group();
      clGroup.name = 'ceilingLight';
      clGroup.userData.isCeilingLightGroup = true;
      // profil karnisza (scalony → 1 draw call)
      const profBoxes = clStrips.map((s) => s.coveBox).filter(Boolean);
      if (profBoxes.length) {
        const profMat = new THREE.MeshStandardMaterial({ color: CEILING_COVE_COLOR, roughness: 0.9, metalness: 0.0 });
        const prof = new THREE.Mesh(mergeCeilingBoxes(profBoxes), profMat);
        prof.name = 'ceilingCove-profile';
        prof.userData.isCeilingCoveProfile = true;
        prof.userData.isCeilingLightPart = true;
        prof.castShadow = false;
        prof.receiveShadow = true;
        clGroup.add(prof);
      }
      // taśma LED schowana w szczelinie pod sufitem, za karniszem (scalona → 1 draw call)
      const ledBoxes = clStrips.map((s) => s.alongX
        ? { x: s.x, y: s.y, z: s.z, w: s.len, h: s.height, d: s.width }
        : { x: s.x, y: s.y, z: s.z, w: s.width, h: s.height, d: s.len });
      const ledMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.35, metalness: 0.0, emissive: clHex, emissiveIntensity: CEILING_EMISSIVE_DAY });
      const led = new THREE.Mesh(mergeCeilingBoxes(ledBoxes), ledMat);
      led.name = 'ceilingLed-cove';
      led.userData.isCeilingLightMesh = true;
      led.userData.ceilingLightStrip = 'cove';
      led.userData.ceilingLightVariant = clStrips[0].variant;
      led.castShadow = false;
      led.receiveShadow = false;
      clGroup.add(led);
      // gradientowa poświata na suficie (ambient cove) — 1 draw call, additive, bez zapisu głębi
      const r0 = store.room || {};
      const rw = Number(r0.width) || 0, rd = Number(r0.depth) || 0;
      const rh = Number(r0.height) > 0 ? Number(r0.height) : 2400;
      if (rw >= 400 && rd >= 400) {
        const washTex = makeCeilingWashTexture(rw, rd, clCss, CEILING_WASH_DEPTH);
        const washMat = new THREE.MeshBasicMaterial({
          map: washTex, transparent: true, opacity: CEILING_WASH_DAY,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide
        });
        washMat.name = 'ceilingWash';
        const wash = new THREE.Mesh(new THREE.PlaneGeometry(rw - CEILING_WALL_THICKNESS, rd - CEILING_WALL_THICKNESS), washMat);
        wash.rotation.x = Math.PI / 2;
        wash.position.set(0, rh - CEILING_WALL_THICKNESS / 2 - 2, 0);
        wash.renderOrder = 2;
        wash.name = 'ceilingCove-wash';
        wash.userData.isCeilingLightWash = true;
        wash.userData.isCeilingLightPart = true;
        clGroup.add(wash);
      }
      roomGroup.add(clGroup);
    }
  }

  scene.add(roomGroup);
  updateRoomVisibility();
  updateGridVisibility();
  updateDaylight();
  if (store.state && store.state.elements) updateNightLights(); // taśmy: emissive wg dnia/nocy + światła punktowe nocą
  try { applyShareWallLightmap(); } catch (e) {} // S660
}

function rebuildRoomSketch() {
  if (roomSketch) { scene.remove(roomSketch); roomSketch = null; }
  const g = buildRoomSketch(store.room || {}, store.planWalls || [], store.openings || [], windowDims);
  if (!g) return;
  roomSketch = g;
  scene.add(g);
}

// S651: referencje dla renderowanego podkładu rzutu (plan-top-3d.js) + rewizja sceny (bramka dirty).
export function topOverlayRefs() { return { renderer, scene, camera, gridHelper, axesGroup, dimensionGroup, exteriorGroup, roomGroup, updateRoomVisibility }; }
export function getSceneRevision() { return dynTracker.revision; }
export function updateRoomVisibility(camPos) {
  if (isolationIds && isolationIds.length) { if (roomSketch) roomSketch.visible = false; if (roomGroup) roomGroup.visible = false; return; } // S406: izolacja Mebla/AR ukrywa pokój i szkic
  const room = store.room;
  if (!room || !room.width) { if (roomSketch) roomSketch.visible = false; if (roomGroup) roomGroup.visible = false; return; }
  // Tryb konstrukcji: zamiast pełnego renderu pomieszczenia — szkic (obrys + siatka 10 cm / 1 m)
  const key = room.width + '|' + (room.height || 0) + '|' + room.depth + '|' + (store.openings || []).map((o) => o.type + ':' + (o.winType || '') + ':' + o.wall + ':' + o.pos + ':' + (o.w || '') + ':' + (o.h || '') + ':' + (o.sill != null ? o.sill : '')).join(',');
  if (key !== sketchKey) { sketchKey = key; rebuildRoomSketch(); }
  const sketch = store.workMode === 'construction' && !photoreal && !iconMode && !!store.showRoom;
  let visChanged = false;
  const setVis = (m, v) => { if (m && m.visible !== v) { m.visible = v; visChanged = true; } };
  setVis(roomSketch, sketch);
  setVis(roomGroup, !sketch);
  if (sketch) { if (visChanged) markShadowsDirty(); return; }
  const hw = room.width / 2, hd = room.depth / 2, hh = room.height || 2400;
  const cam = camPos || camera.position;
  wallMeshes.forEach((m) => {
    if (wallsHidden) { setVis(m, false); return; } // S113: AR — przełącznik ścian (ściany + sufit + okna w ścianach)
    if (m.userData.isOpeningGroup) { const q = m.userData.wallNormal || {}; setVis(m, !((q.x === 1 && cam.x > hw) || (q.x === -1 && cam.x < -hw) || (q.z === 1 && cam.z > hd) || (q.z === -1 && cam.z < -hd))); return; } if (m.userData.isSlope) { setVis(m, true); return; } // S536: otwory znikają z ukrywaną ścianą tuż za jej płaszczyzną; połać skosu nie jest ukrywana jak ściana
    const n = m.userData.wallNormal;
    if (!n) { setVis(m, true); return; }
    let outside = false;
    if (n.z === 1) outside = cam.z > hd + 40;
    else if (n.z === -1) outside = cam.z < -hd - 40;
    else if (n.x === 1) outside = cam.x > hw + 40;
    else if (n.x === -1) outside = cam.x < -hw - 40;
    else if (n.y === 1) outside = cam.y > hh + 40;
    setVis(m, !outside);
  });
  if (visChanged) markShadowsDirty();
}

// S113: AR — przełącznik podłogi. Ukrywa/pokazuje tylko mesh podłogi (userData.isGround);
// ściany, okna i reszta pokoju zostają (passthrough pokazuje prawdziwą podłogę pod meblami).
export function setFloorVisible(v) {
  floorHidden = !v;
  let found = false;
  if (roomGroup) {
    roomGroup.traverse((o) => {
      if (o && o.isMesh && o.userData && o.userData.isGround) { o.visible = !!v; found = true; }
    });
  }
  if (found) markShadowsDirty();
  return !floorHidden;
}

export function isFloorVisible() { return !floorHidden; }

// S113: AR — przełącznik ścian. Ukrywa/pokazuje ściany pomieszczenia razem z sufitem i oknami/osłonami
// (wszystko w wallMeshes — przekrój bez ścian); podłoga, schody i meble zostają. Stan wraca po wyjściu z AR.
export function setWallsVisible(v) {
  wallsHidden = !v;
  wallMeshes.forEach((m) => { if (m && m.isObject3D) m.visible = !wallsHidden; });
  markShadowsDirty();
  return !wallsHidden;
}

export function isWallsVisible() { return !wallsHidden; }

export function updateDimensions() {
  if (dimensionGroup) { scene.remove(dimensionGroup); dimensionGroup = null; }
  const root = new THREE.Group();
  let any = false;
  if (store.selectedId) {
    const el = store.getEl(store.selectedId);
    if (el) {
      const box = blatSegmentWorldBox(el, store.selectedSegment, elementGroups.get(el.id)) || solidBox((el.groupId && store.pickedGroup) ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [store.selectedId], (id) => store.getEl(id), elementGroups);
      if (box) { root.add(buildDimensionGroup(box)); any = true; }
    }
  }
  // Opcja „Wymiary mebli" (Ustawianie): obrys + wymiary każdego mebla w rzutach
  if (furnitureDimsVisible(store, activeView)) {
    const rdim = buildRoomDims(activeView);
    if (rdim) { root.add(rdim); any = true; }
    const seen = new Set();
    (store.state.groups || []).forEach((gi) => {
      const ids = (gi.memberIds && gi.memberIds.length) ? gi.memberIds : store.state.elements.filter((x) => x.groupId === gi.id).map((x) => x.id);
      if (!ids || !ids.length) return;
      const box = solidBox(ids, (id) => store.getEl(id), elementGroups);
      if (!box) return;
      // pomiń grupy pokrywające się z aktualnie zaznaczoną bryłą (żeby nie dublować czerwonych wymiarów)
      const key = [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].map((v) => Math.round(v)).join(',');
      if (seen.has(key)) return;
      seen.add(key);
      root.add(buildFurnitureDims(box, activeView));
      any = true;
    });
  }
  if (!any) return;
  dimensionGroup = root;
  scene.add(dimensionGroup);
}

let hoveredElId = null;
// S229: podświetlenie pod kursorem w Pokoju — neutralne rozjaśnienie zamiast niebieskiego emissive.
// Niebieski odcień 0x1f4f86 barwił drewniane fronty (np. drzwi narożne 45°) i wyglądały jak inny materiał.
export const HOVER_EMISSIVE = 0x262626;
// Kamera blizej wskazanego elementu (klik w blad DRC itp.) (S284: logika w scene-camera-helpers.js)
export function focusElement(id) {
  return focusElementImpl(id, elementGroups, perspCam, controls, activeView);
}

// S145: zbliżenie kamery na zestaw elementów (np. mebel izolowany w AR montażu).
// Zachowuje aktualny kierunek patrzenia (jak focusElement), ale mieści w kadrze całą bryłę.
export function frameElements(ids) {
  if (!controls) return false;
  const list = Array.isArray(ids) ? ids : [ids];
  const box = new THREE.Box3();
  list.forEach((id) => {
    const g = elementGroups.get(id);
    if (!g) return;
    g.updateMatrixWorld(true);
    box.expandByObject(g);
  });
  if (box.isEmpty()) return false;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 200);
  if (activeView === 'persp' && perspCam) {
    const dir = new THREE.Vector3().subVectors(perspCam.position, controls.target);
    if (dir.lengthSq() < 1) dir.set(1200, 900, 1500);
    dir.normalize();
    controls.target.copy(center);
    perspCam.position.copy(center).addScaledVector(dir, Math.max(600, maxDim * 2.2));
    controls.update();
  } else {
    controls.target.copy(center);
    controls.update();
  }
  return true;
}

// S423: widoczność nakładki pustego stanu wg stanu sceny, trybu ikon i aktywnego narzędzia (Linia/Ołówek ukrywają nakładkę).
export function emptyHintVisible() {
  return emptyHintAllowed(store.state, { tool: store.tool, iconMode: !!iconMode, roomIconMode: !!roomIconMode, dismissed: !!store.emptyHintDismissed });
}
export function updateEmptyHintVisibility() {
  const eh = store.$('empty-hint');
  if (!eh) return;
  eh.style.display = emptyHintVisible() ? 'flex' : 'none';
}

export function setHoverElement(id) {
  if (hoveredElId === id) return;
  hoveredElId = id || null; dynTracker.markDirty();
  applyHighlight();
}

export function applyHighlight() {
  // S333: ekrany TV (isScreenMesh) mają własną emisję (updateScreenGlow, news w Mieszkaniu) — nie zerujemy jej podświetleniem.
  elementGroups.forEach((g) => {
    g.traverse((o) => { if (o.isMesh && o.material && o.material.emissive && !o.userData.isScreenMesh) o.material.emissive.setHex(0x000000); });
  });
  if (store.workMode === 'presentation') return; // prezentacja bez podświetlania na niebiesko
  // delikatne podświetlenie calego mebla pod kursorem (tryb Ustawianie)
  if (hoveredElId && store.workMode === 'furniture') {
    const hel = store.getEl(hoveredElId);
    if (hel) {
      const hids = (hel.groupId && store.pickedGroup) ? store.state.elements.filter((x) => x.groupId === hel.groupId).map((x) => x.id) : [hoveredElId];
      hids.forEach((hid) => {
        const hg = elementGroups.get(hid);
        if (hg) hg.traverse((o) => { if (o.isMesh && o.material && o.material.emissive && !o.userData.isScreenMesh) o.material.emissive.setHex(HOVER_EMISSIVE); });
      });
    }
  }
  const ids = new Set(store.multiSelect || []);
  if (store.selectedId) ids.add(store.selectedId);
  ids.forEach((mid) => {
    const el = store.getEl(mid);
    if (!el) return;
    const strong = mid === store.selectedId, selSeg = store.selectedSegment; // S408: segIdx = zaznaczony odcinek blatu monolitu (podświetlamy tylko tę deskę)
    const segIdx = (strong && selSeg && selSeg.elId === mid && Number.isFinite(Number(selSeg.index))) ? Number(selSeg.index) : null;
    const targets = (store.selectionScope === 'kitchen' && store.pickedGroup && el.groupId) ? kitchenRunMembersOf(el, store.state.elements, store.state.groups).map((x) => x.id) : (el.groupId && store.pickedGroup) ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [mid]; // S693: podświetlenie całej kuchni
    targets.forEach((tid) => {
      const g = elementGroups.get(tid);
      if (g) g.traverse((o) => { if (o.isMesh && o.material && o.material.emissive && !o.userData.isScreenMesh) { if (segIdx != null && tid === mid && o.userData.blatSeg != null && o.userData.blatSeg !== segIdx) return; o.material.emissive.setHex(strong ? 0x3b82f6 : 0x2563eb); } });
    });
  });
}

export function setSelected(id) {
  store.setSelectedId(id); dynTracker.markDirty();
  applyHighlight();
  updateConnectionVisibility();
  updateDimensions();
  updateHandles();
  store.hooks.refreshProps();
}
