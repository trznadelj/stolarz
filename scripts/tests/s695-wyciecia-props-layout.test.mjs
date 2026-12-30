// S695: sekcja „Wycięcia” w propsach blatu — czytelne karty: etykiety nad polami, siatka 2 kol. (desktop) / 1 kol. (wąski panel),
// ukryte spin-buttony, pełna szerokość pól i przycisku Dodaj, bez poziomego przewijania; fartuch i pozycja X/Y/Z w siatce.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const PROPS = read('public/js/props.js');
const CSS = read('public/style.css');
const S695 = CSS.slice(CSS.indexOf('/* === S695:'));

test('S695 (1): props — karty wycięć z polami (idki/data-f bez zmian), etykiety nad polami + jednostki (mm)', () => {
  assert.ok(PROPS.includes("lbl + (lbl.includes('mm') ? '' : ' (mm)')") && PROPS.includes('<label class="cutout-f"><span>'), 'etykieta nad polem + (mm)');
  for (const [f] of [['x'], ['front'], ['w'], ['d'], ['r']]) assert.ok(PROPS.includes("cutoutInputHtml('" + f + "'"), 'pole data-f=' + f);
  assert.ok(PROPS.includes("'<select data-f=\"type\" title=\"' + t('a.cutType') + '\">'"), 'select typu w nagłówku karty');
  assert.ok(PROPS.includes("'<button type=\"button\" class=\"cut-del\" title=\"' + t('a.cutRemove') + '\">"), 'przycisk × w nagłówku');
  assert.ok(PROPS.includes("'<div class=\"cutout-row-head\"><span class=\"cutout-nr\">' + t('a.cutouts') + ' ' + (i + 1) + '</span>'"), 'nagłówek: Wycięcie N');
  assert.ok(PROPS.includes("class=\"wide cut-add\">+ ' + t('a.cutAdd') + '</button>'"), 'przycisk + Dodaj wycięcie');
  assert.ok(PROPS.includes("cutoutsEditorHtml('as-cutouts'") && PROPS.includes("cutoutsEditorHtml('p-cutouts'"), 'edytory blat i panel bez zmian (idki)');
  // kolejność w karcie: nagłówek (nazwa + typ + ×), potem siatka pól
  const rowStart = PROPS.indexOf('function cutoutRowHtml(');
  const rowEnd = PROPS.indexOf('function blankCutoutRowHtml', rowStart);
  const row = PROPS.slice(rowStart, rowEnd);
  assert.ok(row.indexOf('cutout-row-head') < row.indexOf('cutout-grid'), 'nagłówek przed siatką pól');
  assert.ok(row.indexOf('cutout-nr') < row.indexOf('data-f="type"') && row.indexOf('data-f="type"') < row.indexOf('cut-del'), 'kolejność: nazwa, typ, ×');
  for (const f of ['x', 'front', 'w', 'd', 'r']) assert.ok(row.includes("cutoutInputHtml('" + f + "'"), 'karta ma pole ' + f);
});

test('S695 (2): CSS — siatka 2 kolumn na desktopie, 1 kolumna na wąskim panelu (max-width 820)', () => {
  assert.match(S695, /\.cutout-grid \{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/, '2 kolumny (desktop)');
  const mobile = S695.slice(S695.indexOf('@media (max-width: 820px)'));
  assert.match(mobile, /\.cutout-grid \{[^}]*grid-template-columns:\s*1fr/, '1 kolumna na wąskim panelu');
  assert.match(S695, /\.cutout-f \{[^}]*display:\s*flex;[^}]*flex-direction:\s*column/, 'etykieta nad polem (kolumna)');
  assert.match(S695, /\.cutout-f > span \{[^}]*display:\s*block;[^}]*white-space:\s*normal;[^}]*overflow-wrap:\s*anywhere/, 'etykiety zawijają się zamiast nachodzić');
  assert.match(S695, /\.cutout-f input \{[^}]*width:\s*100%;[^}]*min-width:\s*0;[^}]*max-width:\s*100%/, 'pole pełna szerokość karty');
});

test('S695 (3): CSS — ukryte spin-buttony number-inputów, pełny przycisk Dodaj, brak poziomego przewijania', () => {
  assert.match(S695, /\.cutout-f input\[type="number"\] \{ appearance:\s*textfield; -moz-appearance:\s*textfield; \}/, 'Firefox: brak spin-buttonów');
  assert.match(S695, /\.cutout-f input\[type="number"\]::-webkit-outer-spin-button,\s*\.cutout-f input\[type="number"\]::-webkit-inner-spin-button \{[^}]*-webkit-appearance:\s*none;[^}]*margin:\s*0;/, 'Chrome/WebKit: ukryte strzałki');
  assert.match(S695, /\.cutouts-editor \{[^}]*max-width:\s*100%;[^}]*overflow-x:\s*hidden/, 'bez poziomego paska przewijania');
  assert.match(S695, /\.cutouts-editor, \.cutouts-editor \* \{ box-sizing:\s*border-box; \}/, 'box-sizing: border-box');
  assert.match(S695, /\.cutouts-editor \.cut-add \{[^}]*display:\s*block;[^}]*width:\s*100%/, 'przycisk + Dodaj wycięcie pełną szerokością');
  assert.match(S695, /\.cut-del \{[^}]*width:\s*32px !important;[^}]*height:\s*32px !important/, 'czytelny przycisk ×');
  assert.match(S695, /\.cutout-row-head \{[^}]*flex-wrap:\s*wrap/, 'nagłówek karty zawija select/× na wąskim');
});

test('S695 (4): CSS — reszta sekcji (fartuch, pozycja X/Y/Z) w siatce, etykiety nad polami bez nachodzenia', () => {
  assert.match(S695, /#asm-params-details \.props-row \{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/, 'wiersze propsów w siatce 2 kol.');
  assert.match(S695, /#asm-params-details \.props-row \.props-field \{[^}]*min-width:\s*0;[^}]*margin-bottom:\s*0/, 'pola nie wychodzą z kolumn');
  assert.match(S695, /#asm-params-details \.props-field label \{[^}]*display:\s*block;[^}]*white-space:\s*normal;[^}]*overflow-wrap:\s*anywhere/, 'etykiety fartucha/pozycji zawijają się');
  assert.match(S695, /#asm-params-details \.props-field input, #asm-params-details \.props-field select \{[^}]*width:\s*100%;[^}]*box-sizing:\s*border-box;[^}]*min-width:\s*0/, 'pola pełna szerokość kolumny');
  assert.match(S695, /#asm-params-details \.props-row:has\(#as-fartuch\) \.props-field:has\(#as-fartuch\) \{[^}]*grid-column:\s*1 \/ -1/, 'checkbox fartucha pełna szerokość');
  assert.match(S695, /#asm-params-details \.props-row:has\(#as-ox\) \{[^}]*grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(84px,\s*1fr\)\)/, 'pozycja X/Y/Z dopasowuje kolumny');
  assert.match(S695.slice(S695.indexOf('@media (max-width: 820px)')), /#asm-params-details \.props-row \{[^}]*grid-template-columns:\s*1fr/, 'wąski panel: 1 kolumna');
});

test('S695 (5): i18n PL/EN klucze wycięć bez zmian + parzystość', () => {
  for (const k of ['a.cutouts', 'a.cutAdd', 'a.cutType', 'a.cutSink', 'a.cutHob', 'a.cutRemove', 'a.cutXlbl', 'a.cutYlbl', 'a.cutWlbl', 'a.cutDlbl', 'a.cutRlbl']) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k && en && en !== k, 'klucz PL/EN: ' + k);
  }
  assert.equal(i18n.tIn('a.cutouts', 'pl'), 'Wycięcia');
  assert.equal(i18n.tIn('a.cutAdd', 'pl'), 'Dodaj wycięcie');
  assert.equal(i18n.tIn('a.cutouts', 'en'), 'Cutouts');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
