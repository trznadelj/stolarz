// Wspólny generator kroków montażu (instrukcja 2D assembly.html + tryb AR „Montuj w AR”, S111).
// Czysta logika (bez DOM/three.js) — testowalna w Node.
import { t } from './i18n.js';
import { drawerSystemFor } from './drawer-systems.js';

export function tf(key, vars) {
  let s = t(key);
  if (vars) Object.keys(vars).forEach((k) => { s = s.split('{' + k + '}').join(String(vars[k])); });
  return s;
}

// Podsumowanie okuć do nagłówka instrukcji (np. „Konfirmaty: 12 szt. • Zawiasy: 4 szt.”).
export function hardwareSummary(hardware) {
  const hw = hardware || {};
  const hwName = (k) => { const key = 'hw.' + k; const nm = t(key); return (nm && nm !== key) ? nm : k; };
  return Object.keys(hw).filter((k) => hw[k] > 0)
    .map((k) => hwName(k) + ': ' + hw[k] + ' ' + t('bom.pieces')).join(' • ');
}

function uniq(arr) {
  const out = [], seen = new Set();
  (arr || []).forEach((v) => { if (v != null && v !== '' && !seen.has(v)) { seen.add(v); out.push(v); } });
  return out;
}

// Zbiorcze zestawienie prowadnic szuflad w meblu („Prowadnica kulkowa ... 500 mm × 2”).
function runnerSummary(drawerRows) {
  const counts = new Map(), order = [], seen = new Set();
  (drawerRows || []).forEach((r) => {
    const key = r.elId || r.name;
    if (seen.has(key)) return;
    seen.add(key);
    const sys = r.runner ? drawerSystemFor({ runner: r.runner }) : null;
    const len = Number(r.runnerLength) || 0;
    const label = ((sys && sys.name) ? sys.name : t('bom.runners')) + (len ? ' ' + len + ' mm' : '');
    if (!counts.has(label)) { counts.set(label, 0); order.push(label); }
    counts.set(label, counts.get(label) + 1);
  });
  return order.map((k) => k + ' × ' + counts.get(k)).join(', ');
}

// S162: liczba otworów prowadnic (runner, Ø5) w kroku — osobno korpus i boki szuflad.
function runnerHoleCounts(rows) {
  let carcass = 0, drawer = 0;
  (rows || []).forEach((r) => {
    const n = (r.holes || []).filter((h) => h && h.type === 'runner').length;
    if (!n) return;
    if (r.elType === 'drawer' || /szuflad|drawer/i.test(r.kind || '')) drawer += n;
    else carcass += n;
  });
  return { total: carcass + drawer, carcass, drawer };
}

// Buduje kroki montażu z wierszy BOM.
// opts.hardware — podsumowanie okuć z computeBOM (do kroku „Przygotowanie”).
// Krok: { key, group, title, text, hl: [nr pozycji], rows: [wiersze], elIds: [id elementów sceny], partNames: [nazwy części] }
export function buildAssemblySteps(rows, opts) {
  const o = opts || {};
  const hwText = hardwareSummary(o.hardware);
  const steps = [];
  const add = (key, title, text, group, hlRows) => {
    const rr = hlRows || [];
    steps.push({
      key, title, text, group: group || null,
      hl: rr.map((r) => r.nr),
      rows: rr,
      elIds: uniq(rr.map((r) => r.elId)),
      partNames: uniq(rr.map((r) => r.name))
    });
    return steps[steps.length - 1];
  };
  add('prep', t('asm.prep.title'), tf('asm.prep.text', { hw: hwText || t('asm.prep.noHw') }), null, []);

  const furnOf = (r) => (r.furniture && r.furniture !== '-' ? r.furniture : t('asm.otherGroup'));
  const groups = [], gmap = {};
  (rows || []).forEach((r) => {
    const f = furnOf(r);
    if (!gmap[f]) { gmap[f] = { name: f, rows: [] }; groups.push(gmap[f]); }
    gmap[f].rows.push(r);
  });
  const names = (rs) => rs.map((r) => r.nr + ' ' + r.name).join(', ');
  const byName = (rs, re) => rs.filter((r) => re.test(r.name || '') || re.test(r.kind || ''));

  groups.forEach((g) => {
    const allRows = g.rows;
    // Szuflady (części skrzyń: front/bok/tył/dno szuflady) mają osobny, pracochłonny etap
    const drawerRows = allRows.filter((r) => r.elType === 'drawer' || /szuflad|drawer/i.test(r.kind || ''));
    const rs = allRows.filter((r) => drawerRows.indexOf(r) < 0);
    const sides = byName(rs, /^bok|side/i);
    const bottom = byName(rs, /^dno|bottom/i);
    const top = byName(rs, /^wierzch|top/i);
    const shelvesAll = byName(rs, /^półka|shelf/i);
    const trackShelf = shelvesAll.filter((r) => /pod stelaż|track/i.test(r.name || ''));
    const shelves = shelvesAll.filter((r) => trackShelf.indexOf(r) < 0);
    const backs = byName(rs, /^tył|plecy|back|mdf/i);
    const slidingRows = byName(rs, /przesuw|sliding/i);
    const fronts = byName(rs, /^drzwi|front|door/i).filter((r) => slidingRows.indexOf(r) < 0);
    const hanging = byName(rs, /drążek|drązek|hanging rail/i);
    const rails = byName(rs, /^wieniec|rama|belka|rail|frame/i).filter((r) => hanging.indexOf(r) < 0);
    const legs = byName(rs, /noga|leg/i);
    const push = (key, title, text, hlRows, meta) => { const st = add(key, title, text, g.name, hlRows); if (meta) Object.assign(st, meta); return st; };
    const carcassRows = [].concat(sides, bottom, top, rails);
    // szuflady pogrupowane po elemencie („Szuflada 1 — front”, „Szuflada 1 — bok”...)
    const dmap = {}, dorder = [];
    drawerRows.forEach((r) => {
      const nm = String(r.name || '').split(' — ')[0].trim() || t('n.drawer');
      const key = r.elId || nm;
      if (!dmap[key]) { dmap[key] = { name: nm, rows: [] }; dorder.push(key); }
      dmap[key].rows.push(r);
    });
    // S114: kolejność jak w realnym montażu — prowadnice (w korpusie) → korpus → półki/tył
    // → złożenie szuflad → drzwi → włożenie szuflad → uchwyty.
    if (drawerRows.length) {
      const guideRows = sides.length ? sides : carcassRows;
      const sc = runnerHoleCounts(allRows);
      const screws = sc.total > 0 ? tf(sc.drawer > 0 ? 'asm.step.guides.screws' : 'asm.step.guides.screwsNoDrawer', sc) : '';
      push('guides', tf('asm.step.guides.title', { g: g.name }), tf('asm.step.guides.text', { items: runnerSummary(drawerRows), screws }), guideRows);
    }
    const grooveBack = backs.some((r) => r.backGroove);
    if (carcassRows.length) {
      push('carcass', tf('asm.step.carcass.title', { g: g.name }), tf('asm.step.carcass.text', { top: top.length ? t('asm.step.carcass.top') : t('asm.step.carcass.noTop'), rails: rails.length ? t('asm.step.carcass.rails') : '', items: names(carcassRows) }) + (grooveBack ? ' ' + t('asm.step.carcass.groove') : ''), carcassRows);
    }
    if (legs.length) push('legs', tf('asm.step.legs.title', { g: g.name }), tf('asm.step.legs.text', { items: names(legs) }), legs);
    else if (Number(o.hardware && o.hardware.legs) > 0) {
      const nLegs = Number(o.hardware.legs);
      push('legs', tf('asm.step.legs.title', { g: g.name }), tf('asm.step.legs.textHw', { n: nLegs }), [], { count: nLegs });
    }
    if (!slidingRows.length && trackShelf.length) shelves.push.apply(shelves, trackShelf);
    if (shelves.length) push('shelves', tf('asm.step.shelves.title', { g: g.name }), tf('asm.step.shelves.text', { items: names(shelves) }), shelves);
    if (backs.length) push('back', tf('asm.step.back.title', { g: g.name }), tf(grooveBack ? 'asm.step.back.grooveText' : 'asm.step.back.text', { items: names(backs) }), backs, grooveBack ? { grooveBack: true } : undefined);
    if (hanging.length) push('rail', tf('asm.step.rail.title', { g: g.name }), tf('asm.step.rail.text', { items: names(hanging) }), hanging);
    if (drawerRows.length) {
      const dlines = dorder.map((k) => {
        const dm = dmap[k];
        const kinds = dm.rows.map((r) => (r.kind || r.name || '') + ' ' + r.w + '×' + r.h + '×' + r.t);
        return dm.name + ': ' + kinds.join(', ');
      });
      const dtext = tf('asm.step.drawers.text', { parts: dlines.join(' | ') });
      if (dorder.length > 1) {
        // kilka szuflad w jednym meblu: krok zbiorczy (metoda) + osobny krok z rysunkiem dla każdej szuflady
        add('drawers', tf('asm.step.drawers.title', { g: g.name }), dtext, null, []);
        dorder.forEach((k, di) => {
          const dm = dmap[k];
          push('drawer', tf('asm.step.drawer.title', { i: di + 1, n: dorder.length, g: g.name }), tf('asm.step.drawer.text', { items: names(dm.rows) }), dm.rows);
        });
      } else {
        push('drawers', tf('asm.step.drawer.singleTitle', { g: g.name }), dtext, drawerRows, { single: true });
      }
    }
    if (fronts.length) push('fronts', tf('asm.step.fronts.title', { g: g.name }), tf('asm.step.fronts.text', { items: names(fronts) }), fronts);
    if (drawerRows.length) {
      const drawerNames = dorder.map((k) => dmap[k].name).join(', ') || names(drawerRows);
      const insertHl = drawerRows.filter((r) => r.part === 'front');
      push('insertDrawers', tf('asm.step.insertDrawers.title', { g: g.name }), tf('asm.step.insertDrawers.text', { items: drawerNames }), insertHl.length ? insertHl : drawerRows);
    }
    if (slidingRows.length) {
      push('sliding', tf('asm.step.sliding.title', { g: g.name }), tf('asm.step.sliding.text', { items: names(slidingRows.concat(trackShelf)) }), slidingRows.concat(trackShelf), { count: slidingRows.length });
    }
    if (fronts.length || drawerRows.length) {
      const frontOfDrawer = drawerRows.filter((r) => r.part === 'front');
      const handleRows = [].concat(fronts, frontOfDrawer.length ? frontOfDrawer : drawerRows);
      push('handles', tf('asm.step.handles.title', { g: g.name }), tf('asm.step.handles.text', { items: names(handleRows) }), handleRows);
    }
    const pipeRows = allRows.filter((r) => r && r.install === 'sink-pipes');
    if (pipeRows.length) push('pipes', t('asm.step.pipes.title'), t('asm.step.pipes.text'), pipeRows);
    if (!sides.length && !bottom.length && !fronts.length && !slidingRows.length && !shelves.length && !drawerRows.length) {
      push('generic', tf('asm.step.generic.title', { g: g.name }), tf('asm.step.generic.text', { items: names(rs) }), rs);
    }
  });
  add('finish', t('asm.finish.title'), t('asm.finish.text'), null, []);
  return steps;
}

// Kroki do trybu AR: bez „Przygotowanie” (lista okuć), bez kroku „Wykończenie” (AR pokazuje „Gotowe ✅”)
// i bez kroków zbiorczych bez części (np. opis metody dla kilku szuflad).
export function assemblyStepsForAR(rows, opts) {
  return buildAssemblySteps(rows, opts).filter((s) => s.key !== 'prep' && s.key !== 'finish' && s.hl.length > 0);
}

// Krótki tytuł kroku do overlaya AR („Połącz: Bok lewy + Bok prawy + Dno”).
const AR_ACTION = {
  carcass: 'ar.assembly.act.join', shelves: 'ar.assembly.act.insert', back: 'ar.assembly.act.fit',
  fronts: 'ar.assembly.act.hang', sliding: 'ar.assembly.act.fit', drawers: 'ar.assembly.act.drawer', drawer: 'ar.assembly.act.drawer',
  guides: 'ar.assembly.act.fit', insertDrawers: 'ar.assembly.act.insert', handles: 'ar.assembly.act.fit',
  legs: 'ar.assembly.act.fit', generic: 'ar.assembly.act.generic'
};
export function arStepHeadline(step) {
  if (!step) return '';
  const raw = step.partNames && step.partNames.length ? step.partNames : (step.rows || []).map((r) => r.name);
  let names = uniq((raw || []).map((n) => String(n)));
  if (step.key === 'drawer' || step.key === 'drawers' || step.key === 'insertDrawers' || step.key === 'handles') names = uniq(names.map((n) => n.split(' — ')[0].trim()));
  else names = uniq(names.map((n) => n.replace(/\s*\([^)]*\)\s*$/, '').trim() || n));
  if (!names.length) return step.title || '';
  const shown = names.slice(0, 3);
  const items = shown.join(' + ') + (names.length > shown.length ? ' +' + (names.length - shown.length) : '');
  return tf(AR_ACTION[step.key] || 'ar.assembly.act.generic', { items });
}
