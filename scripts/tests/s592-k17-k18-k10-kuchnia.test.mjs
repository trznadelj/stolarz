// S592: dokończenie konstrukcji kuchennych — K-17 blat 620, K-18 plecy MDF 3 mm (opcja backType), K-10 szuflady noTop z trawersami.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as pricing from '../../public/js/pricing.js';
import { drawerDims } from '../../public/js/drawer-systems.js';

function runItems(items) {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2500, depth: 3500 });
  store.state.name = 'S592';
  kitchen.setKitchenRun({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: items || []
  });
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return store.state;
}
const els = () => store.state.elements || [];
const findBack = (arr) => arr.find((e) => e.type === 'panel' && /^(Tył|Plecy)/.test(e.name || ''));

test('S592 K-17: blat kuchenny ma głębokość 620 mm (TOP_DEPTH, szablon blat, BOM); narożny 600 = armB narożnej', () => {
  assert.equal(kitchen.TOP_DEPTH, 620, 'TOP_DEPTH = 620 (42 mm nadwieszenia przed frontem 578)');
  assert.equal(kitchen.KITCHEN_TYPES.find((t) => t.key === 'countertop').d, 620, 'typ countertop w palecie: 620');
  assert.equal(templates.getTemplate('blat').defaults.depth, 620, 'szablon blat: domyślne 620');
  assert.equal(templates.getTemplate('blat-narozny').defaults.depth, 600, 'blat narożny 600 = głębokość ramienia narożnej 128×60 (nie dotyczy K-17)');

  runItems([{ id: 'b1', type: 'base-door', width: 600, height: 720, depth: 560 }]);
  const top = els().find((e) => e.isCountertop);
  assert.ok(top, 'blat w 3D');
  assert.equal(top.height, 620, 'głębokość blatu w 3D = 620 (panel: width 600 × depth 620)');
  const row = bom.computeBOM().rows.find((r) => /^Blat/.test(r.name || ''));
  assert.ok(row, 'blat w BOM');
  assert.equal(row.h, 620, 'BOM: blat 600×620 (głębokość 620)');
  assert.equal(row.w, 600);
  assert.equal(row.t, 38, 'grubość blatu 38');
});

test('S592 K-18: plecy MDF 3 mm (m-mdf3) w typach kuchennych — BOM, rozkrój, DXF, wycena; opcja backType nadal działa', () => {
  const types = ['tall-oven', 'tall-oven-cargo', 'fridge-under', 'tall', 'spizarka', 'corner-128', 'blind-68'];
  for (const type of types) {
    runItems([{ id: 'k1', type, width: 600, height: 720, depth: 560 }]);
    const back = findBack(els());
    assert.ok(back, type + ': plecy w 3D');
    assert.equal(back.thickness, 3, type + ': plecy MDF 3 mm (była płyta 18 mm)');
    assert.equal(back.materialId, 'm-mdf3', type + ': materiał MDF 3 mm');
    const b = bom.computeBOM();
    const row = b.rows.find((r) => r.elId === back.id);
    assert.ok(row, type + ': plecy w BOM');
    assert.equal(row.t, 3, type + ': BOM grubość 3');
    assert.match(row.mat, /MDF 3 mm/, type + ': BOM materiał MDF 3 mm');
    const cp = cut.collectPanels().find((p) => p.elId === back.id);
    assert.ok(cp, type + ': plecy w rozkroju');
    assert.equal(cp.t, 3, type + ': rozkrój t=3');
    const eb = cp.edgeBanding || {};
    assert.ok(!eb.top && !eb.bottom && !eb.left && !eb.right, type + ': MDF bez okleiny');
    const plan = cut.computeCutPlan(2800, 2070, 5, null, 10);
    const dxf = cut.cutDXF(plan, 2800, 2070);
    assert.ok(dxf.includes(cp.code), type + ': DXF zawiera plecy MDF ' + cp.code);
    const totals = bom.pricingTotals(null);
    assert.ok((totals.matItems || []).some((m) => /MDF 3 mm/i.test(m.name || '') && m.qty > 0), type + ': wycena zawiera MDF 3 mm');
  }
  // domyślnie MDF, ale opcja backType:'board' nadal daje płytę 18 mm (zachowanie dotychczasowego wyboru)
  const defTpl = templates.getTemplate('slupek-piekarnik');
  const elsMdf = templates.generateFor('slupek-piekarnik', Object.assign({}, defTpl.defaults, { materialId: 'm-white18' }));
  const elsBoard = templates.generateFor('slupek-piekarnik', Object.assign({}, defTpl.defaults, { materialId: 'm-white18', backType: 'board' }));
  const bMdf = elsMdf.find((e) => e.type === 'panel' && /^Tył/.test(e.name || ''));
  const bBoard = elsBoard.find((e) => e.type === 'panel' && /^Tył/.test(e.name || ''));
  assert.equal(bMdf.thickness, 3, 'domyślne plecy słupka: MDF 3 mm');
  assert.equal(bBoard.thickness, 18, 'backType:board w słupku: płyta 18 mm');
  // bazowe szafki kuchenne nadal MDF 3 mm (HDF/MDF bez zmian)
  runItems([{ id: 'b1', type: 'base-door', width: 600, height: 720, depth: 560 }]);
  assert.equal(findBack(els()).thickness, 3, 'base-door: MDF 3 mm bez zmian');
});

test('S592 K-10: szafki z szufladami noTop — bez wierzchu, 2 poziome trawersy pod blatem, górna skrzynia niżej; noTop:false daje wierzch', () => {
  runItems([{ id: 'd1', type: 'drawers', width: 600, height: 720, depth: 560, drawers: 4 }]);
  const g = (store.state.groups || []).find((x) => x && x.kitchenKind === 'szuflady-kuchnia');
  assert.ok(g, 'grupa szuflad');
  const ge = els().filter((e) => e.groupId === g.id);
  assert.equal(ge.filter((e) => e.type === 'panel' && /^(Wierzch|Top)$/i.test(e.name || '')).length, 0, 'noTop: brak płyty wierzchniej w 3D');
  const rails = ge.filter((e) => /Belka (przednia|tylna)/.test(e.name || ''));
  assert.equal(rails.length, 2, '2 trawersy górne (przód/tył)');
  assert.ok(rails.every((r) => Math.abs((r.transform.rx || 0) + Math.PI / 2) < 1e-6), 'trawersy poziome (rx=-90)');
  assert.ok(rails.every((r) => r.height === 80 && r.thickness === 18), 'trawersy 80 mm głębokości × 18 mm');
  assert.ok(rails.every((r) => Math.abs((r.transform.y + r.thickness / 2) - 820) < 0.6), 'trawersy pod blatem: góra na 820');
  const drawers = ge.filter((e) => e.type === 'drawer');
  assert.equal(drawers.length, 4, '4 szuflady');
  assert.ok(drawers.every((d) => d.noTop === undefined), 'szuflady nie są oznaczane jako noTop');
  const b = bom.computeBOM();
  assert.equal(b.rows.filter((r) => /^(Wierzch|Top)$/i.test(r.name || '')).length, 0, 'BOM: brak płyty wierzchniej');
  assert.equal(b.rows.filter((r) => /Belka (przednia|tylna)/.test(r.name || '')).length, 2, 'BOM: 2 trawersy górne');
  assert.equal(new Set(b.rows.filter((r) => r.elType === 'drawer').map((r) => r.elId)).size, 4, 'BOM: 4 szuflady (fronty)');
  // top drawer box niżej pod trawersem — brak kolizji z listwami
  const topDrawer = drawers.slice().sort((a, c) => c.transform.y - a.transform.y)[0];
  const dv = drawerDims(topDrawer);
  const boxTop = topDrawer.transform.y + (-dv.frontH / 2 + 22) + dv.sideH;
  const railBottom = rails[0].transform.y - rails[0].thickness / 2;
  assert.ok(boxTop <= railBottom - 1, 'skrzynia górnej szuflady pod trawersem: ' + boxTop.toFixed(1) + ' <= ' + railBottom.toFixed(1));
  assert.ok(topDrawer.boxHeight > 0, 'top drawer boxHeight ograniczony (boxHeight=' + topDrawer.boxHeight + ')');

  // jawne noTop:false w szablonie szuflad — jest wierzch, brak trawersów
  resetStore(store); i18n.setLang('pl');
  const tpl = templates.getTemplate('szuflady-kuchnia');
  const withTop = templates.generateFor('szuflady-kuchnia', Object.assign({}, tpl.defaults, { materialId: 'm-white18', noTop: false, doors: 0, drawers: 4 }));
  assert.equal(withTop.filter((e) => e.type === 'panel' && /^(Wierzch|Top)$/i.test(e.name || '')).length, 1, 'noTop:false: wierzch jest');
  assert.equal(withTop.filter((e) => /Belka (przednia|tylna)/.test(e.name || '')).length, 0, 'noTop:false: bez trawersów');
});
