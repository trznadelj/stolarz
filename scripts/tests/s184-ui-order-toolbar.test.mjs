// S184: porządki UI — Szablony pierwsze (z zakładką Dekoracje), Materiały na końcu,
// Pomieszczenie tylko w Rzucie, menu Plik w Rzucie, tryb renderowania przy widoku,
// brak obracania w Rzucie/Prezentacji, lepszy Metr, kierunki przesuwania obok siebie.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as modePanels from '../../public/js/mode-panels.js';
import * as i18n from '../../public/js/i18n.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S184: kolejność sekcji lewego panelu — Szablony pierwsze, Materiały na końcu, bez osobnych Dekoracji', () => {
  const html = read('public/index.html');
  const left = html.slice(html.indexOf('<aside id="left">'), html.indexOf('</aside>'));
  const order = ['sec-templates', 'sec-elements', 'sec-hardware', 'sec-room', 'sec-sun', 'sec-lamps', 'sec-shots', 'sec-materials'];
  let prev = -1;
  for (const id of order) {
    const i = left.indexOf('id="' + id + '"');
    assert.ok(i > prev, '#' + id + ' w kolejności DOM (po poprzedniej sekcji)');
    prev = i;
  }
  const firstDetails = left.indexOf('<details class="side-sec"');
  assert.ok(left.slice(firstDetails, firstDetails + 120).includes('id="sec-templates"'), 'Szablony są pierwszą sekcją panelu');
  assert.ok(!/id="sec-decorations"/.test(html), 'Dekoracje nie mają osobnej sekcji');
  // S185: bez zakładek Szablony/Dekoracje — jedna sekcja "Dodaj element" z widocznymi przyciskami.
  assert.ok(!/id="tpl-tab-/.test(left), 'brak przełącznika zakładek Szablony/Dekoracje');
  assert.ok(!/id="tpl-pane-/.test(left), 'brak ukrytych paneli zakładek');
  assert.match(left, /id="sec-templates"[\s\S]*?data-i18n="sec.addElement"[\s\S]*?id="btn-library"[\s\S]*?id="btn-templates"[\s\S]*?id="btn-decorations"/, 'jedna sekcja Dodaj element z widocznymi przyciskami');
  assert.ok(left.indexOf('id="sec-materials"') > left.indexOf('id="sec-shots"'), 'Materiały na samym dole');
  assert.ok(!left.includes('id="sec-controls"'), 'S649: Sterowanie przeniesione do Pomocy (nie ma go w lewym panelu)');
});

test('S184/S667/S677: tryby — Mebel bez Pomieszczenia/Światła; Rzut Pomieszczenie+Ujęcia; Prezentacja Światło; Pokój wszystko', () => {
  const all = ['sec-templates', 'sec-elements', 'sec-hardware', 'sec-room', 'sec-sun', 'sec-lamps', 'sec-shots', 'sec-materials'];
  assert.deepEqual(modePanels.visibleSections('construction'), ['sec-elements', 'sec-hardware'], 'Mebel: tylko mebel');
  assert.deepEqual(modePanels.visibleSections('plan'), ['sec-room', 'sec-shots'], 'Rzut: Pomieszczenie + Ujęcia');
  assert.deepEqual(modePanels.visibleSections('furniture'), all, 'Pokój: wszystkie sekcje (W×H×G, światło, elementy)');
  assert.deepEqual(modePanels.visibleSections('presentation'), ['sec-sun', 'sec-lamps', 'sec-shots'], 'Prezentacja: Światło/Ujęcia');
  for (const id of ['sec-room', 'sec-sun', 'sec-lamps', 'sec-shots']) assert.equal(modePanels.sectionVisible('construction', id), false, 'Mebel ukrywa ' + id);
  for (const id of ['sec-elements', 'sec-hardware']) assert.equal(modePanels.sectionVisible('construction', id), true, 'Mebel pokazuje ' + id);
  assert.ok(!modePanels.PANEL_SECTIONS.includes('sec-decorations'));
});

test('S184: Rzut — pobieranie/import/druk w rozwijanym menu Plik; bez obrotu i wyboru widoku', () => {
  const html = read('public/index.html');
  const menuStart = html.indexOf('id="plan-file-menu"');
  assert.ok(menuStart > 0, 'menu Plik w Rzucie');
  const menuEnd = html.indexOf('</div>', html.indexOf('btn-plan-print'));
  const menu = html.slice(menuStart, menuEnd);
  for (const id of ['btn-plan-png', 'btn-plan-svg', 'btn-plan-dxf', 'btn-plan-dxf-import', 'btn-plan-print']) {
    assert.ok(menu.includes('id="' + id + '"'), id + ' w menu Plik');
    assert.equal(html.split('id="' + id + '"').length - 1, 1, id + ': tylko jeden przycisk');
  }
  assert.match(html, /id="plan-file-btn"[^>]*aria-haspopup="true"/, 'przycisk Plik z menu');
  const app = readAppSrc();
  const planHide = app.match(/plan:\s*\[([^\]]*)\]/);
  assert.ok(planHide, 'MODE_TOOLBAR_HIDE.plan');
  for (const id of ['view-wrap', 'view-rot-left', 'view-rot-right', 'render-wrap']) {
    assert.match(planHide[1], new RegExp("'" + id + "'"), 'Rzut ukrywa ' + id);
  }
  assert.match(read('public/js/plan-ui.js'), /planFileBtn\.onclick/, 'menu Plik ma obsługę w plan-ui.js');
});

test('S184: tryb renderowania zawsze obok widoku (Persp), także w Meblu; obrót znika w Prezentacji', () => {
  const html = read('public/index.html');
  const iView = html.indexOf('id="view-wrap"');
  const iRender = html.indexOf('id="render-wrap"');
  const iRotR = html.indexOf('id="view-rot-right"');
  assert.ok(iView > 0 && iRender > iView && iRender < iRotR, 'render-wrap jest bezpośrednio po view-wrap (przed view-rot-right)');
  const between = html.slice(iView, iRender);
  assert.ok(!between.includes('id="grid-wrap"') && !between.includes('id="layer-wrap"'), 'pomiędzy widokiem a renderem nie ma innych przycisków');
  const app = readAppSrc();
  const constructionHide = app.match(/construction:\s*\[([^\]]*)\]/);
  assert.ok(constructionHide && !/render-wrap/.test(constructionHide[1]), 'Mebel nie ukrywa trybu renderowania');
  const presHide = app.match(/presentation:\s*\[([^\]]*)\]/);
  assert.ok(presHide && /'view-rot-left'/.test(presHide[1]) && /'view-rot-right'/.test(presHide[1]), 'Prezentacja bez przycisków obrotu');
  assert.match(app, /'view-rot-left', 'view-rot-right'[^\n]*assist-wrap/, 'reset widoczności przywraca przyciski obrotu w innych trybach');
  const profiles = read('public/js/profiles.js');
  assert.ok(!/toolbarHide:[^\n]*'render-wrap'/.test(profiles), 'profile nie ukrywają trybu renderowania');
  assert.match(read('public/js/plan-ui.js'), /planFileBtn\.onclick/);
});

test('S184: Sterowanie — opis zawiera WASD i aktualne skróty (PL/EN), parytet i18n', () => {
  i18n.setLang('pl');
  const pl = i18n.t('hint.controls');
  assert.match(pl, /WASD/);
  assert.match(pl, /kamer/i);
  assert.match(pl, /Esc/);
  i18n.setLang('en');
  const en = i18n.t('hint.controls');
  assert.match(en, /WASD/);
  assert.match(en, /camera/i);
  assert.match(en, /Esc/);
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  assert.equal(i18n.t('plan.file'), '📥 File');
  i18n.setLang('pl');
  assert.equal(i18n.t('plan.file'), '📥 Plik');
  assert.equal(i18n.t('tpl.tab.templates'), 'Szablony');
});

test('S184: Metr — taśma krawiecka z podziałką, ΔX/ΔY/ΔZ i sumą, snap i podświetlenie, Esc kończy', () => {
  const src = readInteractionSrc();
  assert.match(src, /function measurePointFromHit/);
  assert.match(src, /collectSnapPoints\(\)/, 'snap do narożników/krawędzi/środków');
  assert.match(src, /Math\.round\(g\.x \/ 5\) \* 5/, 'siatka 5 mm');
  assert.match(src, /CylinderGeometry\(5\.4, 5\.4, len/, 'ciemna obwódka taśmy (S185)');
  assert.match(src, /CylinderGeometry\(3\.8, 3\.8, len/, 'jasna taśma krawiecka (S185)');
  assert.match(src, /ConeGeometry\(13, 32/, 'groty na końcach');
  assert.match(src, /BoxGeometry\(4, major \? 17 : 9, 4\)/, 'podziałka co 100/500 mm');
  assert.match(src, /mt-total/, 'sumaryczna odległość mm');
  for (const pair of [['dx', 'X'], ['dy', 'Y'], ['dz', 'Z']]) {
    assert.match(src, new RegExp('Δ' + pair[1] + " ' \\+ Math\\.round\\(" + pair[0] + '\\)'), 'składowa Δ' + pair[1]);
  }
  assert.match(read('public/style.css'), /#measure-label[^}]*background:\s*#f8fafc/, 'jasna etykieta na ciemnym tle (S185)');
  assert.match(src, /measureHover/, 'podświetlenie celu (hover)');
  assert.match(src, /showMeasureStart\(pt\)/, 'pierwszy klik z podświetleniem');
  assert.match(readAppSrc(), /store\.tool === 'measure' \|\| store\.tool === 'pencil'\) \{ interaction\.clearMeasure\(\); setToolUI\('move'\)/, 'Esc kończy Metr/Ołówek (S185)');
  const css = read('public/style.css');
  assert.match(css, /#tool-measure\.active/, 'aktywny przycisk Metra wyróżniony');
});

test('S184: Przesuń — kierunek przesuwania: przyciski kierunków w jednym rzędzie (CSS flex row)', () => {
  const css = read('public/style.css');
  assert.match(css, /#axis-menu:not\(\.hidden\)\s*\{[^}]*flex-direction:\s*row/, 'kierunki obok siebie');
  assert.match(css, /#axis-menu button\s*\{[^}]*min-height:\s*58px/, 'duże przyciski');
  assert.match(css, /#axis-menu button\.active\s*\{[^}]*background:\s*#3a4a63/, 'aktywny stan');
  const html = read('public/index.html');
  for (const a of ['free', 'dominant', 'x', 'y', 'z']) assert.ok(html.includes('data-axis="' + a + '"'), 'kierunek ' + a);
  assert.match(readAppSrc(), /applyAxisLockUI/);
});
