// S599: stół i krzesła to dekoracje ruchome — bez instrukcji składania, BOM, rozkroju, okuć, wyceny i paczki produkcyjnej.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as quote from '../../public/js/quote.js';
import * as assembly from '../../public/js/assembly-steps.js';
import * as productionPackage from '../../public/js/production-package.js';
import { isDecorFurniture } from '../../public/js/decor-furniture.js';

function setup() {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2600, depth: 3500 });
  store.state.name = 'S599';
}
function addGrouped(els, name, kind) {
  const gid = store.newId('g');
  els.forEach((e) => { e.groupId = gid; });
  store.state.elements.push(...els);
  store.state.groups.push({ id: gid, name, memberIds: els.map((e) => e.id), assembly: { kind: kind || '' } });
  return gid;
}
function tabChair() {
  const tplS = templates.getTemplate('stol'); const tplK = templates.getTemplate('krzeslo');
  const sEls = templates.generateFor('stol', Object.assign({}, tplS.defaults, { materialId: 'm-oak-natural18' }));
  const kEls = templates.generateFor('krzeslo', Object.assign({}, tplK.defaults, { materialId: 'm-oak-natural18' }));
  addGrouped(sEls, 'Stół', 'stol');
  addGrouped(kEls, 'Krzesło', 'krzeslo');
  return { sEls, kEls };
}
function cabinet() {
  const tpl = templates.getTemplate('szafka');
  const els = templates.generateFor('szafka', Object.assign({}, tpl.defaults, { materialId: 'm-white18' }));
  addGrouped(els, 'Szafka', 'szafka');
  return els;
}

test('S599: klasyfikacja — stół/krzesło to dekor, AGD kuchenne i płyty nie', () => {
  assert.equal(isDecorFurniture({ type: 'appliance', appliance: 'table' }), true);
  assert.equal(isDecorFurniture({ type: 'appliance', appliance: 'chair' }), true);
  assert.equal(isDecorFurniture({ type: 'appliance', appliance: 'sofa3' }), true);
  assert.equal(isDecorFurniture({ type: 'model', model: 'kwiatek.glb' }), true);
  assert.equal(isDecorFurniture({ type: 'appliance', appliance: 'sink' }), false, 'zlew kuchenny nie jest dekoracją ruchomą');
  assert.equal(isDecorFurniture({ type: 'appliance', appliance: 'fridge-vent' }), false);
  assert.equal(isDecorFurniture({ type: 'panel' }), false);
});

test('S599: szablony stół i krzesło generują tylko dekor (appliance), bez płyt i okuć', () => {
  setup();
  const sEls = templates.generateFor('stol', Object.assign({}, templates.getTemplate('stol').defaults, { materialId: 'm-oak-natural18' }));
  const kEls = templates.generateFor('krzeslo', Object.assign({}, templates.getTemplate('krzeslo').defaults, { materialId: 'm-oak-natural18' }));
  for (const [els, app, h] of [[sEls, 'table', 750], [kEls, 'chair', 900]]) {
    assert.equal(els.length, 1, app + ': jeden element dekoracji');
    const e = els[0];
    assert.equal(e.type, 'appliance');
    assert.equal(e.appliance, app);
    assert.equal(e.decorFurniture, true);
    assert.equal(e.materialId, 'm-oak-natural18');
    assert.equal(e.height, h);
    assert.ok(!els.some((x) => ['panel', 'confirmat', 'door', 'drawer', 'leg'].indexOf(x.type) >= 0), app + ': zero płyt/okuć');
  }
});

test('S599: dekor (stół, krzesła także z biblioteki) poza BOM, rozkrojem, instrukcją, paczką i wyceną', () => {
  setup();
  const cabEls = cabinet();
  const baseBOM = bom.computeBOM();
  const baseCut = cut.collectPanels().length;
  const baseQuote = quote.computeQuote(null, { labor: false });
  assert.ok(baseQuote.totals.direct > 0, 'szafka ma koszt materiału (kontrola)');
  const baseHw = Object.assign({}, baseBOM.hardware);

  const { sEls, kEls } = tabChair();
  // dekoracje z biblioteki: stół jadalniany (proc table) i krzesło jadalniane (proc chair) — bez flagi, po appliance
  store.state.elements.push(
    { id: store.newId(), type: 'appliance', appliance: 'table', name: 'Stół jadalniany', width: 1400, height: 760, depth: 800, materialId: 'm-oak-natural18', transform: { x: 1200, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } },
    { id: store.newId(), type: 'appliance', appliance: 'chair', name: 'Krzesło jadalniane', width: 460, height: 900, depth: 520, materialId: 'm-oak-natural18', transform: { x: 0, y: 0, z: 900, rx: 0, ry: 0, rz: 0 } }
  );

  const b = bom.computeBOM();
  assert.equal(b.rows.length, baseBOM.rows.length, 'BOM bez wierszy stołu/krzeseł');
  assert.ok(!b.rows.some((r) => /stół|krzes|table|chair/i.test((r.name || '') + ' ' + (r.kind || ''))), 'żadna pozycja BOM nie dotyczy stołu/krzeseł');
  assert.equal(b.hardware.confirmat, baseHw.confirmat, 'okucia bez zmian (brak konfirmatów stołu/krzeseł)');
  const panelRows = b.rows.filter((r) => r.elType === 'panel' || r.elType === 'door');
  assert.equal(panelRows.length, cabEls.filter((e) => e.type === 'panel' || e.type === 'door').length, 'BOM płyt = płyty szafki');
  assert.equal(cut.collectPanels().length, baseCut, 'rozkrój bez płyt stołu/krzeseł');

  const q = quote.computeQuote(null, { labor: false });
  assert.equal(q.totals.direct, baseQuote.totals.direct, 'wycena bez zmian — dekor nie wchodzi do wyceny materiału');
  assert.equal(q.totals.panelCount, baseQuote.totals.panelCount, 'liczba płyt w wycenie bez zmian');

  const steps = assembly.buildAssemblySteps(b.rows, { hardware: b.hardware });
  const txt = JSON.stringify(steps);
  assert.ok(!/stół|krzes|table|chair/i.test(txt), 'instrukcja składania bez stołu/krzeseł');

  assert.equal(productionPackage.isBoardRow({ nr: 'P1', name: 'Stół', w: 1400, h: 800, elType: 'panel', decorFurniture: true }), false, 'paczka: wiersz dekoracji nie jest płytą');
  assert.equal(productionPackage.isBoardRow(panelRows[0]), true, 'zwykła płyta nadal w paczce');
  assert.ok(sEls[0].decorFurniture && kEls[0].decorFurniture);
});

test('S599: sam stół + krzesła = pusty BOM, rozkrój i wycena materiału', () => {
  setup();
  tabChair();
  const b = bom.computeBOM();
  assert.equal(b.rows.length, 0, 'BOM pusty');
  assert.equal(b.hardware.confirmat || 0, 0, 'zero konfirmatów');
  assert.equal(b.hardware.hinge || 0, 0, 'zero zawiasów');
  assert.equal(cut.collectPanels().length, 0, 'rozkrój pusty');
  const q = quote.computeQuote(null, { labor: false });
  assert.equal(q.totals.direct, 0, 'wycena materiału 0 (bez robocizny)');
  assert.equal(q.totals.panelCount, 0, 'zero płyt w wycenie');
});
