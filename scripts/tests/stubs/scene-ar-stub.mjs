// S109: lekki stub scene.js dla testu ar.js w Node (bez WebGL/DOM).
// Udost\u0119pnia to, czego u\u017cywa ar.js + wsp\u00f3lny xr-camera.js, i zapisuje wywo\u0142ania do asercji.
import * as THREE from 'three';
import * as store from '../../../public/js/store.js';

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x17181c);
scene.name = 'stub-scene';

export const controls = { enabled: true, target: new THREE.Vector3(), object: null };

export const calls = {
  setVrMode: [], setPhotoreal: [], buildScene: 0, updateSize: 0,
  updateAnimations: 0, updateRoomVisibility: 0, lastRoomVisPos: null,
  camStateSet: null, stopRaytrace: 0, isolate: null, clearIsolation: 0,
  floorVisible: [], wallsVisible: [], picks: [], applied: [] // S113: podłoga/ściany AR + stuknięcia (raycast z kamery)
};

// S113: mesh podłogi pokoju (userData.isGround) — chowany/pokazywany przez setFloorVisible.
export const roomGroup = new THREE.Group();
roomGroup.name = 'stub-room';
export const floorMeshRef = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshBasicMaterial());
floorMeshRef.name = 'stub-floor';
floorMeshRef.rotation.x = -Math.PI / 2;
floorMeshRef.userData.isGround = true;
roomGroup.add(floorMeshRef);
scene.add(roomGroup);
let floorHidden = false;
export function setFloorVisible(v) {
  floorHidden = !v;
  floorMeshRef.visible = !!v;
  calls.floorVisible.push(!!v);
  return !floorHidden;
}
export function isFloorVisible() { return !floorHidden; }

// S113: ściany + sufit pokoju (w scene.js to wallMeshes — ściany, sufit, okna/osłony w ścianach).
export const wallMeshRef = new THREE.Mesh(new THREE.BoxGeometry(4000, 2400, 20), new THREE.MeshBasicMaterial());
wallMeshRef.name = 'stub-wall';
roomGroup.add(wallMeshRef);
export const ceilingMeshRef = new THREE.Mesh(new THREE.BoxGeometry(4000, 20, 4000), new THREE.MeshBasicMaterial());
ceilingMeshRef.name = 'stub-ceiling';
ceilingMeshRef.position.y = 2400;
ceilingMeshRef.userData.isSlope = true;
roomGroup.add(ceilingMeshRef);
let wallsHidden = false;
export function setWallsVisible(v) {
  wallsHidden = !v;
  wallMeshRef.visible = !!v;
  ceilingMeshRef.visible = !!v;
  calls.wallsVisible.push(!!v);
  return !wallsHidden;
}
export function isWallsVisible() { return !wallsHidden; }

// S111: grupy elementów sceny (Map id -> THREE.Group) + izolacja mebla w trybie montażu AR.
export const elementGroups = new Map();
let isolation = null;
export function isolateElements(ids) {
  const set = new Set(ids || []);
  if (!isolation) {
    isolation = { groups: [] };
    elementGroups.forEach((g) => isolation.groups.push({ g, visible: g.visible }));
  }
  elementGroups.forEach((g, id) => { g.visible = set.has(id); });
  calls.isolate = [...set];
  calls.isolateActive = true;
}
export function clearIsolation() {
  if (isolation) {
    isolation.groups.forEach((x) => { x.g.visible = x.visible; });
    isolation = null;
    calls.isolateActive = false;
  }
  calls.clearIsolation++;
}

const sun = new THREE.DirectionalLight(0xffffff, 1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);
export const sunLight = sun;
scene.add(new THREE.AmbientLight(0xffffff, 0.3));

const camXR = new THREE.PerspectiveCamera();
const eyeProj = new THREE.PerspectiveCamera(90, 1, 0.05, 200);
camXR.cameras = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()];
for (const c of camXR.cameras) {
  c.projectionMatrix.copy(eyeProj.projectionMatrix);
  c.projectionMatrixInverse.copy(eyeProj.projectionMatrixInverse);
}

export const xr = {
  enabled: false, isPresenting: false, cameraAutoUpdate: true, refType: null, session: null,
  views: 2, // 2 = VR (stereo), 1 = AR na telefonie (mono - jak w prawdziwym immersive-ar, S112)
  calls: { updateCamera: 0, setSession: 0 },
  setReferenceSpaceType(t) { this.refType = t; },
  // Odwzorowanie three r160 WebXRManager.updateCamera + setProjectionFromUnion (b\u0142\u0119dny far w mm przy rigu 1000).
  updateCamera(cam) {
    this.calls.updateCamera++;
    const rig = cam.parent;
    if (rig) rig.updateMatrixWorld(true);
    const eyeL = new THREE.PerspectiveCamera(90, 1, 0.05, 200);
    if (this.views === 1) {
      // Mono (AR): three buduje JEDNA kamere XR, bez setProjectionFromUnion.
      const c = new THREE.PerspectiveCamera();
      c.matrix.makeTranslation(0, 1.6, 0);
      c.matrixWorld.multiplyMatrices(rig.matrixWorld, c.matrix);
      c.matrixWorldInverse.copy(c.matrixWorld).invert();
      c.projectionMatrix.copy(eyeL.projectionMatrix);
      c.projectionMatrixInverse.copy(eyeL.projectionMatrixInverse);
      camXR.cameras = [c];
      camXR.matrixWorld.copy(c.matrixWorld);
      camXR.matrixWorldInverse.copy(camXR.matrixWorld).invert();
      camXR.projectionMatrix.copy(c.projectionMatrix);
      camXR.projectionMatrixInverse.copy(camXR.projectionMatrix).invert();
      return;
    }
    const cams = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()];
    camXR.cameras = cams;
    const offs = [-0.032, 0.032];
    for (let i = 0; i < 2; i++) {
      const c = cams[i];
      c.matrix.makeTranslation(offs[i], 1.6, 0);
      c.matrixWorld.multiplyMatrices(rig.matrixWorld, c.matrix);
      c.matrixWorldInverse.copy(c.matrixWorld).invert();
      c.projectionMatrix.copy(eyeL.projectionMatrix);
      c.projectionMatrixInverse.copy(eyeL.projectionMatrixInverse);
    }
    camXR.matrixWorld.copy(rig.matrixWorld).multiply(cams[0].matrix);
    camXR.matrixWorldInverse.copy(camXR.matrixWorld).invert();
    const ipd = new THREE.Vector3().setFromMatrixPosition(camXR.cameras[0].matrixWorld)
      .distanceTo(new THREE.Vector3().setFromMatrixPosition(camXR.cameras[1].matrixWorld));
    const pL = camXR.cameras[0].projectionMatrix.elements, pR = camXR.cameras[1].projectionMatrix.elements;
    const near = pL[14] / (pL[10] - 1), far = pL[14] / (pL[10] + 1);
    const topFov = (pL[9] + 1) / pL[5], bottomFov = (pL[9] - 1) / pL[5];
    const leftFov = (pL[8] - 1) / pL[0], rightFov = (pR[8] + 1) / pR[0];
    const left = near * leftFov, right = near * rightFov;
    const zOffset = ipd / (-leftFov + rightFov), xOffset = zOffset * -leftFov;
    camXR.matrixWorld.decompose(camXR.position, camXR.quaternion, camXR.scale);
    camXR.translateX(xOffset); camXR.translateZ(zOffset);
    camXR.matrixWorld.compose(camXR.position, camXR.quaternion, camXR.scale);
    camXR.matrixWorldInverse.copy(camXR.matrixWorld).invert();
    const near2 = near + zOffset, far2 = far + zOffset;
    camXR.projectionMatrix.makePerspective(left - xOffset, right + (ipd - xOffset), topFov * far / far2 * near2, bottomFov * far / far2 * near2, near2, far2);
    camXR.projectionMatrixInverse.copy(camXR.projectionMatrix).invert();
  },
  getCamera() { return camXR; },
  async setSession(sess) {
    this.calls.setSession++; this.session = sess; this.isPresenting = true;
    if (sess && sess.addEventListener) sess.addEventListener('end', () => { this.isPresenting = false; });
  }
};

export const renderer = {
  xr, shadowMap: { type: THREE.PCFSoftShadowMap, enabled: true },
  _pixelRatio: 2, _clearColor: 0x112233, _clearAlpha: 1, _loop: null,
  renderCalls: 0, _lastScene: null, _lastCam: null, lastRender: null,
  getPixelRatio() { return this._pixelRatio; },
  setPixelRatio(v) { this._pixelRatio = v; },
  setScissorTest() {},
  setClearColor(c, a) { this._clearColor = (c && c.getHex) ? c.getHex() : c; if (a !== undefined) this._clearAlpha = a; },
  setClearAlpha(a) { this._clearAlpha = a; },
  getClearColor(t) { if (t && t.setHex) t.setHex(this._clearColor); return t; },
  getClearAlpha() { return this._clearAlpha; },
  setAnimationLoop(cb) { this._loop = cb; },
  render(sc, cam) {
    this.renderCalls++;
    this._lastScene = sc; this._lastCam = cam;
    const pe = camXR.projectionMatrix.elements;
    const mx = camXR.matrixWorldInverse.elements;
    const ec = camXR.cameras[0];
    const ex = ec ? ec.matrixWorld.elements : null;
    this.lastRender = {
      clearAlpha: this._clearAlpha, clearColor: this._clearColor,
      background: sc.background, camLayers: camXR.layers.mask,
      camXRFar: pe[14] / (pe[10] - pe[11]),
      // skala kamery XR / macierzy widoku: 1 = view-space w mm (fix dziala), 1000 / 0.001 = stary blad
      eyeScale: ex ? Math.hypot(ex[0], ex[1], ex[2]) : 0,
      viewScale: Math.hypot(mx[0], mx[1], mx[2])
    };
  }
};

let vrMode = false;
let photoreal = true;
export function setVrMode(v) {
  vrMode = !!v;
  calls.setVrMode.push(!!v);
  if (vrMode && scene.background && scene.background.isTexture) scene.background = new THREE.Color(0x171a20);
}
export function isVrMode() { return vrMode; }
export function setPhotoreal(v) { photoreal = !!v; calls.setPhotoreal.push(!!v); }
export function isPhotoreal() { return photoreal; }
export function buildScene() { calls.buildScene++; }
export function getCamState() { return { pos: [123, 456, 789], target: [0, 0, 0] }; }
export function setCamState(st) { calls.camStateSet = st; }
export function updateSize() { calls.updateSize++; }
export function updateAnimations() { calls.updateAnimations++; }
export function updateRoomVisibility(pos) {
  calls.updateRoomVisibility++;
  calls.lastRoomVisPos = pos && pos.toArray ? pos.toArray() : null;
}
export function isRaytracing() { return false; }
export function stopRaytrace() { calls.stopRaytrace++; }

// S113: stub wspólnych funkcji S110 — raycast w elementGroups (widoczne siatki) zamiast raycasterMeshes,
// pierwszy widoczny mebel decyduje (nieinteraktywny zasłania dalsze), akcje jak w scene.js.
function stubActionFor(el) {
  if (!el) return null;
  if (el.type === 'lamp') return { kind: 'lamp', elId: el.id, ids: [el.id] };
  if (el.type === 'curtain') return { kind: 'curtain', elId: el.id, ids: [el.id] };
  const group = el.groupId ? store.state.elements.filter((x) => x.groupId === el.groupId) : [el];
  const ids = group.filter((x) => x.type === 'door' || x.type === 'drawer').map((x) => x.id);
  if (!ids.length) return null;
  return { kind: 'open', elId: el.id, ids };
}

export function vrPickInteractive(rc) {
  if (!rc) return null;
  calls.picks.push({ origin: rc.ray.origin.toArray(), dir: rc.ray.direction.toArray(), far: rc.far });
  const meshes = [];
  elementGroups.forEach((g) => {
    if (!g.visible) return;
    g.updateWorldMatrix(true, true);
    g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  });
  const owner = new Map();
  elementGroups.forEach((g, id) => g.traverse((o) => { if (o.isMesh) owner.set(o, id); }));
  const hits = rc.intersectObjects(meshes, false);
  for (const hit of hits) {
    const o = hit.object;
    let visible = true;
    for (let p = o; p; p = p.parent) { if (p.visible === false) { visible = false; break; } }
    if (!visible) continue;
    const el = store.getEl(owner.get(o));
    if (!el) continue;
    const act = stubActionFor(el);
    if (!act) return null;
    return Object.assign({ distance: hit.distance, point: hit.point }, act);
  }
  return null;
}

export function vrApplyInteractive(t) {
  if (!t) return null;
  calls.applied.push({ kind: t.kind, elId: t.elId, ids: t.ids ? t.ids.slice() : null });
  if (t.kind === 'lamp') {
    const el = store.getEl(t.elId);
    if (!el) return null;
    el.lightOn = el.lightOn === false;
    return t;
  }
  if (t.kind === 'curtain') {
    const el = store.getEl(t.elId);
    if (!el) return null;
    el.curtainOpen = !el.curtainOpen;
    return t;
  }
  if (t.kind !== 'open') return null;
  const els = (t.ids || []).map((id) => store.getEl(id)).filter(Boolean);
  if (!els.length) return null;
  const desired = els.some((x) => !!x.open) ? 0 : 1;
  els.forEach((x) => { x.open = desired; });
  return t;
}

export function resetStub() {
  scene.background = new THREE.Color(0x17181c);
  controls.enabled = true;
  vrMode = false;
  photoreal = true;
  calls.setVrMode.length = 0; calls.setPhotoreal.length = 0;
  calls.buildScene = 0; calls.updateSize = 0; calls.updateAnimations = 0; calls.updateRoomVisibility = 0;
  calls.lastRoomVisPos = null; calls.camStateSet = null; calls.stopRaytrace = 0;
  sun.shadow.mapSize.set(2048, 2048);
  xr.enabled = false; xr.isPresenting = false; xr.cameraAutoUpdate = true; xr.refType = null; xr.session = null; xr.views = 2;
  xr.calls.updateCamera = 0; xr.calls.setSession = 0;
  renderer._pixelRatio = 2; renderer._clearColor = 0x112233; renderer._clearAlpha = 1; renderer._loop = null;
  renderer.renderCalls = 0; renderer.lastRender = null;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  camXR.layers.mask = 1;
  isolation = null; elementGroups.clear();
  calls.isolate = null; calls.isolateActive = false; calls.clearIsolation = 0;
  floorHidden = false; floorMeshRef.visible = true; roomGroup.visible = true;
  wallsHidden = false; wallMeshRef.visible = true; ceilingMeshRef.visible = true;
  calls.floorVisible.length = 0; calls.wallsVisible.length = 0; calls.picks.length = 0; calls.applied.length = 0;
}
