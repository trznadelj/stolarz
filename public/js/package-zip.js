// S195: mały generator ZIP (bez zależności) + konwerter SVG -> PDF (wektorowy).
// ZIP: nagłówki local/central/EOCD, CRC32, opcjonalny deflate przez CompressionStream('deflate-raw').
// PDF: obsługuje podzbiór SVG używany przez rysunki płyt (rect/line/circle/polygon/polyline/text).
import { asciiFold, escXml } from './format.js';

// ---------- CRC32 ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function toBytes(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return new TextEncoder().encode(String(data == null ? '' : data));
}

function concatBytes(parts) {
  let total = 0;
  parts.forEach((p) => { total += p.length; });
  const out = new Uint8Array(total);
  let o = 0;
  parts.forEach((p) => { out.set(p, o); o += p.length; });
  return out;
}

function dosDateTime(date) {
  const d = date instanceof Date ? date : new Date();
  const year = Math.max(1980, d.getFullYear());
  const time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31);
  const day = (((year - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
  return { time, date: day };
}

function headerLocal(nameBytes, method, crc, compLen, rawLen, dt) {
  const b = new Uint8Array(30 + nameBytes.length);
  const v = new DataView(b.buffer);
  v.setUint32(0, 0x04034b50, true);
  v.setUint16(4, 20, true);
  v.setUint16(6, 0x0800, true); // UTF-8 nazwy
  v.setUint16(8, method, true);
  v.setUint16(10, dt.time, true);
  v.setUint16(12, dt.date, true);
  v.setUint32(14, crc >>> 0, true);
  v.setUint32(18, compLen, true);
  v.setUint32(22, rawLen, true);
  v.setUint16(26, nameBytes.length, true);
  v.setUint16(28, 0, true);
  b.set(nameBytes, 30);
  return b;
}

function headerCentral(nameBytes, method, crc, compLen, rawLen, dt, offset) {
  const b = new Uint8Array(46 + nameBytes.length);
  const v = new DataView(b.buffer);
  v.setUint32(0, 0x02014b50, true);
  v.setUint16(4, 20, true);
  v.setUint16(6, 20, true);
  v.setUint16(8, 0x0800, true);
  v.setUint16(10, method, true);
  v.setUint16(12, dt.time, true);
  v.setUint16(14, dt.date, true);
  v.setUint32(16, crc >>> 0, true);
  v.setUint32(20, compLen, true);
  v.setUint32(24, rawLen, true);
  v.setUint16(28, nameBytes.length, true);
  v.setUint16(30, 0, true);
  v.setUint16(32, 0, true);
  v.setUint16(34, 0, true);
  v.setUint16(36, 0, true);
  v.setUint32(38, 0, true);
  v.setUint32(42, offset, true);
  b.set(nameBytes, 46);
  return b;
}

async function deflateBytes(bytes) {
  if (typeof CompressionStream === 'undefined' || typeof Blob === 'undefined' || typeof Response === 'undefined') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch (e) {
    return null;
  }
}

// Buduje archiwum ZIP. files: [{ name, data }], data: string | Uint8Array.
export async function zipFiles(files, opts) {
  const o = opts || {};
  const dt = dosDateTime(o.date);
  const list = (files || []).filter((f) => f && f.name != null);
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const f of list) {
    const nameBytes = new TextEncoder().encode(String(f.name).replace(/\\/g, '/'));
    const raw = toBytes(f.data);
    const crc = crc32(raw);
    let method = 0;
    let comp = raw;
    if (o.deflate !== false) {
      const def = await deflateBytes(raw);
      if (def && def.length < raw.length) { method = 8; comp = def; }
    }
    const lh = headerLocal(nameBytes, method, crc, comp.length, raw.length, dt);
    localParts.push(lh, comp);
    const ch = headerCentral(nameBytes, method, crc, comp.length, raw.length, dt, offset);
    centralParts.push(ch);
    offset += lh.length + comp.length;
  }
  const central = concatBytes(centralParts);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, list.length, true);
  ev.setUint16(10, list.length, true);
  ev.setUint32(12, central.length, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);
  return concatBytes(localParts.concat([central, eocd]));
}

// Synchroniczny wariant store (bez kompresji) — do testów / środowisk bez CompressionStream.
export function zipStore(files, opts) {
  const o = Object.assign({}, opts || {}, { deflate: false });
  const dt = dosDateTime(o.date);
  const list = (files || []).filter((f) => f && f.name != null);
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const f of list) {
    const nameBytes = new TextEncoder().encode(String(f.name));
    const raw = toBytes(f.data);
    const crc = crc32(raw);
    const lh = headerLocal(nameBytes, 0, crc, raw.length, raw.length, dt);
    localParts.push(lh, raw);
    centralParts.push(headerCentral(nameBytes, 0, crc, raw.length, raw.length, dt, offset));
    offset += lh.length + raw.length;
  }
  const central = concatBytes(centralParts);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, list.length, true);
  ev.setUint16(10, list.length, true);
  ev.setUint32(12, central.length, true);
  ev.setUint32(16, offset, true);
  return concatBytes(localParts.concat([central, eocd]));
}

// ---------- SVG -> PDF ----------
function pnum(n) {
  const v = Number(n) || 0;
  return String(Math.round(v * 100) / 100);
}

function decodeXml(s) {
  return String(s == null ? '' : s)
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

function escPdfText(s) {
  let t = asciiFold(String(s == null ? '' : s));
  t = t.replace(/·/g, '-').replace(/×/g, 'x').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/°/g, ' deg ');
  t = t.replace(/[^\x20-\x7E]/g, '?');
  return t.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/[\r\n]+/g, ' ');
}

function parseAttrs(src) {
  const out = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = re.exec(src || ''))) out[m[1]] = m[2];
  return out;
}

function parseColor(v) {
  if (v == null) return [0, 0, 0];
  const s = String(v).trim().toLowerCase();
  if (s === 'none' || s === 'transparent') return null;
  if (s.startsWith('url(')) return [0.96, 0.96, 0.96];
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.length === 6) return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
    return [0, 0, 0];
  }
  const rgb = s.match(/^rgba?\(([^)]+)\)/);
  if (rgb) {
    const p = rgb[1].split(',').map((x) => parseFloat(x));
    return [Math.min(1, Math.max(0, (p[0] || 0) / 255)), Math.min(1, Math.max(0, (p[1] || 0) / 255)), Math.min(1, Math.max(0, (p[2] || 0) / 255))];
  }
  const named = { white: [1, 1, 1], black: [0, 0, 0], red: [1, 0, 0], gray: [0.5, 0.5, 0.5], grey: [0.5, 0.5, 0.5] };
  return named[s] || [0, 0, 0];
}

function blendWhite(rgb, opacity) {
  const a = Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 1;
  return [rgb[0] * a + (1 - a), rgb[1] * a + (1 - a), rgb[2] * a + (1 - a)];
}

function colorOps(rgb, stroke) {
  if (!rgb) return '';
  return pnum(rgb[0]) + ' ' + pnum(rgb[1]) + ' ' + pnum(rgb[2]) + (stroke ? ' RG\n' : ' rg\n');
}

function parsePoints(s) {
  const nums = String(s || '').trim().split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n));
  const pts = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
  return pts;
}

function parseViewBox(attrs) {
  const vb = attrs.viewBox;
  if (vb) {
    const p = vb.trim().split(/[\s,]+/).map(Number);
    if (p.length === 4 && p.every((n) => Number.isFinite(n)) && p[2] > 0 && p[3] > 0) return { x: p[0], y: p[1], w: p[2], h: p[3] };
  }
  const w = parseFloat(attrs.width) || 800;
  const h = parseFloat(attrs.height) || 600;
  return { x: 0, y: 0, w, h };
}

function extractSvgs(svg) {
  const out = [];
  const re = /<svg\b([^>]*)>([\s\S]*?)<\/svg>/g;
  let m;
  while ((m = re.exec(svg || ''))) out.push({ attrs: parseAttrs(m[1]), body: m[2] });
  return out;
}

function fontSizeOf(attrs) { return parseFloat(attrs['font-size']) || 14; }
function boldOf(attrs) {
  const w = String(attrs['font-weight'] || '').toLowerCase();
  return w === 'bold' || w === 'bolder' || parseFloat(w) >= 600;
}
function textWidth(text, fs, bold) {
  return String(text || '').length * fs * (bold ? 0.56 : 0.52);
}

function svgBodyToPdfOps(body, ctx) {
  const ops = [];
  const { sc, ox, oy, pageH } = ctx;
  const X = (x) => ox + (Number(x) || 0) * sc;
  const Y = (y) => pageH - oy - (Number(y) || 0) * sc;

  const re = /<(rect|line|circle|polygon|polyline|text)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/text>)/g;
  let m;
  while ((m = re.exec(body))) {
    const tag = m[1];
    const attrs = parseAttrs(m[2]);
    const inner = m[3] != null ? decodeXml(m[3]) : '';
    const fillRaw = attrs.fill != null ? attrs.fill : (tag === 'line' || tag === 'polyline' ? 'none' : '#000000');
    const strokeRaw = attrs.stroke != null ? attrs.stroke : 'none';
    const fill = parseColor(fillRaw);
    const stroke = parseColor(strokeRaw);
    const baseOpacity = attrs.opacity != null ? parseFloat(attrs.opacity) : 1;
    const fillOpacity = (attrs['fill-opacity'] != null ? parseFloat(attrs['fill-opacity']) : 1) * baseOpacity;
    const strokeOpacity = (attrs['stroke-opacity'] != null ? parseFloat(attrs['stroke-opacity']) : 1) * baseOpacity;
    const sw = (parseFloat(attrs['stroke-width']) || 1) * sc;
    const dashRaw = attrs['stroke-dasharray'];
    let dash = '';
    if (dashRaw && dashRaw !== 'none') {
      const d = String(dashRaw).split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n) && n >= 0).map((n) => n * sc);
      if (d.length) dash = '[' + d.map(pnum).join(' ') + '] 0 d\n';
    }
    const push = (cmds) => { ops.push('q\n' + cmds + 'Q\n'); };

    if (tag === 'rect') {
      const x = X(attrs.x), y = Y((Number(attrs.y) || 0) + (Number(attrs.height) || 0));
      const w = (Number(attrs.width) || 0) * sc;
      const h = (Number(attrs.height) || 0) * sc;
      if (w <= 0 || h <= 0) continue;
      let s = '';
      if (fill) s += colorOps(blendWhite(fill, fillOpacity), false) + pnum(x) + ' ' + pnum(y) + ' ' + pnum(w) + ' ' + pnum(h) + ' re f\n';
      if (stroke) s += dash + colorOps(blendWhite(stroke, strokeOpacity), true) + pnum(sw) + ' w\n' + pnum(x) + ' ' + pnum(y) + ' ' + pnum(w) + ' ' + pnum(h) + ' re S\n';
      if (s) push(s);
    } else if (tag === 'line') {
      if (!stroke) continue;
      const s = dash + colorOps(blendWhite(stroke, strokeOpacity), true) + pnum(sw) + ' w\n' + pnum(X(attrs.x1)) + ' ' + pnum(Y(attrs.y1)) + ' m ' + pnum(X(attrs.x2)) + ' ' + pnum(Y(attrs.y2)) + ' l S\n';
      push(s);
    } else if (tag === 'circle') {
      const cx = X(attrs.cx), cy = Y(attrs.cy);
      const r = (Number(attrs.r) || 0) * sc;
      if (r <= 0) continue;
      const k = 0.5522847498 * r;
      const path = pnum(cx + r) + ' ' + pnum(cy) + ' m ' +
        pnum(cx + r) + ' ' + pnum(cy + k) + ' ' + pnum(cx + k) + ' ' + pnum(cy + r) + ' ' + pnum(cx) + ' ' + pnum(cy + r) + ' c ' +
        pnum(cx - k) + ' ' + pnum(cy + r) + ' ' + pnum(cx - r) + ' ' + pnum(cy + k) + ' ' + pnum(cx - r) + ' ' + pnum(cy) + ' c ' +
        pnum(cx - r) + ' ' + pnum(cy - k) + ' ' + pnum(cx - k) + ' ' + pnum(cy - r) + ' ' + pnum(cx) + ' ' + pnum(cy - r) + ' c ' +
        pnum(cx + k) + ' ' + pnum(cy - r) + ' ' + pnum(cx + r) + ' ' + pnum(cy - k) + ' ' + pnum(cx + r) + ' ' + pnum(cy) + ' c\n';
      let s = '';
      if (fill) s += colorOps(blendWhite(fill, fillOpacity), false) + path + 'f\n';
      if (stroke) s += dash + colorOps(blendWhite(stroke, strokeOpacity), true) + pnum(sw) + ' w\n' + path + 'S\n';
      if (s) push(s);
    } else if (tag === 'polygon' || tag === 'polyline') {
      const pts = parsePoints(attrs.points);
      if (pts.length < 2) continue;
      let path = pnum(X(pts[0][0])) + ' ' + pnum(Y(pts[0][1])) + ' m ';
      for (let i = 1; i < pts.length; i++) path += pnum(X(pts[i][0])) + ' ' + pnum(Y(pts[i][1])) + ' l ';
      if (tag === 'polygon') path += 'h\n';
      let s = '';
      if (tag === 'polygon' && fill) s += colorOps(blendWhite(fill, fillOpacity), false) + path + 'f\n';
      if (stroke) s += dash + colorOps(blendWhite(stroke, strokeOpacity), true) + pnum(sw) + ' w\n' + path + 'S\n';
      if (s) push(s);
    } else if (tag === 'text') {
      const text = inner.trim();
      if (!text) continue;
      const fs = fontSizeOf(attrs) * sc;
      const bold = boldOf(attrs);
      const font = bold ? '/F2' : '/F1';
      const fillC = fill || [0, 0, 0];
      const w = textWidth(text, fs, bold);
      const anchor = attrs['text-anchor'] || 'start';
      let shift = 0;
      if (anchor === 'middle') shift = -w / 2;
      else if (anchor === 'end') shift = -w;
      const tx = X(attrs.x), ty = Y(attrs.y);
      const rotM = /rotate\(\s*(-?[\d.]+)/.exec(attrs.transform || '');
      const deg = rotM ? parseFloat(rotM[1]) : 0;
      const txt = escPdfText(text);
      let s = colorOps(blendWhite(fillC, fillOpacity), false);
      if (Math.abs(deg + 90) < 0.5) {
        // rotate(-90): lokalna os X biegnie w górę strony (PDF +Y)
        s += 'BT ' + font + ' ' + pnum(fs) + ' Tf 0 1 -1 0 ' + pnum(tx) + ' ' + pnum(ty + shift) + ' Tm (' + txt + ') Tj ET\n';
      } else {
        s += 'BT ' + font + ' ' + pnum(fs) + ' Tf 1 0 0 1 ' + pnum(tx + shift) + ' ' + pnum(ty) + ' Tm (' + txt + ') Tj ET\n';
      }
      push(s);
    }
  }
  return ops.join('');
}

function buildPageContent(svgPage, opts) {
  const vb = parseViewBox(svgPage.attrs);
  const A4W = 595.28, A4H = 841.89;
  const landscape = opts && opts.orientation ? opts.orientation === 'landscape' : vb.w >= vb.h;
  const pageW = landscape ? A4H : A4W;
  const pageH = landscape ? A4W : A4H;
  const margin = opts && opts.margin != null ? Number(opts.margin) : 18;
  const sc = Math.min((pageW - margin * 2) / vb.w, (pageH - margin * 2) / vb.h);
  const drawW = vb.w * sc, drawH = vb.h * sc;
  const ox = margin + (pageW - margin * 2 - drawW) / 2 - vb.x * sc;
  const oy = margin + (pageH - margin * 2 - drawH) / 2 - vb.y * sc;
  const ctx = { sc, ox, oy, pageH };
  const ops = svgBodyToPdfOps(svgPage.body, ctx);
  const content = 'q\n' + ops + 'Q\n';
  return { pageW, pageH, content };
}

// Konwertuje SVG (jeden lub kilka <svg> — np. lico + rewers) na wielostronicowy PDF.
export function svgToPdf(svg, opts) {
  const o = opts || {};
  let pages = extractSvgs(svg);
  if (!pages.length) {
    const text = escPdfText(o.title || 'Rysunek');
    const pageW = 595.28, pageH = 841.89;
    pages = [{ attrs: { viewBox: '0 0 ' + pageW + ' ' + pageH }, body: '<text x="24" y="40" font-size="14">' + escXml(text) + '</text>' }];
  }
  const built = pages.map((p) => buildPageContent(p, o));
  const n = built.length;
  const objs = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  const kids = [];
  for (let i = 0; i < n; i++) kids.push((5 + i * 2) + ' 0 R');
  objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>';
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  built.forEach((pg, i) => {
    const pageObj = 5 + i * 2;
    const contentObj = 6 + i * 2;
    objs[pageObj] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pnum(pg.pageW) + ' ' + pnum(pg.pageH) + '] ' +
      '/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + contentObj + ' 0 R >>';
    const contentBytes = pg.content.length;
    objs[contentObj] = '<< /Length ' + contentBytes + ' >>\nstream\n' + pg.content + 'endstream';
  });
  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = out.length;
    out += i + ' 0 obj\n' + objs[i] + '\nendobj\n';
  }
  const xref = out.length;
  out += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n';
  for (let i = 1; i < objs.length; i++) out += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  out += 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return new TextEncoder().encode(out);
}

// Prosty czytnik centralnego katalogu ZIP (do testów i podglądu listy plików).
export function listZipEntries(bytes) {
  const b = toBytes(bytes);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= 0; i--) {
    if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const count = v.getUint16(eocd + 10, true);
  const cdSize = v.getUint32(eocd + 12, true);
  const cdOffset = v.getUint32(eocd + 16, true);
  const entries = [];
  let p = cdOffset;
  const dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true);
    const comp = v.getUint32(p + 20, true);
    const raw = v.getUint32(p + 24, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const localOff = v.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen));
    entries.push({ name, method, compSize: comp, size: raw, localOffset: localOff });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return { count, cdSize, cdOffset, entries };
}
