import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const I18N_FILE = path.resolve(HERE, '../../public/js/i18n.js');

function keysFromBlock(src, startMarker, endMarker) {
  const a = src.indexOf(startMarker);
  const b = src.indexOf(endMarker, a + startMarker.length);
  assert.ok(a >= 0 && b > a, 'brak bloku ' + startMarker);
  const block = src.slice(a + startMarker.length, b);
  const keys = [];
  const re = /'((?:[^'\\]|\\.)*)':/g;
  let m;
  while ((m = re.exec(block))) keys.push(m[1]);
  return keys;
}

test('i18n: parzystosc kluczy PL/EN', () => {
  const p = i18n.checkI18nParity();
  assert.equal(p.ok, true, 'brakujace: pl=' + p.missingInPl.join(',') + ' en=' + p.missingInEn.join(','));
  assert.equal(p.pl, p.en);
  assert.ok(p.pl > 100, 'klucze PL: ' + p.pl);
});

test('i18n: brak zduplikowanych kluczy w zrodle (EN i PL)', () => {
  const src = fs.readFileSync(I18N_FILE, 'utf8');
  const en = keysFromBlock(src, '  en: {', '\n  pl: {');
  const pl = keysFromBlock(src, '  pl: {', '\n};');
  for (const [label, keys] of [['EN', en], ['PL', pl]]) {
    const seen = new Set();
    const dups = [];
    for (const k of keys) { if (seen.has(k)) dups.push(k); seen.add(k); }
    assert.deepEqual(dups, [], label + ': duplikaty kluczy: ' + dups.join(', '));
    const parity = i18n.checkI18nParity();
    assert.equal(seen.size, parity[label === 'EN' ? 'en' : 'pl'], label + ': liczba kluczy w zrodle != liczbie kluczy obiektu');
  }
});

test('i18n: t() dziala w PL i EN oraz fallback dla brakujacego klucza', () => {
  i18n.setLang('pl');
  assert.ok(i18n.t('bom.title').length > 0);
  const plTitle = i18n.t('bom.title');
  i18n.setLang('en');
  const enTitle = i18n.t('bom.title');
  assert.ok(enTitle.length > 0);
  assert.notEqual(plTitle, enTitle);
  assert.equal(i18n.t('__nie_ma_takiego_klucza__'), '__nie_ma_takiego_klucza__');
  i18n.setLang('pl');
});
