// S475 (persona Stolarz): katalog długości systemów szuflad wg Belmeb + walidacja wyboru długości
// oraz weryfikacja układu dno/boki w prowadnicach ukrytych (undermount) — dno w rowku MIĘDZY bokami.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as bom from '../../public/js/bom.js';
import * as drc from '../../public/js/drc.js';
import * as i18n from '../../public/js/i18n.js';
import {
  DRAWER_SYSTEMS, drawerSystemById, drawerDims, validateRunnerLength, runnerLengthRange,
  runnerSpec, pickRunnerLength, normalizeRunnerLength, isStandardRunnerLength
} from '../../public/js/drawer-systems.js';
import { runnerSku } from '../../public/js/fitting-skus.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

// Snapshot katalogu Belmeb (belmeb.pl, sprawdzony 2026-12-28):
// - Blum MERIVOBOX: L-270…L-600 mm (max 600; listing L-300/L-450/L-500/L-600), 40 kg, wys. M 108 / E 209 mm;
// - Hettich Actro YOU: 300/350/400/450/500/550 mm (Belmeb: 300–550, część na zamówienie);
// - Shelf Futura SMOVE (pełny wysuw): 270/300/350/450/500/550/600 mm (400 mm tylko częściowy wysuw);
// - Prowadnica kulkowa H45 (GTV Pro H45 350–550, Versalite Plus+ H45 250–550): 250–550 mm.
const CATALOG = {
  merivobox: [300, 350, 400, 450, 500, 550, 600],
  'merivobox-tipon': [300, 350, 400, 450, 500, 550, 600],
  'actro-you': [300, 350, 400, 450, 500, 550],
  smove: [270, 300, 350, 450, 500, 550, 600],
  'lm-kulkowa': [250, 300, 350, 400, 450, 500, 550]
};

test('S475 (1): katalog długości systemów szuflad zgodny z Belmeb — bez fikcyjnych 650/700 i bez 600 w H45', () => {
  for (const [id, exp] of Object.entries(CATALOG)) {
    const sys = drawerSystemById(id);
    assert.equal(sys.id, id);
    assert.deepEqual(sys.lengths, exp, id + ': długości z katalogu: ' + sys.lengths.join('/'));
    const sorted = sys.lengths.slice().sort((a, b) => a - b);
    assert.deepEqual(sys.lengths, sorted, id + ': lista rosnąco');
    assert.ok(sys.lengths.every((L) => Number.isInteger(L) && L >= 200), id + ': długości całkowite w mm');
    assert.ok(String(sys.source || '').includes('belmeb.pl'), id + ': źródło katalogowe (Belmeb)');
    const range = runnerLengthRange(sys);
    assert.equal(range.min, exp[0], id + ': min');
    assert.equal(range.max, exp[exp.length - 1], id + ': max');
    assert.equal(range.count, exp.length, id + ': liczba wariantów');
  }
  assert.equal(drawerSystemById('merivobox').lengths.includes(650), false, 'MERIVOBOX: 650 usunięte (max 600)');
  assert.equal(drawerSystemById('merivobox-tipon').lengths.includes(650), false, 'TIP-ON: 650 usunięte');
  const actro = drawerSystemById('actro-you').lengths;
  assert.equal(actro.includes(250), false, 'Actro YOU: 250 poniżej katalogu');
  assert.equal(actro.includes(700), false, 'Actro YOU: 700 usunięte');
  assert.equal(actro.includes(600), false, 'Actro YOU: 600 poza katalogiem Belmeb');
  assert.equal(actro[0], 300, 'Actro YOU: min 300');
  const smove = drawerSystemById('smove').lengths;
  assert.equal(smove.includes(650), false, 'SMOVE: 650 usunięte');
  assert.equal(smove.includes(400), false, 'SMOVE: 400 tylko częściowy wysuw — poza pełnym');
  assert.ok(smove.includes(450) && smove.includes(500), 'SMOVE: 450/500 w katalogu');
  const kulk = drawerSystemById('lm-kulkowa').lengths;
  assert.equal(kulk.includes(600), false, 'lm-kulkowa H45: 600 poza katalogiem');
  assert.equal(Math.max.apply(null, kulk), 550, 'lm-kulkowa H45: max 550');
  // Każdy system ma sensowną, posortowaną listę długości (jedno źródło prawdy dla UI/BOM/SKU).
  for (const s of DRAWER_SYSTEMS) {
    assert.ok(Array.isArray(s.lengths) && s.lengths.length > 0, s.id + ': lengths');
    const sorted = s.lengths.slice().sort((a, b) => a - b);
    assert.deepEqual(s.lengths, sorted, s.id + ': lengths rosnąco');
  }
});

test('S475 (2): walidacja długości — spoza katalogu odrzucona i normalizowana do najbliższej dostępnej', () => {
  const mer = drawerSystemById('merivobox');
  const v650 = validateRunnerLength(mer, 650);
  assert.equal(v650.ok, false, 'MERIVOBOX 650: poza zakresem');
  assert.equal(v650.reason, 'above');
  assert.equal(v650.length, 600, 'MERIVOBOX 650 → 600');
  assert.equal(v650.min, 300); assert.equal(v650.max, 600); // S570: MERIVOBOX min 300
  const v620 = validateRunnerLength(mer, 620);
  assert.equal(v620.ok, false, 'MERIVOBOX 620: poza max 600');
  assert.equal(v620.reason, 'above');
  assert.equal(v620.length, 600);
  const v420 = validateRunnerLength(mer, 420);
  assert.equal(v420.ok, false, 'MERIVOBOX 420: niedostępny krok między 400 i 450');
  assert.equal(v420.reason, 'step');
  assert.equal(v420.length, 400);
  assert.equal(validateRunnerLength(mer, 600).ok, true);
  assert.equal(validateRunnerLength(mer, 300).ok, true); // S570: 270 usunięte (Belmeb 300–600)
  const v270 = validateRunnerLength(mer, 270);
  assert.equal(v270.ok, false); assert.equal(v270.reason, 'below'); assert.equal(v270.length, 300);
  const vBelow = validateRunnerLength(mer, 250);
  assert.equal(vBelow.ok, false); assert.equal(vBelow.reason, 'below'); assert.equal(vBelow.length, 300);

  const actro = drawerSystemById('actro-you');
  assert.equal(validateRunnerLength(actro, 250).length, 300, 'Actro 250 → 300');
  assert.equal(validateRunnerLength(actro, 700).length, 550, 'Actro 700 → 550');
  assert.equal(validateRunnerLength(actro, 550).ok, true);
  assert.equal(validateRunnerLength(actro, 600).ok, false);

  const smove = drawerSystemById('smove');
  assert.equal(validateRunnerLength(smove, 400).length, 350, 'SMOVE 400 → 350 (krok)');
  assert.equal(validateRunnerLength(smove, 650).length, 600, 'SMOVE 650 → 600');

  const kulk = drawerSystemById('lm-kulkowa');
  assert.equal(validateRunnerLength(kulk, 600).length, 550, 'lm-kulkowa 600 → 550');
  assert.equal(validateRunnerLength(kulk, 0).reason, 'none', 'brak długości → najbliższa (500)');
  assert.equal(normalizeRunnerLength(kulk, 600), 550);
  assert.equal(isStandardRunnerLength(kulk, 600), false);

  // runnerSpec / SKU / BOM / wycena / lista zakupów używają długości z katalogu.
  const spec = runnerSpec({ runner: 'merivobox', runnerLength: 650 });
  assert.equal(spec.length, 600, 'runnerSpec: 650 → 600');
  assert.equal(spec.standard, false);
  assert.equal(runnerSku(spec.sys, spec.length), 'belmeb-merivobox-600', 'SKU istnieje w katalogu (max 600)');
  assert.equal(runnerSku(drawerSystemById('actro-you'), 550), 'belmeb-actro-you-550');
  assert.equal(pickRunnerLength(actro, 720), 550, 'dobór najdłuższej mieszczącej się w korpusie');
  assert.equal(pickRunnerLength(kulk, 580), 550);

  resetStore(store); i18n.setLang('pl');
  const d = store.newDrawer({ name: 'Actro 700', dimsV: 2, runner: 'actro-you', runnerLength: 700, depth: 700 });
  store.state.elements = [d];
  const b = bom.computeBOM();
  assert.ok(b.runners.some((r) => r.id === 'actro-you' && r.length === 550), 'BOM: Actro YOU 550 (nie 700)');
  assert.equal(b.runners.some((r) => r.id === 'actro-you' && r.length === 700), false, 'BOM: brak fikcyjnego 700');
  const txt = bom.bomText(bom.groupRows(b.rows));
  assert.ok(txt.includes('belmeb-actro-you-550'), 'BOM tekst: SKU belmeb-actro-you-550');
  const warn = drc.runDRC().filter((i) => i.elId === d.id && /Actro YOU/.test(i.text));
  assert.ok(warn.length >= 1, 'DRC ostrzega o długości 700 spoza katalogu');
  // Zgodność wsteczna: stare zapisy z niestandardową długością mają wymiary wg zapisu (jak bom.test),
  // a BOM/SKU/wycena i tak normalizują do katalogu (550 mm); UI blokuje wybór spoza katalogu.
  const dv = drawerDims({ runner: 'actro-you', runnerLength: 700, width: 600, height: 200, openingWidth: 564, boardThickness: 18 });
  assert.equal(dv.boxDepth, 700, 'drawerDims: stary zapis 700 zachowany w wymiarach (zgodność wsteczna)');
  assert.equal(dv.runnerLength, 700);
});

test('S475 (3): UI właściwości — lista długości tylko z katalogu, opcja spoza katalogu zablokowana, komunikat', () => {
  const propsSrc = read('public/js/props.js');
  assert.ok(propsSrc.includes('validateRunnerLength') && propsSrc.includes('runnerLengthRange'), 'props: walidacja i zakres z drawer-systems');
  assert.ok(propsSrc.includes('(dsys.lengths || [500]).map'), 'props: opcje select tylko z katalogu systemu');
  assert.ok(/if \(!rlVal\.ok\) rlenOpts = '<option value="' \+ rlen \+ '" selected disabled>/.test(propsSrc), 'props: bieżąca długość spoza katalogu jest disabled (nie da się jej wybrać)');
  assert.ok(propsSrc.includes('id="p-rlen-hint"'), 'props: podpowiedź z zakresem długości');
  assert.ok(propsSrc.includes('p.runnerLenInvalid'), 'props: komunikat po odrzuconej długości');
  assert.ok(/el\.runnerLength = L; el\.depth = L;/.test(propsSrc), 'props: zapis znormalizowanej długości do elementu');
  i18n.setLang('pl');
  const pl = ['p.runnerLenRange', 'p.runnerLenInvalid', 'p.runnerLenPick'].map((k) => i18n.t(k));
  i18n.setLang('en');
  const en = ['p.runnerLenRange', 'p.runnerLenInvalid', 'p.runnerLenPick'].map((k) => i18n.t(k));
  ['p.runnerLenRange', 'p.runnerLenInvalid', 'p.runnerLenPick'].forEach((k, idx) => {
    assert.notEqual(pl[idx], k, 'PL: ' + k);
    assert.notEqual(en[idx], k, 'EN: ' + k);
    assert.notEqual(pl[idx], en[idx], 'PL/EN różne: ' + k);
  });
  assert.ok(pl[0].includes('{min}') && pl[0].includes('{max}'), 'PL runnerLenRange: placeholdery');
  assert.ok(en[0].includes('{min}') && en[0].includes('{max}'), 'EN runnerLenRange: placeholdery');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  i18n.setLang('pl');
});

test('S475 (4): undermount — dno 16 mm leży w rowku MIĘDZY bokami (518 mm przy świetle 564 i boku 18 mm), nie pod bokami (554)', () => {
  // Blum TANDEM 560H / MOVENTO, Hettich Actro YOU (szuflada z płyty): boki stoją na prowadnicy, dno w rowku między bokami.
  for (const id of ['blumotion', 'servo-drive', 'actro-you', 'undermount', 'blum-tandem-560h', 'blum-movento']) {
    const dv = drawerDims({ runner: id, width: 600, height: 200, openingWidth: 564, runnerLength: 500, boardThickness: 18 });
    assert.equal(dv.metal, false, id + ': skrzynia z płyty');
    assert.equal(dv.boxOuterW, 554, id + ': światło 5 mm/strona');
    assert.equal(dv.sideT, 18, id + ': bok 18 mm z płyty');
    assert.equal(dv.bottomLayout, 'between-sides', id + ': dno między bokami');
    assert.equal(dv.bottomW, 518, id + ': dno = 554 − 2×18 = 518 (nie 554)');
    assert.equal(dv.bottomW, dv.boxOuterW - 2 * dv.sideT, id + ': wzór dna między bokami');
    assert.equal(dv.bottomD, 500, id + ': długość dna = długość skrzyni');
    assert.equal(dv.backH, dv.sideH - dv.bottomT, id + ': tył = bok − grubość dna');
    assert.ok(dv.bottomW < dv.boxOuterW, id + ': dno węższe od skrzyni o 2 boki');
  }
  // Prowadnica boczna z płytą: tak samo dno między bokami (16 mm).
  const rail = drawerDims({ runner: 'lm-rolkowa', width: 600, height: 200, openingWidth: 564, runnerLength: 500, boardThickness: 18 });
  assert.equal(rail.bottomLayout, 'between-sides');
  assert.equal(rail.bottomW, rail.boxOuterW - 2 * rail.sideT);
  assert.equal(rail.bottomW, 564 - 25 - 36, 'lm-rolkowa: 503 mm dna');
  // Metalowy box (MERIVOBOX itd.): dno wpuszczane w box — własna ścieżka (boxOuterW − 2×bok systemu, boxDepth − 2×bok).
  const mer = drawerDims({ runner: 'merivobox', width: 600, height: 200, openingWidth: 564, runnerLength: 500, boardThickness: 18 });
  assert.equal(mer.metal, true);
  assert.equal(mer.bottomLayout, 'inside-box');
  assert.equal(mer.boxOuterW, 522, 'box: światło 21 mm/strona');
  assert.equal(mer.sideT, 16, 'box: bok systemu 16 mm');
  assert.equal(mer.bottomW, 490, 'box: dno 522 − 32 = 490');
  assert.equal(mer.bottomD, 468, 'box: dno 500 − 32 = 468');
  // bottomW/bottomD dla wszystkich systemów są dodatnie i mniejsze od wymiarów skrzyni.
  for (const s of DRAWER_SYSTEMS) {
    const dv = drawerDims({ runner: s.id, width: 600, height: 200, openingWidth: 564, runnerLength: 500, boardThickness: 18 });
    assert.ok(dv.bottomW > 0 && dv.bottomW < dv.boxOuterW, s.id + ': bottomW w granicach');
    assert.ok(dv.bottomD > 0 && dv.bottomD <= dv.boxDepth, s.id + ': bottomD w granicach');
    assert.ok(dv.bottomLayout === 'inside-box' || dv.bottomLayout === 'between-sides', s.id + ': bottomLayout');
  }
});
