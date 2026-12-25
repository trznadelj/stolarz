// S154: wskaźnik „Proszę czekać — przeliczam światło…” przy przeliczaniu światła.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import { checkI18nParity, tIn } from '../../public/js/i18n.js';
import { showBusy, hideBusy, isBusyVisible } from '../../public/js/busy.js';
import { withLightBusy, LIGHT_BUSY_DELAY, LIGHT_BUSY_DEBOUNCE, LIGHT_BUSY_SLOW_MS, __resetLightBusyForTests } from '../../public/js/light-busy.js';

const APP_SRC = await readFile(new URL('../../public/app.js', import.meta.url), 'utf8');
const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const KITCHEN_SRC = await readFile(new URL('../../public/js/kitchen.js', import.meta.url), 'utf8');
const LIGHT_SRC = await readFile(new URL('../../public/js/light-busy.js', import.meta.url), 'utf8');

// --- minimalny fake DOM dla busy.js (overlay + klasa hidden) ---
function makeStub(id) {
  const cls = new Set();
  const el = {
    id: id || '', textContent: '', style: {}, attrs: {}, children: [],
    setAttribute(k, v) { this.attrs[k] = String(v); },
    removeAttribute(k) { delete this.attrs[k]; },
    appendChild(c) { this.children.push(c); return c; },
    querySelector() { return null; }
  };
  el.classList = {
    add(...c) { c.forEach((x) => cls.add(x)); },
    remove(...c) { c.forEach((x) => cls.delete(x)); },
    toggle(c, on) { if (on === undefined) on = !cls.has(c); if (on) cls.add(c); else cls.delete(c); return on; },
    contains(c) { return cls.has(c); }
  };
  Object.defineProperty(el, 'className', {
    get() { return [...cls].join(' '); },
    set(v) { cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach((x) => cls.add(x)); }
  });
  return el;
}

function installFakeDom() {
  const body = {
    children: [],
    appendChild(el) { this.children.push(el); if (el) el.parentNode = this; return el; },
    removeChild(el) { this.children = this.children.filter((x) => x !== el); },
    contains(el) { return this.children.indexOf(el) >= 0; }
  };
  const created = [];
  globalThis.document.body = body;
  globalThis.document.createElement = (tag) => {
    const el = makeStub('');
    el.tagName = String(tag).toUpperCase();
    let inner = '';
    Object.defineProperty(el, 'innerHTML', {
      get() { return inner; },
      set(v) {
        inner = String(v);
        const map = {};
        for (const m of inner.matchAll(/id="([^"]+)"/g)) map['#' + m[1]] = makeStub(m[1]);
        el._q = map;
      }
    });
    el.querySelector = (sel) => (el._q && el._q[sel]) || makeStub('dummy');
    created.push(el);
    return el;
  };
  return { body, created };
}

installFakeDom();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitUntil(cond, timeout = 1500) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > timeout) throw new Error('waitUntil timeout');
    await sleep(5);
  }
}
function overlayEl() {
  return globalThis.document.body.children.find((e) => e.id === 'busy-overlay') || null;
}
function resetBusy() {
  __resetLightBusyForTests();
  hideBusy();
}

test('S154 i18n: busy.light PL/EN i parzystość kluczy', () => {
  assert.equal(tIn('busy.light', 'pl'), 'Proszę czekać — przeliczam światło…');
  assert.equal(tIn('busy.light', 'en'), 'Please wait — recalculating light…');
  const parity = checkI18nParity();
  assert.ok(parity.ok, 'i18n parity: PL ' + parity.pl + ', EN ' + parity.en);
  assert.ok(!parity.missingInPl.includes('busy.light') && !parity.missingInEn.includes('busy.light'));
});

test('S154 busy.js: delay nie pokazuje overlaya dla szybkiej operacji, hideBusy działa też przed reveal', async () => {
  installFakeDom();
  resetBusy();
  showBusy('szybko', { delay: 60 });
  assert.equal(isBusyVisible(), false, 'zaraz po showBusy z delay overlay jeszcze ukryty');
  assert.ok(overlayEl().classList.contains('hidden'));
  hideBusy(); // przed upływem delay — timer musi zostać skasowany
  await sleep(90);
  assert.equal(isBusyVisible(), false, 'po hideBusy overlay się nie pojawia');
  assert.ok(overlayEl().classList.contains('hidden'));

  showBusy('widoczny', { delay: 15 });
  await sleep(45);
  assert.equal(isBusyVisible(), true, 'po delay overlay widoczny');
  assert.ok(!overlayEl().classList.contains('hidden'));
  assert.equal(overlayEl().querySelector('#busy-text').textContent, 'widoczny');
  hideBusy();
  assert.equal(isBusyVisible(), false);
  assert.ok(overlayEl().classList.contains('hidden'));
});

test('S154 withLightBusy: szybka praca nie mruga overlayem, hideBusy sprząta', async () => {
  installFakeDom();
  resetBusy();
  let calls = 0;
  let sawVisible = null;
  withLightBusy(() => { calls++; sawVisible = isBusyVisible(); }, { key: 'fast', delay: 70, heavy: false });
  await waitUntil(() => calls === 1);
  assert.equal(sawVisible, false, 'podczas szybkiej pracy overlay nie jest widoczny');
  await sleep(100);
  assert.equal(isBusyVisible(), false, 'po zakończeniu (i po delay) overlay nadal ukryty');
  assert.ok(overlayEl().classList.contains('hidden'));
  assert.equal(window.__busy.visible, false);
});

test('S154 withLightBusy: ciężka praca pokazuje overlay przed startem i ukrywa po', async () => {
  installFakeDom();
  resetBusy();
  let sawVisible = null;
  let seenText = '';
  withLightBusy(() => {
    sawVisible = isBusyVisible();
    seenText = overlayEl().querySelector('#busy-text').textContent;
  }, { key: 'heavy', heavy: true });
  assert.equal(isBusyVisible(), true, 'dla heavy overlay jest widoczny od razu');
  await waitUntil(() => sawVisible !== null);
  assert.equal(sawVisible, true, 'praca startuje, gdy overlay jest widoczny');
  assert.equal(seenText, tIn('busy.light', 'pl'));
  await sleep(20);
  assert.equal(isBusyVisible(), false, 'po pracy overlay ukryty');
  assert.ok(overlayEl().classList.contains('hidden'));
});

test('S154 withLightBusy: debounce zbiera ciągłe zmiany suwaka i wykonuje tylko ostatnią', async () => {
  installFakeDom();
  resetBusy();
  const calls = [];
  withLightBusy(() => calls.push('a'), { key: 'slider', heavy: true, debounce: 40 });
  withLightBusy(() => calls.push('b'), { key: 'slider', heavy: true, debounce: 40 });
  withLightBusy(() => calls.push('c'), { key: 'slider', heavy: true, debounce: 40 });
  await sleep(20);
  assert.deepEqual(calls, [], 'przed upływem debounce nic się nie dzieje');
  assert.equal(isBusyVisible(), false, 'podczas przeciągania bez overlaya');
  await waitUntil(() => calls.length === 1);
  assert.deepEqual(calls, ['c'], 'wykonana tylko ostatnia zmiana');
  await sleep(20);
  assert.equal(isBusyVisible(), false);
});

test('S154 withLightBusy: adaptacja — po wolnym przeliczeniu kolejne pokazują overlay od razu', async () => {
  installFakeDom();
  resetBusy();
  let done = false;
  // symulacja wolnej pracy (> LIGHT_BUSY_SLOW_MS) przy pierwszym, „lekkim” wywołaniu
  withLightBusy(() => {
    const t0 = Date.now();
    while (Date.now() - t0 < LIGHT_BUSY_SLOW_MS + 40) { /* busy wait */ }
    done = true;
  }, { key: 'adapt', heavy: false, delay: 300 });
  await waitUntil(() => done);
  await sleep(30);
  assert.equal(isBusyVisible(), false, 'pierwsza wolna praca jeszcze bez overlaya (delay)');

  let sawVisible = null;
  withLightBusy(() => { sawVisible = isBusyVisible(); }, { key: 'adapt' });
  await waitUntil(() => sawVisible !== null);
  assert.equal(sawVisible, true, 'po wolnym przeliczeniu overlay pokazany od razu');
  await sleep(20);
  assert.equal(isBusyVisible(), false);
  resetBusy();
});

test('S154 źródła: ścieżki światła używają withLightBusy i busy.light (bez regresji busy.kitchen)', () => {
  // helper
  assert.match(LIGHT_SRC, /import \{ t \} from '\.\/i18n\.js'/, 'light-busy importuje i18n');
  assert.match(LIGHT_SRC, /showBusy\(text, \{ delay \}\)/, 'showBusy z delay');
  assert.match(LIGHT_SRC, /showBusy\(text, \{ delay: 0 \}\)/, 'ciężkie: showBusy od razu');
  assert.match(LIGHT_SRC, /hideBusy\(\)/, 'hideBusy w finally');
  assert.match(LIGHT_SRC, /t\('busy\.light'\)/, 'domyślny tekst busy.light');
  assert.match(LIGHT_SRC, /requestAnimationFrame|raf\(/, 'odłożenie pracy na klatkę (rAF)');
  assert.ok(LIGHT_BUSY_DELAY >= 150 && LIGHT_BUSY_DELAY <= 250, 'delay 150–250 ms: ' + LIGHT_BUSY_DELAY);
  assert.ok(LIGHT_BUSY_DEBOUNCE >= 150 && LIGHT_BUSY_DEBOUNCE <= 250, 'debounce 150–250 ms: ' + LIGHT_BUSY_DEBOUNCE);

  // app.js — import i ścieżki światła
  assert.match(APP_SRC, /import \{ withLightBusy, LIGHT_BUSY_DEBOUNCE \} from '\.\/js\/light-busy\.js'/, 'app.js importuje helper');

  const sunStart = APP_SRC.indexOf('const applySun = (opts) =>');
  const sunEnd = APP_SRC.indexOf('const syncDayNight =', sunStart);
  const sunSrc = APP_SRC.slice(sunStart, sunEnd);
  assert.ok(sunStart > 0 && sunEnd > sunStart, 'app.js: blok applySun');
  assert.match(sunSrc, /withLightBusy\(\(\) => scene\.updateSunSteps\(\), \{ key: 'sun', heavy: true, debounce: o\.debounce \|\| 0 \}\)/, 'applySun: withLightBusy + debounce');
  assert.ok(!/^\s*scene\.updateSun\(\);/m.test(sunSrc), 'applySun: brak synchronicznego scene.updateSun()');
  assert.match(APP_SRC, /\$\('sun-hour'\)\.oninput = \(\) => applySun\(\{ debounce: LIGHT_BUSY_DEBOUNCE \}\)/, 'suwak godziny: debounce po zatrzymaniu');
  assert.match(APP_SRC, /\$\('sun-enabled'\)\.onchange = applySun;/, 'checkbox słońca → applySun');
  const dn = APP_SRC.slice(APP_SRC.indexOf("if ($('btn-daynight')) $('btn-daynight').onclick"), APP_SRC.indexOf('// Tryb kinowy prezentacji'));
  assert.match(dn, /dispatchEvent\(new Event\('change'\)\)/, 'btn-daynight przechodzi przez change → applySun (busy)');

  const ceilStart = APP_SRC.indexOf('const applyCeilingLight = (opts) =>');
  const ceilEnd = APP_SRC.indexOf("$('ceiling-light-enabled').onchange", ceilStart);
  const ceilSrc = APP_SRC.slice(ceilStart, ceilEnd);
  assert.ok(ceilStart > 0 && ceilEnd > ceilStart, 'app.js: blok applyCeilingLight');
  assert.match(ceilSrc, /withLightBusy\(\(\) => scene\.applyCeilingLight\(\), \{ key: 'ceiling-glow', heavy: false/, 'jasność LED sufitowej → busy');
  assert.match(ceilSrc, /withLightBusy\(\(\) => scene\.updateRoomSteps\(\), \{ key: 'ceiling', heavy: true/, 'włącznik/wariant/kolor LED → busy');
  assert.ok(!/^\s*scene\.updateRoom\(\);/m.test(ceilSrc), 'applyCeilingLight: brak synchronicznego scene.updateRoom()');
  assert.match(APP_SRC, /\$\('ceiling-light-brightness'\)\.oninput = \(\) => applyCeilingLight\(\{ glow: true, debounce: LIGHT_BUSY_DEBOUNCE \}\)/, 'suwak jasności LED: debounce');

  const lampStart = APP_SRC.lastIndexOf('const applyLampBrightness = () =>');
  const lampEnd = APP_SRC.indexOf("$('lamp-brightness').oninput", lampStart);
  const lampSrc = APP_SRC.slice(lampStart, lampEnd);
  assert.ok(lampStart > 0 && lampEnd > lampStart, 'app.js: blok applyLampBrightness');
  assert.match(lampSrc, /withLightBusy\(\(\) => scene\.setLampBrightnessSteps\(factor\), \{ key: 'lamp', heavy: false, debounce: LIGHT_BUSY_DEBOUNCE \}\)/, 'suwak jasności lampek → busy z debounce');
  assert.match(lampSrc, /isFinite\(raw\) \? raw : 100/, 'S120: 0 nie jest podmieniane na 100');

  // scene.js — toggleLamp (klik w lampę / przycisk w panelu / VR)
  assert.match(SCENE_SRC, /import \{ withLightBusy \} from '\.\/light-busy\.js'/, 'scene.js importuje helper');
  const tlStart = SCENE_SRC.indexOf('export function toggleLamp');
  const tlNext = SCENE_SRC.indexOf('export function', tlStart + 10);
  const tlSrc = SCENE_SRC.slice(tlStart, tlNext);
  assert.ok(tlStart > 0 && tlNext > tlStart, 'scene.js: blok toggleLamp');
  assert.match(tlSrc, /withLightBusy\(\(\) => \(function\* \(\) \{[\s\S]*?yield\* buildSceneSteps\(\);[\s\S]*?yield\* updateNightLightsSteps\(\);[\s\S]*?\}\)\(\), \{ key: 'lamp-toggle', heavy: true \}\)/, 'toggleLamp: przebudowa pod busy');
  assert.match(tlSrc, /el\.lightOn = el\.lightOn === false;/, 'toggleLamp: stan zmieniany od razu');
  assert.match(tlSrc, /return true;/, 'toggleLamp: nadal zwraca true synchronicznie');

  const tclStart = SCENE_SRC.indexOf('export function toggleCeilingLights');
  const tclNext = SCENE_SRC.indexOf('export function', tclStart + 10);
  const tclSrc = SCENE_SRC.slice(tclStart, tclNext);
  assert.ok(tclStart > 0 && tclNext > tclStart, 'scene.js: blok toggleCeilingLights');
  assert.match(tclSrc, /withLightBusy\(\(\) => \(function\* \(\) \{[\s\S]*?yield\* buildSceneSteps\(\);[\s\S]*?updateRoom\(\);[\s\S]*?yield\* updateNightLightsSteps\(\);[\s\S]*?\}\)\(\), \{ key: 'ceiling-toggle', heavy: true \}\)/, 'toggleCeilingLights: przebudowa pod busy');
  assert.match(tclSrc, /return true;/, 'toggleCeilingLights: nadal zwraca true synchronicznie');

  // setRenderMode (foto/normalny) i wybór jakości
  assert.match(APP_SRC, /withLightBusy\(\(\) => \{ scene\.setRenderModels\(false\); (?:scene\.setHdriMode\(false\); )?scene\.setPhotoreal\(false\); \}, \{ key: 'render-mode', heavy: true \}\)/, 'setRenderMode normal → busy');
  assert.match(APP_SRC, /withLightBusy\(\(\) => \{ scene\.setRenderModels\(true\); (?:scene\.setHdriMode\(false\); )?scene\.setPhotoreal\(true\); \}, \{ key: 'render-mode', heavy: true \}\)/, 'setRenderMode photo → busy');
  assert.match(APP_SRC, /withLightBusy\(\(\) => \{ scene\.setQualityProfile\(b\.dataset\.quality\); syncQualityUI\(\); \}, \{ key: 'quality', heavy: false \}\)/, 'jakość obrazu → busy');

  // brak regresji busy.kitchen
  assert.match(APP_SRC, /withBusySync\(i18n\.t\('busy\.kitchen\.add'\)/, 'app.js: dodawanie kuchni nadal busy.kitchen.add');
  assert.match(KITCHEN_SRC, /showBusy\(T\('busy\.kitchen\.add'\), \{ delay: 0 \}\)/, 'kitchen.js: busy.kitchen.add bez zmian');
  assert.ok(tIn('busy.kitchen.add', 'pl').length > 0 && tIn('busy.kitchen.add', 'en').length > 0, 'i18n busy.kitchen.add nadal istnieje');
});

