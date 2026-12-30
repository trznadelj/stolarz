import * as THREE from 'three';
import * as store from './store.js';
import { visualBox } from './scene-mesh-helpers.js';

export function makeTextSprite(text, color, k) {
  // Czytelny wymiar: wysokiej rozdzielczości tekst; wysokość w mm zależna od wielkości obiektu (k = 0.4..1).
  const str = String(text == null ? '' : text);
  const fontPx = 96, padX = 30, padY = 18;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = 'bold ' + fontPx + 'px Arial, sans-serif';
  const tw = Math.ceil(probe.measureText(str).width) || 120;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(64, tw + padX * 2);
  canvas.height = fontPx + padY * 2;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = (typeof color === 'number') ? ('#' + color.toString(16).padStart(6, '0')) : color;
  ctx.font = 'bold ' + fontPx + 'px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, canvas.width / 2, canvas.height / 2 + 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
  const hMm = 78 * (k == null ? 1 : k); // wysokość napisu w mm (mniejsza dla drobnych elementów, max 78 mm)
  sprite.scale.set(hMm * (canvas.width / canvas.height), hMm, 1);
  sprite.renderOrder = 1001;
  return sprite;
}

export function dimensionLine(p1, p2, label, labelPos, k, colorOverride) {
  const g = new THREE.Group();
  const color = colorOverride == null ? 0x3b82f6 : colorOverride; // S420: stonowane niebieskie wymiary zamiast czerwonych
  const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
  const len = p1.distanceTo(p2);
  const head = Math.min(40, len * 0.4);
  const bodyStart = p1.clone().addScaledVector(dir, head);
  const bodyEnd = p2.clone().addScaledVector(dir, -head);
  const lineMat = new THREE.LineBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true, opacity: 0.8 });
  const body = new THREE.Line(new THREE.BufferGeometry().setFromPoints([bodyStart, bodyEnd]), lineMat);
  body.renderOrder = 1000;
  g.add(body);
  const noDepth = (obj) => {
    obj.traverse((o) => {
      o.renderOrder = 1000;
      if (o.material) { o.material.depthTest = false; o.material.depthWrite = false; o.material.transparent = true; }
    });
    return obj;
  };
  g.add(noDepth(new THREE.ArrowHelper(dir.clone().negate(), p1.clone().addScaledVector(dir, head), head, color, head, head * 0.5)));
  g.add(noDepth(new THREE.ArrowHelper(dir, p2.clone().addScaledVector(dir, -head), head, color, head, head * 0.5)));
  const sprite = makeTextSprite(label, color, k);
  sprite.position.copy(labelPos);
  g.add(sprite);
  return g;
}

export function buildDimensionGroup(box) {
  const g = new THREE.Group();
  const min = box.min, max = box.max;
  const cx = (min.x + max.x) / 2, cy = (min.y + max.y) / 2, cz = (min.z + max.z) / 2;
  const off = 70;
  // skala napisów: czytelne w skali pokoju (78 mm × k, k = 1.0..2.2)
  const maxD = Math.max(max.x - min.x, max.y - min.y, max.z - min.z, 1);
  const k = Math.max(1.0, Math.min(2.2, maxD / 800));
  g.add(dimensionLine(new THREE.Vector3(min.x, min.y - off, cz), new THREE.Vector3(max.x, min.y - off, cz), Math.round(max.x - min.x) + ' mm', new THREE.Vector3(cx, min.y - off - 45, cz), k));
  g.add(dimensionLine(new THREE.Vector3(max.x + off, min.y, cz), new THREE.Vector3(max.x + off, max.y, cz), Math.round(max.y - min.y) + ' mm', new THREE.Vector3(max.x + off + 55, cy, cz), k));
  g.add(dimensionLine(new THREE.Vector3(min.x - off, cy, min.z), new THREE.Vector3(min.x - off, cy, max.z), Math.round(max.z - min.z) + ' mm', new THREE.Vector3(min.x - off - 55, cy, cz), k));
  // zawsze rysowane przed obiektem (od strony kamery), niezależnie od głębokości
  g.traverse((o) => { o.renderOrder = 1000; o.frustumCulled = false; });
  g.renderOrder = 1000;
  return g;
}

// Wymiary wszystkich mebli w rzucie — dobór osi zależny od widoku (góra: X+Z, przód: X+Y, bok: Z+Y, izo: X+Y+Z).
export function buildRoomDims(view) {
  const r = store.room || {};
  const w = r.width || 0, d = r.depth || 0, h = r.height || 2500;
  if (w <= 0 || d <= 0) return null;
  const g = new THREE.Group();
  const COL = 0x0d47a1;
  const k = 2.0;
  const y0 = 5;
  const t = (v) => String(Math.round(v));
  if (view === 'top' || view === 'iso') {
    g.add(dimensionLine(new THREE.Vector3(-w / 2, y0, -d / 2 - 220), new THREE.Vector3(w / 2, y0, -d / 2 - 220), t(w), new THREE.Vector3(0, y0, -d / 2 - 270), k, COL));
    g.add(dimensionLine(new THREE.Vector3(-w / 2 - 220, y0, -d / 2), new THREE.Vector3(-w / 2 - 220, y0, d / 2), t(d), new THREE.Vector3(-w / 2 - 270, y0, 0), k, COL));
  }
  if (view === 'front' || view === 'iso') {
    g.add(dimensionLine(new THREE.Vector3(-w / 2, y0, d / 2 + 220), new THREE.Vector3(w / 2, y0, d / 2 + 220), t(w), new THREE.Vector3(0, y0, d / 2 + 270), k, COL));
  }
  if (view === 'side' || view === 'iso') {
    g.add(dimensionLine(new THREE.Vector3(w / 2 + 260, y0, d / 2), new THREE.Vector3(w / 2 + 260, y0, -d / 2), t(d), new THREE.Vector3(w / 2 + 310, y0, 0), k, COL));
  }
  if (view !== 'top') {
    g.add(dimensionLine(new THREE.Vector3(-w / 2 - 260, 0, d / 2 + 220), new THREE.Vector3(-w / 2 - 260, h, d / 2 + 220), t(h), new THREE.Vector3(-w / 2 - 310, h / 2, d / 2 + 220), k, COL));
  }
  g.traverse((o) => { o.renderOrder = 1000; o.frustumCulled = false; });
  g.renderOrder = 1000;
  return g;
}

export function buildFurnitureDims(box, view) {
  const g = new THREE.Group();
  const min = box.min, max = box.max;
  const cx = (min.x + max.x) / 2, cy = (min.y + max.y) / 2, cz = (min.z + max.z) / 2;
  const w = max.x - min.x, h = max.y - min.y, d = max.z - min.z;
  const off = 55;
  const maxD = Math.max(w, h, d, 1);
  const k = Math.max(1.0, Math.min(2.0, maxD / 700)); // czytelne napisy w skali pomieszczenia
  const t = (v) => String(Math.round(v));
  const COL = 0x1558b0;
  const add = (p1, p2, label, lp) => g.add(dimensionLine(p1, p2, label, lp, k, COL));
  if (view === 'iso') {
    add(new THREE.Vector3(min.x, min.y - off, cz), new THREE.Vector3(max.x, min.y - off, cz), t(w), new THREE.Vector3(cx, min.y - off - 40, cz));
    add(new THREE.Vector3(max.x + off, min.y, cz), new THREE.Vector3(max.x + off, max.y, cz), t(h), new THREE.Vector3(max.x + off + 50, cy, cz));
    add(new THREE.Vector3(min.x - off, cy, min.z), new THREE.Vector3(min.x - off, cy, max.z), t(d), new THREE.Vector3(min.x - off - 50, cy, cz));
  } else if (view === 'top') {
    // widok z góry: szerokość (X) i głębokość (Z)
    add(new THREE.Vector3(min.x, max.y, max.z + off), new THREE.Vector3(max.x, max.y, max.z + off), t(w), new THREE.Vector3(cx, max.y, max.z + off + 45));
    add(new THREE.Vector3(max.x + off, max.y, min.z), new THREE.Vector3(max.x + off, max.y, max.z), t(d), new THREE.Vector3(max.x + off + 50, max.y, cz));
  } else if (view === 'front') {
    // widok z przodu: szerokość (X) i wysokość (Y)
    add(new THREE.Vector3(min.x, min.y - off, max.z + off), new THREE.Vector3(max.x, min.y - off, max.z + off), t(w), new THREE.Vector3(cx, min.y - off - 40, max.z + off));
    add(new THREE.Vector3(max.x + off, min.y, max.z + off), new THREE.Vector3(max.x + off, max.y, max.z + off), t(h), new THREE.Vector3(max.x + off + 50, cy, max.z + off));
  } else {
    // widok z boku: głębokość (Z) i wysokość (Y)
    add(new THREE.Vector3(max.x + off, min.y - off, min.z), new THREE.Vector3(max.x + off, min.y - off, max.z), t(d), new THREE.Vector3(max.x + off, min.y - off - 40, cz));
    add(new THREE.Vector3(max.x + off, min.y, max.z + off), new THREE.Vector3(max.x + off, max.y, max.z + off), t(h), new THREE.Vector3(max.x + off + 50, cy, max.z + off));
  }
  g.traverse((o) => { o.renderOrder = 1000; o.frustumCulled = false; });
  g.renderOrder = 1000;
  return g;
}

// S284: obrys bryły mebla + widoczność wymiarów (przeniesione z scene.js).
export function solidBox(ids, getEl, groups) {
  // Obrys bryły mebla z podanych elementów (bez okuć): tylko płyty/drzwi/szuflady/ramy.
  let box = null;
  (ids || []).forEach((id) => {
    const mel = getEl(id);
    if (!mel) return;
    if (['panel', 'door', 'drawer', 'frame'].indexOf(mel.type) < 0) return;
    const g = groups.get(id);
    if (!g) return;
    // S468: gabaryt z bryły bez pasków okleiny/okuć (dawniej setFromObject dawał +0.6/+0.8 mm: 901/801/419).
    const b = visualBox(g);
    if (!b || b.isEmpty()) return;
    box = box ? box.union(b) : b;
  });
  return box;
}

// Wymiary mebli widoczne tylko w trybie Ustawianie i w rzutach (izo/góra/przód/bok) — nie w perspektywie.
export function furnitureDimsVisible(store, view) {
  if (!store.showFurnitureDims || store.workMode !== 'furniture') return false;
  return ['iso', 'top', 'front', 'side'].indexOf(view) >= 0;
}
