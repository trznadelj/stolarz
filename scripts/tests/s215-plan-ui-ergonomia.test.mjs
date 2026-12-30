// S215: ergonomia Rzutu — uporządkowany panel Pomieszczenia (Wymiary → Otwory → Ściany → Wygląd),
// narzędzia ścian w sekcji Ściany, zwinięte sekcje na starcie, 44 px i dolny sheet na telefonie.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const CSS = read('public/style.css');
const PLAN_UI = read('public/js/plan-ui.js');
const PLAN_RENDER = read('public/js/plan-render.js');

test('S215: kolejność sekcji Pomieszczenia — Wymiary, Otwory, Ściany, Wygląd', () => {
  const ids = ['sec-room-dims', 'sec-room-openings', 'sec-room-walls', 'sec-room-look'];
  const pos = ids.map((id) => HTML.indexOf('id="' + id + '"'));
  for (let i = 0; i < ids.length; i++) {
    assert.ok(pos[i] > HTML.indexOf('id="sec-room"'), 'jest #' + ids[i]);
    if (i) assert.ok(pos[i] > pos[i - 1], ids[i] + ' po ' + ids[i - 1]);
  }
  assert.ok(HTML.indexOf('id="sec-room-look"') < HTML.indexOf('id="sec-room-look-adv"'), 'Zaawansowane w Wyglądzie');
});

test('S215: Wymiary widoczne od razu, pozostałe sekcje zwinięte (bez rozwijania)', () => {
  const dims = HTML.slice(HTML.indexOf('id="sec-room-dims"'), HTML.indexOf('id="sec-room-openings"'));
  assert.ok(HTML.includes('<div class="side-sub room-dims-card" id="sec-room-dims">'), 'Wymiary to zawsze widoczna karta (nie <details>)');
  assert.ok(!/<details[^>]*id="sec-room-dims"/.test(HTML), 'Wymiarów nie da się zwinąć');
  for (const id of ['room-w', 'room-d', 'room-h', 'room-show']) assert.ok(dims.includes('id="' + id + '"'), id + ' w Wymiarach');
  // Kolejność pól: Szerokość, Głębokość, Wysokość + jednostka mm przy każdym.
  assert.ok(dims.indexOf('id="room-w"') < dims.indexOf('id="room-d"') && dims.indexOf('id="room-d"') < dims.indexOf('id="room-h"'), 'kolejność S × Głęb. × Wys.');
  assert.equal((dims.match(/class="room-dim-unit"/g) || []).length, 3, 'jednostka mm przy każdym wymiarze');
  // Pola widoczne bez rozwijania: tylko karta Wymiarów (3 wymiary + checkbox + 3 presety).
  const visibleInputs = (dims.match(/<(input|select)\b/g) || []).length;
  assert.ok(visibleInputs <= 6, 'na starcie <= 6 pól w Wymiarach, jest ' + visibleInputs);
  for (const id of ['sec-room-openings', 'sec-room-walls', 'sec-room-look']) {
    const re = new RegExp('<details class="side-sub" id="' + id + '">');
    assert.ok(re.test(HTML), '#' + id + ' jest <details> bez atrybutu open');
  }
  assert.match(APP, /roomSec\.querySelectorAll\('details'\)\.forEach\(\(d\) => \{ d\.open = false; \}\)/, 'Rzut zwija podsekcje');
  assert.match(APP, /if \(roomSec && mode === 'plan'\)[\s\S]*?roomSec\.open = true/, 'Pomieszczenie nadal otwarte');
});

test('S215: Otwory i Dodawanie osobno — lista i dodawanie w osobnych blokach, jeden komplet ID', () => {
  const openings = HTML.slice(HTML.indexOf('id="sec-room-openings"'), HTML.indexOf('id="sec-room-walls"'));
  assert.ok(openings.includes('id="room-openings"'), 'lista otworów');
  assert.ok(openings.includes('id="sec-room-add"'), 'blok dodawania');
  assert.ok(openings.indexOf('id="sec-room-add"') < openings.indexOf('id="room-openings"'), 'dodawanie nad listą');
  assert.ok(openings.indexOf('id="room-openings"') < openings.indexOf('id="btn-room-clear"'), 'czyszczenie pod listą');
  const add = openings.slice(openings.indexOf('id="sec-room-add"'), openings.indexOf('id="room-openings"'));
  for (const id of ['btn-room-door', 'btn-room-window', 'btn-room-roof', 'room-window-type']) assert.ok(add.includes('id="' + id + '"'), id + ' w Dodawaniu');
  assert.ok(add.includes('class="room-actions"'), 'room-actions w siatce');
  // Po jednym egzemplarzu każdego ID (brak duplikatów po przeniesieniu narzędzi).
  for (const id of ['room-w', 'room-h', 'room-d', 'btn-room-door', 'btn-room-window', 'btn-room-roof', 'room-window-type', 'room-openings', 'btn-room-clear', 'plan-tool-select', 'plan-tool-wall', 'plan-tool-label', 'plan-wall-thick', 'plan-walls-clear', 'sec-room-add']) {
    assert.equal(HTML.split('id="' + id + '"').length - 1, 1, id + ': dokładnie jeden');
  }
  assert.match(APP, /room\.openings\.empty/, 'pusta lista ma czytelną podpowiedź');
});

test('S215: narzędzia Ścian przeniesione z płótna do sekcji Ściany; płótno bez paska narzędzi', () => {
  const planFull = HTML.slice(HTML.indexOf('<div id="plan-full"'), HTML.lastIndexOf('</main>'));
  for (const id of ['plan-tool-select', 'plan-tool-wall', 'plan-tool-label', 'plan-wall-thick', 'plan-walls-clear']) {
    assert.ok(!planFull.includes('id="' + id + '"'), id + ' nie zaśmieca płótna');
  }
  assert.ok(planFull.includes('id="plan-tool-status"'), 'plakietka aktywnego narzędzia na płótnie');
  const walls = HTML.slice(HTML.indexOf('id="sec-room-walls"'), HTML.indexOf('id="sec-room-look"'));
  for (const id of ['plan-tool-select', 'plan-tool-wall', 'plan-tool-label', 'plan-wall-thick', 'plan-walls-clear']) {
    assert.ok(walls.includes('id="' + id + '"'), id + ' w sekcji Ściany');
  }
  assert.ok(walls.includes('class="plan-toolbar room-wall-tools"'), 'jeden blok narzędzi ścian');
  assert.ok(!planFull.includes('class="plan-toolbar"'), 'brak pływającego paska na płótnie');
  assert.match(PLAN_UI, /plan-tool-status/, 'plan-ui aktualizuje plakietkę narzędzia');
  assert.match(PLAN_UI, /plan\.tool\.wall/);
  assert.match(CSS, /#sec-room \.room-wall-tools \{[^}]*position:\s*static/, 'narzędzia w panelu nie są pozycjonowane absolutnie');
});

test('S215: Wygląd — podłoga kompaktowa, pas płytek/listwy/LED schowane w Zaawansowanych', () => {
  const look = HTML.slice(HTML.indexOf('id="sec-room-look"'), HTML.indexOf('id="sec-sun"'));
  assert.ok(look.includes('id="sec-room-look-adv"'), 'Zaawansowane w Wyglądzie');
  const advPos = look.indexOf('id="sec-room-look-adv"');
  for (const id of ['band-enabled', 'band-height', 'band-color', 'tile-style', 'tile-format', 'tile-orient', 'tile-grout', 'baseboard-enabled', 'baseboard-height', 'baseboard-color', 'ceiling-light-enabled', 'ceiling-light-variant', 'ceiling-light-color', 'ceiling-light-brightness']) {
    assert.ok(look.indexOf('id="' + id + '"') > advPos, id + ' w Zaawansowanych');
  }
  for (const id of ['wall-color', 'floor-lib', 'floor-custom', 'floor-color', 'floor-type', 'floor-current-name']) {
    assert.ok(look.indexOf('id="' + id + '"') < advPos, id + ' widoczne w Wyglądzie bez rozwijania');
  }
  assert.match(CSS, /#sec-room-look #floor-lib \{[^}]*max-height:\s*210px[^}]*overflow-y:\s*auto/, 'biblioteka podłóg ma ograniczoną wysokość');
  assert.match(HTML, /<details class="room-adv" id="sec-room-look-adv">/, 'Zaawansowane zwinięte domyślnie');
});

test('S215: wymiary — walidacja, Enter i presety rozmiaru', () => {
  assert.match(APP, /ROOM_DIM_RULES/);
  assert.match(APP, /'room-w': \{ min: 1500, max: 12000/);
  assert.match(APP, /'room-h': \{ min: 2000, max: 4000/);
  assert.match(APP, /el\.onchange = \(\) => applyRoom\(true\)/, 'change normalizuje wartość');
  assert.match(APP, /e\.key === 'Enter'[\s\S]*?applyRoom\(true\)/, 'Enter zatwierdza');
  assert.match(APP, /data-room-dim-preset/, 'presety podpięte');
  const presets = HTML.match(/data-room-dim-preset="[^"]+"/g) || [];
  assert.ok(presets.length >= 3, 'co najmniej 3 presety');
  assert.ok(HTML.includes('data-room-dim-preset="3000,4000,2500"'), 'preset 3000 × 4000 × 2500');
});

test('S215: i18n PL/EN — nowe etykiety i parytet', () => {
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  const keys = ['room.dim.width', 'room.dim.depth', 'room.dim.height', 'room.add.door', 'room.add.window', 'room.list.title', 'room.openings.empty', 'room.preset.title', 'room.adv', 'room.tools.hint', 'plan.tool.wall', 'plan.tool.label'];
  for (const k of keys) {
    i18n.setLang('pl'); const pl = i18n.t(k);
    i18n.setLang('en'); const en = i18n.t(k);
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
    assert.notEqual(pl, en, k + ': PL i EN różne');
  }
  i18n.setLang('pl');
  assert.equal(i18n.t('room.add.door'), 'Dodaj drzwi');
  assert.equal(i18n.t('room.add.window'), 'Dodaj okno');
  assert.equal(i18n.t('room.dim.width'), 'Szerokość');
  i18n.setLang('en');
  assert.equal(i18n.t('room.add.door'), 'Add door');
  assert.equal(i18n.t('room.dim.width'), 'Width');
  i18n.setLang('pl');
});

test('S215: płótno — mniej szumu (wymiar raz na kierunek, nazwy nie wychodzą za ściany)', () => {
  assert.match(PLAN_RENDER, /side === 'top' \|\| side === 'left'/, 'wymiar zewnętrzny tylko góra/lewa');
  assert.match(PLAN_RENDER, /const minX = -w \/ 2 \+ tw \/ 2 \+ margin/, 'klamrowanie nazwy w poziomie');
  assert.match(PLAN_RENDER, /const minZ = -d \/ 2 \+ fs \* 0\.8 \+ margin/, 'klamrowanie nazwy w pionie');
  assert.ok(PLAN_RENDER.includes('plan-labels'), 'etykiety nadal rysowane');
});

test('S215: telefon — panel jako dolny sheet, cele 44 px, brak przewijania w poziomie', () => {
  const mobile = CSS.slice(CSS.indexOf('/* === S215: ergonomia Rzutu'));
  assert.match(mobile, /body\.mode-plan #left \{[^}]*top:\s*auto; bottom:\s*0; left:\s*0; right:\s*0;/, 'dolny sheet');
  assert.match(mobile, /body\.mode-plan #left \{[^}]*width:\s*100% !important; max-width:\s*none !important;/, 'pełna szerokość');
  assert.match(mobile, /body\.mode-plan #left \{[^}]*overflow-x:\s*hidden/, 'brak poziomego scrolla panelu');
  assert.match(mobile, /border-radius:\s*16px 16px 0 0/, 'zaokrąglony górny brzeg sheetu');
  assert.match(mobile, /body\.mode-plan #left\.open \{ transform: translateY\(0\); \}/, 'wysuwanie z dołu');
  assert.match(mobile, /#sec-room \.side-sub > summary, #sec-room \.room-adv > summary \{[^}]*min-height:\s*44px/);
  assert.match(mobile, /#sec-room-dims input\[type="number"\] \{[^}]*min-height:\s*44px/);
  assert.match(mobile, /\.room-preset \{[^}]*min-height:\s*44px/);
  assert.match(mobile, /#sec-room \.room-wall-tools button[^}]*min-height:\s*44px/);
  assert.match(mobile, /\.room-add-block \.room-actions button \{[^}]*min-height:\s*58px/);
  assert.match(CSS, /#sec-room \{[^}]*max-width:\s*100%; overflow-x:\s*hidden/, 'sekcja nie rozpycha panelu');
});

test('S215: zachowane ID selektorów używane przez testy i filmy', () => {
  const ids = ['rn-w', 'rn-d', 'rn-h', 'btn-room-window', 'btn-room-door', 'plan-file-btn', 'view-btn', 'plan-dims-toggle', 'plan-grid-toggle', 'plan-tool-bg', 'btn-plan-elev', 'wall-color', 'floor-lib', 'floor-color', 'floor-type', 'band-enabled', 'tile-style', 'baseboard-enabled', 'ceiling-light-enabled', 'room-w', 'room-d', 'room-h', 'room-show', 'room-window-type', 'room-openings', 'btn-room-clear', 'btn-room-roof', 'slope', 'slope-angle', 'btn-plan'];
  for (const id of ids) assert.ok(HTML.includes('id="' + id + '"'), 'jest #' + id);
  assert.ok(HTML.includes('id="plan-file-wrap"') && HTML.includes('id="plan-opts-wrap"'), 'Plik/Widok w górnym pasku');
});
