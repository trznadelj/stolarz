// S581: BACKLOG (2 pozycje z listy użytkownika 29.12)
// 1. Chodzenie (walk) takze w trybie Pokój (furniture) — to samo UI (pill #pres-nav / joystick na telefonie, paleta/WASD/V na desktopie).
// 2. Tap w strzalke przesuwania (gizmo) → liczbowe wpisanie dystansu: telefon num-sheet S473, desktop pole + Enter.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as numSheet from '../../public/js/num-sheet.js';
import { parseMoveDistance, moveDistLabel, MOVE_DIST_MAX } from '../../public/js/move-numeric.js';
import { applyMoveDistance } from '../../public/js/interaction-core.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const APP = readAppSrc();
const APP_JS = read('public/app.js');
const RT = read('public/js/app-runtime.js');
const SCENE = read('public/js/scene.js');
const POINTER = read('public/js/interaction-pointer.js');
const CORE = read('public/js/interaction-core.js');
const MOVE = read('public/js/move-numeric.js');
const URL_H = read('public/index.html');
const CSS = read('public/style.css');
const S581 = CSS.slice(CSS.lastIndexOf('/* === S581:'));

i18n.setLang('pl');

test('S581 (1a): chodzenie w Pokoju — pill #pres-nav i paleta Nawigacja widoczne w furniture, Rzut/Mebel koncza chod', () => {
  // applyPresNavUi: inPres obejmuje Pokój (pill + pozycje palety .nav-pres-only)
  assert.ok(APP.includes("const inPres = store.workMode === 'presentation' || store.workMode === 'furniture'; // S581: Orbita/Chodzenie takze w Pokoju (edytor)"), 'applyPresNavUi: Pokój z nav');
  assert.ok(APP.includes("if (m === 'walk' && inPres) scene.setWalkMode(true);"), 'S301/S334: przelacznik chodzenia bez zmian (inPres = Prezentacja lub Pokój)');
  assert.ok(APP.includes("nm.querySelectorAll('.nav-pres-only').forEach((el) => el.classList.toggle('hidden', !inPres));"), 'S264: paleta pokazuje Orbita/Chodzenie takze w Pokoju');
  assert.ok(APP.includes("const inPres = mode === 'presentation' || mode === 'furniture'; // S581: w Pokoju tez mozna chodzic (wlacznik w pill/palecie/V)"), 'syncPresNav: Pokój dozwolony');
  // S740: Pokój domyślnie Chodzenie (walk); Prezentacja nadal wg preferencji zapisanej
  assert.ok(APP.includes("if ((mode === 'furniture' || (mode === 'presentation' && readPresNavPref() === 'walk')) && !walking && !tv) { // S740: Pokoj domyslnie Chodzenie (walk); Prezentacja wg preferencji"), 'S740: Pokój domyślnie walk, Prezentacja wg preferencji');
  // S740: wyjście do Rzutu/Mebla kończy chodzenie; Pokój i Prezentacja zostają
  assert.ok(APP.includes("if (mode !== 'presentation' && mode !== 'furniture' && walking) { scene.setWalkMode(false); walking = false; } // S740:"), 'S740: wyjście do Rzutu/Mebla kończy chod');
  // long-press/kontekst nie łapie w chodzeniu
  assert.ok(APP.includes("isIgnored: () => scene.getView() === 'iso' || store.workMode === 'presentation' || (scene.isWalking && scene.isWalking()),"), 'ctx menu ignorowany w chodzeniu');
});

test('S581 (1b): scena i klawiatura — setWalkMode dozwolone w Pokoju, WASD/V w Pokoju, joystick bez zmian', () => {
  assert.ok(SCENE.includes("if (store.workMode !== 'presentation' && store.workMode !== 'furniture') return false; // S581: chodzenie takze w Pokoju (wylaczone w Rzucie/Meblu)"), 'setWalkMode: Prezentacja i Pokój (nie Rzut/Mebel)');
  // Rzut i Mebel nadal nie wchodzą w chodzenie
  assert.ok(!/store\.workMode !== 'presentation'[^\n]*&&[^\n]*plan/.test(SCENE.slice(SCENE.indexOf('export function setWalkMode'), SCENE.indexOf('export function setWalkMode') + 400)), 'brak plan w bramce chodu');
  assert.ok(RT.includes("if ((ctx.store.workMode === 'presentation' || ctx.store.workMode === 'furniture') && ctx.scene.isWalking && ctx.scene.isWalking()) { // S581: chodzenie takze w Pokoju"), 'WASD/strzalki w Pokoju');
  assert.ok(RT.includes("if (!inField && (ctx.store.workMode === 'presentation' || ctx.store.workMode === 'furniture') && e.code === 'KeyV' && !e.ctrlKey && !e.metaKey && !e.altKey) { // S581: V takze w Pokoju"), 'V przelacza Orbita/Chodzenie w Pokoju');
  assert.ok(RT.includes("e.preventDefault(); if (window.__presNavSet) window.__presNavSet(ctx.scene.isWalking() ? 'orbit' : 'walk'); return;"), 'S250/S264: V nadal uzywa __presNavSet');
  // to samo UI co w Prezentacji (pill + joystick + kucanie) — bez nowych elementow
  assert.ok(URL_H.includes('id="pres-nav"') && URL_H.includes('id="walk-ui"') && URL_H.includes('id="walk-joy"'), 'to samo UI (pill/joystick)');
  assert.ok(APP.includes("walkJoy.addEventListener('pointerdown', (e) => {\n      if (!scene.isWalking || !scene.isWalking()) return;"), 'joystick dziala w kazdym trybie, gdy walker jest aktywny');
  // CSS: w chodzeniu chowamy edytorskie panele/FAB (w Pokoju nie zaslaniaja sceny)
  assert.match(S581, /body\.walk-mode #left, body\.walk-mode #right, body\.walk-mode #fab-add, body\.walk-mode #sel-toolbar/, 'panele/FAB ukryte w walk-mode');
  assert.ok(!/mode-furniture[^\n]*#pres-nav[^\n]*display:\s*none/.test(CSS), 'brak reguly chowajacej pill w Pokoju na telefonie');
});

test('S581 (2a): parseMoveDistance — znak, przecinek, spacje, zakres ±50000, złe wpisy', () => {
  assert.equal(parseMoveDistance('150'), 150);
  assert.equal(parseMoveDistance('-150'), -150);
  assert.equal(parseMoveDistance('+50'), 50);
  assert.equal(parseMoveDistance('12,5'), 12.5);
  assert.equal(parseMoveDistance(' 100 '), 100);
  assert.equal(parseMoveDistance('0'), 0);
  assert.equal(parseMoveDistance('999999'), MOVE_DIST_MAX);
  assert.equal(parseMoveDistance('-999999'), -MOVE_DIST_MAX);
  assert.equal(parseMoveDistance(''), null);
  assert.equal(parseMoveDistance('abc'), null);
  assert.equal(parseMoveDistance('1e3'), null, 'bez notacji naukowej');
  assert.equal(parseMoveDistance('12.34.5'), null);
  assert.equal(parseMoveDistance(null), null);
  // etykieta
  assert.equal(moveDistLabel('x'), 'Przesuń wzdłuż X (mm)');
  assert.equal(moveDistLabel('y'), 'Przesuń wzdłuż Y (mm)');
  assert.equal(moveDistLabel('z', (k) => i18n.tIn(k, 'en')), 'Move along Z (mm)');
});

test('S581 (2b): applyMoveDistance — ten sam efekt co przeciagniecie strzalki (os X/Y/Z, grupa, undo)', () => {
  resetStore(store);
  i18n.setLang('pl');
  const mk = (id, x, y, z) => ({ id, type: 'panel', name: id, width: 100, height: 100, thickness: 18, transform: { x, y, z, rx: 0, ry: 0, rz: 0 } });
  store.state.elements = [mk('A', 100, 200, 300), mk('B', 10, 20, 30)];
  const md = { axis: 'x', members: [{ id: 'A', origX: 100, origY: 200, origZ: 300 }] };
  assert.equal(applyMoveDistance(md, 150), true, 'przesuniecie +150 po X');
  assert.deepEqual({ x: store.getEl('A').transform.x, y: store.getEl('A').transform.y, z: store.getEl('A').transform.z }, { x: 250, y: 200, z: 300 });
  assert.equal(store.getEl('B').transform.x, 10, 'inne elementy bez zmian');
  store.undo();
  assert.equal(store.getEl('A').transform.x, 100, 'undo przywraca pozycje');
  // oś Y i Z (znak ujemny)
  const mdY = { axis: 'y', members: [{ id: 'A', origX: 100, origY: 200, origZ: 300 }] };
  assert.equal(applyMoveDistance(mdY, -50), true);
  assert.equal(store.getEl('A').transform.y, 150);
  assert.equal(store.getEl('A').transform.x, 100);
  const mdZ = { axis: 'z', members: [{ id: 'A', origX: 100, origY: 200, origZ: 300 }] };
  assert.equal(applyMoveDistance(mdZ, 25), true);
  assert.equal(store.getEl('A').transform.z, 325);
  // grupa: wszystkie members przesuniete o ten sam dystans
  store.state.elements = [mk('A', 100, 0, 0), mk('B', 200, 0, 0)];
  const mdG = { axis: 'x', members: [{ id: 'A', origX: 100, origY: 0, origZ: 0 }, { id: 'B', origX: 200, origY: 0, origZ: 0 }] };
  assert.equal(applyMoveDistance(mdG, 100), true);
  assert.equal(store.getEl('A').transform.x, 200);
  assert.equal(store.getEl('B').transform.x, 300);
  // zero / zły dystans / brak members → false (bez undo)
  assert.equal(applyMoveDistance(md, 0), false);
  assert.equal(applyMoveDistance(md, NaN), false);
  assert.equal(applyMoveDistance(null, 100), false);
  assert.equal(applyMoveDistance({ axis: 'x', members: [] }, 100), false);
  // zaokrąglenie do 0,1 mm
  store.state.elements = [mk('A', 100, 0, 0)];
  assert.equal(applyMoveDistance({ axis: 'x', members: [{ id: 'A', origX: 100, origY: 0, origZ: 0 }] }, 10.26), true);
  assert.equal(store.getEl('A').transform.x, 110.3);
});

test('S581 (2c): tap w strzalke → openMoveDistanceInput (num-sheet na telefonie, pole na desktopie); wiring w pointer/core', () => {
  // pointer: po puszczeniu bez przeciagania (moved=false) otwiera pole dystansu z mdTap
  assert.ok(POINTER.includes("import { openMoveDistanceInput } from './move-numeric.js'; // S581:"), 'import openMoveDistanceInput');
  assert.ok(POINTER.includes("const mdTap = S.moveDrag; // S581: migawka do liczbowego wpisania dystansu po tapnieciu strzalki"), 'zapamietanie migawki');
  const iUpFn = POINTER.indexOf('export function onPointerUp');
  const iUp = POINTER.indexOf("if (S.moveDrag) {", iUpFn);
  const blk = POINTER.slice(iUp, iUp + 1400);
  assert.ok(blk.includes('const moved = finishMoveDrag();'), 'finishMoveDrag');
  const iElse = blk.indexOf('} else {');
  assert.ok(blk.indexOf('openMoveDistanceInput(') > iElse, 'pole otwierane tylko gdy nie przeciagnieto (tap)');
  assert.ok(blk.includes("if (store.tool === 'move' && typeof openMoveDistanceInput === 'function') {"), 'tylko narzedzie Przesun + bezpieczny guard');
  assert.ok(blk.includes("openMoveDistanceInput({ axis: mdTap.axis, value: '', onApply: (dist) => { if (typeof applyMoveDistance === 'function') { applyMoveDistance(mdTap, dist); clearGizmoHover(); } } });"), 'call z applyMoveDistance');
  // core: applyMoveDistance + import w pointer
  assert.ok(CORE.includes('export function applyMoveDistance(md, deltaRaw) {'), 'applyMoveDistance w interaction-core');
  assert.ok(POINTER.includes('import { applyMoveDistance, cancelPendingClick,'), 'pointer importuje applyMoveDistance');
  // move-numeric: num-sheet na telefonie, panel na desktopie
  assert.ok(MOVE.includes("import { createNumSheet, isNumSheetEnabled } from './num-sheet.js';"), 'num-sheet S473');
  assert.ok(MOVE.includes('const mobile = isNumSheetEnabled(win);'), 'telefon = num-sheet');
  assert.ok(MOVE.includes('if (sheet && sheet.open(inputEl)) return true;'), 'otwiera bottom-sheet (minus/pole/plus/Gotowe)');
  assert.ok(MOVE.includes("panelEl.id = 'move-dist-panel';"), 'panel desktopowy');
  assert.ok(MOVE.includes("inputEl.onkeydown = (ev) => {\n    if (!ev) return;\n    if (ev.key === 'Enter') { ev.preventDefault(); if (ev.stopPropagation) ev.stopPropagation(); commitMoveDistance(); }"), 'Enter zatwierdza (type-to-set)');
  assert.ok(MOVE.includes('try { inputEl.focus(); if (inputEl.select) inputEl.select(); } catch (e) {}'), 'desktop: auto-focus (mozna od razu pisac cyfry)');
  assert.ok(MOVE.includes("if (ev.key === 'Escape') { ev.preventDefault(); if (ev.stopPropagation) ev.stopPropagation(); pending = null; closeMoveDistanceUi(); }"), 'Esc anuluje');
  // num-sheet: pole move-dist z chipami
  assert.ok(numSheet.NUM_SHEET_FIELDS.includes('move-dist'), 'num-sheet obsluguje move-dist');
  assert.deepEqual(numSheet.chipsForField('move-dist', -50000, 50000), [-100, -10, 10, 100], 'chipy szybkich dystansow');
  // i18n PL/EN + parytet
  for (const k of ['move.dist.title', 'move.dist.ok', 'move.dist.cancel', 'move.dist.hint']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en') && i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, k + ' PL/EN');
    assert.notEqual(i18n.tIn(k, 'pl'), i18n.tIn(k, 'en'), k + ' PL != EN');
  }
  assert.equal(i18n.tIn('move.dist.ok', 'pl'), 'Przesuń');
  assert.equal(i18n.tIn('move.dist.cancel', 'en'), 'Cancel');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n');
});

test('S581 (2d): CSS S581 — panel dystansu 44 px, ukryty host num-sheet; blok tylko @media na najwyższym poziomie', () => {
  assert.ok(S581.length > 200, 'blok S581 w style.css');
  assert.match(S581, /\.move-dist-panel \{[^}]*position:\s*fixed;[^}]*z-index:\s*10050;/, 'panel nad overlayami');
  assert.match(S581, /\.move-dist-panel\.hidden \{ display:\s*none !important; \}/, 'ukrywanie');
  assert.match(S581, /\.move-dist-panel input \{[^}]*min-height:\s*44px;/, 'pole 44 px');
  assert.match(S581, /\.move-dist-panel button \{[^}]*min-height:\s*44px;/, 'przyciski 44 px');
  assert.match(S581, /#move-dist-host \{ display:\s*none !important; \}/, 'host num-sheet ukryty');
});
