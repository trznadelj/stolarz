import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { CONFIRMAT_SPEC } from '../../public/js/connectors.js';
import { toolsHTML, drillNoteHTML, buildFittings, fittingsHTML, toolIconSVG } from '../../public/js/assembly-ikea.js';

const ROOT = new URL('../../', import.meta.url);

function assertGrayscale(svg, label) {
  for (const m of svg.matchAll(/#([0-9a-fA-F]{6})/g)) {
    const h = m[1].toLowerCase();
    assert.ok(h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6), label + ': kolor #' + h + ' nie jest szary');
  }
}

test('S219: i18n PL/EN — wiertło do konfirmatów (narzędzia + krok wiercenia), parytet', () => {
  const plTool = i18n.tIn('asm.s170.tool.confirmatBit', 'pl');
  const enTool = i18n.tIn('asm.s170.tool.confirmatBit', 'en');
  assert.ok(/wiertło do konfirmatów/i.test(plTool), 'PL: wiertło do konfirmatów');
  assert.ok(/confirmat drill bit/i.test(enTool), 'EN: confirmat drill bit');
  assert.ok(plTool.includes('Ø' + CONFIRMAT_SPEC.faceDia) && plTool.includes('Ø' + CONFIRMAT_SPEC.edgeDia), 'PL: Ø8/Ø5 w nazwie narzędzia');
  assert.ok(enTool.includes('Ø' + CONFIRMAT_SPEC.faceDia + '/' + 'Ø' + CONFIRMAT_SPEC.edgeDia), 'EN: Ø8/Ø5 w nazwie narzędzia');
  assert.ok(/Hex 4/.test(plTool) && /Hex 4/.test(enTool), 'klucz Hex 4');

  const plNote = i18n.tIn('asm.s170.tool.confirmatBitNote', 'pl');
  const enNote = i18n.tIn('asm.s170.tool.confirmatBitNote', 'en');
  assert.ok(/Bez wiertła do konfirmatów/i.test(plNote), 'PL: bez wiertła nie wykonasz otworów');
  assert.ok(/CNC/.test(plNote) && /Pomiń sekcję/i.test(plNote), 'PL: alternatywa CNC — pomiń sekcję');
  assert.ok(/Without a confirmat drill bit/i.test(enNote) && /CNC/.test(enNote), 'EN: nota o braku wiertła i CNC');

  const plDrill = i18n.tIn('asm.s170.drill.confirmatBit', 'pl');
  const enDrill = i18n.tIn('asm.s170.drill.confirmatBit', 'en');
  assert.ok(plDrill.includes('Potrzebne wiertło do konfirmatów'), 'PL: krok wiercenia — potrzebne wiertło do konfirmatów');
  assert.ok(/Confirmat drill bit required/i.test(enDrill), 'EN: krok wiercenia — confirmat drill bit required');
  for (const [lang, s] of [['pl', plDrill], ['en', enDrill]]) {
    assert.ok(s.includes('Ø' + CONFIRMAT_SPEC.faceDia), lang + ': otwór w licu Ø' + CONFIRMAT_SPEC.faceDia);
    assert.ok(s.includes('Ø' + CONFIRMAT_SPEC.edgeDia + '×' + CONFIRMAT_SPEC.edgeDepth), lang + ': otwór w krawędzi Ø' + CONFIRMAT_SPEC.edgeDia + '×' + CONFIRMAT_SPEC.edgeDepth);
    assert.ok(s.includes('Ø' + String(CONFIRMAT_SPEC.headDia).replace('.', lang === 'pl' ? ',' : '.')), lang + ': łeb Ø' + CONFIRMAT_SPEC.headDia);
    assert.ok(s.includes('Hex ' + CONFIRMAT_SPEC.hexAF), lang + ': Hex ' + CONFIRMAT_SPEC.hexAF);
    assert.ok(!/Ø6\b/.test(s), lang + ': brak nieaktualnego Ø6');
  }

  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});

test('S219: sekcja Narzędzia — pozycja „wiertło do konfirmatów” + nota (PL/EN)', () => {
  i18n.setLang('pl');
  const pl = toolsHTML();
  assert.ok(pl.includes('data-tool="confirmatbit"'), 'PL: kafelek wiertła do konfirmatów');
  assert.ok(/wiertło do konfirmatów/i.test(pl), 'PL: fraza wiertło do konfirmatów');
  assert.ok(pl.includes('Ø8/Ø5') && pl.includes('Hex 4'), 'PL: średnice i klucz');
  assert.ok(/Bez wiertła do konfirmatów/i.test(pl), 'PL: nota o konieczności wiertła');
  assert.ok(pl.includes('class="pr-tool-note"'), 'PL: nota w sekcji narzędzi');
  assert.ok(pl.includes('class="tool-icon tool-confirmatbit"'), 'PL: ikona wiertła stopniowego');
  assert.ok(pl.includes('Frez puszkowy (sernik) Ø35 — zawias') && pl.includes('szablon (wzornik) do zawiasów'), 'PL: pozostałe narzędzia/zasady nadal obecne');
  assertGrayscale(pl, 'tools PL');

  i18n.setLang('en');
  const en = toolsHTML();
  assert.ok(en.includes('data-tool="confirmatbit"') && /confirmat drill bit/i.test(en), 'EN: confirmat drill bit');
  assert.ok(en.includes('class="pr-tool-note"') && /Without a confirmat drill bit/i.test(en), 'EN: nota');
  assert.ok(en.includes('Ø8/Ø5') && en.includes('Hex 4'), 'EN: średnice i klucz');
  assertGrayscale(en, 'tools EN');
  i18n.setLang('pl');

  const ico = toolIconSVG('confirmatbit');
  assert.ok(ico.includes('tool-confirmatbit') && ico.includes('Ø8') && ico.includes('Ø5'), 'ikona: stopniowe Ø8/Ø5');
  assertGrayscale(ico, 'ikona confirmatbit');
});

test('S219: krok wiercenia — nota „Potrzebne wiertło do konfirmatów: …” (PL/EN)', () => {
  i18n.setLang('pl');
  const pl = drillNoteHTML();
  assert.ok(pl.includes('class="pr-cnc-row pr-cnc-confirmat"'), 'PL: wiersz noty w sekcji wiercenia');
  assert.ok(pl.includes('Potrzebne wiertło do konfirmatów:'), 'PL: nagłówek noty');
  assert.ok(pl.includes('Ø8/Ø5') && pl.includes('Ø5×34') && pl.includes('Hex 4'), 'PL: średnice');
  assert.ok(pl.includes('Pomiń tę sekcję'), 'PL: nadal jest nota CNC');
  i18n.setLang('en');
  const en = drillNoteHTML();
  assert.ok(en.includes('class="pr-cnc-row pr-cnc-confirmat"'), 'EN: wiersz noty');
  assert.ok(en.includes('Confirmat drill bit required:'), 'EN: nagłówek noty');
  assert.ok(en.includes('Ø8/Ø5') && en.includes('Ø5×34') && en.includes('Hex 4'), 'EN: średnice');
  i18n.setLang('pl');
});

test('S219: wykaz okuć — konfirmat z podpisem o wiertle (PL/EN)', () => {
  const data = { rows: [], hardware: { confirmat: 12 } };
  i18n.setLang('pl');
  const pl = buildFittings(data);
  const c = pl.find((x) => x.key === 'confirmat');
  assert.ok(c && /wiertła do konfirmatów/i.test(c.note || ''), 'PL: nota przy konfirmacie');
  const plHtml = fittingsHTML(data);
  assert.ok(plHtml.includes('class="fit-note"') && /wiertła do konfirmatów/i.test(plHtml), 'PL: nota widoczna na karcie okucia');
  assert.ok(plHtml.includes('class="fit-sku">confirmat-7x50</div>'), 'SKU konfirmatu bez zmian');
  i18n.setLang('en');
  const en = buildFittings(data);
  assert.ok(/confirmat drill bit/i.test((en.find((x) => x.key === 'confirmat') || {}).note || ''), 'EN: nota przy konfirmacie');
  i18n.setLang('pl');
});

test('S219: generator instrukcji (PDF/HTML + paczka ZIP) używa noty o wiertle', () => {
  const standalone = fs.readFileSync(new URL('public/js/assembly-standalone.js', ROOT), 'utf8');
  assert.ok(standalone.includes('drillNoteHTML()'), 'instrukcja PDF/HTML: nota w sekcji wiercenia');
  const pkg = fs.readFileSync(new URL('public/js/production-package.js', ROOT), 'utf8');
  assert.ok(pkg.includes('asm.s170.drill.confirmatBit'), 'paczka ZIP: nota o wiertle do konfirmatów w instrukcji');
  const html = fs.readFileSync(new URL('public/assembly.html', ROOT), 'utf8');
  for (const sel of ['.pr-tool-note', '.pr-cnc-confirmat', '.fit-note']) assert.ok(html.includes(sel), 'style: ' + sel);
});
