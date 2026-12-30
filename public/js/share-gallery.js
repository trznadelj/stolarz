// S675: pokazy share (fotki, read-only) w galerii „Wszystkie przykłady…" razem z pokojami demo.
// Karty .room-card z tagiem „pokaz" — widoczne dla filtrów/tagów S612 (przebudowa listy po doładowaniu manifestów).
import { parseShareManifest, shareManifestUrl, shareAssetUrl } from './share-manifest.js';

export const SHARE_GALLERY_IDS = ['kuchnia', 'biuro', 'kuchnia-z-wyspa'];

export async function initShareGallery(opts) {
  const o = opts || {};
  const ctx = o.ctx || {};
  if (typeof fetch !== 'function' || typeof document === 'undefined' || !document.createElement) return 0;
  let manifests = [];
  try {
    manifests = (await Promise.all(SHARE_GALLERY_IDS.map(async (id) => {
      try {
        const url = shareManifestUrl(id);
        const res = url ? await fetch(url, { cache: 'no-cache' }) : null;
        if (!res || !res.ok) return null;
        const m = parseShareManifest(await res.json());
        return m && m.id === id ? m : null;
      } catch (e) { return null; }
    }))).filter(Boolean);
  } catch (e) { return 0; }
  if (!manifests.length) return 0;
  const grid = ctx.$ ? ctx.$('rooms-grid') : document.getElementById('rooms-grid');
  if (!grid) return 0;
  const sec = document.createElement('section');
  sec.className = 'rooms-group'; sec.dataset.roomGroup = 'share';
  const hh = document.createElement('h3'); hh.className = 'rooms-group-title'; hh.textContent = ctx.i18n.t('menu.examples.shareTitle'); sec.appendChild(hh);
  const gg = document.createElement('div'); gg.className = 'rooms-group-grid'; gg.dataset.roomsGroup = 'share'; sec.appendChild(gg);
  const tagTxt = ctx.i18n.t('menu.examples.shareTag');
  manifests.forEach((m) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tpl-card room-card fm-share-card';
    b.id = 'room-share-' + m.id; b.dataset.shareId = m.id; b.dataset.pvSlug = m.id;
    const img = document.createElement('img'); img.className = 'room-thumb room-thumb--render'; img.alt = '';
    img.src = (m.photos && m.photos.length) ? shareAssetUrl(m.id, m.photos[0]) : 'icons/app-192.png';
    img.onerror = () => { img.onerror = null; img.src = 'icons/app-192.png'; };
    b.appendChild(img);
    const tag = document.createElement('span'); tag.className = 'room-render-badge fm-share-tag'; tag.textContent = tagTxt; b.appendChild(tag);
    const title = document.createElement('b'); title.textContent = m.title + (m.night ? ' (' + ctx.i18n.t('share.night') + ')' : ''); b.appendChild(title);
    const sub = document.createElement('span'); sub.className = 'tpl-sub'; sub.textContent = ctx.i18n.t('share.menu.sub'); b.appendChild(sub);
    b.onclick = () => {
      const ov = ctx.$ ? ctx.$('overlay-rooms') : null; if (ov) ov.classList.add('hidden');
      const mb = ctx.$ ? ctx.$('btn-share-' + m.id) : null;
      if (mb && typeof mb.click === 'function') mb.click();
      else { try { location.href = location.pathname + '?share=' + encodeURIComponent(m.id) + location.hash; } catch (e) {} }
    };
    gg.appendChild(b);
  });
  grid.appendChild(sec);
  grid.__roomsFilter = null; // S675: przebuduj listę/tagi S612 z kartami pokazów
  try { if (o.roomsFilterUi && o.roomsFilterUi.bindRoomsFilter) o.roomsFilterUi.bindRoomsFilter(ctx); } catch (e) {}
  return manifests.length;
}
