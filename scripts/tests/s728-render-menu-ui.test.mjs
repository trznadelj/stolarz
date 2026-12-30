// S728: menu Tryb renderowania — Raytracing jak zwykły wiersz, X-ray z podmenu łączników, ujednolicone wiersze Krawędzie/Linie/Wymiary.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { initRenderXraySub } from '../../public/js/render-xray-sub.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const RENDER = HTML.slice(HTML.indexOf('id="render-menu"'), HTML.indexOf('id="view-rot-right"', HTML.indexOf('id="render-menu"')));

test('S728 (1): Raytracing — zwykły wiersz (bez file-submenu-btn), ta sama wysokość/typografia, chevron po prawej', () => {
  const r = HTML.indexOf('id="render-ray-item"');
  const tag = HTML.slice(HTML.lastIndexOf('<button', r), HTML.indexOf('</button>', r) + 9);
  assert.ok(!tag.includes('file-submenu-btn'), 'bez klasy file-submenu-btn (która łamie układ wiersza)');
  assert.match(tag, /aria-haspopup="true"/);
  assert.match(tag, /<span class="menu-main">[\s\S]*<span data-i18n="render\.raytracing">Raytracing<\/span>/);
  assert.match(tag, /<span class="menu-sub" data-i18n="render\.rayDesc">/);
  assert.match(tag, /<span class="fm-chevron" aria-hidden="true">/);
  const CSSS728 = CSS.slice(CSS.indexOf('/* === S728:'));
  assert.match(CSSS728, /#render-menu:not\(\.palette\) #render-ray-item,[\s\S]*?display:\s*flex;\s*flex-direction:\s*column;\s*align-items:\s*flex-start;[\s\S]*?min-height:\s*46px;\s*padding:\s*8px 10px;/);
  assert.match(CSSS728, /#render-menu:not\(\.palette\) #render-ray-item \.fm-chevron \{[^}]*position:\s*absolute;[^}]*right:\s*10px;[^}]*top:\s*50%;[^}]*transform:\s*translateY\(-50%\)/);
});

test('S728 (2): X-ray — wiersz jak inne guziki + podmenu łączników (select tylko w #render-xray-sub)', () => {
  const rowStart = HTML.indexOf('id="xray-row"');
  const rowHtml = HTML.slice(rowStart, HTML.indexOf('</div>', rowStart) + 6);
  assert.match(rowHtml, /<button id="btn-xray" class="view-toggle menu-row-toggle">/, 'X-ray jako wiersz menu');
  assert.match(rowHtml, /<span class="menu-main"><span class="menu-ico"[^>]*>[^<]+<\/span><span data-i18n="btn\.xray">X-ray<\/span><\/span><span class="menu-sub" data-i18n="btn\.xray\.desc">/, 'ikona + X-ray + podpis');
  assert.match(rowHtml, /<button id="xray-more" type="button" class="render-row-more" aria-haspopup="true" aria-expanded="false"/, 'chevron otwierający podmenu');
  assert.match(rowHtml, /render-row-caret/);
  assert.ok(!rowHtml.includes('xray-conn-filter'), 'selecta nie ma w wierszu X-ray');
  const subStart = HTML.indexOf('id="render-xray-sub"');
  const subHtml = HTML.slice(subStart, HTML.indexOf('</div>', subStart));
  assert.match(HTML, /<div id="render-xray-sub" class="render-submenu hidden" role="menu">/, 'podmenu domyślnie zwinięte');
  for (const id of ['xray-conn-filter-wrap', 'xray-conn-filter']) assert.ok(subHtml.includes('id="' + id + '"'), 'w podmenu: ' + id);
  for (const v of ['all', 'selected', 'eccentric', 'confirmat', 'through']) assert.ok(subHtml.includes('value="' + v + '"'), 'opcja filtra: ' + v);
  assert.equal((HTML.match(/id="xray-conn-filter"/g) || []).length, 1, 'jeden select filtra');
  assert.equal((HTML.match(/id="btn-xray"/g) || []).length, 1, 'jeden btn-xray');
});

test('S728 (3): initRenderXraySub — chevron otwiera/zamyka podmenu, render-btn zamyka, aria-expanded zsynchronizowane', () => {
  const mk = (id, cls) => {
    const set = new Set(cls || []);
    const obj = { id, attrs: {}, classList: { contains: (c) => set.has(c), toggle: (c, on) => { if (on) set.add(c); else set.delete(c); }, add: (c) => set.add(c), remove: (c) => set.delete(c) } };
    obj.setAttribute = (k, v) => { obj.attrs[k] = v; };
    obj.addEventListener = (ev, fn) => { if (ev === 'click') obj.onClick = fn; };
    return obj;
  };
  const more = mk('xray-more'); const sub = mk('render-xray-sub', ['hidden']); const rb = mk('render-btn');
  const doc = { getElementById: (id) => ({ 'xray-more': more, 'render-xray-sub': sub, 'render-btn': rb }[id] || null) };
  const api = initRenderXraySub(doc);
  assert.ok(api && !api.isOpen(), 'start: podmenu zwinięte');
  more.onclick({ stopPropagation() {} });
  assert.ok(api.isOpen() && more.attrs['aria-expanded'] === 'true', 'klik chevronu otwiera podmenu');
  more.onclick({ stopPropagation() {} });
  assert.ok(!api.isOpen() && more.attrs['aria-expanded'] === 'false', 'ponowny klik zamyka');
  more.onclick({ stopPropagation() {} });
  rb.onClick();
  assert.ok(!api.isOpen() && more.attrs['aria-expanded'] === 'false', 'render-btn zamyka podmenu');
  assert.equal(initRenderXraySub(null), null, 'bez DOM bezpiecznie');
});

test('S728 (4): Krawędzie / Linie pomocnicze / Wymiary — jeden styl wiersza (menu-row-toggle / menu-row-check) + podpis w menu-sub', () => {
  const readBtn = (id) => { const i = HTML.indexOf('id="' + id + '"'); return HTML.slice(HTML.lastIndexOf('<', i), HTML.indexOf('</button>', i) + 9); };
  const edges = readBtn('btn-edges');
  assert.match(edges, /class="view-toggle menu-row-toggle"/);
  assert.match(edges, /<span class="menu-main"><span class="menu-ico"[^>]*>[^<]+<\/span><span data-i18n="btn\.edges">Krawędzie<\/span><\/span><span class="menu-sub" data-i18n="btn\.edges\.desc">/, 'Krawędzie: ikona + nazwa + podpis');
  const gStart = HTML.indexOf('for="chk-guides"');
  const guides = HTML.slice(HTML.lastIndexOf('<label', gStart), HTML.indexOf('</label>', gStart) + 8);
  assert.match(guides, /class="view-check menu-row-check"/, 'Linie: styl wiersza menu');
  assert.ok(guides.includes('<span class="menu-ico menu-ico-check"><input type="checkbox" id="chk-guides" checked></span>'), 'checkbox w tym samym miejscu co ikony');
  assert.match(guides, /<span data-i18n="btn\.guides">Linie pomocnicze<\/span><\/span><span class="menu-sub" data-i18n="btn\.guides\.desc">/, 'Linie: nazwa + podpis');
  const dims = readBtn('dims-label');
  assert.match(dims, /class="view-toggle menu-row-toggle"/);
  assert.ok(!/tb-toggle|tb-ico|tb-label/.test(dims), 'Wymiary bez klas tb-* (stary kafelek)');
  assert.match(dims, /<span class="menu-main"><span class="menu-ico"[^>]*>[^<]+<\/span><span data-i18n="dims\.furniture">Wymiary mebli<\/span><\/span><span class="menu-sub" data-i18n="dims\.desc">/, 'Wymiary: ikona + nazwa + podpis');
  const S728 = CSS.slice(CSS.indexOf('/* === S728:'));
  assert.match(S728, /@media all \{/);
  assert.match(S728, /#render-menu:not\(\.palette\) \.menu-row-toggle,\s*#render-menu:not\(\.palette\) \.menu-row-check \{[^}]*min-height:\s*46px;\s*padding:\s*8px 10px;/, 'wspólny padding/wysokość wierszy');
  assert.match(S728, /#render-menu:not\(\.palette\) \.menu-row-toggle \.menu-ico,\s*#render-menu:not\(\.palette\) \.menu-row-check \.menu-ico \{[^}]*width:\s*24px;/, 'ikona/checkbox w tej samej szerokości (24 px)');
  i18n.setLang('pl');
  assert.equal(i18n.t('btn.guides.desc'), 'pokaż linie pomocnicze');
  assert.equal(i18n.t('dims.desc'), 'w widokach izo, góra, przód, bok');
  i18n.setLang('en');
  assert.equal(i18n.t('btn.guides.desc'), 'show guide lines');
  assert.equal(i18n.t('dims.desc'), 'iso / top / front / side views');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
