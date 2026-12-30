// S371: tryb chodzenia — krzesla, stolki, taborety i drobne dekoracje nie blokuja przejscia;
// szafki, szafy, stoly i sciany (walkBounds) nadal blokuja. Metadane elementu z scene.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as W from '../../public/js/walk-mode.js';
import { checkI18nParity } from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const SCENE = read('public/js/scene.js');
const APP = readAppSrc();
const run = (w, seconds, dt = 1 / 60) => { let t = 0; while (t < seconds - 1e-9) { w.step(dt); t += dt; } return w; };

// Bryla w stylu THREE.Box3 (min/max) + element/grupa jak w store (scene.js podaje je do walkObstacleBox).
const box = (x0, x1, y0, y1, z0, z1) => ({ min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } });
const metaBox = (b, el, group) => W.walkObstacleBox(b, el, group || null);

test('S371: krzeslo z szablonu (siedzisko/oparcie/nogi) nie blokuje przejscia', () => {
  const g = { id: 'g-krzeslo', name: 'Krzesło', assembly: { kind: 'krzeslo' } };
  // Siedzisko: 450 x 414 x 18 mm na wysokosci 432..450 (panele z templates.generateChair).
  const seat = metaBox(box(-225, 225, 432, 450, -207, 207), { type: 'panel', name: 'Siedzisko', groupId: g.id }, g);
  // Oparcie: 450 x 18 mm w planie (cienkie) i noga 40x40.
  const back = metaBox(box(-225, 225, 450, 900, -207, -189), { type: 'panel', name: 'Oparcie', groupId: g.id }, g);
  const leg = metaBox(box(185, 225, 0, 432, 185, 225), { type: 'panel', name: 'Noga', groupId: g.id }, g);
  assert.equal(seat.isSeating, true, 'metadata: siedzisko rozpoznane jako seating');
  assert.equal(seat.kind, 'krzeslo', 'kind z grupy');
  assert.equal(seat.isDecor, false, 'panel szablonu to nie dekor');
  assert.equal(seat.type, 'panel');
  const obs = W.collectWalkObstacles([seat, back, leg]);
  assert.equal(obs.length, 0, 'krzeslo nie daje przeszkody: ' + JSON.stringify(obs));
});

test('S371: dekoracyjne krzesla, stolki, taborety i fotele (model/AGD) nie blokuja', () => {
  const items = [
    [{ type: 'model', name: 'Krzesło rattanowe', model: 'krzeslo-rattan.glb' }, box(-230, 230, 0, 895, -257, 258)],
    [{ type: 'model', name: 'Krzesło tapicerowane', model: 'krzeslo-tapicerowane.glb' }, box(-230, 230, 0, 870, -247, 248)],
    [{ type: 'model', name: 'Stołek barowy', model: 'stolek-barkowy.glb' }, box(-200, 200, 0, 750, -200, 200)],
    [{ type: 'model', name: 'Hoker barowy', model: 'hoker.glb' }, box(-200, 200, 0, 900, -200, 200)],
    [{ type: 'model', name: 'Fotel nowoczesny', model: 'fotel-nowoczesny.glb' }, box(-455, 455, 0, 860, -410, 410)],
    [{ type: 'appliance', name: 'Krzesło jadalniane', appliance: 'chair' }, box(-230, 230, 0, 900, -260, 260)],
    [{ type: 'appliance', name: 'Taboret', appliance: 'stool' }, box(-180, 180, 0, 650, -180, 180)],
    [{ type: 'model', name: 'Krzesło biurowe', model: 'krzeslo-biurowe-ergonomiczne.glb' }, box(-360, 360, 0, 1050, -332, 333)]
  ];
  const boxes = items.map(([el, b]) => metaBox(b, el, null));
  assert.ok(boxes.slice(0, 7).every((b) => b.isSeating), 'model/AGD siedziska oznaczone isSeating');
  const obs = W.collectWalkObstacles(boxes);
  assert.equal(obs.length, 0, 'siedziska nie blokuja: ' + JSON.stringify(obs));
});

test('S371: drobne dekoracje podlogowe nie blokuja, duze dekoracje i wysokie sprzety blokuja', () => {
  const kwiat = metaBox(box(-175, 175, 0, 450, -175, 175), { type: 'model', name: 'Kwiatek', model: 'kwiatek.glb' }, null);
  const kosz = metaBox(box(-265, 265, 0, 430, -210, 210), { type: 'model', name: 'Kosz wiklinowy', model: 'kosz-wiklinowy.glb' }, null);
  const kot = metaBox(box(-130, 130, 0, 420, -325, 325), { type: 'model', name: 'Kot', model: 'kot.glb' }, null);
  assert.equal(kwiat.isDecor, true, 'model = dekor');
  assert.equal(W.collectWalkObstacles([kwiat, kosz, kot]).length, 0, 'drobny dekor (takze kot 260x650) nie blokuja');

  const monstera = metaBox(box(-525, 525, 0, 1500, -570, 570), { type: 'model', name: 'Monstera duża', model: 'monstera-duza.glb' }, null);
  const lampa = metaBox(box(-210, 210, 0, 1650, -210, 210), { type: 'appliance', name: 'Lampa podłogowa', appliance: 'floor-lamp' }, null);
  assert.equal(W.collectWalkObstacles([monstera]).length, 1, 'duza roslina (1500 mm) zostaje przeszkoda');
  assert.equal(W.collectWalkObstacles([lampa]).length, 1, 'wysoka lampa podlogowa (1650 mm) zostaje przeszkoda');
});

test('S371: szafka, szafa, lodowka, stol blokuja', () => {
  const kuchnia = { id: 'g-kuchnia', name: 'Szafka kuchenna', kitchenRun: true };
  const szafa = { id: 'g-szafa', name: 'Szafa', assembly: { kind: 'szafa' } };
  const stol = { id: 'g-stol', name: 'Stół', assembly: { kind: 'stol' } };
  const top = metaBox(box(-300, 300, 820, 838, -280, 280), { type: 'panel', name: 'Wierzch', groupId: kuchnia.id }, kuchnia);
  const wardrobe = metaBox(box(0, 600, 0, 2100, 0, 600), { type: 'panel', name: 'Bok', groupId: szafa.id }, szafa);
  const fridge = metaBox(box(0, 600, 0, 1800, 0, 650), { type: 'appliance', name: 'Lodówka', appliance: 'fridge' }, null);
  const tableTop = metaBox(box(-750, 750, 710, 750, -400, 400), { type: 'panel', name: 'Blat', groupId: stol.id }, stol);
  const obs = W.collectWalkObstacles([top, wardrobe, fridge, tableTop]);
  assert.equal(obs.length, 4, 'szafka, szafa, lodowka i stol zostaja: ' + JSON.stringify(obs));
  assert.equal(top.isSeating, false);
  assert.equal(tableTop.kind, 'stol');
  assert.equal(tableTop.isDecor, false);
});

test('S371: brak metadanych — fallback po wymiarach (h<=900 i max planu<=600 nie blokuje)', () => {
  const small = { minX: 0, maxX: 480, minY: 0, maxY: 850, minZ: 0, maxZ: 480 };       // maly stolik/krzeslo bez metadanych
  const wide = { minX: 0, maxX: 2000, minY: 0, maxY: 850, minZ: 0, maxZ: 200 };     // ciag szafek (szeroki)
  const tall = { minX: 0, maxX: 600, minY: 0, maxY: 2100, minZ: 0, maxZ: 600 };     // wysoka szafa
  const deep = { minX: 0, maxX: 600, minY: 0, maxY: 420, minZ: 0, maxZ: 650 };       // niski, ale gleboki (>600)
  const obs = W.collectWalkObstacles([small, wide, tall, deep]);
  assert.equal(obs.length, 3, 'fallback pomija tylko maly obiekt: ' + JSON.stringify(obs));
  assert.ok(!JSON.stringify(obs).includes('"maxX":480'), 'small pominiety');
  // jawne flagi z metadanych dzialaja takze dla plaskich obiektow z polami minX...
  const flagDecor = { minX: 0, maxX: 400, minY: 0, maxY: 400, minZ: 0, maxZ: 400, type: 'model', isDecor: true };
  const flagSeat = { minX: 0, maxX: 900, minY: 0, maxY: 900, minZ: 0, maxZ: 900, isSeating: true };
  assert.equal(W.collectWalkObstacles([flagDecor, flagSeat]).length, 0, 'flagi isDecor/isSeating tez pomijaja');
});

test('S371: regresja dotychczasowych filtrow (minY>=1000, maxY<=150, cienkie <80 mm, zle bryly)', () => {
  const boxes = [
    { minX: -1000, maxX: 1000, minY: 0, maxY: 850, minZ: -500, maxZ: -300 },     // szafka dolna + blat (stary test S250)
    { minX: -1000, maxX: 1000, minY: 1450, maxY: 2200, minZ: -500, maxZ: -300 }, // szafka wiszaca (minY>=1000)
    { minX: -2000, maxX: 2000, minY: 0, maxY: 20, minZ: -2000, maxZ: 2000 },     // dywan (maxY<=150)
    { minX: 500, maxX: 505, minY: 0, maxY: 1500, minZ: 500, maxZ: 700 },         // cienki detal (<80 mm)
    { minX: 800, maxX: 1400, minY: 0, maxY: 2100, minZ: 800, maxZ: 1400 },       // slupek/wysoka szafa
    { minX: 0, maxX: 0, minY: 0, maxY: 2000, minZ: 0, maxZ: 2000 },              // zerowa szerokosc
    { minX: 100, maxX: 900, minY: 0, maxY: 'x', minZ: 0, maxZ: 900 },            // zle dane
    null
  ];
  const obs = W.collectWalkObstacles(boxes);
  assert.equal(obs.length, 2, 'zostaje szafka dolna i wysoka szafa: ' + JSON.stringify(obs));
  assert.deepEqual(obs[0], { minX: -1000, maxX: 1000, minZ: -500, maxZ: -300 });
  assert.deepEqual(obs[1], { minX: 800, maxX: 1400, minZ: 800, maxZ: 1400 });
});

test('S371: chodzenie — przejscie obok stolu przez krzeslo; szafka, stol i sciana blokuja', () => {
  const bounds = W.walkBounds({ width: 4000, depth: 4000 }); // -1700..1700
  const tableG = { id: 'g-stol', name: 'Stół', assembly: { kind: 'stol' } };
  const chairG = { id: 'g-krzeslo', name: 'Krzesło', assembly: { kind: 'krzeslo' } };
  const cabG = { id: 'g-kuchnia', name: 'Szafka kuchenna', kitchenRun: true };
  const tableTop = metaBox(box(-750, 750, 710, 750, -400, 400), { type: 'panel', name: 'Blat', groupId: tableG.id }, tableG);
  const cabinetTop = metaBox(box(-600, 600, 820, 838, -1700, -1140), { type: 'panel', name: 'Wierzch', groupId: cabG.id }, cabG);
  const chairSeat = metaBox(box(775, 1225, 432, 450, -225, 225), { type: 'panel', name: 'Siedzisko', groupId: chairG.id }, chairG);
  const obstacles = W.collectWalkObstacles([tableTop, cabinetTop, chairSeat]);
  const txt = JSON.stringify(obstacles);
  assert.equal(obstacles.length, 2, 'stol i szafka zostaja, krzeslo znika: ' + txt);
  assert.ok(txt.includes('"minX":-750') && txt.includes('"minX":-600'), 'zostaly wlasnie stol i szafka');

  // Tor (x=1100, od z=1000 w -z): mija stol (maxX 750) i szafke (maxX 600), przechodzi przez krzeslo (x 775..1225).
  const w = W.createWalker({ x: 1100, z: 1000, yaw: 0, bounds, obstacles });
  w.setJoy(0, 1); run(w, 4);
  assert.ok(w.z < -1600, 'przeszlo przez krzeslo do sciany: z=' + w.z.toFixed(0));
  assert.ok(Math.abs(w.x - 1100) < 1e-6, 'tor bez odbicia w bok');

  // Sam stol blokuje: z (0,1400) prosto na blat -> stop przed blatem (400 + 250).
  const wt = W.createWalker({ x: 0, z: 1400, yaw: 0, bounds, obstacles: W.collectWalkObstacles([tableTop, chairSeat]) });
  wt.setJoy(0, 1); run(wt, 4);
  assert.ok(Math.abs(wt.z - (400 + W.WALK_PLAYER_RADIUS)) < 1e-6, 'stol blokuje: z=' + wt.z);

  // Sama szafka blokuje: stop przed frontem (-1140 + 250).
  const wc = W.createWalker({ x: 0, z: 1400, yaw: 0, bounds, obstacles: W.collectWalkObstacles([cabinetTop, chairSeat]) });
  wc.setJoy(0, 1); run(wc, 4);
  assert.ok(Math.abs(wc.z - (-1140 + W.WALK_PLAYER_RADIUS)) < 1e-6, 'szafka blokuje: z=' + wc.z);

  // Sciana (walkBounds) nadal zatrzymuje, gdy nie ma przeszkod.
  const ww = W.createWalker({ x: 0, z: 0, yaw: 0, bounds, obstacles: [] });
  ww.setJoy(0, 1); run(ww, 4);
  assert.ok(Math.abs(ww.z - bounds.minZ) < 1e-6, 'sciana/walkBounds: z=' + ww.z);
});

test('S371: zrodla — scene.js podaje metadane, limity plikow, i18n PL/EN, test w --fast', () => {
  assert.ok(/import \{[^}]*walkObstacleBox[^}]*\} from '\.\/walk-mode\.js'/.test(SCENE), 'scene.js importuje walkObstacleBox z walk-mode.js');
  // S460: budowa przeszkód chodzenia przeniesiona do walk-doors.js (limit linii scene.js); metadane nadal doklejane
  const WD = read('public/js/walk-doors.js');
  assert.ok(WD.includes('boxes.push(walkObstacleBox(b, el, ga))'), 'walk-doors.js dokleja metadane elementu/grupy do bryly');
  assert.ok(WD.includes('collectWalkObstacles(boxes)'), 'walk-doors.js uzywa collectWalkObstacles');
  assert.ok(SCENE.includes('const obstacles = walkDoors.buildWalkObstacles()'), 'przeszkody trafiaja do walkera');
  assert.ok(!/three\.js|WebGL|document|window/.test(read('public/js/walk-mode.js').split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l)).join('\n')), 'walk-mode.js czysta logika bez DOM/three');
  const appLines = APP.split(/\r?\n/).length, sceneLines = SCENE.split(/\r?\n/).length;
  assert.ok(appLines < 5400, 'app.js ma ' + appLines + ' linii (prog < 5400)');
  assert.ok(sceneLines < 5100, 'scene.js ma ' + sceneLines + ' linii (prog < 5100 z S338)');
  const par = checkI18nParity();
  assert.ok(par.ok, 'parzystosc i18n PL/EN: ' + JSON.stringify(par));
  assert.ok(read('scripts/run-tests.mjs').indexOf('s371-walk-krzesla.test.mjs') < 0, 's371 jest w --fast');
});
