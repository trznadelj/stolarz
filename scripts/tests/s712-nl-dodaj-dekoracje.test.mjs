// S712: nl/komenda "dodaj kota" - dekoracje (kot, kwiatek, donica, monstera, lampa...) -> decor <id> + applyDecoration.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as nlp from '../../public/js/nlp.js';
import * as i18n from '../../public/js/i18n.js';
import { nlHelpHTML } from '../../public/js/help-nl.js';
import { resolveDecorationByName, runDecorCommand } from '../../public/js/decor-resolve.js';
import * as decorations from '../../public/js/decorations.js';

test('S712 (1): parsowanie "dodaj <dekoracja>" - odmiany PL -> id dekoracji', () => {
  const cases = {
    'dodaj kota': 'kot', 'dodaj kot': 'kot', 'wstaw kota': 'kot',
    'dodaj kwiatek': 'kwiatek', 'dodaj kwiatka': 'kwiatek',
    'dodaj donicę': 'donica', 'dodaj monsterę': 'monstera-srednia',
    'dodaj lampę': 'lampa-podlogowa', 'dodaj wazon': 'wazon',
    'dodaj poduszki': 'poduszki', 'dodaj dywan': 'dywan', 'dodaj świece': 'swiece'
  };
  for (const [txt, id] of Object.entries(cases)) {
    const p = nlp.parse(txt);
    assert.equal(p.intent, 'add_decor', 'intencja: ' + txt);
    assert.equal(p.decor, id, 'dekoracja: ' + txt);
    assert.ok(decorations.decorationById(id), 'id istnieje w decorations.js: ' + id);
    assert.deepEqual(nlp.toCommands(p), ['decor ' + id], 'toCommands: ' + txt);
  }
  // nie łamie szablonów mebli ani innych intencji
  assert.equal(nlp.parse('dodaj szafkę 80x220x60').intent, 'add_template');
  assert.equal(nlp.parse('cofnij').intent, 'undo');
});

test('S712 (2): resolveDecorationByName - aliasy i wyszukiwarka', () => {
  assert.equal(resolveDecorationByName('kota'), 'kot');
  assert.equal(resolveDecorationByName('Kot'), 'kot');
  assert.equal(resolveDecorationByName('kot'), 'kot');
  assert.equal(resolveDecorationByName('doniczkę'), 'donica');
  assert.equal(resolveDecorationByName('kot.glb'), 'kot');
  assert.equal(resolveDecorationByName(''), null);
  assert.equal(resolveDecorationByName('xyz-nie-ma-takiej-dekoracji'), null);
});

test('S712 (3): komenda decor <nazwa> - wywołuje applyDecoration(id) z undo mechanizmem w app', () => {
  const calls = [];
  i18n.setLang('pl');
  const api = { applyDecoration: (id) => calls.push(id), i18n };
  const msg = runDecorCommand(api, ['kota']);
  assert.deepEqual(calls, ['kot'], 'applyDecoration(kot)');
  assert.ok(msg.includes('Dodano dekorację'), 'komunikat PL: ' + msg);
  assert.ok(msg.includes(i18n.t('dec.kot')), 'nazwa dekoracji w komunikacie');
  runDecorCommand(api, ['kwiatek']);
  assert.deepEqual(calls, ['kot', 'kwiatek']);
  const usg = runDecorCommand(api, []);
  assert.equal(usg, i18n.t('cmd.decorUsage'));
  const nf = runDecorCommand(api, ['nieistnieje-zzz']);
  assert.equal(nf, i18n.t('cmd.decorNotFound').replace('{q}', 'nieistnieje-zzz'));
  assert.equal(calls.length, 2, 'nieznana nazwa nie woła applyDecoration');
  i18n.setLang('en');
  assert.ok(runDecorCommand(api, ['kot']).startsWith('Decoration added:'), 'komunikat EN');
  i18n.setLang('pl');
});

test('S712 (4): nlp.run "dodaj kota" -> komenda decor kot; Pomoc zawiera grupę Dekoracje; parytet i18n', () => {
  const cmds = [];
  i18n.setLang('pl');
  const out = nlp.run('dodaj kota', (c) => { cmds.push(c); return runDecorCommand({ applyDecoration: () => {}, i18n }, c.split(/\s+/).slice(1)); });
  assert.deepEqual(cmds, ['decor kot'], 'nlp.run wysyła decor kot');
  assert.ok(out.includes('Dodano dekorację'), 'wynik run: ' + out);
  const html = nlHelpHTML();
  assert.ok(html.includes('<b>Dekoracje:</b>'), 'grupa dekoracji w Pomocy');
  for (const ex of ['dodaj kota', 'dodaj kwiatek', 'dodaj donicę', 'dodaj monsterę', 'dodaj lampę', 'dodaj wazon']) {
    assert.ok(html.includes('<code>nl "' + ex + '"</code>'), 'przykład w Pomocy: ' + ex);
  }
  i18n.setLang('en');
  assert.ok(nlHelpHTML().includes('<b>Decorations:</b>'), 'grupa EN');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
