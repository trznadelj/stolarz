// S348: uwaga 20261226-113653-d962 "Lodowka: drzwi otwierane na druga strone" (Mieszkanie w bloku)
// Lodowka (dekoracja 'lodowka') stoi przy scianie x=3840 na koncu aneksu; w Mieszkaniu ma miec zawiasy
// po lewej stronie (od strony pokoju, tam gdzie sciana jest wolna), a uchwyty po prawej (od strony ciagu).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import { applianceGroup } from '../../public/js/appliances.js';
import { MIESZKANIE_FURNISH } from '../../public/js/rooms-data.js';
import { readAppSrc } from './app-src.mjs';

const handleXs = (extra) => {
  const g = new THREE.Group();
  applianceGroup(Object.assign({ appliance: 'fridge', width: 600, height: 1800, depth: 650 }, extra), g);
  const xs = [];
  g.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.type === 'CylinderGeometry') xs.push(o.position.x); });
  return xs;
};

test('S348: lodowka wolnostojaca — domyslnie uchwyty po lewej, hingeSide=left po prawej', () => {
  assert.deepEqual(handleXs({}), [-250, -250]);
  assert.deepEqual(handleXs({ hingeSide: 'right' }), [-250, -250]);
  assert.deepEqual(handleXs({ hingeSide: 'left' }), [250, 250]);
});

test('S348: Mieszkanie w bloku — lodowka ma zawiasy po lewej (uchwyty od ciagu)', () => {
  const f = MIESZKANIE_FURNISH.find((x) => x.dec === 'lodowka');
  assert.ok(f, 'lodowka w MIESZKANIU_FURNISH');
  assert.equal(f.hingeSide, 'left');
});

test('S348: placeDecoration kopiuje hingeSide z opisu dekoracji', () => {
  const src = readAppSrc();
  assert.match(src, /'faucetMount', 'hingeSide', 'catWalk', 'catWalkArea', 'tvNews'\]\.forEach/);
});
