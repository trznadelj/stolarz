import { t as tr } from '../i18n.js';
import { sampleConfig, CABINET_KIND_KEY } from '../cabinet-model.js';

export const kind = CABINET_KIND_KEY;
export const icon = '🗄️';
export function label() { return tr('tpl.genericCabinet'); }
export const defaults = sampleConfig('skrzydlowa');
