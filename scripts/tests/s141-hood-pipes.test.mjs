// S141/S193: kreator kuchni — szafka pod okap 700 mm jak szafki wiszące (hoodFull ignorowane) + rury pod zlewem (sinkPipes).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import { buildAssemblySteps } from '../../public/js/assembly-steps.js';
import * as i18n from '../../public/js/i18n.js';

function baseRun(items, over) {
  return Object.assign({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: items || []
  }, over || {});
}
function setup(run) {
  store.setState(store.emptyState('S141'));
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setOpenings([]);
  kitchen.setKitchenRun(run);
}
const elIn = (g) => (store.state.elements || []).filter((e) => e.groupId === g.id);
const partGroup = (itemId, part) => (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenItemId === itemId && g.kitchenPart === part);

test('S141/S193: szafka pod okap — standard 700 mm jak szafka wisząca, hoodFull ignorowane', () => {
  setup(baseRun([{ id: 'k-hood', type: 'hood', width: 600, height: 700, depth: 300 }]));
  let lay = kitchen.computeLayout(kitchen.getKitchenRun());
  let w = lay.wallItems[0];
  assert.equal(w.height, 700, 'wysokość 700 jak szafki wiszące');
  assert.equal(w.effH, 700);
  assert.equal(w.hoodFull, false);
  assert.equal(lay.run.items[0].hoodFull, undefined, 'dane bez pola hoodFull');
  let svg = kitchen.buildElevationSVG(lay);
  assert.match(svg, /data-type="hood"[^>]*data-height="700"/);
  assert.ok(!/data-height="1050"/.test(svg));

  // hoodFull nic nie zmienia: nadal 700 mm, jeden rząd
  kitchen.getKitchenRun().items[0].hoodFull = true;
  lay = kitchen.computeLayout(kitchen.getKitchenRun());
  w = lay.wallItems[0];
  assert.equal(w.hoodFull, false, 'hoodFull ignorowane');
  assert.equal(w.height, 700, 'wysokość nadal 700');
  assert.equal(w.effH, 700);
  svg = kitchen.buildElevationSVG(lay);
  assert.match(svg, /data-type="hood"[^>]*data-height="700"/);
  assert.ok(!/data-height="1050"/.test(svg));

  // zmiana sufitu nie rozciąga szafki
  kitchen.getKitchenRun().ceilingHeight = 2400;
  lay = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay.wallItems[0].height, 700, 'sufit 2400 → nadal 700');
  assert.equal(lay.wallItems[0].effH, 700);
  kitchen.getKitchenRun().ceilingHeight = 2500;

  // stary projekt: 360 mm + hoodFull → migracja do 700, jeden rząd
  setup(baseRun([{ id: 'k-old', type: 'hood', width: 600, height: 360, depth: 300, hoodFull: true }]));
  lay = kitchen.computeLayout(kitchen.getKitchenRun());
  w = lay.wallItems[0];
  assert.equal(w.height, 700, 'stare 360 mm podniesione do standardu 700');
  assert.equal(w.hoodFull, false);
});

test('S141/S193: szafka pod okap — jeden rząd frontów, okap podszafkowy, BOM wg 700 mm', () => {
  // 1) szablon bezpośrednio: 2 fronty (nie 4), mimo hoodFull
  const els = templates.generateFor('szafka-pod-okap', {
    materialId: 'm-white18', width: 600, height: 700, depth: 300, thickness: 18,
    doors: 2, hood: true, hoodFull: true, connectionTop: 'confirmat'
  });
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, 'jeden rząd: 2 fronty (nie 4)');
  assert.ok(doors.every((d) => Math.abs(d.height - 694) < 0.01), 'front ~700 mm');
  assert.ok(els.some((e) => e.type === 'panel' && Math.abs(e.height - 664) < 0.01), 'bok korpusu 700 − 2×18');
  assert.ok(els.some((e) => e.type === 'appliance' && e.appliance === 'hoodbuilt'), 'okap podszafkowy nadal jest');

  // bez hoodFull — identyczny wynik
  const elsPlain = templates.generateFor('szafka-pod-okap', {
    materialId: 'm-white18', width: 600, height: 700, depth: 300, thickness: 18,
    doors: 2, hood: true, connectionTop: 'confirmat'
  });
  const plainDoors = elsPlain.filter((e) => e.type === 'door');
  assert.equal(plainDoors.length, 2, 'także 2 fronty');
  assert.deepEqual(plainDoors.map((d) => Math.round(d.height)), doors.map((d) => Math.round(d.height)), 'hoodFull ignorowane');

  // 2) stary wariant 360 (szablon bezposrednio): dokładnie 2 fronty 354, bok 324
  const elsOld = templates.generateFor('szafka-pod-okap', {
    materialId: 'm-white18', width: 600, height: 360, depth: 300, thickness: 18, doors: 2, hood: true
  });
  const doorsOld = elsOld.filter((e) => e.type === 'door');
  assert.equal(doorsOld.length, 2, 'stary wariant: 2 fronty');
  assert.ok(doorsOld.every((d) => Math.abs(d.height - 354) < 0.01));
  assert.ok(elsOld.some((e) => e.type === 'panel' && Math.abs(e.height - 324) < 0.01), 'bok 324 jak dotąd');

  // 3) wstawienie do projektu: grupa kuchni ma 700 mm i jeden rząd frontów
  setup(baseRun([
    { id: 'k-b', type: 'base-door', width: 600, height: 720, depth: 560 },
    { id: 'k-hood', type: 'hood', width: 600, height: 700, depth: 300, hoodFull: true }
  ]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gh = (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenItemId === 'k-hood' && g.kitchenKind === 'szafka-pod-okap');
  assert.ok(gh, 'grupa szafka-pod-okap');
  const hEls = elIn(gh);
  assert.equal(hEls.filter((e) => e.type === 'door').length, 2, '2 fronty w 3D');
  assert.ok(hEls.some((e) => e.type === 'panel' && Math.abs(e.height - 664) < 0.01), 'bok 664 w 3D');
  // BOM: płyty wg nowej wysokości
  const rows = bom.computeBOM().rows;
  const sideRow = rows.find((r) => r.elType === 'panel' && Math.abs((Number(r.h) || 0) - 664) < 0.01);
  assert.ok(sideRow, 'BOM zawiera płytę wysokości 664 (szafka 700)');
  const doorRows = rows.filter((r) => r.elType === 'door' && Math.abs((Number(r.h) || 0) - 694) < 0.01);
  assert.equal(doorRows.length, 2, 'BOM: 2 fronty 694');
});

test('S141: rury pod zlewem — domyślnie wyłączone, po włączeniu elementy w grupie szafki (nie płyty)', () => {
  const sinkGroup = () => (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenItemId === 'k-sink' && g.kitchenKind === 'szafka-pod-zlew');
  const sinkPipes = () => (elIn(sinkGroup()) || []).filter((e) => e.appliance === 'sink-pipes');
  setup(baseRun([{ id: 'k-sink', type: 'sink', width: 800, height: 720, depth: 560 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  assert.equal(sinkPipes().length, 0, 'domyślnie brak rur');
  const noPipes = templates.generateFor('szafka-pod-zlew', { materialId: 'm-white18', width: 800, height: 720, depth: 560, doors: 2, legsOn: true });
  assert.equal(noPipes.some((e) => e.appliance === 'sink-pipes'), false, 'szablon domyślnie bez rur');

  // włączenie: sinkPipes = true
  kitchen.getKitchenRun().items[0].sinkPipes = true;
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gs = sinkGroup();
  assert.ok(gs, 'grupa szafka-pod-zlew w projekcie');
  const pEls = sinkPipes();
  assert.equal(pEls.length, 1, 'jeden element rur w grupie szafki');
  assert.equal(pEls[0].type, 'appliance');
  assert.equal(pEls[0].appliance, 'sink-pipes');
  assert.equal(pEls[0].noCollide, true);
  assert.equal(pEls[0].kitchenRun, true, 'element kuchni (usuwany przy ponownym wstawieniu)');
  assert.equal(pEls[0].transform.y, kitchen.PLINTH_H, 'rury w korpusie nad cokołem');
  assert.equal(pEls[0].groupId, gs.id, 'rury należą do grupy szafki pod zlew');

  // szablon z pipes: true dodaje element instalacji
  const withPipes = templates.generateFor('szafka-pod-zlew', { materialId: 'm-white18', width: 800, height: 720, depth: 560, doors: 2, legsOn: true, pipes: true });
  const pipeEl = withPipes.find((e) => e.appliance === 'sink-pipes');
  assert.ok(pipeEl, 'element sink-pipes z szablonu');
  assert.equal(pipeEl.type, 'appliance');
  assert.equal(withPipes.filter((e) => e.appliance === 'sink-pipes').length, 1);

  // wyłączenie toggle: brak grupy rur
  kitchen.getKitchenRun().items[0].sinkPipes = false;
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  assert.equal(sinkPipes().length, 0, 'po wyłączeniu brak rur');
});

test('S141: rury pod zlewem — BOM jako pozycja instalacyjna, nie płyty; wzmianka w instrukcji', () => {
  i18n.setLang('pl');
  setup(baseRun([{ id: 'k-sink', type: 'sink', width: 800, height: 720, depth: 560, sinkPipes: true }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gs = (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenItemId === 'k-sink' && g.kitchenKind === 'szafka-pod-zlew');
  assert.ok(gs, 'grupa szafki pod zlew');
  const pipeEl = elIn(gs).find((e) => e.appliance === 'sink-pipes');
  assert.ok(pipeEl, 'element rur w grupie');
  const rows = bom.computeBOM().rows;
  const pipeRows = rows.filter((r) => r.install === 'sink-pipes');
  assert.equal(pipeRows.length, 1, 'BOM: jedna pozycja instalacji');
  assert.equal(pipeRows[0].kind, 'Instalacja');
  assert.match(pipeRows[0].name, /hydraulika/i);
  assert.equal(rows.some((r) => r.elId === pipeEl.id && (r.elType === 'panel' || r.elType === 'door')), false, 'rury nie jako płyty');
  assert.equal(rows.some((r) => r.elId === pipeEl.id && r.kind === 'AGD / dekor'), false, 'rury nie jako AGD');
  // instrukcja składania: krok z wycięciami pod rury
  const steps = buildAssemblySteps(rows, { hardware: {} });
  const pipeStep = steps.find((s) => s.key === 'pipes');
  assert.ok(pipeStep, 'krok pipes w instrukcji');
  assert.match(pipeStep.text, /wycięcia pod rury/i);
  assert.equal(pipeStep.hl.length, 1, 'krok wskazuje pozycję instalacji');

  // bez rur brak kroku i brak pozycji instalacyjnej
  setup(baseRun([{ id: 'k-sink', type: 'sink', width: 800, height: 720, depth: 560 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const rows2 = bom.computeBOM().rows;
  assert.equal(rows2.some((r) => r.install === 'sink-pipes'), false);
  assert.equal(buildAssemblySteps(rows2, { hardware: {} }).some((s) => s.key === 'pipes'), false);
});

test('S141: i18n PL/EN (hoodFull, sinkPipes, BOM, instrukcja) i geometria rur w 3D', async () => {
  const keys = ['kt.hoodFull', 'kt.hint.hoodFull', 'kt.sinkPipes', 'kt.pipesBom', 'kt.pipesGroup', 'bom.install', 'n.sinkPipes', 'asm.step.pipes.title', 'asm.step.pipes.text'];
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k, 'klucz PL: ' + k);
    assert.ok(en && en !== k, 'klucz EN: ' + k);
    assert.notEqual(pl, en, 'PL/EN różne: ' + k);
  }
  assert.match(i18n.tIn('kt.hoodFull', 'pl'), /Pełna wysokość/i);
  assert.match(i18n.tIn('kt.hoodFull', 'en'), /Full height/i);
  assert.match(i18n.tIn('kt.sinkPipes', 'pl'), /Rury/i);
  assert.match(i18n.tIn('kt.sinkPipes', 'en'), /Pipes/i);
  assert.match(i18n.tIn('asm.step.pipes.text', 'pl'), /wycięcia pod rury/i);
  assert.match(i18n.tIn('asm.step.pipes.text', 'en'), /openings for pipes/i);

  // geometria proceduralna: rury + syfon dają siatki w grupie
  const THREE = await import('three');
  const { applianceGroup } = await import('../../public/js/appliances.js');
  const g = new THREE.Group();
  applianceGroup({ appliance: 'sink-pipes', width: 800, height: 620, depth: 560, materialId: 'm-white18' }, g);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  assert.ok(meshes.length >= 9, 'siatki rur (2 zasilające + syfon + odpływ + obejmy)');
  const colors = meshes.map((m) => m.material && m.material.color && m.material.color.getHex()).filter((v) => v != null);
  assert.ok(colors.includes(0xb87333), 'miedziane podejścia wodne');
  assert.ok(colors.includes(0x9aa0a6), 'szary PVC syfonu');
});
