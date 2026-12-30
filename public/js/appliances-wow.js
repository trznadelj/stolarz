// S496: WOW pack — proceduralne elementy katalogu Dodaj (bez GLB): okap downdraft, zlew farmhouse/belfast,
// kratka wentylacyjna scienna. Wydzielone z appliances.js (limit linii), wywolywane z applianceGroup.
import * as THREE from 'three';

export function buildWowPackAppliance(el, g) {
  const app = el && el.appliance;
  if (app !== 'sink-farmhouse' && app !== 'hood-downdraft' && app !== 'vent-grille-wall' && app !== 'vent-grille-round' && app !== 'vent-grille-square') return false;
  const w = Number(el.width) || 600, h = Number(el.height) || 200, d = Number(el.depth) || 400;
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.9, roughness: 0.35 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.8, roughness: 0.4 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b0c0e, metalness: 0.55, roughness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.35 });
  const mk = (bw, bh, bd, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  const cyl = (r, len, mat, x, y, z, axis) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 24), mat);
    m.position.set(x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    else if (axis === 'z') m.rotation.x = Math.PI / 2;
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  if (app === 'sink-farmhouse') {
    // zlew farmhouse / belfast — ceramiczny, widoczny fartuch z przodu (przed frontem szafki), misa od gory
    const ww = Math.max(400, w || 600), hh = Math.max(180, h || 250), dd = Math.max(360, d || 550);
    const ceramic = new THREE.MeshStandardMaterial({ color: 0xf3f2ed, metalness: 0.02, roughness: 0.26 });
    const ceramicIn = new THREE.MeshStandardMaterial({ color: 0xdedcd5, metalness: 0.02, roughness: 0.36 });
    const drainDark2 = new THREE.MeshStandardMaterial({ color: 0x14171b, metalness: 0.3, roughness: 0.5 });
    const apronH = Math.max(160, Math.min(hh, 240));
    const apronT = 42;
    const frontZ = dd / 2; // lico fartucha na zewnatrz (przed frontem szafki)
    const addPart = (m, part) => { m.userData.sinkPart = part; g.add(m); return m; };
    addPart(mk(ww, apronH, apronT, ceramic, 0, -apronH / 2, frontZ - apronT / 2), 'apron');
    addPart(mk(ww - 16, 14, 6, ceramicIn, 0, -apronH + 7, frontZ - 2), 'apron-foot');
    const wallT = Math.max(18, Math.min(28, ww * 0.035));
    const bodyD = Math.max(260, dd - apronT - 10);
    const bodyZ = frontZ - apronT - bodyD / 2;
    const sideH = apronH - 22;
    const wallY = -apronH + 22 + sideH / 2;
    addPart(mk(ww - 4, 22, bodyD, ceramicIn, 0, -apronH + 11, bodyZ), 'basin-bottom');
    addPart(mk(wallT, sideH, bodyD, ceramicIn, -ww / 2 + wallT / 2, wallY, bodyZ), 'basin');
    addPart(mk(wallT, sideH, bodyD, ceramicIn, ww / 2 - wallT / 2, wallY, bodyZ), 'basin');
    addPart(mk(ww - 2 * wallT, sideH, wallT, ceramicIn, 0, wallY, bodyZ - bodyD / 2 + wallT / 2), 'basin');
    addPart(mk(ww - 2 * wallT, sideH, wallT, ceramicIn, 0, wallY, bodyZ + bodyD / 2 - wallT / 2), 'basin');
    addPart(cyl(24, 5, steel, 0, -apronH + 24 + 2.5, bodyZ, 'y'), 'drain');
    addPart(cyl(9, 6, drainDark2, 0, -apronH + 24 + 3.2, bodyZ, 'y'), 'drain');
    g.userData.sink = { type: 'farmhouse', apron: true, apronH, apronT, frontZ, bodyD, bodyZ };
    return true;
  }
  if (app === 'hood-downdraft') {
    // okap downdraft — wpuszczony w blat, wysuwany szklany panel + szczelinowy wlot u gory
    const ww = Math.max(300, w || 900), hh = Math.max(160, h || 850), dd = Math.max(80, d || 140);
    const flangeH = 16, headH = 18;
    const panelH = Math.max(100, hh - flangeH - 22 - headH);
    g.add(mk(ww, flangeH, dd, darkSteel, 0, flangeH / 2, 0));
    g.add(mk(ww - 16, 22, dd - 16, steel, 0, flangeH + 11, 0));
    g.add(mk(ww - 40, panelH, 12, glass, 0, flangeH + 22 + panelH / 2, 0));
    g.add(mk(ww - 30, headH, 24, darkSteel, 0, flangeH + 22 + panelH + headH / 2, 0));
    const slotN = 5;
    for (let i = 0; i < slotN; i++) {
      const sx = -ww / 2 + 60 + i * ((ww - 120) / (slotN - 1));
      g.add(mk(Math.max(20, ww * 0.09), 5, 18, steel, sx, flangeH + 22 + panelH + 2, 0));
    }
    g.userData.downdraft = { extended: true, panelH, flangeH };
    return true;
  }
  // S629 (WOW pack): kratka scienna okrągła — okrągła rama, żaluzja pozioma przycięta do koła, 4 śruby.
  const frameM = new THREE.MeshStandardMaterial({ color: 0xf5f5f2, roughness: 0.45, metalness: 0.03 });
  const slatM = new THREE.MeshStandardMaterial({ color: 0xe6e8e8, roughness: 0.5, metalness: 0.03 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.85 });
  const screwM = new THREE.MeshStandardMaterial({ color: 0xcfd3d6, metalness: 0.8, roughness: 0.3 });
  const addV = (mesh, part) => { mesh.userData.ventPart = part; g.add(mesh); return mesh; };
  if (app === 'vent-grille-round') {
    const R = Math.min(w, h) / 2, tube = Math.max(6, Math.min(w, h) * 0.06);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.max(4, R - tube), tube, 10, 32), frameM);
    ring.position.set(0, h / 2, d / 2 - 4); ring.castShadow = true; ring.receiveShadow = true; addV(ring, 'frame');
    const hub = new THREE.Mesh(new THREE.TorusGeometry(Math.max(4, R * 0.42), tube * 0.6, 8, 24), frameM);
    hub.position.set(0, h / 2, d / 2 - 3); hub.castShadow = true; hub.receiveShadow = true; addV(hub, 'divider');
    const duct = new THREE.Mesh(new THREE.CircleGeometry(Math.max(4, R - 2), 24), darkM);
    duct.position.set(0, h / 2, -d / 2 + 4); addV(duct, 'duct');
    const innerR = Math.max(4, R - tube - 2);
    const slatN = Math.max(4, Math.round((innerR * 2) / 16));
    for (let i = 0; i < slatN; i++) {
      const yy = -innerR + (2 * innerR) * (i + 0.5) / slatN;
      const half = Math.sqrt(Math.max(0, innerR * innerR - yy * yy));
      if (half < 6) continue;
      const sl = new THREE.Mesh(new THREE.BoxGeometry(half * 2 - 4, 2.6, 12), slatM);
      sl.position.set(0, h / 2 + yy, 3); sl.rotation.x = -0.6; sl.castShadow = true; sl.receiveShadow = true; addV(sl, 'slat');
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) addV(cyl(3, 1.6, screwM, sx * R * 0.72, h / 2 + sy * R * 0.72, d / 2 - 0.8, 'z'), 'screw');
    g.userData.ventType = 'round';
    return true;
  }
  // vent-grille-wall / vent-grille-square — kratka scienna kwadratowa: ramka, pozioma zaluzja, pionowy dzielnik, 4 sruby
  const ft = Math.max(10, Math.min(w, h) * 0.1);
  const frontZ = d / 2 - 4;
  addV(mk(w, ft, 10, frameM, 0, h - ft / 2, frontZ), 'frame');
  addV(mk(w, ft, 10, frameM, 0, ft / 2, frontZ), 'frame');
  addV(mk(ft, h - 2 * ft, 10, frameM, -(w / 2 - ft / 2), h / 2, frontZ), 'frame');
  addV(mk(ft, h - 2 * ft, 10, frameM, w / 2 - ft / 2, h / 2, frontZ), 'frame');
  addV(mk(w - 16, h - 16, 8, darkM, 0, h / 2, -d / 2 + 4), 'duct');
  addV(mk(w - 20, h - 20, 2, darkM, 0, h / 2, -2), 'back');
  const innerW = w - 2 * ft - 4;
  const slatN = Math.max(4, Math.round((h - 2 * ft - 8) / 15));
  const y0 = ft + 7, y1 = h - ft - 7;
  for (let i = 0; i < slatN; i++) {
    const y = slatN > 1 ? y0 + (y1 - y0) * i / (slatN - 1) : h / 2;
    const sl = new THREE.Mesh(new THREE.BoxGeometry(innerW, 2.6, 12), slatM);
    sl.position.set(0, y, 3);
    sl.rotation.x = -0.6;
    sl.castShadow = true; sl.receiveShadow = true;
    addV(sl, 'slat');
  }
  addV(mk(6, h - 2 * ft - 6, 10, frameM, 0, h / 2, 4), 'divider');
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) addV(cyl(3, 1.6, screwM, sx * (w / 2 - ft / 2), sy > 0 ? h - 7 : 7, d / 2 - 0.8, 'z'), 'screw');
  g.userData.ventType = app === 'vent-grille-square' ? 'square' : 'wall';
  return true;
}
