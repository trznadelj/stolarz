// S538: sprzątanie po burzy „co usunąć” —
// (1) duplikaty „Dodaj” usunięte: „Wszystkie przykłady” i „AI mebel” z menu ☰ (idki przeniesione do ukrytego #legacy-triggers),
//     na telefonie sekcja „Dodaj” (#sec-templates) jest przenoszona z panelu Elementy do #legacy-triggers (hub FAB S478 pokrywa wszystko);
// (2) stary samouczek 7-krokowy #coach usunięty z index.html i hints.js — onboarding to intro (3 karty) + dymki S486 (#coach-bubble).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const HINTS = read('public/js/hints.js');
const CSS = read('public/style.css');

test('S538 (1): menu ☰ bez duplikatów „Wszystkie przykłady” i „AI mebel” — idki w ukrytym #legacy-triggers', () => {
  const fm = HTML.slice(HTML.indexOf('id="file-menu"'), HTML.indexOf('<div class="tb-group" id="undo-group">'));
  const legacy = HTML.slice(HTML.indexOf('id="legacy-triggers"'), HTML.indexOf('<div id="layout">'));
  assert.ok(legacy.length > 100, 'kontener #legacy-triggers istnieje przed #layout');
  assert.match(legacy, /id="legacy-triggers" class="hidden" aria-hidden="true"/, 'ukryty dla UI i czytników');
  for (const id of ['btn-room-presets', 'btn-ai-furniture-menu']) {
    assert.ok(!fm.includes('id="' + id + '"'), 'brak duplikatu w menu ☰: ' + id);
    assert.ok(legacy.includes('id="' + id + '"'), 'id zachowany w legacy-triggers: ' + id);
  }
  assert.ok(legacy.includes('data-open-ai-furniture'), 'AI mebel nadal otwiera dialog przez data-open-ai-furniture');
  assert.ok(legacy.includes('data-icon='), 'ikony (data-icon) zachowane na wyzwalaczach');
  // hub FAB (mobile) i panel Dodaj (desktop) nadal mają wszystkie 6 wejść
  const hub = HTML.slice(HTML.indexOf('id="add-hub"'), HTML.indexOf('<div id="layout">'));
  for (const target of ['btn-templates', 'btn-ai-furniture', 'file-import', 'btn-closet', 'btn-wardrobe-wizard', 'btn-wardrobe-2d', 'btn-kitchen', 'btn-kitchen-resume']) {
    assert.ok(hub.includes('data-ah-target="' + target + '"'), 'hub FAB ma wejście: ' + target);
  }
  const dodaj = HTML.slice(HTML.indexOf('id="sec-templates"'), HTML.indexOf('id="sec-elements"'));
  for (const id of ['btn-library', 'btn-templates', 'btn-ai-furniture-dodaj', 'btn-decorations']) assert.ok(dodaj.includes('id="' + id + '"'), 'panel Dodaj ma: ' + id);
});

test('S538 (2): na telefonie sekcja „Dodaj” znika z panelu Elementy w DOM (przenoszona do legacy-triggers)', () => {
  assert.ok(APP.includes("window.matchMedia('(max-width: 820px)').matches"), 'warunek telefonu (820 px)');
  const iMove = APP.indexOf("lt.appendChild(st)");
  assert.ok(iMove > 0, 'JS przenosi #sec-templates do #legacy-triggers na telefonie');
  const block = APP.slice(Math.max(0, iMove - 400), iMove + 60);
  assert.ok(block.includes('const st = $("sec-templates"), lt = $("legacy-triggers")'), 'przenosi #sec-templates');
  assert.ok(block.includes('st.parentNode === $("left")'), 'tylko z lewego panelu (desktop zostaje bez zmian)');
  // desktop: CSS S478 nadal chowa sekcję tylko na telefonie (i tak już jej tam nie ma w DOM)
  assert.ok(CSS.includes('#left #sec-templates.side-sec { display: none !important; }'), 'stara reguła CSS zostaje bezpiecznikiem');
});

test('S538 (3): stary samouczek 7-krokowy #coach usunięty z HTML i hints.js', () => {
  for (const id of ['id="coach"', 'id="coach-hole"', 'id="coach-tip"', 'id="coach-step"', 'id="coach-title"', 'id="coach-text"', 'id="coach-prev"', 'id="coach-next"', 'id="coach-skip"']) {
    assert.ok(!HTML.includes(id), 'brak w index.html: ' + id);
  }
  assert.ok(!HTML.includes('Coach marks (samouczek)'), 'brak komentarza bloku coacha');
  assert.ok(!/const TOUR = \[/.test(HINTS), 'brak listy TOUR w hints.js');
  assert.ok(!/function openTour|function showStep|function closeTour/.test(HINTS), 'brak funkcji tour w hints.js');
  assert.ok(!HINTS.includes("$('coach')") && !HINTS.includes("$('coach-next')"), 'hints.js nie dotyka #coach');
  assert.ok(!HINTS.includes('btn-tour') && !HINTS.includes('btn-intro-tour'), 'brak przycisków tour');
});

test('S538 (4): po usunięciu tour onboarding działa dalej — intro, dymki S486, tryb nauki, podpowiedzi, animacje', () => {
  assert.ok(HINTS.includes('export function initHints()'), 'initHints zostaje');
  assert.ok(HINTS.includes('export function animationsHTML()'), 'animacje pomocy zostają');
  assert.ok(HINTS.includes('const HINTS = ['), 'podpowiedzi (title) zostają');
  assert.ok(/prostokąt lub wielokąt/i.test(HINTS), 'podpowiedź narzędzi (S357) zostaje w hints.js');
  assert.ok(HINTS.includes('const TASKS = [') && HINTS.includes('function openLearn()'), 'tryb nauki zostaje');
  assert.ok(HINTS.includes("['btn-learn', 'btn-learn-menu']"), 'btn-learn-menu nadal otwiera tryb nauki');
  assert.ok(HTML.includes('id="learn-panel"') && HTML.includes('id="btn-learn-menu"'), 'panel trybu nauki i pozycja w Pomocy zostają');
  assert.ok(HTML.includes('id="overlay-intro"'), 'intro (3 karty) zostaje');
  assert.ok(read('public/js/coach.js').includes("el.id = 'coach-bubble'"), 'nowy coach S486 (#coach-bubble) zostaje');
  assert.ok(APP.includes('initCoach({') && APP.includes('coach.projectChanged('), 'hook coacha S486 zostaje w app.js');
});

test('S538 (5): brak osieroconych referencji do #coach w kodzie (poza #coach-bubble / CSS)', () => {
  // dozwolone: coach.js/coach-bubble, testy S486/S502/S526/S538, CSS .coach* (martwe reguły — do sprzątnięcia osobno)
  const refs = [];
  for (const f of ['public/app.js', 'public/js/hints.js', 'public/js/app-demos.js', 'public/js/app-runtime.js', 'public/js/ui-controls.js']) {
    const src = read(f);
    if (/\$\('coach'\)|getElementById\('coach'\)|#coach['"]/.test(src)) refs.push(f);
  }
  assert.deepEqual(refs, [], 'brak referencji do starego #coach w JS: ' + refs.join(', '));
  assert.ok(!/stolarz_tour_done/.test(HINTS), 'brak zapisu stolarz_tour_done');
});
