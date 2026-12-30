// S439: ciągi kuchenne (L/U, wyspa, półwysep, narożniki) i blat L/U (przeniesione z kitchen.js).
import * as store from '../store.js';
import {
  FRONT_STYLES, FRONT_PROFILES, FRONT_FINISHES, FRONT_EDGES, normalizeFrontStyle, normalizeFrontProfile, normalizeFrontEdge, normalizeFinish
} from '../front-style.js';
import {
  normalizeBlatMode, normalizeBlatPreset, normalizeBlatEdge, normalizeBlatThickness, defaultBlatSettings
} from '../countertop-presets.js';
import { clampNum, r1 as r2 } from '../util.js';
import { fmt0 as fmt } from '../format.js';
import * as openingGeom from '../plan-openings.js';
import { createKitchenCountertop } from '../kitchen-countertop.js';
import { createKitchenOverview } from '../kitchen-overview.js';
import {
  T, tt, esc, layoutOff, WALL_T, wallGeom, runWallGeom, TOP_DEPTH, CORNER_ARM_DEFAULT, CORNER_ARM_MIN, CORNER_ARM_MAX,
  CORNER_ARM128_DEFAULT, BLIND_ARM_DEFAULT, BLIND_ARM_MIN, ISLAND_DEFAULT_DEPTH, ISLAND_HOKER_MAX, ISLAND_WALL, PENINSULA_WALL,
  isIslandRun, isPeninsulaRun, isFreeRun, normalizeIslandRotation, normalizeIslandDepth, normalizeIslandOverhang,
  islandTopDepth, normalizeIslandCornerRadius, resolveBlatMode, resolveBlatJoint, resolveTopThickness, TYPE_MAP
} from './kitchen-core.js';
import { kState } from './kitchen-state.js';
import { runHistory, pushHistory } from './kitchen-history.js';
import {
  isCorner128Kind, isCornerKind, cornerArmBDefault, cornerArmBMin, cornerArmBOf, cornerArmsOfRun, cornerArmAt,
  corner128DoorSide, makeCornerItem, AUTO_CORNER_KEY
} from './kitchen-corner.js';
import { computeLayout } from './kitchen-layout.js';
import { counterCutoutsFor } from './kitchen-elevation.js';
import { insertKitchenIntoProject, runGeom, planOffsetOf } from './kitchen-project.js';
import { renderAll } from './kitchen-editor.js';

export function wallInnerLen(wall) {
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
    wallOrder: 'ltr',
    wallLength: wallInnerLen(wall),
    offset: 0,
    upperOffset: 0,
    slope: { enabled: false, low: Math.max(1200, roomH - 900), high: roomH, side: 'left', start: 0, len: 0 },
    ceilingHeight: roomH,
    material: bodyMat ? bodyMat.id : null,
    bodyMaterial: bodyMat ? bodyMat.id : null,
    topMaterial: topMat ? topMat.id : null,
    // S237: styl frontów (flat / shaker / milled), profil frezu (rect / diamond / arch) i wykończenie (mat / gloss).
    frontStyle: 'flat', frontProfile: 'rect', frontEdge: 'straight', finish: 'mat',
    // S236: parametry wyspy/półwyspu (nieaktywne dla zwykłych ciągów ściennych).
    islandDepth: ISLAND_DEFAULT_DEPTH, islandOverhang: 0, rotation: 0, x: 0, z: 0,
    attachWall: 'back', islandHood: false, islandHoodWidth: 900, islandHoodBottom: 1600, islandHokers: 0, cornerRadius: 0,
    ...defaultBlatSettings(), blatJoint: 'butt',
    plinthLed: false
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
export const KITCHEN_WALLS = ['back', 'front', 'left', 'right'];
// S694: końce ścian wg kierunku „od lewej do prawej” widza w pokoju (wallGeom):
// lewa ściana start = front-left, end = back-left; prawa ściana start = back-right, end = front-right.
export const CORNER_SIDES = {
  'back-left': [['back', 'start'], ['left', 'end']],
  'back-right': [['back', 'end'], ['right', 'start']],
  'front-left': [['front', 'end'], ['left', 'start']],
  'front-right': [['front', 'start'], ['right', 'end']]
};
// S694: końce ścian dla zapisanych projektów kuchni (stary kierunek lewej/prawej ściany).
export const CORNER_SIDES_LEGACY = {
  'back-left': [['back', 'start'], ['left', 'start']],
  'back-right': [['back', 'end'], ['right', 'end']],
  'front-left': [['front', 'end'], ['left', 'end']],
  'front-right': [['front', 'start'], ['right', 'start']]
};
const cornerSidesOf = (run) => (run && run.wallOrder === 'ltr') ? CORNER_SIDES : CORNER_SIDES_LEGACY;
const WALL_ADJACENT = { back: ['left', 'right'], left: ['back', 'front'], front: ['left', 'right'], right: ['back', 'front'] };

// S331: blat L/U (plan monolitu) wydzielony do kitchen-countertop.js.
const countertop = createKitchenCountertop({
  computeLayout, ensureKitchenRuns, ensureKitchenRun, store, wallGeom, runWallGeom, isFreeRun, isCornerKind,
  cornerArmBOf, layoutOff, resolveBlatJoint, resolveBlatMode, counterCutoutsFor, CORNER_SIDES, CORNER_SIDES_LEGACY, TOP_DEPTH, WALL_T
});
export const { applyCornerCountertopPlan, buildCountertopPlan, shouldUseMonolith, monolithCutoutWorlds, monolithCutoutHolesForLoop } = countertop;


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
  if (it.frontEdge != null && FRONT_EDGES.indexOf(it.frontEdge) < 0) delete it.frontEdge;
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
  if (run.wallOrder !== 'ltr' && run.wallOrder !== 'legacy') run.wallOrder = 'legacy'; // S694: stare projekty bez znacznika = układ jak dotąd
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
  run.topThickness = resolveTopThickness(run);
  run.blatEdge = normalizeBlatEdge(run.blatEdge);
  run.blatMode = normalizeBlatMode(run.blatMode);
  run.blatJoint = resolveBlatJoint(run);
  // S237: fronty — styl (flat/shaker/milled), profil frezu, wykończenie lakierem (mat/gloss).
  run.frontStyle = normalizeFrontStyle(run.frontStyle);
  run.frontProfile = normalizeFrontProfile(run.frontProfile);
  run.frontEdge = normalizeFrontEdge(run.frontEdge);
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
  kState.selectedId = null;
  return r;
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
  nr.wallOrder = cur.wallOrder || 'legacy';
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
  nr.blatThicknessCustom = !!cur.blatThicknessCustom;
  nr.topThickness = resolveTopThickness({ topThickness: cur.topThickness, blatPreset: nr.blatPreset, blatThicknessCustom: nr.blatThicknessCustom });
  nr.blatEdge = normalizeBlatEdge(cur.blatEdge);
  runs.push(nr);
  s.kitchenRun = nr;
  s.kitchenRunId = nr.id;
  kState.selectedId = null;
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
  nr.wallOrder = (opt && opt.wallOrder) || cur.wallOrder || 'legacy';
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
  nr.blatThicknessCustom = !!cur.blatThicknessCustom;
  nr.topThickness = resolveTopThickness({ topThickness: cur.topThickness, blatPreset: nr.blatPreset, blatThicknessCustom: nr.blatThicknessCustom });
  nr.blatEdge = normalizeBlatEdge(cur.blatEdge);
  runs.push(nr);
  s.kitchenRun = nr;
  s.kitchenRunId = nr.id;
  kState.selectedId = null;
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
  // S694: nowy ciąg dziedziczy kierunek projektu (stare projekty zostają legacy, nowe idą od lewej do prawej).
  nr.wallOrder = (opts && opts.wallOrder) || cur.wallOrder || 'legacy';
  nr.wallLength = wallInnerLen(wall);
  nr.items = [];
  nr.ceilingHeight = cur.ceilingHeight || nr.ceilingHeight;
  nr.material = cur.material || nr.material;
  nr.bodyMaterial = cur.bodyMaterial || nr.bodyMaterial;
  nr.topMaterial = cur.topMaterial || nr.topMaterial;
  nr.blatMode = normalizeBlatMode(cur.blatMode);
  nr.blatPreset = normalizeBlatPreset(cur.blatPreset);
  nr.blatThicknessCustom = !!cur.blatThicknessCustom;
  nr.topThickness = resolveTopThickness({ topThickness: cur.topThickness, blatPreset: nr.blatPreset, blatThicknessCustom: nr.blatThicknessCustom });
  nr.blatEdge = normalizeBlatEdge(cur.blatEdge);
  // S228b: styk ciagow = szafka narozna + odsuniecie nowego ciagu = drugie ramie.
  let arm = 0;
  let curModified = false;
  let newSideEnd = null;
  Object.keys(CORNER_SIDES).forEach((cid) => {
    const curSides = cornerSidesOf(cur)[cid];
    const newSides = cornerSidesOf(nr)[cid];
    const curSide = curSides.find(([w]) => w === cur.wall);
    const newS = newSides.find(([w]) => w === wall);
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
  kState.selectedId = null;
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
  kState.selectedId = null;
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
    // S461: plecy MDF/HDF 3 mm zostają w swoim materiale (m-mdf3/m-hdf3) — tak jak przy wstawieniu z szablonu
    if (el.type === 'panel' && Number(el.thickness) === 3 && (el.materialId === 'm-mdf3' || el.materialId === 'm-hdf3')) return;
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

// Podglad calego U/L w 2D (plan z gory): wszystkie ciagi + otwory, klik przelacza ciag.
// S331: podglad calego U/L (plan 2D) wydzielony do kitchen-overview.js.
const overview = createKitchenOverview({
  esc, T, store, openingGeom, r2, fmt, clampNum,
  ensureKitchenRuns, computeLayout, isFreeRun, runGeom, islandTopDepth, planOffsetOf,
  normalizeIslandDepth, ISLAND_DEFAULT_DEPTH, normalizeIslandCornerRadius, isIslandRun, ISLAND_HOKER_MAX,
  normalizeIslandOverhang, normalizeIslandRotation, buildCountertopPlan, normalizeBlatMode, WALL_T
});
export const buildRunsOverviewSVG = overview.buildRunsOverviewSVG;
