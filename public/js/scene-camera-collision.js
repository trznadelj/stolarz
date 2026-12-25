// S284: kolizja kamery ze ścianami pomieszczenia (wycięte z scene.js).
// Kolizja kamery ze ścianami pomieszczenia (gdy włączona detekcja kolizji).
// Ściany blokują, ale otwarte drzwi/brama pozwalają przejść.
export function roomBox(room) {
  const r = room;
  if (!r || !r.width || !r.depth) return null;
  return { hw: r.width / 2, hd: r.depth / 2, hh: r.height || 2400, w: r.width, d: r.depth };
}
export function openDoorGap(wall, lateral, camY, rb, openings) {
  if (!rb) return false;
  for (const o of (openings || [])) {
    if (o.type !== 'door' && o.type !== 'garage') continue;
    if (o.wall !== wall) continue;
    if (!(o.open > 0.5)) continue; // tylko otwarte drzwi przepuszczają
    const doorW = o.type === 'garage' ? 2600 : 900;
    const doorH = o.type === 'garage' ? 2200 : 2000;
    const len = (wall === 'front' || wall === 'back') ? rb.w : rb.d;
    const c = ((o.pos || 0.5) - 0.5) * len;
    if (Math.abs(lateral - c) <= doorW / 2 - 20 && camY < doorH) return true;
  }
  return false;
}
export function clampCameraY(camera, room) {
  const rb = roomBox(room);
  if (!rb) return;
  const margin = 60;
  if (camera.position.y < margin) camera.position.y = margin;
  if (camera.position.y > rb.hh - margin) camera.position.y = rb.hh - margin;
}
export function collideCameraWalls(camera, room, openings) {
  const rb = roomBox(room);
  if (!rb) return;
  const margin = 60;
  const p = camera.position;
  if (p.x < -rb.hw + margin && !openDoorGap('left', p.z, p.y, rb, openings)) p.x = -rb.hw + margin;
  if (p.x > rb.hw - margin && !openDoorGap('right', p.z, p.y, rb, openings)) p.x = rb.hw - margin;
  if (p.z < -rb.hd + margin && !openDoorGap('back', p.x, p.y, rb, openings)) p.z = -rb.hd + margin;
  if (p.z > rb.hd - margin && !openDoorGap('front', p.x, p.y, rb, openings)) p.z = rb.hd - margin;
}
