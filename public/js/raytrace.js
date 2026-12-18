import * as THREE from 'three';

let ptMaterial = null;
let ptRenderer = null;
let fsQuad = null;
let denoiseMaterial = null;
let denoiseQuad = null;
let denoise = true; // odszumianie (SmartDeNoise) wyniku path-tracingu
let active = false;
let loaded = false;
let lastCamKey = '';
let hidden = [];
let generator = null;
let dirty = false;
let dirtyTime = 0;
let envEquirectRef = null;
let spp = 1; // próbek na klatkę (antyszum: więcej = szybciej wygładza)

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

// Chowa okucia/łączenia oraz światła wypełniające (żeby nie weszły do sceny path-tracingu).
function hideHardware(scene) {
  hidden = [];
  scene.traverse((o) => {
    if (((o.isMesh && o.userData.isHardware) || (o.isLight && o.userData.isFillLight)) && o.visible !== false) {
      hidden.push(o);
      o.visible = false;
    }
  });
}

function restoreHardware() {
  hidden.forEach((o) => { o.visible = true; });
  hidden = [];
}

// (Re)generuje BVH + materiały path-tracera z aktualnej sceny.
function generate(scene, renderer) {
  const { bvh, textures, materials, lights } = generator.generate(scene, { maxLeafTris: 8 });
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
  if (envEquirectRef) {
    try { ptRenderer.material.envMapInfo.updateFrom(envEquirectRef); } catch (e) { /* ignoruj */ }
  }
}

// Zaznacza, że scena się zmieniła (ruch, otwarcie drzwi/szuflady) — raytrace ma się przebudować.
export function markDirty() {
  if (active) { dirty = true; dirtyTime = Date.now(); }
}

// Zwraca true, gdy scena jest „ustabilizowana" po zmianie i można przebudować path-tracera.
export function shouldRebuild() {
  return dirty && (Date.now() - dirtyTime) > 250;
}

export function rebuild(scene, renderer) {
  if (!active || !loaded) return false;
  try {
    hideHardware(scene);
    scene.updateMatrixWorld(true);
    generate(scene, renderer);
    restoreHardware();
    dirty = false;
    if (ptRenderer) ptRenderer.reset();
    return true;
  } catch (e) {
    restoreHardware();
    return false;
  }
}

export async function start(scene, camera, renderer, envEquirect) {
  if (!supported()) return { ok: false, reason: 'no-webgl2' };
  try {
    envEquirectRef = envEquirect;
    if (!loaded) {
      const { PathTracingSceneGenerator, PathTracingRenderer, PhysicalPathTracingMaterial, DenoiseMaterial } = await import('three-gpu-pathtracer');
      const { FullScreenQuad } = await import('three/examples/jsm/postprocessing/Pass.js');

      ptMaterial = new PhysicalPathTracingMaterial();
      ptMaterial.environmentIntensity = 6.0; // jaśniejsze wnętrza przy suficie (światło otoczenia przez okna)
      ptRenderer = new PathTracingRenderer(renderer);
      ptRenderer.setSize(renderer.domElement.width, renderer.domElement.height);
      ptRenderer.camera = camera;
      ptRenderer.material = ptMaterial;
      ptRenderer.tiles.set(2, 2);
      ptRenderer.alpha = true;
      fsQuad = new FullScreenQuad(new THREE.MeshBasicMaterial({ map: ptRenderer.target.texture }));
      denoiseMaterial = new DenoiseMaterial();
      denoiseQuad = new FullScreenQuad(denoiseMaterial);

      generator = new PathTracingSceneGenerator();
      loaded = true;
    }
    // zawsze generuj scenę od nowa — obiekty mogły się zmienić od ostatniego raytrace
    hideHardware(scene);
    scene.updateMatrixWorld(true);
    generate(scene, renderer);
    restoreHardware();
    dirty = false;
    active = true;
    lastCamKey = camKey(camera);
    if (ptRenderer) ptRenderer.reset();
    return { ok: true };
  } catch (e) {
    restoreHardware();
    return { ok: false, reason: 'error', error: String(e && e.message || e) };
  }
}

export function setEnvIntensity(v) {
  if (ptMaterial) ptMaterial.environmentIntensity = v;
}

export function stop() {
  active = false;
  dirty = false;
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
  for (let i = 0; i < spp; i++) ptRenderer.update();
  if (denoise && denoiseQuad) {
    denoiseMaterial.map = ptRenderer.target.texture;
    denoiseQuad.render(renderer);
  } else {
    fsQuad.material.map = ptRenderer.target.texture;
    fsQuad.render(renderer);
  }
  return true;
}

export function samples() {
  return ptRenderer ? ptRenderer.samples : 0;
}

export function setSamplesPerFrame(n) { spp = Math.max(1, Math.min(6, Math.round(n || 1))); }

export function setDenoise(v) { denoise = !!v; }
