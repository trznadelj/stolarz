import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { buildAssemblySteps } from '../../public/js/assembly-steps.js';
import { stepTipsHTML } from '../../public/js/assembly-ikea.js';
import { boxCabinet } from '../../public/js/cabinet-core.js';
import { computeBOM } from '../../public/js/bom.js';

function rowsWithBack(backGroove) {
  return [
    { nr: 'P1', name: 'Bok lewy', furniture: 'Szafka', kind: 'panel', w: 560, h: 640, t: 18, elType: 'panel', holes: [{ type: 'confirmat-face' }] },
    { nr: 'P2', name: 'Bok prawy', furniture: 'Szafka', kind: 'panel', w: 560, h: 640, t: 18, elType: 'panel', holes: [{ type: 'confirmat-face' }] },
    { nr: 'P3', name: 'Dno', furniture: 'Szafka', kind: 'panel', w: 600, h: 500, t: 18, elType: 'panel', holes: [{ type: 'confirmat-edge' }] },
    { nr: 'P4', name: 'Plecy MDF', furniture: 'Szafka', kind: 'panel', w: 564, h: 604, t: 3, elType: 'panel', holes: [], backGroove: !!backGroove },
    { nr: 'P5', name: 'Drzwi', furniture: 'Szafka', kind: 'panel', w: 596, h: 636, t: 18, elType: 'door', holes: [{ type: 'hinge-cup', x: 100, y: 100 }] }
  ];
}

test('S292: plecy MDF w rowku — krok korpusu ostrzega o luźnych łącznikach', () => {
  i18n.setLang('pl');
  const steps = buildAssemblySteps(rowsWithBack(true), {});
  const carcass = steps.find((s) => s.key === 'carcass');
  const back = steps.find((s) => s.key === 'back');
  assert.ok(carcass && back, 'kroki korpus/plecy istnieją');
  assert.ok(carcass.text.includes('rowki'), 'krok korpusu wspomina rowki: ' + carcass.text);
  assert.ok(/nie dokr/i.test(carcass.text), 'krok korpusu mówi o niedokręcaniu łączników');
  assert.ok(back.grooveBack, 'krok pleców ma flagę grooveBack');
  assert.ok(back.text.includes('wsuń') || back.text.includes('Wsuń'), 'krok pleców: wsuń w rowki: ' + back.text);
  assert.ok(/dopiero teraz dociągnij|dociągnij łączniki/i.test(back.text), 'krok pleców: dociągnij łączniki po wsunięciu');
  // kolejność: korpus jest przed plecami, a plecy po korpusie
  const ic = steps.findIndex((s) => s.key === 'carcass');
  const ib = steps.findIndex((s) => s.key === 'back');
  assert.ok(ic >= 0 && ib > ic, 'kolejność korpus → plecy');
});

test('S292: plecy montowane na zewnątrz (rear) — bez ostrzeżenia o rowkach', () => {
  i18n.setLang('pl');
  const steps = buildAssemblySteps(rowsWithBack(false), {});
  const back = steps.find((s) => s.key === 'back');
  const carcass = steps.find((s) => s.key === 'carcass');
  assert.ok(!back.grooveBack, 'brak flagi grooveBack');
  assert.ok(!carcass.text.includes('rowki'), 'krok korpusu bez wzmianki o rowkach');
  assert.ok(/przykręć|przybij/i.test(back.text), 'standardowy tekst pleców');
});

test('S292: wskazówka pleców w rowku (tip backGroove) PL/EN', () => {
  i18n.setLang('pl');
  const html = stepTipsHTML({ key: 'back', grooveBack: true, rows: [] });
  assert.ok(html.includes('data-tip="backGroove"'), 'tip backGroove');
  assert.ok(!html.includes('data-tip="back"'), 'zamiast zwykłego tipu back');
  const en = i18n.tIn('asm.s235.tip.backGroove', 'en');
  assert.ok(/groov/i.test(en), 'EN wspomina rowki');
  assert.ok(i18n.tIn('asm.s235.tip.backGroove', 'pl').includes('rowki'));
  const normal = stepTipsHTML({ key: 'back', rows: [] });
  assert.ok(normal.includes('data-tip="back"'), 'zwykłe plecy mają tip back');
});

test('S292: krok drzwi i tip wspominają frezowanie Ø35 oraz przykręcenie zawiasów', () => {
  const plF = i18n.tIn('asm.step.fronts.text', 'pl');
  const enF = i18n.tIn('asm.step.fronts.text', 'en');
  assert.ok(/Ø35/.test(plF) && /Fostnera|Forstnera/i.test(plF), 'PL: Ø35 + wiertło');
  assert.ok(/wyfrezuj|frezowanie|wywier/i.test(plF), 'PL: frezowanie otworów');
  assert.ok(/płytki zawiasów/i.test(plF) && /przykręć zawiasy/i.test(plF), 'PL: przykręcenie płytek i zawiasów');
  assert.ok(/Ø35/.test(enF) && /Forstner/i.test(enF) && /mill|drill/i.test(enF), 'EN: Ø35 + frezowanie');
  const plTip = i18n.tIn('asm.s235.tip.hinges', 'pl');
  assert.ok(/Ø35/.test(plTip) && /przykręć/i.test(plTip), 'tip hinges PL: Ø35 + przykręcenie');
  const html = stepTipsHTML({ key: 'fronts', rows: [{ holes: [{ type: 'hinge-cup' }] }] });
  assert.ok(html.includes('data-tip="hinges"'), 'krok drzwi ma tip hinges');
});

test('S292: element płyty pleców MDF w rowku ma flagę backGroove (boxCabinet + BOM)', () => {
  const els = boxCabinet(600, 720, 500, 18, 'm-dab', 'mdf', 'groove', null, 0, false);
  const backEl = els.find((e) => e.name === i18n.tIn('n.backMDF', 'pl') || e.name === 'Plecy MDF' || /MDF/i.test(e.name || ''));
  assert.ok(backEl && backEl.backGroove === true, 'element pleców w rowku ma backGroove');
  const elsRear = boxCabinet(600, 720, 500, 18, 'm-dab', 'mdf', 'rear', null, 0, false);
  const backRear = elsRear.find((e) => /MDF/i.test(e.name || '') || e.name === i18n.tIn('n.backMDF', 'pl'));
  assert.ok(backRear && !backRear.backGroove, 'plecy MDF montowane z tyłu bez flagi');
});
