// S733: dwie otwarte uwagi 29.12 — Kuchnia (talerze vs miska z oliwkami na blacie, model miski) i Przedpokój (szafa 3-drzwiowa, bez dużych drzwi blokujących środek).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as rooms from '../../public/js/rooms-data.js';
import * as decorations from '../../public/js/decorations.js';
import * as templates from '../../public/js/templates.js';
import * as cabinetModel from '../../public/js/cabinet-model.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('S733 (1): Kuchnia — talerze i miska z oliwkami nie stykają się na stole (wszystkie przykłady, w tym Kuchnia)', () => {
  const scan = (name, list) => {
    const bowls = list.filter((f) => f && f.dec === 'miska-oliwki');
    const plates = list.filter((f) => f && (f.dec === 'talerze' || f.dec === 'stos-talerzy'));
    for (const b of bowls) for (const p of plates) {
      const bd = decorations.decorationById(b.dec), pd = decorations.decorationById(p.dec);
      const bw = b.w || bd.width || 200, bdp = b.d || bd.depth || 200, pw = p.w || pd.width || 200, pdp = p.d || pd.depth || 200;
      const ox = Math.min(b.x + bw / 2, p.x + pw / 2) - Math.max(b.x - bw / 2, p.x - pw / 2);
      const oz = Math.min(b.z + bdp / 2, p.z + pdp / 2) - Math.max(b.z - bdp / 2, p.z - pdp / 2);
      assert.ok(!(ox > 0 && oz > 0), name + ': miska (' + b.x + ',' + b.z + ') nachodzi na talerze (' + p.x + ',' + p.z + ') ' + Math.round(ox) + '×' + Math.round(oz));
    }
  };
  for (const [name, list] of Object.entries(rooms.ROOM_FURNISH)) scan(name, list);
  scan('MIESZKANIE', rooms.MIESZKANIE_FURNISH);
  // Kuchnia WOW: misa ecru na stole (TX+120, szer. 320) i świece (TX-250, szer. 200) — bez nachodzenia (odstęp ~110 mm)
  const wow = read('public/js/demo-kuchnia-wow.js');
  assert.ok(wow.includes("addDecor('wow-bowl', TX + 120, 768, TZ, 0, { w: 320, h: 130, d: 320, color: KUCHNIA_WOW_PALETTE.ecru, fill: 'olives'"), 'Kuchnia WOW: misa z oliwkami na stole');
  assert.ok(wow.includes("addDecor('swiece', TX - 250, 768, TZ - 20, 0, { w: 200, h: 150, d: 200 })"), 'Kuchnia WOW: świece obok misy');
  const dx = Math.abs((120) - (-250)); // 370 mm między środkami; połowa szerokości 160+100=260 → 110 mm odstępu
  assert.ok(dx - (320 / 2 + 200 / 2) >= 100, 'Kuchnia WOW: misa i świece nie stykają się (odstęp ' + (dx - 260) + ' mm)');
});

test('S733 (2): Przedpokój — szafa 3-drzwiowa: 3 skrzydła przesuwne + szafka 3+3 drzwi z uchwytami, bez dużych drzwi', () => {
  resetStore(store); i18n.setLang('pl');
  // (a) główna szafa przesuwna w Przedpokoju — 3 skrzydła, każde ~648 mm (podział na 3 równe części, nie 2 wielkie drzwi)
  const entry = rooms.ROOM_FURNISH['Przedpokój'].find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.ok(entry, 'szafa przesuwna w Przedpokoju');
  const cfg = cabinetModel.normalizeCabinetConfig(entry.cabinet);
  assert.equal(cfg.sliding.leaves, 3, '3 skrzydła przesuwne');
  const els = templates.generateFor('mebel-generyczny', cfg);
  const sliding = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
  assert.equal(sliding.length, 3, '3 drzwi przesuwne');
  for (const d of sliding) assert.ok(d.width < 700 && d.width > 600, 'skrzydło ~648 mm: ' + Math.round(d.width));
  assert.ok(cfg.sections.length === 3, '3 piony — środek dostępny po odsunięciu skrzydła');
  // (b) szafka-przedpokoj (1200 mm): 3 górne + 3 dolne drzwi ~395 mm, każde z uchwytem, środkowe osobne
  const hall = rooms.ROOM_FURNISH['Przedpokój'].find((f) => f.kind === 'szafka-przedpokoj');
  assert.ok(hall, 'szafka-przedpokoj');
  assert.equal(hall.overrides.doors, 3, '3 dolne drzwi');
  assert.equal(hall.overrides.topDoors, 3, '3 górne drzwi');
  const tp = templates.getTemplate('szafka-przedpokoj');
  const hels = templates.generateFor('szafka-przedpokoj', Object.assign({}, tp.defaults, hall.overrides, { materialId: hall.material }));
  const doors = hels.filter((e) => e.type === 'door');
  assert.equal(doors.length, 6, '3+3 skrzydła');
  for (const d of doors) {
    assert.ok(d.width >= 360 && d.width <= 430, 'szerokość skrzydła ~395 mm: ' + Math.round(d.width));
    assert.equal(d.handle, true, 'każde skrzydło ma uchwyt: ' + d.name);
    assert.ok(d.hingeCount >= 2, 'min. 2 zawiasy na skrzydło: ' + d.name);
  }
  assert.equal(doors.filter((d) => d.name === i18n.t('n.doorMiddle')).length, 2, 'dwa środkowe skrzydła (góra i dół)');
  const names = doors.map((d) => d.name);
  assert.ok(names.includes('Drzwi lewe') && names.includes('Drzwi środkowe') && names.includes('Drzwi prawe'), 'nazwy lewe/środkowe/prawe: ' + names.join(', '));
  assert.equal(i18n.tIn('n.doorMiddle', 'en'), 'Middle door', 'i18n EN');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n');
  // brak dużych drzwi (stary układ 2×591 mm) w szafce
  const bigDoors = hels.filter((e) => e.type === 'door' && e.width > 500);
  assert.equal(bigDoors.length, 0, 'brak dużych drzwi > 500 mm w szafce');
});
