// S603: tryb „fronty bez uchwytów” — jeden przełącznik w projekcie (handlesDisabled/noHandles), globalnie.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as handles from '../../public/js/handles.js';
import * as bom from '../../public/js/bom.js';
import * as drilling from '../../public/js/drilling.js';
import * as i18n from '../../public/js/i18n.js';
import * as templates from '../../public/js/templates.js';
import { makeHandleGroup, addHandleTo } from '../../public/js/scene-handles.js';
import { normalizeProject, KNOWN_FIELDS } from '../../public/js/project-schema.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const handleRows = (b) => (b.handles || []);
const fitHandles = (t) => (t.fitItems || []).filter((x) => x.key === 'handle');
const drillHandles = (dm, id) => (dm[id].whole || []).filter((h) => h.type === 'handle');

function projectWithTemplate() {
  resetStore(store);
  const tpl = templates.getTemplate('szafka');
  const els = templates.generateFor('szafka', Object.assign({}, tpl.defaults, { materialId: 'm-white18' }));
  els.forEach((e) => { e.groupId = 'g1'; });
  // jawnie nadpisany uchwyt (knob) — S603 ma go również ukryć
  const ov = store.newDoor({ name: 'Drzwi z gałką', width: 500, height: 720, hingeCount: 2, hingeSide: 'left', handle: true, handleModel: 'knob-black', handleOverride: true });
  store.state.elements = els.concat([ov]);
  store.state.groups = [{ id: 'g1', name: 'Szafka', memberIds: els.map((e) => e.id) }, { id: 'g2', name: 'Dodatkowe', memberIds: [ov.id] }];
  return { els, ov };
}

test('S603: noHandles nadpisuje także jawne uchwyty elementu (inaczej niż tryb none z S387)', () => {
  const el = { type: 'door', handle: true, handleModel: 'knob-black', handleOverride: true };
  assert.equal(handles.resolveHandleModel(el, 'none'), 'knob-black', 'S387: tryb none ustępuje nadpisaniu elementu');
  assert.equal(handles.resolveHandleModel(el, handles.NO_HANDLES_MODE), 'none', 'S603: noHandles ukrywa nawet nadpisany uchwyt');
  assert.equal(handles.handleSpecFor(el, handles.NO_HANDLES_MODE).type, 'none');
  assert.equal(handles.handleEntryFor(el, handles.NO_HANDLES_MODE).id, 'none');
  assert.equal(handles.handleEntryFor({ type: 'door', handleModel: 'gola' }, handles.NO_HANDLES_MODE).id, 'none');
});

test('S603: szablon z uchwytami — po włączeniu 0 uchwytów w 3D/BOM/wycenie/wiertłach, po wyłączeniu wracają', () => {
  projectWithTemplate();
  // stan wyjściowy: uchwyty są
  const base = bom.computeBOM();
  assert.ok(handleRows(base).length > 0, 'auto: szablon ma uchwyty w BOM');
  const baseT = bom.pricingTotals();
  assert.ok(fitHandles(baseT).length > 0, 'auto: uchwyty w wycenie');
  const baseHandlesTotal = fitHandles(baseT).reduce((s, x) => s + (x.qty || 0), 0);
  const dr0 = store.state.elements.find((e) => e.type === 'door');
  assert.ok(makeHandleGroup(dr0, false, 400, store.getEffectiveHandleMode()).children.length > 0, 'auto: 3D ma geometrię uchwytu');
  const dm0 = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups, handleMode: store.getEffectiveHandleMode() });
  assert.ok(drillHandles(dm0, store.state.elements[store.state.elements.length - 1].id).length > 0, 'auto: otwory pod gałkę nadpisaną');

  // włącz tryb frontów bez uchwytów
  store.pushUndo('test');
  store.setNoHandles(true);
  assert.equal(store.getNoHandles(), true);
  assert.equal(store.getEffectiveHandleMode(), handles.NO_HANDLES_MODE);

  const b = bom.computeBOM();
  assert.equal(handleRows(b).length, 0, 'BOM: 0 uchwytów');
  assert.equal(handleRows(b).reduce((s, x) => s + (x.qty || 0), 0), 0, 'BOM: 0 sztuk uchwytów');
  const t = bom.pricingTotals();
  assert.equal(fitHandles(t).length, 0, 'wycena: 0 pozycji uchwytów');
  assert.ok(t.total < baseT.total || t.total === baseT.total, 'wycena bez uchwytów nie rośnie');
  const allEls = store.state.elements;
  for (const e of allEls.filter((x) => x.type === 'door' || x.type === 'drawer')) {
    const g = makeHandleGroup(e, e.type === 'drawer', 400, store.getEffectiveHandleMode());
    assert.equal(g.children.length, 0, '3D: brak geometrii uchwytu dla ' + (e.name || e.id));
    if (e.handle !== false) {
      let added = 0;
      const parent = { children: { push: (x) => { added += x && x.children ? x.children.length : 0; } }, add: function (x) { this.children.push(x); } };
      addHandleTo(parent, e, e.type === 'drawer', 400, 0, 0, 10, store.getEffectiveHandleMode());
      assert.equal(added, 0, '3D addHandleTo: nic nie dodano dla ' + (e.name || e.id));
    }
  }
  const dm = drilling.computeDrilling(allEls, null, { groups: store.state.groups, handleMode: store.getEffectiveHandleMode() });
  for (const e of allEls.filter((x) => x.type === 'door' || x.type === 'drawer')) assert.equal(drillHandles(dm, e.id).length, 0, 'wiertła: brak otworów pod uchwyt');

  // dane elementów nietknięte
  const ov = allEls[allEls.length - 1];
  assert.equal(ov.handleModel, 'knob-black');
  assert.equal(ov.handle, true);

  // wyłącz — uchwyty wracają
  store.setNoHandles(false);
  const b2 = bom.computeBOM();
  assert.deepEqual(Object.fromEntries(handleRows(b2)), Object.fromEntries(handleRows(base)), 'BOM wraca do stanu wyjściowego');
  const t2 = bom.pricingTotals();
  assert.equal(fitHandles(t2).reduce((s, x) => s + (x.qty || 0), 0), baseHandlesTotal, 'wycena wraca');
  assert.ok(makeHandleGroup(dr0, false, 400, store.getEffectiveHandleMode()).children.length > 0, '3D: uchwyt wraca');
});

test('S603: zapis/wczyt, sanezowanie, undo/redo i ?share (normalizeProject)', () => {
  projectWithTemplate();
  assert.ok(KNOWN_FIELDS.includes('noHandles'), 'noHandles w allowliście schematu');
  store.pushUndo('test');
  store.setNoHandles(true);
  assert.equal(store.getNoHandles(), true);

  // undo/redo przywraca przełącznik
  store.undo();
  assert.equal(store.getNoHandles(), false, 'undo wyłącza');
  store.redo();
  assert.equal(store.getNoHandles(), true, 'redo włącza');

  // zapis i wczytanie projektu
  const saved = store.serializeProject();
  assert.equal(saved.noHandles, true, 'zapis zawiera noHandles');
  const json = JSON.stringify(saved);
  resetStore(store);
  assert.equal(store.getNoHandles(), false, 'nowy projekt: wyłączone');
  store.applyProjectData(JSON.parse(json));
  assert.equal(store.getNoHandles(), true, 'wczytany projekt włącza tryb');
  assert.equal(store.getEffectiveHandleMode(), handles.NO_HANDLES_MODE);

  // sanezowanie: tylko jawne true; śmieci → false; stary projekt bez pola → false
  assert.equal(normalizeProject({ noHandles: 'yes' }).noHandles, false, 'string nie włącza');
  assert.equal(normalizeProject({ noHandles: 1 }).noHandles, false, 'liczba nie włącza');
  assert.equal(normalizeProject({ noHandles: true }).noHandles, true, 'jawne true włącza');
  assert.equal(normalizeProject({ name: 'Stary' }).noHandles, false, 'brak pola → false');
  const shareLike = normalizeProject(JSON.parse(json));
  assert.equal(shareLike.noHandles, true, '?share: ten sam schemat normalizacji zachowuje tryb');
  resetStore(store);
  store.applyProjectData(normalizeProject({ name: 'Bez pola', elements: [store.newDoor({ name: 'D' })] }));
  assert.equal(store.getNoHandles(), false);
});

test('S603: i18n PL/EN + UI (desktop Wygląd i telefon Więcej) + bez zmian w sw.js', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['handle.noAll.label', 'handle.noAll.hint', 'handle.noAll.undo']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
  const html = read('public/index.html');
  assert.ok(html.includes('id="project-no-handles"'), 'checkbox w panelu Wygląd (desktop)');
  assert.ok(html.includes('data-i18n="handle.noAll.label"'), 'etykieta i18n');
  assert.ok(html.includes('id="mm-no-handles"'), 'przycisk w arkuszu Więcej (telefon)');
  const app = readAppSrc();
  assert.ok(app.includes("$('project-no-handles')") && app.includes('store.setNoHandles'), 'app.js: obsługa przełącznika');
  assert.ok(app.includes("$('mm-no-handles')"), 'app.js: obsługa przycisku na telefonie');
  const st = read('public/js/store.js');
  assert.ok(st.includes('export function getNoHandles') && st.includes('export function setNoHandles') && st.includes('getEffectiveHandleMode'), 'store.js: API trybu');
  const schema = read('public/js/project-schema.js');
  assert.ok(schema.includes("'noHandles'") && schema.includes('out.noHandles = raw.noHandles === true'), 'project-schema.js: sanezowanie');
  const scene = read('public/js/scene.js');
  assert.ok(scene.includes('getEffectiveHandleMode'), 'scene.js: tryb przy rysowaniu uchwytów');
});
