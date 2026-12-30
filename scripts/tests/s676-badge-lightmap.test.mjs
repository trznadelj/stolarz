// S676: wskaźniki wypieczonego oświetlenia — badge w ?share bez „HDRI” („Oświetlenie: wypieczone (lightmap)” / „(, noc)”),
// badge w ?demo gdy lightmapa aktywna + window.__lightmap; czystka tekstów „HDRI” w UI share i i18n.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SHARE_VIEW = read('public/js/share-view.js');
const SHARE_MANIFEST = read('public/js/share-manifest.js');
const APP_SHARE = read('public/js/app-share.js');
const SHARE_BOUNCE = read('public/js/share-bounce.js');
const LOADER = read('public/js/lightmaps-loader.js');
const HTML = read('public/index.html');
const CSS = read('public/style.css');

test('S676: badge w ?share — „Oświetlenie: wypieczone (lightmap)” / noc, bez „offline HDRI”', () => {
  assert.ok(SHARE_VIEW.includes("const PHOTO_BADGE = 'Oświetlenie: wypieczone (lightmap)';"), 'badge dnia');
  assert.ok(SHARE_VIEW.includes("const PHOTO_BADGE_NIGHT = 'Oświetlenie: wypieczone (lightmap, noc)';"), 'badge nocy');
  assert.ok(!SHARE_VIEW.includes('offline HDRI'), 'brak „offline HDRI” w share-view');
  assert.ok(SHARE_VIEW.includes("const badge = makeEl('span', 'share-badge', manifest.night ? PHOTO_BADGE_NIGHT : PHOTO_BADGE);"), 'badge nadal tworzony w HUD (?share)');
  assert.ok(SHARE_VIEW.includes("badge.id = 'share-badge';"), '#share-badge');
  assert.ok(SHARE_VIEW.includes('window.__lightmap'), '?share ustawia window.__lightmap');
  // brak „HDRI” w UI/komentarzach plików share i index.html
  for (const [name, src] of [['share-view.js', SHARE_VIEW], ['share-manifest.js', SHARE_MANIFEST], ['app-share.js', APP_SHARE], ['share-bounce.js', SHARE_BOUNCE], ['index.html', HTML]]) {
    assert.ok(!/HDRI/.test(src), name + ': brak „HDRI” (S648/S676)');
  }
});

test('S676: wskaźnik lightmapy w ?demo — badge z diamentem + window.__lightmap, znika po zmianie pokoju', () => {
  assert.ok(LOADER.includes('function ensureDemoBadge()'), 'helper badge dla ?demo');
  assert.ok(LOADER.includes("el.id = 'lightmap-badge'") && LOADER.includes("el.className = 'lightmap-badge'"), 'element #lightmap-badge');
  assert.ok(LOADER.includes("el.textContent = 'Oświetlenie: wypieczone (lightmap)';"), 'tekst badge ?demo');
  assert.ok(LOADER.includes('ensureDemoBadge(); // S676: wskaźnik w ?demo'), 'wywołanie po podłączeniu lightmap');
  assert.ok(LOADER.includes("window.__lightmap = { slug: key, day: true, night: !!nightTex };"), 'window.__lightmap w ?demo (slug/dzień/noc)');
  assert.ok(LOADER.includes('try { const b = document.getElementById(\'lightmap-badge\'); if (b) b.remove(); } catch (e) {}'), 'reset usuwa badge');
  assert.ok(LOADER.includes('window.__lightmap = null'), 'reset czyści window.__lightmap');
  // fallback: brak wpisu w indexie (mieszkanie/salon/sypialnia/łazienka) → ensureDemoBadge nie jest wołane (badge się nie pokazuje)
  assert.ok(LOADER.includes("if (!entry) { if (seq === loadSeq && activeSlug && activeSlug !== key) resetDemoLightmaps(); return null; }"), 'brak lightmapy = brak badge');
  assert.ok(CSS.includes('.lightmap-badge {') && CSS.includes(".lightmap-badge::before { content: '\\25C6';"), 'CSS: mały badge z diamentem');
});

test('S676: i18n — brak „HDRI” w tekstach share/opisu trybu Szybki; parytet PL/EN', () => {
  assert.equal(i18n.tIn('busy.share.hdri', 'pl'), 'Wczytuję wypieczone oświetlenie…');
  assert.equal(i18n.tIn('busy.share.hdri', 'en'), 'Loading baked lighting…');
  assert.ok(!/HDRI/.test(i18n.tIn('render.desc.fast', 'pl')), 'PL render.desc.fast bez HDRI');
  assert.ok(!/HDRI/.test(i18n.tIn('render.desc.fast', 'en')), 'EN render.desc.fast bez HDRI');
  assert.ok(i18n.tIn('render.desc.fast', 'pl').includes('bez cieni'), 'nadal „bez cieni” (S211)');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify({ pl: par.missingInPl, en: par.missingInEn }));
});
