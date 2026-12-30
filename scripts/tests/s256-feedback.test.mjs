// S256: przycisk „💬 Uwaga” — uwaga do Frody z kontekstem widoku i zrzutem ekranu.
// Testy: probe backendu (ukryty/widoczny), wysylka POST /api/feedback (text+context+shot),
// kontekst (mode/room/project/camera/selection), zrzut JPEG, i18n parity. Bez przegladarki.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as fb from '../../public/js/feedback.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();

// ── minimalny fake DOM ──────────────────────────────────────────────────────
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
  listenersCall(t, ev) { (this.listeners[t] || []).forEach((fn) => fn(ev || {})); }
  click() { this.listenersCall('click', {}); }
  focus() {}
}

function makeDoc({ phone = false } = {}) {
  const doc = {
    readyState: 'complete',
    listeners: {},
    createElement(tag) {
      const el = new El(tag, doc);
      if (String(tag).toLowerCase() === 'canvas') {
        el.width = 0; el.height = 0;
        el._pixels = null;
        el.getContext = () => ({
          drawImage() {},
          getImageData(x, y, w, h) {
            const n = w * h * 4;
            const d = new Uint8ClampedArray(n);
            if (el._pixels === 'blank') return { data: d };
            for (let i = 0; i < n; i += 4) { d[i] = 40 + (i % 200); d[i + 1] = 120; d[i + 2] = 200; d[i + 3] = 255; }
            return { data: d };
          }
        });
        el.toDataURL = (type, q) => 'data:' + type + ';base64,' + 'A'.repeat(600) + (q === 0.6 ? 'Q' : '');
      }
      return el;
    },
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
  doc._add = (tag, id, attrs = {}) => {
    const e = doc.createElement(tag);
    e.id = id;
    e.attrs.id = id;
    Object.keys(attrs).forEach((k) => { e[k] = attrs[k]; });
    doc.body.appendChild(e);
    return e;
  };
  doc.topbar = doc._add('header', 'topbar');
  doc.more = doc._add('div', 'mobile-more-body');
  doc.project = doc._add('input', 'project-name', { value: 'Kuchnia Frody' });
  return doc;
}

function makeWin(phone = false) {
  const win = {
    innerWidth: phone ? 375 : 1440,
    innerHeight: phone ? 812 : 900,
    devicePixelRatio: phone ? 2 : 1,
    location: { pathname: '/index.html', search: '?demo=kuchnia-szawlowa&tv=1' },
    navigator: { userAgent: 'TestUA/1.0 (S256)' },
    listeners: {},
    matchMedia(q) { return { matches: phone ? /max-width:\s*820px/.test(q) : false, media: q, addEventListener() {} }; },
    addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  };
  return win;
}

function jsonRes(status, obj) {
  return { ok: status >= 200 && status < 300, status, json: async () => obj };
}

// ── testy ───────────────────────────────────────────────────────────────────

test('S256: plik feedback.js istnieje, jest importowany w app.js, CSS i klucze i18n', () => {
  const src = read('public/js/feedback.js');
  assert.ok(src.length > 3000, 'feedback.js');
  assert.match(APP, /import\(['"]\.\/js\/feedback\.js['"]\)/, 'app.js laduje feedback.js leniwie (S543)');
  assert.ok(HTML.includes('id="mobile-more-body"'), 'arkusz Wiecej (mobile-more) w HTML');
  const s256 = CSS.indexOf('/* S256: przycisk');
  assert.ok(s256 > 0, 'blok CSS S256');
  assert.match(CSS.slice(s256), /\.fb-more-btn \{[^}]*min-height: 48px;/);
  assert.match(CSS.slice(s256), /@media \(max-width: 820px\) \{ #topbar \.fb-top-btn \{ display: none !important; \} \}/);
  assert.ok(src.includes("fetch('/api/health'") || src.includes("'/api/health'"), 'probe health');
  assert.ok(src.includes('renderer.render(scene.scene, scene.camera)'), 'wymuszenie renderu jednej klatki');
  assert.ok(src.includes("toDataURL('image/jpeg', SHOT_QUALITY)") && src.includes('const SHOT_QUALITY = 0.6'), 'JPEG 0.6');
  assert.ok(src.includes('const SHOT_MAX_W = 960'), 'max 960 px');
  assert.ok(src.includes('readPixels') && src.includes("strategy = 'gl-readPixels'") || src.includes("'gl-readPixels'"), 'fallback gl.readPixels (Firefox)');
  assert.ok(src.includes('captureShotRetry') && src.includes('attempts'), 'retry w kolejnych klatkach');
  assert.ok(src.includes('shotSkipped') && src.includes('__s256LastCapture'), 'debug powodu pominiecia');
  assert.ok(src.includes("import('./scene.js')") && src.includes("import('./store.js')"), 'import store/scene');
});

test('S256: probeBackend — OK tylko gdy 200 i service=stolarz-orders', async () => {
  const okFetch = async (url, opts) => {
    assert.equal(url, '/api/health');
    if (opts && opts.method === 'HEAD') return { ok: true, status: 200 };
    return jsonRes(200, { ok: true, service: 'stolarz-orders', version: '1.0.0' });
  };
  assert.equal(await fb.probeBackend(okFetch), true);
  assert.equal(await fb.probeBackend(async () => jsonRes(200, { ok: true, service: 'inny' })), false);
  assert.equal(await fb.probeBackend(async () => ({ ok: false, status: 404 })), false);
  assert.equal(await fb.probeBackend(async () => { throw new Error('network'); }), false);
  assert.equal(await fb.probeBackend(null), false);
});

test('S256: przycisk ukryty gdy probe sie nie udaje, widoczny gdy OK (desktop i telefon)', async () => {
  i18n.setLang('pl');
  // 1) brak backendu (GitHub Pages: 404) -> brak przycisku
  let doc = makeDoc();
  let win = makeWin(false);
  const fail = async () => ({ ok: false, status: 404, json: async () => ({}) });
  const r1 = await fb.initFeedback({ doc, win, fetchImpl: fail });
  assert.equal(r1.visible, false);
  assert.equal(doc.getElementById('btn-feedback'), null, 'brak przycisku bez backendu');

  // 2) backend OK -> przycisk w pasku (desktop)
  const ok = async (url, opts) => (opts && opts.method === 'HEAD') ? { ok: true, status: 200 } : jsonRes(200, { ok: true, service: 'stolarz-orders' });
  doc = makeDoc(); win = makeWin(false);
  const r2 = await fb.initFeedback({ doc, win, fetchImpl: ok });
  assert.equal(r2.visible, true);
  const btn = doc.getElementById('btn-feedback');
  assert.ok(btn, 'przycisk istnieje');
  assert.equal(btn.parentNode.id, 'topbar', 'desktop: w pasku');
  assert.equal(btn.className, 'fb-btn fb-top-btn');
  assert.equal(btn.textContent, '💬 Zgłoś uwagę');

  // 3) telefon -> duzy przycisk w arkuszu „Wiecej”
  doc = makeDoc(); win = makeWin(true);
  const r3 = await fb.initFeedback({ doc, win, fetchImpl: ok });
  assert.equal(r3.visible, true);
  const btnP = doc.getElementById('btn-feedback');
  assert.equal(btnP.parentNode.id, 'mobile-more-body', 'telefon: arkusz Wiecej');
  assert.equal(btnP.className, 'fb-btn fb-more-btn');
});

test('S256: kontekst zawiera mode/room/project/camera/selection + url/viewport/lang', () => {
  i18n.setLang('pl');
  const doc = makeDoc();
  const win = makeWin(true);
  const store = {
    workMode: 'furniture',
    room: { width: 3000, height: 2500, depth: 4000 },
    selectedId: 'e1',
    multiSelect: [],
    tool: 'pencil',
    sun: { enabled: false },
    state: {
      name: 'Kuchnia Frody',
      elements: [{ id: 'e1', name: 'Szafka dolna', type: 'cabinet', groupId: 'g1' }],
      room: { width: 3000, height: 2500, depth: 4000 }
    },
    getEl: (id) => (id === 'e1' ? store.state.elements[0] : null)
  };
  const scene = {
    camera: { position: { x: 100, y: 200, z: 300 }, isOrthographicCamera: false },
    controls: { target: { x: 0, y: 50, z: 0 } },
    getView: () => 'iso',
    isPhotoreal: () => true,
    isFastRender: () => false,
    isRaytracing: () => false,
    isWalking: () => false
  };
  const ctx = fb.buildContext({ store, scene, doc, win, location: win.location, now: new Date('2026-12-25T12:00:00Z') });
  assert.equal(ctx.mode, 'furniture');
  assert.deepEqual(ctx.room, { w: 3000, h: 2500, d: 4000 });
  assert.equal(ctx.project, 'Kuchnia Frody');
  assert.equal(ctx.selection.id, 'e1');
  assert.equal(ctx.selection.name, 'Szafka dolna');
  assert.equal(ctx.selection.type, 'cabinet');
  assert.equal(ctx.selection.group, 'g1');
  assert.deepEqual(ctx.camera.pos, [100, 200, 300]);
  assert.deepEqual(ctx.camera.target, [0, 50, 0]);
  assert.equal(ctx.camera.proj, 'persp');
  assert.equal(ctx.tool, 'pencil');
  assert.equal(ctx.view, 'iso');
  assert.equal(ctx.render, 'photo');
  assert.equal(ctx.dayNight, 'night');
  assert.equal(ctx.demo, 'kuchnia-szawlowa');
  assert.equal(ctx.tv, true);
  assert.equal(ctx.url, '/index.html?demo=kuchnia-szawlowa&tv=1');
  assert.equal(ctx.viewport.w, 375);
  assert.equal(ctx.viewport.h, 812);
  assert.equal(ctx.viewport.dpr, 2);
  assert.equal(ctx.lang, 'pl');
  assert.equal(ctx.ua, 'TestUA/1.0 (S256)');
  assert.equal(ctx.time, '2026-12-25T12:00:00.000Z');
  assert.ok(Buffer.byteLength(JSON.stringify(ctx), 'utf8') < 8 * 1024, 'kontekst < 8 KB');

  // raytrace ma pierwszenstwo, selection=null gdy nic nie wybrano
  const scene2 = { ...scene, isRaytracing: () => true, getView: () => 'persp' };
  const ctx2 = fb.buildContext({ store: { ...store, selectedId: null }, scene: scene2, doc, win });
  assert.equal(ctx2.render, 'raytrace');
  assert.equal(ctx2.selection, null);
  assert.equal(ctx2.view, 'persp');
});

test('S256: submitFeedback wysyla POST /api/feedback z text+context+shot', async () => {
  let seen = null;
  const mockFetch = async (url, opts) => {
    seen = { url, opts };
    return jsonRes(201, { ok: true, id: '20261225-121530-ab12cd', ts: '2026-12-25T11:15:30.000Z' });
  };
  const shot = 'data:image/jpeg;base64,' + 'A'.repeat(400);
  const res = await fb.submitFeedback({
    text: '  Drzwi sie nie otwieraja  ',
    context: { mode: 'furniture', room: { w: 3000, h: 2500, d: 4000 }, project: 'Kuchnia' },
    shot
  }, mockFetch);
  assert.equal(res.id, '20261225-121530-ab12cd');
  assert.equal(seen.url, '/api/feedback');
  assert.equal(seen.opts.method, 'POST');
  assert.equal(seen.opts.headers['Content-Type'], 'application/json');
  const body = JSON.parse(seen.opts.body);
  assert.equal(body.text, 'Drzwi sie nie otwieraja');
  assert.equal(body.context.mode, 'furniture');
  assert.equal(body.shot, shot);

  // blad backendu -> wyjatek z komunikatem
  const errFetch = async () => jsonRes(400, { error: 'validation_error', message: 'Zly JSON' });
  await assert.rejects(() => fb.submitFeedback({ text: 'x', context: {} }, errFetch), /Zly JSON/);
});

test('S256: dialog — otwarcie, wyslanie z context, toast i zamkniecie', async () => {
  i18n.setLang('pl');
  const doc = makeDoc();
  const win = makeWin(false);
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    if (url === '/api/health') {
      if (opts && opts.method === 'HEAD') return { ok: true, status: 200 };
      return jsonRes(200, { ok: true, service: 'stolarz-orders' });
    }
    if (url === '/api/feedback') {
      const body = JSON.parse(opts.body);
      return jsonRes(201, { ok: true, id: '20261225-121530-ab12cd', echo: body.text });
    }
    return { ok: false, status: 404 };
  };
  const st = await fb.initFeedback({ doc, win, fetchImpl, scene: null });
  assert.equal(st.visible, true);
  const btn = doc.getElementById('btn-feedback');
  btn.click();
  await new Promise((r) => setTimeout(r, 10));
  const overlay = doc.getElementById('fb-overlay');
  assert.ok(overlay, 'dialog powstal');
  assert.equal(overlay.classList.contains('hidden'), false, 'dialog otwarty');
  const ta = doc.getElementById('fb-text');
  assert.equal(ta.getAttribute('maxlength'), '2000');
  assert.equal(doc.getElementById('fb-shot-row').classList.contains('hidden'), true, 'brak zrzutu -> ukryty wiersz');
  assert.equal(doc.getElementById('fb-shot').checked, true, 'checkbox „Dolacz zrzut” domyslnie zaznaczony');
  // pusty tekst -> komunikat bledu, bez POST
  doc.getElementById('fb-send').click();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(doc.getElementById('fb-err').classList.contains('hidden'), false);
  assert.equal(calls.filter((c) => c.url === '/api/feedback').length, 0, 'brak POST dla pustego tekstu');
  // z tekstem -> POST z kontekstem
  ta.value = 'Drzwi sie nie otwieraja';
  doc.getElementById('fb-send').click();
  await new Promise((r) => setTimeout(r, 20));
  const posts = calls.filter((c) => c.url === '/api/feedback');
  assert.equal(posts.length, 1);
  const body = JSON.parse(posts[0].opts.body);
  assert.equal(body.text, 'Drzwi sie nie otwieraja');
  assert.equal(body.context.mode, 'furniture');
  assert.equal(body.context.project, 'Kuchnia Frody');
  assert.deepEqual(body.context.room, { w: 3000, h: 2500, d: 4000 });
  assert.ok('camera' in body.context && 'selection' in body.context, 'camera+selection w kontekscie');
  assert.equal(body.context.selection, null);
  assert.equal(typeof body.context.shotSkipped, 'string', 'powod pominiecia zrzutu w kontekscie');
  assert.ok(body.context.shotSkipped.length > 0, 'shotSkipped niepusty');
  assert.equal(overlay.classList.contains('hidden'), true, 'dialog zamkniety po sukcesie');
  const toast = doc.getElementById('fb-toast');
  assert.ok(toast, 'toast');
  assert.equal(toast.textContent, 'Dzięki! Wysłano.');
});

test('S256: captureShot — JPEG 0.6 max 960 px, pusty kadr pomijany', () => {
  const doc = makeDoc();
  let rendered = 0;
  const scene = {
    scene: { name: 'sc' },
    camera: { name: 'cam' },
    renderer: {
      domElement: { width: 1920, height: 1080 },
      render(s, c) { rendered++; assert.equal(s, scene.scene); assert.equal(c, scene.camera); }
    }
  };
  const url = fb.captureShot(scene, { doc });
  assert.equal(rendered, 1, 'renderer.render wymuszony');
  assert.ok(url && url.startsWith('data:image/jpeg;base64,'), 'dataURL JPEG');
  assert.ok(url.endsWith('Q'), 'jakosc 0.6');
  // brak renderera -> null
  assert.equal(fb.captureShot(null, { doc }), null);
  // pusty kadr (czarne piksele) -> null
  const blankDoc = makeDoc();
  const orig = blankDoc.createElement;
  blankDoc.createElement = (tag) => { const el = orig(tag); if (String(tag) === 'canvas') el._pixels = 'blank'; return el; };
  assert.equal(fb.captureShot(scene, { doc: blankDoc }), null, 'pusty kadr pominiety');
});

test('S256: i18n — klucze feedback.* w PL i EN, parity OK', () => {
  const p = i18n.checkI18nParity();
  assert.equal(p.ok, true, JSON.stringify(p));
  const keys = ['feedback.button', 'feedback.title', 'feedback.prompt', 'feedback.placeholder', 'feedback.includeShot', 'feedback.shotAlt', 'feedback.send', 'feedback.sending', 'feedback.cancel', 'feedback.close', 'feedback.thanks', 'feedback.empty', 'feedback.error'];
  for (const k of keys) {
    assert.notEqual(i18n.tIn(k, 'pl'), k, 'PL ' + k);
    assert.notEqual(i18n.tIn(k, 'en'), k, 'EN ' + k);
  }
  assert.equal(i18n.tIn('feedback.button', 'pl'), '💬 Zgłoś uwagę');
  assert.equal(i18n.tIn('feedback.button', 'en'), '💬 Report an issue');
  assert.equal(i18n.tIn('feedback.thanks', 'pl'), 'Dzięki! Wysłano.');
  assert.ok(i18n.tIn('feedback.placeholder', 'pl').includes('drzwi się nie otwierają'));
});


// ── S256b: zrzut na Firefox (readPixels), retry i domyslny checkbox ─────────

const waitForCond = async (cond, ms = 1500) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (cond()) return true; await new Promise((r) => setTimeout(r, 5)); }
  return false;
};

// Fake kanwa: drawImage z WebGL daje pusty kadr (jak Firefox po wyczyszczeniu bufora),
// ale putImageData/getImageData z readPixels dziala.
function makeGlDoc() {
  return {
    createElement(tag) {
      const el = { tagName: String(tag).toUpperCase(), width: 0, height: 0, _img: null, _glSeen: false };
      el.getContext = (type) => {
        if (type !== '2d') return null;
        return {
          drawImage(src) {
            if (src && src._img && src._img.data) el._img = { data: src._img.data, width: src._img.width, height: src._img.height };
            else if (src && src._webgl) el._glSeen = true;
          },
          getImageData(x, y, w, h) {
            const n = w * h * 4; const d = new Uint8ClampedArray(n);
            if (el._img && el._img.data) {
              for (let i = 0; i < n; i += 4) { d[i] = (i / 4) % 2 ? 60 : 210; d[i + 1] = 120; d[i + 2] = 190; d[i + 3] = 255; }
            }
            return { data: d };
          },
          createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; },
          putImageData(img) { el._img = { data: img.data, width: img.width, height: img.height }; }
        };
      };
      el.toDataURL = (type, q) => el._img ? ('data:' + type + ';base64,' + 'B'.repeat(500) + (q === 0.6 ? 'Q' : '') + '==') : 'data:,';
      return el;
    }
  };
}

test('S256b: Firefox — pusty drawImage z WebGL, fallback gl.readPixels daje JPEG 960 px', () => {
  const doc = makeGlDoc();
  let renders = 0;
  const gl = {
    RGBA: 6408, UNSIGNED_BYTE: 5121,
    readPixels(x, y, w, h, fmt, type, buf) {
      for (let i = 0; i < buf.length; i += 4) {
        buf[i] = (i / 4) % 251; buf[i + 1] = 100 + ((i / 4) % 50); buf[i + 2] = 180; buf[i + 3] = 255;
      }
    }
  };
  const scene = {
    scene: {}, camera: {},
    renderer: { domElement: { width: 1600, height: 900, _webgl: true }, render() { renders++; }, getContext() { return gl; } }
  };
  const dbg = {};
  const url = fb.captureShot(scene, { doc, debug: dbg });
  assert.ok(url && url.startsWith('data:image/jpeg;base64,'), 'JPEG z readPixels');
  assert.ok(url.includes('Q'), 'jakosc 0.6');
  assert.equal(dbg.ok, true);
  assert.equal(dbg.strategy, 'gl-readPixels');
  assert.equal(dbg.w, 960, 'max 960 px szerokosci');
  assert.equal(dbg.h, 540, 'proporcje 16:9');
  assert.ok(renders >= 2, 'swiezy render przed readPixels');
});

test('S256b: captureShotRetry ponawia w kolejnej klatce i zwraca powod niepowodzenia', async () => {
  const doc = makeDoc();
  const dom = { _w: 0, height: 600, get width() { return this._w; } };
  let renders = 0;
  const scene = { scene: {}, camera: {}, renderer: { domElement: dom, render() { renders++; } } };
  const res = await fb.captureShotRetry(scene, {
    doc, attempts: 2,
    raf: (fn) => { dom._w = 800; setTimeout(fn, 0); } // druga proba: kanwa ma juz wymiary
  });
  assert.ok(res.url && res.url.startsWith('data:image/jpeg;base64,'), 'zrzut udal sie w 2. probie');
  assert.equal(res.debug.ok, true);
  assert.equal(res.debug.attempt, 2);
  assert.equal(res.debug.attempts.length, 2);
  assert.equal(res.debug.attempts[0].ok, false);
  assert.match(res.debug.attempts[0].reason, /canvas_0x/, 'powod 1. proby');
  assert.equal(res.debug.strategy, '2d-drawImage');
  // brak sceny -> od razu null z powodem, bez wyjatku
  const none = await fb.captureShotRetry(null, { doc, attempts: 1 });
  assert.equal(none.url, null);
  assert.equal(none.debug.reason, 'no_scene');
});

test('S256b: dialog ze zrzutem — checkbox domyslnie ON, miniatura, shot+shotMeta w POST', async () => {
  i18n.setLang('pl');
  const doc = makeDoc();
  const win = makeWin(false);
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    if (url === '/api/health') {
      if (opts && opts.method === 'HEAD') return { ok: true, status: 200 };
      return jsonRes(200, { ok: true, service: 'stolarz-orders' });
    }
    if (url === '/api/feedback') return jsonRes(201, { ok: true, id: '20261225-121530-ab12cd', ts: '2026-12-25T11:15:30.000Z' });
    return { ok: false, status: 404 };
  };
  let renders = 0;
  const fakeScene = { scene: {}, camera: {}, renderer: { domElement: { width: 800, height: 600 }, render() { renders++; } } };
  const fakeStore = {
    workMode: 'construction', room: { width: 4000, height: 2600, depth: 3000 },
    state: { name: 'Test S256b', elements: [] }, selectedId: null, multiSelect: [],
    tool: 'resize', sun: { enabled: true }, getEl() { return null; }
  };
  const st = await fb.initFeedback({ doc, win, fetchImpl, deps: { scene: fakeScene, store: fakeStore } });
  assert.equal(st.visible, true);
  doc.getElementById('btn-feedback').click();
  const shown = await waitForCond(() => !doc.getElementById('fb-shot-row').classList.contains('hidden'));
  assert.equal(shown, true, 'wiersz zrzutu pokazany po udanym zrzucie');
  assert.equal(doc.getElementById('fb-shot').checked, true, 'checkbox „Dolacz zrzut” domyslnie zaznaczony');
  const thumb = doc.getElementById('fb-thumb');
  assert.match(thumb.src, /^data:image\/jpeg;base64,/, 'miniatura JPEG');
  assert.ok(renders >= 1, 'render wymuszony');
  assert.equal(win.__s256LastCapture && win.__s256LastCapture.ok, true, 'debug ostatniego zrzutu');
  doc.getElementById('fb-text').value = 'Uwaga ze zrzutem';
  doc.getElementById('fb-send').click();
  const sent = await waitForCond(() => calls.some((c) => c.url === '/api/feedback'));
  assert.equal(sent, true);
  const body = JSON.parse(calls.find((c) => c.url === '/api/feedback').opts.body);
  assert.match(body.shot, /^data:image\/jpeg;base64,/);
  assert.equal(body.context.mode, 'construction');
  assert.equal(body.context.shotMeta.strategy, '2d-drawImage');
  assert.ok(body.context.shotMeta.w <= 960);
  assert.equal(body.context.shotSkipped, undefined);
});
