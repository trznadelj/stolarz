// S266: tryb czarno-bialy (szkic techniczny) w widoku 4 kwadratow.
// Test statyczny: shader BwShader (czysty grayscale przy strength=1) + tor per kwadrant w renderQuad.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const SCENE = read('public/js/scene.js');
const BW = read('public/js/bw.js');

test('S266: BwShader przy strength=1 daje czysta skale szarosci (r=g=b)', () => {
  assert.match(BW, /strength:\s*\{\s*value:\s*1\.0\s*\}/, 'domyslne strength = 1.0');
  assert.match(BW, /vec3\s+bw\s*=\s*vec3\(v\);/, 'wynik to vec3(v) — rowne kanaly');
  assert.match(BW, /mix\(src,\s*bw,\s*clamp\(strength,\s*0\.0,\s*1\.0\)\)/, 'pelne mieszanie przy strength=1');
});

test('S266: renderQuad obsluguje bwMode — kazdy z 4 kwadratow przez tor B&W', () => {
  const start = SCENE.indexOf('function ensureQuadBwTargets');
  const end = SCENE.indexOf('export function renderFrame');
  assert.ok(start > 0 && end > start, 'wycinek renderQuad w scene.js');
  const quad = SCENE.slice(start, end);
  assert.match(quad, /const bwOn = !!store\.bwMode;/, 'renderQuad czyta store.bwMode');
  for (const cam of ['quadOrthos.top', 'quadOrthos.left', 'quadOrthos.front', 'perspCam']) {
    assert.ok(quad.indexOf(cam) >= 0, 'kamera kwadrantu w renderQuad: ' + cam);
  }
  assert.match(quad, /if \(bwOn\) \{[\s\S]*?for \(const v of views\) \{[\s\S]*?renderQuadViewBw\(v\.cam, pw, ph\);/,
    'w trybie B&W kazdy kwadrant renderowany przez renderQuadViewBw');
  assert.match(quad, /else \{[\s\S]*?renderer\.render\(scene, v\.cam\);/,
    'bez B&W zostaje dawny render kolorowy (bez regresji)');
});

test('S266: tor B&W kwadrantu = RenderTarget -> OutputPass -> BwShader na ekran (z texelSize kwadrantu)', () => {
  const start = SCENE.indexOf('function ensureQuadBwTargets');
  const end = SCENE.indexOf('function renderQuad()');
  const helpers = SCENE.slice(start, end);
  assert.match(helpers, /new THREE\.WebGLRenderTarget\(pw, ph, \{ type: THREE\.HalfFloatType, samples: 4(?:, stencilBuffer: true)? \}\)/, 'cel sceny w rozmiarze kwadrantu (S422: + stencilBuffer dla portali otoczenia)');
  assert.match(helpers, /quadBwOutputPass = new OutputPass\(\);/, 'OutputPass — tone mapping i sRGB jak w widoku pojedynczym');
  assert.match(helpers, /quadBwPass = new ShaderPass\(BwShader\);/, 'ShaderedPass z BwShader dla kwadrantu');
  assert.match(helpers, /quadBwPass\.uniforms\.texelSize\.value\.set\(1 \/ pw, 1 \/ ph\)/, 'texelSize per kwadrant');
  assert.match(helpers, /renderer\.setRenderTarget\(quadBwSceneRT\);\s*renderer\.render\(scene, cam\);/, 'scena do celu');
  assert.match(helpers, /quadBwOutputPass\.render\(renderer, quadBwLdrRT, quadBwSceneRT\);/, 'OutputPass do celu LDR');
  assert.match(helpers, /quadBwPass\.renderToScreen = true;\s*quadBwPass\.render\(renderer, null, quadBwLdrRT\);/, 'BwShader na ekran');
  assert.match(helpers, /quadBwSceneRT\.setSize\(pw, ph\);/, 'resize celow przy zmianie rozmiaru');
});

test('S266: w quad B&W biale tlo/papier i bez mgly, przywracane po renderze', () => {
  const start = SCENE.indexOf('function renderQuad()');
  const end = SCENE.indexOf('export function renderFrame');
  const quad = SCENE.slice(start, end);
  assert.match(quad, /if \(bwOn\) \{ scene\.background = new THREE\.Color\(0xffffff\); scene\.fog = null; \}/, 'papier jak w widoku pojedynczym');
  assert.match(quad, /if \(bwOn\) \{ scene\.background = oldBg; scene\.fog = oldFog; \}/, 'przywrocenie tla i mgly');
});

test('S266: widok pojedynczy bez regresji — composer nadal uzywa bwPass i bialego tla', () => {
  assert.match(SCENE, /const bwOn = !!store\.bwMode && !raytrace\.isActive\(\);/);
  assert.match(SCENE, /bwPass\.enabled = bwOn;/);
  assert.match(SCENE, /if \(bwOn\) \{ scene\.background = new THREE\.Color\(0xffffff\); scene\.fog = null; \}/);
  assert.match(SCENE, /if \(activeView === 'quad'\) \{ if \(bwPass\) bwPass\.enabled = false; renderQuad\(\); return; \}/,
    'quad nadal nie dubluje filtra przez composer');
});
