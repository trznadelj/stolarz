// S254: tryb renderowania na telefonie — przycisk w pasku obok Widoku (order 21), z samej ikony,
// menu trybow (Normalny/Szybki/Foto/Raytracing) jako duzy panel na dole ekranu, bez przenoszenia do arkusza Wiecej.
// Test statyczny: HTML/CSS/JS + i18n; brak przegladarki (szybki).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = read('public/app.js');
const s254Start = CSS.indexOf('S254: tryb renderowania na telefonie');
const s249Start = CSS.indexOf('/* S249: TRYB TELEWIZORA', s254Start);
const S254 = s254Start >= 0 ? CSS.slice(s254Start, s249Start > s254Start ? s249Start : CSS.length) : '';
const topbarHtml = HTML.slice(HTML.indexOf('<header id="topbar">'), HTML.indexOf('</header>'));

test('S254: blok CSS istnieje, w media queries mobilnych, zbalansowane nawiasy', () => {
  assert.ok(s254Start > CSS.indexOf('S245: ergonomia mobilna'), 'S254 po S245');
  assert.ok(S254.length > 1200, 'blok S254 w style.css');
  assert.match(S254.slice(0, S254.indexOf('{')), /@media/);
  let depth = 0;
  for (const ch of S254) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy');
  const tops = S254.split('\n').filter((l) => /^[^ @\/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'tylko @media na najwyzszym poziomie');
});

test('S254: #render-wrap zostaje w pasku (nie jest ukryty w mobile) i ma order 21 obok Widoku', () => {
  // S168/S245: lista ukrytych narzedzi nie zawiera juz render-wrap
  assert.ok(!/#topbar #render-wrap[^{]*\{[^}]*display:\s*none/.test(CSS), '#render-wrap nie jest ukryty w pasku');
  const hideRule = CSS.slice(CSS.indexOf('narzedzia przeniesione do arkusza'), CSS.indexOf('display: none !important;', CSS.indexOf('narzedzia przeniesione do arkusza')));
  assert.ok(!hideRule.includes('#render-wrap'), 'lista przeniesionych do Wiecej bez render-wrap');
  assert.match(S254, /#topbar #render-wrap \{ display: block !important; order: 21; flex: none; position: relative; \}/);
  assert.match(S254, /#render-wrap > #render-btn \{ width: var\(--tap\) !important; height: var\(--tap\) !important; padding: 0 !important; \}/);
  assert.match(S254, /#render-label \{ display: none !important; \}/, 'sama ikona (bez podpisu)');
  // ten sam rozmiar co #view-btn (var(--tap)), kolejnosc: view (20) -> render (21) -> undo (30) -> more (40)
  assert.match(CSS, /#view-wrap > #view-btn \{ width: var\(--tap\) !important; height: var\(--tap\) !important; \}/);
  assert.match(CSS, /#undo-group \{ order: 30; flex: none; gap: 4px !important; \}/);
  assert.match(CSS, /#btn-more \{ order: 40; \}/);
  assert.match(S254, /body\.mode-presentation #render-wrap \{ order: 3; \}/, 'Prezentacja: render obok widoku');
  assert.match(S254, /#topbar\.name-editing #render-wrap \{ display: none !important; \}/, 'edycja nazwy chowa render jak Widok');
});

test('S254: pasek nie przelewa sie na 360-390 px — ciasniejsze odstepy, tap 44 px', () => {
  assert.match(S254, /@media \(max-width: 400px\) \{[\s\S]*?#topbar \{ gap: 2px !important; row-gap: 4px !important; padding-left: calc\(4px \+ env\(safe-area-inset-left\)\) !important; padding-right: calc\(4px \+ env\(safe-area-inset-right\)\) !important; \}/);
  const tap = Number((CSS.match(/--tap:\s*(\d+)px/) || [])[1]);
  assert.ok(tap >= 44, '--tap >= 44');
  // rzad 1 na 360 px: ☰ 44 + nazwa + view 44 + render 44 + undo 2x44 + ⋯ 44 + 5*2 px gap + 8 px padding
  const fixed = tap + tap + tap + 2 * tap + tap + 5 * 2 + 8;
  assert.ok(fixed <= 360, 'stale elementy mieszcza sie w 360 px (' + fixed + ')');
  assert.ok(360 - fixed >= 60, 'nazwa projektu dostaje >= 60 px na 360 px (' + (360 - fixed) + ')');
  assert.ok(390 - fixed >= 90, 'nazwa projektu dostaje >= 90 px na 390 px');
  // ikony nadal 44x44 (tapowalne), wiec zaakceptowany zapas
  assert.match(S254, /#render-wrap > #render-btn \{ width: var\(--tap\) !important; height: var\(--tap\) !important;/);
});

test('S254: telefon w poziomie — render miedzy Widokiem (5) a cofaniem (6)', () => {
  const land = S254.slice(S254.indexOf('@media (pointer: coarse) and (max-width: 960px) and (max-height: 500px)'));
  assert.match(land, /#topbar #render-wrap \{ order: 5; \}/);
  assert.match(CSS, /#view-wrap \{ order: 5; \}/);
  assert.match(CSS, /#undo-group \{ order: 6; \}/);
  assert.match(CSS, /#btn-more \{ order: 7; \}/);
});

test('S254: menu trybow renderowania — duzy panel na dole ekranu, pozycje >= 44 px, etykiety widoczne', () => {
  assert.match(S254, /#render-wrap \.file-menu-items \{ position: fixed; left: 8px; right: 8px; top: auto; bottom: calc\(8px \+ env\(safe-area-inset-bottom\)\); width: auto; min-width: 0; max-width: none; max-height: 72dvh; overflow-y: auto; z-index: 95;/);
  assert.match(S254, /#render-wrap \.file-menu-items > button \{ min-height: var\(--tap\); padding: 9px 12px; font-size: 15px; \}/);
  assert.match(S254, /#render-wrap \.file-menu-items \.menu-main \{ font-size: 15px; \}/);
  assert.match(S254, /#render-wrap \.file-menu-items \.menu-sub \{ font-size: 12px; \}/);
  assert.match(S254, /#render-wrap #render-ray-sub button \{ min-height: var\(--tap\); font-size: 14px; \}/);
  assert.match(S254, /#render-wrap \.file-menu-items \.float-head \.float-btn \{ width: var\(--tap\); height: var\(--tap\); font-size: 17px; \}/);
  // 5 pozycji glownych w HTML (S265 + S259): Szybki / Normalny / HDRI / Foto / Raytracing — Szybki pierwszy
  const menu = HTML.slice(HTML.indexOf('id="render-menu"'), HTML.indexOf('id="btn-bw"'));
  for (const k of ['render.normal', 'render.fast', 'render.hdri', 'render.photo', 'render.raytracing']) {
    assert.ok(HTML.includes('data-i18n="' + k + '"'), 'klucz ' + k);
  }
  assert.equal((menu.match(/<button[^>]*(data-render="(normal|fast|hdri|photo)"|id="render-ray-item")/g) || []).length, 5, '5 glownych pozycji');
  const pFast = menu.indexOf('data-render="fast"');
  const pNormal = menu.indexOf('data-render="normal"');
  const pHdri = menu.indexOf('data-render="hdri"');
  const pPhoto = menu.indexOf('data-render="photo"');
  const pRay = menu.indexOf('id="render-ray-item"');
  assert.ok(pFast >= 0 && pNormal >= 0 && pHdri >= 0 && pPhoto >= 0 && pRay >= 0, '5 trybow w HTML');
  assert.ok(pFast < pNormal, 'S265: Szybki (bez swiatel) pierwszy, przed Normalnym');
  assert.ok(pNormal < pHdri && pHdri < pPhoto && pPhoto < pRay, 'kolejnosc: Normalny -> HDRI -> Foto -> Raytracing');
  assert.ok((menu.match(/class="menu-ico"/g) || []).length >= 5, 'S265: ikonki przy pozycjach menu (min. 5 trybow)');
});

test('S254: render-wrap zostaje w topbarze takze na telefonie — JS nie przenosi go do arkusza Wiecej', () => {
  const m = APP.match(/const moreNodes = \[([^\]]*)\]/);
  assert.ok(m, 'lista moreNodes w app.js');
  assert.ok(!m[1].includes('render-wrap'), 'moreNodes bez render-wrap');
  for (const id of ['tool-group', 'assist-wrap', 'grid-wrap', 'layer-wrap', 'btn-daynight', 'btn-cinema', 'btn-shot-png']) {
    assert.ok(m[1].includes("'" + id + "'"), 'moreNodes nadal zawiera ' + id);
  }
  assert.ok(!APP.includes("mobileMoreBody.appendChild($('render-wrap'))"), 'brak recznego przenoszenia');
  // render-wrap jest w HTML wewnatrz #topbar, zaraz po #view-wrap
  assert.ok(topbarHtml.includes('<div class="tb-menu" id="render-wrap">'), 'render-wrap w pasku');
  assert.ok(topbarHtml.indexOf('id="render-wrap"') > topbarHtml.indexOf('id="view-wrap"'), 'render po Widoku');
  assert.ok(topbarHtml.indexOf('id="render-wrap"') < topbarHtml.indexOf('id="view-rot-right"'), 'render przed strzalka obrotu (s184)');
  const moreHtml = HTML.slice(HTML.indexOf('id="mobile-more"'), HTML.indexOf('id="layout"'));
  assert.ok(!moreHtml.includes('render-wrap'), 'arkusz Wiecej nie zawiera render-wrap');
});

test('S254: i18n PL/EN — tryby renderowania maja etykiety (S259: HDRI)', () => {
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  for (const k of ['render.normal', 'render.fast', 'render.hdri', 'render.photo', 'render.raytracing']) {
    i18n.setLang('pl'); const pl = i18n.t(k);
    i18n.setLang('en'); const en = i18n.t(k);
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
  }
  i18n.setLang('pl');
});
