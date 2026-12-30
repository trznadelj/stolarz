// S343: akcja „Zapisz do moich szkiców…” — wspólna dla paska zaznaczenia (sel-toolbar)
// i menu kontekstowego PPM. Logika poza app.js; app.js tylko podpina przycisk i pozycję menu.
import * as store from './store.js';
import { t } from './i18n.js';

export const SAVE_ACT = 'saveuserlib';

// Czy jest co zapisać? (zaznaczony element lub multi-selekcja → niepusty zakres, jak w saveSelection)
export function canSaveSelection() {
  if (!store.state || !Array.isArray(store.state.elements)) return false;
  const scope = store.scopeIds ? store.scopeIds('selection') : null;
  if (!scope) return false;
  return store.state.elements.some((e) => e && scope.has(e.id));
}

// Domyślna nazwa w promptcie: nazwa grupy (gdy zaznaczenie obejmuje jedną grupę), inaczej „Mój mebel".
export function defaultSaveName() {
  const fallback = t('userlib.defaultName') || 'Mój mebel';
  if (!store.state || !Array.isArray(store.state.elements) || !store.scopeIds) return fallback;
  const scope = store.scopeIds('selection');
  const gids = [];
  store.state.elements.forEach((e) => {
    if (!e || !scope || !scope.has(e.id)) return;
    if (e.groupId && gids.indexOf(e.groupId) < 0 && store.getGroup && store.getGroup(e.groupId)) gids.push(e.groupId);
  });
  if (gids.length === 1) {
    const g = store.getGroup(gids[0]);
    if (g && g.name) return String(g.name);
  }
  return fallback;
}

// Pozycja menu kontekstowego PPM (widoczna dla każdego zaznaczonego elementu).
export function ctxSaveMenuItem(el, translate) {
  if (!el) return null;
  const tr = typeof translate === 'function' ? translate : t;
  return { act: SAVE_ACT, label: tr('userlib.saveAction') };
}

// Uruchamia akcję: prompt o nazwę (window.prompt albo wstrzyknięty opts.prompt), zapis przez opts.save.
// Zwraca { saved, cancelled, error } — error: 'noSel' | 'noLib' | 'save' albo null.
export function runSaveAction(opts) {
  const o = opts || {};
  if (!canSaveSelection()) return { saved: null, cancelled: false, error: 'noSel' };
  const save = typeof o.save === 'function' ? o.save : null;
  if (!save) return { saved: null, cancelled: false, error: 'noLib' };
  const def = defaultSaveName();
  let name = def;
  const promptFn = typeof o.prompt === 'function'
    ? o.prompt
    : ((typeof window !== 'undefined' && typeof window.prompt === 'function') ? window.prompt.bind(window) : null);
  if (promptFn) {
    const ans = promptFn(t('userlib.savePrompt'), def);
    if (ans === null || ans === undefined) return { saved: null, cancelled: true, error: null };
    name = String(ans).trim() || def;
  }
  const saved = save(name);
  if (!saved) return { saved: null, cancelled: false, error: 'save' };
  return { saved, cancelled: false, error: null };
}
