// S192: poprawki UI z feedbacku użytkownika + P0/P1 z audytu ergonomii.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as modePanels from '../../public/js/mode-panels.js';
import * as i18n from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const CSS = read('public/style.css');
const PROPS = read('public/js/props.js');
const KITCHEN = read('public/js/kitchen.js');
const PLAN_UI = read('public/js/plan-ui.js');
const PLAN_RENDER = read('public/js/plan-render.js');
const FLOAT = read('public/js/float-menu.js');

test('S192 A: Narzędzie w Meblu jako jedno rozwijane menu (ikona+aktywny tryb, pozycje ze skrótami)', () => {
  assert.match(HTML, /id="tool-btn"[^>]*aria-haspopup="true"/, 'przycisk Narzędzie z dropdownem');
  const i = HTML.indexOf('id="tool-menu"');
  const menu = HTML.slice(i, HTML.indexOf('id="axis-menu"'));
  for (const id of ['tool-move', 'tool-resize', 'tool-pencil', 'tool-measure']) {
    assert.ok(menu.includes('id="' + id + '"'), id + ' w menu Narzędzie');
    assert.equal(HTML.split('id="' + id + '"').length - 1, 1, id + ': jeden przycisk');
  }
  assert.match(menu, /data-i18n="tool.desc.move"/, 'opis/skrót V');
  assert.match(menu, /data-i18n="tool.desc.measure"/, 'opis/skrót M');
  assert.match(APP, /syncToolChooser/, 'przycisk pokazuje aktywny tryb');
  assert.match(APP, /const toolByKey = \{ KeyV: 'move', KeyX: 'resize', KeyP: 'pencil', KeyM: 'measure' \}/, 'skróty klawiszowe V/X/P/M');
  i18n.setLang('pl');
  assert.equal(i18n.t('tool.menu'), 'Narzędzie');
  i18n.setLang('en');
  assert.equal(i18n.t('tool.menu'), 'Tool');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S192 B/C: sekcja Dodaj tylko w Pokoju; Lampki/Materiały ukryte w Pokoju', () => {
  assert.equal(i18n.t('sec.addElement'), 'Dodaj');
  i18n.setLang('en');
  assert.equal(i18n.t('sec.addElement'), 'Add');
  i18n.setLang('pl');
  assert.match(HTML, /<summary data-i18n="sec\.addElement">Dodaj<\/summary>/);
  assert.ok(!modePanels.visibleSections('construction').includes('sec-templates'), 'Mebel: bez Dodaj');
  assert.ok(modePanels.visibleSections('furniture').includes('sec-templates'), 'Pokój: Dodaj widoczne');
  assert.ok(!modePanels.visibleSections('presentation').includes('sec-templates'), 'Prezentacja: bez Dodaj');
  for (const id of ['sec-lamps', 'sec-materials']) {
    assert.ok(!modePanels.visibleSections('furniture').includes(id), 'Pokój bez ' + id);
  }
  assert.ok(modePanels.visibleSections('construction').includes('sec-materials'), 'inne tryby bez zmian (Materiały w Meblu)');
  assert.ok(modePanels.visibleSections('presentation').includes('sec-lamps'), 'inne tryby bez zmian (Lampki w Prezentacji)');
});

test('S192 D: Rzut — Pomieszczenie zawsze otwarte, bez Rzutu 2D, czytelniejsza siatka', () => {
  assert.match(HTML, /<details class="side-sec" id="sec-room" open>/);
  assert.match(CSS, /body\.mode-plan #sec-room > summary\s*\{[^}]*display:\s*none/);
  assert.match(CSS, /body\.mode-plan #btn-plan\s*\{[^}]*display:\s*none/);
  assert.match(APP, /roomSec\.open = true/, 'Rzut wymusza otwarte Pomieszczenie');
  assert.match(PLAN_RENDER, /grid: '#8a96a8'/, 'ciemniejsza siatka');
  assert.match(PLAN_RENDER, /stroke: PLAN\.grid, w: 8/, 'grubsza linia siatki');
});

test('S192 E: Prezentacja — menu Opcje ukryte, na telefonie dostępne ☰ i panele', () => {
  const m = APP.match(/presentation:\s*\[([^\]]*)\]/);
  assert.ok(m && /'assist-wrap'/.test(m[1]), 'Opcje (assist-wrap) ukryte w Prezentacji');
  assert.ok(!/body\.mode-presentation #left[^{]*\{[^}]*display:\s*none/.test(CSS), 'lewy panel dostępny w Prezentacji');
  assert.ok(!/body\.mode-presentation #btn-panel-left[^{]*\{[^}]*display:\s*none/.test(CSS), 'przycisk panelu dostępny');
  assert.ok(!/body\.mode-presentation #topbar > \.file-menu[^{]*\{[^}]*display:\s*none/.test(CSS), '☰ dostępne w Prezentacji');
});

test('S192 F: Odszumianie i Jakość adaptacyjna tylko w podmenu Raytracing', () => {
  const sub = HTML.slice(HTML.indexOf('id="render-ray-sub"'), HTML.indexOf('id="btn-bw"'));
  assert.ok(sub.includes('id="btn-denoise-strength"'), 'Odszumianie w Raytracing');
  assert.ok(sub.includes('id="btn-auto-quality"'), 'Jakość adaptacyjna w Raytracing');
  const outside = HTML.slice(HTML.indexOf('id="render-ray-sub"'), HTML.indexOf('id="render-menu"'));
  assert.ok(!outside.includes('btn-denoise-strength') && !outside.includes('btn-auto-quality'), 'poza podmenu ich nie ma');
});

test('S192 G: pływające dialogi menu — komponent, odczepienie, 44 px, klawiatura', () => {
  assert.match(FLOAT, /export function enhanceFloatMenu/);
  assert.match(FLOAT, /float-detach/);
  assert.match(FLOAT, /Escape/);
  assert.match(FLOAT, /pointermove/, 'przesuwanie za nagłówek');
  assert.match(APP, /floatMenu\.enhanceFloatMenu/, 'app.js używa komponentu');
  for (const id of ['tool-menu', 'assist-menu', 'view-select-menu', 'render-ray-sub']) {
    assert.ok(APP.includes("['" + id + "'"), id + ' jako pływający dialog');
  }
  assert.match(CSS, /\.file-menu-items\.float-dialog\.detached\s*\{[^}]*position:\s*fixed/);
  assert.match(CSS, /@media \(pointer: coarse\) \{\s*\.file-menu-items \.float-head \.float-btn, \.float-head \.float-btn \{[^}]*width:\s*44px; height:\s*44px/);
});

test('S192 H P0: arkusz Więcej narzędzi na telefonie — max-height 78vh, scroll, sticky nagłówek, siatka', () => {
  assert.match(CSS, /\.mobile-more-sheet\s*\{[^}]*max-height:\s*78vh/);
  assert.match(CSS, /\.mobile-more-head\s*\{[^}]*position:\s*sticky/);
  assert.match(CSS, /\.mobile-more-body\s*\{[^}]*display:\s*grid/s);
  assert.match(CSS, /\.mobile-more-body\s*\{[^}]*overflow-y:\s*auto/s);
});

test('S192 H P1: topbar 44 px, kuchnia (szukajka/zwijane kategorie/zwinięte wysokości), edytuj kuchnię, Usuń w pasku zaznaczenia, stopka SEO', () => {
  assert.match(CSS, /@media \(pointer: coarse\) \{[\s\S]*?#topbar button[^{]*\{[^}]*min-height:\s*44px/);
  assert.match(KITCHEN, /id="kt-pal-search"/, 'szukajka kafelków');
  assert.match(KITCHEN, /<details class="kt-pal-cat" open><summary class="kt-pal-head"/, 'zwijane kategorie');
  assert.match(KITCHEN, /<details class="kd-adv kd-suggest-sec"><summary[^>]*>/, 'Sugerowane wysokości zwinięte');
  assert.match(PROPS, /kGrpBtn\.kitchenRun && store\.workMode !== 'plan' && store\.workMode !== 'presentation'/, 'S294: Edytuj kuchnię w Meblu i Pokoju (nie w Rzucie/Prezentacji)');
  assert.ok(!/btn-style-paste" title="Zastosuj skopiowany styl">' \+ t\('p\.stylePaste'\) \+ '<\/button><button id="btn-del"/.test(PROPS), 'Usuń nie stoi obok Kopiuj styl');
  assert.match(HTML, /id="sel-toolbar"[\s\S]*?data-selact="del"/, 'Usuń w pasku zaznaczenia');
  assert.match(CSS, /body\.app-mode #site-footer\s*\{[^}]*display:\s*none/, 'stopka SEO ukryta w aplikacji');
  assert.match(APP, /classList\.add\('app-mode'\)/);
});

test('S192: pływające menu respektują odczepienie (kliknięcie obok nie zamyka)', () => {
  assert.match(PLAN_UI, /planOptsMenu\.classList\.contains\('detached'\)/);
  assert.match(PLAN_UI, /planFileMenu\.classList\.contains\('detached'\)/);
  assert.match(APP, /assistMenuEl\.classList\.contains\('detached'\)/);
  assert.match(APP, /toolMenuEl\.classList\.contains\('detached'\)/);
});
