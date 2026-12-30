
// S326 (faza 3): czyste pomocniki jakości obrazu i statystyk renderu — wycięte z scene.js.
export function applyComposerSamples(composer, samples) {
  if (!composer) return;
  const s = Math.max(0, samples | 0);
  const rts = [composer.renderTarget1, composer.renderTarget2];
  let changed = false;
  rts.forEach((rt) => { if (rt && rt.samples !== s) { rt.samples = s; changed = true; } });
  if (changed) rts.forEach((rt) => { if (rt && rt.dispose) rt.dispose(); });
}

export function refreshRenderStats(getStats) {
  const s = getStats();
  if (typeof window !== 'undefined' && s) window.__renderStats = s;
  return s;
}
