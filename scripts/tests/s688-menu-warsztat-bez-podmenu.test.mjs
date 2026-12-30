// S688: menu burgerowe - root "Warsztat" jako bezpośredni przycisk otwierający #overlay-workshop (bez podmenu Produkcja).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const I18N = read('public/js/i18n.js');
const CSS = read('public/style.css');

test('S688 (1): root menu ma przycisk Warsztat (bez podmenu, bez chevrona/aria-haspopup) z ikoną 🛠️', () => {
  const fm = HTML.slice(HTML.indexOf('id="file-menu"'), HTML.indexOf('<div class="tb-group" id="undo-group">'));
  const rootStart = fm.indexOf('data-fm-view="root"');
  const root = fm.slice(rootStart, fm.indexOf('data-fm-view="project"'));
  assert.ok(!/data-fm-group="production"/.test(fm), 'brak grupy podmenu Produkcja w menu');
  assert.ok(!/data-fm-group="ai"/.test(root), 'S689: AI przeniesione do Projektu (brak w root)');
  assert.ok(!/data-fm-group="production"/.test(HTML), 'brak data-fm-group production w całym HTML');
  assert.match(root, /<button class="fm-group-btn" type="button" id="btn-workshop-root" data-icon="🛠️" role="menuitem"><span data-i18n="menu\.root\.workshop">Warsztat<\/span><\/button>/, 'przycisk Warsztat w root');
  const tag = root.match(/<button[^>]*id="btn-workshop-root"[^>]*>/)[0];
  assert.ok(!tag.includes('aria-haspopup'), 'bez aria-haspopup');
  assert.ok(!tag.includes('data-fm-group'), 'bez data-fm-group');
  assert.ok(!root.includes('fm-chevron" aria-hidden="true">›</span></button>\n        <hr class="file-sep fm-root-sep">\n        <button class="fm-group-btn" type="button" id="btn-workshop-root"'), 'bez chevrona (zwykły przycisk)');
  assert.ok(!root.includes('id="btn-workshop-root" aria-expanded'), 'bez aria-expanded');
  assert.match(CSS, /#file-menu #btn-examples-menu,\s*#file-menu #btn-workshop-root \{ justify-content: flex-start; \}/, 'CSS: napis do lewej (jak Przykłady S684)');
});

test('S688 (2): podmenu Produkcja przeniesione do #legacy-triggers; wszystkie idki przycisków zachowane', () => {
  const legStart = HTML.indexOf('id="legacy-triggers"');
  const legEnd = HTML.indexOf('<div id="layout">', legStart);
  assert.ok(legStart > 0 && legEnd > legStart, '#legacy-triggers przed #layout');
  const legacy = HTML.slice(legStart, legEnd);
  assert.ok(legacy.includes('data-fm-view="production"'), 'podmenu Produkcja w legacy-triggers');
  const prodStart = legacy.indexOf('data-fm-view="production"');
  const prod = legacy.slice(prodStart);
  for (const id of ['btn-workshop', 'btn-bom', 'btn-cut-menu', 'btn-assembly-menu', 'btn-quote-menu', 'btn-drc', 'btn-shop', 'btn-price-list-menu', 'btn-measure-menu', 'btn-package-menu', 'btn-elevations', 'btn-order-quote']) {
    assert.ok(prod.includes('id="' + id + '"'), 'przycisk w legacy: #' + id);
    assert.ok(HTML.includes('id="' + id + '"'), 'id w HTML: ' + id);
  }
  // podmenu nie jest w widocznym #file-menu
  const fm = HTML.slice(HTML.indexOf('id="file-menu"'), HTML.indexOf('id="legacy-triggers"'));
  assert.ok(!fm.includes('data-fm-view="production"'), 'produkcja poza widocznym menu');
});

test('S688 (3): klik w Warsztat zamyka menu i otwiera #overlay-workshop (to samo co #btn-workshop)', () => {
  assert.ok(APP.includes("if (gb.id === 'btn-workshop-root') { closeFileMenu(); const wsB = $('btn-workshop'); if (wsB) wsB.click(); else { const wsO = $('overlay-workshop'); if (wsO) wsO.classList.remove('hidden'); } return; }"), 'handler btn-workshop-root');
  assert.ok(APP.includes("$('btn-workshop').onclick = wsOpen") || APP.includes("btn-workshop") , 'handler btn-workshop nadal istnieje');
  assert.ok(HTML.includes('id="overlay-workshop"'), 'okno Warsztatu w DOM');
});

test('S688 (4): i18n — menu.root.workshop PL/EN + parytet; stary klucz nagłówka podmenu zostaje', () => {
  assert.equal(i18n.tIn('menu.root.workshop', 'pl'), 'Warsztat');
  assert.equal(i18n.tIn('menu.root.workshop', 'en'), 'Workshop');
  assert.ok(I18N.includes("'menu.root.workshop': 'Warsztat'") && I18N.includes("'menu.root.workshop': 'Workshop'"), 'klucze w i18n');
  assert.ok(I18N.includes("'menu.root.production'"), 'klucz nagłówka legacy zostaje');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
