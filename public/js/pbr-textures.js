// Proceduralne tekstury PBR (mapa koloru + mapa normalnych + roughness) - czysty JavaScript,
// bez DOM i bez zaleznosci od three.js. Dzieki temu generator jest deterministyczny i testowalny w Node,
// a materials.js opakowuje gotowe bufory RGBA w THREE.DataTexture (scena), gltf-export.js w PNG (GLB).
//
// Zestawy: drewno (uslojenie), laminat (gladki/matowy), kamien/beton (beton, marmur, trawertyn, lupek),
// tkanina (splot). Wszystkie tekstury sa bezszwowe (periodyczne) i generowane z ziarna (seed)
// wyliczanego ze stabilnego identyfikatora materialu - ten sam dekor daje zawsze te same piksele.

export const PBR_VERSION = 1;

// Rozdzielczosci: drewno i kamien 512 (widoczne uslojenie/ziarno), laminat i tkanina 256 (drobny detal).
export const PBR_SIZES = { wood: 512, stone: 512, laminate: 256, fabric: 256 };

export function hashString(s) {
  let h = 2166136261;
  const str = String(s == null ? '' : s);
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function hexToRgb(input) {
  if (Array.isArray(input)) return [clampByte(input[0]), clampByte(input[1]), clampByte(input[2])];
  let s = String(input == null ? '#cccccc' : input).trim().replace(/^#/, '');
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  if (!/^[0-9a-fA-F]{6}$/.test(s)) s = 'cccccc';
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clampByte(v) { return Math.max(0, Math.min(255, Math.round(v || 0))); }
function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
function wrap01(v) { return v - Math.floor(v); }

// Szybki deterministyczny hash 2D (bez alokacji). Zwraca 0..1.
function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Periodyczny value noise: px/py to liczba komorek w jednym przebiegu tekstury (zawijanie na krawedziach).
function vnoise(x, y, px, py, seed) {
  const fx0 = x * px, fy0 = y * py;
  const xi = Math.floor(fx0), yi = Math.floor(fy0);
  const fx = fx0 - xi, fy = fy0 - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px;
  const y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Frakcyjny szum (fBm) na periodycznym value noise. x,y w [0,1).
function fbm(x, y, px, py, octaves, seed) {
  let amp = 0.5, sum = 0, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoise(x, y, px << o, py << o, seed + o * 1013);
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

// --- profile materialow ---

// Czytelny profil PBR dla definicji materialu ze store (md: { id, name, kind, color, category }).
export function pbrSpec(md) {
  const id = String((md && md.id) || '');
  const name = String((md && md.name) || '');
  const kind = (md && md.kind) || 'plain';
  const category = (md && md.category) || '';
  const seed = hashString(id || name || 'material');
  if (kind === 'wood') {
    return {
      family: 'wood', subtype: 'grain', size: PBR_SIZES.wood, seed,
      normalStrength: 7, normalScale: 0.9, roughnessBase: 0.46, roughnessRange: 0.16,
      metalness: 0.02, textureScale: 600
    };
  }
  if (category === 'stone') {
    let subtype = 'concrete';
    if (/marble|marmur|onyx|onyks/i.test(id + ' ' + name)) subtype = 'marble';
    else if (/travertine|trawertyn/i.test(id + ' ' + name)) subtype = 'travertine';
    else if (/slate|lupek/i.test(id + ' ' + name)) subtype = 'slate';
    const base = { concrete: 0.70, marble: 0.26, travertine: 0.55, slate: 0.60 }[subtype];
    const range = { concrete: 0.16, marble: 0.07, travertine: 0.14, slate: 0.14 }[subtype];
    const strength = { concrete: 6, marble: 2.5, travertine: 5, slate: 6 }[subtype];
    return {
      family: 'stone', subtype, size: PBR_SIZES.stone, seed,
      normalStrength: strength, normalScale: 0.85, roughnessBase: base, roughnessRange: range,
      metalness: 0.0, textureScale: 900
    };
  }
  if (category === 'fabric') {
    return {
      family: 'fabric', subtype: 'weave', size: PBR_SIZES.fabric, seed,
      normalStrength: 5, normalScale: 0.7, roughnessBase: 0.85, roughnessRange: 0.1,
      metalness: 0.0, textureScale: 500
    };
  }
  const gloss = /gloss|lakier|po.?ysk/i.test(id + ' ' + name);
  return {
    family: 'laminate', subtype: gloss ? 'gloss' : 'matte', size: PBR_SIZES.laminate, seed,
    normalStrength: gloss ? 1.5 : 3, normalScale: gloss ? 0.45 : 0.8,
    roughnessBase: gloss ? 0.09 : 0.36, roughnessRange: gloss ? 0.03 : 0.1,
    metalness: 0.02, textureScale: 600
  };
}

// Ziarno wspolne dla map normalnych/roughness danego typu (nie zalezy od konkretnego dekoru).
export function familySeed(family, subtype) {
  return hashString('stolarz-pbr:' + family + ':' + (subtype || ''));
}

// --- probki wysokosci i koloru (x,y w [0,1), okresowe) ---

function poreNoise(x, y, px, py, seed) {
  const n = fbm(x, y, px, py, 2, seed);
  const t = Math.max(0, 0.40 - n) * 2.5;
  return Math.min(1, t * t);
}

function woodParts(x, y, seed) {
  const warp = fbm(x, y, 3, 2, 3, seed + 11);
  const streak = fbm(x, y, 14, 2, 3, seed + 23);
  const fine = fbm(x, y, 48, 12, 2, seed + 37);
  const phase = x * 18 + warp * 0.9 + streak * 0.6;
  const ring = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
  const groove = Math.pow(ring, 1.6);
  const h = clamp01(0.44 + 0.26 * (groove - 0.5) + 0.28 * (streak - 0.5) + 0.12 * (fine - 0.5));
  return { h, streak, groove, fine };
}

function laminateParts(x, y, seed) {
  const n = fbm(x, y, 6, 6, 3, seed + 11);
  const fine = fbm(x, y, 48, 48, 2, seed + 23);
  return { h: clamp01(0.5 + 0.06 * (n - 0.5) + 0.05 * (fine - 0.5)), n, fine };
}

function stoneParts(subtype, x, y, seed) {
  if (subtype === 'marble') {
    const n = fbm(x, y, 4, 4, 4, seed + 11);
    const warp = fbm(x, y, 2, 2, 2, seed + 23);
    const xx = wrap01(x + 0.08 * (warp - 0.5));
    const v = Math.abs(fbm(xx, y, 5, 5, 4, seed + 37) - 0.5);
    const vein = Math.pow(Math.max(0, 1 - v * 12), 3);
    const fine = fbm(x, y, 16, 16, 2, seed + 41);
    return { h: clamp01(0.5 - 0.16 * vein + 0.06 * (n - 0.5) + 0.02 * (fine - 0.5)), n, vein, fine };
  }
  if (subtype === 'travertine') {
    const n = fbm(x, y, 4, 4, 4, seed + 11);
    const warp = fbm(x, y, 2, 4, 3, seed + 23);
    const band = 0.5 + 0.5 * Math.sin((y * 6 + warp * 0.8) * Math.PI * 2);
    const fine = fbm(x, y, 40, 24, 2, seed + 37);
    const pore = poreNoise(x, y, 40, 24, seed + 53);
    return { h: clamp01(0.5 + 0.20 * (band - 0.5) + 0.18 * (n - 0.5) - 0.22 * pore), n, band, fine, pore };
  }
  if (subtype === 'slate') {
    const n = fbm(x, y, 3, 10, 4, seed + 11);
    const ridge = 1 - Math.abs(2 * n - 1);
    const fine = fbm(x, y, 32, 16, 2, seed + 23);
    return { h: clamp01(0.5 + 0.34 * (ridge - 0.5) + 0.14 * (fine - 0.5)), n, ridge, fine };
  }
  // beton
  const n = fbm(x, y, 5, 5, 5, seed + 11);
  const fine = fbm(x, y, 40, 40, 3, seed + 23);
  const pore = poreNoise(x, y, 40, 40, seed + 29);
  return { h: clamp01(0.56 + 0.32 * (n - 0.5) + 0.10 * (fine - 0.5) - 0.24 * pore), n, fine, pore };
}

function fabricParts(x, y, seed) {
  const weave = Math.sin(x * 36 * Math.PI * 2) * Math.sin(y * 36 * Math.PI * 2);
  const n = fbm(x, y, 16, 16, 2, seed + 11);
  return { h: clamp01(0.5 + 0.24 * weave + 0.12 * (n - 0.5)), weave, n };
}

function sampleParts(spec, x, y, seed) {
  if (spec.family === 'wood') return woodParts(x, y, seed);
  if (spec.family === 'stone') return stoneParts(spec.subtype, x, y, seed);
  if (spec.family === 'fabric') return fabricParts(x, y, seed);
  return laminateParts(x, y, seed);
}

// Mapa koloru (RGBA, sRGB) - barwa bazowa materialu modulowana tekstura.
export function generateColorMap(spec, baseColor) {
  const size = spec.size || PBR_SIZES[spec.family] || 256;
  const buf = new Uint8ClampedArray(size * size * 4);
  const base = hexToRgb(baseColor);
  const seed = spec.seed >>> 0;
  const isStone = spec.family === 'stone';
  const sub = spec.subtype;
  for (let py = 0; py < size; py++) {
    const y = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / size;
      const p = sampleParts(spec, x, y, seed);
      let tone = 1, rShift = 0, gShift = 0, bShift = 0;
      if (spec.family === 'wood') {
        tone = 0.84 + 0.24 * p.groove + 0.10 * (p.streak - 0.5) + 0.04 * (p.fine - 0.5);
        // delikatne ciemniejsze sloje (drobne wlokna)
        tone -= 0.05 * Math.max(0, 0.42 - p.streak);
      } else if (spec.family === 'laminate') {
        tone = 0.985 + 0.03 * (p.n - 0.5) + 0.025 * (p.fine - 0.5);
      } else if (spec.family === 'fabric') {
        tone = 0.94 + 0.08 * p.weave + 0.04 * (p.n - 0.5);
      } else if (sub === 'marble') {
        tone = 0.95 + 0.08 * (p.n - 0.5) + 0.03 * (p.fine - 0.5) - 0.20 * p.vein;
        rShift = -12 * p.vein; gShift = -10 * p.vein; bShift = -6 * p.vein;
      } else if (sub === 'travertine') {
        tone = 0.88 + 0.10 * (p.band - 0.5) + 0.12 * (p.n - 0.5) + 0.05 * (p.fine - 0.5) - 0.30 * p.pore;
      } else if (sub === 'slate') {
        tone = 0.78 + 0.22 * p.ridge + 0.12 * (p.fine - 0.5);
      } else {
        // beton
        tone = 0.82 + 0.34 * p.n + 0.06 * (p.fine - 0.5) - 0.32 * p.pore;
      }
      const o = (py * size + px) * 4;
      buf[o] = clampByte(base[0] * tone + rShift);
      buf[o + 1] = clampByte(base[1] * tone + gShift);
      buf[o + 2] = clampByte(base[2] * tone + bShift);
      buf[o + 3] = 255;
    }
  }
  return buf;
}

// Zamienia bufor wysokosci (Float32 0..1) na mape normalnych w przestrzeni stycznych (RGBA).
export function heightBufferToNormal(height, w, h, strength, wrap) {
  const s = strength == null ? 2 : strength;
  const out = new Uint8ClampedArray(w * h * 4);
  const idx = (i, n) => wrap ? ((i % n) + n) % n : (i < 0 ? 0 : (i >= n ? n - 1 : i));
  for (let y = 0; y < h; y++) {
    const yt = idx(y - 1, h), yb = idx(y + 1, h);
    for (let x = 0; x < w; x++) {
      const xl = idx(x - 1, w), xr = idx(x + 1, w);
      const dx = (height[y * w + xr] - height[y * w + xl]) * s;
      const dy = (height[yb * w + x] - height[yt * w + x]) * s;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const nx = -dx / len, ny = -dy / len, nz = 1 / len;
      const o = (y * w + x) * 4;
      out[o] = Math.round((nx * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }
  return out;
}

// Zgodnosc wsteczna: wejscie to RGBA z kanalem R jako wysokoscia (np. szara mapa 8-bit).
export function heightToNormalMap(data, w, h, strength, wrap) {
  const height = new Float32Array(w * h);
  for (let i = 0, n = w * h; i < n; i++) height[i] = data[i * 4] / 255;
  return heightBufferToNormal(height, w, h, strength, !!wrap);
}

// Mapy wspolne dla rodziny: normalna (RGBA) + roughness (R=1, G=roughness, B=metallic=1, A=1).
export function generateFamilyMaps(spec) {
  const size = spec.size || PBR_SIZES[spec.family] || 256;
  const seed = familySeed(spec.family, spec.subtype);
  const height = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    const y = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / size;
      height[py * size + px] = sampleParts(spec, x, y, seed).h;
    }
  }
  const normal = heightBufferToNormal(height, size, size, spec.normalStrength, true);
  const roughness = new Uint8ClampedArray(size * size * 4);
  const base = spec.roughnessBase == null ? 0.5 : spec.roughnessBase;
  const range = spec.roughnessRange == null ? 0.1 : spec.roughnessRange;
  for (let i = 0, n = size * size; i < n; i++) {
    // nizsze obszary (rowki, pory) sa bardziej chropowate; wyzsze - gladsze
    const r = clamp01(base + range * (0.5 - height[i]) * 2);
    const o = i * 4;
    roughness[o] = 255;
    roughness[o + 1] = Math.round(r * 255);
    roughness[o + 2] = 255; // metallic multiplier = 1.0 (o czynniku decyduje metalness materialu)
    roughness[o + 3] = 255;
  }
  return { size, normal, roughness };
}

// Wygodny komplet (do testow / podgladu): kolor + normalna + roughness dla materialu.
export function generatePBR(md) {
  const spec = pbrSpec(md);
  const maps = generateFamilyMaps(spec);
  const color = generateColorMap(spec, md && md.color);
  return { spec, size: maps.size, color, normal: maps.normal, roughness: maps.roughness };
}
