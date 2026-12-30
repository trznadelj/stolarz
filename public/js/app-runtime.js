// S440: wyciete z public/app.js (bindEvents, linie 4243-4711) — tryby renderu/warsztat/klawiatura/przyciski (bindEvents). Kod przeniesiony bez zmian logiki; zaleznosci z app.js przez ctx (gettery/settery).
import { setConnectorType, nextConnectorType } from './connector-actions.js';
import { isConnType } from './connectors.js';
import { dismissSelToolbar } from './sel-toolbar.js'; // S509: X zamyka pasek zaznaczenia
import * as csgOps from './csg-ops.js'; // S573: pasek operacji logicznych (Suma / Odejmij A−B / Przecięcie)

export function bindRuntime(ctx) {
  ctx.$('btn-xray').onclick = () => {
    ctx.store.setXray(!ctx.store.xray);
    ctx.$('btn-xray').classList.toggle('active', ctx.store.xray);
    ctx.scene.buildScene();
  };
  const xrayConnSel = ctx.$('xray-conn-filter');
  if (xrayConnSel) xrayConnSel.onchange = () => { ctx.scene.setXrayConnFilter(xrayConnSel.value); };
  ctx.$('btn-edges').onclick = () => {
    ctx.store.setEdgeHighlight(!ctx.store.edgeHighlight);
    ctx.$('btn-edges').classList.toggle('active', ctx.store.edgeHighlight);
    ctx.scene.buildScene();
    const vm = ctx.$('view-select-menu'); if (vm) vm.classList.add('hidden');
  };
  const chkGuides = ctx.$('chk-guides');
  if (chkGuides) {
    chkGuides.checked = !!ctx.store.showGuides;
    chkGuides.onchange = () => { ctx.store.setShowGuides(chkGuides.checked); };
  }
  if (ctx.$('btn-bw')) ctx.$('btn-bw').onclick = () => {
    ctx.store.setBwMode(!ctx.store.bwMode);
    ctx.$('btn-bw').classList.toggle('active', ctx.store.bwMode);
    const rm = ctx.$('render-menu'); if (rm) rm.classList.add('hidden');
  };
  function rtCompiledFlag() {
    try { return localStorage.getItem('stolarz_rt_compiled') === '1'; } catch (e) { return false; }
  }
  let renderModeSeq = 0;
  async function setRenderMode(mode) {
    const seq = ++renderModeSeq;
    // S573: na urzadzeniach bez wsparcia (Android / brak WebGL2 / slaby GPU) opcje ray-* sa ukryte — cichy powrot do Normalnego, bez alertu.
    if (mode && mode.indexOf('ray') === 0 && !ctx.raytraceMenuOk) { ctx.applyRenderUI('normal'); return; }
    if (mode === 'fast') {
      // S211: tryb Szybki (bez swiatel) - natychmiastowy, bez withLightBusy i bez przebudowy sceny.
      ctx.scene.stopRaytrace();
      ctx.scene.setFastRender(true);
      ctx.scene.setPhotoreal(false);
    } else if (mode === 'normal') {
      ctx.scene.stopRaytrace();
      ctx.scene.setFastRender(false);
      ctx.withLightBusy(() => { ctx.scene.setRenderModels(false); ctx.scene.setPhotoreal(false); }, { key: 'render-mode', heavy: true });
    } else if (mode === 'photo') {
      ctx.scene.stopRaytrace();
      ctx.scene.setFastRender(false);
      ctx.withLightBusy(() => { ctx.scene.setRenderModels(true); ctx.scene.setPhotoreal(true); }, { key: 'render-mode', heavy: true });
    } else {
      ctx.scene.setFastRender(false); // S211: powrot z trybu Szybkiego przed ray tracingiem
      // raytrace: 3 poziomy jakości 'ray-fast' | 'ray-smooth' | 'ray-best' (zawsze z odszumianiem)
      const base = mode.endsWith('-denoise') ? mode.slice(0, -8) : mode; // '-denoise'.length === 8
      ctx.scene.setDenoise(true);
      const spp = base === 'ray-fast' ? 1 : (base === 'ray-smooth' ? 3 : 6);
      ctx.scene.setRayQuality(spp);
      if (ctx.scene.isPhotoreal()) ctx.scene.setPhotoreal(false);
      if (!ctx.scene.isRaytracing()) {
        if (!ctx.scene.raytraceSupported()) { alert(ctx.i18n.t('raytrace.unsupported')); ctx.applyRenderUI('normal'); return; }
        // Wyrazny baner NATYCHMIAST: pierwsze uruchomienie na danej karcie kompiluje shadery pathtracera (na Intel UHD/D3D11 nawet ~40 s). Po pierwszym sukcesie flaga w localStorage skraca komunikat.
        const status = ctx.$('raytrace-status');
        const firstRun = !rtCompiledFlag();
        if (status) {
          status.classList.remove('hidden');
          status.classList.remove('rt-badge');
          status.classList.add('rt-warm');
          status.textContent = ctx.i18n.t(firstRun ? 'raytrace.compiling' : 'raytrace.generating');
        }
        // Wymus pomalowanie banera przed ciezszymi krokami (import/init/generowanie sceny).
        await new Promise((resolve) => {
          if (typeof requestAnimationFrame !== 'function') { setTimeout(resolve, 0); return; }
          requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)));
        });
        if (seq !== renderModeSeq) return;
        // Raytrace liczy na siatkach sceny: wczytaj warianty render dekoracji przed startem.
        ctx.scene.setRenderModels(true);
        await ctx.scene.ensureRenderModels();
        if (seq !== renderModeSeq) return;
        const r = await ctx.scene.startRaytrace();
        if (seq !== renderModeSeq) return; // uzytkownik przelaczyl tryb w trakcie rozgrzewki
        if (!r || !r.ok) {
          if (r && r.reason === 'cancelled') return;
          // S521: rozrozniaj brak WebGL2, utrate kontekstu (context lost) i blad pathtracera — wczesniej kazda porazka pokazywala mylny komunikat "wymaga WebGL 2".
          if (r && r.reason === 'no-webgl2') alert(ctx.i18n.t('raytrace.unsupported'));
          else if (r && r.reason === 'context-lost') alert(ctx.i18n.t('raytrace.contextLost'));
          else { if (r && r.reason === 'error') console.error('Raytrace start error:', r.error); alert(ctx.i18n.t('raytrace.failed')); }
          ctx.applyRenderUI('normal');
          return;
        }
      }
    }
  }

  ctx.renderModeApply = setRenderMode;

  // S261: reczny wybor trybu pamietany w localStorage (szanowany przy starcie, bez nadpisywania).
  function writeStoredRenderMode(v) { try { localStorage.setItem(ctx.perfAuto.RENDER_MODE_KEY, v); } catch (e) {} }
  function readStoredRenderMode() { try { return localStorage.getItem(ctx.perfAuto.RENDER_MODE_KEY) || ''; } catch (e) { return ''; } }
  function chooseRenderMode(mode) {
    if (mode === 'auto') {
      ctx.renderAutoChoice = true;
      writeStoredRenderMode('auto');
      const profile = ctx.perfAuto.detectPerfProfile(ctx.perfAuto.collectDeviceInfo(window));
      ctx.applyRenderUI(profile.weak ? 'fast' : 'normal');
      return;
    }
    ctx.renderAutoChoice = false;
    writeStoredRenderMode(mode);
    ctx.applyRenderUI(mode);
  }

  // S269: Warsztat — jedno okno z zakładkami; kafle wywołują dotychczasowe przyciski (te same handlery, bez duplikacji logiki).
  const WS_TABS = ['parts', 'cut', 'check', 'package'];
  let wsActiveTab = 'parts';
  try { const savedTab = localStorage.getItem('stolarz_workshop_tab'); if (WS_TABS.indexOf(savedTab) >= 0) wsActiveTab = savedTab; } catch (e) {}
  const wsSetTab = (tab) => {
    wsActiveTab = WS_TABS.indexOf(tab) >= 0 ? tab : 'parts';
    try { localStorage.setItem('stolarz_workshop_tab', wsActiveTab); } catch (e) {}
    const ov = ctx.$('overlay-workshop');
    if (!ov) return;
    ov.querySelectorAll('[data-ws-tab]').forEach((b) => {
      const on = b.dataset.wsTab === wsActiveTab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    ov.querySelectorAll('[data-ws-panel]').forEach((p) => p.classList.toggle('hidden', p.dataset.wsPanel !== wsActiveTab));
    const activeBtn = ov.querySelector('.ws-tab[data-ws-tab="' + wsActiveTab + '"]');
    if (activeBtn && activeBtn.scrollIntoView) {
      try { activeBtn.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { activeBtn.scrollIntoView(false); }
    }
  };
  const wsRefreshDrc = () => {
    let errors = 0, warnings = 0;
    try {
      const issues = ctx.drc.runDRC();
      (issues || []).forEach((it) => { if (it && it.kind === 'error') errors++; else warnings++; });
    } catch (e) {}
    const total = errors + warnings;
    const info = total ? ctx.i18n.t('ws.drcIssues').replace('{e}', errors).replace('{w}', warnings) : ctx.i18n.t('ws.drcOk');
    const badge = ctx.$('ws-drc-badge');
    if (badge) {
      badge.textContent = total ? String(total) : '✓';
      badge.className = 'ws-badge' + (total ? (errors ? ' err' : ' warn') : ' ok');
      badge.title = info;
    }
    const desc = ctx.$('ws-drc-desc');
    if (desc) desc.textContent = info;
  };
  const wsOpen = () => {
    if (ctx.$('file-menu')) ctx.closeFileMenu();
    const ov = ctx.$('overlay-workshop');
    if (!ov) return;
    wsSetTab(wsActiveTab);
    wsRefreshDrc();
    ov.classList.remove('hidden');
  };
  if (ctx.$('btn-workshop')) ctx.$('btn-workshop').onclick = wsOpen;
  const wsOverlay = ctx.$('overlay-workshop');
  if (wsOverlay) {
    wsOverlay.addEventListener('click', (e) => {
      const tb = e.target.closest && e.target.closest('[data-ws-tab]');
      if (tb) { wsSetTab(tb.dataset.wsTab); return; }
      const tile = e.target.closest && e.target.closest('[data-ws-open]');
      if (!tile) return;
      const targetId = tile.dataset.wsOpen;
      wsOverlay.classList.add('hidden');
      const btn = ctx.$(targetId);
      if (btn) btn.click();
    });
  }

  ctx.materialPicker.initMaterialPicker();
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => ctx.$(b.dataset.close).classList.add('hidden')));
  document.querySelectorAll('.overlay').forEach((o) => o.addEventListener('pointerdown', (e) => { if (e.target === o) o.classList.add('hidden'); }));

  const canvas = ctx.$('canvas');
  canvas.addEventListener('pointerdown', ctx.interaction.onPointerDown);
  window.addEventListener('pointermove', ctx.interaction.onPointerMove);
  window.addEventListener('pointerup', ctx.interaction.onPointerUp);
  canvas.addEventListener('dblclick', ctx.interaction.onDoubleClick);
  canvas.addEventListener('pointerleave', () => { if (ctx.scene.setHoverElement) ctx.scene.setHoverElement(null); });

  // Pasek kontekstowy zaznaczenia (unosi sie nad wybranym meblem)
  const selBarEl0 = ctx.$('sel-toolbar');
  if (selBarEl0) selBarEl0.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-selact]');
    if (!b) return;
    e.stopPropagation();
    const act = b.dataset.selact;
    if (act === 'dismiss') { dismissSelToolbar(); return; } // S509: X zamyka pasek nad obiektem (nie wraca do zmiany zaznaczenia)
    if (act === 'dup') ctx.duplicateSelected();
    else if (act === 'rot' || act === 'rotleft' || act === 'rotright') {
      const el0 = ctx.store.getEl(ctx.store.selectedId);
      if (el0) ctx.store.rotateYawByDeg(el0, act === 'rotleft' ? -90 : 90, { group: !!ctx.store.pickedGroup, label: ctx.i18n.t('p.rotUndo') });
    }
    else if (act === 'floor') { const r = ctx.runCommand('floor'); if (r) ctx.$('cmd-output').textContent = r; }
    else if (act === 'tech') ctx.openTechDraw();
    else if (act === 'detail') ctx.furnitureDetail.open();
    else if (act === ctx.userlibActions.SAVE_ACT) ctx.saveSelectionToUserLibrary();
    else if (act === 'conntoggle') {
      // S451: szybkie przełączenie typu zaznaczonego łącznika (konfirmat ↔ mimośród) jednym kliknięciem.
      const el0 = ctx.store.getEl(ctx.store.selectedId);
      if (el0 && isConnType(el0.type)) {
        const target = b.dataset.connTarget || nextConnectorType(el0.type);
        if (setConnectorType(el0, target, { undoLabel: ctx.i18n.t('c.undoType') })) {
          try { if (ctx.store.hooks && ctx.store.hooks.afterStateChange) ctx.store.hooks.afterStateChange(); } catch (err) {}
          try { if (ctx.store.hooks && ctx.store.hooks.draftSoon) ctx.store.hooks.draftSoon(); } catch (err) {}
        }
      }
    }
    else if (act === 'del') ctx.deleteSelected();
  });

  // S573: pasek operacji logicznych (CSG) — ten sam wynik co komenda bool (csgOps.runBoolean)
  const boolBarEl = ctx.$('bool-bar');
  if (boolBarEl) boolBarEl.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('button[data-bool]') : null;
    if (!b) return;
    e.stopPropagation();
    const res = csgOps.runBoolean(b.dataset.bool);
    if (res && res.ok) { try { if (ctx.store.hooks && ctx.store.hooks.afterStateChange) ctx.store.hooks.afterStateChange(); if (ctx.store.hooks && ctx.store.hooks.refreshProps) ctx.store.hooks.refreshProps(); } catch (err) {} }
    if (ctx.toastS195) ctx.toastS195(csgOps.boolResultText(res));
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const inField = tag === 'input' || tag === 'textarea' || tag === 'select';
    const inputType = (e.target.type || '').toLowerCase();
    const textEntry = tag === 'textarea' || (tag === 'input' && ['checkbox', 'radio', 'range', 'color', 'file', 'button', 'submit', 'reset'].indexOf(inputType) < 0);
    // S250: tryb chodzenia w Prezentacji — W/S = przod/tyl, Q/E = krok w bok, A/D i strzalki lewo/prawo = obrot, strzalki gora/dol = ruch, Shift = szybciej, C = kucnij/wstan, Esc/V = powrot do orbity.
    if ((ctx.store.workMode === 'presentation' || ctx.store.workMode === 'furniture') && ctx.scene.isWalking && ctx.scene.isWalking()) { // S581: chodzenie takze w Pokoju
      // S250b: w chodzeniu klawisze ruchu dzialaja takze, gdy fokus zostal na suwaku/select z panelu swiatla (wczesniej inField blokowalo WASD po przeliczeniu swiatla). Blokujemy tylko widoczne pola tekstowe; ukryte pole (np. textarea zamknietego feedbacku) traktujemy jak brak fokusu.
      const tgt = e.target;
      const hiddenField = !!(tgt && tgt.closest && tgt.closest('.hidden, [aria-hidden="true"]'));
      if (textEntry && !hiddenField) return;
      if (hiddenField && tgt && typeof tgt.blur === 'function') { try { tgt.blur(); } catch (err) {} }
      // S301: Tizen daje strzalki z key="Unidentified" i keyCode 37..40 — normalizujemy do e.code.
      const wcode = ctx.walkEventCode(e);
      if (wcode === 'Escape' || wcode === 'KeyV') { e.preventDefault(); if (window.__presNavSet) window.__presNavSet('orbit'); return; }
      if (wcode === 'KeyC') {
        e.preventDefault();
        if (!e.repeat) { if (ctx.scene.walkToggleCrouch) ctx.scene.walkToggleCrouch(); if (window.__syncWalkCrouch) window.__syncWalkCrouch(); }
        return;
      }
      if (wcode === 'Enter') { e.preventDefault(); if (!e.repeat && ctx.scene.walkInteract) ctx.scene.walkInteract(); return; }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(wcode)) {
        e.preventDefault(); ctx.scene.setKey(wcode, true); return;
      }
      if (wcode === 'Space') { e.preventDefault(); return; }
    }
    // Ctrl+K — linia komend
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); if (ctx.profiles.currentProfile().commandLine === false) return; const cb = ctx.$('cmd-bar'); if (cb) cb.classList.remove('hidden'); const ci = ctx.$('cmd-input'); if (ci) ci.focus(); return; }
    if (e.key === 'Escape') {
      // S567: Esc zamyka arkusz „Wiecej” i hub „Co dodajemy?” (zdejmuje tez more-open, ktore chowalo nawigacje Prezentacji)
      const mmSheet = ctx.$('mobile-more'); if (mmSheet && !mmSheet.classList.contains('hidden')) { mmSheet.classList.add('hidden'); mmSheet.setAttribute('aria-hidden', 'true'); document.body.classList.remove('more-open'); return; }
      const ahSheet = ctx.$('add-hub'); if (ahSheet && !ahSheet.classList.contains('hidden')) { ahSheet.classList.add('hidden'); ahSheet.setAttribute('aria-hidden', 'true'); document.body.classList.remove('add-hub-open'); return; }
      // S185: Esc konczy narzedzie przed odznaczeniem mebla.
      if (ctx.store.tool === 'measure' || ctx.store.tool === 'pencil') { ctx.interaction.clearMeasure(); ctx.setToolUI('move'); return; }
      if (ctx.store.tool === 'guide') { ctx.interaction.cancelGuide(); ctx.setToolUI('move'); return; } if (ctx.store.tool === 'line') { ctx.interaction.cancelLine(); ctx.setToolUI('move'); return; }
      if (document.body.classList.contains('cinema') && window.__toggleCinema) { window.__toggleCinema(false); return; }
      if (document.querySelector('#left.open, #right.open')) { ctx.closePanels(); return; }
      const ov = Array.prototype.slice.call(document.querySelectorAll('.overlay')).filter((o) => !o.classList.contains('hidden'));
      if (ov.length) { ov[ov.length - 1].classList.add('hidden'); return; } const eh = ctx.$('empty-hint'); if (eh && !ctx.store.emptyHintDismissed && eh.style.display !== 'none' && ctx.store.state && ctx.store.state.elements && ctx.store.state.elements.length === 0) { ctx.store.dismissEmptyHint(); eh.style.display = 'none'; return; }
      // S406: Esc w Meblu odznacza element (mebelView.leaveMode()).
      if (ctx.store.workMode === 'construction' && (ctx.store.selectedId || (ctx.store.multiSelect && ctx.store.multiSelect.length))) {
        ctx.store.setSelectedId(null);
        ctx.store.setMultiSelect([]);
        ctx.store.setPickedGroup(false);
        ctx.scene.setSelected(null);
        ctx.mebelView.leaveMode();
        if (ctx.store.hooks.refreshProps) ctx.store.hooks.refreshProps();
        return;
      } if (ctx.interaction.clearGuideSelection && ctx.interaction.clearGuideSelection()) { e.preventDefault(); return; } // S424: Esc odznacza linie pomocnicza
      const cmdBarEl = ctx.$('cmd-bar'); if (cmdBarEl && !cmdBarEl.classList.contains('hidden')) { cmdBarEl.classList.add('hidden'); return; } // S564: Esc zamyka linie komend
    }
    // S250: V w Prezentacji przelacza Orbita <-> Chodzenie (skrot dla desktopu).
    if (!inField && (ctx.store.workMode === 'presentation' || ctx.store.workMode === 'furniture') && e.code === 'KeyV' && !e.ctrlKey && !e.metaKey && !e.altKey) { // S581: V takze w Pokoju
      e.preventDefault(); if (window.__presNavSet) window.__presNavSet(ctx.scene.isWalking() ? 'orbit' : 'walk'); return;
    }
    // S195: read-only — tylko kamera i widok, bez edycji/skrotów.
    if (ctx.store.isReadOnly && ctx.store.isReadOnly()) {
      if (inField) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) { ctx.scene.setKey(e.code, true); return; }
      if (e.code === 'Space') { e.preventDefault(); ctx.scene.jump(); return; }
      if (e.code === 'KeyF') { e.preventDefault(); ctx.scene.frameRoom(); return; }
      if (e.code === 'KeyH') { e.preventDefault(); if (window.__toggleCinema) window.__toggleCinema(); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (document.querySelector('.overlay:not(.hidden)')) return; e.preventDefault(); ctx.scene.rotateViewStep(e.key === 'ArrowLeft' ? -1 : 1); return; }
      return;
    }
    const keyLower = String(e.key || '').toLowerCase();
    const undoKey = (e.ctrlKey || e.metaKey) && !e.altKey && keyLower === 'z' && !e.shiftKey;
    const redoKey = (e.ctrlKey || e.metaKey) && !e.altKey && (keyLower === 'y' || (keyLower === 'z' && e.shiftKey));
    if (inField) {
      // W polach wyboru/suwakach zmiana jest zatwierdzana od razu, wiec cofnij/ponow dziala mimo fokusu. W polach tekstowych/numerycznych oddajemy Ctrl+Z natywnemu cofaniu wpisywania.
      if (!textEntry && (undoKey || redoKey)) { e.preventDefault(); if (redoKey) ctx.store.redo(); else ctx.appUndo(); }
      return;
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const modeByKey = { Digit1: 'plan', Digit2: 'construction', Digit3: 'furniture', Digit4: 'presentation' };
      if (modeByKey[e.code]) { e.preventDefault(); const m = modeByKey[e.code]; if ((ctx.profiles.currentProfile().modes || []).indexOf(m) < 0) return; ctx.applyWorkMode(m); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (ctx.store.workMode === 'plan') return;
        if (document.querySelector('.overlay:not(.hidden)')) return;
        e.preventDefault();
        ctx.scene.rotateViewStep(e.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
      if (ctx.store.tool === 'measure' && e.code === 'KeyA' && !e.shiftKey) { e.preventDefault(); if (ctx.interaction.toggleMeasureMode) ctx.interaction.toggleMeasureMode(); return; } // S356: Metr — kąt/odległość
      if (ctx.store.workMode === 'construction') {
        if (e.code === 'KeyR' && e.shiftKey) { e.preventDefault(); ctx.interaction.rotateSelected('z'); return; } // S356: Shift+R = szybki obrót 90°
        const toolByKey = { KeyV: 'move', KeyX: 'resize', KeyR: 'rotate', KeyP: 'pencil', KeyM: 'measure' };
        if (e.code === 'KeyL' && !e.shiftKey) { e.preventDefault(); ctx.setToolUI('line'); return; } if (e.code === 'KeyP' && !e.shiftKey) { e.preventDefault(); ctx.setToolUI('pushpull'); return; } if (e.code === 'KeyO' && !e.shiftKey) { e.preventDefault(); ctx.setToolUI('pencil'); return; } if (toolByKey[e.code]) { e.preventDefault(); ctx.setToolUI(toolByKey[e.code]); return; }
        if (e.code === 'KeyG' && !e.shiftKey) { e.preventDefault(); ctx.setToolUI('guide'); return; }
      }
      if (e.code === 'KeyK') { e.preventDefault(); const b = ctx.$('btn-edges'); if (b) b.click(); return; }
      if (e.code === 'KeyB') { e.preventDefault(); const b = ctx.$('btn-bw'); if (b) b.click(); return; }
      if (e.code === 'KeyC') { e.preventDefault(); const b = ctx.$('collision-label'); if (b) b.click(); return; }
      if (e.code === 'KeyG' && (e.shiftKey || ctx.store.workMode !== 'construction')) { e.preventDefault(); const order = ['1', '10', '100', '0']; const cur = String(ctx.store.gridSize); const i = order.indexOf(cur); ctx.applyGridUI(order[(i + 1) % order.length]); return; }
      if (e.code === 'KeyF') { e.preventDefault(); if (!e.shiftKey && (ctx.store.workMode === 'construction' || ctx.store.workMode === 'furniture')) { ctx.setToolUI('offset'); return; } ctx.scene.frameRoom(); return; } // S359: F = Offset (Mebel/Pokój), Shift+F = kadr
      if (e.code === 'KeyH' && ctx.store.workMode === 'presentation') { e.preventDefault(); if (window.__toggleCinema) window.__toggleCinema(); return; }
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) { ctx.scene.setKey(e.code, true); }
    if (e.code === 'Space') { e.preventDefault(); ctx.scene.jump(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) ctx.store.redo(); else ctx.appUndo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); ctx.store.redo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); ctx.api.saveProject(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); ctx.selectAll(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') { e.preventDefault(); ctx.copySelection(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') { e.preventDefault(); ctx.pasteSelectionAction(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (ctx.interaction.deleteSelectedGuide && ctx.interaction.deleteSelectedGuide()) return; if (ctx.store.tool === 'guide' || ctx.store.tool === 'pencil' || ctx.store.tool === 'line' || ctx.store.tool === 'pushpull') return; ctx.deleteSelected(); } // S424: narzedzia nie usuwaja elementow
    else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); ctx.interaction.rotateSelected(e.shiftKey ? 'y' : 'z'); }
  });
  window.addEventListener('keyup', (e) => {
    const wcode = ctx.walkEventCode(e);
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(wcode)) { ctx.scene.setKey(wcode, false); }
  });
  // S301: zgubiony focus (pilot/TV) nie zostawia wcisnietego klawisza ruchu.
  window.addEventListener('blur', () => {
    ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].forEach((c) => ctx.scene.setKey(c, false));
  });

  const pnEl = ctx.$('project-name');
  if (pnEl) {
    // S245: tapniecie nazwy projektu rozszerza pole do pelnej edycji (reszta paska chowa sie na czas pisania).
    pnEl.addEventListener('focus', () => { const tb = ctx.$('topbar'); if (tb) tb.classList.add('name-editing'); });
    pnEl.addEventListener('blur', () => { const tb = ctx.$('topbar'); if (tb) tb.classList.remove('name-editing'); });
  }
  ctx.$('project-name').oninput = (e) => {
    if (ctx.store.isReadOnly && ctx.store.isReadOnly()) return;
    ctx.store.state.name = e.target.value;
    if (ctx.store.state.versioning) ctx.versioning.noteEdit(ctx.store.state);
  };
  window.addEventListener('resize', ctx.scene.updateSize);
  ctx.initAiAssistant();
  ctx.bindPhotoQuote && ctx.bindPhotoQuote();
  ctx.bindAiDesigner && ctx.bindAiDesigner();
  ctx.orderForm.initOrderForm({
    getProject: () => ctx.store.serializeProject(),
    getLang: () => ctx.i18n.getLang()
  });
  window.__runCommandAsync = ctx.runCommandAsync;
  const showToast = (msg) => {
    const t = ctx.$('toast'); if (!t) return;
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(showToast._t); showToast._t = setTimeout(() => t.classList.add('hidden'), 2400);
  };
  ctx.appToast = showToast;
  // S261: autodetekcja wydajnosci na starcie - slaby telefon od razu w trybie Szybkim (S211). Reczny wybor z localStorage ma priorytet; mocne urzadzenie zostaje w domyslnym Normalnym.
  const applyAutoStartup = () => {
    const stored = readStoredRenderMode();
    const profile = ctx.perfAuto.detectPerfProfile(ctx.perfAuto.collectDeviceInfo(window));
    const pick = ctx.perfAuto.pickStartupRenderMode({ storedMode: stored, profile });
    if (pick.manual) {
      ctx.renderAutoChoice = false;
      ctx.applyRenderUI(pick.mode);
      return;
    }
    ctx.renderAutoChoice = true;
    if (pick.mode === 'fast') {
      ctx.applyRenderUI('fast');
      showToast(ctx.i18n.t('render.autoFastToast'));
      return;
    }
    ctx.applyRenderUI('normal', { skipApply: true }); // domyslny stan sceny to Normalny - bez zbednego withLightBusy
    // Krotki pomiar pierwszych klatek: wolne klatki (>~45 ms) -> automatycznie tryb Szybki.
    const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : null;
    if (!raf) return;
    ctx.perfAuto.measureFrameTime({ frames: ctx.perfAuto.MEASURE_FRAMES, raf }).then((avg) => {
      if (avg == null || !(avg > ctx.perfAuto.SLOW_FRAME_MS)) return;
      const cur = readStoredRenderMode();
      if (cur && cur !== 'auto') return; // uzytkownik wybral tryb recznie w trakcie pomiaru
      if (!ctx.renderAutoChoice) return;
      if (ctx.scene.isVrMode && ctx.scene.isVrMode()) return; // S462: w VR/AR obowiązuje wygląd Prezentacji (AgX/studio env) — nie przełączaj na Szybki
      ctx.applyRenderUI('fast');
      showToast(ctx.i18n.t('render.autoFastToast'));
    }).catch(() => {});
  };
  applyAutoStartup();
  // S251: pelny ekran (mobile + desktop) i straznik przycisku Wstecz (Android/iOS PWA).
  const fsController = ctx.navBack.createFullscreenController({
    win: window,
    doc: document,
    el: document.documentElement,
    gestureTarget: ctx.$('canvas') || document,
    onHint: (msg) => showToast(msg),
    onState: (on) => {
      document.body.classList.toggle('fullscreen-active', !!on);
      const lbl = ctx.$('btn-fullscreen-lbl');
      if (lbl) lbl.textContent = ctx.i18n.t(on ? 'fs.exit' : 'fs.label');
      const lbl2 = ctx.$('btn-fullscreen-intro-lbl');
      if (lbl2) lbl2.textContent = ctx.i18n.t(on ? 'fs.exit' : 'fs.label');
      ['btn-fullscreen', 'btn-fullscreen-intro'].forEach((id) => { const b = ctx.$(id); if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    }
  });
  fsController.bind(ctx.$('btn-fullscreen'));
  fsController.bind(ctx.$('btn-fullscreen-intro'));
  if (ctx.$('btn-fullscreen')) ctx.$('btn-fullscreen').addEventListener('click', () => { try { ctx.closeMobileMore(); } catch (e) {} });
  fsController.restore();

  const backGuard = ctx.navBack.createBackGuard({
    win: window,
    history: window.history,
    location: window.location,
    onToast: (msg) => showToast(msg),
    toastMessage: ctx.i18n.t('fs.backHint')
  });
  // Rejestr warstw od najnizszej do najwyzszej — closeTopLayer zamyka od konca (gore stosu).
  backGuard.registerLayer({
    name: 'presentation-mode',
    open: () => ctx.store.workMode === 'presentation' && !(ctx.store.isReadOnly && ctx.store.isReadOnly()),
    close: () => { ctx.applyWorkMode('furniture'); return true; }
  });
  backGuard.registerLayer({
    name: 'cinema',
    open: () => document.body.classList.contains('cinema'),
    close: () => { if (window.__toggleCinema) window.__toggleCinema(false); else document.body.classList.remove('cinema'); return true; }
  });
  backGuard.registerLayer({
    name: 'side-panels',
    open: () => !!document.querySelector('#left.open, #right.open'),
    close: () => { ctx.closePanels(); return true; }
  });
  backGuard.registerLayer({
    name: 'ctx-menu',
    open: () => { const m = ctx.$('ctx-menu'); return !!m && !m.classList.contains('hidden'); },
    close: () => { ctx.hideCtxMenu(); return true; }
  });
  backGuard.registerLayer({
    name: 'file-menu',
    open: () => { const m = ctx.$('file-menu'); return !!m && !m.classList.contains('hidden'); },
    close: () => { ctx.closeFileMenu(); return true; }
  });
  backGuard.registerLayer({
    name: 'mobile-more',
    open: () => !!ctx.mobileMore && !ctx.mobileMore.classList.contains('hidden'),
    close: () => { ctx.closeMobileMore(); return true; }
  });
  backGuard.registerLayer({
    name: 'active-tool',
    open: () => ctx.store.tool === 'measure' || ctx.store.tool === 'pencil' || ctx.store.tool === 'guide' || ctx.store.tool === 'rotate',
    close: () => { ctx.interaction.clearMeasure(); ctx.setToolUI('move'); return true; }
  });
  backGuard.registerLayer({
    name: 'overlays',
    open: () => Array.prototype.some.call(document.querySelectorAll('.overlay'), (o) => !o.classList.contains('hidden')),
    close: () => {
      const vis = Array.prototype.filter.call(document.querySelectorAll('.overlay'), (o) => !o.classList.contains('hidden'));
      if (!vis.length) return false;
      vis[vis.length - 1].classList.add('hidden');
      return true;
    }
  });
  backGuard.start();
  // S500: ?stats=1 — lekki HUD FPS/draw calls/triangles (tylko z flagą; normalny tryb bez zmian)
  try {
    const statsOn = typeof location !== 'undefined' && new URLSearchParams(location.search).get('stats') === '1';
    if (statsOn && typeof document !== 'undefined' && document.body) {
      const box = document.createElement('div');
      box.id = 'perf-stats-hud';
      box.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:9999;background:rgba(10,12,16,.78);color:#eef1f4;font:12px/1.35 monospace;padding:6px 8px;border-radius:6px;pointer-events:none;white-space:pre;';
      document.body.appendChild(box);
      let frames = 0, t0 = performance.now();
      const info = () => { try { const R = ctx.scene.renderer; if (!R || !R.info || !R.info.render) return ''; const i = R.info.render; return 'calls ' + i.calls + ' · tris ' + i.triangles; } catch (e) { return ''; } };
      const tick = () => {
        frames++;
        const now = performance.now();
        if (now - t0 >= 500) {
          box.textContent = 'FPS ' + Math.round((frames * 1000) / (now - t0)) + ' · ' + info();
          frames = 0; t0 = now;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  } catch (e) {}
  return { xrayConnSel, chkGuides, rtCompiledFlag, renderModeSeq, setRenderMode, writeStoredRenderMode, readStoredRenderMode, chooseRenderMode, WS_TABS, wsActiveTab, wsSetTab, wsRefreshDrc, wsOpen, wsOverlay, canvas, selBarEl0, pnEl, showToast, applyAutoStartup, fsController, backGuard };
}
