import * as THREE from 'three';

// S326 (faza 3): ruch kamery WASD + skok (S250) — wycięte z scene.js.
let jumpVel = 0, jumpOffset = 0;
export function jump() { if (jumpVel === 0 && jumpOffset === 0) jumpVel = 40; }

// Ruch kamery WASD (jak w grze): W/S przód/tył, A/D obrót, Q/E przesuw lewo/prawo.
export function panCamera(deps) {
  const { walker, camera, controls, store, pressedKeys, clampCameraY, collideCameraWalls } = deps;
  if (walker) return; // S250: w trybie chodzenia ruch kamery robi walker (WASD/strzalki), nie orbitowy pan
  // skok (spacja): impuls w górę + grawitacja, jak podskok w FPS
  if (jumpVel !== 0 || jumpOffset !== 0) {
    jumpVel -= 3;
    jumpOffset += jumpVel;
    const before = camera.position.y;
    camera.position.y += jumpVel;
    if (store.collisionResist) clampCameraY(camera, store.room);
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
    if (store.collisionResist) collideCameraWalls(camera, store.room, store.openings);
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
