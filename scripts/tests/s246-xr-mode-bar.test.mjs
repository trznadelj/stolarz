// S246: segmenty VR/AR w pasku trybow (za Prezentacja) — widoczne tylko na kompatybilnych urzadzeniach.
// Test statyczny (HTML/CSS/JS) + czysta logika xr-mode-bar.js z mockiem navigator.xr.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as xrModeBar from '../../public/js/xr-mode-bar.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();
const s246Start = CSS.indexOf('S246: segmenty VR/AR');
const S246 = s246Start >= 0 ? CSS.slice(s246Start) : '';
const topbarHtml = HTML.slice(HTML.indexOf('<header id="topbar">'), HTML.indexOf('</header>'));
const groupHtml = topbarHtml.slice(topbarHtml.indexOf('id="mode-group"'), topbarHtml.indexOf('</div>', topbarHtml.indexOf('id="mode-group"')));
const navStart = topbarHtml.indexOf('id="mode-seg-mobile"');
const navHtml = topbarHtml.slice(navStart, topbarHtml.indexOf('</nav>', navStart));

const UA_MOBILE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const UA_OCULUS = 'Mozilla/5.0 (X11; Linux x86_64; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/32.0 Chrome/124.0 VR Safari/537.36';
const UA_PICO = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) PicoBrowser/6.0 Chrome/124.0 VR Safari/537.36';
const UA_DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

function makeBtn(kind) {
  const classes = new Set(['mode-xr-btn']);
  const attrs = { 'aria-hidden': 'true' };
  return {
    dataset: { xr: kind },
    attrs,
    onclick: null,
    classList: {
      toggle(name, on) { if (on) classes.add(name); else classes.delete(name); return on; },
      contains(name) { return classes.has(name); }
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return k in attrs ? attrs[k] : null; }
  };
}
function makeDoc(btns) {
  return { querySelectorAll(sel) { return sel === '.mode-xr-btn' ? btns : []; } };
}

test('S246: blok CSS na koncu style.css, tylko @media na najwyzszym poziomie, zbalansowane nawiasy', () => {
  assert.ok(s246Start > CSS.indexOf('S245: ergonomia mobilna'), 'S246 po S245');
  assert.ok(S246.length > 500, 'blok S246 w style.css');
  let depth = 0;
  for (const ch of S246) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy');
  const tops = S246.split('\n').filter((l) => /^[^ @\/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'tylko @media na najwyzszym poziomie (testy S245/S168/S171 skanuja ogon)');
});

test('S246: VR i AR sa w pasku trybow za Prezentacja (mobile i desktop), domyslnie ukryte', () => {
  for (const [label, seg] of [['desktop', groupHtml], ['mobile', navHtml]]) {
    const modes = [...seg.matchAll(/data-mode="([a-z]+)"/g)].map((m) => m[1]);
    assert.deepEqual(modes, ['plan', 'construction', 'furniture', 'presentation'], label + ': 4 tryby bez zmian');
    const pres = seg.indexOf('data-mode="presentation"');
    const vr = seg.indexOf('data-xr="vr"');
    const ar = seg.indexOf('data-xr="ar"');
    assert.ok(vr > pres && ar > vr, label + ': kolejnosc Prezentacja -> VR -> AR');
    assert.ok(seg.includes('class="mode-xr-btn" type="button" data-xr="vr"'), label + ': przycisk VR (klasa mode-xr-btn, bez data-mode)');
    assert.ok(seg.includes('class="mode-xr-btn" type="button" data-xr="ar"'), label + ': przycisk AR');
    assert.equal((seg.match(/class="mode-xr-btn/g) || []).length, 2, label + ': dokladnie VR + AR');
    assert.ok(seg.includes('aria-hidden="true"'), label + ': domyslnie aria-hidden');
    assert.ok(seg.includes('tabindex="-1"'), label + ': domyslnie poza tab-orders');
    assert.ok(/<span class="ms-ico"[^>]*>[^<]+<\/span><span class="ms-lbl">VR<\/span>/.test(seg) || seg.includes('<span class="ms-lbl">VR</span>'), label + ': ikona + podpis VR');
    assert.ok(seg.includes('<span class="ms-lbl">AR</span>'), label + ': ikona + podpis AR');
  }
  // s245: nav nadal ma dokladnie 4 przyciski .mode-seg-btn (VR/AR to osobna klasa)
  assert.equal((navHtml.match(/class="mode-seg-btn/g) || []).length, 4, 'S245: 4 segmenty trybow bez zmian');
  // S272: VR/AR zniknely z menu Pomoc - sa wylacznie trybami w pasku trybow
  assert.ok(!HTML.includes('id="btn-vr"'), 'brak #btn-vr w menu Pomoc (S272)');
  assert.ok(!HTML.includes('id="btn-ar"'), 'brak #btn-ar w menu Pomoc (S272)');
  assert.ok(!HTML.includes('id="btn-ar-assembly"'), 'brak #btn-ar-assembly w menu Pomoc (S272)');
});

test('S246: CSS ukrywa VR/AR domyslnie i pokazuje tylko z .xr-supported; 6 kolumn na telefonie', () => {
  // desktop
  assert.match(S246, /@media \(min-width: 821px\) \{[^}]*#mode-group \.mode-xr-btn \{ display: none;/);
  assert.match(S246, /#mode-group \.mode-xr-btn\.xr-supported \{ display: inline-flex; \}/);
  // mobile
  assert.match(S246, /#mode-seg-mobile \.mode-xr-btn \{ display: none; min-width: 0; min-height: var\(--tap\); height: 46px;/);
  assert.match(S246, /#mode-seg-mobile \.mode-xr-btn\.xr-supported \{ display: flex; \}/);
  // siatka S245 (grid-auto-columns: minmax(0,1fr)) daje 6 rownych kolumn gdy VR/AR widoczne, 4 gdy ukryte
  const s245Mobile = CSS.slice(CSS.indexOf('S245: ergonomia mobilna'), s246Start);
  assert.match(s245Mobile, /#mode-seg-mobile \{[^}]*grid-auto-flow: column; grid-auto-columns: minmax\(0, 1fr\)/);
  // landscape: wezsze segmenty VR/AR + overflow-x, zeby 6 segmentow nie rozjechalo paska
  const landStart = S246.indexOf('@media (pointer: coarse) and (max-width: 960px) and (max-height: 500px)');
  assert.ok(landStart >= 0, 'blok landscape S246');
  const land = S246.slice(landStart);
  assert.match(land, /#topbar \{ overflow-x: auto; \}/);
  assert.match(land, /#mode-seg-mobile \.mode-xr-btn \{[^}]*min-width: 44px;/);
  // 320 px portrait: 6 kolumn 1fr z min-width:0 -> kazda ~46 px, tap 46 px, bez overflow
  assert.match(S246, /#mode-seg-mobile \.mode-xr-btn \{[^}]*min-width: 0;[^}]*height: 46px;/);
});

test('S246: brak WebXR / http -> VR i AR ukryte', async () => {
  const btns = [makeBtn('vr'), makeBtn('ar')];
  const doc = makeDoc(btns);
  const support = await xrModeBar.initXrModeBar({ document: doc, navigator: {}, secure: true });
  assert.deepEqual(support, { vr: false, ar: false });
  for (const b of btns) {
    assert.equal(b.classList.contains('xr-supported'), false);
    assert.equal(b.getAttribute('aria-hidden'), 'true');
    assert.equal(b.getAttribute('tabindex'), '-1');
  }
});

test('S246: mock navigator.xr — tylko wspierane tryby widoczne (VR, AR lub oba)', async () => {
  const cases = [
    [UA_OCULUS, { vr: true, ar: false }, true, false],
    [UA_MOBILE, { vr: false, ar: true }, false, true],
    [UA_OCULUS, { vr: true, ar: true }, true, true],
    [UA_MOBILE, { vr: true, ar: true }, false, true], // S246b: telefon z Cardboard (immersive-vr=true) nie pokazuje VR, AR tak
    [UA_DESKTOP, { vr: true, ar: false }, false, false], // S246b: desktop bez UA gogli VR ukrywa VR
    [UA_MOBILE, { vr: false, ar: false }, false, false]
  ];
  for (const [ua, flag, vrOut, arOut] of cases) {
    const nav = { userAgent: ua, xr: { isSessionSupported: async (type) => (type === 'immersive-vr' ? flag.vr : type === 'immersive-ar' ? flag.ar : false) } };
    const btns = [makeBtn('vr'), makeBtn('ar')];
    const support = await xrModeBar.initXrModeBar({ document: makeDoc(btns), navigator: nav, secure: true });
    assert.deepEqual(support, { vr: vrOut, ar: arOut }, 'support dla ' + ua.slice(0, 50));
    assert.equal(btns[0].classList.contains('xr-supported'), vrOut, 'VR xr-supported (' + ua.slice(0, 30) + ')');
    assert.equal(btns[1].classList.contains('xr-supported'), arOut, 'AR xr-supported (' + ua.slice(0, 30) + ')');
    assert.equal(btns[0].classList.contains('xr-supported'), vrOut, 'VR xr-supported');
    assert.equal(btns[1].classList.contains('xr-supported'), arOut, 'AR xr-supported');
    assert.equal(btns[0].getAttribute('aria-hidden'), vrOut ? 'false' : 'true');
    assert.equal(btns[1].getAttribute('aria-hidden'), arOut ? 'false' : 'true');
    assert.equal(btns[0].getAttribute('tabindex'), vrOut ? '0' : '-1');
    assert.equal(btns[1].getAttribute('tabindex'), arOut ? '0' : '-1');
  }
});

test('S246: isSessionSupported rzuca blad / zwraca false -> ukryte; insecure context -> ukryte', async () => {
  const throwing = { xr: { isSessionSupported: async () => { throw new Error('boom'); } } };
  const b1 = [makeBtn('vr'), makeBtn('ar')];
  assert.deepEqual(await xrModeBar.initXrModeBar({ document: makeDoc(b1), navigator: throwing, secure: true }), { vr: false, ar: false });
  assert.equal(b1[0].classList.contains('xr-supported'), false);
  // http (nie secure): nawet gdy navigator.xr istnieje, nie pokazujemy
  const supported = { xr: { isSessionSupported: async () => true } };
  const b2 = [makeBtn('vr'), makeBtn('ar')];
  assert.deepEqual(await xrModeBar.initXrModeBar({ document: makeDoc(b2), navigator: supported, secure: false }), { vr: false, ar: false });
  assert.equal(b2[0].classList.contains('xr-supported'), false);
  assert.equal(b2[1].classList.contains('xr-supported'), false);
});

test('S246b: VR tylko na goglach (UA OculusBrowser/Quest/Pico/VR), nigdy na zwyklym telefonie; AR zostaje na telefonie', async () => {
  assert.equal(xrModeBar.looksLikeVrDevice({ userAgent: UA_OCULUS }), true, 'OculusBrowser');
  assert.equal(xrModeBar.looksLikeVrDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 12; Meta Quest 2) AppleWebKit/537.36 Chrome/124.0' }), true, 'Meta Quest');
  assert.equal(xrModeBar.looksLikeVrDevice({ userAgent: UA_PICO }), true, 'Pico');
  assert.equal(xrModeBar.looksLikeVrDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 12) VR Browser' }), true, 'VR w UA');
  assert.equal(xrModeBar.looksLikeVrDevice({ userAgent: UA_MOBILE }), false, 'Android mobile');
  assert.equal(xrModeBar.looksLikeVrDevice({ userAgent: UA_IPHONE }), false, 'iPhone');
  assert.equal(xrModeBar.looksLikeVrDevice({ userAgent: UA_DESKTOP }), false, 'desktop bez gogli');
  assert.equal(xrModeBar.looksLikeVrDevice({}), false, 'brak UA');
  assert.equal(xrModeBar.looksLikeVrDevice(null), false, 'brak navigatora');

  // Zwykly telefon: przegladarka raportuje immersive-vr=true (Cardboard) — VR nadal ukryty, AR widoczny.
  const phoneNav = { userAgent: UA_MOBILE, xr: { isSessionSupported: async () => true } };
  const btns = [makeBtn('vr'), makeBtn('ar')];
  const support = await xrModeBar.initXrModeBar({ document: makeDoc(btns), navigator: phoneNav, secure: true });
  assert.deepEqual(support, { vr: false, ar: true }, 'telefon: VR ukryty, AR widoczny');
  assert.equal(btns[0].classList.contains('xr-supported'), false, 'VR ukryty na telefonie');
  assert.equal(btns[1].classList.contains('xr-supported'), true, 'AR widoczny na telefonie');
  assert.equal(btns[0].getAttribute('aria-hidden'), 'true');
  assert.equal(btns[1].getAttribute('aria-hidden'), 'false');

  // iPhone: to samo co Android mobile.
  const iphoneNav = { userAgent: UA_IPHONE, xr: { isSessionSupported: async (t) => t === 'immersive-vr' } };
  const ib = [makeBtn('vr'), makeBtn('ar')];
  assert.deepEqual(await xrModeBar.initXrModeBar({ document: makeDoc(ib), navigator: iphoneNav, secure: true }), { vr: false, ar: false });
  assert.equal(ib[0].classList.contains('xr-supported'), false, 'VR ukryty na iPhone');

  // Gogle: VR widoczny.
  const questNav = { userAgent: UA_OCULUS, xr: { isSessionSupported: async (t) => t === 'immersive-vr' } };
  const qb = [makeBtn('vr'), makeBtn('ar')];
  assert.deepEqual(await xrModeBar.initXrModeBar({ document: makeDoc(qb), navigator: questNav, secure: true }), { vr: true, ar: false });
  assert.equal(qb[0].classList.contains('xr-supported'), true, 'VR widoczny na Quest');
  assert.equal(qb[1].classList.contains('xr-supported'), false, 'AR nie gdy brak wsparcia');
});

test('S246/S272: klikniecie segmentu VR/AR wola enterVrMode/enterArMode — nie duplikuje logiki', async () => {
  const calls = [];
  const btns = [makeBtn('vr'), makeBtn('ar')];
  const nav = { userAgent: UA_OCULUS, xr: { isSessionSupported: async () => true } };
  await xrModeBar.initXrModeBar({
    document: makeDoc(btns), navigator: nav, secure: true,
    onEnter: (kind) => calls.push(kind)
  });
  assert.equal(typeof btns[0].onclick, 'function');
  assert.equal(typeof btns[1].onclick, 'function');
  let prevented = false;
  btns[0].onclick({ preventDefault() { prevented = true; } });
  btns[1].onclick(null);
  assert.deepEqual(calls, ['vr', 'ar']);
  assert.equal(prevented, true);
  // S272: app.js nie deleguje do przyciskow menu — wola enterVrMode/enterArMode (lazy import vr.js/ar.js + session)
  assert.ok(APP.includes("import * as xrModeBar from './js/xr-mode-bar.js';"), 'import modulu');
  assert.ok(APP.includes('async function enterVrMode()'), 'enterVrMode w app.js');
  assert.ok(APP.includes('async function enterArMode()'), 'enterArMode w app.js');
  assert.ok(APP.includes("if (kind === 'vr') enterVrMode(); else if (kind === 'ar') enterArMode();"), 'onEnter -> enterVrMode/enterArMode');
  assert.ok(!APP.includes("$(kind === 'vr' ? 'btn-vr' : 'btn-ar')"), 'brak delegacji click do przyciskow menu');
  assert.ok(APP.includes('xrModeBar.initXrModeBar({'), 'wywolanie init');
  assert.ok(APP.includes('initXrModeButtons();'), 'start w boot()');
  assert.ok(APP.includes('secure && typeof navigator !=='),
    'brak secure context => navigator=null (ukryte)');
  // logika requestSession zostaje w vr.js / ar.js
  const vrSrc = read('public/js/vr.js');
  const arSrc = read('public/js/ar.js');
  assert.match(vrSrc, /requestSession\('immersive-vr'/);
  assert.match(arSrc, /requestSession\('immersive-ar'/);
  assert.match(arSrc, /isSessionSupported\('immersive-ar'\)/);
});
