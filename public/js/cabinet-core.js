// Wspolny rdzen budowy mebli (elementy plytowe, drzwi, szuflady, polki, drazki, plecy, cokol, zawiasy).
// Uzywany przez generator uniwersalny (generateGenericCabinet), szafe przesuwna (generateSlidingWardrobe)
// i pozostale szablony (przez re-eksport w templates.js).
import * as THREE from 'three';
import * as store from './store.js';
import { t as tr } from './i18n.js';

// S229: szklane skrzydło (witryna) to szyba 5 mm — nie płyta 18 mm, bez otworów Ø35/13 (zawiasy szklane zaciskowe).
export const GLASS_DOOR_T = 5;

// Wspolne okleiny plyt (tplPanel kopiuje pola, wiec stale mozna bezpiecznie wspoldzielic miedzy szablonami).
export const EB_ALL = { top: true, bottom: true, left: true, right: true };
export const EB_NONE = { top: false, bottom: false, left: false, right: false };
export const EB_SHELF = { top: true, bottom: true, left: false, right: false };

export function tplPanel(name, w, h, t, matId, x, y, z, rx, ry, rz, eb) {
  return { id: store.newId(), type: 'panel', name, width: w, height: h, thickness: t, materialId: matId, grain: 0, edgeBanding: eb ? { top: eb.top, bottom: eb.bottom, left: eb.left, right: eb.right } : { top: true, bottom: true, left: true, right: true }, transform: { x, y, z, rx: rx || 0, ry: ry || 0, rz: rz || 0 } };
}

export function tplDoor(name, w, h, t, matId, x, y, z, hinges, side) {
  return { id: store.newId(), type: 'door', name, width: w, height: h, thickness: t, materialId: matId, grain: 0, hingeCount: hinges, hingeSide: side, hingeModel: 'blum-clip', handle: true, edgeBanding: { top: true, bottom: true, left: true, right: true }, transform: { x, y, z, rx: 0, ry: 0, rz: 0 } };
}

// Skrzynia bez drzwi i bez kolizji: boki pelne, tyl/dno/wierzch miedzy bokami.
export function boxCabinet(w, h, d, t, matId, backType, backMount, topOverlap, flatDepth, noTop) {
  const els = [];
  const innerW = w - 2 * t;
  const innerH = h - 2 * t;
  // S566 (K-01): bez wierzchu (noTop) boki muszą mieć pełną wysokość korpusu (topOverlap 'top' nie może ich skracać).
  const topCovers = topOverlap === 'top' && !noTop;
  // W zaleznosci od konstrukcji zmieniaja sie krawedzie widoczne, wiec i okleina
  const ebSide = topCovers
    ? { top: false, bottom: false, left: true, right: false }
    : { top: true, bottom: true, left: true, right: false };
  const ebFlat = topCovers
    ? { top: true, bottom: true, left: true, right: true }
    : { top: true, bottom: true, left: false, right: false };
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const sideH = topCovers ? innerH : h;
  const flatW = topCovers ? w : innerW;
  const fd = flatDepth || d;
  const fz = (fd - d) / 2; // wysuniecie do przodu (np. szafa przesuwna - prowadnice drzwi)
  els.push(tplPanel(tr('n.leftSide'), fd, sideH, t, matId, -w / 2 + t / 2, 0, fz, 0, Math.PI / 2, 0, ebSide));
  els.push(tplPanel(tr('n.rightSide'), fd, sideH, t, matId, w / 2 - t / 2, 0, fz, 0, Math.PI / 2, 0, ebSide));
  if (backType === 'mdf') {
    if (backMount === 'groove') {
      const gb3 = tplPanel(tr('n.backMDF'), innerW, innerH, 3, 'm-mdf3', 0, 0, -d / 2 + 12, 0, 0, 0, ebNone);
      gb3.backGroove = true;
      els.push(gb3);
    } else {
      els.push(tplPanel(tr('n.backMDF'), w, h, 3, 'm-mdf3', 0, 0, -d / 2 - 1.5, 0, 0, 0, ebNone)); // S532: plecy 3 mm ignorowane w detectCollisions (scene.js)
    }
  } else {
    // plecy z plyty: montowane konfirmatami do bokow (2-3 na bok) — wpuszczone między boki/dno/wierzch,
    // wiec wszystkie 4 krawedzie sa niewidoczne: bez okleiny (S431: 0/4 zamiast 4/4 — nizszy koszt oklejania).
    const backEl = tplPanel(tr('n.back'), innerW, innerH, t, matId, 0, 0, -d / 2 + t / 2, 0, 0, 0, ebNone);
    backEl.backBoard = true;
    els.push(backEl);
    const bn = 2; // 2 konfirmaty na kazdym boku plecow: w 1/3 i 2/3 wysokosci
    for (const sx of [-1, 1]) {
      for (let k = 0; k < bn; k++) {
        const by = -innerH / 2 + ((k + 1) * innerH) / 3;
        const c = store.newConnection('confirmat', { x: sx * (w / 2 - 20), y: by, z: -d / 2 + t / 2 });
        c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        c.backFix = true;
        els.push(c);
      }
    }
  }
  els.push(tplPanel(tr('n.bottom'), flatW, fd, t, matId, 0, -h / 2 + t / 2, fz, -Math.PI / 2, 0, 0, ebFlat));
  if (!noTop) els.push(tplPanel(tr('n.top'), flatW, fd, t, matId, 0, h / 2 - t / 2, fz, Math.PI / 2, 0, 0, ebFlat));
  // S566 (K-07): złącza korpusu (dno + wierzch jeśli jest) także w skrzynkach boxCabinet (kuchnia: cargo, oven, fridge, narożne).
  const boxConns = makeCornerConnections('confirmat', 'confirmat', w, h, fd, t, topCovers ? 'top' : 'sides', noTop);
  boxConns.forEach((c) => { c.transform.z += fz; });
  els.push(...boxConns);
  return els;
}

// Z (glebokosc) drazka: tyle od frontu, zeby wieszak (prostopadly do drazka, ramiona 420 mm) zmiescil sie w szafie.
export function hangerRailZ(d, t) { return Math.max(-d / 2 + t + 235, d / 2 - t - 280); }

// Akcesoria szafy: wieszaki na drazku (elementy dekoracyjne - nie wchodza do BOM plyt).
// Wieszaki wisza prostopadle do drazka (z lekkim odchyleniem), jak w prawdziwej szafie.
export function addWardrobeAccessories(els, p, innerW, d, t, h, matId, cx, spanW, railY) {
  const n = Math.max(0, Math.min(12, Math.round(p.hangers != null ? Number(p.hangers) : 6)));
  if (!n) return;
  const yRail = railY != null ? railY : (h / 2 - t - 70);
  const railZ = hangerRailZ(d, t);
  const c = cx || 0;
  const span = Math.max(0, (spanW != null ? spanW : innerW) - 140);
  for (let i = 0; i < n; i++) {
    const x = c + (n === 1 ? 0 : -span / 2 + (i * span) / (n - 1));
    els.push({ id: store.newId(), type: 'appliance', appliance: 'hanger', name: tr('n.hanger'), width: 420, height: 210, depth: 40, materialId: matId, grain: 0, transform: { x, y: yRail - 12, z: railZ, rx: 0, ry: Math.PI / 2 + ((i % 3) - 1) * 0.07, rz: 0 } });
  }
}

// Rotacja (Euler XYZ) ustawiajaca lokalne +Z wzdluz boltDir (os sruby wchodzaca w LICO plyty A)
// i lokalne +X wzdluz camDir (normalna wewnetrznego lica plyty B z kieszenia tarczy, prostopadla do boltDir).
export function connectionEuler(boltDir, camDir) {
  const z = boltDir.clone().normalize();
  const x = camDir.clone().sub(z.clone().multiplyScalar(camDir.dot(z)));
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0).sub(z.clone().multiplyScalar(z.x));
  x.normalize();
  const y = new THREE.Vector3().crossVectors(z, x).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  return new THREE.Euler().setFromQuaternion(q, 'XYZ');
}

export function makeCornerConnections(connTop, connBottom, w, h, d, t, topOverlap, noTop) {
  const conns = [];
  const zoff = d / 2 - 60;
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  corners.forEach((pair) => {
    const sx = pair[0], sy = pair[1];
    if (noTop && sy > 0) return; // brak wierzchu - blat kladziony na korpusie
    const type = sy > 0 ? connTop : connBottom;
    [-1, 1].forEach((sz) => {
      let c;
      if (type === 'eccentric') {
        // S173: mimośród Minifix 15 — płyta A (lico bez tunelu) ma w LICU Ø5×12 (śruba) + 2× Ø8 (kołki),
        // płyta B (krawędź przy złączu) ma w KRAWĘDZI tunel Ø8×34 + 2× Ø8, a w LICU od wnętrza kieszeń Ø15 (34 mm od krawędzi).
        //  - topOverlap='top': blat/dno nachodzi na boki -> płyta A = wierzch/dno (spód/góra), płyta B = bok (krawędź górna/dolna)
        //  - topOverlap='sides': blat/dno między bokami -> płyta A = bok (strona wewnętrzna), płyta B = wierzch/dno (krawędź boczna)
        if (topOverlap === 'top') {
          c = store.newConnection(type, { x: sx * (w / 2 - t / 2), y: sy * (h / 2 - t), z: sz * zoff });
          const boltDir = new THREE.Vector3(0, sy, 0);
          const camDir = new THREE.Vector3(-sx, 0, 0);
          const e = connectionEuler(boltDir, camDir);
          c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
        } else {
          c = store.newConnection(type, { x: sx * (w / 2 - t), y: sy * (h / 2 - t / 2), z: sz * zoff });
          const boltDir = new THREE.Vector3(sx, 0, 0);
          const camDir = new THREE.Vector3(0, -sy, 0);
          const e = connectionEuler(boltDir, camDir);
          c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
        }
      } else if (topOverlap === 'top') {
        if (type === 'confirmat' && sy < 0) {
          // S673: dolny konfirmat w topOverlap 'top' — od spodu, przez dno w krawędź boku (symetrycznie do wierzchu).
          // Poprzednia wersja (S598) pływała 12 mm nad dnem i nie łączyła żadnej płyty.
          c = store.newConnection(type, { x: sx * (w / 2 - t / 2), y: -h / 2 + 20, z: sz * zoff });
          c.transform.rx = Math.PI / 2;
        } else {
          c = store.newConnection(type, { x: sx * (w / 2 - t / 2), y: sy * (h / 2 - 20), z: sz * zoff });
          // konfirmat: leb na zewnatrz (lico na powierzchni plyty) — góra/normalne łączenie
          c.transform.rx = sy > 0 ? -Math.PI / 2 : Math.PI / 2;
        }
      } else {
        c = store.newConnection(type, { x: sx * (w / 2 - 20), y: sy * (h / 2 - t / 2), z: sz * zoff });
        // konfirmat: leb na zewnatrz
        c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      conns.push(c);
    });
  });
  return conns;
}

// Polka (panel poziomy) - wlasciwosci jak w dotychczasowych szablonach.
export function makeShelfEl(cx, y, w, d, t, matId, z, eb) {
  return tplPanel(tr('n.shelf'), w, d, t, matId, cx, y, z || 0, -Math.PI / 2, 0, 0, eb || { top: true, bottom: true, left: false, right: false });
}

// Drazek na ubrania: 'panel' (plyta 22x22 - stare szablony/szafa) albo 'appliance' (hanger-rail - kreator S9).
export function makeHangingRailEl(o) {
  if (o.style === 'appliance') {
    return { id: store.newId(), type: 'appliance', appliance: 'hanger-rail', name: tr('n.hangingRail'), width: o.w, height: 22, depth: 22, diameter: 22, materialId: o.matId, grain: 0, transform: { x: o.cx, y: o.y, z: o.z, rx: 0, ry: 0, rz: 0 } };
  }
  return tplPanel(tr('n.hangingRail'), o.w, 22, 22, o.matId, o.cx, o.y, o.z, 0, 0, 0, { top: false, bottom: false, left: false, right: false });
}

// Szuflada: buduje element type 'drawer' z polami wg przekazanego opisu (te same pola co dotychczas).
export function makeDrawerEl(o) {
  const el = { id: store.newId(), type: 'drawer', name: o.name, width: o.width, height: o.height, depth: o.depth };
  if (o.openingWidth != null) el.openingWidth = o.openingWidth;
  if (o.runner != null) el.runner = o.runner;
  if (o.runnerLength != null) el.runnerLength = o.runnerLength;
  if (o.dimsV != null) el.dimsV = o.dimsV;
  if (o.connector != null) el.connector = o.connector;
  el.frontThickness = o.frontThickness;
  el.boardThickness = o.boardThickness;
  if (o.bottomThickness != null) el.bottomThickness = o.bottomThickness;
  if (o.handle != null) el.handle = o.handle;
  if (o.organizer != null) el.organizer = !!o.organizer;
  el.materialId = o.materialId;
  // S457: materiał frontu szuflady może różnić się od materiału korpusu/skrzyni.
  if (o.frontMaterial && o.frontMaterial !== o.materialId) el.frontMaterial = o.frontMaterial;
  el.grain = 0;
  el.frontGrain = 0;
  el.transform = { x: o.x, y: o.y, z: o.z, rx: 0, ry: 0, rz: 0 };
  return el;
}

// Cokol (plyta miedzy bokami, przy froncie korpusu).
export function makePlinthEl(o) {
  return tplPanel(tr('n.plinth'), o.w, o.h, o.t, o.matId, o.x || 0, o.y, o.z, 0, 0, 0, { top: true, bottom: true, left: true, right: true });
}

// Nozki regulowane (okucia w BOM): liczba wg szerokosci (<=600: 4, 700-900: 6, >=1000: 8).
export function adjustableLegPositions(w, d, cols, insX, insZ, z0, z1) {
  const c = cols || (w >= 1000 ? 4 : (w >= 700 ? 3 : 2));
  const ix = insX != null ? insX : Math.min(60, w * 0.1);
  const iz = insZ != null ? insZ : Math.min(90, d * 0.16);
  const xa = -w / 2 + ix, xb = w / 2 - ix;
  const xs = [];
  for (let i = 0; i < c; i++) xs.push(c === 1 ? 0 : xa + (i * (xb - xa)) / (c - 1));
  const zs = [z0 != null ? z0 : -d / 2 + iz, z1 != null ? z1 : d / 2 - iz];
  const out = [];
  xs.forEach((lx) => zs.forEach((lz) => out.push({ x: lx, z: lz })));
  return out;
}
export function makeAdjustableLegEl(x, z, legH) {
  return { id: store.newId(), type: 'leg', name: tr('n.adjustableLeg'), height: legH, diameter: 50, materialId: null, transform: { x, y: legH / 2, z, rx: 0, ry: 0, rz: 0 } };
}

// Nozki plytowe 40 x legH x 40 (szafka, komoda, rtv, nocna): pozycje wg szerokosci (>=1500: 3 kolumny).
export function panelLegPositions(w, d, insXMax, insZMax) {
  const ix = Math.min(insXMax != null ? insXMax : 80, w * 0.12), iz = Math.min(insZMax != null ? insZMax : 70, d * 0.12);
  const xs = w >= 1500 ? [-w / 2 + ix, 0, w / 2 - ix] : [-w / 2 + ix, w / 2 - ix];
  const zs = [-d / 2 + iz, d / 2 - iz];
  const out = [];
  xs.forEach((lx) => zs.forEach((lz) => out.push({ x: lx, z: lz })));
  return out;
}
export function makePanelLegEl(x, z, legH, matId) {
  return tplPanel(tr('n.leg'), 40, legH, 40, matId, x, legH / 2, z, 0, 0, 0, { top: true, bottom: true, left: true, right: true });
}

// Podnosi wszystkie elementy o dy w osi Y (uklad szablonu y=0 -> poziom podlogi/montazu).
export function raiseAll(els, dy) { els.forEach((e) => { e.transform.y += dy; }); return els; }

// Rowny rzad polek w swietle korpusu: y_i = yBase + (i+1) * span/(n+1).
// mulQuot zachowuje kolejnosc dzialan z danych szablonow (wynik 1:1 co do bitu).
export function addShelfRow(els, o) {
  const n = Math.max(0, Math.round(Number(o.count) || 0));
  if (n <= 0) return els;
  const yBase = o.yBase != null ? o.yBase : (-o.h / 2 + o.t);
  const span = o.span != null ? o.span : (o.h - 2 * o.t);
  for (let i = 0; i < n; i++) {
    const y = o.mulQuot ? (yBase + (i + 1) * (span / (n + 1))) : (yBase + ((i + 1) * span) / (n + 1));
    els.push(tplPanel(tr('n.shelf'), o.w, o.d, o.t, o.matId, o.x || 0, y, o.z || 0, -Math.PI / 2, 0, 0, o.eb || EB_SHELF));
  }
  return els;
}

// Siatka nozek regulowanych (okucia w BOM) - wspolna dla szafek, lozek i szaf pod skosem.
export function addAdjustableLegs(els, xs, zs, legH) {
  xs.forEach((lx) => zs.forEach((lz) => els.push(makeAdjustableLegEl(lx, lz, legH))));
  return els;
}
// S582 (K-14): wlot/wylot wentylacji niszy AGD w plecach (2 wyciecia 500x80, jesli plecy wystarczajaco duze).
export function addBackVentCutouts(els, maxW) {
  const b = (els || []).find((e) => e && e.type === 'panel' && /^(tył|plecy|back)/i.test(String(e.name || '').trim()));
  if (!b || b.width < 200 || b.height < 500) return els;
  const vw = Math.min(maxW || 500, Math.round(b.width - 80)), vc = Math.round(b.width / 2);
  b.cutouts = [{ type: 'vent', w: vw, d: 80, r: 5, x: vc, front: 40 }, { type: 'vent', w: vw, d: 80, r: 5, x: vc, front: Math.round(b.height - 120) }];
  return els;
}
