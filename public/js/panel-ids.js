// S469: wspólne ID pozycji (BOM / etykiety / DXF / paczka produkcyjna) — jeden format Nr i Kod.
import { asciiFold } from './format.js';

export function panelNrPadded(nr) {
  return String(nr || '').replace(/^P(\d+)$/i, (m, d) => 'P' + String(d).padStart(2, '0'));
}

export function sanitizeBarcodeText(text) {
  const folded = asciiFold(String(text == null ? '' : text));
  let out = '';
  for (const ch of folded) {
    const c = ch.charCodeAt(0);
    out += (c >= 32 && c <= 126) ? ch : '?';
  }
  return out;
}

// Kod pozycji: PROJEKT-P1-600x720x18 (ASCII, zgodny z kodem kreskowym etykiety i DXF).
export function panelCode(row, opts) {
  const o = opts || {};
  const base = asciiFold(o.projectCode || o.project || 'STOLARZ').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 12).replace(/-+$/g, '');
  const proj = base || 'STOLARZ';
  const nr = sanitizeBarcodeText(row && row.nr ? row.nr : 'P0').toUpperCase().replace(/[^A-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'P0';
  const w = Math.round(Number(row && row.w) || 0);
  const h = Math.round(Number(row && row.h) || 0);
  const th = Math.round(Number(row && row.t) || 0);
  return [proj, nr, w + 'x' + h + 'x' + th].join('-');
}
