// S295: uwagi z przycisku Uwaga (25.12 wieczorem), demo Kuchnia:
// (1) lodówka do zabudowy w ciągu (k-ex-fridge) ma wyglądać jak zintegrowana lodówka — kratka wentylacyjna u dołu
//     zamiast dolnego skrzydła, fronty licowe na całą szerokość obudowy, uchwyty przy szczelinie — i otwierać się
//     w wolną stronę (zawias po prawej, nie w ciąg; wcześniej skrzydło wpadało w koniec blatu).
// (2) słupek 450 (k-ex-tall, type tall, 2500) stoi na takich samych regulowanych nóżkach i cokole jak szafki dolne.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { doorSwingLimit, doorSwingObstacles } from '../../public/js/door-swing.js';
import { ROOM_PRESETS, ROOM_KITCHEN_RUN } from '../../public/js/rooms-data.js';

const NAME = 'Kuchnia';
const ROOM = ROOM_PRESETS.find((p) => p.name === NAME);

function setupKuchnia(runOverride) {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: ROOM.w, height: ROOM.h, depth: ROOM.d });
  store.setOpenings([]);
  const run = JSON.parse(JSON.stringify(runOverride || ROOM_KITCHEN_RUN[NAME]));
  kitchen.setKitchenRun(run);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return {
    els: store.state.elements || [],
    gs: (store.state.groups || []).filter((g) => g && g.kitchenRun),
    lay: kitchen.computeLayout(kitchen.getKitchenRun())
  };
}

const elIn = (els, gid) => els.filter((e) => e.groupId === gid);

// Bryła blatu (AABB w świecie) — przeszkoda, o którą zaczepiał lewy zawias lodówki.
function counterBox(els, gs) {
  const gids = new Set(gs.filter((g) => g.kitchenPart === 'countertop').map((g) => g.id));
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  els.filter((e) => e.isCountertop && gids.has(e.groupId)).forEach((e) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(e.width, e.height || e.thickness, e.thickness || e.depth), new THREE.MeshBasicMaterial()));
    g.position.set(e.transform.x, e.transform.y, e.transform.z);
    g.rotation.set(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0);
    g.updateMatrixWorld(true);
    g.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); box.union(tmp); } });
  });
  return { el: { id: 'ct', groupId: 'ct-grp', name: 'Blat' }, b: box };
}

test('S295: lodówka w zabudowie — kratka wentylacyjna u dołu zamiast skrzydła, front nad lodówką z zawiasem po prawej', async () => {
  const { els, gs } = setupKuchnia();
  const house = gs.find((g) => g.kitchenItemId === 'k-ex-fridge' && g.kitchenKind === 'obudowa-lodowki');
  assert.ok(house, 'grupa obudowy lodówki');
  const hEls = elIn(els, house.id);
  // dolny pas obudowy = kratka wentylacyjna w materiale kuchni (nie drzwi z uchwytem)
  const vent = hEls.find((e) => e.type === 'appliance' && e.appliance === 'fridge-vent');
  assert.ok(vent, 'kratka wentylacyjna (fridge-vent) w obudowie lodówki');
  assert.ok(Math.abs(vent.width - 594) <= 1, 'szerokość kratki ~ front obudowy: ' + vent.width);
  assert.ok(vent.height >= 60 && vent.height <= 100, 'wysokość kratki ~100 mm: ' + vent.height);
  assert.equal(vent.materialId, 'm-white18', 'rama kratki w materiale kuchni');
  assert.equal(vent.noCollide, true, 'kratka nie liczy się do kolizji');
  assert.ok(Math.abs((vent.transform.y - vent.height / 2) - 3) <= 1, 'kratka u dołu obudowy (od y≈3): ' + (vent.transform.y - vent.height / 2));
  assert.ok(!hEls.some((e) => e.type === 'door' && /dół/.test(e.name || '')), 'brak dolnego skrzydła z uchwytem');
  const topDoor = hEls.filter((e) => e.type === 'door');
  assert.equal(topDoor.length, 1, 'jedno skrzydło nad lodówką');
  assert.equal(topDoor[0].hingeSide, 'right', 'front nad lodówką otwiera się w prawo (w wolną stronę)');
  assert.ok(/góra/.test(topDoor[0].name || ''), 'nazwa frontu nad lodówką: ' + topDoor[0].name);
  assert.ok(Math.abs((topDoor[0].transform.y - topDoor[0].height / 2) - 1883) <= 2, 'front nad lodówką nad niszą: ' + (topDoor[0].transform.y - topDoor[0].height / 2))
  // 3D kratki: ciemny kanał + listwy w obrysie elementu (lokalnie y -h/2..h/2, z -d/2..d/2)
  const g = new THREE.Group();
  applianceGroup(vent, g);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const colors = meshes.map((m) => m.material && m.material.color && m.material.color.getHex());
  assert.ok(colors.filter((c) => c === 0x15171a).length >= 1, 'ciemny kanał kratki');
  assert.ok(colors.filter((c) => c === 0x3a3f45).length >= 4, 'listwy kratki (co najmniej 4)');
  const box = new THREE.Box3().setFromObject(g);
  assert.ok(box.min.y >= -vent.height / 2 - 1 && box.max.y <= vent.height / 2 + 1, 'kratka w pasie 0..' + vent.height);
  assert.ok(box.max.z <= vent.depth / 2 + 1 && box.min.z >= -vent.depth / 2 - 1, 'kratka licowo w grubości frontu');
  // wnętrze lodówki (deko) nadal w niszy
  const frGrp = gs.find((g2) => g2.kitchenPart === 'agd-fridge');
  const frEl = els.find((e) => e.groupId === frGrp.id && e.appliance === 'fridgebuilt');
  assert.ok(frEl && frEl.fridgeInterior, 'deko lodówki z wnętrzem w niszy');
  assert.equal(frEl.transform.y, 100, 'deko lodówki 100 mm nad dołem (nad kratką)');
});

test('S295: skrzydła lodówki — nakładane na całą szerokość, licowe z frontami, zawias po prawej, uchwyty przy szczelinie', () => {
  const { els, gs } = setupKuchnia();
  const frGrp = gs.find((g) => g.kitchenPart === 'agd-fridge');
  const frDoors = els.filter((e) => e.groupId === frGrp.id && e.type === 'door');
  assert.equal(frDoors.length, 2, 'dwa skrzydła lodówki');
  const house = gs.find((g) => g.kitchenItemId === 'k-ex-fridge' && g.kitchenKind === 'obudowa-lodowki');
  const topDoor = els.find((e) => e.groupId === house.id && e.type === 'door');
  const sinkGrp = gs.find((g) => g.kitchenItemId === 'k-ex-sink' && g.kitchenKind !== undefined && !g.kitchenPart);
  const sinkDoor = sinkGrp ? els.find((e) => e.groupId === sinkGrp.id && e.type === 'door') : null;
  assert.ok(sinkDoor, 'skrzydło szafki dolnej (odniesienie dla lica frontów)');
  const faceOf = (d) => d.transform.z + (d.thickness || 18) / 2;
  // S305: dolne skrzydło = zamrażalnik, górne = chłodziarka
  const lower = frDoors.find((d) => /zamrażarka/.test(d.name || ''));
  const upper = frDoors.find((d) => /chłodziarka/.test(d.name || ''));
  assert.ok(lower && upper, 'zamrażalnik + chłodziarka');
  frDoors.forEach((d) => {
    assert.equal(d.hingeSide, 'right', 'zawias po prawej (strona ściany) — skrzydło nie otwiera się w ciąg: ' + d.name);
    assert.ok(Math.abs(d.width - 592) <= 1, 'skrzydło nakładane na całą szerokość obudowy (592): ' + d.width);
    assert.ok(Math.abs(faceOf(d) - faceOf(topDoor)) <= 0.5, 'lico skrzydła = lico frontu obudowy: ' + faceOf(d) + ' vs ' + faceOf(topDoor));
    assert.ok(Math.abs(faceOf(d) - faceOf(sinkDoor)) <= 0.5, 'lico skrzydła = lico frontów szafek dolnych: ' + faceOf(d) + ' vs ' + faceOf(sinkDoor));
  });
  // S305: podział zamrażalnik (dół, ~36%) / chłodziarka (góra, ~64%) i 4 mm szczelina
  assert.ok(Math.abs((lower.transform.y + lower.height / 2) - 736) <= 2, 'góra zamrażalnika: ' + (lower.transform.y + lower.height / 2));
  assert.ok(Math.abs((upper.transform.y - upper.height / 2) - 740) <= 2, 'dół chłodziarki: ' + (upper.transform.y - upper.height / 2));
  assert.ok(upper.transform.y - upper.height / 2 > lower.transform.y + lower.height / 2, 'chłodziarka nad zamrażalnikiem');
  assert.ok(upper.height > lower.height, 'chłodziarka wyższa niż zamrażalnik');
  // uchwyty pionowe przy szczelinie (dolny tuż pod szczeliną, górny tuż nad szczeliną) — jak w lodówce
  const hnLen = (d) => Math.min(400, d.height * 0.55);
  const gapLower = (lower.height / 2) - (lower.handleY + hnLen(lower) / 2);
  const gapUpper = (upper.handleY - hnLen(upper) / 2) + upper.height / 2;
  assert.ok(lower.handleY > 0 && upper.handleY < 0, 'uchwyty po stronie szczeliny (dolny u góry, górny u dołu)');
  assert.ok(gapLower >= 40 && gapLower <= 110, 'uchwyt zamrażalnika ~70 mm pod szczeliną: ' + gapLower.toFixed(0));
  assert.ok(gapUpper >= 40 && gapUpper <= 110, 'uchwyt chłodziarki ~70 mm nad szczeliną: ' + gapUpper.toFixed(0));
  const hyW = (d) => d.transform.y + d.handleY;
  assert.ok(hyW(upper) - hnLen(upper) / 2 > hyW(lower) + hnLen(lower) / 2, 'uchwyty po dwóch stronach szczeliny: ' + hyW(lower).toFixed(0) + ' / ' + hyW(upper).toFixed(0));
});

test('S295: skrzydła lodówki otwierają się w wolną stronę (prawy zawias > 100°; lewy zaczepiał o blat)', () => {
  const { els, gs } = setupKuchnia();
  const frGrp = gs.find((g) => g.kitchenPart === 'agd-fridge');
  const frDoors = els.filter((e) => e.groupId === frGrp.id && e.type === 'door');
  const ct = counterBox(els, gs);
  const limitFor = (d, hingeSide) => {
    const t = d.transform;
    const obs = doorSwingObstacles(d, { room: store.room, boxes: [ct] });
    const base = { x: t.x, z: t.z, width: d.width, thickness: d.thickness, rx: t.rx, ry: t.ry, rz: t.rz, hingeSide: hingeSide || d.hingeSide, pivotZ: -(d.thickness || 18) / 2 };
    return doorSwingLimit(base, obs, { maxAngle: 110, step: 1, hingeOut: d.thickness || 18, clearance: 60 });
  };
  frDoors.forEach((d) => {
    const res = limitFor(d);
    assert.ok(res.angle >= 100, 'skrzydło z zawiasem po prawej otwiera się > 100°: ' + res.angle + '°');
  });
  // S305: wysokie skrzydło chłodziarki (góra) lewym zawiasem wchodzi w blat — dlatego prawy
  const upperDoor = frDoors.find((d) => /chłodziarka/.test(d.name || ''));
  const left = limitFor(upperDoor, 'left');
  assert.equal(left.blocked, true, 'kontrolnie: lewy zawias zaczepiałby o blat');
  assert.ok(left.angle <= 95, 'lewy zawias blokowany przez koniec blatu: ' + left.angle + '°');
});

test('S295: słupek 450 (k-ex-tall, type tall) stoi na regulowanych nóżkach i cokole jak szafki dolne', () => {
  const { els, gs, lay } = setupKuchnia();
  const tallBase = lay.baseItems.find((b) => b.item.id === 'k-ex-tall');
  assert.ok(tallBase, 'słupek w układzie');
  assert.equal(tallBase.bodyBottom, kitchen.PLINTH_H, 'w układzie słupek zaczyna się nad cokołem (100)');
  assert.equal(tallBase.bodyTop, 2500, 'góra słupka nadal na 2500 (do sufitu)');
  const tallGrp = gs.find((g) => g.kitchenItemId === 'k-ex-tall');
  const tEls = elIn(els, tallGrp.id);
  const legs = tEls.filter((e) => e.type === 'leg');
  assert.equal(legs.length, 4, '4 regulowane nóżki pod słupkiem (jak szafka dolna 450)');
  const x0w = -ROOM.w / 2 + 20 + tallBase.x0; // lico ściany tylnej + pozycja słupka w ciągu
  legs.forEach((l) => {
    assert.equal(l.height, 100, 'nóżka 100 mm (jak szafki dolne)');
    assert.equal(l.transform.y, 50, 'nóżka stoi na podłodze');
    assert.ok(l.transform.x >= x0w && l.transform.x <= x0w + 450, 'nóżka w obrysie słupka (x): ' + l.transform.x);
    assert.ok(l.transform.z >= -ROOM.d / 2 + 20 && l.transform.z <= -ROOM.d / 2 + 20 + 560, 'nóżka pod korpusem słupka (z): ' + l.transform.z);
  });
  const panels = tEls.filter((e) => e.type === 'panel');
  const yBot = (e) => e.transform.y - (Math.abs(e.transform.rx) > 1 ? (e.thickness || 18) / 2 : e.height / 2);
  const yTop = (e) => e.transform.y + (Math.abs(e.transform.rx) > 1 ? (e.thickness || 18) / 2 : e.height / 2);
  const bodyMin = Math.min(...panels.map(yBot));
  const bodyMax = Math.max(...panels.map(yTop));
  assert.ok(Math.abs(bodyMin - 100) <= 0.5, 'korpus słupka zaczyna się na 100 mm (na nóżkach): ' + bodyMin);
  assert.ok(Math.abs(bodyMax - 2500) <= 0.5, 'korpus sięga 2500 (sufit): ' + bodyMax);
  const drawers = tEls.filter((e) => e.type === 'drawer');
  assert.equal(drawers.length, 2, '2 szuflady u dołu słupka');
  drawers.forEach((d) => assert.ok(d.transform.y - d.height / 2 >= 100 - 0.5, 'szuflada nad nóżkami (>= 100): ' + (d.transform.y - d.height / 2)));
  const door = tEls.find((e) => e.type === 'door');
  assert.ok(door && door.transform.y < 2500 && Math.abs(door.transform.y + door.height / 2 - 2497) <= 6, 'skrzydło dochodzi do góry korpusu');
  // cokół ciągnie się pod słupkiem (jeden odcinek od słupka do końca szafek dolnych, przed lodówką)
  const cargo = lay.baseItems.find((b) => b.item.id === 'k-ex-cargo');
  assert.ok(lay.plinthRuns.some((r) => Math.abs(r.x0 - tallBase.x0) < 1 && Math.abs(r.x1 - cargo.x1) < 1), 'cokół od słupka do cargo (jak pod szafkami dolnymi)');
  const plinth = gs.find((g) => g.kitchenPart === 'plinth');
  assert.ok(plinth, 'grupa cokołu w projekcie');
  const pEl = elIn(els, plinth.id).find((e) => e.type === 'panel');
  assert.ok(Math.abs(pEl.width - (cargo.x1 - tallBase.x0)) < 1, 'cokół obejmuje słupek 450 + szafki dolne: ' + pEl.width);
  assert.ok(Math.abs(yTop(pEl) - 100) <= 0.5 && Math.abs(yBot(pEl)) <= 0.5, 'cokół 0..100, tak jak pod szafkami dolnymi');
  assert.equal(pEl.materialId, 'm-white18', 'cokół w materiale kuchni');
  assert.ok(Math.min(...panels.map(yBot)) >= yTop(pEl) - 0.5, 'korpus słupka nad cokołem (bez przenikania)');
  // elewacja 2D: pas cokołu pod słupkiem + korpus słupka od 100 do 2500
  const svg = kitchen.buildElevationSVG(lay);
  const i = svg.indexOf('data-type="tall"');
  assert.ok(i >= 0, 'słupek w elewacji');
  const j = svg.indexOf('<g class="kt-item', i + 10);
  const slice = svg.slice(i, j < 0 ? svg.length : j);
  assert.ok(/height="2400"/.test(slice), 'elewacja: korpus słupka 2400 (od 100 do 2500)');
});

test('S295: "Kuchnia z wyspą" — lodówka też ma kratkę, zawias w prawo, a cokół nie wchodzi w lodówkę', () => {
  const other = ROOM_PRESETS.find((p) => p.name === 'Kuchnia z wyspą');
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: other.w, height: other.h, depth: other.d });
  store.setOpenings([]);
  kitchen.setKitchenRun(JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN['Kuchnia z wyspą'])));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const els = store.state.elements || [];
  const gs = (store.state.groups || []).filter((g) => g && g.kitchenRun);
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const frBase = lay.baseItems.find((b) => b.item.id === 'kw-fridge');
  assert.ok(frBase, 'lodówka w układzie');
  const house = gs.find((g) => g.kitchenItemId === 'kw-fridge' && g.kitchenKind === 'obudowa-lodowki');
  assert.ok(elIn(els, house.id).some((e) => e.appliance === 'fridge-vent'), 'kratka wentylacyjna w obudowie');
  const frGrp = gs.find((g) => g.kitchenPart === 'agd-fridge');
  const frDoors = els.filter((e) => e.groupId === frGrp.id && e.type === 'door');
  assert.equal(frDoors.length, 2);
  frDoors.forEach((d) => assert.equal(d.hingeSide, 'right', 'zawias po prawej'));
  // cokół: pod słupkiem (od 0) i dalej za lodówką — nigdy pod lodówką (ma własną kratkę)
  assert.ok(lay.plinthRuns.some((r) => Math.abs(r.x0 - 0) < 1 && r.x1 <= frBase.x0 + 0.5), 'cokół od słupka do lodówki');
  lay.plinthRuns.forEach((r) => {
    assert.ok(!(r.x0 < frBase.x1 - 0.5 && r.x1 > frBase.x0 + 0.5), 'cokół nie przechodzi pod lodówką: [' + r.x0 + '..' + r.x1 + ']');
  });
});

test('S295: i18n PL/EN — nazwa kratki wentylacyjnej + parytet', () => {
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  i18n.setLang('pl');
  const pl = i18n.t('n.fridgeVent');
  i18n.setLang('en');
  const en = i18n.t('n.fridgeVent');
  assert.ok(pl && pl !== 'n.fridgeVent', 'PL: ' + pl);
  assert.ok(en && en !== 'n.fridgeVent', 'EN: ' + en);
  assert.notEqual(pl, en);
  i18n.setLang('pl');
});
