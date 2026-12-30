// S404: UX sprint 2 — AI mebel w menu AI/Dodaj, tryb bez klucza (formularz widoczny na start),
// intro w 3 kartach, nowy empty state z 3 akcjami, Warsztat w 4 grupach + PDF, mobile: podpisy pod ikonami.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const CSS = read('public/style.css');
const AI = read('public/js/app-ai-furniture.js');
const MOD = read('public/js/s404-ux.js');

const intro = HTML.slice(HTML.indexOf('id="overlay-intro"'), HTML.indexOf('<!-- Projects overlay -->'));
const aiStart = HTML.indexOf('data-menu-group="ai"');
const aiView = HTML.slice(aiStart, HTML.indexOf('</div>', HTML.indexOf('id="btn-photo-quote"', aiStart))); // S689: AI w Projekt
const dodaj = HTML.slice(HTML.indexOf('id="sec-templates"'), HTML.indexOf('id="sec-elements"'));
const empty = HTML.slice(HTML.indexOf('id="empty-hint"'), HTML.indexOf('id="raytrace-status"'));
const aiForm = HTML.slice(HTML.indexOf('id="aif-form"'), HTML.indexOf('id="aif-questions"'));
const ws = HTML.slice(HTML.indexOf('id="overlay-workshop"'), HTML.indexOf('<!-- DRC overlay -->'));
const topbar = HTML.slice(HTML.indexOf('<header id="topbar">'), HTML.indexOf('</header>'));
const s404 = CSS.slice(CSS.indexOf('/* === S404:'));

test('S404: AI mebel widoczny w menu AI i w Dodaj (nie tylko Szablony -> Kreatory)', () => {
  // S538: przycisk AI mebel usunięty z menu ☰ (duplikat huba FAB) — id zostaje w ukrytym kontenerze wyzwalaczy
  const legacy538 = HTML.slice(HTML.indexOf('id="legacy-triggers"'), HTML.indexOf('<div id="layout">'));
  assert.ok(legacy538.includes('id="btn-ai-furniture-menu"'), 'przycisk AI mebel w ukrytych wyzwalaczach (bez duplikatu w menu AI)');
  assert.ok(legacy538.includes('data-open-ai-furniture'), 'data-open-ai-furniture zachowane na wyzwalaczu');
  assert.ok(!aiView.includes('id="btn-ai-furniture-menu"'), 'S538: brak duplikatu AI mebel w menu ☰');
  assert.ok(dodaj.includes('id="btn-ai-furniture-dodaj"') && dodaj.includes('data-open-ai-furniture'), 'AI mebel w sekcji Dodaj');
  assert.equal(i18n.tIn('aiF.menu', 'pl'), '✨ AI mebel');
  assert.equal(i18n.tIn('aiF.menu', 'en'), '✨ AI furniture');
  assert.ok(MOD.includes("[data-open-ai-furniture]"), 'modul spina wszystkie wejscia AI');
  assert.ok(MOD.includes('ctx.aiFurniture.open()'), 'modul otwiera dialog AI mebel');
  assert.ok(APP.includes("import { initS404UX } from './js/s404-ux.js'"), 'app.js importuje modul S404');
  assert.ok(APP.includes('initS404UX({ aiFurniture })'), 'app.js inicjalizuje modul S404');
  // nadal dziala wejscie w Szablonach (stary test S369)
  assert.ok(HTML.includes('id="btn-ai-furniture"'), 'kafelek w Szablonach zostaje');
});

test('S404: AI mebel bez klucza — formularz briefu (W/H/D, polki, drzwi, szuflady, wneka) widoczny na start', () => {
  assert.ok(AI.includes('let offlineFormOpen = true'), 'formularz domyslnie otwarty');
  assert.ok(AI.includes('offlineFormOpen = true; // S404: przy kazdym otwarciu'), 'open() pokazuje formularz');
  assert.ok(/function reset\(\) \{[\s\S]*?offlineFormOpen = true;/.test(AI), 'reset() przywraca formularz');
  assert.ok(!/id="aif-form" class="[^"]*hidden/.test(HTML), 'sekcja formularza nie jest ukryta w HTML');
  assert.ok(HTML.includes('id="aif-no-key"') && HTML.includes('data-i18n="aiF.noKeyTitle"'), 'wyrazny komunikat trybu bez klucza');
  assert.ok(i18n.tIn('aiF.noKeyHint', 'pl').includes('wymaga klucza API'), 'PL: pelne AI wymaga klucza');
  assert.ok(i18n.tIn('aiF.noKeyHint', 'en').includes('requires an API key'), 'EN: pelne AI wymaga klucza');
  for (const id of ['aif-f-w', 'aif-f-h', 'aif-f-d', 'aif-f-shelves', 'aif-f-doors', 'aif-f-drawers', 'aif-alc-w', 'aif-alc-h', 'aif-alc-d']) {
    assert.ok(aiForm.includes('id="' + id + '"'), 'formularz briefu zawiera ' + id);
  }
  assert.ok(aiForm.includes('id="aif-form-build"'), 'przycisk budowy z formularza');
  assert.ok(i18n.tIn('aiF.formTitle', 'pl').toLowerCase().includes('brief'), 'PL tytul formularza (S564: bez duplikatu „Tryb bez klucza API”)');
  assert.ok(i18n.tIn('aiF.formTitle', 'en').toLowerCase().includes('brief'), 'EN tytul formularza (S564: no duplicate “No API key”)');
  assert.ok(i18n.tIn('aiF.needKey', 'pl').includes('klucza'), 'PL komunikat bledu czytelny');
  assert.ok(i18n.tIn('aiF.needKey', 'en').includes('key'), 'EN komunikat bledu czytelny');
});

test('S404: intro w 1 ekranie — 3 karty (Projektuj / Szablon / AI mebel), bez legendy i profilu', () => {
  assert.equal((intro.match(/class="start-card"/g) || []).length, 3, 'dokladnie 3 karty startowe');
  for (const id of ['btn-start-projektuj', 'btn-start-szablon', 'btn-start-ai']) assert.ok(intro.includes('id="' + id + '"'), 'karta ' + id);
  assert.ok(!intro.includes('intro-profiles-wrap') && !intro.includes('id="intro-profiles"'), 'profil "Dla kogo" zdjety z intro (jest w menu Konto)');
  assert.ok(!intro.includes('intro.controls'), 'legenda sterowania zdjeta z intro');
  assert.ok(!intro.includes('intro.experimental'), 'notka o wersji eksperymentalnej zdjeta z intro');
  assert.ok(intro.includes('id="btn-intro-examples"'), 'Zobacz przyklady zostaje');
  assert.ok(intro.includes('id="btn-fullscreen-intro"') && intro.includes('id="btn-intro-sample"'), 'wezly legacy zostaja w DOM');
  for (const k of ['start.projektuj', 'start.projektujDesc', 'start.szablon', 'start.szablonDesc', 'start.ai', 'start.aiDesc']) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k && en && en !== k, 'i18n ' + k);
    assert.notEqual(pl, en, 'PL/EN rozne: ' + k);
  }
  assert.equal(i18n.tIn('start.projektuj', 'pl'), 'Projektuj');
  assert.equal(i18n.tIn('start.szablon', 'pl'), 'Szablon');
  assert.equal(i18n.tIn('start.ai', 'pl'), 'AI mebel');
  assert.ok(MOD.includes("$('btn-start-projektuj')") && MOD.includes("$('btn-start-szablon')") && MOD.includes("$('btn-start-ai')"), 'modul spina 3 karty');
});

test('S404: nowy empty state — czytelna karta z 3 glownymi akcjami', () => {
  assert.ok(empty.includes('class="empty-card"'), 'karta empty state');
  assert.ok(empty.includes('data-i18n="empty.title"') && empty.includes('data-i18n="empty.hint"'), 'tytul i opis');
  assert.equal((empty.match(/class="empty-act"/g) || []).length, 3, '3 glowne akcje');
  for (const id of ['btn-empty-template', 'btn-empty-ai', 'btn-empty-example']) assert.ok(empty.includes('id="' + id + '"'), 'akcja ' + id);
  for (const k of ['empty.title', 'empty.hint', 'empty.act.template', 'empty.act.ai', 'empty.act.example']) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k && en && en !== k, 'i18n ' + k);
  }
  assert.ok(s404.includes('#empty-hint .empty-card') && s404.includes('pointer-events: auto'), 'CSS: klikalna karta');
  assert.ok(s404.includes('#empty-hint .empty-act'), 'CSS: kafle akcji');
  assert.ok(MOD.includes("$('btn-empty-template')") && MOD.includes("$('btn-empty-ai')") && MOD.includes("$('btn-empty-example')"), 'modul spina 3 akcje');
});

test('S404: Warsztat — 4 grupy (Lista czesci / Rozkroj / Kontrola projektu / Paczka produkcyjna) + PDF', () => {
  const tabs = [...ws.matchAll(/data-ws-tab="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(tabs, ['parts', 'cut', 'check', 'package'], 'kolejnosc grup');
  assert.ok(!ws.includes('(BOM)') && !ws.includes('(DRC)'), 'bez nakladajacych sie skrotow w oknie');
  assert.match(i18n.tIn('ws.tab.parts', 'pl'), /Lista części/);
  assert.match(i18n.tIn('ws.tab.cut', 'pl'), /Rozkrój/);
  assert.match(i18n.tIn('ws.tab.check', 'pl'), /Kontrola projektu/);
  assert.match(i18n.tIn('ws.tab.package', 'pl'), /Paczka produkcyjna/);
  assert.ok(ws.includes('id="ws-pdf"') && ws.includes('data-ws-pdf="1"'), 'kafel PDF wprost z Warsztatu');
  assert.ok(i18n.tIn('ws.item.pdf', 'pl').includes('PDF') && i18n.tIn('ws.item.pdf', 'en').includes('PDF'), 'etykieta PDF');
  assert.ok(APP.includes("const WS_TABS = ['parts', 'cut', 'check', 'package']"), 'app.js: nowe zakladki');
assert.ok(MOD.includes('[data-ws-pdf]') && MOD.includes('window.print'), 'modul: PDF (wszystkie przyciski) otwiera liste czesci i druk');
});

test('S404: mobile — podpisy pod ikonami, skrocony tytul, naprawiona karta przykladu', () => {
  assert.ok(topbar.includes('class="m-lbl" data-i18n="mo.view"'), 'podpis Widok');
  assert.ok(topbar.includes('class="m-lbl" data-i18n="mo.render"'), 'podpis Render');
  assert.ok(topbar.includes('class="m-lbl" data-i18n="mo.more"'), 'podpis Wiecej');
  assert.ok(topbar.includes('id="btn-undo"') && topbar.includes('class="tb-label" data-i18n="btn.undoText"'), 'Cofnij ma etykiete');
  assert.ok(s404.includes('#topbar .m-lbl') && s404.includes('display: block'), 'CSS pokazuje podpisy na telefonie');
  assert.ok(s404.includes('#topbar #undo-group .tb-label'), 'CSS pokazuje Cofnij/Ponow pod ikonami');
  assert.ok(s404.includes('max-width: min(26vw, 96px) !important'), 'skrocony tytul projektu na telefonie');
  assert.ok(s404.includes('max-width: 72px !important'), 'jeszcze krotszy tytul na malych ekranach');
  for (const k of ['mo.view', 'mo.render', 'mo.more']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'i18n ' + k);
  }
  const sz = APP.slice(APP.indexOf('btn-room-kuchnia-szawlowa'), APP.indexOf('btn-room-kuchnia-szawlowa') + 700);
  assert.ok(sz.includes('kuchnia-szawlowa.png'), 'karta kuchni szawlowej ma miniature');
  assert.ok(sz.includes('data-fallback="icons/rooms/kuchnia.png"'), 'fallback obrazka');
  assert.ok(!sz.includes('loading="lazy"'), 'miniature ladujemy od razu (bez pustego placeholdera)');
  assert.ok(APP.includes('onerror="this.onerror=null;this.src=this.dataset.fallback"'), 'onerror fallback');
});

test('S404: limity, CSS i parytet i18n', () => {
  assert.ok(APP.split(/\r?\n/).length < 5400, 'app.js < 5400 linii');
  assert.ok(MOD.split(/\r?\n/).length < 120, 'modul S404 maly');
  let depth = 0;
  for (const ch of s404) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy S404');
  const tops = s404.split('\n').filter((l) => /^[^ @\/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'S404: tylko @media na najwyzszym poziomie');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet PL/EN: ' + JSON.stringify({ pl: par.missingInPl, en: par.missingInEn }));
});
