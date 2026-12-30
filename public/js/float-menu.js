// S192: spójny komponent "pływającego dialogu" dla rozwijanych menu (Widok, Opcje, Raytracing, Narzędzie).
// Menu dostaje nagłówek z uchwytem, przyciskiem odczepienia (📌) i zamknięcia (✕).
// Po odczepieniu menu zostaje otwarte (przenoszone do body), można je przesuwać za nagłówek;
// zamyka się X / Esc (zwykłe menu także kliknięciem obok).
// S208: odczepione menu to kompaktowa "paleta" à la GIMP (siatka 2 kolumn, kwadratowe kafle,
// ukryte podpisy); ponowne kliknięcie przycisku menu dokuje paletę z powrotem w dropdown.
import { t } from './i18n.js';

const ENHANCED = new WeakSet();
const PALETTE_WIDTH = 212;
const TOOL_KEYS = { 'tool-move': 'V', 'tool-resize': 'X', 'tool-rotate': 'R', 'tool-pencil': 'P', 'tool-measure': 'M', 'tool-guide': 'G', 'tool-offset': 'F' };

function posKey(menu) {
  return 'stolarz_float_pos_' + (menu.id || 'menu');
}

function readPos(menu) {
  try {
    const raw = localStorage.getItem(posKey(menu));
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (p && Number.isFinite(p.left) && Number.isFinite(p.top)) return p;
  } catch (_) { /* brak localStorage / uszkodzone dane */ }
  return null;
}

function writePos(menu, left, top) {
  try {
    localStorage.setItem(posKey(menu), JSON.stringify({ left: Math.round(left), top: Math.round(top) }));
  } catch (_) { /* ignorujemy */ }
}

// S208: rozbija treść przycisku menu na ikonę (u góry) i etykietę (pod nią) — układ palety.
function splitMenuButtons(menu) {
  const buttons = menu.querySelectorAll ? menu.querySelectorAll(':scope > button') : [];
  buttons.forEach((btn) => {
    const main = btn.querySelector ? btn.querySelector('.menu-main') : null;
    if (main && !main.dataset.palSplit) {
      main.dataset.palSplit = '1';
      const first = main.firstChild;
      if (first && first.nodeType === 3 && first.textContent.trim()) {
        const m = first.textContent.match(/^(\s*)(\S+)\s*(.*)$/);
        if (m) {
          const ic = document.createElement('span');
          ic.className = 'pal-icon';
          ic.setAttribute('aria-hidden', 'true');
          ic.textContent = m[2];
          const rest = document.createElement('span');
          rest.className = 'pal-label';
          rest.textContent = m[3] || '';
          main.insertBefore(ic, first);
          if (m[3]) main.insertBefore(rest, first);
          main.removeChild(first);
        }
      }
      const lbl = main.querySelector('[data-i18n]');
      if (lbl && lbl.classList) lbl.classList.add('pal-label');
    }
    const key = TOOL_KEYS[btn.id];
    if (key && !btn.querySelector('.pal-key')) {
      const k = document.createElement('span');
      k.className = 'pal-key';
      k.setAttribute('aria-hidden', 'true');
      k.textContent = key;
      btn.appendChild(k);
    }
  });
}

export function enhanceFloatMenu(menu, opts) {
  if (!menu || ENHANCED.has(menu)) return null;
  const o = opts || {};
  ENHANCED.add(menu);
  menu.classList.add('float-dialog');
  menu.dataset.floatTitle = o.title || '';
  menu.dataset.floatLabel = o.title || '';

  const head = document.createElement('div');
  head.className = 'float-head';
  const grip = document.createElement('span');
  grip.className = 'float-grip';
  grip.setAttribute('aria-hidden', 'true');
  grip.textContent = '⋮⋮';
  const title = document.createElement('b');
  title.className = 'float-title';
  title.textContent = o.title || '';
  const detachBtn = document.createElement('button');
  detachBtn.type = 'button';
  detachBtn.className = 'float-btn float-detach';
  detachBtn.dataset.floatAct = 'detach';
  detachBtn.setAttribute('aria-label', t('float.detach'));
  detachBtn.title = t('float.detach');
  detachBtn.textContent = '📌';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'float-btn float-close';
  closeBtn.dataset.floatAct = 'close';
  closeBtn.setAttribute('aria-label', t('float.close'));
  closeBtn.title = t('float.close');
  closeBtn.textContent = '✕';
  head.append(grip, title, detachBtn, closeBtn);
  menu.insertBefore(head, menu.firstChild);
  splitMenuButtons(menu);

  const triggerEl = o.trigger
    ? (typeof o.trigger === 'string' ? document.getElementById(o.trigger) : o.trigger)
    : null;

  let placeholder = null;
  const isDetached = () => menu.classList.contains('detached');
  const isOpen = () => !menu.classList.contains('hidden');
  const menuTitle = () => (title.textContent || '').trim();

  function setTriggerExpanded(v) {
    if (triggerEl) triggerEl.setAttribute('aria-expanded', v ? 'true' : 'false');
  }

  function close() {
    menu.classList.add('hidden');
    setTriggerExpanded(false);
  }

  function savePos() {
    const r = menu.getBoundingClientRect();
    const left = parseFloat(menu.style.left);
    const top = parseFloat(menu.style.top);
    writePos(menu, Number.isFinite(left) ? left : r.left, Number.isFinite(top) ? top : r.top);
  }

  function detach() {
    if (isDetached()) return;
    const r = menu.getBoundingClientRect();
    placeholder = document.createComment('float-menu-placeholder');
    if (menu.parentNode) menu.parentNode.insertBefore(placeholder, menu);
    document.body.appendChild(menu);
    menu.classList.add('detached', 'palette');
    menu.dataset.palette = '1';
    menu.style.position = 'fixed';
    const w = Math.max(180, Math.min(PALETTE_WIDTH, window.innerWidth - 16));
    const saved = readPos(menu);
    let left = saved ? saved.left : (r.left || 8);
    let top = saved ? saved.top : (r.top || 8);
    left = Math.min(Math.max(8, left), Math.max(8, window.innerWidth - w - 8));
    top = Math.min(Math.max(8, top), Math.max(8, window.innerHeight - 80));
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    menu.style.width = w + 'px';
    menu.style.maxHeight = Math.round(window.innerHeight * 0.78) + 'px';
    menu.style.overflowY = 'auto';
    menu.classList.remove('hidden');
    setTriggerExpanded(true);
    // Powtórzony nagłówek sekcji (np. "Opcje" w menu Opcje) jest w palecie zbędny.
    if (menu.querySelectorAll) {
      menu.querySelectorAll('.file-menu-label').forEach((lbl) => {
        const dup = (lbl.textContent || '').trim().toLowerCase() === menuTitle().toLowerCase();
        lbl.classList.toggle('pal-dup', dup);
      });
    }
    detachBtn.setAttribute('aria-label', t('float.pin'));
    detachBtn.title = t('float.pin');
    detachBtn.textContent = '📍';
    detachBtn.classList.add('active');
  }

  function attach() {
    if (!isDetached()) return;
    savePos();
    menu.classList.remove('detached', 'palette');
    delete menu.dataset.palette;
    menu.style.position = '';
    menu.style.left = '';
    menu.style.top = '';
    menu.style.width = '';
    menu.style.maxHeight = '';
    menu.style.overflowY = '';
    if (placeholder && placeholder.parentNode) {
      placeholder.parentNode.insertBefore(menu, placeholder);
      placeholder.remove();
    }
    placeholder = null;
    if (triggerEl) setTriggerExpanded(false);
    detachBtn.setAttribute('aria-label', t('float.detach'));
    detachBtn.title = t('float.detach');
    detachBtn.textContent = '📌';
    detachBtn.classList.remove('active');
  }

  const keepOpenSoon = () => {
    setTimeout(() => {
      if (isDetached()) { menu.classList.remove('hidden'); setTriggerExpanded(true); }
    }, 60);
  };

  menu.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-float-act]');
    if (!b) {
      // S208: kliknięcie kafelka w odczepionej palecie nie zamyka palety (GIMP-like).
      if (isDetached()) keepOpenSoon();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const act = b.dataset.floatAct;
    if (act === 'close') { close(); if (isDetached()) attach(); }
    else if (act === 'detach') {
      if (isDetached()) attach(); else detach();
      // Niektore menu (Opcje, Plik/Widok w Rzucie) zamykaja sie na kazdy klik przycisku — przywroc palete.
      if (isDetached()) keepOpenSoon();
    }
  });

  // S208: ponowne kliknięcie przycisku menu, gdy paleta jest odczepiona → dokuj z powrotem w dropdown.
  if (triggerEl) {
    triggerEl.addEventListener('click', (e) => {
      if (!isDetached()) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      close();
      attach();
    }, true);
  }

  // S208: kliknięcie poza odczepioną paletą zamyka ją i dokuje z powrotem w dropdownie.
  document.addEventListener('pointerdown', (e) => {
    if (!isDetached()) return;
    const t = e.target;
    if (t && (t === menu || (menu.contains && menu.contains(t)))) return;
    if (triggerEl && (t === triggerEl || (triggerEl.contains && triggerEl.contains(t)))) return;
    close();
    attach();
  }, true);

  // Przesuwanie odczepionego dialogu za nagłówek.
  head.addEventListener('pointerdown', (e) => {
    if (!isDetached()) return;
    if (e.target.closest && e.target.closest('button')) return;
    if (e.button != null && e.button !== 0) return;
    e.preventDefault();
    const r = menu.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = (ev) => {
      const nx = Math.min(Math.max(4, ev.clientX - dx), Math.max(4, window.innerWidth - r.width - 4));
      const ny = Math.min(Math.max(4, ev.clientY - dy), Math.max(4, window.innerHeight - 48));
      menu.style.left = nx + 'px';
      menu.style.top = ny + 'px';
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      const l = parseFloat(menu.style.left), t2 = parseFloat(menu.style.top);
      if (Number.isFinite(l) && Number.isFinite(t2)) writePos(menu, l, t2);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  });

  // Esc zamyka otwarte menu/dialog (przechwytujemy przed globalnym Esc).
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isOpen()) return;
    if (e.target && e.target.closest && e.target.closest('.overlay:not(.hidden)')) return;
    close();
    if (isDetached()) attach();
    e.stopPropagation();
  }, true);

  // Ograniczenie: okno zmieniono na mniejsze — dociągnij odczepiony dialog do widoku.
  window.addEventListener('resize', () => {
    if (!isDetached()) return;
    const r = menu.getBoundingClientRect();
    if (r.left > window.innerWidth - 40 || r.top > window.innerHeight - 40) {
      menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - Math.max(180, r.width) - 8)) + 'px';
      menu.style.top = Math.max(8, Math.min(r.top, window.innerHeight - 80)) + 'px';
    }
  });
  return { close, detach, attach, isDetached, isOpen };
}
