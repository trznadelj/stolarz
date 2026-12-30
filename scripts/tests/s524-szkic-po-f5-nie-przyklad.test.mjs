// S524: po F5/odświeżeniu bez ?demo= strona wczytuje szkic UŻYTKOWNIKA (auto-restore S452) albo pusty pokój —
// nie ostatnio oglądany przykład/demo. Przykłady (z Przykładów, bez ?demo= w URL) nie nadpisują szkicu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as draft from '../../public/js/draft.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = read('public/app.js');
const DEMOS = read('public/js/app-demos.js');
const DRAFT = read('public/js/draft.js');

test('S524 (1): draftWriteBlocked — przykłady/demo blokują zapis szkicu, zwykły projekt nie', () => {
  assert.equal(draft.draftWriteBlocked({}), false, 'zwykły projekt: zapis dozwolony');
  assert.equal(draft.draftWriteBlocked({ demoActive: true }), true, 'otwarty przykład/demo → bez zapisu szkicu');
  assert.equal(draft.draftWriteBlocked({ viewOnlyUrl: true }), true, 'URL podglądu (?demo=, ?share=, ?render...) → bez zapisu');
  assert.equal(draft.draftWriteBlocked({ readOnly: true }), true, 'read-only → bez zapisu');
  assert.equal(draft.draftWriteBlocked(null), false, 'brak opcji → dozwolone');
});

test('S524 (2): auto-restore po odświeżeniu — tylko zwykły start (bez ?demo=, ?share=, ?new=1)', () => {
  assert.equal(draft.shouldAutoRestoreDraft(''), true, 'F5 na zwykłym URL → auto-restore szkicu użytkownika');
  assert.equal(draft.shouldAutoRestoreDraft('?mode=construction'), true, 'zwykłe parametry nie blokują');
  assert.equal(draft.shouldAutoRestoreDraft('?demo=kuchnia'), false, '?demo= → ładuje przykład (nie szkic)');
  assert.equal(draft.shouldAutoRestoreDraft('?share=abc'), false, '?share= → podgląd');
  assert.equal(draft.shouldAutoRestoreDraft('?new=1'), false, '?new=1 → jawny nowy projekt');
  assert.equal(draft.shouldAutoRestoreDraft('?render=1'), false, '?render=1 → eksport');
  assert.equal(draft.shouldAutoRestoreDraft('?room-icon=salon'), false, '?room-icon= → ikona');
  assert.equal(draft.draftViewOnlyUrl('?demo=kuchnia'), true);
  assert.equal(draft.draftViewOnlyUrl(''), false);
});

test('S524 (3): example/demo nie nadpisuje szkicu użytkownika (guard w saveDraftSoon i persistDraft)', () => {
  assert.match(DRAFT, /export function draftWriteBlocked\(o\)/, 'czysta funkcja blokady');
  const iSoon = DRAFT.indexOf('function saveDraftSoon()');
  const soonBlock = DRAFT.slice(iSoon, iSoon + 500);
  assert.ok(soonBlock.includes('if (store.isReadOnly && store.isReadOnly()) return;'), 'saveDraftSoon: readOnly');
  assert.ok(soonBlock.includes("if (draftViewOnlyUrl(typeof location !== 'undefined' ? location.search : '')) return;"), 'saveDraftSoon: URL podglądu (linia S452 zachowana)');
  assert.ok(soonBlock.includes('if (demoCheck && demoCheck()) return;'), 'saveDraftSoon: otwarty przykład/demo');
  const iPersist = DRAFT.indexOf('function persistDraft()');
  const persistentBlock = DRAFT.slice(iPersist, iPersist + 240);
  assert.ok(persistentBlock.includes("draftWriteBlocked({ demoActive: !!(demoCheck && demoCheck()) })"), 'persistDraft: podwójny bezpiecznik (timer mógł zostać z wcześniejszego wywołania)');
  assert.ok(DRAFT.includes('function setDemoCheck(fn) { demoCheck = typeof fn === \'function\' ? fn : null; }'), 'setDemoCheck w API');
  assert.ok(DRAFT.includes('markRestored, setDemoCheck }'), 'eksport setDemoCheck');
});

test('S524 (4): app.js — demoCheck podpięty do activeDemoSlug, reset przy własnym projekcie', () => {
  assert.ok(APP.includes('draftOps.setDemoCheck(() => !!activeDemoSlug)'), 'przykład/demo (activeDemoSlug) blokuje zapis szkicu');
  for (const setter of ["'parter'", "'kuchnia-wow'", "'kuchnia-szawlowa'", "'mieszkanie-blok'"]) {
    assert.ok(DEMOS.includes('ctx.activeDemoSlug = ' + setter), 'przykład ustawia activeDemoSlug: ' + setter);
  }
  assert.ok(DEMOS.includes('ctx.activeDemoSlug = ctx.demoSlugForName(p.name)'), 'przykłady pokoi ustawiają activeDemoSlug');
  assert.ok(DEMOS.includes('setActiveSlug: (sl) => { ctx.activeDemoSlug'), 'kuchnie referencyjne ustawiają activeDemoSlug');
  assert.ok(APP.includes("activeDemoSlug = null; api.newProject();"), 'Nowy projekt: reset activeDemoSlug');
  assert.ok(APP.includes("activeDemoSlug = null; api.openProjects();"), 'Otwórz projekt: reset');
  assert.ok(APP.includes('activeDemoSlug = null; // S524: przywrócony szkic użytkownika to nie przykład'), 'ręczne przywrócenie szkicu: reset');
  assert.ok(APP.includes('activeDemoSlug = null; // S524: przywrocony szkic uzytkownika (nie przyklad)'), 'auto-restore szkicu: reset');
  assert.ok(DEMOS.includes('ctx.activeDemoSlug = null; // S524: pusty pokój użytkownika'), 'Nowe pomieszczenie (pusty pokój): reset');
  // kolejność: reset w autoRestoreDraft po applyProjectData/markRestored, przed afterStateChange
  const iAuto = APP.indexOf('function restoreDraftFromStorage()');
  const block = APP.slice(iAuto, iAuto + 1400);
  assert.ok(block.indexOf('markRestored()') < block.indexOf('activeDemoSlug = null') && block.indexOf('activeDemoSlug = null') < block.indexOf('afterStateChange'), 'kolejność w autoRestoreDraft');
    assert.ok(APP.includes('afterSplash(() => offerDraftRestore());'), 'S539: pytamy o szkic po splashu (toast), nie ladujemy automatycznie');
  assert.ok(!APP.includes('  autoRestoreDraft();'), 'S539: brak auto-restore na starcie');
});

test('S524 (5): po F5 bez ?demo= — najpierw auto-restore szkicu użytkownika, w braku szkicu pusty pokój', () => {
  // boot: bindEvents → autoRestoreDraft (szkic) → brak szkicu: stan startowy = pusty pokój (bez przykładu)
  const iBind = APP.indexOf('  bindEvents();');
  const iOfferCall = APP.indexOf('afterSplash(() => offerDraftRestore());');
  assert.ok(iBind > 0 && iOfferCall > iBind, 'S539: offerDraftRestore po bindEvents');
  assert.ok(!APP.includes('  autoRestoreDraft();'), 'S539: nic nie laduje sie automatycznie na starcie');
  assert.ok(APP.includes("if (!raw) return false;") && APP.includes("if (!draftHasContent(d)) return false;"), 'brak szkicu/pusty szkic → false → zostaje pusty projekt');
  assert.ok(!APP.includes('loadLastExample') && !APP.includes('stolarz_last_demo') && !APP.includes('lastExample'), 'brak przywracania ostatniego przykładu z localStorage');
  assert.ok(APP.includes("if (params.has('new')) {"), '?new=1 nadal czyści szkic (S452b)');
  // ?demo= nadal działa (nie ruszamy): applyDemoRequest
  assert.ok(APP.includes('applyDemoRequest'), 'ładowanie przykładu z URL ?demo= bez zmian');
});
