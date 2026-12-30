// Eksport sceny Three.js do OBJ + MTL (Wavefront) — dla programów, które nie czytają GLB/FBX
// (starsze CAD, SketchUp, kokpity, strony klientów). Jednostki = mm sceny, osie bez zmian.
// Geometrie i materiały pochodzą z gltf-export.sceneToMeshes (transformacje świata wplecione).
import { sceneToMeshes } from './gltf-export.js';
import { fmt4 } from './format.js';

// Nie-liczba → '0'; liczby z 4 miejscami po przecinku (wspólny fmt4 z format.js).
const fmt = (n) => (Number.isFinite(Number(n)) ? fmt4(n) : '0');

function safeIdent(s, fallback) {
  const t = String(s == null ? '' : s).trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_.-]/g, '_');
  return t || fallback;
}

function materialNames(meshes) {
  const map = new Map();
  const used = new Set();
  for (const m of meshes) {
    const mat = m.material || {};
    if (map.has(mat)) continue;
    const base = safeIdent(mat.name, 'material');
    let name = base;
    if (used.has(name)) {
      let k = 2;
      while (used.has(base + '_' + k)) k++;
      name = base + '_' + k;
    }
    used.add(name);
    map.set(mat, name);
  }
  return map;
}

export function exportSceneOBJ(root, opts) {
  const o = opts || {};
  const meshes = sceneToMeshes(root);
  const names = materialNames(meshes);
  const mtlFile = safeIdent(o.mtl || 'projekt.mtl', 'projekt.mtl');
  const lines = ['# Stolarz OBJ export', '# units: mm (model coordinates)', 'mtllib ' + mtlFile];
  let vBase = 1, vnBase = 1, vtBase = 1;
  const groupUsed = new Set();

  meshes.forEach((m, mi) => {
    const pos = m.positions || [];
    const vcount = Math.floor(pos.length / 3);
    if (!vcount) return;
    const nrm = m.normals || [];
    const hasNormals = nrm.length >= vcount * 3 && nrm.some((v) => Math.abs(v) > 1e-6);
    const uvs = m.uvs && m.uvs.length >= vcount * 2 ? m.uvs : null;
    const idx = m.indices && m.indices.length ? m.indices : null;
    let gname = safeIdent(m.name, 'mesh' + (mi + 1));
    if (groupUsed.has(gname)) { let k = 2; while (groupUsed.has(gname + '_' + k)) k++; gname = gname + '_' + k; }
    groupUsed.add(gname);
    lines.push('o ' + gname);
    lines.push('g ' + gname);
    const mat = m.material && typeof m.material === 'object' ? m.material : null;
    if (mat) lines.push('usemtl ' + (names.get(mat) || 'material'));
    for (let i = 0; i < vcount; i++) lines.push('v ' + fmt(pos[i * 3]) + ' ' + fmt(pos[i * 3 + 1]) + ' ' + fmt(pos[i * 3 + 2]));
    if (uvs) for (let i = 0; i < vcount; i++) lines.push('vt ' + fmt(uvs[i * 2]) + ' ' + fmt(uvs[i * 2 + 1]));
    if (hasNormals) for (let i = 0; i < vcount; i++) lines.push('vn ' + fmt(nrm[i * 3]) + ' ' + fmt(nrm[i * 3 + 1]) + ' ' + fmt(nrm[i * 3 + 2]));
    const triCount = idx ? Math.floor(idx.length / 3) : Math.floor(vcount / 3);
    for (let t = 0; t < triCount; t++) {
      const f = [0, 1, 2].map((k) => {
        const vi = idx ? Number(idx[t * 3 + k]) : t * 3 + k;
        return { v: vBase + vi, vt: vtBase + vi, vn: vnBase + vi };
      });
      let ftext;
      if (uvs && hasNormals) ftext = f.map((x) => x.v + '/' + x.vt + '/' + x.vn).join(' ');
      else if (uvs) ftext = f.map((x) => x.v + '/' + x.vt).join(' ');
      else if (hasNormals) ftext = f.map((x) => x.v + '//' + x.vn).join(' ');
      else ftext = f.map((x) => String(x.v)).join(' ');
      lines.push('f ' + ftext);
    }
    vBase += vcount;
    if (uvs) vtBase += vcount;
    if (hasNormals) vnBase += vcount;
  });
  return lines.join('\n') + '\n';
}

export function exportSceneMTL(root) {
  const meshes = sceneToMeshes(root);
  const names = materialNames(meshes);
  const lines = ['# Stolarz MTL export', '# units: mm'];
  const done = new Set();
  for (const m of meshes) {
    const mat = m.material || {};
    const name = names.get(m.material);
    if (!name || done.has(name)) continue;
    done.add(name);
    const col = Array.isArray(mat.color) && mat.color.length >= 3 ? mat.color : [0.8, 0.8, 0.8, 1];
    const opacity = col.length > 3 && Number.isFinite(col[3]) ? col[3] : 1;
    const rough = Number.isFinite(mat.roughness) ? mat.roughness : 0.6;
    const metal = Number.isFinite(mat.metallic) ? mat.metallic : 0;
    lines.push('newmtl ' + name);
    lines.push('Ka ' + fmt(col[0] * 0.2) + ' ' + fmt(col[1] * 0.2) + ' ' + fmt(col[2] * 0.2));
    lines.push('Kd ' + fmt(col[0]) + ' ' + fmt(col[1]) + ' ' + fmt(col[2]));
    lines.push('Ks ' + fmt(0.04 + metal * 0.5) + ' ' + fmt(0.04 + metal * 0.5) + ' ' + fmt(0.04 + metal * 0.5));
    lines.push('Ns ' + fmt(Math.max(1, (1 - rough) * 500 + 1)));
    lines.push('d ' + fmt(opacity));
    lines.push('illum 2');
    lines.push('');
  }
  return lines.join('\n');
}
