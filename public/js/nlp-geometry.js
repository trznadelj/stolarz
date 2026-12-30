// nlp-geometry.js — deterministyczne rozmieszczanie mebli dla intencji move_to.
// Czysty moduł (bez three/store/DOM): testowalny w Node, używany przez app.js (przez adapter sceny).
// Model językowy NIE liczy geometrii — wybiera tylko intencję (target + landmark), a tutaj liczymy
// pozycję z wymiarów pomieszczenia, otworów (okna/drzwi), narożników i kolizji z innymi meblami.
//
// Układ pokoju (jak w scene.js/plan-render.js):
//   X: lewo -X, prawo +X; Z: przód +Z (ściana front), tył -Z (ściana back); Y: góra +Y.
//   Pomieszczenie jest wyśrodkowane w (0,0): x ∈ [-W/2, W/2], z ∈ [-D/2, D/2].
//   Ściany: front (z=+D/2), back (z=-D/2), left (x=-W/2), right (x=+W/2).
//   Lokalny przód mebla to +Z; rotateY = 0 → przód w +Z, 90 → +X, 180 → -Z, 270 → -X.

import { windowDims } from './window-types.js';

export const LANDMARKS = ['pod_oknem', 'prawa_sciana', 'lewa_sciana', 'przednia_sciana', 'tylna_sciana', 'rog', 'przy'];
export const CORNERS = ['lewy_przod', 'prawy_przod', 'lewy_tyl', 'prawy_tyl'];
export const WALLS = ['front', 'back', 'left', 'right'];
// Kierunek "przodem do wnętrza pokoju" dla mebla ustawionego plecami do ściany.
export const WALL_RY_DEG = { front: 180, back: 0, left: 90, right: 270 };

export function normalizeText(s) {
  return String(s || '').toLowerCase()
    .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l').replace(/ń/g, 'n')
    .replace(/ó/g, 'o').replace(/ś/g, 's').replace(/ź/g, 'z').replace(/ż/g, 'z')
    .replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function normalizeLandmark(v) {
  const s = normalizeText(v);
  if (!s) return null;
  if (LANDMARKS.includes(s)) return s;
  const compact = s.replace(/\s+/g, '_');
  if (LANDMARKS.includes(compact)) return compact;
  if (/pod\s*okn|przy\s*okn|okno|oknem|window/.test(s)) return 'pod_oknem';
  if (/praw\w*\s*scian|prawa|na\s*prawo|right\s*wall/.test(s)) return 'prawa_sciana';
  if (/lew\w*\s*scian|lewa|na\s*lewo|left\s*wall/.test(s)) return 'lewa_sciana';
  if (/przedni|przod|front\s*wall|scian\w*\s*przod/.test(s)) return 'przednia_sciana';
  if (/tyln|tyl|back\s*wall|scian\w*\s*tyl/.test(s)) return 'tylna_sciana';
  if (/rog|naroznik|corner|kat\b/.test(s)) return 'rog';
  if (/przy|obok|kolo|next\s*to|adjacent/.test(s)) return 'przy';
  return null;
}

export function normalizeCorner(v) {
  const s = normalizeText(v);
  if (!s) return null;
  if (CORNERS.includes(s)) return s;
  const compact = s.replace(/\s+/g, '_');
  if (CORNERS.includes(compact)) return compact;
  const left = /lew|left/.test(s);
  const right = /praw|right/.test(s);
  const front = /przod|przedni|front/.test(s);
  const back = /tyl|back/.test(s);
  if (left && front) return 'lewy_przod';
  if (right && front) return 'prawy_przod';
  if (left && back) return 'lewy_tyl';
  if (right && back) return 'prawy_tyl';
  return null;
}

// --- Dopasowanie nazw mebli (target/anchor) ---
const KIND_PATTERNS = [
  [/szaf[aey]?\s*przesuwn|przesuwn|sliding\s*wardrobe/, 'szafa-przesuwna'],
  [/piekarnik|oven/, 'szafka-pod-piekarnik'],
  [/cargo|spizar/, 'szafka-cargo'],
  [/szafk[aey]?\s*kuchenn|kuchenn|kitchen\s*base/, 'szafka-kuchenna'],
  [/szuflady\s*kuchenn|szuflad.*kuchni|kitchen\s*drawer/, 'szuflady-kuchnia'],
  [/polk[aey]?\s*wiszac|wall\s*shelf/, 'polka-wiszaca'],
  [/szafk[aey]?\s*wiszac|wiszac|wall\s*cabinet/, 'szafka-wiszaca'],
  [/nocn|nightstand/, 'nocna'],
  [/przedpokoj|hallway/, 'szafka-przedpokoj'],
  [/slupk|slupek|tall\s*unit/, 'slupek'],
  [/blat\s*narozn|corner\s*counter/, 'blat-narozny'],
  [/blat|countertop/, 'blat'],
  [/komoda-mix/, 'komoda-mix'],
  [/komod|chest/, 'komoda'],
  [/regal|shelf/, 'regal'],
  [/witryn|display/, 'witryna'],
  [/rtv|pod\s*tv|telewizor|tv\s*stand/, 'rtv'],
  [/biurk|desk/, 'biurko'],
  [/lozk|loze|bed/, 'lozko'],
  [/stol(?!.*krzes)|table/, 'stol'],
  [/krzesl|chair/, 'krzeslo'],
  [/polk[aey]?\s*wiszac|wall\s*shelf/, 'polka-wiszaca'],
  [/lamele|slat/, 'lamele'],
  [/szaf(?:a|y|ie|e)?(?![a-z])/, 'szafa'],
  [/szafk\w*|szafc\w*|szafek/, 'szafka'],
  [/szaf[aey]|szafk|cabinet/, 'szafka']
];

const KIND_NAMES = ['szafa-przesuwna', 'szafka-pod-piekarnik', 'szafka-cargo', 'szafka-cargo-wysoka', 'szafka-kuchenna', 'szuflady-kuchnia', 'szafka-wiszaca', 'nocna', 'szafka-przedpokoj', 'slupek', 'blat-narozny', 'blat', 'komoda-mix', 'komoda-d', 'komoda', 'regal', 'regal-schodkowy', 'witryna', 'rtv', 'biurko', 'biurko-sz', 'biurko-narozne', 'lozko', 'lozko-pojemnik', 'stol', 'krzeslo', 'polka-wiszaca', 'lamele', 'szafka', 'szafa', 'szafa-przesuwna', 'mebel-generyczny', 'garderoba', 'panel-tv', 'szafka-pod-okap', 'szafka-kosz', 'szafka-pod-skos', 'szafka-lustro', 'cokol', 'blenda'];

export function matchKind(text) {
  const q = normalizeText(text);
  if (!q) return null;
  if (KIND_NAMES.includes(q)) return q;
  for (const [re, kind] of KIND_PATTERNS) if (re.test(q)) return kind;
  return null;
}

function expandTerms(q) {
  const terms = new Set([q]);
  const add = (...xs) => xs.forEach((x) => terms.add(x));
  if (/^lodow|fridge/.test(q)) add('lodowka', 'lodowka-do-zabudowy', 'fridge', 'fridgebuilt');
  if (/^piekarn|oven/.test(q)) add('piekarnik', 'oven');
  if (/^zlew|sink/.test(q)) add('zlew', 'sink');
  if (/^pralk|washing/.test(q)) add('pralka', 'washing');
  if (/^tv$|telewizor/.test(q)) add('tv', 'telewizor');
  return Array.from(terms);
}

function textMatches(haystack, terms) {
  const h = normalizeText(haystack);
  if (!h) return false;
  for (const t of terms) {
    if (!t) continue;
    if (h === t) return true;
    if (t.length >= 3 && (h.includes(t) || t.includes(h))) return true;
  }
  return false;
}

function elementMatches(el, q) {
  if (!el) return false;
  const terms = expandTerms(q);
  if (textMatches(el.name, terms)) return true;
  if (el.appliance && textMatches(String(el.appliance), terms)) return true;
  if (el.type && terms.includes(normalizeText(el.type))) return true;
  return false;
}

function groupMatches(group, members, q) {
  if (!group) return false;
  const kind = matchKind(q);
  if (kind && group.assembly && group.assembly.kind === kind) return true;
  if (kind && group.assembly && normalizeText(group.assembly.kind) === normalizeText(kind)) return true;
  const terms = expandTerms(q);
  if (textMatches(group.name, terms)) return true;
  if (members.some((m) => elementMatches(m, q))) return true;
  return false;
}

/** Zamienia nazwę z polecenia („szafkę”, „stół”, „lodówka”) na element/grupę w projekcie. */
export function resolveTarget(input) {
  const state = input || {};
  const elements = Array.isArray(state.elements) ? state.elements : [];
  const groups = Array.isArray(state.groups) ? state.groups : [];
  const raw = state.query;
  const q = normalizeText(raw);
  if (!q) return { ok: false, error: 'empty_target' };
  const byGroup = new Map();
  elements.forEach((e) => {
    if (!e || !e.groupId) return;
    if (!byGroup.has(e.groupId)) byGroup.set(e.groupId, []);
    byGroup.get(e.groupId).push(e);
  });
  const groupResult = (g, members) => {
    const ids = members.length ? members.map((m) => m.id) : (g.memberIds || []).slice();
    if (!ids.length) return null;
    return { ok: true, ids, elementId: ids[0], groupId: g.id, kind: (g.assembly && g.assembly.kind) || null, name: g.name || (g.assembly && g.assembly.kind) || 'mebel' };
  };

  // 1) Zaznaczony mebel ma pierwszeństwo, jeśli pasuje do zapytania.
  const selected = state.selectedId ? elements.find((e) => e.id === state.selectedId) : null;
  if (selected) {
    if (selected.groupId) {
      const g = groups.find((x) => x.id === selected.groupId);
      const members = byGroup.get(selected.groupId) || [];
      if (g && groupMatches(g, members, q)) { const r = groupResult(g, members); if (r) return r; }
    } else if (elementMatches(selected, q)) {
      return { ok: true, ids: [selected.id], elementId: selected.id, groupId: null, kind: null, name: selected.name || selected.type };
    }
  }

  // 2) Grupy meblowe (parametryczne zestawy i ręczne grupy).
  for (const g of groups) {
    if (!g) continue;
    const members = byGroup.get(g.id) || elements.filter((e) => e.groupId === g.id);
    if (groupMatches(g, members, q)) { const r = groupResult(g, members); if (r) return r; }
  }

  // 3) Pojedyncze elementy (dekoracje, appliances, płyty).
  for (const el of elements) {
    if (!el || el.groupId) continue;
    if (elementMatches(el, q)) {
      return { ok: true, ids: [el.id], elementId: el.id, groupId: null, kind: null, name: el.name || el.type };
    }
  }
  return { ok: false, error: 'not_found', query: String(raw || '') };
}

// --- Geometria otworów i kolizji ---
export function normalizeDeg(deg) {
  const d = Number(deg);
  if (!isFinite(d)) return 0;
  let out = d % 360;
  if (out < 0) out += 360;
  return out;
}

export function rotatedFootprint(box, deltaDeg) {
  const w = Math.max(0, (box.max.x - box.min.x));
  const d = Math.max(0, (box.max.z - box.min.z));
  const h = Math.max(0, (box.max.y - box.min.y));
  const rad = (Number(deltaDeg) || 0) * Math.PI / 180;
  const c = Math.abs(Math.cos(rad)), s = Math.abs(Math.sin(rad));
  return { w: w * c + d * s, d: w * s + d * c, h };
}

// S332: wspolna dlugosc otworu (mm) dla nlp-geometry, plan-render i plan-dxf.
export function openingLen(o, type) {
  if (o && o.w) return Number(o.w) || 900;
  const t = type || (o && o.type);
  if (t === 'garage') return 2600;
  if (t === 'window') return windowDims(o).w;
  return 900;
}

function openingHeights(o, type, roomH) {
  const hh = Number(roomH) || 2500;
  if (type === 'window') {
    const dims = windowDims(o);
    const sill = Math.min(dims.sill, Math.max(0, hh - 200));
    const h = Math.min(dims.h, Math.max(200, hh - sill));
    return { sill, top: Math.min(hh, sill + h) };
  }
  if (type === 'garage') return { sill: 0, top: Math.min(2200, hh) };
  return { sill: 0, top: Math.min(2000, hh) };
}

export function normalizeOpenings(openings, room) {
  const W = Number(room && room.width) || 0;
  const D = Number(room && room.depth) || 0;
  const H = Number(room && room.height) || 2500;
  const out = [];
  (Array.isArray(openings) ? openings : []).forEach((o, idx) => {
    if (!o || o.type === 'roof') return;
    const wall = WALLS.includes(o.wall) ? o.wall : 'front';
    const L = (wall === 'front' || wall === 'back') ? W : D;
    if (!(L > 0)) return;
    const type = o.type || 'door';
    const len = openingLen(o, type);
    const pos = Math.min(0.98, Math.max(0.02, Number(o.pos) || 0.5));
    const along = (pos - 0.5) * L;
    const heights = openingHeights(o, type, H);
    out.push({
      id: o.id || ('o' + idx), raw: o, type, wall, pos, len, L,
      along, a0: along - len / 2, a1: along + len / 2,
      sill: heights.sill, top: heights.top
    });
  });
  return out;
}

function wallPlane(room, wall) {
  const W = Number(room.width) || 0, D = Number(room.depth) || 0;
  if (wall === 'front') return { alongX: true, axis: 'x', normalAxis: 'z', sign: 1, coord: D / 2, length: W };
  if (wall === 'back') return { alongX: true, axis: 'x', normalAxis: 'z', sign: -1, coord: -D / 2, length: W };
  if (wall === 'left') return { alongX: false, axis: 'z', normalAxis: 'x', sign: -1, coord: -W / 2, length: D };
  return { alongX: false, axis: 'z', normalAxis: 'x', sign: 1, coord: W / 2, length: D };
}

export function boxesOverlap(a, b, eps) {
  const e = eps == null ? 2 : eps;
  return Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x) > e &&
    Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y) > e &&
    Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z) > e;
}

export function insideRoom(box, room, tol) {
  const t = tol == null ? 1 : tol;
  const hw = (Number(room.width) || 0) / 2, hd = (Number(room.depth) || 0) / 2;
  return box.min.x >= -hw - t && box.max.x <= hw + t && box.min.z >= -hd - t && box.max.z <= hd + t && box.min.y >= -t;
}

// Czy AABB zasłania otwór (jak DRC 5b): blisko ściany, pokrywa się wzdłuż ściany i w pionie.
export function blocksOpening(box, op, room) {
  const plane = wallPlane(room, op.wall);
  const u0 = plane.alongX ? box.min.x : box.min.z;
  const u1 = plane.alongX ? box.max.x : box.max.z;
  const ovU = Math.min(u1, op.a1) - Math.max(u0, op.a0);
  if (ovU <= 10) return false;
  const minOvY = op.type === 'window' ? 300 : 100;
  const ovY = Math.min(box.max.y, op.top) - Math.max(box.min.y, op.sill);
  if (ovY <= minOvY) return false;
  let dist;
  if (op.wall === 'front') dist = plane.coord - box.min.z;
  else if (op.wall === 'back') dist = box.max.z - plane.coord;
  else if (op.wall === 'left') dist = box.min.x - plane.coord;
  else dist = plane.coord - box.max.x;
  return dist >= -25 && dist <= 600;
}

function makeBox(cx, cz, fp) {
  return {
    min: { x: cx - fp.w / 2, y: 0, z: cz - fp.d / 2 },
    max: { x: cx + fp.w / 2, y: fp.h, z: cz + fp.d / 2 }
  };
}

function candidateCheck(box, opts) {
  const room = opts.room;
  if (!insideRoom(box, room, 1)) return { ok: false, why: 'out' };
  for (const other of (opts.boxes || [])) {
    if (!other || !other.min || !other.max) continue;
    if (boxesOverlap(box, other, 2)) return { ok: false, why: 'collision' };
  }
  let warning = null;
  for (const op of (opts.openingsNorm || [])) {
    if (!blocksOpening(box, op, room)) continue;
    if (opts.allowOpeningId && op.id === opts.allowOpeningId) {
      warning = (op.type === 'window') ? 'blocks_window' : 'blocks_opening';
      continue;
    }
    return { ok: false, why: 'opening' };
  }
  return { ok: true, warning };
}

function nearestWallToBox(room, box, maxDist) {
  const W = Number(room.width) || 0, D = Number(room.depth) || 0;
  const ds = [
    { wall: 'front', d: D / 2 - box.max.z },
    { wall: 'back', d: box.min.z + D / 2 },
    { wall: 'left', d: box.min.x + W / 2 },
    { wall: 'right', d: W / 2 - box.max.x }
  ];
  let best = null;
  for (const x of ds) { if (x.d >= -30 && x.d <= maxDist && (!best || x.d < best.d)) best = x; }
  return best ? best.wall : null;
}

function nearestCorner(room, box) {
  const cx = ((box.min.x + box.max.x) / 2) >= 0 ? 'prawy' : 'lewy';
  const cz = ((box.min.z + box.max.z) / 2) >= 0 ? 'przod' : 'tyl';
  return cx + '_' + cz;
}

const CORNER_WALLS = {
  lewy_przod: ['front', 'left'],
  prawy_przod: ['front', 'right'],
  lewy_tyl: ['back', 'left'],
  prawy_tyl: ['back', 'right']
};

function cornerWallsSorted(room, corner, currentRotationDeg) {
  const walls = CORNER_WALLS[corner] || ['front', 'left'];
  const cur = normalizeDeg(currentRotationDeg);
  if (walls.some((w) => normalizeDeg(WALL_RY_DEG[w]) === cur)) {
    return walls.slice().sort((a, b) => (normalizeDeg(WALL_RY_DEG[a]) === cur ? -1 : 0) - (normalizeDeg(WALL_RY_DEG[b]) === cur ? -1 : 0));
  }
  return walls.slice().sort((a, b) => wallPlane(room, b).length - wallPlane(room, a).length);
}

/** Główna funkcja: wylicza docelowe (cx, cz) i orientację (ryDeg) dla intencji move_to. */
export function resolveMoveTo(input) {
  const req = input || {};
  const intent = req.intent || {};
  const room = req.room || { width: 3000, depth: 4000, height: 2500 };
  const openingsNorm = normalizeOpenings(req.openings || [], room);
  const box = req.box;
  if (!box || !box.min || !box.max) return { ok: false, error: 'no_box' };
  const W = Number(room.width) || 0, D = Number(room.depth) || 0;
  if (!(W > 0) || !(D > 0)) return { ok: false, error: 'no_room' };
  const landmark = normalizeLandmark(intent.landmark);
  if (!landmark) return { ok: false, error: 'invalid_landmark' };
  const boxes = (Array.isArray(req.boxes) ? req.boxes : []).filter(Boolean);
  const curRot = Number(req.currentRotationDeg) || 0;
  const gap = 10;
  const targetCenter = { x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2 };

  const checkOpts = { room, boxes, openingsNorm, allowOpeningId: null };

  // Wybór ściany i orientacji.
  let wall = null;
  let corner = null;
  let chosenWindow = null;
  let anchorInfo = null;

  if (landmark === 'pod_oknem') {
    const windows = openingsNorm.filter((o) => o.type === 'window');
    if (!windows.length) return { ok: false, error: 'no_window' };
    // Najbliższe okno względem aktualnego położenia mebla (deterministyczne; przy remisie pierwsze).
    let best = null, bestD = Infinity;
    for (const o of windows) {
      const plane = wallPlane(room, o.wall);
      const wx = plane.alongX ? o.along : plane.coord;
      const wz = plane.alongX ? plane.coord : o.along;
      const d = Math.hypot(wx - targetCenter.x, wz - targetCenter.z);
      if (d < bestD - 0.001 || (Math.abs(d - bestD) <= 0.001 && (!best || o.id < best.id))) { best = o; bestD = d; }
    }
    chosenWindow = best;
    wall = best.wall;
  } else if (landmark === 'prawa_sciana') wall = 'right';
  else if (landmark === 'lewa_sciana') wall = 'left';
  else if (landmark === 'przednia_sciana') wall = 'front';
  else if (landmark === 'tylna_sciana') wall = 'back';
  else if (landmark === 'rog') {
    corner = normalizeCorner(intent.corner) || nearestCorner(room, box);
    wall = cornerWallsSorted(room, corner, curRot)[0];
  } else if (landmark === 'przy') {
    if (!req.anchorBox || !req.anchorBox.min || !req.anchorBox.max) return { ok: false, error: 'anchor_not_found' };
    anchorInfo = { box: req.anchorBox, wall: nearestWallToBox(room, req.anchorBox, 700) };
  }

  const placeWallCandidate = (wallKey, ryDeg, fp, alongBase, options) => {
    const opts = options || {};
    const plane = wallPlane(room, wallKey);
    const minAlong = -plane.length / 2 + (plane.alongX ? fp.w : fp.d) / 2;
    const maxAlong = plane.length / 2 - (plane.alongX ? fp.w : fp.d) / 2;
    if (minAlong > maxAlong + 0.01) return { ok: false, why: 'too_wide' };
    const base = Math.min(maxAlong, Math.max(minAlong, alongBase));
    const alongOffsets = opts.alongOffsets || null;
    let candidates = [];
    if (alongOffsets) {
      candidates = alongOffsets;
    } else {
      candidates.push(base);
      const step = 50;
      const maxSteps = Math.ceil((maxAlong - minAlong) / step) + 1;
      for (let k = 1; k <= maxSteps; k++) {
        const p = base + k * step, n = base - k * step;
        if (p <= maxAlong) candidates.push(p);
        if (n >= minAlong) candidates.push(n);
      }
      candidates.push(minAlong, maxAlong);
    }
    const seen = new Set();
    let firstTried = false;
    let firstWhy = null;
    for (const rawAlong of candidates) {
      if (rawAlong == null || !isFinite(rawAlong)) continue;
      const along = Math.min(maxAlong, Math.max(minAlong, rawAlong));
      const key = Math.round(along * 10) / 10;
      if (seen.has(key)) continue;
      seen.add(key);
      let cx, cz;
      if (plane.alongX) {
        cx = along;
        cz = plane.coord - plane.sign * (fp.d / 2);
      } else {
        cz = along;
        cx = plane.coord - plane.sign * (fp.w / 2);
      }
      const cbox = makeBox(cx, cz, fp);
      const chk = candidateCheck(cbox, Object.assign({}, checkOpts, opts.check || {}));
      if (!firstTried) { firstTried = true; firstWhy = chk.ok ? null : chk.why; }
      if (chk.ok) return { ok: true, cx, cz, fp, warning: chk.warning || null, shifted: firstWhy || null };
    }
    return { ok: false, why: 'no_space' };
  };

  // --- Ściany i okno ---
  if (wall && ['front', 'back', 'left', 'right'].includes(wall) && landmark !== 'przy' && landmark !== 'rog') {
    const ryDeg = WALL_RY_DEG[wall];
    const fp = rotatedFootprint(box, ryDeg - curRot);
    const plane = wallPlane(room, wall);
    let alongBase = 0;
    if (landmark === 'pod_oknem' && chosenWindow) alongBase = chosenWindow.along;
    const allow = chosenWindow ? chosenWindow.id : null;
    const res = placeWallCandidate(wall, ryDeg, fp, alongBase, {
      check: { allowOpeningId: allow }
    });
    if (!res.ok) return { ok: false, error: res.why === 'too_wide' ? 'too_wide' : 'no_space', wall };
    const warnings = res.warning ? [res.warning] : [];
    if (res.shifted) warnings.push(res.shifted === 'collision' ? 'avoided_collision' : (res.shifted === 'opening' ? 'avoided_opening' : 'shifted'));
    return {
      ok: true, landmark, wall, corner: null, ryDeg: normalizeDeg(ryDeg),
      cx: res.cx, cz: res.cz, w: fp.w, d: fp.d, h: fp.h,
      windowId: chosenWindow ? chosenWindow.id : null, warnings
    };
  }

  // --- Róg ---
  if (landmark === 'rog' && corner) {
    const ryDeg = WALL_RY_DEG[wall];
    const fp = rotatedFootprint(box, ryDeg - curRot);
    const left = corner.startsWith('lewy');
    const front = corner.endsWith('przod');
    const cx = left ? -W / 2 + fp.w / 2 : W / 2 - fp.w / 2;
    const cz = front ? D / 2 - fp.d / 2 : -D / 2 + fp.d / 2;
    const cbox = makeBox(cx, cz, fp);
    const chk = candidateCheck(cbox, checkOpts);
    if (!chk.ok) return { ok: false, error: 'no_space', corner, wall };
    return {
      ok: true, landmark, wall, corner, ryDeg: normalizeDeg(ryDeg),
      cx, cz, w: fp.w, d: fp.d, h: fp.h, warnings: chk.warning ? [chk.warning] : []
    };
  }

  // --- Przy innym meblu ---
  if (landmark === 'przy' && anchorInfo) {
    const ab = anchorInfo.box;
    const awall = anchorInfo.wall;
    if (awall) {
      const ryDeg = WALL_RY_DEG[awall];
      const fp = rotatedFootprint(box, ryDeg - curRot);
      const plane = wallPlane(room, awall);
      const aMin = plane.alongX ? ab.min.x : ab.min.z;
      const aMax = plane.alongX ? ab.max.x : ab.max.z;
      const aCenter = (aMin + aMax) / 2;
      const alongExtent = plane.alongX ? fp.w : fp.d;
      const minAlong = -plane.length / 2 + alongExtent / 2;
      const maxAlong = plane.length / 2 - alongExtent / 2;
      const right = aMax + gap + alongExtent / 2;
      const left = aMin - gap - alongExtent / 2;
      const candidates = [right, left];
      // Jeśli bezpośrednio po obu stronach brak miejsca, spróbuj odsunąć się dalej od kotwicy.
      const step = 50;
      for (let k = 1; k <= Math.ceil(plane.length / step); k++) {
        if (right + k * step <= maxAlong) candidates.push(right + k * step);
        if (left - k * step >= minAlong) candidates.push(left - k * step);
      }
      if (aCenter >= minAlong && aCenter <= maxAlong) { /* nie stawiamy na kotwicy */ }
      const res = placeWallCandidate(awall, ryDeg, fp, right, { alongOffsets: candidates, check: {} });
      if (res.ok) {
        return {
          ok: true, landmark, wall: awall, corner: null, ryDeg: normalizeDeg(ryDeg),
          cx: res.cx, cz: res.cz, w: fp.w, d: fp.d, h: fp.h,
          anchorWall: awall, warnings: (res.warning ? [res.warning] : []).concat(res.shifted ? [res.shifted === 'collision' ? 'avoided_collision' : (res.shifted === 'opening' ? 'avoided_opening' : 'shifted')] : [])
        };
      }
      return { ok: false, error: 'no_space', wall: awall };
    }
    // Kotwica nie stoi przy ścianie: dostaw po +X, -X, +Z, -Z (zachowując orientację).
    const fp = rotatedFootprint(box, 0);
    const aCx = (ab.min.x + ab.max.x) / 2, aCz = (ab.min.z + ab.max.z) / 2;
    const cands = [
      { cx: ab.max.x + gap + fp.w / 2, cz: aCz },
      { cx: ab.min.x - gap - fp.w / 2, cz: aCz },
      { cx: aCx, cz: ab.max.z + gap + fp.d / 2 },
      { cx: aCx, cz: ab.min.z - gap - fp.d / 2 }
    ];
    for (const c of cands) {
      const cbox = makeBox(c.cx, c.cz, fp);
      const chk = candidateCheck(cbox, checkOpts);
      if (chk.ok) {
        return {
          ok: true, landmark, wall: null, corner: null, ryDeg: normalizeDeg(curRot),
          cx: c.cx, cz: c.cz, w: fp.w, d: fp.d, h: fp.h,
          warnings: chk.warning ? [chk.warning] : []
        };
      }
    }
    return { ok: false, error: 'no_space' };
  }

  return { ok: false, error: 'invalid_landmark' };
}
