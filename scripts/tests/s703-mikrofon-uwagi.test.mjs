// S703: mikrofon dyktowania przy formularzu uwag (feedback) — ten sam silnik tinyasr (jedno ładowanie modelu), zwykły tekst do textarea.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as core from '../../public/js/voice/tinyasr-core.js';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const FB = read('public/js/feedback.js');
const MIC = read('public/js/voice/voice-mic.js');
const UI = read('public/js/voice/voice-ui.js');
const ENGINE = read('public/js/voice/tinyasr-voice.js');
const CSS = read('public/style.css');
const S703 = CSS.slice(CSS.indexOf('/* === S703:'));

test('S703 (1): wspólny helper — voice-mic.js używany przez linię komend i uwagi; jedno ładowanie modelu (singleton)', () => {
  assert.ok(UI.includes("import { bindVoiceMic } from './voice-mic.js';"), 'voice-ui używa wspólnego helpera');
  assert.ok(FB.includes("import { bindVoiceMic } from './voice/voice-mic.js';"), 'feedback.js używa wspólnego helpera');
  assert.ok(MIC.includes("import('./tinyasr-voice.js')"), 'leniwy import silnika w helperze');
  assert.ok(MIC.includes('export function bindVoiceMic('), 'eksport bindVoiceMic');
  assert.ok(MIC.includes('loadSharedDictation'), 'wspólny loader');
  assert.ok(ENGINE.includes('export function getSharedDictation('), 'singleton silnika');
  assert.ok(ENGINE.includes('if (!sharedDictation) {') && ENGINE.includes('sharedDictation = Object.assign({}, base, { setListeners(l)'), 'jeden kontroler/model współdzielony');
  assert.ok(MIC.includes("mod.getSharedDictation(listeners)") && MIC.includes('setListeners(listeners)'), 'podmiana listenerów zamiast drugiego ładowania');
  assert.ok(!MIC.includes('createDictation(listeners)') || MIC.includes('typeof mod.getSharedDictation'), 'getSharedDictation preferowane');
  assert.ok(!UI.includes('createDictation') && !FB.includes('createDictation'), 'UI nie tworzą własnych silników');
});

test('S703 (2): formularz uwag — przycisk mikrofonu przy textarea (fb-mic), aria/i18n, wspólny helper, stop przy zamknięciu', () => {
  assert.ok(FB.includes("id: 'fb-mic'"), 'przycisk #fb-mic w dialogu uwag');
  assert.ok(FB.includes("className: 'fb-mic hidden'"), 'domyślnie ukryty (pokazywany przy SIMD)');
  assert.ok(FB.includes("id: 'fb-voice-note'"), 'status dyktowania w formularzu uwag');
  assert.ok(FB.includes("micBtn.setAttribute('data-i18n-title', 'voice.feedbackMic')") && FB.includes("micBtn.setAttribute('data-i18n-aria-label', 'voice.feedbackAria')"), 'aria i18n przycisku');
  assert.ok(FB.includes("const textRow = mk(doc, 'div', { className: 'fb-text-row' });") && FB.includes('textRow.appendChild(textEl); textRow.appendChild(micBtn);'), 'mikrofon obok textarea w jednym wierszu');
  assert.ok(FB.includes("fbMic = bindVoiceMic({ doc, win, button: micBtn, input: textEl, note: micNote, wrapCommand: false, titleKey: 'voice.feedbackMic', ariaKey: 'voice.feedbackAria' })"), 'helper podpięty do textarea (bez opakowywania)');
  assert.ok(FB.includes("if (fbMic && fbMic.getController)") && FB.includes('vc.stop()'), 'zamknięcie okna zatrzymuje dyktowanie');
  assert.ok(FB.includes("textEl = mk(doc, 'textarea', { id: 'fb-text'"), 'pole #fb-text nadal istnieje (idki bez zmian)');
});

test('S703 (3): wstawianie tekstu — uwagi jako zwykły tekst (bez cudzysłowów), linia komend z opakowaniem; streaming', () => {
  // helper formatuje wg trybu
  assert.equal(core.formatVoiceTranscript('  Dodaj uwagę  ', { final: false }, false), 'Dodaj uwagę', 'feedback: streaming/normalizacja');
  assert.equal(core.formatVoiceTranscript('Dodaj uwagę', { final: true }, false), 'Dodaj uwagę', 'feedback: final bez cudzysłowów');
  assert.equal(core.formatVoiceTranscript('Dodaj szafkę 600', { final: true }, true), 'nl "Dodaj szafkę 600"', 'linia komend: final jako komenda nl');
  assert.equal(core.formatVoiceTranscript('dodaj szaf', { final: false }, true), 'dodaj szaf', 'linia komend: streaming bez opakowania');
  assert.equal(core.composeVoiceFieldText('', core.formatVoiceTranscript('Uwaga o wycięciu', { final: true }, false)), 'Uwaga o wycięciu', 'wpis do textarea');
  assert.equal(core.composeVoiceFieldText('Początek.', core.formatVoiceTranscript('Dalsza uwaga', { final: true }, false)), 'Początek. Dalsza uwaga', 'dopisuje do istniejącej treści uwagi');
  assert.ok(MIC.includes('const clean = formatVoiceTranscript(text, info, wrapCommand);'), 'helper używa formatVoiceTranscript');
  assert.ok(MIC.includes('const next = composeVoiceFieldText(baseText, clean);') && MIC.includes('if (input.value !== next) input.value = next;'), 'wstawianie do pola (textarea/input)');
  assert.ok(FB.includes('wrapCommand: false'), 'feedback bez opakowywania w cudzysłów');
  assert.ok(UI.includes('wrapCommand: true'), 'linia komend z opakowaniem (S702)');
});

test('S703 (4): CSS przycisku w uwagach + i18n PL/EN + parzystość', () => {
  assert.match(S703, /\.fb-text-row \{[^}]*display:\s*flex;[^}]*gap:\s*8px/, 'wiersz textarea + mikrofon');
  assert.match(S703, /\.fb-mic \{[^}]*width:\s*44px;[^}]*height:\s*44px/, 'przycisk 44 px');
  assert.match(S703, /\.fb-mic\.hidden \{[^}]*display:\s*none !important/, 'ukryty bez SIMD');
  assert.match(S703, /\.fb-mic\.listening \{[^}]*border-color:\s*#e5484d/, 'stan słuchania');
  const noBraces = S703.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie');
  assert.equal(i18n.tIn('voice.feedbackMic', 'pl'), 'Dyktuj uwagę (PL)');
  assert.equal(i18n.tIn('voice.feedbackMic', 'en'), 'Dictate feedback (PL)');
  assert.ok(i18n.tIn('voice.feedbackAria', 'pl').includes('polski') && i18n.tIn('voice.feedbackAria', 'en').includes('Polish'));
  for (const k of ['voice.mic', 'voice.stop', 'voice.listening', 'voice.processingAuto', 'voice.unavailable']) assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'wspólne klucze: ' + k);
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
