import * as store from './store.js';
import * as scene from './scene.js';
import * as THREE from 'three';
import * as templates from './templates.js';
import * as nlpGeometry from './nlp-geometry.js';
import { kitchenRunMembersOf } from './selection-hierarchy.js'; // S693: zaznaczanie hierarchiczne

// S283: pomocnicze zaznaczenia/przesuwania/obrotu dla komend i asystenta AI przeniesione 1:1 z public/app.js.

// --- pomocnicze dla komend / asystenta AI ---
export function selectionMoveIds() {
  const el = store.getEl(store.selectedId);
  if (!el) return [];
  // S574: zaznaczenie jak przy przeciaganiu: multiSelect -> wszystkie zaznaczone; grupa (pickedGroup) -> cala grupa; inaczej pojedynczy.
  const sel = [store.selectedId].concat(Array.isArray(store.multiSelect) ? store.multiSelect : []).filter(Boolean);
  const uniq = [];
  sel.forEach((id) => { if (uniq.indexOf(id) < 0 && store.getEl(id)) uniq.push(id); });
  if (uniq.length > 1) return uniq;
  if (store.selectionScope === 'kitchen' && el.groupId) { const rm = kitchenRunMembersOf(el, store.state.elements, store.state.groups).filter((x) => x && x.transform); if (rm.length > 1) return rm.map((x) => x.id); } // S693: cała kuchnia
  if (el.groupId && store.pickedGroup) {
    const gm = store.state.elements.filter((x) => x && x.groupId === el.groupId && x.transform);
    if (gm.length > 1) return gm.map((x) => x.id);
  }
  return [el.id];
}

export function translateSelection(dx, dy, dz) {
  const el = store.getEl(store.selectedId);
  if (!el) return 0;
  const ids = selectionMoveIds();
  const gids = new Set(); // S574: grupy ktorych czlonki sa przesuwane (grupa albo multiSelect)
  ids.forEach((id) => {
    const e = store.getEl(id);
    if (!e) return;
    if (e.groupId) gids.add(e.groupId);
    e.transform.x = store.round((e.transform.x || 0) + dx, 1);
    e.transform.y = store.round((e.transform.y || 0) + dy, 1);
    e.transform.z = store.round((e.transform.z || 0) + dz, 1);
  });
  gids.forEach((gid) => {
    const g = store.getGroup(gid);
    if (g && g.assembly && g.assembly.origin) {
      g.assembly.origin.x = store.round((g.assembly.origin.x || 0) + dx, 1);
      g.assembly.origin.y = store.round((g.assembly.origin.y || 0) + dy, 1);
      g.assembly.origin.z = store.round((g.assembly.origin.z || 0) + dz, 1);
    }
  });
  store.hooks.afterStateChange();
  return ids.length;
}

export function rotateSelectionBy(axis, deg) {
  const el = store.getEl(store.selectedId);
  if (!el || !isFinite(deg) || !deg) return false;
  const kitchenOn = store.selectionScope === 'kitchen' && !!el.groupId; // S693: obrót całej kuchni
  const gid = (!kitchenOn && el.groupId && store.pickedGroup) ? el.groupId : null;
  const grp = gid ? store.getGroup(gid) : null;
  const ax = ['x', 'y', 'z'].indexOf(String(axis || 'y').toLowerCase()) >= 0 ? String(axis || 'y').toLowerCase() : 'y';
  // Parametryczny zestaw: obrót wokół Y przez assembly.rotation (konwencja rotateElements jest odwrotna do transform.ry).
  if (grp && grp.assembly && ax === 'y') {
    grp.assembly.rotation = nlpGeometry.normalizeDeg((Number(grp.assembly.rotation) || 0) - deg);
    templates.updateAssemblyParams(gid, {});
    return true;
  }
  const ids = kitchenOn ? kitchenRunMembersOf(el, store.state.elements, store.state.groups).map((x) => x.id) : gid ? store.state.elements.filter((x) => x.groupId === gid).map((x) => x.id) : [el.id];
  const members = ids.map((id) => store.getEl(id)).filter(Boolean);
  if (!members.length) return false;
  store.pushUndo('Obrót');
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  if (members.length === 1) {
    const t = members[0].transform;
    if (ax === 'x') t.rx = (t.rx || 0) + rad;
    else if (ax === 'z') t.rz = (t.rz || 0) + rad;
    else t.ry = (t.ry || 0) + rad;
  } else {
    let cx = 0, cy = 0, cz = 0;
    members.forEach((m) => { cx += m.transform.x || 0; cy += m.transform.y || 0; cz += m.transform.z || 0; });
    cx /= members.length; cy /= members.length; cz /= members.length;
    members.forEach((m) => {
      const t = m.transform;
      if (ax === 'x') {
        const dy = (t.y || 0) - cy, dz = (t.z || 0) - cz;
        t.y = cy + dy * cos - dz * sin;
        t.z = cz + dy * sin + dz * cos;
        t.rx = (t.rx || 0) + rad;
      } else if (ax === 'z') {
        const dx = (t.x || 0) - cx, dy = (t.y || 0) - cy;
        t.x = cx + dx * cos - dy * sin;
        t.y = cy + dx * sin + dy * cos;
        t.rz = (t.rz || 0) + rad;
      } else {
        const dx = (t.x || 0) - cx, dz = (t.z || 0) - cz;
        t.x = cx + dx * cos + dz * sin;
        t.z = cz - dx * sin + dz * cos;
        t.ry = (t.ry || 0) + rad;
      }
    });
  }
  store.hooks.afterStateChange();
  return true;
}

export function elementBoxFor(el) {
  if (!el || !scene.elementGroups) return null;
  const g = scene.elementGroups.get(el.id);
  if (!g) return null;
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g);
  if (b.isEmpty()) return null;
  return { min: { x: b.min.x, y: b.min.y, z: b.min.z }, max: { x: b.max.x, y: b.max.y, z: b.max.z } };
}

export function boxForIds(ids) {
  let out = null;
  (ids || []).forEach((id) => {
    const el = store.getEl(id);
    if (!el) return;
    if (['confirmat', 'eccentric', 'through'].indexOf(el.type) >= 0) return;
    const b = elementBoxFor(el);
    if (!b) return;
    if (!out) out = { min: { x: b.min.x, y: b.min.y, z: b.min.z }, max: { x: b.max.x, y: b.max.y, z: b.max.z } };
    else {
      out.min.x = Math.min(out.min.x, b.min.x); out.min.y = Math.min(out.min.y, b.min.y); out.min.z = Math.min(out.min.z, b.min.z);
      out.max.x = Math.max(out.max.x, b.max.x); out.max.y = Math.max(out.max.y, b.max.y); out.max.z = Math.max(out.max.z, b.max.z);
    }
  });
  return out;
}

export function collectSceneBoxes(excludeIds) {
  const exclude = new Set(excludeIds || []);
  const out = [];
  const seenGroup = new Set();
  (store.state.groups || []).forEach((g) => {
    const members = store.state.elements.filter((e) => e.groupId === g.id && ['confirmat', 'eccentric', 'through'].indexOf(e.type) < 0);
    if (!members.length) return;
    seenGroup.add(g.id);
    if (members.some((e) => exclude.has(e.id))) return;
    const box = boxForIds(members.map((e) => e.id));
    if (box) out.push({ id: g.id, groupId: g.id, min: box.min, max: box.max });
  });
  store.state.elements.forEach((e) => {
    if (e.groupId) return;
    if (exclude.has(e.id)) return;
    if (['confirmat', 'eccentric', 'through'].indexOf(e.type) >= 0) return;
    const box = elementBoxFor(e);
    if (box) out.push({ id: e.id, groupId: null, min: box.min, max: box.max });
  });
  return out;
}

export function currentVisualFacingDeg(el) {
  if (!el) return 0;
  if (el.groupId && store.pickedGroup) {
    const g = store.getGroup(el.groupId);
    if (g && g.assembly && g.assembly.rotation != null) return nlpGeometry.normalizeDeg(-(Number(g.assembly.rotation) || 0));
    const members = store.state.elements.filter((x) => x.groupId === el.groupId && ['confirmat', 'eccentric', 'through'].indexOf(x.type) < 0);
    const m = members[0] || el;
    return nlpGeometry.normalizeDeg((((m.transform && m.transform.ry) || 0) * 180) / Math.PI);
  }
  return nlpGeometry.normalizeDeg((((el.transform && el.transform.ry) || 0) * 180) / Math.PI);
}

export function selectTargetByQuery(query) {
  const res = nlpGeometry.resolveTarget({
    elements: store.state.elements,
    groups: store.state.groups,
    query,
    selectedId: store.selectedId
  });
  if (!res || !res.ok) return res || { ok: false, error: 'not_found' };
  store.setMultiSelect([]);
  store.setPickedGroup(!!res.groupId);
  scene.setSelected(res.elementId);
  return res;
}
