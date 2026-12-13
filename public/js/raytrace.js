import * as THREE from 'three';

let ptMaterial = null;
let ptRenderer = null;
let fsQuad = null;
let active = false;
let loaded = false;
let lastCamKey = '';
let hidden = [];

export function isActive() { return active; }

export function supported() {
  const c = document.createElement('canvas');
  return !!(c.getContext && c.getContext('webgl2'));
}

function camKey(camera) {
  const p = camera.position, q = camera.quaternion;
  return p.x.toFixed(1) + ',' + p.y.toFixed(1) + ',' + p.z.toFixed(1) + '|' +
    q.x.toFixed(3) + ',' + q.y.toFixed(3) + ',' + q.z.toFixed(3) + ',' + q.w.toFixed(3);
}

// Chowa okucia/łączenia (żeby nie weszły do sceny path-tracingu).
function hideHardware(scene) {
  hidden = [];
  scene.traverse((o) => {
    if (o.isMesh && o.userData.isHardware && o.visible !== false) {
      hidden.push(o);
      o.visible = false;
    }
  });
}

function restoreHardware() {
  hidden.forEach((o) => { o.visible = true; });
  hidden = [];
}

export async function start(scene, camera, renderer, envEquirect) {
  if (!supported()) return { ok: false, reason: 'no-webgl2' };
  try {
    if (!loaded) {
      const { PathTracingSceneGenerator, PathTracingRenderer, PhysicalPathTracingMaterial } = await import('three-gpu-pathtracer');
      const { FullScreenQuad } = await import('three/examples/jsm/postprocessing/Pass.js');

      hideHardware(scene);
      scene.updateMatrixWorld(true);

      ptMaterial = new PhysicalPathTracingMaterial();
      ptRenderer = new PathTracingRenderer(renderer);
      ptRenderer.setSize(renderer.domElement.width, renderer.domElement.height);
      ptRenderer.camera = camera;
      ptRenderer.material = ptMaterial;
      ptRenderer.tiles.set(2, 2);
      ptRenderer.alpha = true;
      fsQuad = new FullScreenQuad(new THREE.MeshBasicMaterial({ map: ptRenderer.target.texture }));

      const generator = new PathTracingSceneGenerator();
      const { bvh, textures, materials, lights } = generator.generate(scene);
      const geometry = bvh.geometry;
      ptMaterial.bvh.updateFrom(bvh);
      ptMaterial.attributesArray.updateFrom(
        geometry.attributes.normal,
        geometry.attributes.tangent,
        geometry.attributes.uv,
        geometry.attributes.color,
      );
      ptMaterial.materialIndexAttribute.updateFrom(geometry.attributes.materialIndex);
      ptMaterial.textures.setTextures(renderer, 2048, 2048, textures);
      ptMaterial.materials.updateFrom(materials, textures);
      ptMaterial.lights.updateFrom(lights);
      if (envEquirect) {
        try { ptRenderer.material.envMapInfo.updateFrom(envEquirect); } catch (e) { /* ignoruj */ }
      }

      restoreHardware();
      loaded = true;
    }
    active = true;
    lastCamKey = camKey(camera);
    if (ptRenderer) ptRenderer.reset();
    return { ok: true };
  } catch (e) {
    restoreHardware();
    return { ok: false, reason: 'error', error: String(e && e.message || e) };
  }
}

export function stop() {
  active = false;
  if (ptRenderer) ptRenderer.reset();
}

export function renderSample(camera, renderer) {
  if (!active || !ptRenderer || !fsQuad) return false;
  const key = camKey(camera);
  if (key !== lastCamKey) {
    lastCamKey = key;
    ptRenderer.reset();
  }
  camera.updateMatrixWorld(true);
  ptRenderer.update();
  fsQuad.material.map = ptRenderer.target.texture;
  fsQuad.render(renderer);
  return true;
}

export function samples() {
  return ptRenderer ? ptRenderer.samples : 0;
}
