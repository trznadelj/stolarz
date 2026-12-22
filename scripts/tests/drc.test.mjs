import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as drc from '../../public/js/drc.js';
import * as i18n from '../../public/js/i18n.js';

const bx = (x0, x1, y0, y1, z0, z1) => ({ min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } });

test('DRC dekoracje: klasyfikacja elementów (dekoracje vs elektryka/wnętrza mebli)', () => {
  assert.equal(drc.isDecorationElement({ type: 'model', model: 'sofa.glb' }), true);
  assert.equal(drc.isDecorationElement({ type: 'appliance', appliance: 'sofa3' }), true);
  assert.equal(drc.isDecorationElement({ type: 'appliance', appliance: 'socket' }), false);
  assert.equal(drc.isDecorationElement({ type: 'appliance', appliance: 'switch2' }), false);
  assert.equal(drc.isDecorationElement({ type: 'appliance', appliance: 'hanger-rail' }), false);
  assert.equal(drc.isDecorationElement({ type: 'panel' }), false);
});

test('DRC dekoracje: kanapa nachodząca na szafkę — wykryta kolizja 3D', () => {
  const sofa = { id: 'd1', type: 'appliance', appliance: 'sofa3', name: 'Sofa' };
  const cabinet = { id: 'f1', type: 'panel', name: 'Bok szafki', groupId: 'g1' };
  const hits = drc.decorFurnitureClashes(
    [{ el: sofa, b: bx(0, 2000, 0, 850, 0, 900) }],
    [{ el: cabinet, b: bx(1500, 2000, 0, 2000, 400, 1000) }]
  );
  assert.equal(hits.length, 1);
  assert.equal(hits[0].decor, sofa);
  assert.equal(hits[0].furniture, cabinet);
});

test('DRC dekoracje: dotyk / przenikanie poniżej progu / ta sama grupa — bez alarmu', () => {
  const lamp = { id: 'd1', type: 'model', model: 'lampka.glb', name: 'Lampka' };
  const vase = { id: 'd2', type: 'model', model: 'wazon.glb', name: 'Wazon' };
  const shelf = { id: 'f1', type: 'panel', name: 'Półka', groupId: 'g1' };
  const decorInGroup = { id: 'd3', type: 'model', model: 'kwiatek.glb', name: 'Kwiatek', groupId: 'g1' };
  // lampa stoi dokładnie na półce (styk) — brak kolizji
  assert.equal(drc.decorFurnitureClashes(
    [{ el: lamp, b: bx(0, 100, 500, 800, 0, 100) }],
    [{ el: shelf, b: bx(-500, 500, 482, 500, -250, 250) }]
  ).length, 0);
  // wazon wchodzi w półkę tylko na 18 mm (grubość płyty) — poniżej progu 20 mm
  assert.equal(drc.decorFurnitureClashes(
    [{ el: vase, b: bx(0, 100, 482, 800, 0, 100) }],
    [{ el: shelf, b: bx(-500, 500, 482, 500, -250, 250) }]
  ).length, 0);
  // dekoracja należąca do tej samej grupy meblowej — pomijana
  assert.equal(drc.decorFurnitureClashes(
    [{ el: decorInGroup, b: bx(0, 300, 0, 300, 0, 300) }],
    [{ el: shelf, b: bx(0, 400, 0, 400, 0, 400) }]
  ).length, 0);
});

test('DRC dekoracje: normalne przypadki bez fałszywych alarmów (dywan, gniazdko, obraz, lampa sufitowa)', () => {
  const rug = { id: 'd1', type: 'model', model: 'dywan.glb', name: 'Dywan', flat: true };
  const socket = { id: 'd2', type: 'appliance', appliance: 'socket', name: 'Gniazdko' };
  const picture = { id: 'd3', type: 'appliance', appliance: 'painting', name: 'Obraz' };
  const ceilingLamp = { id: 'd4', type: 'appliance', appliance: 'ceiling-plafond', name: 'Plafon' };
  const leg = { id: 'f1', type: 'panel', name: 'Noga', groupId: 'g1' };
  const wallPanel = { id: 'f2', type: 'panel', name: 'Tył', groupId: 'g2' };
  const cabinet = { id: 'f3', type: 'panel', name: 'Szafka', groupId: 'g3' };
  // dywan na podłodze pod nogami mebla
  assert.equal(drc.decorFurnitureClashes(
    [{ el: rug, b: bx(0, 2000, 0, 26, 0, 1500) }],
    [{ el: leg, b: bx(500, 560, 0, 420, 500, 560) }]
  ).length, 0);
  // gniazdko na ścianie w strefie tyłu mebla
  assert.equal(drc.decorFurnitureClashes(
    [{ el: socket, b: bx(500, 580, 300, 380, -990, -978) }],
    [{ el: wallPanel, b: bx(400, 1200, 0, 2000, -980, -962) }]
  ).length, 0);
  // obraz wysoko na ścianie, mebel niżej
  assert.equal(drc.decorFurnitureClashes(
    [{ el: picture, b: bx(200, 800, 1500, 2100, -990, -960) }],
    [{ el: cabinet, b: bx(100, 900, 0, 900, -900, -500) }]
  ).length, 0);
  // lampa sufitowa nad pokojem (nie sięga mebli)
  assert.equal(drc.decorFurnitureClashes(
    [{ el: ceilingLamp, b: bx(-210, 210, 2370, 2500, -210, 210) }],
    [{ el: cabinet, b: bx(-400, 400, 0, 2000, -400, 200) }]
  ).length, 0);
});

test('DRC dekoracje: skrzydło drzwi pomieszczenia nie jest meblem', () => {
  const decor = { id: 'd1', type: 'appliance', appliance: 'armchair', name: 'Fotel' };
  const roomDoor = { id: 'f1', type: 'door', name: 'Drzwi' }; // brak groupId = drzwi pomieszczenia
  assert.equal(drc.decorFurnitureClashes(
    [{ el: decor, b: bx(0, 900, 0, 850, 0, 900) }],
    [{ el: roomDoor, b: bx(100, 800, 0, 2000, 100, 140) }]
  ).length, 0);
});

test('i18n: komunikat kolizji dekoracji PL/EN', () => {
  i18n.setLang('pl');
  const pl = i18n.t('drc.decorHits');
  i18n.setLang('en');
  const en = i18n.t('drc.decorHits');
  assert.ok(pl && pl !== 'drc.decorHits');
  assert.ok(en && en !== 'drc.decorHits');
  assert.notEqual(pl, en);
  i18n.setLang('pl');
});

test('DRC szuflady w szafie przesuwnej: 3 skrzydla na 2 piony — szuflada niedostepna', () => {
  // Sypialnia przed poprawka: 2 piony (~830), 3 skrzydla (~575), skrzydla w ruchu 0.75*575 ~ 431
  const leaves = [
    { x0: -832, x1: -257, slideDir: 1, slideTravel: 431 },
    { x0: -287, x1: 288, slideDir: -1, slideTravel: 431 },
    { x0: 258, x1: 832, slideDir: -1, slideTravel: 431 }
  ];
  const r = drc.slidingDrawerCovered([-822, -12], leaves);
  assert.ok(r.covered > Math.max(30, r.width * 0.05), 'szuflada pozostaje zaslonieta: ' + r.covered + ' mm');
});

test('DRC szuflady w szafie przesuwnej: 3 piony / 3 skrzydla i 2 skrzydla — dostep', () => {
  // 3 piony, 3 skrzydla: skrzydla skrajne moga podjechac tylko do sasiedniego na torze,
  // srodkowe (tor tylny) chowa sie za skrzydlo skrajne.
  const leaves3 = [
    { x0: -832, x1: -257.3, slideDir: 1, slideTravel: 512.6 },
    { x0: -287.3, x1: 287.3, slideDir: -1, slideTravel: 544.7 },
    { x0: 257.3, x1: 832, slideDir: -1, slideTravel: 512.6 }
  ];
  const mid = drc.slidingDrawerCovered([-260, 264], leaves3);
  assert.ok(mid.covered <= Math.max(30, mid.width * 0.05), 'srodkowy pion dostepny: ' + mid.covered + ' mm');
  // 2 piony, 2 skrzydla (Poddasze): prawe skrzydlo chowa sie calkiem za lewe
  const leaves2 = [
    { x0: -507, x1: 15, slideDir: 1, slideTravel: 492 },
    { x0: -15, x1: 507, slideDir: -1, slideTravel: 492 }
  ];
  const right = drc.slidingDrawerCovered([31, 497], leaves2);
  assert.equal(right.covered, 0);
});

test('DRC polka nad szufladami: regula modulow (gory/dol) i przypadki brzegowe', () => {
  const sh = { type: 'shelf' }, sp = { type: 'space' }, dr = { type: 'drawer-inner' };
  // od gory do dolu: polka bezposrednio nad szufladami = OK
  assert.equal(drc.modulesHaveShelfAboveDrawers([sp, sh, sp, sh, dr, dr], false), true);
  // nad szufladami jest wolna przestrzen (polka wyzej) = brak polki nad szufladami
  assert.equal(drc.modulesHaveShelfAboveDrawers([sh, sp, sp, dr, dr], false), false);
  // brak szuflad = OK; szuflady pod samym blatem (nic nad nimi) = OK
  assert.equal(drc.modulesHaveShelfAboveDrawers([sp, sh, sp], false), true);
  assert.equal(drc.modulesHaveShelfAboveDrawers([dr, dr], false), true);
  // od dolu do gory (szafa przesuwna): szuflady, polka, polka = OK; szuflady, przestrzen = brak
  assert.equal(drc.modulesHaveShelfAboveDrawers([dr, sh, sh], true), true);
  assert.equal(drc.modulesHaveShelfAboveDrawers([dr, sp, sh], true), false);
});

test('DRC blat nad szufladami: geometria (gorna szuflada bez poziomej plyty nad soba)', () => {
  const drawer = (id, y) => ({ id, groupId: 'g1', b: { min: { x: 0, y, z: 0 }, max: { x: 800, y: y + 180, z: 500 } } });
  const panel = (id, y, g) => ({ id, groupId: g || 'g1', b: { min: { x: 0, y, z: 0 }, max: { x: 820, y: y + 18, z: 520 } } });
  const stack = [drawer('d1', 100), drawer('d2', 283), drawer('d3', 466)];
  // brak plyty nad gorna szuflada
  assert.deepEqual(drc.drawersWithoutTop(stack, []), ['d3']);
  // plyta bezposrednio nad gorna szuflada (4 mm przerwy) = OK
  assert.deepEqual(drc.drawersWithoutTop(stack, [panel('p1', 650)]), []);
  // plyta za daleko (400 mm nad szuflada) = nadal brak blatu
  assert.deepEqual(drc.drawersWithoutTop(stack, [panel('p1', 1046)]), ['d3']);
  // plyta z innej grupy nie liczy sie
  assert.deepEqual(drc.drawersWithoutTop(stack, [panel('p1', 650, 'g2')]), ['d3']);
  // pionowa plyta (bok) nie jest blatem
  const side = { id: 's1', groupId: 'g1', b: { min: { x: 820, y: 100, z: 0 }, max: { x: 838, y: 700, z: 520 } } };
  assert.deepEqual(drc.drawersWithoutTop(stack, [side]), ['d3']);
});

test('DRC kontakt na drzwiach pomieszczenia: wykrycie i brak falszywych alarmow', () => {
  // Mieszkanie w bloku: przelacznik w otworze drzwi sypialni (drzwi x=-1050, z=500, w=800, ry=180)
  const door = { x: -1050, z: 500, y: 1025, width: 800, height: 2050, thickness: 40, ry: Math.PI };
  const onDoor = { min: { x: -1240, y: 1010, z: 428 }, max: { x: -1160, y: 1090, z: 440 } };
  assert.equal(drc.electricalBoxOnDoor(onDoor, door), true);
  // po przesunieciu przelacznika na sciane obok drzwi — brak alarmu
  const beside = { min: { x: -560, y: 1010, z: 428 }, max: { x: -480, y: 1090, z: 440 } };
  assert.equal(drc.electricalBoxOnDoor(beside, door), false);
  // gniazdko wysoko ponad skrzydlem / daleko od plaszczyzny sciany — brak alarmu
  const high = { min: { x: -1240, y: 2200, z: 428 }, max: { x: -1160, y: 2280, z: 440 } };
  assert.equal(drc.electricalBoxOnDoor(high, door), false);
  const far = { min: { x: -1240, y: 1010, z: 800 }, max: { x: -1160, y: 1090, z: 812 } };
  assert.equal(drc.electricalBoxOnDoor(far, door), false);
});

test('DRC otwieranie drzwi szafki: kat otwarcia ograniczony przez przeszkode', () => {
  const door = { x: 0, z: 0, width: 600, thickness: 18, ry: 0, hingeSide: 'left' };
  // szafka 100 mm przed skrzydlem — skrzydlo zatrzyma sie przy ~10 stopniach
  const hit = drc.doorSwingLimit(door, [{ minX: -400, maxX: 400, minZ: 100, maxZ: 200, label: 'Szafka' }], { maxAngle: 90, step: 5 });
  assert.equal(hit.blocked, true);
  assert.ok(hit.angle > 0 && hit.angle <= 15, 'kat: ' + hit.angle);
  assert.equal(hit.obstacle.label, 'Szafka');
  // brak przeszkod — pelne otwarcie
  const free = drc.doorSwingLimit(door, [], { maxAngle: 90, step: 5 });
  assert.equal(free.blocked, false);
  // przeszkoda za drzwiami (po stronie plecow) nie blokuje otwierania
  const behind = drc.doorSwingLimit(door, [{ minX: -400, maxX: 400, minZ: -200, maxZ: -100, label: 'Sciana' }], { maxAngle: 90, step: 5 });
  assert.equal(behind.blocked, false);
  // grupa obrocona o 180 stopni (Euler rx=rz=pi, ry=0): skrzydlo otwiera sie w -Z, nie w strone przeszkody w +Z
  const flipped = drc.doorSwingLimit({ x: 0, z: 0, width: 600, thickness: 18, rx: Math.PI, ry: 0, rz: Math.PI, hingeSide: 'left' }, [{ minX: -400, maxX: 400, minZ: 100, maxZ: 200, label: 'Przod' }], { maxAngle: 90, step: 5 });
  assert.equal(flipped.blocked, false);
});

test('i18n: nowe komunikaty DRC PL/EN (szuflady, polka, kontakt, drzwi)', () => {
  i18n.setLang('pl');
  const keys = ['drc.slideDrawerBlocked', 'drc.shelfOverDrawers', 'drc.socketOnDoor', 'drc.doorSwingBlocked', 'drc.section', 'drc.partition', 'drc.noAccess', 'ad.manualCheck'];
  const pl = keys.map((k) => i18n.t(k));
  i18n.setLang('en');
  const en = keys.map((k) => i18n.t(k));
  keys.forEach((k, i) => {
    assert.ok(pl[i] && pl[i] !== k, 'PL: ' + k);
    assert.ok(en[i] && en[i] !== k, 'EN: ' + k);
    assert.notEqual(pl[i], en[i], 'PL != EN: ' + k);
  });
  i18n.setLang('pl');
});

test('DRC otwieranie drzwi szafki: skrzydło w ścianie (półprzestrzeń) i przeszkoda-AGD', () => {
  // Ściana lewa jako półprzestrzeń (x <= -250) — skrzydło otwierane w ścianę musi zostać wykryte
  const leftWall = [{ minX: -10250, maxX: -250, minZ: -1000, maxZ: 1000, label: 'Lewa' }];
  // drzwi na zewnątrz ściany, frontem (-X) w stronę ściany, zawias po lewej
  const intoWall = drc.doorSwingLimit({ x: -200, z: 0, width: 600, thickness: 18, ry: -Math.PI / 2, hingeSide: 'left' }, leftWall, { maxAngle: 90, step: 5 });
  assert.equal(intoWall.blocked, true, 'skrzydło wchodzi w ścianę');
  assert.ok(intoWall.angle > 0 && intoWall.angle < 85, 'kąt blokady < 85°: ' + intoWall.angle);
  assert.equal(intoWall.obstacle.label, 'Lewa');
  // te same drzwi frontem do wnętrza (+X) — pełne otwarcie
  const intoRoom = drc.doorSwingLimit({ x: -200, z: 0, width: 600, thickness: 18, ry: Math.PI / 2, hingeSide: 'left' }, leftWall, { maxAngle: 90, step: 5 });
  assert.equal(intoRoom.blocked, false, 'drzwi frontem do wnętrza otwierają się swobodnie');
  // przeszkoda bryłowa (lodówka) w zasięgu skrzydła
  const fridge = drc.doorSwingLimit({ x: 0, z: 0, width: 600, thickness: 18, ry: 0, hingeSide: 'left' }, [{ minX: -400, maxX: 400, minZ: 250, maxZ: 900, label: 'Lodówka' }], { maxAngle: 90, step: 5 });
  assert.equal(fridge.blocked, true, 'lodówka blokuje skrzydło');
  assert.ok(fridge.angle < 85, 'kąt blokady przez AGD: ' + fridge.angle);
  assert.equal(fridge.obstacle.label, 'Lodówka');
});

test('i18n: nazwy nowego szablonu i dekoracji dziecięcych PL/EN', () => {
  i18n.setLang('pl');
  const keys = ['tpl.crib', 'n.cribRail', 'n.cribPost', 'n.cribBase', 'n.cribSlat', 'dec.zabawki', 'dec.tablicaDziecieca', 'dec.przewijak'];
  const pl = keys.map((k) => i18n.t(k));
  i18n.setLang('en');
  const en = keys.map((k) => i18n.t(k));
  keys.forEach((k, i) => {
    assert.ok(pl[i] && pl[i] !== k, 'PL: ' + k);
    assert.ok(en[i] && en[i] !== k, 'EN: ' + k);
    assert.notEqual(pl[i], en[i], 'PL != EN: ' + k);
  });
  i18n.setLang('pl');
});

test('DRC droga od drzwi: dojście do przodu mebla, brak dojścia i wąskie gardło', () => {
  const entrance = { minX: -450, maxX: 450, minZ: 1100, maxZ: 2000, along: 'x' };
  const wardrobe = { key: 'g1', label: 'Szafa', minX: 1000, maxX: 3000, minZ: -2000, maxZ: -1400, frontX: 0, frontZ: 1 };
  const obstacles = [{ minX: 1000, maxX: 3000, minZ: -2000, maxZ: -1400 }];
  // wolny pokój — dojście od drzwi do przodu szafy
  const ok = drc.planReachability({ width: 4000, depth: 4000, obstacles, entrances: [entrance], targets: [wardrobe] });
  assert.equal(ok.unreachable.length, 0);
  assert.equal(ok.reachable.length, 1);
  // ściana przeszkód na całej szerokości — brak dojścia
  const blocked = drc.planReachability({
    width: 4000, depth: 4000,
    obstacles: obstacles.concat([{ minX: -2000, maxX: 2000, minZ: -200, maxZ: 200 }]),
    entrances: [entrance], targets: [wardrobe]
  });
  assert.deepEqual(blocked.unreachable.map((t) => t.label), ['Szafa']);
  // wąskie gardło 500 mm — za wąskie (min. ~70 cm)
  const narrow = drc.planReachability({
    width: 4000, depth: 4000,
    obstacles: obstacles.concat([{ minX: -2000, maxX: -250, minZ: -400, maxZ: -200 }, { minX: 250, maxX: 2000, minZ: -400, maxZ: -200 }]),
    entrances: [entrance], targets: [wardrobe]
  });
  assert.equal(narrow.unreachable.length, 1);
  // gardło 800 mm — przejście wystarczające
  const wide = drc.planReachability({
    width: 4000, depth: 4000,
    obstacles: obstacles.concat([{ minX: -2000, maxX: -400, minZ: -400, maxZ: -200 }, { minX: 400, maxX: 2000, minZ: -400, maxZ: -200 }]),
    entrances: [entrance], targets: [wardrobe]
  });
  assert.equal(wide.unreachable.length, 0);
  // wąskie drzwi (500 mm) — strefa wejścia za wąska
  const narrowDoor = drc.planReachability({
    width: 4000, depth: 4000, obstacles,
    entrances: [{ minX: -250, maxX: 250, minZ: 1100, maxZ: 2000, along: 'x' }], targets: [wardrobe]
  });
  assert.equal(narrowDoor.starts, 0);
  assert.equal(narrowDoor.unreachable.length, 1);
  // stół przy ścianie frontowej (front w ścianę) — anySide pozwala dojść od tyłu/boku
  const table = { key: 't1', label: 'Stół', minX: 1000, maxX: 1800, minZ: 1600, maxZ: 2000, frontX: 0, frontZ: 1, anySide: true };
  const tableObstacles = [{ minX: 1000, maxX: 1800, minZ: 1600, maxZ: 2000 }];
  const frontOnly = drc.planReachability({ width: 4000, depth: 4000, obstacles: tableObstacles, entrances: [entrance], targets: [Object.assign({}, table, { anySide: false })] });
  assert.equal(frontOnly.unreachable.length, 1);
  const anySide = drc.planReachability({ width: 4000, depth: 4000, obstacles: tableObstacles, entrances: [entrance], targets: [table] });
  assert.equal(anySide.unreachable.length, 0);
});
