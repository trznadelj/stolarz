// S209: Szczegóły mebla — krawędzie domyślnie ON, przełącznik 3D/2D, czytelne sekcje (min 44 px),
// poprawne pozycje otworów (obrót płyty przy markerach) i otwory na rysunku 2D.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as drilling from '../../public/js/drilling.js';
import * as i18n from '../../public/js/i18n.js';
import {
  DETAIL_DEFAULTS, furnitureTarget, targetBox, drillingMarkers, holeSummary,
  holeLocalPoint, elementLocalToWorld
} from '../../public/js/furniture-detail-model.js';
import { furnitureDrawingSVG } from '../../public/js/detail-drawing.js';
import { resetStore, resetStorage } from './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function cabinet(over) {
  resetStore(store);
  resetStorage();
  i18n.setLang('pl');
  templates.applyTemplate('szafka', Object.assign({
    width: 800, height: 720, depth: 560, shelfCount: 1, doors: 1, drawers: 0, topOverlap: 'top'
  }, over || {}));
  const els = store.state.elements;
  const target = furnitureTarget(els, store.state.groups, els[0].id);
  return { els, target };
}

test('S209: krawędzie w szczegółach mebla domyślnie ON (niezależnie od trybu Mebel)', () => {
  assert.equal(DETAIL_DEFAULTS.edges, true, 'domyślne ustawienie krawędzi = włączone');
  assert.equal(DETAIL_DEFAULTS.view, '3d', 'domyślny widok = 3D');
  const html = read('public/index.html');
  assert.match(html, /id="fd-edges"[^>]*checked/, 'checkbox krawędzi ma checked w markupie');
  const fd = read('public/js/furniture-detail.js');
  assert.match(fd, /DETAIL_DEFAULTS\.edges/, 'okno czyta domyślne krawędzie z modelu');
  assert.match(fd, /bindToggle\('fd-edges', 'applyEdges'\)/, 'krawędzie mają przełącznik (użytkownik może wyłączyć)');
  assert.match(fd, /edgeMatSolid/, 'osobny materiał krawędzi w widoku bryły (z testem głębokości)');
  assert.match(fd, /line\.visible = xr \|\| ed;/, 'krawędzie widoczne niezależnie od X-ray');
  assert.match(fd, /state\.edgesOn = !!on;/, 'stan krawędzi w oknie');
  // tryb Mebel w głównym widoku może mieć krawędzie wyłączone — detal ma własny stan
  const st = read('public/js/store.js');
  assert.match(st, /furniture: \{ edgeHighlight: false/, 'tryb Mebel nie zmienia detalu');
  // i18n
  assert.equal(i18n.tIn('fd.edges', 'pl'), 'Krawędzie płyt');
  assert.equal(i18n.tIn('fd.edges', 'en'), 'Panel edges');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S209: przełącznik widoku 3D ↔ rysunek techniczny 2D w nagłówku szczegółów', () => {
  const html = read('public/index.html');
  assert.match(html, /id="fd-tab-3d"[^>]*class="fd-tab active"[^>]*aria-selected="true"/, 'zakładka 3D (aktywna domyślnie)');
  assert.match(html, /id="fd-tab-2d"[^>]*class="fd-tab"[^>]*aria-selected="false"/, 'zakładka 2D');
  assert.match(html, /role="tablist"/, 'zakładki mają rolę tablist');
  assert.match(html, /id="fd-tab-2d"[^>]*aria-controls="fd-drawing"/, 'zakładka 2D wskazuje rysunek');
  const fd = read('public/js/furniture-detail.js');
  assert.match(fd, /b\.onclick = \(\) => setView\(v\)/, 'klik zakładki przełącza widok');
  assert.match(fd, /classList\.toggle\('fd-mode-2d'/, 'widok 2D to klasa na treści okna');
  assert.match(fd, /aria-selected/, 'stan dostępności aktualizowany');
  assert.match(fd, /state\.onResize\(\)/, 'powrót do 3D przelicza rozmiar canvasa');
  const css = read('public/style.css');
  assert.match(css, /\.fd-body\.fd-mode-2d \.fd-viewport,[\s\S]{0,120}display: none;/, 'w trybie 2D podgląd 3D schowany');
  assert.match(css, /\.fd-body\.fd-mode-2d \.fd-drawing \{[^}]*min-height: min\(68vh, 760px\)/, 'rysunek 2D zajmuje duże okno');
  assert.match(css, /\.fd-body\.fd-mode-2d \.fd-drawing svg \{[^}]*height: 100%/, 'SVG skaluje się do pełnego okna');
  // rysunek nie jest „paskiem": dzieci kontenera przewijania nie mogą się kurczyć
  assert.match(css, /\.fd-body > \* \{ flex: 0 0 auto; \}/, 'brak kurczenia dzieci .fd-body (flex-shrink 0)');
});

test('S209: nagłówki sekcji Elementy/Łączniki/Miejsca mają min. 44 px i dają się otwierać', () => {
  const html = read('public/index.html');
  for (const id of ['fd-parts', 'fd-connectors-table', 'fd-drills-table']) {
    assert.ok(html.includes('id="' + id + '"'), 'sekcja ' + id);
  }
  assert.equal((html.match(/<details class="fd-sec" open>/g) || []).length, 3, '3 sekcje jako akordeon <details open>');
  assert.match(html, /<summary><span data-i18n="fd.parts">/, 'nagłówek Elementy');
  assert.match(html, /<summary><span data-i18n="fd.connectorsList">/, 'nagłówek Łączniki');
  assert.match(html, /<summary><span data-i18n="fd.drillsList">/, 'nagłówek Miejsca wiercenia');
  const css = read('public/style.css');
  const block = css.slice(css.indexOf('S209: Szczegóły mebla'));
  assert.ok(block.length > 200, 'blok CSS S209');
  const m = block.match(/\.fd-sec > summary \{([^}]*)\}/);
  assert.ok(m, 'reguła nagłówka .fd-sec > summary');
  const mh = m[1].match(/min-height:\s*(\d+)px/);
  assert.ok(mh && Number(mh[1]) >= 44, 'min-height nagłówka ≥ 44 px: ' + (mh && mh[1]));
  assert.match(m[1], /display: flex/, 'nagłówek flex — tekst nie skleja się do paska');
  assert.match(m[1], /padding:/, 'padding nagłówka');
  assert.match(m[1], /line-height: 1\.3/, 'normalna line-height');
  assert.match(block, /@media \(pointer: coarse\)[\s\S]{0,200}\.fd-sec > summary \{ min-height: 48px; \}/, 'na dotyku 48 px');
  assert.ok(!/@media[^{]*\{[^}]*\.fd-sec > summary \{ min-height: 0/.test(css), 'brak zerowej wysokości nagłówków');
});

test('S209: markery otworów obracają się razem z płytą (boki ry=90°, dno/wierzch rx=-90°)', () => {
  const { els, target } = cabinet();
  const side = target.members.find((e) => e.name === 'Bok lewy');
  assert.ok(side && Math.abs(side.transform.ry - Math.PI / 2) < 1e-6, 'bok obrócony o 90° wokół Y');
  const dm = drilling.computeDrilling(els, new Set(target.members.map((m) => m.id)), { groups: store.state.groups });
  const holes = dm[side.id].whole.filter((h) => h.side === 'face' && h.dia > 0);
  assert.ok(holes.length > 4, 'bok ma otwory w licu');
  const scx = side.transform.x, t = side.thickness;
  holes.forEach((h) => {
    const loc = holeLocalPoint(side, h);
    const w = elementLocalToWorld(side, loc);
    // lico/rewers boku: w świecie na osi X w odległości t/2 (+2 mm markera) od środka boku
    assert.ok(Math.abs(Math.abs(w[0] - scx) - (t / 2 + 2)) < 0.05, 'otwór na licu boku (X): ' + JSON.stringify(w));
    // błędne (bez obrotu) położenie wypadłoby daleko poza płytę
    assert.ok(Math.abs(w[0] - (scx + loc[0])) > 50, 'obrót płyty zmienia położenie otworu');
  });
  // wierzch (rx=-90°): otwory w licu leżą na osi Y
  const top = target.members.find((e) => e.name === 'Wierzch' || e.name === 'Top');
  if (top) {
    const th = (dm[top.id] && dm[top.id].whole || []).filter((h) => h.side === 'face' && h.dia > 0);
    th.forEach((h) => {
      const w = elementLocalToWorld(top, holeLocalPoint(top, h));
      assert.ok(Math.abs(Math.abs(w[1] - top.transform.y) - ((top.thickness || 18) / 2 + 2)) < 0.05, 'otwór w licu wierzchu (Y)');
    });
  }
  // markery w podglądzie są dziećmi klonu z obrotem (nie nieobróconej kotwicy)
  const fd = read('public/js/furniture-detail.js');
  assert.match(fd, /en\.clone\.add\(mesh\);/, 'marker podpięty pod obrócony węzeł elementu');
  assert.doesNotMatch(fd, /en\.anchor\.add\(mesh\)/, 'marker nie wisi na nieobróconej kotwicy');
  // wszystkie markery po transformacji mieszczą się w gabarycie mebla (z tolerancją na lico)
  const box = targetBox(target.members);
  const markers = drillingMarkers(dm, target.members);
  const sum = holeSummary(dm, target.members, 'pl');
  assert.equal(markers.length, sum.total, 'liczba markerów = liczba otworów');
  const byId = new Map(target.members.map((e) => [e.id, e]));
  markers.forEach((mk) => {
    const el = byId.get(mk.elId);
    const w = elementLocalToWorld(el, mk.pos);
    assert.ok(w[0] > box.min.x - 25 && w[0] < box.max.x + 25, 'marker X w gabarycie: ' + w[0]);
    assert.ok(w[1] > box.min.y - 25 && w[1] < box.max.y + 25, 'marker Y w gabarycie: ' + w[1]);
    assert.ok(w[2] > box.min.z - 25 && w[2] < box.max.z + 25, 'marker Z w gabarycie: ' + w[2]);
  });
});

test('S209: rysunek 2D ma otwory i podziałkę (skalę), bez NaN', () => {
  const { els, target } = cabinet();
  const dm = drilling.computeDrilling(els, new Set(target.members.map((m) => m.id)), { groups: store.state.groups });
  const sum = holeSummary(dm, target.members, 'pl');
  const svg = furnitureDrawingSVG(target.members, { name: target.name, drillMap: dm });
  assert.ok(svg.startsWith('<svg'), 'SVG rysunku');
  assert.ok(!svg.includes('NaN'), 'brak NaN');
  const circles = (svg.match(/<circle /g) || []).length;
  assert.ok(circles >= sum.total, 'otwory w trzech widokach: ' + circles + ' vs ' + sum.total);
  assert.match(svg, /Podziałka: 100 mm/, 'podziałka 100 mm (skala)');
  assert.ok(svg.includes('800 mm') && svg.includes('720 mm'), 'wymiary gabarytowe');
  // bez drillMap rysunek nadal działa (kompatybilność)
  const plain = furnitureDrawingSVG(target.members, { name: target.name });
  assert.ok(!/<circle /.test(plain), 'bez danych wierceń brak kropek otworów');
});
