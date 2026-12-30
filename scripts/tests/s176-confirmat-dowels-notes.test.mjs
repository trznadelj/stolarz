// S176: konfirmat wpuszczony (nie wystaje), otwory kołków 12,5 mm w płycie 18 mm (kołki cofnięte),
// średnik Ø35 zamiast wiertła Ø35, szablon do zawiasów, nota o ustawianiu sposobu montażu w parametrach szafki.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as drilling from '../../public/js/drilling.js';
import * as connectors from '../../public/js/connectors.js';
import * as i18n from '../../public/js/i18n.js';
import { jointCompareHTML, jointCompareSVG } from '../../public/js/assembly-joints.js';
import { toolsHTML, ruleIconSVG } from '../../public/js/assembly-ikea.js';
import { resetStore } from './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);

function cabinet(over) {
  resetStore(store);
  i18n.setLang('pl');
  templates.applyTemplate('szafka', Object.assign({ width: 600, height: 720, depth: 560, shelfCount: 0, doors: 0, drawers: 0, topOverlap: 'top' }, over || {}));
  return store.state.elements;
}

test('S176: konfirmat — łeb Ø9,5 Hex 4 wpuszczony równo z licem (nie wystaje), przekrój S164 i i18n PL/EN', () => {
  i18n.setLang('pl');
  const pl = jointCompareHTML({ mono: false });
  assert.ok(pl.includes('NA ZEWNĄTRZ — łeb Ø9,5 Hex 4 wpuszczony równo z licem (nie wystaje)'), 'PL: podpis łba Ø9,5 Hex 4 wpuszczonego równo z licem');
  assert.ok(pl.includes('łeb Ø9,5 Hex 4 wpuszczony równo z licem (nie wystaje) — zakryty naklejką lub zaślepką plastikową'), 'PL: opis łba');
  assert.ok(!/łeb Ø8 (zostaje )?widoczny/i.test(pl), 'PL: brak starego „łeb widoczny”');
  assert.ok(!/łeb Ø8 na zewnątrz/i.test(pl), 'PL: brak starego „łeb na zewnątrz”');
  // łeb w przekroju SVG nie wychodzi poza spód dna (dno: y 202..228)
  const headRect = pl.match(/<rect[^>]*class="jc-head"[^>]*\/>/);
  assert.ok(headRect, 'łeb w przekroju SVG');
  const hy = Number((headRect[0].match(/ y="([^"]+)"/) || [])[1]);
  const hh = Number((headRect[0].match(/ height="([^"]+)"/) || [])[1]);
  assert.ok(hy > 202 && hy + hh <= 228, 'łeb w płycie dna (nie wystaje poza lico): y=' + hy + ' h=' + hh);
  assert.equal((pl.match(/class="jc-head"/g) || []).length, 1, 'jeden łeb konfirmatu');

  i18n.setLang('en');
  const en = jointCompareHTML({ mono: false });
  assert.ok(en.includes('OUTSIDE — Ø9.5 Hex 4 head recessed flush with the face (does not protrude)'), 'EN: podpis łba Ø9.5 Hex 4 wpuszczonego');
  assert.ok(en.includes('the Ø9.5 Hex 4 head is recessed flush with the face (does not protrude)'), 'EN: opis łba');
  assert.ok(!/head (stays )?visible/i.test(en), 'EN: brak starego „head visible”');

  for (const lang of ['pl', 'en']) {
    const lbl = drilling.holeTypeLabel('confirmat-face', lang);
    assert.ok(lbl.includes('Ø8'), lang + ': etykieta łba Ø8');
    assert.ok(lang === 'pl' ? /wpuszczony|nie wystaje/i.test(lbl) : /recessed|does not protrude/i.test(lbl), lang + ': etykieta bez „na zewnątrz”');
  }
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});

test('S176: 3D konfirmat — łeb stożkowy Ø9,5 schowany pod licem płyty (nie odstaje)', async () => {
  const els = cabinet({ topOverlap: 'top' });
  const conf = els.find((e) => e.type === 'confirmat');
  assert.ok(conf, 'konfirmat w szafce');
  const sc = await import('../../public/js/scene.js');
  const g = sc.elementGroup(conf);
  g.updateMatrixWorld(true);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const head = meshes.find((m) => m.userData.isConfirmatHead);
  assert.ok(head, 'łeb konfirmatu w modelu 3D');
  const p = head.geometry.parameters;
  assert.equal(p.height !== undefined, true);
  assert.ok(Math.abs((p.radiusTop || 0) - 4.75) < 0.01, 'łeb Ø9,5 przy licu');
  assert.ok((p.radiusTop || 0) > (p.radiusBottom || 0), 'łeb stożkowy (szerszy przy licu, zwęża się w głąb)');
  const topZ = head.position.z + p.height / 2;
  assert.ok(topZ <= 19.5, 'łeb pod licem płyty (lico = z 20), nie wystaje: topZ=' + topZ);
  assert.ok(topZ > 18.5, 'łeb równo z licem (lekko zagłębiony, nie głęboko): topZ=' + topZ);
  assert.equal(head.material !== undefined, true);
});

test('S176: otwory na kołki Ø8×12,5 (nie 15) w płycie 18 mm — lico A i krawędź B, 3D kołek cofnięty', async () => {
  assert.equal(connectors.DOWEL_SPEC.holeDepth, 12.5, 'DOWEL_SPEC.holeDepth = 12,5');
  const spec = connectors.connectorSpec({ type: 'eccentric', variant: 'ecc-15-34' });
  assert.equal(spec.dowels.holeDepth, 12.5, 'spec.dowels.holeDepth = 12,5');
  assert.ok(18 - spec.dowels.holeDepth >= 5, 'zapas materiału w płycie 18 mm (>= 5 mm)');

  const els = cabinet({ topOverlap: 'top' });
  const top = els.find((e) => e.type === 'panel' && /^Wierzch$/i.test(e.name));
  const side = els.find((e) => e.type === 'panel' && /^Bok lewy$/i.test(e.name));
  assert.equal(top.thickness, 18, 'płyta 18 mm');
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const faceDowels = dm[top.id].whole.filter((h) => h.type === 'dowel' && h.side === 'face');
  const edgeDowels = dm[side.id].whole.filter((h) => h.type === 'dowel' && h.side === 'edge');
  assert.equal(faceDowels.length, 8, '8 otworów na kołki w licu wierzchu (A)');
  assert.equal(edgeDowels.length, 4, '4 otwory na kołki w krawędzi boku (B)');
  for (const h of faceDowels.concat(edgeDowels)) {
    assert.equal(h.dia, 8);
    assert.equal(h.depth, 12.5, 'gł. otworu kołka = 12,5 mm');
    assert.ok(h.depth < 18, 'otwór nie na wylot płyty 18 mm');
  }

  // 3D: kołek cofnięty w otworze (koniec 0,5 mm przed dnem otworu 12,5 mm), nie przebija płyty 18 mm
  const ecc = els.find((e) => e.type === 'eccentric');
  const sc = await import('../../public/js/scene.js');
  const g = sc.elementGroup(ecc);
  g.updateMatrixWorld(true);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const dowels = meshes.filter((m) => m.userData.isDowel);
  assert.equal(dowels.length, 2, '2 kołki w 3D');
  for (const d of dowels) {
    const half = (d.geometry.parameters.height || 0) / 2;
    assert.ok(half < 12.5, 'kołek nie wychodzi poza otwór 12,5 mm: half=' + half);
    assert.ok(half < 18 - 4, 'kołek nie przebija płyty 18 mm (zapas >= 4 mm): half=' + half);
    assert.ok((d.userData.dowelHoleDepth || 0) === 12.5, '3D: głębokość otworu kołka 12,5');
  }
});

test('S176: średnik Ø35 (nie wiertło Ø35) — narzędzia, tabela wierteł, i18n PL/EN', () => {
  i18n.setLang('pl');
  assert.equal(i18n.tIn('asm.s170.tool.bits', 'pl'), 'Wiertła kręte Ø5 · Ø8');
  assert.equal(i18n.tIn('asm.s170.tool.forstner15', 'pl'), 'Frez puszkowy (sernik) Ø15 — mimośród');
  assert.equal(i18n.tIn('asm.s170.tool.forstner35', 'pl'), 'Frez puszkowy (sernik) Ø35 — zawias');
  assert.equal(i18n.tIn('asm.s170.tool.bits', 'en'), 'Twist drill bits Ø5 · Ø8');
  assert.equal(i18n.tIn('asm.s170.tool.forstner35', 'en'), 'Forstner bit Ø35 — hinge');
  assert.equal(i18n.tIn('drill.bits.forstner35', 'pl'), 'Średnik Ø35');
  assert.equal(i18n.tIn('drill.bits.forstner35', 'en'), 'Forstner bit Ø35');
  assert.ok(/średniki/i.test(i18n.tIn('drill.bitsTitle', 'pl')), 'PL: tabela wierteł i średników');
  assert.ok(/Forstner/i.test(i18n.tIn('drill.bitsTitle', 'en')), 'EN: forstner bits');
  const plTools = toolsHTML();
  assert.ok(plTools.includes('Frez puszkowy (sernik) Ø35 — zawias'), 'strona narzędzi PL: Frez puszkowy Ø35');
  assert.ok(!/wiertł[^<]{0,20}Ø35/i.test(plTools), 'brak „wiertło Ø35” na stronie narzędzi');
  i18n.setLang('en');
  const enTools = toolsHTML();
  assert.ok(enTools.includes('Forstner bit Ø35 — hinge'), 'strona narzędzi EN: Forstner bit Ø35');
  i18n.setLang('pl');

  const standalone = fs.readFileSync(new URL('public/js/assembly-standalone.js', ROOT), 'utf8');
  assert.ok(standalone.includes("'hinge-cup': 'średnik Ø35 mm (zawias puszkowy)'"), 'narzędzia kroku: średnik Ø35');
  assert.ok(standalone.includes("t('drill.bits.forstner35')"), 'tabela wierteł pokazuje Średnik Ø35');
  const i18nSrc = fs.readFileSync(new URL('public/js/i18n.js', ROOT), 'utf8');
  assert.ok(!/wiertł[a-ząćęłńóśźż]*[^'"]{0,20}Ø35/i.test(i18nSrc), 'brak „wiertło Ø35” w i18n');
});

test('S176/S225b: szablony (wzorniki) — zawiasy, mimośrody, konfirmaty — ikony + nota (PL/EN)', () => {
  i18n.setLang('pl');
  const pl = toolsHTML();
  assert.ok(pl.includes('data-rule="hingetpl"'), 'kafelek szablonu do zawiasów');
  assert.ok(pl.includes('Zawiasy Ø35 — szablon (wzornik) do zawiasów'), 'PL: kafelek szablonu do zawiasów');
  assert.ok(pl.includes('Mimośrody Minifix — szablon Ø15 + kołek Ø8/Ø5'), 'PL: kafelek szablonu do mimośrodów');
  assert.ok(pl.includes('Konfirmaty — prowadnik/ogranicznik głębokości'), 'PL: kafelek prowadnika do konfirmatów');
  assert.ok(pl.includes('Szablony (wzorniki): zawiasy Ø35 — kupisz gotowy lub wydrukujesz 3D'), 'PL: nota o szablonach (zawiasy)');
  assert.ok(pl.includes('mimośrody Minifix — szablon Ø15 + kołek Ø8/Ø5 (np. Blum/Häfele)'), 'PL: nota o szablonie Minifix');
  assert.ok(pl.includes('konfirmaty — prowadnik kątowy lub ogranicznik głębokości (taśma/stop)'), 'PL: nota o prowadniku do konfirmatów');
  assert.ok(pl.includes('class="rule-icon rule-hingetpl') && pl.includes('class="rule-icon rule-eccentrictpl') && pl.includes('class="rule-icon rule-confirmatdepth'), 'PL: ikony szablonów (SVG)');
  const ico = ruleIconSVG('hingetpl');
  assert.ok(ico.includes('rule-hingetpl') && ico.includes('<circle') && ico.includes('<rect'), 'ikona szablonu: płyta + otwory');
  i18n.setLang('en');
  const en = toolsHTML();
  assert.ok(en.includes('data-rule="hingetpl"') && en.includes('Ø35 hinges — hinge jig (template)'), 'EN: kafelek szablonu do zawiasów');
  assert.ok(en.includes('Minifix eccentrics — Ø15 + Ø8/Ø5 pin jig') && en.includes('Confirmats — corner guide / depth stop'), 'EN: szablony mimośrodów i konfirmatów');
  assert.ok(/3D-print/i.test(en) && en.includes('Blum/Häfele'), 'EN: nota o szablonach (3D/Blum)');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});

test('S176: nota o ustawianiu sposobu montażu płyt w parametrach szafki (przekrój „Mimośród czy konfirmat?”)', () => {
  i18n.setLang('pl');
  const pl = jointCompareHTML({ mono: false });
  assert.ok(pl.includes('class="jc-note jc-params"'), 'akapit z notą w karcie przekroju');
  assert.ok(pl.includes('Sposób montażu (góra: mimośród/konfirmat, dół: mimośród/konfirmat) ustawisz w parametrach szafki w kreatorze/szablonie.'), 'PL: nota o parametrach szafki');
  i18n.setLang('en');
  const en = jointCompareHTML({ mono: false });
  assert.ok(en.includes('The mounting method (top: eccentric/confirmat, bottom: eccentric/confirmat) you set in the cabinet parameters in the wizard/template.'), 'EN: nota o parametrach szafki');
  i18n.setLang('pl');
});
