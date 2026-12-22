// Wspólna logika pozycji menu PPM "Edytuj w kreatorze mebla".
// app.js używa jej przy budowie i obsłudze menu kontekstowego, a testy czyste sprawdzają ją bez DOM/THREE.

export const CTX_EDIT_CREATOR_KEY = 'ctx.editCreator';

// Typ kreatora dla elementu: 'kitchen' | 'cabinet' | 'wardrobe' albo null (zwykły mebel, ściana itp.).
export function ctxCreatorKind(el, grp) {
  if (!el) return null;
  if ((grp && grp.kitchenRun) || el.kitchenRun) return 'kitchen';
  const am = grp && grp.assembly;
  if (!am) return null;
  if (am.kind === 'mebel-generyczny') return 'cabinet';
  if (am.kind === 'szafa-przesuwna') return 'wardrobe';
  return null;
}

export function ctxCreatorAction(el, grp) {
  const kind = ctxCreatorKind(el, grp);
  return kind ? 'edit:' + kind : null;
}

// Pozycja menu (etykieta + akcja) albo null, gdy pozycja nie pasuje do obiektu.
export function ctxCreatorMenuItem(el, grp, t) {
  const act = ctxCreatorAction(el, grp);
  if (!act) return null;
  const label = typeof t === 'function' ? t(CTX_EDIT_CREATOR_KEY) : CTX_EDIT_CREATOR_KEY;
  return { act, label };
}

// Wywołuje właściwy hook kreatora (stubowalny w testach). Zwraca true, gdy akcja została obsłużona.
export function runCtxCreatorAction(el, grp, action, hooks) {
  const act = String(action || '');
  if (act.indexOf('edit:') !== 0) return false;
  const kind = act.slice(5);
  if (ctxCreatorKind(el, grp) !== kind) return false;
  const h = hooks || {};
  if (kind === 'kitchen') {
    if (typeof h.openKitchen !== 'function') return false;
    h.openKitchen();
    return true;
  }
  if (!grp || !grp.id) return false;
  if (kind === 'cabinet') {
    if (typeof h.openCabinetGroup !== 'function') return false;
    h.openCabinetGroup(grp.id);
    return true;
  }
  if (kind === 'wardrobe') {
    if (typeof h.openWardrobeGroup !== 'function') return false;
    h.openWardrobeGroup(grp.id);
    return true;
  }
  return false;
}
