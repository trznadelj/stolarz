// S459 (P2 z audytu krytyka-martwe-parametry-v2):
// 1) kuchnia 2D — duplikaty etykiet "Styl frontów"/"Profil frezu"/"Wykończenie lakierem" (nadpisanie per szafka zwinięte, etykiety "(ta szafka)");
// 2) jednolite podpowiedzi wysokości (720 mm → blat na {top} = sg.counterTop, bez sprzecznego 840 vs 850);
// 3) ponowny wybór TEGO SAMEGO presetu blatu resetuje ręczną grubość (blatThicknessCustom) do grubości presetu;
// 4) Kreator mebla — moduł "Szuflada (front)" (drawer) w palecie obok "Szuflada wewn." (drawer-inner).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as ui from '../../public/js/kitchen/kitchen-ui.js';
import { kState } from '../../public/js/kitchen/kitchen-state.js';
import * as i18n from '../../public/js/i18n.js';
import * as model from '../../public/js/cabinet-model.js';
import * as cabinet from '../../public/js/cabinet.js';
import * as bom from '../../public/js/bom.js';
import { applyBlatPresetToRun } from '../../public/js/countertop-presets.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const count = (s, sub) => s.split(sub).length - 1;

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
const htmlNow = () => { const run = kitchen.getKitchenRun(); return ui.editorHTML(run, kitchen.computeLayout(run)); };
const BASE = () => [{ id: 'k1', type: 'base-door', width: 600, height: 720, depth: 560, doors: 2 }];

test('S459 (1): kuchnia 2D — nadpisanie stylu/profilu/wykończenia zwinięte, etykiety per szafka "(ta szafka)"', () => {
  const run = mk(BASE()); kState.selectedId = 'k1';
  let h = htmlNow();
  assert.ok(h.includes('kd-front-ov-sec'), 'sekcja nadpisania istnieje');
  assert.equal(/class="kd-adv kd-front-ov-sec"[^>]* open/.test(h), false, 'domyślnie zwinięta (bez nadpisań)');
  assert.ok(h.includes('id="kt-front-style"') && h.includes('id="kt-finish"'), 'ustawienia ciągu — jedno widoczne miejsce z etykietami "Styl frontów"/"Wykończenie lakierem"');
  assert.equal(count(h, '<span>Styl frontów</span>'), 1, 'tylko jedno "Styl frontów" (ciąg)');
  assert.equal(count(h, '<span>Wykończenie lakierem</span>'), 1, 'tylko jedno "Wykończenie lakierem" (ciąg)');
  assert.ok(h.includes('<span>Styl frontów (ta szafka)</span>'), 'pole nadpisania: etykieta (ta szafka)');
  assert.ok(h.includes('<span>Wykończenie lakierem (ta szafka)</span>'), 'wykończenie nadpisania: etykieta (ta szafka)');
  assert.ok(h.includes('id="kt-sel-frontstyle"') && h.includes('id="kt-sel-finish"'), 'kontrolki nadpisania nadal w DOM (wiązanie zdarzeń)');
  assert.ok(h.includes('Jak w ciągu: ' + i18n.t('kt.frontStyle.flat')), 'opcja "Jak w ciągu"');
  assert.ok(h.includes('id="kt-run-style-hint"') || h.includes('kt-run-style-hint'), 'notka o stylu ciągu');
  // styl frezowany: profil frezu też bez duplikatu
  run.frontStyle = 'milled';
  h = htmlNow();
  assert.equal(count(h, '<span>Profil frezu</span>'), 1, 'tylko jeden "Profil frezu" (ciąg)');
  assert.ok(h.includes('<span>Profil frezu (ta szafka)</span>'), 'profil nadpisania: etykieta (ta szafka)');
  // aktywne nadpisanie: sekcja otwiera się sama + notka
  run.items[0].frontStyle = 'shaker'; run.items[0].finish = 'gloss';
  h = htmlNow();
  assert.match(h, /class="kd-adv kd-front-ov-sec"[^>]* open/, 'sekcja otwarta przy nadpisaniu');
  assert.ok(h.includes('kt-override'), 'notka o nadpisaniu zaznaczonej szafki');
  assert.ok(h.includes('Jak w ciągu: '), 'etykieta dziedziczenia w sekcji');
  // 0 drzwi: brak pól nadpisania (jak wcześniej)
  run.items[0].doors = 0;
  h = htmlNow();
  assert.equal(h.includes('kt-sel-frontstyle'), false, 'przy 0 drzwiach brak pól stylu');
  // i18n + parytet
  for (const k of ['kt.frontOverrideTitle', 'kt.frontStyleOverride', 'kt.frontProfileOverride', 'kt.finishOverride']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'i18n ' + k);
  }
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});

test('S459 (2): podpowiedzi wysokości — jedna wartość blatu ({top}) w komunikacie stałej wysokości i sugestii', () => {
  const run = mk(BASE()); kState.selectedId = 'k1';
  let sg = kitchen.suggestedHeights(run);
  let h = htmlNow();
  let locked = i18n.t('kt.hint.heightLocked').split('{top}').join(String(sg.counterTop));
  let hint = i18n.t('kt.hint.base').split('{top}').join(String(sg.counterTop));
  assert.ok(h.includes(locked), 'komunikat 720 mm z wartością blatu ' + sg.counterTop);
  assert.ok(h.includes(hint), 'sugestia z tą samą wartością ' + sg.counterTop);
  assert.equal(count(h, 'blat na ' + sg.counterTop + ' mm') >= 2, true, 'obie podpowiedzi zgodne (' + sg.counterTop + ' mm)');
  assert.equal(h.includes('blat na 840 mm'), false, 'brak twardego 840 mm przy innym blacie (domyślnie ' + sg.counterTop + ')');
  // ręczna grubość 30 mm → blat na 850 mm w obu miejscach
  run.blatPreset = 'laminat38'; run.topThickness = 30; run.blatThicknessCustom = true;
  sg = kitchen.suggestedHeights(run);
  assert.equal(sg.counterTop, 850, '100 + 720 + 30 = 850');
  h = htmlNow();
  assert.ok(h.includes(i18n.t('kt.hint.heightLocked').split('{top}').join('850')), 'komunikat: blat na 850 mm');
  assert.ok(h.includes(i18n.t('kt.hint.base').split('{top}').join('850')), 'sugestia: blat na 850 mm');
  assert.equal(count(h, 'blat na 850 mm') >= 2, true, 'jedna wartość 850 w obu podpowiedziach');
  assert.equal(h.includes('blat na 840 mm'), false, 'brak sprzecznego 840 mm');
  // klucze i18n nie mają już twardego 840
  assert.equal(i18n.tIn('kt.hint.heightLocked', 'pl').includes('840'), false, 'PL bez 840');
  assert.equal(i18n.tIn('kt.hint.heightLocked', 'en').includes('840'), false, 'EN bez 840');
  assert.ok(i18n.tIn('kt.hint.heightLocked', 'pl').includes('{top}') && i18n.tIn('kt.hint.heightLocked', 'en').includes('{top}'), 'placeholder {top} PL/EN');
});

test('S459 (3): ponowny wybór TEGO SAMEGO presetu blatu resetuje ręczną grubość (blatThicknessCustom)', () => {
  const run = mk(BASE());
  run.blatPreset = 'laminat38'; run.topThickness = 30; run.blatThicknessCustom = true;
  assert.equal(kitchen.counterMetrics(run).thickness, 30, 'nadpisanie 30 mm działa');
  assert.equal(kitchen.blatPresetChangeNeeded([run], 'laminat38'), true, 'ten sam preset z nadpisaniem wymaga resetu');
  applyBlatPresetToRun(run, 'laminat38'); delete run.blatThicknessCustom; // to robi handler kt-blat-preset
  assert.equal(kitchen.counterMetrics(run).thickness, 38, 'grubość presetu laminat38 przywrócona');
  assert.equal(kitchen.blatPresetChangeNeeded([run], 'laminat38'), false, 'bez nadpisania ponowny wybór to no-op');
  assert.equal(kitchen.blatPresetChangeNeeded([run], 'drewno40'), true, 'zmiana na inny preset nadal działa');
  assert.ok(read('public/js/kitchen/kitchen-core.js').includes('export function blatPresetChangeNeeded'), 'kitchen-core eksportuje helper');
  const E = read('public/js/kitchen/kitchen-editor.js');
  assert.ok(E.includes('if (!blatPresetChangeNeeded(all, v)) return;'), 'handler presetu używa helpera (guard nie gubi custom)');
  assert.ok(E.includes('delete r.blatThicknessCustom'), 'handler czyści nadpisanie grubości');
  const K = read('public/js/kitchen/kitchen-editor.js');
  assert.ok(K.includes("sidebarInput(host, 'kt-blat-preset'"), 'wiązanie presetu bez zmian');
  assert.ok(i18n.t('kt.blatThicknessFree').includes('{preset}'), 'podpowiedź nadal formatowana');
});

test('S459 (4): Kreator mebla — moduł "Szuflada (front)" (drawer) w palecie obok "Szuflada wewn."', () => {
  const C = read('public/js/cabinet.js');
  assert.ok(C.includes("const MOD_ADD = ['space', 'shelf', 'shelf-half', 'drawer-inner', 'drawer', 'rod', 'cargo'];"), 'paleta: drawer obok drawer-inner');
  assert.ok(C.includes("'drawer-inner': '🗄', drawer: '🗃'"), 'ikona modułu');
  assert.ok(C.includes("else if (t === 'drawer') {"), 'kontrolki modułu drawer (wysokość + liczba)');
  assert.ok(C.includes("if (type === 'drawer-inner' || type === 'drawer') {"), 'auto-półka nad szufladami');
  assert.equal(i18n.tIn('cb.mod.drawer', 'pl'), 'Szuflada (front)', 'PL etykieta palety');
  assert.equal(i18n.tIn('cb.mod.drawer', 'en'), 'Drawer front', 'EN etykieta palety');
  assert.equal(i18n.tIn('cb.mod.drawer-inner', 'pl'), 'Szuflada wewn.', 'sąsiad w palecie');
  const m = model.normalizeModule({ id: 'dx', type: 'drawer', height: 0, half: 'width', side: 'left', count: 2 });
  assert.ok(m && m.type === 'drawer' && m.count === 2, 'normalizeModule przyjmuje drawer');
  // wygenerowanie mebla z modułem drawer (jak z palety) daje szuflady frontowe w BOM
  resetStore(store); i18n.setLang('pl'); store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  const base = model.sampleConfig('skrzydlowa');
  base.width = 800;
  base.sections = [{ width: 800, modules: [
    { id: 'a', type: 'shelf', height: 0, half: 'width', side: 'left', count: 1 },
    { id: 'b', type: 'drawer', height: 0, half: 'width', side: 'left', count: 2 },
    { id: 'c', type: 'space', height: 0, half: 'width', side: 'left', count: 1 }
  ] }];
  base.doors = { count: 0, perSection: [{ count: 0, rows: 1, splitH: 0 }] };
  const res = cabinet.placeCabinetConfig(base, { x: 0, z: 0, ry: 0 });
  const els = store.state.elements.filter((e) => e.groupId === res.id);
  const drawers = els.filter((e) => e.type === 'drawer');
  assert.equal(drawers.length, 2, '2 szuflady frontowe z modułu drawer');
  assert.equal(els.filter((e) => e.type === 'door').length, 0, 'bez drzwi (moduł drawer)');
  assert.equal(drawers.every((d) => d.dimsV === 2 && d.width > 0 && d.height > 0), true, 'szuflady z frontem zewnętrznym (dimsV=2)');
  const b = bom.computeBOM();
  assert.equal(b.rows.filter((r) => r.elType === 'drawer' && r.part === 'front').length, 2, 'BOM: 2 fronty szuflad');
});
