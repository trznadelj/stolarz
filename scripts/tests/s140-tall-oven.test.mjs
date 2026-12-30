// S140: słupek (wysoka szafka) z wbudowanym piekarnikiem / mikrofalą w kreatorze kuchni.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as templates from '../../public/js/templates.js';
import * as decorations from '../../public/js/decorations.js';
import * as i18n from '../../public/js/i18n.js';

function baseRun(items) {
  return {
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: items || [{ id: 'k-to', type: 'tall-oven', width: 600, height: 2100, depth: 560, agdConfig: 'oven' }]
  };
}
function setup(run) {
  store.setState(store.emptyState('S140'));
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setOpenings([]);
  kitchen.setKitchenRun(run);
}
const cluster = (parts) => (store.state.groups || []).filter((g) => g && g.kitchenRun && g.kitchenItemId === parts.itemId);
const elIn = (g) => (store.state.elements || []).filter((e) => e.groupId === g.id);

test('S140: typ tall-oven istnieje w palecie, ma PL/EN nazwe i wymiary 600×2100×560', () => {
  const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === 'tall-oven');
  assert.ok(tp, 'tall-oven w KITCHEN_TYPES');
  assert.equal(tp.zone, 'base');
  assert.equal(tp.kind, 'slupek-piekarnik');
  assert.equal(tp.front, 'tall-oven');
  assert.equal(tp.w, 600); assert.equal(tp.h, 2100); assert.equal(tp.d, 560);
  assert.equal(tp.tall, true);
  assert.equal(tp.labelKey, 'kt.type.tallOven');
  assert.equal(tp.shortKey, 'kt.short.tallOven');
  const pl = i18n.tIn('kt.type.tallOven', 'pl');
  const en = i18n.tIn('kt.type.tallOven', 'en');
  assert.match(pl, /Słupek z piekarnikiem/);
  assert.match(en, /Oven tower/i);
  assert.ok(i18n.tIn('kt.agdConfig', 'pl') && i18n.tIn('kt.agdConfig', 'en'), 'etykieta konfiguracji AGD PL/EN');
  for (const k of ['kt.agdConfig.oven', 'kt.agdConfig.ovenMicrowave', 'kt.agdConfig.microwave']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'klucz ' + k + ' PL/EN');
  }
  // szablon zarejestrowany (kategoria kitchen)
  assert.ok(templates.TEMPLATES.some((t) => t.kind === 'slupek-piekarnik'), 'szablon slupek-piekarnik');
  assert.equal(templates.templateCategory('slupek-piekarnik'), 'kitchen');
  // dekor mikrofali do zabudowy: standard 595×388
  const mw = decorations.decorationById('mikrofala-do-zabudowy');
  assert.ok(mw, 'dekor mikrofala-do-zabudowy');
  assert.equal(mw.proc, 'microwave');
  assert.equal(mw.width, 595); assert.equal(mw.height, 388);
  assert.ok(i18n.tIn(mw.labelKey, 'pl') !== mw.labelKey && i18n.tIn(mw.labelKey, 'en') !== mw.labelKey, 'nazwa dekoracji PL/EN');
  // dodanie do ciągu: pełna wysokość 2100, słupek
  setup(baseRun([]));
  const r = kitchen.addItem('tall-oven');
  assert.equal(r.ok, true);
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const b = lay.baseItems.find((x) => x.type.key === 'tall-oven');
  assert.ok(b, 'słupek w rzędzie dolnym');
  assert.equal(b.height, 2100);
  assert.equal(b.tall, true);
  assert.equal(b.bodyTop, 2100);
  assert.equal(kitchen.getKitchenRun().items[0].agdConfig, 'oven', 'domyślna konfiguracja: piekarnik');
});

test('S140: elewacja 2D rysuje słupek z oknem piekarnika i (w konfiguracji 2) mikrofalą nad nim', () => {
  i18n.setLang('pl');
  setup(baseRun());
  let lay = kitchen.computeLayout(kitchen.getKitchenRun());
  let svg = kitchen.buildElevationSVG(lay);
  assert.match(svg, /data-type="tall-oven"/);
  assert.match(svg, /data-height="2100"/);
  assert.match(svg, /Słupek AGD/);
  const sl = templates.tallOvenSlots(2100, 'oven');
  assert.equal(sl.ovenBottom, 880);
  assert.equal(sl.ovenTop, 1475);
  assert.equal(sl.mwBottom, null);
  // prostokąt piekarnika w oknie (X(0+4)=784, Y(1475)=1300+...): okno 592×595
  assert.ok(svg.includes('<rect x="784" y="1825" width="592" height="595"'), 'okno piekarnika w elewacji');
  // mikrofala nad piekarnikiem
  const run = kitchen.getKitchenRun();
  run.items[0].agdConfig = 'oven+microwave';
  lay = kitchen.computeLayout(kitchen.getKitchenRun());
  svg = kitchen.buildElevationSVG(lay);
  assert.ok(svg.includes('<rect x="784" y="1409" width="592" height="388"'), 'okno mikrofali nad piekarnikiem w elewacji');
  const sl2 = templates.tallOvenSlots(2100, 'oven+microwave');
  assert.ok(sl2.mwBottom != null);
  assert.ok(sl2.mwBottom > sl2.ovenTop, 'mikrofala nad piekarnikiem');
  assert.ok(sl2.mwBottom >= 1480 && sl2.mwBottom <= 1550, 'dolna krawędź mikrofali ~1480-1550: ' + sl2.mwBottom);
  assert.ok(sl2.ovenBottom >= 850 && sl2.ovenBottom <= 900, 'dolna krawędź piekarnika ~850-900: ' + sl2.ovenBottom);
  const ovC = (sl2.ovenBottom + sl2.ovenTop) / 2;
  assert.ok(ovC >= 1100 && ovC <= 1250, 'środek piekarnika ~1100-1250: ' + ovC);
  // w SVG jest drugie okno (mikrofala) — inna geometria niż sam piekarnik
  assert.notEqual(svg, kitchen.buildElevationSVG(kitchen.computeLayout(baseRun())));
  // słupek nie tworzy płyty/ani blatu: brak grupy agd-hob po wstawieniu
  setup(baseRun());
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  assert.ok(!(store.state.groups || []).some((g) => g.kitchenPart === 'agd-hob'), 'brak płyty w słupku');
});

test('S140: szafki górne omijają słupek z piekarnikiem (tall:true, S139)', () => {
  setup(baseRun([
    { id: 'k-b1', type: 'base-door', width: 600, height: 720, depth: 560 },
    { id: 'k-to', type: 'tall-oven', width: 600, height: 2100, depth: 560, agdConfig: 'oven' },
    { id: 'k-b2', type: 'base-door', width: 600, height: 720, depth: 560 }
  ]));
  assert.equal(kitchen.addItem('wall-door').ok, true);
  assert.equal(kitchen.addItem('wall-door').ok, true);
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const tall = lay.baseItems.find((b) => b.type.key === 'tall-oven');
  assert.ok(tall && tall.tall === true);
  assert.equal(tall.x0, 600); assert.equal(tall.x1, 1200);
  assert.equal(lay.wallItems.length, 2);
  assert.equal(lay.wallItems[0].x0, 0); assert.equal(lay.wallItems[0].x1, 600);
  assert.equal(lay.wallItems[1].x0, 1200, 'druga szafka przeskakuje za słupek AGD');
  assert.equal(lay.warnTallOverlap, false);
  assert.equal(lay.wallSkippedTall, true);
  // blat i cokół nie przechodzą przez słupek
  assert.ok(!lay.counterRuns.some((r) => r.x0 < 1200 && r.x1 > 600), 'blat nie przez słupek');
});

test('S140: konfiguracja piekarnik ↔ piekarnik+mikrofala ↔ mikrofala — elementy AGD w słupku', () => {
  setup(baseRun());
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  let gs = cluster({ itemId: 'k-to' });
  const furn = gs.find((g) => g.kitchenKind === 'slupek-piekarnik');
  assert.ok(furn, 'grupa korpusu słupka (slupek-piekarnik)');
  const gOven = gs.find((g) => g.kitchenPart === 'agd-oven');
  assert.ok(gOven, 'grupa piekarnika w słupku');
  assert.equal(gs.some((g) => g.kitchenPart === 'agd-microwave'), false, 'bez mikrofali w konfiguracji piekarnik');
  let ov = elIn(gOven)[0];
  assert.equal(ov.appliance, 'oven');
  assert.equal(ov.type, 'appliance');
  assert.equal(ov.transform.y, 880, 'piekarnik na wysokości 880 mm');
  assert.equal(ov.height, 595); assert.equal(ov.width, 595);
  // korpus + fronty + półki w grupie mebla
  let fEls = elIn(furn);
  let doors = fEls.filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, 'dwa fronty (dół + góra)');
  const shelfYs = fEls.filter((e) => e.type === 'panel' && Math.abs((e.transform.rx || 0) + Math.PI / 2) < 1e-6).map((e) => e.transform.y).sort((a, b) => a - b);
  assert.ok(shelfYs.some((y) => Math.abs(y - 871) < 0.01), 'półka pod piekarnikiem (881-9): ' + shelfYs);
  assert.ok(shelfYs.some((y) => Math.abs(y - 1494) < 0.01), 'półka nad piekarnikiem: ' + shelfYs);

  // 2 urządzenia
  kitchen.getKitchenRun().items[0].agdConfig = 'oven+microwave';
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  gs = cluster({ itemId: 'k-to' });
  const gMw = gs.find((g) => g.kitchenPart === 'agd-microwave');
  assert.ok(gMw, 'grupa mikrofali w słupku');
  assert.ok(gs.find((g) => g.kitchenPart === 'agd-oven'), 'piekarnik nadal jest');
  const mw = elIn(gMw)[0];
  assert.equal(mw.appliance, 'microwave');
  assert.equal(mw.type, 'appliance');
  assert.equal(mw.width, 595); assert.equal(mw.height, 388);
  assert.equal(mw.transform.y, 1503, 'mikrofala nad piekarnikiem (1503 mm; półka 18 mm nad piekarnikiem)');
  ov = elIn(gs.find((g) => g.kitchenPart === 'agd-oven'))[0];
  assert.equal(ov.transform.y, 880, 'piekarnik bez zmian');
  assert.ok(mw.transform.y > ov.transform.y + 595 - 1, 'mikrofala ponad piekarnikiem');
  // przód mikrofali licuje z przodem piekarnika (16 mm przed korpusem): środek mikrofali cofnięty o 380/2
  assert.ok(Math.abs(Math.abs(mw.transform.z - ov.transform.z) - 380 / 2) < 0.01, 'przody AGD w jednej płaszczyźnie');
  // półka między urządzeniami (1485-9) i nad mikrofalą (1884-9)
  fEls = elIn(gs.find((g) => g.kitchenKind === 'slupek-piekarnik'));
  const shelf2 = fEls.filter((e) => e.type === 'panel' && Math.abs((e.transform.rx || 0) + Math.PI / 2) < 1e-6).map((e) => e.transform.y);
  assert.ok(shelf2.some((y) => Math.abs(y - 1494) < 0.01), 'półka miedzy piekarnikiem a mikrofalą');
  assert.ok(shelf2.some((y) => Math.abs(y - 1910) < 0.01), 'półka nad mikrofalą');
  assert.ok(!gs.some((g) => g.kitchenPart === 'agd-hob'), 'nadal brak płyty');

  // sama mikrofala
  kitchen.getKitchenRun().items[0].agdConfig = 'microwave';
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  gs = cluster({ itemId: 'k-to' });
  assert.ok(gs.find((g) => g.kitchenPart === 'agd-microwave'), 'mikrofala w konfiguracji microwave');
  assert.equal(gs.some((g) => g.kitchenPart === 'agd-oven'), false, 'bez piekarnika');
  // nieznana konfiguracja → domyślny piekarnik
  assert.equal(templates.normalizeTallOvenConfig('cokolwiek'), 'oven');
  assert.equal(templates.normalizeTallOvenConfig(null), 'oven');

  // geometria poszczególnych konfiguracji
  const sMw = templates.tallOvenSlots(2100, 'microwave');
  assert.equal(sMw.ovenBottom, null);
  assert.equal(sMw.mwBottom, 1485);
  assert.ok(sMw.topFront.y1 - sMw.topFront.y0 >= 30);
  assert.ok(sMw.bottomFront.y1 - sMw.bottomFront.y0 > 1000);
});

test('S140: fronty słupka dziedziczą materiał kuchni i zmieniają się z applyRunMaterial (AGD bez zmian)', () => {
  setup(baseRun());
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const furn = () => (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenItemId === 'k-to' && g.kitchenKind === 'slupek-piekarnik');
  const frontEls = () => elIn(furn()).filter((e) => e.type === 'door' || e.type === 'panel');
  for (const e of frontEls()) {
    const isMdf = /MDF/i.test(e.name || '');
    assert.equal(e.materialId, isMdf ? 'm-mdf3' : 'm-white18', (isMdf ? 'plecy MDF 3 mm: ' : 'front/płyta w materiale kuchni: ') + e.name);
  }
  const ov = (store.state.elements || []).find((e) => e.appliance === 'oven');
  assert.ok(ov, 'piekarnik w projekcie');
  const ovMatBefore = ov.materialId;
  const changed = kitchen.applyRunMaterial('m-green18');
  assert.ok(changed > 0);
  for (const e of frontEls()) {
    const isMdf = /MDF/i.test(e.name || '');
    assert.equal(e.materialId, isMdf ? 'm-mdf3' : 'm-green18', (isMdf ? 'plecy MDF bez zmian: ' : 'po zmianie materiału kuchni: ') + e.name);
  }
  assert.equal(ov.materialId, ovMatBefore, 'dekor piekarnika bez zmian materiału kuchni');
  // zmiana konfiguracji na 2 urządzenia i ponowne wstawienie: też zielone fronty
  kitchen.getKitchenRun().items[0].agdConfig = 'oven+microwave';
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  for (const e of elIn(furn()).filter((x) => x.type === 'door')) assert.equal(e.materialId, 'm-green18');
});
