// hardware-small.js — drobne okucia meblowe (S161, Belmeb): kratki meblowe K-1/K-2/K-3,
// zamki meblowe Siso/GTV/Master, zatrzaski i odbojniki. Wspólne dane katalogowe + geometria 3D
// (używana w dekoracjach proceduralnych oraz w drzwiach w scene.js).
import * as THREE from 'three';

// ───────────────────────── Katalog ─────────────────────────
// Kratki meblowe (wpuszczane w drzwi szafki): okrągłe K-1/K-2 i prostokątna K-3.
export const GRILLE_TYPES = [
  { id: 'k1', labelKey: 'hw.grilleK1', short: 'K-1', shape: 'round', w: 64, h: 64, depth: 12, brand: 'Belmeb', sku: 'belmeb-grille-k1', priceKey: 'grilleK1' },
  { id: 'k2', labelKey: 'hw.grilleK2', short: 'K-2', shape: 'round', w: 100, h: 100, depth: 12, brand: 'Belmeb', sku: 'belmeb-grille-k2', priceKey: 'grilleK2' },
  { id: 'k3', labelKey: 'hw.grilleK3', short: 'K-3', shape: 'rect', w: 120, h: 80, depth: 12, brand: 'Belmeb', sku: 'belmeb-grille-k3', priceKey: 'grilleK3' }
];
export const GRILLE_IDS = GRILLE_TYPES.map((g) => g.id);

// Zamki meblowe (w drzwiach): Siso / GTV / Master.
export const LOCK_TYPES = [
  { id: 'siso', labelKey: 'hw.lockSiso', brand: 'Siso', sku: 'belmeb-lock-siso', priceKey: 'lockSiso' },
  { id: 'gtv', labelKey: 'hw.lockGtv', brand: 'GTV', sku: 'belmeb-lock-gtv', priceKey: 'lockGtv' },
  { id: 'master', labelKey: 'hw.lockMaster', brand: 'Master', sku: 'belmeb-lock-master', priceKey: 'lockMaster' }
];
export const LOCK_IDS = LOCK_TYPES.map((l) => l.id);

// Zatrzaski i odbojniki (drobne okucia drzwi).
export const LATCH_SKU = 'belmeb-latch';
export const BUMPER_SKU = 'belmeb-bumper';
export const BUMPER_PER_DOOR = 2; // dwa odbojniki (góra/dół) na skrzydło

export function normalizeGrille(v) {
  const s = String(v == null ? '' : v).toLowerCase();
  return GRILLE_IDS.indexOf(s) >= 0 ? s : '';
}
export function grilleTypeById(id) {
  const k = normalizeGrille(id);
  return GRILLE_TYPES.find((g) => g.id === k) || null;
}
export function grilleDims(id) {
  const g = grilleTypeById(id) || GRILLE_TYPES[0];
  return { width: g.w, height: g.h, depth: g.depth };
}
export function normalizeDoorLock(v) {
  const s = String(v == null ? '' : v).toLowerCase();
  return LOCK_IDS.indexOf(s) >= 0 ? s : '';
}
export function lockTypeById(id) {
  const k = normalizeDoorLock(id);
  return LOCK_TYPES.find((l) => l.id === k) || null;
}
// Mapa cena->SKU dla fitting-skus.js (jedno źródło kodów).
export function hardwareSmallSku(priceKey) {
  const g = GRILLE_TYPES.find((x) => x.priceKey === priceKey);
  if (g) return g.sku;
  const l = LOCK_TYPES.find((x) => x.priceKey === priceKey);
  if (l) return l.sku;
  if (priceKey === 'latch') return LATCH_SKU;
  if (priceKey === 'bumper') return BUMPER_SKU;
  return '';
}

function smoothMat(color, rough, metal, extra) {
  return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: rough, metalness: metal }, extra || {}));
}

// ───────────────────────── Geometria: kratka meblowa ─────────────────────────
// Zwraca grupę wycentrowaną w (0,0,0), przód +z (lico drzwi/przedmiotu), głębokość wzdłuż osi Z.
// Części mają userData.grillePart: 'frame' | 'back' | 'slat'.
export function buildCabinetGrille(type, opts) {
  const gType = normalizeGrille(type) || 'k1';
  const def = grilleTypeById(gType) || GRILLE_TYPES[0];
  const o = opts || {};
  const W = Math.max(24, Number(o.width) || def.w);
  const H = Math.max(24, Number(o.height) || def.h);
  const D = Math.max(4, Number(o.depth) || def.depth);
  const grp = new THREE.Group();
  grp.userData.grilleType = gType;
  grp.userData.grilleShape = def.shape;
  const frameM = smoothMat(0xf3f2ee, 0.5, 0.04);
  const frameShadeM = smoothMat(0xdcdad3, 0.55, 0.05);
  const slatM = smoothMat(0xe7e6e1, 0.52, 0.05);
  const darkM = smoothMat(0x1d2025, 0.85, 0.05);
  const add = (mesh, part) => { mesh.userData.grillePart = part; mesh.castShadow = true; mesh.receiveShadow = true; grp.add(mesh); return mesh; };
  if (def.shape === 'round') {
    const R = Math.min(W, H) / 2;
    const tube = Math.max(2.2, R * 0.13);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(Math.max(1, R - tube), tube, 10, 36), frameM);
    bezel.position.z = D / 2 - tube * 0.65;
    add(bezel, 'frame');
    // ciemne tło kanału
    const back = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(1, R - tube * 1.5), Math.max(1, R - tube * 1.5), 1.4, 32), darkM);
    back.rotation.x = Math.PI / 2;
    back.position.z = -D / 2 + 0.8;
    add(back, 'back');
    // żaluzja: poziome listewki przycięte do koła
    const slatN = Math.max(4, Math.round((H * 0.72) / 12));
    const innerR = Math.max(2, R - tube * 1.3);
    for (let i = 0; i < slatN; i++) {
      const y = slatN > 1 ? (-innerR + (2 * innerR) * i / (slatN - 1)) : 0;
      const half = Math.sqrt(Math.max(0.01, innerR * innerR - y * y));
      const sl = new THREE.Mesh(new THREE.BoxGeometry(Math.max(2, half * 2 * 0.92), 2.4, Math.max(2, D * 0.5)), slatM);
      sl.position.set(0, y, D * 0.06);
      sl.rotation.x = -0.55;
      add(sl, 'slat');
    }
  } else {
    const ft = Math.max(4, Math.min(W, H) * 0.11);
    const fz = D / 2 - Math.min(4, D * 0.3);
    const mkB = (bw, bh, bd, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m); b.position.set(x, y, z); return b; };
    add(mkB(W, ft, Math.max(3, D * 0.55), frameM, 0, H / 2 - ft / 2, fz - 1), 'frame');
    add(mkB(W, ft, Math.max(3, D * 0.55), frameM, 0, -H / 2 + ft / 2, fz - 1), 'frame');
    add(mkB(ft, Math.max(2, H - 2 * ft), Math.max(3, D * 0.55), frameShadeM, -W / 2 + ft / 2, 0, fz - 1), 'frame');
    add(mkB(ft, Math.max(2, H - 2 * ft), Math.max(3, D * 0.55), frameShadeM, W / 2 - ft / 2, 0, fz - 1), 'frame');
    add(mkB(Math.max(2, W - 2 * ft), Math.max(2, H - 2 * ft), 1.4, darkM, 0, 0, -D / 2 + 0.8), 'back');
    const innerH = Math.max(8, H - 2 * ft - 6);
    const innerW = Math.max(8, W - 2 * ft - 6);
    const slatN = Math.max(4, Math.round(innerH / 11));
    for (let i = 0; i < slatN; i++) {
      const y = slatN > 1 ? -innerH / 2 + innerH * i / (slatN - 1) : 0;
      const sl = new THREE.Mesh(new THREE.BoxGeometry(innerW, 2.4, Math.max(2, D * 0.5)), slatM);
      sl.position.set(0, y, D * 0.06);
      sl.rotation.x = -0.55;
      add(sl, 'slat');
    }
  }
  return grp;
}

// ───────────────────────── Geometria: zamek meblowy ─────────────────────────
// Wkładka z kołnierzem, bęben z dziurką na klucz i kluczyk; przód +z, osadzone na licu drzwi (z≈0).
export function buildLockGroup(lockId) {
  const def = lockTypeById(lockId) || LOCK_TYPES[0];
  const grp = new THREE.Group();
  grp.userData.lockId = def.id;
  const brass = smoothMat(0xc9a24a, 0.34, 0.82);
  const nickel = smoothMat(0xc9ced3, 0.28, 0.88);
  const dark = smoothMat(0x15171b, 0.8, 0.2);
  const keyM = def.id === 'master' ? nickel : brass;
  const add = (mesh, part) => { mesh.userData.hardwarePart = part; mesh.castShadow = true; mesh.receiveShadow = true; grp.add(mesh); return mesh; };
  // kołnierz (tarcza) przy licu
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 3, 24), def.id === 'gtv' ? nickel : brass);
  flange.rotation.x = Math.PI / 2;
  flange.position.z = 1.2;
  add(flange, 'lock');
  // bęben
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 5, 20), nickel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = 3.4;
  add(barrel, 'lock');
  // dziurka na klucz
  const hole = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6.5, 1.4), dark);
  hole.position.z = 6.2;
  add(hole, 'keyhole');
  // kluczyk włożony w zamek (główka + kółko)
  const keyHead = new THREE.Mesh(new THREE.BoxGeometry(7.5, 15, 3.2), keyM);
  keyHead.position.set(0, -3, 9.5);
  keyHead.rotation.z = 0.18;
  add(keyHead, 'key');
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6.5, 1.4, 8, 20), keyM);
  ring.position.set(1.4, -12.5, 9.5);
  add(ring, 'key');
  return grp;
}

// ───────────────────────── Drzwi: grille/zamki/zatrzaski/odbojniki ─────────────────────────
// Dodaje drobne okucia do siatki drzwi (panel, lokalnie: środek płyty w (0,0,0), przód +z).
// Zwraca grupę okuć albo null, gdy drzwi nie mają żadnych drobnych okuć.
export function addDoorHardware(panel, el, opts) {
  if (!panel || !el || el.type !== 'door') return null;
  const w = Number(el.width) || 0, h = Number(el.height) || 0, t = Number(el.thickness) || 18;
  if (!(w > 0 && h > 0)) return null;
  const o = opts || {};
  const root = new THREE.Group();
  root.userData.hardwareSmall = true;
  const hingeSign = el.hingeSide === 'right' ? 1 : -1;
  const freeX = -hingeSign * (w / 2 - 42);
  const clampY = (y, half) => Math.max(-h / 2 + half, Math.min(h / 2 - half, y));

  // Wentylacja: kratka meblowa K-1/K-2/K-3 wpuszczona w lico drzwi
  const gType = normalizeGrille(el.ventGrille);
  if (gType) {
    const gd = grilleTypeById(gType);
    const gg = buildCabinetGrille(gType, { width: gd.w, height: gd.h, depth: gd.depth });
    const half = Math.min(gd.h / 2, h / 2);
    const gy = clampY(h * 0.18, Math.min(gd.h / 2 + 10, h / 2));
    gg.position.set(0, gy, t / 2 + 1.2 - gd.depth / 2);
    gg.userData.hardwarePart = 'grille';
    root.add(gg);
  }

  // Zamek meblowy z kluczykiem
  const lockId = normalizeDoorLock(el.doorLock);
  if (lockId) {
    const lg = buildLockGroup(lockId);
    const ly = clampY(-h * 0.05 + 100, 40);
    lg.position.set(freeX, ly, t / 2);
    lg.userData.hardwarePart = 'lock';
    root.add(lg);
  }

  // Odbojniki (2 szt. na skrzydło — góra i dół, od strony wewnętrznej)
  if (el.bumpers) {
    const sil = smoothMat(0xd9d4c8, 0.92, 0.01, { transparent: true, opacity: 0.9 });
    for (const sy of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 3.2, 14), sil);
      pad.rotation.x = Math.PI / 2;
      pad.position.set(freeX, sy * (h / 2 - 45), -t / 2 - 1.6);
      pad.castShadow = true; pad.receiveShadow = true;
      pad.userData.hardwarePart = 'bumper';
      root.add(pad);
    }
  }

  // Zatrzask magnetyczny/rolkowy (od strony wewnętrznej, przy krawędzi swobodnej)
  if (el.latch) {
    const bodyM = smoothMat(0x2f343a, 0.5, 0.45);
    const rollerM = smoothMat(0xc4c9ce, 0.3, 0.85);
    const body = new THREE.Mesh(new THREE.BoxGeometry(16, 28, 6), bodyM);
    body.position.set(freeX, clampY(h * 0.3, 30), -t / 2 - 3);
    body.castShadow = true; body.receiveShadow = true;
    body.userData.hardwarePart = 'latch';
    root.add(body);
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 12, 14), rollerM);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(freeX, clampY(h * 0.3, 30), -t / 2 - 7);
    roller.castShadow = true;
    roller.userData.hardwarePart = 'latch';
    root.add(roller);
  }

  if (!root.children.length) return null;
  root.userData.hardwareParts = { grille: gType || '', lock: lockId || '', bumpers: el.bumpers ? BUMPER_PER_DOOR : 0, latch: el.latch ? 1 : 0 };
  root.traverse((m) => { if (m.isMesh) { m.userData.isHardware = true; m.userData.noCollide = true; } });
  panel.add(root);
  return root;
}

// Pomocnicza lista opcji do panelu właściwości (drzwi / szafka).
export function doorHardwareParams(params) {
  const p = params || {};
  return {
    ventGrille: normalizeGrille(p.ventGrille),
    doorLock: normalizeDoorLock(p.doorLock),
    bumpers: !!p.bumpers,
    latch: !!p.latch
  };
}
