// S440: widok zrodla interaction.js po podziale na moduly — do testow asercji na kodzie (kolejnosc jak moduly, prefiksy S./ctx. cofniete).
import fs from 'node:fs';
const ROOT = new URL('../../public/js/', import.meta.url);
const FILES = ['interaction-core.js', 'interaction-measure.js', 'interaction-pencil.js', 'interaction-guide.js', 'interaction-pointer.js', 'interaction-lines.js', 'interaction.js'];
export function readInteractionSrc() {
  const parts = [];
  for (const f of FILES) { try { parts.push(fs.readFileSync(new URL(f, ROOT), 'utf8')); } catch (e) {} }
  let s = parts.join('\n');
  s = s.replace(/^export \{[\s\S]*?\} from '\.\/interaction-[a-z]+\.js';\n?/gm, '');
  s = s.replace(/^export \{[\s\S]*?\} from '\.\/interaction-[a-z]+\.js';$/gm, '');
  // cofnij prefiksy wprowadzone przez podzial (S.<stan>, ctx.<funkcja> z huba)
  s = s.replace(/\bctx\./g, '');
  s = s.replace(/\bS\.(?=[A-Za-z_$])/g, '');
  // stan z obiektu S z powrotem jako deklaracje (tylko w bloku S — nie ruszaj innych obiektow)
  s = s.replace(/export const S = \{\n([\s\S]*?)\n\};/, (m, body) => '// stan\n' + body.split('\n').map((l) => l.replace(/^  ([A-Za-z0-9_$]+): (.*),$/, (x, n, v) => (n === 'DBLCLICK_SELECT_DELAY_MS' ? 'export const DBLCLICK_SELECT_DELAY_MS = ' + v + ';' : (['SNAP_KIND_KEYS','SNAP_KIND_COLORS','SNAP_KIND_CSS','GUIDE_HIT_TOL_PX','CUT_ERR_KEYS','DRAG_SOLID_TYPES','SNAP_SOLID_TYPES'].indexOf(n) >= 0 ? 'const ' + n + ' = ' + v + ';' : 'let ' + n + ' = ' + v + ';')))).join('\n'));
  // usun wygenerowane importy miedzy modulami interaction-* i naglowki S440
  s = s.split('\n').filter((l) => !/^import \{ .* \} from '\.\/interaction-(core|measure|pencil|guide|pointer|lines)\.js';$/.test(l) && !/^\/\/ S440: /.test(l) && !/zgodnosc API/.test(l) && !/^Object\.assign\(ctx/.test(l) && !/^const ctx = \{\};$/.test(l)).join('\n');
  return s;
}
