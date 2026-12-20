import * as store from '../store.js';
import { t as tr } from '../i18n.js';

export const kind = 'blat';
export const icon = '▬';
export function label() { return tr('tpl.countertop'); }
export const defaults = {
  materialId: null, width: 2400, height: 840, depth: 620, thickness: 38,
  cutType: 'none', cutW: null, cutD: null, cutR: null, cutX: null, cutFront: 60,
  fartuch: false, fartuchH: 80, fartuchT: 18
};

// Domyślne wymiary wycięcia (mm) wg rodzaju: zlew 560×480, płyta indukcyjna 560×490, własne 500×400; promień 10.
export function cutoutDefaults(type) {
  if (type === 'hob') return { w: 560, h: 490, r: 10 };
  if (type === 'sink') return { w: 560, h: 480, r: 10 };
  if (type === 'custom') return { w: 500, h: 400, r: 10 };
  return null;
}

// Wycięcie w blacie: zwraca wymiary i położenie w układzie blatu:
// x = odległość środka wycięcia od lewej krawędzi (mm), front = odległość krawędzi wycięcia od frontu blatu (mm).
export function resolveCutout(p) {
  const type = (p && p.cutType) || 'none';
  if (type === 'none' || ['sink', 'hob', 'custom'].indexOf(type) < 0) return null;
  const def = cutoutDefaults(type);
  const cw = Math.max(20, Number(p.cutW) > 0 ? Number(p.cutW) : def.w);
  const cd = Math.max(20, Number(p.cutD) > 0 ? Number(p.cutD) : def.h);
  let r = (p.cutR === null || p.cutR === undefined || p.cutR === '') ? def.r : Number(p.cutR);
  if (!Number.isFinite(r)) r = def.r;
  r = Math.max(0, Math.min(r, Math.min(cw, cd) / 2 - 1));
  const W = Number(p.width) || 2400;
  const hasX = p.cutX !== null && p.cutX !== undefined && p.cutX !== '' && Number.isFinite(Number(p.cutX));
  const x = hasX ? Number(p.cutX) : W / 2;
  const hasFront = p.cutFront !== null && p.cutFront !== undefined && p.cutFront !== '' && Number.isFinite(Number(p.cutFront));
  const front = Math.max(0, hasFront ? Number(p.cutFront) : 60);
  return { type, w: cw, d: cd, r, x, front };
}

// Lista wycięć blatu: p.cutouts (wiele wycięć, np. zlew + płyta) albo pojedyncze p.cutType/p.cut*.
export function resolveCutouts(p) {
  if (p && Array.isArray(p.cutouts) && p.cutouts.length) {
    const W = Number(p.width) || 2400;
    const out = [];
    p.cutouts.forEach((c0) => {
      if (!c0) return;
      const type = c0.type || 'custom';
      if (['sink', 'hob', 'custom'].indexOf(type) < 0) return;
      const def = cutoutDefaults(type) || { w: 500, h: 400, r: 10 };
      const cw = Math.max(20, Number(c0.w) > 0 ? Number(c0.w) : def.w);
      const cd = Math.max(20, Number(c0.d) > 0 ? Number(c0.d) : def.h);
      let r = (c0.r === null || c0.r === undefined || c0.r === '') ? def.r : Number(c0.r);
      if (!Number.isFinite(r)) r = def.r;
      r = Math.max(0, Math.min(r, Math.min(cw, cd) / 2 - 1));
      const hasX = c0.x !== null && c0.x !== undefined && c0.x !== '' && Number.isFinite(Number(c0.x));
      const x = hasX ? Number(c0.x) : W / 2;
      const hasFront = c0.front !== null && c0.front !== undefined && c0.front !== '' && Number.isFinite(Number(c0.front));
      const front = Math.max(0, hasFront ? Number(c0.front) : 60);
      out.push({ type, w: cw, d: cd, r, x, front });
    });
    if (out.length) return out;
  }
  const one = resolveCutout(p);
  return one ? [one] : [];
}

// Marginesy wycięcia od krawędzi blatu (lewa, prawa, przód, tył) i najmniejszy z nich.
export function cutoutMargins(p) {
  const c = resolveCutout(p);
  if (!c) return null;
  const W = Number(p.width) || 0, D = Number(p.depth) || 0;
  const left = c.x - c.w / 2;
  const right = W - (c.x + c.w / 2);
  const front = c.front;
  const back = D - (c.front + c.d);
  return { left, right, front, back, min: Math.min(left, right, front, back) };
}

// Blat: pozioma płyta (szerokość × głębokość, grubość); height = wysokość montażu (środek płyty).
// Opcjonalnie: wycięcie (zlew / płyta indukcyjna / własne) + fartuch (listwa przyścienna) z tyłu blatu.
export function generate(_kind, p) {
  const matId = p.materialId || store.state.materials[0].id;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const t = Number(p.thickness) || 38;
  const w = Number(p.width) || 2400;
  const d = Number(p.depth) || 620;
  const y = p.height != null && p.height !== '' ? Number(p.height) : 840;
  const els = [];
  const top = {
    id: store.newId(), type: 'panel', name: tr('n.countertop'), width: w, height: d, thickness: t,
    materialId: matId, grain: 0, edgeBanding: ebAll,
    transform: { x: 0, y, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 }
  };
  top.isCountertop = true;
  const cuts = resolveCutouts(p);
  if (cuts.length) { top.cutout = cuts[0]; top.cutouts = cuts; }
  els.push(top);
  if (p.fartuch) {
    const fh = Math.max(20, Number(p.fartuchH) || 80);
    const ft = Math.max(8, Number(p.fartuchT) || 18);
    const f = {
      id: store.newId(), type: 'panel', name: tr('n.fartuch'), width: w, height: fh, thickness: ft,
      materialId: matId, grain: 0, edgeBanding: ebAll, fartuch: true,
      transform: { x: 0, y: y + t / 2 + fh / 2, z: -d / 2 + ft / 2, rx: 0, ry: 0, rz: 0 }
    };
    els.push(f);
  }
  return els;
}
