// Oświetlenie sufitowe LED (cove / karnisz) — czysta konfiguracja i geometria taśm.
// Współrzędne w milimetrach, układ jak w scene.js: X = szerokość pokoju, Y = wysokość, Z = głębokość.
// Ściany i sufit w scene.js mają grubość 20 mm (środek na krawędzi pokoju), więc widoczna
// wewnętrzna powierzchnia sufitu jest na y = wysokość - 10 mm.
//
// S223: wariant 'line' (taśma przez środek sufitu) usunięty — światło nie przechodzi przez środek pokoju.
// Zostaje wariant 'perimeter' zbudowany jako prawdziwy cove: niski profil (karnisz) przy ścianie,
// a taśma LED schowana ZA/NA górze profilu, skierowana w górę na sufit (nie widać jej wprost z dołu).

export const CEILING_LIGHT_DEFAULT = { enabled: false, variant: 'perimeter', color: 'warm', brightness: 75 };
export const CEILING_LIGHT_VARIANTS = ['perimeter'];
export const WALL_THICKNESS = 20;
export const CEILING_STRIP_WIDTH = 36; // szerokość taśmy LED (mm)
export const CEILING_STRIP_HEIGHT = 10; // grubość taśmy LED (mm)
export const CEILING_INSET = 20; // środek taśmy LED od wewnętrznej powierzchni ściany (mm) — schowana za karniszem
export const CEILING_COVE_DEPTH = 80; // głębokość profilu karnisza w głąb pomieszczenia (mm)
export const CEILING_COVE_HEIGHT = 70; // wysokość profilu karnisza (mm)
export const CEILING_COVE_GAP = 20; // szczelina między górą profilu a sufitem — tam siedzi taśma LED (mm)
export const CEILING_COVE_WASH_DEPTH = 1500; // zasięg miękkiej poświaty na suficie od ściany (mm)

export const CEILING_LIGHT_COLORS = {
  warm: { id: 'warm', hex: 0xfff0e8, css: '#fff7f3', labelKey: 'room.ceilingLightWarm' }, // S223c: ciepło-białe (bez żółtego castu)
  white: { id: 'white', hex: 0xeaf2ff, css: '#eaf2ff', labelKey: 'room.ceilingLightWhite' }
};

export function normalizeCeilingLight(v) {
  const src = (v && typeof v === 'object') ? v : {};
  // S223: jedyny wariant to cove obwodowy; stare 'line' (i cokolwiek innego) normalizuje się do 'perimeter'.
  const variant = 'perimeter';
  const color = src.color === 'white' ? 'white' : 'warm';
  let brightness = Number(src.brightness);
  if (!isFinite(brightness)) brightness = CEILING_LIGHT_DEFAULT.brightness;
  brightness = Math.max(0, Math.min(100, brightness));
  return { enabled: !!src.enabled, variant, color, brightness };
}

export function ceilingLightColor(color) {
  return CEILING_LIGHT_COLORS[color === 'white' ? 'white' : 'warm'];
}

// Sufit płaski? Skos (store.slope > 0) nie dostaje taśm — sufit nie jest wtedy poziomy.
function hasFlatCeiling(opts) {
  return !(Number(opts && opts.slope) > 0);
}

// Zwraca taśmy LED: [{ id, variant, x, y, z, len, x0, x1, z0, z1, alongX, width, height, facing, concealed, coveBox }].
// Wariant cove ('perimeter'): 4 taśmy przy ścianach, na górze profilu karnisza, w szczelinie pod sufitem,
// skierowane w górę (facing: 'up') — z widoku gracza zasłonięte profilem (concealed: true).
// coveBox opisuje box profilu karnisza dookoła pomieszczenia (wymiary + środek) do zbudowania w scene.js.
export function ceilingLightStrips(room, light, opts) {
  const r = room || {};
  const w = Number(r.width) || 0, d = Number(r.depth) || 0;
  const hh = Number(r.height) > 0 ? Number(r.height) : 2400;
  if (w < 400 || d < 400) return [];
  const c = normalizeCeilingLight(light);
  if (!c.enabled) return [];
  if (!hasFlatCeiling(opts)) return [];
  const width = CEILING_STRIP_WIDTH, height = CEILING_STRIP_HEIGHT;
  const yc = hh - WALL_THICKNESS / 2; // widoczna powierzchnia sufitu
  const y = yc - CEILING_COVE_GAP / 2; // taśma w szczelinie nad profilem, tuż pod sufitem
  const innerHalfW = w / 2 - WALL_THICKNESS / 2;
  const innerHalfD = d / 2 - WALL_THICKNESS / 2;
  const depth = Math.min(CEILING_COVE_DEPTH, Math.max(30, Math.min(innerHalfW, innerHalfD) - 60));
  const ch = CEILING_COVE_HEIGHT;
  const py = yc - CEILING_COVE_GAP - ch / 2; // środek profilu
  const lenX = Math.max(40, 2 * (innerHalfW - depth));
  const lenZ = Math.max(40, 2 * (innerHalfD - depth));
  const xF = innerHalfW - CEILING_INSET;
  const zF = innerHalfD - CEILING_INSET;
  const base = { variant: 'perimeter', y, height, width, facing: 'up', concealed: true };
  return [
    Object.assign({ id: 'front', x: 0, z: zF, len: lenX, alongX: true, x0: -lenX / 2, x1: lenX / 2, z0: zF - width / 2, z1: zF + width / 2,
      coveBox: { x: 0, y: py, z: innerHalfD - depth / 2, w: 2 * innerHalfW, h: ch, d: depth } }, base),
    Object.assign({ id: 'back', x: 0, z: -zF, len: lenX, alongX: true, x0: -lenX / 2, x1: lenX / 2, z0: -zF - width / 2, z1: -zF + width / 2,
      coveBox: { x: 0, y: py, z: -(innerHalfD - depth / 2), w: 2 * innerHalfW, h: ch, d: depth } }, base),
    Object.assign({ id: 'left', x: -xF, z: 0, len: lenZ, alongX: false, x0: -xF - width / 2, x1: -xF + width / 2, z0: -lenZ / 2, z1: lenZ / 2,
      coveBox: { x: -(innerHalfW - depth / 2), y: py, z: 0, w: depth, h: ch, d: lenZ } }, base),
    Object.assign({ id: 'right', x: xF, z: 0, len: lenZ, alongX: false, x0: xF - width / 2, x1: xF + width / 2, z0: -lenZ / 2, z1: lenZ / 2,
      coveBox: { x: innerHalfW - depth / 2, y: py, z: 0, w: depth, h: ch, d: lenZ } }, base)
  ];
}

// --- S194/S223: światło powierzchniowe (RectAreaLight) zamiast zbioru punktów ---
// Każda taśma emituje miękkie światło z całej swojej powierzchni (szerokość taśmy × długość).
// S223: taśma w karniszu świeci W GÓRĘ na sufit (rotationX = -90°; lokalne +Z → +Y), dając poświatę
// przy ścianach i gradient wygaszający się ku środkowi sufitu — tak jak w prawdziwym cove.
// Intensywność w jednostkach three.js (LTC/area) skaluje się liniowo z jasnością 0..100%.
export const CEILING_AREA_BASE = 182; // 100% jasności w widoku roboczym (S223c: kalibracja z AgX — miękkie światło bez przepaleń)
export const CEILING_AREA_BASE_PHOTO = 215; // tryb Foto/raytrace: area lighty liczone fizycznie, nieco mocniejsze
export const CEILING_AREA_INSET = 0; // odsunięcie płaszczyzny emitującej od ściany (mm) — 0 = przy taśmie
export const CEILING_AREA_DROP = 0; // 0 = płaszczyzna tuż nad taśmą (pod sufitem)

// Zwraca światła powierzchniowe per taśma: [{ id, variant, x, y, z, width, height, rotationX, rotationZ, color, baseIntensity, intensity }].
// Płaszczyzna emitująca leży pod taśmą, odsunięta od ściany w głąb pokoju (S223c), skierowana w górę (rotacja X = -90°).
export function ceilingLightAreas(room, light, opts) {
  const strips = ceilingLightStrips(room, light, opts);
  if (!strips.length) return [];
  const c = normalizeCeilingLight(light);
  const color = ceilingLightColor(c.color).hex;
  const factor = c.brightness / 100;
  const baseIntensity = (opts && opts.photo) ? CEILING_AREA_BASE_PHOTO : CEILING_AREA_BASE;
  // S223c: źródło światła cove odsunięte od ściany i obniżone (soft wash na ścianę/sufit, bez hotspotów)
  const rr = room || {};
  const innerHalfW = (Number(rr.width) || 0) / 2 - WALL_THICKNESS / 2;
  const innerHalfD = (Number(rr.depth) || 0) / 2 - WALL_THICKNESS / 2;
  const inset = Math.min(CEILING_AREA_INSET, Math.max(0, Math.min(innerHalfW, innerHalfD) - 120));
  const inward = (s) => {
    if (s.id === 'front') return { x: s.x, z: s.z - inset };
    if (s.id === 'back') return { x: s.x, z: s.z + inset };
    if (s.id === 'left') return { x: s.x + inset, z: s.z };
    if (s.id === 'right') return { x: s.x - inset, z: s.z };
    return { x: s.x, z: s.z };
  };
  return strips.map((s) => {
    const p = inward(s);
    return {
    id: s.id, variant: s.variant,
    x: p.x, y: s.y + s.height / 2 + 1 - CEILING_AREA_DROP, z: p.z,
    // na suficie: wzdłuż X → szerokość = długość taśmy, wysokość = szerokość taśmy; wzdłuż Z obrót o 90° wokół Z
    width: s.alongX ? s.len : s.width,
    height: s.alongX ? s.width : s.len,
    rotationX: -Math.PI / 2,
    rotationZ: s.alongX ? 0 : Math.PI / 2,
    color,
    baseIntensity,
    intensity: baseIntensity * factor
    };
  });
}

// Delikatne światła wypełniające (PointLight, bez cieni) — max 2, w środku pomieszczenia (nie pod samym sufitem),
// żeby złagodzić rozproszenie i nie zostawić widocznych hotspotów. W raytrace pomijane (tam liczą się area lighty).
export const CEILING_LIGHT_MAX_FILLS = 2;
export const CEILING_FILL_BASE = 195000;
export const CEILING_FILL_BASE_PHOTO = 220000;
export const CEILING_FILL_HEIGHT_RATIO = 0.55; // wysokość względem wysokości pokoju
export function ceilingLightFills(room, light, opts) {
  const strips = ceilingLightStrips(room, light, opts);
  if (!strips.length) return [];
  const r = room || {};
  const w = Number(r.width) || 0, d = Number(r.depth) || 0;
  if (w < 400 || d < 400) return [];
  const hh = Number(r.height) > 0 ? Number(r.height) : 2400;
  const c = normalizeCeilingLight(light);
  const factor = c.brightness / 100;
  const y = Math.round(hh * CEILING_FILL_HEIGHT_RATIO);
  const color = ceilingLightColor(c.color).hex;
  const baseIntensity = (opts && opts.photo) ? CEILING_FILL_BASE_PHOTO : CEILING_FILL_BASE;
  const make = (x, z) => ({ x, y, z, color, baseIntensity, intensity: baseIntensity * factor });
  const alongX = w >= d;
  const off = 0.2 * (alongX ? w : d);
  return alongX ? [make(-off, 0), make(off, 0)] : [make(0, -off), make(0, off)];
}

// Punkty świateł punktowych (PointLight) wzdłuż taśm — miękkie światło na suficie i ścianach nocą. (S153–S193; S194+ używa area lightów)
// Zwraca [{ x, y, z }] (mm); y jest odsunięte pod taśmą, żeby na suficie powstała miękka poświata (halo), nie hotspot.
// Zachowane dla zgodności (stare testy); scene.js od S194 używa ceilingLightAreas + ceilingLightFills.
export const CEILING_LIGHT_DROP = 420; // odsunięcie punktów świetlnych pod taśmą (mm)
export const CEILING_LIGHT_SPACING = 1300; // co ile mm wzdłuż taśmy (mm)
export const CEILING_LIGHT_MAX_POINTS = 10;
export function ceilingLightPoints(room, light, opts) {
  const strips = ceilingLightStrips(room, light, opts);
  if (!strips.length) return [];
  const pts = [];
  for (const s of strips) {
    const n = Math.max(1, Math.min(4, Math.round(s.len / CEILING_LIGHT_SPACING)));
    for (let k = 0; k < n; k++) {
      if (pts.length >= CEILING_LIGHT_MAX_POINTS) break;
      const t = n === 1 ? 0 : ((k + 0.5) / n - 0.5);
      const along = t * s.len;
      pts.push({
        x: s.x + (s.alongX ? along : 0),
        y: s.y - CEILING_LIGHT_DROP,
        z: s.z + (s.alongX ? 0 : along)
      });
    }
  }
  return pts;
}
