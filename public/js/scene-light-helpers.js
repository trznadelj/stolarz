import * as store from './store.js';
import { sunInfo } from './sun.js';

// S326 (faza 3): pomocnicze światła (noc, środowisko raytrace, grade trybu share) — wycięte z scene.js.
export function isNightNow() {
  const s = store.sun || {};
  return s.enabled === false || sunInfo(s).dayFactor < 0.28;
}

// S698: polityka świateł nocy — ciemne wnętrze (filmowa ekspozycja), ciepłe plamy lamp/LED (bez zielonego castu),
// bez przepaleń; dzień bez zmian. 'presentation' = Prezentacja (AgX), 'normal' = Normalny, 'photo' = Foto (ACES, bez HDRI),
// 'fast' = tryb Szybki (bez lamp).
export const NIGHT_LIGHT_POLICY = Object.freeze({
  presentation: { exposure: 0.16, hemi: 0.012, ambient: 0.003, dir: 0.02, envIntensity: 0.25 },
  normal: { exposure: 0.18, hemi: 0.018, ambient: 0.004, dir: 0.03, envIntensity: 0.3 },
  photo: { exposure: 0.05, hemi: 0.006, ambient: 0.002, dir: 0.02, envIntensity: 0.02 },
  fast: { exposure: 0.3, ambient: 0.03, dir: 0.06 },
  lampColor: 0xffc98f, // ciepłe 2700 K (czerwony > niebieski, nie zielony)
  bg: 0x070b12, // neutralne ciemne tło pokoju
  presGrade: false
});

// Intensywnosc HDRI/srodowiska w pathtracerze: dzien pelny 6.0, zmierzch proporcjonalnie mniej, noc 0.8.
export function raytraceEnvIntensity() {
  if (isNightNow()) return 0.8;
  const info = sunInfo(store.sun || {});
  const df = Math.max(0, Math.min(1, info.dayFactor));
  return 2.2 + 3.8 * df;
}

export function setShareGrade(pass, enabled, config) {
  if (!pass) return;
  pass.enabled = !!enabled;
  if (!enabled) return;
  const c = config;
  const u = pass.uniforms;
  if (u.contrast) u.contrast.value = c.contrast;
  if (u.saturation) u.saturation.value = c.saturation;
}
