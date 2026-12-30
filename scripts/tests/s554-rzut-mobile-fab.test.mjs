// S554: Rzut na telefonie — bez zbednych przyciskow zoomu (+/-/reset), z FAB „+ Dodaj" (hub S478).
// Desktop zostaje z przyciskami zoomu; Prezentacja nadal bez FAB.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();
const s245Start = CSS.indexOf('S245: ergonomia mobilna');
const s246Start = CSS.indexOf('/* === S246:', s245Start);
const S245 = s245Start >= 0 ? CSS.slice(s245Start, s246Start > s245Start ? s246Start : CSS.length) : '';
const BEFORE = s245Start >= 0 ? CSS.slice(0, s245Start) : CSS;
const AFTER = s245Start >= 0 ? CSS.slice(s246Start > s245Start ? s246Start : s245Start + 1) : '';

test('S554: na telefonie w Rzucie zbedny #plan-zoom-ctl jest ukryty, desktop zostaje', () => {
  assert.ok(s245Start > 0 && S245.length > 1500, 'blok mobilny S245 w style.css');
  assert.match(S245, /body\.mode-plan #plan-zoom-ctl \{ display: none !important; \}/, 'S554: przyciski +/-/reset ukryte w Rzucie na mobile');
  assert.equal((CSS.match(/body\.mode-plan #plan-zoom-ctl/g) || []).length, 1, 'ukrycie zoom-ctl tylko raz (w bloku mobilnym)');
  assert.ok(!AFTER.includes('body.mode-plan #plan-zoom-ctl'), 'poza blokiem mobilnym brak ukrycia (desktop zostaje)');
  assert.match(CSS, /\.plan-zoom-ctl \{[^}]*display:\s*flex/, 'desktop: .plan-zoom-ctl nadal widoczny (flex, bez !important)');
  assert.ok(!/^\.plan-zoom-ctl\s*\{[^}]*display:\s*none/m.test(CSS), 'brak globalnego ukrycia plan-zoom-ctl');
  assert.ok(HTML.includes('id="plan-zoom-ctl"') && HTML.includes('id="plan-zoom-reset"'), 'S686: zostaje sam reset (desktop)');
  assert.ok(!HTML.includes('id="plan-zoom-in"') && !HTML.includes('id="plan-zoom-out"'), 'S686: przyciski +/- usunięte');
});

test('S554: na telefonie w Rzucie FAB „+ Dodaj" jest widoczny (znika tylko w Prezentacji i pozostalych trybach)', () => {
  assert.ok(HTML.includes('id="fab-add" class="mobile-only"'), 'FAB w HTML (mobile-only)');
  assert.ok(!/body\.mode-plan #fab-add/.test(CSS), 'S554: brak reguly ukrywajacej FAB w Rzucie');
  assert.match(S245, /body\.mode-presentation #fab-add, body\.cinema #fab-add, body\.readonly-mode #fab-add, body\.panel-open #fab-add \{ display: none !important; \}/, 'FAB ukryty w Prezentacji, kinie, read-only i przy otwartym panelu');
  assert.match(BEFORE, /\.mobile-only \{ display: none; \}/, 'desktop: .mobile-only ukrywa FAB');
  assert.match(CSS, /@media \(max-width: 820px\)[\s\S]{0,400}\.mobile-only \{ display: inline-flex; \}/, 'mobile: .mobile-only pokazuje FAB');
});

test('S554: FAB w Rzucie otwiera hub Dodaj (S478) i nie koliduje z dolnymi elementami', () => {
  assert.ok(APP.includes("import { initAddHub } from './js/add-hub.js'"), 'import huba Dodaj');
  assert.ok(APP.includes("$('fab-add').onclick = () => { addHub.toggle(); }"), 'FAB → addHub.toggle()');
  assert.ok(HTML.includes('id="add-hub"') && HTML.includes('id="ah-template"') && HTML.includes('id="ah-kitchen"'), 'hub Dodaj z kaflami w HTML');
  const zFab = CSS.match(/#fab-add \{[^}]*z-index:\s*(\d+)/);
  const zHub = CSS.match(/#add-hub \{[^}]*z-index:\s*(\d+)/);
  assert.ok(zFab && zHub, 'z-index FAB i huba znane');
  assert.ok(Number(zHub[1]) > Number(zFab[1]), 'hub Dodaj (z=' + (zHub && zHub[1]) + ') nad FAB (z=' + (zFab && zFab[1]) + ')');
  // dolne elementy w Rzucie na telefonie nie wchodza pod FAB (prawy dolny rog 56px + 16px)
  assert.match(S245, /body\.mode-plan #plan-full \.plan-hint \{ right: calc\(84px \+ env\(safe-area-inset-right\)\); \}/, 'podpowiedz rzutu nie wchodzi pod FAB');
  assert.match(S245, /body\.mode-plan \.plan-opening-panel \{ bottom: calc\(84px \+ env\(safe-area-inset-bottom\)\); \}/, 'panel otworu/sciany w Rzucie nad FAB');
  assert.match(CSS, /\.undo-fab\.mobile-only \{[^}]*left: calc\(16px \+ env\(safe-area-inset-left\)\)/, 'Cofnij zostaje po lewej (brak kolizji z FAB po prawej)');
  assert.match(S245, /body\.panel-open #fab-add \{ display: none !important; \}/, 'otwarcie dolnego panelu (panel-open) chowa FAB');
});

test('S554: FAB jest juz podpiety pod i18n i aria (bez zmian), a plan-zoom-ctl nie jest chowany w JS', () => {
  assert.match(HTML, /id="fab-add"[^>]*aria-label="Dodaj element"/, 'aria-label FAB');
  assert.match(HTML, /id="fab-add"[^>]*>[\s\S]{0,120}data-i18n="fab\.add"/, 'etykieta FAB z i18n');
  assert.ok(!/plan-zoom-ctl[^\n]*classList\.(add|toggle)\('hidden'\)/.test(APP), 'JS nie chowa zoom-ctl na stale');
  assert.match(APP, /body\.classList\.toggle\('mode-plan'|classList\.toggle\('mode-plan'/, 'JS przelacza klase mode-plan');
});
