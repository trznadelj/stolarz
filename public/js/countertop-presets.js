// countertop-presets.js — S234: presety blatów kuchennych (materiał/grubość/krawędź) i pomocniki łączeń 45°.
// Czyscie: bez importów (używane w kitchen.js, templates/blat.js, scene-geometry.js i testach).

export const BLAT_MODES = ['pieces', 'monolith'];

// Presety blatów. thickness w mm; min/max pozwalają na zakres (drewno 28–40).
export const COUNTERTOP_PRESETS = [
  { id: 'laminat38', labelKey: 'kt.blat.preset.laminat38', thickness: 38, minThickness: 38, maxThickness: 38, edge: 'flat', materialKind: 'laminat' },
  { id: 'drewno40', labelKey: 'kt.blat.preset.drewno40', thickness: 40, minThickness: 28, maxThickness: 40, edge: 'round10', materialKind: 'wood' },
  { id: 'kamien20', labelKey: 'kt.blat.preset.kamien20', thickness: 20, minThickness: 20, maxThickness: 20, edge: 'chamfer45', materialKind: 'stone' },
  // S443: kamień 30 i 40 mm (grubsze blaty kamienne jak w kuchniach referencyjnych).
  { id: 'kamien30', labelKey: 'kt.blat.preset.kamien30', thickness: 30, minThickness: 30, maxThickness: 30, edge: 'chamfer45', materialKind: 'stone' },
  { id: 'kamien40', labelKey: 'kt.blat.preset.kamien40', thickness: 40, minThickness: 40, maxThickness: 40, edge: 'chamfer45', materialKind: 'stone' }
];

// Profile krawędzi blatu (rysunek 2D i fazowanie/zaokrąglenie w 3D).
export const BLAT_EDGE_PROFILES = [
  { id: 'flat', labelKey: 'kt.blat.edge.flat', kind: 'flat' },
  { id: 'chamfer45', labelKey: 'kt.blat.edge.chamfer45', kind: 'chamfer', size: 3, segments: 1 },
  { id: 'round3', labelKey: 'kt.blat.edge.round3', kind: 'round', radius: 3, segments: 4 },
  { id: 'round10', labelKey: 'kt.blat.edge.round10', kind: 'round', radius: 10, segments: 6 }
];

export const DEFAULT_BLAT_PRESET = 'laminat38';
export const DEFAULT_BLAT_THICKNESS = 38;
export const DEFAULT_BLAT_EDGE = 'flat';
export const DEFAULT_BLAT_MODE = 'monolith';

export function normalizeBlatMode(v) {
  return v === 'pieces' ? 'pieces' : 'monolith';
}
export function normalizeBlatPreset(v) {
  return COUNTERTOP_PRESETS.some((p) => p.id === v) ? v : DEFAULT_BLAT_PRESET;
}
export function normalizeBlatEdge(v) {
  return BLAT_EDGE_PROFILES.some((p) => p.id === v) ? v : DEFAULT_BLAT_EDGE;
}
export function countertopPreset(id) {
  const pid = normalizeBlatPreset(id);
  return COUNTERTOP_PRESETS.find((p) => p.id === pid) || COUNTERTOP_PRESETS[0];
}
export function blatEdgeProfile(id) {
  const eid = normalizeBlatEdge(id);
  return BLAT_EDGE_PROFILES.find((p) => p.id === eid) || BLAT_EDGE_PROFILES[0];
}
// Grubość w zakresie presetu (drewno 28–40 mm; laminat 38; kamień 20).
export function normalizeBlatThickness(v, presetId) {
  const preset = countertopPreset(presetId);
  const n = Number(v);
  const x = Number.isFinite(n) && n > 0 ? n : preset.thickness;
  return Math.max(preset.minThickness, Math.min(preset.maxThickness, Math.round(x)));
}
export function defaultBlatSettings() {
  return { blatMode: DEFAULT_BLAT_MODE, blatPreset: DEFAULT_BLAT_PRESET, topThickness: DEFAULT_BLAT_THICKNESS, blatEdge: DEFAULT_BLAT_EDGE };
}
export function applyBlatPresetToRun(run, presetId) {
  if (!run) return null;
  const preset = countertopPreset(presetId);
  run.blatPreset = preset.id;
  run.topThickness = preset.thickness;
  run.blatEdge = normalizeBlatEdge(preset.edge);
  return run;
}
// Parametry fazowania/zaokrąglenia dla ExtrudeGeometry. flat -> null.
export function edgeBevelFor(edgeId, thickness) {
  const prof = blatEdgeProfile(edgeId);
  const t = Math.max(6, Number(thickness) || DEFAULT_BLAT_THICKNESS);
  if (prof.kind === 'flat') return null;
  if (prof.kind === 'chamfer') {
    const s = Math.min(prof.size || 3, Math.max(0.5, t / 4));
    return { enabled: true, bevelThickness: s, bevelSize: s, bevelSegments: prof.segments || 1, kind: 'chamfer45' };
  }
  const r = Math.min(prof.radius || 3, Math.max(0.5, t / 3));
  return { enabled: true, bevelThickness: r, bevelSize: r, bevelSegments: prof.segments || 4, kind: 'round' };
}

