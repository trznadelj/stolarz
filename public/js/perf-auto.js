// S261: autodetekcja wydajnosci urzadzenia i startowy tryb renderowania.
// Czyste funkcje (bez DOM/three) - testowane jednostkowo w scripts/tests/s261-perf-auto.test.mjs.
// Reguly: slaby telefon/GPU -> tryb Szybki (S211: setFastRender(true), setPhotoreal(false), DPR 0.75),
// mocny desktop -> dotychczasowy domyslny (Normalny). Reczny wybor z localStorage ma zawsze priorytet.

export const RENDER_MODE_KEY = 'stolarz_render_mode';
export const SLOW_FRAME_MS = 45;   // sredni czas klatki powyzej ~45 ms => slabe urzadzenie
export const FAST_FRAME_MS = 30;
export const MEASURE_FRAMES = 48;  // krotki pomiar pierwszych ~48 klatek

const VALID_MODES = ['normal', 'fast', 'photo', 'ray-fast', 'ray-fast-denoise', 'ray-smooth', 'ray-smooth-denoise', 'ray-best', 'ray-best-denoise'];

const SOFTWARE_GPU_RE = /(swiftshader|llvmpipe|softpipe|software|microsoft basic render|basic render driver|mesa offscreen)/i;
const WEAK_GPU_RE = /(mali|adreno|powervr|apple gpu|videocore|tegra)/i;
const STRONG_GPU_RE = /(rtx|geforce|gtx|radeon|quadro|firepro|apple m\d|intel iris|intel arc|iris xe|uhd graphics [67])/i;
const MOBILE_UA_RE = /(android|iphone|ipad|ipod|mobile)/i;

// Klasyfikacja GPU renderera (WEBGL_debug_renderer_info UNMASKED_RENDERER_WEBGL).
export function classifyGpu(renderer) {
  if (!renderer) return 'unknown';
  const s = String(renderer);
  if (SOFTWARE_GPU_RE.test(s)) return 'weak';
  if (WEAK_GPU_RE.test(s)) return 'weak';
  if (STRONG_GPU_RE.test(s)) return 'strong';
  return 'unknown';
}

export function isSoftwareRenderer(renderer) {
  return !!renderer && SOFTWARE_GPU_RE.test(String(renderer));
}

export function isMobileUA(ua) {
  return !!ua && MOBILE_UA_RE.test(String(ua));
}

// info: { deviceMemory, hardwareConcurrency, devicePixelRatio, userAgent, gpuRenderer, avgFrameMs }
// Zwraca { tier: 'fast'|'normal', weak, gpu, mobile, avgFrameMs, reasons }.
export function detectPerfProfile(info) {
  const o = info || {};
  const gpu = classifyGpu(o.gpuRenderer);
  const mem = Number(o.deviceMemory) || 0;
  const cores = Number(o.hardwareConcurrency) || 0;
  const dpr = Number(o.devicePixelRatio) || 1;
  const mobile = isMobileUA(o.userAgent);
  const avgFrameMs = Number(o.avgFrameMs);
  const hasFrames = Number.isFinite(avgFrameMs) && avgFrameMs > 0;
  const framesSlow = hasFrames && avgFrameMs > SLOW_FRAME_MS;
  const framesFast = hasFrames && avgFrameMs <= FAST_FRAME_MS;
  const reasons = [];
  let weak = false;

  if (framesSlow) {
    weak = true;
    reasons.push('frames-slow');
  } else if (gpu === 'weak') {
    // Mali / Adreno / PowerVR / Apple GPU / SwiftShader / llvmpipe - zawsze slabe.
    weak = true;
    reasons.push(isSoftwareRenderer(o.gpuRenderer) ? 'gpu-software' : 'gpu-weak');
  } else if (gpu === 'strong') {
    weak = false;
    reasons.push('gpu-strong');
  } else {
    let score = 0;
    if (mem > 0 && mem <= 4) { score += 3; reasons.push('mem-low'); if (mem <= 2) score += 1; }
    else if (mem >= 8) { score -= 1; reasons.push('mem-ok'); }
    if (cores > 0 && cores <= 4) { score += 1; reasons.push('cores-low'); }
    else if (cores >= 8) { score -= 1; reasons.push('cores-ok'); }
    if (mobile) { score += 1; reasons.push('mobile'); }
    if (mobile && dpr >= 2 && cores > 0 && cores <= 4) score += 1;
    if (framesFast) score -= 1;
    weak = score >= 2;
  }

  // S540: telefon = domyślnie tryb Szybki, chyba że GPU to jawnie mocny desktop (RTX/Radeon/Apple M).
  // Wcześniej mocny telefon (8 rdzeni/8 GB, GPU "Unknown"/WebGL masked) wypadał w Normalnym i ciężkie sceny ledwo działały.
  if (mobile && gpu !== 'strong') {
    if (!weak) { weak = true; reasons.push('mobile-fast'); }
  }
  return {
    tier: weak ? 'fast' : 'normal',
    weak,
    gpu,
    mobile,
    avgFrameMs: hasFrames ? avgFrameMs : null,
    reasons
  };
}

// Pomiar sredniego czasu klatki (ms) przez N klatek. raf/now wstrzykiwane (testy).
export function measureFrameTime(opts) {
  const o = opts || {};
  const frames = Math.max(2, Math.min(120, Math.floor(Number(o.frames) || MEASURE_FRAMES)));
  const raf = Object.prototype.hasOwnProperty.call(o, 'raf') ? o.raf : (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
  const now = o.now || (typeof performance !== 'undefined' && performance.now ? () => performance.now() : () => Date.now());
  return new Promise((resolve) => {
    if (!raf) { resolve(null); return; }
    let n = 0;
    let prev = 0;
    let sum = 0;
    const step = () => {
      const t = Number(now());
      if (n > 0) sum += t - prev;
      prev = t;
      n++;
      if (n >= frames) { resolve(sum / (frames - 1)); return; }
      try { raf(step); } catch (e) { resolve(null); }
    };
    try { raf(step); } catch (e) { resolve(null); }
  });
}

// Wybor trybu na starcie. Reczny wybor z localStorage (storedMode != 'auto') zawsze wygrywa.
export function pickStartupRenderMode(opts) {
  const o = opts || {};
  const stored = o.storedMode ? String(o.storedMode) : '';
  const manual = stored && stored !== 'auto' && VALID_MODES.indexOf(stored) >= 0;
  if (manual) {
    return { mode: stored, auto: false, manual: true, toast: false, profile: null };
  }
  const profile = o.profile || detectPerfProfile(o.info || {});
  const weak = !!profile.weak;
  return { mode: weak ? 'fast' : 'normal', auto: true, manual: false, toast: weak, profile };
}

// Odczyt nazwy GPU z kontekstu WebGL (bez zostawiania kontekstu).
export function readGpuRenderer(doc) {
  try {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d || !d.createElement) return '';
    const c = d.createElement('canvas');
    const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return String(r || '');
  } catch (e) { return ''; }
}

export function collectDeviceInfo(win) {
  const w = win || (typeof window !== 'undefined' ? window : {});
  const nav = w.navigator || (typeof navigator !== 'undefined' ? navigator : {});
  return {
    deviceMemory: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    devicePixelRatio: w.devicePixelRatio != null ? w.devicePixelRatio : nav.devicePixelRatio,
    userAgent: nav.userAgent || '',
    gpuRenderer: readGpuRenderer(w.document)
  };
}

// S573: czy pokazywac opcje ray tracingu w menu (Android / brak WebGL2 / slaby GPU -> ukryte, bez alertu).
// info: { android?, userAgent?, webgl2?, gpuRenderer? }.
export function raytraceMenuAvailable(info) {
  const o = info || {};
  const ua = String(o.userAgent || '');
  const android = o.android != null ? !!o.android : /Android/i.test(ua);
  if (android) return false;
  if (o.webgl2 === false) return false;
  const gpu = classifyGpu(o.gpuRenderer);
  if (gpu === 'weak') return false;
  return true;
}

// S573: ukrywa/disabled pozycje ray-* i podmenu Raytracing w #render-menu (gdy brak wsparcia).
export function applyRaytraceMenuVisibility(doc, ok) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.getElementById !== 'function') return false;
  const on = !!ok;
  const item = d.getElementById('render-ray-item');
  const sub = d.getElementById('render-ray-sub');
  [item, sub].forEach((el) => { if (el && el.classList) el.classList.toggle('hidden', !on); });
  if (typeof d.querySelectorAll === 'function') {
    d.querySelectorAll('#render-menu button[data-render^="ray"]').forEach((b) => {
      b.disabled = !on;
      if (b.style) b.style.opacity = on ? '' : '0.45';
      if (b.classList) b.classList.toggle('hidden', !on);
    });
  }
  if (item && item.setAttribute) item.setAttribute('aria-hidden', on ? 'false' : 'true');
  return on;
}
