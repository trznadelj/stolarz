import * as THREE from 'three';
import { t as i18nText } from './i18n.js';

// S339: rysunek magnesu (podswietlona linia + punkt + etykieta "0 mm / przylega").
export function createMagnetGuide(scene) {
  const group = new THREE.Group();
  group.renderOrder = 1995;
  const lines = [];
  for (let i = 0; i < 3; i++) {
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0x37d67a, transparent: true, opacity: 0.98, depthTest: false, depthWrite: false })
    );
    line.renderOrder = 1996;
    line.visible = false;
    group.add(line);
    lines.push(line);
  }
  const dots = [];
  for (let i = 0; i < 3; i++) {
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 1, depthTest: false, depthWrite: false })
    );
    dot.renderOrder = 1997;
    dot.visible = false;
    group.add(dot);
    dots.push(dot);
  }
  group.visible = false;
  scene.add(group);
  let label = null;

  function ensureLabel(wrap) {
    if (label) return label;
    if (typeof document === 'undefined') return null;
    label = document.createElement('div');
    label.id = 'magnet-guide-label';
    label.style.cssText = 'position:absolute;z-index:9999;pointer-events:none;background:rgba(16,17,21,.92);color:#37d67a;border:1px solid rgba(55,214,122,.6);border-radius:6px;padding:3px 8px;font:600 12px system-ui;white-space:nowrap;transform:translate(-50%,-150%);display:none';
    (wrap || document.body).appendChild(label);
    return label;
  }

  function update(guides, snap, e, wrap) {
    const flush = !!(snap && snap.contact);
    const color = flush ? 0x37d67a : 0x4fc3f7;
    const hex = flush ? '#37d67a' : '#4fc3f7';
    lines.forEach((line, i) => {
      const g = guides && guides.lines ? guides.lines[i] : null;
      if (!g) { line.visible = false; return; }
      line.geometry.setFromPoints([
        new THREE.Vector3(g.from.x, g.from.y, g.from.z),
        new THREE.Vector3(g.to.x, g.to.y, g.to.z)
      ]);
      line.material.color.setHex(color);
      line.visible = true;
    });
    dots.forEach((dot, i) => {
      const p = guides && guides.points ? guides.points[i] : null;
      if (!p) { dot.visible = false; return; }
      dot.position.set(p.x, p.y, p.z);
      dot.scale.setScalar(5);
      dot.visible = true;
    });
    group.visible = true;
    const l = ensureLabel(wrap);
    if (l) {
      l.textContent = i18nText((snap && snap.labelKey) || 'snap.magnetAlign');
      l.style.color = hex;
      l.style.borderColor = flush ? 'rgba(55,214,122,.6)' : 'rgba(79,195,247,.6)';
      if (e) {
        const r = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0 };
        l.style.left = (e.clientX - r.left) + 'px';
        l.style.top = (e.clientY - r.top) + 'px';
      }
      l.style.display = 'block';
    }
  }

  function hide() {
    group.visible = false;
    if (label && label.style.display !== 'none') label.style.display = 'none';
  }

  return { update, hide, group };
}
