// S160: geometria 3D oswietlenia meblowego (profil ALU z mlecznym dyfuzorem, tasma COB, czujnik, sciemniacz).
import * as THREE from 'three';
import { lightKitFromElement, lightSourceProfile } from './light-kit.js';

let aluMatCache = null;
function aluMaterial() {
  if (!aluMatCache) aluMatCache = new THREE.MeshStandardMaterial({ color: 0xb9bcc2, metalness: 0.85, roughness: 0.32 });
  return aluMatCache;
}
let milkMatCache = null;
function milkMaterial() {
  if (!milkMatCache) milkMatCache = new THREE.MeshStandardMaterial({ color: 0xfff7ea, roughness: 0.6, metalness: 0, emissive: 0xfff0d0, emissiveIntensity: 1.6 });
  return milkMatCache;
}
let darkMatCache = null;
function darkPlasticMaterial() {
  if (!darkMatCache) darkMatCache = new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.5, metalness: 0.15 });
  return darkMatCache;
}

export function lightProfileFor(el) {
  const kit = lightKitFromElement(el);
  return lightSourceProfile(kit || { type: 'led' });
}

// Dodaje do grupy elementu listwy: profil ALU + mleczny dyfuzor (OPAL), taśmę COB,
// mały czujnik (PIR/dotyk/IR) oraz panel sciemniacza. Zwraca { kit, parts }.
export function addLightFixtureParts(parent, el) {
  const kit = lightKitFromElement(el);
  if (!kit || !parent) return null;
  const w = Math.max(80, Number(el.width) || 600);
  const scale = typeof el.lightScale === 'number' ? Math.max(0, el.lightScale) : 1;
  const prof = lightSourceProfile(kit);
  let parts = 0;

  if (kit.type === 'alu') {
    // profil aluminiowy (listwa) pod szafką
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 22, 20), aluMaterial());
    rail.position.set(0, 3, 0);
    rail.castShadow = false;
    rail.receiveShadow = true;
    rail.userData.lightKitPart = 'alu-profile';
    parent.add(rail);
    // mleczny dyfuzor OPAL (świeci, sterowany suwakiem lampek)
    const diff = new THREE.Mesh(new THREE.BoxGeometry(Math.max(40, w - 10), 5, 16), milkMaterial());
    diff.position.set(0, -10, 0);
    diff.userData.lightKitPart = 'alu-diffuser';
    diff.userData.isLampMesh = true;
    diff.userData.lampBaseEmissive = 1.6 * scale * prof.emissiveMul;
    parent.add(diff);
    parts += 2;
  } else if (kit.type === 'cob') {
    // taśma COB: ciepły, gęsty pasek świetlny (bez widocznych diod)
    const cob = new THREE.Mesh(new THREE.BoxGeometry(Math.max(40, w - 4), 4, 12), milkMaterial());
    cob.position.set(0, -10, 0);
    cob.userData.lightKitPart = 'cob-strip';
    cob.userData.isLampMesh = true;
    cob.userData.lampBaseEmissive = 2.2 * scale * prof.emissiveMul;
    parent.add(cob);
    parts += 1;
  }

  if (kit.sensor && kit.sensor !== 'none') {
    const dims = kit.sensor === 'pir' ? [30, 16, 14] : (kit.sensor === 'touch' ? [24, 14, 12] : [18, 12, 12]);
    const sensor = new THREE.Mesh(new THREE.BoxGeometry(dims[0], dims[1], dims[2]), darkPlasticMaterial());
    sensor.position.set(-(w / 2 - 34), -16, 12);
    sensor.userData.lightKitPart = 'sensor';
    sensor.userData.sensorKind = kit.sensor;
    parent.add(sensor);
    parts += 1;
  }

  if (kit.dimmer) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(60, 34, 8), darkPlasticMaterial());
    panel.position.set(w / 2 - 46, -14, 16);
    panel.userData.lightKitPart = 'dimmer';
    parent.add(panel);
    const led = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 3), new THREE.MeshStandardMaterial({ color: 0x9fd4ff, emissive: 0x66b6ff, emissiveIntensity: 1.4, roughness: 0.4 }));
    led.position.set(0, 0, 5);
    led.userData.lightKitPart = 'dimmer-led';
    panel.add(led);
    parts += 2;
  }
  return { kit, parts };
}
