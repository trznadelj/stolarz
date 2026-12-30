// Biblioteka podłóg (S197): presety paneli laminowanych (Egger-style), płytek, mikrocementu i jodełki.
// Moduł czysty (bez three.js): dane presetów + proceduralne tekstury rysowane na canvas 2D.
// scene.js tworzy z tych canvasów THREE.CanvasTexture (mapa koloru + mapa roughness).
import * as THREE from 'three';
import { clamp } from './util.js';

export const GROUPS = [
  { id: 'planks', labelKey: 'floor.group.planks' },
  { id: 'tiles', labelKey: 'floor.group.tiles' },
  { id: 'other', labelKey: 'floor.group.other' }
];

// Pola wspólne: id, group ('planks' | 'tiles' | 'other'), kind ('planks' | 'tiles' | 'microcement' | 'herringbone'),
// name { pl, en }, base (hex), tileMm (ile mm podłogi pokrywa jedno powtórzenie tekstury), size (px canvasu),
// toneVar/hueVar/satVar (wariacje koloru), grain (usłojenie 0..1), bevel (fazowanie 0..1), knots (szansa sęka),
// roughness (docelowy roughness materiału), rotation (obrót UV w radianach, np. jodełka 45°).
export const PRESETS = [
  // --- Panele laminowane (deski) ---
  { id: 'oak-sonoma', group: 'planks', kind: 'planks', name: { pl: 'Dąb Sonoma', en: 'Sonoma Oak' }, base: '#b98d5f',
    tileMm: 2520, size: 1536, plankW: 192, plankL: 1260, toneVar: 0.035, hueVar: 1.0, satVar: 0.035, grain: 0.62, bevel: 0.4, knots: 0.10, roughness: 0.42 },
  { id: 'oak-natural', group: 'planks', kind: 'planks', name: { pl: 'Dąb naturalny', en: 'Natural Oak' }, base: '#c69f6c',
    tileMm: 2520, size: 1536, plankW: 192, plankL: 1260, toneVar: 0.035, hueVar: 1.0, satVar: 0.03, grain: 0.58, bevel: 0.35, knots: 0.12, roughness: 0.45 },
  { id: 'oak-bleached', group: 'planks', kind: 'planks', name: { pl: 'Dąb bielony', en: 'Bleached Oak' }, base: '#d9c8a9',
    tileMm: 2520, size: 1536, plankW: 192, plankL: 1260, toneVar: 0.03, hueVar: 0.8, satVar: 0.025, grain: 0.5, bevel: 0.35, knots: 0.06, roughness: 0.48 },
  { id: 'ash', group: 'planks', kind: 'planks', name: { pl: 'Jesion', en: 'Ash' }, base: '#cbb794',
    tileMm: 2520, size: 1536, plankW: 192, plankL: 1260, toneVar: 0.03, hueVar: 0.9, satVar: 0.025, grain: 0.55, bevel: 0.35, knots: 0.10, roughness: 0.5 },
  { id: 'walnut', group: 'planks', kind: 'planks', name: { pl: 'Orzech', en: 'Walnut' }, base: '#7d5940',
    tileMm: 2520, size: 1536, plankW: 192, plankL: 1260, toneVar: 0.04, hueVar: 1.2, satVar: 0.04, grain: 0.75, bevel: 0.35, knots: 0.18, roughness: 0.38 },
  { id: 'oak-grey', group: 'planks', kind: 'planks', name: { pl: 'Dąb szary', en: 'Grey Oak' }, base: '#9a9389',
    tileMm: 2520, size: 1536, plankW: 192, plankL: 1260, toneVar: 0.035, hueVar: 0.7, satVar: 0.02, grain: 0.6, bevel: 0.38, knots: 0.10, roughness: 0.46 },
  { id: 'wenge', group: 'planks', kind: 'planks', name: { pl: 'Wenge', en: 'Wenge' }, base: '#4e3a2e',
    tileMm: 2520, size: 1536, plankW: 192, plankL: 1260, toneVar: 0.04, hueVar: 1.0, satVar: 0.04, grain: 0.8, bevel: 0.3, knots: 0.14, roughness: 0.35 },
  { id: 'oak-rustic', group: 'planks', kind: 'planks', name: { pl: 'Dąb rustykalny', en: 'Rustic Oak' }, base: '#ab7c4b',
    tileMm: 2520, size: 1536, plankW: 192, plankL: 1260, toneVar: 0.04, hueVar: 1.3, satVar: 0.04, grain: 0.9, bevel: 0.5, knots: 0.42, roughness: 0.55 },

  // --- Płytki ---
  { id: 'tile-concrete', group: 'tiles', kind: 'tiles', name: { pl: 'Beton 60×60', en: 'Concrete 60×60' }, base: '#b9b6b0',
    altBase: '#b0ada7', tileW: 600, tileH: 600, tileMm: 1800, size: 1024, toneVar: 0.05, hueVar: 1.2, groutMm: 3, groutColor: '#8e8d88',
    veins: 0.15, speck: 0.6, roughness: 0.62 },
  { id: 'tile-white', group: 'tiles', kind: 'tiles', name: { pl: 'Biel 60×60', en: 'White 60×60' }, base: '#eceae4',
    altBase: '#e6e4dd', tileW: 600, tileH: 600, tileMm: 1800, size: 1024, toneVar: 0.025, hueVar: 0.8, groutMm: 2.5, groutColor: '#b9b7b1',
    veins: 0.1, speck: 0.25, glossy: true, roughness: 0.30 },
  { id: 'tile-beige', group: 'tiles', kind: 'tiles', name: { pl: 'Beż 60×60', en: 'Beige 60×60' }, base: '#d8c8af',
    altBase: '#d0bfa4', tileW: 600, tileH: 600, tileMm: 1800, size: 1024, toneVar: 0.045, hueVar: 1.2, groutMm: 3, groutColor: '#a79d8c',
    veins: 0.12, speck: 0.4, roughness: 0.48 },
  { id: 'tile-graphite', group: 'tiles', kind: 'tiles', name: { pl: 'Grafit 60×60', en: 'Graphite 60×60' }, base: '#4b4e52',
    altBase: '#43464a', tileW: 600, tileH: 600, tileMm: 1800, size: 1024, toneVar: 0.05, hueVar: 1.0, groutMm: 2.5, groutColor: '#2e3033',
    veins: 0.18, speck: 0.5, glossy: true, roughness: 0.28 },
  { id: 'tile-terracotta', group: 'tiles', kind: 'tiles', name: { pl: 'Terakota 30×30', en: 'Terracotta 30×30' }, base: '#b2603f',
    altBase: '#a8583a', tileW: 300, tileH: 300, tileMm: 1200, size: 1024, toneVar: 0.07, hueVar: 3.0, groutMm: 4, groutColor: '#8c8a80',
    veins: 0.1, speck: 0.9, roughness: 0.68 },
  { id: 'tile-check', group: 'tiles', kind: 'tiles', pattern: 'checker', name: { pl: 'Karo czarno-białe 30×30', en: 'Checkerboard 30×30' }, base: '#e7e2d7',
    altBase: '#3a3c40', tileW: 300, tileH: 300, tileMm: 1200, size: 1024, toneVar: 0.03, hueVar: 1.0, groutMm: 3, groutColor: '#9b9891',
    veins: 0.05, speck: 0.2, glossy: true, roughness: 0.26 },
  { id: 'tile-large', group: 'tiles', kind: 'tiles', name: { pl: 'Wielkoformat 60×60', en: 'Large-format 60×60' }, base: '#cfccc4',
    altBase: '#c7c4bc', tileW: 600, tileH: 600, tileMm: 1800, size: 1024, toneVar: 0.04, hueVar: 1.2, groutMm: 2, groutColor: '#a6a49e',
    veins: 0.35, speck: 0.35, glossy: true, roughness: 0.32 },
  { id: 'tile-small', group: 'tiles', kind: 'tiles', name: { pl: 'Płytki 30×30', en: 'Tiles 30×30' }, base: '#ded7c9',
    altBase: '#d6cfc0', tileW: 300, tileH: 300, tileMm: 1500, size: 1024, toneVar: 0.05, hueVar: 1.4, groutMm: 3, groutColor: '#a39c8d',
    veins: 0.1, speck: 0.45, roughness: 0.45 },
  // S244: marmur biały wielkoformat 60×120 (kuchnia szałwiowa) - jasne tło, szare żyłki (veinColor), połysk.
  { id: 'tile-marble', group: 'tiles', kind: 'tiles', name: { pl: 'Marmur 60×120', en: 'Marble 60×120' }, base: '#f2f1ed',
    altBase: '#efeee9', tileW: 600, tileH: 1200, tileMm: 2400, size: 1536, toneVar: 0.02, hueVar: 0.5, groutMm: 1.5, groutColor: '#d2d0c9',
    veins: 0.5, veinCount: 7, veinColor: '#8d9399', speck: 0.12, glossy: true, roughness: 0.22 },

  // --- Inne ---
  { id: 'microcement', group: 'other', kind: 'microcement', name: { pl: 'Mikrocement', en: 'Microcement' }, base: '#a9a7a2',
    tileMm: 3000, size: 1024, toneVar: 0.05, hueVar: 1.0, cloud: 1.0, roughness: 0.30 },
  { id: 'microcement-light', group: 'other', kind: 'microcement', name: { pl: 'Mikrocement jasny', en: 'Light microcement' }, base: '#cbc8c0',
    tileMm: 3000, size: 1024, toneVar: 0.04, hueVar: 1.0, cloud: 0.85, roughness: 0.28 },
  { id: 'herringbone', group: 'other', kind: 'herringbone', name: { pl: 'Jodełka dębowa', en: 'Oak herringbone' }, base: '#b98d5f',
    tileMm: 1152, size: 1024, plankW: 192, plankL: 576, toneVar: 0.10, hueVar: 2.6, satVar: 0.08, grain: 0.6, bevel: 0.4, knots: 0.08,
    roughness: 0.34, rotation: Math.PI / 4 },
  // S381: WOW v2 — jodełka dębowa #A97C50, mniejsza zmienność tonów (spokojne tło dla lastryka i oliwki).
  { id: 'herringbone-calm', group: 'other', kind: 'herringbone', name: { pl: 'Jodełka dębowa (spokojna)', en: 'Oak herringbone (calm)' }, base: '#a97c50',
    tileMm: 1152, size: 1024, plankW: 192, plankL: 576, toneVar: 0.045, hueVar: 1.1, satVar: 0.04, grain: 0.55, bevel: 0.35, knots: 0.05,
    roughness: 0.36, rotation: Math.PI / 4 }
];

const PRESET_MAP = new Map(PRESETS.map((p) => [p.id, p]));

export function getPreset(id) {
  return PRESET_MAP.get(id) || null;
}

export function presetsInGroup(group) {
  return PRESETS.filter((p) => p.group === group);
}

export function presetName(preset, lang) {
  if (!preset || !preset.name) return '';
  return (lang && preset.name[lang]) || preset.name.pl || preset.id;
}

export function presetToFloorType(preset) {
  if (!preset) return 'planks';
  if (preset.group === 'tiles') return 'tiles';
  if (preset.kind === 'microcement') return 'microcement';
  return 'planks';
}

// --- kolory ---
function hexToRgb(hex) {
  const s = String(hex || '').replace('#', '');
  if (s.length === 3) return [parseInt(s[0] + s[0], 16), parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16)];
  return [parseInt(s.slice(0, 2), 16) || 0, parseInt(s.slice(2, 4), 16) || 0, parseInt(s.slice(4, 6), 16) || 0];
}
function normalizeHex(hex) {
  const s = String(hex || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
  return '';
}
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h, s, l };
}
function hexToHsl(hex) { const c = hexToRgb(hex); return rgbToHsl(c[0], c[1], c[2]); }
function css(h, s, l, a) {
  return 'hsla(' + h.toFixed(1) + ',' + (clamp(s, 0, 1) * 100).toFixed(1) + '%,' + (clamp(l, 0, 1) * 100).toFixed(1) + '%,' + (a == null ? 1 : a).toFixed(3) + ')';
}
function gray(v) {
  const n = Math.round(clamp(v, 0, 1) * 255);
  return 'rgb(' + n + ',' + n + ',' + n + ')';
}
function hashString(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry32(a) {
  let x = (a >>> 0) || 1;
  return function () {
    x |= 0; x = (x + 0x6D2B79F5) | 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- rozwiązywanie presetu ze stanu (wsteczna kompatybilność floorColor/floorType) ---
export function nearestPreset(type, color) {
  const group = type === 'tiles' ? 'tiles' : (type === 'microcement' ? 'other' : 'planks');
  let list = PRESETS.filter((p) => group === 'other' ? p.kind === 'microcement' : p.group === group);
  if (!list.length) list = PRESETS;
  const hex = normalizeHex(color);
  if (!hex) return list[0];
  const rgb = hexToRgb(hex);
  let best = list[0], bestD = Infinity;
  for (const p of list) {
    const c = hexToRgb(p.base);
    const d = (c[0] - rgb[0]) * (c[0] - rgb[0]) + (c[1] - rgb[1]) * (c[1] - rgb[1]) + (c[2] - rgb[2]) * (c[2] - rgb[2]);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// Syntetyczny preset „Własny kolor”: bazowy kolor z color pickera + wzór najbliższego typu.
export function customPreset(type, color) {
  const base = normalizeHex(color) || '#b07a45';
  const group = type === 'tiles' ? 'tiles' : (type === 'microcement' ? 'other' : 'planks');
  let proto;
  if (group === 'tiles') proto = getPreset('tile-concrete');
  else if (group === 'other') proto = getPreset('microcement');
  else proto = getPreset('oak-sonoma');
  return Object.assign({}, proto, {
    id: 'custom', custom: true, group, base,
    name: { pl: 'Własny kolor', en: 'Custom color' }
  });
}

// Stan -> preset. preset 'custom' => własny kolor, brak presetu (stare projekty) => najbliższy preset.
export function resolvePreset(state) {
  const s = state || {};
  const id = s.preset;
  if (id === 'custom') return customPreset(s.type, s.color);
  if (id) { const p = getPreset(id); if (p) return p; }
  return nearestPreset(s.type, s.color);
}

// Rzeczywiste wymiary desek w mm (zależne od tileMm i liczby rzędów w teksturze).
// S242: przesunięcie rzędu desek w układzie cegiełkowym 50% długości deski.
// Rzędy parzyste startują od 0, nieparzyste od połowy deski — deterministycznie, bez losowości.
export function plankRowOffset(row, plankLen) {
  const r = Math.abs(Math.round(row || 0));
  const len = Number(plankLen) || 0;
  return (r % 2) * len / 2;
}

export function plankMetrics(preset) {
  if (!preset || preset.kind !== 'planks') return null;
  const rows = Math.max(3, Math.round(preset.tileMm / preset.plankW));
  const rowWidthMm = preset.tileMm / rows;
  const perRow = Math.max(2, Math.round(preset.tileMm / preset.plankL));
  // S242: deski równej długości, końce zgodne mod tileMm (perRow * plankLenMm === tileMm).
  const plankLenMm = preset.tileMm / perRow;
  const offsetMm = plankLenMm / 2;
  const minLenMm = plankLenMm;
  const maxLenMm = plankLenMm;
  return { rows, rowWidthMm, perRow, minLenMm, maxLenMm, plankLenMm, offsetMm };
}

export function floorRepeat(preset, w, d) {
  const t = (preset && preset.tileMm) ? preset.tileMm : 2000;
  const rw = (Number(w) > 0 ? Number(w) : 3000) / t;
  const rd = (Number(d) > 0 ? Number(d) : 4000) / t;
  return { x: Math.max(0.2, rw), y: Math.max(0.2, rd) };
}

// --- rysowanie: deski ---
function drawPlankColor(ctx, x, y, w, h, seed, preset, pal) {
  const r = mulberry32(seed || 1);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.translate(x, y);
  // S242: dla paneli dyskretne warianty koloru (5 poziomów) — mniej chaotycznego sąsiedztwa desek.
  // Jodełka (kind 'herringbone') bez zmian.
  const rv = preset.kind === 'planks' ? () => (Math.floor(r() * 5) / 4) * 2 - 1 : () => r() * 2 - 1;
  const tone = 1 + rv() * (preset.toneVar == null ? 0.08 : preset.toneVar);
  const hh = pal.h + rv() * (preset.hueVar == null ? 2 : preset.hueVar);
  const ss = clamp(pal.s + rv() * (preset.satVar == null ? 0.06 : preset.satVar), 0, 1);
  const ll = clamp(pal.l * tone, 0.02, 0.97);
  const grain = preset.grain == null ? 0.6 : preset.grain;
  const small = h < 44;
  // baza: delikatny gradient w poprzek deski
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, css(hh, ss, clamp(ll * 1.045, 0, 1), 1));
  g.addColorStop(0.45, css(hh, ss, ll, 1));
  g.addColorStop(1, css(hh, ss, clamp(ll * 0.93, 0, 1), 1));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // szerokie pasma usłojenia
  const bands = 2 + Math.floor(r() * 3);
  ctx.lineCap = 'butt';
  for (let i = 0; i < bands; i++) {
    const y0 = h * (0.12 + r() * 0.76);
    const amp = h * (0.02 + r() * 0.06);
    const freq = (0.004 + r() * 0.01) * (small ? 2.5 : 1);
    const ph = r() * 6.28;
    const dark = r() < 0.6;
    ctx.strokeStyle = css(hh, ss, dark ? clamp(ll * 0.82, 0, 1) : clamp(ll * 1.12, 0, 1), 0.05 + r() * 0.07 * grain);
    ctx.lineWidth = h * (0.08 + r() * 0.16);
    ctx.beginPath();
    ctx.moveTo(0, y0);
    const step = Math.max(8, w / 48);
    for (let xx = step; xx <= w + step; xx += step) ctx.lineTo(xx, y0 + Math.sin(xx * freq + ph) * amp);
    ctx.stroke();
  }
  // drobne linie słojów
  const lines = Math.max(6, Math.round((8 + h * 0.14) * (0.5 + grain)));
  for (let i = 0; i < lines; i++) {
    const y0 = r() * h;
    const dark = r() < 0.62;
    ctx.strokeStyle = css(hh, ss, dark ? clamp(ll * 0.72, 0, 1) : clamp(ll * 1.16, 0, 1), (0.06 + r() * 0.15) * (0.6 + grain * 0.6));
    ctx.lineWidth = Math.max(0.5, h * (0.004 + r() * 0.012));
    const amp = h * (0.01 + r() * 0.05);
    const freq = (0.006 + r() * 0.02) * (small ? 2.2 : 1);
    const ph = r() * 6.28;
    const step = Math.max(6, w / 40);
    ctx.beginPath();
    ctx.moveTo(0, y0);
    for (let xx = step; xx <= w + step; xx += step) ctx.lineTo(xx, y0 + Math.sin(xx * freq + ph) * amp);
    ctx.stroke();
  }
  // pory
  const pores = Math.round(h * 0.9 * grain);
  for (let i = 0; i < pores; i++) {
    ctx.fillStyle = css(hh, ss, clamp(ll * 0.68, 0, 1), 0.08 + r() * 0.13);
    ctx.fillRect(r() * w, r() * h, Math.max(1, w * 0.009 * (0.4 + r())), Math.max(0.6, h * 0.008));
  }
  // sęk
  if (r() < (preset.knots || 0)) {
    const kx = w * (0.15 + r() * 0.7), ky = h * (0.25 + r() * 0.5);
    const kr = h * (0.12 + r() * 0.16);
    for (let i = 4; i >= 1; i--) {
      ctx.strokeStyle = css(hh, ss, clamp(ll * 0.6, 0, 1), 0.15 + r() * 0.1);
      ctx.lineWidth = Math.max(0.7, h * 0.012);
      ctx.beginPath(); ctx.ellipse(kx, ky, kr * i * 0.6 + 1, kr * i * 0.34 + 1, (r() - 0.5) * 0.5, 0, Math.PI * 2); ctx.stroke();
    }
    const kg = ctx.createRadialGradient(kx, ky, 0, kx, ky, kr * 0.7);
    kg.addColorStop(0, css(hh, ss, clamp(ll * 0.45, 0, 1), 0.75));
    kg.addColorStop(1, css(hh, ss, clamp(ll * 0.6, 0, 1), 0));
    ctx.fillStyle = kg;
    ctx.beginPath(); ctx.ellipse(kx, ky, kr * 0.7, kr * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = css(hh, ss, clamp(ll * 0.55, 0, 1), 0.22);
    ctx.lineWidth = Math.max(0.6, h * 0.01);
    ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(Math.min(w, kx + kr * 4), ky + (r() - 0.5) * h * 0.1); ctx.stroke();
  }
  // fazowanie (bevel) + cień krawędzi
  const bv = preset.bevel == null ? 0.35 : preset.bevel;
  if (bv > 0) {
    const edge = Math.max(1, h * 0.055 * (0.6 + bv));
    let eg = ctx.createLinearGradient(0, 0, 0, edge);
    eg.addColorStop(0, 'rgba(0,0,0,' + (0.24 * bv + 0.08).toFixed(3) + ')');
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = eg; ctx.fillRect(0, 0, w, edge);
    eg = ctx.createLinearGradient(0, h - edge, 0, h);
    eg.addColorStop(0, 'rgba(0,0,0,0)');
    eg.addColorStop(1, 'rgba(0,0,0,' + (0.2 * bv + 0.06).toFixed(3) + ')');
    ctx.fillStyle = eg; ctx.fillRect(0, h - edge, w, edge);
    ctx.fillStyle = 'rgba(255,250,240,' + (0.10 * bv + 0.04).toFixed(3) + ')';
    ctx.fillRect(0, 0, w, Math.max(1, h * 0.012));
    ctx.fillStyle = 'rgba(255,250,240,' + (0.055 * bv + 0.02).toFixed(3) + ')';
    ctx.fillRect(0, h - Math.max(1, h * 0.012), w, Math.max(1, h * 0.012));
  }
  // złącze czołowe (między deskami) — ciemna linia + jasny bryl
  const jw = Math.max(1.2, h * 0.03);
  ctx.fillStyle = 'rgba(22,14,8,' + (0.5 + 0.18 * bv).toFixed(3) + ')';
  ctx.fillRect(0, 0, jw, h);
  ctx.fillRect(w - jw, 0, jw, h);
  ctx.fillStyle = 'rgba(255,245,230,' + (0.07 + 0.05 * bv).toFixed(3) + ')';
  ctx.fillRect(jw, 0, Math.max(1, jw * 0.5), h);
  ctx.restore();
}

function drawPlankRough(ctx, x, y, w, h, seed, preset) {
  const r = mulberry32(seed || 1);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.translate(x, y);
  const grain = preset.grain == null ? 0.6 : preset.grain;
  const vSpread = preset.kind === 'planks' ? 0.10 : 0.18;
  const v = clamp(0.68 + (r() * 2 - 1) * vSpread, 0.42, 0.92);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, gray(clamp(v * 1.04, 0, 1)));
  g.addColorStop(0.5, gray(v));
  g.addColorStop(1, gray(clamp(v * 0.96, 0, 1)));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const lines = Math.max(6, Math.round((8 + h * 0.1) * (0.5 + grain)));
  for (let i = 0; i < lines; i++) {
    const y0 = r() * h;
    ctx.strokeStyle = r() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.09)';
    ctx.lineWidth = Math.max(0.5, h * 0.008);
    ctx.beginPath(); ctx.moveTo(0, y0);
    ctx.bezierCurveTo(w * 0.3, y0 + (r() - 0.5) * h * 0.1, w * 0.6, y0 + (r() - 0.5) * h * 0.1, w, y0);
    ctx.stroke();
  }
  // spoiny są bardziej chropowate (jaśniejsze w mapie roughness)
  const jw = Math.max(1, h * 0.032);
  ctx.fillStyle = 'rgba(255,255,255,0.30)';
  ctx.fillRect(0, 0, jw, h); ctx.fillRect(w - jw, 0, jw, h);
  ctx.fillRect(0, 0, w, jw); ctx.fillRect(0, h - jw, w, jw);
  ctx.restore();
}

function drawPlankField(ctx, size, preset, pal, rough) {
  const rows = Math.max(3, Math.round(preset.tileMm / preset.plankW));
  const rowH = size / rows;
  // S242: równe deski + układ cegiełkowy 50% (row i: offset = (i % 2) * len/2).
  // perRow * len === size, więc końce desek są zgodne mod tileMm i wzór się nie „skacze”.
  const perRow = Math.max(2, Math.round(preset.tileMm / preset.plankL));
  const len = size / perRow;
  for (let row = 0; row < rows; row++) {
    const offset = plankRowOffset(row, len);
    const y = row * rowH;
    for (let i = 0; i < perRow; i++) {
      const seed = hashString(preset.id + '|plank|' + row + '|' + i);
      const cursor = offset + i * len;
      for (const dx of [-size, 0, size]) {
        const px = cursor + dx;
        if (px + len < 0 || px > size) continue;
        if (rough) drawPlankRough(ctx, px, y, len, rowH, seed, preset);
        else drawPlankColor(ctx, px, y, len, rowH, seed, preset, pal);
      }
    }
  }
}

// --- rysowanie: płytki ---
function drawTileFaceColor(ctx, x, y, w, h, seed, preset, baseHsl) {
  const r = mulberry32(seed || 1);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.translate(x, y);
  const tone = 1 + (r() * 2 - 1) * (preset.toneVar == null ? 0.04 : preset.toneVar);
  const hh = baseHsl.h + (r() * 2 - 1) * (preset.hueVar == null ? 1.5 : preset.hueVar);
  const ss = clamp(baseHsl.s + (r() * 2 - 1) * 0.035, 0, 1);
  const ll = clamp(baseHsl.l * tone, 0.02, 0.98);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, css(hh, ss, clamp(ll * 1.035, 0, 1), 1));
  g.addColorStop(0.5, css(hh, ss, ll, 1));
  g.addColorStop(1, css(hh, ss, clamp(ll * 0.96, 0, 1), 1));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // chmury / marmur
  const clouds = 2 + Math.floor(r() * 3);
  for (let i = 0; i < clouds; i++) {
    const cx = r() * w, cy = r() * h, rad = Math.max(w, h) * (0.25 + r() * 0.55);
    const light = r() < 0.5; const a = 0.02 + r() * 0.05;
    const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    gr.addColorStop(0, light ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(0,0,0,' + a.toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
  }
  const veins = preset.veins || 0;
  if (veins > 0) {
    const n = Math.round(preset.veinCount > 0 ? preset.veinCount : (2 + veins * 4)); // S244: marmur - własna liczba żyłek
    const vc = preset.veinColor ? hexToRgb(preset.veinColor) : null; // S244: marmur - szare żyłki zamiast odcieni tła
    for (let i = 0; i < n; i++) {
      const ly = h * (0.1 + r() * 0.8);
      const light = r() < 0.55;
      if (vc) ctx.strokeStyle = 'rgba(' + vc[0] + ',' + vc[1] + ',' + vc[2] + ',' + (0.10 + r() * 0.20 * veins).toFixed(3) + ')';
      else ctx.strokeStyle = light ? css(hh, ss, clamp(ll * 1.18, 0, 1), 0.08 + r() * 0.12 * veins) : css(hh, ss, clamp(ll * 0.72, 0, 1), 0.07 + r() * 0.12 * veins);
      ctx.lineWidth = Math.max(0.7, w * (0.006 + r() * 0.02));
      ctx.beginPath();
      ctx.moveTo(-w * 0.1, ly);
      ctx.bezierCurveTo(w * 0.25, ly + (r() - 0.5) * h * 0.4, w * 0.55, ly + (r() - 0.5) * h * 0.4, w * 1.1, ly + (r() - 0.5) * h * 0.2);
      ctx.stroke();
    }
  }
  const specks = Math.round((w * h) / 2600 * (preset.speck || 0));
  for (let i = 0; i < specks; i++) {
    const light = r() < 0.5;
    ctx.fillStyle = light ? 'rgba(255,255,255,' + (0.05 + r() * 0.1).toFixed(3) + ')' : 'rgba(0,0,0,' + (0.04 + r() * 0.09).toFixed(3) + ')';
    const sz = Math.max(1, Math.min(w, h) * 0.008 * (0.5 + r()));
    ctx.fillRect(r() * w, r() * h, sz, sz);
  }
  if (preset.glossy) {
    const sg = ctx.createLinearGradient(0, 0, w, h);
    sg.addColorStop(0, 'rgba(255,255,255,0.10)'); sg.addColorStop(0.35, 'rgba(255,255,255,0)');
    sg.addColorStop(0.65, 'rgba(255,255,255,0.05)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
  }
  // delikatny cień przy krawędzi płytki
  const e = Math.max(1, Math.min(w, h) * 0.03);
  const eg = ctx.createLinearGradient(0, 0, 0, e);
  eg.addColorStop(0, 'rgba(0,0,0,0.10)'); eg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = eg; ctx.fillRect(0, 0, w, e);
  ctx.restore();
}

function drawTileFaceRough(ctx, x, y, w, h, seed, preset) {
  const r = mulberry32(seed || 1);
  const v = clamp(0.78 + (r() * 2 - 1) * 0.12, 0.5, 0.98);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, gray(clamp(v * 1.05, 0, 1)));
  g.addColorStop(0.5, gray(v));
  g.addColorStop(1, gray(clamp(v * 0.94, 0, 1)));
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}

function tileGrid(size, preset) {
  const cols = Math.max(1, Math.round(preset.tileMm / preset.tileW));
  const rows = Math.max(1, Math.round(preset.tileMm / preset.tileH));
  const tw = size / cols, th = size / rows;
  const groutPx = Math.max(1, (preset.groutMm || 3) * size / preset.tileMm);
  return { cols, rows, tw, th, groutPx };
}

function drawTilesColor(ctx, size, preset) {
  const { cols, rows, tw, th, groutPx } = tileGrid(size, preset);
  const baseHsl = hexToHsl(preset.base);
  const altHsl = preset.altBase ? hexToHsl(preset.altBase) : null;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const alt = !!(preset.pattern === 'checker' && ((c + r) % 2 === 1)) && altHsl;
      const hsl = alt ? altHsl : baseHsl;
      const seed = hashString(preset.id + '|tile|' + c + '|' + r);
      drawTileFaceColor(ctx, c * tw, r * th, tw, th, seed, preset, hsl);
    }
  }
  // fugi
  const gc = hexToRgb(preset.groutColor || '#8a8a86');
  ctx.save();
  ctx.fillStyle = 'rgb(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ')';
  for (let c = 0; c <= cols; c++) ctx.fillRect(c * tw - groutPx / 2, 0, groutPx, size);
  for (let r = 0; r <= rows; r++) ctx.fillRect(0, r * th - groutPx / 2, size, groutPx);
  // fazowanie przy fudze
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (let c = 0; c <= cols; c++) ctx.fillRect(c * tw + groutPx / 2, 0, Math.max(1, groutPx * 0.4), size);
  for (let r = 0; r <= rows; r++) ctx.fillRect(0, r * th + groutPx / 2, size, Math.max(1, groutPx * 0.4));
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let c = 0; c <= cols; c++) ctx.fillRect(c * tw - groutPx / 2 - 1, 0, 1, size);
  for (let r = 0; r <= rows; r++) ctx.fillRect(0, r * th - groutPx / 2 - 1, size, 1);
  ctx.restore();
}

function drawTilesRough(ctx, size, preset) {
  const { cols, rows, tw, th, groutPx } = tileGrid(size, preset);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const seed = hashString(preset.id + '|tile|' + c + '|' + r);
      drawTileFaceRough(ctx, c * tw, r * th, tw, th, seed, preset);
    }
  }
  ctx.fillStyle = gray(1);
  for (let c = 0; c <= cols; c++) ctx.fillRect(c * tw - groutPx / 2, 0, groutPx, size);
  for (let r = 0; r <= rows; r++) ctx.fillRect(0, r * th - groutPx / 2, size, groutPx);
}

// --- rysowanie: mikrocement ---
function wrappedBlob(ctx, size, x, y, rad, alpha, light) {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      const bx = x + dx, by = y + dy;
      if (bx + rad < 0 || bx - rad > size || by + rad < 0 || by - rad > size) continue;
      const gr = ctx.createRadialGradient(bx, by, 0, bx, by, rad);
      gr.addColorStop(0, (light ? 'rgba(255,255,255,' : 'rgba(18,18,20,') + alpha.toFixed(3) + ')');
      gr.addColorStop(0.55, (light ? 'rgba(255,255,255,' : 'rgba(18,18,20,') + (alpha * 0.45).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(bx - rad, by - rad, rad * 2, rad * 2);
    }
  }
}

function drawMicrocementColor(ctx, size, preset, pal) {
  const r = mulberry32(hashString(preset.id + '|micro'));
  const hh = pal.h, ss = pal.s, ll = clamp(pal.l, 0.05, 0.95);
  ctx.fillStyle = css(hh, ss, ll, 1);
  ctx.fillRect(0, 0, size, size);
  const blobs = Math.round(34 * (preset.cloud || 1));
  for (let i = 0; i < blobs; i++) {
    const x = r() * size, y = r() * size, rad = size * (0.06 + r() * 0.15);
    const light = r() < 0.5;
    wrappedBlob(ctx, size, x, y, rad, 0.025 + r() * 0.045, light);
  }
  // pociągnięcia pacy (szerokie, miękkie smugi)
  ctx.save();
  ctx.lineCap = 'round';
  const sweeps = 10;
  for (let i = 0; i < sweeps; i++) {
    const y0 = size * (0.05 + r() * 0.9);
    const light = r() < 0.5;
    ctx.strokeStyle = light ? 'rgba(255,255,255,' + (0.025 + r() * 0.035).toFixed(3) + ')' : 'rgba(0,0,0,' + (0.02 + r() * 0.035).toFixed(3) + ')';
    ctx.lineWidth = size * (0.05 + r() * 0.09);
    const amp = size * (0.03 + r() * 0.08);
    const ph = r() * 6.28;
    for (const dx of [-size, 0, size]) {
      ctx.beginPath();
      ctx.moveTo(-size * 0.2 + dx, y0);
      for (let xx = -size * 0.2; xx <= size * 1.2; xx += size / 24) ctx.lineTo(xx + dx, y0 + Math.sin(xx / size * 6.28 * 0.7 + ph) * amp);
      ctx.stroke();
    }
  }
  ctx.restore();
  // drobny piasek / speckle
  const specks = Math.round(size * size / 900);
  for (let i = 0; i < specks; i++) {
    const light = r() < 0.5;
    ctx.fillStyle = light ? 'rgba(255,255,255,' + (0.03 + r() * 0.05).toFixed(3) + ')' : 'rgba(0,0,0,' + (0.02 + r() * 0.05).toFixed(3) + ')';
    const sz = 1 + r() * (size / 700);
    ctx.fillRect(r() * size, r() * size, sz, sz);
  }
}

function drawMicrocementRough(ctx, size, preset) {
  const r = mulberry32(hashString(preset.id + '|microrough'));
  ctx.fillStyle = gray(0.74);
  ctx.fillRect(0, 0, size, size);
  const blobs = Math.round(26 * (preset.cloud || 1));
  for (let i = 0; i < blobs; i++) {
    const x = r() * size, y = r() * size, rad = size * (0.07 + r() * 0.16);
    const light = r() < 0.5;
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const bx = x + dx, by = y + dy;
        if (bx + rad < 0 || bx - rad > size || by + rad < 0 || by - rad > size) continue;
        const gr = ctx.createRadialGradient(bx, by, 0, bx, by, rad);
        gr.addColorStop(0, light ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr;
        ctx.fillRect(bx - rad, by - rad, rad * 2, rad * 2);
      }
    }
  }
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const y0 = size * (0.05 + r() * 0.9);
    ctx.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
    ctx.lineWidth = size * (0.05 + r() * 0.08);
    ctx.beginPath(); ctx.moveTo(-size * 0.1, y0); ctx.lineTo(size * 1.1, y0 + (r() - 0.5) * size * 0.1); ctx.stroke();
  }
  ctx.restore();
}

// --- rysowanie: jodełka (herringbone) ---
// Wzór 3:1 (deska L = 3×W) jest periodyczny na kwadracie o boku 6×W (2×L).
// Kafle 6×6: L1 (pozioma 3 + pionowa 3) w punktach sieci a=(4,2), b=(2,4); L2 (pionowa + pozioma) przesunięte o (0,3).
function herringbonePlanks() {
  const N = 6;
  const pts = [];
  const seen = new Set();
  for (let m = 0; m < N; m++) {
    for (let n = 0; n < N; n++) {
      const x = ((4 * m + 2 * n) % N + N) % N;
      const y = ((2 * m + 4 * n) % N + N) % N;
      const k = x + ',' + y;
      if (!seen.has(k)) { seen.add(k); pts.push([x, y]); }
    }
  }
  const planks = [];
  for (const [x, y] of pts) {
    planks.push({ x, y, w: 3, h: 1 });            // pozioma
    planks.push({ x: x + 3, y, w: 1, h: 3 });      // pionowa
  }
  for (const [x, y] of pts) {
    const y2 = y + 3;
    planks.push({ x, y: y2, w: 1, h: 3 });         // pionowa
    planks.push({ x: x + 1, y: y2 + 2, w: 3, h: 1 }); // pozioma
  }
  return planks;
}

function drawHerringbone(ctx, size, preset, pal, rough) {
  const cell = size / 6;
  const planks = herringbonePlanks();
  for (let i = 0; i < planks.length; i++) {
    const p = planks[i];
    const seed = hashString(preset.id + '|hb|' + p.x + '|' + p.y + '|' + p.w + '|' + p.h);
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const px = p.x * cell + dx, py = p.y * cell + dy;
        const pw = p.w * cell, ph = p.h * cell;
        if (px + pw < 0 || px > size || py + ph < 0 || py > size) continue;
        if (p.w >= p.h) {
          if (rough) drawPlankRough(ctx, px, py, pw, ph, seed, preset);
          else drawPlankColor(ctx, px, py, pw, ph, seed, preset, pal);
        } else {
          // pionowa deska: obróć lokalny układ
          ctx.save();
          ctx.translate(px, py + ph);
          ctx.rotate(-Math.PI / 2);
          if (rough) drawPlankRough(ctx, 0, 0, ph, pw, seed, preset);
          else drawPlankColor(ctx, 0, 0, ph, pw, seed, preset, pal);
          ctx.restore();
        }
      }
    }
  }
}

// --- główna funkcja rysująca ---
export function drawFloor(ctx, size, preset, kind) {
  if (!ctx || !preset) return;
  const px = Math.max(32, Math.round(size || preset.size || 1024));
  const rough = kind === 'roughness';
  const pal = hexToHsl(preset.base);
  ctx.save();
  if (preset.kind === 'tiles') {
    if (rough) drawTilesRough(ctx, px, preset); else drawTilesColor(ctx, px, preset);
  } else if (preset.kind === 'microcement') {
    if (rough) drawMicrocementRough(ctx, px, preset); else drawMicrocementColor(ctx, px, preset, pal);
  } else if (preset.kind === 'herringbone') {
    if (rough) ctx.fillStyle = gray(0.72); else ctx.fillStyle = css(pal.h, pal.s, clamp(pal.l * 0.88, 0, 1), 1);
    ctx.fillRect(0, 0, px, px);
    drawHerringbone(ctx, px, preset, pal, rough);
  } else {
    if (rough) { ctx.fillStyle = gray(0.72); ctx.fillRect(0, 0, px, px); }
    drawPlankField(ctx, px, preset, pal, rough);
  }
  ctx.restore();
}

const canvasCache = new Map();
const CACHE_MAX = 32;

// Buduje canvas z teksturą (kolor lub roughness). Cache (LRU) — zmiana pokoju nie regeneruje tekstur.
export function buildFloorCanvas(preset, opts) {
  const o = opts || {};
  const kind = o.kind === 'roughness' ? 'roughness' : 'color';
  const size = Math.max(32, Math.round(o.size || preset.size || 1024));
  const key = [preset.id || 'p', preset.kind || 'k', preset.base || '', kind, size, preset.rotation || 0].join('|');
  if (canvasCache.has(key)) {
    const cv = canvasCache.get(key);
    canvasCache.delete(key); canvasCache.set(key, cv);
    return cv;
  }
  const doc = o.doc || (typeof document !== 'undefined' ? document : null);
  if (!doc) return null;
  const cv = doc.createElement('canvas');
  cv.width = size; cv.height = size;
  const ctx = cv.getContext ? cv.getContext('2d') : null;
  if (!ctx) return null;
  drawFloor(ctx, size, preset, kind);
  canvasCache.set(key, cv);
  while (canvasCache.size > CACHE_MAX) canvasCache.delete(canvasCache.keys().next().value);
  return cv;
}

// Miniatura swatcha (cache'owana przez buildFloorCanvas — rozmiar 168 px).
export function swatchCanvas(preset, size) {
  return buildFloorCanvas(preset, { size: size || 168 });
}

export function clearFloorCache() { canvasCache.clear(); }

let floorDeferredUsed = false;
// S621: lekki materiał podłogi na pierwszy render (kolor presetu); pełna tekstura canvas (kolor+roughness) po pierwszej klatce / w idle.
export function deferredFloorMaterial(w, d, preset, fallbackColor, floorMaterial, getRoomGroup, allow) {
  if (floorDeferredUsed || !allow || !preset) return null;
  floorDeferredUsed = true;
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(preset.base || fallbackColor || '#b0ada6'), roughness: 0.65, metalness: 0.0 });
  mat.userData.floorPreset = preset.id; mat.userData.floorPending = true;
  const upgrade = () => { try { const rg = getRoomGroup && getRoomGroup(); if (!rg) return; const floor = rg.children.find((c) => c && c.userData && c.userData.isGround); if (!floor || !floor.material || !floor.material.userData || !floor.material.userData.floorPending) return; const old = floor.material; floor.material = floorMaterial(w, d); if (old && old.dispose) old.dispose(); } catch (e) {} };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(upgrade, { timeout: 900 }); else if (typeof setTimeout === 'function') setTimeout(upgrade, 120);
  return mat;
}
