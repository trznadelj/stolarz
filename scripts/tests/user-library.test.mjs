import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import * as userLibrary from '../../public/js/user-library.js';

function makeWardrobe() {
  resetStore(store);
  const res = templates.applyTemplate('szafa', { width: 800, height: 2000, depth: 600, doors: 2, shelfCount: 1, hangingRail: true }, { noHook: true });
  assert.ok(res && res.gid);
  return res;
}

test('user-library: zapis zaznaczonego mebla (grupy) do localStorage', () => {
  resetStorage();
  i18n.setLang('pl');
  const { gid } = makeWardrobe();
  const grp = store.getGroup(gid);
  assert.ok(grp && grp.memberIds.length > 3);
  assert.equal(userLibrary.saveSelection(), null, 'brak zaznaczenia => null');
  store.setSelectedId(grp.memberIds[0]);
  const saved = userLibrary.saveSelection();
  assert.ok(saved, 'nie zapisano mebla');
  assert.equal(saved.name, grp.name);
  assert.equal(saved.elements.length, grp.memberIds.length);
  assert.ok(saved.elements.every((e) => !('id' in e) && !('groupId' in e)));
  assert.ok(saved.elements.some((e) => e.groupIndex === 0));
  assert.equal(saved.groups.length, 1);
  assert.equal(saved.groups[0].name, grp.name);
  assert.ok(saved.dims.w > 0 && saved.dims.h > 0 && saved.dims.d > 0, JSON.stringify(saved.dims));
  assert.ok(['panel', 'door'].includes(saved.elements[0].type));
  assert.equal(userLibrary.listUserTemplates().length, 1);
  assert.ok(localStorage.getItem(userLibrary.STORAGE_KEY).includes(saved.id));
  // własna nazwa
  const saved2 = userLibrary.saveSelection('Moja szafa DIY');
  assert.equal(saved2.name, 'Moja szafa DIY');
  assert.equal(userLibrary.listUserTemplates().length, 2);
  // usuń
  userLibrary.removeUserTemplate(saved.id);
  assert.equal(userLibrary.listUserTemplates().length, 1);
  assert.equal(userLibrary.listUserTemplates()[0].id, saved2.id);
  userLibrary.clearUserLibrary();
  assert.equal(userLibrary.listUserTemplates().length, 0);
});

test('user-library: wstawienie zapisanego szablonu do projektu (powrót do projektu) + undo', () => {
  resetStorage();
  i18n.setLang('pl');
  const { gid } = makeWardrobe();
  store.setSelectedId(store.getGroup(gid).memberIds[0]);
  const saved = userLibrary.saveSelection();
  const count = saved.elements.length;
  resetStore(store);
  assert.equal(store.state.elements.length, 0);
  const res = userLibrary.insertUserTemplate(saved.id);
  assert.ok(res, 'insert zwrócił null');
  assert.equal(res.groups.length, 1);
  assert.equal(store.state.groups.length, 1);
  assert.equal(store.state.elements.length, count);
  const g = store.state.groups[0];
  assert.equal(g.name, saved.name);
  assert.equal(g.memberIds.length, count);
  assert.ok(g.assembly && g.assembly.kind === 'szafa');
  assert.equal(g.assembly.params.width, 800);
  assert.ok(store.state.elements.every((e) => e.groupId === g.id));
  assert.equal(new Set(store.state.elements.map((e) => e.id)).size, count, 'unikalne id elementów');
  // wstawienie z jawną pozycją
  resetStore(store);
  const placed = userLibrary.insertUserTemplate(saved.id, { atX: 2500, atZ: 400 });
  assert.ok(placed);
  const xs = store.state.elements.map((e) => e.transform.x);
  const zs = store.state.elements.map((e) => e.transform.z);
  assert.ok(Math.min(...xs) > 2000 && Math.max(...xs) < 3200, 'x: ' + JSON.stringify([Math.min(...xs), Math.max(...xs)]));
  assert.ok(Math.min(...zs) > 0, 'z przesunięte');
  // undo cofa wstawienie
  store.undo();
  assert.equal(store.state.elements.length, 0);
  assert.equal(store.state.groups.length, 0);
  // nieznany id
  assert.equal(userLibrary.insertUserTemplate('nie-ma'), null);
});

test('user-library: eksport/import biblioteki do JSON (scalanie, replace, błędy)', () => {
  resetStorage();
  i18n.setLang('pl');
  const { gid } = makeWardrobe();
  store.setSelectedId(store.getGroup(gid).memberIds[0]);
  const saved = userLibrary.saveSelection('Szafa z eksportu');
  const json = userLibrary.exportUserLibrary();
  const parsed = JSON.parse(json);
  assert.equal(parsed.format, 'stolarz-user-library');
  assert.equal(parsed.version, 1);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].name, 'Szafa z eksportu');

  resetStorage();
  assert.equal(userLibrary.listUserTemplates().length, 0);
  const imp = userLibrary.importUserLibrary(json);
  assert.equal(imp.ok, true);
  assert.equal(imp.imported, 1);
  assert.equal(imp.total, 1);
  assert.equal(userLibrary.listUserTemplates()[0].name, 'Szafa z eksportu');
  // import tego samego pliku scala i nadaje nowe id
  const imp2 = userLibrary.importUserLibrary(json);
  assert.equal(imp2.ok, true);
  assert.equal(imp2.imported, 1);
  assert.equal(imp2.total, 2);
  const ids = userLibrary.listUserTemplates().map((x) => x.id);
  assert.equal(new Set(ids).size, 2);
  // replace podmienia bibliotekę
  const imp3 = userLibrary.importUserLibrary(json, { replace: true });
  assert.equal(imp3.total, 1);
  // import z tablicy obiektów
  const impArr = userLibrary.importUserLibrary(JSON.stringify([saved]));
  assert.equal(impArr.ok, true);
  // błędne dane
  assert.equal(userLibrary.importUserLibrary('{nie json').ok, false);
  assert.equal(userLibrary.importUserLibrary('{}').ok, false);
  const bad = userLibrary.importUserLibrary(JSON.stringify({ items: [{ name: 'bez elementów' }, saved] }));
  assert.equal(bad.ok, true);
  assert.equal(bad.imported, 1);
  assert.equal(bad.skipped, 1);
  // zaimportowany szablon da się wstawić
  resetStore(store);
  const item = userLibrary.listUserTemplates()[0];
  const ins = userLibrary.insertUserTemplate(item.id);
  assert.ok(ins && ins.groups.length >= 1);
  assert.ok(store.state.elements.length > 0);
});

test('user-library: i18n PL/EN i odporność na uszkodzone localStorage', () => {
  resetStorage();
  i18n.setLang('pl');
  const pl = i18n.t('tpl.cat.user');
  assert.ok(pl.length > 0);
  i18n.setLang('en');
  const en = i18n.t('tpl.cat.user');
  assert.notEqual(pl, en);
  for (const k of ['userlib.save', 'userlib.export', 'userlib.import', 'userlib.saved', 'userlib.noSel', 'userlib.imported', 'userlib.importErr']) {
    assert.notEqual(i18n.t(k), k, 'brak tlumaczenia ' + k);
  }
  i18n.setLang('pl');
  localStorage.setItem(userLibrary.STORAGE_KEY, 'nie-json');
  assert.deepEqual(userLibrary.listUserTemplates(), []);
  localStorage.setItem(userLibrary.STORAGE_KEY, JSON.stringify([{ name: 'zly' }, null, 42]));
  assert.deepEqual(userLibrary.listUserTemplates(), []);
});
