// S597: kreator szafy wnękowej / garderoby — wnęka W×H×G → sekcje 600–1000 mm, drążki, półki ~350, szuflady, cokół, drzwi.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as drc from '../../public/js/drc.js';
import * as quote from '../../public/js/quote.js';
import { computeCabinetLayout } from '../../public/js/cabinet-model.js';
import { planCloset, buildCloset, addCloset, closetLayoutSummary, normalizeClosetInput, CLOSET_DEFAULTS } from '../../public/js/closet.js';

function setup() {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 3500 });
  store.state.name = 'S597';
}
function runCloset(input) {
  setup();
  const res = addCloset(input, { atX: 0, atZ: 0 });
  return res;
}

test('S597: wnęka 2400×2600×600 — sekcje 600–1000, drążki, półki, szuflady, drzwi, 0 błędów DRC', () => {
  const res = runCloset({ width: 2400, height: 2600, depth: 600 });
  const s = res.summary;
  assert.equal(s.sections, 3, '3 sekcje');
  assert.ok(s.sectionWidth >= 600 && s.sectionWidth <= 1000, 'szerokość sekcji w 600–1000: ' + s.sectionWidth);
  assert.deepEqual(s.kinds, ['long', 'drawers', 'double'], 'S615: długie wieszanie + szuflady/półki + podwójny drążek');
  assert.equal(s.plinth, 100, 'cokół 100 mm');
  assert.equal(s.rods, 3, 'S615: 3 drążki (1 długi + 2 podwójne): ' + s.rods);
  assert.ok(s.shelves >= 3, 'półki regulowane: ' + s.shelves);
  assert.equal(s.drawers, 3, '3 szuflady');
  assert.equal(s.doors, 6, 'drzwi otwierane 2×3 (sekcja 776 > 650)');

  const els = store.state.elements;
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 6, '6 skrzydeł w 3D');
  assert.ok(doors.some((d) => /Drzwi lewe/.test(d.name)) && doors.some((d) => /Drzwi prawe/.test(d.name)), 'nazwy Drzwi lewe/prawe');
  assert.equal(els.filter((e) => e.type === 'drawer').length, 3, '3 szuflady w 3D');
  assert.ok(els.some((e) => e.type === 'panel' && /Cokół/.test(e.name)), 'cokół w 3D');
  assert.ok(els.some((e) => e.type === 'appliance' && e.appliance === 'hanger-rail'), 'drążki w 3D');
  assert.ok(els.some((e) => e.type === 'panel' && /Półka/.test(e.name)), 'półki w 3D');

  const layout = computeCabinetLayout(planCloset({ width: 2400, height: 2600, depth: 600 }).cfg);
  assert.equal(layout.warnings.length, 0, 'układ bez ostrzeżeń (brak overflow/noSpace): ' + JSON.stringify(layout.warnings));

  const b = bom.computeBOM();
  assert.ok(b.rows.length > 0, 'BOM ma pozycje');
  assert.ok(b.hardware.hinge > 0, 'zawiasy w BOM: ' + b.hardware.hinge);
  assert.ok(b.hardware.runnerScrew > 0 || b.hardware.runner > 0, 'prowadnice szuflad w BOM');
  const panels = cut.collectPanels();
  assert.equal(panels.length, b.rows.filter((r) => r.elType === 'panel' || r.elType === 'door' || r.elType === 'drawer').length, 'rozkrój = BOM płyt/drzwi/szuflad');
  const q = quote.computeQuote(null, { labor: false });
  assert.ok(q.totals.direct > 0, 'wycena materiału > 0');
  const errs = drc.runDRC().filter((x) => x.kind === 'error');
  assert.equal(errs.length, 0, '0 błędów DRC: ' + errs.slice(0, 3).map((x) => x.text || x.msg || x.code).join(' | '));
});

test('S597: wnęka 1200×2000×550 — 2 sekcje ~573 mm, drzwi pojedyncze, 0 błędów DRC', () => {
  const res = runCloset({ width: 1200, height: 2000, depth: 550 });
  const s = res.summary;
  assert.equal(s.sections, 2, '2 sekcje');
  assert.ok(s.sectionWidth >= 500 && s.sectionWidth <= 1000, 'szerokość sekcji: ' + s.sectionWidth);
  assert.deepEqual(s.kinds, ['long', 'drawers'], 'S615: długie wieszanie + szuflady z półkami');
  assert.equal(s.doors, 2, '2 skrzydła (po 1 na sekcję ≤ 650 mm)');
  assert.equal(s.drawers, 3, '3 szuflady');
  assert.equal(s.width, 1200); assert.equal(s.height, 2000); assert.equal(s.depth, 550);
  assert.equal(store.state.elements.filter((e) => e.type === 'door').length, 2, '2 drzwi w 3D');
  const layout = computeCabinetLayout(planCloset({ width: 1200, height: 2000, depth: 550 }).cfg);
  assert.equal(layout.warnings.length, 0, 'układ bez ostrzeżeń: ' + JSON.stringify(layout.warnings));
  const errs = drc.runDRC().filter((x) => x.kind === 'error');
  assert.equal(errs.length, 0, '0 błędów DRC: ' + errs.slice(0, 3).map((x) => x.text || x.msg || x.code).join(' | '));
  assert.ok(bom.computeBOM().rows.length > 0, 'BOM ma pozycje');
  assert.ok(cut.collectPanels().length > 0, 'rozkrój ma płyty');
});

test('S597: normalizacja, warianty (bez drzwi, bez szuflad) i podsumowanie', () => {
  const p = normalizeClosetInput({ width: 900, height: 1700, depth: 400, drawers: 0, doors: '0' });
  assert.equal(p.width, 900); assert.equal(p.drawers, 0); assert.equal(p.doors, false);
  const s = closetLayoutSummary(p);
  assert.equal(s.drawers, 0, 'bez szuflad');
  assert.equal(s.doors, 0, 'bez drzwi');
  assert.ok(s.shelves >= 2, 'same półki w słupek');
  const built = buildCloset(CLOSET_DEFAULTS);
  assert.ok(built.panels.length > 0 && built.doors.length > 0 && built.drawers.length > 0, 'domyślne: płyty + drzwi + szuflady');
});

test('S597: UI i i18n — wpis „Szafa wnękowa…” w Szablonach i hubie Dodaj, panel pól, num-sheet, PL/EN', () => {
  const html = fs.readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8');
  assert.ok(/id="btn-closet"[^>]*data-tpl-closet/.test(html), 'przycisk kreatora w #tpl-creators');
  assert.ok(/id="ah-closet"[^>]*data-ah-target="btn-closet"/.test(html), 'kafelek w hubie Dodaj');
  assert.ok(/id="overlay-closet"/.test(html) && /id="cl-w"/.test(html) && /id="cl-h"/.test(html) && /id="cl-d"/.test(html), 'panel z polami W/H/G');
  const app = fs.readFileSync(new URL('../../public/app.js', import.meta.url), 'utf8');
  assert.ok(/btnCloset[\s\S]{0,400}lazyLoad\('\.\/js\/closet\.js'\)/.test(app), 'handler lazyLoad closet.js');
  const ns = fs.readFileSync(new URL('../../public/js/num-sheet.js', import.meta.url), 'utf8');
  for (const id of ['cl-w', 'cl-h', 'cl-d', 'cl-plinth']) assert.ok(ns.includes("'" + id + "'"), 'num-sheet: pole ' + id);
  const closetSrc = fs.readFileSync(new URL('../../public/js/closet.js', import.meta.url), 'utf8');
  assert.ok(/bindNumSheetFields/.test(closetSrc), 'dialog podpina num-sheet na telefonie');
  assert.equal(JSON.stringify(i18n.checkI18nParity()), JSON.stringify(i18n.checkI18nParity()), 'parytet i18n');
  const par = i18n.checkI18nParity();
  const missing = par && (par.missingInPl || par.missingInEn) ? (par.missingInPl.length + par.missingInEn.length) : 0;
  assert.equal(missing, 0, 'i18n PL/EN komplet: ' + JSON.stringify(par));
  for (const k of ['tpl.closet', 'tpl.closetDesc', 'closet.title', 'closet.width', 'closet.height', 'closet.depth', 'closet.build']) {
    assert.notEqual(i18n.t(k), k, 'klucz i18n istnieje: ' + k);
  }
});
