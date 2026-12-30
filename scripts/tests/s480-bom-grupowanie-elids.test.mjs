// S480 (dev meble, lista-realizacji A10): BOM — grupowanie identycznych formatek w „× N szt.” z listą elIds
// i rozwinięciem Nr/Kod (panel-ids), spójne z rozkrojem (cut) i etykietami cięcia.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as production from '../../public/js/production.js';
import * as i18n from '../../public/js/i18n.js';
import { panelCode } from '../../public/js/panel-ids.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function buildProject() {
  resetStore(store);
  i18n.setLang('pl');
  store.state.name = 'Projekt S480';
  const g1 = store.newId('g');
  const g2 = store.newId('g');
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const pA = store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: 'm-white18', edgeBanding: ebAll });
  const pB = store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: 'm-white18', edgeBanding: ebAll });
  // inna okleina (tylko dół) — nie może się scalić z pA/pB
  const pC = store.newPanel({ name: 'Półka', width: 560, height: 720, thickness: 18, materialId: 'm-white18', edgeBanding: { bottom: true } });
  pA.groupId = g1; pB.groupId = g2; pC.groupId = g1;
  const d = store.newDrawer({ name: 'Szuflada', width: 560, height: 160, depth: 500, openingWidth: 524, dimsV: 2, runner: 'lm-rolkowa', runnerLength: 500, materialId: 'm-white18' });
  d.groupId = g1;
  store.state.elements = [pA, pB, pC, d];
  store.state.groups = [
    { id: g1, name: 'Szafka A', memberIds: [pA.id, pC.id, d.id] },
    { id: g2, name: 'Szafka B', memberIds: [pB.id] }
  ];
  return { g1, g2, pA, pB, pC, d };
}

test('S480 (1): groupRows scala identyczne formatki (wymiary+materiał+okleina+usłojenie) z różnych mebli — z elIds i pozycjami Nr/Kod', () => {
  const { pA, pB } = buildProject();
  const raw = bom.computeBOM().rows;
  const grouped = bom.groupRows(raw);
  const bok = grouped.find((r) => r.qty === 2 && /Bok/.test(r.name));
  assert.ok(bok, 'identyczne Boki z dwóch szafek → jeden wiersz ×2');
  assert.equal(bok.qty, 2, '× 2 szt.');
  assert.equal(bok.name, 'Bok', 'ta sama nazwa — bez sklejania');
  assert.deepEqual(bok.elIds, [pA.id, pB.id], 'lista elIds obu formatek (różne meble)');
  assert.equal(bok.items.length, 2, 'rozwinięcie pozycji: 2 szt.');
  assert.deepEqual(bok.items.map((it) => it.elId), [pA.id, pB.id], 'items: elId per sztuka');
  const rawA = raw.find((r) => r.elId === pA.id);
  const rawB = raw.find((r) => r.elId === pB.id);
  assert.deepEqual(bok.nrs, [rawA.nr, rawB.nr], 'wszystkie Nr pozycji');
  assert.deepEqual(bok.codes, [rawA.code, rawB.code], 'wszystkie Kody pozycji (panel-ids)');
  assert.equal(bok.code, rawA.code + ' …', 'kod wiersza zbiorczego: pierwszy + wielokropek');
  assert.equal(rawA.nr, 'P1'); assert.equal(rawB.nr, 'P2');
  assert.equal(rawA.furniture, 'Szafka A'); assert.equal(rawB.furniture, 'Szafka B');
  // ta sama nazwa mebla nie blokuje scalenia — różny mebel w wierszu zbiorczym jest w items/nr
  assert.equal(grouped.filter((r) => /Bok/.test(r.name)).length, 1, 'Boki scalone mimo różnych mebli');
  // różna okleina nie scala się z Bokami
  const polka = grouped.find((r) => /Półka/.test(r.name));
  assert.ok(polka && polka.qty === 1, 'inna okleina (tylko dół) — osobny wiersz');
  assert.equal(polka.elIds.length, 1);
  // różne Nazwy scalonych formatek łączą się z zachowaniem elIds
  const rows = [
    { kind: 'Płyta', name: 'Bok lewy', w: 500, h: 400, t: 18, mat: 'Biała', grain: '—', edges: '—', furniture: 'A', elType: 'panel', part: 'panel', elId: 'e1', nr: 'P1', code: 'C1' },
    { kind: 'Płyta', name: 'Bok prawy', w: 500, h: 400, t: 18, mat: 'Biała', grain: '—', edges: '—', furniture: 'B', elType: 'panel', part: 'panel', elId: 'e2', nr: 'P2', code: 'C2' }
  ];
  const gr = bom.groupRows(rows);
  assert.equal(gr.length, 1, 'identyczne wymiary+materiał+okleina+usłojenie → 1 wiersz');
  assert.equal(gr[0].qty, 2);
  assert.equal(gr[0].name, 'Bok lewy / Bok prawy', 'różne nazwy scalone');
  assert.deepEqual(gr[0].elIds, ['e1', 'e2']);
});

test('S480 (2): klucz scalania — różne wymiary/materiał/okleina(kolor,szerokość)/usłojenie/kształt nie są scalane', () => {
  const base = { kind: 'Płyta', name: 'X', w: 500, h: 400, t: 18, mat: 'Biała', matId: 'm-white18', grain: '—', grainDir: null, edges: '—', edgeColor: '', edgeWidth: '', furniture: 'A', elType: 'panel', part: 'panel' };
  const mk = (i, extra) => Object.assign({}, base, { nr: 'P' + i, code: 'C' + i, elId: 'e' + i }, extra || {});
  const rows = [
    mk(1), mk(2),                                   // identyczne → razem
    mk(3, { w: 501 }),                              // inny wymiar
    mk(4, { mat: 'Dąb', matId: 'm-dab18' }),        // inny materiał
    mk(5, { edges: 'góra' }),                       // inna okleina (krawędzie)
    mk(6, { edgeColor: 'Dąb Sonoma', edgeWidth: 22 }), // inny kolor/szerokość taśmy
    mk(7, { grain: 'wzdłuż', grainDir: 0 }),        // inne usłojenie
    mk(8, { shape: 'L' }),                          // inny kształt (blat L)
    mk(9, { part: 'front', elType: 'drawer' })      // inna część (front szuflady)
  ];
  const gr = bom.groupRows(rows);
  assert.equal(gr.length, 8, 'scalone tylko dwa identyczne wiersze: ' + gr.length);
  const g = gr.find((r) => r.qty === 2);
  assert.ok(g, 'para identycznych → ×2');
  assert.deepEqual(g.elIds, ['e1', 'e2']);
  assert.deepEqual(g.nrs, ['P1', 'P2']);
  assert.deepEqual(g.codes, ['C1', 'C2']);
  // grupowanie nie mutuje wejścia
  assert.equal(rows[0].qty, undefined, 'groupRows nie mutuje oryginalnych wierszy');
});

test('S480 (3): widok BOM, HTML, tekst i CSV — „× N” z rozwinięciem elIds oraz Nr/Kodem (tooltip + szczegóły)', () => {
  const { pA, pB } = buildProject();
  const raw = bom.computeBOM().rows;
  const rawA = raw.find((r) => r.elId === pA.id);
  const rawB = raw.find((r) => r.elId === pB.id);
  // Widok (panel BOM): plakietka ×2 + tooltip + rozwijane szczegóły z elIds/Nr/Kodem
  const parts = bom.bomPartsTableHTML();
  assert.ok(parts.includes('class="bom-qty">×2'), 'widok: plakietka ×2');
  assert.ok(parts.includes('data-el-ids="' + pA.id + ',' + pB.id + '"'), 'widok: data-el-ids obu formatek');
  assert.ok(parts.includes('class="bom-grp-details"') && parts.includes('bom-grp-list'), 'widok: rozwijane szczegóły grupy');
  assert.ok(parts.includes('data-el-id="' + pA.id + '" data-nr="' + rawA.nr + '"') && parts.includes('data-el-id="' + pB.id + '" data-nr="' + rawB.nr + '"'), 'widok: pozycje szczegółów z elId i Nr');
  const partsTitle = parts.match(/title="([^"]*)"/g) || [];
  assert.ok(partsTitle.some((t) => t.includes(pA.id) && t.includes(pB.id) && t.includes(rawA.code) && t.includes(rawB.code)), 'widok: tooltip z elIds i Nr/Kod');
  const partsRaw = bom.bomPartsTableHTML(false);
  assert.ok(!partsRaw.includes('bom-grp-details') && !partsRaw.includes('data-el-ids='), 'per-sztuka: bez grupowania i elIds');
  assert.ok(partsRaw.includes('data-el-id="' + pA.id + '"') && partsRaw.includes('data-el-id="' + pB.id + '"'), 'per-sztuka: osobne wiersze z elId');

  // HTML (eksport)
  const html = bom.bomHTML();
  assert.ok(html.includes('data-el-ids="' + pA.id + ',' + pB.id + '"'), 'HTML: data-el-ids');
  assert.ok(html.includes('class="bom-elids"'), 'HTML: rozwinięcie elIds w wierszu');
  assert.ok(html.includes(pA.id) && html.includes(pB.id) && html.includes(rawA.code) && html.includes(rawB.code), 'HTML: elIds + Nr/Kody w rozwinięciu');
  const htmlRaw = bom.bomHTML(false);
  assert.ok(!htmlRaw.includes('bom-elids') && !htmlRaw.includes('data-el-ids='), 'HTML per-sztuka: bez grupowania');
  assert.ok(htmlRaw.includes(rawA.code) && htmlRaw.includes(rawB.code), 'HTML per-sztuka: osobne Kody');

  // Tekst
  const txt = bom.bomText();
  assert.ok(txt.includes('Bok ×2'), 'tekst: ×2');
  assert.ok(txt.includes(i18n.t('bom.elIds') + ': ') && txt.includes(rawA.nr + '=' + pA.id + ' (' + rawA.code + ')') && txt.includes(rawB.nr + '=' + pB.id + ' (' + rawB.code + ')'), 'tekst: rozwinięcie elIds + Nr/Kod');
  const txtRaw = bom.bomText(false);
  assert.ok(!/×2/.test(txtRaw) && !txtRaw.includes(i18n.t('bom.elIds')), 'tekst per-sztuka: bez grup');

  // CSV (grupowany): kolumny ElIds / Nr_pozycji / Kody
  const csv = bom.bomCSV();
  assert.ok(csv.split('\n').some((l) => l.includes('Okleina_szerokosc_mm;ElIds;Nr_pozycji;Kody')), 'CSV: nagłówek z ElIds/Nr_pozycji/Kody');
  const line = csv.split('\n').find((l) => l.startsWith('2;Płyta;Bok;'));
  assert.ok(line, 'CSV: grupa ×2 w jednym wierszu');
  const cols = line.split(';');
  assert.equal(cols[cols.length - 3], pA.id + ', ' + pB.id, 'CSV: ElIds');
  assert.equal(cols[cols.length - 2], rawA.nr + ', ' + rawB.nr, 'CSV: Nr_pozycji');
  assert.equal(cols[cols.length - 1], rawA.code + ', ' + rawB.code, 'CSV: Kody');
  const csvRaw = bom.bomCSV(false);
  const hdrRaw = csvRaw.split('\n').find((l) => l.startsWith('Ilosc;Element;'));
  assert.ok(hdrRaw && !hdrRaw.includes('ElIds'), 'CSV per-sztuka: nagłówek bez kolumn grup (zgodność wsteczna)');
  assert.ok(csvRaw.split('\n').filter((l) => l.includes(';Bok;')).length === 2, 'CSV per-sztuka: 2 osobne wiersze');
});

test('S480 (4): spójność z rozkrojem i etykietami (panel-ids) — ten sam Nr i Kod w BOM, grupie, cut i etykiecie', () => {
  const { pA, pB, d } = buildProject();
  const project = store.state.name;
  const b = bom.computeBOM();
  const grouped = bom.groupRows(b.rows);
  const panels = cut.collectPanels(null);
  const labels = production.panelLabels();
  const bok = grouped.find((r) => r.qty === 2 && /Bok/.test(r.name));
  for (const it of bok.items) {
    assert.equal(it.code, panelCode({ nr: it.nr, w: 560, h: 720, t: 18 }, { project }), 'Kod pozycji = panelCode (panel-ids): ' + it.nr);
    const lab = labels.find((l) => l.nr === it.nr);
    assert.ok(lab, 'etykieta cięcia dla ' + it.nr);
    assert.equal(lab.code, it.code, 'etykieta ' + it.nr + ': Kod = Kod z BOM/grupy');
    const cp = panels.find((p) => p.nr === it.nr);
    assert.ok(cp, 'rozkrój: pozycja ' + it.nr);
    assert.equal(cp.code, it.code, 'rozkrój ' + it.nr + ': Kod = Kod z BOM/grupy');
    assert.equal(cp.elId, it.elId, 'rozkrój ' + it.nr + ': elId zgodny z grupą');
  }
  // wszystkie wiersze BOM (płyty/drzwi/szuflady) mają ten sam Kod co rozkrój i etykieta
  b.rows.filter((r) => ['panel', 'door', 'drawer'].indexOf(r.elType) >= 0).forEach((r) => {
    const cp = panels.find((p) => p.nr === r.nr);
    assert.ok(cp, 'rozkrój ma pozycję ' + r.nr + ' (' + r.name + ')');
    assert.equal(cp.code, r.code, 'rozkmój/BOM: ten sam Kod dla ' + r.nr);
    const lab = labels.find((l) => l.nr === r.nr);
    assert.ok(lab && lab.code === r.code, 'etykieta/BOM: ten sam Kod dla ' + r.nr);
  });
  // szuflada: 2 boki (ta sama elId) → grupa ×2 z jednym elId i dwoma Nr/Kodami
  const drawerRows = b.rows.filter((r) => r.elId === d.id && r.part === 'bok');
  assert.equal(drawerRows.length, 2, 'szuflada: 2 wiersze boków');
  const grpDrawer = grouped.find((r) => r.elId === d.id && r.part === 'bok');
  assert.equal(grpDrawer.qty, 2, 'boki szuflady ×2');
  assert.deepEqual(grpDrawer.elIds, [d.id], 'elIds unikalne (jeden element)');
  assert.equal(grpDrawer.items.length, 2, 'items: 2 sztuki (osobne Nr/Kody)');
  assert.notEqual(grpDrawer.items[0].nr, grpDrawer.items[1].nr, 'osobne Nr pozycji');
  assert.notEqual(grpDrawer.items[0].code, grpDrawer.items[1].code, 'osobne Kody (różne Nr w kodzie)');
  // pA/pB/pC — elIds także w surowych wierszach
  assert.ok(b.rows.filter((r) => r.elId === pA.id).length === 1 && b.rows.filter((r) => r.elId === pB.id).length === 1);
});

test('S480 (5): i18n PL/EN nowych kluczy i parytet', () => {
  i18n.setLang('pl');
  const pl = ['bom.elIds', 'bom.groupDetails'].map((k) => i18n.t(k));
  i18n.setLang('en');
  const en = ['bom.elIds', 'bom.groupDetails'].map((k) => i18n.t(k));
  ['bom.elIds', 'bom.groupDetails'].forEach((k, idx) => {
    assert.notEqual(pl[idx], k, 'PL: ' + k);
    assert.notEqual(en[idx], k, 'EN: ' + k);
    assert.notEqual(pl[idx], en[idx], 'PL/EN różne: ' + k);
  });
  assert.ok(pl[1].includes('{n}') && en[1].includes('{n}'), 'groupDetails z {n}');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  i18n.setLang('pl');
});
