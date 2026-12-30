// wardrobe.js — dedykowany kreator szafy przesuwnej 2D (elewacja techniczna z wymiarami, skos prosty/lamany)
// oraz generowanie prawdziwej szafy przesuwnej (szablon szafa-przesuwna) do projektu 3D.
import * as store from './store.js';
import * as templates from './templates.js';
import * as i18n from './i18n.js';
import * as scene from './scene.js';
import { SLIDING_SYSTEMS, slidingSystemFor, slidingDims, DEFAULT_SLIDING_SYSTEM } from './sliding-systems.js';
import { createEditorShell } from './editor-shell.js';
import { createSvgExporter } from './svg-export.js';
import { clampNum, r1 as r2 } from './util.js';
import { fmt0 as fmt } from './format.js';
import { materialLabel } from './decor-catalog.js'; // S617: producent + kod w liście materiałów
import { reorderByDrop, dragExceeded, dropInsertIndex, dropSide } from './drag-reorder.js'; // S655: drag & drop na rysunku

const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
const T = (k) => i18n.t(k);
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const WALL_T = 20;
const THICK = 18;
const SEC_TYPES = ['hanging', 'shelves', 'mixed', 'drawers'];
const MODULE_TYPES = ['rail', 'shelf', 'drawer'];

function normModule(m, drawerN) {
  if (!m || typeof m !== 'object') return null;
  let type = String(m.type || '');
  if (type === 'rail' || type === 'hanging' || type === 'drazek') type = 'rail';
  else if (type === 'shelf' || type === 'shelves' || type === 'polka') type = 'shelf';
  else if (type === 'drawer' || type === 'drawers' || type === 'szuflady') type = 'drawer';
  else if (!type) type = Number(m.count) > 0 ? 'drawer' : 'shelf';
  else return null;
  const out = { id: m.id || store.newId('m'), type, height: Math.max(0, Number(m.height) || 0) };
  if (type === 'drawer') out.count = clampNum(m.count, drawerN || 3, 1, 8);
  return out;
}
function legacyModules(type, shelfN, drawerN) {
  const sn = clampNum(shelfN, 3, 1, 10), dn = clampNum(drawerN, 3, 1, 8);
  if (type === 'shelves') { const out = []; for (let i = 0; i < sn; i++) out.push({ id: store.newId('m'), type: 'shelf', height: 0 }); return out; }
  if (type === 'drawers') return [{ id: store.newId('m'), type: 'drawer', count: dn, height: 0 }];
  if (type === 'mixed') return [{ id: store.newId('m'), type: 'drawer', count: dn, height: 0 }, { id: store.newId('m'), type: 'shelf', height: 0 }, { id: store.newId('m'), type: 'rail', height: 0 }];
  return [{ id: store.newId('m'), type: 'rail', height: 0 }];
}
function modulesToLegacyType(mods) {
  const hasRail = (mods || []).some((m) => m.type === 'rail');
  const hasShelf = (mods || []).some((m) => m.type === 'shelf');
  const hasDrawer = (mods || []).some((m) => m.type === 'drawer');
  if (hasRail && hasDrawer) return 'mixed';
  if (hasDrawer && !hasRail) return 'drawers';
  if (hasShelf && !hasRail && !hasDrawer) return 'shelves';
  if (hasRail) return 'hanging';
  return 'hanging';
}
function sectionModulesForRun(run) {
  const shelfN = clampNum(run.interiorShelfCount, 3, 1, 10);
  const drawerN = clampNum(run.interiorDrawerCount, 3, 1, 8);
  const types = Array.isArray(run.sections) && run.sections.length ? run.sections : ['hanging'];
  const lists = Array.isArray(run.sectionModules) && run.sectionModules.length === types.length ? run.sectionModules : null;
  return types.map((t, i) => {
    if (lists && Array.isArray(lists[i])) return lists[i].map((m) => normModule(m, drawerN)).filter(Boolean);
    return legacyModules(t, shelfN, drawerN);
  });
}

const shell = createEditorShell({ T, esc, fmt, store });
const { tt, fieldRow, optionsHTML, removeGroupElements } = shell;
const wallGeom = shell.wallGeomFor(WALL_T);
// S694: mapowanie ścian dla zapisanych szaf bez znacznika ltr (stary kierunek lewej/prawej ściany).
function wallGeomLegacy(wall, RW, RD) {
  if (wall === 'left') return { ox: -RW / 2 + WALL_T, oz: -RD / 2 + WALL_T, ux: 0, uz: 1, nx: 1, nz: 0, ry: -90 };
  if (wall === 'right') return { ox: RW / 2 - WALL_T, oz: RD / 2 - WALL_T, ux: 0, uz: -1, nx: -1, nz: 0, ry: 90 };
  return wallGeom(wall, RW, RD);
}

function wallInnerLen(wall) {
  const room = store.room || {};
  const dim = (wall === 'left' || wall === 'right') ? (room.depth || 4000) : (room.width || 3000);
  return Math.max(600, Math.round(dim - 2 * WALL_T));
}

function defaultRun() {
  const mats = (store.state && store.state.materials) || [];
  const bodyMat = mats.find((m) => m.id === 'm-white18') || mats[0] || null;
  const frontMat = mats.find((m) => m.id === 'm-whitegloss18') || bodyMat;
  const roomH = Math.max(2000, Math.round(Number(store.room && store.room.height) || 2500));
  const high = Math.max(2200, Math.min(roomH, 2600)) - 12;
  const low = Math.max(1200, high - 700);
  return {
    width: 2400,
    depth: 600,
    height: Math.min(2400, Math.max(1800, roomH - 12)),
    doors: 3,
    slideSystem: DEFAULT_SLIDING_SYSTEM,
    bodyMaterial: bodyMat ? bodyMat.id : null,
    frontMaterial: frontMat ? frontMat.id : (bodyMat ? bodyMat.id : null),
    plinth: true,
    plinthHeight: 80,
    trackShelf: true,
    slope: { mode: 'none', low, high, side: 'left', angle: 40, slopeRun: 0 },
    cutDoor: 'low',
    sections: ['hanging', 'shelves', 'hanging'],
    interiorShelfCount: 3,
    interiorDrawerCount: 3,
    wall: 'back',
    wallOrder: 'ltr',
    offset: 0,
    wallLength: wallInnerLen('back')
  };
}

export function ensureWardrobeRun() {
  const s = store.state;
  if (!s) return null;
  const def = defaultRun();
  let run = s.wardrobeRun;
  if (!run || typeof run !== 'object') { run = def; s.wardrobeRun = run; }
  if (!Number.isFinite(Number(run.width))) run.width = def.width;
  run.width = clampNum(run.width, def.width, 600, 8000);
  run.depth = clampNum(run.depth, def.depth, 350, 1200);
  run.height = clampNum(run.height, def.height, 800, 4500);
  run.doors = [2, 3, 4].indexOf(Number(run.doors)) >= 0 ? Number(run.doors) : 3;
  if (!run.slideSystem || !SLIDING_SYSTEMS.some((x) => x.id === run.slideSystem)) run.slideSystem = def.slideSystem;
  if (!run.slope || typeof run.slope !== 'object') run.slope = Object.assign({}, def.slope);
  const sl = run.slope;
  if (['none', 'simple', 'broken'].indexOf(sl.mode) < 0) sl.mode = 'none';
  sl.low = clampNum(sl.low, def.slope.low, 300, 4490);
  sl.high = clampNum(sl.high, Math.max(sl.low + 10, def.slope.high), 310, 4500);
  if (sl.high < sl.low + 10) sl.high = Math.min(4500, sl.low + 10);
  if (sl.side !== 'right') sl.side = 'left';
  sl.angle = clampNum(sl.angle, 40, 5, 85);
  sl.slopeRun = Math.max(0, Number(sl.slopeRun) || 0);
  sl.slopeStart = Math.max(0, Number(sl.slopeStart) || 0);
  if (run.cutDoor !== 'low') run.cutDoor = 'none';
  run.plinth = run.plinth !== false;
  run.plinthHeight = clampNum(run.plinthHeight, 80, 40, 120);
  run.trackShelf = run.trackShelf !== false;
  if (!Array.isArray(run.sections) || !run.sections.length) run.sections = def.sections.slice();
  run.sections = run.sections.slice(0, 6).map((x) => (SEC_TYPES.indexOf(x) >= 0 ? x : 'hanging'));
  if (!run.sections.length) run.sections = ['hanging'];
  run.interiorShelfCount = clampNum(run.interiorShelfCount, 3, 1, 10);
  run.interiorDrawerCount = clampNum(run.interiorDrawerCount, 3, 1, 8);
  // migracja starego interior (typy sekcji) na uporządkowane listy modułów (od dołu do góry)
  if (!Array.isArray(run.sectionModules) || run.sectionModules.length !== run.sections.length) {
    run.sectionModules = run.sections.map((t) => legacyModules(t, run.interiorShelfCount, run.interiorDrawerCount));
  }
  run.sectionModules = run.sectionModules.slice(0, run.sections.length).map((list, i) => {
    if (!Array.isArray(list)) return legacyModules(run.sections[i], run.interiorShelfCount, run.interiorDrawerCount);
    return list.map((m) => normModule(m, run.interiorDrawerCount)).filter(Boolean);
  });
  run.sections = run.sectionModules.map((list) => modulesToLegacyType(list));
  if (['back', 'front', 'left', 'right'].indexOf(run.wall) < 0) run.wall = 'back';
  if (run.wallOrder !== 'ltr' && run.wallOrder !== 'legacy') run.wallOrder = 'legacy'; // S694: zapisane szafy bez znacznika = stary układ
  if (!(Number(run.wallLength) > 0)) run.wallLength = wallInnerLen(run.wall);
  if (!Number.isFinite(Number(run.offset))) run.offset = 0;
  const mats = s.materials || [];
  if (!mats.some((m) => m.id === run.bodyMaterial)) run.bodyMaterial = def.bodyMaterial;
  if (!mats.some((m) => m.id === run.frontMaterial)) run.frontMaterial = run.bodyMaterial;
  return run;
}

export function getWardrobeRun() { return ensureWardrobeRun(); }

// Układ szafy: geometria skosu (prosty / lamany), skrzydła (wg systemu), sekcje wnętrza, półka pod stelaż.
export function computeLayout(runArg) {
  const run = runArg || ensureWardrobeRun();
  if (!run) return null;
  const roomH = Math.max(1800, Math.round(Number(store.room && store.room.height) || 2500));
  const W = clampNum(run.width, 2400, 600, 8000);
  const D = clampNum(run.depth, 600, 350, 1200);
  const t = THICK;
  const slIn = run.slope || {};
  const modeIn = ['simple', 'broken'].indexOf(slIn.mode) >= 0 ? slIn.mode : 'none';
  const skos = modeIn !== 'none';
  const lowRaw = clampNum(slIn.low, 1800, 300, 4490);
  const highRaw = clampNum(slIn.high, Math.max(lowRaw + 10, 2400), 310, 4500);
  const low = Math.min(lowRaw, 4490);
  const H = skos ? Math.max(low + 10, highRaw) : clampNum(run.height, 2400, 800, 4500);
  const drop = skos ? H - low : 0;
  const lowLeft = !(slIn.side === 'right');
  const angleParam = clampNum(slIn.angle, 40, 5, 85);
  const mode = modeIn;
  const slStartRaw = Math.max(0, Number(slIn.slopeStart) || 0);
  let slopeRun = 0;
  if (skos) {
    const exRun = Number(slIn.slopeRun) > 0 ? Number(slIn.slopeRun) : 0;
    if (mode === 'broken') {
      const auto = drop > 0 ? drop / Math.tan(angleParam * Math.PI / 180) : 0;
      slopeRun = exRun > 0 ? exRun : auto;
    } else {
      slopeRun = exRun > 0 ? exRun : W; // 0 = całość szerokości
    }
    slopeRun = Math.max(40, Math.min(W, slopeRun));
    if (slopeRun >= W - 0.5) slopeRun = W;
  }
  // slopeStart: odsunięcie odcinka skosu od niskiej strony (0 = skos zaczyna się na krawędzi)
  const slopeOff = (!skos || slopeRun >= W - 0.5) ? 0 : Math.max(0, Math.min(W - slopeRun, slStartRaw));
  const segA = skos ? (lowLeft ? slopeOff : W - slopeOff - slopeRun) : 0;
  const segB = skos ? segA + slopeRun : W;
  const ceilAt = (x) => {
    if (!skos) return H;
    if (x >= segA - 1e-6 && x <= segB + 1e-6) {
      const u = (x - segA) / Math.max(1e-6, slopeRun);
      return lowLeft ? low + u * drop : low + (1 - u) * drop;
    }
    return H;
  };
  // Profil sufitu (płaskie + skos) w zakresie xa..xb — z uwzględnieniem skoku przy częściowym skosie.
  const topProfile = (xa, xb) => {
    const pts = [];
    const add = (x, y) => { const pr = pts[pts.length - 1]; if (pr && Math.abs(pr[0] - x) < 0.01 && Math.abs(pr[1] - y) < 0.01) return; pts.push([x, y]); };
    if (!skos) { add(xa, H); add(xb, H); return pts; }
    const regs = [];
    if (segA > 0.5) regs.push({ a: 0, b: segA, flat: true });
    regs.push({ a: segA, b: segB, flat: false });
    if (segB < W - 0.5) regs.push({ a: segB, b: W, flat: true });
    regs.forEach((r) => {
      const a = Math.max(xa, r.a), b = Math.min(xb, r.b);
      if (b - a <= 0.01) return;
      if (r.flat) { add(a, H); add(b, H); } else { add(a, ceilAt(a)); add(b, ceilAt(b)); }
    });
    return pts;
  };
  const actualAngle = skos && slopeRun > 0 ? Math.atan2(drop, slopeRun) * 180 / Math.PI : 0;
  const slopeStart = segA;
  const slopeEnd = segB;
  const xBreak = skos && slopeRun < W - 0.5 ? (lowLeft ? segB : segA) : null;

  const plinthOn = run.plinth !== false;
  const plinthH = plinthOn ? clampNum(run.plinthHeight, 80, 40, 120) : 0;
  const sys = slidingSystemFor(run.slideSystem);
  const doorsWanted = clampNum(run.doors, 3, 2, 4);
  const cutOn = skos && run.cutDoor === 'low';
  const topClear = sys.topClear || 40;
  const bottomClear = sys.bottomClear || 20;
  const doorHFor = !skos ? (plinthOn ? Math.max(150, H - plinthH) : H)
    : (cutOn ? Math.max(150, H - plinthH) : Math.max(150, low - plinthH));
  const sdim = slidingDims({ width: W, height: doorHFor, depth: D, thickness: t, doors: doorsWanted, system: run.slideSystem });
  const leafCount = sdim.leafCount;
  const doorW = sdim.doorW;
  const doorH = sdim.doorH;
  const overlap = sdim.overlap;
  const innerW = W - 2 * t;
  const yDoorBot = plinthH + bottomClear;
  const yDoorTopRect = yDoorBot + doorH;
  const topRef = skos && !cutOn ? low : H;

  const doors = [];
  for (let i = 0; i < leafCount; i++) {
    const x0 = t + i * (doorW - overlap);
    const x1 = x0 + doorW;
    const xs = [x0];
    if (skos) {
      [segA, segB].forEach((bx) => { if (bx > x0 + 0.5 && bx < x1 - 0.5 && xs.every((v) => Math.abs(v - bx) > 0.5)) xs.push(bx); });
      xs.sort((a, b) => a - b);
    }
    xs.push(x1);
    const pts = [[x0, yDoorBot], [x1, yDoorBot]];
    let cut = false;
    if (cutOn) {
      const tp = topProfile(x0, x1);
      const top = tp.map((pt) => Math.max(yDoorBot + 20, Math.min(yDoorTopRect, pt[1] - topClear)));
      if (top.some((y) => y < yDoorTopRect - 0.5)) cut = true;
      for (let k = tp.length - 1; k >= 0; k--) pts.push([tp[k][0], top[k]]);
    } else {
      pts.push([x1, yDoorTopRect], [x0, yDoorTopRect]);
    }
    doors.push({ i, x0, x1, yBot: yDoorBot, yTopRect: yDoorTopRect, xs, pts, cut, width: doorW, height: doorH });
  }

  const moduleSets = sectionModulesForRun(run);
  const secTypes = moduleSets.map((list) => modulesToLegacyType(list));
  const n = moduleSets.length;
  const yBotInt = t;
  const yTopInt = (skos ? low : H) - t;
  const innerH2 = Math.max(50, yTopInt - yBotInt);
  const secW = (innerW - (n - 1) * t) / n;
  const sections = [];
  for (let i = 0; i < n; i++) {
    const x0 = t + i * (secW + t);
    const x1 = x0 + secW;
    const cx = (x0 + x1) / 2;
    const mods = moduleSets[i];
    const type = secTypes[i];
    const ml = templates.layoutInteriorModules(mods, yBotInt, yTopInt, t);
    const sec = { i, x0, x1, w: secW, cx, type, modules: mods, modItems: ml.items || [], rails: ml.railYs.slice(), railY: null, railW: 0, hangers: 0, shelves: ml.shelfYs.concat(ml.topShelves || []), drawers: [], shelfBar: null }; // S655: modItems = mapa modułów (data-mid w SVG)
    if (sec.rails.length) {
      sec.railY = sec.rails[sec.rails.length - 1];
      sec.railW = Math.max(100, secW - 30);
      sec.hangers = Math.max(1, Math.min(10, Math.round(sec.railW / 150)));
    }
    const dw = secW - 4;
    sec.drawers = ml.drawers.map((dr) => ({ x0: cx - dw / 2, x1: cx + dw / 2, y0: dr.y0, y1: dr.y1, dh: dr.dh }));
    sections.push(sec);
  }

  const tracks = [];
  if (run.trackShelf !== false) {
    if (!skos) {
      tracks.push({ x0: t, x1: W - t, y0: H - 2 * t, y1: H - t });
    } else if (cutOn) {
      const flats = [];
      if (segA > 0.5) flats.push([0, segA]);
      if (segB < W - 0.5) flats.push([segB, W]);
      flats.forEach(([fa, fb]) => {
        const a = Math.max(t, fa), b = Math.min(W - t, fb);
        if (b - a > 80) tracks.push({ x0: a, x1: b, y0: H - 2 * t, y1: H - t });
      });
    } else {
      const yc = low - topClear + t / 2;
      tracks.push({ x0: t, x1: W - t, y0: yc - t / 2, y1: yc + t / 2 });
    }
  }
  const track = tracks.length ? tracks.slice().sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[0] : null;

  const wallLen = Math.max(0, Number(run.wallLength) || 0);
  const overLimit = wallLen > 0 && W > wallLen + 0.5;
  const leafOver = doorW > 1200.5;
  const doorsForced = leafCount > doorsWanted;
  const noFlat = skos && slopeRun >= W - 0.5;
  const lowTight = skos && low < 1200;

  return {
    run, roomH, W, D, H, t, mode, skos, low, high: H, drop, lowLeft, angle: angleParam, actualAngle,
    slopeRun, slopeStart, slopeEnd, slopeOffset: slopeOff, xBreak, ceilAt, topProfile,
    plinthOn, plinthH, sys, doorsWanted, leafCount, doorW, doorH, overlap, doorHFor, topClear, bottomClear,
    cutOn, doors, yDoorBot, yDoorTopRect, topRef,
    sections, secW, yTopInt, yBotInt, innerH2, track, trackOn: tracks.length > 0, tracks,
    wall: run.wall, offset: Number(run.offset) || 0, wallLength: wallLen,
    overLimit, leafOver, doorsForced, noFlat, lowTight,
    bodyMaterial: run.bodyMaterial, frontMaterial: run.frontMaterial
  };
}

// ═══════════════════════ Rysunek elewacji 2D (SVG, mm) ═══════════════════════

export function buildElevationSVG(layArg) {
  const lay = layArg || computeLayout(ensureWardrobeRun());
  if (!lay) return '';
  const W = lay.W, H = lay.H, t = lay.t;
  const L = 820, R = 480, TOP = 780, BOT = 340;
  const vbW = L + W + R;
  const vbH = TOP + H + BOT;
  const X = (x) => L + x;
  const Y = (y) => TOP + (H - y);
  const P = [];
  const push = (s) => { if (s) P.push(s); };

  const line = (x1, y1, x2, y2, stroke, w, dash) =>
    '<line x1="' + r2(x1) + '" y1="' + r2(y1) + '" x2="' + r2(x2) + '" y2="' + r2(y2) + '" stroke="' + stroke + '" stroke-width="' + (w || 1.4) + '"' +
    (dash ? ' stroke-dasharray="' + dash + '"' : '') + ' vector-effect="non-scaling-stroke" stroke-linecap="round"/>';
  const mline = (xa, ya, xb, yb, stroke, w, dash) => line(X(xa), Y(ya), X(xb), Y(yb), stroke, w, dash);
  const poly = (pts, o) => {
    o = o || {};
    return '<polygon points="' + pts.map((p) => r2(X(p[0])) + ',' + r2(Y(p[1]))).join(' ') + '" fill="' + (o.fill || 'none') + '" stroke="' + (o.stroke || 'none') + '" stroke-width="' + (o.sw || 1.5) + '" vector-effect="non-scaling-stroke"' + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + '/>';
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
  const tick = (x, y, col) => line(x - 12, y + 14, x + 12, y - 14, col || '#1d4ed8', 1.8);
  const slash = (x, y, w) => '<rect x="' + r2(x) + '" y="' + r2(y) + '" width="' + r2(w) + '" height="1.2" fill="#ffffff" opacity="0"/>';

  push('<rect x="0" y="0" width="' + r2(vbW) + '" height="' + r2(vbH) + '" fill="#ffffff"/>');

  const ceilPts = lay.topProfile ? lay.topProfile(0, W) : [[0, lay.ceilAt(0)], [W, lay.ceilAt(W)]];

  // obszar ściany / sufitu
  const wallPts = [[0, 0], [W, 0]].concat(ceilPts.slice().reverse());
  push(poly(wallPts, { fill: '#f5f6f8', stroke: '#d1d5db', sw: 1.1 }));

  // przekroczenie limitu ściany
  if (lay.overLimit) {
    push(mrect(lay.wallLength, W, 0, H, { fill: '#fee2e2', stroke: 'none', opacity: 0.7 }));
    push(mline(lay.wallLength, 0, lay.wallLength, lay.ceilAt(lay.wallLength), '#b91c1c', 1.6, '16 10'));
    push(txt(X(lay.wallLength) - 14, Y(lay.ceilAt(Math.min(W, lay.wallLength))) - 26, T('wd.wallLen') + ' ' + fmt(lay.wallLength), 38, { anchor: 'end', fill: '#b91c1c', weight: 600 }));
  }

  // linia sufitu / skosu
  if (lay.skos) {
    const ceilLinePts = ceilPts.map((p) => r2(X(p[0])) + ',' + r2(Y(p[1]))).join(' ');
    push('<g class="wd-slope" data-mode="' + esc(lay.mode) + '" data-low="' + fmt(lay.low) + '" data-high="' + fmt(lay.H) + '" data-side="' + (lay.lowLeft ? 'left' : 'right') + '" data-run="' + fmt(lay.slopeRun) + '" data-start="' + fmt(lay.slopeOffset || 0) + '" data-angle="' + fmt(lay.actualAngle) + '">' +
      '<polyline points="' + ceilLinePts + '" fill="none" stroke="#111827" stroke-width="2.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>' + '</g>');
  } else {
    push(mline(0, H, W, H, '#111827', 2.4));
  }
  push(mline(0, 0, W, 0, '#111827', 2.8));
  push(mline(0, 0, 0, lay.ceilAt(0), '#9ca3af', 1.2));
  push(mline(W, 0, W, lay.ceilAt(W), '#9ca3af', 1.2));

  // linie pomocnicze skosu
  if (lay.skos) {
    if (Math.abs(lay.low - H) > 1) push(mline(0, lay.low, W, lay.low, '#d1d5db', 1, '18 14'));
    if (lay.slopeRun < W - 0.5) {
      const brk = [lay.slopeStart, lay.slopeEnd].filter((x) => x > 0.5 && x < W - 0.5);
      brk.forEach((xs) => push(mline(xs, 0, xs, H, '#f59e0b', 1.4, '22 14')));
      if (lay.xBreak != null) push(txt(X(lay.xBreak) + 12, Y(0) - 22, T('wd.draw.slopeEnd') + ' ' + fmt(lay.xBreak), 34, { fill: '#b45309', weight: 600 }));
    }
  }

  // ── korpus ──
  push(mrect(t, W - t, 0, t, { fill: '#eef0f3', stroke: '#6b7280', sw: 1.1 }));
  if (lay.plinthH > 0) push(mrect(t, W - t, 0, lay.plinthH, { fill: '#4b5563', stroke: 'none', opacity: 0.92 }));

  // przegrody i wnętrze sekcji (S655: grupy .wd-section / .wd-mod z data-sec/data-mid — drag & drop na rysunku)
  for (let i = 0; i < lay.sections.length; i++) {
    const sec = lay.sections[i];
    if (i < lay.sections.length - 1) {
      push(mrect(sec.x1, sec.x1 + t, lay.yBotInt, lay.yTopInt, { fill: '#e5e7eb', stroke: '#6b7280', sw: 1.1 }));
    }
    const items = sec.modItems || [];
    const near = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.05;
    const midFor = (fn) => { const it = items.find(fn); return it && it.mod ? it.mod.id : ''; };
    const railMid = (y) => midFor((it) => it.type === 'rail' && near(it.railY, y));
    const shelfMid = (sy) => midFor((it) => (it.type === 'shelf' && near(it.shelfY, sy)) || (it.type === 'drawer' && it.topShelfY != null && near(it.topShelfY, sy)));
    const drawerMid = (dr) => midFor((it) => it.type === 'drawer' && Array.isArray(it.drawers) && it.drawers.some((r) => near(r.y0, dr.y0) && near(r.y1, dr.y1)));
    const modAttrs = (mid, tp) => (mid ? ' data-sec="' + sec.i + '" data-mid="' + esc(mid) + '" data-type="' + tp + '" data-wd-drag="1"' : '');
    const sp = [];
    const spPush = (x) => { if (x) sp.push(x); };
    spPush('<rect class="wd-sec-frame" x="' + r2(X(sec.x0)) + '" y="' + r2(Y(lay.yTopInt)) + '" width="' + r2(sec.x1 - sec.x0) + '" height="' + r2(lay.yTopInt - lay.yBotInt) + '" fill="none" stroke="none" vector-effect="non-scaling-stroke"/>');
    // drążki + wieszaki
    const rails = (sec.rails && sec.rails.length) ? sec.rails : (sec.railY != null ? [sec.railY] : []);
    for (let ri = 0; ri < rails.length; ri++) {
      const railY = rails[ri];
      const rx0 = sec.cx - sec.railW / 2, rx1 = sec.cx + sec.railW / 2;
      const rmid = railMid(railY);
      spPush('<g class="wd-rail wd-mod' + (rmid ? '' : ' wd-nodrag') + '" data-y="' + fmt(railY) + '"' + modAttrs(rmid, 'rail') + '>' + mrect(rx0, rx1, railY - 11, railY + 11, { fill: '#374151', stroke: 'none' }) + '</g>');
      const cnt = sec.hangers;
      const span = Math.max(10, sec.railW - 70);
      for (let k = 0; k < cnt; k++) {
        const hx = cnt === 1 ? sec.cx : (rx0 + 35 + (span * k) / (cnt - 1));
        const hy = railY - 11;
        spPush(line(X(hx), Y(hy), X(hx), Y(hy - 46), '#94a3b8', 1.2));
        spPush('<polyline points="' + r2(X(hx - 72)) + ',' + r2(Y(hy - 46 - 165)) + ' ' + r2(X(hx)) + ',' + r2(Y(hy - 46)) + ' ' + r2(X(hx + 72)) + ',' + r2(Y(hy - 46 - 165)) + ' ' + r2(X(hx - 72)) + ',' + r2(Y(hy - 46 - 165)) + '" fill="none" stroke="#94a3b8" stroke-width="1.1" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>');
      }
    }
    // półki
    for (let k = 0; k < sec.shelves.length; k++) {
      const sy = sec.shelves[k];
      const smid = shelfMid(sy);
      spPush('<g class="wd-shelf wd-mod' + (smid ? '' : ' wd-nodrag') + '" data-y="' + fmt(sy) + '"' + modAttrs(smid, 'shelf') + '>' + mrect(sec.x0 + 1, sec.x1 - 1, sy - t / 2, sy + t / 2, { fill: '#d1d5db', stroke: '#4b5563', sw: 1.1 }) + '</g>');
    }
    if (sec.shelfBar != null) {
      spPush(mrect(sec.x0 + 1, sec.x1 - 1, sec.shelfBar - t / 2, sec.shelfBar + t / 2, { fill: '#d1d5db', stroke: '#4b5563', sw: 1.1 }));
    }
    // szuflady
    for (let k = 0; k < sec.drawers.length; k++) {
      const dr = sec.drawers[k];
      const dmid = drawerMid(dr);
      spPush('<g class="wd-drawer wd-mod' + (dmid ? '' : ' wd-nodrag') + '" data-y0="' + fmt(dr.y0) + '" data-y1="' + fmt(dr.y1) + '"' + modAttrs(dmid, 'drawer') + '>' + mrect(dr.x0, dr.x1, dr.y0, dr.y1, { fill: '#ffffff', stroke: '#4b5563', sw: 1.4 }));
      const hw = Math.min(180, (dr.x1 - dr.x0) * 0.34);
      const hy = dr.y1 - 34;
      spPush(mrect(sec.cx - hw / 2, sec.cx + hw / 2, hy - 7, hy + 7, { fill: '#1f2937', stroke: 'none' }));
      spPush(line(X(dr.x0 + 12), Y(dr.y1 - 70), X(dr.x1 - 12), Y(dr.y1 - 70), '#cbd5e1', 0.9));
      spPush('</g>');
    }
    push('<g class="wd-section" data-sec="' + sec.i + '">' + sp.join('') + '</g>');
    // etykieta sekcji
    const lab = (sec.i + 1) + ' · ' + T('wd.sec.' + sec.type);
    const labW = Math.max(120, lab.length * 17 + 26);
    const labY = Y(lay.yBotInt + Math.max(120, lay.plinthH + 90));
    push('<rect x="' + r2(X(sec.cx) - labW / 2) + '" y="' + r2(labY - 24) + '" width="' + r2(labW) + '" height="44" rx="7" fill="#ffffff" opacity="0.82"/>');
    push(txt(X(sec.cx), labY + 13, lab, 34, { anchor: 'middle', fill: '#64748b', weight: 600 }));
  }

  // wierzch (pas pod linią sufitu/skosu)
  const topEdge = lay.topProfile ? lay.topProfile(t, W - t) : [[t, lay.ceilAt(t)], [W - t, lay.ceilAt(W - t)]];
  const topPts = topEdge.slice();
  for (let k = topEdge.length - 1; k >= 0; k--) topPts.push([topEdge[k][0], topEdge[k][1] - t]);
  push(poly(topPts, { fill: '#e5e7eb', stroke: '#374151', sw: 1.3 }));

  // boki
  push(mrect(0, t, 0, lay.ceilAt(0), { fill: '#e5e7eb', stroke: '#111827', sw: 1.8 }));
  push(mrect(W - t, W, 0, lay.ceilAt(W), { fill: '#e5e7eb', stroke: '#111827', sw: 1.8 }));

  // półka pod stelaż (dla częściowego skosu może być w kilku odcinkach pod płaskim sufitem)
  const tracks = (lay.tracks && lay.tracks.length) ? lay.tracks : (lay.track ? [lay.track] : []);
  tracks.forEach((tr) => {
    push('<g class="wd-track">' + mrect(tr.x0, tr.x1, tr.y0, tr.y1, { fill: '#cbd5e1', stroke: '#475569', sw: 1.3 }) +
      txt(X((tr.x0 + tr.x1) / 2), Y(tr.y0) + 40, T('wd.draw.track'), 29, { anchor: 'middle', fill: '#475569' }) + '</g>');
  });

  // ── skrzydła przesuwne ──
  for (let i = 0; i < lay.doors.length; i++) {
    const d = lay.doors[i];
    const ptsStr = d.pts.map((p) => r2(X(p[0])) + ',' + r2(Y(p[1]))).join(' ');
    const fill = d.cut ? 'rgba(251,191,36,0.34)' : 'rgba(96,165,250,0.24)';
    const stroke = d.cut ? '#92400e' : '#1f2937';
    let topMin = Infinity;
    for (let k = 2; k < d.pts.length; k++) topMin = Math.min(topMin, d.pts[k][1]);
    const g = [];
    g.push('<g class="wd-door" data-leaf="' + (i + 1) + '" data-w="' + fmt(d.width) + '" data-cut="' + (d.cut ? '1' : '0') + '" data-x0="' + fmt(d.x0) + '" data-x1="' + fmt(d.x1) + '">');
    g.push('<title>' + esc(T('wd.dim.door') + ' ' + (i + 1) + ': ' + fmt(d.width) + ' × ' + fmt(d.height) + ' mm' + (d.cut ? ' (' + T('wd.draw.cut') + ')' : '')) + '</title>');
    g.push('<polygon points="' + ptsStr + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2.4" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>');
    // uchwyt
    const hx = i % 2 === 0 ? d.x1 - 58 : d.x0 + 58;
    const yMid = (d.yBot + topMin) / 2;
    const hh = Math.min(180, Math.max(60, (topMin - d.yBot) * 0.16));
    g.push(mrect(hx - 9, hx + 9, yMid - hh / 2, yMid + hh / 2, { fill: '#111827', stroke: 'none', rx: 8 }));
    // oznaczenie skrzydła
    const cxS = X((d.x0 + d.x1) / 2);
    const cyS = Y(yMid) + 14;
    g.push(txt(cxS, cyS, 'S' + (i + 1), 48, { anchor: 'middle', fill: '#1e3a8a', weight: 700, opacity: 0.82 }));
    if (d.cut) g.push(txt(cxS, cyS + 44, T('wd.draw.cut'), 30, { anchor: 'middle', fill: '#92400e', weight: 700 }));
    g.push('</g>');
    push(g.join(''));
  }

  // wypełnienie nad skrzydłami (skos bez skrzydła ściętego)
  if (lay.skos && !lay.cutOn) {
    const bottomY = lay.low - lay.topClear;
    const fxs = [0, ...(lay.mode === 'broken' && lay.slopeRun < W - 0.5 ? [lay.lowLeft ? lay.slopeRun : W - lay.slopeRun] : []), W];
    const fPts = [[0, bottomY], [W, bottomY]];
    for (let k = fxs.length - 1; k >= 0; k--) fPts.push([fxs[k], lay.ceilAt(fxs[k])]);
    push('<g class="wd-slope-fill">' + poly(fPts, { fill: 'rgba(203,213,225,0.5)', stroke: '#64748b', sw: 1.3 }) + '</g>');
  }

  // ── wymiary górne: łańcuch skrzydeł + szerokość całkowita ──
  const dimCol = '#2563eb';
  const yLeaf = TOP - 130;
  for (let i = 0; i < lay.doors.length; i++) {
    const d = lay.doors[i];
    const xa = X(d.x0), xb = X(d.x1);
    push(line(xa, yLeaf, xb, yLeaf, dimCol, 1.5));
    push(line(xa, yLeaf - 24, xa, yLeaf + 24, '#1d4ed8', 1.7));
    push(line(xb, yLeaf - 24, xb, yLeaf + 24, '#1d4ed8', 1.7));
    push(txt((xa + xb) / 2, yLeaf - 18, fmt(d.width), 46, { anchor: 'middle', fill: '#1d4ed8', weight: 700 }));
  }
  push(txt(20, yLeaf + 16, T('wd.dim.leaves') + ' ' + lay.leafCount + ' × ' + fmt(lay.doorW) + ' mm · ' + T('wd.dim.overlap') + ' ' + fmt(lay.overlap) + ' mm', 38, { fill: '#1d4ed8', weight: 600 }));

  const yTotal = TOP - 285;
  push(line(X(0), yTotal, X(W), yTotal, dimCol, 1.7));
  push(line(X(0), yTotal - 28, X(0), yTotal + 28, '#1d4ed8', 1.9));
  push(line(X(W), yTotal - 28, X(W), yTotal + 28, '#1d4ed8', 1.9));
  push(txt(X(W / 2), yTotal - 20, T('wd.dim.total') + ': ' + fmt(W) + ' mm', 54, { anchor: 'middle', fill: '#111827', weight: 700 }));

  // ── wymiary pionowe (łańcuch po lewej) ──
  const xLine1 = X(0) - 150;
  const xLine2 = X(0) - 340;
  const bands1 = [];
  if (lay.plinthH > 0) bands1.push({ y0: 0, y1: lay.plinthH, text: T('wd.dim.plinth') + ' ' + fmt(lay.plinthH) });
  if (lay.bottomClear > 0) bands1.push({ y0: lay.plinthH, y1: lay.yDoorBot, text: '' });
  bands1.push({ y0: lay.yDoorBot, y1: lay.yDoorTopRect, text: T('wd.dim.door') + ' ' + fmt(lay.doorH) });
  bands1.push({ y0: lay.yDoorTopRect, y1: lay.topRef, text: T('wd.dim.gap') + ' ' + fmt(Math.max(0, lay.topRef - lay.yDoorTopRect)) });
  const bands2 = [];
  if (lay.skos) {
    bands2.push({ y0: 0, y1: lay.low, text: T('wd.dim.lowHeight') + ' ' + fmt(lay.low) });
    bands2.push({ y0: lay.low, y1: H, text: T('wd.dim.slope') + ' ' + fmt(lay.drop) });
  }
  const dimLabels = [];
  const drawChain = (xLine, bands) => {
    const ys = [];
    bands.forEach((b) => { ys.push(b.y0, b.y1); });
    const ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys);
    push(line(xLine, Y(ymin), xLine, Y(ymax), dimCol, 1.6));
    const bounds = new Set();
    bands.forEach((b) => { bounds.add(Math.round(b.y0)); bounds.add(Math.round(b.y1)); });
    bounds.forEach((yy) => { tick(xLine, Y(yy), '#1d4ed8'); });
    bands.forEach((b) => { if (b.text) dimLabels.push({ text: b.text, targetY: (Y(b.y0) + Y(b.y1)) / 2, xLine }); });
  };
  drawChain(xLine1, bands1);
  if (bands2.length) drawChain(xLine2, bands2);

  // prawa strona: wysokość całkowita (wysoka)
  const xLineR = X(W) + 130;
  if (lay.skos) {
    push(line(xLineR, Y(0), xLineR, Y(H), dimCol, 1.6));
    tick(xLineR, Y(0), '#1d4ed8'); tick(xLineR, Y(H), '#1d4ed8');
    push(txt(xLineR + 22, (Y(0) + Y(H)) / 2 + 15, T('wd.dim.highHeight') + ' ' + fmt(H), 44, { fill: '#1f2937', weight: 600 }));
  }

  dimLabels.sort((a, b) => a.targetY - b.targetY);
  const minGap = 76;
  let prev = -1e9;
  dimLabels.forEach((l) => { l.y = Math.max(l.targetY, prev + minGap); prev = l.y; });
  const maxAllowed = Y(0) + 40;
  for (let i = dimLabels.length - 1; i >= 0; i--) {
    const lim = i === dimLabels.length - 1 ? maxAllowed : dimLabels[i + 1].y - minGap;
    if (dimLabels[i].y > lim) dimLabels[i].y = lim;
  }
  dimLabels.forEach((l) => {
    push(line(l.xLine - 8, l.targetY, 430, l.y, '#93c5fd', 1.1));
    push('<circle cx="' + r2(l.xLine) + '" cy="' + r2(l.targetY) + '" r="5" fill="#2563eb"/>');
    push(txt(18, l.y + 15, l.text, 44, { fill: '#1f2937', weight: 600 }));
  });

  // etykieta skosu przy linii
  if (lay.skos) {
    const xa = X(lay.lowLeft ? lay.slopeStart : lay.slopeEnd), xb = X(lay.lowLeft ? lay.slopeEnd : lay.slopeStart);
    const ya = Y(lay.low), yb = Y(H);
    const mx = (xa + xb) / 2;
    const my = (ya + yb) / 2 - 58;
    const deg = Math.atan2(yb - ya, xb - xa) * 180 / Math.PI;
    push(txt(mx, my, T('wd.dim.slope') + ' ' + fmt(lay.actualAngle) + '° · ' + fmt(lay.slopeRun) + ' mm', 44, { anchor: 'middle', fill: '#b45309', weight: 700, rot: deg }));
  }

  // ── nagłówek rysunku ──
  push(txt(X(0), 92, T('wd.draw.title'), 74, { weight: 700, fill: '#111827' }));
  push(txt(X(W), 92, T('room.wall.' + lay.wall) + ' · ' + fmt(W) + ' × ' + fmt(lay.D) + ' × ' + fmt(H) + ' mm', 50, { anchor: 'end', fill: '#374151', weight: 600 }));
  push(txt(X(0), 160, T('wd.subtitle'), 40, { fill: '#6b7280' }));

  return '<svg xmlns="http://www.w3.org/2000/svg" id="wd-svg" viewBox="0 0 ' + r2(vbW) + ' ' + r2(vbH) + '" width="1800" height="' + Math.round(1800 * vbH / vbW) + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(T('wd.draw.title')) + '"' +
    ' data-w="' + fmt(W) + '" data-d="' + fmt(lay.D) + '" data-h="' + fmt(H) + '" data-low="' + fmt(lay.low) + '" data-high="' + fmt(lay.H) + '" data-mode="' + esc(lay.mode) + '" data-leaves="' + lay.leafCount + '" data-leaf-w="' + fmt(lay.doorW) + '" data-cut="' + (lay.cutOn ? '1' : '0') + '">' +
    '<style>.wd-door{pointer-events:none}.wd-mod{cursor:grab;touch-action:none}.wd-mod:active{cursor:grabbing}.wd-mod.wd-nodrag{cursor:default}.wd-dragging{opacity:.4}.wd-drop-before>rect,.wd-drop-before>polygon,.wd-drop-after>rect,.wd-drop-after>polygon,.wd-mod.wd-active>rect,.wd-mod.wd-active>polygon,.wd-mod.wd-hover>rect,.wd-mod.wd-hover>polygon{stroke:#2563eb !important;stroke-width:5px !important}.wd-drop-before>rect,.wd-drop-after>rect{stroke-dasharray:16 8}.wd-section.wd-drop-sec>.wd-sec-frame{stroke:#2563eb;stroke-width:6px;stroke-dasharray:18 10;fill:rgba(37,99,235,.06)}</style>' + P.join('') + '</svg>';
}

// ═══════════════════════ Eksport SVG / PNG ═══════════════════════

export function exportSVGString() { return buildElevationSVG(computeLayout(ensureWardrobeRun())); }

const exporter = createSvgExporter({ getSvg: () => exportSVGString(), name: () => store.state && store.state.name, suffix: '_szafa_przesuwna_elewacja', pngWidth: 2200, fallbackVbH: 1200 });
export const elevationPNGDataURL = exporter.elevationPNGDataURL;
export const downloadElevationSVG = exporter.downloadElevationSVG;
export const downloadElevationPNG = exporter.downloadElevationPNG;

// ═══════════════════════ Generowanie do projektu 3D ═══════════════════════

export function buildWardrobeParams(layArg) {
  const lay = layArg || computeLayout(ensureWardrobeRun());
  const run = lay.run;
  const tpl = templates.getTemplate('szafa-przesuwna');
  const matBody = lay.bodyMaterial || (store.state.materials[0] && store.state.materials[0].id) || null;
  const matFront = lay.frontMaterial || matBody;
  const params = Object.assign({}, tpl ? tpl.defaults : {}, {
    materialId: matBody,
    doorMaterialId: matFront,
    width: lay.W,
    height: lay.H,
    depth: lay.D,
    thickness: lay.t,
    doors: lay.doorsWanted,
    slideSystem: run.slideSystem,
    interior: lay.sections.map((s) => s.type),
    interiorModules: lay.sections.map((s) => (s.modules || []).map((m) => Object.assign({}, m))),
    hangers: Math.max(2, Math.min(12, Math.round((lay.W - 36) / 350))),
    interiorShelfCount: clampNum(run.interiorShelfCount, 3, 1, 10),
    interiorDrawerCount: clampNum(run.interiorDrawerCount, 3, 1, 8),
    shelfCount: 0,
    interiorDrawers: 0,
    drawerThickness: 18,
    builtIn: lay.plinthOn,
    plinthHeight: lay.plinthH,
    trackShelf: run.trackShelf !== false,
    slopedTop: lay.skos ? {
      low: lay.low,
      high: lay.H,
      side: lay.lowLeft ? 'left' : 'right',
      slopeRun: lay.slopeRun,
      start: lay.slopeOffset || 0,
      angle: lay.actualAngle,
      cutDoors: lay.cutOn ? 1 : 0,
      broken: lay.mode === 'broken',
      cutAll: lay.mode === 'simple' && lay.cutOn
    } : null,
    wall: run.wall,
    wallOrder: run.wallOrder,
    wallOffset: Number(run.offset) || 0,
    wallLength: Math.max(0, Number(run.wallLength) || 0)
  });
  return { params, lay };
}

function runFromGroupParams(p) {
  const def = defaultRun();
  const sl = p.slopedTop && Number(p.slopedTop.high) - Number(p.slopedTop.low) > 1 ? p.slopedTop : null;
  const drawerN = clampNum(p.interiorDrawerCount, def.interiorDrawerCount, 1, 8);
  const shelfN = clampNum(p.interiorShelfCount, def.interiorShelfCount, 1, 10);
  let mods = null;
  if (Array.isArray(p.interiorModules) && p.interiorModules.length) {
    mods = p.interiorModules.map((list) => (Array.isArray(list) ? list : []).map((m) => normModule(m, drawerN)).filter(Boolean));
  }
  if (!mods) {
    const types = Array.isArray(p.interior) && p.interior.length ? p.interior.map(String) : def.sections;
    mods = types.map((t) => legacyModules(SEC_TYPES.indexOf(t) >= 0 ? t : 'hanging', shelfN, drawerN));
  }
  const slBroken = sl ? (sl.broken === true || (sl.broken == null && Number(sl.cutDoors) > 0)) : false;
  const wall = ['back', 'front', 'left', 'right'].indexOf(p.wall) >= 0 ? p.wall : 'back';
  let angle = 40;
  if (sl) {
    if (Number(sl.angle) > 0) angle = clampNum(sl.angle, 40, 5, 85);
    else if (Number(sl.slopeRun) > 0 && Number(sl.high) - Number(sl.low) > 0) angle = clampNum(Math.atan2(Number(sl.high) - Number(sl.low), Number(sl.slopeRun)) * 180 / Math.PI, 40, 5, 85);
  }
  return Object.assign({}, def, {
    width: clampNum(p.width, def.width, 600, 8000),
    depth: clampNum(p.depth, def.depth, 350, 1200),
    height: clampNum(sl ? Math.max(Number(sl.low), Number(sl.high)) : p.height, def.height, 800, 4500),
    doors: [2, 3, 4].indexOf(Number(p.doors)) >= 0 ? Number(p.doors) : def.doors,
    slideSystem: p.slideSystem && SLIDING_SYSTEMS.some((x) => x.id === p.slideSystem) ? p.slideSystem : def.slideSystem,
    bodyMaterial: p.materialId || def.bodyMaterial,
    frontMaterial: p.doorMaterialId || p.materialId || def.frontMaterial,
    plinth: sl ? p.builtIn !== false : p.builtIn === true,
    plinthHeight: clampNum(p.plinthHeight, def.plinthHeight, 40, 120),
    trackShelf: p.trackShelf !== false,
    slope: sl ? {
      mode: slBroken ? 'broken' : 'simple',
      low: clampNum(sl.low, def.slope.low, 300, 4490),
      high: clampNum(sl.high, def.slope.high, 310, 4500),
      side: sl.side === 'right' ? 'right' : 'left',
      angle,
      slopeRun: Math.max(0, Number(sl.slopeRun) || 0),
      slopeStart: Math.max(0, Number(sl.start != null ? sl.start : sl.slopeStart) || 0)
    } : Object.assign({}, def.slope, { slopeStart: 0 }),
    cutDoor: sl && Number(sl.cutDoors) > 0 ? 'low' : 'none',
    sections: mods.map((m) => modulesToLegacyType(m)),
    sectionModules: mods,
    interiorShelfCount: shelfN,
    interiorDrawerCount: drawerN,
    wall,
    wallOrder: p.wallOrder === 'ltr' ? 'ltr' : 'legacy',
    offset: Math.max(0, Number(p.wallOffset) || 0),
    wallLength: Number(p.wallLength) > 0 ? Number(p.wallLength) : wallInnerLen(wall)
  });
}

export function insertWardrobeIntoProject(targetGroupId) {
  const run = ensureWardrobeRun();
  if (!run || !store.state) return { groups: 0, elements: 0 };
  const lay = computeLayout(run);
  store.pushUndo('Wstawienie szafy przesuwnej');
  const groupsBefore = store.state.groups || [];
  const targetIdx = targetGroupId ? groupsBefore.findIndex((g) => g.id === targetGroupId && g.assembly && g.assembly.kind === 'szafa-przesuwna') : -1;
  let targetGid = null;
  let insertIdx = -1;
  if (targetIdx >= 0) {
    targetGid = targetGroupId;
    insertIdx = targetIdx;
    removeGroupElements(new Set([targetGid]));
  } else {
    const oldGids = new Set(groupsBefore.filter((g) => g && g.wardrobeRun).map((g) => g.id));
    if (oldGids.size) removeGroupElements(oldGids);
  }
  const room = store.room || {};
  const RW = Number(room.width) || 3000;
  const RD = Number(room.depth) || 4000;
  const gw = run.wallOrder === 'ltr' ? wallGeom(run.wall, RW, RD) : wallGeomLegacy(run.wall, RW, RD);
  const off = Number(run.offset) || 0;
  const at = (s, depth) => ({
    x: gw.ox + gw.ux * (off + s) + gw.nx * (depth / 2),
    z: gw.oz + gw.uz * (off + s) + gw.nz * (depth / 2)
  });
  const built = buildWardrobeParams(lay);
  const params = built.params;
  const els = templates.generateFor('szafa-przesuwna', params);
  const gid = targetGid || store.newId('g');
  const axis = at(lay.W / 2, lay.D);
  templates.rotateElements(els, gw.ry);
  els.forEach((e) => {
    e.groupId = gid;
    e.transform = e.transform || { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
    e.transform.x = (e.transform.x || 0) + axis.x;
    e.transform.z = (e.transform.z || 0) + axis.z;
    e.transform.y = e.transform.y || 0;
  });
  store.state.elements = (store.state.elements || []).concat(els);
  const name = T('wd.groupName') + ' ' + fmt(lay.W) + ' mm';
  const grp = {
    id: gid,
    name,
    memberIds: els.map((e) => e.id),
    wardrobeRun: true,
    assembly: { kind: 'szafa-przesuwna', params, origin: { x: axis.x, y: 0, z: axis.z }, rotation: gw.ry }
  };
  if (targetGid) {
    const cur = store.state.groups || [];
    const pos = Math.max(0, Math.min(cur.length, insertIdx));
    cur.splice(pos, 0, grp);
    store.state.groups = cur;
  } else {
    store.state.groups.push(grp);
  }
  store.state.wardrobeRun = run;
  editingGroupId = null;
  store.setSelectedId(null);
  store.setMultiSelect([]);
  if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange();
  try { if (scene && scene.frameRoom) scene.frameRoom(); } catch (e) {}
  return { groups: 1, elements: els.length, width: lay.W, height: lay.H };
}

export function openWardrobeForGroup(groupId) {
  const grp = (store.state && store.state.groups || []).find((g) => g.id === groupId);
  if (!grp || !grp.assembly || grp.assembly.kind !== 'szafa-przesuwna') return false;
  store.state.wardrobeRun = runFromGroupParams(grp.assembly.params || {});
  ensureWardrobeRun();
  editingGroupId = groupId;
  const ov = $('overlay-wardrobe');
  if (!ov) return false;
  renderAll();
  ov.classList.remove('hidden');
  return true;
}

// ═══════════════════════ Interfejs edytora ═══════════════════════

let bound = false;
let editingGroupId = null;
let mobileTab = 'draw';

function selectField(label, id, list, selected, attrs) {
  return '<label class="kd-field"><span>' + esc(label) + '</span><select id="' + id + '"' + (attrs || '') + '>' + optionsHTML(list, selected) + '</select></label>';
}

function leftHTML(run, lay) {
  const mats = (store.state.materials || []).map((m) => ({ value: m.id, label: materialLabel(m) }));
  const sl = run.slope || {};
  let s = '<div class="kd-sec-title">' + esc(T('wd.dims')) + '</div><div class="kd-fields">';
  s += fieldRow(T('wd.width'), 'wd-width', lay.W, 600, 8000, 10, 'mm');
  s += fieldRow(T('wd.depth'), 'wd-depth', lay.D, 350, 1200, 10, 'mm');
  if (!lay.skos) s += fieldRow(T('wd.height'), 'wd-height', lay.H, 800, 4500, 10, 'mm');
  s += '</div>';

  s += '<details class="kd-adv"><summary>' + esc(T('kd.adv')) + ': ' + esc(T('wd.slope')) + '</summary>';
  s += '<div class="kd-sec-title">' + esc(T('wd.slope')) + '</div><div class="kd-fields">';
  s += selectField(T('wd.slopeMode'), 'wd-slope-mode', [
    { value: 'none', label: T('wd.slopeNone') },
    { value: 'simple', label: T('wd.slopeSimple') },
    { value: 'broken', label: T('wd.slopeBroken') }
  ], lay.mode);
  if (lay.skos) {
    s += '<div class="kd-fields kd-two">' + fieldRow(T('wd.slopeLow'), 'wd-slope-low', lay.low, 300, 4490, 10, 'mm') + fieldRow(T('wd.slopeHigh'), 'wd-slope-high', lay.H, 400, 4500, 10, 'mm') + '</div>';
    s += selectField(T('wd.slopeSide'), 'wd-slope-side', [{ value: 'left', label: T('wd.left') }, { value: 'right', label: T('wd.right') }], sl.side || 'left');
    s += '<div class="kd-fields kd-two">' + fieldRow(T('wd.slopeStart'), 'wd-slope-start', lay.slopeOffset || 0, 0, lay.W, 10, 'mm') + fieldRow(lay.mode === 'broken' ? T('wd.slopeRunBroken') : T('wd.slopeRun'), 'wd-slope-run', lay.slopeRun, 0, lay.W, 10, 'mm') + '</div>';
    s += '<div class="kd-note">' + esc(T('wd.slopeStartNote')) + '</div>';
    if (lay.mode === 'broken') {
      s += '<div class="kd-fields kd-two">' + fieldRow(T('wd.slopeAngle'), 'wd-slope-angle', lay.angle, 5, 85, 1, '°') + '</div>';
      s += '<div class="kd-note">' + esc(tt('wd.slopeNote', { a: fmt(lay.actualAngle), run: fmt(lay.slopeRun), drop: fmt(lay.drop) })) + '</div>';
    } else {
      s += '<div class="kd-note">' + esc(tt('wd.slopeNote', { a: fmt(lay.actualAngle), run: fmt(lay.slopeRun), drop: fmt(lay.drop) })) + '</div>';
    }
  }
  s += '</div></details>';

  s += '<div class="kd-sec-title">' + esc(T('wd.doors')) + '</div><div class="kd-fields">';
  s += selectField(T('wd.doors'), 'wd-doors', [{ value: 2, label: '2' }, { value: 3, label: '3' }, { value: 4, label: '4' }], run.doors);
  s += selectField(T('wd.system'), 'wd-system', SLIDING_SYSTEMS.map((x) => ({ value: x.id, label: x.name })), run.slideSystem);
  if (lay.skos) {
    s += selectField(T('wd.cutDoor'), 'wd-cutdoor', [{ value: 'none', label: T('wd.cutNone') }, { value: 'low', label: T('wd.cutLow') }], run.cutDoor === 'low' ? 'low' : 'none');
  }
  s += '<label class="kd-check"><input id="wd-trackshelf" type="checkbox"' + (run.trackShelf !== false ? ' checked' : '') + '> <span>' + esc(T('wd.trackShelf')) + '</span></label>';
  s += '<label class="kd-check"><input id="wd-plinth" type="checkbox"' + (run.plinth !== false ? ' checked' : '') + '> <span>' + esc(T('wd.plinth')) + '</span></label>';
  if (run.plinth !== false) s += fieldRow(T('wd.plinthH'), 'wd-plinth-h', run.plinthHeight, 40, 120, 5, 'mm');
  s += '<div class="kd-note">' + esc(tt('wd.systemNote', { sys: lay.sys.name, maxW: lay.sys.maxLeafW, leafW: fmt(lay.doorW), kg: lay.sys.maxWeightKg })) + '</div>';
  s += '</div>';
  return s;
}

function rightHTML(run, lay) {
  const mats = (store.state.materials || []).map((m) => ({ value: m.id, label: materialLabel(m) }));
  const ICON = { rail: '👔', shelf: '▬', drawer: '🗄' };
  const rowHTML = (si, mod, idx, count) => {
    const isDrawer = mod.type === 'drawer';
    let ctrl = '';
    if (isDrawer) ctrl += '<input class="kt-w wd-mod-count" type="number" data-field="count" value="' + fmt(mod.count || 3) + '" min="1" max="8" step="1" title="' + esc(T('wd.mod.count')) + '" inputmode="decimal" enterkeyhint="done"><span class="kt-unit">szt.</span>';
    ctrl += '<input class="kt-w wd-mod-h" type="number" data-field="height" value="' + fmt(mod.height || 0) + '" min="0" max="4500" step="10" title="' + esc(T('wd.mod.height')) + '" inputmode="decimal" enterkeyhint="done"><span class="kt-unit">mm</span>';
    ctrl += '<button type="button" data-act="up" data-sec="' + si + '" data-mid="' + esc(mod.id) + '" title="' + esc(T('wd.mod.moveUp')) + '"' + (idx >= count - 1 ? ' disabled' : '') + '>▲</button>';
    ctrl += '<button type="button" data-act="down" data-sec="' + si + '" data-mid="' + esc(mod.id) + '" title="' + esc(T('wd.mod.moveDown')) + '"' + (idx <= 0 ? ' disabled' : '') + '>▼</button>';
    ctrl += '<button type="button" data-act="del" data-sec="' + si + '" data-mid="' + esc(mod.id) + '" title="' + esc(T('wd.mod.remove')) + '" class="danger">✕</button>';
    return '<div class="kt-row wd-mod-row" data-sec="' + si + '" data-mid="' + esc(mod.id) + '" data-type="' + esc(mod.type) + '" draggable="true">' +
      '<div class="kt-row-top"><span class="kt-drag" title="' + esc(T('kt.dragHint')) + '">⋮⋮</span><span class="kt-num">' + (ICON[mod.type] || '•') + '</span><span class="kt-name">' + esc(T('wd.mod.' + mod.type)) + '</span></div>' +
      '<div class="kt-row-ctrl">' + ctrl + '</div></div>';
  };
  let s = '<div class="kd-sec-title">' + esc(T('wd.interior')) + '</div><div class="kd-fields">';
  s += selectField(T('wd.sections'), 'wd-sections', [1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) })), run.sections.length);
  s += '</div>';
  for (let i = 0; i < run.sections.length; i++) {
    const mods = (run.sectionModules && run.sectionModules[i]) || [];
    s += '<div class="wd-sec-block" data-sec="' + i + '"><div class="kd-sec-title">' + esc(T('wd.section') + ' ' + (i + 1)) + '</div>';
    s += '<div class="kd-note">' + esc(T('wd.mod.order')) + '</div>';
    s += '<div class="wd-mod-list" data-sec="' + i + '">';
    if (!mods.length) s += '<div class="kd-empty">' + esc(T('wd.mod.empty')) + '</div>';
    for (let k = mods.length - 1; k >= 0; k--) s += rowHTML(i, mods[k], k, mods.length);
    // S654: jeden przycisk „Dodaj (+)” z rozwijaną listą elementów (zamiast osobnych przycisków per moduł)
    s += '</div><div class="kd-palette wd-mod-add wd-add-wrap">';
    s += '<button type="button" class="wd-add-toggle" data-wd-add-toggle="' + i + '" aria-haspopup="true" aria-expanded="false" title="' + esc(T('wd.mod.addTitle')) + '"><span class="wd-add-plus" aria-hidden="true">+</span><b>' + esc(T('wd.mod.add')) + '</b></button>';
    s += '<div class="wd-add-menu hidden" data-wd-add-menu="' + i + '" role="menu" aria-label="' + esc(T('wd.mod.add')) + '">';
    ['rail', 'shelf', 'drawer'].forEach((tp) => {
      s += '<button type="button" class="kt-pal-btn wd-add-opt" role="menuitem" data-add="' + tp + '" data-sec="' + i + '"><span class="kt-pal-ico" aria-hidden="true">' + ICON[tp] + '</span><b>' + esc(T('wd.mod.' + tp)) + '</b></button>';
    });
    s += '</div></div></div>';
  }

  s += '<details class="kd-adv"><summary>' + esc(T('kd.adv')) + ': ' + esc(T('wd.materials')) + ', ' + esc(T('wd.placement')) + '</summary>';
  s += '<div class="kd-sec-title">' + esc(T('wd.materials')) + '</div><div class="kd-fields">';
  s += '<div class="kd-field"><span>' + esc(T('wd.matBody')) + '</span><select id="wd-mat-body">' + optionsHTML(mats, run.bodyMaterial) + '</select><button type="button" class="mat-pick-btn" data-mat-pick="wd-mat-body">❤ ' + esc(T('mp.pick')) + '</button></div>';
  s += '<div class="kd-field"><span>' + esc(T('wd.matFront')) + '</span><select id="wd-mat-front">' + optionsHTML(mats, run.frontMaterial) + '</select><button type="button" class="mat-pick-btn" data-mat-pick="wd-mat-front">❤ ' + esc(T('mp.pick')) + '</button></div>';
  s += '</div>';

  s += '<div class="kd-sec-title">' + esc(T('wd.placement')) + '</div><div class="kd-fields">';
  s += selectField(T('wd.wall'), 'wd-wall', ['back', 'front', 'left', 'right'].map((w) => ({ value: w, label: T('room.wall.' + w) })), run.wall);
  s += fieldRow(T('wd.offset'), 'wd-offset', run.offset || 0, 0, 20000, 10, 'mm');
  s += fieldRow(T('wd.wallLen'), 'wd-wall-len', run.wallLength, 300, 30000, 10, 'mm');
  const room = store.room || {};
  s += '<div class="kd-note">' + esc(tt('wd.roomNote', { w: fmt(room.width || 3000), d: fmt(room.depth || 4000), h: fmt(room.height || 2500) })) + '</div>';
  s += '</div></details>';
  return s;
}

const statusHTML = shell.createStatusHTML((lay) => {
  const out = [];
  out.push('<span>' + esc(T('wd.status.width')) + ': <b>' + fmt(lay.W) + '</b> mm</span>');
  out.push('<span>' + esc(T('wd.status.doors')) + ': <b>' + lay.leafCount + ' × ' + fmt(lay.doorW) + '</b> mm</span>');
  if (lay.skos) {
    out.push('<span>' + esc(T('wd.status.low')) + ': <b>' + fmt(lay.low) + '</b> mm</span>');
    out.push('<span>' + esc(T('wd.status.high')) + ': <b>' + fmt(lay.H) + '</b> mm</span>');
    out.push('<span>' + esc(T('wd.status.slopeRun')) + ': <b>' + fmt(lay.slopeRun) + '</b> mm (' + fmt(lay.actualAngle) + '°)</span>');
  } else {
    out.push('<span>' + esc(T('wd.height')) + ': <b>' + fmt(lay.H) + '</b> mm</span>');
  }
  if (lay.overLimit) out.push('<span class="kd-warn">! ' + esc(tt('wd.warn.wall', { w: fmt(lay.W), wall: fmt(lay.wallLength) })) + '</span>');
  if (lay.leafOver) out.push('<span class="kd-warn">! ' + esc(tt('wd.warn.leaf', { leaf: fmt(lay.doorW) })) + '</span>');
  if (lay.doorsForced) out.push('<span class="kd-warn">! ' + esc(tt('wd.warn.leafSys', { n: lay.leafCount })) + '</span>');
  if (lay.noFlat) out.push('<span class="kd-warn">! ' + esc(T('wd.warn.noFlat')) + '</span>');
  if (lay.lowTight) out.push('<span class="kd-warn">! ' + esc(T('wd.warn.low')) + '</span>');
  return out;
});

function editorHTML(run, lay) {
  const head = shell.editorHeadHTML({
    icon: '👔', titleKey: 'wd.title', subtitleKey: 'wd.subtitle',
    editing: editingGroupId, editingKey: 'wd.editing',
    extra: [{ id: 'wd-example', key: 'wd.example' }, { id: 'wd-reset', key: 'wd.reset' }, { id: 'wd-feedback', key: 'feedback.button', cls: 'kd-feedback', hidden: true }],
    svg: { id: 'wd-svg' },
    png: { id: 'wd-png' },
    insert: { id: 'wd-insert', key: 'wd.insert', applyKey: 'wd.apply', editingAttr: true, plusPrefix: true },
    close: { id: 'wd-close', key: 'wd.close' }
  });
  return shell.editorPageHTML({
    head,
    tabs: shell.editorTabsHTML(mobileTab),
    mobileTab,
    leftClass: 'kd-left', leftId: 'wd-left', left: leftHTML(run, lay),
    centerClass: 'kd-center',
    center: '<div class="kd-mhint">' + esc(T('kd.hint.wardrobe')) + '</div><div class="kd-canvas" id="wd-canvas">' + buildElevationSVG(lay) + '</div>' + statusHTML(lay),
    rightClass: 'kd-right', rightId: 'wd-right', right: rightHTML(run, lay)
  });
}

const loadExample = shell.createLoadExample({
  ensure: ensureWardrobeRun,
  apply: (run) => {
    run.width = 2900;
    run.depth = 600;
    run.height = 2488;
    run.doors = 3;
    run.slideSystem = 'sevroll-frame-line';
    run.slope = { mode: 'broken', low: 1780, high: 2488, side: 'left', angle: 40, slopeRun: 0 };
    run.slope.slopeStart = 0;
    run.cutDoor = 'low';
    run.plinth = true;
    run.plinthHeight = 80;
    run.trackShelf = true;
    run.sections = ['hanging', 'shelves', 'mixed'];
    run.interiorShelfCount = 3;
    run.interiorDrawerCount = 3;
    run.wall = 'back';
    run.offset = 0;
    run.wallLength = wallInnerLen('back');
    run.sectionModules = run.sections.map((t) => legacyModules(t, run.interiorShelfCount, run.interiorDrawerCount));
  },
  render: () => renderAll()
});

function resetRun() {
  const run = ensureWardrobeRun();
  if (!run) return;
  const def = defaultRun();
  def.bodyMaterial = run.bodyMaterial;
  def.frontMaterial = run.frontMaterial;
  Object.keys(def).forEach((k) => { run[k] = def[k]; });
  run.slope.slopeStart = 0;
  run.sectionModules = run.sections.map((t) => legacyModules(t, run.interiorShelfCount, run.interiorDrawerCount));
  renderAll();
}

const insertFromUI = shell.createInsertFromUI({
  target: () => editingGroupId,
  insert: insertWardrobeIntoProject,
  close: closeWardrobe,
  tag: 'wardrobe insert'
});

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
  const q = (id) => host.querySelector('#' + id);
  if (q('wd-close')) q('wd-close').onclick = () => closeWardrobe();
  if (q('wd-example')) q('wd-example').onclick = () => loadExample();
  if (q('wd-reset')) q('wd-reset').onclick = () => resetRun();
  if (q('wd-svg')) q('wd-svg').onclick = () => downloadElevationSVG();
  if (q('wd-png')) q('wd-png').onclick = () => { downloadElevationPNG().catch((e) => console.error(e)); };
  if (q('wd-insert')) q('wd-insert').onclick = () => insertFromUI();
  const on = (id, fn) => {
    const el = q(id);
    if (!el) return;
    el.addEventListener('change', () => { try { fn(el); } catch (e) { console.error(e); } });
  };
  on('wd-width', (el) => { run.width = clampNum(el.value, run.width, 600, 8000); renderAll(); });
  on('wd-depth', (el) => { run.depth = clampNum(el.value, run.depth, 350, 1200); renderAll(); });
  on('wd-height', (el) => { run.height = clampNum(el.value, run.height, 800, 4500); renderAll(); });
  on('wd-slope-mode', (el) => { run.slope.mode = ['none', 'simple', 'broken'].indexOf(el.value) >= 0 ? el.value : 'none'; renderAll(); });
  on('wd-slope-side', (el) => { run.slope.side = el.value === 'right' ? 'right' : 'left'; renderAll(); });
  on('wd-slope-low', (el) => {
    run.slope.low = clampNum(el.value, run.slope.low, 300, 4490);
    if (run.slope.high < run.slope.low + 10) run.slope.high = Math.min(4500, run.slope.low + 10);
    renderAll();
  });
  on('wd-slope-high', (el) => {
    run.slope.high = clampNum(el.value, run.slope.high, 310, 4500);
    if (run.slope.high < run.slope.low + 10) run.slope.high = Math.min(4500, run.slope.low + 10);
    renderAll();
  });
  on('wd-slope-angle', (el) => { run.slope.angle = clampNum(el.value, run.slope.angle, 5, 85); run.slope.slopeRun = 0; renderAll(); });
  on('wd-slope-start', (el) => { run.slope.slopeStart = clampNum(el.value, 0, 0, run.width); if (run.slope.slopeRun <= 0) run.slope.slopeRun = 0; renderAll(); });
  on('wd-slope-run', (el) => { const v = Number(el.value); run.slope.slopeRun = Number.isFinite(v) && v > 0 ? Math.max(40, Math.min(run.width, v)) : 0; renderAll(); });
  on('wd-doors', (el) => { run.doors = clampNum(el.value, run.doors, 2, 4); renderAll(); });
  on('wd-system', (el) => { run.slideSystem = el.value; renderAll(); });
  on('wd-cutdoor', (el) => { run.cutDoor = el.value === 'low' ? 'low' : 'none'; renderAll(); });
  on('wd-trackshelf', (el) => { run.trackShelf = !!el.checked; renderAll(); });
  on('wd-plinth', (el) => { run.plinth = !!el.checked; renderAll(); });
  on('wd-plinth-h', (el) => { run.plinthHeight = clampNum(el.value, run.plinthHeight, 40, 120); renderAll(); });
  on('wd-sections', (el) => {
    const n = clampNum(el.value, run.sections.length, 1, 6);
    while (run.sections.length < n) {
      const tp = SEC_TYPES[run.sections.length % SEC_TYPES.length];
      run.sections.push(tp);
      run.sectionModules.push(legacyModules(tp, run.interiorShelfCount, run.interiorDrawerCount));
    }
    if (run.sections.length > n) { run.sections = run.sections.slice(0, n); run.sectionModules = run.sectionModules.slice(0, n); }
    renderAll();
  });
  // S654: przełącznik „Dodaj (+)” — menu elementów per sekcja (tylko jedno otwarte; Esc / klik obok zamyka)
  const closeWdAddMenus = () => {
    host.querySelectorAll('[data-wd-add-menu]').forEach((m) => m.classList.add('hidden'));
    host.querySelectorAll('[data-wd-add-toggle]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  };
  host.querySelectorAll('[data-wd-add-toggle]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      const menu = host.querySelector('[data-wd-add-menu="' + btn.dataset.wdAddToggle + '"]');
      if (!menu) return;
      const willOpen = menu.classList.contains('hidden');
      closeWdAddMenus();
      if (willOpen) { menu.classList.remove('hidden'); btn.setAttribute('aria-expanded', 'true'); }
    });
  });
  if (host && !host.__wdAddMenuBound && host.addEventListener) {
    host.__wdAddMenuBound = true;
    host.addEventListener('click', (e) => { const tgt = e && e.target; if (!tgt || (tgt.closest && !tgt.closest('.wd-add-wrap'))) closeWdAddMenus(); });
    host.addEventListener('keydown', (e) => { if (e && e.key === 'Escape') closeWdAddMenus(); });
  }
  // S655: drag & drop modułów NA RYSUNKU (SVG) — próg 8 px, długi dotyk (0,25 s) na telefonie, wskaźnik wstawienia,
  // reorder w obrębie sekcji lub przeniesienie do innej sekcji; klik modułu podświetla wiersz w panelu po prawej i odwrotnie.
  const svgEl = host.querySelector('#wd-canvas svg');
  const markRow = (sec, mid, scroll) => {
    host.querySelectorAll('.wd-mod-row.wd-row-active').forEach((r) => r.classList.remove('wd-row-active'));
    const row = host.querySelector('.wd-mod-row[data-sec="' + sec + '"][data-mid="' + mid + '"]');
    if (row) { row.classList.add('wd-row-active'); if (scroll && row.scrollIntoView) { try { row.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} } }
  };
  const markSvg = (sec, mid, scroll) => {
    if (!svgEl) return;
    svgEl.querySelectorAll('.wd-mod.wd-active').forEach((g) => g.classList.remove('wd-active'));
    const g = mid ? svgEl.querySelector('.wd-mod[data-sec="' + sec + '"][data-mid="' + mid + '"]') : null;
    if (g) { g.classList.add('wd-active'); if (scroll && g.scrollIntoView) { try { g.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} } }
  };
  host.querySelectorAll('.wd-mod-row').forEach((row) => {
    row.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('input,button,select')) return; markSvg(row.dataset.sec, row.dataset.mid, true); markRow(row.dataset.sec, row.dataset.mid, false); });
    row.addEventListener('mouseenter', () => { if (!svgEl) return; const g = svgEl.querySelector('.wd-mod[data-sec="' + row.dataset.sec + '"][data-mid="' + row.dataset.mid + '"]'); if (g) g.classList.add('wd-hover'); });
    row.addEventListener('mouseleave', () => { if (svgEl) svgEl.querySelectorAll('.wd-mod.wd-hover').forEach((g) => g.classList.remove('wd-hover')); });
  });
  if (svgEl && !svgEl.__wdDragBound) {
    svgEl.__wdDragBound = true;
    let drag = null;
    let pressTimer = null;
    const clearDrop = () => { svgEl.querySelectorAll('.wd-drop-before,.wd-drop-after,.wd-drop-sec').forEach((g) => g.classList.remove('wd-drop-before', 'wd-drop-after', 'wd-drop-sec')); };
    const endPress = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
    const cleanup = (d) => { clearDrop(); if (d && d.g) d.g.classList.remove('wd-dragging'); endPress(); try { if (d && svgEl.releasePointerCapture && d.pointerId != null) svgEl.releasePointerCapture(d.pointerId); } catch (err) {} };
    const computeDrop = (e, d) => {
      clearDrop();
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const overMod = el && el.closest ? el.closest('.wd-mod[data-wd-drag="1"]') : null;
      if (overMod && overMod !== d.g) {
        const r = overMod.getBoundingClientRect();
        const above = e.clientY < (r.top + r.bottom) / 2;
        overMod.classList.add(above ? 'wd-drop-before' : 'wd-drop-after');
        return { sec: Number(overMod.dataset.sec), mid: overMod.dataset.mid, above, side: dropSide(0, 1, above) };
      }
      const overSec = el && el.closest ? el.closest('.wd-section[data-sec]') : null;
      if (overSec && Number(overSec.dataset.sec) !== Number(d.sec)) { overSec.classList.add('wd-drop-sec'); return { sec: Number(overSec.dataset.sec), mid: null, above: true }; }
      return null;
    };
    const applyDrop = (d, drop) => {
      if (!drop) return false;
      const fromSec = Number(d.sec), toSec = Number(drop.sec);
      const srcList = run.sectionModules[fromSec];
      if (!Array.isArray(srcList)) return false;
      const fromIdx = srcList.findIndex((m) => m.id === d.mid);
      if (fromIdx < 0) return false;
      if (toSec === fromSec) {
        if (!drop.mid) return false;
        const hIdx = srcList.findIndex((m) => m.id === drop.mid);
        if (hIdx < 0 || hIdx === fromIdx) return false;
        const targetIdx = dropInsertIndex(srcList, fromIdx, hIdx, drop.above);
        if (targetIdx === fromIdx) return false;
        const next = reorderByDrop(srcList, fromIdx, targetIdx);
        run.sectionModules[fromSec] = next;
        run.sections[fromSec] = modulesToLegacyType(next);
        renderAll();
        return true;
      }
      const destList = run.sectionModules[toSec];
      if (!Array.isArray(destList)) return false;
      const moved = srcList.splice(fromIdx, 1)[0];
      let insIdx = destList.length;
      if (drop.mid) { const hIdx = destList.findIndex((m) => m.id === drop.mid); if (hIdx >= 0) insIdx = hIdx + (drop.above ? 1 : 0); }
      destList.splice(Math.max(0, Math.min(destList.length, insIdx)), 0, moved);
      run.sections[fromSec] = modulesToLegacyType(srcList);
      run.sections[toSec] = modulesToLegacyType(destList);
      renderAll();
      return true;
    };
    svgEl.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button !== 0) return;
      const g = e.target && e.target.closest ? e.target.closest('.wd-mod[data-wd-drag="1"]') : null;
      if (!g) return;
      endPress();
      drag = { g, sec: g.dataset.sec, mid: g.dataset.mid, x0: e.clientX, y0: e.clientY, moved: false, armed: e.pointerType !== 'touch', drop: null, pointerId: e.pointerId };
      if (e.pointerType === 'touch') {
        // długi dotyk (0,25 s) uzbraja przeciąganie; krótki tap = podświetlenie w panelu
        pressTimer = setTimeout(() => { pressTimer = null; if (drag && drag.g === g) { drag.armed = true; try { if (svgEl.setPointerCapture && e.pointerId != null) svgEl.setPointerCapture(e.pointerId); } catch (err) {} } }, 250);
      } else {
        try { if (svgEl.setPointerCapture && e.pointerId != null) svgEl.setPointerCapture(e.pointerId); } catch (err) {}
      }
      if (e.preventDefault) e.preventDefault();
    });
    svgEl.addEventListener('pointermove', (e) => {
      if (!drag || (!drag.armed && !drag.moved)) return;
      if (!drag.moved) {
        if (!dragExceeded(e.clientX - drag.x0, e.clientY - drag.y0, 8)) return;
        drag.moved = true;
        endPress();
        drag.g.classList.add('wd-dragging');
        try { if (svgEl.setPointerCapture && e.pointerId != null) svgEl.setPointerCapture(e.pointerId); } catch (err) {}
      }
      if (e.preventDefault) e.preventDefault();
      drag.drop = computeDrop(e, drag);
    });
    const finishDrag = (e, cancelled) => {
      if (!drag) return;
      const d = drag; drag = null;
      cleanup(d);
      if (!d.moved) { if (!cancelled) { markRow(d.sec, d.mid, true); markSvg(d.sec, d.mid, false); } return; }
      if (cancelled) return;
      applyDrop(d, d.drop);
    };
    svgEl.addEventListener('pointerup', (e) => finishDrag(e, false));
    svgEl.addEventListener('pointercancel', (e) => finishDrag(e, true));
  }

  // moduły wnętrza: dodawanie, usuwanie, strzałki wyżej/niżej, drag & drop, liczba szuflad / wysokość
  host.querySelectorAll('.wd-mod-add button[data-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const si = Number(btn.dataset.sec);
      const list = run.sectionModules[si];
      if (!list) return;
      const tp = btn.dataset.add;
      const mod = tp === 'drawer' ? { id: store.newId('m'), type: 'drawer', count: clampNum(run.interiorDrawerCount, 3, 1, 8), height: 0 } : { id: store.newId('m'), type: tp, height: 0 };
      list.push(mod);
      run.sections[si] = modulesToLegacyType(list);
      closeWdAddMenus();
      renderAll();
    });
  });
  host.querySelectorAll('.wd-mod-row button[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const si = Number(btn.dataset.sec), mid = btn.dataset.mid, act = btn.dataset.act;
      const list = run.sectionModules[si];
      if (!list) return;
      const idx = list.findIndex((m) => m.id === mid);
      if (idx < 0) return;
      if (act === 'del') {
        list.splice(idx, 1);
      } else {
        const j = act === 'up' ? idx + 1 : idx - 1;
        if (j < 0 || j >= list.length) return;
        const tmp = list[idx]; list[idx] = list[j]; list[j] = tmp;
      }
      run.sections[si] = modulesToLegacyType(list);
      renderAll();
    });
  });
  host.querySelectorAll('.wd-mod-row input[data-field]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const row = inp.closest('.wd-mod-row');
      if (!row) return;
      const si = Number(row.dataset.sec);
      const list = run.sectionModules[si];
      const mod = list ? list.find((m) => m.id === row.dataset.mid) : null;
      if (!mod) return;
      if (inp.dataset.field === 'count') mod.count = clampNum(inp.value, mod.count || 3, 1, 8);
      else if (inp.dataset.field === 'height') mod.height = Math.max(0, Math.min(4500, Number(inp.value) || 0));
      renderAll();
    });
  });
  // drag & drop modułów w obrębie sekcji (kolejność na liście: od góry do dołu)
  let modDrag = null;
  let modDrop = null;
  const clearMarks = (list) => { if (list) list.querySelectorAll('.drop-before,.drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after')); };
  host.querySelectorAll('.wd-mod-list').forEach((list) => {
    list.addEventListener('dragstart', (e) => {
      const row = e.target && e.target.closest ? e.target.closest('.wd-mod-row') : null;
      if (!row || (e.target.closest && e.target.closest('input,button'))) { e.preventDefault(); return; }
      modDrag = { sec: Number(row.dataset.sec), mid: row.dataset.mid };
      modDrop = null;
      row.classList.add('dragging');
      try { if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', row.dataset.mid); } } catch (er) {}
    });
    list.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (!modDrag) return;
      const row = e.target && e.target.closest ? e.target.closest('.wd-mod-row') : null;
      if (!row || !list.contains(row) || Number(row.dataset.sec) !== modDrag.sec || row.dataset.mid === modDrag.mid) { modDrop = null; clearMarks(list); return; }
      const rect = row.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      modDrop = { mid: row.dataset.mid, after };
      clearMarks(list);
      row.classList.add(after ? 'drop-after' : 'drop-before');
    });
    list.addEventListener('drop', (e) => {
      if (!modDrag) return;
      e.preventDefault();
      const d = modDrag, dt = modDrop;
      modDrag = null; modDrop = null; clearMarks(list);
      if (!dt) return;
      const si = d.sec;
      const arr = run.sectionModules[si];
      if (!arr) return;
      const displayIds = arr.slice().reverse().map((m) => m.id);
      const from = displayIds.indexOf(d.mid);
      if (from < 0) return;
      displayIds.splice(from, 1);
      const ti = displayIds.indexOf(dt.mid);
      if (ti < 0) return;
      displayIds.splice(dt.after ? ti + 1 : ti, 0, d.mid);
      const byId = new Map(arr.map((m) => [m.id, m]));
      run.sectionModules[si] = displayIds.reverse().map((id) => byId.get(id)).filter(Boolean);
      run.sections[si] = modulesToLegacyType(run.sectionModules[si]);
      renderAll();
    });
    list.addEventListener('dragend', () => { modDrag = null; modDrop = null; clearMarks(list); list.querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging')); });
  });
  on('wd-mat-body', (el) => { run.bodyMaterial = el.value; renderAll(); });
  on('wd-mat-front', (el) => { run.frontMaterial = el.value; renderAll(); });
  on('wd-wall', (el) => { run.wall = el.value; run.wallLength = wallInnerLen(el.value); renderAll(); });
  on('wd-offset', (el) => { run.offset = clampNum(el.value, run.offset || 0, 0, 20000); renderAll(); });
  on('wd-wall-len', (el) => { run.wallLength = clampNum(el.value, run.wallLength, 300, 30000); renderAll(); });
}

export const renderAll = shell.createRenderAll({
    overlayId: 'overlay-wardrobe', editorId: 'wardrobe-editor',
    prepare: () => {
      const run = ensureWardrobeRun();
      if (!run) return false;
      return { run, lay: computeLayout(run) };
    },
    saveScroll: (host) => {
      const prevLeft = host.querySelector('.kd-left');
      const prevRight = host.querySelector('.kd-right');
      return { left: prevLeft ? prevLeft.scrollTop : 0, right: prevRight ? prevRight.scrollTop : 0 };
    },
    html: (c) => editorHTML(c.run, c.lay),
    bind: (host, c) => bindEditor(host, c.run),
    restoreScroll: (host, ov, c, saved) => {
      const nl = host.querySelector('.kd-left'); if (nl) nl.scrollTop = saved.left;
      const nr = host.querySelector('.kd-right'); if (nr) nr.scrollTop = saved.right;
    }
  });

export function openWardrobe() {
  const ov = $('overlay-wardrobe');
  if (!ov) return;
  editingGroupId = null;
  ensureWardrobeRun();
  renderAll();
  ov.classList.remove('hidden');
}

export function closeWardrobe() {
  const ov = $('overlay-wardrobe');
  if (ov) ov.classList.add('hidden');
}

export function initWardrobe() {
  if (bound) return;
  bound = true;
  const ov = $('overlay-wardrobe');
  if (!ov) return;
  if (!ov.querySelector('#wardrobe-editor')) {
    const d = document.createElement('div');
    d.id = 'wardrobe-editor';
    d.className = 'kitchen-editor';
    ov.appendChild(d);
  }
  const open = (e) => { if (e && e.preventDefault) e.preventDefault(); openWardrobe(); };
  // Wejście kreatora przeniesione z hamburgera do okna Szablony (#btn-wardrobe-2d).
  const b3 = $('btn-wardrobe-2d');
  if (b3) b3.addEventListener('click', (e) => {
    const tp = $('overlay-templates'); if (tp) tp.classList.add('hidden');
    open(e);
  });
  const b2 = $('btn-start-szafa');
  if (b2) b2.addEventListener('click', (e) => {
    const intro = $('overlay-intro'); if (intro) intro.classList.add('hidden');
    try { localStorage.setItem('stolarz-intro-done', '1'); } catch (er) {}
    open(e);
  });
  ov.addEventListener('click', (e) => { if (e.target === ov) closeWardrobe(); });
}
