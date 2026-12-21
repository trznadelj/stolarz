// Geometria i walidacja otworów (okna/drzwi/bramy) w rzucie 2D.
// Pozycja wzdłuż ściany: środek otworu w mm od początku ściany (0..L); w store zapisywana jako o.pos (0..1).
// Dla ścian front/back początek = lewy koniec ściany (x = -w/2), dla left/right = górny koniec (z = -d/2).
import { windowDims } from './window-types.js';

export const OPENING_POS_SNAP_MM = 10;
export const WALL_KEYS = ['front', 'back', 'left', 'right'];
export const OPENING_LIMITS = { windowMinW: 200, doorMinW: 400, garageMinW: 1500, minH: 200 };

export function isHorizontalWall(wall) { return wall === 'front' || wall === 'back'; }

export function wallLen(wall, room) {
  const r = room || {};
  return isHorizontalWall(wall) ? (Number(r.width) || 0) : (Number(r.depth) || 0);
}

export function roomHeight(room) {
  return Number(room && room.height) || 2500;
}

export function roundPos(pos) {
  return Math.round((Number(pos) || 0) * 1e6) / 1e6;
}

export function snapMm(value, step) {
  const s = Number(step) > 0 ? Number(step) : OPENING_POS_SNAP_MM;
  return Math.round((Number(value) || 0) / s) * s;
}

// Szerokość otworu w mm: okno wg windowDims (typ + o.w), drzwi 900 (lub o.w), brama 2600 (lub o.w).
export function openingWidth(o) {
  if (!o) return 900;
  if (o.type === 'window') return windowDims(o).w;
  const w = Number(o.w);
  if (isFinite(w) && w > 0) return w;
  return o.type === 'garage' ? 2600 : 900;
}

// Środek otworu w mm od początku ściany.
export function openingCenterMm(o, room) {
  if (!o) return 0;
  const L = wallLen(o.wall, room);
  const p = (o.pos != null && isFinite(Number(o.pos))) ? Number(o.pos) : 0.5;
  return Math.max(0, Math.min(1, p)) * L;
}

// Pozycja 0..1 (store) z odległości środka w mm od początku ściany.
export function posFromCenter(centerMm, wall, room) {
  const L = wallLen(wall, room);
  if (!(L > 0)) return 0.5;
  const c = Number(centerMm);
  if (!isFinite(c)) return 0.5;
  return roundPos(Math.max(0, Math.min(1, c / L)));
}

export function centerFromPos(pos, wall, room) {
  return Math.max(0, Math.min(1, Number(pos) || 0)) * wallLen(wall, room);
}

export function openingBounds(o, room) {
  const L = wallLen(o && o.wall, room);
  const width = openingWidth(o);
  const center = openingCenterMm(o, room);
  return {
    wallLen: L, width, center,
    start: center - width / 2, end: center + width / 2,
    minCenter: width / 2, maxCenter: L - width / 2
  };
}

function sameOpening(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  return a.id != null && b.id != null && a.id === b.id;
}

// Czy otwór o szerokości width ze środkiem center nachodzi na inny otwór na tej samej ścianie.
export function overlapsAny(o, center, width, room, openings) {
  const c = Number(center), w = Number(width);
  if (!o || !isFinite(c) || !isFinite(w)) return false;
  for (const x of (openings || [])) {
    if (!x || sameOpening(o, x)) continue;
    if (x.type === 'roof' || x.wall !== o.wall) continue;
    const xe = openingCenterMm(x, room);
    const xw = openingWidth(x);
    if (c - w / 2 < xe + xw / 2 - 0.01 && c + w / 2 > xe - xw / 2 + 0.01) return true;
  }
  return false;
}

// Wolne przedziały środka [a,b] na ścianie dla otworu o zadanej szerokości (stykanie się krawędzi dozwolone).
export function freeCenterIntervals(o, width, room, openings) {
  if (!o) return [];
  const L = wallLen(o.wall, room);
  const w = Number(width);
  if (!(L > 0) || !(w > 0) || w > L + 0.01) return [];
  const lo = w / 2, hi = L - w / 2;
  if (hi < lo - 0.01) return [];
  let out = [[lo, Math.max(lo, hi)]];
  for (const x of (openings || [])) {
    if (!x || sameOpening(o, x)) continue;
    if (x.type === 'roof' || x.wall !== o.wall) continue;
    const xe = openingCenterMm(x, room);
    const xw = openingWidth(x);
    const f0 = xe - (xw + w) / 2, f1 = xe + (xw + w) / 2;
    const next = [];
    for (const [a, b] of out) {
      if (f1 <= a + 0.01 || f0 >= b - 0.01) { next.push([a, b]); continue; }
      if (f0 > a + 0.01) next.push([a, Math.min(b, f0)]);
      if (f1 < b - 0.01) next.push([Math.max(a, f1), b]);
    }
    out = next;
  }
  return out.filter(([a, b]) => b >= a - 0.01);
}

function nearestInterval(intervals, c) {
  let best = intervals[0], bd = Infinity;
  for (const iv of intervals) {
    const d = c < iv[0] ? iv[0] - c : (c > iv[1] ? c - iv[1] : 0);
    if (d < bd) { bd = d; best = iv; }
  }
  return best;
}

// Ogranicza środek do ściany i wolnego miejsca (bez nachodzenia na inne otwory).
// opts.width — nowa szerokość; opts.keepInterval — dla przeciągania: nie pozwala przeskoczyć przez inny otwór.
export function clampOpeningCenter(o, desired, room, openings, opts) {
  opts = opts || {};
  if (!o) return { ok: false, center: 0, pos: 0.5, clamped: true, overlaps: true, reason: 'nan' };
  const L = wallLen(o.wall, room);
  const width = opts.width != null ? Number(opts.width) : openingWidth(o);
  const raw = Number(desired);
  if (!(L > 0) || !(width > 0) || !isFinite(raw)) return { ok: false, center: 0, pos: 0.5, clamped: true, overlaps: true, reason: 'nan' };
  if (width > L + 0.01) return { ok: false, center: L / 2, pos: 0.5, clamped: true, overlaps: true, reason: 'width' };
  const minC = width / 2, maxC = L - width / 2;
  const c = Math.max(minC, Math.min(maxC, raw));
  const intervals = freeCenterIntervals(o, width, room, openings);
  if (!intervals.length) {
    const ov = overlapsAny(o, c, width, room, openings);
    return { ok: false, center: c, pos: roundPos(c / L), clamped: true, overlaps: ov, reason: 'overlap' };
  }
  let pool = intervals;
  if (opts.keepInterval != null && isFinite(Number(opts.keepInterval))) {
    pool = [nearestInterval(intervals, Number(opts.keepInterval))];
  }
  const inside = pool.find(([a, b]) => c >= a - 0.01 && c <= b + 0.01);
  if (inside) {
    const nc = Math.max(inside[0], Math.min(inside[1], c));
    return { ok: true, center: nc, pos: roundPos(nc / L), clamped: Math.abs(nc - raw) > 0.01, overlaps: false, reason: null };
  }
  const iv = nearestInterval(pool, c);
  const nc = Math.max(iv[0], Math.min(iv[1], c));
  return { ok: true, center: nc, pos: roundPos(nc / L), clamped: true, overlaps: false, reason: 'clamped' };
}

// Docelowy środek z wpisanej liczby mm (opcjonalnie snap). Zwraca { ok, center, pos, clamped }.
export function resolveOpeningCenter(o, desiredMm, room, openings, opts) {
  opts = opts || {};
  const original = Number(desiredMm);
  let want = original;
  if (!o || !isFinite(want)) return { ok: false, reason: 'num' };
  if (opts.snap) want = snapMm(want, opts.step);
  const width = opts.width != null ? Number(opts.width) : openingWidth(o);
  const L = wallLen(o.wall, room);
  if (!(L > 0)) return { ok: false, reason: 'wall' };
  if (width > L + 0.01) return { ok: false, reason: 'width' };
  const keep = opts.drag ? openingCenterMm(o, room) : null;
  const res = clampOpeningCenter(o, want, room, openings, { width, keepInterval: keep });
  if (!res.ok || res.overlaps) return { ok: false, reason: 'overlap', center: res.center, pos: res.pos, clamped: true, requested: want };
  return { ok: true, center: res.center, pos: res.pos, clamped: res.clamped || Math.abs(res.center - original) > 0.01, requested: want };
}

// Walidacja rozmiaru otworu. patch = { w?, h?, sill?, winType? }.
// Zwraca { ok, errors: [kod...], values: { w, h, sill, winType }, center }.
// Kody błędów: num, wMin, wMax, wOverlap, wBounds, hMin, hMax, sillMin.
export function validateOpeningSize(o, patch, room, openings) {
  const p = patch || {};
  const L = wallLen(o && o.wall, room);
  const H = roomHeight(room);
  const isWin = !!o && o.type === 'window';
  const isGarage = !!o && o.type === 'garage';
  const wd = isWin ? windowDims(o) : null;
  const values = {
    w: isWin ? wd.w : openingWidth(o),
    h: isWin ? wd.h : (isGarage ? 2200 : 2000),
    sill: isWin ? wd.sill : 0,
    winType: p.winType
  };
  const errors = [];
  if (p.w != null) {
    const v = Number(p.w);
    if (!isFinite(v)) errors.push('num'); else values.w = v;
  }
  if (isWin && p.h != null) {
    const v = Number(p.h);
    if (!isFinite(v)) errors.push('num'); else values.h = v;
  }
  if (isWin && p.sill != null) {
    const v = Number(p.sill);
    if (!isFinite(v)) errors.push('num'); else values.sill = v;
  }
  const minW = isWin ? OPENING_LIMITS.windowMinW : (isGarage ? OPENING_LIMITS.garageMinW : OPENING_LIMITS.doorMinW);
  const minH = OPENING_LIMITS.minH;
  if (!(values.w >= minW)) errors.push('wMin');
  if (!(values.w <= L + 0.01)) errors.push('wMax');
  if (isWin) {
    if (!(values.h >= minH)) errors.push('hMin');
    if (!(values.sill >= 0)) errors.push('sillMin');
    if (values.h > H - values.sill + 0.01) errors.push('hMax');
  }
  let center = openingCenterMm(o, room);
  const widthOk = values.w >= minW && values.w <= L + 0.01;
  if (widthOk && errors.indexOf('num') < 0) {
    if (overlapsAny(o, center, values.w, room, openings)) {
      errors.push('wOverlap');
    } else {
      const minC = values.w / 2, maxC = L - values.w / 2;
      if (center < minC - 0.01 || center > maxC + 0.01) {
        const cl = clampOpeningCenter(o, center, room, openings, { width: values.w, keepInterval: null });
        const fits = cl.ok && !cl.overlaps && !overlapsAny(o, cl.center, values.w, room, openings) &&
          cl.center >= minC - 0.01 && cl.center <= maxC + 0.01;
        if (fits) center = cl.center; else errors.push('wBounds');
      }
    }
  }
  return { ok: errors.length === 0, errors, values, center };
}

export const OPENING_ERROR_KEYS = {
  num: 'opening.err.num',
  wMin: 'opening.err.wMin',
  wMax: 'opening.err.wMax',
  wOverlap: 'opening.err.wOverlap',
  wBounds: 'opening.err.wBounds',
  hMin: 'opening.err.hMin',
  hMax: 'opening.err.hMax',
  sillMin: 'opening.err.sillMin'
};
