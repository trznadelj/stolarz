// S555: kreator kuchni — wieksze ikony i tekst (telefon >= 13-15px, naglowki >= 16-19px, tapy >= 44-52px);
// desktop zostaje w 3 kolumnach (bez zmian grid-template-columns), tylko czytelniejsze rozmiary.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const CSS = read('public/style.css');
const start = CSS.lastIndexOf('/* === S555:');
const nextMark = start >= 0 ? CSS.indexOf('/* === ', start + 10) : -1; // S564: blok S555 konczy sie na nastepnym markerze (nowsze bloki dopisywane na koncu pliku)
const S555 = start >= 0 ? CSS.slice(start, nextMark > 0 ? nextMark : CSS.length) : '';
const mobSplit = S555.indexOf('@media (max-width: 860px)');
const BASE = mobSplit > 0 ? S555.slice(0, mobSplit) : S555;
const MOBILE = mobSplit > 0 ? S555.slice(mobSplit) : '';

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bodyOf = (src, sel) => {
  const m = src.match(new RegExp('(?:^|\\n)\\s*' + escRe(sel) + '\\s*\\{([^}]*)\\}'));
  return m ? m[1] : '';
};
const px = (body, prop) => {
  const m = body.match(new RegExp(prop + ':\\s*([\\d.]+)px'));
  return m ? Number(m[1]) : NaN;
};
const fontPx = (src, sel) => px(bodyOf(src, sel), 'font-size');
const minH = (src, sel) => px(bodyOf(src, sel), 'min-height');
const minW = (src, sel) => px(bodyOf(src, sel), 'min-width');
const widthPx = (src, sel) => px(bodyOf(src, sel), 'width');
const heightPx = (src, sel) => px(bodyOf(src, sel), 'height');

test('S555: blok CSS istnieje na koncu pliku, tylko @media na najwyzszym poziomie, zbalansowane nawiasy', () => {
  assert.ok(start > 0, 'blok S555 istnieje w style.css');
  let depth = 0;
  for (const ch of S555) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy');
  const tops = S555.split('\n').filter((l) => /^[^ @/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'tylko @media na najwyzszym poziomie S555');
  assert.ok(BASE.length > 500 && MOBILE.length > 500, 'czesc desktop (@media all) i mobilna (@media 860/coarse)');
});

test('S555: desktop — czytelniejszy tekst i ikony w kreatorze kuchni (bez zmiany 3 kolumn)', () => {
  assert.ok(CSS.includes('.kd-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 304px minmax(0, 1fr) 306px; }'), 'bazowy 3-kolumnowy layout bez zmian');
  assert.ok(!/grid-template-columns/.test(S555), 'S555 nie rusza siatki/kolumn (tylko rozmiary)');
  assert.ok(fontPx(BASE, '.kd-title b') >= 18, 'kd-title b >= 18px');
  assert.ok(fontPx(BASE, '.kd-sub') >= 13, 'kd-sub >= 13px');
  assert.ok(fontPx(BASE, '.kd-actions button') >= 14, 'kd-actions button >= 14px');
  assert.ok(fontPx(BASE, '.kd-sec-title') >= 13, 'kd-sec-title >= 13px');
  assert.ok(fontPx(BASE, '.kt-pal-head') >= 12, 'kt-pal-head >= 12px');
  assert.ok(fontPx(BASE, '.kt-pal-btn') >= 13, 'kt-pal-btn >= 13px');
  assert.ok(minH(BASE, '.kt-pal-btn') >= 44, 'kt-pal-btn min-height >= 44px');
  assert.ok(fontPx(BASE, '.kt-pal-btn .kt-pal-ico') >= 22, 'ikona palety >= 22px');
  assert.ok(widthPx(BASE, '.kt-pal-ico .kt-ico-img') >= 36 && heightPx(BASE, '.kt-pal-ico .kt-ico-img') >= 36, 'obrazek ikony palety >= 36px');
  assert.ok(fontPx(BASE, '.kt-name') >= 14, 'kt-name >= 14px');
  assert.ok(fontPx(BASE, '.kt-row-ctrl button') >= 13, 'przyciski wiersza >= 13px');
  assert.ok(minH(BASE, '.kt-row-ctrl button') >= 32, 'tap wiersza >= 32px (desktop)');
  assert.ok(fontPx(BASE, '.kt-row-ctrl .kt-w') >= 13, 'pole szerokosci >= 13px');
  assert.ok(fontPx(BASE, '.kd-field') >= 13, 'kd-field >= 13px');
  assert.ok(fontPx(BASE, '.kd-field input, .kd-field select') >= 14, 'input kd-field >= 14px');
  assert.ok(fontPx(BASE, '.kd-check') >= 14, 'kd-check >= 14px');
  assert.ok(fontPx(BASE, '.kd-prop-head') >= 15, 'kd-prop-head >= 15px');
  assert.ok(fontPx(BASE, '.kd-btn-row button') >= 13, 'kd-btn-row button >= 13px');
  assert.ok(fontPx(BASE, '.kd-note') >= 13, 'kd-note >= 13px');
  assert.ok(fontPx(BASE, '.kd-status') >= 13, 'kd-status >= 13px');
  assert.ok(fontPx(BASE, '.kd-empty') >= 13, 'kd-empty >= 13px');
});

test('S555: telefon — wieksze ikony (flow, paleta, kafelki) i tekst (>= 15px), tapy >= 44-52px', () => {
  assert.ok(MOBILE.includes('(max-width: 860px), (pointer: coarse) and (max-width: 960px) and (max-height: 500px)'), 'media mobilne jak reszta kreatora');
  assert.ok(fontPx(MOBILE, '.kd-mflow-kicker') >= 12.5, 'kicker >= 12.5px');
  assert.ok(fontPx(MOBILE, '.kd-mflow-ttl b') >= 18, 'tytul flow >= 18px');
  assert.ok(widthPx(MOBILE, '.kd-mflow-row .kd-micon') >= 52 && minH(MOBILE, '.kd-mflow-row .kd-micon') >= 54, 'Cofnij/Ponow >= 52x54 px');
  assert.ok(fontPx(MOBILE, '.kd-micon-i') >= 22, 'ikona Cofnij/Ponow >= 22px');
  assert.ok(fontPx(MOBILE, '.kd-micon-t') >= 11.5, 'podpis ikony flow >= 11.5px');
  assert.ok(widthPx(MOBILE, '.kd-mflow-row .kd-mflow-gear, .kd-mflow-row .kd-mclose') >= 50, 'gear/zamknij >= 50px');
  assert.ok(minH(MOBILE, '.kd-mflow .kd-tabs .kd-tab, .kd-mflow .kd-tabs .kd-step-chip') >= 50, 'kroki >= 50px');
  assert.ok(minH(MOBILE, '.kd-actions button') >= 50, 'dolny pasek akcji >= 50px');
  assert.ok(fontPx(MOBILE, '.kd-actions button') >= 15, 'dolny pasek akcji >= 15px');
  assert.ok(minH(MOBILE, '.kd-actions #kt-insert, .kd-actions #wd-insert, .kd-actions #cb-insert') >= 60, 'Wstaw do projektu >= 60px');
  assert.ok(fontPx(MOBILE, '.kd-actions #kt-insert, .kd-actions #wd-insert, .kd-actions #cb-insert') >= 15, 'Wstaw do projektu >= 15px');
  assert.ok(fontPx(MOBILE, '.kd-sec-title, .kt-pal-head') >= 14, 'naglowki sekcji/palety >= 14px');
  assert.ok(minH(MOBILE, '.kt-pal-btn') >= 56 && fontPx(MOBILE, '.kt-pal-btn') >= 15, 'paleta: kafle >= 56px i tekst >= 15px');
  assert.ok(fontPx(MOBILE, '.kt-pal-btn .kt-pal-ico') >= 26, 'ikona palety (emoji) >= 26px');
  assert.ok(heightPx(MOBILE, '.kt-pal-btn .kt-pal-ico') >= 40, 'box ikony palety >= 40px');
  assert.ok(widthPx(MOBILE, '.kt-pal-ico .kt-ico-img') >= 42, 'obrazek ikony palety >= 42px');
  assert.ok(widthPx(MOBILE, '.kt-tile-ico') >= 48 && heightPx(MOBILE, '.kt-tile-ico') >= 48, 'kafelek-klocka ikona >= 48px');
  assert.ok(fontPx(MOBILE, '.kt-tile-ico') >= 30, 'emoji klocka >= 30px');
  assert.ok(fontPx(MOBILE, '.kt-tile-name') >= 15, 'nazwa klocka >= 15px');
  assert.ok(minH(MOBILE, '.kt-pal-btn.kt-tile') >= 96, 'kafelek-klocka >= 96px wys.');
  assert.ok(minH(MOBILE, '.kd-more-tiles') >= 52, 'Wiecej typow >= 52px');
  assert.ok(minH(MOBILE, '.kt-row') >= 56, 'wiersz szafki >= 56px');
  assert.ok(fontPx(MOBILE, '.kt-name') >= 15, 'nazwa szafki >= 15px');
  assert.ok(minW(MOBILE, '.kt-row-ctrl button') >= 44 && minH(MOBILE, '.kt-row-ctrl button') >= 44, 'przyciski wiersza >= 44px');
  assert.ok(fontPx(MOBILE, '.kt-row-ctrl button') >= 18, 'ikony wiersza >= 18px');
  assert.ok(minH(MOBILE, '.kt-row-ctrl .kt-w') >= 44 && fontPx(MOBILE, '.kt-row-ctrl .kt-w') >= 16, 'pole szerokosci >= 44px / 16px');
  assert.ok(fontPx(MOBILE, '.kd-field') >= 14, 'kd-field >= 14px');
  assert.ok(minH(MOBILE, '.kd-field input, .kd-field select') >= 48 && fontPx(MOBILE, '.kd-field input, .kd-field select') >= 16, 'pola >= 48px / 16px');
  assert.ok(minH(MOBILE, '.kd-check') >= 48 && fontPx(MOBILE, '.kd-check') >= 15, 'checkbox >= 48px / 15px');
  assert.ok(fontPx(MOBILE, '.kd-prop-head') >= 17, 'naglowek wlasciwosci >= 17px');
  assert.ok(minH(MOBILE, '.kd-btn-row button') >= 48 && fontPx(MOBILE, '.kd-btn-row button') >= 15, 'przyciski akcji >= 48px / 15px');
  assert.ok(minH(MOBILE, '.kd-sheet-fold') >= 48, 'Zwin >= 48px');
  assert.ok(fontPx(MOBILE, '.kd-sheet-name') >= 16, 'nazwa w bottom sheet >= 16px');
  assert.ok(fontPx(MOBILE, '.kd-wval input') >= 24, 'pole szerokosci w sheet >= 24px');
});

test('S555: tapy mobilne kreatora >= 44px (S171 bez regresji) i nie zawezamy kolumn', () => {
  const vals = [...MOBILE.matchAll(/min-height:\s*(\d+)px/g)].map((m) => Number(m[1]));
  const small = vals.filter((v) => v < 44);
  assert.deepEqual(small, [], 'zadne min-height w bloku mobilnym S555 < 44 px: ' + small.join(','));
  assert.ok(minH(MOBILE, '.kd-body') >= 86 || /padding-bottom:\s*calc\(86px/.test(bodyOf(MOBILE, '.kd-body')), 'rezerwa na wyzszy pasek akcji');
});
