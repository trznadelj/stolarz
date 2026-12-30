// S608: elewacje z dowolnych scian — 4 sciany pokoju + sciany ukosne (planWalls / pomieszczenia wielokatne), rzut prostopadly mebli i otworow, wymiary, wybor sciany.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as elevations from '../../public/js/plan-elevations.js';
import fs from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const approx = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 1 : tol);

test('S608: pokoj 4 sciany — elewacje bez zmian + obrysy frontow/uchwytow/oklein i wymiar zabudowy', () => {
  resetStore(store);
  store.setRoom({ width: 4000, height: 2500, depth: 3000 });
  store.addOpening('window', 'back', 0.5, 1200);
  store.state.groups = [{ id: 'g1', name: 'Szafka wiszaca' }];
  store.state.elements = [
    { id: 'd1', type: 'drawer', groupId: 'g1', name: 'Szuflada', width: 600, height: 720, depth: 520, frontThickness: 18, handleModel: 'blum-legrabox', transform: { x: 0, y: 360, z: -1210, rx: 0, ry: 0, rz: 0 } },
    { id: 'dr1', type: 'door', groupId: 'g1', name: 'Drzwi', width: 500, height: 700, thickness: 18, hingeSide: 'left', handleModel: 'blum', transform: { x: 600, y: 850, z: -1492, rx: 0, ry: 0, rz: 0 } },
    { id: 'p1', type: 'panel', groupId: 'g1', name: 'Panel', width: 800, height: 400, thickness: 18, edgeBanding: { top: 'x', bottom: 'x', left: 'x', right: 'x' }, transform: { x: -700, y: 1200, z: -1492, rx: 0, ry: 0, rz: 0 } }
  ];
  const model = elevations.computeElevationModel();
  const base = model.walls.filter((w) => w.kind === 'room');
  assert.equal(base.length, 4, '4 sciany pokoju');
  assert.deepEqual(base.map((w) => w.key), ['back', 'front', 'left', 'right']);
  const back = model.walls.find((w) => w.key === 'back');
  assert.equal(back.length, 4000, 'dlugosc sciany tylnej = szerokosc pokoju');
  assert.ok(back.items.length >= 1, 'meble przy scianie tylnej w elewacji');
  assert.ok(back.openings.some((o) => o.type === 'window' && o.w === 1200), 'okno na scianie tylnej');
  const types = new Set(back.parts.map((p) => p.type));
  assert.ok(types.has('drawer') && types.has('door') && types.has('panel'), 'czesci: szuflada, drzwi, panel');
  const svg = elevations.buildElevationsSVG(model);
  assert.equal((svg.match(/class="elv-wall"/g) || []).length, 4, 'arkusz 2x2 z 4 scianami (jak dotad)');
  assert.ok(svg.includes('class="elv-wall" data-wall="back"'), 'sciana tylna w SVG');
  assert.ok(svg.includes('class="elv-part" data-type="drawer"'), 'obrys frontu szuflady');
  assert.ok(svg.includes('class="elv-part" data-type="door"'), 'obrys skrzydla drzwi');
  assert.ok(svg.includes('class="elv-part" data-type="panel"'), 'obrys panelu');
  assert.ok(svg.includes('elv-handle'), 'uchwyt widoczny');
  assert.ok(svg.includes('#b08a5a'), 'krawedzie oklein (linie okleiny)');
  assert.ok(/data-wall="back"[^>]*data-len="4000"/.test(svg), 'dlugosc sciany w danych');
});

test('S608: pomieszczenie z ukosna sciana (trapez) — sciana planWalls, mebel na ukos, rzut prostopadly, wymiary', () => {
  resetStore(store);
  store.setRoom({ width: 4000, height: 2500, depth: 3000 });
  // ukosna sciana (sciete naroznik) od (1000,-1500) do (2000,-500): dlugosc = 1000*sqrt(2)
  store.addPlanWall({ x1: 1000, z1: -1500, x2: 2000, z2: -500, t: 120, h: 0 });
  store.addPlanWall({ x1: 2000, z1: -500, x2: 2000, z2: 1500, t: 120, h: 0 }); // druga krawedz trapezu (wielokat)
  store.addOpening('window', 'pw-0', 0.5, 800);
  const L = Math.hypot(1000, 1000);
  const nx = -Math.SQRT1_2, nz = Math.SQRT1_2; // normalna do srodka pokoju
  const mx = 1500, mz = -1000;
  store.state.groups = [];
  store.state.elements = [
    // mebel rownolegly do ukosnej sciany (ry = -45 deg), 280 mm od niej
    { id: 'a1', type: 'drawer', name: 'Szafka na ukos', width: 800, height: 720, depth: 520, frontThickness: 18, handleModel: 'blum', transform: { x: mx + nx * 280, y: 360, z: mz + nz * 280, rx: 0, ry: -Math.PI / 4, rz: 0 } },
    // mebel ustawiony pod katem do sciany (ry = 0), 260 mm od niej
    { id: 'a2', type: 'panel', name: 'Panel pod katem', width: 500, height: 400, thickness: 18, edgeBanding: { top: 'x' }, transform: { x: mx + nx * 260, y: 1200, z: mz + nz * 260, rx: 0, ry: 0, rz: 0 } },
    // daleko od sciany ukosnej (srodek pokoju) — nie powinien trafic na te elewacje
    { id: 'far', type: 'drawer', name: 'Daleko', width: 600, height: 720, depth: 500, frontThickness: 18, transform: { x: 0, y: 360, z: 0, rx: 0, ry: 0, rz: 0 } }
  ];
  const model = elevations.computeElevationModel();
  assert.equal(model.walls.length, 6, '4 sciany pokoju + 2 dowolne (wielokat)');
  const cw = model.walls.find((w) => w.key === 'pw-0');
  assert.ok(cw, 'sciana ukosna pw-0');
  assert.equal(cw.kind, 'planWall');
  assert.ok(approx(cw.length, L, 0.01), 'dlugosc ukosnej = hypot(dx,dz) (' + cw.length + ' vs ' + L + ')');
  assert.ok(cw.label.includes('Ściana 1') && cw.label.includes('ukośna'), 'etykieta sciany ukosnej: ' + cw.label);
  const cw2 = model.walls.find((w) => w.key === 'pw-1');
  assert.ok(cw2 && approx(cw2.length, 2000, 0.01), 'druga krawedz trapezu (pw-1) = 2000 mm');
  assert.equal(cw.openings.length, 1, 'otwor przypisany do sciany ukosnej');
  assert.ok(approx(cw.openings[0].w, 800, 1), 'szerokosc okna 800');
  assert.equal(cw.items.length, 2, '2 meble przy ukosnej (daleki odrzucony): ' + cw.items.map((i) => i.name).join(','));
  const it1 = cw.items.find((i) => i.name === 'Szafka na ukos');
  assert.ok(it1, 'szafka na ukos w elewacji');
  assert.ok(approx(it1.w, 800, 2), 'rzut prostopadly szafki rownoleglej = 800 mm (jest ' + it1.w.toFixed(1) + ')');
  assert.ok(it1.a0 >= -0.01 && it1.a1 <= L + 0.01, 'wspolrzedne w granicach sciany');
  const it2 = cw.items.find((i) => i.name === 'Panel pod katem');
  assert.ok(it2, 'panel pod katem w elewacji (rzut prostopadly mimo kata)');
  assert.ok(it2.w > 300 && it2.w < 450, 'rzut pod katem ~366 mm (jest ' + it2.w.toFixed(1) + ')');
  assert.ok(!cw.items.some((i) => i.name === 'Daleko'), 'mebel daleko od sciany poza elewacja');
  // SVG: wszystkie sciany bez bledow + wybrana sciana ukosna jako pojedynczy arkusz
  const all = elevations.buildElevationsSVG(model);
  assert.equal((all.match(/class="elv-wall"/g) || []).length, 6, 'arkusz wszystkich 6 scian');
  const one = elevations.buildElevationsSVG(model, { wallKey: 'pw-0' });
  assert.equal((one.match(/class="elv-wall"/g) || []).length, 1, 'wybrana sciana = 1 elewacja');
  assert.ok(one.includes('data-wall="pw-0"'), 'SVG wybranej sciany ukosnej');
  assert.ok(one.includes('data-len="' + Math.round(L) + '"'), 'wymiar dlugosci sciany ukosnej w SVG');
  assert.ok(one.includes('class="elv-part" data-type="drawer"'), 'front szafki na ukos w SVG');
  assert.ok(one.includes('class="elv-part" data-type="panel"'), 'panel pod katem w SVG');
  // wymiar zabudowy (wysokosc najwyzszego mebla) — 1200+200=1400 dla panelu
  assert.ok(one.includes('>1400<'), 'wysokosc zabudowy 1400 w wymiarze');
});

test('S608: wybor sciany — lista w overlay + przycisk w panelu sciany w rzucie 2D', () => {
  const HTML = read('public/index.html');
  const ELEV = read('public/js/plan-elevations.js');
  const I18N = read('public/js/i18n.js');
  assert.ok(HTML.includes('id="elev-wall-select"'), 'lista wyboru sciany w overlay elewacji');
  assert.ok(HTML.includes('id="wall-elev-btn"'), 'przycisk elewacji zaznaczonej sciany w panelu rzutu');
  assert.ok(ELEV.includes("import { getSelectedWall } from './plan.js'"), 'wybor sciany z rzutu 2D');
  assert.ok(ELEV.includes('export function planWallKey(wall)'), 'mapowanie sciany planWalls na klucz elewacji');
  assert.ok(ELEV.includes("if (sel.kind === 'roomWall') return sel.side;"), 'sciana pokoju z zaznaczenia');
  assert.ok(ELEV.includes("if (sel.kind === 'planWall') return planWallKey(sel.wall);"), 'sciana planWalls z zaznaczenia');
  assert.ok(ELEV.includes('host.innerHTML = buildElevationsSVG(model, { wallKey: selectedWallKey });'), 'render wybranej sciany');
  assert.ok(ELEV.includes("const wsel = $('elev-wall-select');"), 'obsluga listy');
  assert.ok(ELEV.includes("const web = $('wall-elev-btn');"), 'obsluga przycisku z rzutu');
  assert.ok(I18N.includes("'elv.wall.all': 'Wszystkie ściany'") && I18N.includes("'elv.wall.all': 'All walls'"), 'i18n PL/EN: wszystkie sciany');
  assert.ok(I18N.includes("'elv.wall.custom': 'Ściana'") && I18N.includes("'elv.wall.custom': 'Wall'"), 'i18n PL/EN: sciana');
  assert.ok(I18N.includes("'elv.showWallBtn': 'Pokaż elewację ściany'") && I18N.includes("'elv.showWallBtn': 'Show wall elevation'"), 'i18n PL/EN: przycisk');
  // helper mapowania zaznaczenia
  resetStore(store);
  store.addPlanWall({ x1: 0, z1: 0, x2: 1000, z2: 1000, t: 120, h: 0 });
  assert.equal(elevations.planWallKey(store.planWalls[0]), 'pw-0');
  assert.equal(elevations.wallKeyFromPlanSelection({ kind: 'roomWall', side: 'left' }), 'left');
  assert.equal(elevations.wallKeyFromPlanSelection({ kind: 'planWall', wall: store.planWalls[0] }), 'pw-0');
  assert.equal(elevations.wallKeyFromPlanSelection(null), null);
});
