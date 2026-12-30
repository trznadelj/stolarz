// S272: VR/AR to tryby w pasku trybow (segmenty .mode-xr-btn), bez pozycji w menu Pomoc.
// "Montuj w AR" = tryb Pokoj w AR: z zaznaczonym meblem AR startuje montaz krok po kroku, bez zaznaczenia - pokoj 1:1.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as xrModeBar from '../../public/js/xr-mode-bar.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();
const AR = read('public/js/ar.js');
const VR = read('public/js/vr.js');
const PROFILES = read('public/js/profiles.js');
const I18N = read('public/js/i18n.js');

const topbarHtml = HTML.slice(HTML.indexOf('<header id="topbar">'), HTML.indexOf('</header>'));
const groupHtml = topbarHtml.slice(topbarHtml.indexOf('id="mode-group"'), topbarHtml.indexOf('</div>', topbarHtml.indexOf('id="mode-group"')));
const navStart = topbarHtml.indexOf('id="mode-seg-mobile"');
const navHtml = topbarHtml.slice(navStart, topbarHtml.indexOf('</nav>', navStart));
const helpStart = HTML.indexOf('data-fm-view="help"');
const helpGroupStart = HTML.indexOf('data-menu-group="help"', helpStart);
const helpHtml = helpStart >= 0 && helpGroupStart >= 0 ? HTML.slice(helpGroupStart, HTML.indexOf('</div>', helpGroupStart)) : '';
const fmStart = HTML.indexOf('id="file-menu"');
const fmHtml = HTML.slice(fmStart, HTML.indexOf('<div class="tb-group" id="undo-group">', fmStart));

test('S272: menu Pomoc nie ma juz VR / AR / Montuj w AR (ani nigdzie w menu burgerowym)', () => {
  assert.ok(helpHtml.length > 50, 'widok Pomoc w menu');
  assert.ok(!HTML.includes('id="btn-vr"'), 'brak #btn-vr w index.html');
  assert.ok(!HTML.includes('id="btn-ar"'), 'brak #btn-ar w index.html');
  assert.ok(!HTML.includes('id="btn-ar-assembly"'), 'brak #btn-ar-assembly w index.html');
  assert.ok(!/btn-(vr|ar|ar-assembly)/.test(fmHtml), 'brak VR/AR w calym menu burgerowym (bez duplikatow)');
  assert.ok(!helpHtml.includes('vr.enter'), 'brak klucza vr.enter w Pomocy');
  assert.ok(!helpHtml.includes('ar.menuAssembly'), 'brak klucza ar.menuAssembly w Pomocy');
  // pozostale pozycje Pomocy zostaja (jezyk/profil/statystyki przeniesione do Konto)
  for (const id of ['btn-learn-menu', 'btn-help']) {
    assert.ok(helpHtml.includes('id="' + id + '"'), 'Pomoc nadal ma ' + id);
  }
  const acctStart = HTML.indexOf('data-menu-group="account"');
  const acctHtml = HTML.slice(acctStart, acctStart + 4000);
  for (const id of ['btn-lang-menu', 'btn-profile-menu', 'btn-analytics-optout']) {
    assert.ok(acctHtml.includes('id="' + id + '"'), 'Konto ma ' + id);
    assert.ok(!helpHtml.includes('id="' + id + '"'), 'Pomoc nie ma juz ' + id);
  }
});

test('S272: VR/AR zostaja jako segmenty trybow (desktop + mobile) z i18n tooltipow', () => {
  for (const [label, seg] of [['desktop', groupHtml], ['mobile', navHtml]]) {
    assert.ok(seg.includes('class="mode-xr-btn" type="button" data-xr="vr"'), label + ': VR');
    assert.ok(seg.includes('class="mode-xr-btn" type="button" data-xr="ar"'), label + ': AR');
    assert.ok(seg.includes('data-i18n-title="vr.enter"'), label + ': i18n title VR');
    assert.ok(seg.includes('data-i18n-title="ar.enterTitle"'), label + ': i18n title AR');
    assert.equal((seg.match(/class="mode-xr-btn/g) || []).length, 2, label + ': tylko VR + AR');
    assert.ok(!seg.includes('data-mode="vr"') && !seg.includes('data-mode="ar"'), label + ': VR/AR to nie tryby pracy');
  }
  // S246b bez zmian: VR tylko na goglach, AR na telefonach
  assert.equal(xrModeBar.looksLikeVrDevice({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64; Quest 3) OculusBrowser/32.0' }), true, 'gogle => VR');
  assert.equal(xrModeBar.looksLikeVrDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126.0 Mobile Safari/537.36' }), false, 'telefon => bez VR');
});

test('S272: app.js - wejscie VR/AR z paska trybow, bez delegacji do przyciskow menu', () => {
  assert.ok(!APP.includes('bindVRButton'), 'brak bindVRButton');
  assert.ok(!APP.includes('bindARButton'), 'brak bindARButton');
  assert.ok(!APP.includes('initVR({})') && !APP.includes('initAR({})'), 'bez initVR/initAR');
  assert.ok(APP.includes('async function enterVrMode()'), 'enterVrMode w app.js');
  assert.ok(APP.includes('async function enterArMode()'), 'enterArMode w app.js');
  assert.ok(APP.includes("if (kind === 'vr') enterVrMode(); else if (kind === 'ar') enterArMode();"), 'onEnter wola enterVrMode/enterArMode');
  assert.ok(APP.includes("arWantsAssembly() ? await ar.enterAssemblyAR() : await ar.enterAR()"), 'AR: montaz gdy arWantsAssembly, inaczej pokoj');
  assert.ok(APP.includes('xrModeBar.arEntryMode({ workMode: store.workMode, selectedId: store.selectedId })'), 'arWantsAssembly uzywa arEntryMode');
  assert.ok(APP.includes('xrModeBar.arLabelKeys(arWantsAssembly())'), 'podpowiedz AR z arLabelKeys');
  assert.ok(APP.includes('syncXrBarLabels();'), 'syncXrBarLabels wywolywane');
  assert.ok(!APP.includes('btn-vr'), 'brak #btn-vr w app.js');
  assert.ok(!APP.includes("'btn-ar'") && !APP.includes("'btn-ar-assembly'"), 'brak przyciskow AR w app.js');
  assert.ok(!APP.includes("$('btn-vr')"), 'brak $ btn-vr w app.js');
});

test('S272: "Montuj w AR" = tryb Pokoj w AR (arEntryMode / arLabelKeys) + klucze i18n PL/EN', () => {
  assert.equal(xrModeBar.arEntryMode({ workMode: 'furniture', selectedId: 'e1' }), 'assembly', 'Pokoj + zaznaczony mebel => montaz');
  assert.equal(xrModeBar.arEntryMode({ workMode: 'furniture', selectedId: null }), 'room', 'Pokoj bez zaznaczenia => pokoj');
  assert.equal(xrModeBar.arEntryMode({ workMode: 'furniture' }), 'room', 'Pokoj bez selectedId => pokoj');
  assert.equal(xrModeBar.arEntryMode({ workMode: 'presentation', selectedId: 'e1' }), 'room', 'Prezentacja => pokoj');
  assert.equal(xrModeBar.arEntryMode({ workMode: 'plan', selectedId: 'e1' }), 'room', 'Rzut => pokoj');
  assert.equal(xrModeBar.arEntryMode({ workMode: 'construction', selectedId: 'e1' }), 'room', 'Mebel => pokoj');
  assert.equal(xrModeBar.arEntryMode(), 'room', 'brak argumentow => pokoj');
  assert.deepEqual(xrModeBar.arLabelKeys(true), { label: 'ar.menuAssembly', title: 'ar.assembly.enterTitle' });
  assert.deepEqual(xrModeBar.arLabelKeys(false), { label: 'ar.enter', title: 'ar.enterTitle' });
  for (const k of ['vr.enter', 'ar.enter', 'ar.menuAssembly', 'ar.enterTitle', 'ar.assembly.enterTitle', 'vr.loadError', 'ar.loadError']) {
    const n = I18N.split("'" + k + "':").length - 1;
    assert.equal(n, 2, 'i18n ' + k + ' w PL i EN (jest ' + n + ')');
  }
});

test('S272: brak smieci po przyciskach menu (profiles / style / vr.js / ar.js / i18n)', () => {
  assert.ok(!PROFILES.includes('btn-vr') && !PROFILES.includes('btn-ar') && !PROFILES.includes('btn-ar-assembly'), 'profile bez ukrywania usunietych przyciskow');
  assert.ok(!CSS.includes('#file-menu #btn-ar'), 'CSS bez ikon usunietych przyciskow');
  assert.ok(!CSS.includes('btn-vr'), 'CSS bez #btn-vr');
  assert.ok(!VR.includes('initVR') && !VR.includes('btn-vr'), 'vr.js bez initVR / btn-vr');
  assert.ok(!AR.includes('initAR') && !AR.includes('btn-ar'), 'ar.js bez initAR / btn-ar');
  assert.ok(!I18N.includes("'vr.unavailable'") && !I18N.includes("'ar.unavailable'"), 'i18n bez nieuzywanych kluczy unavailable');
  // sesje XR nadal w vr.js / ar.js
  assert.match(VR, /requestSession\('immersive-vr'/);
  assert.match(AR, /requestSession\('immersive-ar'/);
  assert.match(AR, /export async function enterAssemblyAR/);
});
