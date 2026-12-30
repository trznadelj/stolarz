// paintings.js — domyślne obrazy dekoracji „obraz": proceduralne grafiki rysowane na canvasie (bez plików zewnętrznych)
// oraz wczytywanie własnego zdjęcia użytkownika (JPG/PNG/WebP → dataURL, max 1024 px).
import * as THREE from 'three';
import { rng } from './canvas-utils.js';

export const PAINTING_STYLES = ['abstract', 'botanical', 'geometric', 'landscape'];
export const PAINTING_FRAMES = ['wood', 'black', 'gold', 'white'];

const ART_W = 640, ART_H = 800; // proporcje 4:5 (portret)

function grain(ctx, w, h, alpha) {
  const r = rng(1337);
  ctx.save();
  for (let i = 0; i < 5200; i++) {
    const x = r() * w, y = r() * h;
    ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,' + alpha + ')' : 'rgba(40,30,20,' + alpha + ')';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}

function drawAbstract(ctx, w, h) {
  // Boho: kremowe tło, terakota, granat, musztarda i łuki
  ctx.fillStyle = '#efe5d5'; ctx.fillRect(0, 0, w, h);
  // duży łuk musztardowy
  ctx.fillStyle = '#b58a5e';
  ctx.beginPath();
  ctx.arc(w * 0.58, h * 0.42, w * 0.30, Math.PI, Math.PI * 2);
  ctx.lineTo(w * 0.88, h * 0.62); ctx.lineTo(w * 0.28, h * 0.62); ctx.closePath(); ctx.fill();
  // koło terakota
  ctx.fillStyle = '#a9654a';
  ctx.beginPath(); ctx.arc(w * 0.28, h * 0.70, w * 0.21, 0, Math.PI * 2); ctx.fill();
  // organiczna plama granatowa
  ctx.fillStyle = '#3b3c38';
  ctx.beginPath();
  ctx.moveTo(w * 0.10, h * 0.20);
  ctx.bezierCurveTo(w * 0.30, h * 0.04, w * 0.46, h * 0.22, w * 0.36, h * 0.38);
  ctx.bezierCurveTo(w * 0.28, h * 0.50, w * 0.10, h * 0.44, w * 0.10, h * 0.20);
  ctx.fill();
  // jasny łuk kremowy na kole
  ctx.strokeStyle = '#f3ead9'; ctx.lineWidth = w * 0.022;
  ctx.beginPath(); ctx.arc(w * 0.28, h * 0.70, w * 0.13, Math.PI * 0.15, Math.PI * 1.15); ctx.stroke();
  // cienkie linie
  ctx.strokeStyle = '#2d2a26'; ctx.lineWidth = w * 0.008;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(w * 0.52, h * (0.68 + i * 0.055)); ctx.lineTo(w * 0.86, h * (0.68 + i * 0.055)); ctx.stroke();
  }
  // małe kropki
  ctx.fillStyle = '#c9a06a';
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(w * (0.14 + i * 0.05), h * 0.88, w * 0.012, 0, Math.PI * 2); ctx.fill(); }
  grain(ctx, w, h, 0.035);
}

function leaf(ctx, x, y, len, wid, ang, fill, vein) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(wid, -len * 0.28, wid * 0.85, -len * 0.78, 0, -len);
  ctx.bezierCurveTo(-wid * 0.85, -len * 0.78, -wid, -len * 0.28, 0, 0);
  ctx.fill();
  if (vein) {
    ctx.strokeStyle = vein; ctx.lineWidth = Math.max(2, wid * 0.05);
    ctx.beginPath(); ctx.moveTo(0, -len * 0.04); ctx.lineTo(0, -len * 0.94); ctx.stroke();
    ctx.lineWidth = Math.max(1.5, wid * 0.028);
    for (let i = 1; i <= 5; i++) {
      const yy = -len * (0.14 + i * 0.14);
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(wid * 0.62, yy - len * 0.08); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(-wid * 0.62, yy - len * 0.08); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBotanical(ctx, w, h) {
  // Botanika: kremowe tło, trzy duże liście monstery w zieleni + terakotowa doniczka
  ctx.fillStyle = '#f4eee1'; ctx.fillRect(0, 0, w, h);
  // delikatny okrąg tła
  ctx.fillStyle = 'rgba(210,196,170,0.35)';
  ctx.beginPath(); ctx.arc(w * 0.5, h * 0.42, w * 0.36, 0, Math.PI * 2); ctx.fill();
  // łodygi
  ctx.strokeStyle = '#3f5d3a'; ctx.lineWidth = w * 0.018; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(w * 0.50, h * 0.78); ctx.quadraticCurveTo(w * 0.46, h * 0.55, w * 0.36, h * 0.36); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.50, h * 0.78); ctx.quadraticCurveTo(w * 0.58, h * 0.52, w * 0.68, h * 0.30); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.50, h * 0.78); ctx.quadraticCurveTo(w * 0.50, h * 0.55, w * 0.50, h * 0.22); ctx.stroke();
  // liście
  leaf(ctx, w * 0.36, h * 0.38, h * 0.26, w * 0.13, -0.55, '#4f7a4a', '#2f5230');
  leaf(ctx, w * 0.68, h * 0.32, h * 0.28, w * 0.14, 0.5, '#5c8a52', '#355c34');
  leaf(ctx, w * 0.50, h * 0.24, h * 0.34, w * 0.16, 0.04, '#3f6b41', '#27452a');
  leaf(ctx, w * 0.40, h * 0.66, h * 0.16, w * 0.08, -1.05, '#6f9a62', '#3c5d38');
  leaf(ctx, w * 0.62, h * 0.64, h * 0.17, w * 0.085, 1.0, '#6a955d', '#3c5d38');
  // doniczka
  ctx.fillStyle = '#bf6a48';
  ctx.beginPath();
  ctx.moveTo(w * 0.37, h * 0.78); ctx.lineTo(w * 0.63, h * 0.78);
  ctx.lineTo(w * 0.59, h * 0.92); ctx.lineTo(w * 0.41, h * 0.92); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a55538';
  ctx.fillRect(w * 0.355, h * 0.755, w * 0.29, h * 0.035);
  grain(ctx, w, h, 0.03);
}

function drawGeometric(ctx, w, h) {
  // Geometria w stylu Bauhaus: krem, granat, terakota, musztarda, łuki i koła
  ctx.fillStyle = '#f0e8d8'; ctx.fillRect(0, 0, w, h);
  // siatka cienkich linii
  ctx.strokeStyle = 'rgba(45,42,38,0.16)'; ctx.lineWidth = 2;
  for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(w * i / 6, h * 0.08); ctx.lineTo(w * i / 6, h * 0.92); ctx.stroke(); }
  for (let i = 1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(w * 0.08, h * i / 8); ctx.lineTo(w * 0.92, h * i / 8); ctx.stroke(); }
  // duże koło granatowe
  ctx.fillStyle = '#3b3c38';
  ctx.beginPath(); ctx.arc(w * 0.40, h * 0.34, w * 0.24, 0, Math.PI * 2); ctx.fill();
  // półkole musztardowe
  ctx.fillStyle = '#b58a5e';
  ctx.beginPath(); ctx.arc(w * 0.62, h * 0.62, w * 0.26, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f0e8d8';
  ctx.beginPath(); ctx.arc(w * 0.62, h * 0.62, w * 0.12, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
  // ćwiartka terakota
  ctx.fillStyle = '#a9654a';
  ctx.beginPath(); ctx.moveTo(w * 0.14, h * 0.86); ctx.lineTo(w * 0.44, h * 0.86); ctx.arc(w * 0.44, h * 0.86, w * 0.30, Math.PI, Math.PI * 1.5); ctx.closePath(); ctx.fill();
  // trójkąt i pasek
  ctx.fillStyle = '#3b3c38';
  ctx.beginPath(); ctx.moveTo(w * 0.66, h * 0.14); ctx.lineTo(w * 0.86, h * 0.34); ctx.lineTo(w * 0.66, h * 0.34); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a9654a'; ctx.fillRect(w * 0.14, h * 0.56, w * 0.12, h * 0.12);
  ctx.strokeStyle = '#2d2a26'; ctx.lineWidth = w * 0.012;
  ctx.beginPath(); ctx.arc(w * 0.40, h * 0.34, w * 0.31, 0, Math.PI * 2); ctx.stroke();
  grain(ctx, w, h, 0.03);
}

function drawLandscape(ctx, w, h) {
  // Pejzaż: ciepłe niebo, słońce, warstwy gór i jezioro
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, '#f3d2b0'); sky.addColorStop(0.55, '#f0c39a'); sky.addColorStop(1, '#e8a982');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h * 0.62);
  // słońce
  ctx.fillStyle = '#fff1d6';
  ctx.beginPath(); ctx.arc(w * 0.66, h * 0.28, w * 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,241,214,0.35)';
  ctx.beginPath(); ctx.arc(w * 0.66, h * 0.28, w * 0.19, 0, Math.PI * 2); ctx.fill();
  // chmury
  ctx.fillStyle = 'rgba(255,245,232,0.75)';
  for (const [cx, cy, r] of [[0.24, 0.18, 0.050], [0.33, 0.20, 0.062], [0.42, 0.19, 0.045], [0.78, 0.40, 0.040], [0.86, 0.41, 0.050]]) {
    ctx.beginPath(); ctx.arc(w * cx, h * cy, w * r, 0, Math.PI * 2); ctx.fill();
  }
  const layer = (color, base, peaks) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, h * base);
    for (const [px, py] of peaks) ctx.lineTo(w * px, h * py);
    ctx.lineTo(w, h * base); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  };
  layer('#8f7f96', 0.62, [[0.0, 0.62], [0.18, 0.44], [0.34, 0.56], [0.52, 0.40], [0.72, 0.55], [0.88, 0.47], [1.0, 0.60]]);
  layer('#5d6f7d', 0.66, [[0.0, 0.66], [0.14, 0.55], [0.30, 0.63], [0.46, 0.52], [0.64, 0.62], [0.80, 0.56], [1.0, 0.66]]);
  layer('#3d5560', 0.70, [[0.0, 0.70], [0.22, 0.64], [0.40, 0.68], [0.58, 0.61], [0.76, 0.67], [1.0, 0.70]]);
  // jezioro
  const water = ctx.createLinearGradient(0, h * 0.70, 0, h);
  water.addColorStop(0, '#7e97a4'); water.addColorStop(1, '#4d6a7c');
  ctx.fillStyle = water; ctx.fillRect(0, h * 0.70, w, h * 0.30);
  // odbicia
  ctx.strokeStyle = 'rgba(255,241,214,0.5)'; ctx.lineWidth = w * 0.014;
  for (let i = 0; i < 7; i++) { const yy = h * (0.735 + i * 0.033); const len = w * (0.20 - i * 0.018); ctx.beginPath(); ctx.moveTo(w * 0.66 - len / 2, yy); ctx.lineTo(w * 0.66 + len / 2, yy); ctx.stroke(); }
  // ptaki
  ctx.strokeStyle = '#3a3a44'; ctx.lineWidth = w * 0.008;
  for (const [bx, by] of [[0.26, 0.30], [0.32, 0.26], [0.20, 0.25]]) {
    ctx.beginPath(); ctx.moveTo(w * (bx - 0.025), h * by); ctx.quadraticCurveTo(w * bx, h * (by - 0.02), w * (bx + 0.025), h * by); ctx.stroke();
  }
  grain(ctx, w, h, 0.025);
}

const DRAW = { abstract: drawAbstract, botanical: drawBotanical, geometric: drawGeometric, landscape: drawLandscape };

export function paintingStyleLabelKey(style) { return 'art.' + style; }

// Rysuje obraz wybranego wariantu na canvasie (domyślnie 640×800).
export function drawPaintingCanvas(style, w, h) {
  const cw = w || ART_W, ch = h || ART_H;
  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d');
  (DRAW[style] || DRAW.abstract)(ctx, cw, ch);
  return canvas;
}

const texCache = new Map();
// Zwraca CanvasTexture dla wariantu (kopia — można bezpiecznie zmieniać repeat/offset).
export function paintingTexture(style) {
  const key = DRAW[style] ? style : 'abstract';
  let base = texCache.get(key);
  if (!base) {
    base = new THREE.CanvasTexture(drawPaintingCanvas(key));
    base.colorSpace = THREE.SRGBColorSpace;
    base.anisotropy = 4;
    base.flipY = true; // S407: CanvasTexture domyślnie flipY=true — góra canvasu = góra płaszczyzny (v=1); S401 błędnie dało false
    texCache.set(key, base);
  }
  const t = base.clone();
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.flipY = true; // S407: poprawna orientacja na PlaneGeometry (v=1 u góry)
  t.needsUpdate = true;
  return t;
}

const imgCache = new Map();
// Wczytuje własne zdjęcie użytkownika (dataURL) jako teksturę (z cache wg dataURL).
export function customImageTexture(dataURL) {
  if (!dataURL || typeof dataURL !== 'string') return null;
  let t = imgCache.get(dataURL);
  if (!t) {
    t = new THREE.TextureLoader().load(dataURL);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    t.flipY = true; // S407: własne zdjęcie na ścianie — domyślna orientacja CanvasTexture/Texture
    if (imgCache.size > 16) imgCache.delete(imgCache.keys().next().value);
    imgCache.set(dataURL, t);
  }
  const c = t.clone();
  c.colorSpace = THREE.SRGBColorSpace;
  c.flipY = true; // S407
  c.needsUpdate = true;
  return c;
}

// Dopasowanie tekstury do pola obrazu (cover — bez zniekształcania proporcji).
export function fitTextureCover(tex, texAspect, areaAspect) {
  if (!tex || !(texAspect > 0) || !(areaAspect > 0)) return;
  tex.repeat.set(1, 1); tex.offset.set(0, 0);
  if (areaAspect > texAspect) {
    const ry = texAspect / areaAspect;
    tex.repeat.set(1, ry); tex.offset.set(0, (1 - ry) / 2);
  } else {
    const rx = areaAspect / texAspect;
    tex.repeat.set(rx, 1); tex.offset.set((1 - rx) / 2, 0);
  }
}

// Zmniejsza wybrane zdjęcie (JPG/PNG/WebP) do max 1024 px i zwraca dataURL (JPEG).
export function fileToPaintingDataURL(file, cb) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1024;
        const sc = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const cw = Math.max(1, Math.round(img.width * sc)), ch = Math.max(1, Math.round(img.height * sc));
        const canvas = document.createElement('canvas');
        canvas.width = cw; canvas.height = ch;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#f4efe4'; ctx.fillRect(0, 0, cw, ch); // tło dla PNG z przezroczystością
        ctx.drawImage(img, 0, 0, cw, ch);
        let q = 0.82;
        let url = canvas.toDataURL('image/jpeg', q);
        while (url.length > 320000 && q > 0.5) { q -= 0.1; url = canvas.toDataURL('image/jpeg', q); }
        cb(url, null, cw / ch);
      } catch (e) { cb(null, e); }
    };
    img.onerror = () => cb(null, new Error('image decode failed'));
    img.src = String(reader.result || '');
  };
  reader.onerror = () => cb(null, new Error('file read failed'));
  reader.readAsDataURL(file);
}
