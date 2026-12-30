// S711: nl — światło / dzień-noc („zgaś światło”, „zrób dzień”, „noc”, ...) → sun 22 / sun on + sun 12 + komunikat Dzień/Noc.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as nlp from '../../public/js/nlp.js';
import * as i18n from '../../public/js/i18n.js';
import { nlHelpHTML } from '../../public/js/help-nl.js';

test('S711 (1): parsowanie zdań o świetle — noc i dzień', () => {
  for (const t of ['zgaś światło', 'wyłącz światło', 'zrób noc', 'noc', 'ciemno', 'zmierzch', 'tryb nocny', 'dobranoc']) {
    assert.deepEqual(nlp.parse(t), { intent: 'light', action: 'night' }, 'noc: ' + t);
  }
  for (const t of ['zrób dzień', 'dzień', 'zapal światło', 'włącz światło', 'jasno', 'tryb dzienny']) {
    assert.deepEqual(nlp.parse(t), { intent: 'light', action: 'day' }, 'dzień: ' + t);
  }
  // nie łamie innych intencji
  assert.equal(nlp.parse('dodaj szafkę 80x220x60').intent, 'add_template');
  assert.equal(nlp.parse('cofnij').intent, 'undo');
});

test('S711 (2): mapowanie na komendy — noc: sun 22; dzień: sun on + sun 12', () => {
  assert.deepEqual(nlp.toCommands({ intent: 'light', action: 'night' }), ['sun 22'], 'noc = 22:00');
  assert.deepEqual(nlp.toCommands({ intent: 'light', action: 'day' }), ['sun on', 'sun 12'], 'dzień = słońce on + 12:00');
});

test('S711 (3): nlp.run wykonuje komendy i zwraca komunikat Dzień / Noc (PL/EN)', () => {
  const calls = [];
  i18n.setLang('pl');
  const outNight = nlp.run('zgaś światło', (c) => { calls.push(c); return 'sun ok'; });
  assert.deepEqual(calls.slice(0, 1), ['sun 22'], '„zgaś światło” = noc -> sun 22');
  assert.equal(outNight, 'Noc (światła włączone)', 'komunikat noc PL');
  calls.length = 0;
  const outDay = nlp.run('zrób dzień', (c) => { calls.push(c); return 'sun ok'; });
  assert.deepEqual(calls, ['sun on', 'sun 12'], 'dzień -> sun on + sun 12');
  assert.equal(outDay, 'Dzień', 'komunikat dzień PL');
  i18n.setLang('en');
  assert.equal(nlp.run('noc', () => ''), 'Night (lights on)', 'komunikat noc EN');
  assert.equal(nlp.run('dzień', () => ''), 'Day', 'komunikat dzień EN');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S711 (4): Pomoc (S710) zawiera przykłady światła/dzień-noc', () => {
  i18n.setLang('pl');
  const html = nlHelpHTML();
  assert.ok(html.includes('<b>Światło / dzień-noc:</b>'), 'grupa światła w Pomocy');
  for (const ex of ['zgaś światło', 'wyłącz światło', 'zrób noc', 'noc', 'ciemno', 'zmierzch', 'zrób dzień', 'dzień', 'zapal światło', 'włącz światło', 'jasno']) {
    assert.ok(html.includes('<code>nl "' + ex + '"</code>'), 'przykład w Pomocy: ' + ex);
  }
  i18n.setLang('en');
  assert.ok(nlHelpHTML().includes('<b>Light / day-night:</b>'), 'grupa EN');
  i18n.setLang('pl');
});
