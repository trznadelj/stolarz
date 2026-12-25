import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as bom from '../../public/js/bom.js';
import * as shopping from '../../public/js/shopping.js';
import * as pricing from '../../public/js/pricing.js';
import * as drc from '../../public/js/drc.js';
import * as i18n from '../../public/js/i18n.js';
import {
  DRAWER_SYSTEMS, drawerSystemById, drawerDims, pickRunnerLength,
  normalizeRunnerLength, isStandardRunnerLength, runnerSpec
} from '../../public/js/drawer-systems.js';
import { runnerSku, fittingCatalog } from '../../public/js/fitting-skus.js';
import { resetStore } from './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);

// S159: nowe systemy szuflad z oferty Belmeb (id -> oczekiwany SKU / typ / skrajne długości).
const NEW_SYSTEMS = {
  merivobox: { sku: 'belmeb-merivobox', kind: 'box', min: 270, max: 650 },
  'merivobox-tipon': { sku: 'belmeb-merivobox-tipon', kind: 'box', min: 270, max: 650 },
  blumotion: { sku: 'belmeb-blumotion', kind: 'undermount', min: 250, max: 600 },
  'servo-drive': { sku: 'belmeb-servo-drive', kind: 'undermount', min: 250, max: 600 },
  'actro-you': { sku: 'belmeb-actro-you', kind: 'undermount', min: 250, max: 700 },
  undermount: { sku: 'belmeb-undermount', kind: 'undermount', min: 250, max: 600 },
  smove: { sku: 'belmeb-smove', kind: 'box', min: 270, max: 650 }
};

test('S159: katalog systemow szuflad Belmeb — typy, SKU, dlugosci, ceny tylko w PRICES', () => {
  pricing.resetPriceOverrides();
  for (const [id, exp] of Object.entries(NEW_SYSTEMS)) {
    const sys = drawerSystemById(id);
    assert.equal(sys.id, id, 'system w katalogu: ' + id);
    assert.equal(sys.sku, exp.sku, 'SKU belmeb-*: ' + id);
    assert.ok(sys.sku.startsWith('belmeb-'), 'SKU prefix belmeb-: ' + sys.sku);
    assert.equal(sys.kind, exp.kind, 'typ prowadnicy: ' + id);
    assert.ok(sys.lengths.includes(exp.min), id + ': min ' + exp.min);
    assert.ok(sys.lengths.includes(exp.max), id + ': max ' + exp.max);
    assert.equal(sys.price, undefined, id + ': cena nie w katalogu systemow');
    assert.ok(Number(pricing.PRICES.runners[id]) > 0, id + ': cena w PRICES.runners');
    assert.equal(pricing.runnerPrice(sys, 500), pricing.PRICES.runners[id], id + ': cena 500 mm = baza');
    assert.ok(sys.note && sys.note.pl && sys.note.en, id + ': opis PL/EN');
    assert.ok(sys.loadKg > 0 && sys.clearance >= 0, id + ': dane techniczne');
    assert.ok(runnerSku(sys, 500) === exp.sku + '-500', id + ': SKU z dlugoscia');
    assert.equal(pricing.PRICES.runners[id], pricing.defaultPriceFor('runners', id), id + ': cena domyslna w cenniku');
  }
  // Wszystkie systemy maja cene w PRICES (jedno zrodlo cen).
  for (const s of DRAWER_SYSTEMS) assert.ok(Number(pricing.PRICES.runners[s.id]) > 0, 'brak ceny w PRICES.runners: ' + s.id);
  // Katalog okuć (SKU) zawiera nowe systemy.
  const cat = fittingCatalog();
  for (const id of Object.keys(NEW_SYSTEMS)) {
    assert.ok(cat.some((x) => x.type === 'runner' && x.id === id && x.sku.startsWith('belmeb-')), 'fittingCatalog: ' + id);
  }
  // Warianty mechaniki zrealizowane jako systemy: Tip-On, Blumotion, Servo-Drive.
  const byName = (re) => DRAWER_SYSTEMS.filter((s) => re.test(s.name));
  assert.ok(byName(/TIP-ON/i).length >= 1, 'TIP-ON');
  assert.ok(byName(/BLUMOTION/i).length >= 1, 'BLUMOTION');
  assert.ok(byName(/SERVO-DRIVE/i).length >= 1, 'SERVO-DRIVE');
  assert.ok(byName(/MERIVOBOX/i).length >= 1, 'MERIVOBOX');
  assert.ok(byName(/Actro YOU/i).length >= 1, 'Actro YOU');
  assert.ok(byName(/SMOVE/i).length >= 1, 'SMOVE');
  assert.ok(byName(/dolnego montażu/i).length >= 1, 'prowadnice dolnego montazu');
});

test('S159: wymiarowka i dobor dlugosci nowych systemow', () => {
  const box = drawerDims({ runner: 'merivobox', width: 600, height: 200, openingWidth: 564, runnerLength: 500 });
  assert.equal(box.metal, true);
  assert.equal(box.boxOuterW, 564 - 42, 'box: swiatlo 21 mm/strona');
  assert.equal(box.sideH, 83, 'MERIVOBOX: wysokosc boku systemu');
  assert.equal(box.boxDepth, 500);
  const under = drawerDims({ runner: 'blumotion', width: 600, height: 200, openingWidth: 564, runnerLength: 500 });
  assert.equal(under.metal, false, 'ukryta pod dnem: skrzynia z plyty');
  assert.equal(under.boxOuterW, 564 - 10, 'undermount: swiatlo 5 mm/strona');
  assert.equal(under.sideT, 16);
  const actro = drawerSystemById('actro-you');
  assert.equal(pickRunnerLength(actro, 720), 700);
  assert.equal(pickRunnerLength(actro, 680), 650);
  assert.equal(normalizeRunnerLength(actro, 700), 700);
  assert.equal(isStandardRunnerLength(actro, 700), true);
  const merivo = drawerSystemById('merivobox');
  assert.equal(isStandardRunnerLength(merivo, 650), true);
  assert.equal(isStandardRunnerLength(merivo, 620), false, '620 mm niedostepne w MERIVOBOX');
  assert.equal(normalizeRunnerLength(merivo, 620), 600);
  assert.equal(normalizeRunnerLength(drawerSystemById('lm-rolkowa'), 650), 600, 'stary system: max 600');
  const spec = runnerSpec({ runner: 'servo-drive', runnerLength: 680 });
  assert.equal(spec.sys.id, 'servo-drive');
  assert.equal(spec.length, 600);
  assert.equal(spec.standard, false);
});

test('S159: BOM, wycena i lista zakupow — pary wg liczby szuflad, SKU belmeb-*', () => {
  resetStore(store);
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  const a = store.newDrawer({ name: 'Merivo A', dimsV: 2, runner: 'merivobox', runnerLength: 500, depth: 500 });
  const b2 = store.newDrawer({ name: 'Merivo B', dimsV: 2, runner: 'merivobox', runnerLength: 500, depth: 500 });
  const c = store.newDrawer({ name: 'TipOn C', dimsV: 2, runner: 'merivobox-tipon', runnerLength: 500, depth: 500 });
  const d = store.newDrawer({ name: 'Actro D', dimsV: 2, runner: 'actro-you', runnerLength: 650, depth: 650 });
  store.state.elements = [a, b2, c, d];

  const b = bom.computeBOM();
  const r500 = b.runners.find((r) => r.id === 'merivobox' && r.length === 500);
  assert.ok(r500, 'BOM: MERIVOBOX 500');
  assert.equal(r500.count, 2, '2 szuflady = 2 pary');
  const rTip = b.runners.find((r) => r.id === 'merivobox-tipon' && r.length === 500);
  assert.ok(rTip && rTip.count === 1, 'BOM: TIP-ON 500');
  const rActro = b.runners.find((r) => r.id === 'actro-you' && r.length === 650);
  assert.ok(rActro && rActro.count === 1, 'BOM: Actro YOU 650');
  const txt = bom.bomText(bom.groupRows(b.rows));
  assert.ok(txt.includes('MERIVOBOX'), 'BOM tekst: nazwa systemu');
  assert.ok(txt.includes('belmeb-merivobox-500'), 'BOM tekst: SKU belmeb-*');

  const p = bom.pricingTotals();
  const p500 = p.runners.find((r) => r.id === 'merivobox' && r.length === 500);
  assert.ok(p500);
  assert.equal(p500.count, 2);
  assert.equal(p500.unitPrice, pricing.PRICES.runners.merivobox);
  assert.equal(p500.total, Math.round(2 * p500.unitPrice * 100) / 100);
  const pTip = p.runners.find((r) => r.id === 'merivobox-tipon');
  assert.ok(pTip.unitPrice > p500.unitPrice, 'Tip-On drozszy od bazowego MERIVOBOX');
  const pServo = pricing.runnerPrice(drawerSystemById('servo-drive'), 500);
  assert.ok(pServo > pTip.unitPrice, 'Servo-Drive najdrozszy');

  const sh = shopping.computeShopping();
  const items = sh.groups.reduce((acc, g) => acc.concat(g.items), []);
  const shMerivo = items.find((it) => /MERIVOBOX/.test(it.name) && /500 mm/.test(it.name) && !/TIP-ON/.test(it.name));
  assert.ok(shMerivo, 'lista zakupow: MERIVOBOX 500');
  assert.equal(shMerivo.qty, 2);
  assert.equal(shMerivo.unitPrice, pricing.PRICES.runners.merivobox);
  assert.ok(String(shMerivo.sku).includes('belmeb-merivobox-500'), 'lista zakupow: SKU ' + shMerivo.sku);
  const shActro = items.find((it) => /Actro YOU/.test(it.name) && /650 mm/.test(it.name));
  assert.ok(shActro, 'lista zakupow: Actro YOU 650');
  assert.ok(String(shActro.sku).includes('belmeb-actro-you-650'));
});

test('S159: DRC sprawdza dlugosc prowadnicy wg dlugosci nowego systemu', () => {
  resetStore(store);
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  const bad = store.newDrawer({ name: 'Actro zla', runner: 'actro-you', runnerLength: 620, depth: 620 });
  const good = store.newDrawer({ name: 'Merivo OK', runner: 'merivobox', runnerLength: 650, depth: 650 });
  store.state.elements = [bad, good];
  const issues = drc.runDRC().filter((i) => i.elId === bad.id || i.elId === good.id);
  const badIssues = issues.filter((i) => i.elId === bad.id && /Actro YOU/.test(i.text));
  assert.equal(badIssues.length, 1, 'DRC: ostrzezenie o 620 mm w Actro YOU');
  assert.equal(badIssues[0].kind, 'warning');
  assert.ok(/620 mm/.test(badIssues[0].text) && /700|650/.test(badIssues[0].text), 'DRC: podpowiada standardowa dlugosc');
  assert.equal(issues.filter((i) => i.elId === good.id).length, 0, 'DRC: 650 mm jest standardowe w MERIVOBOX');
  // DRC uzywa listy dlugosci systemu (Actro YOU ma 700 mm, stary system tylko 600 mm).
  assert.equal(isStandardRunnerLength(drawerSystemById('actro-you'), 700), true);
  assert.equal(isStandardRunnerLength(drawerSystemById('actro-you'), 750), false);
});

test('S159: UI i i18n — etykieta System szuflad, parytet PL/EN', () => {
  assert.equal(i18n.tIn('p.drawerSystem', 'pl'), 'System szuflad');
  assert.equal(i18n.tIn('p.drawerSystem', 'en'), 'Drawer system');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  const propsSrc = fs.readFileSync(new URL('public/js/props.js', ROOT), 'utf8');
  assert.ok(/t\('p\.drawerSystem'\)/.test(propsSrc), 'props: etykieta System szuflad');
  assert.ok(propsSrc.includes('id="p-runner"') && propsSrc.includes('id="as-runner"'), 'props: wybor systemu w szufladzie i szafce z szufladami');
  assert.ok(/DRAWER_SYSTEMS\.map/.test(propsSrc), 'props: select z katalogu systemow');
  // Szablony szuflad korzystaja z wybranego systemu (p.runner).
  const tplSrc = fs.readFileSync(new URL('public/js/templates.js', ROOT), 'utf8');
  assert.ok(/p\.runner \|\| DEFAULT_DRAWER_SYSTEM/.test(tplSrc), 'templates: system z parametrow szafki');
});
