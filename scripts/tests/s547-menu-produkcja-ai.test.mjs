// S547: sprzatanie menu — jedno „🧾 Produkcja" zamiast 8 wejsc produkcji (te same idki i handlery)
// oraz AI 3 wejscia -> 1 (ukryte btn-ai-toggle i btn-photo-quote, zostaje btn-ai-designer).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const fm = HTML.slice(HTML.indexOf('id="file-menu"'), HTML.indexOf('<div class="tb-group" id="undo-group">'));
const prodView = HTML.slice(HTML.indexOf('data-fm-view="production"'), HTML.indexOf('<div id="layout">'));
const aiStart = HTML.indexOf('data-menu-group="ai"');
const aiView = HTML.slice(aiStart, HTML.indexOf('</div>', HTML.indexOf('id="btn-photo-quote"', aiStart))); // S689: AI w podmenu Projekt
const tagOf = (src, id) => { const m = src.match(new RegExp('<button[^>]*id="' + id + '"[^>]*>')); return m ? m[0] : ''; };
const visibleIds = (src) => [...src.matchAll(/<button[^>]*id="([^"]+)"[^>]*>/g)].filter((m) => !/\bclass="[^"]*\bhidden\b/.test(m[0])).map((m) => m[1]);

test('S547: menu ☰ ma jedno wejscie „🧾 Produkcja" (data-fm-group="production") zamiast Warsztatu', () => {
  assert.ok(!/data-fm-group="production"/.test(fm), 'S688: root menu bez podmenu Produkcja');
  assert.match(fm, /id="btn-workshop-root"[^>]*data-icon="[^"]+"[^>]*role="menuitem"><span data-i18n="menu\.root\.workshop">Warsztat<\/span><\/button>/, 'S688: przycisk Warsztat (bez chevrona/aria-haspopup) w root menu');
  assert.ok(!/id="btn-workshop-root"[^>]*aria-haspopup/.test(fm), 'S688: Warsztat bez aria-haspopup');
  assert.match(fm, /data-i18n="menu\.root\.workshop">Warsztat</, 'S688: etykieta Warsztat (i18n)');
  assert.ok(!/data-fm-group="workshop"/.test(HTML), 'brak starej grupy Warsztat w menu');
  assert.ok(!/data-fm-view="workshop"/.test(HTML), 'brak starego widoku Warsztat w menu');
  const rootView = fm.slice(fm.indexOf('data-fm-view="root"'), fm.indexOf('data-fm-view="project"'));
  const groups = [...rootView.matchAll(/data-fm-group="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(groups, ['project', 'export', 'help', 'account'], 'kolejnosc grup w root menu (S688/S689: Warsztat i AI poza root)');
  assert.ok(!/data-fm-group="ai"/.test(fm), 'S689: AI przeniesione do Projektu (brak grupy AI w root)');
});

test('S547: „🧾 Produkcja" zawiera wszystkie pozycje produkcji na tych samych idkach (bez ukrytego ws-legacy)', () => {
  assert.match(prodView, /data-fm-view="production" role="group" aria-label="Produkcja"/, 'widok Produkcja');
  assert.match(prodView, /data-i18n="menu\.root\.production">🧾 Produkcja</, 'naglowek Produkcja');
  assert.ok(!/ws-legacy/.test(HTML), 'S547: ukryty kontener ws-legacy zniknal — pozycje sa w jednym menu');
  const prodIds = ['btn-bom', 'btn-quote-menu', 'btn-cut-menu', 'btn-assembly-menu', 'btn-shop', 'btn-drc', 'btn-price-list-menu', 'btn-measure-menu', 'btn-package-menu'];
  for (const id of prodIds) {
    const tag = tagOf(prodView, id);
    assert.ok(tag, 'pozycja ' + id + ' w menu Produkcja');
    assert.match(tag, /data-icon="/, id + ' ma ikone');
    assert.match(tag, /data-i18n="/, id + ' ma i18n');
    assert.ok(!/\bhidden\b/.test(tag), id + ' jest widoczna (bez hidden)');
  }
  assert.ok(tagOf(prodView, 'btn-workshop') && !/\bhidden\b/.test(tagOf(prodView, 'btn-workshop')), 'Warsztat (wszystko) nadal dostepny z menu Produkcja');
  assert.ok(tagOf(prodView, 'btn-elevations') && !/\bhidden\b/.test(tagOf(prodView, 'btn-elevations')), 'Elewacje w menu Produkcja');
  assert.match(tagOf(prodView, 'btn-order-quote'), /\bhidden\b/, 'Zamow wycene zostaje ukrytym wyzwalaczem');
  const btns = visibleIds(prodView);
  assert.deepEqual(btns, ['btn-workshop', 'btn-bom', 'btn-cut-menu', 'btn-assembly-menu', 'btn-quote-menu', 'btn-drc', 'btn-shop', 'btn-price-list-menu', 'btn-measure-menu', 'btn-package-menu', 'btn-elevations'], 'widoczne pozycje menu Produkcja');
});

test('S547: handlery pozycji produkcji bez zmian (klik po id dziala jak dotad)', () => {
  assert.match(APP, /\$\(['"]btn-cut-menu['"]\)\.onclick = openCutPage/, 'btn-cut-menu');
  assert.match(APP, /\$\(['"]btn-quote-menu['"]\)\.onclick = openQuote/, 'btn-quote-menu');
  assert.match(APP, /\$\(['"]btn-assembly-menu['"]\)\.onclick = openAssemblyPage/, 'btn-assembly-menu');
  assert.match(APP, /\$\(['"]btn-price-list-menu['"]\)\.onclick = openPriceList/, 'btn-price-list-menu');
  assert.match(APP, /\$\(['"]btn-bom['"]\)\.onclick/, 'btn-bom');
  assert.match(APP, /\$\(['"]btn-drc['"]\)\.onclick/, 'btn-drc');
  assert.match(APP, /\$\(['"]btn-shop['"]\)\.onclick = openShop/, 'btn-shop');
  assert.ok(APP.includes("'btn-package-menu'") && APP.includes('buildPackageAction'), 'btn-package-menu');
  assert.ok(APP.includes("'btn-measure-menu'") && APP.includes('openMeasure'), 'btn-measure-menu');
  assert.ok(!/fmGroup === 'workshop'/.test(APP), 'S547: brak specjalnego przypadku Warsztat w obsludze menu');
  for (const id of ['btn-bom', 'btn-cut-menu', 'btn-assembly-menu', 'btn-quote-menu', 'btn-shop', 'btn-drc', 'btn-price-list-menu', 'btn-measure-menu', 'btn-package-menu']) {
    assert.ok(HTML.includes('id="' + id + '"'), 'id ' + id + ' zostaje w DOM');
  }
});

test('S547: AI 3 wejscia -> 1 — ukryte btn-ai-toggle i btn-photo-quote, widoczny tylko btn-ai-designer', () => {
  const toggle = tagOf(aiView, 'btn-ai-toggle');
  const pq = tagOf(aiView, 'btn-photo-quote');
  const designer = tagOf(aiView, 'btn-ai-designer');
  assert.ok(toggle && /\bhidden\b/.test(toggle), 'Asystent AI (eksperymentalny) ukryty');
  assert.ok(pq && /\bhidden\b/.test(pq), 'Szacunek ze zdjecia (eksperymentalne) ukryty');
  assert.match(toggle, /data-icon="/, 'btn-ai-toggle zostaje z data-icon (testy S185)');
  assert.match(pq, /data-icon="/, 'btn-photo-quote zostaje z data-icon');
  assert.ok(designer && !/\bhidden\b/.test(designer), 'btn-ai-designer widoczny');
  assert.match(aiView, /id="btn-photo-quote"[^>]*>[\s\S]{0,120}Szacunek ze zdjęcia/, 'tresc przycisku photo-quote zostaje (S493)');
  assert.deepEqual(visibleIds(aiView), ['btn-ai-designer'], 'w menu AI widoczne jest tylko jedno wejscie');
  assert.ok(!aiView.includes('btn-ai-furniture-menu'), 'S538/S547: nadal bez duplikatu AI mebel w menu AI');
});

test('S547: i18n PL/EN — menu.root.production + klucze ukrytych wejsc zostaja, parytet', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'brakujace klucze: ' + JSON.stringify({ pl: par.missingInPl, en: par.missingInEn }));
  assert.equal(i18n.tIn('menu.root.production', 'pl'), 'Produkcja');
  assert.equal(i18n.tIn('menu.root.production', 'en'), 'Production');
  for (const k of ['ai.menu', 'pq.menu', 'ad.menu', 'ws.open', 'btn.bom', 'quote.btn', 'btn.cutMenu', 'btn.assemblyMenu', 'shop.btn', 'btn.drc', 'prices.title', 'meas.menu', 'pkg.menu']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'klucz ' + k + ' PL/EN istnieje');
  }
  assert.equal(i18n.tIn('ad.menu', 'pl'), 'Zaprojektuj wnętrze (AI)');
  assert.equal(i18n.tIn('ad.menu', 'en'), 'Design interior (AI)');
});
