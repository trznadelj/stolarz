// S577: prosty, pewny rysunek prostokata plyty (Olowek) + snap osi dla Linii.
// Czysta logika (bez DOM/THREE) - testy w scripts/tests/s577-rysowanie-kreskami-ux.test.mjs.
export const RECT_GRID_MM = 10;
export const RECT_TOL_PX_DESKTOP = 14;
export const RECT_TOL_PX_TOUCH = 26;
export const LINE_AXIS_TOL_DEG_DESKTOP = 6;
export const LINE_AXIS_TOL_DEG_TOUCH = 10;

export function rectTolPx(touch) { return touch ? RECT_TOL_PX_TOUCH : RECT_TOL_PX_DESKTOP; }

export function roundTo(v, step) {
  const st = Number(step) > 0 ? Number(step) : RECT_GRID_MM;
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n / st) * st;
}

function nearCand(value, cands, tol) {
  let best = null, bd = tol + 1;
  for (const raw of (cands || [])) {
    const c = Number(raw);
    if (!Number.isFinite(c) || Math.abs(c) < 0.5) continue;
    if ((c >= 0) !== (value >= 0)) continue; // nie odwracaj kierunku przeciagniecia
    const d = Math.abs(value - c);
    if (d <= tol && d < bd) { bd = d; best = c; }
  }
  return best;
}

// Snap konca prostokata (du, dv ze znakiem): 
// 1) wyrownanie do krawedzi istniejacych elementow (kandydaci candU/candV - wspolrzedne wzgledem startu),
// 2) kwadrat przy Shift (square),
// 3) siatka 10 mm.
// Zwraca { du, dv, kind } gdzie kind: 'edge' | 'square' | 'grid' | null.
export function snapRectUV(input) {
  const o = input || {};
  const rawDu = Number(o.du) || 0, rawDv = Number(o.dv) || 0;
  let du = rawDu, dv = rawDv;
  const tol = Math.max(0, Number(o.tolMm) || 0);
  const grid = Number(o.gridStep) > 0 ? Number(o.gridStep) : RECT_GRID_MM;
  let kind = null;
  const cu = Math.abs(du) >= 0.5 ? nearCand(du, o.candU, tol) : null;
  const cv = Math.abs(dv) >= 0.5 ? nearCand(dv, o.candV, tol) : null;
  if (cu != null) { du = cu; kind = 'edge'; }
  if (cv != null) { dv = cv; if (!kind) kind = 'edge'; }
  const axis = (Number(o.axisTolMm) || 0) > 0 && Number(o.axisTolMm) > 0 ? Number(o.axisTolMm) : 0;
  if (cu == null && Math.abs(du) >= 0.5) du = roundTo(du, grid);
  if (cv == null && Math.abs(dv) >= 0.5) dv = roundTo(dv, grid);
  if (o.square) {
    const m = Math.abs(du) >= Math.abs(dv) ? Math.abs(du) : Math.abs(dv);
    du = (du < 0 ? -1 : 1) * m;
    dv = (dv < 0 ? -1 : 1) * m;
    if (kind !== 'edge') kind = 'square';
  }
  if (axis > 0) {
    // opcjonalnie: bardzo cienki bok przyciagnij do osi (0) - reszta wymiaru zostaje
    if (cu == null && Math.abs(du) <= axis) du = 0;
    if (cv == null && Math.abs(dv) <= axis) dv = 0;
  }
  if (!kind && (du !== rawDu || dv !== rawDv)) kind = 'grid';
  return { du, dv, kind };
}

// Ruch jednego rogu w fazie dopasowania: staly rog (fixedU, fixedV) + kursor (pu, pv) w ukladzie (u,v).
// Zwraca nowy prostokat { umin, umax, vmin, vmax, du, dv, kind } (du/dv dodatnie).
export function snapRectCornerMove(input) {
  const o = input || {};
  const fu = Number(o.fixedU) || 0, fv = Number(o.fixedV) || 0;
  let pu = Number(o.pu) || 0, pv = Number(o.pv) || 0;
  const tol = Math.max(0, Number(o.tolMm) || 0);
  const grid = Number(o.gridStep) > 0 ? Number(o.gridStep) : RECT_GRID_MM;
  let kind = null;
  const cu = nearCand(pu, o.candU, tol);
  const cv = nearCand(pv, o.candV, tol);
  if (cu != null) { pu = cu; kind = 'edge'; }
  if (cv != null) { pv = cv; if (!kind) kind = 'edge'; }
  if (cu == null) pu = roundTo(pu, grid);
  if (cv == null) pv = roundTo(pv, grid);
  const umin = Math.min(fu, pu), umax = Math.max(fu, pu);
  const vmin = Math.min(fv, pv), vmax = Math.max(fv, pv);
  if (!kind && (pu !== Number(o.pu) || pv !== Number(o.pv))) kind = 'grid';
  return { umin, umax, vmin, vmax, du: umax - umin, dv: vmax - vmin, kind };
}

// Pozycje 4 rogow prostokata w ukladzie (u,v) wzgledem startu: 0=start, 1=+u, 2=+v, 3=koniec.
export function rectCorners(du, dv) {
  const a = Number(du) || 0, b = Number(dv) || 0;
  return [[0, 0], [a, 0], [0, b], [a, b]];
}

// Snap kierunku odcinka Linii do osi X/Y/Z, gdy odchylenie <= tolDeg (mniej przypadkowych "klinow").
// Zwraca { x, y, z, axis } (axis = 'x'|'y'|'z'|null).
export function snapLineToAxis(last, target, tolDeg) {
  const ax = Number(last && last.x) || 0, ay = Number(last && last.y) || 0, az = Number(last && last.z) || 0;
  const dx = (Number(target && target.x) || 0) - ax, dy = (Number(target && target.y) || 0) - ay, dz = (Number(target && target.z) || 0) - az;
  const len = Math.hypot(dx, dy, dz);
  if (!(len > 0.01)) return { x: target && target.x, y: target && target.y, z: target && target.z, axis: null };
  const tol = Math.max(0.1, Number(tolDeg) || LINE_AXIS_TOL_DEG_DESKTOP) * Math.PI / 180;
  const cos = Math.cos(tol);
  const cx = Math.abs(dx) / len, cy = Math.abs(dy) / len, cz = Math.abs(dz) / len;
  let axis = null, best = cos;
  if (cx >= best) { best = cx; axis = 'x'; }
  if (cy >= best) { best = cy; axis = 'y'; }
  if (cz >= best) { best = cz; axis = 'z'; }
  if (!axis) return { x: target.x, y: target.y, z: target.z, axis: null };
  if (axis === 'x') return { x: ax + dx, y: ay, z: az, axis };
  if (axis === 'y') return { x: ax, y: ay + dy, z: az, axis };
  return { x: ax, y: ay, z: az + dz, axis };
}

// Krotki opis etapow Olowka (do HUD/testow): rect -> adjust -> extrude.
export function pencilStages() { return ['rect', 'adjust', 'extrude']; }
