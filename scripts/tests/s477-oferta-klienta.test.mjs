// S477 (persona klient — lista-realizacji C4/C6): kompletna oferta do druku.
// 1) TRYB KLIENTA (domyślny): bez marży, stawki h i rozbicia kosztów; pozycje „Nazwa — 1 kpl — cena”; struktura tylko w trybie warsztatu.
// 2) Komplet: numer (projekt+data), termin dostawy/montażu, zadatek %, ważna do (data), dane firmy (NIP/telefon), linia „Akceptuję: data/podpis”, checkbox „Z montażem”.
// 3) Zakres: „Zakres: cały projekt — N mebli” / „Bez robocizny (DIY)” + ostrzeżenie przed eksportem, gdy zakres != cały projekt.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as pricing from '../../public/js/pricing.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function makeState() {
  resetStorage();
  resetStore(store);
  pricing.resetPriceOverrides();
  bom.setPricingSettings(25, 23, 0);
  i18n.setLang('pl');
  store.state.name = 'Zabudowa kuchenna';
  const g1 = store.newId('g');
  const g2 = store.newId('g');
  const p1 = store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: 'm-white18', edgeBanding: { top: true, bottom: true, left: true, right: true } });
  const d1 = store.newDoor({ name: 'Front', width: 500, height: 700, thickness: 18, hingeCount: 2, hingeModel: 'blum-clip', handleModel: 'bar-128-black' });
  const p2 = store.newPanel({ name: 'Półka', width: 560, height: 500, thickness: 18, materialId: 'm-white18', edgeBanding: { top: true, bottom: true, left: true, right: true } });
  p1.groupId = g1; d1.groupId = g1; p2.groupId = g2;
  store.state.elements = [p1, d1, p2];
  store.state.groups = [
    { id: g1, name: 'Zabudowa kuchenna', memberIds: [p1.id, d1.id] },
    { id: g2, name: 'Komoda', memberIds: [p2.id] }
  ];
  store.state.hardware = [];
  return { g1, g2, p1, d1, p2 };
}

test('S477 (1): TRYB KLIENTA (domyślny) — ukrywa marżę, stawkę h i rozbicie kosztów; pozycje „Nazwa — 1 kpl — cena”', () => {
  makeState();
  const html = bom.offerHTML({ scope: null, client: 'Anna Nowak', contractor: 'Firma Stolarska', nip: '1234567890', phone: '600 100 200' });
  // UKRYTE: marża, materiały/okucia/robocizna, stawka h, rozbicie robocizny, koszt bezpośredni
  assert.ok(!html.includes(i18n.t('price.margin')), 'brak marży w ofercie dla klienta');
  assert.ok(!/Marża|Margin/.test(html), 'brak słowa marża');
  assert.ok(!html.includes(i18n.t('offer.materials')) && !html.includes(i18n.t('offer.fittings')), 'brak rozbicia materiały/okucia');
  assert.ok(!html.includes(i18n.t('offer.labor') + ' ('), 'brak wiersza Robocizna (h)');
  assert.ok(!html.includes(i18n.t('price.labor.edge')) && !html.includes(i18n.t('price.labor.cut')), 'brak rozbicia robocizny (h × zł)');
  assert.ok(!/× \d+(\.\d+)? zł/.test(html), 'brak stawek godzinowych „× zł”');
  assert.ok(!html.includes(i18n.t('price.direct')), 'brak kosztu bezpośredniego');
  assert.ok(!html.includes(' h</td>') && !/\d+(\.\d+)? h/.test(html), 'brak godzin w ofercie klienta');
  // POZYCJE: meble jako „1 kpl — cena” (nazwa, ilość, jednostka, kwota)
  assert.ok(html.includes(i18n.t('offer.items')), 'sekcja pozycji oferty');
  assert.ok(html.includes('Zabudowa kuchenna') && html.includes('Komoda'), 'nazwy mebli jako pozycje');
  assert.ok(html.includes('>' + i18n.t('offer.unitSet') + '<'), 'jednostka kpl');
  const p = bom.pricingTotals(null);
  const items = bom.offerItems(null, p);
  assert.equal(items.length, 2, '2 meble = 2 pozycje (+ wspólne, jeśli są)');
  assert.ok(items.every((it) => it.qty === 1 && it.unit === i18n.t('offer.unitSet')), 'każda pozycja: 1 kpl');
  assert.ok(items.every((it) => it.amount > 0), 'każda pozycja ma cenę');
  const sum = items.reduce((s, it) => s + it.amount, 0);
  assert.ok(Math.abs(sum - p.gross) < 0.02, 'suma pozycji = cena brutto oferty (' + sum + ' vs ' + p.gross + ')');
  // Dozwolone sumy: netto / VAT / brutto (bez marży i kosztów)
  assert.ok(html.includes(i18n.t('offer.net')) && html.includes(i18n.t('offer.vat')) && html.includes(i18n.t('offer.gross')), 'podsumowanie netto/VAT/brutto');
});

test('S477 (2): kompletna oferta — numer, termin, zadatek, ważna do, dane firmy, akceptacja, montaż', () => {
  makeState();
  const html = bom.offerHTML({
    scope: null, mode: 'client', client: 'Anna Nowak', contractor: 'Firma Stolarska', nip: '1234567890', phone: '600 100 200',
    date: '2026-12-28', deliveryDate: '2027-01-20', validUntil: '2027-01-11', depositPct: 30, withInstall: true
  });
  const p = bom.pricingTotals(null);
  // Numer (projekt + data)
  assert.ok(html.includes(i18n.t('offer.number')), 'pole Nr oferty');
  assert.equal(bom.offerNumber('Zabudowa kuchenna', '2026-12-28'), 'OF-20261228-Zabudowa-kuchenna', 'numer = projekt + data');
  assert.ok(html.includes('OF-20261228-Zabudowa-kuchenna'), 'numer oferty w dokumencie');
  // Termin dostawy/montażu i ważność jako daty
  assert.ok(html.includes(i18n.t('offer.delivery')) && html.includes(i18n.t('offer.toAgree')) === false, 'termin dostawy/montażu');
  assert.ok(html.includes('20.01.2027'), 'data dostawy/montażu (PL)');
  assert.ok(html.includes(i18n.t('offer.validUntil')) && html.includes('11.01.2027'), 'ważna do jako data');
  // Data oferty
  assert.ok(html.includes('28.12.2026'), 'data oferty');
  // Zadatek % i kwota
  const dep = Math.round(p.gross * 30 / 100 * 100) / 100;
  assert.ok(html.includes(i18n.t('offer.deposit')) && html.includes('(30%)'), 'zadatek %');
  assert.ok(html.includes((Math.round(dep * 100) / 100).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' zł'), 'kwota zadatku');
  // Dane firmy
  assert.ok(html.includes('Firma Stolarska') && html.includes(i18n.t('offer.nip')) && html.includes('1234567890'), 'firma + NIP');
  assert.ok(html.includes(i18n.t('offer.phone')) && html.includes('600 100 200'), 'telefon');
  // Akceptacja: data/podpis
  assert.ok(html.includes(i18n.t('offer.accept') + ':'), 'linia Akceptuję:');
  assert.ok(html.includes(i18n.t('offer.acceptDate')) && html.includes(i18n.t('offer.acceptSign')), 'data i podpis w linii akceptacji');
  // Montaż
  assert.ok(html.includes(i18n.t('offer.withInstall')) && html.includes(i18n.t('offer.installYes')), 'z montażem (w cenie)');
  const noInst = bom.offerHTML({ scope: null, date: '2026-12-28', withInstall: false });
  assert.ok(noInst.includes(i18n.t('offer.installNo')), 'bez montażu, gdy checkbox odznaczony');
  // Domyślna ważność = data oferty + 14 dni; brak terminu = „do ustalenia”
  const def = bom.offerHTML({ scope: null, date: '2026-12-28' });
  assert.ok(def.includes('11.01.2027'), 'domyślna ważność +14 dni');
  assert.ok(def.includes(i18n.t('offer.toAgree')), 'brak terminu → do ustalenia');
  // EN: komplet etykiet też działa
  i18n.setLang('en');
  const en = bom.offerHTML({ scope: null, client: 'Anna', contractor: 'Firm', nip: '123', phone: '600', date: '2026-12-28', deliveryDate: '2027-01-20', depositPct: 30, withInstall: true });
  assert.ok(en.includes('Offer no.') && en.includes('Valid until') && en.includes('Accepted') && en.includes('with installation'), 'EN: komplet oferty');
  i18n.setLang('pl');
});

test('S477 (3): zakres oferty — „cały projekt — N mebli” / „Bez robocizny (DIY)” / zaznaczenie + ostrzeżenie przed eksportem', () => {
  const { g1, p1, d1 } = makeState();
  const info = bom.offerScopeInfo(null, { labor: true });
  assert.equal(info.whole, true); assert.equal(info.furnitureCount, 2);
  assert.equal(bom.offerScopeText(info), 'Zakres: cały projekt — 2 meble');
  const html = bom.offerHTML({ scope: null });
  assert.ok(html.includes('Zakres: cały projekt — 2 meble'), 'linia zakresu na ofercie');
  // DIY: dopisek „Bez robocizny (DIY)” i brak robocizny w cenie
  const infoDiy = bom.offerScopeInfo(null, { labor: false });
  const txtDiy = bom.offerScopeText(infoDiy);
  assert.ok(txtDiy.includes('Zakres: cały projekt — 2 meble') && txtDiy.includes('Bez robocizny (DIY)'), 'zakres + DIY: ' + txtDiy);
  const htmlDiy = bom.offerHTML({ scope: null, labor: false });
  assert.ok(htmlDiy.includes(i18n.t('offer.scopeNoLabor')), 'oferta DIY zawiera „Bez robocizny (DIY)”');
  assert.ok(bom.pricingTotals(null, { labor: false }).gross < bom.pricingTotals(null, { labor: true }).gross, 'DIY tańsze');
  // Zaznaczenie (nie cały projekt): 1 mebel, whole=false, ostrzeżenie
  const selIds = [p1.id, d1.id];
  const infoSel = bom.offerScopeInfo(selIds, { labor: true });
  assert.equal(infoSel.whole, false, 'zaznaczenie != cały projekt');
  assert.equal(infoSel.furnitureCount, 1);
  assert.equal(bom.offerScopeText(infoSel), 'Zakres: zaznaczenie — 1 mebel');
  const htmlSel = bom.offerHTML({ scope: selIds });
  assert.ok(htmlSel.includes('Zakres: zaznaczenie — 1 mebel'), 'oferta dla zaznaczenia');
  // 1 mebel w całym projekcie → „1 mebel” (poprawna odmiana)
  store.state.elements = [p1, d1];
  store.state.groups = [{ id: g1, name: 'Zabudowa kuchenna', memberIds: [p1.id, d1.id] }];
  assert.equal(bom.offerScopeText(bom.offerScopeInfo(null, { labor: true })), 'Zakres: cały projekt — 1 mebel');
  // EN
  i18n.setLang('en');
  assert.ok(bom.offerScopeText(bom.offerScopeInfo(null, { labor: true })).includes('Scope: whole project — 1 item'));
  i18n.setLang('pl');
});

test('S477 (4): tryb warsztatu (przełącznik „Dla warsztatu”) — pełna struktura kosztów; UI i i18n', () => {
  makeState();
  bom.setPricingSettings(25, 23, 10);
  const cli = bom.offerHTML({ scope: null });
  assert.ok(!cli.includes(i18n.t('price.margin')), 'klient: bez marży');
  const wks = bom.offerHTML({ scope: null, mode: 'workshop' });
  assert.ok(wks.includes(i18n.t('offer.materials')) && wks.includes(i18n.t('offer.fittings')), 'warsztat: materiały/okucia');
  assert.ok(wks.includes(i18n.t('offer.labor') + ' ('), 'warsztat: robocizna w godzinach');
  assert.ok(wks.includes(i18n.t('price.labor.edge')) && /× \d+(\.\d+)? zł/.test(wks), 'warsztat: rozbicie h × zł');
  assert.ok(wks.includes(i18n.t('price.margin')) && wks.includes('(25%)'), 'warsztat: marża');
  assert.ok(wks.includes(i18n.t('offer.discount')) && wks.includes('(10%)'), 'warsztat: rabat');
  assert.ok(wks.includes(i18n.t('offer.accept')) && wks.includes('OF-'), 'warsztat: też pełna oferta (numer, akceptacja)');
  bom.setPricingSettings(25, 23, 0);

  // UI: panel Wycena — przełącznik trybu, pola kompletnej oferty, podgląd zakresu, ostrzeżenie przed eksportem
  const html = read('public/index.html');
  for (const id of ['offer-client', 'offer-contractor', 'offer-nip', 'offer-phone', 'offer-number', 'offer-delivery', 'offer-deposit', 'offer-valid', 'offer-install', 'offer-workshop', 'offer-mode-info', 'offer-scope-info']) {
    assert.ok(html.includes('id="' + id + '"'), 'index.html: #' + id);
  }
  assert.ok(html.includes('data-i18n="offer.forWorkshop"'), 'etykieta przełącznika „Dla warsztatu”');
  assert.ok(html.includes('data-i18n="offer.withInstall"'), 'checkbox „Z montażem”');
  const app = readAppSrc();
  assert.ok(app.includes('const readOfferForm = () =>'), 'app.js: odczyt pól oferty');
  assert.ok(app.includes("mode: ($('offer-workshop') && $('offer-workshop').checked) ? 'workshop' : 'client'"), 'app.js: tryb klient/warsztat z przełącznika');
  assert.ok(app.includes('bom.offerScopeInfo(scope, { labor: quote.isLaborOn() })'), 'app.js: zakres oferty w eksporcie');
  assert.ok(/if \(!info\.whole && typeof confirm === 'function' && !confirm\(i18n\.t\('offer\.scopeWarn'\)\)\) return;/.test(app), 'app.js: ostrzeżenie przed eksportem, gdy zakres != cały projekt');
  assert.ok(app.includes('updateOfferScopeInfo();'), 'app.js: podgląd zakresu odświeżany w renderBOM');
  assert.ok(app.includes("localStorage.setItem('stolarz_offer_party', JSON.stringify(form))"), 'app.js: zapis kompletu pól oferty');

  // i18n PL/EN nowych kluczy + parytet
  const keys = ['offer.number', 'offer.nip', 'offer.phone', 'offer.validUntil', 'offer.delivery', 'offer.toAgree', 'offer.deposit', 'offer.withInstall', 'offer.installYes', 'offer.installNo', 'offer.items', 'offer.unitSet', 'offer.common', 'offer.general', 'offer.scopeWhole', 'offer.scopeSelection', 'offer.scopeNoLabor', 'offer.scopeWarn', 'offer.furnOne', 'offer.furnTwo', 'offer.furnMany', 'offer.accept', 'offer.acceptDate', 'offer.acceptSign', 'offer.forWorkshop', 'offer.modeClient', 'offer.modeWorkshop'];
  i18n.setLang('pl'); const pl = keys.map((k) => i18n.t(k));
  i18n.setLang('en'); const en = keys.map((k) => i18n.t(k));
  keys.forEach((k, idx) => {
    assert.notEqual(pl[idx], k, 'PL: ' + k);
    assert.notEqual(en[idx], k, 'EN: ' + k);
    if (k !== 'offer.nip') assert.notEqual(pl[idx], en[idx], 'PL/EN różne: ' + k);
  });
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  i18n.setLang('pl');
});
