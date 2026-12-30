// S707: historia komend w linii komend (#cmd-input) — ArrowUp/ArrowDown, localStorage stolarz_cmd_history (limit 50).
export const CMD_HISTORY_KEY = 'stolarz_cmd_history';
export const CMD_HISTORY_MAX = 50;

export function normalizeCmdHistory(list) {
  const arr = Array.isArray(list) ? list : [];
  const out = [];
  for (const raw of arr) {
    if (typeof raw !== 'string') continue;
    const cmd = raw.trim();
    if (!cmd) continue;
    if (out.length && out[out.length - 1] === cmd) continue; // bez duplikatów pod rząd
    out.push(cmd);
  }
  return out.slice(-CMD_HISTORY_MAX);
}

export function pushCmdHistory(history, raw) {
  const cmd = String(raw == null ? '' : raw).trim();
  if (!cmd) return normalizeCmdHistory(history);
  const next = normalizeCmdHistory(history);
  if (next.length && next[next.length - 1] === cmd) return next;
  next.push(cmd);
  while (next.length > CMD_HISTORY_MAX) next.shift();
  return next;
}

export function readCmdHistory(storage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return [];
    const raw = storage.getItem(CMD_HISTORY_KEY);
    if (!raw) return [];
    return normalizeCmdHistory(JSON.parse(raw));
  } catch (e) { return []; }
}

export function writeCmdHistory(storage, list) {
  try {
    if (!storage || typeof storage.setItem !== 'function') return false;
    storage.setItem(CMD_HISTORY_KEY, JSON.stringify(normalizeCmdHistory(list)));
    return true;
  } catch (e) { return false; }
}

// Nawigator: strzałka w górę wstecz, w dół do nowszych; edycja/pusta linia wraca do szkicu.
export function createCmdHistoryNavigator(getHistory) {
  const get = typeof getHistory === 'function' ? getHistory : () => [];
  let idx = -1;
  let draft = null;
  return {
    up(current) {
      const h = get();
      const cur = current == null ? '' : String(current);
      if (!h.length) return null;
      if (idx < 0) { draft = cur; idx = h.length - 1; return h[idx]; }
      if (cur !== h[idx]) { draft = cur; idx = h.length - 1; return h[idx]; } // edycja -> od świeżego końca historii
      if (idx > 0) idx--;
      return h[idx];
    },
    down(current) {
      const h = get();
      const cur = current == null ? '' : String(current);
      if (idx < 0) return null;
      if (cur !== h[idx]) { // edycja lub wyczyszczona linia -> wróć do szkicu
        const d = draft != null ? draft : '';
        idx = -1; draft = null;
        return d;
      }
      if (idx < h.length - 1) { idx++; return h[idx]; }
      const d = draft != null ? draft : '';
      idx = -1; draft = null;
      return d;
    },
    reset() { idx = -1; draft = null; },
    getIndex() { return idx; },
    getDraft() { return draft; }
  };
}

function moveCaretEnd(input) {
  try { if (input && typeof input.setSelectionRange === 'function') input.setSelectionRange(String(input.value || '').length, String(input.value || '').length); } catch (e) {}
}

export function initCmdHistory(doc, win) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  const w = win || (typeof window !== 'undefined' ? window : null);
  if (!d || !d.getElementById) return null;
  const input = d.getElementById('cmd-input');
  if (!input || typeof input.addEventListener !== 'function') return null;
  if (input.__cmdHistoryBound) return input.__cmdHistoryBound;
  let storage = null;
  try { storage = w && w.localStorage ? w.localStorage : (typeof localStorage !== 'undefined' ? localStorage : null); } catch (e) { storage = null; }
  let history = readCmdHistory(storage);
  const nav = createCmdHistoryNavigator(() => history);
  const onKey = (e) => {
    if (!e || e.__cmdHistoryHandled) return;
    if (e.key === 'ArrowUp') {
      const v = nav.up(input.value);
      if (v != null) { if (e.preventDefault) e.preventDefault(); input.value = v; moveCaretEnd(input); }
    } else if (e.key === 'ArrowDown') {
      const v = nav.down(input.value);
      if (v != null) { if (e.preventDefault) e.preventDefault(); input.value = v; moveCaretEnd(input); }
    } else if (e.key === 'Enter') {
      const cmd = String(input.value == null ? '' : input.value).trim();
      nav.reset();
      if (cmd) { history = pushCmdHistory(history, cmd); writeCmdHistory(storage, history); }
    }
  };
  // capture: łapie wartość zanim app.js wyczyści pole po Enter (także Enter z dyktowania S705)
  input.addEventListener('keydown', onKey, true);
  const api = { input, onKey, getHistory: () => history.slice(), navigator: nav, memory: () => history };
  input.__cmdHistoryBound = api;
  return api;
}

if (typeof document !== 'undefined') {
  const boot = () => { try { initCmdHistory(); } catch (e) {} };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
}
