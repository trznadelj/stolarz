// S611: magazyn resztek z rozkroju — zapis odpadków, panel Resztki, mieszczenie nowych formatek w resztkach, oszczędność arkuszy.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as cut from '../../public/js/cut.js';
import * as rem from '../../public/js/remnants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function setup(panel) {
  resetStorage(); resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2600, depth: 4000 });
  store.state.name = 'S611';
  store.state.elements = [panel];
}

test('S611: rozkrój zapisuje odpadki ≥200×200 do magazynu resztek (localStorage)', () => {
  setup(store.newPanel({ name: 'Płyta A', width: 600, height: 400, thickness: 18, materialId: 'm-white18' }));
  // bez collectWaste plan nie ma prostokątów odpadu (zgodność wstecz)
  const plain = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined);
  assert.equal(plain.plan[0].boards[0].waste, undefined, 'domyślnie bez waste');
  assert.equal(rem.collectRemnants(plain.plan).length, 0, 'bez collectWaste brak resztek');

  const auto = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true });
  const waste = auto.plan[0].boards[0].waste;
  assert.ok(Array.isArray(waste) && waste.length > 0, 'arkusz ma wolne prostokąty (odpadki)');
  const found = rem.collectRemnants(auto.plan);
  assert.ok(found.length >= 1, 'znaleziono odpadki ≥ 200×200');
  for (const r of found) {
    assert.ok(r.w >= 200 && r.h >= 200, 'wymiary ≥ 200: ' + r.w + '×' + r.h);
    assert.equal(r.matId, 'm-white18', 'materiał resztki');
    assert.equal(r.mat, 'Biała');
    assert.equal(r.t, 18);
    assert.ok(r.qty >= 1);
  }
  assert.ok(found.some((r) => r.w >= 500 && r.h >= 600), 'duża resztka z arkusza 600×400');
  // zapis do localStorage i odczyt
  const saved = rem.saveRemnants(found);
  const loaded = rem.loadRemnants();
  assert.equal(loaded.length, saved.length, 'magazyn zapisany w localStorage');
  assert.deepEqual(loaded.map((r) => [r.matId, r.w, r.h, r.qty]), saved.map((r) => [r.matId, r.w, r.h, r.qty]));
  // za małe odpadki odrzucane
  assert.deepEqual(rem.normalizeRemnants([{ matId: 'm', t: 18, w: 150, h: 300, qty: 1 }]), [], 'poniżej 200 odrzucone');
});

test('S611: nowy mebel zmieścił się w resztce — 0 arkuszy zamiast 1, pokazana oszczędność', () => {
  setup(store.newPanel({ name: 'Płyta A', width: 600, height: 400, thickness: 18, materialId: 'm-white18' }));
  const auto = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true });
  const inv = rem.saveRemnants(rem.collectRemnants(auto.plan));
  const big = inv.slice().sort((a, b) => b.w * b.h - a.w * a.h)[0];
  assert.ok(big && big.w >= 300 && big.h >= 300, 'w magazynie jest resztka mieszcząca nową formatkę');

  // nowy mebel: półka 300×300 z tego samego materiału
  store.state.elements = [store.newPanel({ name: 'Nowa półka', width: 300, height: 300, thickness: 18, materialId: 'm-white18' })];
  const base = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true });
  assert.ok(base.sheets > 0, 'bez resztek nowa formatka idzie na arkusz: ' + base.sheets + ' ark.');

  const withRem = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true, remnants: inv });
  assert.equal(withRem.sheets, 0, 'z resztką 0 arkuszy');
  assert.ok(withRem.remnantGroups >= 1, 'plan ma grupę resztki');
  assert.equal(withRem.remnantUse.length, 1, 'zużyto 1 resztkę');
  assert.ok(withRem.savedSheets > 0 && withRem.savedSheets === withRem.baselineSheets, 'oszczędność arkuszy = ' + withRem.savedSheets + ' (bez resztek ' + withRem.baselineSheets + ')');
  assert.ok(withRem.baselineSheets >= base.sheets, 'porównanie z pełną płytą bez resztek');
  assert.ok(withRem.remnantUsedArea > 0, 'wykorzystana powierzchnia resztki');
  const rg = withRem.plan.find((g) => g.remnant);
  assert.ok(rg && rg.bw <= big.w && rg.bh <= big.h, 'formatki w granicach resztki ' + rg.bw + '×' + rg.bh);
  const placed = rg.boards[0].placed;
  assert.equal(placed.length, 1);
  assert.equal(placed[0].name, 'Nowa półka');
  assert.ok(placed[0].w <= big.w && placed[0].h <= big.h, 'półka mieści się w resztce');

  // aktualizacja magazynu: zużyta resztka znika (lub qty--), zostają pozostałe i nowe odpadki
  const upd = rem.updateInventoryFromPlan(inv, withRem.plan);
  const stillBig = upd.inventory.find((r) => rem.remnantKey(r) === rem.remnantKey(big));
  if (big.qty === 1) assert.ok(!stillBig, 'zużyta resztka usunięta z magazynu');
  else assert.equal(stillBig.qty, big.qty - 1, 'ilość zużytej resztki zmalała');
  assert.ok(upd.inventory.length >= 1, 'magazyn po aktualizacji (z nowymi odpadkami z resztki)');
});

test('S611: wyłączona resztka (use:false) nie jest używana; różny materiał/grubość też nie', () => {
  setup(store.newPanel({ name: 'P', width: 600, height: 400, thickness: 18, materialId: 'm-white18' }));
  const auto = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true });
  const inv = rem.collectRemnants(auto.plan).map((r) => Object.assign({ use: false }, r));
  store.state.elements = [store.newPanel({ name: 'Nowa półka', width: 300, height: 300, thickness: 18, materialId: 'm-white18' })];
  const p = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true, remnants: inv });
  assert.equal(p.remnantGroups, 0, 'wyłączone resztki pominięte');
  assert.ok(p.sheets > 0, 'formatki wracają na arkusz');

  const invOther = rem.collectRemnants(auto.plan).map((r) => Object.assign({}, r, { matId: 'm-oak-natural18' }));
  const p2 = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true, remnants: invOther });
  assert.equal(p2.remnantGroups, 0, 'inny materiał: resztka nieużyta');

  const invThick = rem.collectRemnants(auto.plan).map((r) => Object.assign({}, r, { t: 25 }));
  const p3 = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true, remnants: invThick });
  assert.equal(p3.remnantGroups, 0, 'inna grubość: resztka nieużyta');
});

test('S611: normalizacja magazynu, scalanie, odejmowanie i podsumowanie', () => {
  const a = rem.addRemnants([{ matId: 'm', mat: 'M', t: 18, w: 400, h: 300, qty: 1 }], [{ matId: 'm', mat: 'M', t: 18, w: 400, h: 300, qty: 2 }]);
  assert.equal(a.length, 1, 'scalone po kluczu');
  assert.equal(a[0].qty, 3);
  const b = rem.subtractRemnants(a, [{ matId: 'm', mat: 'M', t: 18, w: 400, h: 300, qty: 2 }]);
  assert.equal(b[0].qty, 1);
  assert.equal(rem.subtractRemnants(b, [{ matId: 'm', mat: 'M', t: 18, w: 400, h: 300, qty: 5 }]).length, 0, 'zero usuwane');
  assert.equal(rem.remnantsSummary(a).qty, 3);
  assert.equal(rem.remnantsSummary(a).unique, 1);
  assert.ok(rem.remnantsSummary(a).areaM2 > 0.35 && rem.remnantsSummary(a).areaM2 < 0.4, 'powierzchnia m²');
  // use:false zachowane przy normalizacji, summary pomija wyłączone
  const off = rem.normalizeRemnants([{ matId: 'm', t: 18, w: 400, h: 300, qty: 2, use: false }]);
  assert.equal(off[0].use, false);
  assert.equal(rem.remnantsSummary(off).qty, 0, 'wyłączone nie liczą się do podsumowania');
});

test('S611: UI panelu Resztki (cut.html + cut-standalone.js) i i18n PL/EN', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['cut.remnants.title', 'cut.remnants.use', 'cut.remnants.empty', 'cut.remnants.item', 'cut.remnants.useBtn', 'cut.remnants.delBtn', 'cut.remnants.summary', 'cut.remnants.saved']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
  const html = read('public/cut.html');
  assert.ok(html.includes('id="remnantssec"'), 'sekcja magazynu resztek w rozkroju');
  assert.ok(html.includes('id="useRemnants"'), 'przełącznik „Użyj resztek w rozkroju”');
  assert.ok(html.includes('id="remnants-list"') && html.includes('id="remnants-summary"'), 'lista i podsumowanie resztek');
  assert.ok(html.includes('data-i18n="cut.remnants.title"'));
  const js = read('public/js/cut-standalone.js');
  assert.ok(js.includes("from './remnants.js'"), 'import modułu resztek');
  assert.ok(js.includes('updateInventoryFromPlan') && js.includes('remnantInv'), 'aktualizacja magazynu po rozkroju');
  assert.ok(js.includes('rem-use') && js.includes('rem-del'), 'przyciski użyj/usuń w panelu');
  assert.ok(js.includes("cut.remnants.saved"), 'oszczędność w podsumowaniu');
  const cutSrc = read('public/js/cut.js');
  assert.ok(cutSrc.includes('collectWaste') && cutSrc.includes('remnants') && cutSrc.includes('remnantUse'), 'cut.js: obsługa resztek i odpadków');
});
