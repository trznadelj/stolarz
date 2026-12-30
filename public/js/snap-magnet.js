// S339: magnes (inference/snap) przy przesuwaniu plyt wzdluz krawedzi, lic i srodkow innych plyt.
// Czyste funkcje (bez THREE/DOM) - latwe do testow; integracja w interaction.js.
export const SNAP_AXES = ['x', 'y', 'z'];
export const MAGNET_TYPES = ['panel', 'door', 'drawer', 'frame'];
export const CONNECTION_TYPES = ['confirmat', 'eccentric', 'through'];

const KIND_RANK = { face: 0, edge: 1, center: 2 };

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Odleglosc miedzy dwiema brylami wzdluz osi (dodatnia = przerwa, ujemna = nachodzenie).
export function axisGap(a, b, axis) {
  return Math.max(a.min[axis] - b.max[axis], b.min[axis] - a.max[axis]);
}

export function boxesGap(a, b) {
  return Math.max(axisGap(a, b, 'x'), axisGap(a, b, 'y'), axisGap(a, b, 'z'));
}

// Czy bryly stykaja sie (na kazdej osi przerwa <= tol; nachodzenie tez jest stykiem).
export function boxesTouch(a, b, tol) {
  const t = tol == null ? 1 : tol;
  return SNAP_AXES.every((ax) => axisGap(a, b, ax) <= t);
}

export function overlapSpan(a, b, axis) {
  const min = Math.max(a.min[axis], b.min[axis]);
  const max = Math.min(a.max[axis], b.max[axis]);
  return { min, max, len: Math.max(0, max - min) };
}

function axisCenter(box, axis) {
  return (box.min[axis] + box.max[axis]) / 2;
}

// Kandydujace przyciagniecia jednej osi ruchomej bryly do bryly celu.
export function axisCandidates(movingBox, targetBox, axis, targetId) {
  const mMin = movingBox.min[axis], mMax = movingBox.max[axis];
  const tMin = targetBox.min[axis], tMax = targetBox.max[axis];
  const defs = [
    { moving: 'max', target: 'min', kind: 'face', m: mMax, t: tMin },
    { moving: 'min', target: 'max', kind: 'face', m: mMin, t: tMax },
    { moving: 'min', target: 'min', kind: 'edge', m: mMin, t: tMin },
    { moving: 'max', target: 'max', kind: 'edge', m: mMax, t: tMax },
    { moving: 'center', target: 'center', kind: 'center', m: axisCenter(movingBox, axis), t: axisCenter(targetBox, axis) }
  ];
  return defs.map((d) => ({
    axis,
    delta: d.t - d.m,
    kind: d.kind,
    moving: d.moving,
    target: d.target,
    targetId: targetId == null ? null : targetId,
    at: d.t,
    targetBox
  }));
}

export function axisGapAfter(movingBox, targetBox, axis, delta) {
  const min = movingBox.min[axis] + delta;
  const max = movingBox.max[axis] + delta;
  return Math.max(min - targetBox.max[axis], targetBox.min[axis] - max);
}

// Wybor najlepszego kandydata na os: najmniejsze |delta| w progu (przy remisie: lico przed krawedzia/srodkiem).
export function chooseAxisSnap(movingBox, targets, axis, opts) {
  const o = opts || {};
  const threshold = Math.max(0, o.threshold == null ? 12 : o.threshold);
  if (!(threshold > 0)) return null;
  const prev = o.prev && o.prev[axis] && o.prev[axis].targetId != null ? o.prev[axis] : null;
  let best = null;
  let bestScore = Infinity;
  (targets || []).forEach((tgt) => {
    if (!tgt || !tgt.box) return;
    if (o.excludeTargetId && tgt.id === o.excludeTargetId) return;
    const sticky = !!(prev && prev.targetId === tgt.id);
    axisCandidates(movingBox, tgt.box, axis, tgt.id).forEach((c) => {
      const limit = sticky && (prev.kind == null || prev.kind === c.kind) ? threshold * 1.2 : threshold;
      if (Math.abs(c.delta) > limit) return;
      const delta = clamp(c.delta, -limit, limit);
      const score = Math.abs(delta) + (KIND_RANK[c.kind] || 0) * 0.001;
      if (score < bestScore) {
        bestScore = score;
        best = {
          axis: c.axis, delta, kind: c.kind, moving: c.moving, target: c.target,
          targetId: c.targetId, at: c.at, targetBox: tgt.box,
          gap: axisGapAfter(movingBox, tgt.box, axis, delta),
          distance: Math.max(0, axisGapAfter(movingBox, tgt.box, axis, delta))
        };
      }
    });
  });
  return best;
}

// Glowna funkcja: dla ruchomej bryly zwraca poprawki dx/dy/dz i informacje o przyciagnieciach.
export function computeSnap(movingBox, targets, opts) {
  const o = opts || {};
  const axes = (o.axes || SNAP_AXES).filter((a) => SNAP_AXES.indexOf(a) >= 0);
  const threshold = o.threshold == null ? 12 : o.threshold;
  const out = {
    dx: 0, dy: 0, dz: 0,
    axes: {},
    box: {
      min: { x: movingBox ? movingBox.min.x : 0, y: movingBox ? movingBox.min.y : 0, z: movingBox ? movingBox.min.z : 0 },
      max: { x: movingBox ? movingBox.max.x : 0, y: movingBox ? movingBox.max.y : 0, z: movingBox ? movingBox.max.z : 0 }
    },
    snapped: false, contact: false, distance: 0, kind: null, labelKey: 'snap.magnetAlign', targetIds: []
  };
  if (!movingBox || !targets || !targets.length || !(threshold > 0) || !axes.length) return out;
  axes.forEach((axis) => {
    const s = chooseAxisSnap(movingBox, targets, axis, { threshold, prev: o.prev });
    if (!s) return;
    out.axes[axis] = s;
    out['d' + axis] = s.delta;
    out.snapped = true;
  });
  if (!out.snapped) return out;
  SNAP_AXES.forEach((axis) => {
    out.box.min[axis] = movingBox.min[axis] + out['d' + axis];
    out.box.max[axis] = movingBox.max[axis] + out['d' + axis];
  });
  const tol = o.contactTol == null ? 1 : o.contactTol;
  let contact = false;
  let minGap = Infinity;
  const kinds = [];
  const ids = [];
  Object.keys(out.axes).forEach((axis) => {
    const s = out.axes[axis];
    s.gap = axisGapAfter(movingBox, s.targetBox, axis, s.delta);
    s.distance = Math.max(0, s.gap);
    if (s.gap < minGap) minGap = s.gap;
    kinds.push(s.kind);
    if (s.targetId != null && ids.indexOf(s.targetId) < 0) ids.push(s.targetId);
    if (s.kind === 'face' && boxesTouch(out.box, s.targetBox, tol)) contact = true;
  });
  out.contact = contact;
  out.distance = Number.isFinite(minGap) ? Math.max(0, minGap) : 0;
  out.kind = kinds.indexOf('face') >= 0 ? 'face' : (kinds.indexOf('edge') >= 0 ? 'edge' : 'center');
  out.labelKey = contact ? 'snap.magnetFlush' : 'snap.magnetAlign';
  out.targetIds = ids;
  return out;
}

// Zrodla przyciagania: bryly innych elementow (bez przeciaganych, lacznikow, plaskich dywanow itp.).
export function collectSnapTargets(elements, draggedIds, boxOf, opts) {
  const o = opts || {};
  const skip = draggedIds instanceof Set ? draggedIds : new Set(draggedIds || []);
  const types = o.types || MAGNET_TYPES;
  const out = [];
  (elements || []).forEach((e) => {
    if (!e || !e.id || skip.has(e.id)) return;
    if (CONNECTION_TYPES.indexOf(e.type) >= 0 || types.indexOf(e.type) < 0) return;
    if (e.type === 'model' && e.flat) return;
    if (e.noCollide && o.includeNoCollide !== true) return;
    const box = typeof boxOf === 'function' ? boxOf(e.id) : null;
    if (!box || !box.min || !box.max) return;
    if (typeof box.isEmpty === 'function' && box.isEmpty()) return;
    out.push({ id: e.id, box, type: e.type, groupId: e.groupId || null });
  });
  return out;
}

// Linie/punkty podswietlenia dla wyniku computeSnap (dane czyste; rysuje snap-magnet-guide.js).
export function describeGuides(snap) {
  const res = { lines: [], points: [] };
  if (!snap || !snap.snapped || !snap.axes || !snap.box) return res;
  const B = snap.box;
  Object.keys(snap.axes).forEach((axis) => {
    const s = snap.axes[axis];
    const T = s.targetBox;
    const others = SNAP_AXES.filter((a) => a !== axis);
    const centers = {};
    const overlaps = others.map((a) => {
      const ov = T ? overlapSpan(B, T, a) : { min: 0, max: 0, len: 0 };
      centers[a] = ov.len > 1 ? (ov.min + ov.max) / 2 : (B.min[a] + B.max[a]) / 2;
      return { axis: a, ov };
    }).sort((p, q) => q.ov.len - p.ov.len);
    const dir = overlaps[0];
    const perp = overlaps[1];
    const fixed = {};
    fixed[axis] = s.at;
    fixed[dir.axis] = centers[dir.axis];
    fixed[perp.axis] = centers[perp.axis];
    const spanMin = dir.ov.len > 1 ? dir.ov.min : B.min[dir.axis];
    const spanMax = dir.ov.len > 1 ? dir.ov.max : B.max[dir.axis];
    const from = Object.assign({}, fixed); from[dir.axis] = spanMin;
    const to = Object.assign({}, fixed); to[dir.axis] = spanMax;
    res.lines.push({ axis, from, to, kind: s.kind });
    res.points.push({ x: fixed.x, y: fixed.y, z: fixed.z, axis, kind: s.kind });
  });
  return res;
}

// Prog przyciagania w mm zalezny od skali widoku (px * mm/px), ograniczony [min..max].
export function thresholdForPixels(worldPerPixel, px, min, max) {
  const lo = min == null ? 3 : min;
  const hi = max == null ? 30 : max;
  const t = (worldPerPixel || 0) * (px == null ? 12 : px);
  if (!(t > 0)) return lo;
  return clamp(t, lo, hi);
}

// Styk dwoch brylek: os licowania, kierunek "od grubszej do cienszej" i punkt (srodek styku).
export function contactInfo(aBox, bBox, tol) {
  if (!aBox || !bBox || !boxesTouch(aBox, bBox, tol == null ? 1 : tol)) return null;
  const gaps = SNAP_AXES.map((axis) => ({
    axis,
    gap: axisGap(aBox, bBox, axis),
    ov: overlapSpan(aBox, bBox, axis)
  }));
  const face = gaps.reduce((best, g) => (g.gap > best.gap ? g : best), gaps[0]);
  const tolV = tol == null ? 1 : tol;
  if (face.gap < -tolV) return null; // glebokie nachodzenie to nie styk
  const joint = gaps.reduce((best, g) => (g.ov.len > best.ov.len ? g : best), gaps[0]);
  const pos = {};
  SNAP_AXES.forEach((ax) => {
    if (ax === face.axis) {
      const aMax = aBox.max[ax], aMin = aBox.min[ax], bMax = bBox.max[ax], bMin = bBox.min[ax];
      pos[ax] = (Math.abs(aMax - bMin) <= Math.abs(bMax - aMin)) ? (aMax + bMin) / 2 : (bMax + aMin) / 2;
    } else if (ax === joint.axis) {
      pos[ax] = (joint.ov.min + joint.ov.max) / 2;
    } else {
      pos[ax] = (aBox.min[ax] + aBox.max[ax] + bBox.min[ax] + bBox.max[ax]) / 4;
    }
  });
  const aExt = aBox.max[face.axis] - aBox.min[face.axis];
  const bExt = bBox.max[face.axis] - bBox.min[face.axis];
  const aC = axisCenter(aBox, face.axis);
  const bC = axisCenter(bBox, face.axis);
  let dirSign;
  if (aExt <= bExt) dirSign = aC >= bC ? 1 : -1;
  else dirSign = bC >= aC ? 1 : -1;
  return { axis: face.axis, joint: joint.axis, dirSign, pos, gap: face.gap, face: face.axis };
}

function pairKey(a, b) {
  return String(a) < String(b) ? a + '|' + b : b + '|' + a;
}

// Pary stykajacych sie plyt z udzialem przeciaganych elementow (pomija tylko istniejace laczniki).
// S350: pary w tej samej grupie są wykrywane — auto-Połączenie działa też po kreatorze/S338.
export function contactPairs(movedIds, elements, boxOf, opts) {
  const o = opts || {};
  const moved = movedIds instanceof Set ? movedIds : new Set(movedIds || []);
  const tol = o.tol == null ? 1 : o.tol;
  const types = o.types || ['panel'];
  const connected = new Set();
  (o.existing || []).forEach((c) => {
    if (!c || !Array.isArray(c.panelIds)) return;
    const ids = c.panelIds.filter(Boolean);
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) connected.add(pairKey(ids[i], ids[j]));
    }
  });
  const list = elements || [];
  const out = [];
  list.forEach((a) => {
    if (!a || !moved.has(a.id) || types.indexOf(a.type) < 0) return;
    list.forEach((b) => {
      if (!b || b.id === a.id || types.indexOf(b.type) < 0) return;
      if (moved.has(b.id)) return; // S350: oba przeciągane — względne położenie się nie zmienia, to nie nowy styk
      if (connected.has(pairKey(a.id, b.id))) return;
      const ab = typeof boxOf === 'function' ? boxOf(a.id) : null;
      const bb = typeof boxOf === 'function' ? boxOf(b.id) : null;
      const info = contactInfo(ab, bb, tol);
      if (!info) return;
      out.push(Object.assign({ a: a.id, b: b.id, aBox: ab, bBox: bb }, info));
    });
  });
  return out;
}
