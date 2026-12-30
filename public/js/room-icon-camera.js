// S346: kamera miniaturek pokoi - widok WEWNATRZ pomieszczenia (wzorzec: kuchnia szawlowa).
// Dane i rozwiazywanie parametrow: room-icon-cam-data.js (czyste, bez three).
import * as THREE from 'three';
import { ROOM_ICON_CAM, ROOM_ICON_CAM_DEFAULT, resolveRoomIconCam } from './room-icon-cam-data.js';

export { ROOM_ICON_CAM, ROOM_ICON_CAM_DEFAULT, resolveRoomIconCam };

export function applyRoomIconCamera(scene, room, slug) {
  if (!scene || !scene.camera || !scene.controls || !room) return;
  const w = room.width || 3000, h = room.height || 2500, d = room.depth || 3000;
  const p = ROOM_ICON_CAM[slug] || {};
  const res = resolveRoomIconCam(slug, room);
  if (res.mode === 'int') {
    // S346: kamera w srodku pomieszczenia (wysokosc oczu, szeroki kat) - jak w kuchni szawlowej.
    const camPos = new THREE.Vector3(res.pos.x, res.pos.y, res.pos.z);
    const aim = new THREE.Vector3(res.aim.x, res.aim.y, res.aim.z);
    scene.camera.fov = res.fov;
    scene.camera.updateProjectionMatrix();
    scene.camera.position.copy(camPos);
    scene.controls.target.copy(aim);
    scene.camera.lookAt(aim);
    scene.controls.update();
    return;
  }
  // Wsteczna zgodnosc S311: zewnetrzny kadr 3/4 z gory (juz nie domyslny).
  const zoom = p.zoom != null ? p.zoom : 0.82;
  const el = ((p.el != null ? p.el : 12) * Math.PI) / 180;
  let az = ((p.az != null ? p.az : 20) * Math.PI) / 180;
  const target = new THREE.Vector3(
    p.tx != null ? p.tx : 0,
    h * (p.ty != null ? p.ty : 0.38),
    -(d * (p.tz != null ? p.tz : 0.05))
  );
  const radius = 0.5 * Math.sqrt(w * w + h * h + d * d) * zoom;
  const fov = ((scene.camera.fov || 50) * Math.PI) / 180;
  const aspect = Math.max(0.35, (window.innerWidth || 900) / (window.innerHeight || 625));
  const fitH = radius / Math.tan(fov / 2);
  const dist = Math.max(fitH, fitH / aspect);
  const cosEl = Math.cos(el), sinEl = Math.sin(el);
  const minAz = Math.asin(Math.min(0.95, (w / 2 + 80) / Math.max(1, dist * cosEl)));
  if (az >= 0) { if (minAz > az) az = minAz; } else if (-minAz < az) az = -minAz;
  const dir = new THREE.Vector3(Math.sin(az) * cosEl, sinEl, Math.cos(az) * cosEl);
  const pos = target.clone().addScaledVector(dir, dist);
  scene.camera.position.copy(pos);
  scene.controls.target.copy(target);
  scene.camera.lookAt(target);
  scene.controls.update();
}
