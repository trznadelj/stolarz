import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as drilling from '../../public/js/drilling.js';
import { layoutDimChain, fmtDim } from '../../public/js/drilling-drawing.js';
import { t, setLang } from '../../public/js/i18n.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function samplePanel() {
  const holes = [
    { type: 'eccentric-cam', side: 'face', faceSign: 1, dia: 15, depth: 14, x: 300, y: 100 },
    { type: 'eccentric-face', side: 'face', faceSign: 1, dia: 5, depth: 12, x: 320, y: 120 },
    { type: 'confirmat-face', side: 'face', faceSign: 1, dia: 8, depth: 13, x: 200, y: 120 },
    { type: 'confirmat-face', side: 'face', faceSign: -1, dia: 8, depth: 13, x: 180, y: 220 },
    { type: 'hinge-cup', side: 'face', faceSign: 1, dia: 35, depth: 13, x: 500, y: 400 },
    { type: 'hinge-screw', side: 'face', faceSign: 1, dia: 5, depth: 13, x: 509.5, y: 400 },
    { type: 'hinge-plate-10', side: 'face', faceSign: 1, dia: 10, depth: 12, x: 500, y: 440 },
    { type: 'runner', side: 'face', faceSign: 1, dia: 5, depth: 12, x: 37, y: 520 },
    { type: 'confirmat-edge', side: 'edge', edge: 'left', faceSign: 1, dia: 5, depth: 34, x: 0, y: 300 },
    { type: 'groove', side: 'face', faceSign: 1, x1: 280, y1: 0, x2: 280, y2: 684, width: 4, depth: 8, x: 280, y: 342 }
  ];
  for (let y = 32; y <= 160; y += 32) {
    holes.push({ type: 'system32', side: 'face', faceSign: 1, dia: 5, depth: 12, x: 37, y });
  }
  return {
    nr: 'P1', name: 'Bok lewy', w: 560, h: 684, t: 18, grain: 90,
    edges: { left: true, top: false, bottom: false, right: false },
    holes
  };
}

function hexColors(svg) {
  return [...svg.matchAll(/(?:fill|stroke)="#([0-9a-f]{6})"/g)].map((m) => m[1]);
}

test('S163: rysunek płyty — tytuł, strony LICO/REWERS, przód, legenda i brak tabeli X/Y', () => {
  setLang('pl');
  const svg = drilling.drillMapSVG(samplePanel(), t, 'pl', { mono: false });
  assert.ok(svg.startsWith('<svg '), 'brak SVG');
  assert.equal((svg.match(/<svg /g) || []).length, 2, 'płyta z otworami na obu stronach ma 2 rysunki (lico + rewers)');
  assert.ok(svg.includes('viewBox="0 0 '), 'brak viewBox');
  assert.ok(!svg.includes('NaN'), 'w SVG nie może być NaN');
  assert.ok(!/<table/i.test(svg) && !svg.includes('drill-table'), 'rysunek nie może zawierać tabeli X/Y');
  assert.ok(svg.includes('P01 · Bok lewy · 560×684×18'), 'brak tytułu rysunku z wymiarami płyty');
  assert.ok(/otw\./.test(svg), 'brak liczby otworów w tytule');
  assert.ok(svg.includes('LICO') && svg.includes('REWERS'), 'brak oznaczeń stron płyty');
  assert.ok(svg.includes('PRZÓD'), 'brak oznaczenia przodu płyty');
  assert.ok(svg.includes('Legenda'), 'brak legendy');
  assert.ok(svg.includes('Mimośród') && svg.includes('Konfirmat') && svg.includes('Zawias') && svg.includes('Prowadnica'), 'legenda bez typów otworów');
  assert.ok(svg.includes('co 32'), 'brak adnotacji rzędu systemu 32 (co 32)');
  assert.ok(svg.includes('okleina') && svg.includes('lewa'), 'brak oznaczenia oklejanej krawędzi');
});

test('S163: wymiary inline z liczbami i etykiety rozmiarów Ø przy otworach', () => {
  setLang('pl');
  const svg = drilling.drillMapSVG(samplePanel(), t, 'pl', { mono: false });
  // wymiary łańcucha (od krawędzi płyty) + gabaryty
  assert.ok(svg.includes('>37</text>'), 'brak wymiaru 37 mm (od krawędzi do rzędu)');
  assert.ok(svg.includes('>100</text>'), 'brak wymiaru 100 mm (od krawędzi do otworu)');
  assert.ok(svg.includes('>560 mm</text>'), 'brak wymiaru gabarytowego szerokości');
  assert.ok(svg.includes('>684 mm</text>'), 'brak wymiaru gabarytowego wysokości');
  assert.ok((svg.match(/stroke-width="1.3"/g) || []).length >= 6, 'brak linii wymiarowych łańcucha');
  // etykiety rozmiarów przy otworach
  assert.ok(svg.includes('Ø8 gł. 13'), 'brak etykiety Ø8 gł. 13 przy konfirmacie');
  assert.ok(svg.includes('Ø15 gł. 14'), 'brak etykiety Ø15 gł. 14 przy mimośrodzie');
  assert.ok(svg.includes('Ø35'), 'brak etykiety Ø35 przy zawiasie');
  assert.ok(svg.includes('Ø5'), 'brak etykiety Ø5 przy otworach Ø5');

  // osobny minimalny przykład: dokładnie odległości od krawędzi w liczbach
  const p = {
    nr: 'P7', name: 'Półka', w: 600, h: 400, t: 18,
    holes: [
      { type: 'confirmat-face', side: 'face', faceSign: 1, dia: 8, depth: 13, x: 100, y: 150 },
      { type: 'dowel', side: 'face', faceSign: 1, dia: 8, depth: 12, x: 350, y: 150 }
    ]
  };
  const s2 = drilling.drillMapSVG(p, t, 'pl', { mono: false });
  assert.ok(s2.includes('>100</text>'), 'brak wymiaru X=100 od lewej krawędzi');
  assert.ok(s2.includes('>150</text>'), 'brak wymiaru Y=150 od dolnej krawędzi');
  assert.ok(s2.includes('>250</text>'), 'brak wymiaru różnicy X 250');
  assert.ok(s2.includes('>250</text>') && s2.includes('>600 mm</text>') && s2.includes('>400 mm</text>'));
  assert.ok(!s2.includes('NaN'));
});

test('S163: wiele poziomów wymiarów przy ciasnych odcinkach i bez nakładania etykiet', () => {
  const chain = layoutDimChain([0, 10, 30, 60], 1, 13);
  assert.deepEqual(chain.segments.map((s) => s.label), ['10', '20', '30']);
  assert.ok(chain.maxLevel >= 1, 'krótki odcinek powinien zostać przeniesiony na wyższy poziom');
  for (let i = 0; i < chain.segments.length; i++) {
    for (let j = i + 1; j < chain.segments.length; j++) {
      if (chain.segments[i].level === chain.segments[j].level) {
        const a = chain.segments[i], b = chain.segments[j];
        assert.ok(a.b <= b.a + 0.001 || b.b <= a.a + 0.001, 'segmenty na jednym poziomie nie mogą się nakładać');
      }
    }
  }
  assert.equal(fmtDim(12.04), '12');
  assert.equal(fmtDim(12.5), '12.5');
});

test('S163: wersja mono (PDF) — białe tło, szarości i czarne wymiary, czytelne etykiety', () => {
  setLang('pl');
  const mono = drilling.drillMapSVG(samplePanel(), t, 'pl', { mono: true });
  assert.ok(mono.includes('fill="#ffffff"'), 'brak białego tła w wersji mono');
  assert.ok(!mono.includes('#23252d'), 'ciemne tło nie może trafić do druku mono');
  const hex = hexColors(mono);
  assert.ok(hex.length > 20);
  for (const h of hex) {
    assert.ok(h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6), 'kolor #' + h + ' nie jest szary w trybie mono');
  }
  assert.ok(mono.includes('fill="#000000"'), 'brak czarnych wymiarów/tekstu w mono');
  assert.ok(mono.includes('Ø8 gł. 13') && mono.includes('Ø15 gł. 14') && mono.includes('Ø35'));
  assert.ok(mono.includes('PRZÓD') && mono.includes('Legenda'));
  assert.ok(mono.includes('>560 mm</text>'));
  assert.ok(!mono.includes('NaN'));
});

test('S163: wersja EN — FRONT/FACE/BACK, holes, every 32', () => {
  setLang('en');
  const svg = drilling.drillMapSVG(samplePanel(), t, 'en', { mono: false });
  assert.ok(svg.includes('FRONT'), 'brak FRONT w EN');
  assert.ok(svg.includes('FACE') && svg.includes('BACK'), 'brak FACE/BACK w EN');
  assert.ok(/holes/.test(svg), 'brak liczby otworów po angielsku');
  assert.ok(svg.includes('every 32'), 'brak every 32 w EN');
  assert.ok(svg.includes('Legend'), 'brak Legend w EN');
  assert.ok(svg.includes('Ø8 d. 13'), 'brak etykiety głębokości w EN');
  assert.ok(!svg.includes('NaN'));
  setLang('pl');
});

test('S163: wycięcie, rowek i oklejane krawędzie na rysunku', () => {
  setLang('pl');
  const p = {
    nr: 'P9', name: 'Blat', w: 600, h: 500, t: 38,
    edges: { top: true, right: true },
    holes: [
      { type: 'cutout', side: 'face', faceSign: 1, x0: 100, y0: 80, w: 200, h: 150, r: 10, x: 200, y: 155 },
      { type: 'groove', side: 'face', faceSign: 1, x1: 50, y1: 0, x2: 50, y2: 500, width: 4, depth: 8, x: 50, y: 250 },
      { type: 'confirmat-face', side: 'face', faceSign: 1, dia: 8, depth: 13, x: 450, y: 250 }
    ]
  };
  const svg = drilling.drillMapSVG(p, t, 'pl', { mono: false });
  assert.ok(!svg.includes('NaN'));
  assert.ok(svg.includes('200×150'), 'brak wymiaru wycięcia przy otworze');
  assert.ok(svg.includes('rowęk 4×8'), 'brak opisu rowka');
  assert.ok(svg.includes('okleina') && svg.includes('górna') && svg.includes('prawa'), 'brak opisu oklejanych krawędzi');
  assert.ok(svg.includes('>50</text>'), 'brak wymiaru 50 mm (rowek od krawędzi)');
  assert.ok(svg.includes('>200</text>') && svg.includes('>150</text>'), 'brak wymiarów szerokości/wysokości wycięcia');
  assert.ok(svg.includes('>80</text>'), 'brak wymiaru Y=80 wycięcia');
});

test('S163: instrukcja składania używa rysunków bez tabeli X/Y', () => {
  const src = fs.readFileSync(path.resolve(HERE, '../../public/js/assembly-standalone.js'), 'utf8');
  assert.ok(src.includes('drillMapSVG(p, t, lang'), 'assembly-standalone powinno rysować mapę przez drillMapSVG');
  assert.ok(!src.includes('drill-table'), 'tabela X/Y (drill-table) powinna być usunięta z instrukcji');
  assert.ok(!src.includes('drill.col.x'), 'nagłówki kolumn X/Y powinny być usunięte z instrukcji');
  assert.ok(src.includes('edges: r.edgeBanding'), 'rysunek powinien dostawać informację o okleinie z BOM');
});
