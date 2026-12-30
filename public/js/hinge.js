// Modele zawiasów meblowych.
// Zawiasy są wczytywane z plików GLB (public/models/hinge-*.glb) — dzięki temu można
// podmienić je na realny model znaleziony w sieci bez dotykania kodu.
// Fallback: procedururalna geometria (buildCup / buildButt), gdy plik się nie wczyta.
//   buildHinge(el, hingeSign, hy) -> { door, fixed }
//   door  — część przymocowana do drzwi (obraca się z drzwiami)
//   fixed — część przymocowana do korpusu (płytka montażowa / skrzydło szafki)
// Typy: 'cup' (puszkowy nakładany), 'cup-half' (półnakładany), 'cup-inset' (wpuszczany),
// 'cup-corner' (kątowy 165°), 'cup-push' (push-to-open), 'glass' (zacisk na szkło), 'butt' (beczkowy).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildHingeShape } from './hinge-shapes.js';
import * as store from './store.js'; // S621: auto-load modeli zawiasów dopiero gdy w scenie są drzwi (fallback proceduralny działa od razu)

const STEEL = 0xb8bcc4;
const DARK = 0x54585f;
// Pliki GLB wyeksportowano dla drzwi o połowie szerokości 300 mm i zawiasu prawego.
const EXPORT_HALF_WIDTH = 300;

function steelMat() {
  return new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.85, roughness: 0.3 });
}
function darkMat() {
  return new THREE.MeshStandardMaterial({ color: DARK, metalness: 0.55, roughness: 0.55 });
}
function mark(m) { m.userData.isHardware = true; m.castShadow = true; m.receiveShadow = true; return m; }
function cyl(r1, r2, len, seg, mat) {
  return mark(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, seg), mat));
}
function box(w, h, d, mat) {
  return mark(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
}

export const HINGE_TYPES = [
  { id: 'cup', labelKey: 'hinge.cup', label: 'Zawias puszkowy (nakładany)' },
  { id: 'cup-half', labelKey: 'hinge.cupHalf', label: 'Zawias puszkowy (półnakładany)' },
  { id: 'cup-inset', labelKey: 'hinge.cupInset', label: 'Zawias puszkowy (wpuszczany)' },
  { id: 'cup-corner', labelKey: 'hinge.cupCorner', label: 'Zawias kątowy 165° (szafki narożne)' },
  { id: 'cup-push', labelKey: 'hinge.cupPush', label: 'Zawias puszkowy push-to-open' },
  { id: 'glass', labelKey: 'hinge.glass', label: 'Zawias do drzwi szklanych (zacisk)' },
  { id: 'flap', labelKey: 'hinge.flap', label: 'Zawias klapowy (front uchylny, montaż w górze szafki)' },
  { id: 'butt', labelKey: 'hinge.butt', label: 'Zawias beczkowy (nakładany)' }
];
// S537: bez 'flap' (brak modeli GLB — zawias klapowy uzywa fallbacku proceduralnego z buildHinge)
export const HINGE_MODEL_TYPES = ['cup', 'cup-half', 'cup-inset', 'cup-corner', 'cup-push', 'glass', 'butt'];
// S537: pliki door dla cup-half i cup-push byly identyczne (ten sam SHA1) jak cup-door — jeden model, mniej 686 KB
const HINGE_MODEL_ALIAS = { 'cup-half-door': 'cup-door', 'cup-push-door': 'cup-door' };

// S267: liczba zawiasów wg wysokości frontu (mm) i praktyki warsztatowej:
//   <=900 -> 2, 900–1600 -> 3, 1600–2000 -> 4, >2000 -> 5.
// Skrzydło wąskie (<= HINGE_NARROW_MAX_W, np. słupek 450): do 2000 mm maks. 3 (lekkie), ale wysokie (>2000) wymaga 4–5 zawiasów (S615).
// Szafki wiszące (górne: szafka-wiszaca / szafka-pod-okap) — 2 zawiasy na skrzydło (lekkie, niskie fronty).
export const HINGE_NARROW_MAX_W = 500;
export const HINGE_WALL_KINDS = Object.freeze(['szafka-wiszaca', 'szafka-pod-okap']);
export function isWallCabinetKind(kind) { return HINGE_WALL_KINDS.indexOf(kind) >= 0; }
export function hingeCountForHeight(h, w, opts) {
  const hh = Number(h) || 0;
  const ww = Number(w) || 0;
  const o = opts || {};
  if (o.wall) return 2;
  let n = hh <= 900 ? 2 : (hh <= 1600 ? 3 : (hh <= 2000 ? 4 : 5));
  if (ww > 0 && ww <= HINGE_NARROW_MAX_W && n > 3) n = hh > 2200 ? 5 : (hh > 2000 ? 4 : 3);
  return n;
}
// S267: liczba zawiasów dla elementu-drzwi (szerokość skrzydła + flaga szafki wiszącej wallFront).
export function hingeCountForDoor(el) {
  const e = el || {};
  return hingeCountForHeight(e.height, e.width, { wall: !!e.wallFront });
}

const modelCache = new Map(); // 'type:part' -> THREE.Group (szablon)
let modelsLoaded = false;

export function hingeModelsReady() { return modelsLoaded; }
let hingeAutoStarted = false;
// S621: modele zawiasów (12 GLB ~3,2 MB) ładujemy dopiero gdy buildHinge potrzebuje szablonu (drzwi na scenie).
function autoLoadHingeModels() {
  if (modelsLoaded || hingeAutoStarted) return;
  hingeAutoStarted = true;
  preloadHingeModels().then(() => { try { if (store.hooks && typeof store.hooks.afterStateChange === 'function') store.hooks.afterStateChange(); } catch (e) {} }).catch(() => {});
}

// Wczytuje szablony GLB. Wywołaj raz przy starcie; po zakończeniu przebuduj scenę.
export async function preloadHingeModels() {
  const loader = new GLTFLoader();
  const types = HINGE_MODEL_TYPES;
  const parts = ['door', 'fixed'];
  const jobs = [];
  for (const type of types) {
    for (const part of parts) {
      const url = 'models/hinge-' + type + '-' + part + '.glb';
      const alias = HINGE_MODEL_ALIAS[type + '-' + part];
      const loadUrl = alias ? 'models/hinge-' + alias + '.glb' : url;
      jobs.push(loader.loadAsync(loadUrl).then((gltf) => {
        modelCache.set(type + ':' + part, gltf.scene);
      }).catch((e) => { console.warn('Nie wczytano modelu zawiasu:', url, e); }));
    }
  }
  await Promise.all(jobs);
  modelsLoaded = modelCache.size === types.length * parts.length;
}

export function buildHinge(el, hingeSign, hy) {
  const type = el.hingeType || 'cup';
  const door = new THREE.Group();
  const fixed = new THREE.Group();
  // S271: drzwi wpuszczone (doorMount === 'internal') używają geometrii zawiasu INSET
  // (przegub na licu frontu, płytka na wewnętrznej ściance boku za szczeliną frontu).
  const cupFamily = type === 'cup' || type === 'cup-half' || type === 'cup-push' || type === 'cup-inset';
  const insetMount = el.doorMount === 'internal' && cupFamily;
  const mountGap = Number(el.mountGap) > 0 ? Number(el.mountGap) : 3;
  const canUseInsetModel = insetMount && (type === 'cup' || type === 'cup-inset') && Math.abs(mountGap - 3) < 0.05;
  const modelType = insetMount ? (canUseInsetModel ? 'cup-inset' : type) : type;
  const allowModel = !insetMount || canUseInsetModel;
  const doorTpl = allowModel ? modelCache.get(modelType + ':door') : null;
  const fixedTpl = allowModel ? modelCache.get(modelType + ':fixed') : null;
  if (doorTpl && fixedTpl) {
    const hw = el.width / 2;
    const place = (tpl) => {
      const g = tpl.clone(true);
      g.scale.set(hingeSign, 1, 1);
      g.position.set(hingeSign * (hw - EXPORT_HALF_WIDTH), hy, 0);
      g.traverse((o) => {
        if (o.isMesh) { o.userData.isHardware = true; o.castShadow = true; o.receiveShadow = true; }
      });
      return g;
    };
    door.add(place(doorTpl));
    fixed.add(place(fixedTpl));
  } else {
    autoLoadHingeModels();
    if (type === 'butt') buildButt(el, hingeSign, hy, door, fixed);
    else {
      // fallback proceduralny (ten sam kształt co GLB): budowa w układzie drzwi + odbicie dla lewych zawiasów
      const shape = buildHingeShape(THREE, type, { width: el.width, thickness: el.thickness || 18, mount: el.doorMount, mountGap });
      shape.door.position.y = hy;
      shape.fixed.position.y = hy;
      if (hingeSign < 0) { shape.door.scale.x = -1; shape.fixed.scale.x = -1; }
      door.add(shape.door);
      fixed.add(shape.fixed);
    }
  }
  return { door, fixed };
}

// --- Zawias puszkowy (kryty) ---
function buildCup(el, hingeSign, hy, door, fixed, inset) {
  const w = el.width;
  const t = el.thickness || 18;
  const steel = steelMat();
  const dark = darkMat();
  const zFace = -t / 2;                    // wewnętrzna ścianka drzwi
  const ex = hingeSign * (w / 2 - 21.5);   // środek miski (21,5 mm od krawędzi)
  const plateX = hingeSign * (w / 2 - 15); // płytka na wewnętrznej ściance boku szafki
  const armLen = inset ? 46 : 34;

  const cup = cyl(17.5, 17.5, 11, 32, steel);
  cup.rotation.x = Math.PI / 2;
  cup.position.set(ex, hy, zFace + 5.5);
  door.add(cup);

  const flange = cyl(19, 19, 1.4, 32, steel);
  flange.rotation.x = Math.PI / 2;
  flange.position.set(ex, hy, zFace - 0.7);
  door.add(flange);

  for (const dy of [-21.5, 21.5]) {
    const ear = box(11, 5, 1.6, steel);
    ear.position.set(ex, hy + dy, zFace - 0.8);
    door.add(ear);
    const screw = cyl(1.8, 1.8, 2.6, 10, dark);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(ex, hy + dy, zFace - 1.5);
    door.add(screw);
  }

  const arm = box(11, 6, armLen, steel);
  arm.position.set(hingeSign * (w / 2 - 18), hy, zFace - armLen / 2);
  door.add(arm);

  const knuckle = cyl(4, 4, 17, 14, steel);
  knuckle.position.set(plateX, hy, zFace - armLen);
  door.add(knuckle);

  const plateZ = zFace - armLen - 4;
  const plate = box(3, 37, 32, steel);
  plate.position.set(plateX, hy, plateZ);
  fixed.add(plate);
  for (const dy of [-13, 13]) {
    const s = cyl(1.8, 1.8, 9, 10, dark);
    s.rotation.z = Math.PI / 2;
    s.position.set(plateX, hy + dy, plateZ);
    fixed.add(s);
  }
}

// --- Zawias beczkowy (widoczny, nakładany) ---
function buildButt(el, hingeSign, hy, door, fixed) {
  const w = el.width;
  const t = el.thickness || 18;
  const steel = steelMat();
  const dark = darkMat();
  const edgeX = hingeSign * (w / 2);
  const leafH = 52;
  const leafT = 3;
  const leafLen = 34;

  const barrel = cyl(5, 5, 26, 18, steel);
  barrel.position.set(edgeX, hy, 0);
  fixed.add(barrel);
  const pin = cyl(2.2, 2.2, 4, 12, dark);
  pin.position.set(edgeX, hy + 15, 0);
  fixed.add(pin);

  const dLeaf = box(leafLen, leafH, leafT, steel);
  dLeaf.position.set(edgeX - hingeSign * (leafLen / 2), hy, -t / 2 + leafT / 2);
  door.add(dLeaf);

  const fLeaf = box(leafT, leafH, leafLen, steel);
  fLeaf.position.set(edgeX - hingeSign * (leafT / 2 + 12), hy, -t / 2 - leafLen / 2);
  fixed.add(fLeaf);

  const screw = (x, y, z, axis) => {
    const s = cyl(1.6, 1.6, 3, 8, dark);
    if (axis === 'z') s.rotation.x = Math.PI / 2;
    if (axis === 'x') s.rotation.z = Math.PI / 2;
    s.position.set(x, y, z);
    return s;
  };
  for (const dy of [-15, 0, 15]) {
    door.add(screw(edgeX - hingeSign * (leafLen / 2), hy + dy, -t / 2 + leafT / 2 + 1, 'z'));
    fixed.add(screw(edgeX - hingeSign * (leafT / 2 + 12), hy + dy, -t / 2 - leafLen / 2, 'x'));
  }
}
