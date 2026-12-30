// S366: SEO / meta / landingi pod frazy problemowe (szafka pod skos, szafka do wnęki,
// kuchnia na wymiar w bloku, projektant mebli 3D online za darmo).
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
const graphOf = (html) => jsonLd(html).flatMap((b) => b['@graph'] || [b]);
const textWords = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').split(/\s+/).filter((w) => /[a-ząćęłńóśźż0-9]/i.test(w)).length;
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

const NEW_LANDINGS = [
  { file: 'szafka-pod-skos.html', url: 'https://stolarz.app/szafka-pod-skos.html', h1: 'Szafka pod skos', demo: '/?demo=poddasze-szafa-pod-skos', crumb: 'Szafka pod skos' },
  { file: 'szafka-do-wneki.html', url: 'https://stolarz.app/szafka-do-wneki.html', h1: 'Szafka do wnęki', demo: '/?demo=przedpokoj', crumb: 'Szafka do wnęki' },
  { file: 'kuchnia-na-wymiar-w-bloku.html', url: 'https://stolarz.app/kuchnia-na-wymiar-w-bloku.html', h1: 'Kuchnia na wymiar w bloku', demo: '/?demo=mieszkanie-blok', crumb: 'Kuchnia na wymiar w bloku' }
];
const ALL_PAGES = ['index.html', 'kuchnia-na-wymiar.html', 'szafa-przesuwna.html', 'rozkroj-plyt.html', ...NEW_LANDINGS.map((l) => l.file)];

test('S366: index.html — meta pod frazy problemowe, keywords, OG/Twitter spójne', () => {
  const h = read('index.html');
  assert.match(h, /<html lang="pl">/);
  const title = h.match(/<title>([^<]+)<\/title>/)?.[1] || '';
  assert.ok(title.includes('projektant mebli 3D online za darmo'), 'title bez frazy: ' + title);
  assert.ok(title.includes('kuchnie') && title.includes('szafki'), 'title bez kuchnie/szafki: ' + title);
  assert.ok(title.length >= 55 && title.length <= 65, 'title length ' + title.length);
  const desc = meta(h, 'name', 'description') || '';
  assert.ok(desc.length >= 120 && desc.length <= 160, 'desc length ' + desc.length);
  assert.match(desc, /skos/i);
  assert.match(desc, /wnęki|wnękę/i);
  assert.match(desc, /za darmo/i);
  assert.match(desc, /lista części|rozkrój/i);
  const kw = meta(h, 'name', 'keywords') || '';
  for (const phrase of ['projektant mebli 3D', 'projektant mebli online za darmo', 'kuchnia na wymiar', 'szafka pod skos', 'szafka do wnęki', 'kuchnia na wymiar w bloku']) {
    assert.ok(kw.toLowerCase().includes(phrase.toLowerCase()), 'keywords bez: ' + phrase);
  }
  assert.equal(meta(h, 'name', 'robots'), 'index, follow');
  assert.match(h, /<link rel="canonical" href="https:\/\/stolarz\.app\/">/);
  assert.ok(meta(h, 'name', 'theme-color'));
  assert.equal(meta(h, 'property', 'og:title'), title);
  assert.equal(meta(h, 'property', 'og:description'), desc);
  assert.equal(meta(h, 'property', 'og:url'), 'https://stolarz.app/');
  assert.equal(meta(h, 'property', 'og:image'), 'https://stolarz.app/og-image.png');
  assert.equal(meta(h, 'name', 'twitter:card'), 'summary_large_image');
  assert.equal(meta(h, 'name', 'twitter:title'), title);
  assert.equal(meta(h, 'name', 'twitter:description'), desc);
  assert.ok(meta(h, 'name', 'twitter:image'));
});

test('S366: index.html — #seo-content z H2/H3, linkami i widocznym FAQ (nie display:none)', () => {
  const h = read('index.html');
  const sec = h.match(/<section id="seo-content"[\s\S]*?<\/section>/)?.[0] || '';
  assert.ok(sec, 'brak #seo-content');
  assert.match(sec, /<h2[^>]*>Co potrafi Stolarz/);
  assert.ok((sec.match(/<h3\b/g) || []).length >= 2, 'brak H3 w #seo-content');
  const intro = sec.match(/<p>([\s\S]*?)<\/p>/)?.[1] || '';
  const introLen = plain(intro).length;
  assert.ok(introLen >= 300 && introLen <= 700, 'akapit Co potrafi Stolarz: ' + introLen + ' znaków');
  for (const f of NEW_LANDINGS.map((l) => l.file).concat(['kuchnia-na-wymiar.html', 'szafa-przesuwna.html', 'rozkroj-plyt.html'])) {
    assert.ok(sec.includes('href="' + f + '"'), '#seo-content bez linku do ' + f);
  }
  // Blok nie może być ukryty na stałe — tylko w trybie aplikacji (body.app-mode) i kinie.
  const css = h.match(/<style id="seo-style">([\s\S]*?)<\/style>/)?.[1] || '';
  const cssBase = css.replace(/body\.app-mode #seo-content\s*\{[^}]*\}/g, '').replace(/body\.cinema #seo-content\s*\{[^}]*\}/g, '');
  assert.ok(!/#seo-content\s*\{[^}]*display\s*:\s*none/i.test(cssBase), '#seo-content ukryty na stałe');
  assert.match(css, /body\.app-mode #seo-content\s*\{[^}]*display\s*:\s*none/, 'ukrycie #seo-content w app-mode');
  assert.ok(!/id="seo-content"[^>]*style="[^"]*display\s*:\s*none/i.test(h));
  // Stopka linkuje nowe poradniki + kotwicę do sekcji.
  const footer = h.match(/<footer id="site-footer"[\s\S]*?<\/footer>/)?.[0] || '';
  assert.ok(footer, 'brak stopki');
  for (const f of NEW_LANDINGS.map((l) => l.file)) assert.ok(footer.includes('href="' + f + '"'), 'stopka bez linku do ' + f);
  assert.ok(footer.includes('href="#seo-content"'), 'stopka bez kotwicy #seo-content');
  // noscript też ma nowe linki.
  const ns = (h.match(/<noscript>[\s\S]*?<\/noscript>/g) || []).join('\n');
  for (const f of NEW_LANDINGS.map((l) => l.file).concat(['kuchnia-na-wymiar.html', 'szafa-przesuwna.html', 'rozkroj-plyt.html'])) {
    assert.ok(ns.includes('href="' + f + '"'), 'noscript bez linku do ' + f);
  }
});

test('S366: index.html — JSON-LD FAQPage + WebApplication, odpowiedzi zgodne z widocznym FAQ', () => {
  const h = read('index.html');
  const graph = graphOf(h);
  const app = graph.find((x) => x['@type'] === 'WebApplication' || x['@type'] === 'SoftwareApplication');
  assert.ok(app, 'brak WebApplication/SoftwareApplication');
  assert.ok(app.featureList.join(' ').toLowerCase().includes('skos'), 'featureList bez skos');
  const faq = graph.find((x) => x['@type'] === 'FAQPage');
  assert.ok(faq, 'brak FAQPage w JSON-LD');
  assert.ok(Array.isArray(faq.mainEntity) && faq.mainEntity.length >= 5, 'FAQPage < 5 pytań');
  const visible = [...h.matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)]
    .filter((m) => m.index < h.indexOf('<footer id="site-footer"'));
  assert.equal(visible.length, faq.mainEntity.length, 'liczba pytań w FAQ i JSON-LD się różni');
  const visMap = new Map(visible.map((m) => [norm(plain(m[1])), norm(plain(m[2]))]));
  for (const q of faq.mainEntity) {
    assert.equal(q['@type'], 'Question');
    assert.ok(q.name && q.acceptedAnswer && q.acceptedAnswer['@type'] === 'Answer', 'pytanie bez odpowiedzi: ' + q.name);
    assert.ok(visMap.has(norm(q.name)), 'PYTANIE z JSON-LD nie ma odpowiednika w widocznym FAQ: ' + q.name);
    assert.equal(visMap.get(norm(q.name)), norm(q.acceptedAnswer.text), 'odpowiedź niezgodna z widoczną: ' + q.name);
  }
  const names = faq.mainEntity.map((q) => q.name.toLowerCase()).join(' | ');
  for (const kw of ['darmowy', 'kuchni', 'cie', 'telefon', 'skos', 'wnę', 'rysowa']) {
    assert.ok(names.includes(kw), 'FAQ bez tematu: ' + kw);
  }
});

test('S366: sitemap.xml, robots.txt, _headers i sw.js obejmują nowe poradniki', () => {
  const robots = read('robots.txt');
  assert.match(robots, /User-agent:\s*\*/i);
  assert.match(robots, /Allow:\s*\//i);
  assert.match(robots, /Sitemap:\s*https:\/\/stolarz\.app\/sitemap\.xml/);
  const sm = read('sitemap.xml');
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const expected = [
    'https://stolarz.app/', 'https://stolarz.app/kuchnia-na-wymiar.html', 'https://stolarz.app/szafa-przesuwna.html',
    'https://stolarz.app/rozkroj-plyt.html', 'https://stolarz.app/szafka-pod-skos.html', 'https://stolarz.app/szafka-do-wneki.html',
    'https://stolarz.app/kuchnia-na-wymiar-w-bloku.html'
  ];
  assert.deepEqual(new Set(locs), new Set(expected));
  assert.equal(locs.length, expected.length, 'sitemap ma duplikaty');
  assert.equal((sm.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) || []).length, expected.length);
  for (const loc of locs) {
    const rel = loc.replace('https://stolarz.app/', '') || 'index.html';
    assert.ok(fs.existsSync(path.join(PUB, rel)), 'sitemap wskazuje brakujący plik: ' + rel);
  }
  const headers = read('_headers');
  const sw = read('sw.js');
  for (const f of NEW_LANDINGS) {
    assert.ok(headers.includes('/' + f.file) && /no-cache/.test(headers.slice(headers.indexOf('/' + f.file), headers.indexOf('/' + f.file) + 120)), '_headers bez no-cache dla ' + f.file);
    assert.ok(sw.includes('"./' + f.file + '"'), 'sw.js SHELL bez ./' + f.file + ' (uruchom npm run gen-sw)');
  }
});

test('S366: landingi problemowe — H1, treść 400-700 słów, CTA, HowTo/Article, linkowanie', () => {
  for (const L of NEW_LANDINGS) {
    const h = read(L.file);
    assert.match(h, /<html lang="pl">/);
    assert.equal((h.match(/<h1\b/g) || []).length, 1, L.file + ' h1 count');
    const h1 = h.match(/<h1>([\s\S]*?)<\/h1>/)?.[1] || '';
    assert.ok(h1.includes(L.h1), L.file + ' h1: ' + h1);
    const title = h.match(/<title>([^<]+)<\/title>/)?.[1] || '';
    assert.ok(title.length >= 20 && title.length <= 65, L.file + ' title ' + title.length);
    const desc = meta(h, 'name', 'description') || '';
    assert.ok(desc.length >= 110 && desc.length <= 165, L.file + ' desc ' + desc.length);
    assert.equal(meta(h, 'name', 'robots'), 'index, follow');
    assert.ok(h.includes('<link rel="canonical" href="' + L.url + '">'), L.file + ' canonical');
    assert.equal(meta(h, 'property', 'og:url'), L.url);
    assert.equal(meta(h, 'property', 'og:title'), title);
    assert.equal(meta(h, 'property', 'og:description'), desc);
    assert.equal(meta(h, 'property', 'og:image'), 'https://stolarz.app/og-image.png');
    assert.equal(meta(h, 'name', 'twitter:card'), 'summary_large_image');
    assert.ok(meta(h, 'name', 'twitter:image'));
    assert.ok(meta(h, 'name', 'theme-color'));
    const main = h.match(/<main>([\s\S]*?)<\/main>/)?.[1] || '';
    const words = textWords(main);
    assert.ok(words >= 400 && words <= 700, L.file + ' słowa: ' + words);
    assert.ok((main.match(/<h2>|<h2 /g) || []).length >= 3, L.file + ' za mało H2');
    assert.ok(main.includes('<ol>') && main.includes('<ul>'), L.file + ' brak kroków/listy');
    assert.ok(h.includes('href="' + L.demo + '"'), L.file + ' CTA demo ' + L.demo);
    assert.ok(h.includes('Otwórz projektant'), L.file + ' brak CTA "Otwórz projektant"');
    assert.ok(h.includes('href="./"'), L.file + ' link do appki');
    for (const o of NEW_LANDINGS.map((x) => x.file).filter((f) => f !== L.file).concat(['kuchnia-na-wymiar.html', 'rozkroj-plyt.html'])) {
      assert.ok(h.includes('href="' + o + '"'), L.file + ' link do ' + o);
    }
    // Wszystkie lokalne linki .html muszą istnieć.
    for (const m of h.matchAll(/href="([a-z0-9-]+\.html)"/g)) {
      assert.ok(fs.existsSync(path.join(PUB, m[1])), L.file + ' link do brakującego ' + m[1]);
    }
    assert.ok(!/<script[^>]+src=["']app\.js/.test(h), L.file + ' nie może ładować appki');
    assert.ok(!/display\s*:\s*none/i.test(main), L.file + ' main nie może być ukryty');
    assert.ok(h.includes('#17181c') && h.includes('#e0a33b'), L.file + ' styl splash');
    const graph = graphOf(h);
    assert.ok(graph.some((x) => x['@type'] === 'WebPage' && x.url === L.url), L.file + ' WebPage');
    const art = graph.find((x) => x['@type'] === 'Article');
    assert.ok(art && art.headline === h1, L.file + ' Article/headline');
    const howto = graph.find((x) => x['@type'] === 'HowTo');
    assert.ok(howto && Array.isArray(howto.step) && howto.step.length >= 4, L.file + ' HowTo');
    const faq = graph.find((x) => x['@type'] === 'FAQPage');
    assert.ok(faq && faq.mainEntity.length >= 3, L.file + ' FAQPage');
    assert.ok(graph.some((x) => x['@type'] === 'BreadcrumbList'), L.file + ' BreadcrumbList');
    // Widoczne FAQ = JSON-LD FAQ.
    const vis = new Map([...main.matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)]
      .map((m) => [norm(plain(m[1])), norm(plain(m[2]))]));
    for (const q of faq.mainEntity) {
      assert.ok(vis.has(norm(q.name)), L.file + ' FAQ JSON-LD bez widocznego pytania: ' + q.name);
      assert.equal(vis.get(norm(q.name)), norm(q.acceptedAnswer.text), L.file + ' odpowiedź niezgodna: ' + q.name);
    }
  }
});

test('S366: nowe funkcje (import CSV/DXF, Linia/Wyciągnij, 50 szablonów, AI mebel bez klucza, wiercenia) w SEO i landingach', () => {
  const idx = read('index.html');
  const graph = graphOf(idx);
  const app = graph.find((x) => x['@type'] === 'WebApplication');
  const fl = app.featureList.join(' | ').toLowerCase();
  for (const kw of ['50 szablonów', 'ai mebel', 'csv', 'cutlist', 'opencutlist', 'dxf', 'linia', 'wyciągnij', 'push/pull', 'wiercen', 'bez rejestracji']) {
    assert.ok(fl.includes(kw), 'featureList bez: ' + kw);
  }
  const sec = idx.match(/<section id="seo-content"[\s\S]*?<\/section>/)?.[0] || '';
  for (const kw of ['50 szablonów', 'AI mebel', 'CSV/TSV', 'CutList', 'OptiCut', 'OpenCutList', 'DXF', 'Linia', 'Wyciągnij', 'wiercenia', 'bez rejestracji']) {
    assert.ok(sec.includes(kw), '#seo-content bez: ' + kw);
  }
  const faqNames = graph.find((x) => x['@type'] === 'FAQPage').mainEntity.map((q) => q.name).join(' | ');
  for (const kw of ['CutList', 'DXF', 'wyciąg', 'AI mebel', 'szablonów']) {
    assert.ok(faqNames.includes(kw), 'FAQ bez tematu: ' + kw);
  }
  const rozkroj = read('rozkroj-plyt.html');
  for (const kw of ['CutList', 'OptiCut', 'OpenCutList', 'CSV/TSV', 'Import DXF 2D', '$INSUNITS', 'LWPOLYLINE', 'POLYLINE', 'Instrukcja składania z wierceniami']) {
    assert.ok(rozkroj.includes(kw), 'rozkroj-plyt bez: ' + kw);
  }
  for (const f of ['kuchnia-na-wymiar.html', 'kuchnia-na-wymiar-w-bloku.html', 'szafa-przesuwna.html', 'szafka-do-wneki.html', 'szafka-pod-skos.html']) {
    const h = read(f);
    for (const kw of ['50 szablonów', 'AI mebel', 'Import listy cięcia']) {
      assert.ok(h.includes(kw), f + ' bez: ' + kw);
    }
    assert.ok(/Linia|Wyciągnij/.test(h), f + ' bez Linia/Wyciągnij');
    assert.ok(h.includes('wiercenia'), f + ' bez wierceń');
  }
});

test('S366: landingi — widoczne FAQ zgodne z JSON-LD, meta/OG/Twitter spójne', () => {
  for (const L of NEW_LANDINGS.concat([
    { file: 'kuchnia-na-wymiar.html', url: 'https://stolarz.app/kuchnia-na-wymiar.html' },
    { file: 'szafa-przesuwna.html', url: 'https://stolarz.app/szafa-przesuwna.html' },
    { file: 'rozkroj-plyt.html', url: 'https://stolarz.app/rozkroj-plyt.html' }
  ])) {
    const h = read(L.file);
    assert.ok(h.includes('<link rel="canonical" href="' + L.url + '">'), L.file + ' canonical');
    const desc = meta(h, 'name', 'description') || '';
    assert.equal(meta(h, 'property', 'og:description'), desc, L.file + ' og:description');
    assert.equal(meta(h, 'name', 'twitter:description'), desc, L.file + ' twitter:description');
    const title = h.match(/<title>([^<]+)<\/title>/)?.[1] || '';
    assert.equal(meta(h, 'property', 'og:title'), title, L.file + ' og:title');
    assert.equal(meta(h, 'name', 'twitter:title'), title, L.file + ' twitter:title');
    const faq = graphOf(h).find((x) => x['@type'] === 'FAQPage');
    assert.ok(faq, L.file + ' FAQPage');
    const vis = new Map([...h.matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)]
      .map((m) => [norm(plain(m[1])), norm(plain(m[2]))]));
    for (const q of faq.mainEntity) {
      assert.ok(vis.has(norm(q.name)), L.file + ' FAQ JSON-LD bez widocznego pytania: ' + q.name);
      assert.equal(vis.get(norm(q.name)), norm(q.acceptedAnswer.text), L.file + ' odpowiedź niezgodna: ' + q.name);
    }
    const wp = graphOf(h).find((x) => x['@type'] === 'WebPage');
    assert.equal(wp.description, desc, L.file + ' WebPage.description');
  }
});
