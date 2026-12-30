// S740: w trybie Pokój domyślnie Chodzenie (walk) — wejście w Pokój ustawia tryb nawigacji na walk; Prezentacja wg zapisanej preferencji; przyciski nawigacji i kolejność z S736 bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { applyLeftPanelMode } from '../../public/js/panel-mode-state.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const APP = read('public/app.js');
const SCENE = read('public/js/scene.js');
const HTML = read('public/index.html');
const CSS_740 = read('public/style.css');

test('S740 (1): syncPresNav — Pokój zawsze ustawia Chodzenie (walk), Prezentacja nadal wg preferencji', () => {
  assert.ok(APP.includes("if ((mode === 'furniture' || (mode === 'presentation' && readPresNavPref() === 'walk')) && !walking && !tv) { // S740: Pokoj domyslnie Chodzenie (walk); Prezentacja wg preferencji"), 'warunek S740: furniture -> walk, presentation -> pref');
  assert.ok(APP.includes("if (mode !== 'presentation' && mode !== 'furniture' && walking) { scene.setWalkMode(false); walking = false; } // S740: wyjscie do Rzutu/Mebla konczy chod (Pokoj/Prezentacja zostaja)"), 'wyjście do Rzutu/Mebla kończy chod; Pokój/Prezentacja zostają');
  // Prezentacja: tylko readPresNavPref()==='walk' włącza chod; brak bezwarunkowego presentation -> walk
  assert.ok(!/\(mode === 'presentation' && readingPresNavPref|\bmode === 'presentation' && !walking/.test(APP), 'Prezentacja nie jest bezwarunkowo walk');
  // Pokój: gałąź mode === 'furniture' jest w warunku włączania walk
  const sync = APP.slice(APP.indexOf('const syncPresNav'), APP.indexOf('window.__presNavSet'));
  assert.match(sync, /mode === 'furniture' \|\|/, 'furniture włącza walk');
  assert.ok(sync.includes("(mode === 'presentation' && readPresNavPref() === 'walk')"), 'preferencja tylko w gałęzi Prezentacji');
  assert.ok(!sync.includes("mode === 'furniture' && readPresNavPref") && !sync.includes("readPresNavPref() === 'walk' && mode === 'furniture'"), 'Pokój nie zależy od preferencji (zawsze walk)');
  assert.ok(APP.includes('syncPresNav(mode);'), 'applyWorkMode woła syncPresNav');
});

test('S740 (2): scena i przyciski nawigacji bez zmian (Orbita/Chodzenie w Pokoju, kolejność menu z S736)', () => {
  assert.ok(SCENE.includes("if (store.workMode !== 'presentation' && store.workMode !== 'furniture') return false; // S581: chodzenie takze w Pokoju (wylaczone w Rzucie/Meblu)"), 'setWalkMode dozwolone w Pokoju');
  assert.ok(APP.includes("window.__presNavSet = (m) => setPresNavMode(m);") && APP.includes("window.__presNavMode = () => (scene.isWalking() ? 'walk' : 'orbit');"), 'API trybu nawigacji bez zmian');
  assert.ok(APP.includes("presNav.addEventListener('click', (e) => {") && APP.includes("nm.querySelectorAll('[data-nav-mode]').forEach((b) => {"), 'przyciski pill/paleta działają');
  const navStart = HTML.indexOf('id="nav-menu"');
  const nav = HTML.slice(navStart, HTML.indexOf('id="view-rot-right"', navStart));
  const p = (id) => nav.indexOf('id="' + id + '"');
  assert.ok(p('nav-orbit') < p('nav-walk') && p('nav-walk') < p('nav-mode-sep') && p('nav-mode-sep') < p('nav-rot-left') && p('nav-rot-left') < p('nav-rot-right'), 'kolejność S736 zachowana: tryb nawigacji na górze, obracanie na dole');
  i18n.setLang('pl');
  assert.equal(i18n.t('presnav.walk'), 'Chodzenie');
  i18n.setLang('en');
  assert.equal(i18n.t('presnav.walk'), 'Walk');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S740 (3): tryby inne niż Pokój/Prezentacja kończą chodzenie; Prezentacja z pref orbit zostaje orbitą', () => {
  // warunek stopu: tylko mode !== presentation && mode !== furniture
  const stopM = APP.match(/if \(mode !== 'presentation' && mode !== 'furniture' && walking\) \{ scene\.setWalkMode\(false\); walking = false; \}/);
  assert.ok(stopM, 'stop chodu w Rzucie/Meblu');
  // warunek startu: furniture bezwarunkowo (poza tv), presentation tylko przy pref walk
  const startM = APP.match(/if \(\(mode === 'furniture' \|\| \(mode === 'presentation' && readPresNavPref\(\) === 'walk'\)\) && !walking && !tv\)/);
  assert.ok(startM, 'start chodu: furniture zawsze, presentation tylko pref walk');
  assert.ok(!/mode === 'furniture' && readPresNavPref/.test(APP), 'brak zależności walk w Pokoju od preferencji');
});

test('S740 (4): Pokój na desktopie — lewy panel statyczny 275 px (wszystkie sekcje Pokoju), widoczny też w domyślnym Chodzeniu; hide-left zwija', () => {
  const CSS = read('public/style.css');
  const S740 = CSS.slice(CSS.indexOf('/* === S740:'));
  assert.ok(S740.length > 100, 'blok S740 w style.css');
  assert.match(S740, /@media \(min-width: 821px\) \{/);
  assert.match(S740, /body\[data-mode="furniture"\][^{]*#left \{[^}]*position:\s*static;[^}]*transform:\s*none;[^}]*display:\s*block !important;/, 'Pokój: #left statyczny (nie szuflada)');
  assert.match(S740, /body\[data-mode="furniture"\][^{]*#layout \{[^}]*grid-template-columns:\s*275px 1fr 300px !important;/, 'układ Pokoju: lewy 275 px + widok + prawy 300 px');
  assert.match(S740, /body\[data-mode="furniture"\]\.hide-left[^{]*#left[^{]*\{[^}]*display:\s*none !important;/, 'zwinięcie panelu (hide-left)');
  assert.match(S740, /body\[data-mode="furniture"\]\.hide-left[^{]*#layout \{[^}]*grid-template-columns:\s*1fr 300px !important;/, 'zwinięty lewy panel: widok + prawy panel');
  assert.match(S740, /body\[data-mode="furniture"\]\.walk-mode #left,\s*body\[data-mode="furniture"\]\.walk-mode #right \{ display:\s*block !important; \}/, 'domyślne Chodzenie w Pokoju nie ukrywa paneli (S581 override)');
  assert.match(S740, /body\[data-mode="furniture"\]\.walk-mode #viewport-wrap \{[^}]*grid-column:\s*auto !important;/, 'widok 3D w kolumnie obok paneli przy Chodzeniu');
  assert.ok(!/body\[data-mode="(construction|plan)"\]/.test(S740), 'S740 nie rusza Mebla/Rzutu');
  // sekcje Pokoju nadal wszystkie wg MODE_SECTIONS
  for (const id of ['sec-templates', 'sec-elements', 'sec-hardware', 'sec-room', 'sec-sun', 'sec-lamps', 'sec-shots', 'sec-materials']) assert.ok(HTML.includes('id="' + id + '"'), 'sekcja Pokoju w DOM: ' + id);
});

test('S740 (5): lewy panel w Prezentacji i Pokoju domyślnie zwinięty; wybór użytkownika per tryb; chevron widoczny na desktopie i telefonie', () => {
  const mkClass = (init) => { const s = new Set(init || []); return { add: (c) => s.add(c), remove: (c) => s.delete(c), toggle: (c, on) => { if (on === undefined ? !s.has(c) : on) s.add(c); else s.delete(c); return s.has(c); }, contains: (c) => s.has(c) }; };
  const mkEl = (id) => ({ id, attrs: {}, classList: mkClass(), setAttribute(k, v) { this.attrs[k] = v; } });
  const mkStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m }; };
  const mkDoc = () => { const els = { left: mkEl('left'), 'panel-backdrop': mkEl('panel-backdrop'), 'btn-panel-left': mkEl('btn-panel-left') }; els.left.classList.toggle('open', true); return { body: { classList: mkClass() }, getElementById: (id) => els[id] || null, _els: els }; };
  const mkWin = (mobile, storage) => ({ localStorage: storage, matchMedia: () => ({ matches: mobile }) });
  // desktop: brak wyboru -> domyślnie zwinięty (hide-left), panel nie ma .open
  let st = mkStorage(); let doc = mkDoc(); let win = mkWin(false, st);
  let res = applyLeftPanelMode('furniture', { doc, win });
  assert.equal(res.collapsed, true, 'Pokój: domyślnie zwinięty');
  assert.ok(doc.body.classList.contains('hide-left'), 'desktop: hide-left = panel zwinięty');
  assert.ok(!doc._els.left.classList.contains('open'), 'panel nie jest szufladą .open');
  assert.equal(doc._els['btn-panel-left'].attrs['aria-label'], 'Elementy', 'etykieta przycisku w Pokoju');
  // Prezentacja: domyślnie zwinięty; etykieta przycisku Światło i ujęcia
  doc = mkDoc(); win = mkWin(false, st);
  res = applyLeftPanelMode('presentation', { doc, win });
  assert.equal(res.collapsed, true, 'Prezentacja: domyślnie zwinięty');
  assert.ok(doc.body.classList.contains('hide-left'));
  assert.equal(doc._els['btn-panel-left'].attrs['aria-label'], 'Światło i ujęcia', 'etykieta przycisku w Prezentacji');
  // wybór użytkownika: otwarty w Pokoju -> zapamiętany, po ponownym wejściu rozwinięty
  st.setItem('stolarz_left_open_furniture', '1');
  doc = mkDoc(); win = mkWin(false, st);
  res = applyLeftPanelMode('furniture', { doc, win });
  assert.equal(res.collapsed, false);
  assert.ok(!doc.body.classList.contains('hide-left'), 'wybór open: panel rozwinięty');
  // zamknięty wybór -> zwinięty
  st.setItem('stolarz_left_open_presentation', '0');
  doc = mkDoc(); win = mkWin(false, st);
  res = applyLeftPanelMode('presentation', { doc, win });
  assert.equal(res.collapsed, true);
  assert.ok(doc.body.classList.contains('hide-left'));
  // inne tryby nie dziedziczą hide-left z panelu Prezentacji/Pokoju — wracają do globalnego stolarz_hide_left
  st.setItem('stolarz_hide_left', '0');
  doc = mkDoc(); doc.body.classList.add('hide-left');
  res = applyLeftPanelMode('plan', { doc, win });
  assert.equal(res.relevant, false);
  assert.ok(!doc.body.classList.contains('hide-left'), 'Rzut: globalny hide-left=0 przywrócony');
  // telefon: panel (szuflada) domyślnie zamknięty; .open usuwane; hide-left nie jest używany
  st = mkStorage(); doc = mkDoc(); win = mkWin(true, st);
  res = applyLeftPanelMode('presentation', { doc, win });
  assert.equal(res.mobile, true);
  assert.ok(!doc._els.left.classList.contains('open'), 'telefon: szuflada zamknięta');
  assert.ok(!doc.body.classList.contains('hide-left'));
  // podpięcia w app.js
  assert.ok(APP.includes("applyLeftPanelMode(mode); // S250:"), 'applyWorkMode woła applyLeftPanelMode');
  assert.ok(APP.includes("localStorage.setItem('stolarz_left_open_' + store.workMode, on ? '0' : '1')"), 'toggleSide zapisuje wybór per tryb');
  assert.ok(APP.includes("if ($('btn-toggle-left')) $('btn-toggle-left').onclick = () => { if (!isMobileLayout() && (store.workMode === 'presentation' || store.workMode === 'furniture')) toggleSide('left'); else closePanels(); };"), 'przycisk zwijania w panelu chowa go na desktopie i pamięta wybór');
  // przycisk/chevron na telefonie: #btn-panel-left widoczny w Prezentacji i Pokoju (S302 nadpisany w S740)
  assert.match(CSS_740, /body\[data-mode="presentation"\] #topbar #btn-panel-left,\s*body\[data-mode="furniture"\] #topbar #btn-panel-left \{ display:\s*inline-flex !important; \}/, 'telefon: przycisk panelu widoczny w Prezentacji i Pokoju');
  // desktop: po zwinięciu (hide-left) chevron #btn-float-left widoczny, także w Chodzeniu
  assert.match(CSS_740, /body\[data-mode="furniture"\]\.walk-mode\.hide-left #btn-float-left,\s*body\[data-mode="presentation"\]\.walk-mode\.hide-left #btn-float-left \{ display:\s*inline-flex !important; \}/, 'desktop: chevron rozwinięcia widoczny w Chodzeniu');
  assert.ok(CSS_740.includes('body.hide-left .side-float.left { display: inline-flex; }'), 'desktop: chevron przy zwiniętym panelu');
});
