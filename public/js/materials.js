import * as THREE from 'three';
import * as store from './store.js';
import { pbrSpec, generateColorMap, generateFamilyMaps } from './pbr-textures.js';
import { finishPbr } from './front-style.js';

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

// Tryb VR: czyste materiały PBR (bez podglądu X-ray) niezależnie od stanu trybów diagnostycznych edytora.
let cleanMaterials = false;
export function setCleanMaterials(v) { cleanMaterials = !!v; }

export function preloadKrono() {
  if (kronoDisabled()) return;
  for (const id in KRONO_DECORS) {
    const code = KRONO_DECORS[id].code;
    if (!kronoCache.has(code)) {
      kronoCache.set(code, null); // rezerwacja, zeby nie ladowac dwa razy
      kronoLoader.load(kronoUrl(code), (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        kronoCache.set(code, t);
      }, undefined, () => { kronoCache.delete(code); });
    }
  }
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
  let mat;
  if (!md) mat = new THREE.MeshStandardMaterial({ color: 0x999999, roughness: 0.6 });
  else if (md.kind === 'wood') {
    const spec = pbrSpec(md);
    const rad = (grainDeg * Math.PI) / 180;
    const [rx, ry] = pbrRepeat(spec, el);
    // 1) Tekstura Kronospan (realne zdjecie dekoru), 2) fallback proceduralny PBR.
    const kcode = KRONO_DECORS[el.materialId];
    const ktex = kcode ? kronoMap(kcode.code) : null;
    const baseTex = ktex
      ? orientedTexture(ktex, rad, rx, ry)
      : orientedTexture(pbrColorTexture(md, spec), rad, rx, ry);
    const fam = pbrFamilyTextures(spec);
    const normalMap = orientedTexture(fam.normal, rad, rx, ry);
    const roughnessMap = orientedTexture(fam.roughness, rad, rx, ry);
    mat = new THREE.MeshPhysicalMaterial({
      map: baseTex,
      normalMap,
      normalScale: new THREE.Vector2(spec.normalScale, spec.normalScale),
      roughnessMap,
      metalnessMap: roughnessMap,
      roughness: 1.0,
      metalness: spec.metalness,
      clearcoat: 0.4,
      clearcoatRoughness: 0.3
    });
  } else if (md.kind === 'glass') {
    mat = new THREE.MeshPhysicalMaterial({ color: md.color, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, clearcoat: 1.0, clearcoatRoughness: 0.05 });
  } else if (md.kind === 'mirror') {
    // S275: lustro nie moze byc czarne bez srodowiska - jasny kolor + metalness 0.92; scene.js podpina envMap
    // (najpierw studio, potem probka CubeCamera odbijajaca wnetrze pomieszczenia).
    mat = new THREE.MeshPhysicalMaterial({ color: 0xe6edf3, roughness: 0.04, metalness: 0.92, envMapIntensity: 1.0 });
    mat.userData.isMirror = true;
  } else {
    // Laminat (gladki/matowy), kamien/beton, tkanina - proceduralne PBR.
    const spec = pbrSpec(md);
    const [rx, ry] = pbrRepeat(spec, el);
    const fam = pbrFamilyTextures(spec);
    const map = orientedTexture(pbrColorTexture(md, spec), 0, rx, ry);
    const normalMap = orientedTexture(fam.normal, 0, rx, ry);
    const roughnessMap = orientedTexture(fam.roughness, 0, rx, ry);
    const gloss = spec.subtype === 'gloss';
    const polished = spec.family === 'stone' && spec.subtype === 'marble';
    mat = new THREE.MeshPhysicalMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(spec.normalScale, spec.normalScale),
      roughnessMap,
      metalnessMap: roughnessMap,
      roughness: 1.0,
      metalness: spec.metalness,
      clearcoat: gloss ? 1.0 : (polished ? 0.5 : 0.3),
      clearcoatRoughness: gloss ? 0.05 : (polished ? 0.15 : 0.28)
    });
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
    if (store.workMode !== 'presentation') { mat.transparent = true; mat.opacity = 0.35; }
  }
  // Stabilna nazwa materialu - klucz grupowania w eksporcie GLB/FBX (tekstury uslojenia).
  mat.name = md ? (md.id + (md.kind === 'wood' ? ':' + grainDeg : '') + (el && (el.finish === 'mat' || el.finish === 'gloss') ? ':' + el.finish : '')) : 'default';
  return mat;
}
