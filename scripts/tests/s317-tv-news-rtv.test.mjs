import { readAppSrc } from './app-src.mjs';
// S317: Mieszkanie w bloku — ekran TV z proceduralnym newsem + gładka szafka RTV.
// Uwaga z feedbacku 20261225-203814-8014.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import { screenNightOn } from '../../public/js/light-kit.js';
import { ROOM_FURNISH, MIESZKANIE_FURNISH } from '../../public/js/rooms-data.js';
import {
  TV_NEWS_WIDTH, TV_NEWS_HEIGHT, tvNewsStrings, drawTvNewsCanvas, createTvNewsCanvas
} from '../../public/js/tv-news.js';

const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const TV_NEWS_SRC = await readFile(new URL('../../public/js/tv-news.js', import.meta.url), 'utf8');
const APP_SRC = readAppSrc();
const rad = (ry) => ((ry || 0) * Math.PI) / 180;

// Kontekst 2D zapisujący wywołania (do testu treści newsa bez przeglądarki).
function recCtx() {
  const calls = { fillText: [], fillRect: [], arcs: [] };
  const grad = { addColorStop() {} };
  const noop = () => {};
  const target = {};
  const ctx = new Proxy(target, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === 'fillText') return (text, x, y) => { calls.fillText.push({ text: String(text), x: Number(x), y: Number(y), fill: t.fillStyle, font: t.font }); };
      if (p === 'fillRect') return (x, y, w, h) => { calls.fillRect.push({ x: Number(x), y: Number(y), w: Number(w), h: Number(h), fill: t.fillStyle }); };
      if (p === 'arc') return (x, y, r) => { calls.arcs.push({ x: Number(x), y: Number(y), r: Number(r) }); };
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => grad;
      if (p === 'measureText') return (text) => ({ width: String(text).length * 14 });
      return noop;
    },
    set(t, p, v) { t[p] = v; return true; }
  });
  return { ctx, calls };
}

test('S317 TV w Mieszkaniu: flaga tvNews tylko w Mieszkaniu w bloku, kopiowana przez placeDecoration', () => {
  const tv = MIESZKANIE_FURNISH.find((f) => f.dec === 'telewizor-75');
  assert.ok(tv, 'telewizor-75 w Mieszkaniu');
  assert.equal(tv.ry, 90, 'ekran zwrócony do wnętrza pokoju');
  assert.equal(tv.tvNews, true, 'telewizor w Mieszkaniu włącza proceduralny news');
  // Inne pokoje z TV bez flagi — ich ekrany bez zmian.
  for (const [name, list] of Object.entries(ROOM_FURNISH)) {
    for (const f of list || []) {
      if (f && f.dec && String(f.dec).indexOf('telewizor') === 0) {
        assert.notEqual(f.tvNews, true, 'TV w pokoju ' + name + ' bez tvNews');
      }
    }
  }
  // app.js kopiuje flagę tvNews z definicji umeblowania do elementu dekoracji.
  assert.match(APP_SRC, /'catWalkArea', 'tvNews'\]\.forEach/, 'placeDecoration kopiuje tvNews');
});

test('S317 news na ekranie TV: 16:9, pasek NA ŻYWO, zegar, kanał, nagłówek i przewijany ticker', () => {
  assert.equal(TV_NEWS_WIDTH / TV_NEWS_HEIGHT, 16 / 9, 'ekran 16:9');
  resetStore(store);
  i18n.setLang('pl');
  const cv = { width: TV_NEWS_WIDTH, height: TV_NEWS_HEIGHT };
  const { ctx, calls } = recCtx();
  drawTvNewsCanvas(cv, { ctx, tickerOffset: 0, clock: '20:45' });
  const texts = calls.fillText.map((c) => c.text);
  assert.ok(texts.includes('NA ŻYWO'), 'czerwony pasek NA ŻYWO');
  assert.ok(texts.includes('STOLARZ INFO'), 'generyczny kanał STOLARZ INFO (bez prawdziwych marek)');
  assert.ok(texts.includes('20:45'), 'zegar');
  assert.ok(texts.some((t) => /Mieszkańcy bloku zachwyceni nową kuchnią/.test(t)), 'zabawny nagłówek');
  const live = calls.fillText.find((c) => c.text === 'NA ŻYWO');
  assert.equal(live.fill, '#ffffff', 'biały napis na czerwonym pasku');
  const tickerDraws = calls.fillText.filter((c) => /Kuchnia w U gotowa w weekend/.test(c.text));
  assert.ok(tickerDraws.length >= 1, 'ticker z napisami newsa');
  assert.ok(calls.fillText.some((c) => /Osiedlowa legenda/.test(c.text)), 'ticker zawiera zabawne wiadomości');
  assert.ok(calls.fillRect.some((r) => r.fill === '#c8102e'), 'czerwone paski serwisu');
  assert.ok(calls.fillRect.some((r) => r.fill === '#04122a'), 'granatowy pasek tickera');
  // Ticker się przesuwa (offset zmienia pozycję tekstu).
  const { ctx: ctx2, calls: calls2 } = recCtx();
  drawTvNewsCanvas(cv, { ctx: ctx2, tickerOffset: 500, clock: '20:45' });
  const firstA = calls.fillText.find((c) => /Kuchnia w U gotowa w weekend/.test(c.text));
  const firstB = calls2.fillText.find((c) => /Kuchnia w U gotowa w weekend/.test(c.text));
  assert.ok(firstA && firstB && firstA.x !== firstB.x, 'ticker przewija się w poziomie');
});

test('S317 news po angielsku (i18n) i fabryka canvasa', () => {
  i18n.setLang('en');
  assert.equal(tvNewsStrings().live, 'LIVE');
  assert.ok(/Block residents delighted/.test(tvNewsStrings().headline));
  const { ctx, calls } = recCtx();
  drawTvNewsCanvas({ width: TV_NEWS_WIDTH, height: TV_NEWS_HEIGHT }, { ctx, lang: 'en', clock: '20:45' });
  assert.ok(calls.fillText.some((c) => c.text === 'LIVE'));
  i18n.setLang('pl');
  const c = createTvNewsCanvas();
  assert.equal(c.width, TV_NEWS_WIDTH);
  assert.equal(c.height, TV_NEWS_HEIGHT);
});

test('S317 scene.js: tekstura newsa, remap UV ekranu, emisja w nocy bez niebieskiego tintu, animacja', () => {
  assert.match(SCENE_SRC, /import \{ setupTvNewsScreen, registerTvNewsScreen, clearTvNewsScreens, animateTvNewsScreens, TV_NEWS_EMISSIVE \} from '\.\/tv-news\.js'/);
  assert.match(SCENE_SRC, /el\.tvNews && mat/, 'scena podpina news gdy flaga tvNews');
  assert.match(SCENE_SRC, /const news = setupTvNewsScreen\(o, mat\);/, 'scena korzysta z helpera tv-news.js');
  // S333: plansza 16:9 przed przednią ścianką TV (ekran modelu na +Z) z teksturą jako map i emissiveMap.
  assert.match(TV_NEWS_SRC, /map: tex, emissiveMap: tex/, 'tekstura newsa jako map i emissiveMap');
  assert.match(TV_NEWS_SRC, /new THREE\.Mesh\(new THREE\.PlaneGeometry\(pw, ph\), smat\)/, 'plansza newsa 16:9 (PlaneGeometry)');
  assert.match(TV_NEWS_SRC, /new THREE\.CanvasTexture\(cv\)/, 'proceduralna tekstura canvas dla ekranu TV');
  assert.match(SCENE_SRC, /animateTvNewsScreens\(\); \/\/ S317/, 'animacja tickera w pętli renderu');
  assert.match(SCENE_SRC, /clearTvNewsScreens\(\); \/\/ S317/, 'ekrany news czyszczone przy przebudowie sceny');
  assert.match(SCENE_SRC, /o\.userData\.tvNews \? 0xffffff : SCREEN_NIGHT_EMISSIVE/, 'nocą news świeci własną teksturą (biała emisja), nie niebieskim tintem');

  // Harness updateScreenGlow (jak w S286): news świeci białym emissive, zwykły TV nadal chłodno-niebiesko.
  const a = SCENE_SRC.indexOf('function updateScreenGlow(night) {');
  const b = SCENE_SRC.indexOf('// Oświetlenie sufitowe LED: konfiguracja');
  assert.ok(a > 0 && b > a, 'wycinek updateScreenGlow');
  const src = SCENE_SRC.slice(a, b);
  const mk = (el, sun, f, news) => {
    const scene = new THREE.Scene();
    const mat = new THREE.MeshStandardMaterial({ emissive: 0xffffff, emissiveIntensity: 1 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    mesh.userData = {
      isScreenMesh: true, screenElId: el.id,
      screenBaseEmissive: news ? 0xffffff : 0, screenBaseIntensity: news ? 0.62 : 1
    };
    if (news) mesh.userData.tvNews = true;
    scene.add(mesh);
    const st = { state: { elements: [el] }, sun, getEl(id) { return id === el.id ? el : null; } };
    const fn = new Function('THREE', 'store', 'scene', 'lampFactor', 'screenNightOn', 'SCREEN_NIGHT_EMISSIVE', 'SCREEN_NIGHT_EMISSIVE_INTENSITY',
      src + '\nreturn { updateScreenGlow };')(THREE, st, scene, () => f, screenNightOn, 0x86b4e6, 1.5);
    return { fn, mat, mesh };
  };
  const tvEl = { id: 'tv-news', type: 'model', model: 'telewizor.glb', tvNews: true };
  let h = mk(tvEl, { enabled: false }, 1, true);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissive.getHex(), 0xffffff, 'news w nocy: biała emisja (kolorowa tekstura)');
  assert.equal(h.mat.emissiveIntensity, 1.5, 'news w nocy: pełna emisja ekranu');
  h = mk(tvEl, { enabled: true, hour: 12 }, 1, true);
  h.fn.updateScreenGlow(false);
  assert.equal(h.mat.emissive.getHex(), 0xffffff, 'news w dzień: biała emisja');
  assert.equal(h.mat.emissiveIntensity, 0.62, 'news w dzień: bazowa emisja');
  // Zwykły TV bez flagi zachowuje dotychczasowe zachowanie (S286).
  h = mk({ id: 'tv', model: 'telewizor.glb' }, { enabled: false }, 1, false);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissive.getHex(), 0x86b4e6, 'zwykły TV w nocy nadal chłodno-niebieski');
});

test('S317 szafka RTV w Mieszkaniu: gładki blat (pełne nakrycie) i gładkie fronty, korpus spójny z salonem', () => {
  resetStore(store);
  i18n.setLang('pl');
  const rtv = MIESZKANIE_FURNISH.find((f) => f.kind === 'rtv');
  assert.ok(rtv, 'szafka RTV w Mieszkaniu');
  assert.equal(rtv.material, 'm-grafit18', 'S523: korpus grafit jak blat i fronty (jednolity kolor szafki RTV)');
  const md = store.materialDef('m-grafit18');
  assert.ok(md && md.kind === 'plain', 'materiał blatów/frontów jest gładki (kind=plain, bez struktury drewna)');
  const tp = templates.getTemplate('rtv');
  const params = Object.assign({}, tp.defaults, rtv.overrides || {}, { materialId: rtv.material });
  assert.equal(params.topOverlap, 'top', 'blat nakrywa boki (ciągła gładka powierzchnia)');
  assert.equal(params.legs, 80, 'nóżki 80 mm jak w Salonie');
  assert.ok(!params.topMaterialId || params.topMaterialId === 'm-grafit18', 'S523: blat z materiału korpusu (grafit)');
  assert.ok(!params.doorMaterialId || params.doorMaterialId === 'm-grafit18', 'S523: fronty z materiału korpusu (grafit)');
  const els = templates.generateFor('rtv', params);
  const panel = (e) => e.type === 'panel';
  const top = els.filter((e) => panel(e) && e.width === params.width && Math.abs(e.transform.rx) > 1).sort((a, b) => b.transform.y - a.transform.y)[0];
  assert.ok(top, 'blat (wierzch) szafki RTV');
  assert.equal(top.width, params.width, 'blat na całą szerokość (nakrywa boki)');
  assert.equal(top.height, params.depth, 'blat na całą głębokość');
  assert.equal(top.materialId, 'm-grafit18', 'blat z gładkiego materiału');
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, 'dwa fronty');
  for (const d of doors) {
    assert.equal(d.materialId, 'm-grafit18', 'front gładki, spójny z blatem');
    assert.equal(d.thickness, params.thickness, 'płaski front (bez ramek)');
    assert.ok(!d.frontStyle || d.frontStyle === 'flat', 'front płaski');
  }
  const sides = els.filter((e) => panel(e) && (e.name === 'Bok lewy' || e.name === 'Bok prawy'));
  assert.ok(sides.length >= 2, 'boki korpusu');
  for (const s of sides) assert.equal(s.materialId, 'm-grafit18', 'S523: boki korpusu grafit (jednolity kolor)');
  const legs = els.filter((e) => panel(e) && e.width === 40 && e.height === 80);
  assert.equal(legs.length, 6, '6 nóżek 40×80');
  for (const l of legs) assert.equal(l.materialId, 'm-grafit18', 'S523: nóżki grafit (jak cała szafka RTV)');
  // Szafka nie zasłania ekranu TV: góra szafki (450 + 80) poniżej dolnej krawędzi telewizora (620).
  const topY = top.transform.y + (top.thickness || 0) / 2; // blat jest poziomy: oś Y to grubość płyty
  const tv = MIESZKANIE_FURNISH.find((f) => f.dec === 'telewizor-75');
  assert.ok(topY <= tv.y, 'blat RTV (' + topY + ' mm) poniżej TV (' + tv.y + ' mm)');
  // Pozycja/obrót bez zmian względem S286 (pod TV, plecami do ściany).
  assert.equal(rtv.x, -126);
  assert.equal(rtv.z, -1400);
  assert.equal(rtv.ry, -90);
});
