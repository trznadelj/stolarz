// S464 (P2 z raportów v2):
// 1) Kreator mebla — wpis szerokości ostatniego pionu poza zakresem zostaje w polu z inline błędem (bez cichego nadpisywania);
// 2) undo/redo przywraca zaznaczenie i odświeża panel (ukryty #props bez nieaktualnych wartości); Duplikuj zaznacza zestaw kopii (nie Konfirmat);
// 3) changeAssemblyKind nie przenosi wartości będących tylko domyślnymi starego szablonu (connectionTop z komody → szafka 'eccentric'), wymiary zachowane.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as model from '../../public/js/cabinet-model.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import { createClipboard } from '../../public/js/clipboard.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
function fresh() { resetStore(store); i18n.setLang('pl'); store.setRoom({ width: 4000, height: 2500, depth: 3500 }); }

test('S464 (1): walidacja szerokości pionu — ostatni pion (różnica) i zakresy, bez cichego nadpisywania', () => {
  const cfg = { width: 800, thickness: 18, sections: [{ width: 500 }, { width: 246 }] }; // target = 800 - 36 - 18 = 746
  assert.equal(cfg.sections[0].width + cfg.sections[1].width, 746);
  let v = model.validateSectionWidth(cfg, 1, 246);
  assert.equal(v.ok, true, 'ostatni pion 246 = różnica → OK');
  v = model.validateSectionWidth(cfg, 1, 225);
  assert.equal(v.ok, false, 'ostatni pion 225 poza zakresem');
  assert.equal(v.reason, 'lastAuto');
  assert.equal(v.expected, 246, 'wyliczona wartość 246');
  assert.equal(v.width, 246);
  v = model.validateSectionWidth(cfg, 0, 600);
  assert.equal(v.ok, true, 'pierwszy pion 600 → ostatni 146 (>= min)');
  v = model.validateSectionWidth(cfg, 0, 700);
  assert.equal(v.ok, false, 'pierwszy pion 700 → ostatni < min');
  assert.equal(v.reason, 'tooWide');
  assert.equal(v.max, 626, 'maks. 626 (746 - 120)');
  v = model.validateSectionWidth(cfg, 0, 50);
  assert.equal(v.ok, false);
  assert.equal(v.reason, 'tooNarrow');
  assert.equal(v.min, 120);
  v = model.validateSectionWidth(cfg, 0, 'abc');
  assert.equal(v.ok, false);
  assert.equal(v.reason, 'invalid');
  // 3 piony: 1000×? target = 1000 - 36 - 36 = 928
  const c3 = { width: 1000, thickness: 18, sections: [{ width: 300 }, { width: 400 }, { width: 228 }] };
  assert.equal(model.validateSectionWidth(c3, 2, 228).ok, true);
  assert.equal(model.validateSectionWidth(c3, 2, 200).ok, false);
  assert.equal(model.validateSectionWidth(c3, 2, 200).expected, 228);
  assert.equal(model.validateSectionWidth(c3, 1, 500).ok, true);
  assert.equal(model.validateSectionWidth(c3, 1, 600).reason, 'tooWide');
  // źródła: handler trzyma wpisaną wartość i pokazuje inline błąd (bez starego cichego nadpisania)
  const C = read('public/js/cabinet.js');
  assert.ok(C.includes('validateSectionWidth(cfg, si, typed)'), 'handler używa walidacji');
  assert.ok(C.includes('secWidthError = { si, typed, check }'), 'błąd zapisany do inline');
  assert.ok(C.includes("if (!isSecW) secWidthError = null;"), 'błąd czyszczony przy innych zmianach');
  assert.ok(C.includes('aria-invalid="true"') && C.includes('cb-sec-err'), 'inline błąd w HTML (aria-invalid + notka)');
  assert.ok(C.includes("const wVal = err ? err.typed : fmt(sec.width);"), 'wpisana wartość zostaje w polu');
  assert.equal(C.includes('sec.width = Math.max(120, Math.round(Number(el.value) || sec.width)); fitCabinetSections(cfg);'), false, 'brak cichego nadpisywania szerokości');
  // i18n PL/EN + parytet
  for (const k of ['cb.secErrLast', 'cb.secErrTooWide', 'cb.secErrTooNarrow', 'cb.secErrInvalid']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'i18n ' + k);
  }
  assert.ok(i18n.tIn('cb.secErrLast', 'pl').includes('{expected}') && i18n.tIn('cb.secErrLast', 'en').includes('{expected}'), 'placeholder {expected}');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n');
});

test('S464 (2): undo/redo przywraca zaznaczenie (element lub zestaw) i czyści ukryty panel', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { noHook: true }).gid;
  const els = store.state.elements.filter((e) => e.groupId === gid);
  const panel = els.find((e) => e.type === 'panel');
  // 1) zwykłe undo (ten sam element istnieje w migawce)
  store.setPickedGroup(true);
  store.setMultiSelect(els.map((e) => e.id));
  store.setSelectedId(panel.id);
  store.pushUndo('test');
  panel.transform.x += 300;
  store.undo();
  assert.equal(store.selectedId, panel.id, 'undo: zaznaczony element przywrócony');
  assert.equal(store.pickedGroup, true, 'undo: zakres grupy zachowany');
  assert.deepEqual(store.multiSelect.slice().sort(), els.map((e) => e.id).sort(), 'undo: multiSelect grupy przywrócony');
  // 2) undo po przegenerowaniu (zmiana typu) — wracamy do zestawu (nowe id elementów)
  store.setPickedGroup(true);
  store.setMultiSelect(store.state.elements.filter((e) => e.groupId === gid).map((e) => e.id));
  store.setSelectedId(store.state.elements.find((e) => e.groupId === gid).id);
  templates.changeAssemblyKind(gid, 'szafka');
  assert.equal(store.getGroup(gid).assembly.kind, 'szafka');
  store.undo();
  assert.equal(store.getGroup(gid).assembly.kind, 'komoda', 'undo: komoda wróciła');
  const selEl = store.getEl(store.selectedId);
  assert.ok(selEl && selEl.groupId === gid, 'undo: zaznaczenie wskazuje element przywróconej grupy');
  assert.equal(store.pickedGroup, true, 'undo: zaznaczony cały zestaw');
  const members = store.state.elements.filter((e) => e.groupId === gid);
  assert.equal(store.multiSelect.length, members.length, 'undo: multiSelect = wszystkie elementy zestawu');
  assert.equal(selEl.type === 'confirmat' || selEl.type === 'eccentric' || selEl.type === 'through', false, 'reprezentant nie jest łącznikiem');
  // redo też przywraca zaznaczenie
  store.redo();
  const selRedo = store.getEl(store.selectedId);
  assert.ok(selRedo && selRedo.groupId === gid && store.getGroup(gid).assembly.kind === 'szafka', 'redo: zaznaczenie w przegenerowanej grupie');
  // 3) undo usunięcia nowego elementu (element znika) — zaznaczenie czyszczone bez błędu
  fresh();
  store.pushUndo('dodanie');
  const added = store.newPanel({ name: 'Test', width: 300, height: 300, thickness: 18, materialId: 'm-white18' });
  store.state.elements.push(added);
  store.setSelectedId(added.id); store.setMultiSelect([added.id]); store.setPickedGroup(false);
  store.undo();
  assert.equal(store.selectedId, null, 'element usunięty przez undo → brak zaznaczenia');
  assert.deepEqual(store.multiSelect, [], 'multiSelect wyczyszczony');
  // źródła: ukryty #props nie trzyma starych wartości
  const P = read('public/js/props.js');
  assert.match(P, /if \(!store\.selectedId\) \{[\s\S]{0,1400}?wrap\.innerHTML = ''/, 'refreshProps czyści #props bez zaznaczenia');
  assert.match(P, /if \(!el\) \{[^}]*wrap\.innerHTML = ''/, 'refreshProps czyści #props gdy element zniknął');
});

test('S464 (2b): Duplikuj/Wklej/Skopiuj w miejscu zaznacza reprezentanta kopii (płyta), nie Konfirmat', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { noHook: true }).gid;
  const els = store.state.elements.filter((e) => e.groupId === gid);
  const panel = els.find((e) => e.type === 'panel');
  const conn = els.find((e) => e.type === 'confirmat');
  assert.ok(panel && conn, 'są płyty i konfirmaty');
  // reprezentant: nie łącznik
  assert.equal(store.selectionRepresentativeId([conn, panel]), panel.id, 'konfirmat przed płytą → wybierana płyta');
  assert.equal(store.selectionRepresentativeId([conn, els.find((e) => e.type === 'drawer')]).startsWith(''), true);
  const onlyConn = store.selectionRepresentativeId([conn]);
  assert.equal(onlyConn, conn.id, 'gdy tylko łączniki → pierwszy łącznik (bezpieczny fallback)');
  assert.equal(store.selectionRepresentativeId([]), null);
  // Duplikuj cały zestaw
  store.setPickedGroup(true);
  store.setMultiSelect(els.map((e) => e.id));
  store.setSelectedId(panel.id);
  const clip = createClipboard({ afterStateChange: () => {} });
  clip.duplicateSelected();
  const groups = store.state.groups || [];
  const newGrp = groups[groups.length - 1];
  assert.notEqual(newGrp.id, gid, 'powstała kopia zestawu');
  const newEls = store.state.elements.filter((e) => e.groupId === newGrp.id);
  assert.ok(newEls.length > 0, 'elementy kopii');
  const sel = store.getEl(store.selectedId);
  assert.ok(sel && sel.groupId === newGrp.id, 'zaznaczony element kopii');
  assert.equal(['confirmat', 'eccentric', 'through'].indexOf(sel.type), -1, 'wybrany element kopii to nie łącznik (konfirmat)');
  assert.ok(['panel', 'door', 'drawer', 'frame'].indexOf(sel.type) >= 0, 'reprezentant kopii: płyta/drzwi/szuflada (' + sel.type + ')');
  assert.equal(store.pickedGroup, true, 'zaznaczony cały zestaw kopii (zakres grupy)');
  assert.equal(store.multiSelect.length, newEls.length, 'multiSelect = wszystkie elementy kopii');
  // Wklej również
  clip.copySelection();
  clip.pasteSelectionAction();
  const g2 = store.state.groups[store.state.groups.length - 1];
  const sel2 = store.getEl(store.selectedId);
  assert.ok(sel2 && sel2.groupId === g2.id && ['confirmat', 'eccentric', 'through'].indexOf(sel2.type) < 0, 'Wklej: zaznaczony reprezentant nowej kopii');
  const CB = read('public/js/clipboard.js');
  assert.equal((CB.match(/selectionRepresentativeId\(newEls\)/g) || []).length, 3, 'paste/duplicate/clone używają reprezentanta');
});

test('S464 (3): zmiana typu szafki — nie przenosi domyślnych wartości starego szablonu (connectionTop), wymiary zostają', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { width: 1000, height: 800, depth: 420, thickness: 18, noHook: true }).gid;
  assert.equal(store.getGroup(gid).assembly.params.connectionTop, 'confirmat', 'komoda: domyślnie confirmat');
  assert.equal(templates.changeAssemblyKind(gid, 'szafka'), true);
  const p = store.getGroup(gid).assembly.params;
  assert.equal(p.connectionTop, 'eccentric', 'szafka: domyślny eccentric (nie confirmat z komody)');
  assert.equal(p.width, 1000); assert.equal(p.height, 800); assert.equal(p.depth, 420); assert.equal(p.thickness, 18, 'wymiary zachowane (nawet gdy równe domyślnym komody)');
  const conns = store.state.elements.filter((e) => e.groupId === gid && ['confirmat', 'eccentric', 'through'].indexOf(e.type) >= 0);
  assert.ok(conns.length > 0 && conns.some((c) => c.type === 'eccentric'), 'wygenerowane łączniki górne: mimośród');
  // wybór użytkownika (inny niż domyślny starego szablonu) nadal przechodzi
  templates.updateAssemblyParams(gid, { connectionTop: 'through' });
  templates.changeAssemblyKind(gid, 'komoda');
  assert.equal(store.getGroup(gid).assembly.params.connectionTop, 'through', 'świadomy wybór użytkownika zachowany');
  // komoda → szafka → ... drawerMount z nocnej nie wycieka, backType wg nowego szablonu
  templates.changeAssemblyKind(gid, 'nocna');
  assert.equal(store.getGroup(gid).assembly.params.backType, 'mdf', 'nocna: domyślnie mdf');
  templates.changeAssemblyKind(gid, 'szafka');
  const p2 = store.getGroup(gid).assembly.params;
  assert.equal(p2.backType, 'board', 'szafka: domyślny board (nie mdf z nocnej)');
  assert.notEqual(p2.drawerMount, 'inset', 'drawerMount z nocnej nie wycieka');
  const CC = read('public/js/cabinet-change.js');
  assert.ok(CC.includes("const alwaysKeep = ['width', 'height', 'depth', 'thickness'];"), 'wymiary zawsze zachowane');
  assert.ok(CC.includes('alwaysKeep.indexOf(k) < 0 && oldDefaults[k] !== undefined && oldParams[k] === oldDefaults[k]'), 'reguła: pomiń domyślne starego szablonu');
});
