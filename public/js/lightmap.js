// S653: baked ambient light — lightmapa podłogi z Blendera (Cycles, rzut z góry) czytana w three.js.
// Podłoga pokoju to PlaneGeometry(w, d) obrócona -90° w X: UV0 (u, v) pokrywa całą podłogę 0..1,
// więc lightMap z channel=0 (UV0) nakłada się na nią bez zmian geometrii i bez UV2 w GLB:
//   u = (x - minX) / (maxX - minX)   (+X w prawo)
//   v = (maxZ - z) / (maxZ - minZ)   (przód +Z na dole obrazu, tył -Z u góry — jak w rzucie z góry)
// Moduł czysty (bez three/DOM) — testowany w Node.
export const LIGHTMAP_CHANNEL_UV0 = 0;
export const LIGHTMAP_MAX_INTENSITY = 4;
export const LIGHTMAP_DEFAULT_SIZE = 1024;

// Polityka świateł przy aktywnej lightmapie: mniej światła środowiskowego/sztucznego (baked ambient je zastępuje).
export const LIGHTMAP_LIGHT_POLICY = {
  day: { exposure: 0.82, hemi: 0.04, ambient: 0.01, dir: 0.45, contrast: 1.18, saturation: 1.10 }
};

// Granice lightmapy w mm (świat Three: X w prawo, Z w głąb). Brak/niepoprawne -> wymiary pokoju.
export function normalizeLightmapBounds(bounds, room) {
  const r = room || {};
  const w = Math.max(1, Number(r.width) || 3000), d = Math.max(1, Number(r.depth) || 3000);
  if (bounds && typeof bounds === 'object') {
    const b = { minX: Number(bounds.minX), maxX: Number(bounds.maxX), minZ: Number(bounds.minZ), maxZ: Number(bounds.maxZ) };
    if ([b.minX, b.maxX, b.minZ, b.maxZ].every(Number.isFinite) && b.maxX > b.minX && b.maxZ > b.minZ) return b;
  }
  return { minX: -w / 2, maxX: w / 2, minZ: -d / 2, maxZ: d / 2 };
}

export function floorUvForWorld(x, z, bounds) {
  const b = bounds;
  const u = (Number(x) - b.minX) / (b.maxX - b.minX);
  const v = (b.maxZ - Number(z)) / (b.maxZ - b.minZ);
  return [u, v];
}

export function worldForFloorUv(u, v, bounds) {
  const b = bounds;
  const x = b.minX + Number(u) * (b.maxX - b.minX);
  const z = b.maxZ - Number(v) * (b.maxZ - b.minZ);
  return [x, z];
}

// Lightmapa pokrywa całą podłogę (0..1) — sprawdzenie, czy bounds zgadzają się z pokojem (ostrzeżenie w UI/logach).
export function lightmapFitsRoom(bounds, room, tol = 1) {
  const r = room || {};
  const w = Number(r.width) || 0, d = Number(r.depth) || 0;
  if (!bounds || !(w > 0) || !(d > 0)) return false;
  return Math.abs((bounds.maxX - bounds.minX) - w) <= tol && Math.abs((bounds.maxZ - bounds.minZ) - d) <= tol;
}

// Nakłada lightmapę na materiał podłogi (MeshStandardMaterial): lightMap czyta UV0 (channel=0), intensywność z manifestu.
export function applyFloorLightmap(material, texture, meta) {
  if (!material) return false;
  if (!texture) return clearFloorLightmap(material);
  try { texture.channel = LIGHTMAP_CHANNEL_UV0; } catch (e) {}
  let changed = false;
  if (material.lightMap !== texture) { material.lightMap = texture; changed = true; }
  const raw = Number(meta && meta.intensity);
  const intensity = Number.isFinite(raw) ? Math.max(0, Math.min(LIGHTMAP_MAX_INTENSITY, raw)) : 1;
  if (material.lightMapIntensity !== intensity) { material.lightMapIntensity = intensity; changed = true; }
  if (changed) material.needsUpdate = true;
  return true;
}

export function clearFloorLightmap(material) {
  if (!material) return false;
  let changed = false;
  if (material.lightMap) { material.lightMap = null; changed = true; }
  if ('lightMapIntensity' in material && material.lightMapIntensity !== 1) { material.lightMapIntensity = 1; changed = true; }
  if (changed) material.needsUpdate = true;
  return changed;
}

export function hasFloorLightmap(material) {
  return !!(material && material.lightMap);
}

// ── S660: UV2 (TEXCOORD_1) dla ścian i mebli — atlas 2×2 elewacji wnętrza (back|right / front|left) ──
// S682: baked light (lightmapy) WYŁĄCZONY domyślnie — decyzja użytkownika 29.12 19:59 („na razie wyłączamy to, chyba że udowodnisz, że daje pozytywny efekt”).
// Włącz do porównań: ?lightmap=1 w URL albo window.__bakedLight = true przed wczytaniem pokoju; przełącznik w UI przyjdzie z S681.
export const BAKED_LIGHT_DEFAULT = false;
export function bakedLightEnabled() {
  try {
    if (typeof location !== 'undefined' && /[?&]lightmap=1(&|$)/.test(String(location.search || ''))) return true;
    if (typeof window !== 'undefined' && window.__bakedLight === true) return true;
  } catch (e) {}
  try { return isBakedLightEnabled(); } catch (e) {} // S681: przełącznik per pokój (baked-light.js)
  return BAKED_LIGHT_DEFAULT;
}

import { isBakedLightEnabled } from './baked-light.js'; // S681/S682: stan przełącznika baked light

export const LIGHTMAP_CHANNEL_UV1 = 1;
export const LIGHTMAP_WALLS = ['back', 'right', 'front', 'left']; // kolejność kafli w atlasie 2×2
export const LIGHTMAP_WALL_DEFAULT_TILE = { tileWidth: 640, tileHeight: 400 };

export function wallAtlasTile(wall) {
  const i = LIGHTMAP_WALLS.indexOf(wall);
  return i < 0 ? 0 : i;
}

// UV2 ściany: (x,y,z w mm, świat Three) + pokój + meta (tileWidth/tileHeight/span) -> [u, v] w atlasie.
// Każdy kafel to widok wnętrza na tę ścianę (kamera w środku pokoju): szerokość kafla = span (mm),
// wysokość = wysokość pokoju. back: prawo=+X, front: prawo=-X, right: prawo=+Z, left: prawo=-Z.
export function wallAtlasUv(wall, x, y, z, room, meta) {
  const idx = wallAtlasTile(wall);
  const col = idx % 2, row = Math.floor(idx / 2);
  const h = Math.max(1, Number(room && room.height) || 2500);
  const m = meta || {};
  const tw = Number(m.tileWidth) || LIGHTMAP_WALL_DEFAULT_TILE.tileWidth;
  const th = Number(m.tileHeight) || LIGHTMAP_WALL_DEFAULT_TILE.tileHeight;
  const span = Math.max(100, Number(m.span) || (h * tw / th));
  const coord = wall === 'back' ? x : (wall === 'front' ? -x : (wall === 'right' ? z : -z));
  const along = Math.max(0, Math.min(1, 0.5 + Number(coord || 0) / span));
  const height = Math.max(0, Math.min(1, Number(y || 0) / h));
  return [(col + along) / 2, (1 - row + height) / 2];
}

// S680: kierunek ściany z wallNormal w scene.js — to normalna ZEWNĘTRZNA ściany (wallDefs: front z=+d/2 n.z=+1,
// back z=-d/2 n.z=-1, left x=-w/2 n.x=-1, right x=+w/2 n.x=+1). Wcześniej mapowane odwrotnie (obrót 180° — duch kuchni).
export function wallFromNormal(nx, nz) {
  if (Math.abs(Number(nz) || 0) >= Math.abs(Number(nx) || 0)) return (Number(nz) || 0) >= 0 ? 'front' : 'back';
  return (Number(nx) || 0) >= 0 ? 'right' : 'left';
}

// Ogólne UV2 (box-projection wg dominującej osi normalnej, znormalizowane do bbox siatki) — dla mebli w eksporcie GLB
// (każdy obiekt ma nieprzypadkowe UV2, TEXCOORD_1) i jako zapas, gdy geometria nie ma uv1.
export function boxUv1FromArrays(positions, normals, count) {
  const n = count || Math.floor((positions ? positions.length : 0) / 3);
  const out = new Float32Array(n * 2);
  if (!positions || !n) return out;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const sx = Math.max(1e-6, maxX - minX), sy = Math.max(1e-6, maxY - minY), sz = Math.max(1e-6, maxZ - minZ);
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const nx = normals ? Math.abs(normals[i * 3]) : 0, ny = normals ? Math.abs(normals[i * 3 + 1]) : 0, nz = normals ? Math.abs(normals[i * 3 + 2]) : 0;
    let u, v;
    if (nx >= ny && nx >= nz) { u = (z - minZ) / sz; v = (y - minY) / sy; }
    else if (ny >= nx && ny >= nz) { u = (x - minX) / sx; v = (z - minZ) / sz; }
    else { u = (x - minX) / sx; v = (y - minY) / sy; }
    out[i * 2] = u; out[i * 2 + 1] = v;
  }
  return out;
}

// Lightmapa powierzchni (ściany): lightMap czyta UV1 (channel=1) — analogicznie do podłogi (UV0).
export function applySurfaceLightmap(material, texture, meta) {
  if (!material) return false;
  if (!texture) return clearSurfaceLightmap(material);
  try { texture.channel = LIGHTMAP_CHANNEL_UV1; } catch (e) {}
  let changed = false;
  if (material.lightMap !== texture) { material.lightMap = texture; changed = true; }
  const raw = Number(meta && meta.intensity);
  const intensity = Number.isFinite(raw) ? Math.max(0, Math.min(LIGHTMAP_MAX_INTENSITY, raw)) : 1;
  if (material.lightMapIntensity !== intensity) { material.lightMapIntensity = intensity; changed = true; }
  if (changed) material.needsUpdate = true;
  return true;
}
export function clearSurfaceLightmap(material) {
  if (!material) return false;
  let changed = false;
  if (material.lightMap) { material.lightMap = null; changed = true; }
  if ('lightMapIntensity' in material && material.lightMapIntensity !== 1) { material.lightMapIntensity = 1; changed = true; }
  if (changed) material.needsUpdate = true;
  return changed;
}

// S661: wybór aktywnej lightmapy podłogi wg pory dnia — noc (isNightNow) używa nocnej, jeśli jest; inaczej dzienna.
export function pickActiveLightmap(dayTex, dayMeta, nightTex, nightMeta, isNight) {
  if (isNight && nightTex && nightMeta) return { tex: nightTex, meta: nightMeta, night: true };
  if (!isNight && dayTex && dayMeta) return { tex: dayTex, meta: dayMeta, night: false };
  if (dayTex && dayMeta) return { tex: dayTex, meta: dayMeta, night: false }; // brak nocnej: dzienna też nocą (stare manifesty)
  return null;
}

// S663: atlas mebli (prototyp) — UV1 z box-projection geometrii elementu (ta sama funkcja co eksport GLB TEXCOORD_1).
export const LIGHTMAP_FURNITURE = 'furniture';
export function furnitureUv1ForGeometry(positions, normals, count) { return boxUv1FromArrays(positions, normals, count); }
