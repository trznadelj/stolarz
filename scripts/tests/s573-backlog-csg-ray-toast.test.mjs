// S573: BACKLOG (3 pozycje)
// 1. Operacje logiczne CSG — pasek Suma / Odejmij (A−B) / Przecięcie przy >= 2 zaznaczonych bryłach (+ multi-select na telefonie).
// 2. Raytracing na telefonie — opcje ray-* i podmenu Raytracing ukryte bez wsparcia (Android / brak WebGL2 / slaby GPU), bez alertu.
// 3. Toast po Paczka ZIP — „Paczka ZIP pobrana” nad oknem, wymuszony inline !important na 4 s.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as csgOps from '../../public/js/csg-ops.js';
import * as perfAuto from '../../public/js/perf-auto.js';
import { boolSelection, boolBarVisible, addToBoolSelection, boolBarOrderText, updateBoolBar } from '../../public/js/bool-bar.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = read('public/app.js');
const RT = read('public/js/app-runtime.js');
const PKG = read('public/js/pkg-toast.js');
const S573 = CSS.slice(CSS.lastIndexOf('/* === S573:'));

i18n.setLang('pl');

test('S573 (1a): pasek CSG w DOM — Suma / A−B / Przecięcie + podpowiedź kolejności A, B; domyślnie ukryty', () => {
  const bar = HTML.slice(HTML.indexOf('<div id="bool-bar"'), HTML.indexOf('<button id="btn-cinema-exit"'));
  assert.ok(bar.includes('id="bool-bar"'), 'pasek bool-bar w index.html');
  assert.match(bar, /class="bool-bar hidden"/, 'domyslnie ukryty (JS pokazuje przy >= 2 bryłach)');
  assert.equal((bar.match(/data-bool="/g) || []).length, 3, '3 operacje: union / diff / intersect');
  for (const op of ['union', 'diff', 'intersect']) {
    assert.ok(bar.includes('data-bool="' + op + '"'), 'przycisk ' + op);
    assert.ok(bar.includes('data-i18n="bool.ui.' + op + '"'), 'etykieta i18n ' + op);
    assert.ok(bar.includes('data-i18n-title="bool.ui.' + op + 'Title"'), 'tooltip i18n ' + op);
  }
  assert.ok(bar.includes('id="bool-bar-hint"'), 'podpowiedz kolejnosci A, B');
  assert.ok(bar.includes('data-i18n-title="bool.ui.hint"'), 'tooltip podpowiedzi (Ctrl+klik / dlugie przytrzymanie)');
  // i18n PL/EN
  assert.equal(i18n.tIn('bool.ui.union', 'pl'), 'Suma');
  assert.equal(i18n.tIn('bool.ui.diff', 'pl'), 'A−B');
  assert.equal(i18n.tIn('bool.ui.intersect', 'pl'), 'Przecięcie');
  assert.equal(i18n.tIn('bool.ui.union', 'en'), 'Union');
  assert.equal(i18n.tIn('bool.ui.intersect', 'en'), 'Intersect');
  assert.match(i18n.tIn('bool.ui.diffTitle', 'pl'), /A − B.*pierwszy zaznaczony.*drugi/);
  assert.match(i18n.tIn('bool.ui.diffTitle', 'en'), /A − B.*first selected.*second/);
  assert.ok(i18n.tIn('bool.ui.order', 'pl').includes('{a}') && i18n.tIn('bool.ui.order', 'pl').includes('{b}'));
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet PL/EN: ' + JSON.stringify({ pl: par.missingInPl, en: par.missingInEn }));
});

test('S573 (1b): widoczność paska — >= 2 bryły w Meblu/Pokoju (bez zaznaczonej grupy), nie w Rzucie/Prezentacji', () => {
  const els = [{ id: 'A', type: 'panel', name: 'Płyta A' }, { id: 'B', type: 'panel', name: 'Płyta B' }, { id: 'C', type: 'panel', name: 'Płyta C' }];
  const s = (ms, mode, pg) => ({ workMode: mode || 'construction', multiSelect: ms, pickedGroup: !!pg, state: { elements: els } });
  assert.deepEqual(boolSelection(s(['A', 'B', 'A', 'X'])), ['A', 'B'], 'kolejnosc + dedup + tylko istniejace');
  assert.equal(boolBarVisible(s(['A'])), false, '1 bryła → ukryty');
  assert.equal(boolBarVisible(s(['A', 'B'])), true, '2 bryły w Meblu → widoczny');
  assert.equal(boolBarVisible(s(['A', 'B', 'C'])), true, '3 bryły → widoczny (uzywane pierwsze 2)');
  assert.equal(boolBarVisible(s(['A', 'B'], 'furniture')), true, 'Pokój → widoczny');
  assert.equal(boolBarVisible(s(['A', 'B'], 'plan')), false, 'Rzut → ukryty');
  assert.equal(boolBarVisible(s(['A', 'B'], 'presentation')), false, 'Prezentacja → ukryta');
  assert.equal(boolBarVisible(s(['A', 'B'], 'construction', true)), false, 'cała grupa (pickedGroup) → ukryty');
  // kolejność A, B: pierwszy zaznaczony = A, drugi = B
  assert.deepEqual(addToBoolSelection(['A'], 'A', 'B'), ['A', 'B'], 'Ctrl+klik / multiadd: A potem B');
  assert.deepEqual(addToBoolSelection([], 'A', 'B'), ['A', 'B'], 'pierwszy zaznaczony zostaje A');
  assert.deepEqual(addToBoolSelection(['A', 'B'], 'B', 'A'), ['A', 'B'], 'bez duplikatu');
  // podpowiedź z nazwami
  assert.equal(boolBarOrderText(s(['A', 'B'])), 'A: Płyta A · B: Płyta B (A−B = A bez B)');
  assert.equal(boolBarOrderText(s(['A', 'B', 'C'])), 'A: Płyta A · B: Płyta B (użyte pierwsze 2 z 3)');
});

test('S573 (1c): updateBoolBar pokazuje/ukrywa pasek i wpisuje podpowiedź; pętla app.js woła updateBoolBar', () => {
  const mkClassList = (set) => ({ toggle(c, f) { if (f) set.add(c); else set.delete(c); }, contains: (c) => set.has(c) });
  const bar = { classList: mkClassList(new Set(['bool-bar', 'hidden'])) };
  const hint = { textContent: '' };
  const doc = { getElementById: (id) => (id === 'bool-bar' ? bar : (id === 'bool-bar-hint' ? hint : null)), querySelector: () => null };
  const base = { workMode: 'construction', multiSelect: ['A', 'B'], pickedGroup: false, state: { elements: [{ id: 'A', name: 'Szafka' }, { id: 'B', name: 'Półka' }] } };
  assert.equal(updateBoolBar(doc, base), true);
  assert.equal(bar.classList.contains('hidden'), false, 'pasek widoczny');
  assert.equal(hint.textContent, 'A: Szafka · B: Półka (A−B = A bez B)');
  assert.equal(updateBoolBar(doc, { ...base, multiSelect: ['A'] }), false);
  assert.equal(bar.classList.contains('hidden'), true, 'po zmniejszeniu zaznaczenia pasek znika');
  const overlayDoc = { getElementById: doc.getElementById, querySelector: () => ({}) };
  assert.equal(updateBoolBar(overlayDoc, base), false, 'otwarty modal (overlay) ukrywa pasek');
  assert.ok(APP.includes('updateSelToolbar();\n      updateBoolBar(); // S573'), 'pętla renderu aktualizuje pasek');
  assert.ok(APP.includes("import { updateBoolBar, addToBoolSelection } from './js/bool-bar.js';"), 'app.js importuje bool-bar');
});

test('S573 (1d): przyciski paska wołają csgOps.runBoolean (ten sam wynik co komenda bool) + toast; multi-select na telefonie', () => {
  assert.ok(RT.includes("import * as csgOps from './csg-ops.js';"), 'runtime importuje csg-ops');
  assert.ok(RT.includes("const boolBarEl = ctx.$('bool-bar');"), 'runtime wiąże pasek');
  assert.ok(RT.includes("e.target.closest('button[data-bool]')"), 'klik w przycisk data-bool');
  assert.ok(RT.includes('const res = csgOps.runBoolean(b.dataset.bool);'), 'ten sam runBoolean co CLI');
  assert.ok(RT.includes('ctx.store.hooks.afterStateChange'), 'po operacji odświeżenie sceny');
  assert.ok(RT.includes('ctx.toastS195(csgOps.boolResultText(res))'), 'komunikat wyniku (boolResultText)');
  // menu kontekstowe: „Dodaj do zaznaczenia” (dlugie przytrzymanie na telefonie / PPM na desktopie)
  assert.ok(APP.includes("html += item('➕ ' + i18n.t('bool.ui.multiAdd'), 'multiadd');"), 'pozycja menu kontekstowego multiadd');
  assert.ok(APP.includes("const base = store.pickedGroup ? [store.selectedId] : store.multiSelect;"), 'grupa → baza tylko reprezentant');
  assert.ok(APP.includes('const cur = addToBoolSelection(base, store.selectedId, elId);'), 'kolejnosc A, B zachowana');
  assert.ok(APP.includes("store.setMultiSelect(cur);\n      store.setPickedGroup(false);"), 'multiadd ustawia multiSelect');
  assert.ok(i18n.tIn('bool.ui.multiAdd', 'pl').includes('Dodaj do zaznaczenia'));
  // integracja: 2 bryły → union jak z komendy → zaznaczenie zredukowane do wyniku (pasek znika)
  resetStore(store);
  i18n.setLang('pl');
  const mat = store.state.materials[0].id;
  store.state.elements = [
    { id: 'A', type: 'panel', name: 'A', width: 200, height: 200, thickness: 200, materialId: mat, grain: 0, transform: { x: -100, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } },
    { id: 'B', type: 'panel', name: 'B', width: 200, height: 200, thickness: 200, materialId: mat, grain: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } }
  ];
  store.setWorkMode('construction'); store.setPickedGroup(false);
  store.setMultiSelect(['A', 'B']); store.setSelectedId('B');
  assert.equal(boolBarVisible(store), true, 'pasek widoczny przed operacją');
  assert.equal(boolBarOrderText(store), 'A: A · B: B (A−B = A bez B)');
  const res = csgOps.runBoolean('union');
  assert.equal(res.ok, true, 'runBoolean(union) ok');
  assert.equal(boolBarVisible(store), false, 'po operacji 1 bryła (wynik) → pasek znika');
  assert.match(csgOps.boolResultText(res), /union/i);
  assert.match(csgOps.boolResultText({ ok: false, error: 'needTwo' }), /2 bryły/);
});

test('S573 (2a): raytraceMenuAvailable — ukryte na Androidzie, bez WebGL2 i na słabym GPU; widoczne na mocnym desktopie', () => {
  const uaWin = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
  const uaAndroid = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';
  const uaIPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
  const rtx = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)';
  assert.equal(perfAuto.raytraceMenuAvailable({ userAgent: uaWin, webgl2: true, gpuRenderer: rtx }), true, 'desktop RTX + WebGL2 → widoczne');
  assert.equal(perfAuto.raytraceMenuAvailable({ android: true, userAgent: uaWin, webgl2: true, gpuRenderer: rtx }), false, 'Android → ukryte');
  assert.equal(perfAuto.raytraceMenuAvailable({ userAgent: uaAndroid, webgl2: true, gpuRenderer: 'Mali-G715' }), false, 'UA Android → ukryte');
  assert.equal(perfAuto.raytraceMenuAvailable({ userAgent: uaWin, webgl2: false, gpuRenderer: rtx }), false, 'brak WebGL2 → ukryte');
  for (const g of ['Mali-G57 MC2', 'Adreno (TM) 650', 'PowerVR Rogue', 'Apple GPU', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))', 'llvmpipe (LLVM 15.0.7)']) {
    assert.equal(perfAuto.raytraceMenuAvailable({ userAgent: uaIPhone, webgl2: true, gpuRenderer: g }), false, 'slaby GPU → ukryte: ' + g);
  }
  assert.equal(perfAuto.raytraceMenuAvailable({ userAgent: uaWin, webgl2: true, gpuRenderer: 'Unknown' }), true, 'desktop z zamaskowanym GPU → zostaje widoczne');
});

test('S573 (2b): applyRaytraceMenuVisibility ukrywa/disable ray-* i podmenu; runtime bez alertu (cichy Normalny)', () => {
  const mkEl = () => { const set = new Set(); return { disabled: false, style: {}, classList: { toggle: (c, f) => { if (f) set.add(c); else set.delete(c); }, contains: (c) => set.has(c) }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }; };
  const item = mkEl(), sub = mkEl(), b1 = mkEl(), b2 = mkEl();
  const doc = {
    getElementById: (id) => (id === 'render-ray-item' ? item : (id === 'render-ray-sub' ? sub : null)),
    querySelectorAll: () => [b1, b2]
  };
  perfAuto.applyRaytraceMenuVisibility(doc, false);
  assert.equal(item.classList.contains('hidden'), true, 'pozycja Raytracing ukryta');
  assert.equal(sub.classList.contains('hidden'), true, 'podmenu ukryte');
  assert.equal(item.attrs['aria-hidden'], 'true', 'aria-hidden');
  for (const b of [b1, b2]) {
    assert.equal(b.disabled, true, 'przycisk ray-* disabled');
    assert.equal(b.classList.contains('hidden'), true, 'przycisk ray-* ukryty');
    assert.equal(b.style.opacity, '0.45');
  }
  perfAuto.applyRaytraceMenuVisibility(doc, true);
  assert.equal(item.classList.contains('hidden'), false, 'na wsparciu widoczne');
  assert.equal(sub.classList.contains('hidden'), false);
  assert.equal(item.attrs['aria-hidden'], 'false');
  assert.equal(b1.disabled, false);
  assert.equal(b1.classList.contains('hidden'), false);
  // integracja w app.js / app-runtime.js
  assert.ok(APP.includes('function raytraceUiAvailable() {'), 'funkcja wykrywania wsparcia');
  assert.ok(APP.includes('perfAuto.raytraceMenuAvailable({ android: IS_ANDROID, webgl2: w, userAgent: info.userAgent, gpuRenderer: info.gpuRenderer })'), 'wykrywanie: Android + WebGL2 + GPU');
  assert.ok(APP.includes('const rayMenuOk = raytraceUiAvailable();\n  perfAuto.applyRaytraceMenuVisibility(document, rayMenuOk);'), 'ukrycie w menu renderu');
  assert.ok(APP.includes('get raytraceMenuOk() { return raytraceUiAvailable(); }'), 'ctx.raytraceMenuOk');
  assert.ok(!APP.includes("b.title = 'Ray tracing niedostępny w wersji Android'"), 'stary komunikat Android usunięty');
  assert.ok(!RT.includes("alert('Ray tracing nie jest dostępny w wersji Android"), 'brak alertu o Androidzie');
  assert.ok(RT.includes("if (mode && mode.indexOf('ray') === 0 && !ctx.raytraceMenuOk) { ctx.applyRenderUI('normal'); return; }"), 'cichy powrót do Normalnego');
  assert.ok(RT.includes("ctx.scene.raytraceSupported()"), 'nadal sprawdza WebGL2 przy starcie ray tracingu');
});

test('S573 (3): toast „Paczka ZIP pobrana” nad oknem — wymuszony inline !important na 4 s (retest T1)', async () => {
  assert.ok(APP.includes("toastS195(i18n.t('pkg.done').replace('{n}', String(res.files.length)));"), 'S564: pkg.done zostaje (test s564)');
  assert.ok(APP.includes("clearTimeout(toastS195._t); try { showPkgToast(document, i18n.t('pkg.toast').replace('{n}', String(res.files.length))); } catch (e) {}"), 'S573: toast po pobraniu ZIP (czyści timer toastS195)');
  assert.ok(APP.includes("import { showPkgToast } from './js/pkg-toast.js';"), 'app.js importuje showPkgToast');
  assert.ok(PKG.includes("tEl.style.setProperty('display', 'block', 'important')"), 'inline display !important (nad overlayem)');
  assert.ok(PKG.includes("tEl.style.setProperty('z-index', '4000', 'important')"), 'z-index 4000');
  assert.ok(PKG.includes("d.body.classList.add('pkg-toast')"), 'klasa pkg-toast (S564)');
  assert.match(PKG, /setTimeout\(\(\) => \{[\s\S]{0,300}?\}, Number\(ms\) > 0 \? Number\(ms\) : 4000\)/, 'timer 4 s (domyślnie)');
  assert.ok(PKG.includes('clearTimeout(showPkgToast._t);'), 'czyści poprzedni timer');
  assert.equal(i18n.tIn('pkg.toast', 'pl'), 'Paczka ZIP pobrana: {n} plików');
  assert.equal(i18n.tIn('pkg.toast', 'en'), 'ZIP package downloaded: {n} files');
  assert.match(S573, /\.bool-bar \{[^}]*position:\s*fixed;[^}]*bottom:\s*calc\(18px \+ env\(safe-area-inset-bottom\)\)/, 'CSS paska CSG');
  // działanie: toast pokazany nad overlayem (inline !important), po czasie wraca do hidden i zdejmuje pkg-toast
  const set = new Set(['hidden']);
  const props = {};
  const tEl = { textContent: '', classList: { remove: (c) => set.delete(c), add: (c) => set.add(c), contains: (c) => set.has(c) }, style: { setProperty: (k, v) => { props[k] = v; }, removeProperty: (k) => { delete props[k]; } } };
  const bodySet = new Set();
  const doc = { getElementById: (id) => (id === 'toast' ? tEl : null), body: { classList: { add: (c) => bodySet.add(c), remove: (c) => bodySet.delete(c), contains: (c) => bodySet.has(c) } } };
  const { showPkgToast } = await import('../../public/js/pkg-toast.js');
  assert.equal(showPkgToast(doc, 'Paczka ZIP pobrana: 7 plików', 20), true);
  assert.equal(tEl.textContent, 'Paczka ZIP pobrana: 7 plików');
  assert.equal(set.has('hidden'), false, 'toast widoczny');
  assert.equal(props.display, 'block', 'display: block');
  assert.equal(props['z-index'], '4000', 'z-index 4000');
  assert.equal(bodySet.has('pkg-toast'), true, 'klasa pkg-toast na body');
  await new Promise((r) => setTimeout(r, 45));
  assert.equal(set.has('hidden'), true, 'po czasie toast znika');
  assert.equal(bodySet.has('pkg-toast'), false, 'klasa pkg-toast zdjęta');
  assert.equal(props.display, undefined, 'inline display usunięty');
});

test('S573 (4): CSS paska CSG — mobile 44 px, nad FAB (80 px), ukryty w Prezentacji/kinowym/panelach; ray ukrywalny', () => {
  assert.match(S573, /\.bool-bar\.hidden \{ display:\s*none !important; \}/, 'ukryty klasą hidden');
  assert.match(S573, /\.bool-btn \{[^}]*min-height:\s*36px/, 'desktop 36 px');
  assert.match(S573, /body\.mode-presentation #bool-bar, body\.cinema #bool-bar, body\.readonly-mode #bool-bar, body\.panel-open #bool-bar/, 'ukryty w Prezentacji/kinowym/panelach');
  assert.match(S573, /#render-ray-item\.hidden, #render-ray-sub\.hidden \{ display:\s*none !important; \}/, 'ray ukrywalny CSS');
  const mob = S573.slice(S573.indexOf('@media (max-width: 820px)'));
  assert.match(mob, /\.bool-bar \{[^}]*bottom:\s*calc\(80px \+ env\(safe-area-inset-bottom\)\);/, 'na telefonie nad FAB (80 px)');
  assert.match(mob, /\.bool-btn \{[^}]*min-height:\s*var\(--tap\);/, 'na telefonie >= 44 px');
  assert.match(mob, /\.bool-bar-hint \{[^}]*font-size:\s*11px/, 'podpowiedź czytelna');
  assert.ok(S573.length > 200, 'blok S573 w style.css');
});
