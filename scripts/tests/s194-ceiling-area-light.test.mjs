// S194: oświetlenie sufitowe LED jako światło powierzchniowe (RectAreaLight per taśma) + max 2 delikatne filler PointLights.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import './helpers.mjs';
import {
  CEILING_STRIP_WIDTH, CEILING_STRIP_HEIGHT, CEILING_LIGHT_MAX_FILLS, CEILING_AREA_BASE, CEILING_AREA_BASE_PHOTO,
  CEILING_FILL_HEIGHT_RATIO, CEILING_FILL_BASE, ceilingLightStrips, ceilingLightAreas, ceilingLightFills, ceilingLightColor, normalizeCeilingLight
} from '../../public/js/ceiling-light.js';

const ROOM = { width: 4000, height: 2500, depth: 3500 };
const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const INDEX_SRC = await readFile(new URL('../../public/index.html', import.meta.url), 'utf8');
const PATHTRACER_SRC = await readFile(new URL('../../public/vendor/three-gpu-pathtracer/index.module.js', import.meta.url), 'utf8');
const LIB_URL = new URL('../../public/vendor/three/addons/lights/RectAreaLightUniformsLib.js', import.meta.url);

const LIGHT = { enabled: true, variant: 'perimeter', color: 'warm', brightness: 75 };

test('S194: biblioteka RectAreaLightUniformsLib (three r160) jest w vendor i eksportuje init', async () => {
  await stat(LIB_URL);
  const src = await readFile(LIB_URL, 'utf8');
  assert.match(src, /export \{ RectAreaLightUniformsLib \}/);
  assert.match(src, /static init\(\)/);
  assert.match(src, /from 'three'/);
  // importmap już mapuje three/addons/ — bez zmian w index.html
  assert.match(INDEX_SRC, /"three\/addons\/":\s*"\.\/vendor\/three\/addons\/"/);
  assert.match(INDEX_SRC, /"three\/examples\/jsm\/":\s*"\.\/vendor\/three\/addons\/"/);
});

test('S194/S223: RectAreaLight per taśma — 4 szt. przy ścianach, skierowane w GÓRĘ na sufit, pod sufitem', () => {
  const strips = ceilingLightStrips(ROOM, LIGHT);
  const areas = ceilingLightAreas(ROOM, LIGHT);
  assert.equal(areas.length, strips.length);
  assert.equal(areas.length, 4);
  assert.deepEqual(areas.map((a) => a.id), ['front', 'back', 'left', 'right']);
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i], s = strips[i];
    assert.equal(a.variant, 'perimeter');
    assert.equal(a.x, s.x);
    assert.equal(a.z, s.z);
    assert.ok(a.y > s.y, 'płaszczyzna emitująca nad taśmą (świeci na sufit)');
    assert.ok(a.y < 2500 - 10, 'poniżej widocznej powierzchni sufitu, nie w płycie');
    // wzdłuż X: szerokość = długość taśmy, wysokość = szerokość taśmy; wzdłuż Z: obrót 90° wokół Z
    if (s.alongX) {
      assert.equal(a.width, s.len);
      assert.equal(a.height, CEILING_STRIP_WIDTH);
      assert.equal(a.rotationZ, 0);
    } else {
      assert.equal(a.width, CEILING_STRIP_WIDTH);
      assert.equal(a.height, s.len);
      assert.ok(Math.abs(a.rotationZ - Math.PI / 2) < 1e-9);
    }
    assert.ok(Math.abs(a.rotationX + Math.PI / 2) < 1e-9, 'emituje w górę (lokalne +Z → +Y)');
    assert.equal(a.color, 0xfff0e8);
    assert.equal(a.baseIntensity, CEILING_AREA_BASE);
  }
});

test('S194/S223: stary wariant line → cove (4 światła, brak taśmy przez środek), wysoki pokój wzdłuż Z', () => {
  const light = { enabled: true, variant: 'line', color: 'white', brightness: 80 };
  const a = ceilingLightAreas(ROOM, light);
  assert.equal(a.length, 4, 'line normalizuje się do cove');
  assert.ok(a.every((x) => x.id !== 'line' && x.variant === 'perimeter'));
  assert.equal(a[0].color, ceilingLightColor('white').hex);
  assert.equal(a[0].color, 0xeaf2ff);
  const tall = ceilingLightAreas({ width: 3000, height: 2600, depth: 5000 }, light);
  assert.equal(tall.length, 4);
  assert.ok(tall.every((x) => x.y > 2600 - 10 - 40 && x.y < 2600 - 10), 'przy suficie');
  const rotZ = tall.map((x) => x.rotationZ);
  assert.ok(rotZ.some((r) => Math.abs(r - Math.PI / 2) < 1e-9), 'taśmy boczne obrócone wzdłuż Z');
  assert.ok(rotZ.some((r) => Math.abs(r) < 1e-9), 'taśmy przednie wzdłuż X');
});

test('S194: kolory i intensywność wg jasności (0..100%), tryb foto, wyłączone/skos = brak świateł', () => {
  const warm = ceilingLightAreas(ROOM, { enabled: true, brightness: 100 });
  const half = ceilingLightAreas(ROOM, { enabled: true, brightness: 50 });
  const zero = ceilingLightAreas(ROOM, { enabled: true, brightness: 0 });
  const white = ceilingLightAreas(ROOM, { enabled: true, color: 'white', brightness: 100 });
  assert.equal(warm[0].intensity, CEILING_AREA_BASE);
  // S194b: kalibracja na zrzutach — RectAreaLight (nity, zależne od powierzchni) wymaga dużo większej
  // intensywności niż PointLight; noc 100% ma rozświetlać pomieszczenie co najmniej jak przed S194.
  assert.ok(CEILING_AREA_BASE >= 40 && CEILING_AREA_BASE <= 220, 'baza area light skalibrowana dla cove (S223c)')
  assert.ok(CEILING_FILL_BASE >= 30000 && CEILING_FILL_BASE <= 300000, 'baza fill PointLight skalibrowana (S223c)');
  assert.equal(ceilingLightFills(ROOM, { enabled: true })[0].baseIntensity, CEILING_FILL_BASE);
  assert.ok(Math.abs(half[0].intensity - CEILING_AREA_BASE * 0.5) < 1e-9, 'liniowo od jasności');
  assert.equal(zero[0].intensity, 0);
  assert.equal(warm[0].color, 0xfff0e8);
  assert.equal(white[0].color, 0xeaf2ff);
  assert.equal(ceilingLightAreas(ROOM, { enabled: true }, { photo: true })[0].baseIntensity, CEILING_AREA_BASE_PHOTO);
  assert.ok(CEILING_AREA_BASE_PHOTO > CEILING_AREA_BASE, 'foto nieco mocniejsze');
  const off = ceilingLightAreas(ROOM, { enabled: false });
  assert.deepEqual(off, []);
  assert.deepEqual(ceilingLightAreas(ROOM, LIGHT, { slope: 600 }), [], 'skos bez taśm');
  assert.deepEqual(ceilingLightAreas({ width: 300, height: 2500, depth: 300 }, LIGHT), []);
  assert.deepEqual(ceilingLightAreas(ROOM, Object.assign({}, LIGHT, { enabled: false })), []);
});

test('S194: światła wypełniające — max 2, w środku pomieszczenia (bez hotspotów pod sufitem), wg jasności', () => {
  assert.ok(CEILING_LIGHT_MAX_FILLS <= 2, 'limit punktów wypełniających');
  const fills = ceilingLightFills(ROOM, LIGHT);
  assert.equal(fills.length, 2);
  for (const f of fills) {
    assert.ok(Math.abs(f.y - Math.round(2500 * CEILING_FILL_HEIGHT_RATIO)) <= 1, 'połowa wysokości pokoju');
    assert.ok(f.y < 2500 - 10 - 400, 'z dala od sufitu');
    assert.ok(f.x >= -2000 && f.x <= 2000 && f.z >= -1750 && f.z <= 1750, 'w pokoju');
    assert.equal(f.color, 0xfff0e8);
  }
  // S223: brak wariantu line — zawsze 2 delikatne filly (także dla starego variant:'line')
  assert.equal(ceilingLightFills(ROOM, { enabled: true, variant: 'line' }).length, 2);
  assert.ok(ceilingLightFills(ROOM, { enabled: true, variant: 'line' }).every((f) => f.y === fills[0].y));
  const tall = ceilingLightFills({ width: 3000, height: 2600, depth: 5000 }, LIGHT);
  assert.equal(tall.length, 2);
  assert.ok(tall[0].z < 0 && tall[1].z > 0 && tall.every((f) => f.x === 0));
  // jasność i kolor
  const bright = ceilingLightFills(ROOM, { enabled: true, color: 'white', brightness: 100 });
  const dim = ceilingLightFills(ROOM, { enabled: true, color: 'white', brightness: 25 });
  assert.equal(bright[0].color, 0xeaf2ff);
  assert.ok(Math.abs(dim[0].intensity - bright[0].intensity * 0.25) < 1e-9);
  assert.equal(ceilingLightFills(ROOM, { enabled: true, brightness: 0 })[0].intensity, 0);
  // wyłączone, skos, mały pokój — brak
  assert.deepEqual(ceilingLightFills(ROOM, { enabled: false }), []);
  assert.deepEqual(ceilingLightFills(ROOM, LIGHT, { slope: 600 }), []);
  assert.deepEqual(ceilingLightFills({ width: 300, height: 2500, depth: 300 }, LIGHT), []);
});

test('S194: scene.js używa RectAreaLight (init lib, kolory/jasność, toggle, sync), nie tworzy już setki punktów', () => {
  assert.match(SCENE_SRC, /import \{ RectAreaLightUniformsLib \} from 'three\/addons\/lights\/RectAreaLightUniformsLib\.js'/);
  assert.match(SCENE_SRC, /RectAreaLightUniformsLib\.init\(\)/);
  assert.match(SCENE_SRC, /ensureRectAreaLightLib\(\)/);
  assert.match(SCENE_SRC, /ceilingLightAreas\(store\.room, clCfg/);
  assert.match(SCENE_SRC, /ceilingLightFills\(store\.room, clCfg/);
  assert.match(SCENE_SRC, /new THREE\.RectAreaLight\(a\.color, a\.intensity \* lampFactor\(\), a\.width, a\.height\)/);
  assert.match(SCENE_SRC, /rl\.rotation\.set\(a\.rotationX, 0, a\.rotationZ\)/);
  assert.match(SCENE_SRC, /rl\.userData\.isCeilingLight = true/);
  assert.match(SCENE_SRC, /rl\.userData\.ceilingBaseIntensity = a\.baseIntensity/);
  assert.match(SCENE_SRC, /\.slice\(0, CEILING_LIGHT_MAX_FILLS\)/);
  assert.match(SCENE_SRC, /fl\.userData\.isFillLight = true/);
  // stary generator punktów nie jest już używany w scenie
  assert.ok(!/ceilingLightPoints\(/.test(SCENE_SRC), 'scene.js nie woła ceilingLightPoints');
  // suwak jasności (applyCeilingLight) i lampy (applyLampBrightness) aktualizują area lighty przez ceilingBaseIntensity
  const applied = SCENE_SRC.slice(SCENE_SRC.indexOf('export function applyCeilingLight()'), SCENE_SRC.indexOf('let nightLightsGroup'));
  assert.match(applied, /o\.isLight && o\.userData\.isCeilingLight && typeof o\.userData\.ceilingBaseIntensity === 'number'/);
  assert.match(applied, /o\.intensity = o\.userData\.ceilingBaseIntensity \* c\.factor \* lampFactor\(\)/);
  // toggle nadal istnieje i przebudowuje pokój + światła nocne
  const toggle = SCENE_SRC.slice(SCENE_SRC.indexOf('export function toggleCeilingLights()'), SCENE_SRC.indexOf('export function toggleCurtain('));
  assert.match(toggle, /store\.setCeilingLight\(next\)/);
  assert.match(toggle, /updateRoom\(\)/);
  assert.match(toggle, /updateNightLightsSteps\(\)/);
  assert.match(toggle, /syncCeilingLight/);
  // grupa świateł nocnych: przy wyłączonym LED nie powstają żadne światła sufitowe
  assert.match(SCENE_SRC, /const clStrips = \(clCfg\.enabled && store\.showRoom && store\.room\)/);
});

test('S194: pathtracer obsługuje RectAreaLight (bez wyłączania w raytrace)', () => {
  // three-gpu-pathtracer r160 zbiera isRectAreaLight i ma typ RECT_AREA_LIGHT
  assert.match(PATHTRACER_SRC, /c\.isRectAreaLight/);
  assert.match(PATHTRACER_SRC, /RECT_AREA_LIGHT/);
});
