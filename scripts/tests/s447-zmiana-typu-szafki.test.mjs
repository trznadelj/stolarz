// S447: zmiana typu/układu szafki w trybie Mebel (panel właściwości + templates.changeAssemblyKind).
// Konwersja zestawu na inny wariant szablonu (np. komoda → szafka z drzwiami/półką) z zachowaniem
// wymiarów, położenia, obrotu, materiałów i uchwytów; z undo i przeliczeniem BOM/instrukcji.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';
import { buildAssemblySteps } from '../../public/js/assembly-steps.js';
import { arrangementSupport } from '../../public/js/arrangement-support.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function addTpl(kind, overrides, opts) {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  const res = templates.applyTemplate(kind, overrides || {}, Object.assign({ atX: 120, atZ: -80, noHook: true }, opts || {}));
  assert.ok(res && res.gid, kind + ': szablon wstawiony');
  return { gid: res.gid, grp: store.getGroup(res.gid) };
}
const groupEls = (gid) => store.state.elements.filter((e) => e.groupId === gid);
const kindCount = (els) => els.reduce((a, e) => { a[e.type] = (a[e.type] || 0) + 1; return a; }, {});
const round = (v) => Math.round((Number(v) || 0) * 10) / 10;
function sig(els) {
  return els.map((e) => [e.type, e.name, round(e.width), round(e.height), round(e.transform.x), round(e.transform.y), round(e.transform.z), round(e.transform.ry), e.materialId || '', e.handleModel || '', e.handle === false ? '0' : '1'].join(':')).sort();
}

test('S447: lista typów szafki do przełączenia — tylko zwykłe szafki (nie kuchnia/stałe wnętrza)', () => {
  const { gid } = addTpl('komoda');
  const opts = templates.cabinetTypeOptions(gid);
  assert.deepEqual(opts, Array.from(templates.CABINET_TYPE_KINDS), 'wszystkie warianty szafki');
  for (const k of ['szafka', 'komoda', 'komoda-d', 'komoda-mix', 'regal', 'rtv', 'nocna', 'slupek', 'szafa']) {
    assert.ok(opts.includes(k), 'wariant ' + k);
    assert.ok(templates.getTemplate(k), 'szablon ' + k);
  }
  assert.equal(templates.canChangeCabinetType(gid), true);
  // szafka kuchenna / słupek AGD / cargo: stała strefa kuchenna — bez zmiany typu
  for (const k of ['szafka-kuchenna', 'szafka-cargo', 'szafka-pod-zlew', 'szafka-pod-piekarnik']) {
    const g = addTpl(k).gid;
    assert.deepEqual(templates.cabinetTypeOptions(g), [], k + ': brak zmiany typu');
    assert.equal(templates.changeAssemblyKind(g, 'szafka'), false, k + ': konwersja odrzucona');
  }
  // grupa wstawiona przez edytor kuchni 2D (kitchenRun) — nie konwertujemy
  const g2 = addTpl('szafka');
  store.getGroup(g2.gid).kitchenRun = true;
  assert.equal(templates.canChangeCabinetType(g2.gid), false, 'kitchenRun wykluczony');
  assert.equal(templates.changeAssemblyKind(g2.gid, 'komoda'), false);
});

test('S447: komoda → szafka z drzwiami i półką — wymiary, pozycja, materiał i uchwyty zachowane; BOM/instrukcja przeliczone', () => {
  const { gid, grp } = addTpl('komoda', { width: 1000, height: 800, depth: 420, thickness: 18 });
  store.pushUndo(); // punkt startowy do sprawdzenia cofania
  // materiał i uchwyty użytkownika (także na elementach frontu)
  templates.updateAssemblyParams(gid, { materialId: 'm-sonoma18', handleModel: 'h-128' });
  const before = groupEls(gid);
  assert.ok(before.some((e) => e.type === 'drawer'), 'komoda ma szuflady');
  const oldIds = new Set(before.map((e) => e.id));
  const origin0 = Object.assign({}, grp.assembly.origin);
  const rot0 = grp.assembly.rotation || 0;
  assert.ok(store.undoStack.length >= 1, 'stos undo ma punkt startowy');

  const ok = templates.changeAssemblyKind(gid, 'szafka');
  assert.equal(ok, true, 'konwersja wykonana');
  const grp1 = store.getGroup(gid);
  assert.equal(grp1.id, gid, 'to samo id grupy');
  assert.equal(grp1.assembly.kind, 'szafka', 'nowy typ szablonu');
  assert.equal(grp1.name, i18n.t('tpl.cabinet'), 'nazwa zestawu wg nowego typu');
  assert.deepEqual(grp1.assembly.origin, origin0, 'pozycja zachowana');
  assert.equal(grp1.assembly.rotation || 0, rot0, 'obrót zachowany');
  const p = grp1.assembly.params;
  assert.equal(p.width, 1000); assert.equal(p.height, 800); assert.equal(p.depth, 420); assert.equal(p.thickness, 18, 'wymiary zachowane');
  assert.equal(p.materialId, 'm-sonoma18', 'materiał zachowany');
  assert.equal(p.handleModel, 'h-128', 'model uchwytu zachowany');
  assert.equal(p.doors, 1); assert.equal(p.drawers, 0); assert.equal(p.shelfCount, 1, 'układ z szablonu szafka: drzwi + półka');

  const after = groupEls(gid);
  assert.equal(after.length > 0, true);
  assert.equal(after.some((e) => oldIds.has(e.id)), false, 'stare elementy wymienione');
  assert.deepEqual(grp1.memberIds, after.map((e) => e.id), 'memberIds zsynchronizowane');
  assert.equal(after.some((e) => e.type === 'drawer'), false, 'brak szuflad po zmianie na drzwiową');
  assert.ok(after.some((e) => e.type === 'door'), 'jest front drzwiowy');
  assert.ok(after.filter((e) => e.type === 'panel').length >= 1, 'płyty korpusu/półki');
  assert.ok(after.some((e) => /Półka|Shelf/i.test(e.name)), 'jest półka');
  const fronts = after.filter((e) => e.type === 'door' || e.type === 'drawer');
  assert.ok(fronts.length >= 1 && fronts.every((e) => e.handleModel === 'h-128'), 'uchwyty zachowane na frontach');
  assert.ok(after.filter((e) => e.type === 'panel' || e.type === 'door').every((e) => e.materialId === 'm-sonoma18'), 'materiał płyt/frontów zachowany');
  // pozycja: elementy wygenerowane w układzie lokalnym + origin (środek korpusu nadal na origin)
  const xs = after.filter((e) => e.type === 'panel').map((e) => e.transform.x);
  const zs = after.filter((e) => e.type === 'panel').map((e) => e.transform.z);
  assert.ok(xs.some((x) => Math.abs(x - origin0.x) < 300), 'elementy przy origin X');
  assert.ok(zs.some((z) => Math.abs(z - origin0.z) < 300), 'elementy przy origin Z');
  assert.equal(store.selectedId, after[0].id, 'zaznaczony pierwszy element nowego zestawu');
  assert.deepEqual(store.multiSelect, [], 'multiSelect wyczyszczony');

  // BOM i instrukcja przeliczone: drzwi + zawiasy zamiast szuflad; wszystkie wiersze w krokach
  const b = bom.computeBOM();
  assert.ok((b.hardware.hinge || 0) > 0, 'BOM: zawiasy nowych drzwi');
  assert.equal(b.runners.length, 0, 'BOM: brak prowadnic szuflad');
  const steps = buildAssemblySteps(b.rows, { hardware: b.hardware });
  const used = new Set(); steps.forEach((s) => s.rows.forEach((r) => used.add(r.nr)));
  const missing = b.rows.filter((r) => !used.has(r.nr));
  assert.deepEqual(missing.map((r) => r.name), [], 'instrukcja pokrywa wszystkie wiersze BOM');
  assert.equal(steps.some((s) => s.key === 'other'), false, 'brak kroku awaryjnego other');

  // undo wraca do komody (z szufladami i parametrami)
  store.undo();
  const grpU = store.getGroup(gid);
  assert.equal(grpU.assembly.kind, 'komoda', 'undo: powrót typu');
  assert.equal(grpU.assembly.params.drawers, 4, 'undo: parametry komody');
  assert.equal(groupEls(gid).some((e) => e.type === 'drawer'), true, 'undo: szuflady wróciły');
});

test('S447: konwersja zachowuje obrót, pozycję, stan otwarcia i wyłączone uchwyty', () => {
  const { gid, grp } = addTpl('komoda-mix', { width: 1200, height: 850, depth: 420 }, { ryDeg: 90, atX: 300, atZ: 150 });
  const origin = Object.assign({}, grp.assembly.origin);
  // wyłącz uchwyty na wszystkich frontach i otwórz pierwsze drzwi
  groupEls(gid).forEach((e) => { if (e.type === 'door' || e.type === 'drawer') e.handle = false; });
  const d0 = groupEls(gid).find((e) => e.type === 'door');
  if (d0) d0.open = 0.5;
  assert.equal(templates.changeAssemblyKind(gid, 'regal'), true);
  const grp1 = store.getGroup(gid);
  assert.equal(grp1.assembly.kind, 'regal');
  assert.equal(grp1.assembly.rotation, 90, 'obrót grupy zachowany');
  assert.deepEqual(grp1.assembly.origin, origin);
  const after = groupEls(gid);
  assert.equal(after.some((e) => e.type === 'door' || e.type === 'drawer'), false, 'regał: same półki');
  // porównanie z niezależnym wygenerowaniem i obróceniem o 90°
  const exp = templates.generateFor('regal', JSON.parse(JSON.stringify(grp1.assembly.params)));
  templates.rotateElements(exp, 90);
  exp.forEach((e) => { e.transform.x += origin.x; e.transform.z += origin.z; });
  assert.deepEqual(sig(after), sig(exp), 'transformy zgodne z obróconym szablonem');

  // komoda (drzwi+szuflady) z wyłączonymi uchwytami → konwersja zachowuje handle=false
  const { gid: g2 } = addTpl('komoda-d');
  groupEls(g2).forEach((e) => { if (e.type === 'door') e.handle = false; });
  assert.equal(templates.changeAssemblyKind(g2, 'komoda-mix'), true);
  const fronts = groupEls(g2).filter((e) => e.type === 'door' || e.type === 'drawer');
  assert.ok(fronts.length > 0 && fronts.every((e) => e.handle === false), 'wyłączone uchwyty zachowane');
});

test('S447: panel Mebla ma selektor „Układ / Typ szafki” + i18n PL/EN', () => {
  const PROPS = read('public/js/props.js');
  assert.ok(PROPS.includes("id=\"as-cabinet-kind\""), 'selektor typu szafki w props');
  assert.ok(PROPS.includes("templates.cabinetTypeOptions(el.groupId)"), 'opcje z templates');
  assert.ok(PROPS.includes("templates.changeAssemblyKind(el.groupId, want)"), 'obsługa zmiany typu');
  assert.ok(PROPS.includes("t('a.cabType')"), 'etykieta i18n');
  i18n.setLang('pl');
  assert.equal(i18n.t('a.cabType'), 'Układ / Typ szafki');
  for (const k of templates.CABINET_TYPE_KINDS) assert.notEqual(i18n.t('a.cabType.' + k), 'a.cabType.' + k, 'PL: ' + k);
  i18n.setLang('en');
  assert.equal(i18n.t('a.cabType'), 'Layout / Cabinet type');
  for (const k of templates.CABINET_TYPE_KINDS) assert.notEqual(i18n.t('a.cabType.' + k), 'a.cabType.' + k, 'EN: ' + k);
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  i18n.setLang('pl');
});

test('S447: canChangeCabinetType zgadza się z obsługą +Półka/+Szuflada (rodziny szafek z classicConfig)', () => {
  for (const k of templates.CABINET_TYPE_KINDS) {
    const { gid } = addTpl(k);
    assert.equal(templates.canChangeCabinetType(gid), true, k + ': konwertowalna');
    const cap = arrangementSupport(k);
    assert.equal(cap.fixed, false, k + ': nie jest stałym wnętrzem');
    const beforeKind = store.getGroup(gid).assembly.kind;
    const target = k === 'szafka' ? 'komoda' : 'szafka';
    assert.equal(templates.changeAssemblyKind(gid, target), true, k + ' → ' + target);
    assert.equal(store.getGroup(gid).assembly.kind, target);
    assert.notEqual(beforeKind, target);
    assert.equal(templates.changeAssemblyKind(gid, target), false, 'ten sam typ: bez zmian');
  }
});

test('S447b: props.js onchange typu szafki nie uzywa niezdefiniowanego kind (P0 Krytyka)', () => {
  const P = fs.readFileSync(new URL('../../public/js/props.js', import.meta.url), 'utf8');
  assert.equal(P.includes('want !== kind'), false, 'brak odwolania do niezdefiniowanego kind');
  assert.ok(P.includes('const curKind = grpNow && grpNow.assembly ? grpNow.assembly.kind'), 'aktualny kind z grupy w onchange');
  assert.ok(P.includes('templates.changeAssemblyKind(el.groupId, want)'), 'wywolanie konwersji zostaje');
});
