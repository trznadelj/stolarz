import * as THREE from 'three';

export function connMaterial(color) {
  return new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false, roughness: 0.5 });
}

// S188: łączniki w trybie X-ray — jaskrawe, bez cieniowania, zawsze na wierzchu (przez płyty).
// Kolory rozróżnialne: konfirmat pomarańczowo-czerwony, mimośród niebieski, kołki zielone, przelot magenta.
export const XRAY_CONN_COLORS = {
  confirmat: 0xff4d00,
  eccentric: 0x00b0ff,
  through: 0xff2fd6,
  dowel: 0x39ff14
};
export const XRAY_CONN_RENDER_ORDER = 60;
export const XRAY_CONN_SCALE = 1.3;

export function xrayConnectorMaterial(kind) {
  const key = (kind === 'dowel' || kind === 'eccentric' || kind === 'through') ? kind : 'confirmat';
  const mat = new THREE.MeshBasicMaterial({
    color: XRAY_CONN_COLORS[key],
    transparent: true,
    opacity: 1,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });
  mat.userData.isXrayConn = true;
  mat.userData.xrayKind = key;
  return mat;
}

export function collisionMaterial() {
  return new THREE.MeshStandardMaterial({ color: 0xff3333, roughness: 0.4, metalness: 0.0, emissive: 0x2a0000 });
}

export function lightMaterial() {
  return new THREE.MeshStandardMaterial({ color: 0xfff6e0, roughness: 0.35, metalness: 0.0, emissive: 0xffe6a8, emissiveIntensity: 3.5 });
}

// Klamka (lever) do drzwi pomieszczeń — róża + szyjka + pozioma rączka (zamiast walca)
let doorLeverMatCache = null;
export function doorLeverMaterial() {
  if (!doorLeverMatCache) doorLeverMatCache = new THREE.MeshStandardMaterial({ color: 0xb4b8be, metalness: 0.85, roughness: 0.28 });
  return doorLeverMatCache;
}
let iconOutlineMat = null;
export function iconOutlineMaterial() {
  if (!iconOutlineMat) iconOutlineMat = new THREE.MeshBasicMaterial({ color: 0x1b1713, side: THREE.BackSide });
  return iconOutlineMat;
}
export function handleMaterial() {
  return new THREE.MeshStandardMaterial({ color: 0x2f343b, metalness: 0.85, roughness: 0.25 });
}
let runnerMatCache = null;
export function runnerMaterial() {
  if (!runnerMatCache) runnerMatCache = new THREE.MeshStandardMaterial({ color: 0x636b73, metalness: 0.85, roughness: 0.32 });
  return runnerMatCache;
}

