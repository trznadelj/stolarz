import * as i18n from './i18n.js';
import * as store from './store.js';
const $ = store.$;

// Data (miesiąc + dzień) <-> dzień roku (1..365) dla panelu Słońce.
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function dayOfYear(m, d) { let s = 0; for (let i = 0; i < m - 1; i++) s += DAYS_IN_MONTH[i]; return s + d; }
function monthDayFromDoY(doy) {
  doy = Math.max(1, Math.min(365, doy));
  let rem = doy, m = 1;
  for (let i = 0; i < 12; i++) { if (rem <= DAYS_IN_MONTH[i]) { m = i + 1; break; } rem -= DAYS_IN_MONTH[i]; }
  return { month: m, day: rem };
}
function fillSunDays(month, selDay) {
  const dSel = $('sun-day');
  const ndays = DAYS_IN_MONTH[month - 1];
  dSel.innerHTML = '';
  for (let i = 1; i <= ndays; i++) {
    const o = document.createElement('option'); o.value = i; o.textContent = i;
    if (i === selDay) o.selected = true;
    dSel.appendChild(o);
  }
}
function populateSunDate(doy) {
  const md = monthDayFromDoY(doy);
  const mSel = $('sun-month');
  mSel.innerHTML = '';
  for (let i = 1; i <= 12; i++) {
    const o = document.createElement('option'); o.value = i; o.textContent = i18n.t('mon.' + i);
    if (i === md.month) o.selected = true;
    mSel.appendChild(o);
  }
  fillSunDays(md.month, md.day);
}

export { DAYS_IN_MONTH, dayOfYear, monthDayFromDoY, fillSunDays, populateSunDate };
