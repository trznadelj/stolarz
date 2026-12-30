// S440: widok zrodla app.js po podziale na moduly — rekonstrukcja w oryginalnej kolejnosci
// (app.js z wstawiona trescia app-demos/app-runtime/app-share i cofnieciem prefiksu ctx.).
import fs from 'node:fs';
const ROOT = new URL('../../public/', import.meta.url);
function readFile(f) { try { return fs.readFileSync(new URL(f, ROOT), 'utf8'); } catch (e) { return ''; } }
function moduleBody(f) {
  const lines = readFile(f).split(/\r?\n/);
  const a = lines.findIndex((l) => /^export function bind/.test(l));
  if (a < 0) return [];
  const b = lines.findIndex((l, i) => i > a && /^  return \{ /.test(l));
  if (b < 0) return [];
  return lines.slice(a + 1, b).map((l) => l.replace(/\bctx\./g, ''));
}
export function readAppSrc() {
  const lines = readFile('app.js').split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/\/\/ S440: wyciete do public\/js\/(app-[a-z]+\.js) \(bind/);
    if (!m) { out.push(lines[i]); continue; }
    const body = moduleBody('js/' + m[1]);
    // pomin wygenerowany blok wywolania: linia komentarza + const api = bindX({...}); + const {...} = api;
    let j = i + 1;
    while (j < lines.length && !/^  const \{ .* \} = .*Api;$/.test(lines[j])) j++;
    out.push(...body);
    i = j;
  }
  return out.filter((l) => l.trim() !== '').join('\n');
}
