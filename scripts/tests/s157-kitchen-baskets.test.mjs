// S157: kosze kuchenne i cargo wg Belmeb — cargo 150-500, Maxima, segregacja 2x15/3x15, ociekacz GTV, reling.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as shopping from '../../public/js/shopping.js';
import * as pricing from '../../public/js/pricing.js';
import * as i18n from '../../public/js/i18n.js';
import * as decorations from '../../public/js/decorations.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { hardwareSku } from '../../public/js/fitting-skus.js';
import * as moduleLibrary from '../../public/js/module-library.js';

function baseRun(items, over) {
  return Object.assign({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: items || []
  }, over || {});
}
function setup(run) {
  store.setState(store.emptyState('S157'));
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setOpenings([]);
  kitchen.setKitchenRun(run);
}
function groupFor(itemId, part) {
  return (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenItemId === itemId && (part == null || g.kitchenPart === part)) || null;
}
function elIn(g) { return g ? (store.state.elements || []).filter((e) => e.groupId === g.id) : []; }
function meshCount(el) {
  const g = new THREE.Group();
  applianceGroup(el, g);
  let n = 0;
  g.traverse((o) => { if (o.isMesh) n++; });
  return n;
}
function meshBounds(el) {
  const g = new THREE.Group();
  applianceGroup(el, g);
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g);
  return { min: bb.min, max: bb.max, w: bb.max.x - bb.min.x, h: bb.max.y - bb.min.y, d: bb.max.z - bb.min.z };
}
function fitOf(key) {
  const totals = bom.pricingTotals();
  return (totals.fitItems || []).find((x) => x.key === key) || null;
}

test('S157: KITCHEN_TYPES — cargo 150-500, Maxima, segregacja 2×15/3×15 z etykietami PL/EN', () => {
  const widths = [150, 200, 250, 300, 400, 500];
  for (const w of widths) {
    const key = w === 300 ? 'cargo' : 'cargo-' + w;
    const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === key);
    assert.ok(tp, 'typ ' + key + ' w palecie');
    assert.equal(tp.kind, 'szafka-cargo');
    assert.equal(tp.zone, 'base');
    assert.equal(tp.w, w, key + ': szerokość domyślna');
    assert.equal(tp.front, 'pullout');
    assert.ok(tp.labelKey && i18n.tIn(tp.labelKey, 'pl') !== tp.labelKey, key + ': PL label');
    assert.ok(tp.labelKey && i18n.tIn(tp.labelKey, 'en') !== tp.labelKey, key + ': EN label');
  }
  assert.match(i18n.tIn('kt.type.cargo150', 'pl'), /Cargo 150/);
  assert.match(i18n.tIn('kt.type.cargo500', 'en'), /Cargo 500/);
  assert.match(i18n.tIn('kt.type.cargo', 'pl'), /Cargo/); // S425: jeden typ Cargo (szerokość w panelu) — bez wariantów 150-500 w palecie

  const maxima = kitchen.KITCHEN_TYPES.find((t) => t.key === 'cargo-maxima');
  assert.ok(maxima, 'cargo-maxima w palecie');
  assert.equal(maxima.kind, 'szafka-cargo');
  assert.equal(maxima.params.cargoMaxima, true);
  assert.equal(maxima.params.shelfCount, 2, 'Maxima: 2 kosze');
  assert.match(i18n.tIn('kt.type.cargoMaxima', 'pl'), /Maxima.*2 kosze/);
  assert.match(i18n.tIn('kt.type.cargoMaxima', 'en'), /Maxima.*2 baskets/);

  const w2 = kitchen.KITCHEN_TYPES.find((t) => t.key === 'waste-2x15');
  const w3 = kitchen.KITCHEN_TYPES.find((t) => t.key === 'waste-3x15');
  assert.ok(w2 && w3, 'typy segregacji w palecie');
  assert.equal(w2.kind, 'szafka-kosz'); assert.equal(w2.w, 450); assert.equal(w2.params.wasteConfig, '2x15');
  assert.equal(w3.kind, 'szafka-kosz'); assert.equal(w3.w, 600); assert.equal(w3.params.wasteConfig, '3x15');
  assert.match(i18n.tIn('kt.type.waste2x15', 'pl'), /Segregacja odpadów 2×15 l/);
  assert.match(i18n.tIn('kt.type.waste2x15', 'en'), /segregation 2×15 l/i);
  assert.match(i18n.tIn('kt.type.waste3x15', 'pl'), /Segregacja odpadów 3×15 l/);
  assert.match(i18n.tIn('kt.type.waste3x15', 'en'), /segregation 3×15 l/i);

  const parity = i18n.checkI18nParity();
  assert.equal(parity.ok, true, 'i18n PL/EN: pl=' + parity.missingInPl.join(',') + ' en=' + parity.missingInEn.join(','));
  for (const key of ['kt.wasteConfig', 'kt.sinkDrainer', 'kt.wallReling', 'dec.ociekacz', 'dec.reling']) {
    assert.ok(i18n.tIn(key, 'pl') !== key && i18n.tIn(key, 'en') !== key, 'brak tłumaczenia ' + key);
  }
});

test('S157: cargo 150-500 — kosze w 3D mają szerokość cargo, a BOM/pricing liczy Cargo wg szerokości', () => {
  i18n.setLang('pl');
  for (const w of [150, 200, 250, 300, 400, 500]) {
    const key = w === 300 ? 'cargo' : 'cargo-' + w;
    setup(baseRun([{ id: 'k-c', type: key, width: w, height: 720, depth: 560 }]));
    kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
    const g = groupFor('k-c');
    assert.ok(g, key + ': grupa w projekcie');
    assert.equal(g.kitchenKind, 'szafka-cargo');
    const els = elIn(g);
    const baskets = els.filter((e) => e.appliance === 'cargo-basket');
    assert.ok(baskets.length >= 1, key + ': kosze cargo w 3D');
    assert.ok(baskets.every((e) => e.cargoWidth === w), key + ': cargoWidth na koszach');
    assert.ok(baskets.every((e) => e.width <= w - 36), key + ': kosz mieści się w korpusie');
    const hwKey = 'cargo' + w;
    const b = bom.computeBOM();
    assert.equal(b.hardware[hwKey], 1, 'BOM: ' + hwKey);
    assert.ok(pricing.PRICES.hardware[hwKey] > 0, 'cena PRICES.hardware.' + hwKey);
    const fit = fitOf(hwKey);
    assert.ok(fit, 'fitItem ' + hwKey);
    assert.match(fit.name, new RegExp('Cargo ' + w + ' \\(wysuwany\\)'));
    assert.equal(fit.unitPrice, pricing.PRICES.hardware[hwKey]);
    assert.equal(fit.qty, 1);
    assert.equal(fit.amount, pricing.PRICES.hardware[hwKey]);
    assert.equal(hardwareSku(hwKey), 'cargo-basket-' + w);
  }
});

test('S157: cargo Maxima — 2 kosze, 2 poziomy (cargoTiers=2), BOM i cena Maxima', () => {
  i18n.setLang('pl');
  setup(baseRun([{ id: 'k-max', type: 'cargo-maxima', width: 300, height: 720, depth: 560 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const g = groupFor('k-max');
  assert.ok(g, 'grupa Maxima');
  const baskets = elIn(g).filter((e) => e.appliance === 'cargo-basket');
  assert.equal(baskets.length, 2, 'Maxima: 2 kosze');
  assert.ok(baskets.every((e) => e.cargoMaxima === true), 'Maxima: flaga cargoMaxima');
  assert.ok(baskets.every((e) => e.cargoTiers === 2), 'Maxima: 2 poziomy kosza');
  assert.ok(baskets.every((e) => e.cargoWidth === 300));
  const ys = baskets.map((e) => e.transform.y).sort((a, b) => a - b);
  assert.ok(ys[1] - ys[0] > 150, 'kosze na 2 poziomach (odstęp > 150): ' + (ys[1] - ys[0]));

  // 3D: Maxima ma więcej ramek/prętów niż zwykły kosz
  const plain = meshCount({ appliance: 'cargo-basket', width: 240, height: 120, depth: 400, cargoTiers: 1 });
  const max = meshCount({ appliance: 'cargo-basket', width: 240, height: 176, depth: 400, cargoTiers: 2 });
  assert.ok(max > plain, 'Maxima 2-poziomowa: więcej siatek (' + max + ' > ' + plain + ')');

  const b = bom.computeBOM();
  assert.equal(b.hardware.cargoMaxima, 1, 'BOM: cargoMaxima');
  assert.equal(b.hardware.cargo300, undefined, 'Maxima nie liczy się jako zwykłe cargo 300');
  assert.ok(pricing.PRICES.hardware.cargoMaxima > pricing.PRICES.hardware.cargo300, 'Maxima droższa od Cargo 300');
  const fit = fitOf('cargoMaxima');
  assert.ok(fit, 'fitItem cargoMaxima');
  assert.match(fit.name, /Cargo Maxima \(2 kosze\)/);
  assert.equal(fit.unitPrice, pricing.PRICES.hardware.cargoMaxima);
});

test('S157: segregacja odpadów 2×15 l (450) i 3×15 l (600) — kolorowe pojemniki, BOM i ceny', () => {
  i18n.setLang('pl');
  const cases = [
    { key: 'waste-2x15', width: 450, count: 2, cfg: '2x15', hw: 'waste2x15', re: /Segregacja odpadów 2×15 l/, nameRe: /15 l/ },
    { key: 'waste-3x15', width: 600, count: 3, cfg: '3x15', hw: 'waste3x15', re: /Segregacja odpadów 3×15 l/, nameRe: /15 l/ },
    { key: 'waste', width: 450, count: 2, cfg: '2x30', hw: 'waste', re: /2×30 l/, nameRe: /2×30 l/ }
  ];
  for (const c of cases) {
    setup(baseRun([{ id: 'k-w', type: c.key, width: c.width, height: 720, depth: 560 }]));
    kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
    const g = groupFor('k-w');
    assert.ok(g, c.key + ': grupa');
    const bins = elIn(g).filter((e) => e.appliance === 'waste-bin');
    assert.equal(bins.length, c.count, c.key + ': liczba pojemników');
    assert.ok(bins.every((e) => e.wasteConfig === c.cfg), c.key + ': wasteConfig');
    assert.ok(bins.every((e) => c.nameRe.test(e.name)), c.key + ': nazwa pojemnika ' + (bins[0] && bins[0].name));
    assert.ok(bins.every((e) => e.width >= 80 && e.width * c.count <= c.width), c.key + ': szerokości mieszczą się w szafce');
    // pozycje X nie wychodzą poza korpus (uwzględniamy obrót grupy: lokalnie w osi X)
    const innerW = c.width - 36;
    const door = elIn(g).find((e) => e.type === 'door' && e.doorType === 'pullout');
    const cx = door ? door.transform.x : 0;
    const xs = bins.map((e) => e.transform.x - cx).sort((a, b) => a - b);
    assert.ok(xs[0] - bins[0].width / 2 >= -innerW / 2 - 0.5, c.key + ': lewy pojemnik w korpusie');
    assert.ok(xs[xs.length - 1] + bins[0].width / 2 <= innerW / 2 + 0.5, c.key + ': prawy pojemnik w korpusie');
    if (c.cfg !== '2x30') {
      const colors = new Set(bins.map((e) => e.binColor));
      assert.equal(colors.size, c.count, c.key + ': każdy pojemnik ma inny kolor');
      assert.ok(bins.every((e) => Number.isFinite(e.binColor)), c.key + ': binColor ustawiony');
      assert.ok(bins.every((e) => e.height <= 280), c.key + ': pojemniki 15 l niższe niż 30 l');
    }
    const b = bom.computeBOM();
    assert.equal(b.hardware[c.hw], 1, 'BOM: ' + c.hw);
    assert.ok(pricing.PRICES.hardware[c.hw] > 0, 'cena ' + c.hw);
    const fit = fitOf(c.hw);
    assert.ok(fit, 'fitItem ' + c.hw);
    assert.match(fit.name, c.re);
    assert.equal(fit.unitPrice, pricing.PRICES.hardware[c.hw]);
    assert.equal(hardwareSku(c.hw), c.hw === 'waste' ? 'waste-bin-2x30' : 'waste-bin-' + c.cfg);
  }
  // szablon bezpośrednio: szafka-kosz 600 z wasteConfig 3x15 ma 3 kosze; domyślnie nadal 2×30
  const els3 = templates.generateFor('szafka-kosz', { materialId: 'm-white18', width: 600, height: 720, depth: 560, doors: 0, wasteConfig: '3x15' });
  assert.equal(els3.filter((e) => e.appliance === 'waste-bin').length, 3, 'szablon: 3 kosze 15 l');
  const elsDef = templates.generateFor('szafka-kosz', { materialId: 'm-white18', width: 450, height: 720, depth: 560, doors: 0 });
  const defBins = elsDef.filter((e) => e.appliance === 'waste-bin');
  assert.equal(defBins.length, 2, 'szablon domyślnie: 2 kosze');
  assert.ok(defBins.every((e) => e.wasteConfig === '2x30'));
});

test('S157: ociekacz GTV Basic — opcja szafki pod zlew, dekoracja, 3D taca+pręty i BOM', () => {
  i18n.setLang('pl');
  const dec = decorations.decorationById('ociekacz');
  assert.ok(dec, 'dekoracja ociekacz w katalogu');
  assert.equal(dec.proc, 'dish-drainer');
  assert.deepEqual([dec.width, dec.height, dec.depth], [460, 190, 380]);

  // domyślnie szafka pod zlew bez ociekacza
  setup(baseRun([{ id: 'k-sink', type: 'sink', width: 800, height: 720, depth: 560, doors: 2 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  let g = groupFor('k-sink');
  assert.ok(g, 'grupa zlew');
  assert.equal(elIn(g).filter((e) => e.appliance === 'dish-drainer').length, 0, 'domyślnie brak ociekacza');
  assert.equal(bom.computeBOM().hardware.ociekacz || 0, 0, 'domyślnie BOM nie liczy ociekacza');

  // włączenie opcji sinkDrainer
  kitchen.getKitchenRun().items[0].sinkDrainer = true;
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  g = groupFor('k-sink');
  const drains = elIn(g).filter((e) => e.appliance === 'dish-drainer');
  assert.equal(drains.length, 1, 'jeden ociekacz w szafce pod zlew');
  const d = drains[0];
  assert.equal(d.noCollide, true);
  assert.ok(d.width <= 500 && d.depth <= 380 && d.height <= 200, 'wymiary ociekacza');
  assert.ok(d.transform.y >= 100 + 18, 'ociekacz na dnie szafki (nad nóżkami)');
  assert.ok(pricing.PRICES.hardware.ociekacz > 0);
  assert.equal(bom.computeBOM().hardware.ociekacz, 1, 'BOM: ociekacz');
  const fit = fitOf('ociekacz');
  assert.ok(fit, 'fitItem ociekacz');
  assert.match(fit.name, /Ociekacz GTV Basic/);
  assert.equal(fit.unitPrice, pricing.PRICES.hardware.ociekacz);
  assert.equal(fit.qty, 1);
  assert.equal(hardwareSku('ociekacz'), 'gtv-drainer-basic');

  // szablon bezpośrednio: drainer: true dodaje element
  const els = templates.generateFor('szafka-pod-zlew', { materialId: 'm-white18', width: 800, height: 720, depth: 560, doors: 2, drainer: true });
  assert.equal(els.filter((e) => e.appliance === 'dish-drainer').length, 1, 'szablon pod zlew z ociekaczem');

  // geometria 3D: taca + rama + pręty
  const n = meshCount({ appliance: 'dish-drainer', width: 460, height: 190, depth: 380 });
  assert.ok(n >= 12, 'ociekacz 3D: siatki ' + n);
  const bb = meshBounds({ appliance: 'dish-drainer', width: 460, height: 190, depth: 380 });
  assert.ok(Math.abs(bb.w - 460) < 2, 'szerokość ociekacza 460: ' + bb.w);
  assert.ok(Math.abs(bb.h - 190) < 2, 'wysokość ociekacza 190: ' + bb.h);
  assert.ok(Math.abs(bb.d - 380) < 2, 'głębokość ociekacza 380: ' + bb.d);
  assert.ok(bb.min.y > -0.5 && bb.min.y < 1, 'ociekacz od y=0');
});

test('S157: reling — dekoracja i opcja pod szafką wiszącą, 3D, BOM i cena', () => {
  i18n.setLang('pl');
  const dec = decorations.decorationById('reling');
  assert.ok(dec, 'dekoracja reling w katalogu');
  assert.equal(dec.proc, 'reling');

  setup(baseRun([{ id: 'k-wall', type: 'wall-door', width: 600, height: 700, depth: 320, doors: 2, shelfCount: 1 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  assert.equal((store.state.groups || []).filter((g) => g && g.kitchenPart === 'reling').length, 0, 'domyślnie brak relingu');

  kitchen.getKitchenRun().items[0].wallReling = true;
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const g = groupFor('k-wall', 'reling');
  assert.ok(g, 'grupa reling pod szafką');
  const rel = elIn(g).find((e) => e.appliance === 'reling');
  assert.ok(rel, 'element reling');
  assert.ok(rel.width >= 160 && rel.width <= 500, 'szerokość relingu');
  assert.ok(rel.transform.y < kitchen.WALL_BASE_Y, 'reling pod dolną krawędzią szafki wiszącej');
  assert.ok(rel.transform.y + rel.height <= kitchen.WALL_BASE_Y - 17, 'górny pręt 18 mm pod szafką');
  assert.equal(bom.computeBOM().hardware.reling, 1, 'BOM: reling');
  const fit = fitOf('reling');
  assert.ok(fit, 'fitItem reling');
  assert.match(fit.name, /Reling/);
  assert.equal(fit.unitPrice, pricing.PRICES.hardware.reling);
  assert.equal(fit.qty, 1);
  assert.equal(fit.unit, i18n.t('shop.unit.pcs'));
  assert.equal(hardwareSku('reling'), 'reling-kitchen');

  const n = meshCount({ appliance: 'reling', width: 500, height: 80, depth: 50 });
  assert.ok(n >= 6, 'reling 3D: siatki ' + n);
  const bb = meshBounds({ appliance: 'reling', width: 500, height: 80, depth: 50 });
  assert.ok(bb.w <= 501 && bb.h <= 81 && bb.d <= 51, 'reling w obrysie: ' + bb.w + 'x' + bb.h + 'x' + bb.d);
  assert.ok(bb.min.y >= -0.5 && bb.max.y <= 80.5, 'reling w pionie 0..80');
});

test('S157: lista zakupów i cennik zawierają nowe pozycje z PRICES; elewacja rysuje warianty', () => {
  i18n.setLang('pl');
  const run = baseRun([
    { id: 'k-c150', type: 'cargo-150', width: 150, height: 720, depth: 560 },
    { id: 'k-cmax', type: 'cargo-maxima', width: 300, height: 720, depth: 560 },
    { id: 'k-w2', type: 'waste-2x15', width: 450, height: 720, depth: 560 },
    { id: 'k-w3', type: 'waste-3x15', width: 600, height: 720, depth: 560 },
    { id: 'k-sink', type: 'sink', width: 800, height: 720, depth: 560, doors: 2, sinkDrainer: true },
    { id: 'k-wall', type: 'wall-door', width: 600, height: 700, depth: 320, doors: 2, shelfCount: 1, wallReling: true }
  ]);
  setup(run);
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const svg = kitchen.buildElevationSVG(lay);
  for (const t of ['cargo-150', 'cargo-maxima', 'waste-2x15', 'waste-3x15']) {
    assert.match(svg, new RegExp('data-type="' + t + '"'), 'elewacja: ' + t);
  }
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });

  const sh = shopping.computeShopping();
  const items = (sh.groups || []).reduce((acc, g) => acc.concat(g.items || []), []);
  const byName = (re) => items.find((x) => re.test(x.name || ''));
  assert.ok(byName(/Cargo 150/), 'lista zakupów: Cargo 150');
  assert.ok(byName(/Cargo Maxima/), 'lista zakupów: Cargo Maxima');
  assert.ok(byName(/Segregacja odpadów 2×15 l/), 'lista zakupów: segregacja 2×15');
  assert.ok(byName(/Segregacja odpadów 3×15 l/), 'lista zakupów: segregacja 3×15');
  assert.ok(byName(/Ociekacz GTV/), 'lista zakupów: ociekacz GTV');
  assert.ok(byName(/Reling/), 'lista zakupów: reling');
  const c150 = byName(/Cargo 150/);
  assert.equal(c150.unitPrice, pricing.PRICES.hardware.cargo150, 'lista: cena Cargo 150 z PRICES');
  const gtv = byName(/Ociekacz GTV/);
  assert.equal(gtv.unitPrice, pricing.PRICES.hardware.ociekacz, 'lista: cena ociekacza z PRICES');

  // cennik: wszystkie nowe klucze okuć mają ceny i etykiety PL/EN
  for (const key of ['cargo150', 'cargo200', 'cargo250', 'cargo300', 'cargo400', 'cargo500', 'cargoMaxima', 'waste2x15', 'waste3x15', 'ociekacz', 'reling']) {
    assert.ok(Number(pricing.PRICES.hardware[key]) > 0, 'PRICES.hardware.' + key);
    assert.notEqual(i18n.tIn('hw.' + key, 'pl'), 'hw.' + key, 'hw.' + key + ' PL');
    assert.notEqual(i18n.tIn('hw.' + key, 'en'), 'hw.' + key, 'hw.' + key + ' EN');
    assert.notEqual(i18n.tIn('prices.hw.' + key, 'pl'), 'prices.hw.' + key, 'prices.hw.' + key + ' PL');
    assert.notEqual(i18n.tIn('prices.hw.' + key, 'en'), 'prices.hw.' + key, 'prices.hw.' + key + ' EN');
  }
  // BOM tekstowy/HTML zawiera pozycje wariantowe
  const b = bom.computeBOM();
  const html = bom.bomHTML();
  assert.match(html, /Cargo 150/, 'BOM HTML: Cargo 150');
  assert.match(html, /Segregacja odpadów 2×15 l/, 'BOM HTML: segregacja 2×15');
  assert.match(html, /Ociekacz GTV Basic/, 'BOM HTML: ociekacz GTV');
  assert.match(html, /Reling/, 'BOM HTML: reling');
  assert.equal(b.hardware.ociekacz, 1);
  assert.equal(b.hardware.reling, 1);
});

test('S157: biblioteka modułów — cargo 150, Maxima i segregacja 2×15 / 3×15', () => {
  const ids = ['szafka-cargo-150', 'szafka-cargo-maxima-300', 'szafka-kosz-2x15-450', 'szafka-kosz-3x15-600'];
  for (const id of ids) {
    const item = moduleLibrary.MODULE_LIBRARY.find((m) => m.id === id);
    assert.ok(item, 'moduł ' + id + ' w bibliotece');
    assert.equal(item.category, 'kitchen');
    assert.ok(i18n.tIn(item.labelKey, 'pl') !== item.labelKey, id + ': label PL');
    assert.ok(i18n.tIn(item.labelKey, 'en') !== item.labelKey, id + ': label EN');
    assert.ok(i18n.tIn(item.specKey, 'pl') !== item.specKey, id + ': spec PL');
    assert.ok(i18n.tIn(item.specKey, 'en') !== item.specKey, id + ': spec EN');
    const tpl = templates.getTemplate(item.kind);
    assert.ok(tpl, id + ': szablon ' + item.kind);
    const els = templates.generateFor(item.kind, Object.assign({}, tpl.defaults, moduleLibrary.resolveModuleParams(item)));
    assert.ok(els.length > 0, id + ': generuje elementy');
    if (id === 'szafka-cargo-150') {
      assert.equal(item.dims.w, 150);
      const baskets = els.filter((e) => e.appliance === 'cargo-basket');
      assert.ok(baskets.length >= 1 && baskets.every((e) => e.cargoWidth === 150), 'cargo 150: kosze');
    } else if (id === 'szafka-cargo-maxima-300') {
      const baskets = els.filter((e) => e.appliance === 'cargo-basket');
      assert.equal(baskets.length, 2, 'Maxima: 2 kosze');
      assert.ok(baskets.every((e) => e.cargoMaxima === true && e.cargoTiers === 2));
    } else if (id === 'szafka-kosz-2x15-450') {
      const bins = els.filter((e) => e.appliance === 'waste-bin');
      assert.equal(bins.length, 2, 'segregacja 2×15: 2 pojemniki');
      assert.ok(bins.every((e) => e.wasteConfig === '2x15' && Number.isFinite(e.binColor)));
    } else if (id === 'szafka-kosz-3x15-600') {
      const bins = els.filter((e) => e.appliance === 'waste-bin');
      assert.equal(bins.length, 3, 'segregacja 3×15: 3 pojemniki');
      assert.ok(bins.every((e) => e.wasteConfig === '3x15' && Number.isFinite(e.binColor)));
    }
  }
});
