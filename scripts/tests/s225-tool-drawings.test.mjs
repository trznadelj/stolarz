import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { toolsHTML, toolIconSVG, ruleIconSVG } from '../../public/js/assembly-ikea.js';

function assertGrayscale(svg, label) {
  for (const m of svg.matchAll(/#([0-9a-fA-F]{6})/g)) {
    const h = m[1].toLowerCase();
    assert.ok(h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6), label + ': kolor #' + h + ' nie jest szary');
  }
}

test('S225: wiertła kręte — ukośne rowki spiralne, stożek 118°, Ø5 i Ø8', () => {
  const ico = toolIconSVG('bits');
  assert.ok(ico.includes('class="tool-icon tool-bits"'), 'ikona tool-bits');
  assert.ok(ico.includes('viewBox="0 0 100 80"'), 'viewBox 100×80');
  assert.ok(ico.includes('Ø5') && ico.includes('Ø8'), 'średnice Ø5 i Ø8 na rysunku');
  assert.ok(!/Ø15|Ø35/.test(ico), 'wiertła kręte bez frezów puszkowych');
  // rowki spiralne: ukośne pasy na obu wiertłach (Ø8 i Ø5)
  const flutes = ico.match(/<path d="M\d+ (19|52) H\d+ L\d+ (39|66) H\d+ Z"/g) || [];
  assert.ok(flutes.length >= 6, 'rowki spiralne na obu wiertłach: ' + flutes.length);
  // stożek wiertła (118°) — trójkątne ostrze
  assert.ok((ico.match(/L\d+ (29|59) L/g) || []).length >= 2, 'stożki obu wierteł');
  assert.ok(!ico.includes('NaN'), 'brak NaN');
  assertGrayscale(ico, 'bits');
});

test('S225b: frezy puszkowe (Forstner/sernik) Ø15 i Ø35 — głowica walcowa z 2 nożami, łukowe wcięcia, ząb centrujący, gładki wałek', () => {
  const i15 = toolIconSVG('forstner15');
  const i35 = toolIconSVG('forstner35');
  assert.ok(i15.includes('class="tool-icon tool-forstner15"') && i15.includes('Ø15'), 'ikona Ø15');
  assert.ok(i35.includes('class="tool-icon tool-forstner35"') && i35.includes('Ø35'), 'ikona Ø35');
  // skala: głowica Ø35 wyraźnie szersza od Ø15 (22..78 vs 33..67)
  assert.ok(i35.includes('M22 48 H78') && i15.includes('M33 48 H67'), 'głowice różnej szerokości (Ø35 vs Ø15)');
  assert.ok(i35.includes('<rect x="42" y="20" width="16"') && i15.includes('<rect x="44" y="22" width="12"'), 'gładki wałek różnej grubości');
  assert.ok(i35.includes('<rect x="45" y="4" width="10"') && i15.includes('<rect x="46" y="4" width="8"'), 'chwyt cylindryczny');
  for (const [ico, name] of [[i15, 'Ø15'], [i35, 'Ø35']]) {
    // dwa noże/skrzydła: wypełnienia #dcdcdc po lewej i prawej stronie głowicy
    const wings = ico.match(/<path d="M(?:33 48 H41|67 48 H59|22 48 H34|78 48 H66)[^"]*" fill="#dcdcdc"/g) || [];
    assert.ok(wings.length === 2, name + ': dwa noże (skrzydła): ' + wings.length);
    // łukowe wcięcia między nożami (krzywe C w krawędzi tnącej)
    assert.ok((ico.match(/C\d+ 6\d \d+ 6\d 50 6[12]/g) || []).length >= 2, name + ': łukowe wcięcia');
    // ząb centrujący — ostry trójkąt w środku
    assert.ok(/M4[78] (58|59) L50 7[56] L5[23] (58|59) Z/.test(ico), name + ': ząb centrujący');
    // NIE korona z zębami (brak piłokształtnej krawędzi otworownicy)
    assert.ok(!/V48 L\d+ 54 L\d+ 48/.test(ico), name + ': brak zębów korony');
    assert.ok(!ico.includes('NaN'), name + ': brak NaN');
    assertGrayscale(ico, name);
  }
});

test('S225: wiertło stopniowe do konfirmatów Ø8/Ø5 + klucz Hex 4', () => {
  const ico = toolIconSVG('confirmatbit');
  assert.ok(ico.includes('class="tool-icon tool-confirmatbit"'), 'ikona tool-confirmatbit');
  assert.ok(ico.includes('Ø8') && ico.includes('Ø5') && ico.includes('Hex 4'), 'podpisy Ø8/Ø5/Hex 4');
  // stopień Ø8 (szerszy korpus) i czop Ø5 (węższy) — różne szerokości
  assert.ok(ico.includes('<rect x="41" y="24" width="26"'), 'stopień Ø8');
  assert.ok(ico.includes('<rect x="49" y="47" width="10"'), 'czop Ø5');
  // klucz imbusowy L
  assert.ok(ico.includes('M12 28 H19 V64 H36 V71 H12 Z'), 'klucz Hex 4 (L)');
  // ukośne rowki w obu stopniach
  assert.ok((ico.match(/<path d="M\d+ (24|47) H\d+ L\d+ (41|71) H\d+ Z"/g) || []).length >= 4, 'rowki stopni');
  assert.ok(!ico.includes('NaN'), 'brak NaN');
  assertGrayscale(ico, 'confirmatbit');
});

test('S225: lista narzędzi — frezy puszkowe Ø15/Ø35, wiertła kręte Ø5/Ø8, konfirmat Ø8/Ø5 + Hex 4 (PL/EN)', () => {
  i18n.setLang('pl');
  const pl = toolsHTML();
  for (const id of ['bits', 'forstner15', 'forstner35', 'confirmatbit']) {
    assert.ok(pl.includes('data-tool="' + id + '"'), 'kafelek ' + id);
    assert.ok(pl.includes('class="tool-icon tool-' + id + '"'), 'ikona ' + id);
  }
  assert.ok(pl.includes('Wiertła kręte Ø5 · Ø8'), 'PL: wiertła kręte');
  assert.ok(pl.includes('Frez puszkowy (sernik) Ø15 — mimośród'), 'PL: frez Ø15');
  assert.ok(pl.includes('Frez puszkowy (sernik) Ø35 — zawias'), 'PL: frez Ø35');
  assert.ok(/wiertło do konfirmatów Ø8\/Ø5 \(stopniowe\)/i.test(pl) && pl.includes('Hex 4'), 'PL: konfirmat');
  assert.ok(!pl.includes('Śednik'), 'PL: bez literówki Śednik');
  assert.ok(pl.includes('Frez puszkowy (średnik, potocznie „sernik”): Ø15 — kieszeń mimośrodu') && pl.includes('Ø35 — miska zawiasu'), 'PL: nota o frezach puszkowych');
  assert.equal((pl.match(/class="tool-item"/g) || []).length, 11, 'PL: 11 narzędzi (S270: kątownik)');
  assertGrayscale(pl, 'tools PL');

  i18n.setLang('en');
  const en = toolsHTML();
  assert.ok(en.includes('Twist drill bits Ø5 · Ø8'), 'EN: twist drill bits');
  assert.ok(en.includes('Forstner bit Ø15 — eccentric cam'), 'EN: forstner Ø15');
  assert.ok(en.includes('Forstner bit Ø35 — hinge'), 'EN: forstner Ø35');
  assert.ok(/confirmat drill bit Ø8\/Ø5/i.test(en) && en.includes('Hex 4'), 'EN: confirmat');
  assert.ok(en.includes('Forstner bit (also called a hole saw') && en.includes('Ø35 — hinge cup'), 'EN: nota o frezach puszkowych');
  assertGrayscale(en, 'tools EN');

  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  for (const k of ['asm.s170.tool.bits', 'asm.s170.tool.forstner15', 'asm.s170.tool.forstner35', 'asm.s170.tool.forstnerNote', 'asm.s170.tool.jigNote']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), k + ' PL/EN');
  }
});

test('S225b: szablony (wzorniki) — zawiasy Ø35, mimośrody Minifix, prowadnik do konfirmatów — kafelki, ikony 2D, notka (PL/EN)', () => {
  const iE = ruleIconSVG('eccentrictpl');
  const iC = ruleIconSVG('confirmatdepth');
  const iH = ruleIconSVG('hingetpl');
  assert.ok(iE.includes('rule-eccentrictpl') && iE.includes('r="14"') && iE.includes('r="5"') && iE.includes('r="3.5"'), 'ikona szablonu Minifix: płytka z otworami Ø15 + Ø8 + Ø5');
  assert.ok(iE.includes('<rect') && (iE.match(/<circle/g) || []).length >= 4, 'ikona szablonu Minifix: płytka + otwory');
  assert.ok(iC.includes('rule-confirmatdepth') && iC.includes('fill="#000000"') && iC.includes('M47 52 L50 58 L53 52 Z'), 'ikona prowadnika: płyta + prowadnik + wiertło z ogranicznikiem głębokości');
  assert.ok(iH.includes('rule-hingetpl') && (iH.match(/r="13"/g) || []).length === 2, 'ikona szablonu zawiasów: dwa otwory Ø35');
  for (const [ico, name] of [[iE, 'eccentrictpl'], [iC, 'confirmatdepth'], [iH, 'hingetpl']]) {
    assert.ok(!ico.includes('NaN'), name + ': brak NaN');
    assertGrayscale(ico, name);
  }

  i18n.setLang('pl');
  const pl = toolsHTML();
  for (const id of ['hingetpl', 'eccentrictpl', 'confirmatdepth']) {
    assert.ok(pl.includes('data-rule="' + id + '"'), 'kafelek ' + id);
    assert.ok(pl.includes('class="rule-icon rule-' + id), 'ikona ' + id);
  }
  assert.ok(pl.includes('Zawiasy Ø35 — szablon (wzornik) do zawiasów'), 'PL: szablon zawiasów');
  assert.ok(pl.includes('Mimośrody Minifix — szablon Ø15 + kołek Ø8/Ø5'), 'PL: szablon mimośrodów');
  assert.ok(pl.includes('Konfirmaty — prowadnik/ogranicznik głębokości'), 'PL: prowadnik do konfirmatów');
  assert.ok(pl.includes('Szablony (wzorniki): zawiasy Ø35') && pl.includes('Blum/Häfele') && pl.includes('ogranicznik głębokości (taśma/stop)'), 'PL: notka o szablonach');
  assert.ok(pl.includes('class="pr-tool-note"') && pl.includes('Ø8 w licu, Ø5×34 w krawędzi'), 'PL: notka o szablonach w sekcji narzędzi');
  assertGrayscale(pl, 'tools PL szablony');

  i18n.setLang('en');
  const en = toolsHTML();
  assert.ok(en.includes('Ø35 hinges — hinge jig (template)'), 'EN: hinge jig');
  assert.ok(en.includes('Minifix eccentrics — Ø15 + Ø8/Ø5 pin jig'), 'EN: eccentric jig');
  assert.ok(en.includes('Confirmats — corner guide / depth stop'), 'EN: confirmat guide');
  assert.ok(en.includes('Jigs (templates): Ø35 hinges') && /3D-print/i.test(en) && en.includes('Blum/Häfele'), 'EN: notka o szablonach');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n');
});
