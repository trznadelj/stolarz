// S679: menu Plik — usunięte podmenu „Przykłady"; przycisk „Przykłady" w menu głównym od razu otwiera okno z przykładami
// (galeria overlay-rooms z pokojami demo + pokazami share i filtrami S612) i zamyka menu. Inne podmenu (np. Warsztat) bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const SHARE = read('public/js/app-share.js');
const DEMOS = read('public/js/app-demos.js');
const GALLERY = read('public/js/share-gallery.js');

test('S679 (1): podmenu Przykłady usunięte; przycisk w menu głównym otwiera galerię i zamyka menu', () => {
  const rootStart = HTML.indexOf('data-fm-view="root"');
  const root = HTML.slice(rootStart, rootStart + 6000);
  assert.match(root, /<button class="fm-group-btn" type="button" id="btn-examples-menu" data-icon="🏠" role="menuitem"><span data-i18n="menu\.root\.examples">Przykłady<\/span><\/button>/, 'root: przycisk #btn-examples-menu (bez data-fm-group, bez chevronu)');
  assert.ok(!root.includes('data-fm-group="examples"'), 'brak grupy podmenu dla examples');
  assert.ok(!HTML.includes('data-fm-view="examples"'), 'widok podmenu data-fm-view="examples" usunięty');
  for (const id of ['examples-menu-group', 'menu-examples-all', 'btn-demo-link', 'share-menu-section']) assert.ok(!HTML.includes('id="' + id + '"'), 'usunięty element #' + id);
  assert.ok(!HTML.includes('menu.share.title'), 'brak starej etykiety Prezentacje');
  // app.js: obsługa kliknięcia — closeFileMenu + otwarcie galerii (btn-room-presets / fallback overlay-rooms)
  assert.ok(APP.includes("if (gb.id === 'btn-examples-menu') { closeFileMenu(); const exB = $('btn-room-presets'); if (exB) exB.click(); else { const exOv = $('overlay-rooms'); if (exOv) exOv.classList.remove('hidden'); } return; }"), 'app.js: klik Przykłady zamyka menu i otwiera galerię');
  assert.ok(APP.includes("fmShowView(gb.dataset.fmGroup); return; }"), 'inne podmenu (np. Warsztat/AI) nadal działają przez fmShowView');
  assert.ok(APP.includes("const b = $('btn-room-presets');") || APP.includes("$('btn-room-presets')"), 'wyzwalacz galerii btn-room-presets istnieje');
  // galeria i filtry S612 + pokazy share (S675) bez zmian
  assert.ok(HTML.includes('id="overlay-rooms"') && HTML.includes('id="rooms-grid"') && HTML.includes('id="rooms-search"') && HTML.includes('id="rooms-tags"') && HTML.includes('id="rooms-empty"'), 'galeria z wyszukiwarką/tagami/pustym stanem');
  assert.ok(HTML.includes('id="btn-room-presets"') && !HTML.includes('id="ah-examples"'), 'S692: wejście do galerii w menu (legacy), bez kafla huba');
  assert.ok(DEMOS.includes("import { initShareGallery } from './share-gallery.js';") && GALLERY.includes('export async function initShareGallery(opts) {'), 'pokazy share w galerii nadal ładowane');
});

test('S679 (2): pokazy share — ukryte przyciski #btn-share-* w legacy-triggers (klikane z galerii); linki ?share= działają; i18n OK', () => {
  const legacy = HTML.slice(HTML.indexOf('id="legacy-triggers"'), HTML.indexOf('<div id="layout">'));
  assert.ok(legacy.includes('<div id="share-menu-group" class="hidden" aria-hidden="true"></div>'), 'ukryty kontener #share-menu-group w legacy-triggers');
  assert.ok(SHARE.includes("const group = ctx.$('share-menu-group');") && SHARE.includes("b.id = 'btn-share-' + m.id;"), 'app-share nadal buduje przyciski share (dla galerii)');
  assert.ok(SHARE.includes("b.onclick = () => { ctx.closeFileMenu(); openShare(m.id, { highQuality: true, history: true }); };"), 'klik pokazu otwiera share');
  assert.ok(SHARE.includes("if (ctx.$('btn-demo-link')) ctx.$('btn-demo-link').onclick"), 'stary handler btn-demo-link null-safe (element usunięty)');
  assert.ok(GALLERY.includes("const mb = ctx.$ ? ctx.$('btn-share-' + m.id) : null;") && GALLERY.includes('mb.click()'), 'karty galerii klikają #btn-share-<id>');
  assert.ok(SHARE.includes("const demoReq = ctx.parseDemoParams(location.search, ctx.ROOM_PRESETS);") && SHARE.includes("const shareId = ctx.parseShareId(location.search);"), 'deep-linki ?demo= i ?share= bez zmian');
  // i18n PL/EN + parytet
  assert.equal(i18n.tIn('menu.root.examples', 'pl'), 'Przykłady');
  assert.equal(i18n.tIn('menu.root.examples', 'en'), 'Examples');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
