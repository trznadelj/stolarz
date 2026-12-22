// Profile odbiorców (intended audience) — konfiguracja UI zależna od profilu.
// Profil nie usuwa funkcji — tylko warunkowo pokazuje/ukrywa elementy interfejsu.
// Zapis wyboru: localStorage 'stolarz_profile'. Domyślnie 'stolarz' (pełny warsztat).

export const ORDER = ['dom', 'diy', 'stolarz', 'sprzedawca', 'architekt'];

const TPL_ORDER_FULL = ['kitchen', 'case', 'wardrobe', 'shelves', 'desk', 'seating', 'bedroom', 'decor', 'other'];

export const PROFILES = {
  // Pełny warsztat stolarski — wszystko jak dotychczas.
  stolarz: {
    id: 'stolarz',
    icon: '🪚',
    nameKey: 'profile.stolarz',
    descKey: 'profile.stolarz.desc',
    startMode: 'construction',
    modes: ['plan', 'construction', 'furniture', 'presentation'],
    advanced: true,
    commandLine: true,
    kitchenCard: true,
    wardrobeCard: true,
    sections: {},
    toolbarHide: [],
    modeToolbarHide: {},
    modeToolbarShow: {},
    menuHidden: [],
    hideEls: [],
    tplOrder: TPL_ORDER_FULL
  },
  // DIY / majsterkowicz — prosto: szablony, podstawowe wymiary, lista zakupów, instrukcja.
  diy: {
    id: 'diy',
    icon: '🔨',
    nameKey: 'profile.diy',
    descKey: 'profile.diy.desc',
    startMode: 'furniture',
    modes: ['construction', 'furniture', 'presentation'],
    advanced: false,
    commandLine: false,
    kitchenCard: true,
    wardrobeCard: true,
    sections: {
      // W Meblu tylko podstawy: płyta, drzwi, szuflada, rama + szablony/materiały/sterowanie (bez okuć).
      construction: ['sec-elements', 'sec-templates', 'sec-materials', 'sec-controls']
    },
    toolbarHide: ['tool-resize', 'tool-pencil', 'tool-measure', 'grid-wrap', 'layer-wrap', 'btn-edges', 'btn-bw', 'render-wrap', 'btn-cinema', 'btn-shot-png'],
    modeToolbarHide: {},
    modeToolbarShow: {},
    menuHidden: ['btn-cmd', 'btn-fbx', 'btn-price-list-menu', 'btn-vr', 'btn-ar', 'btn-ar-assembly', 'btn-learn-menu'],
    hideEls: ['btn-group', 'btn-connect'],
    tplOrder: ['case', 'shelves', 'desk', 'bedroom', 'wardrobe', 'kitchen', 'seating', 'decor', 'other']
  },
  // Sprzedawca / doradca — oferta i prezentacja: szablony, wizualizacje, wycena, lista zakupów.
  sprzedawca: {
    id: 'sprzedawca',
    icon: '💼',
    nameKey: 'profile.sprzedawca',
    descKey: 'profile.sprzedawca.desc',
    startMode: 'presentation',
    modes: ['furniture', 'presentation'],
    advanced: false,
    commandLine: false,
    kitchenCard: true,
    wardrobeCard: true,
    sections: {
      // W prezentacji sprzedawca potrzebuje też szablonów i materiałów.
      presentation: ['sec-templates', 'sec-decorations', 'sec-materials', 'sec-sun', 'sec-shots']
    },
    toolbarHide: ['tool-resize', 'tool-pencil', 'tool-measure', 'grid-wrap', 'layer-wrap'],
    modeToolbarHide: {},
    modeToolbarShow: {},
    menuHidden: ['btn-cmd', 'btn-fbx', 'btn-cut-menu', 'btn-assembly-menu', 'btn-drc', 'btn-learn-menu', 'file-import-label', 'btn-vr', 'btn-ar', 'btn-ar-assembly'],
    hideEls: ['btn-group', 'btn-connect'],
    tplOrder: ['kitchen', 'wardrobe', 'case', 'bedroom', 'desk', 'shelves', 'decor', 'seating', 'other']
  },
  // Dom / domownik — urządzanie wnętrz: przykłady, kolory, meble, dekoracje, prezentacja.
  dom: {
    id: 'dom',
    icon: '🏡',
    nameKey: 'profile.dom',
    descKey: 'profile.dom.desc',
    startMode: 'furniture',
    modes: ['furniture', 'presentation'],
    advanced: false,
    commandLine: false,
    kitchenCard: true,
    wardrobeCard: true,
    sections: {},
    toolbarHide: ['tool-resize', 'tool-pencil', 'tool-measure', 'grid-wrap', 'layer-wrap', 'assist-wrap', 'btn-edges', 'btn-bw', 'btn-xray', 'render-wrap', 'btn-cinema', 'btn-shot-png'],
    modeToolbarHide: {},
    modeToolbarShow: {},
    menuHidden: ['btn-bom', 'btn-shop', 'btn-price-list-menu', 'btn-fbx', 'file-import-label', 'btn-cut-menu', 'btn-assembly-menu', 'btn-cmd', 'btn-drc', 'btn-vr', 'btn-ar', 'btn-ar-assembly', 'btn-learn-menu'],
    hideEls: ['btn-group', 'btn-connect'],
    tplOrder: ['bedroom', 'case', 'shelves', 'desk', 'seating', 'decor', 'wardrobe', 'kitchen', 'other']
  },
  // Architekt / projektant — rzut 2D, pokoje, warstwy, widoki, DXF, BOM.
  architekt: {
    id: 'architekt',
    icon: '📐',
    nameKey: 'profile.architekt',
    descKey: 'profile.architekt.desc',
    startMode: 'plan',
    modes: ['plan', 'furniture', 'presentation'],
    advanced: true,
    commandLine: true,
    kitchenCard: false,
    wardrobeCard: false,
    sections: {},
    toolbarHide: [],
    modeToolbarHide: {},
    modeToolbarShow: {
      // Warstwy przydają się też w Rzucie i w Pokoju.
      plan: ['layer-wrap'],
      furniture: ['layer-wrap']
    },
    menuHidden: ['btn-cut-menu', 'btn-assembly-menu', 'btn-price-list-menu', 'btn-fbx', 'btn-drc', 'btn-learn-menu', 'btn-vr', 'btn-ar', 'btn-ar-assembly'],
    hideEls: [],
    tplOrder: ['wardrobe', 'kitchen', 'case', 'desk', 'shelves', 'bedroom', 'seating', 'decor', 'other']
  }
};

export function getProfile(id) {
  return PROFILES[id] || PROFILES.stolarz;
}

export function loadProfile() {
  try {
    const s = localStorage.getItem('stolarz_profile');
    if (s && PROFILES[s]) return s;
  } catch (e) {}
  return 'stolarz';
}

export function saveProfile(id) {
  const pid = PROFILES[id] ? id : 'stolarz';
  try { localStorage.setItem('stolarz_profile', pid); } catch (e) {}
  return pid;
}

export function currentProfileId() {
  if (typeof document !== 'undefined' && document.body && document.body.dataset && document.body.dataset.profile && PROFILES[document.body.dataset.profile]) {
    return document.body.dataset.profile;
  }
  return loadProfile();
}

export function currentProfile() {
  return getProfile(currentProfileId());
}
