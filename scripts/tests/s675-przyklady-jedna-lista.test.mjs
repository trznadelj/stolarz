// S675/S679: jedno wejście „Przykłady" w menu Plik — bez podmenu: klik od razu otwiera galerię (pokoje demo + pokazy share z fotkami);
// pokazy share montowane do ukrytego #share-menu-group (przyciski dla galerii), karty w galerii z tagiem „pokaz”; filtry S612.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { roomCardTags, matchRoomFilter, countByTag } from '../../public/js/rooms-filter.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const SHARE = read('public/js/app-share.js');
const DEMOS = read('public/js/app-demos.js');
const GALLERY = read('public/js/share-gallery.js');
const CSS = read('public/style.css');
const I18N = read('public/js/i18n.js');
const S675 = CSS.slice(CSS.indexOf('/* === S675:'));

test('S675/S679 (1): menu Plik → Przykłady — jeden przycisk bez podmenu; klik od razu otwiera galerię (pokazy share + pokoje demo)', () => {
  assert.ok(HTML.includes('id="btn-examples-menu"'), 'przycisk Przykłady w menu Plik (root)');
  const rootStart = HTML.indexOf('data-fm-view="root"');
  const rootBtn = HTML.slice(rootStart, rootStart + 6000);
  assert.match(rootBtn, /<button class="fm-group-btn" type="button" id="btn-examples-menu" data-icon="🏠" role="menuitem"><span data-i18n="menu\.root\.examples">Przykłady<\/span><\/button>/, 'Przykłady = zwykły przycisk (bez data-fm-group / chevronu)');
  assert.ok(!rootBtn.includes('data-fm-group="examples"'), 'brak grupy podmenu examples');
  assert.ok(!HTML.includes('data-fm-view="examples"'), 'S679: podmenu examples usunięte z DOM');
  for (const id of ['examples-menu-group', 'menu-examples-all', 'btn-demo-link']) assert.ok(!HTML.includes('id="' + id + '"'), 'usunięty nieużywany element #' + id);
  assert.ok(!HTML.includes('menu.share.title') && !HTML.includes('id="share-menu-section"'), 'brak osobnej etykiety/grupy Prezentacje');
  // app.js: klik Przykłady zamyka menu i otwiera galerię (btn-room-presets / overlay-rooms)
  assert.ok(APP.includes("if (gb.id === 'btn-examples-menu') { closeFileMenu(); const exB = $('btn-room-presets'); if (exB) exB.click(); else { const exOv = $('overlay-rooms'); if (exOv) exOv.classList.remove('hidden'); } return; }"), 'app.js: Przykłady → galeria + closeFileMenu');
  assert.ok(APP.includes("fmShowView(gb.dataset.fmGroup); return; }"), 'inne grupy (np. Warsztat) nadal rozwijają podmenu');
  // galeria + filtry S612 + pokoje demo
  assert.ok(HTML.includes('id="overlay-rooms"') && HTML.includes('id="rooms-grid"') && HTML.includes('id="rooms-search"') && HTML.includes('id="rooms-tags"'), 'galeria z filtrami S612');
  assert.ok(HTML.includes('id="btn-room-presets"') && !HTML.includes('id="ah-examples"'), 'S692: wyzwalacz galerii w menu (legacy); bez kafla huba');
  // i18n
  assert.ok(!I18N.includes("'menu.share.title'"), 'klucz menu.share.title usunięty');
  assert.equal(i18n.tIn('menu.root.examples', 'pl'), 'Przykłady');
  assert.equal(i18n.tIn('menu.root.examples', 'en'), 'Examples');
  assert.equal(i18n.tIn('menu.examples.shareTitle', 'pl'), 'Pokazy');
  assert.equal(i18n.tIn('menu.examples.shareTitle', 'en'), 'Shows');
  assert.equal(i18n.tIn('menu.examples.shareTag', 'pl'), 'pokaz');
  assert.equal(i18n.tIn('menu.examples.shareTag', 'en'), 'show');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S675 (2): pokazy share — ukryty kontener przycisków (dla galerii) z tagiem „pokaz”; linki/otwieranie działają', () => {
  const legacy = HTML.slice(HTML.indexOf('id="legacy-triggers"'), HTML.indexOf('<div id="layout">'));
  assert.ok(legacy.includes('<div id="share-menu-group" class="hidden" aria-hidden="true"></div>'), 'S679: ukryty #share-menu-group w legacy-triggers (przyciski #btn-share-* dla galerii)');
  assert.ok(!SHARE.includes('share-menu-section'), 'app-share bez starej sekcji Prezentacje');
  assert.ok(SHARE.includes("const group = ctx.$('share-menu-group');"), 'app-share buduje przyciski share do share-menu-group');
  assert.ok(SHARE.includes("tag.className = 'fm-tag'; tag.textContent = ctx.i18n.t('menu.examples.shareTag'); title.appendChild(tag);"), 'mały tag „pokaz” przy tytule pokazu');
  assert.ok(SHARE.includes("b.onclick = () => { ctx.closeFileMenu(); openShare(m.id, { highQuality: true, history: true }); };"), 'klik pokazu otwiera share (read-only) jak dotąd');
  assert.ok(SHARE.includes("b.id = 'btn-share-' + m.id;") && SHARE.includes('fm-example fm-share-item'), 'idki/klasy pokazów zachowane');
  assert.ok(SHARE.includes('window.__shareMenu = items.map'), 'diagnostyka __shareMenu bez zmian');
  assert.ok(SHARE.includes("img.src = (m.photos.length && ctx.shareAssetUrl(m.id, m.photos[0])) || 'icons/app-192.png';"), 'fotki pokazów');
  assert.ok(CSS.includes('.fm-share-list') && S675.includes('#file-menu .fm-tag'), 'styl tagu w menu (historyczny) zachowany');
});

test('S675 (3): galeria „Przykłady” — pokoje demo + pokazy share z fotkami i tagiem; filtry/tagi S612 działają', () => {
  assert.ok(DEMOS.includes("if (ctx.$('menu-examples-all')) ctx.$('menu-examples-all').onclick = () => { const b0 = ctx.$('btn-room-presets'); if (b0) b0.click();"), 'stary guard menu-examples-all bezpieczny (element usunięty)');
  assert.ok(DEMOS.includes("import { initShareGallery } from './share-gallery.js';") && DEMOS.includes('initShareGallery({ ctx, roomsFilterUi })'), 'app-demos uruchamia galerię pokazów (moduł poza limitem readAppSrc)');
  assert.ok(GALLERY.includes("import { parseShareManifest, shareManifestUrl, shareAssetUrl } from './share-manifest.js';"), 'share-gallery importuje manifesty share');
  assert.ok(GALLERY.includes('export async function initShareGallery(opts) {'), 'ładowanie kart pokazów do galerii (share-gallery.js)');
  assert.ok(GALLERY.includes("export const SHARE_GALLERY_IDS = ['kuchnia', 'biuro', 'kuchnia-z-wyspa'];"), 'te same 3 pokazy share');
  assert.ok(GALLERY.includes("sec.className = 'rooms-group'; sec.dataset.roomGroup = 'share';"), 'grupa Pokazy w galerii (rooms-group)');
  assert.ok(GALLERY.includes("hh.textContent = ctx.i18n.t('menu.examples.shareTitle');"), 'nagłówek grupy „Pokazy”');
  assert.ok(GALLERY.includes("b.className = 'tpl-card room-card fm-share-card';") && GALLERY.includes("b.id = 'room-share-' + m.id;"), 'karta galerii = room-card (S612 ją widzi)');
  assert.ok(GALLERY.includes("img.className = 'room-thumb room-thumb--render';") && GALLERY.includes('shareAssetUrl(m.id, m.photos[0])'), 'fotka pokazu z shareAssetUrl');
  assert.ok(GALLERY.includes("tag.className = 'room-render-badge fm-share-tag'; tag.textContent = tagTxt;"), 'tag „pokaz” na karcie galerii');
  assert.ok(GALLERY.includes("const mb = ctx.$ ? ctx.$('btn-share-' + m.id) : null;") && GALLERY.includes('mb.click()'), 'klik karty otwiera pokaz share (przycisk z ukrytego kontenera)');
  assert.ok(GALLERY.includes('grid.appendChild(sec);') && GALLERY.includes('grid.__roomsFilter = null;') && GALLERY.includes('o.roomsFilterUi.bindRoomsFilter(ctx)'), 'po dodaniu pokazów filtry S612 są przebudowywane');
  const shareCards = [
    { name: 'Kuchnia nowoczesna', slug: 'kuchnia', subtitle: 'Prezentacja', id: 'room-share-kuchnia' },
    { name: 'Biuro', slug: 'biuro', subtitle: 'Prezentacja', id: 'room-share-biuro' },
    { name: 'Kuchnia z wyspą', slug: 'kuchnia-z-wyspa', subtitle: 'Prezentacja', id: 'room-share-kuchnia-z-wyspa' }
  ].map((c) => { const tags = roomCardTags(c); return { tags, text: [c.name, c.slug, c.subtitle, c.id].join(' '), name: c.name }; });
  assert.ok(shareCards[0].tags.includes('kitchen') && shareCards[1].tags.includes('office') && shareCards[2].tags.includes('kitchen'), 'tagi S612 rozpoznają pokazy');
  const counts = countByTag(shareCards);
  assert.equal(counts.kitchen, 2); assert.equal(counts.office, 1); assert.equal(counts.all, 3);
  assert.equal(shareCards.filter((it) => matchRoomFilter(it, { tag: 'kitchen' })).length, 2, 'filtr Kuchnie obejmuje pokazy');
  assert.equal(shareCards.filter((it) => matchRoomFilter(it, { tag: 'all', query: 'biuro' })).length, 1, 'wyszukiwarka znajduje pokaz Biuro');
  assert.equal(shareCards.filter((it) => matchRoomFilter(it, { tag: 'all', query: 'prezentacja' })).length, 3, 'szukanie po opisie „Prezentacja”');
  assert.ok(SHARE.includes('buildShareMenu();') && DEMOS.includes('bindRoomsHoverPreview(ctx); try { roomsFilterUi.bindRoomsFilter(ctx); } catch (e) {}'), 'stare wiązania S454/S612 zachowane');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
