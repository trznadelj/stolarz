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
  { id: 'terrazzo', labelKey: 'tile.style.terrazzo', name: { pl: 'Lastryko (terrazzo)', en: 'Terrazzo' }, color: '#e7e2d8', pattern: 'terrazzo' },
  // S239: kamień naturalny (ciepłe, matowe tło z fugami) — trawertyn i piaskowiec.
  { id: 'travertine', labelKey: 'tile.style.travertine', name: { pl: 'Trawertyn', en: 'Travertine' }, color: '#d2c4ab', pattern: 'stone', stone: 'travertine' },
  { id: 'sandstone', labelKey: 'tile.style.sandstone', name: { pl: 'Piaskowiec', en: 'Sandstone' }, color: '#d8c7a6', pattern: 'stone', stone: 'sandstone' }
];
export const DEFAULT_TILE_STYLE = 'white';

// Formaty płytek: tileW/tileH w mm (bok bazowy), block = liczba płytek na powtórzenie tekstury.
export const TILE_FORMATS = [
  { id: '10x10', labelKey: 'tile.format.10x10', name: { pl: '10 × 10 cm', en: '10 × 10 cm' }, tileW: 100, tileH: 100, block: 2 },
  { id: '20x20', labelKey: 'tile.format.20x20', name: { pl: '20 × 20 cm', en: '20 × 20 cm' }, tileW: 200, tileH: 200, block: 2 },
  // S288: duże kwadratowe kafelki 30×30 (przywrócone w demo Kuchnia)
  { id: '30x30', labelKey: 'tile.format.30x30', name: { pl: '30 × 30 cm', en: '30 × 30 cm' }, tileW: 300, tileH: 300, block: 2 },
  { id: '30x60', labelKey: 'tile.format.30x60', name: { pl: '30 × 60 cm', en: '30 × 60 cm' }, tileW: 300, tileH: 600, block: 2 },
  { id: '60x30', labelKey: 'tile.format.60x30', name: { pl: '60 × 30 cm', en: '60 × 30 cm' }, tileW: 600, tileH: 300, block: 2 },
  { id: 'mosaic25', labelKey: 'tile.format.mosaic25', name: { pl: 'Mozaika 25 × 25 mm', en: 'Mosaic 25 × 25 mm' }, tileW: 25, tileH: 25, block: 10 },
  // S239: metro (cegła 7,5 × 30 cm, wiązanie z przesunięciem 1/2 lub 1/3) i wielkoformat (60×120, 120×120).
  { id: 'metro', labelKey: 'tile.format.metro', name: { pl: 'Metro 7,5 × 30 cm (cegła)', en: 'Subway 7.5 × 30 cm (brick)' }, tileW: 300, tileH: 75, block: 2, bond: 'half' },
  { id: '60x120', labelKey: 'tile.format.60x120', name: { pl: '60 × 120 cm (wielkoformat)', en: '60 × 120 cm (large format)' }, tileW: 600, tileH: 1200, block: 1 },
  { id: '120x120', labelKey: 'tile.format.120x120', name: { pl: '120 × 120 cm (wielkoformat)', en: '120 × 120 cm (large format)' }, tileW: 1200, tileH: 1200, block: 1 }
];
export const DEFAULT_TILE_FORMAT = '30x60';
export const DEFAULT_TILE_ORIENT = 'h'; // 'h' = poziomo (długi bok poziomo), 'v' = pionowo
export const DEFAULT_TILE_GROUT = 'light';
export const DEFAULT_TILE_BOND = 'stack';
// S239: wykończenie pasa ściany za blatem: płytki / lamele / kamień.
export const BAND_TYPES = ['tiles', 'lamel', 'stone'];
export const TILE_BONDS = ['half', 'third', 'stack'];
// S239: lamele drewniane (panel ścienny) — listwa 30 mm, szczelina 15 mm, skok 45 mm, głębokość 18 mm.
export const LAMEL_SPEC = { slatW: 30, slatGap: 15, pitch: 45, slatDepth: 18 };
export const DEFAULT_LAMEL_COLOR = '#c8a97e';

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
export function normalizeBandType(v) { return v === 'lamel' ? 'lamel' : (v === 'stone' ? 'stone' : 'tiles'); }
export function normalizeTileBond(v) { return TILE_BONDS.indexOf(v) >= 0 ? v : DEFAULT_TILE_BOND; }
export function tileFormatDefaultBond(formatId) { const f = tileFormatById(formatId); return f && f.bond ? f.bond : DEFAULT_TILE_BOND; }

// Znormalizowane pola pasa płytek (zapis w store.wallBand).
export function normalizeTileBand(band) {
  const b = band && typeof band === 'object' ? band : {};
  return {
    style: normalizeTileStyle(b.style),
    format: normalizeTileFormat(b.format),
    orient: normalizeTileOrient(b.orient),
    grout: normalizeTileGrout(b.grout),
    bandType: normalizeBandType(b.bandType),
    bond: b.bond !== undefined ? normalizeTileBond(b.bond) : tileFormatDefaultBond(b.format)
  };
}

// ── Pas płytek (S148): ściany i dolna krawędź — wspólne dla panelu Pomieszczenie i testów ──
export const BAND_WALL_KEYS = ['front', 'back', 'left', 'right'];

// Wybrane ściany pasa płytek. Brak/niepoprawna/nieznana lista = wszystkie ściany (stare projekty).
export function bandWallSelection(band) {
  const raw = band && Array.isArray(band.walls) ? band.walls : [];
  const picked = BAND_WALL_KEYS.filter((k) => raw.indexOf(k) >= 0);
  return picked.length ? picked : BAND_WALL_KEYS.slice();
}

// Dolna krawędź pasa w mm (0 = od podłogi; np. 860 = nad blatem).
export function bandBottomMm(band) {
  const v = Number(band && band.bottom);
  return isFinite(v) && v > 0 ? v : 0;
}

// S239b: zakres pasa w mm. UWAGA na semantykę danych (S148, SAMPLE_STYLE): band.height = GÓRNA krawędź pasa
// (np. 1450 = pas od podłogi do 1450; z bottom=860 pas 860..1450). Zwraca null, gdy zakres jest pusty.
export function bandRangeFor(band, roomHeight) {
  if (!band || !band.enabled) return null;
  const hh = Number(roomHeight) > 0 ? Number(roomHeight) : 2500;
  const top = Math.min(Math.max(0, Number(band.height) || 0), hh);
  const bottom = Math.max(0, Math.min(top, Number(band.bottom) || 0));
  if (top - bottom < 0.5) return null;
  return { top, bottom };
}

// Zapis formularza panelu do store.wallBand: nadpisuje enabled/height/bottom/color/walls,
// zachowuje pozostałe pola pasa (spans, style, format, orient, grout), o ile nie podano ich w formularzu.
// Pusta lista ścian = wszystkie ściany (nigdy pusty pas bez ścian).
export function applyBandForm(prev, form) {
  const base = prev && typeof prev === 'object' ? Object.assign({}, prev) : {};
  const f = form || {};
  const rawWalls = Array.isArray(f.walls) ? f.walls : bandWallSelection(base);
  const picked = BAND_WALL_KEYS.filter((k) => rawWalls.indexOf(k) >= 0);
  const out = Object.assign(base, {
    enabled: !!f.enabled,
    height: Math.max(0, Number(f.height) || 0),
    bottom: Math.max(0, Number(f.bottom) || 0),
    color: f.color != null ? f.color : base.color,
    walls: picked.length ? picked : BAND_WALL_KEYS.slice()
  });
  if (f.style !== undefined) out.style = f.style;
  if (f.format !== undefined) out.format = f.format;
  if (f.orient !== undefined) out.orient = f.orient;
  if (f.grout !== undefined) out.grout = f.grout;
  if (f.bandType !== undefined) out.bandType = normalizeBandType(f.bandType);
  if (f.bond !== undefined) out.bond = normalizeTileBond(f.bond);
  return out;
}

// Pełna specyfikacja renderu pasa płytek: rozmiar pojedynczej płytki (mm), liczba płytek na powtórzenie
// tekstury i okres powtórzenia (mm). Używane przez scene.js (materiał ściany) i testy.
export function tileSpecFor(band) {
  const b = band && typeof band === 'object' ? band : {};
  const norm = normalizeTileBand(b);
  const colorOk = (typeof b.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.color));
  const grout = tileGroutById(norm.grout);
  // S239: lamele jako wykończenie pasa (panel ścienny za blatem) — bez płytek.
  if (norm.bandType === 'lamel') {
    return {
      bandType: 'lamel', style: 'lamel', format: 'lamel', orient: 'v', grout: norm.grout, bond: 'stack',
      pattern: 'lamel', color: colorOk ? b.color : DEFAULT_LAMEL_COLOR, groutColor: '#2a2419',
      tileW: LAMEL_SPEC.slatW, tileH: 0, cols: 0, rows: 0, periodW: 0, periodH: 0,
      slatW: LAMEL_SPEC.slatW, slatGap: LAMEL_SPEC.slatGap, pitch: LAMEL_SPEC.pitch, slatDepth: LAMEL_SPEC.slatDepth
    };
  }
  // S239: kamień — wymusza wzór kamienny (trawertyn/piaskowiec) i wielkoformat, jeśli wybrano mały format.
  let styleId = norm.style, formatId = norm.format;
  if (norm.bandType === 'stone') {
    if (tileStyleById(styleId).pattern !== 'stone') styleId = 'travertine';
    if (['60x120', '120x120'].indexOf(formatId) < 0) formatId = '60x120';
  }
  const style = tileStyleById(styleId);
  const format = tileFormatById(formatId);
  let tileW = format.tileW, tileH = format.tileH;
  if (norm.orient === 'h' && tileH > tileW) { const t = tileW; tileW = tileH; tileH = t; }
  else if (norm.orient === 'v' && tileW > tileH) { const t = tileW; tileW = tileH; tileH = t; }
  let cols = Math.max(1, format.block || 2), rows = Math.max(1, format.block || 2);
  const bond = norm.bond;
  // Wiązanie cegiełkowe: okres tekstury w pionie musi obejmować pełny cykl przesunięć (2 lub 3 rzędy).
  if (bond === 'half') rows = Math.max(2, rows + (rows % 2));
  else if (bond === 'third') rows = Math.max(3, Math.ceil(rows / 3) * 3);
  const color = colorOk ? b.color : style.color;
  return {
    bandType: norm.bandType, style: style.id, format: format.id, orient: norm.orient, grout: norm.grout, bond,
    pattern: style.pattern, stone: style.stone || null, color, groutColor: grout.color,
    zellige: !!b.zellige, // S372: ręcznie szkliwione płytki (zellige) — dodatkowa zmienność szkliwa w teksturze ściany
    tileW, tileH, cols, rows, periodW: tileW * cols, periodH: tileH * rows
  };
}

// S239: lista płytek w jednym okresie tekstury (mm) z uwzględnieniem wiązania (przesunięcie 1/2, 1/3, prosto).
// Płytki wystające za okres są dublowane po drugiej stronie (x ujemne/dodatnie), żeby tekstura się powtarzała.
export function tileGridFor(spec) {
  const sp = spec && spec.tileW ? spec : tileSpecFor({});
  const cols = Math.max(1, sp.cols | 0), rows = Math.max(1, sp.rows | 0);
  const tw = sp.tileW, th = sp.tileH, periodW = tw * cols;
  const bond = sp.bond || 'stack';
  const out = [];
  for (let r = 0; r < rows; r++) {
    let shift = 0;
    if (bond === 'half') shift = (r % 2) ? tw * 0.5 : 0;
    else if (bond === 'third') shift = (r % 3) * tw / 3;
    for (let c = 0; c < cols; c++) {
      const x = c * tw + shift;
      out.push({ x, y: r * th, w: tw, h: th, row: r, col: c });
      if (x + tw > periodW + 0.01) out.push({ x: x - periodW, y: r * th, w: tw, h: th, row: r, col: c });
      else if (x < -0.01) out.push({ x: x + periodW, y: r * th, w: tw, h: th, row: r, col: c });
    }
  }
  return out;
}

// S239: położenie listew lamelowych (mm) w zakresie [a, b] wzdłuż ściany.
export function lamelSlatsFor(a, b, spec) {
  const sp = spec && spec.pitch ? spec : tileSpecFor({ bandType: 'lamel' });
  const s0 = Math.min(a, b), s1 = Math.max(a, b);
  const out = [];
  const step = Math.max(10, sp.pitch);
  const w = Math.max(5, sp.slatW);
  for (let x = s0; x + w <= s1 + 0.01; x += step) out.push({ x0: x, x1: x + w, cx: x + w / 2 });
  return out;
}

// ── Wspólny katalog (JSON-serializowalny) ───────────────────────────────────
// == Kategoria: uchwyty meblowe i galki (S134) ==
// Wykonczenia PBR (wspolne dla uchwytow i galk; biala ceramika tylko dla galk).
export const HANDLE_FINISHES = {
  chrome: { id: 'chrome', labelKey: 'handle.finish.chrome', name: { pl: 'Chrom', en: 'Chrome' }, hex: 0xd7dadd, metalness: 0.95, roughness: 0.14 },
  black: { id: 'black', labelKey: 'handle.finish.black', name: { pl: 'Czarny mat', en: 'Matte black' }, hex: 0x1b1c1e, metalness: 0.5, roughness: 0.58 },
  brushedSteel: { id: 'brushedSteel', labelKey: 'handle.finish.brushedSteel', name: { pl: 'Stal szczotkowana', en: 'Brushed steel' }, hex: 0xb8bdc2, metalness: 0.85, roughness: 0.44 },
  brass: { id: 'brass', labelKey: 'handle.finish.brass', name: { pl: 'Mosiądz / miedź', en: 'Brass / copper' }, hex: 0xc9a24a, metalness: 0.88, roughness: 0.3 },
  gold: { id: 'gold', labelKey: 'handle.finish.gold', name: { pl: 'Złoty', en: 'Gold' }, hex: 0xd4af37, metalness: 0.92, roughness: 0.2 },
  // Skora (S156, uchwyt Flexa) - tylko dla typow skorzanych, nie trafia do HANDLE_FINISH_IDS.
  leather: { id: 'leather', labelKey: 'handle.finish.leather', name: { pl: 'Skóra brązowa', en: 'Brown leather' }, hex: 0x6b4423, metalness: 0.0, roughness: 0.8 },
  ceramicWhite: { id: 'ceramicWhite', labelKey: 'handle.finish.ceramicWhite', name: { pl: 'Biała ceramika', en: 'White ceramic' }, hex: 0xf2f0ea, metalness: 0.02, roughness: 0.28 }
};
export const HANDLE_FINISH_IDS = ['chrome', 'black', 'brushedSteel', 'brass', 'gold'];
export const KNOB_FINISH_IDS = HANDLE_FINISH_IDS.concat(['ceramicWhite']);
export const DEFAULT_HANDLE_FINISH = 'black';

// Rozstawy otworow montazowych uchwytow (cc, mm). Dlugosc uchwytu = rozstaw + zapas.
export const HANDLE_SPACINGS = [96, 128, 160, 192, 256];
export const DEFAULT_HANDLE_SPACING = 128;
export const HANDLE_LENGTH_ALLOWANCE = 28;
export const KNOB_DIAMETERS = [30, 35];
export const DEFAULT_KNOB_DIAMETER = 30;

// Typy uchwytow (kategoria 'handles'). shape decyduje o geometrii w scene-handles.js.
// dimensions: width = dlugosc przy domyslnym rozstawie, height = przekroj, depth = wystep do przodu.
export const HANDLE_TYPES = [
  {
    id: 'bar', labelKey: 'handle.type.bar',
    name: { pl: 'Pręt prosty (okrągły)', en: 'Straight bar (round)' },
    category: 'handles', proc: 'handle', shape: 'bar', mountHoles: 2,
    width: 156, height: 10, depth: 32,
    colors: HANDLE_FINISH_IDS, defaultColor: 'black',
    spacings: HANDLE_SPACINGS, defaultSpacing: DEFAULT_HANDLE_SPACING,
    keywords: 'uchwyt pret prosty okragly drawer pull bar handle'
  },
  {
    id: 'arc', labelKey: 'handle.type.arc',
    name: { pl: 'Łuk / pałąk (C)', en: 'Bow / C-pull' },
    category: 'handles', proc: 'handle', shape: 'arc', mountHoles: 2,
    width: 156, height: 10, depth: 44,
    colors: HANDLE_FINISH_IDS, defaultColor: 'black',
    spacings: HANDLE_SPACINGS, defaultSpacing: DEFAULT_HANDLE_SPACING,
    keywords: 'uchwyt luk palak C drawer bow pull handle'
  },
  {
    id: 'square', labelKey: 'handle.type.square',
    name: { pl: 'Kwadrat / usterka (10×10)', en: 'Square bar (10×10)' },
    category: 'handles', proc: 'handle', shape: 'square', mountHoles: 2,
    width: 156, height: 10, depth: 32,
    colors: HANDLE_FINISH_IDS, defaultColor: 'black',
    spacings: HANDLE_SPACINGS, defaultSpacing: DEFAULT_HANDLE_SPACING,
    keywords: 'uchwyt kwadrat profil 10x10 usterka square handle'
  },
  {
    id: 'edge', labelKey: 'handle.type.edge',
    name: { pl: 'Krawędziowy / zintegrowany', en: 'Edge / integrated profile' },
    category: 'handles', proc: 'handle', shape: 'edge', mountHoles: 0,
    width: 220, height: 22, depth: 14,
    colors: HANDLE_FINISH_IDS, defaultColor: 'brushedSteel',
    spacings: [], defaultSpacing: 0,
    keywords: 'uchwyt krawedziowy zintegrowany listwa edge profile handle'
  },
  // ==== S156: uchwyty z katalogu Belmeb - wpuszczane, krawedziowe, skorzane, relingowe ====
  {
    id: 'inset', labelKey: 'handle.type.inset',
    name: { pl: 'Wpuszczany (profil Gola, frez)', en: 'Inset (Gola profile, routed)' },
    category: 'handles', proc: 'handle', shape: 'inset', mountHoles: 0,
    width: 220, height: 24, depth: 4,
    colors: HANDLE_FINISH_IDS, defaultColor: 'black',
    spacings: [], defaultSpacing: 0,
    keywords: 'uchwyt wpuszczany frez gola profil inset recessed handle'
  },
  {
    id: 'hexa', labelKey: 'handle.type.hexa',
    name: { pl: 'Krawędziowy Hexa (profil sześciokątny)', en: 'Hexa edge (hexagonal profile)' },
    category: 'handles', proc: 'handle', shape: 'hexa', mountHoles: 0,
    width: 220, height: 20, depth: 14,
    colors: HANDLE_FINISH_IDS, defaultColor: 'brushedSteel',
    spacings: [], defaultSpacing: 0,
    keywords: 'uchwyt krawedziowy hexa szesciokatny profil edge hexagonal handle belmeb'
  },
  {
    id: 'flexa', labelKey: 'handle.type.flexa',
    name: { pl: 'Skórzany Flexa (pasek, 2 punkty)', en: 'Flexa leather (strap, 2 points)' },
    category: 'handles', proc: 'handle', shape: 'flexa', mountHoles: 2,
    width: 156, height: 20, depth: 26,
    colors: ['leather'].concat(HANDLE_FINISH_IDS), defaultColor: 'leather',
    spacings: HANDLE_SPACINGS, defaultSpacing: DEFAULT_HANDLE_SPACING,
    keywords: 'uchwyt skorzany flexa pasek skora leather strap handle belmeb'
  },
  {
    id: 'rail', labelKey: 'handle.type.rail',
    name: { pl: 'Relingowy UU59/BEN (pręt na słupkach)', en: 'Rail UU59/BEN (bar on posts)' },
    category: 'handles', proc: 'handle', shape: 'rail', mountHoles: 2,
    width: 220, height: 14, depth: 36,
    colors: HANDLE_FINISH_IDS, defaultColor: 'brushedSteel',
    spacings: [128, 192, 256, 320, 384], defaultSpacing: 192,
    keywords: 'uchwyt relingowy reling UU59 BEN pret slupki rail handle belmeb'
  },
  {
    id: 'profil3d', labelKey: 'handle.type.profil3d',
    name: { pl: 'Profilowy 3D (krawędziowy)', en: '3D profile (edge)' },
    category: 'handles', proc: 'handle', shape: 'profil3d', mountHoles: 0,
    width: 220, height: 20, depth: 20,
    colors: HANDLE_FINISH_IDS, defaultColor: 'black',
    spacings: [], defaultSpacing: 0,
    keywords: 'uchwyt profilowy 3D krawedziowy profil edge 3d profile handle'
  }
];
export const DEFAULT_HANDLE_TYPE = 'bar';

// Typy galk (kategoria 'knobs'). Srednica 30-35 mm (patrz KNOB_DIAMETERS).
export const KNOB_TYPES = [
  {
    id: 'round', labelKey: 'knob.type.round',
    name: { pl: 'Okrągła', en: 'Round' },
    category: 'knobs', proc: 'handle', shape: 'round', mountHoles: 1,
    width: 30, height: 30, depth: 28,
    colors: KNOB_FINISH_IDS, defaultColor: 'black',
    spacings: [], diameters: KNOB_DIAMETERS, defaultDiameter: 30,
    keywords: 'galka okragla round knob'
  },
  {
    id: 'tbar', labelKey: 'knob.type.tbar',
    name: { pl: 'Suwak / tuleja (T-bar)', en: 'T-bar / sleeve' },
    category: 'knobs', proc: 'handle', shape: 'tbar', mountHoles: 1,
    width: 40, height: 30, depth: 30,
    colors: KNOB_FINISH_IDS, defaultColor: 'brushedSteel',
    spacings: [], diameters: KNOB_DIAMETERS, defaultDiameter: 30,
    keywords: 'galka suwak tuleja T-bar sleeve knob'
  },
  {
    id: 'ceramic', labelKey: 'knob.type.ceramic',
    name: { pl: 'Ceramiczna / muszla', en: 'Ceramic shell' },
    category: 'knobs', proc: 'handle', shape: 'ceramic', mountHoles: 1,
    width: 35, height: 35, depth: 40,
    colors: KNOB_FINISH_IDS, defaultColor: 'ceramicWhite',
    spacings: [], diameters: KNOB_DIAMETERS, defaultDiameter: 35,
    keywords: 'galka ceramiczna muszla porcelain ceramic knob'
  },
  {
    id: 'crystal', labelKey: 'knob.type.crystal',
    name: { pl: 'Kryształowa (transparentna)', en: 'Crystal clear' },
    category: 'knobs', proc: 'handle', shape: 'crystal', mountHoles: 1,
    width: 30, height: 30, depth: 42,
    colors: HANDLE_FINISH_IDS, defaultColor: 'chrome',
    spacings: [], diameters: KNOB_DIAMETERS, defaultDiameter: 30,
    keywords: 'galka krysztalowa transparentna szklo crystal glass knob'
  }
];
export const DEFAULT_KNOB_TYPE = 'round';

export const ALL_HANDLE_TYPES = HANDLE_TYPES.concat(KNOB_TYPES);
export const HANDLE_TYPE_IDS = HANDLE_TYPES.map((t) => t.id);
export const KNOB_TYPE_IDS = KNOB_TYPES.map((t) => t.id);

export function handleTypeById(v) {
  return ALL_HANDLE_TYPES.find((t) => t.id === v) || null;
}
export function normalizeHandleType(v, fallback) {
  if (handleTypeById(v)) return v;
  return fallback != null ? fallback : DEFAULT_HANDLE_TYPE;
}
export function isKnobType(v) {
  const t = handleTypeById(v);
  return !!(t && t.category === 'knobs');
}
export function handleFinishesForType(v) {
  const t = handleTypeById(v);
  return t ? t.colors.slice() : HANDLE_FINISH_IDS.slice();
}
export function normalizeHandleFinish(v, typeId) {
  const t = handleTypeById(typeId);
  const allowed = t ? t.colors : HANDLE_FINISH_IDS;
  const def = t ? t.defaultColor : DEFAULT_HANDLE_FINISH;
  return allowed.indexOf(v) >= 0 ? v : def;
}
export function handleFinishById(v) {
  return HANDLE_FINISHES[v] || HANDLE_FINISHES[DEFAULT_HANDLE_FINISH];
}
// Rozstawy konkretnego typu uchwytu (S156: reling ma dłuższe rozstawy 128–384 mm).
export function handleSpacingsForType(typeId) {
  const t = handleTypeById(typeId);
  return (t && Array.isArray(t.spacings) && t.spacings.length) ? t.spacings.slice() : HANDLE_SPACINGS.slice();
}
export function normalizeHandleSpacing(v, typeId) {
  const n = Number(v);
  const t = handleTypeById(typeId);
  if (t && Array.isArray(t.spacings)) {
    if (!t.spacings.length) return 0;
    return t.spacings.indexOf(n) >= 0 ? n : t.defaultSpacing;
  }
  return HANDLE_SPACINGS.indexOf(n) >= 0 ? n : DEFAULT_HANDLE_SPACING;
}
export function normalizeKnobDiameter(v) {
  const n = Number(v);
  return KNOB_DIAMETERS.indexOf(n) >= 0 ? n : DEFAULT_KNOB_DIAMETER;
}
export function handleLengthForSpacing(cc) {
  return normalizeHandleSpacing(cc) + HANDLE_LENGTH_ALLOWANCE;
}

export const ELEMENT_CATEGORIES = [
  { id: 'faucet', labelKey: 'cat.faucet', name: { pl: 'Krany i baterie', en: 'Faucets & mixers' } },
  { id: 'tile', labelKey: 'cat.tile', name: { pl: 'Kafelki', en: 'Tiles' } },
  { id: 'handles', labelKey: 'cat.handles', name: { pl: 'Uchwyty meblowe', en: 'Furniture handles' } },
  { id: 'knobs', labelKey: 'cat.knobs', name: { pl: 'Gałki', en: 'Knobs' } }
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
  })),
  ...HANDLE_TYPES.map((t) => ({
    id: 'handle-' + t.id,
    category: 'handles',
    labelKey: t.labelKey,
    name: { pl: t.name.pl, en: t.name.en },
    dimensions: { width: t.width, height: t.height, depth: t.depth },
    colors: t.colors.slice(),
    defaultColor: t.defaultColor,
    proc: t.proc,
    model: null,
    shape: t.shape,
    mountHoles: t.mountHoles,
    spacings: t.spacings.slice(),
    defaultSpacing: t.defaultSpacing,
    keywords: t.keywords
  })),
  ...KNOB_TYPES.map((t) => ({
    id: 'knob-' + t.id,
    category: 'knobs',
    labelKey: t.labelKey,
    name: { pl: t.name.pl, en: t.name.en },
    dimensions: { width: t.width, height: t.height, depth: t.depth },
    colors: t.colors.slice(),
    defaultColor: t.defaultColor,
    proc: t.proc,
    model: null,
    shape: t.shape,
    mountHoles: t.mountHoles,
    diameters: t.diameters.slice(),
    defaultDiameter: t.defaultDiameter,
    keywords: t.keywords
  }))
];

export function catalogByCategory(cat) {
  return ELEMENT_CATALOG.filter((e) => e.category === cat);
}
export function catalogEntryById(id) {
  return ELEMENT_CATALOG.find((e) => e.id === id) || null;
}
