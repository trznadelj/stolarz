// S415: HOTFIX — empty state „Zacznij od pierwszej rzeczy” da się zamknąć (✕ / Esc), flaga w store,
// nie wraca przy buildScene dopóki projekt jest pusty; reset przy New/load i po powrocie do pustego z elementów.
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
const SCENE = read('public/js/scene.js');
const STORE = read('public/js/store.js');
const UX = read('public/js/s404-ux.js');
const S415 = CSS.slice(CSS.indexOf('/* === S415:'));

test('S415: przycisk ✕ Zamknij w karcie empty state + i18n PL/EN', () => {
  const card = HTML.slice(HTML.indexOf('id="empty-hint"'), HTML.indexOf('id="raytrace-status"'));
  assert.ok(card.includes('id="btn-empty-close"'), 'przycisk #btn-empty-close w karcie');
  assert.ok(card.includes('class="empty-close"'), 'klasa empty-close');
  assert.ok(card.includes('data-i18n="empty.close"') && card.includes('data-i18n-aria-label="empty.close"'), 'i18n etykiety/aria');
  assert.ok(card.includes('✕'), 'ikona ✕');
  assert.equal(i18n.tIn('empty.close', 'pl'), 'Zamknij');
  assert.equal(i18n.tIn('empty.close', 'en'), 'Close');
  assert.ok(S415.includes('#empty-hint .empty-close') && S415.includes('position: absolute'), 'CSS: przycisk w rogu karty');
  assert.ok(S415.includes('min-height: 36px') && S415.includes('min-height: 44px'), 'tap >= 44 px na telefonie');
  assert.ok(UX.includes("$('btn-empty-close')") && UX.includes('store.dismissEmptyHint()'), 'handler zamyka i ustawia flagę');
  assert.ok(UX.includes("const eh = $('empty-hint'); if (eh) eh.style.display = 'none'"), 'nakładka znika natychmiast');
});

test('S415: flaga emptyHintDismissed w store + reset przy New/load', () => {
  resetStore(store);
  store.resetEmptyHint();
  assert.equal(store.emptyHintDismissed, false, 'domyślnie widoczna');
  store.dismissEmptyHint();
  assert.equal(store.emptyHintDismissed, true, 'po zamknięciu flaga true');
  store.resetEmptyHint();
  assert.equal(store.emptyHintDismissed, false, 'reset czyści flagę');
  store.dismissEmptyHint();
  store.applyProjectData(store.emptyState('Nowy projekt'));
  assert.equal(store.emptyHintDismissed, false, 'Nowy/load projektu (applyProjectData) resetuje flagę');
  assert.ok(STORE.includes('export let emptyHintDismissed = false;'), 'flaga w store');
  assert.ok(STORE.includes('export function dismissEmptyHint()') && STORE.includes('export function resetEmptyHint()'), 'API flagi');
  assert.ok(APP.includes('const loadRoomPreset = (p, opts) => { store.resetEmptyHint();'), 'wczytanie przykładu resetuje flagę');
});

test('S415: scene respektuje flagę (nie wraca przy buildScene), a powrót do pustego po elementach znów pokazuje', () => {
  assert.ok(SCENE.includes("if (store.state.elements.length) store.resetEmptyHint();"), 'elementy resetują flagę (po usunięciu do 0 nakładka wróci)');
  assert.ok(SCENE.includes('export function emptyHintVisible()') && SCENE.includes('updateEmptyHintVisibility()'), 'S423: widoczność przez emptyHintVisible/updateEmptyHintVisibility');
  assert.ok(SCENE.includes("eh.style.display = emptyHintVisible() ? 'flex' : 'none'"), 'visibility sterowana flagą (S423: gate)');
  // przy pustym projekcie + flaga true → warunek display = none
  const cond = (elements, iconMode, roomIconMode, dismissed) => (elements || iconMode || roomIconMode || dismissed) ? 'none' : 'flex'; // S423: dodatkowo narzędzia rysujące (empty-hint-gate.js)
  assert.equal(cond(0, false, false, true), 'none', 'pusty + zamknięta → ukryta');
  assert.equal(cond(0, false, false, false), 'flex', 'pusty + reset → widoczna');
  assert.equal(cond(1, false, false, false), 'none', 'z elementami → ukryta');
});

test('S415: ESC zamyka empty state tylko gdy widoczna i brak overlaya/panelu; kanwa odblokowana', () => {
  assert.ok(APP.includes("const eh = $('empty-hint'); if (eh && !store.emptyHintDismissed && eh.style.display !== 'none' && store.state && store.state.elements && store.state.elements.length === 0) { store.dismissEmptyHint(); eh.style.display = 'none'; return; }"), 'ESC zamyka nakładkę po sprawdzeniu tooli/paneli/overlayów');
  const escPos = APP.indexOf("if (e.key === 'Escape')");
  const emptyPos = APP.indexOf("const eh = $('empty-hint'); if (eh && !store.emptyHintDismissed");
  const ovPos = APP.indexOf('if (ov.length)');
  const panelPos = APP.indexOf("document.querySelector('#left.open, #right.open')");
  assert.ok(escPos > 0 && ovPos > escPos && emptyPos > ovPos && panelPos > 0 && panelPos < ovPos, 'kolejność: panel → overlay → empty state');
  // nakładka ma pointer-events: none (tylko karta przechwytuje kliknięcia) — po zamknięciu karta znika, kanwa wolna
  assert.ok(CSS.includes('#empty-hint { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--muted); pointer-events: none; }'), 'tło nakładki nie łapie kliknięć');
  assert.ok(CSS.includes('#empty-hint .empty-card { pointer-events: auto;'), 'klikalna tylko karta');
});

test('S415: limity, parytet i kompletność', () => {
  assert.ok(APP.split(/\r?\n/).length < 5400, 'app.js < 5400 linii (jest ' + APP.split(/\r?\n/).length + ')');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
});
