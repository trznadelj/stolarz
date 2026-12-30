// S612: filtry/tagi w Przykładach (galeria „Wszystkie przykłady…”) — pasek kategorii + wyszukiwarka (PL/EN, mobile 44 px).
// Ulubione/ostatnio używane szablonów (template-picker S227) zostają bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { ROOM_PRESETS } from '../../public/js/rooms-data.js';
import { ROOM_TAG_DEFS, normalizeRoomText, roomCardTags, matchRoomFilter, countByTag, visibleRoomTags, roomCountText, normalizeRoomFilterState } from '../../public/js/rooms-filter.js';
import { collectRoomItems, bindRoomsFilter } from '../../public/js/rooms-filter-ui.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const DEMOS = read('public/js/app-demos.js');
const UI = read('public/js/rooms-filter-ui.js');
const S612 = CSS.slice(CSS.lastIndexOf('/* === S612:'));

i18n.setLang('pl');

test('S612 (1): kategorie/tagi — definicje, normalizacja polskich znaków, przydział do przykladów', () => {
  const ids = ROOM_TAG_DEFS.map((d) => d.id);
  for (const id of ['all', 'kitchen', 'living', 'bedroom', 'bath', 'kids', 'teen', 'office', 'service', 'whole', 'niche']) {
    assert.ok(ids.includes(id), 'tag ' + id);
  }
  assert.equal(ids[0], 'all', 'Wszystkie pierwsze');
  for (const d of ROOM_TAG_DEFS) assert.ok(d.labelKey.startsWith('rooms.tag.'), 'klucz i18n: ' + d.id);
  assert.equal(normalizeRoomText('Łazienka z wanną'), 'lazienka z wanna');
  assert.equal(normalizeRoomText('Pokój nastolatka'), 'pokoj nastolatka');
  assert.equal(normalizeRoomText('Wnęka — szafa'), 'wneka — szafa');
  // przydzial tagow wg nazwy/sluga/grupy
  assert.deepEqual(roomCardTags({ name: 'Kuchnia' }), ['kitchen']);
  assert.deepEqual(roomCardTags({ name: 'Kuchnia z wyspą' }), ['kitchen']);
  assert.deepEqual(roomCardTags({ name: 'Biały minimalizm z wyspą', slug: 'kuchnia-ref-01' }), ['kitchen'], 'ref kitchen po slugu');
  assert.deepEqual(roomCardTags({ name: 'Mała kuchnia L', slug: 'kuchnia-ref-07' }), ['kitchen', 'niche'], 'ref-07 = mała kuchnia (wnęka)');
  assert.deepEqual(roomCardTags({ name: 'Salon boho' }), ['living']);
  assert.deepEqual(roomCardTags({ name: 'Sypialnia hotelowa' }), ['bedroom']);
  assert.deepEqual(roomCardTags({ name: 'Poddasze — szafa pod skos' }), ['bedroom', 'niche'], 'poddasze + wnęka pod skos');
  assert.deepEqual(roomCardTags({ name: 'Łazienka z wanną' }), ['bath']);
  assert.deepEqual(roomCardTags({ name: 'Pokój niemowlaka' }), ['kids']);
  assert.deepEqual(roomCardTags({ name: 'Pokój 5-latka' }), ['kids']);
  assert.deepEqual(roomCardTags({ name: 'Pokój nastolatka' }), ['kids', 'teen'], 'nastolatek: dzieci + osobny tag');
  assert.deepEqual(roomCardTags({ name: 'Biuro' }), ['office']);
  assert.deepEqual(roomCardTags({ name: 'Przedpokój' }), ['service']);
  assert.deepEqual(roomCardTags({ name: 'Pralnia' }), ['service']);
  assert.deepEqual(roomCardTags({ name: 'Garaż' }), ['service']);
  assert.deepEqual(roomCardTags({ name: 'Mieszkanie w bloku', slug: 'mieszkanie' }), ['whole']);
  assert.deepEqual(roomCardTags({ name: 'Parter — dom', slug: 'parter' }), ['whole']);
  assert.deepEqual(roomCardTags({ name: 'Nowe pomieszczenie', slug: 'nowe' }), [], 'nowe pomieszczenie tylko w Wszystkie/szukaj');
  // kazdy preset z ROOM_PRESETS ma co najmniej 1 tag (poza Wszystkie)
  for (const p of ROOM_PRESETS) assert.ok(roomCardTags({ name: p.name }).length > 0, p.name + ': ma tag');
});

test('S612 (2): wyszukiwarka i tagi — dopasowanie, liczniki, widoczne tagi, stan filtra', () => {
  const items = [
    { tags: ['kitchen'], text: 'Kuchnia z wyspą 5.4 × 4.4 m' },
    { tags: ['kitchen'], text: 'Mała kuchnia L 2.6 × 3.2 m' },
    { tags: ['bath'], text: 'Łazienka z wanną 3.6 × 4.2 m' },
    { tags: ['kids', 'teen'], text: 'Pokój nastolatka 3.6 × 3.2 m' }
  ];
  assert.equal(matchRoomFilter(items[0], { tag: 'all', query: '' }), true);
  assert.equal(matchRoomFilter(items[0], { tag: 'kitchen' }), true);
  assert.equal(matchRoomFilter(items[2], { tag: 'kitchen' }), false);
  // bez polskich znakow / wielkosci liter
  assert.equal(matchRoomFilter(items[2], { tag: 'all', query: 'lazienka' }), true, 'lazienka = Łazienka');
  assert.equal(matchRoomFilter(items[3], { tag: 'all', query: 'POKOJ NASTOLATKA' }), true);
  assert.equal(matchRoomFilter(items[0], { tag: 'all', query: 'wyspa' }), true);
  assert.equal(matchRoomFilter(items[0], { tag: 'all', query: 'kuchnia wyspa' }), true, 'wszystkie slowa zapytania');
  assert.equal(matchRoomFilter(items[0], { tag: 'all', query: 'lazienka' }), false);
  assert.equal(matchRoomFilter(items[0], { tag: 'kitchen', query: 'wyspa' }), true, 'tag + szukajka razem');
  assert.equal(matchRoomFilter(items[3], { tag: 'teen', query: 'nastol' }), true);
  assert.equal(matchRoomFilter(items[3], { tag: 'kitchen', query: 'nastol' }), false);
  // liczniki i widoczne tagi
  const c = countByTag(items);
  assert.equal(c.all, 4); assert.equal(c.kitchen, 2); assert.equal(c.bath, 1); assert.equal(c.kids, 1); assert.equal(c.teen, 1);
  assert.equal(c.whole, 0);
  const vis = visibleRoomTags(c).map((d) => d.id);
  assert.ok(vis.includes('all') && vis.includes('kitchen') && vis.includes('teen'), 'tagi z przykladami widoczne');
  assert.ok(!vis.includes('whole'), 'pusty tag ukryty');
  assert.equal(visibleRoomTags({ all: 0 }).map((d) => d.id).join(','), 'all', 'Wszystkie zawsze');
  assert.equal(roomCountText(2, 4, i18n.t), 'Pokazano 2 z 4 przykładów');
  assert.equal(roomCountText(0, 4, (k) => i18n.tIn(k, 'en')), 'Showing 0 of 4 examples');
  // normalizacja stanu
  assert.deepEqual(normalizeRoomFilterState({ tag: 'kitchen', query: ' x ' }), { tag: 'kitchen', query: ' x ' });
  assert.deepEqual(normalizeRoomFilterState({ tag: 'nie-ma', query: null }), { tag: 'all', query: '' });
});

test('S612 (3): UI — pasek tagów + wyszukiwarka w #overlay-rooms, podpięte po zbudowaniu galerii', () => {
  const ov = HTML.slice(HTML.indexOf('id="overlay-rooms"'), HTML.indexOf('id="overlay-room-new"'));
  assert.ok(ov.includes('id="rooms-filter"'), 'kontener filtrów w overlay-rooms');
  assert.ok(ov.includes('id="rooms-search"'), 'pole wyszukiwania');
  assert.ok(ov.includes('data-i18n-ph="rooms.searchPh"'), 'placeholder i18n');
  assert.ok(ov.includes('id="rooms-search-clear"'), 'przycisk czyszczenia szukajki');
  assert.ok(ov.includes('id="rooms-tags"'), 'pasek tagów');
  assert.ok(ov.includes('id="rooms-count"'), 'licznik wyników');
  assert.ok(ov.includes('id="rooms-empty"') && ov.includes('id="rooms-filter-reset"'), 'pusty stan + reset filtrów');
  assert.ok(ov.indexOf('id="rooms-filter"') < ov.indexOf('id="rooms-grid"'), 'filtry nad siatką');
  // podpiecie w app-demos (bez dodawania linii do readAppSrc — limit 5400)
  assert.ok(DEMOS.includes("import * as roomsFilterUi from './rooms-filter-ui.js';"), 'app-demos importuje rooms-filter-ui');
  assert.ok(DEMOS.includes('bindRoomsHoverPreview(ctx); try { roomsFilterUi.bindRoomsFilter(ctx); } catch (e) {}'), 'bindRoomsFilter po zbudowaniu kart');
  assert.ok(/bindRoomsFilter\(ctx\); \/\/ S454/.test(DEMOS) || DEMOS.includes('bindRoomsFilter(ctx)'), 'wywolanie w bindDemos');
  // UI: buduje przyciski z definicji, deleguje klik, czysci, zlicza, chowa puste grupy
  assert.ok(UI.includes('visibleRoomTags(counts).forEach((def) => {'), 'tagi z licznikami');
  assert.ok(UI.includes("b.dataset.tag = def.id;"), 'data-tag na przycisku');
  assert.ok(UI.includes('state.tag = def.id; apply();'), 'klik tagu ustawia filtr');
  assert.ok(UI.includes("input.addEventListener('input', () => { state.query = input.value || ''; applyRoomsFilter(doc); });"), 'szukajka na input');
  assert.ok(UI.includes("it.el.classList.toggle('filtered-out', !ok);"), 'ukrywanie kart');
  assert.ok(UI.includes("sec.classList.toggle('filtered-out', !any);"), 'ukrywanie pustych grup');
  assert.ok(UI.includes("countEl.textContent = roomCountText(shown, items.length, i18nT);"), 'licznik „Pokazano X z Y”');
  assert.ok(UI.includes("emptyEl.classList.toggle('hidden', shown > 0);"), 'pusty stan');
  assert.ok(UI.includes("if (e && e.key === 'Escape' && (input.value || ''))"), 'Esc czysci szukajke');
  assert.ok(UI.includes("const resetBtn = doc.getElementById('rooms-filter-reset');"), 'reset filtrów');
  assert.ok(UI.includes("const tags = roomCardTags({ name, slug, groupId, subtitle, id });"), 'tagi z DOM karty');
  // brak DOM → bezpieczny null
  assert.equal(bindRoomsFilter({ document: null }), null);
  assert.deepEqual(collectRoomItems(null), []);
});

test('S612 (4): CSS — tagi zawijają się, 44 px na telefonie, ukrywanie kart/grup; ulubione/ostatnio używane bez zmian', () => {
  assert.ok(S612.length > 200, 'blok S612 w style.css');
  assert.match(S612, /\.rooms-tags \{[^}]*display:\s*flex;[^}]*flex-wrap:\s*wrap;/, 'tagi zawijaja sie');
  assert.match(S612, /\.rooms-tag \{[^}]*min-height:\s*34px;/, 'desktop: tagi 34 px');
  assert.match(S612, /#rooms-grid \.room-card\.filtered-out, #rooms-grid \.rooms-group\.filtered-out/, 'ukrywanie przefiltrowanych');
  const mob = S612.slice(S612.indexOf('@media (max-width: 820px)'));
  assert.match(mob, /#rooms-search \{[^}]*min-height:\s*var\(--tap\);/, 'telefon: pole szukajki 44 px');
  assert.match(mob, /\.rooms-tag \{[^}]*min-height:\s*var\(--tap\);/, 'telefon: tagi 44 px');
  assert.match(mob, /\.rfs-clear \{[^}]*min-width:\s*var\(--tap\);/, 'telefon: X 44 px');
  assert.match(S612, /\.rooms-empty\.hidden \{ display:\s*none !important; \}/, 'pusty stan ukrywany');
  // ulubione/ostatnio używane szablonów (template-picker S227) nadal istnieją i nie są ruszane
  const TP = read('public/js/template-picker.js');
  for (const k of ["FAVORITES_KEY = 'stolarz_tpl_favorites'", "RECENTS_KEY = 'stolarz_tpl_recents'", 'export function loadFavorites', 'export function loadRecents', 'export function recordRecent', 'export function toggleFavorite']) {
    assert.ok(TP.includes(k), 'template-picker bez zmian: ' + k);
  }
  assert.ok(HTML.includes('id="tpl-fav"') || HTML.includes('tpl-favorite') || read('public/js/template-picker.js').includes('favorites'), 'sekcje ulubionych szablonów zachowane');
});

test('S612 (5): i18n PL/EN tagów i filtrów + parytet; limity plików', () => {
  const keys = ['rooms.filterLabel', 'rooms.searchPh', 'rooms.searchLabel', 'rooms.clear', 'rooms.tagsLabel', 'rooms.empty', 'rooms.reset', 'rooms.count'];
  ROOM_TAG_DEFS.forEach((d) => keys.push(d.labelKey));
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
    assert.notEqual(pl, en, k + ' PL != EN');
  }
  const tagPl = ROOM_TAG_DEFS.filter((d) => d.id !== 'all').map((d) => i18n.tIn(d.labelKey, 'pl'));
  for (const lbl of ['Kuchnie', 'Salony', 'Sypialnie', 'Łazienki', 'Biuro', 'Mieszkanie', 'Pokój nastolatka', 'Wnęki']) {
    assert.ok(tagPl.includes(lbl), 'polska etykieta tagu: ' + lbl);
  }
  assert.match(i18n.tIn('rooms.count', 'pl'), /\{n\}.*\{total\}/);
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  assert.ok(readAppSrc().split('\n').length < 5400, 'app.js (readAppSrc) < 5400');
});
