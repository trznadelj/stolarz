// S299: rośliny i kwiaty dekoracyjne — jakość modeli GLB (własne modele z Blendera), wpisy w katalogu, ikony, użycie w pokojach demo.
// Modele: monstera-duza, monstera-mala, storczyk, kwiatek, kwiatek-render, skrzydlokwiat, fikus, palma, suchiatki,
// wazon-kwiaty, wazon-kwiaty-render, kwiaty-w-wazonie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import './helpers.mjs';
import { decorationById, renderModelFor } from '../../public/js/decorations.js';
import { ROOM_FURNISH } from '../../public/js/rooms-data.js';
import { tIn } from '../../public/js/i18n.js';

const MODELS_URL = new URL('../../public/models/', import.meta.url);
const ICONS_URL = new URL('../../public/icons/', import.meta.url);

function parseGlb(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'nagłówek glTF');
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
}
function stats(glb) {
  let tris = 0, verts = 0;
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const m of glb.meshes || []) {
    for (const p of m.primitives || []) {
      const pos = glb.accessors[p.attributes.POSITION];
      verts += pos.count;
      tris += p.indices != null ? glb.accessors[p.indices].count / 3 : pos.count / 3;
      for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos.min[k]); mx[k] = Math.max(mx[k], pos.max[k]); }
    }
  }
  return { tris, verts, mn, mx };
}

// [plik, min. liczba trójkątów, dopuszczalna wysokość modelu (m)]
const MODELS = [
  ['monstera-duza.glb', 60000, 1.15, 1.45],
  ['monstera-mala.glb', 40000, 0.72, 1.0],
  ['storczyk.glb', 10000, 0.55, 0.8],
  ['kwiatek-render.glb', 10000, 0.5, 0.75],
  ['kwiatek.glb', 10000, 0.30, 0.46],
  ['skrzydlokwiat.glb', 10000, 0.68, 0.95],
  ['fikus.glb', 15000, 1.25, 1.6],
  ['palma.glb', 30000, 1.15, 1.45],
  ['suchiatki.glb', 12000, 1.2, 1.5],
  ['wazon-kwiaty.glb', 20000, 0.42, 0.56],
  ['wazon-kwiaty-render.glb', 35000, 0.42, 0.56],
  ['kwiaty-w-wazonie.glb', 6000, 0.38, 0.54]
];

for (const [file, minTris, hMin, hMax] of MODELS) {
  test('S299 GLB ' + file + ': PBR + wbudowane tekstury, rozsądny rozmiar i liczba trójkątów, podstawa na y=0', async () => {
    const buf = await readFile(new URL(file, MODELS_URL));
    assert.ok(buf.length <= 5 * 1024 * 1024, file + ': ≤ 5 MB (PWA offline), jest ' + (buf.length / 1048576).toFixed(2) + ' MB');
    const glb = parseGlb(buf);
    const { tris, mn, mx } = stats(glb);
    assert.ok(tris >= minTris, file + ': ≥ ' + minTris + ' trójkątów (jakość), jest ' + tris);
    const h = mx[1] - mn[1];
    assert.ok(h >= hMin && h <= hMax, file + ': wysokość modelu ' + h.toFixed(2) + ' m w zakresie ' + hMin + '–' + hMax + ' m');
    assert.ok(Math.abs(mn[1]) < 0.01, file + ': dno na y=0 (min y=' + mn[1] + ')');
    // brak podwójnej podstawy/pivotu: środek X/Z blisko zera (model centrowany w poziomie w scene.js i tak, ale ma być sensowny)
    assert.ok(Math.abs((mn[0] + mx[0]) / 2) < 0.15 && Math.abs((mn[2] + mx[2]) / 2) < 0.15, file + ': model wyśrodkowany w X/Z');
    // tekstury wbudowane w GLB (żadnych zewnętrznych plików), JPEG
    assert.equal((glb.images || []).filter((i) => i.uri).length, 0, file + ': obrazy wbudowane (bufferView), bez zewnętrznych URI');
    assert.equal((glb.buffers || []).filter((b) => b.uri).length, 0, file + ': bufor wbudowany w GLB');
    assert.ok((glb.images || []).length >= 4, file + ': wbudowane tekstury (min. 4), jest ' + (glb.images || []).length);
    assert.ok((glb.images || []).every((i) => i.mimeType === 'image/jpeg'), file + ': tekstury JPEG (lekki GLB)');
    // materiały PBR z mapą baseColor i normalną (nie płaskie kolory)
    const mats = glb.materials || [];
    assert.ok(mats.length >= 3, file + ': materiały PBR (min. 3), jest ' + mats.length);
    assert.ok(mats.every((m) => 'pbrMetallicRoughness' in m), file + ': każdy materiał ma pbrMetallicRoughness');
    const textured = mats.filter((m) => m.pbrMetallicRoughness.baseColorTexture).length;
    assert.ok(textured >= 2, file + ': materiały z teksturą baseColor (min. 2), jest ' + textured);
    const withNormal = mats.filter((m) => m.normalTexture).length;
    assert.ok(withNormal >= 2, file + ': materiały z normal mapą (min. 2), jest ' + withNormal);
  });
}

test('S299: nowe rośliny w katalogu dekoracji — model, wysokość, wymiary, etykiety PL/EN, ikony', () => {
  const expected = { storczyk: 600, skrzydlokwiat: 800, palma: 1050, fikus: 1400, suchiatki: 1300 };
  for (const [id, h] of Object.entries(expected)) {
    const dec = decorationById(id);
    assert.ok(dec, id + ': dekoracja w katalogu');
    assert.ok(!dec.proc, id + ': dekoracja modelowa (GLB), nie proceduralna');
    assert.equal(dec.model, id + '.glb', id + ': plik modelu');
    assert.equal(dec.height, h, id + ': wysokość docelowa ' + h + ' mm');
    assert.ok(dec.width >= 200 && dec.depth >= 200, id + ': gabaryty kolizji (width/depth)');
    const pl = tIn(dec.labelKey, 'pl');
    const en = tIn(dec.labelKey, 'en');
    assert.ok(pl && pl !== dec.labelKey, id + ': etykieta PL (' + pl + ')');
    assert.ok(en && en !== dec.labelKey && en !== pl, id + ': etykieta EN (' + en + ')');
    assert.ok(existsSync(new URL(id + '.png', ICONS_URL)), id + ': ikona public/icons/' + id + '.png');
  }
  assert.ok(tIn('dec.storczyk', 'pl') === 'Storczyk' && tIn('dec.skrzydlokwiat', 'pl') === 'Skrzydłokwiat', 'PL nazwy nowych roślin');
});

test('S299: ulepszone rośliny — monstera, kwiatek, wazon z kwiatami, kwiaty w wazonie — nowe modele i warianty render', async () => {
  assert.equal(decorationById('monstera-duza').model, 'monstera-duza.glb');
  assert.equal(decorationById('monstera-duza').height, 1200);
  assert.equal(decorationById('monstera-mala').model, 'monstera-mala.glb');
  assert.equal(decorationById('kwiatek').model, 'kwiatek.glb');
  assert.equal(decorationById('kwiatek').renderModel, 'kwiatek-render.glb');
  assert.equal(decorationById('wazon-kwiaty').model, 'wazon-kwiaty.glb');
  assert.equal(decorationById('wazon-kwiaty').renderModel, 'wazon-kwiaty-render.glb');
  assert.equal(decorationById('kwiaty-w-wazonie').model, 'kwiaty-w-wazonie.glb');
  assert.equal(renderModelFor('kwiatek.glb'), 'kwiatek-render.glb');
  assert.equal(renderModelFor('wazon-kwiaty.glb'), 'wazon-kwiaty-render.glb');
  // ikony odświeżone dla roślin (istnieją)
  for (const id of ['kwiatek', 'monstera-duza', 'monstera-mala', 'wazon-kwiaty', 'kwiaty-w-wazonie']) {
    assert.ok(existsSync(new URL(id + '.png', ICONS_URL)), 'ikona ' + id + '.png');
  }
  // modele kwiatów w wazonie: szklany wazon (transmission) i kwiaty (tekstury) — nie są czarne i nie są jednokolorowe
  for (const file of ['wazon-kwiaty.glb', 'wazon-kwiaty-render.glb']) {
    const glb = parseGlb(await readFile(new URL(file, MODELS_URL)));
    const names = glb.materials.map((m) => m.name);
    assert.ok(names.includes('Glass_Vase') && names.includes('Rose_Petal') && names.includes('Rose_Leaf'), file + ': materiały bukietu (szkło, płatki, liście)');
    assert.ok((glb.extensionsUsed || []).includes('KHR_materials_transmission'), file + ': szkło wazonu (KHR_materials_transmission)');
  }
  const mon = parseGlb(await readFile(new URL('monstera-duza.glb', MODELS_URL)));
  const mn = mon.materials.map((m) => m.name);
  assert.ok(mn.includes('Plant_Green') && mn.includes('Pot_Ceramic') && mn.includes('Soil'), 'monstera-duza: liście, ceramika i ziemia');

  // proporcje dużej monstery: liście z nacięciami — sprawdzamy liczbę trójkątów i sensowną szerokość
  const ms = stats(mon);
  assert.ok(ms.tris >= 75000, 'monstera-duza: bogata siatka liści (' + ms.tris + ' tri)');
  assert.ok((ms.mx[0] - ms.mn[0]) / (ms.mx[1] - ms.mn[1]) > 0.7, 'monstera-duza: szeroka korona');
  // S299 it.2/it.3: storczyki — duże kwiaty z wargowym płatkiem (Orchid_Lip) i żółtym słupkiem (Orchid_Column)
  for (const file of ['storczyk.glb', 'kwiatek-render.glb']) {
    const og = parseGlb(await readFile(new URL(file, MODELS_URL)));
    const on = (og.materials || []).map((m) => m.name);
    assert.ok(on.includes('Orchid_Lip') && on.includes('Orchid_Column') && on.includes('Orchid_Petal'), file + ': płatki + wargowy płatek + słupek');
    assert.ok(stats(og).tris >= 12000, file + ': pełne kwiaty (więcej geometrii niż v1 — ' + stats(og).tris + ' tri)');
  }
});

test('S432: pokoje demo używają zielonych roślin proceduralnych (koniec białych GLB w renderach)', () => {
  const has = (room, dec) => (ROOM_FURNISH[room] || []).some((f) => f && f.dec === dec);
  assert.ok(has('Sypialnia', 'galaz-oliwna'), 'Sypialnia: gałąź oliwna na komodzie');
  assert.ok(has('Sypialnia hotelowa', 'monstera-srednia'), 'Sypialnia hotelowa: monstera w narożniku');
  assert.ok(has('Sypialnia hotelowa', 'galaz-oliwna'), 'Sypialnia hotelowa: gałąź oliwna na biurku');
  assert.ok(has('Kuchnia z wyspą', 'galaz-oliwna'), 'Kuchnia z wyspą: gałęzie oliwne');
  assert.ok(has('Kuchnia z wyspą', 'monstera-srednia'), 'Kuchnia z wyspą: monstera (zielona proceduralna)');
  assert.ok(has('Salon', 'galaz-oliwna'), 'Salon: gałąź oliwna (bez pióropuszy)');
  assert.ok(has('Salon', 'monstera-srednia'), 'Salon: duża monstera proceduralna');
  // S432: żadnych roślin GLB (białych w renderze) w pokojach przykładowych
  const glbPlants = ['monstera-duza', 'monstera-mala', 'fikus', 'suchiatki', 'palma', 'skrzydlokwiat', 'storczyk', 'kwiatek'];
  for (const room of Object.keys(ROOM_FURNISH)) {
    for (const f of ROOM_FURNISH[room] || []) {
      if (f && f.dec && glbPlants.includes(f.dec)) assert.fail(room + ': ' + f.dec + ' (GLB renderuje się biało — użyj proceduralnej zieleni)');
    }
  }
  // katalog nadal ma definicje roślin (modele są w bibliotece, choć pokoje używają procu)
  for (const id of ['galaz-oliwna', 'monstera-srednia']) assert.ok(decorationById(id), id + ': w katalogu dekoracji');
});