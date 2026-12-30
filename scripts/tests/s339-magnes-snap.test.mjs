import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';
// S339: magnes (inference/snap) przy przesuwaniu plyt - czysta logika + integracja.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import {
  clamp, axisGap, axisGapAfter, boxesGap, boxesTouch, overlapSpan,
  axisCandidates, chooseAxisSnap, computeSnap, collectSnapTargets,
  describeGuides, thresholdForPixels, contactInfo, contactPairs
} from '../../public/js/snap-magnet.js';
import { duplicateForDrag } from '../../public/js/drag-duplicate.js';
import { resetStore, resetStorage } from './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const box = (min, max) => ({
  min: { x: min[0], y: min[1], z: min[2] },
  max: { x: max[0], y: max[1], z: max[2] }
});

test('S339: clamp i odleglosci brylowych', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(15, 0, 10), 10);
  const a = box([0, 0, 0], [18, 600, 500]);
  const b = box([18, 0, 0], [36, 600, 500]);
  assert.equal(axisGap(a, b, 'x'), 0);
  assert.equal(axisGap(a, b, 'y'), -600);
  assert.equal(boxesGap(box([0, 0, 0], [10, 10, 10]), box([30, 0, 0], [40, 10, 10])), 20);
  assert.equal(boxesTouch(a, b, 1), true);
  assert.equal(boxesTouch(a, box([25, 0, 0], [43, 600, 500]), 1), false);
  assert.equal(overlapSpan(a, b, 'z').len, 500);
  assert.equal(axisGapAfter(a, b, 'x', -5), 5);
});

test('S339: kandydaci osi i wybor licowania (flush front/back)', () => {
  const moving = box([105, 0, 0], [123, 600, 500]);
  const target = box([118, 0, 0], [136, 600, 500]);
  const cands = axisCandidates(moving, target, 'x', 't1');
  assert.equal(cands.length, 5, '5 kandydatow na os (2 lica, 2 krawedzie, srodek)');
  assert.ok(cands.some((c) => c.kind === 'face' && c.delta === -5));
  const s = chooseAxisSnap(moving, [{ id: 't1', box: target }], 'x', { threshold: 10 });
  assert.ok(s, 'wybrano kandydata');
  assert.equal(s.kind, 'face');
  assert.equal(s.delta, -5);
  assert.equal(s.targetId, 't1');
  assert.equal(s.gap, 0, 'po przyciagnieciu lico styka sie z lica');
  assert.equal(s.at, 118);
});

test('S339: wyrownanie krawedzi (edge) i srodkow (center), odleglosc 0', () => {
  const target = box([200, 0, 0], [218, 600, 500]);
  const moving = box([205, 0, 0], [223, 600, 500]);
  const e = computeSnap(moving, [{ id: 't1', box: target }], { axes: ['x'], threshold: 8 });
  assert.equal(e.snapped, true);
  assert.equal(e.axes.x.kind, 'edge');
  assert.equal(e.dx, -5);
  assert.equal(e.axes.x.distance, 0, 'etykieta 0 mm');
  assert.equal(e.contact, false, 'samo wyrownanie krawedzi to nie styk');
  assert.equal(e.labelKey, 'snap.magnetAlign');

  const target2 = box([0, 0, 0], [100, 600, 500]);
  const moving2 = box([48, 0, 0], [68, 600, 500]);
  const c = computeSnap(moving2, [{ id: 't2', box: target2 }], { axes: ['x'], threshold: 10 });
  assert.equal(c.axes.x.kind, 'center');
  assert.equal(c.dx, -8);
  assert.equal(c.box.min.x, 40);
  assert.equal(c.box.max.x, 60);
});

test('S339: narożnik - przyciagniecie w obu osiach naraz i styk', () => {
  const target = box([100, 0, 0], [118, 18, 18]);
  const moving = box([121, 0, 21], [139, 18, 39]);
  const s = computeSnap(moving, [{ id: 't1', box: target }], { axes: ['x', 'z'], threshold: 6 });
  assert.equal(s.snapped, true);
  assert.ok(s.axes.x && s.axes.z, 'obie osie przyciagniete');
  assert.equal(s.box.min.x, 118, 'lico w lico po X');
  assert.equal(s.box.min.z, 18, 'lico w lico po Z');
  assert.equal(s.contact, true);
  assert.equal(s.labelKey, 'snap.magnetFlush');
  assert.deepEqual(s.targetIds, ['t1']);
});

test('S339: prog przyciagania i histereza (prev)', () => {
  const target = box([118, 0, 0], [136, 600, 500]);
  const far = box([1100, 0, 0], [1118, 600, 500]);
  assert.equal(chooseAxisSnap(far, [{ id: 't1', box: target }], 'x', { threshold: 10 }), null);
  const moving = box([89, 0, 0], [107, 600, 500]); // lico 11 mm od celu
  assert.equal(chooseAxisSnap(moving, [{ id: 't1', box: target }], 'x', { threshold: 10 }), null);
  const sticky = chooseAxisSnap(moving, [{ id: 't1', box: target }], 'x', { threshold: 10, prev: { x: { targetId: 't1', kind: 'face' } } });
  assert.ok(sticky, 'histereza trzyma dotychczasowy cel');
  assert.equal(sticky.delta, 11);
  assert.equal(computeSnap(moving, [{ id: 't1', box: target }], { axes: ['x'], threshold: 0 }).snapped, false);
  assert.equal(thresholdForPixels(2, 12, 3, 30), 24);
  assert.equal(thresholdForPixels(0.01, 12, 3, 30), 3);
  assert.equal(thresholdForPixels(10, 12, 3, 30), 30);
});

test('S339: zrodla przyciagania (collectSnapTargets)', () => {
  const els = [
    { id: 'p1', type: 'panel' },
    { id: 'p2', type: 'door' },
    { id: 'c1', type: 'confirmat' },
    { id: 'm1', type: 'model', flat: true },
    { id: 'p3', type: 'panel', noCollide: true },
    { id: 'f1', type: 'frame' },
    { id: 'd1', type: 'drawer' },
    { id: 'x1', type: 'appliance' }
  ];
  const out = collectSnapTargets(els, ['p1'], () => box([0, 0, 0], [10, 10, 10]));
  assert.deepEqual(out.map((t) => t.id), ['p2', 'f1', 'd1']);
  assert.equal(collectSnapTargets(els, ['p1'], () => null).length, 0);
});

test('S339: linie i punkt podswietlenia (describeGuides)', () => {
  const target = box([118, 0, 0], [136, 600, 500]);
  const moving = box([102, 0, 0], [120, 600, 500]);
  const s = computeSnap(moving, [{ id: 't1', box: target }], { axes: ['x'], threshold: 10 });
  assert.equal(s.dx, -2);
  const g = describeGuides(s);
  assert.equal(g.lines.length, 1);
  assert.equal(g.points.length, 1);
  assert.equal(g.lines[0].axis, 'x');
  assert.equal(g.lines[0].from.x, 118);
  assert.equal(g.lines[0].to.x, 118);
  assert.equal(g.lines[0].from.y, 0);
  assert.equal(g.lines[0].to.y, 600);
  assert.equal(g.points[0].x, 118);
});

test('S339: styk, kierunek lacznika i pary plyt (contactInfo/contactPairs)', () => {
  const thin = box([0, 0, 0], [18, 600, 500]);
  const thick = box([18, 0, 0], [48, 600, 500]);
  const info = contactInfo(thin, thick, 1);
  assert.ok(info);
  assert.equal(info.axis, 'x');
  assert.equal(info.dirSign, -1, 'kierunek od grubszej do cienszej');
  assert.equal(info.pos.x, 18);
  assert.equal(info.pos.y, 300);
  assert.equal(contactInfo(thin, box([40, 0, 0], [58, 600, 500]), 1), null);

  const elements = [
    { id: 'p1', type: 'panel', groupId: 'g1' },
    { id: 'p2', type: 'panel' },
    { id: 'p3', type: 'panel', groupId: 'g1' },
    { id: 'p4', type: 'panel' },
    { id: 'conn', type: 'confirmat', panelIds: ['p1', 'p4'] }
  ];
  const boxes = {
    p1: box([0, 0, 0], [18, 600, 500]),
    p2: box([18, 0, 0], [36, 600, 500]),
    p3: box([18, 0, 400], [36, 600, 900]),
    p4: box([18, 0, 0], [36, 600, 500])
  };
  const pairs = contactPairs(['p1'], elements, (id) => boxes[id], { tol: 1, existing: elements });
  assert.equal(pairs.length, 2, 'S350: pary w tej samej grupie dozwolone; istniejacy lacznik (p1-p4) pomijany');
  assert.equal(pairs[0].b, 'p2');
  assert.equal(pairs[0].axis, 'x');
  assert.equal(pairs[0].pos.x, 18);
  assert.equal(pairs[1].b, 'p3', 'S350: płyta w tej samej grupie wykryta');
});

test('S339: duplikat do przeciagania (Ctrl+drag) kopiuje element i grupe', () => {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  const p = store.newPanel({ name: 'Plyta A' });
  p.transform = { x: 10, y: 20, z: 30, rx: 0, ry: 0, rz: 0 };
  store.state.elements.push(p);
  const res = duplicateForDrag([p.id]);
  assert.equal(res.ids.length, 1);
  assert.notEqual(res.ids[0], p.id);
  const copy = store.getEl(res.ids[0]);
  assert.ok(copy);
  assert.equal(copy.name, 'Plyta A (kopia)', 'S350: kopia dostaje sufiks nazwy');
  assert.equal(copy.transform.x, 10);
  assert.equal(copy.transform.y, 20);
  assert.equal(copy.transform.z, 30);
  assert.equal(store.state.elements.length, 2);

  // pelna kopia grupy dostaje nowa grupe, czesciowa - luźna kopie
  store.state.elements = [];
  store.state.groups = [];
  const a = store.newPanel({ name: 'A' }); a.groupId = 'gA';
  const b = store.newPanel({ name: 'B' }); b.groupId = 'gA';
  store.state.elements.push(a, b);
  store.state.groups.push({ id: 'gA', name: 'Zestaw', memberIds: [a.id, b.id] });
  const full = duplicateForDrag([a.id, b.id]);
  const ca = store.getEl(full.ids[0]);
  assert.ok(ca.groupId && ca.groupId !== 'gA');
  const ng = store.getGroup(ca.groupId);
  assert.deepEqual(ng.memberIds, full.ids);
  const partial = duplicateForDrag([a.id]);
  assert.equal(store.getEl(partial.ids[0]).groupId, undefined, 'pojedyncza plyta z zestawu bez grupy');
});

test('S339: integracja w interaction.js, module magnesu, auto-polaczenie i i18n', () => {
  const inter = readInteractionSrc();
  assert.match(inter, /computeSnap\(boxNow, drag\.magnet\.targets/);
  assert.match(inter, /if \(!drag\.magnet \|\| !store\.snapEnabled|store\.snapEnabled && drag\.magnet/);
  assert.match(inter, /collectSnapTargets\(store\.state\.elements, draggedIds, \(id\) => elementWorldBox\(id\)\)/);
  assert.match(inter, /!e\.altKey/, 'Alt = swobodnie (bez magnesu)');
  assert.match(inter, /magnetAxes\(drag, ax1, ax2, d1, d2, axisLock, e\.shiftKey\)/, 'Shift = tylko wzdluz osi');
  assert.match(inter, /updateMagnetGuide\(magnetSnap, e\)/);
  assert.match(inter, /autoConnectAfterDrop\(d\.members\.map/);
  assert.match(inter, /beginCtrlDuplicate\(drag\)/, 'Ctrl+drag duplikuje');
  const guide = read('public/js/snap-magnet-guide.js');
  assert.match(guide, /new THREE\.Line\(/);
  assert.match(guide, /new THREE\.SphereGeometry\(/);
  assert.match(guide, /magnet-guide-label/);
  const ac = read('public/js/auto-contact.js');
  assert.match(ac, /store\.newConnection\('confirmat', p\.pos\)/);
  assert.match(ac, /c\.panelIds = \[p\.a, p\.b\]/);
  assert.match(ac, /snap\.contactToast/);
  for (const k of ['snap.magnetFlush', 'snap.magnetAlign', 'snap.contactToast']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'klucz ' + k + ' PL/EN');
  }
  assert.match(i18n.tIn('snap.magnetFlush', 'pl'), /0 mm/);
  assert.match(i18n.tIn('snap.magnetFlush', 'pl'), /przylega/);
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  assert.ok(readAppSrc().split('\n').length < 5400, 'app.js < 5400 linii');
  assert.ok(read('public/js/scene.js').split('\n').length < 5450, 'scene.js < 5450 linii');
});
