// S260: (A) przykłady pogrupowane w kategorie w oknie "Wszystkie przykłady…"; (B) wyraźny przycisk Cofnij po lewej.
// Test statyczny: moduł room-groups + HTML/CSS/JS + i18n; brak przeglądarki (szybki).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { ROOM_PRESETS } from '../../public/js/rooms-data.js';
import { ROOM_GROUPS, SPECIAL_ROOM_GROUPS, presetGroupId, groupForExtra, groupRoomPresets } from '../../public/js/room-groups.js';
import { TV_EXAMPLES } from '../../public/js/tv-mode.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = read('public/app.js');

const s260Start = CSS.indexOf('S260:');
const S260 = s260Start >= 0 ? CSS.slice(s260Start) : '';

test('S260/A: kazdy preset trafia dokladnie do jednej grupy (bez zgubionych i duplikatow)', () => {
  const groups = groupRoomPresets(ROOM_PRESETS);
  const seen = [];
  for (const g of groups) for (const it of g.items) seen.push(it.index);
  assert.equal(seen.length, ROOM_PRESETS.length, 'liczba przypisanych presetow = ROOM_PRESETS.length');
  assert.equal(new Set(seen).size, ROOM_PRESETS.length, 'kazdy preset tylko raz');
  for (let i = 0; i < ROOM_PRESETS.length; i++) assert.ok(seen.includes(i), 'preset ' + i + ' (' + ROOM_PRESETS[i].name + ') przypisany');
  assert.ok(!groups.some((g) => g.id === 'other' && g.items.length), 'brak nieprzypisanych presetow (grupa Inne pusta)');
});

test('S260/A: grupy w sensownej kolejnosci z naglowkami i przykladami', () => {
  const groups = groupRoomPresets(ROOM_PRESETS);
  assert.deepEqual(groups.map((g) => g.id), ['kitchen', 'living', 'bedroom', 'kids', 'bath', 'utility', 'whole'], 'kolejnosc sekcji');
  const names = Object.fromEntries(groups.map((g) => [g.id, g.items.map((i) => i.name)]));
  assert.deepEqual(names.kitchen, ['Kuchnia', 'Kuchnia z wyspą']);
  assert.deepEqual(names.living, ['Salon', 'Salon — wariant 2', 'Salon boho']);
  assert.deepEqual(names.bedroom, ['Sypialnia', 'Sypialnia hotelowa', 'Poddasze', 'Poddasze — szafa pod skos']);
  assert.deepEqual(names.kids, ['Pokój niemowlaka', 'Pokój 5-latka', 'Pokój nastolatka']);
  assert.deepEqual(names.bath, ['Łazienka', 'Łazienka z wanną']);
  assert.deepEqual(names.utility, ['Biuro', 'Przedpokój', 'Garaż', 'Pralnia']);
  assert.deepEqual(names.whole, [], 'grupa Całe wnętrza czeka na karty specjalne (Parter/Mieszkanie)');
  // naglowki sekcji istnieja w i18n
  for (const g of ROOM_GROUPS) {
    assert.ok(g.titleKey.startsWith('rooms.group.'), 'klucz i18n dla ' + g.id);
    i18n.setLang('pl'); const pl = i18n.t(g.titleKey);
    i18n.setLang('en'); const en = i18n.t(g.titleKey);
    assert.ok(pl && pl !== g.titleKey, g.titleKey + ' PL');
    assert.ok(en && en !== g.titleKey, g.titleKey + ' EN');
  }
  i18n.setLang('pl');
  assert.equal(i18n.t('rooms.group.kitchen'), 'Kuchnie');
  assert.equal(i18n.t('rooms.group.kids'), 'Pokoje dziecięce');
  assert.equal(i18n.t('rooms.group.whole'), 'Całe wnętrza');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S260/A: karty specjalne (kuchnia U, szawlowa, parter, mieszkanie) maja przypisane grupy', () => {
  assert.equal(groupForExtra('kuchnia-u'), 'kitchen');
  assert.equal(groupForExtra('kuchnia-szawlowa'), 'kitchen');
  assert.equal(groupForExtra('parter'), 'whole');
  assert.equal(groupForExtra('mieszkanie'), 'whole');
  assert.equal(groupForExtra('nieznana'), 'other');
  // kazdy klucz z mapy istnieje w app.js jako karta specjalna
  for (const key of Object.keys(SPECIAL_ROOM_GROUPS)) assert.ok(APP.includes("'" + key + "'"), 'app.js mapuje ' + key);
});

test('S260/A: app.js buduje sekcje z naglowkami h3 i siatka kafli, karty specjalne dodaje do grup', () => {
  assert.ok(APP.includes("import { groupRoomPresets, groupForExtra } from './js/room-groups.js'"), 'import modulu grup');
  assert.ok(APP.includes("const roomGroups = groupRoomPresets(ROOM_PRESETS);"), 'uzywa groupRoomPresets');
  assert.ok(APP.includes('roomGroups.map((g) => ') && APP.includes('<section class="rooms-group" data-room-group="'), 'sekcja grupy');
  assert.ok(APP.includes('<h3 class="rooms-group-title" data-i18n="') && APP.includes('+ i18n.t(g.titleKey) +'), 'naglowek h3 z i18n');
  assert.ok(APP.includes('<div class="rooms-group-grid" data-rooms-group="'), 'siatka w grupie');
  assert.ok(APP.includes("appendToRoomGroup(groupForExtra('parter'), parterBtn);"));
  assert.ok(APP.includes("appendToRoomGroup(groupForExtra('mieszkanie'), mieszkanieBtn);"));
  assert.ok(APP.includes("appendToRoomGroup(groupForExtra('kuchnia-u'), kuchniaUBtn);"));
  assert.ok(APP.includes("appendToRoomGroup(groupForExtra('kuchnia-szawlowa'), kuchniaSzawlowaBtn);"));
  assert.ok(!/rp\.appendChild\((parterBtn|mieszkanieBtn|kuchniaUBtn|kuchniaSzawlowaBtn)\)/.test(APP), 'karty specjalne nie sa juz plasko na koncu listy');
  assert.ok(HTML.includes('id="rooms-grid"'), 'kontener przykladow w HTML');
  // klikniecie karty nadal laduje preset (data-room = indeks w ROOM_PRESETS)
  assert.ok(APP.includes("const p = ROOM_PRESETS[Number(b.dataset.room)];"), 'karty data-room dzialaja jak wczesniej');
});

test('S260/A: TV i menu Plik->Przyklady korzystaja z wlasnych list — pokrywaja sie z presetami', () => {
  // TV: krotka lista TV_EXAMPLES (8 pozycji) — kazda nazwa istnieje w ROOM_PRESETS
  const presetNames = ROOM_PRESETS.map((p) => p.name);
  const extraNames = ['Kuchnia w U (3 ściany)', 'Kuchnia szałwiowa (U)', 'Parter — dom', 'Mieszkanie w bloku'];
  for (const ex of TV_EXAMPLES) assert.ok(presetNames.includes(ex.name) || extraNames.includes(ex.name), 'TV example w liscie przykladow: ' + ex.name);
  assert.equal(TV_EXAMPLES.length, 8, 'TV_EXAMPLES: 8 przykladow');
  assert.ok(APP.includes('examples: tvMode.TV_EXAMPLES'), 'TV dostaje TV_EXAMPLES');
  // menu hamburgera: podzbior ROOM_PRESETS (te same nazwy co w overlay-rooms)
  assert.ok(APP.includes('[0, 8, 1, 2, 4, 9, 10].forEach((i) => {'), 'menu Przyklady uzywa indeksow ROOM_PRESETS');
});

test('S260/A: CSS grup — sekcje, naglowki, siatka 2 kolumn na telefonie', () => {
  assert.match(S260, /#rooms-grid \{ display: block; \}/);
  assert.match(S260, /#rooms-grid \.rooms-group-title \{[^}]*font-weight: 800;[^}]*text-transform: uppercase;[^}]*color: var\(--accent\)/);
  assert.match(S260, /#rooms-grid \.rooms-group-grid \{ display: grid; grid-template-columns: repeat\(auto-fill, minmax\(200px, 1fr\)\); gap: 10px; \}/);
  assert.match(S260, /#rooms-grid \.rooms-new-row, #rooms-grid \.rooms-group-grid \{ grid-template-columns: repeat\(2, 1fr\); gap: 8px; \}/, '2 kolumny na telefonie');
  assert.match(S260, /#rooms-grid \.rooms-group \{ margin-top: 14px; \}/, 'male odstepy grup na telefonie');
});

test('S260/B: Cofnij/Ponow po lewej na telefonie (order 1, przed Widokiem/renderem)', () => {
  assert.match(S260, /#topbar > #undo-group \{ order: 1; flex: none; margin-left: 0 !important; gap: 4px !important; \}/, 'order 1 z wystarczajaca specyficznoscia (nad #topbar > .tb-group)');
  // kolejnosci z S245/S254 pozostaja bez zmian (testy tych blokow nadal przechodza)
  assert.ok(CSS.includes('#view-wrap { order: 20; flex: none; margin-left: auto; }'));
  assert.ok(CSS.includes('#undo-group { order: 30; flex: none; gap: 4px !important; }'));
  assert.ok(CSS.includes('#topbar #render-wrap { display: block !important; order: 21; flex: none; position: relative; }'));
  assert.ok(APP.includes("'undo-group'"), 'undo-group nadal w listach widocznosci trybow');
  // na telefonie w pasku pierwszy rzad: hamburger (-1), Cofnij (1), nazwa (2), Widok (20), render (21), Wiecej (40)
  const ham = Number((CSS.match(/#topbar > \.file-menu \{ order: (-?\d+);/) || [])[1]);
  assert.ok(ham < 1, 'hamburger przed cofaniem');
  assert.ok(1 < 20 && 1 < 21 && 1 < 40, 'cofanie przed widokiem/renderem/wiecej');
});

test('S260/B: wyrazny styl Cofnij — kontrast, duza ikona, >=44 px, czytelny disabled', () => {
  assert.match(S260, /#undo-group button \{[^}]*min-width: 46px; height: 44px;[^}]*font-weight: 700;/);
  assert.match(S260, /#undo-group \.tb-ico \{ font-size: 21px;/, 'wieksza ikona');
  assert.match(S260, /#undo-group #btn-undo:not\(:disabled\) \{ color: #1e1f24; background: var\(--accent\); border-color: var\(--accent\);/, 'aktywny Cofnij w kolorze akcentu');
  assert.match(S260, /#undo-group #btn-redo:not\(:disabled\) \{ color: var\(--accent\); border-color: var\(--accent\);/);
  assert.match(S260, /#undo-group button:disabled \{ opacity: \.38; cursor: default; color: var\(--muted\);/);
  assert.match(S260, /#undo-group button \{ width: var\(--tap\) !important; height: var\(--tap\) !important;/, 'tap >= 44 px na telefonie');
  const tap = Number((CSS.match(/--tap:\s*(\d+)px/) || [])[1]);
  assert.ok(tap >= 44, '--tap >= 44');
  // HTML: ikony strzalek i przyciski pozostaja
  const undoHtml = HTML.slice(HTML.indexOf('id="undo-group"'), HTML.indexOf('id="tool-group"'));
  assert.ok(undoHtml.includes('id="btn-undo"') && undoHtml.includes('↶'), 'Cofnij z ikona ↶');
  assert.ok(undoHtml.includes('id="btn-redo"') && undoHtml.includes('↷'), 'Ponow z ikona ↷');
  assert.ok(undoHtml.includes('data-i18n="btn.undoText"'), 'etykieta tlumaczona');
  // widoczny w mobile (brak reguly ukrywajacej w trybie Pokoj/Mebel/Rzut); ukryty tylko w Prezentacji/readonly
  assert.ok(!/#topbar #undo-group[^{]*\{[^}]*display:\s*none/.test(CSS), 'Cofnij nie jest ukryty w pasku mobilnym');
  assert.match(CSS, /body\.mode-presentation #undo-group \{ display: none !important; \}/, 'Prezentacja bez cofania (S247b)');
});
