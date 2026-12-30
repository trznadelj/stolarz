// Wspolny generator pseudolosowy (mulberry32) dla proceduralnych grafik canvas (obrazy, plakaty, druki).
// Ziarno liczbowe albo tekstowe (tekst -> FNV-1a 32-bit). Bez DOM i three.js.

export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

export function rng(seed) {
  let s = (typeof seed === 'string' ? hashStr(seed) : (seed >>> 0)) >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
