// Proceduralna geometria zawiasów meblowych (wspólna dla renderu 3D i generatora GLB) — S222t.
// Styl: Blum CLIP top 71B3550 (wg zdjęcia referencyjnego):
//  - miseczka Ø35: płaska tłoczona stopka ~42×54×1,7 mm z okrągłym otworem Ø35, cienki walcowany
//    pierścień z wycięciem od strony przegubu, 2 wkręty stożkowe w skrzydłach (co 21,5 mm),
//    głębokie metalowe gniazdo, czarny wkład plastikowy w dnie, euro-śruba krzyżowa na środku;
//  - ramię: wąska płaska blacha 13 mm szer. × 5 mm grub. × ~58 mm dł. z oknami na śruby płytki,
//    przetłoczeniami, małym czarnym klipsem zatrzaskowym wpuszczonym w blachę; sprężyna ukryta;
//    drugi człon = płaski łącznik miseczki na przegubie (bęben Ø8);
//  - płytka montażowa 48×20×3 z zaokrąglonymi rogami, 2 śruby stożkowe z krzyżakiem, 2 otwory.
// Układ drzwi (mm): X w prawo, Y w górę, Z na zewnątrz (lico +Z), zawias PRAWY.
// Oś obrotu drzwi = przegub w (x=+width/2, z=zFace=-thickness/2). Zwraca { door, fixed }.
export const HINGE_CUP_DIA = 35;
export const HINGE_PLATE_SCREW_DY = 13;
export const HINGE_PLATE_LEN = 48;
export const HINGE_PLATE_W = 20;
export const HINGE_PLATE_T = 3;
export const HINGE_PLATE_SCREW_DZ = 11.5; // rozstaw śrub płytki wzdłuż ramienia (Z)

export function hingeLayout(type = 'cup', opts = {}) {
  const width = opts.width || 600;
  const t = opts.thickness || 18;
  const half = width / 2;
  const zFace = -t / 2;
  const isGlass = type === 'glass';
  const isCorner = type === 'cup-corner';
  const isHalf = type === 'cup-half';
  const isInset = type === 'cup-inset';
  const isPush = type === 'cup-push';
  const isFlap = type === 'flap';
  // S271: drzwi wpuszczone (doorMount === 'internal') to zawias INSET — przegub na LICU frontu
  // (z = +t/2, płaszczyzna czoła korpusu), a płytka montażowa na wewnętrznej ściance boku
  // (x = half + szczelina frontu). Dla nakładanych bez zmian: przegub na wewnętrznej ściance drzwi.
  const insetMount = !isGlass && !isFlap && (type === 'cup' || type === 'cup-half' || type === 'cup-push' || type === 'cup-inset')
    && (isInset || opts.mount === 'internal' || opts.doorMount === 'internal' || opts.inset === true);
  const mountGap = Math.max(0, Number(opts.mountGap != null ? opts.mountGap : 3) || 0);
  const armLen = isFlap ? 18 : (isCorner ? 24 : 34);
  const plateX = insetMount
    ? half + mountGap + 1 - (isHalf ? 9.5 : 0) // S271: płytka w płycie bocznej (lico wewnętrzne + 1 mm, w granicach grubości)
    : half - 15 - (isHalf ? 9.5 : 0) + (isCorner ? 5 : 0); // jak w drilling.js
  const knuckleX = half;
  const knuckleZ = insetMount ? t / 2 : zFace; // inset: oś obrotu na krawędzi LICA frontu
  const plateZ = knuckleZ - armLen - 4; // płytka zawsze ~38 mm od czoła korpusu
  const cupDist = isCorner ? 19 : 21.5;
  const cupX = half - cupDist;
  const armBodyX = insetMount ? plateX - 3.5 : Math.min(plateX - 3.5, half - 22.0);
  const armStartX = armBodyX, armStartZ = plateZ - 19;
  const armEndX = armBodyX, armEndZ = knuckleZ + 1;
  return {
    type, width, t, half, zFace, isGlass, isCorner, isHalf, isInset, isPush, isFlap,
    insetMount, mountGap, armLen, plateX, plateZ, cupDist, cupX,
    cupR: HINGE_CUP_DIA / 2,
    knuckleX, knuckleZ,
    armStartX, armStartZ, armEndX, armEndZ, armBodyX,
    cupLinkStartX: cupX + 3.5, cupLinkStartZ: zFace - 3.0,
    cupLinkAnchorX: cupX + 4.5, cupLinkAnchorZ: zFace - 3.0,
    armLength: Math.hypot(knuckleX - armStartX, knuckleZ - armStartZ)
  };
}

// Kąt (stopnie, 0..180) między korpusem (przegub -> płytka) a łącznikiem miseczki
// (przegub -> punkt zaczepu na łączniku) przy otwarciu openDeg. 0° ~59°, 90° ~149°, 110° ~169°.
export function hingeKneeDeg(openDeg, type = 'cup', opts = {}) {
  const L = hingeLayout(type, opts);
  const ax = L.plateX - L.knuckleX, az = L.plateZ - L.knuckleZ;
  const bx0 = L.cupLinkAnchorX - L.knuckleX, bz0 = L.cupLinkAnchorZ - L.knuckleZ;
  const th = (Number(openDeg) || 0) * Math.PI / 180;
  const bx = bx0 * Math.cos(th) + bz0 * Math.sin(th);
  const bz = -bx0 * Math.sin(th) + bz0 * Math.cos(th);
  const na = Math.hypot(ax, az), nb = Math.hypot(bx, bz);
  if (na < 1e-6 || nb < 1e-6) return 0;
  const dot = Math.max(-1, Math.min(1, (ax * bx + az * bz) / (na * nb)));
  return Math.acos(dot) * 180 / Math.PI;
}

function roundedRectShape(w, l, r) {
  const s = new THREE_SHAPE();
  const x = -w / 2, y = 0;
  const rr = Math.min(r, w / 2 - 0.01, l / 2 - 0.01);
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + l - rr);
  s.quadraticCurveTo(x + w, y + l, x + w - rr, y + l);
  s.lineTo(x + rr, y + l);
  s.quadraticCurveTo(x, y + l, x, y + l - rr);
  s.lineTo(x, y + rr);
  s.quadraticCurveTo(x, y, x + rr, y);
  return s;
}

// Pierścień z wycięciem (wycięcie na +X).
// Prostokąt centrowany w (0,0) — np. stopka miseczki z otworem.
function roundedPlateShape(w, h, r) {
  const s = new THREE_SHAPE();
  const rr = Math.min(r, w / 2 - 0.01, h / 2 - 0.01);
  s.moveTo(-w / 2 + rr, -h / 2);
  s.lineTo(w / 2 - rr, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + rr);
  s.lineTo(w / 2, h / 2 - rr);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - rr, h / 2);
  s.lineTo(-w / 2 + rr, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - rr);
  s.lineTo(-w / 2, -h / 2 + rr);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + rr, -h / 2);
  return s;
}

// Arkusz: x od 0..len, y -w/2..w/2, zaokrąglone rogi.
function roundedSheetShape(len, w, r) {
  const s = new THREE_SHAPE();
  const rr = Math.min(r, w / 2 - 0.01, len / 2 - 0.01);
  s.moveTo(rr, -w / 2);
  s.lineTo(len - rr, -w / 2);
  s.quadraticCurveTo(len, -w / 2, len, -w / 2 + rr);
  s.lineTo(len, w / 2 - rr);
  s.quadraticCurveTo(len, w / 2, len - rr, w / 2);
  s.lineTo(rr, w / 2);
  s.quadraticCurveTo(0, w / 2, 0, w / 2 - rr);
  s.lineTo(0, -w / 2 + rr);
  s.quadraticCurveTo(0, -w / 2, rr, -w / 2);
  return s;
}

function ringArcShape(rOut, rIn, gap) {
  const s = new THREE_SHAPE();
  const a0 = gap / 2, a1 = Math.PI * 2 - gap / 2;
  s.moveTo(Math.cos(a0) * rOut, Math.sin(a0) * rOut);
  s.absarc(0, 0, rOut, a0, a1, false);
  s.lineTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
  s.absarc(0, 0, rIn, a1, a0, true);
  s.closePath();
  return s;
}

function rectHole(x0, y0, w, h) {
  const p = new THREE_PATH();
  p.moveTo(x0 - w / 2, y0 - h / 2);
  p.lineTo(x0 + w / 2, y0 - h / 2);
  p.lineTo(x0 + w / 2, y0 + h / 2);
  p.lineTo(x0 - w / 2, y0 + h / 2);
  p.closePath();
  return p;
}

let THREE_REF = null;
let THREE_SHAPE = null;
let THREE_PATH = null;

// Powierzchnia obrotowa gniazda: profil [[r,z],...] od rantu (0) w głąb (+z), normalne do widza (-z).
function revolveBowl(points, seg) {
  const T = THREE_REF;
  const cols = seg + 1;
  const pos = [], idx = [], uv = [];
  for (let i = 0; i < points.length; i++) {
    const r = points[i][0], z = points[i][1];
    for (let j = 0; j < cols; j++) {
      const a = (j / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, z);
      uv.push(j / seg, i / (points.length - 1));
    }
  }
  for (let i = 0; i < points.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * cols + j, b = (i + 1) * cols + j, c = i * cols + j + 1, d = (i + 1) * cols + j + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildHingeShape(T, type, opts = {}) {
  THREE_REF = T;
  THREE_SHAPE = T.Shape;
  THREE_PATH = T.Path;
  const L = hingeLayout(type, opts);
  const { width, t, half, zFace, isGlass, isCorner, isHalf, isInset, isPush, isFlap,
    insetMount, armLen, plateX, plateZ, cupX, cupR, knuckleX, knuckleZ } = L;
  const door = new T.Group();
  const fixed = new T.Group();
  door.name = 'door'; fixed.name = 'fixed';

  const steelMat = () => { const m = new T.MeshStandardMaterial({ color: 0xc9cdd2, metalness: 0.95, roughness: 0.2 }); m.name = 'Steel'; return m; };
  const steelDarkMat = () => { const m = new T.MeshStandardMaterial({ color: 0x8b9199, metalness: 0.9, roughness: 0.35 }); m.name = 'SteelDark'; return m; };
  const darkMat = () => { const m = new T.MeshStandardMaterial({ color: 0x24272b, metalness: 0.7, roughness: 0.42 }); m.name = 'Dark'; return m; };
  const plasticMat = () => { const m = new T.MeshStandardMaterial({ color: 0x0e0f12, metalness: 0.04, roughness: 0.6 }); m.name = 'Plastic'; return m; };
  const steel = steelMat();
  const steelDark = steelDarkMat();
  const dark = darkMat();
  const plastic = plasticMat();
  const mark = (m, part) => {
    m.userData.isHardware = true; m.castShadow = true; m.receiveShadow = true;
    if (part) m.userData.part = part;
    return m;
  };
  const addBox = (parent, w, h, d, x, y, z, mat, part, ry) => {
    const m = mark(new T.Mesh(new T.BoxGeometry(w, h, d), mat), part);
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    parent.add(m); return m;
  };
  const addCyl = (parent, r, len, axis, x, y, z, mat, seg, part, openEnded) => {
    const m = mark(new T.Mesh(new T.CylinderGeometry(r, r, len, seg || 20, 1, !!openEnded), mat), part);
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    else if (axis === 'x') m.rotation.z = Math.PI / 2;
    m.position.set(x, y, z); parent.add(m); return m;
  };
  const coneHead = (parent, rFront, rBack, len, axis, x, y, z, mat, part) => {
    const m = mark(new T.Mesh(new T.CylinderGeometry(rFront, rBack, len, 24), mat), part);
    if (axis === 'z') m.rotation.x = -Math.PI / 2;
    else if (axis === 'x') m.rotation.z = Math.PI / 2;
    m.position.set(x, y, z); parent.add(m); return m;
  };
  const beam = (parent, x1, z1, x2, z2, heightY, thickX, mat, y, part) => {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.max(1, Math.hypot(dx, dz));
    const m = mark(new T.Mesh(new T.BoxGeometry(thickX, heightY, len), mat), part);
    m.position.set((x1 + x2) / 2, y || 0, (z1 + z2) / 2);
    m.rotation.y = Math.atan2(dx, dz);
    parent.add(m); return m;
  };
  const crossSlot = (parent, x, y, z, axis, s, mat) => {
    const d = 0.34;
    if (axis === 'z') {
      addBox(parent, s, 0.62, d, x, y, z, mat);
      addBox(parent, 0.62, s, d, x, y, z, mat);
    } else if (axis === 'x') {
      addBox(parent, d, s, 0.62, x, y, z, mat);
      addBox(parent, d, 0.62, s, x, y, z, mat);
    } else {
      addBox(parent, s, d, 0.62, x, y, z, mat);
      addBox(parent, 0.62, d, s, x, y, z, mat);
    }
  };
  // Płaska blacha: długość w Z, szerokość w Y, grubość w X; opcjonalne okna (prostokątne otwory).
  // holes: [{ z, y, l, w }] w lokalnych współrzędnych geometry (z względem środka, +Z = przód).
  const extrudeSheetZ = (len, w, r, thick, bevel, holes) => {
    const b = bevel;
    const netL = Math.max(0.6, len - 2 * b);
    const netW = Math.max(0.6, w - 2 * b);
    const shape = roundedSheetShape(netL, netW, Math.max(0.15, r - b));
    if (holes && holes.length) {
      for (const h of holes) {
        const xc = netL / 2 - h.z; // kształt x=0 -> przód (+Z)
        shape.holes.push(rectHole(xc, h.y || 0, h.l, h.w));
      }
    }
    const g = new T.ExtrudeGeometry(shape, { depth: Math.max(0.15, thick - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 6 });
    g.rotateY(Math.PI / 2);
    g.computeBoundingBox();
    const bb = g.boundingBox;
    g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -(bb.min.z + bb.max.z) / 2);
    return g;
  };
  const extrudeXY = (w, h, r, depth, bevel, segs) => {
    const b = bevel;
    const shape = roundedPlateShape(Math.max(0.3, w - 2 * b), Math.max(0.3, h - 2 * b), Math.max(0.12, r - b));
    const g = new T.ExtrudeGeometry(shape, { depth: Math.max(0.15, depth - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: segs || 2, curveSegments: 6 });
    g.computeBoundingBox();
    const bb = g.boundingBox;
    g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -(bb.min.z + bb.max.z) / 2);
    return g;
  };
  const extrudeZ = (w, l, r, height, bevel, segs) => {
    const b = bevel;
    const shape = roundedRectShape(Math.max(0.3, w - 2 * b), Math.max(0.5, l - 2 * b), Math.max(0.12, r - b));
    const g = new T.ExtrudeGeometry(shape, { depth: Math.max(0.15, height - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: segs || 2, curveSegments: 6 });
    g.rotateX(Math.PI / 2);
    g.computeBoundingBox();
    const bb = g.boundingBox;
    g.translate(0, -(bb.min.y + bb.max.y) / 2, -bb.min.z);
    return g;
  };
  const addExtrude = (parent, w, l, r, height, bevel, x, z, ry, y, mat, part) => {
    const m = mark(new T.Mesh(extrudeZ(w, l, r, height, bevel, 2), mat), part);
    m.position.set(x, y || 0, z);
    m.rotation.y = ry || 0;
    parent.add(m); return m;
  };
  const helixGeometry = (radius, wire, turns, length) => {
    const n = Math.max(20, Math.round(turns * 7));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * turns * Math.PI * 2;
      pts.push(new T.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, (i / n) * length));
    }
    const curve = new T.CatmullRomCurve3(pts);
    return new T.TubeGeometry(curve, n * 2, wire, 4, false);
  };

  if (isGlass) {
    const cxG = half - 22;
    for (const sz of [-1, 1]) {
      addBox(door, 38, 42, 2.4, cxG, 0, sz * (t / 2 + 1.6), steel);
      addBox(door, 32, 36, 0.4, cxG, 0, sz * (t / 2 + 0.2), plastic, 'glass-pad');
    }
    for (const dx of [-13, 13]) {
      for (const dy of [-14, 14]) {
        addCyl(door, 1.5, t + 6.4, 'z', cxG + dx, dy, 0, dark, 12);
        coneHead(door, 2.4, 2.0, 1.4, 'z', cxG + dx, dy, t / 2 + 3.3, dark, 'glass-screw');
        coneHead(door, 2.4, 2.0, 1.4, 'z', cxG + dx, dy, -(t / 2 + 3.3), dark, 'glass-screw');
      }
    }
    const kx = half - 19, kz = zFace - 16;
    beam(door, cxG, zFace - 1.5, kx, kz, 11, 12, steel, 0);
    beam(door, kx, kz, plateX - 1, plateZ + 16, 14, 10, steel, 0);
    addCyl(door, 4.6, 7, 'y', kx, 4.5, kz, steel, 18);
    addCyl(door, 4.6, 7, 'y', kx, -4.5, kz, steel, 18);
    addCyl(door, 3.7, 2.2, 'y', kx, 0, kz, dark, 16);
  } else {
    // ================== MISECZKA Ø35 — płaska tłoczona stopka ~42×54×1,7 ==================
    const bf = 0.55;
    const flangeShape = roundedPlateShape(42 - 2 * bf, 54 - 2 * bf, 17 - bf);
    const holePath = new THREE_PATH();
    holePath.absarc(0, 0, 17.75, 0, Math.PI * 2, true);
    flangeShape.holes.push(holePath);
    const flangeGeo = new T.ExtrudeGeometry(flangeShape, { depth: 0.6, bevelEnabled: true, bevelThickness: bf, bevelSize: bf, bevelSegments: 2, curveSegments: 26 });
    flangeGeo.translate(0, 0, -(0.6 + 2 * bf) / 2);
    const flange = mark(new T.Mesh(flangeGeo, steel), 'cup-flange');
    flange.position.set(cupX, 0, zFace - 0.95);
    door.add(flange);
    // Cienka wytłoczona krawędź (pierścień ~1,3 mm) wokół otworu z wycięciem od strony przegubu (+X).
    const rimArcShape = ringArcShape(18.55, 17.35, 0.95);
    const rimGeo = new T.ExtrudeGeometry(rimArcShape, { depth: 0.25, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.22, bevelSegments: 2, curveSegments: 26 });
    rimGeo.translate(0, 0, -(0.25 + 0.44) / 2);
    const rim = mark(new T.Mesh(rimGeo, steel), 'cup-rim');
    rim.position.set(cupX, 0, zFace - 2.0);
    door.add(rim);
    // Głębokie metalowe gniazdo (3 mm wizualnej głębokości przed licem drzwi — drzwi nie mają CSG).
    const bowl = mark(new T.Mesh(revolveBowl([
      [17.35, 0], [17.2, 0.5], [16.6, 1.1], [15.3, 1.9], [13.2, 2.5], [10.2, 2.85], [6.8, 2.98], [0.5, 3.0]
    ], 44), steel), 'cup');
    bowl.position.set(cupX, 0, zFace - 3.0);
    door.add(bowl);
    // Czarny wkład plastikowy w dnie gniazda (jak na zdjęciu) + euro-śruba krzyżowa.
    const insert = mark(new T.Mesh(new T.CylinderGeometry(11.4, 11.4, 0.6, 32), plastic), 'cup-insert');
    insert.rotation.x = -Math.PI / 2;
    insert.position.set(cupX, 0, zFace - 0.55);
    door.add(insert);
    coneHead(door, 4.9, 4.1, 1.6, 'z', cupX, 0, zFace - 1.55, steel, 'euro-screw');
    crossSlot(door, cupX, 0, zFace - 2.38, 'z', 7.0, dark);
    // Płaszcz miseczki w płycie (X-ray) + 2 wkręty stożkowe w skrzydłach stopki (co 21,5 mm — drilling.js).
    addCyl(door, 17.3, 9.0, 'z', cupX, 0, zFace + 4.6, steel, 36, 'cup-shell');
    for (const sy of [-1, 1]) {
      coneHead(door, 2.95, 2.1, 1.5, 'z', cupX, sy * 21.5, zFace - 1.95, steel, 'cup-screw');
      crossSlot(door, cupX, sy * 21.5, zFace - 2.72, 'z', 4.2, dark);
      const ring = mark(new T.Mesh(new T.TorusGeometry(3.25, 0.38, 8, 22), steel), 'cup-countersink');
      ring.position.set(cupX, sy * 21.5, zFace - 1.82);
      door.add(ring);
    }

    // ================== ŁĄCZNIK MISECZKI (człon 2, płaski pas, obraca się z drzwiami) ==================
    // S244e: przegub (bęben + ucha) cofnięty o ~grubość płyty od krawędzi skrzydła - wcześniej bęben Ø8 (r 4) przy x=half wystawał 4 mm za krawędź i był widoczny jako jasny fragment w szczelinie między drzwiami. Układ/kinematyka bez zmian.
    const kx = insetMount ? knuckleX : knuckleX - 4.0, kz = knuckleZ;
    const lkStartX = L.cupLinkStartX, lkStartZ = L.cupLinkStartZ;
    const lkLen = Math.max(6, kx - lkStartX);
    if (insetMount) {
      // S271: przy drzwiach wpuszczonych przegub jest na licu frontu - łącznik miseczki skręca do przodu
      beam(door, lkStartX, lkStartZ, kx, kz, 11.0, 3.4, steel, 0, 'cup-link');
    } else {
      addExtrude(door, 3.4, lkLen + 1.2, 1.4, 11.0, 0.85, lkStartX, lkStartZ, Math.PI / 2, 0, steel, 'cup-link');
    }
    // Przetłoczenie wzdłużne pasa (żebro) + sworzeń na końcu miseczki.
    addBox(door, Math.max(4, lkLen * 0.62), 6.6, 0.8, lkStartX + lkLen * 0.5, 0, lkStartZ - 1.9, steel, 'cup-link-rib');
    addCyl(door, 2.6, 8.2, 'y', L.cupLinkAnchorX, 0, L.cupLinkAnchorZ, steel, 20, 'cup-link-anchor');
    // Przegub: bęben Ø8 na osi obrotu + bolec z łbami.
    addCyl(door, 4.0, 8.8, 'y', kx, 0, kz, steel, 22, 'knuckle');
    addCyl(door, 1.5, 16.0, 'y', kx, 0, kz, dark, 14, 'knuckle-pin');
    coneHead(door, 2.6, 2.1, 1.1, 'y', kx, 8.1, kz, steel, 'knuckle-pin');
    const knCap = coneHead(door, 2.6, 2.1, 1.1, 'y', kx, -8.1, kz, steel, 'knuckle-pin');
    knCap.rotation.x = Math.PI;

    // ================== KORPUS RAMIENIA (człon 1, wąska płaska blacha na płytce) ==================
    const armX = L.armStartX;
    const z0 = L.armStartZ, z1 = L.armEndZ;
    const zc = (z0 + z1) / 2;
    const bodyLen = z1 - z0;
    const armThick = 5.0, armW = 13.0;
    const faceX = armX - armThick / 2; // lico korpusu od strony wnętrza szafki
    // Okna w blasze: 2 kwadratowe na śruby płytki (jak na zdjęciu) + szczelina między nimi.
    const screwZ = [plateZ - HINGE_PLATE_SCREW_DZ, plateZ + HINGE_PLATE_SCREW_DZ];
    const holes = [
      { z: screwZ[0] - zc, y: 0, l: 9.4, w: 8.6 },
      { z: screwZ[1] - zc, y: 0, l: 9.4, w: 8.6 },
      { z: -zc + plateZ, y: 0, l: 5.2, w: 5.2 }
    ];
    const armMesh = mark(new T.Mesh(extrudeSheetZ(bodyLen, armW, 4.6, armThick, 0.7, holes), steel), 'arm');
    armMesh.position.set(armX, 0, zc);
    fixed.add(armMesh);
    // Przetłoczenia: 2 wzdłużne fałdy przy krawędziach + 3 krótkie linie z tyłu (styl tłoczonej blachy).
    for (const sy of [-1, 1]) {
      const rail = mark(new T.Mesh(extrudeSheetZ(bodyLen * 0.72, 1.3, 0.5, 0.5, 0.16), steel), 'arm-rib');
      rail.position.set(faceX - 0.16, sy * 5.3, z0 + bodyLen * 0.54);
      fixed.add(rail);
    }
    for (let i = 0; i < 3; i++) {
      const rib = mark(new T.Mesh(extrudeSheetZ(1.1, 7.6, 0.5, 0.45, 0.14), steel), 'arm-rib');
      rib.position.set(faceX - 0.16, 0, z0 + 5.2 + i * 2.3);
      fixed.add(rib);
    }
    // Mały czarny klips zatrzaskowy wpuszczony w blachę (ramka + klips + języczek) przy przegubie.
    const zcClip = z1 - 12.0;
    const frame = mark(new T.Mesh(extrudeSheetZ(14.0, 11.2, 2.2, 0.7, 0.26), dark), 'clip-frame');
    frame.position.set(faceX - 0.14, 0, zcClip);
    fixed.add(frame);
    const clip = mark(new T.Mesh(extrudeSheetZ(11.4, 9.2, 1.8, 1.2, 0.42), plastic), 'clip');
    clip.position.set(faceX - 0.58, 0, zcClip);
    fixed.add(clip);
    const lever = mark(new T.Mesh(extrudeSheetZ(6.6, 2.8, 1.2, 0.9, 0.28), plastic), 'clip-lever');
    lever.position.set(faceX - 0.72, 0, zcClip - 5.2);
    fixed.add(lever);
    addCyl(fixed, 1.6, 10.2, 'x', faceX - 0.85, 0, zcClip, dark, 14, 'clip-pin');
    // Sprężyna: drobna, ciemna, schowana w blasze — widoczna tylko przez małą szczelinę (okno w ramieniu).
    const sLen = 5.4;
    const coil = mark(new T.Mesh(helixGeometry(0.95, 0.24, 4, sLen), steelDark), 'spring-coil');
    coil.position.set(faceX + 1.25, 0, plateZ - sLen / 2);
    fixed.add(coil);
    // Mały wkręt na licu ramienia przy przegubie (jak na zdjęciu — przy krawędzi).
    coneHead(fixed, 2.3, 1.8, 1.3, 'x', faceX - 0.5, 0, z1 - 4.6, steel, 'arm-screw');
    crossSlot(fixed, faceX - 1.16, 0, z1 - 4.6, 'x', 3.4, dark);
    // ===== przedni widelec (smukłe ucha przegubu) =====
    const fdx0 = kx - armX, fdz0 = kz - z1;
    const flen = Math.hypot(fdx0, fdz0) || 1;
    const ryF = Math.atan2(fdx0 / flen, fdz0 / flen);
    for (const sy of [-1, 1]) {
      addExtrude(fixed, 3.8, flen + 1.2, 1.3, 2.8, 0.55, armX, z1, ryF, sy * 4.7, steel, 'arm-fork');
      addCyl(fixed, 4.25, 2.6, 'y', kx, sy * 4.9, kz, steel, 20, 'knuckle-ear');
    }
    if (isPush) {
      const push = mark(new T.Mesh(new T.CylinderGeometry(1.8, 1.8, 7.0, 12), steelDark), 'push-spring');
      push.position.set(faceX - 1.4, 0, z0 + bodyLen * 0.8);
      push.rotation.x = Math.PI / 2;
      fixed.add(push);
    }
  }

  // ================== PŁYTKA MONTAŻOWA 48×20×3 (cienka tłoczona blacha, pod ramieniem) ==================
  const plateB = 0.55;
  const plateShape = roundedPlateShape(HINGE_PLATE_LEN - 2 * plateB, HINGE_PLATE_W - 2 * plateB, 4.0 - plateB);
  const plateGeo = new T.ExtrudeGeometry(plateShape, { depth: HINGE_PLATE_T - 2 * plateB, bevelEnabled: true, bevelThickness: plateB, bevelSize: plateB, bevelSegments: 3, curveSegments: 8 });
  plateGeo.rotateY(Math.PI / 2); // x kształtu -> -Z (długość 48), y -> Y (20), z -> X (grubość 3)
  plateGeo.computeBoundingBox();
  const pbb = plateGeo.boundingBox;
  plateGeo.translate(-(pbb.min.x + pbb.max.x) / 2, -(pbb.min.y + pbb.max.y) / 2, -(pbb.min.z + pbb.max.z) / 2);
  const plate = mark(new T.Mesh(plateGeo, steel), 'plate');
  plate.position.set(plateX + 0.5, 0, plateZ);
  fixed.add(plate);
  const pFaceX = plateX - 1.0; // lico płytki od strony wnętrza szafki
  if (isFlap) {
    addBox(fixed, 8, 26, 16, plateX + 4, 0, plateZ, steel, 'plate');
    addCyl(fixed, 3.0, 12, 'y', plateX + 4, 0, plateZ + 2, dark, 14, 'plate-pin');
  }
  // 2 śruby stożkowe z krzyżakiem wzdłuż płytki (widoczne w oknach ramienia) + 2 otwory.
  for (const sz of [-1, 1]) {
    const zs = plateZ + sz * HINGE_PLATE_SCREW_DZ;
    coneHead(fixed, 3.3, 2.2, 1.7, 'x', pFaceX - 0.85, 0, zs, steel, 'plate-screw');
    crossSlot(fixed, pFaceX - 1.74, 0, zs, 'x', 4.5, dark);
    addCyl(fixed, 4.0, 0.3, 'x', pFaceX - 0.04, 0, zs, dark, 20, 'plate-hole');
    const ring = mark(new T.Mesh(new T.TorusGeometry(4.0, 0.38, 8, 24), steel), 'plate-countersink');
    ring.rotation.y = Math.PI / 2;
    ring.position.set(pFaceX - 0.1, 0, zs);
    fixed.add(ring);
  }
  // 2 otwory bazowe w płytce (widoczne przy tylnym końcu płytki, zgodnie z drilling.js Ø10 w panelu).
  for (const sy of [-1, 1]) {
    addCyl(fixed, 2.1, 0.24, 'x', pFaceX - 0.04, sy * 7.4, plateZ - 21, dark, 18, 'plate-hole-base');
    const ring = mark(new T.Mesh(new T.TorusGeometry(2.15, 0.32, 8, 20), steel), 'plate-hole-base');
    ring.rotation.y = Math.PI / 2;
    ring.position.set(pFaceX - 0.1, sy * 7.4, plateZ - 21);
    fixed.add(ring);
  }

  door.traverse((o) => { if (o.isMesh) { o.userData.isHardware = true; o.castShadow = true; o.receiveShadow = true; } });
  fixed.traverse((o) => { if (o.isMesh) { o.userData.isHardware = true; o.castShadow = true; o.receiveShadow = true; } });
  return { door, fixed };
}

export const HINGE_SHAPE_TYPES = ['cup', 'cup-half', 'cup-inset', 'cup-corner', 'cup-push', 'glass', 'flap'];
