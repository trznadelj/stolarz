// S343: mebel zbudowany z płyt (płyty + łączniki + zawiasy/uchwyty + okucia + grupa + materiały)
// zapisuje się do biblioteki szkiców i wraca z łącznikami wskazującymi nowe płyty.
// Akcja „Zapisz do moich szkiców…” w pasku zaznaczenia i menu kontekstowym; limit liczby szablonów.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as userLibrary from '../../public/js/user-library.js';
import * as userlibActions from '../../public/js/userlib-actions.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const MAT = 'm-dab-s343';

// Mebel testowy: 3 płyty + drzwi z zawiasami i uchwytem + 2 łączniki (mimośród, konfirmat) + własny materiał.
function buildFurniture() {
  resetStore(store);
  store.state.materials.push({ id: MAT, name: 'Dąb testowy S343', thickness: 18, kind: 'wood', color: '#b08050' });
  const gid = 'g-s343';
  const tr = (x, y, z, rx, ry, rz) => ({ x, y, z, rx: rx || 0, ry: ry || 0, rz: rz || 0 });
  const left = store.newPanel({ name: 'Bok lewy', width: 560, height: 720, thickness: 18, materialId: MAT, transform: tr(-291, 360, 0, 0, Math.PI / 2, 0) });
  const right = store.newPanel({ name: 'Bok prawy', width: 560, height: 720, thickness: 18, materialId: MAT, transform: tr(291, 360, 0, 0, Math.PI / 2, 0) });
  const top = store.newPanel({ name: 'Wierzch', width: 582, height: 560, thickness: 18, materialId: MAT, transform: tr(0, 711, 0, Math.PI / 2, 0, 0) });
  const door = store.newDoor({
    name: 'Front', width: 580, height: 716, thickness: 18, materialId: MAT,
    hingeCount: 3, hingeSide: 'right', hingeModel: 'blum-clip', hingeType: 'cup',
    handle: true, handleModel: 'bar-160-steel', transform: tr(0, 358, 290)
  });
  const ecc = store.newConnection('eccentric', { x: -291, y: 360, z: 0 });
  ecc.panelIds = [left.id, top.id];
  const conf = store.newConnection('confirmat', { x: 291, y: 360, z: 0 });
  conf.panelIds = [right.id, top.id];
  const all = [left, right, top, door, ecc, conf];
  all.forEach((e) => { e.groupId = gid; store.state.elements.push(e); });
  store.state.groups.push({
    id: gid, name: 'Szafka z płyt S343', memberIds: all.map((e) => e.id),
    assembly: { kind: 'mebel-generyczny', params: { width: 582, height: 720, depth: 560 }, origin: { x: 0, y: 0, z: 0 }, rotation: 0 }
  });
  store.state.hardware = [
    { id: 'h1', type: 'confirmat', count: 8 },
    { id: 'h2', type: 'suspension', count: 2 },
    { id: 'h3', type: 'eccentric', count: 4 }
  ];
  store.setSelectedId(left.id);
  store.setPickedGroup(true);
  return { gid, left, right, top, door, ecc, conf, all };
}

test('S343: zapis→wstawienie mebla z płyt — płyty, łączniki (panelIds), zawiasy/uchwyty, grupa, materiały, okucia', () => {
  resetStorage();
  i18n.setLang('pl');
  const src = buildFurniture();
  const total = src.all.length;
  const saved = userLibrary.saveSelection('Moja szafka S343');
  assert.ok(saved, 'nie zapisano mebla');
  assert.equal(saved.name, 'Moja szafka S343');
  assert.equal(saved.elements.length, total, 'zapisane wszystkie elementy grupy (z łącznikami)');
  const types = saved.elements.map((e) => e.type);
  for (const t of ['panel', 'door', 'eccentric', 'confirmat']) assert.ok(types.includes(t), 'brak typu ' + t);
  // łącznik: zamiast wiszących id płyt są indeksy panelIdx
  const sEcc = saved.elements.find((e) => e.type === 'eccentric');
  const sConf = saved.elements.find((e) => e.type === 'confirmat');
  assert.ok(Array.isArray(sEcc.panelIdx) && sEcc.panelIdx.length === 2, 'mimośród ma panelIdx');
  assert.ok(Array.isArray(sConf.panelIdx) && sConf.panelIdx.length === 2, 'konfirmat ma panelIdx');
  assert.ok(!('panelIds' in sEcc) && !('panelIds' in sConf), 'panelIds nie trafiają do szablonu');
  assert.deepEqual(sEcc.panelIdx.map((i) => saved.elements[i].name).sort(), ['Bok lewy', 'Wierzch'].sort());
  assert.deepEqual(sConf.panelIdx.map((i) => saved.elements[i].name).sort(), ['Bok prawy', 'Wierzch'].sort());
  // drzwi: zawiasy + uchwyt + materiał
  const sDoor = saved.elements.find((e) => e.type === 'door');
  assert.equal(sDoor.hingeCount, 3, 'zawiasy w szablonie');
  assert.equal(sDoor.hingeSide, 'right');
  assert.equal(sDoor.hingeModel, 'blum-clip');
  assert.equal(sDoor.hingeType, 'cup');
  assert.equal(sDoor.handle, true, 'uchwyt w szablonie');
  assert.equal(sDoor.handleModel, 'bar-160-steel');
  assert.equal(sDoor.materialId, MAT, 'materiał elementu w szablonie');
  // grupa (nazwa) + materiał + okucia
  assert.equal(saved.groups.length, 1);
  assert.equal(saved.groups[0].name, 'Szafka z płyt S343');
  assert.ok(saved.groups[0].assembly && saved.groups[0].assembly.kind === 'mebel-generyczny');
  assert.ok(saved.materials.some((m) => m.id === MAT && m.name === 'Dąb testowy S343'), 'definicja własnego materiału w szablonie');
  assert.ok(!saved.materials.some((m) => m.id !== MAT), 'nie zapisujemy nieużywanych materiałów');
  assert.ok(saved.hardware.some((h) => h.type === 'confirmat' && h.count === 8), 'okucia: konfirmaty');
  assert.ok(saved.hardware.some((h) => h.type === 'suspension' && h.count === 2), 'okucia: zawieszenie');

  // nowy projekt bez własnego materiału
  resetStore(store);
  assert.ok(!store.state.materials.some((m) => m.id === MAT));
  assert.equal(store.state.elements.length, 0);
  const res = userLibrary.insertUserTemplate(saved.id, { atX: 3000, atZ: 500 });
  assert.ok(res, 'insert zwrócił null');
  assert.equal(res.elements.length, total);
  assert.equal(store.state.elements.length, total);
  assert.equal(res.groups.length, 1);
  const g = store.state.groups[0];
  assert.equal(g.name, 'Szafka z płyt S343', 'nazwa grupy odtworzona');
  assert.ok(g.assembly && g.assembly.kind === 'mebel-generyczny');
  assert.ok(store.state.elements.every((e) => e.groupId === g.id), 'wszystkie elementy (z łącznikami) w grupie');
  assert.equal(new Set(store.state.elements.map((e) => e.id)).size, total, 'unikalne id');
  const byId = new Map(store.state.elements.map((e) => [e.id, e]));
  // łączniki wskazują NOWE płyty po nazwach (kolejność/nowe id)
  const nEcc = store.state.elements.filter((e) => e.type === 'eccentric');
  const nConf = store.state.elements.filter((e) => e.type === 'confirmat');
  assert.equal(nEcc.length, 1);
  assert.equal(nConf.length, 1);
  assert.equal(nEcc[0].panelIds.length, 2, 'mimośród po wstawieniu ma 2 płyty');
  nEcc[0].panelIds.forEach((pid) => assert.ok(byId.get(pid) && byId.get(pid).type === 'panel', 'panelIds wskazuje świeżą płytę'));
  assert.deepEqual(nEcc[0].panelIds.map((pid) => byId.get(pid).name).sort(), ['Bok lewy', 'Wierzch'].sort());
  assert.deepEqual(nConf[0].panelIds.map((pid) => byId.get(pid).name).sort(), ['Bok prawy', 'Wierzch'].sort());
  assert.ok(!('panelIdx' in nEcc[0]) && !('panelIdx' in nConf[0]), 'panelIdx nie zostaje w projekcie');
  // łączniki przy nowych płytach (pozycja przesunięta o spawn)
  const oldEcc = src.ecc.transform;
  assert.ok(Math.abs((nEcc[0].transform.x - oldEcc.x) - 3000) < 1, 'łącznik przesunięty razem z meblem');
  // drzwi: zawiasy/uchwyt odtworzone na nowym elemencie
  const nDoor = store.state.elements.find((e) => e.type === 'door');
  assert.equal(nDoor.hingeCount, 3);
  assert.equal(nDoor.hingeSide, 'right');
  assert.equal(nDoor.hingeModel, 'blum-clip');
  assert.equal(nDoor.handle, true);
  assert.equal(nDoor.handleModel, 'bar-160-steel');
  assert.equal(nDoor.materialId, MAT);
  // własny materiał wrócił do projektu (jeden egzemplarz)
  const mats = store.state.materials.filter((m) => m.id === MAT);
  assert.equal(mats.length, 1);
  assert.equal(mats[0].name, 'Dąb testowy S343');
  // okucia doliczone do projektu
  const hw = {};
  store.state.hardware.forEach((h) => { hw[h.type] = (hw[h.type] || 0) + h.count; });
  assert.equal(hw.confirmat, 8);
  assert.equal(hw.suspension, 2);
  assert.equal(hw.eccentric, 4);

  // ponowne wstawienie: materiał bez duplikatu, okucia się sumują; undo cofa wszystko
  userLibrary.insertUserTemplate(saved.id, { atX: 6000 });
  assert.equal(store.state.materials.filter((m) => m.id === MAT).length, 1, 'materiał nie duplikuje się');
  assert.equal(store.state.hardware.find((h) => h.type === 'confirmat').count, 16, 'okucia sumują się');
  assert.equal(store.state.elements.length, total * 2);
  store.undo();
  assert.equal(store.state.elements.length, total, 'undo cofa wstawienie');
  assert.equal(store.state.hardware.find((h) => h.type === 'confirmat').count, 8);
});

test('S343: akcja „Zapisz do moich szkiców…” — pasek zaznaczenia + menu kontekstowe, prompt z nazwą', () => {
  resetStorage();
  i18n.setLang('pl');
  const src = buildFurniture();
  assert.equal(userlibActions.canSaveSelection(), true, 'zaznaczony mebel = można zapisać');
  assert.equal(userlibActions.defaultSaveName(), 'Szafka z płyt S343', 'domyślna nazwa = nazwa grupy');
  const mi = userlibActions.ctxSaveMenuItem(src.left, i18n.t);
  assert.ok(mi && mi.act === 'saveuserlib' && mi.label === i18n.t('userlib.saveAction'), 'pozycja menu PPM');
  assert.equal(userlibActions.ctxSaveMenuItem(null, i18n.t), null, 'brak elementu = brak pozycji');

  // prompt zwraca własną nazwę
  let seen = null;
  const res = userlibActions.runSaveAction({
    save: (n) => userLibrary.saveSelection(n),
    prompt: (msg, def) => { seen = { msg, def }; return '  Moja szafka DIY  '; }
  });
  assert.ok(res && res.saved, 'zapisano przez akcję');
  assert.equal(res.saved.name, 'Moja szafka DIY', 'nazwa z prompta (trim)');
  assert.equal(seen.msg, i18n.t('userlib.savePrompt'));
  assert.equal(seen.def, 'Szafka z płyt S343');
  assert.equal(userLibrary.listUserTemplates().length, 1);
  // anulowanie prompta = brak zapisu
  const cancel = userlibActions.runSaveAction({ save: (n) => userLibrary.saveSelection(n), prompt: () => null });
  assert.equal(cancel.cancelled, true);
  assert.equal(cancel.saved, null);
  assert.equal(userLibrary.listUserTemplates().length, 1);
  // pusta nazwa = domyślna
  const blank = userlibActions.runSaveAction({ save: (n) => userLibrary.saveSelection(n), prompt: () => '   ' });
  assert.equal(blank.saved.name, 'Szafka z płyt S343');
  assert.equal(userLibrary.listUserTemplates().length, 2);

  // brak zaznaczenia
  resetStore(store);
  assert.equal(userlibActions.canSaveSelection(), false);
  const none = userlibActions.runSaveAction({ save: (n) => userLibrary.saveSelection(n), prompt: () => 'X' });
  assert.equal(none.error, 'noSel');
  assert.equal(none.saved, null);
  // pojedyncza płyta bez grupy: domyślnie „Mój mebel”
  const p = store.newPanel({ name: 'Płyta solo' });
  store.state.elements.push(p);
  store.setSelectedId(p.id);
  assert.equal(userlibActions.defaultSaveName(), i18n.t('userlib.defaultName'));
  assert.equal(i18n.t('userlib.defaultName'), 'Mój mebel');

  // podpięcie w UI: przycisk paska zaznaczenia i pozycja menu PPM + toast/odświeżenie listy
  const html = read('public/index.html');
  assert.match(html, /id="sel-toolbar"[^>]*>\s*<button data-selact="saveuserlib" id="btn-save-userlib" data-i18n-title="userlib\.saveAction"/, 'przycisk w pasku zaznaczenia');
  const app = readAppSrc();
  assert.match(app, /import \* as userlibActions from '\.\/js\/userlib-actions\.js'/, 'app importuje moduł akcji');
  assert.match(app, /const saveItem = userlibActions\.ctxSaveMenuItem\(el, i18n\.t\)/, 'pozycja w menu kontekstowym');
  assert.match(app, /act === userlibActions\.SAVE_ACT\) saveSelectionToUserLibrary\(\)/, 'obsługa akcji z paska zaznaczenia');
  assert.match(app, /act === userlibActions\.SAVE_ACT\) \{ store\.setSelectedId\(elId\)/, 'obsługa akcji z menu PPM');
  assert.match(app, /userlibActions\.runSaveAction\(/, 'wspólna funkcja zapisu');
  assert.match(app, /prompt: \(msg, def\) => window\.prompt\(msg, def\)/, 'prompt o nazwę');
  assert.match(app, /i18n\.t\('userlib\.savedToast'\)\.replace\('\{name\}', res\.saved\.name\)/, 'toast „Zapisano w Bibliotece”');
  assert.match(app, /renderTemplates\(\);\s*\n\s*return res\.saved;/, 'lista szablonów odświeżona po zapisie');
  const forKeys = ['userlib.saveAction', 'userlib.savePrompt', 'userlib.savedToast', 'userlib.saveErr'];
  for (const k of forKeys) assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'klucz ' + k + ' PL/EN');
  assert.equal(i18n.tIn('userlib.saveAction', 'pl'), 'Zapisz do moich szkiców…');
  assert.equal(i18n.tIn('userlib.saveAction', 'en'), 'Save to my templates…');
  assert.ok(i18n.tIn('userlib.savedToast', 'pl').includes('Zapisano w Bibliotece'));
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S343: limit liczby szablonów w bibliotece (MAX_ITEMS) — najstarsze wypadają', () => {
  resetStorage();
  i18n.setLang('pl');
  resetStore(store);
  const p = store.newPanel({ name: 'Płyta limit' });
  store.state.elements.push(p);
  store.setSelectedId(p.id);
  const n = userLibrary.MAX_ITEMS;
  assert.ok(n >= 10, 'sensowny limit');
  for (let i = 0; i < n + 6; i++) {
    const s = userLibrary.saveSelection('Limit ' + i);
    assert.ok(s, 'zapis ' + i);
  }
  const list = userLibrary.listUserTemplates();
  assert.equal(list.length, n, 'lista przycięta do limitu');
  assert.equal(list[0].name, 'Limit 6', 'najstarsze szablony usunięte');
  assert.equal(list[list.length - 1].name, 'Limit ' + (n + 5), 'najnowszy na końcu');
  const raw = JSON.parse(localStorage.getItem(userLibrary.STORAGE_KEY));
  assert.equal(raw.length, n, 'w localStorage też limit');

  // import ponad limit również jest przycinany
  const items = [];
  for (let i = 0; i < n + 3; i++) {
    items.push({ name: 'Imp ' + i, elements: [{ type: 'panel', name: 'P', width: 600, height: 400, thickness: 18, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } }] });
  }
  const imp = userLibrary.importUserLibrary({ items }, { replace: true });
  assert.equal(imp.ok, true);
  assert.equal(imp.imported, n + 3);
  assert.equal(userLibrary.listUserTemplates().length, n);
  assert.equal(userLibrary.listUserTemplates()[0].name, 'Imp 3');
});

test('S343: odporność szablonu — błędne panelIdx/panelIds, okucia i materiały są czyszczone', () => {
  resetStorage();
  i18n.setLang('pl');
  const imp = userLibrary.importUserLibrary({
    items: [{
      name: 'Zły szablon',
      elements: [
        { type: 'panel', name: 'P1', width: 600, height: 400, thickness: 18, transform: { x: 0, y: 0, z: 0 } },
        { type: 'eccentric', name: 'Mimośród', panelIdx: [0, 99, 0], panelIds: ['stare-id'], transform: { x: 0, y: 0, z: 0 } }
      ],
      groups: [],
      materials: [{ id: 'm-x', name: 'X' }, null, { id: '' }],
      hardware: [{ type: 'confirmat', count: 2 }, { type: '', count: 5 }, { type: 'hinge', count: 0 }, null]
    }]
  });
  assert.equal(imp.ok, true);
  const it = userLibrary.listUserTemplates()[0];
  const conn = it.elements.find((e) => e.type === 'eccentric');
  assert.deepEqual(conn.panelIdx, [0], 'poza-zakresowe/duplikaty indeksów usunięte');
  assert.ok(!('panelIds' in conn), 'stare panelIds usunięte');
  assert.deepEqual(it.hardware, [{ type: 'confirmat', count: 2 }]);
  assert.equal(it.materials.length, 1);
  assert.equal(it.materials[0].id, 'm-x');
  resetStore(store);
  const res = userLibrary.insertUserTemplate(it.id);
  assert.ok(res);
  const c2 = store.state.elements.find((e) => e.type === 'eccentric');
  const p2 = store.state.elements.find((e) => e.type === 'panel');
  assert.deepEqual(c2.panelIds, [p2.id], 'panelIdx→panelIds po wstawieniu');
  assert.ok(store.state.materials.some((m) => m.id === 'm-x'));
});
