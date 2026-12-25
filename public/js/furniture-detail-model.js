// Model danych okna „Szczegóły mebla” — czysta matematyka (bez three.js/DOM), testowalna w Node.
// Zbiera: cel (grupa mebla), gabaryty, wektory rozkładu (exploded), łączniki, wiercenia i części.
import { isConnType, connectorSpec } from './connectors.js';
import { confirmatSku, eccentricSku, throughSku } from './fitting-skus.js';
import { holeTypeLabel } from './drilling.js';
import { drawerDims } from './drawer-systems.js';
import { t } from './i18n.js';

// ---------- kwaterniony (zgodne z THREE.Euler 'XYZ') ----------
function eulerQuat(rx, ry, rz) {
  const c1 = Math.cos(rx / 2), c2 = Math.cos(ry / 2), c3 = Math.cos(rz / 2);
  const s1 = Math.sin(rx / 2), s2 = Math.sin(ry / 2), s3 = Math.sin(rz / 2);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
}
function qRot(q, v) {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const vx = v[0], vy = v[1], vz = v[2];
  const ix = qw * vx + qy * vz - qz * vy;
  const iy = qw * vy + qz * vx - qx * vz;
  const iz = qw * vz + qx * vy - qy * vx;
  const iw = -qx * vx - qy * vy - qz * vz;
  return [
    ix * qw + iw * -qx + iy * -qz - iz * -qy,
    iy * qw + iw * -qy + iz * -qx - ix * -qz,
    iz * qw + iw * -qz + ix * -qy - iy * -qx
  ];
}
function trOf(el) { const tr = (el && el.transform) || {}; return { x: tr.x || 0, y: tr.y || 0, z: tr.z || 0, rx: tr.rx || 0, ry: tr.ry || 0, rz: tr.rz || 0 }; }

// S209: domyślne ustawienia okna „Szczegóły mebla” (krawędzie ON niezależnie od trybu Mebel).
export const DETAIL_DEFAULTS = { edges: true, xray: false, connectors: false, dimensions: false, drills: false, view: '3d' };
function r1(v) { return Math.round(v * 10) / 10; }

// Wymiary lokalne elementu: X = szerokość, Y = wysokość, Z = głębokość/grubość.
export function elementDims(el) {
  if (!el) return { w: 0, h: 0, d: 0 };
  if (el.type === 'panel' || el.type === 'door') return { w: el.width || 0, h: el.height || 0, d: el.thickness || 18 };
  if (el.type === 'drawer') {
    if (el.dimsV === 2) {
      try { const dv = drawerDims(el); return { w: dv.frontW || 0, h: dv.frontH || 0, d: el.depth || 0 }; } catch (e) { /* fallback */ }
    }
    return { w: el.width || 0, h: el.height || 0, d: el.depth || 0 };
  }
  if (el.type === 'frame') return { w: el.width || 0, h: el.height || 0, d: el.depth || 18 };
  if (isConnType(el.type)) return { w: 14, h: 14, d: 14 };
  if (el.type === 'leg') { const dd = el.diameter || 40; return { w: dd, h: el.height || 100, d: dd }; }
  return { w: el.width || 0, h: el.height || 0, d: el.depth || 0 };
}

// AABB elementu w układzie świata (obrót wg transform.rx/ry/rz).
export function elementBox(el) {
  if (!el) return null;
  const { w, h, d } = elementDims(el);
  if (!(w > 0) && !(h > 0) && !(d > 0)) return null;
  const tr = trOf(el);
  const q = eulerQuat(tr.rx, tr.ry, tr.rz);
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const p = qRot(q, [sx * w / 2, sy * h / 2, sz * d / 2]);
    const x = p[0] + tr.x, y = p[1] + tr.y, z = p[2] + tr.z;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return {
    min: { x: minX, y: minY, z: minZ }, max: { x: maxX, y: maxY, z: maxZ },
    center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 },
    size: { x: maxX - minX, y: maxY - minY, z: maxZ - minZ }
  };
}

// Wspólny AABB mebla (bez łączników — łączniki są małe i nie powinny zmieniać gabarytów).
export function targetBox(members) {
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity, any = false;
  (members || []).forEach((el) => {
    if (!el || isConnType(el.type)) return;
    const b = elementBox(el);
    if (!b) return;
    any = true;
    if (b.min.x < minX) minX = b.min.x; if (b.max.x > maxX) maxX = b.max.x;
    if (b.min.y < minY) minY = b.min.y; if (b.max.y > maxY) maxY = b.max.y;
    if (b.min.z < minZ) minZ = b.min.z; if (b.max.z > maxZ) maxZ = b.max.z;
  });
  if (!any) return null;
  return {
    min: { x: minX, y: minY, z: minZ }, max: { x: maxX, y: maxY, z: maxZ },
    center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 },
    size: { x: maxX - minX, y: maxY - minY, z: maxZ - minZ }
  };
}

// Mebel dla zaznaczonego elementu: cała grupa (groupId) albo pojedynczy element.
export function furnitureTarget(elements, groups, selectedId) {
  const els = elements || [];
  const sel = els.find((e) => e && e.id === selectedId);
  if (!sel) return null;
  if (sel.groupId) {
    const members = els.filter((e) => e && e.groupId === sel.groupId);
    const group = (groups || []).find((g) => g && g.id === sel.groupId) || null;
    const kind = (group && group.assembly && group.assembly.kind) || null;
    return {
      groupId: sel.groupId, group, members, kind,
      name: (group && group.name) || sel.name || t('fd.furniture'),
      isGroup: true
    };
  }
  return { groupId: null, group: null, members: [sel], kind: null, name: sel.name || t('fd.furniture'), isGroup: false };
}

// Kierunek rozkładu elementu: oś o największym odchyleniu środka od środka mebla.
// Półki/poziome płyty w środku idą w górę. Fronty (drzwi/szuflady) do przodu.
function axisFromOffset(b, box, center, preferY) {
  const hx = Math.max(box.size.x, 1), hy = Math.max(box.size.y, 1), hz = Math.max(box.size.z, 1);
  const ox = (b.center.x - center.x) / hx;
  const oy = (b.center.y - center.y) / hy;
  const oz = (b.center.z - center.z) / hz;
  const ax = Math.abs(ox), ay = Math.abs(oy), az = Math.abs(oz);
  let axis = 'x', sign = ox >= 0 ? 1 : -1;
  if (preferY) {
    if (ay >= ax && ay >= az) { axis = 'y'; sign = oy >= 0 ? 1 : -1; }
    else if (ax >= az) { axis = 'x'; sign = ox >= 0 ? 1 : -1; }
    else { axis = 'z'; sign = oz >= 0 ? 1 : -1; }
  } else if (ay > ax && ay > az) { axis = 'y'; sign = oy >= 0 ? 1 : -1; }
  else if (ax >= az) { axis = 'x'; sign = ox >= 0 ? 1 : -1; }
  else { axis = 'z'; sign = oz >= 0 ? 1 : -1; }
  // dokładnie w środku osi → dodatni kierunek (stabilnie i deterministycznie)
  const used = axis === 'x' ? ox : (axis === 'y' ? oy : oz);
  if (Math.abs(used) < 0.02) sign = 1;
  return { axis, sign };
}

// Wektory rozkładu (mm) dla elementów mebla; factor 0..1 (0 = złożone, 1 = pełny rozkład).
// Zwraca mapę id elementu → {x,y,z}.
export function explodeOffsets(members, factor) {
  const f = Math.max(0, Math.min(1, Number(factor) || 0));
  const list = (members || []).filter(Boolean);
  const box = targetBox(list);
  const out = {};
  if (!box) return out;
  const center = box.center;
  const maxDim = Math.max(box.size.x, box.size.y, box.size.z, 1);
  const mag = Math.max(60, maxDim * 0.42);
  const boxes = new Map();
  list.forEach((el) => { boxes.set(el.id, elementBox(el)); });
  const solid = list.filter((el) => !isConnType(el.type) && boxes.get(el.id));
  // Półki (poziome płyty wewnątrz korpusu): naprzemiennie w górę/dół, żeby odsłonić wnętrze.
  const shelves = solid.filter((el) => {
    if (el.type !== 'panel') return false;
    const b = boxes.get(el.id);
    const t = el.thickness || 18;
    const oy = Math.abs(b.center.y - center.y) / Math.max(box.size.y, 1);
    const ox = Math.abs(b.center.x - center.x) / Math.max(box.size.x, 1);
    return b.size.y <= t + 2 && oy < 0.36 && ox < 0.36;
  }).sort((a, b) => boxes.get(b.id).center.y - boxes.get(a.id).center.y);
  const shelfSign = new Map();
  shelves.forEach((el, i) => shelfSign.set(el.id, i % 2 === 0 ? 1 : -1));
  const vecs = {};
  solid.forEach((el) => {
    const b = boxes.get(el.id);
    let v;
    if (el.type === 'door' || el.type === 'drawer') {
      // front do przodu (oś, na której front jest najbardziej wysunięty)
      const ox = b.center.x - center.x, oz = b.center.z - center.z;
      let axis = 'z', sign = oz >= -1e-6 ? 1 : -1;
      if (Math.abs(ox) > Math.abs(oz) * 1.5) { axis = 'x'; sign = ox >= 0 ? 1 : -1; }
      v = { x: 0, y: 0, z: 0 };
      v[axis] = sign * mag * 1.1;
    } else if (el.type === 'panel') {
      if (shelfSign.has(el.id)) {
        v = { x: 0, y: shelfSign.get(el.id) * mag, z: 0 };
      } else {
        const a = axisFromOffset(b, box, center, true);
        v = { x: 0, y: 0, z: 0 };
        v[a.axis] = a.sign * mag;
      }
    } else {
      const preferY = Math.abs(b.center.y - center.y) > 0.05 * box.size.y;
      const a = axisFromOffset(b, box, center, preferY);
      v = { x: 0, y: 0, z: 0 };
      v[a.axis] = a.sign * mag;
    }
    vecs[el.id] = v;
    out[el.id] = { x: v.x * f, y: v.y * f, z: v.z * f };
  });
  // łączniki jadą razem z najbliższą płytą/elementem (0.85× jego przesunięcia)
  list.forEach((el) => {
    if (!isConnType(el.type)) return;
    const b = boxes.get(el.id);
    if (!b) { out[el.id] = { x: 0, y: 0, z: 0 }; return; }
    let best = null, bestD = Infinity;
    solid.forEach((s) => {
      const sb = boxes.get(s.id);
      if (!sb) return;
      const d = Math.hypot(sb.center.x - b.center.x, sb.center.y - b.center.y, sb.center.z - b.center.z);
      if (d < bestD) { bestD = d; best = s; }
    });
    const v = (best && vecs[best.id]) || { x: 0, y: 0, z: 0 };
    out[el.id] = { x: v.x * 0.85 * f, y: v.y * 0.85 * f, z: v.z * 0.85 * f };
  });
  return out;
}

// Zbiorcza lista łączników mebla (typ, SKU, rozmiar, liczba).
export function connectorRows(members) {
  const map = new Map();
  (members || []).forEach((el) => {
    if (!el || !isConnType(el.type)) return;
    const spec = connectorSpec(el);
    let sku, label, dims;
    if (el.type === 'eccentric') {
      sku = eccentricSku(el.variant);
      label = t('hw.eccentric');
      dims = 'Ø' + spec.camDia + '×' + spec.camDepth + ' / tunel Ø' + spec.tunnelDia + '×' + spec.tunnelDepth + ' (krawędź) / śruba Ø' + spec.screwDia + '×' + spec.screwDepth + ' (lico) + 2× kołek Ø' + spec.dowels.dia + '×' + spec.dowels.len;
    } else if (el.type === 'through') {
      sku = throughSku(el.variant);
      label = t('hw.through');
      dims = 'M' + spec.boltDia + '×' + spec.length + ' (Ø' + spec.holeDia + ')';
    } else {
      sku = confirmatSku();
      label = t('hw.confirmat');
      dims = 'Ø9,5 Hex 4 / Ø7×50 (otwór Ø8 + Ø5×34)';
    }
    const key = el.type + '|' + sku;
    if (!map.has(key)) map.set(key, { type: el.type, sku, name: label, dims, count: 0 });
    map.get(key).count++;
  });
  return Array.from(map.values()).sort((a, b) => {
    if (a.type !== b.type) return a.type < b.type ? -1 : 1;
    return a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0;
  });
}

// Położenie otworu w lokalnym układzie elementu (płyta/drzwi): [x,y,z] względem środka elementu.
export function holeLocalPoint(el, hole) {
  if (!el || !hole) return null;
  if (el.type !== 'panel' && el.type !== 'door') return null;
  const w = el.width || 0, h = el.height || 0, t = el.thickness || 18;
  const x = (hole.x != null ? hole.x : 0) - w / 2;
  const y = (hole.y != null ? hole.y : 0) - h / 2;
  if (hole.side === 'face') return [x, y, (hole.faceSign || 1) * (t / 2 + 2)];
  const z = Number.isFinite(hole.z) ? hole.z : 0;
  return [x, y, z];
}

// Punkty otworów szuflady (front/boki/tył/dno) w lokalnym układzie elementu szuflady (jak w scene.js).
export function drawerHolePoints(el, d) {
  const out = [];
  if (!d || !d.drawer || el.dimsV !== 2) return out;
  let dv;
  try { dv = drawerDims(el); } catch (e) { return out; }
  const fW = dv.frontW, fH = dv.frontH, sH = dv.sideH, sD = dv.boxDepth, sT = dv.sideT;
  const yB = -fH / 2 + 22;
  const push = (arr, fn) => (arr || []).forEach((h) => { if (!h || !(h.dia > 0)) return; const p = fn(h); if (p) out.push({ hole: h, pos: p }); });
  push(d.drawer.front, (h) => [h.x - fW / 2, h.y - fH / 2, -1]);
  for (const [key, sx] of [['side1', -1], ['side2', 1]]) {
    push(d.drawer[key], (h) => [sx * (dv.boxOuterW / 2 - sT / 2), yB + h.y - sH / 2, -h.x]);
  }
  push(d.drawer.back, (h) => [h.x - dv.backW / 2, yB + dv.bottomT + h.y - dv.backH / 2, -sD + sT / 2]);
  push(d.drawer.bottom, (h) => [h.x - dv.bottomW / 2, yB + dv.bottomT / 2, -h.y]);
  return out;
}

// S209: punkt w lokalnym układzie elementu (środek = środek płyty) → układ świata mebla.
// Otwór jest wywiercony w płycie, więc musi przejść przez ten sam obrót co płyta (boki: ry=90°, dno/wierzch: rx=-90°).
export function elementLocalToWorld(el, p) {
  if (!el || !p) return null;
  const tr = trOf(el);
  const r = qRot(eulerQuat(tr.rx, tr.ry, tr.rz), p);
  return [r[0] + tr.x, r[1] + tr.y, r[2] + tr.z];
}

// Markery otworów do podglądu 3D: [{ elId, type, dia, depth, pos:[x,y,z] }] w lokalnym układzie elementu.
// UWAGA: to układ płyty (środek w zerze, X w prawo, Y w górę, Z na lico) — w podglądzie trzeba je podpiąć
// pod węzeł z obrotem elementu (nie pod nieobróconą kotwicę) i ewentualnie obrócić do świata.
export function drillingMarkers(drillMap, members) {
  const out = [];
  (members || []).forEach((el) => {
    if (!el) return;
    const d = drillMap && drillMap[el.id];
    if (!d) return;
    if (el.type === 'drawer') {
      drawerHolePoints(el, d).forEach(({ hole, pos }) => out.push({ elId: el.id, type: hole.type, dia: hole.dia, depth: hole.depth, pos }));
      return;
    }
    (d.whole || []).forEach((hole) => {
      if (!hole || !(hole.dia > 0)) return;
      const pos = holeLocalPoint(el, hole);
      if (pos) out.push({ elId: el.id, type: hole.type, dia: hole.dia, depth: hole.depth, pos });
    });
  });
  return out;
}

// Podsumowanie wierceń: { total, rows: [{ type, label, dia, depth, count }] }.
export function holeSummary(drillMap, members, lang) {
  const map = new Map();
  let total = 0;
  const addHole = (h) => {
    if (!h || !(h.dia > 0)) return;
    const dia = r1(h.dia || 0);
    const depth = r1(h.depth || 0);
    const key = h.type + '|' + dia + '|' + depth;
    if (!map.has(key)) map.set(key, { type: h.type, label: holeTypeLabel(h.type, lang || 'pl'), dia, depth, count: 0 });
    map.get(key).count++;
    total++;
  };
  (members || []).forEach((el) => {
    const d = drillMap && drillMap[el.id];
    if (!d) return;
    if (d.drawer && Array.isArray(d.drawer.front)) {
      ['front', 'side1', 'side2', 'back', 'bottom'].forEach((k) => (d.drawer[k] || []).forEach(addHole));
    } else {
      (d.whole || []).forEach(addHole);
    }
  });
  const rows = Array.from(map.values()).sort((a, b) => {
    if (a.type !== b.type) return a.type < b.type ? -1 : 1;
    return (b.dia - a.dia) || (b.depth - a.depth);
  });
  return { total, rows };
}

// Grupuje wiersze BOM (części mebla) wg wymiarów/materiału/nazwy + podsumowanie ilości i powierzchni.
export function groupPartRows(rows) {
  const map = new Map();
  let totalArea = 0;
  (rows || []).forEach((r) => {
    if (!r || r.w == null) return;
    const key = [r.elType || r.kind || '', r.name, r.w, r.h, r.t, r.mat, r.grain || '', r.edges || ''].join('|');
    if (map.has(key)) {
      map.get(key).qty++;
    } else {
      map.set(key, { name: r.name, kind: r.kind || r.elType || '', w: r.w, h: r.h, t: r.t, mat: r.mat || '?', grain: r.grain || '', edges: r.edges || '', qty: 1 });
    }
  });
  const list = Array.from(map.values());
  list.forEach((x) => { x.area = (x.w * x.h * x.qty) / 1e6; totalArea += x.area; });
  const totalQty = list.reduce((s, x) => s + x.qty, 0);
  return { rows: list, totalQty, totalArea: Math.round(totalArea * 1000) / 1000 };
}
