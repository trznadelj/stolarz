// S412: mobile polish po S411 — taby Warsztatu (krótkie etykiety 4 kolumny), pełny tytuł na 375, toast nad FAB,
// P2: toast „Cofnięto: …”, „Zobacz przykłady” znika po pierwszym użyciu, scalona karta Lista części + Lista zakupów.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const CSS = read('public/style.css');
const STORE = read('public/js/store.js');
const S412 = CSS.slice(CSS.indexOf('/* === S412:'));

const ws = HTML.slice(HTML.indexOf('id="overlay-workshop"'), HTML.indexOf('<!-- DRC overlay -->'));
const parts = ws.slice(ws.indexOf('id="ws-panel-parts"'), ws.indexOf('id="ws-panel-cut"'));

test('S412 (1): Warsztat — na mobile czytelne 4 taby (krótkie etykiety, bez ucięcia i bez chowania 4. zakładki)', () => {
  for (const [tab, short, full] of [['parts','Części','Lista części'], ['cut','Rozkrój','Rozkrój'], ['check','Kontrola','Kontrola projektu'], ['package','Paczka','Paczka produkcyjna']]) {
    assert.ok(ws.includes('class="ws-tab-lbl ws-tab-lbl-full" data-i18n="ws.tab.' + tab + '"'), 'pełna etykieta ' + tab);
    assert.ok(ws.includes('class="ws-tab-lbl ws-tab-lbl-short" data-i18n="ws.tab.' + tab + 'Short"'), 'krótka etykieta ' + tab);
    assert.equal(i18n.tIn('ws.tab.' + tab + 'Short', 'pl'), short, 'PL short ' + tab);
    assert.ok(i18n.tIn('ws.tab.' + tab + 'Short', 'en') && i18n.tIn('ws.tab.' + tab + 'Short', 'en') !== 'ws.tab.' + tab + 'Short', 'EN short ' + tab);
    assert.ok(ws.includes('>' + full + '<') || full === 'Rozkrój', 'pełny tekst w HTML: ' + full);
  }
  assert.ok(S412.includes('#overlay-workshop .ws-tabs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr))'), '4 równe kolumny na telefonie');
  assert.ok(S412.includes('#overlay-workshop .ws-tab-lbl-full { display: none; }') && S412.includes('#overlay-workshop .ws-tab-lbl-short { display: inline; }'), 'mobile: pełne ukryte, krótkie widoczne');
  assert.ok(S412.includes('#overlay-workshop .ws-tab {') && S412.includes('flex-direction: column;'), 'ikona nad krótką etykietą');
  assert.ok(CSS.includes('.ws-tab-lbl-short { display: none; }'), 'desktop: tylko pełne etykiety');
});

test('S412 (2): tytuł projektu na 375 — mieści „Nowy projekt” (nie 72/90 px), pełna nazwa w arkuszu', () => {
  assert.ok(S412.includes('#topbar #project-name { max-width: min(34vw, 128px) !important;'), 'szerszy tytuł na mobile');
  assert.ok(S412.includes('#topbar #project-name { max-width: 124px !important; font-size: 14px !important; }'), '≤380: 124 px (nie 72/90)');
  assert.ok(!/max-width:\s*(72|90)px/.test(S412), 'S412 nie zawęża tytułu do 72/90 px');
  const last72 = CSS.lastIndexOf('max-width: 72px');
  const s412Pos = CSS.indexOf('/* === S412:');
  assert.ok(s412Pos > last72, 'S412 po regule 72 px');
  // pełny tytuł w arkuszu Więcej (z S411)
  assert.ok(HTML.includes('id="mm-project-name"') && APP.includes('mm-project-name'), 'pełny tytuł w arkuszu Więcej');
});

test('S412 (3): toast nie zasłania FAB „+ Dodaj” ani dolnego rzędu w Więcej', () => {
  assert.ok(S412.includes('.toast { bottom: calc(86px + env(safe-area-inset-bottom)) !important; }'), 'toast nad FAB (FAB ma 56 px + 16 px)');
  assert.ok(S412.includes('body.more-open #toast { display: none !important; }'), 'toast schowany, gdy otwarty arkusz Więcej');
  assert.ok(S412.includes('@media (max-width: 820px), (pointer: coarse) and (max-width: 960px) and (max-height: 500px)'), 'reguły tylko na telefonie');
});

test('S412 P2: Warsztat — „Lista części” i „Lista zakupów” w jednej karcie z linkiem', () => {
  assert.ok(parts.includes('<div class="ws-pair">'), 'wspólna karta .ws-pair');
  assert.ok(parts.includes('class="ws-tile ws-pair-main" data-ws-open="btn-bom"'), 'główna część karty: Lista części');
  assert.ok(parts.includes('class="ws-tile ws-pair-link" data-ws-open="btn-shop"'), 'link w karcie: Lista zakupów');
  assert.ok(parts.includes('data-i18n="ws.item.shopLink"'), 'i18n linku');
  assert.equal(i18n.tIn('ws.item.shopLink', 'pl'), '🛒 Lista zakupów');
  assert.ok(i18n.tIn('ws.item.shopLink', 'en').includes('Shopping list'));
  assert.ok(S412.includes('.ws-pair { grid-column: 1 / -1; display: flex; flex-direction: column;') && S412.includes('.ws-pair > .ws-pair-link'), 'CSS scalonej karty + linku');
  assert.ok(S412.includes('min-height: 44px'), 'link ma tap >= 44 px');
  // kolejność wyzwalaczy w panelu bez zmian (S269)
  const tg = [...parts.matchAll(/data-ws-open="([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual(tg, ['btn-bom', 'btn-shop', 'btn-quote-menu', 'btn-price-list-menu', 'btn-assembly-menu']); // S420: + instrukcja
});

test('S412 P2: toast „Cofnięto: …” przy undo + „Zobacz przykłady” znika po pierwszym użyciu', () => {
  assert.equal(i18n.tIn('undo.toast', 'pl'), 'Cofnięto: {label}');
  assert.equal(i18n.tIn('undo.toast', 'en'), 'Undone: {label}');
  assert.equal(i18n.tIn('undo.toastGeneric', 'pl'), 'Cofnięto zmianę');
  resetStore(store);
  let got = null;
  const prev = store.hooks.onUndo;
  store.hooks.onUndo = (label) => { got = label; };
  store.pushUndo('Dodanie testowe');
  store.undo();
  store.hooks.onUndo = prev;
  assert.equal(got, 'Dodanie testowe', 'store.undo przekazuje etykietę do hooks.onUndo');
  assert.ok(STORE.includes('const undoneLabel = undoLabels.length') && STORE.includes("hooks.onUndo(undoneLabel)"), 'store.js: etykieta cofniętej operacji');
  assert.ok(APP.includes("store.hooks.onUndo = (label) =>") && APP.includes("i18n.t('undo.toast').replace('{label}', label)"), 'app.js: toast Cofnięto');
  // intro examples seen
  assert.ok(APP.includes("localStorage.setItem('stolarz_examples_seen', '1')"), 'klik Zobacz przykłady zapisuje flagę');
  assert.ok(APP.includes("localStorage.getItem('stolarz_examples_seen') === '1') bx.classList.add('hidden')"), 'przy kolejnym intro przycisk znika');
});

test('S412: limity i parzystość i18n', () => {
  assert.ok(APP.split(/\r?\n/).length < 5400, 'app.js < 5400 linii (jest ' + APP.split(/\r?\n/).length + ')');
  assert.ok(read('public/js/scene.js').split(/\r?\n/).length < 5100, 'scene.js < 5100 linii');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
});
