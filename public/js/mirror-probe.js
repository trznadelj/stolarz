// S275: czysta logika probki lustra (CubeCamera) - bez three.js, testowalna w Node.
// Wybiera najwieksze lustro w scenie i wylicza pozycje kamery probki (lekko przed tafla, po stronie pomieszczenia).
export function pickMirrorProbeTarget(entries, opts) {
  const o = opts || {};
  const offset = o.offset != null ? Number(o.offset) : 30;
  let best = null;
  for (const e of (entries || [])) {
    if (!e) continue;
    const area = Number(e.area) || 0;
    if (!(area > 0)) continue;
    if (!best || area > best.area) best = { e, area };
  }
  if (!best) return null;
  const e = best.e;
  const nx = Number(e.nx) || 0, ny = Number(e.ny) || 0, nz = Number(e.nz) || 0;
  return {
    x: (Number(e.cx) || 0) + nx * offset,
    y: (Number(e.cy) || 0) + ny * offset,
    z: (Number(e.cz) || 0) + nz * offset,
    area: best.area
  };
}

// Czy odswiezyc probe? Gdy brak probki, gdy przestawil sie wybrany lustro lub kamera
// (i minelo troche czasu od ostatniej probki - throttling, zeby nie renderowac CubeCamera co klatke).
export function shouldRefreshMirrorProbe(last, pose, camPos, now, opts) {
  const o = opts || {};
  const interval = o.interval != null ? Number(o.interval) : 200;
  const camMove = o.camMove != null ? Number(o.camMove) : 120;
  const poseMove = o.poseMove != null ? Number(o.poseMove) : 25;
  if (!last) return true;
  const t = Number(last.t) || 0;
  if ((Number(now) || 0) - t < interval) return false;
  if (!pose) return false;
  if (Math.hypot(pose.x - (last.px || 0), pose.y - (last.py || 0), pose.z - (last.pz || 0)) > poseMove) return true;
  if (camPos && Math.hypot(camPos.x - (last.cx || 0), camPos.y - (last.cy || 0), camPos.z - (last.cz || 0)) > camMove) return true;
  return false;
}

