// S639: tryb „sterowanie piłą” — dla każdego arkusza czytelna lista kroków cięcia gilotynowego:
// poprzeczne/wzdłużne, podział w dwóch osiach, linia cięcia, rzaz, wymiary części przed/po cięciu,
// z poszanowaniem kierunku usłojenia (weryfikacja: żadna formatka z usłojeniem nie jest obrócona).
import { t } from './i18n.js';
import { tf, escLite } from './util.js';
import { DEFAULT_KERF, placedGrainAngle } from './cut.js';

const round1 = (v) => Math.round(v * 10) / 10;
const fmtN = (v) => String(round1(Number(v) || 0));
const sizeTxt = (w, h) => Math.round(w) + '×' + Math.round(h);

function netRect(r, kerf) {
  if (!r) return { w: 0, h: 0 };
  const k = Number(kerf) || 0;
  return { w: Math.max(0, Math.round((Number(r.w) || 0) - k)), h: Math.max(0, Math.round((Number(r.h) || 0) - k)) };
}

function itemsTxt(ids) {
  const arr = Array.isArray(ids) ? ids.filter(Boolean) : [];
  return arr.length ? arr.join(', ') : '—';
}

// Kroki cięcia jednego arkusza (na podstawie drzewa cięć z packAttempt: b.cuts).
export function sawStepsForBoard(group, board, opts) {
  const o = opts || {};
  const grp = group || {};
  const kerf = Number(o.kerf != null ? o.kerf : DEFAULT_KERF);
  const cuts = board && Array.isArray(board.cuts) ? board.cuts : [];
  const steps = [];
  cuts.forEach((c, i) => {
    const n = c.n != null ? c.n : (i + 1);
    const axis = c.axis === 'X' ? 'X' : 'Y';
    const dir = axis === 'X' ? 'rip' : 'cross'; // X = wzdłużne (pionowe), Y = poprzeczne (poziome)
    const stepKerf = c.kerf != null ? Number(c.kerf) : kerf;
    const line = Number(c.cut) || 0;
    const kind = c.kind || (/trim|przytnij/i.test(c.desc || '') ? 'trim' : ((Array.isArray(c.aItems) && c.aItems.length && Array.isArray(c.bItems) && c.bItems.length) ? 'cut' : 'waste'));
    const step = {
      n, kind, axis, dir, dirKey: 'cut.saw.' + dir,
      cut: round1(line), kerf: stepKerf, desc: c.desc || '', edge: c.edge || null,
      region: c.region ? { x: round1(c.region.x), y: round1(c.region.y), w: round1(c.region.w), h: round1(c.region.h) } : null
    };
    if (kind === 'trim') {
      const edgeTxt = t('cut.saw.edge.' + (step.edge || 'left'));
      step.text = tf('cut.saw.trimStep', { n, edge: edgeTxt, line: fmtN(line), kerf: fmtN(stepKerf) });
    } else if (kind === 'cut') {
      const a = Object.assign(netRect(c.a, stepKerf), { items: Array.isArray(c.aItems) ? c.aItems : [] });
      const b = Object.assign(netRect(c.b, stepKerf), { items: Array.isArray(c.bItems) ? c.bItems : [] });
      step.a = { w: a.w, h: a.h, items: a.items };
      step.b = { w: b.w, h: b.h, items: b.items };
      step.text = tf('cut.saw.cutStep', { n, dir: t(step.dirKey), line: fmtN(line), kerf: fmtN(stepKerf), a: sizeTxt(a.w, a.h), ai: itemsTxt(a.items), b: sizeTxt(b.w, b.h), bi: itemsTxt(b.items) });
    } else {
      const wr = c.waste || (c.a && c.b ? null : null);
      const nw = wr ? netRect(wr, stepKerf) : { w: 0, h: 0 };
      step.waste = { w: nw.w, h: nw.h };
      step.text = tf('cut.saw.wasteStep', { n, dir: t(step.dirKey), line: fmtN(line), kerf: fmtN(stepKerf), size: sizeTxt(nw.w, nw.h) });
    }
    steps.push(step);
  });
  return steps;
}

// Plan „sterowania piłą” dla całego rozkroju: arkusze → kroki + formatki + weryfikacja usłojenia.
export function sawPlan(plan, opts) {
  const o = opts || {};
  const kerf = Number(o.kerf != null ? o.kerf : DEFAULT_KERF);
  const ignoreGrain = !!o.ignoreGrain;
  const boards = [];
  let boardNo = 0;
  (Array.isArray(plan) ? plan : []).forEach((g) => {
    if (!g || !Array.isArray(g.boards)) return;
    const gw = Number(g.bw) || Number(o.boardW) || 0, gh = Number(g.bh) || Number(o.boardH) || 0;
    g.boards.forEach((b, bi) => {
      boardNo++;
      const steps = sawStepsForBoard(g, b, { kerf: o.kerf });
      const pieces = (b.placed || []).map((p) => ({
        nr: p.nr, name: p.name || p.nr, w: Math.round(Number(p.w) || 0), h: Math.round(Number(p.h) || 0),
        rotated: !!p.rotated, grainAngle: placedGrainAngle(p), grainLocked: p.rotatable === false
      }));
      let head = tf('cut.saw.head', { n: boardNo, mat: g.mat || '?', t: g.t || '?', w: Math.round(gw), h: Math.round(gh), kerf: fmtN(kerf) });
      if (g.remnant) head += ' ' + t('cut.saw.remnant');
      if (g.long) head += ' ' + t('cut.saw.long');
      boards.push({
        mat: g.mat || '?', matId: g.matId || null, t: g.t || 0, board: boardNo, boardIndex: bi + 1,
        bw: Math.round(gw), bh: Math.round(gh), grain: g.grain === true, remnant: !!g.remnant, long: !!g.long,
        kerf, steps, pieces, head
      });
    });
  });
  let violations = 0, stepCount = 0;
  boards.forEach((b) => {
    stepCount += b.steps.length;
    b.pieces.forEach((p) => { if (p.grainLocked && p.rotated && !ignoreGrain) violations++; });
  });
  return { boards, boardCount: boards.length, stepCount, grainViolations: violations, grainOk: violations === 0, kerf, ignoreGrain };
}

export function sawPlanText(plan, opts) {
  const sp = sawPlan(plan, opts);
  if (!sp.boardCount) return t('cut.saw.none');
  const L = [];
  sp.boards.forEach((b) => {
    L.push('=== ' + b.head + ' · ' + tf('cut.saw.grain', { g: t(b.grain ? 'cut.saw.grainYes' : 'cut.saw.grainNo') }) + ' · ' + tf('cut.saw.steps', { n: b.steps.length }) + ' ===');
    if (!b.steps.length) L.push('  ' + t('cut.saw.noSteps'));
    b.steps.forEach((s) => L.push('  ' + s.text));
  });
  L.push(tf('cut.saw.check', { n: sp.stepCount, g: t(sp.grainOk ? 'cut.saw.grainOk' : 'cut.saw.grainBad') }));
  return L.join('\n');
}

export function sawPlanHTML(plan, opts) {
  const sp = sawPlan(plan, opts);
  if (!sp.boardCount) return '<p class="hint">' + escLite(t('cut.saw.none')) + '</p>';
  let h = '';
  sp.boards.forEach((b) => {
    h += '<h3>' + escLite(b.head) + ' · ' + escLite(tf('cut.saw.grain', { g: t(b.grain ? 'cut.saw.grainYes' : 'cut.saw.grainNo') })) + '</h3>';
    h += '<ol class="sawsteps">';
    if (!b.steps.length) h += '<li class="hint">' + escLite(t('cut.saw.noSteps')) + '</li>';
    b.steps.forEach((s) => { h += '<li data-kind="' + escLite(s.kind) + '">' + escLite(s.text) + '</li>'; });
    h += '</ol>';
  });
  h += '<p class="hint">' + escLite(tf('cut.saw.check', { n: sp.stepCount, g: t(sp.grainOk ? 'cut.saw.grainOk' : 'cut.saw.grainBad') })) + '</p>';
  return h;
}

export function sawPlanCSV(plan, opts) {
  const sp = sawPlan(plan, opts);
  const L = ['Arkusz;Material;Grubosc;Krok;Typ;Kierunek;Linia;Rzaz;Opis'];
  sp.boards.forEach((b) => {
    b.steps.forEach((s) => {
      L.push([b.board, b.mat, b.t, s.n, s.kind, s.dir, s.cut, s.kerf, String(s.text).replace(/;/g, ',')].join(';'));
    });
  });
  return L.join('\n');
}
