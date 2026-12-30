// S387: globalny tryb uchwytów w projekcie (auto | none | push) — logika, BOM, wycena, wiercenia, zapis, undo, i18n, UI.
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
import * as pricing from '../../public/js/pricing.js';
import { normalizeProject, KNOWN_FIELDS } from '../../public/js/project-schema.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function makeProject() {
  resetStore(store);
  const d1 = store.newDoor({ name: 'D1', width: 500, height: 720, hingeCount: 2, hingeSide: 'left', handle: true, handleModel: 'bar-128-black' });
  const d2 = store.newDoor({ name: 'D2', width: 500, height: 720, hingeCount: 2, hingeSide: 'left', handle: true, handleModel: 'knob-black', handleOverride: true });
  const dr = store.newDrawer({ name: 'Sz1', width: 500, height: 150, depth: 450, handle: true, handleModel: 'bar-128-black' });
  store.state.elements = [d1, d2, dr];
  return { d1, d2, dr };
}
const handleRows = (b) => (b.handles || []);
const fitHandles = (t) => (t.fitItems || []).filter((x) => x.key === 'handle');
const drillHandles = (dm, id) => (dm[id].whole || []).filter((h) => h.type === 'handle');

test('S387: normalizeHandleMode / elementHandleOverride / resolveHandleModel', () => {
  assert.deepEqual(handles.HANDLE_MODES, ['auto', 'none', 'push']);
  assert.equal(handles.normalizeHandleMode(), 'auto');
  assert.equal(handles.normalizeHandleMode('auto'), 'auto');
  assert.equal(handles.normalizeHandleMode('none'), 'none');
  assert.equal(handles.normalizeHandleMode('push'), 'push');
  assert.equal(handles.normalizeHandleMode('cokolwiek'), 'auto');

  const el = store.newDoor({ width: 500, height: 720, handle: true, handleModel: 'bar-128-black' });
  assert.equal(handles.elementHandleOverride(el), false, 'domyślny uchwyt nie jest nadpisaniem');
  assert.equal(handles.resolveHandleModel(el, 'auto'), 'bar-128-black');
  assert.equal(handles.resolveHandleModel(el, 'none'), 'none');
  assert.equal(handles.resolveHandleModel(el, 'push'), 'push');
  assert.equal(handles.resolveHandleModel(el, 'bzu'), 'bar-128-black', 'nieznany tryb = auto');

  // Nadpisanie w elemencie ma pierwszeństwo nad trybem projektu.
  const ov = { ...el, handleModel: 'knob-black', handleOverride: true };
  assert.equal(handles.elementHandleOverride(ov), true);
  assert.equal(handles.resolveHandleModel(ov, 'none'), 'knob-black');
  assert.equal(handles.resolveHandleModel(ov, 'push'), 'knob-black');
  assert.equal(handles.resolveHandleModel({ ...el, handle: false, handleOverride: true }, 'push'), 'none');
  assert.equal(handles.resolveHandleModel({ ...el, handleModel: 'bar-128-black', handleOverride: true }, 'none'), 'bar-128-black', 'jawny wybór domyślnego uchwytu też nadpisuje');
  // Starsze projekty bez handleOverride: jawny typ/gola/inny model = nadpisanie.
  assert.equal(handles.elementHandleOverride({ ...el, handleModel: 'gola' }), true);
  assert.equal(handles.resolveHandleModel({ ...el, handleModel: 'gola' }, 'none'), 'gola');
  assert.equal(handles.elementHandleOverride({ ...el, handleType: 'bar' }), true);
});

test('S387: handleSpecFor / handleEntryFor z trybem projektu (auto/none/push + override)', () => {
  const el = { type: 'door', handle: true, handleModel: 'bar-128-black' };
  assert.equal(handles.handleSpecFor(el).type, 'bar', 'bez trybu = auto (zgodnie z dotychczasowym API)');
  assert.equal(handles.handleSpecFor(el, 'auto').id, 'bar-128-black');
  const none = handles.handleSpecFor(el, 'none');
  assert.equal(none.type, 'none');
  assert.equal(handles.handleEntryFor(el, 'none').id, 'none');
  const push = handles.handleSpecFor(el, 'push');
  assert.equal(push.type, 'push');
  assert.equal(handles.handleEntryFor(el, 'push').id, 'push');
  const ov = { type: 'door', handle: true, handleModel: 'knob-black', handleOverride: true };
  assert.equal(handles.handleSpecFor(ov, 'none').type, 'knob');
  assert.equal(handles.handleEntryFor(ov, 'none').id, 'knob-black');
  assert.equal(handles.handleEntryFor(ov, 'push').id, 'knob-black');
  // Stary element z handleModel 'none' / handle:false.
  assert.equal(handles.handleEntryFor({ type: 'door', handle: false }, 'push').id, 'none');
});

test('S387: BOM i wycena — auto/push/none oraz nadpisanie w elemencie', () => {
  makeProject();
  // auto: 2x bar-128-black (drzwi D1 + szuflada) + 1x knob-black (D2 nadpisane)
  let b = bom.computeBOM();
  assert.deepEqual(Object.fromEntries(handleRows(b)), { 'bar-128-black': 2, 'knob-black': 1 });
  let t = bom.pricingTotals();
  assert.equal(fitHandles(t).length, 2, 'auto: 2 pozycje uchwytów w wycenie');
  assert.ok(fitHandles(t).some((x) => x.qty === 2));

  // none: domyślne znikają (0), nadpisane w elemencie zostaje
  store.setHandleMode('none');
  assert.equal(store.getHandleMode(), 'none');
  b = bom.computeBOM();
  assert.deepEqual(Object.fromEntries(handleRows(b)), { 'knob-black': 1 });
  t = bom.pricingTotals();
  const fhNone = fitHandles(t);
  assert.equal(fhNone.length, 1);
  assert.equal(fhNone[0].qty, 1);
  // dane elementu bez zmian (ukrycie tylko w rozstrzygnięciu)
  assert.equal(store.state.elements[0].handleModel, 'bar-128-black');
  assert.equal(store.state.elements[0].handle, true);

  // push: domyślne → push (tip-on), nadpisane zostaje
  store.setHandleMode('push');
  b = bom.computeBOM();
  const rows = Object.fromEntries(handleRows(b));
  assert.equal(rows.push, 2);
  assert.equal(rows['knob-black'], 1);
  assert.equal(rows['bar-128-black'], undefined);
  t = bom.pricingTotals();
  const pushFit = fitHandles(t).find((x) => /push|tip-on/i.test(x.name));
  assert.ok(pushFit, 'push w wycenie');
  assert.equal(pushFit.qty, 2);
  assert.equal(pushFit.unitPrice, pricing.handlePrice(handles.handleById('push')));

  // none bez nadpisań → 0 uchwytów
  store.setHandleMode('none');
  store.state.elements = [store.state.elements[0]];
  b = bom.computeBOM();
  assert.equal(handleRows(b).length, 0, 'BOM: 0 uchwytów w trybie bez uchwytów');
  t = bom.pricingTotals();
  assert.equal(fitHandles(t).length, 0, 'wycena: 0 pozycji uchwytów');
});

test('S387: wiercenia pod uchwyt — tryb projektu i nadpisanie', () => {
  resetStore(store);
  const d = store.newDoor({ name: 'D', width: 500, height: 720, hingeCount: 2, hingeSide: 'left', handle: true, handleModel: 'bar-128-black' });
  let dm = drilling.computeDrilling([d], null, { groups: [], handleMode: 'auto' });
  assert.equal(drillHandles(dm, d.id).length, 2, 'auto: 2 otwory pręta');
  dm = drilling.computeDrilling([d], null, { groups: [], handleMode: 'none' });
  assert.equal(drillHandles(dm, d.id).length, 0, 'none: bez otworów');
  dm = drilling.computeDrilling([d], null, { groups: [], handleMode: 'push' });
  assert.equal(drillHandles(dm, d.id).length, 0, 'push: bez otworów');
  const ov = { ...d, handleModel: 'knob-black', handleOverride: true };
  dm = drilling.computeDrilling([ov], null, { groups: [], handleMode: 'push' });
  assert.equal(drillHandles(dm, ov.id).length, 1, 'nadpisanie gałką: 1 otwór mimo trybu push');
  dm = drilling.computeDrilling([ov], null, { groups: [], handleMode: 'none' });
  assert.equal(drillHandles(dm, ov.id).length, 1, 'nadpisanie gałką w trybie none');
});

test('S387: zapis/wczyt projektu, migracja starych projektów, undo', () => {
  assert.ok(KNOWN_FIELDS.includes('handleMode'), 'handleMode w allowliście schematu');
  makeProject();
  assert.equal(store.getHandleMode(), 'auto', 'domyślnie auto');
  store.setHandleMode('none');
  const saved = store.serializeProject();
  assert.equal(saved.handleMode, 'none');
  const json = JSON.stringify(saved);
  resetStore(store);
  assert.equal(store.getHandleMode(), 'auto');
  store.applyProjectData(JSON.parse(json));
  assert.equal(store.getHandleMode(), 'none');

  const old = normalizeProject({ name: 'Stary projekt', elements: [] });
  assert.equal(old.handleMode, 'auto', 'stary projekt bez pola → auto');
  assert.equal(normalizeProject({ handleMode: 'xyz' }).handleMode, 'auto', 'nieznana wartość → auto');
  assert.equal(normalizeProject({ handleMode: 'push' }).handleMode, 'push');
  // wczytanie projektu bez pola nie psuje projektu
  resetStore(store);
  store.applyProjectData({ name: 'Bez pola', elements: [store.newDoor({ name: 'D' })] });
  assert.equal(store.getHandleMode(), 'auto');

  // undo/redo object-level
  resetStore(store);
  store.pushUndo('test');
  store.setHandleMode('push');
  assert.equal(store.getHandleMode(), 'push');
  store.undo();
  assert.equal(store.getHandleMode(), 'auto', 'undo wraca tryb');
  store.redo();
  assert.equal(store.getHandleMode(), 'push', 'redo wraca tryb');
});

test('S387: i18n PL/EN (paritet) + UI (index.html, app.js, props.js, scene.js)', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'i18n parity: ' + JSON.stringify(par));
  for (const k of ['handle.mode.label', 'handle.mode.auto', 'handle.mode.none', 'handle.mode.push', 'handle.mode.hint', 'handle.mode.activeHint', 'handle.mode.undo']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'pl').length > 0, 'PL: ' + k);
    assert.ok(i18n.tIn(k, 'en') !== k && i18n.tIn(k, 'en').length > 0, 'EN: ' + k);
  }
  assert.equal(i18n.tIn('handle.mode.none', 'pl'), 'Bez uchwytów');
  assert.equal(i18n.tIn('handle.mode.none', 'en'), 'No handles');
  assert.equal(i18n.tIn('handle.mode.label', 'pl'), 'Uchwyty (cały projekt)');

  const html = read('public/index.html');
  assert.ok(html.includes('id="project-handle-mode"'), 'select trybu w sekcji Wygląd');
  assert.ok(/value="auto"[^>]*data-i18n="handle\.mode\.auto"/.test(html));
  assert.ok(html.includes('value="none"') && html.includes('value="push"'));
  assert.ok(html.includes('data-i18n="handle.mode.hint"'));

  const app = readAppSrc();
  assert.ok(app.includes('syncHandleModeUI'), 'app.js: syncHandleModeUI');
  assert.ok(app.includes('store.setHandleMode'), 'app.js: setHandleMode');
  assert.ok(app.includes('project-handle-mode'), 'app.js: bindowanie selecta');
  const props = read('public/js/props.js');
  assert.ok(props.includes('handleOverride = true'), 'props.js: nadpisywanie w elemencie');
  assert.ok(props.includes('handle.mode.activeHint'), 'props.js: podpowiedź trybu projektu');
  const scene = read('public/js/scene.js');
  assert.ok(scene.includes('store.state && store.state.handleMode'), 'scene.js: tryb przy rysowaniu uchwytów');
  const sh = read('public/js/scene-handles.js');
  assert.ok(sh.includes('handleSpecFor(el, projectMode)'), 'scene-handles.js: projectMode');
  const schema = read('public/js/project-schema.js');
  assert.ok(schema.includes("'handleMode'") && schema.includes('out.handleMode'), 'project-schema.js: pole handleMode');
  const st = read('public/js/store.js');
  assert.ok(st.includes('export function getHandleMode') && st.includes('export function setHandleMode'), 'store.js: getter/setter');
});
