import * as THREE from 'three';
import * as store from './store.js';
import { pbrSpec, generateColorMap, generateFamilyMaps, heightBufferToNormal } from './pbr-textures.js';
import { microLayersFor } from './materials-pbr.js'; // S485: mikrostrktura PBR (albedo + normal + ORM/AO 1024 px) dla kluczowych materiałów
import { finishPbr } from './front-style.js';
import { pbrSetConfig, pbrSetState, getLoadedPbrSet, requestPbrSet, setPbrOnLoaded } from './pbr-sets.js'; // S730: lokalne PBR CC0 (lazy, fallback do Kronospan/procedury)

// Realne tekstury Kronospan (Kronodesign Standard). Obrazy pobierane z CDN Kronospan
// (Access-Control-Allow-Origin: *), z proceduralnym fallbackiem, gdy brak internetu.
export const KRONO_DECORS = {
  'm-sonoma18': { code: '3025', name: 'Light Vintage Oak' },
  'm-oak-natural18': { code: '8431', name: 'Fine Oak' },
  'm-oak-rustic18': { code: '5194', name: 'Oxide Vintage Oak' },
  'm-oak-sherwood18': { code: '8921', name: 'Ferrara Oak' },
  'm-buk18': { code: '0381', name: 'Classic Beech' },
  'm-ash18': { code: '1715', name: 'Birch' },
  'm-walnut18': { code: '0729', name: 'Walnut' },
  'm-wenge18': { code: '0854', name: 'Wenge' }
};

const kronoLoader = new THREE.TextureLoader();
kronoLoader.setCrossOrigin('anonymous');
const kronoCache = new Map(); // code -> THREE.Texture (po zaladowaniu)

function kronoUrl(code) {
  const folder = code.charAt(0).toUpperCase();
  return 'https://kronospan.com/public/files/decors/kronodesign/' + folder + '/' + code + '.jpg';
}

// Wylaczenie zdjec Kronospan (hotlink) - np. ?krono=0 w URL albo localStorage.setItem('stolarz_krono','0');
// Wtedy uzywane sa wylacznie proceduralne tekstury drewna (fallback).
function kronoDisabled() {
  try {
    if (typeof location !== 'undefined' && /[?&]krono=0(&|$)/.test(location.search)) return true;
    if (typeof localStorage !== 'undefined' && localStorage.getItem('stolarz_krono') === '0') return true;
  } catch (e) {}
  return false;
}

// S730: po zaladowaniu lokalnego zestawu PBR odswiez scene (przebudowa materialow; debounce w pbr-sets.js).
setPbrOnLoaded(() => { try { if (store.hooks && typeof store.hooks.afterStateChange === 'function') store.hooks.afterStateChange(); } catch (e) {} });

// Tryb VR: czyste materiały PBR (bez podglądu X-ray) niezależnie od stanu trybów diagnostycznych edytora.
let cleanMaterials = false;
export function setCleanMaterials(v) { cleanMaterials = !!v; }

const kronoFailed = new Set(); // S621: nie ponawiaj pobrania, gdy plik jest niedostępny
function loadKronoCode(code) {
  if (kronoDisabled() || !code || kronoCache.has(code) || kronoFailed.has(code)) return;
  if (typeof document === 'undefined' || typeof document.createElementNS !== 'function') return; // S621: poza przeglądarką (testy Node) bez TextureLoader
  kronoCache.set(code, null); // rezerwacja, zeby nie ladowac dwa razy
  kronoLoader.load(kronoUrl(code), (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    kronoCache.set(code, t);
  }, undefined, () => { kronoCache.delete(code); kronoFailed.add(code); });
}
// S621: preload tylko na żądanie — bez argumentu wszystkie dekory (zgodność), z listą id tylko wskazane.
export function preloadKrono(ids) {
  if (kronoDisabled()) return;
  const list = Array.isArray(ids) ? ids : Object.keys(KRONO_DECORS);
  for (const id of list) { const d = KRONO_DECORS[id]; if (d) loadKronoCode(d.code); }
}

function kronoMap(code) {
  if (kronoDisabled()) return null;
  const t = kronoCache.get(code);
  return (t && t.image && t.image.complete) ? t : null;
}

// --- Proceduralne tekstury PBR (kolor + normalna + roughness) ---
// Generowane w pbr-textures.js (czysty JS, bez DOM). Tu opakowane w THREE.DataTexture
// i cache'owane: kolor per dekor, mapa normalnych i roughness wspolne dla rodziny materialu.
const colorTexCache = new Map(); // klucz -> THREE.DataTexture (sRGB)
const familyTexCache = new Map(); // klucz -> { normal, roughness }

function makeDataTexture(bytes, size, srgb) {
  const tex = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function pbrColorTexture(md, spec) {
  const key = spec.family + '|' + spec.subtype + '|' + (spec.seed >>> 0) + '|' + String(md.color || '') + '|' + spec.size;
  if (!colorTexCache.has(key)) {
    colorTexCache.set(key, makeDataTexture(generateColorMap(spec, md.color), spec.size, true));
  }
  return colorTexCache.get(key);
}

// S485: mikrostrktura PBR (3 warstwy: albedo + normal + ORM z AO) dla kluczowych materiałów — cache per dekor.
// Brak recepty / błąd generowania → null i stary pipeline (color + family normal/roughness) bez zmian.
const microTexCache = new Map();
const MICRO_AO_INTENSITY = 0.55;
// S518: w przegladarce domyslnie 512 px (4x szybsza generacja i 4x mniej pamieci; 1024 tylko na zyczenie ?pbr=1024).
// W Node/testach domyslnie 0 (=1024 px) — testy S485 sprawdzaja pelna jakosc.
// S528: tryb TV — calkowicie wylaczamy mikrostruktury PBR (czyste kolory + tekstury podstawowe).
let microEnabled = true;
export function setMicroEnabled(v) { microEnabled = !!v; return microEnabled; }
export function isMicroEnabled() { return microEnabled; }
export function defaultBrowserMicroSize(search) {
  try { return /[?&]pbr=1024/.test(String(search == null ? '' : search)) ? 0 : 512; } catch (e) { return 512; }
}
const MICRO_BROWSER = (typeof location !== 'undefined' && location && typeof location.search === 'string');
let microSizeOverride = MICRO_BROWSER ? defaultBrowserMicroSize(location.search) : 0;
export function setMicroSize(n) { const v = Number(n); microSizeOverride = (v > 0 && v < 1024) ? Math.round(v) : 0; return microSizeOverride; }
export function getMicroSize() { return microSizeOverride; }
// S521: tryb ray tracingu — zwalniamy mapy mikrostruktur PBR (3 duze mapy x kazdy dekor) i nie generujemy ich
// w pelnym rozmiarze; po wyjsciu cache odbuduja sie leniwie. Zwraca 0 zawsze (brak PBR w raytrace).
let raytraceSizeBackup = null;
export function enterRaytraceMode() {
  if (raytraceSizeBackup == null) raytraceSizeBackup = microSizeOverride;
  // 256 px: pathtracer i tak probkuje z ograniczona rozdzielczoscia — 4x mniej pamieci niz 512
  setMicroSize(256);
  freeMicroTextures();
  return microSizeOverride;
}
export function leaveRaytraceMode() {
  const prev = raytraceSizeBackup == null ? microSizeOverride : raytraceSizeBackup;
  raytraceSizeBackup = null;
  setMicroSize(prev);
  freeMicroTextures();
  return microSizeOverride;
}
export function freeMicroTextures() {
  let n = 0;
  microTexCache.forEach((rec) => {
    if (!rec) return;
    for (const k of ['albedo', 'normal', 'orm']) {
      try { if (rec[k] && rec[k].dispose) { rec[k].dispose(); n++; } } catch (e) {}
    }
  });
  microTexCache.clear();
  return n;
}
export function isRaytraceMicroMode() { return raytraceSizeBackup != null; }
export function microCacheSize() { return microTexCache.size; }
function microTextures(md) {
  if (!microEnabled) return null; // S528: TV ultra-light — bez PBR
  const key = [md.id, md.color || '', md.kind || '', md.category || '', md.name || '', md.fluted ? 1 : 0, md.honed ? 1 : 0, md.terrazzo ? 1 : 0, md.brick ? 1 : 0, md.brass ? 1 : 0, microSizeOverride].join('|');
  if (microTexCache.has(key)) return microTexCache.get(key);
  let out = null;
  try {
    const rec = microLayersFor(md, microSizeOverride ? { size: microSizeOverride } : undefined);
    if (rec) {
      out = {
        spec: rec.spec, recipe: rec.recipe.id, size: rec.size,
        albedo: makeDataTexture(rec.albedo, rec.size, true),
        normal: makeDataTexture(rec.normal, rec.size, false),
        orm: makeDataTexture(rec.orm, rec.size, false)
      };
    }
  } catch (e) { out = null; } // fallback: stary pipeline PBR
  microTexCache.set(key, out);
  return out;
}

function pbrFamilyTextures(spec) {
  const key = spec.family + '|' + spec.subtype + '|' + spec.size + '|' + spec.normalStrength;
  if (!familyTexCache.has(key)) {
    const maps = generateFamilyMaps(spec);
    familyTexCache.set(key, {
      normal: makeDataTexture(maps.normal, maps.size, false),
      roughness: makeDataTexture(maps.roughness, maps.size, false)
    });
  }
  return familyTexCache.get(key);
}

// Klon tekstury z wlasnym powtorzeniem/obrotem - dane zrodlowe sa wspoldzielone (jedna tekstura GPU).
function orientedTexture(base, rotation, repeatX, repeatY) {
  const tex = base.clone();
  tex.needsUpdate = true;
  tex.center.set(0.5, 0.5);
  tex.rotation = rotation || 0;
  tex.repeat.set(Math.max(1, repeatX || 1), Math.max(1, repeatY || 1));
  return tex;
}

function pbrRepeat(spec, el) {
  const scale = spec.textureScale || 600;
  const w = Math.max(1, (el && el.width) || 600);
  const h = Math.max(1, (el && el.height) || 600);
  return [Math.max(1, Math.round(w / scale)), Math.max(1, Math.round(h / scale))];
}

const legacyWoodCache = new Map();
let reededGlassTex = null;
// S381: tekstury szkła ryflowanego (24 pionowych pręg): normalna + alfa (rowki mleczniejsze).
function reededGlassMaps() {
  if (reededGlassTex) return reededGlassTex;
  const N = 128, height = new Float32Array(N * N), alpha = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ph = (x / N) * 24 * Math.PI * 2;
    height[y * N + x] = 0.5 + 0.5 * Math.sin(ph);
    const g = Math.round(175 + 70 * (0.5 + 0.5 * Math.cos(ph)));
    const o = (y * N + x) * 4; alpha[o] = 255; alpha[o + 1] = g; alpha[o + 2] = g; alpha[o + 3] = 255;
  }
  const normal = makeDataTexture(heightBufferToNormal(height, N, N, 2.6, true), N, false);
  const alphaTex = new THREE.DataTexture(alpha, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  alphaTex.wrapS = alphaTex.wrapT = THREE.RepeatWrapping; alphaTex.magFilter = THREE.LinearFilter; alphaTex.minFilter = THREE.LinearFilter; alphaTex.needsUpdate = true;
  reededGlassTex = { normal, alpha: alphaTex };
  return reededGlassTex;
}

// Zgodnosc wsteczna: komplet proceduralnych tekstur drewna (kolor + normalna + roughness).
export function woodTexture(base) {
  const key = String(base || '');
  if (!legacyWoodCache.has(key)) {
    const color = base || '#b89468';
    const spec = pbrSpec({ id: 'wood:' + key, kind: 'wood', color });
    const fam = pbrFamilyTextures(spec);
    legacyWoodCache.set(key, {
      map: pbrColorTexture({ color }, spec),
      normalMap: fam.normal,
      roughnessMap: fam.roughness
    });
  }
  return legacyWoodCache.get(key);
}

export function materialFor(el, grainOverride) {
  const md = store.materialDef(el.materialId);
  const grainDeg = (grainOverride === 0 || grainOverride === 90) ? grainOverride : (el.grain || 0);
  // S730: lokalny zestaw PBR CC0 (gdy skonfigurowany — leniwie pobierany; zaladowany ma pierwszenstwo przed Kronospan/procedura).
  const localCfg = md ? pbrSetConfig(md.id) : null;
  let localState = localCfg ? pbrSetState(md.id) : 'none';
  if (localCfg && localState === 'idle') { const started = requestPbrSet(md.id); localState = started ? 'loading' : 'unavailable'; } // Node/testy/brak DOM = unavailable -> stary pipeline
  const local = (localCfg && localState === 'loaded') ? getLoadedPbrSet(md.id) : null;
  const localPending = localState === 'loading';
  let localTint = null;
  if (local) { localTint = 0xffffff; if (localCfg.tint === 'md') { try { const cc = new THREE.Color(md.color || '#ffffff'); const k = Math.max(0, Math.min(1, localCfg.tintMix != null ? localCfg.tintMix : 1)); localTint = new THREE.Color(1 + (cc.r - 1) * k, 1 + (cc.g - 1) * k, 1 + (cc.b - 1) * k); } catch (e) { localTint = 0xffffff; } } }
  let mat;
  if (!md) mat = new THREE.MeshStandardMaterial({ color: 0x999999, roughness: 0.6 });
  else if (md.kind === 'wood') {
    const spec = pbrSpec(md);
    const rad = (grainDeg * Math.PI) / 180;
    // S385: fluted — stały rytm żłobków (24 na 600 mm) niezależnie od szerokości frontu (klasyczny repeat dawał 2 tony dębu).
    const woodRepeat = local ? { textureScale: localCfg.repeatMm || spec.textureScale } : spec;
    const [rx, ry] = (md.fluted && el && el.width) ? [Math.max(0.08, (Number(el.width) || 600) / 600), Math.max(0.08, (Number(el.height) || 600) / 600)] : pbrRepeat(woodRepeat, el);
    // S730: 0) lokalne PBR CC0 (gdy zaladowane), 1) Tekstura Kronospan, 2) fallback proceduralny PBR.
    const kcode = KRONO_DECORS[el.materialId];
    const allowKrono = !localCfg || localState === 'failed' || localState === 'disabled' || localState === 'unavailable'; // lokalne PBR ma pierwszenstwo (gdy niedostepne/brak DOM -> Kronospan/procedura)
    if (allowKrono && kcode && !kronoMap(kcode.code)) loadKronoCode(kcode.code); // S621: tekstura Kronospan pobierana dopiero gdy dekor jest w scenie
    const ktex = (allowKrono && kcode) ? kronoMap(kcode.code) : null;
    // S485: mikrostrktura PBR (gdy jest recepta i brak zdjęcia Kronospan) — inaczej stary pipeline.
    const micro = (local || localPending || ktex) ? null : microTextures(md);
    const noPbr = !local && !microEnabled && !ktex; // S528: TV — tylko kolor (bez map normal/ORM i bez generowania PBR)
    const baseTex = local
      ? orientedTexture(local.map, rad, rx, ry)
      : (ktex ? orientedTexture(ktex, rad, rx, ry) : orientedTexture(micro ? micro.albedo : pbrColorTexture(md, spec), rad, rx, ry));
    const fam = (local || micro || noPbr) ? null : pbrFamilyTextures(spec);
    const normalMap = local ? orientedTexture(local.normalMap, rad, rx, ry) : ((micro || fam) ? orientedTexture(micro ? micro.normal : fam.normal, rad, rx, ry) : null);
    const roughnessMap = local ? orientedTexture(local.roughnessMap, rad, rx, ry) : ((micro || fam) ? orientedTexture(micro ? micro.orm : fam.roughness, rad, rx, ry) : null);
    const woodNS = local ? (localCfg.normalScale != null ? localCfg.normalScale : 0.85) : spec.normalScale;
    mat = new THREE.MeshPhysicalMaterial({
      map: baseTex,
      normalMap,
      normalScale: new THREE.Vector2(woodNS, woodNS),
      roughnessMap,
      metalnessMap: local ? null : roughnessMap,
      roughness: 1.0,
      metalness: local ? (localCfg.metalness != null ? localCfg.metalness : spec.metalness) : spec.metalness,
      clearcoat: 0.4,
      clearcoatRoughness: 0.3,
      color: localTint != null ? localTint : 0xffffff
    });
    if (micro) { mat.aoMap = orientedTexture(micro.orm, rad, rx, ry); mat.aoMapIntensity = MICRO_AO_INTENSITY; } // S485: ORM (R=AO)
  } else if (md.kind === 'glass') {
    // S381: szkło ryflowane (reeded) — pionowe pręgi (mapa normalnych + alfa rowków); zwykłe szkło bez zmian.
    if (md.reeded) {
      const tx = reededGlassMaps();
      const rx = Math.max(1, Math.round((el.width || 400) / 380));
      mat = new THREE.MeshPhysicalMaterial({ color: md.color, roughness: 0.24, metalness: 0, transparent: true, opacity: 0.62, depthWrite: false, clearcoat: 0.7, clearcoatRoughness: 0.12, normalMap: orientedTexture(tx.normal, 0, rx, 1), normalScale: new THREE.Vector2(1.8, 1.8), alphaMap: orientedTexture(tx.alpha, 0, rx, 1) });
    } else {
      mat = new THREE.MeshPhysicalMaterial({ color: md.color, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, clearcoat: 1.0, clearcoatRoughness: 0.05 });
    }
  } else if (md.kind === 'mirror') {
    // S275: lustro nie moze byc czarne bez srodowiska - jasny kolor + metalness 0.92; scene.js podpina envMap
    // (najpierw studio, potem probka CubeCamera odbijajaca wnetrze pomieszczenia).
    mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0.92, envMapIntensity: 1.0 }); // S373: czystsze, jaśniejsze odbicie
    mat.userData.isMirror = true;
  } else {
    // Laminat (gladki/matowy), kamien/beton, tkanina - proceduralne PBR (S485: mikrostrktura 3 warstwy, gdy jest recepta).
    const spec = pbrSpec(md);
    const [rx, ry] = pbrRepeat(local ? { textureScale: localCfg.repeatMm || spec.textureScale } : spec, el);
    const micro = (local || localPending) ? null : microTextures(md);
    const fam = (local || micro || !microEnabled) ? null : pbrFamilyTextures(spec); // S528: TV — bez PBR (tylko kolor)
    const map = orientedTexture(local ? local.map : (micro ? micro.albedo : pbrColorTexture(md, spec)), 0, rx, ry);
    const normalMap = local ? orientedTexture(local.normalMap, 0, rx, ry) : ((micro || fam) ? orientedTexture(micro ? micro.normal : fam.normal, 0, rx, ry) : null);
    const roughnessMap = local ? orientedTexture(local.roughnessMap, 0, rx, ry) : ((micro || fam) ? orientedTexture(micro ? micro.orm : fam.roughness, 0, rx, ry) : null);
    const metalnessMap = local ? (local.metalnessMap ? orientedTexture(local.metalnessMap, 0, rx, ry) : null) : roughnessMap;
    const gloss = spec.subtype === 'gloss';
    const polished = spec.family === 'stone' && spec.subtype === 'marble';
    const plainNS = local ? (localCfg.normalScale != null ? localCfg.normalScale : 0.6) : spec.normalScale;
    mat = new THREE.MeshPhysicalMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(plainNS, plainNS),
      roughnessMap,
      metalnessMap,
      roughness: 1.0,
      metalness: local ? (localCfg.metalness != null ? localCfg.metalness : spec.metalness) : spec.metalness,
      clearcoat: gloss ? 1.0 : (polished ? 0.5 : 0.3),
      clearcoatRoughness: gloss ? 0.05 : (polished ? 0.15 : 0.28),
      color: localTint != null ? localTint : 0xffffff
    });
    if (micro) { mat.aoMap = orientedTexture(micro.orm, 0, rx, ry); mat.aoMapIntensity = MICRO_AO_INTENSITY; } // S485: ORM (R=AO)
    // S385: mosiądz szczotkowany (m-brass18) — metaliczny (S730: z lokalnym PBR zamiast procedury).
    if (md.brass && !local) { mat.map = null; mat.normalMap = null; mat.roughnessMap = null; mat.metalnessMap = null; mat.color = new THREE.Color(md.color || '#b08d57'); mat.metalness = 0.82; mat.roughness = 0.38; mat.clearcoat = 0.2; mat.clearcoatRoughness = 0.3; }
    if (md.brass && local) { mat.clearcoat = 0.15; mat.clearcoatRoughness = 0.3; mat.metalness = 1.0; }
  }
  // S237: wykończenie lakier mat / połysk (pole elementu finish) — mat ~0.62, połysk ~0.14 + clearcoat.
  // Lakier kryje strukturę: bez mapy roughness (gładka powłoka), normalna zostaje.
  if (el && (el.finish === 'mat' || el.finish === 'gloss') && md && md.kind !== 'glass' && md.kind !== 'mirror') {
    const fp = finishPbr(el.finish);
    mat.roughness = fp.roughness;
    mat.clearcoat = fp.clearcoat;
    mat.clearcoatRoughness = fp.clearcoatRoughness;
    if (mat.roughnessMap) { mat.roughnessMap = null; mat.metalnessMap = null; }
    mat.needsUpdate = true;
  }
  if (store.xray && !cleanMaterials) {
    // S275: X-ray to podglad edycji - w Prezentacji materialy zostaja nieprzezroczyste.
    mat.transparent = true; mat.opacity = 0.35; // S735: X-ray dziala takze w Prezentacji (gdy uzytkownik jawnie wlaczy)
  }
  // Stabilna nazwa materialu - klucz grupowania w eksporcie GLB/FBX (tekstury uslojenia).
  mat.name = md ? (md.id + (md.kind === 'wood' ? ':' + grainDeg : '') + (el && (el.finish === 'mat' || el.finish === 'gloss') ? ':' + el.finish : '')) : 'default';
  return mat;
}
