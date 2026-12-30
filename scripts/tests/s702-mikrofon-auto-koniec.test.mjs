// S702: tryb mikrofonowy — auto-koniec wypowiedzi po ciszy (VAD/energia z AudioWorkletu) + opakowanie tekstu w linii komend.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as core from '../../public/js/voice/tinyasr-core.js';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const ENGINE = read('public/js/voice/tinyasr-voice.js');
const UI = read('public/js/voice/voice-ui.js');
const MIC = read('public/js/voice/voice-mic.js');
const speechChunk = (amp) => { const a = new Float32Array(core.VOICE_CHUNK_SAMPLES); for (let i = 0; i < a.length; i++) a[i] = Math.sin(i / 4) * (amp == null ? 0.25 : amp); return a; };
const silenceChunk = () => new Float32Array(core.VOICE_CHUNK_SAMPLES);

test('S702 (1): detektor ciszy — auto-koniec po ~1 s ciszy po mowie, bez ucinania w trakcie mowy', () => {
  assert.equal(core.VOICE_AUTO_END_SILENCE_MS, 1000);
  assert.ok(core.VOICE_AUTO_END_MIN_SPEECH_MS >= 120 && core.VOICE_AUTO_END_MIN_SPEECH_MS <= 300);
  const d = core.createVoiceSilenceDetector();
  for (let i = 0; i < 5; i++) assert.equal(d.push(speechChunk()).autoEnd, false, 'mowa: brak auto-koniec (' + i + ')');
  assert.equal(d.state().heardSpeech, true);
  assert.equal(d.state().speechMs, 200, '5 kawałków × 40 ms = 200 ms mowy');
  for (let i = 0; i < 10; i++) assert.equal(d.push(silenceChunk()).autoEnd, false, 'krótka pauza 400 ms nie kończy');
  assert.equal(d.push(speechChunk()).autoEnd, false, 'mowa wraca — licznik ciszy reset');
  assert.equal(d.state().silentMs, 0, 'cisza wyzerowana po mowie');
  let endedAt = 0;
  for (let i = 1; i <= 25; i++) { const r = d.push(silenceChunk()); if (r.autoEnd) { endedAt = i; break; } }
  assert.equal(endedAt, 25, 'auto-koniec po 25 kawałkach ciszy = 1000 ms');
  assert.equal(d.push(silenceChunk()).autoEnd, false, 'auto-koniec zgłaszany tylko raz');
  d.reset();
  assert.equal(d.state().heardSpeech, false, 'reset przed nową wypowiedzią');
});

test('S702 (2): brak ucinania — ciągła mowa i krótkie pauzy (< 0,8 s) nie kończą nagrania', () => {
  const d = core.createVoiceSilenceDetector();
  for (let i = 0; i < 50; i++) assert.equal(d.push(speechChunk(0.2)).autoEnd, false, 'ciągła mowa (2 s)');
  for (let i = 0; i < 20; i++) assert.equal(d.push(silenceChunk()).autoEnd, false, 'pauza 800 ms jeszcze nie kończy');
  assert.equal(d.push(speechChunk(0.2)).autoEnd, false, 'mowa po 800 ms pauzy wznawia');
  for (let i = 0; i < 24; i++) assert.equal(d.push(silenceChunk()).autoEnd, false, 'krótka cisza 960 ms');
  assert.equal(d.push(silenceChunk()).autoEnd, true, 'dopiero 1000 ms ciszy kończy');
  // pojedynczy szum poniżej progu nie wystarcza (min. mowa 200 ms)
  const d2 = core.createVoiceSilenceDetector();
  assert.equal(d2.push(speechChunk(0.02)).autoEnd, false, 'krótki szum 40 ms to nie mowa');
  for (let i = 0; i < 30; i++) assert.equal(d2.push(silenceChunk()).autoEnd, false, 'bez pełnej mowy brak auto-koniec');
});

test('S702 (3): symulacja pełnego przebiegu — mowa + cisza -> auto-finish (drugi przebieg) -> tekst opakowany w polu', () => {
  const d = core.createVoiceSilenceDetector();
  for (let i = 0; i < 6; i++) d.push(speechChunk());
  let auto = false;
  for (let i = 0; i < 30 && !auto; i++) auto = d.push(silenceChunk()).autoEnd;
  assert.equal(auto, true, 'cisza po mowie -> auto-koniec');
  // drugi przebieg (worker finish) emituje replace z pełnym tekstem
  const asm = core.createTranscriptAssembler();
  asm.handleEvents([{ type: 'partial', open: [{ text: 'dodaj' }], tail: [{ text: 'szafkę' }] }]);
  const finalText = asm.handleEvents([{ type: 'replace', words: [{ text: 'Dodaj' }, { text: 'szafkę' }, { text: '600' }] }]);
  const wrapped = core.wrapVoiceCommandText(finalText);
  assert.equal(wrapped, 'nl "Dodaj szafkę 600"', 'komenda nl + tekst w cudzysłowach (bez newline)'); assert.ok(!wrapped.includes('\n'), 'brak znaków nowej linii');
  const field = core.composeVoiceFieldText('', wrapped);
  assert.equal(field, 'nl "Dodaj szafkę 600"', 'pole linii komend z komendą nl');
  assert.equal(core.wrapVoiceCommandText('  dodaj   szafkę  '), 'nl "dodaj szafkę"', 'normalizacja spacji');
  assert.equal(core.wrapVoiceCommandText(''), '', 'pusty tekst nie tworzy pustych cudzysłowów');
  // podczas streamingu (final=false) tekst jest nieopakowany — rośnie na żywo
  const live = core.composeVoiceFieldText('', core.transcriptToCommand('dodaj szaf'));
  assert.equal(live, 'dodaj szaf', 'streaming bez cudzysłowów/nowej linii');
});

test('S702 (4): silnik — detektor w onChunk, auto stop(true) z drugim przebiegiem, reset na starcie', () => {
  assert.ok(ENGINE.includes("import {\n  VOICE_LANG, VOICE_MODEL_FILE, VOICE_FILES, VOICE_CHUNK_SAMPLES,\n  hasWasmSimd, voiceAssetUrl, createTranscriptAssembler, createVoiceSilenceDetector\n} from './tinyasr-core.js';") || ENGINE.includes('createVoiceSilenceDetector'), 'import detektora');
  assert.ok(ENGINE.includes('const silenceDetector = createVoiceSilenceDetector();'), 'instancja detektora');
  assert.ok(ENGINE.includes('const det = silenceDetector.push(x); // S702: cisza po mowie -> auto-koniec wypowiedzi'), 'detekcja w onChunk');
  assert.ok(ENGINE.includes('if (det && det.autoEnd && active) stop(true); // S702: auto-finish po ~1 s ciszy'), 'auto stop(true)');
  assert.ok(ENGINE.includes('function stop(auto) {') && ENGINE.includes("onStatus({ state: 'processing', auto: !!auto });"), 'stop(auto) zgłasza auto-koniec');
  assert.ok(ENGINE.includes('silenceDetector.reset(); // S702'), 'reset detektora przy nowym nagraniu');
  assert.ok(ENGINE.includes("postMessage({ type: 'events', ev, final: true })"), 'auto-finish wysyła drugi przebieg (final)');
  assert.ok(ENGINE.includes('stop, dispose,') && ENGINE.includes('isActive()'), 'ręczny Stop nadal dostępny');
});

test('S702 (5): UI — final opakowany, streaming surowy; status auto-koniec; i18n PL/EN', () => {
  assert.ok(MIC.includes('formatVoiceTranscript') && read('public/js/voice/tinyasr-core.js').includes('export function formatVoiceTranscript('), 'formatVoiceTranscript w core');
  assert.ok(MIC.includes('const onTranscript = (text, info) => {'), 'onTranscript z info');
  assert.ok(read('public/js/voice/tinyasr-core.js').includes('const final = !!(info && info.final);'), 'flaga final w formatVoiceTranscript');
  assert.ok(MIC.includes('formatVoiceTranscript(text, info, wrapCommand)'), 'formatowanie: opakowanie tylko po zakończeniu linii komend');
  assert.ok(MIC.includes('const next = composeVoiceFieldText(baseText, clean);'), 'wpis do pola');
  assert.ok(MIC.includes("showNote(st.auto ? 'voice.processingAuto' : 'voice.processing'); // S702"), 'status auto-koniec');
  i18n.setLang('pl');
  assert.equal(i18n.t('voice.processingAuto'), 'Koniec wypowiedzi — przetwarzam…');
  assert.equal(i18n.t('voice.processing'), 'Przetwarzam…');
  i18n.setLang('en');
  assert.equal(i18n.t('voice.processingAuto'), 'End of speech — processing…');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
