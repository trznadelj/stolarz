// Eksport sceny Three.js do GLB (glTF 2.0) z materialami PBR - adapter do gltf.js.
// Przechodzi po drzewie Object3D, zbiera siatki (geometria + material) i splaszcza
// transformacje swiata (matrixWorld) do wspolrzednych obiektu. Materialy PBR mapowane
// na baseColorFactor / metallicFactor / roughnessFactor; tekstury uslojenia eksportowane
// jako baseColorTexture (map), normalTexture (normalMap lub bumpMap) oraz
// metallicRoughnessTexture (roughnessMap - G = roughness, B = metallic).
import * as THREE from 'three';
import { encodeGLB, encodeGLBBytes, DEFAULT_PBR } from './gltf.js';
import { heightToNormalMap } from './pbr-textures.js';
import { boxUv1FromArrays } from './lightmap.js'; // S660: UV2 (TEXCOORD_1) — box-projection, gdy brak uv1

// Zgodnosc wsteczna: heightToNormalMap jest nadal dostepne z tego modulu.
export { heightToNormalMap };

const pngCache = new WeakMap(); // zrodlo tekstury -> { data, mimeType } (jedna konwersja PNG)

function canvasToGLB(canvas) {
  if (!canvas || typeof canvas.toDataURL !== 'function') return null;
  const dataUrl = canvas.toDataURL('image/png');
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return null;
  const bin = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { data: bytes, mimeType: 'image/png' };
}

// THREE.DataTexture (RGBA w pamieci) -> canvas -> PNG. Tekstury proceduralne PBR nie maja obrazu DOM.
function dataImageToCanvas(img) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const w = img.width, h = img.height;
  if (!w || !h || !img.data) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof ctx.createImageData !== 'function' || typeof ctx.putImageData !== 'function') return null;
  const imageData = ctx.createImageData(w, h);
  imageData.data.set(img.data);
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function textureToGLBUncached(tex) {
  if (!tex || !tex.image) return null;
  try {
    let canvas = null;
    const img = tex.image;
    if (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) {
      canvas = img;
    } else if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) {
      if (!img.complete || !img.naturalWidth) return null;
      canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
    } else if (img && img.data && img.width && img.height) {
      canvas = dataImageToCanvas(img);
    } else if (img && typeof img.getContext === 'function' && typeof img.toDataURL === 'function') {
      canvas = img;
    }
    return canvasToGLB(canvas);
  } catch (e) {
    return null;
  }
}

// Konwersja tekstury Three.js na PNG (Uint8Array) do osadzenia w GLB.
// Wynik cache'owany per zrodlo (source) - klony tekstur (obrot/powtorzenie) nie konwertuja PNG ponownie.
function textureToGLB(tex) {
  if (!tex || !tex.image) return null;
  const key = tex.source || tex;
  if (pngCache.has(key)) return pngCache.get(key);
  const res = textureToGLBUncached(tex);
  if (res) { try { pngCache.set(key, res); } catch (e) {} }
  return res;
}

// Generuje mape normal z bump mapy (height map) i zwraca PNG dla GLB.
function bumpToNormalGLB(tex) {
  if (!tex || !tex.image) return null;
  try {
    const img = tex.image;
    let canvas = null;
    if (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) canvas = img;
    else if (img && typeof img.getContext === 'function' && typeof img.toDataURL === 'function') canvas = img;
    if (!canvas) return null;
    const w = canvas.width, h = canvas.height;
    if (!w || !h) return null;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.getImageData(0, 0, w, h);
    const normal = heightToNormalMap(imgData.data, w, h, 2);
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    const octx = out.getContext('2d');
    const outData = octx.createImageData(w, h);
    outData.data.set(normal);
    octx.putImageData(outData, 0, 0);
    return canvasToGLB(out);
  } catch (e) {
    return null;
  }
}

// Tekstury PBR: kolor (map), normalna (normalMap albo z bumpMap), roughness (roughnessMap).
function materialPBR(material, cache) {
  if (cache && material && typeof material === 'object' && cache.has(material)) return cache.get(material);
  const color = (material && material.color) ? material.color : new THREE.Color(DEFAULT_PBR.baseColor[0], DEFAULT_PBR.baseColor[1], DEFAULT_PBR.baseColor[2]);
  const pbr = {
    name: (material && material.name) || 'material',
    color: [color.r, color.g, color.b, (material && material.opacity != null) ? material.opacity : 1],
    metallic: (material && material.metalness != null) ? material.metalness : DEFAULT_PBR.metallic,
    roughness: (material && material.roughness != null) ? material.roughness : DEFAULT_PBR.roughness
  };
  if (material && material.map) {
    const base = textureToGLB(material.map);
    if (base) pbr.baseColorTexture = base;
  }
  if (material && (material.normalMap || material.bumpMap)) {
    const normal = material.normalMap ? textureToGLB(material.normalMap) : bumpToNormalGLB(material.bumpMap);
    if (normal) {
      let nt = normal;
      if (material.normalMap && material.normalScale && material.normalScale.x != null) {
        const sc = Number(material.normalScale.x);
        if (isFinite(sc) && sc !== 1) nt = { data: normal.data, mimeType: normal.mimeType, scale: sc };
      }
      pbr.normalTexture = nt;
    }
  }
  // Zapisana mapa metallic-roughness w formacie glTF (G = roughness, B = metallic).
  if (material && material.roughnessMap) {
    const rough = textureToGLB(material.roughnessMap);
    if (rough) pbr.roughnessTexture = rough;
  }
  if (cache && material && typeof material === 'object') cache.set(material, pbr);
  return pbr;
}

// Zamienia scene (Object3D) na liste siatek zrozumialych dla encodeGLB.
export function sceneToMeshes(root) {
  const meshes = [];
  if (!root || !root.traverse) return meshes;
  const pbrCache = new WeakMap();
  root.updateMatrixWorld(true);
  const m4 = new THREE.Matrix4();
  const n3 = new THREE.Matrix3();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const g = obj.geometry;
    const posAttr = g.getAttribute('position');
    if (!posAttr) return;
    const count = posAttr.count;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const nAttr = g.getAttribute('normal');
    m4.copy(obj.matrixWorld);
    n3.getNormalMatrix(m4);
    for (let i = 0; i < count; i++) {
      p.fromBufferAttribute(posAttr, i).applyMatrix4(m4);
      positions[i * 3] = p.x; positions[i * 3 + 1] = p.y; positions[i * 3 + 2] = p.z;
      if (nAttr) { n.fromBufferAttribute(nAttr, i).applyMatrix3(n3).normalize(); }
      normals[i * 3] = n.x; normals[i * 3 + 1] = n.y; normals[i * 3 + 2] = n.z;
    }
    let uvs = null;
    const uvAttr = g.getAttribute('uv');
    if (uvAttr) {
      uvs = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) { uvs[i * 2] = uvAttr.getX(i); uvs[i * 2 + 1] = uvAttr.getY(i); }
    }
    // S660: drugi kanał UV (TEXCOORD_1) — uv1/uv2 jeśli jest, inaczej deterministyczna box-projection (każdy obiekt ma UV2)
    let uvs2 = null;
    const uv2Attr = g.getAttribute('uv1') || g.getAttribute('uv2');
    if (uv2Attr) {
      uvs2 = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) { uvs2[i * 2] = uv2Attr.getX(i); uvs2[i * 2 + 1] = uv2Attr.getY(i); }
    } else uvs2 = boxUv1FromArrays(positions, normals, count);
    // S727: COLOR_0 (vertex colors) - modele dekoracji (np. kot.glb) maja kolor w atrybucie color.
    let colors = null, colorSize = 0;
    const cAttr = g.getAttribute('color');
    if (cAttr) {
      colorSize = cAttr.itemSize === 4 ? 4 : 3;
      colors = new Float32Array(count * colorSize);
      for (let i = 0; i < count; i++) {
        colors[i * colorSize] = cAttr.getX(i); colors[i * colorSize + 1] = cAttr.getY(i); colors[i * colorSize + 2] = cAttr.getZ(i);
        if (colorSize === 4) colors[i * colorSize + 3] = cAttr.getW(i);
      }
    }
    let indices = null;
    if (g.index) indices = new Uint32Array(g.index.array);
    meshes.push({ name: obj.name || 'mesh', positions, normals, uvs, uvs2, colors, colorSize, indices, material: materialPBR(obj.material, pbrCache) });
  });
  return meshes;
}

export function exportSceneGLB(root) {
  return encodeGLB(sceneToMeshes(root));
}

export function exportSceneGLBBytes(root) {
  return encodeGLBBytes(sceneToMeshes(root));
}
