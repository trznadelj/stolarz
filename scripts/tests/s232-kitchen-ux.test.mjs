// S232: audyt interfejsów konkurencji — poprawki UX kreatora kuchni:
// otwory + ostrzeżenia kolizji, snap 50 mm + resize z type-to-set, HUD wymiaru przy kursorze,
// wyszukiwarka palety (diakrytyki/synonimy), podgląd całej kuchni (L/U) w 2D, skróty klawiszowe.
import test from 'node:test';
import { kitchenSource } from './kitchen-src.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const SRC = kitchenSource();
const CSS = read('public/style.css');

function mkRun(wall, wallLength, items, extra) {
  return Object.assign({
    id: 'r-' + wall, wall, wallLength, offset: 0, upperOffset: 0, alignEnd: false,
    ceilingHeight: 2500, items: items || [], slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 }
  }, extra || {});
}
const win = (id, wall, pos, w = 1200, h = 1200, sill = 1000) => ({ id, type: 'window', wall, pos, winType: 'double', w, h, sill });
const door = (id, wall, pos, w = 900, h = 2000) => ({ id, type: 'door', wall, pos, w, h });

test('S232: snapKitchenMm — moduł 50 mm, opcjonalny krok i tryb wolny (Alt)', () => {
  assert.equal(kitchen.snapKitchenMm(612, 50, false), 600);
  assert.equal(kitchen.snapKitchenMm(628, 50, false), 650);
  assert.equal(kitchen.snapKitchenMm(780, 100, false), 800);
  assert.equal(kitchen.snapKitchenMm(613, 50, true), 613, 'free = dokładna wartość');
  assert.equal(kitchen.snapKitchenMm('x', 50, false), null);
  assert.equal(kitchen.KITCHEN_SNAP_MM, 50);
});

test('S232: resizeItemWidth — przyciąga do 50 mm, clampuje do typu, zapisuje historię raz', () => {
  resetStore(store); i18n.setLang('pl');
  kitchen.resetKitchenHistory();
  store.setRoom({ width: 3500, height: 2500, depth: 3500 });
  kitchen.setKitchenRun(mkRun('back', 3460, [{ id: 'b1', type: 'base-door', width: 600, height: 720, depth: 560 }]));
  const res = kitchen.resizeItemWidth('b1', 712, { free: false });
  assert.deepEqual({ ok: res.ok, changed: res.changed, width: res.width }, { ok: true, changed: true, width: 700 });
  assert.equal(kitchen.getKitchenRun().items[0].width, 700);
  assert.equal(kitchen.kitchenHistorySizes().undo, 1, 'jedna migawka historii');
  const res2 = kitchen.resizeItemWidth('b1', 450.4, { free: true, push: false });
  assert.equal(res2.width, 450, 'free: bez snapowania, tylko clamp/round');
  assert.equal(kitchen.kitchenHistorySizes().undo, 1, 'push:false nie dodaje historii (drag)');
  const res3 = kitchen.resizeItemWidth('b1', 50, { free: false });
  assert.equal(res3.width, 100, 'dolny limit 100 mm');
  const res4 = kitchen.resizeItemWidth('b1', 9999, { free: false });
  assert.equal(res4.width, 2400, 'górny limit 2400 mm');
});

test('S232: otwory na ścianie ciągu w elewacji + ostrzeżenie „szafka nad oknem”', () => {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 3500, height: 2500, depth: 3500 });
  store.setOpenings([win('w1', 'back', 0.5), door('d1', 'back', 0.1)]);
  const run = mkRun('back', 3460, [
    { id: 'b1', type: 'base-door', width: 600, height: 720, depth: 560 },
    { id: 'w-cab', type: 'wall-door', width: 600, height: 700, depth: 320 }
  ], { upperOffset: 1200 });
  kitchen.setKitchenRun(run);
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay.openings.length, 2, '2 otwory na ścianie tylnej');
  const w = lay.openings.find((o) => o.id === 'w1');
  assert.equal(w.x0, 1150); assert.equal(w.x1, 2350); assert.equal(w.y0, 1000); assert.equal(w.y1, 2200);
  assert.equal((lay.wallItems[0].x0), 1200, 'szafka górna 1200–1800');
  assert.ok(lay.openingConflicts.some((c) => c.itemId === 'w-cab' && c.openingType === 'window'), 'kolizja szafki górnej z oknem');
  assert.ok(!lay.openingConflicts.some((c) => c.itemId === 'b1' && c.openingType === 'window'), 'szafka dolna pod parapetem nie koliduje z oknem');
  const svg = kitchen.buildElevationSVG(lay);
  assert.ok(/class="kt-opening"[^>]*data-opening-type="window"/.test(svg), 'okno narysowane w elewacji');
  assert.ok(/data-opening-type="door"/.test(svg), 'drzwi narysowane w elewacji');
  assert.ok(/data-conflict="1"/.test(svg), 'szafka z kolizją oznaczona');
  assert.ok(/class="kt-wide-warn"/.test(svg) && /data-warn-item="w-cab"/.test(svg), 'znacznik ostrzeżenia przy szafce');

  // Szafka górna z dala od okna (przesunięta na koniec ściany) — brak kolizji
  kitchen.getKitchenRun().upperOffset = 2500;
  const lay2 = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay2.openingConflicts.filter((c) => c.openingType === 'window').length, 0, 'brak kolizji z oknem po odsunięciu szafki górnej');
  assert.ok(!lay2.openingConflicts.some((c) => c.itemId === 'w-cab'), 'szafka górna bez kolizji');
  assert.ok(!/data-warn-item="w-cab"/.test(kitchen.buildElevationSVG(lay2)), 'bez znacznika kolizji przy szafce górnej');
});

test('S232: szafka górna na drzwiach i słupek na drzwiach = kolizja; drzwi balkonowe pod szafką dolną', () => {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setOpenings([door('d1', 'back', 0.12, 900, 2000)]);
  kitchen.setKitchenRun(mkRun('back', 3960, [
    { id: 't1', type: 'tall', width: 600, height: 2100, depth: 560 },
    { id: 'b1', type: 'base-door', width: 600, height: 720, depth: 560 }
  ]));
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const d = lay.openings[0];
  assert.equal(d.y0, 0); assert.equal(d.y1, 2000);
  assert.ok(lay.openingConflicts.some((c) => c.itemId === 't1' && c.openingType === 'door'), 'słupek zasłania drzwi');
  const st = /kt.warn.overDoor/.test(SRC);
  assert.ok(st, 'statusHTML używa klucza ostrzeżenia o drzwiach');
});

test('S232: wyszukiwarka palety — diakrytyki, synonimy, szerokość, filtr typów', () => {
  resetStore(store); i18n.setLang('pl');
  const sink = kitchen.KITCHEN_TYPES.find((t) => t.key === 'sink');
  const corner = kitchen.KITCHEN_TYPES.find((t) => t.key === 'corner');
  assert.equal(kitchen.normalizePaletteText('Narożna Łódź'), 'narozna lodz');
  assert.ok(kitchen.paletteMatch(sink, 'zlew'), 'zlew → sink');
  assert.ok(kitchen.paletteMatch(corner, 'narozna'), 'narozna → corner (bez diakrytyku)');
  assert.ok(kitchen.paletteMatch(corner, 'narożna'), 'narożna → corner');
  assert.ok(kitchen.paletteMatch(sink, '800'), 'szerokość 800 → sink');
  assert.ok(kitchen.filterKitchenTypes('zmywarka').some((t) => t.key === 'dishwasher'));
  assert.equal(kitchen.filterKitchenTypes('zzz-nie-ma').length, 0);
  assert.ok(kitchen.filterKitchenTypes('').length === kitchen.KITCHEN_TYPES.length, 'puste zapytanie = wszystkie typy');
  // UI: oba pola wyszukiwania (desktop i mobile), Enter dodaje pierwszy wynik, ukrywanie kategorii
  assert.ok(SRC.includes("id=\"kt-pal-search-m\""), 'wyszukiwarka także na telefonie');
  assert.ok(SRC.includes("if (ev.key === 'Enter')") && SRC.includes('if (first) addItem(first)'), 'Enter dodaje pierwszy wynik');
  assert.ok(SRC.includes("host.querySelectorAll('.kt-pal-cat')") && SRC.includes("kt-pal-empty"), 'ukrywanie pustych kategorii + komunikat');
});

test('S232: podgląd całej kuchni (L/U) w 2D — wszystkie ciągi, aktywny wyróżniony, klik przełącza', () => {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 3500, height: 2500, depth: 3500 });
  store.setOpenings([win('w1', 'back', 0.5)]);
  const runs = [
    mkRun('back', 3460, [{ id: 'b1', type: 'base-door', width: 600, height: 720, depth: 560 }, { id: 'b2', type: 'base-door', width: 600, height: 720, depth: 560 }]),
    mkRun('left', 3460, [{ id: 'l1', type: 'base-door', width: 800, height: 720, depth: 560 }], { offset: 600 })
  ];
  const svg = kitchen.buildRunsOverviewSVG(runs, 'r-left');
  assert.ok(svg.includes('data-kt-run="r-back"') && svg.includes('data-kt-run="r-left"'), 'oba ciągi na planie');
  assert.ok(/class="kt-ov-run kt-ov-active"[^>]*data-kt-run="r-left"/.test(svg), 'aktywny ciąg wyróżniony');
  assert.equal((svg.match(/kt-ov-active/g) || []).length, 1, 'tylko jeden aktywny');
  assert.ok(/data-wall="back"[^>]*data-len="1200"/.test(svg), 'długość ciągu tylnego 1200');
  assert.ok(svg.includes('stroke="#93c5fd"'), 'otwory (okno) na planie');
  assert.ok(SRC.includes('buildRunsOverviewSVG(ensureKitchenRuns(), run.id)'), 'podgląd w panelu kreatora');
  assert.ok(SRC.includes("host.querySelectorAll('[data-kt-run]')"), 'klik na ścianę przełącza ciąg');
});

test('S232: HUD wymiaru przy kursorze, uchwyt szerokości, type-to-set i skróty klawiszowe', () => {
  assert.ok(SRC.includes('id="kt-hud"'), 'HUD w edytorze');
  assert.ok(SRC.includes('data-kt-resize'), 'uchwyt zmiany szerokości w elewacji');
  assert.ok(SRC.includes('svgCursor(') && SRC.includes('hudHoverHtml('), 'wymiar przy kursorze (mm)');
  assert.ok(SRC.includes('export function handleKitchenKeydown'), 'eksportowany handler skrótów');
  assert.ok(SRC.includes('handleKitchenKeydown(e)'), 'podpięty do keydown');
  for (const frag of ["key === 'Delete'", "key === 'ArrowLeft'", "key === 'ArrowRight'", "key.toLowerCase() === 'd'", "key === '+'", "key === 'Escape'"]) {
    assert.ok(SRC.includes(frag), 'skrót: ' + frag);
  }
  assert.ok(SRC.includes("typedWidth = (kState.typedWidth + key)") && SRC.includes('commitTypedWidth'), 'wpisanie liczby = dokładna szerokość');
  assert.ok(SRC.includes('kt-qwidth') && SRC.includes('data-act="qwidth"'), 'szybkie szerokości 300/450/600/800/900');
  assert.ok(SRC.includes("applyPaletteFilter") && SRC.includes("paletteMatch("), 'filtr palety przez paletteMatch');
});

test('S232: style i i18n — HUD, fokus, plan, komunikaty w PL i EN', () => {
  assert.ok(CSS.includes('.kd-hud') && CSS.includes('.kd-hud[hidden]'), 'styl HUD');
  assert.ok(CSS.includes('.kt-resize') && CSS.includes('.kd-ov-sec svg'), 'style uchwytu i planu');
  const par = i18n.checkI18nParity();
  assert.ok(par.ok, 'parzystość i18n PL/EN');
  i18n.setLang('pl');
  assert.match(i18n.t('kt.warn.overWindow'), /okno/i);
  assert.match(i18n.t('kt.warn.overDoor'), /drzwi/i);
  assert.match(i18n.t('kt.hud.pos'), /Kursor/i);
  assert.match(i18n.t('kt.overviewTitle'), /kuchnia/i);
  i18n.setLang('en');
  assert.match(i18n.t('kt.warn.overWindow'), /window/i);
  assert.match(i18n.t('kt.palNoMatch'), /matching/i);
});
