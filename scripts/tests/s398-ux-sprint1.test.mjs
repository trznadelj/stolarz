// S398: UX sprint 1 — kafelek Półka, widoczny pasek narzędzi, język ludzki + słownik, panel Prosto/Więcej, empty hint.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import { SHELF_DIMS, addShelfNow } from '../../public/js/panel-add.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const CSS = read('public/style.css');
const PROPS = read('public/js/props.js');
const UI = read('public/js/ui-controls.js');

test('S398: Dodaj → Półka — kafelek, dodawanie 564×500×18, undo i zaznaczenie', () => {
  resetStore(store);
  i18n.setLang('pl');
  const sec = HTML.slice(HTML.indexOf('id="sec-elements"'), HTML.indexOf('id="sec-hardware"'));
  assert.ok(sec.includes('data-add="shelf"'), 'kafelek Półka w Elementach');
  assert.ok(sec.includes('data-i18n="el.shelf"'), 'etykieta i18n kafelka');
  assert.equal(i18n.tIn('el.shelf', 'pl'), 'Półka');
  assert.equal(i18n.tIn('el.shelf', 'en'), 'Shelf');
  assert.ok(APP.includes("import { openPanelAddDialog, addShelfNow } from './js/panel-add.js'"));
  assert.ok(APP.includes("if (type === 'shelf') { addShelfNow("), 'app.js: obsługa data-add=shelf');

  assert.deepEqual(SHELF_DIMS, { width: 564, height: 500, thickness: 18 });
  let changed = 0, picked = null;
  const el = addShelfNow({ afterStateChange: () => { changed++; }, setSelected: (id) => { picked = id; } });
  assert.ok(el && el.type === 'panel');
  assert.equal(el.name, 'Półka 1');
  assert.equal(el.width, 564); assert.equal(el.height, 500); assert.equal(el.thickness, 18);
  assert.equal(el.isShelf, true);
  assert.equal(store.state.elements.length, 1);
  assert.equal(changed, 1); assert.equal(picked, el.id);
  assert.equal(store.undoStack.length, 1, 'undo: Dodanie półki');
  assert.ok(store.undoStack.length > 0);
  const el2 = addShelfNow({ afterStateChange: (() => {}), setSelected: (() => {}) });
  assert.equal(el2.name, 'Półka 2');
  assert.equal(el2.width, 564);
  // wymiary nadpisywalne
  resetStore(store);
  const el3 = addShelfNow({}, { width: 800, height: 300, thickness: 18 });
  assert.equal(el3.width, 800); assert.equal(el3.height, 300);
});

test('S398: widoczny pasek narzędzi — przyciski Ołówek/Linia/Metr/Przesuń/Rozciągnij/Obróć + aktywacja', () => {
  const tg = HTML.slice(HTML.indexOf('id="tool-group"'), HTML.indexOf('id="axis-lock"'));
  assert.ok(tg.includes('id="tool-quick"'), 'kontener szybkich narzędzi w #tool-group');
  ['move', 'resize', 'rotate', 'pencil', 'guide', 'measure'].forEach((t) => {
    const id = 'id="toolq-' + t + '"';
    assert.ok(tg.includes(id), 'przycisk ' + id);
    assert.ok(tg.includes('data-tool="' + t + '"'));
  });
  assert.ok(tg.includes('data-i18n="tool.pencil"') && tg.includes('data-i18n="tool.guide"'), 'i18n etykiet przycisków');
  assert.ok(tg.includes('title="Linia pomocnicza (G)"'), 'tooltip Linia pomocnicza');
  assert.ok(tg.includes('title="Ołówek (O)"') && tg.includes('title="Metr (M)"'), 'tooltipy skrótów (S423: Ołówek = O, P = Wyciągnij)');
  assert.ok(tg.includes('id="toolq-pushpull"') && tg.includes('title="Wyciągnij (P)"'), 'S423: szybki przycisk Wyciągnij (P) na pasku');
  assert.ok(APP.includes("document.querySelectorAll('#tool-quick .tb-quick-btn').forEach((b) => { b.onclick = () => setToolUI(b.dataset.tool); })"), 'klik → setToolUI');
  assert.ok(APP.includes("b.classList.toggle('active', on)") && APP.includes('aria-pressed'), 'aktywny przycisk podświetlony');
  assert.ok(APP.includes("pToolHide.indexOf('tool-' + b.dataset.tool) >= 0"), 'profile ukrywają szybkie narzędzia');
  // CSS: blok S398 z regułami paska (tylko @media na najwyższym poziomie)
  const start = CSS.indexOf('/* === S398:');
  const block = start >= 0 ? CSS.slice(start) : '';
  assert.ok(start >= 0, 'blok CSS S398');
  assert.ok(block.includes('#tool-quick .tb-quick-btn'), 'style przycisków');
  assert.ok(block.includes('@media (min-width: 1450px)') && block.includes('#tool-quick .tb-quick-btn .tb-label { display: inline; }'), 'etykiety na szerokim ekranie');
  assert.ok(block.includes('@media (max-width: 820px)'), 'mobile 44 px');
  const noBraces = block.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const topLine = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(topLine, [], 'tylko @media na najwyższym poziomie S398');
});

test('S398: język ludzki — Kontrola projektu, Lista części, Linia pomocnicza, empty hint', () => {
  assert.equal(i18n.tIn('btn.drc', 'pl'), 'Kontrola projektu');
  assert.equal(i18n.tIn('btn.drc', 'en'), 'Project check');
  assert.equal(i18n.tIn('drc.title', 'pl'), 'Kontrola projektu');
  assert.equal(i18n.tIn('drc.title', 'en'), 'Project check');
  assert.equal(i18n.tIn('ws.item.drc', 'pl'), 'Kontrola projektu');
  assert.equal(i18n.tIn('ws.item.drc', 'en'), 'Project check');
  assert.equal(i18n.tIn('ws.item.bom', 'pl'), 'Lista części');
  assert.equal(i18n.tIn('ws.item.bom', 'en'), 'Parts list');
  assert.ok(i18n.tIn('bom.titleText', 'pl').startsWith('Lista części'));
  assert.ok(i18n.tIn('bom.titleText', 'en').startsWith('Parts list'));
  assert.ok(!i18n.tIn('bom.titleText', 'pl').includes('BOM'), 'BOM tylko w dymku/słowniku');
  assert.equal(i18n.tIn('tool.guide', 'pl'), 'Linia pomocnicza');
  assert.equal(i18n.tIn('tool.guide', 'en'), 'Guide line');
  assert.ok(i18n.tIn('tool.guideTitle', 'pl').includes('prowadnica'), 'tooltip wspomina prowadnicę');
  assert.ok(i18n.tIn('tool.desc.guide', 'pl').includes('prowadnica'));

  // Empty state (S404): karta z 3 głównymi akcjami zamiast sprzecznego hintu
  const hint = HTML.slice(HTML.indexOf('id="empty-hint"'), HTML.indexOf('id="raytrace-status"'));
  assert.ok(hint.includes('class="empty-card"'), 'karta empty state');
  ['btn-empty-template', 'btn-empty-ai', 'btn-empty-example'].forEach((id) => assert.ok(hint.includes('id="' + id + '"'), 'akcja ' + id));
  assert.equal(hint.split('class="empty-act"').length - 1, 3, '3 główne akcje');
  assert.equal(i18n.tIn('empty.hint', 'pl'), 'Wybierz szablon, opisz mebel przez AI albo wczytaj gotowy przykład.');
  assert.ok(i18n.tIn('empty.hint', 'en').includes('template') && i18n.tIn('empty.hint', 'en').includes('AI'));
  assert.ok(i18n.tIn('empty.title', 'pl').length > 5 && i18n.tIn('empty.title', 'en').length > 5);
  assert.equal(i18n.checkI18nParity().ok, true, 'paritet i18n');
});

test('S398: słownik pojęć — ? w Okuciu, sekcja w Pomocy, klucze PL/EN', () => {
  assert.ok(HTML.includes('id="btn-glossary"') && HTML.includes('class="glossary-q"'), 'przycisk ? w sekcji Okucia');
  assert.ok(HTML.includes('data-i18n-title="glossary.confirmatTitle"') && HTML.includes('data-i18n-title="glossary.eccentricTitle"'), 'tooltipy żargonu');
  assert.ok(APP.includes("$('btn-glossary')") && APP.includes('help-glossary'), 'app.js: ? otwiera Pomoc i przewija do słownika');
  assert.ok(UI.includes('id="help-glossary"') && UI.includes("i18n.t('help.glossaryTitle')"), 'Pomoc ma sekcję słownika');
  const terms = ['eccentric', 'confirmat', 'gola', 'push', 'hdf', 'panelT', 'edging', 'grain', 'drc', 'bom', 'guide'];
  terms.forEach((k) => {
    assert.ok(UI.includes("'" + k + "'"), 'słownik wymienia ' + k);
    const pl = i18n.tIn('glossary.' + k, 'pl'), en = i18n.tIn('glossary.' + k, 'en');
    assert.ok(pl && pl !== 'glossary.' + k && pl.length > 20, 'PL glossary.' + k);
    assert.ok(en && en !== 'glossary.' + k && en.length > 20, 'EN glossary.' + k);
  });
  assert.ok(/Mimośród/.test(i18n.tIn('glossary.eccentric', 'pl')) && /Gola/.test(i18n.tIn('glossary.gola', 'pl')) && /HDF/.test(i18n.tIn('glossary.hdf', 'pl')));
  assert.ok(i18n.tIn('glossary.guide', 'pl').includes('NIE prowadnica szuflady'), 'rozróżnia linię i prowadnicę szuflady');
  assert.equal(i18n.tIn('glossary.open', 'pl'), 'Słownik pojęć');
  assert.equal(i18n.tIn('help.glossaryTitle', 'en'), 'Glossary of terms');
});

test('S398: panel właściwości — tryb Prosto (domyślnie) / Więcej, ukryte bloki props-adv', () => {
  assert.ok(PROPS.includes("PROPS_MODE_KEY = 'stolarz_props_mode'"), 'zapis preferencji');
  assert.ok(PROPS.includes('propsModeMore()') && PROPS.includes("localStorage.getItem(PROPS_MODE_KEY) === 'more'"), 'domyślnie Prosto');
  assert.ok(PROPS.includes("wrap.classList.toggle('props-simple', !moreProps)"));
  assert.ok(PROPS.includes('id="props-mode-simple"') && PROPS.includes('id="props-mode-more"'), 'przełącznik Prosto/Więcej');
  assert.ok(/props-adv[^\n]{0,30}freeRotHtml/.test(PROPS), 'obrót w Więcej');
  assert.ok(/props-adv[^\n]{0,30}panelCutHtml/.test(PROPS), 'wycięcia w Więcej');
  assert.ok(PROPS.includes('asm-details props-adv'), 'okleina/krawędzie/zawiasy/pozycja w Więcej');
  assert.ok(PROPS.includes('props-field props-adv') && /props-adv[^\n]{0,30}extraHandleHtml/.test(PROPS), 'dodatkowe pola uchwytu w Więcej');
  assert.ok(CSS.includes('.props-simple .props-adv { display: none !important; }'), 'CSS ukrywa Więcej w trybie Prosto');
  assert.ok(CSS.includes('.props-mode-toggle button.active'), 'podświetlenie aktywnego trybu');
  assert.equal(i18n.tIn('props.mode.simple', 'pl'), 'Prosto');
  assert.equal(i18n.tIn('props.mode.more', 'pl'), 'Więcej');
  assert.equal(i18n.tIn('props.mode.simple', 'en'), 'Simple');
  assert.equal(i18n.tIn('props.mode.more', 'en'), 'More');
});
