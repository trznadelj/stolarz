// S667 (po S649): dostęp do lewego panelu — w Meblu/Rzucie statyczny panel; w hubie Dodaj kafle „Elementy mebla”,
// „Pomieszczenie”, „Jasność i ujęcia” otwierają panel na właściwej sekcji; wszystkie sekcje widoczne w każdym trybie;
// demo Kuchnia — okno wróciło na tylną ścianę (bez konfliktów z zabudową).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as modePanels from '../../public/js/mode-panels.js';
import * as rooms from '../../public/js/rooms-data.js';
import * as kitchen from '../../public/js/kitchen.js';
import { initAddHub } from '../../public/js/add-hub.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const HUB = read('public/js/add-hub.js');
const PROFILES = read('public/js/profiles.js');
const S667 = CSS.slice(CSS.indexOf('/* === S667:'));

test('S667 (1): tryb Mebel i Rzut — statyczny lewy panel na desktopie (elementy mebla, okucia, materiały) + ukryty FAB', () => {
  assert.match(S667, /body\[data-mode="construction"\][^{]*#left[^{]*\{[^}]*position:\s*static;[^}]*transform:\s*none/, 'Mebel: #left statyczny (nie szuflada)');
  assert.match(S667, /body\[data-mode="plan"\][^{]*#left[^{]*\{[^}]*position:\s*static;[^}]*transform:\s*none/, 'Rzut: #left statyczny');
  assert.match(S667, /body\[data-mode="construction"[^#]*#layout \{[^}]*grid-template-columns:\s*275px 1fr 300px !important/, 'Mebel: układ z lewym panelem 275 px');
  assert.match(S667, /body\[data-mode="plan"[^#]*#layout \{[^}]*grid-template-columns:\s*275px 1fr !important/, 'Rzut: 275px 1fr');
  assert.match(S667, /body\[data-mode="construction"[^#]*#fab-add,\s*body\[data-mode="plan"[^#]*#fab-add \{[^}]*display:\s*none !important/, 'desktop: FAB ukryty, gdy panel jest widoczny (mobile bez zmian)');
  // elementy mebla (płyty, drzwi, szuflady, łączniki, zawiasy) są w index.html
  for (const k of ['data-add="panel"', 'data-add="door"', 'data-add="drawer"', 'id="sec-hardware"', 'id="sec-elements"']) assert.ok(HTML.includes(k), 'lewy panel: ' + k);
  // wszystkie sekcje widoczne w każdym trybie (nic nie znika po S649; Sterowanie w Pomocy)
  const all = ['sec-templates', 'sec-elements', 'sec-hardware', 'sec-room', 'sec-sun', 'sec-lamps', 'sec-shots', 'sec-materials'];
  assert.deepEqual(modePanels.visibleSections('furniture'), all, 'Pokój: pełna lista sekcji (S677)');
  assert.deepEqual(modePanels.visibleSections('presentation'), ['sec-sun', 'sec-lamps', 'sec-shots'], 'Prezentacja: Światło/Ujęcia (S677)');
  assert.deepEqual(modePanels.visibleSections('plan'), ['sec-room', 'sec-shots'], 'Rzut: Pomieszczenie + Ujęcia (S677)');
  assert.deepEqual(modePanels.visibleSections('construction'), ['sec-elements', 'sec-hardware'], 'Mebel: tylko mebel (S677)');
  for (const id of all) assert.ok(HTML.includes('id="' + id + '"'), 'sekcja w index.html: ' + id);
  assert.ok(!HTML.slice(HTML.indexOf('<aside id="left">'), HTML.indexOf('</aside>')).includes('id="sec-controls"'), 'Sterowanie nadal w Pomocy (S649)');
  assert.ok(PROFILES.includes("construction: ['sec-elements']"), 'S677: profil DIY Mebel tylko podstawy');
  assert.ok(PROFILES.includes("presentation: ['sec-templates', 'sec-sun', 'sec-shots', 'sec-materials']"), 'S677: profil sprzedawcy w Prezentacji — szablony/materiały + światło/ujęcia');
});

test('S667 (2): hub Dodaj — kafle „Elementy mebla”, „Pomieszczenie”, „Jasność i ujęcia” otwierają panel na sekcji (desktop i telefon)', () => {
  const hubSlice = HTML.slice(HTML.indexOf('id="add-hub"'), HTML.indexOf('<div id="layout">'));
  assert.match(hubSlice, /id="ah-elements"[^>]*data-ah-panel="sec-elements,sec-hardware"/, 'kafelek Elementy mebla → sekcje elementów i okuć');
  assert.ok(!hubSlice.includes('id="ah-room"'), 'S692: kafel Pomieszczenie usunięty z huba (jest Rzut)');
  assert.match(hubSlice, /id="ah-light"[^>]*data-ah-panel="sec-sun,sec-lamps,sec-shots"/, 'kafelek Jasność i ujęcia → słońce, lampki, ujęcia');
  for (const k of ['ah.elements', 'ah.elementsSub', 'ah.light', 'ah.lightSub']) assert.ok(hubSlice.includes('data-i18n="' + k + '"'), 'i18n kafla: ' + k);
  // kontrola W×H×G i jasności lampek w sekcjach
  for (const id of ['room-w', 'room-h', 'room-d', 'lamp-brightness', 'sec-sun', 'sec-shots']) assert.ok(HTML.includes('id="' + id + '"'), 'kontrolka w panelu: ' + id);
  // i18n PL/EN
  i18n.setLang('pl');
  assert.equal(i18n.t('ah.room'), 'Pomieszczenie');
  assert.equal(i18n.t('ah.light'), 'Jasność i ujęcia');
  assert.equal(i18n.t('ah.elements'), 'Elementy mebla');
  i18n.setLang('en');
  assert.equal(i18n.t('ah.room'), 'Room');
  assert.equal(i18n.t('ah.light'), 'Light & shots');
  assert.equal(i18n.t('ah.elements'), 'Furniture elements');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  // logika huba: klik kafla data-ah-panel otwiera szufladę #left, otwiera sekcję i przewija
  const handlers = [];
  const mkCls = (init) => { const set = new Set(init || []); return { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle: (c, on) => { if (on === undefined) on = !set.has(c); if (on) set.add(c); else set.delete(c); return on; } }; };
  const hubEl = { classList: mkCls(['add-hub', 'hidden']), setAttribute() {}, addEventListener(t, fn) { if (t === 'click') handlers.push(fn); } };
  const backdrop = { classList: mkCls(['hidden']) };
  const left = { classList: mkCls(['left']) };
  const secRoom = { tagName: 'DETAILS', open: false, scrolled: 0, scrollIntoView() { this.scrolled++; } };
  const body = { dataset: { mode: 'furniture' }, classList: mkCls() };
  const secEl = { tagName: 'SECTION', scrolled: 0, scrollIntoView() { this.scrolled++; } };
  const els = { 'add-hub': hubEl, 'panel-backdrop': backdrop, left, 'sec-room': secRoom, 'sec-elements': secEl };
  const doc = { body, addEventListener() {} };
  const ctrl = initAddHub({ $: (id) => els[id] || null, doc });
  ctrl.open();
  assert.equal(hubEl.classList.contains('hidden'), false, 'hub otwarty');
  const tile = { getAttribute: (k) => (k === 'data-ah-panel' ? 'sec-room' : null) };
  const evt = { target: { closest: (sel) => (sel === '[data-ah-panel]' ? tile : null) } };
  handlers.forEach((fn) => fn(evt));
  assert.equal(hubEl.classList.contains('hidden'), true, 'hub zamknięty po kliknięciu kafla');
  assert.equal(left.classList.contains('open'), true, 'szuflada #left otwarta (Pokój/Prezentacja)');
  assert.equal(backdrop.classList.contains('hidden'), false, 'tło panelu widoczne');
  assert.equal(body.classList.contains('panel-open'), true, 'body.panel-open');
  assert.equal(secRoom.open, true, 'sekcja Pomieszczenie rozwinięta');
  assert.equal(secRoom.scrolled, 1, 'scroll do sekcji Pomieszczenie');
  // w Meblu (panel statyczny) nie dodajemy .open — tylko otwarcie sekcji i scroll
  left.classList.remove('open'); backdrop.classList.add('hidden'); body.classList.remove('panel-open'); body.dataset.mode = 'construction';
  handlers.forEach((fn) => fn(evt));
  assert.equal(left.classList.contains('open'), false, 'Mebel: panel statyczny — bez szuflady .open');
  assert.equal(secRoom.scrolled, 1, 'S677: Mebel — kafel Pomieszczenia ignorowany (sekcja ukryta w tym trybie)');
  const tileBoth = { getAttribute: (k) => (k === 'data-ah-panel' ? 'sec-room,sec-elements' : null) };
  handlers.forEach((fn) => fn({ target: { closest: (sel) => (sel === '[data-ah-panel]' ? tileBoth : null) } }));
  assert.equal(secEl.scrolled, 1, 'Mebel: kafel filtruje do dozwolonych sekcji i przewija do Elementów');
  assert.equal(secRoom.scrolled, 1, 'Mebel: Pomieszczenie nadal bez scrolla');
  assert.ok(HUB.includes("const panelTile = tgt.closest('[data-ah-panel]');"), 'obsługa data-ah-panel w add-hub.js');
});

test('S667 (3): demo Kuchnia — okno wróciło na tylną ścianę (pos 0.2675, 1200 mm), zero konfliktów z zabudową; prawe okno zostaje; ref-01 ma okno', () => {
  const ops = rooms.ROOM_OPENINGS['Kuchnia'] || [];
  const back = ops.find((o) => o.type === 'window' && o.wall === 'back');
  const right = ops.find((o) => o.type === 'window' && o.wall === 'right');
  assert.ok(back, 'okno na tylnej ścianie wróciło');
  assert.equal(back.pos, 0.2675, 'pozycja jak przed S645');
  assert.equal(back.w, 1200, 'szerokość 1200');
  assert.ok(right, 'prawe okno z S645 zostaje');
  resetStore(store);
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  ops.forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w, o));
  const run = Object.assign({}, rooms.ROOM_KITCHEN_RUN['Kuchnia']);
  kitchen.setKitchenRun(run);
  const lay = kitchen.computeLayout(run);
  assert.equal((lay.openingConflicts || []).length, 0, 'brak konfliktów ciągu z oknami: ' + JSON.stringify(lay.openingConflicts || []));
  const slot = lay.wallItems.find((w) => w.item.id === 'k-ex-empty-top');
  assert.ok(slot && slot.width === 1670, 'S719: puste miejsce górne 1670 mm (zamiast upperOffset)');
  const upper = lay.wallItems.filter((w) => !(w.type && w.type.empty)).map((w) => [Math.min(w.x1, 4000), Math.max(w.x0, 0)]);
  assert.ok(upper.every(([x1, x0]) => x0 >= 1670 - 1), 'górne szafki zaczynają się od 1670 (za oknem 470..1670): ' + JSON.stringify(upper));
  // okno na ścianie tylnej: 0.2675 * 4000 = 1070 środek → 470..1670, parapet > 0 (szafka dolna pod oknem OK)
  const b = back.pos * 4000;
  assert.ok(Math.abs(b - 1070) < 1, 'środek okna 1070 mm: ' + b);
  // kuchnia-ref-01 nadal ma okno (lewa ściana, pos 0.55) — nie zgubiła go w S656
  const refSrc = read('public/js/demo-kuchnie-ref.js');
  assert.ok(refSrc.includes("kind: 'kuchnia-ref-01'") && refSrc.includes("{ type: 'window', wall: 'left', pos: 0.55, w: 1500, h: 1400, sill: 950, winType: 'double' }"), 'ref-01: okno na lewej ścianie (pos 0.55, 1500×1400)');
});
