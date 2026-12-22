// Stub scene.js dla testów czystych (bez three/DOM).
export const elementGroups = new Map();
export const counts = { buildScene: 0 };
export function setSelected() {}
export function buildScene() { counts.buildScene++; }
export function updateRoom() {}
export function elementAnchor() { return null; }
