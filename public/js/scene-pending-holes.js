// S130/S284: otwory wiercone (CSG) w płytach liczone leniwie — kolejka przeniesiona z scene.js.
export function createPendingPanelHoles(deps) {
  const { elementGroups, panelHolesGeometry, markShadowsDirty, raytrace } = deps;
  const pendingPanelHoles = new Map(); // el.id -> { mesh, el, gen }
  let panelHolesGen = 0;
  let panelHolesTimer = null;
  function registerPendingPanelHoles(mesh, el) {
    pendingPanelHoles.set(el.id, { mesh, el, gen: panelHolesGen });
    schedulePanelHoleUpgrade(300);
  }
  function schedulePanelHoleUpgrade(delay) {
    if (panelHolesTimer != null || typeof setTimeout !== 'function') return;
    // Po pierwszym malowaniu (spinner/klatka z szafkami) — kolejne płyty po jednej na zadanie,
    // żeby nie blokować timera UI (rAF-łańcuch z ciężkim CSG głodzi timery przeglądarki).
    panelHolesTimer = setTimeout(processPendingPanelHoles, delay == null ? 16 : delay);
  }
  function processPendingPanelHoles() {
    panelHolesTimer = null;
    const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    const t0 = now();
    let done = 0;
    while (pendingPanelHoles.size) {
      const first = pendingPanelHoles.entries().next().value;
      pendingPanelHoles.delete(first[0]);
      const job = first[1];
      if (job.gen !== panelHolesGen) continue;
      const grp = elementGroups.get(job.el.id);
      if (!grp || job.mesh.parent !== grp) continue;
      const baseGeom = job.mesh.geometry;
      if (!baseGeom || !baseGeom.userData || !baseGeom.userData.pendingPanelHoles) continue;
      try {
        const nextGeom = panelHolesGeometry(job.el, baseGeom);
        if (nextGeom && nextGeom !== baseGeom) {
          job.mesh.geometry = nextGeom;
          delete nextGeom.userData.pendingPanelHoles;
          markShadowsDirty();
          raytrace.markDirty();
        }
      } catch (e) {}
      done++;
      if (done >= 1 && now() - t0 > 6) break; // co najmniej jedna płyta na zadanie, potem oddaj wątek UI
    }
    if (pendingPanelHoles.size) schedulePanelHoleUpgrade(16);
  }
  return {
    register: registerPendingPanelHoles,
    schedule: schedulePanelHoleUpgrade,
    bumpGen() { panelHolesGen++; },
    clear() { pendingPanelHoles.clear(); },
    count() { return pendingPanelHoles.size; }
  };
}
