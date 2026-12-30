// S652: jeden kreator „Szafa…” (doorMode: otwierane | przesuwne) zamiast osobnych wpisów; szablon „szafa przesuwna” = alias
// tego samego kreatora z doorMode sliding; wspólny plan/podgląd/BOM/rozkrój/DRC/wycena; i18n PL/EN.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as drc from '../../public/js/drc.js';
import * as quote from '../../public/js/quote.js';
import { planCloset, addCloset, buildCloset, closetPreview, normalizeClosetInput, CLOSET_DEFAULTS, SLIDING_PRESET } from '../../public/js/closet.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const CLOSET = read('public/js/closet.js');
const TEMPLATES_JS = read('public/js/templates.js');
const dErrors = () => drc.runDRC().filter((x) => x.kind === 'error');
function setup() {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 3500 });
  store.state.name = 'S652';
}

test('S652 (1): jeden wpis kreatora „Szafa…” (Kreatory + hub Dodaj), duplikaty schowane w legacy-triggers, i18n PL/EN', () => {
  const creators = HTML.slice(HTML.indexOf('id="tpl-creators"'), HTML.indexOf('id="templates-grid"'));
  assert.ok(/id="btn-closet"[^>]*data-tpl-closet/.test(creators), 'kafelek Szafa… w Kreatorach');
  assert.equal((creators.match(/id="btn-closet"/g) || []).length, 1, 'jeden wpis kreatora szafy');
  assert.ok(creators.includes('data-i18n="tpl.closet"') && creators.includes('data-i18n="tpl.closetDesc"'), 'etykiety kreatora');
  assert.ok(creators.includes('id="btn-wardrobe-2d"') && creators.includes('id="btn-wardrobe-wizard"'), 'S666: kreatory wnętrz (#btn-wardrobe-2d, #btn-wardrobe-wizard) widoczne w Kreatorach obok Szafa…');
  const legacy = HTML.slice(HTML.indexOf('id="legacy-triggers"'), HTML.indexOf('<div id="layout">'));
  assert.ok(!legacy.includes('id="btn-wardrobe-2d"') && !legacy.includes('id="btn-wardrobe-wizard"'), 'S666: karty kreatorów wnętrz przeniesione z legacy-triggers do Kreatorów');
  assert.ok(APP.includes('initWardrobeWizard()'), 'inicjalizacja starego wizarda bez błędu (id nadal w DOM)');
  // hub Dodaj — ten sam wpis Szafa… (kafelek ah-closet → btn-closet)
  const hubSlice = HTML.slice(HTML.indexOf('id="ah-closet"') - 80, HTML.indexOf('id="ah-closet"') + 420);
  assert.ok(/id="ah-closet"[^>]*data-ah-target="btn-closet"/.test(hubSlice), 'kafelek huba → btn-closet');
  assert.ok(hubSlice.includes('data-i18n="tpl.closet"') && hubSlice.includes('data-i18n="ah.closetSub"'), 'hub z etykietą Szafa…');
  // dialog: przełącznik rodzaju drzwi + ukrywane pola zależne od rodzaju
  for (const id of ['cl-door-mode', 'cl-slide-leaves-field', 'cl-doors-field']) assert.ok(HTML.includes('id="' + id + '"'), 'dialog: #' + id);
  assert.ok(HTML.includes('value="hinge"') && HTML.includes('value="sliding"'), 'opcje otwierane/przesuwne');
  assert.ok(CLOSET.includes("const forcedNew = !!(preset && typeof preset === 'object' && Object.keys(preset).length);"), 'preset otwiera nową szafę (bez edycji zaznaczonej)');
  assert.ok(CLOSET.includes("df.classList.toggle('hidden', sliding);") && CLOSET.includes("lf.classList.toggle('hidden', !sliding);"), 'pola drzwi zależne od doorMode');
  assert.ok(CLOSET.includes("doors: dm === 'sliding' ? '1' : $('cl-doors').value"), 'przy przesuwnych skrzydła zawsze włączone');
  // i18n PL/EN
  i18n.setLang('pl');
  assert.equal(i18n.t('tpl.closet'), 'Szafa');
  assert.equal(i18n.t('tpl.closetDesc'), 'Wnęka, wnętrze, drzwi');
  assert.equal(i18n.t('ah.closetSub'), 'Wnęka, wnętrze, drzwi');
  assert.equal(i18n.t('closet.title'), 'Szafa');
  assert.ok(/otwierane lub przesuwne/.test(i18n.t('closet.hint')));
  assert.equal(i18n.t('closet.doors'), 'Drzwi');
  assert.equal(i18n.t('closet.group'), 'Szafa');
  assert.equal(i18n.t('closet.undo'), 'Dodaj szafę');
  assert.equal(i18n.t('closet.undoEdit'), 'Edycja szafy');
  i18n.setLang('en');
  assert.equal(i18n.t('tpl.closet'), 'Wardrobe');
  assert.equal(i18n.t('tpl.closetDesc'), 'Niche, interior, doors');
  assert.equal(i18n.t('closet.title'), 'Wardrobe');
  assert.equal(i18n.t('closet.doors'), 'Doors');
  assert.equal(i18n.t('closet.group'), 'Wardrobe');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  for (const k of ['closet.doorMode', 'closet.doorHinge', 'closet.doorSliding', 'tpl.closet', 'ah.closetSub']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
});

test('S652 (2): szablon „szafa przesuwna” = alias kreatora (doorMode sliding) — routing w Szablonach, szablon nadal działa', () => {
  setup();
  assert.ok(APP.includes("if (t.kind === 'szafa-przesuwna') { openClosetPreset({ doorMode: 'sliding', slideLeaves: 2, width: 2000, height: 2200, depth: 620 }); return; }"), 'kafelek „Szafa przesuwna” otwiera kreator z presetem sliding');
  assert.ok(APP.includes('const openClosetPreset = async (preset) => {'), 'wspólne otwarcie kreatora z presetem');
  assert.ok(APP.includes('cl.openClosetDialog({ afterStateChange: () => afterStateChange(), setSelected: (id) => scene.setSelected(id), frameElements: (ids) => scene.frameElements(ids), afterBuild: () => buildNext.show() }, preset || null);'), 'preset przekazany do openClosetDialog');
  assert.equal((APP.match(/lazyLoad\('\.\/js\/closet\.js'\)/g) || []).length >= 2, true, 'ten sam moduł closet.js dla obu wejść');
  assert.ok(HTML.includes('id="btn-closet"') && HTML.includes('data-tpl-closet'), 'kreator Szafa… w Szablonach');
  assert.equal(SLIDING_PRESET.doorMode, 'sliding');
  assert.equal(SLIDING_PRESET.width, 2000);
  // alias szablonu: nadal jest w rejestrze (dema/rooms/komendy korzystają), buduje drzwi przesuwne
  const tpl = templates.getTemplate('szafa-przesuwna');
  assert.ok(tpl, 'getTemplate("szafa-przesuwna") istnieje');
  const els = templates.generateFor('szafa-przesuwna', Object.assign({}, tpl.defaults, { width: 2000, height: 2200, depth: 620, doors: 2 }));
  const slDoors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
  assert.ok(slDoors.length >= 2, 'szablon szafa-przesuwna buduje skrzydła przesuwne: ' + slDoors.length);
  assert.ok(TEMPLATES_JS.includes('tplSzafaPrzesuwna'), 'szablon zostaje w TEMPLATES (alias dla dem/komend)');
});

test('S652 (3): wspólny plan/podgląd/BOM/rozkrój/DRC/wycena — ta sama szafa z drzwiami otwieranymi i przesuwnymi różni się tylko drzwiami', () => {
  const dims = { width: 2000, height: 2200, depth: 620, drawers: 2, cargo: 2 };
  setup();
  const h = addCloset(Object.assign({}, dims, { doorMode: 'hinge' }), { atX: 0, atZ: 0 });
  const hGroups = store.state.groups.length;
  const hBom = bom.computeBOM();
  const hCut = cut.collectPanels().length;
  const hQ = quote.computeQuote(null, { labor: false });
  const hErr = dErrors().length;
  const hPrev = closetPreview(Object.assign({}, CLOSET_DEFAULTS, dims, { doorMode: 'hinge' }));
  const hPlan = planCloset(Object.assign({}, dims, { doorMode: 'hinge' }));

  setup();
  const s = addCloset(Object.assign({}, dims, { doorMode: 'sliding', slideLeaves: 2 }), { atX: 0, atZ: 0 });
  const sBom = bom.computeBOM();
  const sCut = cut.collectPanels().length;
  const sQ = quote.computeQuote(null, { labor: false });
  const sErr = dErrors().length;
  const sPrev = closetPreview(Object.assign({}, CLOSET_DEFAULTS, dims, { doorMode: 'sliding', slideLeaves: 2 }));
  const sPlan = planCloset(Object.assign({}, dims, { doorMode: 'sliding', slideLeaves: 2 }));

  // wspólna grupa „Szafa” (kind closet) z parametrami (doorMode) — ten sam kreator i edycja
  assert.equal(store.state.groups.length, hGroups, 'ta sama liczba grup (1 szafa)');
  const grp = store.state.groups[0];
  assert.equal(grp.kind, 'closet');
  assert.equal(grp.name, 'Szafa');
  assert.equal(grp.closetParams.doorMode, 'sliding');
  assert.equal(s.replaced, false);
  // wnętrze/plan identyczne: sekcje, rodzaje, drążki, półki, szuflady, szerokości
  assert.equal(s.summary.sections, h.summary.sections);
  assert.deepEqual(s.summary.kinds, h.summary.kinds, 'te same sekcje wnętrza');
  assert.equal(s.summary.rods, h.summary.rods);
  assert.equal(s.summary.shelves, h.summary.shelves);
  assert.equal(s.summary.drawers, h.summary.drawers);
  assert.equal(s.summary.width, h.summary.width);
  assert.equal(s.summary.height, h.summary.height);
  assert.equal(sPlan.sectionCount, hPlan.sectionCount);
  assert.deepEqual(sPlan.sections.map((x) => x.modules.map((m) => m.type)), hPlan.sections.map((x) => x.modules.map((m) => m.type)), 'moduły wnętrza bez zmian');
  // różnica tylko w drzwiach
  const hDoors = h.elements.filter((e) => e.type === 'door');
  const sDoors = s.elements.filter((e) => e.type === 'door');
  assert.ok(hDoors.length > 0 && hDoors.every((d) => d.doorType !== 'sliding'), 'otwierane: zwykłe drzwi');
  assert.ok(sDoors.length > 0 && sDoors.every((d) => d.doorType === 'sliding'), 'przesuwne: skrzydła sliding');
  assert.equal(s.summary.sliding.leaves, sDoors.length, 'liczba skrzydeł = plan');
  assert.equal(hPrev.sliding, '', 'podgląd otwieranych bez sekcji sliding');
  assert.ok(sPrev.sliding && sPrev.sliding.length > 0, 'podgląd przesuwnych pokazuje skrzydła/szynę');
  // wspólny BOM / rozkrój / wycena / DRC 0 dla obu
  assert.ok(hBom.rows.length > 0 && sBom.rows.length > 0, 'BOM dla obu');
  assert.ok(Array.isArray(sBom.sliding) && sBom.sliding.length >= 1, 'BOM przesuwnych: system prowadnic policzony');
  assert.equal(sBom.sliding.reduce((a, x) => a + (x[1] || 0), 0), sDoors.length, 'BOM: liczba skrzydeł = liczba drzwi sliding');
  assert.equal((hBom.sliding || []).length, 0, 'BOM otwieranych: bez systemu przesuwnego');
  assert.equal(hCut, hBom.rows.filter((r) => r.elType === 'panel' || r.elType === 'door' || r.elType === 'drawer').length, 'rozkrój = BOM (otwierane)');
  assert.equal(sCut, sBom.rows.filter((r) => r.elType === 'panel' || r.elType === 'door' || r.elType === 'drawer').length, 'rozkrój = BOM (przesuwne)');
  assert.ok(hQ.totals.direct > 0 && sQ.totals.direct > 0, 'wycena > 0 dla obu');
  assert.equal(hErr, 0, 'DRC 0 błędów (otwierane)');
  assert.equal(sErr, 0, 'DRC 0 błędów (przesuwne): ' + dErrors().slice(0, 2).map((e) => e.text || e.code).join(' | '));
  // ten sam buildCloset (wspólny generator) — bez osobnego silnika
  const bH = buildCloset(normalizeClosetInput(Object.assign({}, dims, { doorMode: 'hinge' })));
  const bS = buildCloset(normalizeClosetInput(Object.assign({}, dims, { doorMode: 'sliding' })));
  assert.equal(bH.plan.cfg.type, 'skrzydlowa');
  assert.equal(bS.plan.cfg.type, 'przesuwna');
  assert.equal(bS.plan.cfg.cabinetKind, bH.plan.cfg.cabinetKind, 'ta sama kategoria mebla (garderoba)');
  assert.ok(bS.doors.every((d) => d.doorType === 'sliding') && bH.doors.every((d) => d.doorType !== 'sliding'));
  // normalizacja: sliding wymusza skrzydła, domyślny preset
  assert.equal(normalizeClosetInput({ doorMode: 'sliding' }).doorMode, 'sliding');
  assert.equal(normalizeClosetInput({ doorMode: 'sliding', slideLeaves: 3 }).slideLeaves, 3);
});
