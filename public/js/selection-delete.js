// Wyznacza identyfikatory elementów do usunięcia dla bieżącego zaznaczenia.
// Gdy zaznaczony jest cały obiekt (grupa/zestaw) — wszystkie jego elementy; inaczej zaznaczone elementy.
export function deleteTargetIds(state, selectedId, multiSelect, pickedGroup) {
  const els = (state && state.elements) || [];
  const groups = (state && state.groups) || [];
  const byId = new Map(els.map((e) => [e.id, e]));
  const el = selectedId ? byId.get(selectedId) : null;
  const ids = new Set();
  if (el && pickedGroup && el.groupId && groups.some((g) => g.id === el.groupId)) {
    els.forEach((e) => { if (e.groupId === el.groupId) ids.add(e.id); });
  } else {
    if (el) ids.add(el.id);
    (multiSelect || []).forEach((id) => { if (byId.has(id)) ids.add(id); });
  }
  return Array.from(ids);
}

