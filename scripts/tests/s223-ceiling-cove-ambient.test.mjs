// S223: oświetlenie sufitowe = elegancki ambient w karniszu (cove), bez taśmy przez środek sufitu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import {
  CEILING_LIGHT_DEFAULT, CEILING_LIGHT_VARIANTS, CEILING_STRIP_WIDTH, CEILING_STRIP_HEIGHT,
  CEILING_INSET, CEILING_COVE_DEPTH, CEILING_COVE_HEIGHT, CEILING_COVE_GAP,
  CEILING_LIGHT_MAX_FILLS, normalizeCeilingLight, ceilingLightStrips, ceilingLightAreas, ceilingLightFills
} from '../../public/js/ceiling-light.js';
import { SAMPLE_STYLE } from '../../public/js/rooms-data.js';

const ROOM = { width: 4000, height: 2500, depth: 3500 };
const LIGHT = { enabled: true, variant: 'perimeter', color: 'warm', brightness: 75 };
const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const INDEX_SRC = await readFile(new URL('../../public/index.html', import.meta.url), 'utf8');
const APP_SRC = await readFile(new URL('../../public/app.js', import.meta.url), 'utf8');
const I18N_SRC = await readFile(new URL('../../public/js/i18n.js', import.meta.url), 'utf8');
const ROOMS_SRC = await readFile(new URL('../../public/js/rooms-data.js', import.meta.url), 'utf8');

test('S223: wariant line usunięty — jedyny wariant to cove, stare projekty normalizują się', () => {
  assert.deepEqual(CEILING_LIGHT_VARIANTS, ['perimeter']);
  assert.equal(CEILING_LIGHT_DEFAULT.variant, 'perimeter');
  assert.equal(normalizeCeilingLight({ enabled: true, variant: 'line' }).variant, 'perimeter');
  assert.equal(normalizeCeilingLight({ enabled: true, variant: 'cove' }).variant, 'perimeter');
  assert.equal(normalizeCeilingLight({ enabled: true, variant: 'cokolwiek' }).variant, 'perimeter');
  // UI: brak opcji „linia przez środek”
  assert.ok(!/value="line"/.test(INDEX_SRC), 'index.html bez opcji wariantu line');
  assert.ok(!/room\.ceilingLightLine/.test(INDEX_SRC), 'index.html bez klucza linii');
  assert.ok(!/cl\.variant = 'line'/.test(APP_SRC), 'app.js nie ustawia wariantu line');
  assert.ok(!/value === 'line' \? 'line'/.test(APP_SRC), 'app.js nie wybiera wariantu line z UI');
  assert.ok(!/variant: 'line'/.test(ROOMS_SRC), 'pokoje przykładowe bez wariantu line');
});

test('S223: taśmy cove przy ścianach — żadna nie przechodzi przez środek sufitu', () => {
  const strips = ceilingLightStrips(ROOM, LIGHT);
  assert.equal(strips.length, 4);
  assert.ok(strips.every((s) => s.variant === 'perimeter'));
  for (const s of strips) {
    assert.ok(!(s.x0 <= 0 && s.x1 >= 0 && s.z0 <= 0 && s.z1 >= 0), 'taśma przez środek sufitu: ' + s.id);
  }
  const byId = Object.fromEntries(strips.map((s) => [s.id, s]));
  // przy wewnętrznej powierzchni ściany (środek taśmy CEILING_INSET od ściany)
  assert.equal(byId.front.z, 3500 / 2 - 10 - CEILING_INSET);
  assert.equal(byId.left.x, -(4000 / 2 - 10 - CEILING_INSET));
  assert.ok(CEILING_INSET <= CEILING_COVE_DEPTH, 'taśma schowana pod głębokością profilu');
  // taśmy nie biegną przez środek pokoju (odległość od środka > 1/3 wymiaru)
  for (const s of strips) {
    const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
    assert.ok(Math.abs(cx) > 1000 || Math.abs(cz) > 800, 'taśma daleko od środka: ' + s.id);
  }
});

test('S223: LED schowany — na górze profilu, pod sufitem, emisja skierowana w górę', () => {
  const strips = ceilingLightStrips(ROOM, LIGHT);
  const areas = ceilingLightAreas(ROOM, LIGHT);
  const yc = 2500 - 10;
  for (const s of strips) {
    assert.equal(s.facing, 'up');
    assert.equal(s.concealed, true);
    assert.ok(s.y - s.height / 2 >= yc - CEILING_COVE_GAP - 0.001, 'taśma w szczelinie nad profilem');
    assert.ok(s.y + s.height / 2 <= yc - 0.5, 'taśma nie wchodzi w płytę sufitu');
    assert.ok(s.y + s.height / 2 < yc, 'taśma nie na widoku przy samej płycie');
    assert.ok(s.coveBox && s.coveBox.h === CEILING_COVE_HEIGHT && Math.min(s.coveBox.w, s.coveBox.d) === CEILING_COVE_DEPTH, 'profil karnisza');
    assert.ok(s.coveBox.y + s.coveBox.h / 2 <= yc - CEILING_COVE_GAP + 0.001, 'profil poniżej LED (zasłania ją)');
  }
  assert.equal(areas.length, strips.length);
  for (const a of areas) {
    assert.ok(Math.abs(a.rotationX + Math.PI / 2) < 1e-9, 'RectAreaLight skierowany w górę na sufit');
    const s = strips.find((x) => x.id === a.id);
    assert.ok(a.y > s.y && a.y < yc, 'płaszczyzna emitująca nad taśmą, pod sufitem');
  }
});

test('S223: progi liczby świateł i draw calls nie rosną (bez line)', () => {
  const strips = ceilingLightStrips(ROOM, LIGHT);
  const areas = ceilingLightAreas(ROOM, LIGHT);
  const fills = ceilingLightFills(ROOM, LIGHT);
  assert.ok(areas.length <= 4, 'max 4 RectAreaLight (tyle co w S194)');
  assert.ok(fills.length <= CEILING_LIGHT_MAX_FILLS && CEILING_LIGHT_MAX_FILLS <= 2, 'max 2 fill PointLight');
  assert.equal(areas.length + fills.length, 6, 'łącznie 6 świateł sufitowych — bez wzrostu');
  // scene.js: profile + LED scalone po 1 meshu, wash = 1 mesh → 3 draw calls zamiast 4 taśm
  assert.match(SCENE_SRC, /function mergeCeilingBoxes\(/);
  assert.match(SCENE_SRC, /prof\.name = 'ceilingCove-profile'/);
  assert.match(SCENE_SRC, /led\.name = 'ceilingLed-cove'/);
  assert.match(SCENE_SRC, /wash\.name = 'ceilingCove-wash'/);
  assert.ok(!/ceilingLed-\'\) \+ s\.id|name = 'ceilingLed-' \+ s\.id/.test(SCENE_SRC), 'brak 4 osobnych meshy LED');
  assert.ok(strips.length === 4);
});

test('S223: gradientowa poświata (wash) na suficie przy ścianach — additive, wygaszana od ściany do środka', () => {
  assert.match(SCENE_SRC, /function makeCeilingWashTexture\(/);
  assert.match(SCENE_SRC, /isCeilingLightWash = true/);
  assert.match(SCENE_SRC, /blending: THREE\.AdditiveBlending/);
  assert.match(SCENE_SRC, /const CEILING_WASH_DEPTH = \d+/);
  assert.match(SCENE_SRC, /isCeilingCoveProfile = true/);
  assert.match(SCENE_SRC, /CEILING_COVE_COLOR/);
  // wash reaguje na dzień/noc i jasność (applyCeilingLightGlow)
  assert.match(SCENE_SRC, /const washOpacity = \(night \? CEILING_WASH_NIGHT : CEILING_WASH_DAY\) \* c\.factor \* lampFactor\(\)/);
  assert.match(SCENE_SRC, /m\.opacity = washOpacity/);
  // włącznik nadal działa (toggleCeilingLights), tryb szybki (S211) bez zmian
  assert.match(SCENE_SRC, /export function toggleCeilingLights\(\)/);
  assert.match(SCENE_SRC, /if \(typeof fastRender !== 'undefined' && fastRender\)/);
  // i18n: wariant po polsku/angielsku nazwany jako karnisz/cove
  assert.match(I18N_SRC, /'room\.ceilingLightPerimeter': 'Karnisz \(cove\)'/);
  assert.match(I18N_SRC, /'room\.ceilingLightPerimeter': 'Cove cornice \(LED\)'/);
});

test('S223: pokoje demo (Salon boho, Kuchnia z wyspą) — cove z ukrytą taśmą i gradientem', () => {
  for (const name of ['Salon boho', 'Kuchnia z wyspą']) {
    const cl = SAMPLE_STYLE[name].ceilingLight;
    assert.ok(cl && cl.enabled && cl.variant === 'perimeter', name + ': cove');
  }
  const k = SAMPLE_STYLE['Kuchnia z wyspą'].ceilingLight;
  assert.equal(ceilingLightStrips({ width: 5400, height: 2600, depth: 4400 }, k).length, 4);
});
