// S439: generowanie ciągu kuchennego do projektu 3D (przeniesione z kitchen.js).
import * as store from '../store.js';
import * as templates from '../templates.js';
import { podPiekarnikLayout } from '../cabinet-presets.js';
import * as scene from '../scene.js';
import * as decorations from '../decorations.js';
import {
  KITCHEN_SINK, normalizeSinkType, normalizeSinkColor, normalizeSinkDrainSide, kitchenSinkSize, sinkCutoutFor
} from '../sink-types.js';
import { normalizeLift } from '../aventos.js';
import { normalizeBlatEdge } from '../countertop-presets.js';
import { clampNum } from '../util.js';
import { isWallHangingKind, addWallHangingHardware } from '../wall-hanging.js';
import { fmt0 as fmt } from '../format.js';
import {
  T, tt, layoutOff, PLINTH_H, WALL_BASE_Y, WALL_T, wallGeom, runWallGeom, TOP_DEPTH, ISLAND_DEFAULT_DEPTH, ISLAND_MIN_AISLE,
  ISLAND_HOKER_MAX, isIslandRun, isPeninsulaRun, isFreeRun, normalizeIslandRotation, normalizeIslandDepth,
  normalizeIslandOverhang, islandTopDepth, normalizeIslandCornerRadius, counterMetrics, TYPE_MAP, isSinkUnit
} from './kitchen-core.js';
import {
  setKitchenRun, ensureKitchenRuns, ensureKitchenRun, applyCornerCountertopPlan, buildCountertopPlan,
  shouldUseMonolith, monolithCutoutWorlds, monolithCutoutHolesForLoop
} from './kitchen-runs.js';
import { isCorner128Kind, isCornerKind, cornerArmBDefault, cornerArmBOf, corner128DoorSide } from './kitchen-corner.js';
import { tallShelfCount, fridgeHingeSide } from './kitchen-items.js';
import { computeLayout } from './kitchen-layout.js';
import { liftCapable, itemFrontStyle, itemFrontProfile, itemFrontEdge, itemFinish, itemGlassFront, counterCutoutsFor } from './kitchen-elevation.js';

// ───────────────────────── Generowanie do projektu 3D ─────────────────────────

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
    const g = runWallGeom(run, W, D);
    return Object.assign({}, g, { free: true, peninsula: true });
  }
  return runWallGeom(run, W, D);
}

export function planOffsetOf(run, lay) {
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
  base.frontEdge = itemFrontEdge(item, run); // S620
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
    // S592 (K-18): wysokie kuchenne — plecy MDF 3 mm (HDF), nie płyta 18 mm
    base.backType = item && item.backType ? item.backType : 'mdf';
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
    // S592 (K-18): plecy MDF 3 mm (HDF), nie płyta 18 mm
    base.backType = item && item.backType ? item.backType : 'mdf';
    // S582 (K-08): spizarka na nozkach 100 + cokole (korpus 2000, gora 2100 jak dotad)
    base.kitchenLegs = true; base.legs = PLINTH_H; base.height = Math.max(300, dims.h - PLINTH_H); base.drawers = 0;
    base.doors = item && item.doors != null ? item.doors : ((tp.params && tp.params.doors) || 1);
    base.shelfCount = item && item.shelfCount != null && item.shelfCount !== '' ? Math.max(0, Math.round(Number(item.shelfCount))) : Math.max(4, Math.min(8, Math.round((dims.h - 200) / 310)));
    base.connectionTop = 'confirmat'; base.connectionBottom = 'confirmat'; base.topOverlap = 'sides';
  }
  if (tp.key === 'tall-cargo') {
    base.kitchenLegs = true; base.legs = PLINTH_H; base.height = Math.max(300, dims.h - PLINTH_H); base.doors = 1; base.drawers = 0; // S582 (K-08)
    base.shelfCount = item && item.shelfCount != null && item.shelfCount !== '' ? Math.max(2, Math.round(Number(item.shelfCount))) : Math.max(4, Math.min(6, Math.round((dims.h - 200) / 380)));
  }
  if (tp.ovenTower) {
    // S582 (K-08): slupek AGD na nozkach 100 + cokole (korpus 2000, strefy AGD bez zmian)
    base.kitchenLegs = true; base.legs = PLINTH_H; base.doors = 0; base.drawers = 0; base.shelfCount = 0;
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
    // S471: przy przebudowie ciągu usuń okucia zawieszenia starych szafek górnych (dodawane ponownie niżej).
    const oldRunIds = new Set((store.state.groups || []).filter((g) => g && oldGids.has(g.id) && g.kitchenRunId).map((g) => g.kitchenRunId));
    store.state.hardware = (store.state.hardware || []).filter((h) => !(h && h.kitchenSusp && (oldRunIds.size === 0 ? true : oldRunIds.has(h.kitchenRunId))));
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

  // S569: gdy w ciagu jest szafka 'hob' (pod plyte), piekarnik nie generuje drugiej plyty indukcyjnej na blacie.
  const hasHobInRun = lay.baseItems.some((b) => b && b.type && b.type.key === 'hob' && b.item && b.item.agd !== false);
  const allItems = lay.baseItems.concat(lay.wallItems).sort((a, b) => a.num - b.num);
  allItems.forEach((it) => {
    const tp = it.type;
    if (tp.counterOnly) return;
    if (tp.empty) return; // S717: puste miejsce — tylko rezerwuje szerokość w układzie, nic nie generuje w 3D/BOM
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
    // S471: kuchnia 2D — szafki górne dostają zawieszki (wg szerokości) + szynę + kołki + wkręty do BOM.
    if (isUpper && isWallHangingKind(tp.kind)) {
      addWallHangingHardware(store.state.hardware || (store.state.hardware = []), dims.w, { newId: () => store.newId('h'), tag: 'kitchen', meta: { kitchenSusp: true, kitchenRunId: run.id } });
    }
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
      // S566 (K-02): wspólny układ z presets/2D — piekarnik 595 na półce nośnej nad szufladą (bez kolizji i bez listwy).
      const podL = podPiekarnikLayout({ width: dims.w, height: dims.h, depth: dims.d, thickness: Number(params.thickness) || 18, legsOn: params.legsOn !== false, legs: params.legs != null ? params.legs : 100, drawerHeight: it.item && it.item.drawerHeight });
      const ovW = Math.min(595, Math.max(200, dims.w)), ovH = podL.ovenTop - podL.ovenBottom;
      const ovEl = decorElementFor('piekarnik', { width: ovW, height: ovH, depth: 560, noCollide: true });
      if (ovEl) {
        ovEl.transform.y = podL.ovenBottom;
        ovEl.transform.z = dims.d / 2 + 16;
        addGroup([ovEl], { axis, baseY: 0, itemId: it.item.id, part: 'agd-oven', kind: 'piekarnik' }, 'K' + it.num + ' · ' + T('dec.piekarnik'));
        const cabTop = podL.legH + dims.h;
        const railH = Math.max(0, cabTop - (ovEl.transform.y + ovH) - 3);
        if (railH >= 24) {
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
      }
    }
    // S557: płyta indukcyjna na blacie — nad szafką pod piekarnik (oven) albo szafką pod płytę (hob, bez piekarnika w środku)
    if ((tp.key === 'oven' || tp.key === 'hob') && it.item.agd !== false && !(tp.key === 'oven' && hasHobInRun)) {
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
        const frFE = itemFrontEdge(it.item, run);
        if (frFS !== 'flat') { frEl.frontStyle = frFS; if (frFS === 'milled') frEl.frontProfile = itemFrontProfile(it.item, run); }
        if (frFE !== 'straight') frEl.frontEdge = frFE;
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
          if (frFE !== 'straight') de.frontEdge = frFE;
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
      const sl = templates.tallOvenSlots(dims.h, cfg, Number(params.thickness) || 18);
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
      // S633 (C2): te same otwory także jako `cutouts` (x od lewej, front od przodu płyty) — BOM, rozkrój, DXF i wiercenia widzą wycięcia monolitu L/U.
      const cutouts = holes.map((h) => ({
        type: h.type, w: h.w, d: h.d, r: h.r,
        x: Math.round((loop.bbox.width / 2 + h.x) * 10) / 10,
        front: Math.round((loop.bbox.depth / 2 + h.y - h.d / 2) * 10) / 10
      }));
      const sectionLabel = isMain ? null : String.fromCharCode(65 + (plan.runIds ? plan.runIds.length : 1) + idx - 1);
      const params = Object.assign({}, tpl.defaults, {
        materialId: run.topMaterial || run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id),
        width: loop.bbox.width, height: topCenterY, depth: loop.bbox.depth, thickness: topT,
        monolith: true, shape: plan.shape, poly: loop.poly, cutoutHoles: holes,
        joints: isMain ? joints : [], sectionLabel,
        edgeProfile: normalizeBlatEdge(run.blatEdge), cutType: 'none', cutouts
      });
      const pe = templates.generateFor('blat', params);
      pe.forEach((el) => { el.transform.x = loop.bbox.cx; el.transform.z = loop.bbox.cz; el.cutouts = cutouts; });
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
    // S443: podświetlenie cokołu — taśma LED pod górną krawędzią listwy (element świecący, poza BOM i kolizjami).
    if (run.plinthLed === true) {
      const ledEl = {
        id: store.newId(), type: 'panel', name: T('n.plinthLed'), width: Math.max(120, pw - 60), height: 10, thickness: 10,
        materialId: run.material || run.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id), grain: 0,
        light: true, lightScale: 0.35, lightKind: 'cob', noCollide: true, edgeBanding: { top: false, bottom: false, left: false, right: false },
        transform: { x: 0, y: 90, z: 238, rx: 0, ry: 0, rz: 0 }
      };
      addGroup([ledEl], { axis, baseY: 0, part: 'plinth-led', kind: 'led-cokol' }, T('n.plinthLed') + ' ' + fmt(pw) + ' mm');
    }
  });

  if (!opts.silent) {
    store.setSelectedId(null);
    store.setMultiSelect([]);
    if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange();
    try { if (scene && scene.frameRoom) scene.frameRoom(); } catch (e) {}
  }
  return { groups: newGroups, elements: newElements, totalRun: lay.totalRun };
}

