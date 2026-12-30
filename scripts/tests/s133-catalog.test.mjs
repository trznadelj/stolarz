import { readAppSrc } from './app-src.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import { applianceGroup } from '../../public/js/appliances.js';
import * as catalog from '../../public/js/element-catalog.js';
import { tIn, checkI18nParity } from '../../public/js/i18n.js';
import { decorationById, filterDecorations } from '../../public/js/decorations.js';

const ROOT = new URL('../../', import.meta.url);

function buildFaucet(type, color, extra) {
  const g = new THREE.Group();
  const t = catalog.faucetTypeById(type);
  applianceGroup(Object.assign({ appliance: 'faucet', width: t.width, height: t.height, depth: t.depth, faucetType: type, faucetColor: color }, extra || {}), g);
  return g;
}
function partMeshes(g, part) {
  const out = [];
  g.traverse((o) => { if (o.isMesh && o.userData.faucetPart === part) out.push(o); });
  return out;
}
function boxOf(g, part) {
  const b = new THREE.Box3();
  let n = 0;
  g.traverse((o) => { if (o.isMesh && (!part || o.userData.faucetPart === part)) { b.expandByObject(o); n++; } });
  return n ? b : null;
}

test('S133: katalog kranów - 5 typów, 4 kolory, wymiary i domyślne wartości', () => {
  assert.deepEqual(catalog.FAUCET_TYPES.map((t) => t.id), ['classic-low', 'high-arc', 'pull-out', 'wall-mounted', 'rain-shower']);
  assert.deepEqual(catalog.FAUCET_COLOR_IDS, ['chrome', 'black', 'brass', 'brushedSteel']);
  assert.equal(catalog.DEFAULT_FAUCET_TYPE, 'high-arc');
  assert.equal(catalog.DEFAULT_FAUCET_COLOR, 'chrome');
  assert.equal(catalog.normalizeFaucetType('nie-ma'), 'high-arc');
  assert.equal(catalog.normalizeFaucetColor('nie-ma'), 'chrome');
  assert.equal(catalog.faucetTypeById('classic-low').height, 200, 'niska ~200 mm');
  assert.equal(catalog.faucetTypeById('high-arc').height, 360, 'wysoka ~360 mm');
  assert.ok(catalog.faucetTypeById('pull-out').height >= 380, 'wyciągana wysoka');
  assert.equal(catalog.faucetTypeById('wall-mounted').mount, 'wall');
  assert.equal(catalog.faucetTypeById('rain-shower').mount, 'wall');
  assert.equal(catalog.faucetTypesForMount('deck').length, 3);
  assert.equal(catalog.faucetTypesForMount('wall').length, 2);
  for (const t of catalog.FAUCET_TYPES) {
    assert.ok(t.width > 0 && t.height > 0 && t.depth > 0, t.id + ': wymiary dodatnie');
    assert.equal(t.proc, 'faucet');
    assert.ok(t.colors.length === 4);
    assert.ok(t.colors.includes(t.defaultColor));
    assert.ok(tIn(t.labelKey, 'pl') !== t.labelKey && tIn(t.labelKey, 'en') !== t.labelKey, t.id + ': i18n');
  }
  // kolory: chrom metaliczny i błyszczący, czarny mat, mosiądz, stal szczotkowana
  const c = catalog.FAUCET_COLORS;
  assert.ok(c.chrome.metalness >= 0.9 && c.chrome.roughness <= 0.2);
  assert.ok(c.black.roughness >= 0.5 && c.black.metalness <= 0.6);
  assert.ok(c.brass.metalness >= 0.8 && c.brass.hex === 0xc9a24a);
  assert.ok(c.brushedSteel.roughness > c.chrome.roughness);
  for (const id of catalog.FAUCET_COLOR_IDS) {
    assert.ok(tIn(c[id].labelKey, 'pl') !== c[id].labelKey);
    assert.ok(tIn(c[id].labelKey, 'en') !== c[id].labelKey);
  }
});

test('S133: geometria kranów - proporcje, części i typy (bbox w obrysie typu)', () => {
  for (const t of catalog.FAUCET_TYPES) {
    for (const col of catalog.FAUCET_COLOR_IDS) {
      const g = buildFaucet(t.id, col);
      const meta = g.userData.faucet;
      assert.ok(meta && meta.type === t.id && meta.color === col, t.id + '/' + col + ': metadane');
      const bb = new THREE.Box3().setFromObject(g);
      assert.ok(bb.min.x >= -t.width / 2 - 1 && bb.max.x <= t.width / 2 + 1, t.id + '/' + col + ': szerokość w obrysie ' + t.width + ' (' + bb.min.x.toFixed(0) + '..' + bb.max.x.toFixed(0) + ')');
      assert.ok(bb.max.y <= t.height + 1, t.id + '/' + col + ': wysokość w obrysie ' + t.height + ' (' + bb.max.y.toFixed(0) + ')');
      if (t.mount === 'deck') {
        assert.ok(bb.min.y >= -1 && bb.min.y <= 2, t.id + ': podstawa na y=0 (' + bb.min.y.toFixed(1) + ')');
        assert.ok(bb.max.y >= t.height * 0.8, t.id + ': wykorzystuje wysokość (' + bb.max.y.toFixed(0) + ')');
        assert.ok(bb.max.z > t.depth * 0.5, t.id + ': wylew skierowany w +z');
        assert.ok(bb.max.z - bb.min.z <= t.depth + 12, t.id + ': głębokość w obrysie (' + (bb.max.z - bb.min.z).toFixed(0) + ' ≤ ' + t.depth + ')');
        assert.ok(partMeshes(g, 'base').length >= 2, t.id + ': podstawa + uszczelka');
        assert.ok(partMeshes(g, 'body').length >= 2, t.id + ': korpus');
        assert.ok(partMeshes(g, 'spout').length >= 1, t.id + ': wylewka');
        assert.ok(partMeshes(g, 'aerator').length >= 1, t.id + ': perlator');
        assert.ok(partMeshes(g, 'lever').length >= 3, t.id + ': dźwignia');
        assert.ok(partMeshes(g, 'hose').length === 2, t.id + ': 2 wężyki');
      } else {
        assert.ok(bb.min.z >= -t.depth / 2 - 1, t.id + ': tył przy ścianie (z=-depth/2), min.z=' + bb.min.z.toFixed(1));
        assert.ok(bb.max.z <= t.depth / 2 + 1, t.id + ': wylew w obrysie głębokości, max.z=' + bb.max.z.toFixed(1));
        assert.ok(partMeshes(g, 'plate').length >= 1, t.id + ': rozeta/tył');
        assert.ok(partMeshes(g, 'lever').length >= 2, t.id + ': dźwignia');
      }
    }
  }
  // klasyczna niska jest wyraźnie niższa od wysokiej
  const low = new THREE.Box3().setFromObject(buildFaucet('classic-low', 'chrome'));
  const high = new THREE.Box3().setFromObject(buildFaucet('high-arc', 'chrome'));
  assert.ok(high.max.y > low.max.y + 100, 'high-arc > classic-low + 100 mm');
  // wyciągany dziób: sprężyna + wyraźna głowica
  const pull = buildFaucet('pull-out', 'brushedSteel');
  assert.ok(partMeshes(pull, 'spring').length >= 8, 'pull-out: sprężyna (' + partMeshes(pull, 'spring').length + ' zwojów)');
  assert.ok(partMeshes(pull, 'head').length >= 3, 'pull-out: głowica');
  // ścienna podtynkowa: krótka wylewka i korpus
  const wall = buildFaucet('wall-mounted', 'black');
  assert.ok(partMeshes(wall, 'body').length >= 1 && partMeshes(wall, 'spout').length >= 1 && partMeshes(wall, 'aerator').length >= 1);
  // deszczownica: słup, ramię, deszczownica, dysze, mieszacz
  const rain = buildFaucet('rain-shower', 'brass');
  assert.ok(partMeshes(rain, 'riser').length === 1);
  assert.ok(partMeshes(rain, 'arm').length >= 2);
  assert.ok(partMeshes(rain, 'rose').length >= 2);
  assert.ok(partMeshes(rain, 'nozzles').length >= 1);
  assert.ok(partMeshes(rain, 'mixer').length >= 3);
  const rbb = new THREE.Box3().setFromObject(rain);
  assert.ok(rbb.max.y > 1050, 'deszczownica sięga ~2050 mm nad podłogą (mountBottom 900 + 1150)');
});

test('S133: kolor baterii zmienia materiał (chrom / czarny mat / mosiądz / stal)', () => {
  for (const colId of catalog.FAUCET_COLOR_IDS) {
    const col = catalog.FAUCET_COLORS[colId];
    const g = buildFaucet('high-arc', colId);
    let found = null;
    g.traverse((o) => {
      if (!o.isMesh || found) return;
      const m = o.material;
      if (m && m.color && m.color.getHex() === col.hex) found = m;
    });
    assert.ok(found, colId + ': materiał w kolorze z katalogu');
    assert.ok(Math.abs(found.metalness - col.metalness) < 1e-6 && Math.abs(found.roughness - col.roughness) < 1e-6, colId + ': metalness/roughness');
  }
  // nieznany kolor → chrom (domyślny)
  const g = buildFaucet('classic-low', 'nie-ma');
  assert.equal(g.userData.faucet.color, 'chrome');
});

test('S133: stara bateria (bez typu, 180×320×220) działa i skaluje się do el.height', () => {
  const g = new THREE.Group();
  applianceGroup({ appliance: 'faucet', width: 180, height: 320, depth: 220 }, g);
  assert.equal(g.userData.faucet.type, 'high-arc');
  assert.equal(g.userData.faucet.color, 'chrome');
  const bb = new THREE.Box3().setFromObject(g);
  assert.ok(bb.max.y <= 321 && bb.max.y >= 280, 'wysokość dopasowana do 320 (' + bb.max.y.toFixed(0) + ')');
  const g2 = new THREE.Group();
  applianceGroup({ appliance: 'faucet', width: 180, height: 720, depth: 220, faucetType: 'high-arc' }, g2);
  const bb2 = new THREE.Box3().setFromObject(g2);
  assert.ok(bb2.max.y <= 721 && bb2.max.y >= 620, 'skala 2x (' + bb2.max.y.toFixed(0) + ')');
});

test('S133: katalog elementów (JSON) - spójność id, nazw PL/EN, wymiarów i kolorów', () => {
  const json = JSON.parse(JSON.stringify(catalog.ELEMENT_CATALOG));
  assert.ok(Array.isArray(json) && json.length >= 10);
  const ids = new Set();
  for (const e of json) {
    assert.ok(!ids.has(e.id), 'duplikat id: ' + e.id);
    ids.add(e.id);
    assert.ok(['faucet', 'tile', 'handles', 'knobs'].indexOf(e.category) >= 0, e.id + ': kategoria');
    assert.ok(e.name && e.name.pl && e.name.en, e.id + ': nazwa PL/EN');
    assert.equal(tIn(e.labelKey, 'pl'), e.name.pl, e.id + ': i18n PL zgodne z katalogiem');
    assert.equal(tIn(e.labelKey, 'en'), e.name.en, e.id + ': i18n EN zgodne z katalogiem');
    assert.ok(e.dimensions && e.dimensions.width > 0 && e.dimensions.height > 0 && e.dimensions.depth > 0, e.id + ': wymiary');
    assert.ok(Array.isArray(e.colors) && e.colors.length > 0 && e.colors.includes(e.defaultColor), e.id + ': kolory');
    assert.ok(!('price' in e) && !('cost' in e) && !('cena' in e), e.id + ': bez cen zakupu');
    assert.ok(e.proc === null || e.proc === 'faucet' || e.proc === 'handle', e.id + ': proc');
    assert.ok(e.model === null && (e.proc || e.category === 'tile'), e.id + ': źródło geometrii (proc dla kranów, format dla kafelków)');
  }
  assert.equal(catalog.catalogByCategory('faucet').length, 5);
  assert.equal(catalog.catalogByCategory('tile').length, catalog.TILE_FORMATS.length);
  assert.ok(catalog.catalogEntryById('tile-30x60'));
  assert.equal(catalog.catalogEntryById('nie-ma'), null);
  assert.ok(catalog.ELEMENT_CATEGORIES.some((c) => c.id === 'faucet') && catalog.ELEMENT_CATEGORIES.some((c) => c.id === 'tile'));
  for (const c of catalog.ELEMENT_CATEGORIES) assert.ok(tIn(c.labelKey, 'pl') !== c.labelKey);
  // zgodność z dekoracjami: bateria i bateria-scienna wskazują typy z katalogu
  const bat = decorationById('bateria');
  const batW = decorationById('bateria-scienna');
  assert.ok(bat && bat.proc === 'faucet' && catalog.faucetTypeById(bat.faucetType).id === 'high-arc');
  assert.ok(batW && batW.proc === 'faucet' && batW.wallMount === true && batW.faucetType === 'wall-mounted');
  assert.equal(catalog.faucetTypeById(batW.faucetType).mount, 'wall');
  assert.ok(decodeURIComponent(JSON.stringify(batW)).length > 0);
});

test('S133: kafelki - formaty, style, fuga, orientacja i okres powtórzenia tekstury', () => {
  assert.deepEqual(catalog.TILE_FORMATS.map((f) => f.id), ['10x10', '20x20', '30x30', '30x60', '60x30', 'mosaic25', 'metro', '60x120', '120x120']);
  assert.deepEqual(catalog.TILE_STYLES.map((s) => s.id), ['white', 'cream', 'bottleGreen', 'pompeian', 'marble', 'terrazzo', 'travertine', 'sandstone']);
  assert.equal(catalog.normalizeTileStyle('nie-ma'), 'white');
  assert.equal(catalog.normalizeTileFormat('nie-ma'), '30x60');
  assert.equal(catalog.normalizeTileOrient('nie-ma'), 'h');
  assert.equal(catalog.normalizeTileGrout('nie-ma'), 'light');
  for (const f of catalog.TILE_FORMATS) {
    assert.ok(f.tileW > 0 && f.tileH > 0);
    assert.ok(tIn(f.labelKey, 'pl') !== f.labelKey && tIn(f.labelKey, 'en') !== f.labelKey, f.id + ': i18n formatu');
  }
  for (const s of catalog.TILE_STYLES) {
    assert.match(s.color, /^#[0-9a-fA-F]{6}$/);
    assert.ok(tIn(s.labelKey, 'pl') !== s.labelKey && tIn(s.labelKey, 'en') !== s.labelKey, s.id + ': i18n stylu');
  }
  assert.equal(catalog.TILE_GROUTS.light.color, '#d7d5cf');
  assert.equal(catalog.TILE_GROUTS.dark.color, '#33373b');
  assert.ok(tIn(catalog.TILE_GROUTS.dark.labelKey, 'pl') !== catalog.TILE_GROUTS.dark.labelKey);
  // specyfikacja renderu: formaty i orientacja
  const s1010 = catalog.tileSpecFor({ style: 'white', format: '10x10', orient: 'h', grout: 'light' });
  assert.equal(s1010.tileW, 100); assert.equal(s1010.tileH, 100);
  assert.equal(s1010.periodW, 200); assert.equal(s1010.periodH, 200);
  const s3060h = catalog.tileSpecFor({ style: 'white', format: '30x60', orient: 'h', grout: 'light' });
  assert.equal(s3060h.tileW, 600); assert.equal(s3060h.tileH, 300);
  assert.equal(s3060h.periodW, 1200); assert.equal(s3060h.periodH, 600);
  const s3060v = catalog.tileSpecFor({ style: 'white', format: '30x60', orient: 'v', grout: 'light' });
  assert.equal(s3060v.tileW, 300); assert.equal(s3060v.tileH, 600);
  assert.equal(s3060v.periodW, 600); assert.equal(s3060v.periodH, 1200);
  const s2010 = catalog.tileSpecFor({ style: 'cream', format: '20x20', orient: 'v', grout: 'dark' });
  assert.equal(s2010.tileW, 200); assert.equal(s2010.tileH, 200);
  assert.equal(s2010.groutColor, '#33373b');
  const sMosaic = catalog.tileSpecFor({ style: 'terrazzo', format: 'mosaic25', orient: 'h', grout: 'light' });
  assert.equal(sMosaic.tileW, 25); assert.equal(sMosaic.tileH, 25);
  assert.equal(sMosaic.cols, 10); assert.equal(sMosaic.periodW, 250); assert.equal(sMosaic.periodH, 250);
  assert.equal(sMosaic.pattern, 'terrazzo');
  // styl ustawia kolor bazowy; kolor z pasa (color picker) ma pierwszeństwo; wzór zależy od stylu
  const marble = catalog.tileSpecFor({ style: 'marble', format: '20x20' });
  assert.equal(marble.pattern, 'marble');
  assert.equal(marble.color, catalog.TILE_STYLES.find((s) => s.id === 'marble').color);
  const custom = catalog.tileSpecFor({ style: 'white', format: '20x20', color: '#123456' });
  assert.equal(custom.color, '#123456');
  assert.equal(catalog.tileSpecFor({ style: 'bottleGreen' }).color, '#2f5d4a');
  const nb = catalog.normalizeTileBand({ style: 'zly', format: 'zly', orient: 'x', grout: 'x' });
  assert.deepEqual(nb, { style: 'white', format: '30x60', orient: 'h', grout: 'light', bandType: 'tiles', bond: 'stack' });
});

test('S133: integracja - panel Pomieszczenie, i18n, wyszukiwanie dekoracji i ikony', () => {
  const html = fs.readFileSync(new URL('public/index.html', ROOT), 'utf8');
  for (const id of ['tile-style', 'tile-format', 'tile-orient', 'tile-grout']) assert.ok(html.includes('id="' + id + '"'), 'panel Pomieszczenie: ' + id);
  for (const f of catalog.TILE_FORMATS) assert.ok(html.includes('value="' + f.id + '"'), 'opcja formatu: ' + f.id);
  for (const s of catalog.TILE_STYLES) assert.ok(html.includes('value="' + s.id + '"'), 'opcja stylu: ' + s.id);
  for (const g of ['light', 'dark']) assert.ok(html.includes('value="' + g + '"'), 'opcja fugi: ' + g);
  const appSrc = readAppSrc();
  assert.ok(/function syncBandControls\(/.test(appSrc), 'app.js: syncBandControls');
  assert.ok(/style: \$\('tile-style'\)/.test(appSrc) && /grout: \$\('tile-grout'\)/.test(appSrc), 'applyBand zbiera pola kafelków');
  assert.ok(/dec\.faucetType/.test(appSrc), 'app.js: dekoracja baterii przekazuje faucetType');
  assert.ok(/'faucetType', 'faucetColor', 'faucetMount'/.test(appSrc), 'placeDecoration przenosi pola baterii');
  const sceneSrc = fs.readFileSync(new URL('public/js/scene.js', ROOT), 'utf8');
  assert.ok(/from '\.\/element-catalog\.js'/.test(sceneSrc), 'scene.js importuje katalog');
  assert.ok(/tileSpecFor\(bandRaw\)/.test(sceneSrc) && /tilePeriodW/.test(sceneSrc) && /tilePeriodH/.test(sceneSrc), 'scene.js używa okresu płytek z katalogu');
  assert.ok(/sp\.pattern === 'marble'/.test(sceneSrc) && /sp\.pattern === 'terrazzo'/.test(sceneSrc), 'scene.js rysuje wzory marmur/lastryko');
  const propsSrc = fs.readFileSync(new URL('public/js/props.js', ROOT), 'utf8');
  assert.ok(/p-faucet-type/.test(propsSrc) && /p-faucet-color/.test(propsSrc), 'props.js: wybór typu/koloru baterii');
  assert.ok(/faucetTypesForMount/.test(propsSrc), 'props.js: typy filtrowane wg montażu (stojące/ścienne)');
  // wyszukiwanie dekoracji (S125)
  assert.ok(filterDecorations('kran').some((d) => d.id === 'bateria'), 'szukanie „kran” → bateria');
  assert.ok(filterDecorations('scienna').some((d) => d.id === 'bateria-scienna'), 'szukanie „scienna” → bateria-scienna');
  assert.ok(filterDecorations('deszczownica').some((d) => d.id === 'bateria-scienna'), 'szukanie „deszczownica” → bateria-scienna');
  assert.ok(filterDecorations('faucet').some((d) => d.id === 'bateria'), 'szukanie „faucet” → bateria');
  // ikony i SW
  for (const id of ['bateria', 'bateria-scienna']) {
    assert.ok(fs.existsSync(new URL('public/icons/' + id + '.png', ROOT)), 'ikona: ' + id);
  }
  const iconsSrc = fs.readFileSync(new URL('scripts/render-icons.mjs', ROOT), 'utf8');
  assert.ok(iconsSrc.includes("'bateria-scienna'"), 'render-icons: bateria-scienna');
  // i18n: parzystość + klucze kafelków/baterii
  const p = checkI18nParity();
  assert.equal(p.ok, true);
  for (const f of catalog.TILE_FORMATS) assert.ok(tIn(f.labelKey, 'pl') !== f.labelKey, 'i18n formatu: ' + f.id);
  for (const k of ['tile.style.white', 'room.tileStyle', 'room.tileFormat', 'room.tileOrient', 'room.tileGrout', 'p.faucetType', 'p.faucetColor', 'dec.bateriaScienna', 'faucet.type.high-arc', 'faucet.color.brass']) {
    assert.ok(tIn(k, 'pl') !== k && tIn(k, 'en') !== k, 'i18n: ' + k);
    assert.notEqual(tIn(k, 'pl'), tIn(k, 'en'), 'i18n PL/EN różne: ' + k);
  }
  const sw = fs.readFileSync(new URL('public/sw.js', ROOT), 'utf8');
  assert.ok(sw.includes('element-catalog.js'), 'sw.js zawiera element-catalog.js (gen-sw)');
  assert.ok(sw.includes('icons/bateria-scienna.png'), 'sw.js zawiera ikonę bateria-scienna');
});
