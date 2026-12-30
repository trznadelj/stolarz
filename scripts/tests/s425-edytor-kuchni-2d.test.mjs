import { readAppSrc } from './app-src.mjs';
// S425: edytor 2D kuchni — przycisk „Zgłoś uwagę”, jeden typ cargo (szerokość w panelu),
// brak szafki wiszącej z szufladami, audyt martwych parametrów (cargo itd.), zmiana typu szafki (szuflady → półki).
import test from 'node:test';
import { kitchenSource } from './kitchen-src.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import { arrangementSupport, FIXED_INTERIOR_KINDS, WALL_NO_DRAWER_KINDS } from '../../public/js/arrangement-support.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const K = kitchenSource();
const P = read('public/js/props.js');
const T = read('public/js/templates.js');
const SHELL = read('public/js/editor-shell.js');
const FB = read('public/js/feedback.js');
const WARD = read('public/js/wardrobe.js');
const CAB = read('public/js/cabinet.js');

function baseRun(over) {
  return Object.assign({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: []
  }, over || {});
}
function setup(run) {
  store.setState(store.emptyState('S425'));
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setOpenings([]);
  kitchen.setKitchenRun(run);
}

test('S425: „Zgłoś uwagę” widoczne w edytorze 2D kuchni (oraz szafy i kreatora mebla)', () => {
  assert.ok(K.includes("id: 'kt-feedback', key: 'feedback.button', cls: 'kd-feedback', hidden: true"), 'przycisk w nagłówku edytora kuchni');
  // S429: klik obsługuje delegacja w feedback.js (lazy init + otwarcie okna), działa po każdym renderze edytora
  assert.ok(FB.includes('bindFeedbackTriggers') && FB.includes('openFeedbackDialog') && FB.includes("closest('.kd-feedback')"), 'klik .kd-feedback otwiera okno uwag (delegacja w feedback.js)');
  assert.ok(!K.includes("fbBtn.onclick = () => { const fb = (typeof window !== 'undefined' && window.__s256Feedback)"), 'edytor kuchni bez starego onclick (delegacja)');
  assert.ok(WARD.includes('wd-feedback') && CAB.includes('cb-feedback'), 'przyciski też w edytorze szafy i kreatorze mebla');
  assert.ok(SHELL.includes('(b.cls ?') && SHELL.includes("(b.hidden ? ' hidden' : '')"), 'editor-shell: extra obsługuje klasę/ukrycie');
  assert.ok(FB.includes('syncFeedbackButtons') && FB.includes('MutationObserver'), 'feedback.js odsłania przyciski po starcie backendu i po renderze edytora');
  i18n.setLang('pl');
  assert.match(i18n.t('feedback.button'), /Zgłoś uwagę/);
  i18n.setLang('en');
  assert.match(i18n.t('feedback.button'), /Report an issue/);
  i18n.setLang('pl');
});

test('S425: cargo — jeden typ w palecie (szerokość w panelu), warianty szerokości ukryte jak inne rodziny', () => {
  const visBase = kitchen.visibleKitchenTypes('base').map((t) => t.key);
  const visWall = kitchen.visibleKitchenTypes('wall').map((t) => t.key);
  for (const k of ['cargo-150', 'cargo-200', 'cargo-250', 'cargo-400', 'cargo-500']) {
    assert.ok(!visBase.includes(k), 'ukryty wariant cargo: ' + k);
    assert.ok(kitchen.filterKitchenTypes(k).some((t) => t.key === k), 'stary zapis nadal działa (TYPE_MAP): ' + k);
  }
  assert.ok(visBase.includes('cargo'), 'jeden wpis Cargo w palecie');
  // S429: Cargo Maxima i Cargo wysokie 300 ukryte w palecie (jeden wpis Cargo); stare TYPE_MAP działają
  assert.ok(!visBase.includes('cargo-maxima'), 'Cargo Maxima ukryta w palecie');
  assert.ok(!visBase.includes('tall-cargo'), 'Cargo wysokie 300 ukryte w palecie');
  assert.ok(kitchen.filterKitchenTypes('cargo-maxima').some((t) => t.key === 'cargo-maxima') && kitchen.filterKitchenTypes('tall-cargo').some((t) => t.key === 'tall-cargo'), 'stare zapisy nadal w TYPE_MAP');
  assert.ok(visBase.filter((k) => /^cargo(-|$)/.test(k)).length === 1 && visBase.includes('cargo'), 'dokładnie jeden wpis Cargo w palecie');
  // podobnie inne rodziny szerokości
  for (const k of ['wall-narrow-150', 'wall-narrow-200', 'wall-narrow-250', 'hood-500-1', 'hood-600-1', 'hood-900-2']) assert.ok(!visWall.includes(k), 'ukryty wariant: ' + k);
  for (const k of ['tall-oven-450', 'tall-oven-2200', 'dishwasher-450', 'waste-2x15', 'waste-3x15']) assert.ok(!visBase.includes(k), 'ukryty wariant: ' + k);
  assert.ok(visWall.includes('wall-narrow-300') && visWall.includes('hood'), 'po jednym wpisie rodziny');
  assert.ok(visBase.includes('tall-oven') && visBase.includes('dishwasher') && visBase.includes('waste'), 'po jednym wpisie rodziny (słupki/zmywarka/kosz)');
  assert.ok(K.includes('visibleKitchenTypes(zone)') && K.includes('mobileTypeGroup(t) === g.id'), 'paleta desktop i mobilna filtrują ukryte');
  // szerokość cargo można ustawić w panelu (pole + szybkie szerokości)
  assert.ok(K.includes("fieldRow(T('kt.width'), 'kt-sel-w'") && K.includes("data-act=\"qwidth\""), 'panel zaznaczenia: szerokość edytowalna');
  // etykiety nie sugerują już stałej szerokości
  i18n.setLang('pl');
  assert.match(i18n.t('kt.type.cargo'), /Cargo/);
  assert.ok(!/300/.test(i18n.t('kt.type.cargo')), 'Cargo bez „300” w nazwie');
  assert.equal(i18n.t('kt.type.cargo'), 'Szafka Cargo', 'jedna nazwa: Szafka Cargo');
  assert.match(i18n.t('kt.type.wallNarrow300'), /wąska/i);
  i18n.setLang('en');
  assert.match(i18n.t('kt.type.wallNarrow300'), /Narrow/i);
  i18n.setLang('pl');
});

test('S425: brak szafki wiszącej z szufladami (paleta, zmiana typu, panel 3D)', () => {
  const visWall = kitchen.visibleKitchenTypes('wall');
  assert.ok(!visWall.some((t) => t.key === 'wall-drawers'), 'wall-drawers ukryta w palecie');
  assert.ok(visWall.every((t) => t.front !== 'drawers' && !(Number(t.params && t.params.drawers) > 0)), 'wiszące: tylko drzwi/półki');
  assert.ok(kitchen.filterKitchenTypes('wall-drawers').some((t) => t.key === 'wall-drawers'), 'stary zapis nadal się wczytuje (TYPE_MAP)');
  assert.ok(WALL_NO_DRAWER_KINDS.includes('szafka-wiszaca') && WALL_NO_DRAWER_KINDS.includes('szafka-pod-okap'));
  assert.equal(arrangementSupport('szafka-wiszaca').drawer, false, 'wisząca: akcja „Dodaj szufladę” niedostępna');
  assert.ok(P.includes("const isWallHang = kind === 'szafka-wiszaca' || kind === 'szafka-pod-okap'"), 'props: rozpoznaje wiszące');
  assert.ok(P.includes('&& cap.drawer && !isWallHang'), 'props: bez szuflad dla wiszących');
});

test('S425: audyt martwych parametrów — cargo/kosz/piekarnik bez przycisków, które nic nie robią', () => {
  setup(baseRun());
  assert.deepEqual(FIXED_INTERIOR_KINDS, ['szafka-cargo', 'szafka-cargo-wysoka', 'szafka-kosz', 'szafka-pod-piekarnik', 'obudowa-lodowki', 'slupek-piekarnik', 'slupek-cargo-agd']);
  const capsCargo = arrangementSupport('szafka-cargo');
  assert.equal(capsCargo.shelf, false, 'cargo: „Dodaj półkę” ukryte (wnętrze = kosze, shelfCount to liczba koszy)');
  assert.equal(capsCargo.drawer, false, 'cargo: „Dodaj szufladę” ukryte');
  assert.equal(capsCargo.door, false, 'cargo: „Dodaj drzwi” ukryte');
  assert.equal(capsCargo.divider, false, 'cargo: „Dodaj przegrodę” ukryte');
  for (const k of ['szafka-kosz', 'szafka-pod-piekarnik', 'obudowa-lodowki']) {
    const c = arrangementSupport(k);
    assert.ok(!c.shelf && !c.drawer && !c.door && !c.divider, 'ustalone wnętrze bez akcji: ' + k);
  }
  const capsBase = arrangementSupport('szafka-kuchenna');
  assert.ok(capsBase.shelf && capsBase.drawer && capsBase.door && capsBase.divider, 'zwykła szafka dolna: wszystkie akcje działają');
  assert.equal(arrangementSupport('regal').door, false, 'regał: bez drzwi');
  assert.ok(T.includes('const cap = arrangementSupport(kind)') && T.includes('if (cap.fixed || (cap.wallNoDrawer'), 'arrangementAdd odrzuca martwe akcje');
  assert.ok(P.includes('const cap = arrangementSupport(kind)') && P.includes('(cap.divider ?'), 'props: przyciski wg realnego efektu');
  assert.ok(P.includes('const hasShelf = (isCabinet || isSliding || isWitryna) && cap.shelf'), 'pole „Półki” tylko gdy działa');
  assert.ok(P.includes("const hasDrawers = (isCabinet || kind === 'biurko-sz') && cap.drawer && !isWallHang"), 'pole „Szuflady” tylko gdy działa');
  // hoodFull: martwy parametr usunięty z panelu 2D
  assert.ok(!K.includes('kt-sel-hoodfull') && !K.includes('it.hoodFull = v'), 'checkbox „Pełna wysokość” usunięty (hoodFull nic nie zmienia)');
});

test('S425: zmiana typu szafki w edytorze 2D (szuflady → drzwi/półki, cargo → z półkami) + drzwi 0', () => {
  setup(baseRun({ items: [{ id: 'k-d', type: 'drawers', width: 600, height: 720, depth: 560 }] }));
  const compat = kitchen.changeableTypes({ type: 'drawers' }, kitchen.getKitchenRun()).map((t) => t.key);
  assert.ok(compat.includes('base-door') && compat.includes('sink') && compat.includes('cargo'), 'lista typów do zmiany (ta sama strefa)');
  assert.ok(!compat.includes('wall-door') && !compat.includes('cargo-150') && !compat.includes('wall-drawers'), 'bez innych stref i ukrytych wariantów');
  const r = kitchen.changeItemType('k-d', 'base-door');
  assert.equal(r.ok, true);
  const it = kitchen.getKitchenRun().items[0];
  assert.equal(it.type, 'base-door', 'typ zmieniony na szafkę z drzwiami/półkami');
  assert.equal(it.id, 'k-d', 'to samo id / pozycja w ciągu');
  assert.equal(it.width, 600); assert.equal(it.height, 720); assert.equal(it.depth, 560);
  let lay = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay.baseItems[0].type.key, 'base-door');
  // drzwi 0 = szafka z samymi półkami (bez dolnej części z szufladami)
  it.doors = 0;
  lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const svg = kitchen.buildElevationSVG(lay);
  assert.ok(svg.includes('data-kt-id="k-d"'), 'szafka w elewacji');
  const r2 = kitchen.changeItemType('k-d', 'cargo');
  assert.equal(r2.ok, true);
  assert.equal(kitchen.getKitchenRun().items[0].type, 'cargo');
  assert.equal(kitchen.changeItemType('k-d', 'wall-door').reason, 'zone', 'nie wolno zmienić strefy (dolna → wisząca)');
  assert.ok(K.includes("id=\"kt-sel-type\"") && K.includes("sidebarInput(host, 'kt-sel-type'"), 'panel: select zmiany typu');
  assert.ok(K.includes("[[0, T('kt.doors.0')], [1, T('kt.doors.1')], [2, T('kt.doors.2')]]"), 'panel: drzwi 0/1/2 (0 = same półki)');
  assert.ok(K.includes("const v = Math.max(0, Math.min(2, Math.round(Number(el.value) || 0)))"), 'obsługa doors=0');
});

test('S425: i18n PL/EN i limity plików', () => {
  i18n.setLang('pl');
  assert.equal(i18n.t('kt.typeLabel'), 'Typ szafki');
  i18n.setLang('en');
  assert.equal(i18n.t('kt.typeLabel'), 'Cabinet type');
  i18n.setLang('pl');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  assert.ok(T.split('\n').length < 2400, 'templates.js < 2400 (' + T.split('\n').length + ')');
  assert.ok(readAppSrc().split('\n').length < 5400, 'app.js < 5400');
  assert.ok(read('public/js/scene.js').split('\n').length < 5100, 'scene.js < 5100');
});
