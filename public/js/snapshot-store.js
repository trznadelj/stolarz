// S630: snapshoty szkicu w localStorage — limit na projekt, pruning z zachowaniem ręcznych,
// kompresja (allowlista pól projektu + dedupe po hash), ostrzeżenie gdy pamięć lokalna blisko limitu.
import { projectHash } from './versioning.js';
import { KNOWN_FIELDS } from './project-schema.js';

export const HIST_KEY = 'stolarz_draft_hist';
export const MAX_SNAPSHOTS = 24;
export const STORAGE_LIMIT_BYTES = 5 * 1024 * 1024; // typowy limit localStorage na origin (UTF-16)
export const STORAGE_WARN_RATIO = 0.8;
export const STORAGE_CRITICAL_RATIO = 0.95;

const KNOWN = new Set((KNOWN_FIELDS || []).filter((k) => k !== '_serverId'));

export function getStorage(st) {
  if (st) return st;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
}

// Kompresja: tylko pola znane schematowi projektu (bez _serverId), historia wersji max 20, zwarty JSON.
export function compactSnapshotData(data) {
  let s = typeof data === 'string' ? data : JSON.stringify(data || {});
  try {
    const obj = JSON.parse(s);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return s;
    const out = {};
    Object.keys(obj).forEach((k) => { if (KNOWN.has(k)) out[k] = obj[k]; });
    if (out.versioning && typeof out.versioning === 'object' && Array.isArray(out.versioning.history) && out.versioning.history.length > 20) {
      out.versioning = Object.assign({}, out.versioning, { history: out.versioning.history.slice(-20) });
    }
    return JSON.stringify(out);
  } catch (e) { return s; }
}

export function snapshotHash(data) {
  return projectHash(typeof data === 'string' ? data : JSON.stringify(data || {}));
}

export function normalizeKind(k) { return k === 'manual' ? 'manual' : 'auto'; }

export function normalizeSnapshot(entry) {
  if (!entry || typeof entry !== 'object' || typeof entry.data !== 'string' || !entry.data) return null;
  const out = {
    t: Number(entry.t) || 0,
    name: typeof entry.name === 'string' ? entry.name : '',
    data: entry.data,
    kind: normalizeKind(entry.kind),
    hash: entry.hash || snapshotHash(entry.data)
  };
  if (entry.pinned) out.pinned = true;
  if (entry.note) out.note = String(entry.note);
  return out;
}

// Odczyt + dedupe po treści (zostaje najnowszy wpis), sortowanie rosnąco po czasie.
export function readSnapshots(st) {
  const s = getStorage(st);
  if (!s) return [];
  let raw = [];
  try { raw = JSON.parse(s.getItem(HIST_KEY) || '[]') || []; } catch (e) { raw = []; }
  if (!Array.isArray(raw)) return [];
  const byHash = new Map();
  for (const e of raw) {
    const n = normalizeSnapshot(e);
    if (!n) continue;
    byHash.set(n.hash, n);
  }
  return [...byHash.values()].sort((a, b) => (a.t || 0) - (b.t || 0));
}

// Pruning: najpierw najstarsze auto, potem (gdy brak auto) najstarsze ręczne; najnowszy zawsze zostaje.
export function pruneSnapshots(list, max) {
  const limit = Math.max(1, Number(max) || MAX_SNAPSHOTS);
  const arr = (Array.isArray(list) ? list.slice() : []).sort((a, b) => (a.t || 0) - (b.t || 0));
  const newest = arr[arr.length - 1];
  let pruned = 0;
  while (arr.length > limit) {
    let idx = arr.findIndex((x) => x !== newest && x.kind !== 'manual' && !x.pinned);
    if (idx < 0) idx = arr.findIndex((x) => x !== newest && !x.pinned);
    if (idx < 0) idx = 0;
    arr.splice(idx, 1);
    pruned++;
  }
  return { list: arr, pruned };
}

export function writeSnapshots(st, list) {
  const s = getStorage(st);
  if (!s) return false;
  try { s.setItem(HIST_KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
}

export function addSnapshot(st, snap, opts) {
  const o = opts || {};
  const s = getStorage(st);
  if (!s) return { ok: false, deduped: false, count: 0, pruned: 0 };
  const data = compactSnapshotData(snap && snap.data);
  const n = normalizeSnapshot(Object.assign({}, snap, { data }));
  if (!n) return { ok: false, deduped: false, count: 0, pruned: 0 };
  const hash = snapshotHash(data);
  let list = readSnapshots(s);
  const existing = list.find((x) => x.hash === hash);
  if (existing && !o.force) return { ok: true, deduped: true, count: list.length, pruned: 0, snapshot: existing };
  if (existing) list = list.filter((x) => x.hash !== hash);
  n.hash = hash;
  list.push(n);
  const res = pruneSnapshots(list, o.max || MAX_SNAPSHOTS);
  let ok = writeSnapshots(s, res.list);
  if (!ok) {
    // Brak miejsca: zostaw najnowszy + ręczne (max 8) i spróbuj ponownie.
    const newest = res.list[res.list.length - 1];
    const slim = res.list.filter((x) => x === newest || x.kind === 'manual' || x.pinned).slice(-8);
    ok = writeSnapshots(s, slim);
    return { ok, deduped: false, pruned: res.pruned + (res.list.length - slim.length), count: slim.length, snapshot: n, list: slim };
  }
  return { ok, deduped: false, pruned: res.pruned, count: res.list.length, snapshot: n, list: res.list };
}

export function removeSnapshot(st, t, hash) {
  const s = getStorage(st);
  if (!s) return { ok: false, removed: 0, count: 0 };
  const list = readSnapshots(s);
  const tt = Number(t) || 0;
  const out = list.filter((x) => !(x.t === tt && (!hash || x.hash === hash)));
  const ok = writeSnapshots(s, out);
  return { ok, removed: list.length - out.length, count: out.length };
}

export function clearSnapshots(st) {
  const s = getStorage(st);
  if (!s) return false;
  try { s.removeItem(HIST_KEY); return true; } catch (e) { return false; }
}

// Zajętość localStorage (wszystkie klucze origin) — z progiem ostrzeżenia.
export function storageUsage(st, limitBytes) {
  const s = getStorage(st);
  const limit = Number(limitBytes) > 0 ? Number(limitBytes) : STORAGE_LIMIT_BYTES;
  let bytes = 0; let keys = 0;
  if (s) {
    try {
      const n = Number(s.length) || 0;
      for (let i = 0; i < n; i++) {
        const k = typeof s.key === 'function' ? s.key(i) : null;
        if (k == null) continue;
        const v = s.getItem(k);
        bytes += (String(k).length + String(v == null ? '' : v).length) * 2;
        keys++;
      }
    } catch (e) {}
  }
  const ratio = limit > 0 ? bytes / limit : 0;
  return {
    bytes, kb: Math.round(bytes / 1024), limit, ratio,
    pct: Math.round(ratio * 100), keys,
    near: ratio >= STORAGE_WARN_RATIO,
    critical: ratio >= STORAGE_CRITICAL_RATIO
  };
}

export function storageWarning(st, opts) {
  const o = opts || {};
  const u = storageUsage(st, o.limitBytes);
  if (!u.near) return { warn: false, critical: false, pct: u.pct, kb: u.kb, key: '' };
  return { warn: true, critical: u.critical, pct: u.pct, kb: u.kb, key: u.critical ? 'draftHist.warnCritical' : 'draftHist.warnNear' };
}

export function snapshotStats(st, opts) {
  const o = opts || {};
  const list = readSnapshots(st);
  const manual = list.filter((x) => x.kind === 'manual' || x.pinned).length;
  const bytes = list.reduce((a, x) => a + String(x.data || '').length * 2, 0);
  const usage = storageUsage(st, o.limitBytes);
  const max = Number(o.max) > 0 ? Number(o.max) : MAX_SNAPSHOTS;
  return {
    count: list.length, max, manual, auto: list.length - manual, bytes, kb: Math.round(bytes / 1024),
    usage, near: usage.near, critical: usage.critical,
    warningKey: usage.near ? (usage.critical ? 'draftHist.warnCritical' : 'draftHist.warnNear') : ''
  };
}
