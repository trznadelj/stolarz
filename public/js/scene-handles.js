import * as THREE from 'three';
import { handleSpecFor, handleHoleSpacing, handleCutLength } from './handles.js';
import { doorLeverMaterial } from './scene-materials.js';
import { HANDLE_LENGTH_ALLOWANCE } from './element-catalog.js';
import { addPreciseHandle } from './handles-precise.js'; // S558: precyzyjne modele uchwytów

export function makeKlamkaGroup() {
  const m = doorLeverMaterial();
  const g = new THREE.Group();
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 8, 24), m);
  rose.rotation.x = Math.PI / 2;
  g.add(rose);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 38, 14), m);
  neck.rotation.x = Math.PI / 2;
  neck.position.z = 23;
  g.add(neck);
  const lever = new THREE.Mesh(new THREE.CapsuleGeometry(10, 88, 5, 14), m);
  lever.rotation.z = Math.PI / 2;
  lever.position.set(-54, 0, 43);
  g.add(lever);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return g;
}
// alongX: skrzydło w płaszczyźnie XY (grubość w Z); inaczej: płaszczyzna ZY (grubość w X)
export function addKlamka(parent, alongX, fsign, uPos, yPos, faceOff) {
  const k = makeKlamkaGroup();
  const off = faceOff == null ? 10 : faceOff;
  let m = 1;
  if (alongX) {
    k.rotation.y = fsign > 0 ? 0 : Math.PI;
    m = fsign > 0 ? 1 : -1;
    if (uPos < 0) m = -m;
    k.position.set(uPos, yPos, fsign * off);
  } else {
    k.rotation.y = fsign > 0 ? Math.PI / 2 : -Math.PI / 2;
    m = fsign > 0 ? -1 : 1;
    k.position.set(fsign * off, yPos, uPos);
  }
  if (m < 0) k.scale.x = -1;
  parent.add(k);
}

// Materiał uchwytu: katalogowe wykończenia PBR (metalness/roughness z element-catalog.js) albo stare modele.
export function handleMaterialFor(spec) {
  if (spec && (spec.metalness != null || spec.roughness != null)) {
    return new THREE.MeshStandardMaterial({
      color: spec.finish,
      metalness: spec.metalness != null ? spec.metalness : 0.85,
      roughness: spec.roughness != null ? spec.roughness : 0.35
    });
  }
  const wood = ((spec && spec.id) || '').indexOf('wood') >= 0 || ((spec && spec.id) || '').indexOf('oak') >= 0;
  return new THREE.MeshStandardMaterial({ color: spec.finish, metalness: wood ? 0.1 : 0.85, roughness: 0.35 });
}

// Geometria wariantów katalogowych (S134): pręt / łuk C / kwadrat 10x10 / krawędziowy + gałki.
function addCatalogHandle(g, spec, spanLimit) {
  const mat = handleMaterialFor(spec);
  const shape = spec.shape;
  const mk = (geo, part) => { const m = new THREE.Mesh(geo, mat); m.userData.handlePart = part; g.add(m); return m; };
  if (shape === 'bar' || shape === 'square' || shape === 'arc') {
    const cc = Math.max(24, handleHoleSpacing(spec, spanLimit || spec.len || 128));
    if (shape === 'bar') {
      const barLen = cc + HANDLE_LENGTH_ALLOWANCE;
      const bar = mk(new THREE.CylinderGeometry(5, 5, barLen, 16), 'grip');
      bar.rotation.z = Math.PI / 2; bar.position.z = 26;
      for (const sx of [-1, 1]) { const p = mk(new THREE.CylinderGeometry(4, 4, 24, 12), 'post'); p.rotation.x = Math.PI / 2; p.position.set(sx * cc / 2, 0, 13); }
    } else if (shape === 'square') {
      const barLen = cc + HANDLE_LENGTH_ALLOWANCE;
      const bar = mk(new THREE.BoxGeometry(barLen, 10, 10), 'grip'); bar.position.z = 26;
      for (const sx of [-1, 1]) { const p = mk(new THREE.BoxGeometry(10, 10, 24), 'post'); p.position.set(sx * cc / 2, 0, 12); }
    } else {
      // łuk / pałąk C: wygięta rurka od otworów montażowych do gripu
      const h = cc / 2;
      const d1 = Math.min(10, h * 0.3), d2 = Math.min(22, h * 0.5);
      const pts = [
        new THREE.Vector3(-h, 0, 0), new THREE.Vector3(-h, 0, 18),
        new THREE.Vector3(-h + d1, 0, 28), new THREE.Vector3(-h + d2, 0, 34),
        new THREE.Vector3(h - d2, 0, 34), new THREE.Vector3(h - d1, 0, 28),
        new THREE.Vector3(h, 0, 18), new THREE.Vector3(h, 0, 0)
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      mk(new THREE.TubeGeometry(curve, Math.max(24, Math.round(cc / 2)), 5, 10, false), 'grip');
    }
  } else if (shape === 'edge') {
    const len = Math.max(60, Math.min(spanLimit || 220, 220));
    const prof = mk(new THREE.BoxGeometry(len, 22, 12), 'profile'); prof.position.z = 6;
    const lip = mk(new THREE.BoxGeometry(len, 3, 14), 'profile'); lip.position.set(0, 9.5, 7);
  } else if (shape === 'inset') {
    // Wpuszczany (profil Gola, S156): nyża w licu frontu — ciemna wnęka + niski próg, prawie równo z frontem.
    const len = Math.max(60, Math.min(spanLimit || 220, 220));
    const recess = mk(new THREE.BoxGeometry(len, 18, 2), 'recess'); recess.position.set(0, 0, 0.8);
    const lip = mk(new THREE.BoxGeometry(len, 3, 4), 'profile'); lip.position.set(0, -9, 1.2);
    const groove = mk(new THREE.BoxGeometry(len - 4, 1.5, 2.6), 'recess'); groove.position.set(0, 6, 0.9);
  } else if (shape === 'hexa') {
    // Krawędziowy Hexa (S156): sześciokątny profil wzdłuż krawędzi frontu.
    const len = Math.max(60, Math.min(spanLimit || 220, 220));
    const body = mk(new THREE.CylinderGeometry(8.5, 8.5, len, 6), 'profile');
    body.rotation.z = Math.PI / 2; body.position.z = 5.5;
    const cap = mk(new THREE.BoxGeometry(len, 4, 10), 'profile'); cap.position.set(0, -9, 3);
  } else if (shape === 'profil3d') {
    // Profilowy 3D (S156): kwadratowy profil krawędziowy z rowkiem chwytnym.
    const len = Math.max(60, Math.min(spanLimit || 220, 220));
    const body = mk(new THREE.BoxGeometry(len, 20, 16), 'profile'); body.position.z = 8;
    const slot = mk(new THREE.BoxGeometry(len - 8, 5, 3), 'recess'); slot.position.z = 17;
  } else if (shape === 'flexa') {
    // Skórzany Flexa (S156): pasek skórzany w pętli między 2 punktami montażowymi + końcówki wg wykończenia.
    const cc = Math.max(48, handleHoleSpacing(spec, spanLimit || spec.len || 128));
    const hh = cc / 2;
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, metalness: 0.02, roughness: 0.82 });
    const near = Math.min(8, hh * 0.25);
    const pts = [
      new THREE.Vector3(-hh, 0, 0), new THREE.Vector3(-hh, 0, 5), new THREE.Vector3(-hh + near, 0, 15),
      new THREE.Vector3(-hh * 0.55, 0, 20), new THREE.Vector3(0, 0, 21),
      new THREE.Vector3(hh * 0.55, 0, 20), new THREE.Vector3(hh - near, 0, 15), new THREE.Vector3(hh, 0, 5), new THREE.Vector3(hh, 0, 0)
    ];
    const strap = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(28, Math.round(cc / 2)), 3.4, 8, false), leatherMat);
    strap.userData.handlePart = 'strap'; g.add(strap);
    for (const sx of [-1, 1]) { const c = mk(new THREE.BoxGeometry(10, 12, 6), 'mount'); c.position.set(sx * hh, 0, 3); }
  } else if (shape === 'rail') {
    // Relingowy UU59/BEN (S156): okrągły pręt na 2 słupkach z kołnierzami, rozstawy 128–384 mm.
    const cc = Math.max(48, handleHoleSpacing(spec, spanLimit || spec.len || 192));
    const barLen = cc + HANDLE_LENGTH_ALLOWANCE;
    const bar = mk(new THREE.CylinderGeometry(6, 6, barLen, 18), 'grip'); bar.rotation.z = Math.PI / 2; bar.position.z = 30;
    for (const sx of [-1, 1]) {
      const post = mk(new THREE.CylinderGeometry(4.5, 4.5, 30, 14), 'post'); post.rotation.x = Math.PI / 2; post.position.set(sx * cc / 2, 0, 15);
      const flange = mk(new THREE.CylinderGeometry(9, 9, 3, 18), 'flange'); flange.rotation.x = Math.PI / 2; flange.position.set(sx * cc / 2, 0, 1.5);
    }
  } else if (shape === 'round') {
    const rad = (spec.size || 30) / 2;
    const stem = mk(new THREE.CylinderGeometry(4, 4, 14, 12), 'neck'); stem.rotation.x = Math.PI / 2; stem.position.z = 7;
    const knob = mk(new THREE.CylinderGeometry(rad, rad * 0.82, 14, 24), 'knob'); knob.rotation.x = Math.PI / 2; knob.position.z = 19;
  } else if (shape === 'tbar') {
    const stem = mk(new THREE.CylinderGeometry(5, 5, 18, 12), 'neck'); stem.rotation.x = Math.PI / 2; stem.position.z = 9;
    const bar = mk(new THREE.CylinderGeometry(5, 5, 40, 14), 'grip'); bar.rotation.z = Math.PI / 2; bar.position.z = 22;
  } else if (shape === 'ceramic') {
    const rad = (spec.size || 35) / 2;
    const stem = mk(new THREE.CylinderGeometry(5, 6, 12, 14), 'neck'); stem.rotation.x = Math.PI / 2; stem.position.z = 6;
    const collar = mk(new THREE.CylinderGeometry(rad * 0.92, rad * 0.55, 4, 20), 'collar'); collar.rotation.x = Math.PI / 2; collar.position.z = 12 + rad * 0.2;
    const head = mk(new THREE.SphereGeometry(rad, 24, 16), 'knob'); head.position.z = 12 + rad * 0.7; head.scale.z = 0.9;
  } else if (shape === 'crystal') {
    const rad = (spec.size || 30) / 2;
    const stem = mk(new THREE.CylinderGeometry(4, 4, 12, 12), 'neck'); stem.rotation.x = Math.PI / 2; stem.position.z = 6;
    const neck = mk(new THREE.CylinderGeometry(6, 6, 4, 14), 'neck'); neck.rotation.x = Math.PI / 2; neck.position.z = 14;
    const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.05, roughness: 0.04, transparent: true, opacity: 0.45, depthWrite: false });
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 0), cm);
    head.position.z = 14 + rad * 0.75; head.scale.z = 0.85; head.userData.handlePart = 'crystal';
    head.castShadow = true; head.userData.isHardware = true; g.add(head);
  }
}

// Uchwyt wg katalogu (handles.js / element-catalog.js): gałka / uchwyt łukowy / profil / warianty S134. Lokalnie: płaszczyzna frontu w z=0, uchwyt na +z.
export function makeHandleGroup(el, horizontal, spanLimit, projectMode) {
  const spec = handleSpecFor(el, projectMode);
  const g = new THREE.Group();
  // S372: bezuchwytowe — 'none' oraz 'push' (tip-on, otwieranie dotknięciem) nie mają geometrii na froncie.
  if (spec.type === 'none' || spec.type === 'push') return g;
  if (spec.precise) {
    // S558: precyzyjny model (proceduralny): profil, gięcia, rozstaw śrub, róża, materiał/wykończenie wg katalogu.
    addPreciseHandle(g, spec, handleMaterialFor(spec), spanLimit);
  } else if (spec.config) {
    addCatalogHandle(g, spec, spanLimit);
  } else {
    const mat = handleMaterialFor(spec);
    if (spec.type === 'knob') {
      const rad = (spec.size || 30) / 2;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 14, 12), mat); stem.rotation.x = Math.PI / 2; stem.position.z = 7;
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.82, 14, 20), mat); knob.rotation.x = Math.PI / 2; knob.position.z = 19;
      g.add(stem, knob);
    } else if (spec.type === 'bar') {
      const len = handleHoleSpacing(spec, spanLimit || spec.len || 128);
      const barLen = len + 28; // pręty wystają poza rozstaw otworów montażowych
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, barLen, 12), mat); bar.rotation.z = Math.PI / 2; bar.position.z = 26; g.add(bar);
      const p1 = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 24, 10), mat); p1.rotation.x = Math.PI / 2; p1.position.set(-len / 2, 0, 13);
      const p2 = p1.clone(); p2.position.x = len / 2; g.add(p1, p2);
    } else {
      const len = Math.min(spanLimit || 220, 260);
      const prof = new THREE.Mesh(new THREE.BoxGeometry(len, 22, 14), mat); prof.position.z = 7; g.add(prof);
    }
  }
  g.userData.handleSpec = { shape: spec.shape || null, type: spec.type, finishId: spec.finishId || null, len: spec.len || 0, size: spec.size || 0, config: !!spec.config, precise: spec.precise || null, sku: spec.sku || null, model: spec.precise ? spec.precise.model : null };
  if (!horizontal) g.rotation.z = Math.PI / 2;
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.isHardware = true; } });
  return g;
}
// S561: profil krawędziowy (GROOVE / UKW-5) — w krawędzi frontu (górna krawędź), zlicowany z licem i wpuszczony w płytę;
// cienka warga 3 mm na licu przy krawędzi + ciemny rowek chwytny; bez widocznych śrub (mocowanie w krawędzi/wklejane).
// UKW-5 cięty na wymiar frontu (szerokość − 2×10 mm, max 3500); GROOVE ma stałą długość 190/350 (dociętą do frontu, jeśli węższy).
export function addEdgeProfileHandle(parent, el, spec) {
  const p = spec && spec.precise;
  if (!p) return null;
  const mat = handleMaterialFor(spec);
  const t = Number(el && el.thickness) || 18;
  const front = t / 2;
  const W = Number(el && el.width) || 600, H = Number(el && el.height) || 600;
  const L = p.cut ? handleCutLength(spec, el) : Math.max(80, Math.min(p.total || 190, W - 16));
  const profH = p.family === 'ukw5' ? 18 : 22;
  const top = H / 2;
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(L, profH, Math.max(6, t - 4)), mat);
  body.position.set(0, top - profH / 2 - 1, 0); body.userData.handlePart = 'profile';
  const lip = new THREE.Mesh(new THREE.BoxGeometry(L, 3, 2.2), mat);
  lip.position.set(0, top - 3.4, front + 0.6); lip.userData.handlePart = 'lip';
  const dark = mat.clone(); dark.color.multiplyScalar(0.1); dark.metalness = 0.08; dark.roughness = 0.92;
  const slot = new THREE.Mesh(new THREE.BoxGeometry(Math.max(10, L - 12), p.family === 'ukw5' ? 5 : 6, 1.8), dark);
  slot.position.set(0, top - profH + 5.5, front + 0.5); slot.userData.handlePart = 'recess';
  g.add(body, lip, slot);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.userData.isHardware = true; } });
  g.userData.edgeProfile = { length: L, family: p.family, edge: 'top' };
  g.userData.handleSpec = { shape: 'edge-groove', type: spec.type, finishId: spec.finishId || null, len: L, size: 0, config: !!spec.config, precise: p, sku: spec.sku || null, model: p.model };
  parent.add(g);
  return g;
}

export function addHandleTo(parent, el, horizontal, spanLimit, x, y, zFace, projectMode) {
  const spec = handleSpecFor(el, projectMode);
  if (spec.type === 'gola') {
    // Gola / J-profile: bezuchwytowy — cienki profil pod górną krawędzią frontu (bez wystającego uchwytu)
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: spec.finish, metalness: 0.45, roughness: 0.4 });
    const w = el.width || 500, h = el.height || 500;
    const len = Math.max(40, Math.min(w - 6, 1400));
    const strip = new THREE.Mesh(new THREE.BoxGeometry(len, 8, 6), mat);
    strip.position.set(0, h / 2 - 12, 0);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(len, 2.5, 13), mat);
    lip.position.set(0, h / 2 - 7, 3.5);
    g.add(strip, lip);
    g.position.set(0, 0, zFace || 0);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.isHardware = true; } });
    parent.add(g);
    return;
  }
  // S561: profile krawędziowe (GROOVE / UKW-5) idą w krawędź frontu, nie na środek lica
  if (spec && spec.precise && spec.precise.mount === 'edge-groove') { addEdgeProfileHandle(parent, el, spec); return; }
  const g = makeHandleGroup(el, horizontal, spanLimit, projectMode);
  g.position.set(x || 0, y || 0, zFace || 0);
  parent.add(g);
}

