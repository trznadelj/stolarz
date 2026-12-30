// S589: 3 uwagi z feedbacku (29.12 08:04–08:10)
// 1. walk-mode: layout 1fr (canvas na cala szerokosc — S581 schowal #left, a #layout mial 275px 1fr).
// 2. menu Przyklady: wyrazna pozycja „Wszystkie przyklady…” (#menu-examples-all) w grupie Przyklady (desktop i mobile).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = read('public/app.js');
const DEMOS = read('public/js/app-demos.js');
const S589 = CSS.slice(CSS.lastIndexOf('/* === S589:'));

i18n.setLang('pl');

test('S589 (1): walk-mode — #layout 1fr i #viewport-wrap na cala szerokosc (Prezentacja i Pokoj)', () => {
  assert.ok(S589.length > 200, 'blok S589 w style.css');
  for (const sel of ['body.walk-mode #layout', 'body.walk-mode.mode-presentation #layout', 'body.walk-mode.mode-plan #layout', 'body.walk-mode.hide-left #layout', 'body.walk-mode.hide-right #layout']) {
    assert.ok(S589.includes(sel), 'selektor ' + sel);
  }
  assert.match(S589, /body\.walk-mode #layout,[\s\S]{0,400}?grid-template-columns:\s*1fr !important;/, 'walk-mode: jedna kolumna 1fr');
  assert.match(S589, /body\.walk-mode #viewport-wrap \{[^}]*width:\s*100% !important;[^}]*grid-column:\s*1 \/ -1;/, 'viewport na cala szerokosc');
  // S581 nadal chowa panele w walk-mode (przyczyna): blok S581 przed S589
  assert.ok(CSS.indexOf('/* === S589:') > CSS.indexOf('/* === S581:'), 'S589 po S581');
  assert.match(CSS, /body\.walk-mode #left, body\.walk-mode #right, body\.walk-mode #fab-add/, 'S581: panele ukryte w chodzeniu');
});

test('S589/S679: „Przykłady” w menu ☰ to bezpośredni przycisk otwierający galerię (bez podmenu); hub bez zmian', () => {
  const rootStart = HTML.indexOf('data-fm-view="root"');
  const root = HTML.slice(rootStart, rootStart + 6000);
  assert.ok(root.includes('id="btn-examples-menu"'), 'przycisk Przykłady w menu głównym');
  assert.ok(root.includes('data-i18n="menu.root.examples"'), 'etykieta i18n');
  assert.ok(!root.includes('data-fm-group="examples"'), 'S679: bez grupy podmenu examples');
  assert.ok(!HTML.includes('data-fm-view="examples"') && !HTML.includes('id="examples-menu-group"') && !HTML.includes('id="menu-examples-all"'), 'S679: podmenu Przykłady usunięte');
  assert.ok(APP.includes("if (gb.id === 'btn-examples-menu') { closeFileMenu(); const exB = $('btn-room-presets'); if (exB) exB.click(); else { const exOv = $('overlay-rooms'); if (exOv) exOv.classList.remove('hidden'); } return; }"), 'klik Przykłady → galeria + zamknięcie menu');
  assert.ok(HTML.includes('id="btn-room-presets"'), 'wyzwalacz galerii zostaje');
  assert.ok(!HTML.includes('id="ah-examples"'), 'S692: kafel Przykłady usunięty z huba FAB (galeria przez menu burgera)');
  assert.equal(i18n.tIn('menu.root.examples', 'pl'), 'Przykłady');
  assert.equal(i18n.tIn('menu.root.examples', 'en'), 'Examples');
  assert.ok(i18n.tIn('menu.examples.all', 'pl') && i18n.tIn('menu.examples.all', 'en'));
  assert.match(S589, /#file-menu \.fm-example-all \.fm-example-ico/, 'CSS ikony pozycji');
});
