// S476: cień kontaktowy (plama AO pod zabudową) — warstwa three (canvas → tekstura gradientowa).
// Czysta geometria w contact-shadow-data.js; tu tylko budowa siatki i synchronizacja grupy 'contact-shadows'.
// syncContactShadows(scene) wołane z buildSceneSteps (scene.js) — po każdym buildzie podmienia grupę.
import * as THREE from 'three';
import * as store from './store.js';
import { contactShadowSpecs, CONTACT_SHADOW_DEFAULTS } from './contact-shadow-data.js';
import { lightingPresetForScene } from './lighting-presets.js';

let shadowGroup = null;
const texCache = new Map();
const geoCache = new Map();

// Tekstura alfa: pełne cieniowanie pod obrysem, miękkie (smoothstep) wygaszenie na zewnątrz o `spread` mm.
function makeShadowTexture(w, d, spread) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const S = 96;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext && cv.getContext('2d');
  if (!ctx || typeof ctx.createImageData !== 'function') return null;
  const img = ctx.createImageData(S, S);
  const data = img && img.data;
  if (!data) return null;
  const halfW = w / 2, halfD = d / 2;
  const spanX = w + 2 * spread, spanZ = d + 2 * spread;
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const wx = ((px + 0.5) / S - 0.5) * spanX;
      const wz = ((py + 0.5) / S - 0.5) * spanZ;
      const ox = Math.max(0, Math.abs(wx) - halfW);
      const oz = Math.max(0, Math.abs(wz) - halfD);
      const t = 1 - Math.min(1, Math.sqrt(ox * ox + oz * oz) / spread);
      const a = t * t * (3 - 2 * t);
      const i = (py * S + px) * 4;
      data[i] = 255; data[i + 1] = 255; data[i + 2] = 255; data[i + 3] = Math.round(255 * a);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function clearContactShadows() {
  if (!shadowGroup) return;
  if (shadowGroup.parent) shadowGroup.parent.remove(shadowGroup);
  shadowGroup.traverse((o) => { if (o.isMesh && o.material) { if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose && m.dispose()); else if (o.material.dispose) o.material.dispose(); } });
  shadowGroup = null;
}

function contactShadowGroup() { return shadowGroup; }

export function syncContactShadows(scene, preset) {
  if (!scene || typeof scene.add !== 'function') return null;
  clearContactShadows();
  const elements = (store.state && store.state.elements) || [];
  const base = preset || lightingPresetForScene(store.state && store.state.name);
  const cs = Object.assign({}, CONTACT_SHADOW_DEFAULTS, (base && base.contactShadow) || {});
  const specs = contactShadowSpecs(elements, cs);
  if (!specs.length) return null;
  const strength = cs.strength != null ? cs.strength : 0.55;
  const g = new THREE.Group();
  g.name = 'contact-shadows';
  g.userData.contactShadow = true;
  for (const sp of specs) {
    const w = Math.max(20, sp.w), d = Math.max(20, sp.d);
    const key = Math.round(w) + 'x' + Math.round(d) + 'x' + cs.spread;
    let tex = texCache.get(key);
    if (tex === undefined) { tex = makeShadowTexture(w, d, cs.spread); texCache.set(key, tex); }
    if (!tex) continue;
    let geo = geoCache.get(key);
    if (!geo) { geo = new THREE.PlaneGeometry(w + 2 * cs.spread, d + 2 * cs.spread); geoCache.set(key, geo); }
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: Math.max(0, Math.min(1, strength * (sp.strength != null ? sp.strength : 1))),
      color: 0x140f0b, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(sp.x, 2.5, sp.z); // 2,5 mm nad podłogą — bez z-fightingu
    m.renderOrder = 2;
    m.userData.noCollide = true;
    m.userData.contactShadow = true;
    m.raycast = () => {}; // plama nie przeszkadza w pikowaniu elementów
    g.add(m);
  }
  if (!g.children.length) return null;
  scene.add(g);
  shadowGroup = g;
  return g;
}
