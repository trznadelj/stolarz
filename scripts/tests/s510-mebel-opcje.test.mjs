// S510: „w meblu opcje znikają” — w trybie Mebel (construction) sekcja „Dodaj” (Szablony/Biblioteka/AI mebel/Dekoracje)
// była ukryta (S192). Teraz jest widoczna także w Meblu — opcje zostają po przełączeniu z Pokoju.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as mp from '../../public/js/mode-panels.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = read('public/app.js');
const HTML = read('public/index.html');
const SRC = read('public/js/mode-panels.js');

test('S510/S667/S677: każdy tryb ma własne sekcje; Mebel tylko Elementy/Okucia/Materiały', () => {
  const all = ['sec-templates', 'sec-elements', 'sec-hardware', 'sec-room', 'sec-sun', 'sec-lamps', 'sec-shots', 'sec-materials'];
  const mebel = mp.visibleSections('construction');
  assert.deepEqual(mebel, ['sec-elements', 'sec-hardware'], 'Mebel: tylko mebel');
  assert.ok(!mp.sectionVisible('construction', 'sec-templates') && mp.sectionVisible('construction', 'sec-elements'), 'S690: Mebel bez Szablonów (zostają Elementy + Okucia)');
  assert.ok(!mebel.includes('sec-room') && !mebel.includes('sec-lamps') && !mebel.includes('sec-shots'), 'Mebel bez Pomieszczenia i Światła');
  assert.deepEqual(mp.visibleSections('plan'), ['sec-room', 'sec-shots'], 'Rzut: Pomieszczenie + Ujęcia');
  assert.deepEqual(mp.visibleSections('presentation'), ['sec-sun', 'sec-lamps', 'sec-shots'], 'Prezentacja: Światło/Ujęcia');
  assert.deepEqual(mp.visibleSections('furniture'), all, 'Pokój: wszystkie sekcje');
});

test('S510 (3): profil nadal może nadpisać sekcje; nieznany tryb → construction', () => {
  const prof = { sections: { construction: ['sec-elements'] } };
  assert.deepEqual(mp.visibleSections('construction', prof), ['sec-elements'], 'profil nadpisuje listę');
  assert.deepEqual(mp.visibleSections('nieznany'), mp.visibleSections('construction'), 'fallback do construction');
});

test('S510 (4): sekcja „Dodaj” jest w DOM przed Elementami, a applyWorkMode używa visibleSections', () => {
  const left = HTML.slice(HTML.indexOf('id="left"'), HTML.indexOf('id="layout"') > 0 ? HTML.indexOf('id="layout"') : undefined);
  const iTpl = HTML.indexOf('id="sec-templates"');
  const iEl = HTML.indexOf('id="sec-elements"');
  assert.ok(iTpl > 0 && iEl > iTpl, 'kolejność: Szablony/Dodaj przed Elementami');
  assert.ok(HTML.includes('id="btn-templates"') && HTML.includes('id="btn-ai-furniture-dodaj"') && HTML.includes('id="btn-library"') && HTML.includes('id="btn-decorations"'), 'przyciski opcji w sekcji Dodaj');
  assert.ok(APP.includes('modePanels.visibleSections(mode, prof)'), 'applyWorkMode korzysta z visibleSections');
  assert.ok(APP.includes("sections.forEach((id) => { const el = $(id); if (el) el.style.display = visible.indexOf(id) >= 0 ? '' : 'none'; });"), 'sekcje włączane/wyłączane wg listy trybu');
  assert.ok(SRC.includes("construction: ['sec-elements', 'sec-hardware']"), 'S690: construction (Mebel) = tylko Elementy i Okucia');
});
