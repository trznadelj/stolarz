// S620: profile krawędzi frontów (fazowanie 45°, R2, R5) + ramiak (rama z listew + płycina MDF 6 mm):
// geometria 3D, props, BOM/rozkrój (listwy + płycina MDF + frezowanie), wycena (dodatek za obróbkę), i18n.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as i18n from '../../public/js/i18n.js';
import * as frontStyle from '../../public/js/front-style.js';
import { styledFrontGroup, edgeFrontGeometry } from '../../public/js/front-geometry.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const meshCount = (o) => { let n = 0; o.traverse((c) => { if (c.isMesh) n++; }); return n; };
const bbox = (o) => new THREE.Box3().setFromObject(o);

test('S620a: model — profile krawędzi (prosta/45°/R2/R5), ramiak (rama 55 mm + płycina MDF 6 mm)', () => {
  assert.deepEqual(frontStyle.FRONT_EDGES, ['straight', 'chamfer45', 'round2', 'round5']);
  assert.equal(frontStyle.normalizeFrontEdge('chamfer45'), 'chamfer45');
  assert.equal(frontStyle.normalizeFrontEdge('bzdura'), 'straight');
  assert.equal(frontStyle.normalizeFrontStyle('ramiak'), 'ramiak');
  assert.equal(frontStyle.frontEdgeSpec('chamfer45').kind, 'chamfer');
  assert.ok(frontStyle.frontEdgeSpec('chamfer45').size >= 2, 'fazowanie 45° ~2.5 mm');
  assert.equal(frontStyle.frontEdgeSpec('round2').kind, 'round');
  assert.equal(frontStyle.frontEdgeSpec('round2').size, 2);
  assert.equal(frontStyle.frontEdgeSpec('round5').size, 5);
  assert.ok(frontStyle.frontEdgeSpec('round5').segments > frontStyle.frontEdgeSpec('round2').segments, 'R5 gładsze (więcej segmentów)');
  const rp = frontStyle.ramiakParts(597, 697, 18);
  assert.equal(rp.bars.length, 4, '4 listwy ramy');
  assert.equal(rp.frame, 55, 'rama ramiaka 55 mm');
  assert.equal(rp.panel.t, 6, 'płycina MDF 6 mm (3-6 mm)');
  assert.equal(rp.panel.w, 597 - 110, 'światło ramy w szerokości');
  assert.equal(rp.panel.h, 697 - 110, 'światło ramy w wysokości');
  assert.equal(rp.panel.z, (18 / 2 - 6) - 3, 'płycina cofnięta 6 mm od lica');
  assert.equal(rp.material, 'm-mdf6', 'płycina z materiału MDF 6 mm');
});

test('S620b: geometria 3D — fazowanie/zaokrąglenie krawędzi, ramiak rama + płycina w 3D', () => {
  const mat = new THREE.MeshStandardMaterial();
  const el = { width: 597, height: 697, thickness: 18 };
  // prosty bez profilu = null (jak dotąd)
  assert.equal(styledFrontGroup({ frontStyle: 'flat', ...el }, mat), null);
  // profil krawędzi na prostym froncie: grupa z fazą/zaokrągleniem, bbox jak front
  const sig = (extra) => {
    const g = styledFrontGroup({ frontStyle: 'flat', width: 597, height: 697, thickness: 18, ...extra }, mat);
    const pos = g.children[0].geometry.attributes.position; let s = 0;
    for (let i = 0; i < pos.count; i++) s += pos.getX(i) * 11.3 + pos.getY(i) * 5.7 + pos.getZ(i) * 2.9;
    const bb = bbox(g);
    return { sig: Math.round(s) + ':' + pos.count, w: bb.max.x - bb.min.x, h: bb.max.y - bb.min.y, t: bb.max.z - bb.min.z, edge: g.userData.frontEdge };
  };
  for (const edge of ['chamfer45', 'round2', 'round5']) {
    const g = styledFrontGroup({ ...el, frontStyle: 'flat', frontEdge: edge }, mat);
    assert.ok(g, 'grupa z profilem ' + edge);
    assert.equal(meshCount(g), 1, edge + ': 1 mesh');
    const bb = bbox(g);
    assert.ok(Math.abs(bb.max.x - bb.min.x - 597) < 0.8 && Math.abs(bb.max.y - bb.min.y - 697) < 0.8, edge + ': bbox W×H');
    assert.ok(Math.abs(bb.max.z - bb.min.z - 18) < 0.8, edge + ': bbox grubość T (jest ' + (bb.max.z - bb.min.z).toFixed(2) + ')');
    assert.ok(g.children[0].geometry.attributes.position.count > 24, edge + ': obrócona geometria (bevel), nie box');
    assert.equal(g.userData.frontEdge, edge);
  }
  const sCh = sig({ frontEdge: 'chamfer45' }), sR2 = sig({ frontEdge: 'round2' }), sR5 = sig({ frontEdge: 'round5' });
  assert.notEqual(sCh.sig, sR2.sig, 'fazowanie 45° ≠ R2');
  assert.notEqual(sR2.sig, sR5.sig, 'R2 ≠ R5');
  // ramiak: rama + cienka płycina MDF
  const rm = styledFrontGroup({ ...el, frontStyle: 'ramiak' }, mat);
  assert.ok(rm, 'grupa ramiak');
  assert.equal(meshCount(rm), 2, 'ramiak: rama + płycina');
  const bbR = bbox(rm);
  assert.ok(Math.abs(bbR.max.x - bbR.min.x - 597) < 0.8 && Math.abs(bbR.max.y - bbR.min.y - 697) < 0.8, 'ramiak bbox W×H');
  assert.ok(Math.abs(bbR.max.z - bbR.min.z - 18) < 0.8, 'ramiak bbox T');
  const pan = rm.children.find((c) => c.userData.frontPart === 'panel');
  assert.ok(pan, 'płycina w ramiaku');
  const bbP = new THREE.Box3().setFromObject(pan);
  assert.ok(Math.abs(bbP.max.x - bbP.min.x - (597 - 110)) < 0.8, 'płycina w świetle ramy (W-2×55)');
  assert.ok(Math.abs(bbP.max.z - bbP.min.z - 6) < 0.01, 'płycina MDF 6 mm');
  assert.ok(Math.abs(bbP.max.z - 3) < 0.05, 'płycina cofnięta 6 mm od lica (max z ~3)');
  assert.ok(rm.children.find((c) => c.userData.frontPart === 'frame').geometry.attributes.position.count > 24, 'rama z blatem/fazą (Extrude)');
  // ramiak z profilem krawędzi — inna geometria ramy
  const rm2 = styledFrontGroup({ ...el, frontStyle: 'ramiak', frontEdge: 'chamfer45' }, mat);
  assert.equal(rm2.userData.frontEdge, 'chamfer45');
  const sumPos = (g) => { const pos = g.children[0].geometry.attributes.position; let s = 0; for (let i = 0; i < pos.count; i++) s += pos.getX(i) * 7.1 + pos.getY(i) * 3.3 + pos.getZ(i) * 1.7; return Math.round(s); };
  assert.notEqual(sumPos(rm), sumPos(rm2), 'profil krawędzi zmienia ramę ramiaka (geometria)');
});

test('S620c: szablon/BOM/rozkrój — ramiak ma 4 listwy ramy + płycinę MDF 6 mm, frezowanie jako obróbka w liście cięcia', () => {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  store.setRoom({ width: 3000, height: 2500, depth: 3000 });
  templates.applyTemplate('szafka-wiszaca', { materialId: 'm-sonoma18', frontStyle: 'ramiak', frontEdge: 'chamfer45', finish: 'mat', underLight: false }, { atX: 0, atZ: 0, noHook: true });
  const doors = store.state.elements.filter((e) => e.type === 'door');
  assert.ok(doors.length >= 2, 'drzwi szafki');
  for (const d of doors) { assert.equal(d.frontStyle, 'ramiak'); assert.equal(d.frontEdge, 'chamfer45'); }
  const b = bom.computeBOM();
  const door = doors[0];
  const rows = b.rows.filter((r) => r.elId === door.id);
  const frameRows = rows.filter((r) => r.part === 'frame');
  const panelRows = rows.filter((r) => r.part === 'panel');
  assert.equal(frameRows.length, 4, 'BOM: 4 listwy ramy');
  assert.equal(panelRows.length, 1, 'BOM: 1 płycina MDF');
  const rp = frontStyle.ramiakParts(door.width, door.height, door.thickness || 18);
  assert.ok(frameRows.some((r) => Math.round(r.w) === rp.frame && Math.round(r.h) === Math.round(door.height)), 'listwa pionowa 55 × H');
  assert.ok(frameRows.some((r) => Math.round(r.h) === rp.frame && Math.round(r.w) === Math.round(door.width - 2 * rp.frame)), 'listwa pozioma (W-110) × 55');
  assert.ok(frameRows.every((r) => r.machining === 'fazowanie 45°'), 'frezowanie krawędzi w pozycjach ramy: ' + frameRows[0].machining);
  assert.ok(frameRows.some((r) => /listwa/.test(r.name)), 'nazwa: rama/listwa');
  assert.equal(panelRows[0].t, 6, 'BOM: płycina MDF 6 mm');
  assert.equal(panelRows[0].matId, 'm-mdf6', 'BOM: materiał m-mdf6');
  assert.ok(/płycina MDF 6 mm/.test(panelRows[0].name), 'BOM: nazwa płyciny MDF: ' + panelRows[0].name);
  assert.ok(/lakier mat/.test(panelRows[0].name), 'BOM: wykończenie na płycinie');

  // rozkrój: te same 5 pozycji na drzwi + kolumna Obrobka w CSV
  const panels = cut.collectPanels();
  const cRows = panels.filter((p) => p.elId === door.id);
  assert.equal(cRows.length, 5, 'rozkrój: 4 listwy + płycina');
  assert.equal(cRows.filter((p) => p.part === 'frame').length, 4);
  const mdfC = cRows.find((p) => p.matId === 'm-mdf6');
  assert.ok(mdfC && mdfC.t === 6, 'rozkrój: płycina MDF 6 mm');
  assert.ok(cRows.every((p) => p.machining === 'fazowanie 45°'), 'rozkrój: obróbka (fazowanie 45°) przy listwach i płycinie');
  const planAuto = cut.computeCutPlanAuto(cut.DEFAULT_KERF);
  const plan = planAuto.plan || planAuto;
  const csv = cut.cutCSV(plan);
  const header = csv.split('\n')[0];
  assert.ok(/;Obrobka/.test(header), 'CSV rozkroju: kolumna Obrobka: ' + header);
  assert.ok(/fazowanie 45°/.test(csv), 'CSV rozkroju: uwaga o frezowaniu krawędzi');
  // płaski front bez obróbki: CSV bez kolumny Obrobka (stary format)
  resetStore(store); resetStorage();
  store.setRoom({ width: 3000, height: 2500, depth: 3000 });
  templates.applyTemplate('szafka-wiszaca', { materialId: 'm-sonoma18', underLight: false }, { atX: 0, atZ: 0, noHook: true });
  const planFlat = cut.computeCutPlanAuto(cut.DEFAULT_KERF);
  const csvFlat = cut.cutCSV(planFlat.plan || planFlat);
  assert.ok(!/;Obrobka/.test(csvFlat.split('\n')[0]), 'płaski front: bez kolumny Obrobka (bez zmian formatu)');
});

test('S620d: wycena — frezowanie/ramiak dolicza obróbkę (machiningCost) i osobny materiał płyciny MDF', () => {
  const build = (params) => {
    resetStore(store); resetStorage(); i18n.setLang('pl');
    store.setRoom({ width: 3000, height: 2500, depth: 3000 });
    templates.applyTemplate('szafka-wiszaca', Object.assign({ materialId: 'm-sonoma18', underLight: false }, params), { atX: 0, atZ: 0, noHook: true });
    return bom.pricingTotals();
  };
  const flat = build({});
  assert.equal(flat.machiningCost || 0, 0, 'płaski front: brak dodatku za obróbkę');
  const chamfer = build({ frontStyle: 'flat', frontEdge: 'chamfer45' });
  assert.ok(chamfer.machiningCost > 0, 'fazowanie 45°: dodatek za obróbkę krawędzi (' + chamfer.machiningCost + ')');
  assert.ok(chamfer.direct > flat.direct, 'wycena z fazowaniem > płaska');
  const r2 = build({ frontStyle: 'flat', frontEdge: 'round2' });
  const r5 = build({ frontStyle: 'flat', frontEdge: 'round5' });
  assert.ok(r2.machiningCost > 0 && r5.machiningCost > r2.machiningCost, 'R5 droższe od R2 (więcej przejść/większy promień)');
  const milled = build({ frontStyle: 'milled', frontProfile: 'diamond', frontEdge: 'round2' });
  assert.ok(milled.machiningCost > r2.machiningCost, 'MDF frezowany (pole) + R2: wyższy dodatek niż samo R2');
  const ramiak = build({ frontStyle: 'ramiak', frontEdge: 'chamfer45', finish: 'mat' });
  assert.ok(ramiak.machiningCost > 0, 'ramiak: obróbka ramy doliczona');
  assert.ok(ramiak.matItems.some((it) => it.matId ? it.matId === 'm-mdf6' : /MDF 6/.test(it.name)), 'wycena materiału: osobna pozycja płyciny MDF 6 mm');
  assert.ok(ramiak.matItems.some((it) => it.thickness === 6 && /MDF/i.test(it.name)), 'matItems: MDF 6 mm');
  assert.ok(ramiak.direct > 0 && ramiak.gross > 0, 'wycena ramiaka policzona');
});

test('S620e: props frontu — wybór stylu, profilu frezu i profilu krawędzi; i18n PL/EN', () => {
  const P = read('public/js/props.js');
  for (const id of ['p-frontstyle', 'p-frontedge', 'p-frontprofile', 'p-frontfinish']) assert.ok(P.includes('id=\"' + id + '\"'), 'props: ' + id);
  assert.ok(P.includes("$('p-frontstyle').onchange"), 'props: obsługa zmiany stylu');
  assert.ok(P.includes("$('p-frontedge').onchange"), 'props: obsługa zmiany profilu krawędzi');
  assert.ok(P.includes("if (v === 'straight') delete el.frontEdge; else el.frontEdge = v;"), 'props: zapis frontEdge na elemencie');
  const keys = ['front.edge.straight', 'front.edge.chamfer45', 'front.edge.round2', 'front.edge.round5', 'front.bom.ramiak', 'front.bom.machine', 'front.part.frame.left', 'front.part.mdfPanel', 'kt.frontStyle.ramiak', 'p.frontStyle', 'p.frontEdge', 'p.frontFinish'];
  for (const k of keys) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'i18n PL/EN: ' + k);
    assert.notEqual(i18n.tIn(k, 'pl'), i18n.tIn(k, 'en'), 'PL/EN różne: ' + k);
  }
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});
