// Proceduralna geometria zawiasów meblowych (wspólna dla renderu 3D i generatora GLB).
// Model budowany jest w układzie drzwi (mm): X w prawo, Y w górę, Z na zewnątrz (lico +Z),
// dla zawiasu PRAWEGO (strona zawiasu przy krawędzi x = +width/2), oś zawiasu w y = 0.
// Zwraca { door, fixed }: door — część obracająca się z drzwiami, fixed — płytka na korpusie.
// Typy: cup, cup-half, cup-inset, cup-corner, cup-push, glass (butt ma własny builder w hinge.js).
export function buildHingeShape(THREE, type, opts = {}) {
  const width = opts.width || 600;
  const t = opts.thickness || 18;
  const half = width / 2;
  const zFace = -t / 2;
  const door = new THREE.Group();
  const fixed = new THREE.Group();
  door.name = 'door'; fixed.name = 'fixed';

  const steel = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.85, roughness: 0.28 });
  steel.name = 'Steel';
  const dark = new THREE.MeshStandardMaterial({ color: 0x54585f, metalness: 0.55, roughness: 0.5 });
  dark.name = 'Dark';
  const pad = new THREE.MeshStandardMaterial({ color: 0x1f2126, metalness: 0.1, roughness: 0.85 });
  pad.name = 'Pad';
  const mark = (m) => { m.userData.isHardware = true; m.castShadow = true; m.receiveShadow = true; return m; };
  const addBox = (parent, w, h, d, x, y, z, mat) => {
    const m = mark(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
    m.position.set(x, y, z); parent.add(m); return m;
  };
  const addCyl = (parent, r, len, axis, x, y, z, mat, seg) => {
    const m = mark(new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg || 20), mat));
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    else if (axis === 'x') m.rotation.z = Math.PI / 2;
    m.position.set(x, y, z); parent.add(m); return m;
  };
  // belka między punktami (x1,z1)-(x2,z2) w płaszczyźnie XZ
  const beam = (parent, x1, z1, x2, z2, heightY, thickX, mat, y) => {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.max(1, Math.hypot(dx, dz));
    const m = mark(new THREE.Mesh(new THREE.BoxGeometry(thickX, heightY, len), mat));
    m.position.set((x1 + x2) / 2, y || 0, (z1 + z2) / 2);
    m.rotation.y = Math.atan2(dx, dz);
    parent.add(m); return m;
  };

  const isGlass = type === 'glass';
  const isCorner = type === 'cup-corner';
  const isHalf = type === 'cup-half';
  const isInset = type === 'cup-inset';
  const isPush = type === 'cup-push';
  const isFlap = type === 'flap';
  // klapowy: krótkie ramię (montaż w górze szafki, front uchylny do góry)
  const armLen = isFlap ? 18 : (isCorner ? 24 : (isInset ? 46 : 34));
  const plateX = half - 15 - (isHalf ? 9.5 : 0) - (isCorner ? -5 : 0); // corner: płytka bliżej krawędzi
  const plateZ = zFace - armLen - 4;

  if (isGlass) {
    // Zawias do drzwi szklanych: zacisk na szkło (dwie okładziny + gumowe podkładki + wkręty), bez miski Ø35.
    const cxG = half - 22;
    for (const sz of [-1, 1]) {
      addBox(door, 38, 42, 2.4, cxG, 0, sz * (t / 2 + 1.6), steel);
      addBox(door, 32, 36, 0.4, cxG, 0, sz * (t / 2 + 0.2), pad);
    }
    for (const dx of [-13, 13]) {
      for (const dy of [-14, 14]) {
        addCyl(door, 1.5, t + 6.4, 'z', cxG + dx, dy, 0, dark, 12);
        addCyl(door, 2.3, 1.4, 'z', cxG + dx, dy, t / 2 + 3.3, dark, 14);
        addCyl(door, 2.3, 1.4, 'z', cxG + dx, dy, -(t / 2 + 3.3), dark, 14);
      }
    }
    const kx = half - 19, kz = zFace - 16;
    beam(door, cxG, zFace - 1.5, kx, kz, 11, 12, steel, 0);
    beam(door, kx, kz, plateX - 1, plateZ + 16, 14, 10, steel, 0);
    addCyl(door, 4.6, 7, 'y', kx, 4.5, kz, steel, 18);
    addCyl(door, 4.6, 7, 'y', kx, -4.5, kz, steel, 18);
    addCyl(door, 3.7, 2.2, 'y', kx, 0, kz, dark, 16);
    addCyl(door, 2.3, 4.2, 'y', kx - 2.5, 5.6, kz + 4, dark, 12);
    addCyl(door, 2.3, 4.2, 'y', kx + 3, 5.6, kz - 4, dark, 12);
    // mały tłumik
    addCyl(door, 3.4, 12, 'z', cxG - 4, -3, zFace - 9, dark, 14);
  } else {
    // --- miska Ø35x13 + kołnierz Ø48 (lekko eliptyczny w X, by nie wystawał za krawędź drzwi) ---
    const cupDist = isCorner ? 19 : 21.5;
    const cx = half - cupDist;
    addCyl(door, 17.5, 12, 'z', cx, 0, zFace + 6, steel, 32); // korpus miski w płycie
    const flange = addCyl(door, 24, 2.4, 'z', cx, 0, zFace - 1.2, steel, 40);
    flange.scale.x = Math.min(24, half - cx) / 24; // kołnierz Ø48 w osi Y, przycięty przy krawędzi
    addCyl(door, 15, 0.8, 'z', cx, 0, zFace - 2.45, dark, 28); // ciemne wnętrze miski
    // 4-6 otworów/wkrętów w kołnierzu
    const flangeScrews = [[0, 21.5], [0, -21.5], [-11, 15], [11, 15], [-11, -15], [11, -15]];
    for (const [dx, dy] of flangeScrews) addCyl(door, 2.2, 1.2, 'z', cx + dx, dy, zFace - 2.55, dark, 14);
    // --- ramię dwuczęściowe z przegubem ---
    const kx = cx + (plateX - cx) * 0.45;
    const kz = zFace - armLen * 0.55;
    beam(door, cx, zFace - 2, kx, kz, 11, 12, steel, 0);
    if (isCorner) {
      // krótkie, łamane ramię
      const bxp = kx + (plateX - kx) * 0.55, bzp = kz - (kz - plateZ) * 0.45;
      beam(door, kx, kz, bxp - 5, bzp + 2, 13, 10, steel, 0);
      beam(door, bxp - 5, bzp + 2, plateX - 1, plateZ + 16, 14, 9, steel, 3.5);
    } else {
      beam(door, kx, kz, plateX - 1, plateZ + 16, 14, 10, steel, 0);
    }
    // przegub: dwa barki + ciemna tuleja
    addCyl(door, 4.6, 7, 'y', kx, 4.5, kz, steel, 18);
    addCyl(door, 4.6, 7, 'y', kx, -4.5, kz, steel, 18);
    addCyl(door, 3.7, 2.2, 'y', kx, 0, kz, dark, 16);
    // śruby regulacyjne (ciemne, na ramieniu)
    addCyl(door, 2.3, 4.2, 'y', kx - 2.5, 5.6, kz + 4.5, dark, 12);
    addCyl(door, 2.3, 4.2, 'y', kx + 3, 5.6, kz - 4, dark, 12);
    addCyl(door, 2.4, 3.6, 'y', plateX - 4, 7.2, plateZ + 17, dark, 12);
    // tłumik (push-to-open bez tłumika)
    if (!isPush) {
      const dlen = Math.min(15, Math.max(9, armLen * 0.45));
      addCyl(door, 3.8, dlen, 'z', cx - 8.5, -2.5, zFace - 8 - dlen / 2, dark, 16);
      addCyl(door, 4.3, 1.6, 'z', cx - 8.5, -2.5, zFace - 8 - dlen + 1, steel, 16);
    } else {
      // push-to-open: mały mechanizm sprężynujący zamiast tłumika
      addBox(door, 7, 6, 10, cx - 8, -1.5, zFace - 13, dark);
      addCyl(door, 2.0, 4, 'z', cx - 8, -1.5, zFace - 7, steel, 12);
    }
  }

  // --- płytka montażowa ~50x20 mm na boku korpusu (cienka w X, płaszczyzna YZ) ---
  addBox(fixed, 3, 20, 50, plateX, 0, plateZ, steel);
  if (isFlap) {
    // dodatkowy wspornik montażowy zawiasu klapowego (mocowanie w górnej części szafki)
    addBox(fixed, 8, 26, 16, plateX + 4, 0, plateZ, steel);
    addCyl(fixed, 3.0, 12, 'y', plateX + 4, 0, plateZ + 2, dark, 14);
  }
  // widoczne otwory / wkręty mocujące (4) na licu płytki od strony wnętrza korpusu (-X)
  for (const dy of [-6, 6]) {
    for (const dz of [-16, 16]) {
      addCyl(fixed, 2.1, 1.6, 'x', plateX - 1.9, dy, plateZ + dz, dark, 14);
    }
  }
  // rowki regulacyjne / śruby na płytce
  addBox(fixed, 0.8, 2.0, 14, plateX - 1.75, 0, plateZ, dark);

  door.traverse((o) => { if (o.isMesh) { o.userData.isHardware = true; o.castShadow = true; o.receiveShadow = true; } });
  fixed.traverse((o) => { if (o.isMesh) { o.userData.isHardware = true; o.castShadow = true; o.receiveShadow = true; } });
  return { door, fixed };
}

export const HINGE_SHAPE_TYPES = ['cup', 'cup-half', 'cup-inset', 'cup-corner', 'cup-push', 'glass', 'flap'];
