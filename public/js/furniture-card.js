// S489 (C5+C7): karta mebla do oferty — wymiary W×H×G, dekor frontu i blatu (z projektu), miniatura/placeholder
// oraz jedno zdanie „co zamawiam” po ludzku z modelu (szablon/parametry), a nie z surowych nazw płyt.
import * as store from './store.js';
import * as templates from './templates.js';
import { t, getLang } from './i18n.js';

const TOP_KINDS = ['blat', 'blat-monolith'];
const NON_FURNITURE_KINDS = ['blat', 'blat-monolith', 'cokol'];
const KITCHEN_KINDS = ['szafka', 'szafka-kuchenna', 'szuflady-kuchnia', 'szafka-pod-zlew', 'szafka-kosz', 'szafka-pod-piekarnik', 'szafka-cargo', 'szafka-narozna-128', 'szafka-narozna-128-lemans', 'szafka-narozna-128-magic', 'szafka-slepy', 'szafka-narozna', 'szafka-wiszaca', 'szafka-pod-okap'];

function vars(str, o) {
  let s = String(str == null ? '' : str);
  Object.keys(o || {}).forEach((k) => { s = s.split('{' + k + '}').join(String(o[k])); });
  return s;
}

function matName(id) {
  if (!id) return '';
  const md = store.materialDef ? store.materialDef(id) : null;
  return (md && md.name && md.id === id) ? md.name : (md ? (md.name || '') : '');
}

function roundMm(n) { return Math.round(Number(n) || 0); }

function elementDims(el) {
  if (!el) return null;
  const type = el.type;
  if (type === 'panel' || type === 'door') return { w: Number(el.width) || 0, h: Number(el.height) || 0, d: Number(el.thickness) || 18 };
  if (type === 'drawer') return { w: Number(el.width) || 0, h: Number(el.height) || 0, d: Number(el.frontThickness || el.thickness) || 18 };
  if (type === 'frame') return { w: Number(el.width) || 0, h: Number(el.height) || 0, d: Number(el.thickness || el.depth) || 18 };
  return null;
}

function rotHalfExtents(w, h, d, rx, ry, rz) {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  const r00 = cy * cz, r01 = -cy * sz, r02 = sy;
  const r10 = sx * sy * cz + cx * sz, r11 = -sx * sy * sz + cx * cz, r12 = -sx * cy;
  const r20 = -cx * sy * cz + sx * sz, r21 = cx * sy * sz + sx * cz, r22 = cx * cy;
  return [
    Math.abs(r00) * w / 2 + Math.abs(r01) * h / 2 + Math.abs(r02) * d / 2,
    Math.abs(r10) * w / 2 + Math.abs(r11) * h / 2 + Math.abs(r12) * d / 2,
    Math.abs(r20) * w / 2 + Math.abs(r21) * h / 2 + Math.abs(r22) * d / 2
  ];
}

// Wymiary gabarytowe grupy z geometrii elementów (fallback, gdy brak width/height/depth w parametrach).
function bboxDims(els) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity, any = false;
  (els || []).forEach((el) => {
    const dm = elementDims(el);
    if (!dm || !(dm.w > 0) || !(dm.h > 0)) return;
    const tr = el.transform || {};
    const he = rotHalfExtents(dm.w, dm.h, dm.d, Number(tr.rx) || 0, Number(tr.ry) || 0, Number(tr.rz) || 0);
    const x = Number(tr.x) || 0, y = Number(tr.y) || 0, z = Number(tr.z) || 0;
    minX = Math.min(minX, x - he[0]); maxX = Math.max(maxX, x + he[0]);
    minY = Math.min(minY, y - he[1]); maxY = Math.max(maxY, y + he[1]);
    minZ = Math.min(minZ, z - he[2]); maxZ = Math.max(maxZ, z + he[2]);
    any = true;
  });
  if (!any) return null;
  return { w: roundMm(maxX - minX), h: roundMm(maxY - minY), d: roundMm(maxZ - minZ) };
}

// Informacja o blacie w projekcie (z projektu: materiał + grubość z elementu blatu).
export function projectCountertop(elements, groups) {
  const els = Array.isArray(elements) ? elements : [];
  const grps = Array.isArray(groups) ? groups : [];
  const topGids = new Set();
  grps.forEach((g) => {
    const k = g && g.assembly && g.assembly.kind;
    if (TOP_KINDS.indexOf(k) >= 0) topGids.add(g.id);
  });
  const topEls = els.filter((e) => e && (e.isCountertop || (e.groupId && topGids.has(e.groupId)) || e.kitchenPart === 'countertop'));
  if (!topEls.length) return null;
  const e0 = topEls[0];
  const g0 = grps.find((g) => g.id === e0.groupId);
  const pr = (g0 && g0.assembly && g0.assembly.params) || {};
  const name = matName(e0.materialId || pr.materialId);
  const thickness = roundMm(e0.thickness || pr.thickness || 0) || null;
  return { name: name || '', thickness, materialId: e0.materialId || pr.materialId || null };
}

// Miniatura: jawny URL z grupy/opcji (render, ikonka sceny) → <img>; brak URL → placeholder z opisem.
export function cardImageUrl(group, opts, index) {
  const o = opts || {};
  const g = group || {};
  const cand = [];
  const add = (v) => { if (typeof v === 'string' && v.trim()) cand.push(v.trim()); };
  add(g.renderUrl); add(g.imageUrl); add(g.image); add(g.thumb); add(g.thumbnail); add(g.previewUrl); add(g.iconUrl);
  const as = g.assembly || {};
  add(as.renderUrl); add(as.imageUrl); add(as.image); add(as.thumb); add(as.previewUrl);
  if (o.images) {
    if (typeof o.images === 'string') add(o.images);
    else {
      add(o.images[g.id]); add(o.images[g.name]);
      if (Array.isArray(o.images) && o.images[index] != null) add(o.images[index]);
    }
  }
  add(o.renderUrl); add(o.imageUrl); add(o.thumb); add(o.thumbnail); add(o.previewUrl);
  for (const u of cand) {
    if (/^javascript:/i.test(u)) continue;
    if (/^(https?:|data:image\/|blob:|\/|\.\/|\.\.\/)/i.test(u)) return u;
    if (/^[A-Za-z0-9_\-./]+\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(u)) return u;
  }
  return '';
}

function pluralDrawer(n) {
  if (!(n > 0)) return '';
  if (getLang() === 'en') return vars(t(n === 1 ? 'offer.drawer1' : 'offer.drawer5'), { n });
  if (n === 1) return t('offer.drawer1');
  const d = n % 10, h = n % 100;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return vars(t('offer.drawer2'), { n });
  return vars(t('offer.drawer5'), { n });
}
function pluralDoor(n) {
  if (!(n > 0)) return '';
  return vars(t(n === 1 ? 'offer.door1' : 'offer.doorN'), { n });
}

function groupFeatures(group, els, kind, params) {
  const hasSections = Array.isArray(params.sections) && params.sections.length > 0;
  let drawers = 0, doors = 0;
  if (hasSections) {
    // Kreator mebla (mebel-generyczny): licz z modelu (moduły szuflad + skrzydła drzwi).
    params.sections.forEach((s) => {
      (s.modules || []).forEach((m) => { if (m && m.type === 'drawer') drawers += Math.max(1, Math.round(Number(m.count) || 1)); });
    });
    const ps = (params.doors && Array.isArray(params.doors.perSection)) ? params.doors.perSection : [];
    ps.forEach((d) => { doors += Math.max(0, Math.round(Number(d && d.count) || 0)); });
    if (doors === 0 && params.sliding && params.sliding.leaves) doors = Math.max(0, Math.round(Number(params.sliding.leaves) || 0));
  } else {
    const pd = Number(params.drawers);
    if (Number.isFinite(pd) && pd > 0) drawers = Math.round(pd);
    else drawers = (els || []).filter((e) => e && e.type === 'drawer' && !e.noFront && e.dimsV !== 2).length;
    const pdo = Number(params.doors);
    if (Number.isFinite(pdo) && pdo > 0) doors = Math.round(pdo);
    else doors = (els || []).filter((e) => e && e.type === 'door' && e.doorType !== 'sliding' && e.doorType !== 'pullout').length;
  }
  return { drawers, doors };
}

function frontDecorName(group, els, kind, params) {
  const direct = params.doorMaterialId || params.frontMaterialId || params.frontMaterial || (group && group.assembly && group.assembly.params && (group.assembly.params.doorMaterialId || group.assembly.params.frontMaterialId));
  if (direct) { const n = matName(direct); if (n) return n; }
  const fronts = (els || []).filter((e) => e && (e.type === 'door' || e.type === 'drawer'));
  for (const e of fronts) {
    const id = e.type === 'drawer' ? (e.frontMaterial || e.materialId) : e.materialId;
    const n = matName(id);
    if (n) return n;
  }
  const base = params.materialId || (els[0] && els[0].materialId);
  return matName(base) || '';
}

function assembleSentence(info) {
  const parts = [info.name + ' ' + info.w + 'x' + info.h];
  const dTxt = pluralDrawer(info.drawers);
  if (dTxt) parts.push(dTxt);
  const doorTxt = pluralDoor(info.doors);
  if (doorTxt) parts.push(doorTxt);
  if (info.frontDecor) parts.push(t('offer.frontWord') + ' ' + info.frontDecor);
  if (info.topThickness) parts.push(t('offer.topWord') + ' ' + info.topThickness + ' mm');
  else if (info.topDecor) parts.push(t('offer.topWord') + ' ' + info.topDecor);
  return parts.join(', ');
}

// Karty mebli do oferty: dane z modelu (grupy + assembly.params/kind + szablon), nigdy z nazw płyt.
export function furnitureCards(scope, opts) {
  const o = opts || {};
  const all = (store.state && Array.isArray(store.state.elements)) ? store.state.elements : [];
  const groups = (store.state && Array.isArray(store.state.groups)) ? store.state.groups : [];
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const inScope = (el) => !scopeSet || scopeSet.has(el.id);
  const elsInScope = all.filter(inScope);
  const top = projectCountertop(all, groups);
  const cards = [];
  const seen = new Set();
  groups.forEach((g, idx) => {
    if (!g || !g.id) return;
    if (scopeSet && !elsInScope.some((e) => e.groupId === g.id)) return;
    const els = all.filter((e) => e && e.groupId === g.id);
    if (!els.length) return;
    const kind = (g.assembly && g.assembly.kind) || '';
    if (NON_FURNITURE_KINDS.indexOf(kind) >= 0) return; // blat/cokół to nie mebel — blat jest dekorem na kartach
    const params = (g.assembly && g.assembly.params) || {};
    const solid = els.some((e) => e && ['panel', 'door', 'drawer', 'frame'].indexOf(e.type) >= 0);
    const isApplianceOnly = !solid && els.every((e) => e && (e.type === 'appliance' || e.type === 'model'));
    if (!solid && isApplianceOnly) return;
    if (!solid && !els.some((e) => e && e.type === 'panel')) return;
    seen.add(g.id);
    const tpl = kind && templates.getTemplate ? templates.getTemplate(kind) : null;
    const label = g.name || (tpl && typeof tpl.label === 'function' ? tpl.label() : '') || (kind ? t(kind) : '') || t('offer.generalFurniture');
    const bbox = bboxDims(els);
    const pw = Number(params.width), ph = Number(params.height), pd = Number(params.depth !== undefined ? params.depth : params.depthMm);
    const w = roundMm(pw > 0 ? pw : (bbox ? bbox.w : 0));
    const h = roundMm(ph > 0 ? ph : (bbox ? bbox.h : 0));
    const d = roundMm(pd > 0 ? pd : (bbox ? bbox.d : 0));
    const feat = groupFeatures(g, els, kind, params);
    const front = frontDecorName(g, els, kind, params);
    const isKitchen = !!g.kitchenRun || KITCHEN_KINDS.indexOf(kind) >= 0 || kind === '';
    let topDecor = '', topThickness = null;
    const isUpperCab = (kind === 'szafka-wiszaca' || kind === 'szafka-pod-okap');
    if (isKitchen && top && !isUpperCab) { topDecor = top.name; topThickness = top.thickness; }
    else if (params.topMaterialId) { topDecor = matName(params.topMaterialId); topThickness = roundMm(params.topThickness || 0) || null; }
    const imageUrl = cardImageUrl(g, o, cards.length);
    const info = {
      id: g.id, name: label, kind, icon: (tpl && tpl.icon) || '🛋',
      w, h, d, drawers: feat.drawers, doors: feat.doors,
      frontDecor: front, topDecor, topThickness,
      imageUrl,
      groupIndex: idx
    };
    info.description = assembleSentence(info);
    cards.push(info);
  });
  // Fallback: luźne elementy bez grup (np. pojedynczy mebel rysowany ręcznie) — karta całego projektu.
  if (!cards.length) {
    const loose = elsInScope.filter((e) => e && ['panel', 'door', 'drawer', 'frame'].indexOf(e.type) >= 0);
    if (loose.length) {
      const bbox = bboxDims(loose);
      const name = (store.state && store.state.name) || t('offer.generalFurniture');
      const kind = '';
      const params = {};
      const feat = groupFeatures(null, loose, kind, params);
      const front = frontDecorName(null, loose, kind, params);
      const info = {
        id: '', name, kind, icon: '🛋',
        w: bbox ? bbox.w : 0, h: bbox ? bbox.h : 0, d: bbox ? bbox.d : 0,
        drawers: feat.drawers, doors: feat.doors,
        frontDecor: front, topDecor: top ? top.name : '', topThickness: top ? top.thickness : null,
        imageUrl: cardImageUrl(null, o, 0), groupIndex: -1
      };
      info.description = assembleSentence(info);
      cards.push(info);
    }
  }
  return cards;
}

export default { furnitureCards, projectCountertop, cardImageUrl };
