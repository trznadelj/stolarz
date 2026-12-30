// S666 (regresja po S652): kreatory wnętrz szafy (#btn-wardrobe-2d, #btn-wardrobe-wizard) wróciły do Kreatorów i huba Dodaj
// obok „Szafa…” (#btn-closet); dialog Szafa ma edycję wnętrza (przycisk Edytuj szafę w props → ten sam dialog z parametrami).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as hub from '../../public/js/add-hub.js';
import * as closet from '../../public/js/closet.js';
import * as drc from '../../public/js/drc.js';
import * as bom from '../../public/js/bom.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const PROPS = read('public/js/props.js');
const WARD = read('public/js/wardrobe.js');
const WIZ = read('public/js/wardrobe-wizard.js');
const CLOSET = read('public/js/closet.js');

test('S666 (1): karty kreatorów wnętrz wróciły do Kreatorów (obok Szafa…) i do huba Dodaj — widoczne, nie w legacy-triggers', () => {
  const creators = HTML.slice(HTML.indexOf('id="tpl-creators"'), HTML.indexOf('id="templates-grid"'));
  for (const id of ['btn-closet', 'btn-wardrobe-2d', 'btn-wardrobe-wizard']) {
    assert.ok(creators.includes('id="' + id + '"'), 'Kreatory: widoczna karta #' + id);
    assert.ok(!creators.includes('profile-hidden" id="' + id + '"'), 'karta nie jest domyślnie ukryta: ' + id);
  }
  assert.ok(/id="btn-wardrobe-wizard"[^>]*class="[^"]*creator-card/.test(creators) && creators.includes('data-i18n="tpl.creatorWizard"') && creators.includes('data-i18n="tpl.creatorWizardDesc"'), 'karta „Kreator szafy — wnętrze i skos” z opisem');
  assert.ok(/id="btn-wardrobe-2d"[^>]*class="[^"]*creator-card/.test(creators) && creators.includes('data-i18n="tpl.creatorWardrobe"') && creators.includes('data-i18n="wiz.open2dDesc"'), 'karta „Szafa przesuwna — kreator 2D” z opisem (wymiary, skos, moduły wnętrza, 3D)');
  assert.ok(creators.includes('id="btn-closet"') && creators.includes('data-i18n="tpl.closet"'), 'nowy dialog Szafa… nadal w Kreatorach');
  const legacy = HTML.slice(HTML.indexOf('id="legacy-triggers"'), HTML.indexOf('<div id="layout">'));
  assert.ok(!legacy.includes('id="btn-wardrobe-2d"') && !legacy.includes('id="btn-wardrobe-wizard"'), 'karty usunięte z legacy-triggers');
  // hub Dodaj: kafle obok Szafa… (ah-closet)
  const hubSlice = HTML.slice(HTML.indexOf('id="add-hub"'), HTML.indexOf('<div id="layout">'));
  assert.ok(/id="ah-wardrobe-wizard"[^>]*data-ah-target="btn-wardrobe-wizard"/.test(hubSlice), 'kafelek huba → btn-wardrobe-wizard');
  assert.ok(/id="ah-wardrobe-2d"[^>]*data-ah-target="btn-wardrobe-2d"/.test(hubSlice), 'kafelek huba → btn-wardrobe-2d');
  assert.ok(hubSlice.includes('data-i18n="tpl.creatorWizard"') && hubSlice.includes('data-i18n="tpl.creatorWardrobe"'), 'etykiety kafli');
  const targets = hub.ADD_HUB_TARGETS.map((x) => x.target);
  assert.deepEqual(targets, ['btn-templates', 'btn-ai-furniture', 'file-import', 'btn-closet', 'btn-wardrobe-wizard', 'btn-wardrobe-2d', 'btn-kitchen', 'btn-kitchen-resume'], 'kolejność kafli: kreatory wnętrz zaraz po Szafa… (S692)');
  const markupTargets = [...hubSlice.matchAll(/data-ah-target="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(targets, markupTargets, 'ADD_HUB_TARGETS = markup huba');
});

test('S666 (2): karty otwierają właściwe dialogi — 2D edytor szafy (overlay-wardrobe) i kreator wnętrza/skosu (overlay-wizard); handler i profile bez zmian', () => {
  assert.ok(HTML.includes('id="overlay-wardrobe"'), 'okno edytora szafy 2D (wardrobe.js) w DOM');
  assert.ok(HTML.includes('id="overlay-wizard"'), 'okno kreatora szafy — wnętrze i skos (wardrobe-wizard.js) w DOM');
  // wardrobe.js: klik karty #btn-wardrobe-2d otwiera edytor (openWardrobe)
  assert.ok(/const b3 = \$\(['"]btn-wardrobe-2d['"]\);/.test(WARD), 'wardrobe.js wiąże #btn-wardrobe-2d');
  assert.ok(WARD.includes('openWardrobe();') && WARD.includes("export function openWardrobe()"), 'openWardrobe() otwiera overlay-wardrobe');
  // wardrobe-wizard.js: klik #btn-wardrobe-wizard otwiera overlay-wizard
  assert.ok(WIZ.includes("const b = $('btn-wardrobe-wizard');"), 'wardrobe-wizard.js wiąże #btn-wardrobe-wizard');
  assert.ok(WIZ.includes("$('overlay-wizard').classList.remove('hidden');"), 'kreator pokazuje overlay-wizard');
  assert.ok(APP.includes('initWardrobeWizard()'), 'app.js inicjalizuje kreator szafy');
  assert.ok(APP.includes("['btn-wardrobe-2d', cfg.wardrobeCard], ['btn-wardrobe-wizard', cfg.wardrobeCard]"), 'profile nadal sterują widocznością obu kart (wardrobeCard)');
  // edytor wnętrza: sekcje + moduły (drążek/półka/szuflady) i skos
  assert.ok(WARD.includes("['rail', 'shelf', 'drawer'].forEach((tp) => {"), 'edytor 2D: moduły wnętrza drążek/półka/szuflady');
  assert.ok(WARD.includes('wd-mod-list') && WARD.includes('wd-slope-mode'), 'edytor 2D: lista modułów wnętrza i skos');
  assert.ok(WIZ.includes("['hanging', 'wiz.type.hanging']") && WIZ.includes("['drawers', 'wiz.type.drawers']"), 'kreator szafy: sekcje wnętrza (wiszące/półki/mix/szuflady) + skos');
});

test('S666 (3): pełna edycja wnętrza szafy z dialogu Szafa… — przycisk Edytuj szafę w props, hook, wczytanie parametrów i podmiana w miejscu', () => {
  // props: przycisk dla grupy kind 'closet' (closetParams)
  assert.ok(PROPS.includes("const closetEditBtn = (kGrpBtn && (kGrpBtn.kind === 'closet' || kGrpBtn.closetParams)) ? '<button id=\"btn-edit-closet\""), 'props: przycisk Edytuj szafę dla grupy closet');
  assert.ok(PROPS.includes('closetEditBtn +'), 'przycisk wstawiony w panel props');
  assert.ok(PROPS.includes("const bcl = $('btn-edit-closet');") && PROPS.includes("if (store.hooks && store.hooks.openClosetGroup) store.hooks.openClosetGroup(grpId);"), 'klik → hooks.openClosetGroup');
  // app.js hook + closet.js editGidOverride
  assert.ok(APP.includes('store.hooks.openClosetGroup = async (gid) => {'), 'app.js: hook openClosetGroup');
  assert.ok(APP.includes("cl.openClosetDialog({ afterStateChange: () => afterStateChange(), setSelected: (id) => scene.setSelected(id), frameElements: (ids) => scene.frameElements(ids), afterBuild: () => buildNext.show() }, null, gid);"), 'hook otwiera dialog Szafa z gid do edycji');
  assert.ok(CLOSET.includes('export function openClosetDialog(ctx, preset, editGidOverride) {'), 'openClosetDialog przyjmuje editGidOverride');
  assert.ok(CLOSET.includes('(editGidOverride && store.getGroup && store.getGroup(editGidOverride) ? editGidOverride : findSelectedClosetGroup())'), 'editGid z przycisku lub zaznaczenia');
  // pola wnętrza w dialogu (sekcje, drążki/półki, szuflady, cargo, drzwi)
  for (const id of ['cl-widths', 'cl-hang', 'cl-drawers', 'cl-cargo', 'cl-door-mode', 'cl-slide-leaves', 'cl-doors', 'cl-w', 'cl-h', 'cl-d', 'cl-plinth']) assert.ok(HTML.includes('id="' + id + '"'), 'pole dialogu: #' + id);
  assert.ok(HTML.includes('value="long"') && HTML.includes('value="double"') && HTML.includes('value="mix"'), 'tryby wieszania (długie/podwójne/mix → drążki i półki)');
  assert.ok(CLOSET.includes('const slide = p.doors && p.doorMode === \'sliding\';') && CLOSET.includes('hangingDoubleModules(') && CLOSET.includes('drawersModules('), 'wnętrze: drążki/półki/szuflady/cargo w planerze');
  // runtime: utworzenie szafy → wczytanie do edycji → zmiana wnętrza → podmiana w miejscu (ten sam gid)
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 3500 });
  const first = closet.addCloset({ width: 2400, height: 2600, depth: 600, drawers: 3, cargo: 2, hangMode: 'mix', sectionWidths: [700, 828, 800], doorMode: 'hinge' }, { atX: 100, atZ: 50 });
  const gid = first.gid;
  assert.equal(first.summary.sections, 3, '3 sekcje');
  assert.ok(first.summary.rods >= 2 && first.summary.shelves >= 3 && first.summary.drawers === 3 && first.summary.cargo === 2, 'wnętrze: drążki/półki/szuflady/cargo');
  const grp = store.getGroup(gid);
  assert.equal(grp.kind, 'closet');
  assert.ok(grp.closetParams, 'grupa zapisuje parametry wnętrza');
  // edycja: wczytanie parametrów z grupy (to widzi dialog po kliknięciu Edytuj szafę)
  const inp = closet.closetInputFromGroup(gid);
  assert.equal(inp.drawers, 3); assert.equal(inp.cargo, 2); assert.equal(inp.hangMode, 'mix');
  assert.deepEqual(inp.sectionWidths, [700, 828, 800], 'sekcje wczytane');
  const beforeN = store.state.elements.filter((e) => e.groupId === gid).length;
  // zmiana wnętrza: 2 sekcje, tryb długi, 0 szuflad, 0 cargo, drzwi przesuwne 3 skrzydła
  const rep = closet.addCloset(Object.assign({}, inp, { sectionWidths: [1100, 1236], hangMode: 'long', drawers: 0, cargo: 0, doorMode: 'sliding', slideLeaves: 3 }), { replaceGid: gid });
  assert.equal(rep.gid, gid, 'podmiana w miejscu (ten sam gid)');
  assert.equal(rep.replaced, true);
  const els = store.state.elements.filter((e) => e.groupId === gid);
  assert.ok(els.length > 0 && els.length !== beforeN, 'elementy wnętrza przebudowane');
  assert.equal(rep.summary.sections, 2, 'nowe 2 sekcje');
  assert.equal(rep.summary.drawers, 0, 'szuflady usunięte');
  assert.equal(rep.summary.cargo, 0, 'cargo usunięte');
  assert.equal(rep.summary.doorMode, 'sliding');
  assert.equal(store.getGroup(gid).closetParams.hangMode, 'long');
  assert.equal(store.state.groups.filter((g) => g.id === gid).length, 1, 'jedna grupa o tym gid');
  // nadal 0 błędów DRC i BOM się liczy
  assert.equal(drc.runDRC().filter((x) => x.kind === 'error').length, 0, 'DRC 0 błędów po edycji wnętrza');
  assert.ok(bom.computeBOM().rows.length > 0, 'BOM po edycji wnętrza');
  // i18n
  for (const k of ['btn.closetEdit', 'tpl.creatorWizard', 'tpl.creatorWizardDesc', 'tpl.creatorWardrobe', 'wiz.open2dDesc']) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k && en && en !== k, 'klucz PL/EN: ' + k);
  }
  assert.equal(i18n.tIn('btn.closetEdit', 'pl'), 'Edytuj szafę (wnętrze, sekcje, drzwi)');
  assert.ok(/Edit wardrobe/.test(i18n.tIn('btn.closetEdit', 'en')));
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});
