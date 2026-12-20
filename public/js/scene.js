import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BwShader } from './bw.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as store from './store.js';
import { materialFor, preloadKrono } from './materials.js';
import { buildHinge } from './hinge.js';
import { drawerDims } from './drawer-systems.js';
import * as raytrace from './raytrace.js';
import { sunInfo } from './sun.js';
import { cutPanelGeometry, polyPanelGeometry, cutoutPanelGeometry, panelHolesGeometry, addEdgeBands } from './scene-geometry.js';
import { connMaterial, collisionMaterial, lightMaterial, iconOutlineMaterial, runnerMaterial } from './scene-materials.js';
import { addKlamka, makeHandleGroup, addHandleTo } from './scene-handles.js';
import { connectorSpec, isConnType } from './connectors.js';
import { windowDims } from './window-types.js';
import { garagePanelPose } from './garage-door.js';
import { liftPose } from './lift-pose.js';
export { panelHolesGeometry };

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
let lastRtStatusText = '';
let rtBadgeShown = false; // czy w biezacym uruchomieniu ray tracingu pokazano juz plakietke (po pierwszej probce)
let rtCompiledMarked = false; // czy zapisano juz flage stolarz_rt_compiled w localStorage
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

export function initThree() {
  preloadKrono();
  renderer = new THREE.WebGLRenderer({ canvas: store.$('canvas'), antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  ssaoPass = new SSAOPass(scene, camera, store.$('viewport-wrap').clientWidth, store.$('viewport-wrap').clientHeight);
  // AO (kontaktowe cienie w narożnikach/meandrach) w jednostkach mm sceny
  ssaoPass.kernelRadius = 50;
  ssaoPass.minDistance = 1;
  ssaoPass.maxDistance = 150;
  ssaoPass.enabled = false;
  composer.addPass(ssaoPass);
  composer.addPass(new OutputPass());
  bwPass = new ShaderPass(BwShader);
  bwPass.enabled = false;
  composer.addPass(bwPass);
  composer.setSize(store.$('viewport-wrap').clientWidth, store.$('viewport-wrap').clientHeight);
  setPhotoreal(false);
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    updateSize();
    if (gridHelper) gridHelper.visible = true;
    if (axesGroup) axesGroup.visible = true;
  }
  return r;
}
export function stopRaytrace() {
  raytrace.stop();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
  const w = store.$('viewport-wrap').clientWidth;
  const h = store.$('viewport-wrap').clientHeight;
  renderer.setSize(w, h, false);
  if (composer) composer.setSize(w, h);
  if (ssaoPass) ssaoPass.setSize(w, h);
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
}

let photoreal = true;
let pmrem = null;
let envTexture = null;
let hdrTexture = null;
let hdrTried = false;
let hdrLoading = false;
let equirectTexture = null;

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

export function setIconMode(v) {
  iconMode = !!v;
  if (iconMode) {
    hdrTried = true; // bez HDRI w trybie ikon
    if (scene) scene.background = new THREE.Color(0x5b6778);
  }
}

function buildStudioEnv() {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x9fc4e0);
  const add = (color, w, h, x, y, z, intensity) => {
    const c = new THREE.Color(color).multiplyScalar(intensity || 1);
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
  if (hdrTried || hdrLoading) return;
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
      if (photoreal && !iconMode && !roomIconMode) scene.environment = hdrTexture;
      if (!iconMode && photoreal && !roomIconMode) scene.background = equirectTexture; // sceneria widoczna w trybie foto/raytrace; w normalnym ciemne tło
    }, undefined, () => attempt(i + 1));
  };
  attempt(0);
}

export function setPhotoreal(v) {
  photoreal = !!v;
  if (photoreal) {
    if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
    if (!envTexture) envTexture = pmrem.fromScene(buildStudioEnv(), 0.05).texture;
    if (iconMode) {
      // Ikony: jednolite, czyste tło studyjne bez HDRI (bez „ulicy” za meblem)
      scene.environment = envTexture;
      scene.environmentIntensity = 0.85;
      scene.background = new THREE.Color(0x5b6778);
    } else {
      const night = isNightNow();
      if (night) {
        // Noc: bez HDRI/studia — wnętrze oświetlają tylko lampy
        scene.environment = null;
        scene.environmentIntensity = 0.02;
        scene.background = new THREE.Color(0x070b12);
      } else {
        scene.environment = hdrTexture || envTexture;
        scene.environmentIntensity = hdrTexture ? 0.44 : 0.38;
        if (!hdrTexture && !roomIconMode) loadStudioHDR();
        scene.background = roomIconMode ? new THREE.Color(0xaecde5) : (equirectTexture || new THREE.Color(0xb8bdc2));
      }
      scene.fog = null;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = night ? 1.05 : 0.74;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio * 1.5, 2));
      if (hemiLight) hemiLight.intensity = night ? 0.008 : 0.1;
      if (dirLight) dirLight.intensity = night ? 0.02 : 1.45;
      if (ssaoPass) ssaoPass.enabled = true;
    }
  } else {
    scene.environment = null;
    scene.environmentIntensity = 1.0;
    const night = isNightNow();
    scene.background = night ? new THREE.Color(0x070b12) : new THREE.Color(0x17181c);
    scene.fog = night ? null : new THREE.Fog(0x17181c, 4000, 12000);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    if (hemiLight) hemiLight.intensity = night ? 0.008 : 0.9;
    if (dirLight) dirLight.intensity = night ? 0.02 : 1.6;
    if (ssaoPass) ssaoPass.enabled = false;
  }
  if (!iconMode) updateNightLights();
  updateGridVisibility();
  updateSize();
}

export function updateGridVisibility() {
  if (!gridHelper) return;
  const roomRendered = !!(store.showRoom && store.room && store.room.width > 0 && store.room.depth > 0);
  gridHelper.visible = !photoreal && !roomRendered;
}

import { applianceGroup, applyCoverParts } from './appliances.js';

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
    const mat = (!iconMode && !window.__stolarzCleanRender && (el.colliding || el.outOfRoom)) ? collisionMaterial() : materialFor(el); // ikony/miniatury: właściwy materiał bez czerwonych oznaczeń kolizji
    if (el.type === 'door' && el.doorType === 'pullout') {
      // Front cargo: płaska płyta wysuwana w Z razem z koszami (bez zawiasów).
      const pivot = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.thickness), mat);
      panel.castShadow = true; panel.receiveShadow = true;
      addEdgeBands(panel, el, iconMode);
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
      if (!el.poly && !el.cut) addEdgeBands(panel, el, iconMode);
      pivot.add(panel);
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
      addEdgeBands(panel, el, iconMode);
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
      const pbase = el.poly ? polyPanelGeometry(el) : (el.cut ? cutPanelGeometry(el) : (el.cutout ? cutoutPanelGeometry(el) : new THREE.BoxGeometry(el.width, el.height, el.thickness)));
      const pgeom = panelHolesGeometry(el, pbase);
      const panel = new THREE.Mesh(pgeom, pmat);
      panel.castShadow = true; panel.receiveShadow = true;
      if (!el.light && !el.poly) addEdgeBands(panel, el, iconMode);
      g.add(panel);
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
        if (dv.metal) {
          const mm = metalMat();
          const sideY = yB + dv.sideH / 2;
          const zc = -dv.boxDepth / 2;
          pivot.add(mk(dv.sideT, dv.sideH, dv.boxDepth, -(dv.boxOuterW / 2 - dv.sideT / 2), sideY, zc, mm));
          pivot.add(mk(dv.sideT, dv.sideH, dv.boxDepth, (dv.boxOuterW / 2 - dv.sideT / 2), sideY, zc, mm));
          // tył metalowy (niższy) + dno 16 mm do wycięcia
          pivot.add(mk(dv.boxInnerW, Math.max(20, dv.sideH - 18), 8, 0, yB + dv.sideH - Math.max(20, dv.sideH - 18) / 2, -dv.boxDepth + 4, mm));
          pivot.add(mk(dv.bottomW, dv.bottomT, dv.bottomD, 0, yB + dv.bottomT / 2, -dv.boxDepth / 2, mat));
        } else {
          const sideY = yB + dv.sideH / 2;
          const zc = -dv.boxDepth / 2;
          // boki skrzyni (płyta) — od frontu do tyłu
          pivot.add(mk(dv.sideT, dv.sideH, dv.boxDepth, -(dv.boxOuterW / 2 - dv.sideT / 2), sideY, zc, mat));
          pivot.add(mk(dv.sideT, dv.sideH, dv.boxDepth, (dv.boxOuterW / 2 - dv.sideT / 2), sideY, zc, mat));
          // tył (między bokami, na dnie)
          pivot.add(mk(dv.backW, dv.backH, dv.sideT, 0, yB + dv.bottomT + dv.backH / 2, -dv.boxDepth + dv.sideT / 2, mat));
          // dno (między bokami)
          pivot.add(mk(dv.bottomW, dv.bottomT, dv.bottomD, 0, yB + dv.bottomT / 2, -dv.boxDepth / 2, mat));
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
      if (cover) coverParts.set(el.id, cover);
      if (el.appliance === 'cargo-basket') doorPivots.set(el.id, pivot);
    } else if (el.type === 'model') {
      const modelSrc = modelCache.get(el.model);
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
        const colliding = !!(el.colliding || el.outOfRoom);
        clone.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = true; o.receiveShadow = true;
          if (colliding) {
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
          }
        });
        // Ekran telewizora: własna kopia materiału + znacznik do nocnego podświetlenia.
        const scrCfg = SCREEN_MODELS[el.model];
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

  if (store.edgeHighlight && !isConnType(el.type)) {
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
  g.position.set(el.transform.x, el.transform.y, el.transform.z);
  g.rotation.set(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0);
  g.userData.elId = el.id;
  return g;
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
}

export function updateConnectionVisibility() {
  const selId = store.selectedId;
  const jl = store.layers && store.layers.joints;
  const jointsVisible = !!(jl && jl.visible);
  connectionMeshes.forEach((m) => { m.visible = jointsVisible || store.xray || m.userData.elId === selId; });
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
  store.state.elements.forEach((el) => {
    if (!el.liftPart) return;
    const g = elementGroups.get(el.id);
    if (!g) return;
    if (el._liftOpen === undefined) el._liftOpen = 0;
    const target = el.open ? 1 : 0;
    if (Math.abs(target - el._liftOpen) > 0.004) { el._liftOpen += (target - el._liftOpen) * 0.12; moving = true; }
    else el._liftOpen = target;
    const grp = el.groupId ? store.getGroup(el.groupId) : null;
    const pose = liftPose(el, grp);
    g.position.copy(pose.position);
    g.quaternion.copy(pose.quaternion);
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
      const ang = op.type === 'window' ? (Math.PI * 45 / 180) : (op.type === 'roof' ? (Math.PI * 34 / 180) : (Math.PI * 100 / 180));
      if (op.axis === 'z') op.pivot.rotation.z = op.sign * o._open * ang;
      else op.pivot.rotation.y = op.sign * o._open * ang;
    }
  });
  // Osłony okien (rolety/żaluzje): płynne podnoszenie/opuszczanie wg el.open (0..1).
  store.state.elements.forEach((el) => {
    if (el.type !== 'appliance' || (el.appliance !== 'roller' && el.appliance !== 'blinds')) return;
    const parts = coverParts.get(el.id);
    if (!parts) return;
    if (el._open === undefined) el._open = el.open || 0;
    const target = Math.max(0, Math.min(1, Number(el.open) || 0));
    if (Math.abs(target - el._open) > 0.002) { el._open += (target - el._open) * 0.18; moving = true; }
    else if (el._open !== target) { el._open = target; moving = true; }
    applyCoverParts(parts, el._open);
  });
  if (moving) raytrace.markDirty();
}

let dimensionGroup = null;
let dragArrow = null;

let roomGroup = null;
let wallMeshes = [];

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
  return new THREE.MeshStandardMaterial({ color: store.wallColor || 0xe9e3d6, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide });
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
  if (daylightGroup) { scene.remove(daylightGroup); daylightGroup = null; }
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
  const g = new THREE.Group();
  g.name = 'daylight';
  const defs = daylightDefs.slice().sort((a, b) => (b.w * b.h) - (a.w * a.h)).slice(0, 8);
  defs.forEach((d, idx) => {
    const facing = hlen > 0.05 ? Math.max(0, (d.nx * info.dir.x + d.nz * info.dir.z) / hlen) : 0.5;
    const areaFactor = Math.max(0.35, Math.min(2.0, (d.w * d.h) / 1200000));
    const dayScale = 0.35 + 0.65 * dayFactor;
    const base = 2400000 * areaFactor * dayScale * (0.55 + 0.45 * facing) * (photoreal ? 1.0 : 0.85);
    const color = skyCol.clone().lerp(warmCol, 0.35 + 0.35 * facing);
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
}

// Aktualizuje słońce (kierunek geogr. + data + godzina) i przełącza na sztuczne światło nocą.
export function updateSun() {
  if (!sunLight) return;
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
  const night = isNightNow();
  // niebo za oknem: jasne w dzień, ciemne w nocy (we wszystkich trybach)
  if (scene.background && scene.background.isColor) {
    if (night) scene.background.setHSL(0.62, 0.5, 0.05);
    else scene.background.setHSL(0.58, 0.45, 0.25 + info.dayFactor * 0.4);
  }
  if (night) {
    // Noc w każdym trybie: prawie zero ambientu; źródłem światła są lampy (PointLight w miejscach lamp)
    if (hemiLight) hemiLight.intensity = 0.008;
    if (ambientLight) ambientLight.intensity = 0.002;
    if (dirLight) dirLight.intensity = 0.02;
  } else {
    if (hemiLight) hemiLight.intensity = info.dayFactor > 0.1 ? 0.9 : 0.7;
    if (ambientLight) ambientLight.intensity = info.dayFactor > 0.1 ? 0.3 : 0.5;
  }
  // Tryb foto/raytrace: nocą niebo/HDRI nie doświetla wnętrza — światło tylko z lamp
  if (photoreal && !iconMode) {
    if (night) {
      scene.environment = null;
      scene.environmentIntensity = 0.02;
      scene.background = new THREE.Color(0x070b12);
      if (dirLight) dirLight.intensity = 0.02;
      renderer.toneMappingExposure = 1.05;
    } else {
      scene.environment = hdrTexture || envTexture;
      scene.environmentIntensity = (hdrTexture ? 0.44 : 0.38) * (0.6 + 0.4 * Math.max(0, Math.min(1, info.dayFactor)));
      if (equirectTexture) scene.background = equirectTexture;
      if (dirLight) dirLight.intensity = 1.45;
      renderer.toneMappingExposure = 0.74;
    }
  }
  if (raytrace && raytrace.setEnvIntensity) raytrace.setEnvIntensity(raytraceEnvIntensity());
  updateDaylight();
  updateNightLights();
  raytrace.markDirty();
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

function applyLampBrightness() {
  if (!scene) return;
  const f = lampFactor();
  scene.traverse((o) => {
    if (o.isLight && o.userData.isLampLight && typeof o.userData.lampBaseIntensity === 'number') {
      o.intensity = o.userData.lampBaseIntensity * f;
    }
    if (o.isMesh && o.userData.isLampMesh && typeof o.userData.lampBaseEmissive === 'number') {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { if (m && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = o.userData.lampBaseEmissive * f; });
    }
  });
  raytrace.markDirty();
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
        if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = typeof o.userData.screenBaseIntensity === 'number' ? o.userData.screenBaseIntensity : 1;
      });
    }
  });
}

// Nocą (w każdym trybie): punktowe światła w miejscach lamp (lampka, lampa-sufitowa) — ciepłe, o ograniczonym zasięgu.
let nightLightsGroup = null;
export function updateNightLights() {
  if (nightLightsGroup) { scene.remove(nightLightsGroup); nightLightsGroup = null; }
  const s = store.sun || {};
  const info = sunInfo(s);
  const night = s.enabled === false || info.dayFactor < 0.28;
  updateScreenGlow(night);
  if (!night) return;
  const g = new THREE.Group();
  const LAMP_DY = { 'lampka.glb': 280, 'lampa-sufitowa.glb': -160 };
  store.state.elements.forEach((el) => {
    if (el.type !== 'model' || !el.model) return;
    const dy = LAMP_DY[el.model];
    if (dy == null) return;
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
    g.add(pl);
  });
  if (!g.children.length) {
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
}

export function updateRoom() {
  if (roomGroup) { scene.remove(roomGroup); roomGroup = null; }
  wallMeshes = [];
  openingPivots.clear();
  openingMeshes.length = 0;
  daylightDefs = [];
  if (daylightGroup) { scene.remove(daylightGroup); daylightGroup = null; }
  if (rayFillLight) rayFillLight.intensity = 0;
  if (!store.showRoom || !store.room) return;
  const w = store.room.width || 0, h = store.room.height || 0, d = store.room.depth || 0;
  if (w <= 0 || d <= 0) return;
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
  roomGroup.add(floor);

  const wallMat = wallMaterial();
  const band = (store.wallBand && store.wallBand.enabled) ? store.wallBand : null;
  const bandMat = band ? new THREE.MeshStandardMaterial({ color: band.color || '#a8c8d8', roughness: 0.4, metalness: 0.0, side: THREE.DoubleSide }) : null;
  const th = 20;
  const mkWall = (w2, h2, d2, x, y, z, nx, ny, nz, mat) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2), mat || wallMat);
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
    const addHoles = (shape, bottom) => {
      for (const o of openings) {
        const c = ((o.pos || 0.5) - 0.5) * wd.len;
        const wdims = o.type === 'window' ? windowDims(o) : null;
        const oLen = o.w || (o.type === 'garage' ? oGarageW : (wdims ? wdims.w : oDoorW));
        const x0 = c - oLen / 2, x1 = c + oLen / 2;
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
    const draw = (bottom, topFn, mat) => {
      const tl = topFn(-half), tr = topFn(half);
      if (Math.max(tl, tr) - bottom < 0.5) return;
      const shape = new THREE.Shape();
      shape.moveTo(-half, bottom);
      shape.lineTo(half, bottom);
      shape.lineTo(half, Math.max(tr, bottom));
      if (slopeRun < w) shape.lineTo(w / 2 - slopeRun, Math.max(topFn(w / 2 - slopeRun), bottom));
      shape.lineTo(-half, Math.max(tl, bottom));
      shape.closePath();
      addHoles(shape, bottom);
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
      mesh.position.set(0, 0, z);
      mesh.receiveShadow = true;
      mesh.userData.wallNormal = { x: 0, y: 0, z: side };
      wallMeshes.push(mesh);
      roomGroup.add(mesh);
    };
    if (band && band.height > 0) {
      const bh = Math.min(band.height, hh);
      draw(0, (x) => Math.min(bh, ceilTop(x)), bandMat);
      draw(bh, ceilTop, wallMat);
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
    const seg = (c0, c1, y0, y1) => {
      if (c1 - c0 < 0.5 || y1 - y0 < 0.5) return;
      const add = (yy0, yy1, mat) => {
        if (yy1 - yy0 < 0.5) return;
        const cc = (c0 + c1) / 2; // środek segmentu wzdłuż ściany (nie środek całej ściany!)
        if (wd.alongX) mkWall(c1 - c0, yy1 - yy0, th, cc, (yy0 + yy1) / 2, wd.oz, wd.nx, 0, wd.nz, mat);
        else mkWall(th, yy1 - yy0, c1 - c0, wd.ox, (yy0 + yy1) / 2, cc, wd.nx, 0, wd.nz, mat);
      };
      if (band && band.height > 0) {
        const bh = Math.min(band.height, hh);
        if (y0 < bh && bh < y1) { add(y0, bh, bandMat); add(bh, y1, wallMat); }
        else if (y1 <= bh) add(y0, y1, bandMat);
        else add(y0, y1, wallMat);
      } else {
        add(y0, y1, wallMat);
      }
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
    const roofWinH = Math.max(240, Math.min(1000, L - 200)); // wzdłuż skosu (odpowiednik okna dachowego ~100 cm)
    const roofWinW = Math.max(400, Math.min(780, d - 300)); // w poprzek (typowa szerokość okna dachowego 78 cm)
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
    let cur = -L / 2;
    const sorted = roofs.slice().sort((a, b) => ((a.pos || 0.5) - (b.pos || 0.5)));
    for (const o of sorted) {
      const c = (o.pos || 0.5) * (L - roofWinH); // przesunięcie okna wzdłuż skosu (0 = góra, L - okno = dół)
      const s0 = -L / 2 + c, s1 = s0 + roofWinH; // lokalnie skos jest od -L/2 do +L/2
      addSeg(cur, s0);
      // połać po obu stronach okna w pasie s0..s1 (wcześniej był tam otwór na całą głębokość — dziura obok okna)
      addSeg(s0, s1, -d / 2, -roofWinW / 2);
      addSeg(s0, s1, roofWinW / 2, d / 2);
      const mid = (s0 + s1) / 2;
      // rama zewnętrzna (stała)
      bar(frameT, frameTh, roofWinW, s0, 0);
      bar(frameT, frameTh, roofWinW, s1, 0);
      bar(roofWinH, frameTh, frameT, mid, -roofWinW / 2);
      bar(roofWinH, frameTh, frameT, mid, roofWinW / 2);
      // okno obrotowe (jak Fakro/Velux): obrót wokół poziomej osi przez ŚRODEK skrzydła
      // (górna połowa chowa się do wnętrza, dolna wychodzi na zewnątrz)
      const sMid = (s0 + s1) / 2;
      const sash = new THREE.Group();
      sash.position.set(sMid, th * 0.32, 0);
      const sashInner = new THREE.Group();
      sashInner.position.set(-roofWinH / 2, 0, 0);
      sash.add(sashInner);
      const sw = Math.max(100, roofWinH - frameT), sd = Math.max(100, roofWinW - frameT), barT = 46;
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
      daylightDefs.push({ x: cx + sMid * Math.cos(angle) + th * 0.5 * Math.sin(angle), y: cy - sMid * Math.sin(angle) + th * 0.5 * Math.cos(angle), z: 0, nx: -Math.sin(angle), ny: -Math.cos(angle), nz: 0, w: roofWinW * 0.85, h: Math.min(roofWinH, 1200) * 0.85 });
      cur = s1;
    }
    addSeg(cur, L / 2);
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
      // Okno: rama zewnętrzna (białe PVC) i skrzydła wg wybranego typu (jedno-/dwu-/trzyskrzydłowe, stałe, balkonowe, małe)
      const winFrameMat = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.45, metalness: 0.05 });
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
      const innerW = Math.max(40, winW - 2 * frameT), innerH = Math.max(40, winH - 2 * frameT);
      let nSashes = wdims.sashes;
      if (!o.winType && innerW < 520) nSashes = 1; // zgodność ze starym renderem wąskich okien bez wybranego typu
      nSashes = Math.max(1, Math.min(3, nSashes));
      const gapW = 8;
      const leafW = Math.max(20, (innerW - gapW * (nSashes - 1)) / nSashes);
      const sashT = 46;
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
      for (let si = 0; si < nSashes; si++) {
        const sx = -innerW / 2 + si * (leafW + gapW);
        if (si === 0 && wdims.openable) {
          // skrzydło uchylne: zawias przy lewej krawędzi, otwiera się do wnętrza
          const pivot = new THREE.Group();
          pivot.position.set(sx, frameT, 0);
          pivot.add(mkSash(leafW));
          const hnd = new THREE.Mesh(new THREE.BoxGeometry(16, 90, 26), new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.8, roughness: 0.3 }));
          hnd.position.set(leafW - sashT / 2, innerH * 0.5, frameD / 2 + 10);
          pivot.add(hnd);
          wg.add(pivot);
          openingPivots.set(o.id, { pivot, type: 'window', sign: -1 });
        } else {
          const sash = mkSash(leafW);
          sash.position.set(sx, frameT, 0);
          wg.add(sash);
        }
      }
      // parapet (dolna półka wystająca do wewnątrz) — tylko dla okien z parapetem (nie dla drzwi balkonowych)
      if (sillY > 0) {
        const sillDepth = 170, sillT = 28;
        const sill = new THREE.Mesh(new THREE.BoxGeometry(alongX ? winW + 40 : sillDepth, sillT, alongX ? sillDepth : winW + 40), wallMat);
        sill.position.set(cx + ix * (sillDepth / 2 + 10), sillY - sillT / 2, cz + iz * (sillDepth / 2 + 10));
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

  scene.add(roomGroup);
  updateRoomVisibility();
  updateGridVisibility();
  updateDaylight();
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
  const key = room.width + '|' + (room.height || 0) + '|' + room.depth + '|' + (store.openings || []).map((o) => o.type + ':' + (o.winType || '') + ':' + o.wall + ':' + o.pos + ':' + (o.w || '')).join(',');
  if (key !== sketchKey) { sketchKey = key; rebuildRoomSketch(); }
  const sketch = store.workMode === 'construction' && !photoreal && !iconMode && !!store.showRoom;
  if (roomSketch) roomSketch.visible = sketch;
  if (roomGroup) roomGroup.visible = !sketch;
  if (sketch) return;
  const hw = room.width / 2, hd = room.depth / 2, hh = room.height || 2400;
  const cam = camPos || camera.position;
  wallMeshes.forEach((m) => {
    if (m.userData.isSlope) { m.visible = true; return; } // połać skosu nie jest ukrywana jak ściana
    const n = m.userData.wallNormal;
    if (!n) { m.visible = true; return; }
    let outside = false;
    if (n.z === 1) outside = cam.z > hd + 40;
    else if (n.z === -1) outside = cam.z < -hd - 40;
    else if (n.x === 1) outside = cam.x > hw + 40;
    else if (n.x === -1) outside = cam.x < -hw - 40;
    else if (n.y === 1) outside = cam.y > hh + 40;
    m.visible = !outside;
  });
}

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
