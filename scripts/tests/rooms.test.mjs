import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as cabinet from '../../public/js/cabinet.js';
import * as cm from '../../public/js/cabinet-model.js';
import * as drc from '../../public/js/drc.js';
import { ROOM_PRESETS, ROOM_FURNISH, ROOM_OPENINGS, MIESZKANIE_FURNISH, ROOM_KITCHEN_RUN, SAMPLE_STYLE, MIESZKANIE, MIESZKANIE_STYLE, MIESZKANIE_OPENINGS } from '../../public/js/rooms-data.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as decorations from '../../public/js/decorations.js';
import { applianceGroup } from '../../public/js/appliances.js';

const entries = (list) => (list || []).filter((f) => f && f.cabinet);

// Generuje elementy szablonu w układzie świata tak jak aplikacja (placeFurniture: obrót -ry i przesunięcie).
function worldTemplate(kind, f) {
  const tp = templates.getTemplate(kind);
  const params = Object.assign({}, tp.defaults, f.overrides || {});
  if (f.material) params.materialId = f.material;
  const els = templates.generateFor(kind, params);
  const rad = ((f.ry || 0) * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const yRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rad);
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

function aabb(f, w, d) {
  const ry = ((f.ry || 0) * Math.PI) / 180;
  const hx = Math.abs(Math.cos(ry)) * w / 2 + Math.abs(Math.sin(ry)) * d / 2;
  const hz = Math.abs(Math.sin(ry)) * w / 2 + Math.abs(Math.cos(ry)) * d / 2;
  return { x0: f.x - hx, x1: f.x + hx, z0: f.z - hz, z1: f.z + hz };
}

function inspect(cfgInput) {
  const cfg = cm.normalizeCabinetConfig(cfgInput);
  const lay = cm.computeCabinetLayout(cfg);
  const els = templates.generateFor('mebel-generyczny', cfg);
  const isShelf = (e) => e.type === 'panel' && /półk|shelf/i.test(e.name || '');
  const isRail = (e) => (e.type === 'appliance' && e.appliance === 'hanger-rail') || (e.type === 'panel' && /drążek|hanging rail/i.test(e.name || ''));
  return {
    cfg, lay, els,
    sections: lay.sections.length,
    secWidths: lay.sections.map((s) => Math.round(s.w)),
    shelves: els.filter(isShelf).length,
    rails: els.filter(isRail).length,
    drawers: els.filter((e) => e.type === 'drawer').length,
    baskets: els.filter((e) => e.type === 'appliance' && e.appliance === 'cargo-basket').length,
    doors: els.filter((e) => e.type === 'door').length
  };
}

test('przykłady: meble z kreatora generują się bez ostrzeżeń układu i mają pełne wnętrza', () => {
  resetStore(store);
  const all = [];
  Object.entries(ROOM_FURNISH).forEach(([room, list]) => entries(list).forEach((f) => all.push({ room, f })));
  entries(MIESZKANIE_FURNISH).forEach((f) => all.push({ room: 'Mieszkanie w bloku', f }));
  assert.ok(all.length >= 12, 'liczba mebli z kreatora w przykładach: ' + all.length);
  for (const { room, f } of all) {
    const r = inspect(f.cabinet);
    assert.equal(r.lay.warnings.length, 0, room + ': ostrzeżenia układu ' + JSON.stringify(r.lay.warnings));
    assert.ok(r.sections >= 1 && r.els.length > 10, room + ': mebel pusty');
    assert.ok(r.doors >= 1, room + ': brak drzwi');
    // S462: niskie szafki sufitowe (<=450 mm, np. 2×600×350×360 w Mieszkaniu po S421) mają 1 półkę i 1 skrzydło
    const lowCeil = Number(f.cabinet.height) <= 450 && r.shelves >= 1;
    assert.ok(r.shelves + r.rails + r.drawers + r.baskets >= 2 || lowCeil, room + ': zbyt ubogie wnętrze');
    for (const w of r.secWidths) assert.ok(w >= cm.SECTION_MIN_W, room + ': za wąska sekcja ' + w);
  }
});

test('przykłady: Sypialnia, Przedpokój, Poddasze, Mieszkanie i Pokój nastolatka mają szafy z sekcjami', () => {
  resetStore(store);
  const find = (list, pred) => entries(list).map((f) => inspect(f.cabinet)).filter(pred);

  const syp = find(ROOM_FURNISH['Sypialnia'], (r) => r.cfg.type === 'przesuwna');
  assert.equal(syp.length, 1, 'Sypialnia: szafa przesuwna z kreatora');
  assert.ok(syp[0].sections >= 2 && syp[0].shelves >= 4 && syp[0].rails >= 1 && syp[0].drawers >= 2 && syp[0].baskets >= 1,
    'Sypialnia: sekcje + półki + drążek + szuflady + kosze — ' + JSON.stringify(syp[0] && { sections: syp[0].sections, shelves: syp[0].shelves, rails: syp[0].rails, drawers: syp[0].drawers, baskets: syp[0].baskets }));

  const prz = find(ROOM_FURNISH['Przedpokój'], (r) => r.cfg.type === 'przesuwna');
  assert.equal(prz.length, 1, 'Przedpokój: szafa przesuwna z kreatora');
  assert.ok(prz[0].sections >= 2 && prz[0].shelves >= 2 && prz[0].rails >= 1 && prz[0].drawers >= 1 && prz[0].baskets >= 1, 'Przedpokój: wnętrze szafy');
  assert.ok(find(ROOM_FURNISH['Przedpokój'], (r) => r.shelves >= 1 && r.baskets >= 1).length >= 1, 'Przedpokój: szafka z półkami i koszem');

  const pod = find(ROOM_FURNISH['Poddasze'], (r) => r.cfg.type === 'przesuwna');
  assert.equal(pod.length, 1, 'Poddasze: szafa przesuwna z kreatora');
  assert.ok(pod[0].sections >= 2 && pod[0].shelves >= 4 && pod[0].rails >= 2 && pod[0].drawers >= 3, 'Poddasze: podwójny drążek + półki + 3 szuflady');

  const mW = find(MIESZKANIE_FURNISH, (r) => r.cfg.type === 'przesuwna');
  assert.equal(mW.length, 1, 'Mieszkanie: szafa przesuwna w sypialni z kreatora');
  assert.ok(mW[0].sections >= 2 && mW[0].shelves >= 4 && mW[0].rails >= 1 && mW[0].drawers >= 2 && mW[0].baskets >= 1, 'Mieszkanie: wnętrze szafy');
  assert.ok(find(MIESZKANIE_FURNISH, (r) => r.cfg.type === 'skrzydlowa' && r.rails >= 1 && r.drawers >= 1 && r.baskets >= 1).length >= 1, 'Mieszkanie: szafa w przedpokoju z drążkiem, szufladami i koszami');

  const nast = find(ROOM_FURNISH['Pokój nastolatka'], (r) => r.cfg.type === 'przesuwna');
  assert.equal(nast.length, 1, 'Pokój nastolatka: szafa przesuwna z kreatora');
  assert.ok(nast[0].sections >= 2 && nast[0].shelves >= 5 && nast[0].rails >= 2 && nast[0].drawers >= 2 && nast[0].baskets >= 2 && nast[0].doors === 2, 'Pokój nastolatka: 2 piony/2 skrzydła, drążki, półki, szuflady, kosze — ' + JSON.stringify({ sections: nast[0].sections, shelves: nast[0].shelves, rails: nast[0].rails, drawers: nast[0].drawers, baskets: nast[0].baskets, doors: nast[0].doors }));
});

test('Poddasze — szafa pod skos: jawne moduły wnętrza (drążki, półki, szuflady)', () => {
  resetStore(store);
  const f = ROOM_FURNISH['Poddasze — szafa pod skos'].find((x) => x.kind === 'szafa-przesuwna');
  assert.ok(f && Array.isArray(f.overrides.interiorModules), 'moduły wnętrza w parametrach szafy');
  const mods = f.overrides.interiorModules;
  assert.equal(mods.length, 4, '4 piony (S374: szafa na całą ścianę)');
  assert.ok(mods[0].some((m) => m.type === 'rail'));
  assert.ok(mods[1].some((m) => m.type === 'drawer' && m.count >= 3));
  assert.ok(mods[1].filter((m) => m.type === 'shelf').length >= 2);
  assert.ok(mods[2].some((m) => m.type === 'rail'));
  assert.ok(mods[3].filter((m) => m.type === 'shelf').length >= 2, '4. pion: półki');
  const tpl = templates.getTemplate('szafa-przesuwna');
  const els = templates.generateFor('szafa-przesuwna', Object.assign({}, tpl.defaults, f.overrides, { materialId: f.material }));
  assert.ok(els.filter((e) => e.type === 'panel' && /półk|shelf/i.test(e.name || '')).length >= 4, 'półki');
  assert.ok(els.filter((e) => e.type === 'panel' && /drążek|rail/i.test(e.name || '')).length >= 2, 'drążki');
  const drawers = els.filter((e) => e.type === 'drawer');
  assert.ok(drawers.length >= 3, 'szuflady');
  // blat (panel poziomy) bezpośrednio nad górną szufladą — szuflady nie są „gołe” od góry
  const topDrawerY = Math.max.apply(null, drawers.map((d) => d.transform.y + d.height / 2));
  const tops = els.filter((e) => e.type === 'panel' && /Blat nad szufladami|Top over drawers/i.test(e.name || ''));
  assert.ok(tops.length >= 1, 'blat nad szufladami (panel poziomy)');
  assert.ok(Math.abs((tops[0].transform.y - (tops[0].thickness || 18) / 2) - topDrawerY) <= 10, 'blat leży na górnej szufladzie: ' + Math.round(tops[0].transform.y) + ' vs ' + Math.round(topDrawerY));
  assert.ok(Math.abs((tops[0].transform.rx || 0) - (-Math.PI / 2)) < 0.01, 'blat poziomy (rx = -90°); ' + tops[0].name);
});

test('loader: placeCabinetConfig ustawia drzwi przykładu otwarte, domyślnie pozostawia zamknięte', () => {
  resetStore(store);
  const f = entries(ROOM_FURNISH['Sypialnia'])[0];
  const grp = cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, ry: f.ry, material: f.material, openDoors: f.openDoors });
  const doors = store.state.elements.filter((e) => e.groupId === grp.id && e.type === 'door');
  assert.equal(doors.length, 3);
  // S255: w Sypialni otwarte jest środkowe skrzydło (odsłania szuflady wewnątrz szafy)
  assert.ok(!doors[0].open && doors[1].open > 0.5 && !doors[2].open, 'środkowe skrzydło otwarte w przykładzie');
  assert.equal(grp.assembly.kind, 'mebel-generyczny');
  resetStore(store);
  const grp2 = cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, ry: f.ry, material: f.material });
  const doors2 = store.state.elements.filter((e) => e.groupId === grp2.id && e.type === 'door');
  assert.ok(doors2.length === 3 && doors2.every((d) => !d.open), 'bez openDoors drzwi domyślnie zamknięte');
});

test('okleina: przegrody wewnętrzne mają oklejoną przednią krawędź (od strony drzwi)', () => {
  resetStore(store);
  const cfg = cm.sampleConfig('skrzydlowa');
  const els = templates.generateFor('mebel-generyczny', cfg);
  const part = els.find((e) => e.type === 'panel' && /Przegroda|partition/i.test(e.name || ''));
  assert.ok(part, 'przegroda w meblu na wymiar');
  assert.equal(part.edgeBanding.left, true, 'przednia krawędź przegrody (lokalnie lewa po obrocie) oklejona');
  assert.equal(part.edgeBanding.right, false);
  const tpl = templates.getTemplate('szafa-przesuwna');
  const wel = templates.generateFor('szafa-przesuwna', Object.assign({}, tpl.defaults, { interior: ['hanging', 'shelves', 'hanging'], materialId: 'm-white18' }));
  const wp = wel.find((e) => e.type === 'panel' && /Przegroda|partition/i.test(e.name || ''));
  assert.ok(wp, 'przegroda w szafie przesuwnej');
  assert.equal(wp.edgeBanding.left, true);
});

test('szablon szafka-pod-umywalke: 2 szuflady, górna z wycięciem pod syfon; Łazienka używa szablonu', () => {
  resetStore(store);
  const tpl = templates.getTemplate('szafka-pod-umywalke');
  assert.ok(tpl && tpl.defaults, 'szablon zarejestrowany');
  const els = templates.generateFor('szafka-pod-umywalke', Object.assign({}, tpl.defaults, { materialId: 'm-whitegloss18' }));
  const dr = els.filter((e) => e.type === 'drawer').sort((a, b) => b.transform.y - a.transform.y);
  assert.equal(dr.length, 2, 'dwie szuflady');
  assert.ok(dr[0].siphonCutout && dr[0].siphonCutout.w >= 180 && dr[0].siphonCutout.d >= 150, 'górna szuflada ma wycięcie pod syfon');
  assert.ok(!dr[1].siphonCutout, 'dolna szuflada bez wycięcia');
  dr.forEach((e) => assert.ok(e.depth >= 300 && e.depth <= 460, 'sensowna głębokość skrzyni: ' + e.depth));
  const laz = ROOM_FURNISH['Łazienka'].find((x) => x.kind === 'szafka-pod-umywalke');
  assert.ok(laz, 'Łazienka: szafka pod umywalkę z szablonu');
});

test('łóżka: poduszki mają miękki profil (soft=pillow) zamiast pudełka', () => {
  resetStore(store);
  const tpl = templates.getTemplate('lozko');
  const els = templates.generateFor('lozko', Object.assign({}, tpl.defaults, { materialId: 'm-oak-natural18' }));
  const pil = els.filter((e) => e.type === 'panel' && /Poduszka|Pillow/i.test(e.name || ''));
  assert.equal(pil.length, 2);
  pil.forEach((e) => assert.equal(e.soft, 'pillow'));
});

test('Sypialnia: szafa 3 piony / 3 skrzydła — szuflady dostępne, półka nad szufladami, skrzydła na torze bez kolizji', () => {
  resetStore(store);
  const f = entries(ROOM_FURNISH['Sypialnia'])[0];
  const cfg = cm.normalizeCabinetConfig(f.cabinet);
  assert.equal(cfg.sections.length, 3);
  assert.equal(cfg.sliding.leaves, 3);
  cfg.sections.forEach((sec) => assert.equal(drc.modulesHaveShelfAboveDrawers(sec.modules, false), true, 'półka nad szufladami w każdym pionie'));
  const els = templates.generateFor('mebel-generyczny', cfg);
  const doors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
  const drawers = els.filter((e) => e.type === 'drawer');
  assert.equal(doors.length, 3);
  assert.ok(drawers.length >= 2);
  // skrzydło 1 (przód) po pełnym otwarciu nie nachodzi na skrzydło 3 (ten sam tor)
  const d0 = doors[0], d2 = doors[2];
  const openRight = d0.transform.x + d0.width / 2 + d0.slideDir * d0.slideTravel;
  const d2Left = d2.transform.x - d2.width / 2;
  assert.ok(openRight <= d2Left + 0.5, 'skrzydła na jednym torze się nie nakładają: ' + openRight + ' <= ' + d2Left);
  // szuflady dostępne przy optymalnym ustawieniu skrzydeł
  const lvs = doors.map((l) => ({ x0: l.transform.x - l.width / 2, x1: l.transform.x + l.width / 2, slideDir: l.slideDir, slideTravel: l.slideTravel }));
  drawers.forEach((d) => {
    const cov = drc.slidingDrawerCovered([d.transform.x - d.width / 2, d.transform.x + d.width / 2], lvs);
    assert.ok(cov.covered <= Math.max(30, cov.width * 0.05), 'szuflada dostępna: ' + cov.covered + ' mm');
  });
});

test('kreator mebla: domyślne konfiguracje mają półkę nad szufladami', () => {
  ['skrzydlowa', 'przesuwna', 'nocna', 'dolna'].forEach((type) => {
    const cfg = cm.sampleConfig(type);
    cfg.sections.forEach((sec, i) => {
      assert.equal(drc.modulesHaveShelfAboveDrawers(sec.modules, false), true, type + ' pion ' + (i + 1));
    });
  });
});

test('kreator kuchni: sugerowane wysokości (znormalizowane pod sufit) i więcej półek w szafkach wysokich', () => {
  resetStore(store);
  const sg = kitchen.suggestedHeights({ ceilingHeight: 2500 });
  assert.equal(sg.counterTop, 858, 'blat: cokół 100 + korpus 720 + blat 38');
  assert.ok(sg.counterTop >= 850 && sg.counterTop <= 900);
  assert.equal(sg.wall.baseY, 1450);
  assert.equal(sg.wall.toCeiling, 1050);
  assert.equal(sg.wall.suggested, 900);
  assert.equal(sg.tall.toCeiling, 2500);
  assert.equal(sg.tall.suggested, 2200);
  const sgLow = kitchen.suggestedHeights({ ceilingHeight: 2300 });
  assert.equal(sgLow.wall.toCeiling, 850);
  assert.equal(sgLow.wall.suggested, 850);
  assert.equal(sgLow.tall.toCeiling, 2300);
  assert.equal(kitchen.tallShelfCount(2100), 5);
  assert.equal(kitchen.tallShelfCount(2500), 6);
  const tallTp = kitchen.KITCHEN_TYPES.find((t) => t.key === 'tall');
  assert.ok(tallTp.params.shelfCount >= 5, 'domyślnie 5 półek w szafce wysokiej');
  assert.equal(tallTp.params.doors, 1, 'domyślnie 1 drzwi w szafce wysokiej');
  // Przykład Kuchnia: wysoka 2500 ma >= 6 półek, górne (1050) mają >= 2 półki
  const run = ROOM_KITCHEN_RUN['Kuchnia'];
  const tall = run.items.find((i) => i.id === 'k-ex-tall');
  assert.ok(tall.shelfCount >= 6, 'wysoka w przykładzie ma >= 6 półek: ' + tall.shelfCount);
  assert.equal(tall.doors, 1, 'wysoka w przykładzie jest jednodrzwiowa');
  assert.ok(tall.width >= 400 && tall.width <= 500, 'wysoka w przykładzie wąska (sensowna szerokość drzwi): ' + tall.width);
  assert.ok(run.items.filter((i) => i.type === 'wall-door').every((i) => i.shelfCount >= 2));
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  kitchen.setKitchenRun(run);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const grp = store.state.groups.find((g) => g.kitchenItemId === 'k-ex-tall');
  assert.ok(grp, 'grupa szafki wysokiej w projekcie');
  const els = store.state.elements.filter((e) => e.groupId === grp.id);
  const shelves = els.filter((e) => e.type === 'panel' && /półk|shelf/i.test(e.name || '')).length;
  assert.ok(shelves >= 6, 'półki w wysokiej po wstawieniu: ' + shelves);
  assert.equal(els.filter((e) => e.type === 'drawer').length, 2, '2 szuflady u dołu wysokiej');
  assert.equal(els.filter((e) => e.type === 'door').length, 1, '1 drzwi wysokiej po wstawieniu');
});

test('Łazienka: kafelki na ścianach (do sufitu) + kosze w logicznych miejscach (obok pralki / WC)', () => {
  const stl = SAMPLE_STYLE['Łazienka'];
  assert.ok(stl && stl.band && stl.band.enabled, 'pas płytek na ścianach włączony');
  assert.ok(stl.band.height >= 2500, 'kafelki na całą wysokość ścian: ' + stl.band.height);
  assert.equal(stl.type, 'tiles', 'podłoga z płytek');
  const laz = ROOM_FURNISH['Łazienka'];
  const byDec = (list, dec) => list.find((f) => f.dec === dec);
  const dist = (a, b) => Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0));
  const pralka = byDec(laz, 'pralka'), kosz = byDec(laz, 'kosz-na-pranie');
  assert.ok(pralka && kosz, 'pralka i kosz na pranie');
  assert.ok(dist(pralka, kosz) < 800, 'kosz na pranie obok pralki: ' + Math.round(dist(pralka, kosz)) + ' mm');
  assert.ok(Math.abs(kosz.x) > 900, 'kosz na pranie przy ścianie (nie na środku): x=' + kosz.x);
  const wc = byDec(laz, 'wc'), smieci = byDec(laz, 'kosz-na-smieci');
  assert.ok(wc && smieci, 'WC i kosz na śmieci');
  assert.ok(dist(wc, smieci) < 800, 'kosz na śmieci obok WC: ' + Math.round(dist(wc, smieci)) + ' mm');
  // Mieszkanie w bloku: łazienka też ma kosze obok pralki i WC
  const mPralka = byDec(MIESZKANIE_FURNISH, 'pralka'), mKosz = byDec(MIESZKANIE_FURNISH, 'kosz-na-pranie');
  const mWc = byDec(MIESZKANIE_FURNISH, 'wc'), mSmieci = byDec(MIESZKANIE_FURNISH, 'kosz-na-smieci');
  // S609: kosz przeniesiony pod okno (poza strefą otwarcia drzwi pralki — wcześniej stał przed drzwiami)
  assert.ok(mPralka && mKosz && mKosz.x < -1760 && mKosz.z > 1600, 'Mieszkanie: kosz na pranie w łazience pod oknem, poza strefą drzwi pralki');
  assert.ok(mWc && mSmieci && dist(mWc, mSmieci) < 800, 'Mieszkanie: kosz na śmieci obok WC');
});

test('Pralnia: suszarka bębnowa obok pralki, blat na całą szerokość, deska po prawej (bez słupka — S285)', () => {
  const pr = ROOM_FURNISH['Pralnia'];
  const washer = pr.find((f) => f.dec === 'pralka');
  const dryer = pr.find((f) => f.dec === 'suszarka-bebnowa');
  assert.ok(washer && dryer, 'pralka i suszarka bębnowa w przykładzie');
  const dx = Math.abs(washer.x - dryer.x);
  assert.ok(dx >= 590 && dx <= 640, 'suszarka stoi koło pralki (środki ~600 mm): ' + dx);
  assert.ok(dryer.x < 0 && dryer.z < 0, 'suszarka przy tylnej ścianie obok pralki (nie pod oknem z boku)');
  const board = pr.find((f) => f.dec === 'deska-do-prasowania');
  assert.ok(board, 'deska do prasowania w Pralni');
  const bd = decorations.decorationById('deska-do-prasowania');
  assert.ok(bd && bd.proc === 'ironing-board', 'dekoracja proceduralna w menu Dekoracje');
  // S285 (uwaga 153834-3501): słupek usunięty — Pralnia bez mebla-generycznego, prawa strona pokoju wolna
  assert.equal(pr.filter((f) => f.kind === 'mebel-generyczny').length, 0, 'Pralnia bez słupka');
  assert.ok(board.x > 800, 'deska po prawej stronie (przy ścianie): x=' + board.x);
  // duży blat nad pralką i suszarką na całą szerokość ciągu (od ściany do ściany)
  const blat = pr.find((f) => f.kind === 'blat');
  assert.ok(blat && blat.overrides.width >= 1900, 'blat na całą szerokość ciągu (2000 mm): ' + (blat && blat.overrides.width));
  assert.ok(Math.abs(blat.x) <= 150, 'blat wyśrodkowany na ciągu: x=' + blat.x);
  const bl = aabb(blat, blat.overrides.width, blat.overrides.depth);
  [washer, dryer].forEach((w) => {
    const wb = aabb(w, 600, 600);
    assert.ok(bl.x0 <= wb.x0 && bl.x1 >= wb.x1 && bl.z0 <= wb.z0 && bl.z1 >= wb.z1, 'blat zakrywa pralkę i suszarkę');
  });
  assert.ok(blat.overrides.height - blat.overrides.thickness / 2 >= 850, 'blat nad pralką (850 mm)');
});

test('Łazienka: pralka w narożniku, blat 2× pralka na składanie prania i szafka wisząca nad pralką', () => {
  const laz = ROOM_FURNISH['Łazienka'];
  const pralka = laz.find((f) => f.dec === 'pralka');
  assert.ok(pralka, 'pralka w Łazience');
  const wd = decorations.decorationById('pralka');
  const pb = aabb(pralka, wd.width, wd.depth);
  assert.ok(pb.x0 <= -1240 && pb.z1 >= 1490, 'pralka w lewym przednim narożniku: ' + JSON.stringify(pb));
  const blat = laz.find((f) => f.kind === 'blat');
  assert.ok(blat, 'blat nad pralką');
  assert.ok(blat.overrides.width >= 2 * wd.width, 'blat na 2 szerokości pralki: ' + blat.overrides.width);
  assert.ok(blat.overrides.depth >= 560, 'głębokość blatu ~60 cm: ' + blat.overrides.depth);
  const bb = aabb(blat, blat.overrides.width, blat.overrides.depth);
  assert.ok(bb.x0 <= pb.x0 && bb.x1 >= pb.x1 && bb.z0 <= pb.z0 && bb.z1 >= pb.z1, 'blat zakrywa pralkę');
  assert.ok(blat.overrides.height - blat.overrides.thickness / 2 >= wd.height, 'blat nad pralką (850 mm)');
  const cab = laz.find((f) => f.kind === 'szafka-wiszaca' && f.overrides && f.overrides.doors === 2 && f.overrides.width === 1180);
  assert.ok(cab, 'szafka wisząca na całą szerokość blatu (S285)');
  assert.ok(cab.y >= 1400 && cab.y > blat.overrides.height + blat.overrides.thickness / 2, 'szafka nad blatem: y=' + cab.y);
});

test('Łazienka i Pralnia: szafki wiszące nad pralkami (Łazienka 1180×800×320 2 drzwi na całą szerokość blatu; Pralnia 1200×500×320 2 drzwi)', () => {
  const laz = ROOM_FURNISH['Łazienka'].filter((f) => f.kind === 'szafka-wiszaca' && f.overrides && f.overrides.doors === 2 && f.overrides.width === 1180);
  assert.equal(laz.length, 1, 'Łazienka: szafka na całą szerokość blatu nad pralką');
  // Pralnia: szersza szafka dwudrzwiowa nad suszarką i pralką
  const pr = ROOM_FURNISH['Pralnia'].filter((f) => f.kind === 'szafka-wiszaca' && f.overrides && f.overrides.width === 1200 && f.overrides.doors === 2);
  assert.equal(pr.length, 1, 'Pralnia: szafka 1200 z 2 skrzydłami nad pralką i suszarką');
  [laz[0], pr[0]].forEach((f) => {
    assert.equal(f.overrides.depth, 320, 'głębokość 320');
    assert.equal(f.material, 'm-whitegloss18', 'ten sam materiał');
    assert.equal(f.y, 1450, 'ta sama wysokość montażu');
  });
  // S321: Łazienka wyższa w górę (uwaga 20261225-204236-8004) — 800 mm, góra 2250, zapas do sufitu 250; Pralnia bez zmian
  assert.equal(laz[0].overrides.height, 800, 'Łazienka: wysokość 800 (S321)');
  assert.equal(laz[0].overrides.shelfCount, 2, 'Łazienka: 2 półki (S410: 3 przegrody, usunięta dolna)');
  assert.equal(pr[0].overrides.height, 500, 'Pralnia: wysokość 500');
  assert.equal(pr[0].overrides.shelfCount, 2, 'Pralnia: 2 półki');
  const lroom = ROOM_PRESETS.find((p) => p.name === 'Łazienka');
  assert.ok(laz[0].y + laz[0].overrides.height <= lroom.h - 200, 'Łazienka: góra szafki z zapasem do sufitu: ' + (laz[0].y + laz[0].overrides.height) + ' / ' + lroom.h);
  const w = decorations.decorationById('pralka');
  const d = decorations.decorationById('suszarka-bebnowa');
  const pb = aabb(ROOM_FURNISH['Łazienka'].find((f) => f.dec === 'pralka'), w.width, w.depth);
  const cb = aabb(laz[0], laz[0].overrides.width, laz[0].overrides.depth);
  assert.ok(Math.min(cb.x1, pb.x1) > Math.max(cb.x0, pb.x0) && Math.min(cb.z1, pb.z1) > Math.max(cb.z0, pb.z0), 'szafka w Łazience wisi nad pralką');
  // Pralnia: szeroka szafka obejmuje suszarkę i pralkę, mieści się między ścianą lewą a wnęką (240)
  const prl = ROOM_FURNISH['Pralnia'];
  const wb = aabb(prl.find((f) => f.dec === 'pralka'), w.width, w.depth);
  const db = aabb(prl.find((f) => f.dec === 'suszarka-bebnowa'), d.width, d.depth);
  const wcb = aabb(pr[0], pr[0].overrides.width, pr[0].overrides.depth);
  assert.ok(wcb.x0 <= db.x0 + 1 && wcb.x1 >= wb.x1 - 1, 'szafka 1200 nad suszarką i pralką: ' + JSON.stringify(wcb));
  assert.ok(wcb.x0 >= -980 - 1 && wcb.x1 <= 240 + 1, 'szafka w wnęce od ściany do wnęki 230: ' + wcb.x0 + '..' + wcb.x1);
});

test('Salon: szafka (regał) nie stoi za kanapą — przeniesiona na wolną część tylnej ściany', () => {
  const list = ROOM_FURNISH['Salon'];
  const sofa = list.find((f) => f.dec === 'sofa-3');
  const regal = list.find((f) => f.kind === 'regal');
  assert.ok(sofa && regal, 'kanapa i regał w Salonie');
  const sd = decorations.decorationById('sofa-3');
  const rd = templates.getTemplate('regal').defaults;
  const s = aabb(sofa, sd.width, sd.depth);
  const r = aabb(regal, rd.width, rd.depth);
  const overlap = Math.min(s.x1, r.x1) > Math.max(s.x0, r.x0) && Math.min(s.z1, r.z1) > Math.max(s.z0, r.z0);
  assert.equal(overlap, false, 'regał nie nachodzi na kanapę');
  assert.ok(r.z0 >= -2000 && r.z1 <= -1550, 'regał przy tylnej ścianie: ' + JSON.stringify(r));
  assert.ok(r.x0 > s.x1, 'regał przesunięty w prawo od kanapy (x0 ' + r.x0 + ' > ' + s.x1 + ')');
  assert.ok(r.x0 > -900, 'regał poza narożnikiem za kanapą: x0=' + r.x0);
  const books = list.filter((f) => f.dec === 'ksiazki');
  assert.ok(books.length >= 2, 'książki na regale');
  books.forEach((b) => assert.ok(b.x > r.x0 && b.x < r.x1 && b.z > r.z0 && b.z < r.z1, 'książki w obrysie regału'));
});

test('Pokój nastolatka: szafa przesuwna na wymiar w narożniku pod sufit, regał schodkowy w innym miejscu', () => {
  const room = { w: 3600, d: 3200, h: 2500 };
  const list = ROOM_FURNISH['Pokój nastolatka'];
  const ward = list.find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.ok(ward, 'szafa przesuwna w pokoju nastolatka');
  const w = ward.cabinet.width, d = ward.cabinet.depth, h = ward.cabinet.height;
  assert.equal(h, room.h, 'wysokość pod sufit');
  // obrót 90°: szerokość wzdłuż Z, głębokość wzdłuż X
  const x0 = ward.x - d / 2, x1 = ward.x + d / 2;
  const z0 = ward.z - w / 2, z1 = ward.z + w / 2;
  assert.ok(x1 <= room.w / 2 + 1 && x1 >= room.w / 2 - 40, 'szafa przy prawej ścianie: ' + x1);
  assert.ok(z1 <= room.d / 2 + 1 && z1 >= room.d / 2 - 40, 'szafa w przednim narożniku: ' + z1);
  assert.ok(z0 > -room.d / 2, 'szafa mieści się w pokoju: ' + z0);
  assert.ok(x0 > -450, 'szafa nie zastawia drzwi wejściowych (front, x -1350..-450)');
  const cfg = cm.normalizeCabinetConfig(ward.cabinet);
  assert.equal(cfg.sliding.leaves, 2, '2 skrzydła przesuwne (2 drzwi)');
  assert.equal(cfg.sections.length, 2, '2 piony');
  cfg.sections.forEach((sec, i) => assert.equal(drc.modulesHaveShelfAboveDrawers(sec.modules, false), true, 'półka nad szufladami, pion ' + (i + 1)));
  const els = templates.generateFor('mebel-generyczny', cfg);
  const doors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
  assert.equal(doors.length, 2, '2 drzwi przesuwne');
  const drawers = els.filter((e) => e.type === 'drawer');
  assert.equal(drawers.length, 2, '2 szuflady');
  const lvs = doors.map((l) => ({ x0: l.transform.x - l.width / 2, x1: l.transform.x + l.width / 2, slideDir: l.slideDir, slideTravel: l.slideTravel }));
  drawers.forEach((d) => {
    const cov = drc.slidingDrawerCovered([d.transform.x - d.width / 2, d.transform.x + d.width / 2], lvs);
    assert.ok(cov.covered <= Math.max(30, cov.width * 0.05), 'szuflada dostępna przy 2 skrzydłach: ' + Math.round(cov.covered) + ' mm');
  });
  const r = inspect(ward.cabinet);
  assert.ok(r.shelves >= 5 && r.rails >= 2 && r.baskets >= 2, 'wnętrze: półki, 2 drążki, 2 kosze — ' + JSON.stringify({ shelves: r.shelves, rails: r.rails, baskets: r.baskets }));
  // regał schodkowy — na lewej ścianie przy łóżku, nie w narożniku z szafą
  const step = list.find((f) => f.kind === 'regal-schodkowy');
  assert.ok(step, 'regał schodkowy nadal w wyposażeniu');
  assert.ok(step.x < -1400 && step.z > 500, 'regał schodkowy przy lewej ścianie: ' + step.x + ', ' + step.z);
  const sw = step.overrides.width, sd = step.overrides.depth;
  const sx0 = step.x - sd / 2, sx1 = step.x + sd / 2, sz0 = step.z - sw / 2, sz1 = step.z + sw / 2;
  const overlap = Math.min(x1, sx1) > Math.max(x0, sx0) && Math.min(z1, sz1) > Math.max(z0, sz0);
  assert.equal(overlap, false, 'regał schodkowy nie koliduje z szafą');
  // regał nie zastawia łóżka (łóżko x -1800..-200, z -1450..550)
  assert.ok(sz0 >= 550, 'regał schodkowy za łóżkiem (z ≥ 550): ' + sz0);
});

test('Garaż: bez stelaża z oponami pod sufitem (S532) i bez stojaka na podłodze (S290)', () => {
  const gr = ROOM_FURNISH['Garaż'];
  // S290: stojak na opony z podłogi usunięty; S532: stelaż z oponami pod sufitem też usunięty
  assert.equal(gr.filter((f) => f.dec === 'stojak-na-opony').length, 0, 'brak stojaka na opony na podłodze');
  assert.equal(gr.filter((f) => f.dec === 'stojak-opony-sufit').length, 0, 'brak stelaża z oponami pod sufitem (S532)');
  // katalog: stojak na opony (rama w kolorze regału m-grey18) nadal dostępny w menu Dekoracje
  const dec = decorations.decorationById('stojak-na-opony');
  assert.ok(dec && dec.proc === 'tire-rack', 'dekoracja proceduralna w menu Dekoracje');
  assert.equal(dec.materialId, 'm-grey18', 'materiał/kolor jak regał w garażu');
  const regal = gr.find((f) => f.kind === 'regal');
  assert.ok(regal && regal.material === 'm-anthracite18', 'regał w garażu jest antracytowy (m-anthracite18, S409)');
});

test('Przedpokój: szafa przesuwna pod sufit, szuflady wewnętrzne, półki pod buty, bez lustrzanego skrzydła (S523)', () => {
  resetStore(store);
  const entry = ROOM_FURNISH['Przedpokój'].find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.ok(entry, 'szafa przesuwna w Przedpokoju');
  assert.equal(entry.cabinet.height, 2500, 'wysokość pod sufit (2500)');
  const cfg = cm.normalizeCabinetConfig(entry.cabinet);
  assert.equal(cfg.height, 2500, 'wysokość pod sufit po normalizacji');
  assert.equal(cfg.sliding.mirrorLeaf, 0, 'S523: bez lustrzanego skrzydła w szafie przedpokoju');
  const r = inspect(entry.cabinet);
  assert.equal(r.doors, 3, '3 skrzydła przesuwne');
  assert.ok(r.drawers >= 2, 'szuflady wewnętrzne: ' + r.drawers);
  assert.ok(r.shelves >= 12, 'półki (w tym rzędy pod buty): ' + r.shelves);
  assert.ok(r.rails >= 1 && r.baskets >= 1, 'drążek i kosze');
  const els = templates.generateFor('mebel-generyczny', cfg);
  const doors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
  assert.deepEqual(doors.map((d) => !!d.mirror), [false, false, false], 'S523: żadne skrzydło szafy przedpokoju nie ma tafli lustra');
  cfg.sections.forEach((sec, i) => assert.equal(drc.modulesHaveShelfAboveDrawers(sec.modules, false), true, 'półka nad szufladami, pion ' + (i + 1)));
  // szuflady dostępne przy skrzydłach (DRC slidingDrawerCovered)
  const lvs = doors.map((l) => ({ x0: l.transform.x - l.width / 2, x1: l.transform.x + l.width / 2, slideDir: l.slideDir, slideTravel: l.slideTravel }));
  els.filter((e) => e.type === 'drawer').forEach((d) => {
    const cov = drc.slidingDrawerCovered([d.transform.x - d.width / 2, d.transform.x + d.width / 2], lvs);
    assert.ok(cov.covered <= Math.max(30, cov.width * 0.05), 'szuflada dostępna: ' + Math.round(cov.covered) + ' mm');
  });
  // szablon szafa-przesuwna też obsługuje mirrorLeaf
  const tpl = templates.getTemplate('szafa-przesuwna');
  const wel = templates.generateFor('szafa-przesuwna', Object.assign({}, tpl.defaults, { doors: 3, mirrorLeaf: 2, interior: ['hanging', 'shelves', 'hanging'] }));
  const wdoors = wel.filter((e) => e.type === 'door' && e.doorType === 'sliding');
  assert.equal(wdoors.length, 3);
  assert.deepEqual(wdoors.map((d) => !!d.mirror), [false, true, false], 'szablon szafa-przesuwna: lustro na 2. skrzydle');
  // domyślny kreator nie dodaje lustra
  assert.equal(cm.sampleConfig('przesuwna').sliding.mirrorLeaf, 0);
});

test('Mieszkanie w bloku: 2 szafki sufitowe (2×600×350×360) nad kuchnią i szafa przesuwna z lustrzanym skrzydłem', () => {
  const list = MIESZKANIE_FURNISH;
  const ceils = list.filter((f) => f.cabinet && f.cabinet.type === 'wiszaca' && f.cabinet.height <= 450);
  const ceil = ceils[0];
  assert.ok(ceil && ceils.length === 2, 'szafka sufitowa 2×600 nad szafkami górnymi (S421)');
  assert.ok(ceil.cabinet.height <= 450 && ceil.cabinet.depth <= 400, 'wąska (niska i płytka): ' + ceil.cabinet.width + '×' + ceil.cabinet.height + '×' + ceil.cabinet.depth);
  assert.ok(ceil.y + ceil.cabinet.height <= MIESZKANIE.h && ceil.y + ceil.cabinet.height >= MIESZKANIE.h - 30, 'pod sufitem 2600: ' + (ceil.y + ceil.cabinet.height));
  const z0 = ceil.z - ceil.cabinet.width / 2, z1 = ceil.z + ceil.cabinet.width / 2;
  assert.ok(z0 >= 790 && z1 <= 2590, 'nad szafkami górnymi (z 790..2590): ' + z0 + '..' + z1);
  assert.ok(ceil.y > 1490, 'powyżej okapu (góra okapu ~1490)');
  const r = inspect(ceil.cabinet);
  assert.equal(r.lay.warnings.length, 0, 'bez ostrzeżeń układu: ' + JSON.stringify(r.lay.warnings));
  assert.equal(r.doors, 1, '1 drzwi w odcinku 600 (po 1 na pion)');
  assert.ok(r.shelves >= 1, 'półki w szafce sufitowej: ' + r.shelves);
  // nad szafkami górnymi (1500..2220) — szafka sufitowa od 2240
  assert.ok(ceil.y >= 2220 && ceil.y <= 2290, 'montaż nad szafkami górnymi: y=' + ceil.y);
  // szafa przesuwna z lustrzanym skrzydłem
  const slide = list.find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.ok(slide, 'szafa przesuwna w sypialni Mieszkania');
  const cfg = cm.normalizeCabinetConfig(slide.cabinet);
  assert.equal(cfg.sliding.mirrorLeaf, 3, 'lustrzane skrzydło (3.)');
  const els = templates.generateFor('mebel-generyczny', cfg);
  const doors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
  assert.deepEqual(doors.map((d) => !!d.mirror), [false, false, true], 'tafla lustra na 3. skrzydle');
  cfg.sections.forEach((sec, i) => assert.equal(drc.modulesHaveShelfAboveDrawers(sec.modules, false), true, 'półka nad szufladami, pion ' + (i + 1)));
});

test('Salony i Mieszkanie: monstery (GLB) w pokojach dziennych — w granicach i bez kolizji z kanapą/łóżkiem', () => {
  const decBox = (f) => { const d = decorations.decorationById(f.dec); return aabb(f, d.width, d.depth); };
  const inside = (b, w, d) => b.x0 >= -w / 2 && b.x1 <= w / 2 && b.z0 >= -d / 2 && b.z1 <= d / 2;
  const overlap = (a, b) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.z1, b.z1) > Math.max(a.z0, b.z0);
  const salon = ROOM_FURNISH['Salon'];
  const sBig = salon.find((f) => f.dec === 'monstera-srednia');
  assert.ok(sBig && inside(decBox(sBig), 5000, 4000), 'Salon: monstera w granicach pokoju');
  const w2 = ROOM_FURNISH['Salon — wariant 2'];
  const wBig = w2.find((f) => f.dec === 'monstera-srednia');
  assert.ok(wBig, 'Salon — wariant 2: monstera');
  assert.ok(inside(decBox(wBig), 5000, 4000), 'Salon — wariant 2: monstera w granicach pokoju');
  const sofa2 = w2.find((f) => f.dec === 'sofa-3');
  assert.equal(overlap(decBox(wBig), decBox(sofa2)), false, 'Salon — wariant 2: monstera nie zasłania kanapy');
  const mi = MIESZKANIE_FURNISH;
  const mid = mi.find((f) => f.dec === 'monstera-srednia');
  assert.ok(mid && inside(decBox(mid), MIESZKANIE.w, MIESZKANIE.d), 'Mieszkanie: monstera-średnia w pokoju dziennym, w granicach');
  const small = mi.find((f) => f.dec === 'galaz-oliwna');
  assert.ok(small, 'Mieszkanie: gałąź oliwna w sypialni');
  assert.ok(inside(decBox(small), MIESZKANIE.w, MIESZKANIE.d), 'Mieszkanie: mała monstera w granicach mieszkania');
  const bed = mi.find((f) => f.kind === 'lozko');
  const bedTpl = templates.getTemplate('lozko').defaults;
  assert.equal(overlap(decBox(small), aabb(bed, bedTpl.width, bedTpl.depth)), false, 'Mieszkanie: monstera w sypialni nie koliduje z łóżkiem');
});

test('nowe przykłady: Salon boho, Sypialnia hotelowa, Kuchnia z wyspą — kompletne dane i wnętrza', () => {
  resetStore(store);
  const newNames = ['Salon boho', 'Sypialnia hotelowa', 'Kuchnia z wyspą'];
  for (const n of newNames) {
    assert.ok(ROOM_PRESETS.find((p) => p.name === n), n + ': preset w ROOM_PRESETS');
    assert.ok(SAMPLE_STYLE[n], n + ': styl w SAMPLE_STYLE');
    assert.ok(ROOM_OPENINGS[n] && ROOM_OPENINGS[n].some((o) => o.type === 'door'), n + ': drzwi w otworach');
    assert.ok(ROOM_OPENINGS[n].some((o) => o.type === 'window'), n + ': okno w otworach');
    assert.ok(Array.isArray(ROOM_FURNISH[n]) && ROOM_FURNISH[n].length >= 20, n + ': bogate wyposażenie');
  }

  // Salon boho: lamele + panel TV, jasna sofa, dywan, lampa wisząca, monstery, obrazy, kot, osłony okien
  const sb = ROOM_FURNISH['Salon boho'];
  assert.ok(sb.find((f) => f.kind === 'lamele') && sb.find((f) => f.kind === 'panel-tv'), 'Salon boho: ściana TV (lamele + panel)');
  assert.ok(sb.find((f) => f.dec === 'sofa-2'), 'Salon boho: sofa 2-osobowa');
  assert.ok(sb.find((f) => f.dec === 'monstera-srednia') && sb.find((f) => f.dec === 'galaz-oliwna'), 'Salon boho: monstera + gałęzie oliwne (zielone proc)');
  assert.ok(sb.find((f) => f.dec === 'lampa-wiszaca') && sb.find((f) => f.dec === 'kot'), 'Salon boho: lampa wisząca i kot');
  const sbArt = sb.filter((f) => typeof f.dec === 'string' && f.dec.indexOf('obraz') === 0);
  assert.ok(sbArt.length >= 2 && sbArt.some((f) => f.art) && sbArt.some((f) => f.frame), 'Salon boho: obrazy w ramie (warianty graficzne) na ścianie');
  assert.ok(sb.find((f) => f.dec === 'zaslony') && sb.find((f) => f.dec === 'zaluzje'), 'Salon boho: zasłony (spięte) i żaluzje');
  const sbKomoda = sb.find((f) => f.kind === 'komoda');
  assert.ok(sbKomoda && sbKomoda.overrides && sbKomoda.overrides.topOverlap === 'top', 'Salon boho: komoda z nakładanym wierzchem (bez kolizji z szufladami)');
  const sbTv = sb.find((f) => f.dec === 'telewizor');
  assert.ok(sbTv && sbTv.y > 941, 'Salon boho: telewizor stoi na półce panelu nad RTV (bez kolizji)');

  // Sypialnia hotelowa: szafa przesuwna 3 piony / 3 skrzydła z lustrem + łóżko z pojemnikiem
  const sh = ROOM_FURNISH['Sypialnia hotelowa'];
  const ward = sh.find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.ok(ward, 'Sypialnia hotelowa: szafa przesuwna z kreatora');
  assert.equal(ward.cabinet.height, 2600, 'Sypialnia hotelowa: wysokość szafy 2600');
  const cfg = cm.normalizeCabinetConfig(ward.cabinet);
  assert.equal(cfg.sections.length, 3, 'Sypialnia hotelowa: 3 piony');
  assert.equal(cfg.sliding.leaves, 3, 'Sypialnia hotelowa: 3 skrzydła');
  assert.equal(cfg.sliding.mirrorLeaf, 2, 'Sypialnia hotelowa: lustrzane skrzydło');
  const els = templates.generateFor('mebel-generyczny', cfg);
  const doors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
  assert.equal(doors.length, 3);
  assert.deepEqual(doors.map((d) => !!d.mirror), [false, true, false], 'tylko środkowe skrzydło ma lustro');
  cfg.sections.forEach((sec, i) => assert.equal(drc.modulesHaveShelfAboveDrawers(sec.modules, false), true, 'półka nad szufladami, pion ' + (i + 1)));
  const lvs = doors.map((l) => ({ x0: l.transform.x - l.width / 2, x1: l.transform.x + l.width / 2, slideDir: l.slideDir, slideTravel: l.slideTravel }));
  els.filter((e) => e.type === 'drawer').forEach((d) => {
    const cov = drc.slidingDrawerCovered([d.transform.x - d.width / 2, d.transform.x + d.width / 2], lvs);
    assert.ok(cov.covered <= Math.max(30, cov.width * 0.05), 'szuflada dostępna przy 3 skrzydłach: ' + Math.round(cov.covered) + ' mm');
  });
  const r = inspect(ward.cabinet);
  assert.equal(r.lay.warnings.length, 0, 'bez ostrzeżeń układu: ' + JSON.stringify(r.lay.warnings));
  assert.ok(r.sections === 3 && r.shelves >= 6 && r.rails >= 2 && r.drawers >= 2 && r.baskets >= 2, 'wnętrze szafy: półki, drążki, szuflady, kosze — ' + JSON.stringify({ shelves: r.shelves, rails: r.rails, drawers: r.drawers, baskets: r.baskets }));
  const bed = sh.find((f) => f.kind === 'lozko-pojemnik');
  // S374: łóżko hotelowe bez szuflad (drawers: 0), z wysokim zagłówkiem i orzechem
  assert.ok(bed && bed.overrides && bed.overrides.drawers === 0 && bed.overrides.headboardHeight >= 1000, 'łóżko hotelowe bez szuflad (S374) i wysokim zagłówkiem');
  assert.equal(sh.filter((f) => f.kind === 'nocna').length, 2, '2 szafki nocne');
  assert.equal(sh.filter((f) => f.dec === 'lampka' && Math.abs(f.x) === 1130).length, 2, '2 lampki przy łóżku');
  assert.ok(sh.find((f) => f.dec === 'dywan') && sh.find((f) => f.dec === 'zaslony'), 'dywan i zasłony');
  assert.ok(sh.find((f) => typeof f.dec === 'string' && f.dec.indexOf('obraz') === 0) && sh.find((f) => f.dec === 'monstera-srednia'), 'obraz i monstera');

  // Kuchnia z wyspą: ciąg z kreatora + wyspa z blatem i wycięciem pod zlew + jadalnia
  const kw = ROOM_FURNISH['Kuchnia z wyspą'];
  assert.ok(kw.find((f) => f.kitchenRun), 'Kuchnia z wyspą: ciąg z kreatora 2D');
  const run = ROOM_KITCHEN_RUN['Kuchnia z wyspą'];
  assert.ok(run, 'Kuchnia z wyspą: ROOM_KITCHEN_RUN');
  const tall = run.items.find((i) => i.type === 'tall');
  assert.ok(tall && tall.doors === 1 && tall.shelfCount >= 6 && tall.height === 2600, 'wysoka 1-drzwiowa z półkami do sufitu');
  assert.ok(run.items.filter((i) => ['wall-door', 'wall-narrow-300', 'hood'].includes(i.type)).every((i) => i.shelfCount >= 2), 'szafki górne z półkami');
  const blat = kw.find((f) => f.kind === 'blat');
  // S198: wyspa bez zlewu — blat pełny 2000×900, zlew tylko na ścianie (ciąg kuchenny)
  assert.ok(blat && !blat.overrides.cutType && blat.overrides.width === 2000 && blat.overrides.depth === 900, 'blat wyspy 2000×900 bez wycięcia');
  assert.equal(kw.filter((f) => f.kind === 'szuflady-kuchnia').length, 1, '1 szafka z szufladami w wyspie');
  assert.equal(kw.filter((f) => f.kind === 'szafka-kuchenna').length, 1, 'szafka z drzwiami w wyspie');
  assert.equal(kw.filter((f) => f.kind === 'szafka-pod-zlew').length, 0, 'brak szafki pod zlew w wyspie');
  assert.equal(kw.filter((f) => f.dec === 'zlew').length, 0, 'brak zlewu w wyspie');
  // S258: stół z 4 krzesłami; przy wyspie zamiast krzeseł 2 hokery barowe (inny model)
  assert.ok(kw.find((f) => f.kind === 'stol') && kw.filter((f) => f.kind === 'krzeslo').length === 4, 'jadalnia: stół + 4 krzesła');
  assert.equal(kw.filter((f) => f.dec === 'hoker').length, 2, 'przy wyspie 2 hokery barowe');
  assert.equal(kw.filter((f) => f.kind === 'krzeslo' && f.z < 700 && Math.abs(f.x) < 1100).length, 0, 'przy wyspie brak zwykłych krzeseł');
  assert.ok(kw.filter((f) => f.dec === 'lampa-wiszaca').length >= 2, '2 lampy wiszące (wyspa + stół)');
  assert.ok(run.items.find((i) => i.type === 'fridge'), 'lodówka zabudowana w ciągu (S258)');
  assert.equal(kw.filter((f) => f.dec === 'lodowka').length, 0, 'brak samotnej deko-lodówki poza ciągiem');
  assert.ok(kw.find((f) => typeof f.dec === 'string' && f.dec.indexOf('obraz') === 0), 'obrazy');
  // runda 3: fotel gamingowy w Pokoju nastolatka, kot GLB i zasłony w Salon/Salon boho
  assert.ok(ROOM_FURNISH['Pokój nastolatka'].find((f) => f.dec === 'fotel-nowoczesny'), 'Pokój nastolatka: fotel w palecie (oliwka/ecru)');
  assert.ok(ROOM_FURNISH['Salon'].find((f) => f.dec === 'zaslony') && ROOM_FURNISH['Salon'].find((f) => typeof f.dec === 'string' && f.dec.indexOf('obraz') === 0), 'Salon: zasłony i obrazy');
  // kuchnia po wstawieniu do projektu: szafka wysoka ma >= 6 półek, 2 szuflady i 1 drzwi
  resetStore(store);
  store.setRoom({ width: 5400, height: 2600, depth: 4400 });
  kitchen.setKitchenRun(run);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const grp = store.state.groups.find((g) => g.kitchenItemId === 'kw-tall');
  assert.ok(grp, 'grupa szafki wysokiej w projekcie');
  const tels = store.state.elements.filter((e) => e.groupId === grp.id);
  assert.ok(tels.filter((e) => e.type === 'panel' && /półk|shelf/i.test(e.name || '')).length >= 6, 'półki w wysokiej po wstawieniu');
  assert.equal(tels.filter((e) => e.type === 'door').length, 1, '1 drzwi wysokiej');
  assert.equal(tels.filter((e) => e.type === 'drawer').length, 2, '2 szuflady wysokiej');
});

test('Łazienka: szafka wisząca nad pralką frontem do wnętrza — drzwi nie otwierają się w ścianę (doorSwingLimit)', () => {
  const f = ROOM_FURNISH['Łazienka'].find((x) => x.kind === 'szafka-wiszaca' && x.overrides && x.overrides.doors === 2 && x.overrides.width === 1180);
  assert.ok(f, 'szafka wisząca na całą szerokość blatu nad pralką');
  assert.equal(f.ry, -90, 'front szafki skierowany do wnętrza (+X), nie w ścianę');
  const hw = 1250, hd = 1500, wt = 20, tol = 8, OUT = 10000;
  const walls = [
    { minX: -hw - OUT, maxX: -hw + wt - tol, minZ: -hd - OUT, maxZ: hd + OUT, label: 'Lewa' },
    { minX: hw - wt + tol, maxX: hw + OUT, minZ: -hd - OUT, maxZ: hd + OUT, label: 'Prawa' },
    { minX: -hw - OUT, maxX: hw + OUT, minZ: -hd - OUT, maxZ: -hd + wt - tol, label: 'Tyl' },
    { minX: -hw - OUT, maxX: hw + OUT, minZ: hd - wt + tol, maxZ: hd + OUT, label: 'Przód' }
  ];
  const swing = (entry) => {
    const els = worldTemplate('szafka-wiszaca', entry);
    return els.filter((e) => e.type === 'door').map((door) => ({
      door,
      res: drc.doorSwingLimit({ x: door.transform.x, z: door.transform.z, width: door.width, thickness: door.thickness || 18, rx: door.transform.rx, ry: door.transform.ry, rz: door.transform.rz, hingeSide: door.hingeSide }, walls, { maxAngle: 90, step: 5 })
    }));
  };
  const now = swing(f);
  assert.equal(now.length, 2, '2 skrzydła szafki');
  now.forEach(({ res }) => assert.equal(res.blocked, false, 'po poprawce skrzydło otwiera się w całości: ' + JSON.stringify(res)));
  const old = swing(Object.assign({}, f, { ry: 90, z: 1200 }));
  assert.ok(old.every(({ res }) => res.blocked), 'stary układ (front w ścianę) wykryty przez DRC');
  assert.ok(old.every(({ res }) => res.angle < 85), 'kąt blokady < 85°: ' + old.map(({ res }) => res.angle).join(','));
  assert.ok(old.some(({ res }) => res.obstacle && res.obstacle.label === 'Lewa'), 'blokada przez lewą ścianę');
});

test('Kuchnia z wyspą: lodówka wciągnięta w ciąg wysokich szafek, szafki górne za blokiem wysokim', () => {
  const run = ROOM_KITCHEN_RUN['Kuchnia z wyspą'];
  const tall = run.items.find((i) => i.type === 'tall');
  assert.equal(tall.doorOpenDir, 'left', 'słupek: zawiasy po stronie ściany (lewej)');
  const upper = run.items.filter((i) => ['wall-door', 'wall-narrow-300', 'hood'].includes(i.type));
  assert.ok(upper.length >= 5, 'co najmniej 5 szafek górnych nad blatem: ' + upper.length);
  assert.ok(upper.every((i) => i.shelfCount >= 2), 'każda szafka górna ma półki');
  const total = upper.reduce((a, i) => a + i.width, 0);
  const gap = ((run.items.find((i) => i.type === 'empty-top') || {}).width) || 0; // S719: dawne upperOffset jako puste miejsce górne
  assert.ok(gap + total <= run.wallLength + 1, 'szafki mieszczą się w ciągu: ' + (gap + total) + ' <= ' + run.wallLength);
  assert.ok(gap - tall.width >= 20, 'odstęp szafek górnych od słupka: ' + (gap - tall.width));
  // S258: lodówka jest elementem ciągu — zaraz za słupkiem, po lewej stronie zlewu; brak samotnej deko-lodówki
  const idx = run.items.findIndex((i) => i.type === 'fridge');
  assert.ok(idx > 0, 'lodówka w ciągu');
  assert.equal(run.items[idx - 1].id, 'kw-tall', 'lodówka od razu za słupkiem');
  assert.equal(run.items[idx + 1].id, 'kw-sink', 'zlew po prawej stronie lodówki');
  assert.equal(run.items[idx].width, 600, 'obudowa lodówki 600');
  assert.equal(run.items[idx].height, 2600, 'obudowa lodówki do sufitu');
  const kw = ROOM_FURNISH['Kuchnia z wyspą'];
  assert.equal(kw.filter((x) => x.dec === 'lodowka').length, 0, 'brak samotnej deko-lodówki poza ciągiem');
  const lay = kitchen.computeLayout(run);
  const tallEnd = Math.max(...lay.baseItems.filter((b) => b.tall).map((b) => b.x1));
  assert.ok(gap >= tallEnd, 'szafki górne startują za blokiem wysokich szafek: ' + gap + ' >= ' + tallEnd);
  assert.ok(lay.wallItems.filter((w) => !(w.type && w.type.empty)).every((w) => w.x0 >= tallEnd - 0.5), 'żadna szafka górna nie wchodzi w blok wysokich szafek');
  const kuchniaTall = ROOM_KITCHEN_RUN['Kuchnia'].items.find((i) => i.type === 'tall');
  assert.equal(kuchniaTall.doorOpenDir, 'left', 'Kuchnia: słupek też zawiasami od ściany');
});

test('Salon: wejście wolne, monstera przy tylnej ścianie między regałem a witryną, kanapa przy ścianie', () => {
  const list = ROOM_FURNISH['Salon'];
  const plant = list.find((f) => f.dec === 'monstera-srednia');
  const pd = decorations.decorationById('monstera-srednia');
  assert.ok(plant && pd, 'monstera w Salonie');
  const pb = aabb(plant, pd.width, pd.depth);
  assert.ok(pb.z1 < 0, 'monstera z dala od wejścia (front z=+2000): z1=' + Math.round(pb.z1));
  assert.ok(pb.x0 >= -2500 && pb.x1 <= 2500 && pb.z0 >= -2000, 'monstera w granicach pokoju');
  const regal = list.find((f) => f.kind === 'regal');
  const witryna = list.find((f) => f.kind === 'witryna');
  const rd = templates.getTemplate('regal').defaults, wd = templates.getTemplate('witryna').defaults;
  const overlap = (a, b) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.z1, b.z1) > Math.max(a.z0, b.z0);
  assert.equal(overlap(pb, aabb(regal, rd.width, rd.depth)), false, 'monstera nie koliduje z regałem');
  assert.equal(overlap(pb, aabb(witryna, wd.width, wd.depth)), false, 'monstera nie koliduje z witryną');
  const sofa = list.find((f) => f.dec === 'sofa-3');
  const sd = decorations.decorationById('sofa-3');
  const sb = aabb(sofa, sd.width, sd.depth);
  assert.ok(sb.x0 <= -2460 && sb.x0 >= -2495, 'kanapa plecami przy lewej ścianie: x0=' + Math.round(sb.x0));
  const door = { x: -1750, z: 2000 };
  assert.ok(Math.hypot(plant.x - door.x, plant.z - door.z) > 2500, 'roślina daleko od wejścia');
});

test('Salon — wariant 2: dwa stoły (ława kawowa + stolik pomocniczy), kanapa przy ścianie, monstera poza oknem', () => {
  const w2 = ROOM_FURNISH['Salon — wariant 2'];
  const tables = w2.filter((f) => f.kind === 'stol');
  assert.ok(tables.length >= 2, 'co najmniej 2 stoły: ' + tables.length);
  const coffee = tables.find((t) => t.overrides && t.overrides.height <= 450);
  const side = tables.find((t) => t !== coffee);
  assert.ok(coffee && coffee.overrides.width >= 1000, 'ława kawowa przed kanapą');
  const sofa = w2.find((f) => f.dec === 'sofa-3');
  const sd = decorations.decorationById('sofa-3');
  const sb = aabb(sofa, sd.width, sd.depth);
  const cb = aabb(coffee, coffee.overrides.width, coffee.overrides.depth);
  assert.ok(cb.z1 < sb.z0, 'ława nie nachodzi na kanapę: ' + Math.round(cb.z1) + ' < ' + Math.round(sb.z0));
  assert.ok(sb.z1 >= 1970 && sb.z1 <= 1980, 'kanapa przy ścianie frontowej: z1=' + Math.round(sb.z1));
  const sbSide = aabb(side, side.overrides.width, side.overrides.depth);
  const overlap = (a, b) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.z1, b.z1) > Math.max(a.z0, b.z0);
  assert.equal(overlap(sbSide, sb), false, 'stolik pomocniczy nie nachodzi na kanapę');
  [cb, sbSide].forEach((b) => assert.ok(b.x0 >= -2500 && b.x1 <= 2500 && b.z0 >= -2000 && b.z1 <= 2000, 'stół w granicach pokoju'));
  const plant = w2.find((f) => f.dec === 'monstera-srednia');
  const pd = decorations.decorationById('monstera-srednia');
  const pb = aabb(plant, pd.width, pd.depth);
  assert.ok(pb.x1 < 0, 'monstera w lewym narożniku, poza oknem po prawej: x1=' + Math.round(pb.x1));
  assert.equal(overlap(pb, sb), false, 'monstera nie zasłania kanapy');
});

test('Poddasze i Poddasze — szafa pod skos: szafa dochodzi do ściany, dwa okna dachowe w połaci', () => {
  for (const name of ['Poddasze', 'Poddasze — szafa pod skos']) {
    const ops = ROOM_OPENINGS[name];
    assert.ok(ops.filter((o) => o.type === 'roof').length >= 2, name + ': 2 okna dachowe');
    assert.equal(ops.some((o) => o.type === 'window'), false, name + ': brak okna w ścianie po przeciwnej stronie skosu');
    assert.ok(ops.some((o) => o.type === 'door'), name + ': drzwi');
  }
  const pod = ROOM_FURNISH['Poddasze'];
  const ward = pod.find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.ok(ward, 'szafa przesuwna w Poddaszu');
  const leftWall = -4000 / 2 + 20;
  const wx0 = ward.x - ward.cabinet.width / 2;
  assert.ok(Math.abs(wx0 - leftWall) <= 1, 'Poddasze: szafa lewym bokiem przy ścianie: ' + wx0 + ' vs ' + leftWall);
  const wz1 = ward.z + ward.cabinet.depth / 2;
  assert.ok(Math.abs(wz1 - (3500 / 2 - 20)) <= 1, 'Poddasze: szafa tyłem przy ścianie frontowej: ' + wz1);
  const skos = ROOM_FURNISH['Poddasze — szafa pod skos'].find((f) => f.kind === 'szafa-przesuwna');
  assert.ok(skos, 'szafa przesuwna pod skos');
  const sx0 = skos.x - skos.overrides.width / 2;
  assert.ok(Math.abs(sx0 - (-4000 / 2 + 20)) <= 1, 'szafa pod skos: lewy bok przy ścianie: ' + sx0);
});

test('Biuro: szafka ma szufladę u góry pod blatem (pod nią półki i 2 skrzydła)', () => {
  resetStore(store);
  const f = ROOM_FURNISH['Biuro'].find((x) => x.cabinet);
  assert.ok(f, 'szafka w Biurze');
  const cfg = cm.normalizeCabinetConfig(f.cabinet);
  const mod = cfg.sections[0].modules;
  assert.equal(mod[0].type, 'drawer', 'szuflada jako pierwszy moduł od góry (pod blatem)');
  assert.ok(mod.filter((m) => m.type === 'shelf').length >= 2, 'półki pod szufladą');
  assert.equal(drc.modulesHaveShelfAboveDrawers(mod, false), true, 'DRC 0d: szuflada pod blatem — bez wymaganej półki nad nią');
  const els = templates.generateFor('mebel-generyczny', cfg);
  const drawers = els.filter((e) => e.type === 'drawer');
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(drawers.length, 1, 'jedna widoczna szuflada');
  assert.equal(doors.length, 2, '2 skrzydła pod szufladą');
  const dTop = drawers[0].transform.y + drawers[0].height / 2;
  const dBot = drawers[0].transform.y - drawers[0].height / 2;
  const doorTop = Math.max.apply(null, doors.map((d) => d.transform.y + d.height / 2));
  const doorBottom = Math.min.apply(null, doors.map((d) => d.transform.y - d.height / 2));
  assert.ok(dBot > doorTop, 'szuflada nad drzwiami: ' + Math.round(dBot) + ' > ' + Math.round(doorTop));
  assert.ok(dTop <= cfg.height - 18 + 0.5, 'szuflada tuż pod blatem szafki: ' + Math.round(dTop));
  assert.ok(Math.abs(drawers[0].height - 134) < 0.5, 'front szuflady 134 mm');
  assert.ok(cfg.doors.perSection[0].zone && cfg.doors.perSection[0].zone.y1 <= dBot + 1, 'strefa drzwi pod szufladą');
  assert.ok(doorBottom >= 60, 'drzwi od plinty: ' + Math.round(doorBottom));
});

test('nowe pokoje dziecięce: Pokój niemowlaka i Pokój 5-latka — kompletne dane, meble z szablonów, dekoracje z katalogu', () => {
  resetStore(store);
  const names = ['Pokój niemowlaka', 'Pokój 5-latka'];
  for (const n of names) {
    assert.ok(ROOM_PRESETS.find((p) => p.name === n), n + ': preset w ROOM_PRESETS');
    assert.ok(SAMPLE_STYLE[n], n + ': styl w SAMPLE_STYLE');
    assert.ok(ROOM_OPENINGS[n] && ROOM_OPENINGS[n].some((o) => o.type === 'door'), n + ': drzwi');
    assert.ok(ROOM_OPENINGS[n].some((o) => o.type === 'window'), n + ': okno');
    const list = ROOM_FURNISH[n];
    assert.ok(Array.isArray(list) && list.length >= 10, n + ': wyposażenie');
    for (const f of list) {
      if (f.kind) assert.ok(templates.getTemplate(f.kind), n + ': brak szablonu ' + f.kind);
      if (f.dec) assert.ok(decorations.decorationById(f.dec), n + ': brak dekoracji ' + f.dec);
    }
  }
  assert.equal(templates.getTemplate('lozeczko') && templates.templateCategory('lozeczko'), 'bedroom', 'szablon łóżeczka w kategorii Łóżka');
  const crib = templates.generateFor('lozeczko', Object.assign({}, templates.getTemplate('lozeczko').defaults, { materialId: 'm-white18' }));
  assert.ok(crib.length >= 30, 'łóżeczko: pełna konstrukcja (' + crib.length + ' elementów)');
  assert.ok(crib.filter((e) => /Barierka|Cot rail/i.test(e.name || '')).length >= 4, 'barierki');
  assert.ok(crib.filter((e) => /Szczebel|Cot slat/i.test(e.name || '')).length >= 8, 'szczeble barierek');
  assert.ok(crib.some((e) => /Materac/i.test(e.name || '')), 'materac');

  const nursery = ROOM_FURNISH['Pokój niemowlaka'];
  const cb = nursery.find((f) => f.kind === 'lozeczko');
  assert.ok(cb && cb.overrides.width === 1200 && cb.overrides.depth === 650, 'łóżeczko 1200×650');
  const pad = nursery.find((f) => f.dec === 'przewijak');
  const komoda = nursery.find((f) => f.kind === 'komoda');
  assert.ok(pad && komoda && pad.y >= 880, 'przewijak na komodzie (y=880)');
  assert.ok(nursery.find((f) => f.dec === 'fotel') && nursery.find((f) => f.dec === 'zabawki') && nursery.find((f) => f.dec === 'dywan') && nursery.find((f) => f.dec === 'lampka'), 'fotel, zabawki, dywan, lampka');

  const kid = ROOM_FURNISH['Pokój 5-latka'];
  const bed = kid.find((f) => f.kind === 'lozko');
  assert.ok(bed && bed.overrides.width === 1000, 'łóżko 1-osobowe 1000 mm');
  assert.ok(kid.find((f) => f.kind === 'biurko') && kid.find((f) => f.kind === 'krzeslo'), 'biurko z krzesłem');
  assert.ok(kid.find((f) => f.kind === 'regal'), 'regał');
  assert.ok(kid.find((f) => f.dec === 'zabawki') && kid.find((f) => f.dec === 'tablica-dziecieca') && kid.find((f) => f.dec === 'dywan') && kid.find((f) => f.dec === 'lampka'), 'zabawki, tablica, dywan, lampka');
});

test('Łazienka z wanną: szafka pod umywalką frontem do wnętrza, szuflady w pokój, drzwi szafki wiszącej bez blokad', () => {
  resetStore(store);
  const n = 'Łazienka z wanną';
  const p = ROOM_PRESETS.find((x) => x.name === n);
  assert.ok(p, 'preset Łazienka z wanną');
  const hw = p.w / 2, hd = p.d / 2, wt = 20, tol = 8, OUT = 10000;
  const walls = [
    { minX: -hw - OUT, maxX: -hw + wt - tol, minZ: -hd - OUT, maxZ: hd + OUT, label: 'Lewa' },
    { minX: hw - wt + tol, maxX: hw + OUT, minZ: -hd - OUT, maxZ: hd + OUT, label: 'Prawa' },
    { minX: -hw - OUT, maxX: hw + OUT, minZ: -hd - OUT, maxZ: -hd + wt - tol, label: 'Tyl' },
    { minX: -hw - OUT, maxX: hw + OUT, minZ: hd - wt + tol, maxZ: hd + OUT, label: 'Przód' }
  ];
  const list = ROOM_FURNISH[n];
  const van = list.find((f) => f.kind === 'szafka-pod-umywalke');
  assert.ok(van, 'szafka pod umywalką');
  assert.equal(van.ry, -90, 'szafka pod umywalką frontem w głąb pokoju (+X), nie w ścianę');
  const vdrawers = worldTemplate('szafka-pod-umywalke', van).filter((e) => e.type === 'drawer');
  assert.equal(vdrawers.length, 2, '2 szuflady szafki pod umywalką');
  const wallX = -hw + wt;
  vdrawers.forEach((d) => {
    assert.ok(d.transform.x > wallX + 100, 'front szuflady odsunięty od ściany: ' + Math.round(d.transform.x) + ' > ' + Math.round(wallX));
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(d.transform.rx || 0, d.transform.ry || 0, d.transform.rz || 0, 'XYZ'));
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    assert.ok(dir.x > 0.9, 'szuflada wysuwa się w pokój (+X): ' + dir.x.toFixed(2));
  });
  const hanging = list.find((f) => f.kind === 'slupek');
  assert.ok(hanging, 'szafka wisząca przy wejściu');
  const doors = worldTemplate('slupek', hanging).filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, '2 skrzydła szafki wiszącej');
  doors.forEach((d) => {
    const res = drc.doorSwingLimit({ x: d.transform.x, z: d.transform.z, width: d.width, thickness: d.thickness || 18, rx: d.transform.rx, ry: d.transform.ry, rz: d.transform.rz, hingeSide: d.hingeSide }, walls, { maxAngle: 90, step: 5 });
    assert.equal(res.blocked, false, 'skrzydło otwiera się w całości: ' + JSON.stringify(res));
    assert.ok(res.angle >= 90, 'kąt otwarcia 90°: ' + res.angle);
  });
});

test('Łazienka z wanną: przestronna łazienka z wanną wolnostojącą, mozaiką, umywalką, prysznicem i WC', () => {
  resetStore(store);
  const n = 'Łazienka z wanną';
  const p = ROOM_PRESETS.find((x) => x.name === n);
  assert.ok(p && p.w === 3600 && p.h === 2500 && p.d === 4200, 'preset 3600×2500×4200');
  const stl = SAMPLE_STYLE[n];
  assert.ok(stl && stl.band && stl.band.enabled && stl.band.height >= 2500 && stl.type === 'tiles', 'glazura na całą wysokość + płytki na podłodze');
  const ops = ROOM_OPENINGS[n];
  assert.ok(ops && ops.some((o) => o.type === 'door' && o.wall === 'front'), 'drzwi wejściowe');
  assert.ok(ops.some((o) => o.type === 'window' && o.wall === 'right' && o.w >= 800), 'okno');
  const list = ROOM_FURNISH[n];
  assert.ok(Array.isArray(list) && list.length >= 20, 'bogate wyposażenie: ' + (list && list.length));
  for (const f of list) {
    if (f.kind) assert.ok(templates.getTemplate(f.kind), 'brak szablonu ' + f.kind);
    if (f.dec) assert.ok(decorations.decorationById(f.dec), 'brak dekoracji ' + f.dec);
  }
  const by = (d) => list.filter((f) => f.dec === d);
  // wanna + mozaika w strefie wanny (tylna ściana), wanna wolnostojąca 1700×750×580
  const wanna = by('wanna')[0];
  const wd = decorations.decorationById('wanna');
  assert.ok(wanna && wd && wd.proc === 'bathtub' && wd.width === 1700 && wd.depth === 750 && wd.height === 580, 'wanna 1700×750×580');
  assert.ok(wanna.z < -1000, 'wanna przy tylnej ścianie');
  assert.equal(by('mozaika').length, 0, 'bez mozaikowej siatki (S432: pas trawertynu do sufitu)');
  // szafka pod umywalką (szablon z 2 szufladami) + zlew + duże lustro
  const van = list.find((f) => f.kind === 'szafka-pod-umywalke');
  assert.ok(van && van.overrides.width >= 1000, 'szafka pod umywalką 1000+');
  const vanEls = templates.generateFor('szafka-pod-umywalke', Object.assign({}, templates.getTemplate('szafka-pod-umywalke').defaults, van.overrides, { materialId: van.material }));
  assert.equal(vanEls.filter((e) => e.type === 'drawer').length, 2, '2 szuflady w szafce pod umywalką');
  assert.equal(by('zlew').length, 1, 'zlew');
  assert.equal(by('lustro').length, 1, 'lustro');
  assert.ok(by('lustro')[0].w >= 800 && by('lustro')[0].h >= 900, 'duże lustro');
  // kabina prysznicowa, WC, szczotka, kosze, wieszaki na ręczniki, kosmetyki, rośliny, lampy
  assert.ok(by('prysznic').length === 1 && by('wc').length === 1 && by('szczotka-wc').length === 1, 'prysznic, WC, szczotka');
  // S285 (154044-e5f2): kosz na pranie i gniazdka usunięte z Łazienki z wanną; zostaje kosz na śmieci
  assert.ok(by('kosz-na-smieci').length >= 1 && by('kosz-na-pranie').length === 0, 'kosz na śmieci, bez kosza na pranie');
  assert.ok(by('gniazdko').length === 0 && by('gniazdko-podwojne').length === 0, 'bez gniazdek');
  assert.ok(by('wieszak-reczniki').length >= 2, 'ręczniki na wieszakach (2+)');
  assert.ok(by('kosmetyki').length >= 1 && by('galaz-oliwna').length >= 1, 'kosmetyki i roślina');
  assert.ok(by('plafon').length >= 2 && by('lampa-wiszaca').length >= 1, 'plafony + lampa wisząca');
  assert.ok(by('dywanik').length === 1 && by('roleta').length >= 1 && list.some((f) => typeof f.dec === 'string' && f.dec.indexOf('obraz') === 0), 'dywaniki, roleta, obraz');
  // wanna po lewej stronie na wprost wejścia; strefa wejścia (środek ściany frontowej) wolna od dużych mebli
  assert.ok(wanna.x < -200, 'wanna po lewej stronie');
  for (const f of list) {
    if (f.x == null || f.z == null) continue;
    if (f.dec === 'przelacznik' || f.dec === 'obraz-botanika' || f.dec === 'uchwyt-scienny' || f.kind === 'szafka-wiszaca' || f.kind === 'slupek') continue;
    assert.ok(!(Math.abs(f.x) < 450 && f.z > 1100), 'wejście wolne: ' + (f.dec || f.kind) + ' @ ' + f.x + ',' + f.z);
  }
});

test('Łazienka z wanną: prysznic — kabina dosunięta do ścian w narożniku (tył do tylnej, bok do prawej), słup z deszczownią przy ścianie', () => {
  resetStore(store);
  const n = 'Łazienka z wanną';
  const p = ROOM_PRESETS.find((x) => x.name === n);
  const list = ROOM_FURNISH[n];
  const sh = list.find((f) => f.dec === 'prysznic');
  const dec = decorations.decorationById('prysznic');
  assert.ok(sh && dec && dec.proc === 'shower', 'prysznic w Łazience z wanną');
  // Geometria kabiny z appliances.js w układzie sceny (obrót -ry jak placeFurniture).
  const g = new THREE.Group();
  applianceGroup({ appliance: dec.proc, width: dec.width, height: dec.height, depth: dec.depth }, g);
  g.rotation.y = ((sh.ry || 0) * Math.PI) / 180;
  g.position.set(sh.x, 0, sh.z);
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  // Ściany pokoju mają 20 mm grubości (wewnętrzna powierzchnia: x = hw - 20, z = -(hd - 20)).
  const hw = p.w / 2, hd = p.d / 2, wt = 20;
  const rightWall = hw - wt, backWall = -(hd - wt);
  const gapRight = rightWall - box.max.x, gapBack = box.min.z - backWall;
  assert.ok(Math.abs(gapRight) <= 50, 'bok kabiny przy prawej ścianie (odległość ' + Math.round(gapRight) + ' mm ≤ 50)');
  assert.ok(Math.abs(gapBack) <= 50, 'tył kabiny przy tylnej ścianie (odległość ' + Math.round(gapBack) + ' mm ≤ 50)');
  // Kabina nie wystaje poza ściany (brak przenikania w głąb ściany) i stoi na podłodze.
  assert.ok(box.max.x <= rightWall + 1 && box.min.z >= backWall - 1, 'kabina nie wchodzi w ściany');
  assert.ok(box.min.y >= -1 && box.max.y <= p.h + 1, 'kabina na podłodze, pod sufitem: ' + box.min.y + '..' + Math.round(box.max.y));
  // Słup prysznicowy sięga od brodzika do ramienia deszczowni (wcześniej urywał się ~350 mm pod deszczownią — głowica wisiała w powietrzu).
  const boxes = [];
  g.traverse((o) => { if (o.isMesh) boxes.push(new THREE.Box3().setFromObject(o)); });
  const column = boxes.find((b) => b.min.y <= 200 && b.max.y >= 1900 && (b.max.x - b.min.x) <= 60 && (b.max.z - b.min.z) <= 60);
  assert.ok(column, 'słup prysznicowy dochodzi do deszczowni');
  // Uchwyt mocujący słup do tylnej ściany kabiny (dotyka ściany na osi słupa).
  const bracket = boxes.some((b) => Math.abs(b.min.z - backWall) <= 2 && Math.abs((b.min.x + b.max.x) / 2 - sh.x) <= 40);
  assert.ok(bracket, 'słup przykręcony do ściany uchwytem');
  // Brak kolizji z wanną i WC.
  const aabb = (f) => {
    const d0 = decorations.decorationById(f.dec);
    const w = f.w || d0.width, dp = f.d || d0.depth;
    const rad = ((f.ry || 0) * Math.PI) / 180;
    const hx = Math.abs(Math.cos(rad)) * w / 2 + Math.abs(Math.sin(rad)) * dp / 2;
    const hz = Math.abs(Math.sin(rad)) * w / 2 + Math.abs(Math.cos(rad)) * dp / 2;
    return { x0: f.x - hx, x1: f.x + hx, z0: f.z - hz, z1: f.z + hz };
  };
  for (const id of ['wanna', 'wc']) {
    const o = aabb(list.find((f) => f.dec === id));
    const hit = box.max.x > o.x0 && box.min.x < o.x1 && box.max.z > o.z0 && box.min.z < o.z1;
    assert.equal(hit, false, 'prysznic bez kolizji z ' + id);
  }
});

test('kuchnie: kafelki (backsplash) nad blatem tylko na ścianie ciągu roboczego', () => {
  const checkKitchen = (name) => {
    resetStore(store);
    const p = ROOM_PRESETS.find((x) => x.name === name);
    const stl = SAMPLE_STYLE[name];
    assert.ok(p && stl && stl.band, name + ': styl z pasem płytek');
    const b = stl.band;
    assert.equal(b.enabled, true, name + ': kafelki włączone');
    assert.ok(b.bottom >= 850 && b.bottom <= 900, name + ': kafelki od blatu (bottom): ' + b.bottom);
    assert.ok(b.height >= 1400 && b.height <= 1600, name + ': kafelki do szafek górnych (height): ' + b.height);
    assert.deepEqual(b.walls, ['back'], name + ': kafelki tylko na ścianie ciągu (back), nie na całej ścianie');
    assert.ok(b.spans && Array.isArray(b.spans.back), name + ': zakres wzdłuż ściany');
    store.setRoom({ width: p.w, height: p.h, depth: p.d });
    const run = ROOM_KITCHEN_RUN[name];
    const lay = kitchen.computeLayout(run);
    const x0 = -p.w / 2 + 20 + run.offset;
    // S258: kafelki zaczynają się za całym blokiem wysokich szafek na początku ciągu (słupek + lodówka)
    let leadTall = 0;
    for (const b of lay.baseItems) { if (!b.tall) break; leadTall = b.x1; }
    const want0 = x0 + leadTall;
    // S244f: koniec kafelkow = koniec blatu (counterRuns), a nie lowerLen — w Kuchni ciag konczy wysoka obudowa lodowki (600 mm),
    // ktora jest w lowerLen, ale blatu nad nia nie ma i kafelki za nia sa zasloniete.
    const counterEnd = lay.counterRuns.reduce((m, r) => Math.max(m, r.x1), 0);
    const want1 = x0 + counterEnd;
    assert.ok(Math.abs(b.spans.back[0] - want0) <= 1, name + ': kafelki od końca słupka: ' + b.spans.back[0] + ' ~ ' + want0);
    assert.ok(Math.abs(b.spans.back[1] - want1) <= 1, name + ': kafelki do końca blatu: ' + b.spans.back[1] + ' ~ ' + want1);
    const wallHalf = p.w / 2;
    assert.ok(b.spans.back[0] > -wallHalf && b.spans.back[1] < wallHalf, name + ': kafelki nie na całej szerokości ściany');
  };
  checkKitchen('Kuchnia');
  checkKitchen('Kuchnia z wyspą');

  // Mieszkanie w bloku: otwarta kuchnia — kafelki na prawej ścianie wzdłuż aneksu (blat 740..2840, szafki górne od 1500)
  const mb = MIESZKANIE_STYLE && MIESZKANIE_STYLE.band;
  assert.ok(mb && mb.enabled && mb.walls && mb.walls.length === 1 && mb.walls[0] === 'right', 'Mieszkanie: kafelki tylko na prawej ścianie aneksu');
  assert.ok(mb.bottom >= 850 && mb.bottom <= 900 && mb.height >= 1400 && mb.height <= 1600, 'Mieszkanie: kafelki 859..1500');
  assert.ok(Array.isArray(mb.spans.right) && mb.spans.right[0] === 790 && mb.spans.right[1] === 2890, 'Mieszkanie: zakres kafelków wzdłuż aneksu 790..2890');
  const blat = MIESZKANIE_FURNISH.find((f) => f.kind === 'blat');
  assert.ok(blat && Math.abs((blat.z - blat.overrides.width / 2) - mb.spans.right[0]) <= 1, 'Mieszkanie: kafelki od końca blatu');
  assert.ok(!MIESZKANIE_OPENINGS.some((o) => o.wall === 'right'), 'Mieszkanie: brak okna na prawej ścianie (kafelki nie kolidują z oknem)');
});

test('S124/S285: Łazienka — szafka wisząca (2 skrzydła na całą szerokość blatu) otwiera się do 90° bez blokady ścianą', () => {
  const f = ROOM_FURNISH['Łazienka'].find((x) => x.kind === 'szafka-wiszaca' && x.overrides && x.overrides.doors === 2 && x.overrides.width === 1180);
  assert.ok(f, 'szafka wisząca na całą szerokość blatu nad pralką');
  const els = worldTemplate('szafka-wiszaca', f);
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, '2 skrzydła');
  const hw = 1250, hd = 1500, wt = 20, tol = 8, OUT = 10000;
  const walls = [
    { minX: -hw - OUT, maxX: -hw + wt - tol, minZ: -hd - OUT, maxZ: hd + OUT, label: 'Lewa' },
    { minX: hw - wt + tol, maxX: hw + OUT, minZ: -hd - OUT, maxZ: hd + OUT, label: 'Prawa' },
    { minX: -hw - OUT, maxX: hw + OUT, minZ: -hd - OUT, maxZ: -hd + wt - tol, label: 'Tyl' },
    { minX: -hw - OUT, maxX: hw + OUT, minZ: hd - wt + tol, maxZ: hd + OUT, label: 'Przód' }
  ];
  doors.forEach((door) => {
    const res = drc.doorSwingLimit({ x: door.transform.x, z: door.transform.z, width: door.width, thickness: door.thickness || 18, rx: door.transform.rx, ry: door.transform.ry, rz: door.transform.rz, hingeSide: door.hingeSide }, walls, { maxAngle: 90, step: 5 });
    assert.equal(res.blocked, false, 'skrzydło otwiera się do 90°: ' + JSON.stringify(res));
  });
  assert.ok(f.z <= 960, 'szafka odsunięta od narożnika ściany frontowej: z=' + f.z);
});

test('S124/S285: Pralnia — kosz na pranie pod oknem, w granicach pokoju, bez słupka i wolne przejście', () => {
  const pr = ROOM_FURNISH['Pralnia'];
  const basket = pr.find((f) => f.dec === 'kosz-na-pranie');
  assert.ok(basket, 'kosz na pranie w Pralni');
  const bd = decorations.decorationById('kosz-na-pranie');
  assert.ok(bd && bd.proc === 'laundry-basket', 'dekoracja kosz-na-pranie');
  const bb = aabb(basket, bd.width, bd.depth);
  const room = ROOM_PRESETS.find((p) => p.name === 'Pralnia');
  assert.ok(bb.x0 >= -room.w / 2 + 20 && bb.x1 <= room.w / 2 - 20, 'kosz w granicach pokoju (X): ' + JSON.stringify(bb));
  assert.ok(bb.z0 >= -room.d / 2 + 20 && bb.z1 <= room.d / 2 - 20, 'kosz w granicach pokoju (Z): ' + JSON.stringify(bb));
  assert.equal(pr.filter((f) => f.kind === 'mebel-generyczny' && f.cabinet).length, 0, 'brak słupka (S285)');
});

test('S124: Pokój nastolatka — bez dywanu, plecy szafy przesuwnej odsunięte ≥10 mm od ściany', () => {
  const list = ROOM_FURNISH['Pokój nastolatka'];
  assert.equal(list.some((f) => f.dec === 'dywan'), false, 'brak dywanu w pokoju nastolatka');
  const ward = list.find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.ok(ward, 'szafa przesuwna');
  // ściana prawa ma 20 mm grubości; wewnętrzne lico x = 1800 - 20 = 1780
  const innerFace = 3600 / 2 - 20;
  const backOuter = ward.x + ward.cabinet.depth / 2 + 3; // płyta MDF 3 mm za korpusem
  assert.ok(innerFace - backOuter >= 10, 'plecy szafy co najmniej 10 mm przed ścianą: ' + Math.round(innerFace - backOuter) + ' mm');
  assert.ok(ward.x + ward.cabinet.depth / 2 <= 3600 / 2, 'korpus szafy nie wchodzi w ścianę');
});

test('S124/S645/S667: Kuchnia - okno wrocilo na tylna sciane (nad blatem, zero konfliktow) + okno na prawej scianie zostaje', () => {
  resetStore(store);
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  const wins = ROOM_OPENINGS['Kuchnia'].filter((o) => o.type === 'window');
  const backWin = wins.find((w) => w.wall === 'back');
  const rightWin = wins.find((w) => w.wall === 'right');
  assert.ok(backWin, 'S667: okno na tylnej scianie wrocilo');
  assert.equal(backWin.pos, 0.2675, 'pozycja jak przed S645');
  assert.equal(backWin.w, 1200, 'szerokosc 1200');
  assert.ok(rightWin, 'S645: prawe okno zostaje');
  (ROOM_OPENINGS['Kuchnia'] || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w, o));
  const lay = kitchen.computeLayout({ wall: 'back', ...ROOM_KITCHEN_RUN['Kuchnia'] });
  assert.ok(lay.wallItems.length >= 3, 'szafki gorne w ciagu tylnym');
  assert.equal((lay.openingConflicts || []).length, 0, 'zero konfliktow ciagu z oknami: ' + JSON.stringify(lay.openingConflicts || []));
  const backItemsOverlap = lay.wallItems.filter((w) => !(w.type && w.type.empty)).filter((w) => Math.min(w.x1, 1670) - Math.max(w.x0, 470) > 1);
  assert.equal(backItemsOverlap.length, 0, 'gorne szafki nie zaslaniaja okna na tylnej scianie (1670..3130 vs okno 470..1670)');
});

test('S124: zlew w blacie szafki pod umywalkę — wycięcie w topie i misa przechodzi przez otwór (DRC bez kolizji)', () => {
  resetStore(store);
  const tpl = templates.getTemplate('szafka-pod-umywalke');
  const els = templates.generateFor('szafka-pod-umywalke', Object.assign({}, tpl.defaults, { materialId: 'm-whitegloss18' }));
  const top = els.find((e) => e.type === 'panel' && /Wierzch|Top/i.test(e.name || '') && Math.abs((e.transform.rx || 0)) > 1);
  assert.ok(top, 'wierzch szafki pod umywalkę');
  assert.ok(Array.isArray(top.cutouts) && top.cutouts.some((cc) => cc.type === 'sink'), 'wycięcie pod zlew w topie szafki');
  const cut = top.cutouts.find((cc) => cc.type === 'sink');
  assert.ok(cut.w >= 480 && cut.d >= 380, 'wycięcie mieści misę zlewu: ' + cut.w + '×' + cut.d);
  assert.ok(Math.abs(cut.x - top.width / 2) <= 1 && Math.abs(cut.front - (top.height - cut.d) / 2) <= 1, 'wycięcie na środku topu');
  const sinkEl = { id: 's', type: 'appliance', appliance: 'sink', name: 'Zlew' };
  const panelEl = { id: 'p', type: 'panel', name: 'Wierzch', cutouts: top.cutouts, groupId: 'vanity' };
  const drawerEl = { id: 'd', type: 'drawer', name: 'Szuflada 2', groupId: 'vanity' };
  const box = (x0, x1, y0, y1, z0, z1) => ({ min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } });
  const hit = box(-280, 280, 820, 1000, -240, 240);
  const furni = box(-382, 382, 900, 1000, -250, 250);
  assert.equal(drc.decorFurnitureClashes([{ el: sinkEl, b: hit }], [{ el: panelEl, b: furni }]).length, 0, 'misa w wycięciu to nie kolizja');
  assert.equal(drc.decorFurnitureClashes([{ el: sinkEl, b: hit }], [{ el: panelEl, b: furni }, { el: drawerEl, b: box(-369, 369, 760, 920, -250, 250) }]).length, 0, 'misa wbudowana w szafkę nie koliduje z jej szufladami');
  assert.equal(drc.decorFurnitureClashes([{ el: sinkEl, b: hit }], [{ el: { id: 'p2', type: 'panel', name: 'Wierzch' }, b: furni }]).length, 1, 'płyta bez wycięcia = kolizja');
  // S198: wyspa w Kuchni z wyspą jest BEZ zlewu — blat pełny, zlew wyłącznie na ścianie w ciągu kuchennym
  const kw = ROOM_FURNISH['Kuchnia z wyspą'];
  const blat = kw.find((f) => f.kind === 'blat');
  assert.ok(blat && !blat.overrides.cutType && blat.overrides.width === 2000 && blat.overrides.depth === 900, 'blat wyspy 2000×900 bez wycięcia');
  assert.equal(kw.filter((f) => f.kind === 'szafka-pod-zlew').length, 0, 'brak szafki pod zlew w wyspie');
  assert.equal(kw.filter((f) => f.dec === 'zlew').length, 0, 'brak zlewu na wyspie');
  const run = ROOM_KITCHEN_RUN['Kuchnia z wyspą'];
  assert.ok(run.items.some((i) => i.type === 'sink'), 'zlew pozostaje na ścianie (ciąg kuchenny)');
});

