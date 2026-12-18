// appliances.js — geometria dekoracji proceduralnych (AGD, elektryka, meble tapicerowane, warsztat, łazienka itd.).
// Wydzielone z scene.js: funkcja applianceGroup(el, g) dodaje siatki do grupy THREE.Group.
import * as THREE from 'three';

// Sprzęt AGD (dekoracje proceduralne): płyta indukcyjna, zlew, lodówka.
export function applianceGroup(el, g) {
  const mk = (bw, bh, bd, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  const cyl = (r, h, mat, x, y, z, axis) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), mat);
    m.position.set(x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    else if (axis === 'z') m.rotation.x = Math.PI / 2;
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.9, roughness: 0.35 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.8, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x101114, metalness: 0.3, roughness: 0.12 });
  const burner = new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.2, roughness: 0.4 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe9ebee, metalness: 0.1, roughness: 0.5 });
  const w = el.width, d = el.depth, h = el.height;
  if (el.appliance === 'cooktop') {
    // cienka płyta szklano-ceramiczna + 4 pola indukcyjne
    g.add(mk(w, 8, d, glass, 0, 4, 0));
    const rr = Math.min(w, d) * 0.16;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      g.add(cyl(rr, 2, burner, sx * w * 0.25, 9, sz * d * 0.25, 'y'));
    }
  } else if (el.appliance === 'sink') {
    // Zlew nablatowy (drop-in) — widoczny także z góry: kołnierz-ramka na blacie, ciemna misa, odpływ, bateria.
    const rimH = 18, fr = 46;
    const basinMat = new THREE.MeshStandardMaterial({ color: 0x3c434a, metalness: 0.75, roughness: 0.35 });
    g.add(mk(w, 8, d, steel, 0, 4, 0)); // podstawa kołnierza
    const fh = rimH - 8, fy = 8 + fh / 2;
    g.add(mk(w, fh, fr, steel, 0, fy, -d / 2 + fr / 2)); // ramka: tył
    g.add(mk(w, fh, fr, steel, 0, fy, d / 2 - fr / 2)); // przód
    g.add(mk(fr, fh, d - 2 * fr, steel, -w / 2 + fr / 2, fy, 0)); // lewy
    g.add(mk(fr, fh, d - 2 * fr, steel, w / 2 - fr / 2, fy, 0)); // prawy
    g.add(mk(w - 2 * fr, 2, d - 2 * fr, basinMat, 0, 14, 0)); // misa (widoczna w ramce, 3 mm poniżej krawędzi)
    g.add(cyl(26, 3, steel, 0, 15.5, -d * 0.03, 'y')); // sitko odpływu
    g.add(cyl(10, 4, new THREE.MeshStandardMaterial({ color: 0x111317, metalness: 0.3, roughness: 0.5 }), 0, 16.2, -d * 0.03, 'y'));
    for (let i = 1; i <= 4; i++) g.add(mk(w - 2 * fr - 60, 1.5, 4, darkSteel, 0, 15.2, d / 2 - fr - 30 - i * 18)); // rowki odpływu
    const tz = -d / 2 + fr / 2, ty = rimH; // bateria na tylnym skrzydle ramki
    g.add(cyl(17, 16, steel, 0, ty + 8, tz, 'y'));
    g.add(cyl(11, 215, steel, 0, ty + 112, tz, 'y'));
    g.add(cyl(10, d * 0.42, steel, 0, ty + 218, tz + d * 0.21, 'z'));
    g.add(cyl(12, 18, darkSteel, 0, ty + 227, tz, 'y'));
  } else if (el.appliance === 'fridge') {
    // lodówka wolnostojąca: korpus + linia mroźnik/chłodziarka + uchwyty
    g.add(mk(w, h, d, white, 0, h / 2, 0));
    g.add(mk(w - 2, 4, 6, darkSteel, 0, h * 0.38, d / 2)); // podział
    for (const sy of [h * 0.62, h * 0.2]) {
      g.add(cyl(8, h * 0.18, darkSteel, -w / 2 + 50, sy, d / 2 + 10, 'y'));
    }
  } else if (el.appliance === 'hood') {
    // okap (wyciąg) nad kuchnią: komin do sufitu + korpus + panel filtrów
    const canopyH = Math.min(140, h * 0.2);
    const chimH = Math.max(0, h - canopyH);
    // komin (wąski kanał od korpusu do sufitu)
    if (chimH > 0) g.add(mk(w * 0.55, chimH, d * 0.55, steel, 0, canopyH + chimH / 2, 0));
    // korpus okapu (zwęża się ku górze)
    g.add(mk(w, canopyH, d, steel, 0, canopyH / 2, 0));
    g.add(mk(w * 0.72, canopyH * 0.4, d * 0.72, darkSteel, 0, canopyH + canopyH * 0.2, 0));
    // panel sterowania + filtry na dole korpusu
    g.add(mk(w * 0.85, 14, d * 0.85, darkSteel, 0, 10, 0));
    g.add(mk(w * 0.3, 6, 6, glass, w * 0.25, 24, 0)); // przycisk
  } else if (el.appliance === 'socket' || el.appliance === 'socket2' || el.appliance === 'switch' || el.appliance === 'switch2') {
    // Elektryka: gniazda i przełączniki (płytka na ścianę, lokalnie: dół w y=0, przód +z)
    const plate = new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.55, metalness: 0.05 });
    const rocker = new THREE.MeshStandardMaterial({ color: 0xfbfbf9, roughness: 0.4, metalness: 0.05 });
    const hole = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.6 });
    const pz = d / 2;
    g.add(mk(w, h, d, plate, 0, h / 2, 0));
    const n = (el.appliance === 'socket2' || el.appliance === 'switch2') ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const cx = n === 1 ? 0 : (i === 0 ? -w / 4 : w / 4);
      if (el.appliance === 'socket' || el.appliance === 'socket2') {
        g.add(mk(46, 46, 2, rocker, cx, h * 0.5, pz + 1)); // ramka gniazda
        g.add(cyl(6, 3, hole, cx - 11, h * 0.46, pz + 2, 'z'));
        g.add(cyl(6, 3, hole, cx + 11, h * 0.46, pz + 2, 'z'));
        g.add(cyl(4, 3, hole, cx, h * 0.68, pz + 2, 'z')); // bolec ochronny
      } else {
        const rw = Math.min(40, w / n * 0.55), rh = h * 0.6;
        g.add(mk(rw, rh, 6, rocker, cx, h * 0.5, pz + 3)); // klawisz
        g.add(mk(rw * 0.9, 2, 2, hole, cx, h * 0.5, pz + 6.2));
      }
    }
  } else if (el.appliance === 'sofa3' || el.appliance === 'sofa2' || el.appliance === 'armchair') {
    // Tapicerowane: sofa 3-/2-osobowa albo fotel (proceduralnie: siedziska, oparcia, podłokietniki, nogi)
    const nSeats = el.appliance === 'sofa3' ? 3 : (el.appliance === 'sofa2' ? 2 : 1);
    const col = el.appliance === 'sofa2' ? 0xcfc2ad : (el.appliance === 'armchair' ? 0x4a4e55 : 0x8e939b);
    const fabric = new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, metalness: 0.0 });
    const fabricDark = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).multiplyScalar(0.88), roughness: 0.95, metalness: 0.0 });
    const woodLeg = new THREE.MeshStandardMaterial({ color: 0x3a2d22, roughness: 0.55, metalness: 0.05 });
    const legH = 120, baseH = 190, armW = Math.min(190, w * 0.12), backD = Math.min(230, d * 0.24);
    const seatTop = legH + baseH + 175;
    const totalH = 850;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      g.add(cyl(14, legH, woodLeg, sx * (w / 2 - 90), legH / 2, sz * (d / 2 - 90), 'y'));
    }
    g.add(mk(w, baseH, d, fabricDark, 0, legH + baseH / 2, 0)); // podstawa
    g.add(mk(w, totalH - legH - baseH, backD, fabric, 0, legH + baseH + (totalH - legH - baseH) / 2, -d / 2 + backD / 2)); // oparcie (panel)
    for (const sx of [-1, 1]) g.add(mk(armW, 540, d, fabric, sx * (w / 2 - armW / 2), legH + 270, 0)); // podłokietniki
    const innerW = w - 2 * armW;
    const gap = 10;
    const cw = (innerW - gap * (nSeats - 1) - 20) / nSeats;
    const cd = d - backD - 10;
    for (let i = 0; i < nSeats; i++) {
      const cx = -innerW / 2 + 10 + cw / 2 + i * (cw + gap);
      g.add(mk(cw, 175, cd, fabric, cx, legH + baseH + 87, backD / 2 + 10)); // siedzisko
      g.add(mk(cw, 340, 150, fabric, cx, seatTop + 170, -d / 2 + backD + 70)); // poduszka oparcia
    }
    // poduszki dekoracyjne na bokach (dla sofy)
    if (nSeats > 1) {
      g.add(mk(260, 260, 90, new THREE.MeshStandardMaterial({ color: 0xd9cfc0, roughness: 0.95 }), -innerW / 2 + armW * 0.4, seatTop + 140, -d / 2 + backD + 160));
      g.add(mk(260, 260, 90, new THREE.MeshStandardMaterial({ color: 0x5d6470, roughness: 0.95 }), innerW / 2 - armW * 0.4, seatTop + 140, -d / 2 + backD + 160));
    }
  } else if (el.appliance === 'toilet' || el.appliance === 'washer' || el.appliance === 'mirror') {
    const cer = white;
    if (el.appliance === 'toilet') {
      // WC kompakt: podstawa, misa, deska, zbiornik z przyciskiem spłuczki
      g.add(mk(300, 360, 420, cer, 0, 180, 40));
      g.add(mk(380, 180, 520, cer, 0, 390, 40));
      g.add(mk(392, 26, 520, cer, 0, 494, 40));
      g.add(mk(360, 420, 170, cer, 0, 560, -d / 2 + 85));
      g.add(mk(120, 14, 60, steel, 0, 777, -d / 2 + 85));
    } else if (el.appliance === 'washer') {
      // Pralka ładowana od przodu: korpus, panel sterowania, drzwi z szybą, uchwyt
      g.add(mk(w, h, d, cer, 0, h / 2, 0));
      g.add(mk(w - 20, 110, 8, darkSteel, 0, h - 70, d / 2 + 4));
      g.add(cyl(26, 8, darkSteel, w / 2 - 80, h - 70, d / 2 + 9, 'z'));
      g.add(mk(80, 24, 6, glass, -w / 2 + 90, h - 70, d / 2 + 8));
      g.add(cyl(225, 16, steel, 0, h * 0.43, d / 2 + 8, 'z'));
      g.add(cyl(190, 18, glass, 0, h * 0.43, d / 2 + 12, 'z'));
      g.add(mk(20, 120, 22, steel, 150, h * 0.43, d / 2 + 26));
    } else {
      // Lustro w ramie (na ścianę)
      const mirrorMat = new THREE.MeshPhysicalMaterial({ color: 0xdfe6ec, metalness: 1.0, roughness: 0.05, envMapIntensity: 1.8 });
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5, metalness: 0.3 });
      g.add(mk(w, h, 10, frameMat, 0, h / 2, 0));
      g.add(mk(w - 36, h - 36, 4, mirrorMat, 0, h / 2, 7));
    }
  } else if (el.appliance === 'oven') {
    // Piekarnik do zabudowy (60 cm): korpus w szafce, front szklano-stalowy, uchwyt poziomy, panel sterowania
    const ovW = w, ovH = h, ovD = d;
    const front = new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.55, roughness: 0.3 });
    const glassDoor = new THREE.MeshStandardMaterial({ color: 0x0f1114, metalness: 0.4, roughness: 0.12 });
    g.add(mk(ovW - 6, ovH - 4, ovD * 0.92, darkSteel, 0, ovH / 2, -ovD * 0.48)); // korpus wpuszczony w szafkę
    g.add(mk(ovW, ovH, 16, front, 0, ovH / 2, -8)); // panel frontowy (z -16..0)
    g.add(mk(ovW - 70, ovH * 0.56, 6, glassDoor, 0, ovH * 0.44, 0)); // szyba drzwi
    g.add(mk(ovW - 46, 18, 26, steel, 0, ovH * 0.86, 14)); // uchwyt poziomy
    g.add(mk(ovW - 70, 56, 5, front, 0, ovH * 0.08 + 42, 2)); // panel sterowania
    g.add(mk(72, 22, 4, glassDoor, ovW / 2 - 120, ovH * 0.08 + 42, 5)); // wyświetlacz
    for (const kx of [ovW / 2 - 60, ovW / 2 - 28]) g.add(cyl(11, 10, darkSteel, kx, ovH * 0.08 + 42, 7, 'z'));
  } else if (el.appliance === 'hanger') {
    // wieszak na drążek: haczyk w y=0, ramiona i poprzeczka w dół (do y≈-112)
    const wire = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.6, metalness: 0.15 });
    const ww = Math.min(el.width || 420, 460);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(15, 3, 8, 16, Math.PI), wire);
    hook.position.set(0, -4, 0); hook.rotation.z = Math.PI; g.add(hook);
    const armLen = Math.hypot(ww / 2, 105);
    const ang = Math.atan2(105, ww / 2);
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 8, 8), wire);
      arm.position.set(sx * ww / 4, -58, 0);
      arm.rotation.z = -sx * ang;
      arm.castShadow = true; g.add(arm);
    }
    const hbar = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, ww * 0.92, 10), wire);
    hbar.rotation.z = Math.PI / 2; hbar.position.set(0, -112, 0); g.add(hbar);
  } else if (el.appliance === 'printer') {
    // Drukarka biurowa (laserowa): korpus, panel sterowania, szczelina wyjścia z tacką, podajnik z tyłu
    const body = new THREE.MeshStandardMaterial({ color: 0xe6e7e9, roughness: 0.5, metalness: 0.05 });
    const pDark = new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.55 });
    const pPaper = new THREE.MeshStandardMaterial({ color: 0xf6f5f1, roughness: 0.85 });
    const bh = h * 0.78;
    g.add(mk(w, bh, d, body, 0, bh / 2, 0)); // korpus
    g.add(mk(w * 0.9, 14, d * 0.9, pDark, 0, bh + 7, 0)); // górna pokrywa
    g.add(mk(w * 0.76, 10, 22, pDark, 0, h * 0.56, d / 2 + 6)); // szczelina wyjścia
    g.add(mk(w * 0.74, 18, d * 0.36, pDark, 0, h * 0.24, d / 2 + d * 0.08)); // tacka wyjściowa
    g.add(mk(w * 0.62, 8, d * 0.3, pPaper, 0, h * 0.24 + 14, d / 2 + d * 0.08)); // kartka na wyjściu
    g.add(mk(w * 0.86, h * 0.2, d * 0.46, pDark, 0, bh + h * 0.08, -d * 0.18)); // podajnik papieru
    g.add(mk(w * 0.72, 8, d * 0.34, pPaper, 0, bh + h * 0.18, -d * 0.18)); // papier w podajniku
    g.add(mk(w * 0.3, 12, d * 0.3, pDark, w * 0.32, bh + 14, d * 0.28)); // panel sterowania
    g.add(mk(56, 4, 24, glass, w * 0.28, bh + 21, d * 0.26)); // wyświetlacz
    g.add(cyl(6, 6, pDark, w * 0.38, bh + 22, d * 0.36, 'y')); // przycisk
  } else if (el.appliance === 'shower') {
    // Kabina prysznicowa (narożna): brodzik, szklana ścianka boczna i frontowa z wejściem, słup, deszczownia, bateria
    const trayMat = new THREE.MeshStandardMaterial({ color: 0xeef0f2, roughness: 0.35, metalness: 0.05 });
    const glassPanel = new THREE.MeshPhysicalMaterial({ color: 0xcfe6ee, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.26, depthWrite: false, clearcoat: 1 });
    const trayH = 62, rim = 46;
    g.add(mk(w, trayH, d, trayMat, 0, trayH / 2, 0));
    g.add(mk(w - 2 * rim, 10, d - 2 * rim, new THREE.MeshStandardMaterial({ color: 0xd6dade, roughness: 0.4 }), 0, trayH + 4, 0));
    g.add(cyl(40, 4, steel, -w * 0.2, trayH + 10, -d * 0.2, 'y'));
    const gh = Math.max(400, h - trayH);
    const gz = d / 2 - 8, gx = -w / 2 + 8;
    // ścianka boczna (lewa) — pełna szyba
    g.add(mk(10, gh - 60, d - 24, glassPanel, gx, trayH + 20 + (gh - 60) / 2, 0));
    g.add(mk(30, 34, d - 20, darkSteel, gx, trayH + 14, 0));
    g.add(mk(30, 30, d - 20, darkSteel, gx, trayH + gh - 14, 0));
    // ścianka frontowa — szyba na prawej połowie (przy ścianie), wejście z lewej
    const fw = w * 0.52;
    g.add(mk(fw, gh - 60, 10, glassPanel, w / 2 - fw / 2, trayH + 20 + (gh - 60) / 2, gz));
    g.add(mk(fw, 34, 30, darkSteel, w / 2 - fw / 2, trayH + 14, gz));
    g.add(mk(fw, 30, 30, darkSteel, w / 2 - fw / 2, trayH + gh - 14, gz));
    g.add(mk(30, gh, 30, darkSteel, w / 2 - 15, trayH + gh / 2, gz));
    // słup prysznicowy, deszczownia, bateria
    const colZ = -d / 2 + 70;
    g.add(cyl(14, gh * 0.72, steel, 0, trayH + gh * 0.36 + 60, colZ, 'y'));
    g.add(cyl(10, 120, steel, 0, trayH + gh * 0.92, colZ + 60, 'z'));
    g.add(mk(280, 16, 210, steel, 0, trayH + gh * 0.92, colZ + 130));
    g.add(mk(250, 8, 180, darkSteel, 0, trayH + gh * 0.92 - 10, colZ + 130));
    g.add(cyl(28, 60, steel, 0, trayH + gh * 0.45, colZ + 14, 'y'));
    g.add(cyl(13, 110, steel, 46, trayH + gh * 0.45 + 30, colZ + 60, 'z'));
  } else if (el.appliance === 'drill') {
    // Wiertarko-wkrętarka akumulatorowa (na blacie warsztatowym)
    const body = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.5, metalness: 0.1 });
    const grip = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.8 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.3 });
    const sc = Math.min(1, (w || 260) / 260);
    const mkS = (bw, bh, bd, mat, x, y, z) => g.add(mk(bw * sc, bh * sc, bd * sc, mat, x * sc, y * sc, z * sc));
    mkS(200, 22, 60, grip, 0, 6, 0);
    mkS(180, 30, 50, body, 0, 32, 0);
    mkS(44, 190, 46, grip, 10, 120, -6);
    mkS(120, 30, 46, body, -20, 200, 0);
    g.add(cyl(15 * sc, 40 * sc, metal, -95 * sc, 200 * sc, 0, 'x'));
    g.add(cyl(4 * sc, 90 * sc, metal, -160 * sc, 200 * sc, 0, 'x'));
    mkS(26, 26, 40, grip, 40, 218, 0);
  } else if (el.appliance === 'toolbox') {
    // Skrzynka narzędziowa (metalowa, z uchwytem i klamrami)
    const red = new THREE.MeshStandardMaterial({ color: 0xb33a2e, roughness: 0.45, metalness: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.6 });
    const met = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.85, roughness: 0.3 });
    const bw = w - 60, bh = h - 70, bd = d - 60;
    g.add(mk(bw, bh * 0.62, bd, red, 0, bh * 0.31, 0));
    g.add(mk(bw, bh * 0.36, bd, red, 0, bh * 0.82, 0));
    g.add(mk(bw - 30, 16, 12, dark, 0, bh * 0.62, bd / 2 + 7));
    g.add(mk(130, 16, 28, dark, 0, h - 22, 0));
    for (const sx of [-1, 1]) g.add(mk(26, 22, 12, met, sx * (bw / 2 - 40), bh * 0.62, bd / 2 + 7));
  } else if (el.appliance === 'doormat') {
    // Dywanik / wycieraczka (płaska)
    const c1 = new THREE.MeshStandardMaterial({ color: 0x4b4f56, roughness: 0.95 });
    const c2 = new THREE.MeshStandardMaterial({ color: 0x33373d, roughness: 0.95 });
    g.add(mk(w - 16, h * 0.7, d - 16, c2, 0, h * 0.35, 0));
    g.add(mk(w - 90, h * 0.8, d - 90, c1, 0, h * 0.4, 0));
  } else if (el.appliance === 'monitor') {
    // Monitor biurowy (duży): ekran, ramka, noga, podstawa
    const bezel = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.45, metalness: 0.25 });
    const screen = new THREE.MeshStandardMaterial({ color: 0x2b3d52, emissive: 0x1c2636, roughness: 0.15, metalness: 0.2 });
    const standH = h * 0.26;
    const sh = h - standH;
    g.add(mk(w, sh, 26, bezel, 0, standH + sh / 2, 0));
    g.add(mk(w - 36, sh - 36, 4, screen, 0, standH + sh / 2, 15));
    g.add(mk(70, standH - 10, 34, bezel, 0, (standH - 10) / 2, -4));
    g.add(mk(w * 0.45, 16, d * 0.6, bezel, 0, 8, 0));
    g.add(mk(10, 10, 4, new THREE.MeshStandardMaterial({ color: 0x66d17a, emissive: 0x2f8f45 }), w / 2 - 30, standH + 22, 16));
  } else if (el.appliance === 'toolcart') {
    // Kontener warsztatowy na kołach: korpus, 4 szuflady z uchwytami, kółka skrętne
    const red = new THREE.MeshStandardMaterial({ color: 0xb33a2e, roughness: 0.45, metalness: 0.25 });
    const redDark = new THREE.MeshStandardMaterial({ color: 0x8f2c22, roughness: 0.45, metalness: 0.25 });
    const castor = new THREE.MeshStandardMaterial({ color: 0x1f2124, roughness: 0.7 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.85, roughness: 0.3 });
    const wr = 46, legH = 2 * wr + 14;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      g.add(cyl(wr, 30, castor, sx * (w / 2 - 70), wr, sz * (d / 2 - 70), 'x'));
      g.add(mk(26, 40, 26, metal, sx * (w / 2 - 70), wr + 26, sz * (d / 2 - 70)));
    }
    const bw = w - 16, bd = d - 16, bh = h - legH - 6;
    g.add(mk(bw, bh, bd, red, 0, legH + bh / 2, 0));
    g.add(mk(bw + 8, 16, bd + 8, redDark, 0, h - 8, 0)); // górny rant
    const n = 4, gap = 8, fh = (bh - (n + 1) * gap) / n;
    for (let i = 0; i < n; i++) {
      const fy = legH + gap + fh / 2 + i * (fh + gap);
      g.add(mk(bw - 24, fh, 12, redDark, 0, fy, bd / 2 + 6));
      g.add(mk(Math.min(300, bw - 120), 14, 20, metal, 0, fy + fh / 2 - 22, bd / 2 + 18)); // uchwyt szuflady
    }
    g.add(cyl(14, 360, metal, 0, h - 46, -bd / 2 - 30, 'x')); // rączka do pchania (z tyłu)
  } else if (el.appliance === 'toolboard') {
    // Tablica narzędziowa (perforowana) z zawieszonymi narzędziami — na ścianę (przód +Z)
    const board = new THREE.MeshStandardMaterial({ color: 0xd9d5cc, roughness: 0.8 });
    const boardEdge = new THREE.MeshStandardMaterial({ color: 0x5b5f66, roughness: 0.6, metalness: 0.3 });
    const steelT = new THREE.MeshStandardMaterial({ color: 0x9fa5ab, metalness: 0.85, roughness: 0.35 });
    const handleT = new THREE.MeshStandardMaterial({ color: 0x9c3b2f, roughness: 0.7 });
    const darkT = new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.6 });
    const bw = w, bh = h, bt = Math.max(14, d - 8);
    g.add(mk(bw, bh, bt, board, 0, bh / 2, 0));
    g.add(mk(bw + 16, 14, bt + 6, boardEdge, 0, bh - 7, 0));
    g.add(mk(14, bh, bt + 6, boardEdge, -bw / 2 - 1, bh / 2, 0));
    g.add(mk(14, bh, bt + 6, boardEdge, bw / 2 + 1, bh / 2, 0));
    const zt = bt / 2 + 5;
    const tool = (bw2, bh2, bd2, mat, x, y, rz) => { const m = mk(bw2, bh2, bd2, mat, x, y, zt); if (rz) m.rotation.z = rz; g.add(m); return m; };
    // młotek
    tool(18, 240, 12, handleT, -bw * 0.36, bh * 0.42);
    tool(110, 40, 18, steelT, -bw * 0.36, bh * 0.84);
    // drugi młotek mniejszy
    tool(16, 200, 12, darkT, -bw * 0.24, bh * 0.40);
    tool(92, 34, 16, steelT, -bw * 0.24, bh * 0.78);
    // klucz płaski
    tool(22, 260, 10, steelT, -bw * 0.10, bh * 0.48);
    tool(56, 34, 12, steelT, -bw * 0.10, bh * 0.85);
    tool(56, 34, 12, steelT, -bw * 0.10, bh * 0.11);
    // wkrętaki (3)
    for (let i = 0; i < 3; i++) {
      const x = bw * (0.04 + i * 0.09);
      tool(30, 110, 16, [handleT, darkT, boardEdge][i], x, bh * 0.66, 0);
      tool(8, 150, 8, steelT, x, bh * 0.40, 0);
    }
    // piła
    tool(26, 130, 14, handleT, bw * 0.35, bh * 0.72);
    const saw = mk(120, 260, 8, steelT, bw * 0.35 - 8, bh * 0.42, zt);
    saw.rotation.z = 0.16; g.add(saw);
    // poziomica
    tool(60, 300, 16, handleT, bw * 0.44, bh * 0.48);
    tool(26, 120, 18, darkT, bw * 0.44, bh * 0.56);
    tool(26, 120, 18, darkT, bw * 0.44, bh * 0.40);
  } else if (el.appliance === 'mirrorcab') {
    // Szafka łazienkowa z lustrem: korpus + 2 lustrzane fronty + uchwyty (na ścianę, przód +Z)
    const body = new THREE.MeshStandardMaterial({ color: 0xf2f3f2, roughness: 0.4, metalness: 0.05 });
    const mirrorM = new THREE.MeshPhysicalMaterial({ color: 0xdfe6ec, metalness: 1.0, roughness: 0.05, envMapIntensity: 1.8 });
    const w2 = w, h2 = h, d2 = d;
    g.add(mk(w2, h2, Math.max(20, d2 - 24), body, 0, h2 / 2, -12));
    const fw = (w2 - 10) / 2, fh = h2 - 24;
    for (const sx of [-1, 1]) {
      g.add(mk(fw, fh, 10, body, sx * (fw / 2 + 2), h2 / 2, d2 / 2 - 12));
      g.add(mk(fw - 24, fh - 24, 4, mirrorM, sx * (fw / 2 + 2), h2 / 2, d2 / 2 - 6));
    }
    for (const sx of [-1, 1]) g.add(mk(14, 110, 18, darkSteel, sx * 26, h2 * 0.32, d2 / 2 + 4));
  } else if (el.appliance === 'roller') {
    // Roleta wewnętrzna: kaseta u góry + tkanina + dolna listwa (przód +Z), dół tkaniny na y=40
    const cas = new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.5, metalness: 0.05 });
    const fab = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.95 });
    const rail = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.7, roughness: 0.4 });
    g.add(mk(w, 80, d, cas, 0, h - 40, 0));
    const fh = Math.max(40, h - 120);
    g.add(mk(w - 16, fh, 4, fab, 0, 40 + fh / 2, 6));
    g.add(mk(w - 10, 24, 16, rail, 0, 40, 6));
  } else if (el.appliance === 'blinds') {
    // Żaluzje poziome: listwa górna + lamele + sznurki
    const head = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.5 });
    const slat = new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.6, metalness: 0.05 });
    const cord = new THREE.MeshStandardMaterial({ color: 0xcfcfc8, roughness: 0.9 });
    g.add(mk(w, 46, d, head, 0, h - 23, 0));
    const step = 36, n = Math.max(3, Math.floor((h - 70) / step));
    for (let i = 0; i < n; i++) {
      const m = mk(w - 14, 4, d - 14, slat, 0, h - 66 - i * step, 0);
      m.rotation.x = 0.5;
      g.add(m);
    }
    const cordH = h - 46;
    for (const sx of [-1, 1]) g.add(mk(4, cordH, 4, cord, sx * (w / 2 - 70), 46 + cordH / 2 - 20, 2));
  } else if (el.appliance === 'plates') {
    // Stos talerzy na blacie
    const porc = new THREE.MeshStandardMaterial({ color: 0xf6f6f3, roughness: 0.25, metalness: 0.02 });
    const porc2 = new THREE.MeshStandardMaterial({ color: 0xe9eef0, roughness: 0.25 });
    const r = Math.max(40, Math.min(w, d) / 2 - 6);
    g.add(cyl(r, 9, porc, 0, 5, 0, 'y'));
    const layers = Math.max(2, Math.floor((h - 30) / 11));
    for (let i = 0; i < layers; i++) g.add(cyl(r - 16, 7, i % 2 ? porc2 : porc, 0, 14 + i * 10, 0, 'y'));
    g.add(cyl(r * 0.62, 22, porc, 0, 14 + layers * 10 + 4, 0, 'y'));
  } else if (el.appliance === 'knifeblock') {
    // Stojak na noże: drewniany klocek + trzonki noży
    const woodB = new THREE.MeshStandardMaterial({ color: 0xa97b4f, roughness: 0.6 });
    const steelH = new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.5, metalness: 0.4 });
    const blk = mk(w, h * 0.78, d, woodB, 0, h * 0.40, 0);
    blk.rotation.x = -0.32;
    g.add(blk);
    for (let i = 0; i < 5; i++) {
      const hx = -w * 0.32 + (i * w * 0.64) / 4;
      const k = mk(16, Math.max(60, h * 0.34), 20, steelH, hx, h * 0.86, -d * 0.16);
      k.rotation.x = -0.32;
      g.add(k);
    }
  } else if (el.appliance === 'keyboard') {
    // Klawiatura: niski korpus + rzędy klawiszy + spacja
    const base = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.55 });
    const key = new THREE.MeshStandardMaterial({ color: 0xe7e7e4, roughness: 0.5 });
    g.add(mk(w, h * 0.55, d, base, 0, h * 0.30, 0));
    const rows = 4, cols = 11, kw = (w - 40) / cols - 6, kd = (d - 44) / rows - 8;
    for (let rr = 0; rr < rows; rr++) {
      for (let cc = 0; cc < cols; cc++) {
        g.add(mk(kw, 5, kd, key, -w / 2 + 26 + cc * (kw + 6), h * 0.60, -d / 2 + 24 + rr * (kd + 8)));
      }
    }
    g.add(mk(w * 0.48, 6, kd, key, 0, h * 0.60, d / 2 - 30));
  } else if (el.appliance === 'mouse') {
    // Myszka
    const body = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.5 });
    const top = new THREE.MeshStandardMaterial({ color: 0x3a3e45, roughness: 0.45 });
    g.add(mk(w, h * 0.55, d, body, 0, h * 0.28, 0));
    g.add(mk(w * 0.82, h * 0.5, d * 0.86, top, 0, h * 0.66, 0));
    g.add(cyl(9, 26, darkSteel, 0, h * 0.86, d * 0.16, 'y'));
  } else if (el.appliance === 'hoodbuilt') {
    // Okap podszafkowy (montowany pod szafką wiszącą): płaski korpus, panel filtrujący, pasek sterowania
    const bodyM = new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.85, roughness: 0.35 });
    const dkM = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.6, metalness: 0.2 });
    const grM = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.8, roughness: 0.4 });
    g.add(mk(w, h * 0.75, d, bodyM, 0, h * 0.625, 0));
    g.add(mk(w - 20, 10, d * 0.82, dkM, 0, h * 0.2, 0)); // panel filtrujący od spodu
    for (let i = 0; i < 4; i++) g.add(mk(w - 60, 4, 6, grM, 0, h * 0.2 - 6, -d * 0.28 + i * (d * 0.19)));
    g.add(mk(w * 0.3, 12, 8, dkM, w * 0.28, h * 0.62, d / 2 + 3)); // pasek sterowania z przodu
  } else if (el.appliance === 'wcbrush') {
    // Szczotka do WC w pojemniku: ceramiczny/steel pojemnik, trzonek, główka
    const bodyM = new THREE.MeshStandardMaterial({ color: 0xeef0f2, roughness: 0.35, metalness: 0.05 });
    const brM = new THREE.MeshStandardMaterial({ color: 0x4b5560, roughness: 0.6, metalness: 0.1 });
    const dkM = new THREE.MeshStandardMaterial({ color: 0x2e343b, roughness: 0.8 });
    const r = Math.min(w, d) * 0.42, ph = h * 0.44;
    g.add(cyl(r, ph, bodyM, 0, ph / 2, 0, 'y'));
    g.add(cyl(r * 0.92, 6, dkM, 0, ph - 2, 0, 'y'));
    g.add(cyl(r * 0.24, h * 0.58, brM, 0, ph + h * 0.29 + 8, 0, 'y'));
    g.add(cyl(r * 0.42, 22, dkM, 0, h - 11, 0, 'y'));
  } else if (el.appliance === 'monstera') {
    // Monstera — duży kwiat doniczkowy: doniczka, łodygi i duże liście (spłaszczone tarcze liściowe)
    const potMat = new THREE.MeshStandardMaterial({ color: 0xb86a4c, roughness: 0.8 });
    const soil = new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.95 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3f6b32, roughness: 0.8 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f7d3c, roughness: 0.65, side: THREE.DoubleSide });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x3f9147, roughness: 0.65, side: THREE.DoubleSide });
    const pr = Math.min(w, d) * 0.24, ph = h * 0.30;
    g.add(cyl(pr, ph, potMat, 0, ph / 2, 0, 'y'));
    g.add(cyl(pr * 1.06, 26, potMat, 0, ph - 13, 0, 'y'));
    g.add(cyl(pr * 0.9, 6, soil, 0, ph - 2, 0, 'y'));
    const leaf = (lx, ly, lz, tilt, rotY, s, mat) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 20), mat);
      m.scale.set(s * 0.62, s, 1);
      m.rotation.order = 'YXZ';
      m.rotation.y = rotY;
      m.rotation.x = -Math.PI / 2 + tilt;
      m.position.set(lx, ly, lz);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    };
    const stemTo = (lx, ly, lz) => {
      const from = new THREE.Vector3(0, ph - 10, 0), to = new THREE.Vector3(lx, ly, lz);
      const dir = to.clone().sub(from);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(7, 10, Math.max(20, dir.length()), 8), stemMat);
      m.position.copy(from).addScaledVector(dir, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      m.castShadow = true;
      g.add(m);
    };
    const sp = Math.min(w, d), H = h - ph;
    const spots = [[0, 0, 0.72, 0.95], [-0.45, 0.1, 0.5, 0.8], [0.45, -0.1, 0.52, 0.82], [-0.15, -0.5, 0.42, 0.62], [0.3, 0.45, 0.45, 0.66], [-0.5, 0.4, 0.3, 0.55], [0.55, -0.45, 0.32, 0.58]];
    spots.forEach(([fx, fz, dd, fs], i) => {
      const s = sp * 0.38 * fs;
      const lx = fx * sp * 0.42, lz = fz * sp * 0.42, ly = ph + H * dd;
      stemTo(lx, ly, lz);
      leaf(lx, ly + 14, lz, (i % 2 ? -0.38 : 0.32), Math.atan2(lx, lz) * 0.6 + i * 0.9, s, i % 2 ? leafMat : leafMat2);
    });
  } else if (el.appliance === 'cargo-basket') {
    // Kosz druciany systemu cargo (wysuwany z frontem): pręty narożne, obwody góra/dół, dno z poprzeczek
    const bar = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.85, roughness: 0.35 });
    const tb = 8, hw2 = w / 2, hh2 = h / 2, hd2 = d / 2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mk(tb, h, tb, bar, sx * hw2, 0, sz * hd2));
    for (const yy of [-hh2 + tb / 2, hh2 - tb / 2]) {
      g.add(mk(w, tb, tb, bar, 0, yy, -hd2)); g.add(mk(w, tb, tb, bar, 0, yy, hd2));
      g.add(mk(tb, tb, d, bar, -hw2, yy, 0)); g.add(mk(tb, tb, d, bar, hw2, yy, 0));
    }
    for (let i = 1; i <= 5; i++) g.add(mk(w, 6, 6, bar, 0, -hh2 + 12, -hd2 + (d * i) / 6));
    for (let i = 1; i <= 4; i++) { const x = -hw2 + (w * i) / 5; g.add(mk(5, h, 5, bar, x, 0, hd2)); g.add(mk(5, h, 5, bar, x, 0, -hd2)); }
  }
}

