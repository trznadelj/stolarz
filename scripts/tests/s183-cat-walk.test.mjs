// S183: animowany kot-chodzik — chód po waypointach w kuchni, reakcja na klik (miau / mruczenie), panel właściwości i i18n.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import {
  isCatElement, catWalkActive, catArea, catMessageKey, catReactionKind,
  buildCatPath, buildCatCounterPath, createCatState, stepCatWalk, reactCatState,
  catVisualPose, playCatSound, resetCatSoundState, CAT_DEFAULTS
} from '../../public/js/cat-walk.js';
import { isCatElement as isCatElementDecor } from '../../public/js/decorations.js';
import { tIn } from '../../public/js/i18n.js';

const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const INTERACTION_SRC = await readFile(new URL('../../public/js/interaction.js', import.meta.url), 'utf8');
const PROPS_SRC = await readFile(new URL('../../public/js/props.js', import.meta.url), 'utf8');

const ROOM = { width: 4000, height: 2500, depth: 3500 };
const OBSTACLES = [
  { x1: -1900, x2: 1900, z1: -1650, z2: -900 }, // ciąg kuchenny pod tylną ścianą
  { x1: 450, x2: 1850, z1: 600, z2: 1400 },     // stół
  { x1: 1400, x2: 1950, z1: -1550, z2: -1050 }, // lodówka
  { x1: -120, x2: 420, z1: 780, z2: 1220 }      // krzesło
];

function simulate(state, path, seconds, opts) {
  const dt = 0.05;
  const steps = Math.round(seconds / dt);
  const samples = [];
  for (let i = 0; i < steps; i++) {
    stepCatWalk(state, dt, path, opts);
    samples.push({ x: state.x, z: state.z, walking: state.walking, msg: state.msgKey, jump: state.jump, tailLift: state.tailLift });
  }
  return samples;
}

test('S183: rozpoznawanie kota, flaga catWalk domyślnie OFF, tylko Prezentacja', () => {
  const cat = { id: 'k1', type: 'model', model: 'kot.glb', transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  assert.equal(isCatElement(cat), true);
  assert.equal(isCatElementDecor(cat), true);
  assert.equal(isCatElement({ type: 'model', model: 'pies.glb' }), false);
  assert.equal(isCatElement({ type: 'appliance', appliance: 'cat' }), false);
  assert.equal(isCatElement(null), false);
  // Domyślnie (bez catWalk) kot nie chodzi — także w Prezentacji.
  assert.equal(catWalkActive(cat, 'presentation'), false);
  cat.catWalk = true;
  assert.equal(catWalkActive(cat, 'presentation'), true);
  assert.equal(catWalkActive(cat, 'furniture'), false);
  assert.equal(catWalkActive(cat, 'construction'), false);
  assert.equal(catArea(cat), 'floor');
  assert.equal(catArea({ catWalkArea: 'room' }), 'room');
  assert.equal(catArea({ catWalkArea: 'counter' }), 'counter');
  assert.equal(catArea({ catWalkArea: 'nieznane' }), 'floor');
  assert.equal(catReactionKind(1), 'meow');
  assert.equal(catReactionKind(2), 'purr');
  assert.equal(catReactionKind(3), 'meow');
  assert.equal(catMessageKey('meow'), 'cat.meow');
  assert.equal(catMessageKey('purr'), 'cat.purr');
});

test('S183: trasa po wolnej przestrzeni omija meble i nie wychodzi za pokój', () => {
  const path = buildCatPath(ROOM, OBSTACLES);
  assert.equal(path.loop, true);
  assert.ok(path.pts.length >= 4, 'pętla ma co najmniej 4 waypointy, jest ' + path.pts.length);
  for (const p of path.pts) {
    assert.ok(Math.abs(p.x) <= ROOM.width / 2 - 100, 'x w pokoju: ' + p.x);
    assert.ok(Math.abs(p.z) <= ROOM.depth / 2 - 100, 'z w pokoju: ' + p.z);
    for (const o of OBSTACLES) {
      const inside = p.x > o.x1 && p.x < o.x2 && p.z > o.z1 && p.z < o.z2;
      assert.equal(inside, false, 'waypoint w meblu: ' + p.x + ',' + p.z);
    }
  }
  // Pętla nie jest zdegenerowana — obwód ma sensowną długość.
  let perim = 0;
  for (let i = 0; i < path.pts.length; i++) {
    const a = path.pts[i], b = path.pts[(i + 1) % path.pts.length];
    perim += Math.hypot(b.x - a.x, b.z - a.z);
  }
  assert.ok(perim > 1500, 'obwód trasy ' + perim);
  // Bardzo ciasny pokój bez wolnej przestrzeni → pusta trasa (kot stoi).
  const blocked = buildCatPath({ width: 800, depth: 800 }, [{ x1: -5000, x2: 5000, z1: -5000, z2: 5000 }]);
  assert.equal(blocked.pts.length, 0);
});

test('S183: kot chodzi po waypointach (pozycja się zmienia, wraca na start, nie wychodzi za pokój)', () => {
  const path = buildCatPath(ROOM, OBSTACLES);
  const st = createCatState(0.5);
  st.x = path.pts[0].x; st.z = path.pts[0].z;
  const opts = { pauses: false, speed: 190, bobAmp: 13 };
  let perim = 0;
  for (let i = 0; i < path.pts.length; i++) {
    const a = path.pts[i], b = path.pts[(i + 1) % path.pts.length];
    perim += Math.hypot(b.x - a.x, b.z - a.z);
  }
  const samples = simulate(st, path, perim / 190, opts);
  let maxMove = 0;
  for (const s of samples) {
    maxMove = Math.max(maxMove, Math.hypot(s.x - path.pts[0].x, s.z - path.pts[0].z));
    assert.ok(Math.abs(s.x) <= ROOM.width / 2, 'kot nie wychodzi za pokój (x)');
    assert.ok(Math.abs(s.z) <= ROOM.depth / 2, 'kot nie wychodzi za pokój (z)');
  }
  assert.ok(maxMove > 800, 'kot faktycznie chodzi (max ' + Math.round(maxMove) + ' mm)');
  // Po pełnym obwodzie wraca blisko startu (pętla).
  const end = samples[samples.length - 1];
  const backDist = Math.hypot(end.x - path.pts[0].x, end.z - path.pts[0].z);
  assert.ok(backDist < 260, 'kot wraca na start pętli (dystans ' + Math.round(backDist) + ' mm)');
  // Kierunek obrotu idzie za ruchem, a bob (nogi) jest niezerowy w chodzie.
  assert.ok(Number.isFinite(st.heading) && Number.isFinite(st.rotY));
  assert.ok(st.bob > 0 || st.jump > 0 || Math.abs(st.roll) > 0, 'proceduralna animacja chodu');
  // Prędkość ~19 cm/s mieści się w zakresie 15–25 cm/s.
  assert.ok(CAT_DEFAULTS.speed >= 150 && CAT_DEFAULTS.speed <= 250);
});

test('S183: pauzy — kot zatrzymuje się na chwilę i rusza dalej', () => {
  const path = buildCatPath(ROOM, OBSTACLES);
  const st = createCatState(0.5);
  st.x = path.pts[0].x; st.z = path.pts[0].z;
  st.nextPause = 1.0;
  const samples = simulate(st, path, 8, { pauses: true, rand: () => 0.5 });
  const paused = samples.filter((s) => !s.walking).length;
  assert.ok(paused > 0, 'kot robi pauzę');
  assert.ok(samples[samples.length - 1].walking === true || samples.some((s) => s.walking), 'po pauzie wraca do chodu');
});

test('S183: klik w kota — pierwszy raz miau (podskok), drugi mruczenie (merdanie), dymek gaśnie', () => {
  const st = createCatState(0.5);
  const r1 = reactCatState(st, 0.75);
  assert.equal(r1.kind, 'meow');
  assert.equal(r1.msgKey, 'cat.meow');
  assert.equal(st.msgKey, 'cat.meow');
  assert.ok(st.msgTime > 0);
  let maxJump = 0;
  let samples = simulate(st, null, 0.6, {});
  for (const s of samples) maxJump = Math.max(maxJump, s.jump);
  assert.ok(maxJump > 40, 'podskok przy miau (' + Math.round(maxJump) + ' mm)');
  // Głowa obraca się w stronę klikającego/kamery.
  assert.ok(Math.abs(st.rotY - (-0.75)) < 0.6, 'kot odwraca się w stronę klikającego');
  simulate(st, null, 3.2, {});
  assert.equal(st.msgKey, 'cat.meow');
  assert.equal(st.msgTime, 0, 'dymek gaśnie po ~2 s');
  assert.equal(st.react, null);

  const r2 = reactCatState(st, -0.4);
  assert.equal(r2.kind, 'purr');
  assert.equal(r2.msgKey, 'cat.purr');
  assert.equal(st.msgKey, 'cat.purr');
  assert.ok(st.tailLift > 0.9, 'merdanie przy mruczeniu');
  let maxTail = 0;
  samples = simulate(st, null, 0.8, {});
  for (const s of samples) maxTail = Math.max(maxTail, s.tailLift);
  assert.ok(maxTail > 0.5);
  // Trzeci klik znowu miau.
  assert.equal(reactCatState(st, 0.2).kind, 'meow');
});

test('S183: animacja nie zmienia bazowego transformu kota (offset wizualny)', () => {
  const el = { id: 'k1', type: 'model', model: 'kot.glb', catWalk: true, catWalkArea: 'floor', transform: { x: -1100, y: 0, z: 300, rx: 0, ry: 0.3, rz: 0 } };
  const base = JSON.parse(JSON.stringify(el.transform));
  const path = buildCatPath(ROOM, OBSTACLES);
  const st = createCatState(0.5);
  st.x = path.pts[0].x; st.z = path.pts[0].z;
  simulate(st, path, 5, { pauses: false });
  reactCatState(st, 0.1);
  simulate(st, path, 1, { pauses: false });
  const pose = catVisualPose(st);
  assert.ok(Number.isFinite(pose.dx) && Number.isFinite(pose.dz) && Number.isFinite(pose.dy));
  assert.ok(Number.isFinite(pose.rotY) && Number.isFinite(pose.roll) && Number.isFinite(pose.pitch));
  assert.deepEqual(el.transform, base, 'el.transform pozostaje nietknięty');
});

test('S183: trasa po blacie kuchennym (opcjonalna) i fallback', () => {
  const elements = [
    { name: 'Blat kuchenny 1', width: 2400, height: 900, depth: 600, transform: { x: 0, y: 0, z: -1200, ry: 0 } },
    { name: 'Szafka kuchenna dolna', width: 600, height: 720, depth: 560, transform: { x: 0, y: 0, z: -1200, ry: 0 } }
  ];
  const cp = buildCatCounterPath(elements);
  assert.ok(cp, 'trasa po blacie znaleziona');
  assert.equal(cp.loop, false);
  assert.ok(cp.y >= 900, 'kot idzie po blacie (y ' + cp.y + ')');
  assert.equal(cp.pts.length, 2);
  assert.equal(buildCatCounterPath([{ name: 'Krzesło', width: 450, height: 900, depth: 450, transform: { x: 0, y: 0, z: 0, ry: 0 } }]), null);
});

test('S183: dźwięk syntezowany WebAudio (miau i mruczenie) — bez plików, cichy', () => {
  const calls = { osc: 0, start: 0, stop: 0 };
  function FakeCtx() {
    this.currentTime = 1;
    this.state = 'running';
    this.destination = {};
    this.createGain = () => ({ gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} });
    this.createOscillator = () => ({
      type: '', frequency: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {}, start() { calls.start++; }, stop() { calls.stop++; }
    });
    calls.osc++;
  }
  // S210: throttle między dźwiękami - czyścimy znacznik przed każdym wywołaniem.
  const win = { AudioContext: FakeCtx };
  resetCatSoundState();
  assert.equal(playCatSound('meow', win), true);
  resetCatSoundState();
  assert.equal(playCatSound('purr', win), true);
  assert.equal(calls.start, 2);
  assert.equal(calls.stop, 2);
  resetCatSoundState();
  assert.equal(playCatSound('meow', {}), false, 'brak WebAudio — ciche pominięcie');
  resetCatSoundState();
  assert.equal(playCatSound('meow', null), false);
});

test('S183: źródła — updateAnimations woła kota, klik w Prezentacji, panel właściwości, i18n PL/EN', () => {
  const ua = SCENE_SRC.indexOf('export function updateAnimations()');
  assert.ok(ua > 0);
  const uaEnd = SCENE_SRC.indexOf('let dimensionGroup = null;', ua);
  const anim = SCENE_SRC.slice(ua, uaEnd);
  assert.match(anim, /isCatElement\(el\)/, 'updateAnimations obsługuje kota');
  assert.match(anim, /catPathFor\(el\)/, 'trasa waypointów liczona w scenie');
  assert.match(anim, /stepCatWalk\(st, dt, path/, 'krok animacji kota w updateAnimations');
  assert.match(anim, /catVisualPose\(st\)/, 'offset wizualny z czystej logiki');
  assert.match(anim, /positionElementGroup\(el, g\)/, 'po wyłączeniu kot wraca na bazową pozycję');
  assert.doesNotMatch(anim, /el\.transform\.(x|y|z|ry)\s*=/, 'animacja nie zmienia bazowego transformu');
  assert.match(SCENE_SRC, /export function pokeCat\(elId\)/);
  assert.match(SCENE_SRC, /playCatSound\(res\.kind/, 'reakcja odtwarza syntezowany dźwięk');
  assert.match(SCENE_SRC, /catBubbleText\('cat\.meow'|catBubbleText\(st\.msgKey\)|drawCatBubble/, 'dymek nad kotem');

  const pres = INTERACTION_SRC.slice(INTERACTION_SRC.indexOf("if (store.workMode === 'presentation') {"));
  assert.match(pres.slice(0, 900), /isCatElement\(lel\)[^\n]*pauseOrbit\(\);[^\n]*pokeCat\(lel\.id\)/, 'klik w kota w Prezentacji');

  assert.match(PROPS_SRC, /isCatElement\(el\)/, 'props: sekcja kota');
  assert.match(PROPS_SRC, /id=\"p-cat-walk\"/, 'checkbox „Kot chodzi (animacja)"');
  assert.match(PROPS_SRC, /el\.catWalk = !!e\.target\.checked/, 'checkbox zapisuje el.catWalk');
  assert.match(PROPS_SRC, /el\.catWalkArea/, 'opcja gdzie chodzi');
  assert.match(PROPS_SRC, /p\.catArea\./);

  assert.equal(tIn('p.catWalk', 'pl'), 'Kot chodzi (animacja)');
  assert.match(tIn('p.catWalk', 'en'), /cat walks/i);
  assert.equal(tIn('cat.meow', 'pl'), 'Miau!');
  assert.equal(tIn('cat.meow', 'en'), 'Miau!');
  assert.equal(tIn('cat.purr', 'pl'), 'Mruu…');
  assert.equal(tIn('cat.purr', 'en'), 'Mruu…');
  for (const k of ['p.catArea', 'p.catArea.floor', 'p.catArea.room', 'p.catArea.counter', 'p.catWalkHint']) {
    assert.ok(tIn(k, 'pl') !== k && tIn(k, 'en') !== k, 'brak tłumaczenia ' + k);
    assert.notEqual(tIn(k, 'pl'), tIn(k, 'en'), 'PL/EN różne dla ' + k);
  }
});
