// S448: naprawa martwych parametrów edytora 2D kuchni (raport Krytyka) + stabilność zmiany typu szafki (S447).
// P1: wysokość szafki (blokada z komunikatem), drzwi 0 = otwarte półki (2D/BOM/3D), grubość blatu.
// P2: jawne nadpisania stylu/wykończenia, materiały w elewacji 2D, skos, odsunięcie górnych, brak duplikatu materiału.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as ui from '../../public/js/kitchen/kitchen-ui.js';
import { kState } from '../../public/js/kitchen/kitchen-state.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';
import { buildAssemblySteps } from '../../public/js/assembly-steps.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function mk(items, extra) {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  kitchen.setKitchenRun(Object.assign({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items
  }, extra || {}));
  return kitchen.getKitchenRun();
}
const svgNow = () => kitchen.buildElevationSVG(kitchen.computeLayout(kitchen.getKitchenRun()));
const htmlNow = () => {
  const run = kitchen.getKitchenRun();
  return ui.editorHTML(run, kitchen.computeLayout(run));
};
const BASE = () => [{ id: 'k1', type: 'base-door', width: 600, height: 720, depth: 560 }];

test('S448 P1: wysokość szafki dolnej — pole zablokowane z komunikatem; słupek i wisząca edytowalne', () => {
  mk(BASE()); kState.selectedId = 'k1';
  const h = htmlNow();
  assert.match(h, /id="kt-sel-h"[^>]*readonly/, 'kt-sel-h tylko do odczytu dla stałej szafki dolnej');
  assert.equal(/id="kt-sel-h"[^>]*disabled/.test(h), false, 'pole nie jest disabled (fokus nie ucieka na szerokość)');
  const topLocked = kitchen.suggestedHeights(kitchen.getKitchenRun()).counterTop;
  assert.ok(h.includes(i18n.t('kt.hint.heightLocked').split('{top}').join(String(topLocked))), 'czytelny komunikat o stałej wysokości 720 mm (blat na ' + topLocked + ' mm)');
  assert.ok(h.includes('kt-height-locked'), 'klasa komunikatu');
  ui.setItemDim('k1', 'height', 800);
  assert.equal(kitchen.getKitchenRun().items[0].height, 720, 'próba 800 nie zmienia wysokości (blat na 840)');
  assert.equal(kitchen.getKitchenRun().items[0].width, 600, 'szerokość nie zostaje zmieniona przy próbie zmiany wysokości');

  // szafka wisząca: wysokość działa i zmienia elewację
  mk([{ id: 'w1', type: 'wall-door', width: 600, height: 700, depth: 320 }]); kState.selectedId = 'w1';
  const hw = htmlNow();
  assert.equal(/id="kt-sel-h"[^>]*disabled/.test(hw), false, 'wysokość ściennej edytowalna');
  const a = svgNow();
  ui.setItemDim('w1', 'height', 500);
  assert.equal(kitchen.getKitchenRun().items[0].height, 500, 'nowa wysokość zapisana');
  assert.notEqual(svgNow(), a, 'elewacja zmienia się po zmianie wysokości');

  // słupek: wysokość edytowalna
  mk([{ id: 't1', type: 'tall', width: 600, height: 2100, depth: 560 }]); kState.selectedId = 't1';
  ui.setItemDim('t1', 'height', 2400);
  assert.equal(kitchen.getKitchenRun().items[0].height, 2400, 'słupek: nowa wysokość');
});

test('S448 P1: drzwi 0 = otwarte półki w elewacji (dolna i górna) oraz w BOM/3D', () => {
  const run = mk(BASE());
  const s0 = svgNow();
  run.items[0].doors = 0;
  const s1 = svgNow();
  assert.notEqual(s1, s0, 'elewacja zmienia się dla 0 drzwi');
  assert.ok(s1.includes('data-doors="0"'), 'atrybut data-doors=0');
  assert.ok(s1.includes('stroke-dasharray="10 8"'), 'linie otwartych półek');
  // brak podziału na dwa skrzydła w tym elemencie: uchwyty nie są rysowane
  assert.ok(!s1.includes('data-doors="2"'), 'nie rysuje 2 drzwi');

  // szafka wisząca 0 drzwi
  const rw = mk([{ id: 'w1', type: 'wall-door', width: 600, height: 700, depth: 320 }]);
  const w0 = svgNow();
  rw.items[0].doors = 0;
  const w1 = svgNow();
  assert.notEqual(w1, w0, 'górna szafka: 0 drzwi zmienia elewację');
  assert.ok(w1.includes('data-doors="0"'));
  // panel: przy 0 drzwiach styl/wykończenie niedostępne z komunikatem
  kState.selectedId = 'w1';
  const h = htmlNow();
  assert.ok(h.includes(i18n.t('kt.noDoorsHint')), 'komunikat: brak drzwi = otwarte półki');
  assert.equal(h.includes('kt-sel-frontstyle'), false, 'pola stylu ukryte przy 0 drzwiach');

  // 3D/BOM: szafka kuchenna z doors=0 bez skrzydeł i zawiasów
  mk([{ id: 'k1', type: 'base-door', width: 600, height: 720, depth: 560, doors: 0 }]);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const grp = (store.state.groups || []).find((g) => g && g.kitchenRun);
  assert.ok(grp, 'grupa kuchni wstawiona');
  const els = store.state.elements.filter((e) => e.groupId === grp.id);
  assert.equal(els.filter((e) => e.type === 'door').length, 0, '3D: brak drzwi');
  const b = bom.computeBOM();
  assert.equal(b.hardware.hinge || 0, 0, 'BOM: brak zawiasów przy 0 drzwiach');
  assert.ok((b.hardware.shelfPin || 0) > 0, 'BOM: są półki na bolcach');
});

test('S448 P1: grubość blatu — ręczny wpis (6–80 mm) nadpisuje preset, zmiana presetu resetuje', () => {
  const run = mk(BASE());
  kState.selectedId = null;
  run.blatPreset = 'laminat38'; run.topThickness = 30; run.blatThicknessCustom = true;
  let h = htmlNow();
  assert.equal(/id="kt-blat-thickness"[^>]*disabled/.test(h), false, 'laminat 38: pole aktywne');
  assert.match(h, /id="kt-blat-thickness"[^>]*min="6"[^>]*max="80"/, 'zakres 6–80 mm');
  assert.ok(h.includes('kt-blat-free'), 'podpowiedź o nadpisaniu presetu');
  assert.equal(kitchen.counterMetrics(kitchen.getKitchenRun()).thickness, 30, 'laminat 38 → 30 mm działa');
  const s30 = svgNow();
  run.topThickness = 38;
  assert.equal(kitchen.counterMetrics(kitchen.getKitchenRun()).thickness, 38);
  assert.notEqual(svgNow(), s30, 'elewacja zależy od grubości blatu');
  // preset resetuje ręczne nadpisanie (drewno 40 → 40 mm, potem można znowu wpisać 30)
  run.blatThicknessCustom = false; run.blatPreset = 'drewno40'; run.topThickness = 5;
  assert.equal(kitchen.counterMetrics(kitchen.getKitchenRun()).thickness, 28, 'bez flagi custom: drewno40 clampuje do 28 mm');
  const K = read('public/js/kitchen/kitchen-editor.js');
  assert.ok(K.includes('r.topThickness = v; r.blatThicknessCustom = true;'), 'handler ustawia nadpisanie grubości');
  assert.ok(K.includes('delete r.blatThicknessCustom'), 'zmiana presetu czyści nadpisanie');
});

test('S448 P2: styl/wykończenie — jawne „Jak w ciągu” i komunikat nadpisania; 2D pokazuje shaker i połysk', () => {
  const run = mk([{ id: 'k1', type: 'base-door', width: 600, height: 720, depth: 560 }]);
  kState.selectedId = 'k1';
  const sFlat = svgNow();
  assert.ok(!sFlat.includes('kt-finish-gloss'), 'mat: brak połysku');
  run.items[0].frontStyle = 'shaker';
  const sShaker = svgNow();
  assert.notEqual(sShaker, sFlat, 'shaker zaznaczonej szafki zmienia elewację');
  assert.ok(sShaker.includes('data-style="shaker"'));
  run.items[0].finish = 'gloss';
  const sGloss = svgNow();
  assert.notEqual(sGloss, sShaker, 'połysk zaznaczonej szafki zmienia elewację');
  assert.ok(sGloss.includes('kt-finish-gloss') && sGloss.includes('data-finish="gloss"'));
  let h = htmlNow();
  assert.ok(h.includes('Jak w ciągu'), 'opcja dziedziczenia stylu');
  assert.ok(h.includes('kt-override'), 'komunikat nadpisania zaznaczonej szafki');
  assert.ok(h.includes("'kt-front-style'") || h.includes('kt-front-style'), 'globalny styl ciągu nadal widoczny');
  assert.ok(h.includes('kt-run-style-hint'), 'wyjaśnienie: styl ciągu nie nadpisuje szafek z override');
  // usunięcie nadpisań = dziedziczenie z ciągu
  delete run.items[0].frontStyle; delete run.items[0].finish; run.frontStyle = 'shaker'; run.finish = 'gloss';
  const sInherit = svgNow();
  assert.ok(sInherit.includes('data-style="shaker"') && sInherit.includes('kt-finish-gloss'), 'szafka bez nadpisania dziedziczy styl i połysk z ciągu');
  assert.ok(sInherit.includes('data-run-finish="gloss"'), 'wykończenie ciągu widoczne');
  h = htmlNow();
  assert.ok(h.includes('Jak w ciągu: ' + i18n.t('kt.frontStyle.shaker')), 'etykieta dziedziczenia pokazuje styl ciągu');
  run.frontStyle = 'flat'; run.finish = 'mat';
  assert.notEqual(svgNow(), sInherit, 'globalny styl ciągu działa na szafki bez nadpisania');
});

test('S448 P2: materiały w elewacji 2D (korpusy/fronty i blat) + brak duplikatu kt-mat-body', () => {
  const run = mk(BASE());
  kState.selectedId = null;
  const s0 = svgNow();
  assert.ok(s0.includes('kt-mat-legend'), 'legenda materiałów w elewacji');
  assert.ok(s0.includes('data-body-material="m-white18"'));
  assert.ok(s0.includes('data-top-material="m-sonoma18"'));
  run.material = 'm-grafit18'; run.bodyMaterial = 'm-grafit18';
  const sBody = svgNow();
  assert.notEqual(sBody, s0, 'zmiana materiału korpusów zmienia elewację');
  assert.ok(sBody.includes('data-body-material="m-grafit18"'));
  assert.ok(sBody.includes('Grafit'), 'nazwa materiału w legendzie');
  run.topMaterial = 'm-grafit18';
  const sTop = svgNow();
  assert.notEqual(sTop, sBody, 'zmiana materiału blatu zmienia elewację');
  assert.ok(sTop.includes('data-top-material="m-grafit18"'));
  const h = htmlNow();
  assert.ok(h.includes('kt-mat-all') && h.includes('kt-mat-top'), 'materiał kuchni i blatu');
  assert.equal(h.includes('kt-mat-body'), false, 'duplikat kt-mat-body usunięty');
  assert.ok(h.includes('kt.matAllHint') || h.includes(i18n.t('kt.matAllHint')), 'podpowiedź materiału kuchni');
});

test('S448 P2: skos działa w 2D na szafkach górnych, odsunięcie górnych działa, komunikaty widoczne', () => {
  // skos przycina szafkę górną
  const r = mk([{ id: 'w1', type: 'wall-door', width: 600, height: 700, depth: 320 }]);
  const s0 = svgNow();
  r.slope.enabled = true; r.slope.low = 1600; r.slope.high = 2500;
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.ok(lay.wallItems[0].clipped, 'szafka górna przycięta skosem');
  assert.ok(lay.wallItems[0].effH < 700, 'efektywna wysokość mniejsza');
  const s1 = svgNow();
  assert.notEqual(s1, s0, 'skos zmienia elewację 2D');
  assert.ok(s1.includes('→'), 'tytuł elem. pokazuje przycięcie');
  assert.ok(s1.includes(i18n.t('kt.dim.slope')), 'wymiar skosu na elewacji');
  kState.selectedId = null;
  assert.ok(htmlNow().includes('kt-slope-hint'), 'komunikat o skosie w panelu');

  // odsunięcie górnych
  r.slope.enabled = false;
  const s2 = svgNow();
  r.upperOffset = 300;
  const lay2 = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay2.wallItems[0].x0, 300, 'upperOffset przesuwa szafkę górną');
  assert.notEqual(svgNow(), s2, 'elewacja zmienia się po upperOffset');

  // skos przy samych szafkach dolnych: linia/wymiar skosu też jest widoczny
  const rb = mk(BASE());
  const b0 = svgNow();
  rb.slope.enabled = true;
  assert.notEqual(svgNow(), b0, 'skos widoczny także bez szafek górnych');
});

test('S448 + S447: zmiana typu szafki w Meblu przelicza BOM i instrukcję w scenie z wieloma szafkami', () => {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2500, depth: 4000 });
  const g1 = templates.applyTemplate('komoda', { width: 1000, height: 800, depth: 420 }, { atX: -1500, atZ: 0, noHook: true }).gid;
  const g2 = templates.applyTemplate('szafka', { width: 600, height: 720, depth: 300 }, { atX: 0, atZ: 0, noHook: true }).gid;
  const g3 = templates.applyTemplate('regal', { width: 800, height: 1800, depth: 300 }, { atX: 1500, atZ: 0, noHook: true }).gid;
  templates.updateAssemblyParams(g1, { materialId: 'm-sonoma18', handleModel: 'h-128' });
  const otherIds = new Set(store.state.elements.filter((e) => e.groupId !== g1).map((e) => e.id));
  const b0 = bom.computeBOM();
  const rows0 = b0.rows.length;
  const drawers0 = store.state.elements.filter((e) => e.groupId === g1 && e.type === 'drawer').length;
  assert.equal(drawers0, 4, 'komoda: 4 szuflady');

  assert.equal(templates.changeAssemblyKind(g1, 'komoda-d'), true, 'komoda → komoda-d');
  assert.equal(store.state.groups.length, 3, 'liczebność grup bez zmian');
  const cur1 = store.state.elements.filter((e) => e.groupId === g1);
  assert.ok(cur1.some((e) => e.type === 'door'), 'nowe drzwi w grupie 1');
  assert.equal(cur1.some((e) => e.type === 'drawer'), false, 'brak szuflad w grupie 1');
  for (const e of cur1) { assert.equal(otherIds.has(e.id), false, 'elementy innych szafek nietknięte'); }
  assert.ok(store.state.elements.filter((e) => otherIds.has(e.id)).length === otherIds.size, 'pozostałe szafki na miejscu');
  assert.equal(cur1.filter((e) => e.type === 'door' || e.type === 'drawer').every((e) => e.handleModel === 'h-128'), true, 'uchwyty zachowane');
  assert.equal(cur1.filter((e) => e.type === 'panel' || e.type === 'door').every((e) => e.materialId === 'm-sonoma18'), true, 'materiał zachowany');

  const b1 = bom.computeBOM();
  assert.notEqual(b1.rows.length, rows0, 'BOM przeliczony (inne wiersze)');
  assert.ok((b1.hardware.hinge || 0) > (b0.hardware.hinge || 0), 'BOM: więcej zawiasów (drzwi komody)');
  const otherRows0 = b0.rows.filter((r) => otherIds.has(r.elId)).length;
  const otherRows1 = b1.rows.filter((r) => otherIds.has(r.elId)).length;
  assert.equal(otherRows1, otherRows0, 'BOM: wiersze pozostałych szafek bez zmian');
  assert.ok(b1.rows.some((r) => otherIds.has(r.elId)), 'BOM: pozostałe szafki nadal na liście');
  assert.ok(b1.rows.some((r) => /Półka|Shelf/i.test(r.name)), 'BOM: półki w komodzie z drzwiami');
  const steps = buildAssemblySteps(b1.rows, { hardware: b1.hardware });
  const used = new Set(); steps.forEach((s) => s.rows.forEach((r) => used.add(r.nr)));
  assert.deepEqual(b1.rows.filter((r) => !used.has(r.nr)).map((r) => r.name), [], 'instrukcja pokrywa wszystkie wiersze BOM');
  assert.equal(steps.some((s) => s.key === 'other'), false, 'brak kroku awaryjnego other');
  // cofnięcie przywraca komodę i poprzedni BOM
  store.undo();
  assert.equal(store.getGroup(g1).assembly.kind, 'komoda', 'undo: komoda wróciła');
  const b2 = bom.computeBOM();
  assert.equal(b2.rows.length, rows0, 'undo: BOM wraca do poprzedniego stanu');
});
