// S249: tryb telewizora (Samsung Tizen / pilot D-pad).
// Czyste funkcje detekcji + nawigacja przestrzenna + ekran startowy TV.
// UI: duze kafle (Przyklady / Nowy projekt / Wczytaj), galeria z duzym podgladem,
// podglad 3D z opisem (strzalki lewo/prawo zmieniaja pokoj, OK wchodzi w Prezentacje),
// w Prezentacji: lewo/prawo = obrot kamery, gora/dol = zoom, Powrot = menu TV.
import { escHtml as escapeHtml } from './util.js';
import { exampleRenderPhoto } from './example-renders.js'; // S346: rendery offline jako duzy podglad

export const TV_EXAMPLES = Object.freeze([
  { slug: 'kuchnia', name: 'Kuchnia', image: 'icons/rooms/kuchnia.png', render: exampleRenderPhoto('kuchnia'), meta: '4,0 × 3,5 m · kuchnia z okapem i stołem', desc: 'Przestronna kuchnia z ciągiem szafek, okapem i stołem. Dobry początek, żeby zobaczyć wszystkie elementy w 3D.' },
  { slug: 'kuchnia-z-wyspa', name: 'Kuchnia z wyspą', image: 'icons/rooms/kuchnia-z-wyspa.png', render: exampleRenderPhoto('kuchnia-z-wyspa'), meta: '5,4 × 4,4 m · wyspa z hokerami', desc: 'Kuchnia z wyspą, hokerami i strefą gotowania. Sprawdź układy blatów, proporcje i światło w Prezentacji.' },
  { slug: 'salon', name: 'Salon', image: 'icons/rooms/salon.png', meta: '5,0 × 4,0 m · sofa, stolik, strefa RTV', desc: 'Salon z sofą, stolikiem kawowym i strefą RTV. Pokaż klientowi gotową aranżację na dużym ekranie.' },
  { slug: 'sypialnia', name: 'Sypialnia', image: 'icons/rooms/sypialnia.png', meta: '3,5 × 4,0 m · łóżko i szafy', desc: 'Sypialnia z dużym łóżkiem, szafami i lampkami nocnymi. Ciepłe, spokojne wnętrze do prezentacji.' },
  { slug: 'lazienka', name: 'Łazienka', image: 'icons/rooms/lazienka.png', meta: '2,5 × 3,0 m · umywalka, lustro, prysznic', desc: 'Łazienka z umywalką, lustrem i prysznicem. Płytki, podłoga i zabudowa w jednym stylu.' },
  { slug: 'biuro', name: 'Biuro', image: 'icons/rooms/biuro.png', render: exampleRenderPhoto('biuro'), meta: '3,0 × 3,0 m · biurko i regał', desc: 'Gabinet z biurkiem, regałem i miejscem do pracy. Zobacz, jak rozplanować małe pomieszczenie.' },
  { slug: 'mieszkanie-blok', name: 'Mieszkanie w bloku', image: 'icons/rooms/mieszkanie.png', meta: '2 pokoje · ok. 45 m²', desc: 'Małe mieszkanie z dwoma pokojami, kuchnią i przedpokojem. Cały układ mieszkańca w jednej scenie.' },
  { slug: 'pokoj-nastolatka', name: 'Pokój nastolatka', image: 'icons/rooms/nastolatek.png', meta: '3,6 × 3,2 m · łóżko, biurko, regał', desc: 'Pokój nastolatka z łóżkiem, biurkiem i regałem. Wnętrze, które łatwo pokazać na telewizorze.' }
]);

export function detectTvMode(input) {
  const opts = input || {};
  const search = String(opts.search == null ? '' : opts.search);
  let q = null;
  try { q = new URLSearchParams(search); } catch (e) { q = null; }
  if (q) {
    const tv = q.get('tv');
    const telewizor = q.get('telewizor');
    if (tv === '1' || tv === 'true' || telewizor === '1' || telewizor === 'true') return true;
    if (tv === '0' || telewizor === '0') return false;
    // S347: ?tvdiag=1 wlacza tryb TV + nakladke diagnostyczna (test pilota/zdarzen) takze na desktopie.
    const tvdiag = q.get('tvdiag');
    if (tvdiag === '1' || tvdiag === 'true') return true;
  }
  const ua = String(opts.userAgent || '');
  const hoverNone = opts.hoverNone !== false;
  const strongTv = /(SmartTV|SMART-TV|Tizen|SmartHub)/i.test(ua);
  const samsung = /SamsungBrowser/i.test(ua);
  const mobile = /(Mobile|Android|iPhone|iPad|iPod)/i.test(ua);
  if (strongTv) return true; // Tizen/SmartTV zawsze bez myszy (hover:none bywa zawodne na starych TV)
  if (!hoverNone) return false;
  if (samsung && !mobile) return true;
  return false;
}

// S528: tryb TV — domyslnie BEZ 3D/WebGL na starcie (Samsung TV zawieszal sie / wyczerpywal pamiec).
// 3D tylko po swiadomym ?tv3d=1 (przycisk "Wlacz 3D"). Jawne ?tv=1 / ?telewizor=1 / ?tvdiag=1 = podglad/debug (pelny 3D).
export function tv3dEnabled(search) {
  return /[?&]tv3d=(1|true)\b/.test(String(search == null ? '' : search));
}
export function tvLiteRequired(search, opts) {
  const o = opts || {};
  const s = String(search == null ? '' : search);
  if (!detectTvMode({ search: s, userAgent: o.userAgent, hoverNone: o.hoverNone })) return false;
  if (tv3dEnabled(s)) return false;
  // jawne ?tv=1 / ?tvdiag=1 na desktopie = podglad/diagnostyka z 3D; na prawdziwym TV (UA SmartTV/Tizen) nadal lekki
  const realTv = /(SmartTV|SMART-TV|Tizen|SmartHub)/i.test(String(o.userAgent || ''));
  if (!realTv && /[?&](tv|telewizor|tvdiag)=(1|true)\b/.test(s)) return false;
  return true;
}
export function tvEnable3dUrl(href, slug) {
  const sl = String(slug == null ? '' : slug).trim().toLowerCase();
  try {
    const u = new URL(String(href));
    u.searchParams.set('tv3d', '1');
    if (sl) u.searchParams.set('demo', sl); // S534: wybrany pokój jedzie w URL (np. demo=biuro)
    return u.toString();
  } catch (e) {
    const s = String(href || '');
    return s + (s.indexOf('?') >= 0 ? '&' : '?') + 'tv3d=1' + (sl ? '&demo=' + encodeURIComponent(sl) : '');
  }
}
// S528: watchdog rozmiaru sceny na TV — nie ladujemy scen zbyt ciezkich (liczba elementow).
export const TV_MAX_ELEMENTS = 150;
export function tvSceneAllowed(count, limit) {
  const n = Number(count);
  const lim = limit == null ? TV_MAX_ELEMENTS : Number(limit);
  if (!isFinite(n) || !isFinite(lim)) return false;
  return n >= 0 && n <= lim;
}

const TIZEN_BACK_CODES = [10009, 461, 27];
const TIZEN_ENTER_CODES = [13, 294, 66, 23]; // Enter / Tizen OK / Android ENTER / DPAD_CENTER
const DIR_BY_KEY = {
  ArrowLeft: 'left', Left: 'left', ArrowRight: 'right', Right: 'right',
  ArrowUp: 'up', Up: 'up', ArrowDown: 'down', Down: 'down'
};
const DIR_BY_CODE = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };

// S301: klawisze multimedialne pilota Samsung Tizen (Play/Stop/Pause/PlayPause).
// keyCode: Play 415, Pause 19, Stop 413, PlayPause 10252 (+ standardowe VK_MEDIA_*).
export const MEDIA_PLAY_CODES = Object.freeze([415, 179]);
export const MEDIA_PAUSE_CODES = Object.freeze([19]);
export const MEDIA_STOP_CODES = Object.freeze([413, 178]);
export const MEDIA_PLAYPAUSE_CODES = Object.freeze([10252]);

export function mediaKeyAction(e) {
  if (!e) return null;
  const code = Number(e.keyCode || e.which || 0);
  const key = String(e.key || '');
  const name = String(e.code || '');
  if (MEDIA_PLAYPAUSE_CODES.indexOf(code) >= 0 || key === 'MediaPlayPause' || key === 'PlayPause' || name === 'MediaPlayPause') return 'playpause';
  if (MEDIA_PLAY_CODES.indexOf(code) >= 0 || key === 'MediaPlay' || key === 'Play' || name === 'MediaPlay') return 'play';
  if (MEDIA_STOP_CODES.indexOf(code) >= 0 || key === 'MediaStop' || key === 'Stop' || name === 'MediaStop') return 'stop';
  if (MEDIA_PAUSE_CODES.indexOf(code) >= 0 || key === 'MediaPause' || key === 'Pause' || name === 'MediaPause') return 'pause';
  return null;
}

// S301: wskaznik myszy Samsunga (tryb "mouse") po zlapaniu modelu przesuwa kursor strzalkami pilota
// zamiast wysylac keydown. Zamieniamy ruch kursora na akcje nawigacji (z progiem i cooldownem = repeat).
export const TV_POINTER_THRESHOLD = 24;
export function pointerNavAction(dx, dy, threshold) {
  const ax = Math.abs(Number(dx) || 0), ay = Math.abs(Number(dy) || 0);
  const th = threshold == null ? TV_POINTER_THRESHOLD : Number(threshold);
  if (Math.max(ax, ay) < th) return null;
  if (ax >= ay) return { action: (Number(dx) || 0) > 0 ? 'right' : 'left', dx: ax, dy: ay };
  return { action: (Number(dy) || 0) > 0 ? 'down' : 'up', dx: ax, dy: ay };
}

// S347: po "przejeciu myszki" w Prezentacji zdarzenia ruchu nie musza trafiac w #canvas
// (pointer capture, pointer lock, nakladki HUD) — blokujemy tylko elementy interaktywne.
const POINTER_NAV_BLOCK_TAGS = { button: 1, a: 1, input: 1, select: 1, textarea: 1, label: 1, option: 1 };
const POINTER_NAV_BLOCK_SEL = 'button, a, input, select, textarea, label, [role="button"], [role="menuitem"], dialog, .tv-act, .tv-btn, .tv-tile, .tv-thumb, #tv-dock';
export function isPointerNavBlockedTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName || '').toLowerCase();
  if (POINTER_NAV_BLOCK_TAGS[tag]) return true;
  if (typeof target.closest === 'function') {
    try {
      if (target.closest(POINTER_NAV_BLOCK_SEL)) return true;
      if (target.closest('.overlay:not(.hidden), [role="dialog"], dialog[open]')) return true;
    } catch (e) {}
  }
  return false;
}
export function isPointerNavTarget(target, doc) {
  if (!target) return true;
  if (doc && (target === doc || target === doc.body || target === doc.documentElement)) return true;
  const tag = String(target.tagName || '').toLowerCase();
  if (tag === 'body' || tag === 'html' || tag === 'canvas') return true;
  if (isPointerNavBlockedTarget(target)) return false;
  return true; // zwykle div/span nakladek z pointer-events:none — strzalki nadal nawiguja
}

// S347: przy pointer lock / captured pointer clientX stoi w miejscu, a ruch jest w movementX/Y.
export function pointerNavDelta(e, prev) {
  const out = { dx: 0, dy: 0, usedMovement: false, first: false };
  if (!e) return out;
  const mx = Number(e.movementX), my = Number(e.movementY);
  if (isFinite(mx) && isFinite(my) && (mx !== 0 || my !== 0)) { out.dx = mx; out.dy = my; out.usedMovement = true; return out; }
  const cx = Number(e.clientX), cy = Number(e.clientY);
  if (!isFinite(cx) || !isFinite(cy)) { out.first = true; return out; }
  if (!prev || prev.x == null || prev.y == null || !isFinite(Number(prev.x)) || !isFinite(Number(prev.y))) { out.first = true; return out; }
  out.dx = cx - Number(prev.x); out.dy = cy - Number(prev.y);
  return out;
}

export function isBackKey(e) {
  if (!e) return false;
  const code = Number(e.keyCode || e.which || 0);
  const key = String(e.key || '');
  const name = String(e.code || '');
  return TIZEN_BACK_CODES.indexOf(code) >= 0 || key === 'Escape' || key === 'BrowserBack' || key === 'Back' || key === 'GoBack' || name === 'BrowserBack' || name === 'Escape';
}

export function isEnterKey(e) {
  if (!e) return false;
  const code = Number(e.keyCode || e.which || 0);
  const key = String(e.key || '');
  return TIZEN_ENTER_CODES.indexOf(code) >= 0 || key === 'Enter' || key === 'Accept' || key === 'Select' || key === 'OK' || key === 'Execute' || key === 'Go' || key === 'Return' || key === 'XF86Select' || e.code === 'NumpadEnter' || e.code === 'Select' || e.code === 'Accept';
}

export function keyAction(e) {
  if (!e) return null;
  if (isBackKey(e)) return 'back';
  if (isEnterKey(e)) return 'enter';
  const byKey = DIR_BY_KEY[String(e.key || '')];
  if (byKey) return byKey;
  const byCodeName = DIR_BY_KEY[String(e.code || '')];
  if (byCodeName) return byCodeName;
  const byCode = DIR_BY_CODE[Number(e.keyCode || e.which || 0)];
  return byCode || null;
}

export function isFieldTarget(el) {
  if (!el) return false;
  const tag = String(el.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  return !!(el.isContentEditable || (el.closest && el.closest('[contenteditable="true"]')));
}

export function isVisible(el) {
  if (!el || typeof el.getBoundingClientRect !== 'function') return false;
  if (typeof el.closest === 'function' && el.closest('.hidden, [hidden], [aria-hidden="true"]')) return false;
  const view = el.ownerDocument && el.ownerDocument.defaultView;
  let cs = null;
  try { cs = view && view.getComputedStyle ? view.getComputedStyle(el) : null; } catch (e) {}
  if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0)) return false;
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1;
}

// Wybiera geometrycznie najblizszy element w danym kierunku.
// candidates: [{ el, rect }] lub prostokaty; zwraca ten sam obiekt kandydata.
export function pickSpatialCandidate(current, candidates, dir) {
  if (!current || !candidates || !candidates.length) return null;
  const cur = current.rect || current;
  const cx = (cur.left + cur.right) / 2;
  const cy = (cur.top + cur.bottom) / 2;
  const curW = Math.max(0, cur.right - cur.left);
  const curH = Math.max(0, cur.bottom - cur.top);
  let best = null, bestScore = Infinity;
  for (const cand of candidates) {
    const r = cand && cand.rect ? cand.rect : cand;
    if (!r || r === cur) continue;
    if (r.width === 0 && r.height === 0) continue;
    const x = (r.left + r.right) / 2;
    const y = (r.top + r.bottom) / 2;
    const rw = Math.max(0, r.right - r.left);
    const rh = Math.max(0, r.bottom - r.top);
    let primary, perp, overlap, span;
    if (dir === 'left') {
      primary = cx - x; perp = Math.abs(y - cy);
      overlap = Math.min(cur.bottom, r.bottom) - Math.max(cur.top, r.top);
      span = Math.min(curH, rh);
    } else if (dir === 'right') {
      primary = x - cx; perp = Math.abs(y - cy);
      overlap = Math.min(cur.bottom, r.bottom) - Math.max(cur.top, r.top);
      span = Math.min(curH, rh);
    } else if (dir === 'up') {
      primary = cy - y; perp = Math.abs(x - cx);
      overlap = Math.min(cur.right, r.right) - Math.max(cur.left, r.left);
      span = Math.min(curW, rw);
    } else if (dir === 'down') {
      primary = y - cy; perp = Math.abs(x - cx);
      overlap = Math.min(cur.right, r.right) - Math.max(cur.left, r.left);
      span = Math.min(curW, rw);
    } else {
      continue;
    }
    if (primary <= 2) continue;
    const bonus = Math.max(0, Math.min(overlap, span)) * 2.2;
    const score = primary + perp * 2.6 - bonus;
    if (score < bestScore) { bestScore = score; best = cand; }
  }
  return best;
}

const FOCUSABLE_SEL = 'button, a[href], [role="button"], [role="menuitem"], summary, [tabindex]:not([tabindex="-1"])';
const MENU_SELECTORS = ['#file-menu', '#tool-menu', '#axis-menu', '#assist-menu', '#view-select-menu', '#render-menu', '#plan-file-menu', '#plan-opts-menu', '#mobile-more'];
const MENU_TRIGGERS = {
  'file-menu': 'btn-file', 'tool-menu': 'tool-btn', 'axis-menu': 'axis-lock', 'assist-menu': 'assist-btn',
  'view-select-menu': 'view-btn', 'render-menu': 'render-btn', 'plan-file-menu': 'plan-file-btn',
  'plan-opts-menu': 'plan-opts-btn', 'mobile-more': 'btn-more'
};

function buildTvDom(doc, examples) {
  const thumbs = examples.map((ex, i) =>
    '<button type="button" class="tv-thumb" data-tv-thumb="' + i + '" aria-label="' + escapeHtml(ex.name) + '">' +
    '<img src="' + escapeHtml(ex.image) + '" alt="" loading="eager"><b>' + escapeHtml(ex.name) + '</b></button>'
  ).join('');
  const wrap = doc.createElement('div');
  wrap.id = 'tv-root';
  wrap.innerHTML = [
    '<section id="tv-home" class="tv-screen tv-home hidden" aria-label="Menu główne telewizora">',
    '  <div class="tv-home-head">',
    '    <div>',
    '      <div class="tv-home-kicker">🪚 STOLARZ · TRYB TELEWIZORA</div>',
    '      <h1 class="tv-home-title">Co obejrzymy?</h1>',
    '      <p class="tv-home-sub">Gotowe wnętrza w 3D — wybierz kafelek pilotem.</p>',
    '    </div>',
    '    <div class="tv-home-badge">📺 1920 × 1080</div>',
    '  </div>',
    '  <div class="tv-home-tiles">',
    '    <button type="button" class="tv-tile tv-tile-examples" data-tv-action="examples">',
    '      <span class="tv-tile-ico" aria-hidden="true">🏠</span>',
    '      <span class="tv-tile-kicker">GALERIA 3D</span>',
    '      <b>Przykłady</b>',
    '      <span class="tv-tile-desc">Kuchnie, salony i pokoje gotowe do obejrzenia. Strzałki zmieniają pokój, OK otwiera Prezentację.</span>',
    '    </button>',
    '    <button type="button" class="tv-tile" data-tv-action="new">',
    '      <span class="tv-tile-ico" aria-hidden="true">📐</span>',
    '      <span class="tv-tile-kicker">OD ZERA</span>',
    '      <b>Nowy projekt</b>',
    '      <span class="tv-tile-desc">Pusty pokój i edycja</span>',
    '    </button>',
    '    <button type="button" class="tv-tile" data-tv-action="load">',
    '      <span class="tv-tile-ico" aria-hidden="true">📂</span>',
    '      <span class="tv-tile-kicker">TWOJE PRACE</span>',
    '      <b>Wczytaj</b>',
    '      <span class="tv-tile-desc">Zapisane projekty</span>',
    '    </button>',
    '  </div>',
    '  <div class="tv-home-foot">',
    '    <button type="button" class="tv-home-diag" data-tv-action="diag">Diagnostyka pilota</button>',
    '    <span><kbd>◀</kbd><kbd>▶</kbd><kbd>▲</kbd><kbd>▼</kbd> wybór</span>',
    '    <span><kbd>OK</kbd> otwórz</span>',
    '    <span><kbd>Powrót</kbd> wstecz</span>',
    '    <span class="tv-home-fast">⚡ Tryb szybki (bez świateł) włączony</span>',
    '  </div>',
    '</section>',
    '<section id="tv-gallery" class="tv-screen tv-gallery hidden" aria-label="Przykłady">',
    '  <div class="tv-gallery-kicker">PRZYKŁADY</div>',
    '  <div class="tv-gallery-head"><h2>Wybierz wnętrze</h2><span id="tv-gallery-count" class="tv-gallery-count"></span></div>',
    '  <div class="tv-gallery-main">',
    '    <div class="tv-gallery-preview"><img id="tv-gallery-img" src="" alt=""><span id="tv-gallery-badge" class="tv-render-badge hidden">Render 3D</span></div>',
    '    <aside class="tv-gallery-info">',
    '      <h3 id="tv-gallery-title"></h3>',
    '      <div id="tv-gallery-meta" class="tv-gallery-meta"></div>',
    '      <p id="tv-gallery-desc"></p>',
    '      <button type="button" id="tv-gallery-open" class="tv-btn tv-btn-primary">▶ Otwórz podgląd 3D <kbd>OK</kbd></button>',
    '    </aside>',
    '  </div>',
    '  <div id="tv-gallery-strip" class="tv-gallery-strip">' + thumbs + '</div>',
    '  <div class="tv-gallery-foot"><span><kbd>◀</kbd><kbd>▶</kbd> zmień pokój</span><span><kbd>OK</kbd> podgląd 3D</span><span><kbd>Powrót</kbd> menu</span></div>',
    '</section>',
    '<section id="tv-preview" class="tv-preview hidden" aria-label="Podgląd przykładu w 3D">',
    '  <div class="tv-preview-card">',
    '    <span class="tv-preview-badge">PODGLĄD 3D</span>',
    '    <h2 id="tv-preview-title"></h2>',
    '    <p id="tv-preview-desc"></p>',
    '    <div id="tv-preview-meta" class="tv-preview-meta"></div>',
    '    <div class="tv-preview-actions">',
    '      <button type="button" id="tv-preview-enter" class="tv-btn tv-btn-primary">▶ Prezentacja <kbd>OK</kbd></button>',
    '      <button type="button" id="tv-preview-back" class="tv-btn">← Przykłady <kbd>Powrót</kbd></button>',
    '    </div>',
    '  </div>',
    '</section>',
    '<section id="tv-hud" class="tv-hud hidden" aria-live="polite">',
    '  <div class="tv-hud-top"><span class="tv-hud-badge">PREZENTACJA</span><span id="tv-hud-title" class="tv-hud-title"></span></div>',
    '</section>',
    '<div id="tv-dock" class="tv-dock hidden" aria-label="Akcje TV">',
    '  <div id="tv-dock-hints" class="tv-dock-hints"></div>',
    '  <div class="tv-dock-buttons">',
    '    <button type="button" class="tv-act" id="tv-act-daynight" data-tv-act="daynight">☀ Dzień</button>',
    '    <button type="button" class="tv-act hidden" id="tv-act-walk" data-tv-act="walk" aria-pressed="false">🚶 Chodź</button>',
    '    <button type="button" class="tv-act" id="tv-act-shot" data-tv-act="shot">🎥 Ujęcia: Całość</button>',
    '    <button type="button" class="tv-act" id="tv-act-rotate" data-tv-act="rotate">↻ Obróć</button>',
    '    <button type="button" class="tv-act" id="tv-act-fullscreen" data-tv-act="fullscreen">⛶ Pełny ekran</button>',
    '    <button type="button" class="tv-act" id="tv-act-menu" data-tv-act="menu">☰ Menu</button>',
    '  </div>',
    '</div>'
  ].join('');
  doc.body.appendChild(wrap);
  return wrap;
}

// S528: lekki ekran startowy TV (bez 3D/WebGL): lista projektow/szablonow 2D + przycisk wlaczenia 3D.
export function buildTvLiteDom(doc, examples, opts) {
  const o = opts || {};
  const items = (examples || []).slice(0, 8).map((ex, i) =>
    '<li style="border-bottom:1px solid #2a2f3a;">' +
    '<button type="button" class="tv-lite-btn tv-lite-room" data-tv-lite="room" data-slug="' + escapeHtml(ex.slug || '') + '" data-idx="' + i + '" style="display:block;width:100%;text-align:left;padding:10px 8px;border:0;border-radius:10px;background:transparent;color:#cfd6e4;font-size:18px;cursor:pointer;">' +
    '<b style="color:#fff;">' + escapeHtml(ex.name) + '</b> <span style="color:#8f9bb0;font-size:15px;">' + escapeHtml(ex.meta || '') + '</span></button></li>'
  ).join('');
  const wrap = doc.createElement('div');
  wrap.id = 'tv-lite';
  wrap.setAttribute('aria-label', 'Stolarz TV — tryb lekki');
  wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:radial-gradient(circle at 30% 20%,#1d2430,#0a0c10 70%);color:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:flex;align-items:center;justify-content:center;padding:4vh 4vw;box-sizing:border-box;';
  wrap.innerHTML =
    '<div style="width:min(1400px,94vw);">' +
    '<div style="font-size:16px;letter-spacing:2px;color:#ffd54a;">STOLARZ · TRYB TELEWIZORA</div>' +
    '<h1 style="margin:8px 0 4px;font-size:44px;">Stolarz TV</h1>' +
    '<p style="margin:0 0 26px;font-size:20px;color:#b9c2d0;">Tryb lekki (bez 3D) — bezpieczny dla pamięci telewizora. 3D włączysz świadomie poniżej.</p>' +
    '<div style="display:flex;gap:26px;flex-wrap:wrap;align-items:flex-start;">' +
    '<div style="flex:1 1 420px;min-width:320px;">' +
    '<button type="button" class="tv-lite-btn" data-tv-lite="enable3d" style="display:block;width:100%;padding:26px 24px;border-radius:16px;border:3px solid #ffd54a;background:#2a2410;color:#fff;font-size:26px;font-weight:700;cursor:pointer;text-align:left;">▶ Włącz 3D (eksperymentalne, może być wolne)</button>' +
    '<div style="margin-top:14px;font-size:16px;color:#9aa6b8;">3D na TV działa w trybie ultra-light: bez PBR, bez HDRI, DPR 1, bez wygładzania. Sceny powyżej ' + TV_MAX_ELEMENTS + ' elementów są blokowane.</div>' +
    '<button type="button" class="tv-lite-btn" data-tv-lite="dismiss" style="margin-top:18px;padding:14px 20px;border-radius:12px;border:2px solid #3a4252;background:#151a22;color:#cfd6e4;font-size:18px;cursor:pointer;">Zostań w trybie lekkim (2D)</button>' +
    '</div>' +
    '<div style="flex:1 1 420px;min-width:320px;background:#11151c;border:1px solid #2a2f3a;border-radius:16px;padding:18px 22px;">' +
    '<div style="font-size:15px;letter-spacing:1.5px;color:#8f9bb0;margin-bottom:6px;">PROJEKTY I SZABLONY (2D)</div>' +
    '<ul style="list-style:none;margin:0;padding:0;">' + (items || '<li style="color:#8f9bb0;font-size:18px;">Brak zapisanych projektów.</li>') + '</ul>' +
    (o.draftName ? '<div style="margin-top:12px;font-size:16px;color:#b9c2d0;">Szkic roboczy: <b>' + escapeHtml(o.draftName) + '</b></div>' : '') +
    '</div></div></div>';
  return wrap;
}
export function initTvLite(opts) {
  const o = opts || {};
  const doc = o.document || (typeof document !== 'undefined' ? document : null);
  const win = o.window || (typeof window !== 'undefined' ? window : null);
  if (!doc || !doc.body) return null;
  const old = doc.getElementById('tv-lite');
  if (old && old.parentNode) old.parentNode.removeChild(old);
  const examples = Array.isArray(o.examples) && o.examples.length ? o.examples : TV_EXAMPLES;
  const root = buildTvLiteDom(doc, examples, o);
  doc.body.appendChild(root);
  doc.body.classList.add('tv-mode', 'tv-lite-mode');
  const buttons = Array.prototype.slice.call(root.querySelectorAll('.tv-lite-btn'));
  let destroyed = false;
  let focusIdx = 0;
  const focus = (i) => {
    if (!buttons.length) return;
    focusIdx = ((i % buttons.length) + buttons.length) % buttons.length;
    for (let k = 0; k < buttons.length; k++) buttons[k].style.outline = k === focusIdx ? '4px solid #ffd54a' : 'none';
    try { buttons[focusIdx].focus({ preventScroll: true }); } catch (e) {}
  };
  let selectedSlug = '';
  const enable3d = (slug) => {
    if (destroyed) return;
    const sl = String(slug || selectedSlug || '').trim();
    try {
      if (typeof o.onEnable3D === 'function') o.onEnable3D(sl);
    } catch (err) { console.warn('[tv-lite] enable3d:', err); }
  };
  const onClick = (e) => {
    const b = e.target && e.target.closest ? e.target.closest('.tv-lite-btn') : null;
    if (!b) return;
    const act = b.getAttribute('data-tv-lite');
    if (act === 'room') {
      // S534: wybor pokoju z listy 2D → 3D z tym pokojem (data-slug z TV_EXAMPLES, nie indeks)
      selectedSlug = String(b.getAttribute('data-slug') || '').trim();
      enable3d(selectedSlug);
      return;
    }
    if (act === 'enable3d') enable3d('');
    else if (act === 'dismiss') { /* zostaje na ekranie lekkim */ focus(0); }
  };
  const onKey = (e) => {
    if (destroyed) return;
    const act = keyAction(e);
    if (!act) return;
    const media = mediaKeyAction(e);
    if (media === 'play' || media === 'playpause') { if (e.preventDefault) e.preventDefault(); enable3d(); return; }
    if (act === 'enter') { if (e.preventDefault) e.preventDefault(); if (buttons[focusIdx] && typeof buttons[focusIdx].click === 'function') buttons[focusIdx].click(); return; }
    if (act === 'left' || act === 'up') { if (e.preventDefault) e.preventDefault(); focus(focusIdx - 1); return; }
    if (act === 'right' || act === 'down') { if (e.preventDefault) e.preventDefault(); focus(focusIdx + 1); return; }
  };
  root.addEventListener('click', onClick);
  doc.addEventListener('keydown', onKey, true);
  if (win && typeof win.addEventListener === 'function') win.addEventListener('keydown', onKey, true);
  setTimeout(() => { try { focus(0); } catch (e) {} }, 0);
  const controller = {
    isLite: true,
    getScreen: () => 'lite',
    enable3d,
    destroy: () => {
      destroyed = true;
      root.removeEventListener('click', onClick);
      doc.removeEventListener('keydown', onKey, true);
      if (win && typeof win.removeEventListener === 'function') win.removeEventListener('keydown', onKey, true);
      if (root.parentNode) root.parentNode.removeChild(root);
      doc.body.classList.remove('tv-lite-mode');
    }
  };
  if (win) win.__tvLite = controller;
  if (typeof o.onReady === 'function') { try { o.onReady(controller); } catch (e) {} }
  return controller;
}

export function initTvMode(opts) {
  const o = opts || {};
  const doc = o.document || (typeof document !== 'undefined' ? document : null);
  const win = o.window || (typeof window !== 'undefined' ? window : null);
  if (!doc || !doc.body) return null;
  const examples = Array.isArray(o.examples) && o.examples.length ? o.examples : TV_EXAMPLES;
  const old = doc.getElementById('tv-root');
  if (old && old.parentNode) old.parentNode.removeChild(old);

  const root = buildTvDom(doc, examples);
  const $id = (id) => doc.getElementById(id);
  const homeEl = $id('tv-home');
  const galleryEl = $id('tv-gallery');
  const previewEl = $id('tv-preview');
  const hudEl = $id('tv-hud');
  const galleryImg = $id('tv-gallery-img');
  const galleryBadge = $id('tv-gallery-badge');
  const galleryTitle = $id('tv-gallery-title');
  const galleryMeta = $id('tv-gallery-meta');
  const galleryDesc = $id('tv-gallery-desc');
  const galleryCount = $id('tv-gallery-count');
  const galleryOpen = $id('tv-gallery-open');
  const previewTitle = $id('tv-preview-title');
  const previewDesc = $id('tv-preview-desc');
  const previewMeta = $id('tv-preview-meta');
  const previewEnter = $id('tv-preview-enter');
  const previewBack = $id('tv-preview-back');
  const hudTitle = $id('tv-hud-title');
  const dockEl = $id('tv-dock');
  const dockHints = $id('tv-dock-hints');
  const actDayNight = $id('tv-act-daynight');
  const actShot = $id('tv-act-shot');
  const actWalk = $id('tv-act-walk');
  const dockButtons = Array.prototype.slice.call(root.querySelectorAll('.tv-act'));
  const thumbs = Array.prototype.slice.call(root.querySelectorAll('.tv-thumb'));
  const homeTiles = Array.prototype.slice.call(root.querySelectorAll('.tv-tile'));
  const firstTile = homeTiles[0] || null;

  const state = {
    screen: 'home', previousScreen: null, galleryIndex: 0, previewIndex: 0,
    busy: false, lastFocus: null, destroyed: false, slideParam: String(o.slideParam || ''),
    shotName: 'Całość', night: false, walking: false, diagOpen: false
  };
  doc.body.classList.add('tv-mode');
  doc.body.classList.add('tv-nav-active');

  const tr = (key, fallback) => {
    try { const v = typeof o.t === 'function' ? o.t(key) : ''; if (v && v !== key) return v; } catch (e) {}
    return fallback;
  };

  const isDir = (a) => a === 'left' || a === 'right' || a === 'up' || a === 'down';

  function consume(e) {
    if (!e) return;
    if (e.preventDefault) e.preventDefault();
    if (e.stopPropagation) e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  }

  function markFocus(el) {
    if (state.lastFocus && state.lastFocus !== el && state.lastFocus.classList) state.lastFocus.classList.remove('tv-nav-focus');
    state.lastFocus = el || null;
    if (el && el.classList) el.classList.add('tv-nav-focus');
    updateDockHints();
  }

  function focusEl(el) {
    if (!el || typeof el.focus !== 'function') return false;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
    markFocus(el);
    try {
      const r = el.getBoundingClientRect();
      const vw = win && win.innerWidth ? win.innerWidth : 0;
      const vh = win && win.innerHeight ? win.innerHeight : 0;
      if (vw && vh && (r.left < 0 || r.top < 0 || r.right > vw || r.bottom > vh)) {
        if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center', inline: 'center' });
      }
    } catch (e) {}
    return true;
  }

  function isShotFocused() {
    const a = doc.activeElement;
    if (a && a.getAttribute && a.getAttribute('data-tv-act') === 'shot') return true;
    const lf = state.lastFocus;
    return !!(lf && lf !== a && lf.getAttribute && lf.getAttribute('data-tv-act') === 'shot');
  }
  function isDockFocus() {
    const a = doc.activeElement;
    return !!(a && a.classList && a.classList.contains('tv-act'));
  }
  function dockFocusables() { return dockButtons.filter((b) => isVisible(b)); }
  function previewFocusables() {
    const arr = [];
    if (previewEnter) arr.push(previewEnter);
    if (previewBack) arr.push(previewBack);
    dockFocusables().forEach((b) => arr.push(b));
    return arr;
  }
  function focusByList(arr, step) {
    if (!arr || !arr.length) return false;
    let i = arr.indexOf(doc.activeElement);
    // S301: po kliknieciu modelu wskaznikiem myszy fokus ucieka z doku (body/canvas) — wracamy do ostatniego przycisku.
    if (i < 0 && state.lastFocus) i = arr.indexOf(state.lastFocus);
    if (i < 0) i = step > 0 ? -1 : 0;
    const next = arr[((i + step) % arr.length + arr.length) % arr.length];
    return focusEl(next);
  }
  function movePreviewFocus(step) { return focusByList(previewFocusables(), step); }
  function moveDockFocus(step) { return focusByList(dockFocusables(), step); }
  function focusDock(i) {
    const arr = dockFocusables();
    if (!arr.length) return false;
    return focusEl(arr[((i % arr.length) + arr.length) % arr.length]);
  }
  function setShotName(name) {
    if (!name) return;
    state.shotName = String(name);
    if (actShot) actShot.textContent = '🎥 Ujęcia: ' + state.shotName;
    updateDockHints();
  }
  function setDayNight(mode) {
    state.night = mode === 'night' || mode === true;
    if (actDayNight) actDayNight.textContent = state.night ? '🌙 Noc' : '☀ Dzień';
  }
  // S301: tryb chodzenia na TV (przycisk w doku + Play/Stop na pilocie). Stan trzyma app.js/scene.js.
  function updateWalkUi() {
    if (actWalk) {
      actWalk.classList.toggle('walking', !!state.walking);
      actWalk.setAttribute('aria-pressed', state.walking ? 'true' : 'false');
      actWalk.textContent = state.walking ? tr('tv.walkOff', '■ Stop') : tr('tv.walkOn', '🚶 Chodź');
    }
    doc.body.classList.toggle('tv-walking', !!state.walking);
    updateDockHints();
  }
  function setWalking(on) {
    const w = !!on;
    if (state.walking === w) { updateWalkUi(); return state.walking; }
    state.walking = w;
    updateWalkUi();
    return state.walking;
  }
  function requestWalk(want) {
    const target = !!want;
    let res = null;
    try { res = typeof o.onWalk === 'function' ? o.onWalk(target) : null; } catch (err) { res = null; }
    let actual = target;
    if (res === true || res === false) actual = res;
    else if (res && typeof res === 'object' && 'walking' in res) actual = !!res.walking;
    setWalking(actual);
    if (!actual && state.screen === 'presenting') focusEl(actWalk || dockFocusables()[0] || null);
    return actual;
  }
  function toggleWalk() { return requestWalk(!state.walking); }
  function updateDockHints() {
    if (!dockHints) return;
    const room = state.screen === 'preview' || state.screen === 'presenting';
    if (!room) { dockHints.innerHTML = ''; return; }
    if (state.screen === 'presenting' && state.walking) {
      dockHints.innerHTML = '<span><kbd>▲</kbd><kbd>▼</kbd> ' + escapeHtml(tr('tv.walkMove', 'idź przód/tył')) + '</span>' +
        '<span><kbd>◀</kbd><kbd>▶</kbd> ' + escapeHtml(tr('tv.walkTurn', 'obrót')) + '</span>' +
        '<span><kbd>OK</kbd> ' + escapeHtml(tr('tv.walkDoor', 'drzwi')) + '</span>' +
        '<span><kbd>Powrót</kbd> ' + escapeHtml(tr('tv.walkHint', 'orbita')) + '</span>';
      return;
    }
    const shot = isShotFocused();
    const back = state.screen === 'presenting' ? 'menu TV' : 'galeria';
    const leftRight = shot ? '<kbd>◀</kbd><kbd>▶</kbd> zmień ujęcie' : '<kbd>◀</kbd><kbd>▶</kbd> zmień pokój';
    dockHints.innerHTML = '<span>' + leftRight + '</span><span><kbd>▲</kbd><kbd>▼</kbd> wybierz przycisk</span><span><kbd>OK</kbd> działanie</span><span><kbd>Powrót</kbd> ' + back + '</span>' +
      '<span><kbd>Play</kbd> ' + escapeHtml(tr('tv.walkStart', 'Chodź')) + '</span>';
  }
  function cycleShotBy(dir) {
    try {
      const next = typeof o.onShot === 'function' ? o.onShot(dir) : null;
      if (next) setShotName(next);
    } catch (err) {}
  }
  function handleDockAct(act) {
    if (act === 'daynight') {
      try { const res = typeof o.onDayNight === 'function' ? o.onDayNight() : null; setDayNight(res === 'night' || res === true); } catch (err) {}
      return;
    }
    if (act === 'walk') { toggleWalk(); return; }
    if (act === 'shot') { cycleShotBy(1); return; }
    if (act === 'rotate') { try { if (typeof o.onRotate === 'function') o.onRotate(); } catch (err) {} return; }
    if (act === 'fullscreen') { try { if (typeof o.onFullscreen === 'function') o.onFullscreen(); } catch (err) {} return; }
    if (act === 'menu') { showHome(); return; }
  }

  function isDisabled(el) {
    if (!el) return true;
    if (el.disabled) return true;
    try { if (el.getAttribute && el.getAttribute('aria-disabled') === 'true') return true; } catch (e) {}
    return false;
  }

  function collectFocusable(scope) {
    if (!scope || typeof scope.querySelectorAll !== 'function') return [];
    const out = [];
    const list = Array.prototype.slice.call(scope.querySelectorAll(FOCUSABLE_SEL));
    if (scope.matches && scope.matches(FOCUSABLE_SEL)) list.unshift(scope);
    for (const el of list) {
      if (isDisabled(el)) continue;
      if (typeof el.closest === 'function' && el.closest('[data-tv-skip]')) continue;
      if (!isVisible(el)) continue;
      if (out.indexOf(el) < 0) out.push(el);
    }
    return out;
  }

  function topOverlay() {
    const list = Array.prototype.slice.call(doc.querySelectorAll('.overlay:not(.hidden)')).filter(isVisible);
    return list.length ? list[list.length - 1] : null;
  }

  // S526: karta „Zacznij od pierwszej rzeczy” (#empty-hint) nie jest .overlay — na TV traktujemy ją jak okno (D-pad/OK/Powrót).
  function topEmptyHint() {
    const eh = $id('empty-hint');
    if (!eh || !isVisible(eh)) return null;
    if (typeof eh.closest === 'function' && eh.closest('.hidden')) return null;
    return eh;
  }
  function topCard() { return topOverlay() || topEmptyHint(); }

  function topMenu() {
    for (let i = MENU_SELECTORS.length - 1; i >= 0; i--) {
      const el = doc.querySelector(MENU_SELECTORS[i]);
      if (el && isVisible(el) && !(el.closest && el.closest('.hidden'))) return el;
    }
    return null;
  }

  function dialogWithFieldsOpen() {
    const ovs = Array.prototype.slice.call(doc.querySelectorAll('.overlay:not(.hidden)')).filter(isVisible);
    for (const ov of ovs) {
      const fields = Array.prototype.slice.call(ov.querySelectorAll('input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]), textarea, select')).filter(isVisible);
      if (fields.length) return true;
    }
    return false;
  }

  function currentScope() {
    const ov = topOverlay();
    if (ov) return ov;
    const menu = topMenu();
    if (menu) return menu;
    if (state.screen === 'home') return homeEl;
    if (state.screen === 'editor') return doc.body;
    return null;
  }

  function focusFirst(scope) {
    const items = collectFocusable(scope);
    if (!items.length) return false;
    const preferred = items.find((el) => {
      if (!el.classList || el.classList.contains('close')) return false;
      if (el.closest && el.closest('.dialog-head')) return false;
      return true;
    });
    return focusEl(preferred || items[0]);
  }

  function restoreFocusSoon() {
    setTimeout(() => {
      if (state.destroyed) return;
      const ov = topCard();
      if (ov) { focusFirst(ov); return; }
      if (state.screen === 'home') focusFirst(homeEl);
      else if (state.screen === 'editor') focusFirst(doc.body);
      else if (state.screen === 'gallery') focusEl(thumbs[state.galleryIndex] || galleryOpen);
      else if (state.screen === 'preview') focusEl(previewEnter || previewFocusables()[0] || null);
      else if (state.screen === 'presenting') { if (!isDockFocus()) focusDock(0); }
    }, 30);
  }

  function moveFocus(dir, scopeArg) {
    const scope = scopeArg || currentScope();
    const items = collectFocusable(scope);
    if (!items.length) return false;
    let active = doc.activeElement;
    if (!active || items.indexOf(active) < 0) {
      const last = state.lastFocus;
      if (last && items.indexOf(last) >= 0) active = last;
      else return focusEl(items[0]);
    }
    const curRect = active.getBoundingClientRect();
    const cands = items.map((el) => ({ el, rect: el.getBoundingClientRect() }));
    const next = pickSpatialCandidate(curRect, cands, dir);
    if (next && next.el && next.el !== active) return focusEl(next.el);
    // S526: pilot góra/dół — gdy w oknie/karcie nie ma już elementu w tym kierunku, przewiń treść (stronicowanie ~60% wysokości).
    if (dir === 'up' || dir === 'down') {
      try {
        const box = (scope && scope.querySelector && scope.querySelector('.dialog-body, .dialog, [data-tv-scroll]')) || scope;
        if (box && typeof box.scrollTop === 'number') {
          const step = Math.max(80, Math.round((box.clientHeight || 120) * 0.6));
          const before = box.scrollTop;
          box.scrollTop = Math.max(0, before + (dir === 'down' ? step : -step));
          if (box.scrollTop !== before) return true;
        }
      } catch (e) {}
    }
    return false;
  }

  function activateFocused(scopeArg) {
    const scope = scopeArg || currentScope();
    const items = collectFocusable(scope);
    if (!items.length) return false;
    let active = doc.activeElement;
    if (!active || items.indexOf(active) < 0) {
      if (state.lastFocus && items.indexOf(state.lastFocus) >= 0) active = state.lastFocus;
      else return focusFirst(scope);
    }
    if (active && typeof active.click === 'function') active.click();
    return true;
  }

  function closeMenu(menu) {
    if (!menu) return;
    const triggerId = MENU_TRIGGERS[menu.id];
    const trigger = triggerId ? $id(triggerId) : null;
    if (trigger && trigger.getAttribute && trigger.getAttribute('aria-expanded') === 'true') {
      try { trigger.click(); if (menu.classList.contains('hidden')) return; } catch (e) {}
    }
    menu.classList.add('hidden');
    if (trigger && trigger.setAttribute) trigger.setAttribute('aria-expanded', 'false');
  }

  function closeEditorBack() {
    const ov = topOverlay();
    if (ov) { ov.classList.add('hidden'); return true; }
    const menu = topMenu();
    if (menu) { closeMenu(menu); return true; }
    if (doc.body.classList.contains('cinema')) {
      if (win && typeof win.__toggleCinema === 'function') { win.__toggleCinema(false); return true; }
    }
    const openPanel = doc.querySelector('#left.open, #right.open');
    if (openPanel) {
      const collapse = openPanel.querySelector('.panel-collapse');
      if (collapse && typeof collapse.click === 'function') { collapse.click(); return true; }
    }
    return false;
  }

  function syncScreenClasses() {
    if (!homeEl) return;
    homeEl.classList.toggle('hidden', state.screen !== 'home');
    galleryEl.classList.toggle('hidden', state.screen !== 'gallery');
    previewEl.classList.toggle('hidden', state.screen !== 'preview');
    hudEl.classList.toggle('hidden', state.screen !== 'presenting');
    const sc = state.screen;
    if (dockEl) dockEl.classList.toggle('hidden', sc !== 'preview' && sc !== 'presenting');
    if (actWalk) actWalk.classList.toggle('hidden', sc !== 'presenting');
    doc.body.classList.toggle('tv-home-open', sc === 'home');
    doc.body.classList.toggle('tv-gallery-open', sc === 'gallery');
    doc.body.classList.toggle('tv-preview-open', sc === 'preview');
    doc.body.classList.toggle('tv-presenting', sc === 'presenting');
    const prev = state.previousScreen;
    if (state.walking && sc !== 'presenting') requestWalk(false);
    if (sc === 'presenting' && prev !== 'presenting') {
      try { if (typeof o.onCinema === 'function') o.onCinema(true); } catch (e) {}
    } else if (prev === 'presenting' && sc !== 'presenting') {
      try { if (typeof o.onCinema === 'function') o.onCinema(false); } catch (e) {}
    }
    state.previousScreen = sc;
    updateDockHints();
    try { if (win && typeof win.dispatchEvent === 'function' && typeof Event === 'function') win.dispatchEvent(new Event('resize')); } catch (e) {}
  }

  function setScreen(next) {
    if (!next || next === state.screen) return;
    state.screen = next;
    syncScreenClasses();
  }

  function updateGallery() {
    const ex = examples[state.galleryIndex] || examples[0];
    if (!ex) return;
    if (galleryImg) { galleryImg.src = ex.render || ex.image; galleryImg.alt = ex.name; } // S346: render offline, fallback ikona 3D
    if (galleryBadge) galleryBadge.classList.toggle('hidden', !ex.render);
    if (galleryTitle) galleryTitle.textContent = ex.name;
    if (galleryMeta) galleryMeta.textContent = ex.meta || '';
    if (galleryDesc) galleryDesc.textContent = ex.desc || '';
    if (galleryCount) galleryCount.textContent = (state.galleryIndex + 1) + ' / ' + examples.length;
    thumbs.forEach((b, i) => {
      const on = i === state.galleryIndex;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
  }

  function updatePreview() {
    const ex = examples[state.previewIndex] || examples[0];
    if (!ex) return;
    if (previewTitle) previewTitle.textContent = ex.name;
    if (previewDesc) previewDesc.textContent = ex.desc || '';
    if (previewMeta) previewMeta.textContent = ex.meta || '';
    if (hudTitle) hudTitle.textContent = ex.name;
  }

  function setHudTitleInitial(slug) {
    const hit = examples.find((ex) => ex.slug === slug);
    if (hudTitle) hudTitle.textContent = hit ? hit.name : 'Podgląd 3D';
  }

  function showHome() {
    state.screen = 'home';
    syncScreenClasses();
    setTimeout(() => { if (state.screen === 'home') focusFirst(homeEl); }, 0);
  }

  function showGallery(index) {
    if (typeof index === 'number' && isFinite(index)) {
      const n = examples.length;
      state.galleryIndex = ((Math.round(index) % n) + n) % n;
    }
    state.screen = 'gallery';
    updateGallery();
    syncScreenClasses();
    focusEl(thumbs[state.galleryIndex] || galleryOpen);
  }

  function cycleGallery(dir) {
    const n = examples.length;
    state.galleryIndex = (state.galleryIndex + (dir < 0 ? -1 : 1) + n) % n;
    updateGallery();
    focusEl(thumbs[state.galleryIndex] || galleryOpen);
  }

  function openPreview(index, opts) {
    if (state.busy) return;
    const keepPresenting = !!((opts && opts.keepPresenting) || state.screen === 'presenting');
    const n = examples.length;
    if (typeof index === 'number' && isFinite(index)) {
      const idx = ((Math.round(index) % n) + n) % n;
      state.galleryIndex = idx;
      state.previewIndex = idx;
    } else {
      state.previewIndex = state.galleryIndex;
    }
    const ex = examples[state.previewIndex] || examples[0];
    updatePreview();
    updateGallery();
    if (keepPresenting) {
      state.screen = 'presenting';
      syncScreenClasses();
    } else {
      state.screen = 'preview';
      syncScreenClasses();
      focusEl(previewEnter);
    }
    if (!ex) { state.busy = false; return; }
    state.busy = true;
    const args = { index: state.previewIndex, mode: keepPresenting ? 'presenting' : 'preview' };
    let p = null;
    try { p = typeof o.onExample === 'function' ? o.onExample(ex.slug, args) : null; } catch (err) { console.warn('[tv] onExample:', err); p = false; }
    Promise.resolve(p).catch((err) => { console.warn('[tv] onExample:', err); return false; }).then((res) => {
      state.busy = false;
      if (res && res.shot) setShotName(res.shot);
      else if (res === true || (res && res.ok)) setShotName('Całość');
      if (state.screen === 'preview') focusEl(previewEnter);
      else if (state.screen === 'presenting') {
        if (!isDockFocus()) focusDock(0);
        else updateDockHints();
      }
    });
  }

  function cyclePreview(dir) {
    if (state.busy) return;
    const n = examples.length;
    const idx = (state.galleryIndex + (dir < 0 ? -1 : 1) + n) % n;
    openPreview(idx);
  }

  function enterPresentation() {
    if (state.screen !== 'preview' || state.busy) return;
    updatePreview();
    let shot = null;
    try { shot = typeof o.onEnterPresentation === 'function' ? o.onEnterPresentation() : null; } catch (err) {}
    if (shot) setShotName(shot);
    state.screen = 'presenting';
    syncScreenClasses();
    setTimeout(() => { if (state.screen === 'presenting') focusDock(0); }, 0);
  }

  function handleHomeBack() {
    const ov = topOverlay();
    if (ov) { ov.classList.add('hidden'); restoreFocusSoon(); return true; }
    return false; // start: Powrot nic nie robi
  }

  // S301: przycisk Play/Stop/Pause pilota.
  //  - w Prezentacji: Play/PlayPause wlacza chodzenie, Stop/Pause wylacza (ten sam stan co przycisk w doku),
  //  - w Podgladzie: Play wchodzi w Prezentacje, Stop wraca do Galerii,
  //  - w Galerii: Play otwiera Podglad 3D, Stop wraca do menu TV,
  //  - na ekranie startowym: Play otwiera Galerie (Przyklady),
  //  - w edytorze: Play wlacza Prezentacje (pokaz).
  function handleMedia(media) {
    if (state.screen === 'presenting') {
      if (state.walking) {
        if (media === 'play') return;
        if (media === 'pause' || media === 'stop' || media === 'playpause') requestWalk(false);
        return;
      }
      if (media === 'play') { requestWalk(true); return; }
      if (media === 'playpause') { toggleWalk(); return; }
      return;
    }
    if (state.walking) setWalking(false);
    if (media === 'play' || media === 'playpause') {
      if (state.screen === 'preview') { enterPresentation(); return; }
      if (state.screen === 'gallery') { openPreview(state.galleryIndex); return; }
      if (state.screen === 'home') { showGallery(state.galleryIndex); return; }
      if (state.screen === 'editor') { try { if (typeof o.onPresent === 'function') o.onPresent(); } catch (err) {} }
      return;
    }
    if (state.screen === 'preview') { showGallery(state.previewIndex); return; }
    if (state.screen === 'gallery') { showHome(); return; }
  }

  const seenKeyEvents = typeof WeakSet === 'function' ? new WeakSet() : null;
  function handleKey(e) {
    if (state.destroyed) return;
    if (state.diagOpen) return; // S347: nakladka diagnostyczna przejmuje klawisze
    if (seenKeyEvents && e && typeof e === 'object') {
      if (seenKeyEvents.has(e)) return;
      seenKeyEvents.add(e);
    }
    const media = mediaKeyAction(e);
    if (media) {
      if (isFieldTarget(e.target)) return;
      if (dialogWithFieldsOpen()) return;
      if (state.busy) { consume(e); return; }
      if (topOverlay() || topMenu()) return;
      consume(e);
      handleMedia(media);
      return;
    }
    const action = keyAction(e);
    if (!action) return;
    if (isFieldTarget(e.target)) return;
    if (dialogWithFieldsOpen()) return;
    if (state.busy) { consume(e); return; }

    const overlay = topCard();
    if (overlay) {
      if (action === 'back' && !(overlay.classList && overlay.classList.contains('overlay'))) { consume(e); const cb = overlay.querySelector ? overlay.querySelector('#btn-empty-close, .empty-close') : null; if (cb && typeof cb.click === 'function') cb.click(); else overlay.classList.add('hidden'); restoreFocusSoon(); return; } // S526: Powrót zamyka kartę #empty-hint przez jej Zamknij
      if (action === 'back') { consume(e); overlay.classList.add('hidden'); restoreFocusSoon(); return; }
      if (isDir(action)) { consume(e); moveFocus(action, overlay); return; }
      if (action === 'enter') { consume(e); activateFocused(overlay); return; }
      return;
    }

    const menu = topMenu();
    if (menu) {
      if (action === 'back') { consume(e); closeMenu(menu); restoreFocusSoon(); return; }
      if (isDir(action)) { consume(e); moveFocus(action, menu); return; }
      if (action === 'enter') { consume(e); activateFocused(menu); return; }
      return;
    }

    const screen = state.screen;
    if (screen === 'home') {
      if (isDir(action)) { consume(e); moveFocus(action, homeEl); return; }
      if (action === 'enter') { consume(e); if (!activateFocused(homeEl)) focusFirst(homeEl); return; }
      if (action === 'back') { consume(e); handleHomeBack(); return; }
      return;
    }
    if (screen === 'gallery') {
      consume(e);
      if (action === 'left') { if (!e.repeat) cycleGallery(-1); return; }
      if (action === 'right') { if (!e.repeat) cycleGallery(1); return; }
      if (action === 'enter') { openPreview(state.galleryIndex); return; } // OK zawsze otwiera — takze gdy pilot ustawi repeat
      if (action === 'back') { showHome(); return; }
      return;
    }
    if (screen === 'preview') {
      consume(e);
      // Strzalki lewo/prawo NIGDY nie obracaja kamery: zmieniaja pokoj (albo ujecie na przycisku Ujecia).
      if (action === 'up' || action === 'down') { if (!e.repeat) movePreviewFocus(action === 'down' ? 1 : -1); return; }
      if (action === 'left' || action === 'right') {
        if (isShotFocused()) { if (!e.repeat) cycleShotBy(action === 'left' ? -1 : 1); }
        else if (!e.repeat) cyclePreview(action === 'left' ? -1 : 1);
        return;
      }
      if (action === 'enter') {
        const a = doc.activeElement;
        if (a && a !== doc.body && typeof a.click === 'function') a.click(); else enterPresentation();
        return;
      }
      if (action === 'back') { showGallery(state.previewIndex); return; }
      return;
    }
    if (screen === 'presenting') {
      if (state.walking) {
        // S301: w trybie chodzenia strzalki i OK ida do app.js (ruch/obrot/drzwi), Powrot wraca do orbity.
        if (action === 'back') { consume(e); requestWalk(false); return; }
        return;
      }
      consume(e);
      // Prezentacja TV: D-pad wybiera przyciski akcji; lewo/prawo zmienia pokoj/ujecie (bez obrotu kamery).
      if (action === 'up' || action === 'down') { if (!e.repeat) moveDockFocus(action === 'down' ? 1 : -1); return; }
      if (action === 'left' || action === 'right') {
        if (isShotFocused()) { if (!e.repeat) cycleShotBy(action === 'left' ? -1 : 1); }
        else if (!e.repeat) cyclePreview(action === 'left' ? -1 : 1);
        return;
      }
      if (action === 'enter') {
        const a = doc.activeElement;
        if (a && a !== doc.body && typeof a.click === 'function') a.click(); else focusDock(0);
        return;
      }
      if (action === 'back') { showHome(); return; }
      return;
    }
    // editor: zwykla nawigacja przestrzenna po widocznych klikalnych elementach
    if (isDir(action)) { consume(e); moveFocus(action, doc.body); return; }
    if (action === 'enter') { consume(e); activateFocused(doc.body); return; }
    if (action === 'back') {
      if (closeEditorBack()) { consume(e); restoreFocusSoon(); }
      return;
    }
  }

  // Klikniecia (TV nie ma myszy, ale testy/klawiatura tez korzystaja z onclick).
  root.addEventListener('click', (e) => {
    if (state.busy) return;
    const actBtn = e.target && e.target.closest ? e.target.closest('.tv-act') : null;
    if (actBtn) { handleDockAct(actBtn.getAttribute('data-tv-act')); return; }
    const tile = e.target && e.target.closest ? e.target.closest('[data-tv-action]') : null;
    if (tile) {
      const action = tile.getAttribute('data-tv-action');
      if (action === 'diag') { try { if (typeof o.onDiag === 'function') o.onDiag(); } catch (err) {} return; } // S347
      if (action === 'examples') { showGallery(state.galleryIndex); return; }
      if (action === 'new') {
        state.screen = 'editor';
        syncScreenClasses();
        try { if (typeof o.onNew === 'function') o.onNew(); } catch (err) { console.warn('[tv] onNew:', err); }
        setTimeout(() => { if (state.screen === 'editor') focusFirst(doc.body); }, 80);
        return;
      }
      if (action === 'load') {
        let tries = 0;
        try { if (typeof o.onLoad === 'function') { const p = o.onLoad(); if (p && p.catch) p.catch(() => {}); } } catch (err) { console.warn('[tv] onLoad:', err); }
        const iv = setInterval(() => {
          tries++;
          if (state.destroyed) { clearInterval(iv); return; }
          const ov = topOverlay();
          if (ov) { const items = collectFocusable(ov); const pref = items.find((el) => !el.classList.contains('close') && !(el.closest && el.closest('.dialog-head'))); if (pref) { focusEl(pref); clearInterval(iv); } }
          if (tries > 25) clearInterval(iv);
        }, 140);
        return;
      }
    }
    const thumb = e.target && e.target.closest ? e.target.closest('.tv-thumb') : null;
    if (thumb) {
      const i = Number(thumb.getAttribute('data-tv-thumb'));
      if (isFinite(i)) {
        state.galleryIndex = i;
        updateGallery();
        focusEl(thumb);
        // Klik (mysz lub natywny Enter/OK na przycisku) tez otwiera podglad od razu, nie tylko zaznacza.
        if (state.screen === 'gallery' && !state.busy) openPreview(i);
      }
      return;
    }
    if (e.target && e.target.closest) {
      if (e.target.closest('#tv-gallery-open')) { openPreview(state.galleryIndex); return; }
      if (e.target.closest('#tv-preview-enter')) { enterPresentation(); return; }
      if (e.target.closest('#tv-preview-back')) { showGallery(state.previewIndex); return; }
    }
  });

  doc.addEventListener('keydown', handleKey, true);
  // S347: nasluch na window capture — klawisze dochodza takze, gdy fokus utknal poza dokumentem/canvas.
  if (win && typeof win.addEventListener === 'function') win.addEventListener('keydown', handleKey, true);
  doc.addEventListener('focusin', (e) => {
    if (state.destroyed || state.diagOpen) return;
    // S301: klikniecie modelu wskaznikiem (body/canvas) nie kasuje ostatniego przycisku doku — D-pad wraca do niego.
    if (e.target && e.target.nodeType === 1 && e.target !== doc.body && e.target.id !== 'canvas' && !isFieldTarget(e.target)) markFocus(e.target);
  });

  // S301: awaryjna sciezka dla wskaznika myszy Samsunga (tryb "mouse" po kliknieciu modelu):
  // gdy strzalki pilota przesuwaja kursor zamiast wysylac keydown, ruch kursora po scenie
  // zamieniamy na te same akcje nawigacji (prog + cooldown = repeat).
  const pointerNav = { accX: 0, accY: 0, last: 0, lastX: null, lastY: null, lastRawTs: 0, lastPointerTs: 0 };
  function resetPointerNav() { pointerNav.accX = 0; pointerNav.accY = 0; pointerNav.lastX = null; pointerNav.lastY = null; }
  function onPointerNav(e) {
    if (state.destroyed || state.diagOpen || state.screen !== 'presenting') { resetPointerNav(); return; }
    if (!e) return;
    const pt = String(e.pointerType || 'mouse');
    if (pt !== 'mouse') { resetPointerNav(); return; }
    if (e.buttons) { resetPointerNav(); return; } // przytrzymany przycisk = pan/orbit sceny, nie nawigacja
    if (!isPointerNavTarget(e.target, doc)) { resetPointerNav(); return; }
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    // S347: pointerrawupdate + pointermove + mousemove leca dla tego samego ruchu — liczymy go raz.
    if (e.type === 'mousemove' && pointerNav.lastPointerTs && now - pointerNav.lastPointerTs < 120) return;
    if (e.type === 'pointermove' && pointerNav.lastRawTs && now - pointerNav.lastRawTs < 60) return;
    if (e.type === 'pointerrawupdate') pointerNav.lastRawTs = now;
    pointerNav.lastPointerTs = now;
    const cx = Number(e.clientX), cy = Number(e.clientY);
    const hasPrev = pointerNav.lastX != null && pointerNav.lastY != null;
    const d = pointerNavDelta(e, hasPrev ? { x: pointerNav.lastX, y: pointerNav.lastY } : null);
    if (isFinite(cx) && isFinite(cy)) { pointerNav.lastX = cx; pointerNav.lastY = cy; }
    if (d.first && !d.usedMovement) return;
    pointerNav.accX += d.dx; pointerNav.accY += d.dy;
    if (pointerNav.last && now - pointerNav.last < 260) return;
    const nav = pointerNavAction(pointerNav.accX, pointerNav.accY, o.pointerThreshold || TV_POINTER_THRESHOLD);
    if (!nav) return;
    pointerNav.accX = 0; pointerNav.accY = 0; pointerNav.last = now;
    if (state.walking) {
      try { if (typeof o.onWalkKey === 'function') o.onWalkKey(nav.action); } catch (err) {}
      return;
    }
    const keyName = nav.action === 'left' ? 'ArrowLeft' : nav.action === 'right' ? 'ArrowRight' : nav.action === 'up' ? 'ArrowUp' : 'ArrowDown';
    handleKey({ key: keyName, repeat: false, target: doc.body, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
  }
  doc.addEventListener('pointermove', onPointerNav, true);
  // S347: gdy pointermove nie leci (TV/starszy Tizen) nasluchujemy tez mousemove i pointerrawupdate.
  doc.addEventListener('pointerrawupdate', onPointerNav, true);
  doc.addEventListener('mousemove', onPointerNav, true);
  doc.addEventListener('pointercancel', resetPointerNav, true);

  // Start: pokaz ekran startowy TV (albo Prezentacje, gdy przyszlismy z linku ?demo=).
  const initial = o.initialScreen === 'presenting' ? 'presenting' : (o.initialScreen === 'editor' ? 'editor' : 'home');
  if (initial === 'presenting') {
    setHudTitleInitial(state.slideParam);
  }
  state.galleryIndex = 0;
  state.previewIndex = 0;
  updateGallery();
  updatePreview();
  try { if (typeof o.getDayNight === 'function') setDayNight(o.getDayNight()); } catch (err) {}
  setShotName(state.shotName);
  state.screen = initial;
  state.previousScreen = null;
  syncScreenClasses();
  updateWalkUi();
  if (initial === 'home') setTimeout(() => { if (state.screen === 'home' && !topCard()) focusFirst(homeEl); }, 0);
  else if (initial === 'editor') setTimeout(() => { if (state.screen === 'editor') focusFirst(doc.body); }, 150);
  else if (initial === 'presenting') setTimeout(() => { if (state.screen === 'presenting' && !topCard()) focusDock(0); }, 80);

  const controller = {
    state,
    getScreen: () => state.screen,
    isWalking: () => state.walking,
    isDiagOpen: () => state.diagOpen,
    setDiagOpen: (on) => { state.diagOpen = !!on; if (state.diagOpen) resetPointerNav(); },
    setWalking,
    toggleWalk,
    showHome,
    showGallery,
    openPreview,
    enterPresentation,
    focusFirst,
    restoreFocus: () => restoreFocusSoon(),
    refresh: () => { updateGallery(); updatePreview(); },
    destroy: () => {
      state.destroyed = true;
      doc.removeEventListener('keydown', handleKey, true);
      if (win && typeof win.removeEventListener === 'function') win.removeEventListener('keydown', handleKey, true);
      doc.removeEventListener('pointermove', onPointerNav, true);
      doc.removeEventListener('pointerrawupdate', onPointerNav, true);
      doc.removeEventListener('mousemove', onPointerNav, true);
      doc.removeEventListener('pointercancel', resetPointerNav, true);
      if (root.parentNode) root.parentNode.removeChild(root);
      doc.body.classList.remove('tv-home-open', 'tv-gallery-open', 'tv-preview-open', 'tv-presenting', 'tv-nav-active');
    }
  };
  if (win) win.__tvMode = controller;
  if (typeof o.onReady === 'function') { try { o.onReady(controller); } catch (e) {} }
  return controller;
}
