// S145: widoczność sekcji lewego panelu zależna od trybu pracy
// (plan = Rzut, construction = Mebel, furniture = Pokój, presentation = Prezentacja).
// S406: tryb Mebel po zaznaczeniu izoluje mebel (cała grupa / luźne elementy bez groupId) — bez kadrowania kamery.
// Moduł czysty (bez DOM/THREE) — używany przez app.js i testy.

// S184: kolejność w index.html: Szablony (z zakładką Dekoracje) pierwsze, Materiały na końcu.
// Dekoracje nie mają osobnej sekcji — przycisk jest w zakładce sec-templates.
export const PANEL_SECTIONS = [
  'sec-templates', 'sec-elements', 'sec-hardware', 'sec-room', 'sec-sun', 'sec-lamps', 'sec-shots', 'sec-materials'
];

export const MODE_SECTIONS = {
  // S677: każdy tryb ma WŁASNY zestaw sekcji lewego panelu (zasada „każdy tryb ma swoje ustawienia”):
  // Prezentacja — Światło/ujęcia: Słońce, Lampki, Ujęcia.
  presentation: ['sec-sun', 'sec-lamps', 'sec-shots'],
  // Pokój — wszystkie sekcje (wymiary pomieszczenia W×H×G, światło, elementy, materiały).
  furniture: PANEL_SECTIONS.slice(),
  // Mebel — tylko to, co dotyczy mebla: Elementy, Okucia, Materiały (+ Szablony/Dodaj); bez Pomieszczenia i Światła.
  construction: ['sec-elements', 'sec-hardware'],
  // Rzut — Pomieszczenie (W×H×G + Ściany, Otwory, Wygląd) oraz Ujęcia (widok).
  plan: ['sec-room', 'sec-shots']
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

// S342 (zachowane): pełna lista elementów (bez izolacji).
export function mebelVisibleIds(elements) {
  const els = Array.isArray(elements) ? elements : [];
  return els.map((e) => e && e.id).filter(Boolean);
}

// S406: jakie elementy pokazać w Meblu po zaznaczeniu.
// selection = { selectedId, multiSelect, pickedGroup }. Zasady:
//  - seed = multiSelect (jeśli niepuste) albo selectedId;
//  - element z groupId → cała jego grupa; element bez groupId → wszystkie luźne elementy bez groupId (żeby po dodaniu płyty nie znikały pozostałe);
//  - multiSelect → suma; brak zaznaczenia → [] (widać wszystko).
export function mebelIsolationIds(selection, elements) {
  const els = Array.isArray(elements) ? elements : [];
  const sel = selection || {};
  const seed = (Array.isArray(sel.multiSelect) && sel.multiSelect.length)
    ? sel.multiSelect.slice()
    : (sel.selectedId ? [sel.selectedId] : []);
  if (!seed.length) return [];
  const byId = new Map();
  const loose = [];
  els.forEach((e) => {
    if (!e || !e.id) return;
    byId.set(e.id, e);
    if (!e.groupId) loose.push(e.id);
  });
  const out = new Set();
  seed.forEach((id) => {
    const el = byId.get(id);
    if (!el) return;
    if (el.groupId) {
      els.forEach((x) => { if (x && x.id && x.groupId === el.groupId) out.add(x.id); });
    } else {
      loose.forEach((lid) => out.add(lid));
    }
  });
  return Array.from(out);
}

// S406: kontroler widoczności trybu Mebel.
// Zaznaczenie: izoluje mebel (scene.isolateElements(ids, {helpers:false})), bez frameElements / kamery.
// Brak zaznaczenia / Esc → clearIsolation (pokój wraca). Wejście/wyjście z trybu i reapply po AR/VR.
export function createMebelView(opts) {
  const o = opts || {};
  const sceneApi = o.scene || {};
  const getElements = o.getElements || (() => []);
  const getMode = o.getMode || (() => 'construction');
  const getSelection = o.getSelection || (() => ({ selectedId: null, multiSelect: [], pickedGroup: false }));
  let entered = false;
  let activeIds = [];

  function sync() {
    if (getMode() !== 'construction') return { ok: false, reason: 'not-mebel', isolated: false, visibleIds: [] };
    const ids = mebelIsolationIds(getSelection(), getElements());
    if (ids.length) {
      activeIds = ids.slice();
      if (sceneApi.isolateElements) sceneApi.isolateElements(ids, { helpers: false });
      return { ok: true, isolated: true, visibleIds: ids.slice() };
    }
    activeIds = [];
    if (sceneApi.clearIsolation) sceneApi.clearIsolation();
    return { ok: true, isolated: false, visibleIds: [] };
  }

  return {
    enterMode() {
      if (getMode() !== 'construction') return { ok: false, reason: 'not-mebel', isolated: false, visibleIds: [] };
      entered = true;
      return sync();
    },
    leaveMode() {
      const was = entered;
      entered = false;
      activeIds = [];
      if (!was) return false;
      try { if (sceneApi.clearIsolation) sceneApi.clearIsolation(); } catch (e) {}
      return true;
    },
    // Zmiana zaznaczenia w Meblu: izoluj wybrany mebel albo (brak zaznaczenia) zdejmij izolację. Kamera nietknięta.
    syncSelection() { return sync(); },
    // Po AR/VR (buildScene przebudowuje grupy): RE-izoluj aktywny mebel (nie czyść).
    reapply() {
      if (getMode() !== 'construction') return false;
      sync();
      return true;
    },
    isActive() { return activeIds.length > 0; },
    activeIds() { return activeIds.slice(); }
  };
}
