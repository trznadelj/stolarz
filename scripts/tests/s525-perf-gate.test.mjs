import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeProbe, compareScenes, applyHistory, formatHistoryMarkdownRow, HISTORY_MD_HEADER,
  METRICS, SCENES, DEFAULT_SCENES, DEFAULT_THRESHOLD
} from '../../scripts/perf-gate.mjs';

const probeSample = {
  timestamp: '2026-12-28T19:00:00.000Z', base: 'http://192.168.0.1:8090', swVersion: 'stolarz-20261228-1904-805',
  targets: [{
    target: 'Strona główna (pusty pokój)', path: '/', httpStatus: 200, readyMs: 7484.4,
    nav: { ttfb: 16, dcl: 6763, load: 0, transfer: 203583, encoded: 203283, decoded: 203283 },
    fps: { fps: 13.6, frames: 41, elapsedMs: 3015, maxFrameMs: 375.1 },
    render: { calls: 63, triangles: 2659, lines: 3, points: 0 }, memory: { geometries: 33, textures: 11 }, elements: 0,
    requests: { count: 251, transfer: 6168466, encoded: 6093166, decoded: 6093166, jsCount: 247, cssCount: 1, gzipSavedPct: 0 }
  }]
};

test('S525: normalizeProbe — metryki z wyniku perf-probe', () => {
  const n = normalizeProbe(probeSample);
  assert.equal(n.error, null);
  assert.equal(n.readyMs, 7484);
  assert.equal(n.dcl, 6763);
  assert.equal(n.fps, 13.6);
  assert.equal(n.calls, 63);
  assert.equal(n.tris, 2659);
  assert.equal(n.transferKB, 6024);
  const bad = normalizeProbe({ targets: [{ path: '/?demo=x', error: 'Target closed' }] });
  assert.match(bad.error, /Target closed/);
  assert.ok(normalizeProbe({}).error);
});

test('S525: brak regresji przy tej samej/nieznacznej zmianie', () => {
  const prev = { '/': { readyMs: 7484, dcl: 6763, fps: 13.6, calls: 63, tris: 2659, transferKB: 6024 } };
  const cur = { '/': { readyMs: 7700, dcl: 6900, fps: 13.2, calls: 64, tris: 2700, transferKB: 6050 } };
  const r = compareScenes(prev, cur);
  assert.equal(r.regressions.length, 0);
  assert.equal(r.warnings.length, 0);
});

test('S525: prog szumu — zmiana >15% ale ponizej floor nie flaguje', () => {
  const prev = { '/': { readyMs: 7484, dcl: 6763, fps: 13.6, calls: 63, tris: 2659, transferKB: 6024 } };
  // readyMs +20% = +1497 ms (powyzej floor 500 ms) -> REGRESJA; calls +16% = +10 (powyzej floor 5) -> REGRESJA
  const r1 = compareScenes(prev, { '/': { readyMs: 9000, dcl: 6763, fps: 13.6, calls: 63, tris: 2659, transferKB: 6024 } });
  assert.equal(r1.regressions.length, 1);
  assert.equal(r1.regressions[0].key, 'readyMs');
  assert.equal(r1.regressions[0].worsePct, 20.3);
  const r2 = compareScenes(prev, { '/': { readyMs: 7484, dcl: 6763, fps: 13.6, calls: 80, tris: 2659, transferKB: 6024 } });
  assert.equal(r2.regressions.length, 1);
  assert.equal(r2.regressions[0].key, 'calls');
  // draw calls +2 (3%) -> ponizej progu
  const r3 = compareScenes(prev, { '/': { readyMs: 7484, dcl: 6763, fps: 13.6, calls: 65, tris: 2659, transferKB: 6024 } });
  assert.equal(r3.regressions.length, 0);
});

test('S525: FPS flaky — spadek >15% to warning, nie regresja (chyba ze --fps-strict)', () => {
  const prev = { '/': { readyMs: 7484, dcl: 6763, fps: 13.6, calls: 63, tris: 2659, transferKB: 6024 } };
  const cur = { '/': { readyMs: 7484, dcl: 6763, fps: 9.0, calls: 63, tris: 2659, transferKB: 6024 } };
  const r = compareScenes(prev, cur);
  assert.equal(r.regressions.length, 0);
  assert.equal(r.warnings.length, 1);
  assert.equal(r.warnings[0].key, 'fps');
  assert.ok(r.warnings[0].deltaPct < 0, 'FPS spadek pokazany jako minus');
  const strict = compareScenes(prev, cur, { fpsStrict: true });
  assert.equal(strict.regressions.length, 1);
  assert.equal(strict.regressions[0].key, 'fps');
});

test('S525: brak poprzedniego wpisu -> no-prev, bez regresji; blad sceny -> error', () => {
  const r = compareScenes({}, { '/': { readyMs: 7484, dcl: 6763, fps: 13.6, calls: 63, tris: 2659, transferKB: 6024 } });
  assert.equal(r.regressions.length, 0);
  assert.ok(r.rows.every((x) => x.status === 'no-prev'));
  const r2 = compareScenes({}, { '/': { error: 'Target closed' } });
  assert.equal(r2.rows[0].status, 'error');
});

test('S525: applyHistory — wpis per commit (aktualizuje ten sam commit, prev = poprzedni inny)', () => {
  let h = { version: 1, entries: [] };
  const a = applyHistory(h, { commit: 'aaa', timestamp: 't1', scenes: { '/': { readyMs: 7000 } } });
  h = a.history;
  assert.deepEqual(a.prevScenes, {});
  const b = applyHistory(h, { commit: 'bbb', timestamp: 't2', scenes: { '/': { readyMs: 9000 } } });
  assert.equal(b.prevScenes['/'].readyMs, 7000);
  h = b.history;
  // ten sam commit -> podmiana wpisu, prev nadal 'aaa'
  const c = applyHistory(h, { commit: 'bbb', timestamp: 't3', scenes: { '/': { readyMs: 9100 } } });
  assert.equal(c.history.entries.length, 2);
  assert.equal(c.prevScenes['/'].readyMs, 7000);
  assert.equal(c.history.entries[1].scenes['/'].readyMs, 9100);
});

test('S525: wiersz Markdown + naglowek historii + mapa scen', () => {
  const row = formatHistoryMarkdownRow({ timestamp: '2026-12-28T19:00:00.000Z', commit: 'abc1234', scene: '/', metrics: { readyMs: 7484, dcl: 6763, fps: 13.6, calls: 63, tris: 2659, transferKB: 6024 }, statusText: 'OK' });
  assert.match(row, /^\| 2026-12-28 19:00:00 \| abc1234 \| \/ \| 7484 \| 6763 \| 13\.6 \| 63 \| 2659 \| 6024 \| OK \|$/);
  assert.match(HISTORY_MD_HEADER, /\| Data \| Commit \| Scena \| Gotowa \(ms\)/);
  assert.ok(SCENES['/'] && SCENES['kuchnia-ref-01'] && SCENES['mieszkanie'] && SCENES['kuchnia-wow']);
  assert.deepEqual(DEFAULT_SCENES, ['/', 'kuchnia-ref-01']);
  assert.equal(DEFAULT_THRESHOLD, 15);
  assert.ok(METRICS.find((m) => m.key === 'readyMs').primary);
  assert.ok(METRICS.find((m) => m.key === 'fps').flaky);
});
