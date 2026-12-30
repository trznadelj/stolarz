// S344: wspolne bazy/budownicze szablonow i dekoracji proceduralnych.
// 1) Wszystkie szablony (z presetami) daja identyczny strukturalnie output jak przed refaktorem (zloty snapshot).
// 2) Stare duplikaty zniknely, wspolne helpery sa uzywane.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import crypto from 'node:crypto';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as core from '../../public/js/cabinet-core.js';
import * as canvasUtils from '../../public/js/canvas-utils.js';
import { resetStore } from './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');

// Zloty snapshot: kind -> liczba elementow + hash znormalizowanego JSON (bez losowych id / *Group).
const GOLD = {
    "stol-stelaz": {
      "count": 2,
      "hash": "e19e31c50fe808fe6ba1dc20c4fc5575c19fc2efb075976874949129280b6844"
    },
    "mebel-generyczny": {
      "count": 23,
      "hash": "0bcf99c431af23776e2891faaf861e734c561aff2544c023cc543f2404378381"
    },
    "szafka": {
      "count": 19,
      "hash": "9e2d0421d371a6bd0a539ee6f22885ac127f8acac0f51ce4673decc57dfd3872"
    },
    "szafka-pod-zlew": {
      "count": 18,
      "hash": "99e934b47f9e966d394446f6eca53e05f4387d3c033929c150bd10a013d69e09"
    },
    "szafka-pod-umywalke": {
      "count": 15,
      "hash": "6a61badcb35eac0be9df8310207fd5f182326a0027741dc63ddf28aa400e9c6d"
    },
    "szafa": {
      "count": 27,
      "hash": "925d4cb365340aaa4b0adfde232436793e337d54a67e4056faaed2ad2894251e"
    },
    "regal": {
      "count": 20,
      "hash": "2e71514a46b99984fb33467c9c26089c091f53a8c40902a78e3038c7d72122f8"
    },
    "regal-schodkowy": {
      "count": 71,
      "hash": "04aa10b98ae88fbdb3d374f24d6c649bb46d998076cd7c0b01123d73ac099411"
    },
    "komoda": {
      "count": 21,
      "hash": "d4a6a2ff8175f52b95b0b3622925e0127414c91d084ed972ee3b8c06562b22ee"
    },
    "komoda-d": {
      "count": 21,
      "hash": "031e8409d8f49335a9c2dabbf93656a0e23c5d4cb7d641e2e76e2d3c585ca99e"
    },
    "komoda-mix": {
      "count": 23,
      "hash": "d7c0b5dc9dec1c6f5284d05a6573f5289574c3e2fc4e0feade161e186acb9de2"
    },
    "rtv": {
      "count": 20,
      "hash": "cacfebac4b954c2b4ec1739f0903f04174ac9cdbbd6d05cc9a613bfa292b872f"
    },
    "nocna": {
      "count": 15,
      "hash": "0eb93cc38564b8ac0138660a0b885b498be2e8853d4a729834f71b1f69570b1d"
    },
    "szafka-wiszaca": {
      "count": 17,
      "hash": "e69c085acbd688ff2f8bca20f35643aad98ef4bb7d1019b5d3637cebeffb6776"
    },
    "szafka-wiszaca-szklana": {
      "count": 17,
      "hash": "1501515bdaaf246efbc85e2f0f426c3781b256c4ec5259af7ccfe3f16a766fab"
    },
    "witryna": {
      "count": 22,
      "hash": "4e2457cb3abf34123eee097a28f157aada02278a497515af598d8204ca7ba709"
    },
    "slupek": {
      "count": 22,
      "hash": "7f4622d28f8b316accfb5709cb69e6c4316d39ce315dadcd332efe9082dc3740"
    },
    "szafa-przesuwna": {
      "count": 37,
      "hash": "dd108dbf936fe29152e72b328704f898ff38bc2c1fb4cdebd5eef76cc425f4e9"
    },
    "biurko": {
      "count": 12,
      "hash": "8258843ca8d96c12e77a22262d0564fae6b121016ace8dc72466196c1a7d839e"
    },
    "biurko-sz": {
      "count": 22,
      "hash": "8f1c42b4b18c07e442235265baa4c75eb0e706291bf6b24419f18cbca2a00dd0"
    },
    "biurko-narozne": {
      "count": 13,
      "hash": "18c51aca14cf78e210edfb5e46511e0c1e3056b866f143d4e3197df701e3272c"
    },
    "lozko": {
      "count": 38,
      "hash": "1ceda6dd209f9acf6fe68bd1dde5dd63b17d435586fc6fbac43c3e20f674a1a4"
    },
    "lozeczko": {
      "count": 47,
      "hash": "93ad2433f424e689841296b8a084a8d10440a625d05bd12a44a63f3dde97621b"
    },
    "lozko-pojemnik": {
      "count": 34,
      "hash": "c29db18b1cbfa3bcfe8926d1682c5d912f5248284c6923151d989ce029983ca7"
    },
    "stol": {
      "count": 13,
      "hash": "529a1279620e9d26dedc7b0a575ab647cddba84ef8ad8fb009c44c37048d96a9"
    },
    "krzeslo": {
      "count": 16,
      "hash": "f8e364aa46a953b43f172c23badf02dabe74afc5a0fc4f32b61c13360b187fe5"
    },
    "polka-wiszaca": {
      "count": 3,
      "hash": "744a5115b3d0bad3bc8b369d12e62e4a287cffce5f89e347b2adc37dd9a09935"
    },
    "szafka-kuchenna": {
      "count": 19,
      "hash": "d874765a58e0d4f2d680ef3a8e35c52f5cc67a5c84b1acdd00cef24c02717a72"
    },
    "szuflady-kuchnia": {
      "count": 18,
      "hash": "828acf0e84b140f4c5034d59d1aa4c8e00b9cc5646d5b802a819fa8d47c477a1"
    },
    "blat": {
      "count": 1,
      "hash": "92547c9bd2842f48d565e1599c41c263ebf2dcda6e28eea10f5e73ed344daf3c"
    },
    "lamele": {
      "count": 25,
      "hash": "6582d736faf9e7229caa9a92784c1281810138169299ee585146179858dcc45f"
    },
    "szafka-przedpokoj": {
      "count": 37,
      "hash": "01daf2a8d904b35c45f52e3497ab60524658178b2d458f05f5d00e5f9b6eb2b8"
    },
    "szafka-cargo": {
      "count": 16,
      "hash": "ec24755596aca5a3f861c00fa3decbc8c873d325ba4a9dae4343fce5f1f960ce"
    },
    "szafka-cargo-wysoka": {
      "count": 23,
      "hash": "0c6cbc4211255bef3b437fcb6ea132003bec8a115001adab9e1a4eb1641c1c9c"
    },
    "szafka-pod-piekarnik": {
      "count": 16,
      "hash": "231812672ed84828be8d90ed311ec5d6d114eebe8deddf12046d31e3787a4e13"
    },
    "szafka-lustro": {
      "count": 16,
      "hash": "66818d04f03c3f593187fd61abce8d1d59d6fdec875bc003c2e43c69f00b6359"
    },
    "cokol": {
      "count": 1,
      "hash": "67ec86ee532c9905a7cce428875ba3420c7fdfa9a71aff47fed4a68339ed24b8"
    },
    "blenda": {
      "count": 1,
      "hash": "2ccdc601926c078c2c46e00c23c6520f490b6348db77f0dd6777bd40aef529f9"
    },
    "szafka-narozna": {
      "count": 19,
      "hash": "4ab0e9884bef81b2dc4b7e71074fc73855ba9a6d3b141b31fd00bdb344ceafce"
    },
    "szafka-narozna-128": {
      "count": 17,
      "hash": "259d4f71f33c7c036316a2d077aa2fb0eb9f4ce33a5006b8be937c31b2bb0335"
    },
    "szafka-narozna-128-lemans": {
      "count": 17,
      "hash": "4c743b0108bc606afc7ebd0b0e7eb6ec3a401b53815d567e55f3b7bb5449ee80"
    },
    "szafka-narozna-128-magic": {
      "count": 18,
      "hash": "4501a777e7314672a58289c0b2a7cc2445b8070fc04a6b0512c305b5bfe7211c"
    },
    "szafka-slepy": {
      "count": 14,
      "hash": "929449c0bcef91794de2e5a1cb6316c55369460f9d6cfa589dcd98926443b9ba"
    },
    "blat-narozny": {
      "count": 1,
      "hash": "28ef6bfa3acbfa9eee6187700896c890950ec89ca9c6e2946c7092dc3c306e78"
    },
    "szafka-pod-okap": {
      "count": 16,
      "hash": "56c296515070f1f16a1c9694f7c85cc9398817a9e22301e836b1ba678f848ff2"
    },
    "szafka-kosz": {
      "count": 15,
      "hash": "bd5bf0960ca1da10ecfb3be3f8f87af97509fa56fd9d22ffb5741ea7fb984426"
    },
    "obudowa-lodowki": {
      "count": 17,
      "hash": "297e5d47db5f7832ae1010c22b17fe379df644389139f4ead894b79cc5f4d7d6"
    },
    "slupek-piekarnik": {
      "count": 18,
      "hash": "acae544e24ebb1fc9b2191769b4869e0b5ab7d6e24ef42b2d9e8c6d5cf24aabd"
    },
    "panel-tv": {
      "count": 16,
      "hash": "5fa59f1b6455809cdb414f1af91d87c9e62f89c9535d198742d29507dc769c69"
    },
    "garderoba": {
      "count": 42,
      "hash": "368ea6cad7f0a34223ec8f5a2c9765fc5d9ac99a29935eb8a51c416c871f4f4a"
    },
    "szafka-pod-skos": {
      "count": 25,
      "hash": "8104fe3ae668b39516734ef8d1193e0e8caaa79369c9ca2d803c3c6598bb72d8"
    },
    "mebel-pod-schody": {
      "count": 23,
      "hash": "2aebda2eec87659230caebe54311be0226611c23b8e9da2e7ca2cb98c642eca1"
    },
    "lodowka-podblatowa": {
      "count": 13,
      "hash": "219ee611af6d9d5710a59b82d8a483bd9f1946333aa67d42e7c06e468746cf7a"
    },
    "slupek-cargo-agd": {
      "count": 20,
      "hash": "78fd06d6d4a267246788b175db9188f1e49d526d0000b9c0f6c889b67c90e2d4"
    },
    "kwiatek": {
      "count": 1,
      "hash": "c8557cdee44ac0b73d7bca9cdd9d94a501b1c4a24267a7772884ae188688bbe8"
    },
    "lozko-podnoszone": {
      "count": 22,
      "hash": "82aba04217d6386bb41312f020d26f4881f05c06e79da27cadfb22bed18184ba"
    }
  };
const EXTRA = ['lodowka-podblatowa', 'slupek-piekarnik', 'slupek-cargo-agd', 'kwiatek', 'mebel-generyczny'];

function strip(v) {
  if (Array.isArray(v)) return v.map(strip);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) { if (k === 'id' || /Group$/.test(k)) continue; o[k] = strip(v[k]); }
    return o;
  }
  return v;
}

test('S344: szablony generuja identyczny output jak przed refaktorem (53 kindy + preset routes)', () => {
  const kinds = [...new Set([...templates.TEMPLATES.map((t) => t.kind), ...EXTRA])];
  for (const kind of kinds) {
    resetStore(store);
    const tpl = templates.getTemplate(kind);
    let params = tpl ? Object.assign({}, tpl.defaults, { materialId: 'm-white18' }) : { materialId: 'm-white18' };
    if (kind === 'lodowka-podblatowa') params = Object.assign({ width: 600, height: 820, depth: 560, materialId: 'm-white18' }, params);
    const els = templates.generateFor(kind, params);
    assert.ok(Array.isArray(els) && els.length > 0, kind + ': brak elementow');
    if (kind === 'stol' || kind === 'krzeslo') {
      // S599: stół i krzesło to dekoracje ruchome (appliance), nie meble z płyt — poza goldenem płyt
      assert.equal(els.length, 1, kind + ': jeden element dekoracji');
      assert.equal(els[0].type, 'appliance', kind + ': typ appliance');
      assert.equal(els[0].appliance, kind === 'stol' ? 'table' : 'chair', kind + ': proceduralny model dekoracji');
      assert.equal(els[0].decorFurniture, true, kind + ': flaga dekoracji ruchomej');
      continue;
    }
    const norm = strip(els);
    const hash = crypto.createHash('sha256').update(JSON.stringify(norm)).digest('hex');
    assert.equal(norm.length, GOLD[kind].count, kind + ': liczba elementow');
    assert.equal(hash, GOLD[kind].hash, kind + ': struktura/transformy/materialy bez zmian');
  }
});

test('S344: wspolne helpery w cabinet-core i brak starych duplikatow w templates.js', () => {
  for (const name of ['EB_ALL', 'EB_NONE', 'EB_SHELF', 'addShelfRow', 'raiseAll', 'addAdjustableLegs']) {
    assert.ok(core[name] !== undefined, 'cabinet-core eksportuje ' + name);
  }
  const src = read('public/js/templates.js');
  for (const dead of ['function generateCargo', 'function generateMirrorCabinet', 'function generateOvenCabinet', 'function generateWasteCabinet', 'function generateHoodCabinet', 'function generateFridgeHousing', 'function generateWitryna']) {
    assert.equal(src.includes(dead), false, 'stary duplikat usuniety: ' + dead);
  }
  for (const use of ['addShelfRow(els,', 'raiseAll(', 'addAdjustableLegs(', 'addLiftBedding(els,', 'addTallOvenShelves(', 'addOvenFront(']) {
    assert.ok(src.includes(use), 'templates.js korzysta z ' + use);
  }
  assert.equal(/const eb(All|None|Shelf) = {/.test(src), false, 'brak lokalnych kopii oklein EB_*');
  const lines = src.split(/\r?\n/).length;
  assert.ok(lines < 2400, 'templates.js spadl z 2616 do ' + lines + ' linii');
});

test('S344: appliances.js wspolny dodawacz siatek i materialy (brak 7 kopii addMesh)', () => {
  const src = read('public/js/appliances.js');
  assert.ok(src.includes('function meshAdder(g)'), 'wspolny meshAdder');
  assert.equal(src.includes('const addMesh = (geom, m, x, y, z)'), false, 'lokalne kopie addMesh usuniete');
  assert.ok(src.includes('const addM = meshAdder(g);'), 'applianceGroup uzywa wspolnego addM');
  assert.equal((src.match(/color: 0x9aa1a8, metalness: 0\.85, roughness: 0\.35 \}/g) || []).length, 1, 'jeden material drutu');
  assert.equal((src.match(/color: 0xb9bec4, metalness: 0\.9, roughness: 0\.3 \}/g) || []).length, 1, 'jeden material slupka');
  assert.ok(src.split(/\r?\n/).length < 3150, 'appliances.js mniejszy niz 3150 linii');
});

test('S344: wspolny RNG canvas w paintings.js i print-art.js', () => {
  assert.ok(existsSync(new URL('public/js/canvas-utils.js', ROOT)), 'canvas-utils.js istnieje');
  assert.equal(typeof canvasUtils.rng, 'function');
  assert.equal(typeof canvasUtils.hashStr, 'function');
  const a = canvasUtils.rng(1337)();
  const b = canvasUtils.rng(1337)();
  assert.equal(a, b, 'deterministyczny');
  for (const f of ['public/js/paintings.js', 'public/js/print-art.js']) {
    const src = read(f);
    assert.ok(src.includes("from './canvas-utils.js'"), f + ' importuje rng');
    assert.equal(/function rng\(/.test(src), false, f + ' bez lokalnej kopii rng');
  }
});
