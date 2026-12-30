// S716: nl — zmień materiał (fuzzy/STT), tryby pracy, izometria, wyłącz mikrofon, usuńczawkę, dodaj kuchnię.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as nlp from '../../public/js/nlp.js';
import * as i18n from '../../public/js/i18n.js';
import { nlHelpHTML } from '../../public/js/help-nl.js';
import { resolveMaterial } from '../../public/js/material-resolve.js';
import { DEFAULT_MATERIALS } from '../../public/js/store.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('S716 (1): zmień/ustaw materiał <element> na <materiał> -> set_material (warianty STT)', () => {
  assert.deepEqual(nlp.parse('Zmień materiał szafki na dąb sonoma'), { intent: 'set_material', material: 'dab sonoma', target: 'szafka' });
  assert.deepEqual(nlp.toCommands({ intent: 'set_material', material: 'dab sonoma', target: 'szafka' }), ['select szafka', 'material dab sonoma']);
  const m1 = nlp.parse('Zmień materiał szafki na dom pssonoma');
  assert.equal(m1.intent, 'set_material'); assert.equal(m1.target, 'szafka'); assert.equal(m1.material, 'dom pssonoma');
  const m2 = nlp.parse('ustaw materiał na Dąbsonoma.');
  assert.deepEqual(m2, { intent: 'set_material', material: 'dabsonoma' });
  assert.deepEqual(nlp.toCommands(m2), ['material dabsonoma']);
  const m3 = nlp.parse('zmień materiał na dąb, co noma');
  assert.equal(m3.intent, 'set_material'); assert.equal(m3.material, 'dab co noma');
  // zaznaczone bez nazwy elementu
  assert.deepEqual(nlp.parse('zmień materiał zaznaczonego na biały mat'), { intent: 'set_material', material: 'bialy mat' });
});

test('S716 (2): resolveMaterial — fuzzy nazw i pomyłek STT (dąb sonoma / dom pssonoma / dąb, co noma / biały mat)', () => {
  for (const q of ['dąb sonoma', 'dab sonoma', 'dom pssonoma', 'Dąbsonoma', 'dąb, co noma']) {
    const m = resolveMaterial(q, DEFAULT_MATERIALS);
    assert.ok(m, 'znaleziono: ' + q);
    assert.equal(m.id, 'm-sonoma18', q + ' -> m-sonoma18');
  }
  assert.equal(resolveMaterial('biały mat', DEFAULT_MATERIALS).id, 'm-white18');
  assert.equal(resolveMaterial('czarny mat', DEFAULT_MATERIALS).id, 'm-black18');
  assert.equal(resolveMaterial('m-sonoma18', DEFAULT_MATERIALS).id, 'm-sonoma18');
  assert.equal(resolveMaterial('xyz-nie-ma-takiego', DEFAULT_MATERIALS), null);
});

test('S716 (3): tryby pracy — rzut/plan, mebel, pokój, prezentacja (z wariantami STT „łącz”)', () => {
  const cases = {
    'Włącz rzut.': 'plan', 'Pokaż rzut.': 'plan', 'wlacz plan': 'plan',
    'włącz tryb mebel': 'construction', 'Włącz tryb meble.': 'construction', 'łącz tryb mebel': 'construction',
    'tryb pokój': 'furniture', 'tryb ustawianie': 'furniture', 'ustawianie mebli': 'furniture',
    'włącz prezentację': 'presentation', 'Łącz prezentacja.': 'presentation', 'prezentacja': 'presentation'
  };
  for (const [txt, mode] of Object.entries(cases)) {
    assert.deepEqual(nlp.parse(txt), { intent: 'mode', mode }, txt);
    assert.deepEqual(nlp.toCommands({ intent: 'mode', mode }), ['mode ' + mode], 'toCommands: ' + txt);
  }
  assert.equal(nlp.parse('Pokaż.').intent, 'focus', 'samo Pokaż nadal kadruje');
});

test('S716 (4): izometria / tryb izometryczny -> view iso; nie łamie „widok z góry”', () => {
  for (const txt of ['Izometria.', 'Łącz tryb izometryczny.', 'Włącz tryb izometryczny.', 'Pokaż tryb izometryczny.', 'izometryczny']) {
    assert.deepEqual(nlp.parse(txt), { intent: 'view', mode: 'iso' }, txt);
    assert.deepEqual(nlp.toCommands({ intent: 'view', mode: 'iso' }), ['view iso']);
  }
  assert.deepEqual(nlp.parse('widok z góry'), { intent: 'view', mode: 'top' });
});

test('S716 (5): wyłącz/stop mikrofon; usuńczawkę (sklejone STT); dodaj kuchnię', () => {
  for (const txt of ['Wyłącz mikrofon.', 'stop mikrofon', 'mikrofon stop', 'zatrzymaj dyktowanie']) {
    assert.deepEqual(nlp.parse(txt), { intent: 'mic', action: 'stop' }, txt);
    assert.deepEqual(nlp.toCommands({ intent: 'mic', action: 'stop' }), ['mikrofon stop']);
  }
  for (const txt of ['Usuńczawkę.', 'Usuń czawkę.', 'usuń szafkę']) {
    const p = nlp.parse(txt);
    assert.deepEqual(p, { intent: 'delete', target: 'szafka' }, txt);
    assert.deepEqual(nlp.toCommands(p), ['select szafka', 'delete']);
  }
  assert.deepEqual(nlp.parse('Dodaj kuchnię.'), { intent: 'add_kitchen' });
  assert.deepEqual(nlp.toCommands({ intent: 'add_kitchen' }), ['kuchnia']);
  assert.equal(nlp.parse('usuń szafkę i dodaj okno').intent, 'delete', 'nie łamie innych zdań');
});

test('S716 (6): Pomoc (grupa Tryby / widok / materiał) + i18n PL/EN + podpięcia w app-command/app/voice', () => {
  i18n.setLang('pl');
  const html = nlHelpHTML();
  assert.ok(html.includes('<b>Tryby / widok / materiał:</b>'), 'grupa w Pomocy PL');
  for (const ex of ['włącz rzut', 'włącz tryb mebel', 'tryb pokój', 'włącz prezentację', 'izometria', 'włącz tryb izometryczny', 'zmień materiał szafki na dąb sonoma', 'dodaj kuchnię', 'wyłącz mikrofon']) {
    assert.ok(html.includes('<code>nl "' + ex + '"</code>'), 'przykład w Pomocy: ' + ex);
  }
  i18n.setLang('en');
  assert.ok(nlHelpHTML().includes('<b>Modes / view / material:</b>'), 'grupa EN');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  const CMD = read('public/js/app-command.js');
  assert.ok(CMD.includes("resolveMaterial(q, mats)"), 'material używa resolveMaterial');
  assert.ok(CMD.includes("cmd === 'mode' || cmd === 'tryb'"), 'komenda mode');
  assert.ok(CMD.includes("cmd === 'kuchnia' || cmd === 'kitchen'"), 'komenda kuchnia');
  assert.ok(CMD.includes("cmd === 'mikrofon' || cmd === 'mic' || cmd === 'dyktowanie'"), 'komenda mikrofon');
  assert.ok(CMD.includes('__voiceMicBound'), 'app-command woła stop mikrofonu');
  const APP = read('public/app.js');
  assert.ok(APP.includes('applyWorkMode: (m) => applyWorkMode(m)'), 'ctx applyWorkMode (lazy wrapper)');
  assert.ok(APP.includes('openKitchen: () => kitchen.openKitchen()'), 'ctx openKitchen');
  const VM = read('public/js/voice/voice-mic.js');
  assert.ok(VM.includes('btn.__voiceMicBound.stop = stopManual'), 'voice-mic udostępnia stop');
  assert.ok(CMD.includes("nlp.toCommands") || read('public/js/nlp.js').includes("case 'set_material'"), 'toCommands set_material');
});
