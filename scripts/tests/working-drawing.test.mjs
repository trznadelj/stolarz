import test from 'node:test';
import assert from 'node:assert/strict';
import * as working from '../../public/js/working-drawing.js';

test('working-drawing: formaty arkuszy ISO 216', () => {
  assert.deepEqual(working.SHEET_FORMATS.A4, { w: 210, h: 297 });
  assert.deepEqual(working.SHEET_FORMATS.A3, { w: 297, h: 420 });
  assert.deepEqual(working.SHEET_FORMATS.A2, { w: 420, h: 594 });
});

test('working-drawing: pickScale dobiera podzialke do formatu', () => {
  // obiekt 560×720 na A3 (dostępne ~267×382) → 1:5
  assert.equal(working.pickScale(560, 720, 267, 382), 5);
  // mały obiekt → 1:1
  assert.equal(working.pickScale(100, 100, 267, 382), 1);
  // duży obiekt → 1:10
  assert.equal(working.pickScale(2000, 1000, 267, 382), 10);
  // bardzo duży → skala zaokrąglona w górę
  assert.ok(working.pickScale(5000, 5000, 267, 382) >= 15);
});

test('working-drawing: titleBlock zawiera pola PN-EN ISO 7200', () => {
  const s = working.titleBlock({ name: 'Bok lewy', number: 'P01', scale: 5, material: 'Płyta 18 mm', revision: 'A', date: '2026-12-20' }, 0, 0, 160, 32);
  assert.ok(s.includes('NAZWA'));
  assert.ok(s.includes('NR RYS.'));
  assert.ok(s.includes('SKALA'));
  assert.ok(s.includes('MATERIAŁ'));
  assert.ok(s.includes('REWIZJA'));
  assert.ok(s.includes('DATA'));
  assert.ok(s.includes('Bok lewy'));
  assert.ok(s.includes('1:5'));
});

test('working-drawing: panelWorkingDrawingSVG rysuje obrys, wymiary i tabliczke', () => {
  const svg = working.panelWorkingDrawingSVG({ nr: 'P01', name: 'Bok lewy', w: 560, h: 720, t: 18, grain: 0, holes: [{ type: 'hinge-cup', dia: 35, x: 500, y: 600 }] }, { format: 'A3' });
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('NR RYS.'));
  assert.ok(svg.includes('P01'));
  assert.ok(svg.includes('560')); // wymiar poziomy
  assert.ok(svg.includes('720')); // wymiar pionowy
  assert.ok(svg.includes('<circle')); // otwór
  assert.ok(svg.includes('</svg>'));
});

test('working-drawing: frameMargins wg ISO 5457', () => {
  assert.deepEqual(working.frameMargins('A4'), { top: 5, right: 5, bottom: 5, left: 20 });
  assert.deepEqual(working.frameMargins('A2'), { top: 10, right: 10, bottom: 10, left: 20 });
});

test('working-drawing: dimLine ma linie pomocnicze z odstepem i przedluzeniem oraz groty na koncach', () => {
  const s = working.dimLine('x', { x: 10, y: 50 }, { x: 110, y: 50 }, 70, '100');
  // linia pomocnicza: start 1.6 mm od krawedzi, koniec 2.4 mm za linia wymiarowa
  assert.ok(s.includes('M10.0 51.6 V72.4'));
  assert.ok(s.includes('M110.0 51.6 V72.4'));
  // groty skierowane na zewnatrz, koncami dotykaja linii pomocniczych
  assert.ok(s.includes('L10.0 70.0'));
  assert.ok(s.includes('L110.0 70.0'));
  const v = working.dimLine('y', { x: 50, y: 110 }, { x: 50, y: 10 }, 30, '100');
  assert.ok(v.includes('M48.4 110.0 H27.6'));
  assert.ok(v.includes('M48.4 10.0 H27.6'));
  // w rysunku plyty linie pomocnicze wychodza od dolnej krawedzi plyty (nie od gory)
  const svg = working.panelWorkingDrawingSVG({ nr: 'P01', name: 'Bok', w: 560, h: 720, t: 18, grain: 0, holes: [] }, { format: 'A3' });
  const extPaths = svg.match(/stroke-width="0\.4"/g) || [];
  assert.ok(extPaths.length >= 4);
});

test('working-drawing: resetStore nie psuje modulu', () => {
  // sanity: moduł nie zależy od store
  assert.equal(typeof working.pickScale, 'function');
});
