// S284: refaktor public/js/scene.js faza 2 — kolejne moduly pomocnicze (bez zmian zachowania).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const JS = path.join(ROOT, 'public', 'js');
const read = (f) => fs.readFileSync(path.join(JS, f), 'utf8');
const SCENE = read('scene.js');

const MODULES = [
  { file: 'scene-room-sketch.js', exports: ['buildRoomSketch'] },
  { file: 'scene-camera-collision.js', exports: ['roomBox', 'openDoorGap', 'clampCameraY', 'collideCameraWalls'] },
  { file: 'scene-env-helpers.js', exports: ['buildStudioEnv'] },
  { file: 'scene-connector-helpers.js', exports: ['connectorInPanel', 'computeConnectorAttachments'] },
  { file: 'scene-pending-holes.js', exports: ['createPendingPanelHoles'] },
  { file: 'scene-wall-pick.js', exports: ['pickWallHangSpot'] },
  { file: 'scene-hinge-helpers.js', exports: ['getHingeEnv', 'refreshMirrorTextures', 'enhanceHingeMaterials'] },
  { file: 'scene-layer-helpers.js', exports: ['applyLayerVisibility'] },
  { file: 'scene-axes.js', exports: ['makeAxesGroup', 'positionAxesGroup', 'makeGridHelper'] },
  { file: 'scene-camera-helpers.js', exports: ['focusElement', 'elementAnchor'] },
  { file: 'scene-dims.js', exports: ['solidBox', 'furnitureDimsVisible'] }
];

test('S284: moduly fazy 2 istnieja i eksportuja przeniesione funkcje', () => {
  for (const m of MODULES) {
    const src = read(m.file);
    for (const fn of m.exports) {
      assert.match(src, new RegExp('export function ' + fn + '\\('), m.file + ': brak eksportu ' + fn);
    }
  }
});

test('S284: scene.js importuje faze 2 modulow', () => {
  for (const m of MODULES) {
    if (m.file === 'scene-camera-helpers.js' || m.file === 'scene-dims.js') continue;
    assert.ok(SCENE.includes("from './" + m.file + "'"), 'scene.js: brak importu ' + m.file);
  }
  assert.ok(SCENE.includes('focusElement as focusElementImpl'), 'scene.js: brak importu focusElement');
  assert.ok(SCENE.includes('elementAnchor as elementAnchorImpl'), 'scene.js: brak importu elementAnchor');
  assert.ok(SCENE.includes('solidBox'), 'scene.js: brak uzycia solidBox z scene-dims.js');
  assert.ok(SCENE.includes('furnitureDimsVisible'), 'scene.js: brak uzycia furnitureDimsVisible z scene-dims.js');
});

test('S284: stare definicje zniknely z scene.js (brak duplikatow)', () => {
  assert.ok(!/function roomBox\(/.test(SCENE));
  assert.ok(!/function collideCameraWalls\(/.test(SCENE));
  assert.ok(!/function buildStudioEnv\(/.test(SCENE));
  assert.ok(!/function connectorInPanel\(/.test(SCENE));
  assert.ok(!/function computeConnectorAttachments\(/.test(SCENE));
  assert.ok(!/function createPendingPanelHoles\(/.test(SCENE));
  assert.ok(!/function getHingeEnv\(/.test(SCENE));
  assert.ok(!/function enhanceHingeMaterials\(/.test(SCENE));
  assert.ok(!/function makeAxesGroup\(/.test(SCENE));
  assert.ok(!/function solidBox\(ids\)/.test(SCENE));
  assert.ok(!/function focusElement\(id\) \{\n  const g = elementGroups\.get\(id\);/.test(SCENE));
});

test('S284: funkcje wymagane przez testy S239 zostaly w scene.js', () => {
  assert.ok(SCENE.includes('function makeWallTileTexture(spec)'), 'makeWallTileTexture zostaje w scene.js');
  assert.ok(SCENE.includes('tileGridFor(sp)'), 'siatka plytek w 3D');
});

test('S284: scene.js spadl ponizej progu linii po fazie 2 (ponizej 5450; S301: walk TV dodal ~20 linii)', () => {
  const lines = SCENE.split(/\r?\n/).length;
  assert.ok(lines < 5450, 'scene.js ma ' + lines + ' linii (oczekiwano < 5450; przed faza 2: 5733)');
});

// S326: faza 3 refaktoru — kolejne moduly scene-*.js (bez zmian zachowania).
const PHASE3_MODULES = [
  { file: 'scene-view.js', exports: ['canRotateView', 'applyViewRotation', 'rotateView', 'rotateViewStep', 'snapViewToRightAngle', 'fitOrtho', 'dollyQuadPersp', 'setupQuadCameras', 'setViewImpl', 'frameIcon', 'hideHelpers', 'getCamState', 'setCamState', 'frameRoom'] },
  { file: 'scene-cat.js', exports: ['clearCatPathCache', 'catStateFor', 'disposeCatRig', 'catFloorObstacles', 'catPathFor'] },
  { file: 'scene-swing.js', exports: ['swingBoxFor', 'drawerMaxTravelFor'] },
  { file: 'scene-light-helpers.js', exports: ['isNightNow', 'raytraceEnvIntensity', 'setShareGrade'] },
  { file: 'scene-quality-helpers.js', exports: ['applyComposerSamples', 'refreshRenderStats'] },
  { file: 'scene-models.js', exports: ['ensureRenderModelsImpl'] },
  { file: 'scene-camera-move.js', exports: ['jump', 'panCamera'] }
];

test('S326: moduly fazy 3 istnieja i eksportuja przeniesione funkcje', () => {
  for (const m of PHASE3_MODULES) {
    const src = read(m.file);
    for (const fn of m.exports) {
      assert.match(src, new RegExp('export function ' + fn + '\\('), m.file + ': brak eksportu ' + fn);
    }
  }
});

test('S326: scene.js importuje moduly fazy 3', () => {
  for (const m of PHASE3_MODULES) {
    assert.ok(SCENE.includes("from './" + m.file + "'"), 'scene.js: brak importu ' + m.file);
  }
});

test('S326: stare definicje fazy 3 zniknely z scene.js (brak duplikatow)', () => {
  assert.ok(!/function isNightNow\(/.test(SCENE));
  assert.ok(!/function raytraceEnvIntensity\(/.test(SCENE));
  assert.ok(!/function applyViewRotation\(/.test(SCENE));
  assert.ok(!/function catStateFor\(/.test(SCENE));
  assert.ok(!/function disposeCatRig\(/.test(SCENE));
  assert.ok(!/function catFloorObstacles\(/.test(SCENE));
  assert.ok(!/function catPathFor\(/.test(SCENE));
  assert.ok(!/let jumpVel = 0/.test(SCENE));
});

test('S326: scene.js spadl ponizej progu linii po fazie 3 (ponizej 5100)', () => {
  const lines = SCENE.split(/\r?\n/).length;
  assert.ok(lines < 5100, 'scene.js ma ' + lines + ' linii (oczekiwano < 5100; przed faza 3: 5448)');
});
