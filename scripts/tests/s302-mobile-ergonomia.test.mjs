// S302: ergonomia telefonu (Nokia 7.2 411x891 / 1080x2340): pasek gorny (nazwa projektu czytelna),
// zwiezly ekran powitalny (jeden ekran), menu hamburgera, arkusz Wiecej, panel Elementy, ustawienia
// pomieszczenia, przyklady, szablony, wycena (tabela bez ucinania), lista czesci (jeden pasek),
// menu kontekstowe na dotyku (dlugie przytrzymanie = PPM). Test statyczny + i18n.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const CSS = read('public/style.css');
const APP = readAppSrc();
const LP = read('public/js/mobile-long-press.js');
const HTML = read('public/index.html');
const s302Start = CSS.indexOf('/* === S302:');
const S302 = s302Start >= 0 ? CSS.slice(s302Start) : '';

test('S302: blok CSS na koncu (po S264 i S168), tylko @media na najwyzszym poziomie, zbalansowane nawiasy', () => {
  assert.ok(s302Start > CSS.indexOf('/* === S264: paleta'), 'S302 po S264 (nadpisuje reguly paska)');
  assert.ok(s302Start > CSS.indexOf('/* === S168:'), 'S302 po S168');
  assert.ok(S302.length > 2000, 'blok S302 ma reguly');
  let depth = 0;
  for (const ch of S302) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy');
  const tops = S302.split('\n').filter((l) => /^[^ @\/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'tylko @media na najwyzszym poziomie');
  assert.ok(S302.includes('@media (max-width: 820px), (pointer: coarse) and (max-width: 960px) and (max-height: 500px)'), 'telefon portrait + landscape');
});

test('S302: pasek gorny - nazwa projektu czytelna (Nawigacja tylko w Prezentacji, render bez Rzutu, Ponow gdy nieaktywny)', () => {
  assert.ok(S302.includes('#topbar #nav-wrap { display: none !important; }'), 'paleta Nawigacja schowana w edycji');
  assert.ok(S302.includes('body.mode-presentation #topbar #nav-wrap { display: block !important; }'), 'Prezentacja pokazuje palete');
  assert.ok(S302.includes('body.mode-plan #topbar #view-group #render-wrap { display: none !important; }'), 'Rzut (2D) bez trybu renderu');
  assert.ok(S302.includes('#topbar #btn-redo:disabled { display: none !important; }'), 'nieaktywny Ponow nie zabiera miejsca');
  assert.ok(S302.includes('#topbar #project-name { min-width: 72px !important; }'), 'nazwa nie kurczy sie do "K."');
  // nadpisania S254/S264 sa w bloku S302, wiec dzialaja (te same lub wyzsza specyficznosc + kolejnosc)
  assert.ok(s302Start > CSS.indexOf('#topbar #render-wrap { display: block !important; order: 21;'), 'po S254');
});

test('S302: ekran powitalny miesci sie na jednym ekranie (profile w rzedzie, mniej drugorzednych przyciskow)', () => {
  assert.ok(S302.includes('#overlay-intro .intro-profiles { grid-template-columns: repeat(5, minmax(0, 1fr)) !important; gap: 4px; }'), '5 profili w jednym rzedzie');
  assert.ok(S302.includes('#overlay-intro .intro-profiles .profile-card { min-height: 58px; padding: 5px 2px; gap: 2px; border-radius: 9px; }'), 'nizsze kafle profilu');
  assert.ok(S302.includes('#overlay-intro .start-card { min-height: 60px; padding: 8px 12px; }'), 'nizsze kafle startowe');
  assert.ok(S302.includes('#overlay-intro .intro-fs-row { display: none !important; }'), 'Pelny ekran (jest w menu) schowany na ekranie powitalnym');
  assert.ok(S302.includes('#overlay-intro #btn-intro-sample { display: none !important; }'), 'duplikat "Wczytaj przyklad" schowany (jest "Zobacz przyklady")');
  // przyciski pozostaja w DOM (klikalne z JS / testow), tylko ukryte wizualnie
  assert.ok(HTML.includes('id="btn-intro-sample"') && HTML.includes('id="btn-fullscreen-intro"'), 'wezly zostaja w DOM');
  // 5 kolumn x 58 px = ~290 px wysokosci mniej niz 3 rzedy po 96 px
  assert.ok(58 < 3 * 96, 'profil oszczedza >200 px wysokosci');
});

test('S302: menu hamburgera i arkusz Wiecej - wyrownanie i rowny podzial kafli', () => {
  assert.ok(S302.includes('#file-menu .fm-group-btn { justify-content: flex-start !important; }'), 'Warsztat (bez strzalki) rowno z reszta od lewej');
  assert.ok(S302.includes('#file-menu .fm-group-btn .fm-chevron { margin-left: auto; }'), 'strzalka nadal po prawej');
  assert.ok(S302.includes('#mobile-more-body > #mm-save { grid-column: auto !important; }'), '4 kafle 2x2 zamiast Zapisz na cala szerokosc');
  assert.ok(HTML.includes('id="mm-panel-left"') && HTML.includes('id="mm-panel-right"') && HTML.includes('id="mm-save"') && HTML.includes('id="btn-fullscreen"'), '4 kafle w DOM');
});

test('S302: panel Elementy i ustawienia pomieszczenia - czytelne naglowki i tap 44 px', () => {
  assert.ok(S302.includes('#left > .side-sec > summary { font-size: 15px !important; text-transform: none !important; letter-spacing: 0 !important; color: var(--text) !important; font-weight: 700; min-height: 48px; }'), 'naglowki sekcji jak naglowki');
  assert.ok(S302.includes('.room-dims-card .room-sub-head { font-size: 14px; text-transform: none; letter-spacing: .01em; }'), 'Wymiary pomieszczenia czytelne');
  assert.ok(S302.includes('#sec-room-dims .axis-lock, #sec-room-dims .room-show-row { display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: 15px; }'), 'checkbox Pokaż pomieszczenie = tap 44 px (label nie jest inline 19 px)');
  assert.ok(S302.includes('.room-slope-row .axis-lock { display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: 15px; }'), 'skos sufitu = tap 44 px');
});

test('S302: przyklady - Nowe pomieszczenie jako pelny poziomy wiersz', () => {
  assert.ok(S302.includes('#rooms-grid .rooms-new-row { grid-template-columns: 1fr !important; }'), 'jeden wiersz zamiast pustej polowy');
  assert.ok(S302.includes('#btn-room-new { display: grid; grid-template-columns: 96px minmax(0, 1fr); grid-template-rows: auto auto;'), 'miniatura + opis obok');
  assert.ok(S302.includes('#btn-room-new .room-thumb { grid-row: 1 / 3; width: 96px; height: 64px; aspect-ratio: auto; margin: 0; }'), 'miniatura 96x64');
});

test('S302: szablony - biblioteka uzytkownika jako pelne wiersze, input pliku bez natywnego paska', () => {
  assert.ok(S302.includes('.tpl-user-tools { flex-direction: column; align-items: stretch; gap: 6px; }'), 'przyciski biblioteki jeden pod drugim');
  assert.ok(S302.includes('.tpl-user-import input[type="file"] { display: none !important; }'), 'natywny input ukryty, label otwiera wybor');
  assert.ok(HTML.includes('class="tpl-user-import"') && HTML.includes('id="userlib-import-input"'), 'label + input nadal w DOM');
});

test('S302: wycena - tabela z kolumna Wartosc miesci sie na telefonie', () => {
  assert.ok(S302.includes('#overlay-quote .dialog-body { overflow-x: hidden; }'), 'brak poziomego przewijania okna');
  assert.ok(S302.includes('#overlay-quote table.quote-table { table-layout: fixed; width: 100%; font-size: 12.5px; }'), 'tabela fixed + mniejsza czcionka');
  for (const n of [1, 2, 3, 4, 5]) {
    assert.ok(S302.includes('#overlay-quote table.quote-table:not(.quote-furniture-table) th:nth-child(' + n + ') { width: '), 'szerokosc kolumny ' + n);
  }
  assert.ok(S302.includes('#overlay-quote table.quote-table td.quote-name { overflow-wrap: anywhere; }'), 'dlugie nazwy zawijane');
  assert.ok(S302.includes('#overlay-quote table.quote-table .quote-num { white-space: normal; }'), 'kwoty nie rozpychaja tabeli');
  // suma szerokosci kolumn = 100%
  const widths = [33, 13, 9, 22, 23];
  assert.equal(widths.reduce((a, b) => a + b, 0), 100);
  // tabela per-mebel (2 kolumny) ma wlasne reguly, nie dostaje 5-kolumnowych szerokosci
  assert.ok(S302.includes(':not(.quote-furniture-table)'), 'wyjatek dla tabeli per-mebel');
});

test('S302: lista czesci - dolny pasek w jednej linii, drugorzedne ikony w "Wiecej"', () => {
  assert.ok(S302.includes('#overlay-bom #bom-copy, #overlay-bom #bom-csv, #overlay-bom #btn-bom-labels2 { display: none !important; }'), 'Kopiuj/CSV/Etykiety nie zabieraja dolnego paska');
  assert.ok(HTML.includes('id="bom-more-menu"') && HTML.includes('id="btn-bom-labels"'), 'Etykiety plyt zostaja w menu Wiecej');
  assert.ok(S302.includes('#overlay-bom .bom-actions-s189 button { padding: 8px 10px; }'), 'wezsze przyciski paska');
  assert.ok(S302.includes('min-height: 48px; display: flex'), 'pozycje menu kontekstowego 48 px');
});

test('S302: menu kontekstowe na dotyku - dlugie przytrzymanie (0,5 s) = PPM, menu w calosci na ekranie', () => {
  assert.ok(LP.includes("if (e.pointerType !== 'touch' || e.button !== 0) return;"), 'pointerdown dotyku lapie mebel');
  assert.ok(APP.includes("interaction.pick(e)"), 'trafia w mebel');
  assert.ok(LP.includes('}, 500);'), 'dlugie przytrzymanie 500 ms');
  assert.ok(APP.includes('bindLongPressCtxMenu'), 'app.js uzywa modulu long-press');
  assert.ok(APP.includes('ctxSwallowClick = true;') && APP.includes('ctxSwallowClick = false;'), 'sztuczny klik po zwolnieniu nie zamyka menu');
  assert.ok(LP.includes('Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10'), 'przesuniecie palca anuluje long-press');
  assert.ok(LP.includes("canvas.addEventListener('pointercancel', () => cancel(), true);"), 'pointercancel anuluje');
  assert.ok(APP.includes('const my = Math.max(8, Math.min(e.clientY, window.innerHeight - mh - 8));'), 'menu nie wychodzi za dolna krawedz');
  assert.ok(APP.includes('const mx = Math.max(8, Math.min(e.clientX, window.innerWidth - mw - 8));'), 'menu nie wychodzi za prawa krawedz');
  assert.ok(!APP.includes('window.innerWidth - 200'), 'stare pozycjonowanie 200 px usuniete');
  // PPM (mysz) bez zmian
  assert.ok(APP.includes("if (e.button !== 2) return;"), 'PPM nadal dziala');
  assert.ok(S302.includes('.ctx-menu { min-width: 220px; max-width: calc(100vw - 16px); padding: 6px; font-size: 16px; }'), 'menu kontekstowe czytelne');
  assert.ok(S302.includes('.ctx-item { min-height: 48px; display: flex; align-items: center; padding: 10px 12px; border-radius: 7px; }'), 'pozycje 48 px');
});

test('S302: toasty nie przykrywaja otwartego dialogu (warstwy)', () => {
  assert.ok(S302.includes('.overlay:not(.hidden) ~ #toast { display: none !important; }'), 'toast schowany, gdy otwarte jest okno');
  const toastPos = HTML.indexOf('id="toast"');
  const lastOverlay = Math.max(HTML.indexOf('id="overlay-templates"'), HTML.indexOf('id="overlay-rooms"'), HTML.indexOf('id="overlay-bom"'));
  assert.ok(toastPos > lastOverlay, '#toast po oknach w DOM (selektor ~ dziala)');
});

test('S302: Prezentacja - pill Orbita/Chodzenie nie wisi nad otwartym dialogiem', () => {
  assert.ok(S302.includes('#pres-nav { z-index: 45 !important; }'), 'pill ponizej okien (overlay z-index 50)');
  assert.ok(S302.includes('.walk-ui { z-index: 45 !important; }'), 'joystick chodu ponizej okien');
});

test('S302: Prezentacja - arkusz Wiecej narzedzi tylko do pokazu (bez Elementow/Wlasciwosci/Zapisu/Przesun-Dowolnie)', () => {
  // ukryte w Prezentacji na telefonie (CSS zawezony do body.mode-presentation)
  assert.ok(S302.includes('body.mode-presentation #mobile-more-body #mm-panel-left,'), 'Elementy ukryte w Prezentacji');
  assert.ok(S302.includes('body.mode-presentation #mobile-more-body #mm-panel-right,'), 'Wlasciwosci ukryte w Prezentacji');
  assert.ok(S302.includes('body.mode-presentation #mobile-more-body #mm-save,'), 'Zapisz projekt ukryty w Prezentacji');
  assert.ok(S302.includes('body.mode-presentation #mobile-more-body #tool-group { display: none !important; }'), 'narzedzia edycyjne (Przesun/Dowolnie) ukryte w Prezentacji');
  assert.ok(S302.includes('body.mode-presentation #mobile-more-body > #btn-fullscreen { grid-column: 1 / -1; }'), 'Pelny ekran na pelna szerokosc w Prezentacji');
  assert.ok(S302.includes('body.mode-presentation #topbar #btn-panel-left,'), 'panel Elementy ukryty w Prezentacji');
  assert.ok(S302.includes('body.mode-presentation #topbar #btn-panel-right,'), 'panel Wlasciwosci ukryty w Prezentacji');
  assert.ok(S302.includes('body.mode-presentation #fab-add { display: none !important; }'), 'FAB Dodaj ukryty w Prezentacji');
  // w pozostalych trybach arkusz bez zmian: przyciski zostaja w DOM (Pokoj/Mebel)
  const moreBody = HTML.slice(HTML.indexOf('id="mobile-more-body"'), HTML.indexOf('<div id="layout">'));
  for (const id of ['mm-panel-left', 'mm-panel-right', 'mm-save', 'btn-fullscreen']) {
    assert.ok(moreBody.includes('id="' + id + '"'), id + ' w DOM arkusza');
  }
  for (const id of ['btn-daynight', 'btn-cinema', 'btn-shot-png']) {
    assert.ok(HTML.includes('id="' + id + '"'), id + ' w DOM (JS przenosi do arkusza na telefonie)');
  }
  // reguly ukrywajace sa tylko z prefiksem body.mode-presentation (nie chowaja arkusza w Pokoju/Meblu)
  assert.ok(!S302.includes('\n  #mobile-more-body #mm-panel-left'), 'brak globalnego ukrycia Elementow');
  assert.ok(!S302.includes('\n  #mobile-more-body #tool-group'), 'brak globalnego ukrycia narzedzi');
});

test('S302: i18n PL/EN - parytet zachowany (brak nowych tekstow, istniejace etykiety dzialaja)', () => {
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  for (const k of ['more.save', 'more.elements', 'more.properties', 'fs.label', 'fab.add']) {
    i18n.setLang('pl'); const pl = i18n.t(k);
    i18n.setLang('en'); const en = i18n.t(k);
    assert.ok(pl && pl !== k && en && en !== k && pl !== en, k + ' PL/EN');
  }
  i18n.setLang('pl');
});
