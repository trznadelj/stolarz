// S440: wyciete z public/app.js (bindEvents, linie 3581-4242) — przyklady/pokoje/dema/profile/TV (bindEvents). Kod przeniesiony bez zmian logiki; zaleznosci z app.js przez ctx (gettery/settery).
import { initShareGallery } from './share-gallery.js'; // S675: pokazy share w galerii Przykladow
import { bindRoomsHoverPreview } from './demo-preview.js';
import { applySampleShot } from './shot-library.js'; // S494: start eye-level z biblioteki kadrów (hero 28–35 mm) dla kuchni demo
import * as materials from './materials.js'; // S505: lzejsze PBR (512 px) w czasie ladowania dem
import * as roomsFilterUi from './rooms-filter-ui.js'; // S612: tagi + wyszukiwarka w Przykładach

export function bindDemos(ctx) {
  // S505: w czasie ladowania demo budujemy mikrostrktury PBR w 512 px (4x mniej pamieci/czasu); ?pbr=1024 wymusza pelne 1024. S540: na telefonie jeszcze lzej (256 px zamiast 512); ?pbr=1024 nadal wymusza pelne 1024.
  const beginDemoMicro = (mobileLite) => { const prev = materials.getMicroSize(); let full = false; try { full = typeof location !== 'undefined' && /[?&]pbr=1024/.test(location.search || ''); } catch (e) {} materials.setMicroSize(full ? 0 : (mobileLite ? 256 : 512)); return prev; };
  const endDemoMicro = (prev) => { materials.setMicroSize(prev || 0); };
  const isMobileDemo = () => { try { return /(android|iphone|ipad|ipod|mobile)/i.test((typeof navigator !== 'undefined' && navigator.userAgent) || ''); } catch (e) { return false; } };
  // S540: na telefonie pomijamy drobne dekoracje (17 elementow: gniazdka, gazety, talerze, puszki itp.) — mniej meshy/tekstur w ciezkim mieszkaniu.
  const MOBILE_SKIP_DEC = { przelacznik: 1, 'szczotka-wc': 1, 'kosz-na-pranie': 1, gniazdko: 1, magazyn: 1, talerze: 1, 'stojak-noze': 1, gazeta: 1, 'galaz-oliwna': 1, 'tablica-ogloszen': 1, 'gniazdo-podwojne': 1 };
  const introDismiss = () => { const o = ctx.$('overlay-intro'); if (o) o.classList.add('hidden'); document.body.classList.add('app-mode'); try { localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {} };
  const resetBaseboardForSample = (name) => {
    // S373: proba moze miec wlasny kolor listwy (np. Przedpokoj — cieply beż do dębowej podlogi i drzwi)
    const stl = (name && ctx.SAMPLE_STYLE[name]) ? ctx.SAMPLE_STYLE[name] : null;
    const color = (stl && stl.baseboard) || '#e8e2d6';
    ctx.store.setBaseboard({ enabled: true, height: 80, color });
    const bbe = ctx.$('baseboard-enabled'), bbh = ctx.$('baseboard-height'), bbc = ctx.$('baseboard-color');
    if (bbe) bbe.checked = true;
    if (bbh) bbh.value = 80;
    if (bbc) bbc.value = color;
  };
  // Styl pomieszczenia: pas płytek na ścianach (łazienka) — dla pozostałych próbek wyłączony. Styl kolorystyczny pomieszczeń przykładowych: pas płytek, kolor ścian, kolor i typ podłogi.

  const setSampleBand = (name) => {
    const stl = (name && typeof name === 'object') ? name : (ctx.SAMPLE_STYLE[name] || { wall: '#e9e3d6', floor: '#b07a45', type: 'planks' });
    const bandStyle = stl.band || { enabled: false, height: 1200, color: '#a8c8d8' };
    ctx.store.setWallBand(bandStyle);
    ctx.syncBandControls();
    ctx.store.setWallColor(stl.wall);
    if (ctx.$('wall-color')) ctx.$('wall-color').value = stl.wall;
    ctx.store.setFloorColor(stl.floor);
    if (ctx.$('floor-color')) ctx.$('floor-color').value = stl.floor;
    ctx.store.setFloorType(stl.type);
    if (ctx.$('floor-type')) ctx.$('floor-type').value = stl.type;
    // S204: styl pokoju przykładowego może wskazać preset podłogi (S197) — nadpisuje kolor/fitting po setFloorType.
    ctx.store.setFloorPreset(stl.preset || '');
    ctx.syncFloorUI();
    // Oświetlenie sufitowe: tylko wybrane pokoje przykładowe (SAMPLE_STYLE[...].ceilingLight), pozostałe — wyłączone.
    ctx.store.setCeilingLight(stl.ceilingLight || null);
    ctx.syncCeilingLightUI();
  };
  // S241b: po wczytaniu przykładu nazwa projektu = nazwa przykładu (pasek nazwy od razu pokazuje przykład).
  const setDemoProjectName = (name) => {
    if (!name) return;
    ctx.store.state.name = name;
    const pn = ctx.$('project-name');
    if (pn) pn.value = name;
    if (ctx.store.state.versioning) ctx.versioning.noteEdit(ctx.store.state);
  };
  const loadRoomPreset = (p, opts) => { ctx.store.resetEmptyHint();
    if (!p) return;
    ctx.activeDemoSlug = ctx.demoSlugForName(p.name);
    setDemoProjectName(p.name);
    ctx.$('room-w').value = p.w; ctx.$('room-h').value = p.h; ctx.$('room-d').value = p.d;
    const slopeVal = p.slope || 0;
    ctx.$('slope').value = slopeVal;
    ctx.store.setSlope(slopeVal);
    const slopeAngleVal = p.slopeAngle || 40;
    ctx.$('slope-angle').value = slopeAngleVal;
    ctx.store.setSlopeAngle(slopeAngleVal);
    resetBaseboardForSample(p.name);
    setSampleBand(p.name);
    ctx.applyRoom();
    if (opts && opts.empty) {
      ctx.store.state.elements = [];
      ctx.store.state.groups = [];
      ctx.store.state.hardware = [];
      ctx.store.clearOpenings();
      ctx.store.clearPlanWalls();
      ctx.store.setPlanStairs([]);
      ctx.store.setPlanLabels([{ x: 0, z: 0, name: p.name }]);
      ctx.kitchen.setKitchenRun(null);
      (ctx.ROOM_OPENINGS[p.name] || []).forEach((o) => ctx.store.addOpening(o.type, o.wall, o.pos, o.w, o)); // S198: przekaż winType itd.
      ctx.store.setSelectedId(null);
      ctx.store.setMultiSelect([]);
      ctx.afterStateChange();
      ctx.scene.updateRoom();
      ctx.applyViewUI('persp');
      ctx.scene.frameRoom();
    } else {
      ctx.furnishRoom(p.name);
    }
    ctx.renderOpenings(); ctx.applySampleCamera(ctx.scene, p.name);
    try { import('./lightmaps-loader.js').then((m) => { m.resetDemoLightmaps(); return m.applyDemoLightmaps(p.name); }).catch(() => {}); } catch (e) {} // S663: lightmapy pokoi demo (karty Przykładów)
    ctx.applyWorkMode('presentation'); // S241b: przykłady otwierają się od razu w Prezentacji (jawny mode= w URL nadpisuje w applyDemoRequest)
  };
  ctx.designerPresetLoader = (name) => loadRoomPreset(ctx.ROOM_PRESETS.find((x) => x.name === name), { empty: true });
  ctx.designerRestoreUi = () => {
    if (ctx.$('room-w')) ctx.$('room-w').value = ctx.store.room.width;
    if (ctx.$('room-h')) ctx.$('room-h').value = ctx.store.room.height;
    if (ctx.$('room-d')) ctx.$('room-d').value = ctx.store.room.depth;
    if (ctx.$('room-show')) ctx.$('room-show').checked = !!ctx.store.showRoom;
    if (ctx.$('slope')) ctx.$('slope').value = ctx.store.slope || 0;
    if (ctx.$('slope-angle')) ctx.$('slope-angle').value = ctx.store.slopeAngle || 40;
    if (ctx.$('wall-color')) ctx.$('wall-color').value = ctx.store.wallColor;
    if (ctx.$('floor-color')) ctx.$('floor-color').value = ctx.store.floorColor;
    if (ctx.$('floor-type')) ctx.$('floor-type').value = ctx.store.floorType;
    ctx.syncFloorUI();
    ctx.syncHandleModeUI();
    const b = ctx.store.baseboard || {};
    if (ctx.$('baseboard-enabled')) ctx.$('baseboard-enabled').checked = !!b.enabled;
    if (ctx.$('baseboard-height')) ctx.$('baseboard-height').value = b.height || 80;
    if (ctx.$('baseboard-color')) ctx.$('baseboard-color').value = b.color || '#e8e2d6';
    ctx.syncBandControls();
    ctx.syncCeilingLightUI();
    if (typeof ctx.renderOpenings === 'function') ctx.renderOpenings();
    ctx.scene.updateRoom();
    if (ctx.scene.updateGrid) ctx.scene.updateGrid();
  };
  const loadSampleRoom = (name) => loadRoomPreset(ctx.ROOM_PRESETS.find((x) => x.name === name));
  const be = ctx.$('btn-intro-blank'); if (be) be.onclick = introDismiss;
  const bs = ctx.$('btn-intro-sample'); if (bs) bs.onclick = () => { introDismiss(); withBusySync(ctx.i18n.t('busy.kitchen.add'), () => loadSampleRoom('Kuchnia')); };
  const bm = ctx.$('btn-start-mebel'); if (bm) bm.onclick = () => { introDismiss(); ctx.applyWorkMode('construction'); const bt = ctx.$('btn-templates'); if (bt) bt.click(); };
  const bp = ctx.$('btn-start-pokoj'); if (bp) bp.onclick = () => { introDismiss(); ctx.applyWorkMode('furniture'); const ov = ctx.$('overlay-rooms'); if (ov) ov.classList.remove('hidden'); };
  // S257: glowny przycisk „Zobacz przykłady” na ekranie powitalnym — to samo co #btn-start-pokoj / #btn-room-presets.
  const bx = ctx.$('btn-intro-examples'); if (bx) bx.onclick = () => { try { localStorage.setItem('stolarz_examples_seen', '1'); } catch (e) {} introDismiss(); ctx.applyWorkMode('furniture'); const ov = ctx.$('overlay-rooms'); if (ov) ov.classList.remove('hidden'); };
  const br = ctx.$('btn-start-rzut'); if (br) br.onclick = () => { introDismiss(); ctx.applyWorkMode('plan'); };
  const bc = ctx.$('btn-intro-close'); if (bc) bc.onclick = introDismiss;
  let introDone = false;
  try { introDone = localStorage.getItem('stolarz-intro-done') === '1'; } catch (e) {}
  if (!introDone) { const o = ctx.$('overlay-intro'); if (o) o.classList.remove('hidden'); document.body.classList.remove('app-mode'); try { if (bx && localStorage.getItem('stolarz_examples_seen') === '1') bx.classList.add('hidden'); } catch (e) {} } else { document.body.classList.add('app-mode'); }

  // --- Profile odbiorców (intended audience): wybór na starcie i w hamburgerze ---
  const selectProfile = (pid, keepOpen) => {
    ctx.applyProfile(pid, { setMode: true });
    if (!keepOpen) { const ov = ctx.$('overlay-profile'); if (ov) ov.classList.add('hidden'); }
  };
  const buildProfileCards = () => {
    ['intro-profiles', 'profile-grid'].forEach((cid) => {
      const wrap = ctx.$(cid);
      if (!wrap) return;
      wrap.innerHTML = '';
      ctx.profiles.ORDER.forEach((pid) => {
        const p = ctx.profiles.getProfile(pid);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'profile-card';
        b.dataset.profile = pid;
        b.setAttribute('aria-pressed', 'false');
        const ico = document.createElement('span'); ico.className = 'profile-ico'; ico.textContent = p.icon;
        const nm = document.createElement('b'); nm.setAttribute('data-i18n', p.nameKey); nm.textContent = ctx.i18n.t(p.nameKey);
        const ds = document.createElement('span'); ds.className = 'profile-desc'; ds.setAttribute('data-i18n', p.descKey); ds.textContent = ctx.i18n.t(p.descKey);
        b.appendChild(ico); b.appendChild(nm); b.appendChild(ds);
        b.onclick = () => selectProfile(pid, cid === 'intro-profiles');
        wrap.appendChild(b);
      });
    });
  };
  buildProfileCards();
  if (ctx.$('btn-profile-menu')) ctx.$('btn-profile-menu').onclick = () => {
    document.querySelectorAll('.profile-card').forEach((b) => {
      const on = b.dataset.profile === ctx.profiles.currentProfileId();
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const ov = ctx.$('overlay-profile'); if (ov) ov.classList.remove('hidden');
  };
  ctx.applyProfile(ctx.profiles.loadProfile(), { initial: true, setMode: true });

  const loadParterSample = () => {
    introDismiss();
    ctx.activeDemoSlug = 'parter';
    setDemoProjectName('Parter');
    ctx.$('room-w').value = 11450; ctx.$('room-h').value = 2700; ctx.$('room-d').value = 8950;
    ctx.$('slope').value = 0; ctx.store.setSlope(0);
    ctx.$('slope-angle').value = 40; ctx.store.setSlopeAngle(40);
    resetBaseboardForSample('Parter');
    setSampleBand('Parter'); // S421: ciepłe wykończenia parteru (ecru + jesion) zamiast szarego boxu
    ctx.store.setShowRoom(true);
    if (ctx.$('room-show')) ctx.$('room-show').checked = true;
    ctx.store.clearOpenings();
    ctx.PARTER_OPENINGS.forEach((o) => ctx.store.addOpening(o.type, o.wall, o.pos, o.w));
    ctx.store.setRoom({ width: 11450, height: 2700, depth: 8950 });
    ctx.store.clearPlanWalls();
    ctx.parterWallSegments().forEach((w) => ctx.store.addPlanWall(Object.assign({ t: 120, h: 0 }, w)));
    ctx.store.setPlanStairs(ctx.PARTER_STAIRS);
    ctx.store.setPlanLabels(ctx.PARTER_LABELS);
    ctx.store.state.elements = [];
    ctx.store.state.groups = [];
    ctx.store.state.hardware = [];
    ctx.PARTER_DOORS.forEach((d) => {
      const door = ctx.store.newDoor({
        name: d.mat === 'm-glass4' ? 'Drzwi tarasowe' : 'Drzwi', width: d.w, height: 2050, thickness: d.th || 40,
        hingeCount: 0, materialId: d.mat || 'm-white18', grain: 0,
        edgeBanding: { top: true, bottom: true, left: true, right: true }
      });
      door.transform = { x: d.x, y: 1025, z: d.z, rx: 0, ry: d.ry || 0, rz: 0 };
      ctx.store.state.elements.push(door);
    });
    ctx.store.setSelectedId(null);
    ctx.store.setMultiSelect([]);
    ctx.applyWorkMode('presentation'); // S241b/S665: tryb Prezentacji PRZED budową sceny (spójne materiały/plansze, bez pustych szafek po pierwszym buildzie)
    ctx.scene.updateGrid();
    ctx.scene.updateRoom();
    ctx.scene.buildScene();
    ctx.renderOpenings();
    ctx.applyViewUI('persp');
    ctx.scene.frameRoom(); ctx.applySampleCamera(ctx.scene, ctx.store.state.name);
    try { import('./lightmaps-loader.js').then((m) => m.resetDemoLightmaps()).catch(() => {}); } catch (e) {} // S663: parter bez lightmapy — reset
    if (ctx.store.workMode === 'plan') ctx.drawPlanFull();
   ctx.saveDraftSoon();
  };
  // Przykładowe pomieszczenia — osobne okno (jak Dekoracje/Szablony).
  const rp = ctx.$('rooms-grid');
  // Miniatury renderowane w trybie normalnym (bez krawędzi): public/icons/rooms/<slug>.png
  const roomThumb = (name) => {
    const slug = ctx.ROOM_IMAGES[name];
    if (!slug) return '';
    const render = ctx.exampleRenderPhoto(slug); // S346: render offline zamiast ikony 3D (fallback: ikona)
    const icon = 'icons/rooms/' + slug + '.png';
    return '<img class="room-thumb' + (render ? ' room-thumb--render' : '') + '" src="' + (render || icon) + '" data-fallback="' + icon + '" onerror="this.onerror=null;this.src=this.dataset.fallback" alt="">' + (render ? '<span class="room-render-badge" data-i18n="room.renderBadge">Prezentacja</span>' : ''); // S564: bez lazy (od razu dekodowane, brak czarnego placeholdera); plakietka „Prezentacja”
  };
  if (ctx.$('btn-room-presets')) ctx.$('btn-room-presets').onclick = () => ctx.$('overlay-rooms').classList.remove('hidden');
  // S589: wyrazna pozycja „Wszystkie przykłady…” w grupie Przykłady menu ☰ (desktop i mobile) — otwiera tę samą galerię
  if (ctx.$('menu-examples-all')) ctx.$('menu-examples-all').onclick = () => { const b0 = ctx.$('btn-room-presets'); if (b0) b0.click(); else { const ov = ctx.$('overlay-rooms'); if (ov) ov.classList.remove('hidden'); } };
  // Kreator "Nowe pomieszczenie": wymiary → pusty pokój o zadanych wymiarach (bez mebli i otworów).
  const openRoomNew = () => {
    ctx.$('overlay-rooms').classList.add('hidden');
    const err = ctx.$('rn-err'); if (err) { err.style.display = 'none'; err.textContent = ''; }
    const ovn = ctx.$('overlay-room-new'); if (ovn) ovn.classList.remove('hidden');
    const wEl = ctx.$('rn-w'); if (wEl) setTimeout(() => { try { wEl.focus(); wEl.select(); } catch (e) {} }, 30);
  };
  const createEmptyRoom = (wv, dv, hv) => {
    introDismiss();
    ctx.activeDemoSlug = null; // S524: pusty pokój użytkownika — nie przykład (szkic może się zapisywać)
    ctx.store.pushUndo();
    ctx.store.state.name = 'Nowy projekt';
    if (ctx.$('project-name')) ctx.$('project-name').value = ctx.store.state.name;
    ctx.store.state.elements = [];
    ctx.store.state.groups = [];
    ctx.store.state.hardware = [];
    delete ctx.store.state._serverId;
    ctx.store.clearOpenings();
    ctx.store.clearPlanWalls();
    ctx.store.setPlanStairs([]);
    ctx.store.setPlanLabels([]);
    ctx.store.setSlope(0);
    ctx.store.setSlopeAngle(40);
    ctx.store.setShowRoom(true);
    if (ctx.$('room-show')) ctx.$('room-show').checked = true;
    resetBaseboardForSample();
    ctx.store.setWallBand({ enabled: false, height: 1200, color: '#a8c8d8' });
    ctx.syncBandControls();
    ctx.store.setCeilingLight(null);
    ctx.syncCeilingLightUI();
    ctx.store.setWallColor('#efe7dc'); if (ctx.$('wall-color')) ctx.$('wall-color').value = '#efe7dc';
    ctx.store.setFloorColor('#d6c3a3'); if (ctx.$('floor-color')) ctx.$('floor-color').value = '#d6c3a3';
    ctx.store.setFloorType('planks'); if (ctx.$('floor-type')) ctx.$('floor-type').value = 'planks';
    ctx.store.setFloorPreset('ash');
    ctx.syncFloorUI();
    ctx.$('room-w').value = wv; ctx.$('room-h').value = hv; ctx.$('room-d').value = dv;
    ctx.$('slope').value = 0; ctx.$('slope-angle').value = 40;
    ctx.store.setSelectedId(null); ctx.store.setMultiSelect([]);
    ctx.applyRoom();
    ctx.renderOpenings();
    ctx.applyWorkMode('furniture');
    ctx.applyViewUI('persp');
    ctx.scene.frameRoom();
    if (ctx.store.workMode === 'plan') ctx.drawPlanFull();
   ctx.saveDraftSoon();
  };
  // S260: przyklady pogrupowane w kategorie — naglowek + siatka kafli w kazdej grupie.
  const roomGroups = ctx.groupRoomPresets(ctx.ROOM_PRESETS);
  rp.innerHTML = '<div class="rooms-new-row"><button class="tpl-card room-card" id="btn-room-new" data-pv-slug="nowe">' + roomThumb('Nowe pomieszczenie') + '<b>' + ctx.i18n.t('room.new') + '</b><span class="tpl-sub">' + ctx.i18n.t('room.new.sub') + '</span></button></div>' +
    roomGroups.map((g) => '<section class="rooms-group" data-room-group="' + g.id + '"><h3 class="rooms-group-title" data-i18n="' + g.titleKey + '">' + ctx.i18n.t(g.titleKey) + '</h3><div class="rooms-group-grid" data-rooms-group="' + g.id + '">' +
      g.items.map((it) => '<button class="tpl-card room-card" data-room="' + it.index + '"' + (ctx.ROOM_IMAGES[it.name] ? ' data-pv-slug="' + ctx.ROOM_IMAGES[it.name] + '"' : '') + '>' + roomThumb(it.name) + '<b>' + it.name + '</b><span class="tpl-sub">' + (ctx.ROOM_PRESETS[it.index].w / 1000) + ' × ' + (ctx.ROOM_PRESETS[it.index].d / 1000) + ' m</span></button>').join('') +
      '</div></section>').join('');
  const roomsGroupGrids = {};
  rp.querySelectorAll('.rooms-group-grid').forEach((el) => { roomsGroupGrids[el.dataset.roomsGroup] = el; });
  const appendToRoomGroup = (groupId, node) => {
    const grid = roomsGroupGrids[groupId] || roomsGroupGrids.other || roomsGroupGrids.whole;
    if (grid) grid.appendChild(node); else rp.appendChild(node);
  };
  if (ctx.$('btn-room-new')) ctx.$('btn-room-new').onclick = openRoomNew;
  if (ctx.$('rn-cancel')) ctx.$('rn-cancel').onclick = () => { ctx.$('overlay-room-new').classList.add('hidden'); ctx.$('overlay-rooms').classList.remove('hidden'); };
  if (ctx.$('rn-create')) ctx.$('rn-create').onclick = () => {
    const wv = Number(ctx.$('rn-w').value), dv = Number(ctx.$('rn-d').value), hv = Number(ctx.$('rn-h').value);
    const err = ctx.$('rn-err');
    const showErr = (msg) => { if (err) { err.textContent = msg; err.style.display = ''; } };
    if (!isFinite(wv) || !isFinite(dv) || !isFinite(hv) || wv <= 0 || dv <= 0 || hv <= 0) { showErr(ctx.i18n.t('room.new.errNum')); return; }
    if (wv < 1500 || wv > 12000 || dv < 1500 || dv > 12000 || hv < 2000 || hv > 4500) { showErr(ctx.i18n.t('room.new.err')); return; }
    ctx.$('overlay-room-new').classList.add('hidden');
    createEmptyRoom(Math.round(wv), Math.round(dv), Math.round(hv));
  };
  [['rn-w'], ['rn-d'], ['rn-h']].forEach(([id]) => { const el = ctx.$(id); if (el) el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && ctx.$('rn-create')) ctx.$('rn-create').click(); }); });
  rp.querySelectorAll('button[data-room]').forEach((b) => {
    b.onclick = () => {
      const p = ctx.ROOM_PRESETS[Number(b.dataset.room)];
      ctx.$('overlay-rooms').classList.add('hidden');
      withBusySync(ctx.i18n.t(p && /^Kuchnia/.test(p.name) ? 'busy.kitchen.add' : 'busy.room.loading'), () => loadRoomPreset(p));
    };
  });
  const parterBtn = document.createElement('button'); parterBtn.className = 'tpl-card room-card'; parterBtn.dataset.pvSlug = 'parter'; // S421: karta Parter z planem SVG zamiast gray box parter.png
  parterBtn.innerHTML = ctx.parterPlanThumb(ctx.PARTER_LABELS, ctx.PARTER_STAIRS, ctx.parterWallSegments) + '<b>Parter — dom</b><span class="tpl-sub">szkic z rzutu</span>';
  parterBtn.onclick = () => { ctx.$('overlay-rooms').classList.add('hidden'); loadParterSample(); };
  appendToRoomGroup(ctx.groupForExtra('parter'), parterBtn);
  const loadMieszkanieSample = () => {
    const mob = isMobileDemo();
    const prevMicro = beginDemoMicro(mob);
    introDismiss();
    ctx.activeDemoSlug = 'mieszkanie-blok';
    setDemoProjectName('Mieszkanie w bloku');
    ctx.$('room-w').value = ctx.MIESZKANIE.w; ctx.$('room-h').value = ctx.MIESZKANIE.h; ctx.$('room-d').value = ctx.MIESZKANIE.d;
    ctx.$('slope').value = 0; ctx.store.setSlope(0);
    ctx.$('slope-angle').value = 40; ctx.store.setSlopeAngle(40);
    resetBaseboardForSample();
    setSampleBand(ctx.MIESZKANIE_STYLE);
    ctx.store.setShowRoom(true);
    if (ctx.$('room-show')) ctx.$('room-show').checked = true;
    ctx.store.clearOpenings();
    ctx.MIESZKANIE_OPENINGS.forEach((o) => ctx.store.addOpening(o.type, o.wall, o.pos, o.w));
    ctx.store.setRoom({ width: ctx.MIESZKANIE.w, height: ctx.MIESZKANIE.h, depth: ctx.MIESZKANIE.d });
    ctx.store.clearPlanWalls();
    ctx.mieszkanieWallSegments().forEach((w) => ctx.store.addPlanWall(Object.assign({ t: 120, h: 0 }, w)));
    ctx.store.setPlanStairs([]);
    ctx.store.setPlanLabels(ctx.MIESZKANIE_LABELS);
    ctx.store.state.elements = [];
    ctx.store.state.groups = [];
    ctx.store.state.hardware = [];
    ctx.MIESZKANIE_DOORS.forEach((d) => {
      const door = ctx.store.newDoor({ name: 'Drzwi', width: d.w, height: 2050, thickness: 40, hingeCount: 0, hingeSide: d.hingeSide || 'left', materialId: d.mat || 'm-white18', grain: 0, edgeBanding: { top: true, bottom: true, left: true, right: true } });
      door.transform = { x: d.x, y: 1025, z: d.z, rx: 0, ry: d.ry || 0, rz: 0 };
      ctx.store.state.elements.push(door);
    });
    ctx.MIESZKANIE_FURNISH.forEach((f) => {
      if (mob && f.dec && MOBILE_SKIP_DEC[f.dec]) return; // S540: lzej na telefonie (drobne dekoracje pomijane)
      if (f.dec) ctx.placeDecoration(f.dec, f.x, f.z, f.ry || 0, f.y || 0, f);
      else if (f.cabinet) ctx.cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, y: f.y || 0, ry: f.ry || 0, material: f.material, openDoors: f.openDoors });
      else ctx.placeFurniture(f.kind, f.x, f.z, f.ry || 0, f.material, f.y, f.overrides);
    });
    ctx.store.setSelectedId(null);
    ctx.store.setMultiSelect([]);
    ctx.scene.updateGrid();
    ctx.scene.updateRoom();
    ctx.scene.buildScene();
    ctx.renderOpenings();
    ctx.applyWorkMode('presentation'); // S241b: przykład -> Prezentacja
    ctx.applyViewUI('persp');
    ctx.scene.frameRoom(); ctx.applySampleCamera(ctx.scene, ctx.store.state.name);
    try { import('./lightmaps-loader.js').then((m) => { m.resetDemoLightmaps(); return m.applyDemoLightmaps('mieszkanie'); }).catch(() => {}); } catch (e) {} // S663: lightmapy mieszkania (karta Przykładów)
    if (ctx.store.workMode === 'plan') ctx.drawPlanFull();
   ctx.saveDraftSoon();
   endDemoMicro(prevMicro); // S505
   // S540: ciezkie mieszkanie na telefonie — automatycznie tryb Szybki (bez swiatel/cieni/SSAO) + lekki komunikat.
   if (mob && ctx.renderAutoChoice !== false) {
     try { ctx.applyRenderUI('fast'); if (typeof ctx.appToast === 'function') ctx.appToast(ctx.i18n.t('render.heavyFastToast')); } catch (e) {}
   }
  };
  const mieszkanieBtn = document.createElement('button');
  mieszkanieBtn.className = 'tpl-card room-card'; mieszkanieBtn.dataset.pvSlug = 'mieszkanie';
  mieszkanieBtn.innerHTML = '<img class="room-thumb" src="icons/rooms/mieszkanie.png" data-fallback="icons/rooms/nowe.png" onerror="this.onerror=null;this.src=this.dataset.fallback" alt=""><b>Mieszkanie w bloku</b><span class="tpl-sub">2 pokoje, ~45 m²</span>';
  mieszkanieBtn.onclick = () => { ctx.$('overlay-rooms').classList.add('hidden'); loadMieszkanieSample(); };
  appendToRoomGroup(ctx.groupForExtra('mieszkanie'), mieszkanieBtn);

  // S244: kuchnia szałwiowa w U — karta w Przykładach (nowy przykład ze zdjęcia).
  const kuchniaSzawlowaBtn = document.createElement('button');
  kuchniaSzawlowaBtn.className = 'tpl-card room-card';
  kuchniaSzawlowaBtn.id = 'btn-room-kuchnia-szawlowa'; kuchniaSzawlowaBtn.dataset.pvSlug = 'kuchnia-szawlowa';
  kuchniaSzawlowaBtn.innerHTML = '<img class="room-thumb" src="icons/rooms/kuchnia-szawlowa.png" data-fallback="icons/rooms/kuchnia.png" onerror="this.onerror=null;this.src=this.dataset.fallback" alt=""><b>' + ctx.i18n.t('demo.kuchniaSzawlowa') + '</b><span class="tpl-sub">2,4 × 3,8 m · kuchnia w U</span>';
  kuchniaSzawlowaBtn.onclick = () => { ctx.$('overlay-rooms').classList.add('hidden'); withBusySync(ctx.i18n.t('busy.kitchen.add'), () => loadKuchniaSzawlowaSample()); };
  appendToRoomGroup(ctx.groupForExtra('kuchnia-szawlowa'), kuchniaSzawlowaBtn);
  const kuchniaWowBtn = document.createElement('button');
  kuchniaWowBtn.className = 'tpl-card room-card';
  kuchniaWowBtn.id = 'btn-room-kuchnia-wow'; kuchniaWowBtn.dataset.pvSlug = 'kuchnia-wow';
  kuchniaWowBtn.innerHTML = '<img class="room-thumb" src="icons/rooms/kuchnia-wow.png" data-fallback="icons/rooms/kuchnia.png" onerror="this.onerror=null;this.src=this.dataset.fallback" alt=""><b>' + ctx.i18n.t('demo.kuchniaWow') + '</b><span class="tpl-sub">4,2 × 4,0 m · kuchnia WOW</span>';
  kuchniaWowBtn.onclick = () => { ctx.$('overlay-rooms').classList.add('hidden'); withBusySync(ctx.i18n.t('busy.kitchen.add'), () => loadKuchniaWowSample()); };
  const legacyDemoCards = ctx.$('legacy-triggers') || null; const appendHiddenDemoCard = (btn) => { if (legacyDemoCards && legacyDemoCards.appendChild && btn) legacyDemoCards.appendChild(btn); }; appendHiddenDemoCard(kuchniaWowBtn); // S704: poza galerią Przykładów
  ctx.refKitchens.REF_KITCHENS.forEach((r) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tpl-card room-card'; b.id = 'btn-room-' + r.slug; b.dataset.pvSlug = r.slug; b.innerHTML = '<img class="room-thumb" src="icons/rooms/' + r.slug + '.png" data-fallback="icons/rooms/kuchnia.png" onerror="this.onerror=null;this.src=this.dataset.fallback" alt=""><b>' + ctx.i18n.t(r.nameKey) + '</b><span class="tpl-sub">' + (r.room.width / 1000) + ' × ' + (r.room.depth / 1000) + ' m</span>'; b.onclick = () => { ctx.$('overlay-rooms').classList.add('hidden'); withBusySync(ctx.i18n.t('busy.kitchen.add'), () => loadRefKitchenSample(r.kind)); }; appendHiddenDemoCard(b); }); // S704: REF_KITCHENS poza galerią Przykładów // S442
  bindRoomsHoverPreview(ctx); try { roomsFilterUi.bindRoomsFilter(ctx); } catch (e) {} // S454: podglad demo na hover; S612: tagi + wyszukiwarka w Przykładach try { initShareGallery({ ctx, roomsFilterUi }); } catch (e) {}

  // S244: kuchnia szałwiowa w U — 3 ciągi (lewa: narożna 128×60 + zlew pod oknem + szuflady; tył: szuflady + szafka; prawa: lodówka w zabudowie + wysoka 2-skrzydłowa + szuflady + piekarnik pod blatem + narożna). Blat U monolit (dąb 40 mm, R10), podłoga marmur 'tile-marble', lamele za blatem, szafki górne do sufitu z LED COB.

  // S244: PRZYKŁAD — kuchnia szałwiowa w U (ze zdjęcia): fronty shaker m-sage18 + czarne gałki, blat dąb 40 mm, marmur 60×120.
  const loadKuchniaSzawlowaSample = () => {
    const prevMicro = beginDemoMicro();
    introDismiss();
    ctx.activeDemoSlug = 'kuchnia-szawlowa';
    setDemoProjectName(ctx.i18n.t('demo.kuchniaSzawlowa'));
    const room = ctx.KUCHNIA_SZAWLOWA_ROOM;
    ctx.$('room-w').value = room.width; ctx.$('room-h').value = room.height; ctx.$('room-d').value = room.depth;
    ctx.$('slope').value = 0; ctx.store.setSlope(0);
    ctx.$('slope-angle').value = 40; ctx.store.setSlopeAngle(40);
    resetBaseboardForSample();
    setSampleBand(ctx.kuchniaSzawlowaStyle());
    ctx.store.setShowRoom(true);
    if (ctx.$('room-show')) ctx.$('room-show').checked = true;
    ctx.store.clearOpenings();
    ctx.store.clearPlanWalls();
    ctx.store.setPlanStairs([]);
    ctx.store.setPlanLabels([{ x: 0, z: 0, name: ctx.i18n.t('demo.kuchniaSzawlowa') }]);
    ctx.store.setRoom({ width: room.width, height: room.height, depth: room.depth });
    ctx.store.state.elements = [];
    ctx.store.state.groups = [];
    ctx.store.state.hardware = [];
    ctx.kitchen.setKitchenRun(null);
    ctx.buildKuchniaSzawlowa();
    ctx.store.setSelectedId(null);
    ctx.store.setMultiSelect([]);
    ctx.afterStateChange();
    ctx.scene.updateGrid();
    ctx.scene.updateRoom();
    ctx.scene.buildScene();
    ctx.renderOpenings();
    ctx.applyWorkMode('presentation'); // S241b: przykład -> Prezentacja
    ctx.applyViewUI('persp');
    ctx.scene.frameRoom(); ctx.applySampleCamera(ctx.scene, ctx.store.state.name); applySampleShot(ctx.scene, ctx.store.state.name, 'hero', { w: room.width, d: room.depth, h: room.height }); // S494: start eye-level (hero 28–35 mm)
    endDemoMicro(prevMicro); // S505
    if (ctx.store.workMode === 'plan') ctx.drawPlanFull();
   ctx.saveDraftSoon();
  };

  // S372: PRZYKŁAD — Kuchnia WOW (2026): słupki dąb fluted (lodówka, piekarnik+mikrofala), oliwka mat bezuchwytowa (Gola/push), blat lastryko, zellige, ekspres w niszy z LED, lamele + półka na ceramikę, stół i lampy.
  const loadKuchniaWowSample = () => {
    const prevMicro = beginDemoMicro();
    introDismiss(); ctx.activeDemoSlug = 'kuchnia-wow'; setDemoProjectName(ctx.i18n.t('demo.kuchniaWow'));
    const room = ctx.KUCHNIA_WOW_ROOM;
    ctx.$('room-w').value = room.width; ctx.$('room-h').value = room.height; ctx.$('room-d').value = room.depth;
    ctx.$('slope').value = 0; ctx.store.setSlope(0); ctx.$('slope-angle').value = 40; ctx.store.setSlopeAngle(40);
    resetBaseboardForSample(); setSampleBand(ctx.kuchniaWowStyle()); ctx.store.setShowRoom(true);
    if (ctx.$('room-show')) ctx.$('room-show').checked = true;
    ctx.store.clearOpenings(); ctx.store.clearPlanWalls(); ctx.store.setPlanStairs([]);
    ctx.store.setPlanLabels([{ x: 0, z: 0, name: ctx.i18n.t('demo.kuchniaWow') }]);
    ctx.store.setRoom({ width: room.width, height: room.height, depth: room.depth });
    ctx.store.state.elements = []; ctx.store.state.groups = []; ctx.store.state.hardware = [];
    ctx.kitchen.setKitchenRun(null);
    ctx.buildKuchniaWow();
    ctx.store.setSelectedId(null); ctx.store.setMultiSelect([]);
    ctx.afterStateChange(); ctx.scene.updateGrid(); ctx.scene.updateRoom(); ctx.scene.buildScene(); endDemoMicro(prevMicro); ctx.renderOpenings();
    ctx.applyWorkMode('presentation'); // S241b: przykład -> Prezentacja
    ctx.applyViewUI('persp'); ctx.scene.frameRoom(); ctx.applySampleCamera(ctx.scene, ctx.store.state.name); applySampleShot(ctx.scene, ctx.store.state.name, 'hero', { w: room.width, d: room.depth, h: room.height }); ctx.scene.updateGridVisibility(); if (ctx.store.workMode === 'plan') ctx.drawPlanFull();ctx.saveDraftSoon(); // S385: osie XYZ ukryte w prezentacji
  };

  const loadRefKitchenSample = (kind) => ctx.refKitchens.loadRefKitchen(kind, { introDismiss, setDemoProjectName, setActiveSlug: (sl) => { ctx.activeDemoSlug = sl; }, afterStateChange: ctx.afterStateChange, applyWorkMode: ctx.applyWorkMode, applyViewUI: ctx.applyViewUI, scene: ctx.scene, renderOpenings: ctx.renderOpenings, drawPlanFull: ctx.drawPlanFull, saveDraftSoon: ctx.saveDraftSoon, applySampleCamera: ctx.applySampleCamera }); // S442
  // Ładowanie przykładu/pokoju: overlay postępu

  // Ładowanie przykładu/pokoju: overlay postępu

  // Ładowanie przykładu/pokoju: overlay postępu (ciężka synchronizacja sceny) po oddaniu klatki na overlay.
  const withBusySync = (text, fn) => {
    ctx.showBusy(text, { delay: 0 });
    const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (f) => setTimeout(f, 16);
    raf(() => setTimeout(() => { try { fn(); } finally { raf(() => setTimeout(ctx.hideBusy, 0)); } }, 0));
  };

  // S249: tryb telewizora (Samsung Tizen / pilot). Ekran startowy TV, galeria przykladow z podgladem 3D i czysta Prezentacja sterowana strzalkami. Domyslnie tryb Szybki (S211: bez swiatel, niski DPR).
  if (ctx.TV_MODE && !new URLSearchParams(location.search).has('share')) {
    const tvParams = new URLSearchParams(location.search);
    const tvDemo = ctx.parseDemoParams(location.search, ctx.ROOM_PRESETS);
    const tvInitial = 'home'; // S529: TV zawsze startuje ekranem wyboru (bez auto-startu sceny 3D po ?demo=)
    if (ctx.scene.setFastRender) ctx.scene.setFastRender(true);
    if (ctx.scene.setPhotoreal) ctx.scene.setPhotoreal(false);
    introDismiss(); // ekran startowy TV zastepuje intro (takze po powrocie z Prezentacji)
    // S249: TV — tlo sceny spojne z ekranem TV (brak czarnych pasow) + kadrowanie modelu.
    let tvBackdropTex = null;
    const tvPaintBackdrop = () => {
      try {
        if (!ctx.scene.scene || !ctx.THREE) return;
        if (!tvBackdropTex) {
          const c = document.createElement('canvas'); c.width = 32; c.height = 256;
          const g = c.getContext && c.getContext('2d');
          if (!g) return;
          const grd = g.createLinearGradient(0, 0, 0, 256);
          grd.addColorStop(0, '#1b1f2a'); grd.addColorStop(0.55, '#11141a'); grd.addColorStop(1, '#1b1611');
          g.fillStyle = grd; g.fillRect(0, 0, 32, 256);
          tvBackdropTex = new ctx.THREE.CanvasTexture(c);
          if (ctx.THREE.SRGBColorSpace) tvBackdropTex.colorSpace = ctx.THREE.SRGBColorSpace;
          tvBackdropTex.needsUpdate = true;
        }
        ctx.scene.scene.background = tvBackdropTex;
      } catch (e) {}
    };
    const tvShiftCam = (frac) => {
      const st = ctx.scene.getCamState ? ctx.scene.getCamState() : null;
      if (!st || !Array.isArray(st.pos) || !Array.isArray(st.target)) return;
      const vw = window.innerWidth || 1920, vh = window.innerHeight || 1080;
      const aspect = Math.max(0.5, vw / Math.max(1, vh));
      const off = [st.pos[0] - st.target[0], st.pos[1] - st.target[1], st.pos[2] - st.target[2]];
      const dist = Math.hypot(off[0], off[1], off[2]);
      if (!dist) return;
      const fwd = [-off[0] / dist, -off[1] / dist, -off[2] / dist];
      let rx = -fwd[2], rz = fwd[0];
      const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
      const shift = dist * aspect * frac;
      ctx.scene.setCamState({ pos: [st.pos[0] - rx * shift, st.pos[1], st.pos[2] - rz * shift], target: [st.target[0] - rx * shift, st.target[1], st.target[2] - rz * shift] });
    };
    const TV_SHOTS = ['Całość', 'Przód', 'Bok', 'Z góry', 'Zbliżenie'];
    let tvShotIndex = 0;
    const tvApplyShot = (idx, opts) => {
      const o = opts || {};
      const n = TV_SHOTS.length;
      tvShotIndex = ((Math.round(idx) % n) + n) % n;
      const name = TV_SHOTS[tvShotIndex];
      const presenting = o.presenting === true || (window.__tvMode && window.__tvMode.getScreen && window.__tvMode.getScreen() === 'presenting');
      const compact = (window.innerWidth || 1920) <= 1100;
      try {
        if (name === 'Z góry') {
          ctx.scene.frameRoom({ zoom: 0.84 });
          const st = ctx.scene.getCamState ? ctx.scene.getCamState() : null;
          if (st && Array.isArray(st.pos)) {
            const off = [st.pos[0] - st.target[0], st.pos[1] - st.target[1], st.pos[2] - st.target[2]];
            const dist = Math.hypot(off[0], off[1], off[2]) || 5000;
            ctx.scene.setCamState({ pos: [st.target[0] + 0.012 * dist, st.target[1] + dist, st.target[2] + 0.012 * dist], target: st.target });
          }
        } else {
          let zoom = 0.86;
          if (name === 'Zbliżenie') zoom = compact ? 0.68 : 0.7;
          else if (name === 'Przód') zoom = 0.78;
          else if (name === 'Bok') zoom = 0.78;
          else if (name === 'Całość') zoom = compact ? 0.8 : 0.86;
          ctx.scene.frameRoom({ zoom });
          if (name === 'Przód') ctx.scene.rotateView(-23);
          else if (name === 'Bok') ctx.scene.rotateView(67);
          if (!presenting) tvShiftCam(compact ? 0.11 : 0.09);
        }
      } catch (e) {}
      tvPaintBackdrop();
      return name;
    };
    const tvDayNight = () => {
      const btn = ctx.$('btn-daynight');
      if (btn) btn.click();
      tvPaintBackdrop();
      setTimeout(tvPaintBackdrop, 80);
      const cb = ctx.$('sun-enabled');
      return cb && !cb.checked ? 'night' : 'day';
    };
    const tvGetDayNight = () => {
      const cb = ctx.$('sun-enabled');
      return cb && !cb.checked ? 'night' : 'day';
    };
    const tvToggleFullscreen = () => {
      try {
        if (document.fullscreenElement) { if (document.exitFullscreen) document.exitFullscreen(); return false; }
        const el = document.documentElement;
        if (el && el.requestFullscreen) { const p = el.requestFullscreen(); if (p && p.catch) p.catch(() => {}); }
      } catch (e) {}
      return true;
    };
    const tvLoadExample = (slug, extra) => new Promise((resolve) => {
      const now = Date.now();
      const s0 = String(slug || '').trim().toLowerCase();
      // S529/S534: blokada tylko TEGO SAMEGO pokoju w trakcie ladowania; inny pokoj (np. biuro po mieszkaniu) laduje sie od razu — wczesniej blokada zostawiala stara scene z nowym tytulem (biuro -> mieszkanie).
      if (tvLoadExample._busyUntil && tvLoadExample._busySlug === s0 && now < tvLoadExample._busyUntil) { resolve({ ok: false, shot: TV_SHOTS[tvShotIndex], busy: true }); return; }
      tvLoadExample._busyUntil = now + 900;
      tvLoadExample._busySlug = s0;
      const req = ctx.parseDemoParams('?demo=' + encodeURIComponent(slug), ctx.ROOM_PRESETS);
      if (!req || !req.target) { resolve({ ok: false, shot: TV_SHOTS[tvShotIndex] }); return; }
      let ok = false;
      const mode = extra && extra.mode === 'presenting' ? 'presenting' : 'preview';
      const run = () => {
        try {
          const target = req.target;
          if (target.kind === 'preset') loadSampleRoom(target.name);
          else if (target.kind === 'parter') loadParterSample();
          else if (target.kind === 'mieszkanie') loadMieszkanieSample();
          else if (target.kind === 'kuchnia-szawlowa') loadKuchniaSzawlowaSample();
          else if (target.kind === 'kuchnia-wow') loadKuchniaWowSample(); else if (ctx.refKitchens.isRefKitchenKind(target.kind)) loadRefKitchenSample(target.kind);
          // S528: watchdog rozmiaru sceny na TV — sceny > TV_MAX_ELEMENTS nie sa pokazywane (pamiec telewizora).
          const tvCount = (ctx.store.state.elements || []).length;
          if (ctx.tvMode.tvSceneAllowed && !ctx.tvMode.tvSceneAllowed(tvCount)) {
            try { console.warn('[tv] Scena zbyt duza dla TV: ' + tvCount + ' elementow — pomijam (limit ' + ctx.tvMode.TV_MAX_ELEMENTS + ').'); } catch (e) {}
            try { ctx.store.applyProjectData(ctx.store.emptyState()); ctx.store.setSelectedId(null); if (ctx.store.hooks.afterStateChange) ctx.store.hooks.afterStateChange(); ctx.scene.frameRoom(); } catch (e) {}
            ok = false;
            return;
          }
          ctx.applyWorkMode('presentation');
          ctx.applyViewUI('persp');
          tvShotIndex = 0; // nowy pokoj startuje z domyslnego ujecia
          tvApplyShot(0, { presenting: mode === 'presenting' });
          ok = true;
        } catch (err) { console.warn('[tv] Nie udało się wczytać przykładu:', err); }
      };
      withBusySync('Wczytuję przykład…', run);
      setTimeout(() => resolve({ ok, shot: TV_SHOTS[tvShotIndex] }), 120);
    });
    const tvWalkPulse = {};
    window.__tvMode = ctx.tvMode.initTvMode({
      document, window,
      examples: ctx.tvMode.TV_EXAMPLES,
      initialScreen: tvInitial,
      slideParam: tvDemo && tvDemo.target ? tvDemo.slug : '',
      onExample: tvLoadExample,
      onDayNight: tvDayNight,
      getDayNight: tvGetDayNight,
      onShot: (dir) => tvApplyShot(tvShotIndex + (dir < 0 ? -1 : 1), { presenting: window.__tvMode && window.__tvMode.getScreen && window.__tvMode.getScreen() === 'presenting' }),
      onRotate: () => { try { ctx.scene.rotateView(15); tvPaintBackdrop(); } catch (err) {} },
      onFullscreen: tvToggleFullscreen,
      onEnterPresentation: () => tvApplyShot(tvShotIndex, { presenting: true }),
      onNew: () => {
        introDismiss();
        ctx.store.pushUndo('Nowy projekt');
        ctx.store.resetProjectDefaults();
        ctx.store.applyProjectData(ctx.store.emptyState());
        ctx.store.setSelectedId(null);
        ctx.store.setMultiSelect([]);
        ctx.store.hooks.afterStateChange();
        if (ctx.store.hooks.afterProjectLoad) ctx.store.hooks.afterProjectLoad();
        ctx.applyWorkMode('furniture');
        ctx.applyViewUI('persp');
        ctx.scene.frameRoom();
      },
      onLoad: () => { try { return ctx.api.openProjects(); } catch (err) { console.warn('[tv] openProjects:', err); return null; } },
      onCinema: (on) => { try { ctx.toggleCinema(!!on); } catch (err) {} },
      // S301: przycisk "Chodz/Stop" w doku TV + Play/Stop na pilocie + wskaznik myszy jako strzalki.
      t: (k) => { try { return ctx.i18n.t(k); } catch (err) { return k; } },
      onWalk: (want) => {
        try { return want ? ctx.setPresNavMode('walk', { persist: false }) : ctx.setPresNavMode('orbit', { persist: false }); }
        catch (err) { return false; }
      },
      onWalkKey: (action) => {
        const map = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', enter: 'Enter' };
        const code = map[action];
        if (!code || !ctx.scene.isWalking || !ctx.scene.isWalking()) return;
        if (code === 'Enter') { if (ctx.scene.walkInteract) ctx.scene.walkInteract(); return; }
        ctx.scene.setKey(code, true);
        clearTimeout(tvWalkPulse[code]);
        tvWalkPulse[code] = setTimeout(() => { try { ctx.scene.setKey(code, false); } catch (err) {} }, 180);
      },
      onPresent: () => { try { ctx.applyWorkMode('presentation'); } catch (err) {} },
      // S347: przycisk "Diagnostyka pilota" na ekranie startowym TV.
      onDiag: () => { try { if (window.__tvDiag) window.__tvDiag.open(); } catch (err) {} }
    });
    // S347: nakladka diagnostyczna "Test pilota / zdarzen TV" (?tvdiag=1 albo przycisk na ekranie startowym TV).
    try {
      window.__tvDiag = ctx.tvDiag.initTvDiag({
        document, window,
        onOpen: () => { try { if (window.__tvMode && window.__tvMode.setDiagOpen) window.__tvMode.setDiagOpen(true); } catch (err) {} },
        onClose: () => { try { if (window.__tvMode && window.__tvMode.setDiagOpen) window.__tvMode.setDiagOpen(false); if (window.__tvMode && window.__tvMode.restoreFocus) window.__tvMode.restoreFocus(); } catch (err) {} }
      });
      if (ctx.tvDiag.tvDiagWanted(location.search)) window.__tvDiag.open();
    } catch (err) { console.warn('[tv] diag:', err); }
    tvPaintBackdrop();
    // S534: TV 3D z ?demo=<slug> (wybor z ekranu lekkiego, np. Biuro) — otwiera wybrany pokoj po starcie UI.
    if (tvDemo && tvDemo.target && ctx.tvMode.tv3dEnabled && ctx.tvMode.tv3dEnabled(location.search)) {
      const tvIdx = (ctx.tvMode.TV_EXAMPLES || []).findIndex((ex) => ex.slug === tvDemo.slug);
      if (tvIdx >= 0) setTimeout(() => {
        try {
          if (!window.__tvMode) return;
          window.__tvMode.showGallery(tvIdx);
          window.__tvMode.openPreview(tvIdx);
        } catch (err) { console.warn('[tv] demo start:', err); }
      }, 60);
    }
  }
  // Sekcja "Przykłady" w menu hamburgera — skróty do popularnych pomieszczeń (pełna galeria w "Wszystkie przykłady…").
  const examplesMenuGroup = ctx.$('examples-menu-group');
  if (examplesMenuGroup) {
    const menuThumb = (name) => {
      const slug = ctx.ROOM_IMAGES[name];
      if (!slug) return '';
      const render = ctx.exampleRenderPhoto(slug); // S346: render offline, fallback ikona 3D
      const icon = 'icons/rooms/' + slug + '.png';
      return '<img class="fm-example-thumb' + (render ? ' fm-example-thumb--render' : '') + '" src="' + (render || icon) + '" data-fallback="' + icon + '" onerror="this.onerror=null;this.src=this.dataset.fallback" alt="">'; // S564: bez lazy
    };
    [0, 8, 1, 2, 4, 9, 10].forEach((i) => {
      const p = ctx.ROOM_PRESETS[i];
      if (!p) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fm-example';
      b.innerHTML = menuThumb(p.name) + '<span class="fm-example-body"><b>' + p.name + '</b><span class="tpl-sub">' + (p.w / 1000) + ' × ' + (p.d / 1000) + ' m</span></span>';
      b.onclick = () => { introDismiss(); withBusySync(ctx.i18n.t(/^Kuchnia/.test(p.name) ? 'busy.kitchen.add' : 'busy.room.loading'), () => loadRoomPreset(p)); };
      examplesMenuGroup.appendChild(b);
    });
    examplesMenuGroup.classList.remove('profile-hidden');
  }
  return { introDismiss, resetBaseboardForSample, setSampleBand, setDemoProjectName, loadRoomPreset, loadSampleRoom, be, bs, bm, bp, bx, br, bc, introDone, selectProfile, buildProfileCards, loadParterSample, rp, roomThumb, openRoomNew, createEmptyRoom, roomGroups, roomsGroupGrids, appendToRoomGroup, parterBtn, loadMieszkanieSample, mieszkanieBtn, kuchniaSzawlowaBtn, kuchniaWowBtn, loadKuchniaSzawlowaSample, loadKuchniaWowSample, loadRefKitchenSample, withBusySync, examplesMenuGroup };
}
