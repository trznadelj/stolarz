// S372: wzór zellige (ręcznie szkliwione płytki) na canvasie 2D — używany przez scene.js (tekstura pasa ściany za blatem).
// Czysty moduł bez zależności (ctx 2D, pozycja płytki x/y/w/h w px, indeks płytki tx/ty, deterministyczny rnd(a,b,c)).
export function drawZelligeTile(ctx, x, y, w, h, tx, ty, rnd) {
  // nierówne plamy szkliwa: jaśniejsze "wybrzuszenia" i ciemniejsze zacieki
  for (let k = 0; k < 6; k++) {
    const ax = x + (0.12 + 0.76 * rnd(tx * 13 + k, ty * 7 + 1, 31)) * w;
    const ay = y + (0.12 + 0.76 * rnd(tx * 5 + 2, ty * 17 + k, 32)) * h;
    const ar = Math.min(w, h) * (0.16 + 0.34 * rnd(tx + k * 3, ty + k * 5, 33));
    const gz = ctx.createRadialGradient(ax, ay, ar * 0.1, ax, ay, ar);
    gz.addColorStop(0, k % 2 === 0 ? 'rgba(255,250,240,0.34)' : 'rgba(60,44,24,0.20)');
    gz.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gz;
    ctx.fillRect(x, y, w, h);
  }
  // ciemniejszy rant (ręcznie formowana krawędź) + smuga światła na szkliwie
  ctx.strokeStyle = 'rgba(70,52,30,0.22)';
  ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.02);
  ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath(); ctx.moveTo(x + w * 0.1, y); ctx.lineTo(x + w * 0.38, y); ctx.lineTo(x + w * 0.12, y + h); ctx.lineTo(x - w * 0.16, y + h); ctx.closePath(); ctx.fill();
}
