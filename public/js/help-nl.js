// S710: sekcja Pomocy — komendy naturalnego języka (nl) z przykładami (PL/EN, i18n).
import * as i18n from './i18n.js';

export function nlHelpHTML() {
  const rows = (key) => String(i18n.t(key) || '').split('|').map((s) => s.trim()).filter(Boolean)
    .map((s) => '<div class="help-row"><code>nl "' + s + '"</code></div>').join('');
  return '<div id="help-nl" class="help-nl">' +
    '<p><b>' + i18n.t('help.nlTitle') + '</b></p>' +
    '<p class="hint">' + i18n.t('help.nlHow') + '</p>' +
    '<p><b>' + i18n.t('help.nlFurniture') + ':</b></p>' + rows('help.nlFurnitureCmds') +
    '<p><b>' + i18n.t('help.nlRoom') + ':</b></p>' + rows('help.nlRoomCmds') +
    '<p><b>' + i18n.t('help.nlDecor') + ':</b></p>' + rows('help.nlDecorCmds') +
    '<p><b>' + i18n.t('help.nlLight') + ':</b></p>' + rows('help.nlLightCmds') +
    '<p><b>' + i18n.t('help.nlView') + ':</b></p>' + rows('help.nlViewCmds') +
    '<p><b>' + i18n.t('help.nlModes') + ':</b></p>' + rows('help.nlModesCmds') +
    '<p class="hint">' + i18n.t('help.nlQuestions') + '</p>' +
    '</div>';
}
