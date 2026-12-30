// S522: WIDOK ZA OKNEM — zamiast geometrii (drzewa/płot/budynki „drzwiczki niskiej jakości”) statyczne, czyste tło 2D:
// proceduralna panorama 2048×512 (niebo + słońce/księżyc + sylwetki drzew i bloków + trawnik), wariant dzień i noc,
// cylinder 360° wokół pokoju (działa dla okna w każdym kierunku), podpięta w createExterior zamiast buildExteriorEnv.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as ext from '../../public/js/scene-exterior.js';
import * as portal from '../../public/js/exterior-portal.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const EXT_SRC = read('public/js/scene-exterior.js');
const SCENE = read('public/js/scene.js');
const lum = (hex) => { const n = parseInt(String(hex).replace('#', ''), 16); return ((n >> 16) & 255) * 0.2126 + ((n >> 8) & 255) * 0.7152 + (n & 255) * 0.0722; };

test('S522 (1): parametry tła — dzień i noc mają różne, czytelne palety; skyline deterministyczny', () => {
  const d = ext.backdropSpec(false), n = ext.backdropSpec(true);
  assert.equal(d.night, false); assert.equal(n.night, true);
  assert.equal(d.width, 2048); assert.equal(d.height, 512);
  assert.ok(d.horizonY > 0.45 && d.horizonY < 0.8, 'linia horyzontu ' + d.horizonY);
  assert.ok(lum(d.palette.skyTop) > lum(n.palette.skyTop) + 120, 'niebo dzienne dużo jaśniejsze od nocnego');
  assert.ok(lum(d.palette.skyMid) > lum(n.palette.skyMid) + 80);
  assert.ok(lum(d.palette.ground) > lum(n.palette.ground), 'trawnik dzienny jaśniejszy');
  assert.ok(n.palette.stars > 0, 'noc: gwiazdy'); assert.equal(d.palette.stars, 0, 'dzień: bez gwiazd');
  assert.notEqual(d.palette.sun, n.palette.sun, 'słońce (dzień) vs księżyc (noc)');
  // skyline: bloki i drzewa — deterministyczne, w kadrze [0..1]
  assert.equal(d.blocks.length, 14); assert.equal(d.trees.length, 26);
  assert.deepEqual(ext.backdropSpec(false), d, 'deterministyczne (te same wartości)');
  for (const b of d.blocks) assert.ok(b.x >= 0 && b.x <= 1 && b.w > 0 && b.w < 0.15 && b.h > 0.05 && b.h <= 0.32, 'blok w kadrze');
  for (const t of d.trees) assert.ok(t.x >= 0 && t.x <= 1 && t.r > 0 && t.r < 0.07 && t.h > 0.05 && t.h <= 0.25, 'drzewo w kadrze');
  assert.deepEqual(d.blocks, n.blocks, 'ten sam układ sylwetek dzień/noc');
  assert.equal(ext.EXTERIOR_BACKDROP.textureW, 2048);
  assert.ok(ext.EXTERIOR_BACKDROP.radius >= 15000, 'panorama daleko za pokojem (' + ext.EXTERIOR_BACKDROP.radius + ')');
  assert.ok(ext.EXTERIOR_BACKDROP.height >= 6000, 'panorama wysoka (ściany + niebo)');
});

test('S522 (2): tekstura panoramy — CanvasTexture 2048×512, dwa warianty (dzień/noc), bezpieczny fallback', () => {
  const day = ext.buildBackdropTexture(false);
  const night = ext.buildBackdropTexture(true);
  assert.ok(day && day.isTexture, 'tekstura dzienna');
  assert.ok(night && night.isTexture, 'tekstura nocna');
  assert.notEqual(day, night, 'osobne tekstury dzień/noc');
  assert.equal(day.userData.kind, 'day'); assert.equal(night.userData.kind, 'night');
  assert.equal(day.image.width, 2048); assert.equal(day.image.height, 512);
  assert.equal(day.wrapS, THREE.RepeatWrapping, 'zawijanie w poziomie (panorama 360°)');
  assert.equal(day.colorSpace, THREE.SRGBColorSpace);
  // brak document → null (bezpiecznie w środowiskach bez DOM)
  const prev = globalThis.document;
  globalThis.document = undefined;
  try { assert.equal(ext.buildBackdropTexture(false), null, 'brak DOM → null'); } finally { globalThis.document = prev; }
});

test('S522 (3): tło za oknem = jedna panorama 2D (cylinder od środka), bez geometrii drzew/płotu/budynków', () => {
  const g = ext.buildExteriorBackdrop({ width: 4500, depth: 3800 });
  assert.equal(g.name, 'exterior-env');
  assert.equal(g.userData.isExteriorBackdrop, true);
  assert.equal(g.children.length, 1, 'tylko jedna panorama (koniec z drzewami, krzewami, płotem i bryłami budynków)');
  const m = g.children[0];
  assert.ok(m.isMesh && m.userData.isExteriorBackdrop, 'mesh panoramy');
  assert.equal(m.geometry.type, 'CylinderGeometry');
  assert.equal(m.geometry.parameters.openEnded, true, 'otwarty cylinder (bez dekli)');
  assert.equal(m.geometry.parameters.radiusTop, ext.EXTERIOR_BACKDROP.radius);
  assert.equal(m.geometry.parameters.radiusBottom, ext.EXTERIOR_BACKDROP.radius);
  assert.equal(m.material.side, THREE.BackSide, 'widoczna od środka (z okna)');
  assert.equal(m.material.depthWrite, false);
  assert.equal(m.material.toneMapped, false);
  assert.equal(m.material.map, g.userData.extBackdrop.dayTexture, 'domyślnie dzień');
  assert.equal(m.position.y, ext.GROUND_Y + ext.EXTERIOR_BACKDROP.height / 2, 'panorama posadzona na gruncie (poziom podłogi)');
  assert.ok(m.position.y - ext.EXTERIOR_BACKDROP.height / 2 === ext.GROUND_Y);
  assert.ok(g.userData.extBackdrop.nightTexture, 'wariant nocny przygotowany');
  // createExterior: grunt + kopuła + panorama (3 dzieci), zero starej geometrii
  const ex = ext.createExterior({ add() {} }, { room: { width: 4500, depth: 3800 } });
  assert.equal(ex.group.children.length, 3, 'grunt + kopuła nieba + panorama (było: grunt + kopuła + >40 mesh-y drzew/płotu/budynków)');
  assert.ok(ex.group.children.some((c) => c.userData && c.userData.isExteriorGround), 'grunt zostaje');
  assert.ok(ex.group.children.some((c) => c.userData && c.userData.isExteriorSky), 'kopuła nieba zostaje');
  const env = ex.group.children.find((c) => c.name === 'exterior-env');
  assert.ok(env && env.userData.isExteriorBackdrop, 'nowa panorama zamiast geometrii');
  assert.ok(!EXT_SRC.slice(EXT_SRC.indexOf('export function createExterior')).includes('buildExteriorEnv('), 'createExterior nie woła już geometrii otoczenia');
  // dawny interfejs zostaje (kompatybilność testów/innych odbiorców), ale nie jest podpięty do sceny
  assert.equal(typeof ext.exteriorLayout, 'function');
  assert.equal(typeof ext.buildExteriorEnv, 'function');
  assert.equal(ext.exteriorLayout({ width: 4500, depth: 3800 }).trees.length, 12);
});

test('S522 (4): dzień/noc — applyExteriorNight podmienia obraz panoramy (i nadal barwi kopułę oraz grunt); kierunek okna bez znaczenia', () => {
  const ex = ext.createExterior({ add() {} }, { room: { width: 4500, depth: 3800 } });
  const env = ex.group.children.find((c) => c.name === 'exterior-env');
  const mesh = env.children[0], bd = env.userData.extBackdrop;
  ext.applyExteriorNight(ex.skyMat, ex.groundMat, true);
  assert.equal(ex.skyMat.color.getHex(), 0x2a3958, 'nocna kopuła nieba (jak dotąd)');
  assert.equal(ex.groundMat.color.getHex(), 0x1e2a22, 'nocny grunt (jak dotąd)');
  assert.equal(mesh.material.map, bd.nightTexture, 'noc: tekstura nocna panoramy');
  assert.equal(mesh.userData.night, true);
  assert.equal(mesh.material.color.getHex(), 0xc8d0e6, 'noc: przyciemnienie panoramy');
  ext.applyExteriorNight(ex.skyMat, ex.groundMat, false);
  assert.equal(mesh.material.map, bd.dayTexture, 'dzień: tekstura dzienna panoramy');
  assert.equal(mesh.userData.night, false);
  assert.equal(mesh.material.color.getHex(), 0xffffff, 'dzień: pełna jasność panoramy');
  assert.equal(ex.skyMat.color.getHex(), 0xffffff);
  assert.equal(ex.groundMat.color.getHex(), 0x829b6f);
  // bez podpiętego tła (stare wywołanie z samymi materiałami) — działa jak dotąd, bez błędu
  const plainSky = new THREE.MeshBasicMaterial(), plainGround = new THREE.MeshStandardMaterial();
  ext.applyExteriorNight(plainSky, plainGround, true);
  assert.equal(plainSky.color.getHex(), 0x2a3958);
  // panorama 360°: okno na dowolnej ścianie patrzy na to samo tło (brak zależności od kierunku okna)
  assert.match(read('public/js/exterior-backdrop.js'), /Panorama 360°/, 'komentarz: panorama 360° niezależna od kierunku okna');
  // scene.js: bez zmian wywołania (noc przełącza też panoramę przez skyMat.userData)
  assert.ok(SCENE.includes('applyExteriorNight(exteriorSkyMat, exteriorGroundMat, night)'), 'scene.js woła applyExteriorNight jak dotąd');
  assert.ok(SCENE.includes('createExterior(scene, { room: store.room, skyTexture: skyGradientTexture() })'));
});

test('S522 (5): maska stencil portali okien nadal obejmuje tło (panorama rysowana tylko przez okna)', () => {
  const ex = ext.createExterior({ add() {} }, { room: { width: 4000, depth: 3500 } });
  const n = portal.applyExteriorStencil(ex.group);
  assert.ok(n >= 3, 'stencil na gruncie, kopule i panoramie (' + n + ')');
  const env = ex.group.children.find((c) => c.name === 'exterior-env');
  const mat = env.children[0].material;
  assert.equal(mat.stencilWrite, true);
  assert.equal(mat.stencilFunc, THREE.EqualStencilFunc, 'tło widoczne tylko w obszarze okien (stencil Equal 1)');
  assert.equal(portal.exteriorStencilActive(ex.group), true);
});
