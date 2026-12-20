import * as THREE from 'three';

// Pozycja i orientacja czesci podnoszonego stelaza (lift-up) w ukladzie swiata.
// Zawias (el.liftHinge) jest podany we wspolrzednych zestawu (przed obrotem i przesunieciem mebla),
// a os obrotu to lokalna os X zestawu obrocona razem z meblem (ustawienie w pomieszczeniu / obrot zestawu).
export function liftPose(el, grp) {
  const h = el.liftHinge || { y: 0, z: 0 };
  const asm = grp && grp.assembly;
  const origin = (asm && asm.origin) || { x: 0, y: 0, z: 0 };
  const yaw = ((asm && asm.rotation) || 0) * Math.PI / 180;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  // Punkt zawiasu w swiecie: obrot Y o yaw jak w placeFurniture/rotateElements, potem przesuniecie origin.
  const pivot = new THREE.Vector3(
    (origin.x || 0) - (h.z || 0) * sy,
    (origin.y || 0) + (h.y || 0),
    (origin.z || 0) + (h.z || 0) * cy
  );
  const axis = new THREE.Vector3(cy, 0, sy);
  const t = el.transform || {};
  const basePos = new THREE.Vector3(t.x || 0, t.y || 0, t.z || 0);
  const baseQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0, 'XYZ'));
  const open = Math.max(0, Math.min(1, Number(el._liftOpen) || 0));
  if (open === 0) return { position: basePos, quaternion: baseQuat };
  const ang = -open * (Math.PI * 52 / 180); // stelaz unosi sie w gore (przeciwnie do +z)
  const qLift = new THREE.Quaternion().setFromAxisAngle(axis, ang);
  const position = basePos.clone().sub(pivot).applyQuaternion(qLift).add(pivot);
  const quaternion = qLift.multiply(baseQuat);
  return { position, quaternion };
}

