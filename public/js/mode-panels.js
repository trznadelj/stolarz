// S145: widoczność sekcji lewego panelu zależna od trybu pracy
// (plan = Rzut, construction = Mebel, furniture = Pokój, presentation = Prezentacja)
// oraz izolacja zaznaczonego mebla w trybie Mebel (store.workMode === 'construction').
// Moduł czysty (bez DOM/THREE) — używany przez app.js i testy.

// S184: kolejność w index.html: Szablony (z zakładką Dekoracje) pierwsze, Materiały na końcu.
// Dekoracje nie mają osobnej sekcji — przycisk jest w zakładce sec-templates.
export const PANEL_SECTIONS = [
  'sec-templates', 'sec-elements', 'sec-hardware', 'sec-room', 'sec-sun', 'sec-lamps', 'sec-shots', 'sec-controls', 'sec-materials'
];

export const MODE_SECTIONS = {
  // S192: Prezentacja: Słońce, Lampki, Ujęcia (sekcja "Dodaj" tylko w Pokoju).
  presentation: ['sec-sun', 'sec-lamps', 'sec-shots'],
  // S192: Pokój (workMode 'furniture'): tylko Dodaj + Sterowanie (Lampki i Materiały ukryte w Pokoju).
  furniture: ['sec-templates', 'sec-controls'],
  // S192: Mebel (workMode 'construction'): budowa mebla — bez Pomieszczenia i bez sekcji "Dodaj" (tylko Pokój), Materiały na końcu.
  construction: ['sec-elements', 'sec-hardware', 'sec-controls', 'sec-materials'],
  // Rzut: tylko Pomieszczenie (szablony, widok i obrót kamery są zbędne w rzucie 2D).
  plan: ['sec-room']
};

// Sekcje widoczne w danym trybie. Profil (profiles.js) może nadpisać listę przez profile.sections[mode].
export function visibleSections(mode, profile) {
  const custom = profile && profile.sections && Array.isArray(profile.sections[mode]) ? profile.sections[mode] : null;
  const list = custom || MODE_SECTIONS[mode] || MODE_SECTIONS.construction;
  return list.slice();
}

export function sectionVisible(mode, id, profile) {
  return visibleSections(mode, profile).indexOf(id) >= 0;
}

// Ids do izolacji w trybie Mebel (S150): zawsze cały mebel (grupa groupId), niezależnie od pickedGroup/multiSelect;
// elementy bez groupId osobno. multiSelect zwraca sumę grup/elementów.
export function mebelIsolationIds(selection, elements) {
  const sel = selection || {};
  const els = Array.isArray(elements) ? elements : [];
  const byId = new Map(els.map((e) => [e.id, e]));
  let seed = [];
  if (Array.isArray(sel.multiSelect) && sel.multiSelect.length) seed = sel.multiSelect.slice();
  else if (sel.selectedId) seed = [sel.selectedId];
  else return [];
  if (sel.selectedId && seed.indexOf(sel.selectedId) < 0) seed.push(sel.selectedId);
  const out = new Set();
  seed.forEach((id) => {
    const el = byId.get(id);
    if (!el) return;
    if (el.groupId) {
      els.forEach((x) => { if (x.groupId === el.groupId) out.add(x.id); });
    } else out.add(id);
  });
  return Array.from(out);
}

function sameIds(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((x) => set.has(x));
}

// Kontroler izolacji mebla w trybie Mebel — wstrzykiwane zależności (scene/store) ułatwiają testy.
export function createMebelIsolation(opts) {
  const o = opts || {};
  const sceneApi = o.scene || {};
  const getSelection = o.getSelection || (() => ({ selectedId: null, multiSelect: [], pickedGroup: false }));
  const getElements = o.getElements || (() => []);
  const getMode = o.getMode || (() => 'construction');
  const onNoSelection = typeof o.onNoSelection === 'function' ? o.onNoSelection : () => {};

  let activeIds = null;
  let savedCam = null;

  const currentIds = () => mebelIsolationIds(getSelection(), getElements());

  function restoreVisibility(restoreCam) {
    if (!activeIds) {
      if (restoreCam) savedCam = null;
      return false;
    }
    try { if (sceneApi.clearIsolation) sceneApi.clearIsolation(); } catch (e) {}
    activeIds = null;
    if (restoreCam) {
      if (savedCam && sceneApi.setCamState) { try { sceneApi.setCamState(savedCam); } catch (e) {} }
      savedCam = null;
    }
    return true;
  }

  function isolate(ids, force) {
    if (activeIds && sameIds(activeIds, ids) && !force) return { ok: true, same: true, ids: activeIds.slice() };
    if (activeIds) restoreVisibility(false);
    if (!savedCam) {
      try { savedCam = sceneApi.getCamState ? sceneApi.getCamState() : null; } catch (e) { savedCam = null; }
    }
    try { if (sceneApi.isolateElements) sceneApi.isolateElements(ids); } catch (e) {}
    try { if (sceneApi.frameElements) sceneApi.frameElements(ids); } catch (e) {}
    activeIds = ids.slice();
    return { ok: true, same: false, ids: activeIds.slice() };
  }

  return {
    // Wejście w tryb Mebel (z innego trybu): izoluj zaznaczony mebel/grupę albo pokaż podpowiedź.
    // silent=true (start aplikacji) — nie pokazuj podpowiedzi, gdy nic nie wybrano.
    enterMode(silent) {
      if (getMode() !== 'construction') return { ok: false, reason: 'not-mebel', ids: [] };
      const ids = currentIds();
      if (!ids.length) {
        restoreVisibility(true);
        if (!silent) { try { onNoSelection(); } catch (e) {} }
        return { ok: false, reason: 'no-selection', ids: [] };
      }
      return isolate(ids, false);
    },
    // Wyjście z trybu Mebel: przywróć widoczność (clearIsolation) i poprzedni widok kamery.
    leaveMode() {
      return restoreVisibility(true);
    },
    // Zmiana zaznaczenia w trybie Mebel: izoluj nowy mebel; brak zaznaczenia -> przywróć wszystko.
    syncSelection() {
      if (getMode() !== 'construction') return { ok: false, reason: 'not-mebel', ids: [] };
      const ids = currentIds();
      if (!ids.length) {
        restoreVisibility(true);
        return { ok: false, reason: 'no-selection', ids: [] };
      }
      return isolate(ids, false);
    },
    // Po AR/VR (buildScene przebudowuje grupy) — ponownie nałóż izolację na aktywne ids.
    reapply() {
      if (!activeIds || !activeIds.length || getMode() !== 'construction') return false;
      const ids = activeIds.slice();
      try { if (sceneApi.clearIsolation) sceneApi.clearIsolation(); } catch (e) {}
      activeIds = null;
      try { if (sceneApi.isolateElements) sceneApi.isolateElements(ids); } catch (e) {}
      try { if (sceneApi.frameElements) sceneApi.frameElements(ids); } catch (e) {}
      activeIds = ids;
      return true;
    },
    isActive() { return !!(activeIds && activeIds.length); },
    ids() { return activeIds ? activeIds.slice() : []; }
  };
}
