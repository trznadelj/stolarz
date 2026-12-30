// S460: drzwi pokojowe w trybie chodzenia — otwieranie skrzydła (tap/OK) i przeszkody (otwarte nie blokują).
import * as THREE from 'three';

export function createWalkDoors(ctx) {
  const { getRenderer, getCamera, getRaycaster, getMeshes, store, getWalker, elementWorldBox, walkObstacleBox, collectWalkObstacles, raytrace, refreshProps } = ctx;
  function buildWalkObstacles() {
    const boxes = [];
    for (const el of (store.state.elements || [])) {
      const ga = el.groupId && store.getGroup ? store.getGroup(el.groupId) : null;
      if (el.isCountertop || (ga && ga.kitchenPart === 'countertop')) continue;
      if (el.type === 'door' && !el.groupId && el.open) continue; // otwarte skrzydło nie blokuje przejścia
      const b = elementWorldBox(el.id);
      if (b) boxes.push(walkObstacleBox(b, el, ga));
    }
    return collectWalkObstacles(boxes);
  }
  function refreshWalkObstacles() { const w = getWalker(); if (w) w.obstacles = buildWalkObstacles(); }
  function pickRoomDoorAtClient(clientX, clientY) {
    const renderer = getRenderer(), camera = getCamera(), raycaster = getRaycaster();
    const meshes = getMeshes();
    if (!renderer || !camera || !raycaster || !renderer.domElement || !renderer.domElement.getBoundingClientRect || !meshes.length) return null;
    const r = renderer.domElement.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const p = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(p, camera);
    const hits = raycaster.intersectObjects(meshes, false);
    for (const hit of hits) {
      const o = hit.object;
      if (!o || o.visible === false) continue;
      const el = store.getEl(o.userData && o.userData.elId);
      if (!el) continue;
      if (el.type === 'door' && !el.groupId && el.doorType !== 'sliding' && el.doorType !== 'pullout' && el.doorType !== 'flap') return el.id;
      return null; // pierwszy widoczny mebel nie jest drzwiami — nie przestrzeliwujemy przez ścianę/szafę
    }
    return null;
  }
  function toggleRoomDoor(id) {
    const el = store.getEl(id);
    if (!el || el.type !== 'door' || el.groupId) return false;
    el.open = el.open ? 0 : 1;
    refreshWalkObstacles();
    if (typeof refreshProps === 'function') { try { refreshProps(); } catch (e) {} }
    if (raytrace && raytrace.markDirty) raytrace.markDirty();
    return true;
  }
  return { buildWalkObstacles, refreshWalkObstacles, pickRoomDoorAtClient, toggleRoomDoor };
}
