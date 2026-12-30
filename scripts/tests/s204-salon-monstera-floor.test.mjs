// S204: Salon — prawidłowa skala/posadowienie monstery (nowy model Quaternius, CC0) i stonowana podłoga (floorPreset).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import { decorationById } from '../../public/js/decorations.js';
import { SAMPLE_STYLE, MIESZKANIE_STYLE, ROOM_FURNISH } from '../../public/js/rooms-data.js';
import * as floor from '../../public/js/floor-library.js';
import { readAppSrc } from './app-src.mjs';

const NOTICES = await readFile(new URL('../../THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8');
const APP_SRC = readAppSrc();
const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');

function parseGlb(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'nagłówek glTF');
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
}

// Obrót punktu kwaternionem [x,y,z,w] (glTF używa kwaternionów x,y,z,w).
function rotateQuat(p, q) {
  const [x, y, z, w] = q;
  const ix = w * p[0] + y * p[2] - z * p[1];
  const iy = w * p[1] + z * p[0] - x * p[2];
  const iz = w * p[2] + x * p[1] - y * p[0];
  const iw = -x * p[0] - y * p[1] - z * p[2];
  return [
    ix * w + iw * -x + iy * -z - iz * -y,
    iy * w + iw * -y + iz * -x - ix * -z,
    iz * w + iw * -z + ix * -y - iy * -x
  ];
}

function worldBounds(glb) {
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const node of glb.nodes || []) {
    if (node.mesh == null) continue;
    const s = node.scale || [1, 1, 1];
    const r = node.rotation || [0, 0, 0, 1];
    const t = node.translation || [0, 0, 0];
    for (const prim of glb.meshes[node.mesh].primitives || []) {
      const a = glb.accessors[prim.attributes.POSITION];
      for (let i = 0; i < 3; i++) {
        for (let k = 0; k < 8; k++) {
          const p = [(k & 1 ? a.max : a.min)[0] * s[0], (k & 2 ? a.max : a.min)[1] * s[1], (k & 4 ? a.max : a.min)[2] * s[2]];
          const q = rotateQuat(p, r);
          for (let j = 0; j < 3; j++) {
            const v = q[j] + t[j];
            if (v < min[j]) min[j] = v;
            if (v > max[j]) max[j] = v;
          }
        }
      }
    }
  }
  return { min, max, size: max.map((v, i) => v - min[i]) };
}

test('S204/S299: monstera-duza — nowy model (własny, Blender), skala <= 170 cm i realne proporcje', async () => {
  const dec = decorationById('monstera-duza');
  assert.ok(dec, 'dekoracja monstera-duza istnieje');
  assert.equal(dec.model, 'monstera-duza.glb');
  assert.ok(dec.height >= 1000 && dec.height <= 1700, 'wysokość docelowa 100-170 cm: ' + dec.height);
  assert.equal(dec.height, 1200, 'po S204 duża monstera ma 120 cm (nie dominuje salonu)');
  // S299: własny model (sercowate liście z klapami) — korona szeroka (~1.05 m przy 1.35 m wysokości, po przeskalowaniu do 1200 mm ~0.93 m),
  // scene.js ogranicza X/Z do 1000 mm, żeby nie wchodził w witrynę/regał.
  assert.match(SCENE_SRC, /MODEL_MAX_WIDTH = \{ 'monstera-duza\.glb': 1000 \}/, 'limit szerokości dużej monstery w scene.js');
  assert.match(SCENE_SRC, /if \(maxW\) \{[\s\S]*?clone\.scale\.x \*= maxW \/ s1\.x/, 'skalowanie X do limitu szerokości');
  assert.match(SCENE_SRC, /if \(s1\.z > maxW\) clone\.scale\.z \*= maxW \/ s1\.z/, 'skalowanie Z do limitu głębokości');

  const glb = parseGlb(await readFile(new URL('../../public/models/monstera-duza.glb', import.meta.url)));
  const wb = worldBounds(glb);
  assert.ok(wb.size[1] > 0.5 && wb.size[1] < 1.5, 'model ma sensowną wysokość w jednostkach glTF: ' + wb.size[1]);
  // S299: model ma wysokość 1.35 m (liście wysoko + doniczka), szerokość ~1.05 m -> ratio ~0.78; nadal „szersza niż wysoka” nie jest wymagane.
  assert.ok(wb.size[0] / wb.size[1] > 0.65 && wb.size[0] / wb.size[1] < 2.0, 'proporcje szerokość/wysokość jak monstera: ' + (wb.size[0] / wb.size[1]));
  // Posadowienie: dół modelu (dno doniczki) na y=0 (tolerancja 2 cm w skali modelu).
  assert.ok(Math.abs(wb.min[1]) < 0.02, 'dno doniczki na poziomie 0 (min y=' + wb.min[1] + ')');
  // S299: model własny (Blender) — osobne materiały: liście, łodygi, ceramiczna doniczka, ziemia.
  const mats = (glb.materials || []).map((m) => m.name).join(' ');
  assert.match(mats, /Plant_Green/, 'liście mają własny materiał');
  assert.match(mats, /Pot_Ceramic/, 'doniczka ma własny materiał');
  assert.match(mats, /Soil/, 'ziemia ma własny materiał');
  assert.equal((glb.materials || []).length, 4, 'liście, łodygi, doniczka i ziemia jako osobne materiały');
  for (const m of glb.materials || []) {
    assert.ok('pbrMetallicRoughness' in m, 'materiał PBR: ' + m.name);
  }
});

test('S204/S299: licencja i atrybucja modelu monstery w THIRD_PARTY_NOTICES', () => {
  // S299: monstera-duza to własny model proceduralny (Blender) — wpis w sekcji „Rośliny i kwiaty — modele własne”.
  assert.match(NOTICES, /Rośliny i kwiaty — modele własne \(S299, Blender, licencja projektu\)/, 'sekcja własnych modeli roślin');
  const line = NOTICES.split('\n').find((l) => l.includes('monstera-duza.glb')) || '';
  assert.ok(line, 'wpis monstera-duza.glb w THIRD_PARTY_NOTICES');
  assert.match(line, /Monstera deliciosa/, 'opis modelu: monstera');
  assert.match(NOTICES, /Autor: projekt Stolarz; licencja: MIT/, 'autor i licencja (projekt, MIT)');
});

test('S204: Salon — monstera stoi na podłodze (y=0) i nie jest w ścianie', () => {
  const furn = ROOM_FURNISH['Salon'] || [];
  const mon = furn.filter((f) => f.dec === 'monstera-srednia');
  assert.equal(mon.length, 1, 'jedna duża monstera (proc) w Salonie');
  assert.ok(!mon[0].y, 'monstera posadowiona na podłodze (brak podniesienia y)');
  assert.ok(mon[0].x > -2400 && mon[0].x < 2400 && mon[0].z > -1900 && mon[0].z < 1900, 'w obrębie pokoju');
  const all = ['Salon', 'Salon — wariant 2', 'Salon boho'];
  for (const room of all) {
    const m = (ROOM_FURNISH[room] || []).find((f) => f.dec === 'monstera-srednia');
    assert.ok(m, room + ': jest monstera-srednia');
    assert.ok(!m.y, room + ': y=0');
  }
});

test('S204: pokoje przykładowe mają jawny floorPreset (biblioteka S197) — koniec z pomarańczowym oak-rustic', () => {
  // Stary Salon (#a9713f, planks) trafiał w oak-rustic — to był „drażniący” pomarańcz.
  assert.equal(floor.nearestPreset('planks', '#a9713f').id, 'oak-rustic', 'diagnoza: stary kolor Salonu -> oak-rustic');
  const salon = SAMPLE_STYLE['Salon'];
  assert.ok(salon.preset, 'Salon ma floorPreset');
  assert.notEqual(salon.preset, 'oak-rustic', 'Salon nie używa już oak-rustic');
  assert.equal(salon.preset, 'ash', 'Salon: Jesion (stonowany, jasny)');
  const salonPreset = floor.getPreset(salon.preset);
  assert.ok(salonPreset, 'preset Salonu istnieje w bibliotece: ' + salon.preset);
  assert.equal(salonPreset.group, 'planks', 'Salon: panele');
  // Stonowana podłoga: nie nasycony pomarańcz (H ~30°, S > 55%).
  const hex = salonPreset.base.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const sat = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
  assert.ok(sat < 0.45, 'kolor Salonu stonowany (nasycenie ' + sat.toFixed(2) + ')');

  // Wszystkie style pokoi przykładowych + mieszkanie mają preset zgodny z typem podłogi.
  for (const [name, stl] of Object.entries(SAMPLE_STYLE)) {
    assert.ok(stl.preset, name + ': floorPreset ustawiony');
    const p = floor.getPreset(stl.preset);
    assert.ok(p, name + ': preset istnieje (' + stl.preset + ')');
    assert.equal(floor.presetToFloorType(p), stl.type, name + ': preset pasuje do typu (' + stl.type + ')');
    if (stl.type === 'planks') assert.notEqual(stl.preset, 'oak-rustic', name + ': bez rażącego pomarańczu');
  }
  assert.ok(MIESZKANIE_STYLE.preset, 'Mieszkanie w bloku: floorPreset ustawiony');
  assert.ok(floor.getPreset(MIESZKANIE_STYLE.preset), 'preset mieszkania istnieje');

  // app.js faktycznie nakłada preset przy wczytywaniu próbek (setSampleBand + loadAll + mieszkanie).
  assert.match(APP_SRC, /store\.setFloorPreset\(stl\.preset \|\| ''\)/, 'app.js: preset z SAMPLE_STYLE');
  assert.match(APP_SRC, /store\.setFloorPreset\(MIESZKANIE_STYLE\.preset \|\| ''\)/, 'app.js: preset mieszkania');
  const count = (APP_SRC.match(/store\.setFloorPreset\((stl|MIESZKANIE_STYLE)\.preset \|\| ''\)/g) || []).length;
  assert.ok(count >= 3, 'preset nakładany w setSampleBand, loadAll i mieszkaniu (>=3 miejsc): ' + count);
});
