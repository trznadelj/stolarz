'use strict';
// Render offline (fotorealizm) przez Blendera (Cycles) — moduł serwera Node.
// Bez zależności natywnych: spawnuje `blender -b` z generowanym skryptem Pythona.
// Gdy Blender nie jest zainstalowany, zwraca czytelny błąd (nie rzuca nieprzewidzianie).

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

// Domyślne ustawienia post-processingu (sensowne dla mebli: delikatne DOF, AgX, lekka winieta).
const DEFAULT_POST = {
  dof: { enabled: true, aperture: 4 },
  tonemap: 'AgX', // 'AgX' | 'Filmic' | 'ACES'
  exposure: 0, // EV (-5..5)
  contrast: 0, // -1..1
  saturation: 1, // 0..2
  vignette: 0.2 // 0..1
};

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function normalizeTonemap(v) {
  const s = String(v == null ? '' : v).trim().toLowerCase();
  if (s === 'aces') return 'ACES';
  if (s === 'filmic') return 'Filmic';
  if (s === 'agx') return 'AgX';
  return DEFAULT_POST.tonemap;
}

// Normalizuje opcje post-processingu do bezpiecznych wartości (z domyślnymi).
// Akceptuje { dof: { enabled, aperture, focusDistance? }, tonemap, exposure, contrast, saturation, vignette }.
// Kierunek światła (wektor promieni w koordynatach Blendera, Z w górę) -> kąt Eulera XYZ
// dla lampy SUN (lampa świeci wzdłuż lokalnego -Z). Zwraca [rx, 0, rz].
function lightEulerForDirection(dx, dy, dz) {
  const len = Math.hypot(dx, dy, dz) || 1;
  const x = dx / len, y = dy / len, z = dz / len;
  const c = Math.max(-1, Math.min(1, -z));
  const s = Math.hypot(x, y);
  const rx = Math.atan2(s, c);
  const rz = Math.atan2(-x, y);
  return [rx, 0, rz];
}

// Domyślne światło dzienne wnętrza: słońce z góry przez okno w ścianie +Y,
// promienie skierowane w dół i do wnętrza pokoju (-Y, lekko -X).
const SUN_DIRECTION = [-0.25, -0.7, -0.67];

function normalizePost(post) {
  const p = (post && typeof post === 'object') ? post : {};
  const d = (p.dof && typeof p.dof === 'object') ? p.dof : {};
  const dofEnabled = typeof p.dof === 'boolean' ? p.dof : (typeof d.enabled === 'boolean' ? d.enabled : DEFAULT_POST.dof.enabled);
  const out = {
    dof: {
      enabled: dofEnabled,
      aperture: clampNum(d.aperture != null ? d.aperture : p.aperture, 0.7, 64, DEFAULT_POST.dof.aperture)
    },
    tonemap: normalizeTonemap(p.tonemap != null ? p.tonemap : p.toneMapping),
    exposure: clampNum(p.exposure, -5, 5, DEFAULT_POST.exposure),
    contrast: clampNum(p.contrast, -1, 1, DEFAULT_POST.contrast),
    saturation: clampNum(p.saturation, 0, 2, DEFAULT_POST.saturation),
    vignette: clampNum(p.vignette, 0, 1, DEFAULT_POST.vignette)
  };
  const fd = clampNum(d.focusDistance != null ? d.focusDistance : p.focusDistance, 0, 1000, 0);
  if (fd > 0) out.dof.focusDistance = fd;
  return out;
}

// Skrypt Pythona: ekspozycja + krzywa ACES (przybliżenie filmowe Narkowicza) w kompozytorze.
// Blender 4.x nie ma natywnego ACES w swoim OCIO — liczymy krzywą na liniowym obrazie
// przed view transform 'Standard' (enkodowanie sRGB).
const PY_ACES = [
  'def add_aces(tree, src):',
  '    sep = tree.nodes.new("CompositorNodeSeparateColor")',
  '    comb = tree.nodes.new("CompositorNodeCombineColor")',
  '    tree.links.new(src, sep.inputs["Image"])',
  '    for ch in ("Red", "Green", "Blue"):',
  '        x = sep.outputs[ch]',
  '        x2 = tree.nodes.new("CompositorNodeMath"); x2.operation = "MULTIPLY"',
  '        tree.links.new(x, x2.inputs[0]); tree.links.new(x, x2.inputs[1])',
  '        t1 = tree.nodes.new("CompositorNodeMath"); t1.operation = "MULTIPLY"; t1.inputs[1].default_value = 2.51',
  '        tree.links.new(x2.outputs[0], t1.inputs[0])',
  '        t2 = tree.nodes.new("CompositorNodeMath"); t2.operation = "MULTIPLY"; t2.inputs[1].default_value = 0.03',
  '        tree.links.new(x, t2.inputs[0])',
  '        num = tree.nodes.new("CompositorNodeMath"); num.operation = "ADD"',
  '        tree.links.new(t1.outputs[0], num.inputs[0]); tree.links.new(t2.outputs[0], num.inputs[1])',
  '        t3 = tree.nodes.new("CompositorNodeMath"); t3.operation = "MULTIPLY"; t3.inputs[1].default_value = 2.43',
  '        tree.links.new(x2.outputs[0], t3.inputs[0])',
  '        t4 = tree.nodes.new("CompositorNodeMath"); t4.operation = "MULTIPLY"; t4.inputs[1].default_value = 0.59',
  '        tree.links.new(x, t4.inputs[0])',
  '        e1 = tree.nodes.new("CompositorNodeMath"); e1.operation = "ADD"',
  '        tree.links.new(t3.outputs[0], e1.inputs[0]); tree.links.new(t4.outputs[0], e1.inputs[1])',
  '        e2 = tree.nodes.new("CompositorNodeMath"); e2.operation = "ADD"; e2.inputs[1].default_value = 0.14',
  '        tree.links.new(e1.outputs[0], e2.inputs[0])',
  '        r = tree.nodes.new("CompositorNodeMath"); r.operation = "DIVIDE"; r.use_clamp = True',
  '        tree.links.new(num.outputs[0], r.inputs[0]); tree.links.new(e2.outputs[0], r.inputs[1])',
  '        tree.links.new(r.outputs[0], comb.inputs[ch])',
  '    return comb.outputs["Image"]'
];

// Kontrast wokół ciemnego punktu odniesienia (0.05 — wnętrza nie wpadają w czerń) na liniowym obrazie;
// dół przycięty do 0, góra bez zmian (HDR).
const PY_CONTRAST = [
  'def add_contrast(tree, src, amount):',
  '    gain = 1.0 + amount',
  '    pivot = 0.05',
  '    sep = tree.nodes.new("CompositorNodeSeparateColor")',
  '    comb = tree.nodes.new("CompositorNodeCombineColor")',
  '    tree.links.new(src, sep.inputs["Image"])',
  '    for ch in ("Red", "Green", "Blue"):',
  '        x = sep.outputs[ch]',
  '        sub = tree.nodes.new("CompositorNodeMath"); sub.operation = "SUBTRACT"; sub.inputs[1].default_value = pivot',
  '        tree.links.new(x, sub.inputs[0])',
  '        mul = tree.nodes.new("CompositorNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = gain',
  '        tree.links.new(sub.outputs[0], mul.inputs[0])',
  '        add = tree.nodes.new("CompositorNodeMath"); add.operation = "ADD"; add.inputs[1].default_value = pivot',
  '        tree.links.new(mul.outputs[0], add.inputs[0])',
  '        low = tree.nodes.new("CompositorNodeMath"); low.operation = "MAXIMUM"; low.inputs[1].default_value = 0.0',
  '        tree.links.new(add.outputs[0], low.inputs[0])',
  '        tree.links.new(low.outputs[0], comb.inputs[ch])',
  '    return comb.outputs["Image"]'
];

// Generuje skrypt Pythona dla Blendera: kamera, światło (area + sun), materiały PBR,
// wczytanie GLB/GLTF i render do PNG. Parametry konfigurowalne przez `opts`.
// Post-processing: `opts.post` (DOF, tonemapping, ekspozycja, kontrast, nasycenie, winieta).
function buildBlenderScript(opts) {
  const o = opts || {};
  const input = String(o.input || '');
  const output = String(o.output || '');
  const width = Math.max(1, Math.round(Number(o.width) || 1920));
  const height = Math.max(1, Math.round(Number(o.height) || 1080));
  const samples = Number(o.samples) || 256;
  const camera = o.camera || { x: 0, y: -2.2, z: 1.4, target: [0, 0, 0.9] };
  const cam = camera;
  const cx = Number(cam.x) || 0, cy = Number(cam.y) || -2.2, cz = Number(cam.z) || 1.4;
  const tx = (cam.target && cam.target[0]) || 0, ty = (cam.target && cam.target[1]) || 0, tz = (cam.target && cam.target[2]) || 0.9;
  const post = normalizePost(o.post);
  const sunEuler = lightEulerForDirection(SUN_DIRECTION[0], SUN_DIRECTION[1], SUN_DIRECTION[2]);

  const lines = [
    'import bpy',
    'import sys',
    'import os',
    '# --- ustawienia renderera (Cycles, CPU/GPU auto) ---',
    'scene = bpy.context.scene',
    "scene.render.engine = 'CYCLES'",
    'scene.cycles.samples = ' + Math.max(1, Math.round(samples)),
    "scene.cycles.device = 'GPU' if bpy.app.build_options.cycles else 'CPU'",
    'scene.render.resolution_x = ' + width,
    'scene.render.resolution_y = ' + height,
    'scene.render.film_transparent = False',
    '# --- oczyszczenie sceny ---',
    'for o in list(bpy.data.objects):',
    '    bpy.data.objects.remove(o, do_unlink=True)',
    '# --- światło dzienne: słońce z góry przez okno (+Y) + miękkie wypełnienie w pokoju ---',
    'sun_data = bpy.data.lights.new(name="Sun", type="SUN")',
    'sun_data.energy = 3.0',
    'sun_data.angle = 0.09',
    'sun = bpy.data.objects.new(name="Sun", object_data=sun_data)',
    'bpy.context.collection.objects.link(sun)',
    'sun.location = (1.5, 3.0, 2.8)',
    'sun.rotation_euler = (' + sunEuler[0] + ', ' + sunEuler[1] + ', ' + sunEuler[2] + ')',
    'area_data = bpy.data.lights.new(name="WindowArea", type="AREA")',
    'area_data.energy = 120',
    'area_data.size = 3.0',
    'area = bpy.data.objects.new(name="WindowArea", object_data=area_data)',
    'bpy.context.collection.objects.link(area)',
    '# miękkie wypełnienie wewnątrz pokoju (pod sufitem), świeci w dół (lokalne -Z)',
    'area.location = (0.0, 0.6, 2.4)',
    'area.rotation_euler = (0.0, 0.0, 0.0)',
    '# --- wczytanie modelu (GLB/GLTF/FBX) ---',
  ];
  const ext = path.extname(input).toLowerCase();
  const importLine = (() => {
    if (ext === '.glb' || ext === '.gltf') {
      return 'bpy.ops.import_scene.gltf(filepath=' + JSON.stringify(input.replace(/\\/g, '/')) + ')';
    }
    if (ext === '.fbx') {
      return 'bpy.ops.import_scene.fbx(filepath=' + JSON.stringify(input.replace(/\\/g, '/')) + ')';
    }
    return 'bpy.ops.import_scene.obj(filepath=' + JSON.stringify(input.replace(/\\/g, '/')) + ')';
  })();
  lines.push(importLine);
  lines.push(
    '# --- kamera (z głębią ostrości / DOF) ---',
    'cam_data = bpy.data.cameras.new(name="Cam")',
    'cam_data.lens = 35',
    'cam_data.dof.use_dof = ' + (post.dof.enabled ? 'True' : 'False'),
    'cam_data.dof.aperture_fstop = ' + post.dof.aperture,
    'cam_data.dof.aperture_blades = 7',
    'cam = bpy.data.objects.new(name="Cam", object_data=cam_data)',
    'bpy.context.collection.objects.link(cam)',
    'cam.location = (' + cx + ', ' + cy + ', ' + cz + ')',
    'bpy.context.scene.camera = cam',
    'look_at = bpy.data.objects.new(name="Empty_Target", object_data=None)',
    'bpy.context.collection.objects.link(look_at)',
    'look_at.location = (' + tx + ', ' + ty + ', ' + tz + ')',
    post.dof.focusDistance
      ? 'cam_data.dof.focus_distance = ' + post.dof.focusDistance
      : 'cam_data.dof.focus_object = look_at',
    '# kierunek patrzenia: ręczne obrócenie kamery na cel (pewniejsze niż constraint w headless)',
    'cam.rotation_euler = (look_at.location - cam.location).to_track_quat("-Z", "Y").to_euler()',
    '# --- tonemapping / korekcja koloru ---',
    post.tonemap === 'ACES'
      ? "scene.view_settings.view_transform = 'Standard'"
      : "scene.view_settings.view_transform = '" + post.tonemap + "'",
    'scene.view_settings.exposure = 0.0',
    'scene.render.use_compositing = True'
  );

  const needsComp = post.tonemap === 'ACES' || post.exposure !== 0 || post.contrast !== 0 || post.saturation !== 1 || post.vignette > 0;
  if (needsComp) {
    lines.push('# --- post-process (kompozytor) ---');
    lines.push('scene.use_nodes = True');
    lines.push('tree = scene.node_tree');
    lines.push('tree.nodes.clear()');
    lines.push('rl = tree.nodes.new("CompositorNodeRLayers")');
    lines.push('last = rl.outputs["Image"]');

    if (post.exposure !== 0) {
      lines.push('n_exp = tree.nodes.new("CompositorNodeExposure")');
      lines.push('n_exp.inputs["Exposure"].default_value = ' + post.exposure);
      lines.push('tree.links.new(last, n_exp.inputs["Image"])');
      lines.push('last = n_exp.outputs["Image"]');
    }
    if (post.tonemap === 'ACES') {
      lines.push(...PY_ACES);
      lines.push('last = add_aces(tree, last)');
    }
    if (post.contrast !== 0) {
      lines.push(...PY_CONTRAST);
      lines.push('last = add_contrast(tree, last, ' + post.contrast + ')');
    }
    if (post.saturation !== 1) {
      lines.push('n_hs = tree.nodes.new("CompositorNodeHueSat")');
      lines.push('n_hs.inputs["Hue"].default_value = 0.5');
      lines.push('n_hs.inputs["Saturation"].default_value = ' + post.saturation);
      lines.push('n_hs.inputs["Value"].default_value = 1.0');
      lines.push('tree.links.new(last, n_hs.inputs["Image"])');
      lines.push('last = n_hs.outputs["Image"]');
    }
    if (post.vignette > 0) {
      // Elipsa wpisana w kadr (ułamki szerokości i wysokości osobno) — rogi poza elipsą,
      // środek krawędzi jeszcze w środku; rozmycie wygładza przejście.
      const wfrac = 1.08;
      const hfrac = 1.08;
      const blurPx = Math.max(2, Math.round(0.06 * Math.min(width, height)));
      lines.push('n_em = tree.nodes.new("CompositorNodeEllipseMask")');
      lines.push('n_em.x = 0.5; n_em.y = 0.5');
      lines.push('n_em.mask_width = ' + wfrac + '; n_em.mask_height = ' + hfrac);
      lines.push('n_bl = tree.nodes.new("CompositorNodeBlur")');
      lines.push('n_bl.filter_type = "GAUSS"');
      lines.push('n_bl.use_relative = False');
      lines.push('n_bl.size_x = ' + blurPx + '; n_bl.size_y = ' + blurPx);
      lines.push('tree.links.new(n_em.outputs["Mask"], n_bl.inputs["Image"])');
      lines.push('n_inv = tree.nodes.new("CompositorNodeMath"); n_inv.operation = "SUBTRACT"');
      lines.push('n_inv.inputs[0].default_value = 1.0');
      lines.push('tree.links.new(n_bl.outputs["Image"], n_inv.inputs[1])');
      lines.push('n_fac = tree.nodes.new("CompositorNodeMath"); n_fac.operation = "MULTIPLY"');
      lines.push('n_fac.inputs[1].default_value = ' + post.vignette);
      lines.push('tree.links.new(n_inv.outputs[0], n_fac.inputs[0])');
      lines.push('n_mix = tree.nodes.new("CompositorNodeMixRGB"); n_mix.blend_type = "MIX"');
      lines.push('n_mix.inputs[2].default_value = (0.0, 0.0, 0.0, 1.0)');
      lines.push('tree.links.new(last, n_mix.inputs[1])');
      lines.push('tree.links.new(n_fac.outputs[0], n_mix.inputs[0])');
      lines.push('last = n_mix.outputs["Image"]');
    }
    lines.push('comp = tree.nodes.new("CompositorNodeComposite")');
    lines.push('tree.links.new(last, comp.inputs["Image"])');
  }

  lines.push(
    '# --- zapis renderu ---',
    'scene.render.filepath = ' + JSON.stringify(output.replace(/\\/g, '/')),
    "scene.render.image_settings.file_format = 'PNG'",
    'bpy.ops.render.render(write_still=True)',
    'print("STOLARZ_RENDER_OK")'
  );
  return lines.join('\n') + '\n';
}

// Buduje pełne polecenie uruchomienia Blendera (headless).
function buildBlenderCommand(blenderBin, opts) {
  const o = opts || {};
  const scriptPath = o.scriptPath || '';
  const args = ['-b', '--factory-startup', '-P', scriptPath];
  if (o.debug) args.push('--debug-python');
  return { bin: blenderBin, args };
}

// Renderuje model w Blenderze (headless). Zwraca Promise<{ ok, output?, message?, code? }>.
// Resolve (nie reject) w przypadku braku Blendera — zwraca ok:false z czytelnym komunikatem.
function findOnPath(names) {
  const dirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      try { if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate; } catch (e) {}
    }
  }
  return null;
}

function findBlenderInstall() {
  if (process.platform === 'win32') {
    const bases = [
      process.env.ProgramFiles || 'C:\\Program Files',
      process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
    ];
    for (const base of bases) {
      const root = path.join(base, 'Blender Foundation');
      let entries = [];
      try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch (e) { continue; }
      const versions = entries
        .filter((d) => d.isDirectory() && /^Blender\s+/i.test(d.name))
        .map((d) => d.name)
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
      for (const name of versions) {
        const exe = path.join(root, name, 'blender.exe');
        if (fs.existsSync(exe)) return exe;
      }
    }
  } else if (process.platform === 'darwin') {
    const app = '/Applications/Blender.app/Contents/MacOS/Blender';
    if (fs.existsSync(app)) return app;
  }
  return null;
}

function resolveBlenderBin(explicit) {
  if (explicit) return explicit;
  if (process.env.BLENDER_PATH) return process.env.BLENDER_PATH;
  if (process.env.BLENDER_BIN) return process.env.BLENDER_BIN;
  const names = process.platform === 'win32' ? ['blender.exe', 'blender'] : ['blender'];
  const fromPath = findOnPath(names);
  if (fromPath) return fromPath;
  const installed = findBlenderInstall();
  if (installed) return installed;
  return 'blender';
}

function renderWithBlender(opts) {
  const o = opts || {};
  const blenderBin = resolveBlenderBin(o.blenderBin);
  const input = String(o.input || '');
  const output = String(o.output || path.join(os.tmpdir(), 'stolarz_render_' + Date.now() + '.png'));
  if (!input) return Promise.resolve({ ok: false, message: 'Brak pliku wejściowego (GLB/GLTF).' });
  if (!fs.existsSync(input)) return Promise.resolve({ ok: false, message: 'Plik wejściowy nie istnieje: ' + input });

  const script = buildBlenderScript(Object.assign({}, o, { input, output }));
  const tmp = path.join(os.tmpdir(), 'stolarz_blender_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.py');
  try { fs.writeFileSync(tmp, script, 'utf8'); } catch (e) { return Promise.resolve({ ok: false, message: 'Nie można zapisać skryptu: ' + e.message }); }

  return new Promise((resolve) => {
    const { bin, args } = buildBlenderCommand(blenderBin, { scriptPath: tmp, debug: o.debug });
    let child;
    try {
      child = spawn(bin, args, { windowsHide: true });
    } catch (e) {
      cleanup();
      return resolve({ ok: false, message: 'Nie można uruchomić Blendera (' + bin + '): ' + e.message });
    }
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill(); } catch (e) {}
    }, Number(o.timeoutMs) || 900000);

    const finish = (result) => {
      clearTimeout(timer);
      cleanup();
      resolve(result);
    };
    const cleanup = () => { try { fs.unlinkSync(tmp); } catch (e) {} };

    child.on('error', (err) => {
      if (err && err.code === 'ENOENT') finish({ ok: false, message: 'Blender nie jest zainstalowany (nie znaleziono: ' + bin + '). Zainstaluj Blendera i dodaj do PATH lub ustaw BLENDER_PATH.' });
      else finish({ ok: false, message: 'Błąd uruchomienia Blendera: ' + (err && err.message ? err.message : err) });
    });
    child.on('close', (code) => {
      if (timedOut) return finish({ ok: false, message: 'Render przekroczył limit czasu.' });
      if (code === 0 && fs.existsSync(output)) return finish({ ok: true, output, message: 'Render zakończony.' });
      return finish({ ok: false, code, message: 'Blender zakończył się z kodem ' + code + (stderr ? ': ' + stderr.slice(-400) : '') });
    });
    if (child.stderr) child.stderr.on('data', (d) => { stderr += String(d); if (stderr.length > 4000) stderr = stderr.slice(-4000); });
  });
}

module.exports = { buildBlenderScript, buildBlenderCommand, renderWithBlender, resolveBlenderBin, normalizePost, lightEulerForDirection, SUN_DIRECTION, DEFAULT_POST };
