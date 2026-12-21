import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import {
  AUTO_TIERS, LOW_FPS, HIGH_FPS, DOWN_SAMPLES, UP_SAMPLES,
  normalizeQualityProfile, clampTier, computeDpr, resolveQuality, nextQuality
} from '../../public/js/quality.js';

test('quality: profile normalizacja i clampTier', () => {
  assert.equal(normalizeQualityProfile('high'), 'high');
  assert.equal(normalizeQualityProfile('low'), 'low');
  assert.equal(normalizeQualityProfile('auto'), 'auto');
  assert.equal(normalizeQualityProfile('nieznany'), 'auto');
  assert.equal(normalizeQualityProfile(null), 'auto');
  assert.equal(clampTier(-5), 0);
  assert.equal(clampTier(999), AUTO_TIERS.length - 1);
  assert.equal(clampTier('x'), 0);
});

test('quality: computeDpr (1.5x/2/1.5/1.0/0.75)', () => {
  assert.equal(computeDpr('1.5x', 1), 1.5);
  assert.equal(computeDpr('1.5x', 2), 2); // cap 2
  assert.equal(computeDpr('1.5x', 1.25), 1.875);
  assert.equal(computeDpr('2', 3), 2);
  assert.equal(computeDpr('1.5', 2), 1.5);
  assert.equal(computeDpr('1.5', 1.25), 1.25);
  assert.equal(computeDpr('1.0', 2), 1);
  assert.equal(computeDpr('0.75', 2), 0.75);
  assert.equal(computeDpr('0.75', 0.5), 0.5); // nie schodzi poniżej DPR urządzenia
});

test('quality: profile Wysoka/Niska/Auto (prezentacja) i bramka SSAO', () => {
  const high = resolveQuality({ profile: 'high', deviceDpr: 2, presentation: true, wantSsao: true });
  assert.deepEqual({ dpr: high.dpr, msaa: high.msaa, ssao: high.ssao, shadowSize: high.shadowSize, fxaa: high.fxaa },
    { dpr: 2, msaa: 4, ssao: true, shadowSize: 2048, fxaa: false });
  const highNoSsao = resolveQuality({ profile: 'high', deviceDpr: 2, presentation: true, wantSsao: false });
  assert.equal(highNoSsao.ssao, false, 'SSAO wylaczone gdy wyglad go nie chce (np. noc)');
  const highEdit = resolveQuality({ profile: 'high', deviceDpr: 3, presentation: false, wantSsao: true });
  assert.equal(highEdit.dpr, 2); // DPR max 2
  const low = resolveQuality({ profile: 'low', deviceDpr: 2, presentation: true, wantSsao: true });
  assert.deepEqual({ dpr: low.dpr, msaa: low.msaa, ssao: low.ssao, shadowSize: low.shadowSize, fxaa: low.fxaa },
    { dpr: 1, msaa: 2, ssao: false, shadowSize: 1024, fxaa: true });
  const lowDpr1 = resolveQuality({ profile: 'low', deviceDpr: 1, presentation: true, wantSsao: true });
  assert.equal(lowDpr1.dpr, 1);
});

test('quality: Auto stopniowo schodzi (DPR -> SSAO -> cienie 1024)', () => {
  const dev = 2;
  const t0 = resolveQuality({ profile: 'auto', tier: 0, deviceDpr: dev, presentation: true, wantSsao: true });
  const t1 = resolveQuality({ profile: 'auto', tier: 1, deviceDpr: dev, presentation: true, wantSsao: true });
  const t2 = resolveQuality({ profile: 'auto', tier: 2, deviceDpr: dev, presentation: true, wantSsao: true });
  const t3 = resolveQuality({ profile: 'auto', tier: 3, deviceDpr: dev, presentation: true, wantSsao: true });
  const t4 = resolveQuality({ profile: 'auto', tier: 4, deviceDpr: dev, presentation: true, wantSsao: true });
  const t5 = resolveQuality({ profile: 'auto', tier: 5, deviceDpr: dev, presentation: true, wantSsao: true });
  assert.equal(t0.dpr, 2); assert.equal(t0.ssao, true); assert.equal(t0.shadowSize, 2048); assert.equal(t0.msaa, 4);
  assert.equal(t1.dpr, 1.5);
  assert.equal(t2.dpr, 1);
  assert.equal(t3.dpr, 0.75); assert.equal(t3.ssao, true); assert.equal(t3.shadowSize, 2048);
  assert.equal(t4.dpr, 0.75); assert.equal(t4.ssao, false); assert.equal(t4.shadowSize, 2048);
  assert.equal(t5.dpr, 0.75); assert.equal(t5.ssao, false); assert.equal(t5.shadowSize, 1024);
  const clamp = resolveQuality({ profile: 'auto', tier: 99, deviceDpr: dev, presentation: true, wantSsao: true });
  assert.equal(clamp.tier, AUTO_TIERS.length - 1);
  // edycja: auto bez adaptacji, DPR <= 1.5
  const edit = resolveQuality({ profile: 'auto', tier: 5, deviceDpr: 2, presentation: false, wantSsao: false });
  assert.equal(edit.dpr, 1.5); assert.equal(edit.tier, -1); assert.equal(edit.ssao, false); assert.equal(edit.shadowSize, 2048);
});

test('quality: nextQuality obniza po 2 probkach < 29 FPS, z histereza', () => {
  let st = { tier: 0, down: 0, up: 0, cooldown: 0 };
  st = nextQuality(st, LOW_FPS - 10);
  assert.equal(st.tier, 0); assert.equal(st.changed, false); assert.equal(st.down, 1);
  st = nextQuality(st, LOW_FPS - 10);
  assert.equal(st.tier, 1); assert.equal(st.changed, true); assert.equal(st.direction, 1);
  // po zmianie cooldown blokuje kolejne zmiany
  st = nextQuality(st, 15);
  st = nextQuality(st, 15);
  assert.equal(st.tier, 1);
  // dalsze niskie FPS schodzi az do najnizszego poziomu
  for (let i = 0; i < 40; i++) st = nextQuality(st, 15);
  assert.equal(st.tier, AUTO_TIERS.length - 1);
  st = nextQuality(st, 10);
  assert.equal(st.tier, AUTO_TIERS.length - 1);
});

test('quality: nextQuality podnosi dopiero po 3 probkach > 50 FPS', () => {
  let st = { tier: 2, down: 0, up: 0, cooldown: 0 };
  st = nextQuality(st, HIGH_FPS + 10);
  assert.equal(st.tier, 2); assert.equal(st.up, 1);
  st = nextQuality(st, HIGH_FPS + 10);
  assert.equal(st.tier, 2); assert.equal(st.up, 2);
  st = nextQuality(st, HIGH_FPS + 10);
  assert.equal(st.tier, 1); assert.equal(st.changed, true); assert.equal(st.direction, -1);
  // na tier 0 nie schodzi nizej
  for (let i = 0; i < 20; i++) st = nextQuality(st, 60);
  assert.equal(st.tier, 0);
});

test('quality: strefa 29-50 FPS nic nie zmienia, niepoprawne FPS ignorowane', () => {
  let st = { tier: 2, down: 1, up: 1, cooldown: 1 };
  st = nextQuality(st, 40);
  assert.equal(st.tier, 2); assert.equal(st.down, 0); assert.equal(st.up, 0); assert.equal(st.changed, false);
  for (const bad of [0, -5, NaN, null, undefined, 'x']) {
    const r = nextQuality({ tier: 1, down: 0, up: 0, cooldown: 0 }, bad);
    assert.equal(r.tier, 1); assert.equal(r.changed, false);
  }
});

test('quality: oscylacja FPS nie pompuje poziomem (histereza)', () => {
  let st = { tier: 0, down: 0, up: 0, cooldown: 0 };
  // najpierw jedno zejscie
  st = nextQuality(st, 20); st = nextQuality(st, 20);
  assert.equal(st.tier, 1);
  const tiers = new Set([st.tier]);
  for (let i = 0; i < 30; i++) {
    st = nextQuality(st, i % 2 === 0 ? 20 : 60);
    tiers.add(st.tier);
  }
  assert.deepEqual([...tiers], [1], 'naprzemienne 20/60 FPS nie powinno zmieniac poziomu');
});
