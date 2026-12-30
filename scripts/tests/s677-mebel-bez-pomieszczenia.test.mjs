// S677: każdy tryb ma własny zestaw sekcji lewego panelu: Mebel — tylko Elementy mebla/Okucia/Materiały (+Szablony),
// Rzut — Pomieszczenie (W×H×G, Ściany, Otwory, Wygląd) + Ujęcia, Prezentacja — Światło/Ujęcia (Słońce, Lampki, Ujęcia),
// Pokój — wszystkie sekcje. W hubie Dodaj kafle panelu tylko dla sekcji dostępnych w trybie (Mebel: bez ah-room/ah-light).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as modePanels from '../../public/js/mode-panels.js';
import * as hub from '../../public/js/add-hub.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const HUB = read('public/js/add-hub.js');
const PROFILES = read('public/js/profiles.js');
const APP = read('public/app.js');
const S677 = CSS.slice(CSS.indexOf('/* === S677:'));

test('S677 (1): każdy tryb ma własne sekcje panelu — Mebel bez Pomieszczenia i Światła; Rzut Pomieszczenie; Prezentacja Światło; Pokój wszystko', () => {
  const all = ['sec-templates', 'sec-elements', 'sec-hardware', 'sec-room', 'sec-sun', 'sec-lamps', 'sec-shots', 'sec-materials'];
  const mebel = ['sec-elements', 'sec-hardware']; // S690: Mebel = tylko Elementy mebla + Okucia
  assert.deepEqual(modePanels.visibleSections('construction'), mebel, 'Mebel: tylko Elementy mebla, Okucia, Materiały (+ Szablony)');
  assert.deepEqual(modePanels.visibleSections('plan'), ['sec-room', 'sec-shots'], 'Rzut: Pomieszczenie (W×H×G, Ściany, Otwory, Wygląd) + Ujęcia');
  assert.deepEqual(modePanels.visibleSections('presentation'), ['sec-sun', 'sec-lamps', 'sec-shots'], 'Prezentacja: Światło/Ujęcia (Słońce, Lampki, Ujęcia)');
  assert.deepEqual(modePanels.visibleSections('furniture'), all, 'Pokój: wszystkie sekcje');
  for (const id of ['sec-room', 'sec-sun', 'sec-lamps', 'sec-shots']) assert.equal(modePanels.sectionVisible('construction', id), false, 'Mebel ukrywa ' + id);
  for (const id of ['sec-elements', 'sec-hardware']) assert.equal(modePanels.sectionVisible('construction', id), true, 'Mebel pokazuje ' + id);
  // S690: Materiały (nagłówek + rozwijana zawartość) usunięte z lewego panelu w trybie Mebel
  assert.equal(modePanels.sectionVisible('construction', 'sec-materials'), false, 'S690: Mebel nie pokazuje Materiałów');
  assert.ok(!modePanels.visibleSections('construction').includes('sec-materials'), 'S690: brak sec-materials w MODE_SECTIONS Mebel');
  assert.ok(modePanels.visibleSections('furniture').includes('sec-materials'), 'S690: Materiały zostają w Pokoju');
  assert.match(S677, /body\[data-mode="construction"\] #sec-materials\s*,/, 'S690: CSS ukrywa #sec-materials w Meblu');
  // S690 (doprecyzowanie): w Meblu bez Szablonów/Biblioteki/Dekoracji i bez innych kafli huba Dodaj
  assert.equal(modePanels.sectionVisible('construction', 'sec-templates'), false, 'S690: Mebel bez Szablonów');
  assert.match(S677, /body\[data-mode="construction"\] #sec-templates\s*,/, 'S690: CSS ukrywa #sec-templates w Meblu');
  assert.match(S677, /body\[data-mode="construction"\] #ah-template[\s\S]*?body\[data-mode="construction"\] #ah-kitchen[\s\S]*?display: none !important;/, 'S690: hub Dodaj w Meblu chowa kafle Szablonow/kreatorow (zostaje Elementy mebla)');
  assert.ok(!modePanels.visibleSections('construction').includes('sec-templates') && !modePanels.visibleSections('construction').includes('sec-materials'), 'S690: Mebel tylko sec-elements i sec-hardware');
  assert.deepEqual(modePanels.visibleSections('furniture'), ['sec-templates', 'sec-elements', 'sec-hardware', 'sec-room', 'sec-sun', 'sec-lamps', 'sec-shots', 'sec-materials'], 'S690: Pokój bez zmian (wszystkie)');
  assert.deepEqual(modePanels.visibleSections('plan'), ['sec-room', 'sec-shots'], 'S690: Rzut bez zmian');
  assert.deepEqual(modePanels.visibleSections('presentation'), ['sec-sun', 'sec-lamps', 'sec-shots'], 'S690: Prezentacja bez zmian');
  assert.ok(HTML.includes('id="sec-materials"'), 'S690: sekcja Materiały zostaje w DOM (inne tryby)');
  // Pomieszczenie (W/H/G + Ściany + Otwory + Wygląd) to jedna sekcja sec-room — w Meblu ukryta w całości
  const secRoom = HTML.slice(HTML.indexOf('id="sec-room"'), HTML.indexOf('id="sec-room"') + 9000);
  for (const id of ['sec-room-dims', 'room-w', 'room-h', 'room-d', 'sec-room-walls', 'sec-room-openings', 'sec-room-look']) assert.ok(secRoom.includes('id="' + id + '"'), 'w sec-room jest #' + id);
  for (const id of ['sec-sun', 'sec-lamps', 'lamp-brightness', 'sec-shots']) assert.ok(HTML.includes('id="' + id + '"'), 'sekcja światła w DOM: ' + id);
  // profile: DIY w Meblu bez okuć/Pomieszczenia/Światła; sprzedawca w Prezentacji — szablony/materiały + światło/ujęcia
  assert.ok(PROFILES.includes("construction: ['sec-elements']"), 'profil DIY: Mebel tylko podstawy');
  assert.ok(PROFILES.includes("presentation: ['sec-templates', 'sec-sun', 'sec-shots', 'sec-materials']"), 'profil sprzedawcy: Prezentacja');
  assert.ok(APP.includes('modePanels.visibleSections(mode, prof)'), 'applyWorkMode używa visibleSections');
  assert.ok(APP.includes("sections.forEach((id) => { const el = $(id); if (el) el.style.display = visible.indexOf(id) >= 0 ? '' : 'none'; });"), 'sekcje włączane/wyłączane wg listy trybu');
  // CSS S677: Mebel ukrywa sekcje Pomieszczenia i Światła (także zanim JS zadziała)
  for (const id of ['sec-room', 'sec-sun', 'sec-lamps', 'sec-shots']) assert.match(S677, new RegExp('body\\[data-mode="construction"\\] #' + id), 'CSS ukrywa #' + id + ' w Meblu');
});

test('S677 (2): hub Dodaj — kafle panelu zależne od trybu: Mebel ah-room/ah-light ukryte i nieaktywne, ah-elements działa; Rzut/Prezentacja analogicznie', () => {
  assert.match(S677, /body\[data-mode="construction"\] #ah-light \{[^}]*display:\s*none !important/, 'Mebel: CSS ukrywa ah-light (ah-room usunięty w S692)');
  assert.ok(!/body\[data-mode="construction"\][^{]*#ah-elements/.test(S677), 'Mebel: ah-elements zostaje widoczny');
  assert.match(S677, /body\[data-mode="plan"\] #ah-elements,\s*body\[data-mode="plan"\] #ah-light \{[^}]*display:\s*none !important/, 'Rzut: ukryte ah-elements i ah-light (zostaje ah-room)');
  assert.match(S677, /body\[data-mode="presentation"\] #ah-elements \{[^}]*display:\s*none !important/, 'Prezentacja: ukryte ah-elements (zostaje ah-light)');
  const hubSlice = HTML.slice(HTML.indexOf('id="add-hub"'), HTML.indexOf('<div id="layout">'));
  for (const id of ['ah-elements', 'ah-light']) assert.ok(hubSlice.includes('id="' + id + '"'), 'kafel w DOM (S667): ' + id);
  for (const id of ['ah-creator', 'ah-examples', 'ah-empty', 'ah-room']) assert.ok(!hubSlice.includes('id="' + id + '"'), 'S692: kafel usunięty z huba: ' + id);
  assert.ok(HUB.includes("import { visibleSections } from './mode-panels.js';"), 'add-hub korzysta z visibleSections trybu');
  assert.ok(HUB.includes("const allowSec = visibleSections(bodyMode || 'furniture');") && HUB.includes("filter((id) => id && allowSec.includes(id));"), 'kafel przewija tylko do sekcji dostępnych w trybie');
  // runtime fake-DOM: Mebel — ah-room/ah-light nic nie robią, ah-elements działa; Rzut — ah-room działa, ah-light nie; Prezentacja — ah-light działa, ah-room nie
  const handlers = [];
  const mkCls = (init) => { const set = new Set(init || []); return { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle: (c, on) => { if (on === undefined) on = !set.has(c); if (on) set.add(c); else set.delete(c); return on; } }; };
  const hubEl = { classList: mkCls(['add-hub', 'hidden']), setAttribute() {}, addEventListener(tg, fn) { if (tg === 'click') handlers.push(fn); } };
  const left = { classList: mkCls(['left']) };
  const mkSec = () => ({ tagName: 'DETAILS', open: false, scrolled: 0, scrollIntoView() { this.scrolled++; } });
  const secRoom = mkSec(), secEls = mkSec(), secSun = mkSec(), secLamps = mkSec(), secShots = mkSec(), secHW = mkSec();
  const body = { dataset: { mode: 'construction' }, classList: mkCls() };
  const els = { 'add-hub': hubEl, left, 'sec-room': secRoom, 'sec-sun': secSun, 'sec-lamps': secLamps, 'sec-shots': secShots, 'sec-elements': secEls, 'sec-hardware': secHW };
  const ctrl = hub.initAddHub({ $: (id) => els[id] || null, doc: { body, addEventListener() {} } });
  const fire = (panelAttr) => { ctrl.open(); const tile = { getAttribute: (k) => (k === 'data-ah-panel' ? panelAttr : null) }; handlers.forEach((fn) => fn({ target: { closest: (sel) => (sel === '[data-ah-panel]' ? tile : null) } })); };
  // Mebel
  fire('sec-room'); fire('sec-sun,sec-lamps,sec-shots');
  assert.equal(secRoom.scrolled, 0, 'Mebel: ah-room nieaktywny (brak scrolla do sec-room)');
  assert.equal(secSun.scrolled + secLamps.scrolled + secShots.scrolled, 0, 'Mebel: ah-light nieaktywny');
  assert.equal(left.classList.contains('open'), false, 'Mebel: panel statyczny — bez szuflady');
  fire('sec-elements,sec-hardware');
  assert.equal(secEls.scrolled, 1, 'Mebel: ah-elements działa (scroll do Elementów mebla)');
  assert.equal(secEls.open, true, 'sekcja Elementy rozwinięta');
  // Rzut
  body.dataset.mode = 'plan';
  fire('sec-room');
  assert.equal(secRoom.scrolled, 1, 'Rzut: ah-room działa (Pomieszczenie widoczne)');
  fire('sec-sun,sec-lamps,sec-shots'); fire('sec-elements,sec-hardware');
  assert.equal(secSun.scrolled, 0, 'Rzut: ah-light nieaktywny');
  assert.equal(secEls.scrolled, 1, 'Rzut: ah-elements nieaktywny (bez nowego scrolla)');
  // Prezentacja
  body.dataset.mode = 'presentation';
  fire('sec-sun,sec-lamps,sec-shots');
  assert.equal(secSun.scrolled, 1, 'Prezentacja: ah-light działa (Słońce/Lampki/Ujęcia)');
  fire('sec-room'); fire('sec-elements,sec-hardware');
  assert.equal(secRoom.scrolled, 1, 'Prezentacja: ah-room nieaktywny');
  assert.equal(secEls.scrolled, 1, 'Prezentacja: ah-elements nieaktywny');
  // Pokój — wszystko dostępne
  body.dataset.mode = 'furniture';
  fire('sec-room');
  assert.equal(secRoom.scrolled, 2, 'Pokój: ah-room działa');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
