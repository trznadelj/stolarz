// appliances.js — geometria dekoracji proceduralnych (AGD, elektryka, meble tapicerowane, warsztat, łazienka itd.); wydzielone z scene.js.
import * as THREE from 'three';
import { addCornerMechanism900 } from './corner-mechanisms-900-3d.js';
import { buildMetalFrame3D } from './metal-frame-3d.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { materialFor } from './materials.js';
import { styledFrontGroup } from './front-geometry.js'; // S244: fronty shaker w dekoracjach AGD (lodówka do zabudowy)
import { PAINTING_STYLES, paintingTexture, customImageTexture, fitTextureCover } from './paintings.js';
import { printTexture, printArtKind } from './print-art.js';
import { normalizeSinkType, normalizeSinkColor, normalizeSinkDrainSide, SINK_COLORS, SINK_GEOM, sinkTubRect } from './sink-types.js';
import { faucetTypeById, normalizeFaucetColor, faucetColorById } from './element-catalog.js';
import { buildCabinetGrille } from './hardware-small.js';
import { buildPilot } from './pilot-model.js'; import { buildWowAppliance } from './wow-ceramics.js'; import { buildWowPackAppliance } from './appliances-wow.js'; // S381/S496: WOW + WOW pack
// Warianty kolorystyczne zasłon (id → kolor tkaniny).
export const CURTAIN_COLORS = {
  linen: 0xd9cbb0,
  sage: 0x8f9d80,
  terracotta: 0xb7654b,
  navy: 0x33415c,
  grey: 0x9aa1a8
};
export const PAINTING_FRAME_COLORS = { // kolory ram obrazów
  wood: { color: 0x6b4a2f, metalness: 0.05, roughness: 0.55 },
  black: { color: 0x1c1c1f, metalness: 0.25, roughness: 0.45 },
  gold: { color: 0xc9a24a, metalness: 0.85, roughness: 0.32 },
  white: { color: 0xece8e0, metalness: 0.02, roughness: 0.6 }
};
// Osłony okien (rolety/żaluzje): stan otwarcia 0..1 (0 = zamknięte/opuszczone, 1 = podniesione).
export function clampCover(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
}
// Zasłony: rozsuwanie na boki (a=0 spięte u dołu, a=1 zebrane przy krawędziach karnisza).
// Siatki połówek są parametryczne (u,v) — przy każdej zmianie a przeliczamy wierzchołki.
export function applyCurtainParts(parts, open) {
  if (!parts || parts.kind !== 'curtains') return;
  const a = clampCover(open);
  if (parts._a === a) return;
  parts._a = a;
  for (const p of parts.panels) {
    const pos = p.geo.attributes.position;
    const arr = pos.array;
    for (let j = 0; j <= p.NV; j++) {
      const v = j / p.NV;
      for (let i = 0; i <= p.NU; i++) {
        const u = (i / p.NU) * 2 - 1;
        const q = parts.surf(u, v, p.side, a);
        const k = (j * (p.NU + 1) + i) * 3;
        arr[k] = q[0]; arr[k + 1] = q[1]; arr[k + 2] = q[2];
      }
    }
    pos.needsUpdate = true;
    p.geo.computeVertexNormals();
    p.geo.computeBoundingBox();
    p.geo.computeBoundingSphere();
  }
  for (const b of parts.bands) b.visible = a < 0.4;
}
export function applyCoverParts(parts, open) {
  if (!parts) return;
  const a = clampCover(open);
  if (parts.kind === 'curtains') { applyCurtainParts(parts, a); return; }
  if (parts.kind === 'roller') {
    const visible = parts.fh * (1 - a);
    parts.fabric.visible = visible > 1;
    parts.fabric.scale.y = Math.max(0.001, visible / parts.fh);
    parts.fabric.position.y = parts.top - visible / 2;
    parts.rail.position.y = parts.top - visible;
  } else if (parts.kind === 'blinds') {
    const spacing = Math.max(7, parts.step * (1 - a));
    const tilt = parts.tilt * (1 - a);
    for (let i = 0; i < parts.slats.length; i++) {
      const sl = parts.slats[i];
      sl.position.y = parts.topSlatY - i * spacing;
      sl.rotation.x = tilt;
    }
    const bottomY = parts.topSlatY - (parts.slats.length - 1) * spacing;
    const len = Math.max(8, parts.headBottom - bottomY);
    for (const c of parts.cords) {
      c.scale.y = len;
      c.position.y = bottomY + len / 2;
    }
  }
}
// Miękki box (tapicerowane kanapy/fotele): zaokrąglone krawędzie i narożniki (RoundedBox-style).
// Wymiary gabarytowe (AABB) bez zmian: x w [-w/2, w/2], y w [-h/2, h/2], z w [-d/2, d/2].
// Promień r (mm): narożniki w planie mają promień ~r, krawędzie góra/dół ~0.55*r.
export function roundedBoxGeometry(w, h, d, radius = 36, segments = 4) {
  const W = Math.max(1, Number(w) || 1), H = Math.max(1, Number(h) || 1), D = Math.max(1, Number(d) || 1);
  const R = Math.max(0.5, Math.min(Number(radius) || 0, W * 0.45, H * 0.45, D * 0.45));
  if (R < 1) return new THREE.BoxGeometry(W, H, D);
  const b = Math.max(0.5, Math.min(R * 0.55, D * 0.45));
  const rc = Math.max(0.01, Math.min(R - b, (W - 2 * b) / 2 - 0.02, (H - 2 * b) / 2 - 0.02));
  const iw = W - 2 * b, ih = H - 2 * b, depth = Math.max(0.5, D - 2 * b);
  const x0 = -iw / 2, x1 = iw / 2, y0 = -ih / 2, y1 = ih / 2;
  const seg = Math.max(2, Math.round(segments));
  const shape = new THREE.Shape();
  shape.moveTo(x0 + rc, y0);
  shape.lineTo(x1 - rc, y0); shape.absarc(x1 - rc, y0 + rc, rc, -Math.PI / 2, 0, false);
  shape.lineTo(x1, y1 - rc); shape.absarc(x1 - rc, y1 - rc, rc, 0, Math.PI / 2, false);
  shape.lineTo(x0 + rc, y1); shape.absarc(x0 + rc, y1 - rc, rc, Math.PI / 2, Math.PI, false);
  shape.lineTo(x0, y0 + rc); shape.absarc(x0 + rc, y0 + rc, rc, Math.PI, Math.PI * 1.5, false);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, steps: 1, curveSegments: seg,
    bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: seg
  });
  geo.translate(0, 0, -depth / 2);
  // gładkie cieniowanie: scal wierzchołki po pozycji i przelicz normalne (tkaniny są jednolite — UV zbędne)
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  let out = mergeVertices(geo, 1e-3);
  if (out !== geo) geo.dispose();
  out.clearGroups();
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}
// S277: kosz druciany (2 poziomy w LeMans II / Magic Corner II) — dno, obwód górny, pręty narożne, poprzeczki.
function addWireBasket(addMesh, mat, cx, cy, cz, bw, bd, bh) {
  const floor = addMesh(new THREE.BoxGeometry(bw, 8, bd), mat, cx, cy - bh / 2 + 4, cz);
  const topY = cy + bh / 2;
  addMesh(new THREE.BoxGeometry(bw, 10, 10), mat, cx, topY, cz - bd / 2 + 5);
  addMesh(new THREE.BoxGeometry(bw, 10, 10), mat, cx, topY, cz + bd / 2 - 5);
  addMesh(new THREE.BoxGeometry(10, 10, bd), mat, cx - bw / 2 + 5, topY, cz);
  addMesh(new THREE.BoxGeometry(10, 10, bd), mat, cx + bw / 2 - 5, topY, cz);
  for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) addMesh(new THREE.BoxGeometry(10, bh, 10), mat, cx + s1 * (bw / 2 - 5), cy, cz + s2 * (bd / 2 - 5));
  for (let i = 1; i <= 3; i++) addMesh(new THREE.BoxGeometry(8, 8, bd - 10), mat, cx - bw / 2 + (bw * i) / 4, cy - bh / 2 + 8, cz);
  for (let i = 1; i <= 2; i++) addMesh(new THREE.BoxGeometry(bw - 10, 8, 8), mat, cx, cy - bh / 2 + 8, cz - bd / 2 + (bd * i) / 3);
  return floor;
}

// Wspolny dodawacz siatek (cien + odbior cieni) dla dekoracji proceduralnych.
function meshAdder(g) {
  return (geom, m, x, y, z) => {
    const mm = new THREE.Mesh(geom, m);
    mm.position.set(x, y, z);
    mm.castShadow = true; mm.receiveShadow = true;
    g.add(mm);
    return mm;
  };
}

// Sprzęt AGD (dekoracje proceduralne): płyta indukcyjna, zlew, lodówka.
export function applianceGroup(el, g) {
  let coverParts = null;
  const addM = meshAdder(g);
  // Wspolne materialy koszy/slupkow (cargo, karuzela, LeMans, Magic Corner).
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.85, roughness: 0.35 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.9, roughness: 0.3 });
  const mk = (bw, bh, bd, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  const cyl = (r, h, mat, x, y, z, axis) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), mat);
    m.position.set(x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    else if (axis === 'z') m.rotation.x = Math.PI / 2;
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.9, roughness: 0.35 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.8, roughness: 0.4 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b0c0e, metalness: 0.55, roughness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.35 }); // S385: ciemne szkło z odbiciem
  const burner = new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.2, roughness: 0.4 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe9ebee, metalness: 0.1, roughness: 0.5 });
  const w = el.width, d = el.depth, h = el.height; if (buildWowPackAppliance(el, g)) return; // S496: WOW pack
  if (el.appliance === 'column') {
    // S239: słup konstrukcyjny — obudowa od podłogi (y=0) do sufitu (y=h), z cokołem i gzymsem.
    const colHex = (typeof el.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(el.color)) ? el.color : '#e9e3d6';
    const bodyMatC = new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.88, metalness: 0.0 });
    const trimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(colHex).multiplyScalar(0.92), roughness: 0.7, metalness: 0.0 });
    const edgeMatC = new THREE.MeshStandardMaterial({ color: new THREE.Color(colHex).multiplyScalar(0.84), roughness: 0.86, metalness: 0.0 });
    const hh = Math.max(200, Number(h) || 2500);
    const ww = Math.max(50, Number(w) || 300), dd = Math.max(50, Number(d) || 300);
    g.add(mk(ww, hh, dd, bodyMatC, 0, hh / 2, 0));
    const plinthH = Math.min(80, hh * 0.15);
    g.add(mk(ww + 8, plinthH, dd + 8, trimMat, 0, plinthH / 2, 0));
    g.add(mk(ww + 4, 16, dd + 4, trimMat, 0, hh - 8, 0));
    const ew = 10;
    const eh = Math.max(10, hh - plinthH - 16);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const post = mk(ew, eh, ew, edgeMatC, sx * (ww / 2 - ew / 2 + 1), plinthH + eh / 2, sz * (dd / 2 - ew / 2 + 1));
      post.userData.isColumnEdge = true;
      g.add(post);
    }
  } else if (el.appliance === 'cooktop') {
    // cienka płyta szklano-ceramiczna + 4 pola indukcyjne
    g.add(mk(w, 8, d, glass, 0, 4, 0));
    const rr = Math.min(w, d) * 0.16;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      g.add(cyl(rr, 2, burner, sx * w * 0.25, 9, sz * d * 0.25, 'y'));
    }
  } else if (el.appliance === 'sink') {
    // Biblioteka zlewów (typy jak w sklepach branżowych): nablatowe 1- / 1,5- / 2-komorowe,
    // z ociekaczem, podblatowy (undermount) i ceramiczny/granitowy.
    // Lokalnie: y = 0 to górna płaszczyzna blatu (zlew siedzi w wycięciu blatu), +z = przód (do pomieszczenia).
    const sType = normalizeSinkType(el.sinkType);
    const ceramic = sType === 'ceramic';
    const under = sType === 'undermount';
    const rimW = ceramic ? SINK_GEOM.rimWceramic : SINK_GEOM.rimW;
    const rimH = under ? 0 : (ceramic ? SINK_GEOM.rimHceramic : SINK_GEOM.rimH);
    // S422: opcjonalna głębokość misy (płytka umywalka łazienkowa), domyślnie wg rodzaju zlewu.
    const basinDepth = Math.max(60, Math.min(260, Number(el.basinDepth) || (ceramic ? SINK_GEOM.basinDepthCeramic : SINK_GEOM.basinDepth)));
    const colHex = SINK_COLORS[normalizeSinkColor(el.sinkColor)];
    const rimMat = ceramic
      ? new THREE.MeshStandardMaterial({ color: colHex, metalness: 0.04, roughness: 0.32 })
      : steel;
    const basinMat = ceramic
      ? new THREE.MeshStandardMaterial({ color: new THREE.Color(colHex).multiplyScalar(0.84), metalness: 0.04, roughness: 0.4 })
      : new THREE.MeshStandardMaterial({ color: 0x4a525a, metalness: 0.72, roughness: 0.34 });
    const drainDark = new THREE.MeshStandardMaterial({ color: 0x14171b, metalness: 0.3, roughness: 0.5 });
    const addPart = (m, part) => { m.userData.sinkPart = part; g.add(m); return m; };
    const addBox = (bw, bh, bd, mat, x, y, z, part) => addPart(mk(bw, bh, bd, mat, x, y, z), part);
    // wnętrze pomiędzy ramkami (albo pod blatem dla undermount)
    const innerX0 = under ? -w / 2 + 2 : -w / 2 + rimW;
    const innerX1 = under ? w / 2 - 2 : w / 2 - rimW;
    const innerZ0 = under ? -d / 2 + 2 : -d / 2 + rimW;
    const innerZ1 = under ? d / 2 - 2 : d / 2 - rimW;
    const ow = innerX1 - innerX0, od = innerZ1 - innerZ0;
    const tubTop = under ? -SINK_GEOM.counterThickness : rimH;

    // Ramka nablatowa (kołnierz na blacie, zakrywa krawędź wycięcia) — brak dla undermount.
    if (!under) {
      addBox(w, rimH, rimW, rimMat, 0, rimH / 2, -d / 2 + rimW / 2, 'rim');
      addBox(w, rimH, rimW, rimMat, 0, rimH / 2, d / 2 - rimW / 2, 'rim');
      addBox(rimW, rimH, Math.max(1, d - 2 * rimW), rimMat, -w / 2 + rimW / 2, rimH / 2, 0, 'rim');
      addBox(rimW, rimH, Math.max(1, d - 2 * rimW), rimMat, w / 2 - rimW / 2, rimH / 2, 0, 'rim');
    }

    // Misa: dno + cztery ściany schodzące w dół (głębokość widoczna z góry i w 3D).
    const tub = (x0, x1, z0, z1, floorY, wallT = 5) => {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, bw = x1 - x0, bd = z1 - z0;
      const hh = tubTop - floorY, cy = floorY + hh / 2;
      addBox(bw, 6, bd, basinMat, cx, floorY + 3, cz, 'basin');
      addBox(bw, hh, wallT, basinMat, cx, cy, z0 + wallT / 2, 'basin');
      addBox(bw, hh, wallT, basinMat, cx, cy, z1 - wallT / 2, 'basin');
      addBox(wallT, hh, bd, basinMat, x0 + wallT / 2, cy, cz, 'basin');
      addBox(wallT, hh, bd, basinMat, x1 - wallT / 2, cy, cz, 'basin');
      return { cx, cz, bw, bd, floorTop: floorY + 6, x0, x1, z0, z1 };
    };
    const drain = (cx, cz, floorTop, r = 26) => {
      addPart(cyl(r, 5, steel, cx, floorTop + 2.5, cz, 'y'), 'drain');
      addPart(cyl(Math.max(8, r * 0.36), 6, drainDark, cx, floorTop + 3.2, cz, 'y'), 'drain');
    };
    const overflow = (cx, zInner, topY) => {
      addBox(46, 16, 3, steel, cx, topY - 36, zInner + 1.5, 'overflow');
      addBox(32, 9, 4, drainDark, cx, topY - 36, zInner + 2.6, 'overflow');
    };

    let deckZ = -d / 2 + rimW / 2;
    let deckY = rimH;

    if (sType === 'drainer') {
      // Misa + żebrowany ociekacz (strona wg el.sinkDrainSide).
      const side = normalizeSinkDrainSide(el.sinkDrainSide);
      const gapW = 14, drW = Math.round(ow * 0.4), bowlW = ow - drW - gapW;
      const bowlX0 = side === 'right' ? innerX0 : innerX1 - bowlW;
      const bowlX1 = bowlX0 + bowlW;
      const drX0 = side === 'right' ? innerX1 - drW : innerX0;
      const drX1 = drX0 + drW;
      const b = tub(bowlX0, bowlX1, innerZ0, innerZ1, -basinDepth);
      drain(b.cx, b.cz + od * 0.06, b.floorTop, Math.min(26, bowlW * 0.14));
      overflow(b.cx, innerZ0 + 5, rimH);
      const sepX = side === 'right' ? bowlX1 + gapW / 2 : drX1 + gapW / 2;
      addBox(gapW + 8, rimH, od, rimMat, sepX, rimH / 2, 0, 'rim');
      // ociekacz: taca (niżej niż ramka) + równoległe żebra odprowadzające wodę do misy
      const trayY = rimH - 10, drCx = (drX0 + drX1) / 2;
      addBox(drW, 6, od, basinMat, drCx, trayY - 3, 0, 'drainer');
      const nRib = Math.max(4, Math.round(drW / 26));
      for (let i = 0; i < nRib; i++) {
        const rx = drX0 + ((i + 0.5) * drW) / nRib;
        addBox(Math.min(10, (drW / nRib) * 0.42), 5, od - 26, rimMat, rx, trayY + 2.5, 0, 'drainer');
      }
    } else if (sType === 'bowl15') {
      // 1,5-komorowy: duża misa + mniejsza misa pomocnicza (płycej).
      const divW = 12, mainW = Math.round((ow - divW) * 0.63), auxW = ow - divW - mainW;
      const m = tub(innerX0, innerX0 + mainW, innerZ0, innerZ1, -basinDepth);
      const a = tub(innerX1 - auxW, innerX1, innerZ0, innerZ1, -SINK_GEOM.auxDepth);
      const divX = innerX0 + mainW + divW / 2;
      addBox(divW, rimH + basinDepth, od, basinMat, divX, (rimH - basinDepth) / 2, 0, 'basin');
      addBox(divW + 6, 4, od, rimMat, divX, rimH - 2, 0, 'rim');
      drain(m.cx, m.cz, m.floorTop, 26);
      drain(a.cx, a.cz, a.floorTop, 18);
      overflow(m.cx, innerZ0 + 5, rimH);
    } else if (sType === 'double') {
      // 2-komorowy: dwie równe misy z osobnymi odpływami i przelewami.
      const divW = 12, bw = (ow - divW) / 2;
      const l = tub(innerX0, innerX0 + bw, innerZ0, innerZ1, -basinDepth);
      const r = tub(innerX1 - bw, innerX1, innerZ0, innerZ1, -basinDepth);
      addBox(divW, rimH + basinDepth, od, basinMat, 0, (rimH - basinDepth) / 2, 0, 'basin');
      addBox(divW + 6, 4, od, rimMat, 0, rimH - 2, 0, 'rim');
      drain(l.cx, l.cz, l.floorTop, 22);
      drain(r.cx, r.cz, r.floorTop, 22);
      overflow(l.cx, innerZ0 + 5, rimH);
      overflow(r.cx, innerZ0 + 5, rimH);
    } else {
      // 1-komorowy: stalowy nablatowy (domyślny), ceramiczny/granitowy albo podblatowy.
      const wallT = under ? 8 : 5;
      const tr = sinkTubRect(sType, w, d); // wspólna geometria z wycięciem blatu (S152)
      const b = tub(tr.x0, tr.x1, tr.z0, tr.z1, -basinDepth, wallT);
      drain(b.cx, b.cz + b.bd * 0.04, b.floorTop, ceramic ? 28 : 26);
      overflow(b.cx, tr.z0 + wallT + 1, tubTop);
      if (under) {
        // listwa montażowa baterii na blacie przy tylnej krawędzi otworu (zlew bez ramki)
        addBox(110, 8, 38, rimMat, 0, 4, -d / 2 + 12, 'deck');
        deckZ = -d / 2 + 12;
        deckY = 8;
      }
    }

    // Bateria (kran) jednouchwytowa: podstawa, korpus, wylewka z perlatorom, dźwignia z boku.
    // Nablatowe: na tylnym skrzydle ramki (deckZ = -d/2 + rimW/2); podblatowy: na listwie przy krawędzi blatu.
    const baseR = SINK_GEOM.faucetBaseR, baseH = 10, collarH = 8, bodyH = 185;
    const reach = Math.max(150, Math.min(d * 0.44, 200));
    const topYF = deckY + baseH + collarH + bodyH;
    const addFaucet = (m) => addPart(m, 'faucet');
    addFaucet(cyl(baseR, baseH, steel, 0, deckY + baseH / 2, deckZ, 'y'));
    addFaucet(cyl(baseR * 0.78, collarH, darkSteel, 0, deckY + baseH + collarH / 2, deckZ, 'y'));
    addFaucet(cyl(11, bodyH, steel, 0, deckY + baseH + collarH + bodyH / 2, deckZ, 'y'));
    addFaucet(cyl(9, reach, steel, 0, topYF, deckZ + reach / 2, 'z'));
    addFaucet(cyl(10, 30, steel, 0, topYF - 13, deckZ + reach - 10, 'y'));
    addFaucet(cyl(8, 10, drainDark, 0, topYF - 31, deckZ + reach - 10, 'y'));
    addFaucet(cyl(12, 16, darkSteel, 14, topYF - 6, deckZ, 'x'));
    addFaucet(cyl(6, 62, steel, 46, topYF + 2, deckZ, 'x'));
    g.userData.sink = { type: sType, rimH, rimW, basinDepth, tubTop, deckZ, deckY, under, drainSide: normalizeSinkDrainSide(el.sinkDrainSide) };
  } else if (el.appliance === 'fridge') {
    // lodówka wolnostojąca: korpus + linia mroźnik/chłodziarka + uchwyty
    g.add(mk(w, h, d, white, 0, h / 2, 0));
    g.add(mk(w - 2, 4, 6, darkSteel, 0, h * 0.38, d / 2)); // podział
    // S348: strona uchwytow wg el.hingeSide - 'left' = zawiasy po lewej, uchwyty po prawej
    const handleX = el.hingeSide === 'left' ? w / 2 - 50 : -w / 2 + 50;
    for (const sy of [h * 0.62, h * 0.2]) {
      g.add(cyl(8, h * 0.18, darkSteel, handleX, sy, d / 2 + 10, 'y'));
    }
  } else if (el.appliance === 'hood') {
    // okap (wyciąg) nad kuchnią: komin do sufitu + korpus + panel filtrów
    const canopyH = Math.min(140, h * 0.2);
    const chimH = Math.max(0, h - canopyH);
    // komin (wąski kanał od korpusu do sufitu)
    if (chimH > 0) g.add(mk(w * 0.55, chimH, d * 0.55, steel, 0, canopyH + chimH / 2, 0));
    // korpus okapu (zwęża się ku górze)
    g.add(mk(w, canopyH, d, steel, 0, canopyH / 2, 0));
    g.add(mk(w * 0.72, canopyH * 0.4, d * 0.72, darkSteel, 0, canopyH + canopyH * 0.2, 0));
    // panel sterowania + filtry na dole korpusu
    g.add(mk(w * 0.85, 14, d * 0.85, darkSteel, 0, 10, 0));
    g.add(mk(w * 0.3, 6, 6, glass, w * 0.25, 24, 0)); // przycisk
  } else if (el.appliance === 'socket' || el.appliance === 'socket2') {
    // Gniazdo typu E w polskiej ramce (S144): prostokątna ramka z delikatnymi fazami (moduł 80×80, ramka ~76×76×10),
    // wewnątrz okrągła studzienka z 2 otworami + wystający metalowy bolec uziemienia (typu E).
    // Biel/kość, czytelne na ścianie; podwójne = dwie ramki/moduły obok siebie.
    // Lokalnie: dół w y=0, przód +z, tył ramki przy ścianie (z = -d/2).
    const ivory = new THREE.MeshStandardMaterial({ color: 0xf0e9d8, roughness: 0.5, metalness: 0.04 });
    const ivoryLight = new THREE.MeshStandardMaterial({ color: 0xf8f4e9, roughness: 0.38, metalness: 0.04 });
    const shade = new THREE.MeshStandardMaterial({ color: 0xdcd3bd, roughness: 0.55, metalness: 0.04 });
    const hole = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.7 });
    const pinMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.85, roughness: 0.28 });
    const n = el.appliance === 'socket2' ? 2 : 1;
    const margin = 2, gap = 4;
    const frameH = Math.max(24, h - 2 * margin);
    const slotW = (w - 2 * margin) / n;
    const frameW = Math.max(24, slotW - (n > 1 ? gap : 0));
    const frameD = Math.min(10, Math.max(6, d - 2));
    const backZ = -d / 2;
    const frameZ = backZ + frameD / 2;
    const faceZ = backZ + frameD;
    const centerY = h / 2;
    const wellR = Math.max(9, Math.min(frameW, frameH) * 0.34);
    const addPart = (mesh, part) => { mesh.userData.socketPart = part; g.add(mesh); return mesh; };
    for (let i = 0; i < n; i++) {
      const cx = n === 1 ? 0 : (i === 0 ? -slotW / 2 : slotW / 2);
      // prostokątna ramka z lekkimi fazami (roundedBox: zaokrąglone krawędzie/narożniki)
      const frame = new THREE.Mesh(roundedBoxGeometry(frameW, frameH, frameD, 4, 2), ivory);
      frame.position.set(cx, centerY, frameZ);
      frame.castShadow = true; frame.receiveShadow = true;
      addPart(frame, 'frame');
      // okrągła studzienka: cienki cień u podstawy, jaśniejsza wkładka i pierścień wokół (torus w XY, oś Z)
      addPart(cyl(wellR + 1.3, 0.9, shade, cx, centerY, faceZ + 0.45, 'z'), 'well');
      addPart(cyl(wellR - 1.4, 1.2, ivoryLight, cx, centerY, faceZ + 0.9, 'z'), 'face');
      const ring = new THREE.Mesh(new THREE.TorusGeometry(wellR - 0.4, 2.1, 8, 32), ivoryLight);
      ring.position.set(cx, centerY, faceZ + 1.1);
      ring.userData.socketPart = 'ring';
      ring.castShadow = true; ring.receiveShadow = true; g.add(ring);
      // 2 otwory na bolce (symetrycznie poziomo, w dolnej części studzienki)
      for (const sx of [-1, 1]) {
        addPart(cyl(3.3, 1.2, hole, cx + sx * 10, centerY - 6, faceZ + 1.85, 'z'), 'hole');
      }
      // wystający metalowy bolec uziemienia (typ E) — nad otworami
      const pinBase = faceZ + 1.5;
      const pinLen = 6;
      const pinY = centerY + 13;
      addPart(cyl(2.7, pinLen, pinMat, cx, pinY, pinBase + pinLen / 2, 'z'), 'pin');
      const pinTip = new THREE.Mesh(new THREE.SphereGeometry(2.7, 12, 8), pinMat);
      pinTip.position.set(cx, pinY, pinBase + pinLen);
      pinTip.userData.socketPart = 'pin';
      pinTip.castShadow = true; g.add(pinTip);
    }
  } else if (el.appliance === 'switch' || el.appliance === 'switch2') {
    // Przełączniki w ramce prostokątnej jak gniazdko (S144): płytka z delikatnymi fazami + klawisze.
    // Lokalnie: dół w y=0, przód +z, tył ramki przy ścianie (z = -d/2).
    const plate = new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.55, metalness: 0.05 });
    const rocker = new THREE.MeshStandardMaterial({ color: 0xfbfbf9, roughness: 0.4, metalness: 0.05 });
    const hole = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.6 });
    const margin = 2;
    const frameW = Math.max(24, w - 2 * margin);
    const frameH = Math.max(24, h - 2 * margin);
    const frameD = Math.min(10, Math.max(6, d - 2));
    const faceZ = -d / 2 + frameD;
    const plateMesh = new THREE.Mesh(roundedBoxGeometry(frameW, frameH, frameD, 4, 2), plate);
    plateMesh.position.set(0, h / 2, -d / 2 + frameD / 2);
    plateMesh.castShadow = true; plateMesh.receiveShadow = true;
    g.add(plateMesh);
    const n = el.appliance === 'switch2' ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const cx = n === 1 ? 0 : (i === 0 ? -w / 4 : w / 4);
      const rw = Math.min(40, w / n * 0.55), rh = frameH * 0.6;
      g.add(mk(rw, rh, 6, rocker, cx, h * 0.5, faceZ + 3)); // klawisz
      g.add(mk(rw * 0.9, 2, 2, hole, cx, h * 0.5, faceZ + 6.2));
    }
  } else if (el.appliance === 'wall-switch') {
    // S199: ścienny przycisk światła (klik gasi/zapala lampy w pobliżu albo światło sufitowe).
    // Lokalnie: dół na y=0, przód +z, tył płytki przy ścianie (z=-d/2).
    const plateM = new THREE.MeshStandardMaterial({ color: 0xf7f7f5, roughness: 0.42, metalness: 0.04 });
    const btnM = new THREE.MeshStandardMaterial({ color: 0xfdfdfb, roughness: 0.35, metalness: 0.03 });
    const trimM = new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.7, roughness: 0.3 });
    const ledM = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffc56e, emissiveIntensity: 0.8, roughness: 0.4 });
    const pw = Math.max(30, w - 4), ph = Math.max(30, h - 4), pd = Math.min(10, Math.max(6, d - 4));
    const plate = new THREE.Mesh(roundedBoxGeometry(pw, ph, pd, 7, 3), plateM);
    plate.position.set(0, h / 2, -d / 2 + pd / 2); plate.castShadow = true; plate.receiveShadow = true; g.add(plate);
    const faceZ = -d / 2 + pd;
    const btn = new THREE.Mesh(roundedBoxGeometry(pw * 0.58, ph * 0.58, 7, 9, 4), btnM);
    btn.position.set(0, h / 2, faceZ + 3.5); btn.castShadow = true; g.add(btn);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(pw * 0.18, 2.2, 8, 28), trimM);
    ring.position.set(0, h / 2, faceZ + 1.2); ring.castShadow = true; g.add(ring);
    const led = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 1.4, 12), ledM);
    led.rotation.x = Math.PI / 2; led.position.set(0, h / 2, faceZ + 1.8); g.add(led);
  } else if (el.appliance === 'socket-switch') {
    // S307: podwójna ramka instalacyjna - moduł gniazdka (lewa połówka) + moduł włącznika światła (prawa).
    // Lokalnie: dół w y=0, przód +z, tył ramki przy ścianie (z = -d/2).
    const ivory = new THREE.MeshStandardMaterial({ color: 0xf0e9d8, roughness: 0.5, metalness: 0.04 });
    const ivoryLight = new THREE.MeshStandardMaterial({ color: 0xf8f4e9, roughness: 0.38, metalness: 0.04 });
    const shade = new THREE.MeshStandardMaterial({ color: 0xdcd3bd, roughness: 0.55, metalness: 0.04 });
    const hole = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.7 });
    const pinMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.85, roughness: 0.28 });
    const btnM = new THREE.MeshStandardMaterial({ color: 0xfdfdfb, roughness: 0.35, metalness: 0.03 });
    const trimM = new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.7, roughness: 0.3 });
    const ledM = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffc56e, emissiveIntensity: 0.8, roughness: 0.4 });
    const margin = 2;
    const frameW = Math.max(60, w - 2 * margin), frameH = Math.max(24, h - 2 * margin);
    const frameD = Math.min(10, Math.max(6, d - 2));
    const backZ = -d / 2, frameZ = backZ + frameD / 2, faceZ = backZ + frameD;
    const cy = h / 2;
    const addPart = (mesh, part) => { mesh.userData.socketPart = part; g.add(mesh); return mesh; };
    const frame = new THREE.Mesh(roundedBoxGeometry(frameW, frameH, frameD, 6, 3), ivory);
    frame.position.set(0, cy, frameZ); frame.castShadow = true; frame.receiveShadow = true;
    addPart(frame, 'frame');
    // pionowy podział ramki na dwa moduły (cień wpuszczony w lico)
    addPart(mk(3, frameH - 14, Math.max(2, frameD * 0.6), shade, 0, cy, faceZ - frameD * 0.15), 'divider');
    const halfW = frameW / 2;
    // S373: flipX odwraca moduly (pstryczek po stronie lozka, gniazdko dalej)
    const sx = el.flipX ? halfW / 2 : -halfW / 2, wx = el.flipX ? -halfW / 2 : halfW / 2;
    // -- moduł gniazdka (lewy): studzienka, pierścień, 2 otwory i bolec uziemienia (typ E)
    const wellR = Math.max(9, Math.min(halfW - 16, frameH - 16) * 0.33);
    addPart(cyl(wellR + 1.3, 0.9, shade, sx, cy, faceZ + 0.45, 'z'), 'well');
    addPart(cyl(wellR - 1.4, 1.2, ivoryLight, sx, cy, faceZ + 0.9, 'z'), 'face');
    const ring = new THREE.Mesh(new THREE.TorusGeometry(wellR - 0.4, 2.1, 8, 32), ivoryLight);
    ring.position.set(sx, cy, faceZ + 1.1); ring.userData.socketPart = 'ring'; ring.castShadow = true; ring.receiveShadow = true; g.add(ring);
    for (const dx of [-1, 1]) addPart(cyl(3.3, 1.2, hole, sx + dx * 10, cy - 6, faceZ + 1.85, 'z'), 'hole');
    const pinBase = faceZ + 1.5, pinLen = 6, pinY = cy + 13;
    addPart(cyl(2.7, pinLen, pinMat, sx, pinY, pinBase + pinLen / 2, 'z'), 'pin');
    const pinTip = new THREE.Mesh(new THREE.SphereGeometry(2.7, 12, 8), pinMat);
    pinTip.position.set(sx, pinY, pinBase + pinLen); pinTip.userData.socketPart = 'pin'; pinTip.castShadow = true; g.add(pinTip);
    // -- moduł włącznika (prawy): przycisk z pierścieniem i diodą (jak ścienny włącznik światła)
    const bw = Math.max(24, Math.min(46, halfW * 0.62)), bh = Math.max(24, Math.min(46, frameH * 0.62));
    const btn = new THREE.Mesh(roundedBoxGeometry(bw, bh, 7, 9, 4), btnM);
    btn.position.set(wx, cy, faceZ + 3.5); btn.userData.socketPart = 'button'; btn.castShadow = true; g.add(btn);
    const sring = new THREE.Mesh(new THREE.TorusGeometry(bw * 0.2, 2.2, 8, 28), trimM);
    sring.position.set(wx, cy, faceZ + 1.2); sring.userData.socketPart = 'buttonRing'; sring.castShadow = true; g.add(sring);
    const led = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 1.4, 12), ledM);
    led.rotation.x = Math.PI / 2; led.position.set(wx, cy, faceZ + 1.8); led.userData.socketPart = 'led'; g.add(led);
  } else if (el.appliance === 'radiator') {
    // Grzejnik płytowy (S132): biały panel z pionowymi żebrami, kratka górna, zawory i śruby.
    // Lokalnie: dół w y=0, przód +z, tył płyty przy ścianie (z = -d/2).
    const paint = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.42, metalness: 0.08 });
    const shade = new THREE.MeshStandardMaterial({ color: 0xdfe2e4, roughness: 0.5, metalness: 0.1 });
    const ventDark = new THREE.MeshStandardMaterial({ color: 0x2e3237, roughness: 0.65, metalness: 0.2 });
    const valveWhite = new THREE.MeshStandardMaterial({ color: 0xf7f7f5, roughness: 0.35, metalness: 0.1 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.85, roughness: 0.25 });
    const panelD = Math.max(30, d * 0.5);
    g.add(mk(w - 24, h - 24, panelD, shade, 0, h / 2, -d / 2 + panelD / 2));
    const nRibs = Math.max(8, Math.min(16, Math.round(w / 80)));
    const innerW = w - 36;
    const pitch = innerW / nRibs;
    const ribD = Math.max(18, d * 0.42);
    const ribH = h - 70;
    for (let i = 0; i < nRibs; i++) {
      const x = -innerW / 2 + pitch * (i + 0.5);
      g.add(mk(pitch * 0.62, ribH, ribD, paint, x, h / 2, d / 2 - ribD / 2 - 6));
    }
    // górna kratka (szczeliny) i dolna listwa
    g.add(mk(w, 20, d - 10, paint, 0, h - 10, 0));
    const slotN = Math.max(6, Math.round(w / 60));
    for (let i = 0; i < slotN; i++) {
      const x = -w / 2 + 20 + (w - 40) * (i + 0.5) / slotN;
      g.add(mk((w - 40) / slotN * 0.45, 1.6, d * 0.3, ventDark, x, h - 0.8, d * 0.06));
    }
    g.add(mk(w, 18, d - 10, paint, 0, 9, 0));
    // zawory: termostat (lewa) i zawór powrotny (prawa) przy dolnym narożniku
    for (const sx of [-1, 1]) {
      const vx = sx * (w / 2 - 16);
      g.add(cyl(10, 34, chrome, vx, 36, d / 2 - 20, 'y'));
      g.add(cyl(10, 18, valveWhite, vx, 36, d / 2 - 11, 'z'));
      g.add(cyl(8, 18, chrome, vx, 12, -d / 2 + 12, 'y'));
    }
    // śruby / zaślepki z przodu (naroża) i uchwyty montażowe do ściany
    for (const sx of [-1, 1]) for (const sy of [28, h - 28]) {
      g.add(cyl(4, 2, chrome, sx * (w / 2 - 9), sy, d / 2 - 1, 'z'));
    }
    for (const sx of [-1, 1]) g.add(mk(24, 16, 10, chrome, sx * (w / 2 - 70), h - 60, -d / 2 + 5));
  } else if (el.appliance === 'radiator-ladder') {
    // Grzejnik drabinkowy łazienkowy (S132): chrom, dwie pionowe kolumny + poprzeczki, zawory.
    const chrome = new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.85, roughness: 0.22 });
    const whiteM = new THREE.MeshStandardMaterial({ color: 0xf3f3f0, metalness: 0.15, roughness: 0.35 });
    const sideR = 13;
    const sideX = w / 2 - 40;
    for (const side of [-1, 1]) {
      g.add(cyl(sideR, h - 16, chrome, side * sideX, h / 2, 0, 'y'));
      g.add(cyl(11, 44, chrome, side * sideX, 30, 0, 'y'));
      g.add(cyl(9, 16, whiteM, side * sideX, 26, 20, 'z'));
      g.add(mk(22, 14, 16, chrome, side * sideX, h - 40, -d / 2 + 8));
    }
    const barR = 10;
    const barN = Math.max(8, Math.round((h - 220) / 65));
    const topBar = h - 110, botBar = 110;
    for (let i = 0; i < barN; i++) {
      const y = barN > 1 ? topBar + (botBar - topBar) * i / (barN - 1) : h / 2;
      g.add(cyl(barR, 2 * sideX, chrome, 0, y, 0, 'x'));
    }
  } else if (el.appliance === 'heating-pipes') {
    // Rury grzewcze od podłogi do dolnego zaworu grzejnika (S132): 2 rury fi 20, rozety, kolanka i zawór.
    const pipeM = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.4, metalness: 0.08 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xc6cacf, metalness: 0.85, roughness: 0.25 });
    const valveM = new THREE.MeshStandardMaterial({ color: 0xfbfbf9, roughness: 0.35, metalness: 0.1 });
    const r = 10, px = 42;
    const topY = h - 12;
    for (const sx of [-1, 1]) {
      g.add(cyl(18, 6, chrome, sx * px, 3, -12, 'y')); // rozeta podłogowa
      g.add(cyl(r, topY, pipeM, sx * px, topY / 2, -12, 'y'));
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(12, 16, 12), chrome);
      elbow.position.set(sx * px, topY, -12); elbow.castShadow = true; g.add(elbow);
      g.add(cyl(r, 28, pipeM, sx * px, topY, 2, 'z')); // odejście w stronę grzejnika
      g.add(mk(26, 10, 6, chrome, sx * px, Math.min(topY - 40, h * 0.5), -d / 2 + 3)); // uchwyt do ściany
    }
    // zawór termostatyczny (lewa rura) i zaślepka (prawa)
    g.add(cyl(12, 18, valveM, -px, topY, 24, 'z'));
    g.add(cyl(12, 10, chrome, px, topY, 20, 'z'));
  } else if (el.appliance === 'heating-riser') {
    // Dwie pionowe rury grzewcze przy ścianie (S132): 2 m, fi 20, rozety i obejmy mocujące.
    const pipeM = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.4, metalness: 0.08 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xc6cacf, metalness: 0.85, roughness: 0.25 });
    const r = 10, px = 28;
    for (const sx of [-1, 1]) {
      g.add(cyl(16, 6, chrome, sx * px, 3, -8, 'y'));
      g.add(cyl(r, h, pipeM, sx * px, h / 2, -8, 'y'));
      const clipN = Math.max(2, Math.round(h / 700));
      for (let i = 0; i < clipN; i++) {
        const cy = h * (0.18 + 0.64 * i / Math.max(1, clipN - 1));
        g.add(mk(30, 12, 12, chrome, sx * px, cy, -d / 2 + 6));
      }
    }
  } else if (el.appliance === 'heating-pipes-horizontal') {
    // Poziome rury grzewcze przy podłodze (S132): dwie rury fi 20 na podporach, długość ~1 m.
    const pipeM = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.4, metalness: 0.08 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xc6cacf, metalness: 0.85, roughness: 0.25 });
    const r = 10;
    const pipeLen = w - 24;
    for (const sz of [-1, 1]) {
      g.add(cyl(r, pipeLen, pipeM, 0, 20, sz * 18, 'x'));
      for (const sx of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), pipeM);
        cap.position.set(sx * (pipeLen / 2), 20, sz * 18); cap.castShadow = true; g.add(cap);
      }
    }
    for (const sx of [-1, 1]) {
      const bx = sx * (w * 0.32);
      g.add(mk(34, 8, d, chrome, bx, 4, 0)); // podstawa podpory
      for (const sz of [-1, 1]) g.add(mk(34, 32, 4, chrome, bx, 20, sz * (d / 2 - 2)));
    }
  } else if (el.appliance === 'sink-pipes') {
    // Rury pod zlewem (S141): 2 pionowe podejścia wodne (miedź fi 16) + syfon PVC z U-kształtem i odpływem do tyłu.
    // Lokalnie: x −w/2..w/2, y 0..h (dół = podłoga/dół szafki), z −d/2..d/2 (tył = −d/2).
    const copper = new THREE.MeshStandardMaterial({ color: 0xb87333, metalness: 0.78, roughness: 0.32 });
    const pvc = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.06 });
    const pvcDark = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.55, metalness: 0.08 });
    const zBack = -d / 2 + 70;
    const supplyH = Math.max(120, h - 70);
    const sx = Math.min(140, w * 0.2);
    for (const side of [-1, 1]) {
      g.add(cyl(8, supplyH, copper, side * sx, supplyH / 2, zBack, 'y')); // fi 16
      g.add(cyl(11, 26, copper, side * sx, 13, zBack, 'y')); // mufa przy podejściu
    }
    // Syfon: pion z kosza zlewu, U-kształt (półtorus), drugie ramię i odpływ poziomy do tyłu (do ściany).
    const uR = Math.min(70, Math.max(40, h * 0.1));
    const pipeR = 12; // fi 24 (PVC 50 w skali)
    const zS = zBack + 40;
    const uY = Math.max(90, h * 0.42);
    const top = h - 60;
    const upLen = Math.max(40, top - (uY + uR));
    g.add(cyl(pipeR, upLen, pvc, -uR, uY + uR + upLen / 2, zS, 'y'));
    const bend = new THREE.Mesh(new THREE.TorusGeometry(uR, pipeR, 12, 28, Math.PI), pvc);
    bend.position.set(0, uY + uR, zS);
    bend.castShadow = true; bend.receiveShadow = true;
    g.add(bend);
    const downLen = Math.max(40, uR + 60);
    const outY = uY + uR - downLen;
    g.add(cyl(pipeR, downLen, pvc, uR, uY + uR - downLen / 2, zS, 'y'));
    const backZ = zBack + 10;
    g.add(cyl(pipeR, Math.abs(zS - backZ), pvc, uR, outY, (zS + backZ) / 2, 'z'));
    g.add(cyl(pipeR + 3, 18, pvcDark, uR, outY, backZ, 'z'));
    // Obejmy mocujące rury zasilające do tylnej ścianki szafki.
    for (const side of [-1, 1]) g.add(cyl(10, 16, steel, side * sx, Math.min(supplyH - 30, 280), zBack, 'y'));
  } else if (el.appliance === 'vent-grille') {
    // Kratka wentylacyjna ścienna (S132): biała ramka + żaluzja, wpuszczona w ścianę (wallGap < 0).
    const frameM = new THREE.MeshStandardMaterial({ color: 0xf5f5f2, roughness: 0.45, metalness: 0.03 });
    const slatM = new THREE.MeshStandardMaterial({ color: 0xe6e8e8, roughness: 0.5, metalness: 0.03 });
    const darkM = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.85 });
    const screwM = new THREE.MeshStandardMaterial({ color: 0xcfd3d6, metalness: 0.8, roughness: 0.3 });
    const addV = (mesh, part) => { mesh.userData.ventPart = part; g.add(mesh); return mesh; };
    const ft = 14;
    const frontZ = d / 2 - 5;
    addV(mk(w, ft, 10, frameM, 0, h - ft / 2, frontZ), 'frame');
    addV(mk(w, ft, 10, frameM, 0, ft / 2, frontZ), 'frame');
    addV(mk(ft, h - 2 * ft, 10, frameM, -(w / 2 - ft / 2), h / 2, frontZ), 'frame');
    addV(mk(ft, h - 2 * ft, 10, frameM, w / 2 - ft / 2, h / 2, frontZ), 'frame');
    // kanał wpuszczony w ścianę (niewidoczny w pokoju) — trzyma głębokość kratki
    addV(mk(w - 16, h - 16, 8, darkM, 0, h / 2, -d / 2 + 4), 'duct');
    // ciemne tło żaluzji tuż przed licem ściany (widoczne między listewkami)
    addV(mk(w - 20, h - 20, 2, darkM, 0, h / 2, -2), 'back');
    const innerW = w - 2 * ft - 4;
    const slatN = Math.max(6, Math.round((h - 2 * ft - 10) / 13));
    const y0 = ft + 8, y1 = h - ft - 8;
    for (let i = 0; i < slatN; i++) {
      const y = slatN > 1 ? y0 + (y1 - y0) * i / (slatN - 1) : h / 2;
      const sl = new THREE.Mesh(new THREE.BoxGeometry(innerW, 2.4, 12), slatM);
      sl.position.set(0, y, 3);
      sl.rotation.x = -0.6;
      sl.castShadow = true; sl.receiveShadow = true;
      addV(sl, 'slat');
    }
    for (const sx of [-1, 1]) addV(cyl(3, 1.6, screwM, sx * (w / 2 - ft / 2), 7, d / 2 - 0.8, 'z'), 'screw');
  } else if (el.appliance === 'vent-ceiling') {
    // Okrągła kratka wentylacyjna sufitowa (S132): Ø150, lokalnie y=0 to sufit, geometry w dół.
    // Pierścień (torus) zamiast pełnej tarczy — żaluzja i ciemny kanał widoczne z dołu i w ikonie 3D.
    const frameM = new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.45, metalness: 0.03 });
    const slatM = new THREE.MeshStandardMaterial({ color: 0xe4e6e6, roughness: 0.5, metalness: 0.03 });
    const darkM = new THREE.MeshStandardMaterial({ color: 0x1f2328, roughness: 0.85 });
    const R = Math.min(w, d) / 2;
    const tubeR = Math.max(8, R * 0.15);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R - tubeR, tubeR, 12, 40), frameM);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -tubeR;
    ring.castShadow = true; ring.receiveShadow = true; g.add(ring);
    g.add(cyl(R - tubeR * 2, 2, darkM, 0, -tubeR - 3, 0, 'y')); // ciemny kanał za żaluzją
    const vaneN = 8;
    for (let i = 0; i < vaneN; i++) {
      const a = (i / vaneN) * Math.PI;
      const vane = new THREE.Mesh(new THREE.BoxGeometry((R - tubeR) * 1.8, 2, 2), slatM);
      vane.position.set(0, -tubeR - 1, 0);
      vane.rotation.y = a;
      vane.castShadow = true; g.add(vane);
    }
    g.add(cyl(R * 0.24, 4, slatM, 0, -tubeR - 2, 0, 'y')); // środkowa śruba/piasta
  } else if (el.appliance === 'sofa3' || el.appliance === 'sofa2' || el.appliance === 'armchair') {
    // S199: tapicerowane - mocniej zaokraglone krawedzie/poduszki; S276: fotel - nowa, lzejsza bryla (ramiona z walkiem,
    // poduszka siedziska i oparcia z ciemniejszym obramowaniem, poduszka lumbar, skosne nozki) - S276 uwaga 131510-515a.
    const nSeats = el.appliance === 'sofa3' ? 3 : (el.appliance === 'sofa2' ? 2 : 1);
    const isArm = el.appliance === 'armchair';
    const bodyD = isArm ? Math.max(620, Math.min(d || 900, 900) * 0.90) : d;
    if (isArm) {
      const hs = Math.max(0.72, Math.min(1.08, (Number(h) || 850) / 850));
      const armBase = (typeof el.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(el.color)) ? new THREE.Color(el.color) : new THREE.Color(0x8e897f); // S374: kolor tkaniny
      const fabric = new THREE.MeshStandardMaterial({ color: armBase, roughness: 0.96, metalness: 0.0 }), fabricDark = new THREE.MeshStandardMaterial({ color: armBase.clone().multiplyScalar(0.88), roughness: 0.96, metalness: 0.0 });
      const accent = new THREE.MeshStandardMaterial({ color: 0xc09a6b, roughness: 0.94, metalness: 0.0 });
      const woodLeg = new THREE.MeshStandardMaterial({ color: 0x4a3527, roughness: 0.5, metalness: 0.05 });
      const rbox = (bw, bh, bd, r, mat, x, y, z, rx) => {
        const m = new THREE.Mesh(roundedBoxGeometry(bw, bh, bd, r, 5), mat);
        m.position.set(x, y, z);
        if (rx) m.rotation.x = rx;
        m.castShadow = true; m.receiveShadow = true;
        return m;
      };
      const legH = 140 * hs, baseH = 130 * hs, seatH = 190 * hs;
      const armW = Math.max(100, Math.min(140, w * 0.145));
      const baseTop = legH + baseH;
      const seatTop = baseTop + seatH;
      // skosne, zwężane nozki drewniane
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(isArm ? 15 : 12, 9, legH, 12), woodLeg);
        // S279: +3 mm — skośne nóżki nie schodzą poniżej podłogi (DRC: element poniżej podłogi)
        leg.position.set(sx * (w / 2 - 115), legH / 2 + 3, sz * (bodyD / 2 - 105));
        leg.rotation.z = -sx * 0.10; leg.rotation.x = sz * 0.08;
        leg.castShadow = true; leg.receiveShadow = true; g.add(leg);
      }
      g.add(rbox(w - 70, baseH, bodyD - 40, 34, fabricDark, 0, legH + baseH / 2, 0)); // podstawa
      const innerW = w - 2 * armW - 24;
      const cd = Math.max(380, bodyD - 360);
      const seatY = baseTop + seatH / 2;
      const seatZ = bodyD / 2 - cd / 2 - 40;
      g.add(rbox(innerW + 10, seatH + 8, cd + 10, 66, fabricDark, 0, seatY - 3, seatZ)); // obramowanie poduszki
      g.add(rbox(innerW, seatH, cd, 62, fabric, 0, seatY, seatZ)); // poduszka siedziska
      // miekki walek z przodu siedziska (waterfall)
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(seatH * 0.42, seatH * 0.42, innerW, 20), fabric);
      roll.rotation.z = Math.PI / 2;
      roll.position.set(0, seatY - seatH * 0.10, seatZ + cd / 2 - 14);
      roll.castShadow = true; roll.receiveShadow = true; g.add(roll);
      // oparcie: skorupa + poduszka + lumbar
      const backZ = -bodyD / 2 + 105;
      g.add(rbox(w - 80, 520 * hs, 150, 46, fabricDark, 0, legH + 290 * hs, backZ, -0.08));
      g.add(rbox(innerW + 8, 400 * hs, 138, 58, fabricDark, 0, seatTop + 175 * hs, backZ + 105, -0.13));
      g.add(rbox(innerW, 390 * hs, 132, 56, fabric, 0, seatTop + 178 * hs, backZ + 112, -0.13));
      g.add(rbox(Math.min(430, innerW * 0.72), 205, 118, 58, accent, 0, seatTop + 118 * hs, backZ + 230, -0.16));
      // ramiona z miekkim walkiem na gorze
      for (const sx of [-1, 1]) {
        const ax = sx * (w / 2 - armW / 2 - 8);
        g.add(rbox(armW, 410 * hs, bodyD - 60, 50, fabric, ax, legH + 305 * hs, 0));
        const topRoll = new THREE.Mesh(new THREE.CylinderGeometry(armW * 0.50, armW * 0.50, bodyD - 90, 20), fabric);
        topRoll.rotation.x = Math.PI / 2;
        topRoll.position.set(ax, legH + 505 * hs, 0);
        topRoll.castShadow = true; topRoll.receiveShadow = true; g.add(topRoll);
        g.add(rbox(8, 300 * hs, 8, 3, fabricDark, ax + sx * (armW / 2 - 4), legH + 250 * hs, bodyD / 2 - 48)); // szew
      }
    } else {
      const col = el.appliance === 'sofa2' ? 0xcfc2ad : 0x8e939b;
      const fabric = new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, metalness: 0.0 });
      const fabricDark = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).multiplyScalar(0.88), roughness: 0.95, metalness: 0.0 });
      const woodLeg = new THREE.MeshStandardMaterial({ color: 0x3a2d22, roughness: 0.55, metalness: 0.05 });
      const legH = 130, baseH = 170;
      const armW = Math.min(170, w * 0.095);
      const backD = Math.min(220, bodyD * 0.23);
      const seatH = 175, armH = 480, seatTop = legH + baseH + seatH, totalH = 850;
      const rbox = (bw, bh, bd, r, mat, x, y, z) => {
        const m = new THREE.Mesh(roundedBoxGeometry(bw, bh, bd, r, 4), mat);
        m.position.set(x, y, z);
        m.castShadow = true; m.receiveShadow = true;
        return m;
      };
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(12, 8, legH, 12), woodLeg);
        leg.position.set(sx * (w / 2 - 95), legH / 2, sz * (bodyD / 2 - 95));
        leg.castShadow = true; leg.receiveShadow = true; g.add(leg);
      }
      g.add(rbox(w, baseH, bodyD, 48, fabricDark, 0, legH + baseH / 2, 0));
      g.add(rbox(w, totalH - legH - baseH, backD, 56, fabric, 0, legH + baseH + (totalH - legH - baseH) / 2, -bodyD / 2 + backD / 2));
      for (const sx of [-1, 1]) g.add(rbox(armW, armH, bodyD * 0.96, 56, fabric, sx * (w / 2 - armW / 2), legH + armH / 2, 0));
      const innerW = w - 2 * armW;
      const gap = 10;
      const cw = (innerW - gap * (nSeats - 1) - 20) / nSeats;
      const cd = bodyD - backD - 10;
      for (let i = 0; i < nSeats; i++) {
        const cx = -innerW / 2 + 10 + cw / 2 + i * (cw + gap);
        g.add(rbox(cw, seatH, cd, 62, fabric, cx, legH + baseH + seatH / 2, backD / 2 + 10)); // S462: siedzisko w obrysie bazy (byśmy nie wysuwali go o cd/2 = ~365 mm przed sofę)
        g.add(rbox(cw, 330, 150, 60, fabric, cx, seatTop + 160, -bodyD / 2 + backD + 70));
      }
      if (nSeats > 1) {
        g.add(rbox(250, 250, 88, 58, new THREE.MeshStandardMaterial({ color: 0xd9cfc0, roughness: 0.95 }), -innerW / 2 + armW * 0.4, seatTop + 140, -bodyD / 2 + backD + 160));
        g.add(rbox(250, 250, 88, 58, new THREE.MeshStandardMaterial({ color: 0x7f8a6a, roughness: 0.95 }) /* S421: poduszka w stonowanej sadze/oliwce zamiast błękitu */, innerW / 2 - armW * 0.4, seatTop + 140, -bodyD / 2 + backD + 160));
      }
    const throwMat = new THREE.MeshStandardMaterial({ color: 0x4f5b45, roughness: 0.97 }), throwDark = new THREE.MeshStandardMaterial({ color: 0x3f4a37, roughness: 0.97 }), tLen = Math.min(bodyD * 0.55, 560), tZ = bodyD * 0.06, aTop = legH + armH, hO = Math.min(390, armH - 90), hI = Math.min(300, armH - 130); g.add(rbox(armW + 32, 26, tLen, 11, throwMat, w / 2 - armW / 2, aTop + 15.5, tZ)); g.add(rbox(26, hO, tLen, 11, throwDark, w / 2 + 14.5, aTop - hO / 2 + 8, tZ)); g.add(rbox(26, hI, tLen, 11, throwMat, w / 2 - armW - 14.5, aTop - hI / 2 + 8, tZ)); // S523: pled oliwkowy 1.5 mm poza licami podłokietnika (był współpłaszczyznowy — z-fighting „ręcznik na kanapie”; S421: pled oliwkowy na prawym podłokietniku) // S421: pled oliwkowy na prawym podłokietniku kanapy (ecru/oliwka)
    }
  } else if (el.appliance === 'toilet' || el.appliance === 'washer' || el.appliance === 'dryer' || el.appliance === 'mirror') {
    const cer = white;
    if (el.appliance === 'toilet') {
      // WC kompakt: podstawa, misa, deska, zbiornik z przyciskiem spłuczki
      g.add(mk(300, 360, 420, cer, 0, 180, 40));
      g.add(mk(380, 180, 520, cer, 0, 390, 40));
      g.add(mk(392, 26, 520, cer, 0, 494, 40));
      g.add(mk(360, 420, 170, cer, 0, 560, -d / 2 + 85));
      g.add(mk(120, 14, 60, steel, 0, 777, -d / 2 + 85));
    } else if (el.appliance === 'washer') {
      // Pralka ładowana od przodu: korpus, panel sterowania, drzwi z szybą, uchwyt
      g.add(mk(w, h, d, cer, 0, h / 2, 0));
      g.add(mk(w - 20, 110, 8, darkSteel, 0, h - 70, d / 2 + 4));
      g.add(cyl(26, 8, darkSteel, w / 2 - 80, h - 70, d / 2 + 9, 'z'));
      g.add(mk(80, 24, 6, glass, -w / 2 + 90, h - 70, d / 2 + 8));
      g.add(cyl(225, 16, steel, 0, h * 0.43, d / 2 + 8, 'z'));
      g.add(cyl(190, 18, glass, 0, h * 0.43, d / 2 + 12, 'z'));
      g.add(mk(20, 120, 22, steel, 150, h * 0.43, d / 2 + 26));
    } else if (el.appliance === 'dryer') {
      // Suszarka bębnowa (ładowana od przodu): korpus, cokół z kratką, panel sterowania z pokrętłem i wyświetlaczem, drzwi z szybą, uchwyt
      g.add(mk(w, h, d, cer, 0, h / 2, 0));
      g.add(mk(w - 30, 70, 6, darkSteel, 0, 38, d / 2 + 1)); // cofnięty cokół
      for (let i = 0; i < 3; i++) g.add(mk(w * 0.42, 6, 4, glass, 0, 24 + i * 12, d / 2 + 4)); // kratka wlotu powietrza
      g.add(mk(w - 20, 110, 8, darkSteel, 0, h - 70, d / 2 + 4)); // panel sterowania
      g.add(cyl(30, 14, steel, -w / 2 + 110, h - 70, d / 2 + 12, 'z')); // pokrętło programów
      g.add(cyl(8, 18, glass, -w / 2 + 110, h - 70, d / 2 + 16, 'z')); // znacznik pokrętła
      g.add(mk(110, 34, 5, glass, w / 2 - 130, h - 56, d / 2 + 9)); // wyświetlacz
      g.add(mk(34, 14, 5, darkSteel, w / 2 - 45, h - 66, d / 2 + 9)); // przycisk
      g.add(mk(34, 14, 5, darkSteel, w / 2 - 45, h - 90, d / 2 + 9)); // przycisk
      g.add(cyl(225, 16, steel, 0, h * 0.43, d / 2 + 8, 'z')); // obręcz drzwi
      g.add(cyl(190, 18, glass, 0, h * 0.43, d / 2 + 12, 'z')); // szyba
      g.add(mk(20, 120, 22, steel, 150, h * 0.43, d / 2 + 26)); // uchwyt
    } else {
      // Lustro w ramie (na ścianę)
      const mirrorMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.92, roughness: 0.02, envMapIntensity: 1.2 }); // S373: czyste lustro
      mirrorMat.userData.isMirror = true; // S275: refleks wnetrza przez CubeCamera (scene.js)
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5, metalness: 0.3 });
      g.add(mk(w, h, 10, frameMat, 0, h / 2, 0));
      g.add(mk(w - 36, h - 36, 4, mirrorMat, 0, h / 2, 7));
    }
  } else if (el.appliance === 'oven') {
    // Piekarnik do zabudowy (60 cm): korpus w szafce, front szklano-stalowy, uchwyt poziomy, panel sterowania
    const ovW = w, ovH = h, ovD = d;
    const front = new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.55, roughness: 0.3 });
    const glassDoor = new THREE.MeshPhysicalMaterial({ color: 0x0a0b0d, metalness: 0.5, roughness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.4 }); // S385: szkło piekarnika z odbiciem
    g.add(mk(ovW - 6, ovH - 4, ovD * 0.92, darkSteel, 0, ovH / 2, -ovD * 0.48)); // korpus wpuszczony w szafkę
    g.add(mk(ovW, ovH, 16, front, 0, ovH / 2, -8)); // panel frontowy (z -16..0)
    g.add(mk(ovW - 70, ovH * 0.56, 6, glassDoor, 0, ovH * 0.44, 0)); // szyba drzwi
    g.add(mk(ovW - 46, 18, 26, steel, 0, ovH * 0.86, 14)); // uchwyt poziomy
    g.add(mk(ovW - 70, 56, 5, front, 0, ovH * 0.08 + 42, 2)); // panel sterowania
    g.add(mk(72, 22, 4, new THREE.MeshStandardMaterial({ color: 0x1b1e22, emissive: 0xa8703c, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.3 }), ovW / 2 - 120, ovH * 0.08 + 42, 5)); // S385: delikatny display (ciepły) 
    for (const kx of [ovW / 2 - 60, ovW / 2 - 28]) g.add(cyl(11, 10, darkSteel, kx, ovH * 0.08 + 42, 7, 'z'));
  } else if (el.appliance === 'hanger-rail') {
    // metalowy drążek na wieszaki (walec wzdłuż osi X) + pierścienie mocujące na końcach
    const railLen = Math.max(100, el.width || 800);
    const rr = Math.max(8, (el.diameter || 22) / 2);
    g.add(cyl(rr, railLen, steel, 0, 0, 0, 'x'));
    for (const sx of [-1, 1]) g.add(cyl(rr * 1.35, 14, darkSteel, sx * (railLen / 2 - 7), 0, 0, 'x'));
  } else if (el.appliance === 'hanger') {
    // wieszak na drążek: haczyk w y=0, ramiona i poprzeczka w dół (do y≈-112)
    const wire = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.6, metalness: 0.15 });
    const ww = Math.min(el.width || 420, 460);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(15, 3, 8, 16, Math.PI), wire);
    hook.position.set(0, -4, 0); hook.rotation.z = Math.PI; g.add(hook);
    const armLen = Math.hypot(ww / 2, 105);
    const ang = Math.atan2(105, ww / 2);
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 8, 8), wire);
      arm.position.set(sx * ww / 4, -58, 0);
      arm.rotation.z = -sx * ang;
      arm.castShadow = true; g.add(arm);
    }
    const hbar = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, ww * 0.92, 10), wire);
    hbar.rotation.z = Math.PI / 2; hbar.position.set(0, -112, 0); g.add(hbar);
  } else if (el.appliance === 'printer') {
    // Drukarka biurowa (laserowa): korpus, panel sterowania, szczelina wyjścia z tacką, podajnik z tyłu
    const body = new THREE.MeshStandardMaterial({ color: 0xe6e7e9, roughness: 0.5, metalness: 0.05 });
    const pDark = new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.55 });
    const pPaper = new THREE.MeshStandardMaterial({ color: 0xf6f5f1, roughness: 0.85 });
    const bh = h * 0.78;
    g.add(mk(w, bh, d, body, 0, bh / 2, 0)); // korpus
    g.add(mk(w * 0.9, 14, d * 0.9, pDark, 0, bh + 7, 0)); // górna pokrywa
    g.add(mk(w * 0.76, 10, 22, pDark, 0, h * 0.56, d / 2 + 6)); // szczelina wyjścia
    g.add(mk(w * 0.74, 18, d * 0.36, pDark, 0, h * 0.24, d / 2 + d * 0.08)); // tacka wyjściowa
    g.add(mk(w * 0.62, 8, d * 0.3, pPaper, 0, h * 0.24 + 14, d / 2 + d * 0.08)); // kartka na wyjściu
    g.add(mk(w * 0.86, h * 0.2, d * 0.46, pDark, 0, bh + h * 0.08, -d * 0.18)); // podajnik papieru
    g.add(mk(w * 0.72, 8, d * 0.34, pPaper, 0, bh + h * 0.18, -d * 0.18)); // papier w podajniku
    g.add(mk(w * 0.3, 12, d * 0.3, pDark, w * 0.32, bh + 14, d * 0.28)); // panel sterowania
    g.add(mk(56, 4, 24, glass, w * 0.28, bh + 21, d * 0.26)); // wyświetlacz
    g.add(cyl(6, 6, pDark, w * 0.38, bh + 22, d * 0.36, 'y')); // przycisk
  } else if (el.appliance === 'shower') {
    // Kabina prysznicowa (narożna): brodzik, szklana ścianka boczna i frontowa z wejściem, słup, deszczownia, bateria
    const trayMat = new THREE.MeshStandardMaterial({ color: 0xeef0f2, roughness: 0.35, metalness: 0.05 });
    const glassPanel = new THREE.MeshPhysicalMaterial({ color: 0xcfe6ee, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.26, depthWrite: false, clearcoat: 1 });
    const trayH = 62, rim = 46;
    g.add(mk(w, trayH, d, trayMat, 0, trayH / 2, 0));
    g.add(mk(w - 2 * rim, 10, d - 2 * rim, new THREE.MeshStandardMaterial({ color: 0xd6dade, roughness: 0.4 }), 0, trayH + 4, 0));
    g.add(cyl(40, 4, steel, -w * 0.2, trayH + 10, -d * 0.2, 'y'));
    const gh = Math.max(400, h - trayH);
    const gz = d / 2 - 8, gx = -w / 2 + 8;
    // ścianka boczna (lewa) — pełna szyba
    g.add(mk(10, gh - 60, d - 24, glassPanel, gx, trayH + 20 + (gh - 60) / 2, 0));
    g.add(mk(30, 34, d - 20, darkSteel, gx, trayH + 14, 0));
    g.add(mk(30, 30, d - 20, darkSteel, gx, trayH + gh - 14, 0));
    // ścianka frontowa — szyba na prawej połowie (przy ścianie), wejście z lewej
    const fw = w * 0.52;
    g.add(mk(fw, gh - 60, 10, glassPanel, w / 2 - fw / 2, trayH + 20 + (gh - 60) / 2, gz));
    g.add(mk(fw, 34, 30, darkSteel, w / 2 - fw / 2, trayH + 14, gz));
    g.add(mk(fw, 30, 30, darkSteel, w / 2 - fw / 2, trayH + gh - 14, gz));
    g.add(mk(30, gh, 30, darkSteel, w / 2 - 15, trayH + gh / 2, gz));
    // słup prysznicowy, deszczownia, bateria — słup od brodzika aż do ramienia deszczowni, mocowany do ściany tylnej
    const colZ = -d / 2 + 70;
    const armY = trayH + gh * 0.92;
    const colBot = trayH + 8, colTop = armY + 22;
    g.add(cyl(14, colTop - colBot, steel, 0, (colBot + colTop) / 2, colZ, 'y'));
    // uchwyty ścienne: łączą słup z tylną ścianą kabiny (z = -d/2)
    const brD = colZ + d / 2 + 14, brZ = -d / 2 + brD / 2;
    g.add(mk(46, 86, brD, darkSteel, 0, trayH + gh * 0.4, brZ));
    g.add(mk(46, 86, brD, darkSteel, 0, armY - 140, brZ));
    // ramię deszczowni (od słupa w głąb kabiny), deszczownia i bateria
    g.add(cyl(10, 120, steel, 0, armY, colZ + 60, 'z'));
    g.add(mk(280, 16, 210, steel, 0, armY, colZ + 130));
    g.add(mk(250, 8, 180, darkSteel, 0, armY - 10, colZ + 130));
    g.add(cyl(28, 60, steel, 0, trayH + gh * 0.45, colZ + 14, 'y'));
    g.add(cyl(13, 110, steel, 46, trayH + gh * 0.45 + 30, colZ + 60, 'z'));
  } else if (el.appliance === 'drill') {
    // S276: lepszy model wiertarko-wkretarki akumulatorowej (uwaga 20261225-132616-79bc):
    // zaokraglony korpus silnika, przekladnia + pierscien momentu, szybkomocujacy uchwyt, wiertlo, gumowy uchwyt,
    // spust, akumulator z zatrzaskiem, dioda LED i szczeliny wentylacyjne.
    const body = new THREE.MeshStandardMaterial({ color: 0x2f7d5b, roughness: 0.42, metalness: 0.12 });
    const bodyDark = new THREE.MeshStandardMaterial({ color: 0x1f5c43, roughness: 0.5, metalness: 0.1 });
    const grip = new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.88, metalness: 0.02 });
    const gripSoft = new THREE.MeshStandardMaterial({ color: 0x34383f, roughness: 0.95, metalness: 0.0 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.28 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x3a3e44, metalness: 0.7, roughness: 0.38 });
    const ledMat = new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xffe2a0, emissiveIntensity: 1, roughness: 0.3 });
    const sc = Math.max(0.55, Math.min(1.2, (w || 260) / 260));
    const RB = (bw, bh, bd, r, mat, x, y, z, rz, rx) => {
      const m = new THREE.Mesh(roundedBoxGeometry(bw * sc, bh * sc, bd * sc, r * sc, 4), mat);
      m.position.set(x * sc, y * sc, z * sc);
      if (rz) m.rotation.z = rz;
      if (rx) m.rotation.x = rx;
      m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    const CYL = (rTop, rBot, len, mat, x, y, z, axis) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop * sc, rBot * sc, len * sc, 20), mat);
      m.position.set(x * sc, y * sc, z * sc);
      if (axis === 'x') m.rotation.z = Math.PI / 2;
      else if (axis === 'z') m.rotation.x = Math.PI / 2;
      m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    // akumulator (pakiet z zaczepem na szynie)
    RB(176, 66, 96, 14, grip, 12, 33, 0);
    RB(150, 16, 78, 6, body, 12, 66, 0);
    RB(44, 30, 20, 6, gripSoft, 58, 34, 44);
    RB(120, 10, 62, 4, darkMetal, 12, 4, 0);
    // podstawa silnika na akumulatorze
    RB(150, 34, 86, 10, bodyDark, 6, 94, 0);
    // uchwyt (gumowy, z nakladkami i spustem)
    RB(48, 132, 54, 18, grip, 22, 150, 0, 0.10);
    RB(34, 96, 56, 10, gripSoft, 22, 148, 0, 0.10);
    RB(20, 46, 20, 6, darkMetal, -2, 186, 0, 0.10);
    RB(14, 30, 14, 4, bodyDark, -10, 174, 0, 0.10);
    // korpus silnika (walec wzdloz X) + tylna czapka + przekladnia
    CYL(44, 46, 132, body, 10, 202, 0, 'x');
    CYL(46, 40, 26, bodyDark, 84, 202, 0, 'x');
    CYL(38, 44, 36, darkMetal, -62, 202, 0, 'x');
    CYL(34, 38, 22, body, -90, 202, 0, 'x');
    // pierscien momentu (zebrowany)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(12 * sc, 6 * sc, 7 * sc), grip);
      rib.position.set(-72 * sc, (202 + Math.cos(a) * 42) * sc, Math.sin(a) * 42 * sc);
      rib.rotation.x = a;
      g.add(rib);
    }
    // szybkomocujacy uchwyt wiertarski + szczeki + wiertlo
    CYL(30, 26, 40, darkMetal, -118, 202, 0, 'x');
    CYL(24, 30, 14, grip, -136, 202, 0, 'x');
    CYL(13, 20, 16, metal, -148, 202, 0, 'x');
    CYL(4.5, 4.5, 76, metal, -192, 202, 0, 'x');
    CYL(3.6, 2.2, 14, metal, -236, 202, 0, 'x');
    // szczeliny wentylacyjne na boku korpusu
    for (let i = 0; i < 4; i++) RB(42, 5, 8, 2, grip, 22, 176 + i * 12, 43);
    // dioda LED przy wiertle + zaczep na pasek
    RB(14, 10, 12, 3, ledMat, -96, 158, 14);
    RB(10, 54, 8, 3, metal, 86, 166, -38);
  } else if (el.appliance === 'toolbox') {
    // Skrzynka narzędziowa (metalowa, z uchwytem i klamrami)
    const red = new THREE.MeshStandardMaterial({ color: 0x3f464e, roughness: 0.45, metalness: 0.3 }); // S373: graphite toolbox (spójny garaż)
    const dark = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.6 });
    const met = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.85, roughness: 0.3 });
    const bw = w - 60, bh = h - 70, bd = d - 60;
    g.add(mk(bw, bh * 0.62, bd, red, 0, bh * 0.31, 0));
    g.add(mk(bw, bh * 0.36, bd, red, 0, bh * 0.82, 0));
    g.add(mk(bw - 30, 16, 12, dark, 0, bh * 0.62, bd / 2 + 7));
    g.add(mk(130, 16, 28, dark, 0, h - 22, 0));
    for (const sx of [-1, 1]) g.add(mk(26, 22, 12, met, sx * (bw / 2 - 40), bh * 0.62, bd / 2 + 7));
  } else if (el.appliance === 'doormat') {
    // Dywanik / wycieraczka (płaska)
    const c1 = new THREE.MeshStandardMaterial({ color: 0xd9cebc, roughness: 0.95 }); // S421: wycieraczka z lnu
    const c2 = new THREE.MeshStandardMaterial({ color: 0xbfb29b, roughness: 0.95 });
    g.add(mk(w - 16, h * 0.7, d - 16, c2, 0, h * 0.35, 0));
    g.add(mk(w - 90, h * 0.8, d - 90, c1, 0, h * 0.4, 0));
  } else if (el.appliance === 'runner') {
    // Bieżnik / obrusik na blacie: różowy prostokąt tkaniny + delikatne frędzle na krótszych krawędziach (płasko, dół w y=0)
    const runnerCol = new THREE.Color(el.color || 0xe6a0b4); // S372: kolor tkaniny z el.color (domyślnie różowy bez zmian)
    const linen = new THREE.MeshStandardMaterial({ color: runnerCol, roughness: 0.95, metalness: 0.0 });
    const hem = new THREE.MeshStandardMaterial({ color: runnerCol.clone().multiplyScalar(0.86), roughness: 0.95, metalness: 0.0 }); const fringe = new THREE.MeshStandardMaterial({ color: runnerCol.clone().lerp(new THREE.Color(0xffffff), 0.45), roughness: 0.95, metalness: 0.0 });
    const th = Math.max(3, Math.min(5, h * 0.5)); // grubość tkaniny
    const fr = Math.min(60, w * 0.06); // długość frędzli
    const cw = Math.max(40, w - 2 * fr);
    g.add(mk(cw, th, d, linen, 0, th / 2, 0)); // tkanina
    // podwinięty brzeg (lamówka) po obwodzie
    const hemW = Math.min(16, d * 0.06);
    const hemY = th + th * 0.2, hemH = Math.max(1.5, th * 0.4);
    g.add(mk(cw, hemH, hemW, hem, 0, hemY, -d / 2 + hemW / 2));
    g.add(mk(cw, hemH, hemW, hem, 0, hemY, d / 2 - hemW / 2));
    g.add(mk(hemW, hemH, d - 2 * hemW, hem, -cw / 2 + hemW / 2, hemY, 0));
    g.add(mk(hemW, hemH, d - 2 * hemW, hem, cw / 2 - hemW / 2, hemY, 0));
    // frędzle: cienkie nitki na krótszych krawędziach (x = ±cw/2), układane płasko na blacie
    const nF = Math.max(8, Math.round(d / 24));
    const fw = 3.5, tl = fr + 6;
    for (const sx of [-1, 1]) for (let i = 0; i < nF; i++) {
      const z = -d / 2 + (i + 0.5) * (d / nF);
      const len = tl - (i % 3 === 0 ? 7 : 0);
      g.add(mk(len, 2, fw, fringe, sx * (cw / 2 - 6 + len / 2), 1, z));
    }
  } else if (el.appliance === 'monitor') {
    // Monitor biurowy (duży): ekran, ramka, noga, podstawa
    const bezel = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.45, metalness: 0.25 });
    const screen = new THREE.MeshStandardMaterial({ color: 0x2b3d52, emissive: 0x1c2636, roughness: 0.15, metalness: 0.2 });
    const standH = h * 0.26;
    const sh = h - standH;
    g.add(mk(w, sh, 26, bezel, 0, standH + sh / 2, 0));
    const screenMesh = mk(w - 36, sh - 36, 4, screen, 0, standH + sh / 2, 15);
    screenMesh.userData.isScreenMesh = true;
    screenMesh.userData.screenNormal = new THREE.Vector3(0, 0, 1);
    screenMesh.userData.screenOffset = 170;
    screenMesh.userData.screenBaseEmissive = 0x1c2636;
    screenMesh.userData.screenBaseIntensity = screen.emissiveIntensity;
    g.add(screenMesh);
    g.add(mk(70, standH - 10, 34, bezel, 0, (standH - 10) / 2, -4));
    g.add(mk(w * 0.45, 16, d * 0.6, bezel, 0, 8, 0));
    g.add(mk(10, 10, 4, new THREE.MeshStandardMaterial({ color: 0x66d17a, emissive: 0x2f8f45 }), w / 2 - 30, standH + 22, 16));
  } else if (el.appliance === 'toolcart') {
    // Kontener warsztatowy na kołach: korpus, 4 szuflady z uchwytami, kółka skrętne
    const red = new THREE.MeshStandardMaterial({ color: 0x40474f, roughness: 0.45, metalness: 0.25 }); // S373: graphite toolcart
    const redDark = new THREE.MeshStandardMaterial({ color: 0x2f353c, roughness: 0.45, metalness: 0.25 });
    const castor = new THREE.MeshStandardMaterial({ color: 0x1f2124, roughness: 0.7 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.85, roughness: 0.3 });
    const wr = 46, legH = 2 * wr + 14;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      g.add(cyl(wr, 30, castor, sx * (w / 2 - 70), wr, sz * (d / 2 - 70), 'x'));
      g.add(mk(26, 40, 26, metal, sx * (w / 2 - 70), wr + 26, sz * (d / 2 - 70)));
    }
    const bw = w - 16, bd = d - 16, bh = h - legH - 6;
    g.add(mk(bw, bh, bd, red, 0, legH + bh / 2, 0));
    g.add(mk(bw + 8, 16, bd + 8, redDark, 0, h - 8, 0)); // górny rant
    const n = 4, gap = 8, fh = (bh - (n + 1) * gap) / n;
    for (let i = 0; i < n; i++) {
      const fy = legH + gap + fh / 2 + i * (fh + gap);
      g.add(mk(bw - 24, fh, 12, redDark, 0, fy, bd / 2 + 6));
      g.add(mk(Math.min(300, bw - 120), 14, 20, metal, 0, fy + fh / 2 - 22, bd / 2 + 18)); // uchwyt szuflady
    }
    g.add(cyl(14, 360, metal, 0, h - 46, -bd / 2 - 30, 'x')); // rączka do pchania (z tyłu)
  } else if (el.appliance === 'toolboard') {
    // S290 (uwaga 20261225-160341-3484): tablica narzędziowa (pegboard) — CZARNA, z siatką otworów (scalona geometria)
    // i CZERWONYMI akcesoriami/wieszakami, na których wiszą narzędzia: klucze płaskie, śrubokręty, młotek,
    // kombinerki i poziomica. Na ścianę (przód +Z).
    const board = new THREE.MeshStandardMaterial({ color: 0x202327, roughness: 0.82, metalness: 0.15 });
    const boardEdge = new THREE.MeshStandardMaterial({ color: 0x33383e, roughness: 0.55, metalness: 0.4 });
    const holeM = new THREE.MeshStandardMaterial({ color: 0x040506, roughness: 0.95, metalness: 0.0 });
    const redT = new THREE.MeshStandardMaterial({ color: 0xb5342a, roughness: 0.5, metalness: 0.25 }); // S409: akcesoria/wieszaki czerwone (uwaga 20261227-134008-9311), narzędzia stalowe
    const redDarkT = new THREE.MeshStandardMaterial({ color: 0x8a221b, roughness: 0.55, metalness: 0.25 });
    const steelT = new THREE.MeshStandardMaterial({ color: 0xaab0b6, metalness: 0.85, roughness: 0.3 });
    const darkT = new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.6 });
    const bw = w, bh = h, bt = Math.max(14, d - 8);
    const boardMesh = mk(bw, bh, bt, board, 0, bh / 2, 0);
    boardMesh.userData.pegboardBoard = true;
    g.add(boardMesh);
    g.add(mk(bw + 16, 14, bt + 6, boardEdge, 0, bh - 7, 0));
    g.add(mk(bw + 16, 14, bt + 6, boardEdge, 0, 7, 0));
    g.add(mk(14, bh, bt + 6, boardEdge, -bw / 2 - 1, bh / 2, 0));
    g.add(mk(14, bh, bt + 6, boardEdge, bw / 2 + 1, bh / 2, 0));
    // siatka otworów: małe ciemne okręgi na licu tablicy, scalone w jedną geometrię (1 mesh)
    const zFace = bt / 2;
    const holeStep = 40, holeR = 5;
    const nHx = Math.max(1, Math.floor((bw - 140) / holeStep));
    const nHy = Math.max(1, Math.floor((bh - 130) / holeStep));
    const hx0 = -((nHx - 1) * holeStep) / 2;
    const hy0 = bh / 2 - ((nHy - 1) * holeStep) / 2;
    const holeGeos = [];
    for (let ix = 0; ix < nHx; ix++) {
      for (let iy = 0; iy < nHy; iy++) {
        const cg = new THREE.CircleGeometry(holeR, 8);
        cg.translate(hx0 + ix * holeStep, hy0 + iy * holeStep, zFace + 0.8);
        holeGeos.push(cg);
      }
    }
    const holesMesh = new THREE.Mesh(mergeGeometries(holeGeos, false), holeM);
    holesMesh.userData.pegboardHoles = true;
    g.add(holesMesh);
    holeGeos.forEach((cg) => cg.dispose());
    // akcesoria (czerwone) i narzędzia (stalowe) na licu tablicy
    const zt = zFace + 6;
    const acc = (bw2, bh2, bd2, mat, x, y, z) => { const m = mk(bw2, bh2, bd2, mat, x, y, z == null ? zt : z); m.userData.pegboardAccessory = true; g.add(m); return m; };
    const peg = (mat, x, y, len, r) => {
      const m = cyl(r || 8, len || 44, mat, x, y, zFace + (len || 44) / 2 - 4, 'z');
      m.userData.pegboardAccessory = true; g.add(m); return m;
    };
    const tool = (bw2, bh2, bd2, mat, x, y, rz, z) => { const m = mk(bw2, bh2, bd2, mat, x, y, z == null ? zt : z); m.userData.pegboardTool = true; if (rz) m.rotation.z = rz; g.add(m); return m; };
    const ring = (mat, x, y, r, tube, z, kind) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 14), mat);
      m.position.set(x, y, z == null ? zt + 2 : z);
      m.castShadow = true; m.receiveShadow = true;
      m.userData[kind || 'pegboardTool'] = true; g.add(m); return m;
    };
    // 1) klucze płaskie (5 szt., coraz mniejsze) na czerwonej listwie z kołkami — lewy górny róg
    const pegY = bh * 0.86;
    acc(bw * 0.40, 46, 26, redT, -bw * 0.27, pegY);
    for (let i = 0; i < 5; i++) {
      const x = -bw * (0.45 - i * 0.09);
      peg(redT, x, pegY, 46, 8); // czerwony kołek — klucz wisi górnym pierścieniem
      const len = 200 - i * 20;
      const barTop = pegY - 20;
      const barH = len - 30;
      tool(14, barH, 8, steelT, x, barTop - barH / 2, 0, zt + 1);
      ring(steelT, x, pegY, 15, 4.5, zt + 2);
      ring(steelT, x, barTop - barH - 12, 12, 4.5, zt + 2);
    }
    // 2) śrubokręty (4 szt.) w czerwonym uchwycie z pierścieniami — środkowa część
    const sdzY = bh * 0.70;
    acc(bw * 0.34, 46, 28, redT, bw * 0.10, sdzY);
    for (let i = 0; i < 4; i++) {
      const x = -bw * 0.03 + i * bw * 0.085;
      ring(redT, x, sdzY, 16, 5, zt + 6, 'pegboardAccessory'); // czerwony pierścień uchwytu
      tool(28, 96, 22, [redT, darkT, redT, redT][i], x, sdzY + 23 + 48, 0, zt + 2); // trzonek
      tool(9, 132, 9, steelT, x, sdzY - 23 - 66, 0, zt); // stalowy trzpień
    }
    // 3) młotek na dwóch czerwonych hakach — prawa strona
    const hmX = bw * 0.35;
    peg(redT, hmX - bw * 0.03, pegY, 50, 8);
    peg(redT, hmX + bw * 0.03, pegY, 50, 8);
    tool(120, 40, 26, steelT, hmX, bh * 0.89, 0, zt + 2); // głowica
    tool(20, 170, 14, darkT, hmX, bh * 0.89 - 20 - 85, 0, zt); // trzonek
    tool(28, 130, 18, redDarkT, hmX, bh * 0.89 - 20 - 170 - 40, 0, zt + 1); // czerwona rękojeść
    // 4) kombinerki na czerwonym kołku — prawy skraj
    const plX = bw * 0.465;
    peg(redT, plX, pegY, 46, 8);
    tool(12, 250, 10, steelT, plX, pegY - 135, 0.14, zt);
    tool(12, 250, 10, steelT, plX, pegY - 135, -0.14, zt + 4);
    tool(16, 110, 14, redDarkT, plX - 10, pegY - 55, 0.14, zt + 1);
    tool(16, 110, 14, redDarkT, plX + 10, pegY - 55, -0.14, zt + 5);
    // 5) poziomica (czerwona, z dwoma okienkami) na dwóch czerwonych hakach — dół
    const lvY = bh * 0.16;
    acc(bw * 0.42, 56, 26, redT, -bw * 0.14, lvY);
    acc(30, 34, 8, darkT, -bw * 0.14 - 130, lvY, zt + 2);
    acc(30, 34, 8, darkT, -bw * 0.14 + 130, lvY, zt + 2);
    for (const sx of [-1, 1]) peg(redT, -bw * 0.14 + sx * bw * 0.16, lvY - 36, 56, 8);
  } else if (el.appliance === 'mirrorcab') {
    // Szafka łazienkowa z lustrem: korpus + 2 lustrzane fronty + uchwyty (na ścianę, przód +Z)
    const body = new THREE.MeshStandardMaterial({ color: 0xf2f3f2, roughness: 0.4, metalness: 0.05 });
    const mirrorM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.92, roughness: 0.02, envMapIntensity: 1.2 }); // S373: czyste lustro
    mirrorM.userData.isMirror = true; // S373: szafka-lustro w Lazience odbija wnetrze jak pozostale lustra
    const w2 = w, h2 = h, d2 = d;
    g.add(mk(w2, h2, Math.max(20, d2 - 24), body, 0, h2 / 2, -12));
    const fw = (w2 - 10) / 2, fh = h2 - 24;
    for (const sx of [-1, 1]) {
      g.add(mk(fw, fh, 10, body, sx * (fw / 2 + 2), h2 / 2, d2 / 2 - 12));
      g.add(mk(fw - 24, fh - 24, 4, mirrorM, sx * (fw / 2 + 2), h2 / 2, d2 / 2 - 6));
    }
    for (const sx of [-1, 1]) g.add(mk(14, 110, 18, darkSteel, sx * 26, h2 * 0.32, d2 / 2 + 4));
  } else if (el.appliance === 'roller') {
    // Roleta wewnętrzna: kaseta u góry + tkanina + dolna listwa (przód +Z), dół tkaniny na y=40
    const cas = new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.5, metalness: 0.05 });
    const fab = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.95 });
    const rail = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.7, roughness: 0.4 });
    g.add(mk(w, 80, d, cas, 0, h - 40, 0));
    const fh = Math.max(40, h - 120);
    const fabric = mk(w - 16, fh, 4, fab, 0, 40 + fh / 2, 6);
    g.add(fabric);
    const lowerRail = mk(w - 10, 24, 16, rail, 0, 40, 6);
    g.add(lowerRail);
    coverParts = { kind: 'roller', fabric, rail: lowerRail, fh, top: 40 + fh };
  } else if (el.appliance === 'blinds') {
    // Żaluzje poziome: listwa górna + lamele + sznurki
    const head = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.5 });
    const slat = new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.6, metalness: 0.05 });
    const cord = new THREE.MeshStandardMaterial({ color: 0xcfcfc8, roughness: 0.9 });
    g.add(mk(w, 46, d, head, 0, h - 23, 0));
    const step = 36, n = Math.max(3, Math.floor((h - 70) / step));
    const slats = [];
    for (let i = 0; i < n; i++) {
      const m = mk(w - 14, 4, d - 14, slat, 0, h - 66 - i * step, 0);
      m.rotation.x = 0.5;
      g.add(m);
      slats.push(m);
    }
    const cords = [];
    for (const sx of [-1, 1]) {
      const c = mk(4, 1, 4, cord, sx * (w / 2 - 70), 40, 2);
      g.add(c);
      cords.push(c);
    }
    coverParts = { kind: 'blinds', slats, cords, topSlatY: h - 66, step, headBottom: h - 46, tilt: 0.5 };
  } else if (el.appliance === 'plates') {
    // Stos talerzy na blacie
    const porc = new THREE.MeshStandardMaterial({ color: 0xf6f6f3, roughness: 0.25, metalness: 0.02 });
    const porc2 = new THREE.MeshStandardMaterial({ color: 0xe9eef0, roughness: 0.25 });
    const r = Math.max(40, Math.min(w, d) / 2 - 6);
    g.add(cyl(r, 9, porc, 0, 5, 0, 'y'));
    const layers = Math.max(2, Math.floor((h - 30) / 11));
    for (let i = 0; i < layers; i++) g.add(cyl(r - 16, 7, i % 2 ? porc2 : porc, 0, 14 + i * 10, 0, 'y'));
    g.add(cyl(r * 0.62, 22, porc, 0, 14 + layers * 10 + 4, 0, 'y'));
  } else if (el.appliance === 'knifeblock') {
    // Stojak na noże: drewniany klocek + trzonki noży
    const woodB = new THREE.MeshStandardMaterial({ color: 0xa97b4f, roughness: 0.6 });
    const steelH = new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.5, metalness: 0.4 });
    const blk = mk(w, h * 0.78, d, woodB, 0, h * 0.40, 0);
    blk.rotation.x = -0.32;
    g.add(blk);
    for (let i = 0; i < 5; i++) {
      const hx = -w * 0.32 + (i * w * 0.64) / 4;
      const k = mk(16, Math.max(60, h * 0.34), 20, steelH, hx, h * 0.86, -d * 0.16);
      k.rotation.x = -0.32;
      g.add(k);
    }
  } else if (el.appliance === 'keyboard') {
    // S243: klawiatura biurkowa (440×22×140) — klinowaty korpus (przód 8,5 mm, tył 15 mm),
    // 6 rzędów fazowanych keycapów (~81 klawiszy: spacja 5u, Enter 3u, Shift 2u), ciemny plastik + jasne keycapy, LED z przodu.
    const W = Math.max(120, w), D = Math.max(60, d), H = Math.max(10, h);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.55, metalness: 0.12 });
    const keyMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.5, metalness: 0.02 });
    const modMat = new THREE.MeshStandardMaterial({ color: 0xcfd3d8, roughness: 0.5, metalness: 0.04 });
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x4aa8e8, emissiveIntensity: 0.55, roughness: 0.4 });
    // Korpus: profil klinowy w płaszczyźnie (z, y), wyciągnięty na szerokość X (przód = +z, nisko; tył = −z, wysoko).
    const yF = Math.min(8.5, H * 0.4), yB = Math.min(15, H * 0.68);
    const shp = new THREE.Shape();
    shp.moveTo(-D / 2 + 2, 1); shp.lineTo(D / 2 - 2, 1); shp.lineTo(D / 2 - 2, yF); shp.lineTo(-D / 2 + 2, yB); shp.closePath();
    const cw = Math.max(10, W - 8);
    const caseGeo = new THREE.ExtrudeGeometry(shp, { depth: cw, steps: 1, bevelEnabled: true, bevelThickness: 1.2, bevelSize: 1.0, bevelSegments: 2 });
    caseGeo.rotateY(-Math.PI / 2); // kształt (x=depth) → z, wyciągnięcie → x; przód (niski) na +z
    caseGeo.translate(cw / 2, 0, 0);
    caseGeo.computeBoundingBox();
    const caseMesh = new THREE.Mesh(caseGeo, baseMat);
    caseMesh.castShadow = true; caseMesh.receiveShadow = true;
    g.add(caseMesh);
    // Pokrywa decku (płytka, ciemniejsza) + podświetlenie LED pod przednią krawędzią
    const led = mk(Math.max(40, W - 90), 1.4, 2.2, ledMat, 0, yF + 1.5, D / 2 - 4.4);
    g.add(led);
    const deckY = (zz) => yF + ((D / 2 - zz) / D) * (yB - yF);
    // Wspólna geometria keycapa: zaokrąglony prostokąt 1×1 z fazą (bevel), skala na szerokość/głębokość klawisza.
    const capShape = new THREE.Shape();
    const cr = 0.14;
    capShape.moveTo(-0.5 + cr, -0.5); capShape.lineTo(0.5 - cr, -0.5);
    capShape.absarc(0.5 - cr, -0.5 + cr, cr, -Math.PI / 2, 0, false);
    capShape.lineTo(0.5, 0.5 - cr); capShape.absarc(0.5 - cr, 0.5 - cr, cr, 0, Math.PI / 2, false);
    capShape.lineTo(-0.5 + cr, 0.5); capShape.absarc(-0.5 + cr, 0.5 - cr, cr, Math.PI / 2, Math.PI, false);
    capShape.lineTo(-0.5, -0.5 + cr); capShape.absarc(-0.5 + cr, -0.5 + cr, cr, Math.PI, Math.PI * 1.5, false);
    const capGeo = new THREE.ExtrudeGeometry(capShape, { depth: 0.78, steps: 1, curveSegments: 2, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 1 });
    capGeo.rotateX(-Math.PI / 2); // głębokość → +Y, kształt XY → XZ
    capGeo.translate(0, 0.04, 0);
    // 6 rzędów po 15 jednostek (81 klawiszy): szerokie klawisze = modyfikatory (spacja 5u, Enter 3u, Shift 2u)
    const rowsDef = [
      new Array(15).fill(1),
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1],
      [1, 1, 1, 1, 5, 1, 1, 1, 1, 1, 1]
    ];
    const innerW = W - 32, innerD = D - 22, cols = 15, u = innerW / cols, rowStep = innerD / rowsDef.length;
    const gapX = 3.2, gapZ = 4.0, keyH = 5.2;
    rowsDef.forEach((row, ri) => {
      const zc = -D / 2 + 11 + (ri + 0.5) * rowStep;
      const deckTop = deckY(zc) + 1.0; // liga z fazą korpusu
      let cell = 0;
      row.forEach((ku) => {
        const kw = ku * u - gapX, kd = rowStep - gapZ;
        const xc = -innerW / 2 + (cell + ku / 2) * u;
        const cap = new THREE.Mesh(capGeo, ku >= 2 ? modMat : keyMat);
        cap.scale.set(kw, keyH / 0.78, kd);
        cap.position.set(xc, deckTop + 0.1, zc);
        cap.castShadow = true; cap.receiveShadow = true;
        cap.userData.keycap = true;
        if (ku >= 5) cap.userData.keyKind = 'space'; else if (ku >= 3) cap.userData.keyKind = 'enter'; else if (ku >= 2) cap.userData.keyKind = 'shift';
        g.add(cap);
        cell += ku;
      });
    });
  } else if (el.appliance === 'mouse') {
    // S243: myszka ergonomiczna (70×32×105) — owalna podstawa, elipsoidalny korpus + garb pod dłoń (połysk roughness 0.35),
    // wypukłe przyciski L/P, kółko scrolla z rowkami i stalową piastą, przycisk DPI; ciemny plastik.
    const W = Math.max(40, w), D = Math.max(60, d), H = Math.max(16, h);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.35, metalness: 0.12 });
    const topMat = new THREE.MeshStandardMaterial({ color: 0x40454d, roughness: 0.35, metalness: 0.12 });
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.6, metalness: 0.08 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.8, metalness: 0.05 });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.3, metalness: 0.85 });
    const addM = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); return mesh; };
    const ellipsoid = (rx, ry, rz, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mat); m.scale.set(rx, ry, rz); m.position.set(x, y, z); return addM(m); };
    // owalna podstawa (skirt) — miękko przechodzi w korpus, bez prostokątnej płyty
    const baseRy = Math.min(3.4, H * 0.11);
    ellipsoid(W * 0.45, baseRy, D * 0.46, baseMat, 0, baseRy, 0);
    // korpus: elipsoida-dłoń (dół na y=0) + garb pod dłoń z tyłu
    const rx = W * 0.46, ry = H * 0.42, rz = D * 0.47, cy = ry;
    const body = ellipsoid(rx, ry, rz, bodyMat, 0, cy, 0);
    body.userData.mouseBody = true;
    ellipsoid(W * 0.38, H * 0.30, D * 0.26, bodyMat, 0, H * 0.58, -D * 0.16);
    const surfY = (x, z) => { const qx = x / rx, qz = z / rz; return cy + ry * Math.sqrt(Math.max(0, 1 - qx * qx - qz * qz)); };
    // Przyciski L/P: wypukłe panele osadzone w korpusie, z odstępem na kółko
    for (const sx of [-1, 1]) {
      const bx = sx * W * 0.25, bz = D * 0.18, bry = Math.max(2.4, H * 0.10);
      const btn = ellipsoid(W * 0.215, bry, D * 0.21, topMat, bx, surfY(bx, bz) + bry * 0.35, bz);
      btn.userData.mouseButton = sx < 0 ? 'left' : 'right';
    }
    // Kółko scrolla (oś X): guma + stalowa piasta + 5 rowków
    const wz = D * 0.145, wr = Math.max(4, H * 0.155), wy = surfY(0, wz) - wr * 0.12;
    const wheel = addM(new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, W * 0.115, 20), wheelMat));
    wheel.rotation.z = Math.PI / 2; wheel.position.set(0, wy, wz); wheel.userData.mouseWheel = true;
    const hub = addM(new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.55, wr * 0.55, W * 0.13, 16), hubMat));
    hub.rotation.z = Math.PI / 2; hub.position.set(0, wy, wz);
    for (let i = -2; i <= 2; i++) {
      const ridge = addM(new THREE.Mesh(new THREE.BoxGeometry(W * 0.10, Math.max(1, wr * 0.12), Math.max(1.2, wr * 0.34)), wheelMat));
      ridge.position.set(0, wy + Math.sin(i * 0.55) * wr * 0.9, wz + Math.cos(i * 0.55) * wr * 0.9);
      ridge.rotation.x = i * 0.55;
    }
    // Przycisk DPI za kółkiem (płaski pill na grzbiecie)
    const dpiZ = -D * 0.055, dpiH = 2.0;
    const dpi = addM(new THREE.Mesh(roundedBoxGeometry(Math.max(6, W * 0.12), dpiH, Math.max(8, D * 0.09), 2, 1), topMat));
    dpi.position.set(0, surfY(0, dpiZ) + dpiH * 0.25, dpiZ);
  } else if (el.appliance === 'pilot') {
    buildPilot(el, g, roundedBoxGeometry, cyl);
  } else if (el.appliance === 'hoodbuilt') {
    // S199: okap podszafkowy ~62 mm — S610: do zabudowy, korpus schowany za frontem szafki; od dołu widać tylko pochłaniacz z siatką filtrów i lampki (bez rury/tunelu).
    const bodyM = new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.85, roughness: 0.35 }), dkM = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.6, metalness: 0.2 }), grM = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.8, roughness: 0.4 }), lampM = new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffe6b0, emissiveIntensity: 0.35, roughness: 0.5 });
    const hh = Math.min(h, 64), bodyD = Math.max(120, d - 50), zc = -10;
    g.add(mk(w, hh * 0.74, bodyD, bodyM, 0, hh * 0.63, zc)); g.add(mk(w - 16, 5, bodyD - 10, dkM, 0, hh * 0.17, zc));
    const nBars = 6, bw = (w - 60) / nBars - 6;
    for (let i = 0; i < nBars; i++) g.add(mk(bw, 3, bodyD - 40, grM, -w / 2 + 30 + (i + 0.5) * ((w - 60) / nBars), hh * 0.17 - 4, zc));
    for (const sx of [-1, 1]) g.add(mk(40, 3, 40, lampM, sx * (w / 2 - 55), hh * 0.14, zc + bodyD * 0.22));
    g.add(mk(Math.min(220, w * 0.35), 3, 10, dkM, 0, hh * 0.12, zc + bodyD / 2 - 22));
  } else if (el.appliance === 'hood-island') {
    // S236: okap wyspowy (sufitowy) — korpus z filtrem, komin do sufitu i 4 linki montażowe.
    const bodyM = new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.85, roughness: 0.3 });
    const dkM = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.55, metalness: 0.25 });
    const grM = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.8, roughness: 0.4 });
    const ledM = new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffe6b0, emissiveIntensity: 0.7, roughness: 0.5 });
    const canopyH = Math.min(Math.max(70, h * 0.14), 140);
    g.add(mk(w, canopyH, d, bodyM, 0, canopyH / 2, 0));
    g.add(mk(w - 30, 10, d - 30, dkM, 0, 6, 0));
    g.add(mk(w * 0.55, 6, 8, ledM, 0, 2, d * 0.28));
    const grN = 6, grW = (w - 60) / grN - 4;
    for (let i = 0; i < grN; i++) g.add(mk(grW, 4, d * 0.7, grM, -w / 2 + 30 + (i + 0.5) * ((w - 60) / grN), 15, 0));
    const chimH = Math.max(0, h - canopyH);
    if (chimH > 0) {
      g.add(mk(w * 0.34, chimH, d * 0.42, bodyM, 0, canopyH + chimH / 2, 0));
      const rodX = w / 2 - 45, rodZ = d / 2 - 45, rodR = Math.max(4, Math.min(8, w * 0.006));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(rodR, chimH, dkM, sx * rodX, canopyH + chimH / 2, sz * rodZ, 'y'));
    }
    g.add(mk(w * 0.28, 12, 6, dkM, w * 0.28, canopyH * 0.62, d / 2 + 3));
  } else if (el.appliance === 'hoker') {
    // S236: hoker barowy (prosty model 3D) — tapicerowane siedzisko, 4 metalowe nogi, podnóżek, niskie oparcie.
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x8a6540, roughness: 0.55, metalness: 0.05 });
    const seatM = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.72 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xc3c9cf, metalness: 0.85, roughness: 0.3 });
    const seatTop = Math.min(h - 200, Math.max(560, h * 0.72));
    const seatT = Math.max(36, seatTop * 0.07);
    const legR = Math.min(16, Math.max(10, w * 0.035));
    const inset = Math.min(70, w * 0.2);
    const seat = new THREE.Mesh(roundedBoxGeometry(w, seatT, d, 40, 3), seatM);
    seat.position.set(0, seatTop - seatT / 2, 0);
    seat.castShadow = true; seat.receiveShadow = true; g.add(seat);
    g.add(mk(w * 0.9, 18, d * 0.9, woodDark, 0, seatTop - seatT - 9, 0));
    const legH = Math.max(120, seatTop - seatT - 15);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(legR, legR * 0.8, legH, 12), metal);
      leg.position.set(sx * (w / 2 - inset), legH / 2, sz * (d / 2 - inset));
      leg.castShadow = true; leg.receiveShadow = true; g.add(leg);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 0.27, 11, 8, 28), metal);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, Math.max(150, seatTop * 0.3), 0);
    ring.castShadow = true; g.add(ring);
    const backH = Math.max(140, h - seatTop);
    g.add(mk(w * 0.72, backH * 0.55, 26, woodDark, 0, seatTop + backH * 0.3, -d / 2 + inset * 0.6));
    for (const sx of [-1, 1]) g.add(cyl(10, backH * 0.62, woodDark, sx * (w * 0.32), seatTop + backH * 0.31, -d / 2 + inset * 0.6, 'y'));
  } else if (el.appliance === 'wcbrush') {
    // Szczotka do WC w pojemniku: ceramiczny/steel pojemnik, trzonek, główka
    const bodyM = new THREE.MeshStandardMaterial({ color: 0xeef0f2, roughness: 0.35, metalness: 0.05 });
    const brM = new THREE.MeshStandardMaterial({ color: 0x4b5560, roughness: 0.6, metalness: 0.1 });
    const dkM = new THREE.MeshStandardMaterial({ color: 0x2e343b, roughness: 0.8 });
    const r = Math.min(w, d) * 0.42, ph = h * 0.44;
    g.add(cyl(r, ph, bodyM, 0, ph / 2, 0, 'y'));
    g.add(cyl(r * 0.92, 6, dkM, 0, ph - 2, 0, 'y'));
    g.add(cyl(r * 0.24, h * 0.58, brM, 0, ph + h * 0.29 + 8, 0, 'y'));
    g.add(cyl(r * 0.42, 22, dkM, 0, h - 11, 0, 'y'));
  } else if (el.appliance === 'monstera') {
    // S276: monstera doniczkowa (proceduralna, uwaga 20261225-131510-515a) - zamiast kanciastego GLB:
    // ceramiczna donica z podstawka, pnie, duze sercowate liscie z nacieciami i zroznicowana zielen.
    const potMat = new THREE.MeshStandardMaterial({ color: 0xdcd5c7, roughness: 0.72, metalness: 0.02 });
    const potRimMat = new THREE.MeshStandardMaterial({ color: 0xbfb7a8, roughness: 0.78, metalness: 0.02 });
    const soil = new THREE.MeshStandardMaterial({ color: 0x352a20, roughness: 0.98, metalness: 0.0 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3d6a36, roughness: 0.82, metalness: 0.0 });
    const leafMats = [0x2c7a3a, 0x378c45, 0x449a52, 0x2a6f36, 0x4fa65c].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.56, metalness: 0.02, side: THREE.DoubleSide }));
    const sp = Math.max(300, Math.min(w || 1000, d || 1000));
    const H = Math.max(350, h || 1000);
    const potR = sp * 0.135, potH = H * 0.27;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(potR, potR * 0.74, potH, 28), potMat);
    pot.position.y = potH / 2; pot.castShadow = true; pot.receiveShadow = true; g.add(pot);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(potR * 0.99, potR * 0.07, 10, 30), potRimMat);
    rim.rotation.x = Math.PI / 2; rim.position.y = potH; rim.castShadow = true; g.add(rim);
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(potR * 0.80, potR * 0.74, 18, 28), potRimMat);
    saucer.position.y = 9; saucer.castShadow = true; g.add(saucer);
    const soilTop = new THREE.Mesh(new THREE.CylinderGeometry(potR * 0.93, potR * 0.93, 8, 28), soil);
    soilTop.position.y = potH - 6; g.add(soilTop);
    // lisc: sercowaty obrys z 3 nacieciami po kazdej stronie (monstera)
    const leafGeometry = (len, wid) => {
      const side = [[0.02, 0.00], [0.34, 0.08], [0.50, 0.20], [0.48, 0.28], [0.15, 0.30], [0.52, 0.40], [0.50, 0.49], [0.12, 0.51], [0.46, 0.62], [0.40, 0.71], [0.09, 0.72], [0.30, 0.84], [0.18, 0.91], [0.05, 0.92], [0.0, 1.0]];
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      side.forEach(([x, y]) => s.lineTo(x * wid, y * len));
      for (let i = side.length - 2; i >= 0; i--) { const [x, y] = side[i]; s.lineTo(-x * wid, y * len); }
      s.lineTo(0, 0);
      const geo = new THREE.ShapeGeometry(s, 4);
      geo.computeVertexNormals();
      return geo;
    };
    const stemSeg = (a, b, r0, r1) => {
      const d = new THREE.Vector3().subVectors(b, a);
      const L = Math.max(10, d.length());
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, L, 8), stemMat);
      m.position.copy(a).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      m.castShadow = true; g.add(m);
    };
    const nStems = 9;
    for (let i = 0; i < nStems; i++) {
      const a = i * 2.399 + 0.45;
      const ring = 0.35 + 0.65 * ((i % 4) / 3);
      const hFrac = 0.58 + 0.38 * (0.5 + 0.5 * Math.sin(i * 1.9));
      const tipR = sp * 0.29 * ring;
      const tipX = Math.cos(a) * tipR, tipZ = Math.sin(a) * tipR;
      const tipY = potH + (H - potH) * hFrac;
      const base = new THREE.Vector3(Math.cos(a) * potR * 0.16, potH - 12, Math.sin(a) * potR * 0.16);
      const mid = new THREE.Vector3(tipX * 0.42, potH + (tipY - potH) * 0.62, tipZ * 0.42);
      const tip = new THREE.Vector3(tipX, tipY, tipZ);
      stemSeg(base, mid, 11 * sp / 1000, 8 * sp / 1000);
      stemSeg(mid, tip, 8 * sp / 1000, 5.5 * sp / 1000);
      const len = H * (0.29 + 0.07 * (i % 3)) * (0.86 + 0.16 * (sp / 1000));
      const wid = len * 0.68;
      const leaf = new THREE.Mesh(leafGeometry(len, wid), leafMats[i % leafMats.length]);
      leaf.position.copy(tip);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = -a + Math.PI / 2 + (i % 2 ? 0.35 : -0.25);
      leaf.rotation.x = -Math.PI / 2 + 0.42 + 0.22 * ((i % 3) - 1);
      leaf.rotation.z = (i % 2 ? 0.12 : -0.1);
      leaf.castShadow = true; leaf.receiveShadow = true;
      g.add(leaf);
      // ogonek liscia (krotki odcinek do nasady blaszki)
      const petiole = new THREE.Mesh(new THREE.CylinderGeometry(4.5 * sp / 1000, 6 * sp / 1000, len * 0.16, 8), stemMat);
      petiole.position.copy(tip).add(new THREE.Vector3(0, len * 0.05, 0));
      petiole.rotation.x = 0.4;
      petiole.castShadow = true; g.add(petiole);
    }
  } else if (el.appliance === 'cargo-basket') {
    // Kosz druciany systemu cargo (wysuwany z frontem): pręty narożne, obwody góra/dół, dno z poprzeczek.
    // S157: Maxima (cargoTiers=2) — pośredni obwód z poprzeczkami (2 poziomy kosza).
    const tb = 8, hw2 = w / 2, hh2 = h / 2, hd2 = d / 2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mk(tb, h, tb, wireMat, sx * hw2, 0, sz * hd2));
    const tiers = Math.max(1, Math.min(3, Math.round(Number(el.cargoTiers) || 1)));
    const frameCount = tiers <= 1 ? 2 : tiers + 1;
    const frameYs = [];
    for (let ti = 0; ti < frameCount; ti++) frameYs.push(-hh2 + tb / 2 + (ti * (h - tb)) / Math.max(1, frameCount - 1));
    frameYs.forEach((yy) => {
      g.add(mk(w, tb, tb, wireMat, 0, yy, -hd2)); g.add(mk(w, tb, tb, wireMat, 0, yy, hd2));
      g.add(mk(tb, tb, d, wireMat, -hw2, yy, 0)); g.add(mk(tb, tb, d, wireMat, hw2, yy, 0));
      for (let i = 1; i <= 5; i++) g.add(mk(w, 6, 6, wireMat, 0, yy, -hd2 + (d * i) / 6));
    });
    for (let i = 1; i <= 4; i++) { const x = -hw2 + (w * i) / 5; g.add(mk(5, h, 5, wireMat, x, 0, hd2)); g.add(mk(5, h, 5, wireMat, x, 0, -hd2)); }
  } else if (el.appliance === 'carousel' || el.appliance === 'lemans' || el.appliance === 'magic-corner' || el.appliance === 'magic-front') {
    addCornerMechanism900(g, el, { addM, wireMat, postMat, w, h, d });
  } else if (el.appliance === 'lemans2') {
    // S277: LeMans II (Blum) — 2 poziomy koszy na ramionach; 2 osie: obrót ~90° wokół słupka (origin) + wysuw teleskopowy (mechTravel).
    const hh = Math.max(200, h), bw = Math.max(200, w), bd = Math.max(200, d);
    const sideSign = el.mechHingeSide === 'right' ? -1 : 1; // kosze zamknięte po stronie narożnika
    const ox = sideSign * 420, oz = 70; // środek kosza względem słupka (obrót ~90° przenosi kosz w strefę skrzydła)
    const post = addM(new THREE.CylinderGeometry(18, 18, hh, 20), postMat, 0, 0, 0);
    post.userData.lemansPost = true; post.userData.isHardware = true;
    const levels = [-hh * 0.24, hh * 0.24];
    levels.forEach((yy, li) => {
      addM(new THREE.BoxGeometry(Math.abs(ox), 18, 24), postMat, ox / 2, yy - 58, 10);
      addM(new THREE.BoxGeometry(18, 18, Math.abs(oz)), postMat, ox, yy - 58, oz / 2);
      const floor = addWireBasket(addM, wireMat, ox, yy, oz, bw, bd, 96);
      floor.userData.lemansBasket = li + 1;
    });
  } else if (el.appliance === 'magic2-rear') {
    // S277: Magic Corner II — kosz tylny (strona narożnika) na obrotowym ramieniu; obrót ~90° + wysuw na wspólnej prowadnicy.
    const hh = Math.max(200, h), bw = Math.max(200, w), bd = Math.max(200, d);
    const sideSign = el.mechHingeSide === 'right' ? -1 : 1;
    const ox = sideSign * 400, oz = 60;
    const post = addM(new THREE.CylinderGeometry(18, 18, hh, 20), postMat, 0, 0, 0);
    post.userData.magicPost = true; post.userData.isHardware = true;
    const levels = [-hh * 0.24, hh * 0.24];
    levels.forEach((yy, li) => {
      addM(new THREE.BoxGeometry(Math.abs(ox), 18, 24), postMat, ox / 2, yy - 58, 8);
      addM(new THREE.BoxGeometry(18, 18, Math.abs(oz)), postMat, ox, yy - 58, oz / 2);
      const floor = addWireBasket(addM, wireMat, ox, yy, oz, bw, bd, 96);
      floor.userData.magicBasket = li + 1;
    });
  } else if (el.appliance === 'magic2-front') {
    // S277: Magic Corner II — kosz przedni (za skrzydłem) na prowadnicy teleskopowej (wysuw wprost w +z, cargoTravel).
    const hh = Math.max(200, h), bw = Math.max(200, w), bd = Math.max(200, d);
    const levels = [-hh * 0.24, hh * 0.24];
    levels.forEach((yy, li) => {
      const floor = addWireBasket(addM, wireMat, 0, yy, 0, bw, bd, 96);
      floor.userData.magicBasket = li + 1;
      for (const sx of [-1, 1]) addM(new THREE.BoxGeometry(12, 20, bd), postMat, sx * (bw / 2 + 8), yy - 56, 0);
    });
  } else if (el.appliance === 'dishwasher') {
    // Zmywarka do zabudowy: wpuszczony korpus, front meblowy ~600x720, panel sterowania u góry, listwa cokołowa ~100 mm
    const body = new THREE.MeshStandardMaterial({ color: 0x6f757c, metalness: 0.55, roughness: 0.45 });
    const dwFrontMat = (el.frontMaterial || el.mat || el.materialId) ? materialFor({ materialId: el.frontMaterial || el.mat || el.materialId, grain: el.grain || 0, finish: el.finish || null, width: w, height: Math.max(100, h * 0.84) }) : null; // S372: front meblowy w materiale kuchni
    const front = (dwFrontMat && dwFrontMat.name && dwFrontMat.name !== 'default') ? dwFrontMat : new THREE.MeshStandardMaterial({ color: 0xeef0f2, roughness: 0.45, metalness: 0.08 });
    const plinthM = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.6, metalness: 0.15 });
    const plinth = Math.min(100, h * 0.16);
    const fh = h - plinth;
    g.add(mk(w - 14, fh - 10, d - 40, body, 0, plinth + (fh - 10) / 2, -18)); // korpus wpuszczony w szafkę
    g.add(mk(w - 4, fh, 18, front, 0, plinth + fh / 2, d / 2 - 9)); // front 600 x 720
    g.add(mk(w - 24, 64, 6, darkSteel, 0, h - 42, d / 2 + 1)); // panel sterowania na górze
    g.add(mk(86, 26, 4, glass, w / 2 - 110, h - 42, d / 2 + 5)); // wyświetlacz
    for (const kx of [w / 2 - 45, w / 2 - 20]) g.add(cyl(7, 6, steel, kx, h - 42, d / 2 + 5, 'z'));
    // S372: bezuchwytowe — gola/gola-brass: cienki profil na krawędzi; push/none: bez listwy.
    if (el.handleModel === 'gola' || el.handleModel === 'gola-brass' || /^gola/i.test(String(el.handleModel || ''))) { const hmMat = new THREE.MeshStandardMaterial({ color: /brass/i.test(String(el.handleModel)) ? 0xc9a24a : 0x23262b, metalness: 0.6, roughness: 0.35 }); g.add(mk(w - 80, 10, 16, hmMat, 0, h - plinth - 8, d / 2 + 8)); } else if (el.handleModel !== 'push' && el.handleModel !== 'none') g.add(mk(w - 110, 16, 22, steel, 0, h - plinth - 20, d / 2 + 13)); // uchwyt poziomy
    g.add(mk(w - 8, plinth - 4, 16, plinthM, 0, plinth / 2, d / 2 - 44)); // listwa cokołowa (cofnięta)
  } else if (el.appliance === 'microwave') {
    // Mikrofala (front ~490x290): korpus, drzwi z szybą i ramką, panel sterowania z prawej, uchwyt
    const body = new THREE.MeshStandardMaterial({ color: 0x2c3036, metalness: 0.35, roughness: 0.45 });
    const frame = new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.4, roughness: 0.3 });
    g.add(mk(w - 30, h - 10, d - 20, body, 0, h / 2, -12)); // korpus
    g.add(mk(w - 4, h - 2, 12, frame, 0, h / 2, d / 2 - 6)); // front
    const doorW = w * 0.62;
    g.add(mk(doorW, h - 44, 4, glass, -w / 2 + 18 + doorW / 2, h / 2 + 4, d / 2 + 2)); // szyba
    g.add(mk(doorW, 10, 6, darkSteel, -w / 2 + 18 + doorW / 2, h - 20, d / 2 + 4)); // ramka góra
    g.add(mk(doorW, 10, 6, darkSteel, -w / 2 + 18 + doorW / 2, 16, d / 2 + 4)); // ramka dół
    g.add(mk(18, h - 40, 16, steel, -w / 2 + 18 + doorW + 12, h / 2, d / 2 + 10)); // uchwyt pionowy
    const px = w / 2 - 70;
    g.add(mk(96, 58, 5, new THREE.MeshStandardMaterial({ color: 0x1b1e22, emissive: 0xa8703c, emissiveIntensity: 0.5, roughness: 0.35, metalness: 0.3 }), px, h - 56, d / 2 + 1)); // S385: podświetlany display panelu
    for (let i = 0; i < 3; i++) g.add(mk(80, 22, 5, steel, px, h / 2 - i * 34, d / 2 + 1)); // przyciski
    g.add(cyl(20, 14, darkSteel, px, 46, d / 2 + 7, 'z')); // pokrętło
  } else if (el.appliance === 'warmer') {
    // S229: podgrzewacz do zabudowy (np. 595×141): stalowy front, ciemna szyba, uchwyt poziomy, pokrętło
    const bodyW = new THREE.MeshStandardMaterial({ color: 0x2c3036, metalness: 0.35, roughness: 0.45 });
    g.add(mk(w - 24, h - 8, d - 24, bodyW, 0, h / 2, -12)); // korpus w niszy
    g.add(mk(w - 4, h - 2, 12, steel, 0, h / 2, d / 2 - 6)); // front stalowy
    g.add(mk(w * 0.56, Math.max(10, h - 48), 4, glass, -w * 0.12, h / 2 + 4, d / 2 + 2)); // ciemna szyba
    g.add(mk(w - 110, 14, 20, darkSteel, 0, h - 34, d / 2 + 12)); // uchwyt poziomy
    g.add(cyl(11, 8, darkSteel, w / 2 - 46, h / 2, d / 2 + 8, 'z')); // pokrętło
    g.add(mk(54, 12, 4, glass, w / 2 - 46, h - 24, d / 2 + 3)); // wskaźnik
  } else if (el.appliance === 'fridgebuilt') {
    // Lodówka do zabudowy: fronty meblowe w materiale kuchni (materialId / frontMaterial / mat),
    // ciemny korpus wpuszczony w niszę (nie prześwituje bielą w szczelinach), szczeliny 4 mm, uchwyty poziome.
    // Poza kuchnią (brak materiału) — dotychczasowy wygląd: dół biały, góra dąb.
    const oak = new THREE.MeshStandardMaterial({ color: 0xc9a06a, roughness: 0.7, metalness: 0.02 });
    const frontSrc = { materialId: el.frontMaterial || el.mat || el.materialId || null, grain: el.grain || 0, width: w, height: h, finish: el.finish || null };
    const frontMat = materialFor(frontSrc);
    const hasFrontMat = !!(frontSrc.materialId && frontMat && frontMat.name && frontMat.name !== 'default');
    const lowerMat = hasFrontMat ? frontMat : white;
    const upperMat = hasFrontMat ? frontMat : oak;
    const body = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.65, metalness: 0.25 });
    const gapM = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.85 });
    const reveal = 4;
    const seam = 4;
    // S305: zamrażalnik na dole (mniejsze skrzydło ~36%), chłodziarka u góry (~64%).
    const lowerH = Math.round((h - seam) * 0.36), upperH = h - seam - lowerH;
    const frontT = 18;
    const zF = d / 2 - frontT / 2;
    // S244e: przy wnętrzu (fridgeInterior) ciemny korpus i cień szczeliny są pomijane - inaczej zasłaniałyby jasną komorę;
    // obudowa meblowa (boki/tył/góra niszy) i tak otacza lodówkę, a komora rysuje własne ścianki.
    if (!el.fridgeInterior) {
      g.add(mk(w - 24, h - 12, d - 30, body, 0, h / 2, -16)); // ciemny korpus w niszy
      g.add(mk(w - 6, seam + 2, 14, gapM, 0, lowerH + seam / 2, zF - 6)); // cień szczeliny między frontami
    }
    // S244: fronty lodówki w stylu kuchni (shaker/milled) - grupa frontu zamiast płaskiej płyty.
    const upH = h - reveal - (lowerH + seam), upY = lowerH + seam + upH / 2;
    const fridgeFront = (fw, fh, cy, mat) => {
      const grp = (el.frontStyle && el.frontStyle !== 'flat') ? styledFrontGroup({ width: fw, height: fh, thickness: frontT, frontStyle: el.frontStyle, frontProfile: el.frontProfile }, mat) : null;
      if (grp) { grp.position.set(0, cy, zF); g.add(grp); return; }
      g.add(mk(fw, fh, frontT, mat, 0, cy, zF));
    };
    // S244d: noFronts - fronty są osobnymi elementami 'door' (otwierają się po dwukliku); deko rysuje wtedy tylko ciemny korpus i cień szczeliny.
    // S244e: fridgeInterior - za skrzydłami widoczne wnętrze lodówki (jasna komora, półki, szuflady, lampka) zamiast płaskich frontów.
    const frNoFronts = !!el.noFronts || !!el.fridgeInterior;
    if (!frNoFronts) fridgeFront(w - 8, lowerH - reveal, reveal + (lowerH - reveal) / 2, lowerMat); // front dolny (zamrażalnik)
    if (!frNoFronts) fridgeFront(w - 8, upH, upY, upperMat); // front górny (chłodziarka)
    if (!frNoFronts && el.handleModel === 'knob-black') {
      // S244: czarne gałki (jak w kuchni szałwiowej) zamiast poziomych uchwytów.
      const knobM = new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.45, metalness: 0.3 });
      const kx = -(w - 8) / 2 + 58;
      g.add(cyl(15, 22, knobM, kx, lowerH - 44, d / 2 + 11, 'z'));
      g.add(cyl(15, 22, knobM, kx, lowerH + seam + 44, d / 2 + 11, 'z'));
    } else if (!frNoFronts) {
      const handleW = Math.min(w - 120, 360);
      g.add(mk(handleW, 14, 22, steel, 0, lowerH - 52, d / 2 + 10)); // uchwyt dolny (pod szczeliną)
      g.add(mk(handleW, 14, 22, steel, 0, lowerH + seam + 52, d / 2 + 10)); // uchwyt górny (nad szczeliną)
    }
    if (el.fridgeInterior) {
      // S244e: wnętrze lodówki widoczne po otwarciu skrzydeł.
      // S305: układ dwukomorowy — u dołu zamrażalnik (3 szuflady), u góry chłodziarka (półki + szuflady warzywne).
      const linerM = new THREE.MeshStandardMaterial({ color: 0xeef1f2, roughness: 0.45, metalness: 0.05 });
      const linerDim = new THREE.MeshStandardMaterial({ color: 0xdbe1e4, roughness: 0.5, metalness: 0.05 });
      const shelfM = new THREE.MeshStandardMaterial({ color: 0xdfe9ee, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.6 });
      const binM = new THREE.MeshStandardMaterial({ color: 0xe7edef, roughness: 0.35, metalness: 0.02 });
      const freezerM = new THREE.MeshStandardMaterial({ color: 0xe4e9ed, roughness: 0.4, metalness: 0.02 });
      const freezerDark = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.5, metalness: 0.1 });
      const glowM = new THREE.MeshStandardMaterial({ color: 0xfff4dd, emissive: 0xffd28a, emissiveIntensity: 0.9, roughness: 0.4 });
      const zBack = -d / 2 + 52;
      const inW = w - 64, inH = h - 56;
      // S295: komora i półki na głębokość lodówki (wcześniej 220 mm tylko przy tyle — po otwarciu skrzydeł
      // widać było małą skrzynkę daleko w niszy). Przód komory ~70 mm za frontem skrzydeł.
      const inD = Math.max(220, d - 130);
      g.add(mk(inW, inH, 16, linerM, 0, h / 2, zBack));
      g.add(mk(14, inH, inD, linerDim, -inW / 2 + 7, h / 2, zBack + inD / 2));
      g.add(mk(14, inH, inD, linerDim, inW / 2 - 7, h / 2, zBack + inD / 2));
      g.add(mk(inW, 14, inD, linerDim, 0, h / 2 + inH / 2 - 7, zBack + inD / 2));
      g.add(mk(inW, 14, inD, linerDim, 0, h / 2 - inH / 2 + 7, zBack + inD / 2));
      const zMid = zBack + inD / 2 + 10;
      const shelfW = inW - 30;
      const shelfD = Math.max(120, inD - 40);
      // S305: przegroda między zamrażalnikiem (dół) a chłodziarką (góra) — na wysokości szczeliny skrzydeł.
      const partY = reveal + lowerH;
      g.add(mk(inW - 28, 26, Math.max(100, inD - 24), linerDim, 0, partY, zMid - 10));
      // chłodziarka (górna komora): 3 szklane półki + 2 szuflady warzywne na dnie
      const frBot = partY + 20, frTop = h - 36;
      const frSpan = Math.max(300, frTop - frBot);
      [0.34, 0.56, 0.78].forEach((k) => g.add(mk(shelfW, 10, shelfD, shelfM, 0, Math.round(frBot + frSpan * k), zMid)));
      const binH = Math.max(120, Math.round(frSpan * 0.16));
      const vegD = Math.max(100, shelfD - 30);
      g.add(mk((shelfW - 16) / 2, binH, vegD, binM, -(shelfW + 16) / 4, frBot + binH / 2 + 6, zMid));
      g.add(mk((shelfW - 16) / 2, binH, vegD, binM, (shelfW + 16) / 4, frBot + binH / 2 + 6, zMid));
      g.add(mk(inW - 70, 10, 16, glowM, 0, h - 44, zBack + inD - 30));
      // zamrażalnik (dolna komora): 3 wysuwane szuflady na całą szerokość, ciemne listwy uchwytów
      const fzBot = 14, fzTop = partY - 15;
      const fzN = 3, fzGap = 12;
      const fzH = Math.max(80, (fzTop - fzBot - fzGap * (fzN - 1)) / fzN);
      const drW = inW - 28, drD = Math.max(120, inD - 36);
      const fzFrontZ = zBack + inD - 16;
      const fzCZ = fzFrontZ - drD / 2;
      for (let i = 0; i < fzN; i++) {
        const cy = fzBot + fzH / 2 + i * (fzH + fzGap);
        g.add(mk(drW, fzH, drD, freezerM, 0, cy, fzCZ)); // szuflada zamrażalnika
        g.add(mk(drW - 40, 10, 12, freezerDark, 0, cy + fzH / 2 - 24, fzFrontZ + 4)); // listwa uchwytu szuflady
      }
      g.userData.fridge = { freezerTop: partY, freezerDrawers: fzN, fridgeShelves: 3, fridgeTop: frTop };
    }
  } else if (el.appliance === 'fridge-vent') {
    // S295: kratka wentylacyjna w dolnym pasie obudowy lodówki do zabudowy (wlot powietrza pod lodówkę).
    // Lokalnie: x -w/2..w/2, y -h/2..h/2 (środek w transform), z -d/2..d/2 (przód +z). Rama w materiale kuchni,
    // ciemny kanał cofnięty 8-10 mm i poziome listwy kratki.
    const frontSrc = { materialId: el.frontMaterial || el.mat || el.materialId || null, grain: el.grain || 0, width: w, height: h };
    const frontMat = materialFor(frontSrc);
    const hasFrontMat = !!(frontSrc.materialId && frontMat && frontMat.name && frontMat.name !== 'default');
    const frameM = hasFrontMat ? frontMat : white;
    const ductM = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.85, metalness: 0.05 });
    const slatM = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.55, metalness: 0.35 });
    const fw = Math.min(40, Math.max(18, w * 0.06));
    const fh = Math.min(16, Math.max(8, h * 0.14));
    const openW = Math.max(60, w - 2 * fw), openH = Math.max(12, h - 2 * fh);
    g.add(mk(fw, h, d, frameM, -w / 2 + fw / 2, 0, 0)); // rama: bok lewy
    g.add(mk(fw, h, d, frameM, w / 2 - fw / 2, 0, 0)); // bok prawy
    g.add(mk(openW, fh, d, frameM, 0, h / 2 - fh / 2, 0)); // góra
    g.add(mk(openW, fh, d, frameM, 0, -h / 2 + fh / 2, 0)); // dół
    g.add(mk(openW, openH, 6, ductM, 0, 0, 0)); // ciemny kanał za listwami
    const nS = Math.max(2, Math.round(openH / 14));
    const slatD = Math.max(4, Math.min(10, d - 8));
    const zSlat = d / 2 - 3 - slatD / 2; // listwy cofnięte 3 mm od lica ramy
    for (let i = 0; i < nS; i++) {
      const sy = -openH / 2 + ((i + 0.5) * openH) / nS;
      g.add(mk(openW, Math.max(4, (openH / nS) * 0.45), slatD, slatM, 0, sy, zSlat)); // listwy kratki
    }
  } else if (el.appliance === 'fridge-under') {
    // S238: lodówka podblatowa (600×820×560) — ciemny korpus w szafce, front meblowy 600×714 w materiale kuchni,
    // kratka wentylacyjna 100 mm u dołu i uchwyt poziomy. Lokalnie: y 0..h, z −d/2..d/2 (przód +z).
    const frontSrc = { materialId: el.frontMaterial || el.mat || el.materialId || null, grain: el.grain || 0, width: w, height: h };
    const frontMat = materialFor(frontSrc);
    const hasFrontMat = !!(frontSrc.materialId && frontMat && frontMat.name && frontMat.name !== 'default');
    const doorMat = hasFrontMat ? frontMat : white;
    const body = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.65, metalness: 0.25 });
    const ventM = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.55, metalness: 0.35 });
    const grilleM = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.8 });
    const frontT = 18, ventH = Math.min(100, Math.max(60, h * 0.12)), doorH = Math.min(714, h - ventH - 6);
    const zF = d / 2 - frontT / 2;
    g.add(mk(w - 30, h - 16, d - 36, body, 0, (h - 16) / 2 + 8, -14)); // korpus wpuszczony w szafkę
    g.add(mk(w - 8, doorH, frontT, doorMat, 0, ventH + 3 + doorH / 2, zF)); // drzwi 600×714 w materiale kuchni
    g.add(mk(w - 8, ventH - 4, 14, ventM, 0, (ventH - 4) / 2 + 2, zF)); // kratka wentylacyjna
    for (let i = 0; i < 4; i++) g.add(mk(w - 36, 5, 4, grilleM, 0, 14 + i * Math.max(12, (ventH - 24) / 3), zF + 8)); // szczeliny kratki
    g.add(mk(Math.min(w - 120, 320), 14, 22, steel, 0, ventH + doorH - 46, d / 2 + 8)); // uchwyt poziomy
  } else if (el.appliance === 'waste-bin') {
    // Kosz na śmieci / pojemnik segregacji (wkład wyciągany): korpus, kołnierz, uchwyt.
    // S157: kolor pojemnika z el.binColor (segregacja 2x15 / 3x15); domyślnie stalowy szary.
    const binColor = Number.isFinite(Number(el.binColor)) ? Number(el.binColor) : 0x7d8a94;
    const bin = new THREE.MeshStandardMaterial({ color: binColor, roughness: 0.55, metalness: 0.1 });
    const rim = new THREE.MeshStandardMaterial({ color: 0x9aa6af, roughness: 0.45, metalness: 0.15 });
    const inside = new THREE.MeshStandardMaterial({ color: 0x2d343b, roughness: 0.8 });
    const bh = h * 0.9;
    // S285: korpus kończy się pod kołnierzem (brak nachodzących/„walczących” powierzchni), kołnierz to rama z otworem,
    // a ciemne dno wnętrza jest wpuszczone poniżej górnej krawędzi (koniec z-fightingu w koszu).
    const rimT = 18, rimW = 16;
    g.add(mk(w - 14, bh - rimT - 2, d - 14, bin, 0, (bh - rimT - 2) / 2, 0));
    g.add(mk(w, rimT, rimW, rim, 0, bh - rimT / 2, d / 2 - rimW / 2));
    g.add(mk(w, rimT, rimW, rim, 0, bh - rimT / 2, -d / 2 + rimW / 2));
    g.add(mk(rimW, rimT, d - rimW * 2, rim, -w / 2 + rimW / 2, bh - rimT / 2, 0));
    g.add(mk(rimW, rimT, d - rimW * 2, rim, w / 2 - rimW / 2, bh - rimT / 2, 0));
    g.add(mk(w - rimW * 2, 4, d - rimW * 2, inside, 0, bh - rimT - 2, 0));
    g.add(mk(w * 0.42, 14, 14, rim, 0, bh - 36, d / 2 - 4));
  } else if (el.appliance === 'dish-drainer') {
    // Ociekacz / suszarka do naczyń GTV Basic w szafce pod zlewem (S157).
    // Lokalnie: x −w/2..w/2, y 0..h (dół = dno szafki), z −d/2..d/2: taca + rama z prętów + 2 poziomy prętów.
    const trayMat = new THREE.MeshStandardMaterial({ color: 0xc4c9ce, metalness: 0.85, roughness: 0.3 });
    const barMat = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.88, roughness: 0.32 });
    const trayH = Math.max(10, Math.min(18, h * 0.1));
    g.add(mk(w, trayH, d, trayMat, 0, trayH / 2, 0)); // taca ociekowa
    g.add(mk(w - 18, 4, d - 18, darkSteel, 0, trayH + 1, 0)); // dno tacy
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mk(8, h - trayH, 8, barMat, sx * (w / 2 - 6), trayH + (h - trayH) / 2, sz * (d / 2 - 6)));
    for (const yy of [trayH + 6, h - 8]) {
      g.add(mk(w - 12, 8, 8, barMat, 0, yy, -d / 2 + 6)); g.add(mk(w - 12, 8, 8, barMat, 0, yy, d / 2 - 6));
      g.add(mk(8, 8, d - 12, barMat, -w / 2 + 6, yy, 0)); g.add(mk(8, 8, d - 12, barMat, w / 2 - 6, yy, 0));
    }
    const nBars = Math.max(6, Math.round((w - 40) / 42));
    for (let i = 0; i < nBars; i++) {
      const x = -w / 2 + 22 + (i * (w - 44)) / Math.max(1, nBars - 1);
      g.add(mk(5, 5, d - 24, barMat, x, h - 12, 0));
      if (h > 120) g.add(mk(5, 5, d - 24, barMat, x, trayH + (h - trayH) * 0.55, 0));
    }
    for (const sx of [-1, 1]) g.add(mk(8, 6, Math.min(120, d * 0.35), barMat, sx * (w / 2 - 6), h - 14, 0));
  } else if (el.appliance === 'reling') {
    // Reling kuchenny (S157): poziomy pręt na 2 wspornikach + haczyki w dół (pod szafką wiszącą / na ścianie).
    // Lokalnie: x −w/2..w/2, y 0..h (dół relingu), z −d/2..d/2 (tył = −d/2).
    const chrome = new THREE.MeshStandardMaterial({ color: 0xc3c9cf, metalness: 0.9, roughness: 0.25 });
    const barY = h - 14;
    g.add(cyl(9, w, chrome, 0, barY, 0, 'x')); // pręt główny
    for (const sx of [-1, 1]) {
      g.add(mk(26, 30, 10, chrome, sx * (w / 2 - 40), barY - 2, -d / 2 + 8)); // wspornik
      g.add(cyl(6, 22, chrome, sx * (w / 2 - 40), barY, -d / 2 + 20, 'z')); // łącznik
    }
    const nHooks = Math.max(3, Math.round(w / 110));
    for (let i = 0; i < nHooks; i++) {
      const hx = -w / 2 + 30 + (i * (w - 60)) / Math.max(1, nHooks - 1);
      g.add(cyl(5, Math.max(24, h - 34), chrome, hx, (Math.max(24, h - 34)) / 2 + 10, 4, 'y')); // haczyk w dół
      g.add(cyl(5, 16, chrome, hx, 10, 12, 'z')); // zagięcie haczyka
    }
  } else if (el.appliance === 'table') {
    // Stół jadalniany (proceduralny): blat 38 mm, rama pod blatem, 4 nogi, poprzeczki; ciepły dąb.
    // Origin w środku podstawy (y = 0 to podłoga, blat na y = h).
    const wood = new THREE.MeshStandardMaterial({ color: 0xb98a58, roughness: 0.5, metalness: 0.05 });
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x8a6540, roughness: 0.55, metalness: 0.05 });
    const topT = Math.min(60, Math.max(24, Number(el.topThickness) || 38));
    const legS = Math.min(90, Math.max(50, Math.round(w * 0.05)));
    const legH = Math.max(200, h - topT);
    g.add(mk(w, topT, d, wood, 0, h - topT / 2, 0)); // blat 38 mm
    // krawędź blatu (delikatne podcięcie / fazka pod blatem)
    g.add(mk(w - 36, 10, d - 36, woodDark, 0, h - topT - 5, 0));
    const insetX = Math.min(w / 2 - legS / 2, legS / 2 + Math.max(30, w * 0.06));
    const insetZ = Math.min(d / 2 - legS / 2, legS / 2 + Math.max(30, d * 0.06));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      g.add(mk(legS, legH, legS, woodDark, sx * (w / 2 - insetX), legH / 2, sz * (d / 2 - insetZ))); // nogi
    }
    const apronH = Math.min(80, Math.max(40, legH * 0.12));
    const apronY = legH - apronH / 2;
    const apronT = 20;
    g.add(mk(w - 2 * insetX - legS, apronH, apronT, wood, 0, apronY, d / 2 - insetZ)); // ramy pod blatem (przód/tył)
    g.add(mk(w - 2 * insetX - legS, apronH, apronT, wood, 0, apronY, -(d / 2 - insetZ)));
    g.add(mk(apronT, apronH, d - 2 * insetZ - legS, wood, w / 2 - insetX, apronY, 0)); // ramy boczne
    g.add(mk(apronT, apronH, d - 2 * insetZ - legS, wood, -(w / 2 - insetX), apronY, 0));
    // dolne poprzeczki między nogami (usztywniają stół)
    g.add(mk(w - 2 * insetX - legS, 18, 18, woodDark, 0, legH * 0.28, d / 2 - insetZ));
    g.add(mk(w - 2 * insetX - legS, 18, 18, woodDark, 0, legH * 0.28, -(d / 2 - insetZ)));
  } else if (el.appliance === 'metal-frame') { g.add(buildMetalFrame3D(el)); } else if (el.appliance === 'chair') {
    // S199: nowoczesne krzesło jadalniane - smukłe, lekkie: miękkie siedzisko i oparcie (roundedBox),
    // cienkie, zwężane nogi, bez ciężkich szczebelków. Gabaryty bez zmian (w x d x h).
    const wood = new THREE.MeshStandardMaterial({ color: 0xb98a58, roughness: 0.5, metalness: 0.05 });
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x8a6540, roughness: 0.55, metalness: 0.05 });
    const seatTop = h * 0.52;
    const seatT = Math.max(26, h * 0.034);
    const legR = Math.min(15, Math.max(10, w * 0.03));
    const inset = Math.min(58, w * 0.14);
    const rboxC = (bw, bh, bd, r, mat, x, y, z) => {
      const m = new THREE.Mesh(roundedBoxGeometry(bw, bh, bd, r, 4), mat);
      m.position.set(x, y, z);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
      return m;
    };
    // lekkie, zaokrąglone siedzisko + cienka rama pod nim
    rboxC(w, seatT, d * 0.94, 26, wood, 0, seatTop - seatT / 2, 2);
    g.add(mk(w * 0.82, 12, d * 0.72, woodDark, 0, seatTop - seatT - 6, 0));
    // cztery smukłe, zwężane ku dołowi nogi (tylne podtrzymują oparcie)
    const legTop = seatTop - seatT - 4;
    for (const sx of [-1, 1]) {
      const px = sx * (w / 2 - inset);
      const fl = new THREE.Mesh(new THREE.CylinderGeometry(legR, legR * 0.68, legTop, 12), woodDark);
      fl.position.set(px, legTop / 2, d / 2 - inset); fl.castShadow = true; fl.receiveShadow = true; g.add(fl);
      const rearH = h - 40;
      const rl = new THREE.Mesh(new THREE.CylinderGeometry(legR, legR * 0.68, rearH, 12), woodDark);
      rl.position.set(px, rearH / 2, -d / 2 + inset - 4); rl.castShadow = true; rl.receiveShadow = true; g.add(rl);
    }
    // zaokrąglone, lekko odchylone oparcie (tapicerowany panel na stelażu)
    const backH = Math.max(180, h * 0.30);
    const back = rboxC(w * 0.84, backH, 26, 20, wood, 0, h - backH / 2 - 18, -d / 2 + inset - 6);
    back.rotation.x = -0.08;
    // delikatna poprzeczka stabilizująca z przodu (slim)
    const stY = seatTop * 0.28;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, w - 2 * inset, 10), woodDark);
    bar.rotation.z = Math.PI / 2; bar.position.set(0, stY, d / 2 - inset); bar.castShadow = true; g.add(bar);
  } else if (el.appliance === 'towel-rail') {
    // Wieszak na ręczniki: stalowy drążek na dwóch wspornikach ściennych + dwa ręczniki przewieszone przez drążek.
    const chrome = new THREE.MeshStandardMaterial({ color: 0xc3c9cf, metalness: 0.9, roughness: 0.25 });
    const towelA = new THREE.MeshStandardMaterial({ color: 0xa9cdd8, roughness: 0.95 });
    const towelA2 = new THREE.MeshStandardMaterial({ color: 0x86b4c4, roughness: 0.95 });
    const towelB = new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.95 });
    const towelB2 = new THREE.MeshStandardMaterial({ color: 0xd6ccb9, roughness: 0.95 });
    const railY = h - 30;
    const backZ = -d / 2;
    g.add(cyl(11, w, chrome, 0, railY, 0, 'x')); // drążek wzdłuż ściany
    for (const sx of [-1, 1]) {
      const bx = sx * (w / 2 - 45);
      const armLen = Math.max(20, d * 0.56);
      g.add(mk(26, 26, armLen, chrome, bx, railY, backZ + armLen / 2)); // wspornik
      g.add(cyl(22, 10, chrome, bx, railY, backZ + 3, 'z')); // tarcza mocująca do ściany
    }
    const towel = (cx, tw, len, mat, bandMat) => {
      const th = 16;
      const topY = railY + 6;
      const botY = Math.max(30, railY - len);
      const faceZ = 30, rearZ = -26;
      // ręcznik przewieszony przez drążek: przednia płachta, krótsza tylna i zagięcie górne
      g.add(mk(tw, topY - botY, th, mat, cx, (topY + botY) / 2, faceZ));
      const rearLen = Math.min(len * 0.82, topY - botY);
      g.add(mk(tw, rearLen, th, mat, cx, topY - rearLen / 2, rearZ));
      g.add(cyl(15, tw, mat, cx, railY + 8, 0, 'x'));
      // pasek kolorystyczny przy dole przedniej płachty
      g.add(mk(tw + 2, 46, th + 2, bandMat, cx, botY + 40, faceZ));
    };
    towel(-w * 0.24, w * 0.34, h * 0.78, towelA, towelA2);
    towel(w * 0.2, w * 0.30, h * 0.66, towelB, towelB2);
  } else if (el.appliance === 'drawer-organizer') {
    // S285: przegródki / wkładka do szuflady (akcesorium): taca z niskim rantem i siatką przegród (6 kieszeni).
    // Lokalnie: x −w/2..w/2, y 0..h, z −d/2..d/2; dół = dno szuflady.
    const trayM = new THREE.MeshStandardMaterial({ color: 0xf0ede8, roughness: 0.55, metalness: 0.02 });
    const divM = new THREE.MeshStandardMaterial({ color: 0xdcd8d0, roughness: 0.6, metalness: 0.02 });
    const bt = 5, wt = 6;
    g.add(mk(w, bt, d, trayM, 0, bt / 2, 0)); // dno wkładki
    g.add(mk(w, h, wt, trayM, 0, h / 2, d / 2 - wt / 2));
    g.add(mk(w, h, wt, trayM, 0, h / 2, -d / 2 + wt / 2));
    g.add(mk(wt, h, d - wt * 2, trayM, -w / 2 + wt / 2, h / 2, 0));
    g.add(mk(wt, h, d - wt * 2, trayM, w / 2 - wt / 2, h / 2, 0));
    const dw = 4;
    for (const sx of [-1, 1]) g.add(mk(dw, h * 0.86, d - wt * 2, divM, sx * w / 3, h * 0.43, 0)); // 2 przegrody wzdłużne (3 kolumny)
    g.add(mk(w - wt * 2, h * 0.86, dw, divM, 0, h * 0.43, 0)); // 1 przegroda poprzeczna (2 rzędy → 6 kieszeni)
  } else if (el.appliance === 'led-strip') {
    // S285: pasek LED nad lustrem (nowoczesna lampa liniowa) — aluminiowy profil + mleczny świecący dyfuzor.
    // Lokalnie: x −w/2..w/2, y 0..h, z −d/2 (ściana), przód +z. Emisja sterowana el.lightOn / porą dnia (isLampGlow).
    const alu = new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.75, roughness: 0.35 });
    const glowM = new THREE.MeshStandardMaterial({ color: 0xfff6e6, emissive: 0xffd79a, emissiveIntensity: 1, roughness: 0.35 });
    const bodyH = Math.max(20, h * 0.44);
    const bodyD = Math.max(16, d * 0.55);
    const backZ = -d / 2;
    g.add(mk(w, bodyH, bodyD, alu, 0, h * 0.5, backZ + bodyD / 2)); // profil aluminiowy
    for (const sx of [-1, 1]) g.add(mk(8, bodyH + 4, bodyD + 2, alu, sx * (w / 2 - 4), h * 0.5, backZ + bodyD / 2)); // zaślepki
    const diff = mk(w - 14, Math.max(10, h * 0.26), 6, glowM, 0, h * 0.5, backZ + bodyD + 2);
    diff.userData.isLampGlow = true;
    g.add(diff); // świecący dyfuzor (pasek LED)
  } else if (el.appliance === 'laundry-basket') {
    // Kosz na pranie (wiklinowy): zwężany kosz, poziome opaski, pionowe pręty, obręcz i wystająca tkanina.
    const wicker = new THREE.MeshStandardMaterial({ color: 0xc9a06a, roughness: 0.8, metalness: 0.02 });
    const wickerDark = new THREE.MeshStandardMaterial({ color: 0xa97f4f, roughness: 0.8, metalness: 0.02 });
    const cloth = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.95 });
    const rTop = Math.min(w, d) / 2;
    const rBot = rTop * 0.8;
    const bodyH = h * 0.8;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, bodyH, 22), wicker);
    body.position.y = bodyH / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
    for (const fy of [bodyH * 0.3, bodyH * 0.6]) { // poziome opaski (splot)
      const rr = rBot + (rTop - rBot) * (fy / bodyH);
      g.add(cyl(rr + 5, 12, wickerDark, 0, fy, 0, 'y'));
    }
    for (let i = 0; i < 10; i++) { // pionowe pręty
      const a = (i / 10) * Math.PI * 2;
      const rr = rTop * 0.86;
      g.add(mk(7, bodyH * 0.9, 7, wickerDark, Math.cos(a) * rr, bodyH * 0.5, Math.sin(a) * rr));
    }
    g.add(cyl(rTop + 8, 16, wickerDark, 0, bodyH + 2, 0, 'y')); // górna obręcz
    g.add(cyl(rTop * 0.82, h * 0.26, cloth, 0, bodyH + h * 0.12, 0, 'y')); // tkanina wystająca górą
  } else if (el.appliance === 'drying-rack') {
    // Suszarka na pranie (rozkładana, w kształcie A): dwie ramy boczne + poziome drążki.
    const metal = new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.85, roughness: 0.35 });
    const legR = 9, rodR = 7;
    const tilt = Math.atan2(d / 2, h);
    const legLen = Math.hypot(d / 2, h);
    const bar = (r, len, x, y, z, rotX, rotZ) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), metal);
      m.position.set(x, y, z);
      if (rotX) m.rotation.x = rotX;
      if (rotZ) m.rotation.z = rotZ;
      m.castShadow = true; m.receiveShadow = true;
      return m;
    };
    for (const sx of [-1, 1]) {
      const fx = sx * (w / 2);
      g.add(bar(legR, legLen, fx, h / 2, d / 4, -tilt, 0)); // noga prawa (stopa +z)
      g.add(bar(legR, legLen, fx, h / 2, -d / 4, tilt, 0)); // noga lewa (stopa −z)
      g.add(cyl(legR, 26, metal, fx, h - 4, 0, 'x')); // zawias górny
      g.add(bar(legR, d * 0.72, fx, h * 0.14, 0, Math.PI / 2, 0)); // poprzeczka dolna ramy
    }
    g.add(cyl(rodR, w, metal, 0, h - 4, 0, 'x')); // górny drążek na całej szerokości
    const levels = [0.32, 0.56, 0.8];
    for (const wing of [-1, 1]) {
      for (const lv of levels) { // drążki na obu skrzydłach
        const y = h * lv;
        const z = wing * (d / 2) * (1 - lv);
        g.add(cyl(rodR, w - 60, metal, 0, y, z, 'x'));
      }
    }
  } else if (el.appliance === 'lift-frame') {
    // Rama stelaża podnoszonego (metal): 2 belki wzdłużne, 2 poprzeczki, żebro środkowe i zawiasy przy zagłówku.
    const frameMetal = new THREE.MeshStandardMaterial({ color: 0x33373d, metalness: 0.75, roughness: 0.4 });
    const hingeMetal = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.85, roughness: 0.3 });
    const railT = 30;
    g.add(mk(railT, h, d, frameMetal, -(w / 2 - railT / 2), 0, 0)); // belka lewa (wzdłuż Z)
    g.add(mk(railT, h, d, frameMetal, (w / 2 - railT / 2), 0, 0)); // belka prawa
    for (const sz of [-1, 1]) g.add(mk(Math.max(40, w - 2 * railT), h * 0.82, railT, frameMetal, 0, 0, sz * (d / 2 - railT / 2))); // poprzeczki
    g.add(mk(Math.max(24, railT * 0.8), h * 0.82, Math.max(40, d - 2 * railT), frameMetal, 0, 0, 0)); // żebro środkowe
    for (const sx of [-1, 1]) {
      g.add(cyl(11, 130, hingeMetal, sx * (w / 2 - 150), 0, -d / 2 + 12, 'x')); // zawias przy zagłówku (oś X)
      g.add(mk(54, h + 8, 70, hingeMetal, sx * (w / 2 - railT / 2), 0, -d / 2 + 48)); // wspornik zawiasu
    }
  } else if (el.appliance === 'gas-lift') {
    // Siłownik gazowy stelaża podnoszonego: geometria jednostkowa 0..1 wzdłuż Y — scene.js skaluje i orientuje
    // grupę między punktem stałym (rama łóżka) a punktem na ruchomej ramie stelaża.
    const tubeM = new THREE.MeshStandardMaterial({ color: 0x1f2226, metalness: 0.55, roughness: 0.35 });
    const rodM = new THREE.MeshStandardMaterial({ color: 0xc6ccd3, metalness: 0.92, roughness: 0.18 });
    const eyeM = new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.6, roughness: 0.4 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 0.58, 14), tubeM); // promień w mm, wysokość 0..1 (skalowana w scene.js)
    body.position.y = 0.31;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(20, 16, 0.06, 14), tubeM);
    neck.position.y = 0.6;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 0.4, 10), rodM);
    rod.position.y = 0.78;
    g.add(body, neck, rod);
    for (const ey of [0.015, 0.985]) {
      // oczko mocujące: płaski walec (oś Y = oś siłownika); wymiary X/Z w mm, wysokość w ułamku długości
      const eyeDisk = new THREE.Mesh(new THREE.CylinderGeometry(23, 23, 0.03, 16), eyeM);
      eyeDisk.position.y = ey;
      g.add(eyeDisk);
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.isHardware = true; } });
  } else if (el.appliance === 'ironing-board') {
    // Deska do prasowania (złożona, stoi pionowo pod ścianą): deska w pokrowcu z zaokrąglonym końcem,
    // złożone nogi z rurek, poprzeczka i stopki.
    const cover = new THREE.MeshStandardMaterial({ color: 0xd7dde2, roughness: 0.9, metalness: 0.0 });
    const coverEdge = new THREE.MeshStandardMaterial({ color: 0xb3bec6, roughness: 0.9, metalness: 0.0 });
    const tubeM = new THREE.MeshStandardMaterial({ color: 0xcfd4d9, metalness: 0.75, roughness: 0.35 });
    const footM = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.6, metalness: 0.2 });
    const bw = Math.min(w * 0.9, 320);
    const bh = Math.min(h * 0.86, 1300);
    const y0 = Math.max(40, h - bh - 70);
    const rad = bw / 2;
    const topY = y0 + bh;
    const capCy = topY - rad;
    const zB = -d * 0.1;
    g.add(mk(bw, bh - rad, 28, cover, 0, y0 + (bh - rad) / 2, zB)); // deska
    g.add(cyl(rad, 28, cover, 0, capCy, zB, 'z')); // zaokrąglony koniec
    g.add(mk(bw * 0.84, (bh - rad) * 0.88, 6, coverEdge, 0, y0 + (bh - rad) * 0.46, zB + 16)); // pokrowiec (jaśniejsza płachta)
    for (const sx of [-1, 1]) {
      g.add(mk(20, bh * 0.72, 20, tubeM, sx * bw * 0.25, y0 + bh * 0.36, zB - 26)); // złożone nogi
    }
    g.add(mk(bw * 0.62, 18, 24, tubeM, 0, y0 + bh * 0.05, zB - 26)); // poprzeczka nóg
    g.add(mk(bw * 0.78, 24, 90, footM, 0, 14, zB - 4)); // stopki
    g.add(mk(bw * 0.34, 16, 34, footM, 0, topY - 8, zB - 12)); // uchwyt
  } else if (el.appliance === 'tire-rack') {
    // Stojak drabinkowy na opony z 4 oponami; rama z materiału mebla (el.materialId — spójna z regałem w garażu).
    const frameMat = materialFor(el);
    const rubber = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.92, metalness: 0.02 });
    const rimM = new THREE.MeshStandardMaterial({ color: 0xb3b8bd, metalness: 0.85, roughness: 0.3 });
    const hubM = new THREE.MeshStandardMaterial({ color: 0x555b62, metalness: 0.7, roughness: 0.4 });
    const postT = 56;
    for (const sx of [-1, 1]) {
      g.add(mk(postT, h, 70, frameMat, sx * (w / 2 - postT / 2), h / 2, 0)); // pion ramy
      g.add(mk(postT, 40, d, frameMat, sx * (w / 2 - postT / 2), 20, 0)); // stopa (wzdłuż Z)
    }
    for (const sy of [20, h - 20]) for (const sz of [-1, 1]) g.add(mk(w - 2 * postT, 40, postT, frameMat, 0, sy, sz * (d / 2 - postT / 2))); // poprzeczki
    g.add(mk(w - 2 * postT, 24, d - 2 * postT, frameMat, 0, 60, 0)); // podstawa pod opony
    const R = Math.min(185, (w - 2 * postT) * 0.4);
    const tubeR = Math.min(75, (d - 2 * postT) * 0.2);
    const step = tubeR * 2 + 70;
    const yFirst = 60 + 12 + tubeR + 4;
    for (let i = 0; i < 4; i++) {
      const ty = yFirst + i * step;
      const tor = new THREE.Mesh(new THREE.TorusGeometry(R, tubeR, 14, 30), rubber);
      tor.rotation.x = Math.PI / 2;
      tor.position.set(0, ty, 0);
      tor.castShadow = true; tor.receiveShadow = true;
      g.add(tor);
      g.add(cyl(R * 0.62, tubeR * 0.72, rimM, 0, ty, 0, 'y')); // felga
      g.add(cyl(R * 0.26, tubeR * 0.92, hubM, 0, ty, 0, 'y')); // piasta
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        g.add(cyl(R * 0.07, tubeR * 1.0, hubM, Math.cos(a) * R * 0.42, ty, Math.sin(a) * R * 0.42, 'y')); // śruby
      }
    }
  } else if (el.appliance === 'tire-rack-ceiling') {
    // S290 (uwagi 20261225-160304-7c64, -160401-b029): stelaż pod sufitem na 1 oponę wysokości — 4 opony w jednym
    // rzędzie (1 poziom), leżące płasko na ramie z ceowników; 4 płyty montażowe + kątowniki do sufitu.
    // Niski profil (180 mm) pozwala zawiesić go nad bramą garażową, ponad panelami otwieranej bramy segmentowej.
    // Lokalnie y=0 to sufit, geometria opada w dół (ujemne Y).
    const steel = new THREE.MeshStandardMaterial({ color: 0x6f757c, metalness: 0.85, roughness: 0.35 });
    const steelDark = new THREE.MeshStandardMaterial({ color: 0x3b4046, metalness: 0.8, roughness: 0.4 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.92, metalness: 0.02 });
    const rimM = new THREE.MeshStandardMaterial({ color: 0xb3b8bd, metalness: 0.85, roughness: 0.3 });
    const hubM = new THREE.MeshStandardMaterial({ color: 0x555b62, metalness: 0.7, roughness: 0.4 });
    const ceilT = 12, railH = 30, crossH = 20;
    const R = 190, tubeR = 62;
    const railY = -(h - railH / 2);              // 2 szyny wzdłuż X — dolny poziom ramy
    const crossY = -(h - railH - crossH / 2);    // poprzeczki pod opony (leżą na szynach)
    const tireY = -(h - railH - crossH) + tubeR; // środek opony leżącej na poprzeczkach
    const railZ = d / 2 - 100;
    const rodBottom = railY + railH / 2;
    const rodH = Math.max(20, -ceilT - rodBottom);
    const rodY = -ceilT - rodH / 2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = sx * (w / 2 - 80), pz = sz * (d / 2 - 80);
      g.add(mk(150, ceilT, 150, steelDark, px, -ceilT / 2, pz)); // płyta montażowa do sufitu
      g.add(mk(50, rodH, 50, steel, px, rodY, pz)); // kątownik/pion wieszający
    }
    for (const sz of [-1, 1]) g.add(mk(w, railH, 60, steel, 0, railY, sz * railZ)); // 2 długie szyny wzdłuż X
    const cols = [-1.5, -0.5, 0.5, 1.5].map((k) => k * 2 * (R + tubeR)); // 4 opony w rzędzie (rozstaw = średnica opony)
    for (const cx of cols) g.add(mk(60, crossH, d - 160, steel, cx, crossY, 0)); // poprzeczki pod opony
    for (const cx of cols) {
      const tor = new THREE.Mesh(new THREE.TorusGeometry(R, tubeR, 14, 30), rubber);
      tor.rotation.x = Math.PI / 2;
      tor.position.set(cx, tireY, 0);
      tor.castShadow = true; tor.receiveShadow = true;
      g.add(tor);
      g.add(cyl(R * 0.62, tubeR * 0.72, rimM, cx, tireY, 0, 'y')); // felga
      g.add(cyl(R * 0.26, tubeR * 0.9, hubM, cx, tireY, 0, 'y')); // piasta
    }
  } else if (el.appliance === 'toys') {
    // Zabawki na podłodze: kolorowe klocki, piłka i wieża z krążków (w granicach w×d×h, dół w y=0)
    const s = Math.max(0.45, Math.min(w / 700, d / 500, h / 320));
    const cols = [0xd8c7ae, 0x4f5b45, 0x7f8a6a, 0x3b3c38, 0xb5643c, 0xb58a5e]; // S421: klocki w palecie (ecru/oliwka/grafit/terakota)
    const mats = cols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.0 }));
    const block = (bw, bh, bd, mat, x, y, z, ry) => {
      const m = mk(bw * s, bh * s, bd * s, mat, x * s, y * s, z * s);
      if (ry) m.rotation.y = ry;
      g.add(m);
      return m;
    };
    block(120, 120, 120, mats[0], -230, 60, 60, 0.25);
    block(100, 100, 100, mats[1], -120, 50, -110, -0.35);
    block(90, 90, 90, mats[2], -190, 165, 10, 0.5);
    block(110, 110, 110, mats[3], 40, 55, -120, 0.15);
    block(80, 80, 80, mats[1], 90, 125, -80, -0.2);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(92 * s, 22, 16), mats[4]);
    ball.position.set(205 * s, 94 * s, 95 * s); ball.castShadow = true; ball.receiveShadow = true; g.add(ball);
    // wieża z krążków (od największego do najmniejszego) + kulka na czubku
    const stackX = -10, stackZ = 140;
    const rings = [[95, 30, mats[2]], [76, 28, mats[0]], [57, 26, mats[1]], [38, 24, mats[3]]];
    let ry = 0;
    rings.forEach(([rr, rrH, mat]) => {
      g.add(cyl(rr * s, rrH * s, mat, stackX * s, (ry + rrH / 2) * s, stackZ * s, 'y'));
      ry += rrH;
    });
    const topBall = new THREE.Mesh(new THREE.SphereGeometry(28 * s, 18, 14), mats[5]);
    topBall.position.set(stackX * s, (ry + 22) * s, stackZ * s); topBall.castShadow = true; topBall.receiveShadow = true; g.add(topBall);
  } else if (el.appliance === 'kidsboard') {
    // Tablica dla dzieci na ścianę (przód +Z): drewniana rama, zielona tablica, kredowe rysunki i półka na kredę
    const frameM = new THREE.MeshStandardMaterial({ color: 0xc9a06a, roughness: 0.6, metalness: 0.0 });
    const boardM = new THREE.MeshStandardMaterial({ color: 0x2f5145, roughness: 0.9, metalness: 0.0 });
    const chalkW = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.9 });
    const chalkP = new THREE.MeshStandardMaterial({ color: 0xf2a7bd, roughness: 0.9 });
    const chalkY = new THREE.MeshStandardMaterial({ color: 0xf5cf5b, roughness: 0.9 });
    const chalkB = new THREE.MeshStandardMaterial({ color: 0x8fc7e8, roughness: 0.9 });
    const bw = w, bh = h, bd = Math.max(50, d), f = 56, fs = 30;
    const zFrame = -bd / 2 + fs / 2; // rama przy ścianie, przód ramy w stronę wnętrza
    g.add(mk(bw - 2 * f, bh - 2 * f, 8, boardM, 0, bh / 2, zFrame));
    g.add(mk(bw, f, fs, frameM, 0, bh - f / 2, zFrame));
    g.add(mk(bw, f, fs, frameM, 0, f / 2, zFrame));
    g.add(mk(f, bh - 2 * f, fs, frameM, -bw / 2 + f / 2, bh / 2, zFrame));
    g.add(mk(f, bh - 2 * f, fs, frameM, bw / 2 - f / 2, bh / 2, zFrame));
    const zc = zFrame + 5;
    const stroke = (sw, sh, mat, x, y, rz) => { const m = mk(sw, sh, 6, mat, x, y, zc); if (rz) m.rotation.z = rz; g.add(m); return m; };
    // słońce
    const sun = new THREE.Mesh(new THREE.CylinderGeometry(52, 52, 6, 24), chalkY);
    sun.rotation.x = Math.PI / 2; sun.position.set(-bw * 0.27, bh * 0.70, zc); g.add(sun);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      stroke(10, 46, chalkY, -bw * 0.27 + Math.cos(a) * 78, bh * 0.70 + Math.sin(a) * 78, -a + Math.PI / 2);
    }
    // domek: ściany, dach, drzwi
    stroke(170, 12, chalkW, bw * 0.08, bh * 0.34, Math.PI / 2);
    stroke(170, 12, chalkW, bw * 0.28, bh * 0.34, Math.PI / 2);
    stroke(180, 12, chalkW, bw * 0.18, bh * 0.52, 0);
    stroke(120, 12, chalkP, bw * 0.18, bh * 0.60, 0.72);
    stroke(120, 12, chalkP, bw * 0.18, bh * 0.60, -0.72);
    stroke(46, 70, chalkB, bw * 0.18, bh * 0.27, Math.PI / 2);
    // kwiatki / bazgroły
    stroke(90, 10, chalkB, bw * 0.36, bh * 0.24, 0.2);
    stroke(90, 10, chalkP, bw * 0.36, bh * 0.30, -0.35);
    // półka na kredę (wystaje do przodu, w granicach deklarowanej głębokości)
    g.add(mk(bw * 0.5, 26, 50, frameM, 0, f * 0.42, bd / 2 - 25));
    g.add(mk(46, 12, 12, chalkW, -70, f * 0.42 + 20, bd / 2 - 20));
    g.add(mk(38, 12, 12, chalkP, -10, f * 0.42 + 20, bd / 2 - 20));
    g.add(mk(38, 12, 12, chalkY, 46, f * 0.42 + 20, bd / 2 - 20));
  } else if (el.appliance === 'changingpad') {
    // Przewijak na komodzie: miękka mata z podniesionymi burtami i wkładem (dół w y=0)
    const pad = new THREE.MeshStandardMaterial({ color: 0xece5da, roughness: 0.9 });
    const padEdge = new THREE.MeshStandardMaterial({ color: 0xd8cbb8, roughness: 0.9 });
    const liner = new THREE.MeshStandardMaterial({ color: 0xd7c6e6, roughness: 0.95 });
    const baseH = Math.max(24, h * 0.42);
    const wallH = Math.max(24, h - baseH);
    g.add(mk(w - 24, baseH, d - 24, pad, 0, baseH / 2, 0));
    g.add(mk(w - 110, 8, d - 110, liner, 0, baseH + 4, 0));
    const rim = 46;
    g.add(mk(w, wallH, rim, padEdge, 0, baseH + wallH / 2 - 2, -d / 2 + rim / 2));
    g.add(mk(w, wallH, rim, padEdge, 0, baseH + wallH / 2 - 2, d / 2 - rim / 2));
    g.add(mk(rim, wallH, d - 2 * rim, padEdge, -w / 2 + rim / 2, baseH + wallH / 2 - 2, 0));
    g.add(mk(rim, wallH, d - 2 * rim, padEdge, w / 2 - rim / 2, baseH + wallH / 2 - 2, 0));
} else if (el.appliance === 'wall-clock') {
    // S244: zegar scienny okragly: ciemna tarcza, jasne znaczniki i wskazowki. Lokalnie: dol y=0, przod +z, tyl przy scianie (z=-d/2).
    const cHex = (typeof el.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(el.color)) ? el.color : '#2b2d31';
    const faceC = new THREE.MeshStandardMaterial({ color: cHex, roughness: 0.55, metalness: 0.25 });
    const rimC = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.4, metalness: 0.5 });
    const markC = new THREE.MeshStandardMaterial({ color: 0xd9dde1, roughness: 0.5, metalness: 0.2 });
    const rc = Math.min(w, h) / 2 - 6;
    const dd = Math.min(Math.max(20, d - 8), 40);
    const czc = -d / 2 + dd / 2;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(rc, rc, dd, 40), faceC);
    disc.rotation.x = Math.PI / 2; disc.position.set(0, h / 2, czc); disc.castShadow = true; disc.receiveShadow = true; g.add(disc);
    const ringC = new THREE.Mesh(new THREE.TorusGeometry(rc, 5, 10, 48), rimC);
    ringC.position.set(0, h / 2, czc + dd / 2 - 1); g.add(ringC);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const big = (i % 3) === 0;
      const tk = mk(big ? 9 : 5, big ? 30 : 16, 3, markC, Math.sin(a) * rc * 0.78, h / 2 + Math.cos(a) * rc * 0.78, czc + dd / 2 + 1.5);
      tk.rotation.z = -a; g.add(tk);
    }
    const hz = czc + dd / 2 + 4;
    const hand = (len, th, ang) => { const hg = new THREE.Group(); hg.position.set(0, h / 2, hz); hg.rotation.z = ang; hg.add(mk(th, len, 3, markC, 0, len / 2, 0)); g.add(hg); };
    hand(rc * 0.48, 10, Math.PI / 4);
    hand(rc * 0.72, 6, -Math.PI / 3);
    g.add(cyl(8, 6, rimC, 0, h / 2, hz + 2, 'z'));
  } else if (el.appliance === 'ceiling-plafond') {
    // Plafon (lampa sufitowa przysufitowa): kopuła + obręcz; lokalnie y=0 to sufit, geometria w dół.
    const shade = new THREE.MeshStandardMaterial({ color: 0xfff1de, emissive: 0xffcf94, emissiveIntensity: 1, roughness: 0.5 }); // S383: opal 2700 K
    const rimM = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.82, roughness: 0.34 }); // mosiądz szczotkowany
    const glow = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffc56e, emissiveIntensity: 1, roughness: 0.4 });
    const r = Math.min(w, d) / 2;
    const drop = Math.max(40, h || 130);
    g.add(cyl(r * 0.22, 12, rimM, 0, -6, 0, 'y')); // uchwyt sufitowy
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), shade);
    dome.scale.set(1, drop / r, 1);
    dome.position.y = -drop; dome.castShadow = true; dome.receiveShadow = true; dome.userData.isLampGlow = true; g.add(dome);
    g.add(cyl(r, 12, rimM, 0, -drop - 4, 0, 'y')); // obręcz dolna
    const glowMesh = cyl(r * 0.7, 8, glow, 0, -drop - 2, 0, 'y'); // klosz świecący
    glowMesh.userData.isLampGlow = true;
    g.add(glowMesh);
  } else if (el.appliance === 'ceiling-pendant') {
    // Lampa wisząca (spot): przewód + stożkowy klosz + żarówka; lokalnie y=0 to sufit.
    const pC = (typeof el.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(el.color) && (parseInt(el.color.slice(1, 3), 16) * 0.299 + parseInt(el.color.slice(3, 5), 16) * 0.587 + parseInt(el.color.slice(5, 7), 16) * 0.114) < 184) ? new THREE.Color(el.color) : null; // S449: ciemny klosz = czarny/mosiężny metal (nie świeci całym kloszem), jasny = opal 2700 K
    const cordM = pC ? new THREE.MeshStandardMaterial({ color: pC, roughness: 0.42, metalness: 0.55 }) : new THREE.MeshStandardMaterial({ color: 0xb08d57, roughness: 0.42, metalness: 0.82 }); // S383: mosiądz
    const shade = pC ? new THREE.MeshStandardMaterial({ color: pC, emissive: pC, emissiveIntensity: 0.2, roughness: 0.5, metalness: 0.35 }) : new THREE.MeshStandardMaterial({ color: 0xfff1de, emissive: 0xffcf94, emissiveIntensity: 1, roughness: 0.55 }); // opal/alabaster 2700 K
    const bulbM = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffc56e, emissiveIntensity: 1, roughness: 0.3 });
    const drop = Math.max(200, h || 700);
    const shadeR = Math.min(w, d) / 2;
    const shadeH = drop * 0.32;
    const cordLen = drop - shadeH - 22;
    g.add(cyl(5, cordLen, cordM, 0, -cordLen / 2, 0, 'y')); // przewód
    g.add(cyl(16, 14, cordM, 0, -4, 0, 'y')); // mocowanie sufitowe
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(el.shape === 'cylinder' ? shadeR : shadeR * 0.4, shadeR, shadeH, 24), shade); // S656: tubus dla kuchnia-ref-01
    cone.position.y = -cordLen - shadeH / 2; cone.castShadow = true; cone.receiveShadow = true; if (!pC) cone.userData.isLampGlow = true; g.add(cone); // S449: ciemny klosz nie emituje całym korpusem
    const bl = new THREE.Mesh(new THREE.SphereGeometry(shadeR * 0.34, 16, 12), bulbM);
    bl.position.y = -cordLen - shadeH + shadeR * 0.3; bl.castShadow = true; bl.userData.isLampGlow = true; g.add(bl);
  } else if (el.appliance === 'ceiling-ring') {
    // S199: nowoczesny plafon typu ring (LED) - cienki pierścień zawieszony na linkach; lokalnie y=0 to sufit.
    const metalM = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.82, roughness: 0.36 }); // S383: pierścień mosiężny (nie czarny)
    const glowM = new THREE.MeshStandardMaterial({ color: 0xfff4de, emissive: 0xffcf8a, emissiveIntensity: 1, roughness: 0.35 });
    const R = Math.max(120, Math.min(w, d) / 2 - 24);
    const drop = Math.max(120, (h || 320) - 50);
    g.add(cyl(R * 0.34, 14, metalM, 0, -7, 0, 'y')); // mocowanie sufitowe
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      g.add(cyl(2.2, drop, metalM, Math.cos(a) * R * 0.62, -drop / 2, Math.sin(a) * R * 0.62, 'y'));
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 22, 14, 48), metalM);
    ring.rotation.x = Math.PI / 2; ring.position.y = -drop; ring.castShadow = true; ring.receiveShadow = true; g.add(ring);
    const led = new THREE.Mesh(new THREE.TorusGeometry(R, 7, 10, 48), glowM);
    led.rotation.x = Math.PI / 2; led.position.y = -drop - 15; led.userData.isLampGlow = true; g.add(led);
  } else if (el.appliance === 'wall-lamp') {
    // S199: kinkiet (lampka ścienna) - okrągła podsadzka, ramię, stożkowy klosz z żarówką; lokalnie dół y=0, tył z=-d/2.
    const brass = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.82, roughness: 0.32 });
    const fabric = new THREE.MeshStandardMaterial({ color: 0xfff1de, emissive: 0xffcf94, emissiveIntensity: 1, roughness: 0.6, side: THREE.DoubleSide }); // S383: opal 2700 K
    const bulbM = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffc56e, emissiveIntensity: 1, roughness: 0.3 });
    const backZ = -d / 2;
    const plateY = h * 0.76;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(62, w * 0.36), Math.min(62, w * 0.36), 12, 28), brass);
    plate.rotation.x = Math.PI / 2; plate.position.set(0, plateY, backZ + 6); plate.castShadow = true; g.add(plate);
    const armLen = Math.max(50, d * 0.62);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, armLen, 12), brass);
    arm.rotation.x = Math.PI / 2; arm.position.set(0, plateY, backZ + armLen / 2 + 10); arm.castShadow = true; g.add(arm);
    const shadeH = Math.max(120, h * 0.42);
    const shadeTop = Math.min(plateY - 10, h * 0.66);
    const shadeBottom = shadeTop - shadeH;
    g.add(cyl(7, plateY - shadeTop, brass, 0, (plateY + shadeTop) / 2, backZ + armLen + 10, 'y'));
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(70, w * 0.36), Math.min(92, w * 0.48), shadeH, 30, 1, true), fabric);
    shade.position.set(0, (shadeTop + shadeBottom) / 2, backZ + armLen + 10); shade.castShadow = true; shade.receiveShadow = true; shade.userData.isLampGlow = true; g.add(shade);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(70, w * 0.36), Math.min(70, w * 0.36), 8, 30), brass);
    cap.position.set(0, shadeTop, backZ + armLen + 10); cap.castShadow = true; g.add(cap);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(Math.min(34, shadeH * 0.22), 16, 12), bulbM);
    bulb.position.set(0, shadeBottom + shadeH * 0.28, backZ + armLen + 10); bulb.userData.isLampGlow = true; g.add(bulb);
  } else if (el.appliance === 'floor-lamp') {
    // S199: lampa podłogowa do salonu - ciężka podstawa, smukły stelaż, duży tkaninowy klosz z żarówką.
    const metalM = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.82, roughness: 0.36 }); // S383: mosiądz
    const shadeM = new THREE.MeshStandardMaterial({ color: 0xfff1de, emissive: 0xffcf94, emissiveIntensity: 1, roughness: 0.62, side: THREE.DoubleSide }); // opal 2700 K
    const bulbM = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffc56e, emissiveIntensity: 1, roughness: 0.3 });
    const baseR = Math.min(w, d) * 0.42;
    g.add(cyl(baseR, 22, metalM, 0, 11, 0, 'y'));
    const poleTop = h * 0.72;
    g.add(cyl(9, poleTop - 20, metalM, 0, 20 + (poleTop - 20) / 2, 0, 'y'));
    const shadeH = Math.max(220, h * 0.23);
    const shadeY = h - shadeH / 2;
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.32, Math.min(w, d) * 0.46, shadeH, 32, 1, true), shadeM);
    shade.position.y = shadeY; shade.castShadow = true; shade.receiveShadow = true; shade.userData.isLampGlow = true; g.add(shade);
    g.add(cyl(Math.min(w, d) * 0.32, 10, metalM, 0, shadeY + shadeH / 2, 0, 'y'));
    g.add(cyl(Math.min(w, d) * 0.46, 10, metalM, 0, shadeY - shadeH / 2, 0, 'y'));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(Math.min(70, shadeH * 0.26), 16, 12), bulbM);
    bulb.position.y = shadeY - shadeH * 0.18; bulb.userData.isLampGlow = true; g.add(bulb);
  } else if (el.appliance === 'table-lamp') {
    // S199: klasyczna lampka salonowa na stolik - ceramiczna podstawa, mosiężny trzonek, stożkowy klosz.
    const ceramic = new THREE.MeshStandardMaterial({ color: 0xd8c7ae, roughness: 0.4, metalness: 0.03 }); // S383: ceramika ecru
    const brass = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.82, roughness: 0.3 });
    const shadeM = new THREE.MeshStandardMaterial({ color: 0xfff1de, emissive: 0xffcf94, emissiveIntensity: 1, roughness: 0.62, side: THREE.DoubleSide }); // opal 2700 K
    const bulbM = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffc56e, emissiveIntensity: 1, roughness: 0.3 });
    const baseR = Math.min(w, d) * 0.34;
    const base = new THREE.Mesh(new THREE.SphereGeometry(baseR, 24, 18), ceramic);
    base.scale.set(1, 1.15, 1); base.position.y = baseR * 1.1; base.castShadow = true; base.receiveShadow = true; g.add(base);
    g.add(cyl(baseR * 0.55, 12, brass, 0, baseR * 2.05, 0, 'y'));
    const shadeH = Math.max(130, h * 0.32);
    const shadeY = h - shadeH / 2;
    g.add(cyl(7, shadeY - shadeH / 2 - baseR * 2.05, brass, 0, (shadeY - shadeH / 2 + baseR * 2.05) / 2, 0, 'y'));
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.32, Math.min(w, d) * 0.50, shadeH, 30, 1, true), shadeM);
    shade.position.y = shadeY; shade.castShadow = true; shade.receiveShadow = true; shade.userData.isLampGlow = true; g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(Math.min(46, shadeH * 0.24), 16, 12), bulbM);
    bulb.position.y = shadeY - shadeH * 0.22; bulb.userData.isLampGlow = true; g.add(bulb);
  } else if (el.appliance === 'faucet') {
    // Bateria (kran) wg katalogu elementów (S133): typ (el.faucetType) + kolor (el.faucetColor).
    // Lokalnie: x = 0 środek, y = 0 podstawa; dla typów ściennych lico ściany to z = -depth/2, wylew w +z.
    const fType = faucetTypeById(el.faucetType);
    const fColId = normalizeFaucetColor(el.faucetColor);
    const fCol = faucetColorById(fColId);
    const fin = new THREE.MeshStandardMaterial({ color: fCol.hex, metalness: fCol.metalness, roughness: fCol.roughness });
    const finDark = new THREE.MeshStandardMaterial({ color: new THREE.Color(fCol.hex).multiplyScalar(0.5), metalness: Math.min(1, fCol.metalness + 0.05), roughness: Math.min(0.9, fCol.roughness + 0.2) });
    const matte = new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.15, roughness: 0.7 });
    const addPart = (m, part) => { m.userData.faucetPart = part; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    // skala dopasowuje geometrię nominalną typu do el.height (starsze projekty: bateria 180×320×220).
    const s = Math.max(0.4, Math.min(2, (Number(el.height) || fType.height) / fType.height));
    // Wymiary nominalne typu (mm) — funkcje pomocnicze (box/tap/tube/ring) skalują przez s.
    const W = fType.width, H = fType.height, D = fType.depth;
    const wallZ = -D / 2;
    const box = (bw, bh, bd, mat, x, y, z, part) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw * s, bh * s, bd * s), mat);
      m.position.set(x * s, y * s, z * s);
      return addPart(m, part);
    };
    const tap = (rTop, rBot, len, mat, x, y, z, axis, part) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop * s, rBot * s, len * s, 20), mat);
      m.position.set(x * s, y * s, z * s);
      if (axis === 'x') m.rotation.z = Math.PI / 2;
      else if (axis === 'z') m.rotation.x = Math.PI / 2;
      return addPart(m, part);
    };
    const tube = (pts, radius, mat, part) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0] * s, p[1] * s, p[2] * s)));
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, radius * s, 12, false), mat);
      return addPart(m, part);
    };
    const ring = (R, r, mat, x, y, z, part) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(R * s, r * s, 8, 20), mat);
      m.position.set(x * s, y * s, z * s);
      m.rotation.x = Math.PI / 2;
      return addPart(m, part);
    };
    const leverSide = (px, py, pz, pbR, part) => {
      // dźwignia z boku korpusu: tuleja + ramię + zaokrąglony koniec
      const len = Math.max(24, Math.min(52, W / 2 - 4 - (px + 16) - 9));
      tap(12, 12, 16, finDark, px + 8, py, pz, 'x', part);
      tap(8, 6, len, fin, px + 16 + len / 2, py, pz, 'x', part);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(9 * s, 12, 10), fin);
      tip.position.set((px + 16 + len) * s, py * s, pz * s);
      addPart(tip, part);
    };
    let reach = 0;
    if (fType.mount === 'deck') {
      const low = fType.id === 'classic-low';
      const pull = fType.id === 'pull-out';
      const baseR = Math.max(22, Math.min(30, W * 0.16));
      tap(baseR, baseR * 1.06, 10, fin, 0, 5, 0, 'y', 'base');       // kołnierz podstawy
      tap(baseR * 0.84, baseR * 0.84, 7, finDark, 0, 12.5, 0, 'y', 'base'); // uszczelka
      const bodyR = low ? 12 : 13;
      const bodyTop = low ? H * 0.30 : H * 0.33;
      tap(bodyR, bodyR * 1.05, bodyTop - 14, fin, 0, 14 + (bodyTop - 14) / 2, 0, 'y', 'body');
      const collarH = low ? 20 : 26;
      const leverY = bodyTop + collarH * 0.5;
      tap(bodyR * 1.35, bodyR * 1.35, collarH, fin, 0, leverY, 0, 'y', 'body');
      leverSide(bodyR * 1.25, leverY, 0, bodyR, 'lever');
      reach = D * (low ? 0.70 : (pull ? 0.74 : 0.78));
      if (low) {
        const topY = H - 22;
        tube([[0, bodyTop + 14, 0], [0, H * 0.52, reach * 0.18], [0, topY - 4, reach * 0.62], [0, topY - 20, reach]], 10, fin, 'spout');
        tap(10.5, 10.5, 22, fin, 0, topY - 31, reach, 'y', 'spout');
        tap(10, 10, 9, finDark, 0, topY - 46, reach, 'y', 'aerator');
      } else {
        const topY = H - 30;
        const endY = low ? H * 0.72 : (pull ? H * 0.64 : H * 0.68);
        tube([[0, bodyTop + 18, 0], [0, H * 0.68, 0], [0, topY, reach * 0.42], [0, endY + 26, reach]], 11, fin, 'spout');
        if (pull) {
          // sprężyna wokół korpusu + wyraźna, szersza głowica wyciąganego dziobu
          const nRing = Math.max(8, Math.round((bodyTop - 24 - 26) / 13));
          for (let i = 0; i < nRing; i++) {
            const ry = 26 + i * ((bodyTop - 24 - 26) / Math.max(1, nRing - 1));
            ring(bodyR + 5, 3.2, finDark, 0, ry, 0, 'spring');
          }
          tap(18, 20, 58, fin, 0, endY - 10, reach, 'y', 'head');
          tap(20, 15, 14, finDark, 0, endY - 44, reach, 'y', 'head');
          tap(12, 12, 5, matte, 0, endY - 53, reach, 'y', 'aerator');
          tap(7, 7, 12, finDark, 14, endY + 8, reach, 'y', 'head');
        } else {
          tap(12, 12, 34, fin, 0, endY - 4, reach, 'y', 'spout');
          tap(10, 10, 9, finDark, 0, endY - 25, reach, 'y', 'aerator');
        }
      }
      // proste wężyki zasilające z tyłu podstawy
      const hoseLen = low ? 92 : 104;
      for (const hx of [-baseR * 0.55, baseR * 0.55]) {
        tap(5, 5, hoseLen, finDark, hx, hoseLen / 2, -baseR * 0.6, 'y', 'hose');
      }
      g.userData.faucet = { type: fType.id, color: fColId, mount: 'deck', height: H * s, reach: reach * s };
    } else if (fType.id === 'wall-mounted') {
      // Krótka bateria ścienna (podtynkowa): rozeta na ścianie, korpus poziomy, zakrzywiona wylewka, dźwignia.
      const wallY = H * 0.5;
      reach = D * 0.94; // od lica ściany
      tap(34, 34, 8, finDark, 0, wallY, wallZ + 4, 'z', 'plate');
      tap(15, 15, 8, fin, 0, wallY, wallZ + 11, 'z', 'plate');
      tap(17, 17, 70, fin, 0, wallY, wallZ + 43, 'z', 'body');
      const z1 = wallZ + 78;
      const tipZ = wallZ + reach;
      tube([[0, wallY, z1], [0, wallY, z1 + (reach - 78) * 0.55], [0, wallY - 6, tipZ - 18], [0, wallY - 24, tipZ]], 10, fin, 'spout');
      tap(11, 11, 8, finDark, 0, wallY - 28, tipZ, 'y', 'aerator');
      tap(9, 9, 18, finDark, 0, wallY + 22, wallZ + 46, 'y', 'lever');
      box(12, 8, 50, fin, 0, wallY + 34, wallZ + 62, 'lever');
      for (const sx of [-22, 22]) tap(6, 6, 4, finDark, sx, wallY + 18, wallZ + 7, 'z', 'plate');
      g.userData.faucet = { type: fType.id, color: fColId, mount: 'wall', height: H * s, reach: reach * s };
    } else {
      // Deszczownica ścienna: pionowy słup przy ścianie, ramię + deszczownica, mieszacz z dźwignią.
      const riserZ = wallZ + 44;
      const topY = H - 22;
      tap(11, 11, topY, fin, 0, topY / 2, riserZ, 'y', 'riser');
      for (const by of [H * 0.22, H * 0.78]) {
        box(34, 28, riserZ - wallZ, finDark, 0, by, (wallZ + riserZ) / 2, 'bracket');
      }
      const roseR = Math.min(W * 0.45, 138);
      const armZ = D / 2 - roseR - 4;
      tap(11, 11, armZ - riserZ, fin, 0, topY - 14, (riserZ + armZ) / 2, 'z', 'arm');
      tap(20, 20, 24, fin, 0, topY - 26, riserZ, 'y', 'arm');
      tap(roseR, roseR * 0.96, 16, fin, 0, topY - 46, armZ, 'y', 'rose');
      tap(roseR * 0.9, roseR * 0.9, 5, matte, 0, topY - 56, armZ, 'y', 'nozzles');
      tap(22, 22, 18, finDark, 0, topY - 30, armZ, 'y', 'rose');
      const mixY = H * 0.28;
      tap(26, 26, 96, fin, 0, mixY, riserZ, 'x', 'mixer');
      tap(25, 25, 12, finDark, -56, mixY, riserZ, 'x', 'mixer');
      tap(25, 25, 12, finDark, 56, mixY, riserZ, 'x', 'mixer');
      tap(9, 9, 20, finDark, 0, mixY + 26, riserZ, 'y', 'lever');
      box(14, 8, 52, fin, 0, mixY + 38, riserZ + 18, 'lever');
      for (const sx of [-46, 46]) tap(16, 16, 7, finDark, sx, mixY, wallZ + 3.5, 'z', 'plate');
      g.userData.faucet = { type: fType.id, color: fColId, mount: 'wall', height: H * s, reach: D * s };
    }
  } else if (el.appliance === 'kettle') {
    // Czajnik elektryczny: podstawa, korpus, pokrywka, uchwyt, dzióbek
    const bodyR = Math.min(w, d) * 0.32, bodyH = Math.max(80, h * 0.66);
    const black = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.5, metalness: 0.2 });
    g.add(cyl(bodyR * 1.04, 12, black, 0, 6, 0, 'y'));
    g.add(cyl(bodyR, bodyH, steel, 0, 12 + bodyH / 2, 0, 'y'));
    g.add(cyl(bodyR * 0.82, 12, darkSteel, 0, 12 + bodyH + 4, 0, 'y'));
    g.add(cyl(14, 16, black, 0, 12 + bodyH + 18, 0, 'y'));
    g.add(mk(24, bodyH * 0.62, 34, black, bodyR + 20, 12 + bodyH * 0.55, 0));
    g.add(mk(28, 20, 30, black, bodyR + 4, 12 + bodyH * 0.86, 0));
    g.add(mk(28, 20, 30, black, bodyR + 4, 12 + bodyH * 0.24, 0));
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(9, 16, bodyH * 0.42, 16), steel);
    spout.position.set(-bodyR - 12, 12 + bodyH * 0.78, 0);
    spout.rotation.z = 0.7;
    spout.castShadow = true; spout.receiveShadow = true;
    g.add(spout);
  } else if (el.appliance === 'toaster') {
    // Toster: korpus, szczeliny, kromki, dźwignia, pokrętło
    const black = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.5, metalness: 0.2 });
    const toast = new THREE.MeshStandardMaterial({ color: 0xd9a55a, roughness: 0.8 });
    const bh = Math.max(60, h * 0.68);
    g.add(mk(w, bh, d, steel, 0, bh / 2, 0));
    g.add(mk(w * 0.88, 6, d * 0.88, black, 0, bh + 1, 0));
    for (const sz of [-1, 1]) {
      g.add(mk(w * 0.62, 4, d * 0.16, glass, 0, bh + 4.5, sz * d * 0.2));
      g.add(mk(w * 0.56, Math.max(36, h * 0.3), d * 0.1, toast, 0, bh + Math.max(18, h * 0.15), sz * d * 0.2));
    }
    g.add(mk(18, 46, 16, black, w / 2 + 6, bh * 0.62, 0));
    g.add(cyl(16, 16, black, w * 0.28, bh * 0.45, d / 2 + 6, 'z'));
    g.add(cyl(8, 18, steel, w * 0.28, bh * 0.45, d / 2 + 8, 'z'));
  } else if (el.appliance === 'backsplash') {
    // Fartuch / płytki ścienne: płyta fugowa + siatka płytek (metoda cegiełki)
    const grout = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.85, metalness: 0.0 });
    const tileMats = [
      new THREE.MeshStandardMaterial({ color: 0xf2f3f2, roughness: 0.18, metalness: 0.02 }),
      new THREE.MeshStandardMaterial({ color: 0xe8ecec, roughness: 0.2, metalness: 0.02 }),
      new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.22, metalness: 0.02 })
    ];
    const backD = Math.max(4, d - 6);
    g.add(mk(w, h, backD, grout, 0, h / 2, -3));
    const cols = Math.max(1, Math.round(w / 150)), rows = Math.max(1, Math.round(h / 100));
    const tw = w / cols, th = h / rows, gap = Math.min(8, tw * 0.08, th * 0.12);
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) ? -tw / 2 : 0;
      for (let c = -1; c <= cols; c++) {
        const x0 = -w / 2 + c * tw + off;
        const xa = Math.max(x0, -w / 2), xb = Math.min(x0 + tw, w / 2);
        if (xb - xa < 12) continue;
        g.add(mk(xb - xa - gap, th - gap, 6, tileMats[(r + c + 3) % tileMats.length], (xa + xb) / 2, (r + 0.5) * th, d / 2 - 3));
      }
    }
  } else if (el.appliance === 'safe') {
    // S289: sejf hotelowy (proceduralny): stalowy korpus, drzwiczki z zawiasami, klawiatura i pokrętło.
    const safeBody = new THREE.MeshStandardMaterial({ color: 0x3b4046, metalness: 0.55, roughness: 0.42 });
    const safeDoor = new THREE.MeshStandardMaterial({ color: 0x4a5057, metalness: 0.6, roughness: 0.36 });
    const safeTrim = new THREE.MeshStandardMaterial({ color: 0x23272b, metalness: 0.5, roughness: 0.45 });
    const safeKeypad = new THREE.MeshStandardMaterial({ color: 0x14171a, metalness: 0.25, roughness: 0.3 });
    g.add(mk(w, h, d, safeBody, 0, h / 2, 0)); // korpus
    const sdW = w - 24, sdH = h - 24;
    g.add(mk(sdW, sdH, 8, safeDoor, 0, h / 2, d / 2 + 4)); // drzwiczki
    g.add(mk(sdW + 6, 6, 4, safeTrim, 0, h / 2 + sdH / 2 + 3, d / 2 + 2)); // ramka góra
    g.add(mk(sdW + 6, 6, 4, safeTrim, 0, h / 2 - sdH / 2 - 3, d / 2 + 2)); // ramka dół
    for (const hy of [h * 0.28, h * 0.72]) g.add(cyl(7, 26, steel, -sdW / 2 - 2, hy, d / 2 + 6, 'y')); // zawiasy
    const kx = sdW / 2 - 58;
    g.add(mk(84, 52, 6, safeKeypad, kx, h * 0.72, d / 2 + 10)); // klawiatura
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) g.add(mk(18, 10, 3, steel, kx - 22 + c * 22, h * 0.72 + 12 - r * 12, d / 2 + 13)); // przyciski
    g.add(cyl(22, 14, darkSteel, kx, h * 0.36, d / 2 + 11, 'z')); // pokrętło
    g.add(cyl(11, 18, steel, kx, h * 0.36, d / 2 + 13, 'z'));
  } else if (el.appliance === 'hookrail') {
    // Uchwyt ścienny (hak): listwa + haczyki
    const barH = Math.max(24, h * 0.16);
    const back = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5, metalness: 0.3 });
    g.add(mk(w, barH, 10, back, 0, h - barH / 2, 0));
    const n = Math.max(2, Math.round(w / 140));
    for (let i = 0; i < n; i++) {
      const hx = -w / 2 + (i + 0.5) * (w / n);
      const armY = h - barH - 12;
      g.add(cyl(7, 54, steel, hx, armY, 27, 'z'));
      g.add(cyl(7, 28, steel, hx, armY + 8, 50, 'y'));
      g.add(cyl(10, 8, steel, hx, armY, 54, 'z'));
    }
  } else if (el.appliance === 'cat') {
    // Kot siedzący (proceduralny): korpus, głowa z uszami, pysk, oczy, łapy i owinięty ogon.
    const fur = new THREE.MeshStandardMaterial({ color: 0xd9924a, roughness: 0.92, metalness: 0.0 });
    const furDark = new THREE.MeshStandardMaterial({ color: 0xb06b2c, roughness: 0.92, metalness: 0.0 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xf4e4c8, roughness: 0.92, metalness: 0.0 });
    const pink = new THREE.MeshStandardMaterial({ color: 0xe6a29a, roughness: 0.75, metalness: 0.0 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x241d14, roughness: 0.25, metalness: 0.05 });
    const glint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    const sph = (r, mat, x, y, z, sx, sy, sz) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat);
      m.position.set(x, y, z);
      m.scale.set(sx || 1, sy || 1, sz || 1);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
      return m;
    };
    // tułów: biodra, grzbiet i klatka piersiowa + jasny brzuch
    sph(135, fur, 0, 132, -55, 0.95, 0.92, 0.9);
    sph(140, fur, 0, 190, -15, 0.86, 1.0, 0.86);
    sph(110, fur, 0, 225, 40, 0.78, 0.86, 0.72);
    sph(70, cream, 0, 205, 92, 0.72, 1.05, 0.45);
    // łapy: przednie z jasnymi łapkami, tylne po bokach
    for (const sx of [-1, 1]) {
      g.add(cyl(27, 215, fur, sx * 56, 107.5, 95, 'y'));
      sph(28, fur, sx * 56, 208, 95);
      sph(34, cream, sx * 56, 22, 118, 1.05, 0.62, 1.3);
      sph(40, fur, sx * 100, 24, 45, 0.85, 0.55, 1.35);
    }
    // głowa + uszy z różowymi wnętrzami
    sph(92, fur, 0, 326, 20, 1.04, 0.96, 0.96);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(38, 80, 20), fur);
      ear.position.set(sx * 64, 396, 10);
      ear.rotation.z = -sx * 0.26;
      ear.castShadow = true; ear.receiveShadow = true;
      g.add(ear);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(23, 52, 16), pink);
      inner.position.set(sx * 64, 398, 30);
      inner.rotation.z = -sx * 0.26;
      inner.castShadow = true;
      g.add(inner);
    }
    // pysk, oczy z błyskiem i nosek
    for (const sx of [-1, 1]) {
      sph(34, cream, sx * 22, 294, 92, 0.9, 0.72, 0.68);
      sph(15, eyeMat, sx * 36, 330, 99, 0.85, 1.12, 0.55);
      sph(4.5, glint, sx * 38, 334, 107);
    }
    sph(24, cream, 0, 276, 96, 1.0, 0.7, 0.7);
    sph(11, pink, 0, 301, 119, 1.1, 0.75, 0.7);
    // ogon owinięty wokół boku (rura po krzywej) z ciemnymi pręgami i jasnym czubkiem
    const tailPts = [
      new THREE.Vector3(25, 78, -145),
      new THREE.Vector3(95, 56, -170),
      new THREE.Vector3(145, 34, -95),
      new THREE.Vector3(152, 26, 5),
      new THREE.Vector3(126, 22, 72)
    ];
    const tailCurve = new THREE.CatmullRomCurve3(tailPts);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 32, 20, 12, false), fur);
    tail.castShadow = true; tail.receiveShadow = true;
    g.add(tail);
    [0.28, 0.52, 0.76].forEach((t) => {
      const q = tailCurve.getPoint(t);
      sph(21.5, furDark, q.x, q.y, q.z);
    });
    sph(21, cream, 126, 22, 74);
  } else if (el.appliance === 'cat-bowl') {
    // S182: Miska dla kota (proceduralna): ceramiczno-stalowa miseczka z wodą i karmą.
    const BW = Math.max(60, w || 140), BD = Math.max(60, d || 140), BH = Math.max(24, h || 50);
    const BR = Math.min(BW, BD) / 2;
    const ceramic = new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.32, metalness: 0.05 });
    const ceramicDark = new THREE.MeshStandardMaterial({ color: 0xc9c2b5, roughness: 0.42, metalness: 0.05 });
    const waterM = new THREE.MeshStandardMaterial({ color: 0x8fc7e8, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.85 });
    const foodM = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.85 });
    const bowlH = BH * 0.78;
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(BR, BR * 0.68, bowlH, 32), ceramic);
    outer.position.y = bowlH / 2;
    outer.castShadow = true; outer.receiveShadow = true; g.add(outer);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(BR * 0.93, Math.max(2, BR * 0.055), 12, 32), ceramicDark);
    rim.rotation.x = Math.PI / 2; rim.position.y = bowlH; rim.castShadow = true; g.add(rim);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(BR * 0.86, BR * 0.58, bowlH * 0.9, 32), ceramicDark);
    inner.position.y = bowlH * 0.52; g.add(inner);
    const surface = new THREE.Mesh(new THREE.CircleGeometry(BR * 0.82, 32), waterM);
    surface.rotation.x = -Math.PI / 2; surface.position.y = bowlH * 0.78; surface.receiveShadow = true; g.add(surface);
    // karma: kilka kulek na powierzchni wody
    const rnd = (i) => Math.sin(i * 12.9898 + 4.1) * 0.5 + 0.5;
    for (let i = 0; i < 9; i++) {
      const ang = rnd(i + 1) * Math.PI * 2, rr = Math.sqrt(rnd(i + 11)) * BR * 0.62;
      const kib = new THREE.Mesh(new THREE.SphereGeometry(Math.max(3, BR * 0.11), 10, 8), foodM);
      kib.position.set(Math.cos(ang) * rr, bowlH * 0.82, Math.sin(ang) * rr);
      kib.scale.y = 0.65; kib.castShadow = true; g.add(kib);
    }
  } else if (el.appliance === 'ceiling-chandelier') {
    // Żyrandol: centralny trzon, ramiona z żarówkami, dolny element ozdobny; lokalnie y=0 to sufit.
    const gold = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.85, roughness: 0.32 }); // S383: mosiądz szczotkowany
    const crystal = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, metalness: 0.1, roughness: 0.2 });
    const bulbM = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffc56e, emissiveIntensity: 1, roughness: 0.3 });
    const drop = Math.max(260, h || 560);
    const R = Math.min(w, d) / 2;
    const hubY = -drop * 0.3;
    g.add(cyl(10, drop * 0.52, gold, 0, -drop * 0.26, 0, 'y')); // trzon górny
    g.add(cyl(22, 28, gold, 0, hubY, 0, 'y')); // piasta
    const arms = 6, armLen = R * 0.84;
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * Math.PI * 2;
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(6, 8, armLen, 10), gold);
      arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      arm.position.copy(dir.clone().multiplyScalar(armLen / 2)).add(new THREE.Vector3(0, hubY, 0));
      arm.castShadow = true; arm.receiveShadow = true; g.add(arm);
      const tip = dir.clone().multiplyScalar(armLen - 8);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(10, 15, 36, 12), gold);
      cup.position.set(tip.x, hubY - 22, tip.z); cup.castShadow = true; g.add(cup);
      const bl = new THREE.Mesh(new THREE.SphereGeometry(11, 12, 10), bulbM);
      bl.position.set(tip.x, hubY - 4, tip.z); bl.castShadow = true; bl.userData.isLampGlow = true; g.add(bl);
    }
    g.add(cyl(14, drop * 0.3, gold, 0, hubY - drop * 0.3, 0, 'y')); // trzon dolny
    const fin = new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), crystal);
    fin.position.y = hubY - drop * 0.44; fin.castShadow = true; g.add(fin);
  } else if (el.appliance === 'ceiling-globe') {
    // S303: Żyrandol w stylu IKEA (papierowa kula REGOLIT / kopuła MASKROS): biały klosz z żeberkami,
    // sznur + sufitowa podsadzka, żarówka-świetlówka wewnątrz (świeci przez papier). Lokalnie y=0 to sufit.
    const gCol = (typeof el.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(el.color)) ? new THREE.Color(el.color) : null; const paperMat = gCol ? new THREE.MeshStandardMaterial({ color: gCol, emissive: gCol, emissiveIntensity: 0.2, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: 0xfff1de, emissive: 0xffcf94, emissiveIntensity: 1, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide }); // S449: rattanowy klosz (el.color) / S383: opalowy papier 2700 K
    const ribMat = new THREE.MeshStandardMaterial({ color: gCol ? gCol.clone().multiplyScalar(0.72) : 0xe6dfcf, roughness: 0.9, metalness: 0.0 });
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.7, metalness: 0.2 });
    const capMat = new THREE.MeshStandardMaterial({ color: gCol ? gCol.clone().multiplyScalar(0.82) : 0xe8e3d8, roughness: 0.6, metalness: 0.05 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xfff6e2, emissive: 0xffd08a, emissiveIntensity: 1, roughness: 0.35 });
    // Wymiary: całkowita wysokość = h (od sufitu w dół), maks. średnica = min(w, d).
    const H = Math.max(260, h || 620);
    const R = Math.min(w, d) / 2;
    const ribT = Math.max(2.2, R * 0.012);
    const ribR = ribT * 0.4; // żeberko wystaje nad kulę o tyle (torus globeR + ribR, rurka ribT)
    const Rmax = R - ribT - ribR; // kula + żeberka mieszczą się w gabarycie
    const crownH = 26; // koronka nad kulą
    const cordMin = 30;
    const globeR = Math.min(Rmax, (H - crownH - cordMin) / 2); // kula do 1/2 dostępnej wysokości (REGOLIT ~ proporcja kuli)
    const ribOuter = ribT + ribR; // zewnętrzny promień żeberka
    const globeCy = -H + globeR + ribOuter; // dół (z żeberkiem) = -H
    const crownY = globeCy + globeR + 4; // dół koronki
    const cordBottom = crownY + crownH; // koronka dochodzi do sznura
    const cordLen = Math.max(8, -8 - cordBottom);
    // podsadzka sufitowa + sznur
    g.add(cyl(Math.max(18, R * 0.2), 16, capMat, 0, -8, 0, 'y'));
    g.add(cyl(4, cordLen, wireMat, 0, -8 - cordLen / 2, 0, 'y'));
    // klosz: papierowa kula (włóknisty papier - matowa biel)
    const globe = new THREE.Mesh(new THREE.SphereGeometry(globeR, 36, 24), paperMat);
    globe.position.y = globeCy; globe.castShadow = true; globe.receiveShadow = true; if (!gCol) globe.userData.isLampGlow = true; g.add(globe); // S449: kolorowy klosz nie emituje całym ciałem
    // żeberka papierowe: południki + 2 pierścienie równoleżnikowe
    const ribCount = 16;
    for (let i = 0; i < ribCount; i++) {
      const phi = (i / ribCount) * Math.PI;
      const rib = new THREE.Mesh(new THREE.TorusGeometry(globeR + ribT * 0.4, ribT, 6, 30), ribMat);
      rib.rotation.y = phi; rib.position.y = globeCy; g.add(rib);
    }
    for (const lat of [-0.55, 0.05]) {
      const rr = (globeR + ribT * 0.4) * Math.cos(lat);
      const band = new THREE.Mesh(new THREE.TorusGeometry(rr, ribT * 0.9, 6, 36), ribMat);
      band.rotation.x = Math.PI / 2; band.position.y = globeCy + globeR * Math.sin(lat); g.add(band);
    }
    // koronka nad kulą + żarówka-świetlówka w środku (emisyjna, świeci przez papier)
    g.add(cyl(Math.max(14, globeR * 0.16), crownH, capMat, 0, crownY + crownH / 2, 0, 'y'));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(globeR * 0.2, 14, 10), glowMat);
    bulb.position.y = globeCy; bulb.userData.isLampGlow = true; g.add(bulb);
    g.add(cyl(Math.max(4, globeR * 0.05), globeR * 0.75, glowMat, 0, globeCy + globeR * 0.36, 0, 'y')); // trzonek świetlówki
    const tip = new THREE.Mesh(new THREE.SphereGeometry(ribT * 1.4, 10, 8), capMat);
    tip.position.y = globeCy - globeR + ribT * 0.2; g.add(tip); // mały "ogon" u dołu kuli (wewnątrz gabarytu)
  } else if (el.appliance === 'painting') {
    // Obraz w ramie z passe-partout: rama (drewniana/czarna/złota/biała), tło, mat i grafika (domyślna lub własne zdjęcie).
    const W = Math.max(160, w || 600), H = Math.max(200, h || 780), D = Math.max(24, d || 42);
    const fc = PAINTING_FRAME_COLORS[el.frame] || PAINTING_FRAME_COLORS.wood;
    const frameMat = new THREE.MeshStandardMaterial({ color: fc.color, metalness: fc.metalness, roughness: fc.roughness });
    const backMat = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.9, metalness: 0 });
    const matteMat = new THREE.MeshStandardMaterial({ color: 0xf5f0e4, roughness: 0.95, metalness: 0 });
    const fw = Math.max(18, Math.min(W, H) * 0.052);
    const zF = D / 2;
    g.add(mk(W, fw, D, frameMat, 0, H - fw / 2, 0));
    g.add(mk(W, fw, D, frameMat, 0, fw / 2, 0));
    g.add(mk(fw, Math.max(10, H - 2 * fw), D, frameMat, -(W / 2 - fw / 2), H / 2, 0));
    g.add(mk(fw, Math.max(10, H - 2 * fw), D, frameMat, W / 2 - fw / 2, H / 2, 0));
    const innerW = Math.max(20, W - 2 * fw), innerH = Math.max(20, H - 2 * fw);
    g.add(mk(innerW, innerH, Math.max(8, D * 0.4), backMat, 0, H / 2, -D / 2 + D * 0.2));
    const hasMatte = el.matte !== false;
    const matW = hasMatte ? Math.min(innerW, innerH) * 0.085 : 3;
    const matPlane = new THREE.Mesh(new THREE.PlaneGeometry(innerW - 6, innerH - 6), matteMat);
    matPlane.position.set(0, H / 2, zF - 18);
    matPlane.receiveShadow = true;
    g.add(matPlane);
    const artW = Math.max(10, innerW - 2 * matW), artH = Math.max(10, innerH - 2 * matW);
    const useCustom = !!el.image;
    const style = PAINTING_STYLES.indexOf(el.art) >= 0 ? el.art : 'abstract';
    const tex = useCustom ? customImageTexture(el.image) : paintingTexture(style);
    const baseAspect = useCustom ? (Number(el.imageAspect) > 0 ? Number(el.imageAspect) : 0.8) : 0.8;
    if (tex) fitTextureCover(tex, baseAspect, artW / artH);
    const artMat = new THREE.MeshStandardMaterial({ map: tex || null, color: tex ? 0xffffff : 0xcdbfa8, roughness: 0.92, metalness: 0 });
    const art = new THREE.Mesh(new THREE.PlaneGeometry(artW, artH), artMat);
    art.position.set(0, H / 2, zF - 15);
    art.userData.noCollide = true;
    g.add(art);
    // ramka wewnętrzna (cień pod matem) — cienki pasek wokół grafiki
    const lipMat = new THREE.MeshStandardMaterial({ color: 0x1f1b17, roughness: 0.8 });
    const lip = 4;
    g.add(mk(artW + 2 * lip, lip, 4, lipMat, 0, H / 2 + artH / 2 + lip / 2, zF - 16));
    g.add(mk(artW + 2 * lip, lip, 4, lipMat, 0, H / 2 - artH / 2 - lip / 2, zF - 16));
    g.add(mk(lip, artH, 4, lipMat, -(artW / 2 + lip / 2), H / 2, zF - 16));
    g.add(mk(lip, artH, 4, lipMat, artW / 2 + lip / 2, H / 2, zF - 16));
    // wieszak na gwoździu (tył obrazu, u góry): cienka blaszka z oczkiem — widoczny po obróceniu obrazu
    const hangerMat = new THREE.MeshStandardMaterial({ color: 0x6b7076, metalness: 0.8, roughness: 0.35 });
    g.add(mk(44, 16, 4, hangerMat, 0, H - fw - 16, -D / 2 + 2));
    g.add(mk(14, 22, 6, hangerMat, 0, H - fw - 24, -D / 2 + 3));
  } else if (el.appliance === 'print') {
    // S328: grafiki 2D z print-art.js — plakaty, gazeta, magazyn, kalendarz ścienny, menu (karta A-frame), tablica ogłoszeń.
    // Lokalnie: x wzdłuż szerokości, y od 0 w górę, przód grafiki na +Z (wiszące) albo góra na +Y (leżące).
    const art = el.art || 'poster-type';
    const kind = printArtKind(art);
    const Wp = Math.max(40, Number(w) || 500), Hp = Math.max(6, Number(h) || 700), Dp = Math.max(4, Number(d) || 28);
    const tex = printTexture(art);
    const artMat = new THREE.MeshStandardMaterial({ map: tex || null, color: tex ? 0xffffff : 0xd9d0bf, roughness: 0.86, metalness: 0, side: THREE.DoubleSide });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xf1ebdd, roughness: 0.94, metalness: 0 });
    const pageEdgeMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c2, roughness: 0.96, metalness: 0 });
    const backMatP = new THREE.MeshStandardMaterial({ color: 0x8a857c, roughness: 0.9, metalness: 0.05 });
    if (kind === 'newspaper' || kind === 'magazine') {
      // Leżąca gazeta/magazyn: stos kartek (boxy) + zadrukowana strona/okładka na górze.
      const pages = Math.max(1, Math.min(4, Math.round(Hp / 3)));
      const ph = Hp / pages;
      for (let i = 0; i < pages; i++) {
        const k = 1 - (pages - 1 - i) * 0.006;
        const m = mk(Wp * k, ph, Dp * k, pageEdgeMat, 0, ph * (i + 0.5), 0);
        m.rotation.y = (i - (pages - 1) / 2) * 0.018;
        g.add(m);
      }
      const top = mk(Wp * 0.994, 1.6, Dp * 0.994, paperMat, 0, Hp - 0.8, 0);
      g.add(top);
      const page = new THREE.Mesh(new THREE.PlaneGeometry(Wp * 0.985, Dp * 0.985), artMat);
      page.rotation.x = -Math.PI / 2;
      page.position.set(0, Hp + 0.35, 0);
      page.receiveShadow = true;
      page.userData.noCollide = true;
      g.add(page);
    } else if (kind === 'menu' || kind === 'hotel-offer') {
      // Karta dań / oferta hotelowa stojąca na stole (A-frame): dwa panele pod kątem + zagięcie u góry i podpórki u dołu.
      const Lp = Math.sqrt(Hp * Hp + (Dp / 2) * (Dp / 2));
      const tilt = Math.atan2(Dp / 2, Hp);
      const front = new THREE.Mesh(new THREE.PlaneGeometry(Wp, Lp), artMat);
      front.rotation.x = -tilt;
      front.position.set(0, Hp / 2, Dp / 4);
      front.castShadow = true; front.receiveShadow = true;
      front.userData.noCollide = true;
      g.add(front);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(Wp, Lp), artMat);
      back.rotation.x = tilt; back.rotation.y = Math.PI;
      back.position.set(0, Hp / 2, -Dp / 4);
      back.castShadow = true; back.receiveShadow = true;
      back.userData.noCollide = true;
      g.add(back);
      const fold = mk(Wp + 4, Math.max(4, Dp * 0.07), Math.max(8, Dp * 0.09), paperMat, 0, Hp - 4, 0);
      g.add(fold);
      const footT = Math.max(4, Dp * 0.07);
      g.add(mk(Wp, footT, 14, paperMat, 0, footT / 2, Dp / 2 - 8));
      g.add(mk(Wp, footT, 14, paperMat, 0, footT / 2, -Dp / 2 + 8));
    } else {
      // Wiszące na ścianie: cienka rama, podobrazie i grafika (canvas 2D) na przodzie (+Z).
      const fw = kind === 'noticeboard' ? Math.max(12, Math.min(Wp, Hp) * 0.028) : Math.max(7, Math.min(Wp, Hp) * 0.016);
      const defFrame = (kind === 'poster-concert' || kind === 'poster-film') ? 'black' : 'wood';
      const fc = PAINTING_FRAME_COLORS[el.frame || defFrame] || PAINTING_FRAME_COLORS.wood;
      const frameMat = new THREE.MeshStandardMaterial({ color: fc.color, metalness: fc.metalness, roughness: fc.roughness });
      const edge = Math.min(Hp * 0.25, 46);
      g.add(mk(Wp, fw + (kind === 'calendar' ? 6 : 0), Dp, frameMat, 0, Hp - fw / 2, 0));
      g.add(mk(Wp, fw, Dp, frameMat, 0, fw / 2, 0));
      g.add(mk(fw, Math.max(10, Hp - 2 * fw), Dp, frameMat, -(Wp / 2 - fw / 2), Hp / 2, 0));
      g.add(mk(fw, Math.max(10, Hp - 2 * fw), Dp, frameMat, Wp / 2 - fw / 2, Hp / 2, 0));
      const innerW = Math.max(10, Wp - 2 * fw), innerH = Math.max(10, Hp - 2 * fw);
      g.add(mk(innerW, innerH, Math.max(4, Dp * 0.3), backMatP, 0, Hp / 2, -Dp / 2 + Math.max(2, Dp * 0.15)));
      const artMesh = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH), artMat);
      const az = kind === 'noticeboard' ? Dp / 2 - 6 : Dp / 2 - 2;
      artMesh.position.set(0, Hp / 2, az);
      artMesh.receiveShadow = true;
      artMesh.userData.noCollide = true;
      g.add(artMesh);
      if (kind === 'calendar') {
        // drut/uchwyt do zawieszenia u góry
        g.add(mk(46, 16, 4, backMatP, 0, Hp - fw - 12, -Dp / 2 + 2));
      }
    }
  } else if (el.appliance === 'bathtub') {
    // Wolnostojąca wanna owalna (akryl biały): zewnętrzna skorupa (extrude z otworem, zaokrąglona),
    // dno misy, odpływ, bateria podłogowa z wylewką i deszczownicą w narożniku wanny.
    const W = Math.max(1400, w || 1700), D = Math.max(650, d || 750), H = Math.max(480, h || 580);
    const acrylic = new THREE.MeshStandardMaterial({ color: 0xf7f9fa, roughness: 0.16, metalness: 0.03 });
    const basinMat = new THREE.MeshStandardMaterial({ color: 0xe9eef1, roughness: 0.22, metalness: 0.03, side: THREE.DoubleSide });
    const chromeB = new THREE.MeshStandardMaterial({ color: 0xc8ced4, metalness: 0.92, roughness: 0.2 });
    const darkChromeB = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.85, roughness: 0.3 });
    const bevel = 14, wallT = 68;
    const rrect = (sw, sd, rr) => {
      const s = new THREE.Shape();
      const x = -sw / 2, y = -sd / 2, r = Math.max(20, Math.min(rr, sw / 2 - 1, sd / 2 - 1));
      s.moveTo(x + r, y);
      s.lineTo(x + sw - r, y); s.quadraticCurveTo(x + sw, y, x + sw, y + r);
      s.lineTo(x + sw, y + sd - r); s.quadraticCurveTo(x + sw, y + sd, x + sw - r, y + sd);
      s.lineTo(x + r, y + sd); s.quadraticCurveTo(x, y + sd, x, y + sd - r);
      s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
      return s;
    };
    const innerW = Math.max(300, W - 2 * (bevel + wallT)), innerD = Math.max(200, D - 2 * (bevel + wallT));
    const outerS = rrect(W - 2 * bevel, D - 2 * bevel, Math.min(W, D) * 0.40);
    const innerS = rrect(innerW, innerD, Math.min(W, D) * 0.40 - wallT * 0.55);
    outerS.holes.push(new THREE.Path(innerS.getPoints(64)));
    const shellH = Math.max(120, H - 2 * bevel);
    const shellGeo = new THREE.ExtrudeGeometry(outerS, { depth: shellH, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 30 });
    shellGeo.rotateX(-Math.PI / 2);
    const shell = new THREE.Mesh(shellGeo, acrylic);
    shell.position.y = bevel; // [0, H]
    shell.castShadow = true; shell.receiveShadow = true;
    g.add(shell);
    // dno misy (wnętrze wanny) + odpływ
    const floorY = Math.max(70, H * 0.20);
    const basinGeo = new THREE.ShapeGeometry(rrect(innerW + 12, innerD + 12, Math.min(W, D) * 0.40 - wallT * 0.55), 28);
    basinGeo.rotateX(-Math.PI / 2);
    const basin = new THREE.Mesh(basinGeo, basinMat);
    basin.position.y = floorY;
    basin.receiveShadow = true;
    g.add(basin);
    const drainX = W * 0.30;
    g.add(cyl(30, 4, chromeB, drainX, floorY + 3, 0, 'y'));
    g.add(cyl(17, 5, darkChromeB, drainX, floorY + 4, 0, 'y'));
    // bateria podłogowa (narożnik przy ścianie, wewnątrz obrysu wanny) + wylewka + deszczownica
    const fx = W / 2 - 110, fz = -D / 2 + 45;
    g.add(cyl(36, 12, chromeB, fx, 6, fz, 'y'));
    g.add(cyl(16, 820, chromeB, fx, 410 + 8, fz, 'y'));
    const bar = (p1, p2, r, mat) => {
      const a = new THREE.Vector3(p1[0], p1[1], p1[2]), b = new THREE.Vector3(p2[0], p2[1], p2[2]);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 16), mat);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      m.castShadow = true; m.receiveShadow = true; g.add(m);
      return m;
    };
    const mx = fx - 185, mz = fz + 240; // wylewka nad misą (ukośnie w głąb wanny)
    bar([fx, 636, fz], [mx, 606, mz], 12, chromeB);
    g.add(cyl(14, 18, chromeB, mx, 596, mz, 'y'));
    g.add(cyl(15, 34, chromeB, fx, 610, fz + 16, 'z')); // pokrętło mieszacza
    // deszczownica: ramię nad misę + kwadratowa głowica
    const rx = fx - 235, rz = fz + 300;
    bar([fx, 814, fz], [rx, 814, rz], 11, chromeB);
    g.add(mk(240, 12, 220, chromeB, rx, 808, rz));
    g.add(mk(220, 5, 200, darkChromeB, rx, 800, rz));
    // uchwyt ręcznej słuchawki na kolumnie
    g.add(cyl(9, 120, chromeB, fx + 26, 520, fz + 6, 'y'));
    g.add(mk(30, 40, 22, chromeB, fx + 26, 590, fz + 6));
  } else if (el.appliance === 'mosaic') {
    // Mozaika szklana na ścianę: płyta fugowa + siatka drobnych płytek (kolory w wierzchołkach — jedna geometria).
    const W = Math.max(300, w || 1200), H = Math.max(300, h || 1200), D = Math.max(8, d || 16);
    const groutM = new THREE.MeshStandardMaterial({ color: 0x8fa3a6, roughness: 0.85, metalness: 0 });
    g.add(mk(W, H, Math.max(4, D - 2), groutM, 0, H / 2, -1)); // płyta pod fugę (tył w z=-D/2)
    const cols = Math.max(4, Math.round(W / 50)), rows = Math.max(4, Math.round(H / 50));
    const tw = W / cols, th = H / rows, gap = Math.max(2, Math.min(6, tw * 0.12));
    const palette = [0x2f6f76, 0x4f9497, 0x69a7a8, 0x9cc7c4, 0xd8c9a3, 0x264653];
    const pos = [], colA = [], nrm = [], idx = [];
    const tmpC = new THREE.Color();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let hsh = Math.sin((c + 1) * 12.9898 + (r + 1) * 78.233) * 43758.5453;
      hsh = hsh - Math.floor(hsh);
      const wave = 0.5 + 0.5 * Math.sin(c * 0.55 + r * 0.35);
      let pick = hsh < 0.28 ? (wave > 0.55 ? 4 : 1) : (hsh > 0.86 ? 5 : (wave > 0.5 ? 0 : 2));
      if (hsh > 0.55 && hsh < 0.62) pick = 3;
      tmpC.setHex(palette[pick]);
      const x0 = -W / 2 + c * tw + gap / 2, x1 = x0 + tw - gap;
      const y0 = r * th + gap / 2, y1 = y0 + th - gap;
      const zf = D / 2 - 1;
      const base = pos.length / 3;
      pos.push(x0, y0, zf, x1, y0, zf, x1, y1, zf, x0, y1, zf);
      for (let k = 0; k < 4; k++) { colA.push(tmpC.r, tmpC.g, tmpC.b); nrm.push(0, 0, 1); }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geo.setIndex(idx);
    const tileMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.08, side: THREE.DoubleSide });
    const tiles = new THREE.Mesh(geo, tileMat);
    tiles.receiveShadow = true;
    g.add(tiles);
  } else if (el.appliance === 'cosmetics') {
    // Kosmetyki łazienkowe na blat: mydelniczka z mydłem, butelki, dozownik z pompką i słoiczek (osadzone na y=0).
    const W = Math.max(160, w || 260), D = Math.max(60, d || 120), H = Math.max(120, h || 200);
    const amber = new THREE.MeshStandardMaterial({ color: 0xb9772f, roughness: 0.18, metalness: 0.05 });
    const creamC = new THREE.MeshStandardMaterial({ color: 0xf2ede2, roughness: 0.35, metalness: 0.02 });
    const mintC = new THREE.MeshStandardMaterial({ color: 0x9dc3b4, roughness: 0.28, metalness: 0.02 });
    const darkC = new THREE.MeshStandardMaterial({ color: 0x3a3f44, roughness: 0.45, metalness: 0.1 });
    const chromeC = new THREE.MeshStandardMaterial({ color: 0xc8ced4, metalness: 0.9, roughness: 0.22 });
    const soapC = new THREE.MeshStandardMaterial({ color: 0xf1dfc2, roughness: 0.78 });
    const S = Math.min(W / 260, D / 120, H / 200);
    const mkS = (bw, bh, bd, mat, x, y, z) => g.add(mk(bw * S, bh * S, bd * S, mat, x * S, y * S, z * S));
    const cylS = (r, hh, mat, x, y, z) => g.add(cyl(r * S, hh * S, mat, x * S, y * S, z * S, 'y'));
    // mydelniczka + mydło
    mkS(100, 14, 74, creamC, -78, 7, 6);
    mkS(78, 26, 54, soapC, -78, 27, 6);
    // wysoka butelka bursztynowa z etykietą
    cylS(24, 150, amber, -30, 75, -8);
    cylS(25, 40, creamC, -30, 78, -8);
    cylS(13, 20, darkC, -30, 160, -8);
    // butelka miętowa z chromowanym korkiem
    cylS(20, 110, mintC, 18, 55, 12);
    cylS(11, 18, chromeC, 18, 119, 12);
    // dozownik z pompką (wylewka w bok)
    cylS(22, 130, creamC, 66, 65, -6);
    cylS(10, 30, chromeC, 66, 145, -6);
    mkS(44, 10, 12, chromeC, 78, 158, -6);
    // słoiczek z nakrętką
    cylS(26, 52, mintC, 98, 26, 30);
    cylS(27, 12, chromeC, 98, 58, 30);
  } else if (el.appliance === 'curtains') {
    // Zasłony: dwie połówki z falowanymi fałdami, zebrane w pasie (tieback) w dolnej części,
    // karnisz z uchwytami i kółkami, lekka szyfonowa zasłonka pod spodem.
    const H = Math.max(1200, h || 2400), W = Math.max(800, w || 2000), D = Math.max(70, d || 160);
    const colHex = CURTAIN_COLORS[el.color] != null ? CURTAIN_COLORS[el.color] : CURTAIN_COLORS.linen;
    const fabric = new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.94, metalness: 0, side: THREE.DoubleSide });
    const sheerM = new THREE.MeshStandardMaterial({ color: 0xf8f3e9, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
    const rodM = new THREE.MeshStandardMaterial({ color: 0x8a6a45, metalness: 0.65, roughness: 0.36 });
    const ringM = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.75, roughness: 0.3 });
    const tieM = new THREE.MeshStandardMaterial({ color: 0xc7a76a, metalness: 0.35, roughness: 0.55 });
    const rodR = Math.max(10, W * 0.0055);
    const rodY = H - rodR - 8;
    const rodZ = -D * 0.5 + 58;
    const rodLen = W + 280;
    const rod = cyl(rodR, rodLen, rodM, 0, rodY, rodZ, 'x');
    g.add(rod);
    for (const sx of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.SphereGeometry(rodR * 1.85, 14, 10), rodM);
      fin.position.set(sx * (rodLen / 2 + rodR * 1.2), rodY, rodZ); fin.castShadow = true; g.add(fin);
      const bx = sx * (W * 0.44);
      g.add(cyl(rodR * 0.55, Math.abs(rodZ + D * 0.5) + 8, rodM, bx, rodY, (-D * 0.5 + rodZ) / 2 - 4, 'z'));
      g.add(cyl(rodR * 1.5, 6, rodM, bx, rodY, -D * 0.5 + 4, 'z'));
    }
    const topY = rodY - rodR - 4, botY = 8;
    const vT = 0.64, hw0 = W * 0.245, folds = 3.2, A = Math.max(16, D * 0.26);
    // a = 0: zasłony spięte w pasie (zakrywają okno); a = 1: zsunięte na boki, zebrane przy karniszu.
    const surfZ = (u, v, side, aIn) => {
      const a = Math.max(0, Math.min(1, aIn || 0));
      const gauss = Math.exp(-Math.pow((v - vT) / 0.14, 2));
      const gaussB = Math.exp(-Math.pow((v - vT) / 0.2, 2));
      const below = Math.max(0, v - vT) / (1 - vT);
      const ws = 1 - 0.36 * gauss * (1 - 0.85 * a) - 0.035 * v - 0.10 * below * (1 - 0.6 * a);
      const narrow = 1 - 0.78 * a;
      const cx = side * (hw0 + W * 0.055 * gauss + a * W * 0.145);
      const x = cx + u * hw0 * ws * narrow;
      const y = topY - v * (topY - botY);
      const amp = A * (0.72 + 0.28 * v) * (1 - 0.22 * gauss) * (1 + 0.18 * a);
      const fold = Math.cos(u * Math.PI * folds * (1 + 1.1 * a) + (side < 0 ? 0.6 : 2.2));
      const z = rodZ + 16 + amp * fold + D * 0.16 * gaussB * (1 - 0.85 * a);
      return [x, y, z, ws, cx, gauss];
    };
    const panelParts = [], bandParts = [];
    const buildPanel = (side) => {
      const NU = 56, NV = 44;
      const pos = new Float32Array((NU + 1) * (NV + 1) * 3);
      const idx = [];
      for (let j = 0; j <= NV; j++) {
        const v = j / NV;
        for (let i = 0; i <= NU; i++) {
          const u = (i / NU) * 2 - 1;
          const p = surfZ(u, v, side, 0);
          const k = (j * (NU + 1) + i) * 3;
          pos[k] = p[0]; pos[k + 1] = p[1]; pos[k + 2] = p[2];
        }
      }
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
        const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d2 = c + 1;
        idx.push(a, c, b, b, c, d2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, fabric);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      g.add(mesh);
      panelParts.push({ geo, side, NU, NV });
      // opaska (przewiązanie) w pasie
      const t = surfZ(0, vT, side, 0);
      const yT = t[1];
      const rX = hw0 * t[3] + 14, rZ = A * 0.72 + 14, zT = rodZ + 16 + D * 0.16;
      const pts = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        pts.push(new THREE.Vector3(t[4] + Math.cos(a) * rX, yT + Math.sin(a) * rZ, zT));
      }
      const curve = new THREE.CatmullRomCurve3(pts, true);
      const band = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, Math.max(9, rodR * 0.75), 8, true), tieM);
      band.castShadow = true; g.add(band);
      bandParts.push(band);
      // kółka na karniszu
      const nRings = 10;
      for (let i = 0; i < nRings; i++) {
        const u = -0.9 + (1.8 * i) / (nRings - 1);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rodR * 1.75, rodR * 0.28, 6, 16), ringM);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(side * hw0 + u * hw0, rodY, rodZ);
        ring.castShadow = true; g.add(ring);
      }
    };
    buildPanel(-1); buildPanel(1);
    coverParts = { kind: 'curtains', panels: panelParts, bands: bandParts, surf: surfZ, _a: null };
    // szyfon pod spodem (delikatna falowana płachta za zasłonami)
    {
      const NU = 40, NV = 8, pos = new Float32Array((NU + 1) * (NV + 1) * 3), idx = [];
      for (let j = 0; j <= NV; j++) {
        const v = j / NV;
        for (let i = 0; i <= NU; i++) {
          const u = (i / NU) * 2 - 1;
          const k = (j * (NU + 1) + i) * 3;
          pos[k] = u * W * 0.44;
          pos[k + 1] = topY - v * (topY - botY);
          pos[k + 2] = rodZ - 4 + 10 * Math.cos(u * Math.PI * 5);
        }
      }
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
        const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d2 = c + 1;
        idx.push(a, c, b, b, c, d2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setIndex(idx); geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, sheerM);
      mesh.userData.noCollide = true;
      g.add(mesh);
    }
  } else if (el.appliance === 'cabinet-grille') {
    // S161: kratka meblowa wpuszczana w drzwi szafki (K-1/K-2 okrągłe z żaluzją, K-3 prostokątna).
    const W = Math.max(24, w || 64), H = Math.max(24, h || 64), D = Math.max(6, d || 12);
    const grp = buildCabinetGrille(el.grilleType || 'k1', { width: W, height: H, depth: D });
    grp.position.y = H / 2;
    g.add(grp);
  } else if (el.appliance === 'desk-socket') {
    // Gniazdo blatowe wpuszczane (okrągłe, klapkowe): kołnierz w blacie, pokrywa z zawiasem i szczeliną, korpus w blacie.
    const W = Math.max(40, w || 110), D = Math.max(40, d || 110), H = Math.max(10, h || 26);
    const R = Math.min(W, D) / 2;
    const alu = new THREE.MeshStandardMaterial({ color: 0x4a4e54, roughness: 0.42, metalness: 0.6 });
    const aluLight = new THREE.MeshStandardMaterial({ color: 0x6d7278, roughness: 0.35, metalness: 0.65 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.85 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.25, metalness: 0.9 });
    const part = (mesh, name) => { mesh.userData.decorPart = name; mesh.userData.isHardware = true; g.add(mesh); return mesh; };
    // korpus pod blatem (widoczny w blacie)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.72, R * 0.72, H * 0.55, 28), alu);
    body.position.y = H * 0.275; part(body, 'body');
    // kołnierz na blacie
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(R, R, Math.min(6, H * 0.28), 36), aluLight);
    bezel.position.y = H - Math.min(6, H * 0.28) / 2; part(bezel, 'bezel');
    // ciemna szczelina wokół pokrywy
    const seam = new THREE.Mesh(new THREE.TorusGeometry(R * 0.72, Math.max(0.8, R * 0.025), 8, 36), dark);
    seam.rotation.x = Math.PI / 2; seam.position.y = H - 0.6; part(seam, 'seam');
    // okrągła klapka (pokrywa)
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.69, R * 0.69, 3, 32), aluLight);
    lid.position.y = H - 2.2; part(lid, 'lid');
    // zawias klapki z tyłu + wycięcie na palec z przodu
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(R * 0.5, 4, 6), chrome);
    hinge.position.set(0, H - 1.6, -R * 0.66); part(hinge, 'hinge');
    const grip = new THREE.Mesh(new THREE.BoxGeometry(R * 0.26, 2.4, 5), dark);
    grip.position.set(0, H - 1.2, R * 0.5); part(grip, 'grip');
    // wewnętrzne gniazdo widoczne w szczelinie (dwa ciemne otwory)
    for (const sx of [-1, 1]) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.09, R * 0.09, 1.2, 14), dark);
      hole.position.set(sx * R * 0.18, H - 3.6, 0); part(hole, 'hole');
    }
  } else if (el.appliance === 'desk-usb') {
    // Gniazdo USB wpuszczane w blat (prostokątne): płytka z portami USB-A i USB-C + dioda.
    const W = Math.max(60, w || 150), H = Math.max(8, h || 22), D = Math.max(30, d || 86);
    const alu = new THREE.MeshStandardMaterial({ color: 0x3d4147, roughness: 0.4, metalness: 0.65 });
    const aluTop = new THREE.MeshStandardMaterial({ color: 0x5c6167, roughness: 0.35, metalness: 0.7 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0f1114, roughness: 0.9 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x2b6fd6, roughness: 0.6 });
    const led = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x2bb673, emissiveIntensity: 0.8, roughness: 0.4 });
    const part = (mesh, name) => { mesh.userData.decorPart = name; mesh.userData.isHardware = true; g.add(mesh); return mesh; };
    const plate = new THREE.Mesh(roundedBoxGeometry(W, H, D, Math.min(8, H * 0.4), 3), alu);
    plate.position.y = H / 2; part(plate, 'plate');
    const top = new THREE.Mesh(new THREE.BoxGeometry(W - 16, 1.6, D - 16), aluTop);
    top.position.y = H - 0.7; part(top, 'top');
    // 2× USB-A (poziome prostokąty na górze)
    for (const x of [-W * 0.28, -W * 0.08]) {
      const port = new THREE.Mesh(new THREE.BoxGeometry(W * 0.13, 2.2, D * 0.11), dark);
      port.position.set(x, H - 0.4, D * 0.06); part(port, 'usb-a');
      const tongue = new THREE.Mesh(new THREE.BoxGeometry(W * 0.09, 0.8, D * 0.05), blue);
      tongue.position.set(x, H + 0.5, D * 0.06); part(tongue, 'usb-a');
    }
    // USB-C (zaokrąglony owal)
    const uc = new THREE.Mesh(new THREE.BoxGeometry(W * 0.12, 2.2, D * 0.075), dark);
    uc.position.set(W * 0.22, H - 0.4, D * 0.06); part(uc, 'usb-c');
    const ucTongue = new THREE.Mesh(new THREE.BoxGeometry(W * 0.08, 0.7, D * 0.03), aluTop);
    ucTongue.position.set(W * 0.22, H + 0.45, D * 0.06); part(ucTongue, 'usb-c');
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 1.2, 12), led);
    dot.position.set(W * 0.38, H - 0.2, -D * 0.22); part(dot, 'led');
  } else if (el.appliance === 'rauvolet') {
    // S161: żaluzja meblowa Rauvolet (drzwi roletowe): kaseta górna, prowadnice boczne, listki i listwa dolna z uchwytem.
    const W = Math.max(120, w || 450), H = Math.max(150, h || 600), D = Math.max(16, d || 40);
    const aluM = new THREE.MeshStandardMaterial({ color: 0xd4d7da, roughness: 0.42, metalness: 0.55 });
    const slatM = new THREE.MeshStandardMaterial({ color: 0xc9cdd1, roughness: 0.46, metalness: 0.5 });
    const frameM = new THREE.MeshStandardMaterial({ color: 0xaeb3b8, roughness: 0.5, metalness: 0.45 });
    const darkM = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.8 });
    const part = (mesh, name) => { mesh.userData.decorPart = name; mesh.userData.isHardware = true; g.add(mesh); return mesh; };
    const cassH = Math.min(60, H * 0.14);
    const railW = Math.max(10, W * 0.045);
    const botH = Math.min(28, H * 0.08);
    const cas = new THREE.Mesh(new THREE.BoxGeometry(W, cassH, D), aluM);
    cas.position.y = H - cassH / 2; part(cas, 'cassette');
    const casTop = new THREE.Mesh(new THREE.BoxGeometry(W + 4, 4, D + 2), frameM);
    casTop.position.y = H - 2; part(casTop, 'cassette');
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(railW, H - cassH, D * 0.78), frameM);
      rail.position.set(sx * (W / 2 - railW / 2), (H - cassH) / 2, D * 0.02); part(rail, 'frame');
    }
    const bot = new THREE.Mesh(new THREE.BoxGeometry(W - 2 * railW, botH, D * 0.72), aluM);
    bot.position.y = botH / 2; part(bot, 'bottom');
    const grip = new THREE.Mesh(new THREE.BoxGeometry(Math.min(120, W * 0.32), botH * 0.55, 8), frameM);
    grip.position.set(0, botH * 0.5, D * 0.4); part(grip, 'grip');
    // listki (żaluzja): gęsto ułożone poziome lamele pod kaseta, w ramce
    const slatTop = H - cassH - 4, slatBot = botH + 6;
    const span = Math.max(20, slatTop - slatBot);
    const slatN = Math.max(6, Math.round(span / 15));
    const slatW = Math.max(20, W - 2 * railW - 4);
    const slatStep = span / slatN;
    for (let i = 0; i < slatN; i++) {
      const y = slatBot + slatStep * (i + 0.5);
      const sl = new THREE.Mesh(new THREE.BoxGeometry(slatW, Math.max(5, slatStep * 0.86), 3.2), slatM);
      sl.position.set(0, y, D * 0.08);
      sl.rotation.x = 0.42;
      part(sl, 'slat');
    }
    // ciemne tło za listwami (wnętrze skrzynki)
    const back = new THREE.Mesh(new THREE.BoxGeometry(W - 2 * railW - 8, span, 1.4), darkM);
    back.position.set(0, slatBot + span / 2, -D * 0.2); part(back, 'back');
  } else if (el.appliance && String(el.appliance).indexOf('wow-') === 0) { const wg = buildWowAppliance(THREE, el); if (wg) g.add(wg); }
  if (coverParts) applyCoverParts(coverParts, coverParts.kind === 'curtains' ? (el.curtainOpen ? 1 : 0) : el.open);
  return coverParts;
}
