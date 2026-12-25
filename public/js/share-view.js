// ?share=<id> — link do pomieszczenia z oświetleniem offline:
//   1) pobiera share/<id>/manifest.json (ścieżka względna),
//   2) wczytuje przykład z manifest.demo jak deep-link (?demo=...&mode=prezentacja),
//   3) wczytuje HDRI (RGBELoader) -> PMREMGenerator -> scene.environment,
//   4) pokazuje badge „Oświetlenie: offline HDRI” (dla manifest.night: „(noc)”) i galerię „Zobacz zdjęcia (N)”.
// Dla manifest.night HDRI jest nocny (ciemne niebo + ciepłe lampy), a aplikacja przechodzi w tryb nocny.
// Fallback: brak manifestu/HDRI -> normalne oświetlenie, komunikat tylko w konsoli (bez błędu UI).
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import * as scene from './scene.js';
import { parseShareManifest, shareManifestUrl, shareAssetUrl } from './share-manifest.js';
import { t } from './i18n.js';
import { showBusy, hideBusy } from './busy.js';

const PHOTO_BADGE = 'Oświetlenie: offline HDRI';
const PHOTO_BADGE_NIGHT = 'Oświetlenie: offline HDRI (noc)';
const NIGHT_ENV_INTENSITY = 1.0; // nocny HDRI z pipeline'u jest liniowy (Raw) — 1.0 = jak w Blenderze
const DAY_ENV_INTENSITY = 0.5; // dzienny HDRI (jasne wnętrze) w r160 świecił z pełną mocą — przepalał biel i spłaszczał scenę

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
  // 2b) Tryb foto (PBR + HDRI) — realistyczne oświetlenie w prezentacji
  if (typeof opts.onPhotoMode === 'function') {
    try { opts.onPhotoMode(); } catch (e) { console.warn('[share] Nie udało się włączyć trybu foto:', e && e.message); }
  }

  // 3) HUD + galeria
  const hud = ensureHud(manifest);
  ensureGallery(manifest, manifest.id);
  hud.classList.add('hidden');
  document.body.classList.add('share-mode');

  // 4) HDRI -> PMREM -> scene.environment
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
          console.warn('[share] Nie udało się ustawić HDRI — zostaje standardowe oświetlenie.', e && e.message);
        }
        resolve();
      }, undefined, (err) => {
        console.warn('[share] Nie udało się wczytać HDRI ' + hdriUrl + ' — zostaje standardowe oświetlenie.', (err && err.message) || '');
        hud.classList.remove('hidden'); // galeria zdjęć nadal działa
        resolve();
      });
    });
  } else {
    hud.classList.remove('hidden');
  }
  return manifest;
  } finally {
    hideBusy();
  }
}
