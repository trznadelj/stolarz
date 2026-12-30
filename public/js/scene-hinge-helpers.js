import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// S222/S284: środowisko studyjne dla metalicznych zawiasów i odświeżanie envMap luster (wycięte z scene.js).
let hingeEnvTexture = null;
export function getHingeEnv(renderer, envTexture) {
  if (!hingeEnvTexture && renderer) {
    try {
      const pm = new THREE.PMREMGenerator(renderer);
      hingeEnvTexture = pm.fromScene(new RoomEnvironment(), 0.05).texture;
      pm.dispose();
    } catch (e) { hingeEnvTexture = envTexture || null; }
  }
  return hingeEnvTexture || envTexture || null;
}
export function refreshMirrorTextures(mirrorProbeRT, mirrorMeshes) {
  if (!mirrorProbeRT) return;
  mirrorMeshes.forEach((mesh) => {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      if (!m || !m.userData || !m.userData.isMirror) return;
      m.envMap = mirrorProbeRT.texture;
      m.envMapIntensity = 1.2; // S373: wyrazniejszy refleks wnetrza
      m.needsUpdate = true;
    });
  });
}
export function enhanceHingeMaterials(root, renderer, envTexture) {
  const env = getHingeEnv(renderer, envTexture);
  if (!root || !env) return;
  root.traverse((o) => {
    if (o.isMesh && o.material && o.material.name === 'Steel') {
      if (!o.material.envMap) o.material.envMap = env;
      o.material.envMapIntensity = 3.0;
      o.material.needsUpdate = true;
    }
  });
}
