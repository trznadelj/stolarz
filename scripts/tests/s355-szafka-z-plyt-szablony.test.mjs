// S355: „Szafka z płyt” nie jest podstawowym komponentem w panelu Dodaj —
// kreator ma wejście w oknie Szablony (sekcja Kreatory) i otwiera dialog z W/H/D, półkami i drzwiami.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import { openQuickCabinetDialog } from '../../public/js/quick-cabinet.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();

function mkEl(id) {
  const s = new Set();
  return {
    id, value: '',
    classList: { add: (c) => s.add(c), remove: (c) => s.delete(c), contains: (c) => s.has(c) },
    focus() {}, select() {}
  };
}

test('S355: Dodaj — tylko podstawowe elementy, bez Szafki z płyt', () => {
  const start = HTML.indexOf('id="sec-elements"');
  const end = HTML.indexOf('id="sec-hardware"');
  assert.ok(start > 0 && end > start, 'sekcja Elementy istnieje');
  const dodaj = HTML.slice(start, end);
  assert.doesNotMatch(dodaj, /quick-cabinet/, 'Dodaj nie ma quick-cabinet');
  assert.doesNotMatch(dodaj, /quickCabinet/, 'Dodaj nie ma i18n quickCabinet');
  for (const basic of ['panel', 'door', 'drawer', 'frame']) {
    assert.ok(dodaj.includes('data-add="' + basic + '"'), 'Dodaj ma element: ' + basic);
  }
});

test('S355: Szablony — kafelek „Szafka z płyt” w sekcji Kreatory', () => {
  const ovStart = HTML.indexOf('id="overlay-templates"');
  const ovEnd = HTML.indexOf('id="overlay-library"');
  assert.ok(ovStart > 0 && ovEnd > ovStart, 'okno Szablony istnieje');
  const tpl = HTML.slice(ovStart, ovEnd);
  const btnIdx = tpl.indexOf('id="btn-quick-cabinet"');
  assert.ok(btnIdx > 0, 'przycisk btn-quick-cabinet w Szablonach');
  assert.ok(btnIdx > tpl.indexOf('id="tpl-creators-title"') && btnIdx < tpl.indexOf('id="templates-grid"'), 'kafelek w sekcji Kreatory, na górze siatki');
  const btn = tpl.slice(btnIdx - 60, tpl.indexOf('</button>', btnIdx) + 9);
  assert.match(btn, /creator-card/, 'wyrazisty kafelek kreatora');
  assert.match(btn, /data-tpl-quick-cabinet/);
  assert.match(btn, /data-i18n="tpl\.quickCabinet"/);
  assert.match(btn, /data-i18n="tpl\.quickCabinetDesc"/);
  assert.ok(btn.includes('🧩'), 'ikona puzzla');
});

test('S355: app.js — handler w Szablonach otwiera dialog quick-cabinet', () => {
  assert.match(APP, /const btnQuickCabinet = \$\(\'btn-quick-cabinet\'\)/, 'app.js wiąże btn-quick-cabinet');
  const hStart = APP.indexOf("const btnQuickCabinet = $('btn-quick-cabinet')");
  const handler = APP.slice(hStart, hStart + 600);
  assert.match(handler, /overlay-templates.*classList\.add\('hidden'\)/, 'zamyka okno Szablony');
  assert.match(handler, /openQuickCabinetDialog\(/, 'otwiera kreator');
  assert.match(handler, /afterStateChange/, 'przekazuje afterStateChange');
  assert.match(handler, /setSelected/, 'przekazuje setSelected');
  assert.match(handler, /frameElements/, 'przekazuje frameElements');
  assert.doesNotMatch(APP, /type === 'quick-cabinet'/, 'addElement nie obsługuje już quick-cabinet');
  assert.ok(APP.includes("lazyLoad('./js/quick-cabinet.js')") && APP.includes('qc.openQuickCabinetDialog('), 'lazy import dialogu (S543)');
});

test('S355: dialog kreatora otwiera się i buduje szafkę z płyt', () => {
  resetStore(store); i18n.setLang('pl');
  const prevDoc = globalThis.document;
  const ids = ['overlay-quick-cabinet', 'qc-w', 'qc-h', 'qc-d', 'qc-t', 'qc-shelves', 'qc-doors', 'qc-open', 'qc-back', 'qc-conn-top', 'qc-conn-bottom', 'qc-plinth', 'btn-qc-build', 'btn-qc-cancel'];
  const els = {};
  ids.forEach((id) => { els[id] = mkEl(id); });
  els['overlay-quick-cabinet'].classList.add('hidden');
  globalThis.document = Object.assign({}, prevDoc, { getElementById: (id) => els[id] || null });
  try {
    let after = 0, framed = 0, selected = 0;
    const ov = openQuickCabinetDialog({ afterStateChange: () => after++, setSelected: () => selected++, frameElements: () => framed++ });
    assert.equal(ov, els['overlay-quick-cabinet']);
    assert.equal(ov.classList.contains('hidden'), false, 'dialog widoczny');
    assert.equal(els['qc-w'].value, 600, 'domyślna szerokość');
    assert.equal(els['qc-doors'].value, '2', 'domyślne drzwi');
    els['btn-qc-build'].onclick();
    assert.equal(els['overlay-quick-cabinet'].classList.contains('hidden'), true, 'dialog zamknięty po budowie');
    assert.equal(store.state.groups.length, 1, 'szafka dodana jako grupa');
    assert.equal(after, 1); assert.equal(framed, 1); assert.ok(selected >= 1);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('S355: i18n PL/EN — klucze kreatora i parytet', () => {
  assert.equal(i18n.tIn('tpl.quickCabinet', 'pl'), 'Szafka z płyt — kreator');
  assert.equal(i18n.tIn('tpl.quickCabinet', 'en'), 'Cabinet from boards — builder');
  assert.ok(i18n.tIn('tpl.quickCabinetDesc', 'pl'));
  assert.ok(i18n.tIn('tpl.quickCabinetDesc', 'en'));
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  assert.ok(!HTML.includes('el.quickCabinet'), 'stary klucz el.quickCabinet usunięty z HTML');
  const appLines = APP.split(/\r?\n/).length;
  assert.ok(appLines < 5400, 'app.js ma ' + appLines + ' linii (prog < 5400)');
});
