// S381: "Kuchnia WOW v2" — autorskie procedury: ceramika rzemieślnicza (ecru/terakota/grafit), mosiężne oprawy 2700 K
// (opalowy pendant, kinkiet, wspornik półki) i gałąź oliwna. Czysta geometria THREE (bez DOM) — wołane z appliances.js
// dla el.appliance zaczynającego się od 'wow-'. Kolory: el.color (ceramika), mosiądz #B08D57.
export const WOW_BRASS = 0xb08d57;
export const WOW_CERAMICS = { ecru: '#d8c7ae', terracotta: '#b5643c', graphite: '#3b3c38' };

function std(THREE, color, roughness, metalness) {
  return new THREE.MeshStandardMaterial({ color, roughness: roughness == null ? 0.55 : roughness, metalness: metalness || 0 });
}
function put(THREE, g, geo, mat, x, y, z, glow) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x || 0, y || 0, z || 0);
  m.castShadow = true; m.receiveShadow = true;
  if (glow) m.userData.isLampGlow = true;
  g.add(m);
  return m;
}

// Profile naczyń (promień, wysokość) w 0..1 — obracane w LatheGeometry.
const PROF = {
  bowl: [[0.06, 0], [0.34, 0], [0.70, 0.10], [0.92, 0.38], [1.0, 0.78], [0.97, 0.96], [0.9, 1.0], [0.86, 0.93], [0.86, 0.62], [0.6, 0.26], [0.06, 0.16]],
  vase: [[0.3, 0], [0.46, 0.02], [0.56, 0.16], [0.86, 0.42], [1.0, 0.62], [0.86, 0.82], [0.46, 0.9], [0.38, 0.94], [0.4, 1.0], [0.36, 1.0], [0.34, 0.9], [0.8, 0.8], [0.92, 0.62], [0.78, 0.42], [0.5, 0.2], [0.4, 0.06]],
  jar: [[0.44, 0], [0.52, 0.03], [0.96, 0.2], [1.0, 0.62], [0.92, 0.86], [0.62, 0.93], [0.56, 0.97], [0.58, 1.0], [0.52, 1.0], [0.5, 0.94], [0.88, 0.84], [0.94, 0.62], [0.9, 0.26], [0.46, 0.12]],
  cup: [[0.46, 0], [0.5, 0.02], [0.96, 0.05], [1.0, 0.88], [0.94, 1.0], [0.9, 0.98], [0.9, 0.12], [0.5, 0.12]],
  bottle: [[0.4, 0], [0.46, 0.03], [0.96, 0.3], [1.0, 0.55], [0.8, 0.68], [0.36, 0.78], [0.3, 0.9], [0.34, 1.0], [0.28, 1.0], [0.26, 0.86], [0.74, 0.64], [0.9, 0.54], [0.88, 0.34], [0.42, 0.12]]
};
const RND = (i) => { const x = Math.sin(i * 12.9898 + 4.1415) * 43758.5453; return x - Math.floor(x); };

function vessel(THREE, key, w, h, mat) {
  const pts = PROF[key].map((p) => new THREE.Vector2(Math.max(1, p[0] * w * 0.5), Math.max(0, p[1] * h)));
  const geo = new THREE.LatheGeometry(pts, 36);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}
function segment(THREE, g, a, b, r, mat) {
  const dir = new THREE.Vector3().subVectors(b, a); const len = Math.max(1, dir.length());
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, len, 6), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  m.castShadow = true; g.add(m);
  return m;
}

function ceramic(THREE, key, el, w, h, col) {
  const g = new THREE.Group();
  const mat = std(THREE, col, 0.58, 0.0); mat.side = THREE.DoubleSide;
  g.add(vessel(THREE, key, w, h, mat));
  if (key === 'jar') { // pokrywka z gałką (grafit)
    const lid = std(THREE, new THREE.Color(col).multiplyScalar(0.82), 0.5, 0);
    put(THREE, g, new THREE.CylinderGeometry(w * 0.3, w * 0.33, Math.max(10, h * 0.06), 24), lid, 0, h * 0.98, 0);
    put(THREE, g, new THREE.SphereGeometry(w * 0.075, 14, 10), lid, 0, h * 1.03, 0);
  }
  if (key === 'bowl' && el.fill === 'olives') { // misa z oliwkami (zielone + ciemne) — S720: drobniejsze elipsoidalne oliwki ułożone w misce (nie kule jak kulki)
    const o1 = std(THREE, 0x7f8a56, 0.42, 0), o2 = std(THREE, 0x4a5634, 0.45, 0), o3 = std(THREE, 0x2f3824, 0.48, 0);
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963 + RND(i + 3) * 0.45;
      const layer = i < 9 ? 0 : 1; // druga warstwa wyżej i bliżej środka
      const rr = w * (layer ? 0.16 : 0.24) * (0.7 + 0.3 * RND(i + 11));
      const mat = i % 4 === 0 ? o3 : (i % 3 ? o1 : o2);
      const geo = new THREE.SphereGeometry(w * (0.042 + 0.006 * RND(i + 23)), 14, 10);
      const m = put(THREE, g, geo, mat, Math.cos(a) * rr, h * (layer ? 0.84 : 0.74) + RND(i + 31) * h * 0.02, Math.sin(a) * rr);
      m.scale.set(1.18, 0.88, 0.96);
      m.rotation.set(RND(i + 5) * 0.5, a, RND(i + 17) * 0.6);
    }
  }
  return g;
}

// S739: świece krwisto-czerwone — trzy świece z czerwonego wosku na ciemnej tacy, knoty.
function candles(THREE, el, w, h, d, col) {
  const g = new THREE.Group();
  const trayMat = std(THREE, 0x26272a, 0.55, 0.35);
  const body = std(THREE, col || '#8b0000', 0.52, 0.04); body.side = THREE.DoubleSide;
  const wax = std(THREE, 0xc9b8a4, 0.7, 0);
  const wick = std(THREE, 0x1b1410, 0.9, 0);
  const ty = Math.max(8, h * 0.06);
  put(THREE, g, new THREE.CylinderGeometry(Math.min(w, d) * 0.42, Math.min(w, d) * 0.45, ty, 28), trayMat, 0, ty / 2, 0);
  const specs = [{ x: -w * 0.18, z: 0, r: 0.13, hh: 0.8 }, { x: w * 0.02, z: d * 0.08, r: 0.11, hh: 0.62 }, { x: w * 0.19, z: -d * 0.04, r: 0.09, hh: 0.46 }];
  specs.forEach((s, i) => {
    const r = w * s.r, hh = h * s.hh;
    put(THREE, g, new THREE.CylinderGeometry(r, r * 1.04, hh, 20), body, s.x, ty + hh / 2, s.z);
    put(THREE, g, new THREE.CylinderGeometry(r * 0.9, r * 0.94, hh * 0.05, 20), wax, s.x, ty + hh * 0.975, s.z);
    put(THREE, g, new THREE.CylinderGeometry(r * 0.05, r * 0.05, Math.max(6, hh * 0.08), 6), wick, s.x, ty + hh + Math.max(6, hh * 0.08) / 2, s.z);
  });
  return g;
}

// S739: krwisto-czerwone kwiaty (róże) w czerwonym wazonie — łodygi, liście, płatki.
function redFlowers(THREE, el, w, h, d, col) {
  const g = new THREE.Group();
  const vaseMat = std(THREE, col || '#8b0000', 0.46, 0.05); vaseMat.side = THREE.DoubleSide;
  const vaseH = Math.min(h * 0.38, Math.max(160, h * 0.34));
  g.add(vessel(THREE, 'vase', Math.min(w * 0.55, 220), vaseH, vaseMat));
  const stemMat = std(THREE, 0x2f3d24, 0.75, 0), leafMat = std(THREE, 0x3f4f2c, 0.7, 0);
  const petals = [std(THREE, 0x8b0000, 0.55, 0), std(THREE, 0xa31515, 0.5, 0), std(THREE, 0x6e0505, 0.6, 0)];
  const centerMat = std(THREE, 0x2a0b0b, 0.7, 0);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const ang = i * 2.399 + RND(i + 5) * 0.5;
    const spread = Math.min(w, d) * 0.34 * (0.45 + 0.55 * RND(i + 13));
    const top = new THREE.Vector3(Math.cos(ang) * spread, h * (0.72 + 0.22 * RND(i + 7)), Math.sin(ang) * spread);
    const base = new THREE.Vector3(Math.cos(ang) * 12, vaseH * 0.88, Math.sin(ang) * 12);
    segment(THREE, g, base, top, 3.2, stemMat);
    const lp = base.clone().lerp(top, 0.45 + 0.25 * RND(i + 3));
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 5), leafMat);
    leaf.position.copy(lp); leaf.scale.set(w * 0.06, 2.2, w * 0.028); leaf.rotation.set(RND(i + 2) * 0.9, ang, 0.5); leaf.castShadow = true; g.add(leaf);
    const bloomR = Math.max(22, Math.min(w * 0.09, 34));
    const bm = petals[i % petals.length];
    for (let p = 0; p < 5; p++) {
      const pa = p * (Math.PI * 2 / 5) + RND(i * 7 + p) * 0.3;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(bloomR * 0.62, 10, 8), bm);
      petal.position.set(top.x + Math.cos(pa) * bloomR * 0.62, top.y + Math.sin(pa) * bloomR * 0.35, top.z + Math.sin(pa) * bloomR * 0.62);
      petal.scale.set(1, 0.55, 1); petal.rotation.set(RND(p + 3), pa, 0); petal.castShadow = true; g.add(petal);
    }
    put(THREE, g, new THREE.SphereGeometry(bloomR * 0.42, 10, 8), centerMat, top.x, top.y + bloomR * 0.1, top.z);
  }
  return g;
}

function oliveBranch(THREE, el, w, h, d, col) {
  const g = new THREE.Group();
  const vaseH = Math.min(h * 0.42, Math.max(110, h * 0.34));
  const vmat = std(THREE, col, 0.6, 0.0); vmat.side = THREE.DoubleSide;
  g.add(vessel(THREE, 'vase', Math.min(w * 0.6, 280), vaseH, vmat));
  const twig = std(THREE, 0x5b4a35, 0.82, 0);
  const l1 = std(THREE, 0x7c8a66, 0.72, 0), l2 = std(THREE, 0x66744f, 0.74, 0), l3 = std(THREE, 0x94a07c, 0.7, 0);
  const leafGeo = new THREE.SphereGeometry(1, 8, 5);
  const spreadMax = Math.min(w, d) * 0.42;
  for (let s = 0; s < 5; s++) {
    const ang = s * 1.257 + RND(s + 7) * 0.9;
    const top = new THREE.Vector3(Math.cos(ang) * spreadMax * (0.35 + 0.5 * RND(s + 1)), h * (0.84 + 0.14 * RND(s + 2)), Math.sin(ang) * spreadMax * (0.35 + 0.5 * RND(s + 4)));
    const base = new THREE.Vector3(Math.cos(ang) * 10, vaseH * 0.84, Math.sin(ang) * 10);
    const mid = base.clone().lerp(top, 0.55); mid.x += (RND(s + 21) - 0.5) * w * 0.28; mid.z += (RND(s + 31) - 0.5) * d * 0.28;
    segment(THREE, g, base, mid, 3.6, twig);
    segment(THREE, g, mid, top, 2.6, twig);
    for (let k = 0; k < 9; k++) {
      const t = 0.3 + 0.68 * (k / 8);
      const p = base.clone().lerp(top, t);
      if (t < 0.55) p.lerp(mid, 0.4 * (1 - t / 0.55));
      const side = k % 2 ? 1 : -1;
      const off = w * 0.09 * (0.7 + 0.6 * RND(s * 13 + k));
      const leaf = new THREE.Mesh(leafGeo, (s + k) % 3 === 0 ? l3 : ((s + k) % 2 ? l1 : l2));
      leaf.position.set(p.x + side * off, p.y + (RND(k + s * 7) - 0.5) * h * 0.04, p.z + (RND(k * 3 + s) - 0.5) * off * 1.2);
      leaf.scale.set(w * 0.085, 1.8, w * 0.03);
      leaf.rotation.set(RND(k + s) * 1.2, ang + side * 0.6, side * 0.7 + (RND(k * 5 + s) - 0.5) * 0.8);
      leaf.castShadow = true; g.add(leaf);
    }
  }
  return g;
}

function pendant(THREE, el, w, h, d) {
  const g = new THREE.Group();
  const R = Math.max(70, Math.min(w, d) / 2);
  const H = Math.max(R * 2 + 140, h);
  const brass = std(THREE, WOW_BRASS, 0.42, 0.8);
  const opal = new THREE.MeshStandardMaterial({ color: 0xfff1dc, emissive: 0xffc98a, emissiveIntensity: 1, roughness: 0.42, metalness: 0 });
  opal.userData.lampBaseEmissive = 0.62;
  const cy = -(H - R); // środek kuli — dół klosza równo na -H (78 cm nad blatem)
  const topY = cy + R, capH = 32;
  put(THREE, g, new THREE.CylinderGeometry(56, 62, 18, 24), brass, 0, -9, 0); // podsufitka
  const cableTop = -18, cableBot = topY + capH - 4, cableLen = Math.max(20, cableTop - cableBot);
  put(THREE, g, new THREE.CylinderGeometry(3.2, 3.2, cableLen, 8), brass, 0, (cableTop + cableBot) / 2, 0); // linka
  put(THREE, g, new THREE.CylinderGeometry(R * 0.3, R * 0.38, capH, 24), brass, 0, topY + capH / 2 - 3, 0); // głowica
  const globe = put(THREE, g, new THREE.SphereGeometry(R, 36, 26), opal, 0, cy, 0, true);
  globe.userData.lampBaseEmissive = 0.62;
  return g;
}

function sconce(THREE, el, w, h, d) {
  const g = new THREE.Group();
  const brass = std(THREE, WOW_BRASS, 0.42, 0.8);
  const opal = new THREE.MeshStandardMaterial({ color: 0xfff1dc, emissive: 0xffc98a, emissiveIntensity: 1, roughness: 0.42, metalness: 0 });
  opal.userData.lampBaseEmissive = 0.55;
  const R = Math.max(42, Math.min(w * 0.5, h * 0.3));
  const sy = h * 0.62, sz = d * 0.14;
  put(THREE, g, new THREE.CylinderGeometry(34, 34, 8, 24), brass, 0, h * 0.42, -d / 2 + 4).rotation.x = Math.PI / 2; // tarcza
  put(THREE, g, new THREE.CylinderGeometry(6, 6, d * 0.5, 12), brass, 0, h * 0.42, -d / 2 + d * 0.26).rotation.x = Math.PI / 2; // ramię
  put(THREE, g, new THREE.CylinderGeometry(8, 8, sy - h * 0.42 - R * 0.6, 10), brass, 0, (h * 0.42 + sy - R * 0.6) / 2, sz);
  put(THREE, g, new THREE.CylinderGeometry(R * 0.42, R * 0.5, 18, 20), brass, 0, sy + R * 0.92, sz);
  const shade = put(THREE, g, new THREE.SphereGeometry(R, 28, 20), opal, 0, sy, sz, true);
  shade.userData.lampBaseEmissive = 0.55;
  return g;
}

function bracket(THREE, el, w, h, d) {
  const g = new THREE.Group();
  const brass = std(THREE, WOW_BRASS, 0.4, 0.78);
  put(THREE, g, new THREE.BoxGeometry(w, h, 6), brass, 0, h / 2, -d / 2 + 3); // płytka na ścianie
  put(THREE, g, new THREE.BoxGeometry(w, 7, d - 4), brass, 0, h - 3.5, 2); // ramię pod półką (góra = h)
  const a = new THREE.Vector3(0, h * 0.16, -d / 2 + 6), b = new THREE.Vector3(0, h - 12, -d / 2 + 10 + d * 0.48);
  segment(THREE, g, a, b, 4.5, brass); // skośny zastrzał
  return g;
}

// S385: ramka 4 mm wokół zlewu (grafit #3B3C38) — czytelna na ciemnym lastryku; górna płaszczyzna na y = h.
function sinkframe(THREE, el, w, h, d) {
  const g = new THREE.Group();
  const mat = std(THREE, el.color || '#3b3c38', 0.52, 0.0);
  const wd = 4, H = Math.max(2, h || 6);
  put(THREE, g, new THREE.BoxGeometry(wd, H, d), mat, -(w / 2 - wd / 2), H / 2, 0);
  put(THREE, g, new THREE.BoxGeometry(wd, H, d), mat, (w / 2 - wd / 2), H / 2, 0);
  put(THREE, g, new THREE.BoxGeometry(w - 2 * wd, H, wd), mat, 0, H / 2, -(d / 2 - wd / 2));
  put(THREE, g, new THREE.BoxGeometry(w - 2 * wd, H, wd), mat, 0, H / 2, (d / 2 - wd / 2));
  return g;
}

// S402: książki w monochromie (ecru / oliwka / grafit, akcent terakota) — stos 3–4 tomów zamiast kolorowego GLB.
function books(THREE, el, w, h, d) {
  const g = new THREE.Group();
  const pal = ['#d8c7ae', '#4f5b45', '#3b3c38']; // S432: książki tylko ecru/oliwka/grafit (koniec kolorowych stosów)
  const off = Math.round((Number(el.grain) || 0) + (Number(el.width) || 0)) % pal.length;
  const n = 4, bh = Math.max(18, (h || 180) / n);
  for (let i = 0; i < n; i++) {
    const bw = w * (0.78 + 0.2 * Math.sin(i * 2.1 + 1.3)), bd = d * (0.86 + 0.12 * Math.cos(i * 1.7));
    const mat = std(THREE, pal[(i + off) % pal.length], 0.82, 0.0);
    const b = put(THREE, g, new THREE.BoxGeometry(bw, bh * 0.82, bd), mat, (i % 2 ? 1 : -1) * (w - bw) * 0.35, bh * (i + 0.5), (i % 3 - 1) * (d - bd) * 0.3);
    b.rotation.y = (i % 2 ? 1 : -1) * 0.09;
    put(THREE, g, new THREE.BoxGeometry(bw * 0.9, bh * 0.06, 2), std(THREE, '#d8c7ae', 0.7, 0.0), b.position.x, bh * i + bh * 0.72, b.position.z + bd * 0.42); // jasny rant kartek
  }
  return g;
}

// S438: dywan tkany — podniesienie 10–15 mm (cień + splot + lamówka + frędzle na krótszych bokach).
function rug(THREE, el, w, h, d) {
  const g = new THREE.Group();
  const baseHex = (typeof el.color === 'string' && /^#[0-9a-f]{6}$/i.test(el.color)) ? el.color : '#d9cebc';
  const base = new THREE.Color(baseHex);
  const H = Math.min(15, Math.max(10, Number(h) || 14));
  const matBody = std(THREE, base, 0.97, 0.0);
  const matLight = std(THREE, base.clone().lerp(new THREE.Color(0xffffff), 0.12), 0.97, 0.0);
  const matDark = std(THREE, base.clone().multiplyScalar(0.78), 0.97, 0.0);
  const matShadow = std(THREE, base.clone().multiplyScalar(0.36), 1.0, 0.0);
  const shortZ = w <= d; // krótsze boki: na osi Z (gdy d≥w), inaczej na X
  const fringe = Math.max(34, Math.min(70, Math.min(w, d) * 0.045));
  put(THREE, g, new THREE.BoxGeometry(w - 6, 3, d - 6), matShadow, 0, 1.5, 0); // delikatny cień pod dywanem
  const bodyW = shortZ ? w : w - 2 * fringe, bodyD = shortZ ? d - 2 * fringe : d;
  const bodyY = 3, bodyH = Math.max(4, H - 5), topY = bodyY + bodyH;
  put(THREE, g, new THREE.BoxGeometry(bodyW, bodyH, bodyD), matBody, 0, bodyY + bodyH / 2, 0);
  // prążki splotu (tkana faktura) — delikatnie jaśniejsze pasy na górze
  for (let i = 1; i < 7; i++) {
    const t = i / 7;
    if (shortZ) put(THREE, g, new THREE.BoxGeometry(bodyW - 48, 1.6, 5), matLight, 0, topY + 0.8, -bodyD / 2 + bodyD * t);
    else put(THREE, g, new THREE.BoxGeometry(5, 1.6, bodyD - 48), matLight, -bodyW / 2 + bodyW * t, topY + 0.8, 0);
  }
  // lamówka (ramka 26 mm) — ciemniejszy brzeg tkaniny
  const bw = 26;
  put(THREE, g, new THREE.BoxGeometry(bodyW, 2, bw), matDark, 0, topY + 1, -(bodyD / 2 - bw / 2));
  put(THREE, g, new THREE.BoxGeometry(bodyW, 2, bw), matDark, 0, topY + 1, bodyD / 2 - bw / 2);
  put(THREE, g, new THREE.BoxGeometry(bw, 2, bodyD - 2 * bw), matDark, -(bodyW / 2 - bw / 2), topY + 1, 0);
  put(THREE, g, new THREE.BoxGeometry(bw, 2, bodyD - 2 * bw), matDark, bodyW / 2 - bw / 2, topY + 1, 0);
  // frędzle na krótszych bokach (pęczki w obrysie dywanu)
  if (shortZ) {
    for (let x = -w / 2 + 28; x <= w / 2 - 28; x += 52) for (const sz of [-1, 1]) put(THREE, g, new THREE.BoxGeometry(14, 5, fringe - 4), matLight, x, 5, sz * (bodyD / 2 + (fringe - 4) / 2));
  } else {
    for (let z = -d / 2 + 28; z <= d / 2 - 28; z += 52) for (const sx of [-1, 1]) put(THREE, g, new THREE.BoxGeometry(fringe - 4, 5, 14), matLight, sx * (bodyW / 2 + (fringe - 4) / 2), 5, z);
  }
  return g;
}

// S438: dywan kilim — geometryczny wzór (romby oliwka/ecru/grafit na terakocie), rama, frędzle, cień.
function kilim(THREE, el, w, h, d) {
  const g = new THREE.Group();
  const H = Math.min(15, Math.max(10, Number(h) || 14));
  const field = std(THREE, new THREE.Color('#b5643c'), 0.97, 0.0);
  const olive = std(THREE, new THREE.Color('#4f5b45'), 0.97, 0.0);
  const ecru = std(THREE, new THREE.Color('#e6dccb'), 0.97, 0.0);
  const graphite = std(THREE, new THREE.Color('#3b3c38'), 0.97, 0.0);
  const shadow = std(THREE, new THREE.Color('#5a3424'), 1.0, 0.0);
  const shortZ = w <= d;
  const fringe = Math.max(34, Math.min(70, Math.min(w, d) * 0.045));
  put(THREE, g, new THREE.BoxGeometry(w - 6, 3, d - 6), shadow, 0, 1.5, 0);
  const bodyW = shortZ ? w : w - 2 * fringe, bodyD = shortZ ? d - 2 * fringe : d;
  // S506: ciało niższe o 3 mm — romby z podniesieniem anty-z-fight (do +3.2 mm) mieszczą się w grubości ≤ 15 mm
  const bodyY = 3, bodyH = Math.max(3, H - 8), topY = bodyY + bodyH;
  put(THREE, g, new THREE.BoxGeometry(bodyW, bodyH, bodyD), field, 0, bodyY + bodyH / 2, 0);
  const border = (inset, bw, mat) => {
    const bwid = bodyW - 2 * inset, bdep = bodyD - 2 * inset;
    put(THREE, g, new THREE.BoxGeometry(bwid, 2, bw), mat, 0, topY + 1, -(bdep / 2 - bw / 2));
    put(THREE, g, new THREE.BoxGeometry(bwid, 2, bw), mat, 0, topY + 1, bdep / 2 - bw / 2);
    put(THREE, g, new THREE.BoxGeometry(bw, 2, bdep - 2 * bw), mat, -(bwid / 2 - bw / 2), topY + 1, 0);
    put(THREE, g, new THREE.BoxGeometry(bw, 2, bdep - 2 * bw), mat, bwid / 2 - bw / 2, topY + 1, 0);
  };
  border(18, 46, graphite);
  border(78, 12, ecru);
  // S506: romby w kolumnie nachodzą na siebie (skok 0.15·D < przekątna 0.30·W·√2) — każdy kolejny o 0.6 mm wyżej,
  // żeby ich górne płaszczyzny nie były współpłaszczyznowe (koniec migotania / z-fightingu).
  const diamond = (size, mat, x, z, lift) => { const m = put(THREE, g, new THREE.BoxGeometry(size, 2, size), mat, x, topY + 1 + (lift || 0), z); m.rotation.y = Math.PI / 4; };
  const cols = [olive, ecru, graphite];
  for (let i = 0; i < 5; i++) diamond(bodyW * 0.30, cols[i % 3], 0, -bodyD * 0.30 + i * (bodyD * 0.15), (i + 1) * 0.6);
  for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) diamond(bodyW * 0.12, cols[(i + 1) % 3], sx * bodyW * 0.28, -bodyD * 0.33 + i * (bodyD * 0.22), 0.3 + i * 0.6);
  if (shortZ) {
    for (let x = -w / 2 + 28; x <= w / 2 - 28; x += 52) for (const sz of [-1, 1]) put(THREE, g, new THREE.BoxGeometry(14, 5, fringe - 4), ecru, x, 5, sz * (bodyD / 2 + (fringe - 4) / 2));
  } else {
    for (let z = -d / 2 + 28; z <= d / 2 - 28; z += 52) for (const sx of [-1, 1]) put(THREE, g, new THREE.BoxGeometry(fringe - 4, 5, 14), ecru, sx * (bodyW / 2 + (fringe - 4) / 2), 5, z);
  }
  return g;
}
export function buildWowAppliance(THREE, el) {
  const a = String((el && el.appliance) || '');
  const w = Math.max(20, Number(el && el.width) || 300), h = Math.max(20, Number(el && el.height) || 300), d = Math.max(20, Number(el && el.depth) || w);
  const col = (typeof el.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(el.color)) ? el.color : '#d8c7ae';
  if (a === 'wow-pendant') return pendant(THREE, el, w, h, d);
  if (a === 'wow-sconce') return sconce(THREE, el, w, h, d);
  if (a === 'wow-bracket') return bracket(THREE, el, w, h, d);
  if (a === 'wow-sinkframe') return sinkframe(THREE, el, w, h, d);
  if (a === 'wow-rug') return rug(THREE, el, w, h, d);
  if (a === 'wow-kilim') return kilim(THREE, el, w, h, d);
  if (a === 'wow-books') return books(THREE, el, w, h, d);
  if (a === 'wow-olive-branch') return oliveBranch(THREE, el, w, h, d, col);
  if (a === 'wow-candle') return candles(THREE, el, w, h, d, col); // S739: krwisto-czerwone świece
  if (a === 'wow-red-flowers') return redFlowers(THREE, el, w, h, d, col); // S739: krwisto-czerwone kwiaty
  if (a === 'wow-bowl' || a === 'wow-vase' || a === 'wow-jar' || a === 'wow-cup' || a === 'wow-bottle') return ceramic(THREE, a.slice(4), el, w, h, col);
  return null;
}
