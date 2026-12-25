// S239: płytki metro / wielkoformat / kamień, lamele w kuchni (pas ściany), promień blatu wyspy, słup w pomieszczeniu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import * as catalog from '../../public/js/element-catalog.js';
import * as decorations from '../../public/js/decorations.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { polyPanelGeometry } from '../../public/js/scene-geometry.js';
import { buildPlanPrimitives } from '../../public/js/plan-render.js';
import { decorFurnitureClashes, isDecorationElement } from '../../public/js/drc.js';

const BASE = (id, w, type) => ({ id, type: type || 'base-door', width: w || 600, height: 720, depth: 560 });

function setup(W, D) {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  store.setRoom({ width: W || 4000, height: 2500, depth: D || 4000 });
}
const topGroups = () => (store.state.groups || []).filter((g) => g && g.kitchenPart === 'countertop');
const topElOf = (grp) => (store.state.elements || []).find((e) => e.groupId === grp.id && e.isCountertop);

test('S239a: nowe formaty płytek (metro 1/2 i 1/3, 60×120, 120×120) i kamień (trawertyn/piaskowiec)', () => {
  i18n.setLang('pl');
  const fmt = Object.fromEntries(catalog.TILE_FORMATS.map((f) => [f.id, f]));
  assert.ok(fmt.metro, 'format metro');
  assert.equal(fmt.metro.tileW, 300); assert.equal(fmt.metro.tileH, 75);
  assert.equal(fmt.metro.bond, 'half');
  assert.equal(fmt['60x120'].tileW, 600); assert.equal(fmt['60x120'].tileH, 1200);
  assert.equal(fmt['120x120'].tileW, 1200); assert.equal(fmt['120x120'].tileH, 1200);
  // style kamienne — ciepłe, matowe tło
  const trav = catalog.tileStyleById('travertine');
  const sand = catalog.tileStyleById('sandstone');
  assert.equal(trav.pattern, 'stone'); assert.equal(sand.pattern, 'stone');
  assert.ok(/^#[0-9a-f]{6}$/i.test(sand.color), 'kolor piaskowca');
  // metro 1/2: rzędy przesunięte o pół cegły (150 mm), okres 600×150
  const spHalf = catalog.tileSpecFor({ format: 'metro', style: 'white', orient: 'h' });
  assert.equal(spHalf.tileW, 300); assert.equal(spHalf.tileH, 75);
  assert.equal(spHalf.bond, 'half');
  assert.equal(spHalf.periodW, 600); assert.equal(spHalf.periodH, 150);
  const gHalf = catalog.tileGridFor(spHalf);
  const row0 = gHalf.filter((t) => t.row === 0).map((t) => t.x).sort((a, b) => a - b);
  const row1 = gHalf.filter((t) => t.row === 1).map((t) => t.x).sort((a, b) => a - b);
  assert.deepEqual(row0, [0, 300], 'rząd 0 bez przesunięcia');
  assert.ok(row1.includes(150), 'rząd 1 przesunięty o 150 mm');
  assert.ok(!row1.includes(0), 'rząd 1 nie ma cegły od 0');
  // metro 1/3: trzy rzędy, przesunięcia 0 / 100 / 200 mm
  const spThird = catalog.tileSpecFor({ format: 'metro', bond: 'third' });
  assert.equal(spThird.bond, 'third'); assert.equal(spThird.rows, 3); assert.equal(spThird.periodH, 225);
  const gThird = catalog.tileGridFor(spThird);
  assert.ok(gThird.filter((t) => t.row === 1).some((t) => Math.abs(t.x - 100) < 0.01), '1/3: rząd 1 +100');
  assert.ok(gThird.filter((t) => t.row === 2).some((t) => Math.abs(t.x - 200) < 0.01), '1/3: rząd 2 +200');
  // stare formaty bez wiązania — układ prosty (stack), bez zmiany wyglądu
  const spOld = catalog.tileSpecFor({ format: '30x60', orient: 'h' });
  assert.equal(spOld.bond, 'stack');
  assert.equal(spOld.tileW, 600); assert.equal(spOld.tileH, 300);
  // wielkoformat
  const sp60 = catalog.tileSpecFor({ format: '60x120', orient: 'h' });
  assert.equal(sp60.tileW, 1200); assert.equal(sp60.tileH, 600); assert.equal(sp60.periodW, 1200);
  const sp120 = catalog.tileSpecFor({ format: '120x120', orient: 'h' });
  assert.equal(sp120.tileW, 1200); assert.equal(sp120.tileH, 1200);
  // kamień: bandType stone wymusza trawertyn + wielkoformat o wzorze stone
  const spStone = catalog.tileSpecFor({ bandType: 'stone', format: '10x10', style: 'white' });
  assert.equal(spStone.bandType, 'stone');
  assert.equal(spStone.pattern, 'stone'); assert.equal(spStone.style, 'travertine');
  assert.equal(spStone.format, '60x120'); assert.equal(spStone.tileW, 1200); assert.equal(spStone.tileH, 600);
  const spSand = catalog.tileSpecFor({ bandType: 'stone', style: 'sandstone', format: '120x120' });
  assert.equal(spSand.style, 'sandstone'); assert.equal(spSand.tileW, 1200); assert.equal(spSand.tileH, 1200);
  // applyBandForm zachowuje bandType/bond
  const b = catalog.applyBandForm({ style: 'white' }, { enabled: true, height: 600, bottom: 860, walls: ['back'], bandType: 'stone', bond: 'third' });
  assert.equal(catalog.normalizeTileBand(b).bandType, 'stone');
  assert.equal(catalog.normalizeTileBand(b).bond, 'third');
  // i18n PL/EN
  assert.match(i18n.t('tile.format.metro'), /7,5/);
  assert.equal(i18n.t('tile.style.travertine'), 'Trawertyn');
  assert.equal(i18n.t('room.bandType.lamel'), 'Lamele (panel ścienny)');
  i18n.setLang('en');
  assert.equal(i18n.t('tile.style.sandstone'), 'Sandstone');
  assert.match(i18n.t('tile.format.60x120'), /large format/);
  assert.equal(i18n.t('room.bandType.stone'), 'Stone (travertine / sandstone)');
  i18n.setLang('pl');
});

test('S239b: lamele jako wykończenie pasa (bandType lamel) — spec listew + 2D (Rzut)', () => {
  const spL = catalog.tileSpecFor({ bandType: 'lamel', color: '#c8a97e' });
  assert.equal(spL.bandType, 'lamel'); assert.equal(spL.pattern, 'lamel');
  assert.equal(spL.slatW, 30); assert.equal(spL.pitch, 45); assert.equal(spL.slatDepth, 18);
  const slats = catalog.lamelSlatsFor(0, 450, spL);
  assert.equal(slats.length, 10, '10 listew na 450 mm');
  assert.equal(slats[1].cx - slats[0].cx, 45, 'skok listew 45 mm');
  assert.ok(slats.every((s) => s.x1 - s.x0 === 30), 'szerokość listwy 30 mm');
  // 2D: pas na ścianie back w rzucie — prostokąt + linie listew
  setup(4000, 3000);
  store.setWallBand({ enabled: true, height: 1460, bottom: 860, color: '#c8a97e', bandType: 'lamel', walls: ['back'] });
  const prims = buildPlanPrimitives({ dims: false });
  const band = prims.filter((p) => p.g === 'plan-band');
  const rects = band.filter((p) => p.t === 'rect');
  assert.equal(rects.length, 1, 'jeden pas w rzucie (ściana back)');
  assert.equal(rects[0].y, -1500, 'pas przy ścianie back');
  assert.equal(rects[0].ga['data-band-type'], 'lamel');
  const lines = band.filter((p) => p.t === 'line');
  assert.ok(lines.length >= 80, 'listwy lamelowe na rzucie (' + lines.length + ')');
  assert.ok(lines.every((l) => l.w === 18), 'grubość linii listwy');
  // 3D: scene.js rysuje listwy lamelowe (lamelSlatsFor) + ciemne tło pasa
  const sceneSrc = fs.readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
  assert.ok(sceneSrc.includes('lamelSlatsFor'), 'scene.js: listwy lamelowe w 3D');
  assert.ok(sceneSrc.includes("bandSpec.bandType === 'lamel'"), 'scene.js: rozpoznanie lamel');
  assert.ok(sceneSrc.includes('band-lamel'), 'scene.js: grupa lameli');
});

test('S239c: płytki 2D w Rzucie — wzór pasa (metro z przesunięciem, kamień, wielkoformat)', () => {
  setup(4000, 3000);
  store.setWallBand({ enabled: true, height: 1460, bottom: 860, color: '#f1f2ef', bandType: 'tiles', format: 'metro', style: 'white', orient: 'h', bond: 'half', grout: 'dark', walls: ['back'] });
  const mp = buildPlanPrimitives({ dims: false }).filter((p) => p.g === 'plan-band');
  const mrect = mp.find((p) => p.t === 'rect');
  assert.ok(mrect, 'pas płytek w rzucie');
  assert.equal(mrect.ga['data-band-type'], 'tiles');
  const mLines = mp.filter((p) => p.t === 'line');
  assert.ok(mLines.length >= 20, 'fugi + przesunięcia cegły (' + mLines.length + ')');
  assert.ok(mLines.some((l) => l.w === 2), 'krótkie znaczniki wiązania 1/2');
  // kamień — rzadsze fugi (wielkoformat), wzór stone
  store.setWallBand({ enabled: true, height: 1460, bottom: 860, color: '#d2c4ab', bandType: 'stone', format: '60x120', style: 'travertine', orient: 'h', walls: ['back'] });
  const sp = buildPlanPrimitives({ dims: false }).filter((p) => p.g === 'plan-band');
  assert.equal(sp.find((p) => p.t === 'rect').ga['data-pattern'], 'stone');
  const sLines = sp.filter((p) => p.t === 'line');
  assert.ok(sLines.length >= 2 && sLines.length < mLines.length, 'kamień ma mniej fug niż metro');
  // granice zakresu pasa (spans) — pas tylko na środku ściany
  store.setWallBand({ enabled: true, height: 1460, bottom: 860, color: '#d2c4ab', bandType: 'stone', style: 'travertine', format: '60x120', walls: ['back'], spans: { back: [-900, 900] } });
  const sp2 = buildPlanPrimitives({ dims: false }).filter((p) => p.g === 'plan-band');
  const r2 = sp2.find((p) => p.t === 'rect');
  assert.equal(r2.x, -900); assert.equal(r2.w, 1800);
  // 3D: tekstura używa siatki płytek (wiązanie) i wzoru kamienia
  const sceneSrc = fs.readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
  assert.ok(sceneSrc.includes('tileGridFor(sp)'), 'scene.js: siatka płytek w 3D');
  assert.ok(sceneSrc.includes("sp.pattern === 'stone'"), 'scene.js: tekstura kamienia');
  assert.ok(sceneSrc.includes("sp.stone === 'sandstone'"), 'scene.js: piaskowiec w teksturze');
});

test('S239d: promień narożników blatu wyspy — parametr, 3D (ExtrudeGeometry), 2D, BOM', () => {
  setup(4000, 4000);
  assert.equal(kitchen.normalizeIslandCornerRadius(999), 200, 'maks. 200 mm');
  assert.equal(kitchen.normalizeIslandCornerRadius(-5), 0);
  assert.equal(kitchen.normalizeIslandCornerRadius(154), 150);
  const run = kitchen.addIslandRun({ length: 1800, depth: 600, overhang: 0, cornerRadius: 200, x: 0, z: 0 });
  assert.equal(run.cornerRadius, 200);
  run.items.push(BASE('i1', 600), BASE('i2', 600), BASE('i3', 600));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const grp = topGroups()[0];
  assert.equal(grp.kitchenTopCornerRadius, 200, 'grupa carry cornerRadius');
  assert.equal(grp.assembly.params.cornerRadius, 200, 'parametry blatu');
  const top = topElOf(grp);
  assert.equal(top.cornerRadius, 200);
  assert.equal(top.rounded, true);
  assert.ok(Array.isArray(top.poly) && top.poly.length > 20, 'obrys z łukami narożników');
  assert.equal(top.width, 1800); assert.equal(top.height, 600);
  // brak wierzchołka w ostrym narożniku prostokąta
  const w = 1800, d = 600, r = 200;
  const atSharpCorner = top.poly.some((pt) => Math.abs(Math.abs(pt[0]) - w / 2) < 0.5 && Math.abs(Math.abs(pt[1]) - d / 2) < 0.5);
  assert.ok(!atSharpCorner, 'ostre narożniki zaokrąglone');
  // 3D: geometria z poly — bbox i łuki w narożnikach
  const geom = polyPanelGeometry(top);
  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  assert.ok(Math.abs((bb.max.x - bb.min.x) - w) < 1.5, 'szerokość 1800');
  assert.ok(Math.abs((bb.max.y - bb.min.y) - d) < 1.5, 'głębokość 600');
  assert.ok(Math.abs((bb.max.z - bb.min.z) - top.thickness) < 1.5, 'grubość blatu');
  const pos = geom.attributes.position;
  let arcVerts = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const sx = Math.sign(x) || 1, sy = Math.sign(y) || 1;
    const cx = sx * (w / 2 - r), cy = sy * (d / 2 - r);
    if (Math.abs(x) > w / 2 - r + 0.5 && Math.abs(y) > d / 2 - r + 0.5) {
      const dist = Math.hypot(x - cx, y - cy);
      assert.ok(dist <= r + 0.8, 'punkt w narożniku mieści się w łuku R=' + r + ' (d=' + dist.toFixed(1) + ')');
      if (Math.abs(dist - r) < 0.8) arcVerts++;
    }
  }
  assert.ok(arcVerts > 0, 'łuki narożników obecne w geometrii 3D');
  // 2D: podgląd kuchni — ścieżka z zaokrągleniem
  const ov = kitchen.buildRunsOverviewSVG(kitchen.getKitchenRuns(), run.id);
  assert.match(ov, /data-corner-radius="200"/);
  assert.match(ov, /<path class="kt-ov-top"/);
  // promień 0 → zwykły prostokąt/polygon
  setup(4000, 4000);
  const r0 = kitchen.addIslandRun({ length: 1500, depth: 600, overhang: 0, cornerRadius: 0, x: 0, z: 0 });
  r0.items.push(BASE('j1', 600), BASE('j2', 900));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const t0 = topElOf(topGroups()[0]);
  assert.equal(t0.cornerRadius, undefined);
  assert.equal(t0.poly, undefined);
  const ov0 = kitchen.buildRunsOverviewSVG(kitchen.getKitchenRuns(), r0.id);
  assert.match(ov0, /data-corner-radius="0"/);
  assert.match(ov0, /<polygon class="kt-ov-top"/);
});

test('S239e: słup w pomieszczeniu — 3D, Rzut, kolizje (DRC, przejścia wyspy, kuchnia)', () => {
  const dec = decorations.decorationById('slup');
  assert.ok(dec && dec.proc === 'column', 'dekoracja slup (proc column)');
  assert.equal(i18n.t('dec.slup'), 'Słup konstrukcyjny');
  // 3D: obudowa od podłogi do sufitu
  const g = new THREE.Group();
  applianceGroup({ appliance: 'column', width: 300, height: 2500, depth: 300, color: '#e9e3d6' }, g);
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g);
  assert.ok(Math.abs(bb.min.y) < 1.5, 'podstawa na podłodze');
  assert.ok(Math.abs(bb.max.y - 2500) < 2, 'góra przy suficie');
  assert.ok(Math.abs((bb.max.x - bb.min.x) - 300) < 12, 'szerokość ~300 (z cokołem)');
  assert.ok(g.children.length >= 6, 'korpus + cokół + gzyms + naroża');
  // element słupa w projekcie
  setup(4000, 4000);
  const colEl = { id: 'col1', type: 'appliance', appliance: 'column', name: 'Słup konstrukcyjny', width: 300, height: 2500, depth: 300, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  store.state.elements.push(colEl);
  // Rzut 2D: symbol słupa (inne wypełnienie + krzyżyk)
  const prims = buildPlanPrimitives({ dims: false });
  const colPrims = prims.filter((p) => p.g === 'plan-column');
  assert.ok(colPrims.some((p) => p.t === 'rect' && p.ga && p.ga['data-column'] === '1'), 'słup na rzucie 2D');
  assert.ok(colPrims.filter((p) => p.t === 'line').length >= 2, 'przekątne słupa');
  // DRC: słup traktowany jak dekoracja-przeszkoda → kolizja z szafką w tym miejscu
  assert.equal(isDecorationElement(colEl), true);
  const panelEl = { id: 'p1', type: 'panel', name: 'Szafka', groupId: 'g1' };
  const clashes = decorFurnitureClashes(
    [{ el: colEl, b: { min: { x: -150, y: 0, z: -150 }, max: { x: 150, y: 2500, z: 150 } } }],
    [{ el: panelEl, b: { min: { x: 100, y: 0, z: 100 }, max: { x: 700, y: 720, z: 660 } } }]
  );
  assert.equal(clashes.length, 1, 'DRC: słup × szafka = kolizja');
  assert.equal(clashes[0].decor.id, 'col1');
  // kuchnia: wyspa musi omijać słup (przejście min. 900 mm)
  setup(4000, 4000);
  const run = kitchen.addIslandRun({ length: 1800, depth: 600, overhang: 0, x: 0, z: 0 });
  run.items.push(BASE('i1', 600), BASE('i2', 600), BASE('i3', 600));
  store.state.elements.push({ id: 'col2', type: 'appliance', appliance: 'column', width: 300, height: 2500, depth: 300, transform: { x: 1100, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
  const lay = kitchen.computeLayout(run);
  const cl = kitchen.islandClearance(run, null, lay);
  assert.equal(cl.ok, false, 'słup blisko wyspy → ostrzeżenie o przejściu');
  assert.ok(cl.issues.some((x) => x.type === 'column' && x.ref === 'col2'), 'issue typu column');
  assert.ok(cl.minAisle < 100, 'odstęp słup–wyspa ~50 mm (' + cl.minAisle + ')');
  // UI: przycisk w Pomieszczeniu → Ściany + selektor rozmiaru + i18n
  const html = fs.readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="btn-room-column"'), 'przycisk Dodaj słup');
  assert.ok(html.includes('id="room-column-size"'), 'wybór rozmiaru słupa');
  assert.ok(html.includes('id="band-type"'), 'wybór wykończenia pasa');
  assert.ok(html.includes('id="tile-bond"'), 'wybór wiązania metro');
  assert.ok(html.includes('value="metro"') && html.includes('value="60x120"') && html.includes('value="120x120"'), 'formaty w UI');
  assert.ok(html.includes('value="travertine"') && html.includes('value="sandstone"'), 'style kamienia w UI');
  const appSrc = fs.readFileSync(new URL('../../public/app.js', import.meta.url), 'utf8');
  assert.ok(appSrc.includes("placeDecoration('slup'"), 'app.js dodaje słup');
  assert.ok(appSrc.includes('btn-room-column'), 'app.js obsługuje przycisk słupa');
});

test('S239f: pas płytek — height to GÓRNA krawędź (860..1450 rysuje pas), etykieta UI zgodna', () => {
  i18n.setLang('pl');
  // dane bez migracji: height = górna krawędź; bottom 860 + górna 1450 → pas 860..1450 (590 mm)
  const rg = catalog.bandRangeFor({ enabled: true, height: 1450, bottom: 860 }, 2500);
  assert.deepEqual(rg, { top: 1450, bottom: 860 });
  assert.equal(rg.top - rg.bottom, 590, 'pas ma 590 mm, nie 0');
  assert.equal(catalog.bandRangeFor({ enabled: true, height: 650, bottom: 860 }, 2500), null, 'górna poniżej dolnej → brak pasa (goły mur)');
  assert.deepEqual(catalog.bandRangeFor({ enabled: true, height: 1200, bottom: 0 }, 2500), { top: 1200, bottom: 0 });
  assert.deepEqual(catalog.bandRangeFor({ enabled: true, height: 9999, bottom: 0 }, 2500), { top: 2500, bottom: 0 }, 'przycięcie do wysokości pokoju');
  assert.equal(catalog.bandRangeFor({ enabled: false, height: 1450, bottom: 860 }, 2500), null);
  // styl pomieszczeń przykładowych (height 1450) — nadal górna krawędź 1450, bez migracji danych
  assert.equal(catalog.bandRangeFor({ enabled: true, height: 1450 }, 2600).top, 1450);
  // etykieta UI zgodna z semantyką + hint z przykładem
  assert.equal(i18n.t('room.bandHeight'), 'Górna krawędź pasa');
  assert.match(i18n.t('room.bandHeightHint'), /1460/);
  assert.equal(i18n.t('room.bandBottomHint'), '0 = od podłogi; np. 860 = nad blatem (płytki tylko na ścianie kuchni).');
  i18n.setLang('en');
  assert.equal(i18n.t('room.bandHeight'), 'Band top edge');
  assert.match(i18n.t('room.bandHeightHint'), /1460/);
  i18n.setLang('pl');
  const html = fs.readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="band-height"'), 'pole górnej krawędzi pasa');
  assert.ok(html.includes('data-i18n="room.bandHeightHint"'), 'podpowiedź przy polu');
  assert.ok(!html.includes('>Wysokość pasa<'), 'stara myląca etykieta usunięta');
  const sceneSrc = fs.readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
  assert.ok(sceneSrc.includes('bandRangeFor(bandRaw, hh)'), 'scene używa wspólnego helpera zakresu pasa');
});
