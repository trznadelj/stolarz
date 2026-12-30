// S458: pary płyt dla łączników — przypisanie panelIds przy generowaniu szablonów (lista „Połączenia”) oraz
// wnioskowanie po geometrii (dla starszych szkiców bez panelIds) z wierceń (płyta A = lico, płyta B = krawędź).
import { isConnType } from './connectors.js';
import { connectorHolesForPanel } from './drilling.js';

export function inferConnectorPanels(c, elements) {
  const out = [];
  if (!c || !isConnType(c.type)) return out;
  let aId = null, bId = null;
  for (const p of elements || []) {
    if (!p || p.type !== 'panel' || p.light) continue;
    const hs = connectorHolesForPanel(p, [c]);
    if (!hs || !hs.length) continue;
    let isA = false, isB = false;
    for (const h of hs) {
      if (!h) continue;
      if (h.kind === 'face') isA = true;
      if (h.kind === 'edge' || h.kind === 'tunnel') isB = true;
    }
    if (isA && !aId) aId = p.id;
    if (isB && !bId) bId = p.id;
  }
  if (aId) out.push(aId);
  if (bId && bId !== aId) out.push(bId);
  return out;
}

export function assignConnectorPanelIds(els) {
  for (const e of els || []) {
    if (!e || !isConnType(e.type)) continue;
    if (Array.isArray(e.panelIds) && e.panelIds.length) continue;
    const ids = inferConnectorPanels(e, els);
    if (ids.length) e.panelIds = ids;
  }
  return els;
}
