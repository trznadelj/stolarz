import * as THREE from 'three';
import * as store from './store.js';
import * as scene from './scene.js';
import { t } from './i18n.js';
import { updateXrCameraUnion as updateXrCameraUnionShared } from './xr-camera.js';

// WebXR (Meta Quest / Oculus): chodzenie po pomieszczeniu w skali 1:1.
// Scena jest w milimetrach, więc rig gracza ma skalę 1000 (1 m XR = 1000 mm).
// Kamera XR jest dzieckiem riga: pozycje z sesji (m) trafiają do świata w mm.

let api = null;
let active = false;
let session = null;
let rig = null;
let vrCam = null;
let panel = null;
let panelCanvas = null;
let panelCtx = null;
let panelTexture = null;
let marker = null;
let markerCooldownUntil = 0; // po teleporcie chwilowo nie pokazujemy pierścienia (ms)
let controllers = [];
let panelButtons = [];
let furnitureBoxes = [];
let saved = null;
let refFallback = false;
let floorOffsetY = 0;
let lastTime = 0;
let frameCount = 0;
let turnLocked = false;

const MARKER_MIN_DIST = 600; // mm od gracza: bliższego celu nie pokazujemy i nie teleportujemy (czerwony pierścień nie wypełni widoku)
const MARKER_MAX_RAY = 6000; // mm
const MARKER_RADIUS_IN = 90;
const MARKER_RADIUS_OUT = 135;

const raycaster = new THREE.Raycaster();
const tmpDir = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const tmpPos = new THREE.Vector3();
const tmpOrigin = new THREE.Vector3();
const tmpMat = new THREE.Matrix4();

export function isActive() { return active; }

async function checkSupported() {
  try {
    if (!navigator.xr || !navigator.xr.isSessionSupported) return false;
    return await navigator.xr.isSessionSupported('immersive-vr');
  } catch (e) { return false; }
}

function showUnsupported() {
  try { alert(t('vr.unsupported')); } catch (e) {}
}

export function initVR(options) {
  api = options || {};
  const btn = document.getElementById('btn-vr');
  if (!btn) return;
  btn.onclick = () => { enterVR().catch((err) => { console.warn('VR:', err); showUnsupported(); }); };
  (async () => {
    const ok = await checkSupported();
    btn.dataset.xr = ok ? '1' : '0';
    btn.title = ok ? t('vr.enter') : t('vr.unavailable');
    btn.classList.toggle('vr-ready', !!ok);
  })();
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPanel() {
  if (!panelCtx || !panelCanvas) return;
  const ctx = panelCtx, W = panelCanvas.width, H = panelCanvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#141821';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1e2633';
  rr(ctx, 14, 14, W - 28, H - 28, 24); ctx.fill();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(t('vr.title'), W / 2, 64);

  const buttons = [];
  const btn = (label, x, y, w, h, action, on, onColor) => {
    buttons.push({ x, y, w, h, action });
    ctx.fillStyle = on ? (onColor || '#2563eb') : '#2a3342';
    rr(ctx, x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = on ? '#8ab6ff' : '#3d4a5c';
    ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = on ? '#ffffff' : '#dbe4f0';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  };

  const dayOn = (() => { const cb = document.getElementById('sun-enabled'); return cb ? !!cb.checked : store.sun.enabled !== false; })();
  btn(t('vr.day'), 24, 98, 220, 64, 'day', dayOn, '#b7791f');
  btn(t('vr.night'), 268, 98, 220, 64, 'night', !dayOn, '#3b5b9a');
  btn(t('dims.furniture'), 24, 176, 464, 64, 'dims', !!store.showFurnitureDims, '#0f766e');

  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb0c8';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText(t('vr.mode'), 26, 268);
  ctx.textAlign = 'center';
  const mode = store.workMode;
  btn(t('mode.construction'), 24, 290, 146, 64, 'mode:construction', mode === 'construction');
  btn(t('mode.furniture'), 183, 290, 146, 64, 'mode:furniture', mode === 'furniture');
  btn(t('mode.presentation'), 342, 290, 146, 64, 'mode:presentation', mode === 'presentation');

  ctx.fillStyle = '#9fb0c8';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(t('vr.hint1'), W / 2, 404);
  ctx.fillText(t('vr.hint2'), W / 2, 432);

  btn(t('vr.exit'), 24, 520, 464, 72, 'exit', false);
  ctx.fillStyle = '#ff6b6b';
  rr(ctx, 24, 520, 464, 72, 14); ctx.globalAlpha = 0.18; ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffd7d7'; ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(t('vr.exit'), W / 2, 557);

  panelButtons = buttons;
  if (panelTexture) panelTexture.needsUpdate = true;
}

// S110: interakcje spustem — celowanie kontrolera w drzwi/szuflady mebla, lampę lub zasłonę.
const VR_INTERACT_FAR = 4000; // mm: zasięg spustu (laser ma 3 m; przy trafieniu skraca się do celu)
const VR_LINE_LEN = 3; // m: domyślna długość lasera kontrolera
const VR_LINE_IDLE = 0x9fd0ff; // zwykły kolor linii
const VR_LINE_HOVER = 0x6dff9c; // zielony: kontroler celuje w obiekt interaktywny (spust = akcja)

function controllerRay(c) {
  tmpMat.extractRotation(c.matrixWorld);
  tmpOrigin.setFromMatrixPosition(c.matrixWorld);
  tmpDir.set(0, 0, -1).applyMatrix4(tmpMat).normalize();
  return { origin: tmpOrigin.clone(), dir: tmpDir.clone() };
}

function rebuildFurnitureBoxes() {
  furnitureBoxes = [];
  try {
    scene.elementGroups.forEach((g) => {
      const b = new THREE.Box3().setFromObject(g);
      // Bryły na wysokości gracza/podłogi; pomijamy to, co wisi pod sufitem (lampy sufitowe itp. > 1,8 m),
      // żeby nie blokowało środka pokoju i nie ściągało celu spojrzenia na sufit.
      if (!b.isEmpty() && b.max.y > 60 && b.min.y < 1800) furnitureBoxes.push(b);
    });
  } catch (e) {}
}

function isPointFree(x, z, furnitureMargin) {
  const room = store.room || {};
  if (room.width > 0 && room.depth > 0) {
    const m = 300; // promień gracza + zapas od ściany
    if (x < -room.width / 2 + m || x > room.width / 2 - m || z < -room.depth / 2 + m || z > room.depth / 2 - m) return false;
  }
  const fm = (typeof furnitureMargin === 'number') ? furnitureMargin : 230;
  for (const b of furnitureBoxes) {
    if (x >= b.min.x - fm && x <= b.max.x + fm && z >= b.min.z - fm && z <= b.max.z + fm) return false;
  }
  return true;
}

function furnitureBounds() {
  let box = null;
  for (const b of furnitureBoxes) box = box ? box.union(b) : b.clone();
  return box;
}

// Środek ciężkości mebli (waga = pole w planie) — lepszy cel spojrzenia niż środek obwiedni
// (obwiednia uwzględnia pojedyncze dekoracje na ścianach i potrafi wycelować w pustą ścianę).
function furnitureTarget() {
  let sx = 0, sz = 0, sw = 0;
  for (const b of furnitureBoxes) {
    const w = Math.max(1, (b.max.x - b.min.x) * (b.max.z - b.min.z));
    sx += ((b.min.x + b.max.x) / 2) * w;
    sz += ((b.min.z + b.max.z) / 2) * w;
    sw += w;
  }
  return sw > 0 ? { x: sx / sw, z: sz / sw } : null;
}

// Wolny punkt w pokoju (nie w scianie, nie w meblu) najblizej zadanego miejsca.
function findFreeSpot(cx, cz) {
  if (isPointFree(cx, cz)) return { x: cx, z: cz };
  for (let r = 250; r <= 4000; r += 250) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const x = cx + Math.cos(ang) * r, z = cz + Math.sin(ang) * r;
      if (isPointFree(x, z)) return { x, z };
    }
  }
  return { x: cx, z: cz };
}

// Start w VR: srodek pokoju (wolny od mebli), twarz do mebli (albo do celu kamery).
function vrStartPose() {
  const room = store.room || {};
  const hasRoom = room.width > 0 && room.depth > 0;
  const hw = hasRoom ? room.width / 2 : 0, hd = hasRoom ? room.depth / 2 : 0;
  let tx = 0, tz = 0;
  const ft = furnitureTarget();
  const fb = furnitureBounds();
  if (ft) { tx = ft.x; tz = ft.z; }
  else if (fb) { tx = (fb.min.x + fb.max.x) / 2; tz = (fb.min.z + fb.max.z) / 2; }
  else if (scene.controls && scene.controls.target) { tx = scene.controls.target.x; tz = scene.controls.target.z; }
  if (hasRoom) {
    tx = Math.max(-hw + 300, Math.min(hw - 300, tx));
    tz = Math.max(-hd + 300, Math.min(hd - 300, tz));
  }
  let cx = 0, cz = 0;
  if (!fb && scene.controls && scene.controls.target) {
    cx = scene.controls.target.x; cz = scene.controls.target.z;
    if (hasRoom) { cx = Math.max(-hw + 400, Math.min(hw - 400, cx)); cz = Math.max(-hd + 400, Math.min(hd - 400, cz)); }
  }
  const spot = findFreeSpot(cx, cz);
  const dx = tx - spot.x, dz = tz - spot.z;
  const dist = Math.hypot(dx, dz);
  const yaw = dist > 80 ? Math.atan2(-dx, -dz) : 0; // kamera patrzy w -Z; obrot riga tak, by patrzec na cel
  return { x: spot.x, z: spot.z, yaw };
}

function nowMs() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

// Cel teleportu z promienia kontrolera. Zwraca null (brak pierścienia i brak teleportu), gdy:
// kontroler nie ma pozy (nieśledzony), nie celuje wyraźnie w dół, trafia za blisko gracza (< 0,6 m —
// wtedy czerwony pierścień pod stopami wypełniał widok) lub za daleko.
function teleportTargetFor(c) {
  if (!rig || !c) return null; // brak pozy (nieśledzony kontroler) → origin.y ≈ 0 i dir.y ≈ 0 → poniższe warunki zwracają null
  const { origin, dir } = controllerRay(c);
  if (dir.y > -0.30) return null;
  const th = (0 - origin.y) / dir.y;
  if (!(th > 150 && th < MARKER_MAX_RAY)) return null;
  const p = origin.clone().addScaledVector(dir, th);
  p.y = 0;
  if (Math.hypot(p.x - rig.position.x, p.z - rig.position.z) < MARKER_MIN_DIST) return null;
  // Lekko mniejszy margines od mebli niż przy chodzeniu — w małych pomieszczeniach więcej poprawnych celów.
  return { point: p, valid: isPointFree(p.x, p.z, 170) };
}

function updateTeleportMarker() {
  if (!marker) return;
  if (nowMs() < markerCooldownUntil) { marker.visible = false; return; }
  let best = null;
  for (let i = 0; i < controllers.length; i++) {
    const c = controllers[i];
    const ud = (c && c.userData) || {};
    if (ud.vrHover || ud.vrPanel) continue; // kontroler celuje w obiekt interaktywny/panel → spust zrobi akcję, nie teleport
    const target = teleportTargetFor(c);
    if (!target) continue;
    if (!best || target.valid) best = target;
  }
  if (best) {
    marker.visible = true;
    marker.position.set(best.point.x, 4, best.point.z);
    if (marker.material) {
      marker.material.color.setHex(best.valid ? 0x44ff88 : 0xff5566);
      marker.material.opacity = best.valid ? 0.55 : 0.4; // subtelny pierścień, nie jaskrawa czerwień na cały ekran
    }
  } else {
    marker.visible = false;
  }
}

function teleportTo(p) {
  if (!rig) return;
  rig.position.x = p.x;
  rig.position.z = p.z;
  markerCooldownUntil = nowMs() + 500;
  if (marker) marker.visible = false; // po teleporcie pierścień znika
}

// Panel VR trafiony tylko, gdy kontroler nie celuje w dół (panel wisi przed graczem na wysokości klatki).
function panelHitFor(c) {
  if (!c || !panel) return null;
  const { origin, dir } = controllerRay(c);
  if (dir.y <= -0.35) return null;
  raycaster.set(origin, dir);
  raycaster.near = 0;
  raycaster.far = 6000;
  const hit = raycaster.intersectObject(panel, false)[0];
  return hit && hit.uv ? hit : null;
}

// S110: raycast wzdłuż linii kontrolera (0..-1) w stronę sceny — drzwi/szuflady, lampa, zasłona.
// Nieśledzony kontroler (pozycja na podłodze) nie klika mebli.
function interactTargetFor(c) {
  if (!c || !rig) return null;
  const { origin, dir } = controllerRay(c);
  if (!(origin.y > 100)) return null;
  raycaster.set(origin, dir);
  raycaster.near = 0;
  raycaster.far = VR_INTERACT_FAR;
  return scene.vrPickInteractive ? scene.vrPickInteractive(raycaster) : null;
}

// S110: feedback celowania — linia kontrolera zielona i skrócona do celu, gdy wskazuje coś interaktywnego;
// po odsunięciu wraca do zwykłego koloru i długości. Kontrolery liczone naprzemiennie (co klatkę jeden),
// żeby raycast nie obciążał klatki XR. Cel zapamiętany w userData.vrHover (marker teleportu go pomija).
function updateVrAim(index) {
  const c = controllers[index];
  if (!c) return;
  const line = c.userData && c.userData._vrLine;
  if (!line) return;
  let target = null;
  let onPanel = false;
  if (active && rig && panel) {
    onPanel = !!panelHitFor(c);
    if (!onPanel) target = interactTargetFor(c);
  }
  c.userData.vrHover = target;
  c.userData.vrPanel = onPanel;
  const mat = line.material;
  if (target) {
    if (mat && mat.color) mat.color.setHex(VR_LINE_HOVER);
    line.scale.z = Math.max(0.05, Math.min(VR_LINE_LEN, (target.distance || VR_INTERACT_FAR) / 1000));
  } else {
    if (mat && mat.color) mat.color.setHex(VR_LINE_IDLE);
    line.scale.z = VR_LINE_LEN;
  }
}

function handlePanelUV(uv) {
  if (!uv || !panelCanvas) return false;
  const px = uv.x * panelCanvas.width;
  const py = (1 - uv.y) * panelCanvas.height;
  for (const b of panelButtons) {
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
      doPanelAction(b.action);
      return true;
    }
  }
  return true;
}

function doPanelAction(action) {
  if (action === 'exit') { exitVR(); return; }
  if (action === 'day' || action === 'night') {
    const want = action === 'day';
    const cb = document.getElementById('sun-enabled');
    if (cb) {
      if (cb.checked !== want) { cb.checked = want; cb.dispatchEvent(new Event('change', { bubbles: true })); }
    } else {
      store.setSun(Object.assign({}, store.sun, { enabled: want }));
      scene.updateSun();
    }
  } else if (action === 'dims') {
    const b = document.getElementById('dims-label');
    if (b) b.click();
    else { store.setShowFurnitureDims(!store.showFurnitureDims); scene.updateDimensions(); }
  } else if (action.indexOf('mode:') === 0) {
    const m = action.slice(5);
    const b = document.querySelector('.mode-btn[data-mode="' + m + '"]');
    if (b) b.click();
  }
  drawPanel();
}

function onControllerSelect(c) {
  if (!active || !rig || !panel) return;
  try { scene.scene.updateMatrixWorld(true); } catch (e) {}
  const hit = panelHitFor(c);
  if (hit) { handlePanelUV(hit.uv); return; }
  // Priorytety spustu: panel → obiekt interaktywny (drzwi/szuflady, lampa, zasłona) → teleport na podłogę.
  const act = interactTargetFor(c);
  if (act) {
    if (scene.vrApplyInteractive) scene.vrApplyInteractive(act);
    return;
  }
  const target = teleportTargetFor(c);
  if (target && target.valid) teleportTo(target.point);
}

function readStick(gp) {
  const a = gp && gp.axes ? gp.axes : [];
  if (a.length >= 4) {
    const tSum = Math.abs(a[0] || 0) + Math.abs(a[1] || 0);
    const sSum = Math.abs(a[2] || 0) + Math.abs(a[3] || 0);
    if (sSum > 0.001 || tSum < 0.001) return { x: a[2] || 0, y: a[3] || 0 };
    return { x: a[0] || 0, y: a[1] || 0 };
  }
  if (a.length >= 2) return { x: a[0] || 0, y: a[1] || 0 };
  return { x: 0, y: 0 };
}

function processInputs(dt) {
  if (!session || !rig) return;
  let moveX = 0, moveY = 0, turnX = 0;
  const srcs = session.inputSources || [];
  for (const src of srcs) {
    if (!src || !src.gamepad) continue;
    const st = readStick(src.gamepad);
    if (src.handedness === 'left') { moveX = st.x; moveY = st.y; }
    else if (src.handedness === 'right') { turnX = st.x; }
  }
  if (Math.abs(moveX) < 0.15) moveX = 0;
  if (Math.abs(moveY) < 0.15) moveY = 0;
  if (moveX || moveY) {
    if (vrCam) {
      vrCam.getWorldDirection(tmpDir);
      tmpDir.y = 0;
      if (tmpDir.lengthSq() < 1e-5) tmpDir.set(0, 0, -1);
      tmpDir.normalize();
      tmpRight.set(-tmpDir.z, 0, tmpDir.x);
      const speed = 1600; // mm/s (~1.6 m/s)
      let nx = rig.position.x + (tmpRight.x * moveX + tmpDir.x * (-moveY)) * speed * dt;
      let nz = rig.position.z + (tmpRight.z * moveX + tmpDir.z * (-moveY)) * speed * dt;
      const room = store.room || {};
      if (room.width > 0 && room.depth > 0) {
        const mx = 300, mz = 300;
        nx = Math.max(-room.width / 2 + mx, Math.min(room.width / 2 - mx, nx));
        nz = Math.max(-room.depth / 2 + mz, Math.min(room.depth / 2 - mz, nz));
      }
      // Nie wchodzimy w meble (jak teleport): pełny ruch, a przy blokadzie ślizg po jednej osi.
      if (isPointFree(nx, nz)) { rig.position.x = nx; rig.position.z = nz; }
      else if (isPointFree(nx, rig.position.z)) rig.position.x = nx;
      else if (isPointFree(rig.position.x, nz)) rig.position.z = nz;
    }
  }
  if (Math.abs(turnX) > 0.7 && !turnLocked) {
    rig.rotation.y -= Math.sign(turnX) * (35 * Math.PI / 180);
    turnLocked = true;
  } else if (Math.abs(turnX) < 0.3) {
    turnLocked = false;
  }
}

// three r160: WebXRManager.updateCamera ustawia kamery oczu w świecie jako rig.matrixWorld * view.matrix,
// a rig ma skalę 1000 (mm). Macierz widoku (matrixWorldInverse) ma wtedy skalę 1/1000 → współrzędne widoku
// są w METRACH, a światło (punktowe/reflektorowe z zanikiem 1/d²) liczy odległości w jednostkach widoku.
// Intensywności świateł w scenie są dobrane do MILIMETRÓW, więc w XR dawały ~10^6× za jasne światło
// (przepalone biele ścian/szafek, znikające tekstury). Dlatego budujemy kamery XR w milimetrach (bez skali riga):
// view-space w mm, macierze projekcji przeskalowane z metrów, a union-kamera liczona spójnie w mm.
function updateXrCameraUnion() {
  // Wspólna naprawa kamery XR (mm) dla VR i AR — patrz xr-camera.js.
  updateXrCameraUnionShared(scene.renderer, vrCam);
}

function vrFrame(time) {
  if (!active || !rig || !vrCam) return;
  const dt = lastTime ? Math.min(0.05, Math.max(0.001, (time - lastTime) / 1000)) : 0.016;
  lastTime = time;
  scene.scene.updateMatrixWorld(true);
  processInputs(dt);
  if (panel) {
    // panel w lokalnych metrach riga, tuż przed graczem; w fallbacku 'local' korekta wysokości
    panel.position.set(0, 1.32 - rig.position.y / 1000, -1.55);
    panel.rotation.set(0, 0, 0);
  }
  // S110: naprzemiennie kontrolery (1 raycast na klatkę) — linia zielona nad obiektem interaktywnym.
  if (controllers.length) updateVrAim(frameCount % controllers.length);
  updateTeleportMarker();
  scene.updateAnimations();
  if (vrCam) {
    vrCam.getWorldPosition(tmpPos);
    scene.updateRoomVisibility(tmpPos);
  }
  frameCount++;
  if (frameCount % 30 === 0) drawPanel();
  if (frameCount % 120 === 0) rebuildFurnitureBoxes();
  updateXrCameraUnion();
  scene.renderer.render(scene.scene, vrCam);
}

function setupRig() {
  const R = scene.renderer;
  rig = new THREE.Group();
  rig.name = 'vr-rig';
  rig.scale.setScalar(1000); // 1 m XR = 1000 mm sceny
  scene.scene.add(rig);

  vrCam = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
  vrCam.position.set(0, 1.6, 0);
  rig.add(vrCam);

  panelCanvas = document.createElement('canvas');
  panelCanvas.width = 512;
  panelCanvas.height = 640;
  panelCtx = panelCanvas.getContext('2d');
  panelTexture = new THREE.CanvasTexture(panelCanvas);
  panelTexture.colorSpace = THREE.SRGBColorSpace;
  // Panel jak tablet (~20°×25° w polu widzenia) nisko przed graczem — nie zasłania mebli/pokoju.
  panel = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.6875), new THREE.MeshBasicMaterial({ map: panelTexture, side: THREE.DoubleSide }));
  panel.name = 'vr-panel';
  panel.position.set(0, 1.32, -1.55);
  rig.add(panel);

  // Pierścień teleportu: mniejszy i półprzezroczysty (270 mm zamiast 400 mm, opacity 0.55/0.4) — nie zasłania podłogi.
  marker = new THREE.Mesh(
    new THREE.RingGeometry(MARKER_RADIUS_IN, MARKER_RADIUS_OUT, 36),
    new THREE.MeshBasicMaterial({ color: 0x44ff88, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  );
  marker.name = 'vr-teleport-marker';
  marker.rotation.x = -Math.PI / 2;
  marker.position.y = 4;
  marker.visible = false;
  scene.scene.add(marker);

  controllers = [];
  for (let i = 0; i < 2; i++) {
    const c = R.xr.getController(i);
    c.userData.vrIndex = i;
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: VR_LINE_IDLE, transparent: true, opacity: 0.85 }));
    line.scale.z = VR_LINE_LEN;
    c.add(line);
    const onSelect = () => onControllerSelect(c);
    c.addEventListener('select', onSelect);
    c.userData._vrOnSelect = onSelect;
    c.userData._vrLine = line;
    rig.add(c);
    controllers.push(c);
  }
  drawPanel();
}

function cleanupRig() {
  for (const c of controllers) {
    if (c.userData._vrOnSelect) c.removeEventListener('select', c.userData._vrOnSelect);
    if (c.userData._vrLine) {
      c.remove(c.userData._vrLine);
      if (c.userData._vrLine.geometry) c.userData._vrLine.geometry.dispose();
      if (c.userData._vrLine.material) c.userData._vrLine.material.dispose();
    }
    if (c.parent) c.parent.remove(c);
  }
  controllers = [];
  if (rig && rig.parent) rig.parent.remove(rig);
  rig = null;
  vrCam = null;
  panel = null;
  panelCanvas = null;
  panelCtx = null;
  panelTexture = null;
  panelButtons = [];
  if (marker) {
    if (marker.parent) marker.parent.remove(marker);
    if (marker.geometry) marker.geometry.dispose();
    if (marker.material) marker.material.dispose();
    marker = null;
  }
}

function restoreSaved() {
  if (!saved) return;
  const R = scene.renderer;
  const C = scene.controls;
  const s = saved;
  saved = null;
  try { R.shadowMap.type = s.shadowType; } catch (e) {}
  for (const sh of s.shadows) {
    try {
      sh.light.shadow.mapSize.set(sh.w, sh.h);
      if (sh.light.shadow.map) { sh.light.shadow.map.dispose(); sh.light.shadow.map = null; }
    } catch (e) {}
  }
  try { if (scene.setVrMode) scene.setVrMode(false); } catch (e) {}
  try { if (scene.setPhotoreal) scene.setPhotoreal(s.photoreal); } catch (e) {}
  try { if (scene.buildScene) scene.buildScene(); } catch (e) {} // przywróć oznaczenia diagnostyczne edytora
  try { R.setPixelRatio(s.pixelRatio); } catch (e) {}
  try { if (C) C.enabled = s.controlsEnabled; } catch (e) {}
  try { if (s.camState && scene.setCamState) scene.setCamState(s.camState); } catch (e) {}
  try { R.xr.cameraAutoUpdate = true; } catch (e) {}
  try { R.xr.enabled = s.xrEnabled; } catch (e) {}
}

function finishSession() {
  if (!active && !session && !saved) return;
  active = false;
  lastTime = 0;
  frameCount = 0;
  turnLocked = false;
  markerCooldownUntil = 0;
  try { scene.renderer.setAnimationLoop(null); } catch (e) {}
  cleanupRig();
  restoreSaved();
  session = null;
  refFallback = false;
  floorOffsetY = 0;
  document.body.classList.remove('vr-active');
  try { scene.updateSize(); } catch (e) {}
  window.dispatchEvent(new Event('resize'));
  if (api && api.onExit) { try { api.onExit(); } catch (e) {} }
}

function onSessionEnd() {
  if (session) { try { session.removeEventListener('end', onSessionEnd); } catch (e) {} }
  finishSession();
}

export async function enterVR() {
  if (active) return true;
  if (!(await checkSupported())) { showUnsupported(); return false; }
  const R = scene.renderer;
  if (!R || !scene.scene) { showUnsupported(); return false; }
  if (R.xr && R.xr.isPresenting) return false; // trwa już sesja XR (np. AR) — nie wchodzimy w drugą
  if (scene.isRaytracing && scene.isRaytracing()) { try { scene.stopRaytrace(); } catch (e) {} }

  // zapamiętaj stan zwykłego UI/kamery/renderera do przywrócenia po wyjściu
  saved = {
    pixelRatio: R.getPixelRatio(),
    controlsEnabled: scene.controls ? scene.controls.enabled : true,
    camState: scene.getCamState ? scene.getCamState() : null,
    photoreal: scene.isPhotoreal ? scene.isPhotoreal() : false,
    shadowType: R.shadowMap.type,
    shadows: [],
    xrEnabled: R.xr.enabled
  };
  scene.scene.traverse((o) => {
    if (o.isDirectionalLight && o.castShadow && o.shadow) {
      saved.shadows.push({ light: o, w: o.shadow.mapSize.x, h: o.shadow.mapSize.y });
      o.shadow.mapSize.set(1024, 1024);
      if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
    }
  });
  R.shadowMap.type = THREE.PCFShadowMap;
  // VR: tryb Foto bez panoramy HDRI w tle (inaczej w goglach widac tylko nabrzeze zamiast pokoju)
  try { if (scene.setVrMode) scene.setVrMode(true); } catch (e) {}
  try { if (scene.setPhotoreal) scene.setPhotoreal(true); } catch (e) {}
  try { if (scene.scene) scene.scene.background = new THREE.Color(0x171a20); } catch (e) {}
  // VR: czyste materiały PBR (bez czerwonych oklein/kolizji, X-ray, obrysów krawędzi) — przebuduj meble.
  try { if (scene.buildScene) scene.buildScene(); } catch (e) {}
  if (scene.controls) scene.controls.enabled = false;
  R.xr.enabled = true;
  R.xr.cameraAutoUpdate = false; // union-kamerę XR liczymy sami (patrz updateXrCameraUnion — rig ma skalę 1000)
  R.setPixelRatio(1);
  try { R.setScissorTest(false); } catch (e) {} // po widoku 2×2 nie zostawiaj nożyc przy renderze XR

  let sess = null;
  try {
    sess = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
  } catch (e) {
    restoreSaved();
    showUnsupported();
    return false;
  }
  session = sess;

  // reference space: local-floor, z fallbackiem do local + podniesienie o wzrost gracza (1.6 m)
  let refType = 'local-floor';
  try { await sess.requestReferenceSpace('local-floor'); } catch (e) { refType = 'local'; }
  refFallback = refType === 'local';
  floorOffsetY = refFallback ? 1600 : 0;
  R.xr.setReferenceSpaceType(refType);

  setupRig();
  // start w pobliżu środka pomieszczenia (lub celu kontrolera OrbitControls)
  rebuildFurnitureBoxes();
  const start = vrStartPose();
  rig.position.set(start.x, floorOffsetY, start.z);
  rig.rotation.y = start.yaw;
  drawPanel();

  R.setAnimationLoop(vrFrame);
  // Aktywne PRZED startem sesji: pierwsze klatki XR (zanim setSession się rozwiąże) mają już renderować scenę,
  // a nie zostawiać warstwy gogli z nieczyszczonym buforem.
  active = true;
  document.body.classList.add('vr-active');
  try {
    await R.xr.setSession(sess);
  } catch (e) {
    active = false;
    document.body.classList.remove('vr-active');
    try { await sess.end(); } catch (_) {}
    cleanupRig();
    restoreSaved();
    session = null;
    R.setAnimationLoop(null);
    showUnsupported();
    return false;
  }
  sess.addEventListener('end', onSessionEnd);
  return true;
}

export async function exitVR() {
  if (session) {
    try { await session.end(); } catch (e) { finishSession(); }
    return;
  }
  finishSession();
}
