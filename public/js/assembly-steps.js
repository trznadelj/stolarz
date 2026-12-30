// Wspólny generator kroków montażu (instrukcja 2D assembly.html + tryb AR „Montuj w AR”, S111).
// Czysta logika (bez DOM/three.js) — testowalna w Node.
import { t } from './i18n.js';
import { HINGE_JIG_FILE } from './hinge-jig.js';
import { drawerSystemFor } from './drawer-systems.js';
import { tf } from './util.js';
export { tf };

// Podsumowanie okuć do nagłówka instrukcji (np. „Konfirmaty: 12 szt. • Zawiasy: 4 szt.”).
export function hardwareSummary(hardware) {
  const hw = hardware || {};
  const hwName = (k) => { const key = 'hw.' + k; const nm = t(key); return (nm && nm !== key) ? nm : k; };
  // S672: profile metalowe liczone w metrach bieżących (mb), pozostałe okucia w sztukach.
  const hwUnit = (k) => t(/^metal(Profile|AngleL|Flat)/.test(String(k)) ? 'bom.unit.mb' : 'bom.pieces');
  return Object.keys(hw).filter((k) => hw[k] > 0)
    .map((k) => hwName(k) + ': ' + hw[k] + ' ' + hwUnit(k)).join(' • ');
}

// S672: mebel na stelażu metalowym (stol-stelaz) — bez korpusu płytowego, bez mimośrodów/konfirmatów.
export function isMetalFrameRows(rows) {
  return (rows || []).some((r) => r && r.mechanism === 'metal-frame');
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
  rows = (rows || []).filter((r) => r && !r.decorFurniture); // S599: stół/krzesła to dekoracje — bez instrukcji składania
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

  // S672/S683/S725: instrukcja stołu na stelażu metalowym — cięcie (tabela cięć 90°) → sczepianie pierścienia →
  // spawanie pierścienia i nóg → oczyszczenie/malowanie → stopki → blat → wykończenie; bez kroków korpusu/AGD/zawiasów.
  if (isMetalFrameRows(rows)) {
    if (steps[0] && steps[0].key === 'prep') { steps[0].text = tf('asm.metal.prepText', { hw: hwText || t('asm.prep.noHw') }); steps[0].metalFrame = true; }
    const metalRow = rows.find((r) => r && r.mechanism === 'metal-frame');
    const mf = (metalRow && metalRow.metal) || {};
    const cutRows = rows.filter((r) => r && (r.mechanism === 'metal-frame' || r.mechanism === 'metal-frame-cut'));
    const cuts = Array.isArray(mf.cuts) && mf.cuts.length ? mf.cuts : (Array.isArray(mf.sections) ? mf.sections : []);
    const cutsTxt = cuts.map((c) => c.qty + '× ' + t('metal.cut.' + c.kind) + ' ' + c.len + ' mm (' + (c.angle || 90) + '°)').join(', ');
    const topRows = rows.filter((r) => r && (/^blat/i.test(r.name || '') || r.tableTop === true));
    const gName = (metalRow && (metalRow.furniture || metalRow.name)) || t('asm.step.looseGroup');
    const cutStep = add('metalCut', t('asm.metal.cutTitle'), tf('asm.metal.cutText', { cuts: cutsTxt }), gName, cutRows);
    cutStep.metalFrame = true;
    cutStep.extraHTML = '<table class="metal-cuts"><thead><tr><th>' + t('asm.metal.cutElem') + '</th><th>' + t('asm.metal.cutLen') + '</th><th>' + t('asm.metal.cutAngle') + '</th><th>' + t('asm.metal.cutQty') + '</th></tr></thead><tbody>' +
      cuts.map((c) => '<tr><td>' + t('metal.cut.' + c.kind) + '</td><td>' + c.len + ' mm</td><td>' + (c.angle || 90) + '°</td><td>' + c.qty + ' ' + t('bom.pieces') + '</td></tr>').join('') +
      '</tbody></table>';
    add('metalTack', t('asm.metal.tackTitle'), t('asm.metal.tackText'), gName, cutRows).metalFrame = true;
    add('metalWeld', t('asm.metal.weldTitle'), tf('asm.metal.weldText', { legLen: String(mf.legLen || '') }), gName, [metalRow]).metalFrame = true;
    add('metalPaint', t('asm.metal.paintTitle'), t('asm.metal.paintText'), gName, [metalRow]).metalFrame = true;
    add('feet', t('asm.metal.feetTitle'), t('asm.metal.feetText'), gName, [metalRow]).metalFrame = true;
    add('top', tf('asm.step.top.title', { g: gName }), tf('asm.metal.topText', { screws: String(mf.topScrews || 6) }), gName, topRows).metalFrame = true;
    add('finish', t('asm.finish.title'), t('asm.metal.finishText'), null, []).metalFrame = true;
    return steps;
  }

  const furnOf = (r) => { const f = r && r.furniture != null ? String(r.furniture).trim() : ''; return (f && !/^[-–—\s]+$/.test(f)) ? f : t('asm.step.looseGroup'); }; // S424: '- -' / puste = luzna plyta
  const groups = [], gmap = {};
  (rows || []).forEach((r) => {
    const f = furnOf(r);
    if (!gmap[f]) { gmap[f] = { name: f, rows: [] }; groups.push(gmap[f]); }
    gmap[f].rows.push(r);
  });
  const names = (rs) => rs.map((r) => r.nr + ' ' + r.name).join(', ');
  const byName = (rs, re) => rs.filter((r) => re.test(r.name || '') || re.test(r.kind || ''));
  let liftDone = false; // S416: krok siłowników gazowych (łóżko ze stelażem podnoszonym) — raz na projekt

  groups.forEach((g) => {
    const allRows = g.rows;
    // S427: pojedyncza płyta poly bez łączeń (np. lity trapez z Ołówka) — sensowny krok bez korpusu/konfirmatów.
    if (allRows.length === 1 && allRows[0].elType === 'panel' && allRows[0].poly) {
      const pr = allRows[0];
      const loose = g.name === t('asm.step.looseGroup');
      const title = loose ? g.name : tf('asm.step.poly.title', { g: g.name });
      const txt = tf('asm.step.poly.text', { n: pr.polyVerts || (Array.isArray(pr.poly) ? pr.poly.length : 4), area: Math.round((Number(pr.area) || 0) * 1000) / 1000, t: pr.t });
      add('polyPanel', title, txt, g.name, [pr]);
      return;
    }
    // Szuflady (części skrzyń: front/bok/tył/dno szuflady) mają osobny, pracochłonny etap
    const drawerRows = allRows.filter((r) => r.elType === 'drawer' || /szuflad|drawer/i.test(r.kind || ''));
    // S416: AGD/akcesoria (okap podszafkowy, zlew, rury) — osobny krok „AGD / akcesoria”
    const agdRows = allRows.filter((r) => (r.part === 'agd' || r.part === 'install') && drawerRows.indexOf(r) < 0);
    const rs = allRows.filter((r) => drawerRows.indexOf(r) < 0 && agdRows.indexOf(r) < 0);
    const sides = byName(rs, /^bok|side|^słupek|^post/i);
    const bottom = byName(rs, /^dno|bottom/i);
    const top = byName(rs, /^wierzch|top/i);
    // S416: zagłówek/podnóżek łóżka, siedzisko, oparcie; przegrody i wypełnienia skosu — do korpusu
    const ends = byName(rs, /^zagłówek|headboard|^podnóżek|footboard|^siedzisko|^seat|^oparcie|backrest/i);
    const partitions = byName(rs, /^przegroda|partition|^wypełnienie|skos|slope/i);
    const shelvesAll = byName(rs, /^półka|shelf/i);
    const trackShelf = shelvesAll.filter((r) => /pod stelaż|track/i.test(r.name || ''));
    const shelves = shelvesAll.filter((r) => trackShelf.indexOf(r) < 0);
    const backs = byName(rs, /^tył|plecy|back|mdf/i);
    const slidingRows = byName(rs, /przesuw|sliding/i);
    const fronts = byName(rs, /^drzwi|front|door/i).filter((r) => slidingRows.indexOf(r) < 0);
    const hanging = byName(rs, /drążek|drązek|hanging rail/i);
    // S416: listwy/lamy/szczeble (łóżka, łóżeczko, panel TV) — osobny krok
    const slats = byName(rs, /^listwa|lamel|slat|^szczebel|płyta podnoszona|lift-up platform/i).filter((r) => !/piekarnik|oven/i.test(r.name || '') && hanging.indexOf(r) < 0);
    const brackets = byName(rs, /^wspornik|bracket/i);
    // S416: blat / cokół / blenda — dedykowane kroki (samodzielne elementy listy cięcia)
    const topBoards = byName(rs, /^blat|countertop/i);
    const trims = byName(rs, /^cokół|^cokol|^blenda|plinth|kickboard/i);
    const rails = byName(rs, /^wieniec|rama|belka|rail|frame|barierk/i).filter((r) => hanging.indexOf(r) < 0 && slats.indexOf(r) < 0);
    const legs = byName(rs, /noga|leg/i).filter((r) => ends.indexOf(r) < 0);
    const push = (key, title, text, hlRows, meta) => { const st = add(key, title, text, g.name, hlRows); if (meta) Object.assign(st, meta); return st; };
    const carcassRows = [].concat(sides, bottom, top, rails, ends, partitions);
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
    if (slats.length) push('slats', tf('asm.step.slats.title', { g: g.name }), tf('asm.step.slats.text', { items: names(slats) }), slats);
    if (legs.length) push('legs', tf('asm.step.legs.title', { g: g.name }), tf('asm.step.legs.text', { items: names(legs) }), legs);
    else if (Number(o.hardware && o.hardware.legs) > 0) {
      const nLegs = Number(o.hardware.legs);
      push('legs', tf('asm.step.legs.title', { g: g.name }), tf('asm.step.legs.textHw', { n: nLegs }), [], { count: nLegs });
    }
    // S416: siłowniki gazowe stelaża podnoszonego (łóżko / łóżko z pojemnikiem) — bez kroku wcześniej
    if (!fronts.length && !liftDone && Number(o.hardware && o.hardware.gasLift) > 0) {
      liftDone = true;
      const nLift = Number(o.hardware.gasLift);
      push('lift', tf('asm.step.lift.title', { g: g.name }), tf('asm.step.lift.textHw', { n: nLift }), [], { count: nLift });
    }
    if (brackets.length) push('brackets', tf('asm.step.brackets.title', { g: g.name }), tf('asm.step.brackets.text', { items: names(brackets) }), brackets);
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
    if (fronts.length) {
      const allGlass = fronts.every((r) => r.hingeType === 'glass'); // S416: szklane skrzydła → zawiasy zaciskowe (bez Ø35 w szkle)
      push('fronts', tf('asm.step.fronts.title', { g: g.name }), tf(allGlass ? 'asm.step.fronts.glassText' : 'asm.step.fronts.text', { items: names(fronts) }), fronts, { jig: HINGE_JIG_FILE });
    }
    if (topBoards.length) push('top', tf('asm.step.top.title', { g: g.name }), tf('asm.step.top.text', { items: names(topBoards) }), topBoards);
    if (trims.length) push('trims', tf('asm.step.trims.title', { g: g.name }), tf('asm.step.trims.text', { items: names(trims) }), trims);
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
      push('generic', tf('asm.step.generic.title', { g: g.name || tf('asm.step.looseGroup') }), tf('asm.step.generic.text', { items: names(rs) }), rs); // S420: luzna plyta
    }
    if (agdRows.length) push('appliances', tf('asm.step.appliances.title', { g: g.name }), tf('asm.step.appliances.text', { items: names(agdRows) }), agdRows);
    // S416: siatka bezpieczeństwa — każdy wiersz BOM musi trafić do jakiegoś kroku (inaczej krok „Pozostałe”)
    const usedHere = new Set();
    steps.filter((s) => s.group === g.name).forEach((s) => s.rows.forEach((r) => usedHere.add(r.nr)));
    const rest = allRows.filter((r) => !usedHere.has(r.nr));
    if (rest.length) push('other', tf('asm.step.other.title', { g: g.name }), tf('asm.step.other.text', { items: names(rest) }), rest);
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
  slats: 'ar.assembly.act.fit', brackets: 'ar.assembly.act.fit', appliances: 'ar.assembly.act.generic', lift: 'ar.assembly.act.fit', other: 'ar.assembly.act.generic',
  top: 'ar.assembly.act.fit', trims: 'ar.assembly.act.fit',
  fronts: 'ar.assembly.act.hang', sliding: 'ar.assembly.act.fit', drawers: 'ar.assembly.act.drawer', drawer: 'ar.assembly.act.drawer',
  guides: 'ar.assembly.act.fit', insertDrawers: 'ar.assembly.act.insert', handles: 'ar.assembly.act.fit',
  legs: 'ar.assembly.act.fit', generic: 'ar.assembly.act.generic', metalFrame: 'ar.assembly.act.fit', metalCut: 'ar.assembly.act.fit', metalTack: 'ar.assembly.act.fit', metalWeld: 'ar.assembly.act.fit', metalPaint: 'ar.assembly.act.fit', feet: 'ar.assembly.act.fit'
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
