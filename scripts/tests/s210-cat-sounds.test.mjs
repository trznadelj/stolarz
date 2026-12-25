// S210: odgłosy kota - prawdziwe sample (meow/purr, CC0) zamiast samej syntezy WebAudio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import './helpers.mjs';
import {
  CAT_SOUND_FILES, CAT_SOUND_MIN_GAP_MS, playCatSound, resetCatSoundState
} from '../../public/js/cat-walk.js';

const ROOT = new URL('../../', import.meta.url);
const CAT_SRC = await readFile(new URL('../../public/js/cat-walk.js', import.meta.url), 'utf8');
const NOTICES = await readFile(new URL('../../THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8');
const SW = await readFile(new URL('../../public/sw.js', import.meta.url), 'utf8');

// Czas trwania MP3 z ramek (bez dekodera) - do sprawdzenia, czy sample są krótkie.
function mp3Duration(buf) {
  const BR = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], 3: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
  const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
  let p = 0;
  if (buf.toString('ascii', 0, 3) === 'ID3') {
    p = 10 + (((buf[6] & 127) << 21) | ((buf[7] & 127) << 14) | ((buf[8] & 127) << 7) | (buf[9] & 127));
  }
  let frames = 0, dur = 0;
  while (p + 4 <= buf.length) {
    if (buf[p] !== 0xFF || (buf[p + 1] & 0xE0) !== 0xE0) { p++; continue; }
    const ver = (buf[p + 1] >> 3) & 3, layer = (buf[p + 1] >> 1) & 3;
    const brIdx = (buf[p + 2] >> 4) & 15, srIdx = (buf[p + 2] >> 2) & 3, pad = (buf[p + 2] >> 1) & 1;
    if (ver === 1 || layer === 0 || brIdx === 0 || brIdx === 15 || srIdx === 3) { p++; continue; }
    const br = BR[ver === 3 ? 1 : ver === 2 ? 2 : 3][brIdx] * 1000;
    const rate = SR[ver][srIdx];
    const size = layer === 3 ? (Math.floor(12 * br / rate) + pad) * 4 : Math.floor(144 * br / rate) + pad;
    if (size <= 0) { p++; continue; }
    frames++; dur += (layer === 3 ? 1152 : 576) / rate; p += size;
  }
  return { frames, dur };
}

test('S210: pliki sample kota istnieją, są krótkie, lekkie i to prawdziwe MP3', async () => {
  assert.equal(CAT_SOUND_FILES.meow, 'sounds/kot-miauczy.mp3');
  assert.equal(CAT_SOUND_FILES.purr, 'sounds/kot-mruczy.mp3');
  let total = 0;
  for (const [kind, rel] of Object.entries(CAT_SOUND_FILES)) {
    const info = await stat(new URL('../../public/' + rel, import.meta.url));
    total += info.size;
    assert.ok(info.size > 5000, kind + ': plik nie może być pusty/ścięty (' + info.size + ')');
    assert.ok(info.size < 100_000, kind + ': sample ma być lekkie (' + info.size + ')');
    const buf = await readFile(new URL('../../public/' + rel, import.meta.url));
    const head = buf.toString('ascii', 0, 3);
    assert.ok(head === 'ID3' || (buf[0] === 0xFF && (buf[1] & 0xE0) === 0xE0), kind + ': to nie MP3');
    const { frames, dur } = mp3Duration(buf);
    assert.ok(frames >= 10, kind + ': zbyt mało ramek MP3 (' + frames + ')');
    assert.ok(dur >= 0.3 && dur <= 2.2, kind + ': czas ' + dur.toFixed(2) + ' s poza 0.3-2.2 s');
  }
  assert.ok(total < 200_000, 'łącznie sample mają być małe (' + total + ' B)');
});

test('S210: cat-walk używa plików audio i ma fallback syntezy + throttle', () => {
  assert.match(CAT_SRC, /CAT_SOUND_FILES\s*=/);
  assert.match(CAT_SRC, /new A\(CAT_SOUND_FILES\[k\]\)/);
  assert.match(CAT_SRC, /playSynthCatSound/);
  assert.match(CAT_SRC, /addEventListener\('error', fail\)/);
  assert.match(CAT_SRC, /NotAllowedError/);
  assert.ok(CAT_SOUND_MIN_GAP_MS >= 250, 'minimalny odstęp między dźwiękami');
});

test('S210: odtwarzanie sample - meow/purr z właściwych plików, throttle działa', async () => {
  const made = [];
  class FakeAudio {
    constructor(src) { this.src = src; this.played = 0; this.currentTime = 5; made.push(this); }
    addEventListener(type, fn) { this['on' + type] = fn; }
    play() { this.played++; return Promise.resolve(); }
  }
  const win = { Audio: FakeAudio };
  resetCatSoundState();
  assert.equal(playCatSound('meow', win), true);
  assert.equal(made.length, 1);
  assert.equal(made[0].src, 'sounds/kot-miauczy.mp3');
  assert.equal(made[0].played, 1);
  assert.equal(made[0].currentTime, 0, 'przed odtworzeniem przewijamy na początek');
  assert.equal(playCatSound('purr', win), false, 'drugi dźwięk w tym samym momencie jest pomijany (throttle)');
  assert.equal(made.length, 1);
  await new Promise((r) => setTimeout(r, CAT_SOUND_MIN_GAP_MS + 30));
  assert.equal(playCatSound('meow', win), true);
  assert.equal(made.length, 1, 'ten sam element Audio jest używany ponownie');
  assert.equal(made[0].played, 2);
  resetCatSoundState();
  assert.equal(playCatSound('purr', win), true);
  assert.equal(made.length, 2);
  assert.equal(made[1].src, 'sounds/kot-mruczy.mp3');
  assert.equal(made[1].played, 1);
  resetCatSoundState();
});

test('S210: brak Audio / błąd pliku nie wywala aplikacji i wraca synteza', () => {
  resetCatSoundState();
  assert.equal(playCatSound('meow', {}), false, 'bez Audio i AudioContext - cicho, bez wyjątku');
  resetCatSoundState();
  assert.equal(playCatSound('meow', null), false, 'brak window - cicho, bez wyjątku');

  // Stub WebAudio: liczymy utworzone oscylatory (synteza rusza jako fallback).
  let oscCount = 0;
  const node = () => ({
    connect() {}, start() {}, stop() {}, type: '',
    frequency: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
    gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }
  });
  class FakeCtx {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    createGain() { return node(); }
    createOscillator() { oscCount++; return node(); }
    resume() {}
  }
  class BrokenAudio { constructor() { throw new Error('brak dekodera mp3'); } }
  resetCatSoundState();
  assert.equal(playCatSound('meow', { Audio: BrokenAudio, AudioContext: FakeCtx }), true, 'fallback syntetyzuje miau');
  assert.equal(oscCount, 1);
  resetCatSoundState();
  assert.equal(playCatSound('purr', { Audio: BrokenAudio, AudioContext: FakeCtx }), true, 'fallback syntetyzuje mruczenie');
  assert.equal(oscCount, 2);
  resetCatSoundState();
});

test('S210: atrybucja sample i precache w sw.js', () => {
  assert.match(NOTICES, /kot-miauczy\.mp3/);
  assert.match(NOTICES, /kot-mruczy\.mp3/);
  assert.match(NOTICES, /fthgurdy/);
  assert.match(NOTICES, /(CC0|Public Domain)/i);
  assert.match(SW, /\.\/sounds\/kot-miauczy\.mp3/);
  assert.match(SW, /\.\/sounds\/kot-mruczy\.mp3/);
});
