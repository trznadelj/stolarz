// S467: audyt wierceń do DRC — (a) pominięte kołki mimośrodu, (b) przycięte otwory „przelotowe” w krawędzi,
// (c) otwory za blisko krawędzi płyty (wg średnicy: web = odległość środka od krawędzi − Ø/2).
// Czysta logika (bez three.js/DOM) — wspólna dla DRC, panelu i BOM/CSV.
import { t } from './i18n.js';
import { computeDrilling, connectorHolesForPanel } from './drilling.js';
import { connectorSpec, DOWEL_SPEC, THROUGH_VARIANTS, throughVariant, throughLabel } from './connectors.js';

export const DRILL_EDGE_MIN_WEB = 2;         // min. materiału między obwodem otworu a krawędzią płyty (mm)
export const DRILL_CLIPPED_THROUGH_MAX = 70; // max głębokość przyciętego otworu przelotowego w krawędzi (mm)
export const THROUGH_EDGE_MAX = 70;          // S487: maks. głębokość otworu w krawędzi (limit wiercenia śruby przelotowej)

// S487: najkrótsza poprawna opcja dla przyciętego przelotu — najkrótszy wariant śruby, który sięga przez płytę
// (otwór w krawędzi = min(długość śruby, 70 mm) ≥ wymiar płyty − 1 mm); gdy żaden nie sięga → inny typ łącznika.
export function throughFixSuggestion(panelDim, currentVariantId) {
  const dim = Math.max(0, Math.round(Number(panelDim) || 0));
  const need = Math.max(0, dim - 1);
  const cur = throughVariant(currentVariantId);
  const curReach = Math.min(Number(cur.length) || 0, THROUGH_EDGE_MAX);
  const variants = THROUGH_VARIANTS.slice().sort((a, b) => a.length - b.length);
  const reachOf = (v) => Math.min(Number(v.length) || 0, THROUGH_EDGE_MAX);
  const pick = variants.find((v) => reachOf(v) >= need && reachOf(v) > curReach) || variants.find((v) => reachOf(v) >= need);
  if (pick) {
    const reach = reachOf(pick);
    return { kind: 'variant', variantId: pick.id, length: pick.length, reach, label: throughLabel(pick), dim };
  }
  return { kind: 'other', dim, maxReach: THROUGH_EDGE_MAX, alt: t('hw.confirmat') };
}

// S487: konkretny opis przyciętego przelotu: typ (np. „przelotowe M6×60 — 60 z 964 mm”), przeliczenie śruba vs płyta,
// najkrótsza poprawna opcja. Zwraca null, gdy otwór nie jest przycięty.
export function throughClippedInfo(c, p, h, spec) {
  if (!c || c.type !== 'through' || !p || !h || h.type !== 'through' || h.kind !== 'edge') return null;
  if (!(h.depth <= DRILL_CLIPPED_THROUGH_MAX + 0.01)) return null;
  const s = spec || connectorSpec(c);
  const dim = Math.round((h.edge === 'left' || h.edge === 'right') ? (Number(p.width) || 0) : (Number(p.height) || 0));
  if (dim <= h.depth + 1) return null; // krótka listwa: otwór faktycznie na wylot
  const depth = Math.round(h.depth);
  const typeName = throughLabel(c);
  const fix = throughFixSuggestion(dim, c.variant);
  const calc = vars(t('drc.throughCalc'), { len: s.length, dim });
  const hint = fix.kind === 'variant'
    ? vars(t('drc.throughFixVariant'), { type: fix.label, reach: fix.reach, dim })
    : vars(t('drc.throughFixOther'), { max: THROUGH_EDGE_MAX, dim, alt: fix.alt });
  const text = t('drc.throughClipped') + ': „' + c.name + '” — „' + p.name + '” (' + depth + ' mm z ' + dim + ' mm; ' + typeName + ' — ' + calc + '; ' + hint + ')';
  return { connectorId: c.id, connectorName: c.name, panelId: p.id, panelName: p.name, variantId: s.variantId, typeName, boltDia: s.boltDia, boltLen: s.length, depth, dim, calc, hint, fix, text };
}

// S487: wszystkie przycięte przeloty w projekcie (wspólne dla DRC, panelu połączeń, właściwości łącznika).
export function throughClippedFor(elements) {
  const els = Array.isArray(elements) ? elements.filter(Boolean) : [];
  const panels = els.filter((e) => e && e.type === 'panel' && !e.light);
  const out = [];
  for (const c of els) {
    if (!c || c.type !== 'through') continue;
    const spec = connectorSpec(c);
    for (const p of panels) {
      const hs = connectorHolesForPanel(p, [c]) || [];
      for (const h of hs) {
        const info = throughClippedInfo(c, p, h, spec);
        if (info) out.push(info);
      }
    }
  }
  return out;
}

// S487: zwięzła nota do panelu połączeń / właściwości: „przelotowe M6×60 — 60 z 964 mm (śruba 60 mm vs płyta 964 mm; …)”.
export function throughSummaryText(info) {
  if (!info) return '';
  return info.typeName + ' — ' + info.depth + ' z ' + info.dim + ' mm (' + info.calc + '; ' + info.hint + ')';
}

function vars(str, o) {
  let s = String(str == null ? '' : str);
  Object.keys(o || {}).forEach((k) => { s = s.split('{' + k + '}').join(String(o[k])); });
  return s;
}

function isGlassOrThin(p) {
  const tt = Number(p && p.thickness) || 18;
  const m = p && p.materialId;
  return m === 'm-glass4' || m === 'm-mirror' || tt < 8;
}

function countHolesMap(map) {
  let n = 0;
  Object.keys(map || {}).forEach((k) => {
    const d = map[k];
    if (!d) return;
    if (d.drawer) ['front', 'side1', 'side2', 'back', 'bottom'].forEach((key) => { if (Array.isArray(d.drawer[key])) n += d.drawer[key].length; });
    else if (Array.isArray(d.whole)) n += d.whole.length;
  });
  return n;
}

// Zwraca { issues, holes, warnings, counts: { holes, warnings, dowelMissing, dowelConnectors, throughClipped, nearEdge } }.
export function drillAudit(elements) {
  const els = Array.isArray(elements) ? elements.filter(Boolean) : [];
  const panels = els.filter((e) => e && e.type === 'panel' && !e.light);
  const issues = [];
  const counts = { holes: 0, dowelMissing: 0, dowelConnectors: 0, throughClipped: 0, nearEdge: 0 };
  let drillMap = {};
  try { drillMap = computeDrilling(els) || {}; } catch (e) { drillMap = {}; }
  counts.holes = countHolesMap(drillMap);

  // (a) mimośród Minifix: 2 kołki (otwór w licu płyty A + w krawędzi płyty B); brak choćby jednego = ciche pominięcie w wierceniach.
  for (const c of els) {
    if (!c || c.type !== 'eccentric') continue;
    let faceD = 0, edgeD = 0, any = false, panelA = null, panelB = null;
    for (const p of panels) {
      if (isGlassOrThin(p)) continue; // szkło/cieńsza płyta: osobne błędy DRC (drc.connGlass / camThinPanel)
      const hs = connectorHolesForPanel(p, [c]);
      if (!hs || !hs.length) continue;
      if (hs.some((h) => h && h.connId === c.id)) any = true;
      const fd = hs.filter((h) => h && h.type === 'dowel' && h.kind === 'face').length;
      const ed = hs.filter((h) => h && h.type === 'dowel' && h.kind === 'edge').length;
      if (fd > 0) { faceD += fd; panelA = p; }
      if (ed > 0) { edgeD += ed; panelB = p; }
    }
    const realized = Math.min(faceD, edgeD);
    const expected = (DOWEL_SPEC && DOWEL_SPEC.count) || 2;
    if (any && realized < expected) {
      const missing = expected - realized;
      counts.dowelMissing += missing;
      counts.dowelConnectors += 1;
      const where = (panelA ? ' — ' + panelA.name : '') + (panelB ? ' ↔ ' + panelB.name : '');
      issues.push({ kind: 'warning', elId: c.id, code: 'dowel', text: t('drc.dowelMissing') + ': „' + c.name + '” (' + realized + '/' + expected + where + ')' });
    }
  }

  // (b) połączenie przelotowe przycięte w krawędzi (S458: limit długości śruby) — śruba krótsza niż płyta, otwór ślepy.
  // S487: nazwa typu (przelotowe M6×60 — 60 z 964 mm), przeliczenie śruba vs płyta i najkrótsza poprawna opcja.
  throughClippedFor(els).forEach((info) => {
    counts.throughClipped += 1;
    issues.push({ kind: 'warning', elId: info.connectorId, code: 'through', text: info.text, meta: info });
  });

  // (c) otwory za blisko krawędzi płyty (wg średnicy) — audyt wierceń z computeDrilling (płyty i drzwi).
  for (const el of els) {
    if (!el || (el.type !== 'panel' && el.type !== 'door') || el.light || el.softPanel) continue;
    const d = drillMap[el.id];
    const holes = (d && Array.isArray(d.whole)) ? d.whole : null;
    if (!holes || !holes.length) continue;
    const w = Number(el.width) || 0, h = Number(el.height) || 0, th = Number(el.thickness) || 18;
    if (!w || !h) continue;
    let bad = 0, worst = Infinity, sample = null;
    for (const hole of holes) {
      if (!hole || hole.type === 'cutout' || hole.type === 'groove') continue;
      const dia = Number(hole.dia) || (Number(hole.r) ? Number(hole.r) * 2 : 0);
      if (!(dia > 0)) continue;
      let web;
      if (hole.side === 'edge') {
        // otwór w krawędzi: odstęp wzdłuż krawędzi + od lica (grubość)
        const lat = (hole.edge === 'left' || hole.edge === 'right') ? Math.min(hole.y, h - hole.y) : Math.min(hole.x, w - hole.x);
        const thick = th / 2 - Math.abs(Number(hole.z) || 0);
        web = Math.min(lat, thick) - dia / 2;
      } else {
        web = Math.min(hole.x, w - hole.x, hole.y, h - hole.y) - dia / 2;
      }
      if (Number.isFinite(web) && web < DRILL_EDGE_MIN_WEB) {
        bad += 1;
        if (web < worst) { worst = web; sample = { dia, side: hole.side || 'face' }; }
      }
    }
    if (bad > 0) {
      counts.nearEdge += bad;
      const sm = sample || {};
      issues.push({ kind: 'warning', elId: el.id, code: 'edge', text: t('drc.holeNearEdge') + ': „' + el.name + '” (' + bad + '×; ' + t('drc.holeNearEdgeWorst') + ' Ø' + Math.round(sm.dia || 0) + ', ' + Math.round((worst || 0) * 10) / 10 + ' mm)' });
    }
  }

  const warnings = issues.length;
  return {
    issues, holes: counts.holes, warnings,
    counts: Object.assign({ warnings }, counts)
  };
}

// Krótki tekst licznika (panel DRC / BOM): „Audyt wierceń: N otworów · M ostrzeżeń (kołki: a, przelotowe: b, krawędź: c)”.
export function drillAuditSummary(a) {
  const c = (a && a.counts) || {};
  return vars(t('drc.auditSummary'), { holes: c.holes || 0, warnings: c.warnings || 0, dowels: c.dowelMissing || 0, through: c.throughClipped || 0, edge: c.nearEdge || 0 });
}
