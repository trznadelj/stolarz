// S709: szersze wykrywanie nieudanych nl (każdy wynik bez sukcesu, błędy-obiekty) + kolejka pending przy offline.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as nlf from '../../public/js/nl-fails.js';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const CMD = read('public/js/app-command.js');

function mkStorage() {
  const m = {};
  return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } };
}

test('S709 (1): isNlFailure — szersze wzorce porażek („Nie …”, „Niezn…”, „Nie znal…”, „Nie uda…”, „Nie wiem…”, błędy-obiekty)', () => {
  const bad = [
    null, undefined, '', '   ',
    'Błąd: nieznana komenda', 'Blad', 'Error: boom', 'unknown command', 'Brak elementu',
    'Nie znaleziono mebla', 'Nie znalazłem szafki', 'Nie znalazlem', 'Nie udało się przesunąć', 'Nie udalo sie',
    'Nie wiem, o co chodzi', 'Nie mogę tego zrobić', 'Nie rozumiem', 'Nieznana intencja', 'nie ma takiego mebla',
    new Error('wyjątek komendy'), { ok: false }, { error: 'fail' }, { message: 'Nie znaleziono' }, { failed: true }, { message: '' }
  ];
  for (const r of bad) assert.equal(nlf.isNlFailure(r), true, 'porażka: ' + String(r && r.message || r));
  for (const r of ['Asystent AI jest wy\u0142\u0105czony', 'wy\u0142\u0105czone', 'wylaczone', 'Operacja nie uda\u0142a si\u0119', 'Nie znaleziono elementu', 'Nie wiem']) assert.equal(nlf.isNlFailure(r), true, 'szersze wzorce: ' + r);
  const good = ['Dodano szafkę', 'Przesunięto o 20 cm w lewo', 'Gotowe', 'Wybrano: stół', 'Ustawiono blat 900', { ok: true, text: 'Dodano' }];
  for (const r of good) assert.equal(nlf.isNlFailure(r), false, 'sukces: ' + JSON.stringify(r));
  assert.equal(nlf.nlResultText(new Error('boom')), 'boom', 'Error -> message');
  assert.equal(nlf.nlResultText({ message: 'Nie wiem' }), 'Nie wiem');
  assert.match(nlf.nlResultText({ error: 'zly stan' }), /zly stan/);
});

test('S709 (2): błąd-obiekt komendy zapisuje się jako uwaga z czytelnym wynikiem', async () => {
  const storage = mkStorage();
  const sent = [];
  const res = await nlf.recordNlFailure('przesuń stół', new Error('boom w komendzie'), { storage, win: { localStorage: storage }, now: 1767000000000, submit: async (p) => { sent.push(p); return { id: '20261229-000000-aaaa' }; } });
  assert.equal(res.saved, true);
  const list = nlf.readNlFails(storage);
  assert.equal(list.length, 1);
  assert.equal(list[0].text, 'przesuń stół');
  assert.equal(list[0].result, 'boom w komendzie', 'obiekt błędu -> message');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].context.nlResult, 'boom w komendzie');
  assert.equal(res.queued, false);
});

test('S709 (3): offline — nieudany submit trafia do stolarz_nl_fails_pending; następny udany zgłasza kolejkę', async () => {
  const storage = mkStorage();
  const win = { localStorage: storage };
  let fail = true;
  const sent = [];
  const submit = async (p) => { if (fail) throw new Error('offline'); sent.push(p); return { ok: true, id: '20261229-000000-bbbb' }; };
  const r1 = await nlf.recordNlFailure('pierwsza komenda', 'Nie wiem', { storage, win, now: 1000, submit });
  assert.equal(r1.saved, true);
  assert.equal(r1.queued, true, 'pierwsze zgłoszenie w kolejce');
  assert.equal(sent.length, 0);
  let pend = nlf.readNlPending(storage);
  assert.equal(pend.length, 1, 'kolejka stolarz_nl_fails_pending');
  assert.equal(pend[0].text, 'pierwsza komenda');
  assert.equal(pend[0].context.source, 'nl-fail');
  assert.equal(pend[0].context.rawCommand, 'pierwsza komenda');
  // kolejny nieudany submit -> kolejka rośnie (2)
  const r2 = await nlf.recordNlFailure('druga komenda', 'Nie znaleziono', { storage, win, now: 2000, submit });
  assert.equal(r2.queued, true);
  assert.equal(nlf.readNlPending(storage).length, 2);
  assert.equal(win.__nlFails.length, 2, 'window.__nlFails zawsze ma lokalną listę');
  // backend wraca: bieżące zgłoszenie + flush kolejki
  fail = false;
  const r3 = await nlf.recordNlFailure('trzecia komenda', 'Brak', { storage, win, now: 3000, submit });
  assert.equal(r3.queued, false);
  assert.equal(r3.flushed, 2, 'kolejka wysłana przy następnym udanym zgłoszeniu');
  assert.equal(r3.pending, 0);
  assert.deepEqual(sent.map((p) => p.text), ['trzecia komenda', 'pierwsza komenda', 'druga komenda'], 'najpierw bieżące, potem pending');
  assert.deepEqual(nlf.readNlPending(storage), [], 'kolejka pusta po flushu');
  assert.equal(win.__nlFails.length, 3, 'window.__nlFails zawiera wszystkie lokalne wpisy');
  // uszkodzona kolejka = pusta (bez wyjątku)
  assert.deepEqual(nlf.readNlPending({ getItem: () => '{zly' }), []);
});

test('S709 (4): app-command — wyjątek nlp.run też jest porażką i trafia do zapisu; stałe i18n bez zmian', () => {
  assert.ok(CMD.includes("let res = null; try { res = nlp.run(nlText, runCommand); } catch (nlErr) { res = nlErr; }"), 'try/catch wokół nlp.run');
  assert.ok(CMD.includes("if (isNlFailure(res)) {") && CMD.includes('recordNlFailure(nlText, res ||'), 'zapis porażki (także Error)');
  assert.ok(CMD.includes("i18n.t('nlFail.notUnderstood').replace('{text}', nlText)"), 'jasny komunikat Nie zrozumialem + zapisano jako uwage');
  assert.ok(!CMD.includes('ai.needEnable'), 'app-command nl nie pokazuje ai.needEnable');
  const APP_JS = read('public/app.js');
  const asyncBody = APP_JS.slice(APP_JS.indexOf('async function runCommandAsync'), APP_JS.indexOf('const runCommand = createRunCommand'));
  assert.ok(asyncBody.includes('return runCommand(t);') && !asyncBody.includes('runNlCommand'), 'linia komend nl -> parser nlp.run, nie asystent AI');
  assert.ok(!APP_JS.includes('source: ' + String.fromCharCode(39) + 'cmd' + String.fromCharCode(39)), 'brak sciezki AI chat dla komendy z linii komend');
  i18n.setLang('pl');
  assert.equal(i18n.t('nlFail.notUnderstood').replace('{text}', 'gdzie stol'), 'Nie zrozumia\u0142em: gdzie stol \u2014 zapisano jako uwag\u0119 (dopiszemy do nauki NL)');
  i18n.setLang('en');
  assert.match(i18n.t('nlFail.notUnderstood'), /didn't understand/i);
  i18n.setLang('pl');
  assert.ok(readAppSrc().split('\n').length < 5400, 'limit readAppSrc < 5400');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n');
});
