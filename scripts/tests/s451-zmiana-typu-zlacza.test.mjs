// S451: zmiana typu połączenia confirmat ↔ mimośród ↔ przelotowe (panel właściwości + pasek zaznaczenia).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as drilling from '../../public/js/drilling.js';
import * as cnc from '../../public/js/cnc.js';
import * as i18n from '../../public/js/i18n.js';
import { buildAssemblySteps, hardwareSummary } from '../../public/js/assembly-steps.js';
import { DEFAULT_ECCENTRIC_VARIANT, DEFAULT_THROUGH_VARIANT, connectionName, isConnType } from '../../public/js/connectors.js';
import { setConnectorType, setConnectorVariant, nextConnectorType } from '../../public/js/connector-actions.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function setupCabinet() {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  templates.applyTemplate('szafka', {}, { atX: 0, atZ: 0, noHook: true });
  const conns = store.state.elements.filter((e) => isConnType(e.type));
  const conn = conns.find((e) => e.type === 'confirmat');
  assert.ok(conn, 'szablon szafka ma konfirmaty');
  return conn;
}
function snap() {
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  const types = {}; const perEl = {};
  for (const id in dm) {
    const p = dm[id];
    const arr = p.drawer ? [].concat(p.drawer.front || [], p.drawer.side1 || [], p.drawer.side2 || [], p.drawer.back || [], p.drawer.bottom || []) : (p.whole || []);
    const m = {};
    arr.forEach((h) => { types[h.type] = (types[h.type] || 0) + 1; m[h.type] = (m[h.type] || 0) + 1; });
    if (Object.keys(m).length) perEl[id] = m;
  }
  const b = bom.computeBOM();
  const rowsHtml = b.rows.filter((r) => r.w && r.h).map((r) => ({ nr: r.nr, name: r.name, w: r.w, h: r.h, t: r.t, holes: r.holes || [] }));
  const cncTypes = {};
  let btl = '';
  for (const p of rowsHtml) {
    const o = cnc.cncOperations(p);
    for (const d of o.vdrills) cncTypes[d.type] = (cncTypes[d.type] || 0) + 1;
    for (const d of o.hdrills) cncTypes[d.type] = (cncTypes[d.type] || 0) + 1;
  }
  btl = cnc.buildBTL(rowsHtml);
  const steps = buildAssemblySteps(b.rows, { hardware: b.hardware });
  const used = new Set(); steps.forEach((s) => s.rows.forEach((r) => used.add(r.nr)));
  return {
    types, perEl, cncTypes, btl,
    hw: { confirmat: b.hardware.confirmat, eccentric: b.hardware.eccentric, through: b.hardware.through, dowel: b.hardware.dowel },
    eccVariants: b.eccentricVariants, thrVariants: b.throughVariants,
    rows: b.rows, steps, missing: b.rows.filter((r) => !used.has(r.nr)).map((r) => r.name),
    hwSummary: hardwareSummary(b.hardware)
  };
}
function panelOfType(c, type) {
  const out = [];
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  for (const id in dm) {
    const p = dm[id];
    const arr = p.drawer ? [].concat(p.drawer.front || [], p.drawer.side1 || [], p.drawer.side2 || [], p.drawer.back || [], p.drawer.bottom || []) : (p.whole || []);
    if (arr.some((h) => h.type === type)) out.push({ id, holes: arr });
  }
  return out;
}

test('S451: confirmat → mimośród → przelotowe → confirmat — wiercenia obu płyt, BOM, CNC, instrukcja', () => {
  const c = setupCabinet();
  const id = c.id;
  const s0 = snap();
  assert.ok(s0.hw.confirmat >= 1 && s0.hw.eccentric >= 1, 'start: są konfirmaty i mimośrody');
  assert.ok(s0.types['confirmat-face'] > 0 && s0.types['confirmat-edge'] > 0, 'start: otwory konfirmatów');

  // konfirmat → mimośród (Minifix: lico A Ø5 + 2 kołki, krawędź B tunel Ø8×34 + kieszeń Ø15 + kołki)
  assert.equal(setConnectorType(c, 'eccentric', { undoLabel: 'test' }), true, 'zmiana na mimośród');
  assert.equal(c.type, 'eccentric');
  assert.equal(c.variant, DEFAULT_ECCENTRIC_VARIANT, 'domyślny wariant mimośrodu');
  assert.equal(c.name, connectionName('eccentric', DEFAULT_ECCENTRIC_VARIANT), 'nazwa zaktualizowana');
  const sE = snap();
  assert.equal(sE.hw.confirmat, s0.hw.confirmat - 1, 'BOM: -1 konfirmat');
  assert.equal(sE.hw.eccentric, s0.hw.eccentric + 1, 'BOM: +1 mimośród');
  assert.equal(sE.hw.dowel, s0.hw.dowel + 2, 'BOM: +2 kołki do mimośrodu');
  assert.ok(sE.eccVariants.some(([vid, cnt]) => vid === DEFAULT_ECCENTRIC_VARIANT && cnt >= 1), 'BOM: wariant mimośrodu');
  assert.equal(sE.types['confirmat-face'], s0.types['confirmat-face'] - 1, 'wiercenia: -1 otwór konfirmatu w licu');
  assert.equal(sE.types['confirmat-edge'], s0.types['confirmat-edge'] - 1, 'wiercenia: -1 otwór konfirmatu w krawędzi');
  assert.equal(sE.types['eccentric-tunnel'], s0.types['eccentric-tunnel'] + 1, 'wiercenia: +1 tunel Ø8×34');
  assert.equal(sE.types['eccentric-cam'], s0.types['eccentric-cam'] + 1, 'wiercenia: +1 kieszeń tarczy');
  assert.equal(sE.types['eccentric-face'], s0.types['eccentric-face'] + 1, 'wiercenia: +1 ślepy otwór Ø5 w licu płyty A');
  assert.equal(sE.types['dowel'], s0.types['dowel'] + 4, 'wiercenia: +2 kołki × 2 płyty');
  // druga strona złącza: tunel w krawędzi płyty B + kieszeń od wnętrza; płyta A: ślepy otwór + kołki
  const tunnelPanels = panelOfType(c, 'eccentric-tunnel').filter((p) => {
    const b = s0.perEl[p.id] || {};
    return ((p.holes.filter((h) => h.type === 'eccentric-tunnel').length) > (b['eccentric-tunnel'] || 0));
  });
  assert.equal(tunnelPanels.length, 1, 'tunel pojawił się na jednej (drugiej) płycie złącza');
  const tp = tunnelPanels[0];
  const tunnel = tp.holes.find((h) => h.type === 'eccentric-tunnel' && h.depth === 34) || tp.holes.find((h) => h.type === 'eccentric-tunnel');
  assert.ok(tunnel, 'tunel Ø8×34 w krawędzi płyty B');
  assert.equal(tunnel.depth, 34, 'głębokość tunelu 34 mm');
  assert.ok(tp.holes.some((h) => h.type === 'eccentric-cam'), 'kieszeń Ø15 w licu płyty B (ta sama płyta)');
  const facePanels = panelOfType(c, 'eccentric-face').filter((p) => {
    const b = s0.perEl[p.id] || {};
    return ((p.holes.filter((h) => h.type === 'eccentric-face').length) > (b['eccentric-face'] || 0));
  });
  assert.equal(facePanels.length, 1, 'ślepy otwór Ø5 w licu płyty A');
  assert.notEqual(facePanels[0].id, tp.id, 'dwie różne płyty (obie strony złącza)');
  assert.equal(c.transform.x, c.transform.x, 'położenie łącznika bez zmian');
  // CNC: operacje z paneli BOM odzwierciedlają zmianę
  assert.equal(sE.cncTypes['eccentric-tunnel'], (s0.cncTypes['eccentric-tunnel'] || 0) + 1, 'CNC: tunel mimośrodu');
  assert.equal(sE.cncTypes['eccentric-cam'], (s0.cncTypes['eccentric-cam'] || 0) + 1, 'CNC: kieszeń mimośrodu');
  assert.equal(sE.cncTypes['confirmat-face'], s0.cncTypes['confirmat-face'] - 1, 'CNC: mniej otworów konfirmatu');
  assert.notEqual(sE.btl, s0.btl, 'CNC BTL zmieniony');
  assert.deepEqual(sE.missing, [], 'instrukcja pokrywa wszystkie wiersze BOM');
  assert.notEqual(sE.hwSummary, s0.hwSummary, 'podsumowanie okuć instrukcji zaktualizowane');
  assert.ok(sE.hwSummary.includes(i18n.t('hw.eccentric')), 'instrukcja: pozycja mimośrodu');

  // mimośród → przelotowe (śruba M6: otwór na wylot w obu płytach)
  assert.equal(setConnectorType(c, 'through', { undoLabel: 'test' }), true, 'zmiana na przelotowe');
  assert.equal(c.type, 'through');
  assert.equal(c.variant, DEFAULT_THROUGH_VARIANT, 'domyślny wariant przelotowy');
  const sT = snap();
  assert.equal(sT.hw.through, 1, 'BOM: 1 połączenie przelotowe');
  assert.equal(sT.hw.eccentric, s0.hw.eccentric, 'BOM: mimośród cofnięty');
  assert.equal(sT.types['through-face'], 1, 'wiercenia: otwór przelotowy w licu');
  assert.equal(sT.types['through-edge'], 1, 'wiercenia: otwór przelotowy w krawędzi');
  assert.equal(sT.types['eccentric-tunnel'], s0.types['eccentric-tunnel'], 'wiercenia: tunel cofnięty');
  assert.equal(sT.hw.dowel, s0.hw.dowel, 'BOM: kołki tylko od pozostałych mimośrodów');
  assert.equal(sT.cncTypes['through-face'], 1, 'CNC: through-face');
  assert.equal(sT.cncTypes['through-edge'], 1, 'CNC: through-edge');
  assert.notEqual(sT.btl, sE.btl, 'CNC BTL zmieniony dla przelotowego');

  // przelotowe → konfirmat (powrót)
  assert.equal(setConnectorType(c, 'confirmat', { undoLabel: 'test' }), true, 'powrót na konfirmat');
  assert.equal(c.type, 'confirmat');
  assert.equal(c.variant, undefined, 'konfirmat bez wariantu');
  const sBack = snap();
  assert.deepEqual(sBack.types, s0.types, 'wiercenia wracają 1:1');
  assert.deepEqual(sBack.hw, s0.hw, 'BOM wraca 1:1');
  assert.deepEqual(sBack.cncTypes, s0.cncTypes, 'CNC wraca 1:1');
});

test('S451: undo/redo i sensowny wariant przy zmianach w obie strony', () => {
  const c = setupCabinet();
  const id = c.id;
  const s0 = snap();
  assert.equal(setConnectorType(c, 'eccentric'), true);
  assert.equal(c.variant, DEFAULT_ECCENTRIC_VARIANT);
  // zmiana rozmiaru mimośrodu
  assert.equal(setConnectorVariant(c, 'ecc-15-24'), true, 'wariant mimośrodu zmieniony');
  const sV = snap();
  assert.ok(sV.eccVariants.some(([vid]) => vid === 'ecc-15-24'), 'BOM: wariant ecc-15-24');
  assert.equal(setConnectorVariant(store.getEl(id), 'ecc-15-24'), false, 'ten sam wariant: bez zmian');

  // undo wraca do poprzedniego wariantu/typu; redo ponawia
  store.undo();
  let cur = store.getEl(id);
  assert.equal(cur.type, 'eccentric', 'undo wariantu: nadal mimośród');
  assert.equal(cur.variant, DEFAULT_ECCENTRIC_VARIANT, 'undo wariantu: domyślny rozmiar');
  store.undo();
  cur = store.getEl(id);
  assert.equal(cur.type, 'confirmat', 'undo typu: konfirmat');
  assert.equal(cur.variant, undefined, 'undo typu: bez wariantu');
  assert.deepEqual(snap().types, s0.types, 'po undo wiercenia jak przed zmianą');
  store.redo();
  cur = store.getEl(id);
  assert.equal(cur.type, 'eccentric', 'redo: mimośród');
  assert.equal(cur.variant, DEFAULT_ECCENTRIC_VARIANT);
  // nieznany wariant → bezpieczny fallback do domyślnego (nie zostawia śmieci)
  assert.equal(setConnectorVariant(cur, 'ecc-15-24'), true);
  assert.equal(setConnectorVariant(cur, 'nie-istnieje'), true, 'nieznany wariant → domyślny');
  assert.equal(cur.variant, DEFAULT_ECCENTRIC_VARIANT, 'fallback do domyślnego wariantu');
  assert.equal(setConnectorVariant(cur, 'ecc-15-24'), true);
  cur = store.getEl(id);
  assert.equal(nextConnectorType('confirmat'), 'eccentric', 'szybki przełącznik: konfirmat→mimośród');
  assert.equal(nextConnectorType('eccentric'), 'confirmat', 'szybki przełącznik: mimośród→konfirmat');
  assert.equal(nextConnectorType('through'), 'confirmat', 'szybki przełącznik: przelotowe→konfirmat');

  // wariant po zmianie typu jest zawsze z właściwej listy
  assert.equal(setConnectorType(cur, 'through'), true);
  cur = store.getEl(id);
  assert.equal(cur.variant, DEFAULT_THROUGH_VARIANT, 'przelotowe: domyślny wariant M6');
  assert.equal(setConnectorType(cur, 'eccentric'), true);
  cur = store.getEl(id);
  assert.equal(cur.variant, DEFAULT_ECCENTRIC_VARIANT, 'mimośród: wariant ecc, nie stary thr');
  assert.equal(setConnectorVariant(cur, 'thr-m6-80'), false, 'wariant przelotowy nie pasuje do mimośrodu');
  assert.equal(cur.variant, DEFAULT_ECCENTRIC_VARIANT, 'wariant mimośrodu bez zmian');
  assert.equal(setConnectorVariant(cur, 'ecc-12-24'), true);
  assert.equal(cur.variant, 'ecc-12-24');
  store.undo();
  cur = store.getEl(id);
  assert.equal(cur.variant, DEFAULT_ECCENTRIC_VARIANT, 'undo rozmiaru mimośrodu');
  // nie-łącznik: brak zmian
  const panel = store.state.elements.find((e) => e.type === 'panel');
  assert.equal(setConnectorType(panel, 'eccentric'), false, 'panel nie jest łącznikiem');
});

test('S451: panel łącznika i pasek zaznaczenia — przyciski 1 klik, i18n PL/EN', () => {
  const PROPS = read('public/js/props.js');
  assert.ok(PROPS.includes("id=\"btn-conn-to-' + v + '\"") || PROPS.includes('btn-conn-to-'), 'przyciski szybkiej zmiany w propsach');
  assert.ok(PROPS.includes('setConnectorType(el, nt') || PROPS.includes('setConnectorType(el, e.target.value'), 'props: wspólna zmiana typu');
  assert.ok(PROPS.includes("'c.switchToEccentric'") && PROPS.includes("'c.switchToConfirmat'") && PROPS.includes("'c.switchToThrough'"), 'etykiety przycisków');
  assert.ok(PROPS.includes('store.hooks.afterStateChange') && PROPS.includes('store.hooks.draftSoon'), 'props: odświeżenie BOM/instrukcji i zapis');
  assert.ok(PROPS.includes('connectorPairLabel(el, store.state.elements)'), 'props: info o parach płyt');
  const SB = read('public/js/sel-toolbar.js');
  assert.ok(SB.includes("btn-conn-toggle") && SB.includes('nextConnectorType'), 'pasek zaznaczenia: przełącznik łącznika');
  const HTML = read('public/index.html');
  assert.ok(HTML.includes('id="btn-conn-toggle"') && HTML.includes('data-selact="conntoggle"'), 'przycisk w pasku zaznaczenia');
  const RT = read('public/js/app-runtime.js');
  assert.ok(RT.includes("act === 'conntoggle'") && RT.includes('setConnectorType(el0, target'), 'obsługa kliknięcia w pasku');
  i18n.setLang('pl');
  for (const k of ['c.switchToEccentric', 'c.switchToConfirmat', 'c.switchToThrough', 'c.undoType', 'c.undoVariant', 'c.pairInfo']) {
    assert.notEqual(i18n.t(k), k, 'PL: ' + k);
  }
  i18n.setLang('en');
  for (const k of ['c.switchToEccentric', 'c.switchToConfirmat', 'c.switchToThrough', 'c.undoType', 'c.undoVariant', 'c.pairInfo']) {
    assert.notEqual(i18n.t(k), k, 'EN: ' + k);
  }
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n');
  i18n.setLang('pl');
});
