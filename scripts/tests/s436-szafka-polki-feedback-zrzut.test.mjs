// S436: resztki z krytyka-kuchnia-2d.md - jawny typ „Szafka z półkami” (także Cargo -> półki),
// etykiety przy select drzwi 0/1/2 („0 = same półki”) oraz zrzut w „Zgłoś uwagę” z edytora kuchni (elewacja SVG, nie pusty pokój 3D).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { kitchenSource } from './kitchen-src.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import * as fb from '../../public/js/feedback.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const K = kitchenSource(); // S439: fasada kitchen.js + moduły public/js/kitchen/*.js
const FB = read('public/js/feedback.js');

function baseRun(over) {
  return Object.assign({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: []
  }, over || {});
}
function setup(run) {
  store.setState(store.emptyState('S436'));
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setOpenings([]);
  kitchen.setKitchenRun(run);
}

test('S436 (1): jawny typ „Szafka z półkami” w palecie i zmianie typu', () => {
  const vis = kitchen.visibleKitchenTypes('base');
  const sh = vis.find((t) => t.key === 'base-shelves');
  assert.ok(sh, 'base-shelves widoczny w palecie dolnych szafek');
  assert.equal(sh.zone, 'base');
  assert.equal(sh.front, 'doors');
  assert.equal(sh.params.doors, 0, 'domyślnie 0 drzwi');
  assert.equal(sh.params.shelfCount, 2, 'domyślnie 2 półki');
  assert.ok(!sh.hidden, 'typ nieukryty');
  assert.ok(kitchen.changeableTypes({ type: 'base-door' }, null).some((t) => t.key === 'base-shelves'), 'zmiana typu: Szafka z drzwiami -> Szafka z półkami');
  assert.ok(kitchen.changeableTypes({ type: 'cargo' }, null).some((t) => t.key === 'base-shelves'), 'zmiana typu: Cargo -> półki');
  assert.ok(kitchen.changeableTypes({ type: 'drawers' }, null).some((t) => t.key === 'base-shelves'), 'zmiana typu: Szuflady -> półki');
  // paleta na telefonie: kafelek w grupie dolnej od razu (bez „Więcej typów”)
  assert.ok(K.includes("const MOBILE_COMMON = ['base-door', 'drawers', 'sink', 'tall', 'wall-door', 'hood'];"), 'pierwszy ekran telefonu bez zmian (6 kafelkow)');
  assert.ok(K.includes('mobileMore && MOBILE_COMMON.indexOf(t.key) < 0'), 'kafelek Półki dostępny po „+ Więcej typów”');
  assert.ok(K.includes("'base-shelves': '📚'"), 'ikona kafelka Półki');
  assert.ok(K.includes("'base-shelves': ['półki'"), 'szukajka palety: hasło „półki”');
});

test('S436 (2): Cargo -> Szafka z półkami zachowuje wymiary i daje 0 drzwi w elewacji', () => {
  setup(baseRun({ items: [{ id: 'k-c', type: 'cargo', width: 300, height: 720, depth: 560 }] }));
  const r = kitchen.changeItemType('k-c', 'base-shelves');
  assert.equal(r.ok, true);
  const it = kitchen.getKitchenRun().items[0];
  assert.equal(it.type, 'base-shelves');
  assert.equal(it.id, 'k-c');
  assert.equal(it.doors, 0, '0 drzwi = same półki');
  assert.equal(it.width, 300); assert.equal(it.height, 720); assert.equal(it.depth, 560);
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay.baseItems[0].type.key, 'base-shelves');
  const svg = kitchen.buildElevationSVG(lay);
  assert.ok(svg.includes('data-kt-id="k-c"'), 'szafka w elewacji');
  assert.ok(!/kt-door/.test(svg), 'brak skrzydeł drzwiowych w elewacji');
  // z powrotem na drzwi
  const r2 = kitchen.changeItemType('k-c', 'base-door');
  assert.equal(r2.ok, true);
  assert.equal(kitchen.getKitchenRun().items[0].doors, 2, 'Szafka z drzwiami wraca z 2 drzwiami');
});

test('S436 (3): etykiety PL/EN nowego typu i parytet i18n', () => {
  i18n.setLang('pl');
  assert.equal(i18n.t('kt.type.baseShelves'), 'Szafka z półkami');
  assert.equal(i18n.t('kt.short.baseShelves'), 'Półki');
  i18n.setLang('en');
  assert.equal(i18n.t('kt.type.baseShelves'), 'Shelves cabinet');
  assert.equal(i18n.t('kt.short.baseShelves'), 'Shelves');
  i18n.setLang('pl');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet PL/EN: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
});

test('S436 (4): select drzwi 0/1/2 ma czytelne etykiety („0 = same półki”)', () => {
  assert.ok(K.includes("[[0, T('kt.doors.0')], [1, T('kt.doors.1')], [2, T('kt.doors.2')]]"), 'opcje 0/1/2 z tłumaczeniami');
  assert.ok(K.includes("id=\"kt-sel-doors\"") && K.includes("T('kt.doors')"), 'pole „Drzwi” przy select');
  assert.ok(!K.includes("[[0, T('a.noDoors')], [1, '1'], [2, '2']]"), 'stare etykiety („1”, „2” bez opisu) usunięte');
  i18n.setLang('pl');
  assert.equal(i18n.t('kt.doors'), 'Drzwi');
  assert.equal(i18n.t('kt.doors.0'), '0 (same półki)');
  assert.equal(i18n.t('kt.doors.1'), '1 drzwi');
  assert.equal(i18n.t('kt.doors.2'), '2 drzwi');
  i18n.setLang('en');
  assert.equal(i18n.t('kt.doors.0'), '0 (shelves only)');
  assert.equal(i18n.t('kt.doors.1'), '1 door');
  assert.equal(i18n.t('kt.doors.2'), '2 doors');
  i18n.setLang('pl');
});

test('S436 (5): „Zgłoś uwagę” z edytora 2D robi zrzut elewacji SVG (kuchnia/szafa/mebel), nie pustego pokoju 3D', () => {
  assert.ok(FB.includes('export function findEditorElevationSvg') && FB.includes('export function captureEditorShot'), 'funkcje zrzutu edytora 2D');
  assert.ok(FB.includes("'#overlay-kitchen:not(.hidden) .kd-canvas svg'"), 'selektor elewacji kuchni');
  assert.ok(FB.includes("'#overlay-wardrobe:not(.hidden) .kd-canvas svg'") && FB.includes("'#overlay-cabinet:not(.hidden) .kd-canvas svg'"), 'także szafa i kreator mebla');
  assert.ok(FB.includes("strategy = 'editor-svg'"), 'strategia editor-svg w debugu');
  const iUse = FB.indexOf('await captureEditorShot(doc)');
  const i3d = FB.indexOf('await captureShotRetry(deps && deps.scene ? deps.scene : null, { doc })');
  assert.ok(iUse > 0 && i3d > iUse, 'najpierw elewacja edytora 2D, potem fallback na kanwę 3D');
  assert.ok(FB.includes('edShot && edShot.url ? edShot : await captureShotRetry'), 'brak elewacji -> dotychczasowy zrzut 3D bez zmian');
  // bez otwartego edytora -> pytamy dopiero kanwy 3D (stub dokumentu bez SVG)
  const svgStub = {};
  const docWithKitchen = { querySelector: (sel) => (sel.indexOf('#overlay-kitchen') === 0 ? svgStub : null) };
  const docPlain = { querySelector: () => null };
  assert.equal(fb.findEditorElevationSvg(docWithKitchen), svgStub, 'znajduje elewację otwartej kuchni');
  assert.equal(fb.findEditorElevationSvg(docPlain), null, 'brak edytora 2D -> null');
});

test('S436 (6): captureEditorShot bez SVG w Node zwraca bezpieczny fallback', async () => {
  const none = await fb.captureEditorShot({ querySelector: () => null });
  assert.equal(none.url, null);
  assert.equal(none.debug.reason, 'no_editor_svg');
  const stub = await fb.captureEditorShot({ querySelector: () => ({}) });
  assert.equal(stub.url, null);
  assert.equal(stub.debug.ok, false);
  assert.ok(['no_svg_support', 'editor_svg_error:ReferenceError', 'editor_svg_error:TypeError'].includes(stub.debug.reason), 'powód: ' + stub.debug.reason);
});
