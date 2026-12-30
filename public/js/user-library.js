// Biblioteka użytkownika — zapis zaznaczonego mebla (grupy/elementów) jako szablonu
// w localStorage, eksport/import biblioteki do JSON i wstawianie z powrotem do projektu.
import * as store from './store.js';
import { t } from './i18n.js';
import { r1Zero as r1 } from './util.js';
import { readJson, writeJson } from './storage.js';

export const STORAGE_KEY = 'stolarz_user_library_v1';
export const MAX_ITEMS = 60;

function readRaw() {
  const raw = readJson(STORAGE_KEY, [], undefined);
  return Array.isArray(raw) ? raw : [];
}
function writeRaw(list) {
  return writeJson(STORAGE_KEY, list, undefined);
}

// S343: materiały używane przez elementy zapisanego mebla (definicje, żeby po wstawieniu
// w innym projekcie elementy nie wskazywały na nieistniejący materiał).
function sanitizeMaterials(raw) {
  const out = [];
  if (!Array.isArray(raw)) return out;
  const seen = new Set();
  raw.forEach((m) => {
    if (!m || typeof m !== 'object') return;
    const id = String(m.id || '').trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    const c = store.clone(m);
    c.id = id;
    out.push(c);
  });
  return out.slice(0, 64);
}

// S343: okucia dodane ręcznie (store.state.hardware) — zapisujemy typ + liczbę sztuk.
function sanitizeHardware(raw) {
  const byType = new Map();
  if (!Array.isArray(raw)) return [];
  raw.forEach((h) => {
    if (!h || typeof h !== 'object') return;
    const type = String(h.type || '').trim().slice(0, 40);
    const count = Math.max(0, Math.round(Number(h.count) || 0));
    if (!type || count <= 0) return;
    byType.set(type, (byType.get(type) || 0) + count);
  });
  const out = [];
  byType.forEach((count, type) => out.push({ type, count }));
  return out.slice(0, 48);
}

// Przybliżone wymiary gabarytowe (mm) zaznaczenia — na podstawie położenia i wymiarów elementów.
export function computeDims(elements) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  (elements || []).forEach((el) => {
    if (!el) return;
    const tr = el.transform || {};
    const x = Number(tr.x) || 0, y = Number(tr.y) || 0, z = Number(tr.z) || 0;
    const w = Number(el.width) || 0, h = Number(el.height) || 0, d = Number(el.depth != null ? el.depth : el.thickness) || 0;
    const rx = Number(tr.rx) || 0, ry = Number(tr.ry) || 0, rz = Number(tr.rz) || 0;
    const cRy = Math.abs(Math.cos(ry)), sRy = Math.abs(Math.sin(ry));
    const cRx = Math.abs(Math.cos(rx)), sRx = Math.abs(Math.sin(rx));
    // połowa rozmiaru wzdłuż osi świata (z uwzględnieniem obrotów w przybliżeniu)
    const hx = 0.5 * (cRy * w + sRy * d);
    const hz = 0.5 * (sRy * w + cRy * d);
    const hy = 0.5 * (cRx * h + sRx * d);
    minX = Math.min(minX, x - hx); maxX = Math.max(maxX, x + hx);
    minY = Math.min(minY, y - hy); maxY = Math.max(maxY, y + hy);
    minZ = Math.min(minZ, z - hz); maxZ = Math.max(maxZ, z + hz);
  });
  if (!isFinite(minX)) return { w: 0, h: 0, d: 0 };
  const r = (v) => Math.max(1, Math.round(v));
  return { w: r(maxX - minX), h: r(maxY - minY), d: r(maxZ - minZ) };
}

function sanitizeItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const elsRaw = Array.isArray(raw.elements) ? raw.elements : [];
  const elements = [];
  const idxMap = [];
  elsRaw.forEach((e, oldIdx) => {
    if (!e || typeof e !== 'object' || typeof e.type !== 'string') return;
    const c = store.clone(e);
    delete c.id;
    delete c.groupId;
    if (!c.transform || typeof c.transform !== 'object') c.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
    ['x', 'y', 'z', 'rx', 'ry', 'rz'].forEach((k) => { c.transform[k] = Number(c.transform[k]) || 0; });
    if (c.groupIndex != null && !Number.isInteger(c.groupIndex)) delete c.groupIndex;
    idxMap[oldIdx] = elements.length;
    elements.push(c);
  });
  if (!elements.length) return null;
  // S343: łączniki/okucia wskazują pary płyt przez panelIdx (indeksy w tablicy elements),
  // bo id elementów nie są zapisywane — po wstawieniu indeksy zamieniamy na nowe id.
  elements.forEach((e) => {
    delete e.panelIds; // stare, wiszące id (z wcześniejszych zapisów)
    if (!Array.isArray(e.panelIdx)) { delete e.panelIdx; return; }
    const mapped = [];
    e.panelIdx.forEach((pi) => {
      const ni = Number.isInteger(pi) ? idxMap[pi] : undefined;
      if (ni != null && ni >= 0 && ni < elements.length && mapped.indexOf(ni) < 0) mapped.push(ni);
    });
    if (mapped.length) e.panelIdx = mapped; else delete e.panelIdx;
  });
  const name = String(raw.name || t('userlib.defaultName') || 'Mój mebel').trim().slice(0, 120) || 'Mój mebel';
  const groups = [];
  if (Array.isArray(raw.groups)) {
    raw.groups.forEach((g) => {
      if (!g || typeof g !== 'object') return;
      const asm = (g.assembly && typeof g.assembly === 'object' && g.assembly.kind) ? { kind: String(g.assembly.kind), params: store.clone(g.assembly.params || {}) } : null;
      groups.push({
        name: String(g.name || name).slice(0, 120),
        assembly: asm,
        origin: g.origin && typeof g.origin === 'object' ? { x: Number(g.origin.x) || 0, y: Number(g.origin.y) || 0, z: Number(g.origin.z) || 0 } : null,
        rotation: Number(g.rotation) || 0
      });
    });
  }
  elements.forEach((e) => { if (e.groupIndex != null && !(e.groupIndex >= 0 && e.groupIndex < groups.length)) delete e.groupIndex; });
  const dims = (raw.dims && Number(raw.dims.w) > 0 && Number(raw.dims.h) > 0 && Number(raw.dims.d) > 0)
    ? { w: Math.round(Number(raw.dims.w)), h: Math.round(Number(raw.dims.h)), d: Math.round(Number(raw.dims.d)) }
    : computeDims(elements);
  const materials = sanitizeMaterials(raw.materials);
  const hardware = sanitizeHardware(raw.hardware);
  return {
    id: String(raw.id || ('u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7))),
    name,
    icon: String(raw.icon || '🪑'),
    kind: 'user',
    createdAt: Number(raw.createdAt) || Date.now(),
    dims,
    elements,
    groups,
    materials,
    hardware
  };
}

export function listUserTemplates() {
  const out = [];
  readRaw().forEach((raw) => { const it = sanitizeItem(raw); if (it) out.push(it); });
  return out;
}

export function getUserTemplate(id) {
  return listUserTemplates().find((it) => it.id === id) || null;
}

function writeList(list) {
  const clean = [];
  list.forEach((raw) => { const it = sanitizeItem(raw); if (it) clean.push(it); });
  while (clean.length > MAX_ITEMS) clean.shift();
  return writeRaw(clean) ? clean : null;
}

function newItemId(existing) {
  const ids = new Set((existing || []).map((x) => x.id));
  let id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  while (ids.has(id)) id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  return id;
}

// Zapisuje zaznaczony mebel (zaznaczenie + całe grupy, jak w scopeIds('selection')).
// Zwraca zapisany element biblioteki albo null (brak zaznaczenia / brak pamięci).
export function saveSelection(name) {
  if (!store.state || !Array.isArray(store.state.elements)) return null;
  const scope = store.scopeIds ? store.scopeIds('selection') : null;
  const els = store.state.elements.filter((e) => e && scope && scope.has(e.id));
  if (!els.length) return null;
  const groupIds = [];
  els.forEach((e) => { if (e.groupId && groupIds.indexOf(e.groupId) < 0 && store.getGroup && store.getGroup(e.groupId)) groupIds.push(e.groupId); });
  let label = name ? String(name).trim() : '';
  if (!label && groupIds.length === 1) { const g = store.getGroup(groupIds[0]); if (g && g.name) label = g.name; }
  if (!label) label = t('userlib.defaultName') || 'Mój mebel';
  const dims = computeDims(els);
  const xs = els.map((e) => Number(e.transform && e.transform.x) || 0);
  const zs = els.map((e) => Number(e.transform && e.transform.z) || 0);
  const cx = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2;
  const cz = (Math.min.apply(null, zs) + Math.max.apply(null, zs)) / 2;
  const srcIdx = new Map(els.map((e, i) => [e.id, i]));
  const savedEls = els.map((e) => {
    const c = store.clone(e);
    delete c.id;
    delete c.groupId;
    // S343: pary płyt łącznika zapisujemy jako indeksy (panelIdx) — id płyt nie są zapisywane.
    delete c.panelIds;
    if (Array.isArray(e.panelIds)) {
      const idxs = [];
      e.panelIds.forEach((pid) => {
        const pi = srcIdx.get(pid);
        if (pi != null && idxs.indexOf(pi) < 0) idxs.push(pi);
      });
      if (idxs.length) c.panelIdx = idxs;
    }
    if (c.transform) {
      c.transform.x = r1((Number(c.transform.x) || 0) - cx);
      c.transform.y = r1(Number(c.transform.y) || 0);
      c.transform.z = r1((Number(c.transform.z) || 0) - cz);
    }
    const gi = e.groupId ? groupIds.indexOf(e.groupId) : -1;
    if (gi >= 0) c.groupIndex = gi; else delete c.groupIndex;
    return c;
  });
  const groups = groupIds.map((gid) => {
    const g = store.getGroup(gid);
    const asm = g && g.assembly;
    const org = asm && asm.origin ? asm.origin : null;
    return {
      name: (g && g.name) || label,
      assembly: asm ? { kind: asm.kind, params: store.clone(asm.params || {}) } : null,
      origin: { x: r1((org && org.x != null ? Number(org.x) : cx) - cx), y: r1(org && org.y != null ? Number(org.y) : 0), z: r1((org && org.z != null ? Number(org.z) : cz) - cz) },
      rotation: Number(asm && asm.rotation) || 0
    };
  });
  // S343: materiały używane przez zapisane elementy (żeby mebel wyglądał tak samo w innym projekcie).
  const matIds = [];
  savedEls.forEach((e) => { if (e.materialId && matIds.indexOf(e.materialId) < 0) matIds.push(e.materialId); });
  const materials = [];
  (Array.isArray(store.state.materials) ? store.state.materials : []).forEach((m) => {
    if (m && matIds.indexOf(m.id) >= 0) materials.push(store.clone(m));
  });
  // S343: okucia dodane ręcznie (store.state.hardware) — kopia typu i liczby sztuk.
  const hardware = [];
  (Array.isArray(store.state.hardware) ? store.state.hardware : []).forEach((h) => {
    if (h && h.type && (Number(h.count) || 0) > 0) hardware.push({ type: h.type, count: Number(h.count) || 0 });
  });
  const existing = listUserTemplates();
  const item = sanitizeItem({
    id: newItemId(existing),
    name: label,
    icon: '🪑',
    createdAt: Date.now(),
    dims,
    elements: savedEls,
    groups,
    materials,
    hardware
  });
  if (!item) return null;
  existing.push(item);
  const written = writeList(existing);
  if (!written) return null;
  return item;
}

export function removeUserTemplate(id) {
  const list = listUserTemplates().filter((it) => it.id !== id);
  writeList(list);
  return list;
}

export function clearUserLibrary() { writeRaw([]); }

function computeSpawnX(width) {
  let maxX = 0;
  (store.state && store.state.elements || []).forEach((e) => {
    if (!e || !e.transform) return;
    const half = Math.max(Number(e.width) || 0, Number(e.depth) || 0) / 2;
    const x = (Number(e.transform.x) || 0) + Math.max(half, 0);
    if (x > maxX) maxX = x;
  });
  return maxX + (Number(width) || 300) / 2 + 150;
}

// Wstawia zapisany szablon do projektu (na końcu sceny, jak applyTemplate), z undo.
export function insertUserTemplate(id, opts) {
  const item = getUserTemplate(id);
  if (!item || !store.state) return null;
  const o = opts || {};
  if (!o.noUndo) store.pushUndo();
  const spawnX = o.atX != null ? Number(o.atX) : computeSpawnX(item.dims && item.dims.w);
  const spawnZ = o.atZ != null ? Number(o.atZ) : 0;
  const gidMap = new Map();
  const newEls = item.elements.map((src) => {
    const c = store.clone(src);
    c.id = store.newId();
    const gi = c.groupIndex;
    delete c.groupIndex;
    if (c.transform) {
      c.transform.x = r1((Number(c.transform.x) || 0) + spawnX);
      c.transform.z = r1((Number(c.transform.z) || 0) + spawnZ);
    }
    if (gi != null && item.groups && item.groups[gi]) {
      if (!gidMap.has(gi)) gidMap.set(gi, store.newId('g'));
      c.groupId = gidMap.get(gi);
    } else {
      delete c.groupId;
    }
    return c;
  });
  // S343: panelIdx (indeksy płyt z zapisu) → panelIds z nowymi id wstawionych elementów.
  newEls.forEach((c) => {
    if (Array.isArray(c.panelIdx)) {
      const ids = c.panelIdx.map((pi) => newEls[pi] && newEls[pi].id).filter(Boolean);
      if (ids.length) c.panelIds = ids; else delete c.panelIds;
    }
    delete c.panelIdx;
  });
  // S343: brakujące materiały zapisane z meblem dodajemy do projektu (te same id → ten sam wygląd).
  if (item.materials && item.materials.length) {
    if (!Array.isArray(store.state.materials)) store.state.materials = [];
    const haveMat = new Set(store.state.materials.map((m) => m && m.id));
    item.materials.forEach((m) => {
      if (m && m.id && !haveMat.has(m.id)) { store.state.materials.push(store.clone(m)); haveMat.add(m.id); }
    });
  }
  // S343: okucia z szablonu doliczamy do listy okuć projektu (scalane po typie).
  if (item.hardware && item.hardware.length) {
    if (!Array.isArray(store.state.hardware)) store.state.hardware = [];
    item.hardware.forEach((h) => {
      if (!h || !h.type || !(Number(h.count) > 0)) return;
      const ex = store.state.hardware.find((x) => x && x.type === h.type);
      if (ex) ex.count = (Number(ex.count) || 0) + Number(h.count);
      else store.state.hardware.push({ id: store.newId('h'), type: h.type, count: Number(h.count) });
    });
  }
  store.state.elements = store.state.elements.concat(newEls);
  if (!Array.isArray(store.state.groups)) store.state.groups = [];
  const newGroups = [];
  gidMap.forEach((gid, gi) => {
    const meta = item.groups[gi] || {};
    const members = newEls.filter((e) => e.groupId === gid);
    if (!members.length) return;
    let asm = null;
    if (meta.assembly && meta.assembly.kind) {
      const org = meta.origin || { x: 0, y: 0, z: 0 };
      asm = {
        kind: meta.assembly.kind,
        params: store.clone(meta.assembly.params || {}),
        origin: { x: r1(spawnX + (Number(org.x) || 0)), y: Number(org.y) || 0, z: r1(spawnZ + (Number(org.z) || 0)) },
        rotation: Number(meta.rotation) || 0
      };
    }
    store.state.groups.push({ id: gid, name: meta.name || item.name, memberIds: members.map((e) => e.id), assembly: asm });
    newGroups.push(gid);
  });
  // Elementy spoza grup (np. zapisany pojedynczy element) — jedna grupa, żeby dało się nim zarządzać jak meblem.
  const ungrouped = newEls.filter((e) => !e.groupId);
  if (ungrouped.length) {
    const gid = store.newId('g');
    ungrouped.forEach((e) => { e.groupId = gid; });
    store.state.groups.push({ id: gid, name: item.name, memberIds: ungrouped.map((e) => e.id), assembly: null });
    newGroups.push(gid);
  }
  store.setSelectedId(null);
  store.setMultiSelect([]);
  if (!o.noHook) store.hooks.afterStateChange();
  return { id: item.id, groups: newGroups, elements: newEls.map((e) => e.id) };
}

// Eksport całej biblioteki do JSON (do pliku).
export function exportUserLibrary() {
  return JSON.stringify({ format: 'stolarz-user-library', version: 1, exportedAt: new Date().toISOString(), items: listUserTemplates() }, null, 2);
}

// Import biblioteki z JSON (obiekt lub tekst). Domyślnie scala z istniejącą; replace=true podmienia.
export function importUserLibrary(input, opts) {
  let data = input;
  if (typeof input === 'string') {
    try { data = JSON.parse(input); } catch (e) { return { ok: false, error: 'json', imported: 0, skipped: 0 }; }
  }
  const itemsRaw = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : null);
  if (!itemsRaw) return { ok: false, error: 'format', imported: 0, skipped: 0 };
  const o = opts || {};
  const list = o.replace ? [] : listUserTemplates();
  let imported = 0, skipped = 0;
  itemsRaw.forEach((raw) => {
    const item = sanitizeItem(raw);
    if (!item) { skipped++; return; }
    if (list.some((x) => x.id === item.id)) item.id = newItemId(list);
    list.push(item);
    imported++;
  });
  while (list.length > MAX_ITEMS) list.shift();
  const written = writeRaw(list.map((x) => sanitizeItem(x)).filter(Boolean));
  if (!written) return { ok: false, error: 'storage', imported: 0, skipped };
  return { ok: true, imported, skipped, total: list.length };
}

export function userLibrarySize() { return listUserTemplates().length; }
