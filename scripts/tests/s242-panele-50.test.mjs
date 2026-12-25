import test from 'node:test';
import assert from 'node:assert/strict';
import * as floor from '../../public/js/floor-library.js';
import './helpers.mjs';

function makeRecorderCtx() {
  const ops = [];
  const gradient = { addColorStop: (off, color) => ops.push(['stop', off, color]) };
  return {
    ops,
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', globalAlpha: 1,
    save() { ops.push(['save']); },
    restore() { ops.push(['restore']); },
    beginPath() { ops.push(['begin']); },
    closePath() { ops.push(['close']); },
    clip() { ops.push(['clip']); },
    translate(x, y) { ops.push(['translate', x, y]); },
    rotate(a) { ops.push(['rotate', a]); },
    rect(x, y, w, h) { ops.push(['rect', x, y, w, h]); },
    fillRect(x, y, w, h) { ops.push(['fillRect', typeof this.fillStyle === 'string' ? this.fillStyle : 'grad', x, y, w, h]); },
    moveTo(x, y) { ops.push(['moveTo', x, y]); },
    lineTo(x, y) { ops.push(['lineTo', x, y]); },
    bezierCurveTo(...a) { ops.push(['bezier', ...a]); },
    ellipse(...a) { ops.push(['ellipse', ...a]); },
    stroke() { ops.push(['stroke', this.strokeStyle, this.lineWidth]); },
    fill() { ops.push(['fill', typeof this.fillStyle === 'string' ? this.fillStyle : 'grad']); },
    createLinearGradient(...a) { ops.push(['linGrad', ...a]); return gradient; },
    createRadialGradient(...a) { ops.push(['radGrad', ...a]); return gradient; }
  };
}

// Rekordowe rysowanie desek: clip -> translate(x, y) poprzedzone rect(x, y, w, h).
function plankRects(size, preset, kind) {
  const ctx = makeRecorderCtx();
  floor.drawFloor(ctx, size, preset, kind || 'color');
  const out = [];
  for (let i = 0; i < ctx.ops.length; i++) {
    const o = ctx.ops[i];
    if (o[0] === 'rect' && i + 1 < ctx.ops.length) {
      const next = ctx.ops[i + 1];
      // rect deski poprzedza clip i translate w drawPlankColor/Rough
      const after = ctx.ops[i + 2];
      const after2 = ctx.ops[i + 3];
      if (next[0] === 'clip' && after && after[0] === 'translate') {
        out.push({ x: o[1], y: o[2], w: o[3], h: o[4] });
      }
    }
  }
  return out;
}

test('S242: plankRowOffset — układ cegiełkowy 50% (rzędy parzyste 0, nieparzyste pół deski)', () => {
  assert.equal(floor.plankRowOffset(0, 1260), 0);
  assert.equal(floor.plankRowOffset(1, 1260), 630);
  assert.equal(floor.plankRowOffset(2, 1260), 0);
  assert.equal(floor.plankRowOffset(3, 1260), 630);
  assert.equal(floor.plankRowOffset(10, 1260), 0);
  assert.equal(floor.plankRowOffset(11, 1260), 630);
  assert.equal(floor.plankRowOffset(1, 1000), 500);
  assert.equal(floor.plankRowOffset(0, 1000), 0);
  // deterministyczne (brak losowości)
  for (let row = 0; row < 50; row++) {
    assert.equal(floor.plankRowOffset(row, 1260), floor.plankRowOffset(row, 1260));
  }
});

test('S242: panele — tileMm 2520 dzieli się przez plankL 1260, metryki spójne', () => {
  const planks = floor.presetsInGroup('planks');
  assert.ok(planks.length >= 8);
  for (const p of planks) {
    const m = floor.plankMetrics(p);
    assert.ok(m, p.id + ': metryki');
    assert.equal(p.tileMm % p.plankL, 0, p.id + ': tileMm dzieli się przez plankL');
    assert.equal(m.perRow * p.plankL, p.tileMm, p.id + ': perRow * plankL === tileMm');
    assert.equal(m.perRow, 2, p.id + ': 2 deski na rząd w kaflu 2520 mm');
    assert.equal(m.plankLenMm, 1260, p.id + ': długość deski 1260 mm');
    assert.equal(m.offsetMm, 630, p.id + ': przesunięcie 50% = 630 mm');
    assert.equal(m.offsetMm, p.plankL / 2);
    assert.equal(m.minLenMm, m.maxLenMm, p.id + ': deski równej długości (brak losowych krótkich)');
    assert.equal(m.minLenMm, m.plankLenMm);
    // końce desek w rzędzie zgodne mod tileMm (przesunięty rząd po pełnym tile wraca na ten sam offset)
    assert.equal((m.offsetMm + m.perRow * m.plankLenMm) % m.plankLenMm, m.offsetMm % m.plankLenMm);
    // ograniczona wariancja koloru (nie 8-12%)
    assert.ok(p.toneVar > 0 && p.toneVar <= 0.045, p.id + ': toneVar <= 4.5% (' + p.toneVar + ')');
    assert.ok(p.toneVar >= 0.02, p.id + ': toneVar nie zerowy (' + p.toneVar + ')');
    assert.ok(p.hueVar <= 1.5 && p.satVar <= 0.05, p.id + ': hue/sat ograniczone');
  }
});

test('S242: drawFloor rysuje deski równej długości z przesunięciem 50% w rzędach', () => {
  const size = 512;
  for (const id of ['oak-grey', 'oak-sonoma', 'walnut']) {
    const p = floor.getPreset(id);
    const m = floor.plankMetrics(p);
    const len = size / m.perRow;
    const rowH = size / m.rows;
    for (const kind of ['color', 'roughness']) {
      const rects = plankRects(size, p, kind);
      assert.ok(rects.length >= m.rows * m.perRow, id + '/' + kind + ': wszystkie deski narysowane');
      for (const r of rects) {
        assert.ok(Math.abs(r.w - len) < 1e-6, id + '/' + kind + ': stała długość deski ' + r.w.toFixed(2) + ' != ' + len.toFixed(2));
        assert.ok(Math.abs(r.h - rowH) < 1e-6, id + '/' + kind + ': stała wysokość rzędu');
        const row = Math.round(r.y / rowH);
        const want = floor.plankRowOffset(row, len);
        const eps = 1e-6;
        const off = ((r.x - want) % len + len) % len;
        assert.ok(off < eps || Math.abs(off - len) < eps, id + '/' + kind + ': x=' + r.x.toFixed(2) + ' w rzędzie ' + row + ' zgodny z offsetem ' + want.toFixed(2) + ' (mod ' + len + ')');
      }
      // rzędy parzyste i nieparzyste mają różne fazy: 0 i len/2
      const phases = new Set();
      for (const r of rects) {
        const row = Math.round(r.y / rowH);
        phases.add((row % 2) + ':' + (((r.x % len) + len) % len).toFixed(3));
      }
      assert.ok([...phases].some((s) => s.startsWith('0:0.000')), id + '/' + kind + ': parzyste startują od 0');
      assert.ok([...phases].some((s) => s.startsWith('1:' + (len / 2).toFixed(3))), id + '/' + kind + ': nieparzyste przesunięte o len/2');
    }
  }
});

test('S242: ten sam preset daje identyczną teksturę (determinizm) i swatch 168 px działa', () => {
  const p = floor.getPreset('oak-grey');
  const a = makeRecorderCtx(); const b = makeRecorderCtx();
  floor.drawFloor(a, 256, p, 'color');
  floor.drawFloor(b, 256, p, 'color');
  assert.deepEqual(a.ops, b.ops, 'deterministyczna tekstura paneli');
  const cv = floor.swatchCanvas(p, 168);
  assert.ok(cv && cv.width === 168 && cv.height === 168, 'swatch canvas 168 px');
  // swatch rysuje 13 rzędów × 2 deski
  const rects = plankRects(168, p, 'color');
  assert.ok(rects.length >= 26, 'swatch: deski narysowane (' + rects.length + ')');
  for (const r of rects) assert.ok(Math.abs(r.w - 84) < 1e-6, 'swatch: deska 84 px = 50% kafla 168 px');
});
