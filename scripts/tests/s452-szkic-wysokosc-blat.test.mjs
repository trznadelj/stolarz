// S452: auto-przywracanie szkicu po reloadzie (z bezpiecznikami), wysokość/szerokość bez przestawionych pól,
// grubość blatu nadpisująca preset (6–80 mm).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as ui from '../../public/js/kitchen/kitchen-ui.js';
import { kState } from '../../public/js/kitchen/kitchen-state.js';
import * as i18n from '../../public/js/i18n.js';
import { createDraft, draftHasContent, shouldAutoRestoreDraft, draftViewOnlyUrl } from '../../public/js/draft.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S452 P0: bezpieczniki auto-restore i autozapisu szkicu (demo/ikony/readonly/new)', () => {
  assert.equal(draftHasContent(null), false);
  assert.equal(draftHasContent({}), false);
  assert.equal(draftHasContent({ elements: [] }), false);
  assert.equal(draftHasContent({ elements: [{ id: 'p1' }] }), true, 'elementy');
  assert.equal(draftHasContent({ elements: [], planWalls: [{ x1: 0 }] }), true, 'ściany planu');
  assert.equal(draftHasContent({ elements: [], openings: [{ id: 'o1' }] }), true, 'otwory');
  assert.equal(draftHasContent({ elements: [], kitchenRun: { items: [{ id: 'k1' }] } }), true, 'sam ciąg kuchni (S448)');

  assert.equal(shouldAutoRestoreDraft(''), true, 'zwykły start — przywracamy');
  assert.equal(shouldAutoRestoreDraft('?foo=1'), true);
  assert.equal(shouldAutoRestoreDraft('?demo=salon'), false, '?demo= nie przywraca');
  assert.equal(shouldAutoRestoreDraft('?room-icon=mieszkanie'), false, '?room-icon= nie przywraca');
  assert.equal(shouldAutoRestoreDraft('?new=1'), false, '?new=1 nie przywraca');
  assert.equal(shouldAutoRestoreDraft('?share=abc'), false, '?share= nie przywraca');
  assert.equal(shouldAutoRestoreDraft('?project=abc#p=xxx'), false, 'read-only nie przywraca');
  assert.equal(shouldAutoRestoreDraft('?icon=szafka'), false, '?icon= nie przywraca');
  assert.equal(shouldAutoRestoreDraft('?render=1'), false, '?render=1 nie przywraca');
  assert.equal(draftViewOnlyUrl('?demo=salon'), true);
  assert.equal(draftViewOnlyUrl('?new=1'), false, 'new nie blokuje autozapisu nowego projektu');

  const APP = read('public/app.js');
  assert.ok(APP.includes('shouldAutoRestoreDraft(location.search)'), 'boot używa bezpiecznika');
    assert.ok(APP.includes('afterSplash(() => offerDraftRestore());'), 'S539: oferta przywrocenia szkicu po splashu (bez auto-loadu)');
  assert.ok(!APP.includes('  autoRestoreDraft();'), 'S539: brak automatycznego przywracania szkicu na starcie');
  assert.ok(APP.includes('store.applyProjectData(d)') && APP.includes('markRestored()'), 'podmiana stanu bez dublowania + znacznik historii');
  assert.ok(APP.includes("if ($('btn-restore-draft')) $('btn-restore-draft').onclick"), 'przycisk „Przywróć szkic” zostaje w Pliku');
  const D = read('public/js/draft.js');
  assert.ok(D.includes('draftHasContent(draft.kitchenRun') === false || D.includes("s.kitchenRun && s.kitchenRun.items")); // S448: kitchenRun w persist
  assert.ok(D.includes("if (draftViewOnlyUrl(typeof location !== 'undefined' ? location.search : '')) return;"), 'demo/share nie nadpisują szkicu');
  assert.ok(D.includes('suppressNextHistory'), 'brak duplikatu historii po auto-restore');
});

test('S452 P0: zapis szkicu nie dubluje wpisu; sam kitchenRun jest treścią szkicu', async () => {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  templates.applyTemplate('komoda', { width: 1000, height: 800, depth: 420 }, { atX: 100, atZ: 50, noHook: true });
  const ops = createDraft({ afterStateChange: () => {}, closeFileMenu: () => {} });
  ops.markRestored();
  ops.saveDraftNow();
  const d1 = JSON.parse(localStorage.getItem('stolarz_draft') || 'null');
  assert.ok(d1 && Array.isArray(d1.elements) && d1.elements.length > 0, 'szkic zapisany');
  const n1 = d1.elements.length;
  assert.equal(localStorage.getItem('stolarz_draft_hist'), null, 'po auto-restore historia nie dostaje duplikatu');
  ops.saveDraftNow();
  const d2 = JSON.parse(localStorage.getItem('stolarz_draft') || 'null');
  assert.equal(d2.elements.length, n1, 'bez podwojenia elementów');
  assert.equal(localStorage.getItem('stolarz_draft_hist'), null, 'nadal bez duplikatu historii');
  // sam ciąg kuchni (bez elementów 3D) też jest przywracalny
  resetStore(store);
  kitchen.setKitchenRun({ wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500, material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18', items: [{ id: 'k1', type: 'base-door', width: 600, height: 720, depth: 560 }] });
  const ops2 = createDraft({ afterStateChange: () => {}, closeFileMenu: () => {} });
  ops2.saveDraftNow();
  const dk = JSON.parse(localStorage.getItem('stolarz_draft') || 'null');
  assert.ok(dk && dk.kitchenRun && dk.kitchenRun.items && dk.kitchenRun.items.length === 1, 'szkic z samym ciągiem kuchni');
  assert.equal(draftHasContent(dk), true, 'taki szkic jest treścią do auto-restore');
});

function mk(items, extra) {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  kitchen.setKitchenRun(Object.assign({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items
  }, extra || {}));
  return kitchen.getKitchenRun();
}
const htmlNow = () => ui.editorHTML(kitchen.getKitchenRun(), kitchen.computeLayout(kitchen.getKitchenRun()));
const svgNow = () => kitchen.buildElevationSVG(kitchen.computeLayout(kitchen.getKitchenRun()));

test('S452 P1: wysokość i szerokość nie są zamienione — height readonly nie zmienia width', () => {
  const run = mk([{ id: 'k1', type: 'base-door', width: 600, height: 720, depth: 560 }]);
  kState.selectedId = 'k1';
  const h = htmlNow();
  assert.match(h, /id="kt-sel-h"[^>]*readonly/, 'wysokość szafki dolnej: readonly');
  assert.equal(/id="kt-sel-h"[^>]*disabled/.test(h), false, 'nie disabled — fokus nie ucieka na sąsiednie pole');
  assert.match(h, /id="kt-sel-w"[^>]*value="600"/, 'szerokość 600');
  assert.match(h, /id="kt-sel-h"[^>]*value="720"/, 'wysokość 720');
  // próba zmiany wysokości (change) nie zmienia ani h, ani w
  ui.setItemDim('k1', 'height', 800);
  assert.equal(run.items[0].height, 720, 'h bez zmian');
  assert.equal(run.items[0].width, 600, 'w bez zmian');
  // zmiana szerokości działa i trafia do elewacji
  const s0 = svgNow();
  ui.setItemDim('k1', 'width', 700);
  assert.equal(run.items[0].width, 700, 'szerokość 700');
  assert.equal(run.items[0].height, 720, 'wysokość nadal 720');
  const s1 = svgNow();
  assert.notEqual(s1, s0, 'elewacja zmienia się po szerokości');
  assert.ok(s1.includes('700×720'), 'tytuł elewacji 700×720');
  // szafka wisząca: wysokość nadal edytowalna i zmienia elewację
  const rw = mk([{ id: 'w1', type: 'wall-door', width: 600, height: 700, depth: 320 }]);
  kState.selectedId = 'w1';
  assert.equal(/id="kt-sel-h"[^>]*readonly/.test(htmlNow()), false, 'wisząca: wysokość edytowalna');
  const sw0 = svgNow();
  ui.setItemDim('w1', 'height', 500);
  assert.equal(rw.items[0].height, 500);
  assert.notEqual(svgNow(), sw0, 'wysokość wiszącej zmienia elewację');
});

test('S452 P1: grubość blatu 6–80 nadpisuje preset (Laminat 38 → 30), preset resetuje', () => {
  const run = mk([{ id: 'k1', type: 'base-door', width: 600, height: 720, depth: 560 }]);
  kState.selectedId = null;
  run.blatPreset = 'laminat38'; run.topThickness = 38; delete run.blatThicknessCustom;
  let h = htmlNow();
  assert.equal(/id="kt-blat-thickness"[^>]*disabled/.test(h), false, 'pole grubości aktywne');
  assert.match(h, /id="kt-blat-thickness"[^>]*min="6"[^>]*max="80"/, 'zakres 6–80 mm');
  assert.ok(h.includes('kt-blat-free'), 'komunikat o nadpisaniu presetu');
  assert.equal(kitchen.counterMetrics(run).thickness, 38, 'start: Laminat 38');
  const s38 = svgNow();
  run.topThickness = 30; run.blatThicknessCustom = true;
  assert.equal(kitchen.counterMetrics(run).thickness, 30, 'wpis 30 działa przy Laminacie 38');
  const s30 = svgNow();
  assert.notEqual(s30, s38, 'elewacja zmienia się z grubością blatu');
  assert.ok(s30.includes('Blat 30'), 'elewacja: Blat 30');
  // preset resetuje nadpisanie (setRunBlatSettings)
  kitchen.setRunBlatSettings(run, { preset: 'drewno40' });
  assert.equal(run.blatPreset, 'drewno40');
  assert.equal(run.topThickness, 40, 'Drewno 40 przywraca 40 mm');
  assert.equal(run.blatThicknessCustom, undefined, 'nadpisanie wyczyszczone');
  assert.equal(kitchen.counterMetrics(run).thickness, 40);
  // ręczny zakres 6–80 i normalizacja
  run.topThickness = 999; run.blatThicknessCustom = true;
  assert.equal(kitchen.counterMetrics(run).thickness, 80, 'górny clamp 80 mm');
  run.topThickness = 1;
  assert.equal(kitchen.counterMetrics(run).thickness, 6, 'dolny clamp 6 mm');
  const K = read('public/js/kitchen/kitchen-editor.js');
  assert.ok(K.includes('r.topThickness = v; r.blatThicknessCustom = true;'), 'handler zapisuje grubość i flagę');
  assert.ok(K.includes('delete r.blatThicknessCustom'), 'zmiana presetu czyści flagę');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n');
});

test('S452b: ?new=1 czysci zapisany szkic (stolarz_draft/_hist/_at) w app.js', () => {
  const A = read('public/app.js');
  assert.ok(A.includes("params.has('new')"), 'app.js sprawdza ?new');
  assert.ok(A.includes("localStorage.removeItem('stolarz_draft')"), 'usuwa stolarz_draft');
  assert.ok(A.includes("localStorage.removeItem('stolarz_draft_hist')"), 'usuwa historie szkicu');
  assert.ok(A.includes("localStorage.removeItem('stolarz_draft_at')"), 'usuwa znacznik czasu szkicu');
});
