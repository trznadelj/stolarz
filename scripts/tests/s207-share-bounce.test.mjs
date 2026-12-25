// S207: przyblizony color bleed (odbity kolor) w trybie ?share=<id> (HDRI offline).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';
import {
  SHARE_BOUNCE, SHARE_BOUNCE_ENABLED, collectBounceSpec, pickAccent,
  parseHex, mixHex, rgbSaturation, rgbToHex
} from '../../public/js/share-bounce.js';

const SCENE_SRC = readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const BOUNCE_SRC = readFileSync(new URL('../../public/js/share-bounce.js', import.meta.url), 'utf8');

function fakeKitchen() {
  const mats = [
    { id: 'm-white18', color: '#f2f1ec' },
    { id: 'm-green18', color: '#2f4a3a' },
    { id: 'm-sonoma18', color: '#d9b98c' }
  ];
  const els = [];
  for (let i = 0; i < 8; i++) {
    els.push({ type: 'door', materialId: 'm-green18', width: 600, height: 720, transform: { x: -1500 + i * 400, y: 100, z: -380 } });
  }
  for (let i = 0; i < 12; i++) {
    els.push({ type: 'panel', materialId: 'm-white18', width: 600, height: 720, transform: { x: 1500, y: 100, z: 500 } });
  }
  return {
    state: { materials: mats, elements: els },
    wallColor: '#e9ece9',
    wallBand: { enabled: true, height: 1450, color: '#b4cdc4' },
    floorColor: '#d8c8af',
    room: { width: 5400, height: 2600, depth: 4400 }
  };
}

test('s207-share-bounce: zbiera akcent z kolorowych frontow i tlo sciany/podlogi', () => {
  const st = fakeKitchen();
  const acc = pickAccent(st);
  assert.ok(acc, 'akcent (zielone fronty) powinien zostac znaleziony');
  assert.equal(acc.hex, '#2f4a3a');
  const spec = collectBounceSpec(st, { night: false });
  assert.ok(spec.colors.accent === '#2f4a3a');
  // "sky" hemisfery: zielonkawy (G > R) przez domieszke akcentu - odbicie zieleni na powierzchniach skierowanych do gory
  const sky = parseHex(spec.hemi.sky);
  assert.ok(sky.g > sky.r, 'sky powinien miec zielony odcien (' + spec.hemi.sky + ')');
  // "ground": cieply odcien podlogi (R > B)
  const gr = parseHex(spec.hemi.ground);
  assert.ok(gr.r > gr.b, 'ground powinien byc cieply (' + spec.hemi.ground + ')');
  // punkt akcentu: zielony, umiarkowany zakres, umiarkowana intensywnosc (bez przepalen)
  const accPt = spec.points.find((p) => p.role === 'accent');
  assert.ok(accPt, 'brak punktu akcentu');
  const ac = parseHex(accPt.color);
  assert.ok(ac.g > ac.r && ac.g > ac.b, 'akcent powinien byc zielony (' + accPt.color + ')');
  assert.ok(rgbSaturation(ac) < 0.55, 'akcent stonowany, nie radioaktywny');
  assert.ok(accPt.intensity > 20000 && accPt.intensity < 500000, 'intensywnosc akcentu w rozsadku');
  assert.ok(accPt.distance >= 2500 && accPt.distance <= 9000);
  // hemi: delikatna, nie plaska
  assert.ok(spec.hemi.intensity >= 0.05 && spec.hemi.intensity <= 0.3);
  // punkt podlogi cieply
  const floorPt = spec.points.find((p) => p.role === 'floor');
  assert.ok(floorPt && parseHex(floorPt.color).r > parseHex(floorPt.color).b);
});

test('s207-share-bounce: noc przyciemnia odbicie (lampy zostaja), bez akcentu nie ma punktu akcentu', () => {
  const st = fakeKitchen();
  const day = collectBounceSpec(st, { night: false });
  const night = collectBounceSpec(st, { night: true });
  assert.ok(night.hemi.intensity < day.hemi.intensity);
  assert.ok(night.hemi.intensity > 0.02, 'noc: delikatna poswiata nadal widoczna');
  const dA = day.points.find((p) => p.role === 'accent');
  const nA = night.points.find((p) => p.role === 'accent');
  assert.ok(nA.intensity < dA.intensity);
  assert.ok(nA.intensity > 10000);
  // pokoj bez kolorowych mebli (same biale) - jest tylko cieplo podlogi
  const plain = fakeKitchen();
  for (const el of plain.state.elements) el.materialId = 'm-white18';
  const spec = collectBounceSpec(plain, { night: false });
  assert.equal(spec.points.filter((p) => p.role === 'accent').length, 0);
  assert.ok(spec.points.some((p) => p.role === 'floor'));
  // kolor jest mieszany z biela - nie moze byc ciemniejszy od akcentu bazowego
  const base = parseHex('#2f4a3a'), soft = parseHex(mixHex('#2f4a3a', '#ffffff', SHARE_BOUNCE.accentDesat));
  assert.ok(soft.r > base.r && soft.g > base.g && soft.b > base.b);
});

test('s207-share-bounce: swiatla dodawane tylko w trybie share HDRI, raz, z czyszczeniem i flaga', () => {
  assert.ok(SHARE_BOUNCE_ENABLED, 'domyslnie wlaczone');
  assert.match(SCENE_SRC, /from '\.\/share-bounce\.js'/);
  assert.match(SCENE_SRC, /let shareBounceEnabled = SHARE_BOUNCE_ENABLED/);
  assert.match(SCENE_SRC, /export function setShareBounceEnabled/);
  // aktywnosc zalezna od shareEnvTexture (tryb HDRI offline), nie w edycji/VR/ikonach
  assert.match(SCENE_SRC, /function shareBounceAllowed\(\)[\s\S]{0,600}shareBounceEnabled && photoreal && shareEnvTexture && !iconMode && !roomIconMode && !vrMode/);
  // addytywne: grupa tworzona tylko raz, potem aktualizacja
  assert.match(SCENE_SRC, /if \(!shareBounceGroup\) \{\s*shareBounceGroup = new THREE\.Group\(\)/);
  assert.match(SCENE_SRC, /scene\.add\(shareBounceGroup\)/);
  // czyszczenie przy wyjsciu z trybu share / wylaczeniu flagi
  assert.match(SCENE_SRC, /if \(!shareBounceAllowed\(\)\) \{ disposeShareBounce\(\); return; \}/);
  assert.match(SCENE_SRC, /function disposeShareBounce\(\)[\s\S]{0,400}scene\.remove\(shareBounceGroup\)/);
  // markery: pathtracer (tryb foto) pomija te swiatla
  assert.match(SCENE_SRC, /shareBounceHemi\.userData\.isFillLight = true/);
  assert.match(SCENE_SRC, /pl\.userData\.isFillLight = true/);
  // dolaczanie w updateSun i setEnvironmentTexture, parametr ?bounce=0
  assert.match(SCENE_SRC, /updateShareBounce\(\);\s*applyQuality\(\);/);
  assert.match(SCENE_SRC, /if \(photoreal\) updateShareBounce\(\);/);
  assert.match(SCENE_SRC, /q\.get\('bounce'\)/);
  // noc: polowa intensywnosci konfigurowana w module, lampy nietkniete
  assert.ok(SHARE_BOUNCE.hemiNight < SHARE_BOUNCE.hemiDay);
  assert.match(SCENE_SRC, /collectBounceSpec\(store, \{ night: !!shareEnvNight \}\)/);
});
