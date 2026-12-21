// S105: VR / Oculus — tło bez panoramy HDRI (nabrzeże), pokój widoczny w VR, start w środku pokoju twarzą do mebli.
// Testy czyste: (1) logika pozycji/kierunku startu z vr.js (wycięta z pliku, bez three/DOM),
// (2) strażniki źródłowe: w trybie VR żaden kod nie ustawia scene.background = equirectTexture,
// (3) behavorialnie: union-kamera XR (naprawa frustum culling przy rigu w skali 1000).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';

const VR_SRC = await readFile(new URL('../../public/js/vr.js', import.meta.url), 'utf8');
const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');

// Minimalny Box3 (vr.js używa tylko min/max + clone/union).
const box = (minx, minz, maxx, maxz) => ({
  min: { x: minx, y: 0, z: minz },
  max: { x: maxx, y: 1800, z: maxz },
  clone() { return box(this.min.x, this.min.z, this.max.x, this.max.z); },
  union(o) { return box(Math.min(this.min.x, o.min.x), Math.min(this.min.z, o.min.z), Math.max(this.max.x, o.max.x), Math.max(this.max.z, o.max.z)); }
});

// Odwzorowanie isPointFree z vr.js (margines 300 od ścian, 230 od mebli).
function makeIsPointFree(room, boxes) {
  return (x, z) => {
    if (room.width > 0 && room.depth > 0) {
      const m = 300;
      if (x < -room.width / 2 + m || x > room.width / 2 - m || z < -room.depth / 2 + m || z > room.depth / 2 - m) return false;
    }
    for (const b of boxes) {
      const m = 230;
      if (x >= b.min.x - m && x <= b.max.x + m && z >= b.min.z - m && z <= b.max.z + m) return false;
    }
    return true;
  };
}

// Wycina czyste helpery startu VR z vr.js i zwraca vrStartPose.
function loadVrStartPose() {
  const a = VR_SRC.indexOf('function furnitureBounds(');
  const b = VR_SRC.indexOf('function teleportTargetFor(');
  assert.ok(a >= 0 && b > a, 'vr.js: brak helperów startu VR (furnitureBounds / findFreeSpot / vrStartPose)');
  const src = VR_SRC.slice(a, b);
  const factory = new Function('furnitureBoxes', 'isPointFree', 'store', 'scene', src + '\nreturn vrStartPose;');
  return (room, boxes, target) => factory(boxes, makeIsPointFree(room, boxes), { room }, { controls: { target } })();
}

const forward = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
const distToTarget = (s, tx, tz) => { const dx = tx - s.x, dz = tz - s.z; const l = Math.hypot(dx, dz) || 1; return (forward(s.yaw).x * dx + forward(s.yaw).z * dz) / l; };

test('VR start: środek pokoju, wolny od mebli, twarzą do mebli', () => {
  const vrStartPose = loadVrStartPose();
  const room = { width: 3000, height: 2500, depth: 4000 };
  const boxes = [box(-800, -1900, 800, -1300)];
  const target = { x: 0, y: 400, z: -1600 };
  const s = vrStartPose(room, boxes, target);
  const free = makeIsPointFree(room, boxes);
  assert.ok(free(s.x, s.z), 'start ma być w wolnym punkcie (nie w ścianie ani w meblu)');
  assert.ok(Math.abs(s.x) < 100 && Math.abs(s.z) < 100, 'start blisko środka pokoju (meble nie zajmują środka): ' + JSON.stringify(s));
  assert.ok(distToTarget(s, 0, -1600) > 0.999, 'gracz ma patrzeć (kamera -Z) na meble: yaw=' + s.yaw);
});

test('VR start: gdy środek pokoju zajęty meblem — najbliższy wolny punkt, nadal twarzą do mebla', () => {
  const vrStartPose = loadVrStartPose();
  const room = { width: 3000, height: 2500, depth: 4000 };
  const boxes = [box(-700, -700, 700, 700)]; // mebel na środku
  const target = { x: 0, y: 400, z: 0 };
  const s = vrStartPose(room, boxes, target);
  const free = makeIsPointFree(room, boxes);
  assert.ok(free(s.x, s.z), 'start poza meblem i poza ścianami: ' + JSON.stringify(s));
  assert.ok(Math.hypot(s.x, s.z) > 700, 'start odsunięty od środkowego mebla: ' + JSON.stringify(s));
  assert.ok(distToTarget(s, 0, 0) > 0.999, 'gracz patrzy na mebel: yaw=' + s.yaw);
});

test('VR start: bez mebli — start w celu kamery przyciętym do pokoju; yaw 0 gdy cel = start', () => {
  const vrStartPose = loadVrStartPose();
  const room = { width: 3000, height: 2500, depth: 4000 };
  const c = vrStartPose(room, [], { x: 99999, y: 400, z: 0 });
  assert.ok(Math.abs(c.x - (room.width / 2 - 400)) < 1e-6 && Math.abs(c.z) < 1e-6, 'cel przycięty marginesem 400 mm od ściany: ' + JSON.stringify(c));
  const s = vrStartPose(room, [], { x: 0, y: 400, z: 0 });
  assert.equal(s.x, 0);
  assert.equal(s.z, 0);
  assert.equal(s.yaw, 0, 'brak kierunku (cel = start) → domyślnie patrzymy w -Z (jak kamera prezentacji)');
});

test('VR: tryb Foto w VR nie ustawia panoramy HDRI (equirect) jako tła i nie ładuje venice', () => {
  assert.ok(/export function setVrMode\s*\(/.test(SCENE_SRC), 'scene.js: brak setVrMode');
  assert.ok(/export function isVrMode\s*\(/.test(SCENE_SRC), 'scene.js: brak isVrMode');
  assert.ok(/let vrMode = false;/.test(SCENE_SRC), 'scene.js: brak flagi vrMode');
  // żadna linia nie ustawia tła na equirect bez strażnika vrMode
  const lines = SCENE_SRC.split(/\r?\n/);
  const bgAssign = lines.map((l, i) => ({ l, prev: i > 0 ? lines[i - 1] : '' })).filter((x) => /scene\.background\s*=\s*equirectTexture/.test(x.l));
  assert.ok(bgAssign.length >= 2, 'scene.js: oczekiwane przypisania equirect w trybie foto (setPhotoreal/updateSun/loadStudioHDR)');
  for (const { l, prev } of bgAssign) {
    assert.ok(/vrMode/.test(l) || (/^\s*else if \(equirectTexture\)/.test(l) && /if \(vrMode\) scene\.background = new THREE\.Color\(VR_BG\);/.test(prev)), 'scene.js: tło equirect musi być chronione flagą vrMode: ' + l.trim());
  }
  assert.ok(/^\s*if \(equirectTexture\) scene\.background = equirectTexture/m.test(SCENE_SRC) === false, 'scene.js: updateSun nie może nadpisywać tła equirect bez strażnika vrMode');
  assert.ok(/if \(!hdrTexture && !roomIconMode && !shareEnvTexture && !vrMode\) loadStudioHDR\(\)/.test(SCENE_SRC), 'scene.js: setPhotoreal w VR nie może zlecać loadStudioHDR (venice)');
  assert.ok(/if \(hdrTried \|\| hdrLoading \|\| shareEnvTexture \|\| vrMode\) return;/.test(SCENE_SRC), 'scene.js: loadStudioHDR musi wcześnie wracać w VR');
  assert.ok(/if \(vrMode\) scene\.background\.setHex\(VR_BG\);/.test(SCENE_SRC), 'scene.js: updateSun musi trzymać neutralne tło VR');
  assert.ok(/scene\.background = vrMode \? new THREE\.Color\(VR_BG\)/.test(SCENE_SRC), 'scene.js: setPhotoreal w VR ma ustawiać kolor VR_BG');
  assert.ok(/if \(vrMode\) scene\.background = new THREE\.Color\(VR_BG\);/.test(SCENE_SRC), 'scene.js: updateSun (foto dzień) ma ustawiać kolor VR_BG zamiast equirect');
  // poza VR tryb Foto bez zmian: equirect nadal ustawiany
  assert.ok(/if \(!vrMode && !iconMode && photoreal && !roomIconMode && !shareEnvTexture\) scene\.background = equirectTexture/.test(SCENE_SRC), 'scene.js: poza VR equirect ma być nadal ustawiany (tryb Foto bez zmian)');
});

test('VR: vr.js włącza tryb VR przed trybem Foto, nadpisuje tło kolorem i przywraca stan po wyjściu', () => {
  const enter = VR_SRC.slice(VR_SRC.indexOf('export async function enterVR'));
  const iVr = enter.indexOf('scene.setVrMode(true)');
  const iPhoto = enter.indexOf('scene.setPhotoreal(true)');
  assert.ok(iVr >= 0 && iPhoto > iVr, 'vr.js: setVrMode(true) musi być przed setPhotoreal(true)');
  assert.ok(/scene\.scene\.background = new THREE\.Color\(0x171a20\)/.test(enter), 'vr.js: enterVR ma jawnie ustawić kolor tła (bez panoramy)');
  const restore = VR_SRC.slice(VR_SRC.indexOf('function restoreSaved'));
  const rVr = restore.indexOf('scene.setVrMode(false)');
  const rPhoto = restore.indexOf('scene.setPhotoreal(s.photoreal)');
  assert.ok(rVr >= 0 && rPhoto > rVr, 'vr.js: restoreSaved musi wyłączyć tryb VR i przywrócić tryb Foto/zwykły');
  // start z vrStartPose (środek pokoju, twarzą do mebli)
  assert.ok(/const start = vrStartPose\(\);/.test(enter), 'vr.js: enterVR ma liczyć start przez vrStartPose');
  assert.ok(/rig\.rotation\.y = start\.yaw;/.test(enter), 'vr.js: rig ma być obrócony do mebli (start.yaw)');
  // widoczność pokoju w VR liczona z pozycji świata w mm (kamera XR jest dzieckiem riga o skali 1000)
  assert.ok(/rig\.scale\.setScalar\(1000\)/.test(VR_SRC), 'vr.js: rig w skali 1000 (mm)');
  assert.ok(/vrCam\.getWorldPosition\(tmpPos\);\s*\n?\s*scene\.updateRoomVisibility\(tmpPos\);/.test(VR_SRC), 'vr.js: updateRoomVisibility z pozycją świata w mm');
  // union-kamera XR: three liczy IPD w mm (rig skala 1000) → far≈232 mm i culling wycina pokój; liczymy sami
  assert.ok(/R\.xr\.cameraAutoUpdate = false;/.test(enter), 'vr.js: enterVR musi wyłączyć cameraAutoUpdate');
  assert.ok(/try \{ R\.xr\.cameraAutoUpdate = true; \} catch \(e\) \{\}/.test(restore), 'vr.js: restoreSaved musi przywrócić cameraAutoUpdate');
  assert.ok(/updateXrCameraUnion\(\);\s*\n\s*scene\.renderer\.render\(scene\.scene, vrCam\);/.test(VR_SRC), 'vr.js: vrFrame musi liczyć union-kamerę przed renderem');
  assert.ok(/function updateXrCameraUnion\(\)/.test(VR_SRC), 'vr.js: brak updateXrCameraUnion');
  // panel VR i kontrolery (teleport) zostają
  assert.ok(/R\.xr\.getController\(i\)/.test(VR_SRC) && /onControllerSelect/.test(VR_SRC) && /teleportTo\(target\.point\)/.test(VR_SRC), 'vr.js: panel/kontrolery/teleport mają zostać');
  assert.ok(/handlePanelUV\(hit\.uv\)/.test(VR_SRC), 'vr.js: panel VR ma zostać obsługiwany');
});

test('VR XR camera union: frustum obejmuje pokój mimo riga w skali 1000 (naprawa setProjectionFromUnion z three r160)', async () => {
  const THREE = await import('three');
  const a = VR_SRC.indexOf('function updateXrCameraUnion(');
  const b = VR_SRC.indexOf('function vrFrame(');
  assert.ok(a >= 0 && b > a, 'vr.js: brak updateXrCameraUnion');
  const src = VR_SRC.slice(a, b);
  const rig = new THREE.Group();
  rig.scale.setScalar(1000);
  rig.position.set(287, 0, 693);
  rig.updateMatrixWorld(true);
  const vrCam = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
  vrCam.position.set(0, 1.6, 0);
  rig.add(vrCam);
  const eyeProj = new THREE.PerspectiveCamera(90, 1, 0.05, 200);
  const mkEye = (ox) => {
    const c = new THREE.PerspectiveCamera();
    c.matrix.makeTranslation(ox, 1.6, 0);
    c.matrixWorld.multiplyMatrices(rig.matrixWorld, c.matrix);
    c.projectionMatrix.copy(eyeProj.projectionMatrix);
    c.projectionMatrixInverse.copy(eyeProj.projectionMatrixInverse);
    return c;
  };
  const cl = mkEye(-0.032), cr = mkEye(0.032);
  const camXR = new THREE.PerspectiveCamera();
  camXR.cameras = [cl, cr];
  const xr = {
    isPresenting: true, calls: 0,
    getCamera: () => camXR,
    updateCamera() {
      this.calls++;
      // odwzorowanie three r160 WebXRManager.updateCamera + setProjectionFromUnion (IPD z pozycji w świecie = mm, near/far z projekcji = metry)
      camXR.matrixWorld.copy(rig.matrixWorld).multiply(cl.matrix);
      camXR.matrixWorldInverse.copy(camXR.matrixWorld).invert();
      const ipd = new THREE.Vector3().setFromMatrixPosition(cl.matrixWorld).distanceTo(new THREE.Vector3().setFromMatrixPosition(cr.matrixWorld));
      const pL = cl.projectionMatrix.elements, pR = cr.projectionMatrix.elements;
      const near = pL[14] / (pL[10] - 1), far = pL[14] / (pL[10] + 1);
      const topFov = (pL[9] + 1) / pL[5], bottomFov = (pL[9] - 1) / pL[5];
      const leftFov = (pL[8] - 1) / pL[0], rightFov = (pR[8] + 1) / pR[0];
      const left = near * leftFov, right = near * rightFov;
      const zOffset = ipd / (-leftFov + rightFov), xOffset = zOffset * -leftFov;
      camXR.matrixWorld.decompose(camXR.position, camXR.quaternion, camXR.scale);
      camXR.translateX(xOffset); // three: translateX/Z w jednostkach świata (mm)
      camXR.translateZ(zOffset);
      camXR.matrixWorld.compose(camXR.position, camXR.quaternion, camXR.scale);
      camXR.matrixWorldInverse.copy(camXR.matrixWorld).invert();
      const near2 = near + zOffset, far2 = far + zOffset;
      camXR.projectionMatrix.makePerspective(left - xOffset, right + (ipd - xOffset), topFov * far / far2 * near2, bottomFov * far / far2 * near2, near2, far2);
      camXR.projectionMatrixInverse.copy(camXR.projectionMatrix).invert();
    }
  };
  const scene = { renderer: { xr } };
  const upd = new Function('scene', 'vrCam', 'THREE', 'tmpMat', src + '\nreturn updateXrCameraUnion;')(scene, vrCam, THREE, new THREE.Matrix4());
  const farOf = () => { const p = camXR.projectionMatrix.elements; return p[14] / (p[10] + 1); };
  const frustum = () => new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camXR.projectionMatrix, camXR.matrixWorldInverse));
  const front = new THREE.Vector3(287, 1600, 693 - 2000); // 2 m przed graczem w pokoju (mm)
  const behind = new THREE.Vector3(287, 1600, 693 + 4000); // 4 m za graczem
  // stan "z three" (przed naszą poprawką): far w mm (≈232) → pokój wycięty
  xr.updateCamera();
  assert.ok(farOf() > 100 && farOf() < 1000, 'three r160 z rigiem skalowanym daje far ≈ 232 (mm zamiast metrów): ' + farOf());
  assert.equal(frustum().containsPoint(front), false, 'z błędem three punkt 2 m przed graczem jest poza frustum (stąd brak pokoju w VR)');
  // po naszej poprawce
  upd();
  assert.ok(farOf() > 100, 'far po poprawce ma być w metrach (~200 m): ' + farOf());
  assert.equal(frustum().containsPoint(front), true, 'pokój 2 m przed graczem jest w frustum (renderowany)');
  assert.equal(frustum().containsPoint(new THREE.Vector3(287, 1600, 693 - 290)), true, 'punkt 0,29 m przed graczem w frustum (near ~0,08 m)');
  assert.equal(frustum().containsPoint(behind), false, 'punkt za graczem poza frustum');
});
