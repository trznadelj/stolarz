// S428: globalny straznik startu — widoczny komunikat + "Zgłoś uwagę" zamiast cichej smierci modulu app.js,
// oraz statyczny straznik: top-level app.js nie odwoluje sie do identyfikatorow zadeklarowanych wewnatrz funkcji.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = readAppSrc();
const HTML = read('public/index.html');

function makeEl(tag) {
  const el = {
    tagName: String(tag || '').toUpperCase(), id: '', className: '', textContent: '', innerHTML: '', type: '',
    style: {}, children: [], parentNode: null, attrs: {}, listeners: {},
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); },
    getAttribute(k) { return this.attrs[k] != null ? this.attrs[k] : null; },
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); return c; },
    addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); },
    click() { (this.listeners.click || []).forEach((fn) => fn({ target: this, preventDefault() {} })); }
  };
  return el;
}
function findById(root, id) {
  if (!root) return null;
  if (root.id === id) return root;
  for (const c of (root.children || [])) { const f = findById(c, id); if (f) return f; }
  return null;
}
function makeDoc() {
  const body = makeEl('body');
  const root = makeEl('html');
  root.appendChild(body);
  return {
    readyState: 'complete', documentElement: root, body,
    createElement: makeEl,
    getElementById(id) { return findById(root, id); },
    querySelectorAll() { return []; },
    addEventListener() {}
  };
}

test('S428 (1): inline guard w index.html — error/unhandledrejection pokazuje komunikat i Zgłoś uwagę', () => {
  assert.ok(HTML.includes("window.addEventListener('error'"), 'globalny listener error w head');
  assert.ok(HTML.includes("window.addEventListener('unhandledrejection'"), 'globalny listener unhandledrejection');
  assert.ok(HTML.includes('window.__showEditorBootError'), 'globalna funkcja pokazujaca blad startu');
  assert.ok(HTML.includes('__showEditorBootError'), 'guard inline w index.html');
  assert.ok(HTML.indexOf('__showEditorBootError') < HTML.indexOf('<script type="module" src="app.js">'), 'guard przed app.js');
  const blocks = HTML.match(/<script>[\s\S]*?<\/script>/g) || [];
  const src = blocks.find((b) => b.includes('__showEditorBootError'));
  assert.ok(src, 'inline guard script');
  const code = src.replace(/^<script>/, '').replace(/<\/script>$/, '');
  const doc = makeDoc();
  const listeners = {};
  const win = {
    addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
    location: { reload() { win.reloads = (win.reloads || 0) + 1; } },
    console: { error() {} },
    __hideSplash() {}
  };
  new Function('window', 'document', 'localStorage', code)(win, doc, { getItem() { return null; } });
  assert.equal(typeof win.__showEditorBootError, 'function');
  assert.equal(win.__stolarzBooted, false);
  win.__showEditorBootError(new Error('ReferenceError: setToolUI is not defined'));
  const panel = doc.getElementById('boot-error');
  assert.ok(panel, 'widoczny panel #boot-error');
  const text = JSON.stringify(panel.children.map((c) => [c.textContent, (c.children || []).map((x) => x.textContent)]));
  assert.ok(text.includes('Nie udało się uruchomić edytora — odśwież stronę / zgłoś uwagę'), 'czytelny komunikat PL');
  const report = doc.getElementById('boot-error-report');
  assert.ok(report && report.textContent === 'Zgłoś uwagę', 'przycisk Zgłoś uwagę');
  const reload = doc.getElementById('boot-error-reload');
  assert.ok(reload, 'przycisk Odśwież stronę');
  let opened = 0;
  win.__s256Feedback = { open() { opened++; } };
  report.click();
  assert.equal(opened, 1, 'Zgłoś uwagę otwiera feedback');
  reload.click();
  assert.equal(win.reloads, 1, 'Odśwież stronę przeładowuje');
  // error listener przed bootem tez pokazuje panel (na swiezym dokumencie)
  const doc2 = makeDoc();
  const listeners2 = {};
  const win2 = { addEventListener(t, fn) { (listeners2[t] = listeners2[t] || []).push(fn); }, location: { reload() {} }, console: { error() {} } };
  new Function('window', 'document', 'localStorage', code)(win2, doc2, { getItem() { return 'pl'; } });
  listeners2.error.forEach((fn) => fn({ error: new Error('boom'), message: 'boom' }));
  assert.ok(doc2.getElementById('boot-error'), 'error event => panel');
  // po udanym starcie (__stolarzBooted=true) bledy nie pokazuja panelu
  const doc3 = makeDoc();
  const listeners3 = {};
  const win3 = { addEventListener(t, fn) { (listeners3[t] = listeners3[t] || []).push(fn); }, location: { reload() {} }, console: { error() {} } };
  new Function('window', 'document', 'localStorage', code)(win3, doc3, { getItem() { return 'pl'; } });
  win3.__stolarzBooted = true;
  listeners3.error.forEach((fn) => fn({ error: new Error('later'), message: 'later' }));
  assert.equal(doc3.getElementById('boot-error'), null, 'po starcie bledy nie pokazuja panelu startu');
});

test('S428 (2): app.js — boot/bindEvents w try/catch, flaga __stolarzBooted i hook switchTool w zasiegu bindEvents', () => {
  assert.ok(APP.includes('window.__stolarzBooted = true'), 'flaga udanego startu');
  assert.ok(APP.includes('__showEditorBootError(err)'), 'catch wola globalny straznik');
  const bootLine = APP.split('\n').find((l) => l.includes('boot();') && l.includes('try {'));
  assert.ok(bootLine && bootLine.includes('catch (err)'), 'try/catch wokol boot()/bindEvents');
  assert.ok(bootLine.includes('hints.initHints()'), 'hints.initHints tez w try');
  assert.ok(APP.includes('store.hooks.switchTool = setToolUI'), 'switchTool widzi setToolUI (w bindEvents)');
  assert.ok(!/store\.hooks\.switchTool = \(t\)/.test(APP), 'brak martwego top-level switchTool z typeof poza zasiegiem');
  const hooksLine = APP.split('\n').find((l) => l.includes('store.hooks.setTool = setToolUI;'));
  assert.ok(hooksLine && hooksLine.includes('store.hooks.switchTool = setToolUI;'), 'oba hooki razem w bindEvents');
});

function stripCodeLine(line) {
  let out = '', i = 0, q = null;
  while (i < line.length) {
    const ch = line[i], nx = line[i + 1];
    if (q) {
      if (ch === '\\') { i += 2; continue; }
      if (ch === q) q = null;
      i++; continue;
    }
    if (ch === '/' && nx === '/') break;
    if (ch === '/' && nx === '*') { const end = line.indexOf('*/', i + 2); if (end < 0) break; i = end + 2; continue; }
    if (ch === "'" || ch === '"' || ch === '\x60') { q = ch; i++; continue; }
    out += ch; i++;
  }
  return out;
}

function scanTopLevelInnerRefs(src) {
  const lines = src.split('\n');
  const inner = new Set(), topOwn = new Set();
  const fnRe = /^\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/;
  const constFnRe = /^\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\(|function\b|[A-Za-z_$][\w$]*\s*=>)/;
  const topFnRe = /^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/;
  const topVarRe = /^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/;
  for (const line of lines) {
    if (/^\s+/.test(line)) {
      let m = fnRe.exec(line); if (m) inner.add(m[1]);
      m = constFnRe.exec(line); if (m) inner.add(m[1]);
    } else {
      let m = topFnRe.exec(line); if (m) topOwn.add(m[1]);
      m = topVarRe.exec(line); if (m) topOwn.add(m[1]);
      if (/^import\s/.test(line)) for (const im of line.matchAll(/[A-Za-z_$][\w$]*/g)) topOwn.add(im[0]);
    }
  }
  const globals = new Set(['window','document','console','setTimeout','clearTimeout','setInterval','clearInterval','requestAnimationFrame','cancelAnimationFrame','localStorage','sessionStorage','location','navigator','URLSearchParams','URL','performance','Math','JSON','Object','Array','String','Number','Boolean','Promise','Set','Map','Date','Error','RegExp','isFinite','parseInt','parseFloat','Intl','fetch','AbortController','Blob','FileReader','HTMLElement','CustomEvent','Event','Function','Symbol','undefined','NaN','Infinity','THREE','store','props','scene','interaction','i18n','templates','feedback','hints','boot']);
  const hits = [];
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (!line || /^\s/.test(line)) continue;
    let code = stripCodeLine(line);
    if (!code.trim()) continue;
    const trim = code.trim();
    if (/^(?:import|export\s+default|export\s+\{)/.test(trim)) continue;
    if (/^(?:export\s+)?(?:async\s+)?function\s/.test(trim)) continue;
    if (/^class\s/.test(trim)) continue;
    const params = new Set();
    for (const pm of code.matchAll(/\(([^()]*)\)\s*=>/g)) pm[1].split(',').forEach((x) => { const t = x.trim(); if (t) params.add(t); });
    for (const pm of code.matchAll(/([A-Za-z_$][\w$]*)\s*=>/g)) params.add(pm[1]);
    code = code.replace(/\([^()]*\)\s*=>/g, '=>').replace(/([A-Za-z_$][\w$]*)\s*=>/g, '=>');
    const ids = [...code.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)/g)].map((m) => m[1]);
    for (const id of ids) {
      if (params.has(id)) continue;
      if (inner.has(id) && !topOwn.has(id) && !globals.has(id)) hits.push({ line: li + 1, id, text: line.trim().slice(0, 180) });
    }
  }
  return hits;
}

test('S428 (3): statyczny straznik — top-level app.js nie uzywa identyfikatorow z wewnatrz funkcji', () => {
  const hits = scanTopLevelInnerRefs(APP);
  assert.deepEqual(hits, [], 'top-level odwołania do lokalnych identyfikatorów: ' + JSON.stringify(hits));
  const bad = "function bindEvents() {\n  const setToolUI = (t) => {};\n  store.hooks.setTool = setToolUI;\n}\nstore.hooks.switchTool = setToolUI;\n";
  const badHits = scanTopLevelInnerRefs(bad);
  assert.ok(badHits.some((h) => h.id === 'setToolUI'), 'straznik wykrywa setToolUI na top-level');
  const badTypeof = "function bindEvents() {\n  const setToolUI = (t) => {};\n}\nstore.hooks.switchTool = (t) => { if (typeof setToolUI === 'function') setToolUI(t); };\n";
  const badHits2 = scanTopLevelInnerRefs(badTypeof);
  assert.ok(badHits2.some((h) => h.id === 'setToolUI'), 'straznik wykrywa martwy typeof setToolUI na top-level');
  const inside = "function bindEvents() {\n  const setToolUI = (t) => {};\n  store.hooks.setTool = setToolUI;\n}\ntry { boot(); } catch (e) {}\n";
  assert.deepEqual(scanTopLevelInnerRefs(inside), []);
});
