// S657: kuchnia — drag & drop reorder szafek na rysunku (elewacja SVG / mini-plan):
// data-item-id (data-kt-id) + data-run/data-zone, ten sam wzorzec co S655 (próg 8 px, długi dotyk 250 ms, wskaźnik),
// reorderItem dla tej samej strefy, moveItemToRun dla innego ciągu, klik → zaznaczenie i wiersz w panelu, hover wiersza → rysunek.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as kitchen from '../../public/js/kitchen.js';
import { computeLayout } from '../../public/js/kitchen/kitchen-layout.js';
import { buildElevationSVG } from '../../public/js/kitchen/kitchen-elevation.js';
import { ensureKitchenRun, ensureKitchenRuns } from '../../public/js/kitchen/kitchen-runs.js';
import { moveItemToRun, reorderItem } from '../../public/js/kitchen/kitchen-ui.js';
import { kState } from '../../public/js/kitchen/kitchen-state.js';
import { DRAG_THRESHOLD } from '../../public/js/drag-reorder.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const EDITOR = read('public/js/kitchen/kitchen-editor.js');
const ELEV = read('public/js/kitchen/kitchen-elevation.js');
const UI = read('public/js/kitchen/kitchen-ui.js');
const CSS = read('public/style.css');
const S657 = CSS.slice(CSS.indexOf('/* === S657:'));

function mkRun(wall, wallLength, items) {
  return { wall, wallLength, offset: 0, upperOffset: 0, ceilingHeight: 2500, material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18', items: items || [], slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 } };
}
function setup(items, extraRuns) {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 3500 });
  kitchen.setKitchenRun(mkRun('back', 3460, items || [
    { id: 'b1', type: 'base-door', width: 600, height: 720, depth: 560 },
    { id: 'b2', type: 'base-door', width: 600, height: 720, depth: 560 },
    { id: 'w1', type: 'wall-door', width: 600, height: 700, depth: 332 }
  ]));
  const run = ensureKitchenRun();
  if (extraRuns) {
    const runs = ensureKitchenRuns();
    extraRuns.forEach((r) => runs.push(Object.assign({ id: r.id, name: r.id }, r)));
  }
  return ensureKitchenRun();
}

test('S657 (1): elewacja kuchni — data-kt-id + data-run + data-zone + data-kt-drag i style wskaźnika wstawienia', () => {
  const run = setup();
  const lay = computeLayout(run);
  const svg = buildElevationSVG(lay);
  assert.ok(svg.startsWith('<svg') && svg.includes('class="kt-item'), 'SVG elewacji z grupami .kt-item');
  for (const [id, zone] of [['b1', 'lower'], ['b2', 'lower'], ['w1', 'upper']]) {
    const re = new RegExp('class="kt-item[^"]*" data-kt-id="' + id + '" data-run="' + run.id + '" data-kt-drag="1" data-type="[^"]+"');
    assert.match(svg, re, 'szafka ' + id + ': data-kt-id + data-run + data-kt-drag');
    const reZone = new RegExp('data-kt-id="' + id + '"[^>]*data-zone="' + zone + '"');
    assert.match(svg, reZone, 'szafka ' + id + ': data-zone=' + zone);
  }
  assert.ok(ELEV.includes("data-kt-id=\"' + esc(b.item.id) + '\" data-run=\"' + esc(run.id || '') + '\" data-kt-drag=\"1\""), 'dolne: data-run/data-kt-drag w źródle');
  assert.ok(ELEV.includes("data-kt-id=\"' + esc(w.item.id) + '\" data-run=\"' + esc(run.id || '') + '\" data-kt-drag=\"1\""), 'górne: data-run/data-kt-drag w źródle');
  for (const sel of ['.kt-item{cursor:grab;touch-action:none}', '.kt-dragging{opacity:.4}', '.kt-drop-before>rect:first-of-type', '.kt-drop-after>rect:first-of-type', '.kt-item.kt-hover>rect:first-of-type', '.kt-item.kt-active>rect:first-of-type', '.kt-item.kt-drop-blocked{opacity:.5}']) {
    assert.ok(svg.includes(sel), 'styl SVG: ' + sel);
  }
});

test('S657 (2): reorder w ciągu/strefie (reorderItem) i przeniesienie do innego ciągu (moveItemToRun)', () => {
  const run = setup();
  // ta sama strefa: b1 przed/po b2
  assert.equal(reorderItem('b1', 'b2', true), true, 'b1 po b2 (ta sama strefa)');
  assert.deepEqual(ensureKitchenRun().items.filter((x) => x.id === 'b1' || x.id === 'b2').map((x) => x.id), ['b2', 'b1'], 'kolejność po reorderItem');
  // inna strefa: reorderItem odrzuca (bez zmiany)
  assert.equal(reorderItem('b1', 'w1', true), false, 'inna strefa (dolna/górna) — brak reorderu');
  // przeniesienie do innego ciągu
  const runId = ensureKitchenRun().id;
  ensureKitchenRuns().push(Object.assign({ id: 'run-left', name: 'Lewy', wall: 'left', wallLength: 3460, offset: 0, upperOffset: 0, ceilingHeight: 2500, material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18', items: [{ id: 'l1', type: 'base-door', width: 800, height: 720, depth: 560 }], slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 } }));
  const runs = ensureKitchenRuns();
  assert.equal(runs.length, 2, '2 ciągi');
  assert.equal(moveItemToRun('b2', 'run-left'), true, 'przeniesienie b2 do innego ciągu');
  const left = runs.find((r) => r.id === 'run-left');
  const back = runs.find((r) => r.id === runId);
  assert.ok(!back.items.some((x) => x.id === 'b2'), 'b2 usunięty ze źródłowego ciągu');
  assert.deepEqual(left.items.map((x) => x.id), ['l1', 'b2'], 'b2 po ostatnim elemencie strefy dolnej w ciągu docelowym');
  assert.equal(ensureKitchenRun().id, 'run-left', 'aktywny ciąg przełączony na docelowy');
  assert.equal(kState.selectedId, 'b2', 'przeniesiony element zaznaczony');
  // błędne wywołania
  assert.equal(moveItemToRun('b2', 'run-left'), false, 'ten sam ciąg = false');
  assert.equal(moveItemToRun('nie-ma', 'run-left'), false, 'nieznany element = false');
  assert.equal(moveItemToRun('b1', 'nie-ma'), false, 'nieznany ciąg = false');
  assert.equal(moveItemToRun('', 'run-left'), false);
});

test('S657 (3): wiązanie w edytorze kuchni — ten sam wzorzec co S655 (pointer, próg 8 px, długi dotyk, wskaźnik, mini-plan), klik ↔ wiersz, fallback listy', () => {
  assert.ok(EDITOR.includes("import { dragExceeded } from '../drag-reorder.js';"), 'wspólny helper (próg 8 px)');
  assert.equal(DRAG_THRESHOLD, 8);
  assert.ok(EDITOR.includes("canvas.addEventListener('pointerdown', (e) => {"), 'pointerdown na kanwie');
  assert.ok(EDITOR.includes("canvas.addEventListener('pointermove', (e) => {"), 'pointermove');
  assert.ok(EDITOR.includes("canvas.addEventListener('pointerup', (e) => finishKt(e, false));") && EDITOR.includes("canvas.addEventListener('pointercancel', (e) => finishKt(e, true));"), 'pointerup/cancel');
  assert.ok(EDITOR.includes("if (tgt && tgt.closest && tgt.closest('[data-kt-resize]')) return;"), 'nie koliduje z uchwytem szerokości (S232)');
  assert.ok(EDITOR.includes("const g = tgt && tgt.closest ? tgt.closest('.kt-item[data-kt-drag=\"1\"]') : null;"), 'start na szafce z data-kt-id');
  assert.ok(EDITOR.includes('if (!dragExceeded(e.clientX - drag.x0, e.clientY - drag.y0, 8)) return;'), 'próg 8 px');
  assert.ok(EDITOR.includes("armed: e.pointerType !== 'touch'"), 'dotyk = długi dotyk');
  assert.ok(EDITOR.includes("pressTimer = setTimeout(() => { pressTimer = null; if (drag && drag.g === g) { drag.armed = true;"), 'timer długiego dotyku');
  assert.ok(EDITOR.includes('}, 250);'), '250 ms');
  assert.ok(EDITOR.includes('canvas.setPointerCapture && e.pointerId != null'), 'setPointerCapture');
  assert.ok(EDITOR.includes("const el = document.elementFromPoint ? document.elementFromPoint(e.clientX, e.clientY) : null;"), 'elementFromPoint (cel pod palcem)');
  // wskaźniki
  assert.ok(EDITOR.includes("if (overItem.dataset.zone !== d.zone) { overItem.classList.add('kt-drop-blocked'); return null; }"), 'inna strefa zablokowana (bez wskaźnika)');
  assert.ok(EDITOR.includes("const after = e.clientX > (r.left + r.right) / 2;"), 'kierunek wstawienia wg połowy szerokości szafki');
  assert.ok(EDITOR.includes("overItem.classList.add(after ? 'kt-drop-after' : 'kt-drop-before');"), 'wskaźnik linii przy szafce');
  assert.ok(EDITOR.includes("const ovRun = el && el.closest ? el.closest('.kt-ov-run[data-kt-run]') : null;"), 'cel: mini-plan innego ciągu');
  assert.ok(EDITOR.includes("ovRun.classList.add('kt-ov-drop'); return { kind: 'run', run: ovRun.dataset.ktRun };"), 'wskaźnik/upuszczenie na inny ciąg');
  assert.ok(EDITOR.includes("drag.g.classList.add('kt-dragging');"), 'przeciągana szafka przygaszona');
  // upuszczenie → istniejące reorderItem / moveItemToRun + renderAll
  assert.ok(EDITOR.includes("if (d.drop.kind === 'item') { if (reorderItem(d.id, d.drop.id, d.drop.after)) renderAll(); }"), 'ta sama strefa → reorderItem + renderAll');
  assert.ok(EDITOR.includes("else if (d.drop.kind === 'run') { if (moveItemToRun(d.id, d.drop.run)) renderAll(); }"), 'inny ciąg → moveItemToRun + renderAll');
  // tap/klik → zaznaczenie (podświetlenie wiersza w panelu + scroll)
  assert.ok(EDITOR.includes("if (!d.moved) { if (!cancelled) { kState.selectedId = d.id; renderAll(); } return; }"), 'klik bez ruchu = zaznaczenie szafki');
  assert.ok(EDITOR.includes("if (kState.selectedId) { const gsel = svgNow.querySelector('.kt-item[data-kt-id=\"' + kState.selectedId + '\"]'); if (gsel) gsel.classList.add('kt-active'); }"), 'aktywna szafka podświetlona na rysunku');
  assert.ok(EDITOR.includes("if (ar) { ar.classList.add('kt-row-active'); if (ar.scrollIntoView)"), 'aktywny wiersz + scroll w panelu po prawej');
  // hover wiersza → podświetlenie na rysunku
  assert.ok(EDITOR.includes("if (g) g.classList.add('kt-hover');"), 'hover wiersza → kt-hover na rysunku');
  assert.ok(EDITOR.includes("if (sv) sv.querySelectorAll('.kt-item.kt-hover').forEach((g) => g.classList.remove('kt-hover'));"), 'zejście z wiersza gasi hover');
  // fallback: lista (klik/HTML5 drag/touch) i ▲▼ bez zmian
  assert.ok(EDITOR.includes("list.addEventListener('dragstart', (e) => {") && EDITOR.includes("if (dt && reorderItem(row.dataset.id, dt.id, dt.after)) renderAll();"), 'fallback: drag & drop na liście bez zmian');
  assert.ok(EDITOR.includes("if (btn.dataset.act === 'left') moveItem(id, -1);"), 'fallback: strzałki listy bez zmian');
  // moveItemToRun w kitchen-ui + eksport
  assert.ok(UI.includes('export function moveItemToRun(dragId, targetRunId) {'), 'moveItemToRun w kitchen-ui.js');
  assert.ok(UI.includes("kState.selectedId = dragId;") && UI.includes("try { setActiveKitchenRun(dst.id); } catch (e) {}"), 'zaznaczenie + przełączenie aktywnego ciągu');
  assert.ok(UI.includes("if (last >= 0) ins = last + 1;"), 'wstawienie po ostatnim elemencie tej samej strefy');
  // CSS S657
  assert.ok(S657.includes('.kt-row.kt-row-active') && S657.includes('.kt-ov-run.kt-ov-drop') && S657.includes('#kd-canvas svg .kt-item'), 'styl aktywnego wiersza/celu');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN (bez nowych tekstów)');
});
