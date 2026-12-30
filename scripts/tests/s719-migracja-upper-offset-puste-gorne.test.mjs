// S719: wszystkie dema kuchni z dawnego upperOffset > 0 używają modułu „puste miejsce górne” (empty-top)
// na początku rzędu górnego o tej samej szerokości; upperOffset = 0, układ/BOM/3D identyczne.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import { buildKuchniaSzawlowa } from '../../public/js/demo-kuchnia-szawlowa.js';
import { buildKuchniaWow } from '../../public/js/demo-kuchnia-wow.js';
import { REF_KITCHENS, buildRefKitchen } from '../../public/js/demo-kuchnie-ref.js';
import { ROOM_KITCHEN_RUN } from '../../public/js/rooms-data.js';

function setup() {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
}

const emptySlots = (run) => (run.items || []).filter((it) => it && it.type === 'empty-top');

function legacyEquivalent(run) {
  const slots = emptySlots(run);
  const total = slots.reduce((a, s) => a + (Number(s.width) || 0), 0);
  const copy = JSON.parse(JSON.stringify(run));
  copy.items = (copy.items || []).filter((it) => it && it.type !== 'empty-top');
  copy.upperOffset = total;
  return copy;
}

function assertSameLayout(run, label) {
  const cur = kitchen.computeLayout(run);
  const leg = kitchen.computeLayout(legacyEquivalent(run));
  const fmt = (arr) => arr.filter((w) => !(w.type && w.type.empty))
    .map((w) => [w.item.type, w.width, Math.round(w.x0 * 100) / 100, Math.round(w.x1 * 100) / 100, Math.round(w.effH * 100) / 100]);
  assert.deepEqual(fmt(cur.wallItems), fmt(leg.wallItems), label + ': pozycje szafek górnych jak przy starym upperOffset');
  assert.equal(Math.round(cur.upperLen * 100) / 100, Math.round(leg.upperLen * 100) / 100, label + ': upperLen jak dawniej');
  assert.equal(Math.round(cur.upperEnd * 100) / 100, Math.round(leg.upperEnd * 100) / 100, label + ': upperEnd jak dawniej');
  assert.equal(Math.round(cur.totalRun * 100) / 100, Math.round(leg.totalRun * 100) / 100, label + ': totalRun jak dawniej');
  assert.equal(cur.overLimit, leg.overLimit, label + ': overLimit jak dawniej');
  assert.equal(cur.warnTallOverlap, leg.warnTallOverlap, label + ': warnTallOverlap jak dawniej');
}

function assertNoEmptyInProject(run, label) {
  const ids = new Set(emptySlots(run).map((s) => s.id));
  if (!ids.size) return;
  const groups = store.state.groups || [];
  const els = store.state.elements || [];
  const badG = groups.filter((g) => g && ids.has(g.kitchenItemId));
  assert.deepEqual(badG, [], label + ': puste miejsce górne nie tworzy grupy 3D');
  const badEls = els.filter((e) => e && e.groupId && groups.some((g) => g && g.id === e.groupId && ids.has(g.kitchenItemId)));
  assert.deepEqual(badEls, [], label + ': puste miejsce górne nie tworzy elementów 3D');
  const rows = (bom.computeBOM().rows || []).filter((r) => /puste|empty/i.test(String(r.name || '')));
  assert.deepEqual(rows, [], label + ': BOM bez pozycji pustego miejsca');
}

test('S719 (1): Kuchnia szałwiowa — upperOffset 600/1280 przeniesione na puste miejsce górne', () => {
  setup();
  const runs = buildKuchniaSzawlowa();
  const left = runs.find((r) => r.wall === 'left');
  const right = runs.find((r) => r.wall === 'right');
  assert.ok(left && right);
  assert.equal(left.upperOffset, 0, 'lewy ciąg: upperOffset 0');
  assert.equal(right.upperOffset, 0, 'prawy ciąg: upperOffset 0');
  assert.deepEqual(emptySlots(left).map((s) => s.width), [600], 'lewa: slot 600');
  assert.deepEqual(emptySlots(right).map((s) => s.width), [1280], 'prawa: slot 1280');
  assert.ok(left.items.find((i) => i.type === 'empty-top'), 'lewy ciąg ma puste miejsce górne');
  // slot jest pierwszym elementem strefy górnej
  const firstUpperIdx = left.items.findIndex((it) => { const t = kitchen.KITCHEN_TYPES.find((x) => x.key === it.type); return t && t.zone === 'wall'; });
  assert.equal(left.items[firstUpperIdx].type, 'empty-top');
  for (const r of runs) {
    assert.equal(r.upperOffset, 0, r.wall + ': upperOffset 0');
    assertSameLayout(r, 'szawlowa/' + r.wall);
    assertNoEmptyInProject(r, 'szawlowa/' + r.wall);
  }
});

test('S719 (2): Kuchnia WOW — upperOffset 2550 przeniesione na puste miejsce górne 2550', () => {
  setup();
  const runs = buildKuchniaWow();
  const run = runs[0];
  assert.equal(run.upperOffset, 0);
  assert.deepEqual(emptySlots(run).map((s) => s.width), [2550]);
  assertSameLayout(run, 'wow/back');
  assertNoEmptyInProject(run, 'wow/back');
});

test('S719 (3): dane pokoi (Kuchnia 1670, Kuchnia z wyspą 1070) — bez upperOffset>0', () => {
  setup();
  assert.deepEqual(emptySlots(ROOM_KITCHEN_RUN['Kuchnia']).map((s) => s.width), [1670]);
  assert.deepEqual(emptySlots(ROOM_KITCHEN_RUN['Kuchnia z wyspą']).map((s) => s.width), [1070]);
  for (const name of Object.keys(ROOM_KITCHEN_RUN)) {
    const run = JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN[name]));
    assert.equal(run.upperOffset, 0, name + ': upperOffset 0');
    if (emptySlots(run).length) {
      // pierwszy element strefy górnej to slot
      const firstUpperIdx = run.items.findIndex((it) => { const t = kitchen.KITCHEN_TYPES.find((x) => x.key === it.type); return t && t.zone === 'wall'; });
      assert.equal(run.items[firstUpperIdx].type, 'empty-top', name + ': slot na początku góry');
      assertSameLayout(run, 'rooms/' + name);
    }
    // wczytanie / layout nie generuje błędów
    kitchen.setKitchenRun(run);
    const lay = kitchen.computeLayout(kitchen.getKitchenRun());
    assert.ok(lay && lay.wallItems.length > 0, name + ': layout działa');
  }
});

test('S719 (4): kuchnie-ref — wszystkie kuchnie bez upperOffset>0, sloty o dawnych szerokościach', () => {
  const EXPECT_GAPS = {
    'kuchnia-ref-01': [1200],
    'kuchnia-ref-03': [2680, 1300],
    'kuchnia-ref-02': [1400],
    'kuchnia-ref-06': [700],
    'kuchnia-ref-10': [600]
  };
  for (const def of REF_KITCHENS) {
    setup();
    const runs = buildRefKitchen(def.kind);
    assert.ok(Array.isArray(runs) && runs.length, def.kind + ': ciągi zbudowane');
    const gotGaps = [];
    for (const r of runs) {
      assert.equal(r.upperOffset, 0, def.kind + '/' + r.wall + ': upperOffset 0');
      const slots = emptySlots(r);
      for (const s of slots) {
        assert.ok(s.width > 0, def.kind + ': slot dodatniej szerokości');
        gotGaps.push(s.width);
      }
      assertSameLayout(r, def.kind + '/' + r.wall);
      assertNoEmptyInProject(r, def.kind + '/' + r.wall);
    }
    assert.deepEqual(gotGaps, EXPECT_GAPS[def.kind] || [], def.kind + ': szerokości pustych miejsc górnych');
  }
});

test('S719 (5): loadExample i photo-quote bez upperOffset>0', () => {
  const ui = fs.readFileSync('public/js/kitchen/kitchen-ui.js', 'utf8');
  assert.ok(ui.includes("makeItem('empty-top')"), 'loadExample: puste miejsce górne zamiast upperOffset');
  assert.ok(ui.includes('run.upperOffset = 0;'), 'loadExample: upperOffset 0');
  assert.ok(!/run\.upperOffset\s*=\s*[1-9]/.test(ui), 'loadExample: brak dodatniego upperOffset');
  const pq = fs.readFileSync('public/js/photo-quote.js', 'utf8');
  assert.ok(!/upperOffset\s*:\s*[1-9]/.test(pq), 'photo-quote: brak dodatniego upperOffset');
  const refSrc = fs.readFileSync('public/js/demo-kuchnie-ref.js', 'utf8');
  assert.ok(!/upperOffset\s*:\s*(LEFT_W|[1-9])/.test(refSrc), 'kuchnie-ref: brak dodatniego upperOffset w danych');
});
