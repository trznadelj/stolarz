// kitchen.js — dedykowany edytor ciągu kuchennego 2D (elewacja "na płasko" z wymiarami)
// oraz generowanie prawdziwych grup mebli do projektu 3D.
import * as store from './store.js';
import * as templates from './templates.js';
import * as i18n from './i18n.js';
import * as scene from './scene.js';
import * as decorations from './decorations.js';
import { showBusy, hideBusy } from './busy.js';
import { SINK_TYPES, SINK_COLORS, KITCHEN_SINK, normalizeSinkType, normalizeSinkColor, normalizeSinkDrainSide, kitchenSinkSize, sinkCutoutFor } from './sink-types.js';
import { normalizeLift } from './aventos.js';
import {
  FRONT_STYLES, FRONT_PROFILES, FRONT_FINISHES, SHAKER_FRAME, SHAKER_RECESS, MILLED_DEPTH,
  normalizeFrontStyle, normalizeFrontProfile, normalizeFinish, shakerFrameWidth, milledProfilePath, finishPbr
} from './front-style.js';
import { HOOD_BUILT_H } from './cabinet-presets.js';
import * as openingGeom from './plan-openings.js';
import * as windowTypes from './window-types.js';
import {
  COUNTERTOP_PRESETS, BLAT_EDGE_PROFILES, BLAT_MODES,
  normalizeBlatMode, normalizeBlatPreset, normalizeBlatEdge, normalizeBlatThickness,
  countertopPreset, blatEdgeProfile, defaultBlatSettings, applyBlatPresetToRun
} from './countertop-presets.js';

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
export const CORNER_ARM_DEFAULT = 900;
export const CORNER_ARM_MIN = 600;
export const CORNER_ARM_MAX = 1200;
export const CORNER_ARM128_DEFAULT = 600; // S233b: narożna 128×60 (IKEA METOD) — głębokość 600 mm (jak korpusy 60, płyta wpuszczona)
export const BLIND_ARM_DEFAULT = 560; // S233: ślepy narożnik 68×56 — 560 mm wzdłuż sąsiedniej ściany
export const BLIND_ARM_MIN = 400;
export const KITCHEN_SNAP_MM = 50;
export const ELEV_PAD = { L: 780, R: 240, TOP: 800, BOT: 300 }; // S232: wspólne marginesy elewacji (HUD kursora, uchwyt szerokości)
// S236: wyspa i półwysep — osobne „ciągi” wolnostojące (island) albo odchodzące od ściany pod 90° (peninsula).
export const ISLAND_DEFAULT_DEPTH = 600;
export const ISLAND_DEPTHS = [600, 900, 1000];
export const ISLAND_OVERHANGS = [0, 300, 600];
export const ISLAND_ROTATIONS = [0, 90, 180, 270];
export const ISLAND_MIN_AISLE = 900;
export const ISLAND_HOKER_MAX = 4;
export const ISLAND_CORNER_RADIUS_MAX = 200; // S239: promień narożników blatu wyspy/półwyspu (0–200 mm)
export const ISLAND_WALL = 'island';
export const PENINSULA_WALL = 'peninsula';
export { COUNTERTOP_PRESETS, BLAT_EDGE_PROFILES, BLAT_MODES };

export function isIslandRun(run) { return !!(run && run.wall === ISLAND_WALL); }
export function isPeninsulaRun(run) { return !!(run && run.wall === PENINSULA_WALL); }
export function isFreeRun(run) { return isIslandRun(run) || isPeninsulaRun(run); }
export function normalizeIslandRotation(v) {
  const n = Number(v);
  const m = ((Math.round(n / 90) * 90) % 360 + 360) % 360;
  return Number.isFinite(n) && ISLAND_ROTATIONS.indexOf(m) >= 0 ? m : 0;
}
export function normalizeIslandDepth(v, def) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return def || ISLAND_DEFAULT_DEPTH;
  return Math.max(400, Math.min(1200, Math.round(n / 50) * 50));
}
export function normalizeIslandOverhang(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  let best = 0;
  ISLAND_OVERHANGS.forEach((o) => { if (Math.abs(o - n) < Math.abs(best - n)) best = o; });
  return best;
}
// Głębokość blatu wyspy/półwyspu: korpusy + przedłużenie na hokery (overhang).
export function islandTopDepth(run) {
  const d = normalizeIslandDepth(run && run.islandDepth, ISLAND_DEFAULT_DEPTH);
  return d + normalizeIslandOverhang(run && run.islandOverhang);
}
// S239: promień narożników blatu (zaokrąglona wyspa) — 0..200 mm, krok 10 mm.
export function normalizeIslandCornerRadius(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(0, Math.min(ISLAND_CORNER_RADIUS_MAX, Math.round(n / 10) * 10));
}

// S234: grubość / położenie blatu wg presetu (kamień 20, laminat 38, drewno 28–40).
// Dół blatu zostaje na poziomie korpusów (TOP_BOTTOM), góra rośnie z grubością — dla 38 mm bez zmian (859).
export function counterMetrics(run) {
  const preset = normalizeBlatPreset(run && run.blatPreset);
  const thickness = normalizeBlatThickness(run && run.topThickness, preset);
  const bottom = TOP_BOTTOM;
  return { preset, thickness, bottom, center: bottom + thickness / 2, top: bottom + thickness };
}

// S234: blat L/U jako komplet (monolith) domyślnie dla układów L/U; 'pieces' = dotychczasowe kawałki.
export function resolveBlatMode(run) {
  return normalizeBlatMode(run && run.blatMode);
}
// S234c: domyślnie łączenie proste 90° (bez ukosu); mitra 45° tylko po świadomym wyborze.
export function resolveBlatJoint(run) {
  return run && run.blatJoint === 'miter' ? 'miter' : 'butt';
}
export function setRunBlatSettings(run, vals) {
  if (!run || !vals) return run;
  if (vals.preset != null) applyBlatPresetToRun(run, vals.preset);
  if (vals.thickness != null) {
    const preset = normalizeBlatPreset(run.blatPreset);
    run.topThickness = normalizeBlatThickness(vals.thickness, preset);
  }
  if (vals.edge != null) run.blatEdge = normalizeBlatEdge(vals.edge);
  if (vals.mode != null) run.blatMode = normalizeBlatMode(vals.mode);
  if (vals.joint != null) run.blatJoint = vals.joint === 'miter' ? 'miter' : 'butt';
  return run;
}

// Paleta typów szafek kuchennych. zone: 'base' (dolny rząd, w tym słupek i blat) / 'wall' (górny rząd).
export const KITCHEN_TYPES = [
  { key: 'base-door', zone: 'base', kind: 'szafka-kuchenna', w: 600, h: 720, d: 560, icon: '▯', labelKey: 'kt.type.baseDoor', shortKey: 'kt.short.baseDoor', params: { doors: 2, drawers: 0, shelfCount: 1 }, front: 'doors' },
  { key: 'drawers', zone: 'base', kind: 'szuflady-kuchnia', w: 600, h: 720, d: 560, icon: '≡', labelKey: 'kt.type.drawers', shortKey: 'kt.short.drawers', params: { doors: 0, drawers: 4, shelfCount: 0 }, front: 'drawers' },
  { key: 'sink', zone: 'base', kind: 'szafka-pod-zlew', w: 800, h: 720, d: 560, icon: '⌒', labelKey: 'kt.type.sink', shortKey: 'kt.short.sink', params: { doors: 2, drawers: 0, shelfCount: 0 }, front: 'sink' },
  // S288: szafka pod zlew z wysuwanym frontem na całą wysokość i koszami na śmieci (pull-out zamiast skrzydeł).
  // Zlew w blacie nad szafką działa jak w typie 'sink' (sinkUnit: wycięcie w blacie, misa, bateria).
  { key: 'waste-sink', zone: 'base', kind: 'szafka-kosz', w: 600, h: 720, d: 560, icon: '⌫', labelKey: 'kt.type.wasteSink', shortKey: 'kt.short.wasteSink', params: { wasteConfig: '2x30' }, front: 'pullout', sinkUnit: true },
  { key: 'oven', zone: 'base', kind: 'szafka-pod-piekarnik', w: 600, h: 720, d: 560, icon: '▣', labelKey: 'kt.type.oven', shortKey: 'kt.short.oven', params: {}, front: 'oven' },
  { key: 'cargo', zone: 'base', kind: 'szafka-cargo', w: 300, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  { key: 'cargo-150', zone: 'base', kind: 'szafka-cargo', w: 150, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo150', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  { key: 'cargo-200', zone: 'base', kind: 'szafka-cargo', w: 200, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo200', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  { key: 'cargo-250', zone: 'base', kind: 'szafka-cargo', w: 250, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo250', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  { key: 'cargo-400', zone: 'base', kind: 'szafka-cargo', w: 400, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo400', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  { key: 'cargo-500', zone: 'base', kind: 'szafka-cargo', w: 500, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo500', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  // S157: Belmeb Maxima — cargo z 2 koszami (2 poziomy).
  { key: 'cargo-maxima', zone: 'base', kind: 'szafka-cargo', w: 300, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargoMaxima', shortKey: 'kt.short.cargoMaxima', params: { doors: 1, drawers: 0, shelfCount: 2, cargoMaxima: true }, front: 'pullout' },
  { key: 'dishwasher', zone: 'base', kind: null, proc: 'dishwasher', w: 600, h: 820, d: 560, icon: '◫', labelKey: 'kt.type.dishwasher', shortKey: 'kt.short.dishwasher', params: {}, front: 'dishwasher', undercounter: true },
  // S238: zmywarka 450 mm (wąskie zabudowy 450×820×560) — ten sam mechanizm co 600, wariant szerokości.
  { key: 'dishwasher-450', zone: 'base', kind: null, proc: 'dishwasher', w: 450, h: 820, d: 560, icon: '◫', labelKey: 'kt.type.dishwasher450', shortKey: 'kt.short.dishwasher450', params: {}, front: 'dishwasher', undercounter: true },
  // S233c: DOMYŚLNA narożna w rogu — 128×60 (IKEA METOD) z karuzelą 3/4: korpus 1280×600 (głębokość jak zwykłe szafki), drzwi 2×~640, flush z frontami
  // (auto-wstawiana przy „Dodaj kolejny ciąg”, armB=600, blat narożny 1280×600)
  { key: 'corner-128', zone: 'base', kind: 'szafka-narozna-128', w: 1280, h: 720, d: 600, icon: '◔', labelKey: 'kt.type.corner128', shortKey: 'kt.short.corner128', params: { armB: 600, doors: 1, mech: 'karuzela' }, front: 'corner128' },
  // S277: narożna 128×60 z mechanizmem wieloosiowym (2 osie obrotu: obrót ~90° + wysuw 480 mm) — LeMans II / Magic Corner II
  { key: 'corner-128-lemans', zone: 'base', kind: 'szafka-narozna-128-lemans', w: 1280, h: 720, d: 600, icon: '⟳', labelKey: 'kt.type.corner128Lemans', shortKey: 'kt.short.corner128Lemans', params: { armB: 600, doors: 1 }, front: 'corner128' },
  { key: 'corner-128-magic', zone: 'base', kind: 'szafka-narozna-128-magic', w: 1280, h: 720, d: 600, icon: '⇄', labelKey: 'kt.type.corner128Magic', shortKey: 'kt.short.corner128Magic', params: { armB: 600, doors: 1 }, front: 'corner128' },
  // S233: ślepy narożnik 68×56 — korpus 680×560 z drzwiami 680 (albo panelem maskującym); wariant narożnej
  { key: 'blind-68', zone: 'base', kind: 'szafka-slepy', w: 680, h: 720, d: 560, icon: '◧', labelKey: 'kt.type.blind68', shortKey: 'kt.short.blind68', params: { armB: 560, doors: 1, shelfCount: 1 }, front: 'doors' },
  { key: 'waste', zone: 'base', kind: 'szafka-kosz', w: 450, h: 720, d: 560, icon: '⌫', labelKey: 'kt.type.waste', shortKey: 'kt.short.waste', params: {}, front: 'pullout' },
  // S157: segregacja odpadów 2×15 l (450) / 3×15 l (600) — kolorowe pojemniki w środku.
  { key: 'waste-2x15', zone: 'base', kind: 'szafka-kosz', w: 450, h: 720, d: 560, icon: '⌫', labelKey: 'kt.type.waste2x15', shortKey: 'kt.short.waste2x15', params: { wasteConfig: '2x15' }, front: 'pullout' },
  { key: 'waste-3x15', zone: 'base', kind: 'szafka-kosz', w: 600, h: 720, d: 560, icon: '⌫', labelKey: 'kt.type.waste3x15', shortKey: 'kt.short.waste3x15', params: { wasteConfig: '3x15' }, front: 'pullout' },
  // S233c: narożna 900×900 (LeMans / Magic corner / karuzela) — OPACJA ZAAWANSOWANA, świadomy wybór: zajmuje róg 900×900 (ramiona 900 szerokie,
  // boki korpusu 560 jak zwykłe szafki, skos 45° zakończony na liniach frontów). NIE jest już wstawiana automatycznie.
  { key: 'corner', zone: 'base', kind: 'szafka-narozna', w: 900, h: 720, d: 560, icon: '◢', labelKey: 'kt.type.corner', shortKey: 'kt.short.corner', params: {}, front: 'corner', advanced: true },
  { key: 'countertop', zone: 'base', kind: 'blat', w: 600, h: 38, d: 620, icon: '▭', labelKey: 'kt.type.countertop', shortKey: 'kt.short.countertop', params: {}, front: 'countertop', counterOnly: true },
  { key: 'tall', zone: 'base', kind: 'szafka', w: 600, h: 2100, d: 560, icon: '▮', labelKey: 'kt.type.tall', shortKey: 'kt.short.tall', params: { doors: 1, drawers: 0, shelfCount: 5, legs: 0 }, front: 'tall', tall: true },
  // Lodówka do zabudowy: szafka wysoka 600×2100 (obudowa z niszą 1780 mm) + dekor lodowka-do-zabudowy (proc: fridgebuilt) w niszy
  { key: 'fridge', zone: 'base', kind: 'obudowa-lodowki', w: 600, h: 2100, d: 560, icon: '🧊', labelKey: 'kt.type.fridge', shortKey: 'kt.short.fridge', params: { nicheHeight: 1780, nicheBottom: 100, doors: 0, drawers: 0, shelfCount: 0 }, front: 'fridge', tall: true, fridge: true },
  // Słupek z wbudowanym piekarnikiem / mikrofalą (S140): szafka wysoka 600×2100 z niszami AGD (piekarnik ~880-1475, mikrofala 1485-1873)
  { key: 'tall-oven', zone: 'base', kind: 'slupek-piekarnik', w: 600, h: 2100, d: 560, icon: '▤', labelKey: 'kt.type.tallOven', shortKey: 'kt.short.tallOven', params: { agdConfig: 'oven', doors: 0, drawers: 0, shelfCount: 0, legs: 0 }, front: 'tall-oven', tall: true, ovenTower: true },
  // S238: słupek AGD 450 (piekarnik 450), słupek AGD 2200 (wyższy — h edytowalne do sufitu), kombi cargo+AGD (cargo wysuwane pod piekarnikiem).
  { key: 'tall-oven-450', zone: 'base', kind: 'slupek-piekarnik', w: 450, h: 2100, d: 560, icon: '▤', labelKey: 'kt.type.tallOven450', shortKey: 'kt.short.tallOven450', params: { agdConfig: 'oven', doors: 0, drawers: 0, shelfCount: 0, legs: 0 }, front: 'tall-oven', tall: true, ovenTower: true, ovenWidth: 450 },
  { key: 'tall-oven-2200', zone: 'base', kind: 'slupek-piekarnik', w: 600, h: 2200, d: 560, icon: '▥', labelKey: 'kt.type.tallOven2200', shortKey: 'kt.short.tallOven2200', params: { agdConfig: 'oven', doors: 0, drawers: 0, shelfCount: 0, legs: 0 }, front: 'tall-oven', tall: true, ovenTower: true },
  { key: 'tall-oven-cargo', zone: 'base', kind: 'slupek-cargo-agd', w: 600, h: 2100, d: 560, icon: '▦', labelKey: 'kt.type.tallOvenCargo', shortKey: 'kt.short.tallOvenCargo', params: { agdConfig: 'oven', doors: 0, drawers: 0, shelfCount: 0, legs: 0, cargoBaskets: 3 }, front: 'tall-oven-cargo', tall: true, ovenTower: true, cargoCombi: true },
  { key: 'tall-cargo', zone: 'base', kind: 'szafka-cargo-wysoka', w: 300, h: 2100, d: 560, icon: '🥫', labelKey: 'kt.type.tallCargo', shortKey: 'kt.short.tallCargo', params: { doors: 1, drawers: 0, shelfCount: 5, legs: 0 }, front: 'tall-cargo', tall: true },
  // S238: spiżarka 600×2100×560 — drzwi 600, 6 półek (jak słupek; alternatywa dla wyciąganego cargo wysokiego).
  { key: 'spizarka', zone: 'base', kind: 'szafka', w: 600, h: 2100, d: 560, icon: '🥫', labelKey: 'kt.type.spizarka', shortKey: 'kt.short.spizarka', params: { doors: 1, drawers: 0, shelfCount: 6, legs: 0, connectionTop: 'confirmat', connectionBottom: 'confirmat', topOverlap: 'sides' }, front: 'larder', tall: true },
  // S238: lodówka podblatowa (pod blatem, jak zmywarka) — korpus 600×820×560, drzwi 600×714, kratka wentylacyjna 100 mm.
  { key: 'fridge-under', zone: 'base', kind: 'lodowka-podblatowa', w: 600, h: 820, d: 560, icon: '🧊', labelKey: 'kt.type.fridgeUnder', shortKey: 'kt.short.fridgeUnder', params: { doors: 0, drawers: 0, shelfCount: 0, legs: 0 }, front: 'fridge-under', undercounter: true, fridgeUnder: true },
  { key: 'wall-door', zone: 'wall', kind: 'szafka-wiszaca', w: 600, h: 700, d: 320, icon: '▯', labelKey: 'kt.type.wallDoor', shortKey: 'kt.short.wallDoor', params: { doors: 2, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors' },
  { key: 'wall-drawers', zone: 'wall', kind: 'szafka-wiszaca', w: 600, h: 700, d: 320, icon: '≡', labelKey: 'kt.type.wallDrawers', shortKey: 'kt.short.wallDrawers', params: { doors: 0, drawers: 2, shelfCount: 0, connectionTop: 'confirmat' }, front: 'drawers' },
  { key: 'hood', zone: 'wall', kind: 'szafka-pod-okap', w: 600, h: 700, d: 300, icon: '⌂', labelKey: 'kt.type.hood', shortKey: 'kt.short.hood', params: { doors: 2, connectionTop: 'confirmat' }, front: 'hood' },
  { key: 'wall-narrow-150', zone: 'wall', kind: 'szafka-wiszaca', w: 150, h: 700, d: 320, icon: '▯', labelKey: 'kt.type.wallNarrow150', shortKey: 'kt.short.wallNarrow', params: { doors: 1, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors', narrow: true },
  { key: 'wall-narrow-200', zone: 'wall', kind: 'szafka-wiszaca', w: 200, h: 700, d: 320, icon: '▯', labelKey: 'kt.type.wallNarrow200', shortKey: 'kt.short.wallNarrow', params: { doors: 1, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors', narrow: true },
  { key: 'wall-narrow-250', zone: 'wall', kind: 'szafka-wiszaca', w: 250, h: 700, d: 320, icon: '▯', labelKey: 'kt.type.wallNarrow250', shortKey: 'kt.short.wallNarrow', params: { doors: 1, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors', narrow: true },
  { key: 'wall-narrow-300', zone: 'wall', kind: 'szafka-wiszaca', w: 300, h: 700, d: 320, icon: '▯', labelKey: 'kt.type.wallNarrow300', shortKey: 'kt.short.wallNarrow', params: { doors: 1, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors', narrow: true },
  { key: 'hood-500-1', zone: 'wall', kind: 'szafka-pod-okap', w: 500, h: 700, d: 300, icon: '⌂', labelKey: 'kt.type.hood500_1', shortKey: 'kt.short.hood', params: { doors: 1, connectionTop: 'confirmat' }, front: 'hood' },
  { key: 'hood-600-1', zone: 'wall', kind: 'szafka-pod-okap', w: 600, h: 700, d: 300, icon: '⌂', labelKey: 'kt.type.hood600_1', shortKey: 'kt.short.hood', params: { doors: 1, connectionTop: 'confirmat' }, front: 'hood' },
  { key: 'hood-900-2', zone: 'wall', kind: 'szafka-pod-okap', w: 900, h: 700, d: 300, icon: '⌂', labelKey: 'kt.type.hood900_2', shortKey: 'kt.short.hood', params: { doors: 2, connectionTop: 'confirmat' }, front: 'hood' },
  // S237: szafka wisząca ze szklanymi skrzydłami (szkło 5 mm, zawiasy szklane, bez Ø35) + taśma LED w środku pod górną płytą.
  { key: 'wall-glass', zone: 'wall', kind: 'szafka-wiszaca', w: 600, h: 700, d: 320, icon: '🪟', labelKey: 'kt.type.wallGlass', shortKey: 'kt.short.wallGlass', params: { doors: 2, drawers: 0, shelfCount: 2, connectionTop: 'confirmat', glassFront: true, lightInside: true }, front: 'doors', glass: true }
];
const TYPE_MAP = {};
KITCHEN_TYPES.forEach((t) => { TYPE_MAP[t.key] = t; });
// S288: jednostka „pod zlew” (zwykła szafka z drzwiami albo szafka-kosz z wysuwanym frontem).
export function isSinkUnit(tp) { return !!(tp && (tp.key === 'sink' || tp.sinkUnit)); }

// ───────────────────────── Historia edycji (Cofnij/Ponów) ─────────────────────────
// Czysta logika stosów migawek (deep copy) — używana przez kreator i testy.
export const KITCHEN_HISTORY_LIMIT = 50;
const cloneRunData = (v) => JSON.parse(JSON.stringify(v));

export function createKitchenHistory(limit) {
  const max = Math.max(1, Number(limit) || KITCHEN_HISTORY_LIMIT);
  let undoStack = [];
  let redoStack = [];
  return {
    push(present) {
      if (present == null) return;
      undoStack.push(cloneRunData(present));
      if (undoStack.length > max) undoStack.shift();
      redoStack = [];
    },
    undo(present) {
      if (!undoStack.length) return null;
      if (present != null) {
        redoStack.push(cloneRunData(present));
        if (redoStack.length > max) redoStack.shift();
      }
      return undoStack.pop();
    },
    redo(present) {
      if (!redoStack.length) return null;
      if (present != null) {
        undoStack.push(cloneRunData(present));
        if (undoStack.length > max) undoStack.shift();
      }
      return redoStack.pop();
    },
    canUndo() { return undoStack.length > 0; },
    canRedo() { return redoStack.length > 0; },
    clear() { undoStack = []; redoStack = []; },
    sizes() { return { undo: undoStack.length, redo: redoStack.length }; }
  };
}

const runHistory = createKitchenHistory(KITCHEN_HISTORY_LIMIT);

function pushHistory() {
  const run = ensureKitchenRun();
  if (run) runHistory.push(run);
}

export function resetKitchenHistory() { runHistory.clear(); }
export function canKitchenUndo() { return runHistory.canUndo(); }
export function canKitchenRedo() { return runHistory.canRedo(); }
export function kitchenHistorySizes() { return runHistory.sizes(); }

function applyRunSnapshot(snap) {
  if (!snap || typeof snap !== 'object' || !store.state) return false;
  const st = store.state;
  const runs = ensureKitchenRuns();
  const copy = cloneRunData(snap);
  let idx = copy.id ? runs.findIndex((r) => r.id === copy.id) : -1;
  if (idx < 0) {
    const active = ensureKitchenRun();
    idx = active ? runs.indexOf(active) : 0;
    if (idx < 0) idx = 0;
    if (!copy.id) copy.id = (active && active.id) || store.newId('kr');
  }
  runs[idx] = copy;
  st.kitchenRun = copy;
  st.kitchenRunId = copy.id;
  ensureKitchenRun();
  return true;
}

// Materiał kuchni jest od razu aplikowany do grup w projekcie (jeśli kuchnia jest wstawiona),
// więc po cofnięciu/ponowieniu zmiany materiału trzeba zsynchronizować też projekt.
function syncHistoryMaterial(before, after) {
  if (!before || !after) return;
  if (before.material === after.material && before.bodyMaterial === after.bodyMaterial) return;
  const groups = ((store.state && store.state.groups) || []).filter((g) => g && g.kitchenRun);
  if (!groups.length) return;
  try { applyRunMaterial(after.material || after.bodyMaterial); } catch (e) {}
  ensureKitchenRun();
}

export function undoKitchen() {
  const run = ensureKitchenRun();
  if (!run) return false;
  const before = cloneRunData(run);
  const snap = runHistory.undo(before);
  if (!snap) return false;
  applyRunSnapshot(snap);
  syncHistoryMaterial(before, ensureKitchenRun());
  if (selectedId && !ensureKitchenRun().items.some((i) => i.id === selectedId)) selectedId = null;
  renderAll();
  return true;
}

export function redoKitchen() {
  const run = ensureKitchenRun();
  if (!run) return false;
  const before = cloneRunData(run);
  const snap = runHistory.redo(before);
  if (!snap) return false;
  applyRunSnapshot(snap);
  syncHistoryMaterial(before, ensureKitchenRun());
  if (selectedId && !ensureKitchenRun().items.some((i) => i.id === selectedId)) selectedId = null;
  renderAll();
  return true;
}

// Skrót klawiszowy obsługiwany tylko przy otwartym kreatorze (inaczej gra stara się appka).
export function handleKitchenHistoryKeydown(e) {
  if (!e || !(e.ctrlKey || e.metaKey) || e.altKey) return false;
  if (e._kitchenHistoryHandled) return true;
  const ov = $('overlay-kitchen');
  if (!ov) return false;
  if (ov.classList && ov.classList.contains && ov.classList.contains('hidden')) return false;
  const key = String(e.key || '').toLowerCase();
  const code = String(e.code || '');
  if (key === 'z' || code === 'KeyZ') {
    if (e.shiftKey) redoKitchen(); else undoKitchen();
    return true;
  }
  if (key === 'y' || code === 'KeyY') {
    redoKitchen();
    return true;
  }
  return false;
}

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
    topMaterial: topMat ? topMat.id : null,
    // S237: styl frontów (flat / shaker / milled), profil frezu (rect / diamond / arch) i wykończenie (mat / gloss).
    frontStyle: 'flat', frontProfile: 'rect', finish: 'mat',
    // S236: parametry wyspy/półwyspu (nieaktywne dla zwykłych ciągów ściennych).
    islandDepth: ISLAND_DEFAULT_DEPTH, islandOverhang: 0, rotation: 0, x: 0, z: 0,
    attachWall: 'back', islandHood: false, islandHoodWidth: 900, islandHoodBottom: 1600, islandHokers: 0, cornerRadius: 0,
    ...defaultBlatSettings(), blatJoint: 'butt'
  };
}

export function setKitchenRun(runData) {
  const s = store.state;
  if (!s) return null;
  runHistory.clear();
  if (!runData || typeof runData !== 'object') { delete s.kitchenRun; delete s.kitchenRuns; delete s.kitchenRunId; return null; }
  const copy = JSON.parse(JSON.stringify(runData));
  s.kitchenRun = copy;
  s.kitchenRuns = [copy];
  delete s.kitchenRunId;
  return ensureKitchenRun();
}

// S228: wiele ciągów kuchennych (L / U / cztery ściany) - każdy na innej ścianie.
// state.kitchenRuns = tablica ciągów; state.kitchenRun = ciąg aktualnie edytowany.
const KITCHEN_WALLS = ['back', 'front', 'left', 'right'];
export const CORNER_SIDES = {
  'back-left': [['back', 'start'], ['left', 'start']],
  'back-right': [['back', 'end'], ['right', 'end']],
  'front-left': [['front', 'end'], ['left', 'end']],
  'front-right': [['front', 'start'], ['right', 'start']]
};
const WALL_ADJACENT = { back: ['left', 'right'], left: ['back', 'front'], front: ['left', 'right'], right: ['back', 'front'] };

function normalizeRunFields(run, def) {
  if (!Array.isArray(run.items)) run.items = [];
  run.items = run.items.filter((it) => it && TYPE_MAP[it.type]);
  // S193: stare szafki pod okap miały domyślnie 360 mm (część z hoodFull). Teraz to normalna szafka wisząca 700 mm.
  run.items.forEach((it) => {
    const tp = TYPE_MAP[it.type];
    if (tp && tp.kind === 'szafka-pod-okap' && Number(it.height) === 360) it.height = tp.h;
    if (tp && isCornerKind(tp.kind) && !(Number(it.armB) > 0)) it.armB = cornerArmBDefault(tp);
    // S237: nieznane wartości stylu/profilu/wykończenia frontu — wracamy do dziedziczenia z ciągu.
    if (it.frontStyle != null && FRONT_STYLES.indexOf(it.frontStyle) < 0) delete it.frontStyle;
    if (it.frontProfile != null && FRONT_PROFILES.indexOf(it.frontProfile) < 0) delete it.frontProfile;
    if (it.finish != null && FRONT_FINISHES.indexOf(it.finish) < 0) delete it.finish;
  });
  const freeRun = run.wall === ISLAND_WALL || run.wall === PENINSULA_WALL;
  if (KITCHEN_WALLS.indexOf(run.wall) < 0 && !freeRun) run.wall = 'back';
  // S236: pola wyspy / półwyspu.
  run.islandDepth = normalizeIslandDepth(run.islandDepth, isPeninsulaRun(run) ? 900 : ISLAND_DEFAULT_DEPTH);
  run.islandOverhang = normalizeIslandOverhang(run.islandOverhang);
  run.rotation = normalizeIslandRotation(run.rotation);
  if (!Number.isFinite(Number(run.x))) run.x = 0;
  if (!Number.isFinite(Number(run.z))) run.z = 0;
  if (KITCHEN_WALLS.indexOf(run.attachWall) < 0) run.attachWall = 'back';
  run.islandHood = !!run.islandHood;
  run.islandHoodWidth = clampNum(run.islandHoodWidth, 900, 600, 1200);
  run.islandHoodBottom = clampNum(run.islandHoodBottom, 1600, 1200, 2200);
  run.islandHokers = clampNum(run.islandHokers, 0, 0, ISLAND_HOKER_MAX);
  run.cornerRadius = normalizeIslandCornerRadius(run.cornerRadius);
  if (!(Number(run.wallLength) > 0)) run.wallLength = isIslandRun(run) ? 1500 : wallInnerLen(isPeninsulaRun(run) ? run.attachWall : run.wall);
  if (!Number.isFinite(Number(run.offset))) run.offset = 0;
  run.alignEnd = !!run.alignEnd;
  if (!Number.isFinite(Number(run.upperOffset))) run.upperOffset = 0;
  if (!run.slope || typeof run.slope !== 'object') run.slope = def.slope;
  if (!Number.isFinite(Number(run.slope.low))) run.slope.low = def.slope.low;
  if (!Number.isFinite(Number(run.slope.high))) run.slope.high = def.slope.high;
  if (run.slope.side !== 'left' && run.slope.side !== 'right') run.slope.side = 'left';
  if (!Number.isFinite(Number(run.slope.start)) || Number(run.slope.start) < 0) run.slope.start = 0;
  if (!Number.isFinite(Number(run.slope.len)) || Number(run.slope.len) < 0) run.slope.len = 0;
  run.slope.enabled = !!run.slope.enabled;
  if (!(Number(run.ceilingHeight) > 0)) run.ceilingHeight = def.ceilingHeight;
  const mats = store.state.materials || [];
  if (!mats.some((m) => m.id === run.material)) run.material = mats.some((m) => m.id === run.bodyMaterial) ? run.bodyMaterial : def.material;
  if (!mats.some((m) => m.id === run.bodyMaterial)) run.bodyMaterial = run.material || def.bodyMaterial;
  if (!mats.some((m) => m.id === run.topMaterial)) run.topMaterial = def.topMaterial;
  // S234: presety blatu — grubość/krawędź oraz tryb L/U (pieces | monolith).
  run.blatPreset = normalizeBlatPreset(run.blatPreset);
  run.topThickness = normalizeBlatThickness(run.topThickness, run.blatPreset);
  run.blatEdge = normalizeBlatEdge(run.blatEdge);
  run.blatMode = normalizeBlatMode(run.blatMode);
  run.blatJoint = resolveBlatJoint(run);
  // S237: fronty — styl (flat/shaker/milled), profil frezu, wykończenie lakierem (mat/gloss).
  run.frontStyle = normalizeFrontStyle(run.frontStyle);
  run.frontProfile = normalizeFrontProfile(run.frontProfile);
  run.finish = normalizeFinish(run.finish) || 'mat';
  if (!run.id) run.id = store.newId('kr');
  return run;
}

export function ensureKitchenRuns() {
  const s = store.state;
  if (!s) return [];
  const def = defaultRun();
  if (!Array.isArray(s.kitchenRuns) || !s.kitchenRuns.length) {
    const legacy = (s.kitchenRun && typeof s.kitchenRun === 'object') ? s.kitchenRun : def;
    s.kitchenRuns = [legacy];
  }
  s.kitchenRuns = s.kitchenRuns.filter((r) => r && typeof r === 'object');
  if (!s.kitchenRuns.length) s.kitchenRuns = [def];
  const ids = new Set();
  s.kitchenRuns.forEach((r) => {
    normalizeRunFields(r, def);
    if (ids.has(r.id)) r.id = store.newId('kr');
    ids.add(r.id);
  });
  // Migracja starych projektów: grupy kuchni bez kitchenRunId należą do pierwszego ciągu.
  if (Array.isArray(s.groups)) {
    s.groups.forEach((g) => { if (g && g.kitchenRun && !g.kitchenRunId) g.kitchenRunId = s.kitchenRuns[0].id; });
  }
  let active = null;
  if (s.kitchenRun && s.kitchenRun.id) active = s.kitchenRuns.find((r) => r.id === s.kitchenRun.id) || null;
  if (!active && s.kitchenRunId) active = s.kitchenRuns.find((r) => r.id === s.kitchenRunId) || null;
  if (!active) active = s.kitchenRuns[0];
  s.kitchenRun = active;
  s.kitchenRunId = active.id;
  return s.kitchenRuns;
}

export function ensureKitchenRun() {
  const runs = ensureKitchenRuns();
  if (!runs || !runs.length) return null;
  return store.state.kitchenRun || runs[0];
}

export function getKitchenRun() { return ensureKitchenRun(); }
export function getKitchenRuns() { return ensureKitchenRuns(); }

export function setActiveKitchenRun(runId) {
  const s = store.state;
  if (!s) return null;
  const runs = ensureKitchenRuns();
  const r = runs.find((x) => x.id === runId);
  if (!r) return null;
  s.kitchenRun = r;
  s.kitchenRunId = r.id;
  selectedId = null;
  return r;
}

// S233: rodzaje szafek narożnych (900×900, narożna 128×60 z karuzelą, ślepy narożnik 68) — łączą się w róg tak samo.
export const CORNER128_KINDS = ['szafka-narozna-128', 'szafka-narozna-128-lemans', 'szafka-narozna-128-magic'];
export function isCorner128Kind(kind) { return CORNER128_KINDS.indexOf(kind) >= 0; }
export function isCornerKind(kind) { return kind === 'szafka-narozna' || CORNER128_KINDS.indexOf(kind) >= 0 || kind === 'szafka-slepy'; }
function cornerArmBDefault(tp) {
  if (tp && isCorner128Kind(tp.kind)) return CORNER_ARM128_DEFAULT;
  if (tp && tp.kind === 'szafka-slepy') return BLIND_ARM_DEFAULT;
  return CORNER_ARM_DEFAULT;
}
function cornerArmBMin(kind) { return kind === 'szafka-slepy' ? BLIND_ARM_MIN : CORNER_ARM_MIN; }
function cornerArmBOf(item, tp) { return clampNum(item && item.armB, cornerArmBDefault(tp), cornerArmBMin(tp && tp.kind), CORNER_ARM_MAX); }

function cornerArmsOfRun(run) {
  const lay = computeLayout(run);
  const off = Number(run.offset) || 0;
  const wl = Number(run.wallLength) || 0;
  const bases = lay.baseItems;
  const first = bases[0], last = bases[bases.length - 1];
  const isCorner = (b) => b && b.type && isCornerKind(b.type.kind);
  const startArm = (isCorner(first) && off + first.x0 <= 1) ? cornerArmBOf(first.item, first.type) : 0;
  const endArm = (isCorner(last) && wl > 0 && off + last.x1 >= wl - 1) ? cornerArmBOf(last.item, last.type) : 0;
  return { startArm, endArm };
}

// S233c: domyślna szafka w rogu = narożna 128×60 z karuzelą 3/4 (flush z frontami); 900×900 (LeMans/Magic) tylko ręcznie z palety.
export const AUTO_CORNER_KEY = 'corner-128';
export function makeCornerItem(armB) {
  const tp = TYPE_MAP[AUTO_CORNER_KEY];
  const b = clampNum(armB, cornerArmBDefault(tp), CORNER_ARM_MIN, CORNER_ARM_MAX);
  return { id: store.newId('k'), type: AUTO_CORNER_KEY, width: tp.w, height: tp.h, depth: tp.d, armB: b };
}
function layoutOff(run) { return run && run.alignEnd ? 0 : (Number(run && run.offset) || 0); }
// S233d: która połowa frontu narożnej 128×60 ma skrzydło (druga to stały front). Skrzydło jest po stronie
// ODDALONEJ od narożnika — strona przy narożniku jest zasłonięta przez sąsiedni ciąg.
export function corner128DoorSide(run, lay, b) {
  if (!run || !b) return 'right';
  if (b.item && (b.item.doorSide === 'left' || b.item.doorSide === 'right')) return b.item.doorSide;
  const bases = (lay && lay.baseItems) || [];
  const off = layoutOff(run), wl = Number(run.wallLength) || 0;
  const atStart = bases[0] === b && off + b.x0 <= 1;
  const atEnd = bases[bases.length - 1] === b && wl > 0 && off + b.x1 >= wl - 1;
  const alongPlus = (run.wall === 'back' || run.wall === 'front'); // lokalne +x → rosnące s wzdłuż ściany
  if (atStart) return alongPlus ? 'right' : 'left';
  if (atEnd) return alongPlus ? 'left' : 'right';
  return 'right';
}
// S228b: szafka narozna przy wskazanym koncu ciagu (null gdy brak).
function cornerArmAt(run, end) {
  if (!run) return null;
  const lay = computeLayout(run);
  const bases = lay.baseItems;
  if (!bases.length) return null;
  const b = end === 'start' ? bases[0] : bases[bases.length - 1];
  if (!b || !b.type || !isCornerKind(b.type.kind)) return null;
  const off = layoutOff(run);
  const wl = Number(run.wallLength) || 0;
  const atCorner = end === 'start' ? (off + b.x0 <= 1) : (wl > 0 && off + b.x1 >= wl - 1);
  if (!atCorner) return null;
  return { armA: b.width, armB: cornerArmBOf(b.item, b.type) };
}

// S228b: przy dodawaniu ciagu na sasiedniej scianie upewnia sie, ze styk ma szafke narozna
// (wstawia do biezacego ciagu, jesli go brak) i ustawia odsuniecie nowego ciagu = drugie ramie.
// S236: nowy ciąg wolnostojący (wyspa) — domyślnie na środku pokoju, 1500×600, blat 4-stronny.
export function addIslandRun(opts) {
  const s = store.state;
  if (!s) return null;
  const cur = ensureKitchenRun();
  const runs = ensureKitchenRuns();
  const opt = opts || {};
  const nr = defaultRun();
  nr.id = store.newId('kr');
  nr.wall = ISLAND_WALL;
  nr.wallLength = Number(opt.length || opt.wallLength) > 0 ? Number(opt.length || opt.wallLength) : 1500;
  nr.islandDepth = normalizeIslandDepth(opt.depth, ISLAND_DEFAULT_DEPTH);
  nr.islandOverhang = normalizeIslandOverhang(opt.overhang);
  nr.rotation = normalizeIslandRotation(opt.rotation);
  nr.x = Number.isFinite(Number(opt.x)) ? Number(opt.x) : 0;
  nr.z = Number.isFinite(Number(opt.z)) ? Number(opt.z) : 0;
  nr.islandHood = !!opt.hood;
  nr.islandHoodWidth = clampNum(opt.hoodWidth, 900, 600, 1200);
  nr.islandHoodBottom = clampNum(opt.hoodBottom, 1600, 1200, 2200);
  nr.islandHokers = clampNum(opt.hokers, 0, 0, ISLAND_HOKER_MAX);
  nr.cornerRadius = normalizeIslandCornerRadius(opt.cornerRadius);
  nr.items = [];
  nr.offset = 0;
  nr.upperOffset = 0;
  nr.alignEnd = false;
  nr.ceilingHeight = cur.ceilingHeight || nr.ceilingHeight;
  nr.material = cur.material || nr.material;
  nr.bodyMaterial = cur.bodyMaterial || nr.bodyMaterial;
  nr.topMaterial = cur.topMaterial || nr.topMaterial;
  nr.blatMode = normalizeBlatMode(cur.blatMode);
  nr.blatPreset = normalizeBlatPreset(cur.blatPreset);
  nr.topThickness = normalizeBlatThickness(cur.topThickness, nr.blatPreset);
  nr.blatEdge = normalizeBlatEdge(cur.blatEdge);
  runs.push(nr);
  s.kitchenRun = nr;
  s.kitchenRunId = nr.id;
  selectedId = null;
  return nr;
}

// S236: półwysep = ciąg odchodzący prostopadle od ściany (wall = 'peninsula', attachWall + offset).
export function addPeninsulaRun(opts) {
  const s = store.state;
  if (!s) return null;
  const cur = ensureKitchenRun();
  const runs = ensureKitchenRuns();
  const opt = opts || {};
  const used = new Set(runs.filter((r) => isPeninsulaRun(r)).map((r) => r.attachWall));
  let attach = opt.attachWall;
  if (KITCHEN_WALLS.indexOf(attach) < 0 || used.has(attach)) {
    attach = (KITCHEN_WALLS.indexOf(cur.wall) >= 0 ? cur.wall : null) || KITCHEN_WALLS.find((w) => !used.has(w)) || 'back';
  }
  const nr = defaultRun();
  nr.id = store.newId('kr');
  nr.wall = PENINSULA_WALL;
  nr.attachWall = attach;
  nr.wallLength = wallInnerLen(attach);
  nr.islandDepth = normalizeIslandDepth(opt.depth, 900);
  nr.islandOverhang = normalizeIslandOverhang(opt.overhang);
  nr.offset = Number.isFinite(Number(opt.offset)) ? Math.max(0, Number(opt.offset)) : 0;
  nr.islandHood = false;
  nr.islandHokers = clampNum(opt.hokers, 0, 0, ISLAND_HOKER_MAX);
  nr.cornerRadius = normalizeIslandCornerRadius(opt.cornerRadius);
  nr.items = [];
  nr.upperOffset = 0;
  nr.alignEnd = false;
  nr.ceilingHeight = cur.ceilingHeight || nr.ceilingHeight;
  nr.material = cur.material || nr.material;
  nr.bodyMaterial = cur.bodyMaterial || nr.bodyMaterial;
  nr.topMaterial = cur.topMaterial || nr.topMaterial;
  nr.blatMode = normalizeBlatMode(cur.blatMode);
  nr.blatPreset = normalizeBlatPreset(cur.blatPreset);
  nr.topThickness = normalizeBlatThickness(cur.topThickness, nr.blatPreset);
  nr.blatEdge = normalizeBlatEdge(cur.blatEdge);
  runs.push(nr);
  s.kitchenRun = nr;
  s.kitchenRunId = nr.id;
  selectedId = null;
  return nr;
}

export function addKitchenRun(opts) {
  const s = store.state;
  if (!s) return null;
  if (opts && (opts.kind === 'island' || opts.wall === ISLAND_WALL)) return addIslandRun(opts);
  if (opts && (opts.kind === 'peninsula' || opts.wall === PENINSULA_WALL)) return addPeninsulaRun(opts);
  const runs = ensureKitchenRuns();
  const cur = ensureKitchenRun();
  const used = new Set(runs.filter((r) => KITCHEN_WALLS.indexOf(r.wall) >= 0).map((r) => r.wall));
  if (used.size >= KITCHEN_WALLS.length) return null;
  let wall = opts && opts.wall;
  if (!wall || KITCHEN_WALLS.indexOf(wall) < 0 || used.has(wall)) {
    wall = (WALL_ADJACENT[cur.wall] || KITCHEN_WALLS).find((w) => !used.has(w)) || KITCHEN_WALLS.find((w) => !used.has(w));
  }
  if (!wall) return null;
  const nr = defaultRun();
  nr.id = store.newId('kr');
  nr.wall = wall;
  nr.wallLength = wallInnerLen(wall);
  nr.items = [];
  nr.ceilingHeight = cur.ceilingHeight || nr.ceilingHeight;
  nr.material = cur.material || nr.material;
  nr.bodyMaterial = cur.bodyMaterial || nr.bodyMaterial;
  nr.topMaterial = cur.topMaterial || nr.topMaterial;
  nr.blatMode = normalizeBlatMode(cur.blatMode);
  nr.blatPreset = normalizeBlatPreset(cur.blatPreset);
  nr.topThickness = normalizeBlatThickness(cur.topThickness, nr.blatPreset);
  nr.blatEdge = normalizeBlatEdge(cur.blatEdge);
  // S228b: styk ciagow = szafka narozna + odsuniecie nowego ciagu = drugie ramie.
  let arm = 0;
  let curModified = false;
  let newSideEnd = null;
  Object.keys(CORNER_SIDES).forEach((cid) => {
    const sides = CORNER_SIDES[cid];
    const curSide = sides.find(([w]) => w === cur.wall);
    const newS = sides.find(([w]) => w === wall);
    if (!curSide || !newS) return;
    newSideEnd = newS[1];
    let ca = cornerArmAt(cur, curSide[1]);
    if (!ca && cur.items && cur.items.length) {
      const lay = computeLayout(cur);
      const bases = lay.baseItems;
      const off = layoutOff(cur);
      const wl = Number(cur.wallLength) || 0;
      const touch = curSide[1] === 'start'
        ? (off + bases[0].x0 <= 1)
        : (wl > 0 && off + bases[bases.length - 1].x1 >= wl - 1);
      if (touch) {
        // S233c: w rogu staje narożna 128×60 (korpus 1280×600), a nie klocek 900×900
        const item = makeCornerItem(cornerArmBDefault(TYPE_MAP[AUTO_CORNER_KEY]));
        const cornerW = TYPE_MAP[AUTO_CORNER_KEY].w;
        if (curSide[1] === 'start') {
          cur.items.unshift(item);
        } else {
          cur.items.push(item);
          if (cur.alignEnd) { /* kotwica na koncu - bez zmian */ }
          else if ((Number(cur.offset) || 0) >= cornerW) cur.offset = (Number(cur.offset) || 0) - cornerW;
          else { cur.alignEnd = true; cur.offset = 0; }
        }
        ca = { armA: cornerW, armB: item.armB };
        curModified = true;
      }
    }
    if (ca) arm = Math.max(arm, ca.armB);
  });
  let off = 0;
  if (arm) {
    if (newSideEnd === 'start') { nr.alignEnd = false; off = arm; }
    else { nr.alignEnd = true; off = arm; }
  } else if (newSideEnd === 'end') {
    nr.alignEnd = true;
    off = 0;
  }
  nr.offset = off;
  nr.offset = off;
  s.kitchenRuns.push(nr);
  s.kitchenRun = nr;
  s.kitchenRunId = nr.id;
  selectedId = null;
  // Jesli auto-wstawiona narozna zmienila poprzedni ciag, odswiez go w projekcie (jesli byl juz wstawiony).
  if (curModified && (store.state.groups || []).some((g) => g && g.kitchenRun && g.kitchenRunId === cur.id)) {
    s.kitchenRun = cur; s.kitchenRunId = cur.id;
    try { insertKitchenIntoProject({ silent: true, pushUndo: false }); } catch (e) {}
    s.kitchenRun = nr; s.kitchenRunId = nr.id;
  }
  return nr;
}

export function removeRunGroups(runId) {
  const s = store.state;
  if (!s || !runId) return 0;
  const gids = new Set((s.groups || []).filter((g) => g && g.kitchenRun && g.kitchenRunId === runId).map((g) => g.id));
  if (!gids.size) return 0;
  const removedIds = new Set((s.elements || []).filter((e) => e.groupId && gids.has(e.groupId)).map((e) => e.id));
  s.elements = (s.elements || []).filter((e) => !(e.groupId && gids.has(e.groupId)));
  s.groups = (s.groups || []).filter((g) => !gids.has(g.id));
  s.elements = s.elements.filter((e) => {
    if (e.type !== 'confirmat' && e.type !== 'eccentric' && e.type !== 'through') return true;
    if (!e.panelIds || !e.panelIds.length) return true;
    return !e.panelIds.some((pid) => removedIds.has(pid));
  });
  return gids.size;
}

export function removeActiveKitchenRun() {
  const s = store.state;
  if (!s) return false;
  const cur = ensureKitchenRun();
  const runs = ensureKitchenRuns();
  if (!cur || runs.length <= 1) return false;
  const idx = runs.indexOf(cur);
  removeRunGroups(cur.id);
  runs.splice(idx, 1);
  const next = runs[Math.min(idx, runs.length - 1)];
  s.kitchenRun = next;
  s.kitchenRunId = next.id;
  selectedId = null;
  try { if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange(); } catch (e) {}
  renderAll();
  return true;
}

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
  const allRuns = ensureKitchenRuns();
  const activeRun = ensureKitchenRun();
  const groups = ((store.state && store.state.groups) || []).filter((g) => g && g.kitchenRun && (!runId || g.id === runId || g.kitchenItemId === runId) && (runId || allRuns.length <= 1 || g.kitchenRunId === activeRun.id));
  if (!groups.length) return 0;
  const byId = new Map(groups.map((g) => [g.id, g]));
  let changed = 0;
  ((store.state && store.state.elements) || []).forEach((el) => {
    if (!el || !el.groupId) return;
    const grp = byId.get(el.groupId);
    if (!grp) return;
    if (grp.kitchenPart === 'countertop') return; // blat ma własny materiał (topMaterial)
    if (el.type === 'appliance' && (el.appliance === 'fridgebuilt' || el.appliance === 'fridge-under')) {
      // fronty lodówki do zabudowy biorą materiał kuchni (dekoracja w niszy obudowy)
      let ch = false;
      if (el.materialId !== matId) { el.materialId = matId; ch = true; }
      if (el.frontMaterial != null && el.frontMaterial !== matId) { el.frontMaterial = matId; ch = true; }
      if (el.mat != null && el.mat !== matId) { el.mat = matId; ch = true; }
      if (ch) changed++;
      return;
    }
    if (['panel', 'door', 'drawer', 'frame'].indexOf(el.type) < 0) return;
    if (el.glassFront) return; // S237: szklane skrzydła (wall-glass) zostają szkłem — zmiana materiału frontów ich nie dotyczy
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
  const topT = counterMetrics(run).thickness;
  const counterTop = PLINTH_H + baseCarcass + topT; // 100 + 720 + 38 = 858 (drewno 40 -> 860, kamień 20 -> 840)
  const wallToCeiling = Math.max(150, ceiling - WALL_BASE_Y);
  const tallToCeiling = Math.max(900, ceiling);
  return {
    ceiling, plinth: PLINTH_H, baseCarcass, counterThickness: topT, counterTop,
    counterMin: 850, counterMax: 900,
    wall: { min: 600, max: 900, baseY: WALL_BASE_Y, toCeiling: wallToCeiling, suggested: Math.max(600, Math.min(900, wallToCeiling)) },
    tall: { min: 2100, max: 2200, toCeiling: tallToCeiling, suggested: Math.max(2100, Math.min(2200, tallToCeiling)) }
  };
}

// S229: ostatnia wybrana konfiguracja AGD słupka — w localStorage, podpowiadana przy kolejnym słupku.
export const AGD_CONFIG_STORAGE_KEY = 'stolarz-agd-config';
export const AGD_CONFIG_VALUES = ['oven', 'oven+microwave', 'oven+microwave+warmer', 'microwave'];
export function loadLastAgdConfig(storage) {
  try {
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const raw = st && st.getItem ? st.getItem(AGD_CONFIG_STORAGE_KEY) : null;
    return templates.normalizeTallOvenConfig(raw || 'oven');
  } catch (e) { return 'oven'; }
}
export function rememberAgdConfig(v, storage) {
  try {
    const cfg = templates.normalizeTallOvenConfig(v);
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (st && st.setItem) st.setItem(AGD_CONFIG_STORAGE_KEY, cfg);
    return cfg;
  } catch (e) { return templates.normalizeTallOvenConfig(v); }
}
// Etykiety opcji Konfiguracja AGD z czytelnymi wysokosciami stref (mm od podlogi) dla danego slupka.
export function agdConfigOptions(height, cur) {
  const top = height || 2100;
  const mkOpt = (val, labelKey) => {
    const sl = templates.tallOvenSlots(top, val);
    const rng = (a, b) => fmt(sl[a]) + '–' + fmt(sl[b]);
    const parts = [];
    if (sl.ovenBottom != null) parts.push(rng('ovenBottom', 'ovenTop'));
    if (sl.mwBottom != null) parts.push(rng('mwBottom', 'mwTop'));
    if (sl.warmerBottom != null) parts.push(rng('warmerBottom', 'warmerTop'));
    return { value: val, label: T(labelKey) + ' (' + parts.join(' + ') + ' mm)' };
  };
  return [
    mkOpt('oven', 'kt.agdConfig.oven'),
    mkOpt('oven+microwave', 'kt.agdConfig.ovenMicrowave'),
    mkOpt('oven+microwave+warmer', 'kt.agdConfig.ovenMicrowaveWarmer'),
    mkOpt('microwave', 'kt.agdConfig.microwave')
  ];
}
function makeItem(typeKey) {
  const tp = TYPE_MAP[typeKey];
  const it = { id: store.newId('k'), type: typeKey, width: tp.w, height: tp.h, depth: tp.d };
  if (tp.params && tp.params.doors != null) it.doors = tp.params.doors;
  if (tp.kind === 'szafka-pod-okap') it.hood = true;
  if (tp.key === 'oven') it.agd = true;
  if (tp.ovenTower) it.agdConfig = loadLastAgdConfig();
  if (isSinkUnit(tp)) it.sinkDecor = true;
  if (isCornerKind(tp.kind)) it.armB = cornerArmBDefault(tp);
  return it;
}
function itemDims(item, roomH) {
  const tp = TYPE_MAP[item.type];
  const w = clampNum(item.width, tp.w, 100, 3000);
  const rh = Number(roomH) || Number(store.room && store.room.height) || 2500;
  const maxWallH = Math.max(150, rh - WALL_BASE_Y);
  const maxH = tp.tall ? 4500 : (tp.counterOnly ? 38 : (isUndercounter(tp) ? 820 : (tp.zone === 'wall' ? maxWallH : BASE_MAX_H)));
  const minH = tp.tall ? 900 : (tp.counterOnly ? 38 : (isUndercounter(tp) ? 600 : (tp.zone === 'wall' ? 150 : 300)));
  const h = clampNum(item.height, tp.h, minH, maxH);
  const d = clampNum(item.depth, tp.d, 150, 1200);
  return { w, h, d, tp };
}
// S193: hoodFull (dwa rzędy frontów do sufitu) wycofane — flaga jest ignorowana, szafka ma jeden rząd jak szafka wisząca.
function isHoodFull() {
  return false;
}
export function hoodFullHeight(roomH) {
  return Math.max(150, Math.round((Number(roomH) || 2500) - WALL_BASE_Y));
}
function isCounterSupport(tp) { return tp && tp.zone === 'base' && !tp.tall; }
function isUndercounter(tp) { return !!(tp && (tp.undercounter || tp.key === 'dishwasher' || tp.key === 'dishwasher-450' || tp.key === 'fridge-under')); }
// S295: słupek/wysoka (type tall) stoi na takich samych nóżkach i cokole jak szafki dolne
// (wcześniej stał na podłodze bez nóżek i bez cokołu).
function isPlinthSupport(tp) { return tp && tp.zone === 'base' && !tp.counterOnly && !isUndercounter(tp) && (!tp.tall || tp.key === 'tall'); }

// S295: strona zawiasów skrzydeł lodówki do zabudowy w ciągu — otwierają się w stronę wolną od sąsiadów
// (lodówka na końcu ciągu po prawej: zawiasy po prawej, uchwyt od strony ciągu); item.doorOpenDir nadpisuje.
function fridgeHingeSide(baseItem, lay, item) {
  if (item && (item.doorOpenDir === 'left' || item.doorOpenDir === 'right')) return item.doorOpenDir;
  const me = baseItem && baseItem.item ? baseItem.item.id : null;
  const others = ((lay && lay.baseItems) || []).filter((b) => b && b.item && b.item.id !== me && !b.counterOnly);
  const leftN = others.some((b) => Math.abs(b.x1 - baseItem.x0) < 2);
  const rightN = others.some((b) => Math.abs(b.x0 - baseItem.x1) < 2);
  if (rightN && !leftN) return 'left';
  return 'right';
}

// Układ ciągu: pozycje poziome, wysokości efektywne (ze skosem), przebiegi blatu i cokołu.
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
      tall: !!d.tp.tall, counterOnly: !!d.tp.counterOnly,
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
    const full = false;
    const nomH = d.h;
    const wanted = uCur;
    let x0 = wanted;
    // S139: szafki wiszace (i okap) omijaja slupek/lodowke (pelna wysokosc) - przeskok za kolizje.
    for (let guard = 0; guard <= tallRanges.length; guard++) {
      const hit = tallRanges.find((t) => x0 < t.x1 - 0.5 && x0 + d.w > t.x0 + 0.5);
      if (!hit) break;
      x0 = hit.x1;
    }
    const shifted = x0 > wanted + 0.5;
    if (shifted) wallSkippedTall = true;
    const x1 = x0 + d.w;
    uCur = x1;
    wallItems.push({ item: it, type: d.tp, num: numOf.get(it.id), x0, x1, width: d.w, height: nomH, depth: d.d, effH: nomH, hoodFull: full, shiftedByTall: shifted });
  });
  const upperLen = upper.length ? uCur - upperStart : 0;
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

  const maxWallEffH = wallItems.reduce((m, w) => Math.max(m, w.effH), 0);
  const maxBaseTop = baseItems.filter((b) => !b.tall && !b.counterOnly).reduce((m, b) => Math.max(m, b.bodyTop), 0);
  const hasTall = baseItems.some((b) => b.tall);
  const tallBase = baseItems.filter((b) => b.tall);
  let warnTallOverlap = false;
  wallItems.forEach((w) => {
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
    const x0 = w.x0 + off, x1 = w.x1 + off;
    const y0 = WALL_BASE_Y, y1 = WALL_BASE_Y + Math.max(0, w.effH);
    openings.forEach((op) => {
      if (hit(x0, x1, y0, y1, op)) out.push({ itemId: w.item.id, num: w.num, zone: 'upper', openingId: op.id, openingType: op.type });
    });
  });
  lay.baseItems.forEach((b) => {
    if (b.counterOnly) return;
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
  drawers: ['szuflady', 'szuflada', 'drawers', 'szuflad'],
  sink: ['zlew', 'zlewozmywak', 'umywalka', 'sink'],
  'waste-sink': ['zlew', 'kosz', 'smieci', 'śmieci', 'wysuwany', 'segregacja', 'sink', 'waste'],
  oven: ['piekarnik', 'oven', 'agd'],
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
  'hood-900': ['okap', 'hood']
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

// Podglad calego U/L w 2D (plan z gory): wszystkie ciagi + otwory, klik przelacza ciag.
export function buildRunsOverviewSVG(runsArg, activeId, roomArg) {
  const runs = Array.isArray(runsArg) ? runsArg : ensureKitchenRuns();
  const room = roomArg || store.room || {};
  const W = Math.max(1200, Number(room.width) || 3000);
  const D = Math.max(1200, Number(room.depth) || 4000);
  const P = 240;
  const vbW = W + P * 2, vbH = D + P * 2;
  const X = (x) => P + x, Z = (z) => P + z;
  const out = [];
  out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + vbW + ' ' + vbH + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(T('kt.overviewTitle')) + '">');
  out.push('<rect x="' + P + '" y="' + P + '" width="' + W + '" height="' + D + '" fill="#1b1e25" stroke="#6b7280" stroke-width="24"/>');
  (store.openings || []).forEach((o) => {
    if (!o || o.type === 'roof' || openingGeom.WALL_KEYS.indexOf(o.wall) < 0) return;
    const L = openingGeom.wallLen(o.wall, room);
    if (!(L > 0)) return;
    const b = openingGeom.openingBounds(o, room);
    if (o.wall === 'back') out.push('<line x1="' + r2(X(b.start)) + '" y1="' + P + '" x2="' + r2(X(b.end)) + '" y2="' + P + '" stroke="#93c5fd" stroke-width="30"/>');
    else if (o.wall === 'front') out.push('<line x1="' + r2(X(b.start)) + '" y1="' + (P + D) + '" x2="' + r2(X(b.end)) + '" y2="' + (P + D) + '" stroke="#93c5fd" stroke-width="30"/>');
    else if (o.wall === 'left') out.push('<line x1="' + P + '" y1="' + r2(Z(b.start)) + '" x2="' + P + '" y2="' + r2(Z(b.end)) + '" stroke="#93c5fd" stroke-width="30"/>');
    else out.push('<line x1="' + (P + W) + '" y1="' + r2(Z(b.start)) + '" x2="' + (P + W) + '" y2="' + r2(Z(b.end)) + '" stroke="#93c5fd" stroke-width="30"/>');
  });
  const fs = Math.round(Math.min(W, D) * 0.052);
  // S239: obrys blatu wyspy z zaokrąglonymi narożnikami (promień w mm, w układzie lokalnym wyspy).
  const roundedTopPath = (w2p, len, depth, rad) => {
    const rr = Math.max(0, Math.min(rad, len / 2, depth / 2));
    const pt = (s, d) => { const p = w2p(s, d); return r2(p.x) + ',' + r2(p.y); };
    if (rr < 0.5) return 'M ' + pt(0, 0) + ' L ' + pt(len, 0) + ' L ' + pt(len, depth) + ' L ' + pt(0, depth) + ' Z';
    return 'M ' + pt(rr, 0) + ' L ' + pt(len - rr, 0) + ' Q ' + pt(len, 0) + ' ' + pt(len, rr) +
      ' L ' + pt(len, depth - rr) + ' Q ' + pt(len, depth) + ' ' + pt(len - rr, depth) +
      ' L ' + pt(rr, depth) + ' Q ' + pt(0, depth) + ' ' + pt(0, depth - rr) +
      ' L ' + pt(0, rr) + ' Q ' + pt(0, 0) + ' ' + pt(rr, 0) + ' Z';
  };
  runs.forEach((r, idx) => {
    const lay = computeLayout(r);
    if (isFreeRun(r)) {
      // S236: wyspa / półwysep na planie 2D — osobny blok (blat z przedłużeniem + korpusy + moduły + hokery).
      const g = runGeom(r, W, D, lay);
      const len = Math.max(0, lay.lowerLen);
      const topD = islandTopDepth(r);
      const off = planOffsetOf(r, lay);
      const w2p = (s, d) => ({ x: X(g.ox + g.ux * (off + s) + g.nx * d + W / 2), y: Z(g.oz + g.uz * (off + s) + g.nz * d + D / 2) });
      const poly = (s0, s1, d0, d1) => [[s0, d0], [s1, d0], [s1, d1], [s0, d1]].map(([s, d]) => { const p = w2p(s, d); return r2(p.x) + ',' + r2(p.y); }).join(' ');
      const col = r.id === activeId ? '#e0a33b' : '#94a3b8';
      const count = (r.items || []).length;
      const center = w2p(len / 2, topD / 2);
      const bodyD = normalizeIslandDepth(r.islandDepth, ISLAND_DEFAULT_DEPTH);
      const cornerR = normalizeIslandCornerRadius(r.cornerRadius);
      out.push('<g class="kt-ov-run kt-ov-free ' + (isIslandRun(r) ? 'kt-ov-island' : 'kt-ov-peninsula') + (r.id === activeId ? ' kt-ov-active' : '') + '" data-kt-run="' + esc(r.id) + '" data-wall="' + esc(r.wall) + '" data-len="' + Math.round(len) + '" data-count="' + count + '" data-depth="' + Math.round(topD) + '" data-corner-radius="' + cornerR + '" data-rotation="' + (isIslandRun(r) ? normalizeIslandRotation(r.rotation) : 0) + '">');
      out.push('<title>' + esc((idx + 1) + '. ' + T(isIslandRun(r) ? 'kt.runIsland' : 'kt.runPeninsula') + ' — ' + fmt(len) + '×' + fmt(topD) + ' mm, ' + count) + '</title>');
      if (cornerR > 0) out.push('<path class="kt-ov-top" d="' + roundedTopPath(w2p, len, topD, cornerR) + '" fill="' + col + '" fill-opacity="0.30" stroke="' + col + '" stroke-width="14" stroke-linejoin="round" data-corner-radius="' + cornerR + '"/>');
      else out.push('<polygon class="kt-ov-top" points="' + poly(0, len, 0, topD) + '" fill="' + col + '" fill-opacity="0.30" stroke="' + col + '" stroke-width="14" stroke-linejoin="round"/>');
      out.push('<polygon class="kt-ov-body" points="' + poly(0, len, 0, bodyD) + '" fill="' + col + '" fill-opacity="0.55" stroke="' + col + '" stroke-width="10"/>');
      lay.baseItems.forEach((b) => {
        const p1 = w2p(b.x0, 0), p2 = w2p(b.x0, bodyD);
        out.push('<line x1="' + r2(p1.x) + '" y1="' + r2(p1.y) + '" x2="' + r2(p2.x) + '" y2="' + r2(p2.y) + '" stroke="#1b1e25" stroke-width="6" stroke-opacity="0.55"/>');
      });
      const nh = clampNum(r.islandHokers, 0, 0, ISLAND_HOKER_MAX);
      const ov = normalizeIslandOverhang(r.islandOverhang);
      for (let i = 0; i < nh; i++) {
        const s = (len * (i + 0.5)) / nh;
        const hp = w2p(s, ov >= 300 ? topD - Math.min(200, ov / 2) : bodyD + 200);
        out.push('<circle class="kt-ov-hoker" cx="' + r2(hp.x) + '" cy="' + r2(hp.y) + '" r="' + r2(Math.max(40, fs * 0.5)) + '" fill="none" stroke="' + col + '" stroke-width="10"/>');
      }
      out.push('<text x="' + r2(center.x) + '" y="' + r2(center.y + fs * 0.35) + '" font-size="' + fs + '" font-family="' + "'Segoe UI', Arial, sans-serif" + '" font-weight="' + (r.id === activeId ? 700 : 500) + '" fill="' + col + '" text-anchor="middle">' + esc((idx + 1) + '. ' + fmt(len) + '×' + fmt(topD)) + '</text>');
      out.push('</g>');
      return;
    }
    const len = Math.max(0, lay.totalRun);
    const WL = openingGeom.wallLen(r.wall, room);
    const wallLen = WL > 0 ? WL : (Number(r.wallLength) || (r.wall === 'left' || r.wall === 'right' ? D : W));
    const offRaw = Math.max(0, Number(r.offset) || 0);
    const off = r.alignEnd ? Math.max(0, wallLen - len - offRaw) : offRaw;
    const col = r.id === activeId ? '#e0a33b' : '#94a3b8';
    let x1, y1, x2, y2, lx, ly;
    if (r.wall === 'back') { x1 = X(off); y1 = P; x2 = X(off + len); y2 = P; lx = (x1 + x2) / 2; ly = P + 170; }
    else if (r.wall === 'front') { x1 = X(off); y1 = P + D; x2 = X(off + len); y2 = P + D; lx = (x1 + x2) / 2; ly = P + D - 110; }
    else if (r.wall === 'left') { x1 = P; y1 = Z(off); x2 = P; y2 = Z(off + len); lx = P + 190; ly = (y1 + y2) / 2; }
    else { x1 = P + W; y1 = Z(off); x2 = P + W; y2 = Z(off + len); lx = P + W - 190; ly = (y1 + y2) / 2; }
    const count = (r.items || []).length;
    out.push('<g class="kt-ov-run' + (r.id === activeId ? ' kt-ov-active' : '') + '" data-kt-run="' + esc(r.id) + '" data-wall="' + esc(r.wall) + '" data-len="' + Math.round(len) + '" data-count="' + count + '">');
    out.push('<title>' + esc((idx + 1) + '. ' + T('room.wall.' + r.wall) + ' — ' + fmt(len) + ' mm, ' + count) + '</title>');
    if (len > 0) out.push('<line x1="' + r2(x1) + '" y1="' + r2(y1) + '" x2="' + r2(x2) + '" y2="' + r2(y2) + '" stroke="' + col + '" stroke-width="120" stroke-linecap="butt"/>');
    out.push('<text x="' + r2(lx) + '" y="' + r2(ly + 28) + '" font-size="' + fs + '" font-family="\'Segoe UI\', Arial, sans-serif" font-weight="' + (r.id === activeId ? 700 : 500) + '" fill="' + col + '" text-anchor="middle">' + esc((idx + 1) + '. ' + (len > 0 ? fmt(len) + ' mm' : '—')) + '</text>');
    out.push('</g>');
  });
  // S234/S234c: blat L/U jako komplet — obrys monolitu i proste łączenia 90° na planie (A-B, B-C…).
  try {
    const activeRun = runs.find((r) => r && r.id === activeId) || runs[0];
    if (activeRun && normalizeBlatMode(activeRun.blatMode) !== 'pieces') {
      const lay0 = computeLayout(activeRun);
      const plan0 = buildCountertopPlan(runs, activeRun, lay0);
      if (plan0 && (plan0.shape === 'L' || plan0.shape === 'U') && plan0.joints && plan0.joints.length) {
        const pX = (x) => X(x + W / 2 - WALL_T), pZ = (z) => Z(z + D / 2 - WALL_T);
        // S234b: wszystkie pętle monolitu (także odcinki odcięte słupkiem) — bez dziury w Rzucie.
        const loops0 = (plan0.loops && plan0.loops.length) ? plan0.loops : [{ polyWorld: plan0.polyWorld }];
        out.push('<g class="kt-ov-blat" data-monolith="1" data-shape="' + esc(plan0.shape) + '" data-joints="' + esc(plan0.joints.map((j) => j.id).join(',')) + '" data-loops="' + loops0.length + '">');
        loops0.forEach((lp, li) => {
          const pts = (lp.polyWorld || []).map((p) => r2(pX(p.x)) + ',' + r2(pZ(p.z))).join(' ');
          out.push('<polygon class="kt-ov-blat-loop" data-loop="' + li + '" points="' + pts + '" fill="rgba(224,163,59,0.22)" stroke="#e0a33b" stroke-width="14" stroke-linejoin="round"/>');
        });
        plan0.joints.forEach((j) => {
          const x1 = pX(j.x1), z1 = pZ(j.z1), x2 = pX(j.x2), z2 = pZ(j.z2);
          out.push('<line class="kt-ov-joint" data-joint="' + esc(j.id) + '" data-angle="' + j.angle + '" data-kind="' + esc(j.kind || 'butt') + '" x1="' + r2(x1) + '" y1="' + r2(z1) + '" x2="' + r2(x2) + '" y2="' + r2(z2) + '" stroke="#b45309" stroke-width="16" stroke-dasharray="34 18" stroke-linecap="round"/>');
          out.push('<text x="' + r2((x1 + x2) / 2) + '" y="' + r2((z1 + z2) / 2 - 26) + '" font-size="' + Math.round(fs * 0.8) + '" font-family="' + "'Segoe UI', Arial, sans-serif" + '" font-weight="700" fill="#7c4a03" text-anchor="middle">' + esc(j.id + ' ' + j.angle + '°') + '</text>');
        });
        out.push('</g>');
      }
    }
  } catch (e) {}
  out.push('</svg>');
  return out.join('');
}

// ───────────────────────── Rysunek elewacji (SVG, mm) ─────────────────────────

// Drzwi szafki: z parametru elementu albo z typu (1/2). S158: podnosnik = jeden front uchylny (HF: dwa fronty).
export function itemDoors(item, tp) {
  if (normalizeLift(item && item.lift)) return 1;
  const v = item && item.doors != null && item.doors !== '' ? Number(item.doors) : Number(tp && tp.params && tp.params.doors);
  return Number.isFinite(v) ? Math.max(0, Math.min(2, Math.round(v))) : 0;
}

// S158: podnosnik Blum Aventos na szafce kuchennej ('' | 'hk' | 'hl' | 'hf').
export function itemLift(item) { return normalizeLift(item && item.lift); }
export function liftCapable(tp) { return !!(tp && tp.kind === 'szafka-wiszaca' && tp.front === 'doors' && !tp.glass); }
// S237: styl frontu / profil frezu / wykończenie — element nadpisuje ustawienie ciągu.
export function itemFrontStyle(item, run) { return normalizeFrontStyle((item && item.frontStyle) || (run && run.frontStyle)); }
export function itemFrontProfile(item, run) { return normalizeFrontProfile((item && item.frontProfile) || (run && run.frontProfile)); }
export function itemFinish(item, run) { return normalizeFinish((item && item.finish) || (run && run.finish)); }
// S237: szafka wisząca ze szklanymi skrzydłami (wall-glass) — szkło 5 mm, zawiasy szklane, LED w środku.
export function itemGlassFront(item, tp) { return !!(tp && tp.glass) || !!(item && item.glassFront === true); }

// Wycięcia blatu wynikające z szafek w danym przebiegu blatu (zlew → zlew, piekarnik z AGD → płyta).
export function counterCutoutsFor(baseItems, cr) {
  const cuts = [];
  const W = cr.x1 - cr.x0;
  const add = (type, w, d, defFront, cxAbs, opts) => {
    let x = cxAbs - cr.x0;
    // keepCenter: wycięcie pod zlew trzymamy idealnie pod zlewem (S152) — bez dociągania do marginesu 40 mm,
    // bo przy szafce zlewu na końcu ciągu przesuwało ono otwór o 20 mm w bok względem zlewu.
    const keepCenter = !!(opts && opts.keepCenter);
    const minX = 40 + w / 2, maxX = W - 40 - w / 2;
    if (!keepCenter && maxX >= minX) x = Math.max(minX, Math.min(maxX, x));
    let front = defFront;
    const maxFront = TOP_DEPTH - 40 - d;
    if (maxFront >= 40) front = Math.max(40, Math.min(defFront, maxFront));
    cuts.push({ type, w, d, r: 10, x: Math.round(x * 10) / 10, front });
  };
  baseItems.forEach((b) => {
    if (!b || b.item.id == null) return;
    const cx = (b.x0 + b.x1) / 2;
    if (cx < cr.x0 - 0.5 || cx > cr.x1 + 0.5) return;
    if (isSinkUnit(b.type) && b.item.sinkDecor !== false) {
      // Wycięcie mniejsze od zewnętrznych wymiarów zlewu (ramka przykrywa krawędź; undermount mniejszy od wanny),
      // rozmiar liczony z tej samej szerokości zlewu co dekoracja (kitchenSinkSize) i wyśrodkowany pod nią.
      const sink = kitchenSinkSize(b.width);
      const c = sinkCutoutFor(b.item.sinkType, sink.w, sink.d);
      const front = TOP_DEPTH / 2 - KITCHEN_SINK.zOffset - c.d / 2; // środek wycięcia = środek zlewu (zOffset od środka blatu)
      add('sink', c.w, c.d, front, cx, { keepCenter: true });
    } else if (b.type.key === 'oven' && b.item.agd !== false) add('hob', 560, 490, 60, cx);
  });
  return cuts;
}

function fmt(n) { return String(Math.round(Number(n) || 0)); }
function r2(n) { return Math.round(Number(n) * 10) / 10; }

export function buildElevationSVG(layoutArg) {
  const lay = layoutArg || computeLayout(ensureKitchenRun());
  if (!lay) return '';
  const run = lay.run;
  const cm = counterMetrics(run);
  const cBottom = cm.bottom, cTop = cm.top, cThick = cm.thickness;
  const roomH = lay.roomH;
  const spanDraw = Math.max(lay.span, 600);
  const L = ELEV_PAD.L, R = ELEV_PAD.R, TOP = ELEV_PAD.TOP, BOT = ELEV_PAD.BOT;
  const drawOff = layoutOff(run);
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
    return '<polygon points="' + pts.map((p) => r2(X(p[0])) + ',' + r2(Y(p[1]))).join(' ') + '" fill="' + (o.fill || 'none') + '" stroke="' + (o.stroke || 'none') + '" stroke-width="' + (o.sw || 1.5) + '" vector-effect="non-scaling-stroke"' + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') + '/>';
  };
  const mrect = (x0, x1, y0, y1, o) => {
    o = o || {};
    const x = Math.min(x0, x1), w = Math.abs(x1 - x0), yb = Math.min(y0, y1), h = Math.abs(y1 - y0);
    return '<rect x="' + r2(X(x)) + '" y="' + r2(Y(yb + h)) + '" width="' + r2(w) + '" height="' + r2(h) + '" fill="' + (o.fill || 'none') + '" stroke="' + (o.stroke || 'none') + '" stroke-width="' + (o.sw || 1.6) + '" rx="' + (o.rx || 0) + '" vector-effect="non-scaling-stroke"' + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') + '/>';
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
  // S237: linie stylu frontu na elewacji — rama shaker (4 listwy + płyta wpuszczona) i profil MDF frezowanego.
  const frontDeco = (target, xa, xb, ya, yb, style, profile) => {
    const wD = xb - xa, hD = yb - ya;
    if (!(wD > 40 && hD > 40)) return;
    if (style === 'shaker') {
      const fr = Math.min(shakerFrameWidth(wD, hD), wD * 0.34, hD * 0.34);
      target.push('<g class="kt-front-deco" data-style="shaker" data-frame="' + fmt(fr) + '" data-recess="' + SHAKER_RECESS + '">' +
        mrect(xa + fr, xb - fr, ya + fr, yb - fr, { fill: 'none', stroke: '#6b7280', sw: 1.2 }) + '</g>');
    } else if (style === 'milled') {
      const pr = normalizeFrontProfile(profile);
      const pts = milledProfilePath(wD, hD, pr);
      const cxD = (xa + xb) / 2, cyD = (ya + yb) / 2;
      const poly = pts.map((p) => r2(X(cxD + p[0])) + ',' + r2(Y(cyD + p[1]))).join(' ');
      target.push('<g class="kt-front-deco" data-style="milled" data-profile="' + pr + '" data-depth="' + MILLED_DEPTH + '"><polygon points="' + poly + '" fill="none" stroke="#6b7280" stroke-width="1.4" vector-effect="non-scaling-stroke"/></g>');
    }
  };

  // Tło + obszar ściany
  push('<rect x="0" y="0" width="' + r2(vbW) + '" height="' + r2(vbH) + '" fill="#ffffff"/>');
  const wallEnd = Math.max(spanDraw, lay.wallLength || 0, lay.totalRun || 0);
  push(mrect(0, wallEnd, 0, roomH, { fill: '#f5f6f8', stroke: '#d1d5db', sw: 1.2 }));
  if (lay.wallLength > 0 && lay.totalRun > lay.wallLength + 0.5) {
    push(mrect(lay.wallLength, lay.totalRun, 0, roomH, { fill: '#fee2e2', stroke: 'none', opacity: 0.75 }));
  }
  // linie pomocnicze poziomów
  [PLINTH_H, cBottom, cTop, WALL_BASE_Y].forEach((yy) => {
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
  const conflictIds = new Set((lay.openingConflicts || []).map((c) => c.itemId));

  // ── S232: otwory (okna/drzwi) na ścianie — kontekst jak w plannerach IKEA/2020 ──
  (lay.openings || []).forEach((op) => {
    const ox0 = op.x0 - drawOff, ox1 = op.x1 - drawOff;
    if (ox1 <= 0 || ox0 >= wallEnd) return;
    const xa = Math.max(0, ox0), xb = Math.min(wallEnd, ox1);
    if (xb - xa < 5) return;
    const g = [];
    g.push('<g class="kt-opening" data-opening-id="' + esc(op.id) + '" data-opening-type="' + esc(op.type) + '" data-x0="' + fmt(op.x0) + '" data-x1="' + fmt(op.x1) + '">');
    if (op.type === 'window') {
      g.push(mrect(xa, xb, op.y0, op.y1, { fill: '#e0f2fe', stroke: '#475569', sw: 3 }));
      g.push(mrect(xa + 40, xb - 40, op.y0 + 40, op.y1 - 40, { fill: '#bfdbfe', stroke: '#64748b', sw: 1.6 }));
      const mx = (xa + xb) / 2;
      if (xb - xa > 500) g.push(mline(mx, op.y0 + 40, mx, op.y1 - 40, '#64748b', 1.4));
      g.push(mline(xa - 40, op.y0, xb + 40, op.y0, '#475569', 3));
    } else {
      g.push(mrect(xa, xb, op.y0, op.y1, { fill: '#eef2f7', stroke: '#334155', sw: 3 }));
      g.push(mrect(xa + 34, xb - 34, op.y0 + 30, op.y1 - 20, { fill: '#f8fafc', stroke: '#94a3b8', sw: 1.4 }));
      g.push('<circle cx="' + r2(X(xb - Math.min(120, (xb - xa) * 0.22))) + '" cy="' + r2(Y(op.y0 + Math.min(1050, (op.y1 - op.y0) * 0.5))) + '" r="16" fill="#475569"/>');
      g.push(mline(xa, 0, xb, 0, '#334155', 3.4));
    }
    g.push('</g>');
    push(g.join(''));
  });

  // ── Elementy dolne ──
  lay.baseItems.forEach((b) => {
    const tp = b.type;
    if (b.counterOnly) return; // blat rysowany zbiorczo
    const x0 = b.x0, x1 = b.x1, w = b.width;
    const yB = b.bodyBottom, yT = b.bodyTop;
    const cx = (x0 + x1) / 2;
    const g = [];
    g.push('<g class="kt-item' + (conflictIds.has(b.item.id) ? ' kt-conflict' : '') + '" data-kt-id="' + esc(b.item.id) + '" data-type="' + tp.key + '" data-num="K' + b.num + '" data-x0="' + fmt(x0) + '" data-x1="' + fmt(x1) + '" data-width="' + fmt(w) + '" data-height="' + fmt(b.height) + '" data-zone="lower"' + (conflictIds.has(b.item.id) ? ' data-conflict="1"' : '') + '>');
    g.push('<title>' + esc('K' + b.num + ' ' + T(tp.labelKey) + ' ' + fmt(w) + '×' + fmt(b.height) + '×' + fmt(b.depth) + ' mm') + '</title>');
    if (isPlinthSupport(tp)) {
      g.push(mrect(x0, x1, 0, PLINTH_H, { fill: '#4b5563', stroke: 'none' }));
    }
    g.push(mrect(x0, x1, yB, yT, { fill: '#ffffff', stroke: '#111827', sw: 2 }));
    const fL = (xa, ya, xb, yb, o) => { o = o || {}; g.push(mline(xa, ya, xb, yb, o.stroke || '#374151', o.w || 1.3, o.dash)); };
    const barV = (hx, hy, bw, bh) => '<rect x="' + r2(X(hx - bw / 2)) + '" y="' + r2(Y(hy + bh / 2)) + '" width="' + r2(bw) + '" height="' + r2(bh) + '" rx="' + r2(bw / 2) + '" fill="#1f2937"/>';
    const barH = (hx, hy, bw, bh) => '<rect x="' + r2(X(hx - bw / 2)) + '" y="' + r2(Y(hy + bh / 2)) + '" width="' + r2(bw) + '" height="' + r2(bh) + '" rx="' + r2(bh / 2) + '" fill="#1f2937"/>';
    const hgt = yT - yB;
    if (tp.front === 'doors' || tp.front === 'sink' || tp.front === 'corner' || tp.front === 'corner128') {
      const masked = tp.kind === 'szafka-slepy' && b.item.mask === true;
      const side128 = tp.front === 'corner128' ? corner128DoorSide(run, lay, b) : null;
      const nd = tp.front === 'corner' ? 2 : (tp.front === 'corner128' ? 1 : (itemDoors(b.item, tp) || 2));
      const drawCornerInner = () => {
        // S233: karuzela 3/4 za skrzydłem — obrotowe półki (łuk) ze słupkiem
        const rr = Math.min(w * 0.30, hgt * 0.36);
        const ry0 = Y(yB + hgt * 0.46);
        g.push('<circle cx="' + r2(X(cx)) + '" cy="' + r2(ry0) + '" r="' + r2(rr) + '" fill="none" stroke="#9ca3af" stroke-width="1.4" stroke-dasharray="10 6"/>');
        g.push(mline(cx, yB + hgt * 0.46 - rr, cx, yB + hgt * 0.46 + rr, '#9ca3af', 1.2, '6 5'));
      };
      if (tp.front === 'corner128') {
        // S233d: narożna 128×60 = JEDNO skrzydło + stały front (drugi bok bez drzwi, zawiasów i uchwytu)
        fL(cx, yB + 3, cx, yT - 3, { w: 1.6 });
        g.push(barV(side128 === 'left' ? cx - 34 : cx + 34, yB + hgt * 0.55, 12, 90));
        const fx0 = side128 === 'left' ? cx + 2 : x0 + 2;
        const fx1 = side128 === 'left' ? x1 - 2 : cx - 2;
        g.push(mrect(fx0, fx1, yB + 2, yT - 2, { fill: '#f1f3f5', stroke: 'none', opacity: 0.9 }));
        fL(fx0 + 16, yB + 18, fx1 - 16, yT - 18, { stroke: '#cbd5e1', dash: '8 6' });
        fL(fx1 - 16, yB + 18, fx0 + 16, yT - 18, { stroke: '#cbd5e1', dash: '8 6' });
        drawCornerInner();
      } else if (masked) {
        // S233: ślepy narożnik z panelem maskującym — pełny front bez drzwi i uchwytów
        fL(x0 + 10, yB + 10, x1 - 10, yT - 10, { stroke: '#9ca3af', dash: '8 6' });
        fL(x1 - 10, yB + 10, x0 + 10, yT - 10, { stroke: '#9ca3af', dash: '8 6' });
      } else if (nd === 1) {
        g.push(barV(x1 - 62, yB + hgt * 0.55, 12, 90));
      } else {
        fL(cx, yB + 3, cx, yT - 3, { w: 1.6 });
        g.push(barV(cx - 28, yB + hgt * 0.55, 12, 90));
        g.push(barV(cx + 28, yB + hgt * 0.55, 12, 90));
      }
      // S237: rama shaker / profil MDF frezowanego na skrzydłach (2D elewacja).
      const stB = itemFrontStyle(b.item, run), prB = itemFrontProfile(b.item, run);
      if (stB !== 'flat' && !masked && tp.front !== 'corner' && tp.front !== 'corner128') {
        if (nd === 1) frontDeco(g, x0 + 2, x1 - 2, yB + 2, yT - 2, stB, prB);
        else { frontDeco(g, x0 + 2, cx - 2, yB + 2, yT - 2, stB, prB); frontDeco(g, cx + 2, x1 - 2, yB + 2, yT - 2, stB, prB); }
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
      // S237: rama shaker / profil MDF frezowanego na froncie wysokiej szafki.
      const stT = itemFrontStyle(b.item, run), prT = itemFrontProfile(b.item, run);
      if (stT !== 'flat') {
        if (ndT === 1) frontDeco(g, x0 + 2, x1 - 2, yB + 2, yT - 2, stT, prT);
        else { frontDeco(g, x0 + 2, cx - 2, yB + 2, yT - 2, stT, prT); frontDeco(g, cx + 2, x1 - 2, yB + 2, yT - 2, stT, prT); }
      }
    } else if (tp.front === 'larder') {
      // S238: spiżarka 600 — drzwi (1 lub 2) + linie półek (6 na 2100) + uchwyty
      const ndL = itemDoors(b.item, tp) || 1;
      if (ndL === 1) g.push(barV(x1 - 62, yB + hgt * 0.52, 12, 100));
      else { fL(cx, yB + 4, cx, yT - 4, { w: 1.6 }); g.push(barV(cx - 28, yB + hgt * 0.52, 12, 100)); g.push(barV(cx + 28, yB + hgt * 0.52, 12, 100)); }
      const nS = b.item.shelfCount != null && b.item.shelfCount !== '' ? Math.max(1, Math.round(Number(b.item.shelfCount))) : Math.max(4, Math.min(8, Math.round((hgt - 200) / 310)));
      for (let i = 1; i <= nS; i++) { const sy = yB + (hgt * i) / (nS + 1); fL(x0 + 6, sy, x1 - 6, sy, { stroke: '#9ca3af', w: 1.1, dash: '10 8' }); }
      const stS = itemFrontStyle(b.item, run), prS = itemFrontProfile(b.item, run);
      if (stS !== 'flat') {
        if (ndL === 1) frontDeco(g, x0 + 2, x1 - 2, yB + 2, yT - 2, stS, prS);
        else { frontDeco(g, x0 + 2, cx - 2, yB + 2, yT - 2, stS, prS); frontDeco(g, cx + 2, x1 - 2, yB + 2, yT - 2, stS, prS); }
      }
    } else if (tp.front === 'tall-cargo') {
      // S238: cargo wysokie 300 — front wysuwany na całą wysokość + kosze (linie przerywane) + uchwyt
      const nB = b.item.shelfCount != null && b.item.shelfCount !== '' ? Math.max(2, Math.round(Number(b.item.shelfCount))) : Math.max(4, Math.min(6, Math.round((hgt - 200) / 380)));
      g.push(barV(x1 - 52, yB + hgt * 0.72, 14, 130));
      for (let i = 0; i < nB; i++) {
        const cyB = yB + 90 + ((hgt - 180) * (i + 0.5)) / nB;
        fL(x0 + 10, cyB - 54, x1 - 10, cyB - 54, { stroke: '#9ca3af', w: 1.1, dash: '10 8' });
        fL(x0 + 10, cyB + 54, x1 - 10, cyB + 54, { stroke: '#9ca3af', w: 1.1, dash: '10 8' });
      }
    } else if (tp.front === 'fridge-under') {
      // S238: lodówka podblatowa — kratka wentylacyjna 100 mm u dołu, drzwi 600×714 nad nią, uchwyt poziomy u góry
      const ventH = Math.min(100, Math.max(60, hgt * 0.12));
      g.push(mrect(x0 + 3, x1 - 3, yB + 3, yB + ventH - 2, { fill: '#e5e7eb', stroke: '#374151', sw: 1.4 }));
      for (let i = 0; i < 4; i++) { const sy = yB + 16 + i * Math.max(12, (ventH - 26) / 3); fL(x0 + 18, sy, x1 - 18, sy, { stroke: '#6b7280', w: 1.2 }); }
      fL(x0 + 2, yB + ventH, x1 - 2, yB + ventH, { w: 1.6 });
      g.push(barH(cx, yT - 56, Math.min(300, w * 0.46), 14));
      fL(x0 + 4, yB + ventH + 6, x1 - 4, yB + ventH + 6, { stroke: '#9ca3af', w: 1.0, dash: '8 6' });
    } else if (tp.front === 'fridge') {
      // S295: lodówka do zabudowy jak w 3D — kratka wentylacyjna u dołu, nisza z dwoma frontami
      // (chłodziarka ~64% / zamrażarka), szczelina, pionowe uchwyty przy szczelinie po stronie wolnej od ciągu.
      const fc = tp.params || {};
      const nicheB2 = Math.max(0, Math.min(300, Number(fc.nicheBottom != null ? fc.nicheBottom : 100)));
      const nicheH2 = Math.max(1000, Math.min(hgt - 36 - nicheB2 - 80, Number(fc.nicheHeight) || 1780));
      const ventH = Math.max(40, nicheB2 - 6);
      g.push(mrect(x0 + 3, x1 - 3, yB + 3, yB + ventH, { fill: '#e5e7eb', stroke: '#374151', sw: 1.4 }));
      for (let i = 0; i < 4; i++) { const sy = yB + 14 + (i * Math.max(10, (ventH - 24) / 3)); fL(x0 + 18, sy, x1 - 18, sy, { stroke: '#6b7280', w: 1.2 }); }
      const fridgeBottom = yB + nicheB2 + 4;
      const fridgeTop = yB + nicheB2 + nicheH2 - 2;
      const frH2 = fridgeTop - fridgeBottom;
      const splitY = fridgeBottom + Math.round((frH2 - 4) * 0.64);
      fL(x0 + 3, splitY, x1 - 3, splitY, { w: 1.8 });
      const frHinge = fridgeHingeSide(b, lay, b.item);
      const hx = frHinge === 'left' ? x1 - 62 : x0 + 62;
      g.push(barV(hx, splitY - 142, 12, 140));
      g.push(barV(hx, splitY + 142, 12, 140));
      // górny front (nad niszą lodówki) — delikatna linia podziału, jak w obudowie
      const topZone = hgt - nicheB2 - nicheH2;
      if (topZone > 40) fL(x0 + 3, yT - topZone, x1 - 3, yT - topZone, { w: 1.2, dash: '10 6' });
    } else if (tp.front === 'tall-oven' || tp.front === 'tall-oven-cargo') {
      // Słupek z piekarnikiem / mikrofalą (S140): okna AGD na wysokości + fronty wokół (dół = szuflada, góra nad AGD)
      const sl = templates.tallOvenSlots(b.height, templates.normalizeTallOvenConfig(b.item && b.item.agdConfig));
      const topFrontBottom = yB + sl.topFront.y0;
      fL(x0 + 2, topFrontBottom, x1 - 2, topFrontBottom, { w: 1.4 });
      // uchwyty poziome: górna krawędź frontu dolnego i dolna krawędź frontu górnego
      if (!tp.cargoCombi) g.push(barH(cx, yB + (sl.ovenBottom != null ? sl.ovenBottom : sl.mwBottom) - 48, Math.min(230, w * 0.42), 14));
      if (sl.topFront.y1 - sl.topFront.y0 >= 80) g.push(barH(cx, topFrontBottom + 46, Math.min(230, w * 0.42), 14));
      if (sl.ovenBottom != null) {
        const ox0 = x0 + 4, ox1 = x1 - 4, oy0 = yB + sl.ovenBottom, oy1 = yB + sl.ovenTop;
        g.push(mrect(ox0, ox1, oy0, oy1, { fill: '#f8fafc', stroke: '#374151', sw: 1.8 }));
        g.push(mrect(ox0 + 8, ox1 - 8, oy0 + 10, oy1 - 10, { fill: '#e5e7eb', stroke: '#6b7280', sw: 1.2 }));
        g.push(mrect(ox0 + 12, ox1 - 12, oy0 + 42, oy1 - 96, { fill: '#eef2f7', stroke: '#9ca3af', sw: 1.2 }));
        g.push(barH(cx, oy1 - 78, Math.min(320, w * 0.62), 14));
        const btn = (bx) => '<circle cx="' + r2(X(bx)) + '" cy="' + r2(Y(oy0 + 62)) + '" r="8" fill="#6b7280"/>';
        g.push(btn(ox0 + 46)); g.push(btn(ox0 + 78));
        g.push(mrect(ox1 - 112, ox1 - 34, oy0 + 48, oy0 + 74, { fill: '#111827', stroke: 'none', rx: 3 }));
      }
      if (sl.mwBottom != null) {
        const mx0 = x0 + 4, mx1 = x1 - 4, my0 = yB + sl.mwBottom, my1 = yB + sl.mwTop;
        g.push(mrect(mx0, mx1, my0, my1, { fill: '#f8fafc', stroke: '#374151', sw: 1.8 }));
        const glW = (mx1 - mx0) * 0.62;
        g.push(mrect(mx0 + 12, mx0 + 6 + glW, my0 + 26, my1 - 32, { fill: '#eef2f7', stroke: '#9ca3af', sw: 1.2 }));
        g.push(mrect(mx0 + glW + 20, mx1 - 14, my0 + 30, my1 - 70, { fill: '#e5e7eb', stroke: '#6b7280', sw: 1.1 }));
        g.push(barV(mx0 + glW + 9, (my0 + my1) / 2, 12, Math.min(220, (my1 - my0) * 0.52)));
        g.push('<circle cx="' + r2(X(mx0 + glW + (mx1 - mx0 - glW) / 2)) + '" cy="' + r2(Y(my0 + 40)) + '" r="9" fill="#4b5563"/>');
      }
      if (sl.warmerBottom != null) {
        const wx0 = x0 + 4, wx1 = x1 - 4, wy0 = yB + sl.warmerBottom, wy1 = yB + sl.warmerTop;
        g.push(mrect(wx0, wx1, wy0, wy1, { fill: '#f8fafc', stroke: '#374151', sw: 1.8 }));
        g.push(barH(cx, wy1 - 34, Math.min(300, w * 0.5), 12));
        g.push('<circle cx="' + r2(X(wx1 - 46)) + '" cy="' + r2(Y((wy0 + wy1) / 2)) + '" r="8" fill="#4b5563"/>');
      }
      // linia półki nad AGD (pod frontem górnym)
      fL(x0 + 2, yB + sl.topZoneStart, x1 - 2, yB + sl.topZoneStart, { stroke: '#9ca3af', w: 1.1, dash: '10 8' });
      if (tp.cargoCombi) {
        // S238: kombi cargo+AGD — front wysuwany z koszami pod piekarnikiem (do półki pod AGD)
        const cargoTop = yB + (sl.ovenBottom != null ? sl.ovenBottom : sl.mwBottom) - 3;
        const cH = Math.max(200, cargoTop - yB);
        const nCB = Math.max(2, Math.min(5, Math.round((cH - 80) / 230)));
        g.push(barH(cx, cargoTop - 40, Math.min(260, w * 0.5), 15));
        for (let i = 0; i < nCB; i++) {
          const cyB = yB + 60 + ((cH - 120) * (i + 0.5)) / nCB;
          fL(x0 + 12, cyB - 54, x1 - 12, cyB - 54, { stroke: '#9ca3af', w: 1.1, dash: '10 8' });
          fL(x0 + 12, cyB + 54, x1 - 12, cyB + 54, { stroke: '#9ca3af', w: 1.1, dash: '10 8' });
        }
      }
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
    if (selId && b.item.id === selId) g.push(mrect(x0, x1, yB, yT, { fill: 'none', stroke: '#e0a33b', sw: 4.2, cls: 'kt-sel-frame' }));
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
    g.push('<g class="kt-item' + (conflictIds.has(w.item.id) ? ' kt-conflict' : '') + '" data-kt-id="' + esc(w.item.id) + '" data-type="' + tp.key + '" data-num="K' + w.num + '" data-x0="' + fmt(x0) + '" data-x1="' + fmt(x1) + '" data-width="' + fmt(wd) + '" data-height="' + fmt(effH) + '" data-nominal="' + fmt(w.height) + '" data-zone="upper"' + (conflictIds.has(w.item.id) ? ' data-conflict="1"' : '') + '>');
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
      const lift = liftCapable(tp) ? itemLift(w.item) : '';
      if (lift) {
        // S158: klapa Aventos - front na całą szerokość, siłowniki w narożnikach górnych, HF z podziałem na 2 fronty.
        if (lift === 'hf') {
          const sy = yB + effH * 0.62;
          fL(x0 + 2, sy, x1 - 2, sy, { w: 1.5 });
        }
        const sk = Math.min(70, effH * 0.22);
        g.push(mline(x0 + Math.min(24, wd * 0.1), topEff - 6, x0 + Math.min(24, wd * 0.1) + 26, topEff - sk, '#374151', 2.6));
        g.push(mline(x1 - Math.min(24, wd * 0.1), topEff - 6, x1 - Math.min(24, wd * 0.1) - 26, topEff - sk, '#374151', 2.6));
        if (effH > 130) g.push(barH(cx, yB + 34, Math.min(190, wd * 0.35), 11));
      } else if (ndW === 1) {
        if (effH > 200) g.push(barV(x1 - 56, yB + effH * 0.5, 11, 78));
      } else {
        fL(cx, yB + 3, cx, topEff, { w: 1.6 });
        if (effH > 200) { g.push(barV(cx - 26, yB + effH * 0.5, 11, 78)); g.push(barV(cx + 26, yB + effH * 0.5, 11, 78)); }
      }
      // S237: szklane skrzydła (wall-glass) — tafla + taśma LED pod górną płytą; shaker/frez na drewnianych frontach.
      const glW = itemGlassFront(w.item, tp);
      const stW = itemFrontStyle(w.item, run), prW = itemFrontProfile(w.item, run);
      if (glW) {
        g.push(mrect(x0 + 3, x1 - 3, yB + 3, topEff, { fill: '#e0f2fe', stroke: 'none', opacity: 0.5, cls: 'kt-glass-front' }));
        g.push('<g class="kt-inner-led" data-led="inside">' + mline(x0 + 26, topEff - 34, x1 - 26, topEff - 34, '#f59e0b', 1.8, '10 6') + '</g>');
      } else if (stW !== 'flat' && !lift) {
        if (ndW === 1) frontDeco(g, x0 + 2, x1 - 2, yB + 2, topEff - 2, stW, prW);
        else { frontDeco(g, x0 + 2, cx - 2, yB + 2, topEff - 2, stW, prW); frontDeco(g, cx + 2, x1 - 2, yB + 2, topEff - 2, stW, prW); }
      }
      if (tp.front === 'hood') {
        // S206: okap ~62 mm, gorna krawedz dokladnie przy dnie szafki (ten sam poziom co 3D/BOM).
        g.push(mrect(x0 + Math.min(80, wd * 0.14), x1 - Math.min(80, wd * 0.14), yB - HOOD_BUILT_H, yB, { fill: '#cbd5e1', stroke: '#374151', sw: 1.6 }));
        g.push(mline(x0 + Math.min(80, wd * 0.14) + 20, yB - HOOD_BUILT_H / 2, x1 - Math.min(80, wd * 0.14) - 20, yB - HOOD_BUILT_H / 2, '#64748b', 1.2, '7 5'));
      }
    } else if (tp.front === 'drawers') {
      const n = Math.max(1, Math.round((tp.params && tp.params.drawers) || 2));
      for (let i = 1; i < n; i++) fL(x0 + 2, yB + (effH * i) / n, x1 - 2, yB + (effH * i) / n, { w: 1.4 });
      for (let i = 0; i < n; i++) {
        const topY = yB + effH - (effH * i) / n;
        g.push(barH(cx, topY - 36, Math.min(200, wd * 0.34), 12));
      }
    }
    const liftLabel = liftCapable(tp) ? itemLift(w.item) : '';
    const shortName = T(tp.shortKey || tp.labelKey) + (liftLabel ? ' · Aventos ' + liftLabel.toUpperCase() : '');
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
    if (selId && w.item.id === selId) g.push(poly([[x0, yB], [x1, yB], [x1, yT1], [x0, yT0]], { fill: 'none', stroke: '#e0a33b', sw: 4.2, cls: 'kt-sel-frame' }));
    g.push('</g>');
    push(g.join(''));
  });

  // ── Blat (ciągły po przebiegach) ──
  lay.counterRuns.forEach((cr) => {
    push(mrect(cr.x0, cr.x1, cBottom, cTop, { fill: '#e7c79a', stroke: '#111827', sw: 1.8 }));
    const cuts = counterCutoutsFor(lay.baseItems, cr);
    cuts.forEach((c) => {
      const xa = cr.x0 + c.x - c.w / 2, xb = cr.x0 + c.x + c.w / 2;
      push('<g class="kt-cut" data-cut="' + c.type + '" data-x="' + r2(c.x) + '">');
      push(mrect(xa, xb, cBottom, cTop, { fill: c.type === 'sink' ? '#cfe3f5' : '#f5d6cf', stroke: '#1d4ed8', sw: 1.7, dash: '10 6' }));
      push(txt(X((xa + xb) / 2), Y(cTop) - 14, c.type === 'sink' ? T('kt.cutSink') : T('kt.cutHob'), 34, { anchor: 'middle', fill: '#1d4ed8', weight: 700 }));
      push('</g>');
    });
  });

  // S234/S234c: łącza monolitu na blacie L/U (także w elewacji) — proste 90° (mitra tylko opcjonalnie).
  try {
    const allR = ensureKitchenRuns();
    if (allR.length > 1 && resolveBlatMode(run) === 'monolith' && lay.counterRuns && lay.counterRuns.length) {
      const planE = buildCountertopPlan(allR, run, lay);
      if (planE && (planE.shape === 'L' || planE.shape === 'U') && planE.joints.length) {
        const roomE = store.room || {};
        const Wd = Number(roomE.width) || 3000, Dd = Number(roomE.depth) || 4000;
        const gwE = wallGeom(run.wall, Wd, Dd);
        const offE = layoutOff(run);
        const projS = (x, z) => (gwE.ux * (x - gwE.ox) + gwE.uz * (z - gwE.oz)) - offE;
        const crMin = Math.min.apply(null, lay.counterRuns.map((c) => c.x0));
        const crMax = Math.max.apply(null, lay.counterRuns.map((c) => c.x1));
        planE.joints.forEach((j) => {
          if (j.runA !== run.id && j.runB !== run.id) return;
          const s1 = projS(j.x1, j.z1), s2 = projS(j.x2, j.z2);
          let sx = Math.min(s1, s2);
          sx = Math.max(crMin, Math.min(crMax, sx));
          const dir = (sx - crMin < crMax - sx) ? 1 : -1;
          const jKind = j.kind || 'butt';
          push('<g class="kt-joint-elev" data-joint="' + esc(j.id) + '" data-angle="' + (j.angle || 90) + '" data-kind="' + esc(jKind) + '" data-s="' + fmt(sx) + '">');
          if (jKind === 'miter') push(mline(sx, cBottom, sx + dir * cThick, cTop, '#7c4a03', 2.4, '7 5'));
          else push(mline(sx, cBottom, sx, cTop, '#7c4a03', 2.4, '7 5'));
          push(txt(X(sx + dir * 12), Y(cTop) - 10, j.id + ' ' + (j.angle || 90) + '°', 30, { anchor: dir > 0 ? 'start' : 'end', fill: '#7c4a03', weight: 700 }));
          push('</g>');
        });
      }
    }
  } catch (e) {}

  // ── Zlewy: bateria nad blatem ──
  lay.baseItems.forEach((b) => {
    if (!isSinkUnit(b.type) || b.item.sinkDecor === false) return;
    const cx = (b.x0 + b.x1) / 2;
    push(mline(cx, cTop, cx, cTop + 150, '#374151', 2.4));
    push(mline(cx, cTop + 150, cx + 110, cTop + 150, '#374151', 2.4));
    push(mline(cx + 110, cTop + 150, cx + 110, cTop + 108, '#374151', 2.4));
    push(mrect(cx - Math.min(210, b.width * 0.3), cx + Math.min(210, b.width * 0.3), cTop - 4, cTop + 8, { fill: '#d1d5db', stroke: '#6b7280', sw: 1.1, rx: 3 }));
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
    bands.push({ y0: PLINTH_H + BASE_MAX_H, y1: cTop, key: 'kt.dim.top', value: cThick });
    bands.push({ y0: cTop, y1: WALL_BASE_Y, key: 'kt.dim.gap' });
    const refTop = Math.min(roomH, WALL_BASE_Y + 700);
    if (refTop > WALL_BASE_Y) bands.push({ y0: WALL_BASE_Y, y1: refTop, key: 'kt.dim.wall' });
    if (refTop < roomH) bands.push({ y0: refTop, y1: roomH, key: 'kt.dim.toCeil' });
  } else {
    if (hasBase) {
      bands.push({ y0: 0, y1: PLINTH_H, key: 'kt.dim.plinth' });
      if (maxBaseBodyTop > PLINTH_H) bands.push({ y0: PLINTH_H, y1: maxBaseBodyTop, key: 'kt.dim.body' });
    }
    const baseTop = hasBase ? Math.min(maxBaseBodyTop, cTop) : (hasCounter ? cBottom : 0);
    if (hasCounter) bands.push({ y0: baseTop, y1: cTop, key: 'kt.dim.top', value: cThick });
    const topLevel = hasCounter ? cTop : (hasBase ? maxBaseBodyTop : 0);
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

  // ── S232: ostrzeżenia o kolizji z otworem („szafka nad oknem”) ──
  const warnSeen = new Set();
  (lay.openingConflicts || []).forEach((c) => {
    if (warnSeen.has(c.itemId)) return;
    warnSeen.add(c.itemId);
    const bb = lay.baseItems.find((x) => x.item.id === c.itemId);
    const ww = bb ? null : lay.wallItems.find((x) => x.item.id === c.itemId);
    if (!bb && !ww) return;
    const x1 = bb ? bb.x1 : ww.x1;
    const yT = bb ? bb.bodyTop : WALL_BASE_Y + ww.effH;
    const cx = X(x1) - 46, cy = Y(yT) + 46;
    push('<g class="kt-wide-warn" data-warn-item="' + esc(c.itemId) + '"><circle cx="' + r2(cx) + '" cy="' + r2(cy) + '" r="42" fill="#dc2626"/><text x="' + r2(cx) + '" y="' + r2(cy + 18) + '" font-size="60" font-weight="800" font-family="Arial" fill="#fff" text-anchor="middle">!</text></g>');
  });

  // ── S232: uchwyt zmiany szerokości zaznaczonej szafki (przeciągnij / wpisz mm) ──
  const selBase = selId ? lay.baseItems.find((b) => b.item.id === selId && !b.counterOnly) : null;
  const selWall = (!selBase && selId) ? lay.wallItems.find((w) => w.item.id === selId) : null;
  if (selBase || selWall) {
    const hx1 = selBase ? selBase.x1 : selWall.x1;
    const hyB = selBase ? selBase.bodyBottom : WALL_BASE_Y;
    const hyT = selBase ? selBase.bodyTop : WALL_BASE_Y + selWall.effH;
    const hy = (hyB + hyT) / 2;
    push('<g class="kt-resize" data-kt-resize="' + esc(selId) + '" data-x1="' + fmt(hx1) + '">' +
      '<rect x="' + r2(X(hx1) - 90) + '" y="' + r2(Y(hyT)) + '" width="180" height="' + r2(Math.max(1, Y(hyB) - Y(hyT))) + '" fill="transparent"/>' +
      '<rect x="' + r2(X(hx1) - 24) + '" y="' + r2(Y(hy) - 140) + '" width="48" height="280" rx="24" fill="#e0a33b" stroke="#7c4a03" stroke-width="4"/>' +
      '<path d="M' + r2(X(hx1) - 8) + ' ' + r2(Y(hy) - 60) + ' l-24 60 M' + r2(X(hx1) + 8) + ' ' + r2(Y(hy) - 60) + ' l24 60 M' + r2(X(hx1) - 8) + ' ' + r2(Y(hy) + 60) + ' l-24 -60 M' + r2(X(hx1) + 8) + ' ' + r2(Y(hy) + 60) + ' l24 -60" stroke="#7c4a03" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '</g>');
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

// S236: geometria ciągu wolnostojącego (wyspa) / półwyspu / ściany.
// Wyspa: lokalne +x wzdłuż wyspy, +z do przodu; run.x/run.z = środek blatu (z przedłużeniem na hokery).
export function runGeom(run, W, D, lay) {
  W = W || (store.room && store.room.width) || 3000;
  D = D || (store.room && store.room.depth) || 4000;
  if (isIslandRun(run)) {
    const ry = normalizeIslandRotation(run.rotation);
    const rad = (ry * Math.PI) / 180;
    const ux = Math.cos(rad), uz = Math.sin(rad);
    const nx = -Math.sin(rad), nz = Math.cos(rad);
    const len = lay && Number.isFinite(Number(lay.lowerLen))
      ? Number(lay.lowerLen)
      : (run.items || []).reduce((s, it) => {
        const tp = TYPE_MAP[it.type];
        return s + (tp && tp.zone !== 'wall' ? clampNum(it.width, tp.w, 100, 3000) : 0);
      }, 0);
    const td = islandTopDepth(run);
    const cx = Number(run.x) || 0, cz = Number(run.z) || 0;
    const ox = cx - ux * (len / 2) - nx * (td / 2);
    const oz = cz - uz * (len / 2) - nz * (td / 2);
    return { ox, oz, ux, uz, nx, nz, ry, free: true, island: true, len, topDepth: td };
  }
  if (isPeninsulaRun(run)) {
    const g = wallGeom(run.attachWall || 'back', W, D);
    return Object.assign({}, g, { free: true, peninsula: true });
  }
  return wallGeom(run.wall, W, D);
}

function planOffsetOf(run, lay) {
  if (isFreeRun(run)) return Number(run.offset) || 0;
  if (run.alignEnd) return Math.max(0, (Number(run.wallLength) || 0) - (lay && Number(lay.lowerLen) || 0) - (Number(run.offset) || 0));
  return Number(run.offset) || 0;
}
// Obrys blatu ciągu w świecie (XZ, origin pokoju) — do kolizji wyspy i planu 2D.
function runTopRectWorld(run, W, D, layArg) {
  if (!run || (run.items || []).length === 0) return null;
  const lay = layArg || computeLayout(run);
  if (!(lay.lowerLen > 0)) return null;
  const g = runGeom(run, W, D, lay);
  const depth = isFreeRun(run) ? islandTopDepth(run) : TOP_DEPTH;
  const off = planOffsetOf(run, lay);
  const s0 = off, s1 = off + lay.lowerLen;
  const pts = [[s0, 0], [s1, 0], [s1, depth], [s0, depth]].map(([s, d]) => ({
    x: g.ox + g.ux * s + g.nx * d,
    z: g.oz + g.uz * s + g.nz * d
  }));
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
  return { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), z0: Math.min.apply(null, zs), z1: Math.max.apply(null, zs) };
}
function rectGap(a, b) {
  const dx = Math.max(a.x0 - b.x1, b.x0 - a.x1, 0);
  const dz = Math.max(a.z0 - b.z1, b.z0 - a.z1, 0);
  return Math.sqrt(dx * dx + dz * dz);
}

// S236: DRC wyspy — przejścia min. 900 mm od ścian i ciągów kuchennych.
export function islandClearance(runArg, runsArg, layArg) {
  const run = runArg || ensureKitchenRun();
  if (!isIslandRun(run)) return null;
  const room = store.room || {};
  const W = Math.max(1200, Number(room.width) || 3000);
  const D = Math.max(1200, Number(room.depth) || 4000);
  const lay = layArg || computeLayout(run);
  const rect = runTopRectWorld(run, W, D, lay);
  if (!rect) return { ok: true, minAisle: ISLAND_MIN_AISLE, required: ISLAND_MIN_AISLE, footprint: null, issues: [] };
  const t = WALL_T;
  const inner = { x0: -W / 2 + t, x1: W / 2 - t, z0: -D / 2 + t, z1: D / 2 - t };
  const gaps = [
    { ref: 'left', gap: rect.x0 - inner.x0 },
    { ref: 'right', gap: inner.x1 - rect.x1 },
    { ref: 'back', gap: rect.z0 - inner.z0 },
    { ref: 'front', gap: inner.z1 - rect.z1 }
  ];
  const issues = [];
  let minGap = Infinity;
  gaps.forEach((g) => {
    if (g.gap < minGap) minGap = g.gap;
    if (g.gap < ISLAND_MIN_AISLE) issues.push({ type: g.gap < 0 ? 'out' : 'wall', ref: g.ref, gap: Math.round(g.gap) });
  });
  const all = Array.isArray(runsArg) ? runsArg : ensureKitchenRuns();
  all.forEach((r) => {
    if (!r || r.id === run.id || isIslandRun(r)) return;
    const rl = computeLayout(r);
    const orect = runTopRectWorld(r, W, D, rl);
    if (!orect) return;
    const gap = rectGap(rect, orect);
    if (gap < minGap) minGap = gap;
    if (gap < ISLAND_MIN_AISLE) issues.push({ type: 'run', ref: r.id, wall: r.wall, gap: Math.round(gap) });
  });
  // S239: słup konstrukcyjny (obudowa) w pomieszczeniu — wyspa musi go omijać (przejście min. 900 mm).
  const roomEls = (store.state && store.state.elements) || [];
  roomEls.forEach((el) => {
    if (!el || el.type !== 'appliance' || el.appliance !== 'column') return;
    const tx = Number(el.transform && el.transform.x) || 0, tz = Number(el.transform && el.transform.z) || 0;
    const ew = Math.max(20, Number(el.width) || 300), ed = Math.max(20, Number(el.depth) || 300);
    const crect = { x0: tx - ew / 2, x1: tx + ew / 2, z0: tz - ed / 2, z1: tz + ed / 2 };
    const gap = rectGap(rect, crect);
    if (gap < minGap) minGap = gap;
    if (gap < ISLAND_MIN_AISLE) issues.push({ type: 'column', ref: el.id, gap: Math.round(gap) });
  });
  return { ok: issues.length === 0, minAisle: Math.round(minGap), required: ISLAND_MIN_AISLE, footprint: rect, issues };
}

function buildParamsFor(tp, dims, run, item) {
  const tpl = tp.kind ? templates.getTemplate(tp.kind) : null;
  const base = Object.assign({}, tpl ? tpl.defaults : {}, tp.params || {});
  base.materialId = run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id) || null;
  base.width = dims.w;
  base.height = dims.h;
  base.depth = dims.d;
  // S237: styl frontów / profil frezu / wykończenie lakierem (element nadpisuje ciąg) + szklany front z LED w środku.
  base.frontStyle = itemFrontStyle(item, run);
  base.frontProfile = itemFrontProfile(item, run);
  base.finish = itemFinish(item, run);
  base.glassFront = itemGlassFront(item, tp);
  base.lightInside = base.glassFront || !!(tp.params && tp.params.lightInside);
  if (isCornerKind(tp.kind)) {
    base.armA = dims.w;
    base.armB = cornerArmBOf(item, tp);
  }
  if (tp.kind === 'szafka-slepy' && item && item.mask != null) base.mask = !!item.mask;
  // S233d: strona jedynego skrzydła narożnej 128×60 (druga połowa = stały front)
  if (isCorner128Kind(tp.kind)) {
    const l = computeLayout(run);
    const bi = (l.baseItems || []).find((x) => x.item && item && x.item.id === item.id) || null;
    base.doorSide = corner128DoorSide(run, l, bi || { item: item, x0: 0, x1: dims.w });
    // S277: mechanizm narożnej 128×60 (karuzela 3/4 / LeMans II / Magic Corner II) — element nadpisuje paletę/szablon.
    const defMech = (tp.params && tp.params.mech) || (tpl && tpl.defaults && tpl.defaults.mech) || 'karuzela';
    base.mech = templates.normalizeCornerMechanism(item && item.mech != null && item.mech !== '' ? item.mech : defMech);
  }
  if (tp.key === 'tall') {
    // S295: słupek na regulowanych nóżkach kuchennych jak szafki dolne (cokół ciągnie się pod nim).
    // Wysokość w układzie = całość (do 2500); korpus niższy o nóżki, żeby góra została na effH.
    const legH = templates.kitchenLegHeight({ legs: PLINTH_H });
    base.kitchenLegs = true;
    base.legs = legH;
    base.height = Math.max(300, dims.h - legH);
    // S244e: słupek może mieć szuflady u dołu (drawersBottom) i własną liczbę półek - jak szablon 'szafka' (mix szuflady + drzwi)
    base.drawers = item && item.drawers != null && item.drawers !== '' ? Math.max(0, Math.min(4, Math.round(Number(item.drawers)))) : 0;
    if (item && item.drawersBottom != null) base.drawersBottom = !!item.drawersBottom;
    base.shelfCount = item && item.shelfCount != null && item.shelfCount !== '' ? Math.max(0, Math.round(Number(item.shelfCount))) : tallShelfCount(dims.h);
  }
  if (tp.key === 'spizarka') {
    base.legs = 0; base.drawers = 0;
    base.doors = item && item.doors != null ? item.doors : ((tp.params && tp.params.doors) || 1);
    base.shelfCount = item && item.shelfCount != null && item.shelfCount !== '' ? Math.max(0, Math.round(Number(item.shelfCount))) : Math.max(4, Math.min(8, Math.round((dims.h - 200) / 310)));
    base.connectionTop = 'confirmat'; base.connectionBottom = 'confirmat'; base.topOverlap = 'sides';
  }
  if (tp.key === 'tall-cargo') {
    base.legs = 0; base.doors = 1; base.drawers = 0;
    base.shelfCount = item && item.shelfCount != null && item.shelfCount !== '' ? Math.max(2, Math.round(Number(item.shelfCount))) : Math.max(4, Math.min(6, Math.round((dims.h - 200) / 380)));
  }
  if (tp.ovenTower) {
    base.legs = 0; base.doors = 0; base.drawers = 0; base.shelfCount = 0;
    base.agdConfig = templates.normalizeTallOvenConfig(item && item.agdConfig);
    if (tp.ovenWidth) base.ovenWidth = tp.ovenWidth;
  }
  if (item) {
    if (item.doors != null && item.doors !== '') base.doors = Math.max(0, Math.min(2, Math.round(Number(item.doors))));
    if (item.shelfCount != null && item.shelfCount !== '') base.shelfCount = Math.max(0, Math.round(Number(item.shelfCount)));
    if (item.drawers != null && item.drawers !== '') base.drawers = Math.max(0, Math.round(Number(item.drawers)));
    if (item.drawersBottom != null) base.drawersBottom = !!item.drawersBottom;
    if (item.doorOpenDir === 'left' || item.doorOpenDir === 'right') base.doorOpenDir = item.doorOpenDir;
    if (tp.kind === 'szafka-narozna' && item.mech != null) base.mech = templates.normalizeCornerMechanism(item.mech);
    if (tp.key === 'hood' || tp.kind === 'szafka-pod-okap') {
      base.hood = item.hood !== false;
      // S206: szafka pod okapem nie ma tasmy LED pod szafka.
      base.underLight = false;
      base.underLightType = 'none';
    }
    if (tp.kind === 'szafka-pod-zlew') { base.pipes = item.sinkPipes === true; base.drainer = item.sinkDrainer === true; }
    if (tp.kind === 'szafka-kosz' && item.wasteConfig != null) base.wasteConfig = templates.normalizeWasteConfig(item.wasteConfig);
    if (liftCapable(tp)) {
      const lv = normalizeLift(item.lift);
      base.lift = lv;
      if (lv) { base.doors = 1; base.drawers = 0; }
    }
    // S244: element ciagu moze nadpisac model uchwytu (np. czarne galki na skrzydlach, uchwyty na szufladach).
    if (item.handleModel) base.handleModel = item.handleModel;
    // S244: element wiszacy moze ustawic typ tasmy LED pod szafka (np. cieple COB).
    if (item.underLight === false) { base.underLight = false; base.underLightType = 'none'; }
    else if (item.underLightType) base.underLightType = item.underLightType;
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

// S228: blaty narożne L - na każdym narożniku, gdzie stykają się dwa ciągi.
// Ciąg z szafką narożną (armB) dostaje blat o głębokości armB (przykrywa narożnik),
// a sąsiedni ciąg zaczyna/kończy blat dokładnie na krawędzi tego blatu (bez zdublowania).
export function applyCornerCountertopPlan(runs, activeRun, activeLay) {
  const entries = (runs || []).map((r) => {
    const isActive = r === activeRun || (r && activeRun && r.id && r.id === activeRun.id);
    return { run: r, lay: isActive ? activeLay : computeLayout(r) };
  });
  activeLay.cornerTops = [];
  activeLay.cornerTopsAll = [];
  activeLay.counterRunsByRun = {};
  activeLay.baseItemsByRun = {};
  entries.forEach((e) => {
    if (e.lay !== activeLay) e.lay.cornerTops = e.lay.cornerTops || [];
    if (e.run && e.run.id) {
      activeLay.counterRunsByRun[e.run.id] = e.lay.counterRuns;
      activeLay.baseItemsByRun[e.run.id] = e.lay.baseItems;
    }
  });
  const byWall = new Map();
  entries.forEach((e) => { if (isFreeRun(e.run)) return; if (!byWall.has(e.run.wall)) byWall.set(e.run.wall, e); });
  const sideInfo = (wall, end) => {
    const e = byWall.get(wall);
    if (!e) return null;
    const lay = e.lay;
    const crs = lay.counterRuns;
    const bases = lay.baseItems;
    if (!bases || !bases.length) return null;
    const off = layoutOff(e.run);
    const wl = Number(e.run.wallLength) || 0;
    const b = end === 'start' ? bases[0] : bases[bases.length - 1];
    const isCorner = !!(b && b.type && isCornerKind(b.type.kind));
    const atCorner = isCorner && (end === 'start' ? (off + b.x0 <= 1) : (wl > 0 && off + b.x1 >= wl - 1));
    const cr = crs && crs.length ? (end === 'start' ? crs[0] : crs[crs.length - 1]) : null;
    const reaches = !!(cr && (end === 'start' ? (off + cr.x0 <= 1) : (wl > 0 && off + cr.x1 >= wl - 1)));
    return { entry: e, end, off, wl, b, isCorner, atCorner, cr, crs, reaches,
      armA: atCorner ? b.width : 0,
      armB: atCorner ? cornerArmBOf(b.item, b.type) : 0 };
  };
  Object.keys(CORNER_SIDES).forEach((cid) => {
    const infos = CORNER_SIDES[cid].map(([wall, end]) => sideInfo(wall, end)).filter(Boolean);
    if (!infos.length) return;
    const cabSides = infos.filter((x) => x.atCorner);
    if (cabSides.length) {
      const owner = cabSides[0];
      const armA = owner.armA, armB = owner.armB;
      const isActiveOwner = owner.entry.run === activeRun || (owner.entry.run.id && activeRun && owner.entry.run.id === activeRun.id);
      if (isActiveOwner) {
        activeLay.cornerTops.push({ sCenter: (owner.b.x0 + owner.b.x1) / 2, width: armA, depth: armB });
      }
      activeLay.cornerTopsAll.push({
        cornerId: cid, wall: owner.entry.run.wall, runId: owner.entry.run.id,
        sCenter: (owner.b.x0 + owner.b.x1) / 2, width: armA, depth: armB,
        armA: armA, armB: armB
      });
      // ciag wlasciciela: zwykly blat zaczyna sie za szafka narozna (bez zdublowania z blatem naroznym)
      if (owner.cr) {
        if (owner.end === 'start') owner.cr.x0 = Math.max(owner.cr.x0, owner.b.x1);
        else owner.cr.x1 = Math.min(owner.cr.x1, owner.b.x0);
        if (owner.cr.x1 <= owner.cr.x0) owner.cr.x0 = owner.cr.x1;
      }
      // sasiedni ciag: blat konczy sie na krawedzi blatu naroznego (armB wzdluz jego sciany)
      infos.forEach((x) => {
        if (x === owner || x.atCorner || !x.cr) return;
        if (x.end === 'start') {
          const lim = armB - x.off;
          if (x.cr.x0 < lim) x.cr.x0 = Math.min(x.cr.x1 - 10, lim);
        } else {
          const lim = x.wl - armB - x.off;
          if (x.cr.x1 > lim) x.cr.x1 = Math.max(x.cr.x0 + 10, lim);
        }
        if (x.cr.x1 <= x.cr.x0) x.cr.x0 = x.cr.x1;
      });
      return;
    }
    // brak szafki naroznej przy styku (nie powinno wystapic) - tylko przyciecie, bez 'Blatu L'
    const reaching = infos.filter((x) => x.reaches);
    if (!reaching.length) return;
    const owner = reaching[0];
    infos.forEach((x) => {
      if (x === owner || !x.cr) return;
      if (x.end === 'start') {
        const lim = TOP_DEPTH - x.off;
        if (x.cr.x0 < lim) x.cr.x0 = Math.min(x.cr.x1 - 10, lim);
      } else {
        const lim = x.wl - TOP_DEPTH - x.off;
        if (x.cr.x1 > lim) x.cr.x1 = Math.max(x.cr.x0 + 10, lim);
      }
      if (x.cr.x1 <= x.cr.x0) x.cr.x0 = x.cr.x1;
    });
  });
  return activeLay;
}

// ───────────────────────── S234/S234c: blat L/U jako komplet (łączenia proste 90°) ─────────────────────────
// Obrys blatu L/U z prostokątów przebiegów (ściana × głębokość) + płyty narożne.
// Zwraca wielokąt w układzie płyty (x = X pokoju, y = -Z pokoju, wyśrodkowany) oraz linie łączeń 90°.
function wallStripRect(run, s0, s1, depth, W, D) {
  const gw = wallGeom(run.wall, W, D);
  const pts = [[s0, 0], [s1, 0], [s1, depth], [s0, depth]].map(([s, dd]) => ({
    x: gw.ox + gw.ux * s + gw.nx * dd,
    z: gw.oz + gw.uz * s + gw.nz * dd
  }));
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
  return { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), z0: Math.min.apply(null, zs), z1: Math.max.apply(null, zs) };
}
function rectUnionLoops(rects) {
  const good = (rects || []).filter((r) => r && r.x1 - r.x0 > 1 && r.z1 - r.z0 > 1);
  if (!good.length) return [];
  const xs = Array.from(new Set(good.flatMap((r) => [r.x0, r.x1]))).sort((a, b) => a - b);
  const zs = Array.from(new Set(good.flatMap((r) => [r.z0, r.z1]))).sort((a, b) => a - b);
  const nx = xs.length - 1, nz = zs.length - 1;
  if (nx < 1 || nz < 1) return [];
  const covered = (i, j) => {
    if (i < 0 || j < 0 || i >= nx || j >= nz) return false;
    const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
    return good.some((r) => cx > r.x0 && cx < r.x1 && cz > r.z0 && cz < r.z1);
  };
  const edges = new Map();
  const addEdge = (a, b) => {
    if (!edges.has(a)) edges.set(a, []);
    edges.get(a).push(b);
  };
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      if (!covered(i, j)) continue;
      const a = i + ',' + j, b = (i + 1) + ',' + j, c = (i + 1) + ',' + (j + 1), d = i + ',' + (j + 1);
      if (!covered(i, j - 1)) addEdge(a, b);
      if (!covered(i + 1, j)) addEdge(b, c);
      if (!covered(i, j + 1)) addEdge(c, d);
      if (!covered(i - 1, j)) addEdge(d, a);
    }
  }
  const loops = [];
  while (edges.size) {
    const start = edges.keys().next().value;
    const loop = [start];
    let cur = start;
    let guard = 0;
    while (guard++ < 100000) {
      const buf = edges.get(cur);
      if (!buf || !buf.length) break;
      const next = buf.pop();
      if (!buf.length) edges.delete(cur);
      if (next === start) break;
      loop.push(next);
      cur = next;
    }
    if (loop.length >= 4) loops.push(loop);
  }
  if (!loops.length) return [];
  const toPts = (loop) => loop.map((k) => { const [i, j] = k.split(',').map(Number); return { x: xs[i], z: zs[j] }; });
  const signedAreaOf = (pts) => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p.x * q.z - q.x * p.z; }
    return a / 2;
  };
  // S234b: zwracamy WSZYSTKIE zewnętrzne pętle (odcinki odcięte słupkiem/wysoką), nie tylko największą.
  // Pętle otworów (ujemna orientacja) pomijamy.
  const loopsPts = loops.map(toPts).map((pts) => ({ pts, signed: signedAreaOf(pts) }))
    .filter((o) => o.signed > 0.5)
    .sort((a, b) => b.signed - a.signed);
  return loopsPts.map(({ pts, signed }) => {
    // usuń zbędne punkty współliniowe (siatka union daje ich dużo)
    const simp = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[(i - 1 + pts.length) % pts.length], q = pts[i], r = pts[(i + 1) % pts.length];
      const cross = (q.x - p.x) * (r.z - q.z) - (q.z - p.z) * (r.x - q.x);
      if (Math.abs(cross) > 0.01) simp.push(q);
    }
    return { pts: simp.length >= 3 ? simp : pts, area: signed };
  });
}

const PLAN_WALL_ORDER = ['left', 'back', 'right', 'front'];
const PLAN_RUN_LETTERS = 'ABCD';
const ROOM_CORNERS = {
  'back-left': { x: 'L', z: 'B' }, 'back-right': { x: 'R', z: 'B' },
  'front-left': { x: 'L', z: 'F' }, 'front-right': { x: 'R', z: 'F' }
};
function cornerPtsFor(cid, W, D, rect) {
  const xL = -W / 2 + WALL_T, xR = W / 2 - WALL_T, zB = -D / 2 + WALL_T, zF = D / 2 - WALL_T;
  if (rect) {
    if (cid === 'back-left') return { c: { x: rect.x0, z: rect.z0 }, inner: { x: rect.x1, z: rect.z1 } };
    if (cid === 'back-right') return { c: { x: rect.x1, z: rect.z0 }, inner: { x: rect.x0, z: rect.z1 } };
    if (cid === 'front-left') return { c: { x: rect.x0, z: rect.z1 }, inner: { x: rect.x1, z: rect.z0 } };
    return { c: { x: rect.x1, z: rect.z1 }, inner: { x: rect.x0, z: rect.z0 } };
  }
  const d = TOP_DEPTH;
  if (cid === 'back-left') return { c: { x: xL, z: zB }, inner: { x: xL + d, z: zB + d } };
  if (cid === 'back-right') return { c: { x: xR, z: zB }, inner: { x: xR - d, z: zB + d } };
  if (cid === 'front-left') return { c: { x: xL, z: zF }, inner: { x: xL + d, z: zF - d } };
  return { c: { x: xR, z: zF }, inner: { x: xR - d, z: zF - d } };
}

// Zwraca plan blatu L/U (jeden obrys + łączenia proste 90°; mitra 45° tylko po wyborze). Nie zmienia stanu grupy.
export function buildCountertopPlan(runsArg, activeRunArg, activeLayArg) {
  const runs = Array.isArray(runsArg) ? runsArg : ensureKitchenRuns();
  const activeRun = activeRunArg || ensureKitchenRun();
  let lay = activeLayArg && activeLayArg.counterRunsByRun ? activeLayArg : computeLayout(activeRun);
  if (!lay.counterRunsByRun) applyCornerCountertopPlan(runs, activeRun, lay);
  const room = store.room || {};
  const W = Math.max(1200, Number(room.width) || 3000);
  const D = Math.max(1200, Number(room.depth) || 4000);
  const rects = [];
  const byWall = new Map();
  runs.forEach((r) => { if (r && r.wall && !isFreeRun(r) && !byWall.has(r.wall)) byWall.set(r.wall, r); });
  const runHasTop = new Map();
  runs.forEach((r) => {
    if (!r || isFreeRun(r)) return;
    const crs = lay.counterRunsByRun[r.id] || [];
    const off = layoutOff(r);
    let has = false;
    crs.forEach((cr) => {
      const w = cr.x1 - cr.x0;
      if (w < 10) return;
      has = true;
      rects.push(wallStripRect(r, off + cr.x0, off + cr.x1, TOP_DEPTH, W, D));
    });
    runHasTop.set(r.id, has);
  });
  (lay.cornerTopsAll || []).forEach((ct) => {
    const owner = runs.find((r) => r && r.id === ct.runId) || byWall.get(ct.wall);
    if (!owner) return;
    const off = layoutOff(owner);
    rects.push(wallStripRect(owner, off + ct.sCenter - ct.width / 2, off + ct.sCenter + ct.width / 2, ct.depth, W, D));
  });
  const outlines = rectUnionLoops(rects);
  if (!outlines.length || outlines[0].pts.length < 3) return null;
  // S234b: każda zewnętrzna pętla = osobny element monolitu (główny L/U + odcinki odcięte słupkiem).
  const loops = outlines.map((o) => {
    const xs = o.pts.map((p) => p.x), zs = o.pts.map((p) => p.z);
    const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    const z0 = Math.min.apply(null, zs), z1 = Math.max.apply(null, zs);
    const lcx = (x0 + x1) / 2, lcz = (z0 + z1) / 2;
    const toLocal = (p) => ({ x: Math.round((p.x - lcx) * 10) / 10, y: Math.round(-(p.z - lcz) * 10) / 10 });
    return {
      area: Math.round(o.area), polyWorld: o.pts, poly: o.pts.map(toLocal),
      bbox: { x0, x1, z0, z1, width: x1 - x0, depth: z1 - z0, cx: lcx, cz: lcz }
    };
  });
  const main = loops[0];
  const bx0 = main.bbox.x0, bx1 = main.bbox.x1, bz0 = main.bbox.z0, bz1 = main.bbox.z1;
  const cx = main.bbox.cx, cz = main.bbox.cz;
  const local = (p) => ({ x: Math.round((p.x - cx) * 10) / 10, y: Math.round(-(p.z - cz) * 10) / 10 });
  const ordered = PLAN_WALL_ORDER.map((w) => byWall.get(w)).filter((r) => r && runHasTop.get(r.id));
  const letters = new Map();
  ordered.forEach((r, i) => letters.set(r.id, PLAN_RUN_LETTERS[i] || ('R' + i)));
  const joints = [];
  const jointMode = resolveBlatJoint(activeRun);
  Object.keys(CORNER_SIDES).forEach((cid) => {
    const sides = CORNER_SIDES[cid];
    const rA = byWall.get(sides[0][0]), rB = byWall.get(sides[1][0]);
    if (!rA || !rB || !runHasTop.get(rA.id) || !runHasTop.get(rB.id)) return;
    const ct = (lay.cornerTopsAll || []).find((x) => x.cornerId === cid);
    let owner = null, ctRect = null;
    if (ct) {
      owner = runs.find((r) => r && r.id === ct.runId) || byWall.get(ct.wall);
      if (owner) {
        const off = layoutOff(owner);
        ctRect = wallStripRect(owner, off + ct.sCenter - ct.width / 2, off + ct.sCenter + ct.width / 2, ct.depth, W, D);
      }
    }
    const l1 = letters.get(rA.id), l2 = letters.get(rB.id);
    const id = [l1, l2].sort().join('-');
    if (jointMode === 'miter') {
      const cp = cornerPtsFor(cid, W, D, ctRect);
      const dx = cp.inner.x - cp.c.x, dz = cp.inner.z - cp.c.z;
      const ang = Math.round(Math.atan2(Math.abs(dz), Math.abs(dx)) * 180 / Math.PI);
      joints.push({
        id, cornerId: cid, kind: 'miter', angle: ang, is45: Math.abs(ang - 45) <= 1, is90: false,
        length: Math.round(Math.sqrt(dx * dx + dz * dz)),
        x1: cp.c.x, z1: cp.c.z, x2: cp.inner.x, z2: cp.inner.z,
        local: [local(cp.c), local(cp.inner)],
        runA: rA.id, runB: rB.id, letterA: l1, letterB: l2
      });
      return;
    }
    // S234c: łączenie proste 90° — linia prostopadła do ściany sąsiedniego ciągu na styku z narożnikiem.
    const ownerWall = owner ? owner.wall : sides[0][0];
    const otherSide = sides.find(([w]) => w !== ownerWall) || sides[sides.length - 1];
    const rO = byWall.get(otherSide[0]);
    const crsO = rO ? (lay.counterRunsByRun[rO.id] || []) : [];
    const crO = otherSide[1] === 'start' ? crsO[0] : crsO[crsO.length - 1];
    if (!rO || !crO) return;
    const sSeam = layoutOff(rO) + (otherSide[1] === 'start' ? crO.x0 : crO.x1);
    const gwO = wallGeom(rO.wall, W, D);
    const p1 = { x: gwO.ox + gwO.ux * sSeam, z: gwO.oz + gwO.uz * sSeam };
    const p2 = { x: p1.x + gwO.nx * TOP_DEPTH, z: p1.z + gwO.nz * TOP_DEPTH };
    joints.push({
      id, cornerId: cid, kind: 'butt', angle: 90, is45: false, is90: true,
      length: Math.round(TOP_DEPTH),
      x1: p1.x, z1: p1.z, x2: p2.x, z2: p2.z,
      local: [local(p1), local(p2)],
      runA: rA.id, runB: rB.id, letterA: l1, letterB: l2
    });
  });
  joints.sort((a, b) => a.id.localeCompare(b.id));
  const shape = ordered.length >= 4 ? 'O' : (ordered.length === 3 ? 'U' : 'L');
  return {
    shape, runIds: ordered.map((r) => r.id), walls: ordered.map((r) => r.wall),
    letters: Object.fromEntries(Array.from(letters.entries())),
    rects, poly: main.poly, polyWorld: main.polyWorld, loops,
    bbox: { x0: bx0, x1: bx1, z0: bz0, z1: bz1, width: bx1 - bx0, depth: bz1 - bz0, cx, cz },
    joints, jointKind: jointMode, joints45: joints.filter((j) => j.is45).length,
    joints90: joints.filter((j) => j.angle === 90).length, area: main.area,
    totalArea: loops.reduce((s, l) => s + l.area, 0)
  };
}

function shouldUseMonolith(allRuns, activeRun, plan) {
  if (resolveBlatMode(activeRun) !== 'monolith') return false;
  if (!plan || (plan.shape !== 'L' && plan.shape !== 'U')) return false;
  if (!plan.joints || plan.joints.length < 1) return false;
  if ((plan.runIds || []).length < 2) return false;
  return true;
}

// Wycięcia (zlew/płyta) ze wszystkich przebiegów blatu L/U w układzie świata.
function monolithCutoutWorlds(plan, allRuns, lay, W, D) {
  const out = [];
  (plan.runIds || []).forEach((rid) => {
    const run = allRuns.find((r) => r && r.id === rid);
    if (!run) return;
    const crs = lay.counterRunsByRun[rid] || [];
    const bases = lay.baseItemsByRun[rid] || [];
    const off = layoutOff(run);
    const gw = wallGeom(run.wall, W, D);
    crs.forEach((cr) => {
      counterCutoutsFor(bases, cr).forEach((c) => {
        const s = off + cr.x0 + c.x;
        const dc = TOP_DEPTH - c.front - c.d / 2;
        const wx = gw.ox + gw.ux * s + gw.nx * dc;
        const wz = gw.oz + gw.uz * s + gw.nz * dc;
        const side = run.wall === 'left' || run.wall === 'right';
        out.push({ type: c.type, r: c.r, wx, wz, w: side ? c.d : c.w, d: side ? c.w : c.d });
      });
    });
  });
  return out;
}
function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = (pts || []).length - 1; i < (pts || []).length; j = i++) {
    const a = pts[i], b = pts[j];
    const hit = ((a.z > z) !== (b.z > z)) && (x < (b.x - a.x) * (z - a.z) / ((b.z - a.z) || 1e-9) + a.x);
    if (hit) inside = !inside;
  }
  return inside;
}
// S234b: wycięcia przypisane do konkretnej pętli (głównej lub odciętego odcinka) w jej układzie płyty.
function monolithCutoutHolesForLoop(loop, worlds) {
  const cx = loop.bbox.cx, cz = loop.bbox.cz;
  const polyW = loop.polyWorld || [];
  return (worlds || []).filter((h) => pointInPoly(h.wx, h.wz, polyW)).map((h) => ({
    type: h.type, r: h.r,
    x: Math.round((h.wx - cx) * 10) / 10,
    y: Math.round(-(h.wz - cz) * 10) / 10,
    w: h.w, d: h.d
  }));
}

export function insertKitchenIntoProject(opts) {
  opts = opts || {};
  if (opts.run) setKitchenRun(opts.run);
  const run = ensureKitchenRun();
  if (!run) return { groups: 0, elements: 0 };
  let lay = computeLayout(run);
  if (!store.state) return { groups: 0, elements: 0 };
  if (opts.pushUndo !== false) store.pushUndo('Wstawienie kuchni');
  // S228: przy wielu ciągach wstawienie aktualizuje TYLKO bieżący ciąg (inne zostają).
  const allRuns = ensureKitchenRuns();
  const multiRun = allRuns.length > 1;
  // S234: najpierw policz plan blatu L/U — jeśli będzie monolit, usuń także kawałki blatu innych ciągów.
  lay = applyCornerCountertopPlan(allRuns, run, lay);
  const planPre = buildCountertopPlan(allRuns, run, lay);
  const monolithPre = shouldUseMonolith(allRuns, run, planPre);
  // S236b: monolit L/U (ściany) i blat wyspy/półwyspu to niezależne grupy.
  // Wstawienie wyspy usuwa tylko swoje grupy (kitchenRunId === run.id); nie kasuje monolitu L/U.
  // Wstawienie ciągu ściennego usuwa swoje grupy + stary monolit L/U (zbudowany na nowo), ale nigdy blatów wolnostojących.
  const freeRunIns = isFreeRun(run);
  const oldGids = new Set((store.state.groups || []).filter((g) => {
    if (!g || !g.kitchenRun) return false;
    if (g.kitchenRunId === run.id) return true;
    if (freeRunIns) return false;
    const isFreeTop = !!(g.kitchenIslandTop || g.kitchenFreeRun === 'island' || g.kitchenFreeRun === 'peninsula');
    if (isFreeTop) return false;
    if (g.kitchenMonolith) return true;
    if (monolithPre && g.kitchenPart === 'countertop') return true;
    if (!multiRun) return true;
    return false;
  }).map((g) => g.id));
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
  const gw = runGeom(run, W, D, lay);
  const off = isIslandRun(run) ? 0 : (run.alignEnd ? 0 : (Number(run.offset) || 0));
  const cm = counterMetrics(run);
  const topT = cm.thickness, topCenterY = cm.center, topSurfaceY = cm.top;
  const at = (s, depth) => ({
    x: gw.ox + gw.ux * (off + s) + gw.nx * (depth / 2),
    z: gw.oz + gw.uz * (off + s) + gw.nz * (depth / 2)
  });
  const pt = (s, depth) => ({
    x: gw.ox + gw.ux * (off + s) + gw.nx * depth,
    z: gw.oz + gw.uz * (off + s) + gw.nz * depth
  });
  let newGroups = 0;
  let newElements = 0;

  const addGroup = (els, meta, name) => {
    const gid = store.newId('g');
    const axis = meta.axis;
    templates.rotateElements(els, meta.rotation != null ? meta.rotation : gw.ry);
    els.forEach((e) => {
      e.groupId = gid;
      e.transform = e.transform || { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
      e.transform.x = (e.transform.x || 0) + axis.x;
      e.transform.z = (e.transform.z || 0) + axis.z;
      e.transform.y = (e.transform.y || 0) + (meta.baseY || 0);
    });
    store.state.elements = (store.state.elements || []).concat(els);
    const grp = { id: gid, name: name, memberIds: els.map((e) => e.id), kitchenRun: true, kitchenRunId: run.id, kitchenWall: run.wall };
    if (meta.cornerTop) grp.kitchenCorner = true;
    if (meta.monolith) {
      grp.kitchenMonolith = true;
      grp.kitchenBlatShape = meta.shape;
      grp.kitchenJoints = meta.joints || [];
    }
    if (meta.itemId) grp.kitchenItemId = meta.itemId;
    if (meta.part) grp.kitchenPart = meta.part;
    if (meta.kind) grp.kitchenKind = meta.kind;
    if (meta.assembly) grp.assembly = meta.assembly;
    if (isFreeRun(run)) grp.kitchenFreeRun = run.wall;
    if (meta.islandTop) { grp.kitchenIslandTop = true; grp.kitchenTopOverhang = meta.overhang || 0; grp.kitchenTopCornerRadius = meta.cornerRadius || 0; }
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
    if (tp.key === 'dishwasher' || tp.key === 'dishwasher-450') {
      const axis = at(sCenter, dims.d);
      const el = {
        id: store.newId(), type: 'appliance', appliance: 'dishwasher', name: T('dec.dishwasher'), kitchenRun: true,
        materialId: run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id) || null,
        width: dims.w, height: dims.h, depth: dims.d, grain: 0,
        transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
      };
      addGroup([el], { axis, baseY: 0, itemId: it.item.id, kind: 'dishwasher' }, 'K' + it.num + ' · ' + T(tp.labelKey));
      return;
    }
    const params = buildParamsFor(tp, dims, run, it.item);
    if (tp.key === 'fridge') {
      // S295: skrzydła lodówki i front nad lodówką otwierają się w stronę wolną od ciągu
      params.hingeSide = (it.item && (it.item.doorOpenDir === 'left' || it.item.doorOpenDir === 'right')) ? it.item.doorOpenDir : fridgeHingeSide(it, lay);
    }
    const els = templates.generateFor(tp.kind, params);
    // S230: szafka narożna ma obrys A×B (armA × armB) — bryła ma głębokość armB (domyślnie 900), nie dims.d (560).
    // Przy dims.d szafka wchodziła ~170 mm w ścianę i sięgała tylko ~730 mm w pokój (zamiast 900).
    const posD = isCornerKind(tp.kind) ? Math.max(dims.d, Number(params.armB) || cornerArmBDefault(tp)) : dims.d;
    const axis = at(sCenter, posD);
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
        // S244e: listwa nad piekarnikiem - front piekarnika (595) kończy się ~60 mm pod blatem; listwa domyka front do blatu
        const cabTop = legH + dims.h;
        const ovTopY = ovEl.transform.y + ovH;
        const railH = Math.max(24, cabTop - ovTopY - 3);
        const railMatId = run.material || run.bodyMaterial || null;
        const railEl = {
          id: store.newId(), type: 'panel', name: T('n.ovenRail'),
          width: Math.max(100, dims.w - 6), height: railH, thickness: Number(params.thickness) || 18,
          materialId: railMatId, grain: 0,
          edgeBanding: { top: true, bottom: true, left: true, right: true },
          transform: { x: 0, y: cabTop - railH / 2, z: dims.d / 2 + (Number(params.thickness) || 18) / 2, rx: 0, ry: 0, rz: 0 }
        };
        addGroup([railEl], { axis, baseY: 0, itemId: it.item.id, part: 'c-oven-rail', kind: 'listwa' }, 'K' + it.num + ' · ' + T('n.ovenRail'));
      }
      const cr = lay.counterRuns.find((r) => sCenter >= r.x0 - 0.5 && sCenter <= r.x1 + 0.5);
      if (cr) {
        const hobW = Math.min(600, Math.max(400, dims.w - 20));
        const hobEl = decorElementFor('kuchenka-indukcyjna', { width: hobW, height: 40, depth: 520 });
        if (hobEl) {
          hobEl.transform.y = topSurfaceY;
          hobEl.transform.z = 5;
          const hobAxis = at(sCenter, TOP_DEPTH);
          addGroup([hobEl], { axis: hobAxis, baseY: 0, itemId: it.item.id, part: 'agd-hob', kind: 'kuchenka-indukcyjna' }, 'K' + it.num + ' · ' + T('dec.kuchenkaIndukcyjna'));
        }
      }
    }
    // Zlew wbudowany w blat nad szafką pod zlew
    if (isSinkUnit(tp) && it.item.sinkDecor !== false) {
      const sinkSize = kitchenSinkSize(dims.w);
      const sinkEl = decorElementFor('zlew', { width: sinkSize.w, height: 200, depth: sinkSize.d });
      if (sinkEl) {
        // typ zlewu z kreatora + przesunięcie do przodu: bateria przed parapetem okna
        sinkEl.sinkType = normalizeSinkType(it.item.sinkType);
        if (sinkEl.sinkType === 'ceramic') sinkEl.sinkColor = normalizeSinkColor(it.item.sinkColor);
        if (sinkEl.sinkType === 'drainer') sinkEl.sinkDrainSide = normalizeSinkDrainSide(it.item.sinkDrainSide);
        sinkEl.transform.y = topSurfaceY;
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
        // S244: fronty lodówki w stylu ciągu (shaker/milled + mat/gloss) i model uchwytu (np. czarne gałki).
        const frFS = itemFrontStyle(it.item, run);
        if (frFS !== 'flat') { frEl.frontStyle = frFS; if (frFS === 'milled') frEl.frontProfile = itemFrontProfile(it.item, run); }
        const frFin = itemFinish(it.item, run);
        if (frFin) frEl.finish = frFin;
        if (it.item && it.item.handleModel) frEl.handleModel = it.item.handleModel;
        // S244e: za skrzydłami widoczne wnętrze lodówki (komora, półki, szuflady) - deko rysuje je zamiast płaskich frontów
        frEl.fridgeInterior = true;
        frEl.transform.y = nicheB;
        frEl.transform.z = 16; // przód lodówki ~16 mm przed frontem obudowy (jak piekarnik)
        // S244d: skrzydła lodówki do zabudowy (zamrażalnik na dole + chłodziarka u góry) jako elementy 'door' — otwierają się po dwukliku.
        // S295: skrzydła nakładane na całą szerokość obudowy i licowe z frontami obudowy/ciągu (koniec z 16 mm
        // wystawaniem i węższymi skrzydłami w niszy); zawiasy po stronie wolnej od ciągu (params.hingeSide),
        // uchwyty pionowe przy szczelinie (jak w lodówce).
        const frReveal = 4, frSeam = 4;
        // S305: dolne, mniejsze skrzydło = zamrażalnik (~36%), górne = chłodziarka (~64%).
        const frLowH = Math.round((frH - frSeam) * 0.36);
        const frUpH = frH - frReveal - (frLowH + frSeam);
        const frDoorW = Math.max(300, dims.w - 8);
        const frDoorZ = dims.d / 2 + 9;
        const frHinge = params.hingeSide === 'left' ? 'left' : 'right';
        const ebAllFr = { top: true, bottom: true, left: true, right: true };
        const frDoor = (nameKey, dh, yBottom, nearTop) => {
          const hnLen = Math.min(400, dh * 0.55);
          const handleY = (nearTop ? 1 : -1) * (dh / 2 - 70 - hnLen / 2);
          const de = {
            id: store.newId(), type: 'door', doorType: 'swing', name: T(nameKey),
            width: frDoorW, height: dh, thickness: 18, materialId: frEl.materialId, grain: 0,
            hingeCount: templates.hingeCountFor(dh, frDoorW), hingeSide: frHinge, hingeModel: 'blum-clip',
            handle: true, edgeBanding: ebAllFr,
            transform: { x: 0, y: yBottom + dh / 2, z: frDoorZ, rx: 0, ry: 0, rz: 0 }
          };
          if (frEl.handleModel) de.handleModel = frEl.handleModel;
          if (frFS !== 'flat') { de.frontStyle = frFS; if (frFS === 'milled') de.frontProfile = frEl.frontProfile; }
          if (frFin) de.finish = frFin;
          de.handleY = Math.round(handleY);
          return de;
        };
        const frDoors = [frDoor('n.fridgeDoorLower', frLowH - frReveal, nicheB + frReveal, true), frDoor('n.fridgeDoorUpper', frUpH, nicheB + frLowH + frSeam, false)];
        addGroup([frEl].concat(frDoors), { axis, baseY: 0, itemId: it.item.id, part: 'agd-fridge', kind: 'lodowka-do-zabudowy' }, 'K' + it.num + ' · ' + T('dec.fridgebuilt'));
      }
    }
    // S238: lodówka podblatowa — dekoracja (drzwi 600×714 w materiale kuchni, kratka wentylacyjna, korpus) na całą szafkę
    if (tp.key === 'fridge-under') {
      const frEl = decorElementFor('lodowka-podblatowa', { width: dims.w, height: dims.h, depth: dims.d, noCollide: true, materialId: run.material || run.bodyMaterial || null });
      if (frEl) {
        frEl.transform.y = 0;
        frEl.transform.z = 0;
        addGroup([frEl], { axis, baseY: 0, itemId: it.item.id, part: 'agd-fridge-under', kind: 'lodowka-podblatowa' }, 'K' + it.num + ' · ' + T('dec.fridgeUnder'));
      }
    }
    // Słupek z wbudowanym piekarnikiem / mikrofalą (S140): urządzenia jako dekoracje w niszach słupka
    if (tp.ovenTower) {
      const cfg = templates.normalizeTallOvenConfig(it.item.agdConfig);
      const sl = templates.tallOvenSlots(dims.h, cfg);
      const frontZ = dims.d / 2 + 16; // przód AGD ~16 mm przed frontem obudowy (jak piekarnik/lodówka)
      if (sl.ovenBottom != null) {
        const ovW = Math.min(tp.ovenWidth || 595, Math.max(200, dims.w - 4));
        const ovEl = decorElementFor(tp.ovenWidth === 450 ? 'piekarnik-450' : 'piekarnik', { width: ovW, height: sl.ovenH, depth: Math.min(560, dims.d), noCollide: true });
        if (ovEl) {
          ovEl.transform.y = sl.ovenBottom;
          ovEl.transform.z = frontZ; // geometria piekarnika ma przód w z=0
          addGroup([ovEl], { axis, baseY: 0, itemId: it.item.id, part: 'agd-oven', kind: 'piekarnik' }, 'K' + it.num + ' · ' + T('dec.piekarnik'));
        }
      }
      if (sl.mwBottom != null) {
        const mwW = Math.min(tp.ovenWidth || 595, Math.max(200, dims.w - 4));
        const mwD = 380;
        const mwEl = decorElementFor('mikrofala-do-zabudowy', { width: mwW, height: sl.mwH, depth: mwD, noCollide: true });
        if (mwEl) {
          mwEl.transform.y = sl.mwBottom;
          mwEl.transform.z = frontZ - mwD / 2; // geometria mikrofali ma przód w z=+depth/2
          addGroup([mwEl], { axis, baseY: 0, itemId: it.item.id, part: 'agd-microwave', kind: 'mikrofala-do-zabudowy' }, 'K' + it.num + ' · ' + T('dec.microwaveBuilt'));
        }
      }
      if (sl.warmerBottom != null) {
        // S229: podgrzewacz do zabudowy nad mikrofalą (np. 595×141)
        const wmW = Math.min(tp.ovenWidth || 595, Math.max(200, dims.w - 4));
        const wmD = 560;
        const wmEl = decorElementFor('podgrzewacz-do-zabudowy', { width: wmW, height: sl.warmerH, depth: wmD, noCollide: true });
        if (wmEl) {
          wmEl.transform.y = sl.warmerBottom;
          wmEl.transform.z = frontZ - wmD / 2; // geometria podgrzewacza ma przód w z=+depth/2
          addGroup([wmEl], { axis, baseY: 0, itemId: it.item.id, part: 'agd-warmer', kind: 'podgrzewacz' }, 'K' + it.num + ' · ' + T('dec.warmerBuilt'));
        }
      }
    }
    // S157: reling pod szafką wiszącą (akcesorium; BOM liczy reling po elemencie).
    if (isUpper && it.item.wallReling) {
      const relH = 80, relD = 46;
      const relW = Math.min(500, Math.max(160, dims.w - 60));
      const relMat = run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id) || null;
      const rel = { id: store.newId(), type: 'appliance', appliance: 'reling', name: T('n.reling'), materialId: relMat, width: relW, height: relH, depth: relD, grain: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
      addGroup([rel], { axis: at(sCenter, Math.max(80, dims.d - 24)), baseY: WALL_BASE_Y - 18 - relH, itemId: it.item.id, part: 'reling', kind: 'reling' }, 'K' + it.num + ' · ' + T('n.reling'));
    }
  });

  // S228b: blaty narożne w rozmiarze szafki narożnej (np. 900x900) + zwykle blaty przyciete do nich.
  // S234c: dla L/U domyślnie jeden blat — komplet z prostymi łączeniami 90° (monolith), zamiast kawałków.
  // S236: okap wyspowy + hokery barowe nad/pod blatem wyspy lub półwyspu.
  if (isFreeRun(run)) {
    const freeLen = Math.max(0, lay.lowerLen);
    const topD = islandTopDepth(run);
    if (isIslandRun(run) && run.islandHood) {
      const ceilH = Math.max(1800, Number(run.ceilingHeight) || Number(room.height) || 2500);
      const bottom = clampNum(run.islandHoodBottom, 1600, 1200, Math.max(1200, ceilH - 200));
      const hoodH = Math.max(120, ceilH - bottom);
      const hoodW = clampNum(run.islandHoodWidth, 900, 600, 1200);
      const hoodEl = decorElementFor('okap-wyspowy', { width: hoodW, height: hoodH, depth: 500, noCollide: true });
      if (hoodEl) {
        hoodEl.transform.y = 0;
        const hAxis = pt(freeLen / 2, (Number(run.islandDepth) || 600) / 2);
        addGroup([hoodEl], { axis: hAxis, baseY: bottom, part: 'agd-hood-island', kind: 'okap-wyspowy', rotation: gw.ry }, T('dec.okapWyspowy'));
      }
    }
    const nh = clampNum(run.islandHokers, 0, 0, ISLAND_HOKER_MAX);
    if (nh > 0 && freeLen > 0) {
      const over = normalizeIslandOverhang(run.islandOverhang);
      const bodyD = normalizeIslandDepth(run.islandDepth, ISLAND_DEFAULT_DEPTH);
      const zc = over >= 300 ? topD - Math.min(200, over / 2) : bodyD + 200;
      for (let i = 0; i < nh; i++) {
        const s = (freeLen * (i + 0.5)) / nh;
        const hk = decorElementFor('hoker', { width: 400, height: 900, depth: 400, noCollide: true });
        if (!hk) continue;
        hk.transform.y = 0;
        const hAxis = pt(s, zc);
        addGroup([hk], { axis: hAxis, baseY: 0, part: 'hoker', kind: 'hoker', rotation: gw.ry + 180 }, T('dec.hoker') + ' ' + (i + 1));
      }
    }
  }

  lay = applyCornerCountertopPlan(allRuns, run, lay);
  const plan = buildCountertopPlan(allRuns, run, lay);
  const monolithOn = !isFreeRun(run) && shouldUseMonolith(allRuns, run, plan);
  if (isFreeRun(run)) {
    // S236: blat wyspy/półwyspu — jeden monolit (dostęp z 2/4 stron), z przedłużeniem na hokery.
    const crs = lay.counterRuns || [];
    const bLen = crs.length ? (crs[crs.length - 1].x1 - crs[0].x0) : 0;
    if (bLen >= 10) {
      const cw = bLen;
      const s0 = crs[0].x0;
      const topDepth = islandTopDepth(run);
      const tpl = templates.getTemplate('blat');
      const gcr = { x0: s0, x1: s0 + cw };
      const cuts = counterCutoutsFor(lay.baseItems, gcr);
      const mirrorX = Math.abs(gw.ry) === 90 && !isIslandRun(run);
      const cutouts = mirrorX ? cuts.map((c) => Object.assign({}, c, { x: Math.round((cw - c.x) * 10) / 10 })) : cuts;
      const cornerR = normalizeIslandCornerRadius(run.cornerRadius);
      const params = Object.assign({}, tpl.defaults, {
        materialId: run.topMaterial || run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id),
        width: cw, height: topCenterY, depth: topDepth, thickness: topT,
        cornerRadius: cornerR,
        edgeProfile: normalizeBlatEdge(run.blatEdge), cutType: 'none', cutouts
      });
      const els = templates.generateFor('blat', params);
      els.forEach((el) => { el.islandTop = true; el.islandOverhang = normalizeIslandOverhang(run.islandOverhang); el.topDepth = topDepth; if (cornerR > 0) el.cornerRadius = cornerR; });
      const axis = at(s0 + cw / 2, topDepth);
      addGroup(els, {
        axis, baseY: 0, part: 'countertop', kind: 'blat', islandTop: true, overhang: normalizeIslandOverhang(run.islandOverhang), cornerRadius: cornerR,
        assembly: { kind: 'blat', params, origin: { x: axis.x, y: 0, z: axis.z }, rotation: gw.ry }
      }, T('tpl.countertop') + ' ' + (isIslandRun(run) ? T('kt.runIsland') : T('kt.runPeninsula')) + ' ' + fmt(cw) + '×' + fmt(topDepth) + ' mm');
    }
  } else if (monolithOn) {
    const tpl = templates.getTemplate('blat');
    const worlds = monolithCutoutWorlds(plan, allRuns, lay, W, D);
    const joints = plan.joints.map((j) => ({
      id: j.id, angle: j.angle, kind: j.kind || 'butt', is45: j.is45, is90: j.is90 !== false && j.angle === 90, length: j.length,
      x1: j.local[0].x, y1: j.local[0].y, x2: j.local[1].x, y2: j.local[1].y
    }));
    // S234b: monolit może mieć kilka pętli (odcinki odcięte słupkiem/wysoką) — każda jako element blatu.
    const loops = (plan.loops && plan.loops.length) ? plan.loops : [{ bbox: plan.bbox, poly: plan.poly, polyWorld: plan.polyWorld }];
    const els = [];
    let mainParams = null;
    loops.forEach((loop, idx) => {
      const isMain = idx === 0;
      const holes = monolithCutoutHolesForLoop(loop, worlds);
      const sectionLabel = isMain ? null : String.fromCharCode(65 + (plan.runIds ? plan.runIds.length : 1) + idx - 1);
      const params = Object.assign({}, tpl.defaults, {
        materialId: run.topMaterial || run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id),
        width: loop.bbox.width, height: topCenterY, depth: loop.bbox.depth, thickness: topT,
        monolith: true, shape: plan.shape, poly: loop.poly, cutoutHoles: holes,
        joints: isMain ? joints : [], sectionLabel,
        edgeProfile: normalizeBlatEdge(run.blatEdge), cutType: 'none', cutouts: []
      });
      const pe = templates.generateFor('blat', params);
      pe.forEach((el) => { el.transform.x = loop.bbox.cx; el.transform.z = loop.bbox.cz; });
      if (isMain) mainParams = params;
      els.push.apply(els, pe);
    });
    const axis = { x: 0, y: 0, z: 0 };
    addGroup(els, {
      axis, baseY: 0, part: 'countertop', kind: 'blat', monolith: true,
      shape: plan.shape, joints: joints.map((j) => j.id), rotation: 0,
      assembly: { kind: 'blat-monolith', params: mainParams, origin: { x: 0, y: 0, z: 0 }, rotation: 0 }
    }, T('tpl.countertop') + ' ' + plan.shape + ' · ' + (joints.length && joints.every((j) => j.kind === 'miter') ? '45°' : '90°') + ': ' + joints.map((j) => j.id).join(', ') + (loops.length > 1 ? ' (+' + (loops.length - 1) + ')' : ''));
  } else {
  // Blaty
  lay.counterRuns.forEach((cr) => {
    const cw = cr.x1 - cr.x0;
    if (cw < 10) return;
    const sCenter = (cr.x0 + cr.x1) / 2;
    const tpl = templates.getTemplate('blat');
    const cuts = counterCutoutsFor(lay.baseItems, cr);
    // Na ścianach lewych/prawych lokalna oś X płyty biegnie przeciwnie do kierunku ciągu (rotateElements
    // obraca panel o gw.ry), więc wycięcia trzeba odbić względem środka blatu — inaczej otwór pod zlew
    // wypada po drugiej stronie blatu, a pod zlewem zostaje pełna płyta.
    const mirrorX = Math.abs(gw.ry) === 90;
    const cutouts = mirrorX ? cuts.map((c) => Object.assign({}, c, { x: Math.round((cw - c.x) * 10) / 10 })) : cuts;
    const params = Object.assign({}, tpl.defaults, {
      materialId: run.topMaterial || run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id),
      width: cw, height: topCenterY, depth: TOP_DEPTH, thickness: topT,
      edgeProfile: normalizeBlatEdge(run.blatEdge),
      cutType: 'none', cutouts: cutouts
    });
    const els = templates.generateFor('blat', params);
    const axis = at(sCenter, TOP_DEPTH);
    addGroup(els, {
      axis, baseY: 0, part: 'countertop', kind: 'blat',
      assembly: { kind: 'blat', params, origin: { x: axis.x, y: 0, z: axis.z }, rotation: gw.ry }
    }, T('tpl.countertop') + ' ' + fmt(cw) + ' mm');
  });
  // S228b: blat narożny = rozmiar szafki narożnej (armA x armB), osobny odcinek na narożniku.
  (lay.cornerTops || []).forEach((ct) => {
    const tpl = templates.getTemplate('blat');
    const params = Object.assign({}, tpl.defaults, {
      materialId: run.topMaterial || run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id),
      width: ct.width, height: topCenterY, depth: ct.depth, thickness: topT,
      edgeProfile: normalizeBlatEdge(run.blatEdge),
      cutType: 'none', cutouts: []
    });
    const els = templates.generateFor('blat', params);
    const axis = at(ct.sCenter, ct.depth);
    addGroup(els, {
      axis, baseY: 0, part: 'countertop', kind: 'blat', cornerTop: true,
      assembly: { kind: 'blat', params, origin: { x: axis.x, y: 0, z: axis.z }, rotation: gw.ry }
    }, T('tpl.countertop') + ' narożny ' + fmt(ct.width) + '×' + fmt(ct.depth) + ' mm');
  });
  }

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
let addNotice = null;
const panelOpen = { suggest: false, advanced: false }; // S139: komunikat po odmowie dodania szafki gornej (brak miejsca)
let bound = false;
// S142: na telefonie po dodaniu modulu przeskakujemy do podgladu (zakladka Rysunek)
// z paskiem "Dodano: ..." i mignięciem nowej szafki w elewacji.
let mobileAddInfo = null; // { typeKey, width }
let revealId = null;      // id nowo dodanego modulu do podswietlenia w SVG
let revealTimer = null;   // sprzata klase .kt-new po ~1.2 s
// S171: skladanie kuchni na telefonie prosto jak gra — kafelki, kroki i dolny panel (bottom sheet).
let mobileMore = false;      // rozwiniety przycisk "Wiecej typow" w palecie kafelkow
let sheetOpen = false;       // czy dolny panel edycji zaznaczonej szafki jest otwarty
let sheetCollapsed = false;  // panel zwiniety do jednego paska ("Zwin")
let sheetAnim = false;       // animacja wysuwania tylko przy otwarciu/rozwinieciu
let mobileStep = 100;        // krok zmiany szerokosci w panelu: 50 / 100 mm

// Ten sam breakpoint co mobilny uklad kreatora w style.css.
export function isNarrowKitchenView() {
  try {
    const w = (typeof window !== 'undefined') ? window : globalThis;
    const mm = (w && typeof w.matchMedia === 'function') ? w.matchMedia('(max-width: 860px)') : null;
    if (mm && mm.matches) return true;
  } catch (e) {}
  return false;
}

function revealAddedElement(host, id) {
  if (!host || !id) return;
  let target = null, canvas = null;
  try { target = host.querySelector('.kd-canvas [data-kt-id="' + String(id).replace(/"/g, '') + '"]'); } catch (e) {}
  try { canvas = host.querySelector('#kd-canvas'); } catch (e) {}
  const marked = target || canvas;
  if (marked && marked.classList) marked.classList.add('kt-new');
  const scroller = canvas || target;
  if (scroller && typeof scroller.scrollIntoView === 'function') {
    try { scroller.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {
      try { scroller.scrollIntoView(); } catch (e2) {}
    }
  }
  if (revealTimer) { clearTimeout(revealTimer); revealTimer = null; }
  revealTimer = setTimeout(() => {
    revealTimer = null;
    try { if (marked && marked.classList) marked.classList.remove('kt-new'); } catch (e) {}
  }, 1200);
  if (revealTimer && typeof revealTimer.unref === 'function') revealTimer.unref();
}

function afterAddOnMobile(it, tp) {
  if (!isNarrowKitchenView()) return;
  mobileTab = 'draw';
  mobileAddInfo = { typeKey: tp.key, width: it.width != null ? it.width : tp.w };
  revealId = it.id;
  // S171: po dodaniu klocka pokazujemy rysunek z mignieciem nowej szafki (bez panelu), tap = edycja.
  sheetOpen = false;
  sheetCollapsed = false;
  sheetAnim = false;
}

function tt(key, vars) {
  let s = T(key);
  Object.keys(vars || {}).forEach((k) => { s = s.split('{' + k + '}').join(String(vars[k])); });
  return s;
}

function fieldRow(label, id, val, min, max, step, unit) {
  return '<label class="kd-field"><span>' + esc(label) + (unit ? ' (' + esc(unit) + ')' : '') + '</span><input id="' + id + '" type="number" value="' + fmt(val) + '"' +
    (min != null ? ' min="' + min + '"' : '') + (max != null ? ' max="' + max + '"' : '') + ' step="' + (step || 10) + '" inputmode="decimal" enterkeyhint="done"></label>';
}

// S171: duze kafelki-klocki do skladania kuchni na telefonie (tap = dodaje od razu na koniec ciagu).
const MOBILE_TILE_ICONS = {
  'base-door': '🚪', drawers: '🗃️', sink: '🚰', oven: '🔥', cargo: '🧺', waste: '🗑️', corner: '📐', 'corner-128': '🔄', 'blind-68': '◧',
  dishwasher: '🍽️', 'dishwasher-450': '🍽️', countertop: '🪵', tall: '🗄️', 'tall-oven': '🍳', 'tall-oven-450': '🍳', 'tall-oven-2200': '🍳', 'tall-oven-cargo': '🍳', 'tall-cargo': '🥫', spizarka: '🥫', 'fridge-under': '🧊', fridge: '🧊',
  'wall-door': '🪟', 'wall-drawers': '🗃️', hood: '💨', 'wall-narrow-150': '📦', 'wall-narrow-200': '📦',
  'wall-narrow-250': '📦', 'wall-narrow-300': '📦', 'hood-500-1': '💨', 'hood-600-1': '💨', 'hood-900-2': '💨'
};
// S293: rendery 3D (z krawędziami) kafelków planera kuchni — pliki public/icons/<plik>.png.
// Każdy typ z KITCHEN_TYPES ma ikonę; brak pliku = fallback na emoji z t.icon.
export const KT_ICON = {
  'base-door': 'szafka-kuchenna', drawers: 'szuflady-kuchnia', sink: 'szafka-pod-zlew', oven: 'szafka-pod-piekarnik',
  cargo: 'szafka-cargo', 'cargo-150': 'szafka-cargo', 'cargo-200': 'szafka-cargo', 'cargo-250': 'szafka-cargo',
  'cargo-400': 'szafka-cargo', 'cargo-500': 'szafka-cargo', 'cargo-maxima': 'szafka-cargo',
  dishwasher: 'zmywarka', 'dishwasher-450': 'zmywarka',
  'corner-128': 'szafka-narozna-128', 'corner-128-lemans': 'szafka-narozna-128-lemans', 'corner-128-magic': 'szafka-narozna-128-magic',
  'blind-68': 'szafka-slepy', waste: 'szafka-kosz', 'waste-2x15': 'szafka-kosz', 'waste-3x15': 'szafka-kosz', 'waste-sink': 'szafka-kosz',
  corner: 'szafka-narozna', countertop: 'blat', tall: 'szafka', fridge: 'obudowa-lodowki',
  'tall-oven': 'slupek-piekarnik', 'tall-oven-450': 'slupek-piekarnik', 'tall-oven-2200': 'slupek-piekarnik',
  'tall-oven-cargo': 'slupek-cargo-agd', 'tall-cargo': 'szafka-cargo-wysoka', spizarka: 'szafka',
  'fridge-under': 'lodowka-podblatowa',
  'wall-door': 'szafka-wiszaca', 'wall-drawers': 'szafka-wiszaca', hood: 'szafka-pod-okap',
  'wall-narrow-150': 'szafka-wiszaca', 'wall-narrow-200': 'szafka-wiszaca', 'wall-narrow-250': 'szafka-wiszaca', 'wall-narrow-300': 'szafka-wiszaca',
  'hood-500-1': 'szafka-pod-okap', 'hood-600-1': 'szafka-pod-okap', 'hood-900-2': 'szafka-pod-okap', 'wall-glass': 'witryna'
};
export function ktIconHTML(t) {
  const f = t && KT_ICON[t.key];
  if (!f) return String((t && t.icon) || '');
  return '<img class="kt-ico-img" src="icons/' + f + '.png" alt="" loading="lazy" draggable="false">';
}
const MOBILE_COMMON = ['base-door', 'drawers', 'sink', 'tall', 'wall-door', 'hood'];
const MOBILE_GROUPS = [
  { id: 'base', headKey: 'kd.groupBase', common: ['base-door', 'drawers', 'sink'] },
  { id: 'tall', headKey: 'kd.groupTall', common: ['tall'] },
  { id: 'wall', headKey: 'kd.groupWall', common: ['wall-door', 'hood'] }
];
function mobileTypeGroup(t) {
  if (t.tall) return 'tall';
  return t.zone === 'wall' ? 'wall' : 'base';
}
function mobileTileLabel(t) {
  if (/^wall-narrow-/.test(t.key)) return T('kt.short.wallNarrow') + ' ' + t.w;
  if (/^hood-/.test(t.key)) return T('kt.short.hood') + ' ' + t.w;
  if (t.key === 'cargo-maxima') return T('kt.short.cargoMaxima');
  if (/^cargo/.test(t.key)) return T('kt.short.cargo') + ' ' + t.w;
  return T(t.shortKey || t.labelKey);
}
function mobileTileHTML(t) {
  const ico = KT_ICON[t.key] ? ktIconHTML(t) : (MOBILE_TILE_ICONS[t.key] || t.icon);
  return '<button type="button" class="kt-pal-btn kt-tile kt-tile-' + mobileTypeGroup(t) + '" data-type="' + esc(t.key) + '" title="' + esc(T(t.labelKey)) + '" aria-label="' + esc(T(t.labelKey)) + '">' +
    '<span class="kt-tile-ico" aria-hidden="true">' + ico + '</span><b class="kt-tile-name">' + esc(mobileTileLabel(t)) + '</b></button>';
}
function mobilePaletteHTML() {
  let s = '<input id="kt-pal-search-m" class="kt-pal-search kt-pal-search-m" type="search" placeholder="' + esc(T('kt.palSearch')) + '" aria-label="' + esc(T('kt.palSearch')) + '" autocomplete="off">';
  MOBILE_GROUPS.forEach((g) => {
    const list = KITCHEN_TYPES.filter((t) => mobileTypeGroup(t) === g.id && (g.common.indexOf(t.key) >= 0 || (mobileMore && MOBILE_COMMON.indexOf(t.key) < 0)));
    if (!list.length) return;
    s += '<div class="kt-tile-group"><div class="kt-tile-head">' + esc(T(g.headKey)) + '</div><div class="kt-tiles">' + list.map(mobileTileHTML).join('') + '</div></div>';
  });
  s += '<div id="kt-pal-empty-m" class="kd-empty kd-pal-empty" hidden>' + esc(T('kt.palNoMatch')) + '</div>';
  s += '<button type="button" id="kt-more" class="kd-more-tiles" aria-expanded="' + (mobileMore ? 'true' : 'false') + '">' + (mobileMore ? '▴ ' + esc(T('kd.lessTypes')) : '＋ ' + esc(T('kd.moreTypes'))) + '</button>';
  return s;
}
function paletteHTML() {
  const block = (zone, key) => {
    const list = KITCHEN_TYPES.filter((t) => t.zone === zone);
    return '<details class="kt-pal-cat" open><summary class="kt-pal-head" data-i18n="' + key + '">' + esc(T(key)) + '</summary><div class="kd-palette">' + list.map((t) =>
      '<button type="button" class="kt-pal-btn" data-type="' + t.key + '" title="' + esc(T(t.labelKey)) + '"><span class="kt-pal-ico">' + ktIconHTML(t) + '</span><b>' + esc(T(t.labelKey)) + '</b></button>'
    ).join('') + '</div></details>';
  };
  // S192: szukajka kafelków + zwijane kategorie (Dolne / Górne).
  return '<div class="kt-pal-desktop">' +
    '<input id="kt-pal-search" class="kt-pal-search" type="search" placeholder="' + esc(T('kt.palSearch')) + '" aria-label="' + esc(T('kt.palSearch')) + '" autocomplete="off">' +
    block('base', 'kt.palBase') + block('wall', 'kt.palWall') +
    '<div id="kt-pal-empty" class="kd-empty kd-pal-empty" hidden>' + esc(T('kt.palNoMatch')) + '</div></div>' +
    '<div class="kt-pal-mobile">' + mobilePaletteHTML() + '</div>';
}

function rowHTML(r, isFirst, isLast) {
  const sel = r.item.id === selectedId ? ' sel' : '';
  return '<div class="kt-row' + sel + '" data-id="' + esc(r.item.id) + '" data-zone="' + (r.type.zone === 'wall' ? 'wall' : 'base') + '" draggable="true">' +
    '<div class="kt-row-top"><span class="kt-drag" title="' + esc(T('kt.dragHint')) + '">⋮⋮</span><span class="kt-num">K' + r.num + '</span><span class="kt-name">' + esc(T(r.type.labelKey) + (liftCapable(r.type) && itemLift(r.item) ? ' · Aventos ' + itemLift(r.item).toUpperCase() : '')) + '</span></div>' +
    '<div class="kt-row-ctrl">' +
    '<input class="kt-w" type="number" data-id="' + esc(r.item.id) + '" value="' + fmt(r.width) + '" min="100" max="2400" step="10" title="' + esc(T('kt.width')) + '" inputmode="decimal" enterkeyhint="done"><span class="kt-unit">mm</span>' +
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
  let s = '<div class="kd-sel-sec">';
  s += '<div class="kd-sec-title">' + esc(T('kt.selected')) + '</div>';
  if (!sel) {
    s += '<div class="kd-empty">' + esc(T('kt.noSel')) + '</div>';
  } else {
    const tp = sel.type;
    s += '<div class="kd-prop-head"><span class="kt-num">K' + sel.num + '</span> <b>' + esc(T(tp.labelKey)) + '</b></div>';
    s += '<div class="kd-fields">';
    s += fieldRow(T('kt.width'), 'kt-sel-w', sel.width, 100, 2400, 10, 'mm');
    // S232: szybkie szerokości modułów (50/100 mm) + podpowiedź o przyciąganiu
    s += '<div class="kd-chips kt-qwidth" role="group" aria-label="' + esc(T('kt.widthQuick')) + '">' + [300, 450, 600, 800, 900].map((qw) =>
      '<button type="button" data-act="qwidth" data-id="' + esc(sel.item.id) + '" data-w="' + qw + '"' + (Math.round(sel.width) === qw ? ' class="active"' : '') + '>' + qw + '</button>').join('') + '</div>';
    const sg = suggestedHeights(run);
    if (!tp.counterOnly) {
      const maxH = tp.tall ? Math.max(900, lay.roomH) : (isUndercounter(tp) ? 820 : (tp.zone === 'wall' ? Math.max(200, lay.roomH - WALL_BASE_Y) : BASE_MAX_H));
      s += fieldRow(T('kt.height'), 'kt-sel-h', sel.height, tp.tall ? 900 : (isUndercounter(tp) ? 600 : (tp.zone === 'wall' ? 150 : 300)), maxH, 10, 'mm');
      s += fieldRow(T('kt.depth'), 'kt-sel-d', sel.depth, 150, 900, 10, 'mm');
      if (isCornerKind(tp.kind)) {
        const armB = cornerArmBOf(sel.item, tp);
        s += fieldRow(T('kt.armB'), 'kt-sel-armb', armB, cornerArmBMin(tp.kind), CORNER_ARM_MAX, 10, 'mm');
      }
      if (isCorner128Kind(tp.kind)) {
        // S277: narożna 128×60 — wybór mechanizmu (karuzela 3/4 / LeMans II / Magic Corner II) + opis działania
        const effMech = templates.normalizeCornerMechanism(sel.item.mech != null ? sel.item.mech : ((tp.params && tp.params.mech) || (templates.getTemplate(tp.kind) && templates.getTemplate(tp.kind).defaults.mech) || 'karuzela'));
        s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(T(effMech === 'lemans' ? 'kt.mechHintLemans2' : (effMech === 'magic' ? 'kt.mechHintMagic2' : 'kt.mechHintKaruzela'))) + '</div>';
        s += '<label class="kd-field"><span>' + esc(T('kt.mech')) + '</span><select id="kt-sel-mech">' +
          optionsHTML([
            { value: 'karuzela', label: T('kt.mech.karuzela') },
            { value: 'lemans', label: T('kt.mech.lemans2') },
            { value: 'magic', label: T('kt.mech.magic2') }
          ], effMech) + '</select></label>';
      }
      if (tp.key === 'corner') {
        // S233c: jasny opis, że 900×900 to świadoma opcja (zajmuje róg 900×900)
        s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(T('kt.corner900Note')) + '</div>';
      }
      if (tp.kind === 'szafka-narozna') {
        // S233: mechanizm narożnej 900×900 (brak / karuzela 3/4 / LeMans / Magic corner)
        const curMech = templates.normalizeCornerMechanism(sel.item.mech);
        s += '<label class="kd-field"><span>' + esc(T('kt.mech')) + '</span><select id="kt-sel-mech">' +
          optionsHTML([
            { value: 'none', label: T('kt.mech.none') },
            { value: 'karuzela', label: T('kt.mech.karuzela') },
            { value: 'lemans', label: T('kt.mech.lemans') },
            { value: 'magic', label: T('kt.mech.magic') }
          ], curMech) + '</select></label>';
      }
      if (tp.kind === 'szafka-slepy') {
        s += '<label class="kd-check"><input id="kt-sel-mask" type="checkbox"' + (sel.item.mask === true ? ' checked' : '') + '> <span>' + esc(T('kt.blindMask')) + '</span></label>';
      }
      // Podpowiedź: sugerowana wysokość (nie wymusza zmiany — tylko podaje sensowny zakres)
      if (tp.tall) s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.tall', { min: sg.tall.min, max: sg.tall.max, top: sg.tall.toCeiling })) + '</div>';
      else if (isUndercounter(tp)) s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.base', { top: sg.counterTop })) + '</div>';
      else if (tp.zone === 'wall') s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.wall', { min: sg.wall.min, max: sg.wall.max, top: sg.wall.toCeiling })) + '</div>';
      else s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.base', { top: sg.counterTop })) + '</div>';
    } else {
      s += '<div class="kd-note kt-hint">' + esc(tt('kt.hint.countertop', { top: sg.counterTop })) + '</div>';
    }
    const doorsCapable = !tp.counterOnly && (tp.front === 'doors' || tp.front === 'hood' || tp.front === 'sink' || tp.front === 'tall' || tp.front === 'larder');
    const liftCur = liftCapable(tp) ? normalizeLift(sel.item.lift) : '';
    if (doorsCapable && !liftCur) {
      const dv = String(itemDoors(sel.item, tp) || 2);
      s += '<label class="kd-field"><span>' + esc(T('kt.doors')) + '</span><select id="kt-sel-doors">' +
        '<option value="1"' + (dv === '1' ? ' selected' : '') + '>1</option><option value="2"' + (dv === '2' ? ' selected' : '') + '>2</option></select></label>';
    }
    // S237: styl frontu / profil frezu / wykończenie lakierem — dla zaznaczonej szafki (nadpisuje ustawienie ciągu).
    if (doorsCapable && !liftCur && !tp.glass) {
      const curFS = itemFrontStyle(sel.item, run), curFP = itemFrontProfile(sel.item, run), curFin = itemFinish(sel.item, run);
      s += '<label class="kd-field"><span>' + esc(T('kt.frontStyle')) + '</span><select id="kt-sel-frontstyle">' +
        optionsHTML(FRONT_STYLES.map((v) => ({ value: v, label: T('kt.frontStyle.' + v) })), curFS) + '</select></label>';
      if (curFS === 'milled') {
        s += '<label class="kd-field"><span>' + esc(T('kt.frontProfile')) + '</span><select id="kt-sel-frontprofile">' +
          optionsHTML(FRONT_PROFILES.map((v) => ({ value: v, label: T('kt.frontProfile.' + v) })), curFP) + '</select></label>';
      }
      s += '<label class="kd-field"><span>' + esc(T('kt.finish')) + '</span><select id="kt-sel-finish">' +
        optionsHTML(FRONT_FINISHES.map((v) => ({ value: v, label: T('kt.finish.' + v) })), curFin) + '</select></label>';
      s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(T('kt.frontHint')) + '</div>';
    }
    if (liftCapable(tp)) {
      s += '<label class="kd-field"><span>' + esc(T('kt.lift')) + '</span><select id="kt-sel-lift">' +
        optionsHTML([
          { value: '', label: T('kt.lift.none') },
          { value: 'hk', label: T('lift.hk') },
          { value: 'hl', label: T('lift.hl') },
          { value: 'hf', label: T('lift.hf') }
        ], liftCur) + '</select></label>';
      if (liftCur) {
        s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.lift', { type: liftCur.toUpperCase() })) + '</div>';
      }
    }
    if (tp.kind === 'szafka-pod-okap') {
      s += '<label class="kd-check"><input id="kt-sel-hood" type="checkbox"' + (sel.item.hood !== false ? ' checked' : '') + '> <span>' + esc(T('kt.hoodBuilt')) + '</span></label>';
      // S193: checkbox zostaje do czasu usunięcia w UI, ale hoodFull jest ignorowane (jeden rząd frontów, zwykła wysokość).
      s += '<label class="kd-check"><input id="kt-sel-hoodfull" type="checkbox"' + (sel.item.hoodFull === true ? ' checked' : '') + '> <span>' + esc(T('kt.hoodFull')) + '</span></label>';
    }
    if (tp.key === 'oven') {
      s += '<label class="kd-check"><input id="kt-sel-agd" type="checkbox"' + (sel.item.agd !== false ? ' checked' : '') + '> <span>' + esc(T('kt.agdOven')) + '</span></label>';
    }
    if (tp.ovenTower) {
      const curCfg = templates.normalizeTallOvenConfig(sel.item.agdConfig);
      s += '<label class="kd-field"><span>' + esc(T('kt.agdConfig')) + '</span><select id="kt-sel-agdconfig">' +
        optionsHTML(agdConfigOptions(sel.height, curCfg), curCfg) + '</select></label>';
      s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(T('kt.agdConfigHint')) + '</div>';
      // S288: szuflady u dołu słupka (zamiast skrzydła/półki pod piekarnikiem)
      const curBD = Math.max(0, Math.min(2, Math.round(Number(sel.item.drawers) || 0)));
      s += '<label class="kd-field"><span>' + esc(T('kt.ovenTowerDrawers')) + '</span><select id="kt-sel-oventowerdrawers">' +
        optionsHTML([0, 1, 2].map((n) => ({ value: String(n), label: T('kt.ovenTowerDrawers.' + n) })), String(curBD)) + '</select></label>';
    }
    if (isSinkUnit(tp)) {
      const curSink = normalizeSinkType(sel.item.sinkType);
      s += '<label class="kd-check"><input id="kt-sel-sink" type="checkbox"' + (sel.item.sinkDecor !== false ? ' checked' : '') + '> <span>' + esc(T('kt.sinkDecor')) + '</span></label>';
      s += '<label class="kd-check"><input id="kt-sel-pipes" type="checkbox"' + (sel.item.sinkPipes === true ? ' checked' : '') + '> <span>' + esc(T('kt.sinkPipes')) + '</span></label>';
      s += '<label class="kd-check"><input id="kt-sel-drainer" type="checkbox"' + (sel.item.sinkDrainer === true ? ' checked' : '') + '> <span>' + esc(T('kt.sinkDrainer')) + '</span></label>';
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
    if (tp.kind === 'szafka-kosz') {
      const curWc = templates.normalizeWasteConfig(sel.item.wasteConfig || (tp.params && tp.params.wasteConfig));
      s += '<label class="kd-field"><span>' + esc(T('kt.wasteConfig')) + '</span><select id="kt-sel-wasteconfig">' +
        optionsHTML([
          { value: '2x30', label: T('kt.wasteConfig.2x30') },
          { value: '2x15', label: T('kt.wasteConfig.2x15') },
          { value: '3x15', label: T('kt.wasteConfig.3x15') }
        ], curWc) + '</select></label>';
    }
    if (tp.zone === 'wall') {
      s += '<label class="kd-check"><input id="kt-sel-reling" type="checkbox"' + (sel.item.wallReling === true ? ' checked' : '') + '> <span>' + esc(T('kt.wallReling')) + '</span></label>';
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
  s += '</div>';
  // Sugerowane wysokości (znormalizowane pod sufit pomieszczenia) — podpowiedź, nie wymuszenie.
  // S192: blok "Sugerowane wysokości" zwinięty (podpowiedź na życzenie, nie zajmuje 1/3 panelu).
  {
    const sg = suggestedHeights(run);
    s += '<details class="kd-adv kd-suggest-sec"><summary class="kd-sec-title">' + esc(T('kt.suggestTitle')) + '</summary>';
    s += '<div class="kd-note kt-suggest">' +
      '<div>' + esc(tt('kt.suggestBase', { h: sg.baseCarcass, plinth: sg.plinth, top: sg.counterThickness, counter: sg.counterTop })) + '</div>' +
      '<div>' + esc(tt('kt.suggestWall', { min: sg.wall.min, max: sg.wall.max, base: sg.wall.baseY, ceil: sg.ceiling, top: sg.wall.toCeiling })) + '</div>' +
      '<div>' + esc(tt('kt.suggestTall', { min: sg.tall.min, max: sg.tall.max, ceil: sg.ceiling, top: sg.tall.toCeiling })) + '</div>' +
      '</div>';
    s += '</details>';
  }
  // S228: ciągi kuchni (L / U / 4 ściany) - wybór, dodanie kolejnego, usunięcie bieżącego.
  {
    const runs = ensureKitchenRuns();
    s += '<div class="kd-sec-title">' + esc(T('kt.runsTitle')) + '</div>';
    s += '<div class="kd-fields">';
    const runLabel = (r, idx) => {
      const nm = isIslandRun(r) ? T('kt.runIsland') : (isPeninsulaRun(r) ? T('kt.runPeninsula') + ' · ' + T('room.wall.' + (r.attachWall || 'back')) : T('room.wall.' + r.wall));
      return (idx + 1) + '. ' + nm + ' (' + ((r.items || []).length) + ')';
    };
    const runOpts = runs.map((r, idx) => ({ value: r.id, label: runLabel(r, idx) }));
    s += '<label class="kd-field"><span>' + esc(T('kt.runsTitle')) + '</span><select id="kt-run-select">' + optionsHTML(runOpts, run.id) + '</select></label>';
    s += '<div class="kd-btn-row" style="grid-column:1/-1">';
    if (runs.filter((r) => KITCHEN_WALLS.indexOf(r.wall) >= 0).length < 4) s += '<button type="button" id="kt-add-run">' + esc(T('kt.addRun')) + '</button>';
    if (!runs.some((r) => isIslandRun(r))) s += '<button type="button" id="kt-add-island">' + esc(T('kt.addIsland')) + '</button>';
    if (!runs.some((r) => isPeninsulaRun(r))) s += '<button type="button" id="kt-add-peninsula">' + esc(T('kt.addPeninsula')) + '</button>';
    if (runs.length > 1) s += '<button type="button" id="kt-del-run" class="danger">' + esc(T('kt.delRun')) + '</button>';
    s += '</div>';
    s += '</div>';
  }
  // S232: podgląd całej kuchni (L/U) w 2D — wszystkie ciągi na planie, klik = przełączenie
  s += '<div class="kd-ov-sec"><div class="kd-sec-title">' + esc(T('kt.overviewTitle')) + '</div>' + buildRunsOverviewSVG(ensureKitchenRuns(), run.id) + '<div class="kd-note kt-hint">' + esc(T('kt.overviewHint')) + '</div></div>';
  s += '<div class="kd-sec-title">' + esc(T('kt.settings')) + '</div>';
  s += '<div class="kd-fields">';
  if (isIslandRun(run)) {
    // S236: panel wyspy — pozycja X/Z, obrót, głębokość, przedłużenie blatu (hokery), okap wyspowy.
    s += fieldRow(T('kt.islandX'), 'kt-island-x', run.x, -20000, 20000, 10, 'mm');
    s += fieldRow(T('kt.islandZ'), 'kt-island-z', run.z, -20000, 20000, 10, 'mm');
    s += '<label class="kd-field"><span>' + esc(T('kt.islandRotation')) + '</span><select id="kt-island-rot">' +
      optionsHTML(ISLAND_ROTATIONS.map((v) => ({ value: String(v), label: v + '°' })), String(run.rotation)) + '</select></label>';
    s += fieldRow(T('kt.islandLen'), 'kt-island-len', run.wallLength, 300, 20000, 10, 'mm');
    s += fieldRow(T('kt.islandRadius'), 'kt-island-radius', normalizeIslandCornerRadius(run.cornerRadius), 0, ISLAND_CORNER_RADIUS_MAX, 10, 'mm');
    s += '<label class="kd-field"><span>' + esc(T('kt.islandDepth')) + '</span><select id="kt-island-depth">' +
      optionsHTML(ISLAND_DEPTHS.map((v) => ({ value: String(v), label: v + ' mm' })), String(run.islandDepth)) + '</select></label>';
    s += '<label class="kd-field"><span>' + esc(T('kt.islandOverhang')) + '</span><select id="kt-island-overhang">' +
      optionsHTML(ISLAND_OVERHANGS.map((v) => ({ value: String(v), label: v === 0 ? T('kt.none') : v + ' mm' })), String(run.islandOverhang)) + '</select></label>';
    s += '<label class="kd-field"><span>' + esc(T('kt.islandHokers')) + '</span><select id="kt-island-hokers">' +
      optionsHTML([0, 1, 2, 3, 4].map((v) => ({ value: String(v), label: String(v) })), String(run.islandHokers)) + '</select></label>';
    s += '<label class="kd-check"><input id="kt-island-hood" type="checkbox"' + (run.islandHood ? ' checked' : '') + '> <span>' + esc(T('kt.islandHood')) + '</span></label>';
    if (run.islandHood) {
      s += '<label class="kd-field"><span>' + esc(T('kt.islandHoodWidth')) + '</span><select id="kt-island-hoodw">' +
        optionsHTML([600, 900, 1200].map((v) => ({ value: String(v), label: v + ' mm' })), String(Math.round(run.islandHoodWidth))) + '</select></label>';
      s += fieldRow(T('kt.islandHoodBottom'), 'kt-island-hoody', run.islandHoodBottom, 1200, 2200, 10, 'mm');
    }
  } else if (isPeninsulaRun(run)) {
    // S236: panel półwyspu — ściana bazowa, odsunięcie wzdłuż niej, głębokość, przedłużenie, hokery.
    s += '<label class="kd-field"><span>' + esc(T('kt.peninsulaWall')) + '</span><select id="kt-peninsula-wall">' +
      optionsHTML(['back', 'front', 'left', 'right'].map((w) => ({ value: w, label: T('room.wall.' + w) })), run.attachWall || 'back') + '</select></label>';
    s += fieldRow(T('kt.peninsulaOffset'), 'kt-peninsula-off', run.offset, 0, 30000, 10, 'mm');
    s += '<label class="kd-field"><span>' + esc(T('kt.islandDepth')) + '</span><select id="kt-island-depth">' +
      optionsHTML(ISLAND_DEPTHS.map((v) => ({ value: String(v), label: v + ' mm' })), String(run.islandDepth)) + '</select></label>';
    s += '<label class="kd-field"><span>' + esc(T('kt.islandOverhang')) + '</span><select id="kt-island-overhang">' +
      optionsHTML(ISLAND_OVERHANGS.map((v) => ({ value: String(v), label: v === 0 ? T('kt.none') : v + ' mm' })), String(run.islandOverhang)) + '</select></label>';
    s += '<label class="kd-field"><span>' + esc(T('kt.islandHokers')) + '</span><select id="kt-island-hokers">' +
      optionsHTML([0, 1, 2, 3, 4].map((v) => ({ value: String(v), label: String(v) })), String(run.islandHokers)) + '</select></label>';
    s += fieldRow(T('kt.islandRadius'), 'kt-island-radius', normalizeIslandCornerRadius(run.cornerRadius), 0, ISLAND_CORNER_RADIUS_MAX, 10, 'mm');
    s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(T('kt.peninsulaHint')) + '</div>';
  } else {
    s += '<label class="kd-field"><span>' + esc(T('kt.wall')) + '</span><select id="kt-wall">' +
      optionsHTML(['back', 'front', 'left', 'right'].map((w) => ({ value: w, label: T('room.wall.' + w) })), run.wall) + '</select></label>';
    s += fieldRow(T('kt.wallLength'), 'kt-wall-len', run.wallLength, 300, 30000, 10, 'mm');
  }
  s += fieldRow(T('kt.ceiling'), 'kt-ceiling', run.ceilingHeight, 1800, 4500, 10, 'mm');
  s += '<div class="kd-field" style="grid-column:1/-1"><span>' + esc(T('kt.matAll')) + '</span><select id="kt-mat-all">' + optionsHTML(mats, run.material || run.bodyMaterial) + '</select><button type="button" class="mat-pick-btn" data-mat-pick="kt-mat-all">❤ ' + esc(T('mp.pick')) + '</button></div>';
  // S237: fronty ciągu — styl (płaski / shaker / MDF frezowany), profil frezu i wykończenie lakierem.
  s += '<label class="kd-field"><span>' + esc(T('kt.frontStyle')) + '</span><select id="kt-front-style">' +
    optionsHTML(FRONT_STYLES.map((v) => ({ value: v, label: T('kt.frontStyle.' + v) })), normalizeFrontStyle(run.frontStyle)) + '</select></label>';
  if (normalizeFrontStyle(run.frontStyle) === 'milled') {
    s += '<label class="kd-field"><span>' + esc(T('kt.frontProfile')) + '</span><select id="kt-front-profile">' +
      optionsHTML(FRONT_PROFILES.map((v) => ({ value: v, label: T('kt.frontProfile.' + v) })), normalizeFrontProfile(run.frontProfile)) + '</select></label>';
  }
  s += '<label class="kd-field"><span>' + esc(T('kt.finish')) + '</span><select id="kt-finish">' +
    optionsHTML(FRONT_FINISHES.map((v) => ({ value: v, label: T('kt.finish.' + v) })), normalizeFinish(run.finish)) + '</select></label>';
  s += '</div>';
  // S228: odsunięcie od narożnika w głównych polach (sekcja Pozycja) - nie trzeba rozwijać Zaawansowanych.
  if (!isFreeRun(run)) {
    s += '<div class="kd-sec-title">' + esc(T('kt.position')) + '</div>';
    s += '<div class="kd-fields">';
    s += fieldRow(T('kt.offset'), 'kt-offset', run.offset, 0, 20000, 10, 'mm');
    s += fieldRow(T('kt.upperOffset'), 'kt-upper-offset', run.upperOffset, 0, 20000, 10, 'mm');
    s += '</div>';
  }
  // S234/S234c: blat — tryb L/U (komplet z łączeniami 90° albo kawałki), preset grubości i profil krawędzi.
  {
    const cm = counterMetrics(run);
    const preset = countertopPreset(run.blatPreset);
    s += '<div class="kd-sec-title">' + esc(T('kt.blatTitle')) + '</div>';
    s += '<div class="kd-fields kd-blat-fields">';
    if (!isFreeRun(run)) s += '<label class="kd-field"><span>' + esc(T('kt.blatMode')) + '</span><select id="kt-blat-mode">' +
      optionsHTML([{ value: 'monolith', label: T('kt.blatModeMonolith') }, { value: 'pieces', label: T('kt.blatModePieces') }], resolveBlatMode(run)) + '</select></label>';
    if (!isFreeRun(run)) s += '<label class="kd-field"><span>' + esc(T('kt.blatJoint')) + '</span><select id="kt-blat-joint">' +
      optionsHTML([{ value: 'butt', label: T('kt.blatJointButt') }, { value: 'miter', label: T('kt.blatJointMiter') }], resolveBlatJoint(run)) + '</select></label>';
    s += '<label class="kd-field"><span>' + esc(T('kt.blatPreset')) + '</span><select id="kt-blat-preset">' +
      optionsHTML(COUNTERTOP_PRESETS.map((p) => ({ value: p.id, label: T(p.labelKey) })), run.blatPreset) + '</select></label>';
    s += '<label class="kd-field"><span>' + esc(T('kt.blatThickness')) + '</span><input id="kt-blat-thickness" type="number" value="' + fmt(cm.thickness) + '" min="' + preset.minThickness + '" max="' + preset.maxThickness + '" step="1" inputmode="decimal" enterkeyhint="done"></label>';
    s += '<label class="kd-field"><span>' + esc(T('kt.blatEdge')) + '</span><select id="kt-blat-edge">' +
      optionsHTML(BLAT_EDGE_PROFILES.map((p) => ({ value: p.id, label: T(p.labelKey) })), run.blatEdge) + '</select></label>';
    s += '</div>';
    try {
      const allR = ensureKitchenRuns();
      if (allR.length > 1 && resolveBlatMode(run) === 'monolith') {
        const pl = buildCountertopPlan(allR, run, computeLayout(run));
        if (pl && (pl.shape === 'L' || pl.shape === 'U') && pl.joints && pl.joints.length) {
          const jtxt = pl.joints.map((j) => j.id).join(', ');
          const note = T('kt.blatNote').split('{shape}').join(pl.shape).split('{joints}').join(jtxt);
          s += '<div class="kd-note kt-blat-note" data-blat-shape="' + esc(pl.shape) + '" data-joints="' + esc(jtxt) + '">' + esc(note) + '</div>';
        }
      }
    } catch (e) {}
  }
  s += '<details class="kd-adv"><summary>' + esc(T('kd.adv')) + ' · ' + esc(T('kt.advDetail')) + '</summary>';
  s += '<div class="kd-fields">';
  s += '<label class="kd-check"><input id="kt-slope-on" type="checkbox"' + (run.slope.enabled ? ' checked' : '') + '> <span>' + esc(T('kt.slope')) + '</span></label>';
  const dis = run.slope.enabled ? '' : ' disabled';
  s += '<div class="kd-fields kd-two"><label class="kd-field"><span>' + esc(T('kt.slopeLow')) + ' (mm)</span><input id="kt-slope-low" type="number" value="' + fmt(run.slope.low) + '" min="0" max="4500" step="10"' + dis + ' inputmode="decimal" enterkeyhint="done"></label>' +
    '<label class="kd-field"><span>' + esc(T('kt.slopeHigh')) + ' (mm)</span><input id="kt-slope-high" type="number" value="' + fmt(run.slope.high) + '" min="0" max="4500" step="10"' + dis + ' inputmode="decimal" enterkeyhint="done"></label></div>';
  s += '<div class="kd-fields kd-two"><label class="kd-field"><span>' + esc(T('kt.slopeStart')) + ' (mm)</span><input id="kt-slope-start" type="number" value="' + fmt(run.slope.start || 0) + '" min="0" max="30000" step="10"' + dis + ' inputmode="decimal" enterkeyhint="done"></label>' +
    '<label class="kd-field"><span>' + esc(T('kt.slopeLen')) + ' (mm)</span><input id="kt-slope-len" type="number" value="' + fmt(run.slope.len || 0) + '" min="0" max="30000" step="10"' + dis + ' inputmode="decimal" enterkeyhint="done"></label></div>';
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
  if (lay.clearance && !lay.clearance.ok) s += '<span class="kd-warn kt-warn-aisle">⚠ ' + esc(tt('kt.warn.islandAisle', { gap: fmt(lay.clearance.minAisle), req: fmt(lay.clearance.required) })) + '</span>';
  const confSeen = new Set();
  (lay.openingConflicts || []).forEach((c) => {
    if (confSeen.has(c.itemId)) return;
    confSeen.add(c.itemId);
    s += '<span class="kd-warn">⚠ ' + esc(tt(c.openingType === 'window' ? 'kt.warn.overWindow' : 'kt.warn.overDoor', { num: 'K' + c.num })) + '</span>';
  });
  if (addNotice) s += '<span class="kd-warn">⚠ ' + esc(T(addNotice)) + '</span>';
  s += '</div>';
  return s;
}

function addBannerHTML() {
  if (!mobileAddInfo || !isNarrowKitchenView()) return '';
  const tp = TYPE_MAP[mobileAddInfo.typeKey];
  if (!tp) return '';
  return '<div class="kd-added-banner" role="status"><span class="kd-added-txt">✓ ' + esc(tt('kt.added', { name: T(tp.labelKey), w: fmt(mobileAddInfo.width) })) + '</span>' +
    '<button type="button" id="kt-add-another">＋ ' + esc(T('kt.addAnother')) + '</button></div>';
}

// S171: gorny pasek krokow na telefonie (krok 1 Dodaj -> krok 2 Ustaw wymiary -> krok 3 Wstaw na dole).
function mobileFlowHTML(run) {
  const step = mobileTab === 'items' ? 1 : 2;
  const title = mobileTab === 'items' ? T('kd.step1') : (mobileTab === 'settings' ? T('kd.runSettings') : T('kd.step2'));
  const undoDis = runHistory.canUndo() ? '' : ' disabled';
  const redoDis = runHistory.canRedo() ? '' : ' disabled';
  return '<div class="kd-mflow">' +
    '<div class="kd-mflow-row">' +
    '<div class="kd-mflow-ttl"><span class="kd-mflow-kicker">' + esc(tt('kd.stepOf', { n: step })) + '</span><b>' + esc(title) + '</b></div>' +
    '<button type="button" id="kt-undo-m" class="kd-micon" title="' + esc(T('kt.undoTitle')) + '" aria-label="' + esc(T('kt.undo')) + '"' + undoDis + '><span class="kd-micon-i">↶</span><span class="kd-micon-t">' + esc(T('kt.undo')) + '</span></button>' +
    '<button type="button" id="kt-redo-m" class="kd-micon" title="' + esc(T('kt.redoTitle')) + '" aria-label="' + esc(T('kt.redo')) + '"' + redoDis + '><span class="kd-micon-i">↷</span><span class="kd-micon-t">' + esc(T('kt.redo')) + '</span></button>' +
    '<button type="button" class="kd-tab kd-mflow-gear' + (mobileTab === 'settings' ? ' active' : '') + '" data-kdtab="settings" title="' + esc(T('kt.settings')) + '" aria-label="' + esc(T('kt.settings')) + '">⚙</button>' +
    '<button type="button" id="kt-mclose" class="kd-mclose" title="' + esc(T('kt.close')) + '" aria-label="' + esc(T('kt.close')) + '">✕</button>' +
    '</div>' +
    '<div class="kd-tabs" role="tablist">' +
    '<button type="button" class="kd-tab' + (mobileTab === 'items' ? ' active' : '') + '" data-kdtab="items" role="tab"><span class="kd-tab-n">1</span><span class="kd-tab-l">' + esc(T('kd.step1Short')) + '</span></button>' +
    '<button type="button" class="kd-tab' + (mobileTab === 'draw' ? ' active' : '') + '" data-kdtab="draw" role="tab"><span class="kd-tab-n">2</span><span class="kd-tab-l">' + esc(T('kd.step2Short')) + '</span></button>' +
    '<span class="kd-step-chip" aria-hidden="true"><span class="kd-tab-n">3</span><span class="kd-tab-l">' + esc(T('kd.step3Short')) + '</span></span>' +
    '</div></div>';
}

// S171: dolny panel (bottom sheet) — tap na szafke w elewacji, duze przyciski jak w grze.
function mobileSheetHTML(lay) {
  const sel = selectedId ? lay.baseItems.concat(lay.wallItems).find((r) => r.item.id === selectedId) : null;
  if (!sel) return '';
  const tp = sel.type;
  const it = sel.item;
  const wNow = Math.round(Number(sel.width) || 0);
  const anim = sheetAnim ? ' kd-sheet-anim' : '';
  if (sheetCollapsed) {
    return '<div class="kd-sheet kd-sheet-min' + anim + '" id="kd-sheet">' +
      '<button type="button" class="kd-sheet-minbtn" data-sheet-act="expand">' +
      '<span class="kt-num">K' + sel.num + '</span><b class="kd-sheet-name">' + esc(T(tp.shortKey || tp.labelKey)) + '</b><span class="kd-sheet-sum">' + fmt(wNow) + ' mm</span>' +
      '<span class="kd-sheet-fold-lbl">' + esc(T('kd.sheet.expand')) + ' ▴</span></button></div>';
  }
  const doorsCapable = !tp.counterOnly && (tp.front === 'doors' || tp.front === 'hood' || tp.front === 'sink' || tp.front === 'tall' || tp.front === 'larder');
  const liftCur = liftCapable(tp) ? normalizeLift(it.lift) : '';
  const dv = String(itemDoors(it, tp) || 2);
  let body = '';
  body += '<div class="kd-width-head"><span class="kd-sheet-label">' + esc(T('kt.width')) + '</span><span class="kd-steprow"><span class="kd-steprow-lbl">' + esc(T('kd.sheet.step')) + '</span>' +
    [50, 100].map((st) => '<button type="button" class="kd-chip' + (mobileStep === st ? ' active' : '') + '" data-sheet-act="step" data-val="' + st + '">' + st + ' mm</button>').join('') + '</span></div>';
  body += '<div class="kd-width-row">' +
    '<button type="button" class="kd-big kd-wminus" data-sheet-act="w" data-d="-1" aria-label="' + esc(T('kd.sheet.narrow')) + '">−</button>' +
    '<label class="kd-wval"><input id="kt-sheet-w" type="number" value="' + fmt(wNow) + '" min="100" max="2400" step="10" inputmode="decimal" enterkeyhint="done" aria-label="' + esc(T('kt.width')) + '"><span>mm</span></label>' +
    '<button type="button" class="kd-big kd-wplus" data-sheet-act="w" data-d="1" aria-label="' + esc(T('kd.sheet.wide')) + '">＋</button>' +
    '</div>';
  if (doorsCapable && !liftCur) {
    body += '<div class="kd-docrow">' +
      [1, 2].map((n) => '<button type="button" class="kd-big kd-doorbtn' + (dv === String(n) ? ' active' : '') + '" data-sheet-act="doors" data-val="' + n + '">' + n + ' · ' + esc(T(n === 1 ? 'kd.sheet.door1' : 'kd.sheet.door2')) + '</button>').join('') + '</div>';
  }
  body += '<div class="kd-moverow">' +
    '<button type="button" class="kd-big" data-sheet-act="move" data-val="-1">◀ ' + esc(T('kt.moveLeft')) + '</button>' +
    '<button type="button" class="kd-big" data-sheet-act="move" data-val="1">' + esc(T('kt.moveRight')) + ' ▶</button>' +
    '</div>';
  body += '<button type="button" class="kd-big kd-delbtn" data-sheet-act="del">✕ ' + esc(T('kt.delete')) + '</button>';
  return '<div class="kd-sheet' + anim + '" id="kd-sheet" role="dialog" aria-label="' + esc(T('kt.selected')) + '">' +
    '<div class="kd-sheet-head"><span class="kt-num">K' + sel.num + '</span><b class="kd-sheet-name">' + esc(T(tp.labelKey)) + '</b><span class="kd-sheet-sum">' + fmt(wNow) + ' mm</span>' +
    '<button type="button" class="kd-sheet-fold" data-sheet-act="collapse">' + esc(T('kd.sheet.collapse')) + ' ▾</button></div>' +
    '<div class="kd-sheet-body">' + body + '</div></div>';
}

function editorHTML(run, lay) {
  const undoDis = runHistory.canUndo() ? '' : ' disabled';
  const redoDis = runHistory.canRedo() ? '' : ' disabled';
  const narrow = isNarrowKitchenView();
  const sheet = (narrow && mobileTab === 'draw' && selectedId && sheetOpen) ? mobileSheetHTML(lay) : '';
  return '<div class="kd-head">' +
    '<div class="kd-title"><b>🍳 ' + esc(T('kt.title')) + '</b><span class="kd-sub">' + esc(T('kt.subtitle')) + '</span></div>' +
    '<div class="kd-actions">' +
    '<button type="button" id="kt-undo" class="kd-hist-btn" title="' + esc(T('kt.undoTitle')) + '" aria-label="' + esc(T('kt.undo')) + '"' + undoDis + '><span class="kd-hist-ico">↶</span><span class="kd-hist-label"> ' + esc(T('kt.undo')) + '</span></button>' +
    '<button type="button" id="kt-redo" class="kd-hist-btn" title="' + esc(T('kt.redoTitle')) + '" aria-label="' + esc(T('kt.redo')) + '"' + redoDis + '><span class="kd-hist-ico">↷</span><span class="kd-hist-label"> ' + esc(T('kt.redo')) + '</span></button>' +
    '<button type="button" class="kd-more-btn" title="' + esc(T('kd.more')) + '" aria-label="' + esc(T('kd.more')) + '">⋯</button>' +
    '<span class="kd-extra"><button type="button" id="kt-example">' + esc(T('kt.example')) + '</button>' +
    '<button type="button" id="kt-clear">' + esc(T('kt.clear')) + '</button></span>' +
    '<button type="button" id="kt-svg" title="' + esc(T('kt.exportSvg')) + '">SVG</button>' +
    '<button type="button" id="kt-png" title="' + esc(T('kt.exportPng')) + '">PNG</button>' +
    '<button type="button" id="kt-insert" class="primary"><span class="kd-ico">🏗</span>' + (narrow ? '<span class="kd-insert-step">3</span>' : '') + ' <span class="kd-insert-txt">' + esc(T('kt.insert')) + '</span></button>' +
    '<button type="button" id="kt-close" class="kd-close" title="' + esc(T('kt.close')) + '">✕</button>' +
    '</div></div>' +
    mobileFlowHTML(run) +
    '<div class="kd-body kd-mtab-' + mobileTab + '">' +
    '<aside class="kd-left">' +
    '<div class="kd-pal-sec"><div class="kd-sec-title">' + esc(T('kt.palette')) + '</div><div id="kd-palette">' + paletteHTML() + '</div>' +
    '<div class="kd-mpal-foot"><button type="button" id="kt-example-m">' + esc(T('kt.example')) + '</button><button type="button" id="kt-clear-m">' + esc(T('kt.clear')) + '</button></div></div>' +
    '<div class="kd-list-sec"><div class="kd-sec-title">' + esc(T('kt.items')) + '</div><div id="kd-list">' + listHTML(lay) + '</div></div></aside>' +
    '<div class="kd-center' + (sheet ? ' kd-has-sheet' : '') + '">' + addBannerHTML() +
    (addNotice && narrow ? '<div class="kd-mtoast" role="alert">⚠ ' + esc(T(addNotice)) + '</div>' : '') +
    '<div class="kd-mhint">' + esc(T('kd.hint.kitchen')) + '</div><div class="kd-canvas" id="kd-canvas">' + buildElevationSVG(lay) + '</div><div class="kd-hud" id="kt-hud" hidden></div>' + statusHTML(lay) + sheet + '</div>' +
    '<aside class="kd-right" id="kd-side">' + sideHTML(run, lay) + '</aside>' +
    '</div>';
}

function setItemDim(id, field, value) {
  const run = ensureKitchenRun();
  const it = run.items.find((x) => x.id === id);
  if (!it) return;
  const tp = TYPE_MAP[it.type]; if (!tp) return;
  let next;
  if (field === 'width') next = clampNum(value, tp.w, 100, 2400);
  else if (field === 'height') {
    const maxH = tp.tall ? 4500 : (tp.counterOnly ? 38 : (isUndercounter(tp) ? 820 : (tp.zone === 'wall' ? Math.max(200, Number(run.ceilingHeight) - WALL_BASE_Y) : BASE_MAX_H)));
    const minH = tp.tall ? 900 : (tp.counterOnly ? 38 : (isUndercounter(tp) ? 600 : (tp.zone === 'wall' ? 150 : 300)));
    next = clampNum(value, tp.h, minH, maxH);
  } else if (field === 'depth') next = clampNum(value, tp.d, 150, 900);
  if (next === undefined || it[field] === next) return;
  pushHistory();
  it[field] = next;
}

function planWallAdd(run, it) {
  const trial = Object.assign({}, run, { items: run.items.concat([it]) });
  const lay = computeLayout(trial);
  const placed = lay.wallItems[lay.wallItems.length - 1];
  if (!placed) return { ok: false, reason: 'no-space' };
  const wallLen = Math.max(0, Number(run.wallLength) || 0);
  if (wallLen > 0 && placed.x1 > wallLen + 0.5) return { ok: false, reason: 'no-space' };
  const hitTall = lay.baseItems.some((b) => b.tall && Math.min(b.x1, placed.x1) - Math.max(b.x0, placed.x0) > 1);
  if (hitTall) return { ok: false, reason: 'no-space' };
  return { ok: true, x0: placed.x0, x1: placed.x1 };
}

export function addItem(typeKey) {
  const run = ensureKitchenRun();
  const tp = TYPE_MAP[typeKey];
  if (!tp || !run) return { ok: false, reason: 'bad-type' };
  if (isFreeRun(run) && (tp.zone === 'wall' || tp.tall)) {
    // S236: wyspa/półwysep = tylko korpusy dolne (bez szafek górnych i słupków).
    addNotice = 'kt.warn.noFreeUpper';
    if (isNarrowKitchenView()) { mobileTab = 'draw'; mobileAddInfo = null; sheetOpen = false; sheetCollapsed = false; }
    renderAll();
    return { ok: false, reason: 'free-run', type: typeKey };
  }
  const it = makeItem(typeKey);
  if (isFreeRun(run) && !tp.counterOnly) {
    const idep = normalizeIslandDepth(run.islandDepth, ISLAND_DEFAULT_DEPTH);
    it.depth = clampNum(idep, tp.d, 150, 1200);
  }
  if (tp.zone === 'wall') {
    // S139: nowa szafka wiszaca/okap nie moze trafic nad slupek ani przekroczyc sciany.
    const plan = planWallAdd(run, it);
    if (!plan.ok) {
      addNotice = 'kt.warn.noWallSpace';
      if (isNarrowKitchenView()) { mobileTab = 'draw'; mobileAddInfo = null; sheetOpen = false; sheetCollapsed = false; }
      renderAll();
      return { ok: false, reason: plan.reason || 'no-space', type: typeKey };
    }
    addNotice = null;
    pushHistory();
    run.items.push(it);
    selectedId = it.id;
    afterAddOnMobile(it, tp);
    renderAll();
    return { ok: true, id: it.id, x0: plan.x0, x1: plan.x1 };
  }
  addNotice = null;
  pushHistory();
  let idx = -1;
  for (let i = run.items.length - 1; i >= 0; i--) {
    const t2 = TYPE_MAP[run.items[i].type];
    if (t2 && t2.zone !== 'wall') { idx = i; break; }
  }
  run.items.splice(idx + 1, 0, it);
  selectedId = it.id;
  afterAddOnMobile(it, tp);
  renderAll();
  return { ok: true, id: it.id };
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
  pushHistory();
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
  slots.forEach((slot, k) => { if (run.items[slot] !== byId.get(ids[k])) changed = true; });
  if (!changed) return false;
  pushHistory();
  slots.forEach((slot, k) => { run.items[slot] = byId.get(ids[k]); });
  return true;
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
  pushHistory();
  const copy = Object.assign({}, run.items[idx], { id: store.newId('k') });
  run.items.splice(idx + 1, 0, copy);
  selectedId = copy.id;
  renderAll();
}

function deleteItem(id) {
  const run = ensureKitchenRun();
  if (!run) return;
  if (!run.items.some((i) => i.id === id)) return;
  pushHistory();
  run.items = run.items.filter((i) => i.id !== id);
  if (selectedId === id) { selectedId = null; sheetOpen = false; sheetCollapsed = false; sheetAnim = false; }
  addNotice = null;
  renderAll();
}

function loadExample() {
  const run = ensureKitchenRun();
  if (!run) return;
  const keys = ['base-door', 'drawers', 'sink', 'oven', 'cargo', 'wall-door', 'hood'];
  resetKitchenHistory();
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
  mobileTab = isNarrowKitchenView() ? 'draw' : mobileTab;
  sheetOpen = false;
  sheetCollapsed = false;
  sheetAnim = false;
  addNotice = null;
  renderAll();
}

function clearRun() {
  const run = ensureKitchenRun();
  if (!run) return;
  if (run.items.length) pushHistory();
  run.items = [];
  selectedId = null;
  sheetOpen = false;
  sheetCollapsed = false;
  sheetAnim = false;
  addNotice = null;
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

// S232: HUD z wymiarem przy kursorze, wpisywanie szerokości (type-to-set), przeciąganie krawędzi.
let dragResize = null;
let typedWidth = '';
let endResizeDragFn = null;
let cancelResizeDragFn = null;

function kitchenHost() {
  const ov = $('overlay-kitchen');
  return ov ? (ov.querySelector('#kitchen-editor') || ov) : null;
}

function showHud(host, html, clientX, clientY, typing) {
  const hud = host && host.querySelector ? host.querySelector('#kt-hud') : null;
  if (!hud) return;
  if (!html) {
    hud.hidden = true;
    hud.innerHTML = '';
    hud.style.left = '';
    hud.style.top = '';
    hud.style.right = '';
    hud.style.bottom = '';
    hud.classList.remove('kd-hud-typing');
    return;
  }
  hud.hidden = false;
  hud.innerHTML = html;
  hud.classList.toggle('kd-hud-typing', !!typing);
  if (clientX != null && clientY != null) {
    const center = host.querySelector('.kd-center');
    const rect = center && center.getBoundingClientRect ? center.getBoundingClientRect() : null;
    if (rect) {
      const x = Math.max(6, Math.min(Math.max(6, rect.width - 210), clientX - rect.left + 18));
      const y = Math.max(6, Math.min(Math.max(6, rect.height - 52), clientY - rect.top + 18));
      hud.style.left = Math.round(x) + 'px';
      hud.style.top = Math.round(y) + 'px';
      hud.style.right = 'auto';
      hud.style.bottom = 'auto';
    }
  } else {
    hud.style.left = '';
    hud.style.top = '';
    hud.style.right = '';
    hud.style.bottom = '';
  }
}

function svgCursor(svg, clientX, clientY) {
  if (!svg || !svg.getBoundingClientRect) return null;
  const vp = svg.viewBox && svg.viewBox.baseVal;
  const vbW = vp && vp.width ? vp.width : 0;
  const vbH = vp && vp.height ? vp.height : 0;
  const r = svg.getBoundingClientRect();
  if (!vbW || !vbH || !r.width || !r.height) return null;
  const s = Math.min(r.width / vbW, r.height / vbH);
  const ox = r.left + (r.width - vbW * s) / 2;
  const oy = r.top + (r.height - vbH * s) / 2;
  return { sx: (clientX - ox) / s, sy: (clientY - oy) / s, mm: (clientX - ox) / s - ELEV_PAD.L, s };
}

function redrawElevationOnly(host) {
  const run = ensureKitchenRun();
  if (!run) return;
  const cv = host.querySelector('#kd-canvas');
  if (cv) cv.innerHTML = buildElevationSVG(computeLayout(run));
}

function hudWidthHtml(mm, typed) {
  return '<b>' + esc(T('kt.hud.width')) + ': ' + fmt(mm) + ' mm</b><span>' + esc(T(typed ? 'kt.hud.enter' : 'kt.hud.snap')) + '</span>';
}

function hudHoverHtml(pt, itemEl) {
  const pos = Math.round(pt.mm);
  let s = '<b>' + esc(T('kt.hud.pos')) + ': ' + fmt(pos) + ' mm</b>';
  if (itemEl && itemEl.getAttribute) {
    const num = itemEl.getAttribute('data-num');
    const x0 = Number(itemEl.getAttribute('data-x0'));
    const x1 = Number(itemEl.getAttribute('data-x1'));
    if (num && isFinite(x0) && isFinite(x1)) {
      s += '<span>' + esc(num) + ' · ' + fmt(x0) + '–' + fmt(x1) + ' mm (' + fmt(x1 - x0) + ')</span>';
    }
  }
  return s;
}

function commitTypedWidth(host) {
  if (!selectedId || !typedWidth) return false;
  const v = Number(typedWidth);
  typedWidth = '';
  showHud(host, '', 0, 0, false);
  if (!isFinite(v) || v <= 0) return false;
  const res = resizeItemWidth(selectedId, v, { free: true, push: true });
  renderAll();
  return !!res.ok;
}

// Skróty kreatora kuchni (tylko gdy overlay otwarty i fokus nie jest w polu formularza).
export function handleKitchenKeydown(e) {
  if (!e) return false;
  const ov = $('overlay-kitchen');
  if (!ov || (ov.classList && ov.classList.contains && ov.classList.contains('hidden'))) return false;
  const host = kitchenHost();
  if (!host) return false;
  const tgt = e.target;
  const tag = tgt && tgt.tagName ? String(tgt.tagName).toLowerCase() : '';
  const inField = tag === 'input' || tag === 'textarea' || tag === 'select' || (tgt && tgt.isContentEditable);
  const key = String(e.key || '');
  if (inField) {
    if (key === 'Escape' && tgt && tgt.blur) { tgt.blur(); return false; }
    return false;
  }
  if (e.ctrlKey || e.metaKey) {
    if (!e.altKey && key.toLowerCase() === 'd' && selectedId) { duplicateItem(selectedId); return true; }
    return false;
  }
  if (dragResize) {
    if (/^[0-9]$/.test(key)) {
      dragResize.typed = (dragResize.typed + key).slice(0, 4);
      const tv = Number(dragResize.typed);
      if (isFinite(tv) && tv > 0) {
        const res = resizeItemWidth(dragResize.id, tv, { free: true, push: !dragResize.pushed });
        if (res.changed) { dragResize.pushed = true; dragResize.moved = true; redrawElevationOnly(host); }
        showHud(host, hudWidthHtml(res.ok ? res.width : tv, true), null, null, true);
      }
      return true;
    }
    if (key === 'Backspace') {
      dragResize.typed = dragResize.typed.slice(0, -1);
      showHud(host, hudWidthHtml(Number(dragResize.typed) || 0, true), null, null, true);
      return true;
    }
    if (key === 'Enter') { if (endResizeDragFn) endResizeDragFn(); return true; }
    if (key === 'Escape') { if (cancelResizeDragFn) cancelResizeDragFn(); return true; }
    return false;
  }
  if (/^[0-9]$/.test(key)) {
    typedWidth = (typedWidth + key).slice(0, 4);
    showHud(host, hudWidthHtml(Number(typedWidth) || 0, true), null, null, true);
    return true;
  }
  if (key === 'Backspace' && typedWidth) {
    typedWidth = typedWidth.slice(0, -1);
    if (typedWidth) showHud(host, hudWidthHtml(Number(typedWidth) || 0, true), null, null, true);
    else showHud(host, '', 0, 0, false);
    return true;
  }
  if (key === 'Enter' && typedWidth) { commitTypedWidth(host); return true; }
  if (key === 'Escape') {
    if (typedWidth) { typedWidth = ''; showHud(host, '', 0, 0, false); return true; }
    if (sheetOpen || sheetCollapsed || selectedId) {
      typedWidth = '';
      selectedId = null;
      sheetOpen = false;
      sheetCollapsed = false;
      sheetAnim = false;
      renderAll();
      return true;
    }
    return false;
  }
  if (key === 'Delete' || key === 'Backspace') {
    if (selectedId) { deleteItem(selectedId); return true; }
    return false;
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    if (selectedId) { moveItem(selectedId, key === 'ArrowRight' ? 1 : -1); return true; }
    return false;
  }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const run = ensureKitchenRun();
    if (!run) return false;
    const lay = computeLayout(run);
    const ids = lay.baseItems.concat(lay.wallItems).map((r) => r.item.id);
    if (!ids.length) return false;
    let idx = selectedId ? ids.indexOf(selectedId) : -1;
    idx = (idx + (key === 'ArrowDown' ? 1 : -1) + ids.length) % ids.length;
    selectedId = ids[idx];
    renderAll();
    return true;
  }
  if (key === '+' || key === '=' || key === '-' || key === '_') {
    const run = ensureKitchenRun();
    const it = run && selectedId ? run.items.find((x) => x.id === selectedId) : null;
    if (!it) return false;
    const step = e.shiftKey ? 10 : KITCHEN_SNAP_MM;
    const dir = (key === '+' || key === '=') ? 1 : -1;
    resizeItemWidth(selectedId, (Number(it.width) || 0) + dir * step, { step, free: false, push: true });
    renderAll();
    return true;
  }
  if (key === '/') {
    const inp = host.querySelector('#kt-pal-search-m') || host.querySelector('#kt-pal-search');
    if (inp && inp.focus) { inp.focus(); return true; }
  }
  return false;
}

function sidebarInput(host, id, handler) {
  const el = host.querySelector('#' + id);
  if (el) {
    el.addEventListener('change', () => { try { handler(el); } catch (e) { console.error(e); } });
  }
}

function bindEditor(host, run) {
  host.querySelectorAll('details.kd-adv').forEach((d, idx) => {
    const key = idx === 0 ? 'suggest' : 'advanced';
    d.dataset.panel = key;
    d.id = 'kd-panel-' + key;
    d.classList.add('kd-panel-' + key);
    if (panelOpen[key]) d.open = true;
    d.addEventListener('toggle', () => { panelOpen[key] = !!d.open; });
  });
  const runSel = host.querySelector('#kt-run-select');
  if (runSel) runSel.onchange = () => { if (setActiveKitchenRun(runSel.value)) { sheetOpen = false; sheetCollapsed = false; renderAll(); } };
  const addRunBtn = host.querySelector('#kt-add-run');
  if (addRunBtn) addRunBtn.onclick = () => { if (addKitchenRun()) { sheetOpen = false; sheetCollapsed = false; renderAll(); } };
  const addIslandBtn = host.querySelector('#kt-add-island');
  if (addIslandBtn) addIslandBtn.onclick = () => { if (addIslandRun()) { sheetOpen = false; sheetCollapsed = false; renderAll(); } };
  const addPeninsulaBtn = host.querySelector('#kt-add-peninsula');
  if (addPeninsulaBtn) addPeninsulaBtn.onclick = () => { if (addPeninsulaRun()) { sheetOpen = false; sheetCollapsed = false; renderAll(); } };
  const delRunBtn = host.querySelector('#kt-del-run');
  if (delRunBtn) delRunBtn.onclick = () => { removeActiveKitchenRun(); };
  host.querySelectorAll('.kd-tab').forEach((b) => {
    b.onclick = () => {
      const nextTab = b.dataset.kdtab || 'draw';
      if (nextTab !== mobileTab) { sheetOpen = false; sheetCollapsed = false; sheetAnim = false; }
      mobileTab = nextTab;
      if (mobileTab !== 'draw' && mobileAddInfo) {
        mobileAddInfo = null;
        const bn = host.querySelector('.kd-added-banner');
        if (bn && bn.parentNode && bn.parentNode.removeChild) bn.parentNode.removeChild(bn);
        else if (bn && bn.remove) bn.remove();
      }
      const body = host.querySelector('.kd-body');
      if (body) { body.classList.remove('kd-mtab-draw', 'kd-mtab-items', 'kd-mtab-settings'); body.classList.add('kd-mtab-' + mobileTab); }
      host.querySelectorAll('.kd-tab').forEach((x) => x.classList.toggle('active', x === b));
      // S171: na telefonie przerysuj naglowek krokow i widok po zmianie kroku.
      if (isNarrowKitchenView()) renderAll();
    };
  });
  const moreBtn = host.querySelector('.kd-more-btn');
  if (moreBtn) moreBtn.onclick = () => { const act = moreBtn.closest('.kd-actions'); if (act) act.classList.toggle('more-open'); };
  const addAnotherBtn = host.querySelector('#kt-add-another');
  if (addAnotherBtn) addAnotherBtn.onclick = () => { mobileAddInfo = null; mobileTab = 'items'; sheetOpen = false; renderAll(); };
  const mclose = host.querySelector('#kt-mclose');
  if (mclose) mclose.onclick = () => closeKitchen();
  const moreTiles = host.querySelector('#kt-more');
  if (moreTiles) moreTiles.onclick = () => { mobileMore = !mobileMore; renderAll(); };
  const exM = host.querySelector('#kt-example-m');
  if (exM) exM.onclick = () => loadExample();
  const clrM = host.querySelector('#kt-clear-m');
  if (clrM) clrM.onclick = () => clearRun();
  const undoM = host.querySelector('#kt-undo-m');
  if (undoM) undoM.onclick = () => { if (undoKitchen()) { /* renderAll w undoKitchen */ } };
  const redoM = host.querySelector('#kt-redo-m');
  if (redoM) redoM.onclick = () => { if (redoKitchen()) { /* renderAll w redoKitchen */ } };
  host.querySelector('#kt-close').onclick = () => closeKitchen();
  host.querySelector('#kt-example').onclick = () => loadExample();
  host.querySelector('#kt-clear').onclick = () => clearRun();
  host.querySelector('#kt-svg').onclick = () => downloadElevationSVG();
  host.querySelector('#kt-png').onclick = () => { downloadElevationPNG().catch((e) => console.error(e)); };
  host.querySelector('#kt-insert').onclick = () => insertFromUI();
  const undoBtn = host.querySelector('#kt-undo');
  if (undoBtn) undoBtn.onclick = () => { if (undoKitchen()) { /* renderAll w undoKitchen */ } };
  const redoBtn = host.querySelector('#kt-redo');
  if (redoBtn) redoBtn.onclick = () => { if (redoKitchen()) { /* renderAll w redoKitchen */ } };

  host.querySelectorAll('.kt-pal-btn').forEach((b) => {
    b.addEventListener('click', () => addItem(b.dataset.type));
  });
  // S192/S232: filtrowanie kafelków palety (bez przerysowania) — bez polskich znaków, po synonimach,
  // z ukrywaniem pustych kategorii, komunikatem „brak wyników” i Enter = dodaj pierwszy typ.
  const applyPaletteFilter = (q) => {
    const raw = String(q || '');
    let desktopHits = 0, mobileHits = 0, firstType = null;
    host.querySelectorAll('.kt-pal-desktop .kt-pal-btn').forEach((b) => {
      const tp = TYPE_MAP[b.dataset.type];
      const hit = !tp || paletteMatch(tp, raw);
      if (b.style) b.style.display = hit ? '' : 'none';
      if (hit) { desktopHits++; if (!firstType) firstType = b.dataset.type; }
    });
    host.querySelectorAll('.kt-pal-mobile .kt-pal-btn').forEach((b) => {
      const tp = TYPE_MAP[b.dataset.type];
      const hit = !tp || paletteMatch(tp, raw);
      if (b.style) b.style.display = hit ? '' : 'none';
      if (hit) mobileHits++;
    });
    host.querySelectorAll('.kt-pal-cat').forEach((d) => {
      const any = Array.from(d.querySelectorAll('.kt-pal-btn')).some((b) => !b.style || b.style.display !== 'none');
      if (d.style) d.style.display = any ? '' : 'none';
    });
    host.querySelectorAll('.kt-tile-group').forEach((g) => {
      const any = Array.from(g.querySelectorAll('.kt-pal-btn')).some((b) => !b.style || b.style.display !== 'none');
      if (g.style) g.style.display = any ? '' : 'none';
    });
    const qTrim = raw.trim();
    const eD = host.querySelector('#kt-pal-empty');
    const eM = host.querySelector('#kt-pal-empty-m');
    if (eD) eD.hidden = !qTrim || desktopHits > 0;
    if (eM) eM.hidden = !qTrim || mobileHits > 0;
    return firstType;
  };
  const bindPalSearch = (inp) => {
    if (!inp) return;
    inp.oninput = () => applyPaletteFilter(inp.value);
    inp.onkeydown = (ev) => {
      if (ev.key === 'Enter') {
        if (ev.preventDefault) ev.preventDefault();
        const first = applyPaletteFilter(inp.value);
        if (first) addItem(first);
      }
    };
  };
  bindPalSearch(host.querySelector('#kt-pal-search'));
  bindPalSearch(host.querySelector('#kt-pal-search-m'));

  const canvas = host.querySelector('#kd-canvas');
  if (canvas) {
    canvas.addEventListener('click', (e) => {
      if (Date.now() < suppressClickUntil) return;
      const g = e.target && e.target.closest ? e.target.closest('[data-kt-id]') : null;
      if (!g) return;
      const id = g.getAttribute('data-kt-id');
      if (isNarrowKitchenView()) {
        // S171: tap na szafke = zaznaczenie z duza ramka + wysuwany dolny panel (bottom sheet).
        if (selectedId !== id || !sheetOpen) { sheetCollapsed = false; sheetAnim = true; }
        selectedId = id;
        sheetOpen = true;
        mobileAddInfo = null;
        renderAll();
      } else {
        selectedId = id;
        renderAll();
      }
    });
    // S232: przeciąganie prawej krawędzi zaznaczonej szafki = zmiana szerokości (snap 50 mm, Alt = 10 mm,
    // wpisanie liczby = dokładna wartość). HUD pokazuje wymiar przy kursorze.
    let onResizeMove = null, onResizeEnd = null, onResizeCancel = null;
    const detachResize = () => {
      if (onResizeMove) document.removeEventListener('pointermove', onResizeMove, true);
      if (onResizeEnd) document.removeEventListener('pointerup', onResizeEnd, true);
      if (onResizeCancel) document.removeEventListener('pointercancel', onResizeCancel, true);
      onResizeMove = onResizeEnd = onResizeCancel = null;
    };
    const finishResize = (cancel) => {
      if (!dragResize) return;
      const pushed = dragResize.pushed;
      dragResize = null;
      detachResize();
      endResizeDragFn = null;
      cancelResizeDragFn = null;
      showHud(host, '', 0, 0, false);
      if (cancel && pushed) undoKitchen();
      else renderAll();
    };
    endResizeDragFn = () => finishResize(false);
    cancelResizeDragFn = () => finishResize(true);
    onResizeMove = (ev) => {
      if (!dragResize || ev.pointerId !== dragResize.pid) return;
      if (ev.cancelable) ev.preventDefault();
      const svg = canvas.querySelector('svg');
      const cur = svgCursor(svg, ev.clientX, ev.clientY);
      if (!cur) return;
      let want = dragResize.origWidth;
      let free = !!ev.altKey;
      if (dragResize.typed) {
        const tv = Number(dragResize.typed);
        if (isFinite(tv) && tv > 0) { want = tv; free = true; }
      } else {
        want = dragResize.origWidth + (cur.mm - dragResize.startMm);
      }
      const res = resizeItemWidth(dragResize.id, want, { free, push: !dragResize.pushed });
      if (res.changed) { dragResize.pushed = true; dragResize.moved = true; redrawElevationOnly(host); }
      showHud(host, hudWidthHtml(res.ok ? res.width : want, !!dragResize.typed), ev.clientX, ev.clientY, true);
    };
    onResizeEnd = (ev) => {
      if (!dragResize || ev.pointerId !== dragResize.pid) return;
      if (ev.cancelable) ev.preventDefault();
      finishResize(false);
    };
    onResizeCancel = (ev) => {
      if (!dragResize || ev.pointerId !== dragResize.pid) return;
      finishResize(true);
    };
    canvas.addEventListener('pointerdown', (e) => {
      const h = e.target && e.target.closest ? e.target.closest('[data-kt-resize]') : null;
      if (!h) return;
      if (e.button != null && e.button !== 0) return;
      const id = h.getAttribute('data-kt-resize');
      const svg = canvas.querySelector('svg');
      const cur = svgCursor(svg, e.clientX, e.clientY);
      if (!cur) return;
      const it = run.items.find((x) => x.id === id);
      if (!it) return;
      if (e.preventDefault) e.preventDefault();
      suppressClickUntil = Date.now() + 900;
      dragResize = { id, startMm: cur.mm, origWidth: Number(it.width) || 0, pushed: false, moved: false, typed: '', pid: e.pointerId };
      document.addEventListener('pointermove', onResizeMove, true);
      document.addEventListener('pointerup', onResizeEnd, true);
      document.addEventListener('pointercancel', onResizeCancel, true);
      showHud(host, hudWidthHtml(dragResize.origWidth, false), e.clientX, e.clientY, true);
    });
    // S232: wymiar przy kursorze (pozycja mm na ścianie + zakres modułu pod kursorem)
    let lastHover = 0;
    canvas.addEventListener('pointermove', (e) => {
      if (dragResize) return;
      if (e.pointerType === 'touch') return;
      const now = Date.now();
      if (now - lastHover < 40) return;
      lastHover = now;
      const svg = canvas.querySelector('svg');
      const cur = svgCursor(svg, e.clientX, e.clientY);
      if (!cur) return;
      const itemEl = e.target && e.target.closest ? e.target.closest('[data-kt-id]') : null;
      showHud(host, hudHoverHtml(cur, itemEl), e.clientX, e.clientY, false);
    });
    canvas.addEventListener('pointerleave', () => {
      if (dragResize || typedWidth) return;
      showHud(host, '', 0, 0, false);
    });
  }
  const sheet = host.querySelector('#kd-sheet');
  if (sheet) {
    sheet.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button[data-sheet-act]') : null;
      if (!btn) return;
      const act = btn.dataset.sheetAct;
      const it = selectedId ? run.items.find((x) => x.id === selectedId) : null;
      if (!it) return;
      const tp = TYPE_MAP[it.type];
      if (act === 'collapse') { sheetCollapsed = true; sheetAnim = false; renderAll(); return; }
      if (act === 'expand') { sheetCollapsed = false; sheetAnim = true; renderAll(); return; }
      if (act === 'step') { mobileStep = Number(btn.dataset.val) === 50 ? 50 : 100; renderAll(); return; }
      if (act === 'w') {
        const dir = Number(btn.dataset.d) < 0 ? -1 : 1;
        setItemDim(selectedId, 'width', (Number(it.width) || tp.w) + dir * mobileStep);
        renderAll();
        return;
      }
      if (act === 'doors') {
        const v = Number(btn.dataset.val) >= 2 ? 2 : 1;
        if (itemDoors(it, tp) !== v) { pushHistory(); it.doors = v; renderAll(); }
        return;
      }
      if (act === 'move') { moveItem(selectedId, Number(btn.dataset.val) < 0 ? -1 : 1); return; }
      if (act === 'del') { deleteItem(selectedId); return; }
    });
  }
  sidebarInput(host, 'kt-sheet-w', (el) => {
    if (!selectedId) return;
    setItemDim(selectedId, 'width', el.value);
    renderAll();
  });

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
      else if (btn.dataset.act === 'qwidth') {
        const w = Number(btn.dataset.w);
        if (isFinite(w) && w > 0 && resizeItemWidth(id, w, { free: true }).ok) renderAll();
      }
    });
  }
  // S232: klik na ścianę w podglądzie planu (cała kuchnia L/U) = przełączenie aktywnego ciągu.
  host.querySelectorAll('[data-kt-run]').forEach((g) => {
    g.addEventListener('click', () => {
      const rid = g.getAttribute('data-kt-run');
      const cur = ensureKitchenRun();
      if (rid && cur && rid !== cur.id && setActiveKitchenRun(rid)) {
        sheetOpen = false; sheetCollapsed = false; sheetAnim = false;
        renderAll();
      }
    });
  });
  if (selectedId) {
    const selItem = () => run.items.find((x) => x.id === selectedId);
    sidebarInput(host, 'kt-sel-w', (el) => { setItemDim(selectedId, 'width', el.value); renderAll(); });
    sidebarInput(host, 'kt-sel-h', (el) => { setItemDim(selectedId, 'height', el.value); renderAll(); });
    sidebarInput(host, 'kt-sel-d', (el) => { setItemDim(selectedId, 'depth', el.value); renderAll(); });
    sidebarInput(host, 'kt-sel-armb', (el) => {
      const it = selItem(); if (!it) return;
      const tp = TYPE_MAP[it.type];
      const v = cornerArmBOf({ armB: el.value }, tp);
      if (cornerArmBOf(it, tp) === v) return;
      pushHistory(); it.armB = v; renderAll();
    });
    // S233: mechanizm narożnej (LeMans / Magic corner / karuzela 3/4)
    sidebarInput(host, 'kt-sel-mech', (el) => {
      const it = selItem(); if (!it) return;
      const v = templates.normalizeCornerMechanism(el.value);
      if (templates.normalizeCornerMechanism(it.mech) === v) return;
      pushHistory();
      if (v === 'none') delete it.mech; else it.mech = v;
      renderAll();
    });
    // S233: ślepy narożnik — panel maskujący zamiast drzwi 680
    sidebarInput(host, 'kt-sel-mask', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.mask === true) === v) return;
      pushHistory(); it.mask = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-doors', (el) => {
      const it = selItem(); if (!it) return;
      const v = Number(el.value) >= 2 ? 2 : 1;
      if (itemDoors(it, TYPE_MAP[it.type]) === v) return;
      pushHistory(); it.doors = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-lift', (el) => {
      const it = selItem(); if (!it) return;
      const v = normalizeLift(el.value);
      if (normalizeLift(it.lift) === v) return;
      pushHistory();
      if (v) { it.lift = v; it.doors = 1; it.drawers = 0; }
      else delete it.lift;
      renderAll();
    });
    sidebarInput(host, 'kt-sel-hood', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.hood !== false) === v) return;
      pushHistory(); it.hood = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-hoodfull', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.hoodFull === true) === v) return;
      pushHistory(); it.hoodFull = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-agd', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.agd !== false) === v) return;
      pushHistory(); it.agd = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-agdconfig', (el) => {
      const it = selItem(); if (!it) return;
      const v = templates.normalizeTallOvenConfig(el.value);
      if (templates.normalizeTallOvenConfig(it.agdConfig) === v) return;
      pushHistory(); it.agdConfig = v; rememberAgdConfig(v); renderAll();
    });
    sidebarInput(host, 'kt-sel-oventowerdrawers', (el) => {
      const it = selItem(); if (!it) return;
      const v = Math.max(0, Math.min(2, Math.round(Number(el.value) || 0)));
      if (Math.max(0, Math.round(Number(it.drawers) || 0)) === v) return;
      pushHistory(); it.drawers = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-sink', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.sinkDecor !== false) === v) return;
      pushHistory(); it.sinkDecor = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-pipes', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.sinkPipes === true) === v) return;
      pushHistory(); it.sinkPipes = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-drainer', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.sinkDrainer === true) === v) return;
      pushHistory(); it.sinkDrainer = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-wasteconfig', (el) => {
      const it = selItem(); if (!it) return;
      const tp = TYPE_MAP[it.type];
      const cur = templates.normalizeWasteConfig(it.wasteConfig || (tp && tp.params && tp.params.wasteConfig));
      const v = templates.normalizeWasteConfig(el.value);
      if (cur === v) return;
      pushHistory(); it.wasteConfig = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-reling', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.wallReling === true) === v) return;
      pushHistory(); it.wallReling = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-sinktype', (el) => {
      const it = selItem(); if (!it) return;
      const v = normalizeSinkType(el.value);
      if (normalizeSinkType(it.sinkType) === v) return;
      pushHistory(); it.sinkType = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-sinkcolor', (el) => {
      const it = selItem(); if (!it) return;
      const v = normalizeSinkColor(el.value);
      if (normalizeSinkColor(it.sinkColor) === v) return;
      pushHistory(); it.sinkColor = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-sinkdrain', (el) => {
      const it = selItem(); if (!it) return;
      const v = normalizeSinkDrainSide(el.value);
      if (normalizeSinkDrainSide(it.sinkDrainSide) === v) return;
      pushHistory(); it.sinkDrainSide = v; renderAll();
    });
  }
  sidebarInput(host, 'kt-wall', (el) => {
    if (run.wall === el.value) return;
    pushHistory();
    run.wall = el.value;
    run.alignEnd = false;
    run.wallLength = wallInnerLen(el.value);
    renderAll();
  });
  sidebarInput(host, 'kt-offset', (el) => {
    const v = clampNum(el.value, 0, 0, 20000);
    if (run.offset === v) return;
    pushHistory(); run.offset = v; renderAll();
  });
  sidebarInput(host, 'kt-upper-offset', (el) => {
    const v = clampNum(el.value, 0, 0, 20000);
    if (run.upperOffset === v) return;
    pushHistory(); run.upperOffset = v; renderAll();
  });
  sidebarInput(host, 'kt-wall-len', (el) => {
    const v = clampNum(el.value, 0, 300, 30000);
    if (run.wallLength === v) return;
    pushHistory(); run.wallLength = v; renderAll();
  });
  // S236: wyspa / półwysep — pozycja, obrót, głębokość, przedłużenie blatu, hokery, okap wyspowy.
  sidebarInput(host, 'kt-island-x', (el) => {
    const v = clampNum(el.value, 0, -20000, 20000);
    if (Number(run.x) === v) return;
    pushHistory(); run.x = v; renderAll();
  });
  sidebarInput(host, 'kt-island-z', (el) => {
    const v = clampNum(el.value, 0, -20000, 20000);
    if (Number(run.z) === v) return;
    pushHistory(); run.z = v; renderAll();
  });
  sidebarInput(host, 'kt-island-rot', (el) => {
    const v = normalizeIslandRotation(el.value);
    if (normalizeIslandRotation(run.rotation) === v) return;
    pushHistory(); run.rotation = v; renderAll();
  });
  sidebarInput(host, 'kt-island-len', (el) => {
    const v = clampNum(el.value, 0, 300, 20000);
    if (Number(run.wallLength) === v) return;
    pushHistory(); run.wallLength = v; renderAll();
  });
  sidebarInput(host, 'kt-island-depth', (el) => {
    const v = normalizeIslandDepth(el.value, ISLAND_DEFAULT_DEPTH);
    if (normalizeIslandDepth(run.islandDepth, ISLAND_DEFAULT_DEPTH) === v) return;
    pushHistory(); run.islandDepth = v; renderAll();
  });
  sidebarInput(host, 'kt-island-overhang', (el) => {
    const v = normalizeIslandOverhang(el.value);
    if (normalizeIslandOverhang(run.islandOverhang) === v) return;
    pushHistory(); run.islandOverhang = v; renderAll();
  });
  sidebarInput(host, 'kt-island-hokers', (el) => {
    const v = clampNum(el.value, 0, 0, ISLAND_HOKER_MAX);
    if (Number(run.islandHokers) === v) return;
    pushHistory(); run.islandHokers = v; renderAll();
  });
  sidebarInput(host, 'kt-island-radius', (el) => {
    const v = normalizeIslandCornerRadius(el.value);
    if (normalizeIslandCornerRadius(run.cornerRadius) === v) return;
    pushHistory(); run.cornerRadius = v; renderAll();
  });
  sidebarInput(host, 'kt-island-hood', (el) => {
    const v = !!el.checked;
    if (!!run.islandHood === v) return;
    pushHistory(); run.islandHood = v; renderAll();
  });
  sidebarInput(host, 'kt-island-hoodw', (el) => {
    const v = clampNum(el.value, 900, 600, 1200);
    if (Number(run.islandHoodWidth) === v) return;
    pushHistory(); run.islandHoodWidth = v; renderAll();
  });
  sidebarInput(host, 'kt-island-hoody', (el) => {
    const v = clampNum(el.value, 1600, 1200, 2200);
    if (Number(run.islandHoodBottom) === v) return;
    pushHistory(); run.islandHoodBottom = v; renderAll();
  });
  sidebarInput(host, 'kt-peninsula-wall', (el) => {
    const v = KITCHEN_WALLS.indexOf(el.value) >= 0 ? el.value : 'back';
    if ((run.attachWall || 'back') === v) return;
    pushHistory(); run.attachWall = v; run.wallLength = wallInnerLen(v); renderAll();
  });
  sidebarInput(host, 'kt-peninsula-off', (el) => {
    const v = clampNum(el.value, 0, 0, 30000);
    if (Number(run.offset) === v) return;
    pushHistory(); run.offset = v; renderAll();
  });
  sidebarInput(host, 'kt-ceiling', (el) => {
    const v = clampNum(el.value, 0, 1800, 4500);
    if (run.ceilingHeight === v) return;
    pushHistory(); run.ceilingHeight = v; renderAll();
  });
  sidebarInput(host, 'kt-slope-on', (el) => {
    const v = !!el.checked;
    if (!!run.slope.enabled === v) return;
    pushHistory(); run.slope.enabled = v; renderAll();
  });
  sidebarInput(host, 'kt-slope-low', (el) => {
    const v = clampNum(el.value, 0, 0, 4500);
    if (run.slope.low === v) return;
    pushHistory(); run.slope.low = v; renderAll();
  });
  sidebarInput(host, 'kt-slope-high', (el) => {
    const v = clampNum(el.value, 0, 0, 4500);
    if (run.slope.high === v) return;
    pushHistory(); run.slope.high = v; renderAll();
  });
  sidebarInput(host, 'kt-slope-start', (el) => {
    const v = clampNum(el.value, 0, 0, 30000);
    if (run.slope.start === v) return;
    pushHistory(); run.slope.start = v; renderAll();
  });
  sidebarInput(host, 'kt-slope-len', (el) => {
    const v = clampNum(el.value, 0, 0, 30000);
    if (run.slope.len === v) return;
    pushHistory(); run.slope.len = v; renderAll();
  });
  sidebarInput(host, 'kt-slope-side', (el) => {
    const v = el.value === 'right' ? 'right' : 'left';
    if (run.slope.side === v) return;
    pushHistory(); run.slope.side = v; renderAll();
  });
  sidebarInput(host, 'kt-mat-all', (el) => {
    const v = el.value;
    if (run.material === v && run.bodyMaterial === v) return;
    pushHistory();
    applyRunMaterial(v);
    try { if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange(); } catch (e) {}
    renderAll();
  });
  sidebarInput(host, 'kt-mat-body', (el) => {
    const v = el.value;
    if (run.material === v && run.bodyMaterial === v) return;
    pushHistory();
    applyRunMaterial(v);
    try { if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange(); } catch (e) {}
    renderAll();
  });
  sidebarInput(host, 'kt-mat-top', (el) => {
    const v = el.value;
    if (run.topMaterial === v) return;
    pushHistory(); run.topMaterial = v; renderAll();
  });
  // S234: blat L/U (komplet/kawałki), preset grubości (38/40/20) i profil krawędzi — wspólne dla ciągów.
  sidebarInput(host, 'kt-blat-mode', (el) => {
    const v = normalizeBlatMode(el.value);
    const all = ensureKitchenRuns();
    if (all.every((r) => normalizeBlatMode(r.blatMode) === v)) return;
    pushHistory();
    all.forEach((r) => { r.blatMode = v; });
    renderAll();
  });
  sidebarInput(host, 'kt-blat-joint', (el) => {
    const v = el.value === 'miter' ? 'miter' : 'butt';
    const all = ensureKitchenRuns();
    if (all.every((r) => resolveBlatJoint(r) === v)) return;
    pushHistory();
    all.forEach((r) => { r.blatJoint = v; });
    renderAll();
  });
  sidebarInput(host, 'kt-blat-preset', (el) => {
    const v = normalizeBlatPreset(el.value);
    const all = ensureKitchenRuns();
    if (all.every((r) => normalizeBlatPreset(r.blatPreset) === v && normalizeBlatEdge(r.blatEdge) === normalizeBlatEdge(countertopPreset(v).edge) && normalizeBlatThickness(r.topThickness, v) === countertopPreset(v).thickness)) return;
    pushHistory();
    all.forEach((r) => applyBlatPresetToRun(r, v));
    renderAll();
  });
  sidebarInput(host, 'kt-blat-thickness', (el) => {
    const preset = normalizeBlatPreset(run.blatPreset);
    const v = normalizeBlatThickness(el.value, preset);
    const all = ensureKitchenRuns();
    if (all.every((r) => normalizeBlatThickness(r.topThickness, preset) === v)) return;
    pushHistory();
    all.forEach((r) => { r.topThickness = v; });
    renderAll();
  });
  sidebarInput(host, 'kt-blat-edge', (el) => {
    const v = normalizeBlatEdge(el.value);
    const all = ensureKitchenRuns();
    if (all.every((r) => normalizeBlatEdge(r.blatEdge) === v)) return;
    pushHistory();
    all.forEach((r) => { r.blatEdge = v; });
    renderAll();
  });
  // S237: fronty ciągu — styl (płaski/shaker/MDF frezowany), profil frezu, wykończenie lakierem.
  sidebarInput(host, 'kt-front-style', (el) => {
    const v = normalizeFrontStyle(el.value);
    if (normalizeFrontStyle(run.frontStyle) === v) return;
    pushHistory(); run.frontStyle = v; renderAll();
  });
  sidebarInput(host, 'kt-front-profile', (el) => {
    const v = normalizeFrontProfile(el.value);
    if (normalizeFrontProfile(run.frontProfile) === v) return;
    pushHistory(); run.frontProfile = v; renderAll();
  });
  sidebarInput(host, 'kt-finish', (el) => {
    const v = normalizeFinish(el.value);
    if (normalizeFinish(run.finish) === v) return;
    pushHistory(); run.finish = v; renderAll();
  });
  // S237: fronty zaznaczonej szafki — nadpisanie ustawienia ciągu (puste = dziedziczy z ciągu).
  sidebarInput(host, 'kt-sel-frontstyle', (el) => {
    const it = (run.items || []).find((x) => x.id === selectedId); if (!it) return;
    const v = normalizeFrontStyle(el.value);
    if (itemFrontStyle(it, run) === v && (it.frontStyle || 'flat') === v) return;
    pushHistory();
    if (v === normalizeFrontStyle(run.frontStyle)) delete it.frontStyle; else it.frontStyle = v;
    renderAll();
  });
  sidebarInput(host, 'kt-sel-frontprofile', (el) => {
    const it = (run.items || []).find((x) => x.id === selectedId); if (!it) return;
    const v = normalizeFrontProfile(el.value);
    if (itemFrontProfile(it, run) === v) return;
    pushHistory();
    if (v === normalizeFrontProfile(run.frontProfile)) delete it.frontProfile; else it.frontProfile = v;
    renderAll();
  });
  sidebarInput(host, 'kt-sel-finish', (el) => {
    const it = (run.items || []).find((x) => x.id === selectedId); if (!it) return;
    const v = normalizeFinish(el.value);
    if (itemFinish(it, run) === v) return;
    pushHistory();
    if (v === normalizeFinish(run.finish)) delete it.finish; else it.finish = v;
    renderAll();
  });
}

export function renderAll() {
  const ov = $('overlay-kitchen');
  if (!ov) return;
  const run = ensureKitchenRun();
  if (!run) return;
  if (selectedId && !run.items.some((i) => i.id === selectedId)) selectedId = null;
  if (!selectedId) { sheetOpen = false; sheetCollapsed = false; }
  const lay = computeLayout(run);
  const host = ov.querySelector('#kitchen-editor') || ov;
  const prevLeft = host.querySelector('.kd-left');
  const prevRight = host.querySelector('.kd-right');
  const sl = prevLeft ? prevLeft.scrollTop : 0;
  const sr = prevRight ? prevRight.scrollTop : 0;
  const html = editorHTML(run, lay);
  sheetAnim = false;
  host.innerHTML = html;
  bindEditor(host, run);
  const nl = host.querySelector('.kd-left'); if (nl) nl.scrollTop = sl;
  const nr = host.querySelector('.kd-right'); if (nr) nr.scrollTop = sr;
  if (revealId) {
    const rid = revealId;
    revealId = null;
    if (isNarrowKitchenView()) revealAddedElement(host, rid);
  }
}

export function openKitchen() {
  const ov = $('overlay-kitchen');
  if (!ov) return;
  const run0 = ensureKitchenRun();
  mobileAddInfo = null;
  revealId = null;
  mobileMore = false;
  sheetOpen = false;
  sheetCollapsed = false;
  sheetAnim = false;
  mobileStep = 100;
  if (isNarrowKitchenView()) mobileTab = (run0 && run0.items && run0.items.length) ? 'draw' : 'items';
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
  // Faza przechwytywania: skróty historii działają tylko przy otwartym kreatorze i nie
  // przeciekają do globalnego Ctrl+Z/Y appki (window keydown w app.js).
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('keydown', (e) => {
      if (!handleKitchenHistoryKeydown(e) && !handleKitchenKeydown(e)) return;
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    }, true);
  }
}
