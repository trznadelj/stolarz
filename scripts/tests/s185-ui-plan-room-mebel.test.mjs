// S185: poprawki UI z feedbacku — Plik/Widok w górnym pasku Rzutu, jedno cofanie,
// Pomieszczenie w podsekcjach, Esc w Meblu (odznaczenie elementu; S342: bez izolacji), krawędzie domyślnie w Meblu,
// jedna sekcja "Dodaj element" bez zakładek.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as store from '../../public/js/store.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const PLAN_UI = read('public/js/plan-ui.js');

test('S185: Rzut — Plik i Widok w górnym pasku, opcje siatka/wymiary/tło w rozwijanym Widoku', () => {
  const topbar = HTML.slice(HTML.indexOf('<header id="topbar">'), HTML.indexOf('</header>'));
  const planFull = HTML.slice(HTML.indexOf('<div id="plan-full"'), HTML.indexOf('</main>'));
  assert.ok(topbar.includes('id="plan-file-wrap"'), 'menu Plik w górnym pasku');
  assert.ok(topbar.includes('id="plan-opts-wrap"'), 'menu Widok w górnym pasku');
  assert.ok(!planFull.includes('plan-file-wrap'), 'menu Plik nie jest w pasku rzutu na canvasie');
  for (const id of ['plan-dims-toggle', 'plan-grid-toggle', 'plan-tool-bg']) {
    assert.ok(topbar.includes('id="' + id + '"'), id + ' w górnym pasku');
    assert.ok(!planFull.includes('id="' + id + '"'), id + ' nie zaśmieca paska rzutu');
  }
  assert.match(topbar, /id="plan-opts-btn"[^>]*aria-haspopup="true"/, 'przycisk Widok z dropdownem');
  assert.match(topbar, /id="plan-opts-menu"[\s\S]*?id="plan-dims-toggle"[\s\S]*?id="plan-grid-toggle"[\s\S]*?id="plan-tool-bg"/, 'kolejność opcji w Widoku');
  assert.match(PLAN_UI, /planOptsBtn\.onclick/, 'obsługa dropdownu Widok');
  assert.match(PLAN_UI, /planOptsMenu\.classList\.toggle\('hidden'\)/, 'rozwijanie Widoku');
  for (const id of ['btn-plan-png', 'btn-plan-svg', 'btn-plan-dxf', 'btn-plan-dxf-import', 'btn-plan-print']) {
    assert.equal(HTML.split('id="' + id + '"').length - 1, 1, id + ': tylko jeden przycisk');
    assert.ok(topbar.includes('id="' + id + '"'), id + ' w menu Plik w górnym pasku');
  }
  for (const mode of ['presentation', 'furniture', 'construction']) {
    const m = APP.match(new RegExp(mode + ': \\[([^\\]]*)\\]'));
    assert.ok(m && /'plan-file-wrap'/.test(m[1]) && /'plan-opts-wrap'/.test(m[1]), mode + ': Plik/Widok ukryte poza Rzutem');
  }
});

test('S185: Rzut — jedno cofanie (tylko wspólny Cofnij w górnym pasku)', () => {
  const planFull = HTML.slice(HTML.indexOf('<div id="plan-full"'), HTML.indexOf('</main>'));
  assert.ok(!planFull.includes('plan-wall-undo'), 'brak przycisku Cofnij ścianę w Rzucie');
  assert.ok(!planFull.includes('plan-label-undo'), 'brak przycisku Cofnij nazwę w Rzucie');
  assert.equal(HTML.split('id="btn-undo"').length - 1, 1, 'jeden przycisk Cofnij');
  assert.ok(!/plan-wall-undo|plan-label-undo/.test(PLAN_UI), 'plan-ui bez zdublowanego cofania');
});

test('S185/S215: Pomieszczenie — kolejność Wymiary / Otwory (z Dodawaniem) / Ściany / Wygląd (zwijane, i18n PL/EN)', () => {
  const order = ['id="sec-room-dims"', 'id="sec-room-openings"', 'id="sec-room-walls"', 'id="sec-room-look"'];
  const pos = order.map((id) => HTML.indexOf(id));
  for (let i = 0; i < pos.length; i++) {
    assert.ok(pos[i] > 0, 'jest ' + order[i]);
    if (i) assert.ok(pos[i] > pos[i - 1], order[i] + ' po poprzedniej grupie');
  }
  const dims = HTML.slice(pos[0], pos[1]);
  for (const id of ['room-w', 'room-h', 'room-d', 'room-show', 'slope', 'slope-angle']) assert.ok(dims.includes('id="' + id + '"'), id + ' w Wymiarach');
  const openings = HTML.slice(pos[1], pos[2]);
  for (const id of ['room-openings', 'btn-room-clear', 'sec-room-add', 'room-window-type', 'btn-room-door', 'btn-room-window', 'btn-room-roof']) {
    assert.ok(openings.includes('id="' + id + '"'), id + ' w Otworach/Dodawaniu');
  }
  assert.ok(openings.includes('class="room-actions"'), 'przyciski dodawania w siatce');
  const walls = HTML.slice(pos[2], pos[3]);
  for (const id of ['btn-plan']) assert.ok(walls.includes('id="' + id + '"'), id + ' w Ścianach');
  assert.ok(!walls.includes('id="room-openings"') && !walls.includes('btn-room-clear'), 'otwory nie są wymieszane ze ścianami');
  const look = HTML.slice(pos[3], HTML.indexOf('id="sec-sun"'));
  for (const id of ['wall-color', 'floor-color', 'floor-type', 'band-enabled', 'tile-style', 'baseboard-enabled', 'ceiling-light-enabled']) {
    assert.ok(look.includes('id="' + id + '"'), id + ' w Wyglądzie');
  }
  i18n.setLang('pl');
  assert.equal(i18n.t('room.grp.dims'), 'Wymiary pomieszczenia');
  assert.equal(i18n.t('room.grp.look'), 'Wygląd');
  assert.equal(i18n.t('room.grp.walls'), 'Ściany');
  assert.equal(i18n.t('room.grp.openings'), 'Otwory');
  assert.equal(i18n.t('room.grp.add'), 'Dodawanie');
  i18n.setLang('en');
  assert.equal(i18n.t('room.grp.dims'), 'Room dimensions');
  assert.equal(i18n.t('room.grp.look'), 'Appearance');
  assert.equal(i18n.t('room.grp.walls'), 'Walls');
  assert.equal(i18n.t('room.grp.openings'), 'Openings');
  assert.equal(i18n.t('room.grp.add'), 'Add');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S185: Esc w trybie Mebel odznacza element, ale najpierw kończy narzędzia (Metr/Ołówek)', () => {
  const i = APP.indexOf("if (store.tool === 'measure' || store.tool === 'pencil')");
  assert.ok(i > 0, 'Esc kończy Metr i Ołówek');
  const esc = APP.slice(i - 120, i + 1800); // S415: blok Esc zawiera też zamykanie #empty-hint
  assert.match(esc, /setToolUI\('move'\)/, 'narzędzie wraca do Przesuń');
  const toolPos = esc.indexOf("store.tool === 'measure' || store.tool === 'pencil'");
  const dePos = esc.indexOf("store.workMode === 'construction'");
  assert.ok(dePos > toolPos, 'odznaczenie mebla dopiero po zakończeniu narzędzia');
  assert.match(esc, /store\.workMode === 'construction'[\s\S]*?store\.setSelectedId\(null\)/, 'Esc czyści selectedId');
  assert.match(esc, /store\.setMultiSelect\(\[\]\)/, 'Esc czyści multiSelect');
  assert.match(esc, /scene\.setSelected\(null\)/, 'Esc zdejmuje podświetlenie');
  assert.match(esc, /mebelView\.leaveMode\(\)/, 'Esc czyści zaznaczenie (wszystkie płyty zostają widoczne)');
  assert.match(esc, /store\.hooks\.refreshProps/, 'Esc odświeża panel właściwości');
});

test('S185: ustawienia wyświetlania per tryb — Mebel krawędzie ON, Prezentacja OFF, tryby pamiętają', () => {
  store.resetDisplaySettings();
  assert.equal(store.DISPLAY_DEFAULTS.construction.edgeHighlight, true, 'Mebel domyślnie krawędzie ON');
  assert.equal(store.DISPLAY_DEFAULTS.presentation.edgeHighlight, false, 'Prezentacja domyślnie krawędzie OFF');
  // Wejście do Mebla: krawędzie ON.
  store.loadDisplaySettings('construction');
  assert.equal(store.edgeHighlight, true, 'Mebel: krawędzie ON');
  // Użytkownik wyłącza krawędzie w Meblu i włącza X-ray.
  store.setEdgeHighlight(false);
  store.setXray(true);
  store.rememberDisplaySettings('construction');
  // Prezentacja: własne domyślne — krawędzie OFF i bez X-ray z Mebla.
  store.loadDisplaySettings('presentation');
  assert.equal(store.edgeHighlight, false, 'Prezentacja: krawędzie OFF');
  assert.equal(store.xray, false, 'Prezentacja: X-ray OFF');
  // Użytkownik włącza krawędzie w Prezentacji.
  store.setEdgeHighlight(true);
  store.rememberDisplaySettings('presentation');
  // Powrót do Mebla: pamięta wyłączone krawędzie i X-ray.
  store.loadDisplaySettings('construction');
  assert.equal(store.edgeHighlight, false, 'Mebel pamięta wyłączone krawędzie');
  assert.equal(store.xray, true, 'Mebel pamięta X-ray');
  // Ponowne wejście do Prezentacji: pamięta włączone krawędzie, nie dziedziczy X-ray.
  store.loadDisplaySettings('presentation');
  assert.equal(store.edgeHighlight, true, 'Prezentacja pamięta włączone krawędzie');
  assert.equal(store.xray, false, 'Prezentacja nie dziedziczy X-ray z Mebla');
  // Rzut startuje z własnych domyślnych.
  store.loadDisplaySettings('plan');
  assert.equal(store.edgeHighlight, false, 'Rzut domyślnie bez krawędzi');
  store.resetDisplaySettings();
});

test('S185: app.js przełącza wyświetlanie per tryb (remember/load) i synchronizuje przyciski', () => {
  assert.match(APP, /store\.rememberDisplaySettings\(prevWorkMode\)/);
  assert.match(APP, /store\.loadDisplaySettings\(mode\)/);
  assert.match(APP, /btn-edges'\);\s*if \(be\) be\.classList\.toggle\('active', !!store\.edgeHighlight\)/);
  assert.match(APP, /btn-xray'\);\s*if \(bx\) bx\.classList\.toggle\('active', !!store\.xray\)/);
  assert.match(APP, /btn-bw'\);\s*if \(bb\) bb\.classList\.toggle\('active', !!store\.bwMode\)/);
  assert.ok(APP.includes("$('btn-edges').onclick = () => {"), 'przełącznik Krawędzie nadal działa');
  assert.ok(APP.indexOf('store.loadDisplaySettings(mode)') < APP.indexOf('mebelView.enterMode'), 'ustawienia i scena przed trybem Mebel');
});

test('S185: jedna sekcja Dodaj element z widocznymi przyciskami (bez zakładek, krótkie etykiety)', () => {
  const left = HTML.slice(HTML.indexOf('<aside id="left">'), HTML.indexOf('</aside>'));
  assert.ok(!/tpl-tab/.test(left), 'brak przełącznika zakładek');
  assert.ok(!/tpl-pane/.test(left), 'brak panelek zakładek');
  const sec = left.slice(left.indexOf('id="sec-templates"'), left.indexOf('id="sec-elements"'));
  assert.match(sec, /<summary data-i18n="sec\.addElement">Dodaj<\/summary>/);
  for (const id of ['btn-library', 'btn-templates', 'btn-decorations']) {
    assert.ok(sec.includes('id="' + id + '"'), id + ' widoczny');
    assert.ok(!new RegExp('id="' + id + '"[^>]*hidden').test(sec), id + ' nie jest ukryty');
  }
  for (const key of ['add.library', 'add.templates', 'add.decorations']) {
    assert.ok(sec.includes('data-i18n="' + key + '"'), key + ' w przycisku');
  }
  i18n.setLang('pl');
  assert.ok(!/Otwórz/i.test(i18n.t('add.library') + i18n.t('add.templates') + i18n.t('add.decorations')), 'PL bez "Otwórz…"');
  assert.equal(i18n.t('add.templates'), 'Szablony');
  assert.equal(i18n.t('add.decorations'), 'Dekoracje');
  i18n.setLang('en');
  assert.ok(!/Open/i.test(i18n.t('add.library') + i18n.t('add.templates') + i18n.t('add.decorations')), 'EN bez "Open…"');
  assert.equal(i18n.t('sec.addElement'), 'Add');
  assert.equal(i18n.t('plan.view'), 'View');
  i18n.setLang('pl');
  assert.equal(i18n.t('sec.addElement'), 'Dodaj');
  assert.equal(i18n.t('plan.view'), 'Widok');
});

test('S185: Elewacje ścian w menu Widok w Rzucie (bez duplikatu w pasku rzutu)', () => {
  const topbar = HTML.slice(HTML.indexOf('<header id="topbar">'), HTML.indexOf('</header>'));
  const planFull = HTML.slice(HTML.indexOf('<div id="plan-full"'), HTML.indexOf('</main>'));
  assert.match(topbar, /id="plan-opts-menu"[\s\S]*?id="plan-dims-toggle"[\s\S]*?id="plan-grid-toggle"[\s\S]*?id="plan-tool-bg"[\s\S]*?id="btn-plan-elev"/, 'Elewacje obok siatki/wymiarów/tła');
  assert.ok(!planFull.includes('btn-plan-elev'), 'brak duplikatu w pasku rzutu');
  assert.equal(HTML.split('id="btn-plan-elev"').length - 1, 1, 'jeden przycisk Elewacji');
});

test('S185: Raytracing jako osobne podmenu w menu trybu renderowania', () => {
  assert.match(HTML, /id="render-ray-item"[^>]*aria-haspopup="true"/, 'pozycja Raytracing z podmenu');
  assert.match(HTML, /id="render-ray-sub"[^>]*class="render-submenu hidden"[\s\S]*?data-render="ray-fast"[\s\S]*?data-render="ray-smooth"[\s\S]*?data-render="ray-best"/, 'poziomy w podmenu');
  assert.ok(!/file-menu-label[^>]*render\.raytracing/.test(HTML), 'bez rozproszonego nagłówka Raytracing');
  for (const mode of ['ray-fast', 'ray-smooth', 'ray-best']) {
    assert.equal(HTML.split('data-render="' + mode + '"').length - 1, 1, mode + ': jeden przycisk');
  }
  assert.match(APP, /renderRayItem\.onclick/, 'rozwiń podmenu');
  assert.match(APP, /renderRaySub\.classList\.toggle\('hidden'\)/, 'przełączanie podmenu');
  i18n.setLang('en');
  assert.equal(i18n.t('render.raytracing'), 'Raytracing');
  i18n.setLang('pl');
  assert.equal(i18n.t('render.raytracing'), 'Raytracing');
});

test('S420: Ołówek — nowa płyta od razu zaznaczona i narzędzie wraca na Przesuń (zaktualizowane S185)', () => {
  const src = readInteractionSrc();
  const a = src.indexOf('function finishPencil()');
  const b = src.indexOf('export function onPointerDown');
  assert.ok(a > 0 && b > a);
  const fp = src.slice(a, b);
  assert.ok(fp.includes('store.setMultiSelect([el.id])'), 'nowa płyta w multiSelect');
  assert.ok(fp.includes('store.setSelectedId(el.id)'), 'nowa płyta zaznaczona');
  assert.ok(fp.includes('setSelected(el.id)'), 'podświetlenie i uchwyty nowej płyty');
  assert.ok(fp.includes("switchTool('move')"), 'powrót narzędzia na Przesuń');
  assert.ok(!/setSelected(null)/.test(fp), 'brak czyszczenia zaznaczenia po narysowaniu');
});

test('S185: wszystkie pozycje menu burgerowego mają spójne ikony (data-icon)', () => {
  const fm = HTML.slice(HTML.indexOf('id="file-menu"'), HTML.indexOf('<div class="tb-group" id="undo-group">'));
  const fmAll = fm + HTML.slice(HTML.indexOf('id="legacy-triggers"'), HTML.indexOf('<div id="layout">'));
  const groups = ['project', 'export', 'help', 'account']; // S689: AI w podmenu Projekt
  for (const g of groups) assert.match(fm, new RegExp('data-fm-group="' + g + '"[^>]*data-icon='), 'grupa ' + g);
  assert.match(fm, /id="btn-examples-menu"[^>]*data-icon=/, 'S679: przycisk Przykłady z ikoną (bez podmenu)');
  assert.match(fm, /id="btn-workshop-root"[^>]*data-icon=/, 'S688: przycisk Warsztat z ikoną');
  assert.match(fm, /id="btn-ai-toggle"[^>]*data-icon=/, 'Asystent AI');
  const items = ['btn-new', 'btn-open', 'btn-save', 'btn-restore-draft', 'btn-draft-history', 'btn-download', 'btn-fbx', 'btn-gltf', 'btn-obj', 'btn-render', 'file-import-label', 'btn-elevations', 'btn-cmd', 'btn-bom', 'btn-quote-menu', 'btn-cut-menu', 'btn-assembly-menu', 'btn-shop', 'btn-drc', 'btn-price-list-menu', 'btn-lang-menu', 'btn-profile-menu', 'btn-learn-menu', 'btn-order-quote', 'btn-help', 'btn-analytics-optout', 'btn-ai-designer', 'btn-photo-quote', 'btn-install-pwa', 'btn-login', 'btn-register', 'btn-logout'];
  for (const id of items) assert.match(fmAll, new RegExp('<(?:button|label)(?=[^>]*id="' + id + '")(?=[^>]*data-icon=)[^>]*>'), id + ' ma ikonę');
  const css = read('public/style.css');
  assert.match(css, /#file-menu \.file-menu-group > button::before[^{]*\{[^}]*content:\s*attr\(data-icon\)/, 'ikona z data-icon w CSS');
  // S272: VR/AR zniknely z menu Pomoc (ikony #btn-ar / #btn-ar-assembly usuniete)
  assert.ok(!css.includes('#file-menu #btn-ar'), 'brak ikon CSS usunietych przyciskow AR');
});
