import * as THREE from 'three';
import * as store from './store.js';
import { makeOrthoCam } from './scene-camera-helpers.js';

// S326 (faza 3): widoki kamery (obrót widoku, rzut ortograficzny, 2x2, setView, stan kamery) — wycięte z scene.js.
const VIEW_ROTATE_STEP_DEG = 15;
const ORBIT_SNAP_DEG = 6;

export function canRotateView(activeView) {
  return activeView === 'persp' || activeView === 'quad' || activeView === 'iso';
}

export function applyViewRotation(camera, controls, activeView, rad) {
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
export function rotateView(camera, controls, activeView, deg) {
  if (!controls || !camera || !isFinite(deg) || !deg) return false;
  return applyViewRotation(camera, controls, activeView, THREE.MathUtils.degToRad(deg));
}

// Obrót o jeden skok (15°) w lewo (dir < 0) lub w prawo (dir > 0).
export function rotateViewStep(camera, controls, activeView, dir) {
  return rotateView(camera, controls, activeView, (dir < 0 ? -1 : 1) * VIEW_ROTATE_STEP_DEG);
}

// Dociągnij widok do najbliższej wielokrotności 90°, jeśli ręczny obrót skończył się blisko niej.
export function snapViewToRightAngle(camera, controls, activeView, maxDeg) {
  if (!controls || !camera || !canRotateView(activeView)) return false;
  const offset = new THREE.Vector3().subVectors(camera.position, controls.target);
  const az = Math.atan2(offset.x, offset.z);
  const step = Math.PI / 2;
  const nearest = Math.round(az / step) * step;
  const diff = nearest - az;
  const limit = THREE.MathUtils.degToRad(maxDeg == null ? ORBIT_SNAP_DEG : maxDeg);
  if (Math.abs(diff) < 1e-6 || Math.abs(diff) > limit) return false;
  return applyViewRotation(camera, controls, activeView, diff);
}

export function fitOrtho(orthoCam, activeView) {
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

export function dollyQuadPersp(perspCam, controls, factor) {
  const target = controls.target;
  const off = perspCam.position.clone().sub(target);
  const dist = off.length() || 1;
  let nd = dist * factor;
  nd = Math.max(controls.minDistance, Math.min(controls.maxDistance, nd));
  off.normalize().multiplyScalar(nd);
  perspCam.position.copy(target).add(off);
}

// 4 kamery dla widoku 2×2: góra, lewo, przód, perspektywa.
export function setupQuadCameras(quadOrthos) {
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

export function setViewImpl(mode, deps) {
  const { perspCam, orthoCam, quadOrthos, controls, stopRaytrace, updateSize, setActiveView } = deps;
  const activeView = mode || 'persp';
  setActiveView(activeView);
  const room = store.room || { width: 3000, height: 2500, depth: 4000 };
  const midY = (room.height || 2500) / 2;
  if (activeView === 'quad') {
    stopRaytrace();
    setupQuadCameras(quadOrthos);
    const camera = perspCam;
    controls.object = perspCam;
    controls.enableRotate = true;
    controls.enableZoom = false; // zoom w 2×2 obsługuje własny handler (per kwadrant)
    controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }; // LPM = pan (kamery perspektywicznej)
    controls.maxPolarAngle = Math.PI * 0.55;
    controls.target.set(0, 400, 0);
    controls.update();
    updateSize();
    return { activeView, camera };
  }
  if (activeView === 'persp') {
    const camera = perspCam;
    controls.object = camera;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }; // LPM na pustym tle = pan
    controls.maxPolarAngle = Math.PI * 0.55;
    controls.target.set(0, 400, 0);
    controls.update();
    updateSize();
    return { activeView, camera };
  }
  const camera = orthoCam;
  controls.object = camera;
  // Rzut izometryczny: można obracać widok (PPM), żeby obejrzeć bryłę z każdej strony
  const isoView = activeView === 'iso';
  controls.enableRotate = isoView;
  controls.enableZoom = false; // zoom w widoku płaskim obsługuje własny handler (podąża za kursorem)
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: isoView ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN }; // LPM na pustym tle = pan
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = isoView ? Math.PI * 0.52 : Math.PI;
  controls.target.set(0, midY, 0);
  fitOrtho(orthoCam, activeView);
  controls.update();
  return { activeView, camera };
}

export function frameIcon(elementGroups, camera, controls) {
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

export function hideHelpers(axesGroup, roomGroup) {
  if (axesGroup) axesGroup.visible = false;
  if (roomGroup) roomGroup.visible = false;
}

export function getCamState(camera, controls) {
  const cam = controls && controls.object ? controls.object : camera;
  return { pos: cam.position.toArray(), target: controls.target.toArray() };
}

export function setCamState(camera, controls, st) {
  if (!st || !Array.isArray(st.pos)) return;
  const cam = controls && controls.object ? controls.object : camera;
  cam.position.fromArray(st.pos);
  if (Array.isArray(st.target)) controls.target.fromArray(st.target);
  controls.update();
}

export function frameRoom(opts, deps) {
  const { perspCam, controls, scene, updateSun, elementGroups, updateRoomVisibility } = deps;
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
