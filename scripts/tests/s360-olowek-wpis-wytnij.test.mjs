// S360: Ołówek — wpisywanie długości/kąta przy rysowaniu wielokąta („300", „300<30")
// + „Wytnij z płyty" (wielokąt wycięty na wylot z zaznaczonej płyty: el.cuts, walidacja, undo, zapis, X-ray).
// Czysta logika: parseLineInput, placeNextPoint, typedAppend poly; walidacja validateCutPolygon/panelOutlinePoints;
// geometria z wycięciami (cutoutPanelGeometry/polyPanelGeometry + krawędzie); project-schema; i18n PL/EN; źródła; limity.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as i18n from '../../public/js/i18n.js';
import * as pp from '../../public/js/pencil-pushpull.js';
import * as geom from '../../public/js/scene-geometry.js';
import { edgeGeometry } from '../../public/js/scene-edges.js';
import * as schema from '../../public/js/project-schema.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps == null ? 0.01 : eps), (msg || '') + ': ' + a + ' != ' + b);

const RECT_OUTLINE = [[-300, -200], [300, -200], [300, 200], [-300, 200]];
const SQUARE = [[-50, -50], [50, -50], [50, 50], [-50, 50]];
const POLY = [[-200, -100], [200, -100], [100, 100], [-100, 100]];

function panelEl(over) {
  return Object.assign({ id: 'p-s360', type: 'panel', width: 600, height: 400, thickness: 18, materialId: 'm-sonoma18' }, over || {});
}
function rayHits(geometry, x, y) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld(true);
  const rc = new THREE.Raycaster(new THREE.Vector3(x, y, 200), new THREE.Vector3(0, 0, -1));
  return rc.intersectObject(mesh, false).length > 0;
}

test('S360: parseLineInput — "300", "300<30", przecinek, spacje, złe wpisy', () => {
  assert.deepEqual(pp.parseLineInput('300'), { len: 300, angle: null });
  assert.deepEqual(pp.parseLineInput('300<30'), { len: 300, angle: 30 });
  assert.deepEqual(pp.parseLineInput('300.5<30.25'), { len: 300.5, angle: 30.25 });
  assert.deepEqual(pp.parseLineInput('30,5<45,5'), { len: 30.5, angle: 45.5 });
  assert.deepEqual(pp.parseLineInput(' 300 < 30 '), { len: 300, angle: 30 }, 'spacje ignorowane');
  assert.deepEqual(pp.parseLineInput('300<-90'), { len: 300, angle: -90 });
  assert.deepEqual(pp.parseLineInput('300<0'), { len: 300, angle: 0 });
  for (const bad of ['', null, undefined, '<30', '300<', '300<abc', '300<30<20', 'abc', '-5', '0', '0.04', '100001', '.5', '5.', '300.', '300mm']) {
    assert.equal(pp.parseLineInput(bad), null, 'zły wpis: ' + JSON.stringify(bad));
  }
  assert.equal(pp.parseLineInput('100000').len, 100000, 'górny limit długości');
});

test('S360: placeNextPoint — długość w kierunku kursora i kąt od osi +X (CCW)', () => {
  const p = pp.placeNextPoint([0, 0], [100, 50], '300');
  near(p.x, 268.3, 0.11);
  near(p.y, 134.2, 0.11);
  assert.deepEqual(pp.placeNextPoint([0, 0], [0, 0], '300'), { x: 300, y: 0 }, 'kursor w punkcie → +X');
  assert.deepEqual(pp.placeNextPoint([10, 20], [10, 20], '300'), { x: 310, y: 20 });
  assert.deepEqual(pp.placeNextPoint([0, 0], [100, 0], '300<90'), { x: 0, y: 300 });
  assert.deepEqual(pp.placeNextPoint([0, 0], [100, 0], '300<30'), { x: 259.8, y: 150 });
  assert.deepEqual(pp.placeNextPoint([0, 0], [100, 0], '300<180'), { x: -300, y: 0 });
  assert.deepEqual(pp.placeNextPoint([0, 0], [100, 0], '100<-90'), { x: 0, y: -100 });
  assert.deepEqual(pp.placeNextPoint({ x: 50, y: 100 }, { x: 0, y: 100 }, '50'), { x: 0, y: 100 }, 'kierunek przeciwny, obiekty {x,y}');
  assert.deepEqual(pp.placeNextPoint([0, 0], [0, 100], '200<90'), { x: 0, y: 200 }, 'kąt ma pierwszeństwo przed kursorem');
  assert.equal(pp.placeNextPoint([0, 0], [100, 0], '300<'), null);
  assert.equal(pp.placeNextPoint([0, 0], [100, 0], ''), null);
  // złożenie z typedAppend: "300<30" wpisane znak po znaku
  let t = '';
  for (const ch of '300<30') t = pp.typedAppend(t, ch, 'poly');
  assert.equal(t, '300<30');
  assert.deepEqual(pp.placeNextPoint([0, 0], [0, 0], t), { x: 259.8, y: 150 });
});

test('S360: typedAppend w trybie poly — cyfry, przecinek/kropka, "<" tylko po liczbie i raz', () => {
  assert.equal(pp.typedAppend('', '3', 'poly'), '3');
  assert.equal(pp.typedAppend('3', '<', 'poly'), '3<', '"<" po liczbie');
  assert.equal(pp.typedAppend('', '<', 'poly'), '', '"<" bez liczby ignorowane');
  assert.equal(pp.typedAppend('3<', '<', 'poly'), '3<', 'drugi "<" ignorowany');
  assert.equal(pp.typedAppend('3<3', '<', 'poly'), '3<3', 'drugi "<" ignorowany');
  assert.equal(pp.typedAppend('3<30', '0', 'poly'), '3<300');
  assert.equal(pp.typedAppend('3<30', '.', 'poly'), '3<30.', 'kropka w kącie');
  assert.equal(pp.typedAppend('3<30.', ',', 'poly'), '3<30.', 'druga kropka/przecinek w kącie ignorowane');
  assert.equal(pp.typedAppend('30,5', '<', 'poly'), '30,5<');
  assert.equal(pp.typedAppend('30.5<4', ',', 'poly'), '30.5<4.', 'separator dziesiętny osobno w każdej części');
  assert.equal(pp.typedAppend('300', 'x', 'poly'), '300', 'x nie jest wpisywane w trybie poly');
  assert.equal(pp.typedBackspace('300<3'), '300<');
  assert.equal(pp.typedAppend('600', 'x', 'rect'), '600×', 'tryb prostokąta bez zmian');
});

test('S360: validateCutPolygon — wnętrze obrysu, krawędzie, samoprzecięcia, nakładanie wycięć', () => {
  assert.equal(pp.MIN_CUT_AREA, 100);
  let r = pp.validateCutPolygon(SQUARE, RECT_OUTLINE);
  assert.equal(r.ok, true);
  assert.equal(r.reason, null);
  assert.equal(r.area, 10000);
  assert.equal(pp.validateCutPolygon([[-10, -10], [10, -10]], RECT_OUTLINE).reason, 'tooFew');
  assert.equal(pp.validateCutPolygon([[-4.5, -4.5], [4.5, -4.5], [4.5, 4.5], [-4.5, 4.5]], RECT_OUTLINE).reason, 'tooSmall', '9×9 = 81 mm²');
  assert.equal(pp.validateCutPolygon([[-50, -50], [50, 50], [50, -50], [-50, 50]], RECT_OUTLINE).reason, 'selfIntersect');
  assert.equal(pp.validateCutPolygon([[250, -50], [350, -50], [350, 50], [250, 50]], RECT_OUTLINE).reason, 'outside');
  assert.equal(pp.validateCutPolygon([[250, -50], [300, -50], [300, 50], [250, 50]], RECT_OUTLINE).reason, 'outside', 'styk z krawędzią płyty');
  assert.equal(pp.validateCutPolygon([[-50, -50], [50, -50], [50, 200], [-50, 200]], RECT_OUTLINE).reason, 'outside');
  assert.equal(pp.pointInPolygonStrict([0, 0], RECT_OUTLINE), true);
  assert.equal(pp.pointInPolygonStrict([300, 0], RECT_OUTLINE), false, 'krawędź to nie wnętrze');
  assert.equal(pp.pointInPolygonStrict([400, 0], RECT_OUTLINE), false);
  assert.equal(pp.pointOnPolygonEdge([300, 10], RECT_OUTLINE), true);
  // kształt L: wycięcie w wycięciu (poza obrysem, choć w bbox)
  const L = [[-300, -300], [300, -300], [300, 0], [0, 0], [0, 300], [-300, 300]];
  assert.equal(pp.validateCutPolygon([[50, 50], [150, 50], [150, 150], [50, 150]], L).reason, 'outside');
  assert.equal(pp.validateCutPolygon([[-250, -250], [-50, -250], [-50, -50], [-250, -50]], L).ok, true, 'wycięcie w ramieniu L');
  // kształt U: wszystkie wierzchołki w obrysie, ale krawędź przecina wycięcie U
  const U = [[-300, -300], [300, -300], [300, 300], [100, 300], [100, -100], [-100, -100], [-100, 300], [-300, 300]];
  assert.equal(pp.validateCutPolygon([[-200, 0], [200, 0], [0, -200]], U).reason, 'crossEdge');
  // istniejące wycięcia: nachodzenie, dotykanie, zagnieżdżenie
  const existing = [SQUARE];
  assert.equal(pp.validateCutPolygon([[0, 0], [100, 0], [100, 100], [0, 100]], RECT_OUTLINE, existing).reason, 'overlapCut');
  assert.equal(pp.validateCutPolygon([[50, -25], [150, -25], [150, 25], [50, 25]], RECT_OUTLINE, existing).reason, 'overlapCut', 'styk krawędzią');
  assert.equal(pp.validateCutPolygon([[-10, -10], [10, -10], [10, 10], [-10, 10]], RECT_OUTLINE, existing).reason, 'overlapCut', 'mniejsze w środku');
  assert.equal(pp.validateCutPolygon([[-150, -100], [150, -100], [150, 100], [-150, 100]], RECT_OUTLINE, existing).reason, 'overlapCut', 'większe obejmujące');
  assert.equal(pp.validateCutPolygon([[-150, -100], [-100, -100], [-100, 100], [-150, 100]], RECT_OUTLINE, existing).ok, true, 'osobne, dostatecznie daleko');
});

test('S360: panelOutlinePoints (prostokąt/poly) i normalizePencilTarget', () => {
  assert.deepEqual(pp.panelOutlinePoints({ width: 600, height: 400 }), RECT_OUTLINE);
  assert.deepEqual(pp.panelOutlinePoints({ width: 400, height: 200, poly: POLY }), POLY);
  assert.deepEqual(pp.panelOutlinePoints({ width: 100, height: 50, poly: [[0, 0], [1, 0]] }), [[-50, -25], [50, -25], [50, 25], [-50, 25]], 'błędny poly → prostokąt');
  assert.equal(pp.normalizePencilTarget('cut'), 'cut');
  assert.equal(pp.normalizePencilTarget('new'), 'new');
  assert.equal(pp.normalizePencilTarget('xyz'), 'new');
  assert.equal(pp.normalizePencilTarget(null), 'new');
  assert.deepEqual(pp.PENCIL_TARGETS, ['new', 'cut']);
});

test('S360: geometria płyty prostokątnej z wycięciami (el.cuts) — dziura na wylot, wiele wycięć, krawędzie X-ray', () => {
  const plain = geom.cutoutPanelGeometry(panelEl());
  const cut = geom.cutoutPanelGeometry(panelEl({ cuts: [SQUARE] }));
  cut.computeBoundingBox();
  near(cut.boundingBox.max.x - cut.boundingBox.min.x, 600, 0.05, 'szerokość');
  near(cut.boundingBox.max.y - cut.boundingBox.min.y, 400, 0.05, 'wysokość');
  near(cut.boundingBox.min.z, -9, 0.01, 'grubość');
  near(cut.boundingBox.max.z, 9, 0.01, 'grubość');
  assert.ok(cut.attributes.position.count > plain.attributes.position.count, 'wycięcie dodaje geometrię otworu');
  assert.equal(rayHits(plain, 0, 0), true, 'pełna płyta: promień trafia w środek');
  assert.equal(rayHits(cut, 0, 0), false, 'środek wycięty na wylot');
  assert.equal(rayHits(cut, 200, 120), true, 'poza wycięciem płyta jest');
  assert.equal(rayHits(cut, 50.2, 0), true, 'tuż za krawędzią wycięcia płyta jest');
  // wiele wycięć
  const two = geom.cutoutPanelGeometry(panelEl({ cuts: [SQUARE, [[150, -50], [250, -50], [250, 50], [150, 50]]] }));
  assert.equal(rayHits(two, 0, 0), false, 'pierwsze wycięcie');
  assert.equal(rayHits(two, 200, 0), false, 'drugie wycięcie');
  assert.equal(rayHits(two, 100, 0), true, 'między wycięciami płyta jest');
  // krawędzie (X-ray / „Krawędzie") z geometrii bazowej zawierają obrys wycięcia
  const egPlain = edgeGeometry(plain);
  const egCut = edgeGeometry(cut);
  assert.ok(egPlain && egPlain.attributes.position.count > 0);
  assert.ok(egCut && egCut.attributes.position.count > egPlain.attributes.position.count, 'krawędzie wycięcia w X-ray');
  // UV 0..1 nadal poprawne
  const uv = cut.attributes.uv;
  let umax = -Infinity, vmax = -Infinity;
  for (let i = 0; i < uv.count; i++) { umax = Math.max(umax, uv.getX(i)); vmax = Math.max(vmax, uv.getY(i)); }
  near(umax, 1, 1e-6);
  near(vmax, 1, 1e-6);
  // płyta z ukośnym cięciem (el.cut) też dostaje wycięcie
  const sloped = geom.cutPanelGeometry(panelEl({ cut: { left: 0, right: 80 }, cuts: [SQUARE] }));
  assert.ok(sloped.attributes.position.count > geom.cutPanelGeometry(panelEl({ cut: { left: 0, right: 80 } })).attributes.position.count);
});

test('S360: geometria płyty poly (el.poly) z wycięciami — trapez z dziurą, krawędzie X-ray', () => {
  const polyEl = panelEl({ width: 400, height: 200, poly: POLY });
  const polyPlain = geom.polyPanelGeometry(polyEl);
  const polyCut = geom.polyPanelGeometry(panelEl({ width: 400, height: 200, poly: POLY, cuts: [SQUARE] }));
  polyCut.computeBoundingBox();
  near(polyCut.boundingBox.max.x - polyCut.boundingBox.min.x, 400, 0.05);
  near(polyCut.boundingBox.max.y - polyCut.boundingBox.min.y, 200, 0.05);
  near(polyCut.boundingBox.min.z, -9, 0.01);
  near(polyCut.boundingBox.max.z, 9, 0.01);
  assert.ok(polyCut.attributes.position.count > polyPlain.attributes.position.count);
  assert.equal(rayHits(polyPlain, 0, 0), true);
  assert.equal(rayHits(polyCut, 0, 0), false, 'wycięcie w trapezowej płycie');
  assert.equal(rayHits(polyCut, 0, -80), true, 'w dolnej części trapezu płyta jest');
  assert.ok(edgeGeometry(polyCut).attributes.position.count > edgeGeometry(polyPlain).attributes.position.count, 'krawędzie wycięcia poly w X-ray');
  // addCutHolesToShape: pomija śmieci i nie wywraca kształtu
  const shape = new THREE.Shape();
  shape.moveTo(-10, -10); shape.lineTo(10, -10); shape.lineTo(10, 10); shape.closePath();
  geom.addCutHolesToShape(shape, { cuts: [null, [[0, 0], [1, 0]], [[-5, -5], [5, -5], [5, 5]]] });
  assert.equal(shape.holes.length, 1, 'tylko pełne wielokąty trafiają do kształtu');
});

test('S360: project-schema — el.cuts zapisuje się i wczytuje (sanityzacja, 0,1 mm, złe pomijane)', () => {
  const proj = schema.normalizeProject({
    name: 'Wytnij', version: 2,
    elements: [
      { id: 'e1', type: 'panel', name: 'Płyta', width: 600, height: 400, thickness: 18, materialId: 'm-sonoma18', cuts: [[[-50.04, -50], [50, -50], [50, 50], [-50, 50], [-50.04, -50]], [[0, 0], [10, 0]]] },
      { id: 'e2', type: 'panel', width: 600, height: 400, cuts: 'nie' },
      { id: 'e3', type: 'panel', width: 600, height: 400, cuts: [] },
      { id: 'e4', type: 'panel', width: 600, height: 400, cuts: [[[0, 0], [100, 0], [100, 100], [0, 100]], 'x', null] }
    ]
  });
  const els = proj.elements;
  assert.deepEqual(els[0].cuts, [[[-50, -50], [50, -50], [50, 50], [-50, 50]]], '0,1 mm + usunięty punkt zamknięcia + zły (2 pkt) pominięty');
  assert.equal(els[1].cuts, undefined, 'nie-tablica → odrzucone');
  assert.equal(els[2].cuts, undefined, 'pusta lista → nie zapisujemy');
  assert.deepEqual(els[3].cuts, [[[0, 0], [100, 0], [100, 100], [0, 100]]], 'śmieci w liście pomijane');
  const round = schema.normalizeProject(JSON.parse(JSON.stringify(schema.serializeProject({ ...proj, elements: [els[0]] }))));
  assert.equal(round.elements.length, 1);
  assert.deepEqual(round.elements[0].cuts, [[[-50, -50], [50, -50], [50, 50], [-50, 50]]]);
});

test('S360: i18n — klucze wpisywania długości/kąta i trybu Wytnij PL/EN, parytet', () => {
  const keys = ['pencil.target.new', 'pencil.target.cut', 'pencil.hud.cut', 'pencil.hud.polyTyped', 'pencil.hint.polyTyped',
    'pencil.hint.idleCut', 'pencil.hint.cut', 'pencil.err.cutOutside', 'pencil.err.cutEdge', 'pencil.err.cutOverlap',
    'pencil.err.cutFace', 'pencil.err.cutNoPanel', 'pencil.err.cutNotOnPanel', 'pencil.err.cutSoft', 'pencil.label.len', 'pencil.label.angle', 'pencil.undoCut'];
  const sameBoth = new Set(['pencil.label.len', 'pencil.label.angle']);
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
    if (!sameBoth.has(k)) assert.notEqual(pl, en, k + ' PL != EN');
  }
  assert.match(i18n.tIn('pencil.target.cut', 'pl'), /Wytnij/);
  assert.match(i18n.tIn('pencil.target.new', 'pl'), /Nowa płyta/);
  assert.match(i18n.tIn('pencil.target.cut', 'en'), /Cut/);
  assert.match(i18n.tIn('pencil.target.new', 'en'), /New panel/);
  assert.match(i18n.tIn('pencil.hud.cut', 'pl'), /\{n\}/);
  assert.match(i18n.tIn('pencil.hud.cut', 'pl'), /\{a\}/);
  assert.match(i18n.tIn('pencil.hud.polyTyped', 'pl'), /\{v\}/);
  assert.match(i18n.tIn('pencil.hint.polyTyped', 'pl'), /Esc/);
  assert.match(i18n.tIn('pencil.hint.polyTyped', 'en'), /Esc/);
  assert.match(i18n.tIn('pencil.hint.idleCut', 'pl'), /Zaznacz płytę/);
  assert.match(i18n.tIn('pencil.hint.idleCut', 'en'), /panel/i);
  assert.match(i18n.tIn('pencil.label.len', 'pl'), /\{l\} mm/);
  assert.match(i18n.tIn('pencil.label.angle', 'pl'), /\{a\}°/);
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S360: źródła — interaction/HUD, tryb Wytnij, geometria, schema, props, limity', () => {
  const src = readInteractionSrc();
  assert.match(src, /parseLineInput, placeNextPoint, normalizePencilTarget, validateCutPolygon, panelOutlinePoints, pointInPolygonStrict/);
  assert.match(src, /export function setPencilTarget\(target\)/);
  assert.match(src, /export function getPencilTarget\(\)/);
  assert.match(src, /b\.dataset\.pencilTarget = target/);
  assert.match(src, /setPencilTarget\(target\); \};/);
  assert.match(src, /pencilHudTargets = \{ new: mkT\('new'\), cut: mkT\('cut'\) \}/);
  assert.match(src, /i18nText\(t === 'cut' \? 'pencil\.target\.cut' : 'pencil\.target\.new'\)/);
  assert.match(src, /pencilHudTargetRow\.style\.display = pencilMode === 'poly' \? 'flex' : 'none'/);
  // wpisywanie długości/kąta w trybie Wielokąt
  assert.match(src, /const placed = last0 \? placeNextPoint\(last0, uv, p\.typed\) : null;/);
  assert.match(src, /const placed = lastPt \? placeNextPoint\(lastPt, p\.cursorUv \|\| hover \|\| \[lastPt\[0\] \+ 1, lastPt\[1\]\], p\.typed\) : null;/);
  assert.match(src, /function applyPolyTypedEnter\(\)/);
  assert.match(src, /if \(k === 'Escape' && pencil\.phase === 'poly' && pencil\.typed\)/);
  assert.match(src, /const next = typedAppend\(pencil\.typed, k, 'poly'\)/);
  assert.match(src, /function updatePencilLenLabel\(p, last, hover\)/);
  assert.match(src, /pencil-len-label/);
  assert.match(src, /i18nText\('pencil\.hint\.polyTyped'\)/);
  assert.match(src, /function applyPencilEnter\(\)/);
  // tryb Wytnij
  assert.match(src, /if \(pencilMode === 'poly' && pencilTarget === 'cut'\)/);
  assert.match(src, /pencilNotice = 'pencil\.err\.cutNoPanel'/);
  assert.match(src, /pencilNotice = 'pencil\.err\.cutNotOnPanel'/);
  assert.match(src, /pencilNotice = 'pencil\.err\.cutFace'/);
  assert.match(src, /function finishCutPolygon\(p, norm\)/);
  assert.match(src, /if \(p\.cut\) \{ finishCutPolygon\(p, norm\); return; \}/);
  assert.match(src, /el\.cuts = \(Array\.isArray\(el\.cuts\) \? el\.cuts : \[\]\)\.concat/);
  assert.match(src, /store\.pushUndo\(i18nText\('pencil\.undoCut'\)\)/);
  assert.match(src, /validateCutPolygon\(local, panelOutlinePoints\(el\), \(Array\.isArray\(el\.cuts\) \? el\.cuts : \[\]\)\.concat\(holes\)\)/);
  assert.match(src, /pencilNotice = 'pencil\.err\.cutSoft'/);
  assert.match(src, /if \(p\.cut\) \{/);
  // geometria + schema + props + scene
  const gs = read('public/js/scene-geometry.js');
  assert.match(gs, /export function addCutHolesToShape\(shape, el\)/);
  assert.match(gs, /addCutHolesToShape\(s, el\)/, 'płyta z ukośnym cięciem');
  assert.equal((gs.match(/^\s*addCutHolesToShape\(shape, el\);/gm) || []).length, 2, 'płyta poly + płyta z cutoutami');
  const scene = read('public/js/scene.js');
  assert.match(scene, /Array\.isArray\(el\.cuts\) && el\.cuts\.length/, 'scene.js wybiera geometrię z wycięciami');
  assert.match(read('public/js/project-schema.js'), /function normalizeCuts\(raw\)/);
  assert.match(read('public/js/project-schema.js'), /if \(raw\.cuts !== undefined\)/);
  assert.match(read('public/js/props.js'), /el\.cuts = el\.cuts\.map\(\(poly\)/);
  const appLines = readAppSrc().split('\n').length;
  const sceneLines = scene.split('\n').length;
  assert.ok(appLines < 5400, 'app.js ' + appLines + ' linii');
  assert.ok(sceneLines < 5450, 'scene.js ' + sceneLines + ' linii');
});
