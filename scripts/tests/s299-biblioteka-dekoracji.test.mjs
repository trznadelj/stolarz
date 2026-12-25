// S299 f2: biblioteka dekoracji — własne modele GLB (sprzęt kuchenny na blat, siedziska, drobiazgi).
// Sprawdza: plik GLB (rozmiar, trójkąty, podstawa y=0, wbudowane tekstury PBR), wpis w katalogu dekoracji,
// etykiety PL/EN, ikonę, brak w nazwach/id marek producentów.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import './helpers.mjs';
import { decorationById } from '../../public/js/decorations.js';
import { tIn } from '../../public/js/i18n.js';

const MODELS_URL = new URL('../../public/models/', import.meta.url);
const ICONS_URL = new URL('../../public/icons/', import.meta.url);

function parseGlb(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'nagłówek glTF');
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
}
function stats(glb) {
  let tris = 0;
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const m of glb.meshes || []) {
    for (const p of m.primitives || []) {
      const pos = glb.accessors[p.attributes.POSITION];
      tris += p.indices != null ? glb.accessors[p.indices].count / 3 : pos.count / 3;
      for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos.min[k]); mx[k] = Math.max(mx[k], pos.max[k]); }
    }
  }
  return { tris, mn, mx, size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]] };
}

// [id, min. liczba trójkątów, wysokość min (m), wysokość max (m)]
// S299 f2, partia 1 — sprzęt kuchenny na blat
const KITCHEN = [
  ['robot-kuchenny', 3000, 0.30, 0.42],
  ['mikser', 3000, 0.30, 0.40],
  ['airfryer', 1200, 0.26, 0.36],
  ['blender', 2000, 0.30, 0.42],
  ['suszarka-do-wlosow', 1500, 0.13, 0.22],
  ['patelnia', 1500, 0.05, 0.12],
  ['garnek', 2000, 0.15, 0.24],
  ['czajnik', 2000, 0.18, 0.28],
  ['toster', 1500, 0.15, 0.25]
];
// S299 f2, partia 2 — siedziska (krzesła, stołek barowy, fotel)
const SEATING = [
  ['krzeslo-tapicerowane', 1200, 0.80, 0.95],
  ['krzeslo-rattan', 2000, 0.82, 0.95],
  ['krzeslo-drewniane', 1500, 0.85, 0.99],
  ['krzeslo-biurowe-ergonomiczne', 4000, 0.95, 1.15],
  ['stolek-barkowy', 1500, 0.68, 0.80],
  ['fotel-nowoczesny', 1200, 0.78, 0.95]
];
// S299 f2, partia 3 — drobne dekoracje
const SMALL_DECOR = [
  ['swiece', 1500, 0.13, 0.20],
  ['dyfuzor-zapachowy', 1200, 0.30, 0.40],
  ['kosz-wiklinowy', 2000, 0.38, 0.48],
  ['kubek', 600, 0.085, 0.12],
  ['dzbanek', 1500, 0.22, 0.30],
  ['tacka', 500, 0.03, 0.07]
];
const BRANDS = /thermomix|bosch|philips|tefal|moulinex|kitchenaid|kenwood|smeg|dyson|rowenta|zelmer|amica|beko|samsung|lg|whirlpool|ikea|jysk|agata|nowodvorski|vitra|fritz hansen|hay\b|ikea/i;

async function checkModel(id, minTris, hMin, hMax) {
  const dec = decorationById(id);
  assert.ok(dec, id + ': dekoracja w katalogu');
  assert.equal(dec.model, id + '.glb', id + ': model GLB');
  assert.ok(!dec.proc, id + ': to model GLB, nie proceduralna dekoracja');
  assert.ok(!BRANDS.test(id) && !BRANDS.test(dec.labelKey), id + ': brak marki w id/etykiecie');
  const pl = tIn(dec.labelKey, 'pl'), en = tIn(dec.labelKey, 'en');
  assert.ok(pl && pl !== dec.labelKey, id + ': etykieta PL (' + pl + ')');
  assert.ok(en && en !== dec.labelKey, id + ': etykieta EN (' + en + ')'); // EN może brzmieć tak samo jak PL (np. Blender, Airfryer)
  assert.ok(!BRANDS.test(pl) && !BRANDS.test(en), id + ': brak marki w etykietach PL/EN');
  assert.ok(existsSync(new URL(id + '.png', ICONS_URL)), id + ': ikona public/icons/' + id + '.png');
  const buf = await readFile(new URL(id + '.glb', MODELS_URL));
  assert.ok(buf.length <= 3 * 1024 * 1024, id + ': ≤ 3 MB, jest ' + (buf.length / 1048576).toFixed(2) + ' MB');
  const glb = parseGlb(buf);
  const st = stats(glb);
  assert.ok(st.tris >= minTris, id + ': ≥ ' + minTris + ' trójkątów, jest ' + st.tris);
  assert.ok(st.size[1] >= hMin && st.size[1] <= hMax, id + ': wysokość ' + st.size[1].toFixed(3) + ' m w zakresie ' + hMin + '–' + hMax + ' m');
  assert.ok(Math.abs(st.mn[1]) < 0.01, id + ': podstawa na y=0 (min y=' + st.mn[1] + ')');
  // katalog: wysokość w mm odpowiada modelowi (mm ≈ m * 1000)
  assert.ok(Math.abs(dec.height - st.size[1] * 1000) <= 30, id + ': dec.height ≈ wysokość modelu');
  // gabaryty w katalogu (kolizje w pokojach) nie mniejsze niż model (z zapasem ±15%)
  const [sx, , sz] = st.size;
  const [cw, , cd] = [dec.width || 0, 0, dec.depth || 0];
  const dimOk = (cat, mod) => cat >= mod * 1000 * 0.85 && cat <= mod * 1000 * 1.15 + 15; // mm vs m; katalog może mieć lekki zapas (do 15%)
  // (obrót w pokojach może zamienić X/Z — sprawdzamy obie pary)
  const fitsXZ = (dimOk(cw, sx) && dimOk(cd, sz)) || (dimOk(cw, sz) && dimOk(cd, sx));
  assert.ok(fitsXZ, id + ': width/depth w katalogu pasują do modelu (' + cw + '×' + cd + ' mm vs ' + Math.round(sx * 1000) + '×' + Math.round(sz * 1000) + ' mm)');
  // wbudowane tekstury PBR, bez zewnętrznych plików
  assert.equal((glb.images || []).filter((i) => i.uri).length, 0, id + ': obrazy wbudowane w GLB');
  assert.equal((glb.buffers || []).filter((b) => b.uri).length, 0, id + ': bufor wbudowany w GLB');
  const mats = glb.materials || [];
  assert.ok(mats.length >= 1, id + ': materiały PBR, jest ' + mats.length);
  assert.ok(mats.every((m) => 'pbrMetallicRoughness' in m), id + ': pbrMetallicRoughness w każdym materiale');
  const textured = mats.filter((m) => m.pbrMetallicRoughness.baseColorTexture).length;
  assert.ok(textured >= Math.min(2, mats.length), id + ': materiały z teksturą baseColor, jest ' + textured);
}

for (const [id, minTris, hMin, hMax] of KITCHEN) {
  test('S299 f2: ' + id + ' — model GLB PBR (wbudowane tekstury), podstawa y=0, sensowna skala, ikona, katalog, i18n', () => checkModel(id, minTris, hMin, hMax));
}
for (const [id, minTris, hMin, hMax] of SEATING) {
  test('S299 f2: ' + id + ' — siedzisko GLB PBR, skala jak mebel, podstawa y=0, ikona, katalog, i18n', () => checkModel(id, minTris, hMin, hMax));
}
for (const [id, minTris, hMin, hMax] of SMALL_DECOR) {
  test('S299 f2: ' + id + ' — drobna dekoracja GLB PBR, skala rzeczywista, podstawa y=0, ikona, katalog, i18n', () => checkModel(id, minTris, hMin, hMax));
}

test('S299 f2: sprzęt kuchenny — szkło z transmission i stal (metalic) w materiałach PBR', async () => {
  for (const id of ['garnek', 'blender']) {
    const glb = parseGlb(await readFile(new URL(id + '.glb', MODELS_URL)));
    assert.ok((glb.extensionsUsed || []).includes('KHR_materials_transmission'), id + ': szkło (KHR_materials_transmission)');
  }
  const cz = parseGlb(await readFile(new URL('czajnik.glb', MODELS_URL)));
  assert.ok(cz.materials.some((m) => (m.pbrMetallicRoughness.metallicFactor || 0) >= 0.8), 'czajnik: stalowy materiał (metalic)');
});

test('S299 f2: siedziska — wymiary jak meble (krzesło ~85-95 cm, stołek ~75 cm, fotel ≥ 85 cm szerokości)', async () => {
  const sz = async (id) => stats(parseGlb(await readFile(new URL(id + '.glb', MODELS_URL)))).size;
  const tap = await sz('krzeslo-tapicerowane');
  assert.ok(tap[0] >= 0.42 && tap[0] <= 0.52 && tap[2] >= 0.44 && tap[2] <= 0.60, 'krzesło tapicerowane ~46×50 cm: ' + tap.map((v) => v.toFixed(2)));
  const rattan = await sz('krzeslo-rattan');
  assert.ok(rattan[0] >= 0.42 && rattan[0] <= 0.52, 'krzesło rattanowe ~46 cm: ' + rattan.map((v) => v.toFixed(2)));
  const drewno = await sz('krzeslo-drewniane');
  assert.ok(drewno[0] >= 0.40 && drewno[0] <= 0.50, 'krzesło drewniane ~44 cm: ' + drewno.map((v) => v.toFixed(2)));
  const stool = await sz('stolek-barkowy');
  assert.ok(stool[1] >= 0.70 && stool[1] <= 0.79, 'stołek barowy ~75 cm wysokości: ' + stool[1].toFixed(2));
  assert.ok(stool[0] <= 0.45, 'stołek barowy wąski (~40 cm): ' + stool[0].toFixed(2));
  const fotel = await sz('fotel-nowoczesny');
  assert.ok(fotel[0] >= 0.85 && fotel[0] <= 0.98, 'fotel ~90 cm szerokości: ' + fotel[0].toFixed(2));
  const off = await sz('krzeslo-biurowe-ergonomiczne');
  assert.ok(off[0] >= 0.62 && off[0] <= 0.78 && off[1] >= 0.98, 'krzesło biurowe z podłokietnikami i zagłówkiem: ' + off.map((v) => v.toFixed(2)));
});

test('S299 f2: siedziska w pokojach demo (Salon, Biuro, Salon boho, Kuchnia z wyspą) — wpisy w katalogu', async () => {
  const { ROOM_FURNISH } = await import('../../public/js/rooms-data.js');
  const used = [['Salon', 'fotel-nowoczesny'], ['Biuro', 'krzeslo-biurowe-ergonomiczne'], ['Salon boho', 'krzeslo-rattan'], ['Kuchnia z wyspą', 'stolek-barkowy']];
  const usedSmall = [['Sypialnia', 'swiece'], ['Kuchnia', 'kubek'], ['Kuchnia z wyspą', 'dzbanek']];
  for (const [room, id] of usedSmall) {
    assert.ok((ROOM_FURNISH[room] || []).some((f) => f && f.dec === id), room + ': ' + id);
    assert.equal(decorationById(id).model, id + '.glb', id + ': model ' + id + '.glb');
    assert.ok(existsSync(new URL(id + '.glb', MODELS_URL)), id + ': plik modelu istnieje');
  }
  for (const [room, id] of used) {
    assert.ok((ROOM_FURNISH[room] || []).some((f) => f && f.dec === id), room + ': ' + id);
    const dec = decorationById(id);
    assert.equal(dec.model, id + '.glb', id + ': model ' + id + '.glb');
    assert.ok(existsSync(new URL(dec.model, MODELS_URL)), id + ': plik modelu istnieje');
  }
});
