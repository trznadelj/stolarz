// S247/S247b: mobilna belka w trybie Prezentacja — nazwa projektu widoczna, ale KROTKA (max 40vw/160px, ellipsis),
// przyciski po prawej (margin-left:auto), edycja nazwy po tapnieciu w kazdym trybie; brak martwych regul selecta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppSrc } from './app-src.mjs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const CSS = read('public/style.css');
const APP = readAppSrc();
const HTML = read('public/index.html');

const s168Start = CSS.indexOf('S168: dopracowanie interfejsu pod telefon');
const S168 = s168Start >= 0 ? CSS.slice(s168Start) : '';
const s245Start = CSS.indexOf('S245: ergonomia mobilna');
const S245 = s245Start >= 0 ? CSS.slice(s245Start) : '';

test('S247b: w Prezentacji nazwa projektu widoczna, krotka i z ellipsis (bez readOnly)', () => {
  assert.match(S168, /body\.mode-presentation #project-name \{[^}]*display:\s*block !important;[^}]*flex:\s*1 1 0 !important;[^}]*max-width:\s*min\(40vw, 160px\) !important;/);
  // stara regula ukrywajaca nazwe w Prezentacji juz nie istnieje
  assert.doesNotMatch(CSS, /body\.mode-presentation #project-name[^{]*\{[^}]*display:\s*none/);
  // S247b: nazwa nie jest juz tylko do odczytu i nie zajmuje pol ekranu
  assert.doesNotMatch(S168, /body\.mode-presentation #project-name \{[^}]*pointer-events:\s*none/);
  assert.ok(!APP.includes("pnModeEl.readOnly"), 'brak readOnly w Prezentacji');
  assert.ok(!APP.includes("if (pnEl.readOnly) return;"), 'focus dziala tez w Prezentacji');
  assert.ok(APP.includes("pnEl.addEventListener('focus', () => { const tb = $('topbar'); if (tb) tb.classList.add('name-editing'); })"), 'tapniecie nazwy wlacza pelna edycje');
  // S168: nazwa ma max-width z S245 (min(40vw,160px)); undo moze zostac ukryte
  assert.match(S168, /body\.mode-presentation #undo-group \{ display: none !important; \}/);
  assert.match(S168, /body\.mode-presentation #topbar > \.file-menu \{ order: -1; \}/);
  assert.match(S168, /body\.mode-presentation #view-wrap \{ order: 3; \}/);
  assert.match(S168, /body\.mode-presentation #btn-more \{ order: 4; \}/);
});

test('S247b: wolne miejsce zagospodarowane — przyciski po prawej (margin-left:auto), bez dziury', () => {
  // kazdy tryb: nazwa krotka (limit 40vw i 160px), ellipsis + overflow hidden
  assert.match(S245, /#project-name \{[^}]*order: 2; flex: 1 1 0 !important;[^}]*max-width: min\(40vw, 160px\);[^}]*text-overflow: ellipsis; overflow: hidden; white-space: nowrap;/);
  // view + undo + wiecej dosuniete do prawej
  assert.match(S245, /#view-wrap \{ order: 20; flex: none; margin-left: auto; \}/);
  // Prezentacja: nazwa nie rosnie ponad limit (brak max-width:none w spoczynku)
  assert.doesNotMatch(S168, /body\.mode-presentation #project-name \{[^}]*max-width:\s*none/);
  assert.match(S168, /body\.mode-presentation #project-name \{[^}]*max-width:\s*min\(40vw, 160px\) !important;/);
  // po tapnieciu nazwy (name-editing) pole rozszerza sie do pelnej edycji (wazniejsze niz limit Prezentacji)
  assert.match(S245, /#topbar\.name-editing #project-name \{ max-width: none !important; flex: 1 1 auto !important; \}/);
  assert.match(S245, /#topbar\.name-editing #view-wrap, #topbar\.name-editing #undo-group, #topbar\.name-editing #btn-more \{ display: none !important; \}/);
});

test('S247: pasek Prezentacji nie jest juz nowrap; S245 wrap i segmenty trybow dzialaja', () => {
  assert.doesNotMatch(CSS, /body\.mode-presentation #topbar \{[^}]*flex-wrap:\s*nowrap/);
  assert.match(S245, /#topbar \{[^}]*flex-wrap: wrap !important;/);
  assert.match(S245, /#mode-seg-mobile \{ display: grid !important; order: 50; flex: 0 0 100%;/);
  assert.doesNotMatch(CSS, /body\.mode-presentation #mode-seg-mobile[^{]*\{[^}]*display:\s*none/);
});

test('S247: martwe reguly selecta trybu w Prezentacji posprzatane', () => {
  assert.ok(!CSS.includes('body.mode-presentation #mode-select-mobile'), 'brak reguly order/flex dla ukrytego selecta');
  assert.match(S245, /#mode-group, #mode-select-mobile \{ display: none !important; \}/, 'select ukryty globalnie na telefonie');
  assert.ok(HTML.includes('id="mode-select-mobile"'));
  const T168 = read('scripts/tests/s168-mobile-ui.test.mjs');
  assert.ok(T168.includes('#mode-seg-mobile'), 's168 sprawdza segmenty');
  assert.ok(T168.includes('brak martwej reguly selecta w Prezentacji'));
  assert.match(CSS, /body\.mode-presentation #topbar > \.file-menu \{ order: -1; \}/);
});
