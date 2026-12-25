// S195: wersjonowanie projektu, zatwierdzanie wersji i link read-only.
// Moduł czysty (bez DOM/three.js): stabilny hash, metadane wersji, kompaktowy
// transfer projektu w URL hash (JSON -> deflate-raw -> base64url).
import { t } from './i18n.js';

export const MAX_LINK_LENGTH = 8000;
export const READONLY_PARAM = 'project';
export const READONLY_HASH_PREFIX = 'p=';

function nowIso(opts) {
  return (opts && opts.now) || new Date().toISOString();
}

// Stabilny zapis JSON (sortowane klucze) — ten sam projekt daje ten sam hash.
export function stableStringify(v) {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
  const keys = Object.keys(v).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
}

// Szybki 64-bitowy hash (cyrb53) jako 16 znaków hex — do wykrywania zmian i integralności.
export function projectHash(data) {
  const s = typeof data === 'string' ? data : stableStringify(data);
  let h1 = 0xdeadbeef ^ 0, h2 = 0x41c6ce57 ^ 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0'));
}

// Hash samej treści projektu (bez metadanych wersjonowania i id serwera).
export function contentHash(data) {
  if (!data || typeof data !== 'object') return projectHash(data);
  const copy = {};
  Object.keys(data).forEach((k) => {
    if (k === 'versioning' || k === '_serverId') return;
    copy[k] = data[k];
  });
  return projectHash(copy);
}

export function emptyMeta() {
  return {
    version: 1,
    status: 'draft',
    author: '',
    createdAt: '',
    updatedAt: '',
    approvedAt: null,
    approvedBy: null,
    hash: '',
    history: []
  };
}

export function normalizeMeta(meta) {
  const m = (meta && typeof meta === 'object') ? meta : {};
  const out = emptyMeta();
  out.version = Math.max(1, parseInt(m.version, 10) || 1);
  out.status = m.status === 'approved' ? 'approved' : 'draft';
  out.author = typeof m.author === 'string' ? m.author : '';
  out.createdAt = typeof m.createdAt === 'string' ? m.createdAt : '';
  out.updatedAt = typeof m.updatedAt === 'string' ? m.updatedAt : '';
  out.approvedAt = typeof m.approvedAt === 'string' ? m.approvedAt : null;
  out.approvedBy = typeof m.approvedBy === 'string' ? m.approvedBy : null;
  out.hash = typeof m.hash === 'string' ? m.hash : '';
  out.history = Array.isArray(m.history) ? m.history.filter((h) => h && typeof h === 'object').slice(-20) : [];
  return out;
}

export function ensureMeta(data, opts) {
  if (!data || typeof data !== 'object') return emptyMeta();
  const had = data.versioning && typeof data.versioning === 'object';
  data.versioning = normalizeMeta(data.versioning);
  if (!had) {
    const ts = nowIso(opts);
    data.versioning.createdAt = ts;
    data.versioning.updatedAt = ts;
    if (!data.versioning.author) data.versioning.author = '';
  }
  return data.versioning;
}

// Zatwierdzenie wersji: zapisuje snapshot (wersja + czas + hash + autor) w projekcie.
export function approveVersion(data, opts) {
  const o = opts || {};
  const meta = ensureMeta(data, o);
  const hash = contentHash(data);
  const ts = nowIso(o);
  // Ponowne zatwierdzenie bez zmian nie dubluje wpisu w historii.
  if (meta.status === 'approved' && meta.hash === hash) {
    return { changed: false, meta, hash, version: meta.version };
  }
  const author = o.author != null ? String(o.author) : (meta.author || '');
  meta.version = Math.max(1, parseInt(meta.version, 10) || 1);
  meta.status = 'approved';
  meta.hash = hash;
  meta.approvedAt = ts;
  meta.approvedBy = author;
  meta.author = author || meta.author;
  meta.updatedAt = ts;
  const entry = { version: meta.version, at: ts, hash, author, note: o.note ? String(o.note) : '' };
  meta.history.push(entry);
  if (meta.history.length > 20) meta.history = meta.history.slice(-20);
  return { changed: true, meta, hash, version: meta.version };
}

// Sygnał edycji: po zatwierdzeniu podbija numer wersji i wraca do statusu szkicu.
export function noteEdit(data, opts) {
  const o = opts || {};
  const meta = ensureMeta(data, o);
  const ts = nowIso(o);
  if (meta.status === 'approved') {
    const prev = meta.version;
    meta.version = prev + 1;
    meta.status = 'draft';
    meta.hash = '';
    meta.approvedAt = null;
    meta.approvedBy = null;
    meta.updatedAt = ts;
    return { changed: true, bumped: true, from: prev, to: meta.version, meta };
  }
  meta.updatedAt = ts;
  return { changed: false, bumped: false, meta };
}

export function verifyVersion(data) {
  const meta = data && data.versioning ? normalizeMeta(data.versioning) : emptyMeta();
  if (meta.status !== 'approved' || !meta.hash) return null;
  return contentHash(data) === meta.hash;
}

export function versionStatusLabel(meta) {
  const m = normalizeMeta(meta);
  return t(m.status === 'approved' ? 'ver.statusApproved' : 'ver.statusDraft');
}

export function versionLabel(meta) {
  const m = normalizeMeta(meta);
  return 'v' + m.version + ' · ' + versionStatusLabel(m);
}

// ---------- kompaktowy transfer projektu w URL (bez backendu) ----------
function bytesToB64url(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function b64urlToBytes(s) {
  let t = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  while (t.length % 4) t += '=';
  const bin = atob(t);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deflateRaw(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch (e) {
    return null;
  }
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('deflate unsupported');
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

// Zwraca 'z<base64url>' (deflate) albo 'r<base64url>' (bez kompresji).
export async function encodeProjectPayload(data) {
  const json = JSON.stringify(data);
  const raw = new TextEncoder().encode(json);
  const def = await deflateRaw(raw);
  if (def && def.length < raw.length) return 'z' + bytesToB64url(def);
  return 'r' + bytesToB64url(raw);
}

export async function decodeProjectPayload(payload) {
  const p = String(payload || '');
  if (!p) throw new Error('empty payload');
  const mode = p[0];
  const body = p.slice(1);
  if (mode !== 'z' && mode !== 'r') throw new Error('bad payload prefix');
  const bytes = b64urlToBytes(body);
  const raw = mode === 'z' ? await inflateRaw(bytes) : bytes;
  const json = new TextDecoder().decode(raw);
  const data = JSON.parse(json);
  if (!data || typeof data !== 'object') throw new Error('bad project');
  return data;
}

export function projectSlug(name) {
  const s = String(name || 'projekt').toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (c) => ({ 'ą': 'a', 'ć': 'c', 'ę': 'e', 'ł': 'l', 'ń': 'n', 'ó': 'o', 'ś': 's', 'ź': 'z', 'ż': 'z' })[c] || c)
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || 'projekt';
}

// Buduje pełny URL podglądu: <base>?project=<slug>#p=<payload>. Stan jest wyłącznie w #.
export async function buildReadOnlyUrl(baseUrl, data, opts) {
  const o = opts || {};
  const payload = await encodeProjectPayload(data);
  const slug = o.slug || projectSlug((data && data.name) || 'projekt');
  const base = String(baseUrl || '').split('#')[0].split('?')[0];
  const url = base + '?' + READONLY_PARAM + '=' + encodeURIComponent(slug) + '#' + READONLY_HASH_PREFIX + payload;
  const max = Number(o.maxLength) || MAX_LINK_LENGTH;
  if (url.length > max) {
    return { ok: false, reason: 'too-long', url, length: url.length, max, payloadLength: payload.length };
  }
  return { ok: true, url, length: url.length, max, payloadLength: payload.length, slug };
}

// Odczyt parametrów location: ?project=<slug>#p=<payload>.
export function parseReadOnlyLocation(search, hash) {
  const s = String(search || '');
  const params = new URLSearchParams(s);
  if (!params.has(READONLY_PARAM)) return null;
  const project = params.get(READONLY_PARAM) || '';
  const h = String(hash || '');
  let payload = '';
  if (h.startsWith('#p=')) payload = h.slice(3);
  else {
    const i = h.indexOf('p=');
    if (i >= 2) payload = h.slice(i + 2);
  }
  // payload może zawierać tylko base64url + prefiks
  payload = payload.replace(/[^A-Za-z0-9_-]/g, '');
  return { project, payload, hasPayload: !!payload };
}

export async function decodeReadOnlyLocation(search, hash) {
  const parsed = parseReadOnlyLocation(search, hash);
  if (!parsed || !parsed.payload) return null;
  const data = await decodeProjectPayload(parsed.payload);
  return { project: parsed.project, data };
}

export function isReadOnlyLocation(search, hash) {
  const p = parseReadOnlyLocation(search, hash);
  return !!(p && p.payload);
}
