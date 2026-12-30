// ?share=<id> — link do pomieszczenia z oświetleniem offline:
//   1) pobiera share/<id>/manifest.json (ścieżka względna),
//   2) wczytuje przykład z manifest.demo jak deep-link (?demo=...&mode=prezentacja),
//   3) wczytuje oświetlenie (RGBELoader -> PMREMGenerator -> scene.environment) + lightmapy wypieczone (S653/S660/S661/S668),
//   4) pokazuje badge „Oświetlenie: wypieczone (baked ambient)” (dla manifest.night: „(noc)”) i galerię „Zobacz zdjęcia (N)”.
// Dla manifest.night oświetlenie jest nocne (ciemne niebo + ciepłe lampy), a aplikacja przechodzi w tryb nocny.
// Fallback: brak manifestu/oświetlenia -> normalne oświetlenie, komunikat tylko w konsoli (bez błędu UI).
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import * as scene from './scene.js';
import { parseShareManifest, shareManifestUrl, shareAssetUrl } from './share-manifest.js';
import { t } from './i18n.js';
import { showBusy, hideBusy } from './busy.js';
import { bakedLightEnabled } from './lightmap.js'; // S682: baked light wyłączony domyślnie
import { bakedLightKey, registerBakedLightSource, setBakedLightEnabled } from './baked-light.js'; // S681: przełącznik baked light

const PHOTO_BADGE = 'Oświetlenie: wypieczone (lightmap)'; // S676: neutralny badge (bez wzmianki o starym bake)
const PHOTO_BADGE_NIGHT = 'Oświetlenie: wypieczone (lightmap, noc)';
const NIGHT_ENV_INTENSITY = 1.0; // nocny obraz HDR z pipeline'u jest liniowy (Raw) — 1.0 = jak w Blenderze
const DAY_ENV_INTENSITY = 0.5; // dzienny obraz HDR (jasne wnętrze) w r160 świecił z pełną mocą — przepalał biel i spłaszczał scenę

function makeEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

function ensureHud(manifest) {
  let hud = document.getElementById('share-hud');
  if (hud) hud.remove();
  hud = makeEl('div', 'share-hud');
  hud.id = 'share-hud';
  const badge = makeEl('span', 'share-badge', manifest.night ? PHOTO_BADGE_NIGHT : PHOTO_BADGE);
  badge.id = 'share-badge';
  if (!bakedLightEnabled()) badge.classList.add('hidden'); // S682: bez lightmapy badge „wypieczone” ukryty
  const btn = makeEl('button', 'share-photos-btn', 'Zobacz zdjęcia (' + manifest.photos.length + ')');
  btn.id = 'btn-share-photos';
  btn.type = 'button';
  btn.addEventListener('click', () => openGallery());
  hud.appendChild(badge);
  hud.appendChild(btn);
  document.body.appendChild(hud);
  return hud;
}

function ensureGallery(manifest, id) {
  let ov = document.getElementById('overlay-share-photos');
  if (ov) ov.remove();
  ov = makeEl('div', 'overlay share-gallery hidden');
  ov.id = 'overlay-share-photos';
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  ov.setAttribute('aria-label', manifest.title + ' — zdjęcia');
  const box = makeEl('div', 'share-gallery-box');
  const head = makeEl('div', 'share-gallery-head');
  const title = makeEl('b', null, manifest.title + ' — zdjęcia (' + manifest.photos.length + ')');
  const close = makeEl('button', 'share-gallery-close', '✕');
  close.id = 'share-gallery-close';
  close.type = 'button';
  close.setAttribute('aria-label', 'Zamknij');
  close.addEventListener('click', () => closeGallery());
  head.appendChild(title);
  head.appendChild(close);
  const grid = makeEl('div', 'share-gallery-grid');
  grid.id = 'share-gallery-grid';
  manifest.photos.forEach((file, i) => {
    const url = shareAssetUrl(id, file);
    if (!url) return;
    const fig = makeEl('figure', 'share-gallery-item');
    const img = document.createElement('img');
    img.src = url;
    img.alt = manifest.title + ' — zdjęcie ' + (i + 1);
    img.loading = 'lazy';
    img.decoding = 'async';
    const cap = makeEl('figcaption', null, 'Zdjęcie ' + (i + 1) + ' / ' + manifest.photos.length);
    fig.appendChild(img);
    fig.appendChild(cap);
    grid.appendChild(fig);
  });
  if (manifest.notes) {
    const notes = makeEl('p', 'share-gallery-notes', manifest.notes);
    box.appendChild(head);
    box.appendChild(grid);
    box.appendChild(notes);
  } else {
    box.appendChild(head);
    box.appendChild(grid);
  }
  ov.appendChild(box);
  ov.addEventListener('click', (e) => { if (e.target === ov) closeGallery(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const el = document.getElementById('overlay-share-photos');
    if (!el || el.classList.contains('hidden')) return;
    e.preventDefault();
    e.stopPropagation();
    closeGallery(false);
  }, true);
  document.body.appendChild(ov);
  return ov;
}

export function openGallery() {
  const ov = document.getElementById('overlay-share-photos');
  if (!ov) return false;
  ov.classList.remove('hidden');
  window.__shareGalleryOpen = true;
  return true;
}

export function closeGallery(restoreFocus = true) {
  const ov = document.getElementById('overlay-share-photos');
  if (!ov) return false;
  ov.classList.add('hidden');
  window.__shareGalleryOpen = false;
  if (restoreFocus) {
    const btn = document.getElementById('btn-share-photos');
    if (btn) btn.focus();
  }
  return true;
}

// S681: ponowne wczytanie lightmap ?share po włączeniu przełącznika (po resetShare* w baked-light.js).
function loadShareTex(url) { return new Promise((resolve) => { try { new THREE.TextureLoader().load(url, (tex) => resolve(tex), undefined, () => resolve(null)); } catch (e) { resolve(null); } }); }
async function applyShareLightmapSet(manifest, id) {
  let any = false;
  if (manifest.lightmap && typeof manifest.lightmap.file === 'string') {
    const u = shareAssetUrl(id, manifest.lightmap.file); const tex = u ? await loadShareTex(u) : null;
    if (tex) { try { if (scene.setShareLightmap(tex, manifest.lightmap)) { window.__shareLightmap = true; window.__lightmap = { id: manifest.id, day: true }; any = true; if (typeof scene.updateSun === 'function') scene.updateSun(); } } catch (e) {} }
  }
  if (manifest.lightmapNight && typeof manifest.lightmapNight.file === 'string') {
    const u = shareAssetUrl(id, manifest.lightmapNight.file); const tex = u ? await loadShareTex(u) : null;
    if (tex) { try { if (scene.setShareLightmapNight(tex, manifest.lightmapNight)) { window.__shareLightmapNight = true; any = true; if (typeof scene.updateSun === 'function') scene.updateSun(); } } catch (e) {} }
    const nw = manifest.lightmapNight.walls;
    if (nw && typeof nw.file === 'string') { const wu = shareAssetUrl(id, nw.file); const wt = wu ? await loadShareTex(wu) : null; if (wt) { try { if (scene.setShareWallLightmapNight(wt, manifest.lightmapNight)) window.__shareWallLightmapNight = true; } catch (e) {} } }
  }
  const wlm = manifest.lightmap && manifest.lightmap.walls;
  if (wlm && typeof wlm.file === 'string') { const wu = shareAssetUrl(id, wlm.file); const wt = wu ? await loadShareTex(wu) : null; if (wt) { try { if (scene.setShareWallLightmap(wt, manifest.lightmap)) { window.__shareWallLightmap = true; any = true; if (typeof scene.updateSun === 'function') scene.updateSun(); } } catch (e) {} } }
  const flm = manifest.lightmap && manifest.lightmap.furniture;
  if (flm && typeof flm.file === 'string') { const fu = shareAssetUrl(id, flm.file); const ft = fu ? await loadShareTex(fu) : null; if (ft) { try { if (scene.setShareFurnitureLightmap(ft, manifest.lightmap)) { window.__shareFurnitureLightmap = true; any = true; } } catch (e) {} } }
  try { if (typeof scene.invalidate === 'function') scene.invalidate(); } catch (e) {}
  return any;
}

// opts: { id, applyDemo: (slug) => bool, onPhotoMode: () => void, onNight: () => void }
export async function initShare(opts = {}) {
  const id = opts.id;
  const manifestUrl = shareManifestUrl(id);
  if (!manifestUrl) return null;
  showBusy(t('busy.share.manifest'), { percent: 10 });
  try {
  let res;
  try {
    res = await fetch(manifestUrl, { cache: 'no-cache' });
  } catch (e) {
    console.warn('[share] Nie udało się pobrać manifestu ' + manifestUrl + ' — zostaje standardowe oświetlenie.', e && e.message);
    return null;
  }
  if (!res || !res.ok) {
    console.warn('[share] Brak manifestu ' + manifestUrl + ' (' + (res && res.status) + ') — zostaje standardowe oświetlenie.');
    return null;
  }
  let json = null;
  try { json = await res.json(); } catch (e) {
    console.warn('[share] Niepoprawny JSON manifestu ' + manifestUrl + ' — zostaje standardowe oświetlenie.', e && e.message);
    return null;
  }
  const manifest = parseShareManifest(json);
  if (!manifest) {
    console.warn('[share] Manifest ' + manifestUrl + ' jest niepoprawny — zostaje standardowe oświetlenie.');
    return null;
  }
  window.__share = { id: manifest.id, manifest };

  showBusy(t('busy.share.room'), { percent: 40 });
  // 1) Przykład (jak deep-link ?demo=<slug>&mode=prezentacja)
  let applied = false;
  if (manifest.demo && typeof opts.applyDemo === 'function') {
    try { applied = !!opts.applyDemo(manifest.demo); }
    catch (e) { console.warn('[share] Nie udało się wczytać przykładu ' + manifest.demo + ':', e && e.message); }
  }
  // 2) Manifest nocny: ustaw noc w aplikacji (godzina 22:00, jak przełącznik Dnia/Nocy).
  // Najpierw noc, potem tryb foto — onNight ustawia store.sun synchronicznie, a onPhotoMode
  // (withLightBusy) musi zostać zaplanowany jako ostatni, inaczej anuluje włączanie trybu foto.
  window.__shareNight = manifest.night === true;
  if (manifest.night) {
    if (typeof opts.onNight === 'function') {
      try { opts.onNight(); } catch (e) { console.warn('[share] Nie udało się włączyć trybu nocnego:', e && e.message); }
    } else {
      try {
        const st = await import('./store.js');
        const cur = st.sun || {};
        const next = { ...cur, enabled: true, hour: 22 };
        if (typeof st.setSun === 'function') st.setSun(next); else Object.assign(st.sun, next);
        if (typeof scene.updateSun === 'function') scene.updateSun();
      } catch (e) { console.warn('[share] Nie udało się włączyć trybu nocnego:', e && e.message); }
    }
  }
  // 2b) Tryb foto (PBR + wypieczone światło) — realistyczne oświetlenie w prezentacji
  if (typeof opts.onPhotoMode === 'function') {
    try { opts.onPhotoMode(); } catch (e) { console.warn('[share] Nie udało się włączyć trybu foto:', e && e.message); }
  }

  // 3) HUD + galeria
  const hud = ensureHud(manifest);
  ensureGallery(manifest, manifest.id);
  hud.classList.add('hidden');
  document.body.classList.add('share-mode');

  // 4) oświetlenie (obraz HDR z pipeline'u offline) -> PMREM -> scene.environment
  showBusy(t('busy.share.hdri'), { percent: 75 });
  const hdriUrl = shareAssetUrl(manifest.id, manifest.hdri);
  if (hdriUrl) {
    await new Promise((resolve) => {
      new RGBELoader().load(hdriUrl, (tex) => {
        try {
          tex.mapping = THREE.EquirectangularReflectionMapping;
          const ok = scene.setEnvironmentTexture(tex, { intensity: manifest.night ? NIGHT_ENV_INTENSITY : DAY_ENV_INTENSITY, night: manifest.night === true });
          if (ok) {
            window.__shareEnv = true;
            hud.classList.remove('hidden');
            if (typeof scene.updateSun === 'function') scene.updateSun();
          }
        } catch (e) {
          console.warn('[share] Nie udało się ustawić oświetlenia — zostaje standardowe oświetlenie.', e && e.message);
        }
        resolve();
      }, undefined, (err) => {
        console.warn('[share] Nie udało się wczytać oświetlenia ' + hdriUrl + ' — zostaje standardowe oświetlenie.', (err && err.message) || '');
        hud.classList.remove('hidden'); // galeria zdjęć nadal działa
        resolve();
      });
    });
  } else {
    hud.classList.remove('hidden');
  }
  // 5) S653: baked ambient light — lightmapa podłogi (jeśli manifest ją ma); brak/błąd = zwykłe oświetlenie
  if (bakedLightEnabled() && manifest.lightmap && typeof manifest.lightmap.file === 'string') {
    const lmUrl = shareAssetUrl(manifest.id, manifest.lightmap.file);
    if (lmUrl) {
      await new Promise((resolve) => {
        new THREE.TextureLoader().load(lmUrl, (tex) => {
          try {
            const ok = scene.setShareLightmap(tex, manifest.lightmap);
            if (ok) {
              window.__shareLightmap = true;
            window.__lightmap = { id: manifest.id, day: true }; // S676: wskaźnik w konsoli (bake aktywny)
              if (typeof scene.updateSun === 'function') scene.updateSun();
            }
          } catch (e) {
            console.warn('[share] Nie udało się ustawić lightmapy — zostaje standardowe oświetlenie.', e && e.message);
          }
          resolve();
        }, undefined, (err) => {
          console.warn('[share] Nie udało się wczytać lightmapy ' + lmUrl + ' — zostaje standardowe oświetlenie.', (err && err.message) || '');
          resolve();
        });
      });
    }
  }
  // 5b) S661: nocna lightmapa podłogi (i ścian) z manifest.lightmapNight — wybierana automatycznie przy nocy (isNightNow)
  if (bakedLightEnabled() && manifest.lightmapNight && typeof manifest.lightmapNight.file === 'string') {
    const nUrl = shareAssetUrl(manifest.id, manifest.lightmapNight.file);
    if (nUrl) await new Promise((resolve) => {
      new THREE.TextureLoader().load(nUrl, (tex) => {
        try { if (scene.setShareLightmapNight(tex, manifest.lightmapNight)) { window.__shareLightmapNight = true; if (typeof scene.updateSun === 'function') scene.updateSun(); } }
        catch (e) { console.warn('[share] Nie udało się ustawić nocnej lightmapy — zostaje dzienna.', e && e.message); }
        resolve();
      }, undefined, (err) => { console.warn('[share] Nie udało się wczytać nocnej lightmapy ' + nUrl + ' — zostaje dzienna.', (err && err.message) || ''); resolve(); });
    });
    const nw = manifest.lightmapNight.walls;
    if (nw && typeof nw.file === 'string') {
      const nwUrl = shareAssetUrl(manifest.id, nw.file);
      if (nwUrl) await new Promise((resolve) => {
        new THREE.TextureLoader().load(nwUrl, (tex) => { try { scene.setShareWallLightmapNight(tex, manifest.lightmapNight); window.__shareWallLightmapNight = true; } catch (e) {} resolve(); }, undefined, () => resolve());
      });
    }
  }
  // 6) S660: lightmapa ścian (UV2, atlas 2×2 elewacji) — osobny plik z manifest.lightmap.walls; brak/błąd = zwykłe światła
  const wlm = bakedLightEnabled() && manifest.lightmap && manifest.lightmap.walls;
  if (wlm && typeof wlm.file === 'string') {
    const wUrl = shareAssetUrl(manifest.id, wlm.file);
    if (wUrl) await new Promise((resolve) => {
      new THREE.TextureLoader().load(wUrl, (tex) => {
        try { if (scene.setShareWallLightmap(tex, manifest.lightmap)) { window.__shareWallLightmap = true; if (typeof scene.updateSun === 'function') scene.updateSun(); } }
        catch (e) { console.warn('[share] Nie udało się ustawić lightmapy ścian — zostaje standardowe oświetlenie.', e && e.message); }
        resolve();
      }, undefined, (err) => { console.warn('[share] Nie udało się wczytać lightmapy ścian ' + wUrl + ' — zostaje standardowe oświetlenie.', (err && err.message) || ''); resolve(); });
    });
  }
  // 7) S663: atlas mebli (prototyp) — opcjonalny manifest.lightmap.furniture
  const flm = bakedLightEnabled() && manifest.lightmap && manifest.lightmap.furniture;
  if (flm && typeof flm.file === 'string') {
    const fUrl = shareAssetUrl(manifest.id, flm.file);
    if (fUrl) await new Promise((resolve) => { new THREE.TextureLoader().load(fUrl, (tex) => { try { if (scene.setShareFurnitureLightmap(tex, manifest.lightmap)) window.__shareFurnitureLightmap = true; } catch (e) {} resolve(); }, undefined, () => resolve()); });
  }
  // S681: rejestr źródła dla przełącznika baked light (per manifest ?share)
  if (manifest.lightmap || manifest.lightmapNight) {
    const wasEnabled = registerBakedLightSource({ key: bakedLightKey('share', manifest.id), apply: async () => { const sb = document.getElementById('share-badge'); if (sb) sb.textContent = manifest.night ? PHOTO_BADGE_NIGHT : PHOTO_BADGE; return applyShareLightmapSet(manifest, manifest.id); }, badge: 'share' });
    if (!wasEnabled) await setBakedLightEnabled(false, { persist: false });
  }
  return manifest;
  } finally {
    hideBusy();
  }
}
