// S472: wspolny priorytet snapow + jeden wynik (score px), wskaznik aktywnego snapu w HUD.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as snapCore from '../../public/js/snap-core.js';
import * as i18n from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const CORE = read('public/js/interaction-core.js');
const POINTER = read('public/js/interaction-pointer.js');
const LINES = read('public/js/interaction-lines.js');
const MEASURE = read('public/js/interaction-measure.js');
const PENCIL = read('public/js/interaction-pencil.js');
const SNAP_SRC = read('public/js/snap-core.js');

const C = (type, kind, px) => ({ type, kind, pxDist: px, point: { x: 0, y: 0, z: 0 } });

test('S472: priorytet resize > prowadnice > linie > magnes > siatka — jeden wynik', () => {
  assert.deepEqual(snapCore.describeSnapPriorities().map((x) => x.type), ['resize', 'guide', 'line', 'magnet', 'grid']);
  assert.deepEqual(snapCore.SNAP_PRIORITY, { resize: 5, guide: 4, line: 3, magnet: 2, grid: 1 });
  const all = [C('grid', 'grid', 0), C('magnet', 'magnet', 1), C('line', 'end', 2), C('guide', 'guide', 20), C('resize', 'size', 22)];
  assert.equal(snapCore.resolveSnap(all, { tolPx: 24 }).type, 'resize', 'resize wygrywa');
  assert.equal(snapCore.resolveSnap(all.slice(0, 4), { tolPx: 24 }).type, 'guide', 'bez resize wygrywa prowadnica');
  assert.equal(snapCore.resolveSnap([all[0], all[1], all[2]], { tolPx: 24 }).type, 'line', 'bez prowadnicy wygrywa linia');
  assert.equal(snapCore.resolveSnap([all[0], all[1]], { tolPx: 24 }).type, 'magnet', 'bez linii wygrywa magnes');
  assert.equal(snapCore.resolveSnap([all[0]], { tolPx: 24 }).type, 'grid', 'sama siatka');
  assert.equal(snapCore.resolveSnap([], { tolPx: 24 }), null, 'brak kandydatow → null');
  // wyzszy priorytet wygrywa nawet gdy jest dalej, ale nadal w tolerancji (jeden score px)
  assert.equal(snapCore.resolveSnap([C('line', 'end', 0.1), C('guide', 'guide', 23.5)], { tolPx: 24 }).type, 'guide', 'guide 23.5 px > line 0.1 px');
  assert.equal(snapCore.resolveSnap([C('grid', 'grid', 0), C('magnet', 'room', 20)], { tolPx: 24 }).type, 'magnet', 'magnes 20 px > siatka 0 px');
  assert.equal(snapCore.resolveSnap([C('guide', 'guide', 0), C('resize', 'size', 24)], { tolPx: 24 }).type, 'resize', 'resize 24 px > guide 0 px');
  // w obrebie tego samego typu wygrywa mniejszy pxDist
  assert.equal(snapCore.resolveSnap([C('guide', 'guide', 10), C('guide', 'guide', 4)], { tolPx: 24 }).kind, 'guide');
  const g1 = snapCore.resolveSnap([{ type: 'guide', kind: 'guide', pxDist: 10, id: 'a' }, { type: 'guide', kind: 'guide', pxDist: 4, id: 'b' }], { tolPx: 24 });
  assert.equal(g1.id, 'b', 'blizszy kandydat tego samego typu');
  // podranga: przecięcie prowadnic wygrywa z samą prowadnicą
  const ix = snapCore.resolveSnap([C('guide', 'guide', 2), C('guide', 'intersection', 2)], { tolPx: 24 });
  assert.equal(ix.kind, 'intersection', 'przecięcie > prowadnica');
  assert.ok(snapCore.snapScorePx(C('resize', 'size', 20)) < snapCore.snapScorePx(C('guide', 'guide', 0)), 'score resize < score guide');
  assert.ok(snapCore.snapScorePx(C('guide', 'guide', 0)) < snapCore.snapScorePx(C('line', 'end', 0)), 'score guide < score line');
  assert.ok(snapCore.snapScorePx(C('line', 'end', 0)) < snapCore.snapScorePx(C('magnet', 'magnet', 0)), 'score line < score magnet');
  assert.ok(snapCore.snapScorePx(C('magnet', 'magnet', 0)) < snapCore.snapScorePx(C('grid', 'grid', 0)), 'score magnet < score grid');
});

test('S472: tolerancja w px, aliasy typow i normalizacja mmDist/wpp', () => {
  assert.equal(snapCore.SNAP_TOLERANCE_PX, 24);
  assert.equal(snapCore.resolveSnap([C('guide', 'guide', 25)], { tolPx: 24 }), null, '25 px poza tolerancja 24');
  assert.equal(snapCore.resolveSnap([C('guide', 'guide', 25)], { tolPx: 30 }).type, 'guide', 'wieksza tolerancja przyjmuje');
  assert.equal(snapCore.snapTypeOf('intersection'), 'guide');
  assert.equal(snapCore.snapTypeOf('guide'), 'guide');
  assert.equal(snapCore.snapTypeOf('end'), 'line');
  assert.equal(snapCore.snapTypeOf('mid'), 'line');
  assert.equal(snapCore.snapTypeOf('node'), 'line');
  assert.equal(snapCore.snapTypeOf('corner'), 'line');
  assert.equal(snapCore.snapTypeOf('room'), 'magnet');
  assert.equal(snapCore.snapTypeOf('face'), 'magnet');
  assert.equal(snapCore.snapTypeOf('handle'), 'resize');
  assert.equal(snapCore.snapTypeOf('siatka'), 'grid');
  assert.equal(snapCore.snapTypeOf('nieznany'), null);
  // kandydat tylko z mmDist + wpp → pxDist liczony
  const c = snapCore.makeSnapCandidate({ type: 'guide', kind: 'guide', mmDist: 150, wpp: 10 });
  assert.equal(c.pxDist, 15, '150 mm / 10 mm/px = 15 px');
  assert.ok(c.score < 0, 'score z premia priorytetu');
  // tolerancja: kandydat z mmDist bez pxDist liczony w resolveSnap przez wspolne wpp? (nie wymagane — pxDist w kandydacie)
  assert.equal(snapCore.makeSnapCandidate({ kind: 'end', pxDist: -5 }).pxDist, 0, 'ujemna odleglosc → 0');
  assert.equal(snapCore.makeSnapCandidate({ kind: 'end', pxDist: 'abc' }).pxDist, 0, 'NaN → 0');
  assert.ok(SNAP_SRC.includes('SNAP_TIER_GAP_PX') && SNAP_SRC.includes('snapScorePx'));
});

test('S472: integracja — wspolny modul uzywany w interaction/*, move-gizmo i pencil; HUD wskaznika', () => {
  // interaction-core: resolvePlaneSnap przez resolveSnap (guide > line) + wskaznik
  assert.ok(CORE.includes("from './snap-core.js'") && CORE.includes('function resolveSnapSafe(list, opts)') && CORE.includes("typeof resolveSnap === 'function'"), 'resolvePlaneSnap uzywa resolveSnap (z fallbackiem dla eval-testow)');
  assert.ok(CORE.includes('const best = resolveSnapSafe(list, { tolPx: 12 });'), 'resolvePlaneSnap: resolveSnapSafe');
  assert.ok(CORE.includes("list.push({ type: 'guide', kind: gs.kind === 'intersection' ? 'intersection' : 'guide'") && CORE.includes("type: 'line', kind: 'corner'"), 'kandydaci guide + line(corner)');
  assert.ok(CORE.includes('export function updateSnapIndicator(type, kind)') && CORE.includes("snapIndicatorEl.id = 'snap-indicator'"), 'wskaznik HUD #snap-indicator');
  assert.ok(CORE.includes("snapIndicatorEl.textContent = i18nText('snap.active') + ': ' + snapIndicatorLabel(t);"), 'etykieta wskaznika z i18n');
  assert.ok(CORE.includes('updateSnapIndicator(best.type, best.kind);') && CORE.includes("updateSnapIndicator('');"), 'resolvePlaneSnap pokazuje/chowa wskaznik');
  // move-gizmo (w interaction-core handleMoveDrag): snap do siatki → HUD grid
  assert.ok(CORE.includes("updateSnapIndicator(Number(store.gridSize) > 0 ? 'grid' : '', 'grid');"), 'move-gizmo: wskaznik siatki');
  assert.ok(CORE.includes('hideSnapIndicator(); // S472') || CORE.includes('hideSnapIndicator();'), 'move-gizmo: ukrycie po zakonczeniu');
  // pointer drag: wspolny wybor guide/magnet/room/grid
  assert.ok(POINTER.includes("from './snap-core.js'") && POINTER.includes("typeof resolveSnap === 'function'") && POINTER.includes('resolveSnap(snapCands, { tolPx: 1000 })'), 'drag: resolveSnap');
  assert.ok(POINTER.includes("type: 'guide', kind: 'guide', delta:") && POINTER.includes("type: 'magnet', kind: 'magnet', delta:") && POINTER.includes("type: 'magnet', kind: 'room', delta:") && POINTER.includes("type: 'grid', kind: 'grid', pxDist: 0"), 'drag: kandydaci 4 systemow');
  assert.ok(POINTER.includes('updateSnapIndicator(chosenSnap.type, chosenSnap.kind);'), 'drag: wskaznik aktywnego snapu');
  assert.ok(POINTER.includes("updateSnapIndicator(res.snap ? 'resize' :"), 'resize-gizmo: priorytet resize w HUD');
  // linia: prowadnice + linie + punkty, guide > line
  assert.ok(LINES.includes("from './snap-core.js'") && LINES.includes("resolveSnap(cands, { tolPx: Math.max(14, tol / pxPerMm) })"), 'Linia: resolveSnap');
  assert.ok(LINES.includes("type: 'guide', kind: 'intersection'") && LINES.includes("type: 'guide', kind: 'guide'") && LINES.includes("type: 'line', kind: 'node'") && LINES.includes("type: 'line', kind: s1.kind"), 'Linia: kandydaci guide + line');
  assert.ok(LINES.includes('updateSnapIndicator(best.type, best.kind);'), 'Linia: wskaznik');
  // pomiar: guide > line > grid
  assert.ok(MEASURE.includes("from './snap-core.js'") && MEASURE.includes("resolveSnap(cands, { tolPx: 18 })"), 'Pomiar: resolveSnap');
  assert.ok(MEASURE.includes("type: 'grid', kind: 'grid', point: g") && MEASURE.includes('updateSnapIndicator(best.type, best.kind);'), 'Pomiar: fallback siatka + wskaznik');
  // olowek: resolvePlaneSnap (core) + pustka/prowadnica/siatka
  assert.ok(PENCIL.includes('updateSnapIndicator') && PENCIL.includes("updateSnapIndicator((res.kind === 'guide' || res.kind === 'intersection') ? 'guide' : '', res.kind || '');"), 'Ołówek: wskaznik w pustce');
  assert.ok(POINTER.includes("if (S.pencil.empty && snappedP && kindP === 'grid') updateSnapIndicator('grid', 'grid'); // S472: siatka w HUD"), 'Ołówek: siatka w HUD');
  // i18n PL/EN + parytet
  i18n.setLang('pl');
  assert.match(i18n.t('snap.active'), /Przyciągnięcie/);
  assert.match(i18n.t('snap.type.guide'), /prowadnica/);
  assert.match(i18n.t('snap.type.line'), /linia/);
  assert.match(i18n.t('snap.type.magnet'), /magnes/);
  assert.match(i18n.t('snap.type.grid'), /siatka/);
  assert.match(i18n.t('snap.type.resize'), /uchwyt/);
  i18n.setLang('en');
  assert.match(i18n.t('snap.active'), /Snap/);
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  i18n.setLang('pl');
});
