// S145: lewy panel zależny od trybu pracy (Rzut / Mebel / Pokój / Prezentacja)
// + izolacja zaznaczonego mebla w trybie Mebel (scene.isolateElements / clearIsolation).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';
import * as mp from '../../public/js/mode-panels.js';

const INDEX_SRC = readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8');
const APP_SRC = readFileSync(new URL('../../public/app.js', import.meta.url), 'utf8');
const SCENE_SRC = readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const AR_SRC = readFileSync(new URL('../../public/js/ar.js', import.meta.url), 'utf8');
const VR_SRC = readFileSync(new URL('../../public/js/vr.js', import.meta.url), 'utf8');
const I18N_SRC = readFileSync(new URL('../../public/js/i18n.js', import.meta.url), 'utf8');

test('S145: mapowanie tryb -> widoczne sekcje lewego panelu', () => {
  // S184: Rzut = tylko Pomieszczenie (szablony przeniesione do widoku z meblami)
  assert.deepEqual(mp.visibleSections('plan'), ['sec-room'], 'Rzut: tylko Pomieszczenie');
  for (const id of ['sec-lamps', 'sec-controls', 'sec-materials', 'sec-templates', 'sec-sun', 'sec-shots', 'sec-elements', 'sec-hardware']) {
    assert.equal(mp.sectionVisible('plan', id), false, 'Rzut nie pokazuje ' + id);
  }
  const mebel = mp.visibleSections('construction');
  // S192: sekcja "Dodaj" (sec-templates) tylko w Pokoju; Mebel bez Dodaj.
  for (const id of ['sec-elements', 'sec-hardware', 'sec-materials', 'sec-controls']) {
    assert.ok(mebel.includes(id), 'Mebel pokazuje ' + id);
  }
  assert.ok(!mebel.includes('sec-room'), 'Mebel ukrywa Pomieszczenie');
  assert.ok(!mebel.includes('sec-lamps'), 'Mebel ukrywa Lampki');
  assert.ok(!mebel.includes('sec-templates'), 'S192: Mebel ukrywa sekcję Dodaj');
  assert.deepEqual(mp.visibleSections('furniture'), ['sec-templates', 'sec-controls'], 'S192: Pokój ma Dodaj + Sterowanie (bez Lampki/Materiały)');
  assert.deepEqual(mp.visibleSections('presentation'), ['sec-sun', 'sec-lamps', 'sec-shots'], 'S192: Prezentacja bez sekcji Dodaj');
  for (const id of ['sec-elements', 'sec-hardware', 'sec-materials', 'sec-templates', 'sec-room', 'sec-controls']) {
    assert.equal(mp.sectionVisible('presentation', id), false, 'Prezentacja bez ' + id);
  }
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

test('S145: mebelIsolationIds — element, grupa, multiSelect, brak wyboru', () => {
  const els = [
    { id: 'a' }, { id: 'b' },
    { id: 'c', groupId: 'g1' }, { id: 'd', groupId: 'g1' }, { id: 'e', groupId: 'g2' }
  ];
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'a' }, els), ['a']);
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'c', pickedGroup: false }, els), ['c', 'd'], 'S150: pod-element izoluje cały mebel');
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'c', pickedGroup: true }, els), ['c', 'd']);
  assert.deepEqual(mp.mebelIsolationIds({ multiSelect: ['a', 'b'] }, els), ['a', 'b']);
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: null, multiSelect: [] }, els), []);
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'nie-ma' }, els), [], 'nieistniejący element nie izoluje sceny');
});

test('S150: mebelIsolationIds — cały mebel (grupa) niezależnie od pickedGroup/multiSelect', () => {
  const els = [
    { id: 'a' }, { id: 'b' },
    { id: 'c', groupId: 'g1' }, { id: 'd', groupId: 'g1' },
    { id: 'e', groupId: 'g2' }, { id: 'f', groupId: 'g2' }
  ];
  // klik w pod-element (szuflada/płyta/drzwi) z pickedGroup=false -> cała grupa
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'c', pickedGroup: false }, els), ['c', 'd']);
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'd', pickedGroup: false }, els), ['c', 'd']);
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'c', pickedGroup: true }, els), ['c', 'd']);
  // kilka grup (multiSelect) -> suma grup bez duplikatów
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'c', multiSelect: ['c', 'e'], pickedGroup: false }, els), ['c', 'd', 'e', 'f']);
  assert.deepEqual(mp.mebelIsolationIds({ multiSelect: ['c', 'd', 'e'], pickedGroup: false }, els), ['c', 'd', 'e', 'f']);
  // element bez groupId (dekoracja/pojedyncza płyta) -> pojedynczo, także w multiSelect z grupą
  assert.deepEqual(mp.mebelIsolationIds({ selectedId: 'a', pickedGroup: false }, els), ['a']);
  assert.deepEqual(mp.mebelIsolationIds({ multiSelect: ['a', 'c'], pickedGroup: false }, els), ['a', 'c', 'd']);
});

function makeHarness(initialSel) {
  const calls = { isolate: [], frame: [], clear: 0, camSet: [], camGet: 0 };
  const cam = { pos: [100, 200, 300], target: [0, 0, 0] };
  const scene = {
    isolateElements(ids) { calls.isolate.push(ids.slice()); },
    clearIsolation() { calls.clear++; },
    frameElements(ids) { calls.frame.push(ids.slice()); },
    getCamState() { calls.camGet++; return cam; },
    setCamState(st) { calls.camSet.push(st); }
  };
  const els = [{ id: 'a' }, { id: 'b' }, { id: 'c', groupId: 'g1' }, { id: 'd', groupId: 'g1' }, { id: 'e', groupId: 'g2' }, { id: 'f', groupId: 'g2' }];
  const state = { sel: initialSel, mode: 'construction', hints: 0 };
  const iso = mp.createMebelIsolation({
    scene,
    getSelection: () => state.sel,
    getElements: () => els,
    getMode: () => state.mode,
    onNoSelection: () => { state.hints++; }
  });
  return { calls, cam, state, iso };
}

test('S145: Mebel — wejście izoluje zaznaczony mebel, wyjście przywraca widoczność i kamerę', () => {
  const h = makeHarness({ selectedId: 'a', multiSelect: ['a'], pickedGroup: false });
  const res = h.iso.enterMode();
  assert.equal(res.ok, true);
  assert.deepEqual(h.calls.isolate, [['a']], 'isolateElements z ids mebla');
  assert.deepEqual(h.calls.frame, [['a']], 'kamera kadruje mebel');
  assert.equal(h.calls.camGet, 1, 'zapamiętany widok sprzed izolacji');
  assert.equal(h.iso.isActive(), true);
  assert.equal(h.iso.ids().join(','), 'a');
  // ponowne wejście z tym samym wyborem nie duplikuje pracy
  h.iso.enterMode();
  assert.equal(h.calls.isolate.length, 1);
  // wyjście z Mebla
  assert.equal(h.iso.leaveMode(), true);
  assert.equal(h.calls.clear, 1, 'clearIsolation na wyjściu');
  assert.equal(h.calls.camSet.length, 1);
  assert.equal(h.calls.camSet[0], h.cam, 'przywrócony poprzedni widok');
  assert.equal(h.iso.isActive(), false);
  assert.equal(h.iso.leaveMode(), false, 'drugie wyjście nic nie robi');
  assert.equal(h.calls.clear, 1);
});

test('S145: Mebel — grupa izoluje wszystkie elementy grupy', () => {
  const h = makeHarness({ selectedId: 'c', multiSelect: ['c'], pickedGroup: true });
  h.iso.enterMode();
  assert.deepEqual(h.calls.isolate, [['c', 'd']]);
  assert.deepEqual(h.calls.frame, [['c', 'd']]);
});

test('S150: Mebel — wejście i klik w pod-element izolują cały mebel, bez ponownego kadrowania tej samej grupy', () => {
  const h = makeHarness({ selectedId: 'c', multiSelect: ['c'], pickedGroup: false });
  h.iso.enterMode();
  assert.deepEqual(h.calls.isolate, [['c', 'd']], 'wejście z zaznaczoną szufladą izoluje cały mebel');
  assert.deepEqual(h.calls.frame, [['c', 'd']]);
  // klik w inny pod-element tej samej grupy (pickedGroup=false) -> ta sama izolacja, brak ponownego kadrowania
  h.state.sel = { selectedId: 'd', multiSelect: ['d'], pickedGroup: false };
  const same = h.iso.syncSelection();
  assert.equal(same.same, true);
  assert.deepEqual(h.calls.isolate, [['c', 'd']]);
  assert.deepEqual(h.calls.frame, [['c', 'd']]);
  assert.equal(h.calls.clear, 0);
  // inna grupa -> nowa izolacja i kadrowanie
  h.state.sel = { selectedId: 'e', multiSelect: ['e'], pickedGroup: false };
  h.iso.syncSelection();
  assert.equal(h.calls.clear, 1, 'stara izolacja zdjęta');
  assert.deepEqual(h.calls.isolate, [['c', 'd'], ['e', 'f']]);
  assert.deepEqual(h.calls.frame, [['c', 'd'], ['e', 'f']]);
});

test('S145: Mebel bez zaznaczenia — podpowiedź i brak izolacji; start aplikacji milknie', () => {
  const h = makeHarness({ selectedId: null, multiSelect: [], pickedGroup: false });
  const res = h.iso.enterMode();
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'no-selection');
  assert.equal(h.state.hints, 1, 'komunikat "zaznacz mebel..."');
  assert.equal(h.calls.isolate.length, 0);
  assert.equal(h.calls.clear, 0);
  assert.equal(h.iso.isActive(), false);
  const h2 = makeHarness({ selectedId: null, multiSelect: [], pickedGroup: false });
  h2.iso.enterMode(true);
  assert.equal(h2.state.hints, 0, 'start aplikacji bez podpowiedzi');
  assert.equal(h2.calls.isolate.length, 0);
});

test('S145: Mebel — zmiana zaznaczenia przełącza izolację, odznaczenie przywraca wszystko', () => {
  const h = makeHarness({ selectedId: 'a', multiSelect: ['a'], pickedGroup: false });
  h.iso.enterMode();
  assert.deepEqual(h.calls.isolate, [['a']]);
  h.state.sel = { selectedId: 'b', multiSelect: ['b'], pickedGroup: false };
  h.iso.syncSelection();
  assert.equal(h.calls.clear, 1, 'stara izolacja zdjęta');
  assert.deepEqual(h.calls.isolate, [['a'], ['b']]);
  assert.deepEqual(h.calls.frame, [['a'], ['b']]);
  assert.equal(h.calls.camGet, 1, 'widok sprzed wejścia do Mebla nadal zapamiętany');
  h.state.sel = { selectedId: null, multiSelect: [], pickedGroup: false };
  h.iso.syncSelection();
  assert.equal(h.calls.clear, 2, 'brak zaznaczenia -> clearIsolation');
  assert.equal(h.calls.camSet.length, 1);
  assert.equal(h.iso.isActive(), false);
  // poza trybem Mebel kontroler nic nie robi
  h.state.mode = 'furniture';
  const r = h.iso.syncSelection();
  assert.equal(r.reason, 'not-mebel');
  assert.equal(h.calls.isolate.length, 2);
});

test('S150: reapply po rebuild sceny — stary snapshot nie psuje nowych grup', () => {
  const els = [{ id: 'a' }, { id: 'c', groupId: 'g1' }, { id: 'd', groupId: 'g1' }];
  let gen = 1;
  let groups = new Map();
  let snap = null;
  const calls = { isolate: 0, clear: 0 };
  const newGroups = () => { groups = new Map(els.map((e) => [e.id, { id: e.id, gen, visible: true }])); };
  newGroups();
  const scene = {
    isolateElements(ids) {
      if (!snap) snap = Array.from(groups.values()).map((g) => ({ g, visible: g.visible }));
      const set = new Set(ids);
      groups.forEach((g, id) => { g.visible = set.has(id); });
      calls.isolate++;
    },
    clearIsolation() {
      if (!snap) return;
      snap.forEach((x) => { x.g.visible = x.visible; }); // stary snapshot nie dotyka nowych grup
      snap = null;
      calls.clear++;
    },
    frameElements() {},
    getCamState() { return { p: 1 }; },
    setCamState() {}
  };
  const iso = mp.createMebelIsolation({
    scene,
    getSelection: () => ({ selectedId: 'c', multiSelect: ['c'], pickedGroup: false }),
    getElements: () => els,
    getMode: () => 'construction'
  });
  iso.enterMode();
  assert.equal(groups.get('a').visible, false);
  gen = 2;
  newGroups(); // buildScene: nowe grupy widoczne, stary snap wskazuje usunięte grupy
  assert.equal(iso.reapply(), true);
  assert.equal(groups.get('c').visible, true);
  assert.equal(groups.get('a').visible, false, 'po rebuild izolacja nadal ukrywa resztę');
  assert.equal(calls.clear, 1, 'reapply czyści stary snapshot przed isolateElements');
  iso.leaveMode();
  assert.equal(groups.get('c').visible, true);
  assert.equal(groups.get('a').visible, true, 'wyjście przywraca nowe grupy');
});

test('S150: scene.buildScene ponownie nakłada aktywną izolację (xray, krawędzie, zmiana materiału)', () => {
  const start = SCENE_SRC.indexOf('export function* buildSceneSteps');
  const end = SCENE_SRC.indexOf('export function updateConnectionVisibility');
  const build = SCENE_SRC.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.ok(/reapplyIsolation\(\);/.test(build), 'buildScene zachowuje izolację');
  assert.ok(/let isolationIds = null;/.test(SCENE_SRC));
  assert.ok(/isolationIds = Array\.from\(set\);/.test(SCENE_SRC), 'isolateElements zapamiętuje ids');
  assert.ok(/function reapplyIsolation\(\)/.test(SCENE_SRC));
  assert.ok(/const ids = isolationIds\.filter\(\(id\) => elementGroups\.has\(id\)\);/.test(SCENE_SRC), 'stare ids odfiltrowane');
  assert.ok(/isolationSnapshot = null;\n  isolationIds = null;/.test(SCENE_SRC), 'stary snapshot zrzucony przed ponowną izolacją');
  assert.ok(/clearIsolation\(\) \{\n  isolationIds = null;/.test(SCENE_SRC), 'clearIsolation resetuje ids');
});

test('S145: Mebel — reapply po AR/VR ponownie izoluje te same elementy', () => {
  const h = makeHarness({ selectedId: 'a', multiSelect: ['a'], pickedGroup: false });
  h.iso.enterMode();
  assert.equal(h.iso.reapply(), true);
  assert.equal(h.calls.clear, 1, 'czyści ewentualny stary snapshot');
  assert.deepEqual(h.calls.isolate, [['a'], ['a']]);
  assert.deepEqual(h.calls.frame, [['a'], ['a']]);
  assert.equal(h.iso.isActive(), true);
  h.iso.leaveMode();
  assert.equal(h.calls.camSet.length, 1);
});

test('S145: integracja — app.js/scene.js/AR/VR używają wspólnej logiki bez konfliktu z AR', () => {
  assert.ok(/import \* as modePanels from '\.\/js\/mode-panels\.js'/.test(APP_SRC));
  assert.ok(/modePanels\.visibleSections\(mode, prof\)/.test(APP_SRC));
  assert.ok(/modePanels\.PANEL_SECTIONS/.test(APP_SRC));
  assert.ok(/document\.body\.dataset\.mode = mode/.test(APP_SRC));
  assert.ok(/mebelIsolation\.enterMode\(\)/.test(APP_SRC));
  assert.ok(/mebelIsolation\.leaveMode\(\)/.test(APP_SRC));
  assert.ok(/mebelIsolation\.syncSelection\(\)/.test(APP_SRC));
  assert.ok(/mebelIsolation\.reapply\(\)/.test(APP_SRC));
  assert.ok(/stolarz-xr-restored/.test(APP_SRC));
  assert.ok(/stolarz-xr-restored/.test(AR_SRC), 'AR po restore sceny powiadamia');
  assert.ok(/stolarz-xr-restored/.test(VR_SRC), 'VR po restore sceny powiadamia');
  assert.ok(/export function frameElements/.test(SCENE_SRC));
  assert.ok(/gridVisible: gridHelper \? gridHelper\.visible : false/.test(SCENE_SRC), 'izolacja chowa też siatkę');
  assert.ok(SCENE_SRC.includes("if (scene.clearIsolation) scene.clearIsolation();") === false); // scene.js nie woła sam siebie
  assert.ok(/isolateElements\(plan\.ids\)/.test(AR_SRC), 'AR montaż nadal używa isolateElements');
  assert.ok(I18N_SRC.includes("'mebel.isolateHint'"), 'klucz i18n podpowiedzi');
});
