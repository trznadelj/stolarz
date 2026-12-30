// S705: tryb mikrofonowy ciągły w linii komend — auto-koniec → \n"…" + Enter (komenda) → ~1 s → nasłuch znowu; Stop/Esc nie wznawia.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { bindVoiceMic } from '../../public/js/voice/voice-mic.js';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const UI = read('public/js/voice/voice-ui.js');
const MIC = read('public/js/voice/voice-mic.js');
const ENGINE = read('public/js/voice/tinyasr-voice.js');

function mkCls() {
  const set = new Set();
  return { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle: (c, on) => { const v = on === undefined ? !set.has(c) : !!on; if (v) set.add(c); else set.delete(c); return v; } };
}
const SUPPORT_ENV = { navigator: { mediaDevices: { getUserMedia() {} } }, WebAssembly: { validate: () => true }, Worker: function () {}, AudioContext: function () {}, AudioWorkletNode: function () {} };
function mkHarness(opts) {
  const o = opts || {};
  const btn = { classList: mkCls(), attrs: {}, disabled: false, title: '', listeners: {}, addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }, setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute(k) { delete this.attrs[k]; }, click() { return Promise.all((this.listeners.click || []).map((fn) => fn())); } };
  const note = { classList: mkCls(), textContent: '', setAttribute() {} };
  const outputEl = { textContent: '' };
  const events = []; const executed = [];
  let enterHandler = null;
  const input = { value: '', dispatchEvent(ev) { events.push(ev); if (ev && ev.key === 'Enter' && enterHandler) enterHandler(ev); return true; } };
  const docListeners = {};
  const doc = { getElementById: (id) => (id === 'cmd-output' ? outputEl : null), addEventListener(t, fn) { (docListeners[t] = docListeners[t] || []).push(fn); } };
  class FakeKE { constructor(type, init) { Object.assign(this, { type }, init || {}); } }
  const win = { KeyboardEvent: FakeKE };
  const timers = [];
  const setTimeoutF = (fn, ms) => { const t = { fn, ms, cleared: false }; timers.push(t); return t; };
  const clearTimeoutF = (t) => { if (t) t.cleared = true; };
  const output = { error: '' };
  enterHandler = () => { const val = input.value; executed.push(val); input.value = ''; outputEl.textContent = output.error; };
  const controller = {
    listeners: null, started: 0, stopped: 0,
    start() { this.started++; if (this.listeners) this.listeners.onStatus({ state: 'listening' }); return Promise.resolve(true); },
    stop() { this.stopped++; if (this.listeners) this.listeners.onStatus({ state: 'processing', auto: false }); return true; },
    setListeners(l) { this.listeners = l; },
    isBusy() { return false; }
  };
  const handle = bindVoiceMic({
    doc, win, button: btn, input, note, env: SUPPORT_ENV, outputEl,
    wrapCommand: true, autoSubmit: true, continuous: true, resumeMs: 1000,
    loadController: async (listeners) => { controller.listeners = listeners; return controller; },
    setTimeout: setTimeoutF, clearTimeout: clearTimeoutF
  });
  return { btn, note, input, outputEl, output, events, executed, timers, controller, handle, doc, docListeners, activeTimers: () => timers.filter((t) => !t.cleared) };
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };
const finalSay = (h, text) => {
  h.controller.listeners.onStatus({ state: 'processing', auto: true });
  h.controller.listeners.onTranscript(text, { final: true });
};

test('S705 (1): auto-koniec → \n"…" + Enter (komenda) → czysta linia → po 1000 ms nasłuch znowu', async () => {
  const h = mkHarness();
  await h.btn.click(); await flush();
  assert.equal(h.controller.started, 1, 'pierwszy start nasłuchu');
  assert.equal(h.btn.attrs['aria-pressed'], 'true', 'mikrofon aktywny');
  // streaming przed końcem: bez Enter, tekst rośnie
  h.controller.listeners.onTranscript('Dodaj szaf', { final: false });
  assert.equal(h.input.value, 'Dodaj szaf', 'streaming w polu');
  assert.equal(h.events.length, 0, 'brak Entera podczas mowy');
  // auto-koniec + drugi przebieg
  finalSay(h, 'Dodaj szafkę 600');
  assert.equal(h.executed.length, 1, 'dokładnie jeden Enter / komenda');
  assert.equal(h.executed[0], 'nl "Dodaj szafkę 600"', 'komenda nl "…" trafiła do komendy (bez newline)');
  assert.ok(!h.executed[0].includes('\n'), 'brak nowej linii w komendzie');
  assert.ok(h.events[0] && h.events[0].key === 'Enter' && h.events[0].type === 'keydown', 'zdarzenie keydown Enter na #cmd-input');
  assert.equal(h.input.value, '', 'linia komend czysta po wykonaniu komendy');
  // duplikat finalnego eventu nie wysyła drugiego Entera
  h.controller.listeners.onTranscript('Dodaj szafkę 600', { final: true });
  assert.equal(h.events.length, 1, 'brak podwójnego Entera');
  h.controller.listeners.onStatus({ state: 'done' });
  h.controller.listeners.onStatus({ state: 'idle' });
  const t = h.activeTimers().filter((x) => x.ms === 1000);
  assert.equal(t.length, 1, 'zaplanowany powrót do słuchania po 1000 ms');
  assert.match(h.note.textContent, /słuchania/i, 'status: wracam do słuchania');
  t[0].cleared = true; t[0].fn(); await flush();
  assert.equal(h.controller.started, 2, 'automatycznie wznowiony nasłuch (ten sam kontroler/model)');
  // druga komenda po kolei — czysta linia, znowu Enter i znowu powrót
  h.controller.listeners.onTranscript('Ustaw blat 900', { final: true });
  assert.equal(h.executed.length, 2, 'druga komenda wykonana');
  assert.equal(h.executed[1], 'nl "Ustaw blat 900"', 'druga wypowiedź nie skleja się z poprzednią');
  assert.equal(h.input.value, '', 'linia czysta po drugiej komendzie');
  h.controller.listeners.onStatus({ state: 'idle' });
  assert.equal(h.activeTimers().filter((x) => x.ms === 1000).length, 1, 'kolejny powrót zaplanowany');
});

test('S705 (2): ręczny Stop zatrzymuje tryb i NIE wznawia nasłuchu; Esc też', async () => {
  const h = mkHarness();
  await h.btn.click(); await flush();
  h.controller.listeners.onStatus({ state: 'listening' });
  await h.btn.click(); await flush(); // ręczny Stop
  assert.equal(h.controller.stopped, 1, 'Stop zatrzymuje silnik');
  assert.equal(h.btn.attrs['aria-pressed'], 'false', 'mikrofon nieaktywny');
  h.controller.listeners.onStatus({ state: 'idle' });
  assert.equal(h.activeTimers().filter((x) => x.ms === 1000).length, 0, 'Stop nie planuje powrotu');
  assert.equal(h.controller.started, 1, 'brak automatycznego restartu po Stopie');
  // Esc zatrzymuje tryb ciągły
  await h.btn.click(); await flush();
  const esc = (h.docListeners.keydown || []);
  assert.ok(esc.length > 0, 'nasłuch Esc w helperze');
  h.controller.listeners.onStatus({ state: 'listening' });
  esc.forEach((fn) => fn({ key: 'Escape' }));
  assert.equal(h.controller.stopped, 2, 'Esc zatrzymuje silnik');
  h.controller.listeners.onStatus({ state: 'idle' });
  assert.equal(h.activeTimers().filter((x) => x.ms === 1000).length, 0, 'Esc nie wznawia');
});

test('S705 (3): błąd komendy nie pętli w nieskończoność — limit 3 błędów + status', async () => {
  const h = mkHarness();
  h.output.error = 'Błąd: nieznana komenda';
  await h.btn.click(); await flush();
  let resumes = 0;
  for (let i = 1; i <= 3; i++) {
    finalSay(h, 'Nieznana komenda');
    h.controller.listeners.onStatus({ state: 'done' });
    h.controller.listeners.onStatus({ state: 'idle' });
    const ts = h.activeTimers().filter((x) => x.ms === 1000);
    if (i < 3) {
      assert.equal(ts.length, 1, 'po błędzie ' + i + ' jeszcze próbuje (limit 3)');
      ts[0].cleared = true; ts[0].fn(); await flush(); resumes++;
    } else {
      assert.equal(ts.length, 0, 'po 3 błędach koniec — bez kolejnego nasłuchu');
    }
  }
  assert.equal(h.controller.started, 3, 'start = 3 (bez pętli)');
  assert.equal(resumes, 2);
  assert.equal(h.note.textContent, 'Zatrzymano dyktowanie — błąd komendy', 'status błędu widoczny');
  assert.equal(h.btn.attrs['aria-pressed'], 'false', 'mikrofon wyłączony po błędzie');
});

test('S705 (4): formularz uwag bez zmian — zwykły tekst, bez Entera i bez trybu ciągłego', async () => {
  const h = { btn: { classList: mkCls(), attrs: {}, disabled: false, addEventListener(t, fn) { (this.listeners = this.listeners || {})[t] = [].concat(fn); }, setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute() {} }, note: { classList: mkCls(), textContent: '', setAttribute() {} } };
  const events = []; const input = { value: '', dispatchEvent(ev) { events.push(ev); return true; } };
  let ctrl = null;
  const fake = { listeners: null, start() { return Promise.resolve(true); }, stop() { return true; }, setListeners(l) { this.listeners = l; } };
  bindVoiceMic({ doc: { getElementById: () => null, addEventListener() {} }, win: {}, button: h.btn, input, note: h.note, env: SUPPORT_ENV, wrapCommand: false, loadController: async (l) => { fake.listeners = l; ctrl = fake; return fake; } });
  await h.btn.listeners.click[0]();
  await Promise.resolve(); await Promise.resolve();
  fake.listeners.onTranscript('Uwaga o oknie', { final: true });
  assert.equal(input.value, 'Uwaga o oknie', 'tekst bez cudzysłowów do textarea');
  assert.equal(events.length, 0, 'brak Entera w formularzu uwag');
});

test('S705 (5): konfiguracja i źródła — autoSubmit/continuous w linii komend, model nie ładowany ponownie, i18n', () => {
  assert.ok(UI.includes('autoSubmit: true, continuous: true, resumeMs: 1000'), 'voice-ui włącza tryb ciągły');
  assert.ok(MIC.includes("if (final && autoSubmit && modeOn && clean) {") && MIC.includes('if (finalSubmitted) return;'), 'auto-Enter tylko raz na wypowiedź');
  assert.ok(MIC.includes("resumeTimer = setT(() => {"), 'timer powrotu do słuchania');
  assert.ok(MIC.includes('controller.start()'), 'wznowienie przez start (ten sam kontroler)');
  assert.ok(ENGINE.includes('export function getSharedDictation(') && ENGINE.includes('if (modelReady) return;'), 'wznowienie bez ponownego pobierania modelu');
  assert.ok(MIC.includes("showNote('voice.stoppedOnError')"), 'status błędu');
  i18n.setLang('pl');
  assert.equal(i18n.t('voice.resuming'), 'Wracam do słuchania…');
  assert.equal(i18n.t('voice.stoppedOnError'), 'Zatrzymano dyktowanie — błąd komendy');
  i18n.setLang('en');
  assert.equal(i18n.t('voice.resuming'), 'Resuming listening…');
  assert.equal(i18n.t('voice.stoppedOnError'), 'Dictation stopped — command error');
  i18n.setLang('pl');
  assert.match(i18n.tIn('cmd.placeholder', 'pl'), /nl "…"/, 'placeholder PL: dyktowanie komendą nl');
  assert.match(i18n.tIn('cmd.placeholder', 'en'), /nl "…"/, 'placeholder EN: dyktowanie komendą nl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
