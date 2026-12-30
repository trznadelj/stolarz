import * as THREE from 'three';
// S641-fix / S658-ok: geometria 3D mechanizmów narożnych 900 (karuzela 3/4 okrągła, LeMans, Magic Corner)
// przeniesiona z appliances.js (limit linii); wołane z applianceGroup dla carousel/lemans/magic-corner/magic-front.
export function addCornerMechanism900(g, el, api) {
  const { addM, wireMat, postMat } = api;
  const w = api.w, h = api.h, d = api.d;
  if (el.appliance === 'carousel') {
    // S233: karuzela 3/4 (IKEA METOD 128×68) — słupek centralny + 2 półki obrotowe (3/4 koła) z koszami.
    // Oś obrotu = słupek (origin elementu); animacja w scenie obraca półki wraz z otwieraniem drzwi.
    const trayMat = new THREE.MeshStandardMaterial({ color: 0xd8dce1, metalness: 0.35, roughness: 0.42 });
    const r = Math.max(140, Number(el.carouselRadius) || (Math.min(w, d) / 2 - 4)), hh = Math.max(120, h);
    const postDia = Math.max(20, Number(el.carouselPostDia) || 44), trayT = Math.max(8, Number(el.carouselTrayThickness) || 14);
    const trayN = Math.max(1, Math.min(3, Math.round(Number(el.carouselTrays) || 2))), basketH = Math.max(60, Number(el.carouselBasketH) || 105);
    const basketN = Math.max(2, Math.min(4, Math.round(Number(el.carouselBaskets) || 3))), post = addM(new THREE.CylinderGeometry(postDia / 2, postDia / 2, hh, 20), postMat, 0, 0, 0);
    post.userData.carouselPost = true; post.userData.isHardware = true;
    const ys = trayN === 1 ? [-hh * 0.2] : (trayN === 2 ? [-hh * 0.27, hh * 0.27] : [-hh * 0.32, 0, hh * 0.32]);
    ys.forEach((yy, ti) => {
      // półka obrotowa 3/4 koła + obwód druciany
      const disc = addM(new THREE.CylinderGeometry(r, r, trayT, 40, 1, false, 0, Math.PI * 1.5), trayMat, 0, yy, 0);
      disc.userData.carouselTray = ti + 1;
      const rim = addM(new THREE.TorusGeometry(r, 7, 8, 40, Math.PI * 1.5), wireMat, 0, yy + trayT / 2 + 1, 0);
      rim.rotation.set(Math.PI / 2, 0, -Math.PI);
      // kosze na obrotowej półce (3 na poziom; w obrębie 3/4 koła)
      for (let bi = 0; bi < basketN; bi++) {
        const a = (0.28 + bi * (1.1 / basketN)) * Math.PI;
        const bx = r * 0.52 * Math.sin(a), bz = r * 0.52 * Math.cos(a);
        const bk = addM(new THREE.CylinderGeometry(r * 0.28, r * 0.25, basketH, 18, 1, true), wireMat, bx, yy + trayT / 2 + basketH / 2 + 6, bz);
        bk.userData.carouselBasket = bi + 1 + ti * basketN;
        addM(new THREE.CylinderGeometry(r * 0.28, r * 0.28, 8, 18), trayMat, bx, yy + trayT / 2 + 2, bz);
      }
    });
  } else if (el.appliance === 'lemans') {
    // S233: Blum LeMans — 2 kosze łyżkowe na ramionach obracających się ze skrzydłem (oś = zawias drzwi).
    const hh = Math.max(200, h), bw = Math.max(180, Number(el.basketW) || (w - 20)), bd = Math.max(180, Number(el.basketD) || (d - 20));
    const postDia = Math.max(16, Number(el.postDia) || 32), post = addM(new THREE.CylinderGeometry(postDia / 2, postDia / 2, hh, 18), postMat, 0, 0, 0);
    post.userData.lemansPost = true; post.userData.isHardware = true;
    const levelN = Math.max(1, Math.min(3, Math.round(Number(el.basketLevels) || 2))), levels = levelN === 1 ? [-hh * 0.1] : (levelN === 2 ? [-hh * 0.25, hh * 0.25] : [-hh * 0.32, 0, hh * 0.32]);
    levels.forEach((yy, li) => {
      const bx = bw * 0.5 + 26, bz = -(bd / 2 + 34);
      // ramię obrotowe od słupka do kosza (2 poziomy)
      addM(new THREE.BoxGeometry(bx, 18, 24), postMat, bx / 2, yy - 58, bz + bd / 2 - 8);
      addM(new THREE.BoxGeometry(18, 18, Math.abs(bz) + bd / 2), postMat, 24, yy - 58, bz / 2);
      // kosz łyżkowy (druciany): dno, obwód górny, pręty narożne, poprzeczki dna
      const floor = addM(new THREE.BoxGeometry(bw, 8, bd), wireMat, bx, yy - 44, bz);
      floor.userData.lemansBasket = li + 1;
      addM(new THREE.BoxGeometry(bw, 10, 10), wireMat, bx, yy + 44, bz - bd / 2 + 5);
      addM(new THREE.BoxGeometry(bw, 10, 10), wireMat, bx, yy + 44, bz + bd / 2 - 5);
      addM(new THREE.BoxGeometry(10, 10, bd), wireMat, bx - bw / 2 + 5, yy + 44, bz);
      addM(new THREE.BoxGeometry(10, 10, bd), wireMat, bx + bw / 2 - 5, yy + 44, bz);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) addM(new THREE.BoxGeometry(10, 88, 10), wireMat, bx + sx * (bw / 2 - 5), yy, bz + sz * (bd / 2 - 5));
      for (let i = 1; i <= 2; i++) addM(new THREE.BoxGeometry(8, 8, bd - 10), wireMat, bx - bw / 2 + (bw * i) / 3, yy - 39, bz);
    });
  } else if (el.appliance === 'magic-corner') {
    // S233: Magic corner — tylny kosz na obrotowym ramieniu (obraca się wraz z drzwiami).
    const hh = Math.max(200, h), bw = Math.max(180, Number(el.basketW) || (w - 20)), bd = Math.max(180, Number(el.basketD) || (d - 20));
    const postDia = Math.max(16, Number(el.postDia) || 32), post = addM(new THREE.CylinderGeometry(postDia / 2, postDia / 2, hh, 18), postMat, 0, 0, 0);
    post.userData.magicPost = true; post.userData.isHardware = true;
    const bx = bw * 0.5 + 24, bz = -(bd / 2 + 30);
    addM(new THREE.BoxGeometry(bx, 18, 24), postMat, bx / 2, -hh / 2 + 36, bz + bd / 2 - 8);
    addM(new THREE.BoxGeometry(18, 18, Math.abs(bz) + bd / 2), postMat, 24, -hh / 2 + 36, bz / 2);
    const floor = addM(new THREE.BoxGeometry(bw, 8, bd), wireMat, bx, -hh / 2 + 46, bz);
    floor.userData.magicBasket = 1;
    const topY = hh / 2 - 60;
    addM(new THREE.BoxGeometry(bw, 10, 10), wireMat, bx, topY, bz - bd / 2 + 5);
    addM(new THREE.BoxGeometry(bw, 10, 10), wireMat, bx, topY, bz + bd / 2 - 5);
    addM(new THREE.BoxGeometry(10, 10, bd), wireMat, bx - bw / 2 + 5, topY, bz);
    addM(new THREE.BoxGeometry(10, 10, bd), wireMat, bx + bw / 2 - 5, topY, bz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addM(new THREE.BoxGeometry(10, Math.max(60, topY + hh / 2 - 50), 10), wireMat, bx + sx * (bw / 2 - 5), (topY - hh / 2 + 50) / 2, bz + sz * (bd / 2 - 5));
    for (let i = 1; i <= 3; i++) addM(new THREE.BoxGeometry(8, 8, bd - 10), wireMat, bx - bw / 2 + (bw * i) / 4, -hh / 2 + 51, bz);
    for (const sx of [-1, 1]) addM(new THREE.BoxGeometry(14, 10, Math.max(120, bd - 30)), postMat, bx + sx * (bw / 2 + 10), -hh / 2 + 30, bz);
  } else if (el.appliance === 'magic-front') {
    // S233: Magic corner — przedni kosz wysuwany (jedzie z otwieraniem drzwi, jak front pullout).
    const hh = Math.max(160, h), bw = Math.max(160, Number(el.basketW) || (w - 16)), bd = Math.max(160, Number(el.basketD) || (d - 16));
    const cz = -(bd / 2 + 22); // tuż za skrzydłem drzwi
    const floor = addM(new THREE.BoxGeometry(bw, 8, bd), wireMat, 0, -hh / 2 + 12, cz);
    floor.userData.magicBasket = 2;
    const topY = hh / 2 - 26;
    addM(new THREE.BoxGeometry(bw, 10, 10), wireMat, 0, topY, cz - bd / 2 + 5);
    addM(new THREE.BoxGeometry(bw, 10, 10), wireMat, 0, topY, cz + bd / 2 - 5);
    addM(new THREE.BoxGeometry(10, 10, bd), wireMat, -bw / 2 + 5, topY, cz);
    addM(new THREE.BoxGeometry(10, 10, bd), wireMat, bw / 2 - 5, topY, cz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addM(new THREE.BoxGeometry(10, Math.max(60, hh - 44), 10), wireMat, sx * (bw / 2 - 5), (topY + (-hh / 2 + 12)) / 2, cz + sz * (bd / 2 - 5));
    for (let i = 1; i <= 2; i++) addM(new THREE.BoxGeometry(8, 8, bd - 10), wireMat, -bw / 2 + (bw * i) / 3, -hh / 2 + 17, cz); for (const sx of [-1, 1]) addM(new THREE.BoxGeometry(12, 24, bd), postMat, sx * (bw / 2 + 8), -hh / 2 + 8, cz);
  }
}
