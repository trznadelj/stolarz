import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import {
  validateOrderForm, buildOrderPayload, isBackendAvailable, refreshOrderButton,
  setOrderButtonVisible, submitOrder, isValidPhone, isValidEmail, HEALTH_TIMEOUT_MS, MAX_NOTES
} from '../../public/js/order-form.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INDEX = path.resolve(HERE, '../../public/index.html');
const MODULE = path.resolve(HERE, '../../public/js/order-form.js');

function validValues() {
  return {
    name: 'Anna Nowak',
    phone: '+48 600 123 456',
    email: 'anna@example.com',
    city: 'Kraków',
    deadline: 'czerwiec 2027',
    budget: '20 000 zł',
    notes: 'Wysoka zabudowa, biały mat.',
    consent: true
  };
}

function fakeButton(hidden = true) {
  const set = new Set(hidden ? ['hidden'] : []);
  return {
    classes: set,
    classList: {
      toggle(c, force) {
        if (force === undefined) { if (set.has(c)) set.delete(c); else set.add(c); }
        else if (force) set.add(c);
        else set.delete(c);
      },
      contains(c) { return set.has(c); }
    }
  };
}

function jsonRes(status, obj) {
  return { ok: status >= 200 && status < 300, status, json: async () => obj };
}

function mockFetch(handler) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init: init || {} });
    return handler(url, init || {}, calls.length);
  };
  fn.calls = calls;
  return fn;
}

test('order-form: walidacja — wymagane imię, kontakt, miasto, zgoda', () => {
  const empty = validateOrderForm({});
  assert.equal(empty.ok, false);
  assert.equal(empty.errors.name, 'order.err.name');
  assert.equal(empty.errors.contact, 'order.err.contact');
  assert.equal(empty.errors.city, 'order.err.city');
  assert.equal(empty.errors.consent, 'order.err.consent');
  assert.equal(empty.errors.phone, undefined);
  assert.equal(empty.errors.email, undefined);

  const ok = validateOrderForm(validValues());
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.errors, {});

  // spacje w imieniu / mieście nie przechodzą
  const spaces = validateOrderForm({ name: '   ', phone: '600123456', city: '  ', consent: true });
  assert.equal(spaces.ok, false);
  assert.ok(spaces.errors.name && spaces.errors.city);

  // telefon OR e-mail: sam telefon
  const phoneOnly = validValues();
  phoneOnly.email = '';
  assert.equal(validateOrderForm(phoneOnly).ok, true);
  // sam e-mail
  const emailOnly = validValues();
  emailOnly.phone = '';
  assert.equal(validateOrderForm(emailOnly).ok, true);

  // zły telefon / zły e-mail
  const badPhone = validValues();
  badPhone.phone = '123';
  const rp = validateOrderForm(badPhone);
  assert.equal(rp.ok, false);
  assert.equal(rp.errors.phone, 'order.err.phone');
  const badEmail = validValues();
  badEmail.email = 'anna@example';
  const re = validateOrderForm(badEmail);
  assert.equal(re.ok, false);
  assert.equal(re.errors.email, 'order.err.email');
  const badBoth = validValues();
  badBoth.phone = 'abc';
  badBoth.email = 'x';
  const rb = validateOrderForm(badBoth);
  assert.equal(rb.errors.phone, 'order.err.phone');
  assert.equal(rb.errors.email, 'order.err.email');

  // zgoda musi być boolean true
  const noConsent = validValues();
  noConsent.consent = false;
  assert.equal(validateOrderForm(noConsent).errors.consent, 'order.err.consent');
  const strConsent = validValues();
  strConsent.consent = 'true';
  assert.equal(validateOrderForm(strConsent).errors.consent, 'order.err.consent');
});

test('order-form: isValidPhone / isValidEmail', () => {
  assert.equal(isValidPhone('+48 600 123 456'), true);
  assert.equal(isValidPhone('600-123-456'), true);
  assert.equal(isValidPhone('(22) 123 45 67'), true);
  assert.equal(isValidPhone('123456'), false);
  assert.equal(isValidPhone('1234567890123456'), false);
  assert.equal(isValidPhone('600 123 abc'), false);
  assert.equal(isValidPhone(''), false);
  assert.equal(isValidEmail('anna@example.com'), true);
  assert.equal(isValidEmail('a.b+c@sub.domain.pl'), true);
  assert.equal(isValidEmail('anna@example'), false);
  assert.equal(isValidEmail('anna example.com'), false);
  assert.equal(isValidEmail(''), false);
});

test('order-form: buildOrderPayload — trim, opcjonalne tylko gdy podane, consent true, lang', () => {
  const project = { version: 1, name: 'Kuchnia', elements: [{ id: 'e1' }] };
  const v = validValues();
  v.name = '  Anna Nowak  ';
  v.phone = ' 600 123 456 ';
  const p = buildOrderPayload(v, { project, lang: 'en' });
  assert.deepEqual(p.project, project);
  assert.equal(p.consent, true);
  assert.equal(p.lang, 'en');
  assert.equal(p.source, 'stolarz-web');
  assert.equal(p.contact.name, 'Anna Nowak');
  assert.equal(p.contact.phone, '600 123 456');
  assert.equal(p.contact.email, 'anna@example.com');
  assert.equal(p.contact.city, 'Kraków');
  assert.equal(p.contact.deadline, 'czerwiec 2027');
  assert.equal(p.contact.budget, '20 000 zł');
  assert.equal(p.contact.notes, 'Wysoka zabudowa, biały mat.');

  const minimal = { name: 'Jan', phone: '', email: 'jan@example.com', city: 'Gdańsk', deadline: '', budget: '', notes: '', consent: true };
  const p2 = buildOrderPayload(minimal, { project, lang: 'de' });
  assert.equal(p2.lang, 'pl');
  assert.equal(p2.contact.phone, '');
  assert.equal('deadline' in p2.contact, false);
  assert.equal('budget' in p2.contact, false);
  assert.equal('notes' in p2.contact, false);

  const long = validValues();
  long.notes = 'x'.repeat(MAX_NOTES + 50);
  const p3 = buildOrderPayload(long, { project });
  assert.equal(p3.contact.notes.length, MAX_NOTES);
});

test('order-form: health — wykrywanie backendu (ok / 404 / HTML / zły service / sieć / timeout)', async () => {
  const healthOk = { ok: true, service: 'stolarz-orders', version: '1.0.0' };
  const f1 = mockFetch(() => jsonRes(200, healthOk));
  assert.equal(await isBackendAvailable(f1), true);
  assert.equal(f1.calls.length, 1);
  assert.equal(f1.calls[0].url, '/api/health');
  assert.equal(f1.calls[0].init.method, 'GET');
  assert.ok(f1.calls[0].init.signal, 'brak AbortSignal (timeout 2 s)');
  assert.equal(HEALTH_TIMEOUT_MS, 2000);

  // Cloudflare: 404
  assert.equal(await isBackendAvailable(mockFetch(() => jsonRes(404, { error: 'not_found' }))), false);
  // Cloudflare SPA fallback: 200 + HTML (json() rzuca)
  assert.equal(await isBackendAvailable(mockFetch(() => ({ ok: true, status: 200, json: async () => { throw new Error('Unexpected token <'); } }))), false);
  // 200, ale to nie nasz backend
  assert.equal(await isBackendAvailable(mockFetch(() => jsonRes(200, { ok: false }))), false);
  assert.equal(await isBackendAvailable(mockFetch(() => jsonRes(200, { ok: true, service: 'inny' }))), false);
  // błąd sieci
  assert.equal(await isBackendAvailable(mockFetch(() => { throw new Error('network'); })), false);
  // timeout: fetch wisi aż do abortu
  let aborted = false;
  const hang = (url, init) => new Promise((resolve, reject) => {
    if (init.signal) init.signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); });
  });
  const t0 = Date.now();
  const avail = await isBackendAvailable(hang, { timeoutMs: 40 });
  assert.equal(avail, false);
  assert.equal(aborted, true);
  assert.ok(Date.now() - t0 < 1500, 'timeout nie zadziałał');
});

test('order-form: przycisk widoczny tylko gdy /api/health OK (ukrywalny/odkrywalny)', async () => {
  const btn = fakeButton(true);
  setOrderButtonVisible(btn, true);
  assert.equal(btn.classList.contains('hidden'), false);
  setOrderButtonVisible(btn, false);
  assert.equal(btn.classList.contains('hidden'), true);

  const b1 = fakeButton(true);
  assert.equal(await refreshOrderButton(b1, mockFetch(() => jsonRes(200, { ok: true, service: 'stolarz-orders' }))), true);
  assert.equal(b1.classList.contains('hidden'), false);

  const b2 = fakeButton(false);
  assert.equal(await refreshOrderButton(b2, mockFetch(() => jsonRes(404, { error: 'not_found' }))), false);
  assert.equal(b2.classList.contains('hidden'), true);

  const b3 = fakeButton(true);
  assert.equal(await refreshOrderButton(b3, mockFetch(() => ({ ok: true, status: 200, json: async () => { throw new Error('html'); } }))), false);
  assert.equal(b3.classList.contains('hidden'), true);
});

test('order-form: submitOrder — POST body, sukces 201 i błędy', async () => {
  const payload = buildOrderPayload(validValues(), { project: { version: 1, name: 'Kuchnia', elements: [] }, lang: 'pl' });
  const f = mockFetch(() => jsonRes(201, { id: 7, number: 'R-2026-0007', status: 'new' }));
  const r = await submitOrder(payload, f);
  assert.equal(r.ok, true);
  assert.equal(r.number, 'R-2026-0007');
  assert.equal(r.id, 7);
  assert.equal(r.status, 201);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, '/api/orders');
  assert.equal(f.calls[0].init.method, 'POST');
  assert.match(f.calls[0].init.headers['Content-Type'], /application\/json/);
  const sent = JSON.parse(f.calls[0].init.body);
  assert.deepEqual(sent, payload);
  assert.equal(sent.consent, true);
  assert.equal(sent.contact.name, 'Anna Nowak');
  assert.equal(sent.project.name, 'Kuchnia');

  // 400 z komunikatem serwera
  const f400 = mockFetch(() => jsonRes(400, { error: 'validation_error', message: 'Formularz zawiera błędy.' }));
  const r400 = await submitOrder(payload, f400);
  assert.equal(r400.ok, false);
  assert.equal(r400.status, 400);
  assert.equal(r400.error, 'validation_error');
  assert.equal(r400.message, 'Formularz zawiera błędy.');

  // 500 bez JSON-a
  const f500 = mockFetch(() => ({ ok: false, status: 500, json: async () => { throw new Error('no json'); } }));
  const r500 = await submitOrder(payload, f500);
  assert.equal(r500.ok, false);
  assert.equal(r500.status, 500);
  assert.equal(r500.error, 'http_500');
  assert.equal(r500.message, '');

  // błąd sieci
  const fNet = mockFetch(() => { throw new Error('offline'); });
  const rNet = await submitOrder(payload, fNet);
  assert.equal(rNet.ok, false);
  assert.equal(rNet.error, 'network');

  // 201 bez numeru → traktujemy jak błąd (nie pokażemy pustego numeru)
  const fNoNum = mockFetch(() => jsonRes(201, { id: 1 }));
  const rNoNum = await submitOrder(payload, fNoNum);
  assert.equal(rNoNum.ok, false);
});

test('order-form: i18n — wszystkie klucze order.* (PL/EN) i klucze z index.html istnieją', () => {
  const html = fs.readFileSync(INDEX, 'utf8');
  const src = fs.readFileSync(MODULE, 'utf8');
  const keys = new Set();
  for (const m of html.matchAll(/data-i18n(?:-ph|-title|-aria-label)?="(order\.[a-zA-Z0-9_.]+)"/g)) keys.add(m[1]);
  for (const m of src.matchAll(/'(order\.[a-zA-Z0-9_.]+)'/g)) keys.add(m[1]);
  // klucze budowane dynamicznie w order-form.js
  ['order.err.name', 'order.err.contact', 'order.err.phone', 'order.err.email', 'order.err.city', 'order.err.consent', 'order.err.send', 'order.sending', 'order.submit', 'order.success'].forEach((k) => keys.add(k));
  assert.ok(keys.size >= 20, 'za mało kluczy: ' + keys.size);
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl');
    const en = i18n.tIn(k, 'en');
    assert.notEqual(pl, k, 'brak PL: ' + k);
    assert.notEqual(en, k, 'brak EN: ' + k);
    assert.ok(pl.length > 0 && en.length > 0);
  }
  assert.match(i18n.tIn('order.success', 'pl'), /\{number\}/);
  assert.match(i18n.tIn('order.success', 'pl'), /24 h/);
  assert.notEqual(i18n.tIn('order.menu', 'pl'), i18n.tIn('order.menu', 'en'));
  const p = i18n.checkI18nParity();
  assert.equal(p.ok, true);
});

test('order-form: index.html ma przycisk (ukryty) w menu Warsztat i modal z polami', () => {
  const html = fs.readFileSync(INDEX, 'utf8');
  const btnIdx = html.indexOf('id="btn-order-quote"');
  assert.ok(btnIdx > 0, 'brak przycisku');
  const btnLine = html.slice(btnIdx, html.indexOf('>', btnIdx) + 1);
  assert.match(btnLine, /class="hidden"/);
  assert.ok(html.includes('data-i18n="order.menu"'));
  // przycisk w grupie Warsztat (S293)
  const wsStart = html.indexOf('data-fm-view="production"'); // S547: menu Warsztat -> Produkcja
  const wsEnd = html.indexOf('<div id="layout">', wsStart);
  assert.ok(btnIdx > wsStart && btnIdx < wsEnd, 'przycisk poza menu Warsztat');
  for (const id of ['overlay-order', 'order-form', 'order-name', 'order-phone', 'order-email', 'order-city', 'order-deadline', 'order-budget', 'order-notes', 'order-consent', 'order-error', 'order-submit', 'order-success', 'order-success-text']) {
    assert.ok(html.includes('id="' + id + '"'), 'brak #' + id);
  }
});
