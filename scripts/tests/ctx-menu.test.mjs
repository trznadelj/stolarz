import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as ctxMenu from '../../public/js/ctx-menu.js';
import * as i18n from '../../public/js/i18n.js';

function makeHooks() {
  const calls = [];
  return {
    calls,
    openKitchen: () => calls.push('openKitchen'),
    openCabinetGroup: (gid) => calls.push('openCabinetGroup:' + gid),
    openWardrobeGroup: (gid) => calls.push('openWardrobeGroup:' + gid)
  };
}

test('ctx-menu: element kuchni ma pozycje i otwiera kreator kuchni 2D', () => {
  const el = { id: 'e1', groupId: 'gK', type: 'panel' };
  const grp = { id: 'gK', kitchenRun: true, memberIds: ['e1'] };
  assert.equal(ctxMenu.ctxCreatorKind(el, grp), 'kitchen');
  assert.equal(ctxMenu.ctxCreatorAction(el, grp), 'edit:kitchen');
  const item = ctxMenu.ctxCreatorMenuItem(el, grp, (k) => 'L:' + k);
  assert.deepEqual(item, { act: 'edit:kitchen', label: 'L:ctx.editCreator' });
  const hooks = makeHooks();
  assert.equal(ctxMenu.runCtxCreatorAction(el, grp, item.act, hooks), true);
  assert.deepEqual(hooks.calls, ['openKitchen']);
});

test('ctx-menu: mebel z kreatora (mebel-generyczny) otwiera kreator mebla z ta grupa', () => {
  const el = { id: 'e2', groupId: 'gC', type: 'panel' };
  const grp = { id: 'gC', name: 'Szafka', assembly: { kind: 'mebel-generyczny', params: { width: 800, height: 720 } } };
  assert.equal(ctxMenu.ctxCreatorKind(el, grp), 'cabinet');
  assert.equal(ctxMenu.ctxCreatorAction(el, grp), 'edit:cabinet');
  const item = ctxMenu.ctxCreatorMenuItem(el, grp, (k) => k);
  assert.equal(item.act, 'edit:cabinet');
  const hooks = makeHooks();
  assert.equal(ctxMenu.runCtxCreatorAction(el, grp, item.act, hooks), true);
  assert.deepEqual(hooks.calls, ['openCabinetGroup:gC']);
});

test('ctx-menu: szafa przesuwna z kreatora otwiera kreator 2D z ta grupa', () => {
  const el = { id: 'e3', groupId: 'gW' };
  const grp = { id: 'gW', assembly: { kind: 'szafa-przesuwna', params: { width: 2000 } } };
  assert.equal(ctxMenu.ctxCreatorAction(el, grp), 'edit:wardrobe');
  const hooks = makeHooks();
  assert.equal(ctxMenu.runCtxCreatorAction(el, grp, 'edit:wardrobe', hooks), true);
  assert.deepEqual(hooks.calls, ['openWardrobeGroup:gW']);
});

test('ctx-menu: zwykly mebel, sciana/okno/drzwi i brak grupy nie dostaja pozycji', () => {
  const plainGrp = { id: 'gP', memberIds: ['p1'] };
  assert.equal(ctxMenu.ctxCreatorKind({ id: 'p1', groupId: 'gP' }, plainGrp), null);
  assert.equal(ctxMenu.ctxCreatorMenuItem({ id: 'p1', groupId: 'gP' }, plainGrp, (k) => k), null);
  assert.equal(ctxMenu.ctxCreatorKind({ id: 'w1', type: 'wall' }, null), null);
  assert.equal(ctxMenu.ctxCreatorKind({ id: 'o1', type: 'opening' }, null), null);
  assert.equal(ctxMenu.ctxCreatorKind({ id: 'd1', type: 'door' }, null), null);
  const hooks = makeHooks();
  assert.equal(ctxMenu.runCtxCreatorAction({ id: 'p1' }, plainGrp, 'edit:cabinet', hooks), false);
  assert.deepEqual(hooks.calls, []);
});

test('ctx-menu: akcja z innym kreatorem niz typ obiektu jest ignorowana', () => {
  const el = { id: 'e4', groupId: 'gK' };
  const grp = { id: 'gK', kitchenRun: true };
  const hooks = makeHooks();
  assert.equal(ctxMenu.runCtxCreatorAction(el, grp, 'edit:cabinet', hooks), false);
  assert.equal(ctxMenu.runCtxCreatorAction(el, grp, 'rot:y', hooks), false);
  assert.deepEqual(hooks.calls, []);
  assert.equal(ctxMenu.runCtxCreatorAction(el, grp, 'edit:kitchen', {}), false);
});

test('ctx-menu: i18n PL/EN pozycji "Edytuj w kreatorze mebla"', () => {
  i18n.setLang('pl');
  const pl = i18n.t(ctxMenu.CTX_EDIT_CREATOR_KEY);
  assert.match(pl, /Edytuj w kreatorze mebla/);
  i18n.setLang('en');
  const en = i18n.t(ctxMenu.CTX_EDIT_CREATOR_KEY);
  assert.match(en, /Edit in furniture creator/);
  assert.notEqual(pl, en);
  i18n.setLang('pl');
});
