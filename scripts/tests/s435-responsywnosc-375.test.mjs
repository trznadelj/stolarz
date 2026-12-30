// S435: audyt responsywności 375x812 / 390x844 - pasek narzędzi (Wyciągnij/Ołówek/Linia/Metr) w arkuszu "Więcej"
// nie może wychodzić za ekran: 8 przycisków w siatce 4 kolumn (2 wiersze), kafle 83x49 px >= 44 px, bez poziomego overflow.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const CSS = read('public/style.css');
const S435 = CSS.slice(CSS.indexOf('/* === S435:'));
const quick = HTML.slice(HTML.indexOf('id="tool-quick"'), HTML.indexOf('id="axis-lock"'));
const moreBody = HTML.slice(HTML.indexOf('id="mobile-more"'), HTML.indexOf('id="layout"'));

test('S435 (1): blok CSS w media query mobile — desktop nietkniety', () => {
  assert.ok(S435.length > 100, 'blok S435 istnieje w style.css');
  const at = S435.indexOf('@media (max-width: 820px), (pointer: coarse) and (max-width: 960px) and (max-height: 500px)');
  assert.ok(at > 0, 'blok S435 otwiera media query mobile (820px / coarse landscape)');
  assert.ok(!/^[^{}]*\{[^{}]*\}/.test(S435.slice(S435.indexOf('*/') + 2, at).trim()), 'przed @media nie ma regul globalnych');
  assert.equal((S435.match(/\{/g) || []).length, (S435.match(/\}/g) || []).length, 'nawiasy zbalansowane');
  assert.ok(CSS.includes('#tool-quick { display: flex; align-items: center; gap: 2px; }'), 'bazowy pasek quick na desktopie bez zmian (flex)');
});

test('S435 (2): #tool-quick w arkuszu "Więcej" to siatka 4 kolumn na całą szerokość', () => {
  assert.match(S435, /\.mobile-more-body #tool-group #tool-quick \{[^}]*grid-column: 1 \/ -1/);
  assert.match(S435, /\.mobile-more-body #tool-group #tool-quick \{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(S435, /\.mobile-more-body #tool-group #tool-quick \{[^}]*display: grid !important/);
  assert.match(S435, /\.mobile-more-body #tool-group #tool-quick \{[^}]*order: 9/);
  assert.match(S435, /\.mobile-more-body #tool-group \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});

test('S435 (3): kafle narzędzi <= szerokość kolumny, >= 44 px, etykieta z wielokropkiem', () => {
  assert.match(S435, /\.mobile-more-body #tool-quick \.tb-quick-btn \{[^}]*width: 100%/);
  assert.match(S435, /\.mobile-more-body #tool-quick \.tb-quick-btn \{[^}]*min-width: 0/);
  assert.match(S435, /\.mobile-more-body #tool-quick \.tb-quick-btn \{[^}]*min-height: var\(--tap\)/);
  assert.match(S435, /\.mobile-more-body #tool-quick \.tb-quick-btn \{[^}]*flex-direction: column/);
  assert.match(S435, /\.mobile-more-body #tool-quick \.tb-quick-btn \.tb-label \{[^}]*display: block !important/);
  assert.match(S435, /\.mobile-more-body #tool-quick \.tb-quick-btn \.tb-label \{[^}]*text-overflow: ellipsis/);
  assert.ok(CSS.includes('--tap: 44px'), 'zmienna --tap = 44 px');
});

test('S435 (4): 8 narzędzi (w tym Ołówek, Wyciągnij, Linia, Metr) = 2 wiersze x 4 kolumny, mieszczą się w 375 i 390', () => {
  const ids = ['toolq-move', 'toolq-resize', 'toolq-rotate', 'toolq-pencil', 'toolq-pushpull', 'toolq-guide', 'toolq-line', 'toolq-measure'];
  for (const id of ids) assert.ok(quick.includes('id="' + id + '"'), 'przycisk ' + id);
  assert.equal((quick.match(/class="tb-quick-btn"/g) || []).length, ids.length, 'dokładnie 8 przycisków paska quick');
  assert.equal(ids.length % 4, 0, '8 / 4 kolumny = 2 pełne wiersze');
  // padding arkusza: .mobile-more-body { padding: 10px 12px ... } -> 12+12 px; gap siatki quick: 6 px
  const col = (w) => (w - 24 - 3 * 6) / 4;
  assert.ok(col(375) >= 44, 'kolumna w 375 px = ' + col(375).toFixed(2) + ' px >= 44 px');
  assert.ok(col(390) >= 44, 'kolumna w 390 px = ' + col(390).toFixed(2) + ' px >= 44 px');
  assert.ok(CSS.includes('padding: 10px 12px calc(16px + env(safe-area-inset-bottom))'), 'padding arkusza 12 px w poziomie (zgodny z obliczeniem)');
  assert.match(S435, /gap: 6px/, 'gap siatki quick 6 px (zgodny z obliczeniem)');
});

test('S435 (5): arkusz "Więcej" istnieje, a app.js przenosi tam #tool-group na telefonie', () => {
  assert.ok(moreBody.includes('id="mobile-more-body"'), 'kontener arkusza Więcej');
  assert.ok(APP.includes("const moreNodes = ['tool-group'"), '#tool-group przenoszony do arkusza');
  assert.ok(APP.includes("moreNodes.forEach((el) => {"), 'syncMobileMore przenosi węzły');
  assert.ok(APP.includes("mobileMoreBody.appendChild(el)"), 'appendChild do mobile-more-body');
});

test('S435 (6): etykiety PL/EN narzędzi paska quick (paritet)', () => {
  const keys = ['tool.move', 'tool.resize', 'tool.rotate', 'tool.pencil', 'tool.pushpullTitle', 'tool.guideTitle', 'tool.lineTitle', 'tool.measure'];
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k, 'PL ' + k);
    assert.ok(en && en !== k, 'EN ' + k);
  }
});

test('S435 (7): X okna „Zgłoś uwagę” ma min. 44 px na telefonie', () => {
  assert.match(S435, /\.fb-close \{ min-width: 44px; min-height: 44px; \}/);
});
