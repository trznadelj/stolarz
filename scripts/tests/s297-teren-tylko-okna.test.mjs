// S297: swiezy projekt (brak okien) nie pokazuje zielonego pola/terenu wokol pomieszczenia.
// Teren/otoczenie (S275 exterior-ground) widoczne tylko, gdy pomieszczenie ma okna (zwykle lub dachowe).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import { openingsSeeOutside } from '../../public/js/scene-env-helpers.js';
import { ROOM_OPENINGS, PARTER_OPENINGS } from '../../public/js/rooms-data.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');

test('S297: openingsSeeOutside - tylko okna zwykle/dachowe widza teren na zewnatrz', () => {
  assert.equal(openingsSeeOutside([]), false, 'brak otworow -> brak terenu');
  assert.equal(openingsSeeOutside(null), false, 'brak listy -> brak terenu');
  assert.equal(openingsSeeOutside(undefined), false);
  assert.equal(openingsSeeOutside([{ type: 'door' }, { type: 'garage' }]), false, 'drzwi/brama to nie okna');
  assert.equal(openingsSeeOutside([null, {}, { type: 'door' }]), false, 'uszkodzone wpisy nie wlaczaja terenu');
  assert.equal(openingsSeeOutside([{ type: 'window' }]), true, 'okno zwykle');
  assert.equal(openingsSeeOutside([{ type: 'door' }, { type: 'window' }]), true, 'drzwi + okno');
  assert.equal(openingsSeeOutside([{ type: 'roof' }]), true, 'okno dachowe');
});

test('S297: swiezy projekt (store) nie ma okien -> teren ukryty; dodanie okna go pokazuje', () => {
  store.setState(store.emptyState());
  store.clearOpenings();
  assert.equal(openingsSeeOutside(store.openings), false, 'nowy projekt: brak pola wokol pomieszczenia');
  store.addOpening('door', 'front', 0.5);
  assert.equal(openingsSeeOutside(store.openings), false, 'same drzwi nadal bez terenu');
  store.addOpening('window', 'back', 0.5);
  assert.equal(openingsSeeOutside(store.openings), true, 'okno wlacza widok na teren');
  store.clearOpenings();
  store.addOpening('roof', 'roof', 0.5);
  assert.equal(openingsSeeOutside(store.openings), true, 'okno dachowe tez widzi teren');
  store.clearOpenings();
  assert.equal(openingsSeeOutside(store.openings), false, 'usuniecie okien ukrywa teren');
});

test('S297: scene.js - exteriorGroup widoczny tylko z oknami (showRoom + openingsSeeOutside)', () => {
  assert.match(SCENE, /import \{ buildStudioEnv, openingsSeeOutside \} from '\.\/scene-env-helpers\.js';/, 'scene.js importuje helper');
  // S311: miniatury pokoi (roomIconMode) i ikony (iconMode) chowają teren nawet przy oknach
  assert.match(SCENE, /exteriorGroup\.visible = !!store\.showRoom && !roomIconMode && !iconMode && openingsSeeOutside\(store\.openings\);/, 'teren tylko gdy pokoj + okna (i nie ikona/miniatura)');
  assert.ok(!/exteriorGroup\.visible = !!store\.showRoom;/.test(SCENE), 'stare bezwarunkowe pokazywanie pola usuniete');
  // S275 bez regresji: grunt/niebo i wywolanie ensureExterior zostaja
  assert.match(SCENE, /function ensureExterior\(\)/);
  assert.match(SCENE, /PlaneGeometry\(60000, 60000\)/);
  assert.match(SCENE, /ensureExterior\(\); \/\/ S275/);
  assert.match(SCENE, /if \(!store\.showRoom \|\| !store\.room\) \{ if \(exteriorGroup\) exteriorGroup\.visible = false;/);
});

test('S297: dema z oknami/ogrodem nadal widza teren (S275 bez regresji)', () => {
  const allDemo = [...Object.values(ROOM_OPENINGS), ...PARTER_OPENINGS].filter(Boolean);
  const withWin = allDemo.filter((list) => openingsSeeOutside(list));
  assert.ok(withWin.length > 0, 'co najmniej jedno demo ma okna -> teren za oknem widoczny');
  const withParter = PARTER_OPENINGS;
  assert.equal(openingsSeeOutside(withParter), true, 'parter z ogrodem ma okna');
});
