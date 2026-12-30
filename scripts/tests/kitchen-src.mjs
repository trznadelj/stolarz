// S439: źródło kreatora kuchni po podziale na podmoduły (kitchen.js + kitchen/*.js) — do testów skanujących kod.
import fs from 'node:fs';
const ROOT = new URL('../../', import.meta.url);
const ORDER = [
  'kitchen-core.js', 'kitchen-state.js', 'kitchen-history.js', 'kitchen-corner.js', 'kitchen-runs.js',
  'kitchen-items.js', 'kitchen-layout.js', 'kitchen-elevation.js', 'kitchen-project.js', 'kitchen-ui.js', 'kitchen-editor.js'
];
export function kitchenSource() {
  let s = fs.readFileSync(new URL('public/js/kitchen.js', ROOT), 'utf8');
  const dir = new URL('public/js/kitchen/', ROOT);
  for (const f of ORDER) {
    try { s += '\n' + fs.readFileSync(new URL(f, dir), 'utf8'); } catch (e) {}
  }
  return s;
}
