import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as cut from '../../public/js/cut.js';

function overlaps(a, b) {
  return a.x < b.x + b.w - 1e-6 && a.x + a.w > b.x + 1e-6 && a.y < b.y + b.h - 1e-6 && a.y + a.h > b.y + 1e-6;
}

function checkBoards(boards, boardW, boardH, kerf, trim, expectedCount) {
  let placedCount = 0;
  for (const b of boards) {
    const margin = trim > 0 ? trim + kerf / 2 : 0;
    for (const p of b.placed) {
      placedCount++;
      assert.ok(p.x >= margin - 0.01, 'x w marginesie: ' + p.x + ' < ' + margin);
      assert.ok(p.y >= margin - 0.01, 'y w marginesie: ' + p.y + ' < ' + margin);
      assert.ok(p.x + p.w <= boardW - margin + 0.01, 'prawa krawedz poza arkuszem');
      assert.ok(p.y + p.h <= boardH - margin + 0.01, 'gorna krawedz poza arkuszem');
    }
    for (let i = 0; i < b.placed.length; i++) {
      for (let j = i + 1; j < b.placed.length; j++) {
        const a = b.placed[i], c = b.placed[j];
        assert.equal(overlaps(a, c), false, 'nakladanie: ' + a.nr + ' i ' + c.nr);
        const yOverlap = a.y < c.y + c.h - 1e-6 && a.y + a.h > c.y + 1e-6;
        const xOverlap = a.x < c.x + c.w - 1e-6 && a.x + a.w > c.x + 1e-6;
        if (yOverlap) {
          const gap = Math.max(c.x - (a.x + a.w), a.x - (c.x + c.w));
          assert.ok(gap >= kerf - 0.01, 'za maly rzaz po X: ' + gap + ' < ' + kerf);
        }
        if (xOverlap) {
          const gap = Math.max(c.y - (a.y + a.h), a.y - (c.y + c.h));
          assert.ok(gap >= kerf - 0.01, 'za maly rzaz po Y: ' + gap + ' < ' + kerf);
        }
      }
    }
  }
  if (expectedCount != null) assert.equal(placedCount, expectedCount, 'liczba ustawionych formatek');
  return placedCount;
}

function makeItems(n) {
  let seed = 20261219;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const items = [];
  for (let i = 0; i < n; i++) {
    const w = Math.round(100 + rnd() * 700);
    const h = Math.round(80 + rnd() * 430);
    items.push({ nr: 'P' + (i + 1), name: 'P' + (i + 1), w, h, t: 18, mat: 'Biala', matId: 'm-white18', rotatable: i % 3 !== 0 });
  }
  return items;
}

test('cut: packItems bez nakladania i z zachowaniem liczby formatek', () => {
  const items = makeItems(40);
  const boards = cut.packItems(items, 2800, 2070, 5, 0, true);
  assert.ok(boards.length > 0);
  const n = checkBoards(boards, 2800, 2070, 5, 0, items.length);
  assert.equal(n, items.length);
});

test('cut: kerf wliczany w ciecia (2 x 1398 mm nie mieszcza sie na 2800 mm, 2 x 1395 mm tak)', () => {
  const a = cut.packItems([{ nr: 'A', w: 1398, h: 995, rotatable: false }, { nr: 'B', w: 1398, h: 995, rotatable: false }], 2800, 1000, 5, 0, false);
  assert.equal(a.length, 2);
  checkBoards(a, 2800, 1000, 5, 0, 2);
  const b = cut.packItems([{ nr: 'A', w: 1395, h: 995, rotatable: false }, { nr: 'B', w: 1395, h: 995, rotatable: false }], 2800, 1000, 5, 0, false);
  assert.equal(b.length, 1);
  checkBoards(b, 2800, 1000, 5, 0, 2);
});

test('cut: rotatable - formatka 2000x100 mieści sie obrocona tylko gdy allowRot', () => {
  const items = [{ nr: 'A', w: 2000, h: 100, rotatable: true }];
  const rot = cut.packItems(items, 1000, 2100, 5, 0, true);
  assert.equal(rot.length, 1);
  assert.equal(rot[0].placed[0].rotated, true);
  assert.equal(rot[0].placed[0].w, 100);
  assert.equal(rot[0].placed[0].h, 2000);
  const noRot = cut.packItems(items, 1000, 2100, 5, 0, false);
  assert.equal(noRot.length, 0);
  const notRotatable = cut.packItems([{ nr: 'A', w: 2000, h: 100, rotatable: false }], 1000, 2100, 5, 0, true);
  assert.equal(notRotatable.length, 0);
});

test('cut: trim - margines i 4 ciecia formatujace', () => {
  const tooBig = cut.packItems([{ nr: 'A', w: 960, h: 500, rotatable: false }], 1000, 1000, 5, 20, false);
  assert.equal(tooBig.length, 0);
  const boards = cut.packItems([{ nr: 'A', w: 950, h: 500, rotatable: false }], 1000, 1000, 5, 20, false);
  assert.equal(boards.length, 1);
  checkBoards(boards, 1000, 1000, 5, 20, 1);
  const trimCuts = boards[0].cuts.filter((c) => /przytnij/.test(c.desc || ''));
  assert.ok(trimCuts.length >= 4, 'oczekiwano 4 cieci formatujacych, jest ' + trimCuts.length);
  assert.ok(boards[0].placed[0].x >= 22.5 - 0.01);
});

test('cut: gorszy przypadek 200 formatek - wszystkie umieszczone, bez nakladania', () => {
  const items = makeItems(200);
  const t0 = Date.now();
  const boards = cut.packItems(items, 2800, 2070, 5, 0, true);
  const dt = Date.now() - t0;
  assert.ok(boards.length > 0);
  const n = checkBoards(boards, 2800, 2070, 5, 0, items.length);
  assert.equal(n, 200);
  assert.ok(dt < 10000, 'pakowanie 200 formatek trwalo zbyt dlugo: ' + dt + ' ms');
});

test('cut: placedGrainAngle — kierunek usłojenia z obrotem', () => {
  assert.equal(cut.placedGrainAngle({ rotatable: true, grain: 0, rotated: false }), null); // płyta jednolita
  assert.equal(cut.placedGrainAngle({ rotatable: false, grain: 0, rotated: false }), 0);
  assert.equal(cut.placedGrainAngle({ rotatable: false, grain: 90, rotated: false }), 90);
  assert.equal(cut.placedGrainAngle({ rotatable: false, grain: 0, rotated: true }), 90);
  assert.equal(cut.placedGrainAngle({ rotatable: false, grain: 90, rotated: true }), 0);
});

test('cut: cutDXF rysuje groty usłojenia na warstwie GRAIN', () => {
  // wstrzykujemy sztuczny plan z płytą drewnopodobną
  const fakePlan = [{ mat: 'Dąb', matId: 'm-sonoma18', t: 18, boards: [{ placed: [{ nr: 'P1', name: 'X', w: 500, h: 300, x: 0, y: 0, rotatable: false, grain: 0, rotated: false }], cuts: [] }], count: 1, usedArea: 0, totalArea: 1, trim: 0 }];
  const dxf = cut.cutDXF(fakePlan, 2800, 2070);
  assert.ok(dxf.includes('GRAIN'), 'brak warstwy GRAIN');
  assert.ok(dxf.includes('0\nLINE\n8\nGRAIN'), 'brak linii grotu usłojenia');
  // płyta jednolita (rotatable) — bez grotu
  const noGrain = cut.cutDXF([{ mat: 'Biała', matId: 'm-white18', t: 18, boards: [{ placed: [{ nr: 'P1', name: 'X', w: 500, h: 300, x: 0, y: 0, rotatable: true, grain: 0, rotated: false }], cuts: [] }], count: 1, usedArea: 0, totalArea: 1, trim: 0 }], 2800, 2070);
  assert.equal(noGrain.includes('GRAIN'), false);
});

test('cut: szuflada — usłojenie frontu wg frontGrain (0/90), korpus bez usłojenia', () => {
  const prev = store.state;
  try {
    store.setState(store.emptyState('t'));
    const mk = (name, over) => Object.assign(store.newDrawer({ name, width: 500, height: 150, depth: 450, dimsV: 2, materialId: 'm-sonoma18' }), over || {});
    const d90 = mk('Szuflada A', { frontGrain: 90 });
    const dOld = mk('Szuflada B'); // stary projekt bez frontGrain
    const dPlain = mk('Szuflada C', { frontGrain: 90, materialId: 'm-white18' });
    const dNo = mk('Szuflada D', { frontGrain: 45 }); // niepoprawna wartość -> 0
    store.state.elements = [d90, dOld, dPlain, dNo];
    const panels = cut.collectPanels();
    const findP = (name, suffix) => panels.find((p) => p.name === name + ' — ' + suffix);
    const f90 = findP('Szuflada A', 'front');
    assert.ok(f90, 'brak frontu A');
    assert.equal(f90.grain, 90);
    assert.equal(f90.rotatable, false);
    assert.equal(findP('Szuflada A', 'bok').grain, 0);
    assert.equal(findP('Szuflada A', 'dno').grain, 0);
    assert.equal(findP('Szuflada B', 'front').grain, 0);
    assert.equal(findP('Szuflada C', 'front').grain, 0);
    assert.equal(findP('Szuflada C', 'front').rotatable, true);
    assert.equal(findP('Szuflada D', 'front').grain, 0);
    // stara szuflada (bez dimsV: 2) — pojedyncza formatka frontu też z frontGrain
    store.state.elements = [mk('Szuflada E', { dimsV: undefined, frontGrain: 90 })];
    const legacy = cut.collectPanels().find((p) => p.name === 'Szuflada E');
    assert.ok(legacy);
    assert.equal(legacy.grain, 90);
    assert.equal(legacy.rotatable, false);
  } finally {
    store.setState(prev);
  }
});

test('cut: placedGrainAngle — szuflada z frontGrain 90 daje groty pionowe', () => {
  // front z usłojeniem 90 stopni nie jest obracany w pakowaniu
  assert.equal(cut.placedGrainAngle({ rotatable: false, grain: 90, rotated: false }), 90);
});

function totalCuts(boards) {
  return boards.reduce((s, b) => s + (b.cuts || []).length, 0);
}

test('cut: standardowy format płyty 2800x2070 i lista kryteriów', () => {
  assert.equal(cut.DEFAULT_BOARD_W, 2800);
  assert.equal(cut.DEFAULT_BOARD_H, 2070);
  assert.ok(cut.BOARD_FORMATS.some((f) => f.w === 2800 && f.h === 2070), 'brak formatu standardowego 2800×2070');
  assert.deepEqual(cut.CUT_CRITERIA, ['ideal', 'cuts', 'waste']);
  assert.equal(cut.DEFAULT_CRITERION, 'ideal');
});

test('cut: kryteria optymalizacji — ideal/cuts/waste dają poprawne układy', () => {
  const items = makeItems(40);
  const results = {};
  for (const criterion of cut.CUT_CRITERIA) {
    const boards = cut.packItems(items, 2800, 2070, 5, 10, true, { criterion });
    assert.equal(boards.criterion, criterion);
    assert.ok(boards.metrics, 'brak metryk');
    assert.ok(boards.length > 0);
    checkBoards(boards, 2800, 2070, 5, 10, items.length);
    results[criterion] = boards;
  }
  // każde kryterium mieści się w tej samej (minimalnej) liczbie arkuszy
  assert.equal(results.cuts.length, results.ideal.length);
  assert.equal(results.waste.length, results.ideal.length);
  // „najmniej cięć” nie może dać więcej cięć niż ułożenie idealne
  assert.ok(totalCuts(results.cuts) <= totalCuts(results.ideal),
    'cuts=' + totalCuts(results.cuts) + ' > ideal=' + totalCuts(results.ideal));
  // „minimalny odpad” — ten sam odpad całkowity, ale większy pojedynczy odpad do ponownego użycia
  assert.equal(results.waste.metrics.wasteArea, results.ideal.metrics.wasteArea);
  assert.ok(results.waste.metrics.largestOffcut >= results.ideal.metrics.largestOffcut,
    'largest waste=' + results.waste.metrics.largestOffcut + ' < ideal=' + results.ideal.metrics.largestOffcut);
  // nieznane kryterium = ułożenie idealne
  const unknown = cut.packItems(items, 2800, 2070, 5, 10, true, { criterion: 'nie-ma-takiego' });
  assert.equal(unknown.criterion, 'ideal');
  assert.deepEqual(unknown.map((b) => b.placed.map((p) => p.nr)), results.ideal.map((b) => b.placed.map((p) => p.nr)));
});

test('cut: kryterium „cuts” wybiera układ z mniejszą liczbą cięć', () => {
  const items = makeItems(40); // stały ziarno losowości: 20261219
  const ideal = cut.packItems(items, 2800, 2070, 5, 10, true, { criterion: 'ideal' });
  const cuts = cut.packItems(items, 2800, 2070, 5, 10, true, { criterion: 'cuts' });
  assert.ok(totalCuts(cuts) < totalCuts(ideal), 'oczekiwano mniej cięć: cuts=' + totalCuts(cuts) + ' ideal=' + totalCuts(ideal));
  checkBoards(cuts, 2800, 2070, 5, 10, items.length);
});

test('cut: lista cięcia zawiera cięcia odcinające odpad (pełna kolejność cięć gilotynowych)', () => {
  const boards = cut.packItems([{ nr: 'A', w: 500, h: 500, rotatable: false }, { nr: 'B', w: 400, h: 400, rotatable: false }], 2800, 2070, 5, 0, false);
  assert.equal(boards.length, 1);
  const cuts = boards[0].cuts;
  assert.ok(cuts.length >= 3, 'oczekiwano cięć oddzielających formatki i odpad, jest ' + cuts.length);
  assert.ok(cuts.some((c) => /oddziela/.test(c.desc)), 'brak cięcia oddzielającego formatkę');
  assert.ok(cuts.some((c) => /odcina odpad/.test(c.desc)), 'brak cięcia odcinającego odpad');
  cuts.forEach((c) => { assert.ok(c.axis === 'X' || c.axis === 'Y'); assert.ok(c.cut > 0); assert.ok(c.desc); });
});

test('cut: trimmer — wyłączony nadmiar nie dodaje cięć formatujących', () => {
  const items = [{ nr: 'A', w: 950, h: 500, rotatable: false }];
  const noTrim = cut.packItems(items, 1000, 1000, 5, 0, false);
  assert.equal(noTrim.length, 1);
  assert.equal(noTrim[0].cuts.filter((c) => /przytnij/.test(c.desc)).length, 0);
  const withTrim = cut.packItems(items, 1000, 1000, 5, 20, false);
  assert.equal(withTrim.length, 1);
  const trimCuts = withTrim[0].cuts.filter((c) => /przytnij/.test(c.desc));
  assert.equal(trimCuts.length, 4);
  assert.equal(withTrim[0].cuts.slice(0, 4).every((c) => /przytnij/.test(c.desc)), true, 'cięcia trimmera powinny być pierwsze');
  // z trimmerem formatka 950 mm nie mieści się już w 1000 mm (margines 20 + rzaz)
  assert.equal(cut.packItems([{ nr: 'A', w: 960, h: 500, rotatable: false }], 1000, 1000, 5, 20, false).length, 0);
});

test('cut: ignoreGrain pozwala obrócić płytę z usłojonym materiałem', () => {
  const items = [{ nr: 'A', w: 2000, h: 100, rotatable: false, grain: 0 }];
  const off = cut.packItems(items, 1000, 2100, 5, 0, true, { ignoreGrain: false });
  assert.equal(off.length, 0);
  const on = cut.packItems(items, 1000, 2100, 5, 0, true, { ignoreGrain: true });
  assert.equal(on.length, 1);
  assert.equal(on[0].placed[0].rotated, true);
  assert.equal(on[0].placed[0].w, 100);
  assert.equal(on[0].placed[0].h, 2000);
  assert.equal(cut.placedGrainAngle(on[0].placed[0]), 90);
  // bez włączonego obracania ignoreGrain nic nie zmienia
  const noRot = cut.packItems(items, 1000, 2100, 5, 0, false, { ignoreGrain: true });
  assert.equal(noRot.length, 0);
});

test('cut: computeCutPlan — kryterium, ignoreGrain i trimmer', () => {
  const prev = store.state;
  try {
    store.setState(store.emptyState('t'));
    store.state.elements = [
      { id: 'g1', type: 'panel', name: 'Płyta A', width: 2000, height: 100, thickness: 18, materialId: 'm-sonoma18' }
    ];
    const noIgn = cut.computeCutPlan(1000, 2100, 5, null, 0, { ignoreGrain: false });
    // S576: panel dłuższy niż arkusz trafia na długi arkusz na wymiar (1 kawałek), nie jest pomijany
    assert.equal(noIgn.oversize.length, 0);
    assert.equal(noIgn.unplaced.length, 0);
    assert.equal(noIgn.filter((g) => g.long).length, 1);
    assert.equal(noIgn.reduce((s, g) => s + g.count, 0), 1);

    const ign = cut.computeCutPlan(1000, 2100, 5, null, 0, { ignoreGrain: true, criterion: 'cuts' });
    assert.equal(ign.oversize.length, 0);
    assert.equal(ign.length, 1);
    assert.equal(ign[0].count, 1);
    assert.equal(ign.criterion, 'cuts');
    const p = ign[0].boards[0].placed[0];
    assert.equal(p.rotated, true);
    assert.equal(p.w, 100);
    assert.equal(p.h, 2000);
    assert.equal(cut.placedGrainAngle(p), 90);

    const tr = cut.computeCutPlan(1000, 2100, 5, null, 15, { ignoreGrain: true });
    const trimCuts = tr[0].boards[0].cuts.filter((c) => /przytnij/.test(c.desc));
    assert.equal(trimCuts.length, 4);
    const sm = cut.cutSummary(tr);
    assert.equal(sm.boards, 1);
    assert.ok(sm.cuts >= 4);
  } finally {
    store.setState(prev);
  }
});
