// S692: porządki kafli huba "+ Dodaj" w trybie POKÓJ — bez Przykładów/Pustego pokoju/Pomieszczenia/Kreatora;
// etykiety Mebel i Szafa przesuwna; przyciski docelowe zostają w DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as hub from '../../public/js/add-hub.js';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const HUBMARK = HTML.slice(HTML.indexOf('id="add-hub"'), HTML.indexOf('<div id="layout">'));

test('S692 (1): hub Pokój bez ah-examples, ah-empty, ah-room, ah-creator (HTML, ADD_HUB_TARGETS, CSS S690)', () => {
  for (const id of ['ah-examples', 'ah-empty', 'ah-room', 'ah-creator']) {
    assert.ok(!HUBMARK.includes('id="' + id + '"'), 'brak kafla w hubie: ' + id);
    assert.ok(!HTML.includes('id="' + id + '"'), 'brak id w całym HTML: ' + id);
    assert.ok(!hub.ADD_HUB_TARGETS.some((x) => x.id === id), 'brak w ADD_HUB_TARGETS: ' + id);
  }
  const ids = hub.ADD_HUB_TARGETS.map((x) => x.id);
  assert.deepEqual(ids, ['ah-template', 'ah-ai', 'ah-import', 'ah-closet', 'ah-wardrobe-wizard', 'ah-wardrobe-2d', 'ah-kitchen', 'ah-kitchen-resume'], 'pozostałe kafle huba');
  const targets = [...HUBMARK.matchAll(/data-ah-target="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(targets, ['btn-templates', 'btn-ai-furniture', 'file-import', 'btn-closet', 'btn-wardrobe-wizard', 'btn-wardrobe-2d', 'btn-kitchen', 'btn-kitchen-resume'], 'cele kafli = ADD_HUB_TARGETS');
  assert.deepEqual(hub.ADD_HUB_TARGETS.map((x) => x.target), targets);
  for (const id of ['ah-creator', 'ah-examples', 'ah-empty', 'ah-room']) assert.ok(!CSS.includes('#' + id), 'CSS bez martwej reguły: #' + id);
  assert.ok(CSS.includes('body[data-mode="construction"] #ah-template') && CSS.includes('body[data-mode="construction"] #ah-kitchen'), 'S690 nadal ukrywa kafle w Meblu');
});

test('S692 (2): przyciski docelowe zostają w DOM (btn-room-presets, btn-room-new, btn-quick-cabinet działają z menu/panelu)', () => {
  const demos = read('public/js/app-demos.js');
  for (const id of ['btn-room-presets', 'btn-room-new', 'btn-quick-cabinet', 'btn-ai-furniture', 'file-import', 'btn-closet', 'btn-wardrobe-wizard', 'btn-wardrobe-2d', 'btn-kitchen', 'btn-kitchen-resume', 'btn-templates']) {
    assert.ok(HTML.includes('id="' + id + '"') || demos.includes('id="' + id + '"'), 'przycisk docelowy istnieje: #' + id);
  }
  assert.ok(HTML.includes('id="btn-room-presets"'), 'galeria Przykłady przez menu (legacy) nadal działa');
});

test('S692 (3): etykiety — Szablon -> Mebel, Szafa 2D -> Szafa przesuwna; i18n PL/EN i parytet', () => {
  assert.equal(i18n.tIn('ah.template', 'pl'), 'Mebel');
  assert.equal(i18n.tIn('ah.template', 'en'), 'Furniture');
  assert.equal(i18n.tIn('tpl.creatorWardrobe', 'pl'), 'Szafa przesuwna');
  assert.equal(i18n.tIn('tpl.creatorWardrobe', 'en'), 'Sliding wardrobe');
  assert.ok(HUBMARK.includes('data-i18n="ah.template">Mebel</b>'), 'fallback PL w hubie: Mebel');
  assert.ok(HUBMARK.includes('data-i18n="tpl.creatorWardrobe">Szafa przesuwna</b>'), 'fallback PL w hubie: Szafa przesuwna');
  assert.ok(HUBMARK.includes('id="ah-template"') && HUBMARK.includes('id="ah-wardrobe-2d"'), 'kafle Mebel i Szafa przesuwna zostają');
  assert.equal(i18n.tIn('ah.templateSub', 'pl'), 'Gotowe meble');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
