// S411: jeden status zapisu — „Zapisano lokalnie 12:41 · w chmurze: nie” (wspólny dla menu Plik i arkusza).
import * as store from './store.js';
import * as i18n from './i18n.js';

export const DRAFT_AT_KEY = 'stolarz_draft_at';

export function savedAt(storage) {
  const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!s) return 0;
  try { const v = Number(s.getItem(DRAFT_AT_KEY) || 0); return Number.isFinite(v) && v > 0 ? v : 0; } catch (e) { return 0; }
}

export function isCloudSaved() {
  return !!(store && store.token && store.state && store.state._serverId);
}

export function formatSaveStatus(ts, cloud, lang) {
  const l = lang === 'en' ? 'en' : 'pl';
  if (!ts) return i18n.tIn('save.none', l);
  let time = '—';
  try { time = new Date(ts).toLocaleTimeString(l === 'pl' ? 'pl-PL' : 'en-GB', { hour: '2-digit', minute: '2-digit' }); } catch (e) {}
  const c = i18n.tIn(cloud ? 'save.cloudYes' : 'save.cloudNo', l);
  return i18n.tIn('save.status', l).replace('{time}', time).replace('{cloud}', c);
}

export function refreshSaveStatus(doc) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d) return '';
  const el = d.getElementById ? d.getElementById('save-status') : null;
  if (!el) return '';
  const lang = (i18n.getLang && i18n.getLang()) || 'pl';
  const text = formatSaveStatus(savedAt(), isCloudSaved(), lang);
  el.textContent = text;
  el.dataset.state = savedAt() ? 'saved' : 'none';
  return text;
}

export function initSaveStatus(doc) {
  refreshSaveStatus(doc);
  return true;
}
