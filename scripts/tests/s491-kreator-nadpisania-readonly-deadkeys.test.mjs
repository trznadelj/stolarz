// S491 (dev meble, A6 — poprawki po S488):
// (1) usunięcie martwych kluczy z raportu S488: hoodFull (szablon okapu, kitchen-layout, isHoodFull/hoodFullHeight, i18n)
//     i seatHeight (szablon szafka-przedpokoj) — test s488 bez długu;
// (2) readonly + aria-readonly + plakietka + reset dla pól nadpisywanych: preset/grubość blatu i override frontu szafki.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as ui from '../../public/js/kitchen/kitchen-ui.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import { kState } from '../../public/js/kitchen/kitchen-state.js';
import { applyBlatPresetToRun } from '../../public/js/countertop-presets.js';
import { itemFrontStyle, itemFinish } from '../../public/js/kitchen/kitchen-elevation.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
function freshRun(items) {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  kitchen.setKitchenRun(Object.assign({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: items || [{ id: 'k1', type: 'base-door', width: 600, height: 720, depth: 560 }]
  }, {}));
  kState.selectedId = 'k1';
  return kitchen.getKitchenRun();
}
const htmlNow = () => { const run = kitchen.getKitchenRun(); return ui.editorHTML(run, kitchen.computeLayout(run)); };
const tag = (h, id) => { const m = h.match(new RegExp('<[^>]*id="' + id + '"[^>]*>')); return m ? m[0] : ''; };

test('S491 (1): usunięte martwe klucze hoodFull i seatHeight — brak w szablonach/kodzie/i18n (s488 bez długu)', () => {
  const okap = read('public/js/templates/szafka-pod-okap.js');
  assert.equal(okap.includes('hoodFull'), false, 'szablon okapu: bez hoodFull w defaults');
  const przedpokoj = read('public/js/templates/szafka-przedpokoj.js');
  assert.equal(przedpokoj.includes('seatHeight'), false, 'szafka-przedpokoj: bez seatHeight w defaults');
  // template defaults nie zawierają kluczy
  const tplOkap = templates.getTemplate('szafka-pod-okap');
  const tplHall = templates.getTemplate('szafka-przedpokoj');
  assert.ok(tplOkap && Object.prototype.hasOwnProperty.call(tplOkap.defaults, 'hoodFull') === false, 'defaults okapu bez hoodFull');
  assert.ok(tplHall && Object.prototype.hasOwnProperty.call(tplHall.defaults, 'seatHeight') === false, 'defaults przedpokoju bez seatHeight');
  // kod: layout bez hoodFull: full / const full; items bez isHoodFull/hoodFullHeight; kitchen.js bez eksportu
  const layout = read('public/js/kitchen/kitchen-layout.js');
  assert.equal(/hoodFull/.test(layout), false, 'kitchen-layout: bez hoodFull');
  const items = read('public/js/kitchen/kitchen-items.js');
  assert.equal(/isHoodFull|hoodFullHeight|hoodFull/.test(items), false, 'kitchen-items: bez isHoodFull/hoodFullHeight');
  const kjs = read('public/js/kitchen.js');
  assert.equal(/hoodFullHeight/.test(kjs), false, 'kitchen.js: bez eksportu hoodFullHeight');
  assert.equal(typeof kitchen.hoodFullHeight, 'undefined', 'API: hoodFullHeight usunięte');
  // i18n: klucze usunięte (tIn zwraca klucz), parytet zachowany
  for (const lang of ['pl', 'en']) {
    assert.equal(i18n.tIn('kt.hoodFull', lang), 'kt.hoodFull', 'i18n bez kt.hoodFull (' + lang + ')');
    assert.equal(i18n.tIn('kt.hint.hoodFull', lang), 'kt.hint.hoodFull', 'i18n bez kt.hint.hoodFull (' + lang + ')');
  }
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  // szablon okapu nadal działa (domyślna wysokość itd.); stary parametr hoodFull w wywołaniu jest ignorowany
  const a = templates.generateFor('szafka-pod-okap', { materialId: 'm-white18', width: 600, height: 700, depth: 300, thickness: 18, doors: 2, hood: true });
  const b = templates.generateFor('szafka-pod-okap', { materialId: 'm-white18', width: 600, height: 700, depth: 300, thickness: 18, doors: 2, hood: true, hoodFull: true });
  assert.equal(a.length, b.length, 'stary parametr hoodFull ignorowany (ten sam wynik)');
  // test s488 nie ma długu (KNOWN_DEAD pusty) + w kodzie testu nie ma już wpisów hoodFull/seatHeight jako długu
  const s488 = read('scripts/tests/s488-kontrakt-parametrow.test.mjs');
  assert.ok(s488.includes('const KNOWN_DEAD = Object.freeze({});'), 's488: KNOWN_DEAD pusty');
  assert.ok(s488.includes("assert.deepEqual(dead, []"), 's488: wymusza zero martwych kluczy');
  assert.equal(/KNOWN_DEAD\s*=\s*Object\.freeze\(\{[^}]*hoodFull/.test(s488), false, 's488: hoodFull nie jest już długiem');
});

test('S491 (2): blat nadpisany ręczną grubością — kt-blat-preset i kt-blat-thickness readonly + aria-readonly + plakietka + reset', () => {
  const run = freshRun();
  run.blatPreset = 'laminat38'; run.topThickness = 30; run.blatThicknessCustom = true;
  const h = htmlNow();
  const presetTag = tag(h, 'kt-blat-preset');
  const thTag = tag(h, 'kt-blat-thickness');
  assert.ok(presetTag && /readonly/.test(presetTag) && /aria-readonly="true"/.test(presetTag), 'preset blatu: readonly + aria-readonly: ' + presetTag);
  assert.ok(thTag && /readonly/.test(thTag) && /aria-readonly="true"/.test(thTag), 'grubość blatu: readonly + aria-readonly: ' + thTag);
  assert.equal(/disabled/.test(thTag), false, 'grubość blatu: readonly (bez disabled — zgodność z S452)');
  assert.ok(/value="30"/.test(thTag), 'grubość: wartość nadpisana 30 mm w polu');
  assert.ok(h.includes('kt-override-badge') && h.includes(i18n.t('kt.overrideBadge')), 'plakietka nadpisania przy polu');
  assert.ok(h.includes('kt-blat-free'), 'notka kt-blat-free nadal obecna');
  const resetTag = tag(h, 'kt-blat-reset');
  assert.ok(resetTag && /data-act="blat-reset"/.test(resetTag) && /kt-reset-btn/.test(resetTag), 'przycisk resetu nadpisania blatu: ' + resetTag);
  assert.ok(h.includes(i18n.t('kt.resetOverride')), 'etykieta resetu');
  // bez nadpisania: pola edytowalne, bez resetu i bez readonly
  delete run.blatThicknessCustom; run.topThickness = 38;
  const h2 = htmlNow();
  assert.equal(/readonly/.test(tag(h2, 'kt-blat-preset')), false, 'preset bez nadpisania: edytowalny');
  assert.equal(/readonly/.test(tag(h2, 'kt-blat-thickness')), false, 'grubość bez nadpisania: edytowalna');
  assert.equal(tag(h2, 'kt-blat-reset'), '', 'brak przycisku resetu bez nadpisania');
  assert.ok(h2.includes('kt-blat-free'), 'notka o możliwości wpisania grubości nadal jest');
  // reset (logika jak w handlerze): przywraca grubość presetu i czyści flagę
  run.topThickness = 30; run.blatThicknessCustom = true;
  delete run.blatThicknessCustom; applyBlatPresetToRun(run, run.blatPreset);
  assert.equal(run.topThickness, 38, 'reset nadpisania: grubość wraca do presetu Laminat 38');
  assert.equal(run.blatThicknessCustom, undefined, 'reset: flaga nadpisania wyczyszczona');
  // źródła: handler resetu + readonly attrs
  const uiSrc = read('public/js/kitchen/kitchen-ui.js');
  const edSrc = read('public/js/kitchen/kitchen-editor.js');
  assert.ok(uiSrc.includes('aria-readonly="true"') && uiSrc.includes('kt-badge-override') && uiSrc.includes('kt-blat-reset') && uiSrc.includes("'blat-reset'"), 'UI: atrybuty readonly/plakietka/reset blatu');
  assert.ok(edSrc.includes("btn.dataset.act === 'blat-reset'") && edSrc.includes('delete r.blatThicknessCustom') && edSrc.includes('applyBlatPresetToRun(r, r.blatPreset)'), 'edytor: reset nadpisania blatu');
  const css = read('public/style.css');
  assert.ok(css.includes('.kt-locked') && css.includes('.kt-override-badge') && css.includes('.kt-reset-btn'), 'CSS: klasy readonly/plakietki/resetu');
});

test('S491 (3): override frontu zaznaczonej szafki — aktywne nadpisanie readonly + plakietka + reset (bez nadpisania edytowalne)', () => {
  const run = freshRun();
  run.frontStyle = 'flat'; run.finish = 'mat';
  const item = run.items[0];
  item.frontStyle = 'shaker';
  let h = htmlNow();
  let fsTag = tag(h, 'kt-sel-frontstyle');
  assert.ok(fsTag && /readonly/.test(fsTag) && /aria-readonly="true"/.test(fsTag), 'styl frontu nadpisany: readonly + aria-readonly: ' + fsTag);
  assert.ok(h.includes('kt-override-badge') && h.includes(i18n.t('kt.overrideBadge')), 'plakietka nadpisania');
  let rs = tag(h, 'kt-reset-frontstyle');
  assert.ok(rs && /data-act="front-reset"/.test(rs) && /data-front="style"/.test(rs), 'reset override stylu: ' + rs);
  assert.equal(/readonly/.test(tag(h, 'kt-sel-finish')), false, 'wykończenie bez nadpisania: edytowalne');
  assert.equal(tag(h, 'kt-reset-finish'), '', 'brak resetu finish bez nadpisania');
  // nadpisane wykończenie → readonly + własny reset
  item.finish = 'gloss';
  h = htmlNow();
  const finTag = tag(h, 'kt-sel-finish');
  assert.ok(finTag && /readonly/.test(finTag) && /aria-readonly="true"/.test(finTag), 'wykończenie nadpisane: readonly: ' + finTag);
  assert.ok(tag(h, 'kt-reset-finish') && /data-front="finish"/.test(tag(h, 'kt-reset-finish')), 'reset override finish');
  // profil frezu (milled) z nadpisaniem → readonly + reset
  run.frontStyle = 'milled'; item.frontStyle = 'milled'; item.frontProfile = 'diamond';
  h = htmlNow();
  const fpTag = tag(h, 'kt-sel-frontprofile');
  assert.ok(fpTag && /readonly/.test(fpTag) && /aria-readonly="true"/.test(fpTag), 'profil nadpisany: readonly: ' + fpTag);
  assert.ok(tag(h, 'kt-reset-frontprofile') && /data-front="profile"/.test(tag(h, 'kt-reset-frontprofile')), 'reset override profilu');
  // bez nadpisań: wszystkie trzy pola edytowalne, brak resetów, „Jak w ciągu” na miejscu
  delete item.frontStyle; delete item.frontProfile; delete item.finish;
  h = htmlNow();
  for (const id of ['kt-sel-frontstyle', 'kt-sel-frontprofile', 'kt-sel-finish']) {
    assert.equal(/readonly/.test(tag(h, id)), false, id + ' bez nadpisania: edytowalne');
  }
  assert.equal(/kt-reset-front/.test(h), false, 'brak przycisków resetu bez nadpisań');
  assert.ok(h.includes('Jak w ciągu: ' + i18n.t('kt.frontStyle.milled')), 'opcja „Jak w ciągu” nadal w DOM');
  // reset modelu: usunięcie overrides → dziedziczy z ciągu
  assert.equal(itemFrontStyle(item, run), 'milled', 'po resecie dziedziczy styl ciągu');
  assert.equal(itemFinish(item, run), 'mat', 'po resecie dziedziczy wykończenie ciągu');
  // źródła: guardy w handlerach + reset akcji
  const edSrc = read('public/js/kitchen/kitchen-editor.js');
  assert.ok(edSrc.includes("btn.dataset.act === 'front-reset'") && edSrc.includes('delete it.frontStyle') && edSrc.includes('delete it.frontProfile') && edSrc.includes('delete it.finish'), 'edytor: reset override frontu');
  assert.ok(edSrc.includes('if (it.frontStyle && el.value !== it.frontStyle) return;') && edSrc.includes('if (it.frontProfile && el.value !== it.frontProfile) return;') && edSrc.includes('if (it.finish && el.value !== it.finish) return;'), 'edytor: guardy zablokowanych pól');
  // i18n nowych kluczy PL/EN + parytet
  const keys = ['kt.overrideBadge', 'kt.resetOverride'];
  i18n.setLang('pl'); const pl = keys.map((k) => i18n.t(k));
  i18n.setLang('en'); const en = keys.map((k) => i18n.t(k));
  keys.forEach((k, idx) => {
    assert.notEqual(pl[idx], k, 'PL: ' + k);
    assert.notEqual(en[idx], k, 'EN: ' + k);
    assert.notEqual(pl[idx], en[idx], 'PL/EN różne: ' + k);
  });
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  i18n.setLang('pl');
});
