// S284: widoczność warstw (kategorie elementów) — wycięte z scene.js.
export function applyLayerVisibility(store, elementGroups, hooks) {
  const { updateConnectionVisibility, updateHandles, updateDimensions, markShadowsDirty } = hooks;
  const ls = store.layers || {};
  store.state.elements.forEach((el) => {
    const g = elementGroups.get(el.id);
    if (!g) return;
    const lid = store.layerOfElement(el);
    if (lid === 'joints') { g.visible = true; return; }
    const cfg = ls[lid];
    g.visible = !cfg || cfg.visible !== false;
  });
  updateConnectionVisibility();
  if (store.selectedId) { updateHandles(); updateDimensions(); }
  markShadowsDirty();
}
