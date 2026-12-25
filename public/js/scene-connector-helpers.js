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
