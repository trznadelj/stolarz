// Generuje public/sw.js z listą wszystkich plików public (do cache offline). Uruchom po zmianach Assets: node scripts/gen-sw.mjs
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(.:)/, '$1')), '..');
const PUB = path.join(ROOT, 'public');
const files = [];
// Pliki pobierane tylko na zadanie (ciezkie, opcjonalne) - nie precachujemy ich przy instalacji.
// SW nadal zapisze je w cache przy pierwszym uzyciu (runtime caching w handlerze fetch).
// share/: manifest.json moze byc w precache, ale ciezkie HDRI i fotki (offline pipeline) tylko runtime.
const LAZY_OFFLINE = [/^vendor\/transformers\//, /^share\/.+\.(hdr|jpe?g|png|webp)$/i];
// S529: precache tylko lekkiego szkieletu (strony HTML + core). Ciezkie zasoby (modele glb, hdri, ikony,
// moduly JS, vendor) NIE sa pobierane przy instalacji SW — trafiaja do cache przy pierwszym uzyciu (runtime
// caching w fetch). Wczesniej SHELL mial 807 plikow / ~62 MB i addAll() wieszal telewizor (Samsung/Tizen).
const PRECACHE_ONLY = [
  /^[^/]+\.html$/, /^app\.js$/, /^style\.css$/, /^manifest\.json$/, /^favicon\.svg$/,
  /^robots\.txt$/, /^sitemap\.xml$/, /^og-image\.png$/,
  /^js\/[^/]+\.js$/, /^js\/(kitchen|templates)\/[^/]+\.js$/, // moduly JS (mniejsze, offline) — bez modeli glb, hdri, zdjec, vendor, ikon
  /^icons\/app-(192|512|maskable-512)\.png$/, /^icons\/bateria-scienna\.png$/, /^sounds\/[^/]+\.mp3$/,
  /^icons\/rooms\/kuchnia-wow\.png$/, /^models\/kot\.glb$/,
  /^vendor\/three\/addons\/loaders\/DRACOLoader\.js$/, /^vendor\/three\/addons\/utils\/SkeletonUtils\.js$/, /^vendor\/three\/addons\/libs\/draco\//
];
const isLazy = (r) => LAZY_OFFLINE.some((re) => re.test(r)) || !PRECACHE_ONLY.some((re) => re.test(r));
const walk = (dir, rel) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name); const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) walk(p, r);
    else if (!/^\.published|sw\.js$|^_headers$|^_redirects$/.test(e.name) && !isLazy(r)) files.push(r);
  }
};
walk(PUB, '');
const d = new Date();
const stamp = d.toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
const ver = 'stolarz-' + stamp + '-' + files.length;
const list = ['./', ...files.map((f) => './' + f)];
const out = `// Wygenerowano przez scripts/gen-sw.mjs — nie edytuj ręcznie.
const CACHE = '${ver}';
const SHELL = ${JSON.stringify(list, null, 1)};

// S529: instalacja w paczkach po 4 requesty (limit rownoleglych) i odporna na pojedyncze bledy (brak petli retry).
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (let i = 0; i < SHELL.length; i += 4) {
      try { await c.addAll(SHELL.slice(i, i + 4)); } catch (err) { /* nie wywalaj instalacji — runtime caching uzupełni */ }
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // API (np. /api/health, /api/orders) zawsze z sieci — nie cache'ujemy odpowiedzi backendu.
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;
  // Model LLM pobierany z Hugging Face ma własny cache (transformers.js) — nie duplikujmy go w cache SW.
  if (/(^|\.)huggingface\.co$|(^|\.)hf\.co$|cdn-lfs/.test(url.hostname)) return;
  if (url.origin !== self.location.origin) {
    e.respondWith(fetch(e.request).then((res) => { if (res && res.ok) { const c = res.clone(); caches.open(CACHE).then((cache) => cache.put(e.request, c)); } return res; }).catch(() => caches.match(e.request)));
    return;
  }
  e.respondWith(fetch(e.request).then((res) => {
    if (res && res.ok) { const c = res.clone(); caches.open(CACHE).then((cache) => cache.put(e.request, c)); }
    return res;
  }).catch(async () => {
    const cache = await caches.open(CACHE);
    let hit = await cache.match(e.request, { ignoreSearch: true });
    if (!hit && e.request.mode === 'navigate') hit = await cache.match('./index.html');
    return hit || new Response('Offline — zasób niedostępny', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }));
});
`;
fs.writeFileSync(path.join(PUB, 'sw.js'), out, 'utf8');
console.log('sw.js:', ver, list.length, 'plików');
