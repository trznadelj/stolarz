// S472: wspolny priorytet snapow + JEDEN wynik.
// Kazdy system (interaction/*, move-gizmo, pencil) zglasza kandydatow { type, kind, point|delta, pxDist }.
// Kolejnosc: resize > prowadnice > linie > magnes > siatka. W obrebie tego samego typu wygrywa mniejszy pxDist.
export const SNAP_PRIORITY = Object.freeze({ resize: 5, guide: 4, line: 3, magnet: 2, grid: 1 });
export const SNAP_TOLERANCE_PX = 24; // domyslna tolerancja aktywnego snapu (odleglosc kursora w px)
export const SNAP_TIER_GAP_PX = 100; // przewaga wyzszego priorytetu w score (px) — tolerancja < 90 px
export const SNAP_SUB_BONUS_PX = 10; // np. przecięcie prowadnic > prowadnica, koniec linii > węzeł
export const SNAP_TYPE_KEYS = Object.freeze({
  resize: 'snap.type.resize', guide: 'snap.type.guide', line: 'snap.type.line', magnet: 'snap.type.magnet', grid: 'snap.type.grid'
});

const TYPE_ALIASES = {
  resize: 'resize', handle: 'resize', gizmo: 'resize',
  guide: 'guide', guideix: 'guide', intersection: 'guide',
  line: 'line', end: 'line', mid: 'line', on: 'line', node: 'line', corner: 'line', edge: 'line', point: 'line',
  magnet: 'magnet', room: 'magnet', wall: 'magnet', face: 'magnet', align: 'magnet', contact: 'magnet',
  grid: 'grid', siatka: 'grid'
};

export function snapTypeOf(kind) {
  return TYPE_ALIASES[String(kind == null ? '' : kind).toLowerCase()] || null;
}

// Podranga w obrebie typu (mniejsza liczba = gorszy): przecięcie > prowadnica, koniec/środek/krawędź > węzeł.
export function snapSubRank(kind) {
  const k = String(kind == null ? '' : kind).toLowerCase();
  if (k === 'intersection') return 2;
  if (k === 'end' || k === 'mid' || k === 'on') return 2;
  return 1;
}

// Jedna miara w px: im mniej, tym lepiej. Wyzszy priorytet dostaje stala premie (w px), wiec w tolerancji zawsze wygrywa.
export function snapScorePx(candidate) {
  const c = candidate || {};
  const type = c.type || snapTypeOf(c.kind) || 'grid';
  const tier = SNAP_PRIORITY[type] || 1;
  const sub = snapSubRank(c.kind || type);
  const px = Number(c.pxDist);
  const d = Number.isFinite(px) ? Math.max(0, px) : 0;
  return d - tier * SNAP_TIER_GAP_PX - sub * SNAP_SUB_BONUS_PX;
}

// Normalizuje kandydata: typ z aliasu, pxDist z mmDist/wpp (gdy trzeba), score.
export function makeSnapCandidate(input) {
  const c = input || {};
  let type = c.type || snapTypeOf(c.kind) || null;
  if (!type && c.kind) type = 'grid';
  if (!type) type = 'grid';
  let px = Number(c.pxDist);
  if (!Number.isFinite(px)) {
    const mm = Number(c.mmDist);
    const wpp = Number(c.wpp);
    px = (Number.isFinite(mm) && wpp > 0) ? mm / wpp : 0;
  }
  px = Math.max(0, px);
  const out = Object.assign({}, c, { type, kind: c.kind || type, pxDist: px });
  out.score = snapScorePx(out);
  return out;
}

// JEDEN wybor: sposrod kandydatow w tolerancji (px) wybierz najnizszy score. Zwraca null gdy nic nie laczy.
export function resolveSnap(candidates, opts) {
  const o = opts || {};
  const tol = Number.isFinite(Number(o.tolPx)) ? Math.max(0, Number(o.tolPx)) : SNAP_TOLERANCE_PX;
  let best = null;
  (candidates || []).forEach((raw) => {
    if (!raw) return;
    const c = makeSnapCandidate(raw);
    if (!(c.pxDist <= tol + 1e-9)) return;
    if (!best || c.score < best.score - 1e-9) best = c;
  });
  return best ? Object.assign({}, best, { snapped: true }) : null;
}

// Katalog kandydatow z 4 systemow w jednym miejscu (do testow i HUD): kazdy wpis ma typ/priorytet.
export function describeSnapPriorities() {
  return Object.keys(SNAP_PRIORITY).sort((a, b) => SNAP_PRIORITY[b] - SNAP_PRIORITY[a]).map((type) => ({ type, priority: SNAP_PRIORITY[type], labelKey: SNAP_TYPE_KEYS[type] }));
}
