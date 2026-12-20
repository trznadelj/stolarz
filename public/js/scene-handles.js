import * as THREE from 'three';
import { handleSpecFor, handleHoleSpacing } from './handles.js';
import { doorLeverMaterial } from './scene-materials.js';

export function makeKlamkaGroup() {
  const m = doorLeverMaterial();
  const g = new THREE.Group();
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 8, 24), m);
  rose.rotation.x = Math.PI / 2;
  g.add(rose);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 38, 14), m);
  neck.rotation.x = Math.PI / 2;
  neck.position.z = 23;
  g.add(neck);
  const lever = new THREE.Mesh(new THREE.CapsuleGeometry(10, 88, 5, 14), m);
  lever.rotation.z = Math.PI / 2;
  lever.position.set(-54, 0, 43);
  g.add(lever);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return g;
}
// alongX: skrzydło w płaszczyźnie XY (grubość w Z); inaczej: płaszczyzna ZY (grubość w X)
export function addKlamka(parent, alongX, fsign, uPos, yPos, faceOff) {
  const k = makeKlamkaGroup();
  const off = faceOff == null ? 10 : faceOff;
  let m = 1;
  if (alongX) {
    k.rotation.y = fsign > 0 ? 0 : Math.PI;
    m = fsign > 0 ? 1 : -1;
    if (uPos < 0) m = -m;
    k.position.set(uPos, yPos, fsign * off);
  } else {
    k.rotation.y = fsign > 0 ? Math.PI / 2 : -Math.PI / 2;
    m = fsign > 0 ? -1 : 1;
    k.position.set(fsign * off, yPos, uPos);
  }
  if (m < 0) k.scale.x = -1;
  parent.add(k);
}

// Uchwyt wg katalogu (handles.js): gałka / uchwyt łukowy / profil. Lokalnie: płaszczyzna frontu w z=0, uchwyt na +z.
export function makeHandleGroup(el, horizontal, spanLimit) {
  const spec = handleSpecFor(el);
  const g = new THREE.Group();
  if (spec.type === 'none') return g;
  const wood = (spec.id || '').indexOf('wood') >= 0 || (spec.id || '').indexOf('oak') >= 0;
  const mat = new THREE.MeshStandardMaterial({ color: spec.finish, metalness: wood ? 0.1 : 0.85, roughness: 0.35 });
  if (spec.type === 'knob') {
    const rad = (spec.size || 30) / 2;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 14, 12), mat); stem.rotation.x = Math.PI / 2; stem.position.z = 7;
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.82, 14, 20), mat); knob.rotation.x = Math.PI / 2; knob.position.z = 19;
    g.add(stem, knob);
  } else if (spec.type === 'bar') {
    const len = handleHoleSpacing(spec, spanLimit || spec.len || 128);
    const barLen = len + 28; // pręty wystają poza rozstaw otworów montażowych
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, barLen, 12), mat); bar.rotation.z = Math.PI / 2; bar.position.z = 26; g.add(bar);
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 24, 10), mat); p1.rotation.x = Math.PI / 2; p1.position.set(-len / 2, 0, 13);
    const p2 = p1.clone(); p2.position.x = len / 2; g.add(p1, p2);
  } else {
    const len = Math.min(spanLimit || 220, 260);
    const prof = new THREE.Mesh(new THREE.BoxGeometry(len, 22, 14), mat); prof.position.z = 7; g.add(prof);
  }
  if (!horizontal) g.rotation.z = Math.PI / 2;
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.isHardware = true; } });
  return g;
}
export function addHandleTo(parent, el, horizontal, spanLimit, x, y, zFace) {
  const spec = handleSpecFor(el);
  if (spec.type === 'gola') {
    // Gola / J-profile: bezuchwytowy — cienki profil pod górną krawędzią frontu (bez wystającego uchwytu)
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: spec.finish, metalness: 0.45, roughness: 0.4 });
    const w = el.width || 500, h = el.height || 500;
    const len = Math.max(40, Math.min(w - 6, 1400));
    const strip = new THREE.Mesh(new THREE.BoxGeometry(len, 8, 6), mat);
    strip.position.set(0, h / 2 - 12, 0);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(len, 2.5, 13), mat);
    lip.position.set(0, h / 2 - 7, 3.5);
    g.add(strip, lip);
    g.position.set(0, 0, zFace || 0);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.isHardware = true; } });
    parent.add(g);
    return;
  }
  const g = makeHandleGroup(el, horizontal, spanLimit);
  g.position.set(x || 0, y || 0, zFace || 0);
  parent.add(g);
}

