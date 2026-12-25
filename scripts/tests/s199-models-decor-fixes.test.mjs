// S199: lampka bez lewitującego kabla, szkło bez okleiny, zaokrąglone sofy/lżejszy fotel,
// nowe lampy (kinkiet, lampa podłogowa, lampka salonowa, plafon ring) i ścienny włącznik światła.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import { DECORATIONS, decorationById, isLampElement, isCeilingLampElement, isSwitchElement } from '../../public/js/decorations.js';
import { tIn } from '../../public/js/i18n.js';

const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const APPLIANCES_SRC = await readFile(new URL('../../public/js/appliances.js', import.meta.url), 'utf8');
const GEOMETRY_SRC = await readFile(new URL('../../public/js/scene-geometry.js', import.meta.url), 'utf8');
const PROPS_SRC = await readFile(new URL('../../public/js/props.js', import.meta.url), 'utf8');
const INTERACTION_SRC = await readFile(new URL('../../public/js/interaction.js', import.meta.url), 'utf8');

function parseGlb(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'nagłówek glTF');
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
}

test('S199: lampka.glb ma przycięty kabel - podstawa na y=0, brak części poniżej podstawy', async () => {
  const glb = parseGlb(await readFile(new URL('../../public/models/lampka.glb', import.meta.url)));
  let minY = Infinity, maxY = -Infinity;
  let baseMinY = Infinity, baseSpanX = 0, baseSpanZ = 0;
  for (const m of glb.meshes || []) {
    for (const p of m.primitives || []) {
      const a = glb.accessors[p.attributes.POSITION];
      minY = Math.min(minY, a.min[1]);
      maxY = Math.max(maxY, a.max[1]);
      // najniższy szeroki element = podstawa (nie kabel)
      if (a.min[1] <= -0.6) {
        const sx = a.max[0] - a.min[0], sz = a.max[2] - a.min[2];
        if (sx > 0.2 && sz > 0.2) {
          baseMinY = Math.min(baseMinY, a.min[1]);
          baseSpanX = sx; baseSpanZ = sz;
        }
      }
    }
  }
  assert.ok(Number.isFinite(minY) && Number.isFinite(maxY));
  assert.ok(maxY - minY > 0.9 && maxY - minY < 1.2, 'wysokość lampki sensowna (bez zwisającego kabla): ' + (maxY - minY));
  assert.ok(minY >= -0.65, 'kabel nie schodzi poniżej podstawy: minY=' + minY);
  assert.ok(baseMinY <= minY + 0.02, 'to podstawa wyznacza dół modelu (stoi na blacie), nie kabel');
  assert.ok(baseSpanX > 0.2 && baseSpanZ > 0.2, 'podstawa ma realną szerokość/głębokość');
});

test('S199: szkło i lustro bez okleiny (brak czerwonych pasków i pól w panelu)', () => {
  assert.match(GEOMETRY_SRC, /export function addEdgeBands[\s\S]*?md\.kind === 'glass'[\s\S]*?md\.kind === 'mirror'[\s\S]*?return;/,
    'addEdgeBands pomija szkło i lustro');
  assert.match(PROPS_SRC, /isGlassMaterialId/);
  assert.match(PROPS_SRC, /!isGlassMaterialId\(el\.materialId\)/);
  assert.match(PROPS_SRC, /el\.edgeBanding = \{ top: false, bottom: false, left: false, right: false \}/);
  assert.match(INTERACTION_SRC, /wall-switch/);
});

test('S199: sofy i fotel - zaokrąglone elementy, lżejszy fotel, nowoczesne smukłe krzesło, smukły okap', () => {
  assert.match(APPLIANCES_SRC, /roundedBoxGeometry\(bw, bh, bd, r, 4\)/);
  assert.match(APPLIANCES_SRC, /S199: tapicerowane/);
  assert.match(APPLIANCES_SRC, /const isArm = el\.appliance === 'armchair'/);
  assert.match(APPLIANCES_SRC, /const bodyD = isArm \?/);
  assert.match(APPLIANCES_SRC, /const leg = new THREE\.Mesh\(new THREE\.CylinderGeometry\(isArm/);
  assert.match(APPLIANCES_SRC, /S199: nowoczesne krzesło/);
  assert.match(APPLIANCES_SRC, /const back = rboxC\(/);
  assert.match(APPLIANCES_SRC, /S199: okap podszafkowy ~62 mm/);
  assert.match(APPLIANCES_SRC, /const hh = Math\.min\(h, 64\)/);
  assert.equal(decorationById('okap-podszafkowy').height, 62);
});

test('S199: nowe dekoracje w katalogu, i18n PL/EN i kategoria oświetlenia', async () => {
  const need = {
    'kinkiet': 'wall-lamp',
    'lampa-podlogowa': 'floor-lamp',
    'lampka-salonowa': 'table-lamp',
    'plafon-ring': 'ceiling-ring',
    'wlacznik-swiatla': 'wall-switch'
  };
  for (const [id, proc] of Object.entries(need)) {
    const dec = decorationById(id);
    assert.ok(dec, 'brak dekoracji ' + id);
    assert.equal(dec.proc, proc, id + ' proc');
    const pl = tIn(dec.labelKey, 'pl'), en = tIn(dec.labelKey, 'en');
    assert.ok(pl && pl !== dec.labelKey, 'PL label ' + id);
    assert.ok(en && en !== dec.labelKey, 'EN label ' + id);
    assert.notEqual(pl, en, 'PL/EN różne ' + id);
  }
  assert.equal(decorationById('kinkiet').wallMount, true);
  assert.equal(decorationById('wlacznik-swiatla').wallMount, true);
  assert.equal(decorationById('plafon-ring').hanging, true);
  assert.equal(decorationById('kinkiet').cat, 'lighting');
  assert.equal(tIn('dec.catLighting', 'pl'), 'Oświetlenie');
  assert.equal(tIn('dec.catLighting', 'en'), 'Lighting');
  assert.equal(isLampElement({ type: 'appliance', appliance: 'wall-lamp' }), true);
  assert.equal(isLampElement({ type: 'appliance', appliance: 'floor-lamp' }), true);
  assert.equal(isLampElement({ type: 'appliance', appliance: 'table-lamp' }), true);
  assert.equal(isLampElement({ type: 'appliance', appliance: 'ceiling-ring' }), true);
  assert.equal(isCeilingLampElement({ type: 'appliance', appliance: 'ceiling-ring' }), true);
  assert.equal(isCeilingLampElement({ type: 'appliance', appliance: 'wall-lamp' }), false);
  assert.equal(isSwitchElement({ type: 'appliance', appliance: 'wall-switch' }), true);
  for (const proc of ['wall-lamp', 'floor-lamp', 'table-lamp', 'ceiling-ring']) {
    assert.ok(APPLIANCES_SRC.includes("el.appliance === '" + proc + "'"), 'geometria ' + proc);
  }
  assert.ok(APPLIANCES_SRC.includes("el.appliance === 'wall-switch'"));
  // ikony PNG i lista render-icons
  const ICONS_SRC = await readFile(new URL('../../scripts/render-icons.mjs', import.meta.url), 'utf8');
  for (const id of Object.keys(need)) assert.ok(ICONS_SRC.includes("'" + id + "'"), 'ikona w render-icons: ' + id);
});

test('S199: ścienny włącznik gasi/zapala lampy w promieniu 3 m, w razie braku - światło sufitowe', () => {
  const a = SCENE_SRC.indexOf('export function toggleLightsNearSwitch(');
  assert.ok(a > 0, 'brak toggleLightsNearSwitch');
  const b = SCENE_SRC.indexOf('export function toggleCurtain(', a);
  assert.ok(b > a);
  const src = SCENE_SRC.slice(a, b).replace(/^export /gm, '');
  let ceilingCalls = 0;
  const mk = (els) => {
    const calls = { build: 0, room: 0, night: 0 };
    const store = { state: { elements: els }, getEl: (id) => els.find((e) => e.id === id) || null, hooks: {} };
    const fn = new Function('store', 'isLampElement', 'toggleCeilingLights', 'buildSceneSteps', 'updateRoom', 'updateNightLightsSteps', 'withLightBusy',
      src + '\nreturn toggleLightsNearSwitch;')(
      store, (el) => isLampElement(el), () => { ceilingCalls++; }, function* () { calls.build++; yield; }, () => { calls.room++; }, function* () { calls.night++; yield; }, (fn) => { const r = fn(); if (r && typeof r.next === 'function') { for (const _ of r) {} } }
    );
    return { store, calls, fn };
  };
  const els = [
    { id: 'sw', type: 'appliance', appliance: 'wall-switch', transform: { x: 0, y: 1000, z: 0 } },
    { id: 'near', type: 'appliance', appliance: 'floor-lamp', transform: { x: 1500, y: 0, z: 0 }, lightOn: true },
    { id: 'near2', type: 'appliance', appliance: 'wall-lamp', transform: { x: 0, y: 1000, z: 1800 }, lightOn: true },
    { id: 'far', type: 'appliance', appliance: 'floor-lamp', transform: { x: 5000, y: 0, z: 0 }, lightOn: true },
    { id: 'ceil', type: 'appliance', appliance: 'ceiling-ring', transform: { x: 4000, y: 2500, z: 0 }, lightOn: true }
  ];
  const h = mk(els);
  h.fn('sw');
  assert.equal(els[1].lightOn, false, 'bliska lampa zgaszona');
  assert.equal(els[2].lightOn, false, 'drugi bliski kinkiet zgaszony');
  assert.equal(els[3].lightOn, true, 'daleka lampa bez zmian');
  assert.equal(els[4].lightOn, true, 'lampa sufitowa poza zasięgiem - bez zmian (nie sufit, bo lampy są blisko)');
  assert.equal(ceilingCalls, 0);
  assert.ok(h.calls.build >= 1 && h.calls.room >= 1 && h.calls.night >= 1);
  h.fn('sw');
  assert.equal(els[1].lightOn, true, 'ponowne wciśnięcie zapala');
  assert.equal(els[2].lightOn, true);
  // brak lamp w pobliżu → fallback do toggleCeilingLights
  const els2 = [
    { id: 'sw', type: 'appliance', appliance: 'wall-switch', transform: { x: 0, y: 1000, z: 0 } },
    { id: 'far', type: 'appliance', appliance: 'floor-lamp', transform: { x: 5000, y: 0, z: 0 }, lightOn: true }
  ];
  const h2 = mk(els2);
  const before = ceilingCalls;
  h2.fn('sw');
  assert.equal(ceilingCalls, before + 1, 'fallback do toggleCeilingLights');
});
