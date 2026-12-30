// S399: otoczenie za oknem w aplikacji (app-side S386) + mniej kryjące szyby.
// Kopuła nieba używa wspólnej tekstury S383 (skyGradientTexture) — bez dublowania canvasu.
// Drzewa, krzewy, płot i bryły zabudowy w oddali są deterministyczne (hash) i lekkie (proste materiały).
import * as THREE from 'three';
import { skyGradientTexture } from './scene-env-helpers.js';
import { EXTERIOR_BACKDROP, backdropSpec, buildBackdropTexture } from './exterior-backdrop.js'; // S522: panorama 2D za oknem (canvas w osobnym module)
export { EXTERIOR_BACKDROP, backdropSpec, buildBackdropTexture };

export const SKY_DOME_RADIUS = 150000;
export const EXTERIOR_DAY_SKY = 0xffffff;
export const EXTERIOR_NIGHT_SKY = 0x2a3958;
export const EXTERIOR_DAY_GROUND = 0x829b6f;
export const EXTERIOR_NIGHT_GROUND = 0x1e2a22;
export const GLASS_COLOR = 0xcfe7f2;
export const GLASS_ROUGHNESS = 0.05;
export const GLASS_OPACITY = 0.14;
export const ROOF_GLASS_OPACITY = 0.14;
export const EXTERIOR_COUNTS = Object.freeze({ trees: 12, bushes: 10, buildings: 6 });
export const GROUND_Y = -1; // S401: grunt za oknem na poziomie podłogi pokoju (podłoga y≈-0.5), bez „przepaści” za oknem

// S386: szyby mniej kryjące (widok za oknem).
export function makeWindowGlassMaterial() {
  return new THREE.MeshStandardMaterial({ color: GLASS_COLOR, roughness: GLASS_ROUGHNESS, metalness: 0.0, transparent: true, opacity: GLASS_OPACITY, depthWrite: false });
}
export function makeRoofGlassMaterial() {
  return new THREE.MeshStandardMaterial({ color: GLASS_COLOR, roughness: GLASS_ROUGHNESS, metalness: 0.0, transparent: true, opacity: ROOF_GLASS_OPACITY, depthWrite: false });
}

function tRand(n) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }

// Deterministyczny układ otoczenia (czysta funkcja — testowalna bez sceny).
export function exteriorLayout(room) {
  const rw = ((room && room.width) || 4200) / 2;
  const rd = ((room && room.depth) || 4000) / 2;
  const trees = [];
  for (let i = 0; i < EXTERIOR_COUNTS.trees; i++) {
    const a = i * 2.39996 + tRand(i) * 0.5;
    const r = 8500 + tRand(i + 20) * 6500;
    let x = r * Math.cos(a), z = r * Math.sin(a);
    if (Math.abs(x) < rw + 2200 && Math.abs(z) < rd + 2200) { x += x >= 0 ? 3200 : -3200; z += z >= 0 ? 3200 : -3200; }
    const h = 2800 + tRand(i + 40) * 2200;
    const foliage = [];
    for (let k = 0; k < 3; k++) {
      const r0 = (900 + tRand(i * 7 + k) * 700) * (k === 0 ? 1 : 0.7);
      foliage.push({ k, dx: (tRand(i + k * 11) - 0.5) * 700, dz: (tRand(i + k * 17) - 0.5) * 700, r: r0, mat: (i + k) % 4 });
    }
    trees.push({ x, z, h, foliage });
  }
  const bushes = [];
  for (let i = 0; i < EXTERIOR_COUNTS.bushes; i++) {
    const a = i * 1.31 + 0.4;
    const r = 3800 + tRand(i + 60) * 2600;
    const x = r * Math.cos(a), z = r * Math.sin(a);
    if (Math.abs(x) < rw + 1300 && Math.abs(z) < rd + 1300) continue;
    bushes.push({ x, z, sc: 420 + tRand(i + 70) * 380, mat: i % 4 });
  }
  const fence = { fx: rw + 2500, fz: rd + 2700, rails: [250, 540, 830, 1120], barH: 220, barT: 45 };
  const buildings = [];
  for (let i = 0; i < EXTERIOR_COUNTS.buildings; i++) {
    const a = i * 1.047 + 0.3;
    const r = 58000 + tRand(i + 90) * 28000;
    const w = 12000 + tRand(i + 100) * 10000, d = 8000 + tRand(i + 110) * 6000, h = 8000 + tRand(i + 120) * 11000;
    buildings.push({ x: r * Math.cos(a), z: r * Math.sin(a), w, d, h, rot: -a, mat: i % 4 });
  }
  return { rw, rd, trees, bushes, fence, buildings };
}

// Drzewa, krzewy, płot i bryły w oddali — proste materiały, mało obiektów.
export function buildExteriorEnv(room) {
  const L = exteriorLayout(room);
  const group = new THREE.Group();
  group.name = 'exterior-env';
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.9 });
  const leafMats = [0x4a7a3a, 0x3f6b33, 0x558544, 0x38602f].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }));
  const geoTrunk = new THREE.CylinderGeometry(110, 150, 1, 8); geoTrunk.translate(0, 0.5, 0);
  const geoLeaf = new THREE.IcosahedronGeometry(1, 1);
  L.trees.forEach((t) => {
    const trunk = new THREE.Mesh(geoTrunk, trunkMat); trunk.position.set(t.x, GROUND_Y, t.z); trunk.scale.set(1, t.h, 1); group.add(trunk);
    t.foliage.forEach((f) => {
      const leaf = new THREE.Mesh(geoLeaf, leafMats[f.mat % leafMats.length]);
      leaf.position.set(t.x + f.dx, GROUND_Y + t.h - 500 + f.k * 480, t.z + f.dz);
      leaf.scale.set(f.r, f.r * 0.95, f.r); group.add(leaf);
    });
  });
  L.bushes.forEach((b) => {
    const m = new THREE.Mesh(geoLeaf, leafMats[b.mat % leafMats.length]);
    m.position.set(b.x, GROUND_Y + b.sc * 0.72, b.z); m.scale.set(b.sc, b.sc * 0.8, b.sc); group.add(m);
  });
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x7a5c3e, roughness: 0.85 });
  const { fx, fz } = L.fence;
  const fenceGeoX = new THREE.BoxGeometry(fx * 2, L.fence.barH, L.fence.barT);
  const fenceGeoZ = new THREE.BoxGeometry(L.fence.barT, L.fence.barH, fz * 2);
  L.fence.rails.forEach((y) => {
    [[0, fz, fenceGeoX], [0, -fz, fenceGeoX], [fx, 0, fenceGeoZ], [-fx, 0, fenceGeoZ]].forEach((d) => {
      const b = new THREE.Mesh(d[2], fenceMat); b.position.set(d[0], GROUND_Y + y, d[1]); group.add(b);
    });
  });
  const bMats = [0x9a938a, 0xa89f94, 0x8b8d90, 0xb0a595].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  L.buildings.forEach((bd) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bd.w, bd.h, bd.d), bMats[bd.mat % bMats.length]);
    b.position.set(bd.x, GROUND_Y + bd.h / 2, bd.z); b.rotation.y = bd.rot; group.add(b);
  });
  return group;
}

// Kopuła nieba za oknem — wspólna tekstura S383 (skyGradientTexture), bez duplikatu canvasu.
export function buildSkyDome(texture) {
  const skyMat = new THREE.MeshBasicMaterial({ map: texture || skyGradientTexture(), side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(SKY_DOME_RADIUS, 24, 12), skyMat);
  dome.name = 'exterior-sky';
  dome.userData.isExteriorSky = true;
  dome.renderOrder = -10;
  return { dome, mat: skyMat };
}

// Grupa tła za oknem (nazwa „exterior-env” — zgodność ze sceną): jedna panorama (cylinder od środka).
export function buildExteriorBackdrop(room) {
  const group = new THREE.Group();
  group.name = 'exterior-env';
  const dayTexture = buildBackdropTexture(false);
  const nightTexture = buildBackdropTexture(true);
  const R = EXTERIOR_BACKDROP.radius, H = EXTERIOR_BACKDROP.height;
  const geo = new THREE.CylinderGeometry(R, R, H, 48, 1, true);
  const mat = new THREE.MeshBasicMaterial({ map: dayTexture, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, GROUND_Y + H / 2, 0);
  mesh.userData.isExteriorBackdrop = true;
  mesh.userData.night = false;
  mesh.renderOrder = -9;
  group.userData.isExteriorBackdrop = true;
  group.userData.extBackdrop = { dayTexture, nightTexture, mesh };
  group.add(mesh);
  return group;
}

// Całość: grunt + kopuła nieba + statyczne tło 2D za oknem (S522; dawna geometria w buildExteriorEnv — poza sceną).
export function createExterior(worldScene, opts) {
  const o = opts || {};
  const group = new THREE.Group();
  group.name = 'exterior-ground';
  const groundMat = new THREE.MeshStandardMaterial({ color: EXTERIOR_DAY_GROUND, roughness: 1.0, metalness: 0.0 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = GROUND_Y; // S401: poziom podłogi pokoju (nie studnia za oknem)
  ground.userData.isExteriorGround = true;
  group.add(ground);
  const sky = buildSkyDome(o.skyTexture || skyGradientTexture());
  group.add(sky.dome);
  // S522: zamiast niskiej jakości geometrii za oknem (drzewa/płot/budynki) — statyczne, gładkie tło 2D:
  // panorama (cylinder od środka) z proceduralnym obrazem: niebo + sylwetki drzew/bloków; wariant dzień/noc.
  const bd = buildExteriorBackdrop(o.room || null);
  group.add(bd);
  if (sky.mat && bd.userData && bd.userData.extBackdrop) sky.mat.userData.extBackdrop = bd.userData.extBackdrop;
  if (worldScene && worldScene.add) worldScene.add(group);
  return { group, groundMat, skyMat: sky.mat };
}

// Noc: przyciemnij kopułę nieba i grunt za oknem (tak jak w S275/S386) oraz podmień obraz tła (dzień/noc).
export function applyExteriorNight(skyMat, groundMat, night) {
  if (skyMat && skyMat.color) skyMat.color.setHex(night ? EXTERIOR_NIGHT_SKY : EXTERIOR_DAY_SKY);
  if (groundMat && groundMat.color) groundMat.color.setHex(night ? EXTERIOR_NIGHT_GROUND : EXTERIOR_DAY_GROUND);
  // S522: statyczne tło za oknem ma dwa warianty (dzień/noc) — podmień teksturę panoramy
  const bd = skyMat && skyMat.userData && skyMat.userData.extBackdrop;
  if (bd && bd.mesh && bd.mesh.material) {
    const mat = bd.mesh.material;
    const tex = night ? bd.nightTexture : bd.dayTexture;
    if (tex && mat.map !== tex) { mat.map = tex; mat.needsUpdate = true; }
    if (mat.color && mat.color.setHex) mat.color.setHex(night ? 0xc8d0e6 : 0xffffff);
    bd.mesh.userData.night = !!night;
  }
}

