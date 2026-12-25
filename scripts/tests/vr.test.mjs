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
  // S259b: przypisanie equirect w loadStudioHDR (tlo VR chronione osobno w setPhotoreal/updateSun)
  assert.ok(bgAssign.length >= 1, 'scene.js: oczekiwane przypisanie equirect (loadStudioHDR)');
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
  // Wspólny helper xr-camera.js (używany przez vr.js i ar.js)
  const { updateXrCameraUnion } = await import('../../public/js/xr-camera.js');
  assert.ok(/from '\.\/xr-camera\.js'/.test(VR_SRC), 'vr.js: ma importować wspólny xr-camera.js');
  assert.ok(VR_SRC.includes('function updateXrCameraUnion()') && VR_SRC.includes('updateXrCameraUnionShared(scene.renderer, vrCam);'), 'vr.js: wrapper updateXrCameraUnion ma wołać wspólny helper');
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
  const upd = () => updateXrCameraUnion(scene.renderer, vrCam);
  const farOf = () => { const p = camXR.projectionMatrix.elements; return p[14] / (p[10] + 1); };
  const frustum = () => new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camXR.projectionMatrix, camXR.matrixWorldInverse));
  const front = new THREE.Vector3(287, 1600, 693 - 2000); // 2 m przed graczem w pokoju (mm)
  const behind = new THREE.Vector3(287, 1600, 693 + 4000); // 4 m za graczem
  // stan "z three" (przed naszą poprawką): far w mm (≈232) → pokój wycięty
  xr.updateCamera();
  assert.ok(farOf() > 100 && farOf() < 1000, 'three r160 z rigiem skalowanym daje far ≈ 232 (mm zamiast metrów): ' + farOf());
  assert.equal(frustum().containsPoint(front), false, 'z błędem three punkt 2 m przed graczem jest poza frustum (stąd brak pokoju w VR)');
  // po naszej poprawce: view-space w mm (światło liczy zanik 1/d² w mm, jak w scenie), projekcja przeskalowana
  upd();
  const farMmOf = () => { const p = camXR.projectionMatrix.elements; return p[14] / (p[10] - p[11]); };
  const nearMmOf = () => { const p = camXR.projectionMatrix.elements; return p[14] / (p[10] + p[11]); };
  assert.ok(farMmOf() > 100000, 'far po poprawce ~200 m w mm (view-space w mm zamiast metrów): ' + farMmOf());
  assert.ok(nearMmOf() > 60 && nearMmOf() < 120, 'near po poprawce ~82 mm: ' + nearMmOf());
  const eyeScale = new THREE.Vector3();
  new THREE.Matrix4().copy(cl.matrixWorld).decompose(new THREE.Vector3(), new THREE.Quaternion(), eyeScale);
  assert.ok(Math.abs(eyeScale.x - 1) < 1e-6 && Math.abs(eyeScale.y - 1) < 1e-6, 'kamery oczu XR bez skali riga (1:1 mm): ' + eyeScale.toArray());
  const viewPt = new THREE.Vector3(287, 1600, 693 - 1000).applyMatrix4(cl.matrixWorldInverse);
  assert.ok(Math.abs(viewPt.z + 1000) < 60, 'view-space w mm (1 m przed graczem = z ≈ -1000): ' + viewPt.z);
  const ndcPt = viewPt.clone().applyMatrix4(cl.projectionMatrix);
  assert.ok(Math.abs(ndcPt.x) < 0.1 && Math.abs(ndcPt.y) < 0.1 && ndcPt.z > -1 && ndcPt.z < 1, 'punkt 1 m przed graczem w centrum klatki (projekcja przeskalowana poprawnie): ' + ndcPt.toArray());
  assert.equal(frustum().containsPoint(front), true, 'pokój 2 m przed graczem jest w frustum (renderowany)');
  assert.equal(frustum().containsPoint(new THREE.Vector3(287, 1600, 693 - 290)), true, 'punkt 0,29 m przed graczem w frustum (near ~0,08 m)');
  assert.equal(frustum().containsPoint(behind), false, 'punkt za graczem poza frustum');
});

// S106: VR — pełne tekstury i kolory jak w prezentacji (koniec z przepalonymi białymi ścianami i czerwonymi okleinami/kolizjami).
test('VR: wygląd jak w prezentacji (AgX + studio env + słońce ×1.65), bez przepalonego trybu Foto', () => {
  const start = SCENE_SRC.indexOf('export function setPhotoreal(');
  const end = SCENE_SRC.indexOf('export function updateGridVisibility', start);
  assert.ok(start >= 0 && end > start, 'scene.js: brak setPhotoreal/updateGridVisibility');
  const fnSrc = SCENE_SRC.slice(start, end);
  assert.ok(/if \(vrMode\) \{[\s\S]*?if \(!iconMode\) updateSun\(\);[\s\S]*?return;/.test(fnSrc), 'setPhotoreal w VR ma przejść od razu do updateSun (bez ACES 0.74/HDRI z trybu Foto)');
  assert.ok(/const vrDay = vrMode && !iconMode && !roomIconMode && !night;/.test(SCENE_SRC), 'updateSun: brak vrDay');
  assert.ok(/const presLook = vrDay \|\| \(!photoreal && !iconMode && !roomIconMode && !shareEnvTexture && store\.workMode === 'presentation' && !night\);/.test(SCENE_SRC), 'updateSun: VR dzień ma używać gałęzi presLook');
  const sunStart = SCENE_SRC.indexOf('function* updateSunSteps()');
  const vrBlock = SCENE_SRC.indexOf('if (vrMode && !iconMode && !roomIconMode) {', sunStart);
  const photoBlock = SCENE_SRC.indexOf('} else if (photoreal && !iconMode) {', vrBlock);
  assert.ok(vrBlock > sunStart && photoBlock > vrBlock, 'updateSun: blok VR ma omijać blok trybu Foto');
  const b = SCENE_SRC.slice(vrBlock, photoBlock);
  assert.ok(/scene\.environment = presEnvTexture;/.test(b), 'VR: środowisko studio (presEnvTexture)');
  assert.ok(/THREE\.AgXToneMapping/.test(b), 'VR: AgX tone mapping');
  assert.ok(/PRES_DAY\.exposure/.test(b), 'VR dzień: ekspozycja prezentacji');
  assert.ok(/AgXToneMapping[\s\S]*0\.95/.test(b), 'VR noc: łagodne nocne światło (nie czarne)');
  assert.ok(/\(\(vrMode \|\| presLook\) \? PRES_DAY\.dayMul : \(photoreal \? 1\.0 : 0\.85\)\)/.test(SCENE_SRC), 'updateDaylight: VR ma używać PRES_DAY.dayMul (jak prezentacja), nie ×1.0 trybu Foto');
});

test('VR: czyste materiały PBR — bez czerwonych oklein/kolizji, X-ray i obrysów krawędzi', async () => {
  const MATERIALS_SRC = await readFile(new URL('../../public/js/materials.js', import.meta.url), 'utf8');
  assert.ok(/export function setCleanMaterials\(v\) \{ cleanMaterials = !!v; \}/.test(MATERIALS_SRC), 'materials.js: brak setCleanMaterials');
  assert.ok(/if \(store\.xray && !cleanMaterials\)/.test(MATERIALS_SRC), 'materials.js: X-ray ma być wyłączony w VR');
  assert.ok(/export function setVrMode\(v\) \{[\s\S]*?setCleanMaterials\(vrMode\);[\s\S]*?\}/.test(SCENE_SRC), 'scene.js: setVrMode ma przełączać clean materials');
  assert.ok(/const mat = \(!iconMode && !vrMode && !window\.__stolarzCleanRender && \(el\.colliding \|\| el\.outOfRoom\)\)/.test(SCENE_SRC), 'VR: brak czerwonego materiału kolizji');
  assert.ok(/const colliding = !vrMode && !!\(el\.colliding \|\| el\.outOfRoom\);/.test(SCENE_SRC), 'VR: modele bez czerwonego tintu kolizji');
  assert.ok((SCENE_SRC.match(/addEdgeBands\(panel, el, iconMode \|\| vrMode\)/g) || []).length >= 4, 'VR: okleiny bez czerwonych surowych krawędzi (bandMat)');
  assert.ok(/if \(store\.edgeHighlight && !isConnType\(el\.type\) && !vrMode\) \{/.test(SCENE_SRC), 'VR: bez czarnych obrysów krawędzi');
  assert.ok(/connectionMeshes\.forEach\(\(m\) => \{ m\.visible = jointsVisible \|\| \(!vrMode && store\.xray\) \|\| m\.userData\.elId === selId; \}\);/.test(SCENE_SRC), 'VR: złącza bez wymuszania X-ray');
  const enter = VR_SRC.slice(VR_SRC.indexOf('export async function enterVR'));
  assert.ok(/scene\.setVrMode\(true\)[\s\S]*?scene\.setPhotoreal\(true\)[\s\S]*?scene\.buildScene\(\)/.test(enter), 'vr.js: enterVR ma przebudować meble w czystych materiałach VR');
  const restore = VR_SRC.slice(VR_SRC.indexOf('function restoreSaved'), VR_SRC.indexOf('function finishSession'));
  assert.ok(/scene\.setVrMode\(false\)[\s\S]*?scene\.setPhotoreal\(s\.photoreal\)[\s\S]*?scene\.buildScene\(\)/.test(restore), 'vr.js: restoreSaved ma przywrócić materiały diagnostyczne edytora');
  // w trakcie sesji XR nie zmieniamy rozmiaru canvasa ani RT kompozytora (psuło obraz na goglach)
  assert.ok(/if \(vrMode && renderer && renderer\.xr && renderer\.xr\.isPresenting\) return;/.test(SCENE_SRC), 'scene.js: updateSize ma nic nie robić podczas prezentacji XR');
  assert.ok(/if \(!vrMode\) \{\s*\n\s*if \(Math\.abs\(renderer\.getPixelRatio\(\) - q\.dpr\) > 1e-4\) renderer\.setPixelRatio\(q\.dpr\);/.test(SCENE_SRC), 'scene.js: applyQuality w VR nie rusza pixelRatio/kompozytora');
});

test('VR: panel jak tablet (nie zasłania widoku) i ruch drążkiem nie wchodzi w meble', () => {
  assert.ok(/new THREE\.PlaneGeometry\(0\.55, 0\.6875\)/.test(VR_SRC), 'vr.js: panel ma być mniejszy (0,55×0,69 m zamiast 0,8×1,0 m)');
  assert.ok(/panel\.position\.set\(0, 1\.32 - rig\.position\.y \/ 1000, -1\.55\)/.test(VR_SRC), 'vr.js: panel nisko i dalej przed graczem');
  const input = VR_SRC.slice(VR_SRC.indexOf('function processInputs'), VR_SRC.indexOf('function updateXrCameraUnion'));
  assert.ok(/if \(isPointFree\(nx, nz\)\) \{ rig\.position\.x = nx; rig\.position\.z = nz; \}/.test(input), 'vr.js: ruch ma sprawdzać wolny punkt (meble)');
  assert.ok(/else if \(isPointFree\(nx, rig\.position\.z\)\) rig\.position\.x = nx;/.test(input), 'vr.js: ślizg po X przy blokadzie');
});

test('VR start: cel spojrzenia to środek ciężkości mebli (duży mebel wygrywa z dekoracją), sufit nie blokuje startu', () => {
  const vrStartPose = loadVrStartPose();
  const room = { width: 4000, height: 2500, depth: 3500 };
  const boxes = [box(-1500, -1700, 1000, -1300), box(-1800, 900, -1700, 1000)];
  const s = vrStartPose(room, boxes, { x: -1000, y: 400, z: 900 });
  const w1 = 2500 * 400, w2 = 100 * 100;
  const cx = (-250 * w1 + -1750 * w2) / (w1 + w2), cz = (-1500 * w1 + 950 * w2) / (w1 + w2);
  const dx = cx - s.x, dz = cz - s.z, l = Math.hypot(dx, dz);
  const dot = (forward(s.yaw).x * dx + forward(s.yaw).z * dz) / l;
  assert.ok(dot > 0.999, 'gracz ma patrzeć na środek ciężkości mebli (nie na ścianę): yaw=' + s.yaw + ', dot=' + dot);
  assert.ok(/furnitureTarget\(\)/.test(VR_SRC), 'vr.js: brak furnitureTarget');
  assert.ok(/b\.max\.y > 60 && b\.min\.y < 1800/.test(VR_SRC), 'vr.js: lampy sufitowe (>1,8 m) nie mogą blokować wolnego miejsca startu');
});

test('VR: pierścień teleportu nie wypełnia widoku — mały, półprzezroczysty, ukryty blisko gracza i po teleporcie', () => {
  assert.ok(/MARKER_MIN_DIST = 600/.test(VR_SRC), 'vr.js: minimalny dystans celu teleportu 600 mm');
  assert.ok(/MARKER_RADIUS_IN = 90/.test(VR_SRC) && /MARKER_RADIUS_OUT = 135/.test(VR_SRC), 'vr.js: mniejszy pierścień (90–135 mm zamiast 140–200 mm)');
  assert.ok(/new THREE\.RingGeometry\(MARKER_RADIUS_IN, MARKER_RADIUS_OUT, 36\)/.test(VR_SRC), 'vr.js: mniejsza geometria pierścienia');
  assert.ok(/opacity = best\.valid \? 0\.55 : 0\.4/.test(VR_SRC), 'vr.js: półprzezroczysty pierścień (0,55 poprawny / 0,4 nieprawidłowy)');
  const tt = VR_SRC.slice(VR_SRC.indexOf('function teleportTargetFor'), VR_SRC.indexOf('function updateTeleportMarker'));
  assert.ok(/if \(!rig \|\| !c\) return null;/.test(tt), 'VR: brak pierścienia dla nieśledzonego kontrolera (brak pozy → dir.y ≈ 0)');
  assert.ok(/if \(dir\.y > -0\.30\) return null;/.test(tt), 'VR: pierścień tylko przy wyraźnym celowaniu w dół');
  assert.ok(/Math\.hypot\(p\.x - rig\.position\.x, p\.z - rig\.position\.z\) < MARKER_MIN_DIST\) return null;/.test(tt), 'VR: cel bliżej niż 0,6 m nie pokazuje pierścienia i nie teleportuje');
  assert.ok(/isPointFree\(p\.x, p\.z, 170\)/.test(tt), 'VR: mniejszy margines od mebli dla celu teleportu (więcej poprawnych celów)');
  const ut = VR_SRC.slice(VR_SRC.indexOf('function updateTeleportMarker'), VR_SRC.indexOf('function handlePanelUV'));
  assert.ok(/if \(nowMs\(\) < markerCooldownUntil\) \{ marker\.visible = false; return; \}/.test(ut), 'VR: po teleporcie chwilowa blokada pierścienia');
  const tp = VR_SRC.slice(VR_SRC.indexOf('function teleportTo'), VR_SRC.indexOf('function handlePanelUV'));
  assert.ok(/markerCooldownUntil = nowMs\(\) \+ 500;/.test(tp) && /if \(marker\) marker\.visible = false;/.test(tp), 'VR: po teleporcie pierścień znika');
});


// ===== S110: VR — interakcje spustem (drzwi/szuflady mebla, lampy, zasłony) =====
const s110Store = await import('../../public/js/store.js');
const s110Decor = await import('../../public/js/decorations.js');
const s110THREE = await import('three');

function s110Mesh(elId, x, y, z, w, h, d) {
  const m = new s110THREE.Mesh(new s110THREE.BoxGeometry(w, h, d), new s110THREE.MeshBasicMaterial());
  m.position.set(x, y, z);
  m.userData.elId = elId;
  m.updateMatrixWorld(true);
  return m;
}

function s110Ray(from, to) {
  const o = new s110THREE.Vector3(from[0], from[1], from[2]);
  const dir = new s110THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
  return new s110THREE.Raycaster(o, dir, 0, 4000); // 4 m — jak VR_INTERACT_FAR w vr.js
}

function s110ResetElements(els) {
  s110Store.setState(s110Store.emptyState());
  s110Store.state.elements.push(...els);
  return s110Store.state.elements;
}

// Prawdziwy blok vrActionFor/vrPickInteractive/vrApplyInteractive z scene.js (+ prawdziwy Raycaster three,
// prawdziwe predykaty lampy/zasłony i store); przełączniki lampy/zasłony odwzorowują toggleLamp/toggleCurtain.
function s110SceneHelpers() {
  const a = SCENE_SRC.indexOf('// --- S110: VR');
  const b = SCENE_SRC.indexOf('function applyLampBrightness', a);
  assert.ok(a >= 0 && b > a, 'scene.js: brak bloku interakcji VR (S110)');
  const src = SCENE_SRC.slice(a, b).replace(/^export /gm, '');
  const raycasterMeshes = [];
  const toggleLamp = (id) => {
    const el = s110Store.getEl(id);
    if (!el || !s110Decor.isLampElement(el)) return false;
    el.lightOn = el.lightOn === false; // jak scene.toggleLamp
    return true;
  };
  const toggleCurtain = (id) => {
    const el = s110Store.getEl(id);
    if (!el || !s110Decor.isCurtainElement(el)) return false;
    el.curtainOpen = !el.curtainOpen; // jak scene.toggleCurtain
    return true;
  };
  const f = new Function('store', 'isLampElement', 'isCurtainElement', 'toggleLamp', 'toggleCurtain', 'raycasterMeshes',
    src + '\nreturn { vrActionFor, vrPickInteractive, vrApplyInteractive };'
  )(s110Store, s110Decor.isLampElement, s110Decor.isCurtainElement, toggleLamp, toggleCurtain, raycasterMeshes);
  return Object.assign({ raycasterMeshes }, f);
}

function s110Const(name) {
  const m = VR_SRC.match(new RegExp('const ' + name + ' = ([0-9.]+)'));
  assert.ok(m, 'vr.js: brak stałej ' + name);
  return Number(m[1]);
}

// Prawdziwe funkcje vr.js (controllerRay, teleport, panel, interakcje, updateVrAim, onControllerSelect) w mocku:
// rig w skali 1000 jak w setupRig, kontrolery jako dzieci riga, panel i marker teleportu, prawdziwy raycaster.
function s110VrHarness(elements) {
  const a = VR_SRC.indexOf('const VR_INTERACT_FAR');
  const b = VR_SRC.indexOf('function handlePanelUV');
  assert.ok(a >= 0 && b > a, 'vr.js: brak bloku interakcji VR (S110)');
  const src = VR_SRC.slice(a, b) + '\n' + VR_SRC.slice(VR_SRC.indexOf('function onControllerSelect'), VR_SRC.indexOf('function readStick'));
  const THREE = s110THREE;
  const sc = s110SceneHelpers();
  s110ResetElements(elements);
  const rig = new THREE.Group();
  rig.scale.setScalar(1000); // jak setupRig: 1 m XR = 1000 mm sceny
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.6875), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  panel.position.set(0, 1.32, -1.55);
  rig.add(panel);
  const marker = new THREE.Mesh(new THREE.RingGeometry(90, 135, 12), new THREE.MeshBasicMaterial({ color: 0x44ff88, transparent: true, opacity: 0.55 }));
  marker.visible = false;
  const controllers = [];
  const state = { active: true, panelUVs: [] };
  const mockScene = {
    scene: { updateMatrixWorld() { rig.updateMatrixWorld(true); } },
    elementGroups: new Map(),
    controls: { target: { x: 0, y: 0, z: 0 } },
    vrPickInteractive: sc.vrPickInteractive,
    vrApplyInteractive: sc.vrApplyInteractive
  };
  const mockStore = { room: { width: 6000, height: 2600, depth: 6000 }, sun: {} };
  const handlePanelUV = (uv) => { state.panelUVs.push(uv); return true; };
  const f = new Function(
    'THREE', 'store', 'scene', 'active', 'rig', 'panel', 'marker', 'controllers', 'furnitureBoxes', 'raycaster', 'markerCooldownUntil',
    'handlePanelUV', 'tmpMat', 'tmpDir', 'tmpOrigin', 'MARKER_MIN_DIST', 'MARKER_MAX_RAY',
    src + '\nreturn { onControllerSelect, updateVrAim, updateTeleportMarker, panelHitFor, interactTargetFor, teleportTargetFor };'
  )(THREE, mockStore, mockScene, true, rig, panel, marker, controllers, [], new THREE.Raycaster(), 0, handlePanelUV,
    new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(), s110Const('MARKER_MIN_DIST'), s110Const('MARKER_MAX_RAY'));
  const addController = (x, y, z, rx) => {
    const c = new THREE.Group();
    c.position.set(x, y, z); // lokalnie riga, w metrach (skala riga 1000 → mm świata)
    c.rotation.x = rx || 0;
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0x9fd0ff }));
    line.scale.z = 3;
    c.add(line);
    c.userData._vrLine = line;
    rig.add(c);
    controllers.push(c);
    rig.updateMatrixWorld(true);
    return c;
  };
  return Object.assign({ rig, panel, marker, controllers, state, sc, addController, refresh: () => rig.updateMatrixWorld(true) }, f);
}

test('S110: VR spust — drzwi/szuflady mebla: cała szafka otwiera się i zamyka (jak „otwórz szafkę”), obca grupa bez zmian', () => {
  const els = s110ResetElements([
    { id: 'd1', type: 'door', groupId: 'g1', open: 0 },
    { id: 'd2', type: 'door', groupId: 'g1', open: 0 },
    { id: 's1', type: 'drawer', groupId: 'g1', open: 0 },
    { id: 'p1', type: 'panel', groupId: 'g1' },
    { id: 'd9', type: 'door', groupId: 'g2', open: 0 }
  ]);
  const sc = s110SceneHelpers();
  const door = s110Mesh('d1', 0, 900, 0, 500, 700, 18);
  const body = s110Mesh('p1', 0, 900, -300, 500, 700, 18);
  sc.raycasterMeshes.push(door, body);
  const rc = s110Ray([0, 1300, 1500], [0, 900, 0]); // z wysokości klatki gracza w drzwi szafki
  let t = sc.vrPickInteractive(rc);
  assert.ok(t && t.kind === 'open' && t.elId === 'd1', 'raycast w drzwi → akcja otwierania: ' + JSON.stringify(t && { kind: t.kind, elId: t.elId, ids: t.ids }));
  assert.deepEqual(t.ids.slice().sort(), ['d1', 'd2', 's1'], 'spust otwiera skrzydła i szuflady całej szafki (ta sama grupa)');
  assert.ok(t.distance > 1500 && t.distance < 1620, 'distance trafienia w drzwi (mm): ' + t.distance);
  assert.ok(sc.vrApplyInteractive(t), 'akcja wykonana');
  assert.equal(els.find((e) => e.id === 'd1').open, 1);
  assert.equal(els.find((e) => e.id === 'd2').open, 1);
  assert.equal(els.find((e) => e.id === 's1').open, 1, 'szuflada wysuwana razem z drzwiami');
  assert.equal(els.find((e) => e.id === 'd9').open, 0, 'druga szafka bez zmian');
  // ponowny spust — zamknij
  t = sc.vrPickInteractive(rc);
  assert.ok(t && t.kind === 'open');
  sc.vrApplyInteractive(t);
  assert.equal(els.find((e) => e.id === 'd1').open, 0);
  assert.equal(els.find((e) => e.id === 'd2').open, 0);
  assert.equal(els.find((e) => e.id === 's1').open, 0);
  // spust w korpus (bok szafki, element nieotwierany) też otwiera szafkę — po grupie
  sc.raycasterMeshes.length = 0;
  sc.raycasterMeshes.push(body);
  t = sc.vrPickInteractive(s110Ray([0, 1300, 1500], [0, 900, -300]));
  assert.ok(t && t.kind === 'open' && t.elId === 'p1', 'spust w korpus szafki → otwórz jej skrzydła: ' + JSON.stringify(t && { kind: t.kind, elId: t.elId }));
  sc.vrApplyInteractive(t);
  assert.equal(els.find((e) => e.id === 'd1').open, 1);
  assert.equal(els.find((e) => e.id === 'd9').open, 0);
});

test('S110: VR spust — lampa (lightOn) i zasłona (curtainOpen): ponowny spust cofa; nieinteraktywny mebel zasłania dalsze obiekty', () => {
  const els = s110ResetElements([
    { id: 'l1', type: 'model', model: 'lampka.glb', lightOn: true },
    { id: 'c1', type: 'appliance', appliance: 'curtains', curtainOpen: false },
    { id: 'pl1', type: 'model', model: 'kwiatek.glb' }
  ]);
  const sc = s110SceneHelpers();
  const lamp = s110Mesh('l1', 0, 1500, 0, 200, 300, 200);
  const curtain = s110Mesh('c1', 800, 1200, 0, 1000, 2200, 60);
  sc.raycasterMeshes.push(lamp, curtain);
  // lampa
  let rc = s110Ray([0, 1300, 1500], [0, 1500, 0]);
  let t = sc.vrPickInteractive(rc);
  assert.ok(t && t.kind === 'lamp' && t.elId === 'l1', 'spust w lampę → światło: ' + JSON.stringify(t && { kind: t.kind, elId: t.elId }));
  sc.vrApplyInteractive(t);
  assert.equal(els.find((e) => e.id === 'l1').lightOn, false, 'spust gasi lampę (lightOn=false)');
  sc.vrApplyInteractive(sc.vrPickInteractive(rc));
  assert.equal(els.find((e) => e.id === 'l1').lightOn, true, 'ponowny spust zapala lampę');
  // zasłona
  rc = s110Ray([800, 1300, 1500], [800, 1200, 0]);
  t = sc.vrPickInteractive(rc);
  assert.ok(t && t.kind === 'curtain' && t.elId === 'c1', 'spust w zasłonę → curtainOpen: ' + JSON.stringify(t && { kind: t.kind, elId: t.elId }));
  sc.vrApplyInteractive(t);
  assert.equal(els.find((e) => e.id === 'c1').curtainOpen, true, 'spust rozsuwa zasłonę');
  sc.vrApplyInteractive(sc.vrPickInteractive(rc));
  assert.equal(els.find((e) => e.id === 'c1').curtainOpen, false, 'ponowny spust zasuwa zasłonę');
  // kwiatek (nieinteraktywny) przed lampą zasłania ją — brak przestrzelenia w lampę za nim
  const plant = s110Mesh('pl1', 0, 1400, 300, 300, 500, 300);
  sc.raycasterMeshes.push(plant);
  assert.equal(sc.vrPickInteractive(s110Ray([0, 1300, 1500], [0, 1500, 0])), null, 'pierwszy trafiony mebel nieinteraktywny zasłania lampę za nim');
  assert.equal(sc.vrApplyInteractive(null), null);
  assert.equal(els.find((e) => e.id === 'l1').lightOn, true, 'lampa za kwiatkiem bez zmian');
});

test('S110: VR spust — ukryte elementy (warstwa/rodzic) są pomijane w raycaście', () => {
  s110ResetElements([{ id: 'd1', type: 'door', groupId: 'g1', open: 0 }]);
  const sc = s110SceneHelpers();
  const grp = new s110THREE.Group();
  const door = s110Mesh('d1', 0, 900, 0, 500, 700, 18);
  grp.add(door);
  sc.raycasterMeshes.push(door);
  const rc = s110Ray([0, 1300, 1500], [0, 900, 0]);
  assert.equal(sc.vrPickInteractive(rc).elId, 'd1');
  grp.visible = false; // cała grupa elementu ukryta (np. warstwa)
  assert.equal(sc.vrPickInteractive(rc), null, 'ukryty rodzic (warstwa) wyłącza element z interakcji');
  grp.visible = true;
  door.visible = false;
  assert.equal(sc.vrPickInteractive(rc), null, 'ukryta siatka nie łapie spustu');
});

test('S110: VR spust (onControllerSelect): celowanie w drzwi → zielona linia i skrócony laser, spust otwiera/zamyka szafkę bez teleportu; panel VR nadal klikalny', () => {
  const h = s110VrHarness([
    { id: 'd1', type: 'door', groupId: 'g1', open: 0 },
    { id: 'd2', type: 'door', groupId: 'g1', open: 0 }
  ]);
  h.sc.raycasterMeshes.push(s110Mesh('d1', 500, 1200, 0, 500, 700, 18));
  // kontroler z boku panelu (panel wisi na x ∈ [-275, 275] przed graczem), celuje w drzwi szafki
  const c = h.addController(0.5, 1.3, 0.8, Math.atan2(-100, 800));
  h.refresh();
  h.updateVrAim(0);
  const line = c.userData._vrLine;
  assert.equal(line.material.color.getHex(), 0x6dff9c, 'linia zielona nad obiektem interaktywnym');
  assert.ok(line.scale.z > 0.7 && line.scale.z < 0.85, 'linia skrócona do celu (m): ' + line.scale.z);
  assert.ok(c.userData.vrHover && c.userData.vrHover.kind === 'open', 'cel zapamiętany w hover (marker teleportu go pomija)');
  h.onControllerSelect(c);
  assert.equal(s110Store.getEl('d1').open, 1, 'spust otwiera skrzydło (el.open)');
  assert.equal(s110Store.getEl('d2').open, 1, 'i drugie skrzydło szafki');
  assert.ok(Math.hypot(h.rig.position.x, h.rig.position.z) < 1e-6, 'spust na drzwi nie teleportuje');
  h.onControllerSelect(c);
  assert.equal(s110Store.getEl('d1').open, 0, 'ponowny spust zamyka');
  assert.equal(s110Store.getEl('d2').open, 0);
  // celowanie w panel VR (kontroler na wprost panelu): panel ma pierwszeństwo i obsługuje przycisk (uv)
  const cp = h.addController(0.1, 1.32, 0, 0);
  h.refresh();
  h.updateVrAim(1);
  assert.equal(cp.userData.vrPanel, true);
  assert.equal(cp.userData.vrHover, null);
  assert.equal(cp.userData._vrLine.material.color.getHex(), 0x9fd0ff, 'panel nie podświetla lasera na zielono');
  h.onControllerSelect(cp);
  assert.equal(h.state.panelUVs.length, 1, 'spust w panel VR nadal obsługuje jego przyciski (uv)');
  assert.equal(s110Store.getEl('d1').open, 0, 'panel nie otwiera drzwi');
});

test('S110: VR spust (onControllerSelect): lampa → lightOn, zasłona → curtainOpen', () => {
  const h = s110VrHarness([
    { id: 'l1', type: 'model', model: 'lampka.glb', lightOn: true },
    { id: 'c1', type: 'appliance', appliance: 'curtains', curtainOpen: false }
  ]);
  h.sc.raycasterMeshes.push(s110Mesh('l1', 500, 1500, 0, 200, 300, 200));
  h.sc.raycasterMeshes.push(s110Mesh('c1', -700, 1200, 0, 1000, 2200, 60));
  // lampa (z boku panelu, w górę)
  const cl = h.addController(0.5, 1.3, 0.8, Math.atan2(200, 800));
  h.refresh();
  h.updateVrAim(0);
  assert.equal(cl.userData.vrHover && cl.userData.vrHover.kind, 'lamp', 'kontroler celuje w lampę');
  assert.equal(cl.userData._vrLine.material.color.getHex(), 0x6dff9c, 'linia zielona nad lampą');
  h.onControllerSelect(cl);
  assert.equal(s110Store.getEl('l1').lightOn, false, 'spust gasi lampę (lightOn)');
  h.onControllerSelect(cl);
  assert.equal(s110Store.getEl('l1').lightOn, true, 'ponowny spust zapala lampę');
  // zasłona po lewej
  const cc = h.addController(-0.7, 1.3, 0.8, Math.atan2(-100, 800));
  h.refresh();
  h.updateVrAim(1);
  assert.equal(cc.userData.vrHover && cc.userData.vrHover.kind, 'curtain', 'kontroler celuje w zasłonę');
  assert.equal(cc.userData._vrLine.material.color.getHex(), 0x6dff9c, 'linia zielona nad zasłoną');
  h.onControllerSelect(cc);
  assert.equal(s110Store.getEl('c1').curtainOpen, true, 'spust rozsuwa zasłonę (curtainOpen)');
  h.onControllerSelect(cc);
  assert.equal(s110Store.getEl('c1').curtainOpen, false, 'ponowny spust zasuwa zasłonę');
});

test('S110: VR spust — priorytet: niska szuflada pod celem teleportu → akcja (bez teleportu); wolna podłoga → teleport i marker jak dotąd', () => {
  const h = s110VrHarness([{ id: 's1', type: 'drawer', groupId: 'g1', open: 0 }]);
  // szuflada nisko: promień w dół (dir.y ≈ -0.42) trafia w szufladę, a cel podłogowy (tło) jest prawidłowy
  const drawer = s110Mesh('s1', 500, 300, 0, 500, 200, 500);
  h.sc.raycasterMeshes.push(drawer);
  const c = h.addController(0.5, 1.3, 2.4, Math.atan2(-1000, 2150)); // cel: środek frontu szuflady (500, 300, 250)
  h.refresh();
  h.updateVrAim(0);
  assert.equal(c.userData.vrHover && c.userData.vrHover.kind, 'open', 'kontroler celuje w szufladę');
  const floorTp = h.teleportTargetFor(c);
  assert.ok(floorTp && floorTp.valid, 'w tle jest prawidłowy cel teleportu (inaczej test nic nie sprawdza): ' + JSON.stringify(floorTp && floorTp.point));
  h.updateTeleportMarker();
  assert.equal(h.marker.visible, false, 'nad obiektem interaktywnym nie pokazujemy pierścienia teleportu');
  h.onControllerSelect(c);
  assert.equal(s110Store.getEl('s1').open, 1, 'spust otwiera szufladę');
  assert.ok(Math.hypot(h.rig.position.x, h.rig.position.z) < 1e-6, 'mimo celu w podłodze akcja ma pierwszeństwo przed teleportem');
  // ta sama szuflada ukryta → raycast nic nie łapie, linia wraca do zwykłego wyglądu, działa teleport
  drawer.visible = false;
  h.refresh();
  h.updateVrAim(0);
  assert.equal(c.userData.vrHover, null);
  assert.equal(c.userData._vrLine.material.color.getHex(), 0x9fd0ff, 'po odsunięciu od obiektu linia wraca do zwykłego koloru');
  assert.equal(c.userData._vrLine.scale.z, 3, 'i do długości 3 m');
  h.updateTeleportMarker();
  assert.equal(h.marker.visible, true, 'nad wolną podłogą pierścień teleportu nadal się pokazuje');
  assert.ok(Math.abs(h.marker.position.x - 500) < 1 && Math.abs(h.marker.position.z - (-395)) < 6, 'pierścień na celu podłogowym: ' + h.marker.position.x + ',' + h.marker.position.z);
  assert.equal(h.marker.material.color.getHex(), 0x44ff88, 'pierścień zielony (poprawny cel)');
  h.onControllerSelect(c);
  assert.ok(Math.abs(h.rig.position.x - 500) < 1 && Math.abs(h.rig.position.z - (-395)) < 6, 'spust na podłogę teleportuje rig: ' + h.rig.position.x + ',' + h.rig.position.z);
  h.updateTeleportMarker();
  assert.equal(h.marker.visible, false, 'po teleporcie pierścień znika (cooldown)');
});

test('S110: vr.js — kolejność w klatce: celowanie przed markerem teleportu; priorytety spustu panel → interakcja → teleport', () => {
  assert.ok(/if \(controllers\.length\) updateVrAim\(frameCount % controllers\.length\);\s*\n\s*updateTeleportMarker\(\);/.test(VR_SRC), 'vrFrame: updateVrAim przed updateTeleportMarker');
  assert.ok(/if \(ud\.vrHover \|\| ud\.vrPanel\) continue;/.test(VR_SRC), 'marker teleportu pomija kontroler nad obiektem interaktywnym/panel');
  const sel = VR_SRC.slice(VR_SRC.indexOf('function onControllerSelect'), VR_SRC.indexOf('function readStick'));
  const iPanel = sel.indexOf('panelHitFor(c)');
  const iInter = sel.indexOf('interactTargetFor(c)');
  const iTele = sel.indexOf('teleportTargetFor(c)');
  assert.ok(iPanel >= 0 && iInter > iPanel && iTele > iInter, 'onControllerSelect: panel → interakcja → teleport');
  assert.ok(/if \(act\) \{[\s\S]*?return;[\s\S]*?\}\s*\n\s*const target = teleportTargetFor\(c\);/.test(sel), 'trafienie obiektu interaktywnego kończy spust (bez teleportu)');
  assert.ok(/VR_INTERACT_FAR = 4000/.test(VR_SRC), 'zasięg spustu 4 m (laser 3 m)');
  assert.ok(/line\.scale\.z = Math\.max\(0\.05, Math\.min\(VR_LINE_LEN,/.test(VR_SRC), 'laser skrócony do celu interaktywnego');
});
