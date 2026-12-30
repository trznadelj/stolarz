// S255: uwagi Kasi do pomieszczeń przykładowych — Łazienka, Garaż, Poddasze/Sypialnia,
// Pralnia, Pokój nastolatka, Salon — wariant 2, Salon boho, Łazienka z wanną, Mieszkanie w bloku.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as decorations from '../../public/js/decorations.js';
import * as templates from '../../public/js/templates.js';
import * as cm from '../../public/js/cabinet-model.js';
import { windowDims } from '../../public/js/window-types.js';
import {
  ROOM_PRESETS, ROOM_FURNISH, ROOM_OPENINGS,
  MIESZKANIE, MIESZKANIE_FURNISH, MIESZKANIE_OPENINGS, MIESZKANIE_DOORS
} from '../../public/js/rooms-data.js';

const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');

const dec = (id) => decorations.decorationById(id);
const byDec = (list, id) => (list || []).filter((f) => f && f.dec === id);
const roomOf = (name) => ROOM_PRESETS.find((p) => p.name === name);
const rad = (ry) => ((ry || 0) * Math.PI) / 180;

function aabb(f, w, d) {
  const r = rad(f.ry);
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  const hx = c * w / 2 + s * d / 2, hz = s * w / 2 + c * d / 2;
  return { x0: f.x - hx, x1: f.x + hx, z0: f.z - hz, z1: f.z + hz };
}
function overlap(a, b) { return Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.z1, b.z1) > Math.max(a.z0, b.z0); }
function gap2(a, b) { const gx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1); const gz = Math.max(0, a.z0 - b.z1, b.z0 - a.z1); return Math.hypot(gx, gz); }
function decSize(id) {
  const d = dec(id) || {};
  return { w: d.width || (d.proc ? 600 : 200), h: d.height || 200, d: d.depth || (d.proc ? 500 : 200) };
}

test('S255/S285 Łazienka: wieszak ręczników między umywalką a prysznicem, szczotka przy muszli, pasek LED nad lustrem + włącznik', () => {
  const laz = ROOM_FURNISH['Łazienka'];
  const room = roomOf('Łazienka');
  const wcF = byDec(laz, 'wc')[0];
  const wcD = dec('wc');
  assert.ok(wcF && wcD, 'WC w Łazience');
  const wc = aabb(wcF, wcD.width, wcD.depth);
  const rails = byDec(laz, 'wieszak-reczniki');
  assert.equal(rails.length, 1, 'jeden wieszak na ręczniki');
  const railF = rails[0];
  const railD = dec('wieszak-reczniki');
  const rail = aabb(railF, railF.w || railD.width, railD.depth);
  assert.equal(overlap(rail, wc), false, 'wieszak nie wisi nad WC');
  const mc = laz.find((f) => f.kind === 'szafka-lustro');
  assert.ok(mc, 'szafka z lustrem');
  const showerF = byDec(laz, 'prysznic')[0], showerD = dec('prysznic');
  const shower = aabb(showerF, showerD.width, showerD.depth);
  assert.equal(overlap(rail, shower), false, 'wieszak poza kabiną prysznicową');
  const basinRight = mc.x + mc.overrides.width / 2;
  assert.ok(rail.x0 >= basinRight - 10 && rail.x0 <= basinRight + 400, 'wieszak obok umywalki: ' + Math.round(rail.x0) + ' vs ' + Math.round(basinRight));
  assert.ok(shower.x0 - rail.x1 >= 20 && shower.x0 - rail.x1 <= 250, 'wieszak bliżej prysznica: ' + Math.round(shower.x0 - rail.x1) + ' mm');
  assert.ok(rail.z0 <= -room.d / 2 + 40 && rail.z1 <= room.d / 2 - 20, 'wieszak na ścianie tylnej: ' + JSON.stringify(rail));
  const railBarY = railF.y + (railF.h || railD.height) - 30;
  assert.ok(railBarY >= 1200 && railBarY <= 1600, 'drążek wieszaka 1,2–1,6 m nad podłogą: ' + railBarY);
  // szczotka: przy muszli (5–10 cm), przy ścianie, nie na środku pokoju
  const brushF = byDec(laz, 'szczotka-wc')[0];
  const brushD = dec('szczotka-wc');
  assert.ok(brushF, 'szczotka WC');
  const brush = aabb(brushF, brushD.width, brushD.depth);
  assert.equal(overlap(brush, wc), false, 'szczotka nie wchodzi w muszlę');
  const brushGap = gap2(brush, wc);
  assert.ok(brushGap >= 40 && brushGap <= 100, 'szczotka 5–10 cm od muszli: ' + Math.round(brushGap) + ' mm');
  const wallFace = room.w / 2 - 20;
  assert.ok(wallFace - brush.x1 <= 15, 'szczotka przy prawej ścianie: ' + Math.round(wallFace - brush.x1) + ' mm');
  assert.ok(Math.hypot(brushF.x, brushF.z) > 900, 'szczotka nie stoi na środku pokoju');
  // S285: pasek LED nad lustrem (zamiast kinkietu) + włącznik lampy przy lustrze
  const led = byDec(laz, 'pasek-led');
  assert.equal(led.length, 1, 'pasek LED nad lustrem');
  const ln = led[0], ld = dec('pasek-led');
  assert.equal(ld.proc, 'led-strip', 'pasek LED to lampa liniowa (led-strip)');
  assert.ok(decorations.isLampElement({ type: 'appliance', appliance: ld.proc }), 'pasek LED jest lampą (emisja, włącznik)');
  assert.ok(decorations.LAMP_PROCS.includes('led-strip'), 'led-strip w LAMP_PROCS');
  assert.match(SCENE_SRC, /'led-strip':\s*[0-9.]+/, 'scene.js: światło punktowe nocą dla paska LED (LAMP_PROC_DY)');
  assert.ok(Math.abs(ln.x - mc.x) <= 150, 'pasek LED nad lustrem: x=' + ln.x);
  assert.ok(ln.y >= mc.y + mc.overrides.height && ln.y + (ln.h || ld.height) <= room.h, 'pasek LED nad szafką z lustrem: ' + ln.y + '..' + (ln.y + (ln.h || ld.height)));
  const backFace = -room.d / 2 + 20;
  const lBack = ln.z - (ln.d || ld.depth) / 2;
  assert.ok(lBack - backFace >= 0 && lBack - backFace <= 20, 'pasek LED przy tylnej ścianie (nad lustrem): ' + Math.round(lBack - backFace) + ' mm');
  assert.equal(byDec(laz, 'kinkiet').length, 0, 'kinkiet zastąpiony paskiem LED');
  // S373: włącznik paska LED i gniazdko w jednej ramce przy lustrze (uwaga: kontakty razem)
  const sw = byDec(laz, 'ramka-gniazdo-wlacznik');
  assert.equal(sw.length, 1, 'włącznik lampy + gniazdko w jednej ramce przy lustrze');
  const swD = dec('ramka-gniazdo-wlacznik');
  assert.equal(swD.proc, 'socket-switch', 'ramka łączona (socket-switch)');
  assert.ok(Math.abs(sw[0].x - mc.x) <= 500 && Math.abs(sw[0].z - ln.z) <= 80, 'ramka przy lustrze/umywalce: ' + sw[0].x + ',' + sw[0].z);
});

test('S255/S255c Garaż: czarna szafka stoi na podłodze przy ścianie, bez zlewu (decyzja klienta)', () => {
  const gr = ROOM_FURNISH['Garaż'];
  const room = roomOf('Garaż');
  assert.equal(byDec(gr, 'zlew').length, 0, 'Garaż bez zlewu (usunięty w S255c)');
  const black = gr.find((f) => f.cabinet && f.cabinet.materialId === 'm-anthracite18');
  assert.ok(black, 'czarna szafka (antracyt) w Garażu');
  assert.equal(black.y || 0, 0, 'czarna szafka stoi na podłodze (y=0)');
  assert.notEqual(black.cabinet.type, 'wiszaca', 'to już nie szafka wisząca');
  // S316 (uwaga 20251225-203425-0b23): bez cokołu/blendy przy podłodze
  assert.ok(black.cabinet.plinth && black.cabinet.plinth.enabled === false, 'bez cokołu');
  // S290 (uwaga 20261225-160401-b029): szafka na całą wysokość (do sufitu), zamiast niskiej 850
  assert.ok(black.cabinet.height >= room.h - 40 && black.cabinet.height <= room.h - 10, 'szafka na całą wysokość: ' + black.cabinet.height);
  const cab = aabb(black, black.cabinet.width, black.cabinet.depth);
  const wallFace = -room.w / 2 + 20;
  assert.ok(Math.abs(cab.x0 - wallFace) <= 5, 'szafka dosunięta do lewej ściany: ' + Math.round(cab.x0 - wallFace) + ' mm');
  assert.ok(cab.z0 >= -room.d / 2 + 20 && cab.z1 <= room.d / 2 - 20 && cab.x1 <= room.w / 2 - 20, 'szafka w granicach Garażu');
});

function slidingDrawerGeometry(f) {
  const cfg = cm.normalizeCabinetConfig(f.cabinet);
  const els = templates.generateFor('mebel-generyczny', cfg);
  const doors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
  const drawers = els.filter((e) => e.type === 'drawer');
  const doorBack = Math.min.apply(null, doors.map((d) => d.transform.z - (d.thickness || 18) / 2));
  // S416: szuflady mają dimsV 2 (części) — front na z + frontThickness; stare 'whole' miały środek bryły w z + depth/2
  const frontPlane = (d) => (d.dimsV === 2 ? d.transform.z + (d.frontThickness || 18) : d.transform.z + d.depth / 2 + (d.frontThickness || d.thickness || 18));
  const gaps = drawers.map((d) => doorBack - frontPlane(d));
  const openLeaves = doors.map((d, i) => ({ d, open: (f.openDoors && Number(f.openDoors[i])) || 0 }))
    .filter((x) => x.open > 0.5)
    .map((x) => {
      const tr = x.d.slideTravel != null ? x.d.slideTravel : x.d.width * 0.75;
      const dx = (x.d.slideDir || 1) * tr * x.open;
      return { x0: x.d.transform.x - x.d.width / 2 + dx, x1: x.d.transform.x + x.d.width / 2 + dx };
    });
  const drawerRanges = drawers.map((d) => ({ x0: d.transform.x - d.width / 2, x1: d.transform.x + d.width / 2 }));
  return { doors, drawers, gaps, openLeaves, drawerRanges };
}

test('S255 Poddasze i Sypialnia: szuflady w szafie przesuwnej są wewnątrz (za frontem), otwarte skrzydło ich nie zasłania', () => {
  resetStore(store);
  for (const room of ['Poddasze', 'Sypialnia']) {
    const f = ROOM_FURNISH[room].find((x) => x.cabinet && x.cabinet.type === 'przesuwna');
    assert.ok(f, room + ': szafa przesuwna');
    const g = slidingDrawerGeometry(f);
    assert.ok(g.drawers.length >= 2, room + ': szuflady w szafie');
    g.gaps.forEach((gap) => assert.ok(gap >= 60, room + ': front szuflady cofnięty za front szafy o min. 60 mm: ' + Math.round(gap)));
    assert.equal(g.openLeaves.length, 1, room + ': jedno skrzydło otwarte w przykładzie');
    for (const lv of g.openLeaves) {
      for (const dr of g.drawerRanges) {
        const ov = Math.min(lv.x1, dr.x1) - Math.max(lv.x0, dr.x0);
        assert.ok(ov <= 1, room + ': otwarte skrzydło nie zasłania szuflad (nakładka ' + Math.round(ov) + ' mm)');
      }
    }
  }
});

test('S255 Poddasze — szafa pod skos: szuflady cofnięte w głąb szafy (nie na skrzydłach)', () => {
  resetStore(store);
  const f = ROOM_FURNISH['Poddasze — szafa pod skos'].find((x) => x.kind === 'szafa-przesuwna');
  const tpl = templates.getTemplate('szafa-przesuwna');
  const els = templates.generateFor('szafa-przesuwna', Object.assign({}, tpl.defaults, f.overrides, { materialId: f.material }));
  const doors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
  const drawers = els.filter((e) => e.type === 'drawer');
  assert.ok(doors.length >= 3 && drawers.length >= 3, 'skrzydła i szuflady');
  const doorBack = Math.min.apply(null, doors.map((d) => d.transform.z - (d.thickness || 18) / 2));
  drawers.forEach((d) => {
    const front = d.transform.z + d.depth / 2 + (d.frontThickness || d.thickness || 18);
    assert.ok(doorBack - front >= 60, 'front szuflady za tyłem skrzydła o min. 60 mm: ' + Math.round(doorBack - front));
    assert.ok(d.transform.z - d.depth / 2 >= -f.overrides.depth / 2, 'skrzynia szuflady nie wychodzi za tył szafy');
  });
});

test('S255/S285 Pralnia: słupek usunięty (S285), szafki wiszące nad ciągiem, deska po prawej', () => {
  const pr = ROOM_FURNISH['Pralnia'];
  const room = roomOf('Pralnia');
  assert.equal(pr.filter((f) => f.cabinet).length, 0, 'brak słupka w Pralni (usunięty w S285)');
  const hanging = pr.filter((f) => f.kind === 'szafka-wiszaca');
  assert.ok(hanging.length >= 3, 'szafki wiszące nad ciągiem');
  assert.equal(hanging.some((f) => f.x < -700), false, 'brak samotnej wiszącej szafki na lewej ścianie');
  hanging.forEach((f) => assert.ok(f.z <= -900, 'szafki wiszące nad ciągiem na tylnej ścianie: ' + f.z));
  const board = pr.find((f) => f.dec === 'deska-do-prasowania');
  const bd = decSize('deska-do-prasowania');
  const bb = aabb(board, bd.w, bd.d);
  assert.ok(board.x > 800, 'deska po prawej stronie');
  assert.ok(bb.x0 >= -room.w / 2 + 20 && bb.x1 <= room.w / 2 - 20 && bb.z0 >= -room.d / 2 + 20 && bb.z1 <= room.d / 2 - 20, 'deska w granicach pokoju');
});

test('S255 Pokój nastolatka: biurko pod prawą ścianą, droga do okna wolna, akcesoria na biurku', () => {
  const list = ROOM_FURNISH['Pokój nastolatka'];
  const room = roomOf('Pokój nastolatka');
  const desk = list.find((f) => f.kind === 'biurko');
  assert.ok(desk, 'biurko');
  const tpl = templates.getTemplate('biurko').defaults;
  const dw = (desk.overrides && desk.overrides.width) || tpl.width;
  const dd = tpl.depth, dh = tpl.height;
  const db = aabb(desk, dw, dd);
  const faceR = room.w / 2 - 20;
  assert.ok(Math.abs(db.x1 - faceR) <= 2, 'biurko plecami przy prawej ścianie: x1=' + Math.round(db.x1));
  const win = (ROOM_OPENINGS['Pokój nastolatka'] || []).find((o) => o.type === 'window');
  const winC = (win.pos - 0.5) * room.w, wh = (win.w || 1200) / 2;
  const w1 = winC + wh;
  const backFace = -room.d / 2 + 20;
  assert.ok(db.x0 > w1 + 300, 'biurko nie zasłania okna: x0=' + Math.round(db.x0) + ' > ' + Math.round(w1 + 300));
  assert.ok(db.z0 - backFace >= 300, 'dojście do okna wolne (odstęp od ściany okiennej): ' + Math.round(db.z0 - backFace) + ' mm');
  const ward = list.find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  const wb = aabb(ward, ward.cabinet.width, ward.cabinet.depth);
  assert.equal(overlap(db, wb), false, 'biurko nie koliduje z szafą');
  ['monitor', 'klawiatura', 'myszka', 'lampka'].forEach((id) => {
    const f = list.find((x) => x.dec === id);
    assert.ok(f, 'akcesorium biurka: ' + id);
    assert.equal(f.y, dh, 'akcesorium na blacie (y=' + dh + '): ' + id);
    const ds = decSize(id);
    const b = aabb(f, f.w || ds.w, f.d || ds.d);
    assert.ok(b.x0 >= db.x0 - 1 && b.x1 <= db.x1 + 1 && b.z0 >= db.z0 - 1 && b.z1 <= db.z1 + 1, 'akcesorium w obrysie blatu: ' + id);
  });
  const chair = list.find((f) => f.dec === 'fotel-nowoczesny');
  assert.ok(chair && chair.x < db.x0, 'fotel przed biurkiem (po stronie wnętrza)');
});

test('S255 Salon — wariant 2: stolik pomocniczy zdjęty z wejścia (drzwi wolne)', () => {
  const w2 = ROOM_FURNISH['Salon — wariant 2'];
  const room = roomOf('Salon — wariant 2');
  const door = (ROOM_OPENINGS['Salon — wariant 2'] || []).find((o) => o.type === 'door');
  const doorX = (door.pos - 0.5) * room.w;
  const doorW = door.w || 900;
  const frontFace = room.d / 2 - 20;
  const entry = { x0: doorX - doorW / 2, x1: doorX + doorW / 2, z0: frontFace - 900, z1: frontFace };
  const tables = w2.filter((f) => f.kind === 'stol');
  assert.ok(tables.length >= 2, 'ława + stolik');
  const side = tables.find((t) => t.overrides && t.overrides.height >= 480);
  assert.ok(side, 'stolik pomocniczy');
  const sb = aabb(side, side.overrides.width, side.overrides.depth);
  assert.equal(overlap(sb, entry), false, 'stolik pomocniczy poza strefą wejścia');
  assert.ok(side.x < 0, 'stolik po lewej stronie kanapy: x=' + side.x);
  tables.forEach((t) => {
    const b = aabb(t, t.overrides.width, t.overrides.depth);
    assert.equal(overlap(b, entry), false, 'żaden stolik nie stoi na drzwiach wejściowych');
    assert.ok(b.x0 >= -room.w / 2 && b.x1 <= room.w / 2 && b.z0 >= -room.d / 2 && b.z1 <= room.d / 2, 'stolik w granicach pokoju');
  });
  const lamp = byDec(w2, 'lampka')[0];
  assert.ok(lamp && Math.hypot(lamp.x - side.x, lamp.z - side.z) < 50, 'lampka przeniesiona razem ze stolikiem');
  const sofa = w2.find((f) => f.dec === 'sofa-3');
  const sd = decSize('sofa-3');
  const sofaB = aabb(sofa, sd.w, sd.d);
  assert.equal(overlap(sb, sofaB), false, 'stolik nie nachodzi na kanapę');
});

test('S255 Salon boho: oba okna jednolite (dwudzielne, 1600 x 1200)', () => {
  const ops = ROOM_OPENINGS['Salon boho'] || [];
  const wins = ops.filter((o) => o.type === 'window');
  assert.ok(wins.length >= 2, 'dwa okna');
  const dims = wins.map((o) => windowDims(o));
  wins.forEach((o, i) => {
    assert.equal(o.w, 1600, 'okno ' + (i + 1) + ': szerokość 1600');
    assert.equal(o.winType || 'double', 'double', 'okno ' + (i + 1) + ': typ double');
    assert.equal(dims[i].sashes, 2, 'okno ' + (i + 1) + ': 2 skrzydła');
    assert.equal(dims[i].style, 'casement', 'okno ' + (i + 1) + ': styl casement');
  });
  wins.forEach((o, i) => {
    assert.equal(dims[i].w, dims[0].w);
    assert.equal(dims[i].h, dims[0].h);
    assert.equal(dims[i].sill, dims[0].sill);
  });
  const list = ROOM_FURNISH['Salon boho'];
  const zaluzje = byDec(list, 'zaluzje')[0], zaslony = byDec(list, 'zaslony')[0];
  assert.ok(zaluzje && zaslony, 'osłony okien');
  assert.equal(zaluzje.w, wins[0].w, 'żaluzje na szerokość okna');
  assert.equal(zaslony.w, wins[0].w, 'zasłony na szerokość okna');
});

test('S255/S285 Łazienka z wanną: ręczniki przy kabinie (prawa strona) i przy umywalce (lewa ściana)', () => {
  const list = ROOM_FURNISH['Łazienka z wanną'];
  const room = roomOf('Łazienka z wanną');
  const rails = byDec(list, 'wieszak-reczniki');
  assert.ok(rails.length >= 3, 'trzy wieszaki na ręczniki (2 przy kabinie + 1 przy umywalce)');
  const rightRails = rails.filter((r) => r.x > 0);
  const leftRails = rails.filter((r) => r.x < 0);
  assert.ok(rightRails.length >= 2, 'dwa wieszaki po prawej stronie (prawa ściana)');
  assert.ok(leftRails.length >= 1, 'wieszak przy umywalce (lewa ściana)');
  const van = list.find((f) => f.kind === 'szafka-pod-umywalke');
  leftRails.forEach((r) => {
    const rd0 = dec('wieszak-reczniki');
    const b = aabb(r, r.w || rd0.width, rd0.depth);
    assert.ok(Math.abs(b.x0 - (-room.w / 2 + 20)) <= 10, 'wieszak przy lewej ścianie: ' + Math.round(b.x0));
    assert.ok(Math.abs(r.z - van.z) <= 900, 'wieszak blisko umywalki: ' + r.z + ' vs ' + van.z);
  });
  const sh = list.find((f) => f.dec === 'prysznic');
  const sd = dec('prysznic');
  const shower = aabb(sh, sd.width, sd.depth);
  const railD = dec('wieszak-reczniki');
  let best = null;
  rightRails.forEach((r) => {
    const b = aabb(r, r.w || railD.width, railD.depth);
    assert.equal(overlap(b, shower), false, 'wieszak poza kabiną');
    const gap = gap2(b, shower);
    if (!best || gap < best.gap) best = { gap, r, b };
  });
  assert.ok(best.gap <= 150, 'wieszak tuż przy kabinie: ' + Math.round(best.gap) + ' mm');
  assert.ok(Math.abs(best.b.x1 - (room.w / 2 - 20)) <= 10, 'wieszak przy prawej ścianie');
});

test('S255 Mieszkanie w bloku: umywalka poza drzwiami, wieszaki przy umywalce i kabinie', () => {
  const mi = MIESZKANIE_FURNISH;
  const sink = mi.find((f) => f.dec === 'zlew' && f.z > 500 && f.x < -1700);
  assert.ok(sink, 'zlew w łazience mieszkania');
  const cab = mi.find((f) => f.cabinet && Math.abs(f.x - sink.x) < 1 && Math.abs(f.z - sink.z) < 1);
  assert.ok(cab, 'szafka pod umywalką');
  const cabB = aabb(cab, cab.cabinet.width, cab.cabinet.depth);
  const sd = decSize('zlew');
  const sinkB = aabb(sink, sink.w || sd.w, sd.d);
  const door = MIESZKANIE_DOORS.find((d) => d.x === -1700);
  assert.ok(door, 'drzwi łazienki');
  const swingX = door.x - door.w; // skrzydło otwierane do łazienki (w głąb pomieszczenia, -X)
  assert.ok(cabB.x1 < swingX - 100, 'umywalka poza zasięgiem skrzydła drzwi: ' + Math.round(cabB.x1) + ' < ' + Math.round(swingX - 100));
  assert.ok(sinkB.x1 < swingX - 100, 'zlew poza zasięgiem skrzydła drzwi');
  [cabB, sinkB].forEach((b) => assert.ok(b.x0 >= -3840 && b.x1 <= -1760 && b.z0 >= 560 && b.z1 <= 2840, 'umywalka w łazience'));
  const rails = byDec(mi, 'wieszak-reczniki');
  assert.ok(rails.length >= 2, 'wieszaki na ręczniki przy umywalce i kabinie');
  const rd = dec('wieszak-reczniki');
  const nearBasin = rails.find((r) => r.x < -3600);
  assert.ok(nearBasin, 'wieszak przy umywalce (lewa ściana)');
  const nb = aabb(nearBasin, nearBasin.w || rd.width, rd.depth);
  assert.ok(gap2(nb, cabB) <= 100, 'wieszak tuż przy umywalce: ' + Math.round(gap2(nb, cabB)) + ' mm');
  const shower = mi.find((f) => f.dec === 'prysznic');
  const shD = dec('prysznic');
  const shB = aabb(shower, shD.width, shD.depth);
  const nearCabin = rails.find((r) => r.z < 1000 && r.x > -3300);
  assert.ok(nearCabin, 'wieszak przy kabinie (ściana tylna)');
  const nc = aabb(nearCabin, nearCabin.w || rd.width, rd.depth);
  assert.ok(gap2(nc, shB) <= 150, 'wieszak tuż przy kabinie: ' + Math.round(gap2(nc, shB)) + ' mm');
  [nb, nc].forEach((b) => assert.ok(b.x0 >= -3840 && b.x1 <= -1760 && b.z0 >= 560 && b.z1 <= 2840, 'wieszak w łazience'));
  // S286: pralka przeniesiona z pod okna (blokowała wejście) w lewy tylny narożnik — przejście w drzwiach (800) wolne
  const pr = mi.find((f) => f.dec === 'pralka');
  assert.ok(pr, 'pralka w łazience mieszkania');
  const prD = dec('pralka');
  const prB = aabb(pr, prD.width, prD.depth);
  assert.ok(prB.x0 >= -3840 && prB.x1 <= -1760 && prB.z0 >= 560 && prB.z1 <= 2840, 'pralka w łazience: ' + JSON.stringify(prB));
  // otwór drzwi: z 1700..2500 przy x=-1700; wolna szerokość przejścia = 800 − kolizja pralki z tym pasem
  const intr = Math.max(0, Math.min(2500, prB.z1) - Math.max(1700, prB.z0));
  assert.ok(800 - intr >= 600, 'przejście w drzwiach >= 600 mm: ' + (800 - intr));
  // skrzydło drzwi (x -2500) nie uderza w pralkę
  assert.ok(prB.x1 < door.x - door.w, 'pralka poza zasięgiem skrzydła drzwi: ' + Math.round(prB.x1));
});
