// S566: poprawki konstrukcji szafek kuchennych po audycie stolarza (P0 1-7 + wybrane P1/P2).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as core from '../../public/js/kitchen/kitchen-core.js';
import { podPiekarnikLayout } from '../../public/js/cabinet-presets.js';

function build(type, opts) {
  resetStorage();
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.state.name = 'S566';
  const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === type);
  assert.ok(tp, 'typ kuchni: ' + type);
  const it = Object.assign({ id: 'x1', type: type, width: tp.w, height: tp.h, depth: tp.d }, (opts && opts.item) || {});
  kitchen.setKitchenRun({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: [it]
  });
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return { tp, state: store.state, b: bom.computeBOM() };
}
const panelsOf = (st) => (st.elements || []).filter((e) => e.type === 'panel');
const horizPanels = (els) => els.filter((e) => e.type === 'panel' && Math.abs((e.transform.rx || 0) + Math.PI / 2) < 1e-3);
const yRange = (e, hField) => { const hh = Number(hField != null ? e[hField] : e.height) || 0; return [e.transform.y - hh / 2, e.transform.y + hh / 2]; };
const overlaps = (a, b) => a[0] < b[1] - 0.01 && b[0] < a[1] - 0.01;

test('S566 K-01: szafka pod zlew — boki pełne 720 mm (bez 18 mm pustki pod blatem), dno między bokami, BOM/rozskrój 720', () => {
  const { state, b } = build('sink');
  const sides = panelsOf(state).filter((p) => /bok/i.test(p.name));
  assert.equal(sides.length, 2, 'dwa boki');
  assert.deepEqual(sides.map((p) => [p.width, p.height]), [[560, 720], [560, 720]], 'boki 560×720 (było 684)');
  const bottom = panelsOf(state).find((p) => /dno/i.test(p.name));
  assert.ok(bottom && bottom.width === 764 && bottom.height === 560, 'dno między bokami 764×560 (światło 800−2×18)');
  // BOM: wiersze boków mają h=720 i tniemy je na 720
  const boks = b.rows.filter((r) => /bok/i.test(r.name) && Number(r.w) === 560 && Number(r.t) === 18);
  assert.ok(boks.length >= 2 && boks.every((r) => Number(r.h) === 720), 'BOM: boki 560×720: ' + boks.map((r) => r.w + '×' + r.h).join(', '));
  const cutSides = cut.collectPanels(null).filter((p) => /bok/i.test(p.name));
  assert.ok(cutSides.length >= 2 && cutSides.every((p) => p.w === 560 && p.h === 720), 'rozkrój: boki 560×720');
  assert.ok(b.hardware.confirmat >= 4, 'złącza korpusu (dno–boki) w BOM: ' + b.hardware.confirmat);
  // blat 820 (K-15): korpus 100+720 = 820
  assert.equal(core.TOP_BOTTOM, 820, 'TOP_BOTTOM = 820');
  assert.equal(core.TOP_TOP, 858, 'TOP_TOP = 858 (38 mm)');
});

test('S566 K-02: szafka pod piekarnik — brak kolizji piekarnik/szuflada, półka nośna pod AGD, 2D=3D', () => {
  const { state, b } = build('oven');
  const drawer = state.elements.find((e) => e.type === 'drawer');
  const oven = state.elements.find((e) => e.appliance === 'oven');
  const shelf = state.elements.find((e) => e.type === 'panel' && e.ovenShelf);
  assert.ok(drawer && oven && shelf, 'szuflada, piekarnik i półka nośna');
  const dr = yRange(drawer, 'height');
  const ov = [oven.transform.y, oven.transform.y + oven.height];
  const sh = [shelf.transform.y - shelf.thickness / 2, shelf.transform.y + shelf.thickness / 2];
  assert.equal(Math.round(ov[1] - ov[0]), 595, 'piekarnik 595 mm');
  assert.equal(ov[0], 222, 'piekarnik od 222 mm (nad szufladą i półką)');
  assert.equal(ov[1], 817, 'piekarnik do 817 mm (3 mm pod blatem 820)');
  assert.equal(overlaps(dr, ov), false, 'brak kolizji szuflada/piekarnik (było 55,5 mm): ' + dr + ' vs ' + ov);
  assert.ok(Math.abs(sh[1] - ov[0]) < 0.01, 'półka nośna tuż pod piekarnikiem (top=' + sh[1] + ', oven=' + ov[0] + ')');
  assert.ok(sh[0] >= dr[1] - 0.01, 'półka nad szufladą (bez kolizji): ' + sh + ' vs ' + dr);
  assert.equal(state.elements.some((e) => e.type === 'panel' && /listwa/i.test(e.name || '') && e.transform && e.height > 0), false, 'brak listwy 59,5 nad piekarnikiem');
  const L = podPiekarnikLayout({ width: 600, height: 720, thickness: 18, legsOn: true, legs: 100 });
  assert.equal(L.drawerY1, 201); assert.equal(L.shelfY0, 204); assert.equal(L.shelfY1, 222); assert.equal(L.ovenBottom, 222); assert.equal(L.railH, 0);
  // 2D elewacja używa tego samego układu (import podPiekarnikLayout; okno piekarnika 595 mm)
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const svg = kitchen.buildElevationSVG(lay);
  assert.ok(/<rect[^>]*height="595"/.test(svg), 'elewacja 2D: okno piekarnika 595 mm');
  assert.ok(b.hardware.confirmat >= 16, 'BOM: konfirmaty korpusu (4) + szuflady (12): ' + b.hardware.confirmat);
  assert.ok(b.hardware.confirmat > 12, 'BOM: nie tylko szuflada — są złącza korpusu');
});

test('S566 K-03: lodówka do zabudowy — nisza w świetle 1780 mm (≥1770), półki poza niszą', () => {
  const { state, b } = build('fridge');
  const shelves = horizPanels(state.elements).filter((p) => /półk/i.test(p.name || ''));
  assert.ok(shelves.length >= 2, 'półki obudowy: ' + shelves.length);
  const rs = shelves.map((p) => [p.transform.y - p.thickness / 2, p.transform.y + p.thickness / 2]).sort((a, c) => a[0] - c[0]);
  const bottomTop = Math.max(...rs.filter((r) => r[1] <= 110).map((r) => r[1]));
  const topBottom = Math.min(...rs.filter((r) => r[0] >= 1800).map((r) => r[0]));
  assert.equal(bottomTop, 100, 'dolna półka kończy się na 100 mm');
  assert.equal(topBottom, 1880, 'górna półka zaczyna się na 1880 mm');
  const clear = topBottom - bottomTop;
  assert.equal(clear, 1780, 'światło niszy 1780 mm (było 1744)');
  assert.ok(clear >= 1770, 'lodówka 1770 wchodzi z zapasem 10 mm');
  const fr = state.elements.find((e) => e.appliance === 'fridgebuilt');
  assert.ok(fr, 'dekor lodówki');
  assert.equal(fr.height, 1770);
  assert.ok(fr.transform.y >= bottomTop && fr.transform.y + fr.height <= topBottom, 'lodówka w świetle niszy (bez kolizji z półkami): ' + [fr.transform.y, fr.transform.y + fr.height] + ' w ' + [bottomTop, topBottom]);
  assert.ok(b.hardware.confirmat >= 8, 'BOM: złącza korpusu obudowy: ' + b.hardware.confirmat);
});

test('S566 K-04: słupek AGD — światło niszy piekarnika ≥597 mm i mikrofali ≥390 mm; półki nie wchodzą w AGD', () => {
  const sl = templates.tallOvenSlots(2100, 'oven', 18);
  assert.equal(sl.ovenBottom, 880);
  assert.equal(sl.ovenTop, 1475);
  assert.equal(sl.topZoneStart, 1503, 'górna powierzchnia półki nad AGD (półka 1485–1503)');
  const lightOven = (sl.topZoneStart - 18) - sl.ovenBottom; // dół niszy = górna pow. półki pod AGD (880)
  assert.equal(lightOven, 605, 'światło niszy piekarnika 605 mm (było 587)');
  assert.ok(lightOven >= 595 + 2, 'piekarnik 595 + 2 mm zapasu');
  const sl2 = templates.tallOvenSlots(2100, 'oven+microwave', 18);
  assert.equal(sl2.mwBottom, 1503, 'mikrofala nad półką 18 mm (było 1485 = kolizja 8 mm)');
  assert.equal(sl2.mwTop, 1891);
  assert.equal(sl2.topZoneStart, 1919);
  const lightMw = (sl2.topZoneStart - 18) - sl2.mwBottom;
  assert.equal(lightMw, 398, 'światło niszy mikrofali 398 mm (było 380)');
  assert.ok(lightMw >= 388 + 2, 'mikrofala 388 + 2 mm zapasu');
  assert.ok(sl2.mwBottom >= sl2.ovenTop + 18, 'półka 18 mm mieści się między piekarnikiem a mikrofalą');
  // elementy 3D: żadna półka pozioma nie przecina piekarnika ani mikrofali
  const { state } = build('tall-oven', { item: { agdConfig: 'oven+microwave' } });
  const ov = state.elements.find((e) => e.appliance === 'oven');
  const mw = state.elements.find((e) => e.appliance === 'microwave');
  assert.ok(ov && mw, 'piekarnik i mikrofala w słupku');
  const ovR = [ov.transform.y, ov.transform.y + ov.height];
  const mwR = [mw.transform.y, mw.transform.y + mw.height];
  const shs = horizPanels(state.elements).map((p) => [p.transform.y - p.thickness / 2, p.transform.y + p.thickness / 2, p.name]);
  for (const s of shs) {
    if (s[2] && /dno|wierzch/i.test(s[2])) continue;
    assert.equal(overlaps([s[0], s[1]], ovR), false, 'półka ' + s + ' nie wchodzi w piekarnik ' + ovR);
    assert.equal(overlaps([s[0], s[1]], mwR), false, 'półka ' + s + ' nie wchodzi w mikrofalę ' + mwR);
  }
  assert.ok(ovR[0] === 880 && mwR[0] === 1503, 'AGD na wysokościach z tallOvenSlots: ' + ovR + ' / ' + mwR);
});

test('S566 K-05: Cargo 150 — kosz 88 mm (światło 114, 13 mm/stronę na prowadnice)', () => {
  const { state, b } = build('cargo-150');
  const basket = state.elements.find((e) => e.appliance === 'cargo-basket');
  assert.ok(basket, 'kosz cargo 150');
  assert.equal(basket.width, 88, 'kosz 88 mm (było 100 mm — 7 mm/stronę)');
  const innerW = 150 - 2 * 18;
  assert.equal(innerW, 114, 'światło korpusu 114 mm');
  assert.ok((innerW - basket.width) / 2 >= 12.5, 'co najmniej 12,5 mm/stronę na prowadnicę: ' + ((innerW - basket.width) / 2));
  assert.ok(basket.width >= 60, 'sensowne minimum 60 mm');
  assert.ok(b.hardware.confirmat >= 4, 'BOM: złącza korpusu cargo: ' + b.hardware.confirmat);
});

test('S566 K-06: narożna 900 z mechanizmem — bez półki przez karuzelę/LeMans/Magic; bez mechanizmu półka zostaje', () => {
  for (const mech of ['karuzela', 'lemans', 'magic']) {
    const { state, b } = build('corner', { item: { mech } });
    const shelves = panelsOf(state).filter((p) => p.poly && /półk/i.test(p.name || ''));
    assert.equal(shelves.length, 0, mech + ': brak półki przez mechanizm (było y=451–469)');
    const mechEl = state.elements.find((e) => e.type === 'appliance' && ['carousel', 'lemans', 'magic-corner', 'magic-front'].indexOf(e.appliance) >= 0);
    assert.ok(mechEl, mech + ': mechanizm w szafce');
    assert.ok(b.hardware.confirmat >= 8, mech + ': złącza korpusu narożnej 900 (było 4): ' + b.hardware.confirmat);
  }
  const { state } = build('corner', { item: { mech: 'none' } });
  const shelvesNone = panelsOf(state).filter((p) => p.poly && /półk/i.test(p.name || ''));
  assert.ok(shelvesNone.length >= 1, 'mech none: półka zostaje');
});

test('S566 K-07: złącza korpusu w BOM i wierceniach dla typów kuchennych (cargo, oven, fridge, corner-128, corner, blind-68, tall-oven, tall-oven-cargo, fridge-under)', () => {
  // [typ, min. BOM confirmat, min. elementów łączników korpusu/pleców]
  // S592 K-18: plecy MDF 3 mm w typach kuchennych (bez 4 konfirmatów pleców z płyty 18 mm)
  const cases = [
    ['cargo', 4, 4], ['oven', 12, 4], ['fridge', 8, 8], ['corner-128', 4, 4], ['corner', 8, 8],
    ['blind-68', 4, 4], ['tall-oven', 8, 8], ['tall-oven-cargo', 8, 8], ['fridge-under', 8, 8]
  ];
  for (const [type, minConf, minConn] of cases) {
    const { state, b } = build(type);
    assert.ok(b.hardware.confirmat >= minConf, type + ': BOM konfirmaty ' + b.hardware.confirmat + ' (min ' + minConf + ')');
    const conns = (state.elements || []).filter((e) => e.type === 'confirmat');
    assert.ok(conns.length >= minConn, type + ': elementy łączników ' + conns.length + ' (min ' + minConn + ')');
    assert.ok(conns.some((c) => !c.backFix), type + ': złącza korpusu (nie tylko plecy) w wierceniach');
  }
});

test('S566 P1/P2: blat kamienny bez okleiny (K-13), półka wyśrodkowana (K-16)', () => {
  // K-13: noEdgeBands → BOM bez okleiny
  resetStorage(); resetStore(store); i18n.setLang('pl'); store.state.name = 'S566';
  const el = store.newPanel({ name: 'Blat kamienny', width: 1200, height: 600, thickness: 20, materialId: 'm-white18', edgeBanding: { top: true, bottom: true, left: true, right: true } });
  el.noEdgeBands = true; el.isCountertop = true;
  store.state.elements = [el];
  const row = bom.computeBOM().rows.find((r) => r.elId === el.id);
  assert.ok(row, 'wiersz blatu w BOM');
  assert.equal(row.edges, '—', 'blat noEdgeBands: bez okleiny w BOM');
  assert.equal(row.edgeColor, '', 'bez koloru taśmy');
  // K-16: półka w szafce dolnej 720 na środku (460), nie 478
  resetStore(store); i18n.setLang('pl');
  const els = templates.generateFor('szafka-kuchenna', { width: 600, height: 720, depth: 560, thickness: 18, doors: 2, drawers: 0, shelfCount: 1, materialId: 'm-white18', legsOn: true, legs: 100, noTop: true, topOverlap: 'sides' });
  const shelf = els.find((e) => e.type === 'panel' && /półk/i.test(e.name || '') && Math.abs((e.transform.rx || 0) + Math.PI / 2) < 1e-3);
  assert.ok(shelf, 'półka w szafce dolnej');
  assert.equal(shelf.transform.y, 460, 'półka wyśrodkowana 460 mm (było 478)');
});
