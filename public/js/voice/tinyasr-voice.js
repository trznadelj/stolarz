// S691: silnik dyktowania tinyasr (PL, 1 wątek WebAssembly, bez COOP/COEP) — ładowany leniwie po kliknięciu mikrofonu.
import {
  VOICE_LANG, VOICE_MODEL_FILE, VOICE_FILES, VOICE_CHUNK_SAMPLES,
  hasWasmSimd, voiceAssetUrl, createTranscriptAssembler, createVoiceSilenceDetector
} from './tinyasr-core.js';

// Worker: tinyasr (WebAssembly, 1 wątek) — przenosi bajty i JSON (na podstawie web-demo tinyasr).
export const VOICE_WORKER_SOURCE = `
let X = null, MEM = null, M = 0, S = 0, VAD = null, PARA = null;
const BEAM = 1; // drugi przebieg pełnokontekstowy: greedy (szybko, dokładniej niż streaming)
const mem = () => new Uint8Array(MEM.buffer);
function str(p) { if (!p) return null; const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); }
function put(b) { const p = X.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length]; }
function free(a) { X.tinyasr_dealloc(a[0], a[1]); }
function cstr(s) { return put(new TextEncoder().encode(s + '\\0')); }
function withPcm(a, f) {
  const p = X.tinyasr_alloc(a.length * 4);
  new Float32Array(MEM.buffer, p, a.length).set(a);
  try { return f(p); } finally { X.tinyasr_dealloc(p, a.length * 4); }
}
function load(buf) {
  if (M) return;
  const a = put(new Uint8Array(buf)), v = put(VAD), err = X.tinyasr_alloc(256);
  mem()[err] = 0;
  const m = X.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);
  free(a); free(v);
  const e = str(err); X.tinyasr_dealloc(err, 256);
  if (!m) throw new Error(e || 'model: load failed');
  if (PARA) {
    const pb = put(PARA), pe = X.tinyasr_alloc(256);
    X.tinyasr_set_para(m, pb[0], pb[1], pe, 256);
    free(pb); X.tinyasr_dealloc(pe, 256);
  }
  M = m;
}
function create(lang) {
  const l = cstr(lang || VOICE_LANG_SAFE), err = X.tinyasr_alloc(512);
  mem()[err] = 0;
  const p = X.tinyasr_session_new(M, l[0], X.tinyasr_clock(), BEAM, 0, err, 512);
  const e = str(err); free(l); X.tinyasr_dealloc(err, 512);
  if (!p) throw new Error(e || 'session: start failed');
  return p;
}
function finish() {
  if (!S) return;
  let ev = [];
  try { ev = JSON.parse(str(X.tinyasr_session_finish(S))); } catch (e) {}
  try { X.tinyasr_session_free(S); } catch (e) {}
  S = 0;
  postMessage({ type: 'events', ev, final: true });
}
onmessage = (ev) => {
  const m = ev.data;
  try {
    if (m.type === 'init') {
      VAD = new Uint8Array(m.vad);
      PARA = m.para ? new Uint8Array(m.para) : null;
      X = new WebAssembly.Instance(new WebAssembly.Module(m.wasm), { env: { now: () => performance.now() / 1000 } }).exports;
      MEM = X.memory;
      postMessage({ type: 'ready' });
    } else if (m.type === 'model') {
      load(m.buf);
      postMessage({ type: 'loaded', file: m.file });
    } else if (m.type === 'start') {
      if (S) { try { X.tinyasr_session_free(S); } catch (e) {} S = 0; }
      S = create(m.lang);
    } else if (m.type === 'audio') {
      if (S) {
        const x = m.x;
        const json = withPcm(x, (p) => X.tinyasr_session_push(S, p, x.length));
        if (json) postMessage({ type: 'events', ev: JSON.parse(str(json)) });
      }
    } else if (m.type === 'stop') {
      finish();
      postMessage({ type: 'stopped' });
    } else if (m.type === 'reset') {
      if (S) { try { X.tinyasr_session_free(S); } catch (e) {} S = 0; }
    }
  } catch (err) {
    postMessage({ type: 'error', text: String(err && err.message || err) });
  }
};
`.replace('VOICE_LANG_SAFE', JSON.stringify(VOICE_LANG));

// AudioWorklet: mikrofon w natywnym sample rate -> 16 kHz (3-tap average + interpolacja liniowa) -> kawałki 40 ms (640 próbek).
export const VOICE_WORKLET_SOURCE = `
class TinyAsrMicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.r = sampleRate / 16000;
    this.t = 0; this.p = 0; this.q = 0; this.o = [];
  }
  process(inputs) {
    const c = inputs[0] && inputs[0][0];
    if (!c) return true;
    const r = this.r, n = c.length, x = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const a = j > 0 ? c[j - 1] : this.p, b = c[j], d = j + 1 < n ? c[j + 1] : c[j];
      x[j] = r >= 2 ? (a + b + d) / 3 : b;
    }
    let t = this.t;
    while (t < n - 1) {
      const k = Math.floor(t), f = t - k;
      const a = k < 0 ? this.q : x[k];
      this.o.push(a + (x[k + 1] - a) * f);
      t += r;
    }
    this.t = t - n; this.p = c[n - 1]; this.q = x[n - 1];
    if (this.o.length >= 640) {
      const o = Float32Array.from(this.o);
      this.o = [];
      this.port.postMessage(o, [o.buffer]);
    }
    return true;
  }
}
registerProcessor('tinyasr-mic', TinyAsrMicProcessor);
`;

function isGzip(buf) {
  const b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength || 0));
  return b.length === 2 && b[0] === 0x1f && b[1] === 0x8b;
}
async function gunzip(buf) {
  if (!isGzip(buf)) return buf;
  if (typeof DecompressionStream === 'undefined') throw new Error('Brak DecompressionStream (gzip) w tej przeglądarce');
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
async function fetchAsset(rel, onProgress) {
  const url = voiceAssetUrl(rel);
  const res = await fetch(url);
  if (!res.ok) throw new Error(rel + ': ' + res.status + ' ' + (res.statusText || ''));
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || typeof res.body.getReader !== 'function') {
    const buf = await res.arrayBuffer();
    if (onProgress) onProgress(buf.byteLength, total || buf.byteLength);
    return buf;
  }
  const reader = res.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const step = await reader.read();
    if (step.done) break;
    const v = step.value;
    parts.push(v);
    got += v.length;
    if (onProgress) onProgress(got, total);
  }
  const out = new Uint8Array(got);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out.buffer;
}

// Kontroler dyktowania: start() ładuje (lazy) wasm+model, otwiera mikrofon i streamuje tekst; stop() kończy + drugi przebieg.
export function createDictation(options) {
  const opts = options || {};
  const onStatus = typeof opts.onStatus === 'function' ? opts.onStatus : () => {};
  const onTranscript = typeof opts.onTranscript === 'function' ? opts.onTranscript : () => {};
  const onError = typeof opts.onError === 'function' ? opts.onError : () => {};
  const assembler = createTranscriptAssembler();
  const silenceDetector = createVoiceSilenceDetector(); // S702: auto-koniec wypowiedzi po ciszy
  let worker = null, workerUrl = null;
  let readyPromise = null, readyResolve = null, readyReject = null;
  let modelPromise = null, modelResolve = null, modelReject = null;
  let loadingPromise = null, modelReady = false;
  let stream = null, audioCtx = null, srcNode = null, micNode = null;
  let active = false, finalizing = false, rawMode = true, heard = 0, peak = 0, reopenBusy = false;

  function makeWorker() {
    if (worker) return worker;
    workerUrl = URL.createObjectURL(new Blob([VOICE_WORKER_SOURCE], { type: 'text/javascript' }));
    worker = new Worker(workerUrl);
    worker.onmessage = (ev) => onWorker(ev.data);
    worker.onerror = (ev) => {
      const msg = (ev && ev.message) || 'worker error';
      onError(msg);
    };
    return worker;
  }
  function waitReady() {
    if (!readyPromise) readyPromise = new Promise((res, rej) => { readyResolve = res; readyReject = rej; });
    return readyPromise;
  }
  function waitModel() {
    if (!modelPromise) modelPromise = new Promise((res, rej) => { modelResolve = res; modelReject = rej; });
    return modelPromise;
  }
  function onWorker(m) {
    if (!m || !m.type) return;
    if (m.type === 'ready') { if (readyResolve) readyResolve(true); }
    else if (m.type === 'loaded') { modelReady = true; if (modelResolve) modelResolve(true); }
    else if (m.type === 'error') {
      const err = new Error(m.text || 'tinyasr error');
      if (readyReject) readyReject(err);
      if (modelReject) modelReject(err);
      onError(err.message);
      if (active || finalizing) { active = false; finalizing = false; closeMic(); onStatus({ state: 'error', message: err.message }); }
    } else if (m.type === 'events') {
      const text = assembler.handleEvents(m.ev);
      onTranscript(text, { final: !!m.final });
      if (m.final) onStatus({ state: 'done' });
    } else if (m.type === 'stopped') {
      finalizing = false;
      active = false;
      onStatus({ state: 'idle' });
    }
  }

  async function loadAll() {
    if (modelReady) return;
    if (loadingPromise) return loadingPromise;
    loadingPromise = (async () => {
      onStatus({ state: 'loading' });
      makeWorker();
      // (worker tworzony w makeWorker; wasm/vad/model ładowane dopiero tutaj — nie na starcie aplikacji)
      // wasm: preferuj relaxed SIMD, jeśli waliduje się w tej przeglądarce; inaczej zwykły build
      let wasmBuf = null;
      try {
        const rb = await fetchAsset(VOICE_FILES.wasmRelaxed);
        if (hasWasmSimd() && WebAssembly.validate(new Uint8Array(rb))) wasmBuf = rb;
      } catch (e) {}
      if (!wasmBuf) wasmBuf = await fetchAsset(VOICE_FILES.wasm);
      if (!WebAssembly.validate(new Uint8Array(wasmBuf))) throw new Error('WebAssembly SIMD niedostępny');
      const [vadGz, paraGz] = await Promise.all([
        fetchAsset(VOICE_FILES.vad),
        fetchAsset(VOICE_FILES.para).catch(() => null)
      ]);
      const vadBuf = await gunzip(vadGz);
      const paraBuf = paraGz ? await gunzip(paraGz).catch(() => null) : null;
      const readyP = waitReady();
      const initMsg = { type: 'init', wasm: wasmBuf, vad: vadBuf, para: paraBuf };
      const transfer = [wasmBuf, vadBuf].concat(paraBuf ? [paraBuf] : []);
      worker.postMessage(initMsg, transfer);
      await readyP;
      // model PL (~30 MB gzip) — pobierany dopiero teraz, z progresem
      const modelGz = await fetchAsset(VOICE_FILES.model, (got, total) => onStatus({ state: 'downloading', loaded: got, total: total || 0 }));
      onStatus({ state: 'unpacking' });
      const modelBuf = await gunzip(modelGz);
      const loadedP = waitModel();
      worker.postMessage({ type: 'model', file: VOICE_MODEL_FILE, buf: modelBuf }, [modelBuf]);
      await loadedP;
      modelReady = true;
    })();
    try { await loadingPromise; }
    catch (err) {
      loadingPromise = null; readyPromise = null; modelPromise = null;
      throw err;
    }
  }

  function closeMic() {
    try { if (micNode && micNode.disconnect) micNode.disconnect(); } catch (e) {}
    try { if (srcNode && srcNode.disconnect) srcNode.disconnect(); } catch (e) {}
    try { if (stream) stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
    try { if (audioCtx && audioCtx.close) audioCtx.close(); } catch (e) {}
    micNode = null; srcNode = null; stream = null; audioCtx = null;
  }

  async function setupMic(processed) {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    if (!nav || !nav.mediaDevices || !nav.mediaDevices.getUserMedia) throw new Error('Brak dostępu do mikrofonu');
    const constraints = { audio: processed ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true } : { echoCancellation: false, noiseSuppression: false, autoGainControl: false } };
    stream = await nav.mediaDevices.getUserMedia(constraints);
    const AC = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) || (typeof AudioContext !== 'undefined' ? AudioContext : null);
    if (!AC) throw new Error('Brak AudioContext');
    audioCtx = new AC();
    const workletUrl = URL.createObjectURL(new Blob([VOICE_WORKLET_SOURCE], { type: 'text/javascript' }));
    await audioCtx.audioWorklet.addModule(workletUrl);
    try { URL.revokeObjectURL(workletUrl); } catch (e) {}
    micNode = new AudioWorkletNode(audioCtx, 'tinyasr-mic');
    micNode.port.onmessage = (ev) => onChunk(ev.data);
    srcNode = audioCtx.createMediaStreamSource(stream);
    srcNode.connect(micNode);
    if (audioCtx.state === 'suspended') await audioCtx.resume();
  }

  function onChunk(x) {
    if (!active || !x || !x.length) return;
    for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > peak) peak = v; }
    heard += x.length;
    const det = silenceDetector.push(x); // S702: cisza po mowie -> auto-koniec wypowiedzi
    if (heard >= 2 * 16000 && peak < 0.001 && rawMode && !reopenBusy) {
      // 2 s ciszy z surowego mikrofonu: niektóre przeglądarki dostarczają dźwięk tylko z przetwarzaniem — otwórz ponownie
      rawMode = false; reopenBusy = true; heard = 0;
      closeMic();
      setupMic(true).then(() => { reopenBusy = false; }).catch(() => { reopenBusy = false; });
    }
    try { worker.postMessage({ type: 'audio', x }, [x.buffer]); } catch (e) {}
    if (det && det.autoEnd && active) stop(true); // S702: auto-finish po ~1 s ciszy
  }

  async function start() {
    if (active || finalizing) return false;
    active = true;
    try {
      await loadAll();
      assembler.reset();
      silenceDetector.reset(); // S702
      worker.postMessage({ type: 'start', lang: VOICE_LANG });
      rawMode = true; heard = 0; peak = 0; reopenBusy = false;
      await setupMic(false);
      onStatus({ state: 'listening' });
      return true;
    } catch (err) {
      active = false; closeMic();
      onError(err && err.message ? err.message : String(err));
      onStatus({ state: 'error', message: err && err.message ? err.message : String(err) });
      return false;
    }
  }

  function stop(auto) {
    if (!active && !finalizing) return false;
    active = false; finalizing = true;
    closeMic();
    onStatus({ state: 'processing', auto: !!auto });
    try { if (worker) worker.postMessage({ type: 'stop' }); } catch (e) {}
    return true;
  }

  function dispose() {
    active = false; finalizing = false; closeMic();
    try { if (worker) worker.terminate(); } catch (e) {}
    try { if (workerUrl) URL.revokeObjectURL(workerUrl); } catch (e) {}
    worker = null;
  }

  return {
    start, stop, dispose,
    isActive() { return active; },
    isBusy() { return active || finalizing; },
    isModelReady() { return modelReady; }
  };
}

// S703: jedno współdzielone dyktowanie (jeden worker + jeden model w pamięci) dla linii komend i formularza uwag.
let sharedDictation = null;
let sharedVoiceListeners = {};
export function getSharedDictation(listeners) {
  if (listeners && typeof listeners === 'object') sharedVoiceListeners = listeners;
  if (!sharedDictation) {
    const base = createDictation({
      onStatus: (st) => { if (sharedVoiceListeners.onStatus) sharedVoiceListeners.onStatus(st); },
      onTranscript: (tx, info) => { if (sharedVoiceListeners.onTranscript) sharedVoiceListeners.onTranscript(tx, info); },
      onError: (msg) => { if (sharedVoiceListeners.onError) sharedVoiceListeners.onError(msg); }
    });
    sharedDictation = Object.assign({}, base, { setListeners(l) { sharedVoiceListeners = (l && typeof l === 'object') ? l : {}; } });
  }
  return sharedDictation;
}
export function setSharedDictationListeners(listeners) {
  sharedVoiceListeners = (listeners && typeof listeners === 'object') ? listeners : {};
}
