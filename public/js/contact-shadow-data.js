// S476: cień kontaktowy (plama AO pod zabudową/meblem) — czysta geometria (bez three, testowalna w Node).
// Z elementów sceny składa bryły AABB w świecie (obrót Eulera XYZ jak w three) i wyznacza stopki grup
// stojących na podłodze (dolna krawędź ≤ maxFloorY): zabudowa kuchenna, szafy, sofy, łóżka, AGD wolnostojące.
// Wynik: lista prostokątów podłogowych (x, z, w, d) pod miękką gradientową plamę cienia w contact-shadow.js.

export const CONTACT_SHADOW_DEFAULTS = Object.freeze({
  spread: 70,      // mm rozmycia plamy wokół bryły (poza obrysem)
  minArea: 36000,  // mm² minimalna stopka (np. 190×190) — drobne nóżki/podkładki bez plamy
  minHeight: 240,  // mm minimalna wysokość bryły — cokoły, listwy, blaty, dywany bez plamy
  maxFloorY: 90    // mm dolna krawędź musi być przy podłodze (wiszące szafki, górne półki — nie)
});

const SOLID_TYPES = new Set(['panel', 'door', 'drawer', 'appliance', 'model', 'frame']);

function boxDims(el) {
  const w = Number(el.width) || 0;
  if (el.type === 'panel' || el.type === 'frame') return [w, Number(el.height) || 0, Number(el.thickness) || 0];
  if (el.type === 'door') return [w, Number(el.height) || 0, Number(el.thickness) || 0];
  if (el.type === 'drawer') return [w, Number(el.height) || 0, Number(el.depth) || 0];
  if (el.type === 'appliance') return [w, Number(el.height) || 0, Number(el.depth) || 0];
  if (el.type === 'model') return [w, Number(el.height) || 0, Number(el.depth) || 0];
  return [w, Number(el.height) || 0, Number(el.depth || el.thickness) || 0];
}

// AABB bryły elementu w świecie (mm): { minX, maxX, minY, maxY, minZ, maxZ }.
// Płyty/ drzwi/ szuflady/ AGD są wyśrodkowane w transform (y = środek); modele GLB stoją na transform.y.
export function elementBox(el) {
  if (!el || !el.transform || !SOLID_TYPES.has(el.type)) return null;
  if (el.light === true || el.hanging || el.flat) return null;
  const [w, h, d] = boxDims(el);
  if (!(w > 0) || !(h > 0) || !(d > 0)) return null;
  const t = el.transform;
  const x = Number(t.x) || 0, y = Number(t.y) || 0, z = Number(t.z) || 0;
  const rx = Number(t.rx) || 0, ry = Number(t.ry) || 0, rz = Number(t.rz) || 0;
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), e = Math.sin(ry), f2 = Math.cos(rz), g = Math.sin(rz);
  // macierz obrotu Eulera XYZ (three.js)
  const m11 = c * f2, m12 = -c * g, m13 = e;
  const m21 = a * g + b * e * f2, m22 = a * f2 - b * e * g, m23 = -b * c;
  const m31 = b * g - a * e * f2, m32 = b * f2 + a * e * g, m33 = a * c;
  const hx = w / 2, hz = d / 2;
  const y0 = el.type === 'model' ? 0 : -h / 2, y1 = el.type === 'model' ? h : h / 2;
  const xs = [-hx, hx], zs = [-hz, hz], ys = [y0, y1];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const lx of xs) for (const lz of zs) for (const ly of ys) {
    const wx = x + m11 * lx + m12 * ly + m13 * lz;
    const wy = y + m21 * lx + m22 * ly + m23 * lz;
    const wz = z + m31 * lx + m32 * ly + m33 * lz;
    if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
    if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

// Prostokąty cienia kontaktowego pod zabudową/meblami. Zwraca posortowane (największe pierwsze):
// [{ id, x, z, w, d, height, strength, spread }] — x/z = środek w mm, w/d = obrys, height = wysokość bryły.
export function contactShadowSpecs(elements, opts) {
  const o = Object.assign({}, CONTACT_SHADOW_DEFAULTS, opts || {});
  const groups = new Map();
  for (const el of (elements || [])) {
    if (!el || !el.transform || el.noShadow === true) continue;
    const box = elementBox(el);
    if (!box) continue;
    const key = el.groupId ? 'g:' + el.groupId : 's:' + (el.id || (groups.size + ':' + el.type));
    let g = groups.get(key);
    if (!g) { g = { id: el.groupId || el.id || key, boxes: [], top: -Infinity }; groups.set(key, g); }
    g.boxes.push(box);
    if (box.maxY > g.top) g.top = box.maxY;
  }
  const out = [];
  for (const g of groups.values()) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, floorMin = Infinity, floorTop = -Infinity;
    for (const b of g.boxes) {
      if (b.minY > o.maxFloorY) continue;
      if (b.minX < minX) minX = b.minX; if (b.maxX > maxX) maxX = b.maxX;
      if (b.minZ < minZ) minZ = b.minZ; if (b.maxZ > maxZ) maxZ = b.maxZ;
      if (b.minY < floorMin) floorMin = b.minY;
      if (b.maxY > floorTop) floorTop = b.maxY;
    }
    if (!Number.isFinite(minX)) continue;
    const w = maxX - minX, d = maxZ - minZ;
    const height = g.top - floorMin; // bryła stojąca na podłodze (także z elementami nad nią)
    if (w * d < o.minArea) continue;
    if (height < o.minHeight) continue;
    out.push({
      id: g.id,
      x: (minX + maxX) / 2, z: (minZ + maxZ) / 2,
      w, d, height,
      strength: o.strength != null ? o.strength : 1,
      spread: o.spread
    });
  }
  out.sort((a, b) => (b.w * b.d) - (a.w * a.d) || String(a.id).localeCompare(String(b.id)));
  return out;
}
