// S699: type-to-set podczas przesuwania (przeciąganie mebla / strzałki gizmo / podnoszenie w Y) —
// liczba + Enter ustawia dokładne przesunięcie w mm wzdłuż osi; Esc anuluje wpisywanie, Backspace kasuje znak.
// Czyste funkcje (testowalne w Node).
export const MOVE_TYPED_MAX = 50000;

export function parseMoveTyped(typed) {
  const raw = String(typed == null ? '' : typed).trim().replace(',', '.').replace(/\s+/g, '');
  if (!raw || raw === '-' || raw === '+' || raw === '.' || raw === '-.') return null;
  if (!/^[+-]?\d+(\.\d+)?$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const clamped = Math.max(-MOVE_TYPED_MAX, Math.min(MOVE_TYPED_MAX, n));
  const r = Math.round(clamped * 10) / 10;
  return Object.is(r, -0) ? 0 : r;
}

// Klawisz w trakcie wpisywania przesunięcia: { typed, action: 'input'|'apply'|'cancel'|'noop'|'swallow', value? } albo null.
export function typedMoveKey(typed, key) {
  const cur = typed || '';
  if (/^[0-9]$/.test(key)) return { typed: cur + key, action: 'input' };
  if (key === '-' && !cur) return { typed: '-', action: 'input' };
  if (key === '.' || key === ',') {
    if (cur !== '-' && cur !== '-' && !/[.,]/.test(cur)) return { typed: cur + '.', action: 'input' };
    return { typed: cur, action: 'input' };
  }
  if (key === 'Backspace') return { typed: cur.slice(0, -1), action: 'input' };
  if (key === 'Enter') {
    if (!cur) return { typed: cur, action: 'noop' };
    const value = parseMoveTyped(cur);
    return { typed: cur, action: value == null ? 'noop' : 'apply', value };
  }
  if (key === 'Escape') return { typed: cur, action: 'cancel' };
  if (/^[xX*rRvV]$/.test(key)) return { typed: cur, action: 'swallow' };
  return null;
}
