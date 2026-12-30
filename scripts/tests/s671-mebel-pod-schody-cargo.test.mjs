// S671: mebel pod schody — każda szafka to cargo na pełną wysokość (front pullout + kosze cargo, opcjonalna półka),
// BOM/okucia/wycena (cargoTall), 3D wysuwane cargo, DRC 0, warianty i props.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as drc from '../../public/js/drc.js';
import * as pricing from '../../public/js/pricing.js';
import * as shopping from '../../public/js/shopping.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { hardwareSku } from '../../public/js/fitting-skus.js';
import { defaults as stairsDefaults } from '../../public/js/templates/mebel-pod-schody.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const K = 'mebel-pod-schody';

function setup(over) {
  resetStorage(); resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 3500 });
  store.state.name = 'S671';
  const params = Object.assign({ materialId: 'm-oak-natural18' }, stairsDefaults, over || {});
  const els = templates.generateFor(K, params);
  const gid = store.newId('g');
  els.forEach((e) => { e.groupId = gid; });
  store.state.elements = els;
  store.state.groups = [{ id: gid, name: 'Mebel pod schody', memberIds: els.map((e) => e.id), assembly: { kind: K, params, origin: { x: 0, y: 0, z: 0 }, rotation: 0 } }];
  return { els, gid, params };
}
const fronts = (els) => els.filter((e) => e.type === 'door' && e.doorType === 'pullout');
const baskets = (els) => els.filter((e) => e.appliance === 'cargo-basket');
const errorsOf = (res) => res.filter((x) => x.kind === 'error' || x.severity === 'error');

test('S671-1: każda szafka to cargo na pełną wysokość — fronty pullout, kosze 1-3, opcjonalna półka, skos zachowany', () => {
  const { els } = setup({ modules: 3 });
  const fr = fronts(els);
  assert.equal(fr.length, 3, '3 szafki → 3 fronty cargo pullout');
  const bs = baskets(els);
  assert.equal(bs.length, 6, '3 szafki × 2 kosze (domyślnie)');
  const units = new Set(fr.map((f) => f.cargoUnit));
  assert.equal(units.size, 3, 'każda szafka ma własny komplet cargo (prowadnice)');
  fr.forEach((f) => {
    assert.equal(f.cargoTall, true);
    assert.equal(f.hingeCount, 0, 'front pullout bez zawiasów');
    assert.equal(f.handle, true);
    assert.ok(f.cargoTravel > 0);
    assert.ok(bs.filter((b) => b.cargoUnit === f.cargoUnit).length === 2, '2 kosze przypisane do frontu ' + f.name);
  });
  // wysokości malejące/zależne od skosu (lewa niska 900 → prawa wysoka 2100)
  const hs = fr.map((f) => f.height);
  assert.ok(hs[0] < hs[1] && hs[1] < hs[2], 'cargo rośnie ze skosem: ' + hs.map((h) => Math.round(h)).join(' / '));
  assert.ok(hs[0] > 700 && hs[2] > 1500, 'cargo na pełną wysokość szafki (nie szuflady): ' + hs.map((h) => Math.round(h)).join(' / '));
  // żadnych szuflad ani starych modułów półek
  assert.equal(els.filter((e) => e.type === 'drawer').length, 0, 'brak szuflad');
  assert.equal(els.filter((e) => /^Półka/.test(e.name || '')).length, 0, 'brak półek w domyślnym pełnowysokościowym cargo');
  // skos zachowany: boki, ukośna góra, plecy trapez
  const sides = els.filter((e) => /^Bok (lewy|prawy)$/.test(e.name || ''));
  assert.equal(sides.length, 2);
  assert.equal(Math.round(sides.find((e) => e.name === 'Bok lewy').height), 890, 'bok pod spodem skośnego blatu');
  assert.equal(Math.round(sides.find((e) => e.name === 'Bok prawy').height), 2081);
  const back = els.find((e) => e.name === 'Tył');
  assert.deepEqual(back.cut, { left: 1182, right: 0 }, 'plecy trapezem pod spodem blatu');
  const top = els.find((e) => e.type === 'panel' && e.width > 2000 && Math.abs(e.transform.ry) > 0.1);
  assert.ok(top, 'skośna góra zachowana');
  // warianty liczby koszy
  for (const nb of [1, 2, 3]) {
    const g = setup({ modules: 2, cargoBaskets: nb });
    assert.equal(baskets(g.els).length, 2 * nb, nb + ' kosze × 2 szafki');
    assert.equal(fronts(g.els).length, 2);
  }
  // wariant z półką nad cargo (krótsze cargo + półka w każdej szafce)
  const shelf = setup({ modules: 2, cargoShelf: true });
  assert.equal(shelf.els.filter((e) => /^Półka/.test(e.name || '')).length, 2, 'półka nad cargo w każdej szafce');
  const frS = fronts(shelf.els), frNo = fronts(setup({ modules: 2 }).els);
  frS.forEach((f, i) => assert.ok(f.height < frNo[i].height - 150, 'cargo krótsze pod półkę: ' + Math.round(f.height) + ' < ' + Math.round(fNoHeight(frNo, i))));
  function fNoHeight(arr, i) { return arr[i].height; }
  // stary zapis moduleTypes (shelves/drawers/doors) → cargo
  const legacy = setup({ modules: 3, moduleTypes: ['shelves', 'drawers', 'doors'] });
  assert.equal(fronts(legacy.els).length, 3, 'stare moduleTypes → każda szafka cargo');
  assert.equal(legacy.els.filter((e) => e.type === 'drawer').length, 0);
  // DRC 0
  const errs = errorsOf(drc.runDRC());
  assert.equal(errs.length, 0, 'DRC 0 błędów: ' + errs.slice(0, 3).map((x) => x.code || x.text).join(' | '));
});

test('S671-2: BOM / okucia / wycena / lista zakupów — cargo pełnej wysokości (cargoTall), fronty i uchwyty', () => {
  const { els } = setup({ modules: 3 });
  const b = bom.computeBOM();
  assert.equal(b.hardware.cargoTall, 3, 'BOM: 3 komplety cargo pełnej wysokości (1 na szafkę)');
  assert.equal(b.hardware.cargo || 0, 0, 'BOM: brak zwykłego cargo');
  assert.equal(b.hardware.cargoMaxima || 0, 0);
  assert.equal(b.hardware.hinge || 0, 0, 'BOM: fronty pullout bez zawiasów');
  assert.ok(b.rows.some((r) => /Front cargo/.test(r.name || '')), 'BOM: fronty cargo jako płyty');
  // okucia i wycena
  const fits = bom.fittingsList();
  const ct = fits.find((x) => x.key === 'cargoTall');
  assert.ok(ct, 'okucia: cargoTall');
  assert.equal(ct.sku, 'cargo-tall-fullheight', 'SKU cargo pełnej wysokości');
  assert.equal(ct.qty, 3);
  assert.equal(ct.unitPrice, pricing.PRICES.hardware.cargoTall);
  assert.ok(pricing.PRICES.hardware.cargoTall > 0, 'cena cargoTall');
  assert.equal(hardwareSku('cargoTall'), 'cargo-tall-fullheight');
  const pt = bom.pricingTotals();
  const fit = pt.fitItems.find((x) => x.key === 'cargoTall');
  assert.ok(fit && fit.qty === 3 && fit.unitPrice === pricing.PRICES.hardware.cargoTall, 'wycena: cargoTall 3 komplety');
  assert.ok(pt.fittingCost >= 3 * pricing.PRICES.hardware.cargoTall - 0.01, 'koszt okuć zawiera cargo');
  assert.ok(pt.matCost > 0 && pt.gross > 0, 'wycena policzona');
  const html = bom.bomHTML(false);
  assert.ok(html.includes('[SKU: cargo-tall-fullheight]'), 'BOM HTML: SKU cargoTall');
  assert.match(html, /Cargo pełnej wysokości/, 'BOM HTML: nazwa cargo pełnej wysokości');
  // lista zakupów
  const shop = shopping.computeShopping().groups.map((g) => g.items.map((x) => (x.name || '') + ' ' + (x.sku || '') + ' ' + x.qty).join(' | ')).join(' | ');
  assert.match(shop, /cargo-tall-fullheight/, 'lista zakupów: SKU cargoTall');
  assert.match(shop, /Cargo pełnej wysokości/, 'lista zakupów: nazwa cargoTall');
  // rozkrój obejmuje fronty cargo (płyty) i korpus
  const auto = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true });
  const placed = auto.plan.reduce((s, g) => s + g.boards.reduce((s2, bb) => s2 + bb.placed.length, 0), 0);
  assert.ok(auto.sheets > 0 && placed >= 10, 'rozkrój: płyty korpusu + 3 fronty cargo (' + placed + ' formatek)');
  const panelNames = auto.plan.flatMap((g) => g.boards.flatMap((bb) => bb.placed.map((p) => p.name || '')));
  assert.ok(panelNames.filter((n) => /Front cargo/.test(n)).length === 3, '3 fronty cargo w rozkroju');
  // wariant 1 kosz/2 szafki → 2 komplety cargoTall
  const one = setup({ modules: 2, cargoBaskets: 1 });
  const b1 = bom.computeBOM();
  assert.equal(b1.hardware.cargoTall, 2, '2 szafki → 2 komplety cargoTall (niezależnie od liczby koszy)');
});

test('S671-3: 3D — widoczne wysuwane cargo (front pullout + kosze druciane), animacja w scenie', () => {
  const { els } = setup({ modules: 2, cargoBaskets: 2 });
  const bs = baskets(els);
  assert.equal(bs.length, 4);
  for (const b of bs) {
    const g = new THREE.Group();
    applianceGroup(b, g);
    let meshes = 0, wires = 0;
    g.traverse((o) => { if (o.isMesh) { meshes++; wires++; } });
    assert.ok(meshes >= 20, 'kosz cargo ma pełną geometrię drucianą: ' + meshes + ' meshy');
  }
  const fr = fronts(els);
  assert.ok(fr.every((f) => f.cargoGroup && f.cargoUnit && f.cargoTall === true && f.cargoTravel >= 100), 'fronty niosą dane animacji wysuwu');
  const scene = read('public/js/scene.js');
  assert.ok(scene.includes("el.type === 'door' && el.doorType === 'pullout'"), 'scena: animacja frontu pullout');
  assert.ok(scene.includes("el.appliance === 'cargo-basket'"), 'scena: animacja koszy cargo');
  const apps = read('public/js/appliances.js');
  assert.ok(apps.includes("el.appliance === 'cargo-basket'"), '3D: render kosza cargo');
  const tpl = read('public/js/templates/mebel-pod-schody.js');
  assert.ok(tpl.includes("doorType = 'pullout'") && tpl.includes("appliance: 'cargo-basket'") && tpl.includes('cargoTall: true') && tpl.includes('cargoTravel'), 'szablon: front pullout + kosze cargo pełnej wysokości');
});

test('S671: props (warianty cargo) + i18n PL/EN + limity', () => {
  const props = read('public/js/props.js');
  for (const id of ['as-st-cargo-baskets', 'as-st-cargo-shelf']) assert.ok(props.includes('id="' + id + '"'), 'pole props: ' + id);
  assert.ok(props.includes('cargoBaskets:') && props.includes('cargoShelf:') && props.includes('a.stCargoBaskets') && props.includes('a.stCargoShelf'));
  assert.ok(props.includes("'as-st-cargo-baskets', 'as-st-cargo-shelf'"), 'handler onchange');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['a.stCargoBaskets', 'a.stCargoShelf', 'a.stCargo1', 'a.stCargo2', 'a.stCargo3', 'hw.cargoTall', 'shop.item.cargoTall']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
  assert.match(i18n.tIn('hw.cargoTall', 'pl'), /Cargo pełnej wysokości/);
  assert.match(i18n.tIn('hw.cargoTall', 'en'), /Full-height cargo/);
  // end-to-end: zmiana wariantu w props (updateAssemblyParams) regeneruje cargo
  const { gid } = setup({ modules: 2, cargoBaskets: 2, cargoShelf: false });
  templates.updateAssemblyParams(gid, { cargoBaskets: 1, cargoShelf: true, moduleTypes: ['cargo', 'cargo'] }, { noUndo: true });
  const els2 = store.state.elements.filter((e) => e.groupId === gid);
  assert.equal(fronts(els2).length, 2);
  assert.equal(baskets(els2).length, 2, 'po zmianie na 1 kosz/szafkę: 2 kosze');
  assert.equal(els2.filter((e) => /^Półka/.test(e.name || '')).length, 2, 'po włączeniu półki nad cargo: 2 półki');
  const b2 = bom.computeBOM();
  assert.equal(b2.hardware.cargoTall, 2);
  assert.equal(errorsOf(drc.runDRC()).length, 0, 'DRC 0 po zmianie wariantu');
  // limity plików
  assert.ok(read('public/js/templates.js').split('\n').length < 2400, 'templates.js < 2400');
  assert.ok(read('public/js/appliances.js').split('\n').length < 3150, 'appliances.js < 3150');
});
