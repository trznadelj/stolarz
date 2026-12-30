// S439: stałe, typy szafek kuchennych i wspólne helpery kreatora (przeniesione z kitchen.js).
import * as store from '../store.js';
import * as i18n from '../i18n.js';
import { fmt0 as fmt } from '../format.js';
import { createEditorShell } from '../editor-shell.js';
import {
  COUNTERTOP_PRESETS, BLAT_EDGE_PROFILES, BLAT_MODES,
  normalizeBlatMode, normalizeBlatPreset, normalizeBlatEdge, normalizeBlatThickness,
  countertopPreset, blatEdgeProfile, defaultBlatSettings, applyBlatPresetToRun
} from '../countertop-presets.js';


export const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
export const T = (k) => i18n.t(k);
export const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const shell = createEditorShell({ T, esc, fmt, store });
export const { tt, fieldRow, optionsHTMLStrict: optionsHTML } = shell;

export const PLINTH_H = 100;
export const TOP_THICK = 38;
export const TOP_CENTER_Y = 839; // S566 (K-15): blat 820–858 (dół na korpusie 100+720=820, bez 1 mm szczeliny)
export const TOP_BOTTOM = TOP_CENTER_Y - TOP_THICK / 2; // 820
export const TOP_TOP = TOP_CENTER_Y + TOP_THICK / 2; // 858
export const WALL_BASE_Y = 1450;
export const WALL_T = 20;
export const wallGeom = shell.wallGeomFor(WALL_T);
// S694: stare projekty kuchni (bez wallOrder === 'ltr') zachowują dotychczasowe mapowanie ścian lewej/prawej,
// żeby nie odwracać zapisanych ciągów ani nie łamać narożników L/U. Nowe ciągi idą od lewej do prawej widza.
export function wallGeomLegacy(wall, W, D) {
  if (wall === 'front') return wallGeom('front', W, D);
  if (wall === 'back') return wallGeom('back', W, D);
  const t = WALL_T;
  if (wall === 'left') return { ox: -W / 2 + t, oz: -D / 2 + t, ux: 0, uz: 1, nx: 1, nz: 0, ry: -90 };
  if (wall === 'right') return { ox: W / 2 - t, oz: D / 2 - t, ux: 0, uz: -1, nx: -1, nz: 0, ry: 90 };
  return wallGeom(wall, W, D);
}
export function isRunOrderLtr(run) { return !!(run && run.wallOrder === 'ltr'); }
// S694: geometria ściany ciągu — ltr (nowe) albo legacy (zapisane projekty/dema).
export function runWallGeom(run, W, D) {
  if (run && typeof run === 'object') {
    const wall = isPeninsulaRun(run) ? (run.attachWall || 'back') : run.wall;
    return isRunOrderLtr(run) ? wallGeom(wall, W, D) : wallGeomLegacy(wall, W, D);
  }
  return wallGeom(run, W, D);
}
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

// S452: grubość blatu — preset daje wartość domyślną, ale ręczny wpis (blatThicknessCustom) może ją nadpisać.
export const BLAT_THICKNESS_CUSTOM_MIN = 6;
export const BLAT_THICKNESS_CUSTOM_MAX = 80;
export function resolveTopThickness(run) {
  const preset = normalizeBlatPreset(run && run.blatPreset);
  const raw = Number(run && run.topThickness);
  if (run && run.blatThicknessCustom && Number.isFinite(raw) && raw > 0) {
    return Math.max(BLAT_THICKNESS_CUSTOM_MIN, Math.min(BLAT_THICKNESS_CUSTOM_MAX, Math.round(raw)));
  }
  return normalizeBlatThickness(run && run.topThickness, preset);
}

// S459: czy wybór presetu blatu wymaga przeliczenia — także ponowny wybór TEGO SAMEGO presetu,
// gdy grubość była nadpisana ręcznie (blatThicknessCustom); wtedy wracamy do grubości presetu.
export function blatPresetChangeNeeded(runs, presetId) {
  const v = normalizeBlatPreset(presetId);
  const preset = countertopPreset(v);
  const edge = normalizeBlatEdge(preset.edge);
  return (runs || []).some((r) => normalizeBlatPreset(r.blatPreset) !== v || normalizeBlatEdge(r.blatEdge) !== edge || !!r.blatThicknessCustom || normalizeBlatThickness(r.topThickness, v) !== preset.thickness);
}

// S234: grubość / położenie blatu wg presetu (kamień 20, laminat 38, drewno 28–40).
// Dół blatu zostaje na poziomie korpusów (TOP_BOTTOM), góra rośnie z grubością — dla 38 mm bez zmian (859).
export function counterMetrics(run) {
  const preset = normalizeBlatPreset(run && run.blatPreset);
  const thickness = resolveTopThickness(run);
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
  if (vals.preset != null) { applyBlatPresetToRun(run, vals.preset); delete run.blatThicknessCustom; }
  if (vals.thickness != null) {
    const preset = normalizeBlatPreset(run.blatPreset);
    run.topThickness = normalizeBlatThickness(vals.thickness, preset);
    delete run.blatThicknessCustom;
  }
  if (vals.edge != null) run.blatEdge = normalizeBlatEdge(vals.edge);
  if (vals.mode != null) run.blatMode = normalizeBlatMode(vals.mode);
  if (vals.joint != null) run.blatJoint = vals.joint === 'miter' ? 'miter' : 'butt';
  return run;
}

// Paleta typów szafek kuchennych. zone: 'base' (dolny rząd, w tym słupek i blat) / 'wall' (górny rząd).
export const KITCHEN_TYPES = [
  { key: 'base-door', zone: 'base', kind: 'szafka-kuchenna', w: 600, h: 720, d: 560, icon: '▯', labelKey: 'kt.type.baseDoor', shortKey: 'kt.short.baseDoor', params: { doors: 2, drawers: 0, shelfCount: 1 }, front: 'doors' },
  // S717: puste miejsce dolne — slot bez szafki (np. pralka/zmywarka/garaż); zajmuje szerokość w ciągu, nie generuje korpusu.
  { key: 'empty-bottom', zone: 'base', kind: null, empty: true, w: 600, h: 720, d: 560, icon: '▢', labelKey: 'kt.type.emptyBottom', shortKey: 'kt.short.emptyBottom', params: {}, front: 'empty' },
  // S436: jawny typ "Szafka z półkami" (0 drzwi, 2 półki) - zamiast obejścia "Szafka z drzwiami" + drzwi 0.
  { key: 'base-shelves', zone: 'base', kind: 'szafka-kuchenna', w: 600, h: 720, d: 560, icon: '📚', labelKey: 'kt.type.baseShelves', shortKey: 'kt.short.baseShelves', params: { doors: 0, drawers: 0, shelfCount: 2 }, front: 'doors' },
  { key: 'drawers', zone: 'base', kind: 'szuflady-kuchnia', w: 600, h: 720, d: 560, icon: '≡', labelKey: 'kt.type.drawers', shortKey: 'kt.short.drawers', params: { doors: 0, drawers: 4, shelfCount: 0 }, front: 'drawers' },
  { key: 'sink', zone: 'base', kind: 'szafka-pod-zlew', w: 800, h: 720, d: 560, icon: '⌒', labelKey: 'kt.type.sink', shortKey: 'kt.short.sink', params: { doors: 2, drawers: 0, shelfCount: 0 }, front: 'sink' },
  // S288: szafka pod zlew z wysuwanym frontem na całą wysokość i koszami na śmieci (pull-out zamiast skrzydeł).
  // Zlew w blacie nad szafką działa jak w typie 'sink' (sinkUnit: wycięcie w blacie, misa, bateria).
  { key: 'waste-sink', zone: 'base', kind: 'szafka-kosz', w: 600, h: 720, d: 560, icon: '⌫', labelKey: 'kt.type.wasteSink', shortKey: 'kt.short.wasteSink', params: { wasteConfig: '2x30' }, front: 'pullout', sinkUnit: true },
  { key: 'oven', zone: 'base', kind: 'szafka-pod-piekarnik', w: 600, h: 720, d: 560, icon: '▣', labelKey: 'kt.type.oven', shortKey: 'kt.short.oven', params: {}, front: 'oven' },
  // S557: szafka pod płytę bez piekarnika — zwykła szafka kuchenna (drzwi + półka), na blacie płyta indukcyjna + wycięcie 'hob'
  { key: 'hob', zone: 'base', kind: 'szafka-kuchenna', w: 600, h: 720, d: 560, icon: '🍳', labelKey: 'kt.type.hob', shortKey: 'kt.short.hob', params: { doors: 2, drawers: 0, shelfCount: 1 }, front: 'doors', hobUnit: true },
  { key: 'cargo', zone: 'base', kind: 'szafka-cargo', w: 300, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  { key: 'cargo-150', hidden: true, zone: 'base', kind: 'szafka-cargo', w: 150, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo150', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  { key: 'cargo-200', hidden: true, zone: 'base', kind: 'szafka-cargo', w: 200, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo200', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  { key: 'cargo-250', hidden: true, zone: 'base', kind: 'szafka-cargo', w: 250, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo250', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  { key: 'cargo-400', hidden: true, zone: 'base', kind: 'szafka-cargo', w: 400, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo400', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  { key: 'cargo-500', hidden: true, zone: 'base', kind: 'szafka-cargo', w: 500, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargo500', shortKey: 'kt.short.cargo', params: { doors: 1, drawers: 0, shelfCount: 3 }, front: 'pullout' },
  // S157: Belmeb Maxima — cargo z 2 koszami (2 poziomy).
  { key: 'cargo-maxima', hidden: true, zone: 'base', kind: 'szafka-cargo', w: 300, h: 720, d: 560, icon: '▥', labelKey: 'kt.type.cargoMaxima', shortKey: 'kt.short.cargoMaxima', params: { doors: 1, drawers: 0, shelfCount: 2, cargoMaxima: true }, front: 'pullout' },
  { key: 'dishwasher', zone: 'base', kind: null, proc: 'dishwasher', w: 600, h: 820, d: 560, icon: '◫', labelKey: 'kt.type.dishwasher', shortKey: 'kt.short.dishwasher', params: {}, front: 'dishwasher', undercounter: true },
  // S238: zmywarka 450 mm (wąskie zabudowy 450×820×560) — ten sam mechanizm co 600, wariant szerokości.
  { key: 'dishwasher-450', hidden: true, zone: 'base', kind: null, proc: 'dishwasher', w: 450, h: 820, d: 560, icon: '◫', labelKey: 'kt.type.dishwasher450', shortKey: 'kt.short.dishwasher450', params: {}, front: 'dishwasher', undercounter: true },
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
  { key: 'waste-2x15', hidden: true, zone: 'base', kind: 'szafka-kosz', w: 450, h: 720, d: 560, icon: '⌫', labelKey: 'kt.type.waste2x15', shortKey: 'kt.short.waste2x15', params: { wasteConfig: '2x15' }, front: 'pullout' },
  { key: 'waste-3x15', hidden: true, zone: 'base', kind: 'szafka-kosz', w: 600, h: 720, d: 560, icon: '⌫', labelKey: 'kt.type.waste3x15', shortKey: 'kt.short.waste3x15', params: { wasteConfig: '3x15' }, front: 'pullout' },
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
  { key: 'tall-oven-450', hidden: true, zone: 'base', kind: 'slupek-piekarnik', w: 450, h: 2100, d: 560, icon: '▤', labelKey: 'kt.type.tallOven450', shortKey: 'kt.short.tallOven450', params: { agdConfig: 'oven', doors: 0, drawers: 0, shelfCount: 0, legs: 0 }, front: 'tall-oven', tall: true, ovenTower: true, ovenWidth: 450 },
  { key: 'tall-oven-2200', hidden: true, zone: 'base', kind: 'slupek-piekarnik', w: 600, h: 2200, d: 560, icon: '▥', labelKey: 'kt.type.tallOven2200', shortKey: 'kt.short.tallOven2200', params: { agdConfig: 'oven', doors: 0, drawers: 0, shelfCount: 0, legs: 0 }, front: 'tall-oven', tall: true, ovenTower: true },
  { key: 'tall-oven-cargo', zone: 'base', kind: 'slupek-cargo-agd', w: 600, h: 2100, d: 560, icon: '▦', labelKey: 'kt.type.tallOvenCargo', shortKey: 'kt.short.tallOvenCargo', params: { agdConfig: 'oven', doors: 0, drawers: 0, shelfCount: 0, legs: 0, cargoBaskets: 3 }, front: 'tall-oven-cargo', tall: true, ovenTower: true, cargoCombi: true },
  { key: 'tall-cargo', hidden: true, zone: 'base', kind: 'szafka-cargo-wysoka', w: 300, h: 2100, d: 560, icon: '🥫', labelKey: 'kt.type.tallCargo', shortKey: 'kt.short.tallCargo', params: { doors: 1, drawers: 0, shelfCount: 5, legs: 0 }, front: 'tall-cargo', tall: true },
  // S238: spiżarka 600×2100×560 — drzwi 600, 6 półek (jak słupek; alternatywa dla wyciąganego cargo wysokiego).
  { key: 'spizarka', zone: 'base', kind: 'szafka', w: 600, h: 2100, d: 560, icon: '🥫', labelKey: 'kt.type.spizarka', shortKey: 'kt.short.spizarka', params: { doors: 1, drawers: 0, shelfCount: 6, legs: 0, connectionTop: 'confirmat', connectionBottom: 'confirmat', topOverlap: 'sides' }, front: 'larder', tall: true },
  // S238: lodówka podblatowa (pod blatem, jak zmywarka) — korpus 600×820×560, drzwi 600×714, kratka wentylacyjna 100 mm.
  { key: 'fridge-under', zone: 'base', kind: 'lodowka-podblatowa', w: 600, h: 820, d: 560, icon: '🧊', labelKey: 'kt.type.fridgeUnder', shortKey: 'kt.short.fridgeUnder', params: { doors: 0, drawers: 0, shelfCount: 0, legs: 0 }, front: 'fridge-under', undercounter: true, fridgeUnder: true },
  { key: 'wall-door', zone: 'wall', kind: 'szafka-wiszaca', w: 600, h: 700, d: 332, icon: '▯', labelKey: 'kt.type.wallDoor', shortKey: 'kt.short.wallDoor', params: { doors: 2, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors' },
  // S717: puste miejsce górne — slot bez szafki wiszącej (przerwa/odsunięcie rzędnej górnej bez upperOffset).
  { key: 'empty-top', zone: 'wall', kind: null, empty: true, w: 300, h: 700, d: 332, icon: '⬚', labelKey: 'kt.type.emptyTop', shortKey: 'kt.short.emptyTop', params: {}, front: 'empty' },
  { key: 'wall-drawers', hidden: true, zone: 'wall', kind: 'szafka-wiszaca', w: 600, h: 700, d: 332, icon: '≡', labelKey: 'kt.type.wallDrawers', shortKey: 'kt.short.wallDrawers', params: { doors: 0, drawers: 2, shelfCount: 0, connectionTop: 'confirmat' }, front: 'drawers' },
  { key: 'hood', zone: 'wall', kind: 'szafka-pod-okap', w: 600, h: 700, d: 300, icon: '⌂', labelKey: 'kt.type.hood', shortKey: 'kt.short.hood', params: { doors: 2, connectionTop: 'confirmat' }, front: 'hood' },
  { key: 'wall-narrow-150', hidden: true, zone: 'wall', kind: 'szafka-wiszaca', w: 150, h: 700, d: 332, icon: '▯', labelKey: 'kt.type.wallNarrow150', shortKey: 'kt.short.wallNarrow', params: { doors: 1, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors', narrow: true },
  { key: 'wall-narrow-200', hidden: true, zone: 'wall', kind: 'szafka-wiszaca', w: 200, h: 700, d: 332, icon: '▯', labelKey: 'kt.type.wallNarrow200', shortKey: 'kt.short.wallNarrow', params: { doors: 1, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors', narrow: true },
  { key: 'wall-narrow-250', hidden: true, zone: 'wall', kind: 'szafka-wiszaca', w: 250, h: 700, d: 332, icon: '▯', labelKey: 'kt.type.wallNarrow250', shortKey: 'kt.short.wallNarrow', params: { doors: 1, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors', narrow: true },
  { key: 'wall-narrow-300', zone: 'wall', kind: 'szafka-wiszaca', w: 300, h: 700, d: 332, icon: '▯', labelKey: 'kt.type.wallNarrow300', shortKey: 'kt.short.wallNarrow', params: { doors: 1, drawers: 0, shelfCount: 1, connectionTop: 'confirmat' }, front: 'doors', narrow: true },
  { key: 'hood-500-1', hidden: true, zone: 'wall', kind: 'szafka-pod-okap', w: 500, h: 700, d: 300, icon: '⌂', labelKey: 'kt.type.hood500_1', shortKey: 'kt.short.hood', params: { doors: 1, connectionTop: 'confirmat' }, front: 'hood' },
  { key: 'hood-600-1', hidden: true, zone: 'wall', kind: 'szafka-pod-okap', w: 600, h: 700, d: 300, icon: '⌂', labelKey: 'kt.type.hood600_1', shortKey: 'kt.short.hood', params: { doors: 1, connectionTop: 'confirmat' }, front: 'hood' },
  { key: 'hood-900-2', hidden: true, zone: 'wall', kind: 'szafka-pod-okap', w: 900, h: 700, d: 300, icon: '⌂', labelKey: 'kt.type.hood900_2', shortKey: 'kt.short.hood', params: { doors: 2, connectionTop: 'confirmat' }, front: 'hood' },
  // S237: szafka wisząca ze szklanymi skrzydłami (szkło 5 mm, zawiasy szklane, bez Ø35) + taśma LED w środku pod górną płytą.
  { key: 'wall-glass', zone: 'wall', kind: 'szafka-wiszaca', w: 600, h: 700, d: 332, icon: '🪟', labelKey: 'kt.type.wallGlass', shortKey: 'kt.short.wallGlass', params: { doors: 2, drawers: 0, shelfCount: 2, connectionTop: 'confirmat', glassFront: true, lightInside: true }, front: 'doors', glass: true }
];
export const TYPE_MAP = {};
KITCHEN_TYPES.forEach((t) => { TYPE_MAP[t.key] = t; });
// S288: jednostka „pod zlew” (zwykła szafka z drzwiami albo szafka-kosz z wysuwanym frontem).
export function isSinkUnit(tp) { return !!(tp && (tp.key === 'sink' || tp.sinkUnit)); }
export function layoutOff(run) { return run && run.alignEnd ? 0 : (Number(run && run.offset) || 0); }
