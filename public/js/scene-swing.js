import * as THREE from 'three';
import { doorSwingObstacles, drawerSlideLimit } from './door-swing.js';

// S326 (faza 3): pomocnicze obliczenia skrzydeł/szuflad (S182) — wycięte z scene.js.
export function swingBoxFor(id, swingBoxCache, elementWorldBox) {
  if (swingBoxCache.has(id)) return swingBoxCache.get(id);
  const b = elementWorldBox(id);
  swingBoxCache.set(id, b);
  return b;
}

// Maksymalny wysuw szuflady (mm) bez kolizji ze ścianą / innym meblem.
export function drawerMaxTravelFor(el, deps) {
  const { elementGroups, doorPivots, elementWorldBox, swingInputFor, drawerLimitCache } = deps;
  const travel = el && el.type === 'drawer' ? ((el.depth || 300) * 0.7) : 0;
  if (!el || el.type !== 'drawer') return travel;
  const hit = drawerLimitCache.get(el.id);
  if (hit !== undefined) return hit;
  const g = elementGroups.get(el.id);
  const pivot = doorPivots.get(el.id);
  if (!g || !pivot) return travel;
  const pz = pivot.position.z;
  pivot.position.z = 0;
  const closed = elementWorldBox(el.id);
  pivot.position.z = pz;
  if (!closed) return travel;
  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion);
  const len = Math.hypot(dir.x, dir.z) || 1;
  const obs = doorSwingObstacles(el, swingInputFor(el));
  const lim = drawerSlideLimit(closed, { x: dir.x / len, z: dir.z / len }, obs, { maxTravel: travel, step: 10 });
  drawerLimitCache.set(el.id, lim);
  return lim;
}
