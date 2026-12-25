import * as THREE from 'three';

// Podświetlenie jak kolizja (czerwony odcień + emissive) dla dekoracji wiszącej na otworze/skosie (S122).
export function tintCollidingGroup(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const isArr = Array.isArray(o.material);
    const mats = isArr ? o.material : [o.material];
    const tinted = mats.map((m) => {
      if (!m || !m.clone) return m;
      const c = m.clone();
      if (c.emissive) c.emissive.setHex(0x801818);
      if (c.color) c.color.offsetHSL(0, 0.3, -0.25);
      return c;
    });
    o.material = isArr ? tinted : tinted[0];
  });
}

export function bodyBox(group) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  group.traverse((o) => {
    if (!o.isMesh || o.userData.isHardware || o.userData.noCollide) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.union(tmp);
  });
  return box;
}

// S285: przegródki (organizer) w szufladzie — budowane w układzie szuflady, jadą razem z nią (el.organizer).
export function addDrawerOrganizer(pivot, dv, yB, mk) {
  const orgM = new THREE.MeshStandardMaterial({ color: 0xf1eee8, roughness: 0.55, metalness: 0.02 });
  const divM = new THREE.MeshStandardMaterial({ color: 0xdcd8d0, roughness: 0.6, metalness: 0.02 });
  const ow = Math.max(40, dv.boxInnerW - 8);
  const od = Math.max(40, dv.boxDepth - 12);
  const oh = Math.min(80, Math.max(40, dv.sideH * 0.55));
  const oy = yB + dv.bottomT;
  const ozc = -dv.boxDepth / 2;
  const tT = 5, wT = 6;
  pivot.add(mk(ow, tT, od, 0, oy + tT / 2, ozc, orgM)); // dno wkładki
  pivot.add(mk(ow, oh, wT, 0, oy + oh / 2, ozc + od / 2 - wT / 2, orgM));
  pivot.add(mk(ow, oh, wT, 0, oy + oh / 2, ozc - od / 2 + wT / 2, orgM));
  pivot.add(mk(wT, oh, od - wT * 2, -ow / 2 + wT / 2, oy + oh / 2, ozc, orgM));
  pivot.add(mk(wT, oh, od - wT * 2, ow / 2 - wT / 2, oy + oh / 2, ozc, orgM));
  for (const sx of [-1, 1]) pivot.add(mk(4, oh * 0.86, od - wT * 2, sx * ow / 3, oy + oh * 0.43, ozc, divM));
  pivot.add(mk(ow - wT * 2, oh * 0.86, 4, 0, oy + oh * 0.43, ozc, divM));
}
