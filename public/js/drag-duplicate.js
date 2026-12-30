import * as store from './store.js';
import { t as tr } from './i18n.js';

// S339: kopia elementow "w miejscu" na czas Ctrl+przeciagania (snap dziala tez przy duplikacie).
// Grupe kopiujemy tylko gdy skopiowano cala jej zawartosc; pojedyncza plyta z zestawu staje sie luźna.
export function duplicateForDrag(sourceIds) {
  const src = (sourceIds || []).map((id) => store.getEl(id)).filter(Boolean);
  if (!src.length) return { ids: [], idMap: new Map(), groupMap: new Map() };
  const groupCounts = new Map();
  store.state.elements.forEach((e) => { if (e && e.groupId) groupCounts.set(e.groupId, (groupCounts.get(e.groupId) || 0) + 1); });
  const srcGroupCounts = new Map();
  src.forEach((e) => { if (e.groupId) srcGroupCounts.set(e.groupId, (srcGroupCounts.get(e.groupId) || 0) + 1); });
  const idMap = new Map();
  const groupMap = new Map();
  const suffix = tr('dup.copySuffix'); // S350: kopia nie dziedziczy nazwy oryginału bez dopisku („Płyta 8 (kopia)”)
  const newEls = src.map((e) => {
    const c = store.clone(e);
    c.id = store.newId();
    if (c.name && suffix && ['confirmat', 'eccentric', 'through'].indexOf(c.type) < 0) c.name = c.name + suffix;
    idMap.set(e.id, c.id);
    if (e.groupId) {
      const full = srcGroupCounts.get(e.groupId) === groupCounts.get(e.groupId);
      if (full) {
        let ng = groupMap.get(e.groupId);
        if (!ng) { ng = store.newId('g'); groupMap.set(e.groupId, ng); }
        c.groupId = ng;
      } else {
        delete c.groupId;
      }
    }
    return c;
  });
  newEls.forEach((c) => store.state.elements.push(c));
  groupMap.forEach((ngid, oldGid) => {
    const g = store.getGroup(oldGid);
    if (!g) return;
    const clone = store.clone(g);
    clone.id = ngid;
    clone.memberIds = src.filter((e) => e.groupId === oldGid).map((e) => idMap.get(e.id));
    if (clone.assembly && clone.assembly.origin) clone.assembly.origin = Object.assign({}, clone.assembly.origin);
    store.state.groups.push(clone);
  });
  return { ids: newEls.map((e) => e.id), idMap, groupMap };
}
