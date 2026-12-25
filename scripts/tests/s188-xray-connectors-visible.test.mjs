// S188: w trybie X-ray konfirmaty i mimośrody (Minifix) są wyraźnie widoczne —
// jaskrawe materiały MeshBasicMaterial (bez cieniowania), depthTest:false, wysoki renderOrder,
// lekkie powiększenie tylko w X-ray; normalny tryb i geometria (S178/S179) bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as pricing from '../../public/js/pricing.js';
import * as i18n from '../../public/js/i18n.js';
import { resetStore, resetStorage } from './helpers.mjs';
import {
  XRAY_CONN_COLORS, XRAY_CONN_RENDER_ORDER, XRAY_CONN_SCALE, xrayConnectorMaterial
} from '../../public/js/scene-materials.js';

const ROOT = new URL('../../', import.meta.url);

function cabinet(over) {
  resetStore(store);
  resetStorage();
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  templates.applyTemplate('szafka', Object.assign({
    width: 800, height: 720, depth: 560, shelfCount: 1, doors: 1, drawers: 0,
    topOverlap: 'top', connectionTop: 'eccentric', connectionBottom: 'confirmat'
  }, over || {}));
  return store.state.elements;
}

function hexToRgb(hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}
function isBright(hex) {
  const [r, g, b] = hexToRgb(hex);
  return Math.max(r, g, b) > 180 && (Math.max(r, g, b) - Math.min(r, g, b)) > 80;
}
function meshesOf(g) {
  const out = [];
  g.traverse((o) => { if (o.isMesh && !o.userData.isConnHole) out.push(o); });
  return out;
}

test('S188: kolory i materiał X-ray łączników — jaskrawe, bez cieniowania, na wierzchu', () => {
  for (const k of ['confirmat', 'eccentric', 'through', 'dowel']) {
    assert.ok(isBright(XRAY_CONN_COLORS[k]), 'jaskrawy kolor ' + k + ': #' + XRAY_CONN_COLORS[k].toString(16));
  }
  assert.notEqual(XRAY_CONN_COLORS.confirmat, XRAY_CONN_COLORS.eccentric, 'konfirmat i mimośród mają różne kolory');
  assert.notEqual(XRAY_CONN_COLORS.eccentric, XRAY_CONN_COLORS.dowel, 'tarcza i kołki mają różne kolory');
  assert.ok(XRAY_CONN_RENDER_ORDER >= 50, 'renderOrder ponad płyty (linie X-ray mają 4)');
  const m = xrayConnectorMaterial('confirmat');
  assert.ok(m.isMeshBasicMaterial, 'bez cieniowania (MeshBasicMaterial)');
  assert.equal(m.depthTest, false, 'widoczny przez płyty (depthTest:false)');
  assert.equal(m.depthWrite, false, 'nie zasłania innych łączników');
  assert.equal(m.transparent, true, 'w przezroczystym przebiegu (rysowany po płytach)');
  assert.equal(m.opacity, 1, 'pełna widoczność');
  assert.equal(m.toneMapped, false, 'kolor nie szarzeje od tone mappingu');
  assert.equal(m.userData.isXrayConn, true, 'oznaczony materiał X-ray');
  assert.equal(m.userData.xrayKind, 'confirmat');
});

test('S188: X-ray — konfirmat i mimośród w scenie jaskrawe, z depthTest:false i renderOrder', async () => {
  const els = cabinet();
  const sc = await import('../../public/js/scene.js');
  const conf = els.find((e) => e.type === 'confirmat');
  const ecc = els.find((e) => e.type === 'eccentric');
  assert.ok(conf && ecc, 'szafka ma konfirmat i mimośród');

  // normalny tryb — bez zmian (S178/S179)
  store.setXray(false);
  const gNorm = sc.elementGroup(conf);
  const normMeshes = meshesOf(gNorm);
  const headNorm = normMeshes.find((x) => x.userData.isConfirmatHead);
  assert.ok(headNorm.material.isMeshStandardMaterial, 'normalnie stalowy PBR');
  assert.ok(Math.abs(headNorm.material.metalness - 0.8) < 1e-6, 'S179: metalness 0.8');
  assert.equal(headNorm.renderOrder, 0, 'normalnie domyślny renderOrder');
  assert.ok(Math.abs(headNorm.scale.x - 1) < 1e-9, 'normalnie skala 1');
  const headGeo = headNorm.geometry.parameters;

  store.setXray(true);
  const gConf = sc.elementGroup(conf);
  const confMeshes = meshesOf(gConf);
  assert.equal(confMeshes.length, normMeshes.length, 'geometria konfirmatu bez zmian (tyle samo meshy)');
  const head = confMeshes.find((x) => x.userData.isConfirmatHead);
  assert.ok(head, 'łeb konfirmatu w X-ray');
  assert.deepEqual(head.geometry.parameters, headGeo, 'geometria łba bez zmian (S179)');
  assert.ok(gConf.userData.isXrayConnector, 'grupa oznaczona jako łącznik X-ray');
  for (const mesh of confMeshes) {
    assert.ok(mesh.material.isMeshBasicMaterial, 'X-ray: materiał bez cieniowania');
    assert.equal(mesh.material.depthTest, false, 'X-ray: depthTest:false');
    assert.equal(mesh.material.depthWrite, false, 'X-ray: depthWrite:false');
    assert.equal(mesh.material.opacity, 1, 'X-ray: opacity 1');
    assert.equal(mesh.material.toneMapped, false, 'X-ray: kolor bez tone mappingu');
    assert.equal(mesh.material.color.getHex(), XRAY_CONN_COLORS.confirmat, 'konfirmat pomarańczowo-czerwony');
    assert.equal(mesh.renderOrder, XRAY_CONN_RENDER_ORDER, 'X-ray: renderOrder na wierzchu');
    assert.ok(mesh.scale.x > 1.2 && mesh.scale.x < 1.5, 'X-ray: lekkie powiększenie: ' + mesh.scale.x);
    assert.equal(mesh.castShadow, false, 'X-ray: bez cienia');
  }

  // mimośród: tarcza niebieska, kołki zielone (żaden nie jest szary jak wcześniej)
  const gEcc = sc.elementGroup(ecc);
  const eccMeshes = meshesOf(gEcc);
  assert.ok(eccMeshes.length > 5, 'mimośród ma tarczę, śrubę, tuleję, kołnierz, kołki');
  const dowels = eccMeshes.filter((x) => x.userData.isDowel);
  assert.equal(dowels.length, 2, '2 kołki mimośrodu');
  assert.ok(dowels.every((x) => x.material.color.getHex() === XRAY_CONN_COLORS.dowel), 'kołki jaskrawozielone w X-ray');
  const others = eccMeshes.filter((x) => !x.userData.isDowel);
  assert.ok(others.length >= 3, 'tarcza/śruba/tuleja');
  assert.ok(others.every((x) => x.material.color.getHex() === XRAY_CONN_COLORS.eccentric), 'mimośród niebieski w X-ray');
  for (const mesh of eccMeshes) {
    assert.ok(mesh.material.isMeshBasicMaterial, 'mimośród X-ray: bez cieniowania');
    assert.equal(mesh.material.depthTest, false, 'mimośród X-ray: depthTest:false');
    assert.equal(mesh.renderOrder, XRAY_CONN_RENDER_ORDER, 'mimośród X-ray: renderOrder');
    assert.ok(mesh.scale.x > 1.2, 'mimośród X-ray: powiększony');
  }
  assert.notEqual(confMeshes[0].material.color.getHex(), others[0].material.color.getHex(), 'konfirmat i mimośród różne kolory');

  // normalny tryb po X-ray wraca do PBR (buildScene przebudowuje grupy)
  store.setXray(false);
  const gBack = sc.elementGroup(conf);
  const headBack = meshesOf(gBack).find((x) => x.userData.isConfirmatHead);
  assert.ok(headBack.material.isMeshStandardMaterial, 'po X-ray wraca stalowy PBR');
  assert.ok(Math.abs(headBack.scale.x - 1) < 1e-9, 'po X-ray skala 1');
  assert.equal(headBack.renderOrder, 0, 'po X-ray renderOrder 0');

  // źródło sceny: styl X-ray tylko gdy store.xray i typ łącznika, nie w VR/ikonach
  const sceneSrc = fs.readFileSync(new URL('public/js/scene.js', ROOT), 'utf8');
  assert.match(sceneSrc, /if \(store\.xray && !vrMode && !iconMode && isConnType\(el\.type\)\)/, 'guard X-ray łączników w elementGroup');
  assert.match(sceneSrc, /o\.material = xrayConnectorMaterial\(/, 'scene używa wspólnego materiału X-ray');
  assert.match(sceneSrc, /o\.renderOrder = XRAY_CONN_RENDER_ORDER/, 'scene ustawia renderOrder');
});

test('S188: Szczegóły mebla — X-ray podglądu podmienia łączniki na jaskrawe i przywraca oryginał', () => {
  const fd = fs.readFileSync(new URL('public/js/furniture-detail.js', ROOT), 'utf8');
  assert.match(fd, /import \{ xrayConnectorMaterial, XRAY_CONN_SCALE \} from '\.\/scene-materials\.js'/, 'import materiałów X-ray');
  assert.match(fd, /m\.material = xrayConnMat\(/, 'podmiana materiału łączników w X-ray');
  assert.match(fd, /m\.renderOrder = 1100/, 'renderOrder nad płytami/liniami podglądu (950)');
  assert.match(fd, /m\.scale\.setScalar\(en\.anchor\.scale\.x \* XRAY_CONN_SCALE\)/, 'powiększenie tylko w X-ray');
  assert.match(fd, /state\.applyConnectorLook\(\);/, 'applyXray/applyConnectors wołają wspólny wygląd');
  assert.match(fd, /state\.xrayOn = !!on;/, 'stan X-ray podglądu');
  assert.match(fd, /m\.material = m\.userData\.fdOrigMat;/, 'powrót do oryginalnego materiału');
});
