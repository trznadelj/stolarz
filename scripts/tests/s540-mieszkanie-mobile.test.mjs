// S540: wydajnosc "Mieszkanie w bloku" na telefonie — autodetekcja mobile → tryb Szybki (nawet mocny telefon),
// limit DPR/MSAA na mobile, lzejsze PBR (256 px) i mniej drobnych dekoracji w mieszkaniu, komunikat o trybie Szybkim.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as perfAuto from '../../public/js/perf-auto.js';
import * as materials from '../../public/js/materials.js';
import { ensureRefMaterials } from '../../public/js/demo-kuchnie-ref.js';
import { MIESZKANIE_FURNISH } from '../../public/js/rooms-data.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const DEMOS = read('public/js/app-demos.js');
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36';
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36';

test('S540: mocny telefon (8 rdzeni, 8 GB, GPU Unknown) → tryb Szybki; desktop mocny bez zmian', () => {
  const strongPhone = perfAuto.detectPerfProfile({ gpuRenderer: 'ANGLE (Unknown)', deviceMemory: 8, hardwareConcurrency: 8, devicePixelRatio: 3, userAgent: ANDROID_UA });
  assert.equal(strongPhone.mobile, true);
  assert.equal(strongPhone.weak, true, 'telefon zawsze fast: ' + JSON.stringify(strongPhone));
  assert.equal(strongPhone.tier, 'fast');
  assert.ok(strongPhone.reasons.includes('mobile-fast'), 'powod mobile-fast');
  const midPhone = perfAuto.detectPerfProfile({ gpuRenderer: 'Adreno (TM) 730', deviceMemory: 12, hardwareConcurrency: 8, devicePixelRatio: 3, userAgent: ANDROID_UA });
  assert.equal(midPhone.tier, 'fast', 'mocny Android z Adreno tez fast');
  const desktop = perfAuto.detectPerfProfile({ gpuRenderer: 'NVIDIA GeForce RTX 4070', deviceMemory: 16, hardwareConcurrency: 16, devicePixelRatio: 1, userAgent: DESKTOP_UA });
  assert.equal(desktop.weak, false, 'desktop RTX → Normalny (bez zmian)');
  assert.equal(desktop.tier, 'normal');
  const desktopUnknown = perfAuto.detectPerfProfile({ gpuRenderer: 'ANGLE (Unknown)', deviceMemory: 16, hardwareConcurrency: 16, devicePixelRatio: 1, userAgent: DESKTOP_UA });
  assert.equal(desktopUnknown.tier, 'normal', 'desktop Unknown bez zmian');
  // reczny wybor nadal ma priorytet
  const manual = perfAuto.pickStartupRenderMode({ storedMode: 'normal', profile: strongPhone });
  assert.equal(manual.mode, 'normal'); assert.equal(manual.manual, true);
  assert.equal(perfAuto.pickStartupRenderMode({ storedMode: '', profile: strongPhone }).mode, 'fast');
});

test('S540: mobile — limit DPR 1.5 i MSAA 2 w Normalnym (Szybki dalej 0.75); desktop bez limitu', () => {
  assert.ok(SCENE.includes('export function isMobileLike()'), 'isMobileLike');
  assert.ok(SCENE.includes('if (mobileLike) { if (!iconLike) q.dpr = Math.min(q.dpr, 1.5); if (q.msaa > 2) q.msaa = 2; }'), 'limit DPR/MSAA na mobile');
  assert.ok(SCENE.includes('if (fastRender) {'), 'tryb Szybki bez zmian (FAST_PIXEL_RATIO 0.75)');
  assert.ok(SCENE.split('\n').length < 5100, 'scene.js < 5100 linii');
  assert.ok(read('public/app.js').split('\n').length < 5400, 'app.js < 5400 linii');
});

test('S540: mieszkanie na telefonie — PBR 256 px, mniej drobnych dekoracji, automatyczny tryb Szybki + komunikat', () => {
  assert.ok(DEMOS.includes('const beginDemoMicro = (mobileLite) =>'), 'beginDemoMicro z flaga mobile');
  assert.ok(DEMOS.includes('materials.setMicroSize(full ? 0 : (mobileLite ? 256 : 512))'), 'mobile 256 px / desktop 512 px / ?pbr=1024 pelne');
  assert.ok(DEMOS.includes('const MOBILE_SKIP_DEC = {'), 'lista drobnych dekoracji pomijanych na mobile');
  const skip = [...DEMOS.match(/const MOBILE_SKIP_DEC = \{([^}]+)\}/)[1].matchAll(/(?:'([a-z0-9-]+)'|([a-z][a-z0-9-]*))\s*:/g)].map((m) => m[1] || m[2]);
  assert.ok(skip.length >= 10, 'min. 10 typow dekoracji pomijanych na mobile (jest ' + skip.length + ')');
  const skippedInFurnish = (MIESZKANIE_FURNISH || []).filter((f) => f.dec && skip.includes(f.dec)).length;
  assert.ok(skippedInFurnish >= 12, 'pomijane dekoracje wystepuja w mieszkaniu (' + skippedInFurnish + ' szt.)');
  assert.ok(DEMOS.includes('if (mob && f.dec && MOBILE_SKIP_DEC[f.dec]) return;'), 'filtr dziala tylko na mobile (desktop bez zmian)');
  assert.ok(DEMOS.includes('const mob = isMobileDemo();') && DEMOS.includes('const prevMicro = beginDemoMicro(mob);'), 'mieszkanie uzywa flagi mobile');
  assert.ok(DEMOS.includes("if (mob && ctx.renderAutoChoice !== false) {") && DEMOS.includes("ctx.applyRenderUI('fast')"), 'mobile auto → tryb Szybki');
  assert.ok(DEMOS.includes("ctx.i18n.t('render.heavyFastToast')"), 'komunikat o ciezkiej scenie');
  const en = /'render\.heavyFastToast': '([^']+)'/.exec(read('public/js/i18n.js'));
  assert.ok(en && /Fast mode|Heavy scene/i.test(en[1]), 'i18n EN render.heavyFastToast');
  i18n.setLang('pl');
  const pl = i18n.t('render.heavyFastToast');
  assert.ok(pl && pl !== 'render.heavyFastToast' && /Szybki/.test(pl), 'i18n PL render.heavyFastToast: ' + pl);
  // materialy 256 px faktycznie generuja mniejsze mapy
  resetStore(store); i18n.setLang('pl'); ensureRefMaterials();
  materials.setMicroSize(256);
  const m = materials.materialFor({ materialId: 'm-ref-04-top', width: 1200, height: 600 });
  assert.ok(m.normalMap && m.normalMap.image.width === 256, 'mikrostruktura 256 px na mobile');
  materials.setMicroSize(512);
});
