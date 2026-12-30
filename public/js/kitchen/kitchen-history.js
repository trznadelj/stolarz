// S439: historia edycji (Cofnij/Ponów) kreatora kuchni (przeniesiona z kitchen.js).
import * as store from '../store.js';
import { $ } from './kitchen-core.js';
import { kState } from './kitchen-state.js';
import { ensureKitchenRuns, ensureKitchenRun, applyRunMaterial } from './kitchen-runs.js';
import { renderAll } from './kitchen-editor.js';

// ───────────────────────── Historia edycji (Cofnij/Ponów) ─────────────────────────
// Czysta logika stosów migawek (deep copy) — używana przez kreator i testy.
export const KITCHEN_HISTORY_LIMIT = 50;
const cloneRunData = (v) => JSON.parse(JSON.stringify(v));

export function createKitchenHistory(limit) {
  const max = Math.max(1, Number(limit) || KITCHEN_HISTORY_LIMIT);
  let undoStack = [];
  let redoStack = [];
  return {
    push(present) {
      if (present == null) return;
      undoStack.push(cloneRunData(present));
      if (undoStack.length > max) undoStack.shift();
      redoStack = [];
    },
    undo(present) {
      if (!undoStack.length) return null;
      if (present != null) {
        redoStack.push(cloneRunData(present));
        if (redoStack.length > max) redoStack.shift();
      }
      return undoStack.pop();
    },
    redo(present) {
      if (!redoStack.length) return null;
      if (present != null) {
        undoStack.push(cloneRunData(present));
        if (undoStack.length > max) undoStack.shift();
      }
      return redoStack.pop();
    },
    canUndo() { return undoStack.length > 0; },
    canRedo() { return redoStack.length > 0; },
    clear() { undoStack = []; redoStack = []; },
    sizes() { return { undo: undoStack.length, redo: redoStack.length }; }
  };
}

export const runHistory = createKitchenHistory(KITCHEN_HISTORY_LIMIT);

export function pushHistory() {
  const run = ensureKitchenRun();
  if (run) runHistory.push(run);
}

export function resetKitchenHistory() { runHistory.clear(); }
export function canKitchenUndo() { return runHistory.canUndo(); }
export function canKitchenRedo() { return runHistory.canRedo(); }
export function kitchenHistorySizes() { return runHistory.sizes(); }

function applyRunSnapshot(snap) {
  if (!snap || typeof snap !== 'object' || !store.state) return false;
  const st = store.state;
  const runs = ensureKitchenRuns();
  const copy = cloneRunData(snap);
  let idx = copy.id ? runs.findIndex((r) => r.id === copy.id) : -1;
  if (idx < 0) {
    const active = ensureKitchenRun();
    idx = active ? runs.indexOf(active) : 0;
    if (idx < 0) idx = 0;
    if (!copy.id) copy.id = (active && active.id) || store.newId('kr');
  }
  runs[idx] = copy;
  st.kitchenRun = copy;
  st.kitchenRunId = copy.id;
  ensureKitchenRun();
  return true;
}

// Materiał kuchni jest od razu aplikowany do grup w projekcie (jeśli kuchnia jest wstawiona),
// więc po cofnięciu/ponowieniu zmiany materiału trzeba zsynchronizować też projekt.
function syncHistoryMaterial(before, after) {
  if (!before || !after) return;
  if (before.material === after.material && before.bodyMaterial === after.bodyMaterial) return;
  const groups = ((store.state && store.state.groups) || []).filter((g) => g && g.kitchenRun);
  if (!groups.length) return;
  try { applyRunMaterial(after.material || after.bodyMaterial); } catch (e) {}
  ensureKitchenRun();
}

export function undoKitchen() {
  const run = ensureKitchenRun();
  if (!run) return false;
  const before = cloneRunData(run);
  const snap = runHistory.undo(before);
  if (!snap) return false;
  applyRunSnapshot(snap);
  syncHistoryMaterial(before, ensureKitchenRun());
  if (kState.selectedId && !ensureKitchenRun().items.some((i) => i.id === kState.selectedId)) kState.selectedId = null;
  renderAll();
  return true;
}

export function redoKitchen() {
  const run = ensureKitchenRun();
  if (!run) return false;
  const before = cloneRunData(run);
  const snap = runHistory.redo(before);
  if (!snap) return false;
  applyRunSnapshot(snap);
  syncHistoryMaterial(before, ensureKitchenRun());
  if (kState.selectedId && !ensureKitchenRun().items.some((i) => i.id === kState.selectedId)) kState.selectedId = null;
  renderAll();
  return true;
}

// Skrót klawiszowy obsługiwany tylko przy otwartym kreatorze (inaczej gra stara się appka).
export function handleKitchenHistoryKeydown(e) {
  if (!e || !(e.ctrlKey || e.metaKey) || e.altKey) return false;
  if (e._kitchenHistoryHandled) return true;
  const ov = $('overlay-kitchen');
  if (!ov) return false;
  if (ov.classList && ov.classList.contains && ov.classList.contains('hidden')) return false;
  const key = String(e.key || '').toLowerCase();
  const code = String(e.code || '');
  if (key === 'z' || code === 'KeyZ') {
    if (e.shiftKey) redoKitchen(); else undoKitchen();
    return true;
  }
  if (key === 'y' || code === 'KeyY') {
    redoKitchen();
    return true;
  }
  return false;
}
