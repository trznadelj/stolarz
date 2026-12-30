// S213: na telefonie hamburger (☰) jest PIERWSZYM elementem z lewej w pasku górnym.
// Test statyczny: kolejność DOM + reguły CSS order (portrait, landscape dotykowy, Prezentacja).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppSrc } from './app-src.mjs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();

const MOBILE_MQ = '@media (max-width: 820px), (pointer: coarse) and (max-width: 960px) and (max-height: 500px)';
const LAND_MQ = '@media (pointer: coarse) and (max-width: 960px) and (max-height: 500px)';

// Wyciąga zakresy [start, end] bloków @media (indeksy w CSS).
function mediaRanges(css) {
  const out = [];
  const re = /@media[^{]*\{/g;
  let m;
  while ((m = re.exec(css))) {
    const start = m.index;
    const open = css.indexOf('{', start);
    let depth = 0;
    let i = open;
    for (; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') { depth--; if (depth === 0) break; }
    }
    out.push({ start, end: i, header: m[0].replace(/\s*\{$/, '').trim(), body: css.slice(open + 1, i) });
  }
  return out;
}
const MEDIA = mediaRanges(CSS);
const inMedia = (idx) => MEDIA.find((r) => idx >= r.start && idx <= r.end) || null;

function topbarChildren(html) {
  const start = html.indexOf('<header id="topbar">');
  assert.ok(start >= 0, 'brak #topbar');
  const end = html.indexOf('</header>', start);
  const header = html.slice(start, end);
  // dzieci bezpośrednie #topbar (uproszczony skan po głębokości)
  const children = [];
  let depth = 0;
  const re = /<(\/?)([a-zA-Z][\w-]*)([^>]*)>/g;
  let m;
  while ((m = re.exec(header))) {
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrs = m[3];
    if (!closing) {
      if (depth === 1 && !/^\s*$/.test(m[0])) {
        const id = (attrs.match(/id="([^"]+)"/) || [])[1] || '';
        const cls = (attrs.match(/class="([^"]+)"/) || [])[1] || '';
        children.push({ id, cls, tag });
      }
      if (!/\/>$/.test(m[0]) && !['input', 'hr', 'br', 'img', 'meta', 'link'].includes(tag)) depth++;
    } else {
      depth--;
    }
  }
  return children;
}

test('S213: hamburger jest pierwszym elementem DOM/direct child paska (bez zmiany desktopu)', () => {
  const kids = topbarChildren(HTML);
  const menuIdx = kids.findIndex((k) => k.cls.split(/\s+/).includes('file-menu'));
  assert.ok(menuIdx >= 0, '#topbar ma bezpośrednie dziecko .file-menu');
  assert.ok(kids[menuIdx].tag === 'div', '.file-menu to div');
  const ham = HTML.match(/<button id="btn-file" class="hamburger"[^>]*>☰<\/button>/);
  assert.ok(ham, '#btn-file.hamburger z ikoną ☰ istnieje');
  // app.js przenosi cały wrapper .file-menu na początek #topbar (prepend) — to samo na desktopie i telefonie.
  assert.match(APP, /const menuBtnWrap = \$\(['"]btn-file['"]\) && \$\(['"]btn-file['"]\)\.closest\(['"]\.file-menu['"]\)/);
  assert.match(APP, /if \(menuBtnWrap && \$\(['"]topbar['"]\)\) \$\(['"]topbar['"]\)\.prepend\(menuBtnWrap\)/);
  // W Rzucie plan-file/plan-opts są w #view-group (display:contents na telefonie) i mają domyślne order:0 —
  // dlatego wrapper hamburgera musi mieć ujemne order, inaczej lądują przed nim.
  const vgStart = HTML.indexOf('id="view-group"');
  assert.ok(vgStart >= 0, '#view-group istnieje');
  assert.ok(HTML.indexOf('id="plan-file-wrap"') > vgStart, 'plan-file-wrap jest w #view-group');
  assert.ok(HTML.indexOf('id="plan-opts-wrap"') > vgStart, 'plan-opts-wrap jest w #view-group');
});

test('S213: każda mobilna reguła .file-menu ma order:-1 (pierwszy z lewej także w Rzucie i Prezentacji)', () => {
  const rules = [...CSS.matchAll(/([^{}]*#topbar\s*>\s*\.file-menu[^{}]*)\{([^}]*)\}/g)];
  assert.ok(rules.length >= 3, 'min. 3 reguły mobilne (portrait, Prezentacja, landscape): ' + rules.length);
  for (const r of rules) {
    const sel = r[1].trim().replace(/\s+/g, ' ');
    const body = r[2];
    const om = body.match(/(?:^|;)\s*order:\s*(-?\d+)\s*(?:!important)?/);
    assert.ok(om, sel + ': brak order');
    assert.equal(Number(om[1]), -1, sel + ': order musi być -1, jest ' + om[1]);
    const range = inMedia(r.index);
    assert.ok(range, sel + ' poza @media (desktop bez zmian)');
    assert.ok(range.header.includes('max-width: 820px') || range.header.includes('max-width: 960px'), sel + ': blok mobilny, jest ' + range.header);
  }
  // Prezentacja na telefonie musi jawnie zostawić hamburgera na początku.
  assert.match(CSS, /body\.mode-presentation #topbar > \.file-menu \{ order: -1; \}/);
  // Landscape dotykowy (844x390) również.
  const land = MEDIA.find((r) => r.header.startsWith(LAND_MQ));
  assert.ok(land, 'blok landscape dotykowy');
  assert.match(land.body, /#topbar > \.file-menu \{ order: -1; \}/);
});

test('S213: hamburger na telefonie jest widoczny i nieucinany (display + wymiar + flex:none)', () => {
  const mob = MEDIA.filter((r) => r.header.includes('max-width: 820px') || r.header.includes('max-width: 960px'));
  const all = mob.map((r) => r.body).join('\n');
  assert.match(all, /#btn-file\.hamburger[^{}]*\{[^}]*display:\s*inline-flex/);
  assert.match(all, /#btn-file\.hamburger[^{}]*\{[^}]*width:\s*var\(--tap\)\s*!important/);
  assert.match(all, /#btn-file\.hamburger[^{}]*\{[^}]*height:\s*var\(--tap\)\s*!important/);
  assert.ok(/--tap:\s*\d+px/.test(CSS) && Number(CSS.match(/--tap:\s*(\d+)px/)[1]) >= 44, '--tap >= 44px');
  assert.match(all, /#topbar\s*>\s*\.file-menu[^{}]*\{[^}]*flex:\s*none/);
  // Na telefonie brand jest ukryty, więc nic nie wypycha hamburgera poza ekran.
  assert.match(all, /#topbar \.brand \{ display: none !important; \}/);
  // żadna reguła mobilna nie ustawia ujemnego order mocniejszego niż -1 dla innych dzieci
  const negatives = [...CSS.matchAll(/order:\s*(-\d+)/g)].map((m) => Number(m[1]));
  assert.ok(negatives.every((n) => n === -1), 'tylko order:-1 (hamburger), brak -2 itp.');
});

test('S213: desktop nie dostaje mobilnych reguł order (układ bez zmian)', () => {
  // Bazowe style #topbar nie zmieniają kolejności dzieci.
  const baseTopbar = CSS.match(/\n#topbar \{([^}]*)\}/);
  assert.ok(baseTopbar, 'bazowa reguła #topbar');
  assert.doesNotMatch(baseTopbar[1], /order:/, 'bazowy #topbar bez order');
  // Żadna reguła #topbar > .file-menu nie występuje poza blokami @media.
  const outside = [...CSS.matchAll(/#topbar\s*>\s*\.file-menu/g)].filter((m) => !inMedia(m.index));
  assert.deepEqual(outside.map((m) => m.index), [], 'poza @media brak #topbar > .file-menu');
  // Desktopowa kolejność DOM: JS prepend działa, ale bez CSS order — bez zmian względem S212.
  assert.ok(MEDIA.some((r) => r.header.startsWith(MOBILE_MQ)), 'główny blok mobilny istnieje');
});
