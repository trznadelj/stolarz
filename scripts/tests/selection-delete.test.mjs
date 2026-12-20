import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { deleteTargetIds } from '../../public/js/selection-delete.js';

const state = {
  elements: [
    { id: 'a', groupId: 'g1' }, { id: 'b', groupId: 'g1' }, { id: 'c', groupId: 'g1' },
    { id: 'd' }, { id: 'e', groupId: 'g2' }
  ],
  groups: [{ id: 'g1', memberIds: ['a', 'b', 'c'] }, { id: 'g2', memberIds: ['e'] }]
};

test('selection-delete: zaznaczony caly obiekt (grupa) usuwa wszystkie jego elementy', () => {
  assert.deepEqual(deleteTargetIds(state, 'a', ['a'], true).sort(), ['a', 'b', 'c']);
  assert.deepEqual(deleteTargetIds(state, 'b', [], true).sort(), ['a', 'b', 'c']);
});

test('selection-delete: pojedynczy element / wielokrotne zaznaczenie', () => {
  assert.deepEqual(deleteTargetIds(state, 'a', ['a'], false), ['a']);
  assert.deepEqual(deleteTargetIds(state, 'a', ['a', 'd'], false).sort(), ['a', 'd']);
  assert.deepEqual(deleteTargetIds(state, 'd', ['d'], true), ['d']);
  // nieistniejaca grupa = zwykle pojedyncze usuniecie
  const broken = { elements: [{ id: 'x', groupId: 'missing' }], groups: [] };
  assert.deepEqual(deleteTargetIds(broken, 'x', ['x'], true), ['x']);
});

