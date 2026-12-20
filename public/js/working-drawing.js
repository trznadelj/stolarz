// Rysunek wykonawczy: tabliczka rysunkowa wg PN-EN ISO 7200, formaty arkuszy (A4/A3/A2),
// podziałki (1:1/1:5/1:10) i wymiarowanie wg PN-EN ISO 128/129. Generuje SVG (czysty tekst).
//
// PN-EN ISO 7200 — tabliczka: nazwa, numer rysunku, skala, data, materiał, rewizja.
// Wymiary arkuszy ISO 216 (A4 210×297, A3 297×420, A2 420×594) — w milimetrach.
import { escXml } from './format.js';
import { t } from './i18n.js';

export const SHEET_FORMATS = {
  A4: { w: 210, h: 297 },
  A3: { w: 297, h: 420 },
  A2: { w: 420, h: 594 }
};

// Dopuszczalne podziałki pomniejszające (dla rysunków meblowych).
export const SCALES = [1, 2, 5, 10]; // 1:1, 1:2, 1:5, 1:10

// Domyślny margines (ramka rysunkowa) wg ISO 5457 — 5 mm (A3/A4), 10 mm (A2), lewa krawędź 20 mm.
export function frameMargins(format) {
  if (format === 'A2') return { top: 10, right: 10, bottom: 10, left: 20 };
  return { top: 5, right: 5, bottom: 5, left: 20 };
}

// Wybiera największą podziałkę z listy SCALES, przy której rysunek mieści się w polu.
// availableW/H — dostępne pole w mm arkusza; objW/H — rozmiar obiektu w mm.
export function pickScale(objW, objH, availableW, availableH) {
  let best = null;
  for (const s of SCALES) {
    const f = 1 / s;
    if (objW * f <= availableW && objH * f <= availableH) { best = s; break; }
  }
  // jeśli 1:10 nie wystarcza — zaokrąglij do dziesiątek w górę
  if (best == null) {
    const need = Math.max(objW / availableW, objH / availableH);
    best = Math.ceil(need / 5) * 5;
  }
  return best;
}

// Ustawia rysunek poziomo/pionowo dla danego formatu i orientacji.
export function sheetOrientation(format, objW, objH, scale) {
  const f = 1 / scale;
  const dw = objW * f, dh = objH * f;
  const m = frameMargins(format);
  const inner = SHEET_FORMATS[format];
  const avail = { w: inner.w - m.left - m.right, h: inner.h - m.top - m.bottom };
  // orientacja dopasowana do proporcji obiektu (landscape/portrait)
  if (avail.w >= avail.h) return { landscape: true, w: inner.w, h: inner.h };
  if (dw > dh) return { landscape: true, w: inner.h, h: inner.w };
  return { landscape: false, w: inner.w, h: inner.h };
}

// ---------- wymiarowanie (PN-EN ISO 128/129) ----------
// Linia wymiarowa pozioma/pionowa z grotami strzałek i tekstem wartości. Zwraca elementy SVG.
function svgArrow(x1, y1, x2, y2, size) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const s = size;
  const tip = { x: x2, y: y2 };
  const back = { x: x2 - s * Math.cos(ang), y: y2 - s * Math.sin(ang) };
  const perp = { x: Math.cos(ang + Math.PI / 2) * s * 0.5, y: Math.sin(ang + Math.PI / 2) * s * 0.5 };
  return 'M' + (back.x + perp.x).toFixed(1) + ' ' + (back.y + perp.y).toFixed(1) +
    ' L' + tip.x.toFixed(1) + ' ' + tip.y.toFixed(1) +
    ' L' + (back.x - perp.x).toFixed(1) + ' ' + (back.y - perp.y).toFixed(1);
}

// linia wymiarowa z wartością (mm) między punktami (a,b); axis 'x'|'y', offset od rysunku.
function dimLine(axis, a, b, offset, value, stroke) {
  const s = stroke || '#1c1d20';
  const size = 7;
  let line, text, rot;
  if (axis === 'x') {
    line = 'M' + a.x.toFixed(1) + ' ' + offset.toFixed(1) + ' H' + b.x.toFixed(1);
    text = '<text x="' + ((a.x + b.x) / 2).toFixed(1) + '" y="' + (offset - 2).toFixed(1) + '" text-anchor="middle" font-size="12" fill="' + s + '">' + value + '</text>';
    rot = 0;
  } else {
    line = 'M' + offset.toFixed(1) + ' ' + a.y.toFixed(1) + ' V' + b.y.toFixed(1);
    text = '<text x="' + (offset - 2).toFixed(1) + '" y="' + ((a.y + b.y) / 2).toFixed(1) + '" text-anchor="middle" font-size="12" fill="' + s + '" transform="rotate(-90 ' + (offset - 2).toFixed(1) + ' ' + ((a.y + b.y) / 2).toFixed(1) + ')">' + value + '</text>';
    rot = 0;
  }
  const ext1 = axis === 'x' ? 'M' + a.x.toFixed(1) + ' ' + (a.y).toFixed(1) + ' V' + offset.toFixed(1) : 'M' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + ' H' + offset.toFixed(1);
  const ext2 = axis === 'x' ? 'M' + b.x.toFixed(1) + ' ' + (b.y).toFixed(1) + ' V' + offset.toFixed(1) : 'M' + b.x.toFixed(1) + ' ' + b.y.toFixed(1) + ' H' + offset.toFixed(1);
  const arrows = '<path d="' + svgArrow(a.x, offset, a.x + size, offset, size) + '" fill="none" stroke="' + s + '" stroke-width="1"/>' +
    '<path d="' + svgArrow(b.x, offset, b.x - size, offset, size) + '" fill="none" stroke="' + s + '" stroke-width="1"/>';
  if (axis === 'y') {
    return '<path d="' + line + '" fill="none" stroke="' + s + '" stroke-width="0.6"/>' + text +
      '<path d="' + ext1 + '" fill="none" stroke="' + s + '" stroke-width="0.4"/>' +
      '<path d="' + ext2 + '" fill="none" stroke="' + s + '" stroke-width="0.4"/>' +
      '<path d="' + svgArrow(offset, a.y, offset, a.y + size, size) + '" fill="none" stroke="' + s + '" stroke-width="1"/>' +
      '<path d="' + svgArrow(offset, b.y, offset, b.y - size, size) + '" fill="none" stroke="' + s + '" stroke-width="1"/>';
  }
  return '<path d="' + line + '" fill="none" stroke="' + s + '" stroke-width="0.6"/>' + text +
    '<path d="' + ext1 + '" fill="none" stroke="' + s + '" stroke-width="0.4"/>' +
    '<path d="' + ext2 + '" fill="none" stroke="' + s + '" stroke-width="0.4"/>' + arrows;
}

// ---------- tabliczka rysunkowa PN-EN ISO 7200 ----------
// meta: { name, number, scale, material, revision, date, drawnBy, projection }
export function titleBlock(meta, x, y, w, h) {
  const m = meta || {};
  const cells = [
    [t('wd.tb.name'), m.name || ''],
    [t('wd.tb.number'), m.number || ''],
    [t('wd.tb.scale'), m.scale ? '1:' + m.scale : ''],
    [t('wd.tb.material'), m.material || ''],
    [t('wd.tb.revision'), m.revision || '0'],
    [t('wd.tb.date'), m.date || new Date().toISOString().slice(0, 10)],
    [t('wd.tb.drawnBy'), m.drawnBy || ''],
    [t('wd.tb.projection'), m.projection || 'E (ISO)']
  ];
  const colW = w / 2;
  const rowH = h / 4;
  let s = '';
  cells.forEach((cell, i) => {
    const cx = x + (i % 2) * colW;
    const cy = y + Math.floor(i / 2) * rowH;
    s += '<rect x="' + cx.toFixed(1) + '" y="' + cy.toFixed(1) + '" width="' + colW.toFixed(1) + '" height="' + rowH.toFixed(1) + '" fill="none" stroke="#1c1d20" stroke-width="0.8"/>';
    s += '<text x="' + (cx + 3).toFixed(1) + '" y="' + (cy + rowH * 0.35).toFixed(1) + '" font-size="6" fill="#666" font-family="sans-serif">' + cell[0] + '</text>';
    s += '<text x="' + (cx + 3).toFixed(1) + '" y="' + (cy + rowH * 0.8).toFixed(1) + '" font-size="10" fill="#111" font-family="sans-serif" font-weight="600">' + escXml(cell[1]) + '</text>';
  });
  return s;
}

// ---------- pełny rysunek wykonawczy płyty ----------
// panel: { nr, name, w, h, t, grain, holes }
export function panelWorkingDrawingSVG(panel, opts) {
  const o = opts || {};
  const w = Number(panel.w) || 0, h = Number(panel.h) || 0;
  const format = o.format || 'A3';
  const sheet = SHEET_FORMATS[format] || SHEET_FORMATS.A3;
  const m = frameMargins(format);
  const avail = { w: sheet.w - m.left - m.right, h: sheet.h - m.top - m.bottom };
  // podziałka dobrana do formatu
  const scale = o.scale || pickScale(w, h, avail.w, avail.h);
  const f = 1 / scale;
  // umieść rysunek w polu (z miejscem na wymiary — dodatkowy margines 30 mm)
  const drawW = w * f, drawH = h * f;
  const pad = 30;
  const dw = drawW + pad * 2, dh = drawH + pad * 2 + 28; // 28 mm na tabliczkę
  let sx = m.left + (avail.w - dw) / 2 + pad;
  let sy = m.top + (avail.h - dh) / 2 + pad;

  let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + sheet.w + 'mm" height="' + sheet.h + 'mm" viewBox="0 0 ' + sheet.w + ' ' + sheet.h + '" font-family="sans-serif">';
  svg += '<rect x="0" y="0" width="' + sheet.w + '" height="' + sheet.h + '" fill="#ffffff"/>';
  // ramka rysunkowa
  svg += '<rect x="' + m.left + '" y="' + m.top + '" width="' + (sheet.w - m.left - m.right) + '" height="' + (sheet.h - m.top - m.bottom) + '" fill="none" stroke="#1c1d20" stroke-width="1.2"/>';

  // obrys płyty (w skali)
  const ox = sx, oy = sy;
  const rw = drawW, rh = drawH;
  svg += '<rect x="' + ox.toFixed(1) + '" y="' + oy.toFixed(1) + '" width="' + rw.toFixed(1) + '" height="' + rh.toFixed(1) + '" fill="#f7f7f7" stroke="#1c1d20" stroke-width="1.4"/>';

  // słój (kierunek usłojenia) — grot jak w normie
  if (panel.grain === 0 || panel.grain === 90) {
    const cx = ox + rw / 2, cy = oy + rh / 2;
    if (panel.grain === 0) {
      svg += '<line x1="' + (ox + rw * 0.15).toFixed(1) + '" y1="' + cy.toFixed(1) + '" x2="' + (ox + rw * 0.85).toFixed(1) + '" y2="' + cy.toFixed(1) + '" stroke="#999" stroke-width="0.5"/>';
      svg += '<path d="' + svgArrow(ox + rw * 0.8, cy, ox + rw * 0.85, cy, 6) + '" fill="none" stroke="#999" stroke-width="1"/>';
    } else {
      svg += '<line x1="' + cx.toFixed(1) + '" y1="' + (oy + rh * 0.15).toFixed(1) + '" x2="' + cx.toFixed(1) + '" y2="' + (oy + rh * 0.85).toFixed(1) + '" stroke="#999" stroke-width="0.5"/>';
      svg += '<path d="' + svgArrow(cx, oy + rh * 0.8, cx, oy + rh * 0.85, 6) + '" fill="none" stroke="#999" stroke-width="1"/>';
    }
  }

  // otwory (w skali)
  const holes = Array.isArray(panel.holes) ? panel.holes : [];
  holes.forEach((hole) => {
    if (hole.type === 'groove' || hole.type === 'cutout') return;
    const hx = ox + (Number(hole.x) || 0) * f;
    const hy = oy + rh - (Number(hole.y) || 0) * f; // Y w dół
    const hr = Math.max(0.6, (Number(hole.dia) || 5) / 2 * f);
    svg += '<circle cx="' + hx.toFixed(1) + '" cy="' + hy.toFixed(1) + '" r="' + hr.toFixed(1) + '" fill="none" stroke="#1c1d20" stroke-width="0.8"/>';
  });

  // wymiary (PN-EN ISO 128/129)
  const dimOffY = oy + rh + 14;
  svg += dimLine('x', { x: ox, y: oy }, { x: ox + rw, y: oy }, dimOffY, Math.round(w) + '', '#1c1d20');
  const dimOffX = ox - 14;
  svg += dimLine('y', { x: ox, y: oy + rh }, { x: ox, y: oy }, dimOffX, Math.round(h) + '', '#1c1d20');

  // tabliczka rysunkowa
  const tbW = Math.min(160, sheet.w - m.left - m.right);
  const tbH = 32;
  svg += titleBlock({
    name: panel.name || '',
    number: panel.nr || '',
    scale,
    material: t('wd.tb.board') + ' ' + (panel.t || 18) + ' mm',
    revision: o.revision || '0',
    date: o.date,
    drawnBy: o.drawnBy,
    projection: 'E (ISO)'
  }, sheet.w - m.right - tbW, sheet.h - m.bottom - tbH, tbW, tbH);

  svg += '</svg>';
  return svg;
}
