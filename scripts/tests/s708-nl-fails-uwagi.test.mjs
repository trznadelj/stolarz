// S708: nieudane komendy nl/powiedz → zapis jako uwaga (feedback) + lokalna lista stolarz_nl_fails (100) + podgląd patternów w Uwagach.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as nlf from '../../public/js/nl-fails.js';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const CMD = read('public/js/app-command.js');
const FB = read('public/js/feedback.js');
const CSS = read('public/style.css');

function mkStorage() { const m = {}; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; }

test('S708 (1): isNlFailure — błąd/pusty/null/„nie rozumiem” to porażka; udana komenda nie', () => {
  for (const bad of [null, undefined, '', '   ', 'Błąd: nieznana komenda', 'Error', 'Nie zrozumiałem - np. dodaj szafkę', 'Nieznana intencja']) {
    assert.equal(nlf.isNlFailure(bad), true, 'porażka: ' + JSON.stringify(bad));
    assert.equal(nlf.shouldRecordNlFailure(bad), true);
  }
  for (const ok of ['Dodano szafkę', 'Przesunięto o 20 cm', 'Gotowe']) {
    assert.equal(nlf.isNlFailure(ok), false, 'udane nl nie jest porażką: ' + ok);
    assert.equal(nlf.shouldRecordNlFailure(ok), false);
  }
});

test('S708 (2): recordNlFailure — wpis w stolarz_nl_fails (tag/source/czas), feedback POST, window.__nlFails, limit 100', async () => {
  const storage = mkStorage();
  const win = { localStorage: storage };
  const submitted = [];
  const res = await nlf.recordNlFailure('  dodaj szafkę  600  ', null, {
    storage, win, now: 1767000000000,
    submit: async (payload) => { submitted.push(payload); return { id: '20261229-000000-abcd' }; }
  });
  assert.equal(res.saved, true);
  const list = nlf.readNlFails(storage);
  assert.equal(list.length, 1, 'zapis w localStorage stolarz_nl_fails');
  assert.equal(list[0].text, 'dodaj szafkę 600', 'treść oryginalnej wypowiedzi (normalizacja spacji)');
  assert.equal(list[0].tag, 'nl-fail');
  assert.equal(list[0].source, 'nl-fail');
  assert.equal(list[0].ts, 1767000000000);
  assert.equal(list[0].iso, new Date(1767000000000).toISOString());
  assert.equal(win.__nlFails.length, 1, 'lista dostępna w konsoli window.__nlFails');
  assert.equal(submitted.length, 1, 'feedback wysłany tym samym mechanizmem co Zgłoś uwagę');
  assert.equal(submitted[0].text, 'dodaj szafkę 600');
  assert.equal(submitted[0].context.source, 'nl-fail');
  assert.equal(submitted[0].context.tag, 'nl-fail');
  assert.equal(submitted[0].context.rawCommand, 'dodaj szafkę 600');
  assert.equal(submitted[0].context.ts, 1767000000000);
  // limit 100
  for (let i = 1; i <= 105; i++) await nlf.recordNlFailure('komenda ' + i, 'Błąd', { storage, win, now: 1767000000000 + i, submit: async () => null });
  const after = nlf.readNlFails(storage);
  assert.equal(after.length, 100, 'limit 100 wpisów');
  assert.equal(after[0].text, 'komenda 6', 'najstarsze wycięte');
  assert.equal(after[99].text, 'komenda 105');
  assert.deepEqual(nlf.readNlFails({ getItem: () => '{zly json' }), [], 'uszkodzony JSON = pusta lista');
});

test('S708 (3): patterny — grupowanie powtarzających się fraz z licznikiem', () => {
  const base = 1767000000000;
  const list = [
    { text: 'Dodaj szafkę 600', ts: base },
    { text: 'dodaj szafkę 600!', ts: base + 1 },
    { text: 'przesuń stół w lewo', ts: base + 2 },
    { text: 'Dodaj szafkę 600', ts: base + 3 },
    { text: 'przesuń stół w lewo', ts: base + 4 }
  ];
  const pats = nlf.nlFailPatterns(list, 10);
  assert.equal(pats.length, 2, 'dwie frazy po normalizacji');
  assert.equal(pats[0].count, 3, 'najczęstsza fraza: 3');
  assert.equal(pats[0].text, 'Dodaj szafkę 600');
  assert.equal(pats[1].count, 2);
  assert.equal(nlf.nlFailPatterns(list, 1).length, 1, 'limit patternów');
  assert.deepEqual(nlf.nlFailPatterns([], 10), []);
});

test('S708 (4): app-command — nl/powiedz łapie porażkę i zapisuje, udane nl nie woła zapisu; komunikat i18n', () => {
  assert.ok(CMD.includes("import { isNlFailure, recordNlFailure } from './nl-fails.js';"), 'import modułu');
  assert.ok(CMD.includes("const nlText = stripQuotesLocal(args.join(' ')); let res = null; try { res = nlp.run(nlText, runCommand); } catch (nlErr) { res = nlErr; }"), 'wywołanie nlp.run z przechwyceniem błędu (S709)');
  assert.ok(CMD.includes('if (isNlFailure(res))') && CMD.includes('recordNlFailure(nlText'), 'zapis tylko przy porażce nl');
  assert.ok(CMD.includes("i18n.t('nlFail.notUnderstood').replace('{text}', nlText)"), 'komunikat Nie zrozumialem + zapisano jako uwage');
  // udana komenda: isNlFailure=false -> gałąź zapisu nie wykonuje się
  assert.equal(nlf.isNlFailure('Dodano szafkę'), false);
  assert.ok(CMD.indexOf('if (isNlFailure(res))') > 0 && CMD.indexOf('recordNlFailure(nlText') > CMD.indexOf('if (isNlFailure(res))'), 'recordNlFailure tylko wewnątrz if (isNlFailure)');
  i18n.setLang('pl');
  assert.equal(i18n.t('nlFail.saved'), 'Zapisano jako uwagę — dopiszemy do nauki NL');
  i18n.setLang('en');
  assert.match(i18n.t('nlFail.saved'), /Saved as feedback/i);
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S708 (5): okna Uwagi pokazują podgląd nieudanych nl (patterny) + CSS/i18n', () => {
  assert.ok(FB.includes("import { readNlFails, nlFailPatterns } from './nl-fails.js';"), 'feedback czyta lokalną listę');
  assert.ok(FB.includes("id: 'fb-nl-fails'") && FB.includes("id: 'fb-nl-fails-list'"), 'sekcja podglądu w oknie Uwagi');
  assert.ok(FB.includes('const renderNlFails = () => {') && FB.includes('nlFailPatterns(fails, 10)'), 'render patternów z licznikiem');
  assert.ok(FB.includes("textContent: '×' + pt.count"), 'licznik powtórzeń frazy');
  assert.ok(FB.includes("renderNlFails(); // S708"), 'render przy otwarciu okna');
  assert.ok(FB.includes("t('feedback.nlFails.title')"), 'tytuł i18n');
  assert.equal(i18n.tIn('feedback.nlFails.title', 'pl'), 'Nieudane komendy nl (do nauki NL)');
  assert.ok(i18n.tIn('feedback.nlFails.title', 'en').length > 0);
  const S708 = CSS.slice(CSS.indexOf('/* === S708:'));
  assert.ok(S708.length > 100 && /\.fb-nl-fails \{/.test(S708) && /\.fb-nl-row \{/.test(S708), 'CSS podglądu');
  const noBraces = S708.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie');
  assert.ok(readAppSrc().split('\n').length < 5400, 'app.js (readAppSrc) < 5400 linii');
});
