// S458: poprawki z krytyki v2 (typ szafki / łączniki):
//  P1-1 przelotowe na płycie krawędziowej — głębokość ograniczona do długości śruby (max 70 mm), nie 964 mm;
//  P1-2 obrót zestawu + undo — pushUndo PRZED zmianą rotation (brak desync rotation);
//  P2-3 drawerMount nie wycieka z nocnej do komody; P2-4 wieszaki szafy w BOM i instrukcji;
//  P2-5 ostrzeżenie o pominiętych kołkach mimośrodu; P2-6 panelIds/pary płyt na liście połączeń.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as drilling from '../../public/js/drilling.js';
import * as cnc from '../../public/js/cnc.js';
import * as bom from '../../public/js/bom.js';
import * as steps from '../../public/js/assembly-steps.js';
import * as connectors from '../../public/js/connectors.js';
import * as ca from '../../public/js/connector-actions.js';
import * as cc from '../../public/js/cabinet-change.js';
import * as i18n from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
function fresh() { resetStore(store); i18n.setLang('pl'); store.setRoom({ width: 4000, height: 2500, depth: 3500 }); }

test('S458 P1-1: przelotowe na płycie krawędziowej — otwór w krawędzi max długość śruby (60 mm), nie 964 mm', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { noHook: true }).gid;
  const els = store.state.elements.filter((e) => e.groupId === gid);
  const conns = ca.groupConnectors(store.state.elements, gid);
  const c = conns[0];
  assert.equal(ca.setConnectorType(c, 'through'), true, 'zmiana na przelotowe');
  const dr = drilling.computeDrilling(els);
  const bok = els.find((e) => e.type === 'panel' && /Bok lewy/.test(e.name));
  const tyl = els.find((e) => e.type === 'panel' && /Tył/.test(e.name));
  const hb = (dr[bok.id].whole || []).filter((h) => String(h.type).startsWith('through'));
  const ht = (dr[tyl.id].whole || []).filter((h) => String(h.type).startsWith('through'));
  assert.equal(hb.length, 1, 'Bok lewy: otwór przelotowy w licu');
  assert.equal(hb[0].type, 'through-face');
  assert.equal(hb[0].depth, 18, 'lico: przez grubość płyty (18)');
  assert.equal(ht.length, 1, 'Tył: otwór przelotowy w krawędzi');
  assert.equal(ht[0].type, 'through-edge');
  assert.ok(ht[0].depth <= 70, 'krawędź: głębokość ≤ 70 mm (było 964+): ' + ht[0].depth);
  assert.equal(ht[0].depth, 60, 'krawędź: długość śruby M6×60');
  assert.ok(tyl.width > 500, 'płyta Tył jest długa (964) — nie wiercimy na wylot');
  // CNC: wiercenie poziome 6.5/60 (nie 964)
  const ops = cnc.cncOperations({ nr: 'P1', name: tyl.name, w: tyl.width, h: tyl.height, t: tyl.thickness, holes: dr[tyl.id].whole });
  const hd = ops.hdrills.filter((h) => String(h.type).startsWith('through'));
  assert.equal(hd.length, 1);
  assert.equal(hd[0].depth, 60, 'CNC: h-drill 60 mm');
  // wariant 80 mm: klamra 70 mm
  ca.setConnectorVariant(c, 'thr-m6-80');
  const dr2 = drilling.computeDrilling(els);
  const ht2 = (dr2[tyl.id].whole || []).filter((h) => h.type === 'through-edge');
  assert.equal(ht2[0].depth, 70, 'wariant M6×80: klamra 70 mm');
  // ograniczenie w źródle (przyszłe zmiany)
  const D = read('public/js/drilling.js');
  assert.ok(D.includes('const edgeMax = Math.min(Number(spec.length) || 60, 70);'), 'drilling: limit głębokości');
  assert.ok(D.includes('depth: Math.min(w + 6, edgeMax)') && D.includes('depth: Math.min(h + 6, edgeMax)'), 'drilling: limit w obu osiach');
});

test('S458 P1-1b: przelotowe w krótkiej listwie (40 mm) może przejść na wylot (ograniczenie do szerokości)', () => {
  fresh();
  store.state.elements = [];
  const panel = store.newPanel({ name: 'Listwa', width: 40, height: 100, thickness: 18, materialId: 'm-white18' });
  panel.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  const c = store.newConnection('through', { x: -20, y: 0, z: 0 }, { variant: 'thr-m6-60' });
  c.transform = { x: -20, y: 0, z: 0, rx: 0, ry: Math.PI / 2, rz: 0 };
  store.state.elements = [panel, c];
  const hs = drilling.connectorHolesForPanel(panel, [panel, c]).filter((h) => h.type === 'through');
  assert.equal(hs.length, 1, 'otwór w krawędzi listwy');
  assert.equal(hs[0].kind, 'edge');
  assert.equal(hs[0].depth, 46, 'listwa 40 mm: otwór na wylot 40+6');
  const dr = drilling.computeDrilling([panel, c]);
  const eh = (dr[panel.id].whole || []).filter((h) => h.type === 'through-edge');
  assert.equal(eh.length, 1);
  assert.equal(eh[0].depth, 40, 'CNC: przez całą szerokość listwy (40), nie więcej');
});

test('S458 P1-2: obrót zestawu + undo przywraca rotation=0, a zmiana typu nie obraca mebla o 90°', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { noHook: true }).gid;
  const grp0 = store.getGroup(gid);
  assert.equal(grp0.assembly.rotation || 0, 0);
  const tyl0 = store.state.elements.find((e) => e.groupId === gid && e.type === 'panel' && /Tył/.test(e.name));
  templates.rotateAssembly(gid);
  const grp1 = store.getGroup(gid);
  assert.equal(grp1.assembly.rotation, 90, 'po rotateAssembly rotation=90');
  store.undo();
  const grp2 = store.getGroup(gid);
  assert.equal(grp2.assembly.rotation || 0, 0, 'po undo rotation wraca do 0');
  const tyl2 = store.state.elements.find((e) => e.groupId === gid && e.type === 'panel' && /Tył/.test(e.name));
  assert.ok(Math.abs((tyl2.transform.ry || 0) - (tyl0.transform.ry || 0)) < 1e-6, 'po undo elementy nieobrócone');
  // zmiana typu po undo nie obraca nowych elementów o 90°
  cc.changeAssemblyKind(gid, 'szafka');
  const grp3 = store.getGroup(gid);
  assert.equal(grp3.assembly.rotation || 0, 0, 'po zmianie typu rotation nadal 0');
  const tyl3 = store.state.elements.find((e) => e.groupId === gid && e.type === 'panel' && /Tył/.test(e.name));
  assert.ok(Math.abs((tyl3.transform.ry || 0)) < 1e-6, 'płyta Tył po zmianie typu nieobrócona (ry=0), bez skoku 90°: ' + (tyl3.transform.ry || 0));
  const T = read('public/js/templates.js');
  assert.ok(T.includes('store.pushUndo();\n  grp.assembly.rotation = ((grp.assembly.rotation || 0) + 90) % 360;\n  updateAssemblyParams(groupId, {}, { noUndo: true });'), 'rotateAssembly: pushUndo przed rotacją, bez podwójnego undo');
});

test('S458 P2-3: drawerMount nie wycieka z nocnej do komody po zmianie typu (domyślne wartości szablonu)', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { noHook: true }).gid;
  cc.changeAssemblyKind(gid, 'nocna');
  const gN = store.getGroup(gid);
  assert.equal(gN.assembly.params.drawerMount, 'inset', 'nocna: domyślnie wpuszczone');
  assert.equal(store.state.elements.filter((e) => e.groupId === gid && e.type === 'drawer').every((d) => d.drawerMount === 'inset'), true, 'nocna: szuflady wpuszczone');
  cc.changeAssemblyKind(gid, 'slupek');
  assert.equal(store.getGroup(gid).assembly.params.drawerMount, undefined, 'slupek: bez odziedziczonego inset');
  cc.changeAssemblyKind(gid, 'szafa');
  cc.changeAssemblyKind(gid, 'komoda');
  const gK = store.getGroup(gid);
  assert.notEqual(gK.assembly.params.drawerMount, 'inset', 'komoda po pętli nie ma wpuszczonych szuflad');
  const drs = store.state.elements.filter((e) => e.groupId === gid && e.type === 'drawer');
  assert.ok(drs.length >= 2, 'są szuflady');
  assert.equal(drs.every((d) => d.drawerMount !== 'inset'), true, 'szuflady komody nakładane');
  // wybór użytkownika (inny niż domyślny szablonu) nadal przechodzi
  const grp = store.getGroup(gid);
  grp.assembly.params.drawerMount = 'inset';
  cc.changeAssemblyKind(gid, 'slupek');
  assert.equal(store.getGroup(gid).assembly.params.drawerMount, 'inset', 'świadomy wybór użytkownika zachowany');
});

test('S458 P2-4: wieszaki szafy trafiają do BOM i instrukcji (nie tylko do 3D)', () => {
  fresh();
  templates.applyTemplate('szafa', { noHook: true });
  const b = bom.computeBOM();
  const hangers = b.rows.filter((r) => r.kind === i18n.t('n.hanger'));
  assert.equal(hangers.length, 6, 'BOM: 6 wierszy wieszaków');
  assert.equal(hangers.every((r) => r.part === 'install' && r.elId), true, 'wiersze wieszaków z elId (podświetlenie w 3D)');
  const st = steps.buildAssemblySteps(b.rows, { hardware: b.hardware });
  const covered = new Set();
  st.forEach((s) => s.rows.forEach((r) => covered.add(r.nr)));
  assert.equal(hangers.every((r) => covered.has(r.nr)), true, 'każdy wieszak ujęty w kroku instrukcji');
  const appStep = st.find((s) => s.key === 'appliances');
  assert.ok(appStep && appStep.rows.filter((r) => r.kind === i18n.t('n.hanger')).length === 6, 'krok „AGD / akcesoria” zawiera 6 wieszaków');
  // świeża szafa z szablonu bez zmian (te same 6) i szafa z Kreatora (przesuwna) też
  assert.equal(hangers[0].name, i18n.t('n.hanger'), 'nazwa wiersza');
});

test('S458 P2-5: pominięte kołki mimośrodu przy krawędzi są raportowane (nie ciche)', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { noHook: true }).gid;
  const conns = ca.groupConnectors(store.state.elements, gid);
  assert.equal(conns.length, 12, 'komoda: 12 łączników');
  const missing = ca.missingEccentricDowels(conns, store.state.elements);
  assert.equal(missing, 8, 'przed zmianą: 8 kołków nie zmieści się przy krawędzi');
  assert.equal(ca.setGroupConnectorsType(conns, 'eccentric') > 0, true, 'zbiorcza zmiana na mimośród');
  assert.equal(ca.missingEccentricDowels(conns, store.state.elements), 8, 'po zmianie: nadal raportowane');
  let faceDowels = 0;
  store.state.elements.filter((e) => e.type === 'panel').forEach((p) => {
    faceDowels += drilling.connectorHolesForPanel(p, store.state.elements).filter((h) => h.type === 'dowel' && h.kind === 'face').length;
  });
  assert.equal(faceDowels, 16, 'lico: 16 z 24 kołków (8 pominiętych)');
  // komunikat PL/EN + użycie w panelu
  i18n.setLang('pl');
  assert.ok(/Pomini/.test(i18n.t('c.eccDowelsSkipped').replace('{n}', '8')), 'PL komunikat');
  i18n.setLang('en');
  assert.ok(/skipped/i.test(i18n.t('c.eccDowelsSkipped')), 'EN komunikat');
  const P = read('public/js/props.js');
  assert.ok(P.includes('warnEccentricDowels') && P.includes('missingEccentricDowels'), 'props: ostrzeżenie w akcji zmiany typu');
  assert.ok(read('public/js/i18n.js').includes("'c.eccDowelsSkipped': 'Pominięto kołki mimośrodu"), 'i18n PL klucz');
  assert.ok(read('public/js/i18n.js').includes("'c.eccDowelsSkipped': 'Eccentric dowels skipped"), 'i18n EN klucz');
});

test('S458 P2-6: lista połączeń pokazuje pary płyt także bez panelIds (wnioskowanie z geometrii)', () => {
  fresh();
  const gid = templates.applyTemplate('komoda', { noHook: true }).gid;
  const conns = ca.groupConnectors(store.state.elements, gid);
  assert.equal(conns.length, 12);
  // łączniki z szablonu nie mają panelIds — pary wnioskowane z wierceń (płyta A lico / płyta B krawędź)
  const labels = conns.map((c) => {
    const ids = ca.connectorPairIds(c, store.state.elements);
    assert.equal(ids.length, 2, 'para płyt dla każdego łącznika');
    return connectors.connectorPairLabel({ type: c.type, panelIds: ids }, store.state.elements);
  });
  assert.ok(/Bok lewy/.test(labels[0]) && /Tył/.test(labels[0]), 'pierwsza para: Bok lewy ↔ Tył (' + labels[0] + ')');
  assert.equal(new Set(labels).size, 6, '6 różnych par (boki ↔ Tył/Dno/Wierzch): ' + [...new Set(labels)].join(' / '));
  assert.equal(labels.every((l) => l.includes('↔')), true, 'każdy wiersz ma parę płyt');
  // jawne panelIds ma priorytet
  const withIds = Object.assign({}, conns[0], { panelIds: [conns[0].id, 'x'] });
  assert.deepEqual(ca.connectorPairIds(withIds, store.state.elements), [conns[0].id, 'x']);
  // UI listy połączeń i listy elementów korzysta z par
  const P = read('public/js/props.js');
  assert.ok(P.includes('connectorPairIds(c, store.state.elements)'), 'lista połączeń używa par płyt');
  assert.ok(P.includes('connectorPairIds(m, store.state.elements)'), 'lista elementów używa par płyt');
  const CP = read('public/js/connector-pairs.js');
  assert.ok(CP.includes('export function inferConnectorPanels'), 'moduł par płyt');
});
