// S633: poprawki po audycie kuchni ref (P0 + P1):
// C1 płyty indukcyjne jako elementy kuchenne 'hob' (wycięcie w blacie + wiersz BOM/wycena) we wszystkich 10 kuchniach;
// C2 monolity L/U: otwory zlewu/płyty także w cutouts (BOM, rozkrój, DXF, wiercenia);
// C3 ref-08: okap wyspowy w BOM (kitchenRun); C4a ref-05: płyta/okap nad szafką pod płytę, nie nad zlewem;
// C4b ref-02: płyta/okap na środku szuflad; P1 okna: górne szafki/okapy nie kolidują z oknami (0 konfliktów).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as drilling from '../../public/js/drilling.js';
import * as drc from '../../public/js/drc.js';
import * as i18n from '../../public/js/i18n.js';
import { buildRefKitchen, REF_KITCHENS, refKitchenDef } from '../../public/js/demo-kuchnie-ref.js';

const build = (kind) => { resetStore(store); i18n.setLang('pl'); buildRefKitchen(kind); return store.state.elements; };
const topsOf = (els) => els.filter((e) => e.isCountertop);
const isTopRow = (r) => /Blat/i.test(r.name || '');
const agdRows = (b) => b.rows.filter((r) => /^A/.test(r.nr || ''));

function refLayouts(kind) {
  resetStore(store); i18n.setLang('pl'); buildRefKitchen(kind);
  return kitchen.getKitchenRuns().map((r) => ({ run: r, lay: kitchen.computeLayout(r) }));
}

test('S633 C1: wszystkie 10 kuchni — płyta indukcyjna to element kuchenny hob (wycięcie hob w blacie + BOM/wycena)', () => {
  const T_HOB = i18n.t('bom.cutHob');
  for (const def of REF_KITCHENS) {
    const els = build(def.kind);
    const hobItems = kitchen.getKitchenRuns().flatMap((r) => (r.items || []).filter((it) => it.type === 'hob'));
    assert.ok(hobItems.length === 1, def.kind + ': jeden moduł hob w ciągu (jest ' + hobItems.length + ')');
    const cooktops = els.filter((e) => e.appliance === 'cooktop');
    assert.equal(cooktops.length, 1, def.kind + ': jedna płyta indukcyjna');
    assert.equal(cooktops[0].kitchenRun, true, def.kind + ': płyta kitchenRun (BOM/wycena)');
    const tops = topsOf(els);
    const withHob = tops.filter((t) => (Array.isArray(t.cutouts) ? t.cutouts : []).some((c) => c && c.type === 'hob'));
    assert.equal(withHob.length, 1, def.kind + ': dokładnie jeden blat z wycięciem hob');
    const hc = withHob[0].cutouts.find((c) => c.type === 'hob');
    assert.ok(Math.abs(hc.w - 560) < 1 && Math.abs(hc.d - 490) < 1, def.kind + ': wycięcie hob 560×490 (' + hc.w + '×' + hc.d + ')');
    assert.ok(hc.x > 0 && hc.front >= 0, def.kind + ': wycięcie hob w obrębie płyty');
    const b = bom.computeBOM();
    const agd = agdRows(b);
    const cookRow = agd.find((r) => /[Kk]uchenka indukcyjna/i.test(r.name || '') || /Induction cooktop/i.test(r.name || ''));
    assert.ok(cookRow, def.kind + ': BOM AGD ma piec/płytę (Kuchenka indukcyjna)');
    const topRows = b.rows.filter(isTopRow);
    assert.ok(topRows.some((r) => (r.name || '').includes(T_HOB)), def.kind + ': BOM blat z wycięciem pod płytę (' + topRows.map((r) => r.name).join(' / ') + ')');
    // rozkrój i wiercenia widzą wycięcie hob (panel z wycięciem ma otwór typu cutout)
    const pan = cut.collectPanels().filter((p) => /Blat/.test(p.name || ''));
    const dm = drilling.computeDrilling(els);
    let drillCut = 0;
    for (const t of tops) {
      const cuts = Array.isArray(t.cutouts) ? t.cutouts.filter(Boolean).length : 0;
      const holes = ((dm[t.id] && dm[t.id].whole) || []).filter((h) => h.type === 'cutout');
      assert.equal(holes.length, cuts, def.kind + ': wiercenia/DXF mają tyle otworów, ile cutouts blatu (' + t.name + ')');
      drillCut += holes.length;
    }
    assert.ok(drillCut >= 1, def.kind + ': co najmniej 1 otwór cutout w wierceniach blatów');
    assert.ok(pan.some((p) => /płyt|hob|cut/i.test(p.name || '') || (p.holes || []).length > 0), def.kind + ': rozkrój ma blat z otworem');
  }
});

test('S633 C2: monolity L/U — otwór zlewu (i płyty) w cutouts, BOM, rozkroju i wierceniach', () => {
  const monoKinds = ['kuchnia-ref-02', 'kuchnia-ref-03', 'kuchnia-ref-04', 'kuchnia-ref-05', 'kuchnia-ref-06', 'kuchnia-ref-07', 'kuchnia-ref-10'];
  const T_SINK = i18n.t('bom.cutSink');
  for (const kind of monoKinds) {
    const els = build(kind);
    const tops = topsOf(els);
    const mono = tops.filter((t) => t.monolith);
    assert.ok(mono.length >= 1, kind + ': blat monolit L/U');
    const dm = drilling.computeDrilling(els);
    let sinks = 0, hobs = 0;
    for (const t of mono) {
      const holes = Array.isArray(t.cutoutHoles) ? t.cutoutHoles : [];
      const cuts = Array.isArray(t.cutouts) ? t.cutouts : [];
      assert.equal(cuts.length, holes.length, kind + ': cutouts == cutoutHoles w monolicie (' + t.name + ' ' + cuts.length + '/' + holes.length + ')');
      for (const c of cuts) {
        assert.ok(Number.isFinite(c.x) && Number.isFinite(c.front) && c.w > 0 && c.d > 0, kind + ': poprawny cutout ' + JSON.stringify(c));
        if (c.type === 'sink') sinks++;
        if (c.type === 'hob') hobs++;
      }
      const dh = ((dm[t.id] && dm[t.id].whole) || []).filter((h) => h.type === 'cutout');
      assert.equal(dh.length, cuts.length, kind + ': wiercenia/DXF monolitu mają wszystkie wycięcia (' + t.name + ')');
    }
    assert.ok(sinks >= 1, kind + ': monolit ma wycięcie zlewu w cutouts');
    assert.ok(hobs >= 1, kind + ': monolit ma wycięcie płyty w cutouts');
    const b = bom.computeBOM();
    const topRows = b.rows.filter((r) => /Blat/i.test(r.name || ''));
    assert.ok(topRows.some((r) => (r.name || '').includes(T_SINK)), kind + ': BOM blatu ma dopisek o wycięciu pod zlew');
    const cutRows = cut.collectPanels().filter((p) => /Blat/.test(p.name || ''));
    assert.ok(cutRows.some((p) => (p.name || '').includes(T_SINK)), kind + ': rozkrój blatu ma dopisek o wycięciu pod zlew');
  }
});

test('S633 C3: ref-08 — okap wyspowy jest w BOM (AGD) i wycenie, płyta na wyspie z wycięciem', () => {
  const els = build('kuchnia-ref-08');
  const hood = els.find((e) => e.appliance === 'hood-island');
  assert.ok(hood, 'okap wyspowy jest w scenie');
  assert.equal(hood.kitchenRun, true, 'okap wyspowy kitchenRun');
  const b = bom.computeBOM();
  const row = agdRows(b).find((r) => /[Oo]kap wyspowy/i.test(r.name || '') || /Island hood/i.test(r.name || ''));
  assert.ok(row, 'okap wyspowy w BOM AGD (' + agdRows(b).map((r) => r.name).join(' | ') + ')');
  const topRow = b.rows.filter((r) => /Blat/i.test(r.name || '')).find((r) => (r.name || '').includes(i18n.t('bom.cutHob')));
  assert.ok(topRow, 'blat wyspy z wycięciem pod płytę w BOM');
  const tops = topsOf(els);
  const islandTop = tops.find((t) => t.islandTop);
  assert.ok(islandTop && (islandTop.cutouts || []).some((c) => c.type === 'hob'), 'wycięcie hob na blacie wyspy');
});

test('S633 C4a/C4b: ref-05 płyta i okap nad szafką pod płytę (nie nad zlewem); ref-02 płyta i okap na środku szuflad', () => {
  // C4a ref-05
  const l05 = refLayouts('kuchnia-ref-05');
  const back05 = l05.find((x) => x.run.wall === 'back');
  const base05 = back05.lay.baseItems;
  const hob05 = base05.find((b) => b.type.key === 'hob');
  const sink05 = base05.find((b) => kitchen.isSinkUnit(b.type));
  assert.ok(hob05 && sink05, 'ref-05: moduł hob i zlew');
  assert.ok(hob05.x1 <= sink05.x0 + 0.5, 'ref-05: płyta nie nachodzi na zlew (hob ' + Math.round(hob05.x0) + '..' + Math.round(hob05.x1) + ', zlew ' + Math.round(sink05.x0) + '..' + Math.round(sink05.x1) + ')');
  assert.ok(Math.abs((hob05.x0 + hob05.x1) / 2 - 300) < 1, 'ref-05: płyta na środku szafki 600 (300)');
  const els05 = build('kuchnia-ref-05');
  const cook05 = els05.find((e) => e.appliance === 'cooktop');
  const hood05s = els05.filter((e) => e.appliance === 'hood' || e.appliance === 'hoodbuilt');
  assert.ok(hood05s.length >= 1, 'ref-05: okap');
  for (const h of hood05s) assert.ok(Math.abs(h.transform.x - cook05.transform.x) < 10, 'ref-05: okap nad płytą (x ' + Math.round(h.transform.x) + ' vs ' + Math.round(cook05.transform.x) + ')');
  // C4b ref-02
  const l02 = refLayouts('kuchnia-ref-02');
  const back02 = l02.find((x) => x.run.wall === 'back');
  const base02 = back02.lay.baseItems;
  const hob02 = base02.find((b) => b.type.key === 'hob');
  const base400 = base02.find((b) => b.type.key === 'base-door' && Math.abs((b.x1 - b.x0) - 400) < 1);
  assert.ok(hob02, 'ref-02: moduł hob');
  assert.ok(Math.abs((hob02.x0 + hob02.x1) / 2 - 2300) < 1, 'ref-02: płyta na środku szuflad 600 (2000–2600 → 2300; jest ' + Math.round((hob02.x0 + hob02.x1) / 2) + ')');
  assert.ok(base400 && hob02.x1 <= base400.x0 + 0.5, 'ref-02: płyta nie wchodzi nad szafkę 400 (hob do ' + Math.round(hob02.x1) + ', szafka od ' + Math.round(base400 && base400.x0) + ')');
  const els02 = build('kuchnia-ref-02');
  const cook02 = els02.find((e) => e.appliance === 'cooktop');
  const hood02s = els02.filter((e) => e.appliance === 'hoodbuilt');
  assert.ok(hood02s.length >= 1, 'ref-02: okap');
  const ups02 = back02.lay.wallItems.filter((w) => w.item && w.item.type === 'hood');
  assert.equal(ups02.length, 1, 'ref-02: szafka-okap w górnych');
  assert.ok(Math.abs((ups02[0].x0 + ups02[0].x1) / 2 - 2300) < 1, 'ref-02: okap wyśrodkowany nad płytą/szufladami (2300; jest ' + Math.round((ups02[0].x0 + ups02[0].x1) / 2) + ')');
  for (const h of hood02s) assert.ok(Math.abs(h.transform.x - cook02.transform.x) < 10, 'ref-02: okap nad płytą (x)');
});

test('S633 P1 okna: zero konfliktów górnych szafek/okapów z oknami we wszystkich 10 kuchniach + DRC 0 błędów', () => {
  for (const def of REF_KITCHENS) {
    const lays = refLayouts(def.kind);
    let conf = 0;
    for (const { run, lay } of lays) conf += (lay.openingConflicts || []).length;
    assert.equal(conf, 0, def.kind + ': konflikty z oknami = 0 (jest ' + conf + ')');
    const els = build(def.kind);
    const issues = drc.runDRC();
    const errors = issues.filter((i) => i && (i.severity === 'error' || i.level === 'error'));
    assert.equal(errors.length, 0, def.kind + ': DRC 0 błędów (' + errors.map((e) => e.text || e.msg || '').join('; ') + ')');
  }
  // przesunięte okna (P1) i zachowane okno #10
  const posOf = (kind) => { resetStore(store); buildRefKitchen(kind); return (store.openings || []).find((o) => o.type === 'window'); };
  assert.ok(Math.abs(posOf('kuchnia-ref-04').pos - 0.83) < 0.001, 'ref-04: okno po prawej (0.83)');
  assert.ok(Math.abs(posOf('kuchnia-ref-06').pos - 0.75) < 0.001, 'ref-06: okno na lewej ścianie dalej od szafki (0.75)');
  assert.ok(Math.abs(posOf('kuchnia-ref-07').pos - 0.62) < 0.001, 'ref-07: okno poza okapem (0.62)');
  assert.ok(Math.abs(posOf('kuchnia-ref-02').pos - 0.20) < 0.001, 'ref-02: okno 80 mm od szklanej górnej (0.20)');
  assert.ok(Math.abs(posOf('kuchnia-ref-10').pos - 0.455) < 0.001, 'ref-10: okno po prawej bez zmian (0.455)');
});
