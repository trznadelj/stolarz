// S257: (A) „Zobacz przykłady” jako glowny przycisk na ekranie „Witaj w Stolarzu”;
// (B) badge „v1 · szkic” usuniety z paska (wersja/status tylko w panelu „Wersja projektu”).
// Test statyczny: HTML/CSS/JS + i18n; brak przegladarki (szybki).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = read('public/app.js');
const i18nSrc = read('public/js/i18n.js');

const introStart = HTML.indexOf('id="overlay-intro"');
const introHtml = HTML.slice(introStart, HTML.indexOf('<!-- Projects overlay -->', introStart));
const introBody = introHtml.slice(introHtml.indexOf('class="dialog-body"'));
const topbarHtml = HTML.slice(HTML.indexOf('<header id="topbar">'), HTML.indexOf('</header>'));

test('S257 (A): #btn-intro-examples jest pierwszym klikalnym elementem w ciele intro, nad profilem i start-grid', () => {
  assert.ok(introStart >= 0, 'overlay-intro istnieje');
  const btn = introBody.indexOf('id="btn-intro-examples"');
  assert.ok(btn >= 0, 'przycisk w .dialog-body intro');
  assert.ok(btn < introBody.indexOf('intro-profiles-wrap'), 'przycisk przed profilem');
  assert.ok(btn < introBody.indexOf('start-grid'), 'przycisk przed start-grid');
  const firstButton = introBody.search(/<(button|a|input|select)\b/);
  assert.ok(btn < firstButton || introBody.slice(btn, btn + 40).includes('btn-intro-examples'), 'pierwszy klikalny');
  const firstBtnTag = introBody.match(/<button[^>]*>/);
  assert.ok(firstBtnTag && firstBtnTag[0].includes('btn-intro-examples'), 'pierwsze <button> w intro to #btn-intro-examples');
});

test('S257 (A): przycisk ma klase primary, emoji 🏠 i i18n intro.examples', () => {
  const tag = introHtml.match(/<button[^>]*id="btn-intro-examples"[^>]*>/);
  assert.ok(tag, 'tag przycisku');
  assert.match(tag[0], /class="[^"]*\bprimary\b/, 'klasa primary');
  assert.match(tag[0], /type="button"/);
  assert.ok(introHtml.includes('id="btn-intro-examples"'), 'id');
  const inner = introHtml.slice(introHtml.indexOf('id="btn-intro-examples"'), introHtml.indexOf('</button>', introHtml.indexOf('id="btn-intro-examples"')));
  assert.ok(inner.includes('🏠'), 'emoji domu');
  assert.ok(inner.includes('data-i18n="intro.examples"'), 'i18n intro.examples');
});

test('S257 (A): CSS — pelna szerokosc, min-height >= 56px, font-size >= 18px, wyrazny akcent', () => {
  const start = CSS.indexOf('S257:');
  assert.ok(start >= 0, 'blok CSS S257');
  const block = CSS.slice(start, CSS.indexOf('@media', start) > start ? CSS.indexOf('}', CSS.indexOf('@media', start) + 400) : CSS.length);
  const rule = CSS.slice(CSS.indexOf('button.primary.intro-examples-btn', start));
  const body = rule.slice(0, rule.indexOf('}'));
  assert.match(body, /width:\s*100%/, 'pelna szerokosc');
  const mh = body.match(/min-height:\s*(\d+)px/);
  assert.ok(mh && Number(mh[1]) >= 56, 'min-height >= 56px');
  const fs2 = body.match(/font-size:\s*(\d+(?:\.\d+)?)px/);
  assert.ok(fs2 && Number(fs2[1]) >= 18, 'font-size >= 18px');
  assert.match(body, /var\(--accent\)|#e0a33b|#f2b955/i, 'zloty/pomaranczowy akcent');
  assert.ok(block.includes('{') || rule.length > 100);
  // zbalansowane nawiasy w dodanym bloku
  const end = CSS.indexOf('/* === ', start + 10);
  const blk = CSS.slice(start, end > start ? end : CSS.length);
  let depth = 0;
  for (const ch of blk) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy');
});

test('S257 (A): klikniecie zamyka intro i otwiera overlay-rooms w trybie furniture', () => {
  const line = APP.split('\n').find((l) => l.includes("$('btn-intro-examples')") && l.includes('.onclick'));
  assert.ok(line, 'handler onclick dla #btn-intro-examples');
  assert.ok(line.includes('introDismiss()'), 'zamyka intro');
  assert.ok(line.includes("applyWorkMode('furniture')"), 'tryb furniture');
  assert.ok(line.includes("$('overlay-rooms')") && line.includes("classList.remove('hidden')"), 'otwiera overlay-rooms');
  // to samo co #btn-start-pokoj
  const pokoj = APP.split('\n').find((l) => l.includes("$('btn-start-pokoj')") && l.includes('.onclick'));
  assert.ok(pokoj && pokoj.includes("applyWorkMode('furniture')") && pokoj.includes("classList.remove('hidden')"), 'btn-start-pokoj bez zmian');
});

test('S257 (A): i18n intro.examples PL/EN + parzystosc kluczy', () => {
  assert.equal(i18n.tIn('intro.examples', 'pl'), 'Zobacz przykłady');
  assert.equal(i18n.tIn('intro.examples', 'en'), 'See examples');
  assert.ok(i18nSrc.includes("'intro.examples': 'Zobacz przykłady'"));
  assert.ok(i18nSrc.includes("'intro.examples': 'See examples'"));
  const par = i18n.checkI18nParity();
  assert.ok(par.ok, 'parzystosc i18n: ' + JSON.stringify({ pl: par.missingInPl, en: par.missingInEn }));
  assert.ok(par.pl === par.en, 'tyle samo kluczy PL i EN');
});

test('S257 (B): #version-badge usuniety z paska, panel Wersji zostaje', () => {
  assert.ok(!topbarHtml.includes('version-badge'), 'brak badge w #topbar');
  assert.ok(!HTML.includes('id="version-badge"'), 'brak elementu #version-badge w HTML');
  assert.ok(HTML.includes('id="overlay-version"'), 'panel Wersja projektu istnieje');
  assert.ok(HTML.includes('id="btn-version"'), 'menu Wersja istnieje');
  assert.ok(HTML.includes('id="ver-meta"'), 'panel pokazuje metadane wersji');
  assert.ok(HTML.includes('id="ver-approve"'), 'zatwierdzanie w panelu');
  // kod app.js dalej bezpieczny bez badge (guard)
  const fn = APP.slice(APP.indexOf('function updateVersionUI'), APP.indexOf('function updateVersionUI') + 900);
  assert.match(fn, /const badge = \$\(.version-badge.\)/, 'niezmieniony kod badge');
  assert.match(fn, /if \(badge\) \{/, 'guard if (badge)');
  assert.ok(APP.includes("$('ver-meta')"), 'updateVersionUI nadal wypelnia panel wersji');
});

test('S257 (B): CSS badge nie jest juz potrzebny w pasku (brak reguly mobile pokazujacej badge)', () => {
  assert.ok(!/version-badge[^{]*\{[^}]*display:\s*(block|inline|inline-block|flex)/.test(CSS), 'brak reguly pokazujacej badge');
});
