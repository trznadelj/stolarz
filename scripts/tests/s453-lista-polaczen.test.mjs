// S453: wygodny wybór i zmiana typu łącznika — lista „Połączenia (N)” w panelu zestawu (props). 
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as drilling from '../../public/js/drilling.js';
import * as i18n from '../../public/js/i18n.js';
import { groupConnectors, setGroupConnectorsType, setConnectorType } from '../../public/js/connector-actions.js';
import { DEFAULT_ECCENTRIC_VARIANT, isConnType } from '../../public/js/connectors.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
function setupCabinet(kind) {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  const res = templates.applyTemplate(kind || 'komoda', {}, { atX: 100, atZ: 0, noHook: true });
  return { gid: res.gid, grp: store.getGroup(res.gid) };
}
function hw(b) { return { confirmat: b.hardware.confirmat, eccentric: b.hardware.eccentric, through: b.hardware.through }; }
function holeTotals() {
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  const types = {};
  for (const id in dm) {
    const p = dm[id];
    const arr = p.drawer ? [].concat(p.drawer.front || [], p.drawer.side1 || [], p.drawer.side2 || [], p.drawer.back || [], p.drawer.bottom || []) : (p.whole || []);
    arr.forEach((h) => { types[h.type] = (types[h.type] || 0) + 1; });
  }
  return types;
}

test('S453: groupConnectors/setGroupConnectorsType — łączniki zestawu i zbiorcza zmiana z jednym undo', () => {
  const { gid } = setupCabinet('komoda');
  const conns = groupConnectors(store.state.elements, gid);
  assert.ok(conns.length >= 4, 'komoda ma łączniki w zestawie (' + conns.length + ')');
  assert.equal(conns.every((c) => c.groupId === gid && isConnType(c.type)), true, 'tylko łączniki tej grupy');
  assert.equal(groupConnectors(store.state.elements, 'brak-grupy').length, 0);
  assert.equal(conns.every((c) => c.type === 'confirmat'), true, 'komoda: same konfirmaty na starcie');

  const b0 = bom.computeBOM(); const hw0 = hw(b0); const holes0 = holeTotals();
  const undoBefore = store.undoStack.length;
  const changed = setGroupConnectorsType(conns, 'eccentric', { undoLabel: 'test' });
  assert.equal(changed, conns.length, 'wszystkie łączniki zmienione');
  assert.equal(store.undoStack.length, undoBefore + 1, 'jeden wpis undo na całą akcję');
  for (const c of conns) {
    assert.equal(c.type, 'eccentric');
    assert.equal(c.variant, DEFAULT_ECCENTRIC_VARIANT, 'sensowny wariant mimośrodu');
  }
  const b1 = bom.computeBOM(); const hw1 = hw(b1); const holes1 = holeTotals();
  assert.equal(hw1.confirmat, hw0.confirmat - conns.length, 'BOM: konfirmaty zeszły do 0');
  assert.equal(hw1.eccentric, hw0.eccentric + conns.length, 'BOM: mimośrody doszły');
  assert.equal(holes1['confirmat-face'] || 0, (holes0['confirmat-face'] || 0) - conns.length, 'wiercenia: mniej otworów konfirmatu w licu o liczbę łączników');
  assert.equal(holes1['eccentric-tunnel'] || 0, (holes0['eccentric-tunnel'] || 0) + conns.length, 'wiercenia: tunele mimośrodu +N');
  assert.equal(setGroupConnectorsType(conns, 'eccentric'), 0, 'ten sam typ: bez zmian i bez undo');
  assert.equal(store.undoStack.length, undoBefore + 1, 'bez dodatkowego undo');

  store.undo();
  assert.equal(hw(bom.computeBOM()).confirmat, hw0.confirmat, 'undo: BOM wraca');
  assert.deepEqual(holeTotals(), holes0, 'undo: wiercenia wracają 1:1');
  assert.equal(groupConnectors(store.state.elements, gid).every((c) => c.type === 'confirmat'), true, 'undo: wszystkie znów konfirmat');
});

test('S453: lista „Połączenia (N)” w panelu zestawu — źródła i i18n', () => {
  const P = read('public/js/props.js');
  assert.ok(P.includes("id=\"asm-conns-details\""), 'sekcja <details> listy łączników');
  assert.ok(P.includes("t('c.listTitle').replace('{n}', String(groupConns.length))"), 'tytuł „Połączenia (N)”');
  assert.ok(P.includes('groupConnectors(store.state.elements, el.groupId)'), 'lista z łączników zestawu');
  assert.ok(P.includes('data-conn-pick=') && P.includes('data-conn-type=') && P.includes('data-conn-row='), 'wiersz: wybór + select typu');
  assert.ok(P.includes('data-conn-all="eccentric"') && P.includes('data-conn-all="confirmat"'), 'przyciski zbiorcze');
  assert.ok(P.includes('setConnectorType(conn, sel.value') && P.includes('setGroupConnectorsType(conns, nt'), 'zmiany przez connector-actions');
  assert.ok(P.includes('setSelected(cid)'), 'klik wiersza zaznacza łącznik w 3D');
  assert.ok(P.includes("t('c.listHint')"), 'podpowiedź o warstwie Łączenia / przeliczaniu');
  const A = read('public/js/connector-actions.js');
  assert.ok(A.includes('export function groupConnectors') && A.includes('export function setGroupConnectorsType'), 'helpery w connector-actions');
  i18n.setLang('pl');
  assert.equal(i18n.t('c.listTitle').replace('{n}', '12'), 'Połączenia (12)');
  assert.ok(/Wszystkie na mimośród/.test(i18n.t('c.allEccentric')));
  assert.ok(/Łączenia/.test(i18n.t('c.listHint')));
  i18n.setLang('en');
  assert.equal(i18n.t('c.listTitle').replace('{n}', '12'), 'Connections (12)');
  assert.ok(/All to eccentric/.test(i18n.t('c.allEccentric')));
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet PL/EN');
  i18n.setLang('pl');
});
