// S669: krótkie nagłówki i opisy kafli huba Dodaj (i kart Kreatorów) — 1–2 słowa nagłówka, opis ≤ ~30 znaków; PL/EN, sens zachowany.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as hub from '../../public/js/add-hub.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const HUBMARK = HTML.slice(HTML.indexOf('id="add-hub"'), HTML.indexOf('<div id="layout">'));
const CREATORS = HTML.slice(HTML.indexOf('id="tpl-creators"'), HTML.indexOf('id="templates-grid"'));

const EXPECT = {
  'ah.template': ['Mebel', 'Furniture'], 'ah.templateSub': ['Gotowe meble', 'Ready furniture'],
  'ah.creator': ['Kreator', 'Creator'], 'ah.creatorSub': ['Szafka z płyt', 'Quick cabinet'],
  'ah.ai': ['AI mebel', 'AI furniture'], 'ah.aiSub': ['Mebel z opisu', 'From description'],
  'ah.examples': ['Przykłady', 'Examples'], 'ah.examplesSub': ['Pokoje i kuchnie', 'Rooms & kitchens'],
  'ah.import': ['Import', 'Import'], 'ah.importSub': ['Wgraj projekt .json', 'Upload .json project'],
  'ah.empty': ['Pusty pokój', 'Empty room'], 'ah.emptySub': ['Nowy pokój', 'New room'],
  'tpl.closet': ['Szafa', 'Wardrobe'], 'ah.closetSub': ['Wnęka, wnętrze, drzwi', 'Niche, interior, doors'],
  'tpl.creatorWizard': ['Wnętrze szafy', 'Wardrobe interior'], 'tpl.creatorWizardDesc': ['Skos i wnętrze', 'Slope & interior'],
  'tpl.creatorWardrobe': ['Szafa przesuwna', 'Sliding wardrobe'], 'wiz.open2dDesc': ['Wymiary i moduły', 'Dimensions & modules'],
  'ah.kitchen': ['Kuchnia', 'Kitchen'], 'ah.kitchenSub': ['Ciąg mebli i AGD', 'Cabinets & appliances'],
  'ah.kitchenResume': ['Edytuj kuchnię', 'Edit kitchen'], 'ah.kitchenResumeSub': ['Zapisany ciąg', 'Saved run']
};
const len = (s) => [...String(s)].length;

test('S669 (1): krótkie nagłówki (≤ 20 znaków) i opisy (≤ 30 znaków) wszystkich kafli huba — PL/EN', () => {
  i18n.setLang('pl');
  for (const [k, [pl, en]] of Object.entries(EXPECT)) {
    assert.equal(i18n.tIn(k, 'pl'), pl, 'PL ' + k);
    assert.equal(i18n.tIn(k, 'en'), en, 'EN ' + k);
    if (!/Sub$|Desc$|open2dDesc/.test(k)) assert.ok(len(pl) <= 20 && len(en) <= 20, 'nagłówek krótki: ' + k + ' (' + len(pl) + '/' + len(en) + ')');
  }
  const descKeys = Object.keys(EXPECT).filter((k) => /Sub$|Desc$|open2dDesc/.test(k));
  for (const k of descKeys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(len(pl) <= 30, 'opis PL ≤ 30 znaków: ' + k + ' = "' + pl + '" (' + len(pl) + ')');
    assert.ok(len(en) <= 30, 'opis EN ≤ 30 znaków: ' + k + ' = "' + en + '" (' + len(en) + ')');
  }
  // przykłady z zadania (PL/EN)
  assert.equal(i18n.tIn('tpl.closet', 'pl'), 'Szafa');
  assert.equal(i18n.tIn('ah.closetSub', 'pl'), 'Wnęka, wnętrze, drzwi');
  assert.equal(i18n.tIn('tpl.creatorWizard', 'pl'), 'Wnętrze szafy');
  assert.equal(i18n.tIn('tpl.creatorWizardDesc', 'pl'), 'Skos i wnętrze');
  assert.equal(i18n.tIn('tpl.creatorWardrobe', 'pl'), 'Szafa przesuwna'); // S692
  assert.equal(i18n.tIn('wiz.open2dDesc', 'pl'), 'Wymiary i moduły');
  assert.equal(i18n.tIn('ah.kitchen', 'pl'), 'Kuchnia');
  assert.equal(i18n.tIn('ah.kitchenSub', 'pl'), 'Ciąg mebli i AGD');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S669 (2): hub i Kreatory używają tych samych krótkich kluczy; w index.html nie ma już długich opisów (fallback = PL)', () => {
  // wszystkie kafle huba (data-ah-target) mają parę klucz key+subKey z krótkimi wartościami
  for (const x of hub.ADD_HUB_TARGETS) {
    assert.ok(HUBMARK.includes('data-i18n="' + x.key + '"') && HUBMARK.includes('data-i18n="' + x.subKey + '"'), 'kafel huba ma klucze: ' + x.id);
    assert.ok(EXPECT[x.key] || x.key === 'ah.kitchenResume', 'klucz nagłówka w mapie: ' + x.key);
    assert.ok(len(i18n.tIn(x.subKey, 'pl')) <= 30 && len(i18n.tIn(x.subKey, 'en')) <= 30, 'opis kafla huba krótki: ' + x.subKey);
  }
  // Kreatory (karty) używają tych samych skróconych kluczy
  for (const k of ['tpl.closet', 'tpl.closetDesc', 'tpl.creatorWizard', 'tpl.creatorWizardDesc', 'tpl.creatorWardrobe', 'wiz.open2dDesc']) {
    assert.ok(CREATORS.includes('data-i18n="' + k + '"'), 'karta Kreatorów: ' + k);
  }
  // brak dawnych długich tekstów w index.html (fallback PL)
  const oldTexts = [
    'Wnęka W×H×G — sekcje, drążki, półki, szuflady; drzwi otwierane lub przesuwne',
    'Kreator szafy — wnętrze i skos', 'Szafa przesuwna — kreator 2D', 'Kuchnia (kreator 2D)',
    'Ciąg mebli z wymiarami, AGD i podglądem 3D', 'Wymiary, skos (także częściowy), lista modułów wnętrza i podgląd 3D',
    'Sekcje wnętrza, szuflady, wieszaki i skos sufitu', 'Opisz mebel — AI go zbuduje', 'Wgraj plik projektu (.json)',
    'Zacznij od wymiarów pokoju', 'Szafa… — kreator'
  ];
  for (const t of oldTexts) assert.ok(!HTML.includes(t), 'brak starego długiego tekstu w index.html: ' + t.slice(0, 40));
  for (const t of ['Wnęka, wnętrze, drzwi', 'Skos i wnętrze', 'Wymiary i moduły', 'Ciąg mebli i AGD', 'Mebel z opisu', 'Mebel']) { // S692: bez Pustego pokoju
    assert.ok(HTML.includes(t), 'krótki fallback w index.html: ' + t);
  }
  // data-i18n na kaflach pozostają (i18n nadal tłumaczy po zmianie języka)
  assert.ok(HUBMARK.includes('data-i18n="tpl.closet"') && HUBMARK.includes('data-i18n="ah.closetSub"'));
  assert.ok(HUBMARK.includes('data-i18n="tpl.creatorWizard"') && HUBMARK.includes('data-i18n="tpl.creatorWizardDesc"'));
  assert.ok(HUBMARK.includes('data-i18n="tpl.creatorWardrobe"') && HUBMARK.includes('data-i18n="wiz.open2dDesc"'));
  assert.ok(HUBMARK.includes('data-i18n="ah.kitchen"') && HUBMARK.includes('data-i18n="ah.kitchenSub"'));
});
