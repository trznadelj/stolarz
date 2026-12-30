import * as store from './store.js';
import * as selectionDelete from './selection-delete.js';
import * as i18n from './i18n.js';

// S283: usuwanie/rozgrupowanie elementow i zestawow oraz dodawanie okuc przeniesione 1:1 z public/app.js.
export function createElementActions(ctx) {
  const afterStateChange = ctx.afterStateChange;
  const onToast = (ctx && ctx.onToast) || (() => {});
  const onUndoToast = (ctx && ctx.onUndoToast) || onToast;
  function deleteSelected() {
    const el = store.selectedId ? store.getEl(store.selectedId) : null;
    if (!el) return;
    const ids = selectionDelete.deleteTargetIds(store.state, store.selectedId, store.multiSelect, store.pickedGroup);
    if (!ids.length) return;
    store.pushUndo('Usunięcie');
    const idSet = new Set(ids);
    const before = store.state.elements;
    store.state.elements = before.filter((e) => !idSet.has(e.id));
    removeConnectionsFor(ids);
    // elementy usunięte także pośrednio (łączniki zależne od usuniętych płyt)
    const remainingIds = new Set(store.state.elements.map((e) => e.id));
    const removedIds = new Set(before.filter((e) => !remainingIds.has(e.id)).map((e) => e.id));
    store.state.groups.forEach((g) => {
      if (Array.isArray(g.memberIds)) g.memberIds = g.memberIds.filter((id) => !removedIds.has(id));
    });
    const droppedGids = new Set();
    store.state.groups = store.state.groups.filter((g) => {
      if (!Array.isArray(g.memberIds)) return store.state.elements.some((e) => e.groupId === g.id);
      if (g.memberIds.length < 2) { droppedGids.add(g.id); return false; }
      return true;
    });
    if (droppedGids.size) {
      store.state.elements.forEach((e) => { if (e.groupId && droppedGids.has(e.groupId)) delete e.groupId; });
    }
    store.setSelectedId(null);
    store.setMultiSelect([]);
    afterStateChange();
  }

  // Usuwa łączniki (konfirmaty/mimośrody) powiązane z usuniętymi płytami.
  function removeConnectionsFor(panelIds) {
    const idSet = new Set(panelIds);
    store.state.elements = store.state.elements.filter((e) => {
      if (e.type !== 'confirmat' && e.type !== 'eccentric' && e.type !== 'through') return true;
      if (!e.panelIds || !e.panelIds.length) return true;
      return !e.panelIds.some((p) => idSet.has(p));
    });
  }

  function ungroup(groupId) {
    store.pushUndo();
    store.state.elements.forEach((e) => { if (e.groupId === groupId) delete e.groupId; });
    store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
    afterStateChange();
  }

  function deleteAssembly(groupId) {
    const grp = store.getGroup(groupId);
    if (!grp) return;
    store.pushUndo();
    const removedIds = store.state.elements.filter((e) => e.groupId === groupId).map((e) => e.id);
    store.state.elements = store.state.elements.filter((e) => e.groupId !== groupId);
    removeConnectionsFor(removedIds);
    store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
    store.setSelectedId(null);
    store.setMultiSelect([]);
    afterStateChange();
    onUndoToast(i18n.t('undo.deleted').replace('{name}', grp.name || '')); // S483: zamiast confirm — toast z Cofnij
  }

  // Usuwa cały mebel (wszystkie elementy zestawu) — z potwierdzeniem.
  function deleteGroupAll(groupId) {
    const grp = store.getGroup(groupId);
    if (!grp) return;
    store.pushUndo();
    const removedIds = store.state.elements.filter((e) => e.groupId === groupId).map((e) => e.id);
    store.state.elements = store.state.elements.filter((e) => e.groupId !== groupId);
    removeConnectionsFor(removedIds);
    store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
    store.setSelectedId(null);
    store.setMultiSelect([]);
    afterStateChange();
    onUndoToast(i18n.t('undo.deleted').replace('{name}', grp.name || '')); // S483: zamiast confirm — toast z Cofnij
  }

  // Rozgrupowuje wygenerowany zestaw: przestaje być generowany, elementy stają się ręczne (niezależne).
  function detachAssembly(groupId) {
    const grp = store.getGroup(groupId);
    if (!grp || !grp.assembly) return;
    store.pushUndo();
    delete grp.assembly;
    store.state.elements.forEach((e) => { if (e.groupId === groupId) delete e.groupId; });
    store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
    store.setSelectedId(null);
    store.setMultiSelect([]);
    afterStateChange();
  }

  function addHardware(type) {
    if (type === 'hinge') {
      // S336: kafelek „Zawias” dodaje zawiasy do zaznaczonych drzwi (domyślnie +2 szt. na skrzydło, strona wg zawiasu drzwi).
      const ids = [];
      if (store.selectedId) ids.push(store.selectedId);
      (store.multiSelect || []).forEach((id) => { if (ids.indexOf(id) < 0) ids.push(id); });
      const doors = ids.map((id) => store.getEl(id)).filter((e) => e && e.type === 'door' && e.doorType !== 'sliding' && e.doorType !== 'pullout');
      if (!doors.length) { onToast(i18n.t('hw.hingeNeedDoor')); return; }
      store.pushUndo('Zawiasy');
      doors.forEach((d) => { d.hingeCount = Math.min(12, Math.max(0, Number(d.hingeCount) || 0) + 2); });
      const total = doors.reduce((s, d) => s + (Number(d.hingeCount) || 0), 0);
      afterStateChange();
      onToast(i18n.t('hw.hingeAdded').replace('{n}', String(doors.length)).replace('{count}', String(total)));
      return;
    }
    store.pushUndo();
    const existing = store.state.hardware.find((h) => h.type === type);
    if (existing) existing.count += 1;
    else store.state.hardware.push({ id: store.newId('h'), type, count: 1 });
    afterStateChange();
  }
  return { deleteSelected, removeConnectionsFor, ungroup, deleteAssembly, deleteGroupAll, detachAssembly, addHardware };
}
