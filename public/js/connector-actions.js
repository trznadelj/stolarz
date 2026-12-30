// S451/S453: wspólna zmiana typu połączenia (konfirmat ↔ mimośród ↔ przelotowe) i wariantu + akcje dla listy zestawu.
// Zachowuje położenie/obrót łącznika (druga strona złącza wyliczana jest geometrycznie w computeDrilling).
import * as store from './store.js';
import {
  isConnType, normalizeConnType, connectionName,
  ECCENTRIC_VARIANTS, THROUGH_VARIANTS, DEFAULT_ECCENTRIC_VARIANT, DEFAULT_THROUGH_VARIANT
} from './connectors.js';
import { connectorHolesForPanel } from './drilling.js';
import { inferConnectorPanels } from './connector-pairs.js';

// Następny typ dla szybkiego przełącznika (konfirmat ↔ mimośród; przelotowe → konfirmat).
export function nextConnectorType(type) {
  const t = normalizeConnType(type);
  return t === 'confirmat' ? 'eccentric' : 'confirmat';
}

export function connectorVariantFor(type, variant) {
  if (type === 'eccentric') return (variant && ECCENTRIC_VARIANTS.some((v) => v.id === variant)) ? variant : DEFAULT_ECCENTRIC_VARIANT;
  if (type === 'through') return (variant && THROUGH_VARIANTS.some((v) => v.id === variant)) ? variant : DEFAULT_THROUGH_VARIANT;
  return undefined;
}

// Zmiana typu łącznika: aktualizuje typ, sensowny wariant i nazwę; undo tylko gdy coś się zmieniło.
export function setConnectorType(el, type, opts) {
  if (!el || !isConnType(el.type)) return false;
  const nt = normalizeConnType(type);
  if (el.type === nt) return false;
  const o = opts || {};
  if (!o.noUndo) store.pushUndo(o.undoLabel || 'Zmiana typu połączenia');
  el.type = nt;
  const v = connectorVariantFor(nt, el.variant);
  if (v) el.variant = v; else delete el.variant;
  el.name = connectionName(nt, el.variant);
  return true;
}

// S453: łączniki danego zestawu (grupy) do listy „Połączenia (N)” w panelu właściwości.
export function groupConnectors(elements, groupId) {
  return (elements || []).filter((e) => e && e.groupId === groupId && isConnType(e.type));
}

// S453: zbiorcza zmiana typu wszystkich łączników zestawu (jeden undo). Zwraca liczbę zmienionych.
export function setGroupConnectorsType(connectors, type, opts) {
  const nt = normalizeConnType(type);
  const list = (connectors || []).filter((c) => c && isConnType(c.type) && c.type !== nt);
  if (!list.length) return 0;
  const o = opts || {};
  if (!o.noUndo) store.pushUndo(o.undoLabel || 'Zmiana typu połączenia');
  list.forEach((c) => setConnectorType(c, nt, { noUndo: true }));
  return list.length;
}

// S458: pary płyt łącznika — panelIds z elementu albo wnioskowane z geometrii (starsze szkice/szablony).
export function connectorPairIds(c, elements) {
  if (!c || !isConnType(c.type)) return [];
  if (Array.isArray(c.panelIds) && c.panelIds.length) return c.panelIds.filter(Boolean);
  return inferConnectorPanels(c, elements);
}

// S458: ile kołków mimośrodu (z 2 na łącznik) nie zmieści się przy krawędzi płyty — wiercenia po cichu je pomijają.
// Zwraca liczbę brakujących kołków dla podanych łączników po zmianie na mimośród (lub już mimośrodowych).
export function missingEccentricDowels(connectors, elements) {
  let missing = 0;
  for (const c of connectors || []) {
    if (!c || !isConnType(c.type)) continue;
    const probe = { id: c.id, type: 'eccentric', variant: c.type === 'eccentric' ? c.variant : DEFAULT_ECCENTRIC_VARIANT, transform: c.transform };
    let faceD = 0, edgeD = 0;
    for (const p of elements || []) {
      if (!p || p.type !== 'panel' || p.light) continue;
      const hs = connectorHolesForPanel(p, [probe]);
      let f = 0, e = 0;
      for (const h of hs) {
        if (h && h.type === 'dowel' && h.kind === 'face') f++;
        if (h && h.type === 'dowel' && h.kind === 'edge') e++;
      }
      if (f > faceD) faceD = f;
      if (e > edgeD) edgeD = e;
    }
    if (faceD > 0 || edgeD > 0) missing += Math.max(0, 2 - Math.min(faceD, edgeD));
  }
  return missing;
}

// Zmiana wariantu (rozmiaru) łącznika; confirmat nie ma wariantu.
export function setConnectorVariant(el, variant, opts) {
  if (!el || !isConnType(el.type) || el.type === 'confirmat') return false;
  const nv = connectorVariantFor(el.type, variant);
  if (!nv || el.variant === nv) return false;
  const o = opts || {};
  if (!o.noUndo) store.pushUndo(o.undoLabel || 'Zmiana rozmiaru połączenia');
  el.variant = nv;
  el.name = connectionName(el.type, nv);
  return true;
}
