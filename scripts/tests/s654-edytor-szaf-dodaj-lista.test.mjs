// S654: (1) edytor szafy — jeden przycisk „Dodaj (+)” z rozwijaną listą modułów (drążek/półka/szuflady) zamiast
// osobnych przycisków, 44 px na telefonie; (2) klik w elemencie szafy podświetla go w liście panelu po prawej
// (scroll + active) i odwrotnie: hover/focus w liście podświetla element w 3D (setHoverElement).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as scene from '../../public/js/scene.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const WARD = read('public/js/wardrobe.js');
const PROPS = read('public/js/props.js');
const CSS = read('public/style.css');
const S654 = CSS.slice(CSS.indexOf('/* === S654:'));

test('S654 (1): edytor szafy — jeden „Dodaj (+)” na sekcję z menu (drążek/półka/szuflady), zamykanie menu, i18n PL/EN', () => {
  assert.ok(WARD.includes('class="wd-add-toggle" data-wd-add-toggle="'), 'przycisk Dodaj (+) per sekcja');
  assert.ok(WARD.includes('class="wd-add-menu hidden" data-wd-add-menu="'), 'menu listy domyślnie ukryte');
  assert.ok(WARD.includes('aria-haspopup="true" aria-expanded="false"'), 'dostępność przycisku (aria-haspopup/expanded)');
  assert.ok(WARD.includes("['rail', 'shelf', 'drawer'].forEach((tp) => {"), 'ta sama lista elementów wnętrza');
  assert.ok(WARD.includes('class="kt-pal-btn wd-add-opt" role="menuitem" data-add="'), 'opcje menu z data-add (te same handlery dodawania)');
  assert.ok(WARD.includes('data-wd-add-menu="') && WARD.includes('<span class="wd-add-plus" aria-hidden="true">+</span>'), 'menu + ikona plus');
  // brak osobnych przycisków palette poza menu
  const palStart = WARD.indexOf('wd-add-wrap');
  const palEnd = WARD.indexOf('wd-add-opt');
  const between = WARD.slice(palStart, palEnd);
  assert.ok(between.includes('wd-add-toggle') && between.includes('wd-add-menu hidden'), 'przycisk + menu w miejscu palety');
  assert.ok(!between.includes('data-add="'), 'osobne przyciski palette usunięte (data-add tylko w menu)');
  // przełącznik: tylko jedno menu otwarte, Esc / klik obok zamyka, dodanie zamyka menu
  assert.ok(WARD.includes("host.querySelectorAll('[data-wd-add-toggle]').forEach((btn) => {"), 'obsługa kliknięcia Dodaj (+)');
  assert.ok(WARD.includes("const willOpen = menu.classList.contains('hidden');"), 'przełączanie menu');
  assert.ok(WARD.includes("if (willOpen) { menu.classList.remove('hidden'); btn.setAttribute('aria-expanded', 'true'); }"), 'otwarcie menu');
  assert.ok(WARD.includes("host.addEventListener('keydown', (e) => { if (e && e.key === 'Escape') closeWdAddMenus(); });"), 'Esc zamyka menu');
  assert.ok(WARD.includes("if (!tgt || (tgt.closest && !tgt.closest('.wd-add-wrap'))) closeWdAddMenus();"), 'klik obok zamyka menu');
  assert.ok(WARD.includes('closeWdAddMenus();') && /run\.sections\[si\] = modulesToLegacyType\(list\);\s*closeWdAddMenus\(\);\s*renderAll\(\)/.test(WARD), 'dodanie elementu zamyka menu i przerysowuje');
  assert.ok(WARD.includes('host.__wdAddMenuBound'), 'delegowane listenery hosta bez duplikatów');
  // i18n PL/EN
  assert.equal(i18n.tIn('wd.mod.add', 'pl'), 'Dodaj');
  assert.equal(i18n.tIn('wd.mod.add', 'en'), 'Add');
  assert.ok(i18n.tIn('wd.mod.addTitle', 'pl').includes('drążek') && i18n.tIn('wd.mod.addTitle', 'en').includes('rail'));
  for (const k of ['wd.mod.rail', 'wd.mod.shelf', 'wd.mod.drawer', 'wd.mod.add', 'wd.mod.addTitle']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k && i18n.tIn(k, 'pl') !== i18n.tIn(k, 'en'), 'klucz PL/EN: ' + k);
  }
  // CSS: menu + 44 px na telefonie
  assert.ok(S654.includes('.wd-add-toggle') && S654.includes('.wd-add-menu.hidden { display: none !important; }'), 'styl przycisku i ukrytego menu');
  const mob = S654.slice(S654.indexOf('@media (max-width: 820px)'));
  assert.match(mob, /\.wd-add-toggle \{[^}]*min-height:\s*var\(--tap\)/, 'telefon: Dodaj (+) 44 px');
  assert.match(mob, /\.wd-add-menu \.kt-pal-btn\.wd-add-opt \{[^}]*min-height:\s*var\(--tap\)/, 'telefon: opcje menu 44 px');
});

test('S654 (2): props — klik w elemencie szafy (płyta/drzwi/szuflada) podświetla go w liście panelu (active + scroll), hover/focus listy → podświetlenie w 3D', () => {
  // lista elementów zestawu: otwarta, aktywny wiersz active + aria-current + ▶
  assert.ok(PROPS.includes('<details class="asm-details" id="asm-members-details" open>'), 'lista elementów otwarta (widoczna dla scrolla)');
  assert.ok(PROPS.includes("class=\"member-btn' + (m.id === el.id ? ' active' : '') + '\" data-mid=\"' + m.id + '\"' + (m.id === el.id ? ' aria-current=\"true\"' : '')"), 'aktywny element dostaje klasę active i aria-current');
  assert.ok(PROPS.includes("(m.id === el.id ? '▶ ' : '')"), 'znacznik ▶ przy aktywnym (jak dotychczas)');
  assert.ok(PROPS.includes("const activeMemberBtn = wrap.querySelector('.member-btn.active');"), 'szukanie aktywnego wiersza po renderze');
  assert.ok(PROPS.includes("activeMemberBtn.scrollIntoView({ block: 'nearest', behavior: 'smooth' })"), 'scroll do aktywnego elementu');
  // odwrotnie: hover/focus w liście → podświetlenie w 3D; klik → zaznaczenie
  assert.ok(PROPS.includes("import { buildScene, setSelected, setHoverElement, elementAnchor"), 'import setHoverElement z scene.js');
  assert.equal(typeof scene.setHoverElement, 'function', 'scene.js eksportuje setHoverElement');
  assert.ok(PROPS.includes("b.onclick = () => { store.setPickedGroup(false); try { setHoverElement(null); } catch (e) {} setSelected(b.dataset.mid); };"), 'klik w liście zaznacza element w 3D');
  assert.ok(PROPS.includes('b.onmouseenter = () => { try { setHoverElement(b.dataset.mid); } catch (e) {} };'), 'hover w liście podświetla w 3D');
  assert.ok(PROPS.includes('b.onmouseleave = () => { try { setHoverElement(null); } catch (e) {} };'), 'wyjście z wiersza gasi hover');
  assert.ok(PROPS.includes('b.onfocus = () => { try { setHoverElement(b.dataset.mid); } catch (e) {} };') && PROPS.includes('b.onblur = () => { try { setHoverElement(null); } catch (e) {} };'), 'klawiatura: focus/blur też podświetla');
  // CSS: highlight + 44 px na telefonie
  assert.match(S654, /\.asm-members \.member-btn\.active \{[^}]*border-color:\s*var\(--accent\) !important;[^}]*box-shadow:\s*inset 3px 0 0 var\(--accent\)/);
  assert.match(S654.slice(S654.indexOf('@media (max-width: 820px)')), /\.asm-members \.member-btn \{[^}]*min-height:\s*var\(--tap\)/, 'telefon: wiersz listy 44 px');
  // i18n parytet + limity
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
