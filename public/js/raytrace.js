import * as THREE from 'three';
import { enterRaytraceMode, leaveRaytraceMode } from './materials.js';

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

let FSQCtor = null;
const MAX_PT_PIXELS = 1280 * 720; // limit rozdzielczosci wewnetrznej pathtracera (stabilna wydajnosc na HiDPI/4K)
// Adaptacyjna jakosc: czas klatki pathtracera reguluje skale rozdzielczosci wewnetrznej (1 = pelny rozmiar bazowy).
const AUTO_QUALITY_KEY = 'stolarz_rt_auto_quality';
const MIN_RT_SCALE = 0.25; // minimalna skala wzgledem rozmiaru bazowego
const MIN_RT_SHORT_EDGE = 280; // minimalny krotszy bok wewnetrznego targetu (px)
const RT_VERY_SLOW_MS = 300; // jedna taka klatka -> natychmiastowa redukcja skali
const RT_SLOW_MS = 120; // powyzej sredniego czasu klatki zmniejszamy rozdzielczosc
const RT_FAST_MS = 30; // ponizej przez 10 klatek zwiekszamy skale
const START_SCALE_WEAK = 0.35; // Intel/UHD/software - pierwsza klatka liczona w malej rozdzielczosci
const START_SCALE_NORMAL = 0.6;
let qualityScale = 1;
let autoQuality = true;
try { if (typeof localStorage !== 'undefined' && localStorage.getItem(AUTO_QUALITY_KEY) === '0') autoQuality = false; } catch (e) {}
let frameAvgMs = 0;
let slowStreak = 0;
let fastStreak = 0;
let lastQualityAdjust = 0;
let lastFrameWall = 0;
let lastRenderer = null;
let gpuClass = 'normal';
function detectGpuClass(renderer) {
  try {
    const gl = renderer && renderer.getContext && renderer.getContext();
    if (!gl) return 'normal';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || '';
    const low = name.toLowerCase();
    if (/swiftshader|software|llvmpipe|basic render|microsoft basic/.test(low)) return 'software';
    if (/intel|uhd|hd graphics|iris|mali|adreno|powervr/.test(low)) return 'weak';
    return 'normal';
  } catch (e) { return 'normal'; }
}
function startScale(renderer) {
  gpuClass = detectGpuClass(renderer);
  return (gpuClass === 'weak' || gpuClass === 'software') ? START_SCALE_WEAK : START_SCALE_NORMAL;
}
function basePtSize(renderer) {
  const cw = Math.max(2, renderer.domElement.width | 0);
  const ch = Math.max(2, renderer.domElement.height | 0);
  const px = cw * ch;
  const k = px > MAX_PT_PIXELS ? Math.sqrt(MAX_PT_PIXELS / px) : 1;
  return { w: Math.max(2, Math.round(cw * k)), h: Math.max(2, Math.round(ch * k)) };
}
function effectiveScale(base) {
  if (!autoQuality) return 1;
  let s = Math.max(MIN_RT_SCALE, Math.min(1, qualityScale));
  const shortSide = Math.min(base.w, base.h);
  if (shortSide > 0) {
    const minShort = Math.min(shortSide, MIN_RT_SHORT_EDGE);
    if (shortSide * s < minShort) s = Math.min(1, minShort / shortSide);
  }
  return s;
}
function ptTargetSize(renderer) {
  const b = basePtSize(renderer);
  const s = effectiveScale(b);
  return { w: Math.max(2, Math.round(b.w * s)), h: Math.max(2, Math.round(b.h * s)), baseW: b.w, baseH: b.h, scale: s };
}
function syncPtSize(renderer) {
  if (!ptRenderer || !renderer || !loaded) return;
  const s = ptTargetSize(renderer);
  if (ptRenderer.target.width === s.w && ptRenderer.target.height === s.h) return;
  ptRenderer.setSize(s.w, s.h);
  ptRenderer.reset();
  buildDenoisePipeline(null);
}
function buildDenoisePipeline(FullScreenQuad) {
  if (FullScreenQuad) FSQCtor = FullScreenQuad;
  if (!ptRenderer) return;
  const w = ptRenderer.target.width, h = ptRenderer.target.height;
  denoiseW = w;
  denoiseH = h;
  const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false };
  if (!denoiseQuads.length && FSQCtor) {
    denoiseQuads = [new FSQCtor(makeMedianMaterial()), new FSQCtor(makeBilateralMaterial(false)), new FSQCtor(makeBilateralMaterial(true))];
  }
  if (!denoiseTargetA) {
    denoiseTargetA = new THREE.WebGLRenderTarget(w, h, opts);
    denoiseTargetB = new THREE.WebGLRenderTarget(w, h, opts);
  } else {
    denoiseTargetA.setSize(w, h);
    denoiseTargetB.setSize(w, h);
  }
}
let active = false;
let loaded = false;
let startToken = 0; // unieważnia stare start() po stop() albo ponownym starcie
let lastCamKey = '';
let hidden = [];
let generator = null;
let dirty = false;
let dirtyTime = 0;
let envEquirectRef = null;
let spp = 1; // próbek na klatkę (antyszum: więcej = szybciej wygładza)

export function isActive() { return active; }

// S521: wykrywanie kontekstu zwracamy przez renderer (jeden kanwa = bez tworzenia dodatkowego kontekstu WebGL,
// ktory przy wyczerpaniu limitu kontekstow potrafil zwrocic false i pokazac mylny komunikat o braku WebGL2).
let contextLost = false;
let ctxWatchEl = null;
function watchContext(renderer) {
  try {
    const el = renderer && renderer.domElement;
    if (!el || ctxWatchEl === el || typeof el.addEventListener !== 'function') return;
    ctxWatchEl = el;
    el.addEventListener('webglcontextlost', () => { contextLost = true; active = false; }, false);
    el.addEventListener('webglcontextrestored', () => { contextLost = false; }, false);
  } catch (e) {}
}
export function isContextLost() {
  if (contextLost) return true;
  try {
    const gl = lastRenderer && lastRenderer.getContext && lastRenderer.getContext();
    if (gl && typeof gl.isContextLost === 'function' && gl.isContextLost()) return true;
  } catch (e) {}
  return false;
}
export function supported(renderer) {
  try {
    if (renderer && renderer.capabilities && typeof renderer.capabilities.isWebGL2 === 'boolean') return renderer.capabilities.isWebGL2;
    const gl = renderer && renderer.getContext && renderer.getContext();
    if (gl && typeof gl.isContextLost === 'function' && !gl.isContextLost() && typeof WebGL2RenderingContext !== 'undefined') return gl instanceof WebGL2RenderingContext;
  } catch (e) {}
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext && c.getContext('webgl2'));
  } catch (e) { return false; }
}

// S521: w ray tracingu nie uzywamy map mikrostruktur PBR (normal/ORM/AO/metalness) na materialach sceny —
// zwalniamy pamiec GPU i upraszczamy materialy pathtracera (zostaje tylko albedo). Przywracane po generowaniu.
const RT_STRIP_MAPS = ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'displacementMap'];
let strippedMaps = [];
export function stripMicroMaps(scene) {
  restoreMicroMaps();
  const seen = new Set();
  try {
    scene.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m || seen.has(m) || !m.isMeshStandardMaterial) continue;
        seen.add(m);
        const maps = {};
        for (const k of RT_STRIP_MAPS) { if (m[k]) { maps[k] = m[k]; m[k] = null; } }
        if (Object.keys(maps).length) { try { m.needsUpdate = true; } catch (e) {} strippedMaps.push({ mat: m, maps }); }
      }
    });
  } catch (e) {}
  return strippedMaps.length;
}
export function restoreMicroMaps() {
  for (const rec of strippedMaps) {
    for (const k of Object.keys(rec.maps)) rec.mat[k] = rec.maps[k];
    try { rec.mat.needsUpdate = true; } catch (e) {}
  }
  const n = strippedMaps.length;
  strippedMaps = [];
  return n;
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

// Geometrie bez indeksu (np. wynik CSG z otworami w płytach) dostają trywialny indeks,
// żeby StaticGeometryGenerator (three-gpu-pathtracer) miał spójne geometrie w scenie.
function ensureIndexedGeometries(scene) {
  scene.traverse((o) => {
    if (o.isMesh && o.geometry && !o.geometry.index && o.geometry.attributes && o.geometry.attributes.position) {
      const n = o.geometry.attributes.position.count;
      if (n > 0) {
        const idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
        for (let i = 0; i < n; i++) idx[i] = i;
        o.geometry.setIndex(new THREE.BufferAttribute(idx, 1));
      }
    }
  });
}

// (Re)generuje BVH + materiały path-tracera z aktualnej sceny.
function generate(scene, renderer) {
  ensureIndexedGeometries(scene);
  // S521: pathtracer nie dostaje map normal/ORM/AO — mniejszy pakiet tekstur i brak skoku pamieci w lazienkach.
  stripMicroMaps(scene);
  let gen;
  try {
    gen = generator.generate(scene, { maxLeafTris: 8 });
  } finally {
    restoreMicroMaps();
  }
  const { bvh, textures, materials, lights } = gen;
  const geometry = bvh.geometry;
  ptMaterial.bvh.updateFrom(bvh);
  ptMaterial.attributesArray.updateFrom(
    geometry.attributes.normal,
    geometry.attributes.tangent,
    geometry.attributes.uv,
    geometry.attributes.color,
  );
  ptMaterial.materialIndexAttribute.updateFrom(geometry.attributes.materialIndex);
  ptMaterial.textures.setTextures(renderer, 1024, 1024, textures);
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

// Kompilacja shaderow pathtracera odbywa sie leniwie przy pierwszym renderSample (sync link).
// UWAGA: probowalismy WebGLRenderer.compileAsync (KHR_parallel_shader_compile) na tymczasowej
// scenie: pierwszy start jest wtedy nieblokujacy, ale sciezka parallel-link w ANGLE/D3D11 nie
// korzysta i nie zapisuje dyskowego cache programow Chrome - kolejny start znow kompilowal ~30-40 s.
// Sync link zapisuje program do cache (kolejne uruchomienia ~2 s), dlatego rozgrzewka jest
// synchroniczna, a UI dostaje najpierw pomalowany baner #raytrace-status (patrz app.js).
function isWarming() { return false; }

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
  if (!supported(renderer)) return { ok: false, reason: 'no-webgl2' };
  watchContext(renderer);
  if (isContextLost()) return { ok: false, reason: 'context-lost' };
  const token = ++startToken;
  try {
    envEquirectRef = envEquirect;
    lastRenderer = renderer;
    // kazde wejscie w raytracing startuje od pelnej rozdzielczosci i uczy sie wydajnosci od nowa
    qualityScale = startScale(renderer); frameAvgMs = 0; slowStreak = 0; fastStreak = 0; lastQualityAdjust = 0; lastFrameWall = 0;
    if (!loaded) {
      const { PathTracingSceneGenerator, PathTracingRenderer, PhysicalPathTracingMaterial } = await import('three-gpu-pathtracer');
      const { FullScreenQuad } = await import('three/examples/jsm/postprocessing/Pass.js');
      if (token !== startToken) return { ok: false, reason: 'cancelled' };
      ptMaterial = new PhysicalPathTracingMaterial();
      ptMaterial.environmentIntensity = 6.0; // jaśniejsze wnętrza przy suficie (światło otoczenia przez okna)
      ptRenderer = new PathTracingRenderer(renderer);
      const sz0 = ptTargetSize(renderer);
      ptRenderer.setSize(sz0.w, sz0.h);
      ptRenderer.camera = camera;
      ptRenderer.material = ptMaterial;
      ptRenderer.tiles.set(2, 2);
      ptRenderer.alpha = true;
      fsQuad = new FullScreenQuad(new THREE.MeshBasicMaterial({ map: ptRenderer.target.texture }));
      buildDenoisePipeline(FullScreenQuad);

      generator = new PathTracingSceneGenerator();
      loaded = true;
    }
    syncPtSize(renderer);
    // Oddaj sterowanie UI miedzy inicjalizacja a generowaniem sceny (generowanie ~0.3-0.5 s).
    await new Promise((r) => setTimeout(r, 0));
    if (token !== startToken) return { ok: false, reason: 'cancelled' };
    // S521: na czas ray tracingu zwalniamy mapy mikrostruktur PBR (duze 3-mapy na dekor) — mniej pamieci GPU.
    enterRaytraceMode();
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
    restoreMicroMaps();
    leaveRaytraceMode();
    const lost = isContextLost();
    if (lost) return { ok: false, reason: 'context-lost' };
    return { ok: false, reason: 'error', error: String(e && e.message || e) };
  }
}

export function setEnvIntensity(v) {
  if (ptMaterial) ptMaterial.environmentIntensity = v;
}

export function stop() {
  startToken++; // anuluje trwajacy start/import
  active = false;
  dirty = false;
  frameAvgMs = 0; slowStreak = 0; fastStreak = 0; lastFrameWall = 0;
  restoreMicroMaps();
  leaveRaytraceMode();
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

function applyQualityScale(renderer, next, now) {
  const clamped = Math.max(MIN_RT_SCALE, Math.min(1, next));
  if (Math.abs(clamped - qualityScale) < 0.001) return false;
  qualityScale = clamped;
  lastQualityAdjust = now;
  slowStreak = 0; fastStreak = 0; frameAvgMs = 0; lastFrameWall = 0;
  syncPtSize(renderer);
  return true;
}

// Adaptacyjna jakosc oparta na zegarze sciennym (bez gl.finish, ktore blokowalo UI na Intel UHD).
// Klatka >300 ms -> od razu skala x0.8 (min 0.25 / krotszy bok 280 px); srednio >120 ms -> x0.85;
// szybkie klatki (<30 ms) przez 10 klatek -> x1.15 (max 1.0).
function updateAdaptiveQuality(renderer, dt, now) {
  if (!autoQuality || !active || !ptRenderer) return;
  frameAvgMs = frameAvgMs > 0 ? frameAvgMs * 0.6 + dt * 0.4 : dt;
  if (dt > RT_VERY_SLOW_MS) {
    applyQualityScale(renderer, qualityScale * 0.8, now);
    slowStreak = 0; fastStreak = 0;
    return;
  }
  if (frameAvgMs > RT_SLOW_MS) { slowStreak++; fastStreak = 0; }
  else if (frameAvgMs < RT_FAST_MS) { fastStreak++; slowStreak = 0; }
  else { slowStreak = 0; fastStreak = 0; }
  if (slowStreak >= 2 && now - lastQualityAdjust >= 250) {
    applyQualityScale(renderer, qualityScale * 0.85, now);
  } else if (fastStreak >= 10 && now - lastQualityAdjust >= 600) {
    applyQualityScale(renderer, qualityScale * 1.15, now);
  }
}

export function renderSample(camera, renderer) {
  if (!active || !ptRenderer || !fsQuad) return false;
  if (isContextLost()) { active = false; return false; } // S521: po utracie kontekstu nie rysuj pathtracerem
  syncPtSize(renderer);
  const key = camKey(camera);
  if (key !== lastCamKey) {
    lastCamKey = key;
    ptRenderer.reset();
  }
  camera.updateMatrixWorld(true);
  for (let i = 0; i < spp; i++) ptRenderer.update();
  // Uwaga: gdy denoise jest wylaczone, trzeba narysowac surowy wynik pathtracera (fsQuad);
  // wczesniej warunek `denoise && !applyDenoise()` pomijal rysowanie calkowicie (tryby bez -denoise byly puste).
  if (!(denoise && applyDenoise(renderer))) {
    fsQuad.material.map = ptRenderer.target.texture;
    fsQuad.render(renderer);
  }
  // Pomiarem jest rzeczywisty odstep miedzy klatkami (zegar scienny rAF) - bez gl.finish,
  // ktore blokowaloby glowny watek do konca kolejki GPU. Pierwsza klatka sluzy tylko jako punkt odniesienia.
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (lastFrameWall > 0) {
    const wallDt = Math.max(0, nowMs - lastFrameWall);
    updateAdaptiveQuality(renderer, wallDt, nowMs);
  }
  lastFrameWall = nowMs;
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

function getPtSize() {
  if (!ptRenderer) return null;
  const w = ptRenderer.target.width, h = ptRenderer.target.height;
  const b = lastRenderer ? basePtSize(lastRenderer) : { w, h };
  return { w, h, baseW: b.w, baseH: b.h, scale: getScale(), avgMs: Math.round(frameAvgMs), auto: autoQuality, gpu: gpuClass };
}

export function getScale() {
  if (!ptRenderer || !lastRenderer) return 1;
  const b = basePtSize(lastRenderer);
  const t = ptRenderer.target;
  return Number((((t.width / Math.max(1, b.w)) + (t.height / Math.max(1, b.h))) / 2).toFixed(3));
}

function getSamplesPerFrame() { return spp; }
export function getAutoQuality() { return autoQuality; }

export function setAutoQuality(v) {
  const next = !!v;
  if (next === autoQuality) return;
  autoQuality = next;
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(AUTO_QUALITY_KEY, autoQuality ? '1' : '0'); } catch (e) {}
  qualityScale = lastRenderer ? startScale(lastRenderer) : 1; frameAvgMs = 0; slowStreak = 0; fastStreak = 0; lastQualityAdjust = 0; lastFrameWall = 0;
  if (active && lastRenderer) syncPtSize(lastRenderer);
}

export function getInfo() {
  const w = ptRenderer ? ptRenderer.target.width : 0;
  const h = ptRenderer ? ptRenderer.target.height : 0;
  const b = lastRenderer ? basePtSize(lastRenderer) : { w, h };
  return { w, h, baseW: b.w, baseH: b.h, scale: getScale(), avgMs: Math.round(frameAvgMs), spp, auto: autoQuality, gpu: gpuClass, denoise, samples: samples(), warming: false, warmupMs: 0, warmupError: null };
}
