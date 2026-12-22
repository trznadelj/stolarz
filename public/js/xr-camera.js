import * as THREE from 'three';

// Wspolna naprawa kamery XR (WebXR) dla VR (vr.js, S105/S106) i AR (ar.js, S109).
// Scena jest w milimetrach, a rig XR ma skale 1000 (1 m XR = 1000 mm).
// three r160: WebXRManager.updateCamera ustawia kamery oczu w swiecie jako rig.matrixWorld * view.matrix,
// a rig ma skale 1000 (mm). Macierz widoku (matrixWorldInverse) ma wtedy skale 1/1000 -> wspolrzedne widoku
// sa w METRACH, a swiatlo (punktowe/reflektorowe z zanikiem 1/d^2) liczy odleglosci w jednostkach widoku.
// Intensywnosci swiatel w scenie sa dobrane do MILIMETROW, wiec w XR dawaly ~10^6x za jasne swiatlo
// (przepalone biele scian/szafek, znikajace tekstury). Dlatego budujemy kamery XR w milimetrach (bez skali riga):
// view-space w mm, macierze projekcji przeskalowane z metrow, a union-kamera (culling) liczona spojnie w mm.
// S112: AR na telefonie (immersive-ar) ma JEDEN widok (mono) — wczesniej funkcja wymagala 2 kamer i wracala
// wczesniej, wiec w AR fix w ogole nie dzialal (ekran na bialo). Mono obslugujemy tak samo, bez offsetu IPD.
const tmpMat = new THREE.Matrix4();

function scaleOf(m) {
  const e = m.elements;
  return Math.hypot(e[0], e[1], e[2]);
}

export function updateXrCameraUnion(R, cam) {
  if (!R || !R.xr || !cam || !R.xr.isPresenting) return null;
  R.xr.updateCamera(cam);
  const camXR = R.xr.getCamera ? R.xr.getCamera() : null;
  const cams = camXR && camXR.cameras ? camXR.cameras : null;
  if (!cams || !cams.length) return null;

  // rig bez skali: pozycja/obrot w mm (skala riga 1000 sluzy panelowi i kontrolerom w metrach XR)
  const rig = cam.parent;
  const rigPos = new THREE.Vector3(), rigQuat = new THREE.Quaternion(), rigScale = new THREE.Vector3();
  if (rig) rig.matrixWorld.decompose(rigPos, rigQuat, rigScale);
  const rigM = new THREE.Matrix4().compose(rigPos, rigQuat, new THREE.Vector3(1, 1, 1));
  const fixEye = (eye) => {
    const local = new THREE.Matrix4().copy(eye.matrix);
    local.elements[12] *= 1000; local.elements[13] *= 1000; local.elements[14] *= 1000; // pozycja XR (m) -> mm
    eye.matrixWorld.multiplyMatrices(rigM, local);
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    const pe = eye.projectionMatrix.elements;
    for (let i = 0; i < 12; i++) pe[i] *= 0.001; // projekcja: view-space metry -> mm (kolumny X/Y/Z)
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
  };

  // AR (telefon): 1 widok (mono). Bez IPD — kamera XR w mm i ta sama macierz projekcji.
  if (cams.length === 1) {
    const c = cams[0];
    fixEye(c);
    camXR.matrixWorld.copy(c.matrixWorld);
    camXR.matrixWorldInverse.copy(c.matrixWorldInverse);
    camXR.projectionMatrix.copy(c.projectionMatrix);
    camXR.projectionMatrixInverse.copy(c.projectionMatrixInverse);
    return { views: 1, applied: true, eyeScale: scaleOf(c.matrixWorld) };
  }
  if (cams.length !== 2) {
    return { views: cams.length, applied: false, eyeScale: cams[0] ? scaleOf(cams[0].matrixWorld) : 0 };
  }

  const cl = cams[0], cr = cams[1];
  const eL = cl.matrix.elements, eR = cr.matrix.elements;
  const ipd = Math.hypot(eL[12] - eR[12], eL[14] - eR[14]); // metry (lokalne pozycje oczu w XR)
  if (!(ipd > 1e-5)) return { views: 2, applied: false, eyeScale: scaleOf(cl.matrixWorld) };
  const pL = cl.projectionMatrix.elements, pR = cr.projectionMatrix.elements;
  const near = pL[14] / (pL[10] - 1);
  const far = pL[14] / (pL[10] + 1);
  if (!(near > 0) || !(far > near)) return { views: 2, applied: false, eyeScale: scaleOf(cl.matrixWorld) };
  const topFov = (pL[9] + 1) / pL[5], bottomFov = (pL[9] - 1) / pL[5];
  const leftFov = (pL[8] - 1) / pL[0], rightFov = (pR[8] + 1) / pR[0];
  const left = near * leftFov, right = near * rightFov;
  const zOffset = ipd / (-leftFov + rightFov);
  const xOffset = zOffset * -leftFov;
  const near2 = near + zOffset, far2 = far + zOffset;

  fixEye(cl); fixEye(cr);

  // union-kamera (culling) w mm: oko lewe cofniete w lokalnych osiach X/Z o offsety XR (metry -> mm)
  camXR.matrixWorld.copy(cl.matrixWorld);
  tmpMat.makeTranslation(xOffset * 1000, 0, zOffset * 1000);
  camXR.matrixWorld.multiply(tmpMat);
  camXR.matrixWorldInverse.copy(camXR.matrixWorld).invert();
  const left2 = left - xOffset, right2 = right + (ipd - xOffset);
  const top2 = topFov * far / far2 * near2, bottom2 = bottomFov * far / far2 * near2;
  const proj = new THREE.Matrix4().makePerspective(left2, right2, top2, bottom2, near2, far2);
  const pe = proj.elements;
  for (let i = 0; i < 12; i++) pe[i] *= 0.001; // view-space w mm
  camXR.projectionMatrix.copy(proj);
  camXR.projectionMatrixInverse.copy(camXR.projectionMatrix).invert();
  return { views: 2, applied: true, eyeScale: scaleOf(cl.matrixWorld) };
}
