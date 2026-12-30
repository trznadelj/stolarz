// S414: import DXF 2D → płyty (LWPOLYLINE, POLYLINE+VERTEX, prostokąty z 4 linii LINE, TEXT = nazwy; skala $INSUNITS).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as dp from '../../public/js/dxf-panels.js';
import * as importMenu from '../../public/js/import-menu.js';
import { parseDXF } from '../../public/js/plan-dxf-import.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();

const hdr = (units) => ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', String(units), '0', 'ENDSEC'];
const ent = (body) => ['0', 'SECTION', '2', 'ENTITIES'].concat(body, ['0', 'ENDSEC', '0', 'EOF']);
const lwRect = (layer, x0, y0, x1, y1) => ['0', 'LWPOLYLINE', '8', layer, '90', '4', '70', '1',
  '10', String(x0), '20', String(y0), '10', String(x1), '20', String(y0), '10', String(x1), '20', String(y1), '10', String(x0), '20', String(y1)];
const lwPoly = (layer, pts) => ['0', 'LWPOLYLINE', '8', layer, '90', String(pts.length), '70', '1'].concat(
  pts.flatMap((p) => ['10', String(p[0]), '20', String(p[1])]));
const polyRect = (layer, x0, y0, x1, y1) => ['0', 'POLYLINE', '8', layer, '70', '1'].concat(
  [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].flatMap((p) => ['0', 'VERTEX', '8', layer, '10', String(p[0]), '20', String(p[1])]),
  ['0', 'SEQEND']);
const linesRect = (layer, x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].flatMap(([a, b, c, d]) =>
  ['0', 'LINE', '8', layer, '10', String(a), '20', String(b), '11', String(c), '21', String(d)]);
const textEnt = (layer, x, y, s) => ['0', 'TEXT', '8', layer, '10', String(x), '20', String(y), '40', '20', '1', s];

const DXF = hdr(4).concat(ent([
  ...lwRect('PLYTA', 100, 50, 700, 350), ...textEnt('OPIS', 200, 180, 'Bok lewy'),
  ...polyRect('PLYTA', 800, 50, 1200, 400),
  ...linesRect('PLYTA', 0, 0, 400, 200), ...textEnt('OPIS', 150, 100, 'Półka'),
  '0', 'ARC', '8', 'PLYTA', '10', '0', '20', '0', '40', '50', '50', '0', '51', '90'
])).join('\n');

test('S414: DXF — LWPOLYLINE, POLYLINE+VERTEX, 4×LINE i TEXT jako nazwy; łuk pominięty', () => {
  resetStore(store);
  i18n.setLang('pl');
  const r = dp.parseDxfPanels(DXF);
  assert.equal(r.units, 4, ':INSUNITS=4 (mm)');
  assert.equal(r.scale, 1);
  assert.equal(r.panels.length, 3, '3 prostokąty: LWPOLYLINE + POLYLINE + 4×LINE');
  const [a, b, c] = r.panels;
  assert.equal(a.kind, 'rect'); assert.equal(a.name, 'Bok lewy', 'TEXT w obrysie → nazwa płyty');
  assert.equal(a.textName, true);
  assert.equal(Math.round(a.x1 - a.x0), 600); assert.equal(Math.round(a.y1 - a.y0), 300);
  assert.equal(a.layer, 'PLYTA');
  assert.equal(b.kind, 'rect');
  assert.equal(Math.round(b.x1 - b.x0), 400); assert.equal(Math.round(b.y1 - b.y0), 350, 'POLYLINE z VERTEX');
  assert.equal(b.name, 'Płyta 2', 'brak TEXT → „Płyta N”');
  assert.equal(c.kind, 'rect');
  assert.equal(Math.round(c.x1 - c.x0), 400); assert.equal(Math.round(c.y1 - c.y0), 200, 'prostokąt z 4 linii LINE');
  assert.equal(c.name, 'Półka', 'TEXT przypisany do właściwego obrysu');
  assert.equal(r.counts.arcs, 1, 'łuk policzony jako pominięty');
  assert.equal(r.counts.texts, 2);
  assert.ok(r.layers.includes('PLYTA'));
});

test('S414: polilinia zamknięta nie-prostokątna → płyta poly (el.poly), otwarta polilinia pomijana', () => {
  resetStore(store);
  const trapez = [[0, 0], [600, 0], [500, 300], [100, 300]];
  const open = ['0', 'LWPOLYLINE', '8', 'PLYTA', '90', '3', '70', '0', '10', '0', '20', '0', '10', '100', '20', '0', '10', '100', '20', '100'];
  const circle = ['0', 'CIRCLE', '8', 'PLYTA', '10', '900', '20', '900', '40', '200'];
  const dxf = hdr(4).concat(ent([...lwPoly('PLYTA', trapez), ...open, ...circle])).join('\n');
  const r = dp.parseDxfPanels(dxf);
  assert.equal(r.panels.length, 1, 'tylko zamknięta polilinia → płyta');
  const p = r.panels[0];
  assert.equal(p.kind, 'poly', 'trapez → płyta poly');
  assert.equal(p.points.length, 4);
  assert.equal(Math.round(p.x1 - p.x0), 600); assert.equal(Math.round(p.y1 - p.y0), 300);
  assert.equal(p.name, 'Płyta 1');
  assert.equal(r.counts.openPolylines, 1, 'otwarta polilinia pominięta');
  assert.equal(r.counts.circles, 1, 'koło pominięte');
  // obrócony kwadrat (4 punkty, krawędzie ukośne) → poly, nie rect
  const rot = [[0, 0], [300, 300], [0, 600], [-300, 300]];
  assert.equal(dp.rectFromLoop(rot.map((q) => ({ x: q[0], y: q[1] }))), null, 'obrócony kwadrat → nie prostokąt');
  const ax = dp.rectFromLoop([[0, 0], [400, 0], [400, 200], [0, 200]].map((q) => ({ x: q[0], y: q[1] })));
  assert.ok(ax && ax.x1 === 400 && ax.y1 === 200, 'prostokąt osiowy wykryty');
  // import do projektu: płyta poly ma el.poly (lokalne punkty) i bbox w width/height
  const res = dp.importDxfPanelsText(dxf);
  assert.equal(res.ok, true);
  assert.equal(res.imported, 1);
  const el = (store.state.elements || [])[0];
  assert.ok(Array.isArray(el.poly) && el.poly.length === 4, 'płyta poly z el.poly');
  assert.equal(el.width, 600); assert.equal(el.height, 300);
  assert.equal(el.importSrc, 'dxf');
  const bb = el.poly.reduce((m, q) => ({ x0: Math.min(m.x0, q[0]), x1: Math.max(m.x1, q[0]), y0: Math.min(m.y0, q[1]), y1: Math.max(m.y1, q[1]) }), { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 });
  assert.ok(Math.abs((bb.x1 - bb.x0) - 600) < 0.5 && Math.abs((bb.y1 - bb.y0) - 300) < 0.5, 'obrys lokalny = gabaryt płyty');
});

test('S414: skala z $INSUNITS — cale (×25,4) i cm (×10) przeliczane na mm; brak jednostek = mm', () => {
  const inch = hdr(1).concat(ent([...lwRect('PLYTA', 0, 0, 10, 4), ...textEnt('OPIS', 2, 2, 'Calowa')])).join('\n');
  const ri = dp.parseDxfPanels(inch);
  assert.equal(ri.units, 1);
  assert.equal(ri.scale, 25.4);
  const pi = ri.panels[0];
  assert.ok(Math.abs((pi.x1 - pi.x0) - 254) < 0.01, '10 cali = 254 mm (jest ' + (pi.x1 - pi.x0) + ')');
  assert.ok(Math.abs((pi.y1 - pi.y0) - 101.6) < 0.01, '4 cale = 101,6 mm');
  assert.equal(pi.name, 'Calowa');
  const cm = hdr(5).concat(ent([...lwRect('PLYTA', 0, 0, 100, 50)])).join('\n');
  const rc = dp.parseDxfPanels(cm);
  assert.equal(rc.scale, 10);
  assert.equal(Math.round(rc.panels[0].x1 - rc.panels[0].x0), 1000);
  assert.equal(Math.round(rc.panels[0].y1 - rc.panels[0].y0), 500);
  // nadpisanie skali ręcznie (opts.scale)
  const ro = dp.parseDxfPanels(cm, { scale: 1 });
  assert.equal(Math.round(ro.panels[0].x1 - ro.panels[0].x0), 100, 'opts.scale nadpisuje $INSUNITS');
  const none = hdr(0).concat(ent([...lwRect('PLYTA', 0, 0, 500, 300)])).join('\n');
  const rn = dp.parseDxfPanels(none);
  assert.equal(rn.scale, 1, 'brak $INSUNITS → mm');
  assert.equal(Math.round(rn.panels[1 - 1].x1 - 0), 500);
});

test('S414: import DXF do projektu — grupa „Import DXF”, płyty poziomo, materiał z warstwy/nazwy, wyśrodkowane', () => {
  resetStore(store);
  store.setSelectedSegment(null);
  i18n.setLang('pl');
  const dxf = hdr(4).concat(ent([
    ...lwRect('DĄB SONOMA', 100, 50, 700, 350), ...textEnt('OPIS', 200, 180, 'Bok lewy'),
    ...linesRect('PLYTA', 0, 0, 400, 200), ...textEnt('OPIS', 150, 100, 'Półka'),
    ...lwRect('PLYTA', 800, 0, 1000, 100)
  ])).join('\n');
  const res = dp.importDxfPanelsText(dxf);
  assert.equal(res.ok, true);
  assert.equal(res.imported, 3, '3 płyty');
  const els = store.state.elements || [];
  assert.equal(els.length, 3);
  const grp = (store.state.groups || [])[0];
  assert.equal(grp.name, 'Import DXF');
  assert.equal(grp.importDxf, true);
  assert.equal(grp.memberIds.length, 3, 'wszystkie płyty w grupie');
  assert.ok(els.every((e) => e.groupId === grp.id && e.type === 'panel' && e.importSrc === 'dxf'), 'panel + grupa + znacznik');
  assert.ok(els.every((e) => Math.abs(e.transform.rx + Math.PI / 2) < 1e-6), 'płyty leżą płasko (rx=-90°)');
  assert.ok(els.every((e) => Math.abs(e.transform.y - 9) < 0.5), 'y = grubość/2 (18 mm)');
  const bok = els.find((e) => e.name === 'Bok lewy');
  assert.equal(bok.width, 600); assert.equal(bok.height, 300); assert.equal(bok.thickness, 18);
  assert.equal(bok.materialId, 'm-sonoma18', 'materiał z warstwy (DĄB SONOMA)');
  assert.equal(bok.dxfLayer, 'DĄB SONOMA');
  assert.equal(bok.edgeBanding && bok.edgeBanding.top, false, 'bez okleiny (brak info w DXF)');
  const polka = els.find((e) => e.name === 'Półka');
  assert.equal(polka.materialId, store.state.materials[0].id, 'brak dopasowania → pierwszy materiał');
  assert.equal(polka.width, 400); assert.equal(polka.height, 200);
  // układ zachowany (półka po lewej stronie boku), całość wyśrodkowana wokół (0,0)
  const xs = els.map((e) => e.transform.x).sort((a, b) => a - b);
  assert.ok(xs[2] - xs[0] > 500, 'odległości między płytami z rysunku zachowane');
  const zs = els.map((e) => e.transform.z);
  assert.ok(Math.abs(zs.reduce((a, b) => a + b, 0)) < 500, 'układ wyśrodkowany');
});

test('S414: import-menu — toast z podsumowaniem i pominięciami, pusty DXF = komunikat, afterStateChange', async () => {
  resetStore(store);
  i18n.setLang('pl');
  const toasts = [], alerts = [];
  let rebuilt = 0;
  const hooks = { toast: (m) => toasts.push(m), alert: (m) => alerts.push(m), afterStateChange: () => { rebuilt++; } };
  const res = await importMenu.importDxfPanelsFile({ name: 'detale.dxf', text: async () => DXF }, hooks);
  assert.ok(res && res.elements === 3, '3 płyty');
  assert.equal(rebuilt, 1, 'scena odświeżona');
  assert.equal(toasts.length, 1);
  assert.match(toasts[0], /Zaimportowano 3 płyt z DXF/, 'toast: ' + toasts[0]);
  assert.match(toasts[0], /pominięto/, 'informacja o pominiętych łukach: ' + toasts[0]);
  assert.match(toasts[0], /łuki\/okręgi 1/, 'licznik łuków: ' + toasts[0]);
  // plik bez płyt (sam łuk) → tylko komunikat, bez dodawania
  toasts.length = 0;
  const onlyArc = hdr(4).concat(ent(['0', 'ARC', '8', 'PLYTA', '10', '0', '20', '0', '40', '50', '50', '0', '51', '90'])).join('\n');
  const r2 = await importMenu.importDxfPanelsFile({ name: 'luk.dxf', text: async () => onlyArc }, hooks);
  assert.equal(r2, null);
  assert.equal((store.state.elements || []).length, 3, 'nic nie dodano');
  assert.equal(toasts.length, 1);
  assert.equal(toasts[0], 'Brak płyt w pliku DXF (zamknięte polilinie / prostokąty)', 'komunikat: ' + toasts[0]);
  // planowy parser DXF nadal działa (wspólne helpery tylko wyeksportowane)
  const plan = parseDXF(hdr(4).concat(ent([...linesRect('SCIANA', 0, 0, 4000, 3000)])).join('\n'));
  assert.equal(plan.segments.length, 4, 'parseDXF planu: 4 odcinki prostokąta');
});

test('S414: UI — menu Plik → Eksport/import ma „Import DXF płyt (2D)”; i18n PL/EN; limity linii', () => {
  assert.match(HTML, /<label[^>]*id="file-import-dxf-panels-label"[^>]*data-icon="[^"]+"[^>]*>/, 'pozycja menu z ikoną');
  assert.match(HTML, /id="file-import-dxf-panels"[^>]*accept="\.dxf"/, 'input .dxf');
  assert.ok(HTML.includes('data-i18n="btn.importDxfPanels"'), 'etykieta i18n');
  assert.ok(APP.includes('bindImportMenu('), 'app.js podpina import');
  assert.ok(read('public/js/import-menu.js').includes('file-import-dxf-panels'), 'import-menu podpina input DXF');
  assert.ok(APP.split('\n').length < 5400, 'app.js < 5400 linii (' + APP.split('\n').length + ')');
  i18n.setLang('pl');
  const pl = ['btn.importDxfPanels', 'dxfPanels.group', 'dxfPanels.defaultName', 'dxfPanels.toast', 'dxfPanels.skipped'].map((k) => i18n.t(k));
  i18n.setLang('en');
  const en = ['btn.importDxfPanels', 'dxfPanels.group', 'dxfPanels.defaultName', 'dxfPanels.toast', 'dxfPanels.skipped'].map((k) => i18n.t(k));
  i18n.setLang('pl');
  pl.forEach((v, i) => { assert.ok(v && !v.startsWith('dxfPanels.') && v !== 'btn.importDxfPanels', 'klucz PL ' + i + ': ' + v); assert.ok(en[i] && !en[i].startsWith('dxfPanels.') && en[i] !== 'btn.importDxfPanels', 'klucz EN ' + i + ': ' + en[i]); });
  assert.equal(i18n.t('dxfPanels.group'), 'Import DXF');
  assert.equal(i18n.t('dxfPanels.defaultName'), 'Płyta {n}');
});
