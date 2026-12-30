import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUB = path.join(ROOT, 'public');
const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');
const meta = (html, attr, key) => {
  const re = new RegExp('<meta[^>]*' + attr + '="' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[^>]*content="([^"]*)"', 'i');
  const m = html.match(re); return m ? m[1] : null;
};
const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const textWords = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').split(/\s+/).filter((w) => /[a-ząćęłńóśźż0-9]/i.test(w)).length;

test('SEO: index.html — title, description, canonical, robots, OpenGraph, Twitter', () => {
  const h = read('index.html');
  assert.match(h, /<html lang="pl">/);
  const title = h.match(/<title>([^<]+)<\/title>/)?.[1] || '';
  assert.ok(title.includes('Stolarz') && title.includes('3D'), title);
  assert.ok(title.length >= 20 && title.length <= 65, 'title length ' + title.length);
  const desc = meta(h, 'name', 'description') || '';
  assert.ok(desc.length >= 120 && desc.length <= 160, 'desc length ' + desc.length);
  assert.match(desc, /kuchni/i);
  assert.match(desc, /rozkrój|lista części/i);
  assert.match(desc, /za darmo|bez rejestracji/i);
  assert.equal(meta(h, 'name', 'robots'), 'index, follow');
  assert.match(h, /<link rel="canonical" href="https:\/\/stolarz\.app\/">/);
  assert.equal(meta(h, 'property', 'og:url'), 'https://stolarz.app/');
  assert.equal(meta(h, 'property', 'og:type'), 'website');
  assert.equal(meta(h, 'property', 'og:title'), title);
  assert.equal(meta(h, 'property', 'og:description'), desc);
  assert.equal(meta(h, 'property', 'og:image'), 'https://stolarz.app/og-image.png');
  assert.equal(meta(h, 'property', 'og:image:width'), '1200');
  assert.equal(meta(h, 'property', 'og:image:height'), '630');
  assert.equal(meta(h, 'name', 'twitter:card'), 'summary_large_image');
  assert.equal(meta(h, 'name', 'twitter:image'), 'https://stolarz.app/og-image.png');
  assert.ok(meta(h, 'name', 'theme-color'));
});

test('SEO: index.html — JSON-LD WebApplication + Organization (poprawny JSON)', () => {
  const h = read('index.html');
  const blocks = jsonLd(h);
  assert.ok(blocks.length >= 1);
  const graph = blocks.flatMap((b) => b['@graph'] || [b]);
  const app = graph.find((x) => x['@type'] === 'WebApplication');
  assert.ok(app, 'brak WebApplication');
  assert.equal(app.name, 'Stolarz');
  assert.equal(app.url, 'https://stolarz.app/');
  assert.equal(app.applicationCategory, 'DesignApplication');
  assert.equal(app.operatingSystem, 'Web');
  assert.equal(String(app.offers.price), '0');
  assert.ok(Array.isArray(app.featureList) && app.featureList.length >= 6);
  const fl = app.featureList.join(' | ').toLowerCase();
  for (const kw of ['kuchni', 'szaf', 'lista części', 'rozkrój', 'dxf', 'vr', 'instrukcja']) {
    assert.ok(fl.includes(kw), 'featureList bez: ' + kw);
  }
  const org = graph.find((x) => x['@type'] === 'Organization');
  assert.ok(org, 'brak Organization');
});

test('SEO: index.html — h1, sekcja noscript i widoczna stopka z linkami', () => {
  const h = read('index.html');
  assert.equal((h.match(/<h1\b/g) || []).length, 1);
  assert.match(h, /<h1 class="sr-only">Stolarz — darmowy projektant mebli 3D/);
  const ns = h.match(/<noscript>([\s\S]*?)<\/noscript>/g) || [];
  assert.ok(ns.some((x) => /kuchnia-na-wymiar\.html/.test(x) && /szafa-przesuwna\.html/.test(x) && /rozkroj-plyt\.html/.test(x) && /Stolarz/.test(x)), 'brak treści SEO w noscript');
  const footer = h.match(/<footer id="site-footer"[\s\S]*?<\/footer>/)?.[0] || '';
  assert.ok(footer, 'brak stopki');
  for (const f of ['kuchnia-na-wymiar.html', 'szafa-przesuwna.html', 'rozkroj-plyt.html']) {
    assert.ok(footer.includes('href="' + f + '"'), 'stopka bez linku ' + f);
  }
  assert.ok(!/display\s*:\s*none[^;]*;?[^}]*#site-footer|#site-footer\s*\{[^}]*display\s*:\s*none/.test(h.replace(/body\.cinema[^{]*\{[^}]*\}/g, '')), 'stopka nie może być ukryta na stałe');
});

test('SEO: robots.txt i sitemap.xml', () => {
  const robots = read('robots.txt');
  assert.match(robots, /User-agent:\s*\*/i);
  assert.match(robots, /Allow:\s*\//i);
  assert.match(robots, /Sitemap:\s*https:\/\/stolarz\.app\/sitemap\.xml/);
  const sm = read('sitemap.xml');
  assert.match(sm, /<urlset[^>]*sitemaps\.org\/schemas\/sitemap\/0\.9/);
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const expected = ['https://stolarz.app/', 'https://stolarz.app/kuchnia-na-wymiar.html', 'https://stolarz.app/szafa-przesuwna.html', 'https://stolarz.app/rozkroj-plyt.html', 'https://stolarz.app/szafka-pod-skos.html', 'https://stolarz.app/szafka-do-wneki.html', 'https://stolarz.app/kuchnia-na-wymiar-w-bloku.html'];
  assert.deepEqual(new Set(locs), new Set(expected));
  assert.equal((sm.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) || []).length, expected.length);
  for (const loc of expected) {
    const rel = loc.replace('https://stolarz.app/', '') || 'index.html';
    assert.ok(fs.existsSync(path.join(PUB, rel)), 'sitemap wskazuje brakujący plik: ' + rel);
  }
});

const LANDINGS = [
  { file: 'kuchnia-na-wymiar.html', url: 'https://stolarz.app/kuchnia-na-wymiar.html', h1: 'Kuchnia na wymiar', demo: '/?demo=kuchnia', others: ['szafa-przesuwna.html', 'rozkroj-plyt.html'] },
  { file: 'szafa-przesuwna.html', url: 'https://stolarz.app/szafa-przesuwna.html', h1: 'Szafa przesuwna', demo: '/?demo=', others: ['kuchnia-na-wymiar.html', 'rozkroj-plyt.html'] },
  { file: 'rozkroj-plyt.html', url: 'https://stolarz.app/rozkroj-plyt.html', h1: 'Rozkrój płyt', demo: '/?demo=kuchnia', others: ['kuchnia-na-wymiar.html', 'szafa-przesuwna.html'] },
  { file: 'szafka-pod-skos.html', url: 'https://stolarz.app/szafka-pod-skos.html', h1: 'Szafka pod skos', demo: '/?demo=poddasze-szafa-pod-skos', others: ['szafka-do-wneki.html', 'kuchnia-na-wymiar.html'] },
  { file: 'szafka-do-wneki.html', url: 'https://stolarz.app/szafka-do-wneki.html', h1: 'Szafka do wnęki', demo: '/?demo=przedpokoj', others: ['szafka-pod-skos.html', 'kuchnia-na-wymiar.html'] },
  { file: 'kuchnia-na-wymiar-w-bloku.html', url: 'https://stolarz.app/kuchnia-na-wymiar-w-bloku.html', h1: 'Kuchnia na wymiar w bloku', demo: '/?demo=mieszkanie-blok', others: ['kuchnia-na-wymiar.html', 'szafka-do-wneki.html'] }
];

test('SEO: strony-lądowania — treść, linkowanie, OG, JSON-LD, brak appki', () => {
  for (const L of LANDINGS) {
    const h = read(L.file);
    assert.match(h, /<html lang="pl">/);
    const h1 = h.match(/<h1>([\s\S]*?)<\/h1>/)?.[1] || '';
    assert.ok(h1.includes(L.h1), L.file + ' h1: ' + h1);
    assert.equal((h.match(/<h1\b/g) || []).length, 1, L.file + ' h1 count');
    const title = h.match(/<title>([^<]+)<\/title>/)?.[1] || '';
    assert.ok(title.length >= 20 && title.length <= 65, L.file + ' title ' + title.length);
    const desc = meta(h, 'name', 'description') || '';
    assert.ok(desc.length >= 110 && desc.length <= 165, L.file + ' desc ' + desc.length);
    assert.equal(meta(h, 'name', 'robots'), 'index, follow');
    assert.match(h, new RegExp('<link rel="canonical" href="' + L.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '">'));
    assert.ok(meta(h, 'property', 'og:title'), L.file + ' og:title');
    assert.ok(meta(h, 'property', 'og:description'), L.file + ' og:description');
    assert.equal(meta(h, 'property', 'og:url'), L.url);
    assert.equal(meta(h, 'property', 'og:image'), 'https://stolarz.app/og-image.png');
    assert.equal(meta(h, 'name', 'twitter:card'), 'summary_large_image');
    assert.ok(h.includes('href="' + L.demo), L.file + ' CTA demo');
    for (const o of L.others) assert.ok(h.includes('href="' + o + '"'), L.file + ' link do ' + o);
    assert.ok(h.includes('href="./"'), L.file + ' link do appki');
    assert.ok(!/<script[^>]+src=["']app\.js/.test(h), L.file + ' nie może ładować appki');
    assert.ok(h.includes('#17181c') && h.includes('#e0a33b'), L.file + ' styl splash (ciemne tło + bursztyn)');
    const main = h.match(/<main>([\s\S]*?)<\/main>/)?.[1] || '';
    const words = textWords(main);
    assert.ok(words >= 300 && words <= 900, L.file + ' słowa: ' + words);
    assert.ok(/<h2>/.test(main) && /<h2>/.test(main), L.file + ' brak sekcji h2');
    const blocks = jsonLd(h);
    assert.ok(blocks.length >= 1, L.file + ' brak JSON-LD');
    const graph = blocks.flatMap((b) => b['@graph'] || [b]);
    assert.ok(graph.some((x) => x['@type'] === 'WebPage' && x.url === L.url), L.file + ' WebPage');
    assert.ok(graph.some((x) => x['@type'] === 'BreadcrumbList'), L.file + ' BreadcrumbList');
    assert.ok(graph.some((x) => x['@type'] === 'FAQPage'), L.file + ' FAQPage');
  }
});

test('SEO/PWA: manifest.json, _headers, og-image.png, sw.js', () => {
  const m = JSON.parse(read('manifest.json'));
  assert.ok(m.name.includes('Stolarz'));
  assert.equal(m.short_name, 'Stolarz');
  assert.ok(m.description && m.description.length > 30);
  // S251: pelny ekran z ekranu glownego (PWA) — display: fullscreen, fallback standalone.
  assert.ok(m.display === 'fullscreen' || m.display === 'standalone');
  assert.ok(Array.isArray(m.display_override) && m.display_override[0] === 'fullscreen');
  assert.ok(m.theme_color && m.background_color);
  const sizes = (m.icons || []).map((i) => i.sizes);
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'));
  assert.ok((m.icons || []).some((i) => i.purpose === 'maskable'));

  const headers = read('_headers');
  for (const f of ['/sw.js', '/index.html', '/kuchnia-na-wymiar.html', '/szafa-przesuwna.html', '/rozkroj-plyt.html', '/szafka-pod-skos.html', '/szafka-do-wneki.html', '/kuchnia-na-wymiar-w-bloku.html']) {
    assert.ok(headers.includes(f) && /no-cache/.test(headers.slice(headers.indexOf(f), headers.indexOf(f) + 120)), '_headers bez no-cache dla ' + f);
  }

  const png = fs.readFileSync(path.join(PUB, 'og-image.png'));
  assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.ok(png.length > 20000, 'og-image zbyt mały');

  const sw = read('sw.js');
  for (const f of ['./kuchnia-na-wymiar.html', './szafa-przesuwna.html', './rozkroj-plyt.html', './szafka-pod-skos.html', './szafka-do-wneki.html', './kuchnia-na-wymiar-w-bloku.html', './robots.txt', './sitemap.xml', './og-image.png']) {
    assert.ok(sw.includes('"' + f + '"'), 'sw.js SHELL bez ' + f + ' (uruchom npm run gen-sw)');
  }
});
