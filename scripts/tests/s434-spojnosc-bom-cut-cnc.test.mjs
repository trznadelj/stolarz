// S434: test spójności BOM ↔ szablony ↔ cut ↔ CNC dla wszystkich 50 szablonów
// i 4 mieszkaniowych wariantów modułów (skrzydlowa/dolna/wisząca/przesuwna z MIESZKANIE_FURNISH).
// Sprawdza: liczbę i pola płyt (BOM vs cut.collectPanels), grubości/materiały,
// okucia/prowadnice (BOM vs wiercenia computeDrilling) oraz operacje CNC (cncOperations/build*).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as drilling from '../../public/js/drilling.js';
import * as cnc from '../../public/js/cnc.js';
import * as i18n from '../../public/js/i18n.js';
import * as cabinet from '../../public/js/cabinet.js';
import { MIESZKANIE_FURNISH } from '../../public/js/rooms-data.js';

// Szablony, w których S416 dodał konfirmaty wyłącznie dla BOM/instrukcji (meble dekoracyjne:
// stół, krzesło, łóżko, łóżeczko, biurko narożne) — bez otworów pod konfirmat w wierceniach.
// Świadome uproszczenie: raportujemy, nie wymuszamy wierceń.
const BOM_ONLY_CONFIRMAT = new Set(['stol', 'krzeslo', 'lozko', 'lozeczko', 'biurko-narozne']);

function isPanelRow(r) { return r.part === 'panel' || r.part === 'front' || r.part === 'bok' || r.part === 'tył' || r.part === 'dno'; }
function isGlassDoor(el) { return el.glassFront === true || el.hingeType === 'glass' || el.materialId === 'm-glass4'; }
function isFlap(el) { return el.doorType === 'flap' || el.hingeType === 'flap'; }

function holesByType(drillMap) {
  const types = {};
  const add = (arr) => { for (const h of (arr || [])) types[h.type] = (types[h.type] || 0) + 1; };
  for (const id in drillMap) {
    const p = drillMap[id];
    if (p.drawer) { add(p.drawer.front); add(p.drawer.side1); add(p.drawer.side2); add(p.drawer.back); add(p.drawer.bottom); }
    else add(p.whole);
  }
  return types;
}

function analyzeCurrent(kind) {
  const els = store.state.elements || [];
  const b = bom.computeBOM();
  const panels = cut.collectPanels();
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const ht = holesByType(dm);
  return { els, b, panels, ht, dm };
}

function checkConsistency(label, kind, els, b, panels, ht, dm, problems) {
  const push = (msg) => problems.push(label + ': ' + msg);
  const bomRows = b.rows.filter(isPanelRow);
  const bomRect = bomRows.filter((r) => !r.poly);
  const bomPoly = bomRows.filter((r) => r.poly);
  const cutRect = panels.filter((p) => !p.poly);
  const cutPoly = panels.filter((p) => p.poly);

  // 1) Liczba formatek: BOM (bez poly) vs cut (bez poly) oraz poly vs poly
  if (bomRect.length !== cutRect.length) push('liczba płyt BOM=' + bomRect.length + ' vs cut=' + cutRect.length);
  if (bomPoly.length !== cutPoly.length) push('liczba płyt poly BOM=' + bomPoly.length + ' vs cut=' + cutPoly.length);

  // 2) Klucze: materiał + grubość + zaokrąglone wymiary (BOM ma 0,1 mm, cut całkowite mm)
  const key = (matId, t, w, h) => [matId, Math.round(Number(t) * 10) / 10, w, h].join('|');
  const bm = new Map();
  for (const r of bomRect) { const k = key(r.matId, r.t, Math.round(r.w), Math.round(r.h)); bm.set(k, (bm.get(k) || 0) + 1); }
  const cm = new Map();
  for (const p of cutRect) { const k = key(p.matId, p.t, p.w, p.h); cm.set(k, (cm.get(k) || 0) + 1); }
  for (const [k, n] of bm) if ((cm.get(k) || 0) !== n) push('BOM-only ' + k + ' ×' + n + ' (cut ' + (cm.get(k) || 0) + ')');
  for (const [k, n] of cm) if ((bm.get(k) || 0) !== n) push('cut-only ' + k + ' ×' + n + ' (BOM ' + (bm.get(k) || 0) + ')');
  for (const r of bomPoly) { // poly: cut pakuje obwiednię (prostokąt) — dopuszczalne, pola mogą się różnić
    if (!cutPoly.some((p) => p.matId === r.matId && Math.round(r.w) === p.w && Math.round(r.h) === p.h && Math.abs(p.t - r.t) < 0.05)) push('poly ' + r.name + ' bez formatek w cut');
    const bbox = (Math.round(r.w) * Math.round(r.h)) / 1e6;
    if (r.area > bbox + 0.002) push('poly ' + r.name + ': pole BOM ' + r.area + ' > obwiednia cut ' + bbox.toFixed(3));
  }

  // 3) Suma pól: BOM (prostokąty) vs cut — tolerancja na zaokrąglenie wymiarów do mm
  const sumBom = bomRect.reduce((s, r) => s + (r.w * r.h) / 1e6, 0);
  const sumCut = cutRect.reduce((s, p) => s + (p.w * p.h) / 1e6, 0);
  if (sumBom > 0 && Math.abs(sumBom - sumCut) > sumCut * 0.005 + 0.002) push('suma pól BOM=' + sumBom.toFixed(3) + ' m² vs cut=' + sumCut.toFixed(3) + ' m²');

  // 4) Tkaniny (softPanel): ani w BOM, ani w rozkroju
  const soft = els.filter((e) => e.softPanel);
  if (soft.length) {
    const softIds = new Set(soft.map((e) => e.id));
    if (b.rows.some((r) => softIds.has(r.elId))) push('softPanel w BOM');
    if (panels.some((p) => softIds.has(p.elId))) push('softPanel w rozkroju (cut)');
  }

  // 5) Okucia vs wiercenia (drillMap)
  const hw = b.hardware;
  const doors = els.filter((e) => e.type === 'door');
  const cupExpected = doors.filter((e) => !isGlassDoor(e) && !isFlap(e) && e.doorType !== 'sliding' && e.doorType !== 'pullout').reduce((s, e) => s + (e.hingeCount || 0), 0);
  const hingeBomAll = doors.filter((e) => !isFlap(e)).reduce((s, e) => s + (e.hingeCount || 0), 0);
  if ((hw.hinge || 0) !== hingeBomAll) push('BOM.hinge=' + hw.hinge + ' ≠ suma zawiasów drzwi=' + hingeBomAll);
  if ((ht['hinge-cup'] || 0) !== cupExpected) push('miseczki zawiasów (hinge-cup)=' + (ht['hinge-cup'] || 0) + ' ≠ zawiasy nie-szklane=' + cupExpected);
  if ((hw.eccentric || 0) !== (ht['eccentric-cam'] || 0)) push('BOM.eccentric=' + hw.eccentric + ' ≠ eccentric-cam=' + (ht['eccentric-cam'] || 0));
  if (BOM_ONLY_CONFIRMAT.has(kind)) {
    // Świadome uproszczenie S416: konfirmaty w BOM/instrukcji, bez pełnych wierceń (0..BOM)
    if ((ht['confirmat-face'] || 0) > (hw.confirmat || 0)) push('wiercenia konfirmatów > BOM w ' + kind + ': ' + ht['confirmat-face'] + ' > ' + hw.confirmat);
  } else if ((hw.confirmat || 0) !== (ht['confirmat-face'] || 0)) {
    push('BOM.confirmat=' + hw.confirmat + ' ≠ confirmat-face=' + (ht['confirmat-face'] || 0));
  }
  if ((ht['dowel'] || 0) !== 2 * (hw.dowel || 0)) push('dowel w wierceniach=' + (ht['dowel'] || 0) + ' ≠ 2×BOM.dowel=' + (2 * (hw.dowel || 0)));

  // Prowadnice: liczba par w BOM = liczba szuflad; wkręty prowadnic 1:1 z otworami runner
  const drawers = els.filter((e) => e.type === 'drawer');
  const runnerPairs = (b.runners || []).reduce((s, r) => s + (r.count || 0), 0);
  if (runnerPairs !== drawers.length) push('pary prowadnic w BOM=' + runnerPairs + ' ≠ szuflady=' + drawers.length);
  if ((hw.runnerScrew || 0) !== (ht['runner'] || 0)) push('BOM.runnerScrew=' + hw.runnerScrew + ' ≠ otwory runner=' + (ht['runner'] || 0));

  // Uchwyty: 2 otwory na uchwyt (poza szkłem — S229 szyba bez otworów)
  let handleUnits = 0;
  for (const e of els) {
    if (e.handle === false) continue;
    if (e.type === 'door' && e.doorType === 'sliding') continue;
    if (e.type === 'door' && isGlassDoor(e)) continue;
    if (e.type === 'door' || e.type === 'drawer') handleUnits++;
  }
  if ((ht['handle'] || 0) !== 2 * handleUnits) push('otwory uchwytów=' + (ht['handle'] || 0) + ' ≠ 2×uchwyty=' + (2 * handleUnits));

  // 6) CNC: operacje z paneli BOM (w,h, dziury) muszą odtwarzać wiercenia z drillMap
  const cncPanels = b.rows.filter((r) => r.w && r.h).map((r) => ({ nr: r.nr, name: r.name, w: r.w, h: r.h, t: r.t, grain: 0, holes: Array.isArray(r.holes) ? r.holes : [] }));
  const cncTypes = {};
  let opsTotal = 0, holesTotal = 0;
  for (const p of cncPanels) {
    const o = cnc.cncOperations(p);
    holesTotal += p.holes.length;
    opsTotal += o.vdrills.length + o.hdrills.length + o.grooves.length + o.cutouts.length;
    for (const d of o.vdrills) cncTypes[d.type] = (cncTypes[d.type] || 0) + 1;
    for (const d of o.hdrills) cncTypes[d.type] = (cncTypes[d.type] || 0) + 1;
    if (o.grooves.length) cncTypes['groove'] = (cncTypes['groove'] || 0) + o.grooves.length;
    if (o.cutouts.length) cncTypes['cutout'] = (cncTypes['cutout'] || 0) + o.cutouts.length;
  }
  if (opsTotal !== holesTotal) push('CNC: operacje=' + opsTotal + ' ≠ otwory w panelach=' + holesTotal);
  const allTypes = new Set([...Object.keys(cncTypes), ...Object.keys(ht)]);
  for (const t of allTypes) {
    const fromRows = cncTypes[t] || 0, fromMap = ht[t] || 0;
    if (fromRows !== fromMap) push('CNC ' + t + '=' + fromRows + ' ≠ wiercenia=' + fromMap);
  }
  if (cncPanels.length) {
    const btl = cnc.buildBTL(cncPanels), mpr = cnc.buildWoodWop(cncPanels), tcn = cnc.buildTCN(cncPanels), gcode = cnc.buildGCode(cncPanels);
    if (!btl.startsWith(';BTL') || !btl.trimEnd().endsWith('END')) push('CNC: niepoprawny BTL');
    if (!mpr.startsWith('<?xml') || !mpr.includes('</MPR>')) push('CNC: niepoprawny WoodWop');
    if (!tcn.length) push('CNC: pusty TCN');
    if (!gcode.length) push('CNC: pusty G-code');
  }
}

test('S434: spójność BOM↔cut↔CNC dla wszystkich 50 szablonów', () => {
  const problems = [];
  const kinds = templates.TEMPLATES.map((t) => t.kind);
  assert.equal(kinds.length, 53, 'wszystkie szablony (jest ' + kinds.length + ')'); // S629: + szafka-wiszaca-szklana; S658: + stol-stelaz
  for (const kind of kinds) {
    resetStore(store); i18n.setLang('pl'); store.setSelectedSegment(null);
    const res = templates.applyTemplate(kind, {}, { atX: 0, atZ: 0, noHook: true });
    assert.ok(res, kind + ': szablon buduje się');
    const a = analyzeCurrent(kind);
    checkConsistency(kind, kind, a.els, a.b, a.panels, a.ht, a.dm, problems);
  }
  assert.deepEqual(problems, [], 'rozjazdy BOM/cut/CNC:\n' + problems.join('\n'));
});

test('S434: spójność BOM↔cut↔CNC dla 4 mieszkaniowych wariantów modułów (mebel-generyczny)', () => {
  const problems = [];
  const variants = new Map();
  for (const f of MIESZKANIE_FURNISH) {
    if (f.cabinet && !variants.has(f.cabinet.type)) variants.set(f.cabinet.type, f);
  }
  for (const type of ['skrzydlowa', 'dolna', 'wiszaca', 'przesuwna']) {
    const f = variants.get(type);
    assert.ok(f, 'wariant modułu ' + type + ' w MIESZKANIE_FURNISH');
    resetStore(store); i18n.setLang('pl'); store.setSelectedSegment(null);
    cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, y: f.y || 0, ry: f.ry || 0, material: f.material });
    assert.ok((store.state.elements || []).length > 0, type + ': moduł buduje się');
    const a = analyzeCurrent('mieszkanie:' + type);
    checkConsistency('mieszkanie:' + type, 'mebel-generyczny', a.els, a.b, a.panels, a.ht, a.dm, problems);
  }
  assert.deepEqual(problems, [], 'rozjazdy modułów mieszkalnych:\n' + problems.join('\n'));
});

test('S434: tkaniny (softPanel) nie trafiają do rozkroju cut.js (łóżko, łóżko-pojemnik, łóżeczko, przedpokój)', () => {
  for (const kind of ['lozko', 'lozko-pojemnik', 'lozeczko', 'szafka-przedpokoj']) {
    resetStore(store); i18n.setLang('pl'); store.setSelectedSegment(null);
    templates.applyTemplate(kind, {}, { atX: 0, atZ: 0, noHook: true });
    const softIds = new Set((store.state.elements || []).filter((e) => e.softPanel).map((e) => e.id));
    assert.ok(softIds.size >= 1, kind + ': są elementy softPanel');
    const panels = cut.collectPanels();
    assert.equal(panels.some((p) => softIds.has(p.elId)), false, kind + ': softPanel nie może być w cut.collectPanels');
    const b = bom.computeBOM();
    const rows = b.rows.filter(isPanelRow);
    assert.equal(rows.some((r) => softIds.has(r.elId)), false, kind + ': softPanel nie może być w BOM');
    assert.equal(panels.length, rows.length, kind + ': liczba formatek cut = liczba płyt BOM (' + panels.length + ' vs ' + rows.length + ')');
  }
});
