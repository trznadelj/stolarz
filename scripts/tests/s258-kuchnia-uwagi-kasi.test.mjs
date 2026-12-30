// S258: uwagi Kasi do kuchni (demo "Kuchnia z wyspą"):
// (1) lodówka przeniesiona z lewej ściany (samotna deko-lodówka przy kredensie) do ciągu szafek — obudowa w bloku wysokich szafek,
//     zaraz za słupkiem, po lewej stronie zlewu;
// (2) przy wyspie hokery barowe (inny model niż krzesła przy stole), stół z 4 krzesłami bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as decorations from '../../public/js/decorations.js';
import * as templates from '../../public/js/templates.js';
import * as THREE from 'three';
import { applianceGroup } from '../../public/js/appliances.js';
import { ROOM_PRESETS, ROOM_KITCHEN_RUN, ROOM_FURNISH, ROOM_OPENINGS, SAMPLE_STYLE } from '../../public/js/rooms-data.js';

const NAME = 'Kuchnia z wyspą';
const ROOM = ROOM_PRESETS.find((p) => p.name === NAME);
const X0 = -ROOM.w / 2 + 20; // wewnętrzne lico ściany tylnej (t = 20)

function setupWithOpenings() {
  resetStore(store);
  store.setRoom({ width: ROOM.w, height: ROOM.h, depth: ROOM.d });
  (ROOM_OPENINGS[NAME] || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w, o));
}

test('S258: Kuchnia z wyspą — lodówka (kw-fridge) zabudowana w ciągu wysokich szafek, za słupkiem i przed zlewem', () => {
  const run = ROOM_KITCHEN_RUN[NAME];
  assert.ok(run, 'ciąg kuchni z wyspą');
  const items = run.items;
  const fi = items.findIndex((i) => i.type === 'fridge');
  assert.ok(fi >= 0, 'lodówka jest elementem ciągu (typ fridge)');
  assert.equal(items[fi].id, 'kw-fridge', 'id obudowy lodówki');
  assert.equal(items[fi].width, 600, 'obudowa lodówki 600 szerokości');
  assert.equal(items[fi].height, ROOM.h, 'obudowa lodówki do sufitu (2600)');
  assert.equal(items[fi - 1].id, 'kw-tall', 'lodówka od razu za słupkiem (blok wysokich szafek)');
  assert.equal(items[fi + 1].id, 'kw-sink', 'zlew po prawej stronie lodówki');
  assert.equal(items[fi - 1].doorOpenDir, 'left', 'skrzydło słupka zawiasami od ściany (nie w lodówkę)');

  const lay = kitchen.computeLayout(run);
  // ciąg jest ciągły: kolejne szafki stykają się bez przerw
  lay.baseItems.forEach((b, i) => {
    if (i > 0) assert.ok(Math.abs(b.x0 - lay.baseItems[i - 1].x1) < 0.5, 'ciągły ciąg: ' + b.item.id + ' styka się z poprzednim');
  });
  assert.ok(lay.lowerLen <= run.wallLength + 0.5, 'ciąg mieści się w ścianie: ' + lay.lowerLen + ' <= ' + run.wallLength);
  assert.equal(lay.overLimit, false, 'brak przekroczenia długości ściany');

  // lodówka należy do bloku wysokich szafek na początku ciągu (tall = słupek + lodówka)
  const tallBlock = lay.baseItems.filter((b) => b.tall);
  assert.deepEqual(tallBlock.map((b) => b.item.id), ['kw-tall', 'kw-fridge'], 'blok wysokich szafek: słupek + lodówka');
  const tallEnd = Math.max(...tallBlock.map((b) => b.x1));
  assert.ok(tallEnd === 450 + 600, 'blok wysokich szafek 1050 mm: ' + tallEnd);

  // żadna szafka górna nie wchodzi w blok wysokich szafek (lodówka do sufitu)
  assert.ok(lay.wallItems.length >= 5, 'co najmniej 5 szafek górnych: ' + lay.wallItems.length);
  lay.wallItems.forEach((w) => {
    if (w.type && w.type.empty) return; // S719: puste miejsce górne (dawny upperOffset) może zachodzić na słupek
    assert.ok(w.x0 >= tallEnd - 0.5, 'szafka górna ' + w.item.id + ' za blokiem wysokich szafek (' + w.x0 + ' >= ' + tallEnd + ')');
  });
  assert.equal(lay.warnTallOverlap, false, 'brak nachodzenia szafek górnych na wysokie');
  // okap nad piekarnikiem (płyta indukcyjna nad kw-oven)
  const hood = lay.wallItems.find((w) => w.item.id === 'kw-wall-560');
  const oven = lay.baseItems.find((b) => b.item.id === 'kw-oven');
  assert.ok(hood && oven, 'okap i piekarnik w ciągu');
  assert.ok(Math.abs((hood.x0 + hood.x1) / 2 - (oven.x0 + oven.x1) / 2) <= 1, 'okap wycentrowany nad piekarnikiem');

  // brak kolizji z otworami (drzwi/okno) — ciąg kończy się przed oknem na ścianie tylnej
  setupWithOpenings();
  const lay2 = kitchen.computeLayout(run);
  assert.deepEqual(lay2.openingConflicts, [], 'brak kolizji ciągu z drzwiami/oknem');
  const win = (ROOM_OPENINGS[NAME] || []).find((o) => o.wall === 'back' && o.type === 'window');
  assert.ok(win, 'okno na ścianie tylnej');
  const winX0 = (win.pos - 0.5) * ROOM.w - win.w / 2;
  const runEndX = X0 + lay2.lowerLen;
  assert.ok(runEndX <= winX0 - 30, 'koniec ciągu min. 30 mm przed oknem: ' + Math.round(runEndX) + ' <= ' + Math.round(winX0 - 30));

  // kafelki (backsplash) zaczynają się za całym blokiem wysokich szafek i kończą z ciągiem
  const band = SAMPLE_STYLE[NAME].band;
  assert.ok(Math.abs(band.spans.back[0] - (X0 + tallEnd)) <= 1, 'kafelki od końca bloku wysokich szafek: ' + band.spans.back[0] + ' ~ ' + (X0 + tallEnd));
  assert.ok(Math.abs(band.spans.back[1] - runEndX) <= 1, 'kafelki do końca blatu: ' + band.spans.back[1] + ' ~ ' + runEndX);
});

test('S258: Kuchnia z wyspą — po wstawieniu do projektu lodówka to grupa obudowy + fridgebuilt (bez samotnej deko-lodówki)', () => {
  const run = JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN[NAME]));
  setupWithOpenings();
  kitchen.setKitchenRun(run);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const groups = (store.state.groups || []).filter((g) => g.kitchenRun);
  const gap = store.state.groups.find((g) => g.kitchenRun && g.kitchenItemId === 'kw-fridge' && g.kitchenKind === 'obudowa-lodowki');
  const gapp = store.state.groups.find((g) => g.kitchenRun && g.kitchenItemId === 'kw-fridge' && g.kitchenKind === 'lodowka-do-zabudowy');
  assert.ok(gap, 'grupa obudowy lodowki (obudowa-lodowki) w ciągu');
  assert.ok(gapp, 'grupa lodowki do zabudowy (lodowka-do-zabudowy)');
  const obud = (store.state.elements || []).filter((e) => e.groupId === gap.id);
  assert.ok(obud.some((e) => e.type === 'panel'), 'obudowa ma płyty');
  assert.ok(obud.some((e) => e.type === 'door'), 'obudowa ma fronty');
  const fridge = (store.state.elements || []).filter((e) => e.appliance === 'fridgebuilt');
  assert.equal(fridge.length, 1, '1 lodówka do zabudowy (fridgebuilt) w projekcie');
  assert.equal(fridge[0].groupId, gapp.id, 'lodówka w grupie lodowka-do-zabudowy');
  // lodówka stoi w ciągu na ścianie tylnej (za blokiem wysokich szafek, przed zlewem) — nie na lewej ścianie przy kredensie
  const backZ = -ROOM.d / 2 + 20;
  assert.ok(fridge[0].transform.z < backZ + 300, 'lodówka przy ścianie tylnej (z=' + Math.round(fridge[0].transform.z) + ')');
  assert.ok(fridge[0].transform.x > X0 + 450 && fridge[0].transform.x < X0 + 450 + 600, 'lodówka w polu kw-fridge (x=' + Math.round(fridge[0].transform.x) + ')');
  assert.ok(Math.abs(fridge[0].transform.x - (X0 + 450 + 300)) <= 1, 'środek lodówki w obudowie');

  const kw = ROOM_FURNISH[NAME];
  assert.equal(kw.filter((f) => f.dec === 'lodowka').length, 0, 'brak samotnej deko-lodówki poza ciągiem');
  // żaden element projektu nie udaje starej deko-lodówki (proc fridge z decorations)
  const standalone = (store.state.elements || []).filter((e) => e.type === 'appliance' && e.appliance === 'fridge');
  assert.equal(standalone.length, 0, 'brak samotnej lodówki (appliance=fridge) w projekcie');
  // w projekcie są 4 zwykłe szafki wiszące + okap (4 listwy LED, okap bez LED) — jak wcześniej
  const wall = groups.filter((g) => g.kitchenKind === 'szafka-wiszaca');
  assert.equal(wall.length, 4, '4 szafki wiszące');
});

test('S258: Kuchnia z wyspą — przy wyspie 2 hokery barowe (inny model niż 4 krzesła przy stole)', () => {
  const kw = ROOM_FURNISH[NAME];
  const hokers = kw.filter((f) => f.dec === 'hoker');
  assert.equal(hokers.length, 2, '2 hokery przy wyspie');
  hokers.forEach((h) => {
    assert.ok(h.z > 200, 'hoker przed wyspą (front blatu z=200): z=' + h.z);
    assert.ok(h.z < 700, 'hoker blisko wyspy (przy blacie): z=' + h.z);
    assert.equal(h.ry, 180, 'hoker zwrócony przodem do wyspy');
    assert.equal(h.y || 0, 0, 'hoker stoi na podłodze');
  });
  assert.deepEqual(hokers.map((h) => h.x).sort((a, b) => a - b), [-350, 300], 'hokery w miejscu dawnych krzeseł przy wyspie');

  // model hokera: dekoracja proceduralna 'hoker' (barowa wysokość 900, tapicerowane siedzisko, metalowe nogi)
  const hd = decorations.decorationById('hoker');
  assert.ok(hd && hd.proc === 'hoker', 'model dekoracji hoker (proc=hoker)');
  assert.equal(hd.height, 900, 'hoker barowy wysokości 900 mm');
  assert.equal(hd.width, 400, 'hoker 400 mm szerokości');
  assert.ok(!decorations.decorationById('krzeslo'), 'krzesło nie jest dekoracją — inny model (mebel z szablonu)');

  // stół zostaje z 4 zwykłymi krzesłami (kind: krzeslo, szablon z templates)
  const table = kw.find((f) => f.kind === 'stol');
  assert.ok(table && table.x === 1800 && table.z === 1150, 'stół jadalny zostaje');
  const chairs = kw.filter((f) => f.kind === 'krzeslo');
  assert.equal(chairs.length, 4, '4 krzesła przy stole');
  assert.ok(templates.getTemplate('krzeslo'), 'szablon krzesła (mebel) istnieje');
  chairs.forEach((c) => {
    assert.ok(c.material, 'krzesło ma materiał (mebel), hoker ma własną kolorystykę');
    assert.ok(Math.abs(c.x - table.x) <= 400 && Math.abs(c.z - table.z) <= 600, 'krzesło przy stole (nie przy wyspie)');
  });
  assert.equal(kw.filter((f) => f.kind === 'krzeslo' && f.z < 700 && Math.abs(f.x) < 1100).length, 0, 'żadne zwykłe krzesło nie stoi przy wyspie');
  // przy stole nie ma hokerów
  hokers.forEach((h) => assert.ok(h.z < 600, 'hoker tylko przy wyspie, nie przy stole'));
});

test('S258/S599: Kuchnia z wyspą — hoker i krzesło to dekoracje (appliance), bez płyt mebla', () => {
  const tpl = templates.getTemplate('krzeslo');
  assert.ok(tpl, 'szablon krzesła istnieje');
  const chairEls = templates.generateFor('krzeslo', tpl.defaults);
  assert.ok(chairEls.length > 0, 'krzesło generuje element z szablonu');
  assert.ok(chairEls.every((e) => e.type === 'appliance' && e.appliance === 'chair' && e.decorFurniture === true), 'S599: krzesło to dekoracja ruchoma (appliance chair), bez płyt/okuć');
  const hd = decorations.decorationById('hoker');
  assert.ok(hd && hd.proc === 'hoker', 'hoker to dekoracja proceduralna (appliance hoker)');
  const g = new THREE.Group();
  applianceGroup({ appliance: 'hoker', width: hd.width, height: hd.height, depth: hd.depth }, g);
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g);
  assert.ok(g.children.length >= 8, 'hoker: siedzisko, 4 nogi, podnóżek, oparcie');
  assert.ok(bb.max.y - bb.min.y > 700, 'hoker barowy wysokości ~900 mm (niezwykłe krzesło stołowe)');
});
