// S485: MIKROSTRUKTURA PBR — 3 warstwy tekstur dla kluczowych materiałów scen demo (kuchnia WOW + 10 kuchni ref + pokoje):
//   1) albedo (kolor bazowy + mikro-ziarno: okruchy/kryształy/pory/włókna),
//   2) normal (mikro-wysokość + rysy/porowatość/żłobki — 1024 px),
//   3) ORM (R = AO wgłębień, G = roughness, B = metalness * 255) — podpinane jako aoMap + roughnessMap + metalnessMap.
// Rozdzielczość: MICRO_SIZES (1024 px; dopuszczalny zakres 1024–2048 — opts.size).
// Moduł czysty (bez three/DOM) — testowalny w Node; materials.js opakowuje bufory w THREE.DataTexture.
// Materiały spoza recept (laminaty matowe, szkło, mosiądz, płyty MDF itd.) → null (stary pipeline PBR bez zmian = fallback).
import { pbrSpec, heightBufferToNormal, colorForParts, sampleParts, fbm, vnoise, hash2, hexToRgb } from './pbr-textures.js';

export const MICRO_VERSION = 1;
export const MICRO_SIZE_DEFAULT = 1024;
export const MICRO_SIZE_RANGE = Object.freeze({ min: 1024, max: 2048 });

// Recepty mikrostrktury: microHeight (udział mikro-wysokości w mapie normalnych), microAlbedo (modulacja koloru),
// microRough (wahania roughness), aoStrength (siła AO wgłębień), normalBoost (mnożnik siły normalnych),
// defOverrides (korekta definicji przed pbrSpec — np. ref-blaty zdefiniowane jako kind 'plain' dostają wzór kamienia/drewna).
export const MICRO_RECIPES = Object.freeze({
  terrazzo: Object.freeze({
    id: 'terrazzo', label: 'Lastryko (terrazzo)', size: 1024,
    microHeight: 0.10, microAlbedo: 0.10, microRough: 0.07, aoStrength: 0.5, normalBoost: 1.5,
    defOverrides: Object.freeze({ category: 'stone', terrazzo: true })
  }),
  travertine: Object.freeze({
    id: 'travertine', label: 'Trawertyn (honowany/strukturalny)', size: 1024,
    microHeight: 0.14, microAlbedo: 0.06, microRough: 0.10, aoStrength: 0.55, normalBoost: 1.35,
    defOverrides: Object.freeze({ category: 'stone' })
  }),
  brick: Object.freeze({
    id: 'brick', label: 'Biała cegła malowana', size: 1024,
    microHeight: 0.12, microAlbedo: 0.05, microRough: 0.10, aoStrength: 0.7, normalBoost: 1.25,
    defOverrides: Object.freeze({ category: 'stone', brick: true })
  }),
  fluted: Object.freeze({
    id: 'fluted', label: 'Fronty fluted (żłobkowane)', size: 1024,
    microHeight: 0.07, microAlbedo: 0.05, microRough: 0.06, aoStrength: 0.6, normalBoost: 1.2,
    defOverrides: Object.freeze({ kind: 'wood', fluted: true })
  }),
  wood: Object.freeze({
    id: 'wood', label: 'Drewno (usłojenie + pory)', size: 1024,
    microHeight: 0.08, microAlbedo: 0.05, microRough: 0.06, aoStrength: 0.45, normalBoost: 1.3,
    defOverrides: Object.freeze({ kind: 'wood' })
  }),
  stoneTop: Object.freeze({
    id: 'stoneTop', label: 'Kamień 30/40 mm (blaty, kompozyt)', size: 1024,
    microHeight: 0.08, microAlbedo: 0.09, microRough: 0.08, aoStrength: 0.4, normalBoost: 1.4,
    defOverrides: Object.freeze({ category: 'stone' })
  }),
  linen: Object.freeze({
    id: 'linen', label: 'Len / tkanina (splot + włókna)', size: 1024,
    microHeight: 0.10, microAlbedo: 0.06, microRough: 0.06, aoStrength: 0.5, normalBoost: 1.15,
    defOverrides: Object.freeze({ category: 'fabric' })
  })
});

export const MICRO_RECIPE_IDS = Object.freeze(Object.keys(MICRO_RECIPES));

const WOOD_WORDS = /\b(dąb|dab|oak|orzech|walnut|wenge|sosna|świerk|swierk|modrzew|jasion|ash|buk|beech|merbau|teak|palisander|zebrano|mahon|sonoma)\b/i;
const STONE_WORDS = /kompozyt|quartz|kwarc|granit|kamień|kamien|konglomerat|stone\b/i;

// Przypisanie materiału (definicja ze store) do recepty mikrostrktury (null = brak recepty → stary pipeline).
export function microRecipeFor(md) {
  if (!md || typeof md !== 'object' || !md.id) return null;
  const kind = md.kind || 'plain';
  if (kind === 'glass' || kind === 'mirror' || md.brass) return null;
  if (/^m-(mdf|hdf|ply|edge|band|glass|mirror|brass)/i.test(md.id)) return null;
  const txt = String(md.id) + ' ' + String(md.name || '');
  if (md.terrazzo || /terrazzo|lastryko/i.test(txt)) return MICRO_RECIPES.terrazzo;
  if (md.brick || /brick|cegła|cegla/i.test(txt)) return MICRO_RECIPES.brick;
  if (md.fluted) return MICRO_RECIPES.fluted;
  if (/travertine|trawertyn/i.test(txt) || (md.honed && md.category === 'stone')) return MICRO_RECIPES.travertine;
  if (kind === 'wood' || WOOD_WORDS.test(txt)) return MICRO_RECIPES.wood;
  if ((/-top$/i.test(md.id) || STONE_WORDS.test(txt) || md.category === 'stone') && kind !== 'fabric') return MICRO_RECIPES.stoneTop;
  if (md.category === 'fabric' || /linen|\blen\b|tkanina|fabric|wełna|welna/i.test(txt)) return MICRO_RECIPES.linen;
  return null;
}

function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
function clampByte(v) { return Math.max(0, Math.min(255, Math.round(v || 0))); }
function clampMicroSize(v) {
  const n = Math.round(Number(v) || MICRO_SIZE_DEFAULT);
  return Math.max(MICRO_SIZE_RANGE.min, Math.min(MICRO_SIZE_RANGE.max, n));
}

// Funkcje mikro-ziarna (okresowe; x/y w [0,1), px/py = piksel). Zwracają 0..1.
// Tanie: pojedyncze vnoise + hash2 na piksel (pełny fbm zostaje w warstwie bazowej sampleParts).
function microValue(id, x, y, px, py, seed) {
  const speck = hash2(px, py, seed + 13);
  const speck2 = hash2(px, py, seed + 29);
  switch (id) {
    case 'terrazzo': {
      // kruszywo: drobne ziarno wewnątrz okruchów i w spoiwie (≈1–2 px na 1024)
      const g = vnoise(x, y, 140, 140, seed + 11);
      const g2 = vnoise(x, y, 70, 70, seed + 17);
      return clamp01(0.5 + 0.22 * (g - 0.5) + 0.16 * (g2 - 0.5) + 0.26 * (speck - 0.5) + 0.08 * (speck2 - 0.5));
    }
    case 'travertine': {
      // porowatość + drobne poziome smugi osadu (włóknisty trawertyn)
      const fine = vnoise(x, y, 90, 60, seed + 11);
      const pn = vnoise(x, y, 72, 46, seed + 17);
      const pores = Math.max(0, 0.42 - pn);
      return clamp01(0.52 + 0.30 * (fine - 0.5) - 1.2 * pores + 0.14 * (speck - 0.5));
    }
    case 'brick': {
      // malowana cegła: stippling wałka + ziarno zaprawy
      const roll = vnoise(x, y, 110, 110, seed + 11);
      return clamp01(0.5 + 0.26 * (roll - 0.5) + 0.24 * (speck - 0.5) + 0.08 * (speck2 - 0.5));
    }
    case 'fluted': {
      // żłobki: drobne pory biegnące wzdłuż reeda (pion) + pyłki
      const grain = vnoise(x, y, 90, 6, seed + 11);
      return clamp01(0.5 + 0.28 * (grain - 0.5) + 0.16 * (speck - 0.5));
    }
    case 'wood': {
      // usłojenie: podłużne włókna + drobne pory naczyniowe
      const fibre = vnoise(x, y, 80, 8, seed + 11);
      const pores = Math.max(0, 0.38 - vnoise(x, y, 64, 20, seed + 19));
      return clamp01(0.52 + 0.30 * (fibre - 0.5) + 0.14 * (speck - 0.5) - 0.45 * pores);
    }
    case 'stoneTop': {
      // kamień/kompozyt 30–40 mm: kryształy (drobne iskry) + chmurka żyłek
      const cloud = vnoise(x, y, 130, 130, seed + 11);
      return clamp01(0.5 + 0.26 * (cloud - 0.5) + 0.30 * (speck - 0.5) + 0.10 * (speck2 - 0.5));
    }
    default: {
      // len / tkanina: drobny splot włókien + nierównomierność przędzy (slub)
      const weave = Math.sin(x * 220 * Math.PI * 2) * Math.sin(y * 220 * Math.PI * 2);
      const slub = vnoise(x, y, 100, 100, seed + 11);
      return clamp01(0.5 + 0.30 * weave + 0.18 * (slub - 0.5) + 0.08 * (speck - 0.5));
    }
  }
}

// Spec efektu mikrostrktury (bez generowania pikseli) — do testów i materiałów.
export function microSpecFor(md, opts) {
  const recipe = microRecipeFor(md);
  if (!recipe) return null;
  const reqSize = opts && opts.size ? Math.round(Number(opts.size)) : 0;
  // produkcja: 1024–2048 px (MICRO_SIZE_RANGE); mniejsze wymuszone rozmiary (podgląd/testy) przechodzą bez clampu
  const size = reqSize > 0 && reqSize < MICRO_SIZE_RANGE.min ? Math.max(16, reqSize) : clampMicroSize(reqSize || recipe.size || MICRO_SIZE_DEFAULT);
  const eff = Object.assign({}, md, recipe.defOverrides || {});
  const baseSpec = pbrSpec(eff);
  const spec = Object.assign({}, baseSpec, { size });
  if (recipe.id === 'stoneTop' && spec.subtype === 'concrete') {
    // kompozyt/kamień bez wzoru (marmur/trawertyn mają własne): półmat honowany, nie surowy beton
    spec.roughnessBase = 0.42; spec.roughnessRange = 0.09; spec.normalStrength = 3.2; spec.normalScale = 0.7;
  }
  if (recipe.id === 'linen') { spec.roughnessBase = 0.86; spec.roughnessRange = 0.06; }
  return { recipe, spec, size };
}

// Generuje 3 warstwy mikrostrktury: albedo, normal, orm (R=AO, G=roughness, B=metalness*255).
// Zwraca null dla materiałów spoza recept (fallback do pbr-textures.js).
export function microLayersFor(md, opts) {
  const ms = microSpecFor(md, opts);
  if (!ms) return null;
  const { recipe, spec, size } = ms;
  const n = size * size;
  const seed = spec.seed >>> 0;
  const mseed = (seed ^ 0x85ebca6b) >>> 0;
  const base = hexToRgb(md.color);
  const albedo = new Uint8ClampedArray(n * 4);
  const height = new Float32Array(n);
  const micro = new Float32Array(n);
  const rgb = [0, 0, 0];
  for (let py = 0; py < size; py++) {
    const y = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / size;
      const i = py * size + px;
      const p = sampleParts(spec, x, y, seed);
      const mv = microValue(recipe.id, x, y, px, py, mseed);
      micro[i] = mv;
      height[i] = clamp01(p.h + recipe.microHeight * (mv - 0.5));
      colorForParts(spec, p, base, rgb);
      const mod = 1 + recipe.microAlbedo * (mv - 0.5) * 2;
      const o = i * 4;
      albedo[o] = clampByte(rgb[0] * mod);
      albedo[o + 1] = clampByte(rgb[1] * mod);
      albedo[o + 2] = clampByte(rgb[2] * mod);
      albedo[o + 3] = 255;
    }
  }
  const normal = heightBufferToNormal(height, size, size, (spec.normalStrength || 2) * (recipe.normalBoost || 1), true);
  // ORM: R = AO (wgłębienia względem lokalnej średniej 5×5 + mikroporowatość), G = roughness, B = metallic*255, A = 255
  const tmp = new Float32Array(n);
  for (let py = 0; py < size; py++) {
    const row = py * size;
    for (let px = 0; px < size; px++) {
      const x0 = (px - 2 + size) % size, x1 = (px - 1 + size) % size, x3 = (px + 1) % size, x4 = (px + 2) % size;
      tmp[row + px] = (height[row + x0] + height[row + x1] + height[row + px] + height[row + x3] + height[row + x4]) * 0.2;
    }
  }
  const orm = new Uint8ClampedArray(n * 4);
  const rBase = spec.roughnessBase == null ? 0.5 : spec.roughnessBase;
  const rRange = spec.roughnessRange == null ? 0.1 : spec.roughnessRange;
  for (let py = 0; py < size; py++) {
    const y0 = ((py - 2 + size) % size) * size, y1 = ((py - 1 + size) % size) * size, y2 = py * size, y3 = ((py + 1) % size) * size, y4 = ((py + 2) % size) * size;
    for (let px = 0; px < size; px++) {
      const i = py * size + px;
      const avg = (tmp[y0 + px] + tmp[y1 + px] + tmp[y2 + px] + tmp[y3 + px] + tmp[y4 + px]) * 0.2;
      const h = height[i];
      const cav = Math.min(1, Math.max(0, avg - h) * 46); // wgłębienie względem lokalnej średniej (pory, rowki, fugi)
      let ao = 1 - recipe.aoStrength * 0.80 * cav;
      ao *= 1 - recipe.aoStrength * 0.32 * Math.max(0, 0.46 - micro[i]) * 2.4; // mikroporowatość
      ao = clamp01(ao);
      const rough = clamp01(rBase + rRange * (0.5 - h) * 2 + recipe.microRough * (micro[i] - 0.5) * 2);
      const o = i * 4;
      orm[o] = clampByte(ao * 255);
      orm[o + 1] = clampByte(rough * 255);
      orm[o + 2] = 255; // metallic multiplier = 1.0 (o metalness decyduje materiał)
      orm[o + 3] = 255;
    }
  }
  return { recipe, spec, size, albedo, normal, orm };
}
