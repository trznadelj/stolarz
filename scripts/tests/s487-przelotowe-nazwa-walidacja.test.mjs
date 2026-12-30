// S487 (dev meble, lista-realizacji D4): „przelotowe” z nazwą i walidacją zamiast ślepego otworu.
// DRC + panel połączeń (i właściwości łącznika): konkretny powód/przeliczenie (śruba vs płyta), nazwa typu
// (np. „przelotowe M6×60 — 60 z 964 mm”) i najkrótsza poprawna opcja (wariant śruby albo inny typ łącznika).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import * as crc from '../../public/js/drc.js';
import * as bom from '../../public/js/bom.js';
import * as ca from '../../public/js/connector-actions.js';
import {
  throughFixSuggestion, throughClippedFor, throughSummaryText, drillAudit, DRILL_CLIPPED_THROUGH_MAX, THROUGH_EDGE_MAX
} from '../../public/js/drill-audit.js';
import { throughLabel, THROUGH_VARIANTS } from '../../public/js/connectors.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
function fresh() { resetStore(store); i18n.setLang('pl'); store.setRoom({ width: 4000, height: 2500, depth: 3500 }); }

test('S487 (1): najkrótsza poprawna opcja — wariant śruby (M6×80 dla krótszej płyty) albo inny typ łącznika (dla 964 mm)', () => {
  assert.equal(DRILL_CLIPPED_THROUGH_MAX, 70);
  assert.equal(THROUGH_EDGE_MAX, 70);
  assert.equal(throughLabel('thr-m6-60'), 'przelotowe M6×60');
  assert.equal(throughLabel('thr-m6-80'), 'przelotowe M6×80');
  // 964 mm — żadna śruba przelotowa nie sięga (maks. otwór w krawędzi 70 mm) → Konfirmat
  let s = throughFixSuggestion(964, 'thr-m6-60');
  assert.equal(s.kind, 'other');
  assert.equal(s.maxReach, 70);
  assert.equal(s.alt, i18n.t('hw.confirmat'));
  // 65 mm: M6×60 daje 60 mm (za mało: 60 < 64), M6×80 daje 70 mm → najkrótsza poprawna opcja: M6×80
  s = throughFixSuggestion(65, 'thr-m6-60');
  assert.equal(s.kind, 'variant');
  assert.equal(s.variantId, 'thr-m6-80');
  assert.equal(s.length, 80);
  assert.equal(s.reach, 70);
  assert.equal(s.label, 'przelotowe M6×80');
  // 62 mm: 60 mm otworu < 61 → M6×80; 60 mm: M6×60 (60 ≥ 59) wystarcza
  assert.equal(throughFixSuggestion(62, 'thr-m6-60').variantId, 'thr-m6-80');
  s = throughFixSuggestion(60, 'thr-m6-40');
  assert.equal(s.kind, 'variant');
  assert.equal(s.variantId, 'thr-m6-60');
  assert.equal(s.length, 60);
  // warianty katalogowe pozostają 40/60/80
  assert.deepEqual(THROUGH_VARIANTS.map((v) => v.length), [40, 60, 80]);
});

test('S487 (2): przycięty przelot — konkretne przeliczenie, nazwa typu i podpowiedź (komoda, Tył 964 mm)', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { noHook: true }).gid;
  const c = ca.groupConnectors(store.state.elements, gid)[0];
  ca.setConnectorType(c, 'through');
  const infos = throughClippedFor(store.state.elements);
  assert.equal(infos.length, 1, 'jeden przycięty przelot');
  const inf = infos[0];
  assert.equal(inf.connectorId, c.id);
  assert.equal(inf.panelName, 'Tył');
  assert.equal(inf.typeName, 'przelotowe M6×60', 'nazwa typu');
  assert.equal(inf.depth, 60);
  assert.equal(inf.dim, 964);
  assert.equal(inf.boltLen, 60);
  assert.equal(inf.calc, 'śruba 60 mm vs płyta 964 mm', 'przeliczenie śruba vs płyta');
  assert.ok(inf.hint.includes('brak śruby przelotowej') && inf.hint.includes('70 mm') && inf.hint.includes(i18n.t('hw.confirmat')), 'podpowiedź: ' + inf.hint);
  assert.ok(inf.text.includes(i18n.t('drc.throughClipped')) && inf.text.includes('Tył') && inf.text.includes('60 mm z 964 mm'), 'DRC: ' + inf.text);
  assert.ok(inf.text.includes('przelotowe M6×60') && inf.text.includes('śruba 60 mm vs płyta 964 mm') && inf.text.includes('najkrótsza poprawna opcja: ' + i18n.t('hw.confirmat')), 'DRC: typ + przeliczenie + opcja');
  const sum = throughSummaryText(inf);
  assert.ok(sum.startsWith('przelotowe M6×60 — 60 z 964 mm'), 'nota panelu: ' + sum);
  assert.ok(sum.includes('śruba 60 mm vs płyta 964 mm') && sum.includes('najkrótsza poprawna opcja'), 'nota panelu: przeliczenie + opcja');
  // DRC (runDRC) ma to samo: typ, przeliczenie, opcja
  const drcIss = crc.runDRC().filter((i) => i.elId === c.id && String(i.text || '').startsWith(i18n.t('drc.throughClipped')));
  assert.equal(drcIss.length, 1, 'DRC: ostrzeżenie o przyciętym przelocie');
  assert.ok(drcIss[0].text.includes('przelotowe M6×60 — 60 z 964 mm') || (drcIss[0].text.includes('przelotowe M6×60') && drcIss[0].text.includes('60 mm z 964 mm')), 'DRC: nazwa typu i wymiary');
  assert.ok(drcIss[0].text.includes('śruba 60 mm vs płyta 964 mm') && drcIss[0].text.includes('Konfirmat'), 'DRC: przeliczenie i najkrótsza poprawna opcja');
  // M6×80: nadal przycięte (70 z 964), nazwa i przeliczenie aktualizują się
  ca.setConnectorVariant(c, 'thr-m6-80');
  const inf80 = throughClippedFor(store.state.elements)[0];
  assert.equal(inf80.typeName, 'przelotowe M6×80');
  assert.equal(inf80.depth, 70);
  assert.equal(inf80.calc, 'śruba 80 mm vs płyta 964 mm');
  assert.ok(inf80.text.includes('70 mm z 964 mm') && inf80.text.includes(i18n.t('hw.confirmat')), 'M6×80: 70 z 964, nadal Konfirmat');
  // krótka listwa 40 mm — otwór faktycznie na wylot, bez diagnostyki przycięcia
  fresh();
  store.state.elements = [];
  const panel = store.newPanel({ name: 'Listwa', width: 40, height: 100, thickness: 18, materialId: 'm-white18' });
  panel.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  const ct = store.newConnection('through', { x: -20, y: 0, z: 0 }, { variant: 'thr-m6-60' });
  ct.transform = { x: -20, y: 0, z: 0, rx: 0, ry: Math.PI / 2, rz: 0 };
  store.state.elements = [panel, ct];
  assert.equal(throughClippedFor(store.state.elements).length, 0, 'listwa 40 mm: brak przycięcia');
});

test('S487 (3): panel połączeń BOM — nota „przelotowe M6×60 — 60 z 964 mm” z przeliczeniem i podpowiedzią', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { noHook: true }).gid;
  const c = ca.groupConnectors(store.state.elements, gid)[0];
  ca.setConnectorType(c, 'through');
  const pairs = bom.connectionPairs();
  const thr = pairs.pairs.find((p) => p.key === 'through');
  assert.ok(thr, 'para z przelotem w panelu połączeń');
  assert.equal(thr.name, 'przelotowe M6×60', 'nazwa typu w panelu');
  assert.ok(Array.isArray(thr.notes) && thr.notes.length === 1, 'nota przyciętego przelotu w parze');
  assert.ok(thr.notes[0].startsWith('przelotowe M6×60 — 60 z 964 mm'), 'nota: typ — głębokość z płyty: ' + thr.notes[0]);
  assert.ok(thr.notes[0].includes('śruba 60 mm vs płyta 964 mm') && thr.notes[0].includes('najkrótsza poprawna opcja: ' + i18n.t('hw.confirmat')), 'nota: przeliczenie + opcja');
  const html = bom.bomConnectionsHTML(null, 'through');
  assert.ok(html.includes('bom-joint-note') && html.includes('data-through-note="1"'), 'panel połączeń: nota przy parze');
  assert.ok(html.includes('przelotowe M6×60 — 60 z 964 mm') && html.includes('śruba 60 mm vs płyta 964 mm') && html.includes('Konfirmat'), 'panel połączeń: typ, przeliczenie, podpowiedź');
  // filtr other nie pokazuje noty przelotu, a all tak
  assert.ok(!bom.bomConnectionsHTML(null, 'confirmat').includes('data-through-note="1"'), 'filtr confirmat: bez noty przelotu');
  assert.ok(bom.bomConnectionsHTML(null, 'all').includes('data-through-note="1"'), 'all: nota przelotu');
  // po zmianie na M6×80 nota się aktualizuje
  ca.setConnectorVariant(c, 'thr-m6-80');
  const html80 = bom.bomConnectionsHTML(null, 'through');
  assert.ok(html80.includes('przelotowe M6×80 — 70 z 964 mm') && html80.includes('śruba 80 mm vs płyta 964 mm'), 'panel połączeń: M6×80 → 70 z 964');
  // BOM panel i wycena/lista zakupów nadal działają (typ w nazwie, SKU bez zmian)
  const fl = bom.fittingsList();
  assert.ok(fl.some((it) => it.key === 'through' && /M6 × 80 mm/.test(it.name)), 'fittingsList: nadal pozycja przelotowa M6 × 80 mm');
});

test('S487 (4): DRC „przelotowe tylko przez jedną płytę” — nazwa typu, przeliczenie i propozycja; i18n PL/EN', () => {
  fresh();
  store.state.elements = [];
  const p = store.newPanel({ name: 'Płyta', width: 400, height: 300, thickness: 18, materialId: 'm-white18' });
  p.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  const c = store.newConnection('through', { x: 0, y: 0, z: 9 }, { variant: 'thr-m6-60' });
  c.transform = { x: 0, y: 0, z: 9, rx: 0, ry: 0, rz: 0 };
  store.state.elements = [p, c];
  const issues = crc.runDRC().filter((i) => i.elId === c.id && String(i.text || '').startsWith(i18n.t('drc.throughOne')));
  assert.equal(issues.length, 1, 'DRC: przelotowe przez jedną płytę');
  assert.ok(issues[0].text.includes('przelotowe M6×60'), 'nazwa typu: ' + issues[0].text);
  assert.ok(issues[0].text.includes('przechodzi przez 1 płyt (potrzeba 2)'), 'przeliczenie liczby płyt');
  assert.ok(issues[0].text.includes('Konfirmat'), 'propozycja alternatywy');
  // i18n PL/EN + parytet
  const keys = ['thr.label', 'drc.throughCalc', 'drc.throughFixVariant', 'drc.throughFixOther', 'drc.throughOneCalc', 'drc.throughOneFix'];
  i18n.setLang('pl'); const pl = keys.map((k) => i18n.t(k));
  i18n.setLang('en'); const en = keys.map((k) => i18n.t(k));
  keys.forEach((k, idx) => {
    assert.notEqual(pl[idx], k, 'PL: ' + k);
    assert.notEqual(en[idx], k, 'EN: ' + k);
    assert.notEqual(pl[idx], en[idx], 'PL/EN różne: ' + k);
  });
  assert.ok(pl[0].includes('M{dia}') && pl[0].includes('{len}'), 'thr.label placeholdery');
  assert.ok(pl[1].includes('{len}') && pl[1].includes('{dim}'), 'throughCalc placeholdery');
  assert.ok(pl[2].includes('{type}') && pl[2].includes('{reach}') && pl[2].includes('{dim}'), 'throughFixVariant placeholdery');
  assert.ok(pl[3].includes('{max}') && pl[3].includes('{dim}') && pl[3].includes('{alt}'), 'throughFixOther placeholdery');
  assert.ok(pl[4].includes('{n}') && en[4].includes('{n}'), 'throughOneCalc {n}');
  assert.ok(en[0] === 'through M{dia}×{len}', 'EN type label');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  i18n.setLang('pl');
  // źródła UI: właściwości łącznika też pokazują notę przelotu; CSS noty w panelu połączeń
  const props = read('public/js/props.js');
  assert.ok(props.includes('throughClippedFor') && props.includes('throughSummaryText') && props.includes('id="c-through-hint"'), 'props.js: nota przyciętego przelotu w panelu łącznika');
  const bomSrc = read('public/js/bom.js');
  assert.ok(bomSrc.includes('throughClippedFor(all)') && bomSrc.includes('bom-joint-note') && bomSrc.includes('throughSummaryText'), 'bom.js: nota w panelu połączeń');
  const drcSrc = read('public/js/drc.js');
  assert.ok(drcSrc.includes('throughLabel(c)') && drcSrc.includes('drc.throughOneCalc'), 'drc.js: nazwa typu i przeliczenie w throughOne');
  const css = read('public/style.css');
  assert.ok(css.includes('.bom-joint-note'), 'CSS: noty przelotu w panelu połączeń');
});
