// S423: nakładka pustego stanu (#empty-hint) nie może zasłaniać canvas, gdy aktywne jest narzędzie rysujące
// (Linia / Ołówek / Wyciągnij) — wtedy użytkownik rysuje po pustej scenie, a nakładka tylko przeszkadza.
export const EMPTY_HINT_BLOCKING_TOOLS = Object.freeze(['line', 'pencil', 'pushpull']);

export function emptyHintAllowed(state, opts) {
  const o = opts || {};
  const els = (state && Array.isArray(state.elements)) ? state.elements.length : 0;
  if (els > 0) return false;
  if (o.iconMode || o.roomIconMode || o.dismissed) return false;
  if (EMPTY_HINT_BLOCKING_TOOLS.indexOf(o.tool) >= 0) return false;
  return true;
}
