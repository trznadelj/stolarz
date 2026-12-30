// S691: MVP dyktowania głosowego (tinyasr, PL) — przycisk mikrofonu w linii komend, lazy-load wasm+modelu,
// streaming + drugi przebieg, AudioWorklet 16 kHz/40 ms, brak precache modelu w sw.js, SIMD fallback, i18n PL/EN.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as core from '../../public/js/voice/tinyasr-core.js';
import * as eng from '../../public/js/voice/tinyasr-voice.js';
import * as i18n from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const exists = (p) => fs.existsSync(new URL(p, ROOT));
const INDEX = read('public/index.html');
const UI = read('public/js/voice/voice-ui.js');
const MIC = read('public/js/voice/voice-mic.js'); // S703: wspólny helper
const CORE = read('public/js/voice/tinyasr-core.js');
const ENGINE = read('public/js/voice/tinyasr-voice.js');
const SW = read('public/sw.js');
const GANSW = read('scripts/gen-sw.mjs');

test('S691 (1): UI — mikrofon w linii komend (aria, i18n), skrypt UI osobno; silnik ładowany dynamicznie po kliknięciu', () => {
  const i = INDEX.indexOf('id="cmd-mic"');
  assert.ok(i > 0, 'przycisk #cmd-mic w #cmd-bar');
  const cmdStart = INDEX.indexOf('id="cmd-bar"'), cmdEnd = INDEX.indexOf('</div>', cmdStart);
  const bar = INDEX.slice(cmdStart, cmdEnd);
  assert.ok(bar.includes('id="cmd-mic"') && bar.includes('id="cmd-voice-note"'), 'mikrofon + status w linii komend');
  const tag = bar.slice(bar.indexOf('<button', bar.indexOf('id="cmd-mic"') - 40), bar.indexOf('>', bar.indexOf('id="cmd-mic"')) + 1);
  assert.match(tag, /class="cmd-mic hidden"/, 'domyślnie ukryty (pokazywany po detekcji SIMD)');
  assert.match(tag, /data-i18n-title="voice\.mic"/, 'title i18n');
  assert.match(tag, /data-i18n-aria-label="voice\.micAria"/, 'aria-label i18n');
  assert.match(tag, /aria-pressed="false"/, 'aria-pressed');
  assert.ok(INDEX.includes('<script type="module" src="js/voice/voice-ui.js"></script>'), 'bootstrap UI jako osobny moduł');
  assert.ok(!INDEX.includes('pl-cs-sk') && !INDEX.includes('tinyasr.wasm') && !INDEX.includes('wasm/tinyasr'), 'index nie ładuje modelu/wasm na starcie');
  assert.ok(!MIC.includes("from './tinyasr-voice.js'"), 'voice-ui nie importuje silnika statycznie');
  assert.ok(MIC.includes("const mod = await import('./tinyasr-voice.js');"), 'dynamiczny import silnika dopiero po kliknięciu');
  assert.ok(MIC.includes("btn.addEventListener('click', async () => {"), 'klik mikrofonu');
  assert.ok(MIC.includes('btn.classList.remove(\'hidden\')') && MIC.includes("btn.classList.add(\'hidden\')"), 'pokaz/ukrycie wg SIMD');
  assert.ok(MIC.includes("note.setAttribute('data-i18n', 'voice.unavailable')") && MIC.includes("t('voice.unavailable')"), 'fallback: ukryty + komunikat PL/EN');
});

test('S691 (2): detekcja WebAssembly SIMD (przycisk tylko gdy SIMD; fallback bez SIMD)', () => {
  assert.equal(typeof core.hasWasmSimd, 'function');
  assert.equal(core.hasWasmSimd(), true, 'Node/V8 ma SIMD (probe validate)');
  assert.equal(core.hasWasmSimd({ validate: () => false }), false, 'brak SIMD');
  assert.equal(core.hasWasmSimd(null), false, 'brak WebAssembly');
  assert.equal(core.hasWasmSimd({ validate: () => { throw new Error('x'); } }), false, 'wyjątek = brak SIMD');
  const base = { navigator: { mediaDevices: { getUserMedia() {} } }, WebAssembly: { validate: () => true }, Worker: function () {}, AudioContext: function () {}, AudioWorkletNode: function () {} };
  assert.equal(core.voiceSupport(base).ok, true, 'pełne wsparcie');
  assert.equal(core.voiceSupport(base).simd, true);
  const noSimd = core.voiceSupport(Object.assign({}, base, { WebAssembly: { validate: () => false } }));
  assert.equal(noSimd.ok, false);
  assert.equal(noSimd.reason, 'simd', 'powód: simd');
  assert.equal(core.voiceSupport(Object.assign({}, base, { navigator: { mediaDevices: null } })).reason, 'mic', 'brak mikrofonu');
});

test('S691 (3): PCM 16 kHz / 40 ms (640 próbek) — 1 s = 25 kawałków; resampling do 16 kHz; AudioWorklet', () => {
  assert.equal(core.VOICE_SAMPLE_RATE, 16000);
  assert.equal(core.VOICE_CHUNK_SAMPLES, 640);
  const chunks = core.splitPcmChunks(new Float32Array(16000).fill(0.25), core.VOICE_CHUNK_SAMPLES);
  assert.equal(chunks.length, 25, '16000 / 640 = 25 kawałków 40 ms');
  assert.ok(chunks.every((c) => c.length === 640 && Math.abs(c[0] - 0.25) < 1e-6), 'każdy kawałek 640 próbek');
  assert.equal(core.splitPcmChunks(new Float32Array(700), 640).map((c) => c.length).join(','), '640,60', 'reszta zachowana');
  const r = core.resampleTo16k(new Float32Array(48000).fill(0.5), 48000);
  assert.equal(r.length, 16000, '48 kHz -> 16 kHz = 16000 próbek na sekundę');
  assert.ok(Math.abs(r[100] - 0.5) < 1e-6, 'stały sygnał zachowany');
  assert.equal(core.resampleTo16k(new Float32Array(16000).fill(0.1), 16000).length, 16000, '16 kHz bez zmian');
  assert.ok(eng.VOICE_WORKLET_SOURCE.includes('sampleRate / 16000'), 'worklet resample do 16k');
  assert.ok(eng.VOICE_WORKLET_SOURCE.includes('this.o.length >= 640'), 'worklet wysyła kawałki 640 (40 ms)');
  assert.ok(eng.VOICE_WORKLET_SOURCE.includes("registerProcessor('tinyasr-mic'"), 'AudioWorkletProcessor zarejestrowany');
  assert.ok(ENGINE.includes('new AudioWorkletNode(audioCtx'), 'użycie AudioWorkletNode');
});

test('S691 (4): tekst rośnie na żywo (partial), commit i drugi przebieg (replace) — składanie transkryptu', () => {
  const a = core.createTranscriptAssembler();
  assert.equal(a.handleEvents([]), '');
  assert.equal(a.handleEvents([]), '');
  let t = a.handleEvents([{ type: 'partial', open: [{ text: 'dodaj' }], tail: [{ text: 'szaf' }] }]);
  assert.equal(t, 'dodaj szaf', 'streaming: partial na żywo');
  t = a.handleEvents([{ type: 'partial', open: [{ text: 'dodaj' }], tail: [{ text: 'szafkę' }] }]);
  assert.equal(t, 'dodaj szafkę', 'tekst rośnie');
  t = a.handleEvents([{ type: 'commit', words: [{ text: 'Dodaj', start: 0 }, { text: 'szafkę', start: 0.4 }] }, { type: 'partial', open: [{ text: '600' }], tail: [] }]);
  assert.equal(t, 'Dodaj szafkę 600', 'commit + nowy partial');
  t = a.handleEvents([{ type: 'replace', words: [{ text: 'Dodaj' }, { text: 'szafkę' }, { text: '600' }] }]);
  assert.equal(t, 'Dodaj szafkę 600', 'drugi przebieg (replace)');
  t = a.handleEvents([{ type: 'replace', words: [{ text: 'Dodaj' }, { text: 'szafę' }, { text: '600' }, { text: 'mm', join: true }] }]);
  assert.equal(t, 'Dodaj szafę 600mm', 'słowo z join bez spacji');
  assert.ok(ENGINE.includes("m.type === 'events'") || ENGINE.includes("m.type === 'events'"), 'obsługa eventów z workera');
  assert.ok(ENGINE.includes("assembler.handleEvents(m.ev)"), 'eventy -> asembler');
  assert.ok(ENGINE.includes("onTranscript(text, { final: !!m.final })"), 'onTranscript z partial i final');
  assert.ok(ENGINE.includes("postMessage({ type: 'events', ev, final: true })"), 'finish() wysyła drugi przebieg (final)');
});

test('S691 (5): przekazanie tekstu do pola linii komend (streaming + final; nie nadpisuje ręcznie wpisanego tekstu)', () => {
  assert.equal(core.composeVoiceFieldText('', 'Dodaj szafkę'), 'Dodaj szafkę');
  assert.equal(core.composeVoiceFieldText('dodaj ', 'szafkę 600'), 'dodaj szafkę 600', 'spacja już jest');
  assert.equal(core.composeVoiceFieldText('dodaj', 'szafkę'), 'dodaj szafkę', 'dopisuje po spacji');
  assert.equal(core.composeVoiceFieldText('abc', ''), 'abc', 'brak transkryptu nie czyści pola');
  assert.equal(core.transcriptToCommand('  Dodaj   szafkę 600  '), 'Dodaj szafkę 600', 'normalizacja spacji');
  assert.ok(MIC.includes('const next = composeVoiceFieldText(baseText, clean);'), 'pole = baza + transkrypt');
  assert.ok(MIC.includes('if (input.value !== next) input.value = next;'), 'aktualizacja pola na żywo');
  assert.ok(MIC.includes('baseText = input ? input.value : \'\';'), 'zapamiętanie ręcznie wpisanego tekstu');
  // pole nie jest wysyłane do parsera komend automatycznie
  assert.ok(!MIC.includes('runCommand'), 'dyktowanie tylko wpisuje tekst (Enter uruchamia komendę)');
});

test('S691 (6): lazy-load — worker single-thread, wasm/model dopiero w start()/loadAll, brak SharedArrayBuffer/COOP/COEP', () => {
  assert.ok(ENGINE.includes('export function createDictation('), 'fabryka kontrolera');
  assert.ok(ENGINE.includes("const { VOICE_FILES") || ENGINE.includes('VOICE_FILES'), 'ścieżki zasobów');
  assert.ok(CORE.includes("wasm/tinyasr/tinyasr.wasm"), 'ścieżka wasm');
  assert.ok(CORE.includes("models/tinyasr/pl-cs-sk.tzf.gz"), 'ścieżka modelu PL');
  assert.ok(CORE.includes("models/tinyasr/silero_vad.onnx.gz"), 'ścieżka VAD');
  assert.ok(CORE.includes("models/tinyasr/tinypar.tpar.gz"), 'ścieżka tinypar');
  assert.ok(ENGINE.includes('async function loadAll()') && ENGINE.includes('async function start()'), 'ładowanie w start/loadAll');
  assert.ok(ENGINE.includes("onStatus({ state: 'downloading'"), 'progres pobierania modelu');
  assert.ok(ENGINE.includes('DecompressionStream'), 'gzip przez DecompressionStream');
  assert.ok(ENGINE.includes("new Worker(workerUrl)"), 'Web Worker');
  assert.ok(eng.VOICE_WORKER_SOURCE.includes('tinyasr_load') && eng.VOICE_WORKER_SOURCE.includes('tinyasr_session_new') && eng.VOICE_WORKER_SOURCE.includes('tinyasr_session_push') && eng.VOICE_WORKER_SOURCE.includes('tinyasr_session_finish'), 'API tinyasr w workerze');
  assert.ok(!eng.VOICE_WORKER_SOURCE.includes('SharedArrayBuffer') && !ENGINE.includes('SharedArrayBuffer'), '1 wątek bez SharedArrayBuffer');
  assert.ok(!SW.includes('Cross-Origin-Opener-Policy') && !SW.includes('Cross-Origin-Embedder-Policy'), 'bez COOP/COEP w sw.js');
  assert.ok(!ENGINE.includes('crossOriginIsolated'), 'bez crossOriginIsolated');
});

test('S691 (7): assety (model PL ~30 MiB, wasm, VAD, tinypar) istnieją i są poprawne; brak precache modelu w sw.js', () => {
  for (const rel of ['public/wasm/tinyasr/tinyasr.wasm', 'public/wasm/tinyasr/tinyasr-relaxed.wasm', 'public/models/tinyasr/pl-cs-sk.tzf.gz', 'public/models/tinyasr/silero_vad.onnx.gz', 'public/models/tinyasr/tinypar.tpar.gz']) {
    assert.ok(exists(rel), 'plik: ' + rel);
  }
  const model = fs.statSync(new URL('public/models/tinyasr/pl-cs-sk.tzf.gz', ROOT));
  assert.ok(model.size > 29 * 1024 * 1024 && model.size < 32 * 1024 * 1024, 'model PL gzip ~30,3 MiB (' + (model.size / 1048576).toFixed(2) + ' MiB)');
  const head = fs.readFileSync(new URL('public/models/tinyasr/pl-cs-sk.tzf.gz', ROOT)).subarray(0, 2);
  assert.equal(head[0], 0x1f); assert.equal(head[1], 0x8b, 'model jest gzip');
  const wasm = fs.readFileSync(new URL('public/wasm/tinyasr/tinyasr.wasm', ROOT));
  assert.ok(wasm.length > 500000 && wasm.length < 1000000, 'wasm ~0,9 MB');
  assert.equal(WebAssembly.validate(wasm), true, 'wasm waliduje się');
  const ex = WebAssembly.Module.exports(new WebAssembly.Module(wasm)).map((e) => e.name);
  for (const fn of ['tinyasr_load', 'tinyasr_session_new', 'tinyasr_session_push', 'tinyasr_session_finish', 'tinyasr_session_free']) assert.ok(ex.includes(fn), 'eksport ' + fn);
  // precache: sw.js nie zawiera modelu/wasm tinyasr; gen-sw nie whitelistuje models/tinyasr ani wasm/tinyasr (tylko runtime)
  assert.ok(!SW.includes('models/tinyasr') && !SW.includes('wasm/tinyasr'), 'sw.js SHELL bez modelu/wasm tinyasr');
  assert.ok(!/PRECACHE_ONLY[\s\S]*models\/tinyasr[\s\S]*isLazy/.test(GANSW), 'gen-sw nie precachuje models/tinyasr');
  assert.ok(/const PRECACHE_ONLY = \[/.test(GANSW) && /const isLazy = \(r\) => LAZY_OFFLINE/.test(GANSW), 'gen-sw: tylko whitelist do precache (model poza)');
  assert.ok(SW.includes('caches.open(CACHE).then((cache) => cache.put(e.request, c))'), 'SW cachuje zasoby przy pierwszym pobraniu (runtime)');
});

test('S691 (8): i18n PL/EN (etykiety, statusy, fallback SIMD) + parzystość', () => {
  i18n.setLang('pl');
  assert.equal(i18n.t('voice.mic'), 'Dyktuj głosowo (PL)');
  assert.equal(i18n.t('voice.stop'), 'Zatrzymaj dyktowanie');
  assert.match(i18n.t('voice.downloading'), /MB/);
  assert.equal(i18n.t('voice.listening'), 'Słucham…');
  assert.match(i18n.t('voice.unavailable'), /WebAssembly SIMD/);
  i18n.setLang('en');
  assert.equal(i18n.t('voice.mic'), 'Dictate (PL)');
  assert.equal(i18n.t('voice.stop'), 'Stop dictation');
  assert.equal(i18n.t('voice.listening'), 'Listening…');
  assert.match(i18n.t('voice.unavailable'), /WebAssembly SIMD/);
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
