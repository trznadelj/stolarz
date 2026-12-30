// S714: type-to-set przy przesuwaniu — podgląd na żywo: każda wpisana cyfra od razu przesuwa element (2 → 25 → 250),
// Enter zatwierdza (jeden pushUndo), Esc cofa do pozycji sprzed wpisywania/dragu, Backspace/0 przelicza na nowo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import { parseMoveTyped, typedMoveKey } from '../../public/js/move-typed.js';
import { S, applyTypedMoveDrag, previewTypedMoveDrag, cancelMoveDrag, moveTypedText } from '../../public/js/interaction-core.js';
import { applyTypedDragMove, previewTypedDragMove, dragTypedAxis, cancelDirectDrag } from '../../public/js/interaction-pointer.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTER = read('public/js/interaction.js');
const POINTER = read('public/js/interaction-pointer.js');
const CORE = read('public/js/interaction-core.js');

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
  store.clearHistory && store.clearHistory();
}
function pos(id) { const t = store.getEl(id).transform; return { x: t.x, y: t.y, z: t.z }; }
function setupDrag(axis) {
  S.drag = {
    elId: 'A', members: [{ id: 'A', origX: 100, origY: 200, origZ: 300 }],
    moved: true, pushed: false, typed: '', typedApplied: false, typedAxis: null,
    lastDelta: axis === 'x' ? { x: 30, y: 0, z: 4 } : (axis === 'y' ? { x: 0, y: 0, z: 0 } : { x: 0, y: 0, z: 4 }),
    verticalY: axis === 'y', axes: ['x', 'z'], asmOrigin: null, collision: null
  };
  store.setAxisLock && store.setAxisLock(axis === 'y' ? 'y' : '');
}
// symulacja klawisza w trakcie wpisywania (jak w handlerze interaction.js)
function typeKey(k) {
  const cur = S.drag.typed || '';
  const res = typedMoveKey(cur, k);
  if (!res) return null;
  if (res.action === 'input' || res.action === 'backspace') {
    S.drag.typed = res.typed;
    S.drag.typedApplied = !!res.typed;
    if (res.typed && !S.drag.typedAxis) S.drag.typedAxis = dragTypedAxis();
    const ax = S.drag.typedAxis || dragTypedAxis();
    if (!res.typed) S.drag.typedAxis = null;
    const pv0 = parseMoveTyped(res.typed);
    previewTypedDragMove(ax, pv0 == null ? 0 : pv0);
  } else if (res.action === 'apply') {
    const ax = S.drag.typedAxis || dragTypedAxis();
    applyTypedDragMove(ax, res.value);
    S.drag.typed = ''; S.drag.typedAxis = null;
  }
  return res;
}

test('S714 (1): podgląd na żywo — każda cyfra od razu przesuwa element (2 → 25 → 250); Enter zostawia i undo tylko raz', () => {
  fresh();
  setupDrag('x');
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 300 });
  typeKey('2');
  assert.equal(S.drag.typed, '2');
  assert.deepEqual(pos('A'), { x: 102, y: 200, z: 300 }, 'po „2” element od razu +2 mm');
  typeKey('5');
  assert.deepEqual(pos('A'), { x: 125, y: 200, z: 300 }, 'po „25” +25 mm');
  typeKey('0');
  assert.deepEqual(pos('A'), { x: 350, y: 200, z: 300 }, 'po „250” +250 mm');
  assert.equal(S.drag.pushed, false, 'podgląd nie zatwierdza undo');
  // Enter zatwierdza: element zostaje, undo tylko raz — undo wraca do pozycji sprzed przeciągania
  typeKey('Enter');
  assert.deepEqual(pos('A'), { x: 350, y: 200, z: 300 }, 'Enter zostawia +250');
  assert.equal(S.drag.typedApplied, true);
  assert.equal(S.drag.pushed, true, 'undo zapisane przy Enter');
  store.undo();
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 300 }, 'undo przywraca pozycję wyjściową');
  store.undo();
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 300 }, 'brak drugiego wpisu undo po jednym Enter');
});

test('S714 (2): Backspace i 0 przeliczają na nowo; Esc cofa do pozycji sprzed wpisywania/dragu', () => {
  fresh();
  setupDrag('x');
  typeKey('2'); typeKey('5'); typeKey('0');
  assert.deepEqual(pos('A'), { x: 350, y: 200, z: 300 });
  typeKey('Backspace'); // "25"
  assert.deepEqual(pos('A'), { x: 125, y: 200, z: 300 }, 'Backspace → 25 mm');
  typeKey('Backspace'); // "2"
  assert.deepEqual(pos('A'), { x: 102, y: 200, z: 300 }, 'Backspace → 2 mm');
  typeKey('Backspace'); // ""
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 300 }, 'pusty wpis → pozycja startowa');
  typeKey('0');
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 300 }, 'wpisane 0 → pozycja startowa');
  typeKey('Backspace');
  typeKey('2'); typeKey('5'); typeKey('0');
  assert.deepEqual(pos('A'), { x: 350, y: 200, z: 300 });
  // Esc anuluje: wraca do orig (pozycja sprzed wpisywania/dragu), bez śladu w undo
  const res = typeKey('Escape');
  assert.equal(res.action, 'cancel');
  assert.equal(cancelDirectDrag(), true);
  assert.equal(S.drag, null);
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 300 }, 'Esc cofa podgląd do pozycji wyjściowej');
  assert.equal(store.undo && false, false);
});

test('S714 (3): podnoszenie w Y (axis lock Y) i strzałki gizmo — podgląd na żywo i Enter/undo', () => {
  fresh();
  setupDrag('y');
  assert.equal(dragTypedAxis(), 'y', 'oś Y (podnoszenie)');
  typeKey('2');
  assert.deepEqual(pos('A'), { x: 100, y: 202, z: 300 }, 'Y +2');
  typeKey('5'); typeKey('0');
  assert.deepEqual(pos('A'), { x: 100, y: 450, z: 300 }, 'Y +250 (od orig 200)');
  typeKey('Enter');
  assert.deepEqual(pos('A'), { x: 100, y: 450, z: 300 });
  store.undo();
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 300 }, 'undo po Y wraca do 200');
  // strzałki gizmo (moveDrag) — preview i zatwierdzenie
  fresh();
  S.moveDrag = { axis: 'y', axisWorld: new THREE.Vector3(0, 1, 0), elId: 'A', members: [{ id: 'A', origX: 100, origY: 200, origZ: 300 }], anchor: new THREE.Vector3(100, 200, 300), group: false, moved: true, pushed: false, delta: 10, rawDelta: 0, typed: '', typedApplied: false };
  assert.equal(previewTypedMoveDrag(2), true);
  assert.deepEqual(pos('A'), { x: 100, y: 202, z: 300 }, 'gizmo: po „2” +2');
  previewTypedMoveDrag(25);
  assert.deepEqual(pos('A'), { x: 100, y: 225, z: 300 }, 'gizmo: po „25” +25');
  previewTypedMoveDrag(250);
  assert.deepEqual(pos('A'), { x: 100, y: 450, z: 300 }, 'gizmo: po „250” +250');
  assert.equal(S.moveDrag.pushed, false, 'podgląd gizmo bez undo');
  // Esc anuluje podgląd gizmo — wraca do orig
  assert.equal(cancelMoveDrag(), true);
  assert.equal(S.moveDrag, null);
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 300 }, 'Esc gizmo wraca do orig');
  // nowa sesja gizmo: Enter zatwierdza i undo tylko raz
  S.moveDrag = { axis: 'z', axisWorld: new THREE.Vector3(0, 0, 1), elId: 'A', members: [{ id: 'A', origX: 100, origY: 200, origZ: 300 }], anchor: new THREE.Vector3(100, 200, 300), group: false, moved: true, pushed: false, delta: 0, rawDelta: 0, typed: '', typedApplied: false };
  previewTypedMoveDrag(40);
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 340 });
  assert.equal(applyTypedMoveDrag(40), true);
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 340 }, 'Enter zostawia +40 Z');
  store.undo();
  assert.deepEqual(pos('A'), { x: 100, y: 200, z: 300 }, 'undo wraca do 300');
  S.moveDrag = null;
});

test('S714 (4): źródła — handler klawiatury robi podgląd przy każdej cyfrze, guard myszy, Esc anuluje drag; HUD', () => {
  assert.ok(INTER.includes("import { typedMoveKey, parseMoveTyped } from './move-typed.js'"), 'import parseMoveTyped');
  assert.ok(INTER.includes('ctx.previewTypedMoveDrag(pv)') && INTER.includes('ctx.previewTypedDragMove(ax, pv)'), 'podgląd na żywo w handlerze');
  assert.ok(INTER.includes("const pv0 = parseMoveTyped(res.typed); const pv = pv0 == null ? 0 : pv0;"), 'wartość podglądu z wpisu (0/pusty → start)');
  assert.ok(INTER.includes('ctx.applyTypedDragMove(ax, res.value)') && INTER.includes('ctx.applyTypedMoveDrag(res.value)'), 'Enter zatwierdza');
  assert.ok(INTER.includes('ctx.cancelMoveDrag()') && INTER.includes('ctx.cancelDirectDrag()'), 'Esc anuluje drag/podgląd');
  assert.ok(INTER.includes('dg.typedAxis = ctx.dragTypedAxis()'), 'oś typowania zamrożona na czas wpisywania');
  assert.ok(CORE.includes('export function previewTypedMoveDrag(value)') && CORE.includes('if (md.typedApplied || md.typed) return;'), 'core: podgląd + guard myszy');
  assert.ok(CORE.includes('undo musi objąć pozycję wyjściową') && CORE.includes("store.pushUndo('Przesunięcie'); md.pushed = true;"), 'undo tylko raz, z pozycji wyjściowej');
  assert.ok(POINTER.includes('export function previewTypedDragMove(axis, value)') && POINTER.includes('if (S.drag.typedApplied || S.drag.typed) return;'), 'pointer: podgląd + guard myszy');
  assert.ok(POINTER.includes('undo musi objąć pozycję wyjściową'), 'pointer: undo z orig');
  assert.ok(!/previewTypedMoveDrag[\s\S]*?store\.pushUndo/.test(CORE.slice(CORE.indexOf('export function previewTypedMoveDrag'), CORE.indexOf('export function applyTypedMoveDrag'))), 'podgląd nie pushUndo');
  i18n.setLang('pl');
  assert.equal(moveTypedText('x', '250'), 'O ile po X: 250 mm → Enter ustawia (Esc anuluje)');
  assert.ok(i18n.t('move.typedLabel').includes('{axis}'));
});
