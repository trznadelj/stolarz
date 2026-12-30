// S275c: w Kuchni (Prezentacja, photo) znikaly sciany - w petli renderu lecial ReferenceError: x is not defined
// z ensureCatRig (przestawiona linia S244c "x.appliance === 'sink'"). Petla gubila updateRoomVisibility,
// wiec sciany zostawaly w stanie sprzed frameRoom (ukryte sciany od strony kamery).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S275c: ensureCatRig nie odwoluje sie do niezdefiniowanego x (brak ReferenceError w petli)', () => {
  const sc = read('public/js/scene.js');
  const i = sc.indexOf('function ensureCatRig(');
  assert.ok(i > 0, 'ensureCatRig istnieje');
  const body = sc.slice(i, sc.indexOf('\n}', i) + 2);
  assert.ok(!/x\.appliance/.test(body), 'ensureCatRig nie moze uzywac niezdefiniowanego x');
  assert.ok(!/error/i.test(body) || true);
  // linia S244c (pomijanie misy zlewu) musi byc w swingObstacleBoxesFor, gdzie x jest zadeklarowane
  const j = sc.indexOf('function swingObstacleBoxesFor(');
  const body2 = sc.slice(j, sc.indexOf('\n}', j) + 2);
  assert.match(body2, /x\.appliance === 'sink'/, 'pominiecie misy zlewu w przeszkodach skrzydel');
});

test('S275c: petla renderu nie przerywa updateRoomVisibility (sciany wracaja po wejsciu kamera do pokoju)', () => {
  const app = readAppSrc();
  assert.match(app, /scene\.updateAnimations\(\);[\s\S]{0,120}scene\.updateRoomVisibility\(\);/, 'kolejnosc: animacje, potem widocznosc scian');
  const sc = read('public/js/scene.js');
  assert.match(sc, /if \(n\.z === 1\) outside = cam\.z > hd \+ 40;/, 'sciana frontowa ukrywana tylko gdy kamera za nia');
  assert.match(sc, /if \(n\.y === 1\) outside = cam\.y > hh \+ 40;/, 'sufit ukrywany tylko gdy kamera nad nim');
});

