// S350: poprawki UI z filmu 17 v2 (S345) — gizmo/type-to-set (cyfry nie przełączają trybu), auto-Połączenie
// płyt w tej samej grupie bez duplikatów, kopia z Ctrl+drag z sufiksem nazwy, płyta przyległa nad/pod
// nie wchodzi w plecy, dymek gizmo bez starego snapu, szybkie otwórz/zamknij drzwi.
import test from 'node:test';
import { kitchenSource } from './kitchen-src.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import { contactPairs } from '../../public/js/snap-magnet.js';
import { duplicateForDrag } from '../../public/js/drag-duplicate.js';
import { panelWorldBox, adjacentSpec, addAdjacentPanel } from '../../public/js/panel-adjacent.js';
import { buildQuickCabinet } from '../../public/js/quick-cabinet.js';
import { autoConnectAfterDrop } from '../../public/js/auto-contact.js';
import { elementGroups } from './stubs/scene-stub.mjs';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTERACT = readInteractionSrc();
const APP = readAppSrc();
const PROPS = read('public/js/props.js');
const KITCHEN = kitchenSource();
const PLAN = read('public/js/plan.js');

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps == null ? 0.05 : eps), (msg || '') + ' (' + a + ' vs ' + b + ')');

function boxOverlap(a, b, eps) {
  const e = eps == null ? 0.05 : eps;
  return a.min.x < b.max.x - e && a.max.x > b.min.x + e &&
    a.min.y < b.max.y - e && a.max.y > b.min.y + e &&
    a.min.z < b.max.z - e && a.max.z > b.min.z + e;
}

// Bryły do scene.elementWorldBox (stub) — jak w scenie: Box(w,h,t) z transformacją płyty.
function injectBoxes() {
  elementGroups.clear();
  (store.state.elements || []).forEach((el) => {
    const t = el.transform || {};
    let g = null;
    if (['panel', 'door', 'frame'].indexOf(el.type) >= 0) {
      g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(el.width || 100, el.height || 100, el.thickness || 18), new THREE.MeshBasicMaterial()));
    } else if (['confirmat', 'eccentric', 'through'].indexOf(el.type) >= 0) {
      g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(12, 12, 40), new THREE.MeshBasicMaterial()));
    }
    if (!g) return;
    g.position.set(t.x || 0, t.y || 0, t.z || 0);
    g.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
    g.updateMatrixWorld(true);
    elementGroups.set(el.id, g);
  });
}

function buildGroupedCabinet(opts) {
  const built = buildQuickCabinet(Object.assign({ width: 600, height: 720, depth: 500, thickness: 18, shelves: 1, doors: 0, back: 'board', plinth: 0 }, opts || {}));
  const gid = 'g-cab';
  built.elements.forEach((e) => { e.groupId = gid; });
  store.state.elements = built.elements;
  store.state.groups = [{ id: gid, name: built.groupName, memberIds: built.elements.map((e) => e.id) }];
  injectBoxes();
  return built;
}

test('S350: gizmo type-to-set — cyfry, ., Backspace, Enter, Esc, X przechwycone (capture + stopImmediatePropagation)', () => {
  const start = INTERACT.indexOf("window.addEventListener('keydown', (e) => {\n    if (!stretch || !(stretch.moved || stretch.gizmo)) return;");
  assert.ok(start > 0, 'handler rozciągania znaleziony');
  const end = INTERACT.indexOf('}, true);', start);
  assert.ok(end > start, 'handler zarejestrowany z capture');
  const kd = INTERACT.slice(start, end + 10);
  assert.match(kd, /const swallow = \(\) => \{ e\.preventDefault\(\); if \(typeof e\.stopImmediatePropagation === 'function'\) e\.stopImmediatePropagation\(\); \};/, 'swallow = preventDefault + stopImmediatePropagation');
  const branches = [
    /if \(\/\^\[0-9\]\$\/\.test\(k\)\) \{[\s\S]*?swallow\(\);\s*return;/,
    /if \(k === '\.' \|\| k === ','\) \{[\s\S]*?swallow\(\);\s*return;/,
    /if \(k === 'Backspace'\) \{[\s\S]*?swallow\(\);\s*return;/,
    /if \(k === 'Enter' && !stretch\.typed\) \{ swallow\(\); return; \}/,
    /if \(k === 'Enter' && stretch\.typed\) \{[\s\S]*?swallow\(\);\s*return;/,
    /if \(k === 'Escape'\) \{\s*cancelStretchDrag\(\);\s*swallow\(\);\s*return;/,
    /if \(\/\^\[xX\*\]\$\/\.test\(k\)\) swallow\(\);/
  ];
  branches.forEach((re, i) => assert.match(kd, re, 'gałąź ' + i + ' przechwytuje klawisz'));
  const bare = kd.match(/e\.preventDefault\(\)/g) || [];
  assert.equal(bare.length, 1, 'preventDefault tylko wewnątrz swallow (każdy klawisz blokuje dalsze listenery)');
  // app.js nadal mapuje Digit1..4 na tryby — dlatego stopImmediatePropagation w capture jest konieczne
  assert.match(APP, /const modeByKey = \{ Digit1: 'plan', Digit2: 'construction', Digit3: 'furniture', Digit4: 'presentation' \};/);
  // Enter z wymiarem zostaje w tym samym trybie (handler nie woła applyWorkMode ani setToolUI)
  assert.match(kd, /applyTypedStretch\(parseFloat\(String\(stretch\.typed\)\.replace\(',', '\.'\)\)\);/);
  assert.ok(!/applyWorkMode|setToolUI/.test(kd), 'handler rozciągania nie zmienia trybu ani narzędzia');
  // analogiczne type-to-set: Ołówek (S341) i kreator kuchni mają stopImmediatePropagation; rzut — capture
  assert.match(INTERACT, /if \(!handlePencilKey\(e\)\) return;\s*e\.preventDefault\(\);\s*if \(typeof e\.stopImmediatePropagation === 'function'\) e\.stopImmediatePropagation\(\);/);
  assert.match(KITCHEN, /if \(e\.stopImmediatePropagation\) e\.stopImmediatePropagation\(\);\s*\}\s*,\s*true\);/);
  assert.match(PLAN, /if \(e\.stopPropagation\) e\.stopPropagation\(\);\s*\}\s*\}\s*,\s*true\);/);
});

test('S350: auto-Połączenie w tej samej grupie — wykrywa styk, dodaje konfirmaty, bez duplikatów i z toastem', () => {
  resetStore(store); i18n.setLang('pl');
  const built = buildGroupedCabinet();
  const shelf = built.shelves[0];
  assert.equal(shelf.groupId, 'g-cab');
  const pairList = contactPairs([shelf.id], store.state.elements, (id) => { const e = store.getEl(id); return e ? panelWorldBox(e) : null; }, { tol: 1, types: ['panel'], existing: store.state.elements });
  assert.ok(pairList.length >= 3, 'styk półki z bokami i plecami (ta sama grupa): ' + pairList.length);
  assert.ok(pairList.every((p) => store.getEl(p.b).groupId === 'g-cab'), 'pary w tej samej grupie są wykrywane');
  const connTypes = ['confirmat', 'eccentric', 'through'];
  const countConns = () => store.state.elements.filter((e) => connTypes.indexOf(e.type) >= 0).length;
  const before = countConns();
  const toastEl = { textContent: '', classList: { add() {}, remove() {} } };
  const origGet = document.getElementById;
  document.getElementById = (id) => (id === 'toast' ? toastEl : origGet.call(document, id));
  let res, res2;
  try {
    res = autoConnectAfterDrop([shelf.id]);
    res2 = autoConnectAfterDrop([shelf.id]);
  } finally {
    document.getElementById = origGet;
    clearTimeout(autoConnectAfterDrop._t);
  }
  assert.equal(res.created, pairList.length, 'po jednym konfirmacie na parę stykającą się');
  const added = store.state.elements.filter((e) => connTypes.indexOf(e.type) >= 0).slice(before);
  assert.equal(added.length, res.created);
  assert.ok(added.every((c) => c.type === 'confirmat' && Array.isArray(c.panelIds) && c.panelIds.length === 2 && c.panelIds.indexOf(shelf.id) >= 0), 'konfirmaty z panelIds [płyta, sąsiad]');
  assert.match(toastEl.textContent, new RegExp(String(res.created)), 'toast pokazuje liczbę dodanych łączników');
  assert.equal(res2.created, 0, 'powtórne auto-Połączenie nie duplikuje istniejących połączeń');
  assert.equal(countConns(), before + res.created);
  // przeciąganie całej grupy: styki wewnątrz niej nie są nowe — bez dodatkowych łączników
  const resAll = autoConnectAfterDrop(built.panels.map((p) => p.id), { silent: true });
  assert.equal(resAll.created, 0, 'przeciąganie całej grupy nie dodaje łączników między jej płytami');
});

test('S350: kopia z Ctrl+drag — nazwa z sufiksem, unikalne id, zachowanie grupy jak dotąd', () => {
  resetStore(store); i18n.setLang('pl');
  const el = store.newPanel({ name: 'Płyta 8', width: 564, height: 482, thickness: 18 });
  store.state.elements.push(el);
  const res = duplicateForDrag([el.id]);
  const copy = store.getEl(res.ids[0]);
  assert.ok(copy);
  assert.notEqual(copy.id, el.id, 'unikalne id');
  assert.equal(copy.name, 'Płyta 8 (kopia)', 'kopia ma sufiks nazwy');
  assert.equal(el.name, 'Płyta 8', 'oryginał bez zmian');
  assert.equal(copy.width, el.width);
  assert.equal(store.state.elements.length, 2, 'tylko kopia płyty (bez łączników)');
  i18n.setLang('en');
  const resEn = duplicateForDrag([el.id]);
  assert.equal(store.getEl(resEn.ids[0]).name, 'Płyta 8 (copy)');
  i18n.setLang('pl');
  // pełna kopia grupy: każda płyta z sufiksem, nowe id, nowa grupa (członkostwo jak dotąd)
  resetStore(store);
  const a = store.newPanel({ name: 'Bok lewy' }); a.groupId = 'g1';
  const b = store.newPanel({ name: 'Dno' }); b.groupId = 'g1';
  store.state.elements.push(a, b);
  store.state.groups.push({ id: 'g1', name: 'Szafka', memberIds: [a.id, b.id] });
  const full = duplicateForDrag([a.id, b.id]);
  assert.equal(full.ids.length, 2);
  const ca = store.getEl(full.ids[0]), cb = store.getEl(full.ids[1]);
  assert.equal(ca.name, 'Bok lewy (kopia)');
  assert.equal(cb.name, 'Dno (kopia)');
  assert.notEqual(ca.id, cb.id);
  assert.ok(ca.groupId && ca.groupId !== 'g1' && cb.groupId === ca.groupId, 'pełna kopia grupy w nowej grupie');
  assert.deepEqual(store.getGroup(ca.groupId).memberIds, full.ids);
});

test('S350: płyta przyległa nad/pod z Dna/Wierzchu nie wchodzi w plecy i zachowuje styk z bazową', () => {
  resetStore(store); i18n.setLang('pl');
  const built = buildGroupedCabinet();
  const bottom = built.panels.find((p) => p.name === i18n.t('n.bottom'));
  const top = built.panels.find((p) => p.name === i18n.t('n.top'));
  const back = built.panels.find((p) => p.name === i18n.t('n.back'));
  assert.ok(bottom && top && back, 'płyty znalezione');
  const backBox = panelWorldBox(back);
  const bottomBox = panelWorldBox(bottom);
  const topBox = panelWorldBox(top);
  // „Płyta nad” od Dna
  let spec = adjacentSpec(bottom, 'up');
  assert.ok(spec);
  assert.ok(!boxOverlap(spec.box, backBox), 'Płyta nad od Dna nie nachodzi na plecy');
  near(spec.box.min.z, backBox.max.z, 0.05, 'tył nowej płyty = lico pleców');
  near(spec.box.max.z, bottomBox.max.z, 0.05, 'przód równo z dnem');
  near(spec.box.min.y, bottomBox.max.y, 0.05, 'styk z dnem');
  near(spec.box.max.y, bottomBox.max.y + 18, 0.05, 'grubość 18 w górę');
  near(spec.height, 482, 0.1, 'głębokość D−T');
  near(spec.width, 564, 0.1);
  near(spec.z, 9, 0.1, 'środek Z na licu pleców');
  // „Płyta pod” od Wierzchu
  spec = adjacentSpec(top, 'down');
  assert.ok(spec);
  assert.ok(!boxOverlap(spec.box, backBox), 'Płyta pod od Wierzchu nie nachodzi na plecy');
  near(spec.box.min.z, backBox.max.z, 0.05);
  near(spec.box.max.z, topBox.max.z, 0.05);
  near(spec.box.max.y, topBox.min.y, 0.05, 'styk z wierzchem');
  near(spec.height, 482, 0.1);
  // Półka (już cofnięta do lica pleców) — głębokość bez zmian
  const shelfSpec = adjacentSpec(built.shelves[0], 'up');
  near(shelfSpec.height, 482, 0.1, 'półka: nadal 482');
  assert.ok(!boxOverlap(shelfSpec.box, backBox));
  // faktyczne dodanie: nowa płyta w tej samej grupie, styk z dnem, brak nachodzenia na plecy
  store.setSelectedId(bottom.id);
  const r = addAdjacentPanel('up', { afterStateChange() {}, setSelected() {} });
  assert.ok(r && r.panel);
  assert.equal(r.panel.groupId, 'g-cab');
  const nb = panelWorldBox(r.panel);
  assert.ok(!boxOverlap(nb, backBox), 'dodana płyta nad nie wchodzi w plecy');
  near(nb.min.y, bottomBox.max.y, 0.05, 'styk z płytą bazową');
  // bez grupy (luźne płyty): też dociąga do pleców, jeśli plecy stykają się z bazą
  resetStore(store);
  const built2 = buildQuickCabinet({ width: 600, height: 720, depth: 500, thickness: 18, shelves: 0, doors: 0, back: 'board', plinth: 0 });
  store.state.elements = built2.elements;
  const bottom2 = built2.panels.find((p) => p.name === i18n.t('n.bottom'));
  const back2 = built2.panels.find((p) => p.name === i18n.t('n.back'));
  const spec2 = adjacentSpec(bottom2, 'up');
  assert.ok(!boxOverlap(spec2.box, panelWorldBox(back2)), 'luźne płyty: nad od dna też bez nachodzenia na plecy');
  // cokół z przodu (plinth 80) nie może zostać pomylony z plecami
  resetStore(store);
  const built3 = buildGroupedCabinet({ plinth: 80 });
  const bottom3 = built3.panels.find((p) => p.name === i18n.t('n.bottom'));
  const back3 = built3.panels.find((p) => p.name === i18n.t('n.back'));
  const spec3 = adjacentSpec(bottom3, 'up');
  assert.ok(!boxOverlap(spec3.box, panelWorldBox(back3)), 'z cokołem: nad od dna bez nachodzenia na plecy');
  near(spec3.height, 482, 0.1, 'z cokołem: głębokość D−T (cokół nie mylony z plecami)');
});

test('S350: dymek gizmo — po wpisaniu wymiaru/Enter/Esc/puszczeniu nie zostaje stary snap', () => {
  const apply = INTERACT.slice(INTERACT.indexOf('function applyTypedStretch(v)'), INTERACT.indexOf('// Esc w trakcie rozciągania'));
  assert.ok(apply.length > 50, 'applyTypedStretch znaleziony');
  assert.match(apply, /stretch\.snap = null;/, 'wpisany wymiar kasuje snap');
  assert.match(apply, /stretch\.typedApplied = true;/);
  assert.match(INTERACT, /moved: false, pushed: false, typed: '', snap: null/, 'nowe przeciąganie startuje bez snapu');
  const cancel = INTERACT.slice(INTERACT.indexOf('function cancelStretchDrag()'), INTERACT.indexOf('function cancelStretchDrag()') + 900);
  assert.match(cancel, /hideGizmoBubble\(\)/, 'Esc ukrywa dymek');
  const upIdx = INTERACT.indexOf('if (stretch) {\n    const wasGizmo');
  assert.ok(upIdx > 0, 'gałąź puszczenia uchwytu');
  const up = INTERACT.slice(upIdx, upIdx + 450);
  assert.match(up, /if \(wasGizmo\) hideGizmoBubble\(\);/, 'puszczenie ukrywa dymek');
  assert.match(up, /stretch = null;/, 'stan rozciągania wyczyszczony');
  assert.match(INTERACT, /if \(stretch\) \{ stretch = null; showTypedHint\(''\); hideGizmoBubble\(\); \}/, 'pointercancel czyści dymek');
  // Enter czyści typed; dymek pokazuje snap tylko gdy stretch.snap != null
  assert.match(INTERACT, /if \(stretch\) \{ stretch\.typed = ''; stretch\.typedApplied = true; if \(stretch\.gizmo\) updateGizmoBubble\(\)/);
  const bubble = INTERACT.slice(INTERACT.indexOf('function updateGizmoBubble()'), INTERACT.indexOf('function clearGizmoHover()'));
  assert.match(bubble, /else if \(stretch\.snap\)/);
  assert.match(bubble, /i18nText\('gizmo\.snap'\)/);
});

test('S350: drzwi — szybki przycisk Otwórz/Zamknij u góry Właściwości i w menu PPM', () => {
  assert.match(PROPS, /const doorQuickHtml = doorOpenHtml \?/, 'przycisk szybki u góry (poza Zaawansowane…)');
  assert.match(PROPS, /id="btn-door-quick"/);
  assert.match(PROPS, /selSummary \+\s*doorQuickHtml \+/);
  assert.match(PROPS, /bindDoorBtn\(\$\('btn-door-quick'\), fn\)/);
  assert.match(APP, /el\.type === 'door' \|\| el\.type === 'drawer'\)\) html \+= item\('🚪 ' \+ \(el\.open \? i18n\.t\('p\.closeDoor'\) : i18n\.t\('p\.openDoor'\)\), 'doorToggle'\)/);
  assert.match(APP, /else if \(act === 'doorToggle'\) \{ if \(el && \(el\.type === 'door' \|\| el\.type === 'drawer'\)\) \{ el\.open = el\.open \? 0 : 1; store\.hooks\.refreshProps\(\); \} \}/);
  for (const k of ['p.openDoor', 'p.closeDoor']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'klucz ' + k + ' PL/EN');
  }
});

test('S350: i18n PL/EN (sufiks kopii), parytet i limity linii', () => {
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  assert.equal(i18n.tIn('dup.copySuffix', 'pl'), ' (kopia)');
  assert.equal(i18n.tIn('dup.copySuffix', 'en'), ' (copy)');
  assert.notEqual(i18n.tIn('dup.copySuffix', 'pl'), i18n.tIn('dup.copySuffix', 'en'));
  const appLines = APP.split(/\r?\n/).length;
  const sceneLines = read('public/js/scene.js').split(/\r?\n/).length;
  assert.ok(appLines < 5400, 'app.js ' + appLines + ' linii');
  assert.ok(sceneLines < 5450, 'scene.js ' + sceneLines + ' linii');
});
