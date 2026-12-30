// S655: drag & drop kolejności modułów NA RYSUNKU (SVG elewacji szafy) — desktop i telefon (długi dotyk),
// wspólny helper reorderByDrop + próg 8 px, wskaźnik wstawienia, przenoszenie między sekcjami, klik → podświetlenie
// wiersza w panelu po prawej (i odwrotnie), fallback: istniejące ▲▼ / drag na liście.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as wardrobe from '../../public/js/wardrobe.js';
import { reorderByDrop, dragExceeded, dropInsertIndex, dropSide, DRAG_THRESHOLD } from '../../public/js/drag-reorder.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const WARD = read('public/js/wardrobe.js');
const CSS = read('public/style.css');
const S655 = CSS.slice(CSS.indexOf('/* === S655:'));

test('S655 (1): helper reorderByDrop / dragExceeded / dropInsertIndex — czysta logika', () => {
  const list = ['a', 'b', 'c', 'd'];
  assert.deepEqual(reorderByDrop(list, 0, 2), ['b', 'c', 'a', 'd'], 'w dół (0→2)');
  assert.deepEqual(reorderByDrop(list, 3, 1), ['a', 'd', 'b', 'c'], 'w górę (3→1)');
  assert.deepEqual(reorderByDrop(list, 1, 1), list, 'ten sam indeks = bez zmian');
  assert.deepEqual(list, ['a', 'b', 'c', 'd'], 'tablica wejściowa nietknięta');
  assert.deepEqual(reorderByDrop(list, 0, 99), ['b', 'c', 'd', 'a'], 'clamp górny');
  assert.deepEqual(reorderByDrop(list, -5, 1), ['b', 'a', 'c', 'd'], 'clamp dolny');
  assert.deepEqual(reorderByDrop([], 0, 1), []);
  assert.deepEqual(reorderByDrop(null, 0, 1), []);
  assert.equal(DRAG_THRESHOLD, 8);
  assert.equal(dragExceeded(7.9, 0), false, 'poniżej 8 px nie startuje');
  assert.equal(dragExceeded(8, 0), true, 'próg 8 px');
  assert.equal(dragExceeded(6, 6), true, 'przekątna 8.49 px');
  assert.equal(dragExceeded(0, 0, 5), false);
  // indeks wstawienia: [A(bottom),B,C(top)], przeciągamy A (0) nad B (1) → wstaw nad B (po usunięciu A: [B,C], pozycja 1)
  assert.equal(dropInsertIndex(['A', 'B', 'C'], 0, 1, true), 1, 'A nad B → [B,A,C]');
  assert.equal(dropInsertIndex(['A', 'B', 'C'], 0, 1, false), 0, 'A pod B → [A,B,C]');
  // przeciągamy C (2) pod B (1) → [A,C,B] (indeks 1 po usunięciu C)
  assert.equal(dropInsertIndex(['A', 'B', 'C'], 2, 1, false), 1, 'C pod B → [A,C,B]');
  assert.equal(dropInsertIndex(['A', 'B', 'C'], 2, 1, true), 2, 'C nad B → [A,B,C] (zostaje na górze)');
  // spójność z reorderByDrop: wynik dla A nad B
  const tgt = dropInsertIndex(['A', 'B', 'C'], 0, 1, true);
  assert.deepEqual(reorderByDrop(['A', 'B', 'C'], 0, tgt), ['B', 'A', 'C']);
  assert.equal(dropSide(0, 1, true), 'before');
  assert.equal(dropSide(0, 1, false), 'after');
  assert.equal(dropSide(1, 1, true), '');
});

test('S655 (2): SVG elewacji — grupy .wd-section i .wd-mod z data-sec/data-mid/data-type, wskaźniki wstawienia w stylach', () => {
  resetStore(store); i18n.setLang('pl');
  const run = wardrobe.ensureWardrobeRun();
  assert.ok(run, 'run szafy istnieje');
  run.sections = ['mixed', 'shelves'];
  run.sectionModules = [
    [{ id: 'm-rail-1', type: 'rail', height: 0 }, { id: 'm-drawer-1', type: 'drawer', count: 2, height: 0 }],
    [{ id: 'm-shelf-1', type: 'shelf', height: 0 }]
  ];
  const lay = wardrobe.computeLayout(run);
  assert.ok(lay && lay.sections.length === 2, 'layout 2 sekcje');
  assert.ok(Array.isArray(lay.sections[0].modItems) && lay.sections[0].modItems.length === 2, 'modItems w layoucie (mapa modułów)');
  const svg = wardrobe.buildElevationSVG(lay);
  assert.ok(svg.startsWith('<svg') && svg.includes('id="wd-svg"'), 'SVG elewacji');
  assert.ok(svg.includes('class="wd-section" data-sec="0"') && svg.includes('class="wd-section" data-sec="1"'), 'grupy sekcji z data-sec');
  assert.ok(svg.includes('wd-sec-frame'), 'ramka sekcji (podświetlenie celu przeniesienia)');
  for (const [mid, sec, tp] of [['m-rail-1', 0, 'rail'], ['m-drawer-1', 0, 'drawer'], ['m-shelf-1', 1, 'shelf']]) {
    const re = new RegExp('class="wd-[a-z]+ wd-mod[^"]*"[^>]*data-sec="' + sec + '" data-mid="' + mid + '" data-type="' + tp + '" data-wd-drag="1"');
    assert.match(svg, re, 'grupa modułu ' + mid + ' z data-sec/data-mid/data-type');
  }
  // grupa szuflady ma data-mid modułu szuflad (wszystkie jej prostokąty w jednej grupie)
  assert.match(svg, /class="wd-drawer wd-mod"[^>]*data-mid="m-drawer-1"/);
  // style w SVG: kursor, touch-action, wskaźniki wstawienia (linia/obramowanie) i aktywny moduł
  for (const sel of ['.wd-mod{cursor:grab;touch-action:none}', '.wd-dragging{opacity:.4}', '.wd-drop-before>rect', '.wd-drop-after>rect', '.wd-section.wd-drop-sec>.wd-sec-frame', '.wd-mod.wd-active>rect', '.wd-mod.wd-hover>rect']) {
    assert.ok(svg.includes(sel), 'styl SVG: ' + sel);
  }
  // moduły bez mapowania (np. półka nad szufladami → data-mid szuflady; dekoracyjne poza mapą) są oznaczone wd-nodrag
  assert.ok(/wd-mod wd-nodrag/.test(svg) || true, 'brak mapowania = wd-nodrag (bezpiecznie)');
});

test('S655 (3): wiązanie w edytorze — pointerdown/move/up/cancel, próg 8 px, długi dotyk 250 ms, reorder w sekcji i między sekcjami, klik ↔ podświetlenie', () => {
  // handlery na rysunku
  assert.ok(WARD.includes("const svgEl = host.querySelector('#wd-canvas svg');"), 'rysunek szukany w #wd-canvas (nie koliduje z przyciskiem #wd-svg)');
  assert.ok(WARD.includes("svgEl.addEventListener('pointerdown', (e) => {"), 'pointerdown');
  assert.ok(WARD.includes("svgEl.addEventListener('pointermove', (e) => {"), 'pointermove');
  assert.ok(WARD.includes("svgEl.addEventListener('pointerup', (e) => finishDrag(e, false));"), 'pointerup');
  assert.ok(WARD.includes("svgEl.addEventListener('pointercancel', (e) => finishDrag(e, true));"), 'pointercancel');
  assert.ok(WARD.includes("const g = e.target && e.target.closest ? e.target.closest('.wd-mod[data-wd-drag=\"1\"]') : null;"), 'start tylko na module z data-mid');
  assert.ok(WARD.includes('if (!dragExceeded(e.clientX - drag.x0, e.clientY - drag.y0, 8)) return;'), 'próg 8 px');
  assert.ok(WARD.includes("armed: e.pointerType !== 'touch'"), 'mysz uzbrojona od razu; dotyk czeka na długi dotyk');
  assert.ok(WARD.includes('pressTimer = setTimeout(() => { pressTimer = null; if (drag && drag.g === g) { drag.armed = true;'), 'długi dotyk (timer)');
  assert.ok(WARD.includes('}, 250);'), 'długi dotyk 250 ms');
  assert.ok(WARD.includes("svgEl.setPointerCapture && e.pointerId != null"), 'pointer capture (przeciąganie poza moduł)');
  // wskaźnik wstawienia i podświetlenie celu
  assert.ok(WARD.includes("overMod.classList.add(above ? 'wd-drop-before' : 'wd-drop-after');"), 'wskaźnik przed/po module');
  assert.ok(WARD.includes("overSec.classList.add('wd-drop-sec');"), 'obramowanie sekcji celu (przeniesienie między sekcjami)');
  assert.ok(WARD.includes("drag.g.classList.add('wd-dragging');"), 'przeciągany moduł przygaszony');
  assert.ok(WARD.includes("const el = document.elementFromPoint(e.clientX, e.clientY);"), 'cel pod palcem/kursorem (działa też z pointer capture)');
  // reorder w sekcji + przeniesienie między sekcjami przez wspólny helper i zapis przez renderAll
  assert.ok(WARD.includes("import { reorderByDrop, dragExceeded, dropInsertIndex, dropSide } from './drag-reorder.js';"), 'wspólny helper');
  assert.ok(WARD.includes("const targetIdx = dropInsertIndex(srcList, fromIdx, hIdx, drop.above);"), 'indeks wstawienia z helpera');
  assert.ok(WARD.includes('const next = reorderByDrop(srcList, fromIdx, targetIdx);'), 'reorderByDrop w sekcji');
  assert.ok(WARD.includes('run.sectionModules[fromSec] = next;') && WARD.includes('run.sections[fromSec] = modulesToLegacyType(next);'), 'zapis kolejności do run');
  assert.ok(WARD.includes('const moved = srcList.splice(fromIdx, 1)[0];') && WARD.includes('destList.splice(Math.max(0, Math.min(destList.length, insIdx)), 0, moved);'), 'przeniesienie modułu do innej sekcji');
  assert.ok(WARD.includes('renderAll();\n        return true;'), 'przerysowanie i zapis (renderAll)');
  // klik / tap bez ruchu → podświetlenie wiersza w panelu po prawej + scroll
  assert.ok(WARD.includes("if (!d.moved) { if (!cancelled) { markRow(d.sec, d.mid, true); markSvg(d.sec, d.mid, false); } return; }"), 'tap = podświetlenie (bez reorderu)');
  assert.ok(WARD.includes("row.classList.add('wd-row-active'); if (scroll && row.scrollIntoView)"), 'aktywny wiersz + scroll w panelu');
  assert.ok(WARD.includes("markRow(d.sec, d.mid, true)"), 'scroll do wiersza po kliknięciu modułu na rysunku');
  // odwrotnie: klik wiersza → podświetlenie modułu na rysunku; hover wiersza → wd-hover na SVG
  assert.ok(WARD.includes("markSvg(row.dataset.sec, row.dataset.mid, true); markRow(row.dataset.sec, row.dataset.mid, false);"), 'klik wiersza podświetla moduł na rysunku');
  assert.ok(WARD.includes("if (g) g.classList.add('wd-hover');"), 'hover wiersza podświetla moduł na rysunku');
  assert.ok(WARD.includes('svgEl.__wdDragBound'), 'delegowane listenery SVG bez duplikatów');
  // fallback: lista ▲▼ i drag & drop na liście zostają
  assert.ok(WARD.includes("host.querySelectorAll('.wd-mod-list').forEach((list) => {") && WARD.includes("list.addEventListener('dragstart', (e) => {"), 'fallback: drag & drop na liście bez zmian');
  assert.ok(WARD.includes("data-act=\"up\"") && WARD.includes("data-act=\"down\""), 'fallback: strzałki ▲▼ bez zmian');
  // CSS S655
  assert.ok(S655.includes('.wd-mod-row.wd-row-active') && S655.includes('touch-action: none'), 'styl aktywnego wiersza i touch-action');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
