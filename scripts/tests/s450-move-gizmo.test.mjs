// S450: trojwymiarowe strzalki przesuwania (X/Y/Z) przy zaznaczeniu elementu/grupy.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import * as moveGizmo from '../../public/js/move-gizmo.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const CORE = read('public/js/interaction-core.js');
const POINTER = read('public/js/interaction-pointer.js');
const FACADE = read('public/js/interaction.js');

function orthoCam() {
  const cam = new THREE.OrthographicCamera(-500, 500, 500, -500, 0.1, 2000);
  cam.position.set(0, 0, 1000);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

test('S450: geometria strzalek — 3 osie (X czerwona, Y zielona, Z niebieska) z piasta i szerszym chwytem dotykowym', () => {
  const anchor = new THREE.Vector3(10, 20, 30);
  const g = moveGizmo.createMoveGizmo({ anchor, members: [] }, { elId: 'el-1' });
  assert.equal(g.group.name, 'move-gizmo');
  assert.equal(g.specs.length, 3, '3 strzalki: X/Y/Z');
  assert.deepEqual(g.specs.map((s) => s.axis), ['x', 'y', 'z']);
  assert.equal(moveGizmo.MOVE_AXIS_COLORS.x, 0xef4444, 'X czerwona');
  assert.equal(moveGizmo.MOVE_AXIS_COLORS.y, 0x22c55e, 'Y zielona');
  assert.equal(moveGizmo.MOVE_AXIS_COLORS.z, 0x3b82f6, 'Z niebieska');
  const hub = g.group.children.find((c) => c.userData && c.userData.moveHub);
  assert.ok(hub && hub.position.distanceTo(anchor) < 1e-6, 'piasta w punkcie zaczepienia');
  const meshes = g.meshes.filter((m) => m.userData.moveHandle);
  assert.equal(meshes.length, 9, '3 osie x (trzon + grot + chwyt) = 9 meshy');
  ['x', 'y', 'z'].forEach((axis) => {
    const list = meshes.filter((m) => m.userData.moveAxis === axis);
    assert.equal(list.length, 3, axis + ': trzon/grot/chwyt');
    assert.ok(list.every((m) => m.userData.moveEl === 'el-1'), axis + ': przypisane do elementu');
    assert.ok(list.every((m) => !m.userData.gizmoHandle), axis + ': NIE koliduje z resize-gizmo (brak gizmoHandle)');
    assert.ok(list.every((m) => m.renderOrder >= 2599), axis + ': renderowane ponad resize-gizmo');
    const arrow = list[0].parent;
    assert.ok(arrow.position.distanceTo(anchor) < 1e-6, axis + ': strzalka startuje w punkcie zaczepienia');
    const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(arrow.quaternion).normalize();
    const want = moveGizmo.moveAxisVec(axis);
    assert.ok(dir.dot(want) > 0.999, axis + ': grot wskazuje os ' + axis);
    const pick = list.find((m) => m.userData.movePick);
    assert.ok(pick && pick.geometry.parameters.radiusTop === moveGizmo.MOVE_PICK_R, axis + ': szerszy walec chwytu (dotyk)');
    assert.ok(pick.material.colorWrite === false, axis + ': walec chwytu niewidoczny');
  });
  // rozmiar strzalek: dluzsze od strzalek rozciagania (40-92 mm)
  assert.ok(moveGizmo.MOVE_LEN >= 100, 'dlugosc strzalki przesuwania >= 100 mm');
});

test('S450: moveTargetInfo — element, grupa (środek bryły), ukryte przy multi-select', () => {
  const a = { id: 'a', type: 'panel', width: 100, height: 80, thickness: 18, groupId: 'g1', transform: { x: 50, y: 40, z: 0 } };
  const b = { id: 'b', type: 'panel', width: 100, height: 80, thickness: 18, groupId: 'g1', transform: { x: 150, y: 40, z: 0 } };
  const c = { id: 'c', type: 'cabinet', groupId: 'g1', transform: { x: 100, y: 150, z: 0 } };
  const d = { id: 'd', type: 'panel', width: 50, height: 50, thickness: 18, groupId: 'other', transform: { x: 0, y: 0, z: 0 } };
  const els = [a, b, c, d];
  assert.equal(moveGizmo.moveTargetInfo(null, els, false), null, 'brak elementu → null');
  const single = moveGizmo.moveTargetInfo(a, els, false, { multiSelect: ['a'] });
  assert.ok(single && !single.group && single.members.length === 1, 'pojedynczy element');
  assert.deepEqual([single.anchor.x, single.anchor.y, single.anchor.z], [50, 40, 0], 'punkt zaczepienia = środek elementu');
  assert.equal(moveGizmo.moveTargetInfo(a, els, false, { multiSelect: ['a', 'b'] }), null, 'multi-select (bez grupy) → strzalki ukryte');
  // grupa: pickedGroup + multiSelect wszystkich członków nadal pokazuje na grupie
  const boxOf = (id) => {
    if (id === 'a') return new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(100, 80, 20));
    if (id === 'b') return new THREE.Box3(new THREE.Vector3(100, 0, 0), new THREE.Vector3(200, 80, 20));
    if (id === 'c') return new THREE.Box3(new THREE.Vector3(50, 80, 0), new THREE.Vector3(150, 200, 40));
    return new THREE.Box3();
  };
  const grp = moveGizmo.moveTargetInfo(a, els, true, { multiSelect: ['a', 'b', 'c'], boxOf });
  assert.ok(grp && grp.group, 'grupa → jedno gizmo na grupie');
  assert.deepEqual(grp.members.map((m) => m.id).sort(), ['a', 'b', 'c'], 'członkowie grupy (bez innych grup)');
  assert.deepEqual([grp.anchor.x, grp.anchor.y, grp.anchor.z], [100, 100, 20], 'środek bryły grupy');
});

test('S450: axis drag delta — projekcja osi na ekran zamienia ruch myszy w mm tylko wzdłuż osi', () => {
  const cam = orthoCam();
  const rect = { width: 1000, height: 1000 };
  const anchor = new THREE.Vector3(0, 0, 0);
  const base = { cam, rect, anchor, startX: 500, startY: 500, wpp: 1 };
  const dx = moveGizmo.moveDeltaAlongAxis(Object.assign({}, base, { axisWorld: moveGizmo.moveAxisVec('x'), x: 600, y: 500 }));
  assert.ok(Math.abs(dx - 100) < 0.05, 'X: 100 px w prawo = +100 mm: ' + dx);
  const dxUp = moveGizmo.moveDeltaAlongAxis(Object.assign({}, base, { axisWorld: moveGizmo.moveAxisVec('x'), x: 600, y: 400 }));
  assert.ok(Math.abs(dxUp - 100) < 0.05, 'X ignoruje ruch w pionie: ' + dxUp);
  const dy = moveGizmo.moveDeltaAlongAxis(Object.assign({}, base, { axisWorld: moveGizmo.moveAxisVec('y'), x: 500, y: 400 }));
  assert.ok(Math.abs(dy - 100) < 0.05, 'Y: 100 px w gore = +100 mm: ' + dy);
  const dv = moveGizmo.moveDeltaAlongAxis(Object.assign({}, base, { axisWorld: moveGizmo.moveAxisVec('y'), x: 500, y: 500 }));
  assert.equal(dv, 0, 'brak ruchu = 0');
  // oś patrzy w kamerę (Z): rzut to punkt → fallback na worldUnitsPerPixel z ruchem poziomym
  const dz = moveGizmo.moveDeltaAlongAxis(Object.assign({}, base, { axisWorld: moveGizmo.moveAxisVec('z'), wpp: 2, x: 550, y: 500 }));
  assert.ok(Math.abs(dz - 100) < 0.05, 'Z (w kamerę): 50 px * 2 mm/px = 100 mm: ' + dz);
});

test('S450: blokada osi i snap do siatki (jak przy zwykłym przesuwaniu)', () => {
  assert.deepEqual(moveGizmo.moveOffsetForAxis('x', 40), { x: 40, y: 0, z: 0 }, 'tylko X');
  assert.deepEqual(moveGizmo.moveOffsetForAxis('y', -15), { x: 0, y: -15, z: 0 }, 'tylko Y');
  assert.deepEqual(moveGizmo.moveOffsetForAxis('z', 7), { x: 0, y: 0, z: 7 }, 'tylko Z');
  assert.deepEqual(moveGizmo.moveOffsetForAxis('x', 0), { x: 0, y: 0, z: 0 }, 'zero');
  const s1 = moveGizmo.resolveMoveAxisDelta({ rawDelta: 37, orig: 0, gridSize: 10 });
  assert.equal(s1.delta, 40, '0 + 37 → 40 (siatka 10)');
  assert.equal(s1.snapped, true);
  const s2 = moveGizmo.resolveMoveAxisDelta({ rawDelta: 37, orig: 15, gridSize: 10 });
  assert.equal(s2.delta, 35, '15 + 37 = 52 → 50, delta 35');
  const s3 = moveGizmo.resolveMoveAxisDelta({ rawDelta: 37.4, orig: 0, gridSize: 0 });
  assert.equal(s3.delta, 37.4, 'brak siatki → bez zaokraglania');
  assert.equal(s3.snapped, false);
  assert.equal(moveGizmo.resolveMoveAxisDelta({ rawDelta: -37, orig: 0, gridSize: 10 }).delta, -40, 'ujemny ruch: -40');
});

test('S450: integracja — scene buduje strzalki w Meblu/Pokoju, pointer obsluguje hover/przeciaganie/undo', () => {
  assert.ok(SCENE.includes("from './move-gizmo.js'") && SCENE.includes('createMoveGizmo(minfo') && SCENE.includes('moveTargetInfo(el, store.state.elements, store.pickedGroup'), 'scene: gizmo przesuwania w updateHandles');
  assert.ok(SCENE.includes("if (gizmoOk && store.tool === 'move')") && SCENE.includes('multiSelect: store.multiSelect'), 'scene: tylko narzedzie Przesun, szanuje multi-select');
  assert.ok(CORE.includes('export function pickMoveHandle') && CORE.includes('export function updateMoveHover') && CORE.includes('export function clearMoveHover'), 'core: hover strzalek');
  assert.ok(CORE.includes('export function startMoveDrag') && CORE.includes('export function handleMoveDrag') && CORE.includes('export function finishMoveDrag') && CORE.includes('export function cancelMoveDrag'), 'core: drag strzalek');
  assert.ok(CORE.includes("S.moveDrag.pushed") === false && CORE.includes("if (!md.pushed) { store.pushUndo('Przesunięcie'); md.pushed = true; }"), 'undo raz na poczatku przeciagania');
  assert.ok(CORE.includes('resolveMoveAxisDelta({ rawDelta, orig: origVal, gridSize: store.gridSize })'), 'grid snap w trakcie przeciagania');
  assert.ok(CORE.includes('moveDeltaAlongAxis({ cam: md.cam, rect, anchor: md.anchor'), 'delta po osi z rzutu na ekran');
  assert.ok(POINTER.includes('pickMoveHandle(e)') && POINTER.indexOf('pickGizmoHandle(e)') < POINTER.indexOf('pickMoveHandle(e)'), 'pointer: resize-gizmo ma priorytet przed strzalkami ruchu (S463)');
  assert.ok(POINTER.includes('if (S.moveDrag) { handleMoveDrag(e); return; }'), 'pointer: ruch w trakcie przeciagania strzalki');
  assert.ok(POINTER.includes('if (S.moveDrag) {') && POINTER.includes('const moved = finishMoveDrag();'), 'pointer: puszczenie konczy przesuwanie');
  assert.ok(POINTER.includes('updateMoveHover(e)'), 'pointer: hover w onPointerMove');
  assert.ok(FACADE.includes('if (S.moveDrag) ctx.cancelMoveDrag();'), 'facade: pointercancel anuluje przesuwanie');
  assert.ok(FACADE.includes("if (!S.moveDrag || e.key !== 'Escape') return;"), 'facade: Esc anuluje przesuwanie');
});
