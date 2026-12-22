// kitchen.js — dedykowany edytor ciągu kuchennego 2D (elewacja "na płasko" z wymiarami)
// oraz generowanie prawdziwych grup mebli do projektu 3D.
import * as store from './store.js';
import * as templates from './templates.js';
import * as i18n from './i18n.js';
import * as scene from './scene.js';
import * as decorations from './decorations.js';
import { showBusy, hideBusy } from './busy.js';
import { SINK_TYPES, SINK_COLORS, KITCHEN_SINK, normalizeSinkType, normalizeSinkColor, normalizeSinkDrainSide } from './sink-types.js';

const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
const T = (k) => i18n.t(k);
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const PLINTH_H = 100;
export const TOP_THICK = 38;
export const TOP_CENTER_Y = 840;
export const TOP_BOTTOM = TOP_CENTER_Y - TOP_THICK / 2; // 821
export const TOP_TOP = TOP_CENTER_Y + TOP_THICK / 2; // 859
export const WALL_BASE_Y = 1450;
export const WALL_T = 20;
export const BASE_MAX_H = 720;
export const TOP_DEPTH = 620;

// Paleta typów szafek kuchennych. zone: 'base' (dolny rząd, w tym słupek i blat) / 'wall' (górny rząd).
export const KITCHEN_TYPES = [
  { key: 'base-door', zone: 'base', kind: 'szafka-kuchenna', w: 600, h: 720, d: 560, icon: '▯', labelKey: 'kt.type.baseDoor', shortKey: 'kt.short.baseDoor', params: { doors: 2, drawers: 0, shelfCount: 1 }, front: 'doors' },
  { key: 'drawers', zone: 'base', kind: 'szuflady-kuchnia', w: 600, h: 720, d: 560, icon: '≡', labelKey: 'kt.type.drawers', shortKey: 'kt.short.drawers', params: { doors: 0, drawers: 4, shelfCount: 0 }, front: 'drawers' },
  { key: 'sink', zone: 'base', kind: 'szafka-pod-zlew', w: 800, h: 720, d: 560, icon: '⌒', labelKey: 'kt.type.sink', shortKey: 'kt.short.sink', params: { doors: 2, drawers: 0, shelfCount: 0 }, front: 'sink' },
  { key: 'oven', zone: 'base', kind: 'szafka-pod-piekarnik', w: 600, h: 720, d: 560, icon: '▣', labelKey: 'kt.type.oven', shortKey: 'kt.short.oven', params: {}, front: 'oven' },
  { key: 'cargo', zone: 'base', kind: 'szafka-cargo', w: 300, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  { key: 'dishwasher', zone: 'base', kind: null, proc: 'dishwasher', w: 600, h: 820, d: 560, icon: '◫', labelKey: 'kt.type.dishwasher', shortKey: 'kt.short.dishwasher', params: {}, front: 'dishwasher' },
  { key: 'corner', zone: 'base', kind: 'szafka-narozna', w: 900, h: 720, d: 560, icon: '◢', labelKey: 'kt.type.corner', shortKey: 'kt.short.corner', params: {}, front: 'corner' },
  { key: 'waste', zone: 'base', kind: 'szafka-kosz', w: 450, h: 720, d: 560, icon: '⌫', labelKey: 'kt.type.waste', shortKey: 'kt.short.waste', params: {}, front: 'pullout' },
  { key: 'countertop', zone: 'base', kind: 'blat', w: 600, h: 38, d: 620, icon: '▭', labelKey: 'kt.type.countertop', shortKey: 'kt.short.countertop', params: {}, front: 'countertop', counterOnly: true },
  { key: 'tall', zone: 'base', kind: 'szafka', w: 600, h: 2100, d: 560, icon: '▮', labelKey: 'kt.type.tall', shortKey: 'kt.short.tall', params: { doors: 1, drawers: 0, shelfCount: 5, legs: 0 }, front: 'tall', tall: true },
  // Lodówka do zabudowy: szafka wysoka 600×2100 (obudowa z niszą 1780 mm) + dekor lodowka-do-zabudowy (proc: fridgebuilt) w niszy
  { key: 'fridge', zone: 'base', kind: 'obudowa-lodowki', w: 600, h: 2100, d: 560, icon: '🧊', labelKey: 'kt.type.fridge', shortKey: 'kt.short.fridge', params: { nicheHeight: 1780, nicheBottom: 100, doors: 0, drawers: 0, shelfCount: 0 }, front: 'fridge', tall: true, fridge: true },
  { key: 'wall-door', zone: 'wall', kind: 'szafka-wiszaca', w: 600, h: 700, d: 320, icon: '▯', labelKey: 'kt.type.wallDoor', shortKey: 'kt.short.wallDoor', params: { doors: 2, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors' },
  { key: 'wall-drawers', zone: 'wall', kind: 'szafka-wiszaca', w: 600, h: 700, d: 320, icon: '≡', labelKey: 'kt.type.wallDrawers', shortKey: 'kt.short.wallDrawers', params: { doors: 0, drawers: 2, shelfCount: 0, connectionTop: 'confirmat' }, front: 'drawers' },
  { key: 'hood', zone: 'wall', kind: 'szafka-pod-okap', w: 600, h: 360, d: 300, icon: '⌂', labelKey: 'kt.type.hood', shortKey: 'kt.short.hood', params: { doors: 2, connectionTop: 'confirmat' }, front: 'hood' },
  { key: 'wall-narrow-150', zone: 'wall', kind: 'szafka-wiszaca', w: 150, h: 700, d: 320, icon: '▯', labelKey: 'kt.type.wallNarrow150', shortKey: 'kt.short.wallNarrow', params: { doors: 1, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors', narrow: true },
  { key: 'wall-narrow-200', zone: 'wall', kind: 'szafka-wiszaca', w: 200, h: 700, d: 320, icon: '▯', labelKey: 'kt.type.wallNarrow200', shortKey: 'kt.short.wallNarrow', params: { doors: 1, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors', narrow: true },
  { key: 'wall-narrow-250', zone: 'wall', kind: 'szafka-wiszaca', w: 250, h: 700, d: 320, icon: '▯', labelKey: 'kt.type.wallNarrow250', shortKey: 'kt.short.wallNarrow', params: { doors: 1, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors', narrow: true },
  { key: 'wall-narrow-300', zone: 'wall', kind: 'szafka-wiszaca', w: 300, h: 700, d: 320, icon: '▯', labelKey: 'kt.type.wallNarrow300', shortKey: 'kt.short.wallNarrow', params: { doors: 1, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors', narrow: true },
  { key: 'hood-500-1', zone: 'wall', kind: 'szafka-pod-okap', w: 500, h: 360, d: 300, icon: '⌂', labelKey: 'kt.type.hood500_1', shortKey: 'kt.short.hood', params: { doors: 1, connectionTop: 'confirmat' }, front: 'hood' },
  { key: 'hood-600-1', zone: 'wall', kind: 'szafka-pod-okap', w: 600, h: 360, d: 300, icon: '⌂', labelKey: 'kt.type.hood600_1', shortKey: 'kt.short.hood', params: { doors: 1, connectionTop: 'confirmat' }, front: 'hood' },
  { key: 'hood-900-2', zone: 'wall', kind: 'szafka-pod-okap', w: 900, h: 360, d: 300, icon: '⌂', labelKey: 'kt.type.hood900_2', shortKey: 'kt.short.hood', params: { doors: 2, connectionTop: 'confirmat' }, front: 'hood' }
];
const TYPE_MAP = {};
KITCHEN_TYPES.forEach((t) => { TYPE_MAP[t.key] = t; });

function clampNum(v, def, a, b) {
  const n = Number(v);
  const x = Number.isFinite(n) ? n : def;
  return Math.max(a, Math.min(b, x));
}
function wallInnerLen(wall) {
  const room = store.room || {};
  const dim = (wall === 'left' || wall === 'right') ? (room.depth || 4000) : (room.width || 3000);
  return Math.max(600, Math.round(dim - 2 * WALL_T));
}
function defaultRun() {
  const mats = (store.state && store.state.materials) || [];
  const bodyMat = mats.find((m) => m.id === 'm-white18') || mats[0] || null;
  const topMat = mats.find((m) => m.id === 'm-sonoma18') || mats.find((m) => m.kind === 'wood') || bodyMat;
  const roomH = Math.max(1800, Number((store.room && store.room.height) || 2500));
  const wall = 'back';
  return {
    items: [],
    wall,
    wallLength: wallInnerLen(wall),
    offset: 0,
    upperOffset: 0,
    slope: { enabled: false, low: Math.max(1200, roomH - 900), high: roomH, side: 'left', start: 0, len: 0 },
    ceilingHeight: roomH,
    material: bodyMat ? bodyMat.id : null,
    bodyMaterial: bodyMat ? bodyMat.id : null,
    topMaterial: topMat ? topMat.id : null
  };
}

export function setKitchenRun(runData) {
  const s = store.state;
  if (!s) return null;
  if (!runData || typeof runData !== 'object') { delete s.kitchenRun; return null; }
  s.kitchenRun = JSON.parse(JSON.stringify(runData));
  return ensureKitchenRun();
}

export function ensureKitchenRun() {
  const s = store.state;
  if (!s) return null;
  const def = defaultRun();
  let run = s.kitchenRun;
  if (!run || typeof run !== 'object') { run = def; s.kitchenRun = run; }
  if (!Array.isArray(run.items)) run.items = [];
  run.items = run.items.filter((it) => it && TYPE_MAP[it.type]);
  if (['back', 'front', 'left', 'right'].indexOf(run.wall) < 0) run.wall = 'back';
  if (!(Number(run.wallLength) > 0)) run.wallLength = wallInnerLen(run.wall);
  if (!Number.isFinite(Number(run.offset))) run.offset = 0;
  if (!Number.isFinite(Number(run.upperOffset))) run.upperOffset = 0;
  if (!run.slope || typeof run.slope !== 'object') run.slope = def.slope;
  if (!Number.isFinite(Number(run.slope.low))) run.slope.low = def.slope.low;
  if (!Number.isFinite(Number(run.slope.high))) run.slope.high = def.slope.high;
  if (run.slope.side !== 'left' && run.slope.side !== 'right') run.slope.side = 'left';
  if (!Number.isFinite(Number(run.slope.start)) || Number(run.slope.start) < 0) run.slope.start = 0;
  if (!Number.isFinite(Number(run.slope.len)) || Number(run.slope.len) < 0) run.slope.len = 0;
  run.slope.enabled = !!run.slope.enabled;
  if (!(Number(run.ceilingHeight) > 0)) run.ceilingHeight = def.ceilingHeight;
  const mats = s.materials || [];
  if (!mats.some((m) => m.id === run.material)) run.material = mats.some((m) => m.id === run.bodyMaterial) ? run.bodyMaterial : def.material;
  if (!mats.some((m) => m.id === run.bodyMaterial)) run.bodyMaterial = run.material || def.bodyMaterial;
  if (!mats.some((m) => m.id === run.topMaterial)) run.topMaterial = def.topMaterial;
  return run;
}

export function getKitchenRun() { return ensureKitchenRun(); }

// Materiał całej kuchni: ustawia globalny materiał ciągu (run.material + run.bodyMaterial)
// i podmienia materiał wszystkich modułów kuchni w projekcie (płyty, drzwi, szuflady, cokoły).
// Blat (topMaterial) i dekoracje AGD zostają bez zmian. Wywołanie: applyRunMaterial(matId)
// albo applyRunMaterial(runId, matId) — z runId = id grupy/szczegółu, by zmienić tylko ten fragment.
export function applyRunMaterial(runId, matId) {
  if (matId === undefined) { matId = runId; runId = null; }
  const run = ensureKitchenRun();
  const mats = (store.state && store.state.materials) || [];
  if (!run || !matId || !mats.some((m) => m.id === matId)) return 0;
  run.material = matId;
  run.bodyMaterial = matId;
  const groups = ((store.state && store.state.groups) || []).filter((g) => g && g.kitchenRun && (!runId || g.id === runId || g.kitchenItemId === runId));
  if (!groups.length) return 0;
  const byId = new Map(groups.map((g) => [g.id, g]));
  let changed = 0;
  ((store.state && store.state.elements) || []).forEach((el) => {
    if (!el || !el.groupId) return;
    const grp = byId.get(el.groupId);
    if (!grp) return;
    if (grp.kitchenPart === 'countertop') return; // blat ma własny materiał (topMaterial)
    if (el.type === 'appliance' && el.appliance === 'fridgebuilt') {
      // fronty lodówki do zabudowy biorą materiał kuchni (dekoracja w niszy obudowy)
      let ch = false;
      if (el.materialId !== matId) { el.materialId = matId; ch = true; }
      if (el.frontMaterial != null && el.frontMaterial !== matId) { el.frontMaterial = matId; ch = true; }
      if (el.mat != null && el.mat !== matId) { el.mat = matId; ch = true; }
      if (ch) changed++;
      return;
    }
    if (['panel', 'door', 'drawer', 'frame'].indexOf(el.type) < 0) return;
    if (el.materialId !== matId) { el.materialId = matId; changed++; }
    if (el.kitchenMaterialOverride) delete el.kitchenMaterialOverride;
  });
  return changed;
}

// Liczba półek w szafce wysokiej wg wysokości (2100 mm → 5, 2500 mm → 6; sensowne odstępy ~300-360 mm).
export function tallShelfCount(h) {
  const H = Number(h) || 2100;
  return Math.max(4, Math.min(8, Math.round((H - 200) / 380)));
}

// Sugerowane (standardowe) wysokości w ciągu kuchennym — znormalizowane do sufitu pomieszczenia.
// Zwraca mm: blat (top) 853-859, szafki górne 600-900 (do sufitu = ceiling - 1450), wysokie 2100-2200 (do sufitu = ceiling).
export function suggestedHeights(runArg) {
  const run = runArg || ensureKitchenRun();
  const room = store.room || {};
  const ceiling = Math.max(1800, Math.round(Number(run && run.ceilingHeight) || Number(room.height) || 2500));
  const baseCarcass = 720;
  const counterTop = PLINTH_H + baseCarcass + TOP_THICK; // 100 + 720 + 38 = 858
  const wallToCeiling = Math.max(150, ceiling - WALL_BASE_Y);
  const tallToCeiling = Math.max(900, ceiling);
  return {
    ceiling, plinth: PLINTH_H, baseCarcass, counterThickness: TOP_THICK, counterTop,
    counterMin: 850, counterMax: 900,
    wall: { min: 600, max: 900, baseY: WALL_BASE_Y, toCeiling: wallToCeiling, suggested: Math.max(600, Math.min(900, wallToCeiling)) },
    tall: { min: 2100, max: 2200, toCeiling: tallToCeiling, suggested: Math.max(2100, Math.min(2200, tallToCeiling)) }
  };
}

function makeItem(typeKey) {
  const tp = TYPE_MAP[typeKey];
  const it = { id: store.newId('k'), type: typeKey, width: tp.w, height: tp.h, depth: tp.d };
  if (tp.params && tp.params.doors != null) it.doors = tp.params.doors;
  if (tp.kind === 'szafka-pod-okap') it.hood = true;
  if (tp.key === 'oven') it.agd = true;
  if (tp.key === 'sink') it.sinkDecor = true;
  return it;
}
function itemDims(item, roomH) {
  const tp = TYPE_MAP[item.type];
  const w = clampNum(item.width, tp.w, 100, 3000);
  const rh = Number(roomH) || Number(store.room && store.room.height) || 2500;
  const maxWallH = Math.max(150, rh - WALL_BASE_Y);
  const maxH = tp.tall ? 4500 : (tp.counterOnly ? 38 : (tp.key === 'dishwasher' ? 820 : (tp.zone === 'wall' ? maxWallH : BASE_MAX_H)));
  const minH = tp.tall ? 900 : (tp.counterOnly ? 38 : (tp.key === 'dishwasher' ? 600 : (tp.zone === 'wall' ? 150 : 300)));
  const h = clampNum(item.height, tp.h, minH, maxH);
  const d = clampNum(item.depth, tp.d, 150, 1200);
  return { w, h, d, tp };
}
function isCounterSupport(tp) { return tp && tp.zone === 'base' && !tp.tall; }
function isPlinthSupport(tp) { return tp && tp.zone === 'base' && !tp.tall && !tp.counterOnly && tp.key !== 'dishwasher'; }

// Układ ciągu: pozycje poziome, wysokości efektywne (ze skosem), przebiegi blatu i cokołu.
export function computeLayout(runArg) {
  const run = runArg || ensureKitchenRun();
  const room = store.room || {};
  const roomH = Math.max(1200, Math.round(Number(run.ceilingHeight) || Number(room.height) || 2500));
  const items = (run.items || []).filter((it) => it && TYPE_MAP[it.type]);
  const lower = [];
  const upper = [];
  items.forEach((it) => {
    const tp = TYPE_MAP[it.type];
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
      tall: !!d.tp.tall, counterOnly: !!d.tp.counterOnly,
      bodyBottom: d.tp.tall ? 0 : (d.tp.key === 'dishwasher' ? 0 : PLINTH_H),
      bodyTop: d.tp.tall ? Math.min(d.h, roomH) : (d.tp.key === 'dishwasher' ? d.h : PLINTH_H + d.h),
      effH: d.tp.tall ? Math.min(d.h, roomH) : d.h
    });
  });
  const lowerLen = cursor;

  const wallItems = [];
  let uCur = Math.max(0, Number(run.upperOffset) || 0);
  upper.forEach((it) => {
    const d = itemDims(it, roomH);
    const x0 = uCur;
    const x1 = uCur + d.w;
    uCur = x1;
    wallItems.push({ item: it, type: d.tp, num: numOf.get(it.id), x0, x1, width: d.w, height: d.h, depth: d.d, effH: d.h });
  });
  const upperLen = upper.length ? uCur - Math.max(0, Number(run.upperOffset) || 0) : 0;
  const upperEnd = upper.length ? uCur : 0;
  const totalRun = Math.max(lowerLen, upperEnd);
  const wallLength = Math.max(0, Number(run.wallLength) || 0);
  const span = Math.max(totalRun, wallLength, 600);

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

  const maxWallEffH = wallItems.reduce((m, w) => Math.max(m, w.effH), 0);
  const maxBaseTop = baseItems.filter((b) => !b.tall && !b.counterOnly).reduce((m, b) => Math.max(m, b.bodyTop), 0);
  const hasTall = baseItems.some((b) => b.tall);
  const tallBase = baseItems.filter((b) => b.tall);
  let warnTallOverlap = false;
  wallItems.forEach((w) => {
    if (tallBase.some((t) => Math.min(t.x1, w.x1) - Math.max(t.x0, w.x0) > 1)) warnTallOverlap = true;
  });

  return {
    run, roomH, items, baseItems, wallItems, lowerLen, upperLen, upperEnd, totalRun,
    wallLength, span, slopeOn, slopeLow: low, slopeHigh: high, slopeSide: sl.side || 'left', slopeAt, slopeStart, slopeEnd, slopeLen: slopeEnd - slopeStart,
    counterRuns, plinthRuns, maxWallEffH, maxBaseTop, hasTall, warnTallOverlap,
    overLimit: wallLength > 0 && totalRun > wallLength + 0.5
  };
}

// ───────────────────────── Rysunek elewacji (SVG, mm) ─────────────────────────

// Drzwi szafki: z parametru elementu albo z typu (1/2).
export function itemDoors(item, tp) {
  const v = item && item.doors != null && item.doors !== '' ? Number(item.doors) : Number(tp && tp.params && tp.params.doors);
  return Number.isFinite(v) ? Math.max(0, Math.min(2, Math.round(v))) : 0;
}

// Wycięcia blatu wynikające z szafek w danym przebiegu blatu (zlew → zlew, piekarnik z AGD → płyta).
export function counterCutoutsFor(baseItems, cr) {
  const cuts = [];
  const W = cr.x1 - cr.x0;
  const add = (type, w, d, defFront, cxAbs) => {
    let x = cxAbs - cr.x0;
    const minX = 40 + w / 2, maxX = W - 40 - w / 2;
    if (maxX >= minX) x = Math.max(minX, Math.min(maxX, x));
    let front = defFront;
    const maxFront = TOP_DEPTH - 40 - d;
    if (maxFront >= 40) front = Math.max(40, Math.min(defFront, maxFront));
    cuts.push({ type, w, d, r: 10, x: Math.round(x * 10) / 10, front });
  };
  baseItems.forEach((b) => {
    if (!b || b.item.id == null) return;
    const cx = (b.x0 + b.x1) / 2;
    if (cx < cr.x0 - 0.5 || cx > cr.x1 + 0.5) return;
    if (b.type.key === 'sink' && b.item.sinkDecor !== false) add('sink', KITCHEN_SINK.width, KITCHEN_SINK.depth, KITCHEN_SINK.cutoutFront, cx);
    else if (b.type.key === 'oven' && b.item.agd !== false) add('hob', 560, 490, 60, cx);
  });
  return cuts;
}

function fmt(n) { return String(Math.round(Number(n) || 0)); }
function r2(n) { return Math.round(Number(n) * 10) / 10; }

export function buildElevationSVG(layoutArg) {
  const lay = layoutArg || computeLayout(ensureKitchenRun());
  if (!lay) return '';
  const run = lay.run;
  const roomH = lay.roomH;
  const spanDraw = Math.max(lay.span, 600);
  const L = 780, R = 240, TOP = 800, BOT = 300;
  const vbW = L + spanDraw + R;
  const vbH = TOP + roomH + BOT;
  const X = (x) => L + x;
  const Y = (y) => TOP + (roomH - y);
  const P = [];
  const push = (s) => { if (s) P.push(s); };

  const line = (x1, y1, x2, y2, stroke, w, dash) =>
    '<line x1="' + r2(x1) + '" y1="' + r2(y1) + '" x2="' + r2(x2) + '" y2="' + r2(y2) + '" stroke="' + stroke + '" stroke-width="' + (w || 1.4) + '"' +
    (dash ? ' stroke-dasharray="' + dash + '"' : '') + ' vector-effect="non-scaling-stroke" stroke-linecap="round"/>';
  const mline = (xa, ya, xb, yb, stroke, w, dash) => line(X(xa), Y(ya), X(xb), Y(yb), stroke, w, dash);
  const poly = (pts, o) => {
    o = o || {};
    return '<polygon points="' + pts.map((p) => r2(X(p[0])) + ',' + r2(Y(p[1]))).join(' ') + '" fill="' + (o.fill || 'none') + '" stroke="' + (o.stroke || 'none') + '" stroke-width="' + (o.sw || 1.5) + '" vector-effect="non-scaling-stroke"' + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + '/>';
  };
  const mrect = (x0, x1, y0, y1, o) => {
    o = o || {};
    const x = Math.min(x0, x1), w = Math.abs(x1 - x0), yb = Math.min(y0, y1), h = Math.abs(y1 - y0);
    return '<rect x="' + r2(X(x)) + '" y="' + r2(Y(yb + h)) + '" width="' + r2(w) + '" height="' + r2(h) + '" fill="' + (o.fill || 'none') + '" stroke="' + (o.stroke || 'none') + '" stroke-width="' + (o.sw || 1.6) + '" rx="' + (o.rx || 0) + '" vector-effect="non-scaling-stroke"' + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + '/>';
  };
  const txt = (x, y, str, size, o) => {
    o = o || {};
    return '<text x="' + r2(x) + '" y="' + r2(y) + '" font-size="' + size + '" font-family="\'Segoe UI\', Arial, sans-serif" fill="' + (o.fill || '#111827') + '" font-weight="' + (o.weight || 400) + '" text-anchor="' + (o.anchor || 'start') + '"' +
      (o.rot ? ' transform="rotate(' + o.rot + ' ' + r2(x) + ' ' + r2(y) + ')"' : '') + (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + '>' + esc(str) + '</text>';
  };
  const tick = (x, y, col) => line(x - 14, y + 20, x + 14, y - 20, col || '#2563eb', 2.2);
  const arrow = (x, y, dir, col) => {
    const d = dir === 'left' ? 1 : -1;
    return '<polygon points="' + r2(x) + ',' + r2(y) + ' ' + r2(x + d * 34) + ',' + r2(y - 13) + ' ' + r2(x + d * 34) + ',' + r2(y + 13) + '" fill="' + (col || '#2563eb') + '"/>';
  };

  // Tło + obszar ściany
  push('<rect x="0" y="0" width="' + r2(vbW) + '" height="' + r2(vbH) + '" fill="#ffffff"/>');
  const wallEnd = Math.max(spanDraw, lay.wallLength || 0, lay.totalRun || 0);
  push(mrect(0, wallEnd, 0, roomH, { fill: '#f5f6f8', stroke: '#d1d5db', sw: 1.2 }));
  if (lay.wallLength > 0 && lay.totalRun > lay.wallLength + 0.5) {
    push(mrect(lay.wallLength, lay.totalRun, 0, roomH, { fill: '#fee2e2', stroke: 'none', opacity: 0.75 }));
  }
  // linie pomocnicze poziomów
  [PLINTH_H, TOP_BOTTOM, TOP_TOP, WALL_BASE_Y].forEach((yy) => {
    if (yy < roomH) push(mline(0, yy, wallEnd, yy, '#dbe2ea', 1, '6 6'));
  });
  // podłoga i sufit
  push(mline(0, 0, wallEnd, 0, '#111827', 2.6));
  push(mline(0, roomH, wallEnd, roomH, '#4b5563', 1.8));
  push(mline(0, 0, 0, roomH, '#9ca3af', 1.2));
  push(mline(wallEnd, 0, wallEnd, roomH, '#9ca3af', 1.2));
  if (lay.wallLength > 0 && Math.abs(lay.wallLength - wallEnd) > 1) {
    push(mline(lay.wallLength, 0, lay.wallLength, roomH, '#94a3b8', 1.4, '8 6'));
    push(txt(X(lay.wallLength) - 12, Y(roomH) + 54, T('kt.wallLimit') + ' ' + fmt(lay.wallLength), 46, { anchor: 'end', fill: '#64748b' }));
  }

  const selId = selectedId;

  // ── Elementy dolne ──
  lay.baseItems.forEach((b) => {
    const tp = b.type;
    if (b.counterOnly) return; // blat rysowany zbiorczo
    const x0 = b.x0, x1 = b.x1, w = b.width;
    const yB = b.bodyBottom, yT = b.bodyTop;
    const cx = (x0 + x1) / 2;
    const g = [];
    g.push('<g class="kt-item" data-kt-id="' + esc(b.item.id) + '" data-type="' + tp.key + '" data-num="K' + b.num + '" data-width="' + fmt(w) + '" data-height="' + fmt(b.height) + '" data-zone="lower">');
    g.push('<title>' + esc('K' + b.num + ' ' + T(tp.labelKey) + ' ' + fmt(w) + '×' + fmt(b.height) + '×' + fmt(b.depth) + ' mm') + '</title>');
    if (!b.tall && tp.key !== 'dishwasher') {
      g.push(mrect(x0, x1, 0, PLINTH_H, { fill: '#4b5563', stroke: 'none' }));
    }
    g.push(mrect(x0, x1, yB, yT, { fill: '#ffffff', stroke: '#111827', sw: 2 }));
    const fL = (xa, ya, xb, yb, o) => { o = o || {}; g.push(mline(xa, ya, xb, yb, o.stroke || '#374151', o.w || 1.3, o.dash)); };
    const barV = (hx, hy, bw, bh) => '<rect x="' + r2(X(hx - bw / 2)) + '" y="' + r2(Y(hy + bh / 2)) + '" width="' + r2(bw) + '" height="' + r2(bh) + '" rx="' + r2(bw / 2) + '" fill="#1f2937"/>';
    const barH = (hx, hy, bw, bh) => '<rect x="' + r2(X(hx - bw / 2)) + '" y="' + r2(Y(hy + bh / 2)) + '" width="' + r2(bw) + '" height="' + r2(bh) + '" rx="' + r2(bh / 2) + '" fill="#1f2937"/>';
    const hgt = yT - yB;
    if (tp.front === 'doors' || tp.front === 'sink' || tp.front === 'corner') {
      const nd = tp.front === 'corner' ? 2 : (itemDoors(b.item, tp) || 2);
      if (nd === 1) {
        g.push(barV(x1 - 62, yB + hgt * 0.55, 12, 90));
      } else {
        fL(cx, yB + 3, cx, yT - 3, { w: 1.6 });
        g.push(barV(cx - 28, yB + hgt * 0.55, 12, 90));
        g.push(barV(cx + 28, yB + hgt * 0.55, 12, 90));
      }
      if (tp.front === 'corner') {
        fL(x0 + 10, yB + 10, x1 - 10, yT - 10, { stroke: '#9ca3af', dash: '8 6' });
        fL(x1 - 10, yB + 10, x0 + 10, yT - 10, { stroke: '#9ca3af', dash: '8 6' });
      }
    } else if (tp.front === 'drawers') {
      const n = Math.max(1, Math.round((tp.params && tp.params.drawers) || 4));
      for (let i = 1; i < n; i++) fL(x0 + 2, yB + (hgt * i) / n, x1 - 2, yB + (hgt * i) / n, { w: 1.4 });
      for (let i = 0; i < n; i++) {
        const topY = yB + hgt - (hgt * i) / n;
        g.push(barH(cx, topY - 42, Math.min(210, w * 0.36), 13));
      }
    } else if (tp.front === 'pullout') {
      g.push(barV(cx, yT - 120, 14, 130));
      fL(x0 + 2, yB + 12, x1 - 2, yB + 12, { stroke: '#6b7280', w: 1.1 });
    } else if (tp.front === 'oven') {
      fL(x0 + 2, yB + 118, x1 - 2, yB + 118, { w: 1.4 });
      g.push(barH(cx, yB + 118 - 32, Math.min(230, w * 0.45), 14));
      const ox0 = x0 + 26, ox1 = x1 - 26, oy0 = yB + 132, oy1 = yT - 14;
      g.push(mrect(ox0, ox1, oy0, oy1, { fill: '#f8fafc', stroke: '#374151', sw: 1.8 }));
      g.push(mrect(ox0 + 8, ox1 - 8, oy1 - 82, oy1 - 8, { fill: '#e5e7eb', stroke: '#6b7280', sw: 1.2 }));
      g.push(mrect(ox0 + 12, ox1 - 12, oy0 + 26, oy1 - 100, { fill: '#eef2f7', stroke: '#9ca3af', sw: 1.2 }));
      g.push(barH(cx, oy1 - 108, Math.min(300, w * 0.6), 14));
      const btn = (bx) => '<circle cx="' + r2(X(bx)) + '" cy="' + r2(Y(oy1 - 44)) + '" r="8" fill="#6b7280"/>';
      g.push(btn(ox0 + 46)); g.push(btn(ox0 + 78));
    } else if (tp.front === 'dishwasher') {
      const stripH = 68;
      g.push(mrect(x0 + 4, x1 - 4, yT - stripH, yT - 4, { fill: '#e5e7eb', stroke: '#374151', sw: 1.4 }));
      g.push(mrect(x0 + 30, x0 + 120, yT - stripH + 20, yT - stripH + 46, { fill: '#111827', stroke: 'none', rx: 4 }));
      const kx = x1 - 96, ky = yT - stripH + 34;
      g.push('<circle cx="' + r2(X(kx)) + '" cy="' + r2(Y(ky)) + '" r="10" fill="#4b5563"/>');
      g.push('<circle cx="' + r2(X(kx + 34)) + '" cy="' + r2(Y(ky)) + '" r="10" fill="#4b5563"/>');
      g.push(barH(cx, yT - 118, Math.min(280, w * 0.52), 15));
      fL(x0 + 6, yB + 24, x1 - 6, yB + 24, { stroke: '#6b7280', w: 1.2 });
    } else if (tp.front === 'tall') {
      const ndT = itemDoors(b.item, tp) || 2;
      if (ndT === 1) {
        g.push(barV(x1 - 62, yB + hgt * 0.52, 12, 100));
      } else {
        fL(cx, yB + 4, cx, yT - 4, { w: 1.6 });
        g.push(barV(cx - 28, yB + hgt * 0.52, 12, 100));
        g.push(barV(cx + 28, yB + hgt * 0.52, 12, 100));
      }
      fL(x0 + 3, yB + 300, x1 - 3, yB + 300, { stroke: '#9ca3af', w: 1.1, dash: '10 8' });
      g.push(barH(cx, yB + 330, Math.min(220, w * 0.4), 13));
    } else if (tp.front === 'fridge') {
      // Lodówka do zabudowy: dwa fronty (chłodziarka ~64% / zamrażarka), szczelina i uchwyty poziome
      const splitY = yB + hgt * 0.64;
      fL(x0 + 3, splitY, x1 - 3, splitY, { w: 1.8 });
      g.push(barH(cx, splitY - 70, Math.min(240, w * 0.46), 14));
      g.push(barH(cx, splitY + 70, Math.min(240, w * 0.46), 14));
      // górny front (nad zamrażarką) — delikatna linia podziału, jak w obudowie
      const topZone = Math.min(240, Math.max(0, hgt - 1870));
      if (topZone > 40) fL(x0 + 3, yT - topZone, x1 - 3, yT - topZone, { w: 1.2, dash: '10 6' });
    }
    // etykieta: numer, wymiary, typ
    const shortName = T(tp.shortKey || tp.labelKey);
    const bodyH = yT - yB;
    const fsN = w >= 420 ? 60 : (w >= 260 ? 48 : 38);
    const fsD = w >= 420 ? 44 : 34;
    let fsT = 38;
    const estW = shortName.length * 0.56 * fsT;
    if (estW > w - 28) fsT = Math.max(20, Math.floor((w - 28) / (0.56 * Math.max(1, shortName.length))));
    const cxSvg = X(cx);
    if (bodyH >= 250) {
      let by = Y(yT) + 22 + fsN;
      g.push(txt(cxSvg, by, 'K' + b.num, fsN, { anchor: 'middle', weight: 700 }));
      by += fsD + 10;
      g.push(txt(cxSvg, by, fmt(w) + '×' + fmt(b.height), fsD, { anchor: 'middle', fill: '#374151', weight: 600 }));
      by += fsT + 10;
      g.push(txt(cxSvg, by, shortName, fsT, { anchor: 'middle', fill: '#6b7280' }));
    } else if (bodyH >= 120) {
      const by = Y(yT) + 18 + fsN * 0.8;
      g.push(txt(cxSvg, by, 'K' + b.num, fsN, { anchor: 'middle', weight: 700 }));
    }
    if (selId && b.item.id === selId) g.push(mrect(x0, x1, yB, yT, { fill: 'none', stroke: '#e0a33b', sw: 4.2 }));
    g.push('</g>');
    push(g.join(''));
  });

  // ── Elementy górne (przycinane skosem) ──
  lay.wallItems.forEach((w) => {
    if (w.effH < 1) return;
    const tp = w.type;
    const x0 = w.x0, x1 = w.x1, wd = w.width;
    const yB = WALL_BASE_Y;
    const cx = (x0 + x1) / 2;
    const h0 = Math.max(0, w.h0), h1 = Math.max(0, w.h1);
    const yT0 = yB + h0, yT1 = yB + h1;
    const effH = w.effH;
    const g = [];
    g.push('<g class="kt-item" data-kt-id="' + esc(w.item.id) + '" data-type="' + tp.key + '" data-num="K' + w.num + '" data-width="' + fmt(wd) + '" data-height="' + fmt(effH) + '" data-nominal="' + fmt(w.height) + '" data-zone="upper">');
    g.push('<title>' + esc('K' + w.num + ' ' + T(tp.labelKey) + ' ' + fmt(wd) + '×' + fmt(w.height) + (w.clipped ? ' → ' + fmt(effH) : '') + '×' + fmt(w.depth) + ' mm') + '</title>');
    if (Math.abs(yT0 - yT1) > 0.5) g.push(poly([[x0, yB], [x1, yB], [x1, yT1], [x0, yT0]], { fill: '#ffffff', stroke: '#111827', sw: 2 }));
    else g.push(mrect(x0, x1, yB, yB + effH, { fill: '#ffffff', stroke: '#111827', sw: 2 }));
    const fL = (xa, ya, xb, yb, o) => { o = o || {}; g.push(mline(xa, ya, xb, yb, o.stroke || '#374151', o.w || 1.3, o.dash)); };
    const barV = (hx, hy, bw, bh) => '<rect x="' + r2(X(hx - bw / 2)) + '" y="' + r2(Y(hy + bh / 2)) + '" width="' + r2(bw) + '" height="' + r2(bh) + '" rx="' + r2(bw / 2) + '" fill="#1f2937"/>';
    const barH = (hx, hy, bw, bh) => '<rect x="' + r2(X(hx - bw / 2)) + '" y="' + r2(Y(hy + bh / 2)) + '" width="' + r2(bw) + '" height="' + r2(bh) + '" rx="' + r2(bh / 2) + '" fill="#1f2937"/>';
    const yTopMin = yB + effH;
    if (tp.front === 'doors' || tp.front === 'hood') {
      const topEff = Math.max(yB + 40, yTopMin - 4);
      const ndW = itemDoors(w.item, tp) || 2;
      if (ndW === 1) {
        if (effH > 200) g.push(barV(x1 - 56, yB + effH * 0.5, 11, 78));
      } else {
        fL(cx, yB + 3, cx, topEff, { w: 1.6 });
        if (effH > 200) { g.push(barV(cx - 26, yB + effH * 0.5, 11, 78)); g.push(barV(cx + 26, yB + effH * 0.5, 11, 78)); }
      }
      if (tp.front === 'hood') {
        g.push(mrect(x0 + Math.min(80, wd * 0.14), x1 - Math.min(80, wd * 0.14), yB - 88, yB, { fill: '#cbd5e1', stroke: '#374151', sw: 1.6 }));
        g.push(mline(x0 + Math.min(80, wd * 0.14) + 20, yB - 44, x1 - Math.min(80, wd * 0.14) - 20, yB - 44, '#64748b', 1.2, '7 5'));
      }
    } else if (tp.front === 'drawers') {
      const n = Math.max(1, Math.round((tp.params && tp.params.drawers) || 2));
      for (let i = 1; i < n; i++) fL(x0 + 2, yB + (effH * i) / n, x1 - 2, yB + (effH * i) / n, { w: 1.4 });
      for (let i = 0; i < n; i++) {
        const topY = yB + effH - (effH * i) / n;
        g.push(barH(cx, topY - 36, Math.min(200, wd * 0.34), 12));
      }
    }
    const shortName = T(tp.shortKey || tp.labelKey);
    const fsN = wd >= 420 ? 54 : (wd >= 260 ? 44 : 36);
    const fsD = wd >= 420 ? 40 : 32;
    let fsT = 34;
    if (shortName.length * 0.56 * fsT > wd - 24) fsT = Math.max(18, Math.floor((wd - 24) / (0.56 * Math.max(1, shortName.length))));
    const cxSvg = X(cx);
    let by = Y(yTopMin) + 18 + fsN;
    if (effH >= 230) {
      g.push(txt(cxSvg, by, 'K' + w.num, fsN, { anchor: 'middle', weight: 700 }));
      by += fsD + 8;
      g.push(txt(cxSvg, by, fmt(wd) + '×' + fmt(effH), fsD, { anchor: 'middle', fill: '#374151', weight: 600 }));
      by += fsT + 8;
      g.push(txt(cxSvg, by, shortName, fsT, { anchor: 'middle', fill: '#6b7280' }));
    } else if (effH >= 110) {
      g.push(txt(cxSvg, by, 'K' + w.num, fsN, { anchor: 'middle', weight: 700 }));
    }
    if (selId && w.item.id === selId) g.push(poly([[x0, yB], [x1, yB], [x1, yT1], [x0, yT0]], { fill: 'none', stroke: '#e0a33b', sw: 4.2 }));
    g.push('</g>');
    push(g.join(''));
  });

  // ── Blat (ciągły po przebiegach) ──
  lay.counterRuns.forEach((cr) => {
    push(mrect(cr.x0, cr.x1, TOP_BOTTOM, TOP_TOP, { fill: '#e7c79a', stroke: '#111827', sw: 1.8 }));
    const cuts = counterCutoutsFor(lay.baseItems, cr);
    cuts.forEach((c) => {
      const xa = cr.x0 + c.x - c.w / 2, xb = cr.x0 + c.x + c.w / 2;
      push('<g class="kt-cut" data-cut="' + c.type + '" data-x="' + r2(c.x) + '">');
      push(mrect(xa, xb, TOP_BOTTOM, TOP_TOP, { fill: c.type === 'sink' ? '#cfe3f5' : '#f5d6cf', stroke: '#1d4ed8', sw: 1.7, dash: '10 6' }));
      push(txt(X((xa + xb) / 2), Y(TOP_TOP) - 14, c.type === 'sink' ? T('kt.cutSink') : T('kt.cutHob'), 34, { anchor: 'middle', fill: '#1d4ed8', weight: 700 }));
      push('</g>');
    });
  });

  // ── Zlewy: bateria nad blatem ──
  lay.baseItems.forEach((b) => {
    if (b.type.front !== 'sink' || b.item.sinkDecor === false) return;
    const cx = (b.x0 + b.x1) / 2;
    push(mline(cx, TOP_TOP, cx, TOP_TOP + 150, '#374151', 2.4));
    push(mline(cx, TOP_TOP + 150, cx + 110, TOP_TOP + 150, '#374151', 2.4));
    push(mline(cx + 110, TOP_TOP + 150, cx + 110, TOP_TOP + 108, '#374151', 2.4));
    push(mrect(cx - Math.min(210, b.width * 0.3), cx + Math.min(210, b.width * 0.3), TOP_TOP - 4, TOP_TOP + 8, { fill: '#d1d5db', stroke: '#6b7280', sw: 1.1, rx: 3 }));
  });

  // ── Linia skosu ──
  if (lay.slopeOn) {
    const s0 = Math.min(spanDraw, lay.slopeStart || 0);
    const s1 = Math.min(spanDraw, lay.slopeEnd != null ? lay.slopeEnd : spanDraw);
    if (s0 > 0.5) push(mline(0, lay.slopeAt(0), s0, lay.slopeAt(s0), '#b45309', 2, '6 6'));
    if (s1 < spanDraw - 0.5) push(mline(s1, lay.slopeAt(s1), spanDraw, lay.slopeAt(spanDraw), '#b45309', 2, '6 6'));
    const yL = lay.slopeAt(s0), yR = lay.slopeAt(s1);
    push(mline(s0, yL, s1, yR, '#b45309', 2.6, '14 9'));
    const lx = (s0 + s1) / 2;
    const partial = (lay.slopeStart || 0) > 0.5 || (lay.slopeEnd != null && lay.slopeEnd < spanDraw - 0.5);
    push(txt(X(lx), Y((yL + yR) / 2) - 26, T('kt.dim.slope') + ': ' + fmt(lay.slopeLow) + '–' + fmt(lay.slopeHigh) + ' mm' + (partial ? ' (' + fmt(s0) + '–' + fmt(s1) + ')' : ''), 48, { anchor: 'middle', fill: '#b45309', weight: 700 }));
  }

  // ── Łańcuchy wymiarów poziome ──
  const chain = (ySvg, segs, rowKey) => {
    if (!segs.length) return;
    const xA = X(segs[0].x0), xB = X(segs[segs.length - 1].x1);
    push(line(xA, ySvg, xB, ySvg, '#2563eb', 1.7));
    const seenExt = new Set();
    segs.forEach((sg, i) => {
      const sx0 = X(sg.x0), sx1 = X(sg.x1);
      if (i === 0) { push(tick(sx0, ySvg)); }
      push(tick(sx1, ySvg));
      [sx0, sx1].forEach((sx) => {
        const key = Math.round(sx);
        if (seenExt.has(key)) return; seenExt.add(key);
        push(line(sx, TOP + 6, sx, ySvg - 22, '#94a3b8', 1, '5 5'));
      });
      const segW = sg.x1 - sg.x0;
      const label = sg.label != null ? sg.label : fmt(segW);
      if (segW < 170) {
        push(txt((sx0 + sx1) / 2, ySvg - 12, label, 42, { anchor: 'start', fill: '#1d4ed8', weight: 600, rot: -90 }));
      } else {
        const fs = Math.min(58, Math.max(34, Math.round(segW * 0.42)));
        push(txt((sx0 + sx1) / 2, ySvg - 16, label, fs, { anchor: 'middle', fill: '#1d4ed8', weight: 600 }));
      }
    });
    if (rowKey) push(txt(L - 220, ySvg + 18, T(rowKey), 46, { anchor: 'end', fill: '#6b7280', weight: 600 }));
  };
  const overallY = 210;
  if (lay.totalRun > 0) {
    push(line(X(0), overallY, X(lay.totalRun), overallY, '#1d4ed8', 2));
    push(tick(X(0), overallY)); push(tick(X(lay.totalRun), overallY));
    push(arrow(X(0), overallY, 'left'));
    push(arrow(X(lay.totalRun), overallY, 'right'));
    push(line(X(0), TOP + 6, X(0), overallY - 22, '#94a3b8', 1, '5 5'));
    push(line(X(lay.totalRun), TOP + 6, X(lay.totalRun), overallY - 22, '#94a3b8', 1, '5 5'));
    push(txt(X(lay.totalRun / 2), overallY - 20, T('kt.dim.total') + ': ' + fmt(lay.totalRun) + ' mm', 62, { anchor: 'middle', fill: '#1d4ed8', weight: 700 }));
  }
  if (lay.baseItems.some((b) => !b.counterOnly)) {
    chain(365, lay.baseItems.filter((b) => !b.counterOnly).map((b) => ({ x0: b.x0, x1: b.x1 })), 'kt.lower');
  }
  if (lay.wallItems.length) {
    chain(520, lay.wallItems.map((w) => ({ x0: w.x0, x1: w.x1 })), 'kt.upper');
  }

  // ── Łańcuch pionowy po lewej ──
  const bands = [];
  const normalBase = lay.baseItems.filter((b) => !b.tall && !b.counterOnly);
  const hasBase = normalBase.length > 0;
  const hasCounter = lay.counterRuns.length > 0;
  const hasWall = lay.wallItems.length > 0;
  const maxBaseBodyTop = hasBase ? Math.max.apply(null, normalBase.map((b) => b.bodyTop)) : 0;
  if (!lay.baseItems.length && !hasWall) {
    bands.push({ y0: 0, y1: PLINTH_H, key: 'kt.dim.plinth' });
    bands.push({ y0: PLINTH_H, y1: PLINTH_H + BASE_MAX_H, key: 'kt.dim.body' });
    bands.push({ y0: PLINTH_H + BASE_MAX_H, y1: TOP_TOP, key: 'kt.dim.top', value: TOP_THICK });
    bands.push({ y0: TOP_TOP, y1: WALL_BASE_Y, key: 'kt.dim.gap' });
    const refTop = Math.min(roomH, WALL_BASE_Y + 700);
    if (refTop > WALL_BASE_Y) bands.push({ y0: WALL_BASE_Y, y1: refTop, key: 'kt.dim.wall' });
    if (refTop < roomH) bands.push({ y0: refTop, y1: roomH, key: 'kt.dim.toCeil' });
  } else {
    if (hasBase) {
      bands.push({ y0: 0, y1: PLINTH_H, key: 'kt.dim.plinth' });
      if (maxBaseBodyTop > PLINTH_H) bands.push({ y0: PLINTH_H, y1: maxBaseBodyTop, key: 'kt.dim.body' });
    }
    const baseTop = hasBase ? Math.min(maxBaseBodyTop, TOP_TOP) : (hasCounter ? TOP_BOTTOM : 0);
    if (hasCounter) bands.push({ y0: baseTop, y1: TOP_TOP, key: 'kt.dim.top', value: TOP_THICK });
    const topLevel = hasCounter ? TOP_TOP : (hasBase ? maxBaseBodyTop : 0);
    if (hasWall) {
      if (topLevel < WALL_BASE_Y) bands.push({ y0: topLevel, y1: WALL_BASE_Y, key: 'kt.dim.gap' });
      const wTop = Math.min(roomH, WALL_BASE_Y + lay.maxWallEffH);
      if (wTop > WALL_BASE_Y + 0.5) bands.push({ y0: WALL_BASE_Y, y1: wTop, key: 'kt.dim.wall' });
      if (wTop < roomH - 0.5) bands.push({ y0: wTop, y1: roomH, key: 'kt.dim.toCeil' });
    } else {
      if (topLevel < roomH - 0.5) bands.push({ y0: topLevel, y1: roomH, key: 'kt.dim.toCeil' });
    }
    if (!bands.length && lay.baseItems.length) {
      bands.push({ y0: 0, y1: Math.min(roomH, Math.max.apply(null, lay.baseItems.map((b) => b.bodyTop))), key: 'kt.dim.body' });
    }
  }
  const xLine = X(0) - 215;
  if (bands.length) {
    push(line(xLine, Y(0), xLine, Y(roomH), '#2563eb', 1.7));
    const bounds = new Set();
    bands.forEach((b) => { bounds.add(Math.round(b.y0)); bounds.add(Math.round(b.y1)); });
    bounds.forEach((yy) => {
      const ySvg = Y(yy);
      push(line(xLine - 13, ySvg + 14, xLine + 13, ySvg - 14, '#1d4ed8', 2));
    });
    const labels = bands.map((b) => ({
      text: T(b.key) + ' ' + fmt(b.value != null ? b.value : (b.y1 - b.y0)),
      targetY: (Y(b.y0) + Y(b.y1)) / 2
    }));
    labels.sort((a, b) => a.targetY - b.targetY);
    const minGap = 72;
    let prev = -1e9;
    labels.forEach((l) => { l.y = Math.max(l.targetY, prev + minGap); prev = l.y; });
    const maxAllowed = Y(0) + 36;
    for (let i = labels.length - 1; i >= 0; i--) {
      const lim = (i === labels.length - 1) ? maxAllowed : (labels[i + 1].y - minGap);
      if (labels[i].y > lim) labels[i].y = lim;
    }
    labels.forEach((l) => {
      push(line(xLine - 8, l.targetY, 430, l.y, '#93c5fd', 1.2));
      push('<circle cx="' + r2(xLine) + '" cy="' + r2(l.targetY) + '" r="5" fill="#2563eb"/>');
      push(txt(18, l.y + 16, l.text, 46, { fill: '#1f2937', weight: 600 }));
    });
  }

  // ── Nagłówek rysunku ──
  push(txt(X(0), 96, T('kt.elevTitle'), 82, { weight: 700, fill: '#111827' }));
  const wallName = T('room.wall.' + run.wall);
  push(txt(X(wallEnd), 96, wallName + ' • ' + fmt(lay.totalRun) + ' mm' + (lay.overLimit ? ' • !' : ''), 56, { anchor: 'end', fill: lay.overLimit ? '#b91c1c' : '#374151', weight: 600 }));
  push(txt(X(0), 164, T('kt.subtitle'), 42, { fill: '#6b7280' }));

  if (!lay.baseItems.length && !lay.wallItems.length) {
    push(txt(X(spanDraw / 2), Y(roomH * 0.55), T('kt.empty'), 74, { anchor: 'middle', fill: '#6b7280' }));
    push(txt(X(spanDraw / 2), Y(roomH * 0.55) + 84, T('kt.emptyHint'), 48, { anchor: 'middle', fill: '#9ca3af' }));
  }

  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r2(vbW) + ' ' + r2(vbH) + '" width="1800" height="' + Math.round(1800 * vbH / vbW) + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(T('kt.elevTitle')) + '">' +
    '<style>.kt-item{cursor:pointer}.kt-item:hover{filter:brightness(.97)}</style>' + P.join('') + '</svg>';
}

// ───────────────────────── Eksport SVG / PNG ─────────────────────────

export function exportSVGString() { return buildElevationSVG(computeLayout(ensureKitchenRun())); }

function svgDataURL(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }

export async function elevationPNGDataURL(targetW) {
  const svg = exportSVGString();
  const m = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  const vbW = m ? parseFloat(m[1]) : 1800;
  const vbH = m ? parseFloat(m[2]) : 1200;
  const Wd = targetW || 2200;
  const Hd = Math.max(200, Math.round(Wd * vbH / vbW));
  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('svg load'));
    img.src = svgDataURL(svg);
  });
  const cv = document.createElement('canvas');
  cv.width = Wd; cv.height = Hd;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, Wd, Hd);
  ctx.drawImage(img, 0, 0, Wd, Hd);
  return cv.toDataURL('image/png');
}

function safeBaseName() {
  const raw = ((store.state && store.state.name) || 'projekt').replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_');
  return (raw || 'projekt') + '_kuchnia_elewacja';
}
export function downloadElevationSVG() {
  const svg = exportSVGString();
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = safeBaseName() + '.svg';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export async function downloadElevationPNG() {
  const url = await elevationPNGDataURL(2200);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeBaseName() + '.png';
  document.body.appendChild(a); a.click(); a.remove();
}

// ───────────────────────── Generowanie do projektu 3D ─────────────────────────

function wallGeom(wall, W, D) {
  const t = WALL_T;
  if (wall === 'front') return { ox: W / 2 - t, oz: D / 2 - t, ux: -1, uz: 0, nx: 0, nz: -1, ry: 180 };
  if (wall === 'left') return { ox: -W / 2 + t, oz: -D / 2 + t, ux: 0, uz: 1, nx: 1, nz: 0, ry: -90 };
  if (wall === 'right') return { ox: W / 2 - t, oz: D / 2 - t, ux: 0, uz: -1, nx: -1, nz: 0, ry: 90 };
  return { ox: -W / 2 + t, oz: -D / 2 + t, ux: 1, uz: 0, nx: 0, nz: 1, ry: 0 };
}

function buildParamsFor(tp, dims, run, item) {
  const tpl = tp.kind ? templates.getTemplate(tp.kind) : null;
  const base = Object.assign({}, tpl ? tpl.defaults : {}, tp.params || {});
  base.materialId = run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id) || null;
  base.width = dims.w;
  base.height = dims.h;
  base.depth = dims.d;
  if (tp.kind === 'szafka-narozna') {
    base.armA = dims.w;
    base.armB = dims.d;
  }
  if (tp.key === 'tall') {
    base.legs = 0;
    base.drawers = 0; base.shelfCount = tallShelfCount(dims.h);
  }
  if (item) {
    if (item.doors != null && item.doors !== '') base.doors = Math.max(0, Math.min(2, Math.round(Number(item.doors))));
    if (item.shelfCount != null && item.shelfCount !== '') base.shelfCount = Math.max(0, Math.round(Number(item.shelfCount)));
    if (item.drawers != null && item.drawers !== '') base.drawers = Math.max(0, Math.round(Number(item.drawers)));
    if (item.drawersBottom != null) base.drawersBottom = !!item.drawersBottom;
    if (item.doorOpenDir === 'left' || item.doorOpenDir === 'right') base.doorOpenDir = item.doorOpenDir;
    if (tp.key === 'hood' || tp.kind === 'szafka-pod-okap') base.hood = item.hood !== false;
  }
  return base;
}

function decorElementFor(decId, over) {
  const dec = decorations.decorationById(decId);
  if (!dec) return null;
  const matId = (over && over.materialId) || (store.state.materials && store.state.materials[0] && store.state.materials[0].id) || null;
  const el = {
    id: store.newId(), type: dec.proc ? 'appliance' : 'model', name: T(dec.labelKey),
    materialId: matId, width: (over && over.width) || dec.width || 600, height: (over && over.height) || dec.height || 200,
    depth: (over && over.depth) || dec.depth || 500, grain: 0, kitchenRun: true,
    transform: { x: 0, y: 0, z: (over && over.z) || 0, rx: 0, ry: 0, rz: 0 }
  };
  if (over && over.noCollide) el.noCollide = true;
  if (dec.proc) el.appliance = dec.proc;
  else { el.model = dec.model; el.flat = !!dec.flat; if (dec.rot) el.rot = Object.assign({}, dec.rot); }
  return el;
}

export function insertKitchenIntoProject(opts) {
  opts = opts || {};
  if (opts.run) setKitchenRun(opts.run);
  const run = ensureKitchenRun();
  if (!run) return { groups: 0, elements: 0 };
  const lay = computeLayout(run);
  if (!store.state) return { groups: 0, elements: 0 };
  if (opts.pushUndo !== false) store.pushUndo('Wstawienie kuchni');
  const oldGids = new Set((store.state.groups || []).filter((g) => g && g.kitchenRun).map((g) => g.id));
  if (oldGids.size) {
    const removedIds = (store.state.elements || []).filter((e) => e.groupId && oldGids.has(e.groupId)).map((e) => e.id);
    const removedSet = new Set(removedIds);
    store.state.elements = (store.state.elements || []).filter((e) => !(e.groupId && oldGids.has(e.groupId)));
    store.state.groups = (store.state.groups || []).filter((g) => !oldGids.has(g.id));
    store.state.elements = store.state.elements.filter((e) => {
      if (e.type !== 'confirmat' && e.type !== 'eccentric' && e.type !== 'through') return true;
      if (!e.panelIds || !e.panelIds.length) return true;
      return !e.panelIds.some((pid) => removedSet.has(pid));
    });
  }
  const room = store.room || {};
  const W = Number(room.width) || 3000;
  const D = Number(room.depth) || 4000;
  const gw = wallGeom(run.wall, W, D);
  const off = Number(run.offset) || 0;
  const at = (s, depth) => ({
    x: gw.ox + gw.ux * (off + s) + gw.nx * (depth / 2),
    z: gw.oz + gw.uz * (off + s) + gw.nz * (depth / 2)
  });
  let newGroups = 0;
  let newElements = 0;

  const addGroup = (els, meta, name) => {
    const gid = store.newId('g');
    const axis = meta.axis;
    templates.rotateElements(els, gw.ry);
    els.forEach((e) => {
      e.groupId = gid;
      e.transform = e.transform || { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
      e.transform.x = (e.transform.x || 0) + axis.x;
      e.transform.z = (e.transform.z || 0) + axis.z;
      e.transform.y = (e.transform.y || 0) + (meta.baseY || 0);
    });
    store.state.elements = (store.state.elements || []).concat(els);
    const grp = { id: gid, name: name, memberIds: els.map((e) => e.id), kitchenRun: true };
    if (meta.itemId) grp.kitchenItemId = meta.itemId;
    if (meta.part) grp.kitchenPart = meta.part;
    if (meta.kind) grp.kitchenKind = meta.kind;
    if (meta.assembly) grp.assembly = meta.assembly;
    store.state.groups.push(grp);
    newGroups++; newElements += els.length;
    return gid;
  };

  const allItems = lay.baseItems.concat(lay.wallItems).sort((a, b) => a.num - b.num);
  allItems.forEach((it) => {
    const tp = it.type;
    if (tp.counterOnly) return;
    const isUpper = tp.zone === 'wall';
    let h = it.height;
    if (isUpper) {
      h = Math.max(50, Math.round(it.effH));
      if (it.effH < 1) return;
    }
    const dims = { w: it.width, h, d: it.depth };
    const sCenter = (it.x0 + it.x1) / 2;
    const baseY = isUpper ? WALL_BASE_Y : 0;
    if (tp.key === 'dishwasher') {
      const axis = at(sCenter, dims.d);
      const el = {
        id: store.newId(), type: 'appliance', appliance: 'dishwasher', name: T('dec.dishwasher'),
        materialId: run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id) || null,
        width: dims.w, height: dims.h, depth: dims.d, grain: 0,
        transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
      };
      addGroup([el], { axis, baseY: 0, itemId: it.item.id, kind: 'dishwasher' }, 'K' + it.num + ' · ' + T(tp.labelKey));
      return;
    }
    const params = buildParamsFor(tp, dims, run, it.item);
    const els = templates.generateFor(tp.kind, params);
    const axis = at(sCenter, dims.d);
    addGroup(els, {
      axis, baseY, itemId: it.item.id, kind: tp.kind,
      assembly: { kind: tp.kind, params, origin: { x: axis.x, y: baseY, z: axis.z }, rotation: gw.ry }
    }, 'K' + it.num + ' · ' + T(tp.labelKey));
    // AGD w zabudowie: piekarnik w szafce + płyta indukcyjna na blacie nad nią
    if (tp.key === 'oven' && it.item.agd !== false) {
      const legH = params.legsOn === false ? 0 : templates.kitchenLegHeight(params);
      const ovW = Math.min(595, Math.max(200, dims.w)), ovH = Math.min(595, Math.max(200, dims.h - 20));
      const ovEl = decorElementFor('piekarnik', { width: ovW, height: ovH, depth: 560, noCollide: true });
      if (ovEl) {
        ovEl.transform.y = legH + Math.max(0, (dims.h - ovH) / 2);
        ovEl.transform.z = dims.d / 2 + 16;
        addGroup([ovEl], { axis, baseY: 0, itemId: it.item.id, part: 'agd-oven', kind: 'piekarnik' }, 'K' + it.num + ' · ' + T('dec.piekarnik'));
      }
      const cr = lay.counterRuns.find((r) => sCenter >= r.x0 - 0.5 && sCenter <= r.x1 + 0.5);
      if (cr) {
        const hobW = Math.min(600, Math.max(400, dims.w - 20));
        const hobEl = decorElementFor('kuchenka-indukcyjna', { width: hobW, height: 40, depth: 520 });
        if (hobEl) {
          hobEl.transform.y = TOP_TOP;
          hobEl.transform.z = 5;
          const hobAxis = at(sCenter, TOP_DEPTH);
          addGroup([hobEl], { axis: hobAxis, baseY: 0, itemId: it.item.id, part: 'agd-hob', kind: 'kuchenka-indukcyjna' }, 'K' + it.num + ' · ' + T('dec.kuchenkaIndukcyjna'));
        }
      }
    }
    // Zlew wbudowany w blat nad szafką pod zlew
    if (tp.key === 'sink' && it.item.sinkDecor !== false) {
      const sinkW = Math.min(KITCHEN_SINK.width, Math.max(300, dims.w - 40));
      const sinkEl = decorElementFor('zlew', { width: sinkW, height: 200, depth: KITCHEN_SINK.depth });
      if (sinkEl) {
        // typ zlewu z kreatora + przesunięcie do przodu: bateria przed parapetem okna
        sinkEl.sinkType = normalizeSinkType(it.item.sinkType);
        if (sinkEl.sinkType === 'ceramic') sinkEl.sinkColor = normalizeSinkColor(it.item.sinkColor);
        if (sinkEl.sinkType === 'drainer') sinkEl.sinkDrainSide = normalizeSinkDrainSide(it.item.sinkDrainSide);
        sinkEl.transform.y = TOP_TOP;
        sinkEl.transform.z = KITCHEN_SINK.zOffset;
        const sinkAxis = at(sCenter, TOP_DEPTH);
        addGroup([sinkEl], { axis: sinkAxis, baseY: 0, itemId: it.item.id, part: 'agd-sink', kind: 'zlew' }, 'K' + it.num + ' · ' + T('dec.zlew'));
      }
    }
    // Lodówka do zabudowy: korpus obudowy (szafka wysoka 600×2100) już wygenerowany,
    // w niszy (dół 100 mm, wysokość 1780 mm) wstawiamy dekorację lodowka-do-zabudowy.
    if (tp.key === 'fridge') {
      const thk = Number(params.thickness) || 18;
      const nicheB = Math.max(0, Math.min(300, Number(params.nicheBottom != null ? params.nicheBottom : 100)));
      const nicheH = Math.max(1000, Math.min(dims.h - 2 * thk - nicheB - 80, Number(params.nicheHeight) || 1780));
      const frW = Math.max(300, Math.min(560, dims.w - 40));
      const frH = Math.max(1200, Math.min(1770, nicheH - 2));
      const frEl = decorElementFor('lodowka-do-zabudowy', { width: frW, height: frH, depth: dims.d, noCollide: true, materialId: run.material || run.bodyMaterial || null });
      if (frEl) {
        frEl.transform.y = nicheB;
        frEl.transform.z = 16; // przód lodówki ~16 mm przed frontem obudowy (jak piekarnik)
        addGroup([frEl], { axis, baseY: 0, itemId: it.item.id, part: 'agd-fridge', kind: 'lodowka-do-zabudowy' }, 'K' + it.num + ' · ' + T('dec.fridgebuilt'));
      }
    }
  });

  // Blaty
  lay.counterRuns.forEach((cr) => {
    const cw = cr.x1 - cr.x0;
    if (cw < 10) return;
    const sCenter = (cr.x0 + cr.x1) / 2;
    const tpl = templates.getTemplate('blat');
    const cuts = counterCutoutsFor(lay.baseItems, cr);
    // Na ścianach lewej/prawej lokalna oś X płyty biegnie przeciwnie do kierunku ciągu (rotateElements
    // obraca panel o gw.ry), więc wycięcia trzeba odbić względem środka blatu — inaczej otwór pod zlew
    // wypada po drugiej stronie blatu, a pod zlewem zostaje pełna płyta.
    const mirrorX = Math.abs(gw.ry) === 90;
    const cutouts = mirrorX ? cuts.map((c) => Object.assign({}, c, { x: Math.round((cw - c.x) * 10) / 10 })) : cuts;
    const params = Object.assign({}, tpl.defaults, {
      materialId: run.topMaterial || run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id),
      width: cw, height: TOP_CENTER_Y, depth: TOP_DEPTH, thickness: TOP_THICK,
      cutType: 'none', cutouts: cutouts
    });
    const els = templates.generateFor('blat', params);
    const axis = at(sCenter, TOP_DEPTH);
    addGroup(els, {
      axis, baseY: 0, part: 'countertop', kind: 'blat',
      assembly: { kind: 'blat', params, origin: { x: axis.x, y: 0, z: axis.z }, rotation: gw.ry }
    }, T('tpl.countertop') + ' ' + fmt(cw) + ' mm');
  });

  // Cokoły
  lay.plinthRuns.forEach((pr) => {
    const pw = pr.x1 - pr.x0;
    if (pw < 10) return;
    const sCenter = (pr.x0 + pr.x1) / 2;
    const tpl = templates.getTemplate('cokol');
    const params = Object.assign({}, tpl.defaults, {
      materialId: run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id),
      width: pw, height: PLINTH_H, depth: 560, thickness: 18, recess: 50
    });
    const els = templates.generateFor('cokol', params);
    const axis = at(sCenter, 560);
    addGroup(els, {
      axis, baseY: 0, part: 'plinth', kind: 'cokol',
      assembly: { kind: 'cokol', params, origin: { x: axis.x, y: 0, z: axis.z }, rotation: gw.ry }
    }, T('tpl.cokol') + ' ' + fmt(pw) + ' mm');
  });

  if (!opts.silent) {
    store.setSelectedId(null);
    store.setMultiSelect([]);
    if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange();
    try { if (scene && scene.frameRoom) scene.frameRoom(); } catch (e) {}
  }
  return { groups: newGroups, elements: newElements, totalRun: lay.totalRun };
}

// ───────────────────────── Interfejs edytora ─────────────────────────

let selectedId = null;
let mobileTab = 'draw';
let bound = false;

function tt(key, vars) {
  let s = T(key);
  Object.keys(vars || {}).forEach((k) => { s = s.split('{' + k + '}').join(String(vars[k])); });
  return s;
}

function fieldRow(label, id, val, min, max, step, unit) {
  return '<label class="kd-field"><span>' + esc(label) + (unit ? ' (' + esc(unit) + ')' : '') + '</span><input id="' + id + '" type="number" value="' + fmt(val) + '"' +
    (min != null ? ' min="' + min + '"' : '') + (max != null ? ' max="' + max + '"' : '') + ' step="' + (step || 10) + '"></label>';
}

function paletteHTML() {
  const block = (zone, key) => {
    const list = KITCHEN_TYPES.filter((t) => t.zone === zone);
    return '<div class="kt-pal-head">' + esc(T(key)) + '</div><div class="kd-palette">' + list.map((t) =>
      '<button type="button" class="kt-pal-btn" data-type="' + t.key + '" title="' + esc(T(t.labelKey)) + '"><span class="kt-pal-ico">' + t.icon + '</span><b>' + esc(T(t.labelKey)) + '</b></button>'
    ).join('') + '</div>';
  };
  return block('base', 'kt.palBase') + block('wall', 'kt.palWall');
}

function rowHTML(r, isFirst, isLast) {
  const sel = r.item.id === selectedId ? ' sel' : '';
  return '<div class="kt-row' + sel + '" data-id="' + esc(r.item.id) + '" data-zone="' + (r.type.zone === 'wall' ? 'wall' : 'base') + '" draggable="true">' +
    '<div class="kt-row-top"><span class="kt-drag" title="' + esc(T('kt.dragHint')) + '">⋮⋮</span><span class="kt-num">K' + r.num + '</span><span class="kt-name">' + esc(T(r.type.labelKey)) + '</span></div>' +
    '<div class="kt-row-ctrl">' +
    '<input class="kt-w" type="number" data-id="' + esc(r.item.id) + '" value="' + fmt(r.width) + '" min="100" max="2400" step="10" title="' + esc(T('kt.width')) + '"><span class="kt-unit">mm</span>' +
    '<button type="button" data-act="left" data-id="' + esc(r.item.id) + '" title="' + esc(T('kt.moveLeft')) + '"' + (isFirst ? ' disabled' : '') + '>◀</button>' +
    '<button type="button" data-act="right" data-id="' + esc(r.item.id) + '" title="' + esc(T('kt.moveRight')) + '"' + (isLast ? ' disabled' : '') + '>▶</button>' +
    '<button type="button" data-act="dup" data-id="' + esc(r.item.id) + '" title="' + esc(T('kt.duplicate')) + '">⧉</button>' +
    '<button type="button" data-act="del" data-id="' + esc(r.item.id) + '" title="' + esc(T('kt.delete')) + '" class="danger">✕</button>' +
    '</div></div>';
}

function listHTML(lay) {
  if (!lay.baseItems.length && !lay.wallItems.length) return '<div class="kd-empty">' + esc(T('kt.empty')) + '</div>';
  let s = '<div class="kt-drag-hint">' + esc(T('kt.dragHint')) + '</div>';
  if (lay.baseItems.length) {
    s += '<div class="kt-list-head">' + esc(T('kt.lower')) + '</div>';
    s += lay.baseItems.map((r, i) => rowHTML(r, i === 0, i === lay.baseItems.length - 1)).join('');
  }
  if (lay.wallItems.length) {
    s += '<div class="kt-list-head">' + esc(T('kt.upper')) + '</div>';
    s += lay.wallItems.map((r, i) => rowHTML(r, i === 0, i === lay.wallItems.length - 1)).join('');
  }
  return s;
}

function optionsHTML(list, selected) {
  return list.map((o) => '<option value="' + esc(o.value) + '"' + (o.value === selected ? ' selected' : '') + '>' + esc(o.label) + '</option>').join('');
}

function sideHTML(run, lay) {
  const mats = (store.state.materials || []).map((m) => ({ value: m.id, label: m.name }));
  const sel = selectedId ? lay.baseItems.concat(lay.wallItems).find((r) => r.item.id === selectedId) : null;
  let s = '';
  s += '<div class="kd-sec-title">' + esc(T('kt.selected')) + '</div>';
  if (!sel) {
    s += '<div class="kd-empty">' + esc(T('kt.noSel')) + '</div>';
  } else {
    const tp = sel.type;
    s += '<div class="kd-prop-head"><span class="kt-num">K' + sel.num + '</span> <b>' + esc(T(tp.labelKey)) + '</b></div>';
    s += '<div class="kd-fields">';
    s += fieldRow(T('kt.width'), 'kt-sel-w', sel.width, 100, 2400, 10, 'mm');
    const sg = suggestedHeights(run);
    if (!tp.counterOnly) {
      const maxH = tp.tall ? Math.max(900, lay.roomH) : (tp.key === 'dishwasher' ? 820 : (tp.zone === 'wall' ? Math.max(200, lay.roomH - WALL_BASE_Y) : BASE_MAX_H));
      s += fieldRow(T('kt.height'), 'kt-sel-h', sel.height, tp.tall ? 900 : (tp.key === 'dishwasher' ? 600 : (tp.zone === 'wall' ? 150 : 300)), maxH, 10, 'mm');
      s += fieldRow(T('kt.depth'), 'kt-sel-d', sel.depth, 150, 900, 10, 'mm');
      // Podpowiedź: sugerowana wysokość (nie wymusza zmiany — tylko podaje sensowny zakres)
      if (tp.tall) s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.tall', { min: sg.tall.min, max: sg.tall.max, top: sg.tall.toCeiling })) + '</div>';
      else if (tp.key === 'dishwasher') s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.base', { top: sg.counterTop })) + '</div>';
      else if (tp.zone === 'wall') s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.wall', { min: sg.wall.min, max: sg.wall.max, top: sg.wall.toCeiling })) + '</div>';
      else s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.base', { top: sg.counterTop })) + '</div>';
    } else {
      s += '<div class="kd-note kt-hint">' + esc(tt('kt.hint.countertop', { top: sg.counterTop })) + '</div>';
    }
    const doorsCapable = !tp.counterOnly && (tp.front === 'doors' || tp.front === 'hood' || tp.front === 'sink' || tp.front === 'tall');
    if (doorsCapable) {
      const dv = String(itemDoors(sel.item, tp) || 2);
      s += '<label class="kd-field"><span>' + esc(T('kt.doors')) + '</span><select id="kt-sel-doors">' +
        '<option value="1"' + (dv === '1' ? ' selected' : '') + '>1</option><option value="2"' + (dv === '2' ? ' selected' : '') + '>2</option></select></label>';
    }
    if (tp.kind === 'szafka-pod-okap') {
      s += '<label class="kd-check"><input id="kt-sel-hood" type="checkbox"' + (sel.item.hood !== false ? ' checked' : '') + '> <span>' + esc(T('kt.hoodBuilt')) + '</span></label>';
    }
    if (tp.key === 'oven') {
      s += '<label class="kd-check"><input id="kt-sel-agd" type="checkbox"' + (sel.item.agd !== false ? ' checked' : '') + '> <span>' + esc(T('kt.agdOven')) + '</span></label>';
    }
    if (tp.key === 'sink') {
      const curSink = normalizeSinkType(sel.item.sinkType);
      s += '<label class="kd-check"><input id="kt-sel-sink" type="checkbox"' + (sel.item.sinkDecor !== false ? ' checked' : '') + '> <span>' + esc(T('kt.sinkDecor')) + '</span></label>';
      s += '<label class="kd-field"><span>' + esc(T('p.sinkType')) + '</span><select id="kt-sel-sinktype">' + SINK_TYPES.map((st) => '<option value="' + st.id + '"' + (curSink === st.id ? ' selected' : '') + '>' + esc(T(st.labelKey)) + '</option>').join('') + '</select></label>';
      if (curSink === 'ceramic') {
        const curCol = normalizeSinkColor(sel.item.sinkColor);
        s += '<label class="kd-field"><span>' + esc(T('p.sinkColor')) + '</span><select id="kt-sel-sinkcolor">' + Object.keys(SINK_COLORS).map((c) => '<option value="' + c + '"' + (curCol === c ? ' selected' : '') + '>' + esc(T('sink.color.' + c)) + '</option>').join('') + '</select></label>';
      }
      if (curSink === 'drainer') {
        const curSide = normalizeSinkDrainSide(sel.item.sinkDrainSide);
        s += '<label class="kd-field"><span>' + esc(T('p.sinkDrainSide')) + '</span><select id="kt-sel-sinkdrain">' + ['right', 'left'].map((sd) => '<option value="' + sd + '"' + (curSide === sd ? ' selected' : '') + '>' + esc(T('sink.side.' + sd)) + '</option>').join('') + '</select></label>';
      }
    }
    s += '</div>';
    if (tp.zone === 'wall' && sel.clipped) {
      s += '<div class="kd-note">' + esc(tt('kt.clippedNote', { nom: fmt(sel.height), eff: fmt(sel.effH) })) + '</div>';
    }
    s += '<div class="kd-btn-row">' +
      '<button type="button" data-act="left" data-id="' + esc(sel.item.id) + '">◀ ' + esc(T('kt.moveLeft')) + '</button>' +
      '<button type="button" data-act="right" data-id="' + esc(sel.item.id) + '">' + esc(T('kt.moveRight')) + ' ▶</button>' +
      '</div><div class="kd-btn-row">' +
      '<button type="button" data-act="dup" data-id="' + esc(sel.item.id) + '">⧉ ' + esc(T('kt.duplicate')) + '</button>' +
      '<button type="button" data-act="del" data-id="' + esc(sel.item.id) + '" class="danger">✕ ' + esc(T('kt.delete')) + '</button>' +
      '</div>';
  }
  // Sugerowane wysokości (znormalizowane pod sufit pomieszczenia) — podpowiedź, nie wymuszenie.
  {
    const sg = suggestedHeights(run);
    s += '<div class="kd-sec-title">' + esc(T('kt.suggestTitle')) + '</div>';
    s += '<div class="kd-note kt-suggest">' +
      '<div>' + esc(tt('kt.suggestBase', { h: sg.baseCarcass, plinth: sg.plinth, top: sg.counterThickness, counter: sg.counterTop })) + '</div>' +
      '<div>' + esc(tt('kt.suggestWall', { min: sg.wall.min, max: sg.wall.max, base: sg.wall.baseY, ceil: sg.ceiling, top: sg.wall.toCeiling })) + '</div>' +
      '<div>' + esc(tt('kt.suggestTall', { min: sg.tall.min, max: sg.tall.max, ceil: sg.ceiling, top: sg.tall.toCeiling })) + '</div>' +
      '</div>';
  }
  s += '<div class="kd-sec-title">' + esc(T('kt.settings')) + '</div>';
  s += '<div class="kd-fields">';
  s += '<label class="kd-field"><span>' + esc(T('kt.wall')) + '</span><select id="kt-wall">' +
    optionsHTML(['back', 'front', 'left', 'right'].map((w) => ({ value: w, label: T('room.wall.' + w) })), run.wall) + '</select></label>';
  s += fieldRow(T('kt.wallLength'), 'kt-wall-len', run.wallLength, 300, 30000, 10, 'mm');
  s += fieldRow(T('kt.ceiling'), 'kt-ceiling', run.ceilingHeight, 1800, 4500, 10, 'mm');
  s += '<div class="kd-field" style="grid-column:1/-1"><span>' + esc(T('kt.matAll')) + '</span><select id="kt-mat-all">' + optionsHTML(mats, run.material || run.bodyMaterial) + '</select><button type="button" class="mat-pick-btn" data-mat-pick="kt-mat-all">❤ ' + esc(T('mp.pick')) + '</button></div>';
  s += '</div>';
  s += '<details class="kd-adv"><summary>' + esc(T('kd.adv')) + '</summary>';
  s += '<div class="kd-fields">';
  s += fieldRow(T('kt.offset'), 'kt-offset', run.offset, 0, 20000, 10, 'mm');
  s += fieldRow(T('kt.upperOffset'), 'kt-upper-offset', run.upperOffset, 0, 20000, 10, 'mm');
  s += '<label class="kd-check"><input id="kt-slope-on" type="checkbox"' + (run.slope.enabled ? ' checked' : '') + '> <span>' + esc(T('kt.slope')) + '</span></label>';
  const dis = run.slope.enabled ? '' : ' disabled';
  s += '<div class="kd-fields kd-two"><label class="kd-field"><span>' + esc(T('kt.slopeLow')) + ' (mm)</span><input id="kt-slope-low" type="number" value="' + fmt(run.slope.low) + '" min="0" max="4500" step="10"' + dis + '></label>' +
    '<label class="kd-field"><span>' + esc(T('kt.slopeHigh')) + ' (mm)</span><input id="kt-slope-high" type="number" value="' + fmt(run.slope.high) + '" min="0" max="4500" step="10"' + dis + '></label></div>';
  s += '<div class="kd-fields kd-two"><label class="kd-field"><span>' + esc(T('kt.slopeStart')) + ' (mm)</span><input id="kt-slope-start" type="number" value="' + fmt(run.slope.start || 0) + '" min="0" max="30000" step="10"' + dis + '></label>' +
    '<label class="kd-field"><span>' + esc(T('kt.slopeLen')) + ' (mm)</span><input id="kt-slope-len" type="number" value="' + fmt(run.slope.len || 0) + '" min="0" max="30000" step="10"' + dis + '></label></div>';
  s += '<label class="kd-field"><span>' + esc(T('kt.slopeSide')) + '</span><select id="kt-slope-side"' + dis + '>' +
    optionsHTML([{ value: 'left', label: T('kt.left') }, { value: 'right', label: T('kt.right') }], run.slope.side) + '</select></label>';
  s += '<div class="kd-field"><span>' + esc(T('kt.matBody')) + '</span><select id="kt-mat-body">' + optionsHTML(mats, run.bodyMaterial) + '</select><button type="button" class="mat-pick-btn" data-mat-pick="kt-mat-body">❤ ' + esc(T('mp.pick')) + '</button></div>';
  s += '<div class="kd-field"><span>' + esc(T('kt.matTop')) + '</span><select id="kt-mat-top">' + optionsHTML(mats, run.topMaterial) + '</select><button type="button" class="mat-pick-btn" data-mat-pick="kt-mat-top">❤ ' + esc(T('mp.pick')) + '</button></div>';
  s += '</div></details>';
  return s;
}

function statusHTML(lay) {
  const run = lay.run;
  let s = '<div class="kd-status">';
  s += '<span>' + esc(T('kt.lower')) + ': <b>' + fmt(lay.lowerLen) + '</b> mm</span>';
  s += '<span>' + esc(T('kt.upper')) + ': <b>' + fmt(lay.upperLen) + '</b> mm</span>';
  s += '<span>' + esc(T('kt.total')) + ': <b>' + fmt(lay.totalRun) + '</b> / ' + fmt(run.wallLength) + ' mm</span>';
  if (lay.overLimit) s += '<span class="kd-warn">⚠ ' + esc(tt('kt.warn.over', { run: fmt(lay.totalRun), wall: fmt(run.wallLength) })) + '</span>';
  if (lay.warnTallOverlap) s += '<span class="kd-warn">⚠ ' + esc(T('kt.warn.tallOverlap')) + '</span>';
  s += '</div>';
  return s;
}

function editorHTML(run, lay) {
  const tabBtn = (key, labelKey) => '<button type="button" class="kd-tab' + (mobileTab === key ? ' active' : '') + '" data-kdtab="' + key + '">' + esc(T(labelKey)) + '</button>';
  return '<div class="kd-head">' +
    '<div class="kd-title"><b>🍳 ' + esc(T('kt.title')) + '</b><span class="kd-sub">' + esc(T('kt.subtitle')) + '</span></div>' +
    '<div class="kd-actions">' +
    '<button type="button" class="kd-more-btn" title="' + esc(T('kd.more')) + '" aria-label="' + esc(T('kd.more')) + '">⋯</button>' +
    '<span class="kd-extra"><button type="button" id="kt-example">' + esc(T('kt.example')) + '</button>' +
    '<button type="button" id="kt-clear">' + esc(T('kt.clear')) + '</button></span>' +
    '<button type="button" id="kt-svg" title="' + esc(T('kt.exportSvg')) + '">SVG</button>' +
    '<button type="button" id="kt-png" title="' + esc(T('kt.exportPng')) + '">PNG</button>' +
    '<button type="button" id="kt-insert" class="primary"><span class="kd-ico">🏗</span> ' + esc(T('kt.insert')) + '</button>' +
    '<button type="button" id="kt-close" class="kd-close" title="' + esc(T('kt.close')) + '">✕</button>' +
    '</div></div>' +
    '<div class="kd-tabs" role="tablist">' + tabBtn('draw', 'kd.draw') + tabBtn('items', 'kd.items') + tabBtn('settings', 'kd.settings') + '</div>' +
    '<div class="kd-body kd-mtab-' + mobileTab + '">' +
    '<aside class="kd-left"><div class="kd-sec-title">' + esc(T('kt.palette')) + '</div><div id="kd-palette">' + paletteHTML() + '</div>' +
    '<div class="kd-sec-title">' + esc(T('kt.items')) + '</div><div id="kd-list">' + listHTML(lay) + '</div></aside>' +
    '<div class="kd-center"><div class="kd-mhint">' + esc(T('kd.hint.kitchen')) + '</div><div class="kd-canvas" id="kd-canvas">' + buildElevationSVG(lay) + '</div>' + statusHTML(lay) + '</div>' +
    '<aside class="kd-right" id="kd-side">' + sideHTML(run, lay) + '</aside>' +
    '</div>';
}

function setItemDim(id, field, value) {
  const run = ensureKitchenRun();
  const it = run.items.find((x) => x.id === id);
  if (!it) return;
  const tp = TYPE_MAP[it.type]; if (!tp) return;
  if (field === 'width') it.width = clampNum(value, tp.w, 100, 2400);
  else if (field === 'height') {
    const maxH = tp.tall ? 4500 : (tp.counterOnly ? 38 : (tp.key === 'dishwasher' ? 820 : (tp.zone === 'wall' ? Math.max(200, Number(run.ceilingHeight) - WALL_BASE_Y) : BASE_MAX_H)));
    const minH = tp.tall ? 900 : (tp.counterOnly ? 38 : (tp.key === 'dishwasher' ? 600 : (tp.zone === 'wall' ? 150 : 300)));
    it.height = clampNum(value, tp.h, minH, maxH);
  } else if (field === 'depth') it.depth = clampNum(value, tp.d, 150, 900);
}

function addItem(typeKey) {
  const run = ensureKitchenRun();
  const tp = TYPE_MAP[typeKey];
  if (!tp || !run) return;
  const it = makeItem(typeKey);
  if (tp.zone === 'wall') {
    run.items.push(it);
  } else {
    let idx = -1;
    for (let i = run.items.length - 1; i >= 0; i--) {
      const t2 = TYPE_MAP[run.items[i].type];
      if (t2 && t2.zone !== 'wall') { idx = i; break; }
    }
    run.items.splice(idx + 1, 0, it);
  }
  selectedId = it.id;
  renderAll();
}

function moveItem(id, dir) {
  const run = ensureKitchenRun();
  if (!run) return;
  const idx = run.items.findIndex((i) => i.id === id);
  if (idx < 0) return;
  const tp = TYPE_MAP[run.items[idx].type];
  if (!tp) return;
  let j = idx + dir;
  while (j >= 0 && j < run.items.length) {
    const tj = TYPE_MAP[run.items[j].type];
    if (tj && tj.zone === tp.zone) break;
    j += dir;
  }
  if (j < 0 || j >= run.items.length) return;
  const tmp = run.items[idx];
  run.items[idx] = run.items[j];
  run.items[j] = tmp;
  renderAll();
}

// Zmiana kolejności w obrębie strefy (base / wall): przeciągnięcie elementu przed/po inny.
export function reorderItem(dragId, targetId, after) {
  const run = ensureKitchenRun();
  if (!run || !dragId || !targetId || dragId === targetId) return false;
  const byId = new Map(run.items.map((it) => [it.id, it]));
  const dragIt = byId.get(dragId), targetIt = byId.get(targetId);
  if (!dragIt || !targetIt) return false;
  const dtp = TYPE_MAP[dragIt.type], ttp = TYPE_MAP[targetIt.type];
  if (!dtp || !ttp || dtp.zone !== ttp.zone) return false;
  const zone = dtp.zone;
  const slots = [], ids = [];
  run.items.forEach((it, idx) => { const tp = TYPE_MAP[it.type]; if (tp && tp.zone === zone) { slots.push(idx); ids.push(it.id); } });
  const from = ids.indexOf(dragId);
  if (from < 0) return false;
  ids.splice(from, 1);
  const ti = ids.indexOf(targetId);
  if (ti < 0) return false;
  ids.splice(after ? ti + 1 : ti, 0, dragId);
  let changed = false;
  slots.forEach((slot, k) => {
    const it = byId.get(ids[k]);
    if (run.items[slot] !== it) changed = true;
    run.items[slot] = it;
  });
  return changed;
}

let dragId = null;
let dragZone = null;
let dragBlocked = false;
let dropTarget = null; // { id, after }
let suppressClickUntil = 0;

function clearDropMarks(list) {
  if (!list) return;
  list.querySelectorAll('.drop-before,.drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'));
}
function setDropMark(list, row, after) {
  clearDropMarks(list);
  if (row) row.classList.add(after ? 'drop-after' : 'drop-before');
}
function rowFromPoint(list, x, y) {
  if (!list) return null;
  const el = (typeof document !== 'undefined' && document.elementFromPoint) ? document.elementFromPoint(x, y) : null;
  const row = el && el.closest ? el.closest('.kt-row') : null;
  return row && list.contains(row) ? row : null;
}
function cleanupDrag(list) {
  dragId = null; dragZone = null; dragBlocked = false; dropTarget = null;
  if (list) {
    clearDropMarks(list);
    list.querySelectorAll('.dragging').forEach((el) => el.classList.remove('dragging'));
  }
}

function duplicateItem(id) {
  const run = ensureKitchenRun();
  if (!run) return;
  const idx = run.items.findIndex((i) => i.id === id);
  if (idx < 0) return;
  const copy = Object.assign({}, run.items[idx], { id: store.newId('k') });
  run.items.splice(idx + 1, 0, copy);
  selectedId = copy.id;
  renderAll();
}

function deleteItem(id) {
  const run = ensureKitchenRun();
  if (!run) return;
  run.items = run.items.filter((i) => i.id !== id);
  if (selectedId === id) selectedId = null;
  renderAll();
}

function loadExample() {
  const run = ensureKitchenRun();
  if (!run) return;
  const keys = ['base-door', 'drawers', 'sink', 'oven', 'cargo', 'wall-door', 'hood'];
  run.items = keys.map((k) => makeItem(k));
  run.wall = 'back';
  run.wallLength = wallInnerLen('back');
  run.offset = 0;
  run.upperOffset = 600;
  run.slope.enabled = false;
  run.slope.start = 0;
  run.slope.len = 0;
  run.slope.low = Math.max(1200, Number(run.ceilingHeight) - 900);
  run.slope.high = Number(run.ceilingHeight) || 2500;
  selectedId = run.items[0].id;
  renderAll();
}

function clearRun() {
  const run = ensureKitchenRun();
  if (!run) return;
  run.items = [];
  selectedId = null;
  renderAll();
}

let inserting = false;
export function insertFromUI() {
  if (inserting) return;
  inserting = true;
  // S130: natychmiastowy wskaźnik zajętości + oddanie klatki, żeby spinner zdążył się namalować
  // przed budową sceny (kuchnia z otworami CSG potrafi zablokować główny wątek na kilkaset ms).
  showBusy(T('busy.kitchen.add'), { delay: 0 });
  const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (f) => setTimeout(f, 0);
  raf(() => setTimeout(() => {
    try {
      insertKitchenIntoProject();
    } catch (e) {
      console.error('kitchen insert', e);
    } finally {
      closeKitchen();
      // spinner zostaje do pierwszej klatki z kuchnią (kompilacja shaderów/materiałów),
      // dopiero potem chowamy overlay
      raf(() => setTimeout(() => { hideBusy(); inserting = false; }, 0));
    }
  }, 0));
}

function sidebarInput(host, id, handler) {
  const el = host.querySelector('#' + id);
  if (el) {
    el.addEventListener('change', () => { try { handler(el); } catch (e) { console.error(e); } });
  }
}

function bindEditor(host, run) {
  host.querySelectorAll('.kd-tab').forEach((b) => {
    b.onclick = () => {
      mobileTab = b.dataset.kdtab || 'draw';
      const body = host.querySelector('.kd-body');
      if (body) { body.classList.remove('kd-mtab-draw', 'kd-mtab-items', 'kd-mtab-settings'); body.classList.add('kd-mtab-' + mobileTab); }
      host.querySelectorAll('.kd-tab').forEach((x) => x.classList.toggle('active', x === b));
    };
  });
  const moreBtn = host.querySelector('.kd-more-btn');
  if (moreBtn) moreBtn.onclick = () => { const act = moreBtn.closest('.kd-actions'); if (act) act.classList.toggle('more-open'); };
  host.querySelector('#kt-close').onclick = () => closeKitchen();
  host.querySelector('#kt-example').onclick = () => loadExample();
  host.querySelector('#kt-clear').onclick = () => clearRun();
  host.querySelector('#kt-svg').onclick = () => downloadElevationSVG();
  host.querySelector('#kt-png').onclick = () => { downloadElevationPNG().catch((e) => console.error(e)); };
  host.querySelector('#kt-insert').onclick = () => insertFromUI();

  host.querySelectorAll('.kt-pal-btn').forEach((b) => {
    b.addEventListener('click', () => addItem(b.dataset.type));
  });

  const canvas = host.querySelector('#kd-canvas');
  if (canvas) {
    canvas.addEventListener('click', (e) => {
      const g = e.target && e.target.closest ? e.target.closest('[data-kt-id]') : null;
      if (g) { selectedId = g.getAttribute('data-kt-id'); renderAll(); }
    });
  }

  const list = host.querySelector('#kd-list');
  if (list) {
    list.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (btn) {
        const id = btn.dataset.id;
        if (btn.dataset.act === 'left') moveItem(id, -1);
        else if (btn.dataset.act === 'right') moveItem(id, 1);
        else if (btn.dataset.act === 'dup') duplicateItem(id);
        else if (btn.dataset.act === 'del') deleteItem(id);
        return;
      }
      if (e.target.closest && e.target.closest('input')) return;
      if (Date.now() < suppressClickUntil) return;
      const row = e.target.closest ? e.target.closest('.kt-row') : null;
      if (row) { selectedId = row.dataset.id; renderAll(); }
    });
    list.addEventListener('change', (e) => {
      const inp = e.target;
      if (inp && inp.classList && inp.classList.contains('kt-w')) {
        setItemDim(inp.dataset.id, 'width', inp.value);
        renderAll();
      }
    });
    // --- Drag & drop (HTML5, mysz) ---
    list.addEventListener('pointerdown', (e) => {
      const t = e.target;
      dragBlocked = !!(t && t.closest && t.closest('input,button'));
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        if (dragBlocked) return;
        const row = t.closest ? t.closest('.kt-row') : null;
        if (!row) return;
        const touch = { row, x: e.clientX, y: e.clientY, active: false, timer: null, pid: e.pointerId };
        const activate = () => {
          if (!row.isConnected) return;
          touch.active = true;
          dragId = row.dataset.id; dragZone = row.dataset.zone; dropTarget = null;
          row.classList.add('dragging');
          suppressClickUntil = Date.now() + 600;
        };
        touch.timer = setTimeout(activate, 220);
        const onMove = (ev) => {
          if (ev.pointerId !== touch.pid) return;
          if (!touch.active) {
            if (Math.abs(ev.clientX - touch.x) > 10 || Math.abs(ev.clientY - touch.y) > 10) {
              clearTimeout(touch.timer); cleanupTouch();
            }
            return;
          }
          if (ev.cancelable) ev.preventDefault();
          const tr = rowFromPoint(list, ev.clientX, ev.clientY);
          if (tr && tr.dataset.zone === dragZone && tr.dataset.id !== dragId) {
            const rect = tr.getBoundingClientRect();
            const after = ev.clientY > rect.top + rect.height / 2;
            dropTarget = { id: tr.dataset.id, after };
            setDropMark(list, tr, after);
          } else {
            dropTarget = null; clearDropMarks(list);
          }
        };
        const cleanupTouch = () => {
          clearTimeout(touch.timer);
          document.removeEventListener('pointermove', onMove, true);
          document.removeEventListener('pointerup', onUp, true);
          document.removeEventListener('pointercancel', onCancel, true);
          touch.row.classList.remove('dragging');
          clearDropMarks(list);
        };
        const onUp = (ev) => {
          if (ev.pointerId !== touch.pid) return;
          const wasActive = touch.active;
          const dt = dropTarget;
          cleanupTouch();
          dragId = null; dragZone = null; dropTarget = null;
          if (wasActive) {
            suppressClickUntil = Date.now() + 400;
            if (dt && reorderItem(row.dataset.id, dt.id, dt.after)) renderAll();
          }
        };
        const onCancel = (ev) => { if (ev.pointerId === touch.pid) { cleanupTouch(); dragId = null; dragZone = null; dropTarget = null; } };
        document.addEventListener('pointermove', onMove, true);
        document.addEventListener('pointerup', onUp, true);
        document.addEventListener('pointercancel', onCancel, true);
      }
    });
    list.addEventListener('dragstart', (e) => {
      if (dragBlocked) { e.preventDefault(); return; }
      const row = e.target && e.target.closest ? e.target.closest('.kt-row') : null;
      if (!row) { e.preventDefault(); return; }
      dragId = row.dataset.id; dragZone = row.dataset.zone; dropTarget = null;
      row.classList.add('dragging');
      try {
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', dragId);
          if (e.dataTransfer.setDragImage) {
            const r = row.getBoundingClientRect();
            e.dataTransfer.setDragImage(row, Math.max(0, e.clientX - r.left), Math.max(0, e.clientY - r.top));
          }
        }
      } catch (err) {}
    });
    list.addEventListener('dragover', (e) => {
      if (!dragId) {
        const dtId = (() => { try { return e.dataTransfer && e.dataTransfer.getData('text/plain'); } catch (er) { return ''; } })();
        if (!dtId) return;
        dragId = dtId;
        const r0 = list.querySelector('.kt-row[data-id="' + dtId + '"]');
        dragZone = r0 ? r0.dataset.zone : null;
      }
      if (!dragId || !dragZone) return;
      const row = rowFromPoint(list, e.clientX, e.clientY) || (e.target && e.target.closest ? e.target.closest('.kt-row') : null);
      if (!row || !list.contains(row)) { dropTarget = null; clearDropMarks(list); return; }
      if (row.dataset.zone !== dragZone || row.dataset.id === dragId) { dropTarget = null; clearDropMarks(list); return; }
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      const rect = row.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      dropTarget = { id: row.dataset.id, after };
      setDropMark(list, row, after);
    });
    list.addEventListener('drop', (e) => {
      if (!dragId) return;
      let dt = dropTarget;
      if (dt) e.preventDefault();
      const srcId = dragId;
      cleanupDrag(list);
      if (dt && reorderItem(srcId, dt.id, dt.after)) renderAll();
    });
    list.addEventListener('dragend', () => cleanupDrag(list));
    list.addEventListener('dragleave', (e) => {
      if (!list.contains(e.relatedTarget)) { dropTarget = null; clearDropMarks(list); }
    });
  }

  const side = host.querySelector('#kd-side');
  if (side) {
    side.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (!btn) return;
      const id = btn.dataset.id;
      if (btn.dataset.act === 'left') moveItem(id, -1);
      else if (btn.dataset.act === 'right') moveItem(id, 1);
      else if (btn.dataset.act === 'dup') duplicateItem(id);
      else if (btn.dataset.act === 'del') deleteItem(id);
    });
  }
  if (selectedId) {
    const selItem = () => run.items.find((x) => x.id === selectedId);
    sidebarInput(host, 'kt-sel-w', (el) => { setItemDim(selectedId, 'width', el.value); renderAll(); });
    sidebarInput(host, 'kt-sel-h', (el) => { setItemDim(selectedId, 'height', el.value); renderAll(); });
    sidebarInput(host, 'kt-sel-d', (el) => { setItemDim(selectedId, 'depth', el.value); renderAll(); });
    sidebarInput(host, 'kt-sel-doors', (el) => { const it = selItem(); if (it) { it.doors = Number(el.value) >= 2 ? 2 : 1; renderAll(); } });
    sidebarInput(host, 'kt-sel-hood', (el) => { const it = selItem(); if (it) { it.hood = !!el.checked; renderAll(); } });
    sidebarInput(host, 'kt-sel-agd', (el) => { const it = selItem(); if (it) { it.agd = !!el.checked; renderAll(); } });
    sidebarInput(host, 'kt-sel-sink', (el) => { const it = selItem(); if (it) { it.sinkDecor = !!el.checked; renderAll(); } });
    sidebarInput(host, 'kt-sel-sinktype', (el) => { const it = selItem(); if (it) { it.sinkType = normalizeSinkType(el.value); renderAll(); } });
    sidebarInput(host, 'kt-sel-sinkcolor', (el) => { const it = selItem(); if (it) { it.sinkColor = normalizeSinkColor(el.value); renderAll(); } });
    sidebarInput(host, 'kt-sel-sinkdrain', (el) => { const it = selItem(); if (it) { it.sinkDrainSide = normalizeSinkDrainSide(el.value); renderAll(); } });
  }
  sidebarInput(host, 'kt-wall', (el) => { run.wall = el.value; run.wallLength = wallInnerLen(el.value); renderAll(); });
  sidebarInput(host, 'kt-offset', (el) => { run.offset = clampNum(el.value, 0, 0, 20000); renderAll(); });
  sidebarInput(host, 'kt-upper-offset', (el) => { run.upperOffset = clampNum(el.value, 0, 0, 20000); renderAll(); });
  sidebarInput(host, 'kt-wall-len', (el) => { run.wallLength = clampNum(el.value, 0, 300, 30000); renderAll(); });
  sidebarInput(host, 'kt-ceiling', (el) => { run.ceilingHeight = clampNum(el.value, 0, 1800, 4500); renderAll(); });
  sidebarInput(host, 'kt-slope-on', (el) => { run.slope.enabled = !!el.checked; renderAll(); });
  sidebarInput(host, 'kt-slope-low', (el) => { run.slope.low = clampNum(el.value, 0, 0, 4500); renderAll(); });
  sidebarInput(host, 'kt-slope-high', (el) => { run.slope.high = clampNum(el.value, 0, 0, 4500); renderAll(); });
  sidebarInput(host, 'kt-slope-start', (el) => { run.slope.start = clampNum(el.value, 0, 0, 30000); renderAll(); });
  sidebarInput(host, 'kt-slope-len', (el) => { run.slope.len = clampNum(el.value, 0, 0, 30000); renderAll(); });
  sidebarInput(host, 'kt-slope-side', (el) => { run.slope.side = el.value === 'right' ? 'right' : 'left'; renderAll(); });
  sidebarInput(host, 'kt-mat-all', (el) => {
    applyRunMaterial(el.value);
    try { if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange(); } catch (e) {}
    renderAll();
  });
  sidebarInput(host, 'kt-mat-body', (el) => {
    applyRunMaterial(el.value);
    try { if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange(); } catch (e) {}
    renderAll();
  });
  sidebarInput(host, 'kt-mat-top', (el) => { run.topMaterial = el.value; renderAll(); });
}

export function renderAll() {
  const ov = $('overlay-kitchen');
  if (!ov) return;
  const run = ensureKitchenRun();
  if (!run) return;
  if (selectedId && !run.items.some((i) => i.id === selectedId)) selectedId = null;
  const lay = computeLayout(run);
  const host = ov.querySelector('#kitchen-editor') || ov;
  const prevLeft = host.querySelector('.kd-left');
  const prevRight = host.querySelector('.kd-right');
  const sl = prevLeft ? prevLeft.scrollTop : 0;
  const sr = prevRight ? prevRight.scrollTop : 0;
  host.innerHTML = editorHTML(run, lay);
  bindEditor(host, run);
  const nl = host.querySelector('.kd-left'); if (nl) nl.scrollTop = sl;
  const nr = host.querySelector('.kd-right'); if (nr) nr.scrollTop = sr;
}

export function openKitchen() {
  const ov = $('overlay-kitchen');
  if (!ov) return;
  ensureKitchenRun();
  renderAll();
  ov.classList.remove('hidden');
}

export function closeKitchen() {
  const ov = $('overlay-kitchen');
  if (ov) ov.classList.add('hidden');
}

export function initKitchen() {
  if (bound) return;
  bound = true;
  const ov = $('overlay-kitchen');
  if (!ov) return;
  const h = ov.querySelector('#kitchen-editor');
  if (!h) { const d = document.createElement('div'); d.id = 'kitchen-editor'; d.className = 'kitchen-editor'; ov.appendChild(d); }
  const open = (e) => { if (e && e.preventDefault) e.preventDefault(); openKitchen(); };
  const openFromTemplates = (e) => {
    const tp = $('overlay-templates'); if (tp) tp.classList.add('hidden');
    open(e);
  };
  const b1 = $('btn-kitchen'); if (b1) b1.addEventListener('click', openFromTemplates);
  const b1r = $('btn-kitchen-resume'); if (b1r) b1r.addEventListener('click', openFromTemplates);
  const b2 = $('btn-start-kuchnia');
  if (b2) b2.addEventListener('click', (e) => {
    const intro = $('overlay-intro'); if (intro) intro.classList.add('hidden');
    try { localStorage.setItem('stolarz-intro-done', '1'); } catch (er) {}
    open(e);
  });
  ov.addEventListener('click', (e) => { if (e.target === ov) closeKitchen(); });
}
