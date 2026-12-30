// S628 (CNC): konfigurowalne postprocesory (G-code/HPGL/BTL/WoodWop/TCN, łuki IJK, warstwy) + symulacja narzędzi (kolejność, czas).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as cnc from '../../public/js/cnc.js';
import * as drilling from '../../public/js/drilling.js';
import * as i18n from '../../public/js/i18n.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function samplePanel() {
  return {
    nr: 'P01', name: 'Bok lewy', w: 560, h: 720, t: 18, grain: 0,
    holes: [
      { type: 'system32', side: 'face', faceSign: 1, dia: 5, depth: 12, x: 37, y: 32 },
      { type: 'hinge-cup', side: 'face', faceSign: -1, dia: 35, depth: 13, x: 538.5, y: 640 },
      { type: 'confirmat-edge', side: 'edge', edge: 'left', dia: 5, depth: 34, x: 0, y: 360 },
      { type: 'groove', x1: 500, y1: 0, x2: 500, y2: 720, width: 4, depth: 8 },
      { type: 'cutout', x0: 50, y0: 50, w: 120, h: 80, r: 10, depth: 18 }
    ]
  };
}

test('S628-CNC (1): postprocesory konfigurowalne — dispatcher, HPGL, G-code IJK/warstwy/narzędzia/cale', () => {
  assert.deepEqual(cnc.CNC_POSTPROCESSORS.map((f) => f.id), ['gcode', 'hpgl', 'btl', 'woodwop', 'tcn']);
  const p = samplePanel();
  // dispatcher zwraca te same wyniki co funkcje bezpośrednie
  assert.equal(cnc.buildCNC([p], { format: 'gcode' }), cnc.buildGCode([p]));
  assert.equal(cnc.buildCNC([p], { format: 'hpgl' }), cnc.buildHPGL([p]));
  assert.equal(cnc.buildCNC([p], { format: 'btl' }), cnc.buildBTL([p]));
  assert.equal(cnc.buildCNC([p], { format: 'woodwop' }), cnc.buildWoodWop([p]));
  assert.equal(cnc.buildCNC([p], { format: 'tcn' }), cnc.buildTCN([p]));
  assert.equal(cnc.buildCNC([p], { format: 'nieznany' }), cnc.buildGCode([p]));

  // HPGL (ploter)
  const hpgl = cnc.buildHPGL([p]);
  assert.ok(hpgl.startsWith('IN;'));
  assert.ok(hpgl.includes('SP1;') && hpgl.includes('SP2;') && hpgl.includes('SP3;'), 'pióra warstw DRILL/GROOVE/CUTOUT');
  assert.ok(hpgl.includes(';LAYER DRILL') && hpgl.includes(';LAYER GROOVE') && hpgl.includes(';LAYER CUTOUT'));
  assert.ok(hpgl.includes('PU37,32;PD;CI2.5;PU;'), 'wiercenie jako okrąg HPGL');
  assert.ok(hpgl.includes('PA500,720'), 'rowek jako linia HPGL');
  assert.ok(hpgl.includes('PA170,50') && hpgl.includes('PA50,130'), 'wycięcie jako kontur HPGL');
  assert.ok(hpgl.includes(';edge drill left D=5'), 'komentarz wiercenia krawędziowego');
  assert.ok(hpgl.trimEnd().endsWith('IN;'));

  // G-code: domyślnie zgodny z RS-274 i warstwy w komentarzach
  const g = cnc.buildGCode([p]);
  assert.ok(g.includes('G21') && g.includes('G90') && g.trimEnd().endsWith('M30'));
  assert.ok(g.includes(';LAYER DRILL_5 TOOL drill-5'));
  assert.ok(g.includes(';LAYER DRILL_35 TOOL drill-35'));
  assert.ok(g.includes(';LAYER GROOVE TOOL mill-6'));
  assert.ok(g.includes(';LAYER CUTOUT TOOL mill-6'));
  assert.ok(/G0 X37 Y32/.test(g) && /G1 Z-12 F800/.test(g), 'domyślne współrzędne i posuw');
  // łuki IJK + zmiany narzędzi
  const gi = cnc.buildGCode([p], { arcs: 'IJK', toolChanges: true });
  assert.ok(gi.includes(';cutout rounded 120x80 r10'));
  assert.ok(/G3 X170 Y60 I0 J10/.test(gi), 'łuk IJK w narożniku wycięcia');
  assert.ok(/G3 X50 Y120 I0 J-10/.test(gi) && /G3 X160 Y130 I-10 J0/.test(gi), 'łuki IJK wycięcia');
  assert.ok(/T\d+ M6 ; /.test(gi), 'zmiana narzędzia T/M6');
  assert.ok(gi.includes('M6 ; Wiertło'));
  // opcje: bez warstw, cale, własny posuw
  const gn = cnc.buildGCode([p], { layers: false });
  assert.ok(!gn.includes(';LAYER '), 'layers:false usuwa komentarze warstw');
  const ginch = cnc.buildGCode([p], { units: 'inch' });
  assert.ok(ginch.includes('G20') && ginch.includes('X1.457'), 'cale (37 mm = 1.457 in)');
  const gf = cnc.buildGCode([p], { feedPlunge: 555 });
  assert.ok(gf.includes('G1 Z-12 F555'));
});

test('S628-CNC (3): warstwy DXF/CNC — DRILL_5/DRILL_35/GROOVE/CUTOUT w operacjach i DXF płyty', () => {
  const o = cnc.cncOperations(samplePanel());
  assert.deepEqual(o.vdrills.map((d) => d.layer), ['DRILL_5', 'DRILL_35']);
  assert.equal(o.hdrills[0].layer, 'DRILL_5');
  assert.equal(o.grooves[0].layer, 'GROOVE');
  assert.equal(o.cutouts[0].layer, 'CUTOUT');
  assert.equal(drilling.layerForHole({ type: 'groove' }), 'GROOVE');
  assert.equal(drilling.layerForHole({ type: 'hinge-cup', dia: 35 }), 'DRILL_35');
  const dxf = drilling.buildPanelDXF(samplePanel());
  for (const layer of ['OUTLINE', 'DRILL_5', 'DRILL_8', 'DRILL_10', 'DRILL_15', 'DRILL_35', 'GROOVE', 'CUTOUT', 'GRAIN', 'LABEL']) {
    assert.ok(dxf.includes('\n' + layer + '\n'), 'warstwa DXF: ' + layer);
  }
  assert.ok(/LWPOLYLINE[\s\S]*8\nCUTOUT/.test(dxf), 'wycięcie w DXF na warstwie CUTOUT');
});

test('S628-CNC (2): symulacja narzędzi — lista narzędzi, mapowanie otworów, kolejność i czas orientacyjny', () => {
  assert.deepEqual(cnc.CNC_TOOLS.map((t) => t.id), ['drill-5', 'drill-8', 'drill-10', 'drill-35', 'mill-6']);
  assert.equal(cnc.cncToolForOperation({ kind: 'drill', dia: 5 }).id, 'drill-5');
  assert.equal(cnc.cncToolForOperation({ kind: 'drill', dia: 6 }).id, 'drill-8', 'najmniejsze wiertło >= otwór');
  assert.equal(cnc.cncToolForOperation({ kind: 'drill', dia: 8 }).id, 'drill-8');
  assert.equal(cnc.cncToolForOperation({ kind: 'drill', dia: 10 }).id, 'drill-10');
  assert.equal(cnc.cncToolForOperation({ kind: 'drill', dia: 35 }).id, 'drill-35');
  assert.equal(cnc.cncToolForOperation({ kind: 'drill', dia: 12 }).id, 'drill-35', 'powyżej Ø10 → Ø35');
  assert.equal(cnc.cncToolForOperation({ kind: 'groove', dia: 4 }).id, 'mill-6', 'rowki frezem');
  assert.equal(cnc.cncToolForOperation({ kind: 'cutout' }).id, 'mill-6', 'wycięcia frezem');
  assert.equal(cnc.cncToolForOperation({ kind: 'drill', dia: 5 }).type, 'drill');

  const plan = cnc.cncToolPlan([samplePanel()]);
  assert.equal(plan.panels, 1);
  assert.equal(plan.totalOps, 5, '2 wiercenia pionowe + 1 krawędziowe + rowek + wycięcie');
  assert.deepEqual(plan.steps.map((s) => s.kind), ['drill', 'drill', 'drill', 'groove', 'cutout']);
  assert.deepEqual(plan.steps.map((s) => s.toolId), ['drill-5', 'drill-35', 'drill-5', 'mill-6', 'mill-6']);
  assert.deepEqual(plan.layerCounts, { DRILL_5: 2, DRILL_35: 1, GROOVE: 1, CUTOUT: 1 });
  const tools = Object.fromEntries(plan.tools.map((t) => [t.id, t]));
  assert.equal(tools['drill-5'].ops, 2);
  assert.equal(tools['drill-35'].ops, 1);
  assert.equal(tools['mill-6'].ops, 2);
  assert.ok(tools['mill-6'].dia === 6 && tools['mill-6'].type === 'mill');
  assert.ok(plan.steps.every((s, i) => s.order === i + 1 && s.estSec > 0 && s.panelNr === 'P01'));
  assert.equal(plan.totalOps, plan.steps.length);
  assert.ok(plan.totalTimeSec > 0 && plan.totalTimeSec === Math.round(plan.tools.reduce((a, t) => a + t.timeSec, 0) * 10) / 10);
  assert.match(plan.totalTimeText, /^\d+:\d{2}$/);
  // bez wierceń krawędziowych
  const planNoEdge = cnc.cncToolPlan([samplePanel()], { includeEdge: false });
  assert.equal(planNoEdge.totalOps, 4);
  assert.ok(planNoEdge.steps.every((s) => s.axis !== 'edge'));
  // więcej operacji = dłuższy czas
  const big = samplePanel();
  big.holes = big.holes.concat(Array.from({ length: 40 }, (_, i) => ({ type: 'system32', side: 'face', dia: 5, depth: 12, x: 30 + i * 10, y: 100 })));
  const planBig = cnc.cncToolPlan([big]);
  assert.ok(planBig.totalOps > plan.totalOps && planBig.totalTimeSec > plan.totalTimeSec, 'czas rośnie z liczbą operacji');
  // podgląd HTML
  const html = cnc.cncSimulationHTML([samplePanel()]);
  assert.ok(html.includes('Narzędzia:') && html.includes('Wiertło Ø35') && html.includes('Frez Ø6'));
  assert.ok(html.includes('Warstwy:') && html.includes('DRILL_35: 1') && html.includes('GROOVE: 1') && html.includes('CUTOUT: 1'));
  assert.ok(html.includes('<table') && html.includes('<th>Warstwa</th>') && html.includes('czas orientacyjny'));
  assert.ok(html.includes(plan.totalTimeText));
  assert.ok(cnc.cncSimulationHTML([]).includes('Brak operacji'));
});

test('S628-CNC: UI eksportu (HPGL + symulacja) i i18n PL/EN', () => {
  const src = read('public/js/assembly-standalone.js');
  assert.ok(src.includes('buildHPGL') && src.includes('cncSimulationHTML'), 'import nowych funkcji CNC');
  assert.ok(src.includes("data-fmt=\"hpgl\"") && src.includes('<option value="hpgl">HPGL</option>'), 'HPGL w UI eksportu');
  assert.ok(src.includes("id: 'hpgl'") && src.includes('cnc-sim'), 'format HPGL i sekcja symulacji');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['cnc.simTitle', 'cnc.simHint']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
});
