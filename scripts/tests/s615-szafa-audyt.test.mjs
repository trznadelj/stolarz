// S615: poprawki konstrukcji kreatora szafy wnękowej wg audytu S613 (P0: złącza przegród, drążki/długie wieszanie, szuflady za drzwiami;
// P1: zawiasy wysokich skrzydeł, dzielenie pleców, głębokość pod wieszak; P2: cokół na nóżkach cofnięty 55 mm).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as drc from '../../public/js/drc.js';
import * as drilling from '../../public/js/drilling.js';
import { planCloset, addCloset, closetLayoutSummary, normalizeClosetInput } from '../../public/js/closet.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function setup() {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 3500 });
  store.state.name = 'S615';
}
function run(input) {
  setup();
  if (input && typeof input === 'object' && !('width' in input)) {
    // allow addCloset directly
  }
  return addCloset(input, { atX: 0, atZ: 0 });
}
const els = () => store.state.elements;
const errsOfDrc = () => drc.runDRC().filter((x) => x.kind === 'error');

test('S615-01 [P0]: złącza przegród w BOM i wierceniach — 52 konfirmaty (2400) i 48 (1200)', () => {
  run({ width: 2400, height: 2600, depth: 600 });
  let b = bom.computeBOM();
  assert.equal(b.hardware.confirmat, 52, '2400: 52 konfirmaty (8 zewn. + 3 szufl.×12 + 2 przegrody×4 = 52)');
  let parts = els().filter((e) => e.type === 'panel' && /Przegroda/.test(e.name));
  assert.equal(parts.length, 2, '2 przegrody');
  let dm = drilling.computeDrilling(els(), null, { groups: store.state.groups });
  for (const p of parts) {
    const holes = (dm[p.id] && dm[p.id].whole) || [];
    assert.ok(holes.filter((h) => /confirmat/.test(h.type)).length >= 4, p.name + ': 4 otwory pod konfirmaty przegrody (2 góra + 2 dół)');
  }
  const top = els().find((e) => e.type === 'panel' && /Wierzch/.test(e.name));
  const topHoles = ((dm[top.id] && dm[top.id].whole) || []).filter((h) => /confirmat/.test(h.type));
  assert.ok(topHoles.length >= 8, 'wierzch: 4 narożniki + 4 przegrody (2×2): ' + topHoles.length);
  assert.equal(errsOfDrc().length, 0, 'DRC 0 błędów');

  run({ width: 1200, height: 2000, depth: 550 });
  b = bom.computeBOM();
  assert.equal(b.hardware.confirmat, 48, '1200: 48 konfirmatów (8 + 36 + 4 na 1 przegrodę)');
  parts = els().filter((e) => e.type === 'panel' && /Przegroda/.test(e.name));
  assert.equal(parts.length, 1);
  dm = drilling.computeDrilling(els(), null, { groups: store.state.groups });
  const ph = ((dm[parts[0].id] && dm[parts[0].id].whole) || []).filter((h) => /confirmat/.test(h.type));
  assert.equal(ph.length, 4, '1200: 4 otwory pod przegrodę');
  assert.equal(errsOfDrc().length, 0, 'DRC 0 błędów');
});

test('S615-02 [P0]: drążki — długie wieszanie 1×1850, podwójne 1950/1000, bez przecinania i bez drążka pod sufitem', () => {
  const res = run({ width: 2400, height: 2600, depth: 600 });
  assert.deepEqual(res.summary.kinds, ['long', 'drawers', 'double'], 'sekcje: długie wieszanie + szuflady + podwójny drążek');
  const rods = els().filter((e) => e.appliance === 'hanger-rail').map((e) => Math.round(e.transform.y)).sort((a, b) => a - b);
  assert.deepEqual(rods, [1000, 1850, 1950], '3 drążki: dolny 1000, długi 1850, górny 1950');
  assert.ok(!rods.some((y) => y > 2100), 'żaden drążek nie wisi pod sufitem (2492 usunięte)');
  const longRail = rods.find((y) => y >= 1800 && y <= 1900);
  assert.ok(longRail >= 1800 && longRail <= 1900, 'drążek długiego wieszania 1800–1900: ' + longRail);
  assert.ok(longRail - 1200 >= 500, 'długi płaszcz 1200 mm z drążka 1850 kończy się ~650 mm nad podłogą (bez kolizji z drążkiem)');
  // sekcja 'long' ma dokładnie 1 drążek, sekcja 'double' 2
  const plan = planCloset({ width: 2400, height: 2600, depth: 600 });
  const countRods = (kind) => plan.sections.filter((s) => s.kind === kind).reduce((n, s) => n + s.modules.filter((m) => m.type === 'rod').length, 0);
  assert.equal(countRods('long'), 1, 'długie wieszanie: 1 drążek');
  assert.equal(countRods('double'), 2, 'podwójne wieszanie: 2 drążki');
  const topX = rods.indexOf(1950);
  assert.ok(topX >= 0 && 1950 - 800 > 1000, 'koszula 800 mm z górnego drążka 1950 kończy się ~1150 > dolny drążek 1000');

  // tryb tylko długie wieszanie
  const longMode = run({ width: 2400, height: 2600, depth: 600, hangMode: 'long' });
  assert.deepEqual(longMode.summary.kinds, ['long', 'drawers', 'long']);
  const rodsL = els().filter((e) => e.appliance === 'hanger-rail').map((e) => Math.round(e.transform.y));
  assert.deepEqual(rodsL.sort((a, b) => a - b), [1850, 1850], 'hangMode long: oba drążki na 1850');

  // 1200: pojedynczy drążek 1850 (dawniej 1892 — dostępny)
  run({ width: 1200, height: 2000, depth: 550 });
  const rods2 = els().filter((e) => e.appliance === 'hanger-rail').map((e) => Math.round(e.transform.y));
  assert.deepEqual(rods2, [1850], '1200: 1 drążek na 1850 mm');
  assert.equal(errsOfDrc().length, 0, 'DRC 0 błędów');
});

test('S615-03 [P0]: pojedyncza sekcja 500–1000 z drzwiami i szufladami — szuflady wpuszczane za skrzydła (bez kolizji)', () => {
  const res = run({ width: 800, height: 2000, depth: 600 });
  assert.deepEqual(res.summary.kinds, ['drawers'], 'pojedyncza sekcja z szufladami');
  const doors = els().filter((e) => e.type === 'door');
  const drawers = els().filter((e) => e.type === 'drawer');
  assert.ok(doors.length > 0 && drawers.length === 3, 'drzwi + 3 szuflady');
  const t = 18;
  const drawerFrontFace = Math.max(...drawers.map((d) => d.transform.z + (d.frontThickness || t) / 2));
  const doorBackFace = Math.min(...doors.map((d) => d.transform.z - d.thickness / 2));
  assert.ok(drawerFrontFace <= doorBackFace + 0.01, 'lico szuflad za tyłem skrzydeł: ' + drawerFrontFace + ' <= ' + doorBackFace);
  assert.ok(drawers.every((d) => d.drawerMount === 'inset'), 'szuflady wpuszczane (inset)');
  assert.equal(errsOfDrc().length, 0, 'DRC 0 błędów');
  // bez drzwi pojedyncza sekcja może mieć szuflady zewnętrzne
  run({ width: 800, height: 2000, depth: 600, doors: false });
  const drawers2 = els().filter((e) => e.type === 'drawer');
  assert.ok(drawers2.every((d) => d.drawerMount !== 'inset'), 'doors:false: szuflady zewnętrzne bez kolizji');
  assert.equal(errsOfDrc().length, 0, 'DRC 0 błędów');
});

test('S615-04 [P1]: wysokie skrzydło 396,5×2494 ma 5 zawiasów (nie 3); BOM hinge = 30', () => {
  const res = run({ width: 2400, height: 2600, depth: 600 });
  const doors = els().filter((e) => e.type === 'door');
  assert.equal(doors.length, 6);
  assert.ok(doors.every((d) => d.height > 2400 && d.width < 500), 'skrzydła wąskie i wysokie');
  assert.ok(doors.every((d) => d.hingeCount >= 4 && d.hingeCount <= 5), '4–5 zawiasów na skrzydle: ' + doors.map((d) => d.hingeCount).join(','));
  assert.ok(doors.every((d) => d.hingeCount === 5), 'h=2494 > 2200 → 5 zawiasów');
  const b = bom.computeBOM();
  assert.equal(b.hardware.hinge, 30, 'BOM: 6 skrzydeł × 5 zawiasów = 30');
  // 1200 (skrzydło 594 > 500): 4 zawiasy, bez zmian
  run({ width: 1200, height: 2000, depth: 550 });
  const d2 = els().filter((e) => e.type === 'door');
  assert.ok(d2.every((d) => d.hingeCount === 4), '1200: 4 zawiasy na skrzydło');
  assert.equal(bom.computeBOM().hardware.hinge, 8, '1200: 8 zawiasów');
});

test('S615-05 [P1]: plecy 2400×2500 dzielone na 2 pasy 1200×2500 mieszczące się na arkuszu 2800×2070', () => {
  run({ width: 2400, height: 2600, depth: 600 });
  const backs = els().filter((e) => e.type === 'panel' && /Tył \(MDF\)/.test(e.name));
  assert.equal(backs.length, 2, '2 pasy pleców');
  const fitsSheet = (w, h) => (w <= 2800 && h <= 2070) || (w <= 2070 && h <= 2800);
  for (const bp of backs) {
    assert.ok(fitsSheet(bp.width, bp.height), 'pas pleców mieści się na płycie 2800×2070: ' + bp.width + '×' + bp.height);
    assert.equal(bp.thickness, 3);
  }
  assert.ok(backs.every((bp) => bp.width <= 1201 && bp.height === 2500), 'pasy ~1200×2500');
  const auto = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true });
  assert.equal(auto.longBoards, 0, 'brak długich arkuszy na wymiar (plecy na standardowej płycie)');
  assert.equal(auto.unplacedCount, 0, 'wszystko umieszczone na rozkroju');
  // mniejsze plecy bez dzielenia
  run({ width: 1200, height: 2000, depth: 550 });
  const b2 = els().filter((e) => e.type === 'panel' && /Tył \(MDF\)/.test(e.name));
  assert.equal(b2.length, 1, '1200: jedne plecy 1200×1900');
  assert.equal(cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true }).longBoards, 0);
});

test('S615-06 [P1]: głębokość < 500 mm — brak sekcji wiszących (drążków) + ostrzeżenie', () => {
  const p = planCloset({ width: 1200, height: 2000, depth: 400 });
  assert.ok(p.warnings.some((w) => w.code === 'shallowNoHanging'), 'ostrzeżenie o zbyt małej głębokości');
  assert.ok(p.sections.every((s) => s.kind !== 'long' && s.kind !== 'double'), 'brak sekcji wiszących');
  const s = closetLayoutSummary({ width: 1200, height: 2000, depth: 400 });
  assert.equal(s.rods, 0, '0 drążków przy G=400');
  assert.ok(s.warnings.some((w) => w.code === 'shallowNoHanging'));
  run({ width: 1200, height: 2000, depth: 400 });
  assert.equal(els().filter((e) => e.appliance === 'hanger-rail').length, 0, 'brak drążków w 3D');
  assert.equal(errsOfDrc().length, 0, 'DRC 0 błędów');
  // G=500 już mieści wieszak 420
  const p5 = planCloset({ width: 1200, height: 2000, depth: 500 });
  assert.equal(p5.warnings.length, 0, 'G=500 bez ostrzeżeń');
  assert.ok(p5.sections.some((s) => s.kind === 'long' || s.kind === 'double'), 'sekcja wisząca przy G=500');
  const p499 = planCloset({ width: 1200, height: 2000, depth: 499 });
  assert.ok(p499.warnings.some((w) => w.code === 'shallowNoHanging'), 'G=499 jeszcze za mało');
  // normalizeClosetInput zachowuje zakres 350–900 i hangMode
  assert.equal(normalizeClosetInput({ depth: 300 }).depth, 350);
  assert.equal(normalizeClosetInput({ hangMode: 'xyz' }).hangMode, 'mix');
  assert.equal(normalizeClosetInput({ hangMode: 'double' }).hangMode, 'double');
});

test('S615-07 [P2]: cokół na nóżkach regulowanych, cofnięty 55 mm od frontu', () => {
  const res = run({ width: 2400, height: 2600, depth: 600 });
  const legs = els().filter((e) => e.type === 'leg');
  assert.ok(legs.length >= 4, 'nóżki regulowane w 3D: ' + legs.length);
  assert.equal(bom.computeBOM().hardware.legs, legs.length, 'nóżki w BOM');
  const pl = els().find((e) => e.type === 'panel' && /Cokół/.test(e.name));
  assert.ok(pl, 'panel cokołu');
  const frontFace = pl.transform.z + pl.thickness / 2;
  assert.ok(Math.abs((res.layout.depth / 2 - frontFace) - 55) <= 1, 'cokół cofnięty 55 mm: ' + (res.layout.depth / 2 - frontFace));
  assert.equal(errsOfDrc().length, 0, 'DRC 0 błędów');
  // 1200 też: nóżki + cokół cofnięty
  const res2 = run({ width: 1200, height: 2000, depth: 550 });
  const pl2 = els().find((e) => e.type === 'panel' && /Cokół/.test(e.name));
  const ff2 = pl2.transform.z + pl2.thickness / 2;
  assert.ok(Math.abs((res2.layout.depth / 2 - ff2) - 55) <= 1, '1200: cokół cofnięty 55 mm');
  assert.ok(els().filter((e) => e.type === 'leg').length >= 4, '1200: nóżki');
  assert.equal(errsOfDrc().length, 0, 'DRC 0 błędów');
});

test('S615: UI trybu wieszania + i18n PL/EN', () => {
  const html = read('public/index.html');
  assert.ok(html.includes('id="cl-hang"'), 'select trybu wieszania w dialogu kreatora');
  assert.ok(html.includes('data-i18n="closet.hangMode"'));
  const js = read('public/js/closet.js');
  assert.ok(js.includes('hangingLongModules') && js.includes('hangingDoubleModules'), 'tryby drążków');
  assert.ok(js.includes('partitionConnectors: true'), 'złącza przegród w cfg');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['closet.kind.long', 'closet.kind.double', 'closet.warn.shallow', 'closet.hangMode', 'closet.hang.mix', 'closet.hang.long', 'closet.hang.double']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
});
