// S736: Prezentacja — lewy panel ze światłem (Słońce/Godzina/Data/Lampki/Ujęcia) wraca na desktopie (panel statyczny) i telefonie (Więcej → Światło i ujęcia); nawigacja: Orbita/Chodzenie na górze, obracanie na dole.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as modePanels from '../../public/js/mode-panels.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = read('public/app.js');
const _s736a = CSS.indexOf('/* === S736:'); const _s736b = CSS.indexOf('/* === S740:', _s736a); const S736 = CSS.slice(_s736a, _s736b > 0 ? _s736b : undefined);

test('S736 (1): MODE_SECTIONS Prezentacja = światło/ujęcia; sekcje i kontrolki dnia/godziny/jasności są w lewym panelu', () => {
  assert.deepEqual(modePanels.visibleSections('presentation'), ['sec-sun', 'sec-lamps', 'sec-shots'], 'Prezentacja: Słońce, Lampki, Ujęcia');
  for (const id of ['sec-sun', 'sec-lamps', 'sec-shots']) assert.ok(HTML.includes('id="' + id + '"'), 'sekcja w DOM: ' + id);
  for (const id of ['sun-enabled', 'sun-hour', 'sun-month', 'sun-day', 'sun-north', 'lamp-brightness', 'ceiling-light-brightness', 'render-exposure']) {
    assert.ok(HTML.includes('id="' + id + '"'), 'kontrolka w DOM: ' + id);
  }
  // sekcje światła i lampek domyślnie rozwinięte (od razu widać suwaki godziny/jasności)
  assert.match(HTML, /<details class="side-sec" id="sec-sun" open>/);
  assert.match(HTML, /<details class="side-sec" id="sec-lamps" open>/);
  // wejście w Prezentację otwiera sekcje światła (applyWorkMode)
  assert.ok(APP.includes("if (mode === 'presentation') ['sec-sun', 'sec-lamps'].forEach((id) => { const sec = $(id); if (sec) sec.open = true; });"), 'applyWorkMode otwiera sekcje światła w Prezentacji');
  // inne tryby bez zmian
  assert.deepEqual(modePanels.visibleSections('construction'), ['sec-elements', 'sec-hardware'], 'Mebel bez zmian');
  assert.deepEqual(modePanels.visibleSections('plan'), ['sec-room', 'sec-shots'], 'Rzut bez zmian');
  assert.ok(modePanels.visibleSections('furniture').includes('sec-sun'), 'Pokój nadal ma światło');
});

test('S736 (2): desktop — lewy panel statyczny w Prezentacji (275 px + widok), z możliwością zwinięcia (hide-left)', () => {
  assert.ok(S736.length > 100, 'blok S736 w style.css');
  assert.match(S736, /@media \(min-width: 821px\) \{/);
  assert.match(S736, /body\[data-mode="presentation"\][^{]*#left \{[^}]*position:\s*static;[^}]*transform:\s*none;/, 'Prezentacja: #left statyczny (nie szuflada)');
  assert.match(S736, /body\[data-mode="presentation"\][^{]*#left\.open \{[^}]*transform:\s*none;/, 'stan .open nie przesuwa panelu');
  assert.match(S736, /body\[data-mode="presentation"\][^{]*#layout \{[^}]*grid-template-columns:\s*275px 1fr !important;/, 'układ: panel 275 px + widok');
  assert.match(S736, /body\[data-mode="presentation"\]\.hide-left[^{]*#left \{[^}]*display:\s*none;/, 'zwinięcie panelu (hide-left)');
  assert.match(S736, /body\[data-mode="presentation"\]\.hide-left[^{]*#layout \{[^}]*grid-template-columns:\s*1fr !important;/, 'zwinięty panel: widok na całość');
  assert.ok(!/body\[data-mode="(construction|plan|furniture)"\]/.test(S736), 'S736 nie rusza Mebla/Rzutu/Pokoju');
});

test('S736 (3): telefon — Więcej → „Światło i ujęcia” otwiera lewy panel z sekcjami światła (mm-pres-light)', () => {
  const mm = HTML.slice(HTML.indexOf('id="mobile-more-body"'), HTML.indexOf('id="add-hub"'));
  assert.match(mm, /id="mm-pres-light"[^>]*>[\s\S]{0,160}data-i18n="more\.presLight"/, 'przycisk Światło i ujęcia w arkuszu Więcej');
  assert.ok(APP.includes("if ($('mm-pres-light')) $('mm-pres-light').onclick = () => { closeMobileMore(); const lp = $('left'); if (lp) lp.scrollTop = 0; togglePanel('left'); };"), 'klik otwiera lewy panel');
  assert.match(CSS, /#mm-pres-light \{ display:\s*none !important; \}/, 'domyślnie ukryty poza Prezentacją');
  assert.match(CSS, /body\.mode-presentation #mobile-more-body > #mm-pres-light \{[^}]*display:\s*inline-flex !important;[^}]*grid-column:\s*1 \/ -1/, 'widoczny w Prezentacji na telefonie');
  assert.match(CSS, /body\.mode-presentation #mobile-more-body #mm-panel-left,/, 'kafle Elementy/Właściwości nadal ukryte w Prezentacji');
  i18n.setLang('pl');
  assert.equal(i18n.t('more.presLight'), 'Światło i ujęcia');
  i18n.setLang('en');
  assert.equal(i18n.t('more.presLight'), 'Light & shots');
  i18n.setLang('pl');
});

test('S736 (4): menu Nawigacja — tryb nawigacji (Orbita/Chodzenie) na górze, obracanie widoku na dole', () => {
  const navStart = HTML.indexOf('id="nav-menu"');
  const nav = HTML.slice(navStart, HTML.indexOf('id="view-rot-right"', navStart));
  const p = (id) => nav.indexOf('id="' + id + '"');
  for (const id of ['nav-orbit', 'nav-walk', 'nav-rot-left', 'nav-rot-right', 'nav-mode-sep']) assert.ok(p(id) >= 0, 'w menu Nawigacja: #' + id);
  assert.ok(p('nav-orbit') < p('nav-walk') && p('nav-walk') < p('nav-mode-sep'), 'Orbita/Chodzenie pierwsze (nad separatorem)');
  assert.ok(p('nav-mode-sep') < p('nav-rot-left') && p('nav-rot-left') < p('nav-rot-right'), 'obracanie widoku na dole (pod separatorem)');
  assert.ok(nav.indexOf('data-i18n="nav.mode"') > 0 && nav.indexOf('data-i18n="nav.mode"') < p('nav-orbit'), 'etykieta Tryb nawigacji nad Orbitą');
  assert.ok(nav.indexOf('data-i18n="nav.rotate"') > p('nav-mode-sep') && nav.indexOf('data-i18n="nav.rotate"') < p('nav-rot-left'), 'etykieta Obrót widoku pod separatorem');
  assert.match(nav, /id="nav-orbit"[^>]*nav-pres-only hidden/);
  assert.match(nav, /<hr class="file-sep nav-pres-only hidden" id="nav-mode-sep">/);
  assert.ok(APP.includes("bindViewRotateButton($('nav-rot-left'), -1);"), 'obrót w lewo działa');
  assert.ok(APP.includes("nm.querySelectorAll('[data-nav-mode]').forEach((b) => {"), 'Tryb nawigacji działa');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
