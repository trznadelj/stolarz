import * as store from './store.js';
import * as scene from './scene.js';
import * as interaction from './interaction.js';
import * as i18n from './i18n.js';
import * as hints from './hints.js';
import { nlHelpHTML } from './help-nl.js'; // S710: komendy nl w Pomocy
const $ = store.$;

// S283: przeniesione 1:1 z public/app.js — pomoc (showHelp), parseKV, przelaczniki UI (kierunek ruchu, widok, siatka, warstwy), tf i stripQuotesLocal.

export function showHelp() {
  const gloss = ['eccentric', 'confirmat', 'gola', 'push', 'hdf', 'panelT', 'edging', 'grain', 'drc', 'bom', 'guide'].map((k) => '<div class="help-row">• ' + i18n.t('glossary.' + k) + '</div>').join('');
  const controlsHtml = '<div id="help-controls" class="help-controls"><p><b>' + i18n.t('sec.controls') + ':</b></p><p>' + i18n.t('hint.controls') + '</p><p>' + i18n.t('hint.joints') + '</p><p>' + i18n.t('hint.grain') + '</p></div>'; // S649: Sterowanie przeniesione z lewego panelu do Pomocy
  $('help-content').innerHTML =
    controlsHtml +
    nlHelpHTML() + // S710: lista komend naturalnego języka (nl)
    hints.animationsHTML() +
    '<div id="help-glossary"><p><b>' + i18n.t('help.glossaryTitle') + ':</b></p>' + gloss + '</div>' +
    '<p><b>Tryby pracy (zakładki u góry):</b> Konstrukcja / Ustawianie / Prezentacja / Rzut — Rzut to pełnoekranowy plan 2D (ściany, drzwi, schody, nazwy pomieszczeń; kółko = zoom, środkowy przycisk = przesuń).</p>' +
    '<p><b>Skróty klawiszowe:</b> <code>1</code> Rzut · <code>2</code> Konstrukcja · <code>3</code> Ustawianie · <code>4</code> Prezentacja · <code>K</code> krawędzie · <code>C</code> kolizje · <code>G</code> linia pomocnicza (prowadnica, Mebel) — linia w odstępie od krawędzi, <code>Shift+G</code> siatka (cykl) · <code>F</code> offset obrysu płyty (Mebel/Pokój), <code>Shift+F</code> kadruj · <code>H</code> tryb kinowy (prezentacja) · <code>R</code> obrót · <code>Ctrl+K</code> linia komend · <code>Ctrl+Z/Y</code> cofnij/ponów · <code>Ctrl+S</code> zapisz · <code>Esc</code> zamknij okno / wyjdź z trybu kinowego · <code>Del</code> usuń · spacja podskok kamery, W/A/S/D/Q/E sterowanie kamerą.</p>' +
    '<p><b>Pasek kontekstowy:</b> po zaznaczeniu elementu nad nim pojawia się mały pasek: duplikuj, obróć 90°, na podłogę, usuń. W Kontroli projektu kliknięcie błędu wybiera i pokazuje element; w Ustawianiu najechanie na mebel delikatnie podświetla całą grupę.</p>' +
    '<p><b>Plik → Lista części (BOM):</b> marża % i VAT %, przycisk Oferta (gotowa do druku wycena), Rozkrój płyt, CSV; w menu Plik „Przywróć szkic” odzyskuje ostatnią autozapisaną wersję.</p>' +
    '<p><b>Commands (English):</b></p>' +
    '<div class="help-row"><code>panel</code> <code>door</code> <code>drawer</code> <code>frame</code> — add element</div>' +
    '<div class="help-row"><code>confirmat</code> <code>eccentric</code> — add connector</div>' +
    '<div class="help-row"><code>cabinet</code> <code>wardrobe</code> <code>shelf</code> <code>chest</code> — add template</div>' +
    '<div class="help-row"><code>move [x] [y] [z]</code> — move selected (mm, relative)</div>' +
    '<div class="help-row"><code>pos [x] [y] [z]</code> — set absolute position (mm)</div>' +
    '<div class="help-row"><code>floor</code> — move selected (or group) down to the floor</div>' +
    '<div class="help-row"><code>size|dim [w] [h] [t]</code> — resize selected</div>' +
    '<div class="help-row"><code>rotate [x|y|z] [deg]</code> — rotate 90° or set absolute angle</div>' +
    '<div class="help-row"><code>material &lt;id&gt;</code> / <code>mats</code> — set / list materials</div>' +
    '<div class="help-row"><code>edge [top|bottom|left|right|all] [on|off]</code> — edge banding</div>' +
    '<div class="help-row"><code>name &lt;text&gt;</code> — rename selected</div>' +
    '<div class="help-row"><code>select [next|prev|&lt;typ&gt; [n]|&lt;nazwa&gt;]</code>, <code>none</code> — select element</div>' +
    '<div class="help-row"><code>info</code> — selected properties; <code>ls [typ]</code> — element list</div>' +
    '<div class="help-row"><code>find &lt;tekst&gt;</code> / <code>find type &lt;typ&gt;</code> — select all matching elements/groups (multi-select)</div>' +
    '<div class="help-row"><code>array &lt;n&gt; &lt;x|y|z&gt; &lt;step&gt;</code> — repeat selection, e.g. <code>array 4 y 180</code></div>' +
    '<div class="help-row"><code>mirror [x|z]</code> — mirror selected/group</div>' +
    '<div class="help-row"><code>copy</code> / <code>paste</code> — clipboard; <code>undo</code> / <code>redo</code></div>' +
    '<div class="help-row"><code>tpl &lt;kind&gt; [key=value ...]</code> — add template with params, e.g. <code>tpl szafka width=900</code></div>' +
    '<div class="help-row"><code>set [key=value ...]</code> — change params of selected assembly live</div>' +
    '<div class="help-row"><code>ungroup</code> / <code>explode</code> — ungroup / detach assembly</div>' +
    '<div class="help-row"><code>add [shelf|drawer|door|divider]</code> — add part to selected assembly</div>' +
    '<div class="help-row"><code>view [persp|iso|top|left|front|side|quad]</code>, <code>render</code> — view / render mode</div>' +
    '<div class="help-row"><code>frame</code> — fit camera to room / scene</div>' +
    '<div class="help-row"><code>bom</code> <code>offer</code> <code>cut</code> <code>drc</code> — BOM / quotation / cut plan / DRC check</div>' +
    '<div class="help-row"><code>detail</code> — szczegóły mebla (podgląd 3D, rozkład, łączniki, x-ray, wymiary, wiercenia)</div>' +
    '<div class="help-row"><code>tool [move|resize|pencil|measure|guide|offset]</code> - active tool (pencil = draw a rectangle or polygon panel on a face, measure = Metr, guide = Linia pomocnicza (prowadnica), offset = Offset obrysu płyty (F))</div>' +
    '<div class="help-row"><code>nl &quot;przestaw szafkę pod okno&quot;</code>, <code>nl &quot;dodaj szafkę 80x220x60&quot;</code> — natural language (rules + AI assistant from menu)</div>' +
    '<div class="help-row"><code>turn [x|y|z] [deg]</code> — rotate selection/group by deg; <code>focus</code> — zoom to selected; <code>select &lt;mebel&gt;</code> — select furniture/group</div>' +
    '<div class="help-row"><code>llm</code> — status modelu językowego / asystenta AI</div>' +
    '<div class="help-row"><code>axis [free|x|y|z|auto]</code> — move direction lock</div>' +
    '<div class="help-row">Resize: type a number + <code>Enter</code> while dragging to set exact size (Esc cancels)</div>' +
    '<div class="help-row"><code>room [w] [h] [d]</code> — room size; <code>sun [hour] [day]</code>, <code>north &lt;deg&gt;</code></div>' +
    '<div class="help-row"><code>ceiling [on|off] [perimeter|line] [warm|white] [0-100]</code> — ceiling LED cove lighting</div>' +
    '<div class="help-row"><code>up [h]</code> <code>down [h]</code> <code>left [d]</code> <code>right [d]</code> <code>far [d]</code> <code>near [d]</code> — move selected / camera (left/right/far/near względem kierunku patrzenia)</div>' +
    '<div class="help-row"><code>delete</code> / <code>del</code> — delete selected</div>' +
    '<div class="help-row"><code>clone</code> — duplicate selected in place</div>' +
    '<div class="help-row"><code>group</code> — group multi-selected (Ctrl+click)</div>' +
    '<div class="help-row"><code>help</code> — show this help</div>' +
    '<p style="margin-top:10px">Any other input runs as JavaScript. Available: <code>store</code>, <code>scene</code>, <code>templates</code>, <code>bom</code>, <code>api</code>, <code>ui</code>, <code>addElement</code>.</p>';
  $('overlay-help').classList.remove('hidden');
}

export function parseKV(arr) {
  const out = {};
  arr.forEach((a) => {
    const i = a.indexOf('=');
    if (i <= 0) return;
    const k = a.slice(0, i), raw = a.slice(i + 1);
    let v = raw;
    if (/^-?\d+(\.\d+)?$/.test(raw)) v = Number(raw);
    else if (raw === 'true') v = true;
    else if (raw === 'false') v = false;
    out[k] = v;
  });
  return out;
}

export const AXIS_MODES = ['free', 'x', 'y', 'z', 'dominant'];
export const AXIS_ICONS = { free: '✥', dominant: '⇢', x: '↔', y: '↕', z: '⤢' };

// Ustawia kierunek przesuwania (przycisk „Ruch po” jak narzędzia) i podświetla ikonę kierunku.
export function applyAxisLockUI(mode) {
  const m = AXIS_MODES.indexOf(mode) >= 0 ? mode : 'free';
  interaction.setAxisLock(m);
  const b = $('axis-lock');
  if (!b) return m;
  b.dataset.axis = m;
  b.classList.toggle('axis-locked', m !== 'free');
  const ic = $('axis-icon'), lb = $('axis-label');
  if (ic) ic.textContent = AXIS_ICONS[m] || '✥';
  if (lb) lb.textContent = (m === 'x' || m === 'y' || m === 'z') ? m.toUpperCase() : i18n.t('axis.' + m);
  b.title = i18n.t('axis') + ': ' + ((m === 'x' || m === 'y' || m === 'z') ? m.toUpperCase() : i18n.t('axis.' + m)) + ' (kliknij, aby zmienić)';
  const menu = $('axis-menu');
  if (menu) menu.querySelectorAll('button[data-axis]').forEach((x) => x.classList.toggle('active', x.dataset.axis === m));
  return m;
}

// Widok: przycisk z rozwijanym menu w dół (stała, kwadratowa szerokość przycisku).
export const VIEW_ICONS = { persp: '👁', iso: '◩', quad: '⊞', top: '▣', front: '▤', side: '▥' };
export function applyViewUI(mode) {
  const map = { left: 'side' };
  const valid = ['persp', 'iso', 'quad', 'top', 'front', 'side'];
  let m = map[mode] || mode;
  if (valid.indexOf(m) < 0) m = 'persp';
  scene.setView(m);
  const lb = $('view-label');
  if (lb) { lb.textContent = i18n.t('view.' + m); lb.setAttribute('data-i18n', 'view.' + m); }
  const ic = $('view-icon');
  if (ic) ic.textContent = VIEW_ICONS[m] || '👁';
  const vb = $('view-btn');
  if (vb) vb.title = i18n.t('view') + ': ' + i18n.t('view.' + m) + ' (kliknij, aby zmienić)';
  const menu = $('view-select-menu');
  if (menu) menu.querySelectorAll('button[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === m));
  if (scene.updateDimensions) scene.updateDimensions(); // wymiary mebli per widok (izo/góra/przód/bok)
  return m;
}

export function applyGridUI(val) {
  const v = String(val);
  const ok = ['0', '0.1', '1', '10', '100'].indexOf(v) >= 0 ? v : '1';
  store.setGridSize(Number(ok) || 0);
  const lb = $('grid-label');
  if (lb) lb.textContent = ok === '0' ? i18n.t('grid.off') : (ok === '10' ? '1 cm' : (ok === '100' ? '10 cm' : ok + ' mm'));
  const menu = $('grid-menu');
  if (menu) menu.querySelectorAll('button[data-grid]').forEach((b) => b.classList.toggle('active', b.dataset.grid === ok));
  return ok;
}

export function applyLayerUI(val) {
  const m = ['all', 'panels', 'joints'].indexOf(val) >= 0 ? val : 'all';
  store.setLayer(m);
  scene.updateConnectionVisibility();
  const lb = $('layer-label');
  if (lb) lb.textContent = i18n.t('layer.' + m);
  const menu = $('layer-menu');
  if (menu) menu.querySelectorAll('button[data-layer]').forEach((b) => b.classList.toggle('active', b.dataset.layer === m));
  return m;
}

export { tf } from './util.js';

export function stripQuotesLocal(s) {
  return String(s || '').trim().replace(/^["'„“”\s]+|["'„“”\s]+$/g, '');
}
