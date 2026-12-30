// S356: narzędzie „Obróć" (rotate, jak w SketchUpie) — pierścienie X/Y/Z w środku bryły, snap 15°/90°/Alt,
// wpisywanie kąta (capture jak S350), undo/Esc, obrót grupy; kątomierz w Metrze (3 punkty, kąt w °).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as rg from '../../public/js/rotate-gizmo.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const INTERACT = readInteractionSrc();
const APP = readAppSrc();
const CMD = read('public/js/app-command.js');
const HTML = read('public/index.html');
const SW = read('public/sw.js');
const FLOAT = read('public/js/float-menu.js');
const PROFILES = read('public/js/profiles.js');

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps == null ? 1e-6 : eps), (msg || '') + ': ' + a + ' ≈ ' + b);

function mkPanel(over) {
  const el = store.newPanel(Object.assign({ name: 'Bok', width: 600, height: 400, thickness: 18 }, over || {}));
  el.transform = Object.assign({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }, (over && over.transform) || {});
  return el;
}

test('S356: pierścienie obrotu — 3 osie X/Y/Z (czerwony/zielony/niebieski), środek bryły, płaskie meshe do raycastu', () => {
  const el = mkPanel({ width: 600, height: 400, thickness: 18, transform: { x: 100, y: 200, z: 50 } });
  const info = rg.rotateTargetInfo(el, [el], false);
  assert.ok(info && info.members.length === 1 && !info.group);
  near(info.center.x, 100); near(info.center.y, 200); near(info.center.z, 50);
  assert.ok(info.radius >= rg.ROTATE_MIN_RADIUS && info.radius <= rg.ROTATE_MAX_RADIUS);
  near(info.radius, rg.elementRotateRadius(el), 1e-9);

  const giz = rg.createRotateGizmo(info.center, info.radius, { elId: el.id });
  assert.equal(giz.group.name, 'rotate-gizmo');
  assert.equal(giz.meshes.length, 3, 'trzy pierścienie');
  assert.deepEqual(giz.specs.map((s) => s.axis), ['x', 'y', 'z']);
  assert.notEqual(rg.ROTATE_AXIS_COLORS.x, rg.ROTATE_AXIS_COLORS.y);
  assert.notEqual(rg.ROTATE_AXIS_COLORS.y, rg.ROTATE_AXIS_COLORS.z);
  const Z = new THREE.Vector3(0, 0, 1);
  giz.meshes.forEach((m) => {
    assert.equal(m.geometry.type, 'TorusGeometry');
    assert.equal(m.userData.rotateHandle, true);
    assert.ok(['x', 'y', 'z'].includes(m.userData.rotateAxis));
    assert.equal(m.userData.rotateEl, el.id);
    assert.equal(m.userData.rotateBaseColor, rg.ROTATE_AXIS_COLORS[m.userData.rotateAxis]);
    assert.equal(m.material.depthTest, false, 'rysowane nad bryłą');
    assert.ok(m.renderOrder >= 2500);
    near(m.position.x, 100, 1e-6); near(m.position.y, 200, 1e-6); near(m.position.z, 50, 1e-6);
    // oś pierścienia (normalna torusa = lokalne Z obrócone quatem) zgadza się z osią
    const n = Z.clone().applyQuaternion(m.quaternion);
    const ax = rg.rotateAxisVec(m.userData.rotateAxis);
    near(n.dot(ax), 1, 1e-6, 'normalna pierścienia ' + m.userData.rotateAxis);
  });
  // różne promienie/geometrie niszowe: mała płyta nadal ma sensowny promień
  assert.ok(rg.elementRotateRadius(mkPanel({ width: 80, height: 60, thickness: 18 })) >= rg.ROTATE_MIN_RADIUS);
  assert.equal(rg.rotateTargetInfo({ type: 'confirmat', transform: {} }, [], false), null, 'łącznik nie jest celem obrotu');
});

test('S356: cel obrotu — pojedynczy element vs cała grupa (groupId + pickedGroup), środek z bryły grupy', () => {
  const a = mkPanel({ width: 200, height: 100, thickness: 18, transform: { x: -400, y: 0, z: 0 } });
  const b = mkPanel({ width: 200, height: 100, thickness: 18, transform: { x: 400, y: 0, z: 0 } });
  a.groupId = 'g1'; b.groupId = 'g1';
  const single = rg.rotateTargetInfo(a, [a, b], false);
  assert.equal(single.members.length, 1);
  assert.equal(single.group, false);
  near(single.center.x, -400);
  const grp = rg.rotateTargetInfo(a, [a, b], true);
  assert.equal(grp.members.length, 2, 'cała grupa');
  assert.equal(grp.group, true);
  near(grp.center.x, 0, 1e-6); near(grp.center.y, 0, 1e-6); near(grp.center.z, 0, 1e-6);
  assert.ok(grp.radius >= 400, 'pierścień otacza grupę: ' + grp.radius);
});

test('S356: obrót elementu wokół osi świata — kwaternion/Euler XYZ, 90° w X/Y/Z, orig bez kumulacji', () => {
  const el = mkPanel();
  rg.applyElementRotation(el, 'z', Math.PI / 2);
  near(el.transform.rz, Math.PI / 2, 1e-9);
  near(el.transform.rx, 0, 1e-9); near(el.transform.ry, 0, 1e-9);
  let q = rg.quatFromTransform(el.transform);
  let v = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  near(v.x, 0, 1e-9); near(v.y, 1, 1e-9); // lokalne +X → światowe +Y

  const ex = mkPanel();
  rg.applyElementRotation(ex, 'x', Math.PI / 2);
  q = rg.quatFromTransform(ex.transform);
  v = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  near(v.z, 1, 1e-9); near(v.y, 0, 1e-9); // +Y → +Z

  // obrót wokół Y o 90° dwa razy = 180° (kwaternion)
  const ey = mkPanel({ transform: { ry: Math.PI / 2 } });
  const orig = { rx: 0, ry: Math.PI / 2, rz: 0 };
  rg.applyElementRotation(ey, 'y', Math.PI / 2, orig);
  q = rg.quatFromTransform(ey.transform);
  v = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  near(v.x, -1, 1e-9); near(v.z, 0, 1e-9);

  // kąt 0 z orig przywraca stan początkowy (Esc/anulowanie)
  const ez = mkPanel({ transform: { rx: 0.3, ry: -0.2, rz: 0.1 } });
  const keep = { rx: 0.3, ry: -0.2, rz: 0.1 };
  rg.applyElementRotation(ez, 'x', 1.1, keep);
  rg.applyElementRotation(ez, 'x', 0, keep);
  near(ez.transform.rx, 0.3, 1e-9);
  near(ez.transform.ry, -0.2, 1e-9);
  near(ez.transform.rz, 0.1, 1e-9);
});

test('S356: obrót grupy — pozycje wokół wspólnego środka i orientacje członków (Z 90°, Y 45°)', () => {
  const a = mkPanel({ width: 100, height: 100, thickness: 18, transform: { x: -300, y: 0, z: 0 } });
  const b = mkPanel({ width: 100, height: 100, thickness: 18, transform: { x: 300, y: 0, z: 0 } });
  a.id = 'a'; b.id = 'b';
  a.groupId = 'g'; b.groupId = 'g';
  const members = [a, b];
  const origs = { a: { x: -300, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }, b: { x: 300, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  const pivot = { x: 0, y: 0, z: 0 };
  assert.equal(rg.applyGroupRotation(members, 'z', Math.PI / 2, origs, pivot), true);
  near(a.transform.x, 0, 1e-6); near(a.transform.y, -300, 1e-6); // (x,y) → (-y,x): (-300,0) → (0,-300)
  near(b.transform.x, 0, 1e-6); near(b.transform.y, 300, 1e-6);
  near(Math.hypot(a.transform.x, a.transform.y), 300, 1e-6, 'odległość od środka zachowana');
  near(a.transform.rz, Math.PI / 2, 1e-9); near(b.transform.rz, Math.PI / 2, 1e-9);

  const c = mkPanel({ width: 100, height: 100, thickness: 18, transform: { x: 100, y: 0, z: 0 } });
  const origs2 = { c: { x: 100, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  rg.applyGroupRotation([c], 'y', Math.PI / 4, origs2, pivot);
  near(c.transform.x, 100 * Math.SQRT1_2, 1e-6);
  near(c.transform.z, -100 * Math.SQRT1_2, 1e-6);
  near(c.transform.y, 0, 1e-6);
});

test('S356: snap kąta — domyślnie 15°, Shift 90°, Alt swobodnie 0,1°; wpisywanie liczby', () => {
  assert.equal(rg.quantizeRotateDeg(43), 45);
  assert.equal(rg.quantizeRotateDeg(7), 0);
  assert.equal(rg.quantizeRotateDeg(8), 15);
  assert.equal(rg.quantizeRotateDeg(-8), -15);
  assert.equal(rg.quantizeRotateDeg(97), 90);
  assert.equal(rg.quantizeRotateDeg(100, { shiftKey: true }), 90);
  assert.equal(rg.quantizeRotateDeg(140, { shiftKey: true }), 180);
  assert.equal(rg.quantizeRotateDeg(43, { altKey: true }), 43);
  assert.equal(rg.quantizeRotateDeg(43.14, { altKey: true }), 43.1);
  assert.ok(Object.is(rg.quantizeRotateDeg(-1), 0), 'bez -0');

  assert.equal(rg.parseRotateDeg('45'), 45);
  assert.equal(rg.parseRotateDeg('45,5'), 45.5);
  assert.equal(rg.parseRotateDeg(' -30° '), -30);
  assert.equal(rg.parseRotateDeg('+12.5'), 12.5);
  assert.equal(rg.parseRotateDeg('abc'), null);
  assert.equal(rg.parseRotateDeg(''), null);
  assert.equal(rg.parseRotateDeg('.'), null);
  assert.equal(rg.formatRotateDeg(45), '45°');
  assert.equal(rg.formatRotateDeg(45.5), '45.5°');
  assert.equal(rg.formatRotateDeg(-90), '-90°');
  assert.equal(rg.formatRotateDeg(45.04), '45°');
});

test('S356: klawisze wpisywania kąta (typedRotateKey) — cyfry, kropka, Backspace, Enter, Esc, X/R przechwycone', () => {
  let t = '';
  const press = (k) => { const r = rg.typedRotateKey(t, k); if (r && r.action === 'input') t = r.typed; return r; };
  assert.equal(press('4').typed, '4');
  assert.equal(press('5').typed, '45');
  assert.equal(press('.').typed, '45.');
  assert.equal(press('5').typed, '45.5');
  assert.equal(press('Backspace').typed, '45.');
  assert.equal(press(',').typed, '45.', 'przecinek po kropce ignorowany');
  t = '45';
  const c = rg.typedRotateKey(t, ',');
  assert.equal(c.typed, '45.');
  assert.equal(rg.typedRotateKey('', ',').typed, '', 'przecinek bez cyfr nie robi z przodu kropki');
  const enter = rg.typedRotateKey('45.5', 'Enter');
  assert.equal(enter.action, 'apply');
  assert.equal(enter.value, 45.5);
  assert.equal(rg.typedRotateKey('', 'Enter').action, 'noop');
  assert.equal(rg.typedRotateKey('.', 'Enter').action, 'noop');
  assert.equal(rg.typedRotateKey('45', 'Escape').action, 'cancel');
  assert.equal(rg.typedRotateKey('45', 'x').action, 'swallow');
  assert.equal(rg.typedRotateKey('45', 'R').action, 'swallow');
  assert.equal(rg.typedRotateKey('45', 'Shift'), null);
});

test('S356: promień i kąt na pierścieniu — signedAngleAroundAxis, rayHitOnAxisPlane, dragRotateAngleRad', () => {
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  near(rg.signedAngleAroundAxis(X, Y, 'z'), Math.PI / 2, 1e-9);
  near(rg.signedAngleAroundAxis(Y, X, 'z'), -Math.PI / 2, 1e-9);
  near(rg.signedAngleAroundAxis(Y, Z, 'x'), Math.PI / 2, 1e-9);
  near(rg.signedAngleAroundAxis(Z, X, 'y'), Math.PI / 2, 1e-9);
  near(rg.signedAngleAroundAxis(X, X, 'z'), 0, 1e-9);

  const rayZ = new THREE.Ray(new THREE.Vector3(100, 0, 500), new THREE.Vector3(0, 0, -1));
  const hz = rg.rayHitOnAxisPlane(rayZ, new THREE.Vector3(0, 0, 0), 'z');
  assert.ok(hz);
  near(hz.x, 100, 1e-6); near(hz.y, 0, 1e-6); near(hz.z, 0, 1e-6);
  const rayX = new THREE.Ray(new THREE.Vector3(200, 50, 0), new THREE.Vector3(-1, 0, 0));
  const hx = rg.rayHitOnAxisPlane(rayX, new THREE.Vector3(0, 0, 0), 'x');
  assert.ok(hx);
  near(hx.x, 0, 1e-6); near(hx.y, 50, 1e-6);
  // promień równoległy do płaszczyzny → brak trafienia
  const rayPar = new THREE.Ray(new THREE.Vector3(0, 0, 100), new THREE.Vector3(1, 0, 0));
  assert.equal(rg.rayHitOnAxisPlane(rayPar, new THREE.Vector3(0, 0, 0), 'z'), null);

  // start na +X, kursor na +Y, oś Z → +90°
  const rayStart = new THREE.Ray(new THREE.Vector3(100, 0, 500), new THREE.Vector3(0, 0, -1));
  const rayCur = new THREE.Ray(new THREE.Vector3(0, 100, 500), new THREE.Vector3(0, 0, -1));
  near(rg.dragRotateAngleRad(rayCur, new THREE.Vector3(0, 0, 0), 'z', new THREE.Vector3(100, 0, 0)), Math.PI / 2, 1e-9);
  near(rg.dragRotateAngleRad(rayStart, new THREE.Vector3(0, 0, 0), 'z', new THREE.Vector3(100, 0, 0)), 0, 1e-9);
});

test('S356: kątomierz — kąt w wierzchołku z 3 punktów (0–180°), format etykiety', () => {
  const v = { x: 0, y: 0, z: 0 };
  near(rg.angleAtVertexDeg(v, { x: 100, y: 0, z: 0 }, { x: 0, y: 100, z: 0 }), 90, 1e-9);
  near(rg.angleAtVertexDeg(v, { x: 1, y: 0, z: 0 }, { x: 1, y: 1, z: 0 }), 45, 1e-9);
  near(rg.angleAtVertexDeg(v, { x: 1, y: 0, z: 0 }, { x: -1, y: 0, z: 0 }), 180, 1e-9);
  near(rg.angleAtVertexDeg({ x: 5, y: 5, z: 5 }, { x: 5, y: 10, z: 5 }, { x: 10, y: 5, z: 5 }), 90, 1e-9);
  assert.equal(rg.angleAtVertexDeg(v, v, { x: 1, y: 0, z: 0 }), null, 'zerowe ramię');
  assert.equal(rg.angleAtVertexDeg(null, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), null);
  assert.equal(rg.formatAngleDeg(45), '45.0°');
  assert.equal(rg.formatAngleDeg(89.96), '90.0°');
  assert.equal(rg.formatAngleDeg(null), '—');
});

test('S356: źródła — narzędzie Obróć (R) + kątomierz w Metrze, i18n PL/EN, sw.js i limity linii', () => {
  store.setTool('rotate');
  assert.equal(store.tool, 'rotate');
  store.setTool('move');

  // scene.js: pierścienie w updateHandles (tylko rotate + gizmoAllowedInMode)
  assert.ok(SCENE.includes("from './rotate-gizmo.js'"), 'import rotate-gizmo w scene.js');
  assert.match(SCENE, /if \(store\.tool === 'rotate' && gizmoOk\) \{[\s\S]*?createRotateGizmo\(info\.center, info\.radius, \{ elId: el\.id \}\)/);
  // interaction.js: przeciąganie pierścienia, dymek, wpisywanie kąta (capture), Esc/anulowanie
  for (const fn of ['pickRotateHandle', 'updateRotateHover', 'updateRotateBubble', 'applyRotateAngle', 'startRotateDrag', 'handleRotateMove', 'applyTypedRotate', 'cancelRotateDrag']) {
    assert.ok(INTERACT.includes('function ' + fn + '('), 'interaction.js: ' + fn);
  }
  assert.match(INTERACT, /rayHitOnAxisPlane\(raycaster\.ray, center, axis\)/);
  assert.match(INTERACT, /quantizeRotateDeg\(rawDeg, \{ shiftKey: e\.shiftKey, altKey: e\.altKey \}\)/);
  assert.match(INTERACT, /store\.pushUndo\(i18nText\('rotate\.undo'\)\)/);
  const rk = INTERACT.indexOf("// S356: Obróć — wpisywanie kąta w trakcie przeciągania");
  assert.ok(rk > 0, 'keydown Obróć znaleziony');
  const rkEnd = INTERACT.indexOf('}, true);', rk);
  const rkSrc = INTERACT.slice(rk, rkEnd + 10);
  assert.match(rkSrc, /if \(!rotate\) return;/);
  assert.match(rkSrc, /const swallow = \(\) => \{ e\.preventDefault\(\); if \(typeof e\.stopImmediatePropagation === 'function'\) e\.stopImmediatePropagation\(\); \};/);
  assert.match(rkSrc, /const res = typedRotateKey\(rotate\.typed, e\.key\);/);
  assert.match(rkSrc, /if \(res\.action === 'cancel'\) \{ cancelRotateDrag\(\); swallow\(\); return; \}/);
  assert.match(rkSrc, /applyTypedRotate\(res\.value\);/);
  assert.match(rkSrc, /}, true\);/, 'capture + stopImmediatePropagation');
  assert.ok(!/applyWorkMode|setToolUI/.test(rkSrc), 'wpisywanie kąta nie zmienia trybu/narzędzia');
  // kątomierz w Metrze
  assert.match(INTERACT, /export function toggleMeasureMode\(\)/);
  assert.match(INTERACT, /measureMode === 'angle'/);
  assert.match(INTERACT, /showAngleVisual\(measure\.v, measure\.a, measure\.b, v\.cam\)/);
  assert.match(INTERACT, /formatAngleDeg\(deg\)/);
  // app.js: menu Narzędzie, skrót R (Shift+R = 90°), A = kąt w Metrze
  assert.match(APP, /rotate: \{ icon: '🔄', key: 'tool\.rotate' \}/);
  assert.match(APP, /if \(\$\('tool-rotate'\)\) \$\('tool-rotate'\)\.onclick = \(\) => setToolUI\('rotate'\);/);
  assert.match(APP, /if \(e\.code === 'KeyR' && e\.shiftKey\) \{ e\.preventDefault\(\); interaction\.rotateSelected\('z'\); return; \}/);
  assert.match(APP, /const toolByKey = \{ KeyV: 'move', KeyX: 'resize', KeyR: 'rotate', KeyP: 'pencil', KeyM: 'measure' \};/);
  assert.match(APP, /if \(store\.tool === 'measure' && e\.code === 'KeyA' && !e\.shiftKey\)/);
  assert.match(APP, /if \(scene\.updateHandles\) scene\.updateHandles\(\); \/\/ S356/);
  // index.html: przycisk w menu Narzędzie
  assert.match(HTML, /<button id="tool-rotate" class="tool-item"[^>]*title="Obróć \(R\)"[^>]*>[\s\S]*?data-i18n="tool\.rotate">Obróć<\/span>/);
  // linia komend: tool rotate
  assert.match(CMD, /\['move', 'resize', 'rotate', 'pencil', 'measure', 'guide'\]/);
  assert.match(CMD, /'tool-rotate'/);
  assert.match(FLOAT, /'tool-rotate': 'R'/);
  assert.ok((PROFILES.match(/tool-rotate/g) || []).length >= 3, 'profile ukrywają rotate tak jak resize');
  assert.ok(SW.includes('./js/rotate-gizmo.js'), 'sw.js: rotate-gizmo.js w pre-cache');

  const parity = i18n.checkI18nParity();
  assert.equal(parity.ok, true, 'parytet PL/EN');
  for (const lang of ['pl', 'en']) {
    i18n.setLang(lang);
    for (const k of ['tool.rotate', 'tool.desc.rotate', 'tool.rotateHint', 'rotate.axis', 'rotate.undo', 'rotate.typedPrefix', 'rotate.typedHint', 'rotate.hint', 'measure.mode.dist', 'measure.mode.angle', 'measure.hint.dist', 'measure.hint.angleVertex', 'measure.hint.angleArm', 'measure.hint.angleDone', 'measure.angle']) {
      const v = i18n.t(k);
      assert.ok(v && v !== k, lang + ': klucz ' + k);
    }
    assert.match(i18n.t('rotate.hint'), /Shift/);
    assert.match(i18n.t('rotate.hint'), /Alt/);
  }
  i18n.setLang('pl');
  assert.equal(i18n.t('tool.rotate'), 'Obróć');
  assert.equal(i18n.t('rotate.undo'), 'Obrót');
  i18n.setLang('en');
  assert.equal(i18n.t('tool.rotate'), 'Rotate');
  assert.equal(i18n.t('rotate.undo'), 'Rotation');
  i18n.setLang('pl');

  const appLines = APP.split(/\r?\n/).length, sceneLines = SCENE.split(/\r?\n/).length;
  assert.ok(appLines < 5400, 'app.js < 5400 (jest ' + appLines + ')');
  assert.ok(sceneLines < 5450, 'scene.js < 5450 (jest ' + sceneLines + ')');
});
