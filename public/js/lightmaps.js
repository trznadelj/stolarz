// S661: lightmapy pokoi demo (public/lightmaps/index.json) — dzień/noc dla mieszkanie, salon, sypialnia, łazienka (+ kuchnia).
// Pliki poza public/share/<slug> (test s310 wymaga pełnych manifestów w share) — podczytane przy ?demo=<slug> i ?share.
// Moduł czysty (bez three/DOM) — testowany w Node.
import { slugifyDemo } from './demo-link.js';

export const LIGHTMAPS_INDEX_URL = 'lightmaps/index.json';
export const LIGHTMAP_INDEX_VERSION = 1;
export const DEMO_LIGHTMAP_KEYS = ['kuchnia', 'mieszkanie', 'salon', 'sypialnia', 'lazienka'];

function finiteNum(v) { const n = Number(v); return Number.isFinite(n) ? n : null; }
function safeLightmapFile(f) {
  const s = String(f == null ? '' : f);
  if (!s || s.length > 160) return null;
  if (s.startsWith('/') || s.includes('..') || s.includes('\\') || s.includes('://')) return null;
  return s;
}
function normBounds(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const v = ['minX', 'maxX', 'minZ', 'maxZ'].map((k) => finiteNum(b[k]));
  if (!v.every((n) => n !== null) || !(v[1] > v[0]) || !(v[3] > v[2])) return null;
  return { minX: v[0], maxX: v[1], minZ: v[2], maxZ: v[3] };
}
function normSlot(s, bounds) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
  const file = safeLightmapFile(s.file);
  if (!file) return null;
  const width = finiteNum(s.width), height = finiteNum(s.height);
  const intensity = finiteNum(s.intensity);
  let walls = null;
  if (s.walls && typeof s.walls === 'object' && !Array.isArray(s.walls)) {
    const wf = safeLightmapFile(s.walls.file);
    const ww = finiteNum(s.walls.width), wh = finiteNum(s.walls.height);
    if (wf && ww > 0 && wh > 0) walls = { file: wf, width: Math.round(ww), height: Math.round(wh), tileWidth: Math.max(64, Math.round(finiteNum(s.walls.tileWidth) || ww / 2)), tileHeight: Math.max(64, Math.round(finiteNum(s.walls.tileHeight) || wh / 2)), span: finiteNum(s.walls.span) || 0 };
  }
  let furniture = null;
  if (s.furniture && typeof s.furniture === 'object' && !Array.isArray(s.furniture)) {
    const ff = safeLightmapFile(s.furniture.file);
    const fw = finiteNum(s.furniture.width), fh = finiteNum(s.furniture.height);
    if (ff && fw > 0 && fh > 0) furniture = { file: ff, width: Math.round(fw), height: Math.round(fh), intensity: Math.max(0, Math.min(4, finiteNum(s.furniture.intensity) || 1)) };
  }
  return { file, width: width && width > 0 ? Math.round(width) : 1024, height: height && height > 0 ? Math.round(height) : 1024,
    bounds, intensity: intensity === null ? 1 : Math.max(0, Math.min(4, intensity)), ...(walls ? { walls } : {}), ...(furniture ? { furniture } : {}), source: typeof s.source === 'string' ? s.source : 'demo-lightmap' };
}

// Normalizuje index.json: { version, rooms: { slug: { bounds, day:{file,width,height,intensity}, night?:{...}, walls? } } }.
export function parseLightmapIndex(raw) {
  let j = raw;
  if (typeof raw === 'string') { try { j = JSON.parse(raw); } catch (e) { return null; } }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const roomsOut = {};
  const rooms = j.rooms;
  if (!rooms || typeof rooms !== 'object' || Array.isArray(rooms)) return null;
  for (const key of Object.keys(rooms)) {
    const slug = String(key).trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)) continue;
    const r = rooms[key]; if (!r || typeof r !== 'object') continue;
    const bounds = normBounds(r.bounds); if (!bounds) continue;
    const day = normSlot(r.day, bounds); if (!day) continue;
    const night = r.night ? normSlot(r.night, bounds) : null;
    roomsOut[slug] = { bounds, day, night };
  }
  if (!Object.keys(roomsOut).length) return null;
  return { version: finiteNum(j.version) || LIGHTMAP_INDEX_VERSION, source: typeof j.source === 'string' ? j.source : '', rooms: roomsOut };
}

// Klucz pokoju w index.json z ?demo=<slug> / target z demo-link ('mieszkanie-blok' → 'mieszkanie').
export function demoLightmapSlug(slug, target) {
  const raw = String(slug || '').trim().toLowerCase();
  if (raw === 'mieszkanie-blok' || raw === 'mieszkanie' || (target && target.kind === 'mieszkanie')) return 'mieszkanie';
  if (target && target.kind && target.kind !== 'preset') return String(target.kind).toLowerCase();
  if (target && target.name) return slugifyDemo(target.name);
  return raw ? slugifyDemo(raw) : '';
}

export function lightmapEntryFor(index, slug) {
  if (!index || !index.rooms) return null;
  const key = String(slug || '').toLowerCase();
  return index.rooms[key] || null;
}

// Meta lightmapy dla sceny (dzień/noc) z wpisu index.json — format zgodny z manifest.lightmap (scene.setShareLightmap).
export function lightmapMetaFor(entry, kind) {
  if (!entry) return null;
  const slot = kind === 'night' ? entry.night : entry.day;
  return slot ? Object.assign({}, slot, { bounds: entry.bounds }) : null;
}

export function lightmapAssetUrl(file) {
  const f = safeLightmapFile(file);
  return f || null;
}
