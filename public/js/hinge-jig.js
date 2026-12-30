// S624: wzornik (jig) do wiercenia/frezowania zawiasów Ø35 — link do pobrania STL w instrukcji i dokumentacji.
import { t } from './i18n.js';

export const HINGE_JIG_FILE = 'stl/wzornik-zawias-35.stl';
export const HINGE_JIG_SPEC = Object.freeze({
  plate: { width: 120, height: 80, thickness: 8 },
  cup: { dia: 35 },
  dowels: { dia: 8, count: 2, spacing: 48 },
  screws: { dia: 5, count: 2, spacing: 44 }
});
export function hingeJigHref(base) { return String(base || '') + HINGE_JIG_FILE; }
export function hingeJigLinkHTML(opts) {
  const o = opts || {};
  const href = o.href || HINGE_JIG_FILE;
  return '<a class="hinge-jig-dl" href="' + href + '" download>' + t('asm.hingeJig.link') + '</a>';
}
export function hingeJigHTML(opts) {
  const o = opts || {};
  return '<p class="hinge-jig-note">' + hingeJigLinkHTML(o) + ' — ' + t('asm.hingeJig.text') + '</p>';
}
