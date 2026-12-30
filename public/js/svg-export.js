// S332: wspolny eksport SVG/PNG (serializacja, dataURL/blob, nazwa pliku, pobieranie).
// Uzywany przez plan.js, plan-elevations.js oraz edytory 2D (przez editor-shell/svg-export).
// Czyste funkcje nazw i parserow + cienkie helpery DOM (Blob, canvas, anchor).

export function svgDataURL(svg) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// Bezpieczna nazwa pliku: czysci znaki niedozwolone w nazwach i spacje, doklada sufiks.
export function safeBaseName(name, suffix, fallback) {
  const fb = fallback || 'projekt';
  const raw = (name || fb).replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_');
  return (raw || fb) + (suffix || '');
}

export function svgBlob(svg) {
  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}

// Pobranie SVG jako pliku (Blob + tymczasowy anchor, zwolnienie URL po 2 s).
export function downloadSVG(svg, filename) {
  const blob = svgBlob(svg);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Pobranie gotowego data URL (np. PNG z canvas).
export function downloadURL(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
}

// Wymiary viewBox SVG dla eksportu PNG. signedViewBox zachowuje historyczny wzorzec planu.
export function svgViewBoxSize(svg, opts) {
  const o = opts || {};
  if (o.signedViewBox) {
    const m = svg.match(/viewBox="0 0 ([\d.\-]+) ([\d.\-]+) ([\d.]+) ([\d.]+)"/);
    return {
      w: m ? Math.abs(parseFloat(m[3])) : (o.fallbackW != null ? o.fallbackW : 1800),
      h: m ? Math.abs(parseFloat(m[4])) : (o.fallbackH != null ? o.fallbackH : 1200)
    };
  }
  const m = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  return {
    w: m ? parseFloat(m[1]) : (o.fallbackW != null ? o.fallbackW : 1800),
    h: m ? parseFloat(m[2]) : (o.fallbackH != null ? o.fallbackH : 1200)
  };
}

// SVG -> PNG dataURL przez Image + canvas (tlo i szerokosc wg opcji).
export async function svgToPNGDataURL(svg, opts) {
  const o = opts || {};
  const size = svgViewBoxSize(svg, o);
  const Wd = o.targetW || o.pngWidth || 1800;
  const Hd = Math.max(200, Math.round(Wd * size.h / size.w));
  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('svg load'));
    img.src = svgDataURL(svg);
  });
  const cv = document.createElement('canvas');
  cv.width = Wd; cv.height = Hd;
  const cx = cv.getContext('2d');
  cx.fillStyle = o.background || '#ffffff'; cx.fillRect(0, 0, Wd, Hd);
  cx.drawImage(img, 0, 0, Wd, Hd);
  return cv.toDataURL('image/png');
}

// Wspolny eksporter elewacji: SVG (Blob) + PNG (canvas) z nazwa projektu i sufiksem.
export function createSvgExporter(o) {
  const opts = o || {};
  const getSvg = opts.getSvg;
  const suffix = opts.suffix || '';
  const pngWidth = opts.pngWidth;
  const fallbackVbW = opts.fallbackVbW != null ? opts.fallbackVbW : 1800;
  const fallbackVbH = opts.fallbackVbH != null ? opts.fallbackVbH : 1200;
  const background = opts.background || '#ffffff';
  const fallbackName = opts.fallbackName || 'projekt';
  function projectName() {
    return typeof opts.name === 'function' ? opts.name() : opts.name;
  }
  function baseName() {
    return safeBaseName(projectName(), suffix, fallbackName);
  }
  async function elevationPNGDataURL(targetW) {
    const svg = getSvg();
    return svgToPNGDataURL(svg, {
      targetW: targetW || pngWidth,
      fallbackW: fallbackVbW,
      fallbackH: fallbackVbH,
      background,
      signedViewBox: !!opts.signedViewBox
    });
  }
  function downloadElevationSVG() {
    const svg = getSvg();
    downloadSVG(svg, baseName() + '.svg');
  }
  async function downloadElevationPNG() {
    const url = await elevationPNGDataURL(pngWidth);
    downloadURL(url, baseName() + '.png');
  }
  return { elevationPNGDataURL, downloadElevationSVG, downloadElevationPNG };
}
