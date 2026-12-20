// llm-browser.js — provider LLM działający w przeglądarce (transformers.js + WebGPU/WASM).
// Modele (ONNX, transformers.js 3.8.1), wybierane w okienku AI:
//   - qwen3-0.6b: onnx-community/Qwen3-0.6B-ONNX (WebGPU q4f16 ~543 MB / q4 ~877 MB; WASM q8 ~589 MB)
//   - qwen3-1.7b: onnx-community/Qwen3-1.7B-ONNX (WebGPU q4f16 ~1360 MB / q4 ~2048 MB; domyślny gdy WebGPU; brak WASM)
// Pobieranie na żądanie z HF, cache per model (Cache API transformers.js + marker localStorage per model).
// Pliki runtime transformers.js są lokalne w public/vendor/transformers/ — zero CDN przy starcie.
// Moduł rejestruje providera w nlp.registerProvider('browser', ...); nie ładuje modelu przy imporcie.

import * as nlp from './nlp.js';

const MB = 1024 * 1024;

export const MODELS = {
  'qwen3-0.6b': {
    key: 'qwen3-0.6b',
    id: 'onnx-community/Qwen3-0.6B-ONNX',
    family: 'Qwen3-0.6B',
    labelKey: 'ai.model.qwen3-0.6b',
    dtypeWebGPU: 'q4f16',
    dtypeWebGPUFallback: 'q4',
    dtypeWasm: 'q8',
    approxBytesWebGPU: 543 * MB,
    approxBytesWebGPUFallback: 877 * MB,
    approxBytesWasm: 589 * MB,
    allowWasm: true,
    maxNewTokensWebGPU: 128,
    maxNewTokensWasm: 96
  },
  'qwen3-1.7b': {
    key: 'qwen3-1.7b',
    id: 'onnx-community/Qwen3-1.7B-ONNX',
    family: 'Qwen3-1.7B',
    labelKey: 'ai.model.qwen3-1.7b',
    dtypeWebGPU: 'q4f16',
    dtypeWebGPUFallback: 'q4',
    dtypeWasm: 'q8',
    approxBytesWebGPU: 1360 * MB,
    approxBytesWebGPUFallback: 2048 * MB,
    approxBytesWasm: null,
    allowWasm: false,
    maxNewTokensWebGPU: 256,
    maxNewTokensWasm: 96
  }
};
// Backward-compatible alias (0.6B).
export const MODEL = MODELS['qwen3-0.6b'];
export const MODEL_KEYS = Object.keys(MODELS);
export function getModels() { return MODEL_KEYS.map((k) => MODELS[k]); }

/** Domyślny/walidny model dla urządzenia: WebGPU → 1.7B (gdy brak wyboru), WASM → 0.6B. */
export function resolveModelKey(key, device) {
  const m = MODELS[key];
  if (m) {
    if (device !== 'wasm' || m.allowWasm) return key;
    return 'qwen3-0.6b';
  }
  if (device === 'webgpu') return 'qwen3-1.7b';
  return 'qwen3-0.6b';
}

export function modelInfo(key, opts) {
  const o = opts || {};
  const m = MODELS[key] || MODEL;
  const device = o.device || null;
  const dtype = o.dtype || (device === 'wasm' ? m.dtypeWasm : (device === 'webgpu' ? m.dtypeWebGPU : null));
  let bytes = null;
  if (device === 'wasm') bytes = m.approxBytesWasm;
  else if (device === 'webgpu') bytes = (dtype === m.dtypeWebGPUFallback) ? m.approxBytesWebGPUFallback : m.approxBytesWebGPU;
  if (bytes == null) bytes = m.approxBytesWebGPU;
  return {
    key: m.key, id: m.id, family: m.family, labelKey: m.labelKey,
    device, dtype, approxBytes: bytes, sizeMb: Math.round(bytes / MB), allowWasm: m.allowWasm
  };
}

export function maxNewTokensFor(modelKey, device, qa) {
  const m = MODELS[modelKey] || MODEL;
  if (device === 'wasm') return m.maxNewTokensWasm || 96;
  return m.maxNewTokensWebGPU || 128;
}

const STORAGE_ENABLED = 'stolarz_ai_enabled';
const STORAGE_MODEL = 'stolarz_ai_model';
const STORAGE_CACHED_PREFIX = 'stolarz_ai_cached_';
const LEGACY_STORAGE_CACHED = 'stolarz_ai_model_cached';

export function modelCacheKey(modelKey) {
  return STORAGE_CACHED_PREFIX + (MODELS[modelKey] ? modelKey : 'qwen3-0.6b');
}
export function readModelCached(modelKey, hasCache, storage) {
  if (!hasCache) return false;
  const s = storage !== undefined ? storage : (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!s) return false;
  try { return s.getItem(modelCacheKey(modelKey)) === '1'; } catch (e) { return false; }
}
export function writeModelCached(modelKey, hasCache, storage) {
  const s = storage !== undefined ? storage : (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!s) return false;
  try {
    if (hasCache) s.setItem(modelCacheKey(modelKey), '1');
    else s.removeItem(modelCacheKey(modelKey));
    return !!hasCache;
  } catch (e) { return false; }
}

const state = {
  enabled: false,
  ready: false,
  loading: false,
  busy: false,
  device: null,
  preferredDevice: null,
  preferredDtype: null,
  dtype: null,
  modelKey: 'qwen3-0.6b',
  model: MODELS['qwen3-0.6b'],
  stage: 'idle', // idle | detect | download | fallback | switched | ready | error
  progress: 0,
  loadedBytes: 0,
  totalBytes: 0,
  error: null,
  cached: false,
  switched: false,
  hasCache: cacheAvailable()
};

/** Czy Cache API jest dostępne (wymaga secure context: HTTPS lub localhost). */
export function cacheAvailable(scope) {
  try {
    const c = scope !== undefined
      ? scope.caches
      : (typeof caches !== 'undefined' ? caches : (typeof self !== 'undefined' ? self.caches : undefined));
    return !!c && typeof c.open === 'function';
  } catch (e) {
    return false;
  }
}

/** Konfiguruje env transformers.js; cache włączamy tylko gdy Cache API naprawdę istnieje. */
export function configureEnv(env, hasCaches) {
  if (!env) return false;
  const on = !!hasCaches;
  env.allowLocalModels = false;
  env.allowRemoteModels = true;
  env.useBrowserCache = on;
  return on;
}

const listeners = new Set();
function snapshot() { return Object.assign({}, state); }
function emit(patch) {
  if (patch) Object.assign(state, patch);
  const snap = snapshot();
  listeners.forEach((fn) => { try { fn(snap); } catch (e) {} });
  return snap;
}
export function getState() { return snapshot(); }
export function subscribe(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  try { fn(snapshot()); } catch (e) {}
  return () => listeners.delete(fn);
}

let tfPromise = null;
let generator = null;
let generatorModelKey = null;
let loadPromise = null;
let loadSeq = 0;
let queue = Promise.resolve();
let fileProgress = new Map();

export function isReady() { return !!generator && generatorModelKey === state.modelKey; }
export function isEnabled() { return !!state.enabled; }

export function setEnabled(v) {
  const on = !!v;
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_ENABLED, on ? '1' : '0'); } catch (e) {}
  return emit({ enabled: on, hasCache: cacheAvailable() });
}

function savedModelKey() {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_MODEL) : null; } catch (e) { return null; }
}

export function restoreEnabled() {
  let on = false;
  const hasCache = cacheAvailable();
  try { if (typeof localStorage !== 'undefined') { localStorage.removeItem(LEGACY_STORAGE_CACHED); on = localStorage.getItem(STORAGE_ENABLED) === '1'; } } catch (e) {}
  const key = resolveModelKey(savedModelKey(), state.preferredDevice);
  state.enabled = on;
  state.hasCache = hasCache;
  state.modelKey = key;
  state.model = MODELS[key];
  state.cached = readModelCached(key, hasCache);
  return on;
}

/** Ustawia model (zapamiętany w localStorage). Jeśli był załadowany inny — resetuje i wymaga ponownego załadowania. */
export function setModel(key) {
  if (!MODELS[key]) return null;
  const device = state.preferredDevice || (state.device === 'webgpu' ? 'webgpu' : null);
  const resolved = resolveModelKey(key, device);
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_MODEL, key); } catch (e) {}
  const changed = resolved !== state.modelKey || (!!generator && generatorModelKey !== resolved);
  if (!changed) return resolved;
  if (state.loading) { loadSeq++; loadPromise = null; }
  generator = null;
  generatorModelKey = null;
  queue = Promise.resolve();
  const hasCache = cacheAvailable();
  emit({
    modelKey: resolved, model: MODELS[resolved],
    ready: false, loading: false, stage: 'switched', switched: true,
    error: null, progress: 0, loadedBytes: 0, totalBytes: 0,
    cached: readModelCached(resolved, hasCache), hasCache
  });
  return resolved;
}

// Wybór backendu: WebGPU q4f16 (z shader-f16) → WebGPU q4 (bez f16, np. Firefox) → WASM q8.
export function backendForAdapter(adapter, modelKey) {
  const m = MODELS[modelKey] || MODEL;
  if (adapter) {
    const f16 = !!(adapter.features && typeof adapter.features.has === 'function' && adapter.features.has('shader-f16'));
    return f16
      ? { device: 'webgpu', dtype: m.dtypeWebGPU }
      : { device: 'webgpu', dtype: m.dtypeWebGPUFallback };
  }
  return { device: 'wasm', dtype: m.dtypeWasm };
}

export async function detectBackend(modelKey) {
  const m = MODELS[modelKey] || MODEL;
  try {
    if (typeof navigator !== 'undefined' && navigator.gpu && typeof navigator.gpu.requestAdapter === 'function') {
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter) return backendForAdapter(adapter, m.key);
    }
  } catch (e) {}
  return { device: 'wasm', dtype: m.dtypeWasm };
}

export async function detectDevice() {
  return (await detectBackend()).device;
}

export async function probe() {
  const b = await detectBackend();
  const hasCache = cacheAvailable();
  const key = resolveModelKey(savedModelKey(), b.device);
  const changed = key !== state.modelKey && !!generator;
  if (changed) { generator = null; generatorModelKey = null; queue = Promise.resolve(); }
  emit({
    preferredDevice: b.device, preferredDtype: b.dtype,
    modelKey: key, model: MODELS[key],
    ready: changed ? false : state.ready,
    cached: readModelCached(key, hasCache), hasCache
  });
  return b.device;
}

/** Liczba wątków WASM: tylko gdy crossOriginIsolated (COOP/COEP) i SharedArrayBuffer; max 4. */
export function wasmThreads(opts) {
  const o = opts || {};
  const isolated = o.crossOriginIsolated !== undefined
    ? !!o.crossOriginIsolated
    : (typeof crossOriginIsolated !== 'undefined' && !!crossOriginIsolated);
  if (!isolated) return 1;
  const hc = Number(o.hardwareConcurrency !== undefined
    ? o.hardwareConcurrency
    : (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 1)) || 1;
  return Math.max(1, Math.min(4, Math.floor(hc) || 1));
}

/** Czy w tekście jest już kompletny obiekt JSON (zrównoważone nawiasy poza stringami)? */
export function isCompleteJsonObject(text) {
  const s = String(text || '');
  const start = s.indexOf('{');
  if (start < 0) return false;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return true;
    }
  }
  return false;
}

async function importTransformers() {
  if (!tfPromise) tfPromise = import('../vendor/transformers/transformers.min.js');
  const mod = await tfPromise;
  const env = mod && mod.env;
  if (env) {
    try {
      const wasmBase = new URL('../vendor/transformers/', import.meta.url).href;
      if (env.backends && env.backends.onnx && env.backends.onnx.wasm) {
        env.backends.onnx.wasm.wasmPaths = wasmBase;
        env.backends.onnx.wasm.numThreads = wasmThreads();
      }
      const hasCache = cacheAvailable();
      configureEnv(env, hasCache);
      emit({ hasCache });
    } catch (e) {}
  }
  return mod;
}

function resetProgress() {
  fileProgress = new Map();
  emit({ progress: 0, loadedBytes: 0, totalBytes: 0 });
}

function onProgress(p) {
  if (!p) return;
  try {
    if (p.status === 'progress' && p.file) {
      const total = Number(p.total) || 0;
      const loaded = Number(p.loaded) || 0;
      fileProgress.set(p.file, { loaded, total });
      let l = 0, t = 0;
      fileProgress.forEach((v) => {
        if (v.total > 0) { l += Math.min(v.loaded, v.total); t += v.total; }
        else if (v.loaded > 0) l += v.loaded;
      });
      let percent = state.progress;
      if (t > 0) percent = Math.min(99, Math.max(0, Math.round((l / t) * 100)));
      if (t === 0 && total > 0) percent = Math.min(99, Math.max(0, Math.round((loaded / total) * 100)));
      emit({ stage: 'download', progress: percent, loadedBytes: Math.round(l || loaded), totalBytes: Math.round(t || total) });
    } else if (p.status === 'initiate' || p.status === 'download') {
      if (state.loading && state.stage !== 'download') emit({ stage: 'download' });
    }
  } catch (e) {}
}

async function loadOn(device, dtype, modelKey) {
  const mod = await importTransformers();
  const m = MODELS[modelKey] || MODEL;
  const selectedDtype = dtype || (device === 'webgpu' ? m.dtypeWebGPU : m.dtypeWasm);
  resetProgress();
  emit({ stage: 'download', device, dtype: selectedDtype, modelKey, model: m, progress: 0, loadedBytes: 0, totalBytes: 0, error: null });
  const gen = await mod.pipeline('text-generation', m.id, {
    dtype: selectedDtype,
    device,
    progress_callback: onProgress
  });
  return { gen, dtype: selectedDtype };
}

export async function load() {
  if (isReady()) return generator;
  if (loadPromise) return loadPromise;
  if (typeof window === 'undefined') throw new Error('MODEL_NOT_READY');
  if (generator && generatorModelKey !== state.modelKey) { generator = null; generatorModelKey = null; }
  const seq = ++loadSeq;
  loadPromise = (async () => {
    const hasCache = cacheAvailable();
    const backend = await detectBackend();
    let device = backend.device;
    let dtype = backend.dtype;
    const saved = savedModelKey();
    let modelKey = resolveModelKey(saved, device);
    let model = MODELS[modelKey];
    if (device === 'wasm' && !model.allowWasm) { modelKey = 'qwen3-0.6b'; model = MODELS[modelKey]; }
    emit({
      loading: true, ready: false, switched: false, stage: 'detect', error: null,
      progress: 0, loadedBytes: 0, totalBytes: 0, hasCache,
      preferredDevice: device, preferredDtype: dtype, modelKey, model
    });
    let result = null;
    try {
      result = await loadOn(device, dtype, modelKey);
    } catch (e1) {
      if (device === 'webgpu') {
        const msg = String((e1 && e1.message) || e1);
        const fallbackKey = MODELS[modelKey].allowWasm ? modelKey : 'qwen3-0.6b';
        const fm = MODELS[fallbackKey];
        device = 'wasm';
        dtype = fm.dtypeWasm;
        modelKey = fallbackKey;
        model = fm;
        emit({ stage: 'fallback', device, dtype, modelKey, model, progress: 0, loadedBytes: 0, totalBytes: 0, error: null, fallbackReason: msg });
        result = await loadOn(device, dtype, modelKey);
      } else {
        throw e1;
      }
    }
    if (seq !== loadSeq || state.modelKey !== modelKey) return null;
    generator = result.gen;
    generatorModelKey = modelKey;
    const cacheOk = cacheAvailable();
    writeModelCached(modelKey, cacheOk);
    emit({
      ready: true, loading: false, stage: 'ready', switched: false, progress: 100,
      device, dtype: result.dtype, modelKey, model,
      error: null, cached: readModelCached(modelKey, cacheOk), hasCache: cacheOk
    });
    return generator;
  })();
  try {
    return await loadPromise;
  } catch (e) {
    if (seq === loadSeq) emit({ ready: false, loading: false, stage: 'error', error: String((e && e.message) || e) });
    throw e;
  } finally {
    if (seq === loadSeq) loadPromise = null;
  }
}

function extractReply(out) {
  if (!out) return '';
  let text = '';
  const first = Array.isArray(out) ? out[0] : out;
  if (first && typeof first === 'object') {
    const gt = first.generated_text;
    if (Array.isArray(gt)) {
      const last = gt[gt.length - 1];
      text = typeof last === 'string' ? last : ((last && (last.content || last.text)) || '');
    } else if (typeof gt === 'string') {
      text = gt;
    } else if (typeof first.content === 'string') {
      text = first.content;
    }
  } else if (typeof first === 'string') {
    text = first;
  }
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();
}

async function runGeneration(system, user) {
  if (!isReady()) throw new Error('MODEL_NOT_READY');
  emit({ busy: true });
  try {
    const messages = [
      { role: 'system', content: system },
      { role: 'user', content: String(user || '') + '\n/no_think' }
    ];
    const qa = /\bQUESTION\b/.test(String(system || '')) || /\?\s*$/.test(String(user || '').trim());
    const maxNew = maxNewTokensFor(generatorModelKey || state.modelKey, state.device, qa);
    const genOptions = { max_new_tokens: maxNew, do_sample: false, repetition_penalty: 1.05 };
    // Stop po pierwszym kompletnym obiekcie JSON (oszczędza czas, zwłaszcza w trybie komend).
    try {
      const mod = await import('../vendor/transformers/transformers.min.js');
      const tok = generator.tokenizer;
      if (mod && mod.TextStreamer && mod.InterruptableStoppingCriteria && tok) {
        const criteria = new mod.InterruptableStoppingCriteria();
        const ids = [];
        const streamer = new mod.TextStreamer(tok, {
          skip_prompt: true,
          skip_special_tokens: true,
          callback_function: () => {},
          token_callback_function: (tokRow) => {
            const rawId = Array.isArray(tokRow) ? tokRow[0] : tokRow;
            const id = typeof rawId === 'bigint' ? Number(rawId) : rawId;
            ids.push(id);
            try {
              if (isCompleteJsonObject(tok.decode(ids, { skip_special_tokens: true }))) criteria.interrupt();
            } catch (e) {}
          }
        });
        genOptions.streamer = streamer;
        genOptions.stopping_criteria = criteria;
      }
    } catch (e) {}
    const out = await generator(messages, genOptions);
    return extractReply(out);
  } finally {
    emit({ busy: false });
  }
}

/** Generowanie z serializacją (jeden model, jedno zapytanie naraz). */
export function generate(system, user) {
  const run = () => runGeneration(system, user);
  queue = queue.then(run, run);
  return queue;
}

// Rejestracja providera w nlp. Nie pobiera modelu automatycznie — jeśli nie jest gotowy, rzuca MODEL_NOT_READY.
nlp.registerProvider('browser', async (system, user) => {
  if (!isReady()) throw new Error('MODEL_NOT_READY');
  return await generate(system, user);
});
