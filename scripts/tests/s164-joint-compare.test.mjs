import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as drilling from '../../public/js/drilling.js';
import * as i18n from '../../public/js/i18n.js';
import { jointCompareHTML, jointCompareSVG } from '../../public/js/assembly-joints.js';
import { resetStore } from './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);

test('S164: sekcja „Mimośród czy konfirmat?” — PL/EN, kształty połączeń w przekroju SVG', () => {
  i18n.setLang('pl');
  const pl = jointCompareHTML({ mono: false });
  assert.ok(pl.includes('class="card joint-compare"'), 'karta sekcji');
  assert.ok(pl.includes('id="joint-compare"'), 'kotwica do linku z Katalogu okuć');
  assert.ok(pl.includes('<svg'), 'rysunek SVG');
  assert.ok(pl.includes('Mimośród czy konfirmat? Co zostaje na zewnątrz'), 'tytuł PL');
  // dwa przekroje: po 2 płyty (A i B) w każdym
  assert.equal((pl.match(/class="jc-board"/g) || []).length, 4, '4 płyty na dwóch przekrojach');
  assert.equal((pl.match(/class="jc-cam"/g) || []).length, 1, 'kieszeń Ø15 (mimośród)');
  assert.equal((pl.match(/class="jc-tunnel"/g) || []).length, 1, 'tunel Ø8×34 w krawędzi (mimośród)');
  assert.equal((pl.match(/class="jc-head"/g) || []).length, 1, 'łeb Ø9,5 (konfirmat)');
  assert.ok(pl.includes('class="jc-edgehole"'), 'otwór Ø5 w krawędzi boku (konfirmat)');
  assert.ok((pl.match(/class="jc-bolt"/g) || []).length >= 3, 'śruba/wkręt w przekrojach');
  assert.equal((pl.match(/class="jc-dowel"/g) || []).length, 1, 'kołki Ø8×30 w przekroju mimośrodu');
  assert.equal((pl.match(/class="jc-cam-body"/g) || []).length, 1, 'tarcza w kieszeni');
  assert.ok(pl.includes('NA ZEWNĄTRZ — brak otworów'), 'mimośród: na zewnątrz brak otworów');
  assert.ok(pl.includes('NA ZEWNĄTRZ — łeb Ø9,5 Hex 4 wpuszczony równo z licem (nie wystaje)'), 'S179: konfirmat: łeb Ø9,5 Hex 4 wpuszczony równo z licem (nie wystaje)');
  assert.ok(pl.includes('class="jc-note jc-params"') && pl.includes('ustawisz w parametrach szafki'), 'S176: nota o ustawianiu sposobu montażu w parametrach szafki');
  assert.ok(pl.includes('OD WEWNĄTRZ'), 'opis strony wewnętrznej');
  assert.ok(pl.includes('kieszeń Ø15 + tunel Ø8×34 w krawędzi'), 'podpis kieszeni i tunelu Ø8×34');
  assert.ok(pl.includes('Ø5×12 w licu + 2× kołek Ø8×30'), 'podpis śruby Ø5×12 w licu i kołków');
  assert.ok(pl.includes('płyta A — wierzch (Ø5×12 w licu)') && pl.includes('płyta A — dno') && pl.includes('płyta B — bok (tarcza + tunel)') && pl.includes('płyta B — bok'), 'podpisy płyt');
  assert.ok(/Od wewnątrz: w licu płyty B \(bok\) kieszeń Ø15×14/.test(pl), 'opis: kieszeń Ø15×14 w licu boku (płyta B)');
  assert.ok(/środek 34 mm od górnej krawędzi \(na osi tunelu\)/.test(pl), 'opis: kieszeń 34 mm od krawędzi na osi tunelu');
  assert.ok(/w krawędzi płyty B tunel Ø8×34/.test(pl), 'opis: tunel Ø8×34 w krawędzi płyty B');
  assert.ok(/w licu płyty A \(spód wierzchu\) ślepy otwór Ø5×12/.test(pl), 'opis: ślepy otwór Ø5×12 w licu płyty A');
  assert.ok(/2 otwory Ø8×12,5 na kołki Ø8×30/.test(pl), 'opis: 2 otwory Ø8×12,5 na kołki (S176)');
  assert.ok(/Na zewnątrz \(spód dna\): łeb Ø9,5 Hex 4 wpuszczony równo z licem \(nie wystaje\)/.test(pl), 'opis: łeb konfirmatu Ø9,5 Hex 4 wpuszczony równo z licem');

  i18n.setLang('en');
  const en = jointCompareHTML({ mono: false });
  assert.ok(en.includes('Eccentric or confirmat? What stays on the outside'), 'tytuł EN');
  assert.ok(en.includes('OUTSIDE — no holes') && en.includes('OUTSIDE — Ø9.5 Hex 4 head recessed flush with the face (does not protrude)'), 'podpisy EN');
  assert.ok(en.includes('INSIDE') && en.includes('Ø15 pocket + Ø8×34 tunnel in edge'), 'kieszeń EN');
  assert.ok(en.includes('board A — top (Ø5×12 in face)') && en.includes('board B — side (cam + tunnel)') && en.includes('board B — side'), 'płyty EN');
  i18n.setLang('pl');

  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  assert.ok(i18n.tIn('asm.jc.ecc.inside', 'pl').includes('Ø15') && i18n.tIn('asm.jc.ecc.inside', 'en').includes('Ø15'), 'klucz asm.jc.ecc.inside PL/EN');
  assert.ok(i18n.tIn('asm.jc.con.outside', 'pl').includes('łeb Ø9,5 Hex 4') && i18n.tIn('asm.jc.con.outside', 'en').includes('Ø9.5 Hex 4'), 'klucz asm.jc.con.outside PL/EN');
  assert.ok(i18n.tIn('asm.jc.hwLink', 'pl').includes('Korpus') && i18n.tIn('asm.jc.hwLink', 'en').includes('Carcass'), 'link z Katalogu okuć');
});

test('S164: paleta do druku (mono) — tylko szarości, wspólna funkcja SVG', () => {
  const svg = jointCompareSVG({ mono: true });
  const cols = svg.match(/#[0-9a-fA-F]{6}/g) || [];
  assert.ok(cols.length > 5, 'kolory w SVG');
  for (const c of cols) {
    const r = c.slice(1, 3), g = c.slice(3, 5), b = c.slice(5, 7);
    assert.ok(r === g && g === b, 'kolor nie-szary w trybie druku: ' + c);
  }
  const col = jointCompareSVG({ mono: false });
  assert.ok(/#f0c36a|#2c303a/.test(col), 'paleta ekranowa');
});

test('S164: etykiety otworów mówią wprost, co na zewnątrz (legenda w szczegółach i mapach wierceń)', () => {
  const camPl = drilling.holeTypeLabel('eccentric-cam', 'pl');
  const headPl = drilling.holeTypeLabel('confirmat-face', 'pl');
  assert.ok(camPl.includes('Ø15') && /wewnątrz/i.test(camPl), 'mimośród — kieszeń Ø15 od wewnątrz: ' + camPl);
  assert.ok(headPl.includes('Ø8') && /wpuszczony|nie wystaje/i.test(headPl), 'konfirmat — łeb Ø8 wpuszczony równo z licem: ' + headPl);
  assert.ok(/inside/i.test(drilling.holeTypeLabel('eccentric-cam', 'en')), 'EN: inside');
  assert.ok(/recessed|does not protrude/i.test(drilling.holeTypeLabel('confirmat-face', 'en')), 'EN: recessed/not protruding');
});

test('S164: prawda z kodu — w szafce (topOverlap=top) tarcza Ø15 jest w licu boku (B) 34 mm od górnej krawędzi, śruba Ø5×12 w licu wierzchu (A), łeb Ø8 od spodu dna', () => {
  resetStore(store);
  i18n.setLang('pl');
  templates.applyTemplate('szafka', { width: 600, height: 720, depth: 560, topOverlap: 'top' });
  const els = store.state.elements;
  const top = els.find((e) => e.type === 'panel' && /^Wierzch$/i.test(e.name));
  const bottom = els.find((e) => e.type === 'panel' && /^Dno$/i.test(e.name));
  const side = els.find((e) => e.type === 'panel' && /^Bok lewy$/i.test(e.name));
  assert.ok(top && bottom && side, 'płyty szafki');
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const faceNormalY = (el, sign) => -sign * Math.sin(el.transform.rx || 0);
  // płyta B = bok: kieszeń Ø15×14 w wewnętrznej stronie boku, środek 34 mm od górnej krawędzi (na osi tunelu)
  const cam = dm[side.id].whole.filter((h) => h.type === 'eccentric-cam');
  assert.equal(cam.length, 2, '2 kieszenie mimośrodu w boku (płyta B)');
  for (const h of cam) {
    assert.equal(h.dia, 15);
    assert.equal(h.depth, 14);
    assert.equal(h.faceSign, 1, 'kieszeń na licu wewnętrznym boku');
    assert.ok(Math.abs(side.height - h.y - 34) < 0.11, 'kieszeń 34 mm od górnej krawędzi boku: ' + JSON.stringify(h));
  }
  const edgeTunnels = dm[side.id].whole.filter((h) => h.type === 'eccentric-tunnel' && h.side === 'edge' && h.edge === 'top');
  assert.equal(edgeTunnels.length, 2, '2 tunele Ø8×34 w górnej krawędzi boku');
  for (const h of edgeTunnels) { assert.equal(h.dia, 8); assert.equal(h.depth, 34); }
  for (const c of cam) assert.ok(edgeTunnels.some((t) => Math.abs(t.x - c.x) < 0.01), 'tunel i kieszeń na tej samej osi');
  // płyta A = wierzch: ślepy Ø5×12 w licu (spód wierzchu = od wnętrza) + 2× Ø8 na kołki
  const faceTop = dm[top.id].whole.filter((h) => h.type === 'eccentric-face');
  assert.equal(faceTop.length, 4, '4 śruby Ø5×12 w licu wierzchu');
  for (const h of faceTop) {
    assert.equal(h.dia, 5);
    assert.equal(h.depth, 12);
    assert.equal(h.faceSign, 1, 'lico wierzchu (lokalne +Z) = spód');
    assert.ok(faceNormalY(top, h.faceSign) < -0.9, 'lico wierzchu (rx=+90°) jest skierowane w dół — do wnętrza szafki');
  }
  assert.equal(dm[top.id].whole.filter((h) => h.type === 'eccentric-cam').length, 0, 'wierzch bez kieszeni mimośrodu');
  assert.equal(dm[top.id].whole.filter((h) => h.type === 'eccentric-tunnel').length, 0, 'wierzch bez tunelu w krawędzi');
  assert.equal(dm[top.id].whole.filter((h) => h.side === 'edge' && /eccentric/.test(h.type)).length, 0, 'wierzch: brak otworów mimośrodu w krawędzi');
  assert.equal(dm[top.id].whole.filter((h) => h.type === 'eccentric-clear').length, 0);
  // S673: dolne konfirmaty w topOverlap='top' — pionowo od spodu, przez dno w krawędź boku (nie pływają nad dnem)
  assert.equal(dm[bottom.id].whole.filter((h) => h.type === 'confirmat-face').length, 4, '4 łby konfirmatu na spodzie dna (od dołu)');
  assert.equal(dm[bottom.id].whole.filter((h) => h.type === 'confirmat-edge').length, 0, 'dno: brak otworu w krawędzi (nie tnie boku na wylot)');
  assert.equal(dm[side.id].whole.filter((h) => h.type === 'confirmat-face').length, 2, 'bok: 2 otwory w licu (S673 — wiercenie spójne z nową osią)');
  assert.equal(dm[side.id].whole.filter((h) => h.type === 'confirmat-edge').length, 2, '2 otwory konfirmatu w dolnej krawędzi boku (od spodu w bok)');
  assert.equal(dm[top.id].whole.filter((h) => h.type === 'dowel' && h.side === 'face').length, 8, '2 kołki × 4 mimośrody w licu wierzchu');
  assert.equal(dm[side.id].whole.filter((h) => h.type === 'dowel' && h.side === 'edge').length, 4, '2 kołki × 2 mimośrody w krawędzi boku');
});

test('S164: sekcja w instrukcji HTML i w trybie PDF (print), wzmianka w Katalogu okuć', () => {
  const src = fs.readFileSync(new URL('public/js/assembly-standalone.js', ROOT), 'utf8');
  assert.ok(src.includes("import { jointCompareHTML } from './assembly-joints.js';"), 'import modułu');
  assert.ok(src.includes("stepsCards += jointCompareHTML({ mono: PRINT });"), 'sekcja dodawana do wspólnych stepsCards');
  assert.ok(src.includes("s.key === 'carcass'"), 'sekcja po kroku Korpus');
  assert.ok(/var html = '<div class="card"><h2>' \+ esc\(t\('asm.stepsTitle'\)\) \+ '<\/h2>' \+ stepsCards/.test(src), 'widok HTML używa stepsCards');
  assert.ok(/var stepsSecP = '<section[^']*' \+ stepsCards \+ '<\/section>';/.test(src), 'tryb druku/PDF używa stepsCards');
  assert.ok(/content\.innerHTML = stripEmoji\(coverHtml\(\) \+ bom \+ stepsSecP \+ drillSecP \+ checklistHtml\(\)\);/.test(src), 'PDF: sekcja w stepsSecP');
  assert.ok(/content\.innerHTML = drillHtml \+ prodHtml \+ cncHtml \+ html;/.test(src), 'HTML: sekcja w html');
  assert.ok(src.includes('jc-hw-link') && src.includes('href="#joint-compare"') && src.includes("t('asm.jc.hwLink')"), 'wzmianka/link w Katalogu okuć');

  const pdf = fs.readFileSync(new URL('scripts/render-assembly-pdf.mjs', ROOT), 'utf8');
  assert.ok(pdf.includes(".pr-steps .joint-compare svg.jc-svg"), 'render PDF sprawdza sekcję w dokumencie');
  assert.ok(pdf.includes('!doc.jointCompare'), 'render PDF wymaga sekcji (RENDER: FAIL bez niej)');
  assert.ok(fs.readFileSync(new URL('public/assembly.html', ROOT), 'utf8').includes('.joint-compare svg.jc-svg'), 'style sekcji w assembly.html');
});
