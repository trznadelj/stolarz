// S597: kreator szafy wnękowej / garderoby — za wymiarami wnęki W×H×G dobiera sekcje (600–1000 mm),
// drążki, półki regulowane (~350 mm), szuflady, słupek z półkami, cokół i drzwi otwierane.
// Geometria, BOM, rozkrój, DXF i wycena korzystają z generateGenericCabinet (bez nowego silnika).
import * as store from './store.js';
import { t as tr } from './i18n.js';
import { generateGenericCabinet } from './templates.js';
import { tplPanel } from './cabinet-core.js';
import { bindNumSheetFields } from './num-sheet.js';
import { slidingSystemById, DEFAULT_SLIDING_SYSTEM } from './sliding-systems.js';
import { elementAabb } from './ai-furniture.js';

export const CLOSET_DEFAULTS = Object.freeze({
  width: 2400, height: 2600, depth: 600, thickness: 18, plinth: 100,
  drawers: 3, doors: true, doorMode: 'hinge', slideLeaves: 2, cargo: 2, sectionWidths: null,
  hangMode: 'mix', slideSystem: DEFAULT_SLIDING_SYSTEM, materialId: null, doorMaterialId: null, runner: 'lm-rolkowa'
});

function clampNum(v, def, min, max) {
  const n = Number(v);
  const x = Number.isFinite(n) ? n : def;
  return Math.round(Math.max(min, Math.min(max, x)) * 10) / 10;
}
function clampInt(v, def, min, max) {
  const n = Number(v);
  const x = Number.isFinite(n) ? Math.round(n) : def;
  return Math.max(min, Math.min(max, x));
}
function boolVal(v, def) {
  if (v === undefined || v === null || v === '') return def;
  if (typeof v === 'string') return ['0', 'false', 'off', 'no', 'nie'].indexOf(v.trim().toLowerCase()) < 0;
  return !!v;
}

function parseSectionWidths(v) {
  if (v == null || v === '') return null;
  let arr = Array.isArray(v) ? v : String(v).split(/[;,|\s]+/);
  const nums = arr.map((x) => Number(String(x).replace(',', '.'))).filter((n) => Number.isFinite(n) && n >= 200);
  if (!nums.length) return null;
  return nums.slice(0, 6).map((n) => Math.round(n * 10) / 10);
}

export function normalizeClosetInput(input) {
  const s = input && typeof input === 'object' ? input : {};
  const d = CLOSET_DEFAULTS;
  const plinth = clampInt(s.plinth, d.plinth, 0, 200);
  const height = clampNum(s.height, d.height, 1500, 3600);
  return {
    width: clampNum(s.width, d.width, 500, 6000),
    height: Math.max(height, 1400),
    depth: clampNum(s.depth, d.depth, 350, 900),
    thickness: clampNum(s.thickness, d.thickness, 14, 25),
    plinth: Math.min(plinth, Math.round(height - 1000)),
    drawers: clampInt(s.drawers, d.drawers, 0, 5),
    doors: boolVal(s.doors, d.doors),
    doorMode: (s.doorMode === 'sliding' || s.doors === 'sliding') ? 'sliding' : 'hinge',
    slideLeaves: clampInt(s.slideLeaves != null ? s.slideLeaves : s.slidingLeaves, d.slideLeaves, 2, 3),
    cargo: clampInt(s.cargo != null ? s.cargo : s.baskets, d.cargo, 0, 4),
    sectionWidths: parseSectionWidths(s.sectionWidths != null ? s.sectionWidths : s.widths),
    hangMode: ['mix', 'long', 'double'].indexOf(s.hangMode) >= 0 ? s.hangMode : d.hangMode,
    slideSystem: s.slideSystem || d.slideSystem,
    materialId: s.materialId || null,
    doorMaterialId: s.doorMaterialId || null,
    runner: s.runner || d.runner
  };
}

const SPACE = (height) => ({ type: 'space', height: height || 0 });
const SHELF = () => ({ type: 'shelf', height: 0 });
const ROD = (height) => ({ type: 'rod', height: height || 60 });

// S615: długie wieszanie — 1 drążek ~1850 mm od podłogi (nad nim półka), poniżej pełna strefa na długie ubrania.
function hangingLongModules(innerH, t, plinthH) {
  const yBotAbs = plinthH + t;
  const targetRel = Math.max(400, 1850 - yBotAbs - 30); // środek drążka 1850 mm od podłogi
  const maxBelow = innerH - t - 60 - 80;
  const below = Math.max(250, Math.min(targetRel, maxBelow));
  return [SPACE(0), SHELF(), ROD(60), SPACE(Math.round(below))];
}
// S615: podwójne wieszanie — górny drążek ~1950 mm, dolny ~1000 mm (koszule nisko, bez przecinania długich ubrania).
function hangingDoubleModules(innerH, t, plinthH) {
  const yBotAbs = plinthH + t;
  const lowerRel = Math.max(300, 1000 - yBotAbs - 30);
  let below = lowerRel;
  let middle = 890;
  let auto = innerH - t - 60 - middle - 60 - below;
  if (auto < 60) { // niska szafa: skróć odstęp między drążkami i strefę pod dolnym
    const deficit = 60 - auto;
    const cutB = Math.max(0, below - 260);
    below -= Math.min(cutB, deficit);
    middle = Math.max(560, middle - Math.max(0, deficit - cutB));
    auto = Math.max(20, innerH - t - 60 - middle - 60 - below);
  }
  return [SPACE(0), SHELF(), ROD(60), SPACE(Math.round(middle)), ROD(60), SPACE(Math.round(below))];
}
function cargoHeight(cnt) { return cnt > 0 ? Math.min(520, Math.round(cnt * 190 + 20)) : 0; }
function shelvesModules(innerH, t, cargoCnt) {
  const cH = cargoHeight(cargoCnt || 0);
  const avail = Math.max(300, innerH - cH);
  const nS = clampInt((avail - 350) / (350 + t), 2, 1, 12);
  const gap = Math.max(160, Math.round((avail - nS * t) / (nS + 1)));
  const mods = [SPACE(0)];
  for (let i = 0; i < nS; i++) { mods.push(SHELF()); mods.push(SPACE(gap)); }
  if (cH > 0) mods.push({ type: 'cargo', count: Math.max(1, cargoCnt), height: cH, spread: true });
  return mods;
}
function drawersModules(innerH, t, cnt, inset, cargoCnt) {
  const gapD = 3;
  const dh = Math.max(140, Math.min(220, Math.round((innerH * 0.3) / cnt)));
  const bank = cnt * dh + (cnt + 1) * gapD;
  let cH = cargoHeight(cargoCnt || 0);
  if (cH > 0 && innerH - bank - cH < 300) cH = Math.max(0, innerH - bank - 300);
  const upper = Math.max(200, innerH - bank - cH);
  const nS = clampInt((upper - 350) / (350 + t), 2, 1, 8);
  const gap = Math.max(160, Math.round((upper - nS * t) / (nS + 1)));
  const mods = [SPACE(0)];
  for (let i = 0; i < nS; i++) { mods.push(SHELF()); mods.push(SPACE(gap)); }
  if (cH >= 160) mods.push({ type: 'cargo', count: Math.max(1, cargoCnt), height: cH, spread: true });
  mods.push({ type: 'drawer', count: cnt, height: bank, mount: inset ? 'inset' : 'external' });
  return mods;
}

// Plan: liczba i szerokość sekcji, typy sekcji, moduły, drzwi.
export function planCloset(input) {
  const p = normalizeClosetInput(input);
  const t = p.thickness, W = p.width, H = p.height, D = p.depth;
  const plinthH = p.plinth > 0 ? Math.min(p.plinth, H - 250) : 0;
  const innerW = W - 2 * t;
  const innerH = Math.max(100, H - plinthH - 2 * t);
  const secWOf = (k) => (innerW - (k - 1) * t) / k;
  let autoN = clampInt(innerW / 800, 1, 1, 6);
  while (autoN < 6 && secWOf(autoN) > 1000) autoN++;
  while (autoN > 1 && secWOf(autoN) < 560) autoN--;
  // S637: indywidualne szerokości sekcji (opcjonalne) — zamiast równego podziału auto.
  const custom = (p.sectionWidths && p.sectionWidths.length) ? p.sectionWidths.slice(0, 6) : null;
  const n = custom ? custom.length : autoN;
  const availW = Math.max(100, innerW - (n - 1) * t);
  let widths;
  if (custom) {
    const sum = custom.reduce((a, b) => a + b, 0) || 1;
    widths = custom.map((w) => Math.round((w * availW / sum) * 10) / 10);
    const rest = Math.round((availW - widths.reduce((a, b) => a + b, 0)) * 10) / 10;
    widths[widths.length - 1] = Math.round((widths[widths.length - 1] + rest) * 10) / 10;
  } else {
    const w0 = Math.round((availW / n) * 10) / 10;
    widths = Array.from({ length: n }, () => w0);
    widths[n - 1] = Math.round((availW - w0 * (n - 1)) * 10) / 10;
  }
  const secW = Math.round((widths.reduce((a, b) => a + b, 0) / n) * 10) / 10;
  const warnings = [];
  if (custom && (Math.min.apply(null, widths) < 350 || Math.max.apply(null, widths) > 1600)) warnings.push({ code: 'sectionWidthExtreme', widths: widths.slice() });
  const canHang = p.depth >= 500; // S615: wieszak 420 mm nie mieści się w głębokości < 500
  if (!canHang) warnings.push({ code: 'shallowNoHanging', depth: p.depth });
  const canDouble = innerH >= 1900 && canHang && p.hangMode !== 'long';
  const hangKind = (role) => {
    if (!canHang) return 'shelves';
    if (p.hangMode === 'long') return 'long';
    if (p.hangMode === 'double') return canDouble ? 'double' : 'long';
    return role === 'double' && canDouble ? 'double' : 'long';
  };
  const kinds = [];
  for (let i = 0; i < n; i++) {
    if (n === 1) kinds.push(p.drawers > 0 ? 'drawers' : hangKind('long'));
    else if (n === 2) kinds.push(i === 0 ? hangKind('long') : (p.drawers > 0 ? 'drawers' : 'shelves'));
    else if (i === 0) kinds.push(hangKind('long'));
    else if (i === n - 1) kinds.push(hangKind('double'));
    else if (p.drawers > 0 && i % 2 === 1) kinds.push('drawers');
    else kinds.push('shelves');
  }
  const slide = p.doors && p.doorMode === 'sliding';
  const inset = p.doors || n > 1; // S615: szuflady wpuszczane za skrzydła (także pojedyncza sekcja z drzwiami)
  const sections = kinds.map((kind, i) => ({
    kind, width: widths[i],
    modules: kind === 'long' ? hangingLongModules(innerH, t, plinthH)
      : (kind === 'double' ? hangingDoubleModules(innerH, t, plinthH)
        : (kind === 'shelves' ? shelvesModules(innerH, t, p.cargo) : drawersModules(innerH, t, Math.max(1, p.drawers), inset, p.cargo)))
  }));
  let sliding = null;
  let perSection;
  if (slide) {
    const sys = slidingSystemById(p.slideSystem);
    const overlap = sys.overlap || 30;
    const topClear = sys.topClear || 40, bottomClear = sys.bottomClear || 18;
    const minForWidth = Math.max(2, Math.ceil((innerW - overlap) / Math.max(200, (sys.maxLeafW || 1100) - overlap)));
    const leafCount = Math.max(p.slideLeaves, minForWidth);
    const doorW = Math.round(((innerW + overlap * (leafCount - 1)) / leafCount) * 10) / 10;
    const doorH = Math.round((H - plinthH - topClear - bottomClear) * 10) / 10;
    sliding = { leaves: leafCount, system: sys.id, systemName: sys.name, overlap, topClear, bottomClear, doorW, doorH, rails: { top: { clear: topClear }, bottom: { clear: bottomClear } } };
    perSection = sections.map(() => ({ count: 0, rows: 1, splitH: 0 }));
  } else {
    perSection = sections.map((s) => ({ count: p.doors ? (s.width > 650 ? 2 : 1) : 0, rows: 1, splitH: 0 }));
  }
  const cfg = {
    type: slide ? 'przesuwna' : 'skrzydlowa', cabinetKind: 'garderoba', width: W, height: H, depth: D, thickness: t,
    materialId: p.materialId, doorMaterialId: p.doorMaterialId,
    topOverlap: 'top', noTop: false, back: { type: 'mdf', mount: 'rear' }, connections: true, partitionConnectors: true,
    plinth: plinthH > 0 ? { enabled: true, height: plinthH, type: 'legs' } : { enabled: false, height: 0, type: 'legs' },
    runner: p.runner, hangers: 0,
    ...(slide ? { sliding: { leaves: sliding.leaves, system: sliding.system, mirrorLeaf: 0 } } : {}),
    sections: sections.map((s) => ({ width: s.width, modules: s.modules })),
    doors: { perSection, overlay: true, gap: 4, drawerGap: 3 }
  };
  return { params: p, width: W, height: H, depth: D, thickness: t, plinth: plinthH, innerW, innerH, sectionCount: n, sectionWidth: secW, sectionWidths: widths, sections, doors: perSection, sliding, warnings, cfg };
}

export function closetLayoutSummary(input) {
  const plan = planCloset(input);
  const cnt = { long: 0, double: 0, shelves: 0, drawers: 0 };
  let rods = 0, shelves = 0, drawers = 0, cargo = 0;
  plan.sections.forEach((s) => {
    cnt[s.kind] = (cnt[s.kind] || 0) + 1;
    s.modules.forEach((m) => {
      if (m.type === 'rod') rods++;
      else if (m.type === 'shelf') shelves++;
      else if (m.type === 'drawer') drawers += (m.count || 1);
      else if (m.type === 'cargo') cargo += (m.count || 1);
    });
  });
  const doors = plan.sliding ? plan.sliding.leaves : plan.doors.reduce((a, d) => a + (d.count || 0), 0);
  return { sections: plan.sectionCount, sectionWidth: plan.sectionWidth, sectionWidths: plan.sectionWidths, kinds: plan.sections.map((s) => s.kind), hanging: cnt.long + cnt.double, longHanging: cnt.long, doubleHanging: cnt.double, shelvesColumns: cnt.shelves, drawerColumns: cnt.drawers, rods, shelves, drawers, cargo, doors, doorMode: plan.params.doorMode, sliding: plan.sliding, plinth: plan.plinth, height: plan.height, width: plan.width, depth: plan.depth, warnings: plan.warnings || [] };
}

// Buduje elementy szafy przez wspólny generator mebli (płyty, drążki, szuflady, cokół, drzwi).
export function buildCloset(input) {
  const plan = planCloset(input);
  const elements = generateGenericCabinet(plan.cfg);
  // S615 (P2): cokół na nóżkach regulacyjnych, cofnięty 55 mm od frontu korpusu.
  if (plan.plinth > 0) {
    const matId = plan.params.materialId || (store.state.materials[0] && store.state.materials[0].id) || null;
    elements.push(tplPanel(tr('n.plinth'), plan.width - 2 * plan.thickness, plan.plinth, plan.thickness, matId, 0, plan.plinth / 2, plan.depth / 2 - 55 - plan.thickness / 2, 0, 0, 0, { top: true, bottom: true, left: true, right: true }));
  }
  const panels = elements.filter((e) => e.type === 'panel');
  const doors = elements.filter((e) => e.type === 'door');
  const drawers = elements.filter((e) => e.type === 'drawer');
  return { elements, plan, panels, doors, drawers, summary: closetLayoutSummary(input) };
}

function spawnXFor(W) {
  let maxX = null;
  (store.state.elements || []).forEach((el) => {
    if (!el || !el.transform) return;
    if (['panel', 'door', 'drawer', 'frame', 'appliance', 'model'].indexOf(el.type) < 0) return;
    const x = Number(el.transform.x) || 0;
    const half = (Number(el.width) || 0) / 2;
    const mx = x + half;
    if (maxX == null || mx > maxX) maxX = mx;
  });
  return maxX == null ? 0 : store.round(maxX + 100 + W / 2, 1);
}

function groupCenter(els) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, any = false;
  (els || []).forEach((e) => {
    if (!e || !e.transform) return;
    const x = Number(e.transform.x) || 0, z = Number(e.transform.z) || 0;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; any = true;
  });
  return any ? { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 } : null;
}

// S637: wczytanie istniejącej szafy wnękowej z zaznaczenia do kreatora.
export function closetInputFromGroup(gid) {
  const groups = store.state.groups || [];
  const els = (store.state.elements || []).filter((e) => e && e.groupId === gid);
  const g = groups.find((x) => x && x.id === gid);
  if (!g || !els.length) return null;
  if (g.closetParams) return normalizeClosetInput(g.closetParams);
  const panels = els.filter((e) => e.type === 'panel');
  let minX = Infinity, maxX = -Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  panels.forEach((p) => {
    const trn = p.transform || {};
    const b = elementAabb({ width: p.width, height: p.height, thickness: p.thickness, x: trn.x || 0, y: trn.y || 0, z: trn.z || 0, rx: trn.rx || 0, ry: trn.ry || 0, rz: trn.rz || 0 });
    if (!b) return;
    minX = Math.min(minX, b.min.x); maxX = Math.max(maxX, b.max.x); maxY = Math.max(maxY, b.max.y);
    minZ = Math.min(minZ, b.min.z); maxZ = Math.max(maxZ, b.max.z);
  });
  const W = Number.isFinite(minX) ? Math.round(maxX - minX) : 2400;
  const H = Number.isFinite(maxY) ? Math.round(maxY) : 2600;
  const D = Number.isFinite(minZ) ? Math.round(maxZ - minZ) : 600;
  const doors = els.filter((e) => e.type === 'door');
  const slidingDoors = doors.filter((e) => e.doorType === 'sliding');
  const drawerEls = els.filter((e) => e.type === 'drawer');
  const cargoEls = els.filter((e) => e.appliance === 'cargo-basket');
  const rods = els.filter((e) => e.appliance === 'hanger-rail').length;
  const legs = els.filter((e) => e.type === 'leg').length;
  return normalizeClosetInput({
    width: W, height: H, depth: D, plinth: legs > 0 ? 100 : 0,
    drawers: drawerEls.length ? Math.max(1, Math.min(5, drawerEls.length)) : 0,
    doors: doors.length > 0, doorMode: slidingDoors.length ? 'sliding' : 'hinge',
    slideLeaves: slidingDoors.length ? Math.max(2, Math.min(3, slidingDoors.length)) : 2,
    cargo: cargoEls.length ? Math.max(1, Math.min(4, Math.ceil(cargoEls.length / Math.max(1, rods ? 1 : 1)))) : 0,
    hangMode: 'mix'
  });
}

export function findSelectedClosetGroup() {
  const selId = store.selectedId || (typeof store.getSelectedId === 'function' ? store.getSelectedId() : null);
  const sel = (store.state.elements || []).find((e) => e && e.id === selId);
  if (!sel || !sel.groupId) return null;
  const g = (store.state.groups || []).find((x) => x && x.id === sel.groupId);
  if (!g) return null;
  const isCloset = !!(g.closetParams || g.kind === 'closet' || g.name === tr('closet.group'));
  if (!isCloset) return null;
  return g.id;
}

export function addCloset(input, ctx) {
  const c = ctx || {};
  const built = buildCloset(input);
  const lay = built.plan;
  const oldGid = (c.replaceGid && store.getGroup && store.getGroup(c.replaceGid)) ? c.replaceGid : null;
  const gid = oldGid || store.newId('g');
  let spawnX, spawnZ;
  if (oldGid) {
    const oldEls = (store.state.elements || []).filter((e) => e && e.groupId === oldGid);
    const oc = groupCenter(oldEls), nc = groupCenter(built.elements);
    spawnX = c.atX != null ? Number(c.atX) : store.round((oc && nc ? oc.cx - nc.cx : 0), 1);
    spawnZ = c.atZ != null ? Number(c.atZ) : store.round((oc && nc ? oc.cz - nc.cz : 0), 1);
  } else {
    spawnX = c.atX != null ? Number(c.atX) : spawnXFor(lay.width);
    spawnZ = c.atZ != null ? Number(c.atZ) : 0;
  }
  built.elements.forEach((e) => {
    e.groupId = gid;
    if (e.transform) { e.transform.x = store.round(e.transform.x + spawnX, 1); e.transform.z = store.round(e.transform.z + spawnZ, 1); }
  });
  store.pushUndo(tr(oldGid ? 'closet.undoEdit' : 'closet.undo'));
  if (oldGid) {
    store.state.elements = (store.state.elements || []).filter((e) => !e || e.groupId !== oldGid);
    store.state.groups = (store.state.groups || []).filter((g) => !g || g.id !== oldGid);
  }
  store.state.elements = store.state.elements.concat(built.elements);
  store.state.groups.push({ id: gid, name: tr('closet.group'), memberIds: built.elements.map((e) => e.id), kind: 'closet', closetParams: built.plan.params });
  if (typeof store.setMultiSelect === 'function') store.setMultiSelect([]);
  if (typeof store.setPickedGroup === 'function') store.setPickedGroup(true);
  const selId = (built.panels[0] || built.elements[0] || {}).id;
  if (selId) store.setSelectedId(selId);
  if (typeof c.afterStateChange === 'function') c.afterStateChange();
  else if (store.hooks && typeof store.hooks.afterStateChange === 'function') store.hooks.afterStateChange();
  if (selId && typeof c.setSelected === 'function') c.setSelected(selId);
  if (typeof c.frameElements === 'function') c.frameElements(built.elements.map((e) => e.id));
  if (typeof c.afterBuild === 'function') c.afterBuild({ gid, elements: built.elements, panels: built.panels });
  return { gid, elements: built.elements, panels: built.panels, doors: built.doors, drawers: built.drawers, layout: lay, summary: built.summary, spawnX, spawnZ, replaced: !!oldGid };
}

export function closetPreview(input) {
  const built = buildCloset(input);
  const s = built.summary;
  const kindsTxt = s.kinds.map((k) => tr(k === 'long' ? 'closet.kind.long' : (k === 'double' ? 'closet.kind.double' : (k === 'shelves' ? 'closet.kind.shelves' : 'closet.kind.drawers')))).join(' · ');
  const main = tr('closet.prevMain')
    .replace('{w}', String(s.width)).replace('{h}', String(s.height)).replace('{d}', String(s.depth))
    .replace('{n}', String(s.sections)).replace('{sec}', String(store.round(s.sectionWidth, 1)))
    .replace('{kinds}', kindsTxt).replace('{doors}', String(s.doors)).replace('{drawers}', String(s.drawers));
  const parts = tr('closet.prevParts')
    .replace('{panels}', String(built.elements.filter((e) => ['panel', 'door', 'drawer'].indexOf(e.type) >= 0).length))
    .replace('{rods}', String(s.rods)).replace('{shelves}', String(s.shelves))
    .replace('{plinth}', s.plinth > 0 ? (s.plinth + ' mm') : '—');
  let partsTxt = parts;
  if (s.sectionWidths && s.sectionWidths.length) partsTxt += ' · ' + tr('closet.prevWidths').replace('{widths}', s.sectionWidths.map((w) => store.round(w, 1)).join(' / '));
  if (s.cargo) partsTxt += ' · ' + tr('closet.prevCargo').replace('{n}', String(s.cargo));
  let slideTxt = '';
  if (s.sliding) slideTxt = tr('closet.prevSliding').replace('{leaves}', String(s.sliding.leaves)).replace('{w}', String(s.sliding.doorW)).replace('{h}', String(s.sliding.doorH)).replace('{ov}', String(s.sliding.overlap)).replace('{top}', String(s.sliding.topClear)).replace('{bottom}', String(s.sliding.bottomClear));
  const warn = s.warnings && s.warnings.length ? tr(s.warnings[0].code === 'sectionWidthExtreme' ? 'closet.warn.sectionWidths' : 'closet.warn.shallow') : '';
  return { main, parts: partsTxt, sliding: slideTxt, warning: warn, summary: s };
}

function numVal(id, def) {
  const el = document.getElementById ? document.getElementById(id) : null;
  return el && el.value !== '' ? el.value : def;
}

// S652: alias szablonu „szafa przesuwna” — ten sam kreator szafy z presetem doorMode sliding (różnica tylko drzwiami).
export const SLIDING_PRESET = Object.freeze({ doorMode: 'sliding', slideLeaves: 2, width: 2000, height: 2200, depth: 620 });

export function openClosetDialog(ctx, preset, editGidOverride) {
  const c = ctx || {};
  const $ = store.$;
  const ov = $('overlay-closet');
  const ids = ['cl-w', 'cl-h', 'cl-d', 'cl-plinth', 'cl-drawers', 'cl-doors', 'cl-hang'];
  if (!ov || ids.some((id) => !$(id))) { addCloset(Object.assign({}, CLOSET_DEFAULTS, preset || {}), c); return null; }
  const d = CLOSET_DEFAULTS;
  // S652: preset (np. „szafa przesuwna”) otwiera nową szafę z ustawionym doorMode — nie edytuje zaznaczonej
  const forcedNew = !!(preset && typeof preset === 'object' && Object.keys(preset).length);
  const editGid = forcedNew ? null : (editGidOverride && store.getGroup && store.getGroup(editGidOverride) ? editGidOverride : findSelectedClosetGroup());
  const src = normalizeClosetInput((editGid ? closetInputFromGroup(editGid) : null) || Object.assign({}, d, forcedNew ? preset : null));
  $('cl-w').value = src.width; $('cl-h').value = src.height; $('cl-d').value = src.depth;
  $('cl-plinth').value = src.plinth; $('cl-drawers').value = String(src.drawers); $('cl-doors').value = src.doors ? '1' : '0'; if ($('cl-hang')) $('cl-hang').value = src.hangMode;
  if ($('cl-door-mode')) $('cl-door-mode').value = src.doorMode || 'hinge';
  if ($('cl-slide-leaves')) $('cl-slide-leaves').value = String(src.slideLeaves || 2);
  if ($('cl-cargo')) $('cl-cargo').value = String(src.cargo != null ? src.cargo : d.cargo);
  if ($('cl-widths')) $('cl-widths').value = (src.sectionWidths && src.sectionWidths.length) ? src.sectionWidths.join(', ') : '';
  // S652: drzwi przesuwne zawsze mają skrzydła („Drzwi” ukryte), przy otwieranych ukryte są „Skrzydła przesuwne”.
  const read = () => {
    const dm = $('cl-door-mode') ? $('cl-door-mode').value : d.doorMode;
    return { width: $('cl-w').value, height: $('cl-h').value, depth: $('cl-d').value, plinth: $('cl-plinth').value, drawers: $('cl-drawers').value, doors: dm === 'sliding' ? '1' : $('cl-doors').value, hangMode: $('cl-hang') ? $('cl-hang').value : d.hangMode,
      doorMode: dm, slideLeaves: $('cl-slide-leaves') ? $('cl-slide-leaves').value : d.slideLeaves,
      cargo: $('cl-cargo') ? $('cl-cargo').value : d.cargo, sectionWidths: $('cl-widths') ? $('cl-widths').value : '' };
  };
  const syncDoorFields = () => {
    const sliding = ($('cl-door-mode') ? $('cl-door-mode').value : d.doorMode) === 'sliding';
    const df = $('cl-doors-field'); if (df) { if (df.classList) df.classList.toggle('hidden', sliding); if (df.style) df.style.display = sliding ? 'none' : ''; }
    const lf = $('cl-slide-leaves-field'); if (lf) { if (lf.classList) lf.classList.toggle('hidden', !sliding); if (lf.style) lf.style.display = sliding ? '' : 'none'; }
  };
  const prev = $('cl-preview');
  const drawPreview = () => {
    syncDoorFields();
    if (!prev) return;
    const pv = closetPreview(read());
    prev.innerHTML = (editGid ? '<div class="hint">' + store.escapeHtml(tr('closet.editing')) + '</div>' : '') + '<div>' + store.escapeHtml(pv.main) + '</div><div class="hint">' + store.escapeHtml(pv.parts) + '</div>' + (pv.sliding ? '<div class="hint">' + store.escapeHtml(pv.sliding) + '</div>' : '') + (pv.warning ? '<div class="hint" style="color:#e0a33b">' + store.escapeHtml(pv.warning) + '</div>' : '');
  };
  ['cl-door-mode', 'cl-slide-leaves', 'cl-cargo', 'cl-widths'].forEach((id) => { if ($(id)) { $(id).oninput = drawPreview; $(id).onchange = drawPreview; } });
  ids.forEach((id) => { $(id).oninput = drawPreview; $(id).onchange = drawPreview; });
  try { bindNumSheetFields(ov.querySelector ? (ov.querySelector('.dialog-body') || ov) : ov); } catch (e) {}
  drawPreview();
  ov.classList.remove('hidden');
  if ($('cl-w').focus) $('cl-w').focus();
  if ($('cl-w').select) $('cl-w').select();
  const doBuild = () => { const params = read(); ov.classList.add('hidden'); addCloset(params, Object.assign({}, c, editGid ? { replaceGid: editGid } : {})); };
  if ($('btn-cl-build')) $('btn-cl-build').onclick = doBuild;
  if ($('btn-cl-cancel')) $('btn-cl-cancel').onclick = () => ov.classList.add('hidden');
  ids.forEach((id) => { $(id).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); doBuild(); } }; });
  return ov;
}
