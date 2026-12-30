// S558/S561: precyzyjne modele uchwytów meblowych (Belmeb, audyt T5) — proceduralne w three.js.
// Każdy wpis to wiersz katalogu HANDLES (id/sku/nazwa/cena netto/montaż) + specyfikacja geometrii (precise):
// family, c/c, długość całkowita, przekrój, wystep, materiał/wykończenie i sposób mocowania do frontu.
// S561: ceny w katalogu NETTO (brutto z T5 / (1+marża 25%)/(1+VAT 23%)) — po marży i VAT w wycenie daje kwotę z T5;
//       profile krawędziowe (GROOVE/UKW-5) rysowane w krawędzi frontu (scene-handles: addEdgeProfileHandle), bez śrub na licu.
import * as THREE from 'three';

// Przelicznik brutto→netto dla domyślnych stawek wyceny (marża 25%, VAT 23%): 1.25 * 1.23 = 1.5375.
export const HANDLE_GROSS_FACTOR = 1.5375;

const FIN = {
  black: { finish: 0x2a2c30, finishId: 'black', metalness: 0.25, roughness: 0.62, finishName: 'czarny mat' },
  satin: { finish: 0xd8dde2, finishId: 'brushedSteel', metalness: 0.45, roughness: 0.42, finishName: 'satyna' },
  inox: { finish: 0xe2e7eb, finishId: 'brushedSteel', metalness: 0.5, roughness: 0.3, finishName: 'inox' },
  gold: { finish: 0xe3bf5f, finishId: 'gold', metalness: 0.55, roughness: 0.28, finishName: 'złoty szczotkowany' },
  chrome: { finish: 0xf0f4f7, finishId: 'chrome', metalness: 0.6, roughness: 0.12, finishName: 'chrom' },
  brass: { finish: 0xd9b56d, finishId: 'brass', metalness: 0.5, roughness: 0.32, finishName: 'mosiądz' },
  alu: { finish: 0xd7dce1, finishId: 'brushedSteel', metalness: 0.45, roughness: 0.4, finishName: 'aluminium' }
};

const ROWS = [];
function row(o) {
  const fin = FIN[o.fin] || FIN.black;
  const netto = Math.round((o.price / HANDLE_GROSS_FACTOR) * 100) / 100;
  const p = Object.assign({ family: o.family, model: o.model, series: o.series, total: o.total, cc: o.cc || 0, proj: o.proj || 0,
    dia: o.dia || 0, profile: o.profile || '', mount: o.mount, material: o.material || '', finishName: o.finishName || '',
    priceGross: o.price, priceNet: netto }, o.extra || {});
  ROWS.push({
    id: o.id, sku: o.sku, name: o.namePl, nameEn: o.nameEn, labelKey: 'handle.precise.' + o.id,
    type: o.type, finish: fin.finish, finishId: fin.finishId, metalness: fin.metalness, roughness: fin.roughness,
    len: o.type === 'knob' ? 0 : (o.len != null ? o.len : (o.cc || 0)),
    size: o.type === 'knob' ? (o.dia || 30) : 0,
    price: netto, priceGross: o.price, mountHoles: o.type === 'knob' ? 1 : (o.mountHoles != null ? o.mountHoles : 0),
    precise: p
  });
}

// ── #1–#2 GROOVE (listwowy/krawędziowy, aluminium czarny mat) ──────────────
row({ id: 'groove-160', sku: 'belmeb-groove-160', family: 'groove', model: 'GROOVE 160', series: 'GROOVE', type: 'profile', fin: 'black',
  namePl: 'Uchwyt listwowy GROOVE 160, czarny mat', nameEn: 'GROOVE 160 edge pull, matte black', price: 9.77,
  len: 190, total: 190, cc: 160, proj: 12, profile: 'prostokąt 22×10, r 3', mount: 'edge-groove', material: 'aluminium', finishName: 'czarny mat' });
row({ id: 'groove-320', sku: 'belmeb-groove-320', family: 'groove', model: 'GROOVE 320', series: 'GROOVE', type: 'profile', fin: 'black',
  namePl: 'Uchwyt listwowy GROOVE 320, czarny mat', nameEn: 'GROOVE 320 edge pull, matte black', price: 16.80,
  len: 350, total: 350, cc: 320, proj: 12, profile: 'prostokąt 22×10, r 3', mount: 'edge-groove', material: 'aluminium', finishName: 'czarny mat' });
// ── #3 HEXA C-160 ──────────────────────────────────────────────────────────
row({ id: 'hexa-c-160', sku: 'belmeb-hexa-c-160', family: 'hexa', model: 'HEXA C-160', series: 'HEXA', type: 'profile', fin: 'black',
  namePl: 'Uchwyt listwowy HEXA C-160, czarny mat', nameEn: 'HEXA C-160 edge pull, matte black', price: 9.83,
  len: 190, total: 190, cc: 160, proj: 11, profile: 'sześciokąt 19 mm', mount: 'front-hex', material: 'aluminium', finishName: 'czarny mat', mountHoles: 2 });
// ── #4–#5 UKW-5 3500 (profil krawędziowy cięty na wymiar) ──────────────────
row({ id: 'ukw5-3500-aluminum', sku: 'belmeb-ukw5-3500-aluminum', family: 'ukw5', model: 'UKW-5 3500', series: 'UKW-5', type: 'profile', fin: 'alu',
  namePl: 'Profil UKW-5 3500 mm, aluminium (cięty na wymiar)', nameEn: 'UKW-5 3500 mm profile, aluminium (cut to size)', price: 140.75,
  len: 3500, total: 3500, cc: 0, proj: 11, profile: 'ceownik 20×11', mount: 'edge-groove', material: 'aluminium', finishName: 'aluminium', extra: { cut: true } });
row({ id: 'ukw5-3500-inox', sku: 'belmeb-ukw5-3500-inox', family: 'ukw5', model: 'UKW-5 3500 Inox', series: 'UKW-5', type: 'profile', fin: 'inox',
  namePl: 'Profil UKW-5 3500 mm, stal nierdzewna (cięty na wymiar)', nameEn: 'UKW-5 3500 mm profile, stainless steel (cut to size)', price: 220.93,
  len: 3500, total: 3500, cc: 0, proj: 11, profile: 'ceownik 20×11', mount: 'edge-groove', material: 'stal nierdzewna', finishName: 'inox', extra: { cut: true } });
// ── #6–#10 RE10 (relingowy, rurka Ø10, 2 śruby od frontu) ──────────────────
const re10 = (cc, fin, price, opt) => {
  const o = opt || {};
  const total = cc + 60;
  const fname = { satin: 'satyna', black: 'czarny mat', inox: 'inox' }[fin] || fin;
  row({ id: 're10-' + cc + '-' + fin, sku: 'belmeb-re10-' + fname.replace(/ /g, '-') + '-' + cc, family: 're10', model: 'RE10', series: 'RE10', type: 'bar', fin,
    namePl: 'Uchwyt relingowy RE10, ' + fname + ', ' + cc + ' mm', nameEn: 'RE10 rail handle, ' + (o.finEn || fname) + ', ' + cc + ' mm', price,
    len: cc, total, cc, proj: 32, dia: 10, profile: 'rurka Ø10, słupek Ø8', mount: 'front-2-screws', material: o.material || 'metal (Gamet)', finishName: fname, mountHoles: 2 });
};
re10(96, 'satin', 8.93, { finEn: 'satin' });
re10(128, 'satin', 9.30, { finEn: 'satin' });
re10(160, 'satin', 10.06, { finEn: 'satin' });
re10(320, 'satin', 15.19, { finEn: 'satin' });
re10(128, 'black', 9.30, { finEn: 'matte black' });
re10(640, 'inox', 29.77, { finEn: 'inox', material: 'stal nierdzewna' });
// ── #11 UU17 128 czarny mat ────────────────────────────────────────────────
row({ id: 'uu17-128-black', sku: 'belmeb-uu17-128-black', family: 'uu17', model: 'UU17', series: 'UU17', type: 'bar', fin: 'black',
  namePl: 'Uchwyt prętowy UU17, czarny mat, 128 mm', nameEn: 'UU17 bow handle, matte black, 128 mm', price: 12.57,
  len: 128, total: 140, cc: 128, proj: 34, dia: 12, profile: 'pręt Ø12, gięty U', mount: 'front-2-screws', material: 'metal', finishName: 'czarny mat', mountHoles: 2 });
// ── #12 NORD 128/160 ───────────────────────────────────────────────────────
row({ id: 'nord-128-black', sku: 'belmeb-nord-128-black', family: 'nord', model: 'NORD', series: 'NORD', type: 'bar', fin: 'black',
  namePl: 'Uchwyt prętowy NORD, czarny mat, 128 mm', nameEn: 'NORD bar handle, matte black, 128 mm', price: 7.59,
  len: 128, total: 168, cc: 128, proj: 28, dia: 12, profile: 'pręt Ø12, słupek stożkowy', mount: 'front-2-screws', material: 'metal', finishName: 'czarny mat', mountHoles: 2 });
row({ id: 'nord-160-black', sku: 'belmeb-nord-160-black', family: 'nord', model: 'NORD', series: 'NORD', type: 'bar', fin: 'black',
  namePl: 'Uchwyt prętowy NORD, czarny mat, 160 mm', nameEn: 'NORD bar handle, matte black, 160 mm', price: 10.18,
  len: 160, total: 200, cc: 160, proj: 28, dia: 12, profile: 'pręt Ø12, słupek stożkowy', mount: 'front-2-screws', material: 'metal', finishName: 'czarny mat', mountHoles: 2 });
// ── #13 UN34 128 złoty ─────────────────────────────────────────────────────
row({ id: 'un34-128-gold', sku: 'belmeb-un34-128-gold', family: 'un34', model: 'UN34', series: 'UN34', type: 'bar', fin: 'gold',
  namePl: 'Uchwyt prętowy UN34, złoty szczotkowany, 128 mm', nameEn: 'UN34 bar handle, brushed gold, 128 mm', price: 11.76,
  len: 128, total: 172, cc: 128, proj: 34, dia: 12, profile: 'pręt Ø12, słupek Ø8, róża Ø18', mount: 'front-2-screws', material: 'metal', finishName: 'złoty szczotkowany', mountHoles: 2 });
// ── #14 Techno C-1146 ──────────────────────────────────────────────────────
row({ id: 'techno-c1146-128-black', sku: 'belmeb-techno-c1146-128-black', family: 'techno', model: 'Techno C-1146', series: 'Techno', type: 'bar', fin: 'black',
  namePl: 'Uchwyt prętowy Techno C-1146, czarny mat, 128 mm', nameEn: 'Techno C-1146 bar handle, matte black, 128 mm', price: 16.63,
  len: 128, total: 172, cc: 128, proj: 34, dia: 12, profile: 'pręt kwadratowy 12×12', mount: 'front-2-screws', material: 'metal', finishName: 'czarny mat', mountHoles: 2 });
// ── #15–#18 wpuszczane (frez w licu frontu) ────────────────────────────────
row({ id: 'e6-096', sku: 'belmeb-e6-096', family: 'e6', model: 'E6 096', series: 'E6', type: 'profile', fin: 'alu',
  namePl: 'Uchwyt wpuszczany E6 096, aluminium, 96 mm', nameEn: 'E6 096 recessed pull, aluminium, 96 mm', price: 9.96,
  len: 100, total: 100, cc: 96, proj: 3, profile: 'wnęka 96×44, ramka r 8', mount: 'routed-recess', material: 'aluminium', finishName: 'aluminium' });
row({ id: 'md15-128', sku: 'belmeb-md15-128', family: 'md15', model: 'MD15', series: 'MD15', type: 'profile', fin: 'black',
  namePl: 'Uchwyt wpuszczany MD15, czarny mat, 128 mm', nameEn: 'MD15 recessed pull, matte black, 128 mm', price: 19.38,
  len: 132, total: 132, cc: 128, proj: 3, profile: 'wnęka 128×44, ramka r 4', mount: 'routed-recess', material: 'metal', finishName: 'czarny mat' });
row({ id: 'b226-black', sku: 'belmeb-b226-black', family: 'b226', model: 'B226', series: 'B226', type: 'profile', fin: 'black',
  namePl: 'Uchwyt wpuszczany B226, czarny', nameEn: 'B226 recessed push pull, black', price: 5.02,
  len: 56, total: 56, cc: 0, proj: 2.5, profile: 'wnęka 55×48, klapka push', mount: 'push-recess', material: 'metal/tworzywo', finishName: 'czarny' });
row({ id: 'dipo-black', sku: 'belmeb-dipo-black', family: 'dipo', model: 'DIPO', series: 'DIPO', type: 'profile', fin: 'black',
  namePl: 'Uchwyt wpuszczany DIPO, czarny mat', nameEn: 'DIPO recessed pull, matte black', price: 41.51,
  len: 204, total: 204, cc: 0, proj: 6, profile: 'wnęka 200×32 ze skośną klapką', mount: 'routed-recess', material: 'metal', finishName: 'czarny mat' });
// ── #19–#20 gałki MILAN A-246 / GG43 ───────────────────────────────────────
const milan = (fin, price, finPl, finEn) => row({ id: 'milan-a246-' + fin, sku: 'belmeb-milan-a246-' + fin, family: 'milan', model: 'MILAN A-246', series: 'MILAN', type: 'knob', fin,
  namePl: 'Gałka MILAN A-246, ' + finPl + ', Ø30', nameEn: 'MILAN A-246 knob, ' + finEn + ', Ø30', price,
  dia: 30, total: 30, proj: 28, profile: 'grzybek Ø30, trzonek Ø12', mount: 'front-1-screw', material: 'metal', finishName: finPl });
milan('chrome', 7.20, 'chrom', 'chrome');
milan('brass', 7.20, 'patyna na mosiądzu', 'brass patina');
milan('alu', 7.27, 'aluminium', 'aluminium');
const gg43 = (fin, price, finPl, finEn) => row({ id: 'gg43-' + fin, sku: 'belmeb-gg43-' + fin, family: 'gg43', model: 'GG43', series: 'GG43', type: 'knob', fin,
  namePl: 'Gałka GG43, ' + finPl + ', Ø30', nameEn: 'GG43 knob, ' + finEn + ', Ø30', price,
  dia: 30, total: 30, proj: 24, profile: 'walec Ø30, krawędź fazowana', mount: 'front-1-screw', material: 'metal', finishName: finPl });
gg43('satin', 8.38, 'satyna', 'satin');
gg43('chrome', 10.23, 'chrom', 'chrome');

export const PRECISE_HANDLES = ROWS;

// ── geometria ──────────────────────────────────────────────────────────────
function mkMesh(g, geo, mat, part, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x || 0, y || 0, z || 0);
  m.castShadow = true; m.receiveShadow = false;
  m.userData.handlePart = part;
  m.userData.isHardware = true;
  g.add(m);
  return m;
}
function rosette(g, mat, x, y, z, r, h, part) {
  const m = mkMesh(g, new THREE.CylinderGeometry(r, r, h || 2, 20), mat, part || 'rosette', x || 0, y || 0, (z || 0) + (h || 2) / 2);
  m.rotation.x = Math.PI / 2;
  return m;
}
function screwHead(g, mat, x, y, z) {
  const m = mkMesh(g, new THREE.CylinderGeometry(2.6, 2.6, 0.8, 12), mat, 'screw', x, y, z);
  m.rotation.x = Math.PI / 2;
  return m;
}
function darkOf(mat) { const d = mat.clone(); d.color.multiplyScalar(0.1); d.metalness = 0.08; d.roughness = 0.92; return d; }
function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
// ramka z otworem — S561: płaska/zlicowana z licem (depth ~1 mm), ciemna wnęka + skośna półka chwytna
function recessFrame(g, mat, w, h, r, holeW, holeH, depth) {
  const d = Math.min(1.0, depth || 1.0);
  const outer = roundedRect(w, h, Math.min(r, Math.min(w, h) / 2 - 0.1));
  const hole = roundedRect(holeW, holeH, Math.min(r * 0.7, Math.min(holeW, holeH) / 2 - 0.1));
  outer.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(outer, { depth: d, bevelEnabled: false, curveSegments: 6 });
  const frame = mkMesh(g, geo, mat, 'frame', 0, 0, 0);
  mkMesh(g, new THREE.BoxGeometry(Math.max(4, holeW - 2), Math.max(4, holeH - 2), 0.6), darkOf(mat), 'recess', 0, 0, 0.35);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(Math.max(8, holeW - 6), Math.max(3, holeH * 0.22), 1.6), mat);
  lip.position.set(0, -holeH / 2 + holeH * 0.16, 1.0); lip.rotation.x = -0.5;
  lip.castShadow = true; lip.userData.handlePart = 'lip'; lip.userData.isHardware = true; g.add(lip);
  return frame;
}

export function addPreciseHandle(g, spec, mat, spanLimit) {
  const p = spec && spec.precise;
  if (!p) return false;
  const fam = p.family;
  const cc = (p.cc != null && Number(p.cc) > 0) ? Number(p.cc) : (Number(spec.len) || 128);
  const L = (n) => { const m = mkMesh(g, new THREE.CylinderGeometry(5, 5, n, 20), mat, 'grip', 0, 0, 0); m.rotation.z = Math.PI / 2; return m; };
  if (fam === 're10') {
    const proj = p.proj || 32, total = p.total || cc + 60, r = 5, barLen = total - 2 * r;
    const bar = L(barLen); bar.position.z = proj;
    for (const sx of [-1, 1]) {
      mkMesh(g, new THREE.SphereGeometry(r, 14, 10), mat, 'cap', sx * barLen / 2, 0, proj);
      const post = mkMesh(g, new THREE.CylinderGeometry(4, 4, proj - 2, 14), mat, 'post', sx * cc / 2, 0, proj / 2 + 1);
      post.rotation.x = Math.PI / 2;
      rosette(g, mat, sx * cc / 2, 0, 0, 8, 2);
      screwHead(g, mat, sx * cc / 2, 0, 2.25);
    }
    return true;
  }
  if (fam === 'uu17') {
    const proj = p.proj || 34, r = 6, h = cc / 2;
    const pts = [
      new THREE.Vector3(-h, 0, 0.5), new THREE.Vector3(-h, 0, 4), new THREE.Vector3(-h, 0, proj - 10),
      new THREE.Vector3(-h + 3, 0, proj - 3), new THREE.Vector3(-h + 12, 0, proj),
      new THREE.Vector3(0, 0, proj),
      new THREE.Vector3(h - 12, 0, proj), new THREE.Vector3(h - 3, 0, proj - 3), new THREE.Vector3(h, 0, proj - 10),
      new THREE.Vector3(h, 0, 4), new THREE.Vector3(h, 0, 0.5)
    ];
    mkMesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, r, 12, false), mat, 'grip');
    for (const sx of [-1, 1]) { rosette(g, mat, sx * h, 0, 0, 6, 2); screwHead(g, mat, sx * h, 0, 2.25); }
    for (const sx of [-1, 1]) { const c = mkMesh(g, new THREE.CylinderGeometry(6, 6, 4, 16), mat, 'collar', sx * h, 0, 4); c.rotation.x = Math.PI / 2; }
    return true;
  }
  if (fam === 'nord') {
    const proj = p.proj || 28, total = p.total || cc + 40, r = 6, barLen = total - 2 * r;
    const bar = mkMesh(g, new THREE.CylinderGeometry(r, r, barLen, 20), mat, 'grip', 0, 0, proj); bar.rotation.z = Math.PI / 2;
    for (const sx of [-1, 1]) {
      mkMesh(g, new THREE.SphereGeometry(r, 14, 10), mat, 'cap', sx * barLen / 2, 0, proj);
      const post = mkMesh(g, new THREE.CylinderGeometry(4, 5.5, proj - 2, 14), mat, 'post', sx * cc / 2, 0, proj / 2 + 1);
      post.rotation.x = Math.PI / 2;
      rosette(g, mat, sx * cc / 2, 0, 0, 7.5, 2);
      screwHead(g, mat, sx * cc / 2, 0, 2.25);
    }
    return true;
  }
  if (fam === 'un34') {
    const proj = p.proj || 34, total = p.total || cc + 44, r = 6, barLen = total - 2 * r;
    const bar = mkMesh(g, new THREE.CylinderGeometry(r, r, barLen, 22), mat, 'grip', 0, 0, proj); bar.rotation.z = Math.PI / 2;
    for (const sx of [-1, 1]) {
      mkMesh(g, new THREE.SphereGeometry(r, 14, 10), mat, 'cap', sx * barLen / 2, 0, proj);
      const post = mkMesh(g, new THREE.CylinderGeometry(4, 4, proj - 2, 16), mat, 'post', sx * cc / 2, 0, proj / 2 + 1); post.rotation.x = Math.PI / 2;
      rosette(g, mat, sx * cc / 2, 0, 0, 9, 2);
      screwHead(g, mat, sx * cc / 2, 0, 2.25);
    }
    return true;
  }
  if (fam === 'techno') {
    const proj = p.proj || 34, total = p.total || cc + 44;
    mkMesh(g, new THREE.BoxGeometry(total, 12, 12), mat, 'grip', 0, 0, proj);
    for (const sx of [-1, 1]) {
      mkMesh(g, new THREE.BoxGeometry(12, 12, proj - 2), mat, 'post', sx * cc / 2, 0, proj / 2 + 1);
      mkMesh(g, new THREE.BoxGeometry(18, 18, 2), mat, 'rosette', sx * cc / 2, 0, 1);
      const sc = mkMesh(g, new THREE.CylinderGeometry(2.6, 2.6, 0.8, 12), mat, 'screw', sx * cc / 2, 0, 2.25); sc.rotation.x = Math.PI / 2;
    }
    return true;
  }
  if (fam === 'groove') {
    // Podgląd (makeHandleGroup): profil prostokątny 22×10 r3 + warga + ciemny rowek; w scenie addEdgeProfileHandle w krawędzi frontu.
    const total = p.total || 190;
    const shape = roundedRect(10, 22, 3);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: total, bevelEnabled: false, curveSegments: 6 });
    geo.translate(0, 0, -total / 2); geo.rotateY(-Math.PI / 2);
    mkMesh(g, geo, mat, 'profile', 0, 0, 5);
    mkMesh(g, new THREE.BoxGeometry(total - 2, 3, 12), mat, 'lip', 0, 9.5, 6);
    mkMesh(g, new THREE.BoxGeometry(total - 10, 4, 1.6), darkOf(mat), 'recess', 0, 2.5, 10.3);
    return true;
  }
  if (fam === 'hexa') {
    const total = p.total || 190, proj = p.proj || 11;
    const body = mkMesh(g, new THREE.CylinderGeometry(9.5, 9.5, total, 6), mat, 'profile', 0, 0, proj); body.rotation.z = Math.PI / 2;
    for (const sx of [-1, 1]) {
      const foot = mkMesh(g, new THREE.CylinderGeometry(4.5, 4.5, proj - 1, 12), mat, 'post', sx * cc / 2, 0, (proj - 1) / 2 + 0.5); foot.rotation.x = Math.PI / 2;
      rosette(g, mat, sx * cc / 2, 0, 0, 7.5, 1.6);
      screwHead(g, mat, sx * cc / 2, 0, 1.95);
    }
    return true;
  }
  if (fam === 'ukw5') {
    // Podgląd: ceownik wpuszczany w krawędź (w scenie: addEdgeProfileHandle, cięty na wymiar frontu).
    const cut = Math.max(80, Math.min(Number(spanLimit) || 900, p.total || 3500));
    const pts = [[0, -10], [6, -10], [6, -5], [1.5, -5], [1.5, 5], [6, 5], [6, 10], [0, 10]];
    const shape = new THREE.Shape();
    pts.forEach((q, i) => { if (i === 0) shape.moveTo(q[0], q[1]); else shape.lineTo(q[0], q[1]); });
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: cut, bevelEnabled: false });
    geo.translate(0, 0, -cut / 2); geo.rotateY(-Math.PI / 2);
    mkMesh(g, geo, mat, 'profile', 0, 0, 0);
    mkMesh(g, new THREE.BoxGeometry(cut - 8, 5, 1.2), darkOf(mat), 'recess', 0, 0, 6.1);
    return true;
  }
  if (fam === 'e6' || fam === 'md15') {
    const w = fam === 'e6' ? 100 : 132, h = fam === 'e6' ? 46 : 44, hw = fam === 'e6' ? 84 : 116, hh = fam === 'e6' ? 30 : 30;
    recessFrame(g, mat, w, h, fam === 'e6' ? 10 : 4, hw, hh, 1.0);
    return true;
  }
  if (fam === 'b226') {
    recessFrame(g, mat, 55, 48, 6, 41, 34, 1.0);
    const btn = mat.clone(); btn.color.multiplyScalar(0.55); btn.roughness = 0.7;
    mkMesh(g, new THREE.BoxGeometry(34, 26, 1.2), btn, 'push', 0, 0, 1.0);
    return true;
  }
  if (fam === 'dipo') {
    recessFrame(g, mat, 204, 32, 3, 184, 14, 1.0);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(190, 7, 1.2), mat);
    lip.position.set(0, -4.5, 1.0); lip.rotation.x = -0.5; lip.castShadow = true; lip.userData.handlePart = 'lip'; lip.userData.isHardware = true; g.add(lip);
    return true;
  }
  if (fam === 'milan' || fam === 'gg43') {
    const rad = (p.dia || 30) / 2;
    const pts = fam === 'milan'
      ? [[0, 0], [13, 0], [13, 2], [7, 2.5], [6, 9], [8, 12], [rad, 15], [rad + 0.3, 19], [rad * 0.86, 24], [rad * 0.5, 27], [0, 28]]
      : [[0, 0], [12.5, 0], [12.5, 2], [7.5, 2.5], [7, 8], [rad, 11], [rad, 19], [rad * 0.9, 23], [rad * 0.5, 24.5], [0, 25]];
    const curve = pts.map((q) => new THREE.Vector2(q[0], q[1]));
    const geo = new THREE.LatheGeometry(curve, 32);
    geo.rotateX(Math.PI / 2);
    mkMesh(g, geo, mat, 'knob', 0, 0, 0);
    rosette(g, mat, 0, 0, 0, 14, 2, 'rosette');
    // S561: śruba montażowa schowana od spodu (pod różą), nie na czubku gałki
    const sc = mkMesh(g, new THREE.CylinderGeometry(2.6, 2.6, 2.4, 12), mat, 'screwHidden', 0, 0, -0.6); sc.rotation.x = Math.PI / 2;
    return true;
  }
  return false;
}

export { FIN as PRECISE_FINISH, darkOf as darkMetalOf };
