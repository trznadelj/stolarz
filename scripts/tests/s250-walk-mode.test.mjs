// S250: tryb chodzenia (pierwsza osoba) w Prezentacji — logika (walk-mode.js), przelacznik Orbita/Chodzenie,
// joystick/swipe/WASD, kolizje ze scianami i meblami, wysokosc oczu 1,6 m, powrot do orbity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as W from '../../public/js/walk-mode.js';
import { checkI18nParity, tIn } from '../../public/js/i18n.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();
const SCENE = read('public/js/scene.js');
const INTERACTION = readInteractionSrc();

const run = (w, seconds, dt = 1 / 60) => { let t = 0; while (t < seconds - 1e-9) { w.step(dt); t += dt; } return w; };

test('S250: stale i parametry trybu chodzenia (oczy 1,6 m, FOV 66, chod 1,4 m/s, pitch +-75, kucanie 0,9 m, lornetka 35 st)', () => {
  assert.equal(W.WALK_EYE_HEIGHT, 1600, 'wysokosc oczu 1600 mm');
  assert.equal(W.WALK_CROUCH_HEIGHT, 900, 'kucanie: oczy 900 mm (0,9 m)');
  assert.ok(W.WALK_CROUCH_TIME >= 0.2 && W.WALK_CROUCH_TIME <= 0.4, 'plynne kucanie ~0.3 s: ' + W.WALK_CROUCH_TIME);
  assert.ok(W.WALK_FOV >= 65 && W.WALK_FOV <= 70, 'FOV 65-70: ' + W.WALK_FOV);
  assert.equal(W.WALK_MIN_FOV, 35, 'lornetka: FOV 35 st');
  assert.equal(W.WALK_SPEED, 1400, 'ludzki chod ~1,4 m/s');
  assert.equal(W.WALK_PITCH_LIMIT_DEG, 75, 'pitch ograniczony do +-75 st (gorna polka)');
  assert.equal(W.WALK_WALL_MARGIN, 300, '0.3 m od scian');
  assert.equal(W.WALK_PLAYER_RADIUS, 250, 'margines gracza 0.25 m');
  assert.equal(W.WALK_WHEEL_STEP, 250, 'kółko: 0.25 m na klik');
  assert.ok(W.WALK_TURN_RATE > 1 && W.WALK_TURN_RATE < 4, 'obrot A/D ~2 rad/s: ' + W.WALK_TURN_RATE);
  assert.ok(W.WALK_RUN_MULT > 1.3, 'Shift przyspiesza');
  assert.equal(W.WALK_STORAGE_KEY, 'stolarz_pres_nav');
  const w = W.createWalker({});
  assert.equal(w.eye, 1600);
  assert.equal(W.WALK_EYE_HEIGHT / 1000, 1.6);
});

test('S250: granice pokoju — prostokat pomniejszony o 0.3 m od scian (male pokoje kurcza margines)', () => {
  const b = W.walkBounds({ width: 4000, depth: 3000 });
  assert.deepEqual({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ }, { minX: -1700, maxX: 1700, minZ: -1200, maxZ: 1200 });
  const small = W.walkBounds({ width: 700, depth: 600 });
  assert.ok(small.maxX > small.minX && small.maxZ > small.minZ, 'w malym pokoju nadal jest miejsce na ruch');
  assert.ok(small.margin < 300, 'margines sie kurczy');
  assert.equal(W.walkBounds({ width: 0, depth: 0 }), null);
});

test('S250: pozycja startowa — kamera Prezentacji wewnatrz pokoju lub zrzutowana przy scianie, wzrok w glab pokoju', () => {
  const room = { width: 4000, depth: 3000, height: 2500 };
  // kamera orbity poza pokojem (typowy widok 3/4 z przodu) — ląduje przy scianie, patrzy w srodek
  const p1 = W.walkStartPose({ room, openings: [], cam: { x: 1800, z: 5000, dir: { x: -1800, z: -5000 } } });
  assert.ok(p1.z <= 1200 + 1e-6 && p1.z >= -1200 && p1.x >= -1700 && p1.x <= 1700, 'start w granicach pokoju');
  const f1 = W.walkForward(p1.yaw);
  assert.ok(f1.z < 0, 'patrzy w glab pokoju (-z): ' + JSON.stringify(p1));
  assert.equal(p1.pitch, 0);
  // kamera wewnatrz pokoju — start przy niej, kierunek orbity zachowany
  const p2 = W.walkStartPose({ room, openings: [], cam: { x: 0, z: 900, dir: { x: 0, z: -1 } } });
  assert.equal(Math.round(p2.x), 0); assert.equal(Math.round(p2.z), 900);
  assert.ok(Math.abs(p2.yaw) < 1e-6, 'yaw 0 = patrzy na -z');
  assert.deepEqual({ x: W.walkForward(p2.yaw).x, z: W.walkForward(p2.yaw).z }, { x: 0, z: -1 });
  // brak kamery + drzwi frontowe — start przy wejsciu
  const p3 = W.walkStartPose({ room, openings: [{ type: 'door', wall: 'front', pos: 0.5 }] });
  assert.equal(Math.round(p3.z), 1000); // hd - 500 = 1500 - 500
  assert.ok(Math.abs(p3.yaw) < 1e-6, 'front -> patrzy w -z');
  // drzwi na scianie lewej — patrzy w prawo (+x)
  const p4 = W.walkStartPose({ room, openings: [{ type: 'door', wall: 'left', pos: 0.5 }] });
  const f4 = W.walkForward(p4.yaw);
  assert.ok(f4.x > 0.99 && Math.abs(f4.z) < 1e-6, 'left -> patrzy w +x');
});

test('S250: przeszkody z brył elementow — sufity/szafki wiszace i plaskie dywany pomijane, korpusy zostaja', () => {
  const boxes = [
    { minX: -1000, maxX: 1000, minY: 0, maxY: 850, minZ: -500, maxZ: -300 },     // szafka dolna + blat
    { minX: -1000, maxX: 1000, minY: 1450, maxY: 2200, minZ: -500, maxZ: -300 }, // szafka wiszaca
    { minX: -2000, maxX: 2000, minY: 0, maxY: 20, minZ: -2000, maxZ: 2000 },     // dywan
    { minX: 500, maxX: 505, minY: 0, maxY: 1500, minZ: 500, maxZ: 700 },         // cienki detal
    { minX: 800, maxX: 1400, minY: 0, maxY: 2100, minZ: 800, maxZ: 1400 }        // slupek/wysoka szafa
  ];
  const obs = W.collectWalkObstacles(boxes);
  assert.equal(obs.length, 2, 'zostaje szafka dolna i wysoka szafa: ' + JSON.stringify(obs));
  assert.deepEqual(obs[0], { minX: -1000, maxX: 1000, minZ: -500, maxZ: -300 });
});

test('S250: chodzenie joystickiem — miekkie przyspieszanie, predkosc ~1,4 m/s, hamowanie po puszczeniu', () => {
  const b = W.walkBounds({ width: 8000, depth: 8000 });
  const w = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  w.setJoy(0, 1);
  run(w, 0.1);
  const vEarly = Math.hypot(w.vx, w.vz);
  run(w, 1.9);
  const vFull = Math.hypot(w.vx, w.vz);
  assert.ok(vEarly > 100 && vEarly < W.WALK_SPEED * 0.75, 'miekkie przyspieszanie (0.1 s): ' + vEarly.toFixed(0));
  assert.ok(vFull > W.WALK_SPEED * 0.97 && vFull <= W.WALK_SPEED * 1.001, 'predkosc ~1,4 m/s: ' + vFull.toFixed(0));
  assert.ok(w.z < -1800, 'idzie do przodu (-z): ' + w.z.toFixed(0));
  assert.ok(Math.abs(w.x) < 1e-6, 'bez dryfu na boki');
  // puszczenie joysticka — hamowanie (nie stop w miejscu)
  w.setJoy(0, 0);
  run(w, 0.08);
  assert.ok(Math.hypot(w.vx, w.vz) > 100, 'po 0.08 s jeszcze sie toczy (miekkie hamowanie)');
  run(w, 0.7);
  assert.equal(Math.hypot(w.vx, w.vz), 0, 'zatrzymuje sie');
  // boki: joystick w prawo = +x (przy yaw 0)
  const w2 = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  w2.setJoy(1, 0); run(w2, 1.2);
  assert.ok(w2.x > 900, 'joystick w prawo idzie w +x: ' + w2.x.toFixed(0));
  assert.ok(Math.abs(w2.z) < 1, 'bez ruchu w z');
  // tyl
  const w3 = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  w3.setJoy(0, -1); run(w3, 0.8);
  assert.ok(w3.z > 300, 'joystick w dol cofa: ' + w3.z.toFixed(0));
});

test('S250: kolizja ze sciana zatrzymuje (0.3 m od sciany), nie przechodzimy przez sciany', () => {
  const b = W.walkBounds({ width: 4000, depth: 3000 });
  const w = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  w.setJoy(0, 1);
  run(w, 6);
  assert.ok(Math.abs(w.z - b.minZ) < 1e-6, 'zatrzymanie na granicy pokoju: ' + w.z);
  assert.equal(Math.round(w.z), -1200, 'konkretnie 1,5 m - 0,3 m = 1,2 m od srodka');
  assert.ok(w.vz === 0, 'predkosc wyzerowana po zderzeniu');
  // sciana z tylu
  const wb = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  wb.setJoy(0, -1); run(wb, 6);
  assert.ok(Math.abs(wb.z - b.maxZ) < 1e-6, 'tyl sciany: ' + wb.z);
  // sciana boczna
  const wr = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  wr.setJoy(1, 0); run(wr, 6);
  assert.ok(Math.abs(wr.x - b.maxX) < 1e-6, 'boczna sciana: ' + wr.x);
});

test('S250: kolizja z meblami (AABB + 0.25 m) — nie wchodzimy w ciag kuchni, mozna sie przeslizgnac bokiem', () => {
  const b = W.walkBounds({ width: 4000, depth: 4000 });
  const obstacle = { minX: -2000, maxX: 2000, minZ: -1600, maxZ: -1000 }; // ciag szafek przy scianie
  const w = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, obstacles: [obstacle] });
  w.setJoy(0, 1); run(w, 3);
  assert.ok(Math.abs(w.z - (-1000 + W.WALK_PLAYER_RADIUS)) < 1e-6, 'stoi 0.25 m przed szafkami: ' + w.z);
  // waska szafka na srodku — omijamy bokiem (slizganie)
  const w2 = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: W.walkBounds({ width: 4000, depth: 4000 }), obstacles: [{ minX: -300, maxX: 300, minZ: -1200, maxZ: -800 }] });
  w2.setJoy(0, 1); run(w2, 1.5);
  assert.ok(Math.abs(w2.z - (-800 + W.WALK_PLAYER_RADIUS)) < 1e-6, 'blokada przodem: ' + w2.z);
  w2.setJoy(1, 1); run(w2, 1.5);
  assert.ok(w2.x > 600 && w2.z < -1200, 'po przesunieciu w bok przechodzi dalej: ' + w2.x.toFixed(0) + ',' + w2.z.toFixed(0));
  // resolveWalkPosition: punkt wewnatrz AABB jest wypychany na zewnatrz
  const res = W.resolveWalkPosition(0, -1300, 250, b, [obstacle]);
  assert.ok(res.z >= -1000 + 250 - 1e-6 || res.z <= -1600 - 250 + 1e-6, 'wypchniety z AABB: ' + JSON.stringify(res));
});

test('S250: rozgladanie — swipe w prawo obraca w prawo, pitch ograniczony -75..+75, dotyk czulszy od myszy', () => {
  const w = W.createWalker({ yaw: 0, pitch: 0 });
  w.look(100, 0, false);
  assert.ok(w.yaw < 0, 'ruch w prawo = yaw maleje (obrot w prawo)');
  w.look(-100, 0, false);
  assert.ok(Math.abs(w.yaw) < 1e-9, 'ruch w lewo wraca');
  w.look(0, 50, false);
  assert.ok(w.pitch < 0, 'ruch w dol = patrzymy w dol');
  w.look(0, -50, false);
  assert.ok(Math.abs(w.pitch) < 1e-9);
  // pitch clamp
  for (let i = 0; i < 50; i++) w.look(0, -200, true);
  assert.ok(Math.abs(w.pitch - W.walkPitchLimitRad()) < 1e-9, 'pitch +60 max: ' + w.pitch);
  for (let i = 0; i < 100; i++) w.look(0, 200, true);
  assert.ok(Math.abs(w.pitch + W.walkPitchLimitRad()) < 1e-9, 'pitch -60 min');
  // czulosc dotyku > myszy
  const m = W.createWalker({ yaw: 0 }); m.look(50, 0, false);
  const t = W.createWalker({ yaw: 0 }); t.look(50, 0, true);
  assert.ok(Math.abs(t.yaw) > Math.abs(m.yaw), 'dotyk czulszy');
});

test('S250: klawiatura — W/S przod/tyl, Q/E krok w bok, A/D i strzalki lewo/prawo obracaja, Shift szybszy', () => {
  const b = W.walkBounds({ width: 30000, depth: 30000 });
  const keys = new Set();
  const w = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys });
  keys.add('KeyW'); run(w, 1.2);
  assert.ok(w.z < -900, 'W = przod (-z): ' + w.z.toFixed(0));
  const wS = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys: new Set(['KeyS']) });
  run(wS, 1.2); assert.ok(wS.z > 900, 'S = tyl');
  // Q/E = krok w bok (strafe), bez obrotu
  const wQ = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys: new Set(['KeyQ']) });
  run(wQ, 1.2); assert.ok(wQ.x < -900, 'Q = krok w lewo (-x): ' + wQ.x.toFixed(0));
  assert.ok(Math.abs(wQ.yaw) < 1e-9, 'Q nie obraca kamery');
  const wE = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys: new Set(['KeyE']) });
  run(wE, 1.2); assert.ok(wE.x > 900, 'E = krok w prawo (+x): ' + wE.x.toFixed(0));
  assert.ok(Math.abs(wE.yaw) < 1e-9, 'E nie obraca kamery');
  // A/D = obrot yaw (A w lewo = yaw rosnie, D w prawo = yaw maleje), bez przesuwania
  const wA = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys: new Set(['KeyA']) });
  run(wA, 0.5);
  assert.ok(Math.abs(wA.yaw - W.WALK_TURN_RATE * 0.5) < 0.03, 'A obraca w lewo (yaw +): ' + wA.yaw.toFixed(3));
  assert.ok(Math.hypot(wA.x, wA.z) < 1, 'A nie przesuwa pozycji');
  const wD = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys: new Set(['KeyD']) });
  run(wD, 0.5);
  assert.ok(Math.abs(wD.yaw + W.WALK_TURN_RATE * 0.5) < 0.03, 'D obraca w prawo (yaw -): ' + wD.yaw.toFixed(3));
  assert.ok(Math.hypot(wD.x, wD.z) < 1, 'D nie przesuwa pozycji');
  // strzalki: gora/dol = ruch, lewo/prawo = obrot (jak A/D)
  const wArrow = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys: new Set(['ArrowUp']) });
  run(wArrow, 1.2); assert.ok(wArrow.z < -900, 'strzalka w gore = przod');
  const wArrowDn = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys: new Set(['ArrowDown']) });
  run(wArrowDn, 1.2); assert.ok(wArrowDn.z > 900, 'strzalka w dol = tyl');
  const wArrL = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys: new Set(['ArrowLeft']) });
  run(wArrL, 0.5); assert.ok(wArrL.yaw > 0.5 && Math.hypot(wArrL.x, wArrL.z) < 1, 'strzalka w lewo = obrot w lewo');
  const wArrR = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys: new Set(['ArrowRight']) });
  run(wArrR, 0.5); assert.ok(wArrR.yaw < -0.5 && Math.hypot(wArrR.x, wArrR.z) < 1, 'strzalka w prawo = obrot w prawo');
  // Shift: szybszy (predkosc graniczna x1.8)
  const wRun = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys: new Set(['KeyW', 'ShiftLeft']) });
  run(wRun, 3);
  const vRun = Math.hypot(wRun.vx, wRun.vz);
  assert.ok(Math.abs(vRun - W.WALK_SPEED * W.WALK_RUN_MULT) < 5, 'Shift x1.8: ' + vRun.toFixed(0));
  // yaw 90 st w lewo (patrzy na -x) — W idzie w -x
  const wYaw = W.createWalker({ x: 0, z: 0, yaw: Math.PI / 2, bounds: b, keys: new Set(['KeyW']) });
  run(wYaw, 1.2); assert.ok(wYaw.x < -900 && Math.abs(wYaw.z) < 50, 'W wzgledem yaw: ' + wYaw.x.toFixed(0) + ',' + wYaw.z.toFixed(0));
});

test('S250: kółko myszy — w górę krok do przodu (~0.25 m na klik), w dół do tyłu, wygaszanie; FOV bez zmian', () => {
  const b = W.walkBounds({ width: 30000, depth: 30000 });
  const w = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  w.wheel(-100); // w górę = do przodu
  run(w, 1.2);
  assert.ok(Math.abs(w.z + 250) < 15, 'jeden klik w gore = ~0.25 m do przodu: ' + w.z.toFixed(1));
  assert.ok(Math.abs(w.x) < 1, 'kółko w górę nie skręca');
  assert.equal(Math.round(w.eye), 1600, 'kółko nie zmienia wysokosci oczu');
  assert.equal(w.fov, W.WALK_FOV, 'kółko (bez Shift) nie zmienia FOV/zoom');
  // w dół = do tyłu
  const w2 = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  w2.wheel(100); run(w2, 1.2);
  assert.ok(Math.abs(w2.z - 250) < 15, 'jeden klik w dol = ~0.25 m do tyłu: ' + w2.z.toFixed(1));
  // kierunek zgodny z yaw (90 st w lewo → przod to -x)
  const w3 = W.createWalker({ x: 0, z: 0, yaw: Math.PI / 2, bounds: b });
  w3.wheel(-100); run(w3, 1.2);
  assert.ok(Math.abs(w3.x + 250) < 15 && Math.abs(w3.z) < 5, 'kółko wzgledem yaw: ' + w3.x.toFixed(1) + ',' + w3.z.toFixed(1));
  // pęd wygasa (hamowanie) — po chwili predkosc 0
  const w4 = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  w4.wheel(-100); run(w4, 0.1);
  assert.ok(Math.abs(w4.wheelVz) > 100, 'po 0.1 s jeszcze sie toczy (plynny ruch)');
  run(w4, 1.2);
  assert.equal(Math.hypot(w4.wheelVx, w4.wheelVz), 0, 'po chwili hamuje do zera');
  // limit przy szybkim kreceniu (klika klikniec nie wystrzela gracza w kosmos)
  const w5 = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  for (let i = 0; i < 10; i++) w5.wheel(-100);
  assert.ok(Math.hypot(w5.wheelVx, w5.wheelVz) <= W.WALK_WHEEL_MAX_SPEED + 1e-6, 'limit predkosci kolka');
  run(w5, 2);
  assert.ok(Math.abs(w5.z) <= W.WALK_WHEEL_MAX_SPEED / W.WALK_WHEEL_DAMPING + 1, 'limit dystansu: ' + w5.z.toFixed(0));
});

test('S250: kucanie (C / przycisk) — oczy plynnie 1,6 m <-> 0,9 m w ~0.3 s; lornetka FOV 66 <-> 35', () => {
  const b = W.walkBounds({ width: 9000, depth: 9000 });
  const w = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  assert.equal(w.crouching, false);
  assert.equal(w.eye, 1600);
  assert.equal(w.toggleCrouch(), true);
  run(w, 0.15);
  assert.ok(w.eye < 1600 && w.eye > 900, 'plynne przejscie (w polowie): ' + w.eye.toFixed(0));
  const mid = w.eye;
  run(w, 0.45);
  assert.ok(Math.abs(w.eye - 900) < 1e-6, 'po ~0.3 s oczy w kucki = 0,9 m: ' + w.eye.toFixed(1));
  assert.ok(mid > w.eye, 'schodzi plynnie');
  assert.ok(Math.hypot(w.x, w.z) < 1, 'kucanie nie przesuwa');
  w.toggleCrouch(); run(w, 0.4);
  assert.ok(Math.abs(w.eye - 1600) < 1e-6, 'wstaje z powrotem do 1,6 m: ' + w.eye.toFixed(1));
  // lornetka (pinch / Shift+kółko): FOV 66 -> 35, plynnie, bez ruchu
  const z = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  z.setFov(35);
  assert.equal(z.fovTarget, 35);
  run(z, 0.5);
  assert.ok(Math.abs(z.state().fov - 35) < 0.05, 'FOV dochodzi do 35: ' + z.state().fov.toFixed(2));
  z.setFov(1); assert.equal(z.fovTarget, W.WALK_MIN_FOV, 'clamp FOV min 35');
  z.setFov(200); assert.equal(z.fovTarget, W.WALK_FOV, 'clamp FOV max 66');
  // Shift+kółko (zoomByWheel): w górę zbliza (FOV maleje), w dół oddala
  const z2 = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b });
  z2.zoomByWheel(-100); assert.ok(z2.fovTarget < 66, 'Shift+kółko w górę zbliza: ' + z2.fovTarget);
  for (let i = 0; i < 8; i++) z2.zoomByWheel(-100);
  assert.equal(z2.fovTarget, 35, 'zoom do 35');
  for (let i = 0; i < 12; i++) z2.zoomByWheel(100);
  assert.equal(z2.fovTarget, 66, 'zoom z powrotem do 66');
  assert.equal(Math.round(z2.eye), 1600, 'zoom nie zmienia wysokosci oczu');
});

test('S250: przelacznik Orbita/Chodzenie — HTML, CSS, app.js, scene.js, i18n', () => {
  // HTML: floating pill z dwoma segmentami + joystick
  assert.match(HTML, /id="pres-nav"[^>]*role="group"/);
  assert.ok(HTML.includes('data-pres-nav="orbit"') && HTML.includes('data-pres-nav="walk"'));
  assert.ok(HTML.includes('id="pres-nav-orbit"') && HTML.includes('id="pres-nav-walk"'));
  assert.ok(HTML.includes('data-i18n="presnav.orbit"') && HTML.includes('data-i18n="presnav.walk"'));
  assert.ok(HTML.includes('id="walk-ui"') && HTML.includes('id="walk-joy"') && HTML.includes('id="walk-joy-knob"'));
  assert.ok(HTML.includes('data-i18n="walk.hint"') && HTML.includes('data-i18n="walk.hintTouch"'));
  assert.ok(HTML.includes('id="walk-crouch"') && HTML.includes('data-i18n="walk.crouch"'), 'przycisk kucania na telefonie');
  // CSS: pill, joystick w lewym dolnym rogu, ukryty poza trybem chodzenia
  assert.match(CSS, /\.pres-nav \{[^}]*position:\s*fixed;/);
  assert.match(CSS, /\.pres-nav\.hidden, \.walk-ui\.hidden \{ display:\s*none !important; \}/);
  assert.match(CSS, /\.walk-joy \{[^}]*left:[^}]*bottom:[^}]*border-radius:\s*50%;/);
  assert.match(CSS, /\.walk-ui \{[^}]*pointer-events:\s*none;/);
  assert.match(CSS, /body\.tv-mode \.pres-nav/);
  assert.match(CSS, /\.walk-crouch-btn \{[^}]*position:\s*absolute;[^}]*min-height:\s*54px;/);
  assert.match(CSS, /\.walk-crouch-btn\.crouching/);
  // app.js: localStorage, przelaczanie trybow, joystick (pointer events), powrot
  assert.ok(APP.includes("localStorage.getItem(WALK_NAV_KEY) === 'walk'"), 'zapamietany wybor');
  assert.ok(APP.includes('scene.setWalkMode(true)') && APP.includes('scene.setWalkMode(false)'), 'wlaczanie/wylaczanie chodzenia');
  assert.match(APP, /const applyPresNavUi = \(walking\) =>/);
  assert.ok(APP.includes("walkJoy.addEventListener('pointerdown'"), 'joystick: pointerdown');
  assert.ok(APP.includes('scene.walkSetJoy(dx / JOY_RADIUS, -dy / JOY_RADIUS)'), 'joystick -> walker (x, przod)');
  assert.ok(APP.includes('syncPresNav(mode)'), 'applyWorkMode synchronizuje tryb nawigacji');
  assert.ok(APP.includes("e.code === 'KeyV'") && APP.includes("KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp'"), 'W/S, Q/E, A/D, strzalki + V');
  assert.ok(APP.includes("e.code === 'KeyC'") && APP.includes('scene.walkToggleCrouch'), 'C = kucnij/wstan');
  assert.ok(APP.includes("walkCrouchBtn.addEventListener('click'"), 'przycisk kucania (telefon)');
  assert.ok(APP.includes('ShiftLeft') && APP.includes('ShiftRight'), 'Shift = szybszy chod');
  assert.ok(APP.includes('if (!(scene.isWalking && scene.isWalking())) scene.controls.update();'), 'orbit nie nadpisuje kamery w chodzeniu');
  // scene.js: kamera pierwszej osoby, FOV, YXZ, kolizje, przywrocenie widoku
  assert.ok(SCENE.includes("from './walk-mode.js'"));
  assert.ok(SCENE.includes('perspCam.fov = WALK_FOV;') && SCENE.includes("perspCam.rotation.order = 'YXZ';"));
  assert.ok(SCENE.includes('walkSaved = {') && SCENE.includes('perspCam.position.copy(walkSaved.pos);'), 'powrot do orbity przywraca widok');
  assert.ok(SCENE.includes('controls.enabled = false;') && SCENE.includes('controls.enabled = true;'));
  // S460: budowa przeszkód w walk-doors.js (limit linii scene.js)
  const WDJS = read('public/js/walk-doors.js');
  assert.ok(SCENE.includes('walker = createWalker({') && WDJS.includes('elementWorldBox(el.id)'), 'przeszkody z brył elementow');
  assert.ok(WDJS.includes("ga.kitchenPart === 'countertop'"), 'blat monolitu U/L nie blokuje wneki kuchni');
  assert.ok(SCENE.includes("walker.look(dx, dy, walkLookPointer.touch);"), 'swipe/mysz obraca kamere');
  assert.ok(SCENE.includes('walker.wheel(e.deltaY)') && SCENE.includes('walker.zoomByWheel(e.deltaY)'), 'kółko = ruch, Shift+kółko = lornetka');
  assert.ok(SCENE.includes('walkTouches') && SCENE.includes('walker.setFov(walkPinch.startFov * walkPinch.startDist'), 'pinch dwoma palcami = FOV 66->35');
  assert.ok(SCENE.includes('perspCam.fov = fov;') && SCENE.includes('export function walkToggleCrouch()'), 'FOV kamery + kucanie w scene.js');
  // S250b: odpornosc na zamrozenie renderu (0-size kanwa, wyjatek w petli) i fokus na suwaku swiatla
  assert.ok(SCENE.includes('if (!(w > 0) || !(h > 0)) return;'), 'updateSize nie zeruje kanwy przy chwilowym 0x0');
  assert.ok(SCENE.includes('new ResizeObserver') && SCENE.includes('webglcontextrestored'), 'ResizeObserver + odzyskanie kontekstu WebGL');
  assert.ok(SCENE.includes('framePrepErrLogged') && APP.includes('loopErrLogged'), 'blad w petli nie blokuje rysowania klatki');
  assert.ok(APP.includes('if (textEntry && !hiddenField) return;'), 'WASD w chodzeniu nie blokuje sie na suwaku/select (inField)');
  assert.ok(APP.includes('ae.blur()'), 'start chodzenia zabiera fokus pol/panelowi');
  assert.ok(INTERACTION.includes("if (typeof isWalking === 'function' && isWalking()) return;"), 'interakcja edycyjna wylaczona w chodzeniu');
  // i18n PL/EN
  const par = checkI18nParity();
  assert.ok(par.ok, 'parzystosc i18n: ' + JSON.stringify(par));
  for (const k of ['presnav.label', 'presnav.orbit', 'presnav.walk', 'walk.joyLabel', 'walk.hint', 'walk.hintTouch', 'walk.crouch', 'walk.stand', 'walk.crouchLabel']) {
    assert.notEqual(tIn(k, 'pl'), k, 'PL: ' + k);
    assert.notEqual(tIn(k, 'en'), k, 'EN: ' + k);
  }
  assert.equal(tIn('presnav.walk', 'pl'), 'Chodzenie');
  assert.equal(tIn('presnav.orbit', 'pl'), 'Orbita');
  assert.equal(tIn('presnav.walk', 'en'), 'Walk');
  assert.equal(tIn('walk.crouch', 'pl'), 'Kucnij'); assert.equal(tIn('walk.stand', 'pl'), 'Wstań');
  assert.equal(tIn('walk.crouch', 'en'), 'Crouch'); assert.equal(tIn('walk.stand', 'en'), 'Stand up');
  // hinty opisuja aktualne sterowanie (Q/E strafe, A/D obrot, kółko, kucanie, zoom)
  const plHint = tIn('walk.hint', 'pl'), enHint = tIn('walk.hint', 'en');
  for (const s of ['W/S', 'Q/E', 'A/D', 'kółko', 'Shift+kółko', 'C — kucnij']) assert.ok(plHint.includes(s), 'PL hint: ' + s);
  for (const s of ['W/S', 'Q/E', 'A/D', 'wheel', 'Shift+wheel', 'C — crouch']) assert.ok(enHint.includes(s), 'EN hint: ' + s);
  assert.ok(tIn('walk.hintTouch', 'pl').includes('2 palce') && tIn('walk.hintTouch', 'en').includes('2 fingers'), 'touch hint: pinch zoom');
});
