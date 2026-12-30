// S710: Pomoc — sekcja „Komendy naturalnego języka (nl)” z przykładami (PL/EN, i18n).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { nlHelpHTML } from '../../public/js/help-nl.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const UI = read('public/js/ui-controls.js');
const CSS = read('public/style.css');

test('S710 (1): Pomoc zawiera sekcję #help-nl z tytułem, instrukcją (nl "…" / mikrofon / powiedz / uwagi) i grupami', () => {
  i18n.setLang('pl');
  const html = nlHelpHTML();
  assert.ok(html.includes('id="help-nl" class="help-nl"'), 'kontener sekcji');
  assert.ok(html.includes('<b>Komendy naturalnego języka (nl)</b>'), 'tytuł PL');
  assert.match(html, /nl \"…\"/, 'instrukcja: nl "…"');
  assert.ok(html.includes('podyktuj mikrofonem'), 'instrukcja: dyktowanie mikrofonem');
  assert.ok(html.includes('<code>powiedz</code>'), 'alias powiedz');
  assert.ok(html.includes('jako uwaga') && html.includes('nauki NL'), 'nierozpoznane trafiają jako uwaga');
  for (const g of ['Mebel:', 'Pomieszczenie:', 'Widok / ogólne:']) assert.ok(html.includes('<b>' + g + '</b>'), 'grupa: ' + g);
  assert.ok(html.includes('wymagają włączonego asystenta AI'), 'nota o pytaniach/AI');
});

test('S710 (2): wszystkie przykłady z zadania (Mebel, Pomieszczenie, Widok/ogólne) jako nl "…"', () => {
  i18n.setLang('pl');
  const html = nlHelpHTML();
  const examples = [
    'dodaj szafkę 80x220x60',
    'przesuń szafkę o 20 cm w prawo', 'przesuń szafkę o 20 cm w lewo', 'przesuń szafkę o 20 cm do przodu', 'przesuń szafkę o 20 cm do tyłu',
    'podnieś szafkę o 20 cm', 'opuść o 10 cm',
    'przestaw szafkę pod okno', 'przestaw szafkę przy ścianie', 'przestaw szafkę w róg',
    'obróć szafkę o 90 stopni', 'usuń szafkę', 'zaznacz szafkę', 'otwórz drzwi szafki', 'zamknij',
    'zmień półki', 'ustaw półki', 'dodaj półki', 'usuń półki',
    'pomieszczenie 4 x 3.5 x 2.5 m', 'dodaj okno do pomieszczenia', 'dodaj drzwi na prawej ścianie',
    'pokaż kuchnię', 'widok z góry', 'izometria', 'perspektywa', 'cztery widoki', 'cofnij', 'ponów', 'cześć', 'co to DRC?'
  ];
  for (const ex of examples) assert.ok(html.includes('<code>nl "' + ex + '"</code>'), 'przykład w Pomocy: ' + ex);
});

test('S710 (3): EN — Natural language commands (nl), grupy i instrukcja; i18n PL/EN parytet', () => {
  i18n.setLang('en');
  const html = nlHelpHTML();
  assert.ok(html.includes('<b>Natural language commands (nl)</b>'), 'tytuł EN');
  for (const g of ['Furniture:', 'Room:', 'View / general:']) assert.ok(html.includes('<b>' + g + '</b>'), 'grupa EN: ' + g);
  assert.ok(html.includes('dictate with the microphone') && html.includes('<code>powiedz</code>'), 'instrukcja EN + alias');
  assert.ok(html.includes('saved as feedback'), 'EN: nierozpoznane jako uwaga');
  assert.ok(html.includes('require the AI assistant'), 'EN: nota AI');
  assert.ok(html.includes('<code>nl "dodaj szafkę 80x220x60"</code>'), 'przykłady (komendy PL) również w EN');
  assert.equal(i18n.tIn('help.nlFurniture', 'pl'), 'Mebel');
  assert.equal(i18n.tIn('help.nlFurniture', 'en'), 'Furniture');
  assert.equal(i18n.tIn('help.nlRoom', 'pl'), 'Pomieszczenie');
  assert.equal(i18n.tIn('help.nlView', 'pl'), 'Widok / ogólne');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S710 (4): showHelp wstawia sekcję do #help-content; CSS + S490/S514', () => {
  assert.ok(UI.includes("import { nlHelpHTML } from './help-nl.js';"), 'import helpera w ui-controls');
  assert.ok(UI.includes('nlHelpHTML() + // S710') && UI.includes("$('help-content').innerHTML ="), 'sekcja w showHelp');
  const S710 = CSS.slice(CSS.indexOf('/* === S710:'));
  assert.ok(S710.length > 80 && S710.includes('#help-nl {') && S710.includes('#help-nl .help-row'), 'CSS sekcji Pomocy');
  const noBraces = S710.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie');
});
