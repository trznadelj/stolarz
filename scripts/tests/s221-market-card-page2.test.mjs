// S221: druga strona karty do marketu — miniatury płyt + miniaturowy rzut mebla (A4, bez cen).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as pricing from '../../public/js/pricing.js';
import * as i18n from '../../public/js/i18n.js';
import * as cut from '../../public/js/cut.js';
import * as marketCard from '../../public/js/market-card.js';

function setup() {
  store.setState(store.emptyState('Kuchnia testowa'));
  const gid = store.newId('g');
  store.state.elements = [
    store.newPanel({ name: 'Bok', width: 600, height: 720, thickness: 18, materialId: 'm-white18', groupId: gid, transform: { x: 0, y: 360, z: 0, rx: 0, ry: 0, rz: 0 } }),
    store.newPanel({ name: 'Bok 2', width: 600, height: 720, thickness: 18, materialId: 'm-white18', groupId: gid, transform: { x: 560, y: 360, z: 0, rx: 0, ry: 0, rz: 0 } }),
    store.newDoor({ name: 'Front', width: 400, height: 700, thickness: 18, materialId: 'm-sonoma18', grain: 90, hingeCount: 2, hingeModel: 'blum-clip', edgeBanding: { top: true, bottom: true, left: true, right: true }, groupId: gid, transform: { x: 280, y: 360, z: 300, rx: 0, ry: 0, rz: 0 } }),
    store.newPanel({ name: 'Półka', width: 500, height: 560, thickness: 18, materialId: 'm-sonoma18', grain: 0, edgeBanding: { top: true, bottom: false, left: false, right: false }, groupId: gid, transform: { x: 280, y: 400, z: 0, rx: Math.PI / 2, ry: 0, rz: 0 }, cutouts: [{ type: 'custom', x: 250, front: 100, w: 200, d: 150, r: 0 }] })
  ];
  store.state.groups = [{ id: gid, name: 'Szafka testowa', memberIds: store.state.elements.map((e) => e.id) }];
  pricing.resetPriceOverrides();
  document.documentElement.lang = 'pl';
  i18n.setLang('pl');
}

test('S221: i18n — klucze drugiej strony PL/EN i parytet', () => {
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  for (const k of ['shop.market.sec.panels', 'shop.market.sec.plan', 'shop.market.panels.note', 'shop.market.plan.note', 'shop.market.plan.furniture', 'shop.market.plan.dims']) {
    i18n.setLang('pl'); const pl = i18n.t(k);
    i18n.setLang('en'); const en = i18n.t(k);
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
  }
  i18n.setLang('pl');
  assert.equal(i18n.t('shop.market.sec.panels'), 'Miniatury płyt');
  assert.equal(i18n.t('shop.market.sec.plan'), 'Rzut mebla');
  i18n.setLang('en');
  assert.equal(i18n.t('shop.market.sec.panels'), 'Panel thumbnails');
  assert.equal(i18n.t('shop.market.sec.plan'), 'Furniture view');
  i18n.setLang('pl');
});

test('S221: dane drugiej strony — miniatury formatek i rzut mebla', () => {
  setup();
  const d = marketCard.computeMarketCard(null, { date: '2026-12-24' });
  const panels = cut.collectPanels(null);
  assert.equal(d.panels.length, panels.length, 'miniatura na każdą formatkę');
  assert.deepEqual(d.panels.map((p) => p.nr), panels.map((p) => p.nr), 'numeracja P# jak w rozkroju');
  const side = d.panels.find((p) => p.nr === 'P1');
  assert.ok(side, 'P1');
  assert.equal(side.w, 600); assert.equal(side.h, 720); assert.equal(side.t, 18);
  assert.equal(side.mat, 'Biała');
  assert.deepEqual(side.edges.sides, ['top', 'bottom'], 'oklejenie P1');
  assert.equal(side.edges.color, 'Biała');
  const door = d.panels.find((p) => /Front/.test(p.name));
  assert.ok(door, 'drzwi jako miniatura');
  assert.equal(door.grainDir, 90, 'usłojenie pionowe');
  assert.deepEqual(door.edges.sides, ['top', 'bottom', 'left', 'right']);
  const shelf = d.panels.find((p) => /Półka/.test(p.name));
  assert.ok(shelf, 'półka z wycięciem');
  assert.equal(shelf.grainDir, 0, 'usłojenie poziome');
  assert.equal(shelf.cutouts.length, 1, 'wycięcie w miniaturowe');
  assert.equal(shelf.cutouts[0].w, 200);
  assert.ok(d.plans.length >= 1, 'rzut mebla');
  const plan = d.plans[0];
  assert.equal(plan.name, 'Szafka testowa');
  assert.ok(plan.w > 0 && plan.h > 0 && plan.d > 0, 'gabaryty rzutu');
  assert.equal(plan.items.length, 4, 'wszystkie elementy w rzucie');
  assert.ok(plan.items.some((it) => it.label === 'P1'), 'etykieta P1 w rzucie');
  assert.ok(plan.items.every((it) => it.size.x >= 0 && it.size.y >= 0 && it.size.z >= 0));
});

test('S221: HTML — druga strona A4 z miniaturami i rzutem, bez cen i checkboxów', () => {
  setup();
  const d = marketCard.computeMarketCard(null, { date: '2026-12-24' });
  const html = marketCard.marketCardBodyHTML(null, { date: '2026-12-24' });
  assert.ok(html.includes('class="mc-page2" data-page="2"'), 'sekcja drugiej strony');
  const p2 = html.slice(html.indexOf('class="mc-page2"'));
  assert.ok(html.indexOf('class="mc-page2"') > html.indexOf('mc-table-items'), 'druga strona po tabelach');
  assert.ok(p2.includes('<h2>Miniatury płyt</h2>'), 'nagłówek miniatur');
  assert.ok(p2.includes('<h2>Rzut mebla</h2>'), 'nagłówek rzutu');
  assert.equal((p2.match(/class="mc-mini" data-panel=/g) || []).length, d.panels.length, 'miniatura na formatkę');
  assert.equal((p2.match(/class="mc-mini-svg"/g) || []).length, d.panels.length, 'SVG miniatury');
  assert.equal((p2.match(/class="mc-plan-svg"/g) || []).length, d.plans.length, 'SVG rzutu');
  assert.ok(p2.includes('data-panel="P1"'), 'P1 w siatce miniatur');
  assert.ok(p2.includes('600×720×18 mm'), 'wymiary podpisu miniatury');
  assert.ok(p2.includes('class="mc-mini-cut"'), 'wycięcie w miniaturowej płytce');
  assert.ok(p2.includes('class="mc-mini-edge"'), 'gruba linia oklejonej krawędzi');
  assert.ok(p2.includes('Szafka testowa'), 'nazwa mebla w podpisie rzutu');
  assert.ok(p2.includes('G, D') && p2.includes('Light Vintage Oak'), 'okleina i kolor w podpisie');
  assert.ok(p2.includes('>P1</text>'), 'etykieta P1 w rzucie (SVG)');
  assert.ok(p2.includes('>P2</text>') && p2.includes('>P3</text>'), 'kolejne etykiety w rzucie');
  assert.match(p2, /<svg class="mc-plan-svg"[^>]*viewBox="0 0 \d+ \d+"/, 'rzut jako czysty SVG');
  // druga strona: bez cen, bez checkboxów (checkboxy tylko na stronie 1).
  for (const bad of ['Cena', 'Suma', 'Netto', 'VAT', 'RAZEM', 'zł', 'szacunkowo', 'type="checkbox"', 'mc-box', 'mc-row']) {
    assert.ok(!p2.includes(bad), 'druga strona bez: ' + bad);
  }
  // ciemne tła tylko w liniach/kropkach, nie w tle karty (białe tło w SVG).
  assert.ok(!/fill="#(?:000|111|1b1c21|24262c)"/.test(p2.replace(/<circle[^>]*>/g, '').replace(/<line[^>]*>/g, '').replace(/<text[^>]*>/g, '')), 'bez ciemnych wypełnień');
  assert.ok(p2.includes('fill="#ffffff"'), 'białe tło rysunków');
});

test('S221: CSS — page-break na drugą stronę, siatka miniatur, rzut, druk', () => {
  const css = marketCard.marketCardCSS();
  assert.ok(css.includes('.mc-page2{page-break-before:always;break-before:page'), 'page-break-before: always');
  assert.ok(css.includes('.mc-mini-grid{display:grid;grid-template-columns:repeat(5,1fr)'), 'siatka 5 kolumn');
  assert.ok(css.includes('.mc-mini-svg{display:block;width:100%;height:18mm}'), 'miniatura ~18-30 mm');
  assert.ok(css.includes('.mc-plan-svg{display:block;width:100%;height:auto;max-height:95mm}'), 'rzut w A4');
  assert.ok(css.includes('break-inside:avoid') && css.includes('page-break-inside:avoid'), 'miniatury/rzut nie pękają');
  assert.ok(css.includes('@media print') && css.includes('background:#fff!important'), 'druk biały');
  const html = marketCard.marketCardHTML(null, { date: '2026-12-24' });
  assert.ok(html.includes('page-break-before:always'), 'dokument do druku ma łamanie strony');
});

test('S221: EN i pusta lista', () => {
  setup();
  i18n.setLang('en');
  const html = marketCard.marketCardHTML(null, { date: '2026-12-24' });
  assert.ok(html.includes('<h2>Panel thumbnails</h2>'));
  assert.ok(html.includes('<h2>Furniture view</h2>'));
  assert.ok(html.includes('class="mc-page2"'));
  assert.ok(!html.includes('Cena') && !html.includes('zł'));
  i18n.setLang('pl');
  store.setState(store.emptyState('Pusty'));
  store.state.elements = [];
  store.state.groups = [];
  pricing.resetPriceOverrides();
  const empty = marketCard.marketCardBodyHTML(null, { date: '2026-12-24' });
  assert.ok(!empty.includes('mc-page2'), 'pusta lista bez drugiej strony');
  assert.ok(empty.includes('Brak pozycji do kupienia.'));
});

test('S221b: jeden mebel — bez pomieszczenia w nagłówku i bez rzutu pokoju', () => {
  store.setState(store.emptyState('Jeden mebel'));
  store.setRoom({ width: 3000, depth: 4000, height: 2500 });
  const gid = store.newId('g');
  const els = [
    store.newPanel({ name: 'Bok L', width: 600, height: 720, thickness: 18, materialId: 'm-white18', groupId: gid, transform: { x: -280, y: 360, z: 0, rx: 0, ry: 0, rz: 0 } }),
    store.newPanel({ name: 'Bok P', width: 600, height: 720, thickness: 18, materialId: 'm-white18', groupId: gid, transform: { x: 280, y: 360, z: 0, rx: 0, ry: 0, rz: 0 } }),
    store.newDoor({ name: 'Front', width: 560, height: 700, thickness: 18, materialId: 'm-sonoma18', edgeBanding: { top: true, bottom: true, left: true, right: true }, groupId: gid, transform: { x: 0, y: 360, z: 300, rx: 0, ry: 0, rz: 0 } })
  ];
  store.state.elements = els;
  store.state.groups = [{ id: gid, name: 'Szafka', memberIds: els.map((e) => e.id) }];
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  const d = marketCard.computeMarketCard(null, { date: '2026-12-24', room: 'Kuchnia 3000×4000×2500' });
  assert.equal(d.room, '', 'jeden mebel: brak pomieszczenia (nawet z opts.room)');
  assert.equal(d.plans.length, 1, 'jeden rzut mebla');
  assert.ok(!d.plans.some((p) => /kuchnia|pokój|room/i.test(p.name)), 'brak rzutu pokoju');
  const html = marketCard.marketCardBodyHTML(null, { date: '2026-12-24', room: 'Kuchnia 3000×4000×2500' });
  assert.ok(!html.includes('Pomieszczenie'), 'brak etykiety Pomieszczenie');
  assert.ok(!html.includes('Pokoje') && !html.includes('Kuchnia 3000×4000×2500'), 'brak nazwy/wymiarów pokoju');
  assert.ok(!html.includes('3000 × 4000') && !html.includes('3000 × 2500'), 'brak wymiarów pokoju w mm');
  const p2 = html.slice(html.indexOf('class="mc-page2"'));
  assert.ok(p2.includes('Miniatury płyt') && p2.includes('Rzut mebla'));
  assert.ok(!p2.includes('Pomieszczenie'), 'druga strona tylko płyty i rzut mebla');
  assert.ok(!/mc-plan-room|data-sec="room"|mc-room/.test(html), 'żadnej sekcji rzutu pokoju');
});

test('S221b: wiele mebli — pomieszczenie w nagłówku; jedna grupa — bez', () => {
  store.setState(store.emptyState('Dwa meble'));
  store.setRoom({ width: 3000, depth: 4000, height: 2500 });
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  const g1 = store.newId('g'), g2 = store.newId('g');
  store.state.elements = [
    store.newPanel({ name: 'Bok', width: 600, height: 720, materialId: 'm-white18', groupId: g1 }),
    store.newPanel({ name: 'Bok 2', width: 600, height: 720, materialId: 'm-white18', groupId: g2 })
  ];
  store.state.groups = [
    { id: g1, name: 'Szafka A', memberIds: [store.state.elements[0].id] },
    { id: g2, name: 'Szafka B', memberIds: [store.state.elements[1].id] }
  ];
  const d = marketCard.computeMarketCard(null, { date: '2026-12-24' });
  assert.equal(d.room, '3000 × 4000 × 2500 mm', 'dwie grupy → pomieszczenie z danych');
  assert.equal(d.plans.length, 2, 'dwa rzuty mebli');
  const html = marketCard.marketCardBodyHTML(null, { date: '2026-12-24' });
  assert.ok(html.includes('Pomieszczenie:'), 'etykieta Pomieszczenie w nagłówku');
  assert.ok(html.includes('3000 × 4000 × 2500 mm'), 'wymiary pokoju w nagłówku');
  const chk = html.slice(html.indexOf('class="mc-page2"'));
  assert.ok(!chk.includes('3000 × 4000 × 2500 mm'), 'pomieszczenia tylko w nagłówku, nie na drugiej stronie');

  // jedna grupa z wieloma elementami → bez pomieszczenia
  store.state.elements.forEach((e) => { e.groupId = g1; });
  const d3 = marketCard.computeMarketCard(null, { date: '2026-12-24' });
  assert.equal(d3.room, '', 'jedna grupa → bez pomieszczenia');
  assert.equal(d3.plans.length, 1);

  // niezgrupowane elementy → każdy to osobny mebel
  store.state.elements.forEach((e) => { e.groupId = undefined; });
  store.state.groups = [];
  const d4 = marketCard.computeMarketCard(null, { date: '2026-12-24' });
  assert.equal(d4.room, '3000 × 4000 × 2500 mm', 'dwa niezgrupowane elementy → pomieszczenie');
});
