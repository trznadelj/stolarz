// tv-news.js — S317: proceduralny ekran telewizora w dekoracji TV.
// Rysuje generyczny serwis informacyjny na canvasie (bez prawdziwych logotypów/marek TV):
// pasek "NA ŻYWO", zegar, nagłówek i przewijany ticker. Teksty PL/EN wg aktywnego języka.
import * as THREE from 'three';
import { getLang } from './i18n.js';

export const TV_NEWS_WIDTH = 1024;
export const TV_NEWS_HEIGHT = 576;
export const TV_NEWS_EMISSIVE = 0.62;

const PL = {
  live: 'NA ŻYWO',
  channel: 'STOLARZ INFO',
  clock: '20:45',
  badge: 'SERWIS INFORMACYJNY',
  headline: 'Mieszkańcy bloku zachwyceni nową kuchnią',
  sub: 'Kuchnia w U gotowa w jeden weekend — sąsiedzi już pytają o namiary',
  weather: 'Słonecznie 12°C',
  ticker: 'STOLARZ INFO  •  Kuchnia w U gotowa w weekend  •  Nowy blat gładki jak lustro  •  Szafka RTV wreszcie z blatem  •  Osiedlowa legenda: stolarz, który nie spóźnia się z pomiarem  •  Prognoza: słonecznie, 12°C  •  '
};
const EN = {
  live: 'LIVE',
  channel: 'STOLARZ INFO',
  clock: '20:45',
  badge: 'NEWS SERVICE',
  headline: 'Block residents delighted with their new kitchen',
  sub: 'U-shaped kitchen ready in one weekend — neighbours are already asking',
  weather: 'Sunny 12°C',
  ticker: 'STOLARZ INFO  •  U-shaped kitchen ready in a weekend  •  New worktop smooth as glass  •  TV unit finally has a proper top  •  Neighbourhood legend: the carpenter who never misses a survey  •  Forecast: sunny, 12°C  •  '
};

export function tvNewsStrings(lang) {
  const l = String(lang || getLang() || 'pl').toLowerCase();
  return l === 'en' ? EN : PL;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function fitFont(ctx, text, maxW, size, weight, family) {
  let fs = size;
  for (let i = 0; i < 12; i++) {
    ctx.font = weight + ' ' + Math.round(fs) + 'px ' + family;
    const m = ctx.measureText(text);
    if (!m || !m.width || m.width <= maxW) break;
    fs *= Math.max(0.82, maxW / m.width);
  }
  ctx.font = weight + ' ' + Math.round(fs) + 'px ' + family;
  return fs;
}

// Rysuje klatkę serwisu na canvasie. opts: { ctx, tickerOffset, clock, lang }.
export function drawTvNewsCanvas(canvas, opts) {
  const o = opts || {};
  const ctx = o.ctx || (canvas && canvas.getContext ? canvas.getContext('2d') : null);
  if (!ctx || !canvas) return;
  const w = Math.max(1, canvas.width || TV_NEWS_WIDTH);
  const h = Math.max(1, canvas.height || TV_NEWS_HEIGHT);
  const S = w / TV_NEWS_WIDTH; // skala względem projektu 1024×576
  const str = tvNewsStrings(o.lang);
  const clock = o.clock || str.clock;
  const FONT = '"Segoe UI", Arial, Helvetica, sans-serif';

  // Tło: granatowy gradient studia
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#07122b');
  bg.addColorStop(0.55, '#0d2a5c');
  bg.addColorStop(1, '#123d7a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Światła studia (ukośne snopy) + uproszczone "studio kuchni" w tle
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = '#9cc4ff';
  ctx.beginPath(); ctx.moveTo(0, h * 0.78); ctx.lineTo(w * 0.40, 0); ctx.lineTo(w * 0.56, 0); ctx.lineTo(w * 0.08, h * 0.78); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w * 0.64, h * 0.78); ctx.lineTo(w * 0.88, 0); ctx.lineTo(w, 0); ctx.lineTo(w * 0.80, h * 0.78); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(w * 0.54, h * 0.22, w * 0.36, h * 0.24);
  ctx.fillStyle = 'rgba(232,196,128,0.22)';
  ctx.fillRect(w * 0.51, h * 0.48, w * 0.42, h * 0.06);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(w * 0.54, h * 0.54, w * 0.36, h * 0.16);

  // Górny pasek
  ctx.fillStyle = 'rgba(4,16,38,0.72)';
  ctx.fillRect(0, 0, w, 76 * S);
  // Czerwony blok "NA ŻYWO"
  ctx.fillStyle = '#c8102e';
  ctx.fillRect(0, 0, 214 * S, 76 * S);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(30 * S, 38 * S, 9 * S, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd7dd';
  ctx.beginPath(); ctx.arc(30 * S, 38 * S, 4 * S, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '800 ' + Math.round(30 * S) + 'px ' + FONT;
  ctx.fillText(str.live, 48 * S, 40 * S);
  // Kanał
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 ' + Math.round(30 * S) + 'px ' + FONT;
  ctx.fillText(str.channel, 238 * S, 40 * S);
  ctx.fillStyle = '#c8102e';
  ctx.fillRect(238 * S, 58 * S, 150 * S, 4 * S);
  // Zegar (prawy górny róg)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 ' + Math.round(38 * S) + 'px ' + FONT;
  ctx.fillText(clock, w - 34 * S, 40 * S);

  // Chip pogody pod zegarem
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRectPath(ctx, w - 214 * S, 96 * S, 180 * S, 38 * S, 8 * S); ctx.fill();
  ctx.fillStyle = '#dbe9ff';
  ctx.font = '600 ' + Math.round(20 * S) + 'px ' + FONT;
  ctx.fillText(str.weather, w - 44 * S, 116 * S);

  // Dolna belka nagłówka (lower third)
  const panelY = 372 * S, panelH = 132 * S;
  ctx.fillStyle = 'rgba(4,16,38,0.90)';
  ctx.fillRect(0, panelY, w, panelH);
  ctx.fillStyle = '#c8102e';
  ctx.fillRect(0, panelY, 12 * S, panelH);
  // Etykieta "SERWIS INFORMACYJNY"
  ctx.fillStyle = '#c8102e';
  roundRectPath(ctx, 44 * S, panelY - 30 * S, 330 * S, 38 * S, 6 * S); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '800 ' + Math.round(20 * S) + 'px ' + FONT;
  ctx.fillText(str.badge, 60 * S, panelY - 11 * S);
  // Nagłówek (dopasowany do szerokości)
  ctx.fillStyle = '#ffffff';
  fitFont(ctx, str.headline, w - 96 * S, 46 * S, '800', FONT);
  ctx.fillText(str.headline, 48 * S, panelY + 44 * S);
  // Podtytuł
  ctx.fillStyle = '#cfe0ff';
  fitFont(ctx, str.sub, w - 96 * S, 24 * S, '600', FONT);
  ctx.fillText(str.sub, 48 * S, panelY + 94 * S);

  // Ticker na dole (przewijany)
  const tickY = 504 * S, tickH = 72 * S;
  ctx.fillStyle = '#04122a';
  ctx.fillRect(0, tickY, w, tickH);
  ctx.fillStyle = '#c8102e';
  ctx.fillRect(0, tickY, w, 4 * S);
  ctx.fillStyle = '#c8102e';
  ctx.fillRect(0, tickY + 4 * S, 196 * S, tickH - 4 * S);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '800 ' + Math.round(26 * S) + 'px ' + FONT;
  ctx.fillText(str.live, 98 * S, tickY + tickH / 2 + 2 * S);
  // Przewijanie: tekst zaczyna się przy krawędzi bloku i przesuwa się w lewo.
  const clipX = 196 * S;
  ctx.save();
  ctx.beginPath();
  ctx.rect(clipX, tickY + 4 * S, w - clipX, tickH - 4 * S);
  ctx.clip();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 ' + Math.round(28 * S) + 'px ' + FONT;
  const textW = Math.max(1, (ctx.measureText(str.ticker) || { width: 1 }).width);
  const off = ((Number(o.tickerOffset) || 0) % textW + textW) % textW;
  const padX = clipX + 22 * S;
  let startX = padX - off;
  while (startX > padX - textW) startX -= textW; // kopia po lewej — brak luki przy zawijaniu
  for (let x = startX; x < w; x += textW) ctx.fillText(str.ticker, x, tickY + tickH / 2 + 2 * S);
  ctx.restore();

  // Subtelna winieta przy krawędziach
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 6 * S;
  ctx.strokeRect(0, 0, w, h);
}

// Canvas 16:9 gotowy do tekstury.
export function createTvNewsCanvas() {
  const cv = document.createElement('canvas');
  cv.width = TV_NEWS_WIDTH;
  cv.height = TV_NEWS_HEIGHT;
  drawTvNewsCanvas(cv, { tickerOffset: 0 });
  return cv;
}

function clockText(now) {
  try {
    const d = new Date(now);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return hh + ':' + mm;
  } catch (e) { return '20:45'; }
}

// Podpina teksturę newsa do telewizora (S317/S333).
// Model telewizor.glb ma PRAWDZIWY ekran na lokalnej +Z (przód bryły, mat17), a mat16 to lekko wpuszczony
// panel TYLNY (normalna -Z, z tyłu są wystające wsporniki/porty) — dlatego news nie może iść na mat16.
// Nakładamy cienką planszę 16:9 tuż przed przednią ścianką TV (+Z); dziedziczy skalę i obrót klona.
// Zwraca { canvas, texture, mesh } (mesh = plansza newsa) do animacji w pętli renderu albo null.
export function setupTvNewsScreen(mesh, mat) {
  if (!mesh || !mesh.geometry) return null;
  const root = mesh.parent || mesh;
  try { root.updateWorldMatrix(true, true); } catch (e) {}
  const inv = new THREE.Matrix4();
  try { inv.copy(root.matrixWorld).invert(); } catch (e) { inv.identity(); }
  const box = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    const b = o.geometry.boundingBox.clone();
    if (o !== root) {
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      b.applyMatrix4(m);
    }
    box.union(b);
  });
  if (box.isEmpty()) return null;
  const W = Math.max(1e-6, box.max.x - box.min.x);
  const H = Math.max(1e-6, box.max.y - box.min.y);
  const D = Math.max(1e-6, box.max.z - box.min.z);
  // Plansza 16:9 wpisana w przednią ściankę (z lekkim marginesem na ramkę).
  const ph = Math.min(H * 0.93, W * 9 / 16);
  const pw = ph * 16 / 9;
  const cv = createTvNewsCanvas();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const smat = new THREE.MeshStandardMaterial({
    map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: TV_NEWS_EMISSIVE,
    color: 0xffffff, roughness: 0.35, metalness: 0
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), smat); // PlaneGeometry jest skierowana w +Z
  plane.name = 'tvNewsScreen';
  plane.position.set((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.max.z + Math.max(0.004, D * 0.015));
  plane.userData.tvNewsPlane = true;
  root.add(plane);
  return { canvas: cv, texture: tex, mesh: plane };
}

// Animacja: ticker przewija się, zegar tyka (wywoływane z pętli renderowania).
export function updateTvNewsCanvas(canvas, now) {
  if (!canvas) return;
  const t = Number.isFinite(now) ? now : Date.now();
  drawTvNewsCanvas(canvas, { tickerOffset: (t * 0.085) % 4000, clock: clockText(t) });
}

// S317/S322: animacja ekranow TV z newsem (ticker/zegar ~8 kl/s) — przeniesione z scene.js (limit linii).
const tvNewsScreens = [];
let tvNewsLastPaint = 0;
export function registerTvNewsScreen(news) { if (news) tvNewsScreens.push(news); }
export function clearTvNewsScreens() { tvNewsScreens.length = 0; }
export function animateTvNewsScreens() {
  if (!tvNewsScreens.length) return false;
  const now = Date.now();
  if (now - tvNewsLastPaint < 120) return false;
  tvNewsLastPaint = now;
  for (let i = 0; i < tvNewsScreens.length; i++) {
    updateTvNewsCanvas(tvNewsScreens[i].canvas, now);
    tvNewsScreens[i].texture.needsUpdate = true;
  }
  return true; // S665: odmalowano kanwę TV — bramka renderu wymaga kolejnej klatki
}
