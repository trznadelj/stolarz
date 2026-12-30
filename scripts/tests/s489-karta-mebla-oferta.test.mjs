// S489 (dev meble, lista-realizacji C5+C7 — persona klient):
// C5: oferta z wyglądem i wymiarami — karta mebla: W×H×G, dekor frontu i blatu z projektu, miniatura (<img> gdy URL) lub placeholder z opisem.
// C7: „Karta co zamawiam” — jedno zdanie po ludzku z modelu (szablon/parametry), nie z surowych nazw płyt + miniatura + wymiary.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as bom from '../../public/js/bom.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import * as kitchen from '../../public/js/kitchen.js';
import { furnitureCards, projectCountertop, cardImageUrl } from '../../public/js/furniture-card.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function fresh() {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.state.name = 'Projekt S489';
}
function woodMat() { return (store.state.materials || []).find((m) => m.kind === 'wood') || store.state.materials[0]; }
function plainMat() { return (store.state.materials || []).find((m) => m.id === 'm-white18') || store.state.materials[0]; }

function addBlat(topMat, thickness) {
  const gid = store.newId('g');
  const el = store.newPanel({ name: 'Blat', width: 1200, height: 600, thickness: thickness || 40, materialId: topMat.id });
  el.isCountertop = true; el.groupId = gid;
  store.state.elements.push(el);
  store.state.groups.push({ id: gid, name: 'Blat', memberIds: [el.id], assembly: { kind: 'blat', params: { width: 1200, height: 600, thickness: thickness || 40, materialId: topMat.id } } });
  return gid;
}

function makeSzafka(over) {
  const wood = woodMat();
  const res = templates.applyTemplate('szafka', Object.assign({ width: 600, height: 860, depth: 300, doors: 2, drawers: 1, materialId: wood.id }, over || {}), { noHook: true, noRecent: true });
  const gid = (res && res.gid) || (store.state.groups[store.state.groups.length - 1] || {}).id;
  const g = store.state.groups.find((x) => x.id === gid);
  return { gid, g, wood };
}

test('S489 (1): karta mebla (C5) — wymiary W×H×G, dekor frontu i blatu z projektu, miniatura lub placeholder', () => {
  fresh();
  const topMat = plainMat();
  const { gid, g, wood } = makeSzafka();
  const blatGid = addBlat(topMat, 40);
  const cards = furnitureCards(null);
  assert.equal(cards.length, 1, 'tylko mebel na karcie (blat to dekor, nie osobny mebel)');
  const c = cards[0];
  assert.equal(c.id, gid);
  assert.equal(c.name, 'Szafka', 'nazwa z modelu/szablonu');
  assert.equal(c.w, 600); assert.equal(c.h, 860); assert.equal(c.d, 300);
  assert.equal(c.drawers, 1, '1 szuflada z parametrów');
  assert.equal(c.doors, 2, '2 drzwi z parametrów');
  assert.equal(c.frontDecor, wood.name, 'dekor frontu z materiału frontów: ' + c.frontDecor);
  assert.equal(c.topDecor, topMat.name, 'dekor blatu z projektu: ' + c.topDecor);
  assert.equal(c.topThickness, 40, 'grubość blatu z projektu');
  const top = projectCountertop(store.state.elements, store.state.groups);
  assert.equal(top.name, topMat.name); assert.equal(top.thickness, 40);
  // HTML oferty: sekcja karty + dane
  const html = bom.offerHTML({ scope: null, date: '2026-12-28' });
  assert.ok(html.includes(i18n.t('offer.cardsTitle')), 'sekcja „Karta mebla — co zamawiam”');
  assert.ok(html.includes('class="fcards"') && html.includes('class="fcard"'), 'karty mebli w ofercie');
  assert.ok(html.includes('data-furniture-id="' + gid + '"') && html.includes('data-dims="600x860x300"'), 'karta: id i wymiary');
  assert.ok(html.includes(i18n.t('offer.dims')) && html.includes('600 × 860 × 300 mm'), 'W×H×G na karcie');
  assert.ok(html.includes(i18n.t('offer.frontDecor')) && html.includes(wood.name), 'dekor frontu na karcie');
  assert.ok(html.includes(i18n.t('offer.topDecor')) && html.includes(topMat.name) && html.includes('40 mm'), 'dekor blatu na karcie');
  // Brak URL renderu → placeholder z opisem (bez <img>)
  const cardSlice = html.slice(html.indexOf('class="fcards"'), html.indexOf(i18n.t('offer.items')));
  assert.ok(!/<img\b/i.test(cardSlice), 'brak URL → brak <img>');
  assert.ok(cardSlice.includes('class="fcard-ph"') && cardSlice.includes(i18n.t('offer.noImage')), 'placeholder z opisem');
  assert.ok(cardSlice.includes(c.icon), 'placeholder: ikonka sceny/szablonu');
  // URL renderu istnieje → <img src="...">
  g.renderUrl = 'https://example.com/renders/szafka-s489.png';
  const htmlImg = bom.offerHTML({ scope: null, date: '2026-12-28' });
  const cardImg = htmlImg.slice(htmlImg.indexOf('class="fcards"'), htmlImg.indexOf(i18n.t('offer.items')));
  assert.ok(/<img\s+src="https:\/\/example\.com\/renders\/szafka-s489\.png"[^>]*alt="Szafka"/.test(cardImg), 'URL renderu → <img src> z alt');
  assert.ok(!cardImg.includes('class="fcard-ph"'), 'z obrazem bez placeholdera');
  // URL z opcji (mapa po id) + data:image; odrzucenie javascript:
  g.renderUrl = '';
  assert.equal(cardImageUrl(g, { images: { [gid]: 'data:image/png;base64,AAAA' } }, 0), 'data:image/png;base64,AAAA');
  assert.equal(cardImageUrl({ id: 'x', renderUrl: 'javascript:alert(1)' }, {}, 0), '', 'javascript: odrzucony');
  assert.equal(cardImageUrl({ id: 'x', thumb: './renders/x.webp' }, {}, 0), './renders/x.webp', 'względny URL renderu');
  // blat nie jest kartą mebla, ale jest dekorem
  assert.ok(blatGid && !cards.some((x) => x.id === blatGid));
});

test('S489 (2): „Karta co zamawiam” (C7) — jedno zdanie po ludzku z modelu (szuflady, drzwi, front, blat), nie z nazw płyt', () => {
  fresh();
  const topMat = plainMat();
  const { wood } = makeSzafka({ width: 600, height: 860, doors: 2, drawers: 1 });
  addBlat(topMat, 40);
  const cards = furnitureCards(null);
  const c = cards[0];
  const expect = 'Szafka 600x860, 1 szuflada, 2 drzwi, front ' + wood.name + ', blat 40 mm';
  assert.equal(c.description, expect, 'zdanie karty: ' + c.description);
  assert.ok(/Szafka 600x860, 1 szuflada, 2 drzwi, front .+, blat 40 mm/.test(c.description), 'wzór zdania z wymaganiami');
  // z modelu, nie z surowych nazw płyt
  for (const raw of ['Bok lewy', 'Bok prawy', 'Wierzch', 'Dno', 'Plecy', 'Półka']) {
    assert.equal(c.description.includes(raw), false, 'zdanie bez surowej nazwy płyty: ' + raw);
  }
  const html = bom.offerHTML({ scope: null, date: '2026-12-28' });
  assert.ok(html.includes('data-card-desc="1">' + expect + '<'), 'zdanie w karcie oferty');
  // odmiana liczby szuflad: 2 → „2 szuflady”, 5 → „5 szuflad”, 0 → brak członu
  fresh();
  const m = woodMat();
  const mk = (id, params) => {
    const el = store.newPanel({ name: 'Element', width: 600, height: 720, thickness: 18, materialId: m.id });
    el.groupId = id;
    store.state.elements.push(el);
    store.state.groups.push({ id, name: 'Szafka', memberIds: [el.id], assembly: { kind: 'szafka', params: Object.assign({ width: 600, height: 720, depth: 320, materialId: m.id }, params) } });
  };
  mk('g2', { drawers: 2, doors: 0 });
  mk('g5', { drawers: 5, doors: 1 });
  const cs = furnitureCards(null);
  assert.ok(cs.find((x) => x.id === 'g2').description.includes('2 szuflady'), '2 szuflady');
  assert.ok(cs.find((x) => x.id === 'g5').description.includes('5 szuflad') && cs.find((x) => x.id === 'g5').description.includes('1 drzwi'), '5 szuflad, 1 drzwi');
  assert.equal(cs.find((x) => x.id === 'g2').description.includes('drzwi'), false, '0 drzwi → bez członu');
  // EN
  i18n.setLang('en');
  const en = furnitureCards(null).find((x) => x.id === 'g5');
  assert.ok(en.description.includes('2 drawers'.replace('2', '5')) || en.description.includes('5 drawers'), 'EN: drawers');
  assert.ok(en.description.includes('1 door') && en.description.includes('front ' + m.name), 'EN: doors + front');
  i18n.setLang('pl');
});

test('S489 (3): kuchnia — karty mebli z projektu (dekor frontu i blatu z ciągu kuchennego), bez kart blatu/cokołu', () => {
  fresh();
  store.state.name = 'Kuchnia S489';
  i18n.setLang('pl');
  const run = {
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: [
      { id: 'b1', type: 'base-door', width: 600, height: 720, depth: 560 },
      { id: 'b2', type: 'drawers', width: 600, height: 720, depth: 560 },
      { id: 'w1', type: 'wall-door', width: 600, height: 700, depth: 320 }
    ]
  };
  kitchen.setKitchenRun(run);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const cards = furnitureCards(null);
  assert.ok(cards.length >= 2, 'karty szafek kuchennych: ' + cards.length);
  assert.equal(cards.some((c) => /blat/i.test(c.name) || /cokół|cokol/i.test(c.name)), false, 'blat/cokół nie są kartami mebla');
  const topName = (i18n.t('x') && store.materialDef('m-sonoma18') ? store.materialDef('m-sonoma18').name : '');
  assert.ok(cards.some((c) => c.topDecor === topName && c.topThickness > 0), 'dekor blatu z projektu na kartach kuchennych: ' + JSON.stringify(cards.map((c) => [c.name, c.topDecor, c.topThickness])));
  assert.ok(cards.every((c) => c.frontDecor), 'dekor frontu na każdej karcie');
  assert.ok(cards.every((c) => c.w > 0 && c.h > 0 && c.d > 0), 'wymiary W×H×G na kartach');
  assert.ok(cards.some((c) => /blat \d+ mm/.test(c.description)), 'zdanie z blatem i grubością: ' + cards.map((c) => c.description).join(' | '));
  const html = bom.offerHTML({ scope: null, date: '2026-12-28' });
  assert.ok(html.includes(i18n.t('offer.cardsTitle')) && html.includes('data-furniture-name='), 'oferta kuchni z kartami mebli');
});

test('S489 (4): i18n PL/EN nowych kluczy karty mebla + parytet', () => {
  const keys = ['offer.cardsTitle', 'offer.dims', 'offer.frontDecor', 'offer.topDecor', 'offer.noImage', 'offer.frontWord', 'offer.topWord', 'offer.generalFurniture', 'offer.drawer1', 'offer.drawer2', 'offer.drawer5', 'offer.door1', 'offer.doorN'];
  i18n.setLang('pl'); const pl = keys.map((k) => i18n.t(k));
  i18n.setLang('en'); const en = keys.map((k) => i18n.t(k));
  keys.forEach((k, idx) => {
    assert.notEqual(pl[idx], k, 'PL: ' + k);
    assert.notEqual(en[idx], k, 'EN: ' + k);
    if (k !== 'offer.frontWord') assert.notEqual(pl[idx], en[idx], 'PL/EN różne: ' + k);
  });
  assert.ok(pl[0].includes('Karta') && pl[0].toLowerCase().includes('co zamawiam'), 'PL tytuł karty co zamawiam');
  assert.ok(pl[1].includes('W × H × G'), 'PL wymiary W×H×G');
  assert.equal(pl[5], 'front'); assert.equal(pl[6], 'blat');
  assert.ok(pl[8] === '1 szuflada' && pl[9].includes('{n}') && pl[10].includes('{n}'), 'PL szuflady + {n}');
  assert.ok(en[0].includes('what I order') && en[1].includes('W × H × D'), 'EN karta/wymiary');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  i18n.setLang('pl');
  const css = read('public/js/bom.js');
  assert.ok(css.includes('.fcards') && css.includes('.fcard-ph') && css.includes('fcard-desc'), 'CSS kart w ofercie (wydruk)');
});
