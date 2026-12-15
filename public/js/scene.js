import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as store from './store.js';
import { materialFor, preloadKrono } from './materials.js';
import { buildHinge } from './hinge.js';
import * as raytrace from './raytrace.js';
import { sunInfo } from './sun.js';

export let renderer, scene, camera, controls, raycaster, pointer;
let perspCam = null;
let orthoCam = null;
let activeView = 'persp';
const quadOrthos = { top: null, left: null, front: null };
let iconMode = false;
let composer = null;
let ssaoPass = null;
let hemiLight = null;
let dirLight = null;
let ambientLight = null;
let sunLight = null;
export const elementGroups = new Map();
export const raycasterMeshes = [];
export const connectionMeshes = [];
export const panelMeshes = [];
export const handleMeshes = [];
export const doorPivots = new Map();

const modelCache = new Map();
const modelLoading = new Set();
// Ładuje modele GLB (dekoracje) i odświeża scenę po załadowaniu.
export function loadModels(filenames) {
  (filenames || []).forEach((filename) => {
    if (!filename || modelCache.has(filename) || modelLoading.has(filename)) return;
    modelLoading.add(filename);
    new GLTFLoader().load('models/' + filename, (gltf) => {
      modelCache.set(filename, gltf.scene);
      modelLoading.delete(filename);
      buildScene();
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
  perspCam = new THREE.PerspectiveCamera(50, 1, 10, 20000);
  perspCam.position.set(1400, 1200, 1600);
  orthoCam = new THREE.OrthographicCamera(-1500, 1500, 1500, -1500, 10, 40000);
  camera = perspCam;

  hemiLight = new THREE.HemisphereLight(0xffffff, 0x33333a, 0.9);
  scene.add(hemiLight);
  ambientLight = new THREE.AmbientLight(0xffffff, 0.3); // bazowe światło, żeby wnętrze zamkniętego pokoju nie było czarne (też w raytrace)
  scene.add(ambientLight);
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
  controls.maxDistance = 12000;
  controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  // dotyk: 1 palec = zaznacz/przeciągnij element, 2 palce = obrót + zoom
  controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };

  raycaster = new THREE.Raycaster();
  pointer = new THREE.Vector2();
  updateSize();
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  ssaoPass = new SSAOPass(scene, camera, store.$('viewport-wrap').clientWidth, store.$('viewport-wrap').clientHeight);
  ssaoPass.kernelRadius = 60;
  ssaoPass.minDistance = 2;
  ssaoPass.maxDistance = 180;
  ssaoPass.enabled = false;
  composer.addPass(ssaoPass);
  composer.addPass(new OutputPass());
  composer.setSize(store.$('viewport-wrap').clientWidth, store.$('viewport-wrap').clientHeight);
  setPhotoreal(false);
  loadStudioHDR(); // załaduj scenerię (HDRI) od razu, żeby była widoczna za oknem

  // Zoom w widoku 2×2: działa w każdym kwadrancie (ortho skalowanie frustum, perspektywa dolly).
  renderer.domElement.addEventListener('wheel', (e) => {
    if (activeView !== 'quad') return; // w pojedynczych widokach zoom obsługuje OrbitControls
    const rect = renderer.domElement.getBoundingClientRect();
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    const left = px < rect.width / 2, top = py < rect.height / 2;
    const factor = e.deltaY > 0 ? 1.1 : 0.9;
    if (top && left) zoomQuadOrtho(quadOrthos.top, factor);
    else if (top && !left) zoomQuadOrtho(quadOrthos.left, factor);
    else if (!top && left) zoomQuadOrtho(quadOrthos.front, factor);
    else dollyQuadPersp(factor);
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
    camera.position.y += jumpVel;
    controls.target.y += jumpVel;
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
    camera.position.add(move);
    controls.target.add(move);
  }
  if (turn) {
    // obrót w miejscu: obracamy cel wokół kamery (środek obrotu = pozycja kamery)
    const offset = new THREE.Vector3().subVectors(controls.target, camera.position);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn * 0.03);
    controls.target.copy(camera.position).add(offset);
  }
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
  if (activeView === 'quad') { renderQuad(); return; }
  if (raytrace.isActive()) {
    if (raytrace.shouldRebuild()) raytrace.rebuild(scene, renderer);
    if (raytrace.renderSample(camera, renderer)) {
      if (raytrace.samples() >= 1) {
        const status = store.$('raytrace-status');
        if (status) status.classList.add('hidden');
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
    composer.render();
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
  if (status) status.classList.remove('hidden');
  const r = await raytrace.start(scene, camera, renderer, equirectTexture);
  if (status) status.classList.add('hidden');
  return r;
}
export function stopRaytrace() {
  raytrace.stop();
  if (roomGroup) roomGroup.visible = true;
  if (axesGroup) axesGroup.visible = true;
  updateRoomVisibility();
  updateGridVisibility();
  const status = store.$('raytrace-status');
  if (status) status.classList.add('hidden');
}
export function isRaytracing() { return raytrace.isActive(); }
export function raytraceSupported() { return raytrace.supported(); }
export function raytraceSamples() { return raytrace.samples(); }
export function setRayQuality(n) { raytrace.setSamplesPerFrame(n); }
export function setDenoise(v) { raytrace.setDenoise(v); }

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
    controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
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
    controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    controls.maxPolarAngle = Math.PI * 0.55;
    controls.target.set(0, 400, 0);
    controls.update();
    updateSize();
    return;
  }
  camera = orthoCam;
  controls.object = camera;
  controls.enableRotate = false;
  controls.enableZoom = true;
  controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  controls.maxPolarAngle = Math.PI;
  controls.target.set(0, midY, 0);
  fitOrtho();
  controls.update();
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

function zoomQuadOrtho(cam, factor) {
  if (!cam) return;
  const w = (cam.right - cam.left) * factor;
  const h = (cam.top - cam.bottom) * factor;
  if (w < 100 || h < 100 || w > 30000 || h > 30000) return;
  cam.left = -w / 2; cam.right = w / 2; cam.top = h / 2; cam.bottom = -h / 2;
  cam.updateProjectionMatrix();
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

export function setIconMode(v) { iconMode = !!v; }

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
      if (photoreal) scene.environment = hdrTexture;
      scene.background = equirectTexture; // sceneria za oknem (las/plaża)
    }, undefined, () => attempt(i + 1));
  };
  attempt(0);
}

export function setPhotoreal(v) {
  photoreal = !!v;
  if (photoreal) {
    if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
    if (!envTexture) envTexture = pmrem.fromScene(buildStudioEnv(), 0.05).texture;
    scene.environment = hdrTexture || envTexture;
    scene.environmentIntensity = hdrTexture ? 0.75 : 0.65;
    if (!hdrTexture) loadStudioHDR();
    scene.background = equirectTexture || new THREE.Color(0xb8bdc2);
    scene.fog = null;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio * 1.5, 3));
    if (hemiLight) hemiLight.intensity = 0.15;
    if (dirLight) dirLight.intensity = 2.2;
    if (ssaoPass) ssaoPass.enabled = true;
  } else {
    scene.environment = null;
    scene.environmentIntensity = 1.0;
    scene.background = equirectTexture || new THREE.Color(0x17181c);
    scene.fog = new THREE.Fog(0x17181c, 4000, 12000);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    if (hemiLight) hemiLight.intensity = 0.9;
    if (dirLight) dirLight.intensity = 1.6;
    if (ssaoPass) ssaoPass.enabled = false;
  }
  updateGridVisibility();
  updateSize();
}

export function updateGridVisibility() {
  if (!gridHelper) return;
  const roomRendered = !!(store.showRoom && store.room && store.room.width > 0 && store.room.depth > 0);
  gridHelper.visible = !photoreal && !roomRendered;
}

function connMaterial(color) {
  return new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false, roughness: 0.5 });
}

function collisionMaterial() {
  return new THREE.MeshStandardMaterial({ color: 0xff3333, roughness: 0.4, metalness: 0.0, emissive: 0x2a0000 });
}

function lightMaterial() {
  return new THREE.MeshStandardMaterial({ color: 0xfff6e0, roughness: 0.35, metalness: 0.0, emissive: 0xffe6a8, emissiveIntensity: 3.5 });
}

function handleMaterial() {
  return new THREE.MeshStandardMaterial({ color: 0x2f343b, metalness: 0.85, roughness: 0.25 });
}

function addEdgeBands(mesh, el) {
  if (!el.edgeBanding) return;
  const md = store.materialDef(el.materialId);
  const faceColor = md ? md.color : '#e9e7e2';
  const bandMat = new THREE.MeshStandardMaterial({ color: faceColor, roughness: 0.6, metalness: 0.0 });
  const rawMat = iconMode ? bandMat : new THREE.MeshStandardMaterial({ color: 0xff3333, roughness: 0.5, metalness: 0.0 });
  const w = el.width, h = el.height, t = el.thickness || el.depth || 18;
  const edges = [
    ['top', w, 1.2, t + 0.8, 0, h / 2, 0],
    ['bottom', w, 1.2, t + 0.8, 0, -h / 2, 0],
    ['left', 1.2, h, t + 0.8, -w / 2, 0, 0],
    ['right', 1.2, h, t + 0.8, w / 2, 0, 0]
  ];
  edges.forEach((e) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(e[1], e[2], e[3]), el.edgeBanding[e[0]] ? bandMat : rawMat);
    strip.position.set(e[4], e[5], e[6]);
    strip.userData.isHardware = true;
    mesh.add(strip);
  });
}

export function elementGroup(el) {
  const g = new THREE.Group();
  if (el.type === 'confirmat') {
    const m = connMaterial(0xe0a33b);
    const dark = connMaterial(0x444444);
    const holeMat = connMaterial(0x0a0a0a);
    // otwór w płycie (ciemny walec wokół trzpienia — widoczny w X-ray)
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 44, 14), holeMat);
    hole.rotation.x = Math.PI / 2;
    g.add(hole);
    // trzpień gwintowany: 34 mm robocze + ~8 mm gwintu EURO ≈ 42 mm
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 42, 14), m);
    body.rotation.x = Math.PI / 2;
    // pogrubiony początek (szyjka pod łbem)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 5, 14), m);
    neck.rotation.x = Math.PI / 2;
    neck.position.z = 23.5;
    // łeb
    const head = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 4, 14), m);
    head.rotation.x = Math.PI / 2;
    head.position.z = 28;
    // gniazdo inbus na wierzchu łba
    const inbus = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1.2, 6), dark);
    inbus.rotation.x = Math.PI / 2;
    inbus.position.z = 30.5;
    g.add(body, neck, head, inbus);
  } else if (el.type === 'eccentric') {
    // Jeden szablon mimośrodu: śruba (trzpień + łeb) wzdłuż +Z, tarcza prostopadle (oś +X),
    // rowek na tarczy od strony śruby, 2 kołki równoległe do śruby (wzdłuż Z, po bokach).
    const wood = connMaterial(0xc9a06a);
    const metal = connMaterial(0x9aa0ad);
    const camMat = connMaterial(0x4f8cff);
    const dark = connMaterial(0x444444);
    const holeMat = connMaterial(0x0a0a0a);
    // otwory w płytach: pod śrubę (wzdłuż Z) i pod tarczę mimośrodu (wzdłuż X)
    const shaftHole = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 34, 12), holeMat);
    shaftHole.rotation.x = Math.PI / 2;
    shaftHole.position.z = 6;
    g.add(shaftHole);
    const camHole = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 10, 24), holeMat);
    camHole.rotation.z = Math.PI / 2;
    camHole.position.set(0, 0, -6);
    g.add(camHole);
    // śruba: trzpień wzdłuż +Z (w płytę A), łeb na −Z (w stronę tarczy)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 30, 12), metal);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 8;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 6, 12), dark);
    head.rotation.x = Math.PI / 2;
    head.position.z = -6;
    g.add(shaft, head);
    // tarcza mimośrodu: dysk ø13 mm, oś +X (prostopadła do śruby), wyśrodkowana na łbie śruby
    const cam = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 8, 32), camMat);
    cam.rotation.z = Math.PI / 2;
    cam.position.set(0, 0, -6);
    g.add(cam);
    // dziura w tarczy (ciemny otwór w osi, wchodzi tam śruba)
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 8.6, 24), dark);
    hole.rotation.z = Math.PI / 2;
    hole.position.set(0, 0, -6);
    g.add(hole);
    // 2 kołki równoległe do śruby (w płaszczyźnie płyty)
    const dowel1 = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 30, 12), wood);
    dowel1.rotation.x = Math.PI / 2;
    dowel1.position.set(0, 13, 8);
    const dowel2 = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 30, 12), wood);
    dowel2.rotation.x = Math.PI / 2;
    dowel2.position.set(0, -13, 8);
    g.add(dowel1, dowel2);
  } else {
    const mat = (el.colliding || el.outOfRoom) ? collisionMaterial() : materialFor(el);
    if (el.type === 'door' && el.doorType === 'sliding') {
      // Drzwi przesuwne: płaska płyta, suwa się w X (bez zawiasów).
      const pivot = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.thickness), mat);
      panel.castShadow = true; panel.receiveShadow = true;
      addEdgeBands(panel, el);
      pivot.add(panel);
      g.add(pivot);
      doorPivots.set(el.id, pivot);
    } else if (el.type === 'door') {
      const hingeSign = el.hingeSide === 'right' ? 1 : -1;
      const pivot = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.thickness), mat);
      panel.position.x = -hingeSign * (el.width / 2);
      panel.castShadow = true; panel.receiveShadow = true;
      addEdgeBands(panel, el);
      pivot.add(panel);
      if (el.hingeCount > 0) {
        for (let i = 0; i < el.hingeCount; i++) {
          const span = Math.max(1, el.hingeCount - 1);
          const hy = (el.height / 2) - 80 - i * ((el.height - 160) / span);
          const hg = buildHinge(el, hingeSign, hy);
          panel.add(hg.door);
          g.add(hg.fixed);
        }
      }
      if (el.handle) {
        // uchwyt pionowy (listwa) przy krawędzi otwierania — wyraźnie widoczny
        const barH = Math.min(240, el.height * 0.55);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, barH, 12), handleMaterial());
        handle.position.set(-hingeSign * (el.width / 2 - 24), -el.height * 0.05, el.thickness / 2 + 12);
        panel.add(handle);
      }
      pivot.position.set(hingeSign * (el.width / 2), 0, 0);
      g.add(pivot);
      doorPivots.set(el.id, pivot);
    } else if (el.type === 'panel') {
      const pmat = el.light ? lightMaterial() : mat;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.thickness), pmat);
      panel.castShadow = true; panel.receiveShadow = true;
      if (!el.light) addEdgeBands(panel, el);
      g.add(panel);
      if (el.light) {
        // listwa LED: mocne punktowe światło z łagodnym zanikiem (decay 1.0), żeby realnie doświetliło wnętrze szafy
        const pl = new THREE.PointLight(0xffe6a8, 1200, 2200, 1.0);
        pl.position.set(0, -100, 0);
        g.add(pl);
      }
    } else if (el.type === 'drawer') {
      const pivot = new THREE.Group();
      const bt = el.boardThickness || el.thickness || 18;
      const ft = el.frontThickness || bt;
      const w = el.width, h = el.height, d = el.depth;
      const innerW = Math.max(1, w - 2 * bt);
      const innerD = Math.max(1, d - 2 * bt);
      const frontMat = materialFor(el);
      const mk = (bw, bh, bd, x, y, z, mm) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mm);
        m.position.set(x, y, z);
        m.castShadow = true; m.receiveShadow = true;
        return m;
      };
      // front (full face)
      pivot.add(mk(w, h, ft, 0, 0, d / 2 + ft / 2, frontMat));
      // sides
      pivot.add(mk(bt, h, d, -(w / 2 - bt / 2), 0, 0, mat));
      pivot.add(mk(bt, h, d, (w / 2 - bt / 2), 0, 0, mat));
      // back
      pivot.add(mk(innerW, h, bt, 0, 0, -d / 2 + bt / 2, mat));
      // bottom
      pivot.add(mk(innerW, bt, innerD, 0, -h / 2 + bt / 2, 0, mat));
      // uchwyt szuflady (pozioma listwa)
      const drawH = Math.min(160, w * 0.5);
      const dh = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, drawH, 12), handleMaterial());
      dh.rotation.z = Math.PI / 2;
      dh.position.set(0, 0, d / 2 + ft / 2 + 12);
      pivot.add(dh);
      g.add(pivot);
      doorPivots.set(el.id, pivot);
    } else if (el.type === 'frame') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.depth || 18), mat);
      box.castShadow = true; box.receiveShadow = true;
      g.add(box);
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

  if (store.edgeHighlight && el.type !== 'confirmat' && el.type !== 'eccentric') {
    g.traverse((o) => {
      if (o.isMesh && o.geometry && o.geometry.type === 'BoxGeometry') {
        o.add(new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry), new THREE.LineBasicMaterial({ color: 0x111111 })));
      }
    });
  }
  if (iconMode) {
    g.traverse((o) => {
      if (o.isMesh && o.geometry && o.geometry.type === 'BoxGeometry') {
        o.add(new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry), new THREE.LineBasicMaterial({ color: 0x7a5a38, transparent: true, opacity: 0.45 })));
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
  const el = store.getEl(store.selectedId);
  if (!el || store.pickedGroup) return;
  if (['panel', 'door', 'drawer', 'frame'].indexOf(el.type) < 0) return;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
  const pos = new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z);
  const hw = (el.width || 100) / 2;
  const hh2 = (el.height || 100) / 2;
  const ht = (el.type === 'panel' || el.type === 'door') ? (el.thickness || 18) / 2 : (el.depth || 180) / 2;
  handlesGroup = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x4f8cff, depthTest: false });
  const s = 12;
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

export function buildScene() {
  const renderAll = () => {
    elementGroups.forEach((g) => scene.remove(g));
    elementGroups.clear();
    raycasterMeshes.length = 0;
    connectionMeshes.length = 0;
    panelMeshes.length = 0;
    doorPivots.clear();
    store.state.elements.forEach((el) => {
      const g = elementGroup(el);
      elementGroups.set(el.id, g);
      scene.add(g);
      g.traverse((o) => {
        if (o.isMesh) {
          raycasterMeshes.push(o);
          if (el.type === 'confirmat' || el.type === 'eccentric') connectionMeshes.push(o);
          else panelMeshes.push(o);
        }
      });
    });
  };
  renderAll();
  if (detectCollisions()) renderAll();
  updateConnectionVisibility();
  store.$('empty-hint').style.display = store.state.elements.length ? 'none' : 'flex';
  raytrace.markDirty();
}

export function updateConnectionVisibility() {
  const selId = store.selectedId;
  connectionMeshes.forEach((m) => { m.visible = store.xray || store.layer === 'joints' || m.userData.elId === selId; });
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
    if (!o.isMesh || o.userData.isHardware) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.union(tmp);
  });
  return box;
}

function detectCollisions() {
  let changed = false;
  const solidTypes = ['panel', 'door', 'drawer', 'frame', 'model'];
  const solids = store.state.elements.filter((e) => solidTypes.indexOf(e.type) >= 0 && !(e.type === 'model' && e.flat));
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
    if (el.type === 'door' && el.doorType === 'sliding') {
      const dir = el.slideDir || 1;
      pivot.position.x = el._open * dir * (el.width * 0.75);
    } else if (el.type === 'door') {
      const hingeSign = el.hingeSide === 'right' ? 1 : -1;
      pivot.rotation.y = hingeSign * el._open * (Math.PI * 110 / 180);
    } else if (el.type === 'drawer') {
      pivot.position.z = el._open * ((el.depth || 300) * 0.7);
    }
  });
  if (moving) raytrace.markDirty();
}

let dimensionGroup = null;
let dragArrow = null;

let roomGroup = null;
let wallMeshes = [];

let handlesGroup = null;

let axesGroup = null;

let gridHelper = null;
let groundPlane = null;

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
  cv.width = 512; cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#b5824d';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 128) { ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.fillRect(0, y, 512, 3); }
  for (let r = 0; r < 4; r++) {
    const off = (r % 2) * 180;
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let x = off; x < 512; x += 360) ctx.fillRect(x, r * 128, 3, 128);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 120; i++) {
    const y = Math.random() * 512;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y + (Math.random() * 30 - 15));
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(1, Math.round(w / 600)), Math.max(1, Math.round(d / 600)));
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.0 });
}

function wallMaterial() {
  // DoubleSide: ściany/sufit widoczne od środka pomieszczenia (sufit znika przy patrzeniu z góry dzięki updateRoomVisibility).
  return new THREE.MeshStandardMaterial({ color: store.wallColor || 0xe9e3d6, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide });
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
  // niebo za oknem: jasne w dzień, ciemne w nocy
  if (scene.background && scene.background.isColor) scene.background.setHSL(0.58, 0.45, 0.25 + info.dayFactor * 0.4);
  // nocą: słońce gaśnie, sztuczne światło (ambient + hemisphere) przejmuje rolę
  if (hemiLight) hemiLight.intensity = info.dayFactor > 0.1 ? 0.9 : 0.7;
  if (ambientLight) ambientLight.intensity = info.dayFactor > 0.1 ? 0.3 : 0.5;
  raytrace.markDirty();
}

export function updateRoom() {
  if (roomGroup) { scene.remove(roomGroup); roomGroup = null; }
  wallMeshes = [];
  if (!store.showRoom || !store.room) return;
  const w = store.room.width || 0, h = store.room.height || 0, d = store.room.depth || 0;
  if (w <= 0 || d <= 0) return;
  const hh = h > 0 ? h : 2400;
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
  const oDoorW = 900, oDoorH = 2000, oGarageW = 2600, oGarageH = 2200, oWinW = 1200, oWinH = 1200, oSillY = 1000;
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
        const oLen = o.type === 'garage' ? oGarageW : (o.type === 'window' ? oWinW : oDoorW);
        const x0 = c - oLen / 2, x1 = c + oLen / 2;
        let y0 = 0, y1;
        if (o.type === 'window') { y0 = oSillY; y1 = oSillY + oWinH; }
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
      const oLen = o.type === 'garage' ? oGarageW : (o.type === 'window' ? oWinW : oDoorW);
      return { o, c0: c - oLen / 2, c1: c + oLen / 2 };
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
      const top = r.o.type === 'window' ? (oSillY + oWinH) : (r.o.type === 'garage' ? oGarageH : oDoorH);
      seg(r.c0, r.c1, top, wd.topH);
      if (r.o.type === 'window') seg(r.c0, r.c1, 0, oSillY);
      cur = r.c1;
    });
    seg(cur, half, 0, wd.topH);
  }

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
      wallMeshes.push(ceil);
      roomGroup.add(ceil);
      return;
    }
    const g = new THREE.Group(); // lokalny układ skosu: +x w dół skosu, +y na zewnątrz, +z = głębokość
    g.position.set(cx, cy, 0);
    g.rotation.z = -angle;
    roomGroup.add(g);
    const roofWinH = Math.max(200, Math.min(1000, L - 100)); // wzdłuż skosu
    const roofWinW = Math.max(300, Math.min(d - 200, 1100)); // w poprzek (głębokość)
    const frameT = 70, frameTh = th + 12;
    const addSeg = (s0, s1) => {
      const len = s1 - s0;
      if (len < 0.5) return;
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, th, d), wallMat);
      m.position.set((s0 + s1) / 2, 0, 0);
      m.receiveShadow = true;
      m.userData.wallNormal = { x: 0, y: 1, z: 0 };
      wallMeshes.push(m);
      g.add(m);
    };
    const bar = (fw, fh, fd, fx, fz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, fd), roofFrameMat); m.position.set(fx, 0, fz); m.receiveShadow = true; g.add(m); };
    let cur = -L / 2;
    const sorted = roofs.slice().sort((a, b) => ((a.pos || 0.5) - (b.pos || 0.5)));
    for (const o of sorted) {
      const c = (o.pos || 0.5) * (L - roofWinH); // środek okna wzdłuż skosu
      const s0 = c, s1 = c + roofWinH;
      addSeg(cur, s0);
      const mid = (s0 + s1) / 2;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(roofWinH, th + 4, roofWinW), roofGlassMat);
      glass.position.set(mid, 0, 0);
      g.add(glass);
      bar(roofWinH, frameTh, frameT, mid, -roofWinW / 2);
      bar(roofWinH, frameTh, frameT, mid, roofWinW / 2);
      bar(frameT, frameTh, roofWinW, s0, 0);
      bar(frameT, frameTh, roofWinW, s1, 0);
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
    const pos = o.pos || 0.5;
    let cx, cz, ix, iz, alongX; // środek otworu, kierunek do wnętrza, orientacja wzdłuż ściany
    if (o.wall === 'back') { cx = (pos - 0.5) * w; cz = -d / 2; ix = 0; iz = 1; alongX = true; }
    else if (o.wall === 'left') { cx = -w / 2; cz = (pos - 0.5) * d; ix = 1; iz = 0; alongX = false; }
    else if (o.wall === 'right') { cx = w / 2; cz = (pos - 0.5) * d; ix = -1; iz = 0; alongX = false; }
    else { cx = (pos - 0.5) * w; cz = d / 2; ix = 0; iz = -1; alongX = true; }
    if (o.type === 'door' || o.type === 'garage') {
      const isGarage = o.type === 'garage';
      const doorW = isGarage ? 2600 : 900, doorH = isGarage ? 2200 : 2000;
      // skrzydło wystające do wnętrza pomieszczenia (poza ścianą — bez z-fightingu)
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(alongX ? doorW : 12, doorH, alongX ? 12 : doorW), doorMat);
      leaf.position.set(cx + ix * 17, doorH / 2, cz + iz * 17);
      if (isGarage) { if (alongX) leaf.rotation.x = -0.3; else leaf.rotation.z = 0.3; } // brama uchylna w górę
      roomGroup.add(leaf);
      if (!isGarage) {
        // klamka po stronie przeciwnej do zawiasu (duża, widoczna)
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 40, 16), handleMaterial());
        if (alongX) { handle.rotation.x = Math.PI / 2; handle.position.set(cx + doorW / 2 - 32, doorH * 0.62, cz + iz * 28); }
        else { handle.rotation.z = Math.PI / 2; handle.position.set(cx + ix * 28, doorH * 0.62, cz + doorW / 2 - 32); }
        roomGroup.add(handle);
      }
      // łuk otwarcia (ćwiartka koła na podłodze)
      const arc = new THREE.Mesh(new THREE.RingGeometry(0.02, doorW, 40, 1, 0, Math.PI / 2), arcMat);
      arc.rotation.x = -Math.PI / 2;
      // środek łuku przy zawiasie (końcu drzwi), nie w środku skrzydła
      arc.position.set(alongX ? (cx - doorW / 2 + ix * 17) : (cx + ix * 17), 0.7, alongX ? (cz + iz * 17) : (cz - doorW / 2 + iz * 17));
      roomGroup.add(arc);
    } else {
      const winW = 1200, winH = 1200, sillY = 1000;
      // szyba
      const win = new THREE.Mesh(new THREE.BoxGeometry(alongX ? winW : 8, winH, alongX ? 8 : winW), glassMat);
      win.position.set(cx + ix * 15, sillY + winH / 2, cz + iz * 15);
      roomGroup.add(win);
      // parapet (dolna półka wystająca do wewnątrz)
      const sillDepth = 170, sillT = 28;
      const sill = new THREE.Mesh(new THREE.BoxGeometry(alongX ? winW + 40 : sillDepth, sillT, alongX ? sillDepth : winW + 40), wallMat);
      sill.position.set(cx + ix * (sillDepth / 2 + 10), sillY - sillT / 2, cz + iz * (sillDepth / 2 + 10));
      roomGroup.add(sill);
      // wnęka (ościeżnica): nadproże + boki, wpuszczone do wewnątrz
      const reveal = 90, ft = 20, ri = reveal / 2 + 6;
      const mk = (fw, fh, fd, fx, fy, fz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, fd), wallMat); m.position.set(fx, fy, fz); m.receiveShadow = true; roomGroup.add(m); };
      mk(alongX ? winW + 2 * ft : reveal, ft, alongX ? reveal : winW + 2 * ft, cx + ix * ri, sillY + winH + ft / 2, cz + iz * ri);
      mk(alongX ? ft : reveal, winH, alongX ? reveal : ft, cx - (alongX ? winW / 2 + ft / 2 : 0) + ix * ri, sillY + winH / 2, cz - (alongX ? 0 : winW / 2 + ft / 2) + iz * ri);
      mk(alongX ? ft : reveal, winH, alongX ? reveal : ft, cx + (alongX ? winW / 2 + ft / 2 : 0) + ix * ri, sillY + winH / 2, cz + (alongX ? 0 : winW / 2 + ft / 2) + iz * ri);
    }
  }

  scene.add(roomGroup);
  updateRoomVisibility();
  updateGridVisibility();
}

export function updateRoomVisibility(camPos) {
  const room = store.room;
  if (!room || !room.width) return;
  const hw = room.width / 2, hd = room.depth / 2, hh = room.height || 2400;
  const cam = camPos || camera.position;
  wallMeshes.forEach((m) => {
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

export function updateDimensions() {
  if (dimensionGroup) { scene.remove(dimensionGroup); dimensionGroup = null; }
  if (!store.selectedId) return;
  const el = store.getEl(store.selectedId);
  if (!el) return;
  const ids = (el.groupId && store.pickedGroup) ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [store.selectedId];
  let box = null;
  ids.forEach((id) => {
    const mel = store.getEl(id);
    if (!mel) return;
    if (['panel', 'door', 'drawer', 'frame'].indexOf(mel.type) < 0) return; // wymiar liczy tylko bryły mebla (bez okuć)
    const g = elementGroups.get(id);
    if (!g) return;
    let b;
    if (mel && mel.type === 'door') {
      b = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(mel.transform.x, mel.transform.y, mel.transform.z), new THREE.Vector3(mel.width, mel.height, mel.thickness));
    } else {
      b = new THREE.Box3().setFromObject(g);
    }
    box = box ? box.union(b) : b;
  });
  if (!box) return;
  dimensionGroup = buildDimensionGroup(box);
  scene.add(dimensionGroup);
}

function makeTextSprite(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = (typeof color === 'number') ? ('#' + color.toString(16).padStart(6, '0')) : color;
  ctx.font = 'bold 40px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
  sprite.scale.set(180, 45, 1);
  return sprite;
}

function dimensionLine(p1, p2, label, labelPos) {
  const g = new THREE.Group();
  const color = 0xff4444;
  const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
  const len = p1.distanceTo(p2);
  const head = Math.min(40, len * 0.4);
  const bodyStart = p1.clone().addScaledVector(dir, head);
  const bodyEnd = p2.clone().addScaledVector(dir, -head);
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([bodyStart, bodyEnd]), new THREE.LineBasicMaterial({ color })));
  g.add(new THREE.ArrowHelper(dir.clone().negate(), p1.clone().addScaledVector(dir, head), head, color, head, head * 0.5));
  g.add(new THREE.ArrowHelper(dir, p2.clone().addScaledVector(dir, -head), head, color, head, head * 0.5));
  const sprite = makeTextSprite(label, color);
  sprite.position.copy(labelPos);
  g.add(sprite);
  return g;
}

function buildDimensionGroup(box) {
  const g = new THREE.Group();
  const min = box.min, max = box.max;
  const cx = (min.x + max.x) / 2, cy = (min.y + max.y) / 2, cz = (min.z + max.z) / 2;
  const off = 70;
  g.add(dimensionLine(new THREE.Vector3(min.x, min.y - off, cz), new THREE.Vector3(max.x, min.y - off, cz), Math.round(max.x - min.x) + ' mm', new THREE.Vector3(cx, min.y - off - 45, cz)));
  g.add(dimensionLine(new THREE.Vector3(max.x + off, min.y, cz), new THREE.Vector3(max.x + off, max.y, cz), Math.round(max.y - min.y) + ' mm', new THREE.Vector3(max.x + off + 55, cy, cz)));
  g.add(dimensionLine(new THREE.Vector3(min.x - off, cy, min.z), new THREE.Vector3(min.x - off, cy, max.z), Math.round(max.z - min.z) + ' mm', new THREE.Vector3(min.x - off - 55, cy, cz)));
  return g;
}

export function applyHighlight() {
  elementGroups.forEach((g) => {
    g.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) o.material.emissive.setHex(0x000000); });
  });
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
