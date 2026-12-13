import * as THREE from 'three';
import * as store from './store.js';

const woodTexCache = new Map();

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
    const { map, bump } = woodTexture(md.color);
    const rad = ((el.grain || 0) * Math.PI) / 180;
    const tex = map.clone(); tex.needsUpdate = true; tex.center.set(0.5, 0.5); tex.rotation = rad;
    const bumpTex = bump.clone(); bumpTex.needsUpdate = true; bumpTex.center.set(0.5, 0.5); bumpTex.rotation = rad;
    mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.45, metalness: 0.02, bumpMap: bumpTex, bumpScale: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  } else if (md.kind === 'glass') {
    mat = new THREE.MeshPhysicalMaterial({ color: md.color, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, clearcoat: 1.0, clearcoatRoughness: 0.05 });
  } else {
    const gloss = /połysk|gloss|lakier/i.test(md.name || '');
    mat = new THREE.MeshPhysicalMaterial({ color: md.color, roughness: gloss ? 0.05 : 0.32, metalness: 0.02, clearcoat: gloss ? 1.0 : 0.35, clearcoatRoughness: gloss ? 0.05 : 0.25 });
  }
  if (store.xray) { mat.transparent = true; mat.opacity = 0.35; }
  return mat;
}
