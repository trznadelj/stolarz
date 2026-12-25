import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import { applianceGroup } from '../../public/js/appliances.js';

function baseRun() {
  return {
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 1800, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: [{ id: 'k-fridge', type: 'fridge', width: 600, height: 2100, depth: 560 }]
  };
}

function setup(run) {
  store.setState(store.emptyState('S131'));
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setOpenings([]);
  kitchen.setKitchenRun(run);
}

function fridgeDecoEl() {
  const grps = (store.state.groups || []).filter((g) => g && g.kitchenRun);
  const g = grps.find((x) => x.kitchenItemId === 'k-fridge' && x.kitchenPart === 'agd-fridge');
  assert.ok(g, 'grupa dekoracji lodowki');
  const el = (store.state.elements || []).find((e) => e.groupId === g.id && e.appliance === 'fridgebuilt');
  assert.ok(el, 'element fridgebuilt w grupie agd-fridge');
  return el;
}

test('S131: lodowka do zabudowy — fronty biora material kuchni i zmieniaja sie z applyRunMaterial', async () => {
  const THREE = await import('three');
  const mkGroup = (el) => { const g = new THREE.Group(); applianceGroup(el, g); return g; };
  const meshList = (g) => { const out = []; g.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };
  const frontNames = (el) => {
    const g = mkGroup(el);
    return meshList(g).filter((m) => m.material && m.material.isMeshStandardMaterial && m.material.name && m.material.name !== 'default')
      .map((m) => m.material.name);
  };

  setup(baseRun());
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const fr = fridgeDecoEl();
  assert.equal(fr.materialId, 'm-white18', 'dekor lodowki dziedziczy material kuchni przy wstawieniu');
  // S244e: lodowka w kuchni rysuje wnetrze (fronty sa osobnymi drzwiami) - tu badamy material frontow deko, wiec wlaczamy je na probe
  delete fr.fridgeInterior;
  assert.equal(frontNames(fr).filter((n) => n.startsWith('m-white18')).length, 2, 'dwa fronty w materiale bialym');

  const changed = kitchen.applyRunMaterial('m-green18');
  assert.ok(changed > 0, 'applyRunMaterial zmienia elementy');
  assert.equal(fr.materialId, 'm-green18', 'fronty lodowki po zmianie materialu kuchni');
  const namesGreen = frontNames(fr);
  assert.equal(namesGreen.filter((n) => n.startsWith('m-green18')).length, 2, 'dwa fronty w zieleni kuchni');
  assert.ok(!namesGreen.some((n) => n.startsWith('m-white18')), 'brak starych bialych frontow');

  // zmiana na inny material: fronty znowu sie zmieniaja, stary znika
  kitchen.applyRunMaterial('m-grafit18');
  assert.equal(fr.materialId, 'm-grafit18');
  const namesGrafit = frontNames(fr);
  assert.equal(namesGrafit.filter((n) => n.startsWith('m-grafit18')).length, 2);
  assert.ok(!namesGrafit.some((n) => n.startsWith('m-green18')));

  // bledny material: bez zmian
  assert.equal(kitchen.applyRunMaterial('nie-ma-takiego'), 0);
  assert.equal(fr.materialId, 'm-grafit18');

  // ponowne wstawienie kuchni: nowa dekoracja tez ma material kuchni
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  assert.equal(fridgeDecoEl().materialId, 'm-grafit18');
});

test('S131: lodowka poza kuchnia — dotychczasowy wyglad (biel/dab), alias frontMaterial dziala', async () => {
  const THREE = await import('three');
  const mkGroup = (el) => { const g = new THREE.Group(); applianceGroup(el, g); return g; };
  const meshList = (g) => { const out = []; g.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };

  const g0 = mkGroup({ appliance: 'fridgebuilt', width: 560, height: 1770, depth: 560, materialId: null });
  const ms0 = meshList(g0);
  assert.ok(ms0.some((m) => m.material.color && m.material.color.getHex() === 0xe9ebee), 'dolny front bialy bez materialu');
  assert.ok(ms0.some((m) => m.material.color && m.material.color.getHex() === 0xc9a06a), 'gorny front dab bez materialu');
  assert.ok(!ms0.some((m) => m.material.name && m.material.name.startsWith('m-')), 'brak materialu kuchni poza kuchnia');

  const g1 = mkGroup({ appliance: 'fridgebuilt', width: 560, height: 1770, depth: 560, frontMaterial: 'm-oak-natural18' });
  const fronts = meshList(g1).filter((m) => m.material.name && m.material.name.startsWith('m-oak-natural18'));
  assert.equal(fronts.length, 2, 'alias frontMaterial: dwa fronty w materiale');
});

test('S131: geometria zabudowy — szczeliny 3-5 mm, fronty kryja korpus, brak bialej puszki', async () => {
  const THREE = await import('three');
  const g = new THREE.Group();
  applianceGroup({ appliance: 'fridgebuilt', width: 560, height: 1770, depth: 560, materialId: 'm-green18' }, g);
  g.updateMatrixWorld(true);
  const ms = [];
  g.traverse((o) => { if (o.isMesh) ms.push(o); });
  assert.ok(ms.length >= 6, 'korpus + 2 fronty + szczelina + 2 uchwyty: ' + ms.length);
  const fronts = ms.filter((m) => m.material.name && m.material.name.startsWith('m-green18'))
    .map((m) => ({ pos: m.position, wx: m.geometry.parameters.width, hy: m.geometry.parameters.height, hz: m.geometry.parameters.depth }))
    .sort((a, b) => a.pos.y - b.pos.y);
  assert.equal(fronts.length, 2, 'dwa fronty');
  const [lo, up] = fronts;
  assert.ok(lo.pos.y - lo.hy / 2 >= 3 && lo.pos.y - lo.hy / 2 <= 5, 'dolna szczelina 3-5 mm: ' + (lo.pos.y - lo.hy / 2));
  const gap = (up.pos.y - up.hy / 2) - (lo.pos.y + lo.hy / 2);
  assert.ok(gap >= 3 && gap <= 5, 'szczelina miedzy frontami 3-5 mm: ' + gap);
  const topGap = 1770 - (up.pos.y + up.hy / 2);
  assert.ok(topGap >= 3 && topGap <= 5, 'gorna szczelina 3-5 mm: ' + topGap);
  assert.ok(lo.wx >= 550 && lo.wx <= 560, 'front dolny kryje szerokosc: ' + lo.wx);
  assert.ok(up.wx >= 550 && up.wx <= 560, 'front gorny kryje szerokosc: ' + up.wx);
  assert.ok(Math.abs(lo.hz - 18) < 0.01 && Math.abs(up.hz - 18) < 0.01, 'fronty 18 mm');
  // ciemny korpus zamiast bialej puszki
  const body = ms.find((m) => m.geometry.parameters.width === 536 && m.geometry.parameters.height === 1758);
  assert.ok(body, 'korpus w niszy');
  assert.notEqual(body.material.color.getHex(), 0xe9ebee, 'korpus nie jest bialy');
  assert.ok(body.position.z < 0 && body.position.z + body.geometry.parameters.depth / 2 < 260, 'korpus schowany za frontami');
  // uchwyty przed frontami
  const handles = ms.filter((m) => m.geometry.parameters.height === 14 && m.geometry.parameters.depth === 22);
  assert.equal(handles.length, 2, 'dwa uchwyty poziome');
  assert.ok(handles.every((m) => m.position.z > 560 / 2 - 18));
  // wymiary calosci nie wychodza poza obrys szerokosci/wysokosci
  const bb = new THREE.Box3().setFromObject(g);
  assert.ok(bb.max.x - bb.min.x <= 560.5 && bb.max.y - bb.min.y <= 1770.5);
});

test('S131: typ fridge w kreatorze ma polska/angielska nazwe i buduje sie w elewacji', () => {
  const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === 'fridge');
  assert.ok(tp, 'fridge w KITCHEN_TYPES');
  assert.match(tp.labelKey, /^kt\.type\.fridge$/);
  const pl = i18n.tIn('kt.type.fridge', 'pl');
  const en = i18n.tIn('kt.type.fridge', 'en');
  assert.match(pl, /Lodówka do zabudowy/i);
  assert.match(en, /Fridge/i);
  setup(baseRun());
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const fi = lay.baseItems.find((b) => b.type.key === 'fridge');
  assert.ok(fi && fi.width >= 590 && fi.width <= 610, 'lodowka 600 mm w ukladzie');
  const svg = kitchen.buildElevationSVG(lay);
  assert.match(svg, /data-type="fridge"/);
  assert.match(svg, /Lodówka/);
});
