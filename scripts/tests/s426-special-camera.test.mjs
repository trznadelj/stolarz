// S426: kadry startowe kart specjalnych (Mieszkanie w bloku, Parter, Kuchnia U, szałwiowa, WOW)
// — kamera wewnątrz pomieszczenia, patrzy na mebel/wnętrze, nie zza ściany.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { SAMPLE_CAMERAS, sampleCameraFor, applySampleCamera } from '../../public/js/sample-camera.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = readAppSrc();

const CASES = [
  { keys: ['Mieszkanie w bloku'], w: 7800, d: 5800, h: 2600 },
  { keys: ['Parter'], w: 11450, d: 8950, h: 2700 },
  { keys: ['Kuchnia szałwiowa (U)', 'Sage U-kitchen'], w: 2440, d: 3800, h: 2500 },
  { keys: ['Kuchnia WOW (2026)', 'WOW kitchen (2026)'], w: 4200, d: 4000, h: 2600 }
];

test('S426 (1): karty specjalne mają wpis w sample-camera — kamera w środku pokoju, nie zza ściany', () => {
  for (const cs of CASES) {
    for (const k of cs.keys) {
      const c = sampleCameraFor(k);
      assert.ok(c, 'kadr dla ' + k);
      assert.ok(Array.isArray(c.pos) && c.pos.length === 3 && Array.isArray(c.target) && c.target.length === 3);
      assert.ok(Math.abs(c.pos[0]) < cs.w / 2 && Math.abs(c.pos[2]) < cs.d / 2, k + ': kamera wewnątrz pokoju');
      assert.ok(c.pos[1] >= 1200 && c.pos[1] <= 2200, k + ': wysokość oczu');
      assert.ok(Math.abs(c.target[0]) <= cs.w / 2 && Math.abs(c.target[2]) <= cs.d / 2, k + ': cel w pokoju');
      assert.ok(c.target[1] > 300 && c.target[1] < cs.h, k + ': cel na wysokości mebli');
      const dist = Math.hypot(c.pos[0] - c.target[0], c.pos[1] - c.target[1], c.pos[2] - c.target[2]);
      assert.ok(dist > 500 && dist < 9000, k + ': sensowna odległość kadru (' + Math.round(dist) + ')');
    }
  }
});

test('S426 (2): Mieszkanie w bloku — z pokoju dziennego przez otwartą kuchnię (nie przez ścianę)', () => {
  const c = sampleCameraFor('Mieszkanie w bloku');
  assert.ok(c.pos[0] > -400 && c.pos[0] < 3900, 'kamera w pokoju dziennym (x > -400)');
  assert.ok(c.pos[2] < 500, 'kamera w części dziennej (z < 500)');
  assert.ok(c.target[2] > c.pos[2], 'patrzy w stronę kuchni/jadalni');
  // odcinek kamera->cel przechodzi przez ścianę z=500 w otwartym przejściu kuchni (x 900..3900)
  const t = (500 - c.pos[2]) / (c.target[2] - c.pos[2]);
  const xAtWall = c.pos[0] + t * (c.target[0] - c.pos[0]);
  assert.ok(xAtWall > 900 && xAtWall < 3900, 'przejście przez otwartą kuchnię (x=' + Math.round(xAtWall) + ')');
});

test('S426 (3): Parter — wewnątrz salonu, patrzy w głąb domu (na taras)', () => {
  const c = sampleCameraFor('Parter');
  assert.ok(c.pos[0] > 400 && c.pos[0] < 5200, 'kamera w salonie/kuchni (x)');
  assert.ok(c.pos[2] < 1525, 'kamera w salonie (przed ścianą kuchni z=1525)');
  assert.ok(c.target[2] < c.pos[2], 'patrzy w głąb salonu');
  assert.ok(c.target[2] > -4475, 'cel wewnątrz bryły');
});

test('S426 (4): kuchnie — od otwartego przodu w głąb U, cel na blacie (900-1150 mm)', () => {
  for (const k of ['Kuchnia szałwiowa (U)', 'Kuchnia WOW (2026)']) {
    const c = sampleCameraFor(k);
    assert.ok(c.pos[2] > 1000, k + ': kamera od strony otwartego przodu');
    assert.ok(c.target[2] < c.pos[2], k + ': patrzy w głąb kuchni');
    assert.ok(c.target[1] >= 800 && c.target[1] <= 1200, k + ': cel na blacie');
    // wersja EN ma ten sam kadr
  }
  assert.deepEqual(sampleCameraFor('Kuchnia WOW (2026)'), sampleCameraFor('WOW kitchen (2026)'));
  assert.deepEqual(sampleCameraFor('Kuchnia szałwiowa (U)'), sampleCameraFor('Sage U-kitchen'));
});

test('S426 (5): Poddasze (S407) nadal działa, myślnik/em-dash w nazwie normalizowany', () => {
  const a = sampleCameraFor('Poddasze — szafa pod skos');
  const b = sampleCameraFor('Poddasze - szafa pod skos');
  assert.ok(a && b && a === b);
  assert.ok(a.pos[0] > -1990 && a.pos[0] < 1990 && a.pos[2] > -2090 && a.pos[2] < 2090);
  assert.equal(sampleCameraFor('Biuro'), null);
});

test('S426 (6): applySampleCamera ustawia kamerę i przelicza widoczność ścian; loadery kart stosują kadr', () => {
  let applied = null, visCam = null;
  const scene = {
    setCamState: (st) => { applied = st; },
    updateRoomVisibility: (camPos) => { visCam = camPos; }
  };
  assert.equal(applySampleCamera(scene, 'Mieszkanie w bloku'), true);
  const c = sampleCameraFor('Mieszkanie w bloku');
  assert.deepEqual(applied, { pos: c.pos.slice(), target: c.target.slice() });
  assert.ok(visCam && Math.abs(visCam.x - c.pos[0]) < 1e-6 && Math.abs(visCam.z - c.pos[2]) < 1e-6, 'widoczność ścian wg pozycji kamery');
  assert.equal(applySampleCamera(scene, 'Biuro'), false);
  for (const fn of ['loadParterSample', 'loadMieszkanieSample', 'loadKuchniaSzawlowaSample', 'loadKuchniaWowSample']) {
    const i = APP.indexOf('const ' + fn + ' = ');
    assert.ok(i > 0, 'loader ' + fn);
    assert.ok(APP.slice(i, i + 5500).includes('applySampleCamera(scene, store.state.name)'), fn + ': stosuje kadr startowy');
  }
  assert.ok((APP.match(/applySampleCamera\(scene, store\.state\.name\)/g) || []).length >= 4); // S549: bez kuchnia-u
});
