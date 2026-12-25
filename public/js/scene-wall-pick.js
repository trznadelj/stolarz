import * as THREE from 'three';

// Wybiera ścianę i miejsce (wzdłuż ściany) dla nowego obrazu: promień ze środka widoku kamery
// w ściany pokoju; gdy nie trafi (okno/drzwi), bierze ścianę na wprost kamery i rzutuje na jej płaszczyznę.
export function pickWallHangSpot(store, camera, wallMeshes, controls) {
  const room = store.room || {};
  const W = Math.max(400, Number(room.width) || 3000);
  const D = Math.max(400, Number(room.depth) || 4000);
  const th = 20;
  const faceZ = D / 2 - th, faceX = W / 2 - th;
  let wall = 'back', along = 0;
  const cam = camera;
  if (cam) {
    if (cam.updateMatrixWorld) cam.updateMatrixWorld();
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
    if (Math.abs(dir.z) >= Math.abs(dir.x)) wall = dir.z < 0 ? 'back' : 'front';
    else wall = dir.x < 0 ? 'left' : 'right';
    const origin = cam.position.clone();
    let hitPoint = null;
    if (wallMeshes && wallMeshes.length) {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(0, 0), cam);
      const list = wallMeshes.filter((m) => m && m.isMesh && m.userData && m.userData.wallNormal && Math.abs(m.userData.wallNormal.y || 0) < 0.5);
      const hits = rc.intersectObjects(list, false);
      if (hits && hits.length) {
        for (const h of hits) {
          if (!h.point) continue;
          const cand = [
            { w: 'back', d: Math.abs(h.point.z + faceZ) },
            { w: 'front', d: Math.abs(h.point.z - faceZ) },
            { w: 'left', d: Math.abs(h.point.x + faceX) },
            { w: 'right', d: Math.abs(h.point.x - faceX) }
          ].sort((a, b) => a.d - b.d);
          // Tylko ściana od strony widoku (kamera 3/4 stoi często za bliską ścianą — jej trafienie ignorujemy).
          if (cand[0].d < 40 && cand[0].w === wall) {
            hitPoint = h.point;
            break;
          }
        }
      }
    }
    if (hitPoint) {
      along = (wall === 'left' || wall === 'right') ? hitPoint.z : hitPoint.x;
    } else {
      let t = null;
      if (wall === 'back' && dir.z < -1e-6) t = (-faceZ - origin.z) / dir.z;
      else if (wall === 'front' && dir.z > 1e-6) t = (faceZ - origin.z) / dir.z;
      else if (wall === 'left' && dir.x < -1e-6) t = (-faceX - origin.x) / dir.x;
      else if (wall === 'right' && dir.x > 1e-6) t = (faceX - origin.x) / dir.x;
      if (t != null && t > 0) {
        const p = origin.clone().add(dir.clone().multiplyScalar(t));
        along = (wall === 'left' || wall === 'right') ? p.z : p.x;
      } else {
        const tgt = (controls && controls.target) ? controls.target : new THREE.Vector3(0, 0, 0);
        along = (wall === 'left' || wall === 'right') ? tgt.z : tgt.x;
      }
    }
  }
  return { wall, along };
}
