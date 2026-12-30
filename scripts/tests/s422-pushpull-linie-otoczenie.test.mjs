// S422: poprawki po S419 — pełny podgląd bryły push/pull (poly), snap grubości do siatki,
// etykiety długości zaznaczonych linii (krawędzie + linie pomocnicze), otoczenie widoczne tylko przez okna.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as linesMod from '../../public/js/lines.js';
import * as linesScene from '../../public/js/lines-scene.js';
import * as guides from '../../public/js/guides.js';
import * as guidesScene from '../../public/js/guides-scene.js';
import * as labels from '../../public/js/line-labels.js';
import * as ext from '../../public/js/scene-exterior.js';
import * as portal from '../../public/js/exterior-portal.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTER = readInteractionSrc();
const PROPS = read('public/js/props.js');
const SCENE = read('public/js/scene.js');
const APP = readAppSrc();

function fresh() {
  resetStore(store);
  i18n.setLang('pl');
  store.setSelectedSegment(null);
  store.setSelectedLineIds([]);
  store.setSelectedFaceId(null);
  store.setSelectedGuideIds([]);
  store.state.lines = [];
  store.state.faces = [];
  store.state.guides = [];
  store.setSlope(0);
  store.setSlopeAngle(40);
  store.setRoom({ width: 4000, height: 2500, depth: 5000 });
  store.setShowRoom(true);
  store.setWorkMode('construction');
  linesScene.resetLinesScene();
  guidesScene.resetGuidesScene();
  portal.resetExteriorPortal();
}

const TRI = [{ x: 0, y: 0, z: 0 }, { x: 800, y: 0, z: 0 }, { x: 0, y: 0, z: 600 }];
const TRAP = [{ x: 0, y: 0, z: 0 }, { x: 900, y: 0, z: 0 }, { x: 700, y: 0, z: 500 }, { x: 200, y: 0, z: 500 }];

test('S422: podgląd push/pull — pełna bryła dla trójkąta i trapezu (wszystkie ściany, poprawne normalne)', () => {
  for (const [name, pts, sides] of [['trójkąt', TRI, 3], ['trapez', TRAP, 4]]) {
    const geo = linesMod.facePrismGeometry(pts, 18);
    assert.ok(geo, name + ': geometria bryły');
    const pos = geo.attributes.position, nor = geo.attributes.normal;
    assert.ok(pos && nor && pos.count >= 2 * 3 + sides * 6, name + ': wszystkie ściany (2 podstawy + ' + sides + ' boki): ' + pos.count + ' wierzchołków');
    // centroida bryły (dla testu wypukłości normalnych)
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const cy = (bb.min.y + bb.max.y) / 2;
    assert.ok(Math.abs(bb.min.y) < 0.05 && Math.abs(bb.max.y - 18) < 0.05, name + ': grubość 18 mm w górę (y 0..18): ' + bb.min.y + '..' + bb.max.y);
    // normalne: jednostkowe, niezerowe, z górną (+Y) i dolną (−Y) podstawą oraz ścianami bocznymi
    const dirs = new Set();
    let up = 0, down = 0, horizontal = 0;
    // środek bryły = średnia wierzchołków podstawy (dla trójkąta prostokątnego środek bbox leży na krawędzi)
    const cx0 = pts.reduce((a2, q) => a2 + q.x, 0) / pts.length, cz0 = pts.reduce((a2, q) => a2 + q.z, 0) / pts.length;
    const center = new THREE.Vector3(cx0, cy, cz0);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i + 2 < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      const fn = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      const vn = new THREE.Vector3().fromBufferAttribute(nor, i);
      assert.ok(vn.length() > 0.9, name + ': normalna jednostkowa');
      assert.ok(fn.dot(vn) > 0.9, name + ': normalna wierzchołka zgodna z trójkątem (nie odwrócona)');
      // wypukłość: normalna trójkąta na zewnątrz (od środka bryły)
      const tc = a.clone().add(b).add(c).multiplyScalar(1 / 3);
      assert.ok(fn.dot(tc.sub(center)) > 0.5, name + ': ściana na zewnątrz bryły');
      if (fn.y > 0.9) up++; else if (fn.y < -0.9) down++; else horizontal++;
      dirs.add(Math.round(fn.x * 100) + ',' + Math.round(fn.y * 100) + ',' + Math.round(fn.z * 100));
    }
    assert.ok(up >= 1 && down >= 1, name + ': górna i dolna podstawa');
    assert.ok(horizontal >= sides * 2, name + ': wszystkie ' + sides + ' ściany boczne (' + horizontal + ' trójkątów)');
    assert.ok(dirs.size >= sides + 2, name + ': ' + sides + ' boków + 2 podstawy w normalnych: ' + dirs.size);
    // grubość ujemna = w drugą stronę normalnej
    const neg = linesMod.facePrismGeometry(pts, -18);
    neg.computeBoundingBox();
    assert.ok(Math.abs(neg.boundingBox.max.y) < 0.05 && Math.abs(neg.boundingBox.min.y + 18) < 0.05, name + ': grubość −18 → y −18..0');
    assert.equal(linesMod.facePrismGeometry(pts, 0), null, name + ': grubość 0 → brak bryły');
  }
  // interaction: podgląd budowany z facePrismGeometry (pełna bryła + oświetlenie), nie z ExtrudeGeometry
  assert.ok(INTER.includes('linesMod.facePrismGeometry(face.pts, t)'), 'podgląd: pełna bryła z facePrismGeometry');
  assert.ok(/wrap.userData.isPushPreview = true/.test(INTER) && INTER.includes('MeshStandardMaterial'), 'podgląd: siatka z oświetleniem (MeshStandardMaterial)');
  const prev = INTER.slice(INTER.indexOf('function setPushPreview'), INTER.indexOf('function pushPullHudText'));
  assert.ok(!prev.includes('new THREE.ExtrudeGeometry'), 'podgląd bez ExtrudeGeometry (to gubiło ściany dla poly)');
});

test('S422: płyta poly po wyciągnięciu — poprawna orientacja (CCW) i normalne w 3D', () => {
  fresh();
  store.pushUndo('linie');
  // trójkąt w kolejności CW w XZ (jak z pętli linii) — płyta musi być CCW
  linesMod.addLine({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 600 });
  linesMod.addLine({ x: 0, y: 0, z: 600 }, { x: 800, y: 0, z: 0 });
  linesMod.addLine({ x: 800, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
  const faces = linesMod.rebuildFaces();
  assert.equal(faces.length, 1, 'trójkątna twarz');
  assert.equal(faces[0].pts.length, 3, '3 wierzchołki pętli');
  const el = linesMod.extrudeFace(faces[0], 18);
  assert.ok(el && el.poly.length === 3, 'płyta poly (3 punkty)');
  assert.ok(linesMod.signedArea2(el.poly) > 0, 'płyta poly ma orientację CCW: ' + linesMod.signedArea2(el.poly));
  // trójkąt w CW też daje CCW
  fresh();
  store.pushUndo('linie');
  linesMod.addLine({ x: 0, y: 0, z: 0 }, { x: 800, y: 0, z: 0 });
  linesMod.addLine({ x: 800, y: 0, z: 0 }, { x: 0, y: 0, z: 600 });
  linesMod.addLine({ x: 0, y: 0, z: 600 }, { x: 0, y: 0, z: 0 });
  const f2 = linesMod.rebuildFaces();
  const el2 = linesMod.extrudeFace(f2[0], 18);
  assert.ok(linesMod.signedArea2(el2.poly) > 0, 'druga orientacja też CCW');
});

test('S422: grubość przy przeciąganiu skacze do siatki (gridSize), wpis z klawiatury bez snapu', () => {
  assert.equal(linesMod.snapThicknessToGrid(17.3, 10), 20, 'siatka 10 mm: 17,3 → 20');
  assert.equal(linesMod.snapThicknessToGrid(12.4, 10), 10, 'siatka 10 mm: 12,4 → 10');
  assert.equal(linesMod.snapThicknessToGrid(17.3, 100), 0, 'siatka 100 mm: 17,3 → 0');
  assert.equal(linesMod.snapThicknessToGrid(149, 100), 100, 'siatka 100 mm: 149 → 100');
  assert.equal(linesMod.snapThicknessToGrid(17.6, 1), 18, 'siatka 1 mm → 18');
  assert.equal(linesMod.snapThicknessToGrid(17.6, 0), 18, 'brak siatki (0) → zaokrąglenie do 1 mm');
  assert.equal(linesMod.snapThicknessToGrid(-17.3, 10), -20, 'ujemna grubość też do siatki');
  assert.ok(INTER.includes('linesMod.snapThicknessToGrid(along, store.gridSize)'), 'przeciąganie: snap do store.gridSize');
  assert.ok(INTER.includes("tool.pushGrid"), 'HUD pokazuje skok siatki');
  // wpis z klawiatury: wartość wpisana (typedT) idzie bez snapu do wyciągnięcia
  assert.ok(/typedT = Number\(st\.typed\)/.test(INTER) && /commitPushPull\(fid, \(st\.typed !== ''/.test(INTER), 'Enter z wpisaną grubością używa jej bez snapu');
  i18n.setLang('pl');
  assert.match(i18n.t('tool.pushGrid'), /siatka \{g\} mm/);
  assert.match(i18n.tIn('tool.pushGrid', 'en'), /grid \{g\} mm/);
});

test('S422: długości zaznaczonych linii — krawędzie i linie pomocnicze (model + etykiety 3D + propsy)', () => {
  fresh();
  // krawędzie: 300×400 (długość 500) + druga 1000
  const l1 = linesMod.addLine({ x: 0, y: 0, z: 0 }, { x: 300, y: 0, z: 400 });
  const l2 = linesMod.addLine({ x: 0, y: 0, z: 0 }, { x: 1000, y: 0, z: 0 });
  // linia pomocnicza offset (odstęp 150) i osiowa (widoczny odcinek w pokoju)
  const gOff = guides.addGuide(store.state, { type: 'offset', origin: { x: 0, y: 100, z: 0 }, dir: { x: 1, y: 0, z: 0 }, offset: 150 });
  const gAx = guides.addGuide(store.state, { type: 'axis', axis: 'x', origin: { x: 0, y: 100, z: -500 } });
  assert.ok(gOff && gAx, 'prowadnice dodane');
  // model pomiarów: krawędzie
  let m = labels.selectedMeasurements(store.state, [l1.id, l2.id], []);
  assert.equal(m.items.length, 2, '2 zaznaczone krawędzie');
  assert.deepEqual(m.items.map((x) => x.length), [500, 1000], 'długości krawędzi (mm)');
  assert.equal(m.total, 1500, 'łączna długość 1500 mm');
  assert.deepEqual(m.items[0].mid, { x: 150, y: 0, z: 200 }, 'środek krawędzi (etykieta przy linii)');
  assert.equal(m.lineCount, 2); assert.equal(m.guideCount, 0);
  // linie pomocnicze: offset → odstęp, osiowa → widoczny odcinek
  assert.equal(labels.guideMeasure(gOff), 150, 'linia pomocnicza offset: długość = odstęp 150');
  const ep = guidesScene.guideVisibleEndpoints(gAx);
  const visLen = Math.round(Math.hypot(ep.b.x - ep.a.x, ep.b.y - ep.a.y, ep.b.z - ep.a.z) * 10) / 10;
  assert.equal(labels.guideMeasure(gAx), visLen, 'linia osiowa: długość = widoczny odcinek (' + visLen + ' mm)');
  assert.ok(visLen > 0 && visLen <= 4000, 'widoczny odcinek przycięty do pokoju: ' + visLen);
  m = labels.selectedMeasurements(store.state, [l1.id], [gOff.id, gAx.id]);
  assert.equal(m.items.length, 3, '1 krawędź + 2 linie pomocnicze');
  assert.equal(m.items.filter((x) => x.kind === 'guide').length, 2);
  assert.equal(m.items.find((x) => x.id === gOff.id).offset, true, 'offset oznaczony jako odstęp');
  assert.equal(m.total, Math.round((500 + 150 + visLen) * 10) / 10, 'łączna długość = suma');
  assert.equal(labels.fmtMm(500), '500 mm');
  assert.equal(labels.fmtMm(123.456), '123.5 mm');
  // etykiety 3D w scenie (sprite z długością) — krawędzie i linie pomocnicze
  const sc = new THREE.Scene();
  store.setSelectedLineIds([l1.id, l2.id]);
  store.setSelectedGuideIds([gOff.id, gAx.id]);
  linesScene.syncLines(sc);
  const sprites = linesScene.lineLabelSprites();
  assert.equal(sprites.length, 4, '4 etykiety 3D (2 krawędzie + 2 linie pomocnicze): ' + sprites.length);
  assert.ok(sprites.every((s) => s.userData && s.userData.isLineLengthLabel), 'sprite ma flagę etykiety długości');
  assert.equal(sprites.filter((s) => s.userData.labelKind === 'line').length, 2, '2 etykiety krawędzi');
  assert.equal(sprites.filter((s) => s.userData.labelKind === 'guide').length, 2, '2 etykiety linii pomocniczych');
  assert.ok(sprites.every((s) => s.material && s.material.map && s.scale.x > 0 && s.scale.y > 0), 'czytelne sprite (tekstura + rozmiar w mm)');
  // sprity usuwane po odznaczeniu
  store.setSelectedLineIds([]); store.setSelectedGuideIds([]);
  linesScene.refreshLinesScene();
  assert.equal(linesScene.lineLabelSprites().length, 0, 'po odznaczeniu etykiety znikają');
});

test('S422: linie pomocnicze zaznaczalne (klik/Shift/Delete) — spójnie z krawędziami', () => {
  fresh();
  const g1 = guides.addGuide(store.state, { type: 'offset', origin: { x: 0, y: 100, z: 0 }, dir: { x: 1, y: 0, z: 0 }, offset: 200 });
  const g2 = guides.addGuide(store.state, { type: 'offset', origin: { x: 0, y: 200, z: 0 }, dir: { x: 1, y: 0, z: 0 }, offset: 300 });
  const sc = new THREE.Scene();
  guidesScene.syncGuides(sc);
  const picks = guidesScene.guidePickObjects();
  assert.ok(picks.length >= 2, 'linie pomocnicze mają obiekty do klikania: ' + picks.length);
  assert.ok(picks.every((l) => l.userData && l.userData.guideId), 'userData.guideId do raycastu');
  // zaznaczenie → kolor podświetlenia (selectedGuideIds)
  store.setSelectedGuideIds([g1.id]);
  guidesScene.syncGuides(sc);
  const grp = guidesScene.getGuidesGroup();
  const selGrp = grp.children.find((c) => c.userData && c.userData.guideId === g1.id);
  const selLine = selGrp.children.find((c) => c.isLine);
  assert.equal(selLine.material.color.getHex(), 0xffa63d, 'zaznaczona linia pomocnicza podświetlona');
  const otherGrp = grp.children.find((c) => c.userData && c.userData.guideId === g2.id);
  assert.equal(otherGrp.children.find((c) => c.isLine).material.color.getHex(), guides.GUIDE_COLOR_HEX, 'inna bez zmian');
  // interaction: wybór i usuwanie prowadnic
  assert.ok(INTER.includes('guidesScene.guidePickObjects()'), 'interaction: klik w linię pomocniczą');
  assert.ok(INTER.includes("kind === 'guide'"), 'interaction: zaznaczanie prowadnicy');
  assert.ok(INTER.includes('export function deleteSelectedGuides'), 'interaction: usuwanie zaznaczonych prowadnic');
  assert.ok(INTER.includes("store.state.guides = store.state.guides.filter"), 'usuwanie z state.guides');
  assert.ok(INTER.includes('const nL = (store.selectedLineIds || []).length, nG = (store.selectedGuideIds || []).length;'), 'Delete usuwa krawędzie i prowadnice');
  // props: lista zaznaczonych z długościami + łączna długość
  assert.ok(PROPS.includes('selectedMeasurements(store.state, selLineIds, store.selectedGuideIds || [])'), 'props: lista z długościami');
  assert.ok(PROPS.includes("t('lines.selItemGuide')") && PROPS.includes("t('lines.selItemLine')"), 'props: pozycje krawędź/linia pomocnicza');
  assert.ok(PROPS.includes('p-lines-list') && PROPS.includes('fmtMm(meas.total)'), 'props: lista + łączna długość');
  assert.ok(PROPS.includes('deleteSelectedGuides'), 'props: przycisk usuwa też prowadnice');
  assert.ok(store.selectedGuideIds !== undefined && typeof store.setSelectedGuideIds === 'function', 'store: stan zaznaczenia prowadnic');
});

test('S422: otoczenie tylko przez okna — portale stencil (okna ścienne i dachowe)', () => {
  fresh();
  // okna: front (1200×1400, sill 900) i lewe (700×1200, sill 900) + drzwi (nie tworzą portalu)
  store.addOpening('window', 'front', 0.5, 1200, { w: 1200, h: 1400, sill: 900 });
  store.addOpening('window', 'left', 0.3, 700, { w: 700, h: 1200, sill: 900 });
  store.addOpening('door', 'front', 0.25, 900);
  const room = { width: 4000, height: 2500, depth: 5000 };
  const q = portal.windowPortalQuads(store.openings, room);
  assert.equal(q.length, 2, '2 okna → 2 portale (drzwi bez portalu)');
  const front = q.find((x) => x.wall === 'front');
  assert.ok(front.alongX === true && Math.abs(front.cx) < 0.01 && Math.abs(front.cz - 2500) < 0.01, 'okno front: środek na ścianie frontowej');
  assert.equal(front.w, 1200); assert.equal(front.h, 1400); assert.equal(front.y, 900 + 700, 'środek okna na wysokości sill+h/2');
  const left = q.find((x) => x.wall === 'left');
  assert.ok(left.alongX === false && Math.abs(left.cx + 2000) < 0.01 && Math.abs(left.cz - (0.3 - 0.5) * 5000) < 0.01, 'okno lewe: środek na ścianie lewej');
  // maska: quad stencil (colorWrite/depthWrite/depthTest off, Always→Replace, renderOrder przed kopułą nieba)
  const mask = portal.buildPortalMask(store.openings, room);
  assert.equal(mask.name, 'exterior-portals');
  const meshes = [];
  mask.traverse((o) => { if (o.isMesh) meshes.push(o); });
  assert.equal(meshes.length, 2, '2 quady maski');
  meshes.forEach((m) => {
    assert.equal(m.userData.isExteriorPortal, true);
    const mt = m.material;
    assert.equal(mt.colorWrite, false); assert.equal(mt.depthWrite, false); assert.equal(mt.depthTest, false);
    assert.equal(mt.stencilWrite, true); assert.equal(mt.stencilRef, portal.PORTAL_STENCIL_REF); assert.equal(mt.stencilFunc, THREE.AlwaysStencilFunc);
    assert.equal(mt.stencilZPass, THREE.ReplaceStencilOp);
    assert.ok(m.renderOrder < -10, 'maska rysowana przed kopułą nieba (-10): ' + m.renderOrder);
  });
  // okna dachowe (skos): portale w lokalnym układzie skosu
  store.setSlope(800); store.setSlopeAngle(40);
  store.addOpening('roof', 'roof', 0.3);
  store.addOpening('roof', 'roof', 0.7);
  const rq = portal.roofPortalQuads(store.openings, room, 800, 40);
  assert.equal(rq.length, 2, '2 okna dachowe → 2 portale');
  assert.ok(rq.every((x) => x.kind === 'roof' && x.w > 0 && x.h > 0 && x.slope && x.slope.angle > 0), 'geometria portali dachowych');
  const maskRoof = portal.buildPortalMask(store.openings, room, { slope: 800, slopeAngle: 40 });
  let roofMeshes = 0;
  maskRoof.traverse((o) => { if (o.isMesh && o.userData.portalKind === 'roof') roofMeshes++; });
  assert.equal(roofMeshes, 2, '2 quady na skosie');
  assert.ok(maskRoof.children.some((c) => c.isGroup && Math.abs(c.rotation.z) > 0.01), 'quady skosu w obróconej grupie (kąt skosu)');
});

test('S422: materiały otoczenia tylko w obszarze okien — stencil Equal 1; sync z widocznością i zmianą okien', () => {
  fresh();
  store.addOpening('window', 'back', 0.5, 1200, { w: 1200, h: 1400, sill: 900 });
  const sc = new THREE.Scene();
  const tex = new THREE.Texture();
  const ex = ext.createExterior(sc, { room: store.room, skyTexture: tex });
  const nSt = portal.applyExteriorStencil(ex.group);
  assert.ok(nSt >= 3, 'stencil ustawiony na materiałach otoczenia (grunt, niebo, drzewa...): ' + nSt);
  assert.equal(portal.exteriorStencilActive(ex.group), true);
  const checked = [];
  ex.group.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => checked.push(m)); });
  checked.forEach((m) => {
    assert.equal(m.stencilWrite, true, 'materiał otoczenia: stencilWrite');
    assert.equal(m.stencilFunc, THREE.EqualStencilFunc, 'materiał otoczenia: rysowany tylko gdzie stencil=1 (portal okna)');
    assert.equal(m.stencilRef, portal.PORTAL_STENCIL_REF);
  });
  // sync: maska w scenie, widoczna tylko gdy otoczenie widoczne
  ex.group.visible = true;
  let pg = portal.syncExteriorPortal(sc, ex.group);
  assert.ok(pg && pg.parent === sc && pg.name === 'exterior-portals', 'grupa portali w scenie');
  const cnt = pg.children.length;
  assert.equal(cnt, 1, '1 portal dla 1 okna');
  assert.equal(pg.visible, true, 'maska widoczna gdy otoczenie widoczne');
  ex.group.visible = false;
  portal.syncExteriorPortal(sc, ex.group);
  assert.equal(portal.getPortalGroup().visible, false, 'otoczenie ukryte → maska ukryta');
  ex.group.visible = true;
  portal.syncExteriorPortal(sc, ex.group);
  // zmiana okien → przebudowa maski
  store.addOpening('window', 'left', 0.5, 700, { w: 700, h: 1200, sill: 900 });
  pg = portal.syncExteriorPortal(sc, ex.group);
  assert.equal(pg.children.length, cnt + 1, 'nowe okno → nowy portal (' + pg.children.length + ')');
  portal.resetExteriorPortal();
  assert.equal(portal.getPortalGroup(), null, 'reset czyści portale');
  // integracja w scene.js: applyExteriorStencil + syncExteriorPortal + stencilBuffer w RT composera/BW
  assert.ok(SCENE.includes("from './exterior-portal.js'"), 'scene.js importuje moduł portali');
  assert.ok(SCENE.includes('applyExteriorStencil(exteriorGroup)'), 'scene.js: stencil na otoczeniu w ensureExterior');
  assert.ok(SCENE.includes('syncExteriorPortal(scene, exteriorGroup)'), 'scene.js: synchronizacja portali w pętli renderu');
  assert.ok(SCENE.includes('stencilBuffer: true'), 'scene.js: render targety z buforem stencil (composer/BW)');
  assert.ok(/const composerRT = new THREE\.WebGLRenderTarget\(1, 1, \{ type: THREE\.HalfFloatType, samples: 4, stencilBuffer: true \}\)/.test(SCENE), 'composerRT ma stencilBuffer');
  assert.ok(/quadBwSceneRT = new THREE\.WebGLRenderTarget\(pw, ph, \{ type: THREE\.HalfFloatType, samples: 4, stencilBuffer: true \}\)/.test(SCENE), 'quadBwSceneRT ma stencilBuffer');
  assert.ok(SCENE.includes('const composerRT') && SCENE.split('\n').length < 5100, 'scene.js < 5100 linii');
  assert.ok(APP.split('\n').length < 5400, 'app.js < 5400 linii');
});
