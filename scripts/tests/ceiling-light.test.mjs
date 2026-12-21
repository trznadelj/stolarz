import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import {
  CEILING_LIGHT_DEFAULT, CEILING_STRIP_WIDTH, CEILING_STRIP_HEIGHT, CEILING_LIGHT_DROP, CEILING_LIGHT_MAX_POINTS,
  normalizeCeilingLight, ceilingLightColor, ceilingLightStrips, ceilingLightPoints
} from '../../public/js/ceiling-light.js';
import { SAMPLE_STYLE } from '../../public/js/rooms-data.js';

const ROOM = { width: 4000, height: 2500, depth: 3500 };

test('oświetlenie sufitowe: normalizeCeilingLight — domyślnie wyłączone, poprawne wartości i zakres jasności', () => {
  assert.deepEqual(normalizeCeilingLight(null), CEILING_LIGHT_DEFAULT);
  assert.equal(CEILING_LIGHT_DEFAULT.enabled, false);
  assert.equal(CEILING_LIGHT_DEFAULT.variant, 'perimeter');
  assert.equal(CEILING_LIGHT_DEFAULT.color, 'warm');
  assert.deepEqual(normalizeCeilingLight({ enabled: 1, variant: 'line', color: 'white', brightness: 150 }), { enabled: true, variant: 'line', color: 'white', brightness: 100 });
  assert.deepEqual(normalizeCeilingLight({ enabled: true, variant: 'nieznany', color: 'x', brightness: -5 }), { enabled: true, variant: 'perimeter', color: 'warm', brightness: 0 });
  assert.equal(normalizeCeilingLight({ enabled: true, brightness: 'abc' }).brightness, CEILING_LIGHT_DEFAULT.brightness);
  assert.equal(ceilingLightColor('warm').hex, 0xffc98a);
  assert.equal(ceilingLightColor('white').hex, 0xeaf2ff);
  assert.equal(ceilingLightColor('cokolwiek').id, 'warm');
});

test('oświetlenie sufitowe: wariant obwodowy — 4 taśmy w ramce 220 mm od ścian, tuż pod sufitem', () => {
  const light = { enabled: true, variant: 'perimeter', color: 'warm', brightness: 75 };
  const strips = ceilingLightStrips(ROOM, light);
  assert.equal(strips.length, 4);
  assert.deepEqual(strips.map((s) => s.id), ['front', 'back', 'left', 'right']);
  assert.ok(strips.every((s) => s.variant === 'perimeter' && s.enabled === undefined));
  const byId = Object.fromEntries(strips.map((s) => [s.id, s]));
  // odsunięcie od wewnętrznej powierzchni ściany (ściana 20 mm → pół wnętrza 1990 / 1740) minus 220 mm
  assert.equal(byId.front.z, 3500 / 2 - 10 - 220);
  assert.equal(byId.back.z, -(3500 / 2 - 10 - 220));
  assert.equal(byId.left.x, -(4000 / 2 - 10 - 220));
  assert.equal(byId.right.x, 4000 / 2 - 10 - 220);
  assert.equal(byId.front.x, 0);
  assert.equal(byId.left.z, 0);
  // długości: przód/tył pełna szerokość ramki (+ szerokość taśmy), boki między nimi
  assert.equal(byId.front.alongX, true);
  assert.equal(byId.back.alongX, true);
  assert.equal(byId.left.alongX, false);
  assert.equal(byId.right.alongX, false);
  assert.equal(byId.front.len, 2 * (4000 / 2 - 10 - 220) + CEILING_STRIP_WIDTH);
  assert.equal(byId.left.len, 2 * (3500 / 2 - 10 - 220) - CEILING_STRIP_WIDTH);
  // wysokość: tuż pod widoczną powierzchnią sufitu (2500 - 10), z 2 mm prześwitu
  for (const s of strips) {
    assert.equal(s.y, 2500 - 10 - CEILING_STRIP_HEIGHT / 2 - 2);
    assert.equal(s.height, CEILING_STRIP_HEIGHT);
    assert.equal(s.width, CEILING_STRIP_WIDTH);
    assert.ok(s.y + s.height / 2 <= 2500 - 10, 'taśma nie może wchodzić w płytę sufitu');
  }
  // ramka domyka się w narożnikach i mieści w pokoju
  assert.equal(byId.front.x0, byId.left.x0);
  assert.equal(byId.front.x1, byId.right.x1);
  assert.equal(byId.left.z1, byId.front.z - CEILING_STRIP_WIDTH / 2);
  for (const s of strips) {
    assert.ok(s.x0 >= -2000 && s.x1 <= 2000, 'taśma w granicach szerokości pokoju');
    assert.ok(s.z0 >= -1750 && s.z1 <= 1750, 'taśma w granicach głębokości pokoju');
  }
});

test('oświetlenie sufitowe: wariant linia — jedna taśma przez środek wzdłuż dłuższej ściany', () => {
  const light = { enabled: true, variant: 'line', color: 'white', brightness: 80 };
  const a = ceilingLightStrips(ROOM, light);
  assert.equal(a.length, 1);
  assert.equal(a[0].id, 'line');
  assert.equal(a[0].variant, 'line');
  assert.equal(a[0].alongX, true); // 4000 > 3500
  assert.equal(a[0].x, 0);
  assert.equal(a[0].z, 0);
  assert.equal(a[0].len, Math.round(4000 * 0.68));
  assert.equal(a[0].z0, -CEILING_STRIP_WIDTH / 2);
  assert.equal(a[0].z1, CEILING_STRIP_WIDTH / 2);
  const b = ceilingLightStrips({ width: 3500, height: 2500, depth: 5000 }, light);
  assert.equal(b.length, 1);
  assert.equal(b[0].alongX, false);
  assert.equal(b[0].len, Math.round(5000 * 0.68));
  assert.equal(b[0].x0, -CEILING_STRIP_WIDTH / 2);
  assert.equal(b[0].x1, CEILING_STRIP_WIDTH / 2);
  assert.equal(b[0].z0, -b[0].len / 2);
  assert.equal(b[0].z1, b[0].len / 2);
  // mały pokój: długość nie wychodzi za ściany
  const small = ceilingLightStrips({ width: 900, height: 2400, depth: 900 }, light);
  assert.equal(small.length, 1);
  assert.ok(small[0].len <= 900 - 20 - 2 * 220);
  assert.ok(small[0].x0 >= -450 && small[0].x1 <= 450);
});

test('oświetlenie sufitowe: wyłączone, skos i za mały pokój — brak taśm', () => {
  assert.deepEqual(ceilingLightStrips(ROOM, { enabled: false }), []);
  assert.deepEqual(ceilingLightStrips(ROOM, { enabled: true }, { slope: 600 }), []);
  assert.deepEqual(ceilingLightStrips({ width: 300, height: 2500, depth: 300 }, { enabled: true }), []);
  assert.equal(ceilingLightStrips(ROOM, { enabled: true, variant: 'perimeter' }, { slope: 0 }).length, 4);
  // ciasny pokój 800×800: ramka zmniejsza odsunięcie, ale nadal mieści się w pokoju
  const tight = ceilingLightStrips({ width: 800, height: 2500, depth: 800 }, { enabled: true });
  assert.equal(tight.length, 4);
  for (const s of tight) {
    assert.ok(s.len > 100, 'sensowna długość taśmy');
    assert.ok(s.x0 >= -390 && s.x1 <= 390 && s.z0 >= -390 && s.z1 <= 390, 'ramka w granicach pokoju');
  }
});

test('oświetlenie sufitowe: punkty świateł wzdłuż taśm (poświata cove) — poniżej taśm, w pokoju, ograniczona liczba', () => {
  const light = { enabled: true, variant: 'perimeter', color: 'warm', brightness: 75 };
  const strips = ceilingLightStrips(ROOM, light);
  const pts = ceilingLightPoints(ROOM, light);
  assert.ok(pts.length >= 4 && pts.length <= CEILING_LIGHT_MAX_POINTS, 'liczba punktów: ' + pts.length);
  for (const p of pts) {
    assert.ok(p.y <= 2500 - 10 && p.y >= strips[0].y - CEILING_LIGHT_DROP - 1, 'punkt pod sufitem');
    assert.ok(p.y < strips[0].y, 'punkt niżej niż taśma');
    assert.ok(p.x >= -2000 && p.x <= 2000 && p.z >= -1750 && p.z <= 1750, 'punkt w pokoju');
  }
  // punkty leżą wzdłuż ramki (blisko taśm w planie)
  for (const p of pts) {
    const near = strips.some((s) => p.x >= s.x0 - 1 && p.x <= s.x1 + 1 && p.z >= s.z0 - 1 && p.z <= s.z1 + 1);
    assert.ok(near, 'punkt nad taśmą: ' + JSON.stringify(p));
  }
  assert.equal(ceilingLightPoints(ROOM, { enabled: false }).length, 0);
  const linePts = ceilingLightPoints(ROOM, { enabled: true, variant: 'line' });
  const lineLen = Math.round(4000 * 0.68);
  assert.ok(linePts.length >= 1);
  assert.ok(linePts.every((p) => p.z === 0 && Math.abs(p.x) <= lineLen / 2));
});

test('oświetlenie sufitowe: stan w store — domyślnie wyłączone, setter, zapis/odczyt projektu, reset', () => {
  resetStore(store);
  store.resetProjectDefaults();
  assert.deepEqual(store.ceilingLight, CEILING_LIGHT_DEFAULT);
  assert.equal(store.ceilingLight.enabled, false);
  store.setCeilingLight({ enabled: true, variant: 'line', color: 'white', brightness: 120 });
  assert.deepEqual(store.ceilingLight, { enabled: true, variant: 'line', color: 'white', brightness: 100 });
  const saved = store.serializeProject();
  assert.deepEqual(saved.ceilingLight, { enabled: true, variant: 'line', color: 'white', brightness: 100 });
  // okrąg zapisu: reset → applyProjectData przywraca konfigurację
  store.resetProjectDefaults();
  assert.equal(store.ceilingLight.enabled, false);
  store.applyProjectData(saved);
  assert.deepEqual(store.ceilingLight, { enabled: true, variant: 'line', color: 'white', brightness: 100 });
  // stary projekt bez pola ceilingLight → domyślnie wyłączone
  const legacy = Object.assign({}, saved);
  delete legacy.ceilingLight;
  store.applyProjectData(legacy);
  assert.deepEqual(store.ceilingLight, CEILING_LIGHT_DEFAULT);
  assert.equal(store.serializeProject().ceilingLight.enabled, false);
  resetStore(store);
});

test('oświetlenie sufitowe: pokoje przykładowe — demo w Salonie boho (obwodowe) i Kuchni z wyspą (linia), reszta domyślnie wyłączona', () => {
  const boho = SAMPLE_STYLE['Salon boho'].ceilingLight;
  const kuchnia = SAMPLE_STYLE['Kuchnia z wyspą'].ceilingLight;
  assert.ok(boho && boho.enabled === true && boho.variant === 'perimeter' && boho.color === 'warm');
  assert.ok(kuchnia && kuchnia.enabled === true && kuchnia.variant === 'line' && kuchnia.color === 'white');
  assert.ok(boho.brightness > 0 && boho.brightness <= 100);
  assert.ok(kuchnia.brightness > 0 && kuchnia.brightness <= 100);
  // demo jest spójne z geometrią tych pokoi
  const sb = ceilingLightStrips({ width: 4800, height: 2600, depth: 4200 }, boho);
  const kw = ceilingLightStrips({ width: 5400, height: 2600, depth: 4400 }, kuchnia);
  assert.equal(sb.length, 4);
  assert.equal(kw.length, 1);
  assert.equal(Object.keys(SAMPLE_STYLE).filter((n) => SAMPLE_STYLE[n].ceilingLight && SAMPLE_STYLE[n].ceilingLight.enabled).length, 2);
  const others = Object.keys(SAMPLE_STYLE).filter((n) => n !== 'Salon boho' && n !== 'Kuchnia z wyspą');
  assert.ok(others.every((n) => !SAMPLE_STYLE[n].ceilingLight));
});
