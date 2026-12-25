import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as floor from '../../public/js/floor-library.js';
import * as i18n from '../../public/js/i18n.js';
import * as store from '../../public/js/store.js';
import './helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

function makeRecorderCtx() {
  const ops = [];
  const gradient = { addColorStop: (off, color) => ops.push(['stop', off, color]) };
  const ctx = {
    ops,
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', globalAlpha: 1,
    save() { ops.push(['save']); },
    restore() { ops.push(['restore']); },
    beginPath() { ops.push(['begin']); },
    closePath() { ops.push(['close']); },
    clip() { ops.push(['clip']); },
    translate(x, y) { ops.push(['translate', x, y]); },
    rotate(a) { ops.push(['rotate', a]); },
    rect(x, y, w, h) { ops.push(['rect', x, y, w, h]); },
    fillRect(x, y, w, h) { ops.push(['fillRect', typeof this.fillStyle === 'string' ? this.fillStyle : 'grad', x, y, w, h]); },
    moveTo(x, y) { ops.push(['moveTo', x, y]); },
    lineTo(x, y) { ops.push(['lineTo', x, y]); },
    bezierCurveTo(...a) { ops.push(['bezier', ...a]); },
    ellipse(...a) { ops.push(['ellipse', ...a]); },
    stroke() { ops.push(['stroke', this.strokeStyle, this.lineWidth]); },
    fill() { ops.push(['fill', typeof this.fillStyle === 'string' ? this.fillStyle : 'grad']); },
    createLinearGradient(...a) { ops.push(['linGrad', ...a]); return gradient; },
    createRadialGradient(...a) { ops.push(['radGrad', ...a]); return gradient; }
  };
  return ctx;
}

test('S197: biblioteka podłóg — presety, grupy, nazwy PL/EN i komplet pól', () => {
  assert.ok(floor.PRESETS.length >= 16, 'co najmniej 16 presetów');
  const ids = new Set();
  for (const p of floor.PRESETS) {
    assert.ok(p.id && !ids.has(p.id), 'unikalne id: ' + p.id);
    ids.add(p.id);
    assert.ok(['planks', 'tiles', 'other'].includes(p.group), p.id + ': grupa');
    assert.ok(p.name && p.name.pl && p.name.en, p.id + ': nazwa PL i EN');
    assert.match(p.base, /^#[0-9a-f]{6}$/i, p.id + ': kolor hex');
    assert.ok(p.tileMm >= 600 && p.size >= 512, p.id + ': rozmiar kafla i canvas');
    assert.ok(p.roughness > 0 && p.roughness <= 1, p.id + ': roughness');
  }
  const planks = floor.presetsInGroup('planks');
  const tiles = floor.presetsInGroup('tiles');
  const other = floor.presetsInGroup('other');
  assert.ok(planks.length >= 8, 'panele: min. 8');
  assert.ok(tiles.length >= 7, 'płytki: min. 7');
  assert.ok(other.length >= 2, 'inne: min. 2');
  for (const p of planks) {
    assert.ok(p.plankW && p.plankL && p.plankL > p.plankW, p.id + ': wymiary deski');
    assert.ok(p.toneVar > 0 && p.grain > 0, p.id + ': wariacje i usłojenie');
  }
  for (const p of tiles) {
    assert.ok(p.tileW && p.tileH, p.id + ': format płytki');
    assert.ok(p.groutColor && p.groutMm > 0, p.id + ': fuga');
  }
  assert.ok(other.some((p) => p.kind === 'microcement'), 'mikrocement w Innych');
  const hb = other.find((p) => p.kind === 'herringbone');
  assert.ok(hb, 'jodełka w Innych');
  assert.ok(hb.rotation > 0, 'jodełka obrócona (45°)');
  // konkretne nazwy z zadania
  const names = floor.PRESETS.map((p) => p.name.pl).join(' | ');
  for (const want of ['Dąb Sonoma', 'Dąb naturalny', 'Dąb bielony', 'Jesion', 'Orzech', 'Dąb szary', 'Wenge', 'Dąb rustykalny', 'Beton', 'Grafit', 'Terakota', 'Karo', 'Wielkoformat', 'Mikrocement', 'Jodełka']) {
    assert.ok(names.includes(want), 'jest preset: ' + want);
  }
  assert.equal(floor.presetName(floor.getPreset('oak-sonoma'), 'pl'), 'Dąb Sonoma');
  assert.equal(floor.presetName(floor.getPreset('oak-sonoma'), 'en'), 'Sonoma Oak');
});

test('S197: stare projekty (floorColor+floorType) trafiają do najbliższego presetu, własny kolor działa', () => {
  assert.equal(floor.nearestPreset('tiles', '#eceae4').id, 'tile-white');
  assert.equal(floor.nearestPreset('tiles', '#4b4e52').id, 'tile-graphite');
  assert.equal(floor.nearestPreset('microcement', '#a9a7a2').id, 'microcement');
  assert.equal(floor.nearestPreset('planks', '#7d5940').id, 'walnut');
  const legacy = floor.resolvePreset({ preset: '', type: 'planks', color: '#b07a45' });
  assert.equal(legacy.group, 'planks', 'stary kolor desek -> preset paneli');
  assert.ok(legacy.id !== 'custom', 'brak presetu => dopasowany preset');
  assert.equal(floor.resolvePreset({ preset: 'oak-grey', type: 'planks', color: '#000000' }).id, 'oak-grey');
  const custom = floor.resolvePreset({ preset: 'custom', type: 'tiles', color: '#123456' });
  assert.equal(custom.id, 'custom');
  assert.equal(custom.kind, 'tiles', 'własny kolor płytek zachowuje wzór płytek');
  assert.equal(custom.base, '#123456');
  const customPlanks = floor.resolvePreset({ preset: 'custom', type: 'planks', color: '#abcdef' });
  assert.equal(customPlanks.kind, 'planks');
  assert.equal(customPlanks.base, '#abcdef');
  // powtórzenia tekstury zależą od wymiaru pokoju
  const tm = floor.getPreset('oak-sonoma').tileMm;
  const rep = floor.floorRepeat(floor.getPreset('oak-sonoma'), 3000, 4000);
  assert.ok(Math.abs(rep.x - 3000 / tm) < 1e-9 && Math.abs(rep.y - 4000 / tm) < 1e-9);
  const small = floor.floorRepeat(floor.getPreset('tile-white'), 100, 100);
  assert.ok(small.x >= 0.2 && small.y >= 0.2, 'minimalne powtórzenie');
});


test('S197: skala desek — realne wymiary 190-220 x ~1150-1400 mm i repeat zależny od pokoju', () => {
  for (const p of floor.presetsInGroup('planks')) {
    const m = floor.plankMetrics(p);
    assert.ok(m, p.id + ': metryki');
    assert.ok(m.rowWidthMm >= 190 && m.rowWidthMm <= 220, p.id + ': szerokość deski ' + m.rowWidthMm.toFixed(1) + ' mm');
    assert.ok(m.minLenMm >= 1100 && m.maxLenMm <= 1400, p.id + ': długość deski ' + m.minLenMm.toFixed(0) + '-' + m.maxLenMm.toFixed(0) + ' mm');
    assert.ok(m.maxLenMm < 1500 && m.minLenMm > 900, p.id + ': brak 2-3 m desek');
  }
  assert.equal(floor.plankMetrics(floor.getPreset('oak-sonoma')).rowWidthMm, 2520 / 13, '13 rzędów * 193.8 mm');
  // ta sama tekstura (2520 mm) powtarzana wg wymiarów pokoju — nie rozciągnięta na cały pokój
  const p = floor.getPreset('oak-sonoma');
  const small = floor.floorRepeat(p, 3000, 4000);
  const big = floor.floorRepeat(p, 7800, 5800);
  assert.ok(Math.abs(small.x - 3000 / 2520) < 1e-9 && Math.abs(big.x - 7800 / 2520) < 1e-9, 'repeat rośnie z pokojem');
  assert.ok(big.x > small.x && big.y !== small.y, 'skala zależy od wymiarów pokoju');
  assert.equal(floor.plankMetrics(floor.getPreset('tile-white')), null, 'płytki nie mają metryk desek');
});

test('S197: tekstury rysują się proceduralnie (deski, płytki, mikrocement, jodełka) — kolor i roughness', () => {
  for (const id of ['oak-sonoma', 'oak-rustic', 'tile-concrete', 'tile-check', 'microcement', 'herringbone']) {
    const p = floor.getPreset(id);
    for (const kind of ['color', 'roughness']) {
      const ctx = makeRecorderCtx();
      floor.drawFloor(ctx, 256, p, kind);
      const fills = ctx.ops.filter((o) => o[0] === 'fillRect').length;
      const strokes = ctx.ops.filter((o) => o[0] === 'stroke').length;
      const minFills = (kind === 'roughness' && p.kind === 'tiles') ? 10 : 40;
      assert.ok(fills > minFills, id + ' / ' + kind + ': rysuje wypełnienia (' + fills + ')');
      if (p.kind === 'planks' || p.kind === 'herringbone') {
        assert.ok(strokes > 20, id + ' / ' + kind + ': rysuje usłojenie (' + strokes + ')');
      }
      if (p.kind === 'planks' || p.kind === 'herringbone' || (p.kind === 'tiles' && kind === 'color')) assert.ok(ctx.ops.some((o) => o[0] === 'clip'), id + ' / ' + kind + ': przycina deski/płytki');
    }
  }
  // ta sama tekstura jest deterministyczna (brak migotania po przebudowie pokoju)
  const a = makeRecorderCtx(); const b = makeRecorderCtx();
  floor.drawFloor(a, 192, floor.getPreset('oak-sonoma'), 'color');
  floor.drawFloor(b, 192, floor.getPreset('oak-sonoma'), 'color');
  assert.deepEqual(a.ops, b.ops, 'deterministyczna tekstura');
  // różne presety dają różne tekstury
  const c = makeRecorderCtx();
  floor.drawFloor(c, 192, floor.getPreset('oak-sonoma'), 'color');
  const d = makeRecorderCtx();
  floor.drawFloor(d, 192, floor.getPreset('oak-grey'), 'color');
  assert.notDeepEqual(c.ops, d.ops, 'różne presety = różne tekstury');
});

test('S197: buildFloorCanvas tworzy canvas o zadanym rozmiarze i cache’uje wynik', () => {
  const p = floor.getPreset('tile-terracotta');
  const cv = floor.buildFloorCanvas(p, { size: 256 });
  assert.ok(cv, 'canvas zbudowany');
  assert.equal(cv.width, 256);
  assert.equal(cv.height, 256);
  const cv2 = floor.buildFloorCanvas(p, { size: 256 });
  assert.equal(cv2, cv, 'drugi raz z cache');
  const rough = floor.buildFloorCanvas(p, { size: 128, kind: 'roughness' });
  assert.ok(rough && rough.width === 128);
  assert.equal(floor.buildFloorCanvas({ ...p, base: '#112233' }, { size: 64 }).width, 64, 'inny kolor = nowy canvas');
  const sw = floor.swatchCanvas(floor.getPreset('herringbone'), 168);
  assert.ok(sw && sw.width === 168, 'miniaturka swatcha');
});

test('S197: UI — siatka swatchy, własny kolor, i18n PL/EN, 44px na telefonie', async () => {
  const HTML = await readFile(path.join(ROOT, 'public/index.html'), 'utf8');
  const APP = await readFile(path.join(ROOT, 'public/app.js'), 'utf8');
  const CSS = await readFile(path.join(ROOT, 'public/style.css'), 'utf8');
  const SCENE = await readFile(path.join(ROOT, 'public/js/scene.js'), 'utf8');
  const look = HTML.slice(HTML.indexOf('id="sec-room-look"'), HTML.indexOf('id="sec-sun"'));
  for (const id of ['floor-lib', 'floor-custom', 'floor-color', 'floor-type', 'floor-current-name']) {
    assert.ok(look.includes('id="' + id + '"'), 'jest #' + id + ' w Wyglądzie');
  }
  assert.ok(APP.includes('floorLib') && APP.includes('data-floor-preset') && APP.includes('buildFloorSwatches'), 'app.js buduje swatche');
  assert.ok(APP.includes("store.setFloorPreset(id)"), 'klik swatcha ustawia preset');
  assert.ok(APP.includes('setFloorCustomColor'), 'color picker = własny kolor');
  assert.ok(CSS.includes('.floor-swatch') && CSS.includes('min-height: 44px'), 'swatche mają 44px na telefonie');
  assert.ok(SCENE.includes("floorLib.resolvePreset") && SCENE.includes('roughnessMap'), 'scene.js używa biblioteki i mapy roughness');
  // i18n: klucze w PL i EN, parytet
  assert.equal(i18n.checkI18nParity().ok, true, 'i18n parity');
  i18n.setLang('pl');
  assert.equal(i18n.t('floor.group.planks'), 'Panele / laminat');
  assert.equal(i18n.t('floor.custom'), 'Własny kolor');
  i18n.setLang('en');
  assert.equal(i18n.t('floor.group.tiles'), 'Tiles');
  assert.equal(i18n.t('floor.custom'), 'Custom color');
  i18n.setLang('pl');
  // store: preset zapisuje się w projekcie i wraca po wczytaniu
  store.setState(store.emptyState('S197'));
  assert.equal(typeof store.setFloorPreset, 'function');
  assert.equal(typeof store.setFloorCustomColor, 'function');
  store.setFloorPreset('oak-grey');
  assert.equal(store.floorPreset, 'oak-grey');
  assert.equal(store.floorType, 'planks');
  const proj = store.serializeProject();
  assert.equal(proj.floorPreset, 'oak-grey');
  store.setFloorPreset('custom');
  store.setFloorCustomColor('#336699');
  store.setFloorCustomType('tiles');
  assert.equal(store.floorPreset, 'custom');
  assert.equal(store.floorType, 'tiles');
  const proj2 = store.serializeProject();
  store.applyProjectData(proj);
  assert.equal(store.floorPreset, 'oak-grey');
  store.applyProjectData(proj2);
  assert.equal(store.floorPreset, 'custom');
  assert.equal(store.floorColor, '#336699');
  assert.equal(store.floorType, 'tiles');
  // stary projekt bez floorPreset => floorPreset czyszczony (mapowanie po kolorze/typie)
  store.applyProjectData({ floorColor: '#ecebe4', floorType: 'tiles', room: { width: 3000, height: 2500, depth: 4000 } });
  assert.equal(store.floorPreset, '');
  assert.equal(floor.resolvePreset({ preset: store.floorPreset, type: store.floorType, color: store.floorColor }).id, 'tile-white');
});
