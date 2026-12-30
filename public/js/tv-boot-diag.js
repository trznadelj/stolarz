// S529: diagnostyka startu TV/debug — liczniki boot/initThree/buildScene + limit rownoleglych fetch + overlay w ?debug=1.
// Nie zmienia zachowania w normalnym trybie (bez ?debug=1 i bez tv-mode nic nie robi poza zwrotem stats).
export function installTvBootDiag(info) {
  const o = info || {};
  const stats = (typeof window !== 'undefined') && (window.__stolarzBootStats = window.__stolarzBootStats || { boot: 0, initThree: 0, buildScene: 0, fetchInFlight: 0, fetchMax: 0, fetchTotal: 0 });
  if (!stats) return null;
  const search = String(o.search != null ? o.search : (typeof location !== 'undefined' ? location.search : ''));
  let debug = !!o.debug;
  try { const q = new URLSearchParams(search); if (q.get('debug') === '1' || q.get('tvdiag') === '1') debug = true; } catch (e) {}
  // 1) Twardy limit rownoleglych fetch (modele/HDRI/JSON) — max 4 (TV i debug). ESM laduje przegladarka, ale reszta jest kolejkowana.
  if (typeof window !== 'undefined' && window.fetch && !window.__fetchLimited && (o.tvMode || debug)) {
    window.__fetchLimited = true;
    const MAX = 4; let active = 0; const queue = [];
    const orig = window.fetch.bind(window);
    window.fetch = function (input, init) {
      return new Promise((resolve, reject) => {
        const run = () => {
          active++; stats.fetchInFlight = active; stats.fetchTotal++;
          if (active > stats.fetchMax) stats.fetchMax = active;
          try { orig(input, init).then(resolve, reject).finally(() => { active--; stats.fetchInFlight = active; const next = queue.shift(); if (next) next(); }); }
          catch (err) { active--; stats.fetchInFlight = active; reject(err); const next = queue.shift(); if (next) next(); }
        };
        if (active < MAX) run(); else queue.push(run);
      });
    };
  }
  if (!debug || typeof document === 'undefined' || !document.body) return stats;
  // 2) Widoczny licznik (?debug=1 / ?tvdiag=1): boot/init/build + rownolegle requesty.
  const paint = () => {
    let el = document.getElementById('tv-boot-diag');
    if (!el && document.body) {
      el = document.createElement('div'); el.id = 'tv-boot-diag';
      el.style.cssText = 'position:fixed;left:8px;top:8px;z-index:2147483647;background:rgba(0,0,0,.72);color:#7dff7d;font:12px/1.35 ui-monospace,Consolas,monospace;padding:4px 7px;border-radius:4px;pointer-events:none;white-space:pre';
      document.body.appendChild(el);
    }
    if (!el) return;
    let res = 0; try { res = performance.getEntriesByType('resource').length; } catch (e) {}
    el.textContent = 'boot=' + stats.boot + ' init=' + stats.initThree + ' build=' + stats.buildScene + '\nreq inFlight=' + stats.fetchInFlight + ' max=' + stats.fetchMax + ' total=' + stats.fetchTotal + ' res=' + res + (o.tvMode ? ' [tv]' : '');
  };
  paint();
  const t = setInterval(paint, 500);
  if (t && t.unref) t.unref();
  return stats;
}
