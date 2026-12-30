// S715: normalizacja nl (kropka/interpunkcja, podwójne spacje), pomyłki STT (oknu/nadaj/dodac), domyślna ściana back, move_to pod okno/ścianę.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as nlp from '../../public/js/nlp.js';
import * as i18n from '../../public/js/i18n.js';
import { nlHelpHTML } from '../../public/js/help-nl.js';

test('S715 (1): normalizacja — końcowa interpunkcja i podwójne spacje nie psują intencji', () => {
  assert.deepEqual(nlp.parse('Dodaj kota.'), { intent: 'add_decor', decor: 'kot', query: 'kota' });
  assert.equal(nlp.parse('dodaj kota...').intent, 'add_decor');
  assert.equal(nlp.parse('dodaj kota!').decor, 'kot');
  assert.equal(nlp.parse('dodaj kota?').decor, 'kot');
  const tpl = nlp.parse('dodaj  szafkę   80x220x60.');
  assert.equal(tpl.intent, 'add_template');
  assert.equal(tpl.kind, 'szafka');
  assert.deepEqual(tpl.params, { width: 800, height: 2200, depth: 600 });
  assert.equal(nlp.parse('cofnij.').intent, 'undo');
  // nieznane zdanie nadal null (nie zgadujemy)
  assert.equal(nlp.parse('Daj znać, czy ta wiadomość została odczytana.'), null);
});

test('S715 (2): typowe pomyłki STT — oknu/okna->okno, nadaj->dodaj, dodac->dodaj, bez ogonków', () => {
  for (const txt of ['Dodaj oknu.', 'Nadaj okno.', 'dodaj okna', 'dodaj okno']) {
    const p = nlp.parse(txt);
    assert.deepEqual(p, { intent: 'add_opening', kind: 'window', wall: 'back' }, txt);
    assert.deepEqual(nlp.toCommands(p), ['opening window wall=back'], 'toCommands: ' + txt);
  }
  const tpl = nlp.parse('dodac szafke');
  assert.equal(tpl.intent, 'add_template');
  assert.equal(tpl.kind, 'szafka');
  const mv = nlp.parse('przesun szafke o 20 cm w prawo');
  assert.equal(mv.intent, 'move');
  assert.equal(mv.target, 'szafka');
  assert.equal(mv.dx, 200);
});

test('S715 (3): dodaj okno/drzwi bez ściany -> domyślnie back; jawna ściana bez zmian', () => {
  assert.deepEqual(nlp.parse('dodaj okno'), { intent: 'add_opening', kind: 'window', wall: 'back' });
  assert.deepEqual(nlp.parse('dodaj drzwi'), { intent: 'add_opening', kind: 'door', wall: 'back' });
  assert.deepEqual(nlp.parse('dodaj okno do pomieszczenia'), { intent: 'add_opening', kind: 'window', wall: 'back' });
  assert.deepEqual(nlp.parse('dodaj okno na prawej ścianie'), { intent: 'add_opening', kind: 'window', wall: 'right' });
  assert.deepEqual(nlp.parse('dodaj okno dachowe'), { intent: 'add_opening', kind: 'roof', wall: 'roof' });
  assert.deepEqual(nlp.toCommands({ intent: 'add_opening', kind: 'window' }), ['opening window wall=back']);
  assert.deepEqual(nlp.toCommands({ intent: 'add_opening', kind: 'door' }), ['opening door wall=back']);
  assert.deepEqual(nlp.toCommands({ intent: 'add_opening', kind: 'window', wall: 'left' }), ['opening window wall=left']);
  assert.deepEqual(nlp.validateIntent({ intent: 'add_opening', kind: 'drzwi', pos: 50 }), { intent: 'add_opening', kind: 'door', wall: 'back', pos: 0.5 });
});

test('S715 (4): przestaw/przesuń szafkę pod okno / przy oknie / pod ścianę -> move_to', () => {
  assert.deepEqual(nlp.parse('Przesuń szafkę pod okno.'), { intent: 'move_to', target: 'szafka', landmark: 'pod_oknem' });
  assert.deepEqual(nlp.parse('przesuń szafkę przy oknie'), { intent: 'move_to', target: 'szafka', landmark: 'pod_oknem' });
  assert.deepEqual(nlp.parse('przestaw szafkę pod okno'), { intent: 'move_to', target: 'szafka', landmark: 'pod_oknem' });
  assert.deepEqual(nlp.parse('przesuń szafkę pod ścianę.'), { intent: 'move_to', target: 'szafka', landmark: 'tylna_sciana' });
  assert.deepEqual(nlp.parse('przestaw szafkę przy ścianie'), { intent: 'move_to', target: 'szafka', landmark: 'tylna_sciana' });
  // jawne ściany kierunkowe bez zmian
  assert.deepEqual(nlp.parse('ustaw szafkę przy prawej ścianie'), { intent: 'move_to', target: 'szafka', landmark: 'prawa_sciana' });
});

test('S715 (5): Pomoc zawiera nowe frazy (okno/drzwi bez ściany, szafka pod okno/ścianę) + parytet i18n', () => {
  i18n.setLang('pl');
  const html = nlHelpHTML();
  for (const ex of ['dodaj kota', 'dodaj okno', 'dodaj drzwi', 'przesuń szafkę pod okno', 'przesuń szafkę pod ścianę']) {
    assert.ok(html.includes('<code>nl "' + ex + '"</code>'), 'przykład w Pomocy: ' + ex);
  }
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
