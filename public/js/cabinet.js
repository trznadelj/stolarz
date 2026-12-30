// Kreator mebla — uniwersalny edytor szaf i szafek (2D): piony, lista elementów (drag&drop), drzwi z podziałem.
import * as store from './store.js';
import * as templates from './templates.js';
import { t as T } from './i18n.js';
import { materialLabel } from './decor-catalog.js'; // S617: producent + kod w liście materiałów
import { SLIDING_SYSTEMS } from './sliding-systems.js';
import {
  CABINET_TYPES, computeCabinetLayout, normalizeCabinetConfig, fitCabinetSections, validateSectionWidth,
  validateModuleHeight, validateSectionInterior,
  sampleConfig, cloneConfig, newModuleId, normalizeModule
} from './cabinet-model.js';
import { getCabinetPreset, GENERIC_PRESET_KINDS } from './cabinet-presets.js';
import { createEditorShell } from './editor-shell.js';
import { createSvgExporter } from './svg-export.js';
import { clampNum, r1 as r2 } from './util.js';
import { addWallHangingHardware } from './wall-hanging.js';
import { fmt0 as fmt } from './format.js';

const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const shell = createEditorShell({ T, esc, fmt, store });
const { fieldRow, optionsHTML, removeGroupElements, tt } = shell;
const wallGeom = shell.wallGeomFor(10);
// S694: mapowanie ścian dla zapisanych mebli bez znacznika ltr (stary kierunek lewej/prawej ściany).
function wallGeomLegacy(wall, RW, RD) {
  if (wall === 'left') return { ox: -RW / 2 + 10, oz: -RD / 2 + 10, ux: 0, uz: 1, nx: 1, nz: 0, ry: -90 };
  if (wall === 'right') return { ox: RW / 2 - 10, oz: RD / 2 - 10, ux: 0, uz: -1, nx: -1, nz: 0, ry: 90 };
  return wallGeom(wall, RW, RD);
}

const MOD_ICON = { space: '▭', shelf: '▬', 'shelf-half': '◧', 'drawer-inner': '🗄', drawer: '🗃', rod: '👔', cargo: '🧺' };
// S459: „Szuflada (front)” (drawer) obok „Szuflada wewn.” (drawer-inner) — frontową szufladę można dodać z palety bez presetu.
const MOD_ADD = ['space', 'shelf', 'shelf-half', 'drawer-inner', 'drawer', 'rod', 'cargo'];

let bound = false;
let editingGroupId = null;
let selectedSection = 0;
// S464: wpisana szerokość pionu poza zakresem — zostaje w polu, z komunikatem inline zamiast cichego powrotu do wyliczonej.
let secWidthError = null;
// S484: inline błędy wysokości modułów (wpisana wartość zostaje w polu, jak secWidthError po S464).
let modHeightErrors = {};
let mobileTab = 'draw';
let dragId = null;
let dropTarget = null;
// zoom elewacji 2D (1 = dopasowane do okna)
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 4;
const ZOOM_STEP = 1.25;
let zoomLevel = 1;
let zoomScroll = null;

export function ensureCabinetConfig() {
  const s = store.state;
  if (!s) return sampleConfig('skrzydlowa');
  let c = s.cabinetConfig;
  if (!c || typeof c !== 'object' || !Array.isArray(c.sections) || !c.sections.length) {
    c = normalizeCabinetConfig(c && typeof c === 'object' ? c : sampleConfig('skrzydlowa'));
    s.cabinetConfig = c;
  }
  return c;
}
export function getCabinetConfig() { return ensureCabinetConfig(); }

// ═══════════════════════ Elewacja SVG ═══════════════════════
export function buildCabinetSVG(layArg) {
  const lay = layArg || computeCabinetLayout(ensureCabinetConfig());
  const cfg = lay.cfg;
  const W = lay.W, H = lay.H, D = lay.D, t = lay.t, plinthH = lay.plinthH;
  const L = 320, R = 340, TOP = 150, BOT = 230;
  const vbW = L + W + R;
  const vbH = TOP + H + BOT;
  const X = (x) => L + (x + W / 2);
  const Y = (y) => TOP + (H - y);
  const P = [];
  const push = (s) => { if (s) P.push(s); };
  const rect = (xa, xb, ya, yb, o) => {
    o = o || {};
    const x = Math.min(xa, xb), w = Math.abs(xb - xa), yb2 = Math.min(ya, yb), h = Math.abs(yb - ya);
    return '<rect x="' + r2(X(x)) + '" y="' + r2(Y(yb2 + h)) + '" width="' + r2(w) + '" height="' + r2(h) + '" fill="' + (o.fill || 'none') + '" stroke="' + (o.stroke || 'none') + '" stroke-width="' + (o.sw || 1.4) + '"' +
      (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + ' vector-effect="non-scaling-stroke"' + (o.cls ? ' class="' + o.cls + '"' : '') + '/>';
  };
  const line = (xa, ya, xb, yb, stroke, w, dash) =>
    '<line x1="' + r2(X(xa)) + '" y1="' + r2(Y(ya)) + '" x2="' + r2(X(xb)) + '" y2="' + r2(Y(yb)) + '" stroke="' + stroke + '" stroke-width="' + (w || 1.6) + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + ' vector-effect="non-scaling-stroke" stroke-linecap="round"/>';
  const txt = (x, y, str, size, o) => {
    o = o || {};
    return '<text x="' + r2(X(x)) + '" y="' + r2(Y(y)) + '" font-size="' + (size || 28) + '" font-family="\'Segoe UI\', Arial, sans-serif" fill="' + (o.fill || '#111827') + '" font-weight="' + (o.weight || 500) + '" text-anchor="' + (o.anchor || 'middle') + '"' +
      (o.rot ? ' transform="rotate(' + o.rot + ' ' + r2(X(x)) + ' ' + r2(Y(y)) + ')"' : '') + (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + '>' + esc(str) + '</text>';
  };

  push('<rect x="0" y="0" width="' + r2(vbW) + '" height="' + r2(vbH) + '" fill="#fbf8f1"/>');
  // ramka papieru
  push('<rect x="14" y="14" width="' + r2(vbW - 28) + '" height="' + r2(vbH - 28) + '" fill="none" stroke="#e2d9c8" stroke-width="1.2"/>');
  // tytuł
  push(txt(-W / 2, H + 112, T('cb.svg.title') + ' — ' + fmt(W) + ' × ' + fmt(H) + ' × ' + fmt(D) + ' mm', 34, { anchor: 'start', weight: 700, fill: '#1f2937' }));
  push(txt(-W / 2, H + 76, T('cb.type.' + cfg.type) + ' · ' + cfg.sections.length + ' ' + T('cb.sections').toLowerCase(), 24, { anchor: 'start', fill: '#6b7280', weight: 400 }));

  // korpus: tło wnętrza
  push(rect(-W / 2, W / 2, 0, H, { fill: '#fffdf8', stroke: '#111827', sw: 2.2 }));

  // piony i elementy
  lay.sections.forEach((sec, si) => {
    const sel = si === selectedSection;
    push('<g class="cb-sec' + (sel ? ' sel' : '') + '" data-section="' + si + '" data-x0="' + r2(sec.x0) + '" data-x1="' + r2(sec.x1) + '" data-w="' + r2(sec.w) + '">');
    // tło pionu (klikalne)
    push(rect(sec.x0, sec.x1, lay.yBot, lay.yTop, { fill: sel ? '#fff7e6' : '#fdfbf6', stroke: 'none' }));
    if (sel) push(rect(sec.x0, sec.x1, lay.yBot, lay.yTop, { fill: 'none', stroke: '#e0a33b', sw: 2, dash: '14 8' }));
    sec.items.forEach((item, ii) => {
      const m = item.mod;
      push('<g class="cb-item" data-section="' + si + '" data-type="' + m.type + '" data-index="' + ii + '" data-y0="' + r2(item.y0) + '" data-y1="' + r2(item.y1) + '" data-h="' + r2(item.band) + '">');
      const hpx = item.band;
      if (m.type === 'space') {
        // w presetach z szufladami strefa szuflad zaslania przestrzen - nie pisz etykiety pod frontami
        const cyS = (item.y0 + item.y1) / 2;
        const covered = sec.items.some((it) => it.type === 'drawer' && it.mod && it.mod.zone && cyS > Math.min(it.y0, it.y1) && cyS < Math.max(it.y0, it.y1));
        if (!covered) {
          const label = T('cb.mod.space') + ' ' + fmt(item.band) + (m.height > 0 ? '' : ' (' + T('cb.mod.auto') + ')');
          if (hpx >= 90) push(txt(sec.cx, (item.y0 + item.y1) / 2 - 10, label, 26, { fill: '#9ca3af' }));
          else push(txt(sec.cx, (item.y0 + item.y1) / 2 - 6, fmt(item.band), 20, { fill: '#9ca3af' }));
        }
      } else if (m.type === 'shelf') {
        push(rect(sec.x0 + 1.5, sec.x1 - 1.5, item.y0, item.y1, { fill: '#d9c7a6', stroke: '#5b4a2f', sw: 1.4 }));
        push(txt(sec.cx, (item.y0 + item.y1) / 2 - 6, T('cb.mod.shelf'), 22, { fill: '#5b4a2f' }));
      } else if (m.type === 'shelf-half') {
        if (m.half === 'depth') {
          push(rect(sec.x0 + 1.5, sec.x1 - 1.5, item.y0, item.y1, { fill: '#efe3c8', stroke: '#8a6d3b', sw: 1.2, dash: '10 6' }));
          push(txt(sec.cx, (item.y0 + item.y1) / 2 - 6, T('cb.mod.shelf-half') + ' — ' + T('cb.mod.half.depth') + ' ' + T('cb.mod.' + m.side), 18, { fill: '#6b5327' }));
        } else {
          const half = (sec.x1 - sec.x0) / 2;
          const xa = m.side === 'left' ? sec.x0 + 1.5 : sec.cx;
          const xb = m.side === 'left' ? sec.cx : sec.x1 - 1.5;
          push(rect(xa, xb, item.y0, item.y1, { fill: '#d9c7a6', stroke: '#5b4a2f', sw: 1.4 }));
          push(rect(m.side === 'left' ? sec.cx : sec.x0 + 1.5, m.side === 'left' ? sec.x1 - 1.5 : sec.cx, item.y0, item.y1, { fill: 'none', stroke: '#b9a57f', sw: 1, dash: '8 6' }));
          const lx = m.side === 'left' ? sec.cx - half / 2 : sec.cx + half / 2;
          push(txt(lx, (item.y0 + item.y1) / 2 - 6, T('cb.mod.shelf-half') + ' ' + T('cb.mod.half.width') + ' ' + T('cb.mod.' + m.side), 18, { fill: '#5b4a2f' }));
        }
      } else if (m.type === 'drawer-inner') {
        const inset = Math.max(12, sec.w * 0.04);
        push(rect(sec.x0 + inset, sec.x1 - inset, item.y0 + 3, item.y1 - 3, { fill: '#f3ede2', stroke: '#7c6a4a', sw: 1.4 }));
        push(rect(sec.x0 + inset + 8, sec.x1 - inset - 8, (item.y0 + item.y1) / 2 - 2, (item.y0 + item.y1) / 2 + 2, { fill: '#b8a98d', stroke: 'none' }));
        if (item.band >= 70) push(txt(sec.cx, item.y1 - 12, T('cb.mod.drawer-inner') + ' ' + fmt(item.band), 21, { fill: '#5b4a2f' }));
      } else if (m.type === 'rod') {
        const ry = (item.y0 + item.y1) / 2;
        push(line(sec.x0 + 10, ry, sec.x1 - 10, ry, '#6b7280', 5));
        push('<circle cx="' + r2(X(sec.x0 + 10)) + '" cy="' + r2(Y(ry)) + '" r="7" fill="#9ca3af"/>');
        push('<circle cx="' + r2(X(sec.x1 - 10)) + '" cy="' + r2(Y(ry)) + '" r="7" fill="#9ca3af"/>');
        if (item.band >= 60) push(txt(sec.cx, ry - 10, T('cb.mod.rod'), 21, { fill: '#4b5563' }));
      } else if (m.type === 'cargo') {
        const cnt = Math.max(1, Math.min(2, Math.round(Number(m.count) || 1)));
        for (let k = 0; k < cnt; k++) {
          const cy = item.y0 + item.band * ((k + 0.5) / cnt);
          const bh = Math.min(120, Math.max(40, item.band / (cnt + 0.5)));
          push(rect(sec.x0 + 16, sec.x1 - 16, Math.max(item.y0 + 2, cy - bh / 2), Math.min(item.y1 - 2, cy + bh / 2), { fill: '#f5e6d3', stroke: '#8b5e3c', sw: 1.5, dash: '12 7' }));
        }
        if (item.band >= 120) push(txt(sec.cx, item.y1 - 14, T('cb.mod.cargo') + ' ' + fmt(item.band), 21, { fill: '#7c4a2d' }));
      } else if (m.type === 'drawer') {
        // szuflady z frontami zewnetrznymi (presety: komoda, szafka pod piekarnik itp.)
        const cnt = Math.max(1, Math.min(8, Math.round(Number(m.count) || 1)));
        const dgap = 3;
        const dh = (item.band - (cnt + 1) * dgap) / cnt;
        if (dh >= 6) {
          for (let k = 0; k < cnt; k++) {
            const fTop = item.y1 - dgap - k * (dh + dgap);
            push(rect(-W / 2 + 3, W / 2 - 3, fTop - dh, fTop, { fill: '#f6efe3', stroke: '#8b5e3c', sw: 1.6 }));
            if (dh >= 46) push(txt(0, fTop - dh / 2 - 6, T('cb.mod.drawer') + (cnt > 1 ? ' ' + (k + 1) : ''), 21, { fill: '#7c4a2d' }));
            if (dh >= 70) push(rect(-40, 40, fTop - dh / 2 - 14, fTop - dh / 2 - 8, { fill: '#b8a98d', stroke: 'none' }));
          }
        }
      }
      push('</g>');
    });
    push('</g>');
  });

  // boki, wierzch, dno, przegrody (rysowane na wierzchu wnętrza)
  push(rect(-W / 2, -W / 2 + t, plinthH, H, { fill: '#e4ded2', stroke: '#374151', sw: 1.5 }));
  push(rect(W / 2 - t, W / 2, plinthH, H, { fill: '#e4ded2', stroke: '#374151', sw: 1.5 }));
  push(rect(-W / 2 + t, W / 2 - t, H - t, H, { fill: '#e4ded2', stroke: '#374151', sw: 1.5 }));
  push(rect(-W / 2 + t, W / 2 - t, plinthH, plinthH + t, { fill: '#e4ded2', stroke: '#374151', sw: 1.5 }));
  for (let i = 0; i < lay.sections.length - 1; i++) {
    const a = lay.sections[i].x1, b = lay.sections[i + 1].x0;
    push(rect(a, b, plinthH + t, H - t, { fill: '#c9d2de', stroke: '#374151', sw: 1.5 }));
  }
  // cokół / nóżki
  if (plinthH > 0) {
    if (cfg.plinth.type === 'legs') {
      const xs = [-W / 2 + 70, W / 2 - 70];
      xs.forEach((lx) => push(rect(lx - 22, lx + 22, 0, plinthH, { fill: '#4b5563', stroke: '#111827', sw: 1.2 })));
      push(line(-W / 2 + t, plinthH, W / 2 - t, plinthH, '#9ca3af', 1, '10 8'));
      push(txt(0, plinthH / 2 - 10, T('cb.plinthLegs') + ' ' + fmt(plinthH), 22, { fill: '#4b5563' }));
    } else {
      push(rect(-W / 2 + t + 10, W / 2 - t - 10, 0, plinthH, { fill: '#eee7db', stroke: '#6b7280', sw: 1.3 }));
      push(txt(0, plinthH / 2 - 10, T('cb.mod.shelf') === '' ? '' : T('cb.plinth') + ' ' + fmt(plinthH), 22, { fill: '#4b5563' }));
    }
  }
  // drzwi (na wierzchu)
  if (cfg.type === 'przesuwna' && lay.sliding) {
    lay.doors.forEach((d) => {
      const mirror = !!d.mirror;
      const stroke = mirror ? '#0284c7' : (d.front ? '#1d4ed8' : '#b45309');
      const fill = mirror ? 'rgba(14,165,233,0.18)' : (d.front ? 'rgba(29,78,216,0.06)' : 'rgba(217,119,6,0.07)');
      push('<g class="cb-door cb-slide' + (mirror ? ' cb-mirror' : '') + '" data-sliding="' + d.index + '" data-front="' + (d.front ? 1 : 0) + '" data-mirror="' + (mirror ? 1 : 0) + '" data-w="' + r2(d.w) + '" data-h="' + r2(d.h) + '">');
      push(rect(d.x - d.w / 2, d.x + d.w / 2, d.y - d.h / 2, d.y + d.h / 2, { fill, stroke, sw: 1.8 }));
      push(txt(d.x, d.y - 10, (mirror ? '🪞 ' : '') + String(d.index + 1), 40, { fill: stroke, weight: 700 }));
      push('</g>');
    });
  } else {
    lay.doors.forEach((d) => {
      push('<g class="cb-door" data-section="' + d.section + '" data-row="' + d.row + '" data-rows="' + d.rows + '" data-side="' + d.side + '" data-w="' + r2(d.w) + '" data-h="' + r2(d.h) + '">');
      push(rect(d.x - d.w / 2, d.x + d.w / 2, d.y - d.h / 2, d.y + d.h / 2, { fill: 'rgba(29,78,216,0.05)', stroke: '#1d4ed8', sw: 1.8, dash: '18 10' }));
      const lbl = (d.rows === 2 ? (d.row === 0 ? 'G ' : 'D ') : '') + fmt(d.w) + '×' + fmt(d.h);
      push(txt(d.x, d.y - 8, lbl, 21, { fill: '#1d4ed8' }));
      // znacznik strony zawiasów
      const hx = d.side === 'right' ? d.x + d.w / 2 - 22 : d.x - d.w / 2 + 22;
      push('<circle cx="' + r2(X(hx)) + '" cy="' + r2(Y(d.y)) + '" r="9" fill="#1d4ed8" opacity="0.55"/>');
      push('</g>');
    });
  }

  // łańcuchy wymiarowe
  const dimH = (xa, xb, y, label, attrs) => {
    push('<g data-dim="' + attrs + '"' + '>' +
      line(xa, y, xb, y, '#1d4ed8', 1.4) +
      line(xa, y - 18, xa, y + 18, '#1d4ed8', 1.4) +
      line(xb, y - 18, xb, y + 18, '#1d4ed8', 1.4) +
      '</g>');
    push(txt((xa + xb) / 2, y + 26, label, 26, { fill: '#1d4ed8', weight: 600 }));
  };
  const dimV = (x, ya, yb, label, attrs) => {
    push('<g data-dim="' + attrs + '">' +
      line(x, ya, x, yb, '#1d4ed8', 1.4) +
      line(x - 18, ya, x + 18, ya, '#1d4ed8', 1.4) +
      line(x - 18, yb, x + 18, yb, '#1d4ed8', 1.4) +
      '</g>');
    push(txt(x - 16, (ya + yb) / 2 + 40, label, 26, { fill: '#1d4ed8', weight: 600, rot: -90 }));
  };
  // szerokość całkowita (góra)
  dimH(-W / 2, W / 2, H + 40, fmt(W), 'total');
  // łańcuch szerokości pionów (dół)
  lay.sections.forEach((sec, si) => {
    dimH(sec.x0, sec.x1, -64, fmt(sec.w), 'section-' + si);
    push(txt(sec.cx, -40, T('cb.section') + ' ' + (si + 1), 22, { fill: '#6b7280', weight: 600 }));
  });
  // wysokość całkowita (lewa)
  dimV(-W / 2 - 230, 0, H, fmt(H), 'totalH');
  // łańcuch wysokości elementów wybranego pionu (lewa, bliżej mebla)
  const selSec = lay.sections[selectedSection] || lay.sections[0];
  if (selSec) {
    push(txt(-W / 2 - 120, H + 16, T('cb.section') + ' ' + (selectedSection + 1) + ' — ' + T('cb.svg.sectionHeights'), 22, { fill: '#6b7280', weight: 600 }));
    selSec.items.forEach((item, ii) => {
      if (item.band < 18) return;
      dimV(-W / 2 - 120, item.y0, item.y1, fmt(item.band), 'items-' + selectedSection + '-' + ii);
    });
  }
  // drzwi / podział (prawa)
  if (cfg.type === 'przesuwna' && lay.sliding) {
    const s = lay.sliding;
    dimV(W / 2 + 110, lay.plinthH + s.bottomClear, lay.plinthH + s.bottomClear + s.doorH, fmt(s.doorH), 'doorsH');
    push(txt(W / 2 + 150, H + 16, T('cb.svg.doors') + ': ' + s.leafCount + ' × ' + fmt(s.doorW), 22, { fill: '#1d4ed8', weight: 600 }));
  } else {
    const splitDoor = lay.doors.find((d) => d.rows === 2);
    const i0 = splitDoor ? splitDoor.section : (lay.doors.length ? lay.doors[0].section : -1);
    if (i0 >= 0) {
      const ds = lay.doors.filter((d) => d.section === i0);
      const rows = ds[0].rows;
      if (rows === 2) {
        const up = ds.find((d) => d.row === 0);
        const lo = ds.find((d) => d.row === 1);
        if (up) dimV(W / 2 + 110, up.y - up.h / 2, up.y + up.h / 2, fmt(up.h), 'doorUpper');
        if (lo) dimV(W / 2 + 110, lo.y - lo.h / 2, lo.y + lo.h / 2, fmt(lo.h), 'doorLower');
      }
      const d0 = ds[0];
      push(txt(W / 2 + 110, H + 16, T('cb.svg.doors') + ': ' + d0.count + (rows === 2 ? ' / 2' : ''), 22, { fill: '#1d4ed8', weight: 600 }));
    }
  }
  return '<svg id="cb-svg-el" class="cb-elev" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r2(vbW) + ' ' + r2(vbH) + '" preserveAspectRatio="xMidYMid meet" data-w="' + fmt(W) + '" data-h="' + fmt(H) + '" data-sections="' + lay.sections.length + '" data-type="' + esc(cfg.type) + '">' + P.join('') + '</svg>';
}

// ═══════════════════════ Eksport SVG / PNG ═══════════════════════
export function exportSVGString() { return buildCabinetSVG(computeCabinetLayout(ensureCabinetConfig())); }
const exporter = createSvgExporter({ getSvg: () => exportSVGString(), name: () => store.state && store.state.name, suffix: '_mebel_elewacja', pngWidth: 2000, fallbackVbH: 1400 });
export const elevationPNGDataURL = exporter.elevationPNGDataURL;
export const downloadElevationSVG = exporter.downloadElevationSVG;
export const downloadElevationPNG = exporter.downloadElevationPNG;

// ═══════════════════════ Wstawianie do projektu 3D ═══════════════════════
// Umieszcza mebel z kreatora (konfiguracja wg cabinet-model.js) w projekcie w punkcie (x, z) z obrotem ry (stopnie).
// Uzywane m.in. przez przyklady pomieszczen (furnishRoom) — grupa jest edytowalna w kreatorze (mebel-generyczny).
export function placeCabinetConfig(inputCfg, opts) {
  const o = opts || {};
  const cfg = normalizeCabinetConfig(cloneConfig(inputCfg));
  if (o.material) cfg.materialId = o.material;
  fitCabinetSections(cfg);
  const lay = computeCabinetLayout(cfg);
  const els = templates.generateFor('mebel-generyczny', cfg);
  const ry = Number(o.ry) || 0;
  if (ry) templates.rotateElements(els, ry);
  const x = Number(o.x) || 0;
  const y = Number(o.y) || 0;
  const z = Number(o.z) || 0;
  const gid = store.newId('g');
  const openDoors = Array.isArray(o.openDoors) ? o.openDoors : null;
  let doorIdx = 0;
  els.forEach((e) => {
    e.groupId = gid;
    e.transform = e.transform || { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
    e.transform.x = (e.transform.x || 0) + x;
    e.transform.y = (e.transform.y || 0) + y;
    e.transform.z = (e.transform.z || 0) + z;
    if (e.type === 'door') {
      const st = openDoors ? Math.max(0, Math.min(1, Number(openDoors[doorIdx]) || 0)) : 0;
      if (st) { e.open = st; e._open = st; }
      doorIdx += 1;
    }
  });
  store.state.elements = (store.state.elements || []).concat(els);
  const name = T('cb.groupName') + ' ' + fmt(lay.W) + '×' + fmt(lay.H) + '×' + fmt(lay.D);
  const grp = { id: gid, name, memberIds: els.map((e) => e.id), assembly: { kind: 'mebel-generyczny', params: cloneConfig(cfg), origin: { x, y, z }, rotation: ry } };
  store.state.groups = (store.state.groups || []).concat([grp]);
  store.state.cabinetConfig = cfg;
  return grp;
}

export function insertCabinetIntoProject(targetGroupId) {
  const cfg = cloneConfig(ensureCabinetConfig());
  fitCabinetSections(cfg);
  const lay = computeCabinetLayout(cfg);
  store.pushUndo('Wstawienie mebla');
  const groupsBefore = store.state.groups || [];
  const targetIdx = targetGroupId ? groupsBefore.findIndex((g) => g.id === targetGroupId && g.assembly && g.assembly.kind === 'mebel-generyczny') : -1;
  let targetGid = null, insertIdx = -1, origin, gwRot = 0;
  if (targetIdx >= 0) {
    targetGid = targetGroupId;
    insertIdx = targetIdx;
    const go = groupsBefore[targetIdx].assembly.origin || { x: 0, y: 0, z: 0 };
    origin = { x: go.x || 0, y: 0, z: go.z || 0 };
    gwRot = groupsBefore[targetIdx].assembly.rotation || 0;
    removeGroupElements(new Set([targetGid]));
  } else {
    const oldGids = new Set(groupsBefore.filter((g) => g && g.cabinetRun).map((g) => g.id));
    if (oldGids.size) removeGroupElements(oldGids);
    const room = store.room || {};
    const RW = Number(room.width) || 3000;
    const RD = Number(room.depth) || 4000;
    const gw = cfg.wallOrder === 'legacy' ? wallGeomLegacy(cfg.wall, RW, RD) : wallGeom(cfg.wall, RW, RD);
    const off = Number(cfg.offset) || 0;
    const at = (s, depth) => ({
      x: gw.ox + gw.ux * (off + s) + gw.nx * (depth / 2),
      z: gw.oz + gw.uz * (off + s) + gw.nz * (depth / 2)
    });
    const axis = at(lay.W / 2, lay.D);
    origin = { x: axis.x, y: 0, z: axis.z };
    gwRot = gw.ry;
  }
  const gid = targetGid || store.newId('g');
  const els = templates.generateFor('mebel-generyczny', cfg);
  templates.rotateElements(els, gwRot);
  els.forEach((e) => {
    e.groupId = gid;
    e.transform = e.transform || { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
    e.transform.x = (e.transform.x || 0) + origin.x;
    e.transform.z = (e.transform.z || 0) + origin.z;
    e.transform.y = (e.transform.y || 0) + (origin.y || 0);
  });
  store.state.elements = (store.state.elements || []).concat(els);
  const name = T('cb.groupName') + ' ' + fmt(lay.W) + '×' + fmt(lay.H) + '×' + fmt(lay.D);
  const grp = {
    id: gid, name, memberIds: els.map((e) => e.id), cabinetRun: true,
    assembly: { kind: 'mebel-generyczny', params: cloneConfig(cfg), origin: { x: origin.x, y: 0, z: origin.z }, rotation: gwRot }
  };
  if (targetGid) {
    const cur = store.state.groups || [];
    cur.splice(Math.max(0, Math.min(cur.length, insertIdx)), 0, grp);
    store.state.groups = cur;
  } else {
    store.state.groups = (store.state.groups || []).concat([grp]);
  }
  // S471: zawieszenie szafki wiszącej — zawieszki wg szerokości (2/3/4) + szyna montażowa + kołki + wkręty
  store.state.hardware = (store.state.hardware || []).filter((h) => !h.cabinetSusp);
  if (cfg.type === 'wiszaca') addWallHangingHardware(store.state.hardware, lay.W, { newId: () => store.newId('h'), tag: 'cabinet', meta: { cabinetSusp: true } });
  store.state.cabinetConfig = cfg;
  editingGroupId = null;
  store.setSelectedId(null);
  store.setMultiSelect([]);
  if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange();
  return { groups: 1, elements: els.length, width: lay.W, height: lay.H };
}

export function openCabinetForGroup(groupId) {
  const grp = (store.state && store.state.groups || []).find((g) => g.id === groupId);
  if (!grp || !grp.assembly || grp.assembly.kind !== 'mebel-generyczny') return false;
  store.state.cabinetConfig = normalizeCabinetConfig(grp.assembly.params || {});
  // S694: stary zapisany mebel (brak wallOrder) zostaje w starym mapowaniu ścian.
  store.state.cabinetConfig.wallOrder = (grp.assembly.params && grp.assembly.params.wallOrder === 'ltr') ? 'ltr' : 'legacy';
  editingGroupId = groupId;
  selectedSection = 0;
  zoomLevel = 1; zoomScroll = null;
  secWidthError = null;
  modHeightErrors = {};
  renderAll();
  const ov = $('overlay-cabinet');
  if (!ov) return false;
  ov.classList.remove('hidden');
  return true;
}

// ═══════════════════════ UI ═══════════════════════

function presetOptionsHTML() {
  // gotowe meble z cabinet-presets.js (te same presety co w Szablonach), pogrupowane kategoriami
  const have = {};
  GENERIC_PRESET_KINDS.forEach((k) => { have[k] = true; });
  const seen = {};
  let s = '';
  const labelOf = (k) => { const tpl = templates.getTemplate ? templates.getTemplate(k) : null; return (tpl && tpl.label) ? tpl.label() : k; };
  (templates.TEMPLATE_CATEGORIES || []).forEach((c) => {
    const ks = (c.kinds || []).filter((k) => have[k]);
    if (!ks.length) return;
    s += '<optgroup label="' + esc(T('tpl.cat.' + c.key)) + '">';
    ks.forEach((k) => { seen[k] = true; s += '<option value="' + esc(k) + '">' + esc(labelOf(k)) + '</option>'; });
    s += '</optgroup>';
  });
  GENERIC_PRESET_KINDS.forEach((k) => { if (!seen[k]) s += '<option value="' + esc(k) + '">' + esc(labelOf(k)) + '</option>'; });
  return s;
}

function leftHTML(cfg, lay) {
  const mats = (store.state.materials || []).map((m) => ({ value: m.id, label: materialLabel(m) }));
  const matBody = cfg.materialId || (store.state.materials[0] && store.state.materials[0].id) || '';
  const matFront = cfg.doorMaterialId || matBody;
  let s = '<div class="kd-sec-title">' + esc(T('cb.type')) + '</div><div class="kd-fields">';
  s += '<label class="kd-field"><span>' + esc(T('cb.type')) + '</span><select id="cb-type">' +
    optionsHTML(CABINET_TYPES.map((k) => ({ value: k, label: T('cb.type.' + k) })), cfg.type) + '</select></label>';
  s += '<label class="kd-field"><span>' + esc(T('cb.preset')) + '</span><select id="cb-preset">' +
    '<option value="">' + esc(T('cb.presetPlaceholder')) + '</option>' + presetOptionsHTML() + '</select></label>';
  s += '</div>';
  s += '<div class="kd-sec-title">' + esc(T('cb.dims')) + '</div><div class="kd-fields kd-two">';
  s += fieldRow(T('cb.width'), 'cb-width', cfg.width, 300, 6000, 10, 'mm');
  s += fieldRow(T('cb.height'), 'cb-height', cfg.height, 300, 4500, 10, 'mm');
  s += fieldRow(T('cb.depth'), 'cb-depth', cfg.depth, 180, 1200, 10, 'mm');
  s += fieldRow(T('cb.thickness'), 'cb-thickness', cfg.thickness, 12, 25, 1, 'mm');
  s += '</div>';
  // cokół / nóżki
  if (cfg.type !== 'wiszaca') {
    s += '<div class="kd-sec-title">' + esc(T('cb.plinth')) + '</div><div class="kd-fields">';
    s += '<label class="kd-check"><input id="cb-plinth-on" type="checkbox"' + (cfg.plinth.enabled ? ' checked' : '') + '> <span>' + esc(T('cb.plinthOn')) + '</span></label>';
    if (cfg.plinth.enabled) {
      s += '<label class="kd-field"><span>' + esc(T('cb.plinthType')) + '</span><select id="cb-plinth-type">' +
        optionsHTML([{ value: 'board', label: T('cb.plinthBoard') }, { value: 'legs', label: T('cb.plinthLegs') }], cfg.plinth.type) + '</select></label>';
      s += fieldRow(T('cb.plinthH'), 'cb-plinth-h', cfg.plinth.height, 20, 300, 5, 'mm');
    }
    s += '</div>';
  }
  // materiały (zaawansowane)
  s += '<details class="kd-adv"><summary>' + esc(T('kd.adv')) + ': ' + esc(T('cb.materials')) + '</summary>';
  s += '<div class="kd-sec-title">' + esc(T('cb.materials')) + '</div><div class="kd-fields">';
  s += '<div class="kd-field"><span>' + esc(T('cb.matBody')) + '</span><select id="cb-mat-body">' + optionsHTML(mats, matBody) + '</select><button type="button" class="mat-pick-btn" data-mat-pick="cb-mat-body">❤ ' + esc(T('mp.pick')) + '</button></div>';
  s += '<div class="kd-field"><span>' + esc(T('cb.matFront')) + '</span><select id="cb-mat-front">' + optionsHTML(mats, matFront) + '</select><button type="button" class="mat-pick-btn" data-mat-pick="cb-mat-front">❤ ' + esc(T('mp.pick')) + '</button></div>';
  s += '<label class="kd-field"><span>' + esc(T('cb.backType')) + '</span><select id="cb-back-type">' +
    optionsHTML([{ value: 'mdf', label: T('cb.backMdf') }, { value: 'board', label: T('cb.backBoard') }], cfg.back.type) + '</select></label>';
  s += '</div></details>';
  // drzwi przesuwne
  if (cfg.type === 'przesuwna') {
    s += '<div class="kd-sec-title">' + esc(T('cb.sliding')) + '</div><div class="kd-fields kd-two">';
    s += '<label class="kd-field"><span>' + esc(T('cb.slidingLeaves')) + '</span><select id="cb-slide-leaves">' +
      optionsHTML([2, 3, 4].map((n) => ({ value: n, label: String(n) })), cfg.sliding.leaves) + '</select></label>';
    s += '<label class="kd-field"><span>' + esc(T('cb.slidingSystem')) + '</span><select id="cb-slide-system">' +
      optionsHTML(SLIDING_SYSTEMS.map((x) => ({ value: x.id, label: x.name })), cfg.sliding.system) + '</select></label>';
    const mirrorOpts = [{ value: 0, label: T('cb.slidingMirrorNone') }].concat([1, 2, 3, 4].map((n) => ({ value: n, label: T('cb.mirrorLeafN').replace('{n}', String(n)) })));
    s += '<label class="kd-field"><span>' + esc(T('cb.slidingMirror')) + '</span><select id="cb-slide-mirror">' +
      optionsHTML(mirrorOpts, cfg.sliding.mirrorLeaf || 0) + '</select></label>';
    s += '</div>';
    if (lay.sliding) s += '<div class="kd-note">' + esc(lay.sliding.systemName + ': ' + lay.sliding.leafCount + ' × ' + fmt(lay.sliding.doorW) + ' × ' + fmt(lay.sliding.doorH) + ' mm') + '</div>';
  }
  // piony
  s += '<div class="kd-sec-title">' + esc(T('cb.sections')) + ' <span style="opacity:.7">(' + cfg.sections.length + ')</span></div>';
  s += '<div id="cb-sec-list">';
  cfg.sections.forEach((sec, i) => {
    const sel = i === selectedSection ? ' sel' : '';
    const err = secWidthError && secWidthError.si === i ? secWidthError : null;
    const wVal = err ? err.typed : fmt(sec.width);
    s += '<div class="kt-row cb-sec-row' + sel + (err ? ' cb-sec-err-row' : '') + '" data-sec="' + i + '">' +
      '<div class="kt-row-top"><span class="kt-num">▦ P' + (i + 1) + '</span><span class="kt-name">' + esc(T('cb.section')) + ' ' + (i + 1) + '</span></div>' +
      '<div class="kt-row-ctrl"><input class="kt-w cb-sec-w' + (err ? ' cb-sec-err-inp' : '') + '" type="number" data-sec-w="' + i + '" value="' + esc(wVal) + '" min="120" max="6000" step="10" title="' + esc(T('cb.secWidth')) + '"' + (err ? ' aria-invalid="true"' : '') + ' inputmode="decimal" enterkeyhint="done"><span class="kt-unit">mm</span>' +
      '<button type="button" data-act="dup-sec" data-sec="' + i + '" title="' + esc(T('cb.dupSection')) + '">⧉</button>' +
      '<button type="button" data-act="del-sec" data-sec="' + i + '" title="' + esc(T('cb.delSection')) + '" class="danger"' + (cfg.sections.length <= 1 ? ' disabled' : '') + '>✕</button></div></div>';
    if (err) s += '<div class="kd-note kt-hint cb-sec-err" data-sec-err="' + i + '" style="color:#c0392b">' + esc(secWidthErrorText(err)) + '</div>';
  });
  s += '</div>';
  s += '<div class="kd-btn-row"><button type="button" id="cb-add-sec">' + esc(T('cb.addSection')) + '</button></div>';
  s += '<div class="kd-note">' + esc(T('cb.secNote')) + '</div>';
  // umieszczenie (zaawansowane)
  s += '<details class="kd-adv"><summary>' + esc(T('kd.adv')) + ': ' + esc(T('cb.placement')) + '</summary>';
  s += '<div class="kd-sec-title">' + esc(T('cb.placement')) + '</div><div class="kd-fields">';
  s += '<label class="kd-field"><span>' + esc(T('cb.wall')) + '</span><select id="cb-wall">' +
    optionsHTML(['back', 'front', 'left', 'right'].map((w) => ({ value: w, label: T('room.wall.' + w) })), cfg.wall) + '</select></label>';
  s += fieldRow(T('cb.offset'), 'cb-offset', cfg.offset, 0, 20000, 10, 'mm');
  if (cfg.type === 'wiszaca') s += fieldRow(T('cb.mountY'), 'cb-mount-y', cfg.mountY, 0, 4000, 10, 'mm');
  s += '</div></details>';
  return s;
}

function modRowHTML(si, mod, idx, count, vctx) {
  const t = mod.type;
  const vc = vctx || {};
  const terr = vc.terr || null;
  const ierr = vc.ierr || null;
  const overflow = !!vc.overflow;
  const conflict = !!vc.conflict;
  const hasHeight = ['space', 'drawer-inner', 'rod', 'cargo', 'drawer'].indexOf(t) >= 0;
  const errInp = !!(terr || ierr || (overflow && hasHeight));
  const rowErr = !!(terr || ierr || conflict || (overflow && hasHeight));
  const hVal = terr ? String(terr.typed) : fmt(mod.height);
  const hCls = 'kt-w cb-mod-h' + (errInp ? ' cb-mod-err-inp' : '');
  const hExtra = errInp ? ' aria-invalid="true"' : '';
  let ctrl = '';
  if (t === 'space') ctrl += '<input class="' + hCls + '" type="number" data-field="height" data-mid="' + esc(mod.id) + '"' + hExtra + ' value="' + esc(hVal) + '" min="0" max="4500" step="10" title="' + esc(T('cb.mod.height') + ' (0 = ' + T('cb.mod.auto') + ')') + '" inputmode="decimal" enterkeyhint="done"><span class="kt-unit">' + (mod.height > 0 ? 'mm' : esc(T('cb.mod.auto'))) + '</span>';
  else if (t === 'drawer-inner') ctrl += '<input class="' + hCls + '" type="number" data-field="height" data-mid="' + esc(mod.id) + '"' + hExtra + ' value="' + esc(hVal) + '" min="60" max="600" step="10" title="' + esc(T('cb.mod.height')) + '" inputmode="decimal" enterkeyhint="done"><span class="kt-unit">mm</span>';
  else if (t === 'rod') ctrl += '<input class="' + hCls + '" type="number" data-field="height" data-mid="' + esc(mod.id) + '"' + hExtra + ' value="' + esc(hVal) + '" min="30" max="200" step="10" title="' + esc(T('cb.mod.height')) + '" inputmode="decimal" enterkeyhint="done"><span class="kt-unit">mm</span>';
  else if (t === 'cargo') {
    ctrl += '<input class="' + hCls + '" type="number" data-field="height" data-mid="' + esc(mod.id) + '"' + hExtra + ' value="' + esc(hVal) + '" min="160" max="1600" step="10" title="' + esc(T('cb.mod.height')) + '" inputmode="decimal" enterkeyhint="done"><span class="kt-unit">mm</span>';
    ctrl += '<input class="kt-w cb-mod-h" type="number" data-field="count" data-mid="' + esc(mod.id) + '" value="' + fmt(mod.count || 1) + '" min="1" max="2" step="1" title="' + esc(T('cb.mod.count')) + '" inputmode="decimal" enterkeyhint="done"><span class="kt-unit">' + esc(T('cb.mod.count')) + '</span>';
  } else if (t === 'drawer') {
    ctrl += '<input class="' + hCls + '" type="number" data-field="height" data-mid="' + esc(mod.id) + '"' + hExtra + ' value="' + esc(hVal) + '" min="0" max="2000" step="10" title="' + esc(T('cb.mod.height') + ' (0 = ' + T('cb.mod.auto') + ')') + '" inputmode="decimal" enterkeyhint="done"><span class="kt-unit">' + (mod.height > 0 ? 'mm' : esc(T('cb.mod.auto'))) + '</span>';
    ctrl += '<input class="kt-w cb-mod-h" type="number" data-field="count" data-mid="' + esc(mod.id) + '" value="' + fmt(mod.count || 1) + '" min="1" max="8" step="1" title="' + esc(T('cb.mod.drawers')) + '" inputmode="decimal" enterkeyhint="done"><span class="kt-unit">' + esc(T('cb.mod.drawers')) + '</span>';
  } else if (t === 'shelf-half') {
    ctrl += '<select class="cb-mod-sel" data-field="half" data-mid="' + esc(mod.id) + '" title="' + esc(T('cb.mod.half')) + '">' +
      optionsHTML([{ value: 'width', label: T('cb.mod.half.width') }, { value: 'depth', label: T('cb.mod.half.depth') }], mod.half || 'width') + '</select>';
    const sideOpts = (mod.half === 'depth') ? [{ value: 'front', label: T('cb.mod.front') }, { value: 'back', label: T('cb.mod.back') }] : [{ value: 'left', label: T('cb.mod.left') }, { value: 'right', label: T('cb.mod.right') }];
    ctrl += '<select class="cb-mod-sel" data-field="side" data-mid="' + esc(mod.id) + '" title="' + esc(T('cb.mod.side')) + '">' + optionsHTML(sideOpts, mod.side || (mod.half === 'depth' ? 'front' : 'left')) + '</select>';
  }
  ctrl += '<button type="button" data-act="up" data-mid="' + esc(mod.id) + '" title="' + esc(T('cb.mod.moveUp')) + '"' + (idx === 0 ? ' disabled' : '') + '>▲</button>';
  ctrl += '<button type="button" data-act="down" data-mid="' + esc(mod.id) + '" title="' + esc(T('cb.mod.moveDown')) + '"' + (idx >= count - 1 ? ' disabled' : '') + '>▼</button>';
  ctrl += '<button type="button" data-act="del-mod" data-mid="' + esc(mod.id) + '" title="' + esc(T('cb.mod.remove')) + '" class="danger">✕</button>';
  let notes = '';
  if (terr || ierr) {
    const e = terr ? { code: terr.check.reason, min: terr.check.min, max: terr.check.max } : { code: ierr.code, min: ierr.min, max: ierr.max };
    notes += '<div class="kd-note kt-hint cb-mod-err" data-mod-err="' + esc(mod.id) + '" style="color:#c0392b">' + esc(moduleHeightErrorText(t, e)) + '</div>';
  }
  if (conflict) notes += '<div class="kd-note kt-hint cb-mod-err cb-mod-conflict-err" data-mod-err="' + esc(mod.id) + '" data-mod-conflict="1" style="color:#c0392b">' + esc(tt('cb.modErrDrawerDoor', { name: T('cb.mod.' + t) })) + '</div>';
  return '<div class="kt-row cb-mod-row' + (rowErr ? ' cb-mod-err-row' : '') + (conflict ? ' cb-mod-conflict-row' : '') + (overflow && hasHeight ? ' cb-mod-overflow-row' : '') + '" data-sec="' + si + '" data-mid="' + esc(mod.id) + '" data-type="' + esc(t) + '" draggable="true">' +
    '<div class="kt-row-top"><span class="kt-drag" title="' + esc(T('cb.mod.dragHint')) + '">⋮⋮</span><span class="kt-num">' + (MOD_ICON[t] || '•') + '</span><span class="kt-name">' + esc(T('cb.mod.' + t)) + '</span></div>' +
    '<div class="kt-row-ctrl">' + ctrl + '</div></div>' + notes;
}

function secWidthErrorText(err) {
  const i = (err && err.si != null ? err.si : 0) + 1;
  const c = (err && err.check) || {};
  const typed = String(err && err.typed != null ? err.typed : '');
  if (c.reason === 'lastAuto') return tt('cb.secErrLast', { i, typed, expected: c.expected, w: Math.round(Number(ensureCabinetConfig().width) || 0) });
  if (c.reason === 'tooWide') return tt('cb.secErrTooWide', { i, max: c.max, min: c.min });
  if (c.reason === 'tooNarrow') return tt('cb.secErrTooNarrow', { i, min: c.min });
  return tt('cb.secErrInvalid', { i, min: c.min, max: c.max });
}

function moduleHeightErrorText(type, e) {
  const name = T('cb.mod.' + type);
  if (e && e.code === 'tooLow') return tt('cb.modErrMin', { name, min: e.min });
  if (e && e.code === 'tooHigh') return tt('cb.modErrMax', { name, max: e.max });
  return tt('cb.modErrInvalid', { name, min: e && e.min, max: e && e.max });
}

function rightHTML(cfg, lay) {
  const si = Math.max(0, Math.min(cfg.sections.length - 1, selectedSection));
  const sec = cfg.sections[si];
  const laySec = lay.sections[si];
  const ds = cfg.doors.perSection[si] || { count: 0, rows: 1, splitH: 0 };
  let s = '<div class="kd-sec-title">' + esc(T('cb.section')) + ' ' + (si + 1) + ' — ' + esc(T('cb.modules')) + '</div>';
  s += '<div class="kd-note">' + esc(T('cb.mod.dragHint')) + '</div>';
  const interior = validateSectionInterior(cfg, si);
  s += '<div class="wd-mod-list cb-mod-list' + (interior.overflow ? ' cb-mod-list-overflow' : '') + '" data-sec="' + si + '">';
  if (!sec.modules.length) s += '<div class="kd-empty">' + esc(T('cb.modEmpty')) + '</div>';
  sec.modules.forEach((mod, idx) => {
    const terr = (modHeightErrors[mod.id] && modHeightErrors[mod.id].si === si) ? modHeightErrors[mod.id] : null;
    const ierr = (interior.moduleErrors && interior.moduleErrors[mod.id]) || null;
    const conflict = (interior.conflicts || []).some((c) => c.mid === mod.id);
    s += modRowHTML(si, mod, idx, sec.modules.length, { terr, ierr, conflict, overflow: interior.overflow });
  });
  if (interior.overflow) {
    s += '<div class="kd-note kt-hint cb-mod-err cb-overflow-err" data-overflow-err="1" style="color:#c0392b">' +
      esc(tt('cb.modErrOverflow', { sum: Math.round(interior.total), inner: Math.round(interior.innerH), over: Math.round(interior.overBy) })) + '</div>';
  }
  s += '</div>';
  s += '<div class="kd-sec-title">' + esc(T('cb.palette')) + '</div><div class="kd-palette cb-mod-pal">';
  MOD_ADD.forEach((t) => {
    s += '<button type="button" class="kt-pal-btn" data-add-mod="' + t + '"><span class="kt-pal-ico">' + MOD_ICON[t] + '</span><b>' + esc(T('cb.mod.' + t)) + '</b></button>';
  });
  s += '</div>';
  if (cfg.type === 'przesuwna') {
    s += '<div class="kd-sec-title">' + esc(T('cb.doors')) + '</div><div class="kd-note">' + esc(T('cb.doorsSlidingNote')) + '</div>';
    if (lay.sliding) s += '<div class="kd-note">' + esc(lay.sliding.systemName + ': ' + lay.sliding.leafCount + ' × ' + fmt(lay.sliding.doorW) + ' × ' + fmt(lay.sliding.doorH) + ' mm') + '</div>';
  } else {
    s += '<div class="kd-sec-title">' + esc(T('cb.doors')) + '</div><div class="kd-fields">';
    const doorConflict = (interior.conflicts || []).length > 0;
    s += '<label class="kd-field"><span>' + esc(T('cb.doorsCount')) + '</span><select id="cb-door-count"' + (doorConflict ? ' aria-invalid="true" class="cb-mod-err-inp"' : '') + '>' +
      optionsHTML([{ value: 0, label: T('cb.noDoors') || '0' }, { value: 1, label: '1' }, { value: 2, label: '2' }], ds.count) + '</select></label>';
    if (doorConflict) s += '<div class="kd-note kt-hint cb-mod-err cb-door-conflict" data-door-conflict="1" style="color:#c0392b">' + esc(tt('cb.modErrDoorConflict')) + '</div>';
    s += '<label class="kd-field"><span>' + esc(T('cb.doorRows')) + '</span><select id="cb-door-rows"' + (ds.count ? '' : ' disabled') + '>' +
      optionsHTML([{ value: 1, label: T('cb.doorRows1') }, { value: 2, label: T('cb.doorRows2') }], ds.rows) + '</select></label>';
    if (ds.count === 1) {
      const dir = (ds.openDir || cfg.doorOpenDir) === 'right' ? 'right' : 'left';
      s += '<label class="kd-field"><span>' + esc(T('cb.doorHinge')) + '</span><select id="cb-door-hinge">' +
        optionsHTML([{ value: 'left', label: T('p.left') }, { value: 'right', label: T('p.right') }], dir) + '</select></label>';
    }
    if (ds.count && ds.rows === 2) {
      s += fieldRow(T('cb.doorsSplit') + ' — ' + T('cb.doorsSplitAuto'), 'cb-door-split', ds.splitH, 0, lay.H, 10, 'mm');
      if (laySec && laySec.w) s += '<div class="kd-note">' + esc(T('cb.doorRows2') + ': ' + fmt((lay.doorAreaH / 2)) + ' / ' + fmt((lay.doorAreaH / 2)) + ' mm') + '</div>';
    }
    // S276: fronty szuflad nakladane albo wpuszczone (inset) - pokaz gdy w meblu sa szuflady
    const hasFrontDrawers = cfg.sections.some((sec) => (sec.modules || []).some((m) => m && m.type === 'drawer'));
    if (hasFrontDrawers) {
      s += '<label class="kd-field"><span>' + esc(T('a.drawerMount')) + '</span><select id="cb-drawer-mount">' +
        optionsHTML([{ value: 'external', label: T('a.drawer.external') }, { value: 'inset', label: T('a.drawer.inset') }], cfg.drawerMount === 'inset' ? 'inset' : 'external') + '</select></label>';
    }
    s += '</div>';
  }
  return s;
}

const statusHTML = shell.createStatusHTML((lay) => {
  const out = [];
  out.push('<span>' + esc(T('cb.status.width')) + ': <b>' + fmt(lay.W) + '</b> mm</span>');
  out.push('<span>' + esc(T('cb.status.height')) + ': <b>' + fmt(lay.H) + '</b> mm</span>');
  out.push('<span>' + esc(T('cb.status.sections')) + ': <b>' + lay.sections.length + '</b></span>');
  out.push('<span>' + esc(T('cb.status.sum')) + ': <b>' + fmt(lay.sections.reduce((a, x) => a + x.w, 0)) + '</b> / ' + fmt(lay.innerW - (lay.sections.length - 1) * lay.t) + ' mm</span>');
  out.push('<span>' + esc(T('cb.status.height')) + ' ' + esc(T('cb.status.inner')) + ': <b>' + fmt(lay.innerH) + '</b> mm</span>');
  const codes = {};
  lay.warnings.forEach((w) => { codes[w.code] = true; });
  Object.keys(codes).forEach((code) => { out.push('<span class="kd-warn">⚠ ' + esc(T('cb.warn.' + code)) + '</span>'); });
  return out;
});

function setMobileTab(host, tab) {
  mobileTab = tab || 'draw';
  const body = host && host.querySelector('.kd-body');
  if (body) { body.classList.remove('kd-mtab-draw', 'kd-mtab-items', 'kd-mtab-settings'); body.classList.add('kd-mtab-' + mobileTab); }
  if (host) host.querySelectorAll('.kd-tab').forEach((x) => x.classList.toggle('active', x.dataset.kdtab === mobileTab));
}

// ── Zoom elewacji 2D: przyciski −/+/Dopasuj, Ctrl+kółko myszy, zachowanie przewijania przy przerysowaniu ──
function zoomPct() { return Math.round(zoomLevel * 100); }

function zoomBarHTML() {
  const pct = zoomPct();
  const tIn = esc(T('cb.zoom.in'));
  const tOut = esc(T('cb.zoom.out'));
  const tFit = esc(T('cb.zoom.fit'));
  return '<div class="cb-zoom-bar" role="group" aria-label="' + esc(T('cb.zoom.level')) + '">' +
    '<button type="button" id="cb-zoom-out" title="' + tOut + '" aria-label="' + tOut + '"' + (zoomLevel <= ZOOM_MIN + 1e-6 ? ' disabled' : '') + '>−</button>' +
    '<span class="cb-zoom-pct" id="cb-zoom-pct" aria-live="polite" title="' + esc(T('cb.zoom.level')) + '">' + pct + '%</span>' +
    '<button type="button" id="cb-zoom-in" title="' + tIn + '" aria-label="' + tIn + '"' + (zoomLevel >= ZOOM_MAX - 1e-6 ? ' disabled' : '') + '>+</button>' +
    '<button type="button" id="cb-zoom-fit" class="cb-zoom-fit" title="' + tFit + '">⤢ ' + tFit + '</button>' +
    '<span class="cb-zoom-hint">' + esc(T('cb.zoom.hint')) + '</span>' +
    '</div>';
}

function syncZoomUI() {
  const inner = $('cb-zoom-inner');
  const canvas = $('cb-canvas');
  const pct = zoomPct();
  const z = String(Math.round(zoomLevel * 100) / 100);
  if (inner) { inner.style.width = pct + '%'; inner.style.height = pct + '%'; inner.dataset.zoom = z; }
  if (canvas) canvas.dataset.zoom = z;
  const lbl = $('cb-zoom-pct'); if (lbl) lbl.textContent = pct + '%';
  const bo = $('cb-zoom-out'); if (bo) bo.disabled = zoomLevel <= ZOOM_MIN + 1e-6;
  const bi = $('cb-zoom-in'); if (bi) bi.disabled = zoomLevel >= ZOOM_MAX - 1e-6;
}

function zoomFit() {
  zoomLevel = 1;
  zoomScroll = null;
  syncZoomUI();
  const cv = $('cb-canvas');
  if (cv) { cv.scrollLeft = 0; cv.scrollTop = 0; }
}

// Zmiana powiększenia; anchor (clientX/clientY) = punkt pod kursorem, który ma zostać w miejscu.
function setCabinetZoom(next, anchor) {
  const canvas = $('cb-canvas');
  if (!canvas) return;
  const z0 = zoomLevel;
  const z1 = Math.round(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next)) * 100) / 100;
  if (!(z1 > 0) || Math.abs(z1 - z0) < 1e-4) return;
  const sw0 = canvas.scrollWidth || canvas.clientWidth || 1;
  const sh0 = canvas.scrollHeight || canvas.clientHeight || 1;
  let cx = canvas.clientWidth / 2, cy = canvas.clientHeight / 2;
  if (anchor && anchor.clientX != null) {
    const r = canvas.getBoundingClientRect();
    cx = anchor.clientX - r.left - (canvas.clientLeft || 0);
    cy = anchor.clientY - r.top - (canvas.clientTop || 0);
  }
  const fx = (canvas.scrollLeft + cx) / sw0;
  const fy = (canvas.scrollTop + cy) / sh0;
  zoomLevel = z1;
  syncZoomUI();
  const sw1 = canvas.scrollWidth || sw0;
  const sh1 = canvas.scrollHeight || sh0;
  canvas.scrollLeft = Math.max(0, fx * sw1 - cx);
  canvas.scrollTop = Math.max(0, fy * sh1 - cy);
  zoomScroll = { left: canvas.scrollLeft, top: canvas.scrollTop };
}

function onHostWheel(e) {
  if (!e || !(e.ctrlKey || e.metaKey)) return;
  const tgt = e.target;
  if (tgt && tgt.closest && !tgt.closest('#cb-canvas')) return;
  if (e.preventDefault) e.preventDefault();
  const factor = (e.deltaY || 0) < 0 ? 1.15 : (1 / 1.15);
  setCabinetZoom(zoomLevel * factor, { clientX: e.clientX, clientY: e.clientY });
}

function editorHTML(cfg, lay) {
  const head = shell.editorHeadHTML({
    icon: '🗄️', titleKey: 'cb.title', subtitleKey: 'cb.subtitle',
    editing: editingGroupId, editingKey: 'cb.editing',
    extra: [{ id: 'cb-example', key: 'cb.example' }, { id: 'cb-reset', key: 'cb.reset' }, { id: 'cb-feedback', key: 'feedback.button', cls: 'kd-feedback', hidden: true }],
    svg: { id: 'cb-svg', titleKey: 'cb.exportSvg' },
    png: { id: 'cb-png', titleKey: 'cb.exportPng' },
    insert: { id: 'cb-insert', key: 'cb.insert', applyKey: 'cb.apply', editingAttr: true },
    close: { id: 'cb-close', key: 'cb.close' }
  });
  return shell.editorPageHTML({
    head,
    tabs: shell.editorTabsHTML(mobileTab),
    mobileTab,
    leftClass: 'kd-left', leftId: 'cb-left', left: leftHTML(cfg, lay),
    centerClass: 'kd-center',
    center: '<div class="kd-mhint">' + esc(T('kd.hint.cabinet')) + '</div>' + zoomBarHTML() +
      '<div class="kd-canvas" id="cb-canvas" data-zoom="' + Math.round(zoomLevel * 100) / 100 + '" title="' + esc(T('cb.zoom.hint')) + '"><div class="cb-zoom-inner" id="cb-zoom-inner" data-zoom="' + Math.round(zoomLevel * 100) / 100 + '" style="width:' + zoomPct() + '%;height:' + zoomPct() + '%">' + buildCabinetSVG(lay) + '</div></div>' + statusHTML(lay),
    rightClass: 'kd-right', rightId: 'cb-right', right: rightHTML(cfg, lay)
  });
}

export const renderAll = shell.createRenderAll({
    overlayId: 'overlay-cabinet', editorId: 'cabinet-editor',
    prepare: () => {
      const cfg = ensureCabinetConfig();
      fitCabinetSections(cfg);
      if (selectedSection >= cfg.sections.length) selectedSection = cfg.sections.length - 1;
      if (selectedSection < 0) selectedSection = 0;
      return { cfg, lay: computeCabinetLayout(cfg) };
    },
    saveScroll: (host, ov) => {
      const prevCanvas = ov.querySelector('#cb-canvas');
      if (prevCanvas) zoomScroll = { left: prevCanvas.scrollLeft, top: prevCanvas.scrollTop };
    },
    html: (c) => editorHTML(c.cfg, c.lay),
    restoreScroll: (host, ov) => {
      const canvas = ov.querySelector('#cb-canvas');
      if (canvas) {
        syncZoomUI();
        if (zoomScroll) { canvas.scrollLeft = zoomScroll.left; canvas.scrollTop = zoomScroll.top; }
      }
      zoomScroll = null;
    }
  });

function currentSection() {
  const cfg = ensureCabinetConfig();
  return cfg.sections[Math.max(0, Math.min(cfg.sections.length - 1, selectedSection))];
}
function addModule(type) {
  const cfg = ensureCabinetConfig();
  const sec = currentSection();
  if (!sec) return;
  const mod = normalizeModule({ id: newModuleId(), type, height: 0, half: 'width', side: 'left', count: 1 });
  if (!mod) return;
  if (type === 'cargo') mod.height = 500;
  sec.modules.push(mod);
  // Nad szufladami w szafie powinna byc polka (standard wykonania) — dodaj automatycznie, jesli jej brak.
  if (type === 'drawer-inner' || type === 'drawer') {
    let top = sec.modules.length - 1;
    while (top > 0 && (sec.modules[top - 1].type === 'drawer-inner' || sec.modules[top - 1].type === 'drawer')) top--;
    const above = sec.modules[top - 1];
    if (!above || above.type !== 'shelf') {
      const sh = normalizeModule({ id: newModuleId(), type: 'shelf', height: 0, half: 'width', side: 'left', count: 1 });
      if (sh) sec.modules.splice(top, 0, sh);
    }
  }
  fitCabinetSections(cfg);
  renderAll();
}
function moveModule(mid, dir) {
  const sec = currentSection();
  if (!sec) return;
  const idx = sec.modules.findIndex((m) => m.id === mid);
  const j = idx + dir;
  if (idx < 0 || j < 0 || j >= sec.modules.length) return;
  const tmp = sec.modules[idx]; sec.modules[idx] = sec.modules[j]; sec.modules[j] = tmp;
  renderAll();
}
function deleteModule(mid) {
  const sec = currentSection();
  if (!sec) return;
  sec.modules = sec.modules.filter((m) => m.id !== mid);
  renderAll();
}
export function reorderCabinetModule(dragMid, targetMid, after) {
  const sec = currentSection();
  if (!sec) return false;
  const di = sec.modules.findIndex((m) => m.id === dragMid);
  const ti = sec.modules.findIndex((m) => m.id === targetMid);
  if (di < 0 || ti < 0 || dragMid === targetMid) return false;
  const moved = sec.modules.splice(di, 1)[0];
  let ti2 = sec.modules.findIndex((m) => m.id === targetMid);
  sec.modules.splice(after ? ti2 + 1 : ti2, 0, moved);
  renderAll();
  return true;
}

function addSection() {
  const cfg = ensureCabinetConfig();
  if (cfg.sections.length >= 6) return;
  secWidthError = null;
  modHeightErrors = {};
  const sec = { width: 400, modules: [normalizeModule({ id: newModuleId(), type: 'space', height: 0 })] };
  cfg.sections.push(sec);
  cfg.doors.perSection.push({ count: cfg.type === 'przesuwna' ? 0 : 1, rows: 1, splitH: 0 });
  const t = cfg.thickness, n = cfg.sections.length;
  const target = Math.max(n * 120, cfg.width - 2 * t - (n - 1) * t);
  cfg.sections.forEach((s) => { s.width = Math.round(target / n); });
  fitCabinetSections(cfg);
  selectedSection = cfg.sections.length - 1;
  renderAll();
}
function dupSection(i) {
  const cfg = ensureCabinetConfig();
  if (cfg.sections.length >= 6) return;
  secWidthError = null;
  modHeightErrors = {};
  const src = cfg.sections[i];
  if (!src) return;
  const copy = cloneConfig(src);
  copy.modules.forEach((m) => { m.id = newModuleId(); });
  cfg.sections.splice(i + 1, 0, copy);
  const dsrc = cfg.doors.perSection[i] ? cloneConfig(cfg.doors.perSection[i]) : { count: 1, rows: 1, splitH: 0 };
  cfg.doors.perSection.splice(i + 1, 0, dsrc);
  fitCabinetSections(cfg);
  selectedSection = i + 1;
  renderAll();
}
function delSection(i) {
  const cfg = ensureCabinetConfig();
  if (cfg.sections.length <= 1) return;
  secWidthError = null;
  modHeightErrors = {};
  cfg.sections.splice(i, 1);
  cfg.doors.perSection.splice(i, 1);
  fitCabinetSections(cfg);
  if (selectedSection >= cfg.sections.length) selectedSection = cfg.sections.length - 1;
  renderAll();
}

const loadExample = shell.createLoadExample({
  ensure: ensureCabinetConfig,
  apply: (cfg) => {
    const matB = cfg.materialId, matF = cfg.doorMaterialId;
    const fresh = sampleConfig(cfg.type);
    fresh.materialId = matB; fresh.doorMaterialId = matF;
    fresh.wall = cfg.wall; fresh.offset = cfg.offset;
    store.state.cabinetConfig = fresh;
    selectedSection = 0;
    secWidthError = null;
  },
  render: () => renderAll()
});
function resetConfig() {
  const cfg = ensureCabinetConfig();
  const matB = cfg.materialId, matF = cfg.doorMaterialId;
  const fresh = sampleConfig(cfg.type);
  fresh.materialId = matB; fresh.doorMaterialId = matF;
  store.state.cabinetConfig = fresh;
  selectedSection = 0;
  secWidthError = null;
  modHeightErrors = {};
  renderAll();
}

function changeType(newType) {
  const cfg = ensureCabinetConfig();
  if (CABINET_TYPES.indexOf(newType) < 0 || newType === cfg.type) return;
  const fresh = sampleConfig(newType);
  fresh.materialId = cfg.materialId;
  // domyślny front nowego typu (np. szkło w witrynie) zostaje, chyba że użytkownik wybrał własny materiał
  const prevDefaultFront = cfg.type === 'witryna' ? 'm-glass4' : null;
  fresh.doorMaterialId = (cfg.doorMaterialId && cfg.doorMaterialId !== prevDefaultFront) ? cfg.doorMaterialId : fresh.doorMaterialId;
  fresh.wall = cfg.wall; fresh.offset = cfg.offset;
  store.state.cabinetConfig = fresh;
  selectedSection = 0;
  secWidthError = null;
  modHeightErrors = {};
  renderAll();
}

function applyCabinetPreset(kind) {
  const preset = getCabinetPreset(kind);
  if (!preset) return;
  const cfg = ensureCabinetConfig();
  const tpl = templates.getTemplate ? templates.getTemplate(kind) : null;
  const params = Object.assign({}, (tpl && tpl.defaults) || {});
  let fresh;
  try { fresh = normalizeCabinetConfig(preset.build(params)); } catch (e) { console.error('cabinet preset', e); return; }
  fresh.materialId = cfg.materialId || fresh.materialId || null;
  fresh.wall = cfg.wall; fresh.offset = cfg.offset;
  store.state.cabinetConfig = fresh;
  selectedSection = 0;
  secWidthError = null;
  modHeightErrors = {};
  renderAll();
}

const insertFromUI = shell.createInsertFromUI({
  target: () => editingGroupId,
  insert: insertCabinetIntoProject,
  close: closeCabinet,
  tag: 'cabinet insert'
});

function onHostClick(e) {
  const tgt = e.target;
  if (!tgt || !tgt.closest) return;
  const idBtn = tgt.closest('button');
  if (idBtn) {
    if (idBtn.classList.contains('kd-tab')) {
      const host = idBtn.closest('#cabinet-editor');
      setMobileTab(host, idBtn.dataset.kdtab);
      return;
    }
    if (idBtn.classList.contains('kd-more-btn')) {
      const act = idBtn.closest('.kd-actions');
      if (act) act.classList.toggle('more-open');
      return;
    }
    const id = idBtn.id;
    if (id === 'cb-zoom-in') { setCabinetZoom(zoomLevel * ZOOM_STEP); return; }
    if (id === 'cb-zoom-out') { setCabinetZoom(zoomLevel / ZOOM_STEP); return; }
    if (id === 'cb-zoom-fit') { zoomFit(); return; }
if (id === 'cb-close') { closeCabinet(); return; }
    if (id === 'cb-example') { loadExample(); return; }
    if (id === 'cb-reset') { resetConfig(); return; }
    if (id === 'cb-svg') { downloadElevationSVG(); return; }
    if (id === 'cb-png') { downloadElevationPNG().catch((er) => console.error(er)); return; }
    if (id === 'cb-insert') { insertFromUI(); return; }
    if (id === 'cb-add-sec') { addSection(); return; }
    const act = idBtn.dataset.act;
    if (act) {
      const si = Number(idBtn.dataset.sec);
      if (act === 'dup-sec') { dupSection(si); return; }
      if (act === 'del-sec') { delSection(si); return; }
      const mid = idBtn.dataset.mid;
      if (act === 'up') { moveModule(mid, -1); return; }
      if (act === 'down') { moveModule(mid, 1); return; }
      if (act === 'del-mod') { deleteModule(mid); return; }
    }
    if (idBtn.dataset && idBtn.dataset.addMod) { addModule(idBtn.dataset.addMod); return; }
    return;
  }
  // klik w pion na liście
  const secRow = tgt.closest('.cb-sec-row');
  if (secRow) {
    if (tgt.closest('input')) return;
    const si = Number(secRow.dataset.sec);
    if (Number.isFinite(si) && si !== selectedSection) { selectedSection = si; renderAll(); }
    return;
  }
  // klik w elewację SVG
  if (tgt.closest('#cb-canvas')) {
    const g = tgt.closest('[data-section]');
    if (g) {
      const si = Number(g.getAttribute('data-section'));
      if (Number.isFinite(si) && si !== selectedSection) { selectedSection = si; renderAll(); }
    }
  }
}

function onHostChange(e) {
  const el = e.target;
  if (!el) return;
  const cfg = ensureCabinetConfig();
  const id = el.id || '';
  const isSecW = !!(el.dataset && el.dataset.secW != null);
  const isModHeight = !!(el.dataset && el.dataset.field === 'height' && el.dataset.mid);
  if (!isSecW) secWidthError = null;
  if (!isModHeight) modHeightErrors = {};
  if (id === 'cb-type') { changeType(el.value); return; }
  if (id === 'cb-preset') { const kind = el.value; if (kind) applyCabinetPreset(kind); return; }
  if (id === 'cb-width') { cfg.width = clampNum(el.value, cfg.width, 300, 6000); fitCabinetSections(cfg); renderAll(); return; }
  if (id === 'cb-height') { cfg.height = clampNum(el.value, cfg.height, 300, 4500); renderAll(); return; }
  if (id === 'cb-depth') { cfg.depth = clampNum(el.value, cfg.depth, 180, 1200); renderAll(); return; }
  if (id === 'cb-thickness') { cfg.thickness = clampNum(el.value, cfg.thickness, 12, 25); fitCabinetSections(cfg); renderAll(); return; }
  if (id === 'cb-plinth-on') { cfg.plinth.enabled = !!el.checked; renderAll(); return; }
  if (id === 'cb-plinth-type') { cfg.plinth.type = el.value === 'legs' ? 'legs' : 'board'; renderAll(); return; }
  if (id === 'cb-plinth-h') { cfg.plinth.height = clampNum(el.value, cfg.plinth.height, 20, 300); renderAll(); return; }
  if (id === 'cb-mat-body') { cfg.materialId = el.value; renderAll(); return; }
  if (id === 'cb-mat-front') { cfg.doorMaterialId = el.value; renderAll(); return; }
  if (id === 'cb-back-type') { cfg.back.type = el.value === 'board' ? 'board' : 'mdf'; renderAll(); return; }
  if (id === 'cb-drawer-mount') { cfg.drawerMount = el.value === 'inset' ? 'inset' : 'external'; renderAll(); return; }
  if (id === 'cb-slide-leaves') { cfg.sliding.leaves = clampNum(el.value, cfg.sliding.leaves, 2, 4); renderAll(); return; }
  if (id === 'cb-slide-system') { cfg.sliding.system = el.value; renderAll(); return; }
  if (id === 'cb-slide-mirror') { cfg.sliding.mirrorLeaf = clampNum(el.value, 0, 0, 4); renderAll(); return; }
  if (id === 'cb-wall') { cfg.wall = el.value; renderAll(); return; }
  if (id === 'cb-offset') { cfg.offset = clampNum(el.value, cfg.offset, 0, 20000); renderAll(); return; }
  if (id === 'cb-mount-y') { cfg.mountY = clampNum(el.value, cfg.mountY, 0, 4000); renderAll(); return; }
  if (id === 'cb-door-count') {
    const si = Math.max(0, Math.min(cfg.sections.length - 1, selectedSection));
    cfg.doors.perSection[si].count = clampNum(el.value, 0, 0, 2);
    renderAll(); return;
  }
  if (id === 'cb-door-rows') {
    const si = Math.max(0, Math.min(cfg.sections.length - 1, selectedSection));
    cfg.doors.perSection[si].rows = Number(el.value) === 2 ? 2 : 1;
    renderAll(); return;
  }
  if (id === 'cb-door-hinge') {
    const si = Math.max(0, Math.min(cfg.sections.length - 1, selectedSection));
    cfg.doors.perSection[si].openDir = el.value === 'right' ? 'right' : 'left';
    renderAll(); return;
  }
  if (id === 'cb-door-split') {
    const si = Math.max(0, Math.min(cfg.sections.length - 1, selectedSection));
    cfg.doors.perSection[si].splitH = Math.max(0, Math.min(cfg.height, Math.round(Number(el.value) || 0)));
    renderAll(); return;
  }
  // szerokość pionu (S464: wpis poza zakresem zostaje w polu + inline błąd, bez cichego nadpisywania)
  if (el.dataset && el.dataset.secW != null) {
    const si = Number(el.dataset.secW);
    const sec = cfg.sections[si];
    const typed = String(el.value == null ? '' : el.value).trim();
    if (sec) {
      const check = validateSectionWidth(cfg, si, typed);
      if (check.ok) {
        secWidthError = null;
        sec.width = check.width;
        fitCabinetSections(cfg);
      } else {
        secWidthError = { si, typed, check };
      }
    }
    renderAll(); return;
  }
  // pola modułu
  if (el.dataset && el.dataset.field && el.dataset.mid) {
    const sec = currentSection();
    const mod = sec ? sec.modules.find((m) => m.id === el.dataset.mid) : null;
    if (!mod) return;
    const f = el.dataset.field;
    if (f === 'height') {
      // S484: walidacja inline (min/max) — błędny wpis zostaje w polu z aria-invalid, bez cichego clampowania.
      const chk = validateModuleHeight(mod, el.value);
      if (chk.ok) {
        delete modHeightErrors[mod.id];
        mod.height = chk.height;
      } else {
        modHeightErrors[mod.id] = { si: selectedSection, mid: mod.id, typed: String(el.value == null ? '' : el.value).trim(), check: chk };
      }
    } else if (f === 'count') {
      const maxC = mod.type === 'drawer' ? 8 : 2;
      mod.count = Math.max(1, Math.min(maxC, Math.round(Number(el.value) || 1)));
    }
    else if (f === 'half') {
      mod.half = el.value === 'depth' ? 'depth' : 'width';
      mod.side = mod.half === 'depth' ? 'front' : 'left';
    } else if (f === 'side') {
      mod.side = el.value;
    }
    renderAll(); return;
  }
}

function clearMarks(list) { if (list) list.querySelectorAll('.drop-before,.drop-after').forEach((x) => { x.classList.remove('drop-before', 'drop-after'); }); }

function onDragStart(e) {
  const row = e.target && e.target.closest ? e.target.closest('.cb-mod-row') : null;
  if (!row) return;
  if (e.target.closest && e.target.closest('input,button,select')) { e.preventDefault(); return; }
  dragId = row.dataset.mid;
  dropTarget = null;
  row.classList.add('dragging');
  try { if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); } } catch (er) {}
}
function onDragOver(e) {
  if (!dragId) return;
  const list = e.target && e.target.closest ? e.target.closest('.cb-mod-list') : null;
  if (!list) return;
  e.preventDefault();
  const row = e.target.closest('.cb-mod-row');
  if (!row || row.dataset.mid === dragId) { dropTarget = null; clearMarks(list); return; }
  const rect = row.getBoundingClientRect();
  const after = e.clientY > rect.top + rect.height / 2;
  dropTarget = { mid: row.dataset.mid, after };
  clearMarks(list);
  row.classList.add(after ? 'drop-after' : 'drop-before');
}
function onDrop(e) {
  if (!dragId) return;
  e.preventDefault();
  const d = dragId, dt = dropTarget;
  dragId = null; dropTarget = null;
  const list = e.target && e.target.closest ? e.target.closest('.cb-mod-list') : null;
  clearMarks(list);
  if (dt) { try { reorderCabinetModule(d, dt.mid, dt.after); } catch (er) { console.error(er); } }
}
function onDragEnd() {
  dragId = null; dropTarget = null;
  const host = $('overlay-cabinet') && $('overlay-cabinet').querySelector('#cabinet-editor');
  if (host) { host.querySelectorAll('.dragging').forEach((x) => { x.classList.remove('dragging'); }); clearMarks(host); }
}

export function openCabinet() {
  const ov = $('overlay-cabinet');
  editingGroupId = null;
  zoomLevel = 1; zoomScroll = null;
  secWidthError = null;
  modHeightErrors = {};
  ensureCabinetConfig();
  renderAll();
  if (ov) ov.classList.remove('hidden');
}
export function closeCabinet() {
  const ov = $('overlay-cabinet');
  if (ov) ov.classList.add('hidden');
  editingGroupId = null;
}

export function initCabinet() {
  if (bound) return;
  bound = true;
  const ov = $('overlay-cabinet');
  if (!ov) return;
  if (!ov.querySelector('#cabinet-editor')) {
    const d = document.createElement('div');
    d.id = 'cabinet-editor';
    d.className = 'kitchen-editor';
    ov.appendChild(d);
  }
  const host = ov.querySelector('#cabinet-editor');
  host.addEventListener('click', onHostClick);
  host.addEventListener('change', onHostChange);
  host.addEventListener('dragstart', onDragStart);
  host.addEventListener('dragover', onDragOver);
  host.addEventListener('drop', onDrop);
  host.addEventListener('dragend', onDragEnd);
  host.addEventListener('wheel', onHostWheel, { passive: false });
  ov.addEventListener('click', (e) => { if (e.target === ov) closeCabinet(); });
  const b = $('btn-cabinet');
  if (b) b.addEventListener('click', (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const tp = $('overlay-templates'); if (tp) tp.classList.add('hidden');
    openCabinet();
  });
}
