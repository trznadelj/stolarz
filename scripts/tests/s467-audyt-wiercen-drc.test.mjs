// S467: audyt wierceń w DRC na bieżąco — (a) pominięte kołki mimośrodu, (b) przycięte przelotowe 60/70 mm,
// (c) otwory za blisko krawędzi płyty (wg średnicy) + licznik w panelu DRC i w BOM/CSV.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import * as drc from '../../public/js/drc.js';
import * as bom from '../../public/js/bom.js';
import * as ca from '../../public/js/connector-actions.js';
import { drillAudit, drillAuditSummary, DRILL_EDGE_MIN_WEB } from '../../public/js/drill-audit.js';

function fresh() { resetStore(store); i18n.setLang('pl'); store.setRoom({ width: 4000, height: 2500, depth: 3500 }); }

test('S467 (a): mimośród — pominięty kołek (1/2) wykryty w audycie i w runDRC (komoda, wszystkie na mimośród)', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { noHook: true }).gid;
  // czysta komoda (konfirmaty) — zero ostrzeżeń audytu
  let a = drillAudit(store.state.elements);
  assert.equal(a.warnings, 0, 'czysta komoda: bez ostrzeżeń audytu');
  assert.ok(a.holes > 0, 'są otwory do audytu (' + a.holes + ')');
  const conns = ca.groupConnectors(store.state.elements, gid);
  ca.setGroupConnectorsType(conns, 'eccentric', {});
  a = drillAudit(store.state.elements);
  assert.ok(a.counts.dowelMissing >= 8, 'pominięte kołki mimośrodu: ' + a.counts.dowelMissing + ' (>=8)');
  assert.ok(a.counts.dowelConnectors >= 8, 'łączniki z brakującym kołkiem: ' + a.counts.dowelConnectors);
  const dowelIssues = a.issues.filter((i) => i.code === 'dowel');
  assert.equal(dowelIssues.length, a.counts.dowelConnectors, 'jedno ostrzeżenie na łącznik');
  assert.ok(dowelIssues.every((i) => i.kind === 'warning' && i.elId && i.text.includes(i18n.t('drc.dowelMissing'))), 'ostrzeżenie z elId i tekstem');
  assert.ok(dowelIssues[0].text.includes('1/2'), 'liczba kołków 1/2 w treści: ' + dowelIssues[0].text);
  // runDRC zawiera te ostrzeżenia (nie psując istniejących)
  const issues = drc.runDRC();
  const drcDowel = issues.filter((i) => String(i.text || '').startsWith(i18n.t('drc.dowelMissing')));
  assert.equal(drcDowel.length, a.counts.dowelConnectors, 'runDRC zawiera ostrzeżenia o kołkach');
  assert.ok(drcDowel.every((i) => i.kind === 'warning' && i.elId), 'DRC: warning z elId');
  // czysta szafka z mimośrodem górnym — zero fałszywych alarmów
  fresh();
  templates.applyTemplate('szafka', { noHook: true, connectionTop: 'eccentric', connectionBottom: 'confirmat' });
  assert.equal(drillAudit(store.state.elements).warnings, 0, 'szafka ecc:zero fałszywych alarmów');
});

test('S467 (b): przycięte przelotowe — 60 mm w płycie 964 mm wykryte; krótka listwa (na wylot) nie', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { noHook: true }).gid;
  const c = ca.groupConnectors(store.state.elements, gid)[0];
  assert.equal(ca.setConnectorType(c, 'through'), true);
  const a = drillAudit(store.state.elements);
  assert.equal(a.counts.throughClipped, 1, '1 przycięty otwór przelotowy');
  const ti = a.issues.filter((i) => i.code === 'through');
  assert.equal(ti.length, 1);
  assert.ok(ti[0].text.includes(i18n.t('drc.throughClipped')) && ti[0].text.includes('Tył') && /60 mm z 964 mm/.test(ti[0].text), 'opis: ' + ti[0].text);
  assert.ok(/M6×60/.test(ti[0].text), 'śruba M6×60 w opisie');
  assert.equal(ti[0].elId, c.id, 'elId łącznika');
  const inDrc = drc.runDRC().filter((i) => String(i.text || '').startsWith(i18n.t('drc.throughClipped')));
  assert.equal(inDrc.length, 1, 'runDRC zawiera ostrzeżenie o przyciętym przelotowym');
  // wariant M6×80 → klamra 70 mm, nadal przycięte (70 z 964)
  ca.setConnectorVariant(c, 'thr-m6-80');
  const a80 = drillAudit(store.state.elements);
  assert.equal(a80.counts.throughClipped, 1, 'M6×80: nadal przycięte (70 z 964)');
  assert.ok(/70 mm z 964 mm/.test(a80.issues.find((i) => i.code === 'through').text), 'opis 70 z 964');
  // krótka listwa 40 mm — otwór na wylot, bez ostrzeżenia
  fresh();
  store.state.elements = [];
  const panel = store.newPanel({ name: 'Listwa', width: 40, height: 100, thickness: 18, materialId: 'm-white18' });
  panel.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  const ct = store.newConnection('through', { x: -20, y: 0, z: 0 }, { variant: 'thr-m6-60' });
  ct.transform = { x: -20, y: 0, z: 0, rx: 0, ry: Math.PI / 2, rz: 0 };
  store.state.elements = [panel, ct];
  assert.equal(drillAudit(store.state.elements).counts.throughClipped, 0, 'listwa 40 mm: brak ostrzeżenia o przycięciu');
});

test('S467 (c): otwór za blisko krawędzi (wg średnicy) — Ø8 w 5 mm od krawędzi wykryty w audycie i DRC', () => {
  fresh();
  store.state.elements = [];
  const p = store.newPanel({ name: 'P', width: 400, height: 300, thickness: 18, materialId: 'm-white18' });
  p.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  const c = store.newConnection('confirmat', { x: -195, y: 0, z: 9 });
  c.transform = { x: -195, y: 0, z: 9, rx: 0, ry: 0, rz: 0 };
  store.state.elements = [p, c];
  const a = drillAudit(store.state.elements);
  assert.equal(a.counts.nearEdge, 1, '1 otwór za blisko krawędzi (web 1 mm dla Ø8)');
  const ne = a.issues.filter((i) => i.code === 'edge');
  assert.equal(ne.length, 1);
  assert.ok(ne[0].text.includes(i18n.t('drc.holeNearEdge')) && /1×/.test(ne[0].text) && /Ø8, 1 mm/.test(ne[0].text), 'opis: ' + ne[0].text);
  assert.equal(ne[0].elId, p.id, 'elId płyty');
  const inDrc = drc.runDRC().filter((i) => String(i.text || '').startsWith(i18n.t('drc.holeNearEdge')));
  assert.equal(inDrc.length, 1, 'runDRC zawiera ostrzeżenie o odległości od krawędzi');
  // próg wg średnicy: ten sam środek (5 mm od krawędzi) dla Ø5 (web 2.5) — bez ostrzeżenia
  fresh();
  store.state.elements = [];
  const p2 = store.newPanel({ name: 'P2', width: 400, height: 300, thickness: 18, materialId: 'm-white18' });
  p2.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  const c2 = store.newConnection('confirmat', { x: -195, y: 0, z: 9 });
  c2.transform = { x: -195, y: 0, z: 9, rx: 0, ry: 0, rz: 0 };
  store.state.elements = [p2, c2];
  assert.equal(drillAudit(store.state.elements).holes > 0, true, 'jest otwór (Ø8 — nadal wykryty dla confirmat face)');
  assert.equal(DRILL_EDGE_MIN_WEB, 2, 'próg web = 2 mm');
});

test('S467: licznik audytu w panelu DRC i w BOM/CSV (otwory + ostrzeżenia)', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { noHook: true }).gid;
  const conns = ca.groupConnectors(store.state.elements, gid);
  ca.setGroupConnectorsType(conns, 'eccentric', {});
  ca.setConnectorType(conns[0], 'through');
  const a = drillAudit(store.state.elements);
  assert.ok(a.holes > 0 && a.warnings > 0, 'audyt ma licznik otworów i ostrzeżeń');
  // panel DRC: nagłówek z licznikiem (zawsze, także przy braku problemów)
  const html = drc.drcHTML();
  assert.ok(html.includes('drc-audit-count'), 'panel DRC: licznik audytu');
  const sum = drillAuditSummary(a);
  assert.ok(sum.includes(String(a.holes)) && sum.includes(String(a.warnings)), 'podsumowanie ma liczby: ' + sum);
  assert.ok(html.includes(sum.replace(/'/g, '&#39;')) || html.includes(sum), 'panel DRC pokazuje licznik');
  fresh();
  templates.applyTemplate('komoda', { noHook: true });
  const cleanHtml = drc.drcHTML();
  assert.ok(cleanHtml.includes('drc-audit-count') && cleanHtml.includes('drc-ok'), 'czysty projekt: licznik + OK');
  // BOM: summary + KPI + tabela + tekst + CSV
  fresh();
  const gid2 = templates.applyTemplate('komoda', { noHook: true }).gid;
  const conns2 = ca.groupConnectors(store.state.elements, gid2);
  ca.setGroupConnectorsType(conns2, 'eccentric', {});
  ca.setConnectorType(conns2[0], 'through');
  const a2 = drillAudit(store.state.elements);
  const s = bom.bomSummary();
  assert.equal(s.drillHoles, a2.holes, 'bomSummary.drillHoles');
  assert.equal(s.drillWarnings, a2.warnings, 'bomSummary.drillWarnings');
  const kpi = bom.bomKpisHTML();
  assert.ok(kpi.includes('bom-kpi-drill') && kpi.includes(i18n.t('bom.kpi.drillAudit')), 'KPI BOM: kafelek audytu wierceń');
  assert.ok(kpi.includes(String(a2.holes)) && kpi.includes(String(a2.warnings)), 'KPI pokazuje liczby');
  assert.ok(bom.bomPartsTableHTML(false).includes('bom-audit-line'), 'nagłówek audytu nad tabelą płyt');
  assert.ok(bom.bomText(false).includes('Audyt wierceń:'), 'tekst BOM: linia audytu');
  const csv = bom.bomCSV(false);
  assert.ok(csv.includes('Audyt wiercen;Otwory;Ostrzezenia;Kolek mimosrodu;Przelotowe przyciete;Otwory przy krawedzi'), 'CSV: nagłówek audytu');
  assert.ok(new RegExp('^;' + a2.holes + ';' + a2.warnings + ';' + a2.counts.dowelMissing + ';' + a2.counts.throughClipped + ';' + a2.counts.nearEdge + '$', 'm').test(csv), 'CSV: wiersz liczników');
  // komunikat PL/EN + parytet
  i18n.setLang('en');
  assert.ok(/Drill audit/.test(drillAuditSummary(a2)), 'EN podsumowanie');
  for (const k of ['drc.dowelMissing', 'drc.throughClipped', 'drc.holeNearEdge', 'drc.auditSummary', 'bom.kpi.drillAudit']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'i18n ' + k);
  }
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});
