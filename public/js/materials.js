import * as THREE from 'three';
import * as store from './store.js';

const woodTexCache = new Map();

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
const kronoCache = new Map(); // code -> THREE.Texture (po załadowaniu)

function kronoUrl(code) {
  const folder = code.charAt(0).toUpperCase();
  return 'https://kronospan.com/public/files/decors/kronodesign/' + folder + '/' + code + '.jpg';
}

// Wyłączenie zdjęć Kronospan (hotlink) — np. ?krono=0 w URL albo localStorage.setItem('stolarz_krono','0');
// Wtedy używane są wyłącznie proceduralne tekstury drewna (fallback).
function kronoDisabled() {
  try {
    if (typeof location !== 'undefined' && /[?&]krono=0(&|$)/.test(location.search)) return true;
    if (typeof localStorage !== 'undefined' && localStorage.getItem('stolarz_krono') === '0') return true;
  } catch (e) {}
  return false;
}

export function preloadKrono() {
  if (kronoDisabled()) return;
  for (const id in KRONO_DECORS) {
    const code = KRONO_DECORS[id].code;
    if (!kronoCache.has(code)) {
      kronoCache.set(code, null); // rezerwacja, żeby nie ładować dwa razy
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

// Generuje parę tekstur drewna: kolor (słoję) + bump (wypukłość słojów).
function makeWoodMaps(base) {
  const size = 1024;
  const draw = (light) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = light ? '#7d7d7d' : base;
    ctx.fillRect(0, 0, size, size);
    // szerokie słoje (podstawa)
    for (let i = 0; i < 340; i++) {
      const x = Math.random() * size;
      const w = 1.2 + Math.random() * 6;
      const y0 = Math.random() * size;
      const a = 0.02 + Math.random() * 0.07;
      ctx.strokeStyle = light ? 'rgba(255,255,255,' + a + ')' : 'rgba(50,28,12,' + a + ')';
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.bezierCurveTo(x + (Math.random() * 40 - 20), y0 + size * 0.3, x + (Math.random() * 40 - 20), y0 + size * 0.7, x + (Math.random() * 16 - 8), y0 + size);
      ctx.stroke();
    }
    // drobne słoje (detal)
    for (let i = 0; i < 700; i++) {
      const x = Math.random() * size;
      const w = 0.4 + Math.random() * 1.2;
      const y0 = Math.random() * size;
      const a = 0.015 + Math.random() * 0.04;
      ctx.strokeStyle = light ? 'rgba(255,255,255,' + a + ')' : 'rgba(50,28,12,' + a + ')';
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.bezierCurveTo(x + (Math.random() * 24 - 12), y0 + size * 0.3, x + (Math.random() * 24 - 12), y0 + size * 0.7, x, y0 + size);
      ctx.stroke();
    }
    // subtelne pasy tonu (różnice barwy wzdłuż deski)
    for (let i = 0; i < 14; i++) {
      const y = Math.random() * size;
      const g = ctx.createLinearGradient(0, y, 0, y + size * 0.15);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, light ? 'rgba(0,0,0,' + (0.02 + Math.random() * 0.03) + ')' : 'rgba(30,15,5,' + (0.03 + Math.random() * 0.04) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, size, size * 0.15);
    }
    return c;
  };
  const map = new THREE.CanvasTexture(draw(false));
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(draw(true));
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

export function woodTexture(base) {
  if (!woodTexCache.has(base)) woodTexCache.set(base, makeWoodMaps(base));
  return woodTexCache.get(base);
}

export function materialFor(el) {
  const md = store.materialDef(el.materialId);
  let mat;
  if (!md) mat = new THREE.MeshStandardMaterial({ color: 0x999999, roughness: 0.6 });
  else if (md.kind === 'wood') {
    const rad = ((el.grain || 0) * Math.PI) / 180;
    const { bump } = woodTexture(md.color);
    const bumpTex = bump.clone(); bumpTex.needsUpdate = true; bumpTex.center.set(0.5, 0.5); bumpTex.rotation = rad;
    // 1) Tekstura Kronospan (realne zdjęcie dekoru), 2) fallback proceduralny.
    const kcode = KRONO_DECORS[el.materialId];
    const ktex = kcode ? kronoMap(kcode.code) : null;
    let tex;
    if (ktex) {
      tex = ktex.clone();
      tex.needsUpdate = true;
      tex.center.set(0.5, 0.5);
      tex.rotation = rad;
      const w = Math.max(1, el.width || 600), h = Math.max(1, el.height || 600);
      tex.repeat.set(Math.max(1, Math.round(w / 600)), Math.max(1, Math.round(h / 600)));
    } else {
      tex = woodTexture(md.color).map.clone();
      tex.needsUpdate = true; tex.center.set(0.5, 0.5); tex.rotation = rad;
    }
    mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.45, metalness: 0.02, bumpMap: bumpTex, bumpScale: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  } else if (md.kind === 'glass') {
    mat = new THREE.MeshPhysicalMaterial({ color: md.color, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, clearcoat: 1.0, clearcoatRoughness: 0.05 });
  } else if (md.kind === 'mirror') {
    mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, metalness: 1.0, envMapIntensity: 1.5 });
  } else {
    const gloss = /połysk|gloss|lakier/i.test(md.name || '');
    mat = new THREE.MeshPhysicalMaterial({ color: md.color, roughness: gloss ? 0.05 : 0.32, metalness: 0.02, clearcoat: gloss ? 1.0 : 0.35, clearcoatRoughness: gloss ? 0.05 : 0.25 });
  }
  if (store.xray) { mat.transparent = true; mat.opacity = 0.35; }
  return mat;
}
