// S661: wczytanie lightmap dzień/noc pokoju demo z public/lightmaps/index.json i podpięcie do sceny (jak ?share).
// Brak wpisu/pliku = ciche pominięcie (zwykłe światła). Noc wybiera scene.refreshShareLightmapForTime (isNightNow).
import * as THREE from 'three';
import * as scene from './scene.js';
import { LIGHTMAPS_INDEX_URL, parseLightmapIndex, demoLightmapSlug, lightmapEntryFor, lightmapMetaFor, lightmapAssetUrl } from './lightmaps.js';
import { bakedLightEnabled } from './lightmap.js'; // S682: baked light wyłączony domyślnie
import { bakedLightKey, registerBakedLightSource, clearBakedLightSource, setBakedLightEnabled } from './baked-light.js'; // S681: przełącznik baked light

let indexPromise = null;
let activeSlug = null;
let loadSeq = 0;

async function loadIndex() {
  if (!indexPromise) {
    indexPromise = fetch(LIGHTMAPS_INDEX_URL, { cache: 'force-cache' })
      .then((r) => (r && r.ok ? r.json() : null))
      .then((j) => parseLightmapIndex(j))
      .catch((e) => { console.warn('[lightmaps] Nie udało się wczytać index.json — zwykłe oświetlenie.', e && e.message); return null; });
  }
  return indexPromise;
}

function loadTexture(url) {
  return new Promise((resolve) => {
    try { new THREE.TextureLoader().load(url, (tex) => resolve(tex), undefined, () => resolve(null)); } catch (e) { resolve(null); }
  });
}

function ensureDemoBadge() {
  if (typeof document === 'undefined' || !document.body) return null;
  let el = document.getElementById('lightmap-badge');
  if (!el) { el = document.createElement('div'); el.id = 'lightmap-badge'; el.className = 'lightmap-badge'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = 'Oświetlenie: wypieczone (lightmap)';
  el.classList.remove('hidden');
  return el;
}

export function resetDemoLightmaps() {
  loadSeq++;
  if (!activeSlug) return false;
  activeSlug = null;
  try { scene.resetShareLightmap(); scene.resetShareWallLightmap(); } catch (e) {}
  try { window.__demoLightmaps = null; window.__lightmap = null; } catch (e) {}
  try { const b = document.getElementById('lightmap-badge'); if (b) b.remove(); } catch (e) {}
  try { clearBakedLightSource(); } catch (e) {} // S681: brak lightmapy w pokoju = przełącznik niedostępny
  return true;
}

export function activeDemoLightmaps() { return activeSlug; }

// Podłącza lightmapy pokoju (dzień + noc) — slug z ?demo= / target; wywoływane po wczytaniu pokoju.
export async function applyDemoLightmaps(slug, target) {
  const key = demoLightmapSlug(slug, target);
  if (!key) return null;
  const seq = ++loadSeq;
  const index = await loadIndex();
  const entry = index ? lightmapEntryFor(index, key) : null;
  if (!entry) { if (seq === loadSeq && activeSlug && activeSlug !== key) resetDemoLightmaps(); return null; }
  if (!bakedLightEnabled()) { // S682+S681: domyślnie off — lightmap nie ładujemy, ale rejestrujemy źródło, żeby przełącznik był dostępny
    if (seq === loadSeq && activeSlug) resetDemoLightmaps();
    try { registerBakedLightSource({ key: bakedLightKey('demo', key), apply: () => applyDemoLightmaps(slug, target), badge: 'demo' }); } catch (e) {}
    return null;
  }
  const dayMeta = lightmapMetaFor(entry, 'day');
  const nightMeta = lightmapMetaFor(entry, 'night');
  const dayUrl = dayMeta ? lightmapAssetUrl(dayMeta.file) : null;
  const nightUrl = nightMeta ? lightmapAssetUrl(nightMeta.file) : null;
  if (!dayUrl) return null;
  const [dayTex, nightTex] = await Promise.all([loadTexture(dayUrl), nightUrl ? loadTexture(nightUrl) : Promise.resolve(null)]);
  if (seq !== loadSeq) { if (dayTex && dayTex.dispose) dayTex.dispose(); if (nightTex && nightTex.dispose) nightTex.dispose(); return null; }
  if (!dayTex) { console.warn('[lightmaps] Nie udało się wczytać ' + dayUrl + ' — zwykłe oświetlenie.'); return null; }
  try {
    activeSlug = key;
    scene.setShareLightmap(dayTex, dayMeta);
    if (nightTex && nightMeta) scene.setShareLightmapNight(nightTex, nightMeta);
    // S663: atlasy ścian (UV1) dzień/noc z indexu (jeśli są) — kuchnia
    if (dayMeta.walls && dayMeta.walls.file) { const wd = await loadTexture(lightmapAssetUrl(dayMeta.walls.file)); if (wd) scene.setShareWallLightmap(wd, dayMeta); }
    if (nightMeta && nightMeta.walls && nightMeta.walls.file) { const wn = await loadTexture(lightmapAssetUrl(nightMeta.walls.file)); if (wn) scene.setShareWallLightmapNight(wn, nightMeta); }
    // S668: atlas mebli (ambient baked) z indexu — kuchnia ?demo
    if (dayMeta.furniture && dayMeta.furniture.file) { const ft = await loadTexture(lightmapAssetUrl(dayMeta.furniture.file)); if (ft) scene.setShareFurnitureLightmap(ft, dayMeta.furniture); }
    try { scene.updateSun(); } catch (e) {}
    try { if (typeof scene.invalidate === 'function') scene.invalidate(); } catch (e) {} // S665: nowa lightmapa = nowa klatka
    try { window.__demoLightmaps = { slug: key, day: true, night: !!nightTex }; window.__lightmap = { slug: key, day: true, night: !!nightTex }; } catch (e) {}
    ensureDemoBadge(); // S676: wskaźnik w ?demo — „Oświetlenie: wypieczone (lightmap)”
    // S681: rejestr źródła dla przełącznika (per pokój/lightmapa); zapamiętany stan off = od razu wyłącz
    const wasEnabled = registerBakedLightSource({ key: bakedLightKey('demo', key), apply: () => applyDemoLightmaps(slug, target), badge: 'demo' });
    if (!wasEnabled) await setBakedLightEnabled(false, { persist: false });
    return entry;
  } catch (e) {
    console.warn('[lightmaps] Nie udało się ustawić lightmapy pokoju — zwykłe oświetlenie.', e && e.message);
    return null;
  }
}
