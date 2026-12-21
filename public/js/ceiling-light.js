// Oświetlenie sufitowe LED (cove / halo lighting) — czysta konfiguracja i geometria taśm.
// Współrzędne w milimetrach, układ jak w scene.js: X = szerokość pokoju, Y = wysokość, Z = głębokość.
// Ściany i sufit w scene.js mają grubość 20 mm (środek na krawędzi pokoju), więc widoczna
// wewnętrzna powierzchnia sufitu jest na y = wysokość - 10 mm.

export const CEILING_LIGHT_DEFAULT = { enabled: false, variant: 'perimeter', color: 'warm', brightness: 75 };
export const CEILING_LIGHT_VARIANTS = ['perimeter', 'line'];
export const WALL_THICKNESS = 20;
export const CEILING_STRIP_WIDTH = 36; // szerokość taśmy LED (mm)
export const CEILING_STRIP_HEIGHT = 10; // grubość oprawy pod sufitem (mm)
export const CEILING_INSET = 220; // odsunięcie taśmy obwodowej od wewnętrznej powierzchni ściany (mm)
export const CEILING_LINE_RATIO = 0.68; // długość linii przez środek sufitu jako część dłuższej ściany

export const CEILING_LIGHT_COLORS = {
  warm: { id: 'warm', hex: 0xffc98a, css: '#ffc98a', labelKey: 'room.ceilingLightWarm' },
  white: { id: 'white', hex: 0xeaf2ff, css: '#eaf2ff', labelKey: 'room.ceilingLightWhite' }
};

export function normalizeCeilingLight(v) {
  const src = (v && typeof v === 'object') ? v : {};
  const variant = src.variant === 'line' ? 'line' : 'perimeter';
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

// Zwraca taśmy LED: [{ id, variant, x, y, z, len, x0, x1, z0, z1, alongX, width, height }].
// 'perimeter' — ramka z 4 taśm w odsunięciu 220 mm od ścian (po obwodzie sufitu),
// 'line' — jedna taśma przez środek sufitu wzdłuż dłuższej ściany.
export function ceilingLightStrips(room, light, opts) {
  const r = room || {};
  const w = Number(r.width) || 0, d = Number(r.depth) || 0;
  const hh = Number(r.height) > 0 ? Number(r.height) : 2400;
  if (w < 400 || d < 400) return [];
  const c = normalizeCeilingLight(light);
  if (!c.enabled) return [];
  if (!hasFlatCeiling(opts)) return [];
  const width = CEILING_STRIP_WIDTH, height = CEILING_STRIP_HEIGHT;
  // tuż pod widoczną powierzchnią sufitu (y = hh - WALL_THICKNESS/2), z 2 mm prześwitu
  const y = hh - WALL_THICKNESS / 2 - height / 2 - 2;
  const innerHalfW = w / 2 - WALL_THICKNESS / 2;
  const innerHalfD = d / 2 - WALL_THICKNESS / 2;
  const strips = [];
  if (c.variant === 'line') {
    const alongX = w >= d;
    const longer = alongX ? w : d;
    const usable = Math.max(150, longer - WALL_THICKNESS - 2 * CEILING_INSET);
    const len = Math.min(usable, Math.max(150, Math.round(longer * CEILING_LINE_RATIO)));
    strips.push({
      id: 'line', variant: 'line', x: 0, y, z: 0, len, alongX, width, height,
      x0: alongX ? -len / 2 : -width / 2,
      x1: alongX ? len / 2 : width / 2,
      z0: alongX ? -width / 2 : -len / 2,
      z1: alongX ? width / 2 : len / 2
    });
    return strips;
  }
  let inset = CEILING_INSET;
  const maxInset = Math.min(innerHalfW, innerHalfD) - 150; // zostaw co najmniej 300 mm między przeciwległymi taśmami
  if (maxInset < inset) inset = Math.max(40, maxInset);
  const hx = innerHalfW - inset;
  const hz = innerHalfD - inset;
  const lenX = 2 * hx + width;
  const lenZ = 2 * hz - width;
  // przód/tył (wzdłuż X) — pełna szerokość ramki; lewo/prawo (wzdłuż Z) — między nimi
  strips.push(
    { id: 'front', variant: 'perimeter', x: 0, y, z: hz, len: lenX, alongX: true, width, height, x0: -lenX / 2, x1: lenX / 2, z0: hz - width / 2, z1: hz + width / 2 },
    { id: 'back', variant: 'perimeter', x: 0, y, z: -hz, len: lenX, alongX: true, width, height, x0: -lenX / 2, x1: lenX / 2, z0: -hz - width / 2, z1: -hz + width / 2 },
    { id: 'left', variant: 'perimeter', x: -hx, y, z: 0, len: lenZ, alongX: false, width, height, x0: -hx - width / 2, x1: -hx + width / 2, z0: -lenZ / 2, z1: lenZ / 2 },
    { id: 'right', variant: 'perimeter', x: hx, y, z: 0, len: lenZ, alongX: false, width, height, x0: hx - width / 2, x1: hx + width / 2, z0: -lenZ / 2, z1: lenZ / 2 }
  );
  return strips;
}

// Punkty świateł punktowych (PointLight) wzdłuż taśm — miękkie światło na suficie i ścianach nocą.
// Zwraca [{ x, y, z }] (mm); y jest odsunięte pod taśmą, żeby na suficie powstała miękka poświata (halo), nie hotspot.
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
