// S730: lokalne zestawy PBR z CC0 (Poly Haven / ambientCG) — 1K WebP w public/textures/pbr/<zestaw>/.
// Mapy: albedo.webp (sRGB), normal.webp (GL, linear), roughness.webp (linear), opcjonalnie metalness.webp (linear).
// Leniwe ladowanie: materialFor() wola requestPbrSet() tylko dla materialow uzywanych w scenie; tekstury nie blokuja startu.
// Brak plikow / blad / offline / ?pbrtex=0 albo localStorage stolarz_pbrtex='0' -> materialy.js uzywa dotychczasowego
// pipeline (Kronospan / proceduralny PBR) bez bledu.
// S732 (po ocenie Krytyka S731): DOMYSLNIE lokalne PBR tylko dla trawertynu (PBR_DEFAULT_MATERIALS); reszta materialow
// wraca do starego pipeline (Kronospan / mikrostruktura / procedura). ?pbrtex=1 / localStorage stolarz_pbrtex='1' wlacza
// PBR dla WSZYSTKICH skonfigurowanych materialow (testy), ?pbrtex=0 wylacza calkowicie.
import * as THREE from 'three';

export const PBR_LOCAL_VERSION = 1;
export const PBR_LOCAL_BASE = 'textures/pbr/';

// materialId -> zestaw. repeatMm = realny rozmiar kafla tekstury w mm (repeat = wymiar elementu / repeatMm).
// tint: '#ffffff' (bez tintu) albo 'md' (kolor materialu zmieszany z biela wg tintMix — np. ciemne/jasne lastryko, wenge).
export const PBR_LOCAL_SETS = Object.freeze({
  'm-sonoma18': Object.freeze({ set: 'oak-veneer-01', repeatMm: 600, normalScale: 0.85, tint: '#ffffff', source: 'Poly Haven oak_veneer_01' }),
  'm-oak-natural18': Object.freeze({ set: 'oak-veneer-02', repeatMm: 600, normalScale: 0.85, tint: '#ffffff', source: 'Poly Haven oak_veneer_02' }),
  'm-walnut18': Object.freeze({ set: 'black-walnut', repeatMm: 600, normalScale: 0.9, tint: '#ffffff', source: 'Poly Haven black_walnut_veneer_02' }),
  'm-wenge18': Object.freeze({ set: 'black-walnut', repeatMm: 600, normalScale: 0.9, tint: 'md', tintMix: 0.6, source: 'Poly Haven black_walnut_veneer_02 (tint)' }),
  'm-travertine18': Object.freeze({ set: 'travertine', repeatMm: 900, normalScale: 0.6, tint: '#ffffff', source: 'ambientCG Travertine009' }),
  'm-travertine-honed18': Object.freeze({ set: 'travertine', repeatMm: 900, normalScale: 0.6, tint: '#ffffff', source: 'ambientCG Travertine009' }),
  'm-travertine-slab10': Object.freeze({ set: 'travertine', repeatMm: 900, normalScale: 0.6, tint: '#ffffff', source: 'ambientCG Travertine009' }),
  'm-terrazzo18': Object.freeze({ set: 'terrazzo', repeatMm: 1000, normalScale: 0.5, tint: 'md', tintMix: 0.35, source: 'Poly Haven terrazzo_tiles (tint)' }),
  'm-terrazzo-light18': Object.freeze({ set: 'terrazzo', repeatMm: 1000, normalScale: 0.5, tint: 'md', tintMix: 0.25, source: 'Poly Haven terrazzo_tiles (tint)' }),
  'm-brass18': Object.freeze({ set: 'brass', repeatMm: 380, normalScale: 0.4, tint: '#ffffff', metalness: 1.0, metalnessMap: true, source: 'ambientCG Metal048A' })
});

// S732: domyslnie PBR tylko trawertyn; '?pbrtex=1'/'stolarz_pbrtex=1' -> wszystkie zestawy; '0' -> off.
export const PBR_DEFAULT_MATERIALS = Object.freeze(['m-travertine18', 'm-travertine-honed18', 'm-travertine-slab10']);
export function pbrDefaultOn(materialId) { return PBR_DEFAULT_MATERIALS.indexOf(materialId) >= 0; }
export function pbrMode() {
  try {
    if (typeof location !== 'undefined' && location && typeof location.search === 'string') {
      const m = String(location.search).match(/[?&](?:pbrtex|pbrlocal)=(0|1)(&|$)/);
      if (m) return m[1] === '1' ? 'all' : 'off';
    }
    if (typeof localStorage !== 'undefined') {
      const v = localStorage.getItem('stolarz_pbrtex');
      if (v === '0') return 'off';
      if (v === '1') return 'all';
    }
  } catch (e) {}
  return 'default';
}
export function pbrSetConfig(materialId) {
  const raw = PBR_LOCAL_SETS[materialId];
  if (!raw) return null;
  const mode = pbrMode();
  if (mode === 'off') return null;
  if (mode === 'default' && !pbrDefaultOn(materialId)) return null; // S732: domyslnie tylko trawertyn
  return raw;
}
export function pbrSetKinds(cfg) { const k = ['albedo', 'normal', 'roughness']; if (cfg && cfg.metalnessMap) k.push('metalness'); return k; }
export function pbrSetUrl(set, kind) { return PBR_LOCAL_BASE + set + '/' + kind + '.webp'; }

export function isPbrLocalDisabled() { return pbrMode() === 'off'; }

const loadedSets = new Map(); // set -> { map, normalMap, roughnessMap, metalnessMap }
const loadingSets = new Map(); // set -> Promise
const failedSets = new Set();
let onLoadedCb = null;
let notifyTimer = null;

// Wywolywane raz po zaladowaniu kompletu (z debounce ~250 ms) — materials.js podpina przebudowe materialow.
export function setPbrOnLoaded(cb) { onLoadedCb = typeof cb === 'function' ? cb : null; }
export function resetPbrLocalCache() { loadedSets.clear(); loadingSets.clear(); failedSets.clear(); }

// Stan zestawu dla materialu: 'idle' | 'loading' | 'loaded' | 'failed' | 'disabled'
export function pbrSetState(materialId) {
  if (!PBR_LOCAL_SETS[materialId]) return 'none';
  const cfg = pbrSetConfig(materialId);
  if (!cfg) return 'disabled'; // S732: wylaczone trybem (off albo domyslnie poza trawertynem)
  if (loadedSets.has(cfg.set)) return 'loaded';
  if (failedSets.has(cfg.set)) return 'failed';
  if (loadingSets.has(cfg.set)) return 'loading';
  return 'idle';
}

export function getLoadedPbrSet(materialId) {
  const cfg = pbrSetConfig(materialId);
  if (!cfg) return null;
  const rec = loadedSets.get(cfg.set);
  if (!rec) return null;
  return Object.assign({ cfg }, rec);
}

function loadTex(loader, set, kind, srgb) {
  return new Promise((resolve, reject) => {
    loader.load(pbrSetUrl(set, kind), (tex) => {
      try {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; // albedo sRGB; normal/rough/metal linear
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
      } catch (e) {}
      resolve(tex);
    }, undefined, (err) => reject(err || new Error('load ' + kind)));
  });
}

function scheduleNotify() {
  if (!onLoadedCb) return;
  try { clearTimeout(notifyTimer); } catch (e) {}
  notifyTimer = setTimeout(() => { notifyTimer = null; try { onLoadedCb(); } catch (e) {} }, 250);
}

// Leniwe pobranie kompletu (tylko w przegladarce; w Node/testach lub przy braku THREE.TextureLoader — bez efektu).
export function requestPbrSet(materialId) {
  const cfg = pbrSetConfig(materialId);
  if (!cfg) return null; // S732: brak konfiguracji / tryb wylaczony / domyslnie nie-trawertyn
  if (loadedSets.has(cfg.set) || failedSets.has(cfg.set) || loadingSets.has(cfg.set)) return loadingSets.get(cfg.set) || null;
  if (typeof document === 'undefined' || !document || typeof THREE.TextureLoader !== 'function') return null;
  if (typeof window === 'undefined' || typeof window.Image !== 'function') return null; // Node/testy (takze z shimem DOM) — nie laduj tekstur
  if (typeof process !== 'undefined' && process.versions && process.versions.node) return null; // testy Node: bez pobierania tekstur
  const loader = new THREE.TextureLoader();
  try { loader.setCrossOrigin('anonymous'); } catch (e) {}
  const p = Promise.all([loadTex(loader, cfg.set, 'albedo', true), loadTex(loader, cfg.set, 'normal', false), loadTex(loader, cfg.set, 'roughness', false)])
    .then(([map, normalMap, roughnessMap]) => (cfg.metalnessMap ? loadTex(loader, cfg.set, 'metalness', false).catch(() => null) : Promise.resolve(null)).then((metalnessMap) => ({ map, normalMap, roughnessMap, metalnessMap: metalnessMap || null })))
    .then((rec) => {
      loadedSets.set(cfg.set, rec);
      loadingSets.delete(cfg.set);
      scheduleNotify();
      return rec;
    })
    .catch((err) => {
      loadingSets.delete(cfg.set);
      failedSets.add(cfg.set); // fallback: Kronospan/procedura, bez bledu UI
      try { console.warn('[pbr-local] nie wczytano zestawu ' + cfg.set + ' — fallback proceduralny', err && (err.message || err)); } catch (e) {}
      return null;
    });
  loadingSets.set(cfg.set, p);
  return p;
}

export function pbrLocalDebug() {
  return { version: PBR_LOCAL_VERSION, mode: pbrMode(), defaultMaterials: [...PBR_DEFAULT_MATERIALS], sets: [...new Set(Object.values(PBR_LOCAL_SETS).map((c) => c.set))], loaded: [...loadedSets.keys()], failed: [...failedSets], loading: [...loadingSets.keys()] };
}
