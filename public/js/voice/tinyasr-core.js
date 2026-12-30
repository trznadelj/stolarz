// S691: czysta logika dyktowania głosowego tinyasr (bez DOM/workerów — testowalna w Node).
export const VOICE_SAMPLE_RATE = 16000;
export const VOICE_CHUNK_SAMPLES = 640; // 40 ms przy 16 kHz
export const VOICE_LANG = 'pl';
export const VOICE_MODEL_FILE = 'pl-cs-sk.tzf';
export const VOICE_WASM_DIR = 'wasm/tinyasr/';
export const VOICE_MODEL_DIR = 'models/tinyasr/';
export const VOICE_FILES = {
  wasm: 'wasm/tinyasr/tinyasr.wasm',
  wasmRelaxed: 'wasm/tinyasr/tinyasr-relaxed.wasm',
  model: 'models/tinyasr/pl-cs-sk.tzf.gz',
  vad: 'models/tinyasr/silero_vad.onnx.gz',
  para: 'models/tinyasr/tinypar.tpar.gz'
};

// Minimalny moduł wasm używający standardowego SIMD (v128) — WebAssembly.validate zwraca true tylko gdy przeglądarka ma SIMD.
export const VOICE_SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

export function hasWasmSimd(webAssembly) {
  const wa = webAssembly !== undefined ? webAssembly : (typeof WebAssembly !== 'undefined' ? WebAssembly : null);
  try {
    if (!wa || typeof wa.validate !== 'function') return false;
    return !!wa.validate(VOICE_SIMD_PROBE);
  } catch (e) { return false; }
}

export function voiceSupport(env) {
  const e = env || {};
  const nav = e.navigator !== undefined ? e.navigator : (typeof navigator !== 'undefined' ? navigator : null);
  const win = e.window !== undefined ? e.window : (typeof window !== 'undefined' ? window : null);
  const simd = hasWasmSimd(e.WebAssembly);
  const worker = !!(e.Worker !== undefined ? e.Worker : (typeof Worker !== 'undefined' ? Worker : null));
  const media = !!(nav && nav.mediaDevices && typeof nav.mediaDevices.getUserMedia === 'function');
  const audioCtx = !!(e.AudioContext !== undefined ? e.AudioContext : (win && (win.AudioContext || win.webkitAudioContext)));
  const audioWorklet = !!(e.AudioWorkletNode !== undefined ? e.AudioWorkletNode : (typeof AudioWorkletNode !== 'undefined' ? AudioWorkletNode : null));
  const ok = simd && worker && media && audioCtx && audioWorklet;
  return { ok, simd, worker, media, audioCtx, audioWorklet, reason: ok ? '' : (!simd ? 'simd' : (!media ? 'mic' : (!worker || !audioCtx || !audioWorklet ? 'audio' : ''))) };
}

export function voiceAssetUrl(rel, baseUrl) {
  const base = baseUrl || import.meta.url;
  return new URL('../../' + rel, base).href;
}

// Dzieli PCM na kawałki 40 ms (640 próbek przy 16 kHz) — 1 s audio = 25 kawałków.
export function splitPcmChunks(samples, size) {
  const n = Math.max(1, Number(size) || VOICE_CHUNK_SAMPLES);
  const src = samples instanceof Float32Array ? samples : Float32Array.from(samples || []);
  const out = [];
  for (let i = 0; i < src.length; i += n) out.push(src.slice(i, i + n));
  return out;
}

// Resampling liniowy do 16 kHz (odpowiednik pracy AudioWorkletProcessor; używany też w testach).
export function resampleTo16k(samples, inputRate) {
  const src = samples instanceof Float32Array ? samples : Float32Array.from(samples || []);
  const rate = Number(inputRate) || VOICE_SAMPLE_RATE;
  if (rate === VOICE_SAMPLE_RATE) return src.slice();
  if (!src.length || rate <= 0) return new Float32Array(0);
  const ratio = rate / VOICE_SAMPLE_RATE;
  const outLen = Math.max(1, Math.floor(src.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const t = i * ratio;
    const k = Math.floor(t), f = t - k;
    const a = src[Math.max(0, Math.min(src.length - 1, k))];
    const b = src[Math.max(0, Math.min(src.length - 1, k + 1))];
    out[i] = a + (b - a) * f;
  }
  return out;
}

export function wordText(w) { return w && w.text != null ? String(w.text) : ''; }
export function wordsToText(words) {
  const list = Array.isArray(words) ? words : [];
  let out = '';
  for (let i = 0; i < list.length; i++) {
    const w = list[i];
    const tx = wordText(w);
    if (!tx) continue;
    if (i > 0 && !w.join) out += ' ';
    out += tx;
  }
  return out;
}

// Składa tekst z eventów tinyasr: commit (dopisz), replace (drugi przebieg/akapity), partial (podgląd na żywo).
export function createTranscriptAssembler() {
  const state = { committed: [], open: [], tail: [] };
  const joinSections = () => {
    let out = '';
    for (const sec of [state.committed, state.open, state.tail]) {
      if (!sec || !sec.length) continue;
      const tx = wordsToText(sec);
      if (!tx) continue;
      if (out && !(sec[0] && sec[0].join)) out += ' ';
      out += tx;
    }
    return out;
  };
  return {
    state,
    handleEvents(events) {
      const list = Array.isArray(events) ? events : [];
      for (const e of list) {
        if (!e || !e.type) continue;
        if (e.type === 'commit') {
          state.committed.push(...(Array.isArray(e.words) ? e.words : []));
          state.open = []; state.tail = [];
        } else if (e.type === 'replace') {
          state.committed = (Array.isArray(e.words) ? e.words : []).slice();
          state.open = []; state.tail = [];
        } else if (e.type === 'partial') {
          state.open = Array.isArray(e.open) ? e.open : [];
          state.tail = Array.isArray(e.tail) ? e.tail : [];
        }
      }
      return joinSections();
    },
    reset() { state.committed = []; state.open = []; state.tail = []; return ''; },
    text() { return joinSections(); }
  };
}

// Wstawia transkrypt do pola: nie nadpisuje ręcznie wpisanego tekstu — dopisuje na końcu.
export function composeVoiceFieldText(base, transcript) {
  const b = String(base == null ? '' : base);
  const raw = String(transcript == null ? '' : transcript);
  const t = raw.trim();
  if (!t) return b;
  // S702: opakowany tekst z mikrofonu (nowa linia + cudzysłów) zachowuje nowe linie — nie przycinamy ich trim()
  if (/^\s*\n/.test(raw)) return b ? b.replace(/\s+$/, '') + raw : raw;
  if (/\n\s*$/.test(raw)) return (b ? (/\s$/.test(b) ? b : b + ' ') : '') + raw;
  if (!b) return t;
  return /\s$/.test(b) ? b + t : b + ' ' + t;
}

export function transcriptToCommand(transcript) {
  return String(transcript == null ? '' : transcript).replace(/\s+/g, ' ').trim();
}

// S702: detekcja końca wypowiedzi z energii kawałków AudioWorkletu (40 ms) — cisza po mowie = auto-koniec.
export const VOICE_AUTO_END_SILENCE_MS = 1000;
export const VOICE_AUTO_END_MIN_SPEECH_MS = 200;
export const VOICE_AUTO_END_THRESHOLD = 0.012;
export function createVoiceSilenceDetector(opts) {
  const o = opts || {};
  const chunkMs = Number(o.chunkMs) || 40;
  const silenceMsLimit = o.silenceMs != null ? Number(o.silenceMs) : VOICE_AUTO_END_SILENCE_MS;
  const minSpeechMs = o.minSpeechMs != null ? Number(o.minSpeechMs) : VOICE_AUTO_END_MIN_SPEECH_MS;
  const threshold = o.threshold != null ? Number(o.threshold) : VOICE_AUTO_END_THRESHOLD;
  let speechMs = 0, silentMs = 0, heardSpeech = false, ended = false;
  const rmsOf = (samples) => {
    if (!samples || !samples.length) return 0;
    let e = 0;
    for (let i = 0; i < samples.length; i++) e += samples[i] * samples[i];
    return Math.sqrt(e / samples.length);
  };
  return {
    push(samples) {
      const rms = rmsOf(samples);
      const speech = rms >= threshold;
      if (speech) { speechMs += chunkMs; heardSpeech = true; silentMs = 0; ended = false; }
      else if (heardSpeech) { silentMs += chunkMs; }
      const autoEnd = heardSpeech && !ended && speechMs >= minSpeechMs && silentMs >= silenceMsLimit;
      if (autoEnd) ended = true;
      return { rms, speech, speechMs, silentMs, autoEnd };
    },
    reset() { speechMs = 0; silentMs = 0; heardSpeech = false; ended = false; },
    state() { return { speechMs, silentMs, heardSpeech, ended }; }
  };
}

// S702: domyślne opakowanie tekstu z mikrofonu w linii komend: nowa linia + cudzysłowy + nowa linia na końcu.
export function wrapVoiceCommandText(transcript) {
  const clean = transcriptToCommand(transcript);
  if (!clean) return '';
  return 'nl "' + clean + '"'; // S705 korekta: komenda nl (natural language), bez znaków nowej linii
}

// S703: formatowanie transkryptu dla pola — linia komend (opakowanie po finalu) albo zwykły tekst (uwagi).
export function formatVoiceTranscript(transcript, info, wrapCommand) {
  let clean = transcriptToCommand(transcript);
  const final = !!(info && info.final);
  if (final && wrapCommand) clean = wrapVoiceCommandText(clean);
  return clean;
}
