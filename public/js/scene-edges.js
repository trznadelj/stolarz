import * as THREE from 'three';

// S149: linie krawędzi („Krawędzie”) dla płyt — także z wycięciami, skosem, obrysem poly, poduszek i CSG.
// Próg 28°: na łukach wycięć (quadraticCurveTo, curveSegments 6 → ~15°/segment), na fazach poduszki
// i na walcach otworów CSG (16 boków → 22,5°) sąsiednie ścianki są odrzucane, a obrys 90°
// (góra/dół płyty, prostokątne narożniki, krawędzie regularnego wycięcia) zostaje.
// Płyty po CSG mają poszatkowaną triangulację (setki krawędzi-niepar), więc EdgesGeometry liczymy
// z geometrii bazowej (przed CSG) przez userData.edgeSourceGeometry.
export const EDGE_THRESHOLD_DEG = 28;

export function edgeGeometry(geometry, threshold) {
  if (!geometry || !geometry.attributes || !geometry.attributes.position) return null;
  if (geometry.attributes.position.count < 3) return null;
  try {
    return new THREE.EdgesGeometry(geometry, threshold == null ? EDGE_THRESHOLD_DEG : threshold);
  } catch (e) {
    return null;
  }
}

export function makeEdgeLines(geometry, threshold) {
  const eg = edgeGeometry(geometry, threshold);
  if (!eg) return null;
  const lines = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x111111 }));
  lines.renderOrder = 2;
  lines.userData.isEdgeLines = true;
  return lines;
}

// Czy dany mesh dostaje linie krawędzi: wszystkie płyty (oznaczone isPanelPlate: Extrude/CSG/Buffer)
// oraz jak dotąd płaskie BoxGeometry; bez iconHull i samych linii.
export function wantsEdgeLines(o) {
  if (!o || !o.isMesh || !o.geometry) return false;
  if (o.userData && (o.userData.iconHull || o.userData.isEdgeLines)) return false;
  if (o.userData && o.userData.isPanelPlate) return true;
  return o.geometry.type === 'BoxGeometry';
}

// Geometria, z której liczymy krawędzie: dla płyt po CSG — bazowa (sprzed wiercenia otworów).
export function edgeSourceOf(o) {
  if (!o) return null;
  if (o.userData && o.userData.edgeSourceGeometry) return o.userData.edgeSourceGeometry;
  return o.geometry || null;
}

// S165: źródło linii X-ray w „Szczegółach mebla” — tylko czyste obrysy płyt.
// Płyty po CSG liczymy z geometrii bazowej (edgeSourceGeometry), a okleiny, okucia,
// ikony i istniejące linie pomijamy (bez triangulacji CSG i bez duplikatów).
export function xrayEdgeSourceOf(o) {
  if (!o || !o.isMesh || !o.geometry) return null;
  const ud = o.userData || {};
  if (ud.isEdgeLines || ud.iconHull || ud.isEdgeBand || ud.isHardware) return null;
  if (!wantsEdgeLines(o)) return null;
  return edgeSourceOf(o);
}

// S178: pierścienie krawędzi otworów (CSG) w układzie płyty.
// holes — z connectorHolesForPanel (center, dir, r, depth, kind, face, edge).
// Zwraca [{ c:[x,y,z], n:[nx,ny,nz], r }]: obrys otworu na licu/krawędzi + obrys dna kieszeni.
export function holeRingsForPanel(holes, w, h, t) {
  const rings = [];
  const halfT = (Number(t) || 18) / 2;
  const halfW = (Number(w) || 0) / 2;
  const halfH = (Number(h) || 0) / 2;
  const EPS = 0.02;
  (holes || []).forEach((hole) => {
    if (!hole || !(hole.r > 0)) return;
    const c = hole.center || [0, 0, 0];
    const d = hole.dir || [0, 0, 1];
    const r = hole.r;
    const depth = Number(hole.depth) || 0;
    const a = [c[0] - d[0] * depth / 2, c[1] - d[1] * depth / 2, c[2] - d[2] * depth / 2];
    const b = [c[0] + d[0] * depth / 2, c[1] + d[1] * depth / 2, c[2] + d[2] * depth / 2];
    if (Math.abs(d[2]) > 0.75) {
      // otwór w licu: pierścień na każdym licu, które przecina walec (na wylot = oba)
      const zmin = Math.min(a[2], b[2]), zmax = Math.max(a[2], b[2]);
      [-halfT, halfT].forEach((zf) => {
        if (zf >= zmin - EPS && zf <= zmax + EPS) rings.push({ c: [c[0], c[1], zf], n: [0, 0, 1], r });
      });
      // ślepe dno kieszeni (koniec walca wewnątrz płyty, nie na licu)
      [a[2], b[2]].forEach((zc) => {
        if (Math.abs(Math.abs(zc) - halfT) < 0.25) return;
        if (Math.abs(zc) < halfT - 0.01) rings.push({ c: [c[0], c[1], zc], n: [0, 0, 1], r });
      });
    } else {
      // otwór w krawędzi: pierścień na krawędzi + pierścień w dnie (koniec wewnątrz płyty)
      const edge = hole.edge;
      let ex = c[0], ey = c[1];
      if (edge === 'left') ex = -halfW;
      else if (edge === 'right') ex = halfW;
      else if (edge === 'bottom') ey = -halfH;
      else if (edge === 'top') ey = halfH;
      else {
        const dl = Math.abs(c[0] + halfW), dr = Math.abs(c[0] - halfW), db = Math.abs(c[1] + halfH), dt = Math.abs(c[1] - halfH);
        const m = Math.min(dl, dr, db, dt);
        if (m === dl) ex = -halfW; else if (m === dr) ex = halfW; else if (m === db) ey = -halfH; else ey = halfH;
      }
      const n = Math.abs(d[0]) > Math.abs(d[1]) ? [1, 0, 0] : [0, 1, 0];
      rings.push({ c: [ex, ey, c[2]], n, r });
      [a, b].forEach((p) => {
        if (Math.abs(p[0]) > halfW + EPS || Math.abs(p[1]) > halfH + EPS) return;
        if (Math.abs(p[0] - ex) < 0.05 && Math.abs(p[1] - ey) < 0.05) return;
        rings.push({ c: [p[0], p[1], p[2]], n, r });
      });
    }
  });
  return rings;
}

// S178: geometria kół (LineSegments) z listy pierścieni — czyste okręgi bez triangulacji.
export function ringsGeometry(rings, segments) {
  if (!rings || !rings.length) return null;
  const seg = Math.max(8, Math.round(segments || 20));
  const arr = [];
  const tmp = new THREE.Vector3();
  rings.forEach((rg) => {
    if (!rg || !(rg.r > 0)) return;
    const n = new THREE.Vector3(rg.n[0], rg.n[1], rg.n[2]);
    if (n.lengthSq() < 1e-12) return;
    n.normalize();
    const helper = Math.abs(n.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = new THREE.Vector3().crossVectors(n, helper).normalize();
    const v = new THREE.Vector3().crossVectors(n, u).normalize();
    let px = 0, py = 0, pz = 0;
    for (let i = 0; i <= seg; i++) {
      const ang = (i / seg) * Math.PI * 2;
      const ca = Math.cos(ang) * rg.r, sa = Math.sin(ang) * rg.r;
      tmp.copy(u).multiplyScalar(ca).addScaledVector(v, sa);
      const x = rg.c[0] + tmp.x, y = rg.c[1] + tmp.y, z = rg.c[2] + tmp.z;
      if (i > 0) arr.push(px, py, pz, x, y, z);
      px = x; py = y; pz = z;
    }
  });
  if (!arr.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  return g;
}

function mergeEdgeGeometries(a, b) {
  if (!a) return b;
  if (!b) return a;
  const pa = a.attributes.position, pb = b.attributes.position;
  const arr = new Float32Array(pa.count * 3 + pb.count * 3);
  arr.set(pa.array, 0);
  arr.set(pb.array, pa.count * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  return g;
}

// S165: gotowa geometria krawędzi dla X-ray (próg 28° jak w S149).
// S178: do obrysu płyty dochodzą pierścienie krawędzi otworów (lico/krawędź + dno kieszeni).
export function xrayEdgeGeometry(o, threshold) {
  const src = xrayEdgeSourceOf(o);
  if (!src) return null;
  const eg = edgeGeometry(src, threshold);
  const rings = o.userData && o.userData.holeRings;
  if (!eg || !rings || !rings.length) return eg;
  return mergeEdgeGeometries(eg, ringsGeometry(rings));
}
