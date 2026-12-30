// S598: tap/klik w trybie chodzenia — trafienie elementu pod punktem ekranu (lampka, zasłona, przełącznik, kot).
// Raycast po siatkach sceny + tolerancja dotykowa (najbliższa lampka w promieniu 30 px), żeby tap na telefonie działał.
import * as THREE from 'three';
import * as store from './store.js';
import { isLampElement, isCurtainElement, isSwitchElement, isCatElement } from './decorations.js';

export function walkPickTap(opts) {
  const o = opts || {};
  const rect = o.rect, cam = o.camera, meshes = o.meshes || [];
  const cx = Number(o.clientX), cy = Number(o.clientY);
  if (!rect || !cam || !isFinite(cx) || !isFinite(cy)) return null;
  const visible = typeof o.visible === 'function' ? o.visible : null;
  let firstHitDist = null;
  try {
    if (rect.width > 0 && rect.height > 0 && meshes.length) {
      const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -(((cy - rect.top) / rect.height) * 2 - 1));
      const rc = new THREE.Raycaster();
      rc.setFromCamera(ndc, cam);
      const hits = rc.intersectObjects(meshes, false);
      for (const h of hits) {
        const obj = h.object;
        if (!obj || (visible && !visible(obj))) continue;
        const el = store.getEl && store.getEl(obj.userData && obj.userData.elId);
        if (!el) continue;
        if (firstHitDist == null) firstHitDist = h.distance;
        if (isLampElement(el)) return { kind: 'lamp', elId: el.id };
        if (isCurtainElement(el)) return { kind: 'curtain', elId: el.id };
        if (isSwitchElement(el)) return { kind: 'switch', elId: el.id };
        if (isCatElement(el)) return { kind: 'cat', elId: el.id };
        break; // pierwszy widoczny, nieinteraktywny mebel zasłania dalsze
      }
    }
  } catch (e) {}
  // Tolerancja dotykowa: najbliższa lampka w promieniu 30 px od tapnięcia (jeśli nie zasłonięta ścianą).
  try {
    const radius = Number(o.tolerancePx) > 0 ? Number(o.tolerancePx) : 30;
    let best = null, bd = radius;
    const els = (store.state && store.state.elements) || [];
    for (const el of els) {
      if (!isLampElement(el) || !el.transform) continue;
      const p = new THREE.Vector3(el.transform.x || 0, el.transform.y || 0, el.transform.z || 0);
      if (firstHitDist != null) {
        const camPos = cam.position || new THREE.Vector3();
        const lampDist = p.distanceTo(camPos);
        if (firstHitDist < lampDist - 160) continue; // inny mebel przed lampką — nie przełączaj przez przeszkodę
      }
      const v = p.clone().project(cam);
      if (v.z < -1 || v.z > 1) continue;
      const sx = rect.left + (v.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-v.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(sx - cx, sy - cy);
      if (d < bd) { bd = d; best = el; }
    }
    if (best) return { kind: 'lamp', elId: best.id };
  } catch (e) {}
  return null;
}
