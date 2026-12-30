// S689: menu burgerowe - grupa AI przeniesiona z root do podmenu Projekt (na koniec, z separatorem); idki i handlery zachowane.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const i18nSrc = read('public/js/i18n.js');
const AI_GLUE = read('public/js/ai-designer-glue.js');
const AI_PANEL = read('public/js/ai-panel.js');

test('S689 (1): root menu bez AI (i jego separatora); grupy: project, export, help, account', () => {
  const fm = HTML.slice(HTML.indexOf('id="file-menu"'), HTML.indexOf('<div class="tb-group" id="undo-group">'));
  const rootStart = fm.indexOf('data-fm-view="root"');
  const root = fm.slice(rootStart, fm.indexOf('data-fm-view="project"'));
  const groups = [...root.matchAll(/data-fm-group="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(groups, ['project', 'export', 'help', 'account'], 'kolejnosc grup w root');
  assert.ok(!/data-fm-group="ai"/.test(HTML), 'brak grupy AI w całym menu');
  assert.ok(!/data-fm-view="ai"/.test(HTML), 'brak podmenu data-fm-view="ai"');
  assert.ok(!/data-i18n="menu\.root\.ai"/.test(root), 'brak etykiety AI w root');
  assert.ok(!/fm-root-sep">\s*<hr/.test(root), 'brak pustego separatora po usunięciu AI');
  assert.match(root, /data-fm-group="account"[\s\S]*?<div class="file-menu-exp"/, 'po Koncie od razu uwaga eksperymentalna (bez AI)');
});

test('S689 (2): podmenu Projekt ma na końcu sekcję AI z separatorem i tymi samymi przyciskami (idki + ikony + i18n)', () => {
  const projStart = HTML.indexOf('data-fm-view="project"');
  const projEnd = HTML.indexOf('data-fm-view="export"', projStart);
  const proj = HTML.slice(projStart, projEnd);
  assert.ok(proj.includes('data-menu-group="ai"') && proj.includes('id="project-ai-group"'), 'grupa AI w Projekcie');
  assert.ok(proj.indexOf('data-i18n="menu.root.ai"') > proj.indexOf('id="btn-readonly-link"'), 'etykieta AI na końcu (po Link podglądu)');
  assert.ok(proj.indexOf('id="project-ai-group"') > proj.indexOf('id="btn-readonly-link"'), 'sekcja AI po pozycjach Projektu');
  assert.ok(/<hr class="file-sep">\s*<div class="file-menu-label" data-i18n="menu\.root\.ai"/.test(proj), 'separator przed AI');
  for (const id of ['btn-ai-toggle', 'btn-ai-designer', 'btn-photo-quote']) {
    assert.ok(proj.includes('id="' + id + '"'), 'przycisk AI w Projekcie: #' + id);
    assert.match(proj, new RegExp('<(?:button|label)(?=[^>]*id="' + id + '")(?=[^>]*data-icon=)[^>]*>'), id + ' z data-icon');
  }
  const toggle = proj.match(/<button[^>]*id="btn-ai-toggle"[^>]*>/)[0];
  assert.match(toggle, /class="fm-ai-toggle hidden"/, 'btn-ai-toggle nadal ukryty (S547)');
  assert.match(toggle, /role="menuitemcheckbox"/, 'rola checkbox');
  const pq = proj.match(/<button[^>]*id="btn-photo-quote"[^>]*>/)[0];
  assert.match(pq, /class="fm-pq-toggle hidden"/, 'btn-photo-quote nadal ukryty (S547)');
  const designer = proj.match(/<button[^>]*id="btn-ai-designer"[^>]*>/)[0];
  assert.ok(!/\bhidden\b/.test(designer), 'btn-ai-designer widoczny');
  assert.ok(!proj.includes('btn-ai-furniture-menu'), 'bez duplikatu AI mebel w menu');
});

test('S689 (3): i18n i handlery bez zmian (AI mebel / asystent / foto-wycena) + parytet', () => {
  assert.ok(i18nSrc.includes("'menu.root.ai': 'AI'"), 'klucz etykiety AI zostaje');
  assert.ok(i18nSrc.includes("'ad.menu'") && i18nSrc.includes("'pq.menu'") && i18nSrc.includes("'ai.menu'"), 'klucze przycisków zostają');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  // handlery przycisków AI nadal podpięte (te same idki)
  assert.ok(AI_GLUE.includes("$('btn-ai-designer')"), 'handler btn-ai-designer (ai-designer-glue.js)');
  assert.ok(AI_PANEL.includes("$('btn-ai-toggle')"), 'handler btn-ai-toggle (ai-panel.js)');
  assert.ok(AI_GLUE.includes("$('btn-photo-quote')"), 'handler btn-photo-quote (ai-designer-glue.js)');
  assert.ok(APP.includes("data-fm-group"), 'drill-down menu nadal działa dla Projektu');
});
