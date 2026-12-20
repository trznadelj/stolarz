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

test('drilling: szafka-kuchenna - bok ma 39 otworow systemu 32 + 4 x Ø10', () => {
  resetStore(store);
  templates.applyTemplate('szafka-kuchenna', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1 });
  const sides = drillSides();
  assert.equal(sides.length, 2);
  for (const s of sides) {
    assert.equal(s.sys.length, 39, s.el.name + ': system32=' + s.sys.length);
    assert.equal(s.d10.length, 4, s.el.name + ': Ø10=' + s.d10.length);
    assert.equal(s.dxf10, 4, s.el.name + ': DXF DRILL_10=' + s.dxf10);
    assert.ok(s.dxf5 >= 39, s.el.name + ': DXF DRILL_5=' + s.dxf5);
    for (const h of s.sys) {
      assert.equal(h.dia, 5);
      assert.ok(h.x === 37 || Math.abs(h.x - (s.el.width - 37)) < 0.01, 'x systemu 32: ' + h.x);
      assert.ok(h.y >= 32 - 0.01 && h.y <= s.el.height - 32 + 0.01);
    }
  }
});

test('drilling: szafka-pod-zlew - bok ma 38 otworow systemu 32', () => {
  resetStore(store);
  templates.applyTemplate('szafka-pod-zlew', { width: 800, height: 720, depth: 560 });
  const sides = drillSides();
  assert.equal(sides.length, 2);
  for (const s of sides) {
    assert.equal(s.sys.length, 38, s.el.name + ': system32=' + s.sys.length);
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

test('connectors: wymiarówka mimośrodu — tarcza, trzpień, otwory i przesunięcie kieszeni', () => {
  const v = connectors.eccentricVariant('ecc-15-34');
  assert.equal(v.camDia, 15);
  assert.equal(v.camDepth, 14);
  assert.equal(v.boltLen, 34);
  assert.equal(v.boltDia, 5);
  assert.equal(v.camOffset, 6);
  const spec = connectors.connectorSpec({ type: 'eccentric', variant: 'ecc-15-34' });
  assert.equal(spec.faceDia, 8);
  assert.equal(spec.faceDepth, 12);
  assert.equal(spec.edgeDia, 5);
  assert.equal(spec.edgeDepth, 34);
  assert.equal(spec.camOffset, 6);
  for (const x of connectors.ECCENTRIC_VARIANTS) {
    const s = connectors.connectorSpec({ type: 'eccentric', variant: x.id });
    assert.equal(s.edgeDepth, x.boltLen, x.id + ': głębokość otworu trzpienia');
    assert.equal(s.edgeDia, x.boltDia, x.id + ': średnica otworu trzpienia');
    assert.equal(s.camDepth, x.camDepth, x.id + ': głębokość kieszeni tarczy');
    assert.ok(s.camOffset > 0 && s.camOffset < x.camDia / 2 + s.faceDia / 2, x.id + ': przesunięcie kieszeni');
  }
  const s44 = connectors.connectorSpec({ type: 'eccentric', variant: 'ecc-15-44' });
  assert.equal(s44.edgeDia, 6);
  assert.equal(s44.edgeDepth, 44);
});

test('drilling: mimośród w narożniku (topOverlap=top) — kieszeń i Ø8 w blacie, trzpień w krawędzi boku', () => {
  resetStore(store);
  templates.applyTemplate('szafka', { width: 600, height: 720, depth: 560, topOverlap: 'top' });
  const els = store.state.elements;
  const top = els.find((e) => e.type === 'panel' && /^Wierzch$/i.test(e.name));
  const side = els.find((e) => e.type === 'panel' && /^Bok lewy$/i.test(e.name));
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const topHoles = dm[top.id].whole.filter((h) => h.type === 'eccentric-cam');
  const topBolts = dm[top.id].whole.filter((h) => h.type === 'eccentric-bolt' && h.side === 'face');
  assert.equal(topHoles.length, 4);
  assert.equal(topBolts.length, 4);
  for (const h of topHoles) {
    assert.equal(h.dia, 15);
    assert.equal(h.depth, 14);
    const edgeDist = Math.min(h.x, top.width - h.x, h.y, top.height - h.y);
    assert.ok(edgeDist >= 7.5, 'kieszeń tarczy wychodzi za krawędź płyty: ' + JSON.stringify(h));
    const match = topBolts.find((b) => Math.abs(b.y - h.y) < 0.01 && Math.abs(Math.abs(b.x - h.x) - 6) < 0.11);
    assert.ok(match, 'brak otworu Ø8 przesuniętego o camOffset: ' + JSON.stringify(h));
    assert.equal(match.dia, 8);
    assert.equal(match.depth, 12);
  }
  const sideHoles = dm[side.id].whole.filter((h) => h.type === 'eccentric-bolt' && h.side === 'edge');
  assert.equal(sideHoles.length, 2);
  for (const h of sideHoles) {
    assert.equal(h.edge, 'top');
    assert.equal(h.dia, 5);
    assert.equal(h.depth, 34);
    assert.ok(Math.abs(h.y - side.height) < 0.01, 'otwór trzpienia w krawędzi górnej boku: ' + h.y);
  }
  assert.equal(dm[side.id].whole.filter((h) => h.type === 'eccentric-cam').length, 0);
});

test('drilling: mimośród w narożniku (topOverlap=sides) — kieszeń i Ø8 w boku, trzpień w krawędzi blatu', () => {
  resetStore(store);
  templates.applyTemplate('szafka', { width: 600, height: 720, depth: 560, topOverlap: 'sides' });
  const els = store.state.elements;
  const top = els.find((e) => e.type === 'panel' && /^Wierzch$/i.test(e.name));
  const side = els.find((e) => e.type === 'panel' && /^Bok lewy$/i.test(e.name));
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const sideHoles = dm[side.id].whole;
  const cams = sideHoles.filter((h) => h.type === 'eccentric-cam');
  const bolts = sideHoles.filter((h) => h.type === 'eccentric-bolt' && h.side === 'face');
  assert.equal(cams.length, 2);
  assert.equal(bolts.length, 2);
  for (const h of cams) {
    assert.equal(h.dia, 15);
    assert.equal(h.depth, 14);
    assert.ok(side.height - h.y >= 7.5, 'kieszeń tarczy za blisko krawędzi boku: ' + h.y);
    const match = bolts.find((b) => Math.abs(b.x - h.x) < 0.01 && Math.abs(b.y - h.y - 6) < 0.11);
    assert.ok(match, 'brak otworu Ø8 przesuniętego o camOffset: ' + JSON.stringify(h));
    assert.equal(match.dia, 8);
    assert.equal(match.depth, 12);
  }
  const topEdges = dm[top.id].whole.filter((h) => h.type === 'eccentric-bolt' && h.side === 'edge');
  assert.equal(topEdges.length, 4);
  for (const h of topEdges) {
    assert.equal(h.dia, 5);
    assert.equal(h.depth, 34);
    assert.ok(h.x === 0 || Math.abs(h.x - top.width) < 0.01, 'otwór w krawędzi bocznej blatu: ' + h.x);
    assert.ok(h.depth <= top.width, 'otwór trzpienia dłuższy od blatu');
  }
});

test('drilling: szuflada z mimośrodem — otwór Ø8 + przesunięta kieszeń, trzpień wg wariantu', () => {
  resetStore(store);
  const d = store.newDrawer({ name: 'D', width: 500, height: 150, depth: 400, openingWidth: 450, runnerLength: 400, dimsV: 2, connector: 'eccentric', connectorVariant: 'ecc-15-44', handle: true, handleModel: 'knob-black' });
  store.state.elements = [d];
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: [] });
  const front = dm[d.id].drawer.front;
  const fBolts = front.filter((h) => h.type === 'eccentric-bolt' && h.side === 'face');
  const fCams = front.filter((h) => h.type === 'eccentric-cam');
  assert.equal(fBolts.length, 4);
  assert.equal(fCams.length, 4);
  for (const c of fCams) {
    const b = fBolts.find((x) => Math.abs(x.y - c.y) < 0.01 && Math.abs(Math.abs(x.x - c.x) - 6) < 0.11);
    assert.ok(b, 'kieszeń tarczy nie leży o camOffset od osi trzpienia: ' + JSON.stringify(c));
    assert.equal(c.dia, 15);
    assert.equal(c.depth, 14);
    assert.equal(b.dia, 8);
    assert.equal(b.depth, 12);
  }
  const side = dm[d.id].drawer.side1;
  const edgeFront = side.filter((h) => h.type === 'eccentric-bolt' && h.side === 'edge');
  assert.equal(edgeFront.length, 2);
  for (const h of edgeFront) { assert.equal(h.dia, 6); assert.equal(h.depth, 44); }
  const back = dm[d.id].drawer.back;
  assert.equal(back.length, 4);
  for (const h of back) { assert.equal(h.dia, 6); assert.equal(h.depth, 44); }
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
