// S687: przycisk "+ Dodaj" w Rzucie (menu: Drzwi, Okno, Okno dachowe, Ściana) + narzędzia i aktywny stan.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as plan from '../../public/js/plan.js';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const INDEX = read('public/index.html');
const PLAN = read('public/js/plan.js');
const PLANUI = read('public/js/plan-ui.js');

test('S687 (1): HTML — przycisk "+ Dodaj" w pasku rzutu i pozycje menu (Drzwi/Okno/Okno dachowe/Ściana)', () => {
  const i = INDEX.indexOf('id="plan-add-btn"');
  assert.ok(i > 0, 'przycisk #plan-add-btn');
  const menuStart = INDEX.indexOf('id="plan-add-menu"');
  assert.ok(menuStart > 0, 'menu #plan-add-menu');
  assert.ok(INDEX.indexOf('id="plan-file-wrap"') > 0 && INDEX.indexOf('id="plan-opts-wrap"') > 0, 'menu obok Plik/Widok');
  const bStart = INDEX.lastIndexOf('<button', i);
  const tag = INDEX.slice(bStart, INDEX.indexOf('</button>', bStart) + 9);
  assert.match(tag, /data-i18n="plan\.add"/, 'etykieta i18n');
  assert.match(tag, /aria-haspopup="true"/, 'aria-haspopup');
  assert.match(tag, /\+ Dodaj/, 'widoczny napis + Dodaj');
  for (const id of ['plan-add-door', 'plan-add-window', 'plan-add-roof', 'plan-add-wall']) {
    assert.ok(INDEX.includes('id="' + id + '"'), 'pozycja menu #' + id);
  }
  const s = INDEX.slice(menuStart, INDEX.indexOf('</div>', INDEX.indexOf('id="plan-add-wall"')));
  assert.match(s, /id="plan-add-door"[^>]*data-plan-tool="opening"[^>]*data-plan-kind="door"[^>]*data-i18n="plan\.addDoor"/, 'Drzwi = narzędzie otworu door');
  assert.match(s, /id="plan-add-window"[^>]*data-plan-tool="opening"[^>]*data-plan-kind="window"[^>]*data-i18n="plan\.addWindow"/, 'Okno = narzędzie otworu window');
  assert.match(s, /id="plan-add-roof"[^>]*data-plan-tool="opening"[^>]*data-plan-kind="roof"[^>]*data-i18n="plan\.addRoof"/, 'Okno dachowe = narzędzie otworu roof');
  assert.match(s, /id="plan-add-wall"[^>]*data-plan-tool="wall"[^>]*data-i18n="plan\.addWall"/, 'Ściana = planTool wall');
});

test('S687 (2): i18n PL/EN + parzystość', () => {
  i18n.setLang('pl');
  assert.equal(i18n.t('plan.add'), '+ Dodaj');
  assert.equal(i18n.t('plan.addDoor'), 'Drzwi');
  assert.equal(i18n.t('plan.addWindow'), 'Okno');
  assert.equal(i18n.t('plan.addRoof'), 'Okno dachowe');
  assert.equal(i18n.t('plan.addWall'), 'Ściana');
  assert.ok(i18n.t('plan.tool.door').includes('drzwi'));
  i18n.setLang('en');
  assert.equal(i18n.t('plan.add'), '+ Add');
  assert.equal(i18n.t('plan.addDoor'), 'Door');
  assert.equal(i18n.t('plan.addWindow'), 'Window');
  assert.equal(i18n.t('plan.addRoof'), 'Roof window');
  assert.equal(i18n.t('plan.addWall'), 'Wall');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S687 (3): plan.js — narzędzie opening z rodzajem, wstawianie otworu klikiem na ścianę/plan', () => {
  plan.setPlanTool('opening', 'door');
  assert.equal(plan.getPlanTool(), 'opening');
  assert.equal(plan.getPlanOpeningKind(), 'door');
  plan.setPlanTool('opening', 'window');
  assert.equal(plan.getPlanOpeningKind(), 'window');
  plan.setPlanTool('opening', 'roof');
  assert.equal(plan.getPlanOpeningKind(), 'roof');
  plan.setPlanTool('wall');
  assert.equal(plan.getPlanTool(), 'wall');
  plan.setPlanTool('select');
  assert.equal(plan.getPlanTool(), 'select');
  assert.ok(PLAN.includes("if (planTool === 'opening' && e.button === 0) {"), 'klik w trybie opening');
  assert.ok(PLAN.includes('const placeOpeningAt = (e) => {'), 'helper wstawiania');
  assert.ok(PLAN.includes("store.addOpening('door', side,"), 'drzwi: addOpening door na klikniętej ścianie');
  assert.ok(PLAN.includes("store.addOpening('window', side,") && PLAN.includes('winType: windowTypes.DEFAULT_WINDOW_TYPE'), 'okno: addOpening window z domyślnym typem');
  assert.ok(PLAN.includes("store.addOpening('roof', 'roof',"), 'okno dachowe: addOpening roof');
  assert.ok(PLAN.includes("store.pushUndo(i18n.t('opening.undoAdd'))"), 'pushUndo');
  assert.ok(PLAN.includes("setPlanTool('select');\n    selectPlanOpening(op.id);"), 'po wstawieniu: powrót do Zaznacz i zaznaczenie otworu (props)');
  assert.ok(PLAN.includes("if (onChange) onChange();"), 'przebudowa po wstawieniu');
  assert.ok(PLAN.includes("if (planTool === 'opening') { if (canvas.style) canvas.style.cursor = 'crosshair'; return; }"), 'kursor crosshair');
  assert.ok(PLAN.includes('export function setPlanToolChangeCb(cb)'), 'callback zmiany narzędzia (aktywny stan)');
});

test('S687 (4): plan-ui.js — menu otwiera narzędzia, zamyka się po wyborze, pokazuje aktywny stan + status', () => {
  assert.ok(PLANUI.includes("const planAddBtn = $('plan-add-btn'), planAddMenu = $('plan-add-menu');"), 'handler menu');
  assert.ok(PLANUI.includes("const tool = b.getAttribute('data-plan-tool');"), 'czyta data-plan-tool');
  assert.ok(PLANUI.includes("const kind = b.getAttribute('data-plan-kind') || 'door';"), 'czyta data-plan-kind');
  assert.ok(PLANUI.includes('closeAddMenu();'), 'menu zamyka się po wyborze');
  assert.ok(PLANUI.includes("planSetToolUI(tool === 'wall' ? 'wall' : 'opening', kind);"), 'aktywacja narzędzia');
  assert.ok(PLANUI.includes("if (addBtn) addBtn.classList.toggle('active', m === 'opening');"), 'aktywny przycisk + Dodaj');
  assert.ok(PLANUI.includes("const on = (bt === 'opening' && m === 'opening' && bk === k) || (bt === 'wall' && m === 'wall');"), 'aktywna pozycja menu');
  assert.ok(PLANUI.includes("b.classList.toggle('active', on);"), 'klasa active');
  assert.ok(PLANUI.includes("plan.setPlanToolChangeCb((tool, kind) => { syncPlanToolUI(tool, kind); });"), 'po wstawieniu UI wraca do Zaznacz');
  assert.ok(PLANUI.includes("const m = (t === 'wall' || t === 'label' || t === 'opening') ? t : 'select';"), 'planSetToolUI obsługuje opening');
  assert.ok(PLANUI.includes("plan.setPlanTool(m, k);"), 'przekazuje rodzaj do plan.js');
  for (const k of ['plan.tool.door', 'plan.tool.window', 'plan.tool.roof']) assert.ok(PLANUI.includes("'" + k + "'"), 'status narzędzia: ' + k);
});
