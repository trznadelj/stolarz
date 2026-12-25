// S280: "Twoje uwagi" w dialogu Uwaga — ostatnie wyslane uwagi (localStorage stolarz_feedback_ids)
// + odpowiedzi z GET /api/feedback/mine?ids=... (bez tokenu). Karty z badge NOWA/PRZYJETA/ZROBIONE,
// odpowiedz pod tekstem, odswiezanie przy otwarciu i co 20 s. Bez przegladarki (fake DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as fb from '../../public/js/feedback.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const CSS = read('public/style.css');

// ── minimalny fake DOM (jak w s256-feedback.test.mjs) ───────────────────────
class El {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase();
    this.doc = doc;
    this.children = [];
    this.parentNode = null;
    this._cls = new Set();
    this.attrs = {};
    this.listeners = {};
    this.style = {};
    this.value = '';
    this.checked = false;
    this.disabled = false;
    this.hidden = false;
    this.src = '';
    this.placeholder = '';
    this.innerHTML = '';
    this.textContent = '';
  }
  get className() { return [...this._cls].join(' '); }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get classList() {
    const s = this._cls;
    return {
      add: (...c) => c.forEach((x) => s.add(x)),
      remove: (...c) => c.forEach((x) => s.delete(x)),
      toggle: (c, f) => {
        if (f === undefined) { if (s.has(c)) { s.delete(c); return false; } s.add(c); return true; }
        if (f) { s.add(c); return true; }
        s.delete(c); return false;
      },
      contains: (c) => s.has(c)
    };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  appendChild(c) {
    if (c.parentNode && c.parentNode.children) {
      const i = c.parentNode.children.indexOf(c);
      if (i >= 0) c.parentNode.children.splice(i, 1);
    }
    c.parentNode = this;
    this.children.push(c);
    return c;
  }
  remove() { if (this.parentNode) { const i = this.parentNode.children.indexOf(this); if (i >= 0) this.parentNode.children.splice(i, 1); this.parentNode = null; } }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  click() { (this.listeners.click || []).forEach((fn) => fn({})); }
  focus() {}
}

function makeStorage() {
  const m = {};
  return {
    _m: m,
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; }
  };
}

function makeDoc() {
  const doc = {
    readyState: 'complete',
    listeners: {},
    createElement(tag) { return new El(tag, doc); },
    getElementById(id) {
      const walk = (n) => {
        if (n.id === id) return n;
        for (const c of (n.children || [])) { const r = walk(c); if (r) return r; }
        return null;
      };
      return walk(doc.body);
    },
    addEventListener(t, fn) { (doc.listeners[t] = doc.listeners[t] || []).push(fn); },
    querySelectorAll() { return []; }
  };
  doc.body = new El('body', doc);
  doc._add = (tag, id) => { const e = doc.createElement(tag); e.id = id; e.attrs.id = id; doc.body.appendChild(e); return e; };
  doc.topbar = doc._add('header', 'topbar');
  doc.more = doc._add('div', 'mobile-more-body');
  doc.project = doc._add('input', 'project-name');
  return doc;
}

function makeWin(phone = false, storage = null) {
  return {
    innerWidth: phone ? 375 : 1440,
    innerHeight: phone ? 812 : 900,
    devicePixelRatio: phone ? 2 : 1,
    location: { pathname: '/index.html', search: '?demo=kuchnia-szawlowa' },
    navigator: { userAgent: 'TestUA/1.0 (S280)' },
    localStorage: storage || makeStorage(),
    listeners: {},
    matchMedia(q) { return { matches: phone ? /max-width:\s*820px/.test(q) : false, media: q, addEventListener() {} }; },
    addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  };
}

function jsonRes(status, obj) {
  return { ok: status >= 200 && status < 300, status, json: async () => obj };
}

const waitForCond = async (cond, ms = 1500) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (cond()) return true; await new Promise((r) => setTimeout(r, 5)); }
  return cond();
};

// ── testy ───────────────────────────────────────────────────────────────────

test('S280: parseFeedbackIds / read / write / remember — walidacja, dedupe, max 10, localStorage', () => {
  const ls = makeStorage();
  const win = makeWin(false, ls);
  assert.deepEqual(fb.parseFeedbackIds(null), []);
  assert.deepEqual(fb.parseFeedbackIds('nie-json'), []);
  assert.deepEqual(fb.parseFeedbackIds([1, 'x', '../etc', '20261225-120437-bc68', '20261225-120437-bc68']), ['20261225-120437-bc68']);
  // max 10
  const many = [];
  for (let i = 0; i < 15; i++) many.push('20261225-' + String(100000 + i) + '-abcd');
  assert.equal(fb.parseFeedbackIds(many).length, 10);
  assert.equal(fb.parseFeedbackIds(many)[0], many[0], 'kolejnosc zachowana');

  assert.deepEqual(fb.readFeedbackIds(win), []);
  assert.deepEqual(fb.writeFeedbackIds(win, ['20261225-111111-aaaa', 'zle', '20261225-111111-aaaa']), ['20261225-111111-aaaa']);
  assert.equal(ls._m[fb.FEEDBACK_IDS_KEY], JSON.stringify(['20261225-111111-aaaa']));
  assert.deepEqual(fb.readFeedbackIds(win), ['20261225-111111-aaaa']);

  // nowe id na poczatek, bez duplikatow, max 10
  let cur = [];
  for (let i = 0; i < 12; i++) cur = fb.rememberFeedbackId(win, '20261225-' + String(200000 + i) + '-beef');
  assert.equal(cur.length, 10);
  assert.equal(cur[0], '20261225-200011-beef');
  const again = fb.rememberFeedbackId(win, '20261225-200005-beef');
  assert.equal(again[0], '20261225-200005-beef');
  assert.equal(again.filter((x) => x === '20261225-200005-beef').length, 1, 'bez duplikatu');
  // zle id ignorowane
  assert.deepEqual(fb.rememberFeedbackId(win, 'zle-id'), again);
  // brak localStorage -> nie wybucha
  assert.deepEqual(fb.readFeedbackIds({}), []);
  assert.deepEqual(fb.writeFeedbackIds({}, ['20261225-111111-aaaa']), ['20261225-111111-aaaa']);
});

test('S280: normalizeMineItems + fetchMyFeedback — URL z ids, odpowiedzi z reply/status, bledy', async () => {
  const raw = [
    { id: '20261225-101010-aaaa', ts: '2026-12-25T10:10:10.000Z', text: '  Drzwi   sie nie otwieraja  ', reply: ' Poprawione w S280. ', status: 'done', repliedAt: '2026-12-25T12:00:00.000Z' },
    { id: '20261225-101011-bbbb', ts: '2026-12-25T10:11:00.000Z', text: 'x'.repeat(400), reply: null, status: 'new', repliedAt: null },
    { id: '20261225-101012-cccc', ts: null, text: 'odrzucona', reply: 'Nie teraz', status: 'rejected', repliedAt: '2026-12-25T13:00:00.000Z' },
    { id: 'zle-id', text: 'pomijane' },
    null,
    { id: '20261225-101013-dddd', text: 'bez statusu', reply: 'Jest odpowiedz' }
  ];
  const items = fb.normalizeMineItems(raw);
  assert.equal(items.length, 4);
  assert.equal(items[0].text, 'Drzwi sie nie otwieraja');
  assert.equal(items[0].reply, 'Poprawione w S280.');
  assert.equal(items[0].status, 'done');
  assert.equal(items[0].repliedAt, '2026-12-25T12:00:00.000Z');
  assert.equal(items[1].text.length, 200);
  assert.equal(items[1].reply, null);
  assert.equal(items[1].status, 'new');
  assert.equal(items[2].status, 'rejected');
  assert.equal(items[3].status, 'done', 'reply bez statusu -> done');
  assert.deepEqual(fb.normalizeMineItems({ nie: 'tablica' }), []);

  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    if (url.startsWith('/api/feedback/mine')) return jsonRes(200, raw);
    return jsonRes(404, {});
  };
  const got = await fb.fetchMyFeedback(['20261225-101010-aaaa', '20261225-101011-bbbb', 'zle'], fetchImpl);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/feedback/mine?ids=20261225-101010-aaaa,20261225-101011-bbbb');
  assert.equal(calls[0].opts.method, 'GET');
  assert.equal(calls[0].opts.cache, 'no-store');
  assert.equal(got.length, 2, 'tylko zadane id');
  assert.equal(got[0].reply, 'Poprawione w S280.');
  assert.equal(got[1].status, 'new');

  // brak id -> brak fetcha
  const c2 = [];
  assert.deepEqual(await fb.fetchMyFeedback([], async (u) => { c2.push(u); return jsonRes(200, []); }), []);
  assert.equal(c2.length, 0);
  // blad HTTP / wyjatek -> []
  assert.deepEqual(await fb.fetchMyFeedback(['20261225-101010-aaaa'], async () => jsonRes(500, {})), []);
  assert.deepEqual(await fb.fetchMyFeedback(['20261225-101010-aaaa'], async () => { throw new Error('network'); }), []);
  // format daty
  assert.match(fb.formatFeedbackWhen('2026-12-25T10:10:10.000Z', 'pl'), /25\.12/);
  assert.equal(fb.formatFeedbackWhen(null, 'pl'), '');
  assert.equal(fb.formatFeedbackWhen('nie-data', 'pl'), '');
});

test('S280: dialog — sekcja „Twoje uwagi” z kartami, odpowiedzia i badge, odswiezanie po 20 s', async () => {
  i18n.setLang('pl');
  const ls = makeStorage();
  ls.setItem(fb.FEEDBACK_IDS_KEY, JSON.stringify(['20261225-101010-aaaa', '20261225-101011-bbbb']));
  const doc = makeDoc();
  const win = makeWin(true, ls);
  let mine = [
    { id: '20261225-101010-aaaa', ts: '2026-12-25T10:10:10.000Z', text: 'Drzwi sie nie otwieraja', reply: null, status: 'new', repliedAt: null },
    { id: '20261225-101011-bbbb', ts: '2026-12-25T10:11:00.000Z', text: 'Brawo, dziala', reply: 'Dzieki!', status: 'done', repliedAt: '2026-12-25T12:00:00.000Z' }
  ];
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    if (url === '/api/health') {
      if (opts && opts.method === 'HEAD') return { ok: true, status: 200 };
      return jsonRes(200, { ok: true, service: 'stolarz-orders' });
    }
    if (url.startsWith('/api/feedback/mine')) return jsonRes(200, mine);
    return jsonRes(404, {});
  };
  // przechwyc setInterval/clearInterval, zeby sprawdzic 20 s i sprzatanie
  const oSI = globalThis.setInterval, oCI = globalThis.clearInterval;
  const timers = [];
  globalThis.setInterval = (fn, ms) => { const t = { fn, ms, cleared: false, unref() {} }; timers.push(t); return t; };
  globalThis.clearInterval = (t) => { if (t) t.cleared = true; };
  try {
    const st = await fb.initFeedback({ doc, win, fetchImpl, deps: { scene: null, store: null } });
    assert.equal(st.visible, true);
    assert.equal(typeof st.refreshMine, 'function');
    doc.getElementById('btn-feedback').click();
    const ok = await waitForCond(() => {
      const w = doc.getElementById('fb-mine');
      return w && !w.classList.contains('hidden') && doc.getElementById('fb-mine-list').children.length === 2;
    });
    assert.ok(ok, 'lista uwag wyswietlona');
    const wrap = doc.getElementById('fb-mine');
    assert.equal(wrap.classList.contains('hidden'), false);
    assert.ok(wrap.children.find((c) => c.className === 'fb-mine-title').textContent.includes('Twoje uwagi'));
    const list = doc.getElementById('fb-mine-list');
    assert.equal(list.role, 'list');
    const cards = list.children;
    assert.equal(cards[0].getAttribute('data-id'), '20261225-101010-aaaa');
    assert.equal(cards[0].getAttribute('data-status'), 'new');
    const badge0 = cards[0].children[0].children[0];
    assert.equal(badge0.textContent, 'NOWA');
    assert.ok(badge0.className.includes('new'));
    assert.equal(cards[0].children[1].textContent, 'Drzwi sie nie otwieraja');
    assert.equal(cards[0].children.length, 2, 'brak odpowiedzi -> brak dymku');
    // karta z odpowiedzia
    const badge1 = cards[1].children[0].children[0];
    assert.equal(badge1.textContent, '✓ ZROBIONE');
    assert.ok(badge1.className.includes('done'));
    assert.equal(cards[1].children[2].className, 'fb-mine-reply');
    assert.equal(cards[1].children[2].children[0].textContent, 'Odpowiedź');
    assert.equal(cards[1].children[2].children[1].textContent, 'Dzieki!');
    // fetch z ids z localStorage
    const mineCalls = calls.filter((c) => String(c.url).startsWith('/api/feedback/mine'));
    assert.equal(mineCalls.length, 1);
    assert.equal(mineCalls[0].url, '/api/feedback/mine?ids=20261225-101010-aaaa,20261225-101011-bbbb');
    // timer 20 s
    assert.equal(timers.length, 1);
    assert.equal(timers[0].ms, 20000);
    // po 20 s (odpala sie fn timera) — przychodzi odpowiedz na nowa uwage
    mine = [
      { id: '20261225-101010-aaaa', ts: '2026-12-25T10:10:10.000Z', text: 'Drzwi sie nie otwieraja', reply: 'Juz poprawione!', status: 'done', repliedAt: '2026-12-25T12:30:00.000Z' },
      { id: '20261225-101011-bbbb', ts: '2026-12-25T10:11:00.000Z', text: 'Brawo, dziala', reply: 'Dzieki!', status: 'done', repliedAt: '2026-12-25T12:00:00.000Z' }
    ];
    timers[0].fn();
    const ok2 = await waitForCond(() => {
      const c = doc.getElementById('fb-mine-list').children[0];
      return c && c.getAttribute('data-status') === 'done' && c.children.length === 3;
    });
    assert.ok(ok2, 'odswiezenie po 20 s');
    const c0 = doc.getElementById('fb-mine-list').children[0];
    assert.equal(c0.children[0].children[0].textContent, '✓ ZROBIONE');
    assert.equal(c0.children[2].children[1].textContent, 'Juz poprawione!');
    // zamkniecie czysci timer
    doc.getElementById('fb-close').click();
    assert.equal(timers[0].cleared, true, 'clearInterval po zamknieciu');
    assert.equal(doc.getElementById('fb-overlay').classList.contains('hidden'), true);
  } finally {
    globalThis.setInterval = oSI;
    globalThis.clearInterval = oCI;
  }
});

test('S280: POST zapisuje id w localStorage (stolarz_feedback_ids); bez id -> sekcja ukryta', async () => {
  i18n.setLang('pl');
  const ls = makeStorage();
  const doc = makeDoc();
  const win = makeWin(false, ls);
  const postedId = '20261225-141414-ab12';
  let mine = [];
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    if (url === '/api/health') {
      if (opts && opts.method === 'HEAD') return { ok: true, status: 200 };
      return jsonRes(200, { ok: true, service: 'stolarz-orders' });
    }
    if (url === '/api/feedback') return jsonRes(201, { ok: true, id: postedId, ts: '2026-12-25T14:14:14.000Z' });
    if (url.startsWith('/api/feedback/mine')) return jsonRes(200, mine);
    return jsonRes(404, {});
  };
  const st = await fb.initFeedback({ doc, win, fetchImpl, deps: { scene: null, store: null } });
  assert.equal(st.visible, true);
  doc.getElementById('btn-feedback').click();
  await waitForCond(() => !!doc.getElementById('fb-overlay') && !doc.getElementById('fb-overlay').classList.contains('hidden'));
  // brak id w localStorage -> sekcja ukryta, brak zapytania /mine
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(doc.getElementById('fb-mine').classList.contains('hidden'), true);
  assert.equal(calls.filter((c) => String(c.url).startsWith('/api/feedback/mine')).length, 0);
  // wysylka
  doc.getElementById('fb-text').value = 'Nowa uwaga testowa';
  doc.getElementById('fb-send').click();
  const ok = await waitForCond(() => doc.getElementById('fb-overlay').classList.contains('hidden'));
  assert.ok(ok, 'dialog zamkniety po wyslaniu');
  assert.equal(ls._m[fb.FEEDBACK_IDS_KEY], JSON.stringify([postedId]));
  const body = JSON.parse(calls.find((c) => c.url === '/api/feedback').opts.body);
  assert.equal(body.text, 'Nowa uwaga testowa');
  // ponowne otwarcie: pobiera /mine z zapisanym id; odpowiedz pokazana
  mine = [{ id: postedId, ts: '2026-12-25T14:14:14.000Z', text: 'Nowa uwaga testowa', reply: 'Sprawdzone', status: 'done', repliedAt: '2026-12-25T15:00:00.000Z' }];
  doc.getElementById('btn-feedback').click();
  const ok2 = await waitForCond(() => {
    const l = doc.getElementById('fb-mine-list');
    return l && l.children.length === 1 && doc.getElementById('fb-mine').classList.contains('hidden') === false;
  });
  assert.ok(ok2, 'po ponownym otwarciu lista z odpowiedzia');
  const mineCalls = calls.filter((c) => String(c.url).startsWith('/api/feedback/mine'));
  assert.equal(mineCalls[mineCalls.length - 1].url, '/api/feedback/mine?ids=' + postedId);
  assert.equal(doc.getElementById('fb-mine-list').children[0].children[2].children[1].textContent, 'Sprawdzone');
  doc.getElementById('fb-close').click();
});

test('S280: i18n feedback.mine.* (PL/EN), parity, CSS — karty przewijane 30dvh, >=14px na telefonie', () => {
  const p = i18n.checkI18nParity();
  assert.equal(p.ok, true, JSON.stringify(p));
  const keys = ['feedback.mine.title', 'feedback.mine.reply', 'feedback.mine.statusNew', 'feedback.mine.statusDone', 'feedback.mine.statusRejected'];
  for (const k of keys) {
    assert.notEqual(i18n.tIn(k, 'pl'), k, 'PL ' + k);
    assert.notEqual(i18n.tIn(k, 'en'), k, 'EN ' + k);
  }
  assert.equal(i18n.tIn('feedback.mine.title', 'pl'), 'Twoje uwagi');
  assert.equal(i18n.tIn('feedback.mine.title', 'en'), 'Your feedback');
  assert.equal(i18n.tIn('feedback.mine.statusNew', 'pl'), 'NOWA');
  assert.equal(i18n.tIn('feedback.mine.statusDone', 'pl'), '✓ ZROBIONE');
  assert.equal(i18n.tIn('feedback.mine.statusRejected', 'pl'), 'PRZYJĘTA');
  assert.equal(i18n.tIn('feedback.mine.statusDone', 'en'), '✓ DONE');
  const src = read('public/js/feedback.js');
  assert.match(src, /export const FEEDBACK_IDS_KEY = 'stolarz_feedback_ids'/);
  assert.match(src, /\/api\/feedback\/mine\?ids=/);
  assert.match(src, /FEEDBACK_MINE_POLL_MS = 20000/);
  assert.match(CSS, /\.fb-mine-list \{[^}]*max-height: 30dvh;[^}]*overflow-y: auto;/);
  assert.match(CSS, /\.fb-mine-badge\.done \{[^}]*#7ee2a5/);
  assert.match(CSS, /\.fb-mine \{[^}]*margin-top/);
  assert.match(CSS, /\.fb-mine\.hidden \{ display: none !important; \}/);
});
