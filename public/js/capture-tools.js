import * as store from './store.js';
import * as scene from './scene.js';
import * as THREE from 'three';
import { visualBox } from './scene-mesh-helpers.js';
const $ = store.$;

// Zamienia Uint8Array na base64 (chunkami — bez przepełnienia stosu przy dużych scenach).
function bytesToBase64(bytes) {
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

// Zapisuje PNG (z base64) jako plik.
function downloadPngBase64(b64, filename) {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const blob = new Blob([u8], { type: 'image/png' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 200);
}

function openTechDraw() {
  const el = store.getEl(store.selectedId);
  if (!el) return;
  const ids = (el.groupId && store.pickedGroup) ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [el.id];
  const box = new THREE.Box3();
  let any = false;
  ids.forEach((id) => {
    const m = store.getEl(id);
    if (!m || ['panel', 'door', 'drawer', 'frame'].indexOf(m.type) < 0) return;
    const g = scene.elementGroups.get(id);
    if (g) { const bb = visualBox(g); if (bb && !bb.isEmpty()) { box.union(bb); any = true; } }
  });
  if (!any) return;
  const size = box.getSize(new THREE.Vector3());
  const W = Math.round(size.x), H = Math.round(size.y), D = Math.round(size.z);
  const grp = el.groupId ? store.getGroup(el.groupId) : null;
  const name = (grp && grp.name) || el.name || 'Meble';
  const sc = Math.min(0.16, 460 / Math.max(W, 1));
  const fw = Math.max(60, Math.round(W * sc)), fh = Math.max(40, Math.round(H * sc)), sw = Math.max(40, Math.round(D * sc));
  const x2 = 70 + fw + 70;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + (x2 + sw + 120) + '" height="' + (fh + 190) + '" font-family="Arial,sans-serif" font-size="12">' +
    '<text x="70" y="28" font-size="15" font-weight="700">' + store.escapeHtml(name) + ' — rysunek techniczny</text>' +
    '<rect x="70" y="50" width="' + fw + '" height="' + fh + '" fill="#f5f0e7" stroke="#222" stroke-width="1.5"/>' +
    '<rect x="' + x2 + '" y="50" width="' + sw + '" height="' + fh + '" fill="#efe9df" stroke="#222" stroke-width="1.5"/>' +
    '<text x="' + (70 + fw / 2) + '" y="' + (50 + fh + 16) + '" text-anchor="middle" fill="#777">widok z przodu</text>' +
    '<text x="' + (x2 + sw / 2) + '" y="' + (50 + fh + 16) + '" text-anchor="middle" fill="#777">widok z boku</text>' +
    '<line x1="70" y1="' + (50 + fh + 32) + '" x2="' + (70 + fw) + '" y2="' + (50 + fh + 32) + '" stroke="#c62828"/>' +
    '<text x="' + (70 + fw / 2) + '" y="' + (50 + fh + 47) + '" text-anchor="middle" fill="#c62828">' + W + ' mm</text>' +
    '<line x1="' + (x2 + sw + 16) + '" y1="50" x2="' + (x2 + sw + 16) + '" y2="' + (50 + fh) + '" stroke="#c62828"/>' +
    '<text x="' + (x2 + sw + 0) + '" y="' + (50 + fh + 32) + '" text-anchor="end" fill="#c62828">' + D + ' mm</text>' +
    '<text x="' + (70 + fw + 8) + '" y="' + (50 + fh / 2) + '" fill="#c62828">' + H + ' mm</text>' +
    '</svg>';
  const html = '<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>' + store.escapeHtml(name) + ' — rysunek</title>' +
    '<style>body{font-family:Arial,sans-serif;padding:16px;color:#111}button{padding:7px 14px;font-size:13px;margin-bottom:10px}p{font-size:12px;color:#444}@media print{button{display:none}}</style></head><body>' +
    '<button onclick="window.print()">🖨 Drukuj / zapisz PDF</button>' + svg +
    '<p>Wymiary gabarytowe (z frontami): ' + W + ' × ' + H + ' × ' + D + ' mm (szer. × wys. × gł.) · Projekt: ' + store.escapeHtml((store.state && store.state.name) || '') + ' · ' + new Date().toLocaleDateString('pl-PL') + '</p></body></html>';
  const w = window.open('', '_blank');
  if (!w) { alert('Zablokowano okno rysunku'); return; }
  w.document.write(html);
  w.document.close();
}

function saveShotPNG() {
  try {
    scene.renderFrame();
    const cv = scene.renderer.domElement;
    const url = cv.toDataURL('image/png');
    const raw = (store.state && store.state.name) || 'prezentacja';
    const safe = raw.replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_') || 'prezentacja';
    const a = document.createElement('a');
    a.href = url;
    a.download = safe + '_prezentacja.png';
    document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { alert('Nie udało się zapisać zrzutu: ' + e.message); }
}

let statsBox = null, statsFrames = 0, statsT0 = 0;
function toggleStats() {
  if (statsBox) { statsBox.remove(); statsBox = null; return 'statystyki: wyłączone'; }
  statsBox = document.createElement('div');
  statsBox.className = 'stats-box';
  statsBox.textContent = 'FPS …';
  document.body.appendChild(statsBox);
  statsFrames = 0;
  statsT0 = performance.now();
  return 'statystyki: włączone';
}
function statsTick() {
  if (!statsBox) return;
  statsFrames++;
  const now = performance.now();
  const dt = now - statsT0;
  if (dt < 500) return;
  const fps = Math.round((statsFrames * 1000) / dt);
  const inf = scene.renderer && scene.renderer.info;
  statsBox.textContent = 'FPS ' + fps + (inf ? ' · draw ' + inf.render.calls + ' · tri ' + inf.render.triangles + ' · geo ' + inf.memory.geometries : '');
  statsFrames = 0;
  statsT0 = now;
}

export { bytesToBase64, downloadPngBase64, openTechDraw, saveShotPNG, toggleStats, statsTick };
