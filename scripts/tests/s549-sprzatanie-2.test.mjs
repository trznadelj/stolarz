// S549: sprzatanie fala 2 — usunieta tymczasowa Kuchnia w U (S241), martwe eksporty scene.js, mirror-probe.js,
// oraz zbedne eksporty w modulach 3D. Stare linki ?demo=kuchnia-u ida do Kuchni szawlowej (U).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resolveDemoTarget, parseDemoParams } from '../../public/js/demo-link.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const exists = (p) => fs.existsSync(new URL(p, ROOT));
const APP = read('public/app.js');
const DEMOS = read('public/js/app-demos.js');
const SCENE = read('public/js/scene.js');
const I18N = read('public/js/i18n.js');

test('S549: Kuchnia w U (S241) usunieta w calosci — pliki, karta, loader, ikona, test, i18n', () => {
  assert.equal(exists('public/js/demo-kuchnia-u.js'), false, 'brak demo-kuchnia-u.js');
  assert.equal(exists('public/icons/rooms/kuchnia-u.png'), false, 'brak ikony kuchnia-u.png');
  assert.equal(exists('scripts/tests/s241-kuchnia-u.test.mjs'), false, 'brak testu s241');
  assert.ok(!/buildKuchniaU|loadKuchniaUSample|kuchniaUBtn|demo-kuchnia-u/.test(APP), 'app.js bez S241');
  assert.ok(!/buildKuchniaU|loadKuchniaUSample|kuchniaUBtn|demo-kuchnia-u|btn-room-kuchnia-u/.test(DEMOS), 'app-demos.js bez S241');
  assert.ok(!/demo\.kuchniaU|pv\.kuchnia-u\.desc/.test(I18N), 'i18n bez kluczy kuchnia-u');
  assert.ok(!/demo-kuchnia-u|icons\/rooms\/kuchnia-u\.png/.test(read('public/js/i18n.js')));
  const share = read('public/js/app-share.js');
  assert.ok(!/loadKuchniaUSample|kuchnia-u/.test(share), 'app-share bez kuchnia-u');
  const pv = read('public/js/demo-preview.js');
  assert.ok(!/'kuchnia-u'/.test(pv), 'demo-preview bez kuchnia-u');
  const shot = read('public/js/shot-library.js');
  assert.ok(!/'kuchnia-u'/.test(shot), 'shot-library bez kuchnia-u');
  const cam = read('public/js/sample-camera.js');
  assert.ok(!/KUCHNIA_U|Kuchnia w U/.test(cam), 'sample-camera bez kuchnia-u');
  const icons = read('scripts/render-room-icons.mjs');
  assert.ok(!/'kuchnia-u'/.test(icons), 'render-room-icons bez kuchnia-u');
});

test('S549: stary link/slug ?demo=kuchnia-u przekierowany na Kuchnie szawlowa (U)', () => {
  const t = resolveDemoTarget('kuchnia-u', []);
  assert.ok(t, 'alias istnieje');
  assert.equal(t.kind, 'kuchnia-szawlowa');
  assert.match(t.name, /sza.*wiowa/i);
  const p = parseDemoParams('?demo=kuchnia-u&mode=prezentacja', []);
  assert.equal(p.slug, 'kuchnia-u');
  assert.equal(p.target.kind, 'kuchnia-szawlowa', 'stare linki dzialaja');
  assert.equal(resolveDemoTarget('kuchnia-szawlowa', []).kind, 'kuchnia-szawlowa', 'wlasny slug bez zmian');
});

test('S549: martwe eksporty scene.js usuniete (zapas limitu 5100)', () => {
  for (const n of ['walkSetCrouch', 'walkSetRun', 'walkLook', 'isRaytraceWarming', 'raytraceSamples', 'getRaytraceInfo', 'isShareBounceEnabled', 'getShareBounceGroup', 'getShadowPendingCount', 'debugQualitySample']) {
    assert.ok(!new RegExp('\\b' + n + '\\b').test(SCENE), 'usunieta funkcja ' + n);
  }
  const lines = SCENE.split('\n').length;
  assert.ok(lines < 5100, 'scene.js < 5100 linii (jest ' + lines + ')');
  assert.ok(lines <= 5085, 'zapas po s549 — scene.js ' + lines + ' linii');
  assert.ok(APP.split('\n').length < 5400, 'app.js < 5400 linii');
});

test('S549: mirror-probe.js usuniety razem z testem', () => {
  assert.equal(exists('public/js/mirror-probe.js'), false, 'brak mirror-probe.js');
  const t = read('scripts/tests/s275-lustro.test.mjs');
  assert.ok(!/mirror-probe|pickMirrorProbeTarget|shouldRefreshMirrorProbe/.test(t), 's275-lustro bez mirror-probe');
  assert.ok(t.includes('material lustra + planar reflection'), 'reszta testu lustra zostaje');
});

test('S549: zbedne eksporty w modulach 3D zdjete (nadal dzialaja wewnetrznie)', () => {
  for (const [f, n] of [
    ['public/js/interaction-core.js', 'getSnapIndicator'],
    ['public/js/lines.js', 'removeFaces'],
    ['public/js/lines-scene.js', 'getLinesGroup'],
    ['public/js/raytrace.js', 'isWarming'],
    ['public/js/raytrace.js', 'getPtSize'],
    ['public/js/raytrace.js', 'getSamplesPerFrame'],
    ['public/js/contact-shadow.js', 'contactShadowGroup'],
    ['public/js/scene-materials.js', 'handleMaterial'],
    ['public/js/move-gizmo.js', 'isMoveAxis']
  ]) {
    const src = read(f);
    assert.ok(!new RegExp('^export (?:async )?function ' + n + '\\b', 'm').test(src), f + ': ' + n + ' nieeksportowane');
  }
});
