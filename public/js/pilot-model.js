// S374: pilot do TV leżący na blacie (proceduralny). Współrzędne lokalne: dół y=0, przód +Z.
import * as THREE from 'three';

export function buildPilot(el, g, roundedBoxGeometry, cyl) {
  const W = Math.max(36, el.width), D = Math.max(110, el.depth), H = Math.max(12, el.height);
  const bodyM = new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.55, metalness: 0.12 });
  const topM = new THREE.MeshStandardMaterial({ color: 0x31353d, roughness: 0.48, metalness: 0.16 });
  const keyM = new THREE.MeshStandardMaterial({ color: 0x4b525c, roughness: 0.6, metalness: 0.08 });
  const redM = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.45, metalness: 0.05 });
  const ringM = new THREE.MeshStandardMaterial({ color: 0x5b636e, roughness: 0.5, metalness: 0.25 });
  const addP = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); return mesh; };
  const bodyH = Math.max(6, H - 4);
  addP(new THREE.Mesh(roundedBoxGeometry(W, bodyH, D, Math.min(9, bodyH * 0.45), 3), bodyM)).position.set(0, bodyH / 2, 0);
  addP(new THREE.Mesh(roundedBoxGeometry(W * 0.86, 1.6, D * 0.9, 3, 2), topM)).position.set(0, bodyH + 0.3, 0);
  const topY = bodyH + 1.6;
  addP(cyl(Math.min(W * 0.16, 8), 2.2, redM, 0, topY + 0.6, -D * 0.38, 'y'));
  const ringZ = -D * 0.19;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.min(W * 0.28, 14), 2.4, 8, 24), ringM);
  ring.rotation.x = Math.PI / 2; ring.position.set(0, topY + 1.4, ringZ); addP(ring);
  addP(cyl(Math.min(W * 0.16, 8), 2.8, keyM, 0, topY + 1.4, ringZ, 'y'));
  const kw = Math.max(6, W * 0.16), kd = Math.max(7, D * 0.035);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) addP(new THREE.Mesh(roundedBoxGeometry(kw, 1.8, kd, 3, 2), keyM)).position.set((c - 1) * W * 0.24, topY + 0.7, D * 0.02 + r * (D * 0.075));
  addP(new THREE.Mesh(roundedBoxGeometry(W * 0.55, 2.0, D * 0.055, 3, 2), keyM)).position.set(0, topY + 0.8, D * 0.40);
}
