import * as THREE from 'three';
import * as store from './store.js';
import { isCatElement } from './decorations.js';
import { createCatState, catArea, buildCatCounterPath, buildCatPath } from './cat-walk.js';

// S326 (faza 3): pomocnicze funkcje kota-chodzika (S183) — wycięte z scene.js.
const catStates = new Map(); // S183: id elementu -> stan kota-chodzika (chód, pauzy, reakcje)
const catPathCache = new Map(); // S183: id elementu -> { path } (trasa waypointów)
export function clearCatPathCache() { catPathCache.clear(); }

export function catStateFor(id) {
  let st = catStates.get(id);
  if (!st) { st = createCatState(); catStates.set(id, st); }
  return st;
}

export function disposeCatRig(rig) {
  if (!rig) return;
  if (rig.mixer) { try { rig.mixer.stopAllAction(); } catch (e) {} }
  if (rig.sprite) {
    if (rig.sprite.parent) rig.sprite.parent.remove(rig.sprite);
    if (rig.sprite.material && rig.sprite.material.dispose) rig.sprite.material.dispose();
  }
  if (rig.tex && rig.tex.dispose) rig.tex.dispose();
}

// Przeszkody na podłodze: bboxy elementów, których dolna krawędź jest nisko (meble, sprzęty).
export function catFloorObstacles(elSelf) {
  const out = [];
  const els = store.state.elements || [];
  for (let i = 0; i < els.length; i++) {
    const e = els[i];
    if (!e || e.id === elSelf.id || !e.transform) continue;
    if (isCatElement(e)) continue;
    if (e.wallHung || (e.type === 'model' && e.hanging)) continue;
    if (e.type === 'model' && e.model === 'dywan.glb') continue;
    const h = Number(e.height) || 0;
    if (h <= 0) continue;
    const ty = Number(e.transform.y) || 0;
    const isPanel = (e.type === 'panel' || e.type === 'door' || e.type === 'drawer' || e.type === 'frame');
    const bottom = isPanel ? ty - h / 2 : ty;
    const top = bottom + h;
    if (bottom > 320 || top < 60) continue;
    const w = Number(e.width) || 0;
    const d = isPanel ? (Number(e.thickness) || Number(e.depth) || 20) : (Number(e.depth) || 0);
    if (!w || !d) continue;
    const ry = Number(e.transform.ry) || 0;
    const sr = Math.abs(Math.sin(ry)), cr = Math.abs(Math.cos(ry));
    const hx = (w / 2) * cr + (d / 2) * sr;
    const hz = (w / 2) * sr + (d / 2) * cr;
    out.push({ x1: e.transform.x - hx, x2: e.transform.x + hx, z1: e.transform.z - hz, z2: e.transform.z + hz });
  }
  return out;
}

export function catPathFor(el) {
  const area = catArea(el);
  const cached = catPathCache.get(el.id);
  if (cached && cached.area === area) return cached.path;
  let path = null;
  if (area === 'counter') path = buildCatCounterPath(store.state.elements);
  if (!path) path = buildCatPath(store.room || {}, catFloorObstacles(el), { area: area === 'room' ? 'room' : 'floor' });
  catPathCache.set(el.id, { area, path });
  return path;
}

// S541: szybki pick kota (tap/klik) — kot.glb ma szkielet i ~222 tys. trójkątów, a THREE.Mesh.raycast
// liczy skinning w JS dla każdego wierzchołka; pickTouch robi 29 próbek na jeden dotyk, więc telefon
// zamarzał na kilka-kilkanaście sekund. Dla siatek kota testujemy sam bounding box modelu.
// Wygląd, animacje i reakcja (miau/podskok/dymek) bez zmian.
const _catPickBox = new THREE.Box3();
const _catPickPt = new THREE.Vector3();
export function catBoxRaycast(raycaster, intersects) {
  const mesh = this;
  const geo = mesh && mesh.geometry;
  if (!geo) return;
  if (!geo.boundingBox) {
    try { geo.computeBoundingBox(); } catch (e) { return; }
  }
  if (!geo.boundingBox) return;
  _catPickBox.copy(geo.boundingBox);
  _catPickBox.applyMatrix4(mesh.matrixWorld);
  const hit = raycaster.ray.intersectBox(_catPickBox, _catPickPt);
  if (!hit) return;
  const distance = raycaster.ray.origin.distanceTo(hit);
  if (distance < raycaster.near || distance > raycaster.far) return;
  intersects.push({ distance, point: hit.clone(), object: mesh, face: null, faceIndex: null, uv: null, normal: null });
}
