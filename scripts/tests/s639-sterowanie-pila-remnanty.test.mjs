// S639: sterowanie piłą (kolejność cięć na arkuszach, usłojenie, rzaz) + remnanty (próg 300×200, dziedziczenie materiału/usłojenia, najpierw resztki, UI).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as cut from '../../public/js/cut.js';
import * as rem from '../../public/js/remnants.js';
import * as saw from '../../public/js/cut-saw.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
function setup(els) {
  resetStorage(); resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2600, depth: 4000 });
  store.state.name = 'S639';
  if (els) store.state.elements = els;
}

test('S639-1: sterowanie piłą — kroki cięcia na arkuszach (osie, linia, rzaz, wymiary), usłojenie, DRC', () => {
  setup();
  const white = store.newPanel({ name: 'Bok', width: 500, height: 400, thickness: 18, materialId: 'm-white18' });
  const white2 = store.newPanel({ name: 'Półka', width: 450, height: 350, thickness: 18, materialId: 'm-white18' });
  const white3 = store.newPanel({ name: 'Plecy', width: 300, height: 250, thickness: 18, materialId: 'm-white18' });
  const oak = store.newPanel({ name: 'Front dąb', width: 420, height: 360, thickness: 18, materialId: 'm-oak-natural18', grain: 90 });
  store.state.elements = [white, white2, white3, oak];
  const panels = cut.collectPanels();
  assert.equal(panels.length, 4, '4 formatki w liście cięcia');
  const plan = cut.planPanels(panels, 1200, 800, 5, 10, { collectWaste: true });
  assert.ok(plan.length >= 2, '2 grupy materiałowe');
  const board = plan.find((g) => g.matId === 'm-white18').boards[0];
  assert.ok(board.cuts.length >= 4, 'cięcia trimmera + cięcia wewnętrzne: ' + board.cuts.length);
  // trimmer: 4 pierwsze kroki, kind trim, rzaz 5
  const trims = board.cuts.filter((c) => c.kind === 'trim');
  assert.equal(trims.length, 4, '4 cięcia trimmera');
  assert.deepEqual(board.cuts.slice(0, 4).map((c) => c.kind), ['trim', 'trim', 'trim', 'trim'], 'trimmer pierwszy');
  assert.deepEqual(trims.map((c) => c.edge).sort(), ['bottom', 'left', 'right', 'top']);
  assert.ok(trims.every((c) => c.kerf === 5 && c.region && c.region.w === 1200 && c.region.h === 800), 'trim: rzaz 5 i strefa arkusza');
  assert.equal(trims.find((c) => c.edge === 'right').cut, 1190, 'prawy trim = boardW - trim');
  assert.equal(trims.find((c) => c.edge === 'top').cut, 790, 'górny trim = boardH - trim');
  // cięcia wewnętrzne: struktura kwadratów podziału w dwóch osiach
  const inner = board.cuts.filter((c) => c.kind !== 'trim');
  assert.ok(inner.length >= 2, 'cięcia wewnętrzne: ' + inner.length);
  assert.ok(inner.some((c) => c.kind === 'cut') || inner.some((c) => c.kind === 'waste'), 'typy cięć');
  assert.ok(inner.every((c) => (c.axis === 'X' || c.axis === 'Y') && c.kerf === 5 && c.region && c.a && c.b), 'każde cięcie ma oś, rzaz, strefę i części a/b');
  const axes = new Set(inner.map((c) => c.axis));
  assert.ok(axes.has('X') && axes.has('Y'), 'podział w dwóch osiach (X i Y): ' + [...axes].join(','));

  // rzaz poszanowany: formatki się nie stykają (odstęp ≥ rzaz)
  const placed = board.placed;
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i], b = placed[j];
      const overlapY = a.y < b.y + b.h && a.y + a.h > b.y;
      const overlapX = a.x < b.x + b.w && a.x + a.w > b.x;
      if (overlapY) assert.ok(Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)) >= 5 - 0.01, 'odstęp w X ≥ rzaz 5: ' + a.nr + '/' + b.nr);
      if (overlapX) assert.ok(Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h)) >= 5 - 0.01, 'odstęp w Y ≥ rzaz 5: ' + a.nr + '/' + b.nr);
    }
  }

  // usłojenie: formatka dębowa (grain 90) nie jest obrócona, kąt usłojenia na arkuszu zachowany
  const oakG = plan.find((g) => g.matId === 'm-oak-natural18');
  assert.equal(oakG.grain, true, 'grupa dziedziczy informację o usłojeniu materiału');
  const oakP = oakG.boards[0].placed.find((p) => p.name === 'Front dąb');
  assert.equal(oakP.rotated, false, 'formatka z usłojeniem nieobrócona');
  assert.equal(cut.placedGrainAngle(oakP), 90, 'kąt usłojenia 90° na arkuszu');
  assert.equal(white.grain, 0);

  // plan „sterowania piłą”
  const sp = saw.sawPlan(plan, { kerf: 5, trim: 10, boardW: 1200, boardH: 800 });
  assert.equal(sp.boardCount, plan.reduce((s, g) => s + g.boards.length, 0), 'arkusz na każdy arkusz planu');
  assert.equal(sp.grainViolations, 0, 'brak naruszeń usłojenia');
  assert.equal(sp.grainOk, true);
  assert.equal(sp.stepCount, plan.reduce((s, g) => s + g.boards.reduce((s2, b) => s2 + b.cuts.length, 0), 0), 'liczba kroków = liczba cięć');
  sp.boards.forEach((b) => {
    assert.ok(b.bw === 1200 && b.bh === 800, 'wymiary arkusza w planie piły: ' + b.bw + '×' + b.bh);
    assert.ok(/1200×800/.test(b.head) && /rzaz 5 mm/.test(b.head), 'nagłówek arkusza: ' + b.head);
    assert.equal(b.steps.length, b.boardIndex ? b.steps.length : 0);
    b.steps.forEach((s, i) => {
      assert.equal(s.n, i + 1, 'kroki ponumerowane ' + s.n);
      assert.equal(s.kerf, 5, 'rzaz w kroku');
      assert.ok(s.text && s.text.length > 10, 'czytelny opis kroku: ' + s.text);
      assert.ok(['trim', 'cut', 'waste'].indexOf(s.kind) >= 0);
      assert.ok(['X', 'Y'].indexOf(s.axis) >= 0);
    });
    const firstInternal = b.steps.find((s) => s.kind !== 'trim');
    assert.ok(firstInternal, 'arkusz ma cięcie wewnętrzne');
    assert.ok(/Krok \d+: cięcie (wzdłużne|poprzeczne)/.test(firstInternal.text), 'opis kierunku po polsku: ' + firstInternal.text);
  });
  const txt = saw.sawPlanText(plan, { kerf: 5, trim: 10, boardW: 1200, boardH: 800 });
  assert.ok(/Arkusz 1:/.test(txt) && /rzaz 5 mm/.test(txt), 'tekst planu: nagłówek');
  assert.ok(/Krok 1: dociąć lewą krawędź na 10 mm/.test(txt), 'tekst planu: krok trimmera: ' + txt.split('\n').slice(0, 6).join(' | '));
  assert.ok(/słój: tak \(wzdłuż\)/.test(txt), 'tekst planu: informacja o usłojeniu dębu');
  assert.ok(/usłojenie: zachowane/.test(txt), 'tekst planu: weryfikacja usłojenia');
  const html = saw.sawPlanHTML(plan, { kerf: 5, trim: 10, boardW: 1200, boardH: 800 });
  assert.ok(html.includes('<ol class="sawsteps">') && html.includes('<li data-kind="trim">') && html.includes('<li data-kind="waste">'), 'HTML listy kroków');
  const csv = saw.sawPlanCSV(plan, { kerf: 5, trim: 10, boardW: 1200, boardH: 800 });
  assert.ok(csv.split('\n')[0] === 'Arkusz;Material;Grubosc;Krok;Typ;Kierunek;Linia;Rzaz;Opis', 'nagłówek CSV piły');
  assert.ok(csv.split('\n').length >= 5, 'CSV ma wiersze kroków');

  // weryfikacja usłojenia: sztuczny obrót formatki z usłojeniem → naruszenie (i wybaczone przy ignoreGrain)
  const badPlan = [{ mat: 'Fine Oak', matId: 'm-oak-natural18', t: 18, grain: true, bw: 1000, bh: 600, boards: [{ placed: [{ nr: 'P1', name: 'X', w: 400, h: 600, rotated: true, rotatable: false, grain: 90, grainDir: 90 }], cuts: [] }] }];
  const bad = saw.sawPlan(badPlan, { kerf: 5, boardW: 1000, boardH: 600 });
  assert.equal(bad.grainViolations, 1, 'wykryto obrót wbrew usłojeniu');
  assert.equal(bad.grainOk, false);
  const badIgnored = saw.sawPlan(badPlan, { kerf: 5, ignoreGrain: true, boardW: 1000, boardH: 600 });
  assert.equal(badIgnored.grainOk, true, 'ignoreGrain pomija kontrolę usłojenia');
  assert.equal(saw.sawPlan([], { kerf: 5 }).boardCount, 0);
  assert.ok(/Brak arkuszy/.test(saw.sawPlanText([], { kerf: 5 })));
});

test('S639-2: remnanty — próg 300×200 mm, dziedziczenie materiału i usłojenia', () => {
  assert.deepEqual(rem.remnantMin(), { minW: 300, minH: 200 }, 'domyślny próg 300×200');
  assert.deepEqual(rem.remnantMin({ min: 200 }), { minW: 200, minH: 200 }, 'próg przez min');
  const ok = (w, h, m) => rem.remnantFitsMin(w, h, m);
  assert.equal(ok(300, 200), true, '300×200 mieści się');
  assert.equal(ok(200, 300), true, '300×200 obrócone też');
  assert.equal(ok(700, 250), true);
  assert.equal(ok(250, 250), false, '250×250 za wąskie (<300)');
  assert.equal(ok(150, 300), false, '150×300 za małe');
  assert.equal(ok(400, 199), false, '199 < 200');
  const norm = rem.normalizeRemnants([{ matId: 'm', t: 18, w: 250, h: 250 }, { matId: 'm', t: 18, w: 300, h: 200 }, { matId: 'm', t: 18, w: 200, h: 400 }, { matId: 'm', t: 18, w: 90, h: 600 }]);
  assert.deepEqual(norm.map((r) => [r.w, r.h]), [[300, 200], [200, 400]], 'filtrowanie wg progu 300×200');
  assert.equal(rem.normalizeRemnants([{ matId: 'm', t: 18, w: 200, h: 200 }], { min: 200 }).length, 1, 'zgodność: min 200 przepuszcza 200×200');

  // Odpadki z planu: materiał i usłojenie dziedziczone z arkusza
  setup();
  store.state.elements = [
    store.newPanel({ name: 'Biała', width: 600, height: 400, thickness: 18, materialId: 'm-white18' }),
    store.newPanel({ name: 'Dąb', width: 500, height: 350, thickness: 18, materialId: 'm-oak-natural18', grain: 90 })
  ];
  const auto = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true });
  const found = rem.collectRemnants(auto.plan);
  assert.ok(found.length >= 2, 'odpadki ≥ 300×200 z rozkroju: ' + found.length);
  for (const r of found) {
    assert.ok(rem.remnantFitsMin(r.w, r.h), 'resztka spełnia próg 300×200: ' + r.w + '×' + r.h);
    assert.ok(r.t === 18 && r.mat && r.qty >= 1);
  }
  const oakRem = found.filter((r) => r.matId === 'm-oak-natural18');
  const whiteRem = found.filter((r) => r.matId === 'm-white18');
  assert.ok(oakRem.length >= 1 && oakRem.every((r) => r.grain === true), 'resztka dębu dziedziczy usłojenie (grain:true)');
  assert.ok(whiteRem.length >= 1 && whiteRem.every((r) => !r.grain), 'resztka białej bez usłojenia');
  assert.ok(oakRem.every((r) => r.mat === 'Fine Oak' && r.t === 18), 'materiał i grubość z arkusza');

  // filtr progowy na sztucznym planie (deterministyczny)
  const fake = [{ mat: 'Biała', matId: 'm-white18', t: 18, grain: false, boards: [{ waste: [{ w: 700, h: 250 }, { w: 250, h: 250 }, { w: 200, h: 400 }, { w: 90, h: 600 }, { w: 399, h: 199 }] }] }];
  const f1 = rem.collectRemnants(fake);
  assert.deepEqual(f1.map((r) => r.w + 'x' + r.h).sort(), ['200x400', '700x250'], 'domyślny próg 300×200');
  const f2 = rem.collectRemnants(fake, { min: 200 });
  assert.ok(f2.some((r) => r.w === 250 && r.h === 250), 'min 200 przepuszcza 250×250');
  assert.ok(!f2.some((r) => r.w === 399 && r.h === 199), '399×199 nadal odrzucone (199 < 200)');

  // zapis/odczyt zachowuje grain
  const saved = rem.saveRemnants(found);
  const loaded = rem.loadRemnants();
  const loadedOak = loaded.filter((r) => r.matId === 'm-oak-natural18');
  assert.ok(loadedOak.length >= 1 && loadedOak.every((r) => r.grain === true), 'grain zapisany w magazynie');
  assert.equal(saved.length, loaded.length);
  // aktualizacja magazynu z progiem 300×200 dodaje nowe odpadki i zachowuje grain
  const upd = rem.updateInventoryFromPlan([], auto.plan, [], { minW: 300, minH: 200 });
  assert.ok(upd.inventory.some((r) => r.matId === 'm-oak-natural18' && r.grain === true), 'updateInventoryFromPlan: grain');
});

test('S639-3: najpierw resztki, potem pełne arkusze — oszczędność arkuszy, usłojenie blokuje obrót', () => {
  setup();
  store.state.elements = [store.newPanel({ name: 'Duża', width: 600, height: 400, thickness: 18, materialId: 'm-white18' })];
  const auto = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true });
  const inv = rem.saveRemnants(rem.collectRemnants(auto.plan));
  assert.ok(inv.length >= 1);

  // Nowa formatka 300×300 z tego samego materiału mieści się w resztce → 0 arkuszy
  store.state.elements = [store.newPanel({ name: 'Nowa półka', width: 300, height: 300, thickness: 18, materialId: 'm-white18' })];
  const withRem = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true, remnants: inv });
  assert.equal(withRem.sheets, 0, 'z resztką 0 arkuszy');
  assert.ok(withRem.remnantGroups >= 1 && withRem.remnantUse.length >= 1, 'użyto resztki w pierwszej kolejności');
  assert.ok(withRem.savedSheets >= 1 && withRem.savedSheets === withRem.baselineSheets, 'oszczędność arkuszy: ' + withRem.savedSheets + ' (baseline ' + withRem.baselineSheets + ')');
  const rg = withRem.plan.find((g) => g.remnant);
  assert.ok(rg.boards[0].placed[0].name === 'Nowa półka' && rg.bw <= 900 && rg.bh <= 2070);

  // Usłojenie: resztka dębu 500×300 (grain:true) — formatka dębowa 350×450 (grain 0, rotatable:false) NIE mieści się bez obrotu
  const oakPanel = store.newPanel({ name: 'Front dąb', width: 300, height: 450, thickness: 18, materialId: 'm-oak-natural18', grain: 0 });
  const oakRem = [{ matId: 'm-oak-natural18', mat: 'Fine Oak', t: 18, w: 500, h: 310, qty: 1, grain: true }];
  store.state.elements = [oakPanel];
  const pOak = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true, remnants: oakRem });
  assert.equal(pOak.remnantGroups, 0, 'formatka z usłojeniem nie obraca się, nie mieści się w 500×310');
  assert.ok(pOak.sheets > 0, 'idzie na pełny arkusz');

  // Ten sam układ bez usłojenia (płyta jednolita, rotatable) — mieści się obrócona w 500×300
  const plainPanel = store.newPanel({ name: 'Front biały', width: 300, height: 450, thickness: 18, materialId: 'm-white18' });
  const plainRem = [{ matId: 'm-white18', mat: 'Biała', t: 18, w: 500, h: 310, qty: 1 }];
  store.state.elements = [plainPanel];
  const pPlain = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true, remnants: plainRem });
  assert.equal(pPlain.remnantGroups, 1, 'płyta jednolita mieści się obrócona w resztce 500×310');
  assert.equal(pPlain.sheets, 0, '0 arkuszy z resztki');
  const placedPlain = pPlain.plan.find((g) => g.remnant).boards[0].placed[0];
  assert.equal(placedPlain.rotated, true, 'formatka obrócona w resztce');
  assert.equal(placedPlain.w, 450, 'po obrocie szerokość 450 mieści się w 500');
  assert.equal(placedPlain.h, 300);

  // Plan piły dla rozkroju z resztką: resztka dziedziczy usłojenie w grupie
  store.state.elements = [store.newPanel({ name: 'Płyta dąb', width: 400, height: 300, thickness: 18, materialId: 'm-oak-natural18', grain: 0 })];
  const oakRem2 = [{ matId: 'm-oak-natural18', mat: 'Fine Oak', t: 18, w: 600, h: 400, qty: 1, grain: true }];
  const pOak2 = cut.computeCutPlanAuto(cut.DEFAULT_KERF, null, undefined, { collectWaste: true, remnants: oakRem2 });
  assert.equal(pOak2.sheets, 0, 'dębowa formatka mieści się w resztce 600×400');
  const grpOak = pOak2.plan.find((g) => g.remnant);
  assert.equal(grpOak.grain, true, 'grupa resztki dziedziczy usłojenie');
  const spOak = saw.sawPlan(pOak2.plan, { kerf: 5, boardW: 600, boardH: 400 });
  assert.ok(spOak.boardCount === 1 && spOak.boards[0].remnant === true && spOak.boards[0].grain === true, 'sterowanie piłą widzi resztkę i usłojenie');
  assert.ok(/resztka/.test(spOak.boards[0].head), 'nagłówek oznacza resztkę');
  assert.equal(spOak.grainOk, true, 'usłojenie zachowane');
});

test('S639: UI (tryb piły, ręczne dodawanie resztek) i i18n PL/EN', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['cut.saw.mode', 'cut.saw.title', 'cut.saw.head', 'cut.saw.rip', 'cut.saw.cross', 'cut.saw.trimStep', 'cut.saw.cutStep', 'cut.saw.wasteStep', 'cut.saw.check', 'cut.saw.grainOk', 'cut.saw.grainBad', 'cut.saw.remnant', 'cut.saw.long', 'cut.saw.noSteps', 'cut.saw.none', 'cut.saw.txt', 'cut.saw.csv',
    'cut.remnants.addTitle', 'cut.remnants.mat', 'cut.remnants.t', 'cut.remnants.w', 'cut.remnants.h', 'cut.remnants.addBtn', 'cut.remnants.addInvalid', 'cut.remnants.grain']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
  assert.ok(/300×200/.test(i18n.tIn('cut.remnants.empty', 'pl')) && /300×200/.test(i18n.tIn('cut.remnants.empty', 'en')), 'komunikat o progu 300×200');

  const html = read('public/cut.html');
  for (const id of ['sawMode', 'sawtxt', 'sawcsv', 'rem-mat', 'rem-t', 'rem-w', 'rem-h', 'rem-add-btn', 'rem-add-msg']) assert.ok(html.includes('id="' + id + '"'), 'element UI: ' + id);
  assert.ok(html.includes('data-i18n="cut.saw.mode"') && html.includes('data-i18n="cut.remnants.addBtn"') && html.includes('data-i18n="cut.remnants.addTitle"'));
  assert.ok(html.includes('.sawsteps') && html.includes('.rem-add'), 'style listy kroków i formularza resztek');

  const js = read('public/js/cut-standalone.js');
  assert.ok(js.includes("from './cut-saw.js'") && js.includes('sawPlanHTML') && js.includes('sawPlanText') && js.includes('sawPlanCSV'), 'integracja trybu piły');
  assert.ok(js.includes('sawMode') && js.includes('cut.saw.title'), 'przełącznik trybu piły');
  assert.ok(js.includes('addManualRemnant') && js.includes('fillRemnantMats') && js.includes('rem-add-btn'), 'ręczne dodawanie resztek');
  assert.ok(js.includes('REMNANT_MIN_W') && js.includes('REMNANT_MIN_H') && js.includes('remnantMin'), 'próg resztek 300×200 w UI');
  assert.ok(js.includes('updateInventoryFromPlan(remnantInv, plan, planAdded, remnantMin)'), 'aktualizacja magazynu z progiem');
  assert.ok(js.includes('r.grain') && js.includes('cut.remnants.grain'), 'oznaczenie usłojenia resztki w liście');
  assert.ok(js.includes('saw: sawPlan('), 'stan __cutState z planem piły');
  const sawSrc = read('public/js/cut-saw.js');
  assert.ok(sawSrc.includes('sawStepsForBoard') && sawSrc.includes('grainViolations') && sawSrc.includes('sawPlanText') && sawSrc.includes('sawPlanHTML'));
  const cutSrc = read('public/js/cut.js');
  assert.ok(cutSrc.includes("kind: 'trim'") && cutSrc.includes("kind: 'cut'") && cutSrc.includes("kind: 'waste'") && cutSrc.includes('aItems'), 'metadane kroków w cut.js');
});
