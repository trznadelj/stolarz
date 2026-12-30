// S630: snapshoty szkicu w localStorage — limit 24/projekt, pruning (auto najpierw, ręczne chronione),
// kompresja (allowlista pól + dedupe po hash), ostrzeżenie o bliskości limitu, kontrolki UI (lista, przywróć, usuń).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStorage, resetStore } from './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import { createDraft } from '../../public/js/draft.js';
import * as snaps from '../../public/js/snapshot-store.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const DRAFT = read('public/js/draft.js');
const APP = read('public/app.js');

function memStorage() {
  const m = new Map();
  return {
    getItem(k) { return m.has(String(k)) ? m.get(String(k)) : null; },
    setItem(k, v) { m.set(String(k), String(v)); },
    removeItem(k) { m.delete(String(k)); },
    clear() { m.clear(); },
    key(i) { return [...m.keys()][i] ?? null; },
    get length() { return m.size; }
  };
}
const snap = (i, kind) => ({ t: 1000 + i, name: 'Proj ' + i, data: JSON.stringify({ name: 'Proj ' + i, elements: [{ id: 'e' + i }] }), kind: kind || 'auto' });

test('S630 (1): kompresja — allowlista pól projektu, _serverId/śmieci usunięte, historia wersji max 20, dedupe po hash', () => {
  assert.equal(snaps.MAX_SNAPSHOTS, 24, 'limit 24 snapshoty/projekt');
  const big = {
    name: 'Kuchnia', elements: [{ id: 'a' }], materials: [{ id: 'm1' }],
    _ui: { selected: ['a'] }, selection: ['a'], unknownKey: 'x', _serverId: 'srv-1',
    versioning: { version: 3, history: Array.from({ length: 35 }, (_, i) => ({ version: i + 1, at: 't', hash: 'h' + i, author: '' })) }
  };
  const raw = JSON.stringify(big);
  const packed = snaps.compactSnapshotData(raw);
  const o = JSON.parse(packed);
  assert.equal(o.name, 'Kuchnia');
  assert.ok(Array.isArray(o.elements) && o.elements.length === 1, 'pola projektu zostają');
  assert.ok(Array.isArray(o.materials), 'materiały zostają');
  assert.equal(o._ui, undefined, 'pola UI usunięte');
  assert.equal(o.selection, undefined);
  assert.equal(o.unknownKey, undefined, 'nieznane pola usunięte');
  assert.equal(o._serverId, undefined);
  assert.equal(o.versioning.history.length, 20, 'historia wersji przycięta do 20');
  assert.ok(packed.length < raw.length, 'kompakt mniejszy (' + packed.length + ' < ' + raw.length + ')');
  assert.equal(snaps.snapshotHash('{"a":1}'), snaps.snapshotHash('{"a":1}'), 'stabilny hash');
  assert.notEqual(snaps.snapshotHash('{"a":1}'), snaps.snapshotHash('{"a":2}'));
  // normalizeSnapshot: stare wpisy bez kind => auto
  const n = snaps.normalizeSnapshot({ t: 5, data: '{"name":"x"}', name: 'x' });
  assert.equal(n.kind, 'auto');
  assert.equal(n.hash, snaps.snapshotHash('{"name":"x"}'));
  assert.equal(snaps.normalizeSnapshot({ t: 1, data: '' }), null);
});

test('S630 (2): limit 24 + pruning najstarszych auto, ręczne (manual) zachowane, dedupe i promocja do manual', () => {
  const st = memStorage();
  for (let i = 0; i < 40; i++) snaps.addSnapshot(st, snap(i, 'auto'));
  let list = snaps.readSnapshots(st);
  assert.equal(list.length, snaps.MAX_SNAPSHOTS, 'trzyma 24');
  assert.equal(list[0].t, 1000 + 16, 'najstarsze auto usunięte (zostaje 1016..1039)');
  assert.equal(list[list.length - 1].t, 1039, 'najnowszy zostaje');
  assert.equal(snaps.pruneSnapshots(list.map((x) => Object.assign({}, x, { t: x.t + 1 })), 24).pruned, 0);
  // ręczne chronione, nawet najstarsze
  const st2 = memStorage();
  snaps.addSnapshot(st2, snap(0, 'manual'));
  snaps.addSnapshot(st2, snap(1, 'manual'));
  snaps.addSnapshot(st2, snap(2, 'manual'));
  for (let i = 3; i < 45; i++) snaps.addSnapshot(st2, snap(i, 'auto'));
  const l2 = snaps.readSnapshots(st2);
  assert.equal(l2.length, 24);
  assert.equal(l2.filter((x) => x.kind === 'manual').length, 3, '3 ręczne przetrwały pruning');
  assert.ok(l2.some((x) => x.t === 1000) && l2.some((x) => x.t === 1002), 'najstarsze manualne nadal są');
  assert.ok(!l2.some((x) => x.t === 1003), 'najstarsze auto usunięte');
  // dedupe: ta sama treść nie dubluje wpisu
  const before = snaps.readSnapshots(st).length;
  const dup = snaps.addSnapshot(st, snap(39, 'auto'));
  assert.equal(dup.deduped, true);
  assert.equal(snaps.readSnapshots(st).length, before);
  // promocja istniejącego auto na manual (force)
  const st3 = memStorage();
  snaps.addSnapshot(st3, snap(1, 'auto'));
  const up = snaps.addSnapshot(st3, snap(1, 'manual'), { force: true });
  assert.equal(up.ok, true);
  const l3 = snaps.readSnapshots(st3);
  assert.equal(l3.length, 1);
  assert.equal(l3[0].kind, 'manual');
  // zapis do pełnego storage kończy się bezpiecznie (bez wyjątku)
  const full = { getItem() { return null; }, setItem() { throw new Error('QuotaExceededError'); }, removeItem() {}, key() { return null; }, length: 0 };
  const rfull = snaps.addSnapshot(full, snap(1, 'auto'));
  assert.equal(typeof rfull.ok, 'boolean');
});

test('S630 (3): usuwanie i czyszczenie snapshotów; wpisy z uszkodzonym JSON są pomijane', () => {
  const st = memStorage();
  snaps.addSnapshot(st, snap(1));
  snaps.addSnapshot(st, snap(2));
  snaps.addSnapshot(st, snap(3));
  const list = snaps.readSnapshots(st);
  const target = list[1];
  const res = snaps.removeSnapshot(st, target.t, target.hash);
  assert.equal(res.removed, 1);
  assert.equal(res.count, 2);
  assert.ok(!snaps.readSnapshots(st).some((x) => x.t === target.t), 'usunięty wpis znika');
  st.setItem(snaps.HIST_KEY, JSON.stringify([{ t: 1, data: '{}' }, null, { junk: 1 }, 'zły', { t: 2, data: JSON.stringify({ a: 1 }), kind: 'manual' }]));
  const l2 = snaps.readSnapshots(st);
  assert.equal(l2.length, 2, 'uszkodzone wpisy odfiltrowane');
  assert.equal(l2[1].kind, 'manual');
  assert.equal(snaps.clearSnapshots(st), true);
  assert.equal(st.getItem(snaps.HIST_KEY), null);
});

test('S630 (4): ostrzeżenie o bliskości limitu localStorage (80% / 95%) + statystyki snapshotów', () => {
  const st = memStorage();
  st.setItem('abc', 'x'.repeat(997)); // (3+997)*2 = 2000 B
  const u0 = snaps.storageUsage(st, 5000);
  assert.equal(u0.bytes, 2000);
  assert.equal(u0.pct, 40);
  assert.equal(u0.near, false);
  assert.equal(snaps.storageWarning(st, { limitBytes: 5000 }).warn, false);
  const warn = snaps.storageUsage(st, 2400); // 83%
  assert.equal(warn.near, true);
  assert.equal(warn.critical, false);
  const w = snaps.storageWarning(st, { limitBytes: 2400 });
  assert.equal(w.warn, true);
  assert.equal(w.key, 'draftHist.warnNear');
  const crit = snaps.storageWarning(st, { limitBytes: 2100 }); // 95.2%
  assert.equal(crit.critical, true);
  assert.equal(crit.key, 'draftHist.warnCritical');
  assert.ok(i18n.t(crit.key).includes('{pct}'), 'komunikat ma miejsce na procent');
  // domyślny limit 5 MB: 2,1 mln znaków ~4,2 MB => ostrzeżenie
  const st2 = memStorage();
  st2.setItem('big', 'x'.repeat(2100000));
  const def = snaps.storageWarning(st2);
  assert.equal(snaps.STORAGE_LIMIT_BYTES, 5 * 1024 * 1024);
  assert.equal(def.warn, true, 'przy domyślnym limicie 5 MB ostrzega');
  // statystyki
  const st3 = memStorage();
  snaps.addSnapshot(st3, snap(1, 'manual'));
  snaps.addSnapshot(st3, snap(2, 'auto'));
  const stats = snaps.snapshotStats(st3, { limitBytes: 5000 });
  assert.equal(stats.count, 2);
  assert.equal(stats.manual, 1);
  assert.equal(stats.auto, 1);
  assert.equal(stats.max, 24);
  assert.ok(stats.kb >= 0);
  assert.equal(stats.warningKey, '');
});

test('S630 (5): draft.js zapisuje auto-snapshoty i ręczne, usuwa; UI ma listę/przywróć/usuń + ostrzeżenie (PL/EN, CSS, index)', () => {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  templates.applyTemplate('komoda', { width: 1000, height: 800, depth: 420 }, { atX: 100, atZ: 50, noHook: true });
  const ops = createDraft({ afterStateChange: () => {}, closeFileMenu: () => {} });
  ops.saveDraftNow(); // auto snapshot (pierwszy)
  let hist = snaps.readSnapshots(localStorage);
  assert.equal(hist.length, 1, 'auto-snapshot po pierwszym szkicu');
  assert.equal(hist[0].kind, 'auto');
  assert.ok(hist[0].data.length > 20);
  // ręczny snapshot tej samej treści promuje auto na manual (dedupe po hash, bez dublowania)
  assert.equal(ops.saveSnapshotManual(), true, 'ręczny snapshot zapisany');
  hist = snaps.readSnapshots(localStorage);
  assert.equal(hist.length, 1, 'ta sama treść => promocja auto->manual, bez duplikatu');
  assert.equal(hist[0].kind, 'manual');
  // powtórny ręczny bez zmian nie dubluje
  assert.equal(ops.saveSnapshotManual(), true);
  assert.equal(snaps.readSnapshots(localStorage).length, 1, 'dedupe ręcznego');
  // zmiana projektu => kolejny ręczny snapshot obok poprzedniego
  store.state.name = 'Kuchnia L';
  assert.equal(ops.saveSnapshotManual(), true);
  assert.equal(snaps.readSnapshots(localStorage).length, 2, 'nowy ręczny snapshot dodany');
  assert.ok(snaps.readSnapshots(localStorage).every((x) => x.kind === 'manual'));
  // render nie rzuca w Node (brak DOM)
  assert.doesNotThrow(() => ops.renderDraftHistory());
  // źródła: draft.js używa snapshot-store, bez starego limitu 5 i inline JSON.parse
  assert.ok(DRAFT.includes("from './snapshot-store.js'"), 'draft.js importuje snapshot-store');
  assert.ok(DRAFT.includes('addSnapshot(localStorage, { t: now, name: s.name || \'\', data, kind: \'auto\' })'), 'auto-snapshot przez addSnapshot');
  assert.ok(DRAFT.includes("kind: 'manual' }, { force: true })"), 'ręczny snapshot force=manual');
  assert.ok(DRAFT.includes('removeSnapshot(localStorage, h.t, h.hash)'), 'usuń snapshot z listy');
  assert.ok(DRAFT.includes('storageWarning(localStorage)'), 'ostrzeżenie o pamięci w UI');
  assert.ok(DRAFT.includes('snapshotStats(localStorage)'), 'statystyki w UI');
  assert.ok(DRAFT.includes('readSnapshots(localStorage)'), 'lista z snapshot-store');
  assert.ok(!DRAFT.includes('while (hist.length > 5) hist.shift()'), 'stary limit 5 usunięty');
  assert.ok(!DRAFT.includes("localStorage.setItem('stolarz_draft_hist'"), 'brak ręcznego zapisu historii');
  // index.html: kontrolki w Historii szkiców i w panelu Wersja projektu
  for (const id of ['draft-hist-stats', 'draft-hist-warn', 'draft-hist-save', 'draft-history-list', 'ver-snapshots', 'ver-snap-stats', 'ver-snap-warn', 'ver-snap-save']) {
    assert.ok(HTML.includes('id="' + id + '"'), 'index.html ma #' + id);
  }
  assert.ok(HTML.includes('data-i18n="draftHist.save"') && HTML.includes('data-i18n="draftHist.snapshots"'), 'etykiety i18n');
  assert.ok(APP.includes('try { renderDraftHistory(); } catch (e) {} // S630:'), 'panel wersji renderuje snapshoty');
  assert.ok(APP.includes('const { refreshDraftButton, saveDraftSoon, renderDraftHistory, markRestored } = draftOps;'), 'destrukturyzacja bez zmian');
  // i18n PL/EN parytet nowych kluczy
  for (const k of ['draftHist.save', 'draftHist.delete', 'draftHist.kindAuto', 'draftHist.kindManual', 'draftHist.snapshots', 'draftHist.stats', 'draftHist.warnNear', 'draftHist.warnCritical', 'draftHist.saved', 'draftHist.deleted']) {
    const pl = i18n.tIn(k, 'pl'); const en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k, 'PL: ' + k);
    assert.ok(en && en !== k, 'EN: ' + k);
  }
  assert.ok(i18n.tIn('draftHist.stats', 'pl').includes('{count}') && i18n.tIn('draftHist.warnNear', 'pl').includes('{pct}'));
  // CSS: styl wiersza/ręcznej/ostrzeżenia + 44 px na telefonie
  const blk = CSS.slice(CSS.indexOf('/* === S630:'));
  assert.ok(blk.includes('.snap-warn') && blk.includes('.snap-warn.critical') && blk.includes('.snap-warn.hidden'), 'styl ostrzeżenia');
  assert.ok(blk.includes('.draft-hist-kind.manual') && blk.includes('.draft-hist-del') && blk.includes('.draft-hist-btns'), 'styl kontrolek');
  assert.ok(/@media \(max-width: 820px\) \{[\s\S]*min-height: 44px;[\s\S]*\}\s*$/.test(blk), '44 px na telefonie');
});
