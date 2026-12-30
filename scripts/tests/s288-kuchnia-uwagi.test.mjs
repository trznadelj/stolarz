// S288: uwagi 25.12 — demo Kuchnia (biała + kwadratowe kafelki 30×30), Kuchnia w U:
// szafka-kosz pod zlew (wysuwany front), zmywarka, narożne LeMans II / Magic Corner II (bez karuzeli),
// 2 szuflady u dołu słupka z piekarnikiem.
import test from 'node:test';
import { kitchenSource } from './kitchen-src.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';
import * as catalog from '../../public/js/element-catalog.js';
import * as templates from '../../public/js/templates.js';
import { ROOM_PRESETS, ROOM_KITCHEN_RUN, SAMPLE_STYLE } from '../../public/js/rooms-data.js';
import { KUCHNIA_SZAWLOWA_MATERIAL } from '../../public/js/demo-kuchnia-szawlowa.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const kJGroups = () => (store.state.groups || []).filter((g) => g && g.kitchenRun);
const els = () => store.state.elements || [];
const elsIn = (g) => els().filter((e) => e.groupId === g.id);

test('S288: demo Kuchnia — biała kolorystyka (m-white18, flat) i duże kwadratowe kafelki 30×30', () => {
  const stl = SAMPLE_STYLE['Kuchnia'];
  const run = ROOM_KITCHEN_RUN['Kuchnia'];
  assert.equal(run.bodyMaterial, 'm-white18', 'białe korpusy i fronty');
  assert.equal(run.topMaterial, 'm-sonoma18', 'blat Dąb Sonoma (jak wcześniej)');
  assert.ok(!run.frontStyle || run.frontStyle === 'flat', 'fronty flat (shaker zostaje dla Kuchni szałwiowej)');
  assert.notEqual(run.bodyMaterial, 'm-green18', 'bez butelkowej zieleni w tym demie');
  // kafelki: kwadrat 30×30, bez wiązania ceglanego
  assert.equal(stl.band.bandType, 'tiles');
  assert.equal(stl.band.format, '30x30', 'duże kwadratowe kafelki 30×30');
  const sp = catalog.tileSpecFor(stl.band);
  assert.equal(sp.tileW, 300);
  assert.equal(sp.tileH, 300);
  assert.equal(sp.bond, 'stack', 'prosto (bez przesunięcia metro)');
  assert.ok(sp.cols >= 2 && sp.rows >= 2);
  // podłoga: płytki (jak wcześniej), preset zgodny z typem
  assert.equal(stl.type, 'tiles');
  assert.equal(stl.preset, 'tile-beige', 'podłoga: płytki beżowe (preset zgodny z typem)');
  assert.notEqual(stl.band.color.toLowerCase(), stl.wall.toLowerCase(), 'płytki odcinają się od ściany');
  // format w katalogu + i18n PL/EN + opcja w panelu Pomieszczenie
  const f = catalog.TILE_FORMATS.find((x) => x.id === '30x30');
  assert.ok(f && f.tileW === 300 && f.tileH === 300, 'format 30x30 w katalogu');
  assert.equal(f.labelKey, 'tile.format.30x30');
  assert.ok(i18n.tIn('tile.format.30x30', 'pl') !== 'tile.format.30x30' && i18n.tIn('tile.format.30x30', 'en') !== 'tile.format.30x30');
  const parity = i18n.checkI18nParity();
  assert.equal(parity.ok, true, 'parytet i18n: pl=' + parity.missingInPl.join(',') + ' en=' + parity.missingInEn.join(','));
  assert.ok(read('public/index.html').includes('value="30x30"'), 'opcja 30x30 w panelu Pomieszczenie');
  // szałwiowe demo nadal zielone i shaker — kolor zostaje jako opcja
  assert.equal(KUCHNIA_SZAWLOWA_MATERIAL, 'm-sage18');
  assert.ok(read('public/js/demo-kuchnia-szawlowa.js').includes("frontStyle: 'shaker'"), 'Kuchnia szałwiowa nadal shaker');
});




