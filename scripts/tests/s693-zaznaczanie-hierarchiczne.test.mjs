// S693: zaznaczanie hierarchiczne w 3D — kuchnia (cały ciąg kitchenRunId) -> szafka/mebel (grupa) -> element składowy.
// Klik w element kuchni zaznacza całą kuchnię, kolejny klik szafkę, kolejny element; obrót kuchni obraca wszystkie szafki.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as sel from '../../public/js/selection-hierarchy.js';
import * as rg from '../../public/js/rotate-gizmo.js';
import * as mg from '../../public/js/move-gizmo.js';
import * as selBar from '../../public/js/sel-toolbar.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const POINTER = read('public/js/interaction-pointer.js');
const CORE = read('public/js/interaction-core.js');
const SCENE = read('public/js/scene.js');
const PROPS = read('public/js/props.js');
const AISEL = read('public/js/ai-selection.js');
const HTML = read('public/index.html');
const CSS = read('public/style.css');

function panel(id, x, z, gid) {
  const el = { id, type: 'panel', name: id === 'a' ? 'Płyta górna' : ('Płyta ' + id), width: 600, height: 720, thickness: 18, transform: { x: x || 0, y: 0, z: z || 0, rx: 0, ry: 0, rz: 0 } };
  if (gid) el.groupId = gid;
  return el;
}
function setup() {
  const st = store.emptyState('s693');
  st.elements = [
    panel('a', 0, 0, 'g1'), panel('b', 600, 0, 'g1'), panel('c', 200, 0, 'g1'),
    panel('d', 1200, 0, 'g2'), panel('e', 1500, 0, 'g2'),
    panel('x', 3000, 0, 'g3'), panel('y', 3300, 0, 'g3'),
    panel('z', 5000, 0)
  ];
  st.groups = [
    { id: 'g1', name: 'Szafka 600', memberIds: ['a', 'b', 'c'], kitchenRun: true, kitchenRunId: 'r1' },
    { id: 'g2', name: 'Szafka 300', memberIds: ['d', 'e'], kitchenRun: true, kitchenRunId: 'r1' },
    { id: 'g3', name: 'Regał', memberIds: ['x', 'y'] }
  ];
  store.setState(st);
  store.setSelectedId(null);
  store.setMultiSelect([]);
  store.setPickedGroup(false);
  store.setSelectionScope('element');
  return st;
}
// odzwierciedlenie applyClickSelection z interaction-pointer.js (czysta logika z selection-hierarchy)
function click(elId) {
  const el = store.getEl(elId);
  const cur = store.getEl(store.selectedId);
  const scope = sel.nextClickScope(el, cur, store.state.elements, store.state.groups, store.selectionScope);
  const members = sel.membersForScope(el, store.state.elements, store.state.groups, scope);
  store.setPickedGroup(scope !== 'element');
  store.setSelectionScope(scope);
  store.setMultiSelect(scope === 'element' ? [el.id] : members.map((m) => m.id));
  store.setSelectedId(el.id);
  return scope;
}

test('S693 (1): drabinka kliknięć kuchnia -> szafka -> element (i powrót) — wszystkie idki i poziomy', () => {
  setup();
  // 1. klik w element kuchni -> CAŁA kuchnia (obie szafki: g1 i g2, bez regału i luźnej płyty)
  assert.equal(click('a'), 'kitchen');
  assert.equal(store.selectionScope, 'kitchen');
  assert.equal(store.pickedGroup, true);
  assert.deepEqual(store.multiSelect.slice().sort(), ['a', 'b', 'c', 'd', 'e']);
  // 2. kolejny klik w tę samą szafkę -> pojedyncza szafka (grupa g1)
  assert.equal(click('a'), 'group');
  assert.equal(store.selectionScope, 'group');
  assert.deepEqual(store.multiSelect.slice().sort(), ['a', 'b', 'c']);
  assert.equal(store.selectedId, 'a');
  // 3. kolejny klik w element składowy -> element (płyta)
  assert.equal(click('b'), 'element');
  assert.equal(store.selectionScope, 'element');
  assert.equal(store.pickedGroup, false);
  assert.deepEqual(store.multiSelect, ['b']);
  // 4. kolejny klik w ten sam element -> z powrotem cała kuchnia (cykl)
  assert.equal(click('b'), 'kitchen');
  assert.deepEqual(store.multiSelect.slice().sort(), ['a', 'b', 'c', 'd', 'e']);
  // klik w inną szafkę przy zaznaczonej całej kuchni -> szafka tej szafki
  assert.equal(click('d'), 'group');
  assert.deepEqual(store.multiSelect.slice().sort(), ['d', 'e']);
  // klik w element innej szafki na poziomie grupy -> grupa tamtej szafki (rodzeństwo na tym samym poziomie)
  assert.equal(click('a'), 'group');
  assert.deepEqual(store.multiSelect.slice().sort(), ['a', 'b', 'c']);
});

test('S693 (2): inne ugrupowane rzeczy — grupa -> element; po Esc/kliku w puste wraca najwyższy poziom', () => {
  setup();
  assert.equal(click('x'), 'group'); // regał nie jest kuchnią: pierwszy klik = grupa
  assert.deepEqual(store.multiSelect.slice().sort(), ['x', 'y']);
  assert.equal(click('x'), 'element');
  assert.deepEqual(store.multiSelect, ['x']);
  assert.equal(click('x'), 'group');
  // luźna płyta bez grupy = element
  assert.equal(click('z'), 'element');
  assert.deepEqual(store.multiSelect, ['z']);
  // reset (Esc / klik w puste): czyścimy zaznaczenie -> następny klik w kuchnię znów wybiera całą kuchnię
  store.setMultiSelect([]); store.setPickedGroup(false); store.setSelectionScope('element'); store.setSelectedId(null);
  assert.equal(click('c'), 'kitchen');
  assert.equal(sel.defaultScopeFor(store.getEl('a'), store.state.groups), 'kitchen');
  assert.equal(sel.defaultScopeFor(store.getEl('x'), store.state.groups), 'group');
  assert.equal(sel.defaultScopeFor(store.getEl('z'), store.state.groups), 'element');
});

test('S693 (3): członkowie zaznaczenia dla poziomów (m membersForScope) i multi-select na poziomie', () => {
  const st = setup();
  const el = store.getEl('a'), groups = st.groups, els = st.elements;
  assert.deepEqual(sel.kitchenRunMembersOf(el, els, groups).map((m) => m.id).sort(), ['a', 'b', 'c', 'd', 'e'], 'cały ciąg kuchni');
  assert.deepEqual(sel.membersForScope(el, els, groups, 'group').map((m) => m.id).sort(), ['a', 'b', 'c']);
  assert.deepEqual(sel.membersForScope(el, els, groups, 'element').map((m) => m.id), ['a']);
  assert.equal(sel.kitchenRunIdOf(el, groups), 'r1');
  assert.equal(sel.kitchenRunIdOf(store.getEl('x'), groups), null);
  // ctrl+klik na poziomie kuchni dodaje/usunie całą kuchnię; na poziomie elementu tylko element
  store.setSelectionScope('kitchen'); store.setSelectedId('a');
  assert.equal(sel.clickLevelFor(store.getEl('d'), store.getEl('a'), els, groups, 'kitchen'), 'kitchen');
  store.setSelectionScope('element'); store.setSelectedId('b');
  assert.equal(sel.clickLevelFor(store.getEl('e'), store.getEl('b'), els, groups, 'element'), 'element');
  // setPickedGroup resetuje poziom; setSelectionScope ustawia pickedGroup
  store.setSelectionScope('kitchen');
  assert.equal(store.pickedGroup, true);
  store.setPickedGroup(false);
  assert.equal(store.selectionScope, 'element');
});

test('S693 (4): obrót zaznaczonej kuchni obraca WSZYSTKIE szafki wokół wspólnego środka; gizmo i przesuwanie widzą cały ciąg', () => {
  const st = setup();
  const el = store.getEl('a');
  // rotateTargetInfo z poziomem kitchen: wszyscy członkowie ciągu, wspólny środek
  const info = rg.rotateTargetInfo(el, st.elements, true, { scope: 'kitchen', groups: st.groups });
  assert.ok(info && info.group, 'cel obrotu = wiele elementów');
  assert.deepEqual(info.members.map((m) => m.id).sort(), ['a', 'b', 'c', 'd', 'e']);
  assert.ok(Math.abs(info.center.x - 750) < 1e-6, 'środek bryły kuchni x ≈ 750, jest ' + info.center.x);
  // nível grupa: tylko szafka g1; element: tylko płyta
  const gi = rg.rotateTargetInfo(el, st.elements, true, { scope: 'group', groups: st.groups });
  assert.deepEqual(gi.members.map((m) => m.id).sort(), ['a', 'b', 'c']);
  const ei = rg.rotateTargetInfo(el, st.elements, false, { scope: 'element', groups: st.groups });
  assert.deepEqual(ei.members.map((m) => m.id), ['a']);
  // symulacja rotateSelected('y'): wszystkie szafki obrócone o 90° wokół średniej pozycji (środek ciągu)
  const members = info.members;
  const origs = {};
  let cx = 0, cy = 0, cz = 0;
  members.forEach((m) => { origs[m.id] = Object.assign({}, m.transform); cx += m.transform.x; cy += m.transform.y; cz += m.transform.z; });
  cx /= members.length; cy /= members.length; cz /= members.length;
  rg.applyGroupRotation(members, 'y', Math.PI / 2, origs, { x: cx, y: cy, z: cz });
  for (const m of members) {
    assert.ok(Math.abs(m.transform.ry - Math.PI / 2) < 1e-6, m.id + ': obrócona orientacja o 90°');
  }
  // po obrocie o 90° wokół Y pozycje tworzą obrócony układ (a i e po przeciwnych stronach środka, dalej od c)
  const dist = (p, q) => Math.hypot((p.x - q.x), (p.z - q.z));
  const c0 = { x: cx, z: cz };
  assert.ok(Math.abs(dist(members[0].transform, c0) - Math.abs(0 - cx)) < 1e-6, 'odległość od środka zachowana');
  assert.ok(Math.abs((members[0].transform.x - cx) + (members[4].transform.x - cx)) < 1e-6, 'a i e symetrycznie wokół środka po obrocie');
  // moveTargetInfo z poziomem kitchen: strzałki przesuwają całą kuchnię, zaczepienie w środku bryły
  const st2 = setup();
  const mi = mg.moveTargetInfo(store.getEl('a'), st2.elements, true, { scope: 'kitchen', groups: st2.groups, multiSelect: [], boxOf: () => null });
  assert.ok(mi && mi.group, 'ruch = cała kuchnia');
  assert.deepEqual(mi.members.map((m) => m.id).sort(), ['a', 'b', 'c', 'd', 'e']);
  // źródła: rotateSelected i gizmo przekazują poziom + grupy; highlight kuchni
  assert.ok(POINTER.includes("import { membersForScope, kitchenRunMembersOf, kitchenRunIdOf, nextClickScope, defaultScopeFor, clickLevelFor } from './selection-hierarchy.js'"));
  assert.ok(POINTER.includes('function applyClickSelection(el)'));
  assert.ok(POINTER.includes("if (store.selectionScope === 'kitchen' && el.groupId)"));
  assert.ok(POINTER.includes('applyGroupRotation(members, axis, Math.PI / 2, origs, { x: cx, y: cy, z: cz });'));
  assert.ok(POINTER.includes("if (el.groupId && store.pickedGroup && store.selectionScope !== 'kitchen')"));
  assert.ok(CORE.includes('return membersForScope(el, elements, groups, scope);'), 'dragMembers: cała kuchnia przy przeciąganiu');
  assert.ok(CORE.includes('const info = rotateTargetInfo(el, store.state.elements, store.pickedGroup, { scope: store.selectionScope, groups: store.state.groups });'));
  assert.ok(CORE.includes('const info = moveTargetInfo(el, store.state.elements, store.pickedGroup, { multiSelect: store.multiSelect, scope: store.selectionScope, groups: store.state.groups, boxOf: (id) => elementWorldBox(id) });'));
  assert.ok(SCENE.includes('const info = rotateTargetInfo(el, store.state.elements, store.pickedGroup, { scope: store.selectionScope, groups: store.state.groups });'));
  assert.ok(SCENE.includes("store.selectionScope === 'kitchen' && store.pickedGroup && el.groupId"));
  assert.ok(AISEL.includes("store.selectionScope === 'kitchen' && el.groupId"), 'ai-selection: przesuwanie/obrót kuchni');
  assert.ok(AISEL.includes("const kitchenOn = store.selectionScope === 'kitchen' && !!el.groupId;"));
});

test('S693 (5): HUD/pasek zaznaczenia pokazuje poziom; i18n PL/EN; CSS', () => {
  const st = setup();
  i18n.setLang('pl');
  store.setSelectionScope('kitchen'); store.setSelectedId('a');
  assert.equal(selBar.selectionLevelText(store.getEl('a')), i18n.t('sel.level.kitchen'));
  assert.ok(selBar.selectionLevelText(store.getEl('a')).toLowerCase().includes('kuchnia'));
  store.setSelectionScope('group'); store.setSelectedId('a');
  assert.equal(selBar.selectionLevelText(store.getEl('a')), 'Szafka: Szafka 600');
  store.setSelectionScope('group'); store.setSelectedId('x');
  assert.equal(selBar.selectionLevelText(store.getEl('x')), 'Mebel: Regał');
  store.setSelectionScope('element'); store.setSelectedId('a');
  assert.equal(selBar.selectionLevelText(store.getEl('a')), 'Element: Płyta górna');
  i18n.setLang('en');
  store.setSelectionScope('kitchen'); store.setSelectedId('a');
  assert.equal(selBar.selectionLevelText(store.getEl('a')), 'Kitchen (whole)');
  i18n.setLang('pl');
  // pasek: klucz zamknięcia rozróżnia kuchnię od grupy (ale zachowuje stary format dla elementu/grupy)
  assert.equal(selBar.selToolbarKey({ selectedId: 'a', multiSelect: ['a'], pickedGroup: true, selectionScope: 'element' }), 'a|a|g');
  assert.equal(selBar.selToolbarKey({ selectedId: 'a', multiSelect: ['a', 'b'], pickedGroup: true, selectionScope: 'kitchen' }), 'a|a,b|g|kitchen');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  assert.ok(HTML.includes('id="sel-level"') && HTML.includes('class="sel-level hidden"'), 'etykieta poziomu w pasku zaznaczenia');
  assert.ok(CSS.includes('.sel-toolbar .sel-level {'), 'styl etykiety');
  assert.ok(selBar.selToolbarKey({ selectedId: 'e1', multiSelect: [], pickedGroup: false }) === 'e1||e', 'S509: stary klucz bez zmian');
  assert.ok(PROPS.includes("const kitchenScope = store.selectionScope === 'kitchen' && !!(el.groupId)"));
  assert.ok(PROPS.includes("kitchenScope ? t('sel.level.kitchen')"));
  // źródła: pasek dostaje poziom w updateSelToolbar
  const SB = read('public/js/sel-toolbar.js');
  assert.ok(SB.includes("lvl.dataset.level = store.selectionScope || 'element'"));
  assert.ok(SB.includes('function selectionLevelText(el)'));
});
