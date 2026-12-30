// S265: menu trybu renderowania — Szybki (bez swiatel) pierwszy, Normalny pod nim, Foto, Raytracing;
// ikonki przy kazdej pozycji menu trybu renderowania (glowne + podmenu Raytracing) i typu widoku (Widok).
// Test statyczny: HTML/CSS/i18n; brak przegladarki (szybki).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const s265Start = CSS.indexOf('S265:');
const S265 = s265Start >= 0 ? CSS.slice(s265Start) : '';
const renderMenu = HTML.slice(HTML.indexOf('id="render-menu"'), HTML.indexOf('id="view-rot-right"'));
const raySub = HTML.slice(HTML.indexOf('id="render-ray-sub"'), HTML.indexOf('id="btn-bw"'));
const viewMenuStart = HTML.indexOf('id="view-select-menu"');
const viewMenu = HTML.slice(viewMenuStart, HTML.indexOf('</div>', viewMenuStart));
const buttons = (src) => [...src.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g)].map((m) => m[0]);
const btnByAttr = (src, re) => buttons(src).find((b) => re.test(b));

test('S265/S578: kolejnosc #render-menu — Szybki (bez swiatel) pierwszy, potem Normalny, Foto, Raytracing (HDRI usuniety)', () => {
  const pFast = renderMenu.indexOf('data-render="fast"');
  const pNormal = renderMenu.indexOf('data-render="normal"');
  const pPhoto = renderMenu.indexOf('data-render="photo"');
  const pRay = renderMenu.indexOf('id="render-ray-item"');
  for (const [name, p] of [['fast', pFast], ['normal', pNormal], ['photo', pPhoto], ['raytracing', pRay]]) {
    assert.ok(p >= 0, 'pozycja ' + name + ' w #render-menu');
  }
  assert.ok(pFast < pNormal, 'Szybki przed Normalnym');
  assert.ok(pNormal < pPhoto, 'Normalny przed Foto');
  assert.equal(renderMenu.indexOf('data-render="hdri"'), -1, 'S578: tryb HDRI usuniety');
  assert.ok(pPhoto < pRay, 'Foto przed Raytracing');
  // 5 glownych pozycji (S259: doszedl osobny tryb HDRI)
  const mainBtns = buttons(renderMenu).filter((b) => /data-render="(fast|normal|photo)"|id="render-ray-item"/.test(b));
  assert.equal(mainBtns.length, 4, '4 glowne pozycje menu trybu renderowania (S578: bez HDRI)');
  assert.ok(renderMenu.indexOf('id="render-ray-sub"') > pRay, 'podmenu ray pod pozycja Raytracing');
});

test('S265: ikonki przy kazdej pozycji menu trybu renderowania (glowne + Raytracing + dodatki)', () => {
  const expectIcon = (btn, label) => {
    assert.ok(btn, 'przycisk istnieje: ' + label);
    const main = btn.match(/<span class="menu-main">([\s\S]*?)<\/span><span class="menu-sub"/);
    assert.ok(main, 'menu-main + menu-sub w: ' + label);
    assert.match(main[1], /^<span class="menu-ico" aria-hidden="true">[^<]+<\/span>/, 'ikonka jako pierwszy element menu-main: ' + label);
    const ico = main[1].match(/^<span class="menu-ico" aria-hidden="true">([^<]+)<\/span>/);
    assert.ok(ico && ico[1].trim().length > 0, 'niepusta ikonka: ' + label);
  };
  expectIcon(btnByAttr(renderMenu, /data-render="fast"/), 'Szybki');
  expectIcon(btnByAttr(renderMenu, /data-render="normal"/), 'Normalny');
  expectIcon(btnByAttr(renderMenu, /data-render="photo"/), 'Foto');
  expectIcon(btnByAttr(renderMenu, /id="render-ray-item"/), 'Raytracing');
  expectIcon(btnByAttr(raySub, /data-render="ray-fast"/), 'Raytracing szybki');
  expectIcon(btnByAttr(raySub, /data-render="ray-smooth"/), 'Raytracing wygladzony');
  expectIcon(btnByAttr(raySub, /data-render="ray-best"/), 'Raytracing dokladny');
  expectIcon(btnByAttr(renderMenu, /id="btn-denoise-strength"/), 'Odszumianie');
  expectIcon(btnByAttr(renderMenu, /id="btn-auto-quality"/), 'Auto jakosc');
  expectIcon(btnByAttr(renderMenu, /id="btn-bw"/), 'Czarno-bialy');
  expectIcon(btnByAttr(renderMenu, /data-quality="auto"/), 'Jakosc auto');
  expectIcon(btnByAttr(renderMenu, /data-quality="high"/), 'Jakosc wysoka');
  expectIcon(btnByAttr(renderMenu, /data-quality="low"/), 'Jakosc niska');
});

test('S265: ikonki przy kazdej pozycji menu Widok (Persp, Izo, 4 widoki, Gora, Przod, Bok) + S701/S718 X-ray/Krawedzie w glownym menu renderu', () => {
  for (const v of ['persp', 'iso', 'quad', 'top', 'front', 'side']) {
    const btn = btnByAttr(viewMenu, new RegExp('data-view="' + v + '"'));
    assert.ok(btn, 'pozycja widoku ' + v);
    assert.match(btn, /<span class="menu-main"><span class="menu-ico" aria-hidden="true">[^<]+/, 'ikonka w menu-main: ' + v);
  }
  const qualitySub = renderMenu.slice(renderMenu.indexOf('id="render-quality-sub"'));
  for (const id of ['btn-xray', 'btn-edges']) {
    assert.ok(!btnByAttr(viewMenu, new RegExp('id="' + id + '"')), 'S701: ' + id + ' poza menu Widok');
    assert.ok(!btnByAttr(qualitySub, new RegExp('id="' + id + '"')), 'S718: ' + id + ' poza podmenu jakosci');
    const btn = btnByAttr(renderMenu, new RegExp('id="' + id + '"'));
    assert.ok(btn, 'S718: przelacznik ' + id + ' w glownym menu renderu');
    assert.ok(btn.includes('menu-row-toggle') || btn.includes('menu-row-check'), 'S728: ' + id + ' w stylu wiersza menu');
    assert.match(btn, /<span class="menu-main"><span class="menu-ico" aria-hidden="true">[^<]+/, 'ikonka w menu-main: ' + id);
  }
});

test('S265: CSS ikon — kolumna po lewej w .menu-main, tylko @media na najwyzszym poziomie, zbalansowane nawiasy', () => {
  assert.ok(s265Start > CSS.indexOf('S254:'), 'blok S265 po S254');
  assert.ok(S265.length > 500, 'blok S265 w style.css');
  assert.match(S265.slice(0, S265.indexOf('{')), /@media/);
  let depth = 0;
  for (const ch of S265) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy');
  const tops = S265.split('\n').filter((l) => /^[^ @\/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'tylko @media na najwyzszym poziomie');
  assert.match(S265, /#render-menu:not\(\.palette\) \.menu-main[\s\S]*display:\s*flex;[^}]*align-items:\s*center/, 'wiersz ikona+etykieta w dropdownie');
  assert.match(S265, /#view-select-menu:not\(\.palette\) \.menu-main/, 'menu Widok: wiersz ikona+etykieta');
  assert.match(S265, /#render-menu \.menu-ico[\s\S]*flex:\s*none;[\s\S]*width:\s*24px;[\s\S]*text-align:\s*center/, 'ikona w staly kolumnie po lewej');
  assert.match(S265, /#view-select-menu \.menu-ico/, 'ikony menu Widok');
  assert.match(S265, /#render-ray-sub \.menu-ico/, 'ikony podmenu Raytracing');
  assert.match(S265, /\.float-dialog\.palette #render-menu \.menu-ico[\s\S]*font-size:\s*21px/, 'paleta: wieksza ikona');
  assert.match(S265, /@media \(max-width: 820px\)[\s\S]*\.menu-ico[\s\S]*font-size:\s*19px/, 'telefon: czytelniejsza ikona');
});

test('S265: i18n PL/EN parity — etykiety trybow i widokow bez zdublowanych ikon', () => {
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  const keys = ['render.fast', 'render.normal', 'render.photo', 'render.raytracing', 'render.rayFast', 'render.raySmooth', 'render.rayBest',
    'view.persp', 'view.iso', 'view.quad', 'view.top', 'view.front', 'view.side', 'btn.xray', 'btn.edges', 'btn.bw'];
  for (const k of keys) {
    i18n.setLang('pl'); const pl = i18n.t(k);
    i18n.setLang('en'); const en = i18n.t(k);
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
  }
  // ikony sa w HTML (.menu-ico), wiec etykiety przeclacznikow nie moga zaczynac sie od emoji
  for (const k of ['btn.xray', 'btn.edges', 'btn.bw']) {
    i18n.setLang('pl');
    assert.match(i18n.t(k), /^[A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż]/, k + ' PL bez wiodacej ikony');
    i18n.setLang('en');
    assert.match(i18n.t(k), /^[A-Za-z]/, k + ' EN bez wiodacej ikony');
  }
  i18n.setLang('pl');
});
