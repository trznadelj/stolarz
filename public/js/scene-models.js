// S326 (faza 3): ładowanie modeli dekoracji (GLB) — wycięte z scene.js.
export function ensureRenderModelsImpl(deps) {
  const { setRenderModels, renderModelFilenames, modelCache, modelLoading, loadModels } = deps;
  setRenderModels(true);
  const pendingFiles = () => renderModelFilenames().some((f) => !modelCache.has(f) && modelLoading.has(f));
  if (!pendingFiles()) {
    // pliki niebyłe jeszcze zlecone? loadModels w setRenderModels zlecił wszystkie brakujące
    const missing = renderModelFilenames().filter((f) => !modelCache.has(f));
    if (missing.length) loadModels(missing);
  }
  if (!pendingFiles()) return Promise.resolve(false);
  return new Promise((resolve) => {
    const t0 = Date.now();
    const tick = () => {
      if (!pendingFiles() || Date.now() - t0 > 8000) resolve(true);
      else setTimeout(tick, 25);
    };
    tick();
  });
}
