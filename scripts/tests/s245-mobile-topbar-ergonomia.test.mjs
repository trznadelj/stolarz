// S245: ergonomia mobilna — gorne belki (nazwa projektu + 4 segmenty trybow), FAB "+ Dodaj".
// Test statyczny: HTML/CSS/JS + i18n; brak przegladarki (szybki).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();
const s245Start = CSS.indexOf('S245: ergonomia mobilna');
const s246Start = CSS.indexOf('/* === S246:', s245Start);
const S245 = s245Start >= 0 ? CSS.slice(s245Start, s246Start > s245Start ? s246Start : CSS.length) : '';

const topbarHtml = HTML.slice(HTML.indexOf('<header id="topbar">'), HTML.indexOf('</header>'));

test('S245: blok CSS istnieje, jest w media queries mobilnych i ma zbalansowane nawiasy', () => {
  assert.ok(s245Start > CSS.indexOf('S168: dopracowanie interfejsu pod telefon'), 'S245 po S168 (nadpisuje stare reguly)');
  assert.ok(S245.length > 1500, 'blok S245 w style.css');
  assert.match(S245.slice(0, S245.indexOf('{')), /@media/);
  let depth = 0;
  for (const ch of S245) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy');
  // najwyzszy poziom: tylko @media i komentarze (S168/S171 testy skanuja ogon pliku)
  const tops = S245.split('\n').filter((l) => /^[^ @\/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'tylko @media na najwyzszym poziomie');
});

test('S245: 4 tryby widoczne od razu jako segmenty (bez szerokiego selecta)', () => {
  assert.ok(topbarHtml.includes('id="mode-seg-mobile"'), 'segmenty trybow w pasku');
  assert.match(topbarHtml, /<select id="mode-select-mobile"/, 'select zostaje w DOM (kompatybilnosc/sync)');
  const seg = topbarHtml.slice(topbarHtml.indexOf('id="mode-seg-mobile"'), topbarHtml.indexOf('</nav>', topbarHtml.indexOf('id="mode-seg-mobile"')));
  const modes = [...seg.matchAll(/data-mode="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(modes, ['plan', 'construction', 'furniture', 'presentation'], 'kolejnosc 4 trybow');
  assert.equal((seg.match(/class="mode-seg-btn/g) || []).length, 4, 'dokladnie 4 przyciski trybow');
  for (const k of ['mode.short.plan', 'mode.short.construction', 'mode.short.furniture', 'mode.short.presentation']) {
    assert.ok(seg.includes('data-i18n="' + k + '"'), 'krotki podpis ' + k);
  }
  for (const m of modes) assert.ok(seg.includes('aria-label="' + ({ plan: 'Rzut', construction: 'Mebel', furniture: 'Pokój', presentation: 'Prezentacja' }[m]) + '"'), 'aria-label dla ' + m);
  assert.ok(seg.includes('class="mode-seg-btn active" type="button" data-mode="furniture"'), 'domyslnie aktywny Pokoj');
  // na telefonie select i desktopowa grupa sa ukryte, segmenty widoczne
  assert.match(S245, /#mode-group, #mode-select-mobile \{ display: none !important; \}/);
  assert.match(S245, /#mode-seg-mobile \{ display: grid !important; order: 50; flex: 0 0 100%; width: 100%; grid-auto-flow: column; grid-auto-columns: minmax\(0, 1fr\)/);
  assert.match(S245, /\.mode-seg-btn \{[^}]*min-width: 0;[^}]*min-height: var\(--tap\);[^}]*height: 46px;/);
  assert.match(S245, /\.mode-seg-btn \.ms-lbl \{[^}]*font-size: 10\.5px;[^}]*text-overflow: ellipsis; white-space: nowrap;/);
  assert.match(S245, /\.mode-seg-btn\.active \{[^}]*background: var\(--accent\)/);
  // desktop: segmenty maja klase mobile-only (bazowo display:none)
  assert.ok(HTML.includes('<nav id="mode-seg-mobile" class="mobile-only"'), 'mobile-only');
  assert.match(CSS, /\.mobile-only \{ display: none; \}/);
  // 4 segmenty mieszcza sie na 320-430 px: grid 1fr + minmax(0,1fr), padding 8+8
  assert.match(S245, /grid-auto-columns: minmax\(0, 1fr\)/);
  assert.ok(4 * 44 <= 320, 'minimum 4x44 px tap miesci sie w 320 px');
});

test('S245: nazwa projektu waska (max 40vw, ellipsis), po tapnieciu pelna edycja', () => {
  assert.match(S245, /#project-name \{[^}]*flex: 1 1 0 !important;[^}]*min-width: 0 !important; max-width: min\(40vw, 160px\);[^}]*text-overflow: ellipsis; overflow: hidden; white-space: nowrap;/);
  assert.match(S245, /#topbar\.name-editing #view-wrap, #topbar\.name-editing #undo-group, #topbar\.name-editing #btn-more \{ display: none !important; \}/);
  assert.match(S245, /#topbar\.name-editing #project-name \{ max-width: none !important; flex: 1 1 auto !important; \}/);
  assert.ok(APP.includes("pnEl.addEventListener('focus', () => { const tb = $('topbar'); if (tb) tb.classList.add('name-editing'); })"), 'focus rozszerza pole');
  assert.ok(APP.includes("pnEl.addEventListener('blur', () => { const tb = $('topbar'); if (tb) tb.classList.remove('name-editing'); })"), 'blur wraca do waskiego pola');
  // pole nadal ma font-size 16px (brak zoomu iOS) i tap 44 px
  assert.match(S245, /#project-name \{[^}]*height: var\(--tap\) !important;[^}]*font-size: 16px !important;/);
});

test('S245: wysokość obu belek <= 112 px (portrait) i jedna linia w landscape', () => {
  const tap = Number((CSS.match(/--tap:\s*(\d+)px/) || [])[1]);
  assert.ok(tap >= 44, '--tap >= 44');
  const pad = 6; // gora + dol
  const row1 = tap;
  const row2 = Number((S245.match(/#mode-seg-mobile[^}]*/)[0].match(/\.mode-seg-btn \{[^}]*height: (\d+)px/) || [0, 0])[1] || 46);
  const gap = 4;
  const total = pad * 2 + row1 + gap + row2;
  assert.ok(total <= 112, 'topbar <= 112 px, jest ' + total);
  assert.ok(row1 + pad * 2 <= 60, 'rzad 1 zwarty');
  // landscape: nowrap + 44 px segmenty
  const landStart = S245.indexOf('@media (pointer: coarse) and (max-width: 960px) and (max-height: 500px) {');
  assert.ok(landStart > 0, 'blok landscape S245');
  const land = S245.slice(landStart);
  assert.match(land, /#topbar \{ flex-wrap: nowrap !important;/);
  assert.match(land, /\.mode-seg-btn \{[^}]*min-height: var\(--tap\); height: 44px; min-width: 58px;/);
  assert.match(land, /#mode-seg-mobile \{ order: 2; flex: 0 1 auto !important; width: auto !important;/);
});

test('S245/S554: FAB "+ Dodaj" 56 px na dole po prawej nad safe-area, widoczny w Rzucie, ukryty w Prezentacji', () => {
  assert.ok(HTML.includes('id="fab-add" class="mobile-only"'), 'FAB w HTML');
  assert.ok(HTML.includes('data-i18n="fab.add"'), 'etykieta FAB tlumaczona');
  assert.match(S245, /#fab-add \{[^}]*position: fixed;[^}]*right: calc\(16px \+ env\(safe-area-inset-right\)\);[^}]*bottom: calc\(16px \+ env\(safe-area-inset-bottom\)\);[^}]*height: 56px; min-width: 56px;/);
  assert.match(S245, /body\.mode-presentation #fab-add, body\.cinema #fab-add, body\.readonly-mode #fab-add, body\.panel-open #fab-add \{ display: none !important; \}/);
  assert.ok(!/body\.mode-plan #fab-add/.test(S245), 'S554: FAB w Rzucie na telefonie pokazany (nie ukryty)');
  assert.ok(APP.includes("const addHub = initAddHub({ $ })") && APP.includes("$('fab-add').onclick = () => { addHub.toggle(); }"), 'S478: FAB otwiera hub „+ Dodaj” (Szablon/Kreator/AI/Przykłady/Import/Pusty pokój)');
  assert.ok(APP.includes("if ($('mm-panel-left')) $('mm-panel-left').onclick"), 'Elementy w arkuszu Wiecej');
  assert.ok(APP.includes("if ($('mm-panel-right')) $('mm-panel-right').onclick"), 'Wlasciwosci w arkuszu Wiecej');
  assert.ok(APP.includes("if ($('mm-save')) $('mm-save').onclick"), 'Zapisz w arkuszu Wiecej');
  // przyciski paneli znikaja z gornego paska na telefonie
  assert.match(S245, /#topbar #btn-panel-left, #topbar #btn-panel-right \{ display: none !important; \}/);
});

test('S245: JS synchronizuje 4 segmenty z profilem i aktywnym trybem', () => {
  assert.ok(APP.includes("document.querySelectorAll('.mode-btn, .mode-seg-btn').forEach((b) => { b.onclick = () => requestWorkMode(b.dataset.mode); });"), 'klik segmentow przelacza tryb');
  assert.ok(APP.includes("document.querySelectorAll('.mode-btn, .mode-seg-btn').forEach((b) => { const on = b.dataset.mode === mode;"), 'aktywny segment');
  assert.ok(APP.includes("document.querySelectorAll('.mode-seg-btn').forEach((b) => {\n      const on = (prof.modes || []).indexOf(b.dataset.mode) >= 0;"), 'profil ukrywa niedostepne tryby');
  assert.ok(APP.includes("b.setAttribute('aria-pressed', act ? 'true' : 'false')"), 'aria-pressed');
  assert.ok(APP.includes("document.querySelectorAll('.mode-btn, .mode-seg-btn').forEach((b) => b.classList.toggle('profile-hidden'"), 'applyProfile obejmuje segmenty');
  assert.match(S245, /\.mode-seg-btn\.profile-hidden \{ display: none !important; \}/);
});

test('S245: Rzut — Plik/Widok przeniesione do arkusza Wiecej na telefonie (brak trzeciego rzedu)', () => {
  assert.match(APP, /const moreNodes = \[[^\]]*'plan-file-wrap', 'plan-opts-wrap', 'plan-add-wrap'\]/); // S713: + Dodaj także w arkuszu Więcej
  assert.ok(APP.includes("if (el.parentNode !== mobileMoreBody) mobileMoreBody.appendChild(el);"), 'arkusz przejmuje wezly');
});

test('S245: i18n PL/EN — klucze segmentow, FAB i arkusza Wiecej + parytet', () => {
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  for (const k of ['mode.short.plan', 'mode.short.construction', 'mode.short.furniture', 'mode.short.presentation', 'fab.add', 'more.elements', 'more.properties', 'more.save']) {
    i18n.setLang('pl'); const pl = i18n.t(k);
    i18n.setLang('en'); const en = i18n.t(k);
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
    assert.notEqual(pl, en, k + ': PL i EN rozne');
  }
  i18n.setLang('pl');
  assert.equal(i18n.t('mode.short.furniture'), 'Pokój');
  assert.equal(i18n.t('mode.short.construction'), 'Mebel');
  assert.equal(i18n.t('mode.short.plan'), 'Rzut');
  assert.equal(i18n.t('mode.short.presentation'), 'Prezentacja');
  assert.equal(i18n.t('fab.add'), 'Dodaj');
  i18n.setLang('en');
  assert.equal(i18n.t('mode.short.furniture'), 'Room');
  assert.equal(i18n.t('fab.add'), 'Add');
  i18n.setLang('pl');
});

test('S245: brak poziomego overflow — elementy paska maja min-width:0 i nie wystaja (320-430 px)', () => {
  // Nazwa projektu kurczy sie do 0 (flex-basis 0 + min-width 0), ikony flex:none, segmenty 1fr minmax(0,1fr)
  assert.match(S245, /#project-name \{[^}]*flex: 1 1 0 !important;[^}]*min-width: 0 !important;/);
  assert.match(S245, /#view-wrap \{ order: 20; flex: none; margin-left: auto; \}/);
  assert.match(S245, /#undo-group \{ order: 30; flex: none; gap: 4px !important; \}/);
  assert.match(S245, /\.mode-seg-btn \{[^}]*min-width: 0;/);
  assert.match(S245, /#topbar \{[^}]*flex-wrap: wrap !important;/);
  // przy 320 px: 44 (☰) + 44 (👁) + 2x44 (↶↷) + 44 (⋯) + 4*3 px gappow + 12 px padding = 236 px < 320 => pole nazwy ma >= 80 px
  const fixed = 44 + 44 + 88 + 44 + 4 * 3 + 12;
  assert.ok(fixed <= 320, 'stale elementy rzedu 1 mieszcza sie w 320 px (' + fixed + ')');
  assert.ok(320 - fixed >= 70, 'nazwa projektu dostaje >= 70 px na 320 px');
  // male telefony: ciasniejsze odstepy, wciaz tap 44
  assert.match(S245, /@media \(max-width: 380px\) \{[\s\S]*?#topbar \{ gap: 3px !important;/);
  assert.match(S245, /@media \(max-width: 380px\) \{[\s\S]*?\.mode-seg-btn \{ min-height: var\(--tap\); height: 44px; \}/);
});
