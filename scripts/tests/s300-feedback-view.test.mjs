// S300: przycisk „Sprawdź” w „Moje uwagi” — odtworzenie widoku zgłoszonego w uwadze.
// Testy: normalizacja pola view, mapowanie view->akcje (planFeedbackRestore), wykonanie (restoreFeedbackView),
// oraz przycisk w karcie (fake DOM): tylko status done + view; klik woła API i zamyka dialog.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as fb from '../../public/js/feedback.js';
import * as fv from '../../public/js/feedback-view.js';
import { ROOM_PRESETS } from '../../public/js/rooms-data.js';

test('S300 normalizeFeedbackView: whitelist, przycinanie stringów, skończone liczby, tylko względny url', () => {
  assert.equal(fv.normalizeFeedbackView(null), null);
  assert.equal(fv.normalizeFeedbackView('x'), null);
  assert.equal(fv.normalizeFeedbackView([]), null);
  assert.equal(fv.normalizeFeedbackView({}), null);
  assert.equal(fv.normalizeFeedbackView({ mode: 'hacked', render: 'ultra', walk: 'yes', camera: { pos: [1, 'x', 3] } }), null);

  const v = fv.normalizeFeedbackView({
    demo: 'kuchnia', project: '  Kuchnia\u0000 ', url: '/?demo=kuchnia', mode: 'PRESENTATION', view: 'persp',
    render: 'photo', dayNight: 'night', walk: true,
    camera: { pos: [1625, 900, -38.44812], target: [0.933, 1125, -2926.826], proj: 'persp' },
    ua: 'secret', lang: 'pl', selection: { id: 'x' }, viewport: { w: 100 }
  });
  assert.deepEqual(v, {
    demo: 'kuchnia', project: 'Kuchnia', url: '/?demo=kuchnia', mode: 'presentation', view: 'persp',
    render: 'photo', dayNight: 'night', walk: true,
    camera: { pos: [1625, 900, -38.448], target: [0.933, 1125, -2926.826], proj: 'persp' }
  });
  assert.equal('ua' in v, false);
  assert.equal('selection' in v, false);

  assert.deepEqual(fv.normalizeFeedbackView({ demo: 'y'.repeat(400), project: 'x'.repeat(400), url: '//evil.example/x' }), {
    demo: 'y'.repeat(120), project: 'x'.repeat(200)
  });
  assert.equal(fv.normalizeFeedbackView({ camera: { pos: [1, 2, Infinity] } }), null);
  assert.equal(fv.normalizeFeedbackView({ camera: { proj: 'isometric' } }), null);
  assert.equal(fv.normalizeFeedbackView({ camera: { pos: [1, 2, 3, 4], target: [0, 0, 0], proj: 'ortho' } }).camera.target.length, 3);
});

test('S300 planFeedbackRestore: demo/project/url -> pokój, tryby, kamera (czysta logika)', () => {
  assert.equal(fv.planFeedbackRestore(null, { presets: ROOM_PRESETS }), null);
  // realny kontekst z feedbacku: demo puste, project "Kuchnia" -> preset Kuchnia
  const p = fv.planFeedbackRestore({
    demo: '', project: 'Kuchnia', mode: 'presentation', view: 'persp', render: 'normal', dayNight: 'day', walk: true,
    camera: { pos: [1625, 900, -38.448], target: [0.933, 1125, -2926.826], proj: 'persp' }
  }, { presets: ROOM_PRESETS });
  assert.deepEqual(p.target, { kind: 'preset', name: 'Kuchnia' });
  assert.equal(p.mode, 'presentation');
  assert.equal(p.view, 'persp');
  assert.equal(p.renderMode, 'normal');
  assert.equal(p.dayNight, 'day');
  assert.equal(p.walk, true);
  assert.deepEqual(p.camera, { pos: [1625, 900, -38.448], target: [0.933, 1125, -2926.826], proj: 'persp' });

  // demo ma priorytet nad project
  const p2 = fv.planFeedbackRestore({ demo: 'salon', project: 'Moje cos' }, { presets: ROOM_PRESETS });
  assert.equal(p2.target.kind, 'preset');
  assert.equal(p2.target.name, 'Salon');
  // demo specjalne
  assert.deepEqual(fv.planFeedbackRestore({ demo: 'parter' }, { presets: ROOM_PRESETS }).target, { kind: 'parter', name: 'Parter' });
  assert.deepEqual(fv.planFeedbackRestore({ demo: 'kuchnia-szawlowa' }, { presets: ROOM_PRESETS }).target, { kind: 'kuchnia-szawlowa', name: 'Kuchnia szałwiowa (U)' });
  // demo puste, project New project -> bez pokoju, ale reszta ustawień zostaje
  const p3 = fv.planFeedbackRestore({
    demo: '', project: 'New project', mode: 'furniture', view: 'iso', render: 'raytrace', dayNight: 'night', walk: false,
    camera: { pos: [1, 2, 3], target: [0, 0, 0], proj: 'persp' }
  }, { presets: ROOM_PRESETS });
  assert.equal(p3.target, null);
  assert.equal(p3.mode, 'furniture');
  assert.equal(p3.view, 'iso');
  assert.equal(p3.renderMode, 'ray-smooth');
  assert.equal(p3.dayNight, 'night');
  assert.equal(p3.walk, false);
  assert.deepEqual(p3.camera.pos, [1, 2, 3]);
  // demo z URL, gdy brak pola demo
  const p4 = fv.planFeedbackRestore({ url: '/index.html?demo=biuro&mode=prezentacja', project: '' }, { presets: ROOM_PRESETS });
  assert.equal(p4.target.name, 'Biuro');
});

test('S300 restoreFeedbackView: kolejność akcji, chodzenie przed/po kamerze, brak pokoju nie łamie', () => {
  const calls = [];
  const api = {
    presets: ROOM_PRESETS,
    loadTarget: (t) => { calls.push(['load', t.kind + ':' + (t.name || '')]); return true; },
    applyWorkMode: (m) => calls.push(['mode', m]),
    applyViewUI: (v) => calls.push(['view', v]),
    setDayNight: (d) => calls.push(['dayNight', d]),
    applyRenderUI: (r) => calls.push(['render', r]),
    setCamera: (c) => calls.push(['camera', c.pos.join(',') + '|' + (c.target ? c.target.join(',') : '')]),
    setWalk: (w) => calls.push(['walk', w])
  };
  const r = fv.restoreFeedbackView({
    demo: 'kuchnia', mode: 'presentation', view: 'persp', render: 'photo', dayNight: 'night', walk: true,
    camera: { pos: [10, 20, 30], target: [0, 1, 0], proj: 'persp' }
  }, api);
  assert.equal(r.ok, true);
  assert.equal(r.loaded, true);
  assert.equal(r.target, 'preset:Kuchnia');
  assert.deepEqual(calls.map((c) => c[0]), ['load', 'mode', 'view', 'dayNight', 'render', 'walk', 'camera', 'walk']);
  assert.deepEqual(calls.find((c) => c[0] === 'walk'), ['walk', false], 'najpierw wyjscie z chodzenia');
  assert.deepEqual(calls[calls.length - 1], ['walk', true], 'na koncu ponowne wejscie w chodzenie');
  assert.ok(calls.findIndex((c) => c[0] === 'walk') < calls.findIndex((c) => c[0] === 'camera'));
  assert.deepEqual(calls.find((c) => c[0] === 'render'), ['render', 'photo']);

  // walk=false -> wyjście z chodzenia PRZED kamerą; render raytrace -> ray-smooth
  calls.length = 0;
  const r2 = fv.restoreFeedbackView({
    project: 'New project', mode: 'presentation', view: 'persp', render: 'raytrace', walk: false,
    camera: { pos: [5, 6, 7], target: [0, 0, 0] }
  }, api);
  assert.equal(r2.ok, true);
  assert.equal(r2.loaded, false);
  assert.equal(r2.target, null);
  assert.deepEqual(calls.map((c) => c[0]), ['mode', 'view', 'render', 'walk', 'camera']);
  assert.deepEqual(calls.find((c) => c[0] === 'render'), ['render', 'ray-smooth']);

  // brak API / puste view nie wybucha
  const empty = fv.restoreFeedbackView(null, api);
  assert.equal(empty.ok, false);
  assert.equal(empty.error, 'empty_view');
  calls.length = 0;
  const noApi = fv.restoreFeedbackView({ demo: 'kuchnia', mode: 'presentation' }, {});
  assert.equal(noApi.ok, true);
  assert.equal(noApi.loaded, false);

  // wyjątek w API -> ok:false z komunikatem
  const boom = fv.restoreFeedbackView({ demo: 'kuchnia' }, { presets: ROOM_PRESETS, loadTarget: () => { throw new Error('boom'); } });
  assert.equal(boom.ok, false);
  assert.match(boom.error, /boom/);
});

test('S300 normalizeMineItems: przekazuje oczyszczone view', () => {
  const items = fb.normalizeMineItems([
    { id: '20261225-101010-aaaa', text: 'Uwaga', reply: 'Zrobione', status: 'done', view: { demo: 'kuchnia', mode: 'presentation', ua: 'x' } },
    { id: '20261225-101011-bbbb', text: 'Bez view', reply: null, status: 'new' }
  ]);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0].view, { demo: 'kuchnia', mode: 'presentation' });
  assert.equal(items[1].view, null);
});

// ── minimalny fake DOM (jak w s280-feedback-replies.test.mjs) ──────────────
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
  return { _m: m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } };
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
  doc._add('header', 'topbar');
  doc._add('div', 'mobile-more-body');
  doc._add('input', 'project-name');
  return doc;
}
function makeWin(storage) {
  return {
    innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1,
    location: { pathname: '/index.html', search: '' },
    navigator: { userAgent: 'TestUA/1.0 (S300)' },
    localStorage: storage || makeStorage(),
    listeners: {},
    matchMedia(q) { return { matches: false, media: q, addEventListener() {} }; },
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

test('S300 karta „Moje uwagi”: przycisk Sprawdź tylko dla done + view; klik odtwarza widok i zamyka dialog', async () => {
  i18n.setLang('pl');
  const ls = makeStorage();
  ls.setItem(fb.FEEDBACK_IDS_KEY, JSON.stringify(['20261225-101010-aaaa', '20261225-101011-bbbb', '20261225-101012-cccc']));
  const doc = makeDoc();
  const win = makeWin(ls);
  const viewApi = fv.restoreFeedbackView && {
    calls: [],
    presets: ROOM_PRESETS,
    applyWorkMode(m) { this.calls.push(['mode', m]); },
    applyViewUI(v) { this.calls.push(['view', v]); },
    setCamera(c) { this.calls.push(['camera', c.pos.join(',')]); },
    setDayNight(d) { this.calls.push(['dayNight', d]); },
    applyRenderUI(r) { this.calls.push(['render', r]); },
    setWalk(w) { this.calls.push(['walk', w]); },
    loadTarget(t) { this.calls.push(['load', t.name || t.kind]); return true; }
  };
  win.__stolarzViewApi = viewApi;
  const mine = [
    { id: '20261225-101010-aaaa', ts: '2026-12-25T10:10:10.000Z', text: 'Zrobione z widokiem', reply: 'Poprawione', status: 'done', repliedAt: '2026-12-25T12:00:00.000Z',
      view: { demo: '', project: 'Kuchnia', mode: 'presentation', view: 'persp', render: 'photo', dayNight: 'night', walk: false,
        camera: { pos: [1625, 900, -38.448], target: [0.933, 1125, -2926.826], proj: 'persp' } } },
    { id: '20261225-101011-bbbb', ts: '2026-12-25T10:11:00.000Z', text: 'Zrobione bez widoku', reply: 'Ok', status: 'done', repliedAt: '2026-12-25T12:00:00.000Z' },
    { id: '20261225-101012-cccc', ts: '2026-12-25T10:12:00.000Z', text: 'Nowa z widokiem', reply: null, status: 'new', repliedAt: null, view: { demo: 'kuchnia', mode: 'presentation' } }
  ];
  const fetchImpl = async (url, opts) => {
    if (url === '/api/health') {
      if (opts && opts.method === 'HEAD') return { ok: true, status: 200 };
      return jsonRes(200, { ok: true, service: 'stolarz-orders' });
    }
    if (url.startsWith('/api/feedback/mine')) return jsonRes(200, mine);
    return jsonRes(404, {});
  };
  const st = await fb.initFeedback({ doc, win, fetchImpl, deps: { scene: null, store: null } });
  assert.equal(st.visible, true);
  doc.getElementById('btn-feedback').click();
  const ok = await waitForCond(() => {
    const l = doc.getElementById('fb-mine-list');
    return l && l.children.length === 3;
  });
  assert.ok(ok, '3 karty uwag');
  const cards = doc.getElementById('fb-mine-list').children;
  const btn0 = cards[0].children.find((c) => c.className === 'fb-mine-check');
  assert.ok(btn0, 'done + view -> przycisk Sprawdź');
  assert.equal(btn0.tagName, 'BUTTON');
  assert.equal(btn0.textContent, 'Sprawdź');
  assert.equal(btn0.getAttribute('data-fb-check'), '20261225-101010-aaaa');
  const btn1 = cards[1].children.find((c) => c.className === 'fb-mine-check');
  assert.equal(btn1, undefined, 'done bez view -> bez przycisku');
  const btn2 = cards[2].children.find((c) => c.className === 'fb-mine-check');
  assert.equal(btn2, undefined, 'new -> bez przycisku');
  assert.equal(cards[0].children.length, 4, 'row + text + reply + przycisk');

  // klik: zamyka dialog i odtwarza widok w kolejności load -> mode -> view -> dayNight -> render -> walk -> camera
  btn0.click();
  assert.equal(doc.getElementById('fb-overlay').classList.contains('hidden'), true, 'dialog zamkniety');
  assert.deepEqual(viewApi.calls.map((c) => c[0]), ['load', 'mode', 'view', 'dayNight', 'render', 'walk', 'camera']);
  assert.deepEqual(viewApi.calls[0], ['load', 'Kuchnia']);
  assert.deepEqual(viewApi.calls[6], ['camera', '1625,900,-38.448']);

  // i18n
  assert.equal(i18n.tIn('feedback.mine.check', 'pl'), 'Sprawdź');
  assert.equal(i18n.tIn('feedback.mine.check', 'en'), 'Check');
});
