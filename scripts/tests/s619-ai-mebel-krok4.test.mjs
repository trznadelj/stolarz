// S619: AI mebel krok 4 — edycja istniejącego mebla („Popraw”), nowe typy (wnękowa/pod skos/narożna), pokrycie briefów PL.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as af from '../../public/js/ai-furniture.js';
import * as aapp from '../../public/js/app-ai-furniture.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function setup() {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 4000 });
  store.state.name = 'S619';
}

test('S619: nowe typy — szafa wnękowa, pod skos, narożna (aliasy + domyślne)', () => {
  assert.ok(af.FURNITURE_KINDS.includes('closet') && af.FURNITURE_KINDS.includes('sloped') && af.FURNITURE_KINDS.includes('corner'), 'kinds: closet/sloped/corner');
  let n = af.normalizeFurnitureBrief({ kind: 'szafa wnękowa', width: 2400, height: 2600, depth: 600 });
  assert.equal(n.ok, true, 'szafa wnękowa akceptowana');
  assert.equal(n.brief.kind, 'closet');
  assert.equal(n.brief.shelves, 2); assert.equal(n.brief.doors, 2); assert.equal(n.brief.rod, true, 'wnękowa ma drążek domyślnie');
  n = af.normalizeFurnitureBrief({ kind: 'pod skos', width: 1800, height: 2000, depth: 600, alcove: { height: 2500, slopeDeg: 30 } });
  assert.equal(n.ok, true, 'pod skos akceptowany');
  assert.equal(n.brief.kind, 'sloped');
  n = af.normalizeFurnitureBrief({ kind: 'narożna', width: 1600, height: 2000, depth: 600 });
  assert.equal(n.ok, true, 'narożna akceptowana');
  assert.equal(n.brief.kind, 'corner');
  assert.equal(n.brief.wing, 800, 'domyślne ramię 800');
  n = af.normalizeFurnitureBrief({ kind: 'corner', width: 1600, height: 2000, depth: 600, wing: 950 });
  assert.equal(n.brief.wing, 950);
  n = af.normalizeFurnitureBrief({ kind: 'corner', width: 1600, height: 2000, depth: 600, wing: 50 });
  assert.equal(n.ok, false, 'wing poza zakresem');
  assert.ok(n.errors.some((e) => e.code === 'wing_range'));
  // aliasy PL
  assert.equal(af.normalizeFurnitureBrief({ kind: 'garderoba', width: 1000, height: 2200, depth: 600 }).brief.kind, 'closet');
  assert.equal(af.normalizeFurnitureBrief({ kind: 'poddasze', width: 1000, height: 1800, depth: 600 }).brief.kind, 'sloped');
  assert.equal(af.normalizeFurnitureBrief({ kind: 'szafka narożna', width: 1200, height: 900, depth: 600 }).brief.kind, 'corner');
});

test('S619: budowa nowych typów — wnękowa (drążek), pod skos (alcove), narożna L (ramię z półkami)', () => {
  const closet = aapp.planFromBrief({ kind: 'closet', width: 2400, height: 2600, depth: 600 }, {});
  assert.equal(closet.ok, true, 'wnękowa: plan OK ' + JSON.stringify((closet.errors || []).slice(0, 2)));
  assert.equal(closet.plan.kind, 'closet');
  assert.equal(closet.plan.elements.filter((e) => e.key === 'rod').length, 1, 'drążek w szafie wnękowej');
  assert.equal(closet.plan.elements.filter((e) => e.type === 'door').length, 2);

  const sloped = aapp.planFromBrief({ kind: 'sloped', width: 1600, height: 1800, depth: 600, alcove: { width: 1700, height: 2500, depth: 650, slopeDeg: 30 } }, {});
  assert.equal(sloped.ok, true, 'pod skos: plan OK ' + JSON.stringify((sloped.errors || []).slice(0, 2)));
  assert.equal(sloped.plan.kind, 'sloped');
  assert.ok(sloped.plan.elements.length > 5);

  const corner = aapp.planFromBrief({ kind: 'corner', width: 1600, height: 2000, depth: 600, wing: 800 }, {});
  assert.equal(corner.ok, true, 'narożna: plan OK ' + JSON.stringify((corner.errors || []).slice(0, 2)));
  assert.equal(corner.plan.kind, 'corner');
  const wingEls = corner.plan.elements.filter((e) => /^Ramię:/.test(e.name || ''));
  assert.ok(wingEls.length >= 4, 'ramię narożnej ma elementy: ' + wingEls.length);
  assert.ok(wingEls.some((e) => /Ramię: Półka/.test(e.name)), 'ramię ma półki');
  assert.ok(corner.plan.elements.filter((e) => e.type === 'door').length === 2, 'drzwi korpusu głównego wg briefu');
  assert.ok(corner.plan.notes.some((x) => /Narożna \(L\)/.test(x)), 'nota o układzie L');
  // walidacja bezpośrednia też OK
  assert.equal(af.validateFurniturePlan(corner.plan, { kind: 'corner', width: 1600, height: 2000, depth: 600, wing: 800, shelves: 1, doors: 2 }).ok, true);
});

test('S619: briefFromElements odtwarza brief z istniejącego mebla (roundtrip)', () => {
  const p = af.buildFurniturePlan({ kind: 'wardrobe', width: 800, height: 2200, depth: 600, shelves: 2, doors: 2, drawers: 1, rod: true });
  const els = aapp.mapPlanToElements(p, { lang: 'pl', materialId: 'm-white18', groupId: 'g1' });
  const nb = af.briefFromElements(els);
  assert.equal(nb.ok, true, 'brief z elementów: ' + JSON.stringify((nb.errors || []).slice(0, 2)));
  assert.equal(nb.brief.kind, 'wardrobe');
  assert.equal(Math.round(nb.brief.width), 800);
  assert.equal(Math.round(nb.brief.height), 2200);
  assert.equal(Math.round(nb.brief.depth), 600);
  assert.equal(nb.brief.doors, 2);
  assert.equal(nb.brief.drawers, 1);
  assert.equal(nb.brief.shelves, 2);
  assert.equal(nb.brief.rod, true);
  assert.equal(nb.brief.thickness, 18);
});

test('S619: applyBriefEdit — typowe poprawki PL/EN (dodaj szufladę, zmień na 2 drzwi, podnieś o 100)', () => {
  const base = { kind: 'cabinet', width: 800, height: 2000, depth: 500, thickness: 18, shelves: 2, doors: 1, doorsOpenSide: 'left', drawers: 0, hasBack: true, plinth: 0, shelfPositions: null, rod: false, hangers: 0, legs: 0, legsHeight: 100, wing: 0, handle: 'auto', materialId: null, alcove: null, notes: '' };
  let r = af.applyBriefEdit(base, 'dodaj szufladę');
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.brief.drawers, 1);
  assert.equal(r.changes[0].field, 'drawers');
  r = af.applyBriefEdit(base, 'zmień na 2 drzwi');
  assert.equal(r.ok, true); assert.equal(r.brief.doors, 2);
  r = af.applyBriefEdit(base, 'podnieś o 100');
  assert.equal(r.ok, true); assert.equal(r.brief.height, 2100);
  r = af.applyBriefEdit(base, 'obniż o 50');
  assert.equal(r.ok, true); assert.equal(r.brief.height, 1950);
  r = af.applyBriefEdit(base, 'zmień szerokość na 900');
  assert.equal(r.ok, true); assert.equal(r.brief.width, 900);
  r = af.applyBriefEdit(base, 'zmniejsz głębokość o 50');
  assert.equal(r.ok, true); assert.equal(r.brief.depth, 450);
  r = af.applyBriefEdit(base, 'dodaj półkę');
  assert.equal(r.ok, true); assert.equal(r.brief.shelves, 3);
  r = af.applyBriefEdit(base, 'dodaj 2 szuflady');
  assert.equal(r.ok, true); assert.equal(r.brief.drawers, 2);
  r = af.applyBriefEdit(base, 'bez drzwi');
  assert.equal(r.ok, true); assert.equal(r.brief.doors, 0);
  r = af.applyBriefEdit(base, 'dodaj drążek');
  assert.equal(r.ok, true); assert.equal(r.brief.rod, true);
  r = af.applyBriefEdit(base, 'dodaj nóżki');
  assert.equal(r.ok, true); assert.equal(r.brief.legs, 4);
  r = af.applyBriefEdit(base, 'fronty bez uchwytów');
  assert.equal(r.ok, true); assert.equal(r.brief.handle, 'none');
  r = af.applyBriefEdit(base, 'add a drawer and raise by 100');
  assert.equal(r.ok, true); assert.equal(r.brief.drawers, 1); assert.equal(r.brief.height, 2100);
  r = af.applyBriefEdit(base, 'zrób coś fajnego');
  assert.equal(r.ok, false); assert.equal(r.error, 'edit_not_understood');
});

test('S619: edycja istniejącego mebla — Popraw podmienia właściwą grupę (ten sam gid), undo wraca', async () => {
  setup();
  const p = af.buildFurniturePlan({ kind: 'cabinet', width: 800, height: 720, depth: 500, shelves: 1, doors: 2, drawers: 0 });
  const els = aapp.mapPlanToElements(p, { lang: 'pl', materialId: 'm-white18', groupId: 'g1' });
  store.state.elements = els;
  store.state.groups = [{ id: 'g1', name: 'Szafka 800×720×500', memberIds: els.map((e) => e.id) }];
  store.setSelectedId(els[0].id);
  const ai = aapp.createAiFurniture({ runDRC: () => [], afterStateChange: () => {}, setSelected: () => {}, frameElements: () => {} });
  // bez wcześniejszego loadExisting — wybór z projektu wystarcza
  const r1 = await ai.editExisting('dodaj szufladę');
  assert.equal(r1.ok, true, JSON.stringify(r1));
  assert.equal(r1.applied, true, 'poprawka od razu zastosowana do istniejącego mebla');
  assert.equal(r1.changes[0].field, 'drawers');
  let members = store.state.elements.filter((e) => e.groupId === 'g1');
  assert.equal(members.filter((e) => e.type === 'drawer').length, 1, '1 szuflada po poprawce');
  assert.equal(members.filter((e) => e.type === 'door').length, 2, 'drzwi bez zmian');
  assert.ok(store.getGroup('g1'), 'grupa zachowana (ten sam gid)');
  const countBefore = members.length;
  const r2 = await ai.editExisting('podnieś o 100');
  assert.equal(r2.ok, true, JSON.stringify(r2));
  assert.equal(r2.applied, true);
  members = store.state.elements.filter((e) => e.groupId === 'g1');
  assert.equal(members.length, countBefore, 'liczba elementów bez duplikatów');
  const top = members.find((e) => /Wierzch|Top/.test(e.name || ''));
  assert.ok(top, 'wierzch istnieje');
  const maxY = Math.max(...members.filter((e) => e.type === 'panel').map((e) => { const b = af.elementAabb({ width: e.width, height: e.height, thickness: e.thickness, x: e.transform.x, y: e.transform.y, z: e.transform.z, rx: e.transform.rx, ry: e.transform.ry, rz: e.transform.rz }); return b ? b.max.y : 0; }));
  assert.ok(Math.abs(maxY - 820) <= 1.5, 'wysokość 820 mm po podniesieniu o 100: ' + maxY);
  const r3 = await ai.editExisting('zrób coś fajnego');
  assert.equal(r3.ok, false);
  assert.equal(r3.error, 'edit_not_understood', 'nieznana poprawka bez klucza → czytelny błąd');
  // undo wraca do stanu sprzed poprawki
  store.undo();
  const afterUndo = store.state.elements.filter((e) => e.groupId === 'g1');
  assert.ok(afterUndo.length > 0, 'undo przywraca grupę');
});

test('S619: briefFromText — pokrycie opisów PL (kuchnia, szafa, komoda, biurko, łóżko, regał, wnękowa, pod skos, narożna)', () => {
  let r = af.briefFromText('szafa wnękowa 2400x2600x600, 3 półki, 2 drzwi, drążek');
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.brief.kind, 'closet'); assert.equal(r.brief.width, 2400); assert.equal(r.brief.height, 2600); assert.equal(r.brief.depth, 600);
  assert.equal(r.brief.shelves, 3); assert.equal(r.brief.doors, 2); assert.equal(r.brief.rod, true);
  r = af.briefFromText('komoda 1000x900x450, 4 szuflady');
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.brief.kind, 'drawer-unit'); assert.equal(r.brief.drawers, 4);
  r = af.briefFromText('regał 900x1800x300, 4 półki');
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.brief.kind, 'shelf'); assert.equal(r.brief.shelves, 4); assert.equal(r.brief.doors, 0);
  r = af.briefFromText('biurko 1400x750x600');
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.brief.kind, 'cabinet'); assert.equal(r.brief.width, 1400); assert.equal(r.brief.height, 750); assert.equal(r.brief.depth, 600);
  r = af.briefFromText('kuchnia 2000x870x600, 2 szuflady, 2 drzwi');
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.brief.kind, 'cabinet'); assert.equal(r.brief.drawers, 2); assert.equal(r.brief.doors, 2);
  r = af.briefFromText('łóżko 2000x450x900');
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.brief.kind, 'bench');
  r = af.briefFromText('szafa pod skos 1600x1800x600');
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.brief.kind, 'sloped');
  r = af.briefFromText('szafka narożna 1600x2000x600');
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.brief.kind, 'corner');
  // brak wymiarów → pytania (nie wymyśla)
  r = af.briefFromText('komoda z szufladami');
  assert.equal(r.ok, false);
  assert.ok(r.questions.length >= 1);
});

test('S619: prompt (nowe typy + słowa PL), UI formularza i i18n PL/EN', () => {
  const prompt = af.buildFurniturePrompt('szafa wnękowa 2400x2600x600', { lang: 'pl' });
  for (const word of ['closet', 'sloped', 'corner', 'wing', 'szafa wnękowa', 'kuchnia', 'komoda', 'regał', 'biurko', 'łóżko', 'narożna']) {
    assert.ok(prompt.toLowerCase().includes(word.toLowerCase()), 'prompt zawiera: ' + word);
  }
  const html = read('public/index.html');
  for (const k of ['closet', 'sloped', 'corner']) assert.ok(html.includes('value="' + k + '" data-i18n="aiF.kind.' + k + '"'), 'opcja formularza: ' + k);
  const app = read('public/js/app-ai-furniture.js');
  assert.ok(app.includes('loadExisting') && app.includes('editExisting') && app.includes('briefFromElements') && app.includes('applyBriefEdit'), 'app-ai-furniture: edycja istniejącego');
  assert.ok(app.includes('aiBrief: session.brief'), 'brief zapisany w grupie');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['aiF.kind.closet', 'aiF.kind.sloped', 'aiF.kind.corner', 'aiF.existingLoaded', 'aiF.editNotUnderstood']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
});
