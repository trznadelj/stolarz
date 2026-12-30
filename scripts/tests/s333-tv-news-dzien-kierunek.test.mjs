// S333: uwagi z 26.12 (20261226-040433-c89f, 20261226-040137-db83):
// (1) Mieszkanie w bloku — telewizor w dzień pokazuje news (podświetlony, czytelny; applyHighlight nie zeruje emisji ekranu).
//     Model telewizor.glb ma PRAWDZIWY ekran na lokalnej +Z (przód bryły); mat16 to panel tylny — plansza newsa
//     jest nakładana osobno tuż przed przednią ścianką (S333).
// (2) Kierunek ekranu TV w pokojach przykładowych — ekran (lokalne +Z) wszystkich telewizorów zwrócony do wnętrza pokoju.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import * as THREE from 'three';
import { screenNightOn } from '../../public/js/light-kit.js';
import { ROOM_FURNISH, ROOM_PRESETS, MIESZKANIE_FURNISH } from '../../public/js/rooms-data.js';
import { setupTvNewsScreen, TV_NEWS_WIDTH, TV_NEWS_HEIGHT } from '../../public/js/tv-news.js';

const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const TV_NEWS_SRC = await readFile(new URL('../../public/js/tv-news.js', import.meta.url), 'utf8');
const rad = (ry) => ((ry || 0) * Math.PI) / 180;
// Ekran TV w modelu jest na lokalnej +Z (patrz test GLB niżej) — normalna ekranu w świecie po obrocie ry.
const screenNormal = (ry) => new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(0, rad(ry), 0));

// Wycinek updateScreenGlow + harness jak w S286/S317 (czysty blok bez zależności z reszty scene.js).
function glowHarness(el, sun, f, news) {
  const a = SCENE_SRC.indexOf('function updateScreenGlow(night) {');
  const b = SCENE_SRC.indexOf('// Oświetlenie sufitowe LED: konfiguracja');
  assert.ok(a > 0 && b > a, 'wycinek updateScreenGlow');
  const src = SCENE_SRC.slice(a, b);
  const scene = new THREE.Scene();
  const mat = new THREE.MeshStandardMaterial({ emissive: 0x000000, emissiveIntensity: 1 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  mesh.userData = {
    isScreenMesh: true, screenElId: el.id,
    screenBaseEmissive: news ? 0xffffff : 0, screenBaseIntensity: news ? 0.62 : 1
  };
  if (news) mesh.userData.tvNews = true;
  scene.add(mesh);
  const st = { state: { elements: [el] }, sun, getEl(id) { return id === el.id ? el : null; } };
  const fn = new Function('THREE', 'store', 'scene', 'lampFactor', 'screenNightOn', 'SCREEN_NIGHT_EMISSIVE', 'SCREEN_NIGHT_EMISSIVE_INTENSITY',
    src + '\nreturn { updateScreenGlow };')(THREE, st, scene, () => f, screenNightOn, 0x86b4e6, 1.5);
  return { fn, mat, mesh };
}

test('S333 telewizor.glb: ekran jest na lokalnej +Z (przód bryły), a mat16 to wpuszczony panel tylny (-Z)', async () => {
  const buf = await readFile(new URL('../../public/models/telewizor.glb', import.meta.url));
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binOff = 20 + jsonLen + 8;
  const bin = buf.subarray(binOff);
  const readAcc = (i) => {
    const a = json.accessors[i];
    const bv = json.bufferViews[a.bufferView];
    const comp = { 5126: 4, 5123: 2, 5125: 4 }[a.componentType];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    const out = [];
    for (let k = 0; k < a.count; k++) {
      const row = [];
      for (let c = 0; c < n; c++) {
        const o = off + (k * n + c) * comp;
        row.push(a.componentType === 5126 ? bin.readFloatLE(o) : a.componentType === 5123 ? bin.readUInt16LE(o) : bin.readUInt32LE(o));
      }
      out.push(row);
    }
    return out;
  };
  const mats = json.materials || [];
  const acc = json.accessors || [];
  let screen = null, bodyMaxZ = -Infinity, mountMaxZ = -Infinity, screenNormalZ = null;
  for (const mesh of json.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const mn = (mats[prim.material] || {}).name;
      const pos = acc[prim.attributes.POSITION];
      if (!pos || !pos.min || !pos.max) continue;
      if (mn === 'mat17') bodyMaxZ = Math.max(bodyMaxZ, pos.max[2]);
      if (mn === 'mat15') mountMaxZ = Math.max(mountMaxZ, pos.max[2]);
      if (mn === 'mat16') {
        screen = { mesh, prim };
        const nor = readAcc(prim.attributes.NORMAL);
        screenNormalZ = nor[0][2];
      }
    }
  }
  assert.ok(screen, 'materiał mat16 w GLB');
  assert.ok(screen.prim.material >= 0, 'prymityw mat16');
  const pos = acc[screen.prim.attributes.POSITION];
  assert.ok(pos.max[2] < -0.03, 'mat16 (panel tylny) leży na lokalnej -Z (Z ≈ ' + pos.max[2].toFixed(4) + ')');
  assert.ok(screenNormalZ < -0.9, 'normalna mat16 wskazuje -Z (tył TV): ' + screenNormalZ);
  assert.ok(bodyMaxZ > 0.15, 'bryła TV (mat17) wystaje w +Z — tam jest przednia ścianka/ekran (max Z = ' + bodyMaxZ.toFixed(3) + ')');
  assert.ok(mountMaxZ < -0.09, 'wspornik montażowy (mat15) wystaje z tyłu na -Z (max Z = ' + mountMaxZ.toFixed(3) + ')');
});

test('S333 setupTvNewsScreen: plansza newsa 16:9 powstaje PRZED przednią ścianką TV (+Z), mat16 zostaje nietknięty', () => {
  const root = new THREE.Group();
  // Bryła TV w jednostkach modelu: ~4.05 × 2.39 × 0.24, od z=-0.038 do +0.202 (jak telewizor.glb)
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.05, 2.39, 0.24), new THREE.MeshStandardMaterial());
  body.position.set(-0.432, 0.375, 0.0818);
  root.add(body);
  const backMat = new THREE.MeshStandardMaterial({ name: 'mat16' });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.61, 0.95), backMat);
  back.position.set(-0.432, 0.375, -0.0382);
  root.add(back);
  const news = setupTvNewsScreen(back, backMat);
  assert.ok(news && news.mesh, 'zwrócona plansza newsa');
  const plane = news.mesh;
  assert.equal(plane.geometry.type, 'PlaneGeometry', 'plansza to PlaneGeometry (domyślnie skierowana w +Z)');
  const gp = plane.geometry.parameters;
  assert.ok(gp.width > gp.height && Math.abs(gp.width / gp.height - 16 / 9) < 0.01, 'plansza 16:9: ' + gp.width.toFixed(2) + '×' + gp.height.toFixed(2));
  assert.ok(plane.position.z > 0.202, 'plansza PRZED przednią ścianką TV (z=' + plane.position.z.toFixed(3) + ' > 0.202)');
  assert.ok(Math.abs(plane.position.x + 0.432) < 0.01 && Math.abs(plane.position.y - 0.375) < 0.01, 'wyśrodkowana na bryle TV');
  assert.equal(plane.material.map, news.texture, 'tekstura canvas jako map');
  assert.equal(plane.material.emissiveMap, news.texture, 'tekstura canvas jako emissiveMap');
  assert.equal(plane.material.emissive.getHex(), 0xffffff, 'biała emisja (kolorowy news)');
  assert.equal(plane.material.emissiveIntensity, 0.62, 'bazowa emisja newsa');
  assert.equal(news.canvas.width, TV_NEWS_WIDTH);
  assert.equal(news.canvas.height, TV_NEWS_HEIGHT);
  // Panel tylny (mat16) nie dostaje tekstury newsa — news nie ląduje na plecach TV.
  assert.equal(backMat.map, null, 'mat16 bez mapy newsa');
  assert.equal(backMat.emissiveMap, null, 'mat16 bez emissiveMap newsa');
  // scena podpina planszę jako ekran (isScreenMesh, normalna +Z) i odznacza panel tylny.
  assert.match(SCENE_SRC, /'telewizor\.glb': \{ material: 'mat16', normal: \[0, 0, 1\] \}/, 'SCREEN_MODELS: ekran na +Z');
  assert.match(SCENE_SRC, /const screenMesh = \(news\.mesh && news\.mesh !== o\) \? news\.mesh : o;/, 'scena używa planszy newsa jako ekranu');
  assert.match(SCENE_SRC, /screenMesh\.userData\.screenNormal = new THREE\.Vector3\(0, 0, 1\);/, 'normalna ekranu newsa +Z');
  assert.match(SCENE_SRC, /o\.userData\.isScreenMesh = false;/, 'panel tylny przestaje być ekranem');
  assert.match(TV_NEWS_SRC, /plane\.position\.set\([^;]*box\.max\.z/, 'plansza liczona z przedniej ścianki (box.max.z)');
});

test('S333 kierunek ekranu TV: wszystkie telewizory w pokojach przykładowych ekranem do wnętrza (nie w ścianę)', () => {
  const presets = new Map(ROOM_PRESETS.map((p) => [p.name, p]));
  let count = 0;
  for (const [name, list] of Object.entries(ROOM_FURNISH)) {
    const p = presets.get(name);
    assert.ok(p, 'wymiary pokoju ' + name);
    for (const f of list || []) {
      if (!f || !f.dec || String(f.dec).indexOf('telewizor') !== 0) continue;
      count++;
      const n = screenNormal(f.ry);
      const toCenter = new THREE.Vector2(-f.x, -f.z).normalize();
      const dot = n.x * toCenter.x + n.z * toCenter.y;
      assert.ok(dot > 0.5, name + ': TV ekranem do wnętrza (normalna ' + n.toArray().map((v) => +v.toFixed(2)) + ', zbieżność ' + dot.toFixed(2) + ')');
    }
  }
  // 4 TV w ROOM_FURNISH (Salon, wariant 2, boho, Sypialnia hotelowa) + TV z newsem w Mieszkaniu (test niżej).
  assert.ok(count >= 4, 'sprawdzono telewizory we wszystkich pokojach przykładowych (' + count + ')');
  // Jawnie: Salon (prawa ściana) — ekran w -X (S331: ry -90); wariant 2 / boho — ekran w +Z (ry 0); hotelowa — -Z (ry 180).
  assert.equal(ROOM_FURNISH['Salon'].find((f) => f.dec === 'telewizor').ry, -90, 'Salon: ry -90 → ekran w -X (do pokoju)');
  assert.equal(ROOM_FURNISH['Salon — wariant 2'].find((f) => f.dec === 'telewizor').ry || 0, 0, 'Salon — wariant 2: ry 0 → ekran w +Z (do pokoju)');
  assert.equal(ROOM_FURNISH['Salon boho'].find((f) => f.dec === 'telewizor').ry || 0, 0, 'Salon boho: ry 0 → ekran w +Z (do pokoju)');
  assert.equal(ROOM_FURNISH['Sypialnia hotelowa'].find((f) => f.dec === 'telewizor').ry, 180, 'Sypialnia hotelowa: ry 180 → ekran w -Z (do pokoju)');
});

test('S333 Mieszkanie w bloku: TV z newsem ekranem do pokoju dziennego (+X), nie do ściany x=-400', () => {
  const tv = MIESZKANIE_FURNISH.find((f) => f.dec === 'telewizor-75');
  assert.ok(tv && tv.tvNews === true, 'TV z newsem w Mieszkaniu');
  const n = screenNormal(tv.ry);
  assert.ok(n.x > 0.5, 'ekran zwrócony do pokoju dziennego (+X): ' + n.toArray().map((v) => +v.toFixed(2)));
  assert.ok(tv.x > -400, 'TV po stronie pokoju dziennego (ściana działowa x=-400)');
  assert.equal(tv.ry, 90, 'ry 90 → ekran (+Z) obraca się w +X');
});

test('S333 ekran news w dzień: biała emisja i czytelna intensywność niezależnie od suwaka lampek; zwykły TV bez zmian', () => {
  const tvNewsEl = { id: 'tv-news', type: 'model', model: 'telewizor.glb', tvNews: true };
  const tvPlainEl = { id: 'tv', type: 'model', model: 'telewizor.glb' };
  // Dzień, lampki 100%: news świeci białą emisją (0.62).
  let h = glowHarness(tvNewsEl, { enabled: true, hour: 12 }, 1, true);
  h.fn.updateScreenGlow(false);
  assert.equal(h.mat.emissive.getHex(), 0xffffff, 'news w dzień: biała emisja (nie czarna)');
  assert.equal(h.mat.emissiveIntensity, 0.62, 'news w dzień: bazowa emisja 0.62');
  // Dzień, suwak lampek 0%: news nadal podświetlony (czytelny).
  h = glowHarness(tvNewsEl, { enabled: true, hour: 12 }, 0, true);
  h.fn.updateScreenGlow(false);
  assert.equal(h.mat.emissive.getHex(), 0xffffff, 'news w dzień przy lampkach 0%: nadal biała emisja');
  assert.equal(h.mat.emissiveIntensity, 0.62, 'news w dzień przy lampkach 0%: nadal 0.62 (nie gaśnie)');
  // Noc po północy („TV do 24”): news nadal świeci (co najmniej bazowo), zwykły TV gaśnie.
  h = glowHarness(tvNewsEl, { enabled: true, hour: 1 }, 1, true);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissive.getHex(), 0xffffff, 'news po północy: biała emisja');
  assert.equal(h.mat.emissiveIntensity, 1.5, 'news po północy: pełna emisja nocna');
  h = glowHarness(tvNewsEl, { enabled: true, hour: 1 }, 0, true);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissiveIntensity, 0.62, 'news po północy przy lampkach 0%: minimum bazowe 0.62');
  h = glowHarness(tvPlainEl, { enabled: true, hour: 1 }, 1, false);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissiveIntensity, 0, 'zwykły TV po północy nadal gaśnie');
  // Zwykły TV: dzień przy lampkach 0% — bez zmian (0), noc — chłodna poświata.
  h = glowHarness(tvPlainEl, { enabled: true, hour: 12 }, 0, false);
  h.fn.updateScreenGlow(false);
  assert.equal(h.mat.emissiveIntensity, 0, 'zwykły TV w dzień przy lampkach 0%: 0 jak dotąd');
  h = glowHarness(tvPlainEl, { enabled: false }, 1, false);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissive.getHex(), 0x86b4e6, 'zwykły TV w nocy: chłodna poświata bez zmian');
  assert.equal(h.mat.emissiveIntensity, 1.5, 'zwykły TV w nocy: 1.5 bez zmian');
  // applyLampBrightnessSteps ma tę samą zasadę dla newsa (suwak jasności nie gasi ekranu newsa w dzień).
  assert.match(SCENE_SRC, /const isNews = !!o\.userData\.tvNews; \/\/ S333: news zawsze podświetlony \(jak w updateScreenGlow\)/);
  assert.match(SCENE_SRC, /emissiveIntensity = isNews \? base : base \* \(f > 0 \? 1 : 0\);/);
});

test('S333 applyHighlight nie zeruje emisji ekranu TV (po wczytaniu pokoju news zostaje podświetlony)', () => {
  const a = SCENE_SRC.indexOf('export function applyHighlight() {');
  const b = SCENE_SRC.indexOf('export function setSelected(', a);
  assert.ok(a > 0 && b > a, 'wycinek applyHighlight');
  const src = SCENE_SRC.slice(a, b).replace(/^export\s+/, '');
  const mk = (userData, hex) => {
    const mat = new THREE.MeshStandardMaterial({ emissive: hex });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    mesh.userData = userData;
    return mesh;
  };
  const screen = mk({ isScreenMesh: true, tvNews: true }, 0xffffff);
  const body = mk({}, 0x123456);
  const plain = mk({}, 0x222222);
  const g = new THREE.Group(); g.add(screen, body);
  const g2 = new THREE.Group(); g2.add(plain);
  const elementGroups = new Map([['tv', g], ['box', g2]]);
  const st = { workMode: 'presentation', multiSelect: [], selectedId: null, getEl: () => null };
  const run = () => new Function('elementGroups', 'store', 'hoveredElId', 'HOVER_EMISSIVE', src + '\nreturn applyHighlight;')(elementGroups, st, null, 0x262626)();
  run();
  assert.equal(screen.material.emissive.getHex(), 0xffffff, 'ekran z newsem zachowuje białą emisję po applyHighlight');
  assert.equal(body.material.emissive.getHex(), 0x000000, 'korpus TV normalnie czyszczony');
  assert.equal(plain.material.emissive.getHex(), 0x000000, 'inne meble normalnie czyszczone');
  // Zaznaczenie TV w trybie Ustawianie: korpus na niebiesko, ekran bez nadpisywania emisji.
  st.workMode = 'furniture'; st.selectedId = 'tv'; st.getEl = () => ({ id: 'tv' });
  run();
  assert.equal(screen.material.emissive.getHex(), 0xffffff, 'ekran nie dostaje niebieskiego zaznaczenia');
  assert.equal(body.material.emissive.getHex(), 0x3b82f6, 'korpus TV zaznaczony na niebiesko');
});
