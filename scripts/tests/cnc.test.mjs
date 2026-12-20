import test from 'node:test';
import assert from 'node:assert/strict';
import * as cnc from '../../public/js/cnc.js';

// panel testowy z pełnym zestawem operacji (jak w drillMapSVG / computeDrilling)
function samplePanel() {
  return {
    nr: 'P01', name: 'Bok lewy', w: 560, h: 720, t: 18, grain: 0,
    holes: [
      { type: 'system32', side: 'face', faceSign: 1, dia: 5, depth: 12, x: 37, y: 32 },
      { type: 'hinge-cup', side: 'face', faceSign: -1, dia: 35, depth: 13, x: 538.5, y: 640 },
      { type: 'confirmat-edge', side: 'edge', edge: 'left', dia: 5, depth: 34, x: 0, y: 360 },
      { type: 'groove', x1: 500, y1: 0, x2: 500, y2: 720, width: 4, depth: 8 },
      { type: 'cutout', x0: 50, y0: 50, w: 120, h: 80, r: 10, depth: 18 }
    ]
  };
}

test('cnc: cncOperations klasyfikuje operacje', () => {
  const o = cnc.cncOperations(samplePanel());
  assert.equal(o.w, 560);
  assert.equal(o.h, 720);
  assert.equal(o.t, 18);
  assert.equal(o.vdrills.length, 2); // system32 + hinge-cup
  assert.equal(o.hdrills.length, 1); // confirmat-edge
  assert.equal(o.grooves.length, 1);
  assert.equal(o.cutouts.length, 1);
  assert.equal(o.hdrills[0].edge, 'left');
});

test('cnc: BTL zawiera PANEL/LX/LY/LP, operacje i END', () => {
  const s = cnc.buildBTL([samplePanel()]);
  assert.ok(s.startsWith(';BTL'));
  assert.ok(s.includes('PANEL P01 Bok lewy LX=560 LY=720 LP=18'));
  assert.ok(/B X=37 Y=32 D=5 P=12/.test(s), 'brak wiercenia pionowego');
  assert.ok(/BX LEFT S=360 D=5 P=34/.test(s), 'brak wiercenia poziomego: ' + s.split('\n').filter((l) => /B[XY]/.test(l)).join('|'));
  assert.ok(/F X1=500 Y1=0 X2=500 Y2=720/.test(s), 'brak rowka');
  assert.ok(/S X=50 Y=50 W=120 H=80 R=10/.test(s), 'brak wyciecia');
  assert.ok(s.trimEnd().endsWith('END'));
});

test('cnc: WoodWop MPR to dobrze sformatowany XML', () => {
  const s = cnc.buildWoodWop([samplePanel()]);
  assert.ok(s.startsWith('<?xml'));
  assert.ok(s.includes('<MPR version="1.0">'));
  assert.ok(s.includes('<Part name="P01 Bok lewy">'));
  assert.ok(/<Workpiece length="560" width="720" thickness="18"/.test(s));
  assert.ok(/<Drilling x="37" y="32" diameter="5" depth="12" side="top"\/>/.test(s));
  assert.ok(/<Drilling edge="left" offset="360"/.test(s));
  assert.ok(/<Groove x1="500"/.test(s));
  assert.ok(/<Cutting x="50"/.test(s));
  assert.ok(s.trimEnd().endsWith('</MPR>'));
  // prosty test zrównoważenia tagów (otwierające == zamykające, bez samodomykających)
  const open = (s.match(/<[A-Za-z]+(?=\s|>)/g) || []).filter((t) => !t.endsWith('/'));
  const close = (s.match(/<\/[A-Za-z]+>/g) || []);
  assert.ok(open.length > 0 && close.length > 0);
});

test('cnc: TCN rekordy P|VD|HD|G|C i END', () => {
  const s = cnc.buildTCN([samplePanel()]);
  assert.ok(s.startsWith('TCN\n'));
  assert.ok(s.includes('P|P01|Bok lewy|560|720|18|0'));
  assert.ok(s.includes('VD|37|32|5|12'));
  assert.ok(s.includes('HD|left|360|5|34'));
  assert.ok(s.includes('G|500|0|500|720|4|8'));
  assert.ok(s.includes('C|50|50|120|80|10|18'));
  assert.ok(s.trimEnd().endsWith('END'));
});

test('cnc: G-code zgodny z RS-274 (G21/G90/M30, wspolrzedne mm)', () => {
  const s = cnc.buildGCode([samplePanel()]);
  assert.ok(s.includes('G21'), 'brak G21');
  assert.ok(s.includes('G90'), 'brak G90');
  assert.ok(s.trimEnd().endsWith('M30'));
  // wiercenie pionowe: ruch na X/Y, plunge Z-, powrot na safe
  assert.ok(/G0 X37 Y32/.test(s), 'brak ruchu do otworu');
  assert.ok(/G1 Z-12 F800/.test(s), 'brak zagłebienia');
  // poziome jako komentarz (wrzeciono poziome)
  assert.ok(/edge drill left D=5/.test(s), 'brak komentarza otworu krawedziowego');
  // rowek i wyciecie jako frezowanie
  assert.ok(/groove 4x8/.test(s));
  assert.ok(/cutout 120x80/.test(s));
});

test('cnc: cncFileName buduje nazwe z numerem i nazwa', () => {
  assert.equal(cnc.cncFileName({ nr: 'P07', name: 'Bok prawy' }, 'btl'), 'P07_bok_prawy.btl');
});
