// S286: poprawki pokoi przykładowych (B) — Sypialnia, Salon, Pokój nastolatka, Przedpokój, Mieszkanie w bloku.
// Uwagi usera z przycisku Uwaga (25.12 16:30–16:47): 153221-476a, 153305-c4f4, 153322-8611, 153033-b2a3,
// 153909-f80f, 154159-b253, 154226-62cc, 154251-7190, 154455-46df, 154512-bfbd, 154613-eec3, 154635-ff8a, 154706-2a17.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import * as THREE from 'three';
import * as templates from '../../public/js/templates.js';
import * as cm from '../../public/js/cabinet-model.js';
import * as decorations from '../../public/js/decorations.js';
import { sinkCutoutFor } from '../../public/js/sink-types.js';
import { screenNightOn } from '../../public/js/light-kit.js';
import { windowDims, windowLayout } from '../../public/js/window-types.js';
import {
  ROOM_PRESETS, ROOM_FURNISH, ROOM_OPENINGS,
  MIESZKANIE, MIESZKANIE_FURNISH, MIESZKANIE_DOORS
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
function decSize(id) {
  const d = dec(id) || {};
  return { w: d.width || (d.proc ? 600 : 200), h: d.height || 200, d: d.depth || (d.proc ? 500 : 200) };
}
// Elementy szablonu w układzie świata tak jak placeFurniture (obrót -ry, przesunięcie x/z/y).
function worldTemplate(kind, f) {
  const tp = templates.getTemplate(kind);
  const params = Object.assign({}, tp.defaults, f.overrides || {});
  if (f.material) params.materialId = f.material;
  const els = templates.generateFor(kind, params);
  const r = rad(f.ry);
  const cos = Math.cos(r), sin = Math.sin(r);
  const yRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -r);
  els.forEach((e) => {
    const cx = e.transform.x, cz = e.transform.z;
    e.transform.x = cx * cos - cz * sin + f.x;
    e.transform.z = cx * sin + cz * cos + f.z;
    if (f.y) e.transform.y += f.y;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0, 'XYZ'));
    q.premultiply(yRot);
    const ne = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    e.transform.rx = ne.x; e.transform.ry = ne.y; e.transform.rz = ne.z;
  });
  return els;
}

// ── Sypialnia ──
test('S286 Sypialnia (153221-476a): szafa ma 4 szuflady (min. 4), komoda 4 szuflady, półka nad szufladami', () => {
  const ward = ROOM_FURNISH['Sypialnia'].find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.ok(ward, 'szafa przesuwna w Sypialni');
  const cfg = cm.normalizeCabinetConfig(ward.cabinet);
  const lay = cm.computeCabinetLayout(cfg);
  assert.deepEqual(lay.warnings, [], 'bez ostrzeżeń układu');
  const sec2 = cfg.sections[1];
  assert.equal(sec2.modules.filter((m) => m.type === 'drawer-inner').length, 4, 'pion z szufladami: 4 szuflady');
  const els = templates.generateFor('mebel-generyczny', cfg);
  assert.equal(els.filter((e) => e.type === 'drawer').length, 4, 'wygenerowane 4 szuflady');
  // półka leży bezpośrednio nad górną szufladą (jak w S198)
  const drawers = els.filter((e) => e.type === 'drawer');
  const topDrawer = drawers.reduce((a, d) => (d.transform.y + d.height / 2 > a.transform.y + a.height / 2 ? d : a), drawers[0]);
  const drawerTop = topDrawer.transform.y + topDrawer.height / 2;
  const shelves = els.filter((e) => e.type === 'panel' && /Półka|Shelf/i.test(e.name || ''));
  assert.ok(shelves.some((s) => { const gap = (s.transform.y - (s.thickness || 18) / 2) - drawerTop; return gap >= -2 && gap <= 20; }), 'półka bezpośrednio nad szufladami');

  const komoda = ROOM_FURNISH['Sypialnia'].find((f) => f.kind === 'komoda');
  assert.ok(komoda, 'komoda w Sypialni');
  const kel = worldTemplate('komoda', komoda);
  assert.equal(kel.filter((e) => e.type === 'drawer').length, 4, 'komoda: 4 szuflady');
});

test('S286 Sypialnia (153305-c4f4): przyciski lampek nocnych przy łóżku (nad szafkami nocnymi), nie daleko', () => {
  const list = ROOM_FURNISH['Sypialnia'];
  const nightstands = list.filter((f) => f.kind === 'nocna');
  // S307: zamiast osobnego wlacznika i gniazdka - wspolna ramka (modul gniazdka + modul wlacznika) przy kazdej szafce
  const sw = byDec(list, 'wlacznik-swiatla').filter((s) => s.z < -1900);
  const sockets = byDec(list, 'gniazdko').filter((g) => g.z < -1900);
  assert.equal(sw.length, 0, 'brak osobnych przyciskow przy łóżku (S307: wspolna ramka)');
  assert.equal(sockets.length, 0, 'brak osobnych gniazdek przy łóżku (S307: wspolna ramka)');
  const frames = byDec(list, 'ramka-gniazdo-wlacznik');
  assert.equal(frames.length, 2, '2 wspolne ramki przy łóżku');
  frames.forEach((s) => {
    const nearest = nightstands.reduce((a, n) => (Math.abs(n.x - s.x) < Math.abs(a.x - s.x) ? n : a), nightstands[0]);
    assert.ok(Math.abs(nearest.x - s.x) <= 60, 'ramka nad szafką nocną (x ' + s.x + ' vs ' + nearest.x + ')');
    assert.ok(Math.abs(nearest.z - s.z) < 600, 'ramka przy łóżku (z ' + s.z + ' vs ' + nearest.z + ')');
    assert.ok(Math.abs(s.x) <= 1200, 'ramka blisko łóżka, nie w narożniku ściany: ' + s.x);
    assert.ok(s.y >= 600 && s.y <= 1100, 'wysokość ramki: ' + s.y);
  });
  // ramki nad szafkami nocnymi nie nachodzą na siebie
  assert.equal(overlap(aabb(frames[0], dec('ramka-gniazdo-wlacznik').width, 14), aabb(frames[1], dec('ramka-gniazdo-wlacznik').width, 14)), false, 'ramki przy łóżku nie nachodzą na siebie');
});

test('S286 Sypialnia (153322-8611): kwiatek poza zasięgiem skrzydła drzwi i poza komodą', () => {
  const list = ROOM_FURNISH['Sypialnia'];
  const room = roomOf('Sypialnia');
  const f = byDec(list, 'galaz-oliwna')[0];
  assert.ok(f, 'gałąź oliwna w Sypialni');
  const d = dec('galaz-oliwna');
  const b = aabb(f, d.width, d.depth);
  assert.ok(b.x0 >= -room.w / 2 && b.x1 <= room.w / 2 && b.z0 >= -room.d / 2 && b.z1 <= room.d / 2, 'kwiatek w granicach pokoju: ' + JSON.stringify(b));
  // drzwi na ścianie frontowej (pos 0.25, szer. 900) — strefa otwierania skrzydła (900 mm w głąb) wolna
  const door = ROOM_OPENINGS['Sypialnia'].find((o) => o.type === 'door');
  const dx = (door.pos - 0.5) * room.w;
  const swing = { x0: dx - 450, x1: dx + 450, z0: room.d / 2 - 900, z1: room.d / 2 };
  assert.equal(overlap(b, swing), false, 'kwiatek nie stoi w strefie otwierania drzwi: ' + JSON.stringify(b) + ' vs ' + JSON.stringify(swing));
  // nie koliduje z komodą
  const komoda = list.find((x) => x.kind === 'komoda');
  const tp = templates.getTemplate('komoda').defaults;
  const kb = aabb(komoda, tp.width, tp.depth);
  assert.equal(overlap(b, kb), false, 'kwiatek nie wchodzi w komodę');
});

// ── Salon: TV w nocy ──
test('S286 Salon (153033-b2a3): telewizor ekranem do pokoju i świeci w nocy (ekran + światło), po północy gaśnie', () => {
  const tv = ROOM_FURNISH['Salon'].find((f) => f.dec === 'telewizor');
  assert.ok(tv, 'telewizor w Salonie');
  // model ma ekran na lokalnej +Z; sprawdzamy, którą stroną zwrócony jest do pokoju
  const n = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(0, rad(tv.ry), 0));
  assert.ok(n.x < -0.5, 'ekran telewizora zwrócony do wnętrza (-X), a nie do ściany: ' + n.toArray().map((v) => +v.toFixed(2)));

  // źródło: helper w light-kit.js; scene.js stosuje go w emisji i świetle ekranu, także w HDRI
  assert.match(SCENE_SRC, /import \{ lampEffectiveOn, screenNightOn \} from '\.\/light-kit\.js'/, 'scene.js importuje screenNightOn');
  assert.match(SCENE_SRC, /updateScreenGlow\(night\);/, 'ekrany świecą w nocy również w HDRI');
  assert.match(SCENE_SRC, /screenNightOn\(typeof store\.getEl[\s\S]{0,160}?lampIntensity\(screenBase\) : 0\)/, 'światło ekranu respektuje screenNightOn');
  assert.match(SCENE_SRC, /o\.userData\.screenElId = el\.id;/, 'ekran zna swój element');

  // czysty helper: TV „pracuje do 24”
  const tvEl = { id: 'tv1', type: 'model', model: 'telewizor.glb', transform: { x: 2290, y: 530, z: -720 } };
  const monEl = { id: 'm1', type: 'model', model: 'monitor.glb', transform: {} };
  assert.equal(screenNightOn(tvEl, { enabled: false }), true, 'Noc (przełącznik): TV pracuje');
  assert.equal(screenNightOn(tvEl, { enabled: true, hour: 23 }), true, '23:00: TV pracuje');
  assert.equal(screenNightOn(tvEl, { enabled: true, hour: 1 }), false, '01:00: TV zgaszony („do 24”)');
  assert.equal(screenNightOn(monEl, { enabled: true, hour: 1 }), true, 'monitor nie podlega zasadzie „do 24”');

  // harness: sam blok updateScreenGlow
  const a = SCENE_SRC.indexOf('function updateScreenGlow(night) {');
  const b = SCENE_SRC.indexOf('// Oświetlenie sufitowe LED: konfiguracja');
  assert.ok(a > 0 && b > a, 'wycinek updateScreenGlow');
  const src = SCENE_SRC.slice(a, b);
  const mk = (el, sun, f) => {
    const scene = new THREE.Scene();
    const mat = new THREE.MeshStandardMaterial({ emissive: 0x000000, emissiveIntensity: 1 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    mesh.userData = { isScreenMesh: true, screenElId: el.id, screenBaseEmissive: 0, screenBaseIntensity: 1 };
    scene.add(mesh);
    const store = { state: { elements: [el] }, sun, getEl(id) { return id === el.id ? el : null; } };
    const fn = new Function('THREE', 'store', 'scene', 'lampFactor', 'screenNightOn', 'SCREEN_NIGHT_EMISSIVE', 'SCREEN_NIGHT_EMISSIVE_INTENSITY',
      src + '\nreturn { updateScreenGlow };')(THREE, store, scene, () => f, screenNightOn, 0x86b4e6, 1.5);
    return { fn, mat, mesh };
  };
  // tryb Noc (przełącznik Dzien/Noc = sun.enabled false) — TV gra, ekran świeci
  let h = mk(tvEl, { enabled: false }, 1);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissiveIntensity, 1.5, 'Noc: ekran świeci pełną emisją');
  assert.equal(h.mat.emissive.getHex(), 0x86b4e6, 'Noc: chłodna poświata ekranu');
  assert.equal(h.mesh.userData.isLampMesh, true, 'ekran liczony jako lampa (światło nocne)');
  // 01:00 — po północy TV gaśnie
  h = mk(tvEl, { enabled: true, hour: 1 }, 1);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissiveIntensity, 0, '01:00: ekran zgaszony');
  assert.equal(h.mesh.userData.isLampMesh, false, 'zgaszony ekran nie świeci');
  // jasność lampek skaluje ekran tak jak dotąd
  h = mk(tvEl, { enabled: false }, 0.25);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissiveIntensity, 1.5 * 0.25, 'suwak jasności skaluje ekran');
  // dzień: ekran nie świeci (emisja bazowa)
  h = mk(tvEl, { enabled: true, hour: 12 }, 1);
  h.fn.updateScreenGlow(false);
  assert.equal(h.mat.emissiveIntensity, 1, 'dzień: emisja bazowa ekranu');
});

// ── Pokój nastolatka ──
test('S286 Pokój nastolatka (153909-f80f): większe biurko (1400 mm) — akcesoria na blacie, bez kolizji z szafą', () => {
  const list = ROOM_FURNISH['Pokój nastolatka'];
  const desk = list.find((f) => f.kind === 'biurko');
  assert.ok(desk, 'biurko');
  const tp = templates.getTemplate('biurko').defaults;
  const w = (desk.overrides && desk.overrides.width) || tp.width;
  assert.ok(w >= 1400, 'biurko większe (>= 1400): ' + w);
  const db = aabb(desk, w, tp.depth);
  assert.ok(db.z0 >= -1600 + 20, 'biurko w granicach pokoju (Z): ' + db.z0);
  const ward = list.find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  const wb = aabb(ward, ward.cabinet.width, ward.cabinet.depth);
  assert.equal(overlap(db, wb), false, 'biurko nie koliduje z szafą');
  ['monitor', 'klawiatura', 'myszka', 'lampka'].forEach((id) => {
    const f = list.find((x) => x.dec === id);
    assert.ok(f, 'akcesorium: ' + id);
    const ds = decSize(id);
    const b = aabb(f, f.w || ds.w, f.d || ds.d);
    assert.ok(b.x0 >= db.x0 - 1 && b.x1 <= db.x1 + 1 && b.z0 >= db.z0 - 1 && b.z1 <= db.z1 + 1, 'akcesorium w obrysie szerszego blatu: ' + id);
  });
});

// ── Przedpokój ──
test('S286 Przedpokój (154159-b253): okno 300×2000 od podłogi, stałe (fixed), stalowa rama — jak drzwi', () => {
  const win = ROOM_OPENINGS['Przedpokój'].find((o) => o.type === 'window');
  assert.ok(win, 'okno w Przedpokoju');
  assert.equal(win.w, 300, 'szerokość 300');
  assert.equal(win.h, 2000, 'wysokość jak drzwi (2000)');
  assert.equal(win.sill, 0, 'od podłogi');
  assert.equal(win.winType, 'fixed', 'stałe okno (fixed)');
  assert.equal(win.winFrame, 'steel', 'stalowa rama');
  const d = windowDims(win);
  assert.equal(d.top, 2000, 'górna krawędź na wysokości drzwi');
  const lay = windowLayout(win);
  assert.equal(lay.kind, 'fixed', 'układ: szyba stała');
  assert.equal(lay.openable, false, 'nieotwierane');
  assert.equal(lay.handle, null, 'bez klamki');
  // drzwi (domyślnie 2000) i okno mają wspólną górną krawędź i wspólną linię podłogi
  assert.equal(d.sill, 0, 'dolna krawędź okna = podłoga jak drzwi');
  assert.match(SCENE_SRC, /o\.winFrame === 'steel'/, 'scene.js: stalowa rama okna');
  assert.match(SCENE_SRC, /color: 0x3c4046/, 'scene.js: ciemna/stalowa rama');
});

test('S286 Przedpokój (154226-62cc): w szafce z siedziskiem rząd haczyków na kurtki zamiast drążka', () => {
  const hall = ROOM_FURNISH['Przedpokój'].find((f) => f.kind === 'szafka-przedpokoj');
  assert.ok(hall, 'szafka przedpokojowa');
  assert.equal(hall.overrides.hookRail, true, 'włączone haczyki');
  assert.equal(hall.overrides.hangers || 0, 0, 'bez wieszaków na drążku');
  const tp = templates.getTemplate('szafka-przedpokoj');
  const els = templates.generateFor('szafka-przedpokoj', Object.assign({}, tp.defaults, hall.overrides, { materialId: hall.material }));
  assert.ok(els.some((e) => e.appliance === 'hookrail'), 'wygenerowany rząd haczyków (hookrail)');
  assert.equal(els.some((e) => e.appliance === 'hanger-rail'), false, 'brak drążka ubrania');
  assert.equal(els.some((e) => e.type === 'appliance' && e.appliance === 'hanger'), false, 'brak wieszaków');
  // haczyki w otwartej wnęce, pod górną szafką, nad siedziskiem
  const hk = els.find((e) => e.appliance === 'hookrail');
  assert.ok(hk.width >= 800 && hk.width <= 1100, 'szeroki rząd haczyków: ' + hk.width);
  assert.ok(hk.transform.y > hall.overrides.height * 0.6 && hk.transform.y < hall.overrides.height * 0.85, 'haczyki na wysokości kurtki: ' + hk.transform.y);
});

test('S286 Przedpokój (154251-7190): 4 szuflady w szafie przesuwnej na dole, nad nimi półki', () => {
  const entry = ROOM_FURNISH['Przedpokój'].find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  const cfg = cm.normalizeCabinetConfig(entry.cabinet);
  const lay = cm.computeCabinetLayout(cfg);
  assert.deepEqual(lay.warnings, [], 'bez ostrzeżeń układu');
  const items = lay.sections[1].items;
  const drawers = items.filter((it) => it.type === 'drawer-inner');
  assert.equal(drawers.length, 4, '4 szuflady w pionie 2');
  const maxDrawerTop = Math.max.apply(null, drawers.map((d) => d.y1));
  assert.ok(maxDrawerTop <= 900, 'szuflady na dole szafy (góra <= 900 mm): ' + Math.round(maxDrawerTop));
  // nad górną szufladą jest półka
  const shelfAbove = items.find((it) => it.type === 'shelf' && Math.abs(it.y0 - maxDrawerTop) <= 2);
  assert.ok(shelfAbove, 'półka bezpośrednio nad szufladami');
  // drążek został u góry
  const rod = items.find((it) => it.type === 'rod');
  assert.ok(rod && rod.y1 > 1900, 'drążek wysoko: ' + (rod && Math.round(rod.y1)));
});

// ── Mieszkanie w bloku ──
test('S286 Mieszkanie (154455-46df): większy stół (1400×750) + 4 wąskie krzesła; bez kolizji z szafką cargo', () => {
  const list = MIESZKANIE_FURNISH;
  const table = list.find((f) => f.kind === 'stol' && f.z > 1000);
  assert.ok(table, 'stół jadalni');
  assert.ok(table.overrides.width >= 1300 && table.overrides.depth >= 700, 'większy stół: ' + table.overrides.width + '×' + table.overrides.depth);
  const chairs = list.filter((f) => f.kind === 'krzeslo' && f.x > 900 && f.z > 1000);
  assert.equal(chairs.length, 4, '4 krzesła przy stole');
  chairs.forEach((c) => {
    assert.ok((c.overrides && c.overrides.width) <= 400 && (c.overrides && c.overrides.depth) <= 400, 'wąskie krzesło: ' + JSON.stringify(c.overrides));
  });
  // bez kolizji z wysoką szafką cargo (x 960..1520, z 2360..2840) i ścianą z 2840
  const cargo = { x0: 960, x1: 1520, z0: 2360, z1: 2840 };
  const tb = aabb(table, table.overrides.width, table.overrides.depth);
  assert.equal(overlap(tb, cargo), false, 'stół nie wchodzi w szafkę cargo');
  chairs.forEach((c) => {
    const cb = aabb(c, c.overrides.width, c.overrides.depth);
    assert.equal(overlap(cb, cargo), false, 'krzesło nie wchodzi w szafkę cargo: ' + JSON.stringify(cb));
    assert.ok(cb.x0 > 900 && cb.x1 < 3840 && cb.z0 > 500 && cb.z1 < 2840, 'krzesło w aneksie kuchennym: ' + JSON.stringify(cb));
  });
  // 2 krzesła z każdej strony stołu (naprzeciwko stołu, przy dłuższych bokach)
  const north = chairs.filter((c) => c.z < table.z);
  const south = chairs.filter((c) => c.z > table.z);
  assert.equal(north.length, 2, '2 krzesła z jednej strony');
  assert.equal(south.length, 2, '2 krzesła z drugiej strony');
  north.forEach((c) => assert.equal(c.ry, 0, 'krzesło zwrócone do stołu (północ)'));
  south.forEach((c) => assert.equal(c.ry, 180, 'krzesło zwrócone do stołu (południe)'));
});

test('S286 Mieszkanie (154512-bfbd / 154706-2a17): blat kuchni ma wycięcie pod zlew zgodne ze zlewem', () => {
  const list = MIESZKANIE_FURNISH;
  // kuchnia w Mieszkaniu jest ręczna (bez wpisu kitchenRun) — blat budowany szablonem z wycięciem wprost w overrides
  assert.equal(list.some((f) => f.kitchenRun), false, 'Mieszkanie: kuchnia nie jest ciągiem kreatora 2D');
  const blat = list.find((f) => f.kind === 'blat');
  assert.ok(blat && Array.isArray(blat.overrides.cutouts) && blat.overrides.cutouts.length === 1, 'wycięcie podane w blacie');
  const sink = list.find((f) => f.dec === 'zlew' && f.x > 0 && f.y > 500);
  assert.ok(sink, 'zlew kuchenny');
  const els = worldTemplate('blat', blat);
  const top = els.find((e) => e.type === 'panel' && e.isCountertop);
  const c = top.cutouts && top.cutouts.find((x) => x.type === 'sink');
  assert.ok(c, 'wycięcie typu sink w blacie');
  const sd = decSize('zlew');
  const exp = sinkCutoutFor('bowl', sd.w, sd.d);
  assert.equal(c.w, exp.w, 'szerokość wycięcia wg zlewu');
  assert.equal(c.d, exp.d, 'głębokość wycięcia wg zlewu');
  assert.ok(c.w < sd.w && c.d < sd.d, 'wycięcie mniejsze od zlewu (ramka zakrywa krawędź)');
  // środek wycięcia w układzie świata = środek zlewu
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(top.transform.rx || 0, top.transform.ry || 0, top.transform.rz || 0, 'XYZ'));
  const wc = new THREE.Vector3(c.x - top.width / 2, -top.height / 2 + c.front + c.d / 2, 0).applyQuaternion(q)
    .add(new THREE.Vector3(top.transform.x, top.transform.y, top.transform.z));
  assert.ok(Math.abs(wc.x - sink.x) <= 1, 'środek wycięcia X = zlew: ' + wc.x.toFixed(1) + ' vs ' + sink.x);
  assert.ok(Math.abs(wc.z - sink.z) <= 1, 'środek wycięcia Z = zlew: ' + wc.z.toFixed(1) + ' vs ' + sink.z);
  // marginesy >= 40 mm od krawędzi blatu
  assert.ok(c.x - c.w / 2 >= 40 && top.width - (c.x + c.w / 2) >= 40, 'marginesy boczne wycięcia');
  assert.ok(c.front >= 40 && top.height - (c.front + c.d) >= 40, 'marginesy przód/tył wycięcia');
});

test('S286 Mieszkanie (154706-2a17): pralka nie blokuje przejścia w drzwiach łazienki (>= 600 mm)', () => {
  const list = MIESZKANIE_FURNISH;
  const pr = list.find((f) => f.dec === 'pralka');
  assert.ok(pr, 'pralka');
  const d = dec('pralka');
  const b = aabb(pr, d.width, d.depth);
  const door = MIESZKANIE_DOORS.find((x) => x.x === -1700);
  assert.ok(door, 'drzwi łazienki');
  assert.ok(b.x0 >= -3840 && b.x1 <= -1760 && b.z0 >= 560 && b.z1 <= 2840, 'pralka w łazience: ' + JSON.stringify(b));
  // otwór drzwi z 1700..2500; pralka nie może zabierać więcej niż 200 mm z 800 mm przejścia
  const intr = Math.max(0, Math.min(2500, b.z1) - Math.max(1700, b.z0));
  assert.ok(800 - intr >= 600, 'wolne przejście w drzwiach >= 600 mm: ' + (800 - intr));
  assert.ok(b.x1 < door.x - door.w, 'pralka poza zasięgiem otwartego skrzydła drzwi');
  // S609: kosz na pranie przeniesiony pod okno (poza strefą otwarcia drzwi pralki; wcześniej stał przed drzwiami)
  const kosz = list.find((f) => f.dec === 'kosz-na-pranie');
  assert.ok(kosz && kosz.x < -1760 && kosz.z > 1600, 'kosz na pranie w łazience pod oknem, poza strefą drzwi pralki');
  // S609: strefa otwarcia drzwi pralki (600x500 przed frontem) wolna od WC i innych sprzętów
  const wcI = list.find((f) => f.dec === 'wc');
  const wcB = aabb(wcI, dec('wc').width, dec('wc').depth);
  // strefa wg obrotu 90° (front +X): x pr.x+300..pr.x+800, z pr.z-300..pr.z+300
  const zone90 = { x0: pr.x + 300, x1: pr.x + 800, z0: pr.z - 300, z1: pr.z + 300 };
  assert.equal(overlap(zone90, wcB), false, 'drzwi pralki nie wchodzą na WC');
});

test('S286 Mieszkanie (154613-eec3): szafa w sypialni ma 4 szuflady', () => {
  const w = MIESZKANIE_FURNISH.find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.ok(w, 'szafa przesuwna');
  const cfg = cm.normalizeCabinetConfig(w.cabinet);
  const lay = cm.computeCabinetLayout(cfg);
  assert.deepEqual(lay.warnings, [], 'bez ostrzeżeń układu');
  const drawers = cfg.sections.flatMap((s) => s.modules.filter((m) => m.type === 'drawer-inner'));
  assert.equal(drawers.length, 4, '4 szuflady w szafie (było 2)');
});

test('S286 Mieszkanie (154635-ff8a): małe szafki nocne z lampkami i gniazdkami po obu stronach łóżka', () => {
  const list = MIESZKANIE_FURNISH;
  const bed = list.find((f) => f.kind === 'lozko');
  assert.ok(bed, 'łóżko');
  const bt = templates.getTemplate('lozko').defaults;
  assert.equal(bt.width, 1600, 'łóżko 1600');
  const nightstands = list.filter((f) => f.kind === 'nocna');
  assert.equal(nightstands.length, 2, '2 szafki nocne');
  nightstands.forEach((n) => {
    const nearBedX = Math.abs(Math.abs(n.x - bed.x) - (bt.width / 2 + 225)) <= 5;
    assert.ok(nearBedX, 'szafka przy boku łóżka: x=' + n.x);
    assert.ok(Math.abs(n.z - bed.z) < 1000, 'szafka przy zagłówku: z=' + n.z);
    // lampka na szafce
    const lamp = byDec(list, 'lampka').find((l) => Math.abs(l.x - n.x) < 1 && Math.abs(l.z - n.z) < 1);
    assert.ok(lamp, 'lampka na szafce nocnej (' + n.x + ')');
    assert.equal(lamp.y, 500, 'lampka na blacie szafki nocnej (500)');
    // gniazdko na ścianie za szafką (nad blatem)
    const sock = byDec(list, 'gniazdko-podwojne').find((g) => Math.abs(g.x - n.x) < 1 && g.z < -2800);
    assert.ok(sock, 'gniazdko przy szafce nocnej (' + n.x + ')');
    assert.ok(sock.y >= 500 && sock.y <= 900, 'gniazdko nad szafką nocną: ' + sock.y);
  });
  // szafki nie kolidują z łóżkiem ani z szafą
  const nd = templates.getTemplate('nocna').defaults;
  nightstands.forEach((n) => {
    const nb = aabb(n, nd.width, nd.depth);
    const bedB = aabb(bed, bt.width, bt.depth);
    assert.equal(overlap(nb, bedB), false, 'szafka nocna nie wchodzi w łóżko');
    nightstands.forEach((m) => { if (m !== n) assert.equal(overlap(nb, aabb(m, nd.width, nd.depth)), false, 'szafki nocne się nie nakładają'); });
  });
  // monstera w sypialni nie koliduje z nowymi szafkami
  const mon = byDec(list, 'galaz-oliwna')[0];
  assert.ok(mon, 'gałąź oliwna w sypialni');
  const md = dec('galaz-oliwna');
  nightstands.forEach((n) => {
    assert.equal(overlap(aabb(mon, md.width, md.depth), aabb(n, nd.width, nd.depth)), false, 'monstera nie koliduje z szafką nocną');
  });
});
