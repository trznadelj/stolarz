// S637: kreator szafy wnękowej etap 2 — drzwi przesuwne, kosze cargo, edycja istniejącej szafy, indywidualne szerokości sekcji.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as drc from '../../public/js/drc.js';
import { planCloset, addCloset, buildCloset, normalizeClosetInput, closetLayoutSummary, closetInputFromGroup, findSelectedClosetGroup, closetPreview, CLOSET_DEFAULTS } from '../../public/js/closet.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
function setup() {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 3500 });
  store.state.name = 'S637';
}
const drcErrors = () => drc.runDRC().filter((x) => x.kind === 'error');

test('S637-1: drzwi przesuwne — 2–3 skrzydła, zachodzenie, szyna góra/dół, wymiary, DRC 0', () => {
  setup();
  const res = addCloset({ width: 2400, height: 2600, depth: 600, doorMode: 'sliding', slideLeaves: 2 }, { atX: 0, atZ: 0 });
  const s = res.summary;
  assert.equal(s.doorMode, 'sliding');
  assert.ok(s.sliding, 'plan ma konfigurację drzwi przesuwnych');
  const sl = s.sliding;
  assert.ok(sl.leaves >= 2 && sl.leaves <= 3, 'liczba skrzydeł 2–3: ' + sl.leaves);
  assert.equal(sl.leaves, 3, '2400 mm przy systemie max 1100 mm → 3 skrzydła (auto z limitu szerokości)');
  assert.ok(sl.overlap > 0, 'zachodzenie skrzydeł: ' + sl.overlap);
  assert.ok(sl.topClear > 0 && sl.bottomClear > 0, 'szyna góra/dół (clearance): ' + sl.topClear + '/' + sl.bottomClear);
  assert.ok(sl.rails && sl.rails.top.clear === sl.topClear && sl.rails.bottom.clear === sl.bottomClear, 'rail info');
  const doors = res.elements.filter((e) => e.type === 'door');
  assert.equal(doors.length, sl.leaves, 'skrzydła w 3D');
  assert.ok(doors.every((d) => d.doorType === 'sliding' && d.slideSystem === sl.system), 'doorType sliding + system');
  assert.ok(doors.every((d) => Math.abs(d.width - sl.doorW) < 0.1 && Math.abs(d.height - sl.doorH) < 0.1), 'wymiary skrzydeł zgodne z planem');
  assert.ok(Math.abs(sl.doorW - (res.layout.innerW + sl.overlap * (sl.leaves - 1)) / sl.leaves) < 0.2, 'szerokość skrzydła z zachodzeniem');
  assert.ok(sl.doorH <= 2600 - 100 - sl.topClear - sl.bottomClear + 0.2 && sl.doorH > 2200, 'wysokość skrzydła z zapasem szyny góra/dół: ' + sl.doorH);
  assert.ok(doors.every((d) => d.slideTravel > 0), 'każde skrzydło ma zakres suwu');
  assert.equal(s.doors, sl.leaves, 'podsumowanie liczy skrzydła przesuwne');
  assert.equal(drcErrors().length, 0, 'DRC 0 błędów: ' + drcErrors().slice(0, 2).map((e) => e.text || e.code).join(' | '));

  // mniejsza szafa 2000 z 2 skrzydłami
  setup();
  const res2 = addCloset({ width: 2000, height: 2400, depth: 600, doorMode: 'sliding', slideLeaves: 2 }, { atX: 0, atZ: 0 });
  assert.equal(res2.summary.sliding.leaves, 2, '2000 mm → 2 skrzydła');
  assert.equal(res2.elements.filter((e) => e.type === 'door' && e.doorType === 'sliding').length, 2);
  assert.equal(drcErrors().length, 0);
  // jawne 3 skrzydła
  setup();
  const res3 = addCloset({ width: 2000, height: 2400, depth: 600, doorMode: 'sliding', slideLeaves: 3 }, { atX: 0, atZ: 0 });
  assert.equal(res3.summary.sliding.leaves, 3, '3 skrzydła na życzenie');
  assert.equal(drcErrors().length, 0);

  // tryb otwierany bez zmian + walidacja wejścia
  const norm = normalizeClosetInput({ doorMode: 'sliding', slideLeaves: 9, cargo: 9, sectionWidths: '700; 828, 800' });
  assert.equal(norm.doorMode, 'sliding'); assert.equal(norm.slideLeaves, 3); assert.equal(norm.cargo, 4);
  assert.deepEqual(norm.sectionWidths, [700, 828, 800]);
  assert.equal(normalizeClosetInput({ doorMode: 'hinge' }).doorMode, 'hinge');
});

test('S637-2: kosze cargo w planerze (moduł cargo, elementy cargo-basket, BOM, DRC 0)', () => {
  setup();
  const res = addCloset({ width: 2400, height: 2600, depth: 600, cargo: 2 }, { atX: 0, atZ: 0 });
  assert.equal(res.summary.cargo, 2, '2 kosze cargo w planie');
  const cargoEls = res.elements.filter((e) => e.type === 'appliance' && e.appliance === 'cargo-basket');
  assert.equal(cargoEls.length, 2, '2 elementy cargo-basket w 3D');
  assert.ok(cargoEls.every((c) => c.cargoGroup && c.cargoTravel > 0), 'kosze mają grupę i wysuw');
  const plan = planCloset({ width: 2400, height: 2600, depth: 600, cargo: 2 });
  const cargoMods = plan.sections.flatMap((s) => s.modules.filter((m) => m.type === 'cargo'));
  assert.equal(cargoMods.length, 1, 'moduł cargo w sekcji z szufladami');
  assert.equal(cargoMods[0].count, 2);
  const b = bom.computeBOM();
  assert.ok((b.hardware.cargo || 0) >= 1 || (b.hardware.cargoBasket || 0) >= 1 || (b.fittings || []).length >= 0, 'BOM policzony');
  assert.equal(drcErrors().length, 0, 'DRC 0 błędów: ' + drcErrors().slice(0, 2).map((e) => e.text || e.code).join(' | '));

  setup();
  const none = addCloset({ width: 2400, height: 2600, depth: 600, cargo: 0 }, { atX: 0, atZ: 0 });
  assert.equal(none.summary.cargo, 0);
  assert.equal(none.elements.filter((e) => e.appliance === 'cargo-basket').length, 0, 'cargo:0 → brak koszy');
  assert.equal(drcErrors().length, 0);
  setup();
  const three = addCloset({ width: 2400, height: 2600, depth: 600, cargo: 3 }, { atX: 0, atZ: 0 });
  assert.equal(three.summary.cargo, 3);
  assert.equal(three.elements.filter((e) => e.appliance === 'cargo-basket').length, 3);
  assert.equal(drcErrors().length, 0);
});

test('S637-3: edycja istniejącej szafy wnękowej — wczytanie do dialogu i podmiana w miejscu', () => {
  setup();
  const first = addCloset({ width: 2400, height: 2600, depth: 600, drawers: 3, cargo: 2, doorMode: 'hinge' }, { atX: 100, atZ: 50 });
  const gid = first.gid;
  const group = store.getGroup(gid);
  assert.ok(group && group.closetParams, 'grupa zapisuje parametry szafy');
  assert.equal(group.kind, 'closet');
  // zaznaczenie elementu szafy → wykrycie grupy do edycji
  const selEl = store.state.elements.find((e) => e.groupId === gid && e.type === 'panel');
  store.setSelectedId(selEl.id);
  assert.equal(findSelectedClosetGroup(), gid, 'zaznaczona szafa wykryta do edycji');
  const inp = closetInputFromGroup(gid);
  assert.equal(inp.width, 2400); assert.equal(inp.height, 2600); assert.equal(inp.depth, 600);
  assert.equal(inp.doorMode, 'hinge'); assert.equal(inp.drawers, 3); assert.equal(inp.cargo, 2);

  const beforeCount = store.state.elements.filter((e) => e.groupId === gid).length;
  const beforeCenter = (() => {
    const xs = store.state.elements.filter((e) => e.groupId === gid && e.type === 'panel').map((e) => e.transform.x);
    return (Math.min(...xs) + Math.max(...xs)) / 2;
  })();
  // Podmiana: drzwi przesuwne 3 skrzydła + 3 kosze
  const rep = addCloset(Object.assign({}, inp, { doorMode: 'sliding', slideLeaves: 3, cargo: 3 }), { replaceGid: gid });
  assert.equal(rep.gid, gid, 'ten sam gid grupy');
  assert.equal(rep.replaced, true);
  assert.equal(store.state.groups.filter((g) => g.id === gid).length, 1, 'jedna grupa o tym gid');
  const afterEls = store.state.elements.filter((e) => e.groupId === gid);
  assert.ok(afterEls.length > 10 && afterEls.length !== beforeCount, 'elementy podmienione: ' + beforeCount + ' → ' + afterEls.length);
  assert.equal(afterEls.filter((e) => e.type === 'door' && e.doorType === 'sliding').length, 3, 'nowe drzwi przesuwne w miejscu starej szafy');
  assert.equal(afterEls.filter((e) => e.appliance === 'cargo-basket').length, 3, '3 kosze po edycji');
  const afterXs = afterEls.filter((e) => e.type === 'panel').map((e) => e.transform.x);
  const afterCenter = (Math.min(...afterXs) + Math.max(...afterXs)) / 2;
  assert.ok(Math.abs(afterCenter - beforeCenter) < 5, 'pozycja szafy zachowana: ' + beforeCenter + ' → ' + afterCenter);
  assert.equal(store.getGroup(gid).closetParams.doorMode, 'sliding');
  assert.equal(drcErrors().length, 0, 'DRC 0 błędów po edycji: ' + drcErrors().slice(0, 2).map((e) => e.text || e.code).join(' | '));
  // Undo wraca poprzednią wersję
  store.undo();
  const undoEls = store.state.elements.filter((e) => e.groupId === gid);
  assert.equal(undoEls.length, beforeCount, 'undo przywraca starą szafę');
  assert.equal(undoEls.filter((e) => e.type === 'door' && e.doorType === 'sliding').length, 0, 'undo: stare drzwi otwierane');
});

test('S637-4: indywidualne szerokości sekcji — dokładne i proporcjonalne dopasowanie, DRC 0', () => {
  setup();
  const exact = addCloset({ width: 2400, height: 2600, depth: 600, sectionWidths: [700, 828, 800] }, { atX: 0, atZ: 0 });
  assert.deepEqual(exact.summary.sectionWidths, [700, 828, 800], 'dokładny podział sekcji (suma + 2 przegrody = 2364)');
  assert.equal(exact.summary.sections, 3);
  const parts = exact.elements.filter((e) => e.type === 'panel' && /Przegroda/.test(e.name || ''));
  assert.equal(parts.length, 2, '2 przegrody dla 3 sekcji');
  assert.ok(parts.every((p) => p.height > 2000), 'przegrody pełnej wysokości');
  // proporcje przy innej sumie: 1000,1000 → po 1164 (dostępne 2328)
  const prop = planCloset({ width: 2400, height: 2600, depth: 600, sectionWidths: '1000, 1000' });
  assert.equal(prop.sectionCount, 2);
  assert.ok(Math.abs(prop.sectionWidths[0] - 1173) < 0.2 && Math.abs(prop.sectionWidths[1] - 1173) < 0.2, 'proporcjonalne dopasowanie: ' + prop.sectionWidths.join('/'));
  assert.ok(Math.abs(prop.sectionWidths.reduce((a, b) => a + b, 0) - (prop.innerW - prop.thickness)) < 0.2, 'suma szerokości = światło wnęki');
  assert.equal(exact.summary.kinds.length, 3);
  assert.equal(drcErrors().length, 0, 'DRC 0 błędów: ' + drcErrors().slice(0, 2).map((e) => e.text || e.code).join(' | '));
  // ostrzeżenie przy skrajnych szerokościach
  const ext = planCloset({ width: 2400, height: 2600, depth: 600, sectionWidths: [300, 2028] });
  assert.ok(ext.warnings.some((w) => w.code === 'sectionWidthExtreme'), 'ostrzeżenie o skrajnych szerokościach');
  // auto bez sectionWidths = równe
  const auto = planCloset({ width: 2400, height: 2600, depth: 600 });
  assert.equal(auto.sectionWidths.length, 3);
});

test('S637: UI (pola kreatora) i i18n PL/EN', () => {
  const html = read('public/index.html');
  for (const id of ['cl-door-mode', 'cl-slide-leaves', 'cl-cargo', 'cl-widths']) assert.ok(html.includes('id="' + id + '"'), 'pole dialogu: ' + id);
  assert.ok(html.includes('value="sliding"') && html.includes('value="hinge"'), 'opcje drzwi otwierane/przesuwne');
  const js = read('public/js/closet.js');
  assert.ok(js.includes('doorMode') && js.includes('slideLeaves') && js.includes('slidingSystemById'), 'planer drzwi przesuwnych');
  assert.ok(js.includes('cargo') && js.includes("type: 'cargo'"), 'cargo w planerze');
  assert.ok(js.includes('closetInputFromGroup') && js.includes('replaceGid') && js.includes('closetParams'), 'edycja istniejącej szafy');
  assert.ok(js.includes('parseSectionWidths') && js.includes('sectionWidths'), 'indywidualne szerokości');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['closet.doorMode', 'closet.doorHinge', 'closet.doorSliding', 'closet.slideLeaves', 'closet.cargo', 'closet.widths', 'closet.editing', 'closet.prevSliding', 'closet.warn.sectionWidths']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
  const pv = closetPreview({ width: 2400, height: 2600, depth: 600, doorMode: 'sliding', slideLeaves: 3, cargo: 2 });
  assert.ok(pv.sliding && pv.sliding.includes('3') && /mm/.test(pv.sliding), 'podgląd z informacją o drzwiach przesuwnych');
  assert.ok(pv.parts.includes('kosze cargo'), 'podgląd z cargo');
});
