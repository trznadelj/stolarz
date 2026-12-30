// S145: lewy panel zależny od trybu pracy (Rzut / Mebel / Pokój / Prezentacja)
// S406: tryb Mebel po zaznaczeniu izoluje mebel (cała grupa / luźne elementy) — bez kadrowania kamery.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';
import * as mp from '../../public/js/mode-panels.js';
import { readAppSrc } from './app-src.mjs';

const INDEX_SRC = readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8');
const APP_SRC = readAppSrc();
const SCENE_SRC = readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const AR_SRC = readFileSync(new URL('../../public/js/ar.js', import.meta.url), 'utf8');
const I18N_SRC = readFileSync(new URL('../../public/js/i18n.js', import.meta.url), 'utf8');
const MODE_PANELS_SRC = readFileSync(new URL('../../public/js/mode-panels.js', import.meta.url), 'utf8');

test('S145/S667/S677: każdy tryb ma własny zestaw sekcji lewego panelu', () => {
  const all = ['sec-templates', 'sec-elements', 'sec-hardware', 'sec-room', 'sec-sun', 'sec-lamps', 'sec-shots', 'sec-materials'];
  assert.deepEqual(mp.visibleSections('construction'), ['sec-elements', 'sec-hardware'], 'Mebel: tylko Elementy mebla, Okucia, Materiały (+ Szablony)');
  assert.deepEqual(mp.visibleSections('plan'), ['sec-room', 'sec-shots'], 'Rzut: Pomieszczenie (W×H×G, Ściany, Otwory, Wygląd) + Ujęcia');
  assert.deepEqual(mp.visibleSections('furniture'), all, 'Pokój: wszystkie sekcje');
  assert.deepEqual(mp.visibleSections('presentation'), ['sec-sun', 'sec-lamps', 'sec-shots'], 'Prezentacja: Światło/Ujęcia');
  for (const id of ['sec-room', 'sec-sun', 'sec-lamps', 'sec-shots']) assert.equal(mp.sectionVisible('construction', id), false, 'Mebel ukrywa ' + id);
  for (const id of ['sec-elements', 'sec-hardware']) assert.equal(mp.sectionVisible('construction', id), true, 'Mebel pokazuje ' + id);
  assert.equal(mp.sectionVisible('construction', 'sec-materials'), false, 'S690: Materiały usunięte z Mebla');
  assert.equal(mp.sectionVisible('plan', 'sec-room'), true, 'Rzut: Pomieszczenie widoczne');
  assert.equal(mp.sectionVisible('presentation', 'sec-lamps'), true, 'Prezentacja: Lampki widoczne');
  for (const mode of ['plan', 'construction', 'furniture', 'presentation']) assert.ok(!mp.visibleSections(mode).includes('sec-controls'), mode + ': Sterowanie w Pomocy (S649)');
});

test('S145: wszystkie sekcje istnieją w index.html, a profile mogą nadpisać listę', () => {
  for (const id of mp.PANEL_SECTIONS) assert.ok(INDEX_SRC.includes('id="' + id + '"'), 'index.html ma #' + id);
  for (const mode of ['plan', 'construction', 'furniture', 'presentation']) {
    assert.ok(mp.MODE_SECTIONS[mode], 'jest konfiguracja dla ' + mode);
    for (const id of mp.MODE_SECTIONS[mode]) assert.ok(mp.PANEL_SECTIONS.includes(id), mode + ' -> ' + id + ' w PANEL_SECTIONS');
  }
  const prof = { sections: { presentation: ['sec-templates', 'sec-materials'] } };
  assert.deepEqual(mp.visibleSections('presentation', prof), ['sec-templates', 'sec-materials']);
  assert.equal(mp.sectionVisible('presentation', 'sec-lamps', prof), false);
});

test('S342/S406: mebelVisibleIds — pełna lista elementów (kompatybilność)', () => {
  const els = [{ id: 'a' }, { id: 'b' }, { id: 'c', groupId: 'g1' }, { id: 'd', groupId: 'g1' }, { id: 'e', groupId: 'g2' }];
  assert.deepEqual(mp.mebelVisibleIds(els), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(mp.mebelVisibleIds([]), []);
  assert.deepEqual(mp.mebelVisibleIds(null), []);
});

test('S406: mebelIsolationIds — grupa = cały mebel, luźne płyty razem, inne grupy poza listą', () => {
  const els = [{ id: 'a' }, { id: 'b' }, { id: 'c', groupId: 'g1' }, { id: 'd', groupId: 'g1' }, { id: 'e', groupId: 'g2' }, { id: 'f', groupId: 'g2' }];
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: null, multiSelect: [], pickedGroup: false }, els), [], 'brak zaznaczenia → [] (wszystko widoczne)');
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'a', multiSelect: [], pickedGroup: false }, els).sort(), ['a', 'b'].sort(), 'luźny element → wszystkie luźne');
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'c', multiSelect: [], pickedGroup: true }, els).sort(), ['c', 'd'].sort(), 'element grupy → cała grupa');
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'a', multiSelect: ['a', 'e'], pickedGroup: true }, els).sort(), ['a', 'b', 'e', 'f'].sort(), 'multiSelect → suma (luźne + grupy)');
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'e', multiSelect: [], pickedGroup: false }, els).sort(), ['e', 'f'].sort(), 'pickedGroup nie zmienia: grupa zawsze w całości');
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'nie-ma', multiSelect: [], pickedGroup: false }, els), [], 'nieznany id → []');
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: null, multiSelect: [], pickedGroup: false }, []), []);
});

function makeHarness(initialSel) {
  const calls = { isolate: [], opts: [], frame: [], clear: 0, camSet: [], camGet: 0 };
  const cam = { pos: [100, 200, 300], target: [0, 0, 0] };
  const scene = {
    isolateElements(ids, opts) { calls.isolate.push(ids.slice()); calls.opts.push(opts || null); },
    clearIsolation() { calls.clear++; },
    frameElements(ids) { calls.frame.push(ids.slice()); },
    getCamState() { calls.camGet++; return cam; },
    setCamState(st) { calls.camSet.push(st); }
  };
  const els = [{ id: 'a' }, { id: 'b' }, { id: 'c', groupId: 'g1' }, { id: 'd', groupId: 'g1' }, { id: 'e', groupId: 'g2' }, { id: 'f', groupId: 'g2' }];
  const state = { sel: initialSel, mode: 'construction', hints: 0 };
  const view = mp.createMebelView({
    scene,
    getSelection: () => state.sel,
    getElements: () => els,
    getMode: () => state.mode,
    onNoSelection: () => { state.hints++; }
  });
  return { calls, cam, state, view, els };
}

test('S406: Mebel z zaznaczeniem — izoluje mebel (helpers:false), bez kadrowania i kamery', () => {
  const h = makeHarness({ selectedId: 'a', multiSelect: [], pickedGroup: false });
  const res = h.view.enterMode();
  assert.equal(res.ok, true);
  assert.equal(res.isolated, true);
  assert.deepEqual(res.visibleIds.slice().sort(), ['a', 'b'].sort(), 'luźna płyta → wszystkie luźne płyty');
  assert.equal(h.calls.isolate.length, 1);
  assert.deepEqual(h.calls.opts[0], { helpers: false }, 'Mebel nie ukrywa pomocników (handles/dims/axes/grid)');
  assert.equal(h.calls.frame.length, 0, 'brak frameElements');
  assert.equal(h.calls.camGet, 0, 'kamera nietknięta');
  assert.equal(h.calls.camSet.length, 0);
  assert.equal(h.view.isActive(), true);
  assert.deepEqual(h.view.activeIds().sort(), ['a', 'b'].sort(), 'zapamiętane aktywne ids');
  // zmiana zaznaczenia na grupę → re-izoluje grupę (bez clear)
  h.state.sel = { selectedId: 'e', multiSelect: [], pickedGroup: true };
  const sync = h.view.syncSelection();
  assert.equal(sync.isolated, true);
  assert.deepEqual(sync.visibleIds.slice().sort(), ['e', 'f'].sort());
  assert.equal(h.calls.isolate.length, 2);
  assert.deepEqual(h.calls.opts[1], { helpers: false });
  assert.equal(h.calls.clear, 0, 'zmiana zaznaczenia nie clear-uje — scene podmienia izolację');
  assert.equal(h.calls.frame.length, 0);
});

test('S406: Mebel bez zaznaczenia — zdejmuje izolację (clearIsolation), bez podpowiedzi', () => {
  const h = makeHarness({ selectedId: null, multiSelect: [], pickedGroup: false });
  const res = h.view.enterMode();
  assert.equal(res.ok, true);
  assert.equal(res.isolated, false);
  assert.equal(h.calls.isolate.length, 0);
  assert.equal(h.calls.clear, 1, 'brak zaznaczenia → clearIsolation (pokój wraca)');
  assert.equal(h.view.isActive(), false);
  assert.equal(h.calls.frame.length, 0);
  // po zaznaczeniu i odznaczeniu (Esc → syncSelection z pustą selekcją) izolacja zdjęta
  h.state.sel = { selectedId: 'c', multiSelect: [], pickedGroup: true };
  assert.equal(h.view.syncSelection().isolated, true);
  h.state.sel = { selectedId: null, multiSelect: [], pickedGroup: false };
  const r2 = h.view.syncSelection();
  assert.equal(r2.isolated, false);
  assert.equal(h.calls.clear, 2);
  assert.equal(h.view.isActive(), false);
});

test('S406: Mebel — leaveMode czyści izolację; reapply po AR/VR RE-izoluje (nie czyści)', () => {
  const h = makeHarness({ selectedId: 'c', multiSelect: [], pickedGroup: true });
  h.view.enterMode();
  assert.equal(h.view.leaveMode(), true);
  assert.equal(h.view.leaveMode(), false, 'drugie wyjście nic nie robi');
  assert.equal(h.calls.clear, 1, 'leaveMode zdejmuje izolację');
  assert.equal(h.calls.frame.length, 0);
  assert.equal(h.calls.camSet.length, 0, 'kamera zostaje tam, gdzie użytkownik ją ustawił');
  // reapply: z zaznaczeniem → ponownie izoluje (izolacja po buildScene/AR-VR)
  h.state.sel = { selectedId: 'e', multiSelect: [], pickedGroup: true };
  h.view.enterMode();
  const isoBefore = h.calls.isolate.length, clearBefore = h.calls.clear;
  assert.equal(h.view.reapply(), true);
  assert.equal(h.calls.isolate.length, isoBefore + 1, 'reapply re-izoluje ten sam mebel');
  assert.deepEqual(h.calls.isolate[h.calls.isolate.length - 1].slice().sort(), ['e', 'f'].sort());
  assert.equal(h.calls.clear, clearBefore, 'reapply nie czyści izolacji');
  h.state.mode = 'furniture';
  assert.equal(h.view.reapply(), false, 'poza Meblem reapply nie działa');
  assert.equal(h.calls.isolate.length, isoBefore + 1);
});

test('S406: Pokój/Prezentacja/Rzut bez zmian — kontroler Mebla nic tam nie robi', () => {
  for (const mode of ['furniture', 'presentation', 'plan']) {
    const h = makeHarness({ selectedId: 'a', multiSelect: [], pickedGroup: false });
    h.state.mode = mode;
    assert.equal(h.view.syncSelection().reason, 'not-mebel', mode + ': syncSelection nieaktywne');
    assert.equal(h.view.enterMode().reason, 'not-mebel', mode + ': enterMode nieaktywne');
    assert.equal(h.view.isActive(), false, mode + ': brak izolacji');
    assert.equal(h.calls.isolate.length, 0);
    assert.equal(h.calls.frame.length, 0);
    assert.equal(h.calls.clear, 0, mode + ': nie dotyka widoczności sceny');
  }
});

test('S406: integracja — app.js getSelection, Mebel z helpers:false, pokój ukryty w izolacji, AR izoluje', () => {
  assert.ok(/modePanels\.createMebelView\(/.test(APP_SRC), 'app.js używa createMebelView');
  assert.ok(APP_SRC.includes('getSelection: () => ({ selectedId: store.selectedId, multiSelect: store.multiSelect, pickedGroup: store.pickedGroup })'), 'app.js przekazuje getSelection');
  assert.ok(/mebelView\.enterMode\(\)/.test(APP_SRC));
  assert.ok(/mebelView\.leaveMode\(\)/.test(APP_SRC));
  assert.ok(/mebelView\.syncSelection\(\)/.test(APP_SRC));
  assert.ok(/mebelView\.reapply\(\)/.test(APP_SRC));
  assert.ok(!/createMebelIsolation|mebelIsolation/.test(APP_SRC), 'app.js nie używa starej izolacji Mebla');
  assert.ok(MODE_PANELS_SRC.includes('isolateElements(ids, { helpers: false })'), 'Mebel izoluje z { helpers: false }');
  assert.ok(!/frameElements\s*\(/.test(MODE_PANELS_SRC), 'kontroler Mebla nie kadruje');
  assert.ok(/isolateElements\(plan\.ids\)/.test(AR_SRC), 'AR montaż nadal używa isolateElements');
  assert.ok(/reapplyIsolation\(\);/.test(SCENE_SRC), 'buildScene odtwarza izolację');
  assert.ok(SCENE_SRC.includes('if (isolationIds && isolationIds.length) { if (roomSketch) roomSketch.visible = false; if (roomGroup) roomGroup.visible = false; return; }'), 'updateRoomVisibility nie przywraca pokoju w izolacji');
  assert.ok(!I18N_SRC.includes("'mebel.isolateHint'"), 'usunięty nieaktualny komunikat o izolowaniu');
  // Esc nadal odznacza element w Meblu i zdejmuje izolację
  const i = APP_SRC.indexOf("if (store.tool === 'measure' || store.tool === 'pencil')");
  const esc = APP_SRC.slice(i - 120, i + 1200);
  assert.match(esc, /store\.workMode === 'construction'[\s\S]*?store\.setSelectedId\(null\)/);
  assert.match(esc, /mebelView\.leaveMode\(\)/);
});
