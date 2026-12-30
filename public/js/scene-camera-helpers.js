import * as THREE from 'three';
import { bodyBox } from './scene-mesh-helpers.js';

export function makeOrthoCam() { return new THREE.OrthographicCamera(-1000, 1000, 1000, -1000, 10, 40000); }

export function orthoBasis(cam) {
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
export function zoomOrthoToCursor(cam, target, ndcX, ndcY, factor) {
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

// S284: zbliżenie kamery na element + punkt zaczepienia (przeniesione z scene.js).
// Kamera blizej wskazanego elementu (klik w blad DRC itp.)
export function focusElement(id, elementGroups, perspCam, controls, activeView) {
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


export function elementAnchor(id, elementGroups, getEl) {
  const g = elementGroups.get(id);
  const el = getEl(id);
  if (!g || !el) return null;
  // S336/S337: X/Y/Z = czysty bbox elementu (bez okuć: zawiasy, uchwyty, bolce podpółkowe, prowadnice nie przesuwają narożnika).
  let b = bodyBox(g);
  if (b.isEmpty()) b = new THREE.Box3().setFromObject(g);
  return {
    corner: { x: b.min.x, y: b.min.y, z: b.min.z },
    offset: { x: el.transform.x - b.min.x, y: el.transform.y - b.min.y, z: el.transform.z - b.min.z }
  };
}
