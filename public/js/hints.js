import * as store from './store.js';
import { getLang } from './i18n.js';

const $ = (id) => document.getElementById(id);
const L = (pl, en) => (getLang() === 'en' ? en : pl);

const TOUR = [
  { sel: '#mode-group', title: ['Tryby pracy', 'Work modes'], text: ['Konstrukcja, Ustawianie, Prezentacja i Rzut — przełączaj zakładki u góry. Każdy tryb pokazuje inne narzędzia i panele.', 'Construction, Furniture, Presentation and Floor plan — switch the tabs at the top.'] },
  { sel: '#sec-elements', title: ['Dodawaj elementy', 'Add elements'], text: ['Płyty, drzwi, szuflady, ramy oraz łączniki (konfirmat, mimośród, zawiasy, zawieszenia).', 'Panels, doors, drawers, frames and fittings (confirmat, cam, hinges, suspensions).'] },
  { sel: '#btn-templates', title: ['Szablony mebli', 'Furniture templates'], text: ['Gotowe szafki, szafy, biurka, stoły, kuchnia… Wybierz szablon, a potem zmień jego parametry w panelu po prawej.', 'Ready cabinets, wardrobes, desks, tables, kitchen… Pick a template and tweak its parameters on the right.'] },
  { sel: '#tool-group', title: ['Narzędzia', 'Tools'], text: ['Przesuwaj, rozciągaj krawędzie (niebieskie uchwyty) i rysuj nowe płyty ołówkiem na powierzchni. Kierunek ruchu ograniczysz przyciskiem „Ruch po".', 'Move, resize edges (blue handles) and draw new panels with the pencil. Limit movement direction with the axis button.'] },
  { sel: '#view-btn', title: ['Widok i render', 'View & render'], text: ['Perspektywa, izometria, 4 widoki oraz tryby renderowania (foto, raytracing z odszumianiem).', 'Perspective, isometric, 4 views and render modes (photo, raytracing with denoise).'] },
  { sel: '#btn-file', title: ['Plik, BOM, DRC', 'File, BOM, DRC'], text: ['W menu Plik: lista elementów i wycena (BOM), oferta do druku, rozkrój płyt, instrukcja składania, kontrola DRC, przykładowe pomieszczenia i Parter.', 'File menu: BOM & pricing, printable offer, cut plan, assembly instructions, DRC check, sample rooms and the Parter house.'] },
  { sel: '.mode-btn[data-mode="plan"]', title: ['Rzut 2D', 'Floor plan'], text: ['Przejdź do Rzutu: rysuj ściany, dodawaj okna, drzwi, schody i nazwy pomieszczeń; zoom kółkiem, przesuwanie środkowym przyciskiem.', 'Open Floor plan: draw walls, add windows, doors, stairs and room names; wheel = zoom, middle button = pan.'] }
];

let tourIdx = 0;
let coachTarget = null;

function showStep(i) {
  tourIdx = Math.max(0, Math.min(TOUR.length - 1, i));
  const step = TOUR[tourIdx];
  const coach = $('coach'); if (!coach) return;
  const hole = $('coach-hole'), tip = $('coach-tip');
  const el = step.sel ? document.querySelector(step.sel) : null;
  let r = null;
  if (el) {
    r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) r = null;
    if (r && (r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth)) {
      try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {}
      r = el.getBoundingClientRect();
    }
  }
  const vw = window.innerWidth, vh = window.innerHeight;
  const pad = 6;
  if (r) {
    hole.style.left = Math.max(2, r.left - pad) + 'px';
    hole.style.top = Math.max(2, r.top - pad) + 'px';
    hole.style.width = Math.min(vw - 4, r.width + pad * 2) + 'px';
    hole.style.height = Math.min(vh - 4, r.height + pad * 2) + 'px';
    hole.style.borderColor = '#e0a33b';
  } else {
    hole.style.left = (vw / 2 - 140) + 'px';
    hole.style.top = (vh / 2 - 90) + 'px';
    hole.style.width = '280px';
    hole.style.height = '180px';
    hole.style.borderColor = 'transparent';
  }
  $('coach-step').textContent = (tourIdx + 1) + '/' + TOUR.length;
  $('coach-title').textContent = L(step.title[0], step.title[1]);
  $('coach-text').textContent = L(step.text[0], step.text[1]);
  $('coach-prev').style.visibility = tourIdx === 0 ? 'hidden' : 'visible';
  $('coach-next').textContent = tourIdx === TOUR.length - 1 ? L('Zakończ', 'Finish') : L('Dalej', 'Next');
  const tw = Math.min(330, vw - 20), th = 170;
  let tx, ty;
  if (r) {
    tx = Math.min(Math.max(10, r.left - 2), vw - tw - 10);
    ty = r.bottom + 14;
    if (ty + th > vh - 10) ty = Math.max(10, r.top - th - 14);
  } else {
    tx = (vw - tw) / 2;
    ty = (vh - th) / 2;
  }
  tip.style.left = tx + 'px';
  tip.style.top = ty + 'px';
  coach.classList.remove('hidden');
}

export function openTour() {
  showStep(0);
}
function closeTour() {
  $('coach').classList.add('hidden');
  try { localStorage.setItem('stolarz_tour_done', '1'); } catch (e) {}
}

// ---- Podpowiedzi "?" ----
let hintPop = null;
function showHintPop(btn, text) {
  if (!hintPop) {
    hintPop = document.createElement('div');
    hintPop.className = 'hint-pop hidden';
    document.body.appendChild(hintPop);
  }
  if (!hintPop.classList.contains('hidden') && hintPop.dataset.for === btn.dataset.hid) {
    hintPop.classList.add('hidden');
    btn.dataset.hid = '';
    return;
  }
  btn.dataset.hid = 'h' + Math.random().toString(36).slice(2, 8);
  hintPop.dataset.for = btn.dataset.hid;
  hintPop.textContent = text;
  hintPop.classList.remove('hidden');
  const r = btn.getBoundingClientRect();
  const pw = Math.min(300, window.innerWidth - 16);
  hintPop.style.maxWidth = pw + 'px';
  hintPop.style.left = Math.max(8, Math.min(r.left - 8, window.innerWidth - pw - 8)) + 'px';
  let ty = r.bottom + 8;
  const ph = hintPop.offsetHeight || 60;
  if (ty + ph > window.innerHeight - 8) ty = Math.max(8, r.top - ph - 8);
  hintPop.style.top = ty + 'px';
  hintPop.style.width = pw + 'px';
}

const HINTS = [
  ['#sec-elements', 'Dodawaj płyty, drzwi, szuflady i ramy. Po zaznaczeniu przeciągaj element lub chwyć niebieskie punkty, aby zmienić rozmiar.', 'Add panels, doors, drawers and frames. Drag a selected element or grab blue handles to resize.'],
  ['#sec-hardware', 'Konfirmaty i mimośrody łączą płyty (DRC sprawdza otwory). Zawiasy i zawieszenia dodajesz jako okucia.', 'Confirmats and cams join panels (DRC checks holes). Hinges and suspensions are added as fittings.'],
  ['#sec-materials', 'Zmień materiał płyty — kolor i cena pochodzą z listy materiałów (PRICES).', 'Change panel material — colour and price come from the material list.'],
  ['#sec-templates', 'Gotowe meble z parametrami: szafki, szafy, biurka, kuchnia, szafka przedpokoju.', 'Ready-made furniture with parameters: cabinets, wardrobes, desks, kitchen.'],
  ['#sec-decorations', 'Dekoracje i sprzęty AGD — modele 3D oraz sprzęty proceduralne (płyta, okap, lodówka).', 'Decorations and appliances — 3D models and procedural items (cooktop, hood, fridge).'],
  ['#sec-room', 'Wymiary pokoju, kolor ścian, pas płytek, listwy przypodłogowe, suwak skosu.', 'Room size, wall colour, tile band, baseboards, roof slope.'],
  ['#tool-group', 'Przesuń / Rozciągnij / Ołówek. „Ruch po" ogranicza przesuwanie i rozciąganie do wybranej osi.', 'Move / Resize / Pencil. “Move along” limits dragging to one axis.'],
  ['#view-btn', 'Zmień widok (perspektywa, izo, 4 widoki) oraz kierunek przyciągania do siatki.', 'Change view (perspective, iso, quad) and snapping grid.']
];

function initHintButtons() {
  HINTS.forEach(([sel, pl, en], i) => {
    const host = document.querySelector(sel + ' > summary') || document.querySelector(sel);
    if (!host || host.querySelector('.hint-q')) return;
    const b = document.createElement('span');
    b.className = 'hint-q';
    b.textContent = '?';
    b.title = L('Podpowiedź', 'Hint');
    b.dataset.hid = 'hint' + i;
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); showHintPop(b, L(pl, en)); });
    host.appendChild(b);
  });
  document.addEventListener('click', (e) => {
    if (hintPop && !hintPop.classList.contains('hidden') && !(e.target.closest && e.target.closest('.hint-q'))) hintPop.classList.add('hidden');
  });
}

// ---- Tryb nauki ----
let learn = {};
try { learn = JSON.parse(localStorage.getItem('stolarz_learn') || '{}') || {}; } catch (e) { learn = {}; }
const TASKS = [
  { id: 'add', pl: 'Dodaj element (płyta, drzwi lub szablon)', en: 'Add an element (panel, door or template)', check: () => !!(store.state && store.state.elements && store.state.elements.length) },
  { id: 'mode', pl: 'Przełącz tryb pracy (zakładka u góry)', en: 'Switch work mode (top tab)' },
  { id: 'tool', pl: 'Przesuń lub rozciągnij element na scenie', en: 'Move or resize an element in the scene' },
  { id: 'param', pl: 'Zmień parametr lub materiał w panelu właściwości', en: 'Change a property or material in the properties panel' },
  { id: 'plan', pl: 'Dodaj ścianę w Rzucie (albo wczytaj przykład Parter)', en: 'Draw a wall in Floor plan (or load Parter sample)', check: () => !!(store.planWalls && store.planWalls.length) },
  { id: 'bom', pl: 'Otwórz Listę elementów (BOM) i sprawdź wycenę', en: 'Open BOM and check pricing' },
  { id: 'drc', pl: 'Uruchom Kontrolę DRC', en: 'Run the DRC check' }
];
function saveLearn() { try { localStorage.setItem('stolarz_learn', JSON.stringify(learn)); } catch (e) {} }
function markLearn(id) {
  if (learn[id]) return;
  learn[id] = true;
  saveLearn();
  renderLearn();
}
function taskDone(t) { return !!learn[t.id] || !!(t.check && t.check()); }
function renderLearn() {
  const list = $('learn-list');
  if (!list) return;
  const title = $('learn-title');
  if (title) title.textContent = L('Tryb nauki', 'Learn mode');
  let done = 0;
  list.innerHTML = '';
  TASKS.forEach((t) => {
    const d = taskDone(t);
    if (d) done++;
    const row = document.createElement('div');
    row.className = 'learn-item' + (d ? ' done' : '');
    const box = document.createElement('span'); box.className = 'box'; box.textContent = '✓';
    const txt = document.createElement('span'); txt.textContent = L(t.pl, t.en);
    row.append(box, txt);
    list.appendChild(row);
  });
  const c = $('learn-count');
  if (c) c.textContent = done + '/' + TASKS.length + (done === TASKS.length ? ' 🎉' : '');
  const rb = $('learn-reset');
  if (rb) rb.textContent = L('Reset postępu', 'Reset progress');
}
function openLearn() {
  const p = $('learn-panel'); if (!p) return;
  p.classList.remove('hidden');
  renderLearn();
}

export function initHints() {
  initHintButtons();
  // tour buttons
  [['btn-tour', false], ['btn-intro-tour', true]].forEach(([id, fromIntro]) => {
    const b = $(id);
    if (!b) return;
    b.addEventListener('click', () => {
      if (fromIntro) {
        const ov = $('overlay-intro'); if (ov) ov.classList.add('hidden');
        try { localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {}
      } else {
        const h = $('overlay-help'); if (h) h.classList.add('hidden');
      }
      openTour();
    });
  });
  const nextB = $('coach-next'), prevB = $('coach-prev'), skipB = $('coach-skip');
  if (nextB) nextB.addEventListener('click', () => { if (tourIdx >= TOUR.length - 1) closeTour(); else showStep(tourIdx + 1); });
  if (prevB) prevB.addEventListener('click', () => showStep(tourIdx - 1));
  if (skipB) skipB.addEventListener('click', closeTour);
  window.addEventListener('resize', () => { if (!$('coach').classList.contains('hidden')) showStep(tourIdx); });
  window.addEventListener('keydown', (e) => {
    if ($('coach').classList.contains('hidden')) return;
    if (e.key === 'Escape') closeTour();
    else if (e.key === 'ArrowRight') { if (tourIdx >= TOUR.length - 1) closeTour(); else showStep(tourIdx + 1); }
    else if (e.key === 'ArrowLeft') showStep(tourIdx - 1);
  });
  // learn buttons
  ['btn-learn', 'btn-learn-menu'].forEach((id) => { const b = $(id); if (b) b.addEventListener('click', () => { const h = $('overlay-help'); if (h) h.classList.add('hidden'); const f = $('file-menu'); if (f) f.classList.add('hidden'); openLearn(); }); });
  const lc = $('learn-close'); if (lc) lc.addEventListener('click', () => $('learn-panel').classList.add('hidden'));
  const lr = $('learn-reset'); if (lr) lr.addEventListener('click', () => { learn = {}; saveLearn(); renderLearn(); });
  // event tracking
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('.mode-btn')) markLearn('mode');
    if (e.target && e.target.closest && e.target.closest('#btn-bom')) markLearn('bom');
    if (e.target && e.target.closest && e.target.closest('#btn-drc')) markLearn('drc');
  });
  let canvasDown = false;
  document.addEventListener('pointerdown', (e) => {
    if (e.target && e.target.closest && e.target.closest('#viewport-wrap, #quad-wrap')) canvasDown = true;
  });
  document.addEventListener('pointerup', () => {
    if (canvasDown) { canvasDown = false; if (store.selectedId) markLearn('tool'); }
  });
  document.addEventListener('change', (e) => {
    if (e.target && e.target.closest && e.target.closest('#right, #props, #props-panel')) markLearn('param');
  });
  setInterval(() => { if ($('learn-panel') && !$('learn-panel').classList.contains('hidden')) renderLearn(); }, 1200);
  renderLearn();
}
// ---- Animowane mini-instrukcje (SVG + CSS) ----
// Link do filmu na YouTube (opcjonalnie): wpisz pełny URL, np. 'https://www.youtube.com/watch?v=...'
const YOUTUBE_URL = '';
export function animationsHTML() {
  const videoBtn = YOUTUBE_URL
    ? '<div class="help-video-row"><a class="help-video" href="' + YOUTUBE_URL + '" target="_blank" rel="noopener">▶ ' + L('Film instruktażowy na YouTube', 'Tutorial video on YouTube') + '</a></div>'
    : '';
  return videoBtn + '<h3 style="margin-top:4px">' + L('Mini-instrukcja: animacje', 'Quick guide: animations') + '</h3>' +
    '<div class="anim-grid">' +
    '<div class="anim-card"><svg viewBox="0 0 200 110"><rect x="20" y="24" width="60" height="46" rx="4" fill="#c9a06a" stroke="#8a6a48" class="slide"/><path d="M18 88 H182" stroke="#565b66" stroke-dasharray="4 4"/></svg><b>' + L('Przesuwanie', 'Move') + '</b><span>' + L('Chwyć element i przeciągnij (LPM).', 'Grab and drag with LMB.') + '</span></div>' +
    '<div class="anim-card"><svg viewBox="0 0 200 110"><rect x="20" y="30" width="60" height="46" rx="4" fill="#c9a06a" stroke="#8a6a48" class="resize"/><circle cx="80" cy="30" r="6" fill="#3b82f6" class="handle"/></svg><b>' + L('Rozciąganie', 'Resize') + '</b><span>' + L('Niebieski róg zmienia wymiar krawędzi.', 'Blue corner changes the edge size.') + '</span></div>' +
    '<div class="anim-card"><svg viewBox="0 0 200 110"><rect x="30" y="20" width="140" height="70" rx="4" fill="#8a6a48"/><rect x="55" y="38" width="90" height="34" fill="none" stroke="#f0c36a" stroke-width="2.5" class="draw"/></svg><b>' + L('Ołówek', 'Pencil') + '</b><span>' + L('Narysuj prostokąt na powierzchni → nowa płyta.', 'Draw a rectangle on a face → new panel.') + '</span></div>' +
    '<div class="anim-card"><svg viewBox="0 0 200 110"><path d="M15 20 H185 M15 55 H185 M15 90 H185 M50 10 V100 M100 10 V100 M150 10 V100" stroke="#30333c" stroke-width="1"/><path d="M28 70 H172" stroke="#e0a33b" stroke-width="4" stroke-linecap="round" class="draw"/></svg><b>' + L('Ściana w rzucie', 'Wall in plan') + '</b><span>' + L('W Rzucie: Ściana → kliknij początek i koniec.', 'In Floor plan: Wall → click start and end.') + '</span></div>' +
    '<div class="anim-card"><svg viewBox="0 0 200 110"><rect x="18" y="30" width="60" height="46" rx="4" fill="#c9a06a" stroke="#8a6a48" class="joinL"/><rect x="122" y="30" width="60" height="46" rx="4" fill="#c9a06a" stroke="#8a6a48" class="joinR"/><circle cx="100" cy="53" r="7" fill="#e0a33b" class="pop"/></svg><b>' + L('Łączenie płyt', 'Join panels') + '</b><span>' + L('Konfirmat / mimośród — DRC sprawdzi otwory.', 'Confirmat / cam — DRC checks holes.') + '</span></div>' +
    '<div class="anim-card"><svg viewBox="0 0 200 110"><circle cx="100" cy="55" r="26" fill="none" stroke="#565b66" stroke-width="2"/><path d="M100 55 L100 30" stroke="#e0a33b" stroke-width="3" stroke-linecap="round" class="rotate"/><circle cx="100" cy="55" r="4" fill="#e0a33b"/></svg><b>' + L('Obrót kamery', 'Orbit') + '</b><span>' + L('PPM + przeciąganie obraca widok.', 'RMB + drag orbits the view.') + '</span></div>' +
    '</div>';
}

