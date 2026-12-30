// S479: Follow Me — profil zamkniety z linii wyciagniety wzdluz prostej sciezki (prowadnica / linie), wynik = plyta poly.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as linesMod from '../../public/js/lines.js';
import * as followMe from '../../public/js/follow-me.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = read('public/app.js');
const HTML = read('public/index.html');
const CMD = read('public/js/app-command.js');
const LINES = read('public/js/interaction-lines.js');
const POINTER = read('public/js/interaction-pointer.js');

function fresh() {
  resetStore(store);
  i18n.setLang('pl');
  store.setSelectedSegment(null);
  store.setSelectedLineIds([]);
  store.setSelectedFaceId(null);
  store.setSelectedGuideIds([]);
  store.setSelectedGuideId(null);
  store.state.lines = [];
  store.state.faces = [];
  store.state.guides = [];
  store.state.elements = [];
}

const L_PROFILE = [[0, 0, 0], [300, 0, 0], [300, 100, 0], [100, 100, 0], [100, 250, 0], [0, 250, 0]]; // L-ksztalt w XY (normalna +Z)

function addProfileLoop(pts) {
  const ids = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const ln = linesMod.addLine({ x: a[0], y: a[1], z: a[2] }, { x: b[0], y: b[1], z: b[2] });
    if (ln) ids.push(ln.id);
  }
  return { ids, faces: linesMod.rebuildFaces() };
}

test('S479: followMePlan — znak dlugosci wg kierunku sciezki, blad gdy sciezka nie jest prostopadla', () => {
  const tri = [{ x: 0, y: 0, z: 0 }, { x: 200, y: 0, z: 0 }, { x: 0, y: 100, z: 0 }];
  const up = followMe.followMePlan(tri, { x: 0, y: 0, z: 1 }, 500);
  assert.equal(up.ok, true);
  assert.equal(up.signedLength, 500, '+Z zgodne z normalna profilu');
  assert.equal(up.length, 500);
  const down = followMe.followMePlan(tri, { x: 0, y: 0, z: -1 }, 500);
  assert.equal(down.ok, true);
  assert.equal(down.signedLength, -500, '−Z w druga strone');
  const side = followMe.followMePlan(tri, { x: 1, y: 0, z: 0 }, 500);
  assert.equal(side.ok, false);
  assert.equal(side.error, 'pathNotPerpendicular', 'sciezka w plaszczyznie profilu → blad');
  assert.equal(followMe.followMePlan(tri, { x: 0, y: 0, z: 1 }, 0).error, 'noLength');
  assert.equal(followMe.followMePlan([], { x: 0, y: 0, z: 1 }, 500).error, 'noProfile');
  assert.equal(followMe.followMePlan(tri, { x: 0, y: 0, z: 0 }, 500).error, 'noPath');
  // profil poziomy (XZ) — dodatnia dlugosc w gore +Y
  const floor = [{ x: 0, y: 0, z: 0 }, { x: 300, y: 0, z: 0 }, { x: 300, y: 0, z: 200 }, { x: 0, y: 0, z: 200 }];
  assert.equal(followMe.followMePlan(floor, { x: 0, y: 1, z: 0 }, 18).signedLength, 18, 'podloga: +Y w gore');
  assert.equal(followMe.followMePlan(floor, { x: 0, y: -1, z: 0 }, 18).signedLength, -18, 'podloga: −Y w dol');
});

test('S479: straightPathFromLines — jedna linia lub lancuch wspolliniowy; zalamanie = pathNotStraight', () => {
  const lines = [
    { id: 'l1', a: { x: 0, y: 0, z: 0 }, b: { x: 100, y: 0, z: 0 } },
    { id: 'l2', a: { x: 100, y: 0, z: 0 }, b: { x: 250, y: 0, z: 0 } },
    { id: 'l3', a: { x: 250, y: 0, z: 0 }, b: { x: 250, y: 80, z: 0 } }
  ];
  const one = followMe.straightPathFromLines(lines, ['l1']);
  assert.equal(one.ok, true);
  assert.equal(one.length, 100);
  assert.ok(Math.abs(one.dir.x - 1) < 1e-9);
  const chain = followMe.straightPathFromLines(lines, ['l1', 'l2']);
  assert.equal(chain.ok, true);
  assert.ok(Math.abs(chain.length - 250) < 1e-6, 'lancuch wspolliniowy 0..250 = 250 mm');
  const bend = followMe.straightPathFromLines(lines, ['l2', 'l3']);
  assert.equal(bend.ok, false);
  assert.equal(bend.error, 'pathNotStraight', 'zalamanie sciezki → pathNotStraight');
  assert.equal(followMe.straightPathFromLines(lines, ['nie-ma']).error, 'noPath');
});

test('S479: runFollowMe — profil L z linii + prowadnica Z → plyta poly dlugosci wpisanej; linie jako sciezka; undo', () => {
  fresh();
  const { faces } = addProfileLoop(L_PROFILE);
  assert.equal(faces.length, 1, 'zamknieta petla → twarz');
  const face = faces[0];
  store.state.guides.push({ id: 'g-z', type: 'axis', origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 1 }, axis: 'z' });
  const before = store.state.elements.length;
  const res = followMe.runFollowMe({ length: 700, faceId: face.id, guideId: 'g-z' });
  assert.equal(res.ok, true, 'Follow Me utworzyl element: ' + JSON.stringify(res));
  assert.equal(store.state.elements.length, before + 1, 'nowy element w projekcie');
  const el = res.element;
  assert.equal(el.type, 'panel', 'to plyta poly');
  assert.equal(el.thickness, 700, 'dlugosc sciezki = grubosc płyty (700)');
  assert.ok(Array.isArray(el.poly) && el.poly.length === 6, 'profil L zachowany (6 wierzchołków poly)');
  assert.ok(linesMod.signedArea2(el.poly) > 0, 'poly CCW');
  assert.ok(Math.abs(el.transform.z - 350) < 0.5, 'plyta od z=0 do z=700 (srodek 350): ' + el.transform.z);
  assert.ok(Math.abs(el.transform.x) < 350 && Math.abs(el.transform.y) < 350, 'w plaszczyznie profilu');
  assert.equal(el.width, 300, 'szerokosc obrysu 300');
  assert.equal(el.height, 250, 'wysokosc obrysu 250');
  assert.equal(el.origin, 'followme');
  assert.ok(el.followMe && el.followMe.pathSource === 'guide' && el.followMe.guideId === 'g-z', 'metadane Follow Me');
  // undo cofa dodanie płyty
  store.undo();
  assert.equal(store.state.elements.length, before, 'undo usuwa plyte Follow Me');
  // sciezka z linii (pionowa linia Z 400 mm) — dlugosc z geometrii
  const pathLine = linesMod.addLine({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 400 });
  const faces2 = linesMod.rebuildFaces();
  const faceId2 = (faces2.find((f) => (f.lineIds || []).length === 6) || faces2[0]).id;
  const res2 = followMe.runFollowMe({ faceId: faceId2, lineIds: [pathLine.id] });
  assert.equal(res2.ok, true, 'sciezka z linii: ' + JSON.stringify(res2));
  assert.equal(res2.element.thickness, 400, 'dlugosc z linii = 400');
  assert.equal(res2.source, 'lines');
  // domyslna dlugosc przy prowadnicy (gdy nie wpisano)
  const res3 = followMe.runFollowMe({ faceId: faceId2, guideId: 'g-z', defaultLength: 600 });
  assert.equal(res3.ok, true);
  assert.equal(res3.element.thickness, 600, 'domyslna dlugosc 600 przy prowadnicy');
  assert.equal(followMe.runFollowMe({ faceId: faceId2, guideId: 'g-z' }).error, 'noLength', 'brak dlugosci i domyslnej → noLength');
  // bledy nie dodaja elementu ani nie psuja undo
  const nBefore = store.state.elements.length;
  assert.equal(followMe.runFollowMe({ faceId: 'nie-ma', guideId: 'g-z', length: 100 }).error, 'noProfile');
  assert.equal(followMe.runFollowMe({ faceId: faceId2, guideId: 'nie-ma', length: 100 }).error, 'noPath');
  store.state.guides.push({ id: 'g-x', type: 'axis', origin: { x: 0, y: 0, z: 0 }, dir: { x: 1, y: 0, z: 0 }, axis: 'x' });
  const bad = followMe.runFollowMe({ faceId: faceId2, guideId: 'g-x', length: 100 });
  assert.equal(bad.error, 'pathNotPerpendicular', 'prowadnica w plaszczyznie profilu → blad');
  assert.equal(store.state.elements.length, nBefore, 'blad nie dodaje elementu');
  // komunikat wyniku
  const msg = followMe.followMeResultText(res3);
  assert.match(msg, /Follow Me: płyta 300x250x600 mm/, 'komunikat PL');
});

test('S479: UI/CLI — narzedzie Follow Me w Meblu, komenda followme, i18n PL/EN', () => {
  assert.ok(HTML.includes('id="tool-followme"'), 'przycisk w menu Narzedzia');
  assert.ok(APP.includes("followme: { icon: '⟳', key: 'tool.followme' }") && APP.includes("$('tool-followme').onclick = () => setToolUI('followme')"), 'app.js: TOOL_META + onclick');
  assert.ok(APP.includes('tool-followme') && APP.includes('tool.followmeHint'), 'app.js: aktywny przycisk i hint');
  assert.ok(LINES.includes("store.tool === 'followme'") && LINES.includes('export function executeFollowMeFromTool()') && LINES.includes("followMe.runFollowMe({ length: typedLen, defaultLength: followMe.FOLLOWME_DEFAULT_LEN })"), 'interaction: narzedzie i wykonanie');
  assert.ok(LINES.includes('export function cancelFollowMe()') && LINES.includes("i18nText('followme.hud')"), 'interaction: HUD i anulowanie');
  assert.ok(POINTER.includes("if (store.tool === 'followme')") && POINTER.includes('selectGuide(gh.id)') && POINTER.includes('handleLineFaceClick(e)'), 'pointer: klik prowadnica/twarz/linie w Follow Me');
  assert.ok(CMD.includes("cmd === 'followme' || cmd === 'fm'") && CMD.includes('followMe.runFollowMe('), 'app-command: komenda followme/fm');
  i18n.setLang('pl');
  assert.match(i18n.t('tool.followme'), /Follow Me/);
  assert.match(i18n.t('followme.done'), /płyta {w}x{h}x{l} mm/);
  assert.match(i18n.t('followme.err.pathNotPerpendicular'), /prostopadła/);
  assert.match(i18n.t('followme.err.noProfile'), /profil/);
  assert.match(i18n.t('followme.hud'), /{l} mm/);
  i18n.setLang('en');
  assert.match(i18n.t('followme.done'), /panel {w}x{h}x{l} mm/);
  assert.match(i18n.t('followme.err.noPath'), /no path/);
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  i18n.setLang('pl');
  assert.ok(read('public/js/follow-me.js').includes('export function runFollowMe(opts)'));
});
