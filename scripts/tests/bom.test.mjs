import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as kitchen from '../../public/js/kitchen.js';
import { ROOM_FURNISH, ROOM_KITCHEN_RUN } from '../../public/js/rooms-data.js';
import * as i18n from '../../public/js/i18n.js';
import * as shopping from '../../public/js/shopping.js';
import * as production from '../../public/js/production.js';
import * as pricing from '../../public/js/pricing.js';
import { drawerSystemById, runnerLengthOf, isStandardRunnerLength, normalizeRunnerLength } from '../../public/js/drawer-systems.js';
import { resetStore } from './helpers.mjs';

function buildKitchen() {
  resetStore(store);
  const prevRoom = store.room;
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  if (ROOM_KITCHEN_RUN['Kuchnia']) {
    kitchen.setKitchenRun(ROOM_KITCHEN_RUN['Kuchnia']);
    kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  }
  const furn = ROOM_FURNISH['Kuchnia'] || [];
  for (const f of furn) {
    if (!f.kind) continue; // pomijamy dekoracje (modele/AGD) - nie wplywaja na BOM plyt i okuć
    const tpl = templates.getTemplate(f.kind);
    assert.ok(tpl, 'brak szablonu ' + f.kind);
    const params = Object.assign({}, tpl.defaults, f.overrides || {});
    if (f.material) params.materialId = f.material;
    const els = templates.generateFor(f.kind, params);
    const gid = store.newId('g');
    els.forEach((e) => { e.groupId = gid; });
    store.state.elements = store.state.elements.concat(els);
    store.state.groups.push({ id: gid, name: tpl.label(), memberIds: els.map((e) => e.id), assembly: { kind: f.kind, params, origin: { x: f.x || 0, y: f.y || 0, z: f.z || 0 }, rotation: f.ry || 0 } });
  }
  const b = bom.computeBOM();
  store.setRoom(prevRoom);
  return b;
}

test('BOM: computeBOM na przykladzie Kuchnia', () => {
  const b = buildKitchen();
  assert.ok(b.rows.length > 100, 'rows=' + b.rows.length);
  for (const r of b.rows) {
    assert.ok(Number.isFinite(r.w) && r.w > 0, 'zle w: ' + JSON.stringify(r));
    assert.ok(Number.isFinite(r.h) && r.h > 0, 'zle h: ' + JSON.stringify(r));
    assert.ok(Number.isFinite(r.t) && r.t >= 0);
    assert.ok(r.mat && r.mat !== '?', 'brak materialu: ' + r.name);
  }
  // blat z overrides 2700x840 (szablon blat generuje panel o zadanej szerokosci)
  const blat = b.rows.find((r) => /^Blat/i.test(r.name || ''));
  assert.ok(blat, 'brak blatu w BOM');
  assert.equal(blat.w, 2700);
  // okucia policzone
  assert.ok(b.hardware.confirmat > 0, 'confirmat=' + b.hardware.confirmat);
  assert.ok(b.hardware.eccentric > 0, 'eccentric=' + b.hardware.eccentric);
  assert.ok(b.hardware.hinge > 0, 'hinge=' + b.hardware.hinge);
  assert.ok(b.hardware.legs > 0, 'legs=' + b.hardware.legs);
  // materialy
  assert.ok(b.materials.length > 0);
  const totalArea = b.materials.reduce((s, m) => s + m.area, 0);
  assert.ok(totalArea > 10, 'area=' + totalArea);
  // wiercenia dopisane do wierszy (system 32 / zawiasy)
  const withHoles = b.rows.filter((r) => (r.holes || []).length > 0);
  assert.ok(withHoles.length > 0, 'brak wierszy z otworami');
  // grupowanie redukuje liczbe wierszy i zachowuje sume ilosci
  const grouped = bom.groupRows(b.rows);
  assert.ok(grouped.length < b.rows.length);
  const sumQty = grouped.reduce((s, r) => s + r.qty, 0);
  assert.equal(sumQty, b.rows.length);
});

test('BOM: szuflada — wiersz frontu ma kierunek usłojenia z frontGrain', () => {
  resetStore(store);
  const el = store.newDrawer({ name: 'Szuflada A', dimsV: 2, materialId: 'm-sonoma18', frontGrain: 90 });
  const old = store.newDrawer({ name: 'Szuflada B', dimsV: 2, materialId: 'm-sonoma18' });
  const plain = store.newDrawer({ name: 'Szuflada C', dimsV: 2, materialId: 'm-white18', frontGrain: 90 });
  store.state.elements = [el, old, plain];
  const b = bom.computeBOM();
  const row = (id, part) => b.rows.find((r) => r.elId === id && r.part === part);
  const fA = row(el.id, 'front');
  assert.ok(fA);
  assert.equal(fA.grainDir, 90);
  assert.equal(fA.grain, i18n.t('p.grain.v'));
  const fB = row(old.id, 'front');
  assert.equal(fB.grainDir, 0);
  assert.equal(fB.grain, i18n.t('p.grain.h'));
  const fC = row(plain.id, 'front');
  assert.equal(fC.grainDir, null);
  assert.equal(fC.grain, '');
  // pozostałe części skrzyni bez kierunku usłojenia
  assert.equal(row(el.id, 'bok').grainDir, null);
  assert.equal(row(el.id, 'dno').grainDir, null);
  // domyślne pole w fabryce i helper z zgodnością wsteczną
  assert.equal(store.newDrawer().frontGrain, 0);
  assert.equal(store.drawerFrontGrain({}), 0);
  assert.equal(store.drawerFrontGrain({ frontGrain: 90 }), 90);
  assert.equal(store.drawerFrontGrain({ frontGrain: 45 }), 0);
});

test('BOM: prowadnice rozróżniane po systemie i standardowej długości', () => {
  resetStore(store);
  i18n.setLang('pl');
  const d1 = store.newDrawer({ name: 'Szuflada 500 A', dimsV: 2, runner: 'lm-rolkowa', runnerLength: 500, depth: 500 });
  const d2 = store.newDrawer({ name: 'Szuflada 500 B', dimsV: 2, runner: 'lm-rolkowa', runnerLength: 500, depth: 500 });
  const d3 = store.newDrawer({ name: 'Szuflada 450', dimsV: 2, runner: 'lm-rolkowa', runnerLength: 450, depth: 450 });
  const d4 = store.newDrawer({ name: 'Szuflada Blum', dimsV: 2, runner: 'blum-tandem-560h', runnerLength: 500, depth: 500 });
  const d5 = store.newDrawer({ name: 'Szuflada 400 (depth)', dimsV: 2, runner: 'lm-rolkowa', depth: 400 });
  store.state.elements = [d1, d2, d3, d4, d5];
  const b = bom.computeBOM();
  const find = (id, len) => b.runners.find((r) => r.id === id && r.length === len);
  assert.equal(b.runners.length, 4);
  assert.equal(find('lm-rolkowa', 500).count, 2);
  assert.equal(find('lm-rolkowa', 450).count, 1);
  assert.equal(find('lm-rolkowa', 400).count, 1);
  assert.equal(find('blum-tandem-560h', 500).count, 1);
  const rolName = drawerSystemById('lm-rolkowa').name;
  const blumName = drawerSystemById('blum-tandem-560h').name;
  const txt = bom.bomText(false);
  assert.ok(txt.includes(rolName + ' 500 mm'));
  assert.ok(txt.includes(rolName + ' 450 mm'));
  assert.ok(txt.includes(blumName + ' 500 mm'));
  const csv = bom.bomCSV(false);
  assert.ok(csv.includes(rolName + ' 500 mm;2'));
  assert.ok(csv.includes(blumName + ' 500 mm;1'));
  const html = bom.bomHTML(false);
  assert.ok(html.includes(rolName + ' 500 mm'));
  assert.ok(html.includes(rolName + ' 450 mm'));
  const bok = b.rows.find((r) => r.elId === d4.id && r.part === 'bok');
  assert.equal(bok.runner, 'blum-tandem-560h');
  assert.equal(bok.runnerLength, 500);
});

test('BOM: stara niestandardowa długość prowadnicy — normalizacja w BOM, wymiary bez zmian', () => {
  resetStore(store);
  const legacy = store.newDrawer({ name: 'Legacy 480', dimsV: 2, runner: 'lm-rolkowa', runnerLength: 480, depth: 480 });
  store.state.elements = [legacy];
  const b = bom.computeBOM();
  assert.equal(b.runners.length, 1);
  assert.equal(b.runners[0].id, 'lm-rolkowa');
  assert.equal(b.runners[0].length, 450);
  assert.equal(b.runners[0].count, 1);
  // części skrzyni nadal wg zapisanej długości — zgodność wsteczna
  const bok = b.rows.find((r) => r.elId === legacy.id && r.part === 'bok');
  assert.equal(bok.w, 480);
  assert.ok(bom.bomText(false).includes('450 mm'));
  // helpers katalogu
  const sys = drawerSystemById('lm-rolkowa');
  assert.equal(isStandardRunnerLength(sys, 450), true);
  assert.equal(isStandardRunnerLength(sys, 480), false);
  assert.equal(normalizeRunnerLength(sys, 480), 450);
  assert.equal(normalizeRunnerLength(sys, 100), 250);
  assert.equal(normalizeRunnerLength(sys, 900), 600);
  const boxSys = drawerSystemById('blum-legrabox');
  assert.equal(normalizeRunnerLength(boxSys, 500), 500);
  assert.equal(normalizeRunnerLength(boxSys, 600), 600); // S570: LEGRABOX ma 600
  assert.equal(normalizeRunnerLength(boxSys, 640), 600);
  assert.equal(runnerLengthOf({ depth: 400 }), 400);
  assert.equal(runnerLengthOf({}, 500), 500);
});

test('prowadnice: lista zakupów, wycena i produkcja uwzględniają długość', () => {
  resetStore(store);
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  const a = store.newDrawer({ name: 'A', dimsV: 2, runner: 'lm-rolkowa', runnerLength: 500, depth: 500 });
  const b2 = store.newDrawer({ name: 'B', dimsV: 2, runner: 'lm-rolkowa', runnerLength: 500, depth: 500 });
  const c = store.newDrawer({ name: 'C', dimsV: 2, runner: 'lm-rolkowa', runnerLength: 300, depth: 300 });
  store.state.elements = [a, b2, c];
  const rol = drawerSystemById('lm-rolkowa');
  const sh = shopping.computeShopping();
  const fit = sh.groups.find((g) => g.id === 'fittings');
  const items = fit.items.filter((it) => /Prowadnica rolkowa/.test(it.name));
  const i500 = items.find((it) => it.name.includes('500 mm'));
  const i300 = items.find((it) => it.name.includes('300 mm'));
  assert.ok(i500 && i300);
  assert.equal(i500.qty, 2);
  assert.equal(i300.qty, 1);
  assert.equal(i500.unitPrice, pricing.runnerPrice(rol, 500));
  assert.equal(i300.unitPrice, pricing.runnerPrice(rol, 300));
  assert.ok(i500.unitPrice > i300.unitPrice);
  const p = bom.pricingTotals();
  assert.equal(p.runners.length, 2);
  const p500 = p.runners.find((r) => r.length === 500);
  const p300 = p.runners.find((r) => r.length === 300);
  assert.equal(p500.count, 2);
  assert.equal(p300.count, 1);
  assert.equal(p500.unitPrice, i500.unitPrice);
  assert.equal(p500.total, Math.round(2 * p500.unitPrice * 100) / 100);
  assert.ok(p.fittingCost >= p500.total + p300.total);
  const html = bom.pricingHTML();
  assert.ok(html.includes('500 mm') && html.includes('300 mm'));
  const rl = production.runnerList();
  assert.equal(rl.length, 2);
  assert.equal(rl.find((r) => r.length === 500).count, 2);
  assert.equal(rl.find((r) => r.length === 300).count, 1);
  const rlHtml = production.runnerListHTML();
  assert.ok(rlHtml.includes('500 mm') && rlHtml.includes('300 mm'));
  assert.equal(pricing.runnerPrice(rol, 500), 22);
  assert.equal(pricing.runnerPrice(rol), 22);
});
