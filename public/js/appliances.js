// appliances.js — geometria dekoracji proceduralnych (AGD, elektryka, meble tapicerowane, warsztat, łazienka itd.).
// Wydzielone z scene.js: funkcja applianceGroup(el, g) dodaje siatki do grupy THREE.Group.
import * as THREE from 'three';

// Osłony okien (rolety/żaluzje): stan otwarcia 0..1 (0 = zamknięte/opuszczone, 1 = podniesione).
export function clampCover(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
}

export function applyCoverParts(parts, open) {
  if (!parts) return;
  const a = clampCover(open);
  if (parts.kind === 'roller') {
    const visible = parts.fh * (1 - a);
    parts.fabric.visible = visible > 1;
    parts.fabric.scale.y = Math.max(0.001, visible / parts.fh);
    parts.fabric.position.y = parts.top - visible / 2;
    parts.rail.position.y = parts.top - visible;
  } else if (parts.kind === 'blinds') {
    const spacing = Math.max(7, parts.step * (1 - a));
    const tilt = parts.tilt * (1 - a);
    for (let i = 0; i < parts.slats.length; i++) {
      const sl = parts.slats[i];
      sl.position.y = parts.topSlatY - i * spacing;
      sl.rotation.x = tilt;
    }
    const bottomY = parts.topSlatY - (parts.slats.length - 1) * spacing;
    const len = Math.max(8, parts.headBottom - bottomY);
    for (const c of parts.cords) {
      c.scale.y = len;
      c.position.y = bottomY + len / 2;
    }
  }
}

// Sprzęt AGD (dekoracje proceduralne): płyta indukcyjna, zlew, lodówka.
export function applianceGroup(el, g) {
  let coverParts = null;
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
  } else if (el.appliance === 'toilet' || el.appliance === 'washer' || el.appliance === 'dryer' || el.appliance === 'mirror') {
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
    } else if (el.appliance === 'dryer') {
      // Suszarka bębnowa (ładowana od przodu): korpus, cokół z kratką, panel sterowania z pokrętłem i wyświetlaczem, drzwi z szybą, uchwyt
      g.add(mk(w, h, d, cer, 0, h / 2, 0));
      g.add(mk(w - 30, 70, 6, darkSteel, 0, 38, d / 2 + 1)); // cofnięty cokół
      for (let i = 0; i < 3; i++) g.add(mk(w * 0.42, 6, 4, glass, 0, 24 + i * 12, d / 2 + 4)); // kratka wlotu powietrza
      g.add(mk(w - 20, 110, 8, darkSteel, 0, h - 70, d / 2 + 4)); // panel sterowania
      g.add(cyl(30, 14, steel, -w / 2 + 110, h - 70, d / 2 + 12, 'z')); // pokrętło programów
      g.add(cyl(8, 18, glass, -w / 2 + 110, h - 70, d / 2 + 16, 'z')); // znacznik pokrętła
      g.add(mk(110, 34, 5, glass, w / 2 - 130, h - 56, d / 2 + 9)); // wyświetlacz
      g.add(mk(34, 14, 5, darkSteel, w / 2 - 45, h - 66, d / 2 + 9)); // przycisk
      g.add(mk(34, 14, 5, darkSteel, w / 2 - 45, h - 90, d / 2 + 9)); // przycisk
      g.add(cyl(225, 16, steel, 0, h * 0.43, d / 2 + 8, 'z')); // obręcz drzwi
      g.add(cyl(190, 18, glass, 0, h * 0.43, d / 2 + 12, 'z')); // szyba
      g.add(mk(20, 120, 22, steel, 150, h * 0.43, d / 2 + 26)); // uchwyt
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
  } else if (el.appliance === 'hanger-rail') {
    // metalowy drążek na wieszaki (walec wzdłuż osi X) + pierścienie mocujące na końcach
    const railLen = Math.max(100, el.width || 800);
    const rr = Math.max(8, (el.diameter || 22) / 2);
    g.add(cyl(rr, railLen, steel, 0, 0, 0, 'x'));
    for (const sx of [-1, 1]) g.add(cyl(rr * 1.35, 14, darkSteel, sx * (railLen / 2 - 7), 0, 0, 'x'));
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
  } else if (el.appliance === 'runner') {
    // Bieżnik / obrusik na blacie: różowy prostokąt tkaniny + delikatne frędzle na krótszych krawędziach (płasko, dół w y=0)
    const linen = new THREE.MeshStandardMaterial({ color: 0xe6a0b4, roughness: 0.95, metalness: 0.0 });
    const hem = new THREE.MeshStandardMaterial({ color: 0xcf8499, roughness: 0.95, metalness: 0.0 });
    const fringe = new THREE.MeshStandardMaterial({ color: 0xf7e4ea, roughness: 0.95, metalness: 0.0 });
    const th = Math.max(3, Math.min(5, h * 0.5)); // grubość tkaniny
    const fr = Math.min(60, w * 0.06); // długość frędzli
    const cw = Math.max(40, w - 2 * fr);
    g.add(mk(cw, th, d, linen, 0, th / 2, 0)); // tkanina
    // podwinięty brzeg (lamówka) po obwodzie
    const hemW = Math.min(16, d * 0.06);
    const hemY = th + th * 0.2, hemH = Math.max(1.5, th * 0.4);
    g.add(mk(cw, hemH, hemW, hem, 0, hemY, -d / 2 + hemW / 2));
    g.add(mk(cw, hemH, hemW, hem, 0, hemY, d / 2 - hemW / 2));
    g.add(mk(hemW, hemH, d - 2 * hemW, hem, -cw / 2 + hemW / 2, hemY, 0));
    g.add(mk(hemW, hemH, d - 2 * hemW, hem, cw / 2 - hemW / 2, hemY, 0));
    // frędzle: cienkie nitki na krótszych krawędziach (x = ±cw/2), układane płasko na blacie
    const nF = Math.max(8, Math.round(d / 24));
    const fw = 3.5, tl = fr + 6;
    for (const sx of [-1, 1]) for (let i = 0; i < nF; i++) {
      const z = -d / 2 + (i + 0.5) * (d / nF);
      const len = tl - (i % 3 === 0 ? 7 : 0);
      g.add(mk(len, 2, fw, fringe, sx * (cw / 2 - 6 + len / 2), 1, z));
    }
  } else if (el.appliance === 'monitor') {
    // Monitor biurowy (duży): ekran, ramka, noga, podstawa
    const bezel = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.45, metalness: 0.25 });
    const screen = new THREE.MeshStandardMaterial({ color: 0x2b3d52, emissive: 0x1c2636, roughness: 0.15, metalness: 0.2 });
    const standH = h * 0.26;
    const sh = h - standH;
    g.add(mk(w, sh, 26, bezel, 0, standH + sh / 2, 0));
    const screenMesh = mk(w - 36, sh - 36, 4, screen, 0, standH + sh / 2, 15);
    screenMesh.userData.isScreenMesh = true;
    screenMesh.userData.screenNormal = new THREE.Vector3(0, 0, 1);
    screenMesh.userData.screenOffset = 170;
    screenMesh.userData.screenBaseEmissive = 0x1c2636;
    screenMesh.userData.screenBaseIntensity = screen.emissiveIntensity;
    g.add(screenMesh);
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
    const fabric = mk(w - 16, fh, 4, fab, 0, 40 + fh / 2, 6);
    g.add(fabric);
    const lowerRail = mk(w - 10, 24, 16, rail, 0, 40, 6);
    g.add(lowerRail);
    coverParts = { kind: 'roller', fabric, rail: lowerRail, fh, top: 40 + fh };
  } else if (el.appliance === 'blinds') {
    // Żaluzje poziome: listwa górna + lamele + sznurki
    const head = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.5 });
    const slat = new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.6, metalness: 0.05 });
    const cord = new THREE.MeshStandardMaterial({ color: 0xcfcfc8, roughness: 0.9 });
    g.add(mk(w, 46, d, head, 0, h - 23, 0));
    const step = 36, n = Math.max(3, Math.floor((h - 70) / step));
    const slats = [];
    for (let i = 0; i < n; i++) {
      const m = mk(w - 14, 4, d - 14, slat, 0, h - 66 - i * step, 0);
      m.rotation.x = 0.5;
      g.add(m);
      slats.push(m);
    }
    const cords = [];
    for (const sx of [-1, 1]) {
      const c = mk(4, 1, 4, cord, sx * (w / 2 - 70), 40, 2);
      g.add(c);
      cords.push(c);
    }
    coverParts = { kind: 'blinds', slats, cords, topSlatY: h - 66, step, headBottom: h - 46, tilt: 0.5 };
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
  } else if (el.appliance === 'dishwasher') {
    // Zmywarka do zabudowy: wpuszczony korpus, front meblowy ~600x720, panel sterowania u góry, listwa cokołowa ~100 mm
    const body = new THREE.MeshStandardMaterial({ color: 0x6f757c, metalness: 0.55, roughness: 0.45 });
    const front = new THREE.MeshStandardMaterial({ color: 0xeef0f2, roughness: 0.45, metalness: 0.08 });
    const plinthM = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.6, metalness: 0.15 });
    const plinth = Math.min(100, h * 0.16);
    const fh = h - plinth;
    g.add(mk(w - 14, fh - 10, d - 40, body, 0, plinth + (fh - 10) / 2, -18)); // korpus wpuszczony w szafkę
    g.add(mk(w - 4, fh, 18, front, 0, plinth + fh / 2, d / 2 - 9)); // front 600 x 720
    g.add(mk(w - 24, 64, 6, darkSteel, 0, h - 42, d / 2 + 1)); // panel sterowania na górze
    g.add(mk(86, 26, 4, glass, w / 2 - 110, h - 42, d / 2 + 5)); // wyświetlacz
    for (const kx of [w / 2 - 45, w / 2 - 20]) g.add(cyl(7, 6, steel, kx, h - 42, d / 2 + 5, 'z'));
    g.add(mk(w - 110, 16, 22, steel, 0, h - plinth - 20, d / 2 + 13)); // uchwyt poziomy
    g.add(mk(w - 8, plinth - 4, 16, plinthM, 0, plinth / 2, d / 2 - 44)); // listwa cokołowa (cofnięta)
  } else if (el.appliance === 'microwave') {
    // Mikrofala (front ~490x290): korpus, drzwi z szybą i ramką, panel sterowania z prawej, uchwyt
    const body = new THREE.MeshStandardMaterial({ color: 0x2c3036, metalness: 0.35, roughness: 0.45 });
    const frame = new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.4, roughness: 0.3 });
    g.add(mk(w - 30, h - 10, d - 20, body, 0, h / 2, -12)); // korpus
    g.add(mk(w - 4, h - 2, 12, frame, 0, h / 2, d / 2 - 6)); // front
    const doorW = w * 0.62;
    g.add(mk(doorW, h - 44, 4, glass, -w / 2 + 18 + doorW / 2, h / 2 + 4, d / 2 + 2)); // szyba
    g.add(mk(doorW, 10, 6, darkSteel, -w / 2 + 18 + doorW / 2, h - 20, d / 2 + 4)); // ramka góra
    g.add(mk(doorW, 10, 6, darkSteel, -w / 2 + 18 + doorW / 2, 16, d / 2 + 4)); // ramka dół
    g.add(mk(18, h - 40, 16, steel, -w / 2 + 18 + doorW + 12, h / 2, d / 2 + 10)); // uchwyt pionowy
    const px = w / 2 - 70;
    g.add(mk(96, 58, 5, glass, px, h - 56, d / 2 + 1)); // wyświetlacz panelu
    for (let i = 0; i < 3; i++) g.add(mk(80, 22, 5, steel, px, h / 2 - i * 34, d / 2 + 1)); // przyciski
    g.add(cyl(20, 14, darkSteel, px, 46, d / 2 + 7, 'z')); // pokrętło
  } else if (el.appliance === 'fridgebuilt') {
    // Lodówka do zabudowy (front 540 x ~1750): korpus wpuszczony w niszę, dwa fronty meblowe (dół biały, góra dąb)
    const oak = new THREE.MeshStandardMaterial({ color: 0xc9a06a, roughness: 0.7, metalness: 0.02 });
    const gapM = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.7 });
    const seam = 5;
    const lowerH = Math.round((h - seam) * 0.64), upperH = h - seam - lowerH;
    g.add(mk(w - 30, h - 30, d - 30, white, 0, h / 2, -16)); // korpus w niszy
    g.add(mk(w - 4, lowerH - 2, 18, white, 0, 2 + lowerH / 2, d / 2 - 9)); // front dolny (chłodziarka)
    g.add(mk(w - 4, upperH - 2, 18, oak, 0, lowerH + seam + upperH / 2, d / 2 - 9)); // front górny (zamrażarka)
    g.add(mk(w - 8, seam, 16, gapM, 0, lowerH + seam / 2, d / 2 - 12)); // szczelina między skrzydłami
    g.add(mk(w - 120, 16, 22, steel, 0, lowerH - 60, d / 2 + 12)); // uchwyt dolny
    g.add(mk(w - 120, 16, 22, steel, 0, lowerH + seam + 60, d / 2 + 12)); // uchwyt górny
  } else if (el.appliance === 'waste-bin') {
    // Kosz na śmieci 30 l (wkład wyciągany): korpus, kołnierz, uchwyt
    const bin = new THREE.MeshStandardMaterial({ color: 0x7d8a94, roughness: 0.55, metalness: 0.1 });
    const rim = new THREE.MeshStandardMaterial({ color: 0x9aa6af, roughness: 0.45, metalness: 0.15 });
    const inside = new THREE.MeshStandardMaterial({ color: 0x2d343b, roughness: 0.8 });
    const bh = h * 0.9;
    g.add(mk(w - 14, bh, d - 14, bin, 0, bh / 2, 0));
    g.add(mk(w, 18, d, rim, 0, bh - 9, 0));
    g.add(mk(w - 36, 4, d - 36, inside, 0, bh - 2, 0));
    g.add(mk(w * 0.42, 14, 14, rim, 0, bh - 36, d / 2 - 4));
  } else if (el.appliance === 'chair') {
    // Krzesło jadalniane (proceduralne): siedzisko z obrzeżem, 4 nogi, oparcie ze szczebelkami, poprzeczki.
    const wood = new THREE.MeshStandardMaterial({ color: 0xb98a58, roughness: 0.5, metalness: 0.05 });
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x8a6540, roughness: 0.55, metalness: 0.05 });
    const seatTop = h * 0.52;
    const seatT = Math.max(34, h * 0.045);
    const legS = Math.min(46, Math.max(30, w * 0.1));
    const inset = legS / 2 + 10;
    g.add(mk(w, seatT, d, wood, 0, seatTop - seatT / 2, 0)); // siedzisko
    g.add(mk(w * 0.96, 8, d * 0.96, woodDark, 0, seatTop - 4, 0)); // obrzeże siedziska
    for (const sx of [-1, 1]) {
      const px = sx * (w / 2 - inset);
      g.add(mk(legS, seatTop - 26, legS, woodDark, px, (seatTop - 26) / 2, d / 2 - inset)); // przednie nogi
      g.add(mk(legS, h, legS, wood, px, h / 2, -d / 2 + inset)); // tylne nogi (przechodzą w oparcie)
    }
    const backZ = -d / 2 + inset;
    const railW = w - 2 * inset - legS + 24;
    g.add(mk(railW, 46, 22, wood, 0, h - 28, backZ)); // górny szczebel oparcia
    g.add(mk(railW, 22, 16, wood, 0, h * 0.7, backZ)); // środkowy szczebel
    const slatN = 3;
    for (let i = 0; i < slatN; i++) {
      const sx2 = (i - (slatN - 1) / 2) * (railW / slatN);
      g.add(mk(15, h - seatTop - 52, 13, wood, sx2, seatTop + (h - seatTop - 52) / 2, backZ)); // pionowe szczebelki
    }
    const stY = seatTop * 0.3;
    g.add(mk(w - 2 * inset - legS, 16, 16, woodDark, 0, stY, d / 2 - inset)); // przednia poprzeczka
    for (const sx of [-1, 1]) g.add(mk(16, 16, d - 2 * inset - legS, woodDark, sx * (w / 2 - inset), stY, 0)); // boczne poprzeczki
  } else if (el.appliance === 'towel-rail') {
    // Wieszak na ręczniki: stalowy drążek na dwóch wspornikach ściennych + dwa ręczniki przewieszone przez drążek.
    const chrome = new THREE.MeshStandardMaterial({ color: 0xc3c9cf, metalness: 0.9, roughness: 0.25 });
    const towelA = new THREE.MeshStandardMaterial({ color: 0xa9cdd8, roughness: 0.95 });
    const towelA2 = new THREE.MeshStandardMaterial({ color: 0x86b4c4, roughness: 0.95 });
    const towelB = new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.95 });
    const towelB2 = new THREE.MeshStandardMaterial({ color: 0xd6ccb9, roughness: 0.95 });
    const railY = h - 30;
    const backZ = -d / 2;
    g.add(cyl(11, w, chrome, 0, railY, 0, 'x')); // drążek wzdłuż ściany
    for (const sx of [-1, 1]) {
      const bx = sx * (w / 2 - 45);
      const armLen = Math.max(20, d * 0.56);
      g.add(mk(26, 26, armLen, chrome, bx, railY, backZ + armLen / 2)); // wspornik
      g.add(cyl(22, 10, chrome, bx, railY, backZ + 3, 'z')); // tarcza mocująca do ściany
    }
    const towel = (cx, tw, len, mat, bandMat) => {
      const th = 16;
      const topY = railY + 6;
      const botY = Math.max(30, railY - len);
      const faceZ = 30, rearZ = -26;
      // ręcznik przewieszony przez drążek: przednia płachta, krótsza tylna i zagięcie górne
      g.add(mk(tw, topY - botY, th, mat, cx, (topY + botY) / 2, faceZ));
      const rearLen = Math.min(len * 0.82, topY - botY);
      g.add(mk(tw, rearLen, th, mat, cx, topY - rearLen / 2, rearZ));
      g.add(cyl(15, tw, mat, cx, railY + 8, 0, 'x'));
      // pasek kolorystyczny przy dole przedniej płachty
      g.add(mk(tw + 2, 46, th + 2, bandMat, cx, botY + 40, faceZ));
    };
    towel(-w * 0.24, w * 0.34, h * 0.78, towelA, towelA2);
    towel(w * 0.2, w * 0.30, h * 0.66, towelB, towelB2);
  } else if (el.appliance === 'laundry-basket') {
    // Kosz na pranie (wiklinowy): zwężany kosz, poziome opaski, pionowe pręty, obręcz i wystająca tkanina.
    const wicker = new THREE.MeshStandardMaterial({ color: 0xc9a06a, roughness: 0.8, metalness: 0.02 });
    const wickerDark = new THREE.MeshStandardMaterial({ color: 0xa97f4f, roughness: 0.8, metalness: 0.02 });
    const cloth = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.95 });
    const rTop = Math.min(w, d) / 2;
    const rBot = rTop * 0.8;
    const bodyH = h * 0.8;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, bodyH, 22), wicker);
    body.position.y = bodyH / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
    for (const fy of [bodyH * 0.3, bodyH * 0.6]) { // poziome opaski (splot)
      const rr = rBot + (rTop - rBot) * (fy / bodyH);
      g.add(cyl(rr + 5, 12, wickerDark, 0, fy, 0, 'y'));
    }
    for (let i = 0; i < 10; i++) { // pionowe pręty
      const a = (i / 10) * Math.PI * 2;
      const rr = rTop * 0.86;
      g.add(mk(7, bodyH * 0.9, 7, wickerDark, Math.cos(a) * rr, bodyH * 0.5, Math.sin(a) * rr));
    }
    g.add(cyl(rTop + 8, 16, wickerDark, 0, bodyH + 2, 0, 'y')); // górna obręcz
    g.add(cyl(rTop * 0.82, h * 0.26, cloth, 0, bodyH + h * 0.12, 0, 'y')); // tkanina wystająca górą
  } else if (el.appliance === 'drying-rack') {
    // Suszarka na pranie (rozkładana, w kształcie A): dwie ramy boczne + poziome drążki.
    const metal = new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.85, roughness: 0.35 });
    const legR = 9, rodR = 7;
    const tilt = Math.atan2(d / 2, h);
    const legLen = Math.hypot(d / 2, h);
    const bar = (r, len, x, y, z, rotX, rotZ) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), metal);
      m.position.set(x, y, z);
      if (rotX) m.rotation.x = rotX;
      if (rotZ) m.rotation.z = rotZ;
      m.castShadow = true; m.receiveShadow = true;
      return m;
    };
    for (const sx of [-1, 1]) {
      const fx = sx * (w / 2);
      g.add(bar(legR, legLen, fx, h / 2, d / 4, -tilt, 0)); // noga prawa (stopa +z)
      g.add(bar(legR, legLen, fx, h / 2, -d / 4, tilt, 0)); // noga lewa (stopa −z)
      g.add(cyl(legR, 26, metal, fx, h - 4, 0, 'x')); // zawias górny
      g.add(bar(legR, d * 0.72, fx, h * 0.14, 0, Math.PI / 2, 0)); // poprzeczka dolna ramy
    }
    g.add(cyl(rodR, w, metal, 0, h - 4, 0, 'x')); // górny drążek na całej szerokości
    const levels = [0.32, 0.56, 0.8];
    for (const wing of [-1, 1]) {
      for (const lv of levels) { // drążki na obu skrzydłach
        const y = h * lv;
        const z = wing * (d / 2) * (1 - lv);
        g.add(cyl(rodR, w - 60, metal, 0, y, z, 'x'));
      }
    }
  } else if (el.appliance === 'ceiling-plafond') {
    // Plafon (lampa sufitowa przysufitowa): kopuła + obręcz; lokalnie y=0 to sufit, geometria w dół.
    const shade = new THREE.MeshStandardMaterial({ color: 0xf2f3f4, roughness: 0.4, metalness: 0.05 });
    const rimM = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.7, roughness: 0.4 });
    const glow = new THREE.MeshStandardMaterial({ color: 0xffe9c4, emissive: 0x3a270f, roughness: 0.4 });
    const r = Math.min(w, d) / 2;
    const drop = Math.max(40, h || 130);
    g.add(cyl(r * 0.22, 12, rimM, 0, -6, 0, 'y')); // uchwyt sufitowy
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), shade);
    dome.scale.set(1, drop / r, 1);
    dome.position.y = -drop; dome.castShadow = true; dome.receiveShadow = true; g.add(dome);
    g.add(cyl(r, 12, rimM, 0, -drop - 4, 0, 'y')); // obręcz dolna
    g.add(cyl(r * 0.7, 8, glow, 0, -drop - 2, 0, 'y')); // klosz świecący
  } else if (el.appliance === 'ceiling-pendant') {
    // Lampa wisząca (spot): przewód + stożkowy klosz + żarówka; lokalnie y=0 to sufit.
    const cordM = new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.7 });
    const shade = new THREE.MeshStandardMaterial({ color: 0x3a3e45, roughness: 0.5, metalness: 0.3 });
    const bulbM = new THREE.MeshStandardMaterial({ color: 0xffe9c4, emissive: 0x6b4414, roughness: 0.3 });
    const drop = Math.max(200, h || 700);
    const shadeR = Math.min(w, d) / 2;
    const shadeH = drop * 0.32;
    const cordLen = drop - shadeH - 22;
    g.add(cyl(5, cordLen, cordM, 0, -cordLen / 2, 0, 'y')); // przewód
    g.add(cyl(16, 14, cordM, 0, -4, 0, 'y')); // mocowanie sufitowe
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(shadeR * 0.4, shadeR, shadeH, 24), shade);
    cone.position.y = -cordLen - shadeH / 2; cone.castShadow = true; cone.receiveShadow = true; g.add(cone);
    const bl = new THREE.Mesh(new THREE.SphereGeometry(shadeR * 0.34, 16, 12), bulbM);
    bl.position.y = -cordLen - shadeH + shadeR * 0.3; bl.castShadow = true; g.add(bl);
  } else if (el.appliance === 'faucet') {
    // Bateria (kran) stojąca: podstawa, korpus, dziób, dźwignia
    const baseR = Math.min(34, w * 0.22, d * 0.22);
    const bodyH = Math.max(60, h * 0.58);
    const reach = Math.max(80, d * 0.62);
    g.add(cyl(baseR, 10, steel, 0, 5, 0, 'y'));
    g.add(cyl(baseR * 0.62, 8, darkSteel, 0, 14, 0, 'y'));
    g.add(cyl(12, bodyH, steel, 0, 18 + bodyH / 2, 0, 'y'));
    const topY = 18 + bodyH;
    g.add(cyl(10, reach, steel, 0, topY, reach / 2 - 8, 'z'));
    g.add(cyl(11, Math.max(24, h * 0.14), steel, 0, topY - Math.max(12, h * 0.07), reach - 6, 'y'));
    g.add(cyl(8, 16, darkSteel, 0, topY - Math.max(20, h * 0.14) - 2, reach - 6, 'y'));
    g.add(cyl(17, 14, darkSteel, 16, topY - 4, 0, 'x'));
    g.add(cyl(7, 64, steel, 40, topY + 2, 0, 'x'));
  } else if (el.appliance === 'kettle') {
    // Czajnik elektryczny: podstawa, korpus, pokrywka, uchwyt, dzióbek
    const bodyR = Math.min(w, d) * 0.32, bodyH = Math.max(80, h * 0.66);
    const black = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.5, metalness: 0.2 });
    g.add(cyl(bodyR * 1.04, 12, black, 0, 6, 0, 'y'));
    g.add(cyl(bodyR, bodyH, steel, 0, 12 + bodyH / 2, 0, 'y'));
    g.add(cyl(bodyR * 0.82, 12, darkSteel, 0, 12 + bodyH + 4, 0, 'y'));
    g.add(cyl(14, 16, black, 0, 12 + bodyH + 18, 0, 'y'));
    g.add(mk(24, bodyH * 0.62, 34, black, bodyR + 20, 12 + bodyH * 0.55, 0));
    g.add(mk(28, 20, 30, black, bodyR + 4, 12 + bodyH * 0.86, 0));
    g.add(mk(28, 20, 30, black, bodyR + 4, 12 + bodyH * 0.24, 0));
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(9, 16, bodyH * 0.42, 16), steel);
    spout.position.set(-bodyR - 12, 12 + bodyH * 0.78, 0);
    spout.rotation.z = 0.7;
    spout.castShadow = true; spout.receiveShadow = true;
    g.add(spout);
  } else if (el.appliance === 'toaster') {
    // Toster: korpus, szczeliny, kromki, dźwignia, pokrętło
    const black = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.5, metalness: 0.2 });
    const toast = new THREE.MeshStandardMaterial({ color: 0xd9a55a, roughness: 0.8 });
    const bh = Math.max(60, h * 0.68);
    g.add(mk(w, bh, d, steel, 0, bh / 2, 0));
    g.add(mk(w * 0.88, 6, d * 0.88, black, 0, bh + 1, 0));
    for (const sz of [-1, 1]) {
      g.add(mk(w * 0.62, 4, d * 0.16, glass, 0, bh + 4.5, sz * d * 0.2));
      g.add(mk(w * 0.56, Math.max(36, h * 0.3), d * 0.1, toast, 0, bh + Math.max(18, h * 0.15), sz * d * 0.2));
    }
    g.add(mk(18, 46, 16, black, w / 2 + 6, bh * 0.62, 0));
    g.add(cyl(16, 16, black, w * 0.28, bh * 0.45, d / 2 + 6, 'z'));
    g.add(cyl(8, 18, steel, w * 0.28, bh * 0.45, d / 2 + 8, 'z'));
  } else if (el.appliance === 'backsplash') {
    // Fartuch / płytki ścienne: płyta fugowa + siatka płytek (metoda cegiełki)
    const grout = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.85, metalness: 0.0 });
    const tileMats = [
      new THREE.MeshStandardMaterial({ color: 0xf2f3f2, roughness: 0.18, metalness: 0.02 }),
      new THREE.MeshStandardMaterial({ color: 0xe8ecec, roughness: 0.2, metalness: 0.02 }),
      new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.22, metalness: 0.02 })
    ];
    const backD = Math.max(4, d - 6);
    g.add(mk(w, h, backD, grout, 0, h / 2, -3));
    const cols = Math.max(1, Math.round(w / 150)), rows = Math.max(1, Math.round(h / 100));
    const tw = w / cols, th = h / rows, gap = Math.min(8, tw * 0.08, th * 0.12);
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) ? -tw / 2 : 0;
      for (let c = -1; c <= cols; c++) {
        const x0 = -w / 2 + c * tw + off;
        const xa = Math.max(x0, -w / 2), xb = Math.min(x0 + tw, w / 2);
        if (xb - xa < 12) continue;
        g.add(mk(xb - xa - gap, th - gap, 6, tileMats[(r + c + 3) % tileMats.length], (xa + xb) / 2, (r + 0.5) * th, d / 2 - 3));
      }
    }
  } else if (el.appliance === 'hookrail') {
    // Uchwyt ścienny (hak): listwa + haczyki
    const barH = Math.max(24, h * 0.16);
    const back = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5, metalness: 0.3 });
    g.add(mk(w, barH, 10, back, 0, h - barH / 2, 0));
    const n = Math.max(2, Math.round(w / 140));
    for (let i = 0; i < n; i++) {
      const hx = -w / 2 + (i + 0.5) * (w / n);
      const armY = h - barH - 12;
      g.add(cyl(7, 54, steel, hx, armY, 27, 'z'));
      g.add(cyl(7, 28, steel, hx, armY + 8, 50, 'y'));
      g.add(cyl(10, 8, steel, hx, armY, 54, 'z'));
    }
  } else if (el.appliance === 'cat') {
    // Kot siedzący (proceduralny): korpus, głowa z uszami, pysk, oczy, łapy i owinięty ogon.
    const fur = new THREE.MeshStandardMaterial({ color: 0xd9924a, roughness: 0.92, metalness: 0.0 });
    const furDark = new THREE.MeshStandardMaterial({ color: 0xb06b2c, roughness: 0.92, metalness: 0.0 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xf4e4c8, roughness: 0.92, metalness: 0.0 });
    const pink = new THREE.MeshStandardMaterial({ color: 0xe6a29a, roughness: 0.75, metalness: 0.0 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x241d14, roughness: 0.25, metalness: 0.05 });
    const glint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    const sph = (r, mat, x, y, z, sx, sy, sz) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat);
      m.position.set(x, y, z);
      m.scale.set(sx || 1, sy || 1, sz || 1);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
      return m;
    };
    // tułów: biodra, grzbiet i klatka piersiowa + jasny brzuch
    sph(135, fur, 0, 132, -55, 0.95, 0.92, 0.9);
    sph(140, fur, 0, 190, -15, 0.86, 1.0, 0.86);
    sph(110, fur, 0, 225, 40, 0.78, 0.86, 0.72);
    sph(70, cream, 0, 205, 92, 0.72, 1.05, 0.45);
    // łapy: przednie z jasnymi łapkami, tylne po bokach
    for (const sx of [-1, 1]) {
      g.add(cyl(27, 215, fur, sx * 56, 107.5, 95, 'y'));
      sph(28, fur, sx * 56, 208, 95);
      sph(34, cream, sx * 56, 22, 118, 1.05, 0.62, 1.3);
      sph(40, fur, sx * 100, 24, 45, 0.85, 0.55, 1.35);
    }
    // głowa + uszy z różowymi wnętrzami
    sph(92, fur, 0, 326, 20, 1.04, 0.96, 0.96);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(38, 80, 20), fur);
      ear.position.set(sx * 64, 396, 10);
      ear.rotation.z = -sx * 0.26;
      ear.castShadow = true; ear.receiveShadow = true;
      g.add(ear);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(23, 52, 16), pink);
      inner.position.set(sx * 64, 398, 30);
      inner.rotation.z = -sx * 0.26;
      inner.castShadow = true;
      g.add(inner);
    }
    // pysk, oczy z błyskiem i nosek
    for (const sx of [-1, 1]) {
      sph(34, cream, sx * 22, 294, 92, 0.9, 0.72, 0.68);
      sph(15, eyeMat, sx * 36, 330, 99, 0.85, 1.12, 0.55);
      sph(4.5, glint, sx * 38, 334, 107);
    }
    sph(24, cream, 0, 276, 96, 1.0, 0.7, 0.7);
    sph(11, pink, 0, 301, 119, 1.1, 0.75, 0.7);
    // ogon owinięty wokół boku (rura po krzywej) z ciemnymi pręgami i jasnym czubkiem
    const tailPts = [
      new THREE.Vector3(25, 78, -145),
      new THREE.Vector3(95, 56, -170),
      new THREE.Vector3(145, 34, -95),
      new THREE.Vector3(152, 26, 5),
      new THREE.Vector3(126, 22, 72)
    ];
    const tailCurve = new THREE.CatmullRomCurve3(tailPts);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 32, 20, 12, false), fur);
    tail.castShadow = true; tail.receiveShadow = true;
    g.add(tail);
    [0.28, 0.52, 0.76].forEach((t) => {
      const q = tailCurve.getPoint(t);
      sph(21.5, furDark, q.x, q.y, q.z);
    });
    sph(21, cream, 126, 22, 74);
  } else if (el.appliance === 'ceiling-chandelier') {
    // Żyrandol: centralny trzon, ramiona z żarówkami, dolny element ozdobny; lokalnie y=0 to sufit.
    const gold = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.85, roughness: 0.3 });
    const crystal = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, metalness: 0.1, roughness: 0.2 });
    const bulbM = new THREE.MeshStandardMaterial({ color: 0xffe9c4, emissive: 0x55330f, roughness: 0.3 });
    const drop = Math.max(260, h || 560);
    const R = Math.min(w, d) / 2;
    const hubY = -drop * 0.3;
    g.add(cyl(10, drop * 0.52, gold, 0, -drop * 0.26, 0, 'y')); // trzon górny
    g.add(cyl(22, 28, gold, 0, hubY, 0, 'y')); // piasta
    const arms = 6, armLen = R * 0.84;
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * Math.PI * 2;
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(6, 8, armLen, 10), gold);
      arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      arm.position.copy(dir.clone().multiplyScalar(armLen / 2)).add(new THREE.Vector3(0, hubY, 0));
      arm.castShadow = true; arm.receiveShadow = true; g.add(arm);
      const tip = dir.clone().multiplyScalar(armLen - 8);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(10, 15, 36, 12), gold);
      cup.position.set(tip.x, hubY - 22, tip.z); cup.castShadow = true; g.add(cup);
      const bl = new THREE.Mesh(new THREE.SphereGeometry(11, 12, 10), bulbM);
      bl.position.set(tip.x, hubY - 4, tip.z); bl.castShadow = true; g.add(bl);
    }
    g.add(cyl(14, drop * 0.3, gold, 0, hubY - drop * 0.3, 0, 'y')); // trzon dolny
    const fin = new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), crystal);
    fin.position.y = hubY - drop * 0.44; fin.castShadow = true; g.add(fin);
  }
  if (coverParts) applyCoverParts(coverParts, el.open);
  return coverParts;
}
