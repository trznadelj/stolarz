import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import * as moduleLibrary from '../../public/js/module-library.js';

const REQUIRED_IDS = [
  'szafa-2d-800', 'szafa-3d-1200', 'szafka-nocna', 'komoda-1000',
  'slupek-kuchenny-600', 'szafka-wiszaca-600', 'szafka-pod-zlew-800',
  'garderoba-narozna', 'garderoba-otwarta-2400'
];

test('module library: kategorie, unikalne id i tlumaczenia PL/EN', () => {
  assert.deepEqual(moduleLibrary.LIBRARY_CATEGORIES.map((c) => c.key), ['wardrobes', 'kitchen', 'walkin']);
  const ids = moduleLibrary.MODULE_LIBRARY.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length, 'duplikaty id modułów');
  for (const id of REQUIRED_IDS) assert.ok(ids.includes(id), 'brak modułu ' + id);

  const parity = i18n.checkI18nParity();
  assert.equal(parity.ok, true, 'i18n parity: pl=' + parity.missingInPl.join(',') + ' en=' + parity.missingInEn.join(','));
  const catKeys = new Set(moduleLibrary.LIBRARY_CATEGORIES.map((c) => c.key));
  for (const cat of moduleLibrary.LIBRARY_CATEGORIES) {
    assert.ok(moduleLibrary.libraryModulesFor(cat.key).length > 0, 'pusta kategoria ' + cat.key);
    assert.notEqual(i18n.t('lib.cat.' + cat.key), 'lib.cat.' + cat.key);
    assert.ok(moduleLibrary.libraryCategoryLabel(cat).length > 0);
  }
  for (const item of moduleLibrary.MODULE_LIBRARY) {
    assert.ok(catKeys.has(item.category), item.id + ': nieznana kategoria ' + item.category);
    assert.ok(item.labelKey && i18n.t(item.labelKey) !== item.labelKey, item.id + ': brak tłumaczenia labelKey');
    assert.ok(item.specKey && i18n.t(item.specKey) !== item.specKey, item.id + ': brak tłumaczenia specKey');
    assert.ok(parity.missingInPl.indexOf(item.labelKey) < 0 && parity.missingInEn.indexOf(item.labelKey) < 0);
    assert.ok(parity.missingInPl.indexOf(item.specKey) < 0 && parity.missingInEn.indexOf(item.specKey) < 0);
    const dims = moduleLibrary.libraryModuleDims(item);
    assert.ok(dims.w > 0 && dims.h > 0 && dims.d > 0, item.id + ': złe wymiary');
    assert.ok(item.icon, item.id + ': brak ikony');
  }
});

test('module library: każdy moduł używa istniejącego szablonu i generuje elementy', () => {
  resetStore(store);
  for (const item of moduleLibrary.MODULE_LIBRARY) {
    const parts = Array.isArray(item.parts) && item.parts.length
      ? item.parts
      : [{ kind: item.kind, params: moduleLibrary.resolveModuleParams(item) }];
    for (const part of parts) {
      const tpl = templates.getTemplate(part.kind);
      assert.ok(tpl, item.id + ': brak szablonu ' + part.kind);
      const params = Object.assign({}, tpl.defaults, typeof part.params === 'function' ? part.params() : (part.params || {}));
      const els = templates.generateFor(part.kind, params);
      assert.ok(Array.isArray(els) && els.length > 0, item.id + ': generator ' + part.kind + ' nic nie zwrócił');
    }
  }
  // wymiary modułów z parametrami są zgodne z kafelkiem
  for (const item of moduleLibrary.MODULE_LIBRARY) {
    if (item.parts || typeof item.params === 'function') continue;
    const dims = moduleLibrary.libraryModuleDims(item);
    assert.equal(item.params.width, dims.w, item.id + ': width');
    assert.equal(item.params.height, dims.h, item.id + ': height');
    assert.equal(item.params.depth, dims.d, item.id + ': depth');
  }
});

test('module library: wstawianie szafy 2-drzwiowej 800 jednym kliknięciem + undo', () => {
  resetStore(store);
  const res = moduleLibrary.insertLibraryModule('szafa-2d-800');
  assert.ok(res);
  assert.equal(res.groups.length, 1);
  assert.equal(store.state.groups.length, 1);
  const g = store.state.groups[0];
  assert.equal(g.assembly.kind, 'szafa');
  assert.equal(g.assembly.params.width, 800);
  assert.equal(g.assembly.params.doors, 2);
  assert.equal(g.name, i18n.t('lib.mod.szafa2d800'));
  assert.ok(store.state.elements.length > 0);
  const doors = store.state.elements.filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, 'szafa 2-drzwiowa: liczba skrzydeł');
  store.undo();
  assert.equal(store.state.groups.length, 0, 'undo cofa wstawienie modułu');
  assert.equal(moduleLibrary.insertLibraryModule('nie-ma-takiego'), null);
});

test('module library: szafa 3-drzwiowa 1200 ma 3 skrzydła', () => {
  resetStore(store);
  const res = moduleLibrary.insertLibraryModule('szafa-3d-1200');
  assert.ok(res);
  assert.equal(store.state.groups.length, 1);
  const g = store.state.groups[0];
  assert.equal(g.assembly.kind, 'mebel-generyczny');
  assert.equal(g.assembly.params.width, 1200);
  const doors = store.state.elements.filter((e) => e.type === 'door');
  assert.equal(doors.length, 3, 'szafa 3-drzwiowa: liczba skrzydeł');
});

test('module library: garderoba narożna to dwa skrzydła w L (drugie obrócone 90°)', () => {
  resetStore(store);
  const res = moduleLibrary.insertLibraryModule('garderoba-narozna');
  assert.ok(res);
  assert.equal(res.groups.length, 2);
  assert.equal(store.state.groups.length, 2);
  const [a, b] = store.state.groups;
  assert.equal(a.assembly.kind, 'garderoba');
  assert.equal(b.assembly.kind, 'garderoba');
  assert.equal(a.assembly.params.width, 1800);
  assert.equal(b.assembly.params.width, 1200);
  assert.equal(b.assembly.origin.z, 900, 'drugie skrzydło wysunięte w przód');
  const elsB = store.state.elements.filter((e) => e.groupId === b.id);
  assert.ok(elsB.length > 0);
  assert.ok(elsB.some((e) => Math.abs(Math.abs(e.transform.ry || 0) - Math.PI / 2) < 0.05), 'skrzydło B obrócone o 90°');
  const elsA = store.state.elements.filter((e) => e.groupId === a.id);
  assert.ok(elsA.some((e) => Math.abs(e.transform.ry || 0) < 0.05), 'skrzydło A bez obrotu');
});

test('module library: każdy moduł wstawia się bez błędu', () => {
  for (const item of moduleLibrary.MODULE_LIBRARY) {
    resetStore(store);
    const res = moduleLibrary.insertLibraryModule(item.id);
    assert.ok(res, item.id + ': insert zwrócił null');
    assert.equal(store.state.groups.length, res.groups.length, item.id + ': liczba grup');
    assert.ok(store.state.elements.length > 0, item.id + ': brak elementów');
    assert.equal(store.state.groups.length, Array.isArray(item.parts) ? item.parts.length : 1, item.id + ': grupy');
  }
});
