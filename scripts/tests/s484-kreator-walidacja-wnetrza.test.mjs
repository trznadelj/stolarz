// S484 (dev meble, lista-realizacji A11): KREATOR — walidacja wnętrza pionu inline (wzorem validateSectionWidth po S464):
// (a) minimalna/maksymalna wysokość modułów, (b) overflow — suma wysokości > wnęka pionu,
// (c) konflikt szuflady frontowej z drzwiami. Pole zostaje z wpisaną wartością, aria-invalid, podświetlenie modułu, i18n PL/EN.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as model from '../../public/js/cabinet-model.js';
import * as i18n from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

const baseCfg = (mods, extra) => Object.assign({
  type: 'skrzydlowa', width: 800, height: 800, thickness: 18,
  plinth: { enabled: false, height: 80, type: 'board' },
  doors: { perSection: [{ count: 0, rows: 1, splitH: 0 }] },
  sections: [{ width: 764, modules: mods }]
}, extra || {});

test('S484 (1): walidacja wysokości modułu — minima/maksima wg typu (drawer-inner 60, drawer 90, rod 30, cargo 160) i auto 0', () => {
  assert.equal(model.MODULE_MIN_HEIGHT['drawer-inner'], 60);
  assert.equal(model.MODULE_MIN_HEIGHT.drawer, 90);
  assert.equal(model.MODULE_MIN_HEIGHT.rod, 30);
  assert.equal(model.MODULE_MIN_HEIGHT.cargo, 160);
  const di = { type: 'drawer-inner' };
  let v = model.validateModuleHeight(di, 30);
  assert.equal(v.ok, false); assert.equal(v.reason, 'tooLow'); assert.equal(v.min, 60); assert.equal(v.height, 60);
  assert.equal(model.validateModuleHeight(di, 60).ok, true);
  v = model.validateModuleHeight(di, 601);
  assert.equal(v.ok, false); assert.equal(v.reason, 'tooHigh'); assert.equal(v.max, 600); assert.equal(v.height, 600);
  v = model.validateModuleHeight(di, 'abc');
  assert.equal(v.ok, false); assert.equal(v.reason, 'invalid');
  v = model.validateModuleHeight(di, '');
  assert.equal(v.ok, false); assert.equal(v.reason, 'invalid');
  const rod = { type: 'rod' };
  assert.equal(model.validateModuleHeight(rod, 20).reason, 'tooLow');
  assert.equal(model.validateModuleHeight(rod, 20).min, 30);
  assert.equal(model.validateModuleHeight(rod, 30).ok, true);
  assert.equal(model.validateModuleHeight(rod, 200).ok, true);
  assert.equal(model.validateModuleHeight(rod, 201).reason, 'tooHigh');
  const cargo = { type: 'cargo' };
  assert.equal(model.validateModuleHeight(cargo, 100).reason, 'tooLow');
  assert.equal(model.validateModuleHeight(cargo, 100).min, 160);
  assert.equal(model.validateModuleHeight(cargo, 160).ok, true);
  assert.equal(model.validateModuleHeight(cargo, 1601).reason, 'tooHigh');
  const dr = { type: 'drawer' };
  assert.equal(model.validateModuleHeight(dr, 50).reason, 'tooLow');
  assert.equal(model.validateModuleHeight(dr, 50).min, 90);
  assert.equal(model.validateModuleHeight(dr, 0).ok, true, 'drawer 0 = auto');
  assert.equal(model.validateModuleHeight(dr, 0).height, 0);
  assert.equal(model.validateModuleHeight(dr, 120).ok, true);
  const space = { type: 'space' };
  assert.equal(model.validateModuleHeight(space, 0).ok, true, 'space 0 = auto');
  assert.equal(model.validateModuleHeight(space, 5000).reason, 'tooHigh');
  assert.equal(model.validateModuleHeight(space, 4500).ok, true);
});

test('S484 (2): overflow — suma wysokości modułów > wnęka pionu (z płytą cokołu, bez cokołu, szafka wisząca)', () => {
  // wnęka: H 800 − 2×18 = 764
  assert.equal(model.sectionInnerHeight(baseCfg([])), 764);
  let res = model.validateSectionInterior(baseCfg([
    { id: 'a', type: 'drawer-inner', height: 600 },
    { id: 'b', type: 'drawer', height: 200, count: 2 }
  ]), 0);
  assert.equal(res.innerH, 764);
  assert.equal(res.total, 800);
  assert.equal(res.overflow, true, '600 + 200 = 800 > 764');
  assert.equal(res.overBy, 36);
  assert.equal(res.ok, false);
  // auto-przestrzeń nie usuwa overflow, gdy stałe moduły przekraczają wnękę
  res = model.validateSectionInterior(baseCfg([
    { id: 'sp', type: 'space', height: 0 },
    { id: 'di', type: 'drawer-inner', height: 600 },
    { id: 'cg', type: 'cargo', height: 300 }
  ]), 0);
  assert.equal(res.total, 900);
  assert.equal(res.overflow, true);
  assert.equal(res.overBy, 136);
  // mieści się: 550 + 200 = 750 ≤ 764
  res = model.validateSectionInterior(baseCfg([
    { id: 'a', type: 'drawer-inner', height: 550 },
    { id: 'b', type: 'drawer', height: 200, count: 2 }
  ]), 0);
  assert.equal(res.total, 750);
  assert.equal(res.overflow, false);
  assert.equal(res.ok, true, 'bez błędów: ' + JSON.stringify(res.errors));
  // półki liczą grubość płyty; auto-przestrzeń 0
  res = model.validateSectionInterior(baseCfg([
    { id: 's1', type: 'space', height: 0 },
    { id: 'p1', type: 'shelf' },
    { id: 's2', type: 'space', height: 0 }
  ]), 0);
  assert.equal(res.total, 18);
  assert.equal(res.overflow, false);
  // cokół zmniejsza wnętrze: H 900, cokół 100 → 900 − 100 − 36 = 764
  const withPlinth = baseCfg([{ id: 'di', type: 'drawer-inner', height: 780 }], { height: 900, plinth: { enabled: true, height: 100, type: 'board' } });
  assert.equal(model.sectionInnerHeight(withPlinth), 764);
  res = model.validateSectionInterior(withPlinth, 0);
  assert.equal(res.total, 780);
  assert.equal(res.overflow, true);
  assert.equal(res.overBy, 16);
  // szafka wisząca: cokół ignorowany → 800 − 36 = 764
  const wall = baseCfg([{ id: 'di', type: 'drawer-inner', height: 780 }], { type: 'wiszaca', plinth: { enabled: true, height: 100, type: 'board' } });
  assert.equal(model.sectionInnerHeight(wall), 764);
  assert.equal(model.validateSectionInterior(wall, 0).overBy, 16);
});

test('S484 (3): konflikt szuflady frontowej z drzwiami (drzwi w pionie albo przesuwne) + minimalne wysokości z cfg', () => {
  // min/max zapisanych modułów (np. ze starego zapisu)
  let res = model.validateSectionInterior(baseCfg([
    { id: 'a', type: 'drawer-inner', height: 30 },
    { id: 'b', type: 'rod', height: 10 },
    { id: 'c', type: 'cargo', height: 100 },
    { id: 'd', type: 'drawer', height: 50, count: 1 }
  ]), 0);
  assert.equal(res.errors.length, 4, '4 błędy minimalnej wysokości');
  assert.equal(res.moduleErrors.a.code, 'tooLow'); assert.equal(res.moduleErrors.a.min, 60);
  assert.equal(res.moduleErrors.b.min, 30);
  assert.equal(res.moduleErrors.c.min, 160);
  assert.equal(res.moduleErrors.d.min, 90);
  assert.equal(res.ok, false);
  // konflikt: szuflada frontowa + drzwi w pionie
  const withDoor = baseCfg([
    { id: 'dr', type: 'drawer', height: 0, count: 2 },
    { id: 'sp', type: 'space', height: 0 }
  ]);
  withDoor.doors.perSection[0].count = 2;
  res = model.validateSectionInterior(withDoor, 0);
  assert.equal(res.conflicts.length, 1);
  assert.equal(res.conflicts[0].mid, 'dr');
  assert.equal(res.conflicts[0].code, 'drawerDoorConflict');
  assert.equal(res.ok, false);
  // te same moduły bez drzwi → OK (drawer auto 309 mm + space auto, mieści się)
  const noDoor = baseCfg([
    { id: 'dr', type: 'drawer', height: 0, count: 2 },
    { id: 'sp', type: 'space', height: 0 }
  ]);
  res = model.validateSectionInterior(noDoor, 0);
  assert.equal(res.conflicts.length, 0);
  assert.equal(res.ok, true);
  // szuflada wewnętrzna (drawer-inner) z drzwiami nie jest konfliktem
  const innerWithDoors = baseCfg([{ id: 'di', type: 'drawer-inner', height: 150 }, { id: 'sp', type: 'space', height: 0 }]);
  innerWithDoors.doors.perSection[0].count = 1;
  assert.equal(model.validateSectionInterior(innerWithDoors, 0).conflicts.length, 0);
  // drzwi przesuwne: każda szuflada frontowa w pionie koliduje
  const sliding = baseCfg([{ id: 'dr', type: 'drawer', height: 0, count: 1 }, { id: 'sp', type: 'space', height: 0 }], { type: 'przesuwna' });
  sliding.doors.perSection[0].count = 0;
  res = model.validateSectionInterior(sliding, 0);
  assert.equal(res.conflicts.length, 1);
  assert.equal(res.conflicts[0].sliding, true);
  // wszystkie piony przez validateCabinetInterior
  const two = baseCfg([{ id: 'sp', type: 'space', height: 0 }], { sections: [{ width: 380, modules: [{ id: 'sp', type: 'space', height: 0 }] }, { width: 366, modules: [{ id: 'sp2', type: 'space', height: 0 }] }], doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }, { count: 0, rows: 1, splitH: 0 }] } });
  const all = model.validateCabinetInterior(two);
  assert.equal(all.length, 2);
  assert.equal(all.every((x) => x.ok), true);
});

test('S484 (4): UI Kreatora — inline błąd przy polu (wpis zostaje, aria-invalid), podświetlenie modułu, komunikaty i i18n PL/EN', () => {
  const cab = read('public/js/cabinet.js');
  assert.ok(cab.includes('validateModuleHeight, validateSectionInterior'), 'import walidacji z cabinet-model');
  assert.ok(cab.includes('let modHeightErrors = {};'), 'stan błędów wysokości modułów');
  assert.ok(cab.includes('validateModuleHeight(mod, el.value)'), 'handler wysokości używa walidacji');
  assert.ok(cab.includes('modHeightErrors[mod.id] = { si: selectedSection, mid: mod.id, typed:'), 'błąd zapisany inline (wpisana wartość)');
  assert.ok(cab.includes('const hVal = terr ? String(terr.typed) : fmt(mod.height);'), 'wpisana wartość zostaje w polu');
  assert.ok(cab.includes('const hExtra = errInp ? \' aria-invalid="true"\' : \'\';'), 'aria-invalid na polu wysokości');
  assert.ok(cab.includes("' cb-mod-err-inp'"), 'klasa błędu na polu');
  assert.ok(cab.includes("' cb-mod-err-row'") && cab.includes("' cb-mod-conflict-row'") && cab.includes("' cb-mod-overflow-row'"), 'podświetlenie modułu (klasy wiersza)');
  assert.ok(cab.includes('data-mod-err="') && cab.includes('data-overflow-err="1"') && cab.includes('data-door-conflict="1"'), 'komunikat przy polu/modułu (data-atrybuty)');
  assert.ok(cab.includes('cb-overflow-err') && cab.includes('cb-door-conflict') && cab.includes('cb-mod-conflict-err'), 'klasy komunikatów błędów');
  assert.ok(cab.includes('validateSectionInterior(cfg, si)'), 'render liczy walidację wnętrza pionu');
  assert.ok(cab.includes("' aria-invalid=\"true\" class=\"cb-mod-err-inp\"'"), 'aria-invalid na polu drzwi przy konflikcie');
  assert.ok(cab.includes('cb.modErrMin') && cab.includes('cb.modErrMax') && cab.includes('cb.modErrInvalid') && cab.includes('cb.modErrOverflow') && cab.includes('cb.modErrDrawerDoor') && cab.includes('cb.modErrDoorConflict'), 'komunikaty z i18n');
  // brak starego cichego clampowania wysokości w handlerze
  assert.equal(cab.includes("else if (mod.type === 'drawer-inner') mod.height = Math.max(60, Math.min(600, v || 150));"), false, 'brak cichego clampowania drawer-inner');
  assert.equal(cab.includes("else if (mod.type === 'rod') mod.height = Math.max(30, Math.min(200, v || 60));"), false, 'brak cichego clampowania rod');
  assert.ok(cab.includes("if (!isModHeight) modHeightErrors = {};"), 'błędy wysokości czyszczone przy innych zmianach');
  // CSS podświetlenia
  const css = read('public/style.css');
  assert.ok(css.includes('.cb-mod-row.cb-mod-err-row') && css.includes('.cb-mod-err-inp') && css.includes('.cb-mod-err {'), 'CSS: podświetlenie modułu i pola');
  // i18n PL/EN + parytet
  const keys = ['cb.modErrMin', 'cb.modErrMax', 'cb.modErrInvalid', 'cb.modErrOverflow', 'cb.modErrDrawerDoor', 'cb.modErrDoorConflict'];
  i18n.setLang('pl'); const pl = keys.map((k) => i18n.t(k));
  i18n.setLang('en'); const en = keys.map((k) => i18n.t(k));
  keys.forEach((k, idx) => {
    assert.notEqual(pl[idx], k, 'PL: ' + k);
    assert.notEqual(en[idx], k, 'EN: ' + k);
    assert.notEqual(pl[idx], en[idx], 'PL/EN różne: ' + k);
  });
  assert.ok(pl[0].includes('{min}') && en[0].includes('{min}'), 'modErrMin: {min}');
  assert.ok(pl[3].includes('{sum}') && pl[3].includes('{inner}') && pl[3].includes('{over}') && en[3].includes('{over}'), 'modErrOverflow: placeholdery');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  i18n.setLang('pl');
});
