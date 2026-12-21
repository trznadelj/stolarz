import * as THREE from 'three';

// Uklad zestawu (origin + obrot Y w stopniach) — ten sam co placeFurniture/rotateElements w app.js.
function assemblyFrame(grp) {
  const asm = grp && grp.assembly;
  const origin = (asm && asm.origin) || { x: 0, y: 0, z: 0 };
  const yaw = ((asm && asm.rotation) || 0) * Math.PI / 180;
  return { origin, yaw, cy: Math.cos(yaw), sy: Math.sin(yaw) };
}

// Punkt lokalny zestawu (mm, y od podlogi) -> wspolrzedne swiata.
export function liftLocalToWorld(p, grp) {
  const { origin, cy, sy } = assemblyFrame(grp);
  return new THREE.Vector3(
    (origin.x || 0) + (p.x || 0) * cy - (p.z || 0) * sy,
    (origin.y || 0) + (p.y || 0),
    (origin.z || 0) + (p.x || 0) * sy + (p.z || 0) * cy
  );
}

// Pozycja i orientacja czesci podnoszonego stelaza (lift-up) w ukladzie swiata.
// Zawias (el.liftHinge) jest podany we wspolrzednych zestawu (przed obrotem i przesunieciem mebla),
// a os obrotu to lokalna os X zestawu obrocona razem z meblem (ustawienie w pomieszczeniu / obrot zestawu).
export function liftPose(el, grp) {
  const h = el.liftHinge || { y: 0, z: 0 };
  const { origin, cy, sy } = assemblyFrame(grp);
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

// Siłownik gazowy podnoszonego stelaża: el.liftStrut = { base: {x,y,z}, arm: {x,y,z} } (lokalnie zestawu).
// Podstawa jest nieruchoma (rama łóżka), a punkt na ramieniu stelaża obraca się razem z nim wokół zawiasu el.liftHinge.
// Zwraca { base, arm, length, quaternion } — scene.js ustawia grupę siłownika od base do arm.
export function liftStrutPose(el, grp, openOverride) {
  const s = el && el.liftStrut;
  if (!s || !s.base || !s.arm) return null;
  const h = el.liftHinge || { y: 0, z: 0 };
  const fr = assemblyFrame(grp);
  const open = Math.max(0, Math.min(1, openOverride != null ? Number(openOverride) || 0 : Number(el._liftOpen) || 0));
  const base = liftLocalToWorld(s.base, grp);
  let arm = liftLocalToWorld(s.arm, grp);
  if (open > 0) {
    const pivot = liftLocalToWorld({ x: 0, y: h.y || 0, z: h.z || 0 }, grp);
    const axis = new THREE.Vector3(fr.cy, 0, fr.sy);
    const qLift = new THREE.Quaternion().setFromAxisAngle(axis, -open * (Math.PI * 52 / 180));
    arm = arm.clone().sub(pivot).applyQuaternion(qLift).add(pivot);
  }
  const delta = arm.clone().sub(base);
  const length = delta.length();
  const quaternion = length > 1e-6
    ? new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().multiplyScalar(1 / length))
    : new THREE.Quaternion();
  return { base, arm, length, quaternion };
}

