// S685: klikalne wymiary pomieszczenia na rzucie 2D - type-to-set, walidacja, przebudowa, i18n.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as dimEdit from '../../public/js/plan-dim-edit.js';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const INDEX = read('public/index.html');
const PLAN = read('public/js/plan.js');
const PLANUI = read('public/js/plan-ui.js');
const APP = readAppSrc();
const DIM = read('public/js/plan-dim-edit.js');

test('S685 (1): walidacja wymiaru - 1500-12000 mm jak w polach Pomieszczenie; parsing tekstu', () => {
  assert.equal(dimEdit.parseRoomDimInput('3000', 'width').ok, true);
  assert.equal(dimEdit.parseRoomDimInput('3000', 'width').value, 3000);
  assert.equal(dimEdit.parseRoomDimInput(' 4 500 ', 'depth').value, 4500, 'spacje w liczbie');
  assert.equal(dimEdit.parseRoomDimInput('3200,4', 'width').value, 3200, 'przecinek dziesiętny');
  assert.equal(dimEdit.parseRoomDimInput('1500', 'width').value, 1500, 'dolna granica');
  assert.equal(dimEdit.parseRoomDimInput('12000', 'depth').value, 12000, 'górna granica');
  for (const bad of ['', 'abc', '0', '-500', '1499', '12001', '99999']) {
    const r = dimEdit.parseRoomDimInput(bad, 'width');
    assert.equal(r.ok, false, 'odrzucone: ' + bad);
    assert.equal(r.key, 'plan.dimEditErr');
  }
  assert.match(dimEdit.roomDimHint('width'), /1500.*12000/);
  assert.ok(dimEdit.ROOM_DIM_RULES.width.min === 1500 && dimEdit.ROOM_DIM_RULES.width.max === 12000);
});

test('S685 (2): plan.js - hit-test cyfr wymiarów (góra=szerokość, lewa=głębokość) i klik w trybie select', () => {
  assert.ok(PLAN.includes('dimHitsMap'), 'mapa hit-tests per canvas');
  assert.ok(PLAN.includes("axis: 'width', value: model.w, x: v.px(0), y: v.pz(-(model.d / 2 + wallT) - off)"), 'kotwica szerokości = wymiar górny (DIM_OFF_TOTAL + 82)');
  assert.ok(PLAN.includes("axis: 'depth', value: model.d, x: v.px(-(model.w / 2 + wallT) - off), y: v.pz(0)"), 'kotwica głębokości = wymiar lewy');
  assert.ok(PLAN.includes("const off = (render.DIM_OFF_TOTAL || 410) + 82;"), 'off jak w plan-render');
  assert.ok(PLAN.includes('export function setPlanDimEditCb(cb)'), 'callback edycji');
  assert.ok(PLAN.includes('const dimHit = hitDimAt(canvas, mx, my); // S685: klik w cyfrę wymiaru pomieszczenia'), 'klik w select sprawdza wymiar');
  assert.ok(PLAN.includes('if (planDimEditCb) planDimEditCb({ axis: dimHit.axis, value: dimHit.value, canvas, clientX: e.clientX, clientY: e.clientY });'), 'callback z osią/wartością');
  assert.ok(PLAN.includes('function hitDimAt(canvas, mx, my)'), 'hit-test po współrzędnych canvas');
  assert.ok(PLAN.includes('if (startPan && hitDimAt(canvas, mx, my)) startPan = false;'), 'tap w cyfrę na telefonie nie przesuwa planu (edycja)');
  assert.ok(PLAN.includes('const rad = Math.max(h.r || 24, 22) * k;'), 'hitbox ~44 px (tap na telefonie)');
  // narzędzie rysowania ścian nie przechwytuje wymiarów (tylko select)
  assert.ok(!/planTool === 'wall'[sS]{0,120}hitDimAt/.test(PLAN), 'w trybie ściany wymiary nie przeszkadzają');
});

test('S685 (3): UI - input type-to-set nad canvasem, Enter zatwierdza, Esc/blur anuluje, błąd walidacji', () => {
  assert.ok(INDEX.includes('id="plan-dim-input"') && INDEX.includes('class="plan-dim-input hidden"'), 'input w #plan-full');
  assert.ok(INDEX.includes('inputmode="numeric"') && INDEX.includes('data-i18n-aria-label="plan.dimEditAria"'), 'input numeryczny + aria i18n');
  assert.ok(PLANUI.includes('plan.setPlanDimEditCb(showDimInput)'), 'plan-ui podpina edycję');
  assert.ok(PLANUI.includes("import * as dimEdit from './plan-dim-edit.js'"), 'import walidacji');
  assert.ok(PLANUI.includes("if (e.key === 'Enter')") && PLANUI.includes("if (e.key === 'Escape')"), 'Enter/Esc');
  assert.ok(PLANUI.includes("dimInput.addEventListener('blur', () => { hideDimInput(); })"), 'blur anuluje');
  assert.ok(PLANUI.includes("const res = dimEdit.parseRoomDimInput(dimInput.value, pending.axis);"), 'walidacja');
  assert.ok(PLANUI.includes("dimInput.classList.add('invalid'); dimInput.setAttribute('aria-invalid', 'true');"), 'stan błędu');
  assert.ok(PLANUI.includes('onRoomDimChange(pending.axis, res.value);'), 'zatwierdzenie zmienia wymiar');
  assert.ok(PLANUI.includes("dimInput.placeholder = i18n.t('plan.dimEditHint');"), 'placeholder i18n');
});

test('S685 (4): app.js - zmiana wymiaru: pushUndo, setRoom, przebudowa sceny i rzutu, sync pól, undo', () => {
  assert.ok(APP.includes('onRoomDimChange: (axis, mm) => planDimEdit.applyRoomDimChange('), 'callback w initPlanUI');
  assert.ok(DIM.includes("api.store.pushUndo(api.i18n.t('plan.dimUndo'))"), 'pushUndo');
  assert.ok(DIM.includes("next[axis === 'depth' ? 'depth' : 'width'] = Math.round(v);"), 'width/depth');
  assert.ok(DIM.includes('api.store.setRoom(next);'), 'setRoom');
  assert.ok(DIM.includes('sc.updateGrid(); if (sc.updateRoom) sc.updateRoom(); if (sc.buildScene) sc.buildScene(); if (sc.applyHighlight) sc.applyHighlight();'), 'przebudowa sceny');
  assert.ok(DIM.includes("if ($('room-w')) $('room-w').value = next.width;") && DIM.includes("if ($('room-d')) $('room-d').value = next.depth;"), 'pola Pomieszczenie zsynchronizowane');
  assert.ok(DIM.includes('if (api.renderOpenings) api.renderOpenings();'), 'lista otworów odświeżona');
  assert.ok(DIM.includes('if (api.saveDraftSoon) api.saveDraftSoon();'), 'szkic zapisany');
});

test('S685 (5): i18n PL/EN placeholder/hint/aria/undo + parzystość', () => {
  i18n.setLang('pl');
  assert.match(i18n.t('plan.dimEditHint'), /mm/i);
  assert.match(i18n.t('plan.dimEditErr'), /1500/);
  assert.equal(i18n.t('plan.dimUndo'), 'Wymiar pomieszczenia (rzut)');
  assert.ok(i18n.t('plan.dimWidth').length > 0 && i18n.t('plan.dimDepth').length > 0);
  i18n.setLang('en');
  assert.match(i18n.t('plan.dimEditHint'), /mm/i);
  assert.match(i18n.t('plan.dimEditErr'), /1500/);
  assert.equal(i18n.t('plan.dimUndo'), 'Room dimension (plan)');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
