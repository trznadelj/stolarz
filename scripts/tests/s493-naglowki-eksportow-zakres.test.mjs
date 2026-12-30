// S493 (dev meble, lista-realizacji C8+C9):
// C8: ostrzeżenie przed eksportem oferty/CSV/BOM przy zakresie != cały projekt (ujednolicone z S477) + rename „Wycena ze zdjęcia” → „Szacunek ze zdjęcia”.
// C9: nagłówek eksportów CSV/HTML lista części i oferta — firma (z danych oferty), data/wersja, „Dokument informacyjny — lista elementów do wyceny”
//     i wybór klient/warsztat (klient: terminy tłumaczone, bez marży).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function makeProject() {
  resetStorage();
  resetStore(store);
  i18n.setLang('pl');
  store.state.name = 'Projekt S493';
  const gid = store.newId('g');
  const p1 = store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: 'm-white18', edgeBanding: { top: true, bottom: true, left: true, right: true } });
  const p2 = store.newPanel({ name: 'Półka', width: 520, height: 480, thickness: 18, materialId: 'm-white18', edgeBanding: { bottom: true } });
  p1.groupId = gid; p2.groupId = gid;
  store.state.elements = [p1, p2];
  store.state.groups = [{ id: gid, name: 'Szafka', memberIds: [p1.id, p2.id] }];
  return { gid, p1, p2 };
}
const DOC_OPTS = { company: 'Firma Testowa', contractor: 'Firma Testowa', date: '2026-12-28', version: '3', project: 'Projekt S493', client: 'Anna' };

test('S493 (1): C8 — nazwa „Szacunek ze zdjęcia” zamiast „Wycena ze zdjęcia” (PL/EN, UI)', () => {
  i18n.setLang('pl');
  for (const k of ['pq.menu', 'pq.title']) {
    const v = i18n.t(k);
    assert.ok(/Szacunek ze zdjęcia/.test(v), 'PL ' + k + ': ' + v);
    assert.equal(/Wycena ze zdjęcia/.test(v), false, 'PL ' + k + ' bez starej nazwy');
  }
  assert.ok(/szacunku ze zdjęcia/.test(i18n.t('pq.loadError')), 'PL pq.loadError: ' + i18n.t('pq.loadError'));
  assert.ok(/„Szacunek ze zdjęcia”/.test(i18n.t('ad.apiHint')), 'PL ad.apiHint: ' + i18n.t('ad.apiHint'));
  i18n.setLang('en');
  for (const k of ['pq.menu', 'pq.title']) {
    const v = i18n.t(k);
    assert.ok(/Estimate from photo/.test(v), 'EN ' + k + ': ' + v);
    assert.equal(/Quote from photo/.test(v), false, 'EN ' + k + ' bez starej nazwy');
  }
  assert.ok(/photo estimate/.test(i18n.t('pq.loadError')), 'EN pq.loadError');
  assert.ok(/Estimate from photo/.test(i18n.t('ad.apiHint')), 'EN ad.apiHint');
  i18n.setLang('pl');
  // UI: index.html — przycisk, tytuł, podpowiedzi bez „Wycena ze zdjęcia”
  const html = read('public/index.html');
  assert.ok(/id="btn-photo-quote"[^>]*>[\s\S]{0,120}Szacunek ze zdjęcia/.test(html), 'index: przycisk „Szacunek ze zdjęcia”');
  assert.ok(/id="pq-title"[^>]*>[^<]*Szacunek ze zdjęcia/.test(html), 'index: tytuł okna „Szacunek ze zdjęcia”');
  assert.equal(/Wycena ze zdjęcia/.test(html), false, 'index: brak starej nazwy „Wycena ze zdjęcia”');
  assert.equal(/Wycena ze zdjęcia/.test(read('public/js/i18n.js')), false, 'i18n: brak starej nazwy „Wycena ze zdjęcia”');
  assert.ok(html.includes('data-i18n="pq.menu"') && html.includes('data-i18n="pq.title"'), 'index: klucze i18n pq.menu/pq.title');
});

test('S493 (2): C8 — ostrzeżenie przed eksportem oferty/CSV/BOM przy zakresie != cały projekt (ujednolicone)', () => {
  makeProject();
  const app = readAppSrc();
  const guard = "if (!info.whole && typeof confirm === 'function' && !confirm(i18n.t('offer.scopeWarn'))) return;";
  const count = app.split(guard).length - 1;
  assert.ok(count >= 6, 'ten sam guard confirm(scopeWarn) w eksportach (oferta, BOM copy/csv, quote csv, supplier html/csv, shop csv): ' + count);
  // konkretne handlery mają guard przed eksportem
  const blocks = {
    'bom-copy': "$('bom-copy').onclick",
    'bom-csv': "$('bom-csv').onclick",
    'quote-csv': "if ($('quote-csv')) $('quote-csv').onclick",
    'supplier-html': "if ($('btn-supplier-order')) $('btn-supplier-order').onclick",
    'supplier-csv': "if ($('btn-supplier-csv')) $('btn-supplier-csv').onclick",
    'shop-csv': "if ($('shop-csv')) $('shop-csv').onclick",
    'offer': "if ($('bom-offer')) $('bom-offer').onclick"
  };
  for (const [name, start] of Object.entries(blocks)) {
    const idx = app.indexOf(start);
    assert.ok(idx >= 0, 'handler ' + name + ' istnieje');
    const chunk = app.slice(idx, idx + 900);
    assert.ok(chunk.includes(guard), name + ': guard zakresu przed eksportem');
  }
  // komunikat ujednolicony (nie mówi już tylko o „ofercie”)
  i18n.setLang('pl');
  assert.equal(/zakres oferty/.test(i18n.t('offer.scopeWarn')), false, 'PL scopeWarn: ogólny komunikat eksportu');
  assert.ok(/zakres nie obejmuje całego projektu/.test(i18n.t('offer.scopeWarn')) && /Kontynuować eksport/.test(i18n.t('offer.scopeWarn')), 'PL scopeWarn: ' + i18n.t('offer.scopeWarn'));
  i18n.setLang('en');
  assert.ok(/the scope does not cover the whole project/.test(i18n.t('offer.scopeWarn')) && /Continue exporting/.test(i18n.t('offer.scopeWarn')), 'EN scopeWarn: ' + i18n.t('offer.scopeWarn'));
  i18n.setLang('pl');
  // wybór klient/warsztat w UI i przekazanie do eksportów
  const html = read('public/index.html');
  assert.ok(html.includes('id="export-audience"'), 'index: select wyboru klient/warsztat');
  assert.ok(/<select id="export-audience">[\s\S]*value="client"[\s\S]*value="workshop"/.test(html), 'index: opcje client/workshop');
  assert.ok(html.includes('data-i18n="doc.mode.client"') && html.includes('data-i18n="doc.mode.workshop"'), 'index: i18n opcji klient/warsztat');
  assert.ok(app.includes("audience: ($('export-audience') && $('export-audience').value === 'workshop') ? 'workshop' : 'client'"), 'app: readOfferForm.audience');
  assert.ok(app.includes("if ($('export-audience')) $('export-audience').onchange") && app.includes("if ($('offer-workshop')) $('offer-workshop').onchange"), 'app: synchronizacja select ↔ checkbox');
  assert.ok(app.includes("bom.bomCSV($('bom-group').checked, scope, readOfferForm())") && app.includes("bom.bomText($('bom-group').checked, scope, readOfferForm())"), 'app: eksporty BOM dostają dane oferty i tryb');
});

test('S493 (3): C9 — nagłówek CSV lista części: firma z danych oferty, data, wersja, „Dokument informacyjny…”, przeznaczenie klient/warsztat', () => {
  makeProject();
  // workshop (PL): techniczne nagłówki kolumn bez zmian + nagłówek dokumentu
  i18n.setLang('pl');
  const csvW = bom.bomCSV(false, null, Object.assign({}, DOC_OPTS, { mode: 'workshop', number: 'OF/2026/12' }));
  const lines = csvW.split('\n');
  assert.ok(lines[0].includes(i18n.t('doc.document')) && lines[0].includes('Dokument informacyjny — lista elementów do wyceny'), 'CSV: linia dokumentu: ' + lines[0]);
  assert.ok(csvW.includes('Firma;Firma Testowa'), 'CSV: nazwa firmy z danych oferty');
  assert.ok(csvW.includes('Data;28.12.2026'), 'CSV: data');
  assert.ok(csvW.includes('Wersja;3'), 'CSV: wersja');
  assert.ok(csvW.includes('Przeznaczenie;Warsztat'), 'CSV: przeznaczenie warsztat');
  assert.ok(csvW.includes('Nr oferty;OF/2026/12'), 'CSV: nr oferty');
  assert.ok(csvW.includes('Projekt;Projekt S493'), 'CSV: projekt');
  const hdrW = lines.find((l) => l.startsWith('Ilosc;Element;'));
  assert.ok(hdrW && hdrW.includes('Masa_kg;Kod;Okleina_kolor;Okleina_szerokosc_mm'), 'CSV warsztat: techniczny nagłówek kolumn');
  assert.ok(lines.some((l) => l.includes(';Bok;')), 'CSV: wiersze płyt nadal są');
  // klient PL — terminy przetłumaczone (PL = te same czytelne nazwy), przeznaczenie Klient
  const csvC = bom.bomCSV(false, null, Object.assign({}, DOC_OPTS, { mode: 'client' }));
  assert.ok(csvC.includes('Przeznaczenie;Klient'), 'CSV klient: przeznaczenie Klient');
  const hdrC = csvC.split('\n').find((l) => l.startsWith('Ilosc;Element;'));
  assert.ok(hdrC && hdrC.includes('Masa_kg;Kod;Okleina_kolor;Okleina_szerokosc_mm'), 'CSV klient PL: polskie terminy (jak dotąd)');
  // klient EN — terminy tłumaczone na angielski, bez marży
  i18n.setLang('en');
  const csvEN = bom.bomCSV(false, null, Object.assign({}, DOC_OPTS, { mode: 'client' }));
  assert.ok(csvEN.includes('Company;Firma Testowa') && csvEN.includes('Date;28/12/2026') && csvEN.includes('Version;3') && csvEN.includes('Audience;Client'), 'CSV EN: nagłówek po angielsku');
  assert.ok(csvEN.includes('Informational document — list of items for quotation'), 'CSV EN: nota informacyjna');
  const hdrEN = csvEN.split('\n').find((l) => l.startsWith('Qty;Element;'));
  assert.ok(hdrEN && hdrEN.includes('Mass_kg;Code;Edging_colour;Edging_width_mm'), 'CSV EN klient: przetłumaczone terminy kolumn: ' + hdrEN);
  assert.equal(/Marża|Margin/.test(csvEN), false, 'CSV klient: bez marży');
  // workshop EN — techniczny nagłówek kolumn (bez tłumaczenia struktury)
  const csvWEN = bom.bomCSV(false, null, Object.assign({}, DOC_OPTS, { mode: 'workshop' }));
  assert.ok(csvWEN.split('\n').some((l) => l.startsWith('Ilosc;Element;')), 'CSV warsztat EN: techniczny nagłówek kolumn');
  assert.ok(csvWEN.includes('Audience;Workshop'), 'CSV warsztat EN: Audience Workshop');
  i18n.setLang('pl');
  // dane z localStorage (zapisane dane oferty) + domyślna wersja
  resetStorage();
  try { localStorage.setItem('stolarz_offer_party', JSON.stringify({ contractor: 'Firma Zapisana', mode: 'workshop', version: 2, client: 'Jan' })); } catch (e) {}
  const dm = bom.documentMeta(null, { date: '2026-12-28' });
  assert.equal(dm.company, 'Firma Zapisana', 'company z zapisanych danych oferty');
  assert.equal(dm.mode, 'workshop', 'mode z zapisanych danych oferty');
  assert.equal(dm.version, '2', 'wersja z zapisanych danych');
  const csvSaved = bom.bomCSV(false, null, {});
  assert.ok(csvSaved.includes('Firma;Firma Zapisana') && csvSaved.includes('Przeznaczenie;Warsztat') && csvSaved.includes('Wersja;2'), 'CSV: dane oferty z localStorage');
  resetStorage();
});

test('S493 (4): C9 — nagłówek HTML lista części i oferta: firma, data/wersja, nota informacyjna, klient/warsztat (klient bez marży)', () => {
  makeProject();
  i18n.setLang('pl');
  const htmlW = bom.bomHTML(false, null, Object.assign({}, DOC_OPTS, { mode: 'workshop' }));
  assert.ok(htmlW.includes('class="doc-head"') && htmlW.includes('data-doc-mode="workshop"') && htmlW.includes('data-doc-version="3"'), 'HTML BOM: nagłówek dokumentu z trybem i wersją');
  assert.ok(htmlW.includes('Firma Testowa') && htmlW.includes('Dokument informacyjny — lista elementów do wyceny'), 'HTML BOM: firma + nota informacyjna');
  assert.ok(htmlW.includes('28.12.2026') && htmlW.includes('Wersja') && htmlW.includes('Warsztat'), 'HTML BOM: data/wersja/przeznaczenie');
  const htmlC = bom.bomHTML(false, null, Object.assign({}, DOC_OPTS, { mode: 'client' }));
  assert.ok(htmlC.includes('data-doc-mode="client"') && htmlC.includes('Klient'), 'HTML BOM: tryb klient');
  assert.equal(/Marża|Margin/.test(htmlC), false, 'HTML BOM klient: bez marży');
  i18n.setLang('en');
  const htmlEN = bom.bomHTML(false, null, Object.assign({}, DOC_OPTS, { mode: 'client' }));
  assert.ok(htmlEN.includes('Company') && htmlEN.includes('Firma Testowa') && htmlEN.includes('Informational document — list of items for quotation'), 'HTML BOM EN: nagłówek po angielsku');
  assert.ok(htmlEN.includes('Audience') && htmlEN.includes('Client'), 'HTML BOM EN: Audience Client');
  i18n.setLang('pl');
  // TEKST (kopiowanie) też ma nagłówek
  const txt = bom.bomText(false, null, Object.assign({}, DOC_OPTS, { mode: 'client' }));
  assert.ok(txt.includes('Dokument informacyjny — lista elementów do wyceny') && txt.includes('Firma Testowa') && txt.includes('Wersja: 3'), 'tekst BOM: nagłówek dokumentu');
  // OFERTA: firma z danych oferty, data/wersja, nota, przeznaczenie; klient bez marży, warsztat z marżą
  const offerC = bom.offerHTML({ scope: null, contractor: 'Firma Testowa', client: 'Anna', date: '2026-12-28', version: '3', mode: 'client', number: 'OF/1' });
  assert.ok(offerC.includes('class="doc-head"') && offerC.includes('data-doc-mode="client"') && offerC.includes('data-doc-version="3"'), 'oferta: nagłówek dokumentu');
  assert.ok(offerC.includes('Firma Testowa') && offerC.includes('Dokument informacyjny — lista elementów do wyceny'), 'oferta: firma + nota informacyjna');
  assert.ok(offerC.includes('Klient') && offerC.includes('Wersja'), 'oferta: przeznaczenie Klient + wersja');
  assert.ok(offerC.includes('28.12.2026'), 'oferta: data');
  assert.ok(!offerC.includes(i18n.t('price.margin')), 'oferta klient: bez marży');
  assert.ok(!offerC.includes(i18n.t('offer.materials')) && !offerC.includes(i18n.t('offer.labor') + ' ('), 'oferta klient: bez rozbicia kosztów');
  const offerW = bom.offerHTML({ scope: null, contractor: 'Firma Testowa', client: 'Anna', date: '2026-12-28', version: '3', mode: 'workshop' });
  assert.ok(offerW.includes('data-doc-mode="workshop"') && offerW.includes('Warsztat'), 'oferta warsztat: nagłówek przeznaczenia');
  assert.ok(offerW.includes(i18n.t('price.margin')), 'oferta warsztat: marża widoczna');
  // EN oferta klient: terminy tłumaczone
  i18n.setLang('en');
  const offerEN = bom.offerHTML({ scope: null, contractor: 'Firma Testowa', date: '2026-12-28', version: '3', mode: 'client' });
  assert.ok(offerEN.includes('Informational document — list of items for quotation') && offerEN.includes('Audience') && offerEN.includes('Client'), 'oferta EN: nota/przeznaczenie po angielsku');
  assert.ok(!/Marża|Margin/.test(offerEN), 'oferta EN klient: bez marży');
  i18n.setLang('pl');
  // i18n doc.* PL/EN + parytet
  const keys = ['doc.infoNote', 'doc.document', 'doc.company', 'doc.noCompany', 'doc.date', 'doc.version', 'doc.audience', 'doc.mode.client', 'doc.mode.workshop', 'doc.project', 'doc.col.qty', 'doc.col.element', 'doc.col.name', 'doc.col.furniture', 'doc.col.width', 'doc.col.height', 'doc.col.thickness', 'doc.col.material', 'doc.col.grain', 'doc.col.edges', 'doc.col.poly', 'doc.col.polyVerts', 'doc.col.area', 'doc.col.mass', 'doc.col.code', 'doc.col.edgeColor', 'doc.col.edgeWidth', 'doc.col.elIds', 'doc.col.itemNos', 'doc.col.codes'];
  i18n.setLang('pl'); const pl = keys.map((k) => i18n.t(k));
  i18n.setLang('en'); const en = keys.map((k) => i18n.t(k));
  keys.forEach((k, idx) => {
    assert.notEqual(pl[idx], k, 'PL: ' + k);
    assert.notEqual(en[idx], k, 'EN: ' + k);
    if (['doc.col.element', 'doc.col.material', 'doc.col.elIds'].indexOf(k) < 0) assert.notEqual(pl[idx], en[idx], 'PL/EN różne: ' + k);
  });
  assert.equal(pl[0], 'Dokument informacyjny — lista elementów do wyceny', 'PL nota informacyjna');
  assert.ok(/Dokument informacyjny/.test(pl[0]) && /list of items/.test(en[0]), 'nota PL/EN');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  i18n.setLang('pl');
});
