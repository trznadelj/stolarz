import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from './fxaa.js';
import { resolveQuality, nextQuality, normalizeQualityProfile, DEFAULT_QUALITY, QUALITY_STORAGE_KEY } from './quality.js';
import { BwShader } from './bw.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as store from './store.js';
import { materialFor, preloadKrono, setCleanMaterials } from './materials.js';
import { buildHinge } from './hinge.js';
import { drawerDims } from './drawer-systems.js';
import * as raytrace from './raytrace.js';
import { sunInfo } from './sun.js';
import { ceilingLightStrips, ceilingLightPoints, ceilingLightColor, normalizeCeilingLight } from './ceiling-light.js';
import { cutPanelGeometry, polyPanelGeometry, cutoutPanelGeometry, panelHolesGeometry, pillowGeometry, addEdgeBands } from './scene-geometry.js';
import { connMaterial, collisionMaterial, lightMaterial, iconOutlineMaterial, runnerMaterial } from './scene-materials.js';
import { addKlamka, makeHandleGroup, addHandleTo } from './scene-handles.js';
import { connectorSpec, isConnType } from './connectors.js';
import { windowDims, windowLayout } from './window-types.js';
import { SILL_DEPTH, SILL_OFFSET, SILL_THICK } from './window-sill.js';
import { garagePanelPose } from './garage-door.js';
import { liftPose, liftStrutPose } from './lift-pose.js';
import { isLampElement, isCurtainElement, renderModelFor, renderModelFilenames, snapWallHang, wallHangOpeningConflicts } from './decorations.js';
import { wallSurfaceMaterialOptions } from './wall-geometry.js';
import { tileSpecFor } from './element-catalog.js';
export { panelHolesGeometry };
export { isLampElement, isCurtainElement };

export let renderer, scene, camera, controls, raycaster, pointer;
let perspCam = null;
let orthoCam = null;
let activeView = 'persp';
const quadOrthos = { top: null, left: null, front: null };
let iconMode = false;
let roomIconMode = false; // miniatury pomieszczeń przykładowych: czyste jasne tło studyjne, bez HDRI
let composer = null;
let ssaoPass = null;
let bwPass = null;
let presGradePass = null;
let shareGradePass = null;
let fxaaPass = null;
// Jakość obrazu / adaptacja FPS (prezentacja + Widok kinowy):
let qualityProfile = DEFAULT_QUALITY; // 'auto' | 'high' | 'low' (localStorage stolarz_quality)
let autoTier = 0; // poziom adaptacji w trybie auto (0 = najwyższy)
let autoQState = { tier: 0, down: 0, up: 0, cooldown: 0 };
let lastQuality = null;
let shadowUpdates = 0; // ile razy zleciliśmy przerysowanie map cienia (statystyki/testy)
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
const coverParts = new Map(); // id elementu -> części rolety/żaluzji do animacji podnoszenia
const attachedConnectors = new Set();

// S130: otwory wiercone (CSG) w płytach liczone leniwie. Pierwsza klatka po wstawieniu kuchni
// pokazuje szafki od razu (geometria bazowa), a otwory dochodzą w kolejnych klatkach w tle.
const pendingPanelHoles = new Map(); // el.id -> { mesh, el, gen }
let panelHolesGen = 0;
let panelHolesTimer = null;
function registerPendingPanelHoles(mesh, el) {
  pendingPanelHoles.set(el.id, { mesh, el, gen: panelHolesGen });
  schedulePanelHoleUpgrade(300);
}
function schedulePanelHoleUpgrade(delay) {
  if (panelHolesTimer != null || typeof setTimeout !== 'function') return;
  // Po pierwszym malowaniu (spinner/klatka z szafkami) — kolejne płyty po jednej na zadanie,
  // żeby nie blokować timera UI (rAF-łańcuch z ciężkim CSG głodzi timery przeglądarki).
  panelHolesTimer = setTimeout(processPendingPanelHoles, delay == null ? 16 : delay);
}
function processPendingPanelHoles() {
  panelHolesTimer = null;
  const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const t0 = now();
  let done = 0;
  while (pendingPanelHoles.size) {
    const first = pendingPanelHoles.entries().next().value;
    pendingPanelHoles.delete(first[0]);
    const job = first[1];
    if (job.gen !== panelHolesGen) continue;
    const grp = elementGroups.get(job.el.id);
    if (!grp || job.mesh.parent !== grp) continue;
    const baseGeom = job.mesh.geometry;
    if (!baseGeom || !baseGeom.userData || !baseGeom.userData.pendingPanelHoles) continue;
    try {
      const nextGeom = panelHolesGeometry(job.el, baseGeom);
      if (nextGeom && nextGeom !== baseGeom) {
        job.mesh.geometry = nextGeom;
        delete nextGeom.userData.pendingPanelHoles;
        markShadowsDirty();
        raytrace.markDirty();
      }
    } catch (e) {}
    done++;
    if (done >= 1 && now() - t0 > 6) break; // co najmniej jedna płyta na zadanie, potem oddaj wątek UI
  }
  if (pendingPanelHoles.size) schedulePanelHoleUpgrade(16);
}
export function pendingPanelHolesCount() { return pendingPanelHoles.size; }

const modelCache = new Map();
const modelLoading = new Set();
// Ekrany monitorów/telewizorów (dekoracje): nocą delikatnie świecą, sterowane suwakiem jasności lampek.
// Model GLB telewizora ma ekran jako osobną siatkę z materiałem mat16 (normalna -Z).
const SCREEN_MODELS = {
  'telewizor.glb': { material: 'mat16', normal: [0, 0, -1] }
};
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
// nocą dodatkowo miękkie PointLights wzdłuż taśm (poświata na suficie i ścianach, bez ostrych cieni).
const CEILING_EMISSIVE_DAY = 0.35;
const CEILING_EMISSIVE_NIGHT = 2.2;
const CEILING_LIGHT_BASE = 240000; // 100% jasności, jeden punkt (świat w mm → natężenie skaluje się z d²)
const CEILING_LIGHT_BASE_PHOTO = 280000;
const CEILING_LIGHT_RANGE = 3200;
let lastRtStatusText = '';
let rtBadgeShown = false; // czy w biezacym uruchomieniu ray tracingu pokazano juz plakietke (po pierwszej probce)
let rtCompiledMarked = false; // czy zapisano juz flage stolarz_rt_compiled w localStorage
// Warianty modeli dekoracji: live (lekki, widok roboczy) vs render (ładniejszy, tryb Foto/raytrace i eksport GLB do Blendera).
// Domyślnie scene używa wariantu live; renderModels włącza scene.setRenderModels(true) (np. ?render=1).
let renderModels = false;
export function isRenderModels() { return renderModels; }
export function setRenderModels(v) {
  const next = !!v;
  if (next === renderModels) return false;
  renderModels = next;
  if (next) loadModels(renderModelFilenames());
  if (scene) buildScene();
  return true;
}
// Włącza warianty render i czeka, aż ich pliki GLB się wczytają (do eksportu/raytrace).
export function ensureRenderModels() {
  setRenderModels(true);
  const pendingFiles = () => renderModelFilenames().some((f) => !modelCache.has(f) && modelLoading.has(f));
  if (!pendingFiles()) {
    // pliki niebyłe jeszcze zlecone? loadModels w setRenderModels zlecił wszystkie brakujące
    const missing = renderModelFilenames().filter((f) => !modelCache.has(f));
    if (missing.length) loadModels(missing);
  }
  if (!pendingFiles()) return Promise.resolve(false);
  return new Promise((resolve) => {
    const t0 = Date.now();
    const tick = () => {
      if (!pendingFiles() || Date.now() - t0 > 8000) resolve(true);
      else setTimeout(tick, 25);
    };
    tick();
  });
}

// Ładuje modele GLB (dekoracje) i odświeża scenę po załadowaniu.
export function loadModels(filenames) {
  (filenames || []).forEach((filename) => {
    if (!filename || modelCache.has(filename) || modelLoading.has(filename)) return;
    modelLoading.add(filename);
    new GLTFLoader().load('models/' + filename, (gltf) => {
      modelCache.set(filename, gltf.scene);
      modelLoading.delete(filename);
      buildScene();
      if (!iconMode) updateNightLights();
    }, undefined, () => { modelLoading.delete(filename); });
  });
}

// ---- Jakość obrazu: MSAA w composerze, SSAO, DPR, cienie, adaptacja FPS ----
// Zleca przerysowanie map cienia (shadowMap.autoUpdate=false). Wywoływane po każdej zmianie sceny/światła.
export function markShadowsDirty() {
  if (!renderer) return;
  if (renderer.shadowMap.needsUpdate !== true) shadowUpdates++;
  renderer.shadowMap.needsUpdate = true;
}

function wantsSsaoNow() {
  if (iconMode || roomIconMode) return !!roomIconMode;
  if (photoreal) return true;
  if (shareEnvTexture) return false;
  if (store.workMode !== 'presentation') return false;
  const night = isNightNow() && !shareEnvTexture;
  return !night;
}

function applyComposerSamples(samples) {
  if (!composer) return;
  const s = Math.max(0, samples | 0);
  const rts = [composer.renderTarget1, composer.renderTarget2];
  let changed = false;
  rts.forEach((rt) => { if (rt && rt.samples !== s) { rt.samples = s; changed = true; } });
  if (changed) rts.forEach((rt) => { if (rt && rt.dispose) rt.dispose(); });
}

function effectiveQuality() {
  const iconLike = iconMode || roomIconMode;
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
    if (sunLight && sunLight.shadow.mapSize.x !== q.shadowSize) {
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
  autoTier = 0;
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
    deviceDpr: Math.round(((typeof window !== 'undefined' && window.devicePixelRatio) || 1) * 1000) / 1000
  };
}

function refreshRenderStats() {
  const s = getRenderStats();
  if (typeof window !== 'undefined' && s) window.__renderStats = s;
  return s;
}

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

// Wejście do testów dymnych: wstrzykuje próbkę FPS do adaptacji (jak po oknie 1,5 s).
export function debugQualitySample(fps) {
  qualitySample(Number(fps));
  return getRenderStats();
}

// Po zmianie trybu pracy (edytor/prezentacja/rzut): reset pomiaru i przeliczenie jakości.
export function onWorkModeChange() {
  resetQualityMeter();
  applyQuality();
  refreshRenderStats();
}


export function initThree() {
  preloadKrono();
  renderer = new THREE.WebGLRenderer({ canvas: store.$('canvas'), antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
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
  const composerRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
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
  setPhotoreal(false);
  applyQuality();
  window.__renderStats = getRenderStats();
  if (!iconMode && !roomIconMode) loadStudioHDR(); // załaduj scenerię (HDRI) od razu, żeby była widoczna za oknem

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
let jumpVel = 0, jumpOffset = 0;
export function jump() { if (jumpVel === 0 && jumpOffset === 0) jumpVel = 40; }

// Ruch kamery WASD (jak w grze): W/S przód/tył, A/D obrót, Q/E przesuw lewo/prawo.
function panCamera() {
  // skok (spacja): impuls w górę + grawitacja, jak podskok w FPS
  if (jumpVel !== 0 || jumpOffset !== 0) {
    jumpVel -= 3;
    jumpOffset += jumpVel;
    const before = camera.position.y;
    camera.position.y += jumpVel;
    if (store.collisionResist) clampCameraY();
    controls.target.y += camera.position.y - before;
    if (jumpOffset <= 0) { jumpOffset = 0; jumpVel = 0; }
  }
  if (!pressedKeys.size) return;
  const fwd = new THREE.Vector3().subVectors(controls.target, camera.position);
  fwd.y = 0; fwd.normalize();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
  let dz = 0, turn = 0, dx = 0;
  if (pressedKeys.has('KeyW')) dz += 1;
  if (pressedKeys.has('KeyS')) dz -= 1;
  if (pressedKeys.has('KeyA')) turn += 1;
  if (pressedKeys.has('KeyD')) turn -= 1;
  if (pressedKeys.has('KeyQ')) dx -= 1;
  if (pressedKeys.has('KeyE')) dx += 1;
  if (!dz && !turn && !dx) return;
  if (dz || dx) {
    const move = new THREE.Vector3().addScaledVector(fwd, dz).addScaledVector(right, dx).normalize().multiplyScalar(30);
    const pre = camera.position.clone();
    camera.position.add(move);
    if (store.collisionResist) collideCameraWalls();
    const delta = new THREE.Vector3().subVectors(camera.position, pre);
    controls.target.add(delta);
  }
  if (turn) {
    // obrót w miejscu: obracamy cel wokół kamery (środek obrotu = pozycja kamery)
    const offset = new THREE.Vector3().subVectors(controls.target, camera.position);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn * 0.03);
    controls.target.copy(camera.position).add(offset);
  }
}

// Kolizja kamery ze ścianami pomieszczenia (gdy włączona detekcja kolizji).
// Ściany blokują, ale otwarte drzwi/brama pozwalają przejść.
function roomBox() {
  const r = store.room;
  if (!r || !r.width || !r.depth) return null;
  return { hw: r.width / 2, hd: r.depth / 2, hh: r.height || 2400, w: r.width, d: r.depth };
}
function openDoorGap(wall, lateral, camY) {
  const rb = roomBox();
  if (!rb) return false;
  for (const o of (store.openings || [])) {
    if (o.type !== 'door' && o.type !== 'garage') continue;
    if (o.wall !== wall) continue;
    if (!(o.open > 0.5)) continue; // tylko otwarte drzwi przepuszczają
    const doorW = o.type === 'garage' ? 2600 : 900;
    const doorH = o.type === 'garage' ? 2200 : 2000;
    const len = (wall === 'front' || wall === 'back') ? rb.w : rb.d;
    const c = ((o.pos || 0.5) - 0.5) * len;
    if (Math.abs(lateral - c) <= doorW / 2 - 20 && camY < doorH) return true;
  }
  return false;
}
function clampCameraY() {
  const rb = roomBox();
  if (!rb) return;
  const margin = 60;
  if (camera.position.y < margin) camera.position.y = margin;
  if (camera.position.y > rb.hh - margin) camera.position.y = rb.hh - margin;
}
function collideCameraWalls() {
  const rb = roomBox();
  if (!rb) return;
  const margin = 60;
  const p = camera.position;
  if (p.x < -rb.hw + margin && !openDoorGap('left', p.z, p.y)) p.x = -rb.hw + margin;
  if (p.x > rb.hw - margin && !openDoorGap('right', p.z, p.y)) p.x = rb.hw - margin;
  if (p.z < -rb.hd + margin && !openDoorGap('back', p.x, p.y)) p.z = -rb.hd + margin;
  if (p.z > rb.hd - margin && !openDoorGap('front', p.x, p.y)) p.z = rb.hd - margin;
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
  renderer.setScissorTest(true);
  for (const v of views) {
    updateRoomVisibility(v.cam.position); // schowaj ścianę od strony danej kamery (jak w widoku pojedynczym)
    renderer.setViewport(v.x, v.y, w, h);
    renderer.setScissor(v.x, v.y, w, h);
    renderer.render(scene, v.cam);
  }
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  updateRoomVisibility();
}

export function renderFrame() {
  panCamera();
  qualityTick();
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
export function isRaytraceWarming() { return !!(raytrace.isWarming && raytrace.isWarming()); }
export function raytraceSupported() { return raytrace.supported(); }
export function raytraceSamples() { return raytrace.samples(); }
export function setRayQuality(n) { raytrace.setSamplesPerFrame(n); }
export function setDenoise(v) { raytrace.setDenoise(v); }
export function setDenoiseStrength(v) { raytrace.setDenoiseStrength(v); }
export function getDenoiseStrength() { return raytrace.getDenoiseStrength ? raytrace.getDenoiseStrength() : 'strong'; }
export function setAutoQuality(v) { if (raytrace.setAutoQuality) raytrace.setAutoQuality(v); }
export function getAutoQuality() { return raytrace.getAutoQuality ? raytrace.getAutoQuality() : true; }
export function getRaytraceInfo() { return raytrace.getInfo ? raytrace.getInfo() : null; }

export function updateSize() {
  // W trakcie sesji XR rozmiarem i viewportami steruje WebXR (warstwa gogli) — nie ruszamy canvasa ani kompozytora.
  if (vrMode && renderer && renderer.xr && renderer.xr.isPresenting) return;
  const w = store.$('viewport-wrap').clientWidth;
  const h = store.$('viewport-wrap').clientHeight;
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
let shareEnvIntensity = 1.0;
let shareEnvNight = false; // ?share=<id> z manifest.night: HDRI nocny (ciemne niebo + ciepłe lampy) ma zostać środowiskiem także w trybie nocnym
let presEnvTexture = null; // przyciemnione studio dla prezentacji (three r160 nie ma scene.environmentIntensity)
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
// Tryb ?share=<id> (HDRI offline): w three r160 scene.environmentIntensity jest ignorowane, więc jasność
// regulujemy ekspozycją, a głębię barw lekkim grade (kontrast/nasycenie) — jak render Cycles (photo-*.jpg).
// Dla porównania: prezentacja dzień ma średnią jasność ~166 (AgX); wcześniejszy pomiar trybu share dawał ~184,6.
const SHARE_DAY = { exposure: 0.74, bg: 0x9a968f, hemi: 0.08, ambient: 0.02, dir: 0.35, contrast: 1.22, saturation: 1.12 };
const SHARE_NIGHT = { exposure: 0.95, contrast: 1.15, saturation: 1.08 };
const ShareGradeShader = {
  uniforms: { tDiffuse: { value: null }, contrast: { value: 1.22 }, saturation: { value: 1.12 }, warm: { value: 0.0 }, lift: { value: 0.0 }, pivot: { value: 0.5 } },
  vertexShader: PresGradeShader.vertexShader,
  fragmentShader: PresGradeShader.fragmentShader
};
function setShareGrade(enabled, night) {
  if (!shareGradePass) return;
  shareGradePass.enabled = !!enabled;
  if (!enabled) return;
  const c = night ? SHARE_NIGHT : SHARE_DAY;
  const u = shareGradePass.uniforms;
  if (u.contrast) u.contrast.value = c.contrast;
  if (u.saturation) u.saturation.value = c.saturation;
}
// Wygląd prezentacji w dzień (bez ?share): jak render Cycles — AgX + kontrast/nasycenie/ciepły balans jak "AgX Medium High Contrast",
// mniej płaskiego wypełnienia (hemi/ambient/dir), ciepłe słońce, przyciemnione środowisko studyjne (r160 nie ma environmentIntensity),
// stonowane tło zamiast błękitu. Uwaga: tryby edycji (konstrukcja/ustawianie/rzut) oraz noc pozostają bez zmian.
const PRES_DAY = { exposure: 1.24, hemi: 0.28, ambient: 0.05, dir: 0.5, env: 0.28, sunMul: 1.65, dayMul: 0.42, bg: 0x8f8c87 };

// Ustawia własne środowisko HDRI (ekwiredystansowe) jako scene.environment przez PMREMGenerator.
export function setEnvironmentTexture(tex, opts) {
  if (!renderer || !scene || !tex) return false;
  if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  const next = pmrem.fromEquirectangular(tex).texture;
  if (shareEnvTexture && shareEnvTexture.dispose) shareEnvTexture.dispose();
  shareEnvTexture = next;
  shareEnvIntensity = opts && typeof opts.intensity === 'number' ? opts.intensity : 1.0;
  shareEnvNight = !!(opts && opts.night);
  scene.environment = shareEnvTexture;
  scene.environmentIntensity = shareEnvIntensity;
  return true;
}

export function hasShareEnvironment() { return !!shareEnvTexture; }
export function isShareNight() { return !!(shareEnvTexture && shareEnvNight); }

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
  activeView = mode || 'persp';
  const room = store.room || { width: 3000, height: 2500, depth: 4000 };
  const midY = (room.height || 2500) / 2;
  if (activeView === 'quad') {
    stopRaytrace();
    setupQuadCameras();
    camera = perspCam;
    controls.object = perspCam;
    controls.enableRotate = true;
    controls.enableZoom = false; // zoom w 2×2 obsługuje własny handler (per kwadrant)
    controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }; // LPM = pan (kamery perspektywicznej)
    controls.maxPolarAngle = Math.PI * 0.55;
    controls.target.set(0, 400, 0);
    controls.update();
    updateSize();
    return;
  }
  if (activeView === 'persp') {
    camera = perspCam;
    controls.object = camera;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }; // LPM na pustym tle = pan
    controls.maxPolarAngle = Math.PI * 0.55;
    controls.target.set(0, 400, 0);
    controls.update();
    updateSize();
    return;
  }
  camera = orthoCam;
  controls.object = camera;
  // Rzut izometryczny: można obracać widok (PPM), żeby obejrzeć bryłę z każdej strony
  const isoView = activeView === 'iso';
  controls.enableRotate = isoView;
  controls.enableZoom = false; // zoom w widoku płaskim obsługuje własny handler (podąża za kursorem)
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: isoView ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN }; // LPM na pustym tle = pan
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = isoView ? Math.PI * 0.52 : Math.PI;
  controls.target.set(0, midY, 0);
  fitOrtho();
  controls.update();
}

const VIEW_ROTATE_STEP_DEG = 15;
const ORBIT_SNAP_DEG = 6;

function canRotateView() {
  return activeView === 'persp' || activeView === 'quad' || activeView === 'iso';
}

function applyViewRotation(rad) {
  if (!controls || !camera || !isFinite(rad) || Math.abs(rad) < 1e-9) return false;
  const upAxis = new THREE.Vector3(0, 1, 0);
  if (activeView === 'top') {
    // Rzut z góry: obrót wokół pionu nie rusza pozycji kamery — kręcimy wektorem „góra”.
    camera.up.applyAxisAngle(upAxis, rad);
  } else {
    // Obrót kamery wokół pionowej osi przechodzącej przez cel (jak PPM, ale o zadany kąt).
    const offset = new THREE.Vector3().subVectors(camera.position, controls.target);
    offset.applyAxisAngle(upAxis, rad);
    camera.position.copy(controls.target).add(offset);
  }
  camera.lookAt(controls.target);
  camera.updateMatrixWorld(true);
  controls.update();
  return true;
}

// Obrót widoku o dowolny kąt w stopniach (dodatni = kamera krąży w prawo wokół celu, wokół osi Y).
export function rotateView(deg) {
  if (!controls || !camera || !isFinite(deg) || !deg) return false;
  return applyViewRotation(THREE.MathUtils.degToRad(deg));
}

// Obrót o jeden skok (15°) w lewo (dir < 0) lub w prawo (dir > 0).
export function rotateViewStep(dir) {
  return rotateView((dir < 0 ? -1 : 1) * VIEW_ROTATE_STEP_DEG);
}

// Dociągnij widok do najbliższej wielokrotności 90°, jeśli ręczny obrót skończył się blisko niej.
export function snapViewToRightAngle(maxDeg) {
  if (!controls || !camera || !canRotateView()) return false;
  const offset = new THREE.Vector3().subVectors(camera.position, controls.target);
  const az = Math.atan2(offset.x, offset.z);
  const step = Math.PI / 2;
  const nearest = Math.round(az / step) * step;
  const diff = nearest - az;
  const limit = THREE.MathUtils.degToRad(maxDeg == null ? ORBIT_SNAP_DEG : maxDeg);
  if (Math.abs(diff) < 1e-6 || Math.abs(diff) > limit) return false;
  return applyViewRotation(diff);
}

function fitOrtho() {
  const room = store.room || { width: 3000, height: 2500, depth: 4000 };
  const hh = room.height || 2500;
  const m = 250;
  let w, h, pos, up;
  if (activeView === 'top') {
    w = room.width / 2 + m; h = room.depth / 2 + m;
    pos = new THREE.Vector3(0, hh + 5000, 0); up = new THREE.Vector3(0, 0, -1);
  } else if (activeView === 'front') {
    w = room.width / 2 + m; h = hh / 2 + m;
    pos = new THREE.Vector3(0, hh / 2, room.depth / 2 + 5000); up = new THREE.Vector3(0, 1, 0);
  } else if (activeView === 'iso') {
    // rzut izometryczny: kamera ortograficzna wzdłuż przekątnej (1,1,1)
    const r = 0.5 * Math.sqrt(room.width * room.width + hh * hh + room.depth * room.depth) * 1.02 + 80;
    w = r; h = r;
    const dir = new THREE.Vector3(1, 1, 1).normalize();
    pos = new THREE.Vector3(dir.x * 8000, hh / 2 + dir.y * 8000, dir.z * 8000); up = new THREE.Vector3(0, 1, 0);
  } else {
    w = room.depth / 2 + m; h = hh / 2 + m;
    pos = new THREE.Vector3(room.width / 2 + 5000, hh / 2, 0); up = new THREE.Vector3(0, 1, 0);
  }
  const vw = store.$('viewport-wrap').clientWidth || 1;
  const vh = store.$('viewport-wrap').clientHeight || 1;
  const aspect = vw / vh;
  if (w / h > aspect) h = w / aspect; else w = h * aspect;
  orthoCam.left = -w; orthoCam.right = w; orthoCam.top = h; orthoCam.bottom = -h;
  orthoCam.up.copy(up);
  orthoCam.position.copy(pos);
  orthoCam.lookAt(0, hh / 2, 0);
  orthoCam.updateProjectionMatrix();
}

function makeOrthoCam() { return new THREE.OrthographicCamera(-1000, 1000, 1000, -1000, 10, 40000); }

function orthoBasis(cam) {
  cam.updateMatrix();
  cam.updateMatrixWorld();
  const e = cam.matrixWorld.elements;
  return {
    right: new THREE.Vector3(e[0], e[1], e[2]),
    up: new THREE.Vector3(e[4], e[5], e[6]),
    pos: new THREE.Vector3(e[12], e[13], e[14])
  };
}

// Zoom ortograficzny podążający za kursorem: punkt pod myszą zostaje w miejscu.
function zoomOrthoToCursor(cam, target, ndcX, ndcY, factor) {
  if (!cam) return;
  const halfW = (cam.right - cam.left) / 2;
  const halfH = (cam.top - cam.bottom) / 2;
  const nw = halfW * factor, nh = halfH * factor;
  if (nw * 2 < 100 || nh * 2 < 100 || nw * 2 > 30000 || nh * 2 > 30000) return;
  const b = orthoBasis(cam);
  // punkt świata pod kursorem przed zoomem
  const p = b.pos.clone().addScaledVector(b.right, ndcX * halfW).addScaledVector(b.up, ndcY * halfH);
  cam.left = -nw; cam.right = nw; cam.top = nh; cam.bottom = -nh;
  cam.updateProjectionMatrix();
  // punkt pod tym samym NDC po zoomie (bez przesunięcia) — różnica = potrzebne przesunięcie
  const pNew = b.pos.clone().addScaledVector(b.right, ndcX * nw).addScaledVector(b.up, ndcY * nh);
  const delta = p.clone().sub(pNew);
  cam.position.add(delta);
  if (target) target.add(delta);
}

function dollyQuadPersp(factor) {
  const target = controls.target;
  const off = perspCam.position.clone().sub(target);
  const dist = off.length() || 1;
  let nd = dist * factor;
  nd = Math.max(controls.minDistance, Math.min(controls.maxDistance, nd));
  off.normalize().multiplyScalar(nd);
  perspCam.position.copy(target).add(off);
}

// 4 kamery dla widoku 2×2: góra, lewo, przód, perspektywa.
function setupQuadCameras() {
  if (!quadOrthos.top) quadOrthos.top = makeOrthoCam();
  if (!quadOrthos.left) quadOrthos.left = makeOrthoCam();
  if (!quadOrthos.front) quadOrthos.front = makeOrthoCam();
  const room = store.room || { width: 3000, height: 2500, depth: 4000 };
  const hh = room.height || 2500;
  const midY = hh / 2;
  const m = 250;
  const vw = (store.$('viewport-wrap').clientWidth / 2) || 1;
  const vh = (store.$('viewport-wrap').clientHeight / 2) || 1;
  const aspect = vw / vh;
  const fit = (cam, w, h, pos, up) => {
    if (w / h > aspect) h = w / aspect; else w = h * aspect;
    cam.left = -w; cam.right = w; cam.top = h; cam.bottom = -h;
    cam.up.copy(up);
    cam.position.copy(pos);
    cam.lookAt(0, midY, 0);
    cam.updateProjectionMatrix();
  };
  fit(quadOrthos.top, room.width / 2 + m, room.depth / 2 + m, new THREE.Vector3(0, hh + 5000, 0), new THREE.Vector3(0, 0, -1));
  fit(quadOrthos.left, room.depth / 2 + m, hh / 2 + m, new THREE.Vector3(-room.width / 2 - 5000, midY, 0), new THREE.Vector3(0, 1, 0));
  fit(quadOrthos.front, room.width / 2 + m, hh / 2 + m, new THREE.Vector3(0, midY, room.depth / 2 + 5000), new THREE.Vector3(0, 1, 0));
}

export function getCamState() {
  const cam = controls && controls.object ? controls.object : camera;
  return { pos: cam.position.toArray(), target: controls.target.toArray() };
}
export function setCamState(st) {
  if (!st || !Array.isArray(st.pos)) return;
  const cam = controls && controls.object ? controls.object : camera;
  cam.position.fromArray(st.pos);
  if (Array.isArray(st.target)) controls.target.fromArray(st.target);
  controls.update();
}

export function hideHelpers() {
  if (axesGroup) axesGroup.visible = false;
  if (roomGroup) roomGroup.visible = false;
}

export function frameIcon() {
  const box = new THREE.Box3();
  elementGroups.forEach((g) => box.expandByObject(g));
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 1);
  const dist = maxDim * 1.5;
  camera.position.set(center.x + dist * 0.55, center.y + dist * 0.45, center.z + dist * 0.85);
  camera.lookAt(center);
  controls.target.copy(center);
  controls.update();
}

// Ustawia kamerę perspektywiczną tak, żeby pomieszczenie (lub meble) były dobrze widoczne — widok 3/4 z przodu.
export function frameRoom(opts) {
  const o = opts || {};
  if (!perspCam || !controls) return;
  updateSun(); // dopasuj zasięg cienia słońca do rozmiaru pomieszczenia
  if (scene.fog) {
    const md = Math.max(store.room && store.room.width || 0, store.room && store.room.depth || 0, 3000);
    scene.fog.near = Math.max(4000, md * 1.2);
    scene.fog.far = Math.max(12000, md * 4);
  }
  const room = store.room || {};
  const hasRoom = store.showRoom && room.width > 0 && room.depth > 0;
  let center, size;
  if (hasRoom) {
    const w = room.width, d = room.depth, h = (room.height > 0 ? room.height : 2400);
    let minX = -w / 2, maxX = w / 2, minZ = -d / 2, maxZ = d / 2;
    (store.planWalls || []).forEach((pw) => {
      minX = Math.min(minX, pw.x1, pw.x2); maxX = Math.max(maxX, pw.x1, pw.x2);
      minZ = Math.min(minZ, pw.z1, pw.z2); maxZ = Math.max(maxZ, pw.z1, pw.z2);
    });
    center = new THREE.Vector3((minX + maxX) / 2, h * 0.45, (minZ + maxZ) / 2);
    size = new THREE.Vector3(maxX - minX, h, maxZ - minZ);
  } else {
    const box = new THREE.Box3();
    elementGroups.forEach((g) => box.expandByObject(g));
    if (box.isEmpty()) return;
    center = box.getCenter(new THREE.Vector3());
    size = box.getSize(new THREE.Vector3());
  }
  const fov = (perspCam.fov * Math.PI) / 180;
  const vw = (store.$('viewport-wrap').clientWidth || 1000) / 2;
  const vh = (store.$('viewport-wrap').clientHeight || 700) / 2;
  const aspect = Math.max(0.35, vw / vh);
  const radius = 0.5 * Math.sqrt(size.x * size.x + size.y * size.y + size.z * size.z) * (o.zoom || 1.0);
  const fitH = radius / Math.tan(fov / 2);
  const fitW = fitH / aspect;
  const dist = Math.max(fitH, fitW) * 1.02;
  const dir = new THREE.Vector3(0.42, 0.3, 1).normalize();
  perspCam.position.copy(center).addScaledVector(dir, Math.min(dist, controls.maxDistance));
  perspCam.lookAt(center);
  controls.target.copy(center);
  controls.update();
  updateRoomVisibility(perspCam.position);
}

export function setRoomIconMode(v) {
  roomIconMode = !!v;
  if (roomIconMode && scene && !iconMode) scene.background = new THREE.Color(0xaecde5);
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

function buildStudioEnv(scale) {
  const k = (typeof scale === 'number') ? scale : 1;
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x9fc4e0).multiplyScalar(k);
  const add = (color, w, h, x, y, z, intensity) => {
    const c = new THREE.Color(color).multiplyScalar((intensity || 1) * k);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  add(0xffffff, 7, 5, 0, 9, 0, 1.5);      // softbox z góry
  add(0xffe8cc, 5, 5, -8, 3, 2, 1.2);      // ciepłe boczne
  add(0xdfe8ff, 5, 5, 8, 3, -2, 1.1);      // chłodne boczne
  add(0xffffff, 6, 4, 0, 2.5, 8, 1.0);     // front
  add(0xf0ede6, 9, 9, 0, -4, 0, 0.45);     // podłoga (odbicie od dołu)
  add(0xf6f4ef, 9, 6, 0, 3, -7, 0.7);      // ściana tylna
  return s;
}

// Ładuje prawdziwe HDRI (oświetlenie obrazowe) dla trybu foto; przy braku sieci zostaje studio proceduralne.
function loadStudioHDR() {
  if (hdrTried || hdrLoading || shareEnvTexture || vrMode) return;
  hdrLoading = true;
  hdrTried = true;
  if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
  const urls = [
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
      if (photoreal && !iconMode && !roomIconMode && !shareEnvTexture) scene.environment = hdrTexture;
      if (!vrMode && !iconMode && photoreal && !roomIconMode && !shareEnvTexture) scene.background = equirectTexture; // sceneria widoczna w trybie foto/raytrace; w normalnym ciemne tło
    }, undefined, () => attempt(i + 1));
  };
  attempt(0);
}

export function setPhotoreal(v) {
  photoreal = !!v;
  if (presGradePass) presGradePass.enabled = false;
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
      } else if (shareEnvTexture) {
        scene.environment = shareEnvTexture;
        scene.environmentIntensity = shareEnvIntensity;
        scene.background = new THREE.Color(0x9fb8cf);
      } else {
        scene.environment = hdrTexture || envTexture;
        scene.environmentIntensity = hdrTexture ? 0.44 : 0.38;
        if (!hdrTexture && !roomIconMode && !shareEnvTexture && !vrMode) loadStudioHDR();
        scene.background = vrMode ? new THREE.Color(VR_BG) : (roomIconMode ? new THREE.Color(0xaecde5) : (equirectTexture || new THREE.Color(0xb8bdc2)));
      }
      scene.fog = null;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      if (shareEnvTexture) renderer.toneMappingExposure = night ? SHARE_NIGHT.exposure : SHARE_DAY.exposure;
      else renderer.toneMappingExposure = night ? 1.05 : 0.74;
      if (hemiLight) hemiLight.intensity = night ? 0.008 : (shareEnvTexture ? SHARE_DAY.hemi : 0.1);
      // HDRI offline niesie własne światło — wtedy mniej sztucznego wypełnienia kierunkowego.
      if (dirLight) dirLight.intensity = night ? 0.02 : (shareEnvTexture ? SHARE_DAY.dir : 1.45);
      setShareGrade(!!shareEnvTexture, night); // grade tylko w trybie HDRI offline
    }
  } else {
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
  if (!iconMode) updateNightLights();
  if (!iconMode && !roomIconMode && store.workMode === 'presentation') updateSun();
  updateGridVisibility();
  applyQuality();
  markShadowsDirty();
  updateSize();
}

export function updateGridVisibility() {
  if (!gridHelper) return;
  const roomRendered = !!(store.showRoom && store.room && store.room.width > 0 && store.room.depth > 0);
  gridHelper.visible = !photoreal && !roomRendered;
}

import { applianceGroup, applyCoverParts } from './appliances.js';

// Podświetlenie jak kolizja (czerwony odcień + emissive) dla dekoracji wiszącej na otworze/skosie (S122).
function tintCollidingGroup(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const isArr = Array.isArray(o.material);
    const mats = isArr ? o.material : [o.material];
    const tinted = mats.map((m) => {
      if (!m || !m.clone) return m;
      const c = m.clone();
      if (c.emissive) c.emissive.setHex(0x801818);
      if (c.color) c.color.offsetHSL(0, 0.3, -0.25);
      return c;
    });
    o.material = isArr ? tinted : tinted[0];
  });
}

export function elementGroup(el) {
  const g = new THREE.Group();
  if (el.type === 'confirmat') {
    const m = connMaterial(0xe0a33b);
    const dark = connMaterial(0x444444);
    const holeMat = connMaterial(0x0a0a0a);
    // otwór w płycie — prawdziwy (CSG) gdy łącznik jest przypięty do płyt; w przeciwnym razie ciemny walec
    const attached = attachedConnectors.has(el.id);
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 44, 14), holeMat);
    hole.rotation.x = Math.PI / 2;
    if (!attached) g.add(hole);
    // konfirmat ~40 mm: łeb (lico) na +Z (+20), ostrze na −Z (−20) — łeb licuje z powierzchnią płyty
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 36, 14), m);
    body.rotation.x = Math.PI / 2;
    body.position.z = -2;
    // pogrubiony początek (szyjka pod łbem)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 3, 14), m);
    neck.rotation.x = Math.PI / 2;
    neck.position.z = 17.5;
    // łeb
    const head = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 2, 14), m);
    head.rotation.x = Math.PI / 2;
    head.position.z = 19;
    // gniazdo inbus na wierzchu łba
    const inbus = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1.4, 6), dark);
    inbus.rotation.x = Math.PI / 2;
    inbus.position.z = 19.3;
    g.add(body, neck, head, inbus);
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
    const camOffset = spec.camOffset != null ? spec.camOffset : 6;
    const boltLen = spec.boltLen || 34;
    const boltDia = spec.boltDia || 5;
    const faceDia = spec.faceDia || 8;
    const faceDepth = spec.faceDepth || 12;
    const metal = connMaterial(0x9aa0ad);
    const camMat = connMaterial(0x4f8cff);
    const dark = connMaterial(0x444444);
    const holeMat = connMaterial(0x0a0a0a);
    // Lokalnie: +Z = oś trzpienia wchodząca w płytę A (lico z kieszenią tarczy), −Z = trzpień w płytę B (krawędź).
    // +X = przesunięcie kieszeni tarczy względem osi trzpienia (camOffset) w licu płyty A.
    if (!attached) {
      // otwór Ø8×12 na łeb trzpienia w licu płyty A
      const boltHole = new THREE.Mesh(new THREE.CylinderGeometry(faceDia / 2, faceDia / 2, faceDepth, 16), holeMat);
      boltHole.rotation.x = Math.PI / 2;
      boltHole.position.set(0, 0, faceDepth / 2);
      g.add(boltHole);
      // kieszeń pod tarczę mimośrodu (Ø camDia × camDepth), przesunięta o camOffset
      const camHole = new THREE.Mesh(new THREE.CylinderGeometry(camDia / 2, camDia / 2, camDepth, 24), holeMat);
      camHole.rotation.x = Math.PI / 2;
      camHole.position.set(camOffset, 0, camDepth / 2);
      g.add(camHole);
    }
    // trzpień (śruba): gwintowana część wkręcona w krawędź płyty B na głębokość boltLen (wariant 16/24/34/44)
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(boltDia / 2, boltDia / 2, boltLen, 12), metal);
    shank.rotation.x = Math.PI / 2;
    shank.position.set(0, 0, -boltLen / 2);
    // łeb trzpienia w otworze Ø8 płyty A (przy tarczy)
    const headLen = Math.min(8, Math.max(4, camDepth - 4));
    const head = new THREE.Mesh(new THREE.CylinderGeometry(faceDia / 2 - 0.5, faceDia / 2 - 0.5, headLen, 16), metal);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0, headLen / 2);
    g.add(shank, head);
    // tarcza mimośrodu: walec Ø camDia, oś równoległa do osi trzpienia (+Z), osadzona w kieszeni płyty A
    const cam = new THREE.Mesh(new THREE.CylinderGeometry(camR, camR, Math.max(2, camDepth - 0.4), 32), camMat);
    cam.rotation.x = Math.PI / 2;
    cam.position.set(camOffset, 0, camDepth / 2);
    g.add(cam);
    // gniazdo (ciemny otwór) w tarczy od strony lica
    const slotR = Math.max(1.8, camDia * 0.16);
    const slot = new THREE.Mesh(new THREE.CylinderGeometry(slotR, slotR, camDepth + 0.6, 16), dark);
    slot.rotation.x = Math.PI / 2;
    slot.position.set(camOffset, 0, camDepth / 2);
    g.add(slot);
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
        addHandleTo(panel, el, true, Math.min(260, el.width * 0.5), 0, el.height * 0.05, el.thickness / 2);
      }
      g.add(pivot);
      doorPivots.set(el.id, pivot);
    } else if (el.type === 'door' && el.doorType === 'sliding') {
      // Drzwi przesuwne: płaska płyta, suwa się w X (bez zawiasów). Obsługa skrzydła ściętego (poly / ukośne cięcie).
      const pivot = new THREE.Group();
      const dGeom = el.poly ? polyPanelGeometry(el) : (el.cut ? cutPanelGeometry(el) : new THREE.BoxGeometry(el.width, el.height, el.thickness));
      const panel = new THREE.Mesh(dGeom, mat);
      panel.castShadow = true; panel.receiveShadow = true;
      if (!el.poly && !el.cut) addEdgeBands(panel, el, iconMode || vrMode);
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
      const pivot = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.thickness), mat);
      if (isFlap) {
        // front uchylny (klapa górna): zawiasy przy górnej krawędzi, otwieranie do góry
        panel.position.y = -el.height / 2;
      } else {
        panel.position.x = -hingeSign * (el.width / 2);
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
            panel.add(hg.door);
            hg.fixed.position.y -= el.height / 2;
            g.add(hg.fixed);
          } else {
            const span = Math.max(1, el.hingeCount - 1);
            const hy = (el.height / 2) - 80 - i * ((el.height - 160) / span);
            const hg = buildHinge(el, hingeSign, hy);
            panel.add(hg.door);
            g.add(hg.fixed);
          }
        }
      }
      if (isFlap || el.hingeType === 'flap') {
        // siłowniki gazowe (2 szt. na front uchylny) — widoczny mały walec + tłoczysko
        const strutMat = new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.75, roughness: 0.35 });
        const rodMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.9, roughness: 0.2 });
        for (const sx of [-1, 1]) {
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
          addHandleTo(panel, el, false, Math.min(240, el.height * 0.55), -hingeSign * (el.width / 2 - 30), isFlap ? -el.height * 0.36 : -el.height * 0.05, el.thickness / 2);
        } else {
          // drzwi pomieszczenia: klamka (lever) z dwóch stron
          const ux = -hingeSign * (el.width / 2 - 70);
          const hy = -el.height * 0.03;
          addKlamka(panel, true, 1, ux, hy, el.thickness / 2 + 4);
          addKlamka(panel, true, -1, ux, hy, el.thickness / 2 + 4);
        }
      }
      if (isFlap) pivot.position.set(0, el.height / 2, 0);
      else pivot.position.set(hingeSign * (el.width / 2), 0, 0);
      g.add(pivot);
      doorPivots.set(el.id, pivot);
    } else if (el.type === 'panel') {
      const pmat = el.light ? lightMaterial() : mat;
      const pbase = el.poly ? polyPanelGeometry(el) : (el.cut ? cutPanelGeometry(el) : (el.soft === 'pillow' ? pillowGeometry(el) : ((el.cutout || (Array.isArray(el.cutouts) && el.cutouts.length)) ? cutoutPanelGeometry(el) : new THREE.BoxGeometry(el.width, el.height, el.thickness))));
      const pgeom = panelHolesGeometry(el, pbase, { defer: true });
      const panel = new THREE.Mesh(pgeom, pmat);
      panel.castShadow = true; panel.receiveShadow = true;
      if (!el.light && !el.poly) addEdgeBands(panel, el, iconMode || vrMode);
      g.add(panel);
      if (pgeom === pbase && pbase.userData && pbase.userData.pendingPanelHoles) registerPendingPanelHoles(panel, el);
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
        const lw = Math.max(200, el.width || 1000);
        const n = Math.max(3, Math.min(9, Math.round(lw / 280) + 1));
        const total = 1300 * ledScale;
        for (let li = 0; li < n; li++) {
          const fx = n === 1 ? 0 : (-0.5 + li / (n - 1)) * (lw - 120);
          const pl = new THREE.PointLight(0xffe6a8, total / n, 2600, 1.0);
          pl.position.set(fx, -80, 190);
          pl.userData.isLampLight = true;
          pl.userData.lampBaseIntensity = total / n;
          pl.intensity = lampIntensity(total / n);
          g.add(pl);
        }
        // sama listwa świeci (emissive) — również sterowana globalnym regulatorem jasności
        panel.userData.isLampMesh = true;
        panel.userData.lampBaseEmissive = ((panel.material && panel.material.emissiveIntensity) || 3.5) * ledScale;
        if (panel.material) panel.material.emissiveIntensity = lampIntensity(panel.userData.lampBaseEmissive);
      }
    } else if (el.type === 'drawer') {
      const pivot = new THREE.Group();
      const mk = (bw, bh, bd, x, y, z, mm) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mm);
        m.position.set(x, y, z);
        m.castShadow = true; m.receiveShadow = true;
        return m;
      };
      const frontMat = materialFor(el, store.drawerFrontGrain(el));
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
        if (el.handle !== false) { const hgh = makeHandleGroup(el, true, Math.min(220, dv.frontW * 0.5)); hgh.position.set(0, 0, dv.frontT); hgh.traverse((o) => { o.userData.noCollide = true; }); pivot.add(hgh); }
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
        if (el.handle !== false) addHandleTo(pivot, el, true, Math.min(220, w * 0.5), 0, 0, d / 2 + ft);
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
      if (el.appliance === 'cargo-basket') doorPivots.set(el.id, pivot);
      // Lampy proceduralne (plafon, żyrandol, lampa wisząca): klosz/żarówki sterowane włącznikiem (el.lightOn)
      if (isLampElement(el)) {
        const k = el.lightOn === false ? 0 : lampFactor();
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
        const clone = modelSrc.clone(true);
        if (el.rot) clone.rotation.set(el.rot.rx || 0, el.rot.ry || 0, el.rot.rz || 0);
        const b0 = new THREE.Box3().setFromObject(clone);
        const s0 = b0.getSize(new THREE.Vector3());
        if (el.flat) {
          const targetW = el.width || 1000;
          if (s0.x > 0.0001) clone.scale.multiplyScalar(targetW / s0.x);
        } else if (s0.y > 0.0001) {
          clone.scale.multiplyScalar((el.height || 450) / s0.y);
        }
        const b1 = new THREE.Box3().setFromObject(clone);
        const c1 = b1.getCenter(new THREE.Vector3());
        clone.position.set(-c1.x, el.hanging ? -b1.max.y : -b1.min.y, -c1.z);
        const colliding = !vrMode && !!(el.colliding || el.outOfRoom);
        const blockedOpening = !vrMode && !iconMode && !window.__stolarzCleanRender && !!el.blocksOpening;
        clone.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        if (colliding || blockedOpening) tintCollidingGroup(clone);
        // Lampy GLB (lampka, lampa sufitowa): żarówka/klosz z własnym materiałem emissive (włącznik el.lightOn).
        if (isLampElement(el)) {
          const glowMat = el.model === 'lampka.glb' ? 'mat21' : 'Light';
          const base = el.model === 'lampka.glb' ? 1.8 : 1.5;
          const k = el.lightOn === false ? 0 : lampFactor();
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
            o.userData.screenNormal = new THREE.Vector3(scrCfg.normal[0], scrCfg.normal[1], scrCfg.normal[2]);
            o.userData.screenOffset = Math.max(160, Math.min(340, (el.height || 600) * 0.3));
            o.userData.screenBaseEmissive = (mat && mat.emissive) ? mat.emissive.getHex() : 0x000000;
            o.userData.screenBaseIntensity = (mat && typeof mat.emissiveIntensity === 'number') ? mat.emissiveIntensity : 1;
          });
        }
        g.add(clone);
      } else {
        const box = new THREE.Mesh(new THREE.BoxGeometry(el.width || 180, el.height || 450, el.depth || 180), mat);
        box.castShadow = true; box.receiveShadow = true;
        g.add(box);
      }
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(el.width || 100, el.height || 100, el.thickness || 18), mat);
      box.castShadow = true; box.receiveShadow = true;
      g.add(box);
    }
  }

  if (store.edgeHighlight && !isConnType(el.type) && !vrMode) {
    const boxes = [];
    g.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.type === 'BoxGeometry' && !o.userData.iconHull) boxes.push(o); });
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
        const lines = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry), new THREE.LineBasicMaterial({ color: 0x111111 }));
        lines.renderOrder = 2;
        o.add(lines);
      }
    });
  }
  g.traverse((o) => { if (o.isMesh) o.userData.elId = el.id; });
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

// Wybiera ścianę i miejsce (wzdłuż ściany) dla nowego obrazu: promień ze środka widoku kamery
// w ściany pokoju; gdy nie trafi (okno/drzwi), bierze ścianę na wprost kamery i rzutuje na jej płaszczyznę.
export function pickWallHangSpot() {
  const room = store.room || {};
  const W = Math.max(400, Number(room.width) || 3000);
  const D = Math.max(400, Number(room.depth) || 4000);
  const th = 20;
  const faceZ = D / 2 - th, faceX = W / 2 - th;
  let wall = 'back', along = 0;
  const cam = camera;
  if (cam) {
    if (cam.updateMatrixWorld) cam.updateMatrixWorld();
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
    if (Math.abs(dir.z) >= Math.abs(dir.x)) wall = dir.z < 0 ? 'back' : 'front';
    else wall = dir.x < 0 ? 'left' : 'right';
    const origin = cam.position.clone();
    let hitPoint = null;
    if (wallMeshes && wallMeshes.length) {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(0, 0), cam);
      const list = wallMeshes.filter((m) => m && m.isMesh && m.userData && m.userData.wallNormal && Math.abs(m.userData.wallNormal.y || 0) < 0.5);
      const hits = rc.intersectObjects(list, false);
      if (hits && hits.length) {
        for (const h of hits) {
          if (!h.point) continue;
          const cand = [
            { w: 'back', d: Math.abs(h.point.z + faceZ) },
            { w: 'front', d: Math.abs(h.point.z - faceZ) },
            { w: 'left', d: Math.abs(h.point.x + faceX) },
            { w: 'right', d: Math.abs(h.point.x - faceX) }
          ].sort((a, b) => a.d - b.d);
          // Tylko ściana od strony widoku (kamera 3/4 stoi często za bliską ścianą — jej trafienie ignorujemy).
          if (cand[0].d < 40 && cand[0].w === wall) {
            hitPoint = h.point;
            break;
          }
        }
      }
    }
    if (hitPoint) {
      along = (wall === 'left' || wall === 'right') ? hitPoint.z : hitPoint.x;
    } else {
      let t = null;
      if (wall === 'back' && dir.z < -1e-6) t = (-faceZ - origin.z) / dir.z;
      else if (wall === 'front' && dir.z > 1e-6) t = (faceZ - origin.z) / dir.z;
      else if (wall === 'left' && dir.x < -1e-6) t = (-faceX - origin.x) / dir.x;
      else if (wall === 'right' && dir.x > 1e-6) t = (faceX - origin.x) / dir.x;
      if (t != null && t > 0) {
        const p = origin.clone().add(dir.clone().multiplyScalar(t));
        along = (wall === 'left' || wall === 'right') ? p.z : p.x;
      } else {
        const tgt = (controls && controls.target) ? controls.target : new THREE.Vector3(0, 0, 0);
        along = (wall === 'left' || wall === 'right') ? tgt.z : tgt.x;
      }
    }
  }
  return { wall, along };
}

export function elementAnchor(id) {
  const g = elementGroups.get(id);
  const el = store.getEl(id);
  if (!g || !el) return null;
  const b = new THREE.Box3().setFromObject(g);
  return {
    corner: { x: b.min.x, y: b.min.y, z: b.min.z },
    offset: { x: el.transform.x - b.min.x, y: el.transform.y - b.min.y, z: el.transform.z - b.min.z }
  };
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

export function updateHandles() {
  if (handlesGroup) { scene.remove(handlesGroup); handlesGroup = null; }
  handleMeshes.length = 0;
  if (store.workMode === 'presentation') return; // prezentacja bez uchwytów skalowania
  const el = store.getEl(store.selectedId);
  if (!el || store.pickedGroup) return;
  if (['panel', 'door', 'drawer', 'frame'].indexOf(el.type) < 0) return;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
  const pos = new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z);
  const hw = (el.width || 100) / 2;
  const hh2 = (el.height || 100) / 2;
  const ht = (el.type === 'panel' || el.type === 'door') ? (el.thickness || 18) / 2 : (el.depth || 180) / 2;
  handlesGroup = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, depthTest: false });
  const s = 40; // duże, łatwe do chwycenia punkty powiększania (czytelne z odległości pokoju)
  const cs = [
    [-hw, -hh2, -ht], [hw, -hh2, -ht], [-hw, hh2, -ht], [hw, hh2, -ht],
    [-hw, -hh2, ht], [hw, -hh2, ht], [-hw, hh2, ht], [hw, hh2, ht]
  ];
  cs.forEach((c) => {
    const w = new THREE.Vector3(c[0], c[1], c[2]).applyQuaternion(q).add(pos);
    const h = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mat);
    h.position.copy(w);
    h.userData.isHandle = true;
    h.userData.handleEl = el.id;
    h.userData.corner = { x: c[0], y: c[1], z: c[2] }; // lokalny róg (przed obrotem)
    h.userData.quat = q;
    handlesGroup.add(h);
    handleMeshes.push(h);
  });
  scene.add(handlesGroup);
}

// Czy środek łącznika leży wewnątrz bryły płyty (z małym luzem) — do wykrycia, że jest przypięty.
function connectorInPanel(cpos, p) {
  const w = p.width || 0, h = p.height || 0, t = p.thickness || 18;
  if (!w || !h) return false;
  const Pq = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.transform.rx || 0, p.transform.ry || 0, p.transform.rz || 0, 'XYZ'));
  const PinvQ = Pq.clone().invert();
  const ppos = new THREE.Vector3(p.transform.x || 0, p.transform.y || 0, p.transform.z || 0);
  const cLocal = cpos.clone().sub(ppos).applyQuaternion(PinvQ);
  const tol = 2;
  return Math.abs(cLocal.x) <= w / 2 + tol && Math.abs(cLocal.y) <= h / 2 + tol && Math.abs(cLocal.z) <= t / 2 + tol;
}

// Ustala, które łączniki są przypięte do płyty (środek wewnątrz płyty); pozostałe to "pływające".
function computeConnectorAttachments() {
  attachedConnectors.clear();
  const panels = store.state.elements.filter((e) => e.type === 'panel' || e.type === 'door');
  store.state.elements.forEach((c) => {
    if (!isConnType(c.type)) return;
    const cpos = new THREE.Vector3(c.transform.x || 0, c.transform.y || 0, c.transform.z || 0);
    for (const p of panels) {
      if (connectorInPanel(cpos, p)) { attachedConnectors.add(c.id); break; }
    }
  });
}

export function buildScene() {
  panelHolesGen++;
  pendingPanelHoles.clear();
  computeConnectorAttachments();
  const renderAll = () => {
    elementGroups.forEach((g) => scene.remove(g));
    elementGroups.clear();
    raycasterMeshes.length = 0;
    connectionMeshes.length = 0;
    panelMeshes.length = 0;
    doorPivots.clear();
    coverParts.clear();
    store.state.elements.forEach((el) => {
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
    });
  };
  renderAll();
  if (detectCollisions()) renderAll();
  applyLayerVisibility();
  updateConnectionVisibility();
  store.$('empty-hint').style.display = store.state.elements.length ? 'none' : 'flex';
  raytrace.markDirty();
  markShadowsDirty();
  if (pendingPanelHoles.size) schedulePanelHoleUpgrade();
}

export function updateConnectionVisibility() {
  const selId = store.selectedId;
  const jl = store.layers && store.layers.joints;
  const jointsVisible = !!(jl && jl.visible);
  connectionMeshes.forEach((m) => { m.visible = jointsVisible || (!vrMode && store.xray) || m.userData.elId === selId; });
  markShadowsDirty();
}

// Warstwy: widoczność i zaznaczalność kategorii (meble/płyty, drzwi, łączenia, dekoracje).
export function applyLayerVisibility() {
  const ls = store.layers || {};
  store.state.elements.forEach((el) => {
    const g = elementGroups.get(el.id);
    if (!g) return;
    const lid = store.layerOfElement(el);
    if (lid === 'joints') { g.visible = true; return; }
    const cfg = ls[lid];
    g.visible = !cfg || cfg.visible !== false;
  });
  updateConnectionVisibility();
  if (store.selectedId) { updateHandles(); updateDimensions(); }
  markShadowsDirty();
}

// AR montaż (S111): izoluje zaznaczony mebel — ukrywa resztę elementów, pokój i pomocniki edytora.
// clearIsolation() przywraca pierwotną widoczność (po wyjściu z AR buildScene i tak odbudowuje grupy).
let isolationSnapshot = null;
export function isolateElements(ids) {
  const set = new Set(ids || []);
  if (!isolationSnapshot) {
    const groups = [];
    elementGroups.forEach((g) => groups.push({ g, visible: g.visible }));
    isolationSnapshot = {
      groups,
      roomVisible: roomGroup ? roomGroup.visible : true,
      sketchVisible: roomSketch ? roomSketch.visible : false,
      handlesVisible: handlesGroup ? handlesGroup.visible : true,
      dimVisible: dimensionGroup ? dimensionGroup.visible : true,
      axesVisible: axesGroup ? axesGroup.visible : true
    };
  }
  elementGroups.forEach((g, id) => { g.visible = set.has(id); });
  if (roomGroup) roomGroup.visible = false;
  if (roomSketch) roomSketch.visible = false;
  if (handlesGroup) handlesGroup.visible = false;
  if (dimensionGroup) dimensionGroup.visible = false;
  if (axesGroup) axesGroup.visible = false;
  markShadowsDirty();
}

export function clearIsolation() {
  if (!isolationSnapshot) return;
  const snap = isolationSnapshot;
  isolationSnapshot = null;
  snap.groups.forEach((x) => { x.g.visible = x.visible; });
  if (roomGroup) roomGroup.visible = snap.roomVisible;
  if (roomSketch) roomSketch.visible = snap.sketchVisible;
  if (handlesGroup) handlesGroup.visible = snap.handlesVisible;
  if (dimensionGroup) dimensionGroup.visible = snap.dimVisible;
  if (axesGroup) axesGroup.visible = snap.axesVisible;
  markShadowsDirty();
}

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

function bodyBox(group) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  group.traverse((o) => {
    if (!o.isMesh || o.userData.isHardware || o.userData.noCollide) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.union(tmp);
  });
  return box;
}

// Bryła świata elementu (bez okuć) — używane m.in. przez planer „Zaprojektuj wnętrze (AI)” do omijania istniejących mebli.
export function elementWorldBox(id) {
  const g = elementGroups.get(id);
  if (!g) return null;
  const b = bodyBox(g);
  return b.isEmpty() ? null : b;
}

function detectCollisions() {
  let changed = false;
  const solidTypes = ['panel', 'door', 'drawer', 'frame', 'model'];
  const solids = store.state.elements.filter((e) => solidTypes.indexOf(e.type) >= 0 && !(e.type === 'model' && e.flat) && !e.noCollide);
  const eps = 1;
  const colliding = new Set();
  const outOfRoom = new Set();
  const boxes = solids.map((e) => ({ id: e.id, box: bodyBox(elementGroups.get(e.id)), sliding: e.type === 'door' && e.doorType === 'sliding' }));
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (boxes[i].sliding && boxes[j].sliding) continue; // drzwi przesuwne mogą na siebie nachodzić
      const a = boxes[i].box, b = boxes[j].box;
      const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
      const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
      const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
      if (ox > eps && oy > eps && oz > eps) { colliding.add(boxes[i].id); colliding.add(boxes[j].id); }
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

export function updateAnimations() {
  let moving = false;
  store.state.elements.forEach((el) => {
    const pivot = doorPivots.get(el.id);
    if (!pivot) return;
    if (el._open === undefined) el._open = el.open || 0;
    el._open += ((el.open || 0) - el._open) * 0.15;
    if (Math.abs((el.open || 0) - el._open) > 0.01) moving = true;
    if (el.type === 'door' && el.doorType === 'pullout') {
      pivot.position.z = el._open * (el.cargoTravel || 420);
    } else if (el.type === 'door' && el.doorType === 'sliding') {
      const dir = el.slideDir || 1;
      const travel = (el.slideTravel != null) ? el.slideTravel : (el.width * 0.75);
      pivot.position.x = el._open * dir * travel;
    } else if (el.type === 'appliance' && (el.appliance === 'cargo-basket' || el.appliance === 'waste-bin')) {
      const front = store.state.elements.find((x) => x.groupId === el.groupId && x.doorType === 'pullout');
      const target = front ? (front._open || 0) * (front.cargoTravel || 420) : 0;
      if (Math.abs(pivot.position.z - target) > 0.5) moving = true;
      pivot.position.z = target;
    } else if (el.type === 'door') {
      if (el.doorType === 'flap') {
        pivot.rotation.x = -el._open * (Math.PI * 92 / 180);
        pivot.rotation.y = 0;
      } else {
        const hingeSign = el.hingeSide === 'right' ? 1 : -1;
        pivot.rotation.y = hingeSign * el._open * (Math.PI * 110 / 180);
      }
    } else if (el.type === 'drawer') {
      pivot.position.z = el._open * ((el.depth || 300) * 0.7);
    }
  });
  // Łóżko ze stelażem podnoszonym (lift-up): obrót wokół zawiasu przy zagłówku (oś lokalna zestawu)
  const liftOpenByGroup = new Map();
  store.state.elements.forEach((el) => {
    if (!el.liftPart) return;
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
    if (!el.liftStrut) return;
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
    if (el.type !== 'appliance' || (el.appliance !== 'roller' && el.appliance !== 'blinds' && el.appliance !== 'curtains')) return;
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
  if (moving) { raytrace.markDirty(); markShadowsDirty(); }
}

let dimensionGroup = null;
let dragArrow = null;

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
  axesGroup = new THREE.Group();
  const L = 300;
  const mkArrow = (dir, color) => {
    const a = new THREE.ArrowHelper(new THREE.Vector3(dir[0], dir[1], dir[2]).normalize(), new THREE.Vector3(0, 0, 0), L, color, 32, 16);
    a.renderOrder = 999;
    a.traverse((o) => { if ((o.isLine || o.isMesh) && o.material) { o.material.depthTest = false; o.material.depthWrite = false; } });
    axesGroup.add(a);
  };
  mkArrow([1, 0, 0], 0xff5555);
  mkArrow([0, 1, 0], 0x55cc55);
  mkArrow([0, 0, 1], 0x5588ff);
  const lbl = (txt, color, x, y, z) => {
    const s = makeTextSprite(txt, color);
    s.position.set(x, y, z);
    s.scale.set(130, 33, 1);
    axesGroup.add(s);
  };
  lbl('X', 0xff5555, L + 55, 0, 0);
  lbl('Y', 0x55cc55, 0, L + 55, 0);
  lbl('Z', 0x5588ff, 0, 0, L + 55);
  scene.add(axesGroup);
}

function updateAxes() {
  if (!axesGroup) return;
  const w = (store.room && store.room.width) || 3000;
  const d = (store.room && store.room.depth) || 4000;
  axesGroup.position.set(-w / 2, 0, -d / 2);
}

export function updateGrid() {
  if (gridHelper) { scene.remove(gridHelper); gridHelper = null; }
  const w = (store.room && store.room.width) || 3000;
  const d = (store.room && store.room.depth) || 4000;
  const size = Math.max(w, d, 1);
  const divs = Math.max(10, Math.round(size / 20));
  gridHelper = new THREE.GridHelper(size, divs, 0x3a3d47, 0x23252b);
  if (w !== d) gridHelper.scale.set(w / size, 1, d / size);
  scene.add(gridHelper);
  updateAxes();
  updateGridVisibility();
}

function floorMaterial(w, d) {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 1024;
  const ctx = cv.getContext('2d');
  const rnd = (a, b) => a + Math.random() * (b - a);
  // kolor i typ podłogi z ustawień pomieszczenia (store.floorColor / store.floorType)
  const hex = String(store.floorColor || '#b07a45').replace('#', '');
  const BR = parseInt(hex.slice(0, 2), 16) || 176, BG = parseInt(hex.slice(2, 4), 16) || 126, BB = parseInt(hex.slice(4, 6), 16) || 78;
  ctx.fillStyle = 'rgb(' + BR + ',' + BG + ',' + BB + ')';
  ctx.fillRect(0, 0, cv.width, cv.height);
  if (store.floorType === 'tiles') {
    // płytki: siatka 4×4 z fugą i delikatnymi smugami
    const tn = 4, ts = cv.width / tn;
    for (let ty = 0; ty < tn; ty++) for (let tx = 0; tx < tn; tx++) {
      const tone = rnd(0.95, 1.05);
      const cr = Math.min(255, Math.round(BR * tone + rnd(-4, 4))), cg = Math.min(255, Math.round(BG * tone + rnd(-4, 4))), cb = Math.min(255, Math.round(BB * tone + rnd(-4, 4)));
      ctx.fillStyle = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
      ctx.fillRect(tx * ts, ty * ts, ts, ts);
      for (let k = 0; k < 12; k++) {
        ctx.strokeStyle = 'rgba(255,255,255,' + rnd(0.03, 0.08).toFixed(3) + ')';
        ctx.lineWidth = rnd(1, 3);
        ctx.beginPath();
        const sx = tx * ts + rnd(0, ts), sy = ty * ts + rnd(0, ts);
        ctx.moveTo(sx, sy);
        ctx.bezierCurveTo(sx + rnd(-60, 60), sy + rnd(-40, 40), sx + rnd(-80, 80), sy + rnd(-60, 60), sx + rnd(-60, 60), sy + rnd(-60, 60));
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(70,70,72,0.5)'; // fugi
    for (let k = 0; k <= tn; k++) { ctx.fillRect(k * ts - 2, 0, 4, cv.height); ctx.fillRect(0, k * ts - 2, cv.width, 4); }
  } else if (store.floorType === 'microcement') {
    // mikrocement: miękkie chmury, delikatne smugi i drobne speckle
    for (let k = 0; k < 90; k++) {
      const x = rnd(0, cv.width), y = rnd(0, cv.height), rad = rnd(60, 260);
      const light = Math.random() < 0.5;
      const a = rnd(0.02, 0.06);
      const gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, light ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(0,0,0,' + a.toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let k = 0; k < 24; k++) {
      ctx.strokeStyle = 'rgba(255,255,255,' + rnd(0.015, 0.045).toFixed(3) + ')';
      ctx.lineWidth = rnd(6, 26);
      ctx.beginPath();
      const sy = rnd(0, cv.height);
      ctx.moveTo(-40, sy);
      ctx.bezierCurveTo(cv.width * 0.3, sy + rnd(-120, 120), cv.width * 0.7, sy + rnd(-120, 120), cv.width + 40, sy + rnd(-80, 80));
      ctx.stroke();
    }
  } else {
    // deski: rzędy z przesunięciem i usłojeniem
  const rows = 8, rowH = cv.height / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rowH;
    let x = -rnd(0, 420);
    while (x < cv.width) {
      const pw = rnd(360, 640);
      const tone = rnd(0.9, 1.1);
      const cr = Math.min(255, Math.round(BR * tone + rnd(-8, 8)));
      const cg = Math.min(255, Math.round(BG * tone + rnd(-6, 6)));
      const cb = Math.min(255, Math.round(BB * tone + rnd(-5, 5)));
      const x1 = Math.max(0, x), x2 = Math.min(cv.width, x + pw);
      if (x2 > x1) {
        const g = ctx.createLinearGradient(0, y0, 0, y0 + rowH);
        g.addColorStop(0, 'rgb(' + cr + ',' + cg + ',' + cb + ')');
        g.addColorStop(0.5, 'rgb(' + Math.min(255, cr + 10) + ',' + Math.min(255, cg + 8) + ',' + Math.min(255, cb + 6) + ')');
        g.addColorStop(1, 'rgb(' + Math.max(0, cr - 12) + ',' + Math.max(0, cg - 9) + ',' + Math.max(0, cb - 7) + ')');
        ctx.fillStyle = g;
        ctx.fillRect(x1, y0, x2 - x1, rowH);
        ctx.save();
        ctx.beginPath(); ctx.rect(x1, y0, x2 - x1, rowH); ctx.clip();
        for (let k = 0; k < 16; k++) {
          const gy = y0 + rnd(6, rowH - 6);
          ctx.strokeStyle = 'rgba(' + Math.round(cr * 0.55) + ',' + Math.round(cg * 0.5) + ',' + Math.round(cb * 0.45) + ',' + rnd(0.08, 0.22).toFixed(2) + ')';
          ctx.lineWidth = rnd(0.6, 2.2);
          const amp = rnd(1, 5);
          ctx.beginPath();
          ctx.moveTo(x1, gy);
          for (let xx = x1; xx <= x2; xx += 24) ctx.lineTo(xx, gy + Math.sin((xx - x1) * 0.02 + k) * amp + rnd(-1, 1));
          ctx.stroke();
        }
        if (Math.random() < 0.12) {
          const kx = rnd(x1 + 40, Math.max(x1 + 41, x2 - 40)), ky = y0 + rnd(rowH * 0.3, rowH * 0.7);
          for (let ring = 0; ring < 4; ring++) {
            ctx.strokeStyle = 'rgba(70,42,20,' + (0.35 - ring * 0.07).toFixed(2) + ')';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.ellipse(kx, ky, 6 + ring * 3.5, 4 + ring * 2.2, rnd(-0.3, 0.3), 0, Math.PI * 2); ctx.stroke();
          }
          ctx.fillStyle = 'rgba(60,36,16,0.5)';
          ctx.beginPath(); ctx.ellipse(kx, ky, 4, 2.6, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
      if (x > 0 && x < cv.width) {
        ctx.fillStyle = 'rgba(40,24,10,0.45)';
        ctx.fillRect(x - 1.5, y0, 3, rowH);
        ctx.fillStyle = 'rgba(255,240,220,0.10)';
        ctx.fillRect(x + 1.5, y0, 1, rowH);
      }
      x += pw;
    }
    ctx.fillStyle = 'rgba(40,24,10,0.5)';
    ctx.fillRect(0, y0 - 1.5, cv.width, 3);
    ctx.fillStyle = 'rgba(255,240,220,0.10)';
    ctx.fillRect(0, y0 + 1.5, cv.width, 1);
  }
  for (let i = 0; i < 14000; i++) {
    ctx.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '0,0,0' : '255,255,255') + ',' + (0.02 + Math.random() * 0.05).toFixed(3) + ')';
    ctx.fillRect(Math.random() * cv.width, Math.random() * cv.height, 2, 2);
  }

  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(1, w / 1600), Math.max(1, d / 1600));
  tex.colorSpace = THREE.SRGBColorSpace;
  if (renderer && renderer.capabilities) tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return new THREE.MeshStandardMaterial({ map: tex, roughness: store.floorType === 'microcement' ? 0.32 : 0.55, metalness: 0.0 });
}

function wallMaterial() {
  // DoubleSide: ściany/sufit widoczne od środka pomieszczenia (sufit znika przy patrzeniu z góry dzięki updateRoomVisibility).
  return new THREE.MeshStandardMaterial({ color: store.wallColor || 0xe9e3d6, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide, ...wallSurfaceMaterialOptions() });
}

// Tekstura płytek ściennych wg katalogu (S133): blok płytek (format × ułożenie) z fugą i wzorem
// (gładkie / marmur / lastryko). Powtórzenie ustawiane per ściana (repeat), żeby płytki miały stałą wielkość w mm.
function makeWallTileTexture(spec) {
  const sp = spec && spec.tileW ? spec : tileSpecFor({});
  const cols = sp.cols, rows = sp.rows;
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
  const gap = Math.max(1.5, groutMm * pxPerMm);
  const tw = cvW / cols, th = cvH / rows;
  // deterministyczny generator (stabilny wygląd tekstury między buildami)
  const rnd = (a, b, c) => {
    let h = (Math.imul(a + 1, 374761393) + Math.imul(b + 1, 668265263) + Math.imul(c + 1, 2246822519)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const chipPalette = ['#c96a4b', '#3f6f6a', '#d8b25a', '#8a8f96', '#f7f4ec', '#5a5f66', '#b98b6a'];
  for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) {
    const tone = 0.955 + rnd(tx, ty, 1) * 0.09;
    const dr = Math.round((rnd(tx, ty, 2) - 0.5) * 10), dg = Math.round((rnd(tx, ty, 3) - 0.5) * 10), db = Math.round((rnd(tx, ty, 4) - 0.5) * 10);
    const cr = Math.max(0, Math.min(255, Math.round(R * tone) + dr)), cg = Math.max(0, Math.min(255, Math.round(G * tone) + dg)), cb = Math.max(0, Math.min(255, Math.round(B * tone) + db));
    const x = tx * tw + gap / 2, y = ty * th + gap / 2, w = Math.max(1, tw - gap), h = Math.max(1, th - gap);
    // baza płytki: delikatny gradient (połysk glazury)
    const gr = ctx.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, 'rgb(' + Math.min(255, cr + 12) + ',' + Math.min(255, cg + 12) + ',' + Math.min(255, cb + 10) + ')');
    gr.addColorStop(0.5, 'rgb(' + cr + ',' + cg + ',' + cb + ')');
    gr.addColorStop(1, 'rgb(' + Math.max(0, cr - 10) + ',' + Math.max(0, cg - 10) + ',' + Math.max(0, cb - 8) + ')');
    ctx.fillStyle = gr;
    ctx.fillRect(x, y, w, h);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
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
    }
    // połysk glazury (ukośna smuga)
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.beginPath(); ctx.moveTo(x + w * 0.15, y); ctx.lineTo(x + w * 0.45, y); ctx.lineTo(x + w * 0.2, y + h); ctx.lineTo(x - w * 0.1, y + h); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (renderer && renderer.capabilities) tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

// Noc: po zachodzie słońca albo gdy słońce wyłączone przełącznikiem Dzień/Noc
function isNightNow() {
  const s = store.sun || {};
  return s.enabled === false || sunInfo(s).dayFactor < 0.28;
}

// Intensywnosc HDRI/srodowiska w pathtracerze: dzien pelny 6.0, zmierzch proporcjonalnie mniej, noc 0.8.
function raytraceEnvIntensity() {
  if (isNightNow()) return 0.8;
  const info = sunInfo(store.sun || {});
  const df = Math.max(0, Math.min(1, info.dayFactor));
  return 2.2 + 3.8 * df;
}

// Swiatlo dzienne z okien: dla kazdego otworu okiennego (zwyklego i dachowego) miekki SpotLight
// skierowany do wnetrza pomieszczenia. Intensywnosc zalezy od wysokosci slonca i orientacji okna,
// barwa miesza chlodne swiatlo nieba z cieplym sloncem. W trybie foto najwieksze okna rzucaja miekkie cienie.
function updateDaylight() {
  if (!scene) return;
  if (daylightGroup) { scene.remove(daylightGroup); daylightGroup = null; markShadowsDirty(); }
  if (!sunLight || iconMode || roomIconMode || !store.showRoom) return;
  if (isNightNow()) return;
  const s = store.sun || {};
  const info = sunInfo(s);
  if (s.enabled === false || info.altitude <= -0.02) return;
  if (!daylightDefs.length) return;
  const dayFactor = Math.max(0, Math.min(1, info.dayFactor));
  const room = store.room || {};
  const diag = Math.max(2500, Math.hypot(room.width || 0, room.depth || 0) + 1500);
  const hlen = Math.hypot(info.dir.x, info.dir.z);
  const skyCol = new THREE.Color(0xdbe8ff);
  const warmCol = new THREE.Color(info.color);
  const presLook = (!photoreal && !iconMode && !roomIconMode && !shareEnvTexture && store.workMode === 'presentation') || (vrMode && !iconMode && !roomIconMode);
  const g = new THREE.Group();
  g.name = 'daylight';
  const defs = daylightDefs.slice().sort((a, b) => (b.w * b.h) - (a.w * a.h)).slice(0, 8);
  defs.forEach((d, idx) => {
    const facing = hlen > 0.05 ? Math.max(0, (d.nx * info.dir.x + d.nz * info.dir.z) / hlen) : 0.5;
    const areaFactor = Math.max(0.35, Math.min(2.0, (d.w * d.h) / 1200000));
    const dayScale = 0.35 + 0.65 * dayFactor;
    const base = 2400000 * areaFactor * dayScale * (0.55 + 0.45 * facing) * ((vrMode || presLook) ? PRES_DAY.dayMul : (photoreal ? 1.0 : 0.85));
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
  });
  if (!g.children.length) return;
  daylightGroup = g;
  scene.add(g);
  markShadowsDirty();
}

// Aktualizuje słońce (kierunek geogr. + data + godzina) i przełącza na sztuczne światło nocą.
export function updateSun() {
  if (!sunLight) return;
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
  // VR (dzień): wygląd jak prezentacja — AgX, studio env, ciepłe słońce, mniej płaskiego wypełnienia.
  const vrDay = vrMode && !iconMode && !roomIconMode && !night;
  const presLook = vrDay || (!photoreal && !iconMode && !roomIconMode && !shareEnvTexture && store.workMode === 'presentation' && !night);
  if (presLook) sunLight.intensity = on ? info.intensity * PRES_DAY.sunMul : 0;
  // niebo za oknem: jasne w dzień, ciemne w nocy (we wszystkich trybach)
  if (scene.background && scene.background.isColor) {
    if (vrMode) scene.background.setHex(VR_BG);
    else if (night) scene.background.setHSL(0.62, 0.5, 0.05);
    else if (presLook) scene.background.setHex(PRES_DAY.bg);
    else scene.background.setHSL(0.58, 0.45, 0.25 + info.dayFactor * 0.4);
  }
  if (night) {
    // Noc w każdym trybie: prawie zero ambientu; źródłem światła są lampy (PointLight w miejscach lamp)
    if (hemiLight) { hemiLight.intensity = 0.008; hemiLight.color.setHex(0xffffff); hemiLight.groundColor.setHex(0x33333a); }
    if (ambientLight) { ambientLight.intensity = 0.002; ambientLight.color.setHex(0xffffff); }
    if (dirLight) { dirLight.intensity = 0.02; dirLight.color.setHex(0xffffff); }
    if (!photoreal && !iconMode) {
      scene.environment = shareEnvNight && shareEnvTexture ? shareEnvTexture : null;
      scene.environmentIntensity = shareEnvNight && shareEnvTexture ? shareEnvIntensity : 1.0;
      renderer.toneMapping = shareEnvNight && shareEnvTexture ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
      renderer.toneMappingExposure = shareEnvNight && shareEnvTexture ? 0.95 : 1.0;
    }
  } else if (presLook) {
    // Prezentacja (dzień): wygląd jak render Cycles — AgX, mniej płaskiego wypełnienia, ciepłe słońce, delikatne env.
    if (!presEnvTexture) { if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer); presEnvTexture = pmrem.fromScene(buildStudioEnv(PRES_DAY.env), 0.05).texture; }
    scene.environment = presEnvTexture;
    scene.environmentIntensity = 1.0; // r160 ignoruje tę własność — jasność jest w presEnvTexture (PRES_DAY.env)
    if (hemiLight) { hemiLight.intensity = PRES_DAY.hemi; hemiLight.color.setHex(0xfff2e2); hemiLight.groundColor.setHex(0x453d34); }
    if (ambientLight) { ambientLight.intensity = PRES_DAY.ambient; ambientLight.color.setHex(0xffead6); }
    if (dirLight) { dirLight.intensity = PRES_DAY.dir; dirLight.color.setHex(0xffedd8); }
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = PRES_DAY.exposure;
    if (presGradePass && !vrMode) presGradePass.enabled = true;
  } else {
    if (presGradePass) presGradePass.enabled = false;
    if (shareGradePass) shareGradePass.enabled = false;
    if (hemiLight) { hemiLight.intensity = info.dayFactor > 0.1 ? 0.9 : 0.7; hemiLight.color.setHex(0xffffff); hemiLight.groundColor.setHex(0x33333a); }
    if (ambientLight) { ambientLight.intensity = info.dayFactor > 0.1 ? 0.3 : 0.5; ambientLight.color.setHex(0xffffff); }
    if (dirLight) { dirLight.intensity = 1.6; dirLight.color.setHex(0xffffff); }
    if (!photoreal && !iconMode) {
      // edycja/konstrukcja/rzut: jaśniej i czytelniej, bazowy tonemapping
      scene.environment = null;
      scene.environmentIntensity = 1.0;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.toneMappingExposure = 1.0;
    }
  }
  // VR: wygląd jak w prezentacji (dzień) albo noc z lampami + delikatnym studiem (żeby nie było czarne).
  // Nie wchodzimy w blok trybu Foto (ACES/HDRI panora ma) — w goglach dawał przepalone biele i gubił tekstury.
  if (vrMode && !iconMode && !roomIconMode) {
    scene.fog = null;
    if (!presEnvTexture) { if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer); presEnvTexture = pmrem.fromScene(buildStudioEnv(PRES_DAY.env), 0.05).texture; }
    scene.environment = presEnvTexture;
    scene.environmentIntensity = 1.0;
    if (night) {
      // Noc w VR: lampy (updateNightLights) + delikatne studio i mały ambient — wnętrze czytelne, ale wieczorowe.
      if (hemiLight) { hemiLight.intensity = 0.06; hemiLight.color.setHex(0xfff2e2); hemiLight.groundColor.setHex(0x2a2520); }
      if (ambientLight) { ambientLight.intensity = 0.02; ambientLight.color.setHex(0xffead6); }
      if (dirLight) { dirLight.intensity = 0.12; dirLight.color.setHex(0xffedd8); }
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.toneMappingExposure = 0.95;
      if (scene.background && scene.background.isColor) scene.background.setHex(0x0b0e14);
    } else {
      // Dzień: wartości z gałęzi presLook (AgX, PRES_DAY, słońce z sunMul); tło zostaje VR_BG (bez panoramy HDRI).
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.toneMappingExposure = PRES_DAY.exposure;
      if (scene.background && scene.background.isColor) scene.background.setHex(VR_BG);
    }
    if (shareGradePass) shareGradePass.enabled = false;
  } else if (photoreal && !iconMode) {
    if (night) {
      if (shareEnvNight && shareEnvTexture) {
        // Noc z pipeline'u offline: nocny HDRI (lampy + ciemne niebo) zostaje jako scene.environment
        scene.environment = shareEnvTexture;
        scene.environmentIntensity = shareEnvIntensity;
        scene.background = new THREE.Color(0x070b12);
        if (dirLight) dirLight.intensity = 0.02;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = SHARE_NIGHT.exposure;
        if (presGradePass) presGradePass.enabled = false;
        setShareGrade(true, true);
      } else {
        scene.environment = null;
        scene.environmentIntensity = 0.02;
        scene.background = new THREE.Color(0x070b12);
        if (dirLight) dirLight.intensity = 0.02;
        renderer.toneMappingExposure = 1.05;
        if (shareGradePass) shareGradePass.enabled = false;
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
        else if (equirectTexture) scene.background = equirectTexture;
        if (dirLight) dirLight.intensity = 1.45;
        renderer.toneMappingExposure = 0.74;
        if (shareGradePass) shareGradePass.enabled = false;
      }
    }
  }
  if (raytrace && raytrace.setEnvIntensity) raytrace.setEnvIntensity(raytraceEnvIntensity());
  updateDaylight();
  updateNightLights();
  applyNightLampCut();
  raytrace.markDirty();
  markShadowsDirty();
  applyQuality();
}

// Globalna jasność lampek i świateł LED (0..LAMP_BRIGHTNESS_MAX, 1 = baza) — wspólny mnożnik dla wszystkich sztucznych
// źródeł światła (lampki, lampy sufitowe, listwy LED). Wartość trzymana w store.lampBrightness.
function lampFactor() {
  const v = store.lampBrightness;
  return (typeof v === 'number') ? Math.max(0, Math.min(store.LAMP_BRIGHTNESS_MAX, v)) : 1;
}
function lampIntensity(base) { return base * lampFactor(); }

// Ustawia globalną jasność lampek i natychmiast aktualizuje światła oraz (jeśli aktywny) ray tracing.
export function setLampBrightness(v) {
  if (typeof v === 'number') store.setLampBrightness(v);
  applyLampBrightness();
}

// Włącznik pojedynczej lampy (klik w lampę / przycisk w panelu właściwości): przełącza el.lightOn
// i odbudowuje scenę (emissive klosza + światło punktowe nocą). Stan zapisuje się w projekcie.
export function toggleLamp(elId) {
  const el = store.getEl(elId);
  if (!el || !isLampElement(el)) return false;
  el.lightOn = el.lightOn === false;
  buildScene();
  updateNightLights();
  if (store.hooks && typeof store.hooks.refreshProps === 'function') { try { store.hooks.refreshProps(); } catch (e) {} }
  if (store.hooks && typeof store.hooks.draftSoon === 'function') { try { store.hooks.draftSoon(); } catch (e) {} }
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

function applyLampBrightness() {
  if (!scene) return;
  const f = lampFactor();
  const night = isNightNow();
  scene.traverse((o) => {
    if (o.isLight && o.userData.isLampLight && typeof o.userData.lampBaseIntensity === 'number') {
      const lel = o.userData.lampElId ? store.getEl(o.userData.lampElId) : null;
      o.intensity = o.userData.lampBaseIntensity * ((lel && lel.lightOn === false) ? 0 : f);
    }
    if (o.isLight && o.userData.isCeilingLight && typeof o.userData.ceilingBaseIntensity === 'number') {
      const c = ceilingLightConfig();
      o.intensity = o.userData.ceilingBaseIntensity * c.factor * f;
    }
    if (o.isMesh && o.userData.isScreenMesh) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (night) {
        mats.forEach((m) => { if (m && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = SCREEN_NIGHT_EMISSIVE_INTENSITY * f; });
      } else {
        const base = (typeof o.userData.screenBaseIntensity === 'number') ? o.userData.screenBaseIntensity : 1;
        mats.forEach((m) => { if (m && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = base * (f > 0 ? 1 : 0); });
      }
      return;
    }
    if (o.isMesh && o.userData.isLampMesh && typeof o.userData.lampBaseEmissive === 'number') {
      const el = store.getEl(o.userData.elId);
      const off = !!(el && el.lightOn === false);
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { if (m && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = o.userData.lampBaseEmissive * (off ? 0 : f); });
    }
    if (o.isMesh && o.userData.isCeilingLightMesh) {
      const c = ceilingLightConfig();
      const intensity = (night ? CEILING_EMISSIVE_NIGHT : CEILING_EMISSIVE_DAY) * c.factor * f;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { if (m && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = intensity; });
    }
  });
  applyNightLampCut();
  raytrace.markDirty();
}

// Noc + jasnosc lampek 0%: gasimy resztki nocnego wypelnienia (hemi/ambient/dir), zeby zostaly tylko zarysy.
// Zapisuje wartosci ustawione przez updateSun i przywraca je, gdy jasnosc wroci powyzej zera.
let lampCutApplied = false;
let lampCutSaved = null;
function applyNightLampCut() {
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
function updateScreenGlow(night) {
  if (!scene) return;
  const f = lampFactor();
  scene.traverse((o) => {
    if (!o.isMesh || !o.userData.isScreenMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (night) {
      o.userData.isLampMesh = true;
      o.userData.lampBaseEmissive = SCREEN_NIGHT_EMISSIVE_INTENSITY;
      mats.forEach((m) => {
        if (!m) return;
        if (m.emissive && m.emissive.setHex) m.emissive.setHex(SCREEN_NIGHT_EMISSIVE);
        if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = o.userData.lampBaseEmissive * f;
      });
    } else {
      o.userData.isLampMesh = false;
      delete o.userData.lampBaseEmissive;
      mats.forEach((m) => {
        if (!m) return;
        if (m.emissive && m.emissive.setHex) m.emissive.setHex(typeof o.userData.screenBaseEmissive === 'number' ? o.userData.screenBaseEmissive : 0x000000);
        if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = (typeof o.userData.screenBaseIntensity === 'number' ? o.userData.screenBaseIntensity : 1) * (f > 0 ? 1 : 0);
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
  scene.traverse((o) => {
    if (!o.isMesh || !o.userData.isCeilingLightMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => { if (m && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = intensity; });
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
export function updateNightLights() {
  if (nightLightsGroup) { scene.remove(nightLightsGroup); nightLightsGroup = null; markShadowsDirty(); }
  const s = store.sun || {};
  const info = sunInfo(s);
  const night = s.enabled === false || info.dayFactor < 0.28;
  updateScreenGlow(night);
  applyCeilingLightGlow(night);
  if (!night) return;
  const g = new THREE.Group();
  const LAMP_DY = { 'lampka.glb': 280, 'lampa-sufitowa.glb': -160 };
  const LAMP_PROC_DY = { 'ceiling-plafond': -0.62, 'ceiling-chandelier': -0.42, 'ceiling-pendant': -0.86 };
  let anyLamp = false;
  store.state.elements.forEach((el) => {
    let dy = null;
    if (el.type === 'model' && el.model && LAMP_DY[el.model] != null) dy = LAMP_DY[el.model];
    else if (el.type === 'appliance' && LAMP_PROC_DY[el.appliance] != null) dy = LAMP_PROC_DY[el.appliance] * (el.height || 400);
    if (dy == null) return;
    anyLamp = true;
    if (el.lightOn === false) return; // zgaszona lampa nie emituje światła
    const isPhoto = photoreal && !iconMode;
    // Świat jest w milimetrach — natężenie światła punktowego skaluje się z d² (1,5 m = 1500 jedn.)
    const lampBase = isPhoto ? 3200000 : 2600000;
    const pl = new THREE.PointLight(0xffc98f, lampIntensity(lampBase), 4200, 2);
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
  });
  // Oświetlenie sufitowe LED (cove/halo): miękkie światła punktowe wzdłuż taśm (tylko nocą).
  // Gdy włączone i nie ma lampek, zastępuje domyślne światło pod sufitem — wnętrze oświetla wtedy sama poświata cove.
  const clCfg = ceilingLightConfig();
  const clStrips = (clCfg.enabled && store.showRoom && store.room)
    ? ceilingLightStrips(store.room, clCfg, { slope: store.slope || 0 })
    : [];
  const ceilingOn = clStrips.length > 0 && clCfg.factor > 0;
  if (clStrips.length) {
    const pts = ceilingLightPoints(store.room, clCfg, { slope: store.slope || 0 });
    const isPhoto = photoreal && !iconMode;
    const base = isPhoto ? CEILING_LIGHT_BASE_PHOTO : CEILING_LIGHT_BASE;
    const col = ceilingLightColor(clCfg.color).hex;
    pts.forEach((p) => {
      const pl = new THREE.PointLight(col, base * clCfg.factor * lampFactor(), CEILING_LIGHT_RANGE, 2);
      pl.position.set(p.x, p.y, p.z);
      pl.userData.isCeilingLight = true;
      pl.userData.ceilingBaseIntensity = base;
      g.add(pl);
    });
  }
  if (!anyLamp && !ceilingOn) {
    // brak lamp — jedno łagodne światło pod sufitem, żeby dało się ocenić wnętrze nocą
    const r = store.room || {};
    const isPhoto = photoreal && !iconMode;
    const lampBase = isPhoto ? 4500000 : 4000000;
    const pl = new THREE.PointLight(0xffc98f, lampIntensity(lampBase), 5000, 2);
    pl.position.set(0, Math.max(1800, (r.height || 2500) * 0.82), 0);
    pl.castShadow = true;
    pl.shadow.mapSize.set(512, 512);
    pl.shadow.camera.near = 120;
    pl.shadow.camera.far = 5000;
    pl.shadow.bias = -0.004;
    pl.userData.isLampLight = true;
    pl.userData.lampBaseIntensity = lampBase;
    g.add(pl);
  }
  // Ekrany monitorów/telewizorów: delikatne chłodne światło przed ekranem (sterowane tym samym suwakiem).
  if (scene) {
    const isPhoto = photoreal && !iconMode;
    const screenBase = isPhoto ? SCREEN_LIGHT_BASE_PHOTO : SCREEN_LIGHT_BASE;
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh || !o.userData.isScreenMesh) return;
      let visible = true;
      for (let p = o; p; p = p.parent) { if (p.visible === false) { visible = false; break; } }
      if (!visible) return;
      const pos = new THREE.Vector3();
      o.getWorldPosition(pos);
      const n = o.userData.screenNormal;
      const normal = (n && n.isVector3 ? n.clone() : new THREE.Vector3((n && n.x) || 0, (n && n.y) || 0, (n && n.z) || 1)).transformDirection(o.matrixWorld).normalize();
      pos.addScaledVector(normal, o.userData.screenOffset || 170);
      const pl = new THREE.PointLight(SCREEN_LIGHT_COLOR, lampIntensity(screenBase), SCREEN_LIGHT_RANGE, 2);
      pl.position.copy(pos);
      pl.userData.isLampLight = true;
      pl.userData.lampBaseIntensity = screenBase;
      g.add(pl);
    });
  }
  nightLightsGroup = g;
  scene.add(g);
  markShadowsDirty();
}

export function updateRoom() {
  markShadowsDirty();
  if (roomGroup) { scene.remove(roomGroup); roomGroup = null; }
  wallMeshes = [];
  openingPivots.clear();
  openingMeshes.length = 0;
  daylightDefs = [];
  if (daylightGroup) { scene.remove(daylightGroup); daylightGroup = null; }
  if (rayFillLight) rayFillLight.intensity = 0;
  if (!store.showRoom || !store.room) { if (store.state && store.state.elements) updateNightLights(); return; }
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

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMaterial(w, d));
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
    const top = Math.min(Math.max(0, Number(bandRaw.height) || 0), hh);
    const bottom = Math.max(0, Math.min(top, Number(bandRaw.bottom) || 0));
    if (top - bottom < 0.5) return null;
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
  const bandTileTex = bandSpec ? makeWallTileTexture(bandSpec) : null;
  const tilePeriodW = bandSpec ? bandSpec.periodW : 1200;
  const tilePeriodH = bandSpec ? bandSpec.periodH : 1200;
  const bandMaterialFor = (uLen, vLen) => {
    const tex = bandTileTex.clone();
    tex.needsUpdate = true;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(Math.max(0.25, (uLen || 1000) / tilePeriodW), Math.max(0.25, (vLen || 1000) / tilePeriodH));
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.0, side: THREE.DoubleSide, ...wallSurfaceMaterialOptions() });
  };
  const bandShapeMat = () => {
    const tex = bandTileTex.clone();
    tex.needsUpdate = true;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1 / tilePeriodW, 1 / tilePeriodH); // ShapeGeometry: UV w mm
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.0, side: THREE.DoubleSide, ...wallSurfaceMaterialOptions() });
  };
  const th = 20;
  const mkWall = (w2, h2, d2, x, y, z, nx, ny, nz, mat) => {
    const useMat = (mat === bandMat) ? bandMaterialFor(Math.max(w2, d2), h2) : (mat || wallMat);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2), useMat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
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
  const roofGlassMat = new THREE.MeshStandardMaterial({ color: 0xbfe0ea, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.45, depthWrite: false });
  const roofFrameMat = new THREE.MeshStandardMaterial({ color: 0x6b5b45, roughness: 0.5, metalness: 0.2 });
  const mkSlopedCeiling = (L, angle, cx, cy) => {
    const roofs = (store.openings || []).filter((o) => o.type === 'roof');
    if (!roofs.length) {
      const ceil = new THREE.Mesh(new THREE.BoxGeometry(L, th, d), wallMat);
      ceil.position.set(cx, cy, 0);
      ceil.rotation.z = -angle;
      ceil.receiveShadow = true;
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
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xbfe0ea, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.55, depthWrite: false });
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
      pivot.userData.wallNormal = wallN;
      wallMeshes.push(pivot);
      if (alongX) pivot.position.set(cx - doorW / 2, 0, cz + iz * 17);
      else pivot.position.set(cx + ix * 17, 0, cz - doorW / 2);
      if (isGarage && alongX) {
        // Brama segmentowa: 5 paneli na zawiasach — przy otwieraniu jadą do góry i układają się poziomo pod sufitem
        const gapM = new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 0.7 });
        const N = 5, ph = doorH / N;
        const panels = [];
        for (let j = 0; j < N; j++) {
          const pm = new THREE.Mesh(new THREE.BoxGeometry(doorW - 8, ph - 6, 46), doorMat);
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
        pivot.add(leaf);
        if (!isGarage) {
          // klamka (lever) z dwóch stron skrzydła, przy krawędzi przeciwnej do zawiasu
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
      const winFrameMat = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.45, metalness: 0.05 });
      const winMetalMat = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.8, roughness: 0.3 });
      const wg = new THREE.Group(); // lokalny układ okna: X wzdłuż ściany, Y w górę, +Z do wnętrza
      if (alongX) { wg.position.set(cx, sillY, cz + iz * 15); wg.rotation.y = iz > 0 ? 0 : Math.PI; }
      else { wg.position.set(cx + ix * 15, sillY, cz); wg.rotation.y = ix > 0 ? Math.PI / 2 : -Math.PI / 2; }
      wg.userData.wallNormal = wallN;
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

  // Oświetlenie sufitowe LED (cove/halo): cienkie świecące taśmy tuż pod sufitem (emissive; światło punktowe nocą).
  if (store.ceilingLight && store.ceilingLight.enabled) {
    const clCfg = normalizeCeilingLight(store.ceilingLight);
    const clStrips = ceilingLightStrips(store.room, clCfg, { slope: store.slope || 0 });
    if (clStrips.length) {
      const clHex = ceilingLightColor(clCfg.color).hex;
      const clGroup = new THREE.Group();
      clGroup.name = 'ceilingLight';
      clGroup.userData.isCeilingLightGroup = true;
      clStrips.forEach((s) => {
        const geo = s.alongX
          ? new THREE.BoxGeometry(s.len, s.height, s.width)
          : new THREE.BoxGeometry(s.width, s.height, s.len);
        const mat = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.35, metalness: 0.0, emissive: clHex, emissiveIntensity: CEILING_EMISSIVE_DAY });
        const m = new THREE.Mesh(geo, mat);
        m.name = 'ceilingLed-' + s.id;
        m.position.set(s.x, s.y, s.z);
        m.userData.isCeilingLightMesh = true;
        m.userData.ceilingLightStrip = s.id;
        m.userData.ceilingLightVariant = s.variant;
        m.castShadow = false;
        m.receiveShadow = false;
        clGroup.add(m);
      });
      roomGroup.add(clGroup);
    }
  }

  scene.add(roomGroup);
  updateRoomVisibility();
  updateGridVisibility();
  updateDaylight();
  if (store.state && store.state.elements) updateNightLights(); // taśmy: emissive wg dnia/nocy + światła punktowe nocą
}

function rebuildRoomSketch() {
  if (roomSketch) { scene.remove(roomSketch); roomSketch = null; }
  const r = store.room || {};
  const w = r.width || 0, hh0 = r.height || 0, d = r.depth || 0;
  if (w <= 0 || d <= 0) return;
  const h = hh0 > 0 ? hh0 : 2400;
  const g = new THREE.Group();
  // obrys bryły pomieszczenia (szkic — cienkie linie)
  const box = new THREE.BoxGeometry(w, h, d);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0x77828f, transparent: true, opacity: 0.7 }));
  edges.position.y = h / 2;
  g.add(edges);
  // siatka podłogi: 10 cm (minor) i 1 m (major)
  const minorPos = [], majorPos = [];
  const push = (arr, x1, z1, x2, z2) => arr.push(x1, 2, z1, x2, 2, z2);
  for (let x = -w / 2; x <= w / 2 + 0.5; x += 100) {
    const major = Math.abs((((x % 1000) + 1000) % 1000)) < 0.5;
    push(major ? majorPos : minorPos, x, -d / 2, x, d / 2);
  }
  for (let z = -d / 2; z <= d / 2 + 0.5; z += 100) {
    const major = Math.abs((((z % 1000) + 1000) % 1000)) < 0.5;
    push(major ? majorPos : minorPos, -w / 2, z, w / 2, z);
  }
  const mkLines = (arr, color, opacity) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  };
  g.add(mkLines(minorPos, 0x8a94a2, 0.22));
  g.add(mkLines(majorPos, 0xbac3cd, 0.6));
  // ściany działowe z planu (Parter / mieszkanie) — widoczne w szkicu trybu Konstrukcja
  const sketchWallMat = new THREE.MeshBasicMaterial({ color: 0xc6cdd6, transparent: true, opacity: 0.42, depthWrite: false });
  (store.planWalls || []).forEach((pw) => {
    const dx = pw.x2 - pw.x1, dz = pw.z2 - pw.z1;
    const len = Math.hypot(dx, dz);
    if (len < 1) return;
    const wallT = pw.t || 120;
    const wallHh = pw.h || h;
    const lintelY0 = pw.lintel ? Math.min(pw.y0 || 2050, wallHh - 10) : 0;
    const segH = Math.max(10, wallHh - lintelY0);
    const wm = new THREE.Mesh(new THREE.BoxGeometry(len, segH, wallT), sketchWallMat);
    wm.position.set((pw.x1 + pw.x2) / 2, lintelY0 + segH / 2, (pw.z1 + pw.z2) / 2);
    wm.rotation.y = -Math.atan2(dz, dx);
    g.add(wm);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(wm.geometry), new THREE.LineBasicMaterial({ color: 0x7c8794, transparent: true, opacity: 0.85 }));
    edge.position.copy(wm.position); edge.rotation.copy(wm.rotation);
    g.add(edge);
  });
  // otwory (okna/drzwi) — kolorowe znaczniki na krawędzi podłogi
  (store.openings || []).forEach((o) => {
    if (o.type === 'roof') return;
    const len = o.w || (o.type === 'garage' ? 2600 : (o.type === 'window' ? windowDims(o).w : 900));
    const c = ((o.pos || 0.5) - 0.5);
    const alongX = (o.wall === 'front' || o.wall === 'back');
    const col = o.type === 'window' ? 0x3f8fd0 : 0xb37333;
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 });
    const mesh = alongX ? new THREE.Mesh(new THREE.BoxGeometry(len, 24, 8), mat) : new THREE.Mesh(new THREE.BoxGeometry(8, 24, len), mat);
    if (alongX) mesh.position.set(c * w, 12, o.wall === 'front' ? d / 2 : -d / 2);
    else mesh.position.set(o.wall === 'left' ? -w / 2 : w / 2, 12, c * d);
    g.add(mesh);
  });
  roomSketch = g;
  scene.add(g);
}

export function updateRoomVisibility(camPos) {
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
    if (m.userData.isSlope) { setVis(m, true); return; } // połać skosu nie jest ukrywana jak ściana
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

function solidBox(ids) {
  // Obrys bryły mebla z podanych elementów (bez okuć): tylko płyty/drzwi/szuflady/ramy.
  let box = null;
  (ids || []).forEach((id) => {
    const mel = store.getEl(id);
    if (!mel) return;
    if (['panel', 'door', 'drawer', 'frame'].indexOf(mel.type) < 0) return;
    const g = elementGroups.get(id);
    if (!g) return;
    let b;
    if (mel.type === 'door') {
      b = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(mel.transform.x, mel.transform.y, mel.transform.z), new THREE.Vector3(mel.width, mel.height, mel.thickness));
    } else {
      b = new THREE.Box3().setFromObject(g);
    }
    box = box ? box.union(b) : b;
  });
  return box;
}

// Wymiary mebli widoczne tylko w trybie Ustawianie i w rzutach (izo/góra/przód/bok) — nie w perspektywie.
function furnitureDimsVisible() {
  if (!store.showFurnitureDims || store.workMode !== 'furniture') return false;
  return ['iso', 'top', 'front', 'side'].indexOf(activeView) >= 0;
}

export function updateDimensions() {
  if (dimensionGroup) { scene.remove(dimensionGroup); dimensionGroup = null; }
  const root = new THREE.Group();
  let any = false;
  if (store.selectedId) {
    const el = store.getEl(store.selectedId);
    if (el) {
      const ids = (el.groupId && store.pickedGroup) ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [store.selectedId];
      const box = solidBox(ids);
      if (box) { root.add(buildDimensionGroup(box)); any = true; }
    }
  }
  // Opcja „Wymiary mebli" (Ustawianie): obrys + wymiary każdego mebla w rzutach
  if (furnitureDimsVisible()) {
    const rdim = buildRoomDims(activeView);
    if (rdim) { root.add(rdim); any = true; }
    const seen = new Set();
    (store.state.groups || []).forEach((gi) => {
      const ids = (gi.memberIds && gi.memberIds.length) ? gi.memberIds : store.state.elements.filter((x) => x.groupId === gi.id).map((x) => x.id);
      if (!ids || !ids.length) return;
      const box = solidBox(ids);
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

function makeTextSprite(text, color, k) {
  // Czytelny wymiar: wysokiej rozdzielczości tekst; wysokość w mm zależna od wielkości obiektu (k = 0.4..1).
  const str = String(text == null ? '' : text);
  const fontPx = 96, padX = 30, padY = 18;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = 'bold ' + fontPx + 'px Arial, sans-serif';
  const tw = Math.ceil(probe.measureText(str).width) || 120;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(64, tw + padX * 2);
  canvas.height = fontPx + padY * 2;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = (typeof color === 'number') ? ('#' + color.toString(16).padStart(6, '0')) : color;
  ctx.font = 'bold ' + fontPx + 'px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, canvas.width / 2, canvas.height / 2 + 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
  const hMm = 78 * (k == null ? 1 : k); // wysokość napisu w mm (mniejsza dla drobnych elementów, max 78 mm)
  sprite.scale.set(hMm * (canvas.width / canvas.height), hMm, 1);
  sprite.renderOrder = 1001;
  return sprite;
}

function dimensionLine(p1, p2, label, labelPos, k, colorOverride) {
  const g = new THREE.Group();
  const color = colorOverride == null ? 0xff4444 : colorOverride;
  const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
  const len = p1.distanceTo(p2);
  const head = Math.min(40, len * 0.4);
  const bodyStart = p1.clone().addScaledVector(dir, head);
  const bodyEnd = p2.clone().addScaledVector(dir, -head);
  const lineMat = new THREE.LineBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true });
  const body = new THREE.Line(new THREE.BufferGeometry().setFromPoints([bodyStart, bodyEnd]), lineMat);
  body.renderOrder = 1000;
  g.add(body);
  const noDepth = (obj) => {
    obj.traverse((o) => {
      o.renderOrder = 1000;
      if (o.material) { o.material.depthTest = false; o.material.depthWrite = false; o.material.transparent = true; }
    });
    return obj;
  };
  g.add(noDepth(new THREE.ArrowHelper(dir.clone().negate(), p1.clone().addScaledVector(dir, head), head, color, head, head * 0.5)));
  g.add(noDepth(new THREE.ArrowHelper(dir, p2.clone().addScaledVector(dir, -head), head, color, head, head * 0.5)));
  const sprite = makeTextSprite(label, color, k);
  sprite.position.copy(labelPos);
  g.add(sprite);
  return g;
}

function buildDimensionGroup(box) {
  const g = new THREE.Group();
  const min = box.min, max = box.max;
  const cx = (min.x + max.x) / 2, cy = (min.y + max.y) / 2, cz = (min.z + max.z) / 2;
  const off = 70;
  // skala napisów: czytelne w skali pokoju (78 mm × k, k = 1.0..2.2)
  const maxD = Math.max(max.x - min.x, max.y - min.y, max.z - min.z, 1);
  const k = Math.max(1.0, Math.min(2.2, maxD / 800));
  g.add(dimensionLine(new THREE.Vector3(min.x, min.y - off, cz), new THREE.Vector3(max.x, min.y - off, cz), Math.round(max.x - min.x) + ' mm', new THREE.Vector3(cx, min.y - off - 45, cz), k));
  g.add(dimensionLine(new THREE.Vector3(max.x + off, min.y, cz), new THREE.Vector3(max.x + off, max.y, cz), Math.round(max.y - min.y) + ' mm', new THREE.Vector3(max.x + off + 55, cy, cz), k));
  g.add(dimensionLine(new THREE.Vector3(min.x - off, cy, min.z), new THREE.Vector3(min.x - off, cy, max.z), Math.round(max.z - min.z) + ' mm', new THREE.Vector3(min.x - off - 55, cy, cz), k));
  // zawsze rysowane przed obiektem (od strony kamery), niezależnie od głębokości
  g.traverse((o) => { o.renderOrder = 1000; o.frustumCulled = false; });
  g.renderOrder = 1000;
  return g;
}

// Wymiary wszystkich mebli w rzucie — dobór osi zależny od widoku (góra: X+Z, przód: X+Y, bok: Z+Y, izo: X+Y+Z).
function buildRoomDims(view) {
  const r = store.room || {};
  const w = r.width || 0, d = r.depth || 0, h = r.height || 2500;
  if (w <= 0 || d <= 0) return null;
  const g = new THREE.Group();
  const COL = 0x0d47a1;
  const k = 2.0;
  const y0 = 5;
  const t = (v) => String(Math.round(v));
  if (view === 'top' || view === 'iso') {
    g.add(dimensionLine(new THREE.Vector3(-w / 2, y0, -d / 2 - 220), new THREE.Vector3(w / 2, y0, -d / 2 - 220), t(w), new THREE.Vector3(0, y0, -d / 2 - 270), k, COL));
    g.add(dimensionLine(new THREE.Vector3(-w / 2 - 220, y0, -d / 2), new THREE.Vector3(-w / 2 - 220, y0, d / 2), t(d), new THREE.Vector3(-w / 2 - 270, y0, 0), k, COL));
  }
  if (view === 'front' || view === 'iso') {
    g.add(dimensionLine(new THREE.Vector3(-w / 2, y0, d / 2 + 220), new THREE.Vector3(w / 2, y0, d / 2 + 220), t(w), new THREE.Vector3(0, y0, d / 2 + 270), k, COL));
  }
  if (view === 'side' || view === 'iso') {
    g.add(dimensionLine(new THREE.Vector3(w / 2 + 260, y0, d / 2), new THREE.Vector3(w / 2 + 260, y0, -d / 2), t(d), new THREE.Vector3(w / 2 + 310, y0, 0), k, COL));
  }
  if (view !== 'top') {
    g.add(dimensionLine(new THREE.Vector3(-w / 2 - 260, 0, d / 2 + 220), new THREE.Vector3(-w / 2 - 260, h, d / 2 + 220), t(h), new THREE.Vector3(-w / 2 - 310, h / 2, d / 2 + 220), k, COL));
  }
  g.traverse((o) => { o.renderOrder = 1000; o.frustumCulled = false; });
  g.renderOrder = 1000;
  return g;
}

function buildFurnitureDims(box, view) {
  const g = new THREE.Group();
  const min = box.min, max = box.max;
  const cx = (min.x + max.x) / 2, cy = (min.y + max.y) / 2, cz = (min.z + max.z) / 2;
  const w = max.x - min.x, h = max.y - min.y, d = max.z - min.z;
  const off = 55;
  const maxD = Math.max(w, h, d, 1);
  const k = Math.max(1.0, Math.min(2.0, maxD / 700)); // czytelne napisy w skali pomieszczenia
  const t = (v) => String(Math.round(v));
  const COL = 0x1558b0;
  const add = (p1, p2, label, lp) => g.add(dimensionLine(p1, p2, label, lp, k, COL));
  if (view === 'iso') {
    add(new THREE.Vector3(min.x, min.y - off, cz), new THREE.Vector3(max.x, min.y - off, cz), t(w), new THREE.Vector3(cx, min.y - off - 40, cz));
    add(new THREE.Vector3(max.x + off, min.y, cz), new THREE.Vector3(max.x + off, max.y, cz), t(h), new THREE.Vector3(max.x + off + 50, cy, cz));
    add(new THREE.Vector3(min.x - off, cy, min.z), new THREE.Vector3(min.x - off, cy, max.z), t(d), new THREE.Vector3(min.x - off - 50, cy, cz));
  } else if (view === 'top') {
    // widok z góry: szerokość (X) i głębokość (Z)
    add(new THREE.Vector3(min.x, max.y, max.z + off), new THREE.Vector3(max.x, max.y, max.z + off), t(w), new THREE.Vector3(cx, max.y, max.z + off + 45));
    add(new THREE.Vector3(max.x + off, max.y, min.z), new THREE.Vector3(max.x + off, max.y, max.z), t(d), new THREE.Vector3(max.x + off + 50, max.y, cz));
  } else if (view === 'front') {
    // widok z przodu: szerokość (X) i wysokość (Y)
    add(new THREE.Vector3(min.x, min.y - off, max.z + off), new THREE.Vector3(max.x, min.y - off, max.z + off), t(w), new THREE.Vector3(cx, min.y - off - 40, max.z + off));
    add(new THREE.Vector3(max.x + off, min.y, max.z + off), new THREE.Vector3(max.x + off, max.y, max.z + off), t(h), new THREE.Vector3(max.x + off + 50, cy, max.z + off));
  } else {
    // widok z boku: głębokość (Z) i wysokość (Y)
    add(new THREE.Vector3(max.x + off, min.y - off, min.z), new THREE.Vector3(max.x + off, min.y - off, max.z), t(d), new THREE.Vector3(max.x + off, min.y - off - 40, cz));
    add(new THREE.Vector3(max.x + off, min.y, max.z + off), new THREE.Vector3(max.x + off, max.y, max.z + off), t(h), new THREE.Vector3(max.x + off + 50, cy, max.z + off));
  }
  g.traverse((o) => { o.renderOrder = 1000; o.frustumCulled = false; });
  g.renderOrder = 1000;
  return g;
}

let hoveredElId = null;
// Kamera blizej wskazanego elementu (klik w blad DRC itp.)
export function focusElement(id) {
  const g = elementGroups.get(id);
  if (!g) return;
  const box = new THREE.Box3().setFromObject(g);
  if (box.isEmpty()) return;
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
}

export function setHoverElement(id) {
  if (hoveredElId === id) return;
  hoveredElId = id || null;
  applyHighlight();
}

export function applyHighlight() {
  elementGroups.forEach((g) => {
    g.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) o.material.emissive.setHex(0x000000); });
  });
  if (store.workMode === 'presentation') return; // prezentacja bez podświetlania na niebiesko
  // delikatne podświetlenie calego mebla pod kursorem (tryb Ustawianie)
  if (hoveredElId && store.workMode === 'furniture') {
    const hel = store.getEl(hoveredElId);
    if (hel) {
      const hids = (hel.groupId && store.pickedGroup) ? store.state.elements.filter((x) => x.groupId === hel.groupId).map((x) => x.id) : [hoveredElId];
      hids.forEach((hid) => {
        const hg = elementGroups.get(hid);
        if (hg) hg.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) o.material.emissive.setHex(0x1f4f86); });
      });
    }
  }
  const ids = new Set(store.multiSelect || []);
  if (store.selectedId) ids.add(store.selectedId);
  ids.forEach((mid) => {
    const el = store.getEl(mid);
    if (!el) return;
    const strong = mid === store.selectedId;
    const targets = (el.groupId && store.pickedGroup) ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [mid];
    targets.forEach((tid) => {
      const g = elementGroups.get(tid);
      if (g) g.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) o.material.emissive.setHex(strong ? 0x3b82f6 : 0x2563eb); });
    });
  });
}

export function setSelected(id) {
  store.setSelectedId(id);
  applyHighlight();
  updateConnectionVisibility();
  updateDimensions();
  updateHandles();
  store.hooks.refreshProps();
}
