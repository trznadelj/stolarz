// element-catalog.js — katalog elementów wyposażenia (S133).
// Wspólna lista wariantów w kategoriach: krany/baterie + kafelki (struktura gotowa na zlewy, klamki/uchwyty).
// Tylko dane techniczne/wizualne (bez cen zakupu): id, nazwy PL/EN (labelKey + name), wymiary (mm),
// warianty koloru, procedura geometrii (proc) albo model GLB.

// ── Kategoria: krany / baterie ──────────────────────────────────────────────
// Kolory (id → parametry materiału PBR). hex jest kolorem bazowym metalu.
export const FAUCET_COLORS = {
  chrome: { id: 'chrome', labelKey: 'faucet.color.chrome', name: { pl: 'Chrom', en: 'Chrome' }, hex: 0xd7dadd, metalness: 0.95, roughness: 0.14 },
  black: { id: 'black', labelKey: 'faucet.color.black', name: { pl: 'Czarny mat', en: 'Matte black' }, hex: 0x1b1c1e, metalness: 0.5, roughness: 0.58 },
  brass: { id: 'brass', labelKey: 'faucet.color.brass', name: { pl: 'Mosiądz', en: 'Brass' }, hex: 0xc9a24a, metalness: 0.88, roughness: 0.3 },
  brushedSteel: { id: 'brushedSteel', labelKey: 'faucet.color.brushedSteel', name: { pl: 'Stal szczotkowana', en: 'Brushed steel' }, hex: 0xb8bdc2, metalness: 0.85, roughness: 0.44 }
};
export const FAUCET_COLOR_IDS = Object.keys(FAUCET_COLORS);
export const DEFAULT_FAUCET_COLOR = 'chrome';

// Typy baterii (wymiary gabarytowe w mm: width = szerokość, height = wysokość, depth = głębokość/wylew).
// mount: 'deck' = stojąca/nablatowa (y=0 to podstawa), 'wall' = ścienna/podtynkowa (z=-depth/2 to lico ściany).
export const FAUCET_TYPES = [
  {
    id: 'classic-low', labelKey: 'faucet.type.classic-low',
    name: { pl: 'Stojąca niska (podokienna)', en: 'Low standing (under-window)' },
    category: 'faucet', proc: 'faucet', mount: 'deck',
    width: 180, height: 200, depth: 170, colors: FAUCET_COLOR_IDS, defaultColor: 'chrome',
    keywords: 'kran bateria kuchenna podokienna niska classic low faucet tap mixer'
  },
  {
    id: 'high-arc', labelKey: 'faucet.type.high-arc',
    name: { pl: 'Stojąca wysoka (łuk)', en: 'High-arc standing' },
    category: 'faucet', proc: 'faucet', mount: 'deck',
    width: 180, height: 360, depth: 220, colors: FAUCET_COLOR_IDS, defaultColor: 'chrome',
    keywords: 'kran bateria kuchenna zlew wysoka luk high arc faucet tap mixer'
  },
  {
    id: 'pull-out', labelKey: 'faucet.type.pull-out',
    name: { pl: 'Z wyciąganym dziobem (sprężynowa)', en: 'Pull-out spring mixer' },
    category: 'faucet', proc: 'faucet', mount: 'deck',
    width: 190, height: 400, depth: 230, colors: FAUCET_COLOR_IDS, defaultColor: 'brushedSteel',
    keywords: 'kran bateria kuchenna wyciagany dziob sprezyna pull out spring faucet tap mixer'
  },
  {
    id: 'wall-mounted', labelKey: 'faucet.type.wall-mounted',
    name: { pl: 'Ścienna podtynkowa', en: 'Wall-mounted mixer' },
    category: 'faucet', proc: 'faucet', mount: 'wall', mountBottom: 1000,
    width: 220, height: 160, depth: 200, colors: FAUCET_COLOR_IDS, defaultColor: 'chrome',
    keywords: 'kran bateria scienna podtynkowa wall mounted faucet tap mixer'
  },
  {
    id: 'rain-shower', labelKey: 'faucet.type.rain-shower',
    name: { pl: 'Deszczownica ścienna', en: 'Wall rain shower' },
    category: 'faucet', proc: 'faucet', mount: 'wall', mountBottom: 900,
    width: 300, height: 1150, depth: 380, colors: FAUCET_COLOR_IDS, defaultColor: 'chrome',
    keywords: 'deszczownica prysznic bateria scienna rain shower head faucet tap mixer'
  }
];
export const DEFAULT_FAUCET_TYPE = 'high-arc';

// ── Kategoria: kafelki ──────────────────────────────────────────────────────
// Style = kolor + wzór (plain / marble / terrazzo). color = domyślny kolor bazowy (#rrggbb).
export const TILE_STYLES = [
  { id: 'white', labelKey: 'tile.style.white', name: { pl: 'Biel', en: 'White' }, color: '#f1f2ef', pattern: 'plain' },
  { id: 'cream', labelKey: 'tile.style.cream', name: { pl: 'Krem', en: 'Cream' }, color: '#e8dcc4', pattern: 'plain' },
  { id: 'bottleGreen', labelKey: 'tile.style.bottleGreen', name: { pl: 'Zieleń butelkowa', en: 'Bottle green' }, color: '#2f5d4a', pattern: 'plain' },
  { id: 'pompeian', labelKey: 'tile.style.pompeian', name: { pl: 'Ceglany / pompejański', en: 'Brick / Pompeian' }, color: '#b4553c', pattern: 'plain' },
  { id: 'marble', labelKey: 'tile.style.marble', name: { pl: 'Marmur', en: 'Marble' }, color: '#ecebe7', pattern: 'marble' },
  { id: 'terrazzo', labelKey: 'tile.style.terrazzo', name: { pl: 'Lastryko (terrazzo)', en: 'Terrazzo' }, color: '#e7e2d8', pattern: 'terrazzo' }
];
export const DEFAULT_TILE_STYLE = 'white';

// Formaty płytek: tileW/tileH w mm (bok bazowy), block = liczba płytek na powtórzenie tekstury.
export const TILE_FORMATS = [
  { id: '10x10', labelKey: 'tile.format.10x10', name: { pl: '10 × 10 cm', en: '10 × 10 cm' }, tileW: 100, tileH: 100, block: 2 },
  { id: '20x20', labelKey: 'tile.format.20x20', name: { pl: '20 × 20 cm', en: '20 × 20 cm' }, tileW: 200, tileH: 200, block: 2 },
  { id: '30x60', labelKey: 'tile.format.30x60', name: { pl: '30 × 60 cm', en: '30 × 60 cm' }, tileW: 300, tileH: 600, block: 2 },
  { id: '60x30', labelKey: 'tile.format.60x30', name: { pl: '60 × 30 cm', en: '60 × 30 cm' }, tileW: 600, tileH: 300, block: 2 },
  { id: 'mosaic25', labelKey: 'tile.format.mosaic25', name: { pl: 'Mozaika 25 × 25 mm', en: 'Mosaic 25 × 25 mm' }, tileW: 25, tileH: 25, block: 10 }
];
export const DEFAULT_TILE_FORMAT = '30x60';
export const DEFAULT_TILE_ORIENT = 'h'; // 'h' = poziomo (długi bok poziomo), 'v' = pionowo
export const DEFAULT_TILE_GROUT = 'light';

export const TILE_GROUTS = {
  light: { id: 'light', labelKey: 'room.tileGrout.light', color: '#d7d5cf' },
  dark: { id: 'dark', labelKey: 'room.tileGrout.dark', color: '#33373b' }
};

// ── Normalizacja i wyszukiwanie ─────────────────────────────────────────────
export function normalizeFaucetType(v) {
  return FAUCET_TYPES.some((t) => t.id === v) ? v : DEFAULT_FAUCET_TYPE;
}
export function faucetTypeById(v) {
  const id = normalizeFaucetType(v);
  return FAUCET_TYPES.find((t) => t.id === id) || FAUCET_TYPES[0];
}
export function faucetMountForType(v) { return faucetTypeById(v).mount; }
export function faucetTypesForMount(mount) {
  const m = mount === 'wall' ? 'wall' : 'deck';
  return FAUCET_TYPES.filter((t) => t.mount === m);
}
export function normalizeFaucetColor(v) {
  return Object.prototype.hasOwnProperty.call(FAUCET_COLORS, v) ? v : DEFAULT_FAUCET_COLOR;
}
export function faucetColorById(v) { return FAUCET_COLORS[normalizeFaucetColor(v)]; }

export function normalizeTileStyle(v) {
  return TILE_STYLES.some((s) => s.id === v) ? v : DEFAULT_TILE_STYLE;
}
export function tileStyleById(v) {
  const id = normalizeTileStyle(v);
  return TILE_STYLES.find((s) => s.id === id) || TILE_STYLES[0];
}
export function normalizeTileFormat(v) {
  return TILE_FORMATS.some((f) => f.id === v) ? v : DEFAULT_TILE_FORMAT;
}
export function tileFormatById(v) {
  const id = normalizeTileFormat(v);
  return TILE_FORMATS.find((f) => f.id === id) || TILE_FORMATS[0];
}
export function normalizeTileOrient(v) { return v === 'v' ? 'v' : 'h'; }
export function normalizeTileGrout(v) { return v === 'dark' ? 'dark' : 'light'; }
export function tileGroutById(v) { return TILE_GROUTS[normalizeTileGrout(v)]; }

// Znormalizowane pola pasa płytek (zapis w store.wallBand).
export function normalizeTileBand(band) {
  const b = band && typeof band === 'object' ? band : {};
  return {
    style: normalizeTileStyle(b.style),
    format: normalizeTileFormat(b.format),
    orient: normalizeTileOrient(b.orient),
    grout: normalizeTileGrout(b.grout)
  };
}

// Pełna specyfikacja renderu pasa płytek: rozmiar pojedynczej płytki (mm), liczba płytek na powtórzenie
// tekstury i okres powtórzenia (mm). Używane przez scene.js (materiał ściany) i testy.
export function tileSpecFor(band) {
  const b = band && typeof band === 'object' ? band : {};
  const norm = normalizeTileBand(b);
  const style = tileStyleById(norm.style);
  const format = tileFormatById(norm.format);
  let tileW = format.tileW, tileH = format.tileH;
  if (norm.orient === 'h' && tileH > tileW) { const t = tileW; tileW = tileH; tileH = t; }
  else if (norm.orient === 'v' && tileW > tileH) { const t = tileW; tileW = tileH; tileH = t; }
  const cols = Math.max(1, format.block || 2), rows = Math.max(1, format.block || 2);
  const color = (typeof b.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.color)) ? b.color : style.color;
  const grout = tileGroutById(norm.grout);
  return {
    style: style.id, format: format.id, orient: norm.orient, grout: norm.grout,
    pattern: style.pattern, color, groutColor: grout.color,
    tileW, tileH, cols, rows, periodW: tileW * cols, periodH: tileH * rows
  };
}

// ── Wspólny katalog (JSON-serializowalny) ───────────────────────────────────
export const ELEMENT_CATEGORIES = [
  { id: 'faucet', labelKey: 'cat.faucet', name: { pl: 'Krany i baterie', en: 'Faucets & mixers' } },
  { id: 'tile', labelKey: 'cat.tile', name: { pl: 'Kafelki', en: 'Tiles' } }
];

export const ELEMENT_CATALOG = [
  ...FAUCET_TYPES.map((t) => ({
    id: t.id,
    category: 'faucet',
    labelKey: t.labelKey,
    name: { pl: t.name.pl, en: t.name.en },
    dimensions: { width: t.width, height: t.height, depth: t.depth },
    colors: t.colors.slice(),
    defaultColor: t.defaultColor,
    proc: t.proc,
    model: null,
    mount: t.mount,
    keywords: t.keywords
  })),
  ...TILE_FORMATS.map((f) => ({
    id: 'tile-' + f.id,
    category: 'tile',
    labelKey: f.labelKey,
    name: { pl: f.name.pl, en: f.name.en },
    dimensions: { width: f.tileW, height: f.tileH, depth: 8 },
    colors: TILE_STYLES.map((s) => s.id),
    defaultColor: DEFAULT_TILE_STYLE,
    proc: null,
    model: null,
    tileFormat: f.id,
    keywords: 'kafelki plytki tiles'
  }))
];

export function catalogByCategory(cat) {
  return ELEMENT_CATALOG.filter((e) => e.category === cat);
}
export function catalogEntryById(id) {
  return ELEMENT_CATALOG.find((e) => e.id === id) || null;
}
