// S154: wskaźnik „Proszę czekać — przeliczam światło…” dla przeliczeń światła (słońce, lampy, LED sufitowy).
// - showBusy() pokazuje overlay z opóźnieniem (delay), więc szybkie operacje nie mrugają,
// - ciężka praca jest odkładana na następną klatkę (rAF + setTimeout), żeby overlay zdążył się namalować
//   przed zablokowaniem głównego wątku,
// - suwaki (debounce) pokazują overlay dopiero po zatrzymaniu,
// - adaptacja: po wolnym przeliczeniu (>= LIGHT_BUSY_SLOW_MS) kolejne pokazują overlay od razu.
// S212: fn może zwrócić generator (yield* = jednostka pracy). Wtedy praca jest dzielona na porcje
// (budżet LIGHT_SLICE_BUDGET ms) i między porcjami oddajemy sterowanie przeglądarce — strona żyje,
// suwaki/kliknięcia reagują, overlay zostaje do końca. Nowe wywołanie anuluje poprzednie zadanie.
import { t } from './i18n.js';
import { showBusy, hideBusy } from './busy.js';
import { runGenerator, LIGHT_SLICE_BUDGET } from './light-schedule.js';

export const LIGHT_BUSY_DELAY = 180; // ms — krótsze operacje nie pokazują overlaya
export const LIGHT_BUSY_DEBOUNCE = 150; // ms — suwaki: dopiero po zatrzymaniu
export const LIGHT_BUSY_SLOW_MS = 120; // próg „ciężkiej” operacji (adaptacja)

let seq = 0;
let active = false;
let debounceTimer = null;
const slowKeys = new Map();

function raf(fn) {
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(fn);
  return setTimeout(fn, 16);
}

function clearTimers() {
  if (debounceTimer != null) { clearTimeout(debounceTimer); debounceTimer = null; }
}

function cancelPending() {
  clearTimers();
  if (active) { active = false; hideBusy(); }
}

function now() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

function isIterator(v) {
  return !!(v && typeof v.next === 'function');
}

// Uruchamia fn() z overlayem „proszę czekać”. Kolejne wywołanie zastępuje poprzednie (stan store jest najnowszy).
// opts: { key, text, delay, debounce, heavy, budget }
export function withLightBusy(fn, opts) {
  const o = opts || {};
  const key = o.key || 'light';
  const text = o.text != null ? o.text : t('busy.light');
  const delay = o.delay != null ? Math.max(0, Number(o.delay) || 0) : LIGHT_BUSY_DELAY;
  const debounce = Math.max(0, Number(o.debounce) || 0);
  const heavy = o.heavy === true || slowKeys.get(key) === true;

  cancelPending();
  const my = ++seq;
  active = true;

  const finish = (dur) => {
    slowKeys.set(key, dur >= LIGHT_BUSY_SLOW_MS);
    if (my === seq) {
      active = false;
      hideBusy();
    }
  };

  const run = () => {
    if (my !== seq) return;
    const t0 = now();
    let ret;
    try {
      ret = fn();
    } catch (err) {
      finish(now() - t0);
      throw err;
    }
    if (isIterator(ret)) {
      // S212: praca podzielona na porcje (generator). Anulowanie: nowe wywołanie zwiększa seq.
      runGenerator(ret, {
        budget: o.budget != null ? o.budget : LIGHT_SLICE_BUDGET,
        isCancelled: () => my !== seq
      }).then(() => {
        finish(now() - t0);
      }, (err) => {
        finish(now() - t0);
        setTimeout(() => { throw err; }, 0);
      });
      return;
    }
    finish(now() - t0);
  };

  const start = () => {
    if (my !== seq) return;
    if (heavy) {
      // Znane ciężkie (np. buildScene/updateSun/updateRoom): overlay od razu, praca po namalowaniu klatki.
      showBusy(text, { delay: 0 });
    } else {
      // Lekkie: showBusy z opóźnieniem. Jeśli praca skończy się przed delay, hideBusy skasuje timer
      // i overlay wcale się nie pokaże (brak mrugania). Gdy okaże się wolna, slowKeys wymusi show od razu.
      showBusy(text, { delay });
    }
    // rAF → setTimeout: przeglądarka maluje overlay przed blokującą robotą.
    raf(() => { setTimeout(run, 0); });
  };

  if (debounce > 0) {
    debounceTimer = setTimeout(() => { debounceTimer = null; start(); }, debounce);
  } else {
    start();
  }
}

// Tylko do testów/inspekcji: czy zadanie świateł jest w toku.
export function isLightBusyActive() { return active; }

// Tylko do testów: czyści stan adaptacji i anuluje zakolejkowane zadanie.
export function __resetLightBusyForTests() {
  seq++;
  clearTimers();
  if (active) { active = false; hideBusy(); }
  slowKeys.clear();
}
