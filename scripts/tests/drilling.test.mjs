import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as drilling from '../../public/js/drilling.js';
import * as connectors from '../../public/js/connectors.js';
import * as bom from '../../public/js/bom.js';
import * as cnc from '../../public/js/cnc.js';
import { resetStore } from './helpers.mjs';

function sidePanels() {
  return store.state.elements.filter((e) => e.type === 'panel' && /^(Bok lewy|Bok prawy)$/i.test(String(e.name || '').trim()));
}

function drillSides(opts) {
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  return sidePanels().map((el) => {
    const holes = (dm[el.id] && dm[el.id].whole) || [];
    const sys = holes.filter((h) => h.type === 'system32');
    const d10 = holes.filter((h) => h.type === 'hinge-plate-10' || (h.type !== 'groove' && h.type !== 'cutout' && Math.round(h.dia || 0) === 10));
    const dxf = drilling.buildPanelDXF({ w: el.width, h: el.height, t: el.thickness, grain: 0, holes });
    return {
      el, holes, sys, d10, dxf,
      dxf5: (dxf.match(/0\nCIRCLE\n8\nDRILL_5/g) || []).length,
      dxf10: (dxf.match(/0\nCIRCLE\n8\nDRILL_10/g) || []).length
    };
  });
}

test('drilling: szafka-kuchenna - bok ma 37 otworow systemu 32 (S566 K-16: bolce podpółkowe pokrywają się z rzędem 32) + 4 x Ø10', () => {
  resetStore(store);
  templates.applyTemplate('szafka-kuchenna', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1 });
  const sides = drillSides();
  assert.equal(sides.length, 2);
  const shelf = store.state.elements.find((e) => drilling.isShelfPanel(e));
  assert.ok(shelf, 'półka w szafce');
  for (const s of sides) {
    // S178: 37 otworów systemu 32 + 2 otwory pod bolce podpółkowe na wysokości spodu półki (Ø5)
    // S270: otwory Ø5 omijają strefę zawiasu (min. 25 mm od otworu zawiasu) — 39 zamiast 41
    // S566 K-16: półka wyśrodkowana (460), spód 451 -> w układzie lokalnym 352 = otwór system32 (dedupe) — 37
    assert.equal(s.sys.length, 37, s.el.name + ': system32=' + s.sys.length);
    const shelfUnder = (shelf.transform.y - shelf.thickness / 2) - s.el.transform.y + s.el.height / 2;
    const pins = s.sys.filter((h) => Math.abs(h.y - shelfUnder) < 1.1);
    assert.equal(pins.length, 2, s.el.name + ': 2 otwory Ø5 pod bolce podpółkowe na wysokości spodu półki (' + shelfUnder + ')');
    assert.equal(s.d10.length, 4, s.el.name + ': Ø10=' + s.d10.length);
    assert.equal(s.dxf10, 4, s.el.name + ': DXF DRILL_10=' + s.dxf10);
    assert.ok(s.dxf5 >= 37, s.el.name + ': DXF DRILL_5=' + s.dxf5);
    for (const h of s.sys) {
      assert.equal(h.dia, 5);
      assert.ok(h.x === 37 || Math.abs(h.x - (s.el.width - 37)) < 0.01, 'x systemu 32: ' + h.x);
      assert.ok(h.y >= 32 - 0.01 && h.y <= s.el.height - 32 + 0.01);
    }
  }
});

test('drilling: szafka-pod-zlew - bok 720 ma 37 otworow systemu 32 (S270: strefa zawiasu; S566 K-01 boki pełne 720)', () => {
  resetStore(store);
  templates.applyTemplate('szafka-pod-zlew', { width: 800, height: 720, depth: 560 });
  const sides = drillSides();
  assert.equal(sides.length, 2);
  for (const s of sides) {
    assert.equal(s.sys.length, 37, s.el.name + ': system32=' + s.sys.length);
    assert.equal(s.d10.length, 4, s.el.name + ': Ø10=' + s.d10.length);
  }
});

test('drilling: buildPanelDXF - warstwy OUTLINE/DRILL_5/DRILL_8/DRILL_10/DRILL_15/DRILL_35/GROOVE/CUTOUT/GRAIN/LABEL', () => {
  const holes = [
    { type: 'system32', dia: 5, x: 37, y: 32 },
    { type: 'x8', dia: 8, x: 100, y: 100 },
    { type: 'hinge-plate-10', dia: 10, x: 120, y: 120 },
    { type: 'x15', dia: 15, x: 150, y: 150 },
    { type: 'hinge-cup', dia: 35, x: 200, y: 200 },
    { type: 'groove', x1: 300, y1: 0, x2: 300, y2: 400, width: 4 },
    { type: 'cutout', x0: 50, y0: 50, w: 120, h: 80, r: 10 }
  ];
  const dxf = drilling.buildPanelDXF({ nr: 'P01', name: 'Bok lewy', w: 560, h: 720, t: 18, grain: 0, holes });
  for (const layer of ['OUTLINE', 'DRILL_5', 'DRILL_8', 'DRILL_10', 'DRILL_15', 'DRILL_35', 'GROOVE', 'CUTOUT', 'GRAIN', 'LABEL']) {
    assert.ok(dxf.includes('\n2\n' + layer + '\n'), 'brak warstwy w tabeli: ' + layer);
  }
  for (const layer of ['DRILL_5', 'DRILL_8', 'DRILL_10', 'DRILL_15', 'DRILL_35']) {
    assert.ok(dxf.includes('0\nCIRCLE\n8\n' + layer + '\n'), 'brak otworu na warstwie: ' + layer);
  }
  assert.ok(dxf.includes('0\nLINE\n8\nGROOVE\n'));
  assert.ok(dxf.includes('0\nLWPOLYLINE\n8\nCUTOUT\n90\n8\n'), 'CUTOUT zaokraglony (8 wierzcholkow)');
  assert.ok(dxf.includes('0\nLINE\n8\nGRAIN\n'));
  assert.ok(dxf.includes('0\nTEXT\n8\nLABEL\n'));
  assert.ok(dxf.includes('0\nLWPOLYLINE\n8\nOUTLINE\n'));
  assert.equal(drilling.layerForHole({ dia: 5 }), 'DRILL_5');
  assert.equal(drilling.layerForHole({ dia: 8 }), 'DRILL_8');
  assert.equal(drilling.layerForHole({ dia: 10 }), 'DRILL_10');
  assert.equal(drilling.layerForHole({ dia: 15 }), 'DRILL_15');
  assert.equal(drilling.layerForHole({ dia: 35 }), 'DRILL_35');
  assert.equal(drilling.layerForHole({ type: 'groove' }), 'GROOVE');
});

test('drilling: blat z wycieciem - CUTOUT w DXF i otwor cutout w computeDrilling', () => {
  resetStore(store);
  const panel = store.newPanel({ name: 'Blat', width: 2700, height: 620, thickness: 18, materialId: 'm-sonoma18', cutout: { type: 'sink', x: 900, front: 180, w: 550, d: 400, r: 12 } });
  store.state.elements = [panel];
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: [] });
  const holes = (dm[panel.id] && dm[panel.id].whole) || [];
  const c = holes.find((h) => h.type === 'cutout');
  assert.ok(c, 'brak otworu cutout w computeDrilling');
  assert.equal(c.w, 550); assert.equal(c.h, 400); assert.equal(c.r, 12);
  const dxf = drilling.buildPanelDXF({ nr: 'P01', name: panel.name, w: panel.width, h: panel.height, t: panel.thickness, grain: 0, holes });
  assert.ok(dxf.includes('0\nLWPOLYLINE\n8\nCUTOUT\n90\n8\n'));
  assert.ok(dxf.includes('42\n0.4142135623730951\n'), 'zaokraglone narozniki CUTOUT (bulge)');
});

test('connectors: wymiarówka mimośrodu Minifix 15 — śruba Ø5×12 w licu A, tunel Ø8×34 w krawędzi B, kieszeń Ø15×14 w licu B 34 mm od krawędzi, 2 kołki', () => {
  const v = connectors.eccentricVariant('ecc-15-34');
  assert.equal(v.camDia, 15);
  assert.equal(v.camDepth, 14);
  assert.equal(v.camDist, 34);
  assert.equal(v.boltLen, 34);
  assert.equal(v.boltDia, 5);
  const spec = connectors.connectorSpec({ type: 'eccentric', variant: 'ecc-15-34' });
  assert.equal(spec.camDia, 15);
  assert.equal(spec.camDepth, 14);
  assert.equal(spec.camDist, 34);
  assert.equal(spec.tunnelDia, 8);
  assert.equal(spec.tunnelDepth, 34);
  assert.equal(spec.faceDia, 5);
  assert.equal(spec.faceDepth, 12);
  assert.equal(spec.screwDia, 5);
  assert.equal(spec.screwDepth, 12);
  assert.equal(spec.dowels.count, 2);
  assert.equal(spec.dowels.dia, 8);
  assert.equal(spec.dowels.len, 30);
  assert.equal(spec.dowels.holeDepth, 12.5); // S176: otwór kołka 12,5 mm w płycie 18 mm
  assert.equal(spec.dowels.offset, 30);
  assert.equal(connectors.DOWEL_SPEC.sku, 'belmeb-kolek-8x30');
  for (const x of connectors.ECCENTRIC_VARIANTS) {
    const s = connectors.connectorSpec({ type: 'eccentric', variant: x.id });
    assert.equal(s.camDist, 34, x.id + ': kieszeń 34 mm od krawędzi (koniec tunelu)');
    assert.equal(s.tunnelDia, 8, x.id + ': tunel Ø8 w krawędzi płyty B');
    assert.equal(s.tunnelDepth, 34, x.id + ': tunel długości 34 mm do kieszeni');
    assert.equal(s.faceDia, 5, x.id + ': śruba Ø5 w licu płyty A');
    assert.equal(s.faceDepth, 12, x.id + ': ślepy otwór 12 mm w licu');
    assert.equal(s.screwDia, 5, x.id + ': Ø5');
    assert.equal(s.screwDepth, 12, x.id + ': głębokość 12 mm');
    assert.equal(s.camDepth, x.camDepth, x.id + ': głębokość kieszeni tarczy');
  }
});

test('drilling: mimośród w narożniku (topOverlap=top) — wierzch (A): Ø5×12 + 2× Ø8 w licu; bok (B): tunel Ø8×34 + 2× Ø8 w krawędzi, kieszeń Ø15 w licu 34 mm od krawędzi', () => {
  resetStore(store);
  templates.applyTemplate('szafka', { width: 600, height: 720, depth: 560, topOverlap: 'top' });
  const els = store.state.elements;
  const top = els.find((e) => e.type === 'panel' && /^Wierzch$/i.test(e.name));
  const side = els.find((e) => e.type === 'panel' && /^Bok lewy$/i.test(e.name));
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const topAll = dm[top.id].whole;
  const topFaces = topAll.filter((h) => h.type === 'eccentric-face');
  assert.equal(topFaces.length, 4, '4 śruby Ø5×12 w licu wierzchu (płyta A)');
  assert.equal(topAll.filter((h) => h.type === 'eccentric-cam').length, 0, 'brak kieszeni na wierzchu');
  assert.equal(topAll.filter((h) => h.type === 'eccentric-tunnel').length, 0, 'brak tunelu w krawędzi wierzchu');
  assert.equal(topAll.filter((h) => h.side === 'edge' && /eccentric/.test(h.type)).length, 0, 'wierzch: brak otworów mimośrodu w krawędzi');
  for (const h of topFaces) {
    assert.equal(h.dia, 5);
    assert.equal(h.depth, 12);
    assert.equal(h.side, 'face');
    assert.equal(h.faceSign, 1, 'lico wierzchu (spód) = strona wewnętrzna');
  }
  const topDowels = topAll.filter((h) => h.type === 'dowel');
  assert.equal(topDowels.length, 8, '2 kołki × 4 mimośrody w licu wierzchu');
  for (const h of topDowels) { assert.equal(h.side, 'face'); assert.equal(h.dia, 8); assert.equal(h.depth, 12.5); }
  const sideAll = dm[side.id].whole;
  const sideTunnels = sideAll.filter((h) => h.type === 'eccentric-tunnel');
  const sideCams = sideAll.filter((h) => h.type === 'eccentric-cam');
  assert.equal(sideTunnels.length, 2, '2 tunele Ø8×34 w górnej krawędzi boku (płyta B)');
  assert.equal(sideCams.length, 2, '2 kieszenie Ø15 w wewnętrznej stronie boku');
  assert.equal(sideAll.filter((h) => h.type === 'eccentric-clear').length, 0);
  assert.equal(sideAll.filter((h) => h.type === 'eccentric-face').length, 0, 'bok (B): brak Ø5 w licu');
  for (const t of sideTunnels) {
    assert.equal(t.side, 'edge'); assert.equal(t.edge, 'top'); assert.equal(t.dia, 8); assert.equal(t.depth, 34);
  }
  for (const c of sideCams) {
    assert.equal(c.dia, 15); assert.equal(c.depth, 14); assert.equal(c.side, 'face'); assert.equal(c.faceSign, 1);
    assert.ok(Math.abs(side.height - c.y - 34) < 0.11, 'kieszeń 34 mm od górnej krawędzi boku: ' + JSON.stringify(c));
    const t = sideTunnels.find((x) => Math.abs(x.x - c.x) < 0.01 && Math.abs(x.y - side.height) < 0.01);
    assert.ok(t, 'tunel w krawędzi na osi kieszeni (ten sam x): ' + JSON.stringify(c));
  }
  const sideDowels = sideAll.filter((h) => h.type === 'dowel' && h.side === 'edge');
  assert.equal(sideDowels.length, 4, '2 kołki × 2 mimośrody w krawędzi boku');
  for (const h of sideDowels) { assert.equal(h.edge, 'top'); assert.equal(h.dia, 8); assert.equal(h.depth, 12.5); }
});

test('drilling: mimośród w narożniku (topOverlap=sides) — bok (A): Ø5×12 + 2× Ø8 w licu; wierzch (B): tunel Ø8×34 + 2× Ø8 w krawędzi, kieszeń Ø15 w licu 34 mm od krawędzi', () => {
  resetStore(store);
  templates.applyTemplate('szafka', { width: 600, height: 720, depth: 560, topOverlap: 'sides' });
  const els = store.state.elements;
  const top = els.find((e) => e.type === 'panel' && /^Wierzch$/i.test(e.name));
  const side = els.find((e) => e.type === 'panel' && /^Bok lewy$/i.test(e.name));
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const sideAll = dm[side.id].whole;
  const sFaces = sideAll.filter((h) => h.type === 'eccentric-face');
  assert.equal(sFaces.length, 2, '2 śruby Ø5×12 w licu boku (płyta A)');
  for (const h of sFaces) { assert.equal(h.dia, 5); assert.equal(h.depth, 12); assert.equal(h.side, 'face'); }
  assert.equal(sideAll.filter((h) => h.type === 'eccentric-cam').length, 0, 'bok (A): brak kieszeni');
  assert.equal(sideAll.filter((h) => h.type === 'eccentric-tunnel').length, 0, 'bok (A): brak tunelu');
  assert.equal(sideAll.filter((h) => h.type === 'dowel' && h.side === 'face').length, 4, '2 kołki × 2 mimośrody w licu boku');
  const topAll = dm[top.id].whole;
  const tunnels = topAll.filter((h) => h.type === 'eccentric-tunnel');
  const cams = topAll.filter((h) => h.type === 'eccentric-cam');
  assert.equal(tunnels.length, 4, '4 tunele Ø8×34 w bocznej krawędzi wierzchu (płyta B)');
  assert.equal(cams.length, 4, '4 kieszenie Ø15 w licu wierzchu (spód, od wnętrza)');
  for (const t of tunnels) {
    assert.equal(t.side, 'edge'); assert.equal(t.dia, 8); assert.equal(t.depth, 34);
    assert.ok(t.edge === 'left' || t.edge === 'right');
  }
  for (const c of cams) {
    assert.equal(c.dia, 15); assert.equal(c.depth, 14); assert.equal(c.faceSign, 1);
    assert.ok(Math.abs(Math.min(c.x, top.width - c.x) - 34) < 0.11, 'kieszeń 34 mm od bocznej krawędzi wierzchu: ' + JSON.stringify(c));
    const t = tunnels.find((x) => Math.abs(x.y - c.y) < 0.01 && Math.abs(x.x - (c.x < top.width / 2 ? 0 : top.width)) < 0.01);
    assert.ok(t, 'tunel w krawędzi na osi kieszeni: ' + JSON.stringify(c));
  }
  assert.equal(topAll.filter((h) => h.type === 'dowel' && h.side === 'edge').length, 8, '2 kołki × 4 mimośrody w krawędzi wierzchu');
  assert.equal(topAll.filter((h) => h.type === 'eccentric-face').length, 0, 'wierzch (B): brak Ø5 w licu');
});

test('drilling: szuflada z mimośrodem — front/dno (A): Ø5×12 + 2× Ø8 w licu; boki/tył (B): tunel Ø8×34 + 2× Ø8 w krawędzi, kieszeń Ø15 w licu 34 mm od krawędzi', () => {
  resetStore(store);
  const d = store.newDrawer({ name: 'D', width: 500, height: 150, depth: 400, openingWidth: 450, runnerLength: 400, dimsV: 2, connector: 'eccentric', connectorVariant: 'ecc-15-44', handle: true, handleModel: 'knob-black' });
  store.state.elements = [d];
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: [] });
  const front = dm[d.id].drawer.front;
  const fFaces = front.filter((h) => h.type === 'eccentric-face');
  assert.equal(fFaces.length, 4, '4 śruby Ø5×12 w licu frontu');
  for (const h of fFaces) { assert.equal(h.dia, 5); assert.equal(h.depth, 12); }
  assert.equal(front.filter((h) => h.type === 'eccentric-cam').length, 0);
  assert.equal(front.filter((h) => h.type === 'eccentric-tunnel').length, 0);
  assert.equal(front.filter((h) => h.type === 'eccentric-clear').length, 0);
  assert.equal(front.filter((h) => h.type === 'dowel').length, 8, '2 kołki × 4 mimośrody na froncie');
  const side = dm[d.id].drawer.side1;
  const sideTunnels = side.filter((h) => h.type === 'eccentric-tunnel');
  const sideCams = side.filter((h) => h.type === 'eccentric-cam');
  assert.equal(sideTunnels.length, 4, 'tunele w przedniej i dolnej krawędzi boku');
  assert.equal(sideCams.length, 4, 'kieszenie Ø15 w licu boku (przód i dół, 34 mm od krawędzi)');
  for (const t of sideTunnels) { assert.equal(t.side, 'edge'); assert.equal(t.dia, 8); assert.equal(t.depth, 34); }
  for (const c of sideCams) {
    assert.equal(c.dia, 15); assert.equal(c.depth, 14);
    const okLeft = sideTunnels.some((t) => t.edge === 'left' && Math.abs(t.y - c.y) < 0.01 && Math.abs(c.x - 34) < 0.11);
    const okBottom = sideTunnels.some((t) => t.edge === 'bottom' && Math.abs(t.x - c.x) < 0.01 && Math.abs(c.y - 34) < 0.11);
    assert.ok(okLeft || okBottom, 'kieszeń 34 mm od krawędzi na osi tunelu: ' + JSON.stringify(c));
  }
  assert.equal(side.filter((h) => h.type === 'eccentric-face').length, 2, '2 śruby Ø5×12 w licu boku (tył)');
  assert.equal(side.filter((h) => h.type === 'eccentric-clear').length, 0);
  const back = dm[d.id].drawer.back;
  const backTunnels = back.filter((h) => h.type === 'eccentric-tunnel');
  const backCams = back.filter((h) => h.type === 'eccentric-cam');
  assert.equal(backTunnels.length, 4, 'tunele Ø8×34 w krawędziach bocznych tyłu');
  assert.equal(backCams.length, 4, 'kieszenie Ø15 w licu tyłu 34 mm od krawędzi');
  for (const t of backTunnels) { assert.equal(t.dia, 8); assert.equal(t.depth, 34); }
  const backW = Math.max(...backTunnels.map((t) => t.x));
  for (const c of backCams) {
    assert.equal(c.dia, 15); assert.equal(c.depth, 14);
    const okL = backTunnels.some((t) => t.edge === 'left' && Math.abs(t.y - c.y) < 0.01 && Math.abs(c.x - 34) < 0.11);
    const okR = backTunnels.some((t) => t.edge === 'right' && Math.abs(t.y - c.y) < 0.01 && Math.abs(backW - c.x - 34) < 0.11);
    assert.ok(okL || okR, 'kieszeń 34 mm od krawędzi na osi tunelu (tył): ' + JSON.stringify(c));
  }
  assert.equal(back.filter((h) => h.type === 'dowel').length, 8);
  const bottom = dm[d.id].drawer.bottom;
  assert.equal(bottom.filter((h) => h.type === 'eccentric-face').length, 4, '4 śruby Ø5×12 w licu dna');
  assert.equal(bottom.filter((h) => h.type === 'eccentric-cam').length, 0);
  assert.equal(bottom.filter((h) => h.type === 'eccentric-tunnel').length, 0);
  const handle = front.filter((h) => h.type === 'handle');
  assert.equal(handle.length, 1, 'gałka ma 1 otwór montażowy');
  assert.equal(handle[0].x, 250);
  assert.equal(handle[0].y, 75);
});

test('drilling: uchwyty — otwory montażowe wg modelu na drzwiach, frontach wysuwanych i starych szufladach', () => {
  resetStore(store);
  const doorBar = store.newDoor({ name: 'Drzwi bar', width: 500, height: 700, hingeCount: 2, hingeSide: 'left', handle: true, handleModel: 'bar-128-black', groupId: 'g' });
  const doorKnob = store.newDoor({ name: 'Drzwi gałka', width: 500, height: 700, hingeCount: 2, hingeSide: 'left', handle: true, handleModel: 'knob-black', groupId: 'g' });
  const doorProfile = store.newDoor({ name: 'Drzwi profil', width: 500, height: 700, hingeCount: 2, hingeSide: 'left', handle: true, handleModel: 'profile-alu', groupId: 'g' });
  const doorNoHinge = store.newDoor({ name: 'Drzwi bez zawiasów', width: 500, height: 700, hingeCount: 0, hingeSide: 'left', handle: true, handleModel: 'bar-128-black', groupId: 'g' });
  const pullout = { id: store.newId(), type: 'door', doorType: 'pullout', name: 'Front wysuwany', width: 500, height: 400, thickness: 18, handle: true, handleModel: 'bar-160-steel', hingeCount: 0, groupId: 'g', transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  const oldDrawer = store.newDrawer({ name: 'Stara szuflada', width: 500, height: 150, depth: 400, handle: true, handleModel: 'bar-128-black' });
  store.state.elements = [doorBar, doorKnob, doorProfile, doorNoHinge, pullout, oldDrawer];
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: [] });
  const hBar = dm[doorBar.id].whole.filter((h) => h.type === 'handle');
  assert.equal(hBar.length, 2);
  assert.ok(Math.abs(hBar[0].x - hBar[1].x) < 0.01);
  assert.ok(Math.abs(Math.abs(hBar[0].y - hBar[1].y) - 128) < 0.11, 'rozstaw uchwytu 128 mm: ' + JSON.stringify(hBar));
  const hKnob = dm[doorKnob.id].whole.filter((h) => h.type === 'handle');
  assert.equal(hKnob.length, 1);
  assert.equal(hKnob[0].x, 470);
  assert.equal(hKnob[0].y, 315);
  assert.equal(dm[doorProfile.id].whole.filter((h) => h.type === 'handle').length, 0);
  const hNoHinge = dm[doorNoHinge.id].whole.filter((h) => h.type === 'handle');
  assert.equal(hNoHinge.length, 2);
  const hPull = dm[pullout.id].whole.filter((h) => h.type === 'handle');
  assert.equal(hPull.length, 2);
  assert.ok(Math.abs(Math.abs(hPull[0].x - hPull[1].x) - 160) < 0.11);
  assert.ok(hPull[0].y > pullout.height / 2);
  const hOld = dm[oldDrawer.id].whole.filter((h) => h.type === 'handle');
  assert.equal(hOld.length, 2);
  assert.ok(Math.abs(hOld[0].y - hOld[1].y) < 0.01);
  assert.ok(Math.abs(Math.abs(hOld[0].x - hOld[1].x) - 128) < 0.11);
});

test('BOM/CNC: otwory montażowe uchwytu są widoczne w wierszu BOM i operacjach CNC', () => {
  resetStore(store);
  const d = store.newDoor({ name: 'Drzwi', width: 500, height: 700, hingeCount: 2, hingeSide: 'left', handle: true, handleModel: 'bar-128-black' });
  store.state.elements = [d];
  const b = bom.computeBOM();
  const row = b.rows.find((r) => r.elId === d.id);
  assert.ok(row, 'brak wiersza BOM drzwi');
  const hh = (row.holes || []).filter((h) => h.type === 'handle');
  assert.equal(hh.length, 2);
  const ops = cnc.cncOperations({ nr: row.nr, name: row.name, w: row.w, h: row.h, t: row.t, holes: row.holes });
  assert.equal(ops.vdrills.filter((v) => v.type === 'handle').length, 2);
});

test('drillMapSVG: tryb mono (druk B&W) — białe tło i wyłącznie szarości', () => {
  const panel = { nr: 'P1', name: 'Bok', w: 600, h: 700, t: 18, grain: 90, holes: [
    { type: 'confirmat-face', side: 'face', faceSign: 1, dia: 8, depth: 13, x: 100, y: 100 },
    { type: 'hinge-cup', side: 'face', faceSign: 1, dia: 35, depth: 13, x: 80, y: 500 },
    { type: 'system32', side: 'face', faceSign: 1, dia: 5, depth: 12, x: 37, y: 300 },
    { type: 'groove', x1: 0, x2: 600, y1: 50, y2: 50, width: 4, depth: 8 }
  ] };
  const svg = drilling.drillMapSVG(panel, (k) => k, 'pl', { mono: true });
  assert.ok(svg.includes('fill="#ffffff"'), 'białe tło płyty');
  assert.ok(!svg.includes('#23252d') && !svg.includes('#e8e9ec'), 'brak ciemnego tła i jasnych etykiet');
  const hex = [...svg.matchAll(/(?:fill|stroke)="#([0-9a-f]{6})"/g)].map((m) => m[1]);
  assert.ok(hex.length > 0);
  hex.forEach((h) => assert.ok(h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6), 'kolor #' + h + ' nie jest szary'));
  // domyślnie (ekran) paleta kolorów bez zmian
  const svgColor = drilling.drillMapSVG(panel, (k) => k, 'pl');
  assert.ok(svgColor.includes('#23252d'), 'ekranowy wykres nadal ciemny');
});

