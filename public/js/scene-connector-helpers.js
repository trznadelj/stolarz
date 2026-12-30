import * as THREE from 'three';

// S284: przypięcie łączników do płyt (wycięte z scene.js).
// Czy środek łącznika leży wewnątrz bryły płyty (z małym luzem) — do wykrycia, że jest przypięty.
export function connectorInPanel(cpos, p) {
  const w = p.width || 0, h = p.height || 0, t = p.thickness || 18;
  if (!w || !h) return false;
  const Pq = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.transform.rx || 0, p.transform.ry || 0, p.transform.rz || 0, 'XYZ'));
  const PinvQ = Pq.clone().invert();
  const ppos = new THREE.Vector3(p.transform.x || 0, p.transform.y || 0, p.transform.z || 0);
  const cLocal = cpos.clone().sub(ppos).applyQuaternion(PinvQ);
  const tol = 2;
  return Math.abs(cLocal.x) <= w / 2 + tol && Math.abs(cLocal.y) <= h / 2 + tol && Math.abs(cLocal.z) <= t / 2 + tol;
}

// Ustala, które łączniki są przypięte do płyty (środek wewnątrz płyty); pozostałe to "pływające".
export function computeConnectorAttachments(elements, isConnectorType, attachedConnectors) {
  attachedConnectors.clear();
  const panels = elements.filter((e) => e.type === 'panel' || e.type === 'door');
  elements.forEach((c) => {
    if (!isConnectorType(c.type)) return;
    const cpos = new THREE.Vector3(c.transform.x || 0, c.transform.y || 0, c.transform.z || 0);
    for (const p of panels) {
      if (connectorInPanel(cpos, p)) { attachedConnectors.add(c.id); break; }
    }
  });
}

// S337: przezroczystość łącznika w X-ray. 'all' = wszystkie (wybrany łącznik wyróżniony, reszta przygaszona),
// 'selected' = tylko wybrane, typ = tylko łączniki danego typu. 0.12 = przygaszony (nie znika całkiem).
export const XRAY_CONN_DIM = 0.12;
export function xrayConnFactor(mode, el, selectedConnIds) {
  const m = (mode === 'selected' || mode === 'confirmat' || mode === 'eccentric' || mode === 'through') ? mode : 'all';
  if (!el) return 1;
  let sel = selectedConnIds;
  if (sel && !(typeof sel.has === 'function')) { try { sel = new Set(sel); } catch (e) { sel = null; } }
  if (m === 'selected' || m === 'confirmat' || m === 'eccentric' || m === 'through') {
    const hit = m === 'selected' ? !!(sel && sel.has(el.id)) : el.type === m;
    return hit ? 1 : XRAY_CONN_DIM;
  }
  if (sel && sel.size > 0) return sel.has(el.id) ? 1 : XRAY_CONN_DIM;
  return 1;
}

let xrayConnFilterMode = 'all';
export function normalizeXrayConnFilter(mode) {
  return (mode === 'selected' || mode === 'confirmat' || mode === 'eccentric' || mode === 'through') ? mode : 'all';
}
export function setXrayConnFilterMode(mode) { xrayConnFilterMode = normalizeXrayConnFilter(mode); return xrayConnFilterMode; }
export function getXrayConnFilterMode() { return xrayConnFilterMode; }
// S337: przygasza w X-ray łączniki spoza filtra (materiały X-ray są per-mesh, więc można zmieniać opacity).
export function applyXrayConnHighlightImpl(meshes, store, isConnType, vrMode) {
  const on = !!(store.xray && !vrMode);
  const sel = new Set();
  if (on) {
    [store.selectedId].concat(store.multiSelect || []).forEach((id) => {
      const e = id ? store.getEl(id) : null;
      if (e && isConnType(e.type)) sel.add(id);
    });
  }
  (meshes || []).forEach((m) => {
    const mat = m.material;
    if (!mat || !mat.userData || !mat.userData.isXrayConn) return;
    const el = store.getEl(m.userData.elId);
    const f = on && el ? xrayConnFactor(xrayConnFilterMode, el, sel) : 1;
    if (mat.opacity !== f) mat.opacity = f;
  });
}
