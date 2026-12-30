// S347: diagnostyka zdarzen pilota/myszki na TV + poprawki przejecia wskaznika (S301 pointerNav).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as tv from '../../public/js/tv-mode.js';
import * as diag from '../../public/js/tv-diag.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const APP = readAppSrc();
const TVJS = read('public/js/tv-mode.js');
const DIAGJS = read('public/js/tv-diag.js');
const CSS = read('public/style.css');

test('S347: ?tvdiag=1 wlacza tryb TV i nakladke diagnostyczna', () => {
  assert.equal(tv.detectTvMode({ search: '?tvdiag=1', userAgent: 'Mozilla/5.0 Chrome/131', hoverNone: false }), true);
  assert.equal(tv.detectTvMode({ search: '?tvdiag=true', userAgent: 'Mozilla/5.0 Chrome/131', hoverNone: false }), true);
  assert.equal(tv.detectTvMode({ search: '?tvdiag=0', userAgent: 'Mozilla/5.0 Chrome/131', hoverNone: false }), false);
  assert.equal(tv.detectTvMode({ search: '?tv=0&tvdiag=1', userAgent: 'Mozilla/5.0 Chrome/131', hoverNone: false }), false, 'jawne ?tv=0 wygrywa');
  assert.equal(diag.tvDiagWanted('?tvdiag=1'), true);
  assert.equal(diag.tvDiagWanted('?x=1&tvdiag=true'), true);
  assert.equal(diag.tvDiagWanted('?tvdiag=0'), false);
  assert.equal(diag.tvDiagWanted(''), false);
  assert.equal(diag.tvDiagWanted(null), false);
});

test('S347: pointerNavDelta — movementX/Y (pointer lock/capture) gdy clientX stoi w miejscu', () => {
  // pointer lock: clientX/Y stale, movementX/Y niesie ruch strzalki
  const lock = tv.pointerNavDelta({ clientX: 480, clientY: 270, movementX: 40, movementY: 0 }, { x: 480, y: 270 });
  assert.equal(lock.usedMovement, true);
  assert.equal(lock.dx, 40);
  assert.equal(lock.dy, 0);
  assert.equal(tv.pointerNavAction(lock.dx, lock.dy).action, 'right');
  const lockUp = tv.pointerNavDelta({ clientX: 480, clientY: 270, movementX: 0, movementY: -55 }, { x: 480, y: 270 });
  assert.equal(lockUp.usedMovement, true);
  assert.equal(tv.pointerNavAction(lockUp.dx, lockUp.dy).action, 'up');
  // brak movement -> roznica clientX/Y jak w S301
  const mv = tv.pointerNavDelta({ clientX: 120, clientY: 90 }, { x: 90, y: 92 });
  assert.equal(mv.usedMovement, false);
  assert.equal(mv.dx, 30);
  assert.equal(mv.dy, -2);
  assert.equal(tv.pointerNavAction(mv.dx, mv.dy).action, 'right');
  // pierwsze zdarzenie bez previous i bez movement = only first (nie skacze)
  const first = tv.pointerNavDelta({ clientX: 120, clientY: 90 }, null);
  assert.equal(first.first, true);
  assert.equal(first.dx, 0);
  const mvEmpty = tv.pointerNavDelta({ clientX: 120, clientY: 90 }, { x: 120, y: 90 });
  assert.equal(mvEmpty.dx, 0);
  assert.equal(mvEmpty.dy, 0);
});

test('S347: cel ruchu wskaznika — canvas/body/document i nakladki OK, przyciski/dialogi blokowane', () => {
  const doc = { body: { tagName: 'BODY' }, documentElement: { tagName: 'HTML' } };
  const mk = (tag, id, closestSel) => ({
    tagName: tag, id: id || '',
    closest(sel) { return closestSel && sel.indexOf(closestSel) >= 0 ? { tagName: 'DIV' } : null; }
  });
  assert.equal(tv.isPointerNavTarget(mk('CANVAS', 'canvas'), doc), true, 'canvas');
  assert.equal(tv.isPointerNavTarget(doc.body, doc), true, 'body');
  assert.equal(tv.isPointerNavTarget(doc.documentElement, doc), true, 'documentElement');
  assert.equal(tv.isPointerNavTarget(null, doc), true, 'brak targetu = document');
  assert.equal(tv.isPointerNavTarget(mk('DIV', 'tv-hud'), doc), true, 'nakladka HUD z pointer-events:none tez nawiguje');
  assert.equal(tv.isPointerNavTarget(mk('BUTTON', 'tv-act-walk'), doc), false, 'przycisk doku');
  assert.equal(tv.isPointerNavTarget(mk('A', 'x'), doc), false, 'link');
  assert.equal(tv.isPointerNavTarget(mk('INPUT', 'x'), doc), false, 'input');
  assert.equal(tv.isPointerNavTarget(mk('SELECT', 'x'), doc), false, 'select');
  assert.equal(tv.isPointerNavTarget(mk('SPAN', '', 'button'), doc), false, 'dziecko przycisku');
  assert.equal(tv.isPointerNavTarget(mk('DIV', '', '.overlay:not(.hidden)'), doc), false, 'widoczny dialog/overlay');
  assert.equal(tv.isPointerNavTarget(mk('DIV', '', '[role="dialog"]'), doc), false, 'rola dialog');
  assert.equal(tv.isPointerNavTarget(mk('DIV', 'tv-dock', '#tv-dock'), doc), false, 'kontener doku (closest #tv-dock)');
});

test('S347: tv-mode.js — pointerNav z movementX/Y, target bez #canvas, mousemove/pointerrawupdate, keydown na window', () => {
  assert.ok(TVJS.includes("if (!isPointerNavTarget(e.target, doc)) { resetPointerNav(); return; }"), 'warunek targetu przez isPointerNavTarget');
  assert.ok(!TVJS.includes("if (!e.target || e.target.id !== 'canvas')"), 'nie wymaga juz target #canvas');
  assert.ok(TVJS.includes("const d = pointerNavDelta(e, hasPrev ? { x: pointerNav.lastX, y: pointerNav.lastY } : null);"), 'delta z movementX/Y');
  assert.ok(TVJS.includes("if (d.first && !d.usedMovement) return;"), 'pierwszy ruch bez movement tylko zapamietany');
  assert.ok(TVJS.includes("if (e.buttons) { resetPointerNav(); return; }"), 'S301: przytrzymany przycisk nadal blokuje');
  assert.ok(TVJS.includes('now - pointerNav.last < 260'), 'S301: cooldown = repeat');
  assert.ok(TVJS.includes("doc.addEventListener('pointermove', onPointerNav, true);"), 'S301: pointermove');
  assert.ok(TVJS.includes("doc.addEventListener('pointerrawupdate', onPointerNav, true);"), 'S347: pointerrawupdate');
  assert.ok(TVJS.includes("doc.addEventListener('mousemove', onPointerNav, true);"), 'S347: mousemove');
  assert.ok(TVJS.includes("if (e.type === 'mousemove' && pointerNav.lastPointerTs && now - pointerNav.lastPointerTs < 120) return;"), 'dedupe mousemove po pointer');
  assert.ok(TVJS.includes("if (e.type === 'pointermove' && pointerNav.lastRawTs && now - pointerNav.lastRawTs < 60) return;"), 'dedupe pointermove po pointerrawupdate');
  assert.ok(TVJS.includes("doc.addEventListener('keydown', handleKey, true);"), 'S249: keydown capture na document nadal jest');
  assert.ok(TVJS.includes("if (win && typeof win.addEventListener === 'function') win.addEventListener('keydown', handleKey, true);"), 'S347: keydown na window capture');
  assert.ok(TVJS.includes('if (seenKeyEvents.has(e)) return;') && TVJS.includes('seenKeyEvents.add(e);'), 'dedupe jednego eventu z window+document (brak podwojnych akcji)');
  assert.ok(TVJS.includes('if (state.diagOpen) return;'), 'diagnostyka wstrzymuje nawigacje TV');
  assert.ok(TVJS.includes('isDiagOpen: () => state.diagOpen,') && TVJS.includes('setDiagOpen: (on) => {'), 'API kontrolera: setDiagOpen');
  assert.ok(TVJS.includes('data-tv-action="diag"'), 'przycisk Diagnostyka pilota na ekranie startowym');
  assert.ok(TVJS.includes("if (action === 'diag') { try { if (typeof o.onDiag === 'function') o.onDiag(); } catch (err) {} return; }"), 'klikniecie przycisku otwiera diagnostyke');
  assert.ok(TVJS.includes('if (state.destroyed || state.diagOpen || state.screen !== \'presenting\') { resetPointerNav(); return; }'), 'pointerNav nie dziala gdy diag otwarty');
});

test('S347: format zdarzen — keydown/keyup i pointer/mouse z wszystkimi polami', () => {
  const kd = diag.formatTvDiagEvent({ type: 'keydown', key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37, which: 37, repeat: true, target: { tagName: 'CANVAS', id: 'canvas' }, defaultPrevented: true }, 1700000000123);
  assert.ok(kd.startsWith('22:13:20.123 keydown'), 'znacznik czasu UTC: ' + kd);
  for (const s of ['key=ArrowLeft', 'code=ArrowLeft', 'kc=37', 'which=37', 'rep=1', 'tgt=canvas#canvas', 'def=Y']) assert.ok(kd.includes(s), s + ' w: ' + kd);
  const ku = diag.formatTvDiagEvent({ type: 'keyup', key: 'Unidentified', code: '', keyCode: 10009, which: 10009, repeat: false, target: { tagName: 'BODY' }, defaultPrevented: false });
  assert.ok(ku.includes('key=Unidentified') && ku.includes('kc=10009') && ku.includes('rep=0') && ku.includes('tgt=body') && ku.includes('def=N'));
  const pm = diag.formatTvDiagEvent({ type: 'pointermove', pointerType: 'mouse', pointerId: 1, button: -1, buttons: 0, clientX: 480.4, clientY: 270.6, movementX: 12.34, movementY: -2.5, target: { tagName: 'CANVAS', id: 'canvas' }, defaultPrevented: false });
  for (const s of ['pointermove', 'btn=-1', 'btns=0', 'pt=mouse', 'pid=1', 'x=480', 'y=271', 'mx=12.3', 'my=-2.5', 'tgt=canvas#canvas', 'def=N']) assert.ok(pm.includes(s), s + ' w: ' + pm);
  const md = diag.formatTvDiagEvent({ type: 'mousedown', button: 0, buttons: 1, clientX: 10, clientY: 20, movementX: 0, movementY: 0, target: { tagName: 'DIV', id: 'tv-hud' } });
  assert.ok(md.includes('mousedown') && md.includes('btn=0') && md.includes('btns=1') && md.includes('tgt=div#tv-hud') && !md.includes('pt='), 'mousedown: ' + md);
  const cm = diag.formatTvDiagEvent({ type: 'contextmenu', button: 2, buttons: 2, clientX: 5, clientY: 6, target: null, defaultPrevented: true });
  assert.ok(cm.includes('contextmenu') && cm.includes('btn=2') && cm.includes('tgt=none') && cm.includes('def=Y'));
  const fi = diag.formatTvDiagEvent({ type: 'focusin', target: { tagName: 'BUTTON', id: 'tv-diag-close' }, relatedTarget: { tagName: 'DIV', id: 'tv-home' } });
  assert.ok(fi.includes('focusin') && fi.includes('tgt=button#tv-diag-close') && fi.includes('from=div#tv-home'));
  const wh = diag.formatTvDiagEvent({ type: 'wheel', deltaY: 120, clientX: 1, clientY: 2, target: { tagName: 'CANVAS', id: 'canvas' } });
  assert.ok(wh.includes('wheel') && wh.includes('dy=120'));
  assert.equal(diag.formatTvDiagEvent(null), '');
});

test('S347: tvDiagArrow — strzalki/OK/Powrot z pilota Tizen', () => {
  assert.equal(diag.tvDiagArrow({ type: 'keydown', key: 'Unidentified', keyCode: 37 }), '◀');
  assert.equal(diag.tvDiagArrow({ type: 'keydown', key: 'Unidentified', keyCode: 38 }), '▲');
  assert.equal(diag.tvDiagArrow({ type: 'keydown', key: 'Unidentified', keyCode: 39 }), '▶');
  assert.equal(diag.tvDiagArrow({ type: 'keydown', key: 'Unidentified', keyCode: 40 }), '▼');
  assert.equal(diag.tvDiagArrow({ type: 'keydown', keyCode: 294 }), 'OK');
  assert.equal(diag.tvDiagArrow({ type: 'keydown', keyCode: 10009 }), 'Powrót');
  assert.equal(diag.tvDiagArrow({ type: 'pointermove', keyCode: 37 }), '', 'pointermove to nie strzalka klawiatury');
  assert.equal(diag.tvDiagArrow({ type: 'keydown', key: 'KeyA', keyCode: 65 }), '');
});

test('S347: buildTvDiagText — naglowek TV diag, srodowisko, max 4000 znakow, ostatnie zdarzenia', () => {
  const env = { ua: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0)', w: 960, h: 540, dpr: 1.5, sw: 1920, sh: 1080, touch: false, hoverNone: true };
  const text = diag.buildTvDiagText(['ev1', 'ev2'], env);
  assert.ok(text.startsWith('TV diag: '), 'prefix');
  assert.ok(text.includes('win=960x540') && text.includes('dpr=1.5') && text.includes('screen=1920x1080'), 'env');
  assert.ok(text.includes('UA=Mozilla/5.0 (SMART-TV') && text.includes('hoverNone=1'), 'UA');
  assert.ok(text.includes('ev1') && text.includes('ev2') && text.indexOf('ev1') < text.indexOf('ev2'), 'kolejnosc');
  // 500 dlugich zdarzen -> tylko ostatnie 200, tekst <= 4000, najnowsze zostaje, najstarsze wypadaja
  const many = [];
  for (let i = 0; i < 500; i++) many.push('E' + String(i).padStart(4, '0') + ' ' + 'x'.repeat(280));
  const big = diag.buildTvDiagText(many, env);
  assert.ok(big.length <= diag.TV_DIAG_TEXT_MAX, 'limit 4000: ' + big.length);
  assert.ok(big.startsWith('TV diag: '), 'naglowek nie uciety');
  assert.ok(big.includes('E0499'), 'najnowsze zdarzenie jest');
  assert.ok(!big.includes('E0000'), 'najstarsze poza limitem 200');
  assert.ok(!big.includes('E0299'), 'zdarzenia spoza ostatnich 200 pomijane');
  assert.ok(big.includes('pominięto starszych'), 'adnotacja o pominetych');
  const empty = diag.buildTvDiagText([], env);
  assert.ok(empty.startsWith('TV diag: ') && empty.includes('win=960x540'));
});

test('S347: buildTvDiagPayload + sendTvDiag — POST /api/feedback (same-origin, bez logowania)', async () => {
  const payload = diag.buildTvDiagPayload(['a', 'b'], { ua: 'Tizen', w: 960, h: 540, dpr: 1 });
  assert.equal(payload.context.demo, null);
  assert.equal(payload.context.project, 'TV diag');
  assert.equal(payload.context.win, '960x540');
  assert.ok(payload.text.startsWith('TV diag: '));
  const calls = [];
  const mockFetch = async (url, opts) => { calls.push({ url, opts }); return { ok: true, status: 201, json: async () => ({ ok: true, id: 'x' }) }; };
  const res = await diag.sendTvDiag(payload, mockFetch);
  assert.equal(res.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/feedback');
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.headers['Content-Type'], 'application/json');
  const body = JSON.parse(calls[0].opts.body);
  assert.equal(body.text, payload.text);
  assert.equal(body.context.project, 'TV diag');
  assert.equal(body.shot, undefined, 'bez zrzutu');
  // blad serwera -> wyjatek z kodem
  const bad = async () => ({ ok: false, status: 413, json: async () => ({ error: 'too_big', message: 'Za dlugie' }) });
  await assert.rejects(() => diag.sendTvDiag(payload, bad), (err) => err.status === 413 && err.code === 'too_big');
});

test('S347: lokalny log w localStorage — ostatnie 200, parsing odporny na smieci', () => {
  let events = [];
  for (let i = 0; i < 250; i++) events = diag.pushTvDiagEvent(events, 'line ' + i);
  assert.equal(events.length, 200);
  assert.equal(events[0], 'line 50');
  assert.equal(events[events.length - 1], 'line 249');
  const store = { m: {}, getItem(k) { return this.m[k] == null ? null : this.m[k]; }, setItem(k, v) { this.m[k] = String(v); } };
  diag.writeTvDiagLog(store, events);
  assert.ok(store.m[diag.TV_DIAG_STORAGE_KEY]);
  const back = diag.readTvDiagLog(store);
  assert.equal(back.length, 200);
  assert.equal(back[0], 'line 50');
  store.m[diag.TV_DIAG_STORAGE_KEY] = '{nie json';
  assert.deepEqual(diag.readTvDiagLog(store), []);
  store.m[diag.TV_DIAG_STORAGE_KEY] = JSON.stringify([1, 'ok', null, { a: 1 }, '']);
  assert.deepEqual(diag.readTvDiagLog(store), ['ok']);
  assert.deepEqual(diag.parseTvDiagStorage(null), []);
});

test('S347: tv-diag.js — nakladka ma wszystkie zdarzenia, przyciski, capture test i zapis lokalny', () => {
  for (const t of ['keydown', 'keyup', 'mousedown', 'mouseup', 'mousemove', 'pointerdown', 'pointerup', 'pointermove', 'click', 'contextmenu', 'touchstart', 'focusin', 'blur', 'wheel']) {
    assert.ok(DIAGJS.includes("'" + t + "'"), 'nasluch zdarzenia: ' + t);
  }
  assert.ok(DIAGJS.includes('pointerrawupdate'), 'pointerrawupdate w liscie');
  for (const label of ['Wyczyść', 'Zamknij', 'Wyślij log do nas', 'Test przechwycenia']) assert.ok(DIAGJS.includes('>' + label + '<'), 'przycisk: ' + label);
  assert.ok(DIAGJS.includes('KURSOR: dx=') && DIAGJS.includes('STRZAŁKI: '), 'wskazniki kursora i strzalek');
  assert.ok(DIAGJS.includes('pointerNavDelta(e, hasPrev ? { x: state.lastX, y: state.lastY } : null)'), 'KURSOR: dx/dy z movement/client');
  assert.ok(DIAGJS.includes('pointerNavAction(d.dx, d.dy)'), 'STRZALKI takze z ruchu kursora');
  assert.ok(DIAGJS.includes('requestPointerLock') && DIAGJS.includes('setPointerCapture') && DIAGJS.includes('pointerlockchange'), 'test przechwycenia');
  assert.ok(DIAGJS.includes("target.addEventListener(type, fn, true);"), 'nasluch capture (widzi zdarzenia zanim TV je skonsumuje)');
  assert.ok(DIAGJS.includes('window.__tvDiag') === false, 'modul nie zalezy od globala (wire w app.js)');
  assert.ok(DIAGJS.includes("if (e.key === 'F9'") && DIAGJS.includes("toLowerCase() === 'd'"), 'skrot F9 / Ctrl+Alt+D');
  assert.ok(DIAGJS.includes("toast('Wysłano'"), 'toast Wyslano');
  assert.ok(DIAGJS.includes('stolarz_tvdiag_log'), 'klucz localStorage');
  assert.ok(DIAGJS.includes('if (!listEl || state.destroyed) return;'), 'render listy');
});

test('S347: integracja app.js + CSS — przycisk na starcie TV, auto ?tvdiag=1, style w @media all', () => {
  assert.ok(APP.includes("import * as tvDiag from './js/tv-diag.js';"), 'import tvDiag');
  assert.ok(APP.includes('window.__tvDiag = tvDiag.initTvDiag({'), 'inicjalizacja nakladki');
  assert.ok(APP.includes('onOpen: () => { try { if (window.__tvMode && window.__tvMode.setDiagOpen) window.__tvMode.setDiagOpen(true); } catch (err) {} }'), 'onOpen wstrzymuje nawigacje TV');
  assert.ok(APP.includes('onClose: () => { try { if (window.__tvMode && window.__tvMode.setDiagOpen) window.__tvMode.setDiagOpen(false); if (window.__tvMode && window.__tvMode.restoreFocus) window.__tvMode.restoreFocus(); } catch (err) {} }'), 'onClose wznawia nawigacje TV i fokus');
  assert.ok(TVJS.includes('restoreFocus: () => restoreFocusSoon(),'), 'restoreFocus w API kontrolera');
  assert.ok(APP.includes('if (tvDiag.tvDiagWanted(location.search)) window.__tvDiag.open();'), 'auto-open ?tvdiag=1');
  assert.ok(APP.includes("onDiag: () => { try { if (window.__tvDiag) window.__tvDiag.open(); } catch (err) {} }"), 'przycisk Diagnostyka pilota');
  const start = CSS.indexOf('S347: nakladka diagnostyczna TV');
  assert.ok(start > 0, 'blok CSS S347');
  const block = CSS.slice(CSS.lastIndexOf('/*', start));
  assert.ok(block.includes('@media all {'), 'S347 w @media all (nie lamie skanerow tylko-@media)');
  const tops = block.split('\n').filter((l) => /^[^ @\/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'tylko @media na najwyzszym poziomie S347');
  assert.match(block, /#tv-diag \.tv-diag-btns button \{[^}]*font-size: 18px;[^}]*min-height: 46px;/);
  assert.match(block, /#tv-diag \.tv-diag-box \{[^}]*font-size: 18px;/);
  assert.match(block, /\.tv-home-diag \{[^}]*font-size: 17px;/);
  let depth = 0;
  for (const ch of block) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy S347');
});
