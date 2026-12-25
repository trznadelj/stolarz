import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as decorations from '../../public/js/decorations.js';
import { PAINTING_STYLES, PAINTING_FRAMES, drawPaintingCanvas, paintingTexture, customImageTexture, fitTextureCover } from '../../public/js/paintings.js';
import { CURTAIN_COLORS, PAINTING_FRAME_COLORS, applianceGroup, applyCoverParts, applyCurtainParts } from '../../public/js/appliances.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

test('dekoracje: nowe pozycje w katalogu (obrazy, zaslony, kot GLB, fotel gamingowy)', () => {
  const obraz = decorations.decorationById('obraz');
  assert.ok(obraz && obraz.proc === 'painting' && obraz.art === 'abstract' && obraz.width > 0 && obraz.height > 0, 'obraz = proceduralny obraz w ramie');
  const variants = ['obraz-botanika', 'obraz-geometryczny', 'obraz-pejzaz'].map((id) => decorations.decorationById(id));
  assert.deepEqual(variants.map((d) => d && d.art), ['botanical', 'geometric', 'landscape']);
  assert.ok(variants.every((d) => d.proc === 'painting' && d.depth > 0 && d.width > 0));
  const zas = decorations.decorationById('zaslony');
  assert.ok(zas && zas.proc === 'curtains' && zas.width >= 1600 && zas.height >= 2200, 'zaslony: sensowne wymiary');
  const kot = decorations.decorationById('kot');
  assert.ok(kot && kot.type !== 'appliance' && !kot.proc && kot.model === 'kot.glb', 'kot: model GLB');
  const fotel = decorations.decorationById('fotel-gamingowy');
  assert.ok(fotel && !fotel.proc && fotel.model === 'fotel-gamingowy.glb', 'fotel gamingowy: model GLB');
});

test('dekoracje: pliki modeli GLB i ikony istnieja', () => {
  const ids = ['kot', 'fotel-gamingowy', 'obraz', 'obraz-botanika', 'obraz-geometryczny', 'obraz-pejzaz', 'zaslony'];
  for (const id of ids) {
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'icons', id + '.png')), 'ikona: ' + id);
    const dec = decorations.decorationById(id);
    if (dec.model) assert.ok(fs.existsSync(path.join(ROOT, 'public', 'models', dec.model)), 'model: ' + dec.model);
  }
  for (const f of decorations.modelFilenames()) {
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'models', f)), 'model w katalogu: ' + f);
  }
});

test('dekoracje: lampy rozpoznawane po typie (klik = wlacz/wylacz swiatlo)', () => {
  assert.equal(decorations.isLampElement({ type: 'model', model: 'lampka.glb' }), true);
  assert.equal(decorations.isLampElement({ type: 'model', model: 'lampa-sufitowa.glb' }), true);
  for (const ap of ['ceiling-plafond', 'ceiling-chandelier', 'ceiling-pendant']) {
    assert.equal(decorations.isLampElement({ type: 'appliance', appliance: ap }), true, ap);
  }
  assert.equal(decorations.isLampElement({ type: 'appliance', appliance: 'painting' }), false);
  assert.equal(decorations.isLampElement({ type: 'model', model: 'kot.glb' }), false);
  assert.equal(decorations.isLampElement({ type: 'appliance', appliance: 'sofa3' }), false);
  assert.equal(decorations.isLampElement(null), false);
});

test('obrazy: 4 warianty graficzne, ramki i rysowanie na canvasie', () => {
  assert.deepEqual(PAINTING_STYLES, ['abstract', 'botanical', 'geometric', 'landscape']);
  assert.deepEqual(PAINTING_FRAMES, ['wood', 'black', 'gold', 'white']);
  for (const s of PAINTING_STYLES) {
    const c = drawPaintingCanvas(s);
    assert.equal(c.width, 640); assert.equal(c.height, 800);
    const t = paintingTexture(s);
    assert.ok(t && t.isTexture);
  }
  assert.equal(customImageTexture(null), null);
  assert.equal(Object.keys(PAINTING_FRAME_COLORS).length, 4);
  // dopasowanie tekstury (cover) — brak zniekształceń proporcji
  const tex = { repeat: { set(a, b) { this.x = a; this.y = b; } }, offset: { set(a, b) { this.x = a; this.y = b; } } };
  fitTextureCover(tex, 0.8, 1.6);
  assert.ok(Math.abs(tex.repeat.y - 0.5) < 1e-9 && Math.abs(tex.offset.y - 0.25) < 1e-9);
  fitTextureCover(tex, 0.8, 0.4);
  assert.ok(Math.abs(tex.repeat.x - 0.5) < 1e-9 && Math.abs(tex.offset.x - 0.25) < 1e-9);
});

test('obrazy: geometria ramy i passe-partout (proceduralna dekoracja painting)', () => {
  const g = new THREE.Group();
  applianceGroup({ appliance: 'painting', width: 600, height: 780, depth: 42, art: 'geometric', frame: 'gold', matte: true }, g);
  assert.ok(g.children.length >= 10, 'rama + mat + grafika + listwy: ' + g.children.length);
  const box = new THREE.Box3().setFromObject(g);
  assert.ok(Math.abs((box.max.x - box.min.x) - 600) < 1);
  assert.ok(Math.abs((box.max.y - box.min.y) - 780) < 1);
  const g2 = new THREE.Group();
  applianceGroup({ appliance: 'painting', width: 500, height: 500, depth: 40, art: 'abstract', frame: 'black', matte: false }, g2);
  assert.ok(g2.children.length >= 8);
});

test('zaslony: procedura buduje dwie polowki z faldami, karnisz i opaski', () => {
  assert.ok(Object.keys(CURTAIN_COLORS).length >= 4);
  const g = new THREE.Group();
  applianceGroup({ appliance: 'curtains', width: 2000, height: 2400, depth: 160, color: 'navy' }, g);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh && o.geometry) meshes.push(o); });
  assert.ok(meshes.length >= 20, 'elementy zaslon: ' + meshes.length);
  const box = new THREE.Box3().setFromObject(g);
  const sx = box.max.x - box.min.x, sy = box.max.y - box.min.y;
  assert.ok(sx > 2000 && sx < 2700, 'karnisz wystaje poza tkanine: ' + Math.round(sx));
  assert.ok(sy > 2300 && sy <= 2401, 'wysokosc zaslon: ' + Math.round(sy));
  // falowana tkanina: siatki BufferGeometry z wieloma wierzcholkami
  const wavy = meshes.filter((m) => m.geometry.type === 'BufferGeometry' && m.geometry.attributes.position && m.geometry.attributes.position.count > 500);
  assert.ok(wavy.length >= 2, 'dwie faldowane polowki: ' + wavy.length);
});

test('zaslony: rozsuwanie na boki (el.curtainOpen) — zsuniete przy karniszu, opaska znika, powrot do spietej', () => {
  assert.equal(decorations.isCurtainElement({ type: 'appliance', appliance: 'curtains' }), true);
  assert.equal(decorations.isCurtainElement({ type: 'appliance', appliance: 'roller' }), false);
  assert.equal(decorations.isCurtainElement({ type: 'model', model: 'kot.glb' }), false);
  assert.equal(decorations.isCurtainElement(null), false);
  const g = new THREE.Group();
  const parts = applianceGroup({ appliance: 'curtains', width: 2000, height: 2400, depth: 160, color: 'linen', curtainOpen: true }, g);
  assert.ok(parts && parts.kind === 'curtains' && parts.panels.length === 2, 'czesc animowane zaslon');
  const inner = () => {
    const boxes = parts.panels.map((p) => { p.geo.computeBoundingBox(); return p.geo.boundingBox; });
    return { leftMax: boxes[0].max.x, rightMin: boxes[1].min.x, halfW: boxes[0].max.x - boxes[0].min.x };
  };
  // stan poczatkowy z el.curtainOpen = true: polowki zebrane przy krawedziach, srodek okna otwarty
  const open0 = inner();
  assert.ok(open0.leftMax < -500 && open0.rightMin > 500, 'rozsuniete: srodek wolny (' + Math.round(open0.leftMax) + '/' + Math.round(open0.rightMin) + ')');
  assert.equal(parts.bands.every((b) => b.visible === false), true, 'opaska schowana przy rozsuniętych');
  // zasuniete: polowki spotykaja sie na srodku, opaska widoczna
  applyCoverParts(parts, 0);
  const closed = inner();
  assert.ok(Math.abs(closed.leftMax) < 5 && Math.abs(closed.rightMin) < 5, 'zasuniete: polowki stykaja sie na srodku');
  assert.ok(closed.halfW > open0.halfW * 2.5, 'rozsuniete: polowki zwezone (zbierane)');
  assert.equal(parts.bands.every((b) => b.visible === true), true, 'opaska widoczna przy zasunietych');
  // stan posredni (animacja): plynne przejscie
  applyCurtainParts(parts, 0.5);
  const mid = inner();
  assert.ok(mid.leftMax < closed.leftMax - 50 && mid.leftMax > open0.leftMax, 'polowicznie rozsuniete');
  assert.ok(mid.halfW < closed.halfW && mid.halfW > open0.halfW, 'polowicznie zwezone');
});

test('projekt: zapisuje wlasne zdjecie obrazu i stan swiatla lampy', () => {
  store.resetProjectDefaults();
  store.setState(store.emptyState('test'));
  const dataUrl = 'data:image/jpeg;base64,/9j/AAAA';
  store.state.elements.push({ id: 'e1', type: 'appliance', appliance: 'painting', name: 'Obraz', art: 'custom', image: dataUrl, imageAspect: 1.25, frame: 'gold', matte: true, width: 600, height: 780, depth: 42, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
  store.state.elements.push({ id: 'e2', type: 'model', model: 'lampka.glb', name: 'Lampka', lightOn: false, width: 200, height: 450, depth: 200, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
  store.state.elements.push({ id: 'e3', type: 'appliance', appliance: 'curtains', name: 'Zasłony', curtainOpen: true, color: 'navy', width: 2000, height: 2400, depth: 160, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
  const json = store.serializeProject();
  const back = JSON.parse(JSON.stringify(json));
  store.setState(store.emptyState('x'));
  store.applyProjectData(back);
  const img = store.getEl('e1');
  assert.equal(img.image, dataUrl);
  assert.equal(img.art, 'custom');
  assert.equal(img.frame, 'gold');
  assert.equal(img.imageAspect, 1.25);
  const lamp = store.getEl('e2');
  assert.equal(lamp.lightOn, false);
  const cur = store.getEl('e3');
  assert.equal(cur.curtainOpen, true, 'stan rozsunięcia zasłon zapisany w projekcie');
  assert.equal(cur.color, 'navy');
});


test('dekoracje: wanna wolnostojąca, mozaika i kosmetyki (geometria proceduralna + ikony)', () => {
  const specs = [
    ['wanna', 'bathtub', 1700, 580, 750],
    ['mozaika', 'mosaic', 1200, 1200, 16],
    ['kosmetyki', 'cosmetics', 260, 200, 120]
  ];
  for (const [id, proc, w, h, d] of specs) {
    const dec = decorations.decorationById(id);
    assert.ok(dec && dec.proc === proc, id + ': dekoracja proceduralna');
    assert.equal(dec.width, w, id + ': szerokość');
    assert.equal(dec.height, h, id + ': wysokość');
    assert.equal(dec.depth, d, id + ': głębokość');
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'icons', id + '.png')), 'ikona: ' + id);
    const g = new THREE.Group();
    applianceGroup({ appliance: dec.proc, width: dec.width, height: dec.height, depth: dec.depth }, g);
    let meshes = 0; g.traverse((o) => { if (o.isMesh) meshes++; });
    assert.ok(meshes >= 2, id + ': geometria (' + meshes + ')');
    const b = new THREE.Box3().setFromObject(g);
    assert.ok(b.min.y >= -1, id + ': nie schodzi pod podłogę (' + b.min.y.toFixed(1) + ')');
    assert.ok(b.max.x - b.min.x <= dec.width + 2, id + ': szerokość w granicach');
    assert.ok(b.max.z - b.min.z <= dec.depth + 2, id + ': głębokość w granicach');
  }
  // wanna: wanna ma krawędź na 580 mm, bateria podłogowa z deszczownicą wystaje ponad krawędź (do ~830 mm)
  const gw = new THREE.Group();
  applianceGroup({ appliance: 'bathtub', width: 1700, height: 580, depth: 750 }, gw);
  const bw = new THREE.Box3().setFromObject(gw);
  assert.ok(bw.max.y >= 760 && bw.max.y <= 900, 'bateria z deszczownicą nad wanną: ' + Math.round(bw.max.y));
  let shell = 0, basin = 0;
  gw.traverse((o) => {
    if (!o.isMesh) return;
    if (o.geometry.type === 'ExtrudeGeometry') shell++;
    if (o.geometry.type === 'ShapeGeometry') basin++;
  });
  assert.equal(shell, 1, 'owalna skorupa wanny (extrude z otworem misy)');
  assert.equal(basin, 1, 'dno misy wanny');
  // mozaika: siatka płytek z kolorami wierzchołków (jedna lekka geometria)
  const gm = new THREE.Group();
  applianceGroup({ appliance: 'mosaic', width: 1200, height: 1200, depth: 16 }, gm);
  let colored = 0, tileVerts = 0;
  gm.traverse((o) => {
    if (o.isMesh && o.geometry.attributes.color) {
      colored++;
      tileVerts = o.geometry.attributes.position.count;
    }
  });
  assert.equal(colored, 1, 'płytki mozaiki z kolorami wierzchołków');
  assert.ok(tileVerts >= 24 * 24 * 4, 'gęsta siatka płytek: ' + tileVerts + ' wierzchołków');
});

test('dekoracje: pokój dziecięcy — zabawki, tablica dla dzieci, przewijak (geometria proceduralna + ikony)', () => {
  const specs = [
    ['zabawki', 'toys', 700, 320, 500],
    ['tablica-dziecieca', 'kidsboard', 900, 700, 80],
    ['przewijak', 'changingpad', 700, 80, 420]
  ];
  for (const [id, proc, w, h, d] of specs) {
    const dec = decorations.decorationById(id);
    assert.ok(dec && dec.proc === proc, id + ': dekoracja proceduralna');
    assert.ok(dec.width === w && dec.height === h && dec.depth === d, id + ': wymiary');
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'icons', id + '.png')), 'ikona: ' + id);
    const g = new THREE.Group();
    applianceGroup({ appliance: dec.proc, width: dec.width, height: dec.height, depth: dec.depth, materialId: 'm-white18' }, g);
    assert.ok(g.children.length >= 4, id + ': geometria (' + g.children.length + ')');
    const b = new THREE.Box3().setFromObject(g);
    assert.ok(b.min.y >= -1, id + ': nie schodzi pod podłogę (' + b.min.y.toFixed(1) + ')');
    assert.ok(b.max.x - b.min.x <= dec.width + 2, id + ': szerokość w granicach');
    assert.ok(b.max.y - b.min.y <= dec.height + 2, id + ': wysokość w granicach');
    assert.ok(b.max.z - b.min.z <= dec.depth + 2, id + ': głębokość w granicach');
  }
});

test('dekoracje: wystroj kuchni/salonu (nowe modele GLB) + warianty live/render', () => {
  const ids = ['deska-do-krojenia', 'chleb', 'ekspres-do-kawy', 'ekspres-przelewowy', 'kwiaty-w-wazonie', 'miska-z-owocami', 'butelka-wina', 'czajnik-tradycyjny', 'stos-talerzy', 'mlynek-do-pieprzu', 'sloik'];
  for (const id of ids) {
    const dec = decorations.decorationById(id);
    assert.ok(dec && !dec.proc && dec.model, id + ': dekoracja z modelem GLB');
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'models', dec.model)), id + ': plik modelu');
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'icons', id + '.png')), id + ': ikona');
    const buf = fs.readFileSync(path.join(ROOT, 'public', 'models', dec.model));
    assert.equal(buf.slice(0, 4).toString('latin1'), 'glTF', id + ': nagłówek glTF');
    assert.ok(buf.length > 5000 && buf.length < 2 * 1024 * 1024, id + ': rozsądny rozmiar (' + buf.length + ')');
  }
  // warianty live / render
  assert.equal(decorations.decorationById('kwiatek').renderModel, 'kwiatek-render.glb');
  assert.equal(decorations.decorationById('wazon-kwiaty').renderModel, 'wazon-kwiaty-render.glb');
  for (const f of decorations.renderModelFilenames()) {
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'models', f)), 'model render w katalogu: ' + f);
    assert.equal(fs.readFileSync(path.join(ROOT, 'public', 'models', f)).slice(0, 4).toString('latin1'), 'glTF', f + ': nagłówek glTF');
  }
  // live: bez wariantów render; includeRender: z wariantami render
  assert.equal(decorations.modelFilenames().indexOf('kwiatek-render.glb'), -1, 'live nie ładuje wariantu render');
  assert.ok(decorations.modelFilenames(true).indexOf('kwiatek-render.glb') >= 0, 'includeRender ładuje wariant render');
  assert.ok(decorations.modelFilenames(true).indexOf('wazon-kwiaty-render.glb') >= 0);
  // wybór wariantu: live vs render (brak renderModel -> model live)
  assert.equal(decorations.renderModelFor('kwiatek.glb'), 'kwiatek-render.glb');
  assert.equal(decorations.renderModelFor('wazon-kwiaty.glb'), 'wazon-kwiaty-render.glb');
  assert.equal(decorations.renderModelFor('kot.glb'), null);
  assert.equal(decorations.resolveModel('kwiatek', false), 'kwiatek.glb');
  assert.equal(decorations.resolveModel('kwiatek', true), 'kwiatek-render.glb');
  assert.equal(decorations.resolveModel('wazon-kwiaty', false), 'wazon-kwiaty.glb');
  assert.equal(decorations.resolveModel('wazon-kwiaty', true), 'wazon-kwiaty-render.glb');
  assert.equal(decorations.resolveModel('kot', true), 'kot.glb', 'brak renderModel -> model live');
  assert.equal(decorations.resolveModel('nie-ma', true), null);
});

function fakeDocEl(tag) {
  return {
    tagName: String(tag).toUpperCase(), children: [], style: {}, dataset: {}, className: '', textContent: '',
    set innerHTML(v) { if (v === '') this.children = []; },
    get innerHTML() { return ''; },
    appendChild(child) { this.children.push(child); return child; },
    remove() { this.removed = true; },
    setAttribute() {}
  };
}

test('S125: wyszukiwanie dekoracji — filtr po nazwie PL/EN/id (case-insensitive, trim, bez diakrytyków)', () => {
  const ids = (q) => decorations.filterDecorations(q).map((d) => d.id);
  assert.equal(decorations.filterDecorations('').length, decorations.DECORATIONS.length, 'puste = wszystkie');
  assert.equal(decorations.filterDecorations('   ').length, decorations.DECORATIONS.length, 'spacje = wszystkie');
  assert.deepEqual(ids('GNIAZDKO'), ['gniazdko', 'gniazdko-podwojne']);
  assert.ok(ids('  gniazdko  ').includes('gniazdko'), 'trim + case-insensitive');
  assert.ok(ids('podwojne').includes('gniazdko-podwojne'), 'brak polskich znaków w zapytaniu');
  assert.ok(ids('gniazdko podwojne').includes('gniazdko-podwojne'), 'wiele słów');
  assert.deepEqual(ids('double socket'), ['gniazdko-podwojne'], 'nazwa EN');
  assert.deepEqual(ids('dining table'), ['stol-jadalniany'], 'nazwa EN 2');
  assert.ok(ids('stol jadalniany').includes('stol-jadalniany'), 'nazwa PL bez diakrytyków');
  assert.ok(ids('stół jadalniany').includes('stol-jadalniany'), 'nazwa PL z diakrytykami');
  assert.ok(ids('telewizor-65').includes('telewizor-65'), 'id');
  assert.deepEqual(ids('obrazy-xyz'), []);
  assert.deepEqual(ids('nieistniejaca-dekoracja'), []);
  assert.equal(decorations.normalizeDecorationSearch('  ŁÓDŹ  '), 'lodz');
  const list = decorations.filterDecorations('gniazdko');
  assert.equal(list.length, 2);
});

test('S125: DOM — pole szukajki i render kafli dekoracji filtruje po nazwie, pusty wynik', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.ok(html.includes('id="decorations-search"'), 'pole Szukaj dekoracji w overlayu');
  assert.ok(html.includes('data-i18n-ph="dec.search"'), 'placeholder i18n PL/EN');
  assert.ok(html.includes('id="decorations-empty"'), 'komunikat braku wyników');

  const picked = [];
  const doc = { createElement: fakeDocEl };
  const grid = fakeDocEl('div');
  const all = decorations.renderDecorationCards(doc, grid, { query: '', t: (k) => k, onPick: (id) => picked.push(id) });
  assert.equal(all.length, decorations.DECORATIONS.length);
  assert.equal(grid.children.length, decorations.DECORATIONS.length);
  assert.equal(grid.children[0].children[1].textContent, decorations.DECORATIONS[0].labelKey);

  const two = decorations.renderDecorationCards(doc, grid, { query: '  GNIAZDKO ', t: (k) => k, onPick: (id) => picked.push(id) });
  assert.deepEqual(two.map((d) => d.id), ['gniazdko', 'gniazdko-podwojne']);
  assert.equal(grid.children.length, 2, 'grid po filtrowaniu ma 2 kafle');
  assert.equal(grid.children[0].dataset.decoration, 'gniazdko');
  grid.children[0].onclick();
  assert.deepEqual(picked, ['gniazdko'], 'klik dodaje przefiltrowaną dekorację');

  const none = decorations.renderDecorationCards(doc, grid, { query: 'brak-takiej-dekoracji' });
  assert.equal(none.length, 0);
  assert.equal(grid.children.length, 0, 'brak wyników = pusty grid');
});

test('S144: gniazdko PL typu E — prostokątna ramka, okrągła studzienka, 2 otwory + wystający bolec, podwójne = 2 moduły', () => {
  const partsOf = (g) => {
    const out = [];
    g.traverse((o) => { if (o.userData && o.userData.socketPart) out.push(o); });
    return out;
  };
  const countPart = (g, part) => partsOf(g).filter((o) => o.userData.socketPart === part).length;

  const g = new THREE.Group();
  applianceGroup({ appliance: 'socket', width: 80, height: 80, depth: 12 }, g);
  const parts = partsOf(g);
  assert.equal(countPart(g, 'frame'), 1, 'jedna prostokątna ramka');
  assert.equal(countPart(g, 'face'), 1, 'okrągła wstawka studzienki');
  assert.equal(countPart(g, 'hole'), 2, '2 otwory');
  assert.equal(countPart(g, 'pin'), 2, 'bolec uziemienia: trzpień + zaokrąglony koniec');
  const frame = parts.find((o) => o.userData.socketPart === 'frame');
  assert.notEqual(frame.geometry.type, 'CylinderGeometry', 'ramka prostokątna, nie okrągła tarcza');
  frame.geometry.computeBoundingBox();
  const fb = frame.geometry.boundingBox;
  const frameW = fb.max.x - fb.min.x, frameH = fb.max.y - fb.min.y;
  assert.ok(frameW > 70 && frameW <= 78, 'szerokość ramki ~76 mm (' + frameW.toFixed(1) + ')');
  assert.ok(frameH > 70 && frameH <= 78, 'wysokość ramki ~76 mm (' + frameH.toFixed(1) + ')');
  assert.ok(parts.every((o) => o.userData.socketPart !== 'disc'), 'brak okrągłej tarczy/puszki jako bryły głównej');
  assert.ok(fb.max.z - fb.min.z >= 8 && fb.max.z - fb.min.z <= 10.5, 'grubość ramki ~10 mm (' + (fb.max.z - fb.min.z).toFixed(1) + ')');
  const face = parts.find((o) => o.userData.socketPart === 'face');
  assert.equal(face.geometry.type, 'CylinderGeometry', 'studzienka okrągła');
  const well = parts.find((o) => o.userData.socketPart === 'well');
  assert.ok(well.geometry.parameters.radiusTop > 20, 'studzienka ma sensowną średnicę');
  const hole = parts.find((o) => o.userData.socketPart === 'hole');
  const pinCyl = parts.find((o) => o.userData.socketPart === 'pin' && o.geometry.type === 'CylinderGeometry');
  assert.ok(pinCyl.position.y > hole.position.y, 'bolec uziemienia nad otworami (typ E)');
  const pinFront = pinCyl.position.z + pinCyl.geometry.parameters.height / 2;
  const faceFront = face.position.z + face.geometry.parameters.height / 2;
  assert.ok(pinFront > faceFront + 4, 'bolec wystaje przed studzienkę (' + (pinFront - faceFront).toFixed(1) + ' mm)');
  assert.ok(pinCyl.material.metalness > 0.5, 'bolec metalowy');
  const c = frame.material.color;
  assert.ok(c.r > c.b && c.r > 0.85, 'kolor biel/kość');
  const box = new THREE.Box3().setFromObject(g);
  assert.ok(box.max.x - box.min.x <= 80.01 && box.max.y - box.min.y <= 80.01, 'mieści się w module 80×80');
  assert.ok(box.max.x - box.min.x > 70, 'ramka niemal pełnej szerokości modułu');
  assert.ok(box.max.z > 8, 'bolec wystaje w stronę pomieszczenia');

  const g2 = new THREE.Group();
  applianceGroup({ appliance: 'socket2', width: 160, height: 80, depth: 12 }, g2);
  assert.equal(countPart(g2, 'frame'), 2, 'podwójne = dwie ramki/moduły');
  assert.equal(countPart(g2, 'face'), 2);
  assert.equal(countPart(g2, 'hole'), 4, 'po 2 otwory na moduł');
  assert.equal(countPart(g2, 'pin'), 4, 'po bolcu na moduł');
  const frames = partsOf(g2).filter((o) => o.userData.socketPart === 'frame');
  assert.deepEqual(frames.map((f) => f.position.x).sort((a, b) => a - b), [-39, 39]);
  const box2 = new THREE.Box3().setFromObject(g2);
  assert.ok(box2.max.x - box2.min.x < 160 && box2.max.x - box2.min.x > 140, 'dwie ramki obok siebie w 160 mm');
});
