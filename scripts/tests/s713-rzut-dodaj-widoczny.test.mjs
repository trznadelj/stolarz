// S713: przycisk "+ Dodaj" (#plan-add-wrap) widoczny w trybie Rzut (desktop i telefon), ukryty w innych trybach; mobile: w Więcej.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const APP = read('public/app.js');
const INDEX = read('public/index.html');
const CSS = read('public/style.css');

function modeArray(src, mode) {
  const re = new RegExp(mode + ": \\[([^\\]]*)\\]");
  const m = src.match(re);
  assert.ok(m, 'MODE_TOOLBAR_HIDE.' + mode);
  return m[1];
}

test('S713 (1): HTML — #plan-add-wrap jest w #view-group (pasku górnym), z przyciskiem i menu S687', () => {
  const i = INDEX.indexOf('id="plan-add-wrap"');
  assert.ok(i > 0, 'jest #plan-add-wrap');
  assert.ok(INDEX.lastIndexOf('id="view-group"', i) > INDEX.lastIndexOf('id="plan-full"', i), 'w #view-group');
  assert.ok(INDEX.indexOf('id="plan-add-btn"') > i && INDEX.indexOf('id="plan-add-menu"') > i, 'przycisk + menu');
  for (const id of ['plan-add-door', 'plan-add-window', 'plan-add-roof', 'plan-add-wall']) assert.ok(INDEX.includes('id="' + id + '"'), 'pozycja ' + id);
});

test('S713 (2): planAddWrap widoczny w Rzucie (reset listy + brak w MODE_TOOLBAR_HIDE.plan)', () => {
  const plan = modeArray(APP, 'plan');
  assert.ok(!plan.includes('plan-add-wrap'), 'Rzut nie ukrywa +Dodaj');
  assert.ok(!plan.includes('"plan-add-wrap"') && !plan.includes("'plan-add-wrap'"), 'brak w liście ukrywanych w Rzucie');
  // reset wszystkich widocznych narzędzi w applyWorkMode musi przywracać plan-add-wrap ('' = widoczny)
  const reset = APP.slice(APP.indexOf('applyWorkMode = (mode) =>'), APP.indexOf('MODE_TOOLBAR_HIDE[mode]', APP.indexOf('applyWorkMode = (mode) =>')));
  assert.ok(reset.includes("'plan-add-wrap'"), 'applyWorkMode przywraca display plan-add-wrap');
  assert.ok(/plan-opts-wrap', 'plan-add-wrap'\]\.forEach/.test(reset), 'w tej samej liście resetu co plan-file-wrap/plan-opts-wrap');
});

test('S713 (3): +Dodaj ukryty w Prezentacji, Pokoju i Meblu (MODE_TOOLBAR_HIDE)', () => {
  for (const mode of ['presentation', 'furniture', 'construction']) {
    const arr = modeArray(APP, mode);
    assert.ok(arr.includes("'plan-add-wrap'"), mode + ' ukrywa +Dodaj (S713)');
  }
});

test('S713 (4): telefon — plan-add-wrap w moreNodes (arkusz Więcej), CSS bez ukrywania w Rzucie; S687 bez zmian', () => {
  const mn = APP.slice(APP.indexOf('const moreNodes = ['), APP.indexOf('const moreSlots'));
  assert.ok(mn.includes("'plan-add-wrap'"), 'moreNodes zawiera plan-add-wrap');
  for (const id of ['plan-file-wrap', 'plan-opts-wrap']) assert.ok(mn.includes("'" + id + "'"), 'mobile more nadal ma ' + id);
  assert.ok(!/plan-add-wrap[^{}\n]*\{[^}]*display\s*:\s*none/.test(CSS), 'CSS nie ukrywa +Dodaj');
  assert.ok(!/body\.mode-plan[^{}\n]*plan-add/.test(CSS), 'brak reguły ukrywającej +Dodaj w Rzucie');
  // S687: narzędzie i menu nadal istnieją (regresja)
  assert.match(APP + read('public/js/plan-ui.js'), /plan-add-btn/);
});
