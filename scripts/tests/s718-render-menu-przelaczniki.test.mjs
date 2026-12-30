// S718/S728: X-ray (+ filtr w podmenu), Krawędzie, Linie pomocnicze i Wymiary mebli na głównym poziomie #render-menu (widoczne po otwarciu "Tryb renderowania").
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/js/app-command.js') + read('public/app.js') + read('public/js/app-runtime.js');
const CSS = read('public/style.css');
const renderStart = HTML.indexOf('id="render-menu"');
const renderEnd = HTML.indexOf('id="view-rot-right"', renderStart);
const RENDER = HTML.slice(renderStart, renderEnd);
const mainStart = renderStart;
const mainEnd = HTML.indexOf('<div id="render-quality-sub"', mainStart);
const BEFORE_QUAL = HTML.slice(mainStart, mainEnd);
const qualStart = HTML.indexOf('id="render-quality-sub"', renderStart);
const qualEnd = HTML.indexOf('</div>', qualStart);
const QUAL = HTML.slice(qualStart, qualEnd);
const xsubStart = HTML.indexOf('id="render-xray-sub"');
const xsubEnd = HTML.indexOf('</div>', xsubStart);
const XSUB = HTML.slice(xsubStart, xsubEnd);

test('S718/S728 (1): przełączniki na głównym poziomie #render-menu; filtr X-ray w zwiniętym podmenu X-ray', () => {
  for (const id of ['btn-xray', 'xray-more', 'btn-edges', 'chk-guides', 'dims-label']) {
    assert.ok(BEFORE_QUAL.includes('id="' + id + '"'), 'na głównym poziomie menu renderu: #' + id);
    assert.ok(!QUAL.includes('id="' + id + '"'), 'nie w podmenu jakości: #' + id);
    assert.equal((HTML.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1, 'dokładnie jeden #' + id + ' w DOM');
  }
  // filtr łączników: tylko w podmenu X-ray (hidden), nie w wierszu X-ray
  assert.ok(XSUB.includes('id="xray-conn-filter-wrap"') && XSUB.includes('id="xray-conn-filter"'), 'filtr w podmenu X-ray');
  assert.match(HTML, /<div id="render-xray-sub" class="render-submenu hidden" role="menu">/, 'podmenu X-ray domyślnie zwinięte');
  assert.ok(BEFORE_QUAL.indexOf('id="xray-conn-filter-wrap"') > BEFORE_QUAL.indexOf('id="render-xray-sub"') && BEFORE_QUAL.indexOf('id="xray-conn-filter"') > BEFORE_QUAL.indexOf('id="render-xray-sub"'), 'filtr dopiero w podmenu (nie w wierszu X-ray)');
  assert.equal((HTML.match(/id="xray-conn-filter-wrap"/g) || []).length, 1, 'jeden filtr w DOM');
  const p = (id) => BEFORE_QUAL.indexOf('id="' + id + '"');
  assert.ok(p('btn-bw') < p('btn-xray'), 'sekcja po Czarno-białym');
  assert.ok(p('btn-xray') < p('xray-more') && p('xray-more') < p('btn-edges') && p('btn-edges') < p('chk-guides') && p('chk-guides') < p('dims-label'), 'kolejność: X-ray, Krawędzie, Linie pomocnicze, Wymiary mebli');
  assert.ok(/<hr class="file-sep">\s*(?:<!--[^>]*-->\s*)?<div id="xray-row"/.test(BEFORE_QUAL), 'separator przed X-ray');
  assert.ok(/<button id="dims-label"[^>]*>.*?<\/button>\s*<hr class="file-sep">\s*<button id="render-quality-item"/s.test(BEFORE_QUAL), 'separator po Wymiarach mebli, przed Jakością obrazu');
});

test('S718/S728 (2): podmenu "Jakość obrazu" nadal zwinięte i ma tylko Auto / Wysoka / Niska', () => {
  assert.ok(RENDER.includes('id="render-quality-sub" class="render-submenu hidden" role="menu"'), 'panel podmenu domyślnie hidden');
  const qs = [...QUAL.matchAll(/data-quality="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(qs, ['auto', 'high', 'low'], 'tylko 3 opcje jakości');
  assert.equal((QUAL.match(/<button/g) || []).length, 3, 'podmenu ma dokładnie 3 przyciski');
  assert.ok(!/btn-xray|btn-edges|chk-guides|dims-label|xray-conn-filter/.test(QUAL), 'żadnych przełączników w podmenu');
  assert.ok(RENDER.includes('id="render-quality-item"') && RENDER.indexOf('id="render-quality-item"') > RENDER.indexOf('id="dims-label"'), 'pozycja Jakość obrazu po sekcji przełączników');
});

test('S718/S728 (3): przełączniki działają — handlery po idkach bez zmian; podmenu X-ray otwiera #xray-more', () => {
  const RUNTIME = read('public/js/app-runtime.js');
  assert.ok(RUNTIME.includes("ctx.$('btn-xray').onclick"), 'handler X-ray');
  assert.ok(RUNTIME.includes("ctx.$('xray-conn-filter')"), 'handler filtra łączników');
  assert.ok(RUNTIME.includes("ctx.$('btn-edges').onclick"), 'handler Krawędzi');
  assert.ok(RUNTIME.includes("ctx.$('chk-guides')"), 'handler Linii pomocniczych');
  const APPJS = read('public/app.js');
  assert.ok(APPJS.includes("$('dims-label')"), 'handler Wymiarów mebli');
  assert.ok(APPJS.includes("bx.classList.toggle('active', !!store.xray)"), 'aktywny stan X-ray');
  assert.ok(APPJS.includes("be.classList.toggle('active', !!store.edgeHighlight)"), 'aktywny stan Krawędzi');
  assert.ok(APPJS.includes("syncToggleBtn(db, store.showFurnitureDims)"), 'aktywny stan Wymiarów');
  assert.ok(APPJS.includes("import { initRenderXraySub } from './js/render-xray-sub.js'") && APPJS.includes('initRenderXraySub();'), 'init podmenu X-ray');
  const MOD = read('public/js/render-xray-sub.js');
  assert.ok(MOD.includes("d.getElementById('xray-more')") && MOD.includes("d.getElementById('render-xray-sub')"), 'moduł podmenu X-ray');
  assert.ok(MOD.includes('setOpen(!isOpen())') && MOD.includes("more.setAttribute('aria-expanded'"), 'przełączanie aria-expanded/hidden');
  const viewMenu = HTML.slice(HTML.indexOf('id="view-select-menu"'), HTML.indexOf('id="render-wrap"', HTML.indexOf('id="view-select-menu"')));
  for (const id of ['btn-xray', 'xray-conn-filter', 'btn-edges', 'chk-guides']) assert.ok(!viewMenu.includes('id="' + id + '"'), 'brak duplikatu w Widoku: ' + id);
});

test('S718/S728 (4): CSS — kontrolki w #render-menu (także paleta), S490/S514; i18n klucze i parytet', () => {
  assert.match(CSS, /#render-menu:not\(\.palette\) \.menu-row-toggle,\s*#render-menu:not\(\.palette\) \.menu-row-check \{[^}]*min-height:\s*46px;\s*padding:\s*8px 10px;/);
  assert.match(CSS, /#render-menu \.xray-conn-filter \{[^}]*flex-direction:\s*column/);
  assert.match(CSS, /#render-menu\.float-dialog\.palette > #xray-row/);
  assert.ok(!/#render-quality-sub #dims-label/.test(CSS), 'stare reguły podmenu usunięte');
  i18n.setLang('pl');
  for (const k of ['btn.xray', 'btn.edges', 'btn.guides', 'dims.furniture', 'xray.filter', 'quality.title', 'btn.guides.desc', 'dims.desc']) assert.ok(i18n.t(k) && i18n.t(k) !== k, 'i18n PL: ' + k);
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
