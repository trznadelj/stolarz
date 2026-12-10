import * as THREE from 'three';
import * as store from './store.js';

const woodTexCache = new Map();

export function woodTexture(base) {
  if (woodTexCache.has(base)) return woodTexCache.get(base);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    const y = Math.random() * 256;
    ctx.strokeStyle = 'rgba(60,35,15,' + (0.04 + Math.random() * 0.1) + ')';
    ctx.lineWidth = 0.4 + Math.random() * 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(64, y + (Math.random() * 10 - 5), 192, y + (Math.random() * 10 - 5), 256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  woodTexCache.set(base, tex);
  return tex;
}

export function materialFor(el) {
  const md = store.materialDef(el.materialId);
  let mat;
  if (!md) mat = new THREE.MeshStandardMaterial({ color: 0x999999 });
  else if (md.kind === 'wood') {
    const tex = woodTexture(md.color).clone();
    tex.needsUpdate = true;
    tex.center.set(0.5, 0.5);
    tex.rotation = ((el.grain || 0) * Math.PI) / 180;
    mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, metalness: 0.05 });
  } else {
    mat = new THREE.MeshStandardMaterial({ color: md.color, roughness: 0.6, metalness: 0.05 });
  }
  if (store.xray) { mat.transparent = true; mat.opacity = 0.35; }
  return mat;
}
