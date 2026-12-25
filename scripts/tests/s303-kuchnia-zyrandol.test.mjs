// S303: uwaga 20261225-175800-10cf „w kuchni zmień żyrandol na z IKEA” —
// demo Kuchnia ma mieć sufitowy żyrandol w stylu IKEA (papierowa kula: REGOLIT / MASKROS / PS 2014)
// zamiast płaskiej lampy sufitowej 'lampa-sufitowa'. Nowy model proceduralny 'ceiling-globe'
// (dekoracja 'zyrandol-papierowy') jest lampą sufitową: klik = światło, przełącznik przy drzwiach
// gasi/zapala aussi żyrandol (isLampElement / isCeilingLampElement).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as decorations from '../../public/js/decorations.js';
import * as i18n from '../../public/js/i18n.js';
import * as aiDesigner from '../../public/js/ai-designer.js';
import { ROOM_FURNISH, SAMPLE_STYLE } from '../../public/js/rooms-data.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('S303: demo Kuchnia - żyrandol w stylu IKEA zamiast lampy sufitowej', () => {
  const furn = ROOM_FURNISH['Kuchnia'];
  assert.ok(Array.isArray(furn) && furn.length > 10, 'Kuchnia: lista umeblowania');
  const lamps = furn.filter((f) => f && f.dec && (f.dec === 'lampa-sufitowa' || f.dec === 'zyrandol-papierowy' || f.dec === 'zyrandol'));
  assert.equal(lamps.length, 1, 'Kuchnia: dokładnie jedna lampa sufitowa: ' + JSON.stringify(lamps));
  assert.equal(lamps[0].dec, 'zyrandol-papierowy', 'Kuchnia: żyrandol papierowy (styl IKEA)');
  assert.ok(!furn.some((f) => f && f.dec === 'lampa-sufitowa'), 'Kuchnia: brak starej lampy sufitowej');
  // pozycja na środku sufitu, montaż wiszący (dec.hanging → y = wysokość sufitu)
  assert.equal(lamps[0].x, 0, 'x = 0 (środek pokoju)');
  assert.equal(lamps[0].z, 0, 'z = 0 (środek pokoju)');
  const dec = decorations.decorationById('zyrandol-papierowy');
  assert.ok(dec && dec.hanging === true, 'dekoracja wisząca (montaż do sufitu)');
  assert.equal(dec.proc, 'ceiling-globe', 'proceduralny żyrandol papierowy');
  assert.ok(dec.width >= 400 && dec.height >= 500, 'sensowne proporcje klosza');
  // szaflowa kuchnia (osobne demo) zostaje bez zmian - nie ruszamy innych presetów
  assert.ok(SAMPLE_STYLE['Kuchnia'] && SAMPLE_STYLE['Kuchnia'].ceilingLight === undefined, 'Kuchnia: bez taśm LED sufitu (tylko żyrandol)');
});

test('S303: model ceiling-globe w katalogu dekoracji, lampach i i18n (PL/EN)', () => {
  assert.ok(decorations.LAMP_PROCS.includes('ceiling-globe'), 'ceiling-globe w LAMP_PROCS');
  assert.ok(decorations.CEILING_LAMP_PROCS.includes('ceiling-globe'), 'ceiling-globe w CEILING_LAMP_PROCS');
  const el = { type: 'appliance', appliance: 'ceiling-globe' };
  assert.equal(decorations.isLampElement(el), true, 'klik = włącz/wyłącz światło');
  assert.equal(decorations.isCeilingLampElement(el), true, 'liczba jako lampa sufitowa (przełącznik, ceilingLight)');
  // nazwa bez marki w labelKey; marka tylko jako alias wyszukiwania/ai-designer
  const dec = decorations.decorationById('zyrandol-papierowy');
  const pl = i18n.tIn(dec.labelKey, 'pl'), en = i18n.tIn(dec.labelKey, 'en');
  assert.ok(pl !== dec.labelKey && en !== dec.labelKey, 'i18n PL/EN dla ' + dec.labelKey);
  assert.ok(!/ikea/i.test(pl) && !/ikea/i.test(en), 'bez nazw marek w nazwie wyświetlanej: ' + pl + ' / ' + en);
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n');
  // wyszukiwanie w panelu dekoracji: fraza "ikea" znajduje żyrandol papierowy (alias stylu)
  const hits = decorations.filterDecorations('ikea');
  assert.ok(hits.some((d) => d.id === 'zyrandol-papierowy'), 'szukanie "ikea" trafia w żyrandol papierowy');
  // ai-designer: katalog + aliasy
  const e = aiDesigner.catalogEntry('zyrandol-papierowy');
  assert.ok(e && e.dec === 'zyrandol-papierowy' && e.mount === 'ceiling', 'ai-designer: żyrandol papierowy do sufitu');
  assert.ok(aiDesigner.catalogEntry('zyrandol-ikea') === e || (aiDesigner.catalogEntry('zyrandol-ikea') || {}).dec === 'zyrandol-papierowy', 'alias zyrandol-ikea');
  assert.ok(read('public/js/appliances.js').includes("el.appliance === 'ceiling-globe'"), 'geometria proceduralna w appliances.js');
  assert.ok(read('public/js/scene.js').includes("'ceiling-globe':"), 'punkt świetlny w LAMP_PROC_DY (scene.js)');
});
