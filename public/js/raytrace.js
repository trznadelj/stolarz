import * as THREE from 'three';

let ptMaterial = null;
let ptRenderer = null;
let fsQuad = null;
let denoise = true; // odszumianie wyniku path-tracingu
let denoiseStrength = 'strong'; // 'light' | 'strong'
let denoiseQuads = [];
let denoiseTargetA = null;
let denoiseTargetB = null;
let denoiseW = 0;
let denoiseH = 0;
try {
  const sv = (typeof localStorage !== 'undefined') ? localStorage.getItem('stolarz_denoise_strength') : null;
  if (sv === 'light' || sv === 'strong') denoiseStrength = sv;
} catch (e) {}

export function makeMedianMaterial() {
  const vertexShader = [
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');
  const lines = [
    'uniform sampler2D tDiffuse;',
    'uniform vec2 texelSize;',
    'varying vec2 vUv;',
    'float lum(vec4 c) { return dot(c.rgb, vec3(0.299, 0.587, 0.114)); }',
    'void main() {'
  ];
  const vars = [];
  let idx = 0;
  for (let y = -1; y <= 1; y++) {
    for (let x = -1; x <= 1; x++) {
      lines.push('  vec4 v' + idx + ' = texture2D(tDiffuse, vUv + vec2(' + x + '.0, ' + y + '.0) * texelSize);');
      vars.push('v' + idx);
      idx++;
    }
  }
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 8 - i; j++) {
      const a = vars[j], b = vars[j + 1];
      lines.push('  if (lum(' + a + ') > lum(' + b + ')) { vec4 tmp = ' + a + '; ' + a + ' = ' + b + '; ' + b + ' = tmp; }');
    }
  }
  lines.push('  vec4 m = v4;');
  lines.push('  m.rgb = max(m.rgb, vec3(0.0));');
  lines.push('  gl_FragColor = m;');
  lines.push('}');
  return new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, texelSize: { value: new THREE.Vector2(1, 1) } },
    vertexShader,
    fragmentShader: lines.join('\n'),
    blending: THREE.NoBlending,
    transparent: false,
    depthWrite: false,
    depthTest: false
  });
}

export function makeBilateralMaterial(finalPass) {
  const vertexShader = [
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');
  const frag = [
    'uniform sampler2D tDiffuse;',
    'uniform vec2 texelSize;',
    'uniform float radius;',
    'uniform float sigmaSpatial;',
    'uniform float sigmaRange;',
    'uniform float sigmaChroma;',
    'varying vec2 vUv;',
    'vec3 rgb2ycocg(vec3 c) {',
    '  float y = 0.25 * c.r + 0.5 * c.g + 0.25 * c.b;',
    '  float co = 0.5 * c.r - 0.5 * c.b;',
    '  float cg = -0.25 * c.r + 0.5 * c.g - 0.25 * c.b;',
    '  return vec3(y, co, cg);',
    '}',
    'vec4 tap(vec2 uv) {',
    '  vec4 t = texture2D(tDiffuse, uv);',
    '  return vec4(max(t.rgb, vec3(0.0)), max(t.a, 0.0));',
    '}',
    'void main() {',
    '  vec4 c = tap(vUv);',
    '  vec3 cY = rgb2ycocg(c.rgb);',
    '  float lc = max(cY.x, 0.05);',
    '  float r2 = radius * radius;',
    '  vec3 sumRGB = vec3(0.0);',
    '  float sumA = 0.0;',
    '  float wsum = 0.0;',
    '  for (int y = -3; y <= 3; y++) {',
    '    for (int x = -3; x <= 3; x++) {',
    '      vec2 d = vec2(float(x), float(y));',
    '      float d2 = dot(d, d);',
    '      if (d2 > r2) continue;',
    '      vec4 s = tap(vUv + d * texelSize);',
    '      vec3 sY = rgb2ycocg(s.rgb);',
    '      float dl = (sY.x - cY.x) / lc;',
    '      float dc = length(sY.yz - cY.yz) / (lc + 0.05);',
    '      float ws = exp(-0.5 * d2 / (sigmaSpatial * sigmaSpatial));',
    '      float wr = exp(-0.5 * (dl * dl / (sigmaRange * sigmaRange) + dc * dc / (sigmaChroma * sigmaChroma)));',
    '      float w = ws * wr + 1e-7;',
    '      sumRGB += s.rgb * w;',
    '      sumA += s.a * w;',
    '      wsum += w;',
    '    }',
    '  }',
    '  gl_FragColor = vec4(sumRGB / max(wsum, 1e-6), sumA / max(wsum, 1e-6));'
  ];
  if (finalPass) frag.push('#include <tonemapping_fragment>', '#include <colorspace_fragment>');
  frag.push('}');
  return new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      texelSize: { value: new THREE.Vector2(1, 1) },
      radius: { value: 2 },
      sigmaSpatial: { value: 1.2 },
      sigmaRange: { value: 0.16 },
      sigmaChroma: { value: 0.25 }
    },
    vertexShader,
    fragmentShader: frag.join('\n'),
    blending: THREE.NoBlending,
    transparent: false,
    depthWrite: false,
    depthTest: false
  });
}

function buildDenoisePipeline(FullScreenQuad) {
  if (!ptRenderer) return;
  const w = ptRenderer.target.width, h = ptRenderer.target.height;
  denoiseW = w;
  denoiseH = h;
  const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false };
  denoiseTargetA = new THREE.WebGLRenderTarget(w, h, opts);
  denoiseTargetB = new THREE.WebGLRenderTarget(w, h, opts);
  const m0 = makeMedianMaterial();
  const m1 = makeBilateralMaterial(false);
  const m2 = makeBilateralMaterial(true);
  denoiseQuads = [new FullScreenQuad(m0), new FullScreenQuad(m1), new FullScreenQuad(m2)];
}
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
      const { PathTracingSceneGenerator, PathTracingRenderer, PhysicalPathTracingMaterial } = await import('three-gpu-pathtracer');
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
      buildDenoisePipeline(FullScreenQuad);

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

function setDenoiseUniforms(quad, tex, w, h, radius, sigmaRange, sigmaChroma) {
  const u = quad.material.uniforms;
  u.tDiffuse.value = tex;
  u.texelSize.value.set(1 / w, 1 / h);
  u.radius.value = radius;
  u.sigmaSpatial.value = Math.max(0.9, radius * 0.65);
  u.sigmaRange.value = sigmaRange;
  u.sigmaChroma.value = sigmaChroma;
}

// Odszumianie: 3x3 median (usuwa pojedyncze "firefly" / salt-pepper) + 1–2 przebiegi
// dwustronnego filtra (bilateral) w YCoCg na ping-pong render targetach.
// Siła zależy od liczby próbek: mało próbek = mocniej, dużo = łagodniej.
function applyDenoise(renderer) {
  if (!denoiseQuads.length || !denoiseTargetA || !denoiseTargetB) return false;
  const w = denoiseW, h = denoiseH;
  const s = Math.max(1, ptRenderer.samples || 1);
  const strong = denoiseStrength === 'strong';
  const adapt = Math.max(0.25, Math.min(1, 12 / (s + 11)));
  const passes = strong ? 3 : 2; // 1 = median, 2 = median + 1 bilateral, 3 = median + 2 bilateral
  const baseR = strong ? 3 : 2;
  const r1 = Math.max(1, Math.round(baseR * (0.55 + 0.45 * adapt)));
  const r2 = Math.max(1, r1 - 1);
  const sigmaRange = (strong ? 0.10 : 0.06) + (strong ? 0.26 : 0.14) * adapt;
  const sigmaChroma = (strong ? 0.18 : 0.12) + (strong ? 0.36 : 0.22) * adapt;
  const prev = renderer.getRenderTarget();
  const src = ptRenderer.target.texture;

  const mq = denoiseQuads[0];
  mq.material.uniforms.tDiffuse.value = src;
  mq.material.uniforms.texelSize.value.set(1 / w, 1 / h);
  renderer.setRenderTarget(denoiseTargetA);
  mq.render(renderer);

  if (passes >= 3) {
    setDenoiseUniforms(denoiseQuads[1], denoiseTargetA.texture, w, h, r1, sigmaRange, sigmaChroma);
    renderer.setRenderTarget(denoiseTargetB);
    denoiseQuads[1].render(renderer);
    setDenoiseUniforms(denoiseQuads[2], denoiseTargetB.texture, w, h, r2, sigmaRange, sigmaChroma);
  } else {
    setDenoiseUniforms(denoiseQuads[2], denoiseTargetA.texture, w, h, r1, sigmaRange, sigmaChroma);
  }
  renderer.setRenderTarget(prev);
  denoiseQuads[2].render(renderer);
  return true;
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
  if (denoise && !applyDenoise(renderer)) {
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

export function setDenoiseStrength(v) {
  denoiseStrength = v === 'light' ? 'light' : 'strong';
  try { if (typeof localStorage !== 'undefined') localStorage.setItem('stolarz_denoise_strength', denoiseStrength); } catch (e) {}
}

export function getDenoiseStrength() { return denoiseStrength; }
