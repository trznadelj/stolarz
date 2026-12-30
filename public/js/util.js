// S323: wspólne, czyste funkcje pomocnicze (zaokrąglenia, formatowanie, escape, tłumaczenia).
// Bez DOM i three.js — importowalne w przeglądarce (ESM) i w testach Node.
import { t } from './i18n.js';

// Escape XML/HTML/SVG (w tym cudzysłowy) — wspólna implementacja z format.js.
export { escXml as esc } from './format.js';

// Zaokrąglenie do 1 miejsca po przecinku — wariant prosty (na liczbach).
export function r1(v) { return Math.round(v * 10) / 10; }
// Wariant odporny na NaN (nie-liczba → 0).
export function r1Num(v) { const n = Number(v); return Math.round((Number.isFinite(n) ? n : 0) * 10) / 10; }
// Wariant z normalizacją NaN → 0 i -0 → 0.
export function r1Zero(n) { const v = Math.round((Number(n) || 0) * 10) / 10; return Object.is(v, -0) ? 0 : v; }

// Zaokrąglenie do 2 miejsc po przecinku (kwoty, wymiary).
export function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
// Wariant z normalizacją -0 → 0 (kwoty wyceny).
export function r2Zero(n) { const v = Math.round((Number(n) || 0) * 100) / 100; return Object.is(v, -0) ? 0 : v; }
// Wariant prosty — bez rzutowania na Number (obliczenia numeryczne).
export function r2Raw(v) { return Math.round(v * 100) / 100; }
// Wariant odporny na NaN (nie-liczba → 0).
export function r2Num(v) { const n = Number(v); return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100; }

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function clampNum(v, def, a, b) {
  const x = Number(v);
  const n = Number.isFinite(x) ? x : def;
  return Math.max(a, Math.min(b, n));
}

// Ilość w formacie pl-PL (maks. 2 miejsca po przecinku).
export function qtyFmt(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('pl-PL', { maximumFractionDigits: 2 }); }

// Kwota w walucie wyceny (t('quote.currency')) z 2 miejscami po przecinku.
export function money(n) {
  const cur = t('quote.currency');
  return r2Zero(n).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + cur;
}

// Tłumaczenie z prostą podstawianią {zmienna}.
export function tf(key, vars) {
  let s = t(key);
  if (vars) Object.keys(vars).forEach((k) => { s = s.split('{' + k + '}').join(String(vars[k])); });
  return s;
}

// Historyczny wariant tf z podstawianiem przez RegExp (assembly-standalone.js).
export function tfRe(key, vars) {
  let s = t(key);
  if (vars) Object.keys(vars).forEach((k) => { s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k])); });
  return s;
}

// Escape tekstu do HTML/SVG bez cudzysłowów (bezpieczny w treści elementu).
export function escLite(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

// Pełny escape HTML (także cudzysłowy i apostrof) — treści i wartości atrybutów.
export function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
