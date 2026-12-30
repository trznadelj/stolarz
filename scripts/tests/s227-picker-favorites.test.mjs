// S227: domyślny tryb startowy = Pokój (brak mebla) + Ulubione/Ostatnio używane w pickerze szablonów.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as picker from '../../public/js/template-picker.js';
import { checkI18nParity, t } from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const APP_SRC = readAppSrc();
const IDX_SRC = read('public/index.html');
const TPL_SRC = read('public/js/templates.js');

function memStorage() {
  const m = new Map();
  return {
    getItem(k) { return m.has(String(k)) ? m.get(String(k)) : null; },
    setItem(k, v) { m.set(String(k), String(v)); },
    removeItem(k) { m.delete(String(k)); }
  };
}

test('S227a: pusty projekt startuje w Pokoju (furniture), z meblami zostaje preferencja (Mebel)', () => {
  assert.equal(store.workMode, 'furniture', 'domyślny store.workMode = Pokój');
  assert.equal(store.pickStartMode('construction', false), 'furniture', 'brak mebla: Konstrukcja -> Pokój');
  assert.equal(store.pickStartMode('construction', true), 'construction', 'projekt z meblami: zostaje Mebel');
  assert.equal(store.pickStartMode('plan', false), 'plan', 'profil architekta nadal startuje w Rzucie');
  assert.equal(store.pickStartMode('presentation', false), 'presentation', 'profil sprzedawcy nadal w Prezentacji');
  assert.equal(store.pickStartMode(undefined, false), 'furniture');
  // app.js: brak twardego fallbacku 'construction' i użycie pickStartMode w applyProfile
  assert.ok(!APP_SRC.includes("applyWorkMode(store.workMode || 'construction')"), 'brak starego fallbacku construction');
  assert.ok(APP_SRC.includes("applyWorkMode(store.workMode || 'furniture')"));
  assert.ok(APP_SRC.includes('store.pickStartMode(cfg.startMode, store.state.elements.length > 0)'));
  assert.ok(!APP_SRC.includes("prof.startMode || prof.modes[0] || 'construction'"));
  // index.html: aktywny przycisk trybu to Pokój, a demo nadal ustawia tryb pokoju
  assert.match(IDX_SRC, /class="mode-btn active" data-mode="furniture"/);
  assert.ok(!/class="mode-btn active" data-mode="construction"/.test(IDX_SRC));
  assert.ok(APP_SRC.includes("applyWorkMode('furniture')"), 'start w Pokoju (btn-start-pokoj) nadal działa');
  assert.ok(APP_SRC.includes("applyWorkMode('presentation')"), 'S241b: przykłady/presety otwierają się od razu w Prezentacji');
});

test('S227b: ulubione i ostatnio używane zapisują się w localStorage', () => {
  const ls = memStorage();
  assert.deepEqual(picker.topSections({ storage: ls }), [], 'pusty localStorage -> brak sekcji');
  assert.equal(picker.isFavorite('krzeslo', ls), false);
  assert.equal(picker.toggleFavorite('krzeslo', ls), true, 'dodanie do ulubionych');
  assert.equal(picker.isFavorite('krzeslo', ls), true);
  assert.equal(picker.toggleFavorite('krzeslo', ls), false, 'drugi klik usuwa z ulubionych');
  picker.toggleFavorite('krzeslo', ls);
  assert.deepEqual(picker.loadFavorites(ls), ['krzeslo']);
  picker.recordRecent('biurko', ls);
  picker.recordRecent('krzeslo', ls);
  // Ulubione nad Ostatnio używanymi, obie sekcje z localStorage
  const secs = picker.topSections({ storage: ls });
  assert.deepEqual(secs.map((s) => s.key), ['favorites', 'recents']);
  assert.deepEqual(secs[0].kinds, ['krzeslo']);
  assert.deepEqual(secs[1].kinds, ['krzeslo', 'biurko']);
  // inny magazyn (inne urządzenie) nie widzi tych danych
  assert.deepEqual(picker.topSections({ storage: memStorage() }), []);
  // szukajka filtruje obie sekcje
  const f = picker.topSections({ storage: ls, allowed: (k) => k === 'biurko' });
  assert.deepEqual(f.map((s) => s.key), ['recents'], 'ulubione odfiltrowane, zostaje pasujące biurko');
  assert.deepEqual(f[0].kinds, ['biurko']);
});

test('S227b: LRU „Ostatnio używane” — 4× krzesło na górze, bez duplikatów, limit 8', () => {
  const ls = memStorage();
  picker.recordRecent('krzeslo', ls);
  picker.recordRecent('stol', ls);
  picker.recordRecent('krzeslo', ls);
  picker.recordRecent('krzeslo', ls);
  picker.recordRecent('krzeslo', ls);
  assert.deepEqual(picker.loadRecents(ls), ['krzeslo', 'stol'], 'najczęściej/najostatniej użyte na początku, bez duplikatów');
  for (let i = 0; i < 12; i++) picker.recordRecent('t' + i, ls);
  const list = picker.loadRecents(ls);
  assert.equal(list.length, picker.RECENTS_MAX);
  assert.equal(picker.RECENTS_MAX, 8);
  assert.equal(list[0], 't11', 'ostatnio dodany na górze');
  assert.ok(!list.includes('krzeslo'), 'najstarsze wypadły');
});

test('S227b: picker renderuje sekcje i gwiazdkę, applyTemplate aktualizuje LRU', () => {
  assert.ok(APP_SRC.includes("import * as templatePicker from './js/template-picker.js';"));
  assert.ok(APP_SRC.includes('templatePicker.topSections('), 'renderTemplates buduje sekcje z localStorage');
  assert.ok(APP_SRC.includes("sec.dataset.cat = sec0.key"));
  assert.ok(APP_SRC.includes("i18n.t(sec0.key === 'favorites' ? 'tpl.favorites' : 'tpl.recents')"));
  assert.ok(APP_SRC.includes("fav.className = 'tpl-fav'"), 'gwiazda ulubionych na kafelku');
  assert.ok(APP_SRC.includes('fav.innerHTML = on'), 'gwiazda SVG ☆/★');
  assert.ok(APP_SRC.includes("fill=\"none\" stroke=\"currentColor\""), 'pusta gwiazda = obrys');
  assert.ok(APP_SRC.includes('ev.stopPropagation()'), 'klik gwiazdy nie dodaje mebla');
  assert.ok(APP_SRC.includes('templatePicker.toggleFavorite(t.kind)'));
  assert.ok(TPL_SRC.includes("import * as templatePicker from './template-picker.js';"));
  assert.ok(TPL_SRC.includes('templatePicker.recordRecent(kind)'), 'dodanie szablonu zapisuje LRU');
  const css = read('public/style.css');
  assert.ok(css.includes('.tpl-fav') && css.includes('width: 44px'), 'obszar klikalny 44 px');
  assert.ok(css.includes('.tpl-fav::before') && css.includes('width: 28px'), 'plakietka gwiazdy 28 px');
  assert.ok(APP_SRC.includes('width=\"16\" height=\"16\"'), 'kształt gwiazdy 16 px');
  const par = checkI18nParity();
  assert.equal(par.ok, true, 'i18n PL/EN parity');
  for (const k of ['tpl.favorites', 'tpl.recents', 'tpl.fav.add', 'tpl.fav.remove']) {
    assert.notEqual(t(k), k, 'klucz i18n ' + k);
  }
});
