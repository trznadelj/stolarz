// S358: Prowadnica — prostsze użycie (od razu tryb offset na krawędzi, wpisanie mm bez ruchu myszy, HUD, i18n, tooltip).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as guides from '../../public/js/guides.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTERACTION = readInteractionSrc();
const HTML = read('public/index.html');
const UI_CONTROLS = read('public/js/ui-controls.js');
const APP = readAppSrc();
const SCENE = read('public/js/scene.js');

test('S358: start na krawędzi od razu włącza tryb offset, na płaszczyźnie tryb osi', () => {
  const X = { x: 1, y: 0, z: 0 };
  assert.equal(guides.initialGuideMode([X]), 'offset', 'krawędź → od razu offset');
  assert.equal(guides.initialGuideMode([X, { x: 0, y: 0, z: 1 }]), 'offset');
  assert.equal(guides.initialGuideMode([]), 'axis', 'płaszczyzna → oś');
  assert.equal(guides.initialGuideMode(null), 'axis');

  assert.ok(INTERACTION.includes('initialGuideMode'), 'interaction.js używa initialGuideMode');
  assert.match(INTERACTION, /mode:\s*initialGuideMode\(res\.edgeDirs\)/, 'sesja startuje w trybie zależnym od trafienia w krawędź');
  assert.match(INTERACTION, /if \(!typedVal && !moved\)[\s\S]{0,500}guide\.hud\.offsetPrompt/, 'na krawędzi bez ruchu od razu pokazuje podpowiedź offsetu');
  assert.match(INTERACTION, /fillTpl\('guide\.hud\.axisPrompt', \{ a: ax\.axis\.toUpperCase\(\) \}\)/, 'na płaszczyźnie od razu oś X/Y/Z');
});

test('S358: wpisanie mm bez ruchu myszy ustawia offset w domyślnym kierunku (dodatnia oś)', () => {
  const start = { x: 0, y: 0, z: 0 };
  const Z = { x: 0, y: 0, z: 1 };
  const Y = { x: 0, y: 1, z: 0 };
  const X = { x: 1, y: 0, z: 0 };

  // prostopadle do krawędzi, zawsze w stronę dodatniej osi (gdy brak ruchu)
  assert.deepEqual(guides.defaultOffsetDir(Y, Z), { x: 1, y: 0, z: 0 }, 'krawędź Y, ściana Z → +X');
  assert.deepEqual(guides.defaultOffsetDir(X, Z), { x: 0, y: 1, z: 0 }, 'krawędź X, ściana Z → +Y');
  assert.deepEqual(guides.defaultOffsetDir(X, Y), { x: 0, y: 0, z: 1 }, 'krawędź X, blat Y → +Z');
  assert.equal(guides.defaultOffsetDir(null, Z), null);
  assert.equal(guides.defaultOffsetDir(X, X), null, 'krawędź równoległa do normalnej nie ma prostopadłej w płaszczyźnie');

  // typed 100 bez ruchu: target == start, offset wymuszony → origin przesunięty o 100 mm
  const off = guides.offsetGuideFromDrag({ start, edgeDir: Y, planeNormal: Z, target: start, offset: 100 });
  assert.ok(off);
  assert.equal(off.type, 'offset');
  assert.equal(off.offset, 100, 'wpisana liczba ustawia offset podglądu');
  assert.deepEqual(off.origin, { x: 100, y: 0, z: 0 }, 'domyślnie w stronę +X');
  assert.deepEqual(off.dir, { x: 0, y: 1, z: 0 }, 'prowadnica równoległa do krawędzi');
  assert.deepEqual(off.offsetVec, { x: 100, y: 0, z: 0 });

  // z ruchem myszy kierunek idzie w stronę kursora (nawet gdy offset wpisany)
  const neg = guides.offsetGuideFromDrag({ start, edgeDir: Y, planeNormal: Z, target: { x: -40, y: 0, z: 0 }, offset: 100 });
  assert.equal(neg.offset, 100);
  assert.deepEqual(neg.origin, { x: -100, y: 0, z: 0 }, 'strona kursora zachowana');

  // Enter tworzy prowadnicę (createGuide), 0 mm jest odrzucane (trzeba wpisać liczbę)
  const g = guides.createGuide({ type: 'offset', origin: off.origin, dir: off.dir, offset: off.offset });
  assert.ok(g && g.type === 'offset' && g.offset === 100);
  assert.equal(guides.createGuide({ type: 'offset', origin: { x: 0, y: 0, z: 0 }, dir: Y, offset: 0 }), null, 'Enter bez liczby nie wstawia prowadnicy');
});

test('S358: klawiatura prowadnicy — cyfry od razu odświeżają podgląd, Enter zatwierdza, Esc anuluje', () => {
  const keySrc = INTERACTION.slice(INTERACTION.indexOf('function handleGuideKey'), INTERACTION.indexOf('function ensureOffsetHud'));
  assert.match(keySrc, /guideTypedAppend\(guideSession\.typed, k\)[^\n]*updateGuidePreview\(\)/, 'wpisanie cyfry woła updateGuidePreview (bez ruchu myszy)');
  assert.match(keySrc, /k === 'Enter'[^\n]*commitGuide\(\)/, 'Enter zatwierdza');
  assert.match(keySrc, /k === 'Escape'[^\n]*cancelGuide\(\)/, 'Esc anuluje');
  assert.ok(INTERACTION.includes("if (!(s.offset >= GUIDE_MIN_OFFSET)) return false;"), 'commitGuide wymaga liczby > 0');
  assert.match(INTERACTION, /const typedVal = s\.typed \? parseGuideLength\(s\.typed\) : null;/, 'podgląd parsuje wpisaną liczbę');
});

test('S358: HUD prowadnicy — duży, dwie linie (główna + podpowiedź)', () => {
  assert.ok(INTERACTION.includes("guideHud.id = 'guide-hud'"), 'istniejący HUD #guide-hud');
  assert.ok(INTERACTION.includes('font:700 20px'), 'większa czcionka głównej linii');
  assert.ok(INTERACTION.includes('font:500 13px'), 'mniejsza czcionka podpowiedzi');
  assert.ok(INTERACTION.includes('guideHud.appendChild(guideHudMain);') && INTERACTION.includes('guideHud.appendChild(guideHudHint);'), 'druga linia HUD to podpowiedź');
  assert.ok(INTERACTION.includes("i18nText('guide.hud.offsetPrompt')") && INTERACTION.includes("i18nText('guide.hint.offsetPrompt')"), 'HUD po kliknięciu w krawędź');
});

test('S358: i18n PL/EN — prostsze teksty, nowe klucze, parytet', () => {
  const keys = ['guide.hud.offsetPrompt', 'guide.hint.offsetPrompt', 'guide.hud.axisPrompt', 'guide.hud.start', 'guide.hint.start', 'guide.hint.offset', 'guide.hint.axis', 'tool.guideTitle', 'tool.desc.guide', 'tool.guideHint'];
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && en && pl !== k && en !== k, 'i18n PL/EN: ' + k);
  }
  i18n.setLang('pl');
  assert.equal(i18n.t('guide.hud.offsetPrompt'), 'Odstęp: wpisz mm i Enter (np. 100)');
  assert.equal(i18n.t('guide.hint.offsetPrompt'), 'albo przeciągnij myszą w bok od krawędzi · Esc anuluje');
  assert.equal(i18n.t('guide.hint.start'), 'Kliknij krawędź, potem wpisz odstęp');
  assert.equal(i18n.t('guide.hint.offset'), 'Wpisz odstęp w mm i naciśnij Enter · Esc anuluje');
  assert.equal(i18n.t('guide.hud.axisPrompt'), 'Oś: {a} — kliknij, żeby wstawić linię przez ten punkt');
  assert.equal(i18n.t('tool.guideTitle'), 'Linia pomocnicza (G) — prowadnica: linia w odstępie od krawędzi');
  i18n.setLang('en');
  assert.equal(i18n.t('guide.hud.offsetPrompt'), 'Offset: type mm and Enter (e.g. 100)');
  assert.equal(i18n.t('guide.hint.offsetPrompt'), 'or drag sideways from the edge · Esc cancels');
  assert.equal(i18n.t('guide.hint.offset'), 'Type the distance in mm and press Enter · Esc cancels');
  assert.ok(i18n.t('tool.guideTitle').includes('Guide line (G)'));
  i18n.setLang('pl');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet PL/EN zachowany');
});

test('S358: UI — tooltip Prowadnica (G) z opisem, ściągawka G, limity plików', () => {
  assert.ok(HTML.includes('data-i18n-title="tool.guideTitle"'), 'tooltip przycisku w Narzędziach używa tool.guideTitle');
  assert.ok(HTML.includes('id="tool-guide"') && HTML.includes('data-i18n="tool.guide"') && HTML.includes('title="Linia pomocnicza (G)"'), 'etykieta i zgodność wsteczna tooltipa');
  assert.match(UI_CONTROLS, /<code>G<\/code> linia pomocnicza \(prowadnica, Mebel\) — linia w odstępie od krawędzi/, 'ściągawka: G = Linia pomocnicza z krótkim opisem');
  assert.ok(APP.split(/\r?\n/).length < 5400, 'app.js < 5400 linii');
  assert.ok(SCENE.split(/\r?\n/).length < 5450, 'scene.js < 5450 linii');
});
