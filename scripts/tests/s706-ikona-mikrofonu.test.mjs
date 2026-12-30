// S706: ikona mikrofonu (SVG) zamiast emoji w #cmd-mic i #fb-mic — ta sama w linii komend i w uwagach; aria/i18n bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const FB = read('public/js/feedback.js');
const MIC = read('public/js/voice/voice-mic.js');
const CSS = read('public/style.css');
const S706 = CSS.slice(CSS.indexOf('/* === S706:'));

function cmdMicTag() {
  const i = HTML.indexOf('id="cmd-mic"');
  const b = HTML.lastIndexOf('<button', i);
  const e = HTML.indexOf('</button>', i) + 9;
  return HTML.slice(b, e);
}

test('S706 (1): #cmd-mic ma ikonę SVG mikrofonu (nie emoji 🎤), aria/title i18n bez zmian', () => {
  const tag = cmdMicTag();
  assert.ok(tag.includes('<svg class="mic-ico" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">'), 'SVG mikrofonu w #cmd-mic');
  assert.ok(tag.includes('d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z"'), 'ścieżka mikrofonu (słuchawka + pałąk)');
  assert.ok(!tag.includes('🎤'), 'brak starego emoji 🎤');
  assert.ok(tag.includes('data-i18n-title="voice.mic"') && tag.includes('data-i18n-aria-label="voice.micAria"'), 'i18n title/aria bez zmian');
  assert.ok(tag.includes('aria-pressed="false"'), 'aria-pressed bez zmian');
});

test('S706 (2): #fb-mic w uwagach używa tej samej ikony SVG (MIC_SVG), bez emoji', () => {
  const m = FB.match(/const MIC_SVG = "(<svg[\s\S]*?<\/svg>)";/);
  assert.ok(m, 'const MIC_SVG w feedback.js');
  const fbSvg = JSON.parse('"' + m[1] + '"');
  const cmdSvg = cmdMicTag().match(/<svg[\s\S]*?<\/svg>/)[0];
  assert.equal(fbSvg, cmdSvg, 'ta sama ikona SVG w obu miejscach');
  assert.ok(FB.includes("innerHTML: MIC_SVG"), 'przycisk fb-mic dostaje SVG przez innerHTML');
  assert.ok(FB.includes("id: 'fb-mic', type: 'button', className: 'fb-mic hidden', innerHTML: MIC_SVG"), 'fb-mic bez textContent emoji');
  assert.ok(!FB.includes("fb-mic', type: 'button', className: 'fb-mic hidden', textContent: '🎤'"), 'brak starego emoji w fb-mic');
  assert.ok(FB.includes("title: t('voice.feedbackMic')") && FB.includes("'aria-label': t('voice.feedbackAria')"), 'aria/i18n fb-mic bez zmian');
});

test('S706 (3): helper nie nadpisuje ikony przycisku; CSS rozmiar SVG; i18n + S490/S514', () => {
  assert.ok(!MIC.includes('btn.textContent') && !MIC.includes('btn.innerHTML'), 'voice-mic nie zmienia zawartości przycisku (ikona zostaje)');
  assert.match(S706, /#cmd-bar \.cmd-mic \.mic-ico, \.fb-mic \.mic-ico \{[^}]*width:\s*20px;[^}]*height:\s*20px;[^}]*display:\s*block/, 'CSS: SVG 20 px w obu przyciskach');
  const noBraces = S706.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie');
  assert.equal(i18n.tIn('voice.mic', 'pl'), 'Dyktuj głosowo (PL)');
  assert.equal(i18n.tIn('voice.feedbackMic', 'pl'), 'Dyktuj uwagę (PL)');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
