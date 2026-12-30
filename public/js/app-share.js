// S440: wyciete z public/app.js (bindEvents, linie 4712-4894) — linki demo/share/backguard (bindEvents).
// Kod przeniesiony bez zmian logiki; zaleznosci z app.js przez ctx (gettery/settery).
import { applyStartCamera, roomDims } from './shot-library.js'; // S501: ?demo= startuje z hero 28–35 mm (kuchnie demo)
export function bindShare(ctx) {
  const copyToClipboard = async (text) => {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; } } catch (e) {}
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  };
  if (ctx.$('btn-demo-link')) ctx.$('btn-demo-link').onclick = async () => {
    if (!ctx.activeDemoSlug) { ctx.showToast(ctx.i18n.t('demo.noExample')); return; }
    const url = ctx.buildDemoUrl(location.origin + location.pathname, ctx.activeDemoSlug, ctx.store.workMode);
    const ok = await copyToClipboard(url);
    ctx.showToast(ctx.i18n.t(ok ? 'demo.copied' : 'demo.copyFailed'));
  };
  // Deep link: ?demo=<slug>&mode=<prezentacja|konstrukcja|ustawianie|rzut>&view=<persp|iso|quad|top|front|side>
  const applyDemoRequest = (req) => {
    if (ctx.TV_MODE) return false; // S529: w tv-mode nie auto-startujemy sceny 3D (TV startuje z ekranu wyboru)
    if (!req || !req.target) return false;
    const target = req.target;
    if (target.kind === 'preset') ctx.loadSampleRoom(target.name);
    else if (target.kind === 'parter') ctx.loadParterSample();
    else if (target.kind === 'mieszkanie' && typeof ctx.loadMieszkanieSample === 'function') ctx.loadMieszkanieSample();
    else if (target.kind === 'kuchnia-szawlowa' && typeof ctx.loadKuchniaSzawlowaSample === 'function') ctx.loadKuchniaSzawlowaSample(); // S244 // S241 TYMCZASOWY PRZYKŁAD
    else if (target.kind === 'kuchnia-wow' && typeof ctx.loadKuchniaWowSample === 'function') ctx.loadKuchniaWowSample(); else if (ctx.refKitchens.isRefKitchenKind(target.kind)) ctx.loadRefKitchenSample(target.kind); // S372/S442
    ctx.applyWorkMode(req.mode);
    if (req.view) ctx.applyViewUI(req.view);
    ctx.scene.frameRoom();
    // S501: kuchnie demo (WOW/refy/U/szałwiowa) startują z hero 28–35 mm eye-level, nie z cutaway frameRoom
    applyStartCamera(ctx.scene, ctx.store.state.name, roomDims(ctx.store.room));
    try { import('./lightmaps-loader.js').then((m) => { m.resetDemoLightmaps(); return m.applyDemoLightmaps(req.slug, target); }).catch(() => {}); } catch (e) {} // S661: lightmapy dzień/noc pokoi demo (index.json)
    document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
    if (req.mode === 'presentation' && window.__toggleCinema) window.__toggleCinema(true);
    return true;
  };
  const demoReq = ctx.parseDemoParams(location.search, ctx.ROOM_PRESETS);
  if (demoReq && demoReq.target) applyDemoRequest(demoReq);
  // S300: API dla przycisku „Sprawdź” w „Moje uwagi” (js/feedback-view.js) — odtworzenie widoku z uwagi.
  window.__stolarzViewApi = {
    presets: ctx.ROOM_PRESETS,
    loadTarget: (target) => {
      if (!target || !target.kind) return false;
      if (target.kind === 'preset') {
        const p = ctx.ROOM_PRESETS.find((x) => x.name === target.name);
        if (!p) return false;
        ctx.loadRoomPreset(p);
        return true;
      }
      if (target.kind === 'parter') { ctx.loadParterSample(); return true; }
      if (target.kind === 'mieszkanie' && typeof ctx.loadMieszkanieSample === 'function') { ctx.loadMieszkanieSample(); return true; }
      if (target.kind === 'kuchnia-szawlowa' && typeof ctx.loadKuchniaSzawlowaSample === 'function') { ctx.loadKuchniaSzawlowaSample(); return true; }
      if (target.kind === 'kuchnia-wow' && typeof ctx.loadKuchniaWowSample === 'function') { ctx.loadKuchniaWowSample(); return true; } if (ctx.refKitchens.isRefKitchenKind(target.kind)) { ctx.loadRefKitchenSample(target.kind); return true; }
      return false;
    },
    applyWorkMode: (mode) => { ctx.applyWorkMode(mode); },
    applyViewUI: (view) => { ctx.applyViewUI(view); },
    setCamera: (cam) => {
      if (!cam || !Array.isArray(cam.pos)) return;
      ctx.scene.setCamState({ pos: cam.pos, target: Array.isArray(cam.target) ? cam.target : undefined });
    },
    setDayNight: (dn) => {
      const cb = ctx.$('sun-enabled');
      if (!cb) return;
      const want = dn !== 'night';
      if (cb.checked !== want) { cb.checked = want; cb.dispatchEvent(new Event('change')); }
      if (typeof ctx.syncDayNight === 'function') ctx.syncDayNight();
    },
    applyRenderUI: (mode) => { ctx.applyRenderUI(mode); },
    setWalk: (on) => { if (typeof window.__presNavSet === 'function') window.__presNavSet(on ? 'walk' : 'orbit', { persist: false }); }
  };
  // Link ?share=<id> oraz menu „Prezentacje”: wypieczone oświetlenie + zdjęcia — patrz js/share-view.js
  const SHARE_MENU_IDS = ['kuchnia', 'biuro', 'kuchnia-z-wyspa'];
  const shareCallbacks = {
    applyDemo: (slug) => {
      const req = ctx.parseDemoParams('?demo=' + encodeURIComponent(slug) + '&mode=prezentacja', ctx.ROOM_PRESETS);
      return applyDemoRequest(req);
    },
    onPhotoMode: () => { ctx.applyRenderUI('photo'); },
    onNight: () => {
      const cur = ctx.store.sun || {};
      ctx.store.setSun({ ...cur, enabled: true, hour: 22 }); // noc: słońce za horyzontem, wnętrze oświetlają lampy
      ctx.withLightBusy(() => { if (ctx.scene.updateSunSteps) ctx.scene.updateSunSteps(); else if (ctx.scene.updateSun) ctx.scene.updateSun(); }, { key: 'sun', heavy: true });
    }
  };
  const openShare = async (id, opts) => {
    const o = opts || {};
    // Z menu prezentacji: jakość obrazu = Wysoka (zapis w stolarz_quality + odświeżenie UI)
    if (o.highQuality && typeof ctx.scene.setQualityProfile === 'function') {
      ctx.scene.setQualityProfile('high');
      try { ctx.syncQualityUI(); } catch (e) {}
    }
    if (o.history !== false) {
      try {
        const u = new URL(location.href);
        history.replaceState(null, '', u.pathname + '?share=' + encodeURIComponent(id) + u.hash);
      } catch (e) {}
    }
    try {
      const sv = await import('./share-view.js'); // S537: poprawiony względny import (było ./js/share-view.js -> 404)
      return await sv.initShare(Object.assign({ id }, shareCallbacks));
    } catch (e) {
      console.warn('[share]', e && e.message);
      return null;
    }
  };
  const buildShareMenu = async () => {
    const group = ctx.$('share-menu-group');
    if (!group) return;
    const manifests = await Promise.all(SHARE_MENU_IDS.map(async (id) => {
      const url = ctx.shareManifestUrl(id);
      if (!url) return null;
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res || !res.ok) return null;
        const m = ctx.parseShareManifest(await res.json());
        return m && m.id === id ? m : null;
      } catch (e) { return null; }
    }));
    const items = manifests.filter(Boolean);
    group.innerHTML = '';
    items.forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fm-example fm-share-item';
      b.id = 'btn-share-' + m.id;
      b.dataset.shareId = m.id;
      const img = document.createElement('img');
      img.className = 'fm-example-thumb';
      img.alt = '';
      img.loading = 'lazy';
      img.src = (m.photos.length && ctx.shareAssetUrl(m.id, m.photos[0])) || 'icons/app-192.png';
      const body = document.createElement('span');
      body.className = 'fm-example-body';
      const title = document.createElement('b');
      title.textContent = m.title + (m.night ? ' (' + ctx.i18n.t('share.night') + ')' : '');
      // S675: mały tag „pokaz” w jednej liście Przykładów (odróżnia read-only pokaz od pokoi demo)
      const tag = document.createElement('span'); tag.className = 'fm-tag'; tag.textContent = ctx.i18n.t('menu.examples.shareTag'); title.appendChild(tag);
      const sub = document.createElement('span');
      sub.className = 'tpl-sub';
      sub.textContent = ctx.i18n.t(m.night ? 'share.menu.nightSub' : 'share.menu.sub');
      body.appendChild(title);
      body.appendChild(sub);
      b.appendChild(img);
      b.appendChild(body);
      b.onclick = () => { ctx.closeFileMenu(); openShare(m.id, { highQuality: true, history: true }); };
      group.appendChild(b);
    });
    group.classList.remove('profile-hidden');
    group.classList.toggle('hidden', items.length === 0);
    try { if (typeof ctx.syncRootGroups === 'function') ctx.syncRootGroups(); } catch (e) {}
    window.__shareMenu = items.map((m) => ({ id: m.id, title: m.title, night: m.night }));
  };
  buildShareMenu();
  const shareId = ctx.parseShareId(location.search);
  if (shareId && !(demoReq && demoReq.target)) {
    openShare(shareId, { highQuality: false, history: false });
  }
  // S195: link read-only (?project=<slug>#p=<payload>) — wczytuje projekt i blokuje edycję.
  const roLink = ctx.versioning.parseReadOnlyLocation(location.search, location.hash);
  if (roLink) {
    if (!roLink.payload) {
      alert(ctx.i18n.t('readonly.badLink'));
    } else {
      (async () => {
        try {
          const data = await ctx.versioning.decodeProjectPayload(roLink.payload);
          if (!data || !Array.isArray(data.elements)) throw new Error('bad project');
          ctx.store.applyProjectData(data);
          ctx.store.setSelectedId(null);
          ctx.store.setMultiSelect([]);
          ctx.store.clearHistory();
          ctx.store.setReadOnly(true);
          if (ctx.store.hooks.afterStateChange) ctx.store.hooks.afterStateChange();
          if (ctx.store.hooks.afterProjectLoad) ctx.store.hooks.afterProjectLoad();
          ctx.enterReadOnlyMode();
          const verOk = ctx.versioning.verifyVersion(ctx.store.state);
          if (verOk === false) console.warn('[readonly] version hash mismatch');
          ctx.toastS195(ctx.i18n.t('readonly.loaded'));
        } catch (err) {
          console.warn('[readonly]', err);
          alert(ctx.i18n.t('readonly.badLink'));
        }
      })();
    }
  }
  if (typeof ctx.updateVersionUI === 'function') ctx.updateVersionUI();
  return { copyToClipboard, applyDemoRequest, demoReq, SHARE_MENU_IDS, shareCallbacks, openShare, buildShareMenu, shareId, roLink };
}
