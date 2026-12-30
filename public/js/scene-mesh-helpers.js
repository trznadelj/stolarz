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

// S468: gabaryt bryły bez ozdobnych pasków okleiny (isEdgeBand/isHardware), ale Z frontami (noCollide),
// żeby wymiary na modelu nie były powiększone o 0.6–0.8 mm od pasków okleiny (901/801/419 zamiast 900/800/418).
export function visualBox(group) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (o.userData && (o.userData.isHardware || o.userData.isEdgeBand)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.union(tmp);
  });
  return box;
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

// S423: płyty poly (trójkąt/trapez) — rzeczywisty obrys w XZ + zakres Y (do kolizji bez fałszywych trafień AABB).
export function flatPolyXZ(el) {
  if (!el || !Array.isArray(el.poly) || el.poly.length < 3 || !el.transform) return null;
  const t = el.transform;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0, 'XYZ'));
  const pos = new THREE.Vector3(t.x || 0, t.y || 0, t.z || 0);
  const nrm = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  if (Math.abs(nrm.y) < 0.7) return null; // pionowe poly → zostaje test AABB
  const ht = (Number(el.thickness) || 18) / 2;
  const pts = [];
  let yMin = Infinity, yMax = -Infinity;
  for (const pp of el.poly) {
    for (const zz of [-ht, ht]) {
      const w = new THREE.Vector3(pp[0], pp[1], zz).applyQuaternion(q).add(pos);
      if (w.y < yMin) yMin = w.y;
      if (w.y > yMax) yMax = w.y;
    }
    const mid = new THREE.Vector3(pp[0], pp[1], 0).applyQuaternion(q).add(pos);
    pts.push([mid.x, mid.z]);
  }
  return { pts, yMin, yMax };
}

function segCross2D(a, b, c, d) {
  const cr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const d1 = cr(c, d, a), d2 = cr(c, d, b), d3 = cr(a, b, c), d4 = cr(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function pointInPoly2D(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    const hit = ((a[1] > p[1]) !== (b[1] > p[1])) && (p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / ((b[1] - a[1]) || 1e-12) + a[0]);
    if (hit) inside = !inside;
  }
  return inside;
}

// S423: czy dwa obrysy 2D (XZ) naprawdę się przecinają (krzyżujące się krawędzie albo wierzchołek wewnątrz).
// Stykanie się krawędziami (np. trójkąty dzielące przekątną) NIE jest kolizją.
export function polysOverlap2D(A, B) {
  if (!Array.isArray(A) || !Array.isArray(B) || A.length < 3 || B.length < 3) return false;
  for (let i = 0; i < A.length; i++) {
    const a = A[i], b = A[(i + 1) % A.length];
    for (let j = 0; j < B.length; j++) {
      const c = B[j], d = B[(j + 1) % B.length];
      if (segCross2D(a, b, c, d)) return true;
    }
  }
  // wierzchołek jednego obrysu ściśle wewnątrz drugiego (brzeg nie liczony: odsuń próbkę o drobny ułamek)
  const inside = (P, Q) => P.some((p) => {
    const closedHit = Q.some((q, k) => { const r = Q[(k + 1) % Q.length]; return Math.abs((r[0] - q[0]) * (p[1] - q[1]) - (r[1] - q[1]) * (p[0] - q[0])) < 1e-6 && p[0] >= Math.min(q[0], r[0]) - 1e-6 && p[0] <= Math.max(q[0], r[0]) + 1e-6 && p[1] >= Math.min(q[1], r[1]) - 1e-6 && p[1] <= Math.max(q[1], r[1]) + 1e-6; });
    return !closedHit && pointInPoly2D(p, Q);
  });
  if (inside(A, B) || inside(B, A)) return true;
  // środek ciężkości jednego obrysu ściśle wewnątrz drugiego (zawieranie mimo wierzchołków na krawędziach)
  const centroid = (P) => { let x = 0, y = 0; for (const q of P) { x += q[0]; y += q[1]; } return [x / P.length, y / P.length]; };
  return pointInPoly2D(centroid(A), B) || pointInPoly2D(centroid(B), A);
}
