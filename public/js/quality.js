// Jakość obrazu w Stolarzu: profile (auto/wysoka/niska) + adaptacja FPS w prezentacji.
// Czyste funkcje (bez DOM/three) — testowane jednostkowo w scripts/tests/quality.test.mjs.

export const QUALITY_STORAGE_KEY = 'stolarz_quality';
export const DEFAULT_QUALITY = 'auto';
export const QUALITY_PROFILES = ['auto', 'high', 'low'];

// S211: tryb Szybki (bez swiatel) - minimalny renderer: DPR max 0.75, bez MSAA/SSAO/FXAA, bez cieni i HDRI.
export const FAST_PIXEL_RATIO = 0.75;
export function computeFastDpr(deviceDpr) {
  const d = Math.max(0.5, Number(deviceDpr) || 1);
  return Math.min(d, FAST_PIXEL_RATIO);
}

// Progi adaptacji (histereza): obniżamy po 2 kolejnych próbkach < LOW_FPS,
// podnosimy po 3 kolejnych > HIGH_FPS; po zmianie COOLDOWN_SAMPLES próbek bez zmian.
export const LOW_FPS = 29;
export const HIGH_FPS = 50;
export const DOWN_SAMPLES = 2;
export const UP_SAMPLES = 3;
export const COOLDOWN_SAMPLES = 2;

// Poziomy adaptacji w trybie Auto (od najlepszego do najsłabszego):
// DPR 1.5x (min(dpr*1.5, 2)) -> DPR max 1.5 -> 1.0 -> 0.75 -> bez SSAO -> cienie 2048->1024.
export const AUTO_TIERS = [
  { id: 'max',       dprMode: '1.5x', msaa: 4, ssao: true,  shadowSize: 2048, fxaa: false },
  { id: 'dpr-1.5',   dprMode: '1.5',  msaa: 4, ssao: true,  shadowSize: 2048, fxaa: false },
  { id: 'dpr-1.0',   dprMode: '1.0',  msaa: 4, ssao: true,  shadowSize: 2048, fxaa: false },
  { id: 'dpr-0.75',  dprMode: '0.75', msaa: 4, ssao: true,  shadowSize: 2048, fxaa: false },
  { id: 'no-ssao',   dprMode: '0.75', msaa: 4, ssao: false, shadowSize: 2048, fxaa: false },
  { id: 'low-shadow',dprMode: '0.75', msaa: 4, ssao: false, shadowSize: 1024, fxaa: false }
];

export function normalizeQualityProfile(v) {
  return QUALITY_PROFILES.indexOf(v) >= 0 ? v : DEFAULT_QUALITY;
}

export function clampTier(tier) {
  const t = Number(tier);
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.min(AUTO_TIERS.length - 1, Math.floor(t)));
}

export function computeDpr(mode, deviceDpr) {
  const d = Math.max(0.5, Number(deviceDpr) || 1);
  switch (mode) {
    case '1.5x': return Math.min(d * 1.5, 2);
    case '2': return Math.min(d, 2);
    case '1.5': return Math.min(d, 1.5);
    case '1.0': return Math.min(d, 1.0);
    case '0.75': return Math.min(d, 0.75);
    default: return Math.min(d, 1.0);
  }
}

// Ustawienia renderowania dla danego profilu/poziomu.
// presentation=false (edycja/rzut): bez adaptacji, DPR <= 1.5 w Auto, SSAO tylko gdy chce go wygląd (foto).
export function resolveQuality(opts) {
  const o = opts || {};
  const profile = normalizeQualityProfile(o.profile);
  const presentation = o.presentation !== false;
  const wantSsao = o.wantSsao !== false;
  let base;
  let tier = -1;
  if (profile === 'high') {
    base = { dprMode: presentation ? '1.5x' : '2', msaa: 4, ssao: true, shadowSize: 2048, fxaa: false };
  } else if (profile === 'low') {
    base = { dprMode: '1.0', msaa: 2, ssao: false, shadowSize: 1024, fxaa: true };
  } else {
    tier = clampTier(o.tier);
    if (presentation) base = AUTO_TIERS[tier];
    else { tier = -1; base = { dprMode: '1.5', msaa: 4, ssao: true, shadowSize: 2048, fxaa: false }; }
  }
  return {
    profile,
    tier,
    dpr: computeDpr(base.dprMode, o.deviceDpr),
    msaa: base.msaa,
    ssao: !!base.ssao && wantSsao,
    shadowSize: base.shadowSize,
    fxaa: base.fxaa
  };
}

// Funkcja decyzyjna adaptacji: stan + średni FPS z okna ~1.5 s -> nowy stan.
// state: { tier, down, up, cooldown }; zwraca { tier, down, up, cooldown, changed, direction }
// direction: 1 = obniżenie jakości (tier+1), -1 = podniesienie (tier-1), 0 = bez zmiany.
export function nextQuality(state, fps) {
  const s = state || {};
  const maxTier = AUTO_TIERS.length - 1;
  let tier = clampTier(s.tier);
  let down = Math.max(0, Number(s.down) || 0);
  let up = Math.max(0, Number(s.up) || 0);
  let cooldown = Math.max(0, Number(s.cooldown) || 0);
  let changed = false;
  let direction = 0;
  const f = Number(fps);
  if (!Number.isFinite(f) || f <= 0) return { tier, down, up, cooldown, changed, direction };
  if (f < LOW_FPS) {
    up = 0;
    down++;
    if (down >= DOWN_SAMPLES && tier < maxTier && cooldown <= 0) {
      tier++;
      down = 0;
      changed = true;
      direction = 1;
    }
  } else if (f > HIGH_FPS) {
    down = 0;
    up++;
    if (up >= UP_SAMPLES && tier > 0 && cooldown <= 0) {
      tier--;
      up = 0;
      changed = true;
      direction = -1;
    }
  } else {
    down = 0;
    up = 0;
  }
  if (changed) cooldown = COOLDOWN_SAMPLES;
  else if (cooldown > 0) cooldown--;
  return { tier, down, up, cooldown, changed, direction };
}
