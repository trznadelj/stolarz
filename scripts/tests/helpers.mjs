// Minimalne środowisko DOM/localStorage dla testów czystych (Node, bez przeglądarki).
function makeStorage() {
  const m = new Map();
  return {
    getItem(k) { return m.has(String(k)) ? m.get(String(k)) : null; },
    setItem(k, v) { m.set(String(k), String(v)); },
    removeItem(k) { m.delete(String(k)); },
    clear() { m.clear(); },
    key(i) { return [...m.keys()][i] ?? null; },
    get length() { return m.size; }
  };
}

if (typeof globalThis.localStorage === 'undefined') globalThis.localStorage = makeStorage();

if (typeof globalThis.window === 'undefined') globalThis.window = globalThis;

const noop = () => {};
const ctx2d = new Proxy({}, {
  get(target, prop) {
    if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop: noop });
    if (prop === 'measureText') return () => ({ width: 10 });
    if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
    return noop;
  },
  set() { return true; }
});

if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    documentElement: { lang: 'pl' },
    title: '',
    body: { appendChild: noop, removeChild: noop },
    getElementById() { return null; },
    querySelectorAll() { return []; },
    createElement(tag) {
      return {
        tagName: String(tag).toUpperCase(), style: {}, width: 0, height: 0, children: [],
        appendChild: noop, setAttribute: noop, getAttribute() { return null; }, addEventListener: noop,
        getContext() { return ctx2d; },
        toDataURL() { return 'data:image/png;base64,'; },
        click: noop
      };
    }
  };
}

if (typeof globalThis.requestAnimationFrame === 'undefined') {
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
}

export function resetStorage() { globalThis.localStorage.clear(); }

export function resetStore(store) {
  store.setState(store.emptyState());
  store.clearHistory();
  store.setSelectedId(null);
  store.setMultiSelect([]);
  store.clearOpenings();
  store.clearPlanWalls();
  store.setPlanStairs([]);
  store.setPlanLabels([]);
  store.setPlanBg(null);
}
