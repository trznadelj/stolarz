// S282: refaktor public/js/scene.js faza 1 — wyciagniete moduly pomocnicze (bez zmian zachowania).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const JS = path.join(ROOT, 'public', 'js');
const read = (f) => fs.readFileSync(path.join(JS, f), 'utf8');
const SCENE = read('scene.js');

const MODULES = [
  { file: 'scene-camera-helpers.js', exports: ['makeOrthoCam', 'orthoBasis', 'zoomOrthoToCursor'] },
  { file: 'scene-dims.js', exports: ['makeTextSprite', 'dimensionLine', 'buildDimensionGroup', 'buildRoomDims', 'buildFurnitureDims'], used: ['makeTextSprite', 'buildDimensionGroup', 'buildRoomDims', 'buildFurnitureDims'] },
  { file: 'scene-mesh-helpers.js', exports: ['tintCollidingGroup', 'bodyBox'] }
];

test('S282: moduly pomocnicze scene.js istnieja i eksportuja przeniesione funkcje', () => {
  for (const m of MODULES) {
    const src = read(m.file);
    for (const fn of m.exports) {
      assert.match(src, new RegExp('export function ' + fn + '\\('), m.file + ': brak eksportu ' + fn);
    }
  }
});

test('S282: scene.js importuje przeniesione funkcje z modulow', () => {
  for (const m of MODULES) {
    assert.ok(SCENE.includes("from './" + m.file + "'"), 'scene.js: brak importu ' + m.file);
    for (const fn of (m.used || m.exports)) {
      assert.ok(SCENE.includes(fn), 'scene.js: brak uzycia ' + fn);
    }
  }
});

test('S282: przeniesione funkcje nie zostaly zduplikowane w scene.js', () => {
  assert.ok(!/function makeOrthoCam\(/.test(SCENE));
  assert.ok(!/function zoomOrthoToCursor\(/.test(SCENE));
  assert.ok(!/function makeTextSprite\(/.test(SCENE));
  assert.ok(!/function buildFurnitureDims\(/.test(SCENE));
  assert.ok(!/function tintCollidingGroup\(/.test(SCENE));
  assert.ok(!/function bodyBox\(/.test(SCENE));
});

test('S282: scene.js jest mniejszy niz przed refaktorem (ponizej 5800 linii)', () => {
  const lines = SCENE.split(/\r?\n/).length;
  assert.ok(lines < 5800, 'scene.js ma ' + lines + ' linii (oczekiwano < 5800; przed: 5925)');
});
