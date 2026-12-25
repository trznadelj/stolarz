// S212: kooperacyjny planer przeliczen swiatla (time-slicing).
// Czyste, testowalne funkcje: krok = funkcja; po wyczerpaniu budzetu (ms) oddajemy sterowanie
// przegladarce (setTimeout 0 / rAF), zeby zdazyla odmalowac klatke i obsluzyc input.
// Anulowanie: isCancelled() sprawdzane przed kazdym krokiem; generator dostaje return().

export const LIGHT_SLICE_BUDGET = 8; // ms pracy na jedna porcje

function defaultNow() {
  return (typeof performance !== 'undefined' && performance && performance.now) ? performance.now() : Date.now();
}

export function defaultSchedule() {
  return new Promise((resolve) => {
    if (typeof setTimeout === 'function') setTimeout(resolve, 0);
    else resolve();
  });
}

// Plan z tablicy krokow: funkcje albo { run, label }. Zwraca znormalizowana tablice funkcji.
export function createPlan(steps) {
  const out = [];
  (steps || []).forEach((s) => {
    if (typeof s === 'function') out.push(s);
    else if (s && typeof s.run === 'function') out.push(s.run.bind(s));
  });
  return out;
}

// Wykonuje plan porcjami. Zwraca { cancelled, completed, results }.
export async function runPlan(plan, options) {
  const o = options || {};
  const steps = Array.isArray(plan) && (plan.length === 0 || typeof plan[0] === 'function') ? plan : createPlan(plan);
  const budget = o.budget != null ? Math.max(0, Number(o.budget) || 0) : LIGHT_SLICE_BUDGET;
  const now = o.now || defaultNow;
  const schedule = o.schedule || defaultSchedule;
  const isCancelled = o.isCancelled || (() => false);
  const results = [];
  let i = 0;
  let sliceStart = now();
  while (i < steps.length) {
    if (isCancelled()) return { cancelled: true, completed: i, results };
    const step = steps[i];
    if (typeof step !== 'function') { i++; continue; }
    const res = step();
    results.push(res);
    i++;
    if (isCancelled()) return { cancelled: true, completed: i, results };
    if (i < steps.length && now() - sliceStart >= budget) {
      await schedule();
      sliceStart = now();
    }
  }
  return { cancelled: false, completed: i, results };
}

// Wykonuje generator (yield = jednostka pracy). Budzet miedzy yieldami; anulowanie -> gen.return().
export async function runGenerator(iter, options) {
  const o = options || {};
  const budget = o.budget != null ? Math.max(0, Number(o.budget) || 0) : LIGHT_SLICE_BUDGET;
  const now = o.now || defaultNow;
  const schedule = o.schedule || defaultSchedule;
  const isCancelled = o.isCancelled || (() => false);
  let units = 0;
  let sliceStart = now();
  let value;
  for (;;) {
    if (isCancelled()) {
      if (typeof iter.return === 'function') { try { iter.return(); } catch (e) {} }
      return { cancelled: true, units, value };
    }
    const r = iter.next();
    if (r.done) return { cancelled: false, units, value: r.value };
    units++;
    if (isCancelled()) {
      if (typeof iter.return === 'function') { try { iter.return(); } catch (e) {} }
      return { cancelled: true, units, value: r.value };
    }
    if (now() - sliceStart >= budget) {
      await schedule();
      sliceStart = now();
    }
  }
}
