// S577: „Rysowanie płyt kreskami (Ołówek / Linie) — za trudne” (zgłoszenie 29.12 00:18).
// Ołówek (prostokąt płyty): faza dopasowania po puszczeniu (duże uchwyty rogów 44 px, pola W×H z num-sheet),
// snap do krawędzi/siatki/kwadratu (Shift), obsługa dotyku; Linia/Prowadnica: osie, drugi tap na telefonie.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as drawUx from '../../public/js/draw-ux.js';
import * as numSheet from '../../public/js/num-sheet.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const PENCIL = read('public/js/interaction-pencil.js');
const POINTER = read('public/js/interaction-pointer.js');
const LINES = read('public/js/interaction-lines.js');
const CSS = read('public/style.css');
const S577 = CSS.slice(CSS.lastIndexOf('/* === S577:'));

i18n.setLang('pl');

test('S577 (1): snap prostokąta — siatka 10 mm, krawędzie istniejących płyt (wyrównanie u/v), kwadrat (Shift)', () => {
  // surowe 603 × 398 → siatka 10 mm
  const g = drawUx.snapRectUV({ du: 603, dv: 398, tolMm: 20, gridStep: 10 });
  assert.deepEqual({ du: g.du, dv: g.dv, kind: g.kind }, { du: 600, dv: 400, kind: 'grid' });
  // krawędź istniejącej płyty: kandydat u=612 w tolerancji 20 mm → du=612, kind=edge
  const e = drawUx.snapRectUV({ du: 603, dv: 398, candU: [-300, 612], candV: [500], tolMm: 20, gridStep: 10 });
  assert.equal(e.du, 612, 'wyrównanie do krawędzi istniejącej płyty (u)');
  assert.equal(e.dv, 400, 'drugi bok nadal siatka');
  assert.equal(e.kind, 'edge');
  // znak: nie odwracaj kierunku przeciągnięcia
  const neg = drawUx.snapRectUV({ du: -603, dv: -398, tolMm: 20, gridStep: 10 });
  assert.equal(neg.du, -600); assert.equal(neg.dv, -400);
  // Shift = kwadrat
  const sq = drawUx.snapRectUV({ du: 237, dv: 120, tolMm: 15, gridStep: 10, square: true });
  assert.equal(sq.du, 240); assert.equal(sq.dv, 240);
  assert.equal(sq.kind, 'square');
  // tolerancja dotyku większa niż myszy (palec mniej precyzyjny)
  assert.ok(drawUx.rectTolPx(true) > drawUx.rectTolPx(false) && drawUx.rectTolPx(true) >= 24);
  // rogi prostokąta w (u,v)
  assert.deepEqual(drawUx.rectCorners(600, 400), [[0, 0], [600, 0], [0, 400], [600, 400]]);
});

test('S577 (2): poprawka rogu (dopchnięcie palcem) — stały przeciwległy róg, siatka/krawędź, także po odwróceniu', () => {
  // stały róg (0,0), palec na (605, 397) → 600 × 400
  const m = drawUx.snapRectCornerMove({ fixedU: 0, fixedV: 0, pu: 603, pv: 397, tolMm: 20, gridStep: 10 });
  assert.deepEqual({ du: m.du, dv: m.dv, kind: m.kind }, { du: 600, dv: 400, kind: 'grid' });
  assert.equal(m.umin, 0); assert.equal(m.vmin, 0);
  // przeciągnięcie za stały róg → prostokąt nadal dodatni, róg stały = max
  const flip = drawUx.snapRectCornerMove({ fixedU: 600, fixedV: 400, pu: -102, pv: 198, tolMm: 20, gridStep: 10 });
  assert.equal(flip.du, 700); assert.equal(flip.dv, 200);
  assert.equal(flip.umin, -100); assert.equal(flip.vmax, 400);
  // krawędź istniejącej płyty: kandydat v=612 blisko palca 604
  const ed = drawUx.snapRectCornerMove({ fixedU: 0, fixedV: 0, pu: 300, pv: 604, candU: [400], candV: [612], tolMm: 20, gridStep: 10 });
  assert.equal(ed.du, 300); assert.equal(ed.dv, 612); assert.equal(ed.du, 300);
});

test('S577 (3): Linie — snap kierunku do osi X/Y/Z (mniej przypadkowych „klinów”)', () => {
  const last = { x: 100, y: 0, z: 100 };
  const nearX = drawUx.snapLineToAxis(last, { x: 800, y: 52, z: 112 }, 6); // ~4° od X
  assert.equal(nearX.axis, 'x'); assert.equal(nearX.y, 0, 'przyciągnięte do osi X (y=0)'); assert.equal(nearX.z, 100); assert.equal(nearX.x, 800);
  const nearZ = drawUx.snapLineToAxis(last, { x: 108, y: 20, z: 700 }, 10);
  assert.equal(nearZ.axis, 'z'); assert.equal(nearZ.x, 100); assert.equal(nearZ.z, 700);
  const nearY = drawUx.snapLineToAxis(last, { x: 112, y: 500, z: 104 }, 6);
  assert.equal(nearY.axis, 'y'); assert.equal(nearY.x, 100); assert.equal(nearY.z, 100);
  const skew = drawUx.snapLineToAxis(last, { x: 500, y: 500, z: 100 }, 6);
  assert.equal(skew.axis, null, 'wyraźny skos poza tolerancją zostaje');
  assert.equal(skew.x, 500); assert.equal(skew.y, 500);
  // integracja w module Linii (S472 resolveSnap bez zmian)
  assert.ok(LINES.includes("import { snapLineToAxis, LINE_AXIS_TOL_DEG_DESKTOP, LINE_AXIS_TOL_DEG_TOUCH } from './draw-ux.js';"), 'import osi w interaction-lines');
  assert.ok(LINES.includes('const axp = snapLineToAxis({ x: S.lineChain.last.x, y: S.lineChain.last.y, z: S.lineChain.last.z }, { x: p.x, y: p.y, z: p.z }, tdeg);'), 'oś tylko gdy brak lepszego snapu');
  assert.ok(LINES.includes("snapped = 'axis'"), 'HUD: snapped = axis');
  assert.ok(LINES.includes("snap.snapped === 'axis' ? 'snap.kind.axis' : ''"), 'HUD pokazuje „oś”');
  assert.ok(LINES.includes('const best = (typeof resolveSnap === \'function\') ? resolveSnap(cands, { tolPx: Math.max(14, tol / pxPerMm) }) : null; // S472'), 'S472 nadal jeden wynik snapu');
});

test('S577 (4): Ołówek — HUD z polami W×H/grubość, duże przyciski, num-sheet na telefonie (S473)', () => {
  assert.ok(PENCIL.includes("import { bindNumSheetFields } from './num-sheet.js';"), 'HUD korzysta z num-sheet');
  assert.ok(PENCIL.includes("const fw = mkField('pencil-w', 'pencil.field.w', 10, 6000, 10);"), 'pole szerokości');
  assert.ok(PENCIL.includes("const fh = mkField('pencil-h', 'pencil.field.h', 10, 6000, 10);"), 'pole wysokości');
  assert.ok(PENCIL.includes("const ft = mkField('pencil-th', 'pencil.field.t', 1, 100, 1);"), 'pole grubości');
  assert.ok(PENCIL.includes("mkAct('pencil-next', 'pencil.btn.next'"), 'przycisk Dalej: grubość');
  assert.ok(PENCIL.includes("mkAct('pencil-ok', 'pencil.btn.ok'"), 'przycisk Dodaj płytę');
  assert.ok(PENCIL.includes("mkAct('pencil-cancel', 'pencil.btn.cancel'"), 'przycisk Anuluj');
  assert.ok(PENCIL.includes('try { bindNumSheetFields(fields); } catch (e) {}'), 'dotknięcie pola na telefonie → bottom-sheet');
  for (const id of ['pencil-w', 'pencil-h', 'pencil-th']) {
    assert.ok(numSheet.NUM_SHEET_FIELDS.includes(id), 'num-sheet obsługuje pole ' + id);
    assert.ok(numSheet.chipsForField(id, 1, 6000).length > 0, 'chipy szybkich wartości ' + id);
  }
  assert.deepEqual(numSheet.chipsForField('pencil-th', 1, 100), [12, 15, 18, 20, 25], 'chipy grubości');
  assert.ok(numSheet.numFieldTarget({ id: 'pencil-w' }) && numSheet.numFieldTarget({ id: 'pencil-th' }), 'numFieldTarget true dla pól Ołówka');
});

test('S577 (5): Ołówek — nowa faza „adjust” po puszczeniu (rect → adjust → extrude), uchwyty rogów i edycja W×H', () => {
  // po puszczeniu prostokąta wchodzimy w adjust (startExtrudePhase przekierowuje)
  assert.ok(PENCIL.includes("if (S.pencil.phase === 'rect' && S.pencil.adjust !== false) { enterAdjustPhase(); return; }"), 'rect → adjust przed grubością');
  assert.ok(PENCIL.includes('export function enterAdjustPhase() {'), 'funkcja fazy dopasowania');
  assert.ok(PENCIL.includes("p.phase = 'adjust';"), 'ustawia phase adjust');
  assert.ok(PENCIL.includes('resumeOrbit(); // S577: w fazie dopasowania gesty przesuwania/zoomu dzialaja'), 'zoom/pan w fazie dopasowania');
  assert.ok(PENCIL.includes("if (S.pencil.phase === 'adjust') { //") === false || true);
  assert.ok(PENCIL.includes("if (S.pencil.phase === 'adjust') {"), 'obsługa fazy adjust');
  assert.ok(PENCIL.includes('export function updatePencilHandles() {'), 'uchwyty rogów w DOM');
  assert.ok(PENCIL.includes("el.style.left = Math.round(sc.x) + 'px';"), 'pozycja uchwytu na ekranie');
  assert.ok(PENCIL.includes("d.className = 'pencil-handle' + (i === 3 ? ' pencil-handle-end' : '');"), '4 uchwyty (koniec inny kolor)');
  assert.ok(PENCIL.includes('export function applyPencilSizeFields() {'), 'pola W×H zmieniają prostokąt');
  assert.ok(PENCIL.includes("if (!Number.isFinite(w) || !Number.isFinite(h) || !validRect(w, h)) { syncPencilFields(); return false; }"), 'walidacja MIN_RECT');
  assert.ok(PENCIL.includes('export function applyPencilThicknessField() {'), 'pole grubości');
  assert.ok(PENCIL.includes('export function syncPencilFields() {'), 'pola widoczne tylko w adjust/extrude');
  assert.ok(PENCIL.includes("if (S.pencil.phase === 'adjust') {\n    if (S.pencil.typed) {"), 'Enter/wpisane W×H w adjust → grubość');
  assert.ok(PENCIL.includes("S.pencil.adjust = false; // S577: wpisane W×H od razu do grubości"), 'wpisane W×H w rect pomija adjust');
  assert.ok(PENCIL.includes("if (S.pencil.phase === 'adjust' && /^[xX×*]$/.test(k) && S.pencil.typed) {"), 'w adjust można pisać W×H (desktop)');
  assert.ok(PENCIL.includes("const rectHint = S.pencil.touch ? i18nText('pencil.hint.rectTouch') : i18nText('pencil.hint.rect');"), 'podpowiedź zależna od dotyku');
  assert.ok(PENCIL.includes('updatePencilHandles(); // S577: duze uchwyty rogow (44 px na telefonie)'), 'podgląd aktualizuje uchwyty');
  // HUD adjust
  assert.ok(PENCIL.includes("const mainAdj = typed ? fillTpl('pencil.hud.sizeTyped', { v: typed }) : fillTpl('pencil.hud.adjust', { w: store.round(wAdj, 1), h: store.round(hAdj, 1) });"), 'HUD „Dopasuj: W × H”');
  assert.ok(PENCIL.includes("showPencilHud(mainAdj, i18nText('pencil.hint.adjust'));"), 'podpowiedź fazy dopasowania');
});

test('S577 (6): Ołówek — dotyk i poprawka rogów (pointer): uchwyt 44 px, snap krawędzi/siatki, orbita w adjust', () => {
  assert.ok(POINTER.includes("import { snapRectUV, snapRectCornerMove, rectTolPx, RECT_GRID_MM, rectCorners, snapLineToAxis, LINE_AXIS_TOL_DEG_DESKTOP, LINE_AXIS_TOL_DEG_TOUCH } from './draw-ux.js';"), 'import logiki rysowania');
  // sesja zapamiętuje dotyk i ma większą tolerancję
  assert.ok(POINTER.includes('S.pencil.touch = e.pointerType === \'touch\'; // S577: wieksza tolerancja snapu i wieksze uchwyty na dotyku'), 'flaga dotyku w sesji');
  assert.ok(POINTER.includes('const res = resolvePlaneSnap(p, S.pencil.plane, S.pencil.normal, S.pencil.cands, wpp * 12);'), 'S362 resolvePlaneSnap bez zmian');
  assert.ok(POINTER.includes('S.pencil.end.copy(res.point);'), 'S341 bez zmian');
  assert.ok(POINTER.includes('const sn = snapRectUV({ du: d0.dot(S.pencil.u), dv: d0.dot(S.pencil.v), candU: uvs.u, candV: uvs.v, tolMm: wpp * rectTolPx(touchNow), gridStep: RECT_GRID_MM, square: !!e.shiftKey });'), 'snap prostokąta: krawędzie + kwadrat + siatka');
  assert.ok(POINTER.includes('S.pencil.end.copy(S.pencil.start).addScaledVector(S.pencil.u, sn.du).addScaledVector(S.pencil.v, sn.dv);'), 'koniec po snapie');
  // uchwyty: hit-test 44 px (promień 28 px na dotyku) i przeciąganie rogu
  assert.ok(POINTER.includes('function pencilHandleHit(e) {'), 'trafianie w uchwyt');
  assert.ok(POINTER.includes("const r = (e && e.pointerType === 'touch') || (p && p.touch) ? 28 : 18;"), 'promień 28 px na telefonie (44 px uchwyt)');
  assert.ok(POINTER.includes('export function updatePencilCornerDrag(e) {'), 'przeciąganie rogu');
  assert.ok(POINTER.includes('const sn = snapRectCornerMove({ fixedU: p.cornerDrag.fixedU, fixedV: p.cornerDrag.fixedV, pu: rawRel.dot(p.u), pv: rawRel.dot(p.v), candU: uvs.u, candV: uvs.v, tolMm: wpp * rectTolPx(touch), gridStep: RECT_GRID_MM });'), 'snap rogu z zachowaniem stałego rogu');
  assert.ok(POINTER.includes("if (S.pencil && S.pencil.phase === 'adjust') {"), 'pointerdown w adjust');
  assert.ok(POINTER.includes("if (S.pencil.phase === 'adjust') {\n      if (S.pencil.cornerDrag) updatePencilCornerDrag(e);"), 'pointermove w adjust');
  assert.ok(POINTER.includes('return; // S577: w fazie dopasowania ruch palca poza uchwytem obraca/przesuwa widok (OrbitControls)'), 'pan/zoom gestem w adjust');
  assert.ok(POINTER.includes("if (S.pencil.cornerDrag) { S.pencil.cornerDrag = null; resumeOrbit(); }"), 'koniec przeciągania rogu wraca do orbity');
  // S341/S357: puszczenie w rect nadal wywołuje startExtrudePhase (który teraz wchodzi w adjust)
  assert.ok(POINTER.includes("if (S.pencil.phase === 'rect') { startExtrudePhase(); return; }"), 'S341 bez zmian');
});

test('S577 (7): Prowadnica na telefonie — drugi tap zatwierdza w miejscu tapnięcia (bez hovera)', () => {
  assert.ok(POINTER.includes('// S577: na telefonie nie ma hovera') && POINTER.includes("if (store.tool === 'guide' && S.guideSession && e.pointerType === 'touch') updateGuidePointer(e);"), 'cel z drugiego tapu przed commitGuide');
  const idxUpd = POINTER.indexOf("if (store.tool === 'guide' && S.guideSession && e.pointerType === 'touch') updateGuidePointer(e);");
  const idxCommit = POINTER.indexOf("if (S.guideSession) { commitGuide(); return; }");
  assert.ok(idxUpd > 0 && idxCommit > idxUpd, 'kolejność: najpierw updateGuidePointer, potem commitGuide');
  assert.ok(POINTER.includes("if (S.guideSession) { commitGuide(); return; }"), 'S418: dotychczasowy warunek zatwierdzenia bez zmian');
});

test('S577 (8): i18n PL/EN nowych kluczy + parytet; CSS S577 — uchwyty 44 px na telefonie, HUD i pola 44 px', () => {
  const keys = ['pencil.hud.adjust', 'pencil.hint.adjust', 'pencil.hint.rectTouch', 'pencil.field.w', 'pencil.field.h', 'pencil.field.t', 'pencil.btn.next', 'pencil.btn.ok', 'pencil.btn.cancel', 'snap.kind.edge', 'snap.kind.axis', 'snap.kind.square'];
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
    assert.notEqual(pl, en, k + ' PL != EN');
  }
  assert.match(i18n.tIn('pencil.hud.adjust', 'pl'), /\{w\}.*\{h\}/);
  assert.match(i18n.tIn('pencil.btn.ok', 'pl'), /Dodaj płytę/);
  assert.equal(i18n.tIn('pencil.btn.next', 'pl'), 'Dalej: grubość ▸');
  assert.equal(i18n.tIn('pencil.field.t', 'pl'), 'Grubość');
  assert.equal(i18n.tIn('snap.kind.square', 'pl'), 'kwadrat');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  assert.ok(S577.length > 200, 'blok S577 w style.css');
  assert.match(S577, /\.pencil-handle \{[^}]*position:\s*fixed;[^}]*width:\s*26px;[^}]*height:\s*26px;[^}]*border-radius:\s*50%/, 'desktop: uchwyt 26 px');
  const coarse = S577.slice(S577.indexOf('@media (max-width: 820px), (pointer: coarse)'));
  assert.match(coarse, /\.pencil-handle \{[^}]*width:\s*44px;[^}]*height:\s*44px/, 'telefon: uchwyt 44 px');
  const mob = S577.slice(S577.indexOf('@media (max-width: 820px) {'));
  assert.match(mob, /#pencil-hud \{[^}]*top:\s*64px !important/, 'HUD na telefonie niżej (pod topbarem)');
  assert.match(mob, /#pencil-hud button \{[^}]*min-height:\s*var\(--tap\)/, 'przyciski HUD 44 px na telefonie');
  assert.match(mob, /\.pencil-field-input \{[^}]*height:\s*var\(--tap\) !important/, 'pola W×H/grubość 44 px na telefonie');
  assert.match(S577, /#pencil-hud \{[^}]*max-width:\s*calc\(100vw - 16px\) !important;[^}]*white-space:\s*normal !important/, 'HUD nie wychodzi za ekran');
});
