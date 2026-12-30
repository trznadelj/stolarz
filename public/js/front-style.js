// S237: styl frontu (rama shaker / MDF frezowany / płaska płyta) + wykończenie lakier mat / połysk.
// Czysty moduł (bez DOM i three.js) — wspólny dla cabinet-model, presets, szablonów, BOM, kreatora kuchni i sceny 3D.

export const FRONT_STYLES = ['flat', 'shaker', 'milled', 'ramiak'];
export const FRONT_PROFILES = ['rect', 'diamond', 'arch'];
export const FRONT_FINISHES = ['mat', 'gloss'];
// S620: profile krawędzi frontu (fazowanie 45° / zaokrąglenie R2 / R5) — obróbka krawędzi płyty frontu.
export const FRONT_EDGES = ['straight', 'chamfer45', 'round2', 'round5'];
export const FRONT_EDGE_SPEC = {
  straight: { kind: 'straight', size: 0, segments: 1 },
  chamfer45: { kind: 'chamfer', size: 2.5, segments: 1 },
  round2: { kind: 'round', size: 2, segments: 3 },
  round5: { kind: 'round', size: 5, segments: 5 }
};
// S620: ramiak — rama z 4 listew (jak shaker 55 mm) + płycina MDF 6 mm (3-6 mm wg materiału m-mdf6).
export const RAMIAK_FRAME = 55;
export const RAMIAK_PANEL_T = 6;
export const RAMIAK_RECESS = 6;
export const RAMIAK_BEVEL = 1.6;
export const RAMIAK_PANEL_MAT = 'm-mdf6';

// Shaker: rama 55–60 mm (przyjęto 57 mm) + płyta wpuszczona 6 mm z fazowanym wewnętrznym rantem.
export const SHAKER_FRAME = 57;
export const SHAKER_FRAME_MIN = 55;
export const SHAKER_FRAME_MAX = 60;
export const SHAKER_RECESS = 6;
export const SHAKER_BEVEL = 1.6;
// MDF frezowany: pole frezowane na głębokość 6 mm z fazą 2 mm (bevel 3D).
export const MILLED_DEPTH = 6;
export const MILLED_BEVEL = 1.8;
export const MILLED_MARGIN_MIN = 25;
export const MILLED_MARGIN_MAX = 60;

// PBR wykończenia (lakier): mat ~0.55–0.65, połysk ~0.12–0.18 + clearcoat.
export const FINISH_PBR = {
  mat: { roughness: 0.62, clearcoat: 0.15, clearcoatRoughness: 0.55 },
  gloss: { roughness: 0.14, clearcoat: 1.0, clearcoatRoughness: 0.05 }
};

export function normalizeFrontStyle(v) {
  return FRONT_STYLES.indexOf(v) >= 0 ? v : 'flat';
}
export function normalizeFrontProfile(v) {
  return FRONT_PROFILES.indexOf(v) >= 0 ? v : 'rect';
}
export function normalizeFrontEdge(v) {
  return FRONT_EDGES.indexOf(v) >= 0 ? v : 'straight';
}
export function frontEdgeSpec(v) {
  return FRONT_EDGE_SPEC[normalizeFrontEdge(v)];
}
export function frontEdgeMachiningLabelKey(v) {
  return 'front.edge.' + normalizeFrontEdge(v);
}
// '' = brak wykończenia lakierem (wygląd wg nazwy materiału — stare projekty bez zmian).
export function normalizeFinish(v) {
  return (v === 'mat' || v === 'gloss') ? v : '';
}
// Profil frezu ma sens tylko dla frontu frezowanego; dla pozostałych null.
export function normalizeFrontProfileFor(v, style) {
  return normalizeFrontStyle(style) === 'milled' ? normalizeFrontProfile(v) : null;
}

export function finishPbr(finish) {
  return FINISH_PBR[normalizeFinish(finish) === 'gloss' ? 'gloss' : 'mat'];
}

// ── Shaker: 4 listwy ramy + płyta wpuszczona (wymiary w mm, lokalnie x∈[-w/2,w/2], y∈[-h/2,h/2]) ──
export function shakerFrameWidth(w, h) {
  const lim = Math.min(SHAKER_FRAME, Math.max(20, (Number(w) || 0) * 0.32), Math.max(20, (Number(h) || 0) * 0.32));
  return Math.round(Math.min(SHAKER_FRAME_MAX, Math.max(20, lim)));
}
export function shakerParts(w, h, t) {
  const W = Number(w) || 0, H = Number(h) || 0, T = Number(t) || 18;
  const fr = shakerFrameWidth(W, H);
  const halfW = W / 2, halfH = H / 2;
  const bars = [
    { id: 'left', x: -halfW + fr / 2, y: 0, w: fr, h: H },
    { id: 'right', x: halfW - fr / 2, y: 0, w: fr, h: H },
    { id: 'top', x: 0, y: halfH - fr / 2, w: Math.max(0, W - 2 * fr), h: fr },
    { id: 'bottom', x: 0, y: -halfH + fr / 2, w: Math.max(0, W - 2 * fr), h: fr }
  ];
  const pw = Math.max(0, W - 2 * fr), ph = Math.max(0, H - 2 * fr);
  return {
    frame: fr, recess: SHAKER_RECESS, bevel: SHAKER_BEVEL,
    bars,
    panel: { w: pw, h: ph, t: Math.max(4, T - SHAKER_RECESS), z: -SHAKER_RECESS / 2 }
  };
}

// ── MDF frezowany: ścieżka profilu w mm (współrzędne względem środka frontu) ──
// —— S620: ramiak — 4 listwy ramy + płycina MDF 6 mm (wymiary w mm, lokalnie x∈[-w/2,w/2], y∈[-h/2,h/2]) ——
export function ramiakFrameWidth(w, h) {
  const lim = Math.min(RAMIAK_FRAME, Math.max(20, (Number(w) || 0) * 0.32), Math.max(20, (Number(h) || 0) * 0.32));
  return Math.round(Math.min(SHAKER_FRAME_MAX, Math.max(20, lim)));
}
export function ramiakParts(w, h, t) {
  const W = Number(w) || 0, H = Number(h) || 0, T = Number(t) || 18;
  const fr = ramiakFrameWidth(W, H);
  const halfW = W / 2, halfH = H / 2;
  const bars = [
    { id: 'left', x: -halfW + fr / 2, y: 0, w: fr, h: H },
    { id: 'right', x: halfW - fr / 2, y: 0, w: fr, h: H },
    { id: 'top', x: 0, y: halfH - fr / 2, w: Math.max(0, W - 2 * fr), h: fr },
    { id: 'bottom', x: 0, y: -halfH + fr / 2, w: Math.max(0, W - 2 * fr), h: fr }
  ];
  const pw = Math.max(0, W - 2 * fr), ph = Math.max(0, H - 2 * fr);
  const pt = Math.min(RAMIAK_PANEL_T, Math.max(3, T - 4));
  return {
    frame: fr, recess: RAMIAK_RECESS, bevel: RAMIAK_BEVEL, panelT: pt, material: RAMIAK_PANEL_MAT,
    bars,
    panel: { w: pw, h: ph, t: pt, z: (T / 2 - RAMIAK_RECESS) - pt / 2 }
  };
}

export function milledMargin(w, h) {
  const m = Math.min(MILLED_MARGIN_MAX, Math.max(MILLED_MARGIN_MIN, Math.min(Number(w) || 0, Number(h) || 0) * 0.12));
  return Math.min(m, Math.min(w, h) * 0.3);
}
export function milledProfilePath(w, h, profile) {
  const W = Number(w) || 0, H = Number(h) || 0;
  const pr = normalizeFrontProfile(profile);
  const m = milledMargin(W, H);
  const hx = Math.max(1, W / 2 - m), hy = Math.max(1, H / 2 - m);
  const pts = [];
  if (pr === 'diamond') {
    const d = Math.max(1, Math.min(hx, hy));
    pts.push([0, d], [d, 0], [0, -d], [-d, 0]);
  } else if (pr === 'arch') {
    // prostokąt z półkolistym szczytem (łuk o promieniu hx)
    const r = Math.min(hx, Math.max(1, hy));
    const ySpring = Math.max(-hy, hy - r);
    pts.push([-hx, -hy], [hx, -hy], [hx, ySpring]);
    const N = 14;
    for (let i = 1; i < N; i++) {
      const a = (Math.PI * i) / N;
      pts.push([Math.cos(a) * hx, ySpring + Math.sin(a) * r]);
    }
    pts.push([-hx, ySpring]);
  } else {
    pts.push([-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]);
  }
  return pts;
}

