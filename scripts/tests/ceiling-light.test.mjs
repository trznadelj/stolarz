import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import {
  CEILING_LIGHT_DEFAULT, CEILING_STRIP_WIDTH, CEILING_STRIP_HEIGHT, CEILING_LIGHT_DROP, CEILING_LIGHT_MAX_POINTS,
  CEILING_INSET, CEILING_COVE_DEPTH, CEILING_COVE_HEIGHT, CEILING_COVE_GAP,
  normalizeCeilingLight, ceilingLightColor, ceilingLightStrips, ceilingLightPoints
} from '../../public/js/ceiling-light.js';
import { SAMPLE_STYLE } from '../../public/js/rooms-data.js';

const ROOM = { width: 4000, height: 2500, depth: 3500 };

test('oświetlenie sufitowe: normalizeCeilingLight — domyślnie wyłączone, poprawne wartości i zakres jasności', () => {
  assert.deepEqual(normalizeCeilingLight(null), CEILING_LIGHT_DEFAULT);
  assert.equal(CEILING_LIGHT_DEFAULT.enabled, false);
  assert.equal(CEILING_LIGHT_DEFAULT.variant, 'perimeter');
  assert.equal(CEILING_LIGHT_DEFAULT.color, 'warm');
  // S223: stare 'line' (taśma przez środek) normalizuje się do wariantu cove
  assert.deepEqual(normalizeCeilingLight({ enabled: 1, variant: 'line', color: 'white', brightness: 150 }), { enabled: true, variant: 'perimeter', color: 'white', brightness: 100 });
  assert.deepEqual(normalizeCeilingLight({ enabled: true, variant: 'nieznany', color: 'x', brightness: -5 }), { enabled: true, variant: 'perimeter', color: 'warm', brightness: 0 });
  assert.equal(normalizeCeilingLight({ enabled: true, brightness: 'abc' }).brightness, CEILING_LIGHT_DEFAULT.brightness);
  assert.equal(ceilingLightColor('warm').hex, 0xfff0e8); // S223c: ciepło-białe
  assert.equal(ceilingLightColor('white').hex, 0xeaf2ff);
  assert.equal(ceilingLightColor('cokolwiek').id, 'warm');
});

test('oświetlenie sufitowe S223: wariant cove — 4 taśmy przy ścianach (za karniszem), skierowane w górę, z profilem', () => {
  const light = { enabled: true, variant: 'perimeter', color: 'warm', brightness: 75 };
  const strips = ceilingLightStrips(ROOM, light);
  assert.equal(strips.length, 4);
  assert.deepEqual(strips.map((s) => s.id), ['front', 'back', 'left', 'right']);
  assert.ok(strips.every((s) => s.variant === 'perimeter' && s.enabled === undefined));
  const byId = Object.fromEntries(strips.map((s) => [s.id, s]));
  // LED schowany tuż przy ścianie (środek CEILING_INSET od wewnętrznej powierzchni ściany)
  assert.equal(byId.front.z, 3500 / 2 - 10 - CEILING_INSET);
  assert.equal(byId.back.z, -(3500 / 2 - 10 - CEILING_INSET));
  assert.equal(byId.left.x, -(4000 / 2 - 10 - CEILING_INSET));
  assert.equal(byId.right.x, 4000 / 2 - 10 - CEILING_INSET);
  assert.equal(byId.front.x, 0);
  assert.equal(byId.left.z, 0);
  // długości: przód/tył między profilami bocznymi, boki między przodem/tyłem
  assert.equal(byId.front.alongX, true);
  assert.equal(byId.back.alongX, true);
  assert.equal(byId.left.alongX, false);
  assert.equal(byId.right.alongX, false);
  assert.equal(byId.front.len, 2 * (4000 / 2 - 10 - CEILING_COVE_DEPTH));
  assert.equal(byId.left.len, 2 * (3500 / 2 - 10 - CEILING_COVE_DEPTH));
  // LED pod sufitem, w szczelinie nad profilem, skierowana w górę i zasłonięta
  const yc = 2500 - 10;
  for (const s of strips) {
    assert.equal(s.y, yc - CEILING_COVE_GAP / 2);
    assert.equal(s.height, CEILING_STRIP_HEIGHT);
    assert.equal(s.width, CEILING_STRIP_WIDTH);
    assert.equal(s.facing, 'up');
    assert.equal(s.concealed, true);
    assert.ok(s.y + s.height / 2 <= yc - 0.5, 'taśma nie wchodzi w płytę sufitu');
    assert.ok(s.y - s.height / 2 >= yc - CEILING_COVE_GAP - 0.001, 'taśma w szczelinie nad profilem');
    // profil karnisza: box w narożniku przy ścianie, pod szczeliną LED
    assert.ok(s.coveBox, 'brak coveBox profilu');
    assert.equal(s.coveBox.h, CEILING_COVE_HEIGHT);
    assert.equal(Math.min(s.coveBox.w, s.coveBox.d), CEILING_COVE_DEPTH);
    assert.ok(s.coveBox.y + s.coveBox.h / 2 <= yc - CEILING_COVE_GAP + 0.001, 'profil poniżej szczeliny LED');
  }
  // taśmy mieszczą się w pokoju (przód/tył między profilami bocznymi)
  assert.equal(byId.front.x0, -(4000 / 2 - 10 - CEILING_COVE_DEPTH));
  assert.equal(byId.front.x1, 4000 / 2 - 10 - CEILING_COVE_DEPTH);
  for (const s of strips) {
    assert.ok(s.x0 >= -2000 && s.x1 <= 2000, 'taśma w granicach szerokości pokoju');
    assert.ok(s.z0 >= -1750 && s.z1 <= 1750, 'taśma w granicach głębokości pokoju');
  }
});

test('oświetlenie sufitowe S223: brak taśmy przez środek sufitu — wariant line znika', () => {
  const strips = ceilingLightStrips(ROOM, { enabled: true, variant: 'line', color: 'white', brightness: 80 });
  assert.equal(strips.length, 4, 'stare line → ramka cove');
  assert.ok(strips.every((s) => s.variant === 'perimeter'));
  // żaden punkt taśmy nie przechodzi przez środek sufitu (środek pokoju wolny)
  for (const s of strips) {
    const coversCenter = s.x0 <= 0 && s.x1 >= 0 && s.z0 <= 0 && s.z1 >= 0;
    assert.equal(coversCenter, false, 'taśma nie może przechodzić przez środek sufitu: ' + s.id);
  }
  // żadna taśma nie leży w środku pokoju (poza pasem przy ścianie)
  for (const s of strips) {
    const nearWall = s.x1 > 1900 || s.x0 < -1900 || s.z1 > 1650 || s.z0 < -1650;
    assert.ok(nearWall, 'taśma cove przy ścianie: ' + s.id);
  }
});

test('oświetlenie sufitowe: wyłączone, skos i za mały pokój — brak taśm', () => {
  assert.deepEqual(ceilingLightStrips(ROOM, { enabled: false }), []);
  assert.deepEqual(ceilingLightStrips(ROOM, { enabled: true }, { slope: 600 }), []);
  assert.deepEqual(ceilingLightStrips({ width: 300, height: 2500, depth: 300 }, { enabled: true }), []);
  assert.equal(ceilingLightStrips(ROOM, { enabled: true, variant: 'perimeter' }, { slope: 0 }).length, 4);
  // ciasny pokój 800×800: ramka nadal mieści się w pokoju
  const tight = ceilingLightStrips({ width: 800, height: 2500, depth: 800 }, { enabled: true });
  assert.equal(tight.length, 4);
  for (const s of tight) {
    assert.ok(s.len > 100, 'sensowna długość taśmy');
    assert.ok(s.x0 >= -390 && s.x1 <= 390 && s.z0 >= -390 && s.z1 <= 390, 'ramka w granicach pokoju');
  }
});

test('oświetlenie sufitowe: punkty świateł wzdłuż taśm (zgodność) — poniżej taśm, w pokoju, ograniczona liczba', () => {
  const light = { enabled: true, variant: 'perimeter', color: 'warm', brightness: 75 };
  const strips = ceilingLightStrips(ROOM, light);
  const pts = ceilingLightPoints(ROOM, light);
  assert.ok(pts.length >= 4 && pts.length <= CEILING_LIGHT_MAX_POINTS, 'liczba punktów: ' + pts.length);
  for (const p of pts) {
    assert.ok(p.y <= 2500 - 10 && p.y >= strips[0].y - CEILING_LIGHT_DROP - 1, 'punkt pod sufitem');
    assert.ok(p.y < strips[0].y, 'punkt niżej niż taśma');
    assert.ok(p.x >= -2000 && p.x <= 2000 && p.z >= -1750 && p.z <= 1750, 'punkt w pokoju');
  }
  for (const p of pts) {
    const near = strips.some((s) => p.x >= s.x0 - 1 && p.x <= s.x1 + 1 && p.z >= s.z0 - 1 && p.z <= s.z1 + 1);
    assert.ok(near, 'punkt nad taśmą: ' + JSON.stringify(p));
  }
  assert.equal(ceilingLightPoints(ROOM, { enabled: false }).length, 0);
});

test('oświetlenie sufitowe: stan w store — domyślnie wyłączone, setter, zapis/odczyt projektu, reset', () => {
  resetStore(store);
  store.resetProjectDefaults();
  assert.deepEqual(store.ceilingLight, CEILING_LIGHT_DEFAULT);
  assert.equal(store.ceilingLight.enabled, false);
  store.setCeilingLight({ enabled: true, variant: 'line', color: 'white', brightness: 120 });
  assert.deepEqual(store.ceilingLight, { enabled: true, variant: 'perimeter', color: 'white', brightness: 100 });
  const saved = store.serializeProject();
  assert.deepEqual(saved.ceilingLight, { enabled: true, variant: 'perimeter', color: 'white', brightness: 100 });
  // okrąg zapisu: reset → applyProjectData przywraca konfigurację
  store.resetProjectDefaults();
  assert.equal(store.ceilingLight.enabled, false);
  store.applyProjectData(saved);
  assert.deepEqual(store.ceilingLight, { enabled: true, variant: 'perimeter', color: 'white', brightness: 100 });
  // stary projekt z variant:'line' → po wczytaniu normalizuje się do cove
  const legacyLine = Object.assign({}, saved, { ceilingLight: { enabled: true, variant: 'line', color: 'white', brightness: 100 } });
  store.applyProjectData(legacyLine);
  assert.deepEqual(store.ceilingLight, { enabled: true, variant: 'perimeter', color: 'white', brightness: 100 });
  // stary projekt bez pola ceilingLight → domyślnie wyłączone
  const legacy = Object.assign({}, saved);
  delete legacy.ceilingLight;
  store.applyProjectData(legacy);
  assert.deepEqual(store.ceilingLight, CEILING_LIGHT_DEFAULT);
  assert.equal(store.serializeProject().ceilingLight.enabled, false);
  resetStore(store);
});

test('oświetlenie sufitowe: pokoje przykładowe — demo w Salonie boho i Kuchni z wyspą (oba cove), reszta domyślnie wyłączona', () => {
  const boho = SAMPLE_STYLE['Salon boho'].ceilingLight;
  const kuchnia = SAMPLE_STYLE['Kuchnia z wyspą'].ceilingLight;
  assert.ok(boho && boho.enabled === true && boho.variant === 'perimeter' && boho.color === 'warm');
  assert.ok(kuchnia && kuchnia.enabled === true && kuchnia.variant === 'perimeter' && kuchnia.color === 'white');
  assert.ok(boho.brightness > 0 && boho.brightness <= 100);
  assert.ok(kuchnia.brightness > 0 && kuchnia.brightness <= 100);
  const sb = ceilingLightStrips({ width: 4800, height: 2600, depth: 4200 }, boho);
  const kw = ceilingLightStrips({ width: 5400, height: 2600, depth: 4400 }, kuchnia);
  assert.equal(sb.length, 4);
  assert.equal(kw.length, 4);
  // S536: Parter (duży dom, wieczorem 4 ujęcia były prawie czarne) — światło sufitowe włączone
  const parter = SAMPLE_STYLE['Parter'].ceilingLight;
  assert.ok(parter && parter.enabled === true && parter.variant === 'perimeter' && parter.color === 'warm', 'Parter: cove warm');
  assert.equal(Object.keys(SAMPLE_STYLE).filter((n) => SAMPLE_STYLE[n].ceilingLight && SAMPLE_STYLE[n].ceilingLight.enabled).length, 3);
  const others = Object.keys(SAMPLE_STYLE).filter((n) => n !== 'Salon boho' && n !== 'Kuchnia z wyspą' && n !== 'Parter');
  assert.ok(others.every((n) => !SAMPLE_STYLE[n].ceilingLight));
});
