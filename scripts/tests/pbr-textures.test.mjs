import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as gltf from '../../public/js/gltf.js';
import * as gltfExport from '../../public/js/gltf-export.js';
import * as pbr from '../../public/js/pbr-textures.js';
import * as store from '../../public/js/store.js';
import { materialFor } from '../../public/js/materials.js';

function decodeGLB(buf) {
  const dv = new DataView(buf);
  assert.equal(dv.getUint32(0, true), 0x46546c67, 'magic glTF');
  const total = dv.getUint32(8, true);
  assert.equal(total, buf.byteLength, 'total length matches');
  let p = 12;
  const jsonLen = dv.getUint32(p, true); p += 4;
  p += 4; // JSON chunk type
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, p, jsonLen))); p += jsonLen;
  const binLen = dv.getUint32(p, true); p += 8;
  const bin = new Uint8Array(buf, p, binLen);
  return { json, bin };
}

function avgAbsDeviation(bytes, channel) {
  let sum = 0, n = 0;
  for (let i = channel; i < bytes.length; i += 4) { sum += Math.abs(bytes[i] - 128); n++; }
  return sum / Math.max(1, n);
}

test('pbr-textures: profil materialu wybiera rodzine, podtyp i rozdzielczosc', () => {
  const wood = pbr.pbrSpec({ id: 'm-oak-natural18', name: 'Dab Naturalny', kind: 'wood', color: '#c9a06a', category: 'oak' });
  assert.equal(wood.family, 'wood');
  assert.equal(wood.subtype, 'grain');
  assert.equal(wood.size, 512);
  assert.ok(wood.normalStrength > 0 && wood.normalScale > 0);

  const matte = pbr.pbrSpec({ id: 'm-white18', name: 'Bialy', kind: 'plain', color: '#f2f1ec', category: 'uni' });
  assert.equal(matte.family, 'laminate');
  assert.equal(matte.subtype, 'matte');
  assert.equal(matte.size, 256);
  const gloss = pbr.pbrSpec({ id: 'm-whitegloss18', name: 'Bialy polysk', kind: 'plain', color: '#f8f8f6', category: 'uni' });
  assert.equal(gloss.subtype, 'gloss');
  assert.ok(gloss.roughnessBase < matte.roughnessBase, 'polysk ma nizszy roughness niz mat');

  assert.equal(pbr.pbrSpec({ id: 'm-concrete18', name: 'Beton', kind: 'plain', color: '#b0ada6', category: 'stone' }).subtype, 'concrete');
  assert.equal(pbr.pbrSpec({ id: 'm-concrete-dark18', name: 'Beton ciemny', kind: 'plain', color: '#7f7d79', category: 'stone' }).subtype, 'concrete');
  assert.equal(pbr.pbrSpec({ id: 'm-marble18', name: 'Marmur', kind: 'plain', color: '#e8e6e0', category: 'stone' }).subtype, 'marble');
  assert.equal(pbr.pbrSpec({ id: 'm-onyx18', name: 'Onyks', kind: 'plain', color: '#dcd6ca', category: 'stone' }).subtype, 'marble');
  assert.equal(pbr.pbrSpec({ id: 'm-travertine18', name: 'Trawertyn', kind: 'plain', color: '#d2c4ab', category: 'stone' }).subtype, 'travertine');
  assert.equal(pbr.pbrSpec({ id: 'm-slate18', name: 'Lupek', kind: 'plain', color: '#565a5e', category: 'stone' }).subtype, 'slate');
  assert.equal(pbr.pbrSpec({ id: 'm-fabric-grey', name: 'Tkanina szara', kind: 'plain', color: '#8e939b', category: 'fabric' }).family, 'fabric');
});

test('pbr-textures: generator jest deterministyczny, bezszwowy i rozny dla roznych dekorow', () => {
  const base = pbr.pbrSpec({ id: 'm-oak-natural18', name: 'Dab', kind: 'wood', color: '#c9a06a', category: 'oak' });
  const spec = { ...base, size: 64 };
  const c1 = pbr.generateColorMap(spec, '#c9a06a');
  const c2 = pbr.generateColorMap(spec, '#c9a06a');
  assert.deepEqual(c1, c2, 'ten sam dekor = te same piksele');
  const c3 = pbr.generateColorMap({ ...spec, seed: (spec.seed + 1) >>> 0 }, '#c9a06a');
  assert.notDeepEqual(c1, c3, 'inne ziarno = inna tekstura');
  assert.equal(c1.length, 64 * 64 * 4);
  for (let i = 3; i < c1.length; i += 4) assert.equal(c1[i], 255);

  const maps = pbr.generateFamilyMaps(spec);
  assert.equal(maps.normal.length, 64 * 64 * 4);
  assert.equal(maps.roughness.length, 64 * 64 * 4);
  assert.ok(avgAbsDeviation(maps.normal, 0) > 0.5, 'drewno ma nieplaska mape normalnych');
  for (let i = 0; i < maps.normal.length; i += 4) {
    assert.equal(maps.normal[i + 3], 255);
    assert.ok(maps.normal[i + 2] >= 128, 'normalna skierowana na zewnatrz (nz > 0)');
  }
  for (let i = 0; i < maps.roughness.length; i += 4) {
    assert.equal(maps.roughness[i], 255);
    assert.equal(maps.roughness[i + 2], 255, 'B = metallic multiplier 1.0');
    assert.ok(maps.roughness[i + 1] > 20 && maps.roughness[i + 1] < 240, 'G = roughness w rozsadnym zakresie');
  }

  const lamSpec = { ...pbr.pbrSpec({ id: 'm-white18', kind: 'plain', color: '#f2f1ec', category: 'uni' }), size: 64 };
  const lam = pbr.generateFamilyMaps(lamSpec);
  assert.ok(avgAbsDeviation(lam.normal, 0) < avgAbsDeviation(maps.normal, 0), 'laminat ma subtelniejsza normalna niz drewno');

  // Krawedzie sa okresowe: probka przy x=1 jest blisko probki przy x=0 (bez skoku na szwie).
  const seam = pbr.generateColorMap({ ...pbr.pbrSpec({ id: 'm-concrete18', kind: 'plain', color: '#b0ada6', category: 'stone' }), size: 64 }, '#b0ada6');
  const colDiff = (x1, x2) => {
    let sum = 0;
    for (let y = 0; y < 64; y++) {
      const o = y * 64 * 4;
      for (let k = 0; k < 3; k++) sum += Math.abs(seam[o + x1 * 4 + k] - seam[o + x2 * 4 + k]);
    }
    return sum / 64;
  };
  let innerMax = 0, innerAvg = 0;
  for (let x = 0; x < 63; x++) { const d = colDiff(x, x + 1); if (d > innerMax) innerMax = d; innerAvg += d; }
  innerAvg /= 63;
  const seamDiff = colDiff(63, 0);
  assert.ok(seamDiff <= innerMax * 1.2, 'brak szwu na krawedzi tekstury (seam=' + seamDiff.toFixed(1) + ', wewn. max=' + innerMax.toFixed(1) + ', avg=' + innerAvg.toFixed(1) + ')');
});

test('pbr-textures: heightToNormalMap i heightBufferToNormal - plasko, gradient, zawijanie', () => {
  const flat = new Uint8ClampedArray(4 * 4 * 4).fill(128);
  const nrm = pbr.heightToNormalMap(flat, 4, 4, 2);
  for (let i = 0; i < nrm.length; i += 4) {
    assert.equal(nrm[i], 128); assert.equal(nrm[i + 1], 128); assert.equal(nrm[i + 2], 255);
  }
  const grad = new Uint8ClampedArray(4 * 4 * 4);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) grad[(y * 4 + x) * 4] = x * 85;
  const nrm2 = pbr.heightToNormalMap(grad, 4, 4, 2);
  assert.notEqual(nrm2[(1 * 4 + 1) * 4], 128, 'gradient X zmienia kanal R');

  // Zawijanie: wysoki piksel tylko na x=0. Bez zawijania x=0 widzi go po obu stronach (normalna pochylona),
  // z zawijaniem sasiedzi x=3 i x=1 sa niscy, wiec normalna w x=0 jest plaska.
  const height = new Float32Array(16);
  for (let y = 0; y < 4; y++) height[y * 4 + 0] = 1;
  const wrapN = pbr.heightBufferToNormal(height, 4, 4, 2, true);
  const clampN = pbr.heightBufferToNormal(height, 4, 4, 2, false);
  assert.equal(wrapN[(1 * 4 + 0) * 4], 128);
  assert.notEqual(clampN[(1 * 4 + 0) * 4], 128);
  assert.notEqual(wrapN[(1 * 4 + 3) * 4], 128, 'na krawedzi x=3 widac wysokosc z x=0');
});

test('gltf: metallicRoughnessTexture, normalTexture.scale i deduplikacja obrazow', () => {
  const roughData = new Uint8Array([9, 8, 7, 6]);
  const normalData = new Uint8Array([1, 2, 3, 4]);
  const m1 = gltf.boxMesh('a', 10, 10, 10, {
    name: 'mat-a', color: [0.5, 0.5, 0.5, 1], metallic: 0.02, roughness: 1,
    roughnessTexture: { data: roughData, mimeType: 'image/png' }
  });
  const m2 = gltf.boxMesh('b', 10, 10, 10, {
    name: 'mat-b', color: [0.2, 0.4, 0.6, 1], metallic: 0.0, roughness: 1,
    roughnessTexture: { data: roughData, mimeType: 'image/png' },
    normalTexture: { data: normalData, mimeType: 'image/png', scale: 0.85 }
  });
  const { json } = decodeGLB(gltf.encodeGLBBytes([m1, m2]).buffer);
  assert.equal(json.materials.length, 2);
  const mr0 = json.materials[0].pbrMetallicRoughness.metallicRoughnessTexture;
  const mr1 = json.materials[1].pbrMetallicRoughness.metallicRoughnessTexture;
  assert.ok(mr0 && mr1);
  assert.equal(mr0.index, 0);
  assert.equal(mr1.index, 0, 'ta sama mapa roughness = ten sam obraz');
  assert.equal(json.materials[1].normalTexture.scale, 0.85);
  assert.equal(json.materials[0].normalTexture, undefined);
  assert.equal(json.images.length, 2, 'wspolny PNG roughness zapisany raz');
  assert.equal(json.textures.length, 2);
});

test('gltf-export: DataTexture PBR trafia do GLB jako baseColor + normal + metallicRoughness', () => {
  const prevDoc = globalThis.document;
  globalThis.document = {
    createElement(tag) {
      const canvas = {
        tagName: 'CANVAS', width: 0, height: 0, _pixels: null,
        getContext() {
          return {
            createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
            putImageData(img) { canvas._pixels = img.data; },
            drawImage() {}
          };
        },
        toDataURL() {
          const px = canvas._pixels || [];
          const sig = Array.from(px.slice(0, 4)).join(',');
          return 'data:image/png;base64,' + Buffer.from('PNG:' + canvas.width + 'x' + canvas.height + ':' + sig).toString('base64');
        }
      };
      return canvas;
    }
  };
  try {
    const makeTex = (seed) => {
      const data = new Uint8Array(2 * 2 * 4);
      for (let i = 0; i < data.length; i++) data[i] = (seed + i * 17) & 255;
      const t = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat);
      t.needsUpdate = true;
      return t;
    };
    const colorTex = makeTex(10), normalTex = makeTex(50), roughTex = makeTex(90);
    const matA = new THREE.MeshStandardMaterial({ map: colorTex, normalMap: normalTex, roughnessMap: roughTex, roughness: 1, metalness: 0.02, name: 'pbr-a' });
    matA.normalScale.set(0.9, 0.9);
    const matB = new THREE.MeshStandardMaterial({ map: colorTex, normalMap: normalTex, roughnessMap: roughTex, roughness: 1, metalness: 0.02, name: 'pbr-b' });
    const scene = new THREE.Scene();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    scene.add(new THREE.Mesh(geo, matA));
    scene.add(new THREE.Mesh(geo, matA));
    scene.add(new THREE.Mesh(geo, matB));

    const bytes = gltfExport.exportSceneGLBBytes(scene);
    const { json, bin } = decodeGLB(bytes.buffer);
    assert.equal(json.meshes.length, 3);
    assert.equal(json.materials.length, 2);
    const ma = json.materials[0], mb = json.materials[1];
    assert.ok(ma.pbrMetallicRoughness.baseColorTexture, 'baseColorTexture');
    assert.ok(ma.normalTexture, 'normalTexture');
    assert.ok(ma.pbrMetallicRoughness.metallicRoughnessTexture, 'metallicRoughnessTexture');
    assert.equal(ma.normalTexture.scale, 0.9);
    assert.equal(mb.pbrMetallicRoughness.baseColorTexture.index, ma.pbrMetallicRoughness.baseColorTexture.index);
    assert.equal(mb.pbrMetallicRoughness.metallicRoughnessTexture.index, ma.pbrMetallicRoughness.metallicRoughnessTexture.index);
    assert.equal(json.images.length, 3, '3 tekstury mimo 3 siatek i 2 materialow');
    assert.equal(json.textures.length, 3);
    json.images.forEach((im) => {
      assert.equal(im.mimeType, 'image/png');
      const view = json.bufferViews[im.bufferView];
      const raw = bin.subarray(view.byteOffset, view.byteOffset + view.byteLength);
      const txt = Buffer.from(raw).toString('utf8');
      assert.ok(txt.startsWith('PNG:2x2:'), 'dane PNG z DataTexture: ' + txt);
    });
  } finally {
    globalThis.document = prevDoc;
  }
});

test('materials: materialFor buduje materialy PBR z mapami koloru, normalnych i roughness', () => {
  store.setState(store.emptyState());
  const wood = materialFor({ materialId: 'm-oak-natural18', width: 1200, height: 600, grain: 0 });
  assert.equal(wood.name, 'm-oak-natural18:0');
  assert.ok(wood.map && wood.map.isDataTexture, 'mapa koloru (DataTexture)');
  assert.ok(wood.normalMap && wood.normalMap.isDataTexture, 'mapa normalnych');
  assert.ok(wood.roughnessMap && wood.roughnessMap.isDataTexture, 'mapa roughness');
  assert.equal(wood.metalnessMap, wood.roughnessMap, 'wspolna mapa metallic-roughness');
  assert.equal(wood.roughness, 1);
  assert.ok(wood.normalScale.x > 0);
  assert.equal(wood.map.colorSpace, THREE.SRGBColorSpace);
  assert.equal(wood.normalMap.colorSpace, THREE.NoColorSpace);
  assert.equal(wood.map.repeat.x, 2);
  assert.equal(wood.map.repeat.y, 1);

  const rotated = materialFor({ materialId: 'm-oak-natural18', width: 1200, height: 600, grain: 90 }, 90);
  assert.equal(rotated.name, 'm-oak-natural18:90');
  assert.ok(Math.abs(rotated.normalMap.rotation - Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(rotated.roughnessMap.rotation - Math.PI / 2) < 1e-6);
  assert.equal(rotated.map.source, wood.map.source, 'wspolne dane zrodlowe tekstury (cache)');
  assert.equal(rotated.normalMap.source, wood.normalMap.source);

  const stone = materialFor({ materialId: 'm-marble18', width: 600, height: 600 });
  assert.equal(stone.name, 'm-marble18');
  assert.ok(stone.map && stone.map.isDataTexture);
  assert.ok(stone.normalMap && stone.normalMap.isDataTexture);
  assert.ok(stone.roughnessMap && stone.roughnessMap.isDataTexture);
  assert.equal(stone.map.colorSpace, THREE.SRGBColorSpace);
  assert.equal(stone.metalnessMap, stone.roughnessMap);

  const glass = materialFor({ materialId: 'm-glass4', width: 600, height: 600 });
  assert.equal(glass.map, null, 'szklo bez proceduralnej tekstury PBR');
});
