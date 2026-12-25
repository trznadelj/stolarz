// S311: kamera miniaturek pokoi — wspólny kadr 3/4 z góry (wzór: kuchnia szałwiowa).
// Domyślnie: 20° w bok i 12° w górę od celu (sufit widoczny), odległość z półprzekątnej pokoju;
// ściany bliższe kamerze ukrywa updateRoomVisibility -> przekrój wnętrza.
// Nadpisania per slug: az/el (stopnie), zoom (mnożnik odległości), tx/ty/tz (cel);
// az < 0 = kamera z lewej strony (ukryta ściana lewa); 'int' = kamera wewnątrz przy wejściu (px/py/pz, tx/ty/tz, fov).
import * as THREE from 'three';

export const ROOM_ICON_CAM = {
  'sypialnia': { az: -22 },        // szafa przy prawej ścianie nie zasłania łóżka
  'nastolatek': { az: -22 },       // szafa przy prawej ścianie nie zasłania pokoju
  'lazienka': { az: -22 },         // prysznic przy prawej ścianie
  'przedpokoj': { az: -22 },       // drzwi na prawej ścianie widoczne, nie w kadrze środkowym
  'kuchnia-szawlowa': { int: 1, fov: 75, py: 0.76, pz: 0.43, ty: 0.45, tz: -0.25 } // kadr wnętrza kuchni szałwiowej
};

export function applyRoomIconCamera(scene, room, slug) {
  if (!scene || !scene.camera || !scene.controls || !room) return;
  const w = room.width || 3000, h = room.height || 2500, d = room.depth || 3000;
  const p = ROOM_ICON_CAM[slug] || {};
  if (p.int) {
    // S311: kadr wnętrza jak w kuchni szałwiowej — kamera w środku przy wejściu, na wysokości ~1,8 m, szeroki kąt.
    const camPos = new THREE.Vector3(w * (p.px != null ? p.px : 0), h * (p.py != null ? p.py : 0.72), d * (p.pz != null ? p.pz : 0.46));
    const aim = new THREE.Vector3(w * (p.tx != null ? p.tx : 0), h * (p.ty != null ? p.ty : 0.42), d * (p.tz != null ? p.tz : -0.15));
    scene.camera.fov = p.fov != null ? p.fov : 58;
    scene.camera.updateProjectionMatrix();
    scene.camera.position.copy(camPos);
    scene.controls.target.copy(aim);
    scene.camera.lookAt(aim);
    scene.controls.update();
    return;
  }
  const zoom = p.zoom != null ? p.zoom : 0.82;
  const el = ((p.el != null ? p.el : 12) * Math.PI) / 180; // S311: 12° — sufit zostaje widoczny (kadr jak w kuchni szałwiowej)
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
  // ściana prawa (+x) i przednia (+z) mają być bliżej kamery niż ich płaszczyzny, żeby updateRoomVisibility je ukryło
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
