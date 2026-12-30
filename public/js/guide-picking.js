// S417: trafianie w linie pomocnicze na ekranie (tolerancja ~7 px, jak GUIDE_HIT_TOL_PX).
import * as THREE from 'three';
import { GUIDE_EXTENT, guideEndpoints } from './guides.js';

export const GUIDE_PICK_TOL_PX = 7;

// Odleglosc punktu od odcinka w 2D (px).
export function pointSegmentDistPx(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 1e-9) {
    t = ((px - ax) * dx + (py - ay) * dy) / len2;
    if (t < 0) t = 0; else if (t > 1) t = 1;
  }
  const cx = ax + dx * t, cy = ay + dy * t;
  return Math.hypot(px - cx, py - cy);
}

// Rzut odcinka prowadnicy do wspolrzednych viewportu (px). Odcina przy bliskiej plaszczyznie kamery.
// view: { w, h, px, py } - px/py to kursor wzgledem viewportu (kwadrant w widoku 2x2).
export function projectGuideSegment(guide, cam, view) {
  if (!guide || !cam || !view) return null;
  const ep = guideEndpoints(guide, GUIDE_EXTENT);
  if (!ep) return null;
  const near = cam.near != null ? cam.near : 0.1;
  const a = new THREE.Vector3(ep.a.x, ep.a.y, ep.a.z).applyMatrix4(cam.matrixWorldInverse);
  const b = new THREE.Vector3(ep.b.x, ep.b.y, ep.b.z).applyMatrix4(cam.matrixWorldInverse);
  const da = a.z + near, db = b.z + near;
  // W przestrzeni kamery widok jest w strone -z; widoczne punkty maja z < -near, czyli da = z + near < 0.
  if (da >= 0 && db >= 0) return null;
  let p = a, q = b;
  if (da >= 0) p = a.clone().lerp(b, da / (da - db));
  else if (db >= 0) q = b.clone().lerp(a, db / (db - da));
  const pa = p.clone().applyMatrix4(cam.projectionMatrix);
  const pb = q.clone().applyMatrix4(cam.projectionMatrix);
  const toX = (x) => (x * 0.5 + 0.5) * view.w;
  const toY = (y) => (-y * 0.5 + 0.5) * view.h;
  return { ax: toX(pa.x), ay: toY(pa.y), bx: toX(pb.x), by: toY(pb.y) };
}

// Najblizsza linia pomocnicza pod kursorem (do tolerancji px). Zwraca { id, distPx, guide } albo null.
export function pickGuideAtScreen(guides, cam, view, tolPx) {
  const tol = tolPx == null ? GUIDE_PICK_TOL_PX : tolPx;
  if (!Array.isArray(guides) || !cam || !view) return null;
  let best = null;
  guides.forEach((g) => {
    if (!g || !g.id) return;
    const seg = projectGuideSegment(g, cam, view);
    if (!seg) return;
    const d = pointSegmentDistPx(view.px, view.py, seg.ax, seg.ay, seg.bx, seg.by);
    if (d <= tol && (!best || d < best.distPx)) best = { id: g.id, distPx: d, guide: g };
  });
  return best;
}
