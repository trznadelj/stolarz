// S432: domknięcie „pokoje/rendery v3/v4” — stare rendery offline, zielone rośliny (koniec białych GLB),
// książki mono + stonowane obrazy, okapy pełnej wysokości (komin do sufitu), pościel łóżeczka, kadry poddaszy/salonu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as dec from '../../public/js/decorations.js';
import * as i18n from '../../public/js/i18n.js';
import { ROOM_PRESETS, ROOM_FURNISH, SAMPLE_STYLE, ROOM_KITCHEN_RUN, MIESZKANIE, MIESZKANIE_FURNISH } from '../../public/js/rooms-data.js';
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM } from '../../public/js/demo-kuchnia-szawlowa.js';
import { buildKuchniaWow, KUCHNIA_WOW_ROOM } from '../../public/js/demo-kuchnia-wow.js';
import { sampleCameraFor } from '../../public/js/sample-camera.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const exists = (p) => fs.existsSync(new URL('../../' + p, import.meta.url));
const allDecor = () => {
  const out = [];
  for (const p of ROOM_PRESETS) (ROOM_FURNISH[p.name] || []).forEach((f) => { if (f && f.dec) out.push(Object.assign({ room: p.name }, f)); });
  MIESZKANIE_FURNISH.forEach((f) => { if (f && f.dec) out.push(Object.assign({ room: 'Mieszkanie w bloku' }, f)); });
  return out;
};
const hoodName = () => i18n.tIn('n.hoodFull', 'pl');
const hoodFulls = () => (store.state.elements || []).filter((e) => e && e.type === 'appliance' && e.appliance === 'hood' && e.name === hoodName());

test('S432: stare rendery 20.12 usunięte z docs/renders; README/wiki wskazują bieżący kadr WOW', () => {
  for (const f of ['kuchnia', 'lazienka', 'nastolatek', 'salon', 'sypialnia']) {
    assert.equal(exists('docs/renders/' + f + '-render-20261220.png'), false, f + '-render-20261220.png: usunięty');
  }
  assert.ok(exists('docs/renders/kuchnia-wow-20261227.png'), 'docs/renders: bieżący kadr WOW');
  const readme = read('README.md');
  const home = read('docs/wiki/Home.md');
  assert.ok(readme.includes('docs/renders/kuchnia-wow-20261227.png') && !readme.includes('render-20261220'), 'README: nowy kadr, bez starego');
  assert.ok(home.includes('docs/renders/kuchnia-wow-20261227.png') && !home.includes('render-20261220'), 'wiki: nowy kadr, bez starego');
  assert.ok(exists('docs/renders/README.md'), 'docs/renders/README.md z opisem archiwum');
});

test('S432: koniec białych roślin GLB w pokojach — zielone rośliny proceduralne (salon, salon-boho, hotelowa, mieszkanie)', () => {
  const decs = allDecor();
  const glbPlants = ['monstera-duza', 'monstera-mala', 'fikus', 'suchiatki', 'palma', 'skrzydlokwiat', 'kwiatek', 'storczyk', 'wazon-kwiaty', 'kwiaty-w-wazonie'];
  for (const f of decs) assert.ok(!glbPlants.includes(f.dec), f.room + ': ' + f.dec + ' (GLB renderuje się biało — S432 zabrania)');
  const has = (room, id) => (ROOM_FURNISH[room] || []).some((f) => f && f.dec === id) || (room === 'Mieszkanie w bloku' && MIESZKANIE_FURNISH.some((f) => f && f.dec === id));
  assert.ok(has('Salon', 'monstera-srednia') && has('Salon', 'galaz-oliwna'), 'Salon: monstera + gałąź oliwna (zielone, proc)');
  assert.ok(has('Salon boho', 'monstera-srednia') && has('Salon boho', 'galaz-oliwna'), 'Salon boho: zielone proc');
  assert.ok(has('Sypialnia hotelowa', 'monstera-srednia') && has('Sypialnia hotelowa', 'galaz-oliwna'), 'Sypialnia hotelowa: zielone proc');
  assert.ok(has('Mieszkanie w bloku', 'monstera-srednia') && has('Mieszkanie w bloku', 'galaz-oliwna'), 'Mieszkanie: zielone proc');
  // szawlowa: parapet bez GLB (donica z kolorami wierzchołków zostaje + 2 gałęzie oliwne)
  const SZAW = read('public/js/demo-kuchnia-szawlowa.js');
  assert.ok(!/addDecor\('(monstera-mala|kwiatek|storczyk)'/.test(SZAW), 'szawlowa: bez GLB roślin na parapecie');
  assert.ok(/addDecor\('galaz-oliwna', L \+ 101/.test(SZAW), 'szawlowa: gałąź oliwna na parapecie');
  // rośliny proceduralne są zielone w źródle (monstera: zielone liście; gałąź: oliwkowe listki)
  const APPL = read('public/js/appliances.js');
  assert.match(APPL, /const leafMats = \[0x2c7a3a/, 'monstera proc: zielone liście');
  const WOWCER = read('public/js/wow-ceramics.js');
  assert.match(WOWCER, /l1 = std\(THREE, 0x7c8a66/, 'gałąź oliwna: zielone listki');
});

test('S432: książki tylko ecru/oliwka/grafit, obrazy w stonowanej palecie (bez RGB plakatów)', () => {
  const WOWCER = read('public/js/wow-ceramics.js');
  const m = WOWCER.match(/function books[\s\S]*?const pal = \[([^\]]*)\]/);
  assert.ok(m, 'wow-ceramics: function books z paletą');
  assert.deepEqual(m[1].split(',').map((x) => x.trim().replace(/'/g, '')), ['#d8c7ae', '#4f5b45', '#3b3c38'], 'paleta książek: ecru/oliwka/grafit');
  const PAINT = read('public/js/paintings.js');
  for (const bad of ['#d9a441', '#bf5f42', '#2f4058']) assert.ok(!PAINT.includes(bad), 'paintings: bez krzykliwego ' + bad);
  // w pokojach nie ma plakatów ani kalendarza (tylko obrazy botaniczne/abstrakcyjne w stonowanej palecie)
  const decs = allDecor();
  for (const f of decs) {
    assert.ok(!/^plakat-/.test(f.dec), f.room + ': plakat ' + f.dec + ' (RGB) — zabroniony');
    assert.notEqual(f.dec, 'kalendarz-scienny', f.room + ': kalendarz ścienny — zabroniony');
  }
  // szałwiowa: oliwki zamiast owoców
  const SZAW = read('public/js/demo-kuchnia-szawlowa.js');
  assert.ok(SZAW.includes("addDecor('miska-oliwki'") && !SZAW.includes("addDecor('miska-z-owocami'"), 'szawlowa: oliwki zamiast owoców RGB');
});

test('S610: okapy w kuchniach — do zabudowy (w szafce), bez widocznego komina-tunelu', () => {
  resetStore(store);
  const tpl = templates.getTemplate('szafka-pod-okap');
  const els = templates.generateFor('szafka-pod-okap', Object.assign({}, tpl.defaults, { width: 560, height: 1050, depth: 320, shelfCount: 2, materialId: 'm-white18' }));
  const hf = els.filter((e) => e.appliance === 'hood');
  assert.equal(hf.length, 0, 'szablon: brak widocznego komina (tunelu) przed szafką');
  const hb = els.filter((e) => e.appliance === 'hoodbuilt');
  assert.equal(hb.length, 1, 'szablon: okap podszafkowy wpuszczany w szafkę');
  assert.equal(hb[0].transform.y, -62, 'okap pod dnem szafki');
  const doorFront = Math.max.apply(null, els.filter((e) => e.type === 'door').map((d) => d.transform.z + d.thickness / 2));
  assert.ok(hb[0].transform.z + hb[0].depth / 2 < doorFront, 'korpus okapu schowany za frontem szafki');
  // dema: szałwiowa, WOW — zero widocznego komina, jest okap do zabudowy
  resetStore(store); kitchen.setKitchenRun(null); buildKuchniaSzawlowa();
  assert.equal((store.state.elements || []).filter((e) => e.appliance === 'hood').length, 0, 'szałwiowa: bez komina-tunelu');
  assert.ok((store.state.elements || []).some((e) => e.appliance === 'hoodbuilt'), 'szałwiowa: okap do zabudowy w szafce');
  resetStore(store); store.setRoom({ width: KUCHNIA_WOW_ROOM.width, height: KUCHNIA_WOW_ROOM.height, depth: KUCHNIA_WOW_ROOM.depth }); kitchen.setKitchenRun(null); buildKuchniaWow();
  assert.equal((store.state.elements || []).filter((e) => e.appliance === 'hood').length, 0, 'WOW: bez komina-tunelu');
  assert.ok((store.state.elements || []).some((e) => e.appliance === 'hoodbuilt'), 'WOW: okap do zabudowy w szafce');
  const okap = MIESZKANIE_FURNISH.find((f) => f.kind === 'szafka-pod-okap');
  assert.equal(okap.y + okap.overrides.height, MIESZKANIE.h, 'Mieszkanie: szafka z okapem do sufitu 2600');
  const mEls = templates.generateFor('szafka-pod-okap', Object.assign({}, tpl.defaults, { width: 560, height: 1100, depth: 340, shelfCount: 2, materialId: 'm-ash-white18' }));
  assert.equal(mEls.filter((e) => e.appliance === 'hood').length, 0, 'Mieszkanie: bez widocznego komina');
  assert.ok(mEls.some((e) => e.appliance === 'hoodbuilt'), 'Mieszkanie: okap wpuszczany w szafkę');
  // Kuchnia: nadal ma okap (typ hood) jako szafkę do zabudowy
  assert.ok(ROOM_KITCHEN_RUN['Kuchnia'].items.some((i) => i.type === 'hood'), 'Kuchnia: typ hood w układzie');
  assert.equal(kitchen.WALL_BASE_Y + ROOM_KITCHEN_RUN['Kuchnia'].items.find((i) => i.type === 'hood').height, 2500, 'Kuchnia: szafka z okapem 1450–2500');
});

test('S432: łazienka z wanną (ecru, bez mozaiki, 1 mata, ręczniki), mieszkanie i niemowlak (pościel w łóżeczku)', () => {
  const stl = SAMPLE_STYLE['Łazienka z wanną'];
  assert.equal(String(stl.wall).toLowerCase(), '#e9e2d4', 'Łazienka z wanną: ściana ecru');
  assert.equal(String(stl.band.color).toLowerCase(), '#d8c7ae', 'Łazienka z wanną: pas trawertyn');
  const laz = ROOM_FURNISH['Łazienka z wanną'];
  assert.equal(laz.filter((f) => f && f.dec === 'mozaika').length, 0, 'bez mozaikowej siatki');
  assert.equal(laz.filter((f) => f && f.dec === 'dywanik').length, 1, 'jedna mata zamiast dwóch');
  assert.ok(laz.some((f) => f && f.dec === 'wieszak-reczniki'), 'ręczniki wiszą');
  assert.ok(laz.some((f) => f && f.dec === 'galaz-oliwna'), 'zielona gałąź na blacie');
  // niemowlak: pościel w łóżeczku (kołderka, kocyk, poduszka) + drugi obraz + kadr
  resetStore(store);
  const crib = templates.generateFor('lozeczko', Object.assign({}, templates.getTemplate('lozeczko').defaults, { materialId: 'm-white18' }));
  for (const nm of [i18n.tIn('n.duvet', 'pl'), i18n.tIn('n.throw', 'pl'), i18n.tIn('n.pillow', 'pl')]) {
    assert.ok(crib.some((e) => e.name === nm), 'łóżeczko: ' + nm);
  }
  const niem = ROOM_FURNISH['Pokój niemowlaka'];
  assert.equal(niem.filter((f) => f && f.dec === 'obraz-botanika').length, 2, 'niemowlak: 2 obrazy (prawa + lewa ściana)');
  assert.ok(niem.some((f) => f && f.dec === 'lampka') && niem.some((f) => f && f.dec === 'dywan'), 'niemowlak: lampka i dywan');
  // Mieszkanie: bez GLB roślin na podłodze, okap + sofa z poduszkami/pledem
  assert.ok(!MIESZKANIE_FURNISH.some((f) => f && ['monstera-mala', 'monstera-duza', 'fikus'].includes(f.dec)), 'Mieszkanie: bez GLB roślin');
  assert.ok(MIESZKANIE_FURNISH.some((f) => f && f.dec === 'galaz-oliwna'), 'Mieszkanie: gałąź oliwna zamiast kwiatów na stole');
  const APPL = read('public/js/appliances.js');
  assert.ok(/pled oliwkowy/.test(APPL) && /0x7f8a6a/.test(APPL), 'kanapy: pled oliwkowy + poduszki w sadze');
});


test('S432: kadry — Poddasze, Poddasze-szafa, Salon (kanapy+dywan), Pokój niemowlaka; bez dutch angle', () => {
  const rooms = {
    'Poddasze': { w: 4000, d: 3500, h: 2600 },
    'Poddasze — szafa pod skos': { w: 4000, d: 4200, h: 2500 },
    'Salon': { w: 5000, d: 4000, h: 2500 },
    'Pokój niemowlaka': { w: 3200, d: 3400, h: 2500 }
  };
  for (const [name, r] of Object.entries(rooms)) {
    const c = sampleCameraFor(name);
    assert.ok(c, name + ': kadr w sample-camera');
    assert.ok(Math.abs(c.pos[0]) < r.w / 2 && Math.abs(c.pos[2]) < r.d / 2, name + ': kamera w pokoju');
    assert.ok(c.pos[1] > 1200 && c.pos[1] < r.h, name + ': wysokość oczu w pokoju');
    assert.ok(Math.abs(c.target[0]) < r.w / 2 && Math.abs(c.target[2]) < r.d / 2, name + ': cel w pokoju');
    assert.ok(c.target[2] < c.pos[2], name + ': patrzy w głąb pokoju');
  }
  const sz = sampleCameraFor('Poddasze — szafa pod skos');
  assert.ok(sz.target[2] < -1400 && Math.abs(sz.target[0]) < 500 && sz.pos[0] < 0, 'szafa: cel na szafę, start od drzwi');
  const pod = sampleCameraFor('Poddasze');
  assert.ok(pod.pos[0] < 0, 'Poddasze: start z lewej strony (kąt 3/4 na łóżko i skos)');
  const salon = sampleCameraFor('Salon');
  assert.ok(salon.target[0] < 0 && salon.pos[2] > 1500, 'Salon: od przodu, cel w stronę kanap (lewa ściana)');
  assert.ok(salon.pos[1] >= 1500, 'Salon: wysokość kadru z kanapami i dywanem');
});
