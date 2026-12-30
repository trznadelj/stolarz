// S574: komendy ruchu (up/down/left/right/far/near, move, pos) przesuwaja cale zaznaczenie jak drag mebla:
// (1) grupa (pickedGroup) -> wszystkie elementy grupy, (2) multiSelect -> wszystkie zaznaczone, (3) pojedynczy -> jak dotad.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import { selectionMoveIds, translateSelection } from '../../public/js/ai-selection.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const APP_SRC = read('public/app.js');
const CMD = read('public/js/app-command.js');
const AISEL = read('public/js/ai-selection.js');

function panel(id, x, z, gid) {
  const el = { id, type: 'panel', name: id, width: 600, height: 720, thickness: 18, transform: { x: x || 0, y: 0, z: z || 0, rx: 0, ry: 0, rz: 0 } };
  if (gid) el.groupId = gid;
  return el;
}
function setupState() {
  const st = store.emptyState('s574');
  st.elements = [
    panel('a', 0, 0, 'g1'), panel('b', 100, 0, 'g1'), panel('c', 200, 0, 'g1'),
    panel('d', 1000, 0), panel('e', 1200, 0), panel('f', 3000, 0)
  ];
  st.groups = [{ id: 'g1', name: 'Szafka', assembly: { origin: { x: 0, y: 0, z: 0 }, rotation: 0 } }];
  store.setState(st);
  store.setSelectedId(null);
  store.setMultiSelect([]);
  store.setPickedGroup(true);
}

test('S574: grupa (pickedGroup) — selectionMoveIds i translateSelection przesuwaja wszystkie elementy grupy + origin zestawu', () => {
  setupState();
  store.setSelectedId('a');
  store.setPickedGroup(true);
  assert.deepEqual(selectionMoveIds(), ['a', 'b', 'c'].sort((x, y) => (['a','b','c'].indexOf(x) - ['a','b','c'].indexOf(y))) || [], 'calа grupa');
  const n = translateSelection(10, 20, 30);
  assert.equal(n, 3);
  for (const id of ['a', 'b', 'c']) {
    const t = store.getEl(id).transform;
    assert.equal(t.x, (id === 'a' ? 0 : id === 'b' ? 100 : 200) + 10, id + ' x');
    assert.equal(t.y, 20); assert.equal(t.z, 30);
  }
  assert.deepEqual(store.getGroup('g1').assembly.origin, { x: 10, y: 20, z: 30 }, 'origin zestawu przesuniety raz');
  assert.equal(store.getEl('d').transform.x, 1000, 'obcy element nietkniety');
});

test('S574: multiSelect — przesuwa wszystkie zaznaczone elementy (nie tylko selectedId)', () => {
  setupState();
  store.setSelectedId('d');
  store.setMultiSelect(['d', 'e']);
  assert.deepEqual(selectionMoveIds(), ['d', 'e']);
  const n = translateSelection(0, 0, 50);
  assert.equal(n, 2);
  assert.equal(store.getEl('d').transform.z, 50);
  assert.equal(store.getEl('e').transform.z, 50);
  assert.equal(store.getEl('f').transform.z, 0, 'niezaznaczony nietkniety');
});

test('S574: pojedynczy zaznaczony bez grupy — jak dotad (jeden element)', () => {
  setupState();
  store.setSelectedId('f');
  assert.deepEqual(selectionMoveIds(), ['f']);
  assert.equal(translateSelection(5, 0, 0), 1);
  assert.equal(store.getEl('f').transform.x, 3005);
  assert.equal(store.getEl('d').transform.x, 1000);
  store.setSelectedId(null);
  assert.equal(translateSelection(5, 0, 0), 0, 'brak zaznaczenia -> 0');
});

test('S574: app-command — up/down/left/right/far/near uzywaja translateSelection (nie modyfikuja el.transform bezposrednio)', () => {
  const i = CMD.indexOf("if (['up', 'down', 'left', 'right', 'far', 'near'].indexOf(cmd) >= 0)");
  assert.ok(i > 0, 'blok komend ruchu istnieje');
  const block = CMD.slice(i, i + 2600);
  assert.match(block, /translateSelection\(vec\.x, vec\.y, vec\.z\)/, 'ruch przez translateSelection');
  assert.match(block, /store\.pushUndo\('Przesunięcie'\)/, 'undo jak przy move/drag');
  assert.ok(!/el\.transform\.x = store\.round\(el\.transform\.x \+ vec\.x/.test(block), 'brak starego recznego przesuwania pojedynczego el');
  // move i pos nadal przez translateSelection (wiec tez respektuja zaznaczenie)
  const mv = CMD.indexOf("if (cmd === 'move' || cmd === 'mv')");
  assert.match(CMD.slice(mv, mv + 600), /translateSelection\(dx, dy, dz\)/);
  const pos = CMD.indexOf("if (cmd === 'pos' || cmd === 'at')");
  assert.match(CMD.slice(pos, pos + 700), /translateSelection\(dx, dy, dz\)/);
});

test('S574: ai-selection — selectionMoveIds uwzglednia multiSelect i grupe; translateSelection przesuwa origin kazdej ruszonej grupy', () => {
  assert.match(AISEL, /Array\.isArray\(store\.multiSelect\) \? store\.multiSelect : \[\]/);
  assert.match(AISEL, /if \(uniq\.length > 1\) return uniq;/);
  assert.match(AISEL, /if \(el\.groupId && store\.pickedGroup\)/);
  assert.match(AISEL, /gids\.forEach\(\(gid\) => \{/);
  // app.js podaje translateSelection do createRunCommand (ctx) — komendy korzystaja z tej samej funkcji
  const ctxIdx = APP_SRC.indexOf('createRunCommand({');
  assert.ok(ctxIdx > 0 && APP_SRC.slice(ctxIdx, ctxIdx + 900).includes('translateSelection'), 'createRunCommand dostaje translateSelection');
});
