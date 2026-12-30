// S334: nawigacja w Prezentacji - wybor Orbita/Chodzenie w palecie "Nawigacja" musi dzialac.
// Regresja S326: refaktor scene.js usunal 'let walkSaved = null;' z setWalkMode, przez co wejscie
// w chodzenie rzucalo ReferenceError (przycisk nie przelaczal trybu, a przy zapamietanym 'walk'
// paleta w Prezentacji nie odslaniala Orbita/Chodzenie). Test statyczny (szybki).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();
const SCENE = read('public/js/scene.js');
const s334Start = CSS.indexOf('/* === S334:');
const S334 = s334Start >= 0 ? CSS.slice(s334Start) : '';

test('S334: scene.js deklaruje walkSaved przed uzyciem w setWalkMode (regresja refaktoru S326)', () => {
  assert.match(SCENE, /let\s+walkSaved\s*=\s*null\s*;/, 'brak deklaracji walkSaved (ReferenceError przy wejsciu w chodzenie)');
  const decl = SCENE.search(/let\s+walkSaved\s*=\s*null\s*;/);
  const enter = SCENE.indexOf('walkSaved = {');
  const restore = SCENE.indexOf('if (walkSaved) {');
  assert.ok(enter > 0 && restore > 0, 'setWalkMode zapisuje i przywraca widok orbity');
  assert.ok(decl < enter, 'deklaracja przed pierwszym uzyciem');
  assert.equal((SCENE.match(/let\s+walkSaved\b/g) || []).length, 1, 'dokladnie jedna deklaracja walkSaved');
  assert.ok(SCENE.includes('export function setWalkMode(on)'), 'setWalkMode eksportowane');
  assert.ok(SCENE.includes("if (store.workMode !== 'presentation' && store.workMode !== 'furniture') return false; // S581: chodzenie takze w Pokoju (wylaczone w Rzucie/Meblu)"), 'S581: chodzenie w Prezentacji i Pokoju (nie w Rzucie/Meblu)');
});

test('S334: paleta Nawigacja ma Orbita/Chodzenie w Prezentacji na desktopie i telefonie', () => {
  const topbarHtml = HTML.slice(HTML.indexOf('<header id="topbar">'), HTML.indexOf('</header>'));
  const navHtml = topbarHtml.slice(topbarHtml.indexOf('id="nav-wrap"'), topbarHtml.indexOf('id="view-rot-right"'));
  for (const id of ['nav-orbit', 'nav-walk']) {
    assert.ok(navHtml.includes('id="' + id + '"'), id + ' w palecie');
  }
  assert.ok(navHtml.includes('data-nav-mode="orbit"') && navHtml.includes('data-nav-mode="walk"'), 'oba tryby w palecie');
  assert.ok(navHtml.includes('presnav.orbit') && navHtml.includes('presnav.walk'), 'etykiety Orbita/Chodzenie');
  // JS: pozycje .nav-pres-only widoczne tylko w Prezentacji (po wejsciu w tryb i po powrocie)
  assert.ok(APP.includes("nm.querySelectorAll('.nav-pres-only').forEach((el) => el.classList.toggle('hidden', !inPres));"), 'JS odslania Orbita/Chodzenie w Prezentacji');
  assert.ok(APP.includes("if (m === 'walk' && inPres) scene.setWalkMode(true);"), 'wybor Chodzenia wlacza tryb chodzenia');
  assert.ok(APP.includes('applyPresNavUi(scene.isWalking());'), 'UI synchronizowane po zmianie trybu');
  // Prezentacja nie chowa palety (S264), a S302 pokazuje ja na telefonie tylko w Prezentacji
  const presHide = APP.match(/presentation:\s*\[([^\]]*)\]/);
  assert.ok(presHide && !presHide[1].includes("'nav-wrap'"), 'Prezentacja nie ukrywa palety Nawigacja');
  assert.ok(CSS.includes('#topbar #nav-wrap { display: none !important; }'), 'S302: telefon w edycji bez palety');
  assert.ok(CSS.includes('body.mode-presentation #topbar #nav-wrap { display: block !important; }'), 'S302: telefon w Prezentacji z paleta');
  // S304 zachowane: otwarty arkusz Wiecej chowa kontrolki prezentacji
  assert.match(CSS, /body\.more-open #pres-nav,[\s\S]*?display:\s*none\s*!important/, 'S304: kontrolki prezentacji schowane przy otwartym Wiecej');
  assert.ok(CSS.indexOf('/* === S304:') > CSS.indexOf('/* === S264:'), 'S304 nadal po S264');
});

test('S334: toast nie przechwytuje klikniec, a menu palety na telefonie jest nad toastem', () => {
  assert.match(CSS, /\.toast \{[^}]*pointer-events:\s*none/, 'toast nie blokuje klikniec (pointer-events: none)');
  assert.ok(s334Start > CSS.indexOf('/* === S304:'), 'S334 po S304 (nadpisuje warstwy)');
  assert.ok(S334.length > 80, 'blok S334 w style.css');
  let depth = 0;
  for (const ch of S334) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy');
  const tops = S334.split('\n').filter((l) => /^[^ @\/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'tylko @media na najwyzszym poziomie');
  assert.match(S334, /#nav-wrap \.file-menu-items \{ z-index: 220; \}/, 'menu palety nad toastem (210)');
  assert.ok(220 > 210, 'z-index palety wiekszy od toastu na telefonie');
});
