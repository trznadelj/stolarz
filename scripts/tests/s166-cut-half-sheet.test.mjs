import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as cut from '../../public/js/cut.js';
import * as pricing from '../../public/js/pricing.js';
import * as bom from '../../public/js/bom.js';
import * as shopping from '../../public/js/shopping.js';
import * as i18n from '../../public/js/i18n.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

function resetState(panels) {
  store.setState(store.emptyState('t'));
  store.state.elements = panels || [];
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
}

function makePanel(over) {
  return store.newPanel(Object.assign({ name: 'Formatka', width: 600, height: 560, thickness: 18, materialId: 'm-white18' }, over || {}));
}

function panelItems(list) {
  return list.map((p, i) => ({
    nr: 'P' + (i + 1), name: 'P' + (i + 1), w: p.w, h: p.h, t: 18,
    mat: p.mat || 'Biała', matId: p.matId || 'm-white18', grain: p.grain || 0,
    rotatable: p.rotatable !== false
  }));
}

function boardItems(shopData) {
  const g = shopData.groups.find((x) => x.id === 'boards');
  return g ? g.items : [];
}

test('S166: format połówki płyty 1400x2070 i stałe cennika', () => {
  const half = cut.BOARD_FORMATS.find((f) => f.id === '1400x2070');
  assert.ok(half, 'brak formatu 1400x2070 w BOARD_FORMATS');
  assert.equal(half.w, 1400);
  assert.equal(half.h, 2070);
  assert.equal(half.fraction, 0.5);
  assert.equal(half.nameKey, 'cut.format.half');
  assert.ok(cut.BOARD_FORMATS.some((f) => f.w === 2800 && f.h === 2070), 'brak formatu 2800x2070');
  assert.equal(cut.HALF_BOARD_W, 1400);
  assert.equal(cut.HALF_BOARD_H, 2070);
  assert.equal(cut.isHalfBoard(1400, 2070), true);
  assert.equal(cut.isHalfBoard(2800, 2070), false);
  assert.equal(cut.isHalfBoard(2800, 1035), false);
  assert.equal(cut.boardFraction(1400, 2070), 0.5);
  assert.equal(pricing.SHEET_HALF_W, 1400);
  assert.equal(pricing.SHEET_HALF_H, 2070);
  assert.equal(pricing.SHEET_HALF_AREA_M2, pricing.SHEET_AREA_M2 / 2);
});

test('S166: auto wybiera połówkę, gdy formatki 600x560 x2 się mieszczą (z usłojeniem)', () => {
  const panels = panelItems([
    { w: 600, h: 560, mat: 'Dąb Sonoma', matId: 'm-sonoma18', rotatable: false },
    { w: 600, h: 560, mat: 'Dąb Sonoma', matId: 'm-sonoma18', rotatable: false }
  ]);
  const res = cut.chooseCutMode(panels, { kerf: 5, trim: 10, allowRot: true });
  assert.equal(res.mode, 'half');
  assert.equal(res.boardW, 1400);
  assert.equal(res.boardH, 2070);
  assert.equal(res.halves, 1);
  assert.equal(res.sheets, 0.5);
  assert.equal(res.plan.oversize.length, 0);
  assert.equal(res.plan[0].count, 1);
  assert.equal(res.plan[0].boards[0].placed.length, 2);
  // usłojenie zachowane: brak obrotu formatek z usłojeniem
  res.plan[0].boards[0].placed.forEach((p) => assert.equal(p.rotated, false));
});

test('S166: auto nie wybiera połówki dla 2000x1030 z usłojeniem; obrót dozwolony tylko bez usłojenia', () => {
  const grainLocked = panelItems([{ w: 2000, h: 1030, mat: 'Dąb Sonoma', matId: 'm-sonoma18', rotatable: false }]);
  const full = cut.chooseCutMode(grainLocked, { kerf: 5, trim: 10, allowRot: true });
  assert.equal(full.mode, 'full');
  assert.equal(full.boardW, 2800);
  assert.equal(full.boardH, 2070);
  assert.equal(full.halves, 0);
  assert.equal(full.sheets, 1);
  assert.equal(full.plan[0].boards[0].placed.length, 1);

  // płyta jednolita (bez kierunku usłojenia) — obrót 1030x2000 mieści się na połówce
  const plain = panelItems([{ w: 2000, h: 1030, mat: 'Biała', matId: 'm-white18', rotatable: true }]);
  const half = cut.chooseCutMode(plain, { kerf: 5, trim: 10, allowRot: true });
  assert.equal(half.mode, 'half');
  assert.equal(half.boardW, 1400);
  assert.equal(half.halves, 1);
  assert.equal(half.plan[0].boards[0].placed[0].rotated, true);
  // bez zgody na obracanie — pełna płyta
  const noRot = cut.chooseCutMode(plain, { kerf: 5, trim: 10, allowRot: false });
  assert.equal(noRot.mode, 'full');
});

test('S166: auto porównuje 2 połówki = 1 płyta z pełną płytą (remis kosztu -> połówki)', () => {
  const panels = panelItems([0, 1, 2, 3].map(() => ({ w: 1200, h: 900 })));
  const res = cut.chooseCutMode(panels, { kerf: 5, trim: 0, allowRot: true });
  assert.equal(res.mode, 'half');
  assert.equal(res.halves, 2);
  assert.equal(res.sheets, 1);
  assert.ok(res.fullCost >= 1);
  assert.equal(res.halfCost, 1);
});

test('S166: lista zakupów — połówka 1400x2070 w cenie 0,5 arkusza, 2 połówki = 1 płyta', () => {
  resetState([0, 1, 2, 3].map(() => makePanel({ width: 1200, height: 900 })));
  const md = store.materialDef('m-white18');
  const halfPrice = pricing.halfSheetPrice(md);
  assert.ok(Math.abs(halfPrice - pricing.sheetPrice(md) / 2) < 0.011);
  const data = shopping.computeShopping();
  assert.equal(data.boardAuto.mode, 'half');
  const items = boardItems(data);
  const halfItem = items.find((it) => /połówka 1400×2070/.test(it.name));
  assert.ok(halfItem, 'brak pozycji połówki w liście zakupów: ' + items.map((x) => x.name).join(' | '));
  assert.equal(halfItem.qty, 2);
  assert.equal(halfItem.unit, 'połówka');
  assert.equal(halfItem.unitPrice, halfPrice);
  assert.equal(halfItem.total, pricing.sheetPrice(md));
  assert.ok(halfItem.note.includes('2 × połówka = 1 płyta'), halfItem.note);
  assert.ok(halfItem.note.includes('1400×2070'), halfItem.note);

  // wariant „cięte na wymiar (m²)” bez zmian — bez pozycji połówki
  const cutData = shopping.computeShopping(null, { boardMode: 'cut' });
  const cutItems = boardItems(cutData);
  assert.ok(cutItems.length > 0);
  assert.equal(cutItems.some((it) => /połówka/.test(it.name)), false);
  assert.ok(cutItems.some((it) => it.unit === 'm²'));
});

test('S166: lista zakupów — jedna połówka = 0,5 płyty; pełna płyta gdy formatka się nie mieści', () => {
  resetState([makePanel({ width: 600, height: 560 }), makePanel({ width: 600, height: 560 })]);
  const md = store.materialDef('m-white18');
  let items = boardItems(shopping.computeShopping());
  let halfItem = items.find((it) => /połówka 1400×2070/.test(it.name));
  assert.ok(halfItem);
  assert.equal(halfItem.qty, 1);
  assert.equal(halfItem.unitPrice, pricing.halfSheetPrice(md));
  assert.ok(halfItem.note.includes('1 × połówka = 0,5 płyty'), halfItem.note);

  resetState([makePanel({ width: 2000, height: 1030, materialId: 'm-sonoma18' })]);
  items = boardItems(shopping.computeShopping());
  assert.equal(items.some((it) => /połówka/.test(it.name)), false);
  const fullItem = items.find((it) => /arkusz/.test(it.name));
  assert.ok(fullItem, 'brak pozycji pełnej płyty');
  assert.equal(fullItem.unit, 'arkusz');
  assert.equal(fullItem.unitPrice, pricing.sheetPrice(store.materialDef('m-sonoma18')));
  assert.ok(fullItem.note.includes('2800×2070'));
});

test('S166: wycena — liczba arkuszy w równowartości pełnych płyt (0,5 / 1)', () => {
  resetState([makePanel({ width: 600, height: 560 }), makePanel({ width: 600, height: 560 })]);
  let t = bom.pricingTotals();
  assert.equal(t.sheets, 0.5);
  assert.equal(t.laborItems.find((i) => i.key === 'cut').qty, 0.5);

  resetState([0, 1, 2, 3].map(() => makePanel({ width: 1200, height: 900 })));
  t = bom.pricingTotals();
  assert.equal(t.sheets, 1);
  assert.equal(t.laborItems.find((i) => i.key === 'cut').qty, 1);

  resetState([makePanel({ width: 2000, height: 1030, materialId: 'm-sonoma18' })]);
  t = bom.pricingTotals();
  assert.equal(t.sheets, 1);
});

test('S166: i18n PL/EN — nazwy formatów, tryb auto, komunikaty i pozycje listy zakupów', () => {
  const parity = i18n.checkI18nParity();
  assert.equal(parity.ok, true);
  i18n.setLang('pl');
  assert.equal(i18n.t('cut.format.auto'), 'Auto (cała / połówka)');
  assert.ok(i18n.t('cut.format.half').includes('Połówka płyty') && i18n.t('cut.format.half').includes('1400'));
  assert.ok(i18n.t('cut.mode.half').includes('{w}×{h}') && i18n.t('cut.mode.half').includes('0,5 płyty'));
  assert.equal(i18n.t('cut.mode.halves'), '{n} połówki = {eq} płyty');
  assert.equal(i18n.t('cut.mode.halvesOne'), '{n} połówki = {eq} płyta');
  assert.ok(i18n.t('shop.note.halfOne').includes('× połówka = {eq} płyta'));
  assert.ok(i18n.t('cut.mode.full').includes('Potrzebna pełna płyta'));
  assert.ok(i18n.t('shop.item.boardHalf').includes('połówka 1400×2070'));
  assert.equal(i18n.t('shop.unit.half'), 'połówka');
  assert.ok(i18n.t('shop.note.half').includes('× połówka = {eq} płyty'));

  i18n.setLang('en');
  assert.ok(/Auto/.test(i18n.t('cut.format.auto')));
  assert.ok(/Half board/.test(i18n.t('cut.format.half')) && /1400/.test(i18n.t('cut.format.half')));
  assert.ok(/half board/i.test(i18n.t('cut.mode.half')));
  assert.ok(/Full board needed/.test(i18n.t('cut.mode.full')));
  assert.ok(/half/i.test(i18n.t('shop.item.boardHalf')) && /1400×2070/.test(i18n.t('shop.item.boardHalf')));
  assert.ok(i18n.t('shop.note.half').includes('× half'));
  i18n.setLang('pl');
});

test('S166: UI rozkroju — select formatu z trybem auto i połówką, komunikat wyniku', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/cut.html'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'public/js/cut-standalone.js'), 'utf8');
  assert.ok(html.includes('id="fmt"'));
  assert.ok(html.includes('id="mode-note"'));
  assert.ok(js.includes("cut.format.auto"));
  assert.ok(js.includes('chooseCutMode'));
  assert.ok(js.includes('BOARD_FORMATS.forEach'));
  assert.ok(js.includes('nameKey'));
  assert.ok(js.includes('cut.mode.halves'));
  assert.ok(js.includes('cut.mode.halvesOne'));
  assert.ok(js.includes('cut.mode.full'));
  assert.ok(js.includes("saved.fmtMode"));
});
