// S288: uwagi 25.12 — demo Kuchnia (biała + kwadratowe kafelki 30×30), Kuchnia w U:
// szafka-kosz pod zlew (wysuwany front), zmywarka, narożne LeMans II / Magic Corner II (bez karuzeli),
// 2 szuflady u dołu słupka z piekarnikiem.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';
import * as catalog from '../../public/js/element-catalog.js';
import * as templates from '../../public/js/templates.js';
import { ROOM_PRESETS, ROOM_KITCHEN_RUN, SAMPLE_STYLE } from '../../public/js/rooms-data.js';
import { buildKuchniaU, KUCHNIA_U_ROOM } from '../../public/js/demo-kuchnia-u.js';
import { KUCHNIA_SZAWLOWA_MATERIAL } from '../../public/js/demo-kuchnia-szawlowa.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const kJGroups = () => (store.state.groups || []).filter((g) => g && g.kitchenRun);
const els = () => store.state.elements || [];
const elsIn = (g) => els().filter((e) => e.groupId === g.id);

function buildU() {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  store.setRoom({ width: KUCHNIA_U_ROOM.width, height: KUCHNIA_U_ROOM.height, depth: KUCHNIA_U_ROOM.depth });
  return buildKuchniaU();
}

test('S288: demo Kuchnia — biała kolorystyka (m-white18, flat) i duże kwadratowe kafelki 30×30', () => {
  const stl = SAMPLE_STYLE['Kuchnia'];
  const run = ROOM_KITCHEN_RUN['Kuchnia'];
  assert.equal(run.bodyMaterial, 'm-white18', 'białe korpusy i fronty');
  assert.equal(run.topMaterial, 'm-sonoma18', 'blat Dąb Sonoma (jak wcześniej)');
  assert.ok(!run.frontStyle || run.frontStyle === 'flat', 'fronty flat (shaker zostaje dla Kuchni szałwiowej)');
  assert.notEqual(run.bodyMaterial, 'm-green18', 'bez butelkowej zieleni w tym demie');
  // kafelki: kwadrat 30×30, bez wiązania ceglanego
  assert.equal(stl.band.bandType, 'tiles');
  assert.equal(stl.band.format, '30x30', 'duże kwadratowe kafelki 30×30');
  const sp = catalog.tileSpecFor(stl.band);
  assert.equal(sp.tileW, 300);
  assert.equal(sp.tileH, 300);
  assert.equal(sp.bond, 'stack', 'prosto (bez przesunięcia metro)');
  assert.ok(sp.cols >= 2 && sp.rows >= 2);
  // podłoga: płytki (jak wcześniej), preset zgodny z typem
  assert.equal(stl.type, 'tiles');
  assert.equal(stl.preset, 'tile-beige', 'podłoga: płytki beżowe (preset zgodny z typem)');
  assert.notEqual(stl.band.color.toLowerCase(), stl.wall.toLowerCase(), 'płytki odcinają się od ściany');
  // format w katalogu + i18n PL/EN + opcja w panelu Pomieszczenie
  const f = catalog.TILE_FORMATS.find((x) => x.id === '30x30');
  assert.ok(f && f.tileW === 300 && f.tileH === 300, 'format 30x30 w katalogu');
  assert.equal(f.labelKey, 'tile.format.30x30');
  assert.ok(i18n.tIn('tile.format.30x30', 'pl') !== 'tile.format.30x30' && i18n.tIn('tile.format.30x30', 'en') !== 'tile.format.30x30');
  const parity = i18n.checkI18nParity();
  assert.equal(parity.ok, true, 'parytet i18n: pl=' + parity.missingInPl.join(',') + ' en=' + parity.missingInEn.join(','));
  assert.ok(read('public/index.html').includes('value="30x30"'), 'opcja 30x30 w panelu Pomieszczenie');
  // szałwiowe demo nadal zielone i shaker — kolor zostaje jako opcja
  assert.equal(KUCHNIA_SZAWLOWA_MATERIAL, 'm-sage18');
  assert.ok(read('public/js/demo-kuchnia-szawlowa.js').includes("frontStyle: 'shaker'"), 'Kuchnia szałwiowa nadal shaker');
});

test('S288: Kuchnia w U — narożne LeMans II + Magic Corner II (zero karuzeli), BOM bez karuzeli', () => {
  const runs = buildU();
  assert.equal(runs[0].items[0].type, 'corner-128-lemans', 'lewy narożnik: LeMans II');
  assert.equal(runs[2].items[runs[2].items.length - 1].type, 'corner-128-magic', 'prawy narożnik: Magic Corner II');
  const corners = kJGroups().filter((g) => /^szafka-narozna-128/.test(g.kitchenKind || ''));
  assert.equal(corners.length, 2);
  assert.equal(kJGroups().filter((g) => g.kitchenKind === 'szafka-narozna-128').length, 0, 'zero narożnej z karuzelą');
  assert.equal(els().filter((e) => e.appliance === 'carousel').length, 0, 'zero elementów karuzeli 3/4');
  assert.equal(els().filter((e) => e.appliance === 'lemans2').length, 1, 'LeMans II w 3D');
  assert.equal(els().filter((e) => e.appliance === 'magic2-rear').length, 1, 'Magic Corner II — kosz tylny');
  assert.equal(els().filter((e) => e.appliance === 'magic2-front').length, 1, 'Magic Corner II — kosz przedni');
  const b = bom.computeBOM();
  assert.equal(b.hardware.lemans, 1, 'BOM: 1× LeMans');
  assert.equal(b.hardware.magicCorner, 1, 'BOM: 1× Magic corner');
  assert.equal(b.hardware.karuzela34 || 0, 0, 'BOM: zero karuzeli');
});

test('S288: pod zlewem w Kuchni w U szafka-kosz z wysuwanym frontem na całą wysokość + zlew nad nią', () => {
  const runs = buildU();
  const it = runs[0].items.find((x) => x.type === 'waste-sink');
  assert.ok(it && it.width === 600, 'szafka-kosz pod zlew 600 w ciągu lewym');
  assert.equal(runs[0].items.filter((x) => x.type === 'sink').length, 0, 'zwykła szafka z drzwiami zastąpiona');
  const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === 'waste-sink');
  assert.ok(tp && tp.kind === 'szafka-kosz' && tp.sinkUnit === true, 'typ waste-sink w palecie');
  assert.equal(tp.front, 'pullout');
  assert.ok(kitchen.filterKitchenTypes('smieci').some((t) => t.key === 'waste-sink'), 'wyszukiwarka: kosz/śmieci');
  for (const k of ['kt.type.wasteSink', 'kt.short.wasteSink']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'brak tłumaczenia ' + k);
  }
  const g = kJGroups().find((x) => x.kitchenKind === 'szafka-kosz');
  assert.ok(g, 'grupa szafka-kosz w projekcie');
  const ge = elsIn(g);
  const front = ge.find((e) => e.type === 'door');
  assert.ok(front && front.doorType === 'pullout', 'front wysuwany (pullout), nie skrzydło');
  assert.ok(front.height >= 700 && Math.abs(front.width - 594) <= 2, 'front na całą wysokość szafki (714×594): ' + front.height + '×' + front.width);
  assert.ok(front.cargoTravel > 300, 'wysuw koszy');
  assert.equal(ge.filter((e) => e.type === 'door' && e.doorType === 'swing').length, 0, 'bez skrzydeł otwieranych');
  const bins = ge.filter((e) => e.appliance === 'waste-bin');
  assert.equal(bins.length, 2, '2 kosze na śmieci (2×30 l) w środku');
  // zlew nad szafką: deko zlewu + wycięcie w blacie
  const sinkGrp = kJGroups().find((x) => x.kitchenPart === 'agd-sink');
  assert.ok(sinkGrp, 'zlew nad szafką-koszem');
  assert.equal(elsIn(sinkGrp).filter((e) => e.appliance === 'sink').length, 1);
  const lay = kitchen.computeLayout(runs[0]);
  const cuts = lay.counterRuns.flatMap((cr) => kitchen.counterCutoutsFor(lay.baseItems, cr));
  assert.ok(cuts.some((c) => c.type === 'sink' && c.w > 300 && c.d > 300), 'wycięcie pod zlew w blacie nad szafką-koszem');
});

test('S288: zmywarka w ciągu Kuchni w U', () => {
  const runs = buildU();
  const it = runs[2].items.find((x) => x.type === 'dishwasher');
  assert.ok(it && it.width === 600, 'zmywarka 600 w ciągu prawym');
  const dw = els().filter((e) => e.appliance === 'dishwasher' && e.kitchenRun);
  assert.equal(dw.length, 1, 'zmywarka w projekcie (3D)');
  assert.equal(dw[0].width, 600);
  assert.equal(dw[0].height, 820, 'zmywarka podblatowa 820');
  assert.equal(dw[0].transform.y, 0, 'stoi na podłodze');
});

test('S288: słupek z piekarnikiem — 2 szuflady u dołu (zamiast skrzydła/półki)', () => {
  const runs = buildU();
  const tow = runs[2].items.find((x) => x.type === 'tall-oven');
  assert.equal(tow.drawers, 2, 'demo ustawia 2 szuflady');
  const g = kJGroups().find((x) => x.kitchenKind === 'slupek-piekarnik');
  assert.ok(g, 'grupa słupka AGD');
  const ge = elsIn(g);
  const drawers = ge.filter((e) => e.type === 'drawer');
  assert.equal(drawers.length, 2, '2 szuflady w słupku');
  drawers.forEach((d) => {
    assert.equal(d.materialId, 'm-sonoma18', 'front szuflady w materiale kuchni');
    assert.ok(d.height > 300, 'wysoka szuflada: ' + d.height.toFixed(0));
    assert.ok(d.transform.y + d.height / 2 <= 860, 'szuflada w dolnej strefie słupka (pod półką AGD na 880): ' + (d.transform.y + d.height / 2).toFixed(0));
  });
  const door = ge.find((e) => e.type === 'door');
  assert.ok(door && door.transform.y - door.height / 2 > 850, 'górny front nad strefą AGD');
  // szablon bez drawers=2 zachowuje stare skrzydło u dołu (wstecz)
  const old = templates.generateFor('slupek-piekarnik', { materialId: 'm-white18', width: 600, height: 2100, depth: 560, thickness: 18, agdConfig: 'oven' });
  assert.equal(old.filter((e) => e.type === 'drawer').length, 0, 'stary słupek bez szuflad');
  assert.ok(old.some((e) => e.type === 'door'), 'stary słupek ma skrzydło u dołu');
  // UI: wybór liczby szuflad w panelu słupka AGD + i18n
  assert.ok(read('public/js/kitchen.js').includes('kt-sel-oventowerdrawers'), 'panel boczny: liczba szuflad słupka');
  for (const k of ['kt.ovenTowerDrawers', 'kt.ovenTowerDrawers.0', 'kt.ovenTowerDrawers.1', 'kt.ovenTowerDrawers.2']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'brak tłumaczenia ' + k);
  }
});
