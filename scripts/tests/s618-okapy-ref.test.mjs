// S618: każda kuchnia referencyjna (ref-01..10) ma okap nad płytą — do zabudowy (hoodbuilt) w szafce,
// a na wyspie (ref-08) okap wyspowy (wariant kominkowy); zero widocznego komina-tunelu, DRC 0 błędów.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as drc from '../../public/js/drc.js';
import * as kitchen from '../../public/js/kitchen.js';
import { buildRefKitchen, ensureRefMaterials, REF_KITCHENS, refKitchenDef } from '../../public/js/demo-kuchnie-ref.js';

function build(kind) {
  resetStore(store);
  store.setState(store.emptyState('t'));
  ensureRefMaterials();
  buildRefKitchen(kind);
  return store.state.elements || [];
}

test('S618: wszystkie 10 kuchni ref ma okap nad płytą (ref-01/09 dodane, pozostałe wyrównane do płyty)', () => {
  assert.equal(REF_KITCHENS.length, 10, '10 kuchni referencyjnych');
  for (const def of REF_KITCHENS) {
    const els = build(def.kind);
    const hobs = els.filter((e) => e.type === 'appliance' && e.appliance === 'cooktop');
    assert.equal(hobs.length, 1, def.kind + ': jedna płyta indukcyjna');
    const hob = hobs[0];
    assert.equal(els.filter((e) => e.type === 'appliance' && e.appliance === 'hood').length, 0, def.kind + ': bez widocznego komina (appliance hood)');
    const hoods = els.filter((e) => e.type === 'appliance' && (e.appliance === 'hoodbuilt' || e.appliance === 'hood-island'));
    if (def.kind !== 'kuchnia-ref-01') assert.ok(hoods.length >= 1, def.kind + ': jest okap (hoodbuilt/hood-island)');
    const built = hoods.filter((e) => e.appliance === 'hoodbuilt');
    const island = hoods.filter((e) => e.appliance === 'hood-island');
    if (def.kind === 'kuchnia-ref-01') {
      // S656: inspiracja 01 — płyta na wyspie bez widocznego okapu (czysty sufit z 4 tubusami); brak hoodbuilt/hood-island
      assert.equal(built.length + island.length, 0, 'ref-01: bez widocznego okapu (płyta na wyspie, jak w inspiracji)');
      assert.ok(hob.transform.z > 0, 'ref-01: płyta na wyspie (z=' + Math.round(hob.transform.z) + ')');
      continue;
    }
    if (def.kind === 'kuchnia-ref-08') {
      assert.equal(built.length, 0, 'ref-08: wyspa bez szafki górnej — brak hoodbuilt');
      assert.equal(island.length, 1, 'ref-08: okap wyspowy (wariant kominkowy) nad wyspą');
    } else {
      assert.equal(built.length, 1, def.kind + ': okap do zabudowy (hoodbuilt) w szafce');
      assert.equal(island.length, 0, def.kind + ': bez okapu wyspowego');
    }
    const hood = hoods[0];
    assert.ok(Math.abs(hood.transform.x - hob.transform.x) <= 1, def.kind + ': okap nad płytą w osi X (okap ' + Math.round(hood.transform.x) + ' vs płyta ' + Math.round(hob.transform.x) + ')');
    if (built.length) {
      // okap podszafkowy: w tym samym ciągu (ściana za płytą), 150 mm przed osią płyty i pod dnem szafki
      assert.ok(Math.abs(hood.transform.z - hob.transform.z) <= 200, def.kind + ': okap w tym samym ciągu co płyta (dz ' + Math.round(hood.transform.z - hob.transform.z) + ')');
      assert.ok(hood.transform.y > hob.transform.y + 40, def.kind + ': okap nad blatem (dół ' + Math.round(hood.transform.y) + ' > płyta ' + Math.round(hob.transform.y) + ')');
      assert.equal(Math.round(hood.height), 62, def.kind + ': wkład 62 mm');
      assert.ok(Math.abs((hood.transform.y + hood.height) - kitchen.WALL_BASE_Y) < 2, def.kind + ': góra wkładu = dno szafki (' + Math.round(hood.transform.y + hood.height) + ' vs ' + kitchen.WALL_BASE_Y + ')');
    } else {
      assert.ok(Math.abs(hood.transform.z - hob.transform.z) <= 1, 'ref-08: okap wyspowy nad płytą w osi Z');
      assert.ok(hood.transform.y + hood.height >= refKitchenDef(def.kind).room.height - 1, 'ref-08: komin okapu wyspowego do sufitu');
    }
  }
});

test('S618/S656: ref-01 płyta na wyspie bez okapu (inspiracja), ref-09 ma okap podszafkowy; DRC 0 błędów w każdej kuchni', async () => {
  {
    // S656: ref-01 — bez okapu (inspiracja): płyta flush na wyspie, czysty sufit z pendantami
    const els = build('kuchnia-ref-01');
    assert.equal(els.filter((e) => e.type === 'appliance' && (e.appliance === 'hoodbuilt' || e.appliance === 'hood-island' || e.appliance === 'hood')).length, 0, 'ref-01: bez widocznego okapu');
    assert.ok(els.find((e) => e.appliance === 'cooktop'), 'ref-01: płyta indukcyjna na wyspie');
    const els9 = build('kuchnia-ref-09');
    const hb = els9.find((e) => e.type === 'appliance' && e.appliance === 'hoodbuilt');
    assert.ok(hb, 'kuchnia-ref-09: okap podszafkowy dodany');
    assert.ok(/okap/i.test(hb.name || ''), 'kuchnia-ref-09: nazwa okapu (' + (hb && hb.name) + ')');
  }
  // DRC: zero błędów (dozwolone są tylko ostrzeżenia) — wszystkie 10 kuchni
  for (const def of REF_KITCHENS) {
    build(def.kind);
    const issues = drc.runDRC();
    const errors = issues.filter((i) => i && (i.kind === 'error' || i.severity === 'error' || i.level === 'error'));
    assert.equal(errors.length, 0, def.kind + ': DRC 0 błędów (' + errors.map((e) => e.text).join('; ') + ')');
  }
  // szałwiowa: nadal okap podszafkowy w szafce (490×62×270) — bez regresji
  resetStore(store); store.setState(store.emptyState('t')); ensureRefMaterials();
  const { buildKuchniaSzawlowa } = await import('../../public/js/demo-kuchnia-szawlowa.js');
  buildKuchniaSzawlowa();
  const sh = (store.state.elements || []).find((e) => e.type === 'appliance' && e.appliance === 'hoodbuilt');
  assert.ok(sh, 'szałwiowa: okap podszafkowy');
  assert.equal(Math.round(sh.height), 62, 'szałwiowa: wkład 62 mm');
  assert.equal((store.state.elements || []).filter((e) => e.appliance === 'hood').length, 0, 'szałwiowa: bez komina-tunelu');
});
