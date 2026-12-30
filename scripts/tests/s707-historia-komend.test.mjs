// S707: historia komend w linii komend — ArrowUp/Down, localStorage stolarz_cmd_history, limit 50, bez duplikatów pod rząd, szkic.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as h from '../../public/js/cmd-history.js';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');

function mkStorage(init) {
  const map = Object.assign({}, init || {});
  return { map, getItem: (k) => (k in map ? map[k] : null), setItem: (k, v) => { map[k] = String(v); }, removeItem: (k) => { delete map[k]; } };
}
function mkEnv(storage, initial) {
  const listeners = [];
  const input = { value: initial || '', addEventListener(type, fn, capture) { listeners.push({ type, fn, capture: !!capture }); }, setSelectionRange() {} };
  const doc = { getElementById: (id) => (id === 'cmd-input' ? input : null) };
  const win = { localStorage: storage };
  const api = h.initCmdHistory(doc, win);
  const key = (k) => {
    const ev = { key: k, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    listeners.filter((x) => x.type === 'keydown').forEach((x) => x.fn(ev));
    return ev;
  };
  return { input, api, key, listeners, storage };
}

test('S707 (1): push/normalize — limit 50, bez duplikatów pod rząd, puste pomijane, persist', () => {
  assert.equal(h.CMD_HISTORY_KEY, 'stolarz_cmd_history');
  assert.equal(h.CMD_HISTORY_MAX, 50);
  let list = [];
  list = h.pushCmdHistory(list, 'pomoc');
  list = h.pushCmdHistory(list, 'pomoc');
  assert.deepEqual(list, ['pomoc'], 'duplikat pod rząd pominięty');
  list = h.pushCmdHistory(list, '   ');
  assert.deepEqual(list, ['pomoc'], 'pusty/white-space nie dopisuje');
  list = h.pushCmdHistory(list, '  nowy  ');
  assert.deepEqual(list, ['pomoc', 'nowy'], 'trim');
  list = h.pushCmdHistory(list, 'pomoc');
  assert.deepEqual(list, ['pomoc', 'nowy', 'pomoc'], 'powtórka nie pod rząd jest dozwolona');
  let big = [];
  for (let i = 1; i <= 60; i++) big = h.pushCmdHistory(big, 'cmd ' + i);
  assert.equal(big.length, 50, 'limit 50');
  assert.equal(big[0], 'cmd 11', 'najstarsze wypadło');
  assert.equal(big[49], 'cmd 60', 'najnowsze na końcu');
  const st = mkStorage();
  assert.equal(h.writeCmdHistory(st, big), true);
  assert.deepEqual(h.readCmdHistory(st), big, 'zapis/odczyt localStorage');
  const broken = mkStorage({ stolarz_cmd_history: '{zly json' });
  assert.deepEqual(h.readCmdHistory(broken), [], 'uszkodzony JSON = pusta historia');
  const quota = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
  assert.equal(h.writeCmdHistory(quota, ['x']), false, 'brak miejsca = false bez wyjątku');
});

test('S707 (2): nawigator — Up/Down, szkic wraca przy pustej linii i przy edycji', () => {
  const hist = ['pomoc', 'nowy', 'ustaw blat 900'];
  const nav = h.createCmdHistoryNavigator(() => hist);
  assert.equal(nav.up(''), 'ustaw blat 900', 'Up z pustego -> najnowsza');
  assert.equal(nav.up('ustaw blat 900'), 'nowy', 'Up -> starsza');
  assert.equal(nav.up('nowy'), 'pomoc', 'Up -> najstarsza');
  assert.equal(nav.up('pomoc'), 'pomoc', 'Up na najstarszej zostaje');
  assert.equal(nav.down('pomoc'), 'nowy', 'Down -> nowsza');
  assert.equal(nav.down('nowy'), 'ustaw blat 900', 'Down -> najnowsza');
  assert.equal(nav.down('ustaw blat 900'), '', 'Down za najnowszą -> szkic (pusty)');
  assert.equal(nav.down(''), null, 'Down bez przeglądania nic nie robi');
  // szkic z wpisanym tekstem
  assert.equal(nav.up('szkic'), 'ustaw blat 900', 'Up zapamiętuje szkic');
  assert.equal(nav.getDraft(), 'szkic');
  assert.equal(nav.down('ustaw blat 900'), 'szkic', 'Down wraca do szkicu');
  // edycja w trakcie przeglądania
  assert.equal(nav.up('szkic'), 'ustaw blat 900');
  assert.equal(nav.down('ustaw blat 900 edytowane'), 'szkic', 'edycja + Down wraca do szkicu');
  // pusta linia w trakcie przeglądania
  assert.equal(nav.up('szkic2'), 'ustaw blat 900');
  assert.equal(nav.down(''), 'szkic2', 'pusta linia + Down wraca do szkicu');
  // Up po edycji zaczyna od najnowszej historii
  assert.equal(nav.up('szkic3'), 'ustaw blat 900');
  assert.equal(nav.up('ustaw blat 900 edyt'), 'ustaw blat 900', 'edycja + Up od najnowszej');
});

test('S707 (3): integracja #cmd-input — Enter dopisuje (także dyktowane nl), pusty Enter nie, persist, capture', () => {
  const storage = mkStorage();
  const e = mkEnv(storage);
  assert.ok(e.api, 'initCmdHistory podpięte');
  assert.ok(e.listeners.some((x) => x.type === 'keydown' && x.capture === true), 'nasłuch keydown w capture (przed wyczyszczeniem pola przez app.js)');
  // pusty Enter nie zapisuje
  e.input.value = '   ';
  e.key('Enter');
  assert.deepEqual(e.api.getHistory(), [], 'pusty Enter nie nadpisuje historii');
  assert.equal(storage.getItem(h.CMD_HISTORY_KEY), null, 'nic nie zapisano');
  // zwykłe komendy
  e.input.value = 'pomoc'; e.key('Enter');
  e.input.value = 'pomoc'; e.key('Enter'); // duplikat pod rząd
  e.input.value = 'panel'; e.key('Enter');
  assert.deepEqual(e.api.getHistory(), ['pomoc', 'panel']);
  assert.deepEqual(JSON.parse(storage.getItem(h.CMD_HISTORY_KEY)), ['pomoc', 'panel'], 'zapis w stolarz_cmd_history');
  // dyktowana komenda z S705 (nl "...")
  e.input.value = 'nl "Dodaj szafkę 600"'; e.key('Enter');
  assert.deepEqual(e.api.getHistory(), ['pomoc', 'panel', 'nl "Dodaj szafkę 600"'], 'dyktowana komenda w historii');
  // nawigacja w polu
  e.input.value = '';
  const up1 = e.key('ArrowUp');
  assert.equal(up1.defaultPrevented, true, 'Up przechwycony');
  assert.equal(e.input.value, 'nl "Dodaj szafkę 600"', 'Up pokazuje ostatnią komendę');
  e.key('ArrowUp'); assert.equal(e.input.value, 'panel');
  e.key('ArrowDown'); assert.equal(e.input.value, 'nl "Dodaj szafkę 600"');
  e.key('ArrowDown'); assert.equal(e.input.value, '', 'Down wraca do pustego szkicu');
  // szkic
  e.input.value = 'mój szkic';
  e.key('ArrowUp'); assert.equal(e.input.value, 'nl "Dodaj szafkę 600"');
  e.key('ArrowDown'); assert.equal(e.input.value, 'mój szkic', 'szkic przywrócony');
  // ponowne wczytanie strony (ta sama pamięć)
  const e2 = mkEnv(storage);
  assert.deepEqual(e2.api.getHistory(), ['pomoc', 'panel', 'nl "Dodaj szafkę 600"'], 'historia wczytana z localStorage');
  e2.input.value = ''; e2.key('ArrowUp');
  assert.equal(e2.input.value, 'nl "Dodaj szafkę 600"', 'historia dostępna po reloadzie');
});

test('S707 (4): limit historii w localStorage przez UI (50) + źródła + i18n bez zmian', () => {
  const storage = mkStorage();
  const e = mkEnv(storage);
  for (let i = 1; i <= 55; i++) { e.input.value = 'k' + i; e.key('Enter'); }
  assert.equal(e.api.getHistory().length, 50, 'limit 50 w pamięci');
  assert.equal(JSON.parse(storage.getItem(h.CMD_HISTORY_KEY)).length, 50, 'limit 50 w localStorage');
  assert.equal(e.api.getHistory()[0], 'k6', 'najstarsze usunięte');
  assert.ok(HTML.includes('<script type="module" src="js/cmd-history.js"></script>'), 'moduł w index.html');
  assert.ok(HTML.includes('id="cmd-input"'), 'pole linii komend bez zmian');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN (i18n bez zmian)');
});
