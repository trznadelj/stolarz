// S699: type-to-set podczas przesuwania — liczba + Enter = dokładne przesunięcie w mm wzdłuż osi (X/Y/Z), także podnoszenie w Y.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import { parseMoveTyped, typedMoveKey } from '../../public/js/move-typed.js';
import { S, applyTypedMoveDrag, moveTypedText } from '../../public/js/interaction-core.js';
import { applyTypedDragMove, dragTypedAxis, cancelDirectDrag } from '../../public/js/interaction-pointer.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTER = read('public/js/interaction.js');
const POINTER = read('public/js/interaction-pointer.js');
const CORE = read('public/js/interaction-core.js');
const NUM = read('public/js/move-numeric.js');

function fresh() {
  resetStore(store);
  i18n.setLang('pl');
  store.setWorkMode('furniture');
  store.setTool('move');
  store.setAxisLock && store.setAxisLock('');
  store.setSelectedId(null);
  store.setMultiSelect([]);
  store.setPickedGroup(false);
  S.drag = null; S.moveDrag = null;
  store.state.elements = [
    { id: 'A', type: 'panel', name: 'A', width: 400, height: 400, thickness: 18, transform: { x: 100, y: 200, z: 300, rx: 0, ry: 0, rz: 0 } },
    { id: 'B', type: 'panel', name: 'B', width: 400, height: 400, thickness: 18, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } }
  ];
}
function pos(id) { const t = store.getEl(id).transform; return { x: t.x, y: t.y, z: t.z }; }

test('S699 (1): typedMoveKey + parseMoveTyped — cyfry, minus, kropka, Backspace, Enter apply, Esc cancel', () => {
  let r = typedMoveKey('', '2'); assert.equal(r.action, 'input'); assert.equal(r.typed, '2');
  r = typedMoveKey('2', '5'); assert.equal(r.typed, '25');
  r = typedMoveKey('25', '0'); assert.equal(r.typed, '250');
  r = typedMoveKey('250', 'Enter'); assert.equal(r.action, 'apply'); assert.equal(r.value, 250, 'Enter → 250 mm');
  r = typedMoveKey('', '-'); assert.equal(r.typed, '-');
  r = typedMoveKey('-', '5'); assert.equal(r.typed, '-5');
  r = typedMoveKey('-5', '.'); assert.equal(r.typed, '-5.');
  r = typedMoveKey('-5.', '5'); assert.equal(r.typed, '-5.5');
  r = typedMoveKey('-5.5', 'Enter'); assert.equal(r.action, 'apply'); assert.equal(r.value, -5.5);
  r = typedMoveKey('250', 'Backspace'); assert.equal(r.typed, '25');
  r = typedMoveKey('', 'Enter'); assert.equal(r.action, 'noop');
  r = typedMoveKey('-', 'Enter'); assert.equal(r.action, 'noop');
  r = typedMoveKey('250', 'Escape'); assert.equal(r.action, 'cancel');
  r = typedMoveKey('', 'Escape'); assert.equal(r.action, 'cancel');
  r = typedMoveKey('250', 'x'); assert.equal(r.action, 'swallow', 'X w trakcie wpisywania nie przełącza narzędzia');
  r = typedMoveKey('250', 'a'); assert.equal(r, null);
  // parser
  assert.equal(parseMoveTyped('250'), 250);
  assert.equal(parseMoveTyped('-150'), -150);
  assert.equal(parseMoveTyped('12,5'), 12.5);
  assert.equal(parseMoveTyped('0'), 0);
  assert.equal(parseMoveTyped('999999'), 50000, 'limit ±50000');
  assert.equal(parseMoveTyped(''), null);
  assert.equal(parseMoveTyped('-'), null);
  assert.equal(parseMoveTyped('abc'), null);
});

test('S699 (2): przeciąganie mebla + wpis 250 + Enter → dokładnie +250 mm wg osi (X/Y/Z); Esc cofa, Backspace kasuje', () => {
  fresh();
  // symulacja przeciągania po X (osi dominanty X)
  S.drag = { elId: 'A', members: [{ id: 'A', origX: 100, origY: 200, origZ: 300 }], moved: true, pushed: false, typed: '', typedApplied: false, lastDelta: { x: 30, y: 0, z: 4 }, verticalY: false, axes: ['x', 'z'], asmOrigin: null, collision: null };
  assert.equal(dragTypedAxis(), 'x', 'oś dominująca z ruchu = X');
  // wpisanie "250" + Enter (to, co robi handler klawiatury w interaction.js)
  let typed = '';
  for (const k of ['2', '5', '0']) { typed = typedMoveKey(typed, k).typed; S.drag.typed = typed; }
  assert.equal(S.drag.typed, '250');
  const res = typedMoveKey(S.drag.typed, 'Enter');
  assert.equal(res.action, 'apply'); assert.equal(res.value, 250);
  assert.equal(applyTypedDragMove(dragTypedAxis(), res.value), true);
  assert.deepEqual(pos('A'), { x: 350, y: 200, z: 300 }, 'przesunięcie +250 po X (bez zmiany Y/Z)');
  assert.deepEqual(pos('B'), { x: 0, y: 0, z: 0 }, 'inny element nietknięty');
  assert.equal(S.drag.typedApplied, true, 'po Enter mysz nie nadpisuje wpisanego dystansu');
  // drugi wpis na tej samej sesji drag: -50 po Y (podnoszenie) — nadpisuje pozycję od orig
  assert.equal(applyTypedDragMove('y', -50), true);
  assert.deepEqual(pos('A'), { x: 100, y: 150, z: 300 }, 'po Y -50 → dokładnie 150 (od orig 200)');
  assert.equal(applyTypedDragMove('z', 25), true);
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 325 }, 'po Z +25');
  // Esc (pusty wpis) anuluje całe przeciąganie — pozycje wracają do orig
  assert.equal(cancelDirectDrag(), true);
  assert.equal(S.drag, null);
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 300 }, 'Esc przywraca pozycję wyjściową');
  // podnoszenie w Y z blokadą osi Y: dragTypedAxis() = 'y' (nawet gdy ruch w pionie ekranu)
  S.drag = { elId: 'A', members: [{ id: 'A', origX: 100, origY: 200, origZ: 300 }], moved: true, pushed: false, typed: '', typedApplied: false, lastDelta: { x: 0, y: 0, z: 0 }, verticalY: true, axes: ['x', 'z'], asmOrigin: null };
  store.setAxisLock && store.setAxisLock('y');
  assert.equal(dragTypedAxis(), 'y', 'podnoszenie: axis lock Y → oś Y');
  assert.equal(applyTypedDragMove('y', 250), true);
  assert.deepEqual(pos('A'), { x: 100, y: 450, z: 300 }, 'podniesienie o 250 mm w Y');
  cancelDirectDrag();
  S.drag = null;
});

test('S699 (3): strzałki gizmo (moveDrag) — wpis liczby + Enter ustawia dystans na osi strzałki; HUD pokazuje „O ile…”', () => {
  fresh();
  S.moveDrag = { axis: 'y', axisWorld: new THREE.Vector3(0, 1, 0), elId: 'A', members: [{ id: 'A', origX: 100, origY: 200, origZ: 300 }], anchor: new THREE.Vector3(100, 200, 300), group: false, moved: true, pushed: false, delta: 10, rawDelta: 0, typed: '250', typedApplied: false };
  assert.equal(applyTypedMoveDrag(250), true);
  assert.deepEqual(pos('A'), { x: 100, y: 450, z: 300 }, 'Y +250 z wpisu');
  assert.equal(S.moveDrag.typedApplied, true);
  assert.equal(S.moveDrag.delta, 250);
  assert.equal(applyTypedMoveDrag(-300), true);
  assert.deepEqual(pos('A'), { x: 100, y: -100, z: 300 }, 'Y -300 (dokładnie od orig)');
  // zły dystans / brak sesji
  assert.equal(applyTypedMoveDrag(NaN), false);
  S.moveDrag = null;
  assert.equal(applyTypedMoveDrag(100), false, 'bez aktywnego dragu → false');
  // HUD
  i18n.setLang('pl');
  assert.equal(moveTypedText('y', '250'), 'O ile po Y: 250 mm → Enter ustawia (Esc anuluje)');
  assert.ok(moveTypedText('x', '150').toLowerCase().includes('o ile') && moveTypedText('x', '150').includes('Enter'));
  i18n.setLang('en');
  assert.equal(moveTypedText('z', '150'), 'How far along Z: 150 mm → Enter (Esc cancels)');
  i18n.setLang('pl');
});

test('S699 (4): źródła i i18n — handler klawiatury (capture), HUD, pole „O ile” (num-sheet) bez zmian', () => {
  assert.ok(INTER.includes("import { typedMoveKey, parseMoveTyped } from './move-typed.js'"), 'import typedMoveKey');
  assert.ok(INTER.includes("const md = S.moveDrag, dg = S.drag;"), 'handler obserwuje oba dragi');
  assert.ok(INTER.includes('ctx.applyTypedDragMove(ax, res.value)'), 'Enter → applyTypedDragMove (przeciąganie mebla)');
  assert.ok(INTER.includes('ctx.applyTypedMoveDrag(res.value)'), 'Enter → applyTypedMoveDrag (strzałki)');
  assert.ok(INTER.includes('ctx.cancelDirectDrag()'), 'Esc anuluje przeciąganie');
  assert.ok(INTER.includes("ctx.showTypedHint(res.typed ? ctx.moveTypedText(ax, res.typed) : '')"), 'HUD wpisywania dla przeciągania');
  assert.ok(POINTER.includes('export function dragTypedAxis()') && POINTER.includes('export function applyTypedDragMove(axis, value)') && POINTER.includes('export function cancelDirectDrag()'));
  assert.ok(POINTER.includes('S.drag.typedApplied = true') && POINTER.includes('if (S.drag.typedApplied || S.drag.typed) return;'), 'po Enter/wpisywaniu mysz nie nadpisuje');
  assert.ok(POINTER.includes('S.drag.lastDelta = { x: sdx * tFinal, y: sdy * tFinal, z: sdz * tFinal }; S.drag.verticalY = verticalY;'), 'zapis osi dominującej / podnoszenia Y');
  assert.ok(CORE.includes('export function applyTypedMoveDrag(value)') && CORE.includes('export function moveTypedText(axis, typed)'));
  assert.ok(CORE.includes("md.typed ? '<div") && CORE.includes('moveTypedText(md.axis, md.typed)'), 'HUD bąbelka gizmo z wpisanym dystansem');
  assert.ok(NUM.includes('export function openMoveDistanceInput') && NUM.includes("MOVE_DIST_FIELD_ID = 'move-dist'"), 'pole „O ile” (num-sheet/desktop) nadal istnieje');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  assert.ok(i18n.t('move.typedLabel').includes('{axis}') && i18n.t('move.typedSuffix').includes('Enter'));
});
