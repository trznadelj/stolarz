// Kodowanie GLB (glTF 2.0 binary) z materiałami PBR — czysty JavaScript, bez zależności.
// Wejście: lista siatek { name, positions, normals, uvs, indices, material }.
//   material: { name, color:[r,g,b,a], metallic:0..1, roughness:0..1,
//               baseColorTexture?, normalTexture?, roughnessTexture?: { data:ArrayBuffer|Uint8Array, mimeType:'image/png'|'image/jpeg', scale? } }
// Wynik: ArrayBuffer gotowy do zapisu jako .glb.
//
// Zgodność: glTF 2.0. Wspiera współczynniki PBR (baseColorFactor / metallicFactor /
// roughnessFactor) oraz opcjonalne tekstury: koloru (baseColorTexture), mapy normal (normalTexture)
// i mapy metallic-roughness (roughnessTexture -> metallicRoughnessTexture, G=roughness, B=metallic).

// Domyślne współczynniki PBR (wspólne z gltf-export.js i boxMesh).
export const DEFAULT_PBR = { baseColor: [0.8, 0.8, 0.8, 1], metallic: 0.02, roughness: 0.5 };

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'

function pad4(n) { return (n + 3) & ~3; }
function align(offset, a) { return (offset + a - 1) & ~(a - 1); }

function floatRange(arr, comps) {
  let min = new Array(comps).fill(Infinity), max = new Array(comps).fill(-Infinity);
  for (let i = 0; i < arr.length; i += comps) {
    for (let c = 0; c < comps; c++) {
      const v = arr[i + c];
      if (v < min[c]) min[c] = v;
      if (v > max[c]) max[c] = v;
    }
  }
  if (!isFinite(min[0])) { min = new Array(comps).fill(0); max = new Array(comps).fill(0); }
  return { min: min.map(round6), max: max.map(round6) };
}
function uintRange(arr) {
  let min = 0xffffffff, max = 0;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] < min) min = arr[i];
    if (arr[i] > max) max = arr[i];
  }
  if (min === 0xffffffff) { min = 0; max = 0; }
  return { min, max };
}
function round6(v) { return Math.round(v * 1e6) / 1e6; }

export function encodeGLB(meshes) {
  const meshList = Array.isArray(meshes) ? meshes : [];

  // --- 1) zebranie unikalnych materiałów (po referencji obiektu) i ich tekstur ---
  // Dedup po referencji: dwa osobne anonimowe materiały (oba z nazwą 'material')
  // nie mogą zostać sklejone (inaczej ściany dziedziczą teksturę podłogi).
  const materialIndexMap = new Map();
  const usedMaterialNames = new Set();
  const materials = [];
  const images = []; // { data, mimeType, name }
  const imageIndexByData = new Map(); // deduplikacja obrazow (te same bajty PNG np. wspolna mapa roughness)
  const addImage = (data, mimeType, name) => {
    if (imageIndexByData.has(data)) return imageIndexByData.get(data);
    images.push({ data, mimeType: mimeType || 'image/png', name });
    imageIndexByData.set(data, images.length - 1);
    return images.length - 1;
  };
  const materialFor = (mat) => {
    const key = (mat && typeof mat === 'object') ? mat : null;
    if (materialIndexMap.has(key)) return materialIndexMap.get(key);
    const baseName = (mat && mat.name) || 'default';
    let name = baseName;
    for (let n = 2; usedMaterialNames.has(name); n++) name = baseName + '_' + n;
    usedMaterialNames.add(name);
    const def = {
      name,
      pbrMetallicRoughness: {
        baseColorFactor: mat && mat.color ? [mat.color[0], mat.color[1], mat.color[2], mat.color[3] != null ? mat.color[3] : 1] : DEFAULT_PBR.baseColor,
        metallicFactor: mat && mat.metallic != null ? Number(mat.metallic) : DEFAULT_PBR.metallic,
        roughnessFactor: mat && mat.roughness != null ? Number(mat.roughness) : DEFAULT_PBR.roughness
      }
    };
    if (mat && mat.baseColorTexture && mat.baseColorTexture.data) {
      const index = addImage(mat.baseColorTexture.data, mat.baseColorTexture.mimeType, name + '_tex');
      def.pbrMetallicRoughness.baseColorTexture = { index };
    }
    if (mat && mat.normalTexture && mat.normalTexture.data) {
      const index = addImage(mat.normalTexture.data, mat.normalTexture.mimeType, name + '_normal');
      def.normalTexture = { index };
      if (mat.normalTexture.scale != null && Number(mat.normalTexture.scale) !== 1) {
        def.normalTexture.scale = Number(mat.normalTexture.scale);
      }
    }
    // Zapisana mapa metallic-roughness (glTF: G = roughness, B = metallic).
    if (mat && mat.roughnessTexture && mat.roughnessTexture.data) {
      const index = addImage(mat.roughnessTexture.data, mat.roughnessTexture.mimeType, name + '_mr');
      def.pbrMetallicRoughness.metallicRoughnessTexture = { index };
    }
    materialIndexMap.set(key, materials.length);
    materials.push(def);
    return materials.length - 1;
  };

  // --- 2) zbieranie geometrii per prymityw ---
  // prim: { positions, normals?, uvs?, indices?, materialIdx }
  const prims = [];
  for (const mesh of meshList) {
    if (!mesh || !mesh.positions || !mesh.positions.length) continue;
    const matIdx = materialFor(mesh.material);
    prims.push({
      name: mesh.name || '',
      positions: mesh.positions,
      normals: mesh.normals && mesh.normals.length === mesh.positions.length ? mesh.normals : null,
      uvs: mesh.uvs && mesh.uvs.length >= (mesh.positions.length / 3) * 2 ? mesh.uvs : null,
      uvs2: mesh.uvs2 && mesh.uvs2.length >= (mesh.positions.length / 3) * 2 ? mesh.uvs2 : null, // S660: TEXCOORD_1
      colors: mesh.colors && mesh.colors.length >= (mesh.positions.length / 3) * 3 ? mesh.colors : null, // S727: COLOR_0
      colorSize: mesh.colorSize === 4 ? 4 : 3,
      indices: mesh.indices && mesh.indices.length ? mesh.indices : null,
      materialIdx: matIdx
    });
  }

  // --- 3) budowa bufora BIN i metadanych (bufferViews/accessors) ---
  const bufferViews = [];
  const accessors = [];
  const chunks = [];
  let binCursor = 0;

  const pushBytes = (data, target) => {
    const arr = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength);
    binCursor = align(binCursor, 4);
    const viewIndex = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: binCursor, byteLength: arr.byteLength, target: target || undefined });
    chunks.push({ data: arr, offset: binCursor });
    binCursor += arr.byteLength;
    return viewIndex;
  };

  const meshesOut = [];
  const nodes = [];
  for (const prim of prims) {
    const vcount = prim.positions.length / 3;
    const primitive = { attributes: {} };

    const posView = pushBytes(prim.positions, 34962);
    accessors.push({ bufferView: posView, componentType: 5126, count: vcount, type: 'VEC3', min: floatRange(prim.positions, 3).min, max: floatRange(prim.positions, 3).max });
    primitive.attributes.POSITION = accessors.length - 1;

    if (prim.normals) {
      const nView = pushBytes(prim.normals, 34962);
      accessors.push({ bufferView: nView, componentType: 5126, count: vcount, type: 'VEC3' });
      primitive.attributes.NORMAL = accessors.length - 1;
    }
    if (prim.uvs) {
      const uvView = pushBytes(prim.uvs, 34962);
      accessors.push({ bufferView: uvView, componentType: 5126, count: vcount, type: 'VEC2' });
      primitive.attributes.TEXCOORD_0 = accessors.length - 1;
    }
    if (prim.uvs2) {
      const uv2View = pushBytes(prim.uvs2, 34962);
      accessors.push({ bufferView: uv2View, componentType: 5126, count: vcount, type: 'VEC2' });
      primitive.attributes.TEXCOORD_1 = accessors.length - 1;
    }
    if (prim.colors) {
      const cView = pushBytes(prim.colors, 34962);
      accessors.push({ bufferView: cView, componentType: 5126, count: vcount, type: prim.colorSize === 4 ? 'VEC4' : 'VEC3' });
      primitive.attributes.COLOR_0 = accessors.length - 1;
    }
    if (prim.indices) {
      const ir = uintRange(prim.indices);
      const use16 = ir.max <= 65535;
      const compType = use16 ? 5123 : 5125;
      const data = use16 ? new Uint16Array(prim.indices) : new Uint32Array(prim.indices);
      const idxView = pushBytes(data, 34963);
      accessors.push({ bufferView: idxView, componentType: compType, count: prim.indices.length, type: 'SCALAR', min: [ir.min], max: [ir.max] });
      primitive.indices = accessors.length - 1;
    }
    primitive.material = prim.materialIdx;

    meshesOut.push({ primitives: [primitive] });
    nodes.push({ mesh: meshesOut.length - 1, name: prim.name });
  }

  // --- 4) obrazy (tekstury) na końcu bufora BIN ---
  const imageViewMap = [];
  const samplers = [];
  const textures = [];
  images.forEach((img, i) => {
    const viewIndex = pushBytes(img.data, undefined);
    imageViewMap.push(viewIndex);
    samplers.push({ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 });
    textures.push({ sampler: samplers.length - 1, source: i });
  });
  const gltfImages = images.map((img, i) => ({ bufferView: imageViewMap[i], mimeType: img.mimeType, name: img.name }));

  // --- 5) scal bufor BIN ---
  const bin = new Uint8Array(pad4(binCursor));
  for (const c of chunks) bin.set(c.data, c.offset);

  // --- 6) JSON ---
  const jsonObj = {
    asset: { version: '2.0', generator: 'Stolarz' },
    scene: 0,
    scenes: [{ nodes: nodes.map((n, i) => i) }],
    nodes,
    meshes: meshesOut,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: bin.length }]
  };
  if (gltfImages.length) { jsonObj.images = gltfImages; jsonObj.samplers = samplers; jsonObj.textures = textures; }

  const jsonText = JSON.stringify(jsonObj);
  const jsonBytes = new TextEncoder().encode(jsonText);
  const jsonPad = pad4(jsonBytes.length) - jsonBytes.length;
  const jsonChunk = new Uint8Array(jsonBytes.length + jsonPad);
  jsonChunk.set(jsonBytes);
  for (let i = jsonBytes.length; i < jsonChunk.length; i++) jsonChunk[i] = 0x20;

  // --- 7) składanie GLB ---
  const total = 12 + 8 + jsonChunk.length + 8 + bin.length;
  const out = new ArrayBuffer(total);
  const dv = new DataView(out);
  const u8 = new Uint8Array(out);
  let p = 0;
  dv.setUint32(p, GLB_MAGIC, true); p += 4;
  dv.setUint32(p, 2, true); p += 4;
  dv.setUint32(p, total, true); p += 4;
  dv.setUint32(p, jsonChunk.length, true); p += 4;
  dv.setUint32(p, CHUNK_JSON, true); p += 4;
  u8.set(jsonChunk, p); p += jsonChunk.length;
  dv.setUint32(p, bin.length, true); p += 4;
  dv.setUint32(p, CHUNK_BIN, true); p += 4;
  u8.set(bin, p); p += bin.length;
  return out;
}

// Wygodny wrapper zwracający Uint8Array.
export function encodeGLBBytes(meshes) {
  return new Uint8Array(encodeGLB(meshes));
}

// Buduje kostkę (6 ścian × 4 wierzchołki, normy + uv) — do testów / przykładów.
export function boxMesh(name, w, h, d, material) {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const faces = [
    { n: [0, 0, -1], v: [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, hh, -hd], [-hw, hh, -hd]] },
    { n: [0, 0, 1], v: [[hw, -hh, hd], [-hw, -hh, hd], [-hw, hh, hd], [hw, hh, hd]] },
    { n: [0, 1, 0], v: [[-hw, hh, -hd], [-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd]] },
    { n: [0, -1, 0], v: [[-hw, -hh, hd], [-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd]] },
    { n: [-1, 0, 0], v: [[-hw, -hh, hd], [-hw, -hh, -hd], [-hw, hh, -hd], [-hw, hh, hd]] },
    { n: [1, 0, 0], v: [[hw, -hh, -hd], [hw, -hh, hd], [hw, hh, hd], [hw, hh, -hd]] }
  ];
  const positions = [], normals = [], uvs = [], indices = [];
  faces.forEach((f, fi) => {
    f.v.forEach((v) => { positions.push(v[0], v[1], v[2]); normals.push(f.n[0], f.n[1], f.n[2]); });
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    const b = fi * 4;
    indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  return {
    name,
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
    material: material || { name: 'default', color: DEFAULT_PBR.baseColor, metallic: DEFAULT_PBR.metallic, roughness: DEFAULT_PBR.roughness }
  };
}
