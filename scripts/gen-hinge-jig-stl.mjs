// S624: generator wzornika (jig) do wiercenia/frezowania zawiasów Ø35 — binarny STL.
// Płyta 120×80×8 mm: 1× otwór Ø35 (kubek zawiasu), 2× Ø8 (kołki, rozstaw 48 mm), 2× Ø5 (śruby, rozstaw 44 mm).
// Użycie: node scripts/gen-hinge-jig-stl.mjs [wyjście.stl]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
// Vendored three.module.js jest ESM, ale leży pod .js w pakiecie type=commonjs — ładujemy przez tymczasowy .mjs.
const thisFile = fileURLToPath(import.meta.url);
const threeSrc = path.resolve(path.dirname(thisFile), '../public/vendor/three/three.module.js');
const threeTmp = path.join(os.tmpdir(), 'stolarz-three-' + process.pid + '-' + Date.now() + '.mjs');
fs.copyFileSync(threeSrc, threeTmp);
let THREE;
try { THREE = await import(pathToFileURL(threeTmp).href); } finally { try { fs.unlinkSync(threeTmp); } catch (e) {} }

export const JIG_SPEC = Object.freeze({
  plate: { width: 120, height: 80, thickness: 8 },
  cup: { dia: 35, x: 0, y: 0 },
  dowels: { dia: 8, count: 2, spacing: 48 },
  screws: { dia: 5, count: 2, spacing: 44 }
});

export function buildJigGeometry(spec) {
  const s = spec || JIG_SPEC;
  const W = s.plate.width, H = s.plate.height, T = s.plate.thickness;
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, -H / 2);
  shape.lineTo(W / 2, -H / 2);
  shape.lineTo(W / 2, H / 2);
  shape.lineTo(-W / 2, H / 2);
  shape.closePath();
  const addHole = (x, y, r) => {
    const p = new THREE.Path();
    p.absarc(x, y, r, 0, Math.PI * 2, true);
    shape.holes.push(p);
  };
  addHole(s.cup.x, s.cup.y, s.cup.dia / 2);
  for (let i = 0; i < s.dowels.count; i++) {
    const x = (i - (s.dowels.count - 1) / 2) * s.dowels.spacing;
    addHole(x, 0, s.dowels.dia / 2);
  }
  for (let i = 0; i < s.screws.count; i++) {
    const y = (i - (s.screws.count - 1) / 2) * s.screws.spacing;
    addHole(0, y, s.screws.dia / 2);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 40 });
  geo.computeVertexNormals();
  return geo;
}

function writeBinarySTL(geo, file) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute('position');
  const triCount = Math.floor(pos.count / 3);
  const buf = Buffer.alloc(84 + triCount * 50);
  buf.write('Stolarz hinge jig O35 (S624) - 120x80x8 mm', 0, 80, 'ascii');
  buf.writeUInt32LE(triCount, 80);
  let off = 84;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < triCount; i++) {
    a.fromBufferAttribute(pos, i * 3);
    b.fromBufferAttribute(pos, i * 3 + 1);
    c.fromBufferAttribute(pos, i * 3 + 2);
    ab.subVectors(b, a); ac.subVectors(c, a); n.crossVectors(ab, ac);
    if (n.lengthSq() > 0) n.normalize();
    buf.writeFloatLE(n.x, off); buf.writeFloatLE(n.y, off + 4); buf.writeFloatLE(n.z, off + 8);
    buf.writeFloatLE(a.x, off + 12); buf.writeFloatLE(a.y, off + 16); buf.writeFloatLE(a.z, off + 20);
    buf.writeFloatLE(b.x, off + 24); buf.writeFloatLE(b.y, off + 28); buf.writeFloatLE(b.z, off + 32);
    buf.writeFloatLE(c.x, off + 36); buf.writeFloatLE(c.y, off + 40); buf.writeFloatLE(c.z, off + 44);
    buf.writeUInt16LE(0, off + 48);
    off += 50;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
  return { triangles: triCount, bytes: buf.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(thisFile)) {
  const out = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(thisFile), '../public/stl/wzornik-zawias-35.stl');
  const geo = buildJigGeometry();
  const info = writeBinarySTL(geo, out);
  geo.dispose();
  console.log('STL:', out, 'trojkaty:', info.triangles, 'bajty:', info.bytes);
}
