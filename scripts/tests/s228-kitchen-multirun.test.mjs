// S228/S228b: kreator kuchni - wiele ciągów (L / U / 4 ściany), szafki narożne na stykach,
// blaty narożne w rozmiarze szafki narożnej, odsunięcie od narożnika poza Zaawansowanymi.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';

const CORNER = (id, armB) => ({ id, type: 'corner', width: 900, height: 720, depth: 560, armB });
const SINK = (id) => ({ id, type: 'sink', width: 800, height: 720, depth: 560 });
const DRAWERS = (id, w) => ({ id, type: 'drawers', width: w || 600, height: 720, depth: 560 });
const BASE = (id, w) => ({ id, type: 'base-door', width: w || 600, height: 720, depth: 560 });

const WL_SIDE = 3960; // pokój 3000 x 4000 -> ściany lewa/prawa 3960
const WL_BACK = 2960; // ściany tył/przód 2960

function mkRun(id, wall, wallLength, items, offset) {
  return {
    id, wall, wallLength, offset: offset || 0, upperOffset: 0, alignEnd: false,
    ceilingHeight: 2500, items: items || [], blatMode: 'pieces' // S234: stare testy kawałków blatu; komplet L/U testuje s234
  };
}
const topGroups = () => (store.state.groups || []).filter((g) => g && g.kitchenPart === 'countertop');
const topsByWall = (wall) => topGroups().filter((g) => g.kitchenWall === wall);
const topPanelOf = (grp) => (store.state.elements || []).find((e) => e.groupId === grp.id && e.isCountertop);
// S233c: narożna 128×60 (szafka-narozna-128) i 900×900 (szafka-narozna) — obie to szafki narożne
const cornerGroups = () => (store.state.groups || []).filter((g) => g && g.kitchenRun && (g.kitchenKind === 'szafka-narozna' || g.kitchenKind === 'szafka-narozna-128'));

test('S228: L — drugie wstawienie nie kasuje pierwszego ciągu, każdy ciąg ma własne grupy', () => {
  resetStore(store);
  i18n.setLang('pl');
  kitchen.setKitchenRun(mkRun('r-left', 'left', WL_SIDE, [CORNER('c1', 900), SINK('s1'), DRAWERS('d1')], 0));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const firstGroups = (store.state.groups || []).filter((g) => g && g.kitchenRun);
  assert.ok(firstGroups.length >= 3, 'pierwszy ciąg wstawiony');
  assert.ok(firstGroups.every((g) => g.kitchenRunId === 'r-left' && g.kitchenWall === 'left'), 'grupy oznaczone id/ścianą ciągu');

  const second = kitchen.addKitchenRun({ wall: 'back' });
  second.id = 'r-back';
  assert.ok(second, 'dodano drugi ciąg');
  assert.equal(second.wall, 'back');
  assert.equal(second.offset, 900, 'auto-odsunięcie o drugie ramię narożnej (900)');
  assert.equal(kitchen.getKitchenRuns().length, 2, 'oba ciągi w stanie');
  assert.equal(kitchen.getKitchenRuns()[0].items.length, 3, 'poprzedni ciąg zachowany');
  second.items.push(DRAWERS('d2'), BASE('b1'), BASE('b2'));
  second.offset = 900;
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });

  const groups = (store.state.groups || []).filter((g) => g && g.kitchenRun);
  assert.ok(groups.some((g) => g.kitchenRunId === 'r-left' && g.kitchenWall === 'left'), 'pierwszy ciąg nadal w projekcie po drugim wstawieniu');
  assert.ok(groups.some((g) => g.kitchenRunId === 'r-back' && g.kitchenWall === 'back'), 'drugi ciąg w projekcie');
  for (const gid of ['r-left', 'r-back']) {
    assert.ok(groups.some((g) => g.kitchenRunId === gid && g.kitchenKind === 'blat'), 'blat dla ciągu ' + gid);
  }
  assert.equal(topGroups().length, 3, 'blaty: 1400 + narożny 900x900 + 1800');
});

test('S228b: narożnik łączy szafka narożna + blat narożny 900x900 (nie „Blat L” zamiast szafki)', () => {
  resetStore(store);
  i18n.setLang('pl');
  kitchen.setKitchenRun(mkRun('r-left', 'left', WL_SIDE, [CORNER('c1', 900), SINK('s1'), DRAWERS('d1')], 0));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const second = kitchen.addKitchenRun({ wall: 'back' });
  second.id = 'r-back';
  second.items.push(DRAWERS('d2'), BASE('b1'), BASE('b2'));
  second.offset = 900;
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });

  assert.equal(cornerGroups().length, 1, 'szafka narożna na styku L');
  const tops = topGroups();
  const cor = tops.find((g) => g.kitchenCorner);
  assert.ok(cor, 'blat narożny 900x900 przy szafce narożnej');
  const ct = topPanelOf(cor);
  assert.equal(ct.width, 900, 'blat narożny szerokość 900');
  assert.equal(ct.height, 900, 'blat narożny głębokość 900 (przykrywa oba ramiona)');
  const leftNormal = tops.find((g) => g.kitchenWall === 'left' && !g.kitchenCorner);
  assert.equal(topPanelOf(leftNormal).width, 1400, 'zwykły blat lewego ciągu przycięty za szafką narożną (2300-900)');
  assert.equal(topPanelOf(leftNormal).height, 620, 'zwykły blat głębokość 620 (bez „Blat L” na całej długości)');
  const backTop = tops.find((g) => g.kitchenWall === 'back');
  assert.equal(topPanelOf(backTop).width, 1800);

  const rows = bom.computeBOM().rows.filter((r) => /^Blat/i.test(r.name || ''));
  assert.equal(rows.length, 3, 'BOM: 3 blaty (bez fantomowego Blatu L)');
  assert.ok(rows.some((r) => r.w === 900 && r.h === 900), 'BOM: blat narożny 900x900');
  assert.ok(rows.some((r) => r.w === 1400 && r.h === 620), 'BOM: blat 1400x620');
  assert.ok(rows.some((r) => r.w === 1800 && r.h === 620), 'BOM: blat 1800x620');
});

test('S228b: brak szafki narożnej na styku — „Dodaj kolejny ciąg” automatycznie wstawia narożną i odsuwa ciąg', () => {
  resetStore(store);
  i18n.setLang('pl');
  kitchen.setKitchenRun(mkRun('r-left', 'left', WL_SIDE, [SINK('s1'), DRAWERS('d1')], 0));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const back = kitchen.addKitchenRun({ wall: 'back' });
  back.id = 'r-back';
  const left = kitchen.getKitchenRuns().find((r) => r.id === 'r-left');
  // S233c: w rogu automatycznie staje narożna 128×60 z karuzelą 3/4 (flush z frontami), nie klocek 900×900
  assert.equal(left.items[0].type, 'corner-128', 'automatycznie wstawiona narożna 128×60 na początku lewego ciągu');
  assert.equal(left.items[0].width, 1280, 'szerokość 1280');
  assert.equal(left.items[0].depth, 600, 'głębokość 600 jak zwykłe szafki');
  assert.equal(left.items[0].armB, 600, 'domyślne drugie ramię 600');
  assert.equal(back.offset, 600, 'odsunięcie nowego ciągu = armB 600');
  assert.ok(cornerGroups().some((g) => g.kitchenRunId === 'r-left' && g.kitchenKind === 'szafka-narozna-128'), 'projekt odświeżony: narożna 128 jest też w 3D');
  assert.equal(cornerGroups().filter((g) => g.kitchenKind === 'szafka-narozna').length, 0, 'auto: zero narożnej 900×900');
  back.items.push(DRAWERS('d2'), BASE('b1', 600));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  assert.equal(cornerGroups().length, 1, 'jedna narożna na styku');
  assert.equal(topGroups().filter((g) => g.kitchenCorner).length, 1, 'jeden blat narożny 1280×600');
  const ctAuto = topPanelOf(topGroups().find((g) => g.kitchenCorner));
  assert.equal(ctAuto.width, 1280, 'blat narożny 1280');
  assert.equal(ctAuto.height, 600, 'blat narożny 600');
  const rows = bom.computeBOM().rows.filter((r) => /^Blat/i.test(r.name || ''));
  assert.equal(rows.length, 3, 'BOM: blat narożny 1280×600 + 2 zwykłe blaty');
  assert.ok(rows.some((r) => Math.round(r.w) === 1280 && Math.round(r.h) === 600), 'BOM: narożny 1280×600');
  assert.ok(!rows.some((r) => Math.round(r.w) === 900 && Math.round(r.h) === 900), 'BOM: zero blatów 900×900');
});

test('S228: szafka narożna 900x900 — drugie ramię (armB=900) w parametrach i geometrii', () => {
  resetStore(store);
  i18n.setLang('pl');
  const cornerNoArm = { id: 'c0', type: 'corner', width: 900, height: 720, depth: 560 };
  kitchen.setKitchenRun(mkRun('r-left', 'left', WL_SIDE, [cornerNoArm], 0));
  assert.equal(kitchen.getKitchenRun().items[0].armB, 900, 'domyślne drugie ramię 900');
  kitchen.getKitchenRun().items[0].armB = 900;
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const grp = (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenKind === 'szafka-narozna');
  assert.ok(grp, 'grupa szafki narożnej');
  assert.equal(grp.assembly.params.armA, 900, 'ramię A 900');
  assert.equal(grp.assembly.params.armB, 900, 'ramię B 900');
  const els = (store.state.elements || []).filter((e) => e.groupId === grp.id);
  assert.ok(els.some((e) => e.type === 'panel' && e.width === 900 && e.height === 720), 'bok szafki o długości 900 w geometrii');
  const cor = topGroups().find((g) => g.kitchenCorner);
  assert.ok(cor, 'blat narożny 900x900 przy narożnej');
  assert.equal(topPanelOf(cor).width, 900);
  assert.equal(topPanelOf(cor).height, 900);
});

test('S228b: U — trzy ciągi, DWA narożniki z szafką narożną (lewy i prawy), odsunięcia, blat i BOM spójne', () => {
  resetStore(store);
  i18n.setLang('pl');
  kitchen.setKitchenRun(mkRun('r-left', 'left', WL_SIDE, [CORNER('c1', 900), SINK('s1'), DRAWERS('d1')], 0));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const back = kitchen.addKitchenRun({ wall: 'back' });
  back.id = 'r-back';
  back.wallLength = WL_BACK;
  back.offset = 900;
  back.items.push(DRAWERS('d2', 600), BASE('b1', 560));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const right = kitchen.addKitchenRun({ wall: 'right' });
  right.id = 'r-right';
  right.wallLength = WL_SIDE;
  right.alignEnd = false;
  right.items.push(BASE('rb1', 600), BASE('rb2', 600), CORNER('rc1', 900));
  right.offset = WL_SIDE - 2100; // narożna na końcu ściany (narożnik tył-prawo)
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });

  const runs = kitchen.getKitchenRuns();
  assert.equal(runs.length, 3, '3 ciągi (U)');
  assert.deepEqual(runs.map((r) => r.wall).sort(), ['back', 'left', 'right']);
  const groups = (store.state.groups || []).filter((g) => g && g.kitchenRun);
  assert.equal(new Set(groups.map((g) => g.kitchenRunId)).size, 3, 'grupy wszystkich 3 ciągów w projekcie');
  // 2 szafki narożne: lewy narożnik (start lewego) i prawy narożnik (koniec prawego)
  assert.equal(cornerGroups().length, 2, 'U ma 2 szafki narożne (lewy i prawy narożnik)');
  const cornerRuns = new Set(cornerGroups().map((g) => g.kitchenRunId));
  assert.ok(cornerRuns.has('r-left') && cornerRuns.has('r-right'), 'narożne po obu stronach U');
  const layoutCorners = runs.reduce((n, r) => n + kitchen.computeLayout(r).baseItems.filter((b) => b.type.kind === 'szafka-narozna').length, 0);
  assert.equal(layoutCorners, 2, '2D (elewacje) pokazują narożną na obu stykach U');
  // odsunięcia: back 900 (armB lewej narożnej), prawy ciąg kończy się przy narożnej
  assert.equal(back.offset, 900, 'odsunięcie tylnego = armB 900');
  assert.equal(right.offset, WL_SIDE - 2100, 'odsunięcie prawego ciągu');
  assert.equal(back.offset + 1160, WL_BACK - 900, 'tylny ciąg kończy się przy ramieniu narożnej 900');

  const tops = topGroups();
  assert.equal(tops.length, 5, '5 blatów: 2 narożne 900x900 + 3 zwykłe (bez dubli)');
  const cornerTops = tops.filter((g) => g.kitchenCorner);
  assert.equal(cornerTops.length, 2, '2 blaty narożne 900x900');
  assert.ok(cornerTops.every((g) => topPanelOf(g).width === 900 && topPanelOf(g).height === 900));
  const backTop = topsByWall('back')[0];
  assert.equal(topPanelOf(backTop).width, 1160, 'tylny blat między ramionami narożnych (2960 - 2*900)');
  assert.equal(topPanelOf(backTop).height, 620);
  const leftNormal = tops.find((g) => g.kitchenWall === 'left' && !g.kitchenCorner);
  assert.equal(topPanelOf(leftNormal).width, 1400, 'lewy zwykły blat 2300-900');
  const rightNormal = tops.find((g) => g.kitchenWall === 'right' && !g.kitchenCorner);
  assert.equal(topPanelOf(rightNormal).width, 1200, 'prawy zwykły blat 2100-900');
  const rows = bom.computeBOM().rows.filter((r) => /^Blat/i.test(r.name || ''));
  assert.equal(rows.length, 5, 'BOM: 5 blatów, bez zdublowania');
  assert.equal(rows.filter((r) => r.w === 900 && r.h === 900).length, 2, 'BOM: 2 blaty narożne 900x900');
  assert.ok(bom.computeBOM().rows.some((r) => /naro/i.test((r.furniture || '') + ' ' + (r.name || ''))), 'BOM: części szafki narożnej');

  // usunięcie pojedynczego ciągu (prawego) usuwa jego grupy, reszta zostaje
  kitchen.setActiveKitchenRun('r-right');
  assert.equal(kitchen.removeActiveKitchenRun(), true, 'usunięto ciąg prawy');
  assert.equal(kitchen.getKitchenRuns().length, 2);
  const gAfter = (store.state.groups || []).filter((g) => g && g.kitchenRun);
  assert.ok(!gAfter.some((g) => g.kitchenRunId === 'r-right'), 'grupy usuniętego ciągu zniknęły');
  assert.ok(gAfter.some((g) => g.kitchenRunId === 'r-left') && gAfter.some((g) => g.kitchenRunId === 'r-back'), 'pozostałe ciągi zostają');
});

test('S228: max 4 ściany (4. ciąg), migracja starego projektu i zapis wielociągu', () => {
  resetStore(store);
  i18n.setLang('pl');
  store.state.kitchenRun = mkRun('old', 'back', WL_BACK, [BASE('ob1')], 0);
  store.state.groups = [{ id: 'gold', name: 'K1', memberIds: [], kitchenRun: true }];
  const runs = kitchen.ensureKitchenRuns();
  assert.equal(runs.length, 1, 'migracja starego projektu');
  assert.equal(store.state.groups[0].kitchenRunId, 'old', 'stare grupy przypisane do ciągu');
  assert.equal(kitchen.addKitchenRun({ wall: 'left' }).wall, 'left');
  assert.equal(kitchen.addKitchenRun({ wall: 'front' }).wall, 'front');
  assert.equal(kitchen.addKitchenRun({ wall: 'right' }).wall, 'right');
  assert.equal(kitchen.getKitchenRuns().length, 4, '4 ciągi (zamknięta kuchnia)');
  assert.equal(kitchen.addKitchenRun({}), null, 'brak wolnej ściany');
  const saved = store.serializeProject();
  assert.ok(Array.isArray(saved.kitchenRuns) && saved.kitchenRuns.length === 4, 'zapis projektu zawiera kitchenRuns');
});

test('S228: UI — odsunięcie poza Zaawansowane, panele rozróżnialne, przycisk kolejnego ciągu', () => {
  const SRC = fs.readFileSync(new URL('../../public/js/kitchen.js', import.meta.url), 'utf8');
  const iOffset = SRC.indexOf("'kt-offset'");
  const iAdv = SRC.indexOf('<details class="kd-adv">');
  assert.ok(iOffset > 0, 'pole odsunięcia istnieje');
  assert.ok(iAdv > 0, 'panel Zaawansowane istnieje');
  assert.ok(iOffset < iAdv, 'Odsunięcie od narożnika w głównych polach (przed Zaawansowanymi)');
  assert.ok(SRC.indexOf("fieldRow(T('kt.offset')") < iAdv, 'pole kt-offset renderowane poza Zaawansowanymi');
  assert.match(SRC, /<details class="kd-adv kd-suggest-sec"><summary/, 'panel Sugerowane wysokości nadal zwinięty i rozpoznawalny');
  assert.ok(/T\('kd\.adv'\)[^\n]*T\('kt\.advDetail'\)/.test(SRC), 'Zaawansowane mają jednoznaczną etykietę');
  assert.ok(SRC.includes("idx === 0 ? 'suggest' : 'advanced'") && SRC.includes('panelOpen[key]'), 'stan otwarcia paneli zapamiętany po re-renderze');
  assert.ok(SRC.includes("id=\"kt-add-run\"") && SRC.includes("id=\"kt-del-run\"") && SRC.includes("id=\"kt-run-select\""), 'UI: dodaj/usuń/wybierz ciąg');
  assert.ok(SRC.includes("T('kt.addRun')"), 'etykieta „Dodaj kolejny ciąg”');
  assert.ok(SRC.includes("'kt-sel-armb'"), 'pole drugiego ramienia narożnej');
  assert.ok(SRC.includes('makeCornerItem') && SRC.includes('cornerTops'), 'S228b: auto szafka narożna + blat narożny');
});
