// S368: AI od zera — silnik mebla z briefu (JSON), walidacja i naprawa planu.
// Czyste funkcje: bez DOM, bez sieci, bez three.js.
// Zasada: AI NIE rysuje współrzędnych — AI wypełnia brief (JSON). Deterministyczny silnik
// (buildFurniturePlan) buduje płyty/drzwi/szuflady z regul, walidacja sprawdza wnękę, kolizje
// i otwieralnosc, a repairFurniturePlan naprawia wymiary i przebudowuje plan.
// Uklad współrzędnych (mm): X w szerokości (0 = środek), Y od podlogi w górę, Z w głębokości
// (0 = środek korpusu, front = +Z, tyl = -Z). Drzwi/szuflady są nakładane na front (z = D/2 + T/2).
// Brief.depth to głębokość korpusu; fronty dodają grubość płyty (T) do głębokości calkowitej.

import { parseJsonLoose } from './nlp.js';
import { buildCornerPlan } from './ai-furniture-edit.js'; export { parseBriefEdit, applyBriefEdit, briefFromElements, briefFromText } from './ai-furniture-edit.js';
function stripPl(s) { return String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

export const FURNITURE_KINDS = Object.freeze(['cabinet', 'wardrobe', 'shelf', 'drawer-unit', 'bench', 'closet', 'sloped', 'corner']);

export const FURNITURE_BRIEF_LIMITS = Object.freeze({
  width: [100, 4000], height: [100, 4000], depth: [50, 1200],
  thickness: [12, 25], shelves: [0, 12], doors: [0, 2], drawers: [0, 6], plinth: [0, 300],
  hangers: [0, 12], legs: [0, 8], legsHeight: [30, 300], wing: [200, 2000],
  alcoveWidth: [100, 6000], alcoveHeight: [100, 4000], alcoveDepth: [50, 2000], slopeDeg: [0, 70]
});

export const FURNITURE_CLEARANCE = 10; // luz montazowy (mm) — wymiary mebla <= wnęka - 10
export const SHELF_PITCH = 32;         // system 32 mm (otwory na bolce podpolkowe)
export const BACK_THICKNESS = 4;       // plecy HDF 4 mm
export const DOOR_GAP = 2;             // szczelina drzwi/szuflad (mm)
export const HINGE_NARROW_MAX_W = 500; // waskie skrzydło: maks. 3 zawiasy (jak hinge.js)
export const HINGE_INSET = 22;         // os zawiasu od krawędzi skrzydła (mm)
export const DRAWER_SLIDE_CLEAR = 13;  // luz prowadnicy na strone (mm)
export const DRAWER_BOX_CLEAR = 20;    // zapas głębokości skrzynki względem wnętrza (mm)
// S395: drążek na wieszaki, wieszaki, nóżki, uchwyty z briefu.
export const ROD_HEIGHT_DEFAULT = 1800; export const ROD_DIAMETER = 22; export const ROD_TOP_GAP = 10; export const ROD_SHELF_GAP = 20;
export const HANGER_WIDTH_DEFAULT = 420; export const LEG_HEIGHT_DEFAULT = 100; export const LEG_DIAMETER = 50;
export const HANDLE_BRIEF_OPTIONS = Object.freeze(['auto', 'none', 'push', 'gola-brass']);


const KIND_ALIASES = Object.freeze({
  cabinet: 'cabinet', szafka: 'cabinet', 'szafka niska': 'cabinet', 'low-cabinet': 'cabinet', 'base-cabinet': 'cabinet',
  wardrobe: 'wardrobe', szafa: 'wardrobe', 'szafa ubraniowa': 'wardrobe',
  shelf: 'shelf', regał: 'shelf', 'regał': 'shelf', bookshelf: 'shelf', bookcase: 'shelf', półka: 'shelf', 'półka': 'shelf', 'regał otwarty': 'shelf',
  'drawer-unit': 'drawer-unit', komoda: 'drawer-unit', chest: 'drawer-unit', 'chest-of-drawers': 'drawer-unit',
  drawer_unit: 'drawer-unit', drawerunit: 'drawer-unit', szuflady: 'drawer-unit', 'szafka z szufladami': 'drawer-unit',
  bench: 'bench', ławka: 'bench', 'ławka': 'bench', laweczka: 'bench', 'ławeczka': 'bench',
  // S619: nowe typy (szafa wnękowa, pod skos, narożna) + pokrycie briefów PL
  closet: 'closet', 'szafa wnękowa': 'closet', 'szafa wnekowa': 'closet', 'szafa wneka': 'closet', garderoba: 'closet', 'walk-in': 'closet', 'walk in': 'closet',
  sloped: 'sloped', 'sloped-closet': 'sloped', 'pod skos': 'sloped', 'szafa pod skos': 'sloped', 'szafa pod skosem': 'sloped', skos: 'sloped', 'poddasze': 'sloped', 'attic': 'sloped',
  corner: 'corner', 'corner-cabinet': 'corner', narozna: 'corner', 'narozna szafa': 'corner', 'szafka narozna': 'corner', 'szafa narozna': 'corner', 'narożna': 'corner', 'narożnik': 'corner', naroznik: 'corner',
  kuchnia: 'cabinet', 'szafka kuchenna': 'cabinet', 'kuchnia dolna': 'cabinet',
  biurko: 'cabinet', desk: 'cabinet', lozko: 'bench', 'łóżko': 'bench', bed: 'bench'
});

const KIND_DEFAULTS = Object.freeze({
  cabinet: { shelves: 1, doors: 2, drawers: 0 },
  wardrobe: { shelves: 2, doors: 2, drawers: 0 },
  shelf: { shelves: 3, doors: 0, drawers: 0 },
  'drawer-unit': { shelves: 0, doors: 0, drawers: 3 },
  bench: { shelves: 0, doors: 0, drawers: 0 },
  closet: { shelves: 2, doors: 2, drawers: 0 },
  sloped: { shelves: 2, doors: 2, drawers: 0 },
  corner: { shelves: 1, doors: 2, drawers: 0 }
});

const DIM_LABEL = { width: 'szerokość', height: 'wysokość', depth: 'głębokość' };
const DIM_QUESTION = {
  width: 'Jaka ma być szerokość mebla (width) w mm?',
  height: 'Jaka ma być wysokość mebla (height) w mm?',
  depth: 'Jaka ma być głębokość mebla (depth) w mm?'
};

function r1(n) {
  const v = Math.round(Number(n) * 10) / 10;
  return v === 0 ? 0 : v;
}
function hasVal(v) { return v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === ''); }
function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v === 'string') {
    const s = v.trim().replace(',', '.');
    if (!s) return NaN;
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}
function pickFirst(src, keys) {
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (hasVal(src[k])) return { key: k, value: src[k] };
  }
  return null;
}
function uniqStrings(list) {
  const out = [];
  list.forEach((s) => {
    const v = String(s == null ? '' : s).trim().slice(0, 300);
    if (v && out.indexOf(v) < 0) out.push(v);
  });
  return out;
}

const DIM_KEYS = {
  width: ['width', 'width_mm', 'w'],
  height: ['height', 'height_mm', 'h'],
  depth: ['depth', 'depth_mm', 'd']
};

function normalizeKind(raw, errors) {
  if (!hasVal(raw)) return 'cabinet';
  const s = String(raw).trim().toLowerCase();
  if (KIND_ALIASES[s]) return KIND_ALIASES[s];
  const sn = stripPl(raw).trim();
  for (const k of Object.keys(KIND_ALIASES)) { if (stripPl(k) === sn) return KIND_ALIASES[k]; }
  if (FURNITURE_KINDS.indexOf(sn) >= 0) return sn;
  errors.push({ code: 'kind_unknown', field: 'kind', msg: 'Nieznany rodzaj mebla "' + String(raw).slice(0, 40) + '". Dozwolone: ' + FURNITURE_KINDS.join(', ') + '.' });
  return 'cabinet';
}

function parseAlcove(raw, errors, warnings) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push({ code: 'alcove_invalid', field: 'alcove', msg: 'Pole alcove musi być obiektem {width, height, depth, slopeDeg} albo null.' });
    return null;
  }
  const al = { width: null, height: null, depth: null, slopeDeg: 0 };
  const defs = [
    ['width', DIM_KEYS.width, 'alcoveWidth', 'alcove_width'],
    ['height', DIM_KEYS.height, 'alcoveHeight', 'alcove_height'],
    ['depth', DIM_KEYS.depth, 'alcoveDepth', 'alcove_depth']
  ];
  defs.forEach((d) => {
    const name = d[0];
    const picked = pickFirst(raw, d[1]);
    if (!picked) return;
    const n = toNum(picked.value);
    const lim = FURNITURE_BRIEF_LIMITS[d[2]];
    if (!Number.isFinite(n)) {
      errors.push({ code: 'alcove_' + name + '_invalid', field: 'alcove.' + name, msg: 'Wnęka: ' + name + ' musi być liczbą w mm.' });
      return;
    }
    if (n < lim[0] || n > lim[1]) {
      errors.push({ code: 'alcove_' + name + '_range', field: 'alcove.' + name, msg: 'Wnęka: ' + name + ' musi być w zakresie ' + lim[0] + '-' + lim[1] + ' mm (jest ' + r1(n) + ').' });
      return;
    }
    al[name] = r1(n);
  });
  const slopePicked = pickFirst(raw, ['slopeDeg', 'slope', 'slope_deg']);
  if (slopePicked) {
    const n = toNum(slopePicked.value);
    const lim = FURNITURE_BRIEF_LIMITS.slopeDeg;
    if (!Number.isFinite(n)) {
      errors.push({ code: 'alcove_slope_invalid', field: 'alcove.slopeDeg', msg: 'Wnęka: slopeDeg musi być liczbą stopni (0-70).' });
    } else if (n < lim[0] || n > lim[1]) {
      errors.push({ code: 'alcove_slope_range', field: 'alcove.slopeDeg', msg: 'Wnęka: slopeDeg musi być w zakresie 0-70 stopni (jest ' + r1(n) + ').' });
    } else {
      al.slopeDeg = r1(n);
    }
  }
  if (al.slopeDeg > 0 && al.height == null) {
    errors.push({ code: 'alcove_slope_needs_height', field: 'alcove.height', msg: 'Wnęka ze skosem (slopeDeg > 0) wymaga podania wysokości alcove.height (mm).' });
  }
  if (al.width == null && al.height == null && al.depth == null && !al.slopeDeg) {
    warnings.push('Puste alcove — zignorowano (brak wymiarów wnęki).');
    return null;
  }
  return al;
}

function parseBool(v, def) {
  if (v === undefined || v === null || v === '') return def;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  const s = String(v).trim().toLowerCase();
  if (['true', 'tak', 'yes', '1', 'y'].indexOf(s) >= 0) return true;
  if (['false', 'nie', 'no', '0', 'n', 'none', 'brak'].indexOf(s) >= 0) return false;
  if (['hdf', 'board', 'płyta', 'płyta', 'płyta hdf', 'hdf4'].indexOf(s) >= 0) return true;
  return null;
}

function parseSide(v, def) {
  if (!hasVal(v)) return def;
  const s = String(v).trim().toLowerCase();
  if (['left', 'lewa', 'lewo', 'l', 'lewa strona'].indexOf(s) >= 0) return 'left';
  if (['right', 'prawa', 'prawo', 'p', 'r', 'prawa strona'].indexOf(s) >= 0) return 'right';
  return null;
}

// Uklad frontow szuflad (wspolny dla normalizacji, budowy i walidacji).
function drawerFrontPlan(W, H, plinth, nDrawers, doorsCount, gap) {
  const fb = plinth + gap;
  const ft = H - gap;
  const ftot = Math.max(0, ft - fb);
  if (!(nDrawers > 0)) return { count: 0, eachH: 0, bottom: fb, top: ft, zoneTop: null };
  let eachH;
  if (doorsCount === 0) {
    eachH = (ftot - (nDrawers - 1) * gap) / nDrawers;
  } else {
    const doorMin = 200;
    const avail = ftot - gap - doorMin - (nDrawers - 1) * gap;
    eachH = Math.max(60, Math.min(180, avail / nDrawers));
    if (nDrawers * eachH + (nDrawers - 1) * gap > ftot - gap - 80) {
      eachH = Math.max(30, (ftot - gap - 80 - (nDrawers - 1) * gap) / nDrawers);
    }
  }
  eachH = r1(eachH);
  const zoneTop = r1(fb + nDrawers * eachH + (nDrawers - 1) * gap);
  return { count: nDrawers, eachH, bottom: fb, top: ft, zoneTop };
}

// S395: dno korpusu (cokół + nóżki), drążek, nóżki, shelfPositions → siatka 32 mm.
export function carcassBase(b) { const pl = Number(b && b.plinth) || 0, legs = Number(b && b.legs) || 0; return pl + (legs > 0 ? (Number(b && b.legsHeight) || LEG_HEIGHT_DEFAULT) : 0); }
export function rodZFor(depth, thickness) { const D = Number(depth) || 0, T = Number(thickness) || 18; const lim = Math.max(0, D / 2 - T - ROD_DIAMETER / 2 - 2); return r1(Math.max(-lim, Math.min(lim, Math.max(-D / 2 + T + 235, D / 2 - T - 280)))); }
export function rodCenterY(b) { const base = carcassBase(b), yBot = base + b.thickness, yTop = b.height - b.thickness, minY = yBot + ROD_DIAMETER / 2 + 20, maxY = yTop - ROD_DIAMETER / 2 - ROD_TOP_GAP; return maxY < minY ? null : r1(Math.max(minY, Math.min(maxY, base + ROD_HEIGHT_DEFAULT))); }
export function legPositions(W, D, n, ix, iz) { if (!(n > 0)) return []; if (n === 1) return [{ x: 0, z: 0 }]; const zs = [-D / 2 + iz, D / 2 - iz], pairs = Math.floor(n / 2), out = []; for (let i = 0; i < pairs; i++) { const x = pairs === 1 ? 0 : (-W / 2 + ix) + (i * (W - 2 * ix)) / (pairs - 1); out.push({ x, z: zs[0] }, { x, z: zs[1] }); } if (n % 2 === 1) out.push({ x: 0, z: zs[0] }); return out.slice(0, n); }
// Dostepne miejsca na półki (siatka 32 mm od yBot) po uwzglednieniu strefy szuflad i drążka (S395).
function shelfField(b) { const T = b.thickness, base = carcassBase(b), yBot = base + T, yTop = b.height - T, dp = drawerFrontPlan(b.width, b.height, base, b.drawers, b.doors, DOOR_GAP); const shelfBottom = dp.zoneTop != null ? Math.max(yBot, dp.zoneTop + 20) : yBot; const rodY = b.rod ? rodCenterY(b) : null; const topEdge = Math.min(yTop, rodY != null ? rodY - ROD_DIAMETER / 2 - ROD_SHELF_GAP : yTop); const kMin = Math.ceil((shelfBottom + T / 2 - yBot) / SHELF_PITCH), kMax = Math.floor((topEdge - T / 2 - yBot) / SHELF_PITCH); return { yBot, yTop, shelfBottom, kMin, kMax, rodY, maxShelves: Math.max(0, kMax - kMin + 1), span: Math.max(0, topEdge - shelfBottom) }; }
function shelfKsForBrief(b, field) { const f = field || shelfField(b), out = []; if (!Array.isArray(b.shelfPositions) || !b.shelfPositions.length || f.kMax < f.kMin) return out; b.shelfPositions.map((pos) => Math.max(f.kMin, Math.min(f.kMax, Math.round((pos - f.yBot) / SHELF_PITCH)))).sort((a, c) => a - c).forEach((k) => { let kk = k; if (out.length && kk <= out[out.length - 1]) kk = out[out.length - 1] + 1; if (kk <= f.kMax) out.push(kk); }); return out; }

/** Normalizuje i waliduje brief mebla. Zwraca { ok, brief, errors, warnings, questions }. */
export function normalizeFurnitureBrief(raw) {
  const errors = [];
  const warnings = [];
  const questions = [];
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  if (raw != null && (typeof raw !== 'object' || Array.isArray(raw))) {
    errors.push({ code: 'brief_invalid', field: null, msg: 'Brief mebla musi być obiektem JSON.' });
    return { ok: false, brief: null, errors, warnings, questions };
  }

  if (Array.isArray(src.questions)) {
    src.questions.forEach((q) => { if (q != null && String(q).trim()) questions.push(String(q)); });
  }

  const kind = normalizeKind(src.kind, errors);

  // Wymiary wymagane — brak = pytanie do użytkownika (AI nie wymyśla wymiarów).
  const dims = {};
  ['width', 'height', 'depth'].forEach((name) => {
    const picked = pickFirst(src, DIM_KEYS[name]);
    const lim = FURNITURE_BRIEF_LIMITS[name];
    if (!picked) {
      errors.push({ code: 'missing_' + name, field: name, msg: 'Brak wymiaru: ' + DIM_LABEL[name] + ' (' + name + ') w mm.' });
      questions.push(DIM_QUESTION[name]);
      return;
    }
    const n = toNum(picked.value);
    if (!Number.isFinite(n)) {
      errors.push({ code: name + '_invalid', field: name, msg: 'Pole ' + name + ' musi być liczbą w mm.' });
      return;
    }
    if (n < lim[0] || n > lim[1]) {
      errors.push({ code: name + '_range', field: name, msg: 'Pole ' + name + ' musi być w zakresie ' + lim[0] + '-' + lim[1] + ' mm (jest ' + r1(n) + ').' });
      return;
    }
    dims[name] = r1(n);
  });

  const kd = KIND_DEFAULTS[kind] || KIND_DEFAULTS.cabinet;

  // Grubość płyty.
  let thickness = 18;
  {
    const picked = pickFirst(src, ['thickness', 'boardThickness', 'thickness_mm', 't']);
    if (picked) {
      const n = toNum(picked.value);
      const lim = FURNITURE_BRIEF_LIMITS.thickness;
      if (!Number.isFinite(n)) errors.push({ code: 'thickness_invalid', field: 'thickness', msg: 'Pole thickness musi być liczbą w mm.' });
      else if (n < lim[0] || n > lim[1]) errors.push({ code: 'thickness_range', field: 'thickness', msg: 'Pole thickness musi być w zakresie ' + lim[0] + '-' + lim[1] + ' mm (jest ' + r1(n) + ').' });
      else thickness = r1(n);
    }
  }

  function intField(keys, def, lim, name) {
    const picked = pickFirst(src, keys);
    if (!picked) return def;
    const n = toNum(picked.value);
    if (!Number.isFinite(n)) {
      errors.push({ code: name + '_invalid', field: name, msg: 'Pole ' + name + ' musi być liczbą całkowitą.' });
      return def;
    }
    const v = Math.round(n);
    if (v < lim[0] || v > lim[1]) {
      errors.push({ code: name + '_range', field: name, msg: 'Pole ' + name + ' musi być w zakresie ' + lim[0] + '-' + lim[1] + ' (jest ' + v + ').' });
      return def;
    }
    return v;
  }

  const shelvesGiven = !!pickFirst(src, ['shelves', 'shelfCount', 'półki']);
  let shelves = intField(['shelves', 'shelfCount', 'półki'], kd.shelves, FURNITURE_BRIEF_LIMITS.shelves, 'shelves');
  const drawers = intField(['drawers', 'drawerCount', 'szuflady'], kd.drawers, FURNITURE_BRIEF_LIMITS.drawers, 'drawers');

  let doors = kd.doors;
  {
    const picked = pickFirst(src, ['doors', 'doorCount', 'drzwi']);
    if (picked) {
      const n = toNum(picked.value);
      if (!Number.isFinite(n) || [0, 1, 2].indexOf(Math.round(n)) < 0 || Math.abs(n - Math.round(n)) > 1e-9) {
        errors.push({ code: 'doors_invalid', field: 'doors', msg: 'Pole doors musi być 0, 1 albo 2 (jest ' + String(picked.value).slice(0, 20) + ').' });
      } else {
        doors = Math.round(n);
      }
    }
  }

  // S370: domyslna polka z kind nie moze blokowac szafki z samymi szufladami (front w calosci szuflady).
  // Jawnie podane shelves > 0 nadal jest bledem shelves_with_drawers (walidacja nizej).
  if (drawers > 0 && doors === 0 && shelves > 0 && !shelvesGiven) {
    warnings.push('Pominięto domyślne półki (' + shelves + ') — szuflady bez drzwi zajmują cały front.');
    shelves = 0;
  }

  let doorsOpenSide = 'left';
  {
    const picked = pickFirst(src, ['doorsOpenSide', 'openSide', 'doorSide']);
    const s = parseSide(picked && picked.value, 'left');
    if (s == null) {
      errors.push({ code: 'doorsOpenSide_invalid', field: 'doorsOpenSide', msg: 'Pole doorsOpenSide musi być "left" albo "right".' });
    } else {
      doorsOpenSide = s;
    }
  }

  let hasBack = true;
  {
    const rawBack = hasVal(src.hasBack) ? src.hasBack : src.back;
    if (hasVal(rawBack)) {
      const bv = parseBool(rawBack, true);
      if (bv == null) errors.push({ code: 'hasBack_invalid', field: 'hasBack', msg: 'Pole hasBack musi być true/false (albo back: none/board/hdf).' });
      else hasBack = bv;
    }
  }

  let plinth = intField(['plinth', 'cokół', 'cokół'], 0, FURNITURE_BRIEF_LIMITS.plinth, 'plinth');

  // S395: drążek/wieszaki/nóżki/shelfPositions/handle z briefu.
  let rod = kind === 'wardrobe' || kind === 'closet' || kind === 'sloped';
  { const rawRod = hasVal(src.rod) ? src.rod : src.rail; if (hasVal(rawRod)) { if (typeof rawRod === 'boolean') rod = rawRod; else { const s = String(rawRod).trim().toLowerCase(); if (s === 'auto') rod = kind === 'wardrobe'; else if (['true', 'tak', 'yes', '1', 'y'].indexOf(s) >= 0) rod = true; else if (['false', 'nie', 'no', '0', 'n', 'brak'].indexOf(s) >= 0) rod = false; else errors.push({ code: 'rod_invalid', field: 'rod', msg: 'Pole rod musi być true, false albo "auto".' }); } } }
  let hangers = null;
  { const picked = pickFirst(src, ['hangers', 'wieszaki', 'hangerCount']); if (picked) { const n = toNum(picked.value); if (!Number.isFinite(n)) errors.push({ code: 'hangers_invalid', field: 'hangers', msg: 'Pole hangers musi być liczbą całkowitą 0-12.' }); else if (n < 0 || n > FURNITURE_BRIEF_LIMITS.hangers[1] || Math.abs(n - Math.round(n)) > 1e-9) errors.push({ code: 'hangers_range', field: 'hangers', msg: 'Pole hangers musi być liczbą całkowitą 0-12 (jest ' + r1(n) + ').' }); else hangers = Math.round(n); } }
  let legs = (kind === 'bench') ? 4 : 0;
  // S619: narożna ma drugie ramię (wing) — domyślnie 800 mm; inne typy bez ramienia (0).
  let wing = 0;
  if (kind === 'corner') {
    wing = 800;
    const wp = pickFirst(src, ['wing', 'wingWidth', 'returnWidth', 'ramie', 'ramię']);
    if (wp) {
      const n = toNum(wp.value), lim = FURNITURE_BRIEF_LIMITS.wing;
      if (!Number.isFinite(n)) errors.push({ code: 'wing_invalid', field: 'wing', msg: 'Pole wing musi być liczbą w mm.' });
      else if (n < lim[0] || n > lim[1]) errors.push({ code: 'wing_range', field: 'wing', msg: 'Pole wing musi być w zakresie ' + lim[0] + '-' + lim[1] + ' (jest ' + Math.round(n) + ').' });
      else wing = Math.round(n);
    }
  }
  { const picked = pickFirst(src, ['legs', 'nogi', 'nóżki', 'legCount']); if (picked) { const n = toNum(picked.value); if (!Number.isFinite(n)) errors.push({ code: 'legs_invalid', field: 'legs', msg: 'Pole legs musi być liczbą całkowitą 0-8.' }); else if (n < 0 || n > FURNITURE_BRIEF_LIMITS.legs[1] || Math.abs(n - Math.round(n)) > 1e-9) errors.push({ code: 'legs_range', field: 'legs', msg: 'Pole legs musi być liczbą całkowitą 0-8 (jest ' + r1(n) + ').' }); else legs = Math.round(n); } }
  let legsHeight = LEG_HEIGHT_DEFAULT;
  { const picked = pickFirst(src, ['legsHeight', 'legHeight', 'wysokoscNog']); if (picked) { const n = toNum(picked.value), lim = FURNITURE_BRIEF_LIMITS.legsHeight; if (!Number.isFinite(n)) errors.push({ code: 'legsHeight_invalid', field: 'legsHeight', msg: 'Pole legsHeight musi być liczbą w mm.' }); else if (n < lim[0] || n > lim[1]) errors.push({ code: 'legsHeight_range', field: 'legsHeight', msg: 'Pole legsHeight musi być w zakresie ' + lim[0] + '-' + lim[1] + ' mm (jest ' + r1(n) + ').' }); else legsHeight = r1(n); } }
  if (legs > 0 && plinth > 0) { warnings.push('Nóżki wykluczają cokół — pominięto cokół ' + plinth + ' mm.'); plinth = 0; }
  let shelfPositions = null;
  if (src.shelfPositions !== undefined && src.shelfPositions !== null) { if (!Array.isArray(src.shelfPositions)) errors.push({ code: 'shelfPositions_invalid', field: 'shelfPositions', msg: 'Pole shelfPositions musi być listą liczb (mm od dołu mebla).' }); else { const arr = []; src.shelfPositions.forEach((v) => { const n = toNum(v); if (!Number.isFinite(n)) errors.push({ code: 'shelfPositions_invalid', field: 'shelfPositions', msg: 'Pozycje półek muszą być liczbami w mm.' }); else if (n < 0 || n > 4000) errors.push({ code: 'shelfPositions_range', field: 'shelfPositions', msg: 'Półka na ' + r1(n) + ' mm jest poza zakresem 0-4000 mm.' }); else arr.push(r1(n)); }); arr.sort((a, c) => a - c); shelfPositions = arr; shelves = arr.length; } }
  let handle = 'auto';
  { const picked = pickFirst(src, ['handle', 'handles', 'uchwyty']); if (picked) { const s = String(picked.value).trim().toLowerCase(); if (HANDLE_BRIEF_OPTIONS.indexOf(s) < 0) errors.push({ code: 'handle_invalid', field: 'handle', msg: 'Pole handle musi być jednym z: ' + HANDLE_BRIEF_OPTIONS.join(', ') + '.' }); else handle = s; } }

  let materialId = null;
  if (hasVal(src.materialId) || hasVal(src.material)) {
    const v = hasVal(src.materialId) ? src.materialId : src.material;
    if (typeof v !== 'string') errors.push({ code: 'materialId_invalid', field: 'materialId', msg: 'Pole materialId musi być tekstem (id materiału) albo null.' });
    else materialId = v.trim().slice(0, 64) || null;
  }

  let notes = '';
  if (src.notes != null) {
    if (typeof src.notes !== 'string') errors.push({ code: 'notes_invalid', field: 'notes', msg: 'Pole notes musi być tekstem.' });
    else notes = src.notes.trim().slice(0, 500);
  }

  const alcove = parseAlcove(src.alcove, errors, warnings);

  // Sprawdzenia miedzypolowe (tylko gdy wymiary są poprawne).
  const dimsOk = dims.width != null && dims.height != null && dims.depth != null;
  if (dimsOk) {
    if (dims.depth < 2 * thickness + 20) {
      errors.push({ code: 'depth_too_shallow', field: 'depth', msg: 'Głębokość ' + dims.depth + ' mm jest za mała dla płyty ' + thickness + ' mm (min. ' + (2 * thickness + 20) + ' mm).' });
    }
    const baseFit = plinth + (legs > 0 ? legsHeight : 0);
    if (baseFit > dims.height - 2 * thickness - 80) errors.push({ code: 'plinth_too_high', field: legs > 0 ? 'legsHeight' : 'plinth', msg: (legs > 0 ? 'Nóżki ' + legsHeight + ' mm' : 'Cokół ' + plinth + ' mm') + ' nie zostawiają miejsca na korpus (wysokość ' + dims.height + ' mm, płyta ' + thickness + ' mm).' });
    if (shelves > 0 && drawers > 0 && doors === 0) errors.push({ code: 'shelves_with_drawers', field: 'shelves', msg: 'Szuflady bez drzwi wypełniają cały front — ustaw shelves=0 albo dodaj drzwi nad szufladami.' });
    else if (errors.length === 0) {
      const mainW = kind === 'corner' ? Math.max(100, dims.width - dims.depth) : dims.width;
      const f = shelfField({ width: mainW, height: dims.height, thickness, plinth, drawers, doors, rod, legs, legsHeight });
      if (shelves > 0 && shelves > f.maxShelves) errors.push({ code: 'shelves_too_many', field: 'shelves', msg: 'W tym korpusie zmieści się maksymalnie ' + f.maxShelves + ' półek w systemie 32 mm' + (rod ? ' (drążek w górnej strefie)' : '') + ' (żądano ' + shelves + ').' });
      if (shelfPositions && shelfPositions.length) { if (f.kMax < f.kMin) errors.push({ code: 'shelfPositions_range', field: 'shelfPositions', msg: 'Brak miejsca na półki (korpus za niski / strefa szuflad i drążka).' }); else { const lo = f.yBot + f.kMin * SHELF_PITCH, hi = f.yBot + f.kMax * SHELF_PITCH, seenK = {}; shelfPositions.forEach((pos) => { if (pos < lo - 0.1 || pos > hi + 0.1) { errors.push({ code: 'shelfPositions_range', field: 'shelfPositions', msg: 'Półka na ' + pos + ' mm nie mieści się w korpusie (dozwolone ' + r1(lo) + '-' + r1(hi) + ' mm od dołu' + (rod ? ', pod drążkiem' : '') + ').' }); return; } const k = Math.round((pos - f.yBot) / SHELF_PITCH); if (seenK[k]) errors.push({ code: 'shelfPositions_duplicate', field: 'shelfPositions', msg: 'Dwie półki wypadają na tej samej wysokości siatki 32 mm (ok. ' + r1(f.yBot + k * SHELF_PITCH) + ' mm).' }); seenK[k] = true; }); } }
    }
  }
  // S395: wieszaki tylko razem z drążkiem; bez liczby = auto wg szerokości drążka.
  if (!rod) { if (hangers && hangers > 0) warnings.push('Wieszaki wymagają drążka (rod=false) — pominięto.'); hangers = 0; } else if (hangers == null) { const innerW = dims.width != null ? Math.max(0, dims.width - 2 * thickness) : 0, rodW = Math.max(0, innerW - 60); hangers = rodW >= 120 ? Math.max(1, Math.min(10, Math.round(rodW / 150))) : 0; }

  const brief = {
    kind,
    width: dims.width != null ? dims.width : null,
    height: dims.height != null ? dims.height : null,
    depth: dims.depth != null ? dims.depth : null,
    thickness,
    shelves,
    doors,
    doorsOpenSide,
    drawers,
    hasBack,
    plinth,
    shelfPositions,
    rod,
    hangers,
    legs,
    legsHeight,
    wing,
    handle,
    materialId,
    alcove,
    notes
  };
  const outQuestions = uniqStrings(questions);
  if (errors.length > 0) return { ok: false, brief: null, errors, warnings, questions: outQuestions };
  return { ok: true, brief, errors: [], warnings, questions: outQuestions };
}

/** Liczba zawiasów dla skrzydła (jak hingeCountForHeight + reguła szerokiego/narrow skrzydła). */
export function hingeCountForDoor(height, width) {
  const h = Number(height) || 0;
  const w = Number(width) || 0;
  let n = h <= 900 ? 2 : (h <= 1600 ? 3 : (h <= 2000 ? 4 : 5));
  if (w > 0 && w <= HINGE_NARROW_MAX_W && n > 3) n = 3;
  if (w > 650 && n < 3) n = 3;
  return n;
}

/** Najniższy sufit nad meblem pod skosem (mm) albo null, gdy brak skosu. */
export function slopeCeilingMin(brief) {
  const al = brief && brief.alcove;
  if (!al || !(Number(al.slopeDeg) > 0) || al.height == null) return null;
  const w = Number(brief.width) || 0;
  const aw = al.width != null ? Number(al.width) : (w + FURNITURE_CLEARANCE);
  const tan = Math.tan((Number(al.slopeDeg) || 0) * Math.PI / 180);
  return r1(Number(al.height) - ((aw + w) / 2) * tan);
}

function cloneBrief(b) {
  const out = Object.assign({}, b);
  out.alcove = b.alcove ? Object.assign({}, b.alcove) : null;
  return out;
}

/** Buduje deterministyczny plan mebla z briefu. Rzuca Error z .errors, gdy brief jest nieprawidłowy. */
export function buildFurniturePlan(rawBrief, opts) {
  const o = opts || {};
  const norm = normalizeFurnitureBrief(rawBrief);
  if (!norm.ok) {
    const e = new Error('Nieprawidłowy brief mebla: ' + norm.errors.map((x) => x.msg).join(' '));
    e.code = 'invalid_brief';
    e.errors = norm.errors;
    throw e;
  }
  const b = norm.brief;
  if (b.kind === 'corner') return buildCornerPlan(b, o); // S619: narożna L (korpus + ramię)
  const W = b.width, H = b.height, D = b.depth, T = b.thickness, plinth = b.plinth;
  const gap = DOOR_GAP;
  const matId = o.materialId != null ? o.materialId : (b.materialId != null ? b.materialId : null);
  const doorMatId = o.doorMaterialId != null ? o.doorMaterialId : matId;
  const notes = [];
  const elements = [];

  const innerW = Math.max(10, r1(W - 2 * T));
  const base = carcassBase(b); // S395: cokół + nóżki
  const sideBottom = b.legs > 0 ? base : 0;
  const innerH = Math.max(10, r1(H - base - 2 * T));
  const yBot = base + T;
  const yTop = H - T;
  const shelfDepth = b.hasBack ? Math.max(10, r1(D - 14)) : Math.max(10, r1(D - 2 * T));
  const shelfZ = b.hasBack ? 7 : 0;
  // S395: uchwyty z briefu (auto/none/push/gola-brass).
  const applyHandle = (el) => { const opt = b.handle || 'auto'; if (opt === 'auto') return el; if (opt === 'none') { el.handle = false; el.handleModel = 'none'; el.handleOverride = true; } else { el.handle = true; el.handleModel = opt; el.handleOverride = true; } return el; };
  function panel(key, name, nameEn, w, h, t, x, y, z, rx, ry, rz, extra) {
    const el = Object.assign({
      type: 'panel', key, name, nameEn,
      width: r1(w), height: r1(h), thickness: r1(t),
      x: r1(x), y: r1(y), z: r1(z),
      rx: rx || 0, ry: ry || 0, rz: rz || 0,
      materialId: matId
    }, extra || {});
    elements.push(el);
    return el;
  }

  // Boki (z nóżkami: od dołu korpusu), obrócone o 90 stopni (szerokość = głębokość D).
  panel('side_left', 'Bok lewy', 'Left side', D, H - sideBottom, T, -W / 2 + T / 2, sideBottom + (H - sideBottom) / 2, 0, 0, Math.PI / 2, 0);
  panel('side_right', 'Bok prawy', 'Right side', D, H - sideBottom, T, W / 2 - T / 2, sideBottom + (H - sideBottom) / 2, 0, 0, Math.PI / 2, 0);
  // Dno i wierzch między bokami (W - 2T).
  panel('bottom', 'Dno', 'Bottom', innerW, D, T, 0, base + T / 2, 0, -Math.PI / 2, 0, 0);
  panel('top', 'Wierzch', 'Top', innerW, D, T, 0, H - T / 2, 0, Math.PI / 2, 0, 0);
  // Plecy HDF 4 mm wpuszczone w rowki (z = -D/2 + 12, jak w quick-cabinet).
  if (b.hasBack) panel('back', 'Plecy (HDF 4)', 'Back (HDF 4)', innerW, innerH, BACK_THICKNESS, 0, (base + H) / 2, -D / 2 + 12, 0, 0, 0, { materialId: 'm-hdf4', isBack: true, backThickness: BACK_THICKNESS });
  else notes.push('Bez pleców (hasBack=false).');

  // Szuflady: fronty nakładane na front (2 mm szczeliny), skrzynia z luzem 13 mm na prowadnice.
  const dp = drawerFrontPlan(W, H, base, b.drawers, b.doors, gap);
  if (dp.count > 0) {
    const frontW = r1(W - 2 * gap);
    const boxW = Math.max(20, r1(innerW - 2 * DRAWER_SLIDE_CLEAR));
    const boxDepth = Math.max(50, r1(Math.min(600, shelfDepth - DRAWER_BOX_CLEAR)));
    const slideLen = Math.max(50, Math.floor(boxDepth / 50) * 50);
    for (let i = 0; i < dp.count; i++) {
      const y0 = dp.bottom + i * (dp.eachH + gap);
      const cy = y0 + dp.eachH / 2;
      const frontH = r1(dp.eachH);
      const boxH = Math.max(40, r1(frontH - 24));
      elements.push(applyHandle({
        type: 'drawer', key: 'drawer_' + (i + 1),
        name: 'Szuflada ' + (i + 1), nameEn: 'Drawer ' + (i + 1),
        width: frontW, height: frontH, thickness: T,
        x: 0, y: r1(cy), z: r1(D / 2 + T / 2), rx: 0, ry: 0, rz: 0,
        materialId: doorMatId,
        front: { width: frontW, height: frontH, thickness: T },
        box: { width: boxW, height: boxH, depth: boxDepth },
        slide: { count: 2, length: slideLen }
      }));
    }
  }
  const drawerTop = dp.zoneTop;

  // Półki: siatka 32 mm od yBot — z brief.shelfPositions (S395) albo równomiernie (nad strefą szuflad, pod drążkiem).
  const field = shelfField(b), nShelvesWant = b.shelves, hasPositions = Array.isArray(b.shelfPositions) && b.shelfPositions.length > 0;
  let ks = [];
  if (hasPositions) { ks = shelfKsForBrief(b, field); if (ks.length < b.shelfPositions.length) notes.push('Półki na zadanych wysokościach: zmieściło się ' + ks.length + ' z ' + b.shelfPositions.length + ' (siatka 32 mm / strefa drążka).'); }
  else { const nUniform = Math.min(nShelvesWant, field.maxShelves); if (nUniform < nShelvesWant) notes.push('Ograniczono liczbę półek do ' + nUniform + ' (za mało miejsca).'); if (nUniform > 0) { const kMin = field.kMin, kMax = field.kMax, clear = (field.span - nUniform * T) / (nUniform + 1); for (let i = 0; i < nUniform; i++) { let k = Math.round((field.shelfBottom + (i + 1) * clear + i * T + T / 2 - yBot) / SHELF_PITCH); k = Math.max(kMin, Math.min(kMax, k)); if (i > 0) k = Math.max(k, ks[i - 1] + 1); ks.push(k); } if (ks.length && ks[ks.length - 1] > kMax) { ks[ks.length - 1] = kMax; for (let i = ks.length - 2; i >= 0; i--) ks[i] = Math.min(ks[i], ks[i + 1] - 1); if (ks[0] < kMin) { ks = []; if (nUniform === 1) ks.push(Math.round((kMin + kMax) / 2)); else for (let i = 0; i < nUniform; i++) ks.push(Math.round(kMin + (i * (kMax - kMin)) / (nUniform - 1))); for (let i = 1; i < ks.length; i++) if (ks[i] <= ks[i - 1]) ks[i] = ks[i - 1] + 1; } } } }
  const nShelves = ks.length;
  ks.forEach((k, i) => { const sy = r1(yBot + k * SHELF_PITCH); panel('shelf_' + (i + 1), 'Półka ' + (i + 1), 'Shelf ' + (i + 1), innerW, shelfDepth, T, 0, sy, shelfZ, -Math.PI / 2, 0, 0, { isShelf: true }); });

  // S395: drążek na wieszaki w górnej strefie (nad półkami) + wieszaki (dekoracja) + nóżki.
  let rodY = null, rodZ = null, rodW = 0, hangersBuilt = 0;
  if (b.rod) { const ry = rodCenterY(b); if (ry != null) { rodY = ry; rodZ = rodZFor(D, T); rodW = r1(Math.max(10, Math.min(innerW - 60, innerW - 4))); panel('rod', 'Drążek', 'Hanging rod', rodW, ROD_DIAMETER, ROD_DIAMETER, 0, rodY, rodZ, 0, 0, 0, { isRod: true, edgeBanding: { top: false, bottom: false, left: false, right: false } }); notes.push('Drążek na wys. ' + rodY + ' mm (od podłogi), wieszaki: ' + (Number(b.hangers) || 0) + '.'); } else notes.push('Brak miejsca na drążek (korpus za niski) — pominięto drążek.'); }
  if (b.rod && rodY != null && Number(b.hangers) > 0) { const hw = r1(Math.min(HANGER_WIDTH_DEFAULT, Math.max(60, D - 2 * T - 20))), span = Math.max(0, rodW - 140), n = Math.max(0, Math.min(12, Number(b.hangers) || 0)); for (let i = 0; i < n; i++) { const x = r1(n === 1 ? 0 : -span / 2 + (i * span) / (n - 1)); elements.push({ type: 'appliance', appliance: 'hanger', key: 'hanger_' + (i + 1), name: 'Wieszak ' + (i + 1), nameEn: 'Hanger ' + (i + 1), width: hw, height: 210, depth: 40, x, y: r1(rodY - 12), z: rodZ, rx: 0, ry: r1(Math.PI / 2 + ((i % 3) - 1) * 0.07), rz: 0, materialId: matId || null }); hangersBuilt++; } }
  if (b.legs > 0) { const ih = b.legsHeight, ix = Math.min(60, W * 0.1), iz = Math.min(90, D * 0.16); legPositions(W, D, Math.max(0, Math.min(8, b.legs)), ix, iz).forEach((p, i) => { elements.push({ type: 'leg', key: 'leg_' + (i + 1), name: 'Nóżka ' + (i + 1), nameEn: 'Leg ' + (i + 1), height: ih, diameter: LEG_DIAMETER, x: r1(p.x), y: r1(ih / 2), z: r1(p.z), rx: 0, ry: 0, rz: 0, materialId: null }); }); }

  // Drzwi nakładane na front: 2 mm luzu na strone, między skrzydlami 2*gap = 4 mm.
  const doors = [];
  if (b.doors > 0) {
    const dBottom = drawerTop != null ? drawerTop + gap : base + gap;
    const dTop = H - gap;
    const dH = Math.max(20, r1(dTop - dBottom));
    const dY = r1((dBottom + dTop) / 2);
    const dZ = r1(D / 2 + T / 2);
    const addDoor = (key, name, nameEn, x, w, hingeSide) => {
      const hc = hingeCountForDoor(dH, w);
      const el = {
        type: 'door', key, name, nameEn,
        width: r1(w), height: dH, thickness: T,
        x: r1(x), y: dY, z: dZ, rx: 0, ry: 0, rz: 0,
        materialId: doorMatId, hingeCount: hc, hingeSide, handle: true
      };
      elements.push(applyHandle(el));
      doors.push(el);
      return el;
    };
    if (b.doors === 1) {
      const w1 = W - 2 * gap;
      const hingeSide = b.doorsOpenSide === 'left' ? 'right' : 'left';
      addDoor('door', 'Drzwi', 'Door', 0, w1, hingeSide);
    } else {
      const dw = (W - 4 * gap) / 2;
      addDoor('door_left', 'Drzwi lewe', 'Left door', -(dw / 2 + gap), dw, 'left');
      addDoor('door_right', 'Drzwi prawe', 'Right door', dw / 2 + gap, dw, 'right');
    }
  }

  if (b.alcove && b.alcove.slopeDeg > 0) {
    const cm = slopeCeilingMin(b);
    if (cm != null) notes.push('Skos ' + b.alcove.slopeDeg + ' stopni: najniższy sufit nad meblem ok. ' + cm + ' mm.');
  }
  if (dp.count > 0) {
    notes.push('Szuflady: ' + dp.count + ' x ' + dp.eachH + ' mm frontu, skrzynia ' + Math.max(20, r1(innerW - 2 * DRAWER_SLIDE_CLEAR)) + ' x ' + dp.eachH + ' mm, prowadnice 2/szuflada.');
  }

  const hardware = {
    confirmats: 4, // dolne narożniki: 2 konfirmaty na narożnik (4)
    camLocks: 4,   // gorne narożniki: 2 mimośrody na narożnik (4)
    hinges: doors.reduce((s, d) => s + (d.hingeCount || 0), 0),
    slides: dp.count * 2,
    shelfPins: nShelves * 4,
    backPanels: b.hasBack ? 1 : 0,
    legs: b.legs,
    hangers: hangersBuilt,
    rod: rodY != null ? 1 : 0,
    detail: {
      corners: { top: 'camLocks', bottom: 'confirmats', perCorner: 2 },
      back: b.hasBack ? 'hdf4-groove' : 'none',
      hinges: doors.map((d) => ({ key: d.key, side: d.hingeSide, count: d.hingeCount })),
      drawerSlides: dp.count,
      shelves: nShelves,
      rodY: rodY != null ? r1(rodY) : null,
      legs: b.legs
    }
  };

  return {
    kind: b.kind,
    elements,
    hardware,
    notes,
    params: {
      width: W, height: H, depth: D, thickness: T,
      shelves: nShelves, doors: doors.length, drawers: dp.count,
      plinth, hasBack: b.hasBack, doorsOpenSide: b.doorsOpenSide,
      rod: rodY != null, rodY: rodY != null ? r1(rodY) : null, hangers: hangersBuilt,
      legs: b.legs, legsHeight: b.legs > 0 ? b.legsHeight : 0,
      shelfPositions: hasPositions ? ks.map((k) => r1(yBot + k * SHELF_PITCH)) : null,
      handle: b.handle || 'auto',
      alcove: b.alcove ? Object.assign({}, b.alcove) : null
    }
  };
}

// --- AABB / geometria -------------------------------------------------------

// Macierz obrotu Euler XYZ (ta sama kolejnosc co THREE.Euler(XYZ)): R[wiersz swiata][kolumna lokalna].
function eulerMatrix(rx, ry, rz) {
  const a = Math.cos(rx || 0), b = Math.sin(rx || 0);
  const c = Math.cos(ry || 0), d = Math.sin(ry || 0);
  const e = Math.cos(rz || 0), f = Math.sin(rz || 0);
  return [
    [c * e, -c * f, d],
    [a * f + b * e * d, a * e - b * f * d, -b * c],
    [b * f - a * e * d, b * e + a * f * d, a * c]
  ];
}

/** AABB elementu (panel/door/drawer) w ukladzie mebla. */
export function elementAabb(el) {
  if (!el || typeof el !== 'object') return null;
  const w = Number(el.width), h = Number(el.height);
  if (!Number.isFinite(w) || !Number.isFinite(h)) return null;
  const t = Number(el.thickness != null ? el.thickness : (el.depth != null ? el.depth : 18));
  const tt = Number.isFinite(t) ? t : 0;
  const R = eulerMatrix(el.rx, el.ry, el.rz);
  const hw = w / 2, hh = h / 2, ht = tt / 2;
  const ex = Math.abs(R[0][0]) * hw + Math.abs(R[0][1]) * hh + Math.abs(R[0][2]) * ht;
  const ey = Math.abs(R[1][0]) * hw + Math.abs(R[1][1]) * hh + Math.abs(R[1][2]) * ht;
  const ez = Math.abs(R[2][0]) * hw + Math.abs(R[2][1]) * hh + Math.abs(R[2][2]) * ht;
  const cx = Number(el.x) || 0, cy = Number(el.y) || 0, cz = Number(el.z) || 0;
  return {
    min: { x: cx - ex, y: cy - ey, z: cz - ez },
    max: { x: cx + ex, y: cy + ey, z: cz + ez }
  };
}

function overlapDims(a, b) {
  return {
    x: Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x),
    y: Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y),
    z: Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z)
  };
}

// --- Walidacja --------------------------------------------------------------

/** Waliduje plan mebla względem briefu: wnęka + luz, nakładanie, drzwi, zawiasy, półki/szuflady. */
export function validateFurniturePlan(plan, rawBrief) {
  const errors = [];
  const warnings = [];
  const addErr = (code, msg, fixable) => { errors.push({ code, msg, fixable: !!fixable }); };

  const nb = normalizeFurnitureBrief(rawBrief);
  if (!nb.ok) {
    nb.errors.forEach((e) => addErr(e.code, e.msg, true));
    return { ok: false, errors, warnings };
  }
  const b = nb.brief;
  if (!plan || !Array.isArray(plan.elements) || plan.elements.length === 0) {
    addErr('plan_invalid', 'Plan nie zawiera elementow.', false);
    return { ok: false, errors, warnings };
  }

  const els = plan.elements.filter((e) => e && ['panel', 'door', 'drawer'].indexOf(e.type) >= 0);
  if (!els.length) {
    addErr('plan_invalid', 'Plan nie zawiera płyt, drzwi ani szuflad.', false);
    return { ok: false, errors, warnings };
  }
  const boxes = [];
  els.forEach((el) => {
    const box = elementAabb(el);
    if (!box) addErr('element_invalid', 'Element "' + String(el.name || el.key || el.type) + '" nie ma poprawnych wymiarów.', false);
    else boxes.push({ el, box });
  });

  const W = b.width, H = b.height, D = b.depth, T = b.thickness, plinth = b.plinth;
  const gap = DOOR_GAP;
  const yBot = carcassBase(b) + T;
  const yTop = H - T;
  const innerW = W - 2 * T;
  const shelfDepth = b.hasBack ? Math.max(10, D - 14) : Math.max(10, D - 2 * T);

  // 1) Nakladanie płyt (AABB > 1 mm we wszystkich osiach).
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], c = boxes[j];
      const ov = overlapDims(a.box, c.box);
      if (ov.x > 1 && ov.y > 1 && ov.z > 1) {
        addErr('panel_overlap', 'Elementy się nakładają: "' + (a.el.name || a.el.type) + '" i "' + (c.el.name || c.el.type) + '" (' + r1(ov.x) + ' x ' + r1(ov.y) + ' x ' + r1(ov.z) + ' mm).', false);
      }
    }
  }

  // 2) Obwiednia mebla (X: +-W/2, Y: 0..H, Z: -D/2 .. D/2+T dla frontow).
  const eps = 0.6;
  if (b.kind !== 'corner') boxes.forEach(({ el, box }) => {
    const badX = box.min.x < -W / 2 - eps || box.max.x > W / 2 + eps;
    const badY = box.min.y < -eps || box.max.y > H + eps;
    const badZ = box.min.z < -D / 2 - eps || box.max.z > D / 2 + T + eps;
    if (badX || badY || badZ) {
      addErr('out_of_envelope', 'Element "' + (el.name || el.type) + '" wychodzi poza obwiednie mebla ' + W + 'x' + H + 'x' + D + ' mm.', true);
    }
  });

  // 3) Wnęka + luz montazowy 10 mm (+ skos).
  if (b.alcove) {
    const al = b.alcove;
    if (al.width != null) {
      const limit = al.width - FURNITURE_CLEARANCE;
      if (W > limit + 0.05) {
        addErr('alcove_width', 'Szerokość mebla ' + W + ' mm nie miesci się we wnęce ' + al.width + ' mm z luzem montazowym ' + FURNITURE_CLEARANCE + ' mm (maks. ' + r1(limit) + ' mm).', true);
      }
    }
    if (al.depth != null) {
      const hasFront = b.doors > 0 || b.drawers > 0;
      const totalD = (b.kind === 'corner' ? Math.max(D, Number(b.wing) || 0) : D) + (hasFront ? T : 0);
      const limit = al.depth - FURNITURE_CLEARANCE;
      if (totalD > limit + 0.05) {
        addErr('alcove_depth', 'Głębokość mebla ' + r1(totalD) + ' mm (korpus ' + D + ' + front ' + (hasFront ? T : 0) + ') przekracza wnękę ' + al.depth + ' mm z luzem ' + FURNITURE_CLEARANCE + ' mm (maks. ' + r1(limit) + ' mm).', true);
      }
    }
    if (al.height != null) {
      const limit = al.height - FURNITURE_CLEARANCE;
      if (H > limit + 0.05) {
        addErr('alcove_height', 'Wysokość mebla ' + H + ' mm przekracza wnękę ' + al.height + ' mm z luzem ' + FURNITURE_CLEARANCE + ' mm (maks. ' + r1(limit) + ' mm).', true);
      }
      if ((al.slopeDeg || 0) > 0) {
        const cm = slopeCeilingMin(b);
        if (cm != null) {
          const limS = cm - FURNITURE_CLEARANCE;
          if (H > limS + 0.05) {
            addErr('alcove_slope', 'Wysokość mebla ' + H + ' mm nie miesci się pod skosem ' + al.slopeDeg + ' stopni (najniższy sufit ok. ' + cm + ' mm; z luzem ' + FURNITURE_CLEARANCE + ' mm maks. ' + r1(limS) + ' mm).', true);
          }
        }
      }
    }
  }

  // 4) Zgodnosc liczby elementow z briefem.
  const doorEls = els.filter((e) => e.type === 'door');
  const shelfEls = els.filter((e) => e.type === 'panel' && typeof e.key === 'string' && e.key.indexOf('shelf_') === 0);
  const drawerEls = els.filter((e) => e.type === 'drawer');
  const rodEls = els.filter((e) => e.type === 'panel' && (e.key === 'rod' || e.isRod === true));
  const allEls = Array.isArray(plan.elements) ? plan.elements : [];
  const hangerEls = allEls.filter((e) => e && e.type === 'appliance' && e.appliance === 'hanger');
  const legEls = allEls.filter((e) => e && e.type === 'leg');
  if (doorEls.length !== b.doors) addErr('door_count', 'Liczba drzwi w planie (' + doorEls.length + ') różni się od briefu (' + b.doors + ').', true);
  if (shelfEls.length !== b.shelves) addErr('shelf_count', 'Liczba półek w planie (' + shelfEls.length + ') różni się od briefu (' + b.shelves + ').', true);
  if (drawerEls.length !== b.drawers) addErr('drawer_count', 'Liczba szuflad w planie (' + drawerEls.length + ') różni się od briefu (' + b.drawers + ').', true);
  if (rodEls.length !== (b.rod ? 1 : 0)) addErr('rod_count', 'Liczba drążków w planie (' + rodEls.length + ') różni się od briefu (' + (b.rod ? 1 : 0) + ').', true);
  if (hangerEls.length !== b.hangers) addErr('hanger_count', 'Liczba wieszaków w planie (' + hangerEls.length + ') różni się od briefu (' + b.hangers + ').', true);
  if (legEls.length !== b.legs) addErr('leg_count', 'Liczba nóżek w planie (' + legEls.length + ') różni się od briefu (' + b.legs + ').', true);

  // 5) Zawiasy drzwi.
  doorEls.forEach((d) => {
    const need = hingeCountForDoor(d.height, d.width);
    const have = Number(d.hingeCount) || 0;
    if (have < need) {
      addErr('hinge_count', 'Drzwi "' + (d.name || 'drzwi') + '" maja ' + have + ' zawiasów, a potrzeba min. ' + need + ' (wysokość ' + r1(d.height) + ' mm, szerokość ' + r1(d.width) + ' mm).', true);
    }
    if (d.hingeSide !== 'left' && d.hingeSide !== 'right') {
      addErr('hinge_side', 'Drzwi "' + (d.name || 'drzwi') + '" nie maja poprawnej strony zawiasów (left/right).', false);
    }
  });

  // 6) Drzwi otwieralne: skrzydło otwarte 90 stopni na zewnątrz (+Z) nie moze wejsc w ścianę wnęki.
  if (b.alcove && b.alcove.width != null && doorEls.length) {
    const halfAW = b.alcove.width / 2;
    doorEls.forEach((d) => {
      const side = d.hingeSide === 'left' ? -1 : 1;
      const hingeX = (Number(d.x) || 0) + side * ((Number(d.width) || 0) / 2 - HINGE_INSET);
      const t = Number(d.thickness) || 0;
      const x0 = hingeX - t / 2, x1 = hingeX + t / 2;
      if (x0 < -halfAW - 0.5 || x1 > halfAW + 0.5) {
        addErr('door_hits_wall', 'Otwarte drzwi "' + (d.name || 'drzwi') + '" wchodzą w ścianę wnęki (os zawiasu x=' + r1(hingeX) + ' mm, wnęka ' + b.alcove.width + ' mm).', false);
      }
    });
  }

  // 7) Szczeliny frontow (drzwi/drzwi, drzwi/szuflady, szuflada/szuflada).
  if (doorEls.length === 2) {
    const d0 = boxes.find((x) => x.el === doorEls[0]);
    const d1 = boxes.find((x) => x.el === doorEls[1]);
    if (d0 && d1) {
      const a = d0.box.min.x <= d1.box.min.x ? d0.box : d1.box;
      const c = d0.box.min.x <= d1.box.min.x ? d1.box : d0.box;
      const midGap = c.min.x - a.max.x;
      const leftGap = a.min.x + W / 2;
      const rightGap = W / 2 - c.max.x;
      if (midGap < 1 || leftGap < 1 || rightGap < 1) {
        addErr('door_gap', 'Drzwi nie maja wymaganych szczelin (środek ' + r1(midGap) + ' mm, boki ' + r1(leftGap) + '/' + r1(rightGap) + ' mm; min. 1 mm).', true);
      }
    }
  }
  if (drawerEls.length && doorEls.length) {
    const topDrawer = Math.max.apply(null, drawerEls.map((d) => (Number(d.y) || 0) + (Number(d.height) || 0) / 2));
    const lowestDoor = Math.min.apply(null, doorEls.map((d) => (Number(d.y) || 0) - (Number(d.height) || 0) / 2));
    const g = lowestDoor - topDrawer;
    if (g < 1) addErr('front_gap', 'Szuflady i drzwi nachodzą na siebie lub nie maja szczeliny (odstep ' + r1(g) + ' mm).', true);
  }
  if (drawerEls.length > 1) {
    const sorted = drawerEls.slice().sort((a, c) => a.y - c.y);
    for (let i = 1; i < sorted.length; i++) {
      const prevTop = sorted[i - 1].y + sorted[i - 1].height / 2;
      const curBot = sorted[i].y - sorted[i].height / 2;
      if (curBot - prevTop < 1) {
        addErr('front_gap', 'Szuflady "' + sorted[i - 1].name + '" i "' + sorted[i].name + '" nie maja szczeliny (odstep ' + r1(curBot - prevTop) + ' mm).', true);
        break;
      }
    }
  }

  // 8) Półki: w środku korpusu, nad szufladami.
  shelfEls.forEach((s) => {
    const sb = boxes.find((x) => x.el === s);
    if (!sb) return;
    const insideY = sb.box.min.y >= yBot - eps && sb.box.max.y <= yTop + eps;
    const insideX = sb.box.min.x >= -(W / 2 - T) - eps && sb.box.max.x <= (W / 2 - T) + eps;
    const zBack = b.hasBack ? -D / 2 + 14 : -D / 2;
    const insideZ = sb.box.min.z >= zBack - eps - (b.hasBack ? 0 : T) && sb.box.max.z <= D / 2 + eps;
    if (!insideY || !insideX || !insideZ) {
      addErr('shelf_outside', 'Półka "' + (s.name || 'półka') + '" wystaje poza wnętrze korpusu.', true);
    }
  });
  if (drawerEls.length && shelfEls.length) {
    const drawerTopY = Math.max.apply(null, drawerEls.map((d) => (Number(d.y) || 0) + (Number(d.height) || 0) / 2));
    shelfEls.forEach((s) => {
      const sb = boxes.find((x) => x.el === s);
      if (!sb) return;
      if (sb.box.min.y < drawerTopY - 1) {
        addErr('shelf_over_drawer', 'Półka "' + (s.name || 'półka') + '" jest na wysokości szuflad (dół półki ' + r1(sb.box.min.y) + ' mm, góra szuflad ' + r1(drawerTopY) + ' mm).', true);
      }
    });
  }
  // 8b) S395: drążek (wewnątrz korpusu, nad półkami, z zapasem) + nóżki.
  rodEls.forEach((r) => { const rb = boxes.find((x) => x.el === r); if (!rb) return; const zBack = b.hasBack ? -D / 2 + 14 : -D / 2; if (!(rb.box.min.y >= yBot - eps && rb.box.max.y <= yTop + eps && rb.box.min.x >= -(W / 2 - T) - eps && rb.box.max.x <= (W / 2 - T) + eps && rb.box.min.z >= zBack - eps - (b.hasBack ? 0 : T) && rb.box.max.z <= D / 2 + eps)) addErr('rod_outside', 'Drążek "' + (r.name || 'drążek') + '" wystaje poza wnętrze korpusu.', true); shelfEls.forEach((s) => { const sb = boxes.find((x) => x.el === s); if (!sb) return; const ov = overlapDims(sb.box, rb.box); if (ov.x > 0.5 && ov.y > 0.5 && ov.z > 0.5) addErr('rod_hits_shelf', 'Drążek koliduje z półką "' + (s.name || 'półka') + '" — drążek ma być w górnej strefie, półki niżej (odstęp min. ' + ROD_SHELF_GAP + ' mm).', true); else if ((Number(s.y) || 0) > (Number(r.y) || 0) && rb.box.max.y <= sb.box.min.y + 0.5) addErr('shelf_above_rod', 'Półka "' + (s.name || 'półka') + '" jest nad drążkiem — drążek ma być w górnej strefie, półki niżej.', true); }); });
  legEls.forEach((lg) => { const lh = Number(lg.height); if (b.legs > 0 && Math.abs(lh - b.legsHeight) > 0.5) addErr('leg_height', 'Nóżka "' + (lg.name || 'nóżka') + '" ma wysokość ' + r1(lh) + ' mm, a brief ' + r1(b.legsHeight) + ' mm.', true); if (Math.abs(Number(lg.x) || 0) > W / 2 + 0.5 || Math.abs(Number(lg.z) || 0) > D / 2 + 0.5) addErr('leg_outside', 'Nóżka "' + (lg.name || 'nóżka') + '" jest poza obrysem mebla.', true); });

  // 9) Szuflady: skrzynia i prowadnice.
  drawerEls.forEach((d) => {
    const box = d.box || {};
    const bw = Number(box.width), bd = Number(box.depth), bh = Number(box.height);
    if (!Number.isFinite(bw) || bw + 2 * DRAWER_SLIDE_CLEAR > innerW + 0.5) {
      addErr('drawer_box', 'Skrzynia szuflady "' + (d.name || 'szuflada') + '" jest za szeroka dla korpusu (max ' + r1(innerW - 2 * DRAWER_SLIDE_CLEAR) + ' mm).', true);
    }
    if (!Number.isFinite(bd) || bd > shelfDepth + 0.5) {
      addErr('drawer_box', 'Skrzynia szuflady "' + (d.name || 'szuflada') + '" jest głębsza niz wnętrze (' + r1(shelfDepth) + ' mm).', true);
    }
    if (!(Number.isFinite(bh) && bh > 0)) addErr('drawer_box', 'Skrzynia szuflady "' + (d.name || 'szuflada') + '" nie ma poprawnej wysokości.', true);
    const sl = d.slide || {};
    if (sl.count !== 2) addErr('drawer_slides', 'Szuflada "' + (d.name || 'szuflada') + '" powinna miec 2 prowadnice (ma ' + (sl.count != null ? sl.count : 0) + ').', true);
    if (Number.isFinite(bd) && (!(Number(sl.length) > 0) || Number(sl.length) > bd + 0.5)) {
      addErr('drawer_slides', 'Prowadnica szuflady "' + (d.name || 'szuflada') + '" jest dłuższa niz skrzynia.', true);
    }
  });

  // 10) Ostrzezenia uzytkowe (nie blokuja).
  const warnSet = {};
  const warn = (s) => { if (!warnSet[s]) { warnSet[s] = 1; warnings.push(s); } };
  if (!b.hasBack) warn('Brak pleców — konstrukcja mniej sztywna.');
  if (b.alcove && b.alcove.slopeDeg > 0) warn('Mebel pod skosem: sprawdź, czy górna płyta nie ociera o sufit (luz ' + FURNITURE_CLEARANCE + ' mm).');
  if (shelfDepth < 150) warn('Głębokość półki < 150 mm.');
  if ((b.kind === 'wardrobe' || b.kind === 'closet' || b.kind === 'sloped') && b.depth < 500) warn('Szafa płytsza niż 500 mm — wieszaki mogą nie zmieścić się w głębi.');
  if (b.rod && b.legs > 0) warn('Drążek w meblu na nóżkach — sprawdź wysokość drążka (domyślnie 1800 mm od dna korpusu).');
  if (drawerEls.some((d) => Number(d.height) < 100)) warn('Niska szuflada (< 100 mm) — niewygodna w użyciu.');
  // Przeswit między półkami / dnem / wierzchem.
  if (shelfEls.length) {
    const levels = [yBot].concat(shelfEls.map((s) => Number(s.y)).sort((a, c) => a - c)).concat([yTop]);
    let minClear = Infinity;
    for (let i = 1; i < levels.length; i++) {
      const clear = (levels[i] - T / 2) - (levels[i - 1] + T / 2);
      if (clear < minClear) minClear = clear;
    }
    if (minClear < 150) warn('Najmniejszy prześwit między półkami wynosi ok. ' + r1(minClear) + ' mm (< 150 mm).');
  }
  if (Array.isArray(plan.notes)) plan.notes.forEach((n) => { if (/Ograniczono liczbę półek/.test(String(n))) warn(String(n)); });

  return { ok: errors.length === 0, errors, warnings };
}

/** Naprawia plan: przycina wymiary do wnęki (luz 10 mm + skos), koryguje cokół/półki i przebudowuje. */
export function repairFurniturePlan(plan, rawBrief) {
  const fixes = [];
  const nb = normalizeFurnitureBrief(rawBrief);
  if (!nb.ok) return { plan, brief: null, fixes, errors: nb.errors, warnings: [], ok: false };
  const b = cloneBrief(nb.brief);
  const before = validateFurniturePlan(plan, b);
  if (before.ok) return { plan, brief: b, fixes, errors: [], warnings: before.warnings, ok: true };

  // 1) Szerokość do wnęki.
  if (b.alcove && b.alcove.width != null) {
    const maxW = Math.floor(b.alcove.width - FURNITURE_CLEARANCE);
    if (b.width > maxW) {
      if (maxW >= FURNITURE_BRIEF_LIMITS.width[0]) {
        fixes.push({ code: 'alcove_width', from: b.width, to: maxW, msg: 'Zmniejszono szerokość ' + b.width + ' -> ' + maxW + ' mm (wnęka ' + b.alcove.width + ' mm, luz ' + FURNITURE_CLEARANCE + ' mm).' });
        b.width = maxW;
      } else {
        fixes.push({ code: 'alcove_too_small', from: b.width, to: null, msg: 'Wnęka ma ' + b.alcove.width + ' mm — po luzie ' + FURNITURE_CLEARANCE + ' mm nie zmieści się żaden mebel (min. ' + FURNITURE_BRIEF_LIMITS.width[0] + ' mm).' });
      }
    }
  }
  // 2) Głębokość do wnęki (korpus + front T).
  if (b.alcove && b.alcove.depth != null) {
    const frontT = (b.doors > 0 || b.drawers > 0) ? b.thickness : 0;
    const maxD = Math.floor(b.alcove.depth - FURNITURE_CLEARANCE - frontT);
    const minD = Math.max(FURNITURE_BRIEF_LIMITS.depth[0], 2 * b.thickness + 20);
    if (b.depth > maxD) {
      if (maxD >= minD) {
        fixes.push({ code: 'alcove_depth', from: b.depth, to: maxD, msg: 'Zmniejszono głębokość korpusu ' + b.depth + ' -> ' + maxD + ' mm (wnęka ' + b.alcove.depth + ' mm, luz ' + FURNITURE_CLEARANCE + ' mm, front ' + frontT + ' mm).' });
        b.depth = maxD;
      } else {
        fixes.push({ code: 'alcove_too_shallow', from: b.depth, to: null, msg: 'Wnęka o głębokości ' + b.alcove.depth + ' mm jest za płytka (min. korpus ' + minD + ' mm + front ' + frontT + ' mm).' });
      }
    }
  }
  // 3) Wysokość do wnęki / pod skos.
  if (b.alcove && b.alcove.height != null) {
    let limit = b.alcove.height - FURNITURE_CLEARANCE;
    let code = 'alcove_height';
    if ((b.alcove.slopeDeg || 0) > 0) {
      const cm = slopeCeilingMin(b);
      if (cm != null && cm - FURNITURE_CLEARANCE < limit) {
        limit = cm - FURNITURE_CLEARANCE;
        code = 'alcove_slope';
      }
    }
    const maxH = Math.floor(limit);
    // S370: korpus musi zmiescic plinth=0 (H >= 2T + 80 jak w normalize), inaczej po przebudowie wraca plinth_too_high.
    const minH = Math.max(FURNITURE_BRIEF_LIMITS.height[0], 2 * b.thickness + 80);
    if (b.height > maxH) {
      if (maxH >= minH) {
        fixes.push({ code, from: b.height, to: maxH, msg: 'Zmniejszono wysokość ' + b.height + ' -> ' + maxH + ' mm (' + (code === 'alcove_slope' ? 'skos ' + b.alcove.slopeDeg + ' stopni' : 'wnęka ' + b.alcove.height + ' mm') + ', luz ' + FURNITURE_CLEARANCE + ' mm).' });
        b.height = maxH;
      } else {
        fixes.push({ code: code === 'alcove_slope' ? 'alcove_too_low' : 'alcove_too_low', from: b.height, to: null, msg: 'Dostępna wysokość (' + maxH + ' mm) jest za mała dla mebla (min. ' + minH + ' mm).' });
      }
    }
  }
  // 4) Cokół nie moze zjesc korpusu po skroceniu wysokości.
  const maxPlinth = Math.max(0, b.height - 2 * b.thickness - 80);
  if (b.plinth > maxPlinth) {
    const to = Math.floor(maxPlinth);
    fixes.push({ code: 'plinth_too_high', from: b.plinth, to, msg: 'Zmniejszono cokół ' + b.plinth + ' -> ' + to + ' mm (za mało miejsca na korpus).' });
    b.plinth = to;
  }
  // 4b) S395: nóżki nie mogą zjeść korpusu; 5) półki (shelfPositions na siatkę 32 mm / pod drążek) i drążek.
  if (b.legs > 0 && b.legsHeight > maxPlinth) { if (maxPlinth >= FURNITURE_BRIEF_LIMITS.legsHeight[0]) { const toL = Math.floor(maxPlinth); fixes.push({ code: 'legs_too_high', from: b.legsHeight, to: toL, msg: 'Skrócono nóżki ' + b.legsHeight + ' -> ' + toL + ' mm (za mało miejsca na korpus).' }); b.legsHeight = toL; } else { fixes.push({ code: 'legs_removed', from: b.legs, to: 0, msg: 'Usunięto nóżki — korpus za niski na nóżki i korpus.' }); b.legs = 0; } }
  if (b.shelves > 0 && b.drawers > 0 && b.doors === 0) { fixes.push({ code: 'shelves_with_drawers', from: b.shelves, to: 0, msg: 'Usunięto półki przy szufladach na całym froncie.' }); b.shelves = 0; b.shelfPositions = null; }
  else if (Array.isArray(b.shelfPositions) && b.shelfPositions.length) { const f = shelfField(b), ks = shelfKsForBrief(b, f), ys = ks.map((k) => r1(f.yBot + k * SHELF_PITCH)); const same = ys.length === b.shelfPositions.length && ys.every((y, i) => Math.abs(y - b.shelfPositions[i]) < 0.05); if (!same) { fixes.push({ code: 'shelf_positions', from: b.shelfPositions.slice(), to: ys.slice(), msg: 'Półki na zadanych wysokościach: przycięto do siatki 32 mm / strefy pod drążkiem (' + ys.length + ' szt.).' }); b.shelfPositions = ys; b.shelves = ys.length; } }
  else if (b.shelves > 0) { const f = shelfField(b); if (b.shelves > f.maxShelves) { fixes.push({ code: 'shelves_too_many', from: b.shelves, to: f.maxShelves, msg: 'Zmniejszono liczbę półek ' + b.shelves + ' -> ' + f.maxShelves + ' (siatka 32 mm).' }); b.shelves = f.maxShelves; } }
  if (b.rod && rodCenterY(b) == null) { fixes.push({ code: 'rod_no_space', from: true, to: false, msg: 'Usunięto drążek — korpus za niski na drążek i wieszaki.' }); b.rod = false; b.hangers = 0; }

  // 6) Przebudowa planu z naprawionego briefu + walidacja końcowa.
  let rebuilt;
  try {
    rebuilt = buildFurniturePlan(b);
  } catch (e) {
    return { plan, brief: b, fixes, errors: (e && e.errors) || [{ code: 'repair_failed', msg: String((e && e.message) || e) }], warnings: [], ok: false };
  }
  const after = validateFurniturePlan(rebuilt, b);
  const dimCodes = {};
  fixes.forEach((f) => { dimCodes[f.code] = 1; });
  const structCodes = [];
  before.errors.forEach((e) => { if (!dimCodes[e.code] && structCodes.indexOf(e.code) < 0) structCodes.push(e.code); });
  if (structCodes.length && !fixes.some((f) => f.code === 'rebuild')) {
    fixes.push({ code: 'rebuild', msg: 'Przebudowano plan z briefu (poprawiono: ' + structCodes.join(', ') + ').' });
  }
  return { plan: rebuilt, brief: b, fixes, errors: after.errors, warnings: after.warnings, ok: after.ok };
}

// --- Warstwa LLM: prompt + parser -------------------------------------------

/** Buduje prompt systemowy: LLM zwraca WYŁĄCZNIE JSON briefu (bez współrzędnych i płyt). */
export function buildFurniturePrompt(userText, opts) {
  const o = opts || {};
  const lang = o.lang === 'en' ? 'en' : 'pl';
  const en = lang === 'en';
  const L = [];
  L.push(en
    ? 'You are a furniture constructor assistant in the Stolarz CAD app. Convert the user request into a furniture BRIEF (JSON). Do NOT draw coordinates and do NOT list panels, shelves or hardware — a deterministic engine builds the furniture from the brief.'
    : 'Jesteś asystentem konstruktora mebli w aplikacji Stolarz CAD. Zamień życzenie użytkownika na BRIEF mebla (JSON). NIE rysujesz współrzędnych ani nie wypisujesz płyt, półek czy okuć — mebel buduje deterministyczny silnik z briefu.');
  L.push(en
    ? 'Return ONLY one JSON object. No markdown, no code fences, no comments, no text before or after the JSON.'
    : 'Zwroc TYLKO jeden obiekt JSON. Bez markdown, bez komentarzy, bez tekstu przed i po JSON.');
  L.push('');
  L.push((en ? 'USER REQUEST: ' : 'ŻYCZENIE UZYTKOWNIKA: ') + (String(userText || '').trim() || (en ? '(no description)' : '(brak opisu)')));
  L.push('');
  if (o.alcove && typeof o.alcove === 'object') {
    L.push(en ? 'KNOWN ALCOVE (from the project; use only if the user refers to it):' : 'ZNANA WNEKA (z projektu; użyj tylko gdy użytkownik o nią prosi):');
    L.push('- width=' + (o.alcove.width != null ? o.alcove.width : '?') + ' mm, height=' + (o.alcove.height != null ? o.alcove.height : '?') + ' mm, depth=' + (o.alcove.depth != null ? o.alcove.depth : '?') + ' mm' + (o.alcove.slopeDeg ? (', slopeDeg=' + o.alcove.slopeDeg) : ''));
    L.push('');
  }
  L.push(en ? 'JSON SCHEMA (use exact keys; all dimensions in millimetres):' : 'SCHEMAT JSON (używaj dokładnie tych kluczy; wszystkie wymiary w mm):');
  L.push('{');
  L.push('  "kind": "cabinet" | "wardrobe" | "shelf" | "drawer-unit" | "bench" | "closet" | "sloped" | "corner",');
  L.push('  "width": number | null,');
  L.push('  "height": number | null,');
  L.push('  "depth": number | null,');
  L.push('  "shelves": number,');
  L.push('  "doors": 0 | 1 | 2,');
  L.push('  "doorsOpenSide": "left" | "right",');
  L.push('  "drawers": number,');
  L.push('  "shelfPositions": [number] | null,'); L.push('  "rod": true | false | "auto",'); L.push('  "hangers": number,');
  L.push('  "legs": number,'); L.push('  "legsHeight": number,'); L.push('  "handle": "auto" | "none" | "push" | "gola-brass",');
  L.push('  "hasBack": true | false,');
  L.push('  "materialId": string | null,');
  L.push('  "thickness": number,');
  L.push('  "plinth": number,');
  L.push('  "alcove": { "width": number | null, "height": number | null, "depth": number | null, "slopeDeg": number } | null,');
  L.push('  "notes": "short text",');
  L.push('  "questions": ["..."]');
  L.push('}');
  L.push('');
  L.push(en ? 'RULES:' : 'ZASADY:');
  L.push(en
    ? '- Do NOT invent dimensions. If the user did not give width, height or depth, put null in that field and add a clear question to "questions" (e.g. "What should the width be in mm?"). Never guess dimensions from typical furniture.'
    : '- NIE WYMYŚLAJ WYMIARÓW. Jeśli użytkownik nie podał szerokości, wysokości lub głębokości, wpisz null w danym polu i dopisz czytelne pytanie do "questions" (np. "Jaka ma być szerokość mebla w mm?"). Nie zgaduj wymiarów z typowych mebli.');
  L.push(en
    ? '- Ranges: width 100-4000, height 100-4000, depth 50-1200, thickness 12-25 (default 18), shelves 0-12, doors 0/1/2, drawers 0-6, plinth 0-300, hangers 0-12, legs 0-8, legsHeight 30-300, wing 200-2000, alcove.slopeDeg 0-70.'
    : '- Zakresy: width 100-4000, height 100-4000, depth 50-1200, thickness 12-25 (domyślnie 18), shelves 0-12, doors 0/1/2, drawers 0-6, plinth 0-300, hangers 0-12, legs 0-8, legsHeight 30-300, wing 200-2000, alcove.slopeDeg 0-70.');
  L.push(en
    ? '- kind: cabinet = base/tall cabinet (also kitchen base unit), wardrobe = wardrobe, shelf = open bookcase, drawer-unit = chest of drawers, bench = low bench, closet = walk-in/niche wardrobe, sloped = wardrobe under a sloping ceiling (use alcove.slopeDeg), corner = L-shaped corner unit (wing = return run width, default 800). Defaults: cabinet shelves 1 doors 2; wardrobe/closet/sloped shelves 2 doors 2 (rod auto); shelf shelves 3 doors 0; drawer-unit drawers 3; bench doors 0 shelves 0 drawers 0 legs 4; corner shelves 1 doors 2 wing 800. PL keywords: kuchnia/szafka kuchenna -> cabinet; szafa/garderoba -> wardrobe/closet; szafa wnekowa -> closet; pod skos/poddasze -> sloped; narozna -> corner; komoda -> drawer-unit; regal -> shelf; biurko -> cabinet; lozko -> bench.'
    : '- kind: cabinet = szafka (także szafka kuchenna), wardrobe = szafa, shelf = regał otwarty, drawer-unit = komoda, bench = ławka, closet = szafa wnękowa/garderoba, sloped = szafa pod skos (użyj alcove.slopeDeg), corner = mebel narożny L (wing = szerokość ramienia, domyślnie 800). Domyślne: cabinet shelves 1 doors 2; wardrobe/closet/sloped shelves 2 doors 2 (drążek auto); shelf shelves 3 doors 0; drawer-unit drawers 3; bench doors 0 shelves 0 drawers 0 legs 4; corner shelves 1 doors 2 wing 800. PL: kuchnia/szafka kuchenna → cabinet; szafa/garderoba → wardrobe/closet; szafa wnękowa → closet; pod skos/poddasze → sloped; narożna → corner; komoda → drawer-unit; regał → shelf; biurko → cabinet; łóżko → bench.');
  L.push(en
    ? '- doorsOpenSide is the side the single door opens towards (hinges are on the opposite side). For 0 or 2 doors it is ignored.'
    : '- doorsOpenSide to strona otwierania pojedynczych drzwi (zawiasy po przeciwnej stronie). Dla 0 lub 2 drzwi pole jest ignorowane.');
  L.push(en ? '- rod: "auto" puts a hanging rail in a wardrobe/closet/sloped (kind=wardrobe|closet|sloped); true/false forces it on/off. The rail sits in the TOP zone (~1800 mm above the carcass bottom); when there are shelves too, shelves go BELOW the rail. hangers: 0-12 (only with rod; omit = auto).' : '- rod: "auto" daje drążek w szafie/wnękowej/pod skos (kind=wardrobe|closet|sloped); true/false włącza/wyłącza drążek. Drążek jest w GÓRNEJ strefie (~1800 mm od dna korpusu); gdy są też półki, półki idą NIŻEJ (pod drążkiem). hangers: 0-12 (tylko z drążkiem; puste = auto).');
  L.push(en ? '- legs: number of legs 0-8 (default 4 for bench, 0 otherwise); legsHeight in mm (default 100). The total height includes the legs. shelfPositions: optional list of shelf centre heights in mm from the floor/bottom (e.g. [400, 800]); it replaces shelves/shelf count and is sorted/snapped to the 32 mm grid. When omitted or null, shelves are spaced evenly.' : '- legs: liczba nóżek 0-8 (domyślnie 4 dla bench/ławki, inaczej 0); legsHeight w mm (domyślnie 100). Wysokość całkowita obejmuje nóżki. shelfPositions: opcjonalna lista wysokości środka półek w mm od dołu mebla (np. [400, 800]); zastępuje liczbę shelves i jest sortowana/przycięta do siatki 32 mm. Brak/puste = półki równomiernie.');
  L.push(en ? '- handle: "auto" = default bar handle, "none" = no handles, "push" = push-to-open (tip-on), "gola-brass" = brass Gola profile. Use "none"/"push"/"gola-brass" only when the user asks for handleless fronts, push opening or a Gola profile.' : '- handle: "auto" = domyślny uchwyt prętowy, "none" = bez uchwytów, "push" = otwieranie push (tip-on), "gola-brass" = mosiężny profil Gola. Używaj "none"/"push"/"gola-brass" tylko gdy użytkownik prosi o fronty bezuchwytowe, otwieranie push albo profil Gola.');
  L.push(en
    ? '- depth is the CARCASS depth; door/drawer fronts add thickness. hasBack=true means 4 mm HDF back panel.'
    : '- depth to głębokość KORPUSU; fronty drzwi/szuflad dodają grubość płyty. hasBack=true oznacza plecy HDF 4 mm.');
  L.push(en
    ? '- alcove: set ONLY if the user mentions a niche/alcove/recess or a sloped ceiling. slopeDeg is the ceiling slope angle; alcove.height is the height at the HIGH side and the ceiling drops towards the left. Otherwise alcove=null.'
    : '- alcove: ustaw TYLKO gdy użytkownik wspomina wnękę/alkowę albo skos sufitu. slopeDeg to kąt skosu; alcove.height to wysokość po WYSOKIEJ stronie, a sufit opada w lewo. W przeciwnym razie alcove=null.');
  L.push(en
    ? '- questions must be an empty array [] when all dimensions are known. Only ask for what is really missing; do not ask about optional details you can default.'
    : '- questions musi być pusta tablica [], gdy wszystkie wymiary są znane. Pytaj tylko o to, czego naprawdę brakuje; nie pytaj o opcje, które można domyślnie przyjąć.');
  L.push(en
    ? '- notes: 1-2 short sentences in English about assumptions. materialId: only if the user gave a material id, otherwise null. No prices, no markdown, JSON only.'
    : '- notes: 1-2 krótkie zdania po polsku o założeniach. materialId: tylko gdy użytkownik podał id materiału, inaczej null. Bez cen, bez markdownu, tylko JSON.');
  return L.join('\n');
}

/** Parsuje odpowiedź LLM (JSON, także w bloku markdown) i waliduje brief. */
export function parseFurnitureResponse(text) {
  const obj = parseJsonLoose(text);
  if (obj == null || typeof obj !== 'object' || Array.isArray(obj)) {
    return {
      ok: false, brief: null, questions: [], error: 'parse_error',
      errors: [{ code: 'parse_error', field: null, msg: 'Odpowiedź modelu nie jest poprawnym obiektem JSON.' }]
    };
  }
  const n = normalizeFurnitureBrief(obj);
  if (n.ok) {
    return { ok: true, brief: n.brief, questions: [], error: null, errors: [], warnings: n.warnings };
  }
  const onlyMissing = n.errors.length > 0 && n.errors.every((e) => /^missing_/.test(e.code));
  if (onlyMissing) {
    const qs = n.questions.length ? n.questions : ['Podaj brakujące wymiary mebla (szerokość, wysokość, głębokość) w mm.'];
    return { ok: false, brief: null, questions: qs, error: null, errors: n.errors, warnings: n.warnings };
  }
  return { ok: false, brief: null, questions: n.questions, error: 'invalid_brief', errors: n.errors, warnings: n.warnings };
}

/** Następny krok pętli AI: 'build' (plan z briefu), 'ask' (pytania o brakujące wymiary) albo 'error'. */
export function decideNextStep(input) {
  let parsed;
  if (typeof input === 'string') {
    parsed = parseFurnitureResponse(input);
  } else if (input && typeof input === 'object' && input.ok === true && input.brief && typeof input.brief === 'object') {
    parsed = input;
  } else if (input && typeof input === 'object' && !('width' in input) && !('height' in input) && !('depth' in input) && (Array.isArray(input.errors) || Array.isArray(input.questions))) {
    parsed = input;
  } else {
    parsed = parseFurnitureResponse(input);
  }
  if (parsed.ok && parsed.brief) return { action: 'build', brief: parsed.brief, questions: [] };
  if (parsed.error) return { action: 'error', error: parsed.error, errors: parsed.errors || [], questions: [] };
  if (Array.isArray(parsed.questions) && parsed.questions.length) {
    return { action: 'ask', questions: parsed.questions, errors: parsed.errors || [] };
  }
  return { action: 'error', error: 'invalid_brief', errors: parsed.errors || [], questions: [] };
}