// S522: proceduralne tło za oknem (panorama 2D dzień/noc) — canvas wydzielony z scene-exterior.js
// (S399: scene-exterior.js nie może dublować rysowania canvasu nieba — skyGradientTexture zostaje w scene-env-helpers.js).
import * as THREE from 'three';

function tRand(n) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }

// Panorama 360° (cylinder widziany od środka) → pasuje do okna w każdym kierunku; proceduralny obraz 2048×512:
// gradient nieba + słońce/księżyc + sylwetki drzew i bloków w oddali + pas trawnika. Dwa warianty: dzień i noc.
export const EXTERIOR_BACKDROP = Object.freeze({ radius: 26000, height: 9000, textureW: 2048, textureH: 512, horizonY: 0.62 });

// Czyste parametry obrazu tła (bez canvas/DOM) — testowalne w Node; dzień i noc różnią się paletą i słońcem/księżycem.
export function backdropSpec(night) {
  const n = !!night;
  const pal = n
    ? { skyTop: '#070b1c', skyMid: '#101a3a', horizon: '#243154', glow: '#33456f', groundFar: '#0e1512', ground: '#121c16', block: '#0b1226', blockFar: '#16203c', tree: '#0c1a16', treeFar: '#12241f', sun: '#dfe8ff', sunGlow: '#8ea6d8', stars: 90, haze: '#1a2540' }
    : { skyTop: '#6fa6dc', skyMid: '#b9d5ec', horizon: '#e9eef0', glow: '#f6e7cb', groundFar: '#93ab80', ground: '#7f9a6c', block: '#aeb6bd', blockFar: '#c3c8cc', tree: '#4d7a45', treeFar: '#6d9463', sun: '#fff6e0', sunGlow: '#ffe9c0', stars: 0, haze: '#dfe6ea' };
  const blocks = [], trees = [];
  for (let i = 0; i < 14; i++) { const x = (i + 0.15 + 0.7 * tRand(i + 300)) / 14; const w = 0.035 + 0.045 * tRand(i + 310); const h = 0.10 + 0.17 * tRand(i + 320); blocks.push({ x, w, h }); }
  for (let i = 0; i < 26; i++) { const x = (i + 0.1 + 0.8 * tRand(i + 400)) / 26; const r = 0.022 + 0.03 * tRand(i + 410); const h = 0.10 + 0.13 * tRand(i + 420); trees.push({ x, r, h }); }
  return { night: n, width: EXTERIOR_BACKDROP.textureW, height: EXTERIOR_BACKDROP.textureH, horizonY: EXTERIOR_BACKDROP.horizonY, palette: pal, blocks, trees };
}

// Proceduralny obraz panoramy (canvas 2048×512) → THREE.CanvasTexture. Brak canvasu/2D (testy bez DOM) → null.
export function buildBackdropTexture(night, opts) {
  const spec = backdropSpec(night);
  const W = spec.width, H = spec.height;
  if (typeof document === 'undefined' || !document.createElement) return null;
  let cv = null, ctx = null;
  try { cv = document.createElement('canvas'); cv.width = W; cv.height = H; ctx = cv.getContext && cv.getContext('2d'); } catch (e) { cv = null; ctx = null; }
  if (!cv || !ctx) return null;
  const pal = spec.palette, hor = Math.round(H * spec.horizonY);
  try {
    const sky = ctx.createLinearGradient(0, 0, 0, hor);
    sky.addColorStop(0, pal.skyTop); sky.addColorStop(0.62, pal.skyMid); sky.addColorStop(0.9, pal.horizon); sky.addColorStop(1, pal.glow);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hor);
    const sunX = W * 0.72, sunY = hor * (spec.night ? 0.34 : 0.52);
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, H * 0.42);
    glow.addColorStop(0, pal.sunGlow); glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, hor);
    ctx.fillStyle = pal.sun; ctx.beginPath(); ctx.arc(sunX, sunY, spec.night ? 16 : 26, 0, Math.PI * 2); ctx.fill();
    if (spec.night) {
      ctx.fillStyle = 'rgba(235,240,255,0.85)';
      for (let i = 0; i < pal.stars; i++) { const sx = tRand(i + 700) * W, sy = tRand(i + 750) * hor * 0.7; const rr = 1 + tRand(i + 780) * 1.4; ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.fill(); }
    }
    const gr = ctx.createLinearGradient(0, hor, 0, H);
    gr.addColorStop(0, pal.groundFar); gr.addColorStop(1, pal.ground);
    ctx.fillStyle = gr; ctx.fillRect(0, hor, W, H - hor);
    // miękkie paski horyzontu (mgiełka) — bez geometrii
    const hz = ctx.createLinearGradient(0, hor - H * 0.08, 0, hor + H * 0.04);
    hz.addColorStop(0, 'rgba(255,255,255,0)'); hz.addColorStop(0.6, pal.haze); hz.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.22; ctx.fillStyle = hz; ctx.fillRect(0, hor - H * 0.08, W, H * 0.12); ctx.globalAlpha = 1;
    // odległe bloki (za drzewami) — jednolite, miękkie sylwetki (bez detali geometrii); rysowane z zawijaniem szwu panoramy
    const wrapDraw = (x, fn) => { for (const dx of [-W, 0, W]) { ctx.save(); ctx.translate(x + dx, 0); fn(); ctx.restore(); } };
    ctx.fillStyle = pal.blockFar;
    spec.blocks.forEach((b) => { const bw = b.w * W, bh = b.h * H; wrapDraw(b.x * W, () => { ctx.fillRect(-bw / 2, hor - bh, bw, bh + 2); }); });
    // kępy drzew (pierwszy plan) — pień + 3 okręgi, delikatnie ciemniejsze
    spec.trees.forEach((tr, i) => {
      const r = tr.r * H * 1.5, th = tr.h * H;
      wrapDraw(tr.x * W, () => {
        ctx.fillStyle = pal.tree;
        ctx.fillRect(-r * 0.10, hor - th * 0.55, r * 0.20, th * 0.55 + 4);
        ctx.fillStyle = (i % 2) ? pal.tree : pal.treeFar;
        ctx.beginPath(); ctx.arc(0, hor - th, r, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(-r * 0.62, hor - th * 0.78, r * 0.72, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(r * 0.62, hor - th * 0.82, r * 0.68, 0, Math.PI * 2); ctx.fill();
      });
    });
  } catch (e) { return null; }
  let tex = null;
  try {
    tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.kind = spec.night ? 'night' : 'day';
    tex.needsUpdate = true;
  } catch (e) { tex = null; }
  return tex;
}

