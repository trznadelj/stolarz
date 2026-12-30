// S439: układ ciągu (pozycjonowanie), otwory/kolizje, snap i wyszukiwarka palety (przeniesione z kitchen.js).
import * as store from '../store.js';
import * as openingGeom from '../plan-openings.js';
import * as windowTypes from '../window-types.js';
import { normalizeBlatMode } from '../countertop-presets.js';
import { clampNum, r1 as r2 } from '../util.js';
import { fmt0 as fmt } from '../format.js';
import {
  T, esc, WALL_T, WALL_BASE_Y, KITCHEN_SNAP_MM, ISLAND_DEFAULT_DEPTH, ISLAND_HOKER_MAX, isIslandRun, isPeninsulaRun,
  isFreeRun, normalizeIslandRotation, normalizeIslandDepth, normalizeIslandOverhang, islandTopDepth,
  normalizeIslandCornerRadius, KITCHEN_TYPES, TYPE_MAP, layoutOff, PLINTH_H, TOP_DEPTH
} from './kitchen-core.js';
import { ensureKitchenRuns, ensureKitchenRun, buildCountertopPlan } from './kitchen-runs.js';
import { isCornerKind, cornerArmBOf, cornerArmAt, cornerArmsOfRun } from './kitchen-corner.js';
import { itemDims, isCounterSupport, isUndercounter, isPlinthSupport } from './kitchen-items.js';
import { islandClearance } from './kitchen-project.js';
import { pushHistory } from './kitchen-history.js';

export function computeLayout(runArg) {
  const run = runArg || ensureKitchenRun();
  const room = store.room || {};
  const roomH = Math.max(1200, Math.round(Number(run.ceilingHeight) || Number(room.height) || 2500));
  const items = (run.items || []).filter((it) => it && TYPE_MAP[it.type]);
  const lower = [];
  const upper = [];
  const free = isFreeRun(run);
  items.forEach((it) => {
    const tp = TYPE_MAP[it.type];
    if (free) { if (tp.zone !== 'wall') lower.push(it); return; }
    if (tp.zone === 'wall') upper.push(it); else lower.push(it);
  });
  const numOf = new Map();
  lower.forEach((it, i) => numOf.set(it.id, i + 1));
  upper.forEach((it, i) => numOf.set(it.id, lower.length + i + 1));

  const baseItems = [];
  let cursor = 0;
  lower.forEach((it) => {
    const d = itemDims(it, roomH);
    const x0 = cursor;
    const x1 = cursor + d.w;
    cursor = x1;
    baseItems.push({
      item: it, type: d.tp, num: numOf.get(it.id), x0, x1,
      width: d.w, height: d.h, depth: d.d,
      tall: !!d.tp.tall, counterOnly: !!d.tp.counterOnly, empty: !!d.tp.empty,
      bodyBottom: d.tp.tall ? (isPlinthSupport(d.tp) ? PLINTH_H : 0) : (isUndercounter(d.tp) ? 0 : PLINTH_H),
      bodyTop: d.tp.tall ? Math.min(d.h, roomH) : (isUndercounter(d.tp) ? d.h : PLINTH_H + d.h),
      effH: d.tp.tall ? Math.min(d.h, roomH) : d.h
    });
  });
  const lowerLen = cursor;

  const wallItems = [];
  const upperStart = Math.max(0, Number(run.upperOffset) || 0);
  let uCur = upperStart;
  const tallRanges = baseItems.filter((b) => b.tall).map((b) => ({ x0: b.x0, x1: b.x1 })).sort((a, b) => a.x0 - b.x0);
  let wallSkippedTall = false;
  upper.forEach((it) => {
    const d = itemDims(it, roomH);
    const nomH = d.h;
    const wanted = uCur;
    let x0 = wanted;
    // S139: szafki wiszace (i okap) omijaja slupek/lodowke (pelna wysokosc) - przeskok za kolizje.
    // S719: puste miejsce górne to odstępnik — nie omija słupka (inaczej odsunięcie na początku rzędu gubiłoby szerokość).
    if (!(d.tp && d.tp.empty)) {
      for (let guard = 0; guard <= tallRanges.length; guard++) {
        const hit = tallRanges.find((t) => x0 < t.x1 - 0.5 && x0 + d.w > t.x0 + 0.5);
        if (!hit) break;
        x0 = hit.x1;
      }
    }
    const shifted = x0 > wanted + 0.5;
    if (shifted) wallSkippedTall = true;
    const x1 = x0 + d.w;
    uCur = x1;
    wallItems.push({ item: it, type: d.tp, num: numOf.get(it.id), x0, x1, width: d.w, height: nomH, depth: d.d, effH: nomH, shiftedByTall: shifted, empty: !!d.tp.empty });
  });
  // S719: puste miejsce górne na początku rzędu to dawny upperOffset — nie wlicza się do upperLen (zgodność z podglądem/statusem).
  let upperLeadGap = 0;
  for (let k = 0; k < wallItems.length && wallItems[k].type && wallItems[k].type.empty; k++) upperLeadGap += wallItems[k].width;
  const upperLen = upper.length ? uCur - upperStart - upperLeadGap : 0;
  const upperEnd = upper.length ? uCur : 0;
  const totalRun = Math.max(lowerLen, upperEnd);
  const wallLength = Math.max(0, Number(run.wallLength) || 0);
  // S228b: ciag wyrownany do konca sciany (alignEnd) rosnie od naroznika koncowego w strone poczatku sciany.
  if (run.alignEnd) {
    const endOff = Math.max(0, Number(run.offset) || 0);
    const shift = Math.max(0, wallLength - Math.max(lowerLen, upperEnd) - endOff);
    if (shift) {
      baseItems.forEach((b) => { b.x0 += shift; b.x1 += shift; });
      wallItems.forEach((w) => { w.x0 += shift; w.x1 += shift; });
    }
  }
  const span = free ? Math.max(totalRun, 600) : Math.max(totalRun, wallLength, 600);

  const sl = run.slope || {};
  const slopeOn = !!sl.enabled;
  const low = Math.min(roomH, Math.max(0, Number(sl.low) || 0));
  const high = Math.min(roomH, Math.max(0, Number(sl.high) || 0));
  const slopeStart = Math.max(0, Math.min(span, Number(sl.start) || 0));
  const rawSlopeLen = Number(sl.len) || 0;
  const slopeEnd = Math.max(slopeStart, Math.min(span, rawSlopeLen > 0 ? slopeStart + rawSlopeLen : span));
  const slopeRamp = Math.max(1, slopeEnd - slopeStart);
  const slopeAt = (x) => {
    const xx = Math.max(0, Math.min(span, x));
    if (sl.side === 'right') {
      if (xx <= slopeStart) return high;
      if (xx >= slopeEnd) return low;
      return high - (high - low) * ((xx - slopeStart) / slopeRamp);
    }
    if (xx <= slopeStart) return low;
    if (xx >= slopeEnd) return high;
    return low + (high - low) * ((xx - slopeStart) / slopeRamp);
  };
  wallItems.forEach((w) => {
    const nominal = w.height;
    const hAt = (x) => {
      let top = WALL_BASE_Y + nominal;
      if (slopeOn) top = Math.min(top, slopeAt(x));
      top = Math.min(top, roomH);
      return Math.max(0, top - WALL_BASE_Y);
    };
    w.h0 = hAt(w.x0);
    w.h1 = hAt(w.x1);
    w.effH = Math.min(w.h0, w.h1);
    w.clipped = w.effH < nominal - 0.5;
  });

  const counterRuns = [];
  let curRun = null;
  baseItems.forEach((b) => {
    if (isCounterSupport(b.type)) {
      if (!curRun) curRun = { x0: b.x0, x1: b.x1 };
      else curRun.x1 = b.x1;
    } else if (curRun) { counterRuns.push(curRun); curRun = null; }
  });
  if (curRun) counterRuns.push(curRun);

  const plinthRuns = [];
  curRun = null;
  baseItems.forEach((b) => {
    if (isPlinthSupport(b.type)) {
      if (!curRun) curRun = { x0: b.x0, x1: b.x1 };
      else curRun.x1 = b.x1;
    } else if (curRun) { plinthRuns.push(curRun); curRun = null; }
  });
  if (curRun) plinthRuns.push(curRun);

  const maxWallEffH = wallItems.filter((w) => !w.type.empty).reduce((m, w) => Math.max(m, w.effH), 0);
  const maxBaseTop = baseItems.filter((b) => !b.tall && !b.counterOnly && !b.type.empty).reduce((m, b) => Math.max(m, b.bodyTop), 0);
  const hasTall = baseItems.some((b) => b.tall);
  const tallBase = baseItems.filter((b) => b.tall);
  let warnTallOverlap = false;
  wallItems.forEach((w) => {
    if (w.type && w.type.empty) return; // S719: puste miejsce górne (odstępnik) nie koliduje ze słupkiem
    if (tallBase.some((t) => Math.min(t.x1, w.x1) - Math.max(t.x0, w.x0) > 1)) warnTallOverlap = true;
  });

  const openings = runOpenings(run);
  const lay = {
    run, roomH, items, baseItems, wallItems, lowerLen, upperLen, upperEnd, totalRun,
    wallLength, span, slopeOn, slopeLow: low, slopeHigh: high, slopeSide: sl.side || 'left', slopeAt, slopeStart, slopeEnd, slopeLen: slopeEnd - slopeStart,
    counterRuns, plinthRuns, maxWallEffH, maxBaseTop, hasTall, warnTallOverlap, wallSkippedTall,
    openings, openingConflicts: [],
    free, island: isIslandRun(run), peninsula: isPeninsulaRun(run),
    topDepth: free ? islandTopDepth(run) : TOP_DEPTH,
    overLimit: !free && wallLength > 0 && (totalRun + (run.alignEnd ? Math.max(0, Number(run.offset) || 0) : 0) > wallLength + 0.5)
  };
  lay.openingConflicts = openingConflicts(lay, openings);
  if (lay.island) lay.clearance = islandClearance(run, null, lay);
  return lay;
}

// ───────────────────────── S232: otwory, kolizje, snap, wyszukiwarka, plan ─────────────────────────

// Wymiary otworu (okno/drzwi/brama) na ścianie ciągu w mm: x0/x1 wzdłuż ściany, y0/y1 od podłogi.
function openingSpanMm(o, room) {
  const b = openingGeom.openingBounds(o, room);
  let h = 2000, sill = 0;
  if (o.type === 'window') {
    const d = windowTypes.windowDims(o);
    h = d.h; sill = d.sill;
  } else if (o.type === 'garage') {
    h = Number(o.h) > 0 ? Number(o.h) : 2200;
  } else if (Number(o.h) > 0) {
    h = Number(o.h);
  }
  return { id: o.id, type: o.type, x0: b.start, x1: b.end, y0: sill, y1: sill + h, w: b.width };
}

// Otwory okien/drzwi leżące na ścianie danego ciągu (do elewacji i ostrzeżeń o kolizjach).
export function runOpenings(runArg) {
  const run = runArg || ensureKitchenRun();
  if (!run || openingGeom.WALL_KEYS.indexOf(run.wall) < 0) return [];
  const out = [];
  (store.openings || []).forEach((o) => {
    if (!o || o.wall !== run.wall || o.type === 'roof') return;
    const sp = openingSpanMm(o, store.room || {});
    if (sp.w > 0) out.push(sp);
  });
  return out;
}

// Kolizje modułów z otworami: szafka górna nad oknem/drzwiami, słupek/dolna na drzwiach.
export function openingConflicts(layArg, openingsArg) {
  const lay = layArg || computeLayout(ensureKitchenRun());
  if (!lay) return [];
  const off = layoutOff(lay.run);
  const openings = openingsArg || lay.openings || runOpenings(lay.run);
  const out = [];
  const hit = (ax0, ax1, ay0, ay1, op) =>
    Math.min(ax1, op.x1) - Math.max(ax0, op.x0) > 1 && Math.min(ay1, op.y1) - Math.max(ay0, op.y0) > 1;
  lay.wallItems.forEach((w) => {
    if (w.type && w.type.empty) return;
    const x0 = w.x0 + off, x1 = w.x1 + off;
    const y0 = WALL_BASE_Y, y1 = WALL_BASE_Y + Math.max(0, w.effH);
    openings.forEach((op) => {
      if (hit(x0, x1, y0, y1, op)) out.push({ itemId: w.item.id, num: w.num, zone: 'upper', openingId: op.id, openingType: op.type });
    });
  });
  lay.baseItems.forEach((b) => {
    if (b.counterOnly || (b.type && b.type.empty)) return;
    const x0 = b.x0 + off, x1 = b.x1 + off;
    const y0 = b.bodyBottom, y1 = b.bodyTop;
    openings.forEach((op) => {
      if (op.type === 'window' && op.y0 > 0) return; // parapet: szafka dolna pod oknem jest OK
      if (hit(x0, x1, y0, y1, op)) out.push({ itemId: b.item.id, num: b.num, zone: 'lower', openingId: op.id, openingType: op.type });
    });
  });
  return out;
}

// Przyciąganie wymiarów do modułu (domyślnie 50 mm); free = bez przyciągania (Alt albo wpisana wartość).
export function snapKitchenMm(value, step, free) {
  const v = Number(value);
  if (!isFinite(v)) return null;
  if (free) return Math.round(v);
  const s = Number(step) > 0 ? Number(step) : KITCHEN_SNAP_MM;
  return Math.round(v / s) * s;
}

// Zmiana szerokości modułu z przyciąganiem do 50 mm i limitami typu. push=false podczas przeciągania.
export function resizeItemWidth(id, width, opts) {
  opts = opts || {};
  const run = ensureKitchenRun();
  const it = run && (run.items || []).find((x) => x.id === id);
  if (!it) return { ok: false, changed: false };
  const tp = TYPE_MAP[it.type];
  if (!tp) return { ok: false, changed: false };
  const snapped = snapKitchenMm(width, opts.step || KITCHEN_SNAP_MM, !!opts.free);
  if (snapped == null) return { ok: false, changed: false };
  const next = clampNum(snapped, tp.w, 100, 2400);
  const before = Number(it.width);
  if (next === before) return { ok: true, width: next, changed: false };
  if (opts.push !== false) pushHistory();
  it.width = next;
  return { ok: true, width: next, changed: true };
}

// ── Wyszukiwarka palety: bez polskich znaków, po synonimach i szerokości ──
const PALETTE_SYNONYMS = {
  'base-door': ['szafka', 'szafki', 'dolna', 'drzwi', 'door', 'single'],
  'base-shelves': ['półki', 'polki', 'półka', 'szafka z półkami', 'regał', 'shelves', 'open', 'bez drzwi'],
  drawers: ['szuflady', 'szuflada', 'drawers', 'szuflad'],
  sink: ['zlew', 'zlewozmywak', 'umywalka', 'sink'],
  'waste-sink': ['zlew', 'kosz', 'smieci', 'śmieci', 'wysuwany', 'segregacja', 'sink', 'waste'],
  oven: ['piekarnik', 'oven', 'agd'],
  hob: ['plyta', 'płyta', 'pod plyte', 'pod płytę', 'kuchenka', 'indukcja', 'indukcyjna', 'hob', 'plyta indukcyjna'], // S557
  cargo: ['cargo', 'kosz', 'wysuwany'],
  waste: ['kosz', 'segregacja', 'odpady', 'waste'],
  corner: ['narozna', 'corner', 'naroznik', 'narozny'],
  'corner-128': ['narozna', 'corner', 'karuzela', 'carousel', '128', 'naroznik', '3/4'],
  'corner-128-lemans': ['narozna', 'corner', 'lemans', 'lemans ii', 'wieloosiowa', '2 osie', 'wysuw', 'obrot', '128', 'naroznik'],
  'corner-128-magic': ['narozna', 'corner', 'magic', 'magic corner', 'wieloosiowa', '2 osie', 'wysuw', 'obrot', '128', 'naroznik'],
  'blind-68': ['slepy', 'blind', 'naroznik', 'narozny', 'corner', '68', 'maskujacy'],
  dishwasher: ['zmywarka', 'dishwasher', 'agd'],
  countertop: ['blat', 'countertop'],
  tall: ['wysoka', 'slupek', 'tall', 'szafa'],
  'tall-oven': ['piekarnik', 'slupek', 'tall', 'oven', 'agd', 'mikrofala'],
  fridge: ['lodowka', 'fridge', 'lodowka do zabudowy'],
  // S238: nowe warianty słupków, spiżarka, lodówka podblatowa, zmywarka 450
  'dishwasher-450': ['zmywarka', 'dishwasher', '450', 'waska', 'agd'],
  'tall-oven-450': ['piekarnik', 'slupek', 'tall', 'oven', 'agd', '450', 'mikrofala'],
  'tall-oven-2200': ['piekarnik', 'slupek', 'tall', 'oven', 'agd', '2200', 'do sufitu'],
  'tall-oven-cargo': ['piekarnik', 'slupek', 'cargo', 'agd', 'kombi', 'mikrofala'],
  'tall-cargo': ['cargo', 'wysoki', 'spizarka', 'spiżarka', 'wysuwany', 'kosz'],
  spizarka: ['spizarka', 'spiżarka', 'polki', 'półki', 'larder', 'szafa', 'wysoka'],
  'fridge-under': ['lodowka', 'lodówka', 'podblatowa', 'fridge', 'undercounter', 'aneks'],
  'wall-door': ['wiszaca', 'gorna', 'wall', 'wisząca'],
  // S237: szafka wisząca ze szklanymi skrzydłami
  'wall-glass': ['szklana', 'szklo', 'szklane', 'glass', 'wiszaca', 'gorna', 'led', 'witryna'],
  'wall-drawers': ['wiszaca', 'gorna', 'wall', 'szuflady'],
  hood: ['okap', 'hood', 'wyciag'],
  'wall-narrow': ['waska', 'narrow', 'wiszaca', 'gorna'],
  'hood-500': ['okap', 'hood'],
  'hood-600': ['okap', 'hood'],
  'hood-900': ['okap', 'hood'],
  // S717: puste miejsce górne/dolne
  'empty-top': ['puste', 'puste gorne', 'puste miejsce', 'empty', 'gap', 'przerwa', 'odstep'],
  'empty-bottom': ['puste', 'puste dolne', 'puste miejsce', 'empty', 'gap', 'pralka', 'zmywarka', 'garaz']
};

export function normalizePaletteText(s) {
  return String(s == null ? '' : s).toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function paletteHaystack(t) {
  if (!t) return '';
  const syn = PALETTE_SYNONYMS[t.key] || PALETTE_SYNONYMS[String(t.key || '').replace(/[-_].*$/, '')] || [];
  return [t.key, t.w != null ? String(t.w) : '', T(t.labelKey || ''), T(t.shortKey || t.labelKey || '')]
    .concat(syn).join(' ');
}

export function paletteMatch(t, query) {
  const q = normalizePaletteText(query).trim();
  if (!q) return true;
  const hay = normalizePaletteText(paletteHaystack(t));
  return q.split(/\s+/).every((tok) => hay.indexOf(tok) >= 0);
}

export function filterKitchenTypes(query) {
  return KITCHEN_TYPES.filter((t) => paletteMatch(t, query));
}
// S425: paleta pokazuje jeden typ z rodziny (szerszość wybiera się w panelu), warianty szerokości są ukryte (hidden).
export function visibleKitchenTypes(zone) { return KITCHEN_TYPES.filter((t) => !t.hidden && (!zone || t.zone === zone)); }
