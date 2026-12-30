// Stub scene.js dla testów czystych (bez three/DOM).
import { Box3 } from 'three';
export const elementGroups = new Map();
export const counts = { buildScene: 0 };
export function setSelected() {}
export function buildScene() { counts.buildScene++; }
export function updateRoom() {}
export function elementAnchor() { return null; }
// S350: bryła elementu z elementGroups (potrzebne auto-contact.js w testach).
export function elementWorldBox(id) {
  const g = elementGroups.get(id);
  if (!g) return null;
  g.updateMatrixWorld(true);
  const b = new Box3().setFromObject(g);
  return b.isEmpty() ? null : b;
}
