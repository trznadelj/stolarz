// S539: na starcie NIC sie nie laduje automatycznie (decyzja uzytkownika: "zaden model nie laduje sie magicznie").
// Zapisany szkic z ostatniej sesji wraca tylko na wyrazna zgode: toast z przyciskiem "Przywroc" albo Plik -> Przywroc szkic.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = read('public/app.js');
const I18N = read('public/js/i18n.js');

test('S539 (1): boot nie przywraca szkicu automatycznie (brak wywolania autoRestoreDraft na starcie)', () => {
  assert.ok(APP.includes('function restoreDraftFromStorage()'), 'funkcja przywracania szkicu istnieje (na zadanie)');
  assert.ok(APP.includes('function offerDraftRestore()'), 'oferta przywrocenia szkicu istnieje (toast)');
  assert.ok(APP.includes('afterSplash(() => offerDraftRestore());'), 'oferta pokazywana po splashu');
  assert.ok(!APP.includes('  autoRestoreDraft();'), 'brak automatycznego przywracania szkicu na starcie');
  assert.ok(!/\n\s*restoreDraftFromStorage\(\);\n/.test(APP), 'restoreDraftFromStorage nie jest wolane bezposrednio w boot');
});

test('S539 (2): oferta uzywa toastu z akcja Przywroc i pokazuje nazwe szkicu', () => {
  const i = APP.indexOf('function offerDraftRestore()');
  const block = APP.slice(i, i + 1100);
  assert.ok(block.includes("localStorage.getItem('stolarz_draft')"), 'czyta szkic z localStorage');
  assert.ok(block.includes("shouldAutoRestoreDraft(location.search)"), 'bezpiecznik URL (?demo=/?share=/?new=1 nie oferuje)');
  assert.ok(block.includes("showUndoToastBar(document, { message: msg, undoLabel: i18n.t('draft.offerRestore')"), 'toast z przyciskiem Przywroc');
  assert.ok(block.includes('restoreDraftFromStorage()'), 'klikniecie przywraca szkic');
  assert.ok(block.includes('if (TV_MODE) return;'), 'TV bez oferty');
});

test('S539 (3): klucze i18n PL/EN dla oferty szkicu', () => {
  assert.ok(I18N.includes("'draft.offer': 'Saved draft from last session', 'draft.offerRestore': 'Restore'"), 'EN');
  assert.ok(I18N.includes("'draft.offer': 'Zapisany szkic z ostatniej sesji', 'draft.offerRestore': 'Przywróć'"), 'PL');
});

test('S539 (4): przywrocenie szkicu z przycisku w Pliku nadal dziala', () => {
  assert.ok(APP.includes("if ($('btn-restore-draft')) $('btn-restore-draft').onclick"), 'przycisk Plik -> Przywroc szkic zostaje');
});
