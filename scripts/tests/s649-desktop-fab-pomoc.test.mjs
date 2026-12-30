// S649: desktop w Pokoju/Prezentacji (i wszędzie z menu po lewej) — FAB „+ Dodaj” zamiast stałego menu,
// ten sam hub add-hub co telefon (panel wysuwany z lewej + „Panel” otwiera pełną szufladę #left);
// „Sterowanie” przeniesione z lewego menu do Pomocy (skróty klawiszowe, PL/EN); 44 px na telefonie.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as modePanels from '../../public/js/mode-panels.js';
import * as hub from '../../public/js/add-hub.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const CSS = read('public/style.css');
const UI = read('public/js/ui-controls.js');
const S649 = CSS.slice(CSS.indexOf('/* === S649:'));
const HUB = HTML.slice(HTML.indexOf('id="add-hub"'), HTML.indexOf('<div id="layout">'));

test('S649 (1): desktop — FAB „+ Dodaj” zamiast stałego menu po lewej (Pokój/Prezentacja/Rzut/Mebel), ten sam #fab-add i add-hub', () => {
  // ten sam komponent i ten sam FAB co telefon (jeden #fab-add w DOM, jeden initAddHub)
  assert.match(HTML, /id="fab-add" class="mobile-only"[^>]*aria-label="Dodaj element"/, 'jeden FAB #fab-add (mobile-only w HTML, widoczny też na desktopie przez CSS S649)');
  assert.equal((HTML.match(/id="fab-add"/g) || []).length, 1, 'brak duplikatu FAB');
  assert.ok(HTML.includes('data-i18n="fab.add"'), 'etykieta FAB z i18n');
  assert.ok(APP.includes("import { initAddHub } from './js/add-hub.js'"), 'ten sam moduł add-hub.js');
  assert.equal((APP.match(/initAddHub\(/g) || []).length, 1, 'jeden hub Dodaj (spójny mobile/desktop)');
  assert.ok(APP.includes("if ($('fab-add')) $('fab-add').onclick = () => { addHub.toggle(); };"), 'FAB → addHub.toggle() (jak na telefonie)');
  assert.equal(HTML.includes('id="add-hub"'), true);
  assert.ok(HTML.indexOf('id="add-hub"') < HTML.indexOf('<div id="layout">'), 'hub przed layoutem (jak dotychczas)');
  // CSS S649: chowanie stałego menu (#left jako szuflada) + FAB na desktopie w Pokoju/Prezentacji
  const desk = S649.slice(S649.indexOf('@media (min-width: 821px)'));
  assert.ok(desk.length > 100, 'blok desktop w S649');
  assert.match(desk, /#left \{[^}]*position:\s*fixed;[^}]*transform:\s*translateX\(-105%\)/, 'panel po lewej domyślnie schowany (szuflada)');
  assert.match(desk, /#left\.open \{[^}]*transform:\s*translateX\(0\)/, 'wysunięcie panelu po kliknięciu (.open)');
  assert.match(desk, /#layout \{[^}]*grid-template-columns:\s*1fr 300px/, 'widok 3D zajmuje miejsce menu (zostaje prawy panel właściwości)');
  assert.match(desk, /body\.mode-presentation:not\(\.walk-mode\):not\(\.cinema\) #layout,[\s\S]*body\.mode-plan:not\(\.walk-mode\):not\(\.cinema\) #layout,[\s\S]*body\.hide-right:not\(\.walk-mode\):not\(\.cinema\) #layout \{[^}]*grid-template-columns:\s*1fr/, 'Prezentacja/Rzut/bez prawego panelu: 1fr (bez pustej kolumny po menu)');
  assert.match(desk, /body\.panel-open:not\(\.walk-mode\):not\(\.cinema\) #panel-backdrop \{[^}]*display:\s*block/, 'tło zamykające szufladę na desktopie');
  const fabRule = desk.match(/body:not\(\.cinema\)[^{]*#fab-add \{[^}]*display:\s*inline-flex !important/);
  assert.ok(fabRule, 'FAB widoczny na desktopie (ten sam styl co mobile)');
  assert.ok(!/not\(\.mode-presentation\)[^{]*#fab-add/.test(desk), 'S649: FAB działa też w Prezentacji');
  assert.ok(!/not\(\.mode-plan\)[^{]*#fab-add/.test(desk), 'S649: FAB działa też w Rzucie');
  assert.ok(desk.includes('height: 56px') && desk.includes('border-radius: 28px'), 'FAB 56 px jak na telefonie');
  // hub na desktopie wysuwa się z lewej jako panel
  assert.match(desk, /#add-hub \{[^}]*align-items:\s*stretch;[^}]*justify-content:\s*flex-start/, 'hub przyklejony do lewej');
  assert.match(desk, /#add-hub \.add-hub-sheet \{[^}]*width:\s*380px;[^}]*height:\s*100%/, 'panel huba wysuwany z lewej');
  // mobilne reguły bez zmian
  assert.match(CSS, /body\.mode-presentation #fab-add, body\.cinema #fab-add, body\.readonly-mode #fab-add, body\.panel-open #fab-add \{ display: none !important; \}/, 'mobile: FAB nadal ukryty w Prezentacji/kinie/readonly');
  assert.match(CSS, /body\.walk-mode #left, body\.walk-mode #right, body\.walk-mode #fab-add/, 'chodzenie nadal ukrywa panele i FAB');
});

test('S649 (2): hub — przycisk „Panel” wysuwa pełny panel boczny (bez zmiany kolejności kafli z S478)', () => {
  assert.ok(HUB.includes('id="ah-open-panel" class="ah-panel-btn"'), 'przycisk Panel w nagłówku huba');
  assert.ok(HUB.includes('data-i18n="ah.panel"') && HUB.includes('data-i18n-title="ah.panelTitle"'), 'etykiety i18n');
  assert.ok(!/id="ah-open-panel"[^>]*data-ah-target=/.test(HUB), 'Panel nie jest kaflem (kolejność kafli S478 bez zmian)');
  const targets = [...HUB.matchAll(/data-ah-target="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(targets, hub.ADD_HUB_TARGETS.map((x) => x.target), 'kafle huba = ADD_HUB_TARGETS');
  assert.equal(targets.length, 8, '8 kafli (S692: bez Kreatora/Przykładów/Pustego pokoju)');
  assert.ok(APP.includes("if ($('ah-open-panel')) $('ah-open-panel').onclick = (e) =>"), 'obsługa Panel w app.js');
  assert.ok(APP.includes("addHub.close(); const lp = $('left'); if (lp) lp.scrollTop = 0; togglePanel('left');"), 'Panel zamyka hub i otwiera szufladę #left');
  assert.ok(APP.includes("$('ah-open-panel').onclick = (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (err) {}"), 'bez podwójnego kliknięcia (stopPropagation)');
  // ten sam handler co mobilny #mm-panel-left (togglePanel('left')) — spójność
  assert.ok(APP.includes("if ($('mm-panel-left')) $('mm-panel-left').onclick = () => { closeMobileMore(); const lp = $('left'); if (lp) lp.scrollTop = 0; togglePanel('left'); };"), 'mobilny odpowiednik bez zmian');
  // domknięcie szuflady: krzyżyk w panelu zawsze zamyka (desktop i telefon)
  assert.ok(APP.includes("if ($('btn-toggle-left')) $('btn-toggle-left').onclick = () => { if (!isMobileLayout() && (store.workMode === 'presentation' || store.workMode === 'furniture')) toggleSide('left'); else closePanels(); };"), 'S649/S740: btn-toggle-left zamyka szufladę (na telefonie/pozostałych trybach) lub zwija statyczny panel w Prezentacji/Pokoju');
  assert.ok(APP.includes("if ($('panel-backdrop')) $('panel-backdrop').onclick = closePanels;"), 'klik w tło zamyka');
  // 44 px na telefonie
  assert.match(S649, /\.ah-panel-btn \{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px/, 'przycisk Panel 44 px');
  assert.ok(CSS.includes("#add-hub .ah-close { flex: none; min-width: 44px; min-height: 44px;"), 'krzyżyk huba 44 px');
});

test('S649 (3): „Sterowanie” przeniesione z lewego menu do Pomocy (opis + skróty klawiszowe, PL/EN)', () => {
  assert.ok(!HTML.includes('id="sec-controls"'), 'sekcja Sterowanie usunięta z lewego panelu');
  const left = HTML.slice(HTML.indexOf('<aside id="left">'), HTML.indexOf('</aside>'));
  assert.ok(!left.includes('sec-controls'), 'brak Sterowania w #left');
  assert.ok(!modePanels.PANEL_SECTIONS.includes('sec-controls'), 'PANEL_SECTIONS bez sec-controls');
  assert.deepEqual(modePanels.visibleSections('furniture'), modePanels.PANEL_SECTIONS, 'S667: wszystkie sekcje lewego panelu w Pokoju');
  assert.ok(!modePanels.visibleSections('construction').includes('sec-controls'), 'Mebel bez Sterowania');
  // Pomoc: sekcja #help-controls z hint.controls (PL/EN), dodawana w showHelp
  assert.ok(HTML.includes('id="overlay-help"') && HTML.includes('id="help-content"'), 'okno Pomocy');
  assert.ok(UI.includes("id=\"help-controls\" class=\"help-controls\""), 'sekcja Sterowania w Pomocy');
  assert.ok(UI.includes("i18n.t('sec.controls')") && UI.includes("i18n.t('hint.controls')") && UI.includes("i18n.t('hint.joints')") && UI.includes("i18n.t('hint.grain')"), 'treść Sterowania z i18n');
  assert.ok(UI.includes('controlsHtml +'), 'sekcja na górze Pomocy');
  assert.match(S649, /#help-controls \{[^}]*padding/, 'styl sekcji w Pomocy');
  for (const lang of ['pl', 'en']) {
    const c = i18n.tIn('hint.controls', lang);
    assert.ok(c && c.includes('WASD') && c.includes('Ctrl+Z') && c.includes('Esc'), 'skróty w hint.controls (' + lang + ')');
  }
  i18n.setLang('pl');
  assert.equal(i18n.t('sec.controls'), 'Sterowanie');
  assert.ok(i18n.t('hint.controls').includes('LPM'));
  i18n.setLang('en');
  assert.equal(i18n.t('sec.controls'), 'Controls');
  assert.ok(i18n.t('hint.controls').includes('LMB'));
  i18n.setLang('pl');
  // i18n nowych kluczy + parytet
  assert.equal(i18n.tIn('ah.panel', 'pl'), 'Panel elementów');
  assert.equal(i18n.tIn('ah.panel', 'en'), 'Elements panel');
  for (const k of ['ah.panel', 'ah.panelTitle']) {
    for (const l of ['pl', 'en']) assert.ok(i18n.tIn(k, l) && i18n.tIn(k, l) !== k, k + ' ' + l);
  }
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
