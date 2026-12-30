import { readAppSrc } from './app-src.mjs';
// S416: naprawa BOM + instrukcji składania (audyt krytyk-bom-instrukcje.md):
// 100% pokrycie BOM↔kroki dla 50 szablonów, tkaniny poza listą cięcia, okucia i kroki łóżek/łóżeczka/stolika,
// szuflady rozbite na części, witryna (zawiasy zaciskowe do szkła), zaokrąglanie wymiarów w BOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';
import { buildAssemblySteps } from '../../public/js/assembly-steps.js';
import { buildFittings, renderIkeaStepSVG, stepTipsHTML } from '../../public/js/assembly-ikea.js';
import { buildDiagramParts } from '../../public/js/assembly-diagram.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

const KINDS = [];
templates.TEMPLATES.forEach((t) => { if (Array.isArray(t.kinds)) KINDS.push.apply(KINDS, t.kinds); else if (typeof t.kind === 'string') KINDS.push(t.kind); });

function buildOne(kind) {
  resetStore(store);
  i18n.setLang('pl');
  store.setSelectedSegment(null);
  const res = templates.applyTemplate(kind, {}, { atX: 0, atZ: 0, noHook: true });
  assert.ok(res, kind + ': szablon buduje się');
  const b = bom.computeBOM();
  const steps = buildAssemblySteps(b.rows, { hardware: b.hardware });
  return { b, steps, rows: b.rows };
}

test('S416: 100% pokrycie BOM↔kroki dla wszystkich 50 szablonów (każda płyta w kroku, każdy krok wskazuje istniejące elementy)', () => {
  assert.equal(KINDS.length, 53, 'wszystkie 53 szablony w testcie (jest ' + KINDS.length + ')'); // S629: + szafka-wiszaca-szklana; S658: + stol-stelaz
  const problems = [];
  for (const kind of KINDS) {
    const { steps, rows } = buildOne(kind);
    const byNr = new Map(rows.map((r) => [r.nr, r]));
    const used = new Set();
    steps.forEach((s) => s.rows.forEach((r) => used.add(r.nr)));
    const missing = rows.filter((r) => !used.has(r.nr)).map((r) => r.nr + ' ' + r.name);
    if (missing.length) problems.push(kind + ': poza krokami: ' + missing.join(', '));
    // krok 'other' = siatka bezpieczeństwa nie może się włączać (każdy szablon ma konkretne kroki)
    const other = steps.filter((s) => s.key === 'other');
    if (other.length) problems.push(kind + ': krok other: ' + other[0].rows.map((r) => r.name).join(', '));
    // każdy krok odnosi się do istniejących wierszy BOM (nr, nazwa, elId) i ma sensowny tytuł/opis
    steps.forEach((s) => {
      if (!s.title || !s.text) problems.push(kind + '/' + s.key + ': brak tytułu/opisu');
      s.rows.forEach((r) => {
        const ref = byNr.get(r.nr);
        if (!ref) problems.push(kind + '/' + s.key + ': wiersz ' + r.nr + ' nie istnieje w BOM');
        else if (ref.elId && r.elId && ref.elId !== r.elId) problems.push(kind + '/' + s.key + ': elId ' + r.nr + ' niezgodny');
      });
      if (s.hl.length !== s.rows.length) problems.push(kind + '/' + s.key + ': hl ≠ rows (' + s.hl.length + ' vs ' + s.rows.length + ')');
      s.elIds.forEach((id) => { if (!rows.some((r) => r.elId === id)) problems.push(kind + '/' + s.key + ': elId ' + id + ' spoza BOM'); });
      if (s.group && s.group !== '-' && s.hl.length === 0 && !(Number(s.count) > 0)) problems.push(kind + '/' + s.key + ': pusty krok');
      if (s.rows.length && s.partNames.length === 0) problems.push(kind + '/' + s.key + ': brak nazw części');
    });
  }
  assert.deepEqual(problems, [], 'problemy pokrycia:\n' + problems.join('\n'));
});

test('S416: tkaniny (materac, kołdra, koc, poduszki, poduszka siedziska) poza BOM/lista cięcia', () => {
  const fabricIds = new Set(store.DEFAULT_MATERIALS.filter((m) => m.category === 'fabric').map((m) => m.id));
  assert.ok(fabricIds.size >= 5, 'materiały tkaninowe w katalogu');
  for (const kind of ['lozko', 'lozko-pojemnik', 'lozeczko', 'szafka-przedpokoj']) {
    resetStore(store); i18n.setLang('pl');
    templates.applyTemplate(kind, {}, { atX: 0, atZ: 0, noHook: true });
    const els = store.state.elements || [];
    const softEls = els.filter((e) => e.softPanel);
    assert.ok(softEls.length >= 1, kind + ': elementy miękkie oznaczone softPanel (' + softEls.length + ')');
    assert.ok(softEls.some((e) => fabricIds.has(e.materialId)), kind + ': wśród softPanel są tkaniny');
    const b = bom.computeBOM();
    const fabricRows = b.rows.filter((r) => fabricIds.has(r.matId) || /Tkanina|Len naturalny|Koc oliwkowy/i.test(r.mat || ''));
    assert.deepEqual(fabricRows.map((r) => r.name), [], kind + ': tkaniny nie są wierszami BOM (bez „Płyta (Tkanina)”)');
    // w BOM nie ma żadnej pozycji „Płyta" z materiałem tkaninowym
    assert.ok(!b.rows.some((r) => /Tkanina/i.test(r.mat || '')), kind + ': brak „Płyta (Tkanina)” w BOM');
    if (kind === 'lozko' || kind === 'lozko-pojemnik') assert.equal(b.rows.filter((r) => /Materac|Kołdra|Koc|Poduszka/i.test(r.name)).length, 0, kind + ': materac/kołdra/koc/poduszki poza BOM');
    if (kind === 'lozeczko') assert.equal(b.rows.filter((r) => /Materac/i.test(r.name)).length, 0, 'łóżeczko: materac poza BOM');
    if (kind === 'szafka-przedpokoj') assert.equal(b.rows.filter((r) => /Poduszka/i.test(r.name)).length, 0, 'przedpokój: poduszka siedziska poza BOM');
  }
});

test('S416: łóżko / łóżko-pojemnik / łóżeczko — pełne kroki (zagłówek, podnóżek, lamy, siłowniki) i okucia', () => {
  // Łóżko: zagłówek/podnóżek/boki/dno w korpusie, 11 lam w kroku „Listwy i lamy”, 4 nogi, 2 siłowniki (krok lift), 8 konfirmatów
  const l = buildOne('lozko');
  const lk = l.steps.map((s) => s.key);
  assert.ok(lk.includes('carcass') && lk.includes('slats') && lk.includes('legs') && lk.includes('lift'), 'łóżko: kroki korpus/listwy/nogi/siłowniki: ' + lk.join(','));
  const lc = l.steps.find((s) => s.key === 'carcass');
  assert.ok(lc.rows.some((r) => /Zagłówek/.test(r.name)), 'zagłówek w kroku korpusu');
  assert.ok(lc.rows.some((r) => /Podnóżek/.test(r.name)), 'podnóżek w kroku korpusu');
  assert.equal(l.steps.find((s) => s.key === 'slats').rows.length, 11, '11 lam w kroku listew');
  const lift = l.steps.find((s) => s.key === 'lift');
  assert.equal(lift.count, 2, 'krok siłowników: 2 szt.');
  assert.equal(lift.hl.length, 0, 'siłowniki sprzętowe bez wierszy płyt');
  assert.ok(l.b.hardware.gasLift === 2 && l.b.hardware.confirmat >= 8, 'łóżko: okucia gazLift 2 + konfirmaty ≥ 8 (' + JSON.stringify({ g: l.b.hardware.gasLift, c: l.b.hardware.confirmat }) + ')');
  assert.equal(l.rows.filter((r) => r.part === 'panel').length, l.rows.length, 'łóżko: wszystkie wiersze to płyty (tkaniny poza BOM)');
  // Łóżko z pojemnikiem: 26 wierszy pokrytych, siłowniki + szuflady w częściach
  const p = buildOne('lozko-pojemnik');
  assert.equal(p.rows.length, 26, 'łóżko-pojemnik: 26 wierszy BOM');
  assert.ok(p.steps.some((s) => s.key === 'lift'), 'łóżko-pojemnik: krok siłowników');
  assert.ok(p.b.hardware.confirmat >= 8, 'łóżko-pojemnik: konfirmaty');
  assert.equal(p.rows.filter((r) => r.elType === 'drawer' && r.part === 'whole').length, 0, 'łóżko-pojemnik: szuflady w częściach');
  // Łóżeczko: słupki+dno+barierki w korpusie, szczeble w listwach, 8 konfirmatów, 0 wierszy poza krokami
  const c = buildOne('lozeczko');
  const ck = c.steps.map((s) => s.key);
  assert.ok(ck.includes('carcass') && ck.includes('slats'), 'łóżeczko: kroki korpus + listwy: ' + ck.join(','));
  assert.ok(c.steps.find((s) => s.key === 'carcass').rows.some((r) => /Słupek/.test(r.name)), 'łóżeczko: słupki w korpusie');
  assert.ok(c.steps.find((s) => s.key === 'carcass').rows.some((r) => /Barierka/.test(r.name)), 'łóżeczko: barierki w korpusie');
  assert.ok(c.steps.find((s) => s.key === 'slats').rows.every((r) => /Szczebel/.test(r.name)), 'łóżeczko: szczeble w kroku listew');
  assert.equal(c.steps.find((s) => s.key === 'slats').rows.length, 22, 'łóżeczko: 22 szczeble');
  assert.ok(c.b.hardware.confirmat >= 8, 'łóżeczko: okucia (konfirmaty ≥ 8, jest ' + c.b.hardware.confirmat + ')');
  assert.equal(c.rows.length, 35, 'łóżeczko: 35 wierszy (materac poza BOM)');
});

test('S416: półka wisząca — krok montażu wsporników (przed półką) z poprawnym opisem', () => {
  const r = buildOne('polka-wiszaca');
  const keys = r.steps.map((s) => s.key);
  const ib = keys.indexOf('brackets'), is = keys.indexOf('shelves');
  assert.ok(ib >= 0 && is > ib, 'krok wsporników istnieje i jest przed półką: ' + keys.join(','));
  const br = r.steps.find((s) => s.key === 'brackets');
  assert.equal(br.rows.length, 2, '2 wsporniki w kroku');
  assert.ok(br.rows.every((x) => /Wspornik/.test(x.name)), 'krok dotyczy wsporników');
  assert.match(br.text, /wsporniki|ściany/i, 'opis montażu wsporników: ' + br.text);
  assert.ok(!/n\.bracket|n\.side/.test(br.text + br.title), 'brak surowych kluczy i18n w opisie');
  assert.equal(r.rows.filter((x) => /Wspornik/.test(x.name)).length, 2, 'wsporniki są w BOM');
  const sh = r.steps.find((s) => s.key === 'shelves');
  assert.match(sh.text, /bolce|półk/i, 'krok półki ma opis półki');
});

test('S416: stół / krzesło / biurko narożne — realne okucia i pełne kroki; brak „n.side”', () => {
  // S599: stół i krzesło to dekoracje ruchome — bez płyt, okuć, BOM i instrukcji składania
  const st = buildOne('stol');
  assert.equal(st.rows.length, 0, 'stół: bez wierszy BOM (dekoracja)');
  assert.equal(st.b.hardware.confirmat || 0, 0, 'stół: bez konfirmatów');
  assert.ok(!st.steps.some((s) => s.key === 'legs' || s.key === 'carcass'), 'stół: bez kroków blat/nogi');
  const kr = buildOne('krzeslo');
  assert.equal(kr.rows.length, 0, 'krzesło: bez wierszy BOM (dekoracja)');
  assert.equal(kr.b.hardware.confirmat || 0, 0, 'krzesło: bez konfirmatów');
  assert.ok(!kr.steps.some((s) => s.key === 'legs' || s.key === 'carcass'), 'krzesło: bez kroków montażu');
  const bn = buildOne('biurko-narozne');
  assert.ok(bn.b.hardware.confirmat >= 8, 'biurko narożne: konfirmaty ≥ 8 (jest ' + bn.b.hardware.confirmat + ')');
  assert.equal(bn.rows.filter((x) => /n\.side/.test(x.name)).length, 0, 'biurko narożne: brak „n.side” w nazwach');
  const names = bn.rows.map((x) => x.name);
  assert.ok(names.every((n) => n && n !== 'n.side'), 'wszystkie nazwy są przetłumaczone: ' + names.join(', '));
  assert.ok(names.some((n) => /Bok lewy/.test(n)) && names.some((n) => /Bok prawy/.test(n)), 'ujednolicone nazwy płyt wsporczych');
  assert.ok(bn.steps.some((s) => s.key === 'legs' || s.key === 'carcass'), 'biurko narożne: kroki montażu');
  // nazwy kluczy i18n nie mogą wyciekać do żadnego szablonu
  for (const kind of ['stol', 'krzeslo', 'biurko-narozne', 'krzeslo']) {
    const r = buildOne(kind);
    assert.ok(r.rows.every((x) => !/^n\.|^p\.|^bom\./.test(x.name)), kind + ': brak surowych kluczy i18n w nazwach');
  }
});

test('S416: szuflady rozbite na CZĘŚCI — biurko-sz (3 szuflady) i mebel-generyczny (szuflada wewnętrzna)', () => {
  // biurko-sz: 3 szuflady × 5 części (front, 2× bok, tył, dno) zamiast wierszy „whole”
  const bs = buildOne('biurko-sz');
  const drRows = bs.rows.filter((r) => r.elType === 'drawer');
  assert.equal(drRows.filter((r) => r.part === 'whole').length, 0, 'biurko-sz: brak szuflad „whole”');
  assert.equal(drRows.length, 15, 'biurko-sz: 3 szuflady × 5 części = 15 wierszy (jest ' + drRows.length + ')');
  const partsOf = (nm) => drRows.filter((r) => r.name.indexOf(nm) === 0).map((r) => r.part).sort();
  assert.deepEqual(partsOf('Szuflada 1'), ['bok', 'bok', 'dno', 'front', 'tył'], 'Szuflada 1: front/bok/tył/dno');
  assert.deepEqual(partsOf('Szuflada 3'), ['bok', 'bok', 'dno', 'front', 'tył'], 'Szuflada 3 rozbita na części');
  const fronts = bs.rows.filter((r) => r.elType === 'drawer' && r.part === 'front');
  assert.equal(fronts.length, 3, '3 fronty szuflad');
  assert.ok(fronts.every((r) => r.runner && r.runnerLength > 0), 'fronty niosą informację o prowadnicy');
  // podwójny „Bok prawy”: prawa noga biurka ma własną nazwę
  const rightNames = bs.rows.filter((r) => r.name === 'Bok prawy').length;
  assert.equal(rightNames, 1, 'biurko-sz: tylko jeden „Bok prawy” (noga ma nazwę „Noga prawa”): ' + rightNames);
  assert.ok(bs.rows.some((r) => r.name === 'Noga prawa'), 'biurko-sz: noga prawa');
  // mebel-generyczny: szuflada wewnętrzna w częściach + przegroda w krokach
  const mg = buildOne('mebel-generyczny');
  const inner = mg.rows.filter((r) => /Szuflada wewnętrzna/.test(r.name));
  assert.equal(inner.filter((r) => r.part === 'whole').length, 0, 'mebel-generyczny: brak szuflady „whole”');
  assert.equal(inner.length, 5, 'mebel-generyczny: szuflada wewnętrzna = 5 części (jest ' + inner.length + ')');
  assert.deepEqual(inner.map((r) => r.part).sort(), ['bok', 'bok', 'dno', 'front', 'tył'], 'części szuflady wewnętrznej');
  const part = mg.rows.filter((r) => /Przegroda/.test(r.name));
  assert.ok(part.length >= 1, 'mebel-generyczny: przegroda w BOM');
  assert.ok(mg.steps.some((s) => s.rows.some((r) => /Przegroda/.test(r.name))), 'mebel-generyczny: przegroda w krokach');
});

test('S416: witryna — szklane skrzydła: zawiasy zaciskowe (bez Ø35 w szkle), szyba 5 mm = materiał, jeden wpis zawiasów', () => {
  const w = buildOne('witryna');
  const doors = w.rows.filter((r) => r.elType === 'door');
  assert.equal(doors.length, 2, '2 szklane skrzydła');
  assert.ok(doors.every((r) => r.hingeType === 'glass'), 'drzwi witryny oznaczone jako szklane (zawias zaciskowy)');
  assert.ok(doors.every((r) => r.t === 5), 'grubość szyby 5 mm w BOM');
  const glassMat = store.DEFAULT_MATERIALS.find((m) => m.id === 'm-glass4');
  assert.equal(glassMat.thickness, 5, 'materiał szkła ma 5 mm — spójnie z BOM (koniec 4 vs 5 mm)');
  assert.ok(doors.every((r) => r.t === glassMat.thickness), 'grubość BOM = grubość materiału');
  assert.equal(templates.GLASS_DOOR_T, 5, 'stała szyby = 5 mm');
  // krok drzwi: opis bez wiercenia Ø35 w szkle (zawiasy zaciskowe)
  const fronts = w.steps.find((s) => s.key === 'fronts');
  assert.ok(fronts, 'krok drzwi');
  assert.match(fronts.text, /zacisk/i, 'opis: zawiasy zaciskowe: ' + fronts.text);
  assert.ok(!/wyfrezuj|wywierć|wiertł|Forstner/i.test(fronts.text), 'opis kroku drzwi nie każe wiercić w szkle: ' + fronts.text);
  // rysunek kroku: inset zawiasu zaciskowego zamiast Ø35
  const parts = buildDiagramParts(w.rows);
  const svg = renderIkeaStepSVG(fronts, { parts, letters: {} });
  assert.ok(svg.includes('ikea-glass-hinge-inset'), 'rysunek: inset zawiasu zaciskowego');
  assert.ok(!svg.includes('ikea-hinge-inset'), 'rysunek: brak insetu wiercenia Ø35 w szkle');
  // wskazówka kroku: glass zamiast hinges
  const tips = stepTipsHTML(fronts);
  assert.ok(tips.includes('data-tip="hingesGlass"'), 'tip: zawiasy zaciskowe');
  assert.ok(!tips.includes('data-tip="hinges"'), 'brak tipu z Ø35');
  assert.match(i18n.tIn('asm.s235.tip.hingesGlass', 'pl'), /bez wiercenia/i);
  assert.match(i18n.tIn('asm.s235.tip.hingesGlass', 'en'), /no Ø35 drilling/i);
  // lista okuć: jeden wpis zawiasów, bez „Zawias Zawias…”
  const fit = buildFittings({ rows: w.rows, hardware: w.b.hardware, hinges: w.b.hinges, handles: w.b.handles, sliding: w.b.sliding, runners: w.b.runners });
  const hf = fit.filter((x) => x.key === 'hinge');
  assert.equal(hf.length, 1, 'jeden wpis zawiasów w liście okuć');
  assert.equal(hf[0].qty, 6, '6 zawiasów (2 skrzydła × 3)');
  assert.ok(!/Zawias Zawias/i.test(hf[0].name), 'bez podwójnego wpisu: ' + hf[0].name);
  assert.equal((hf[0].name.match(/Zawias/g) || []).length, 1, 'nazwa z jednym „Zawias”: ' + hf[0].name);
  // zwykłe drzwi (nie szklane) nadal mają krok z Ø35 (bez regresji)
  const m = buildOne('mebel-generyczny');
  const mf = m.steps.find((s) => s.key === 'fronts');
  assert.match(mf.text, /Ø35/, 'zwykłe drzwi: krok nadal frezuje Ø35');
  assert.ok(!stepTipsHTML(mf).includes('hingesGlass'), 'zwykłe drzwi: tip hinges (nie glass)');
});

test('S416: zaokrąglanie wymiarów w BOM do 0,1 mm (koniec 474,8326…, 1788,854…, 2683,28…, 142,2857…)', () => {
  const bad = [];
  for (const kind of KINDS) {
    const { rows } = buildOne(kind);
    rows.forEach((r) => {
      const okW = Math.abs(r.w - Math.round(r.w * 10) / 10) < 1e-6;
      const okH = Math.abs(r.h - Math.round(r.h * 10) / 10) < 1e-6;
      if (r.elType === 'drawer' ? false : (!okW || !okH)) bad.push(kind + ': ' + r.name + ' ' + r.w + '×' + r.h);
    });
  }
  assert.deepEqual(bad, [], 'wiersze z ułamkami w BOM:\n' + bad.join('\n'));
  const n = buildOne('szafka-narozna');
  const door = n.rows.find((r) => /Drzwi narożne/.test(r.name));
  assert.equal(door.w, 474.8, 'drzwi narożne 45°: 474,8 (nie 474,8326…)');
  const tv = buildOne('panel-tv');
  assert.ok(tv.rows.filter((r) => /Listwa panelu/.test(r.name)).every((r) => r.h === 142.3), 'listwy panelu TV: 142,3 (nie 142,2857…)');
  const sk = buildOne('szafka-pod-skos');
  const topSk = sk.rows.find((r) => r.name === 'Wierzch');
  assert.equal(topSk.w, 1788.9, 'szafka pod skos: Wierzch 1788,9 (nie 1788,854…)');
  const ms = buildOne('mebel-pod-schody');
  const topMs = ms.rows.find((r) => r.name === 'Wierzch');
  assert.ok(topMs.w === 2683.3 || topMs.h === 2683.3, 'mebel pod schody: 2683,3 (nie 2683,2815…)');
  // BOM CSV/tekst nie zawiera już długich ułamków
  const b = bom.computeBOM();
  const csv = bom.bomCSV(bom.groupRows(b.rows), undefined);
  assert.ok(!/2683\.[0-9]{3,}|474\.[0-9]{3,}|142\.[0-9]{3,}/.test(csv), 'CSV BOM bez długich ułamków wymiarów');
});

test('S416: i18n PL/EN nowych kroków + limity plików', () => {
  const keys = ['asm.step.slats.title', 'asm.step.slats.text', 'asm.step.brackets.title', 'asm.step.brackets.text', 'asm.step.appliances.title', 'asm.step.appliances.text',
    'asm.step.lift.title', 'asm.step.lift.textHw', 'asm.step.other.title', 'asm.step.other.text', 'asm.step.top.title', 'asm.step.top.text',
    'asm.step.trims.title', 'asm.step.trims.text', 'asm.step.fronts.glassText', 'asm.s235.tip.hingesGlass', 'asm.frontsGlassInset', 'n.rightLeg'];
  i18n.setLang('pl');
  const pl = keys.map((k) => i18n.t(k));
  i18n.setLang('en');
  const en = keys.map((k) => i18n.t(k));
  i18n.setLang('pl');
  keys.forEach((k, i) => {
    assert.ok(pl[i] && pl[i] !== k, 'PL klucz ' + k);
    assert.ok(en[i] && en[i] !== k, 'EN klucz ' + k);
    assert.notEqual(pl[i], en[i], 'PL ≠ EN dla ' + k);
  });
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  assert.ok(readAppSrc().split('\n').length < 5400, 'app.js < 5400 linii');
  assert.ok(read('public/js/scene.js').split('\n').length < 5100, 'scene.js < 5100 linii');
});
