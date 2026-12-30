// S701/S718: X-ray, Krawędzie, Linie pomocnicze, Wymiary mebli — na głównym poziomie menu trybu renderowania (#render-menu), nie w zwiniętym podmenu Jakość obrazu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const CSS = read('public/style.css');
const viewStart = HTML.indexOf('id="view-select-menu"');
const viewEnd = HTML.indexOf('id="render-wrap"', viewStart);
const VIEW = HTML.slice(viewStart, viewEnd);
const renderStart = HTML.indexOf('id="render-menu"');
const RENDER = HTML.slice(renderStart, HTML.indexOf('id="view-rot-right"', renderStart));
const qualStart = HTML.indexOf('id="render-quality-sub"');
const qualEnd = HTML.indexOf('</div>', qualStart);
const QUAL = HTML.slice(qualStart, qualEnd);
const assistStart = HTML.indexOf('id="assist-menu"');
const ASSIST = HTML.slice(assistStart, HTML.indexOf('id="plan-file-wrap"', assistStart));

test('S701/S718 (1): 4 przełączniki są w głównym #render-menu (widoczne od razu), poza podmenu #render-quality-sub', () => {
  for (const id of ['btn-xray', 'xray-conn-filter-wrap', 'xray-conn-filter', 'btn-edges', 'chk-guides', 'dims-label']) {
    assert.ok(RENDER.includes('id="' + id + '"'), 'w menu renderu: #' + id);
    assert.ok(!QUAL.includes('id="' + id + '"'), 'poza podmenu jakości: #' + id);
    assert.equal((HTML.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1, 'dokładnie jeden #' + id + ' w DOM');
  }
  assert.match(RENDER, /<button id="btn-xray" class="view-toggle menu-row-toggle">/, 'X-ray w układzie wiersza menu (view-toggle menu-row-toggle)');
  assert.match(RENDER, /<button id="btn-edges" class="view-toggle menu-row-toggle">/, 'Krawędzie w układzie wiersza menu');
  assert.ok(RENDER.includes('<label class="view-check menu-row-check" for="chk-guides">') && RENDER.includes('<input type="checkbox" id="chk-guides" checked>'), 'Linie pomocnicze jako view-check w stylu wiersza menu');
  assert.match(RENDER, /<select id="xray-conn-filter">/, 'select filtra łączników X-ray w menu');
  for (const v of ['all', 'selected', 'eccentric', 'confirmat', 'through']) assert.ok(RENDER.includes('value="' + v + '"'), 'opcja filtra: ' + v);
  const p = (id) => RENDER.indexOf('id="' + id + '"');
  assert.ok(p('btn-bw') < p('btn-xray'), 'sekcja przełączników po Czarno-białym');
  assert.ok(p('btn-xray') < p('xray-conn-filter-wrap') && p('xray-conn-filter-wrap') < p('btn-edges') && p('btn-edges') < p('chk-guides') && p('chk-guides') < p('dims-label'), 'kolejność: X-ray + filtr, Krawędzie, Linie pomocnicze, Wymiary mebli');
  assert.ok(p('dims-label') < p('render-quality-item'), 'przełączniki przed pozycją podmenu Jakość obrazu');
  // podmenu Jakość obrazu ma nadal tylko Auto/Jasna/Niska
  const qs = [...QUAL.matchAll(/data-quality="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(qs, ['auto', 'high', 'low'], 'podmenu jakości: tylko Auto/Wysoka/Niska');
});

test('S701/S718 (2): z menu Widok i Opcji usunięte (brak duplikatów); reszta Widoku bez zmian', () => {
  for (const id of ['btn-xray', 'xray-conn-filter', 'btn-edges', 'chk-guides']) assert.ok(!VIEW.includes('id="' + id + '"'), 'brak w menu Widok: #' + id);
  assert.ok(!ASSIST.includes('id="dims-label"'), 'brak #dims-label w menu Opcje');
  for (const v of ['persp', 'iso', 'quad', 'top', 'front', 'side']) assert.ok(VIEW.includes('data-view="' + v + '"'), 'Widok nadal ma: ' + v);
  assert.ok(ASSIST.includes('id="collision-label"') && ASSIST.includes('id="snap-label"'), 'Opcje nadal mają Kolizje i Przyciąganie');
});

test('S701/S718 (3): ID i handlery bez zmian (testy klikają te idki) + i18n bez zmian', () => {
  assert.ok(APP.includes("$('btn-xray').onclick"), 'handler btn-xray');
  assert.ok(APP.includes("$('btn-edges').onclick"), 'handler btn-edges');
  assert.ok(APP.includes("$('xray-conn-filter')"), 'handler filtra X-ray');
  assert.ok(APP.includes("$('chk-guides')"), 'handler chk-guides');
  assert.ok(APP.includes("$('dims-label')"), 'handler dims-label');
  const I18N = read('public/js/i18n.js');
  for (const k of ['btn.xray', 'btn.edges', 'btn.guides', 'dims.furniture', 'xray.filter']) assert.ok(I18N.includes("'" + k + "'"), 'klucz i18n zostaje: ' + k);
});

test('S701/S718 (4): CSS — kontrolki w głównym menu renderu (wiersz Wymiarów, filtr X-ray), paleta; S490/S514 tylko @media na najwyższym poziomie', () => {
  const S701 = CSS.slice(CSS.indexOf('/* === S701'));
  assert.ok(S701.length > 100, 'blok S701 w style.css');
  assert.match(S701, /#render-menu:not\(\.palette\) \.menu-row-toggle,\s*#render-menu:not\(\.palette\) \.menu-row-check \{[^}]*min-height:\s*46px;\s*padding:\s*8px 10px;/, 'dims-label/Krawędzie/Linie jako wspólny wiersz menu (S728)');
  assert.match(S701, /#render-menu #dims-label\.on \{[^}]*color:\s*var\(--accent\)/, 'aktywny stan Wymiarów mebli');
  assert.match(S701, /#render-menu \.xray-conn-filter \{[^}]*flex-direction:\s*column/, 'filtr X-ray w menu renderu');
  assert.ok(!/#render-quality-sub #dims-label/.test(S701), 'stare selektory podmenu usunięte');
  const noBraces = S701.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie');
});
