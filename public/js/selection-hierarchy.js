// S693: zaznaczanie hierarchiczne w 3D — kuchnia (cały ciąg, kitchenRunId) -> mebel/szafka (grupa) -> element składowy.
// Czyste funkcje (bez THREE/store) — używane przez pick/klik (interaction-pointer), obrót/przesuwanie (rotate-gizmo, move-gizmo, scene, ai-selection) i pasek zaznaczenia.
export const SEL_SCOPE = { element: 'element', group: 'group', kitchen: 'kitchen' };

export function groupOfElement(el, groups) {
  if (!el || !el.groupId || !Array.isArray(groups)) return null;
  return groups.find((g) => g && g.id === el.groupId) || null;
}

export function kitchenRunIdOf(el, groups) {
  const g = groupOfElement(el, groups);
  return (g && g.kitchenRunId) ? g.kitchenRunId : null;
}

export function groupMembersOf(el, elements) {
  if (!el) return [];
  if (!el.groupId) return [el];
  const gm = (elements || []).filter((x) => x && x.groupId === el.groupId);
  return gm.length ? gm : [el];
}

export function kitchenRunMembersOf(el, elements, groups) {
  if (!el) return [];
  const rid = kitchenRunIdOf(el, groups);
  if (!rid) return [el];
  const rm = (elements || []).filter((x) => x && kitchenRunIdOf(x, groups) === rid);
  return rm.length ? rm : [el];
}

// Członkowie zaznaczenia dla poziomu: 'kitchen' = cały ciąg kuchni, 'group' = grupa/szafka, 'element' = pojedynczy element.
export function membersForScope(el, elements, groups, scope) {
  if (!el) return [];
  if (scope === 'kitchen') return kitchenRunMembersOf(el, elements, groups);
  if (scope === 'group' || scope === 'kitchen') return groupMembersOf(el, elements);
  return [el];
}

// Poziom kolejnego kliknięcia (drabinka jak w CAD/Blender):
// kuchnia -> szafka (grupa) -> element -> kuchnia; dla zwykłej grupy: grupa -> element -> grupa.
export function nextClickScope(el, cur, elements, groups, curScope, opts) {
  if (!el) return 'element';
  const o = opts || {};
  const rid = kitchenRunIdOf(el, groups);
  const curRid = cur ? kitchenRunIdOf(cur, groups) : null;
  if (rid) {
    if (cur && curRid === rid) {
      if (curScope === 'kitchen') return 'group';
      if (curScope === 'group') return (cur.groupId && cur.groupId === el.groupId) ? 'element' : 'group';
      if (cur.id === el.id) return 'kitchen';
      return 'element';
    }
    return 'kitchen';
  }
  if (el.groupId) {
    if (cur && cur.groupId === el.groupId) {
      if (curScope === 'element') return cur.id === el.id ? 'group' : 'element';
      return 'element';
    }
    return 'group';
  }
  return 'element';
}

// Domyślny (najwyższy) poziom dla elementu — po Esc/kliku w puste wraca kuchnia (dla ciągu) albo grupa/element.
export function defaultScopeFor(el, groups) {
  if (!el) return 'element';
  if (kitchenRunIdOf(el, groups)) return 'kitchen';
  return el.groupId ? 'group' : 'element';
}

// Poziom dla ctrl/shift+klik — ten sam poziom co bieżące zaznaczenie, jeśli kliknięty element w nim leży.
export function clickLevelFor(el, cur, elements, groups, curScope) {
  if (!el) return 'element';
  const rid = kitchenRunIdOf(el, groups);
  const curRid = cur ? kitchenRunIdOf(cur, groups) : null;
  if (rid) {
    if (cur && curRid === rid && (curScope === 'kitchen' || curScope === 'group' || curScope === 'element')) return curScope;
    return 'kitchen';
  }
  if (el.groupId) {
    if (cur && cur.groupId === el.groupId && curScope !== 'kitchen') return curScope === 'element' ? 'element' : 'group';
    return 'group';
  }
  return 'element';
}
