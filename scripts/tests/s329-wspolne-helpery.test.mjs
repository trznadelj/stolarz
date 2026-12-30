// S329: wspólne helpery liczbowe/tekstowe/storage — single source po refaktorze fazy 4.
// Sprawdza brak lokalnych kopii tam, gdzie przeniesiono funkcje do util/format/storage,
// oraz identyczność zachowania (parzystość z poprzednimi implementacjami).
import test from 'node:test';
import { kitchenSource } from './kitchen-src.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import * as util from '../../public/js/util.js';
import * as format from '../../public/js/format.js';
import * as storage from '../../public/js/storage.js';
import * as aiHttp from '../../public/js/ai-http.js';
import * as picker from '../../public/js/template-picker.js';
import * as pq from '../../public/js/photo-quote.js';

const SRC = {};
async function src(name) {
  if (!SRC[name]) SRC[name] = await readFile(new URL('../../public/js/' + name, import.meta.url), 'utf8');
  return SRC[name];
}
const importsFrom = (s, mod) => new RegExp("from ['\"](?:\\.\\./|\\./)" + mod.replace('.', '\\.') + "['\"]").test(s);

function memStorage() {
  const m = new Map();
  return {
    getItem(k) { return m.has(String(k)) ? m.get(String(k)) : null; },
    setItem(k, v) { m.set(String(k), String(v)); },
    removeItem(k) { m.delete(String(k)); }
  };
}

test('s329: util eksportuje escHtml (pełny escape HTML) i zgadza się z poprzednimi kopiami', () => {
  assert.equal(typeof util.escHtml, 'function');
  assert.equal(util.escHtml('<a href="x" title=\'y\'>&'), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;');
  assert.equal(util.escHtml(null), '');
  assert.equal(util.escHtml(undefined), '');
  assert.equal(util.escHtml(42), '42');
  // Stara implementacja z ai-designer-ui.js / photo-quote-ui.js
  const legacy = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  // Stara implementacja z tv-mode.js (regex + mapa)
  const legacyTv = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  for (const v of ['', 'abc', 'a&b', '<script>', '"quoted"', "it's", 'mieszanka <&>"\'', null, undefined, 0, false]) {
    assert.equal(util.escHtml(v), legacy(v));
    assert.equal(util.escHtml(v), legacyTv(v));
  }
});

test('s329: format.js eksportuje fmt0/fmt4 — zgodne z poprzednimi formatterami', () => {
  const legacy0 = (n) => String(Math.round(Number(n) || 0));
  for (const n of [0, 1, 3.4, 3.5, 12.6, -3.5, -0.2, '', null, undefined, '42.6', NaN, Infinity]) {
    assert.equal(format.fmt0(n), legacy0(n));
  }
  const legacy4 = (n) => {
    const v = Number(n);
    if (!Number.isFinite(v)) return '0';
    return String(Math.round(v * 10000) / 10000);
  };
  const fmtSafe = (n) => (Number.isFinite(Number(n)) ? format.fmt4(n) : '0');
  for (const n of [0, 1, 1.23456, -0.00004, 12.345678, '', null, undefined, '3.14159', NaN, Infinity, -Infinity]) {
    assert.equal(fmtSafe(n), legacy4(n));
  }
  // furniture-detail: fmt1 z '—' dla nie-liczb
  const legacyFd = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    return String(Math.round(n * 10) / 10);
  };
  const fmtFd = (v) => (Number.isFinite(Number(v)) ? format.fmt1(v) : '—');
  for (const n of [0, 12.34, 12.35, -1.25, 100, '', null, undefined, '7.7', NaN, Infinity]) {
    assert.equal(fmtFd(n), legacyFd(n));
  }
});

test('s329: r1Zero/r2Zero zgodne z round/round2 z ai-designer i photo-quote', () => {
  const legacyAdRound = (n, d) => {
    const m = Math.pow(10, d == null ? 0 : d);
    const v = Math.round((Number(n) || 0) * m) / m;
    return Object.is(v, -0) ? 0 : v;
  };
  const legacyRound2 = (n) => {
    const v = Math.round((Number(n) || 0) * 100) / 100;
    return Object.is(v, -0) ? 0 : v;
  };
  for (const n of [0, 1.24, 1.25, -1.24, -1.25, '3.14159', '', null, undefined, NaN, -0.001]) {
    assert.ok(Object.is(util.r1Zero(n), legacyAdRound(n, 1)), 'r1Zero(' + String(n) + ')');
    assert.ok(Object.is(util.r2Zero(n), legacyRound2(n)), 'r2Zero(' + String(n) + ')');
  }
});

test('s329: clamp/clampNum wspólne (ai-http re-eksportuje util.clamp)', () => {
  assert.equal(aiHttp.clamp, util.clamp);
  for (const args of [[5, 0, 10], [-1, 0, 10], [15, 0, 10], [3.5, 3, 4]]) {
    assert.equal(aiHttp.clamp.apply(null, args), Math.max(args[1], Math.min(args[2], args[0])));
  }
  const legacyClampNum = (v, def, a, b) => {
    const n = Number(v);
    const x = Number.isFinite(n) ? n : def;
    return Math.max(a, Math.min(b, x));
  };
  const cases = [[5, 3, 0, 10], [-5, 3, 0, 10], [50, 3, 0, 10], ['7.5', 3, 0, 10], ['abc', 3, 0, 10], [undefined, 3, 0, 10], [null, 3, 0, 10], ['', 3, 0, 10]];
  for (const c of cases) assert.equal(util.clampNum(c[0], c[1], c[2], c[3]), legacyClampNum(c[0], c[1], c[2], c[3]));
});

test('s329: r1 (alias r2 w kitchen/wardrobe/cabinet) zgodny z dawnym Math.round(n*10)/10', () => {
  const legacy = (n) => Math.round(Number(n) * 10) / 10;
  for (const n of [0, 12.34, 12.35, -1.25, 2.04, '7.77', '', null, undefined, NaN]) {
    assert.ok(Object.is(util.r1(n), legacy(n)), 'r1(' + String(n) + ')');
  }
});

test('s329: storage.js — bezpieczne wrappers localStorage', () => {
  const s = memStorage();
  assert.equal(storage.getStorage(s), s);
  assert.deepEqual(storage.readJson('missing', { fallback: true }, s), { fallback: true });
  assert.equal(storage.writeJson('k', { a: 1, b: [2, 3] }, s), true);
  assert.deepEqual(storage.readJson('k', null, s), { a: 1, b: [2, 3] });
  s.setItem('bad', '{nie-json');
  assert.deepEqual(storage.readJson('bad', ['x'], s), ['x']);
  const broken = { getItem() { return '{}'; }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('denied'); } };
  assert.equal(storage.writeJson('k', 1, broken), false);
  assert.equal(storage.removeKey('k', broken), false);
  assert.equal(storage.removeKey('k', s), true);
  assert.equal(storage.readJson('k', 'brak', s), 'brak');
  // Brak storage → fallback / false (bez wyjątku)
  assert.equal(storage.readJson('k', 'fb', null), 'fb');
});

test('s329: template-picker i photo-quote korzystają ze wspólnego storage (zachowanie bez zmian)', () => {
  const s = memStorage();
  assert.deepEqual(picker.loadFavorites(s), []);
  assert.equal(picker.toggleFavorite('szafa', s), true);
  assert.deepEqual(picker.loadFavorites(s), ['szafa']);
  assert.equal(picker.isFavorite('szafa', s), true);
  assert.equal(picker.toggleFavorite('szafa', s), false);
  assert.deepEqual(picker.loadFavorites(s), []);
  assert.deepEqual(picker.recordRecent('a', s), ['a']);
  assert.deepEqual(picker.recordRecent('b', s), ['b', 'a']);
  assert.deepEqual(picker.recordRecent('a', s), ['a', 'b']);

  const ps = memStorage();
  const saved = pq.saveSettings({ baseUrl: 'https://example.test/v1', model: 'm1', apiKey: 'secret' }, ps);
  assert.equal(saved.apiKey, 'secret');
  assert.deepEqual(pq.loadSettings(ps), saved);
  pq.clearApiKey(ps);
  assert.equal(pq.loadSettings(ps).apiKey, '');
});

test('s329: brak lokalnych kopii po przeniesieniu do util/format/storage', async () => {
  const checks = [
    ['ai-designer-ui.js', [/function\s+esc\s*\(/], ['util.js'], /escHtml as esc/],
    ['photo-quote-ui.js', [/function\s+esc\s*\(/], ['util.js'], /escHtml as esc/],
    ['tv-mode.js', [/function\s+escapeHtml\s*\(/], ['util.js'], /escHtml as escapeHtml/],
    ['kitchen.js', [/function\s+fmt\s*\(/, /function\s+r2\s*\(/, /function\s+clampNum\s*\(/], ['format.js', 'util.js'], /clampNum/],
    ['wardrobe.js', [/function\s+fmt\s*\(/, /function\s+r2\s*\(/, /function\s+clampNum\s*\(/], ['format.js', 'util.js'], /clampNum/],
    ['cabinet.js', [/function\s+fmt\s*\(/, /const\s+fmt\s*=/, /function\s+r2\s*\(/, /const\s+r2\s*=/, /function\s+clampNum\s*\(/], ['format.js', 'util.js'], /clampNum/],
    ['furniture-detail.js', [/function\s+fmt\s*\(/], ['format.js'], /fmt1/],
    ['obj-export.js', [/function\s+fmt\s*\(/], ['format.js'], /fmt4/],
    ['plan-elevations.js', [/function\s+fmt\s*\(/], ['format.js'], /fmt0 as fmt/],
    ['plan-render.js', [/function\s+fmt\s*\(/], ['format.js'], /fmt0 as fmt/],
    ['photo-quote.js', [/function\s+getStorage\s*\(/, /function\s+round2\s*\(/], ['storage.js', 'util.js'], /r2Zero as round2/],
    ['quote-variants.js', [/function\s+getStorage\s*\(/], ['storage.js'], /readJson/],
    ['user-library.js', [/function\s+getStorage\s*\(/], ['storage.js'], /readJson/],
    ['template-picker.js', [/function\s+(getStorage|activeStorage)\s*\(/], ['storage.js'], /getStorage/],
    ['ai-http.js', [/function\s+clamp\s*\(/], ['util.js'], /export \{ clamp \} from '\.\/util\.js'/],
    ['ai-designer.js', [/function\s+round\s*\(/], ['util.js'], /r1Zero/]
  ];
  for (const [file, banned, mods, usage] of checks) {
    const s = file === 'kitchen.js' ? kitchenSource() : await src(file);
    for (const re of banned) assert.ok(!re.test(s), file + ': lokalna kopia ' + re);
    for (const mod of mods) assert.ok(importsFrom(s, mod), file + ': brak importu z ' + mod);
    assert.ok(usage.test(s), file + ': brak użycia wspólnego helpera (' + usage + ')');
  }
  // storage.js ma komplet eksportów
  const st = await src('storage.js');
  for (const fn of ['getStorage', 'readJson', 'writeJson', 'removeKey']) {
    assert.ok(new RegExp('export function ' + fn + '\\b').test(st), 'storage.js: brak ' + fn);
  }
  assert.ok(/export function escHtml\b/.test(await src('util.js')));
  assert.ok(/export function fmt0\b/.test(await src('format.js')));
  assert.ok(/export function fmt4\b/.test(await src('format.js')));
});
