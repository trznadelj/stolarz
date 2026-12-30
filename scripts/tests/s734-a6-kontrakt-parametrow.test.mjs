// S734 (A6 „każdy parametr działa”): pełny skan martwych parametrów szablonów + panelu właściwości.
// 1) Usunięte martwe domyślne: hooks (przedpokój), underLight/underLightType (okap), depth (blenda),
//    thickness (stol/krzeslo), width (szafka-narozna/blat-narozny), height (mebel-pod-schody).
// 2) Props ukrywa pola, które dla danego typu nic nie zmieniają (szerokość narożnej/blatu narożnego,
//    głębokość blendy, grubość dekoracji stołu/krzesła/stołu-stelaża, wysokość mebla pod schody/skos).
// 3) Test dynamiczny: dla każdego szablonu zmienia każdy parametr z defaults (z aktywnymi kontekstami cech)
//    i porównuje wygenerowane elementy. Martwe klucze mogą być tylko na jawnej liście ALLOWED (legacy/API/kontekst).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import { DRAWER_SYSTEMS } from '../../public/js/drawer-systems.js';
import { SLIDING_SYSTEMS } from '../../public/js/sliding-systems.js';
import { BLAT_EDGE_PROFILES } from '../../public/js/countertop-presets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// Dozwolone wyjątki (stan po S734): klucze w defaults, które nie zmieniają geometrii w tym skanie.
// - legacy/API: zapisane projekty lub zewnętrzne wywołania; builder ignoruje, ale nie usuwamy z danych,
//   żeby nie łamać zgodności (albo pole jest ukryte w props / należy do innego mechanizmu).
const ALLOWED = {
  'mebel-generyczny': 'plinth,back,sections,doors,sliding,wall,wallOrder,offset,mountY', // cfg kreatora mebla (normalizowany przez cabinet-model), nie raw defaults
  'szafka-pod-umywalke': 'connectionTop,connectionBottom,handleModel', // legacy: boxCabinet zawsze confirmat; handle nadaje wspólny wrapper? (dedykowany generator)
  'szafa': 'drawerThickness', // tylko gdy szuflady w szafie (warunkowe; UI drawerThickness pokazuje przy szufladach)
  'szafka-wiszaca': 'lightSensor,lightPsu,lift', // sensor/psu wymagają aktywnej taśmy; lift tylko z frontem, legacy
  'witryna': 'doors,doorOpenDir', // witryna ma wymuszone 2 skrzydła szklane (postWitryna); kierunek nie dotyczy szkła
  'szafa-przesuwna': 'drawerThickness,drawerConnector,doorMount,doorOpenDir', // drzwi przesuwne; drawerThickness/connector legacy dla skrzyni
  'lozko-podnoszone': 'handleModel', // stary zapis (uchwyt tylko gdy drawers>0, warunkowo)
  'blat': 'cutW,cutD,cutR,cutX,monolith,shape,poly,cutoutHoles,joints', // wycięcia monolitu/poly budowane przez inne parametry (cutouts/poly)
  'szafka-cargo': 'doors,drawers,drawerThickness,connectionTop,connectionBottom,doorOpenDir,topOverlap,noTop', // dedykowany builder cargo (front pullout + kosze)
  'szafka-cargo-wysoka': 'doors,drawers,drawerThickness,connectionTop,connectionBottom,doorOpenDir', // jw.
  'szafka-pod-piekarnik': 'shelfCount,doors,drawers,drawerThickness,drawerHeight,connectionTop,connectionBottom,doorMount,doorOpenDir', // dedykowany układ piekarnika
  'szafka-narozna-128': 'doors,shelfCount', // szablon narożnej 128 — stały układ/mechanizm
  'szafka-narozna-128-lemans': 'doors,shelfCount',
  'szafka-narozna-128-magic': 'doors,shelfCount',
  'szafka-slepy': 'doors', // ślepy narożnik — jedno skrzydło/maska wg mask
  'szafka-kosz': 'shelfCount,doors,drawers,drawerThickness,doorOpenDir', // dedykowany pullout kosza
  'obudowa-lodowki': 'shelfCount,doors,drawers,connectionTop,connectionBottom', // dedykowana obudowa z niszą
  'slupek-piekarnik': 'doors,shelfCount,legs,connectionTop,connectionBottom,doorOpenDir', // dedykowany słupek AGD
  'garderoba': 'connectionTop,connectionBottom', // dedykowany generator garderoby (złącza z boxCabinet)
  'szafka-pod-skos': 'height,connectionTop,backType,backMount', // wysokość z heightLow/High; plecy/złącza legacy
  'mebel-pod-schody': 'moduleTypes,connectionTop,backType,backMount,legs', // moduleTypes = legacy S400/S671 (normalizowane do cargo), złącza/legs legacy
  'stol-stelaz': 'variant' // API zgodności (bolt→weld w normalize), jedyny wariant spawany
};

function norm(els) { return JSON.stringify(els, (k, v) => (k === 'id' || k === 'groupId' || /Group$/.test(k)) ? '' : v); }
const DRAW_IDS = DRAWER_SYSTEMS.map((s) => s.id);
const SLIDE_IDS = SLIDING_SYSTEMS.map((s) => s.id);
const EDGE_IDS = (BLAT_EDGE_PROFILES || []).map((x) => x.id);
const ENUM = {
  connectionTop: ['eccentric', 'through', 'confirmat'], connectionBottom: ['eccentric', 'through', 'confirmat'], connectionRail: ['eccentric', 'through', 'confirmat'],
  doorMount: ['internal', 'external'], doorOpenDir: ['right', 'left'], backType: ['mdf', 'board'], backMount: ['groove', 'rear'], topOverlap: ['top', 'sides'],
  drawerMount: ['inset', 'external'], drawerConnector: ['eccentric', 'confirmat'], drawerThickness: [14, 18], slideSystem: SLIDE_IDS, runner: DRAW_IDS,
  edgeProfile: EDGE_IDS, cutType: ['sink', 'hob', 'custom', 'none'], wasteConfig: ['2x15', '3x15', '2x30'],
  agdConfig: ['oven', 'oven+microwave', 'oven+microwave+warmer', 'microwave'], mech: ['lemans', 'magic', 'karuzela', 'none'],
  profile: ['50', 'L40', '40'], color: ['white', 'brass', 'black'], variant: ['weld'], slopeSide: ['right', 'left'],
  doorMaterialId: ['m-whitegloss18', 'm-sonoma18', 'm-glass4'], materialId: ['m-sonoma18', 'm-white18']
};
const NUMS = {
  width: [800, 1200, 2000], height: [400, 800, 1800], depth: [300, 600, 900], thickness: [16, 20, 25], shelfCount: [0, 1, 3, 6],
  doors: [0, 1, 2, 3], drawers: [0, 1, 2, 4], drawerCount: [0, 2, 4], interiorDrawers: [0, 2, 4], hangers: [0, 4, 8], legs: [0, 80, 200],
  headboardHeight: [600, 1000], topThickness: [30, 40], wing: [600, 900], heightLow: [900, 1300], heightHigh: [1800, 2400],
  modules: [1, 2, 5], cargoBaskets: [1, 3], nicheHeight: [1600, 1800], nicheBottom: [40, 120], cutW: [400, 600], cutD: [300, 500],
  cutR: [10, 40], cutX: [200, 800], cutFront: [30, 120], fartuchH: [50, 120], fartuchT: [16, 20], cornerRadius: [0, 60], recess: [20, 80],
  steps: [3, 5], sections: [2, 4]
};
const BOOLS = new Set(['plinth', 'sliding', 'doubleRail', 'mirror', 'hood', 'legsOn', 'liftUp', 'platform', 'noTop', 'underLight', 'lightDimmer', 'topLight', 'trackShelf', 'wallMount', 'shelf', 'led', 'cargoShelf']);

function contexts(kind, k, base) {
  const out = [base];
  const add = (o) => out.push(Object.assign({}, base, o));
  if (['drawerThickness', 'drawerMount', 'drawerConnector', 'runner'].includes(k)) add({ drawers: 2 });
  if (['drawerThickness', 'drawerConnector'].includes(k)) add({ interiorDrawers: 2 });
  if (['doorOpenDir', 'hingeModel', 'doorMount'].includes(k)) { add({ doors: 1 }); add({ doors: 2 }); }
  if (k === 'connectionTop') add({ noTop: false });
  if (k === 'connectionBottom') { add({ noTop: false }); add({ doors: 2, noTop: false }); }
  if (k === 'topOverlap') add({ noTop: false });
  if (k === 'hangers') add({ hangingRail: true });
  if (['underLight', 'underLightType', 'lightSensor', 'lightPsu', 'lightDimmer'].includes(k)) {
    add({ underLight: true, underLightType: 'led' }); add({ underLight: true, underLightType: 'cob' });
  }
  if (k === 'lift') add({ doors: 2 });
  if (k === 'slideSystem' || k === 'mirrorLeaf') add({ doors: 3 });
  if (k === 'topLight') add({ topLight: 'cob' });
  if (['fartuchH', 'fartuchT'].includes(k)) add({ fartuch: true });
  if (['cutW', 'cutD', 'cutR', 'cutX', 'cutFront'].includes(k)) add({ cutType: 'sink' });
  if (k === 'backMount') add({ backType: 'mdf' });
  if (k === 'shelfCount') add({ doors: 0 });
  return out;
}
function alts(k, v) {
  if (ENUM[k]) return ENUM[k].filter((x) => x !== v);
  if (typeof v === 'boolean' || BOOLS.has(k)) return [!v];
  if (typeof v === 'number') {
    const base = NUMS[k] || [v ? Math.round(v * 1.3) : 25, v + 10, v > 0 ? Math.max(0, v - 10) : 5];
    return [...new Set(base.filter((x) => x !== v))];
  }
  if (typeof v === 'string') { if (/^m-/.test(v)) return ENUM.materialId.filter((x) => x !== v); return [v + '-x', '']; }
  return [];
}

function scanDeadTemplates() {
  const dead = {};
  for (const t of templates.TEMPLATES) {
    const base = Object.assign({}, t.defaults, { materialId: (t.defaults && t.defaults.materialId) || 'm-white18' });
    const list = [];
    for (const k of Object.keys(t.defaults || {})) {
      if (['kind', 'type', 'materialId'].includes(k)) continue;
      let changed = false;
      for (const act of contexts(t.kind, k, base)) {
        let b;
        try { resetStore(store); b = norm(templates.generateFor(t.kind, act)); } catch (e) { continue; }
        for (const av of alts(k, act[k] !== undefined ? act[k] : t.defaults[k])) {
          try { resetStore(store); const p = Object.assign({}, act); p[k] = av; if (norm(templates.generateFor(t.kind, p)) !== b) { changed = true; break; } } catch (e) {}
        }
        if (changed) break;
      }
      if (!changed) list.push(k);
    }
    if (list.length) dead[t.kind] = list.sort().join(',');
  }
  return dead;
}

test('S734 (1): skan dynamiczny — jedyne martwe klucze szablonów to udokumentowane wyjątki (ALLOWED)', () => {
  const dead = scanDeadTemplates();
  const unknown = [];
  for (const kind of Object.keys(dead)) {
    const allowed = (ALLOWED[kind] || '').split(',').filter(Boolean);
    for (const k of dead[kind].split(',')) if (!allowed.includes(k)) unknown.push(kind + '.' + k);
  }
  assert.deepEqual(unknown, [], 'NOWE martwe parametry szablonów (spoza ALLOWED): ' + unknown.join(', '));
  // wyjątki muszą być opisane (nie usuwamy ich z danych bez decyzji o legacy)
  for (const kind of Object.keys(ALLOWED)) assert.ok(ALLOWED[kind].length > 0, 'ALLOWED opisane: ' + kind);
});

test('S734 (2): martwe parametry usunięte z danych i UI — hooks, underLight okapu, depth blendy, thickness dekoracji, width narożnej, height schodów', () => {
  // dane (defaults)
  assert.equal(Object.prototype.hasOwnProperty.call(templates.getTemplate('szafka-przedpokoj').defaults, 'hooks'), false, 'hooks usunięte z przedpokoju');
  const okap = templates.getTemplate('szafka-pod-okap').defaults;
  assert.equal('underLight' in okap, false, 'okap: bez martwego underLight');
  assert.equal('underLightType' in okap, false, 'okap: bez martwego underLightType');
  assert.equal('depth' in templates.getTemplate('blenda').defaults, false, 'blenda: bez martwego depth');
  assert.equal('thickness' in templates.getTemplate('stol').defaults, false, 'stol: bez martwego thickness');
  assert.equal('thickness' in templates.getTemplate('krzeslo').defaults, false, 'krzeslo: bez martwego thickness');
  assert.equal('width' in templates.getTemplate('szafka-narozna').defaults, false, 'szafka-narozna: bez martwego width');
  assert.equal('width' in templates.getTemplate('blat-narozny').defaults, false, 'blat-narozny: bez martwego width');
  assert.equal('height' in templates.getTemplate('mebel-pod-schody').defaults, false, 'mebel-pod-schody: bez martwego height');
  // props: ukrycie pól dla typów, w których nic nie zmieniają
  const props = read('public/js/props.js');
  assert.ok(props.includes("(kind !== 'szafka-narozna' && kind !== 'blat-narozny') ?"), 'props: width ukryty dla narożnej/blatu narożnego');
  assert.ok(props.includes("(kind !== 'blenda' ?"), 'props: depth ukryty dla blendy');
  assert.ok(props.includes("(kind !== 'stol' && kind !== 'krzeslo' && kind !== 'stol-stelaz') ?"), 'props: thickness ukryty dla dekoracji/stołu-stelaża');
  assert.ok(props.includes("(kind !== 'mebel-pod-schody' && kind !== 'szafka-pod-skos') ?"), 'props: height ukryty dla schodów/skosu');
  // generowanie po zmianach nadal działa i nie zmienia liczby elementów kluczowych szablonów
  for (const kind of ['szafka-przedpokoj', 'szafka-pod-okap', 'blenda', 'stol', 'krzeslo', 'szafka-narozna', 'blat-narozny', 'mebel-pod-schody']) {
    resetStore(store);
    const t = templates.getTemplate(kind);
    const els = templates.generateFor(kind, Object.assign({}, t.defaults, { materialId: 'm-white18' }));
    assert.ok(Array.isArray(els) && els.length > 0, kind + ': generuje elementy');
  }
});

test('S734 (3): klucze z defaults mają konsumenta w kodzie modelu/BOM (poza UI) — bez nowych martwych danych', () => {
  // konsument backendowy: templates.js/templates/* + cabinet-*, bom, cut, cnc, pricing, drilling, appliances, props-builder
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git' || e.name === 'vendor') continue;
      const f = path.join(dir, e.name);
      if (e.isDirectory()) walk(f); else if (/\.js$/.test(e.name)) files.push(f);
    }
  };
  walk(path.join(ROOT, 'public/js'));
  const strip = (s) => String(s).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ').replace(/'(?:\\.|[^'\\])*'/g, "''").replace(/"(?:\\.|[^"\\])*"/g, '""');
  const corpus = files.filter((f) => !/props\.js$|kitchen-ui\.js$|kitchen-editor\.js$/.test(f)).map((f) => strip(fs.readFileSync(f, 'utf8')));
  const keys = new Set();
  for (const t of templates.TEMPLATES) {
    const walkObj = (o, d) => {
      if (!o || typeof o !== 'object' || Array.isArray(o)) return;
      for (const [k, v] of Object.entries(o)) { keys.add(k); if (d < 2 && v && typeof v === 'object' && !Array.isArray(v)) walkObj(v, d + 1); }
    };
    walkObj(t.defaults || {}, 0);
  }
  const legacyDead = ['moduleTypes']; // S400/S671: derived legacy field (zapis starego moduleTypes normalizowany do cargo)
  const dead = [...keys].sort().filter((k) => !legacyDead.includes(k) && !corpus.some((txt) => new RegExp('\\.' + k.replace(/[$]/g, '\\$&') + '\\b').test(txt)));
  assert.deepEqual(dead, [], 'klucze defaults bez konsumenta w backendzie: ' + dead.join(', '));
});
