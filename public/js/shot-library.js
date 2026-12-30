// S476: biblioteka kadrów scen demo (lista-realizacji E1) — zamiast automatycznego frameRoom:
// 3 ujęcia na scenę: hero (28–35 mm, bohater w 1/3 kadru), detal (50 mm, bliżej bohatera), 3/4 (24 mm, obrót wokół bohatera).
// Margines 8% z każdej strony (SHOT_MARGIN) — klosze/pendanty nie ucinają się na krawędzi.
// Kadry liczone z bazowych kamer przykładów (sample-camera.js); moduł czysty (bez three), testowalny w Node.
import { sampleCameraFor, applySampleCamera } from './sample-camera.js';

export const SHOT_MARGIN = 0.08;          // 8% marginesu z każdej strony kadru
export const SHOT_ASPECT = 900 / 625;     // miniatura pokoju 900×625 (px)
export const SHOT_WALL_MARGIN = 180;      // mm — kamera 3/4 nie wchodzi w ścianę

export const SHOT_FOCALS = Object.freeze({ heroMin: 28, heroMax: 35, detail: 50, wide: 24 });

export const SHOT_DEFAULTS = Object.freeze({
  heroFocal: 31,      // 28–35 mm (pełna klatka 36 mm) — bohater (cel bazowej kamery) w 1/3 kadru
  third: 'left',      // 'left' | 'right' — strona, na której ląduje bohater
  detailFocal: 50,    // detal — dłuższa ogniskowa, kamera bliżej bohatera
  detailCloser: 0.42, // ułamek odległości kamera→bohater (0 = hero, 1 = w bohaterze)
  detailLift: 0,      // mm przesunięcia celu detalu w pionie
  wideFocal: 24,      // 3/4 — szeroki kadr
  wideOrbitDeg: -14,  // obrót kamery wokół bohatera (stopnie, wokół Y)
  wideDolly: 0.16     // dosunięcie w stronę bohatera po obrocie (poza ściany)
});

// Wymiary scen demo (mm) — do sprawdzenia/zacieśnić kadry 3/4 do pomieszczenia.
export const SHOT_SCENE_DIMS = Object.freeze({
  'Salon': { w: 5000, d: 4000, h: 2500 },
  'Pokój niemowlaka': { w: 3200, d: 3400, h: 2500 },
  'Poddasze': { w: 4000, d: 3500, h: 2600 },
  'Poddasze — szafa pod skos': { w: 4000, d: 4200, h: 2500 },
  'Mieszkanie w bloku': { w: 7800, d: 5800, h: 2600 },
  'Parter': { w: 11450, d: 8950, h: 2700 },
  'Kuchnia w U (3 ściany)': { w: 3000, d: 4000, h: 2500 },
  'Kuchnia szałwiowa (U)': { w: 2440, d: 3800, h: 2500 },
  'Kuchnia WOW (2026)': { w: 4200, d: 4000, h: 2600 },
  'Biały minimalizm z wyspą': { w: 5000, d: 4000, h: 2700 },
  'Oliwka z mosiądzem': { w: 4500, d: 3800, h: 2700 },
  'Mała kuchnia L': { w: 2800, d: 2400, h: 2600 },
  'Japandi z trawertynem': { w: 4000, d: 3200, h: 2600 },
  'Dąb skandynawski': { w: 4200, d: 3600, h: 2600 },
  'Lastryko + fluted dąb': { w: 3400, d: 2800, h: 2600 },
  'Shaker ecru': { w: 5200, d: 4000, h: 2800 },
  'U z okapem': { w: 4000, d: 3200, h: 2700 },
  'Industrialny grafit': { w: 6000, d: 4500, h: 3000 },
  'Wyspa z jadalnią': { w: 5500, d: 4200, h: 2700 }
});

// Per scena: ogniskowa hero (28–35 mm), strona 1/3 bohatera i obrót kadru 3/4.
// (kolejność jak w sample-camera.js; domyślne dla scen bez wpisu = SHOT_DEFAULTS)
export const SCENE_SHOT_SPECS = Object.freeze({
  'Salon': { heroFocal: 33, third: 'left', wideOrbitDeg: -12 },
  'Pokój niemowlaka': { heroFocal: 34, third: 'left', wideOrbitDeg: -12 },
  'Poddasze': { heroFocal: 33, third: 'left', wideOrbitDeg: -10 },
  'Poddasze — szafa pod skos': { heroFocal: 34, third: 'left', wideOrbitDeg: -10 },
  'Mieszkanie w bloku': { heroFocal: 29, third: 'left', wideOrbitDeg: -10 },
  'Parter': { heroFocal: 28, third: 'left', wideOrbitDeg: -10 },
  'Kuchnia w U (3 ściany)': { heroFocal: 30, third: 'left', wideOrbitDeg: -12 },
  'Kuchnia szałwiowa (U)': { heroFocal: 31, third: 'left', wideOrbitDeg: -12 },
  'Kuchnia WOW (2026)': { heroFocal: 30, third: 'left', wideOrbitDeg: -14 },
  'Biały minimalizm z wyspą': { heroFocal: 28, third: 'left', wideOrbitDeg: -12 }, // S656: 28 mm — cały ciąg 4,8 m + wyspa jak w inspiracji
  'Oliwka z mosiądzem': { heroFocal: 31, third: 'left', wideOrbitDeg: -12 },
  'Mała kuchnia L': { heroFocal: 28, third: 'left', wideOrbitDeg: -10 },
  'Japandi z trawertynem': { heroFocal: 32, third: 'left', wideOrbitDeg: -12 },
  'Dąb skandynawski': { heroFocal: 30, third: 'left', wideOrbitDeg: -12 },
  'Lastryko + fluted dąb': { heroFocal: 31, third: 'left', wideOrbitDeg: -12 },
  'Shaker ecru': { heroFocal: 32, third: 'left', wideOrbitDeg: -12 },
  'U z okapem': { heroFocal: 30, third: 'left', wideOrbitDeg: -12 },
  'Industrialny grafit': { heroFocal: 33, third: 'left', wideOrbitDeg: -12 },
  'Wyspa z jadalnią': { heroFocal: 29, third: 'left', wideOrbitDeg: -12 }
});

function normalizeName(name) {
  return String(name == null ? '' : name).replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();
}

// EN → PL (biblioteka jest wspólna dla obu języków — te same kadry, te same specyfikacje).
export const SCENE_SHOT_ALIASES = Object.freeze({
  'U-shaped kitchen (3 walls)': 'Kuchnia w U (3 ściany)',
  'Sage U-kitchen': 'Kuchnia szałwiowa (U)',
  'WOW kitchen (2026)': 'Kuchnia WOW (2026)',
  'White minimalism with island': 'Biały minimalizm z wyspą',
  'Olive with brass': 'Oliwka z mosiądzem',
  'Small L kitchen': 'Mała kuchnia L',
  'Japandi with travertine': 'Japandi z trawertynem',
  'Scandinavian oak': 'Dąb skandynawski',
  'Terrazzo + fluted oak': 'Lastryko + fluted dąb',
  'Ecru shaker': 'Shaker ecru',
  'U-shape with hood': 'U z okapem',
  'Graphite industrial': 'Industrialny grafit',
  'Island with dining area': 'Wyspa z jadalnią'
});

function canonicalShotName(name) { const n = normalizeName(name); return SCENE_SHOT_ALIASES[n] || n; }

const _sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const _add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const _mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const _dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const _cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const _len = (a) => Math.hypot(a[0], a[1], a[2]);
const _norm = (a) => { const l = _len(a); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [1, 0, 0]; };
const _clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Ogniskowa (mm pełnej klatki 36 mm) → pionowy FOV (stopnie) dla danego kadru (aspect = szer./wys.).
export function fovForFocal(focalMm, aspect) {
  const a = aspect || SHOT_ASPECT;
  return (2 * Math.atan(18 / focalMm / a) * 180) / Math.PI;
}

export function focalForFov(fovDeg, aspect) {
  const a = aspect || SHOT_ASPECT;
  return 18 / Math.tan((fovDeg * Math.PI) / 360) / a;
}

// Rzut punktu (mm, świat) na NDC kadru (x: -1..1 lewo→prawo, y: -1..1 dół→góra). Do testów 1/3 i marginesu.
export function projectNdc(shot, point, aspect) {
  const a = aspect || shot.aspect || SHOT_ASPECT;
  const P = shot.pos, T = shot.target;
  const f = _norm(_sub(T, P));
  const r = _norm(_cross(f, [0, 1, 0]));
  const u = _cross(r, f);
  const d = _sub(point, P);
  const z = _dot(d, f);
  if (Math.abs(z) < 1e-6) return { x: Infinity, y: Infinity, z };
  const tv = Math.tan((shot.fov * Math.PI) / 360);
  return { x: _dot(d, r) / (z * tv * a), y: _dot(d, u) / (z * tv), z };
}

// Bezpieczny obszar kadru z marginesem 8% (NDC): |x|, |y| ≤ 1 - 2*margin = 0.84.
export function shotSafeBounds(margin) {
  const m = margin != null ? margin : SHOT_MARGIN;
  return { xMin: -1 + 2 * m, xMax: 1 - 2 * m, yMin: -1 + 2 * m, yMax: 1 - 2 * m };
}

export function sceneShotSpec(name) {
  const key = canonicalShotName(name);
  let spec = SCENE_SHOT_SPECS[key];
  if (!spec) for (const k of Object.keys(SCENE_SHOT_SPECS)) { if (normalizeName(k) === key) { spec = SCENE_SHOT_SPECS[k]; break; } }
  return Object.assign({}, SHOT_DEFAULTS, spec || {});
}

export function sceneDimsFor(name) {
  const key = canonicalShotName(name);
  if (SHOT_SCENE_DIMS[key]) return SHOT_SCENE_DIMS[key];
  for (const k of Object.keys(SHOT_SCENE_DIMS)) { if (normalizeName(k) === key) return SHOT_SCENE_DIMS[k]; }
  return null;
}

// Buduje 3 kadry z bazowej kamery (pos/target) wg specyfikacji sceny.
export function buildShots(base, spec, dims) {
  if (!base || !Array.isArray(base.pos) || !Array.isArray(base.target)) return null;
  const s = Object.assign({}, SHOT_DEFAULTS, spec || {});
  const aspect = s.aspect || SHOT_ASPECT;
  const P = base.pos.slice(0, 3).map(Number);
  const T = base.target.slice(0, 3).map(Number);
  const d = _sub(T, P);
  const dist = _len(d);
  if (!(dist > 1)) return null;
  const f = _norm(d);
  let right = _cross(f, [0, 1, 0]);
  if (_len(right) < 1e-6) right = [1, 0, 0]; else right = _norm(right);

  // HERO: 28–35 mm, bohater (bazowy cel = T) w 1/3 kadru (przesunięcie celu w bok o 1/3 szerokości kadru).
  const heroFocal = _clamp(s.heroFocal, SHOT_FOCALS.heroMin, SHOT_FOCALS.heroMax);
  const heroFov = fovForFocal(heroFocal, aspect);
  const halfH = Math.tan((heroFov * Math.PI) / 360) * aspect; // tan(połowa poziomego FOV)
  const delta = (dist * halfH) / 3;
  const heroTarget = _add(T, _mul(right, s.third === 'right' ? -delta : delta));
  const hero = { kind: 'hero', pos: P.slice(), target: heroTarget, fov: heroFov, focal: heroFocal, margin: SHOT_MARGIN, aspect };

  // DETAL: 50 mm, bliżej bohatera (wzdłuż osi patrzenia), cel = bohater (+ opcjonalny lift).
  const detailFocal = s.detailFocal;
  const detailPos = _add(P, _mul(d, s.detailCloser));
  const detailTarget = _add(T, [0, s.detailLift || 0, 0]);
  const detail = { kind: 'detail', pos: detailPos, target: detailTarget, fov: fovForFocal(detailFocal, aspect), focal: detailFocal, margin: SHOT_MARGIN, aspect };

  // 3/4: 24 mm, obrót kamery wokół bohatera w poziomie + dosunięcie w stronę celu (nie wchodzi w ściany).
  const ang = ((s.wideOrbitDeg || 0) * Math.PI) / 180;
  const v = _sub(P, T);
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const vx = v[0] * ca + v[2] * sa;
  const vz = -v[0] * sa + v[2] * ca;
  let widePos = [T[0] + vx, P[1], T[2] + vz];
  widePos = _add(widePos, _mul(_sub(T, widePos), s.wideDolly));
  if (dims && dims.w > 0 && dims.d > 0) {
    const mx = Math.max(0, dims.w / 2 - SHOT_WALL_MARGIN);
    const mz = Math.max(0, dims.d / 2 - SHOT_WALL_MARGIN);
    widePos[0] = _clamp(widePos[0], -mx, mx);
    widePos[2] = _clamp(widePos[2], -mz, mz);
  }
  const wideFocal = s.wideFocal;
  const wide = { kind: 'wide', pos: widePos, target: T.slice(), fov: fovForFocal(wideFocal, aspect), focal: wideFocal, margin: SHOT_MARGIN, aspect, orbitDeg: s.wideOrbitDeg };
  return { hero, detail, wide };
}

// 3 kadry dla sceny demo (null dla scen bez bazowej kamery — np. 'Biuro').
export function sampleShotsFor(name, dims, aspect) {
  const base = sampleCameraFor(name);
  if (!base) return null;
  const spec = sceneShotSpec(name);
  if (typeof aspect === 'number' && isFinite(aspect) && aspect > 0) spec.aspect = aspect; // S567: pionowy kadr (telefon) — FOV wg realnego aspect
  return buildShots(base, spec, dims || sceneDimsFor(name));
}

// Ustawia kadr z biblioteki (domyślnie hero) na scenie; zwraca true jak applySampleCamera.
export function applySampleShot(scene, name, kind, dims, aspect) {
  // S567: na telefonie (aspect < 0.95, portret) liczymy FOV/hero dla realnego kadru zamiast 16:9;
  // desktop i ikony (aspect >= 1) zostaja bez zmian (SHOT_ASPECT).
  const camAspect = scene && scene.camera && typeof scene.camera.aspect === 'number' ? scene.camera.aspect : null;
  const liveAspect = (typeof aspect === 'number' && isFinite(aspect) && aspect > 0) ? aspect : ((camAspect && camAspect > 0 && camAspect < 0.95) ? camAspect : null);
  const shots = sampleShotsFor(name, dims, liveAspect);
  if (!shots || !scene || typeof scene.setCamState !== 'function') return false;
  const sh = shots[kind || 'hero'];
  if (!sh) return false;
  scene.setCamState({ pos: sh.pos.slice(), target: sh.target.slice() });
  if (scene.camera && typeof scene.camera.fov === 'number') {
    scene.camera.fov = sh.fov;
    if (typeof scene.camera.updateProjectionMatrix === 'function') scene.camera.updateProjectionMatrix();
  }
  if (typeof scene.updateRoomVisibility === 'function') {
    try { scene.updateRoomVisibility({ x: sh.pos[0], y: sh.pos[1], z: sh.pos[2] }); } catch (e) {}
  }
  return true;
}

// Slug miniatury (?room-icon=<slug>) → nazwa sceny (klucz biblioteki kadrów).
export const ICON_SLUG_SCENE = Object.freeze({
  'kuchnia-wow': 'Kuchnia WOW (2026)',
  'kuchnia-szawlowa': 'Kuchnia szałwiowa (U)',
  'mieszkanie': 'Mieszkanie w bloku',
  'salon': 'Salon',
  'niemowlak': 'Pokój niemowlaka',
  'poddasze': 'Poddasze',
  'poddasze-szafa': 'Poddasze — szafa pod skos',
  'kuchnia-ref-01': 'Biały minimalizm z wyspą',
  'kuchnia-ref-02': 'Dąb skandynawski',
  'kuchnia-ref-03': 'Oliwka z mosiądzem',
  'kuchnia-ref-04': 'Lastryko + fluted dąb',
  'kuchnia-ref-05': 'Shaker ecru',
  'kuchnia-ref-06': 'U z okapem',
  'kuchnia-ref-07': 'Mała kuchnia L',
  'kuchnia-ref-08': 'Industrialny grafit',
  'kuchnia-ref-09': 'Japandi z trawertynem',
  'kuchnia-ref-10': 'Wyspa z jadalnią'
});

export function iconSceneName(slug) {
  return ICON_SLUG_SCENE[slug] || null;
}

// S501: kuchnie demo startują z kadru hero (28–35 mm, eye-level, bohater w 1/3) — także przy deep linku ?demo=.
// (scena może mieć własny ROOM_ICON_CAM do miniatur — start i tak jest hero z biblioteki kadrów).
export const HERO_START_SCENES = Object.freeze([
  'Kuchnia WOW (2026)', 'Kuchnia w U (3 ściany)', 'Kuchnia szałwiowa (U)',
  'Biały minimalizm z wyspą', 'Dąb skandynawski', 'Oliwka z mosiądzem', 'Lastryko + fluted dąb', 'Shaker ecru',
  'U z okapem', 'Mała kuchnia L', 'Industrialny grafit', 'Japandi z trawertynem', 'Wyspa z jadalnią'
]);
const HERO_START_SET = new Set(HERO_START_SCENES);

export function sceneUsesHeroStart(name) {
  const key = canonicalShotName(name);
  return HERO_START_SET.has(key);
}

// Wymiary pokoju (store.room) → opcjonalne dims dla biblioteki kadrów.
export function roomDims(room) {
  const r = room || {};
  return (r.width > 0 && r.depth > 0) ? { w: r.width, d: r.depth, h: r.height || 2500 } : null;
}

// Start kamery dla przykładowej sceny: kuchnie demo → hero 28–35 mm (eye-level, bohater w 1/3),
// pozostałe sceny → dotychczasowy applySampleCamera (kadr bazowy). Zwraca "hero" | "sample" | false.
export function applyStartCamera(scene, name, dims) {
  const d = dims || sceneDimsFor(name);
  if (sceneUsesHeroStart(name) && applySampleShot(scene, name, 'hero', d)) return 'hero';
  return applySampleCamera(scene, name) ? 'sample' : false;
}

