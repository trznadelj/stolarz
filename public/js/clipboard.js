import * as store from './store.js';
import * as scene from './scene.js';
import * as THREE from 'three';

// S283: schowek zaznaczenia (kopiuj/wklej/duplikuj/skopiuj w miejscu) przeniesiony 1:1 z public/app.js.
export function createClipboard(ctx) {
  const afterStateChange = ctx.afterStateChange;
  let clipboard = null;

  function captureSelection() {
    if (!store.selectedId) return null;
    const el = store.getEl(store.selectedId);
    if (!el) return null;
    const isGroup = !!(store.pickedGroup && el.groupId);
    const ids = isGroup
      ? store.state.elements.filter((e) => e.groupId === el.groupId).map((e) => e.id)
      : [el.id];
    const els = ids.map((id) => store.clone(store.getEl(id))).filter(Boolean);
    let group = null;
    if (isGroup) {
      const g = store.getGroup(el.groupId);
      if (g) group = store.clone(g);
    }
    return { els, group, isGroup };
  }

  function pasteSelection(off) {
    if (!clipboard) return null;
    // Inteligentne przesunięcie: obok obrysu oryginału (po jego szerokości), żeby kopia nie nachodziła na niego
    // i nie zmieniała pozycji płyt względem siebie.
    let ox = off || 250, oz = 0;
    const box = new THREE.Box3();
    clipboard.els.forEach((e) => {
      const g = scene.elementGroups.get(e.id);
      if (g) { g.updateMatrixWorld(true); box.expandByObject(g); }
    });
    if (!box.isEmpty()) ox = (box.max.x - box.min.x) + 100;
    const newEls = clipboard.els.map((e) => {
      const c = store.clone(e);
      c.id = store.newId();
      c.transform = Object.assign({}, c.transform, { x: (c.transform.x || 0) + ox, z: (c.transform.z || 0) + oz });
      return c;
    });
    if (clipboard.isGroup && clipboard.group) {
      const gid = store.newId('g');
      newEls.forEach((e) => { e.groupId = gid; });
      const ng = store.clone(clipboard.group);
      ng.id = gid;
      ng.memberIds = newEls.map((e) => e.id);
      if (ng.assembly && ng.assembly.origin) {
        ng.assembly.origin = { x: (ng.assembly.origin.x || 0) + ox, y: ng.assembly.origin.y || 0, z: (ng.assembly.origin.z || 0) + oz };
      }
      store.state.groups.push(ng);
    }
    store.state.elements = store.state.elements.concat(newEls);
    return newEls;
  }

  function copySelection() { clipboard = captureSelection(); }

  function pasteSelectionAction() {
    if (!clipboard) return;
    store.pushUndo('Wklejenie');
    const newEls = pasteSelection(250);
    if (newEls && newEls.length) {
      store.setPickedGroup(!!clipboard.isGroup);
      store.setMultiSelect(newEls.map((e) => e.id));
      // S464: reprezentant kopii to płyta/drzwi/szuflada (nie łącznik na końcu listy) — panel pokazuje zestaw kopii.
      store.setSelectedId(store.selectionRepresentativeId(newEls) || newEls[newEls.length - 1].id);
    }
    afterStateChange();
  }

  function duplicateSelected() {
    if (!store.selectedId) return;
    clipboard = captureSelection();
    store.pushUndo('Duplikowanie');
    const newEls = pasteSelection(250);
    if (newEls && newEls.length) {
      store.setPickedGroup(!!(clipboard && clipboard.isGroup));
      store.setMultiSelect(newEls.map((e) => e.id));
      store.setSelectedId(store.selectionRepresentativeId(newEls) || newEls[newEls.length - 1].id);
    }
    afterStateChange();
  }

  // Duplikuje zaznaczenie dokładnie w tym samym miejscu (bez przesunięcia) — komenda `clone`.
  function cloneInPlace() {
    if (!store.selectedId) return 0;
    const snap = captureSelection();
    if (!snap || !snap.els.length) return 0;
    store.pushUndo();
    const newEls = snap.els.map((e) => {
      const c = store.clone(e);
      c.id = store.newId();
      return c;
    });
    if (snap.isGroup && snap.group) {
      const gid = store.newId('g');
      newEls.forEach((e) => { e.groupId = gid; });
      const ng = store.clone(snap.group);
      ng.id = gid;
      ng.memberIds = newEls.map((e) => e.id);
      store.state.groups.push(ng);
    }
    store.state.elements = store.state.elements.concat(newEls);
    store.setPickedGroup(!!(snap && snap.isGroup));
    store.setMultiSelect(newEls.map((e) => e.id));
    store.setSelectedId(store.selectionRepresentativeId(newEls) || newEls[newEls.length - 1].id);
    afterStateChange();
    return newEls.length;
  }

  function collectSceneClone() {
    const group = new THREE.Group();
    scene.elementGroups.forEach((g) => { if (g) group.add(g.clone(true)); });
    return group;
  }
  return { captureSelection, pasteSelection, copySelection, pasteSelectionAction, duplicateSelected, cloneInPlace, collectSceneClone };
}
