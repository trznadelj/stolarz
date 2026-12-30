// S313: uwaga 20261225-202843-a717 (Kuchnia) — mikser planetarny: misa nie może wchodzić w plastik
// (kolumna/podstawa korpusu) oraz odciążony blat/półka (zdjęty toster, zostaje sensowna ekspozycja).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import { ROOM_FURNISH } from '../../public/js/rooms-data.js';
import { decorationById } from '../../public/js/decorations.js';

const MODEL_URL = new URL('../../public/models/mikser.glb', import.meta.url);
const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

async function loadGlb() {
  const buf = await readFile(MODEL_URL);
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', 'nagłówek glTF');
  const jsonLen = buf.readUInt32LE(12);
  const glb = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  const binOff = 20 + jsonLen + 8;
  const bin = buf.slice(binOff);
  function acc(i) {
    const a = glb.accessors[i], bv = glb.bufferViews[a.bufferView];
    const comp = NC[a.type], Arr = CT[a.componentType];
    const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    const out = new Arr(a.count * comp);
    for (let n = 0; n < a.count * comp; n++) {
      const o = off + n * Arr.BYTES_PER_ELEMENT;
      out[n] = new Arr(bin.buffer.slice(bin.byteOffset + o, bin.byteOffset + o + Arr.BYTES_PER_ELEMENT))[0];
    }
    return out;
  }
  const meshes = glb.meshes.map((m) => {
    const pr = m.primitives[0];
    const pos = acc(pr.attributes.POSITION), idx = acc(pr.indices);
    const n = pos.length / 3;
    const key = (i) => Math.round(pos[3 * i] * 1e4) + ',' + Math.round(pos[3 * i + 1] * 1e4) + ',' + Math.round(pos[3 * i + 2] * 1e4);
    const map = new Map(); const ids = new Int32Array(n);
    for (let i = 0; i < n; i++) { const k = key(i); if (!map.has(k)) map.set(k, map.size); ids[i] = map.get(k); }
    const par = Array.from({ length: map.size }, (_, i) => i);
    const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[b] = a; };
    for (let t = 0; t < idx.length; t += 3) { uni(ids[idx[t]], ids[idx[t + 1]]); uni(ids[idx[t]], ids[idx[t + 2]]); }
    const groups = new Map();
    for (let i = 0; i < n; i++) { const r = find(ids[i]); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); }
    const comps = [...groups.values()].map((vs) => {
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (const i of vs) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], pos[3 * i + c]); mx[c] = Math.max(mx[c], pos[3 * i + c]); }
      return { vs, mn, mx };
    }).sort((a, b) => b.vs.length - a.vs.length);
    return { name: m.name, pos, comps };
  });
  return { glb, meshes, acc };
}

test('S313: mikser.glb — misa nie wchodzi w kolumnę ani w podstawę (plastik), trzepaczka zostaje w misie', async () => {
  const { glb, meshes, acc } = await loadGlb();
  const cream = meshes.find((m) => m.name === 'MixerCream');
  const steel = meshes.find((m) => m.name === 'MixerSteel');
  assert.ok(cream && steel, 'meshe MixerCream/MixerSteel w GLB');
  // kolumna: komponent korpusu sięgający od ~0.03 do ~0.31 m, z tyłu (z < 0)
  const column = cream.comps.find((c) => c.mn[1] < 0.05 && c.mx[1] > 0.25 && c.mx[2] < -0.03 && c.mn[2] < -0.12);
  assert.ok(column, 'kolumna korpusu (Cream)');
  // podstawa: niski komponent korpusu (y 0.008..0.042)
  const base = cream.comps.find((c) => c.mx[1] < 0.06 && c.mn[1] < 0.02);
  assert.ok(base, 'podstawa korpusu (Cream)');
  // misa: największy komponent stali (948 wierzchołków), x ±0.11, wysokość ~0.114 m
  const bowl = steel.comps[0];
  assert.ok(bowl.vs.length >= 800, 'misa to największy komponent stali');
  assert.ok(Math.abs(bowl.mx[0] - 0.11) < 0.005 && Math.abs(bowl.mx[1] - bowl.mn[1] - 0.114) < 0.01, 'gabaryty misy bez zmian');
  // 1) misa przed kolumną: tył misy (min z) z zapasem ≥ 5 mm przed licem kolumny (max z)
  const gapCol = bowl.mn[2] - column.mx[2];
  assert.ok(gapCol >= 0.005, 'misa nie wchodzi w kolumnę: zapas ' + (gapCol * 1000).toFixed(1) + ' mm (misa min z=' + bowl.mn[2].toFixed(3) + ', kolumna max z=' + column.mx[2].toFixed(3) + ')');
  // 2) dno misy na podstawie (nie w środku płyty): min y misy ≥ góra podstawy + 1 mm
  const gapBase = bowl.mn[1] - base.mx[1];
  assert.ok(gapBase >= 0.001 && gapBase <= 0.02, 'dno misy spoczywa na podstawie (zapas ' + (gapBase * 1000).toFixed(1) + ' mm)');
  // 3) misa pod głowicą (nie wchodzi w głowicę): góra misy poniżej dołu głowicy
  const head = cream.comps.find((c) => c.mn[1] > 0.2 && c.mn[1] < 0.27 && c.mx[2] > 0.1);
  assert.ok(head, 'głowica korpusu (Cream)');
  assert.ok(bowl.mx[1] < head.mn[1] - 0.03, 'misa poniżej głowicy (prześwit ' + ((head.mn[1] - bowl.mx[1]) * 1000).toFixed(0) + ' mm)');
  // 4) trzepaczka (komponenty stali z y_min < 0.1, z > 0.08) nadal mieści się w misie
  const beaters = steel.comps.filter((c) => c.mn[1] < 0.1 && c.mn[2] > 0.08 && c.vs.length < 800);
  assert.ok(beaters.length >= 3, 'trzepaczka w stali');
  for (const b of beaters) {
    assert.ok(b.mn[2] >= bowl.mn[2] && b.mx[2] <= bowl.mx[2], 'trzepaczka w zakresie Z misy');
    assert.ok(b.mn[1] > bowl.mn[1] && b.mx[1] <= bowl.mx[1] + 0.01, 'trzepaczka w zakresie Y misy');
    assert.ok(b.mn[0] >= bowl.mn[0] && b.mx[0] <= bowl.mx[0], 'trzepaczka w zakresie X misy');
  }
  // 5) accessor min/max POSITION zgodne z rzeczywistymi wierzchołkami (poprawny GLB)
  for (const m of glb.meshes) {
    for (const pr of m.primitives) {
      const a = glb.accessors[pr.attributes.POSITION];
      const pos = acc(pr.attributes.POSITION);
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pos.length / 3; i++) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], pos[3 * i + c]); mx[c] = Math.max(mx[c], pos[3 * i + c]); }
      for (let c = 0; c < 3; c++) {
        assert.ok(Math.abs(a.min[c] - mn[c]) < 1e-4, m.name + ' accessor min[' + c + ']');
        assert.ok(Math.abs(a.max[c] - mx[c]) < 1e-4, m.name + ' accessor max[' + c + ']');
      }
    }
  }
  // 6) gabaryty modelu pasują do katalogu (wysokość 360, głębokość 335)
  const dec = decorationById('mikser');
  let mnZ = Infinity, mxZ = -Infinity;
  for (const m of meshes) for (const c of m.comps) { mnZ = Math.min(mnZ, c.mn[2]); mxZ = Math.max(mxZ, c.mx[2]); }
  const depth = (mxZ - mnZ) * 1000;
  assert.ok(depth <= dec.depth + 1 && depth >= dec.depth - 5, 'głębokość modelu ' + depth.toFixed(0) + ' mm ≈ katalog ' + dec.depth + ' mm');
});

test('S313: Kuchnia — odciążony blat (bez tostera), mikser zostaje, biblioteka bez zmian', () => {
  const furn = ROOM_FURNISH['Kuchnia'] || [];
  assert.ok(furn.length > 10, 'Kuchnia: lista umeblowania');
  // dekoracje na blacie ciągu kuchennego (y=859, przy ścianie z=~-1430)
  const counter = furn.filter((f) => f && f.dec && f.y === 859 && f.z < -1000);
  const ids = counter.map((f) => f.dec);
  assert.ok(ids.includes('mikser'), 'mikser zostaje na blacie');
  assert.ok(!ids.includes('toster'), 'toster zdjęty z blatu (za dużo rzeczy na półce)');
  const agd = ids.filter((id) => !/^(gniazdko|gniazdo|przelacznik)/.test(id));
  assert.ok(agd.length <= 3, 'sensowna ekspozycja: max 3 dekoracje AGD na blacie, jest: ' + agd.join(', '));
  assert.equal(furn.filter((f) => f && f.dec === 'mikser').length, 1, 'dokładnie jeden mikser');
  // toster nadal dostępny w bibliotece dekoracji (nie usuwamy modelu)
  const toster = decorationById('toster');
  assert.ok(toster && toster.model === 'toster.glb', 'toster pozostaje w bibliotece dekoracji');
  // Kuchnia z wyspą: bez zmian (tam nie ma miksera ani tostera)
  const wyspa = ROOM_FURNISH['Kuchnia z wyspą'] || [];
  assert.ok(!wyspa.some((f) => f && (f.dec === 'mikser' || f.dec === 'toster')), 'Kuchnia z wyspą bez zmian');
});
