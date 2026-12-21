import test from 'node:test';
import assert from 'node:assert/strict';
import render from '../../server/render.js';

test('render: buildBlenderScript zawiera Cycles, kamere, swiatlo i import', () => {
  const script = render.buildBlenderScript({ input: 'C:/tmp/model.glb', output: 'C:/tmp/out.png', width: 1280, height: 720, samples: 128 });
  assert.ok(script.includes("scene.render.engine = 'CYCLES'"));
  assert.ok(script.includes('scene.cycles.samples = 128'));
  assert.ok(script.includes('scene.render.resolution_x = 1280'));
  assert.ok(script.includes("import_scene.gltf(filepath="));
  assert.ok(script.includes('type="SUN"'));
  assert.ok(script.includes('type="AREA"'));
  assert.ok(script.includes('bpy.ops.render.render(write_still=True)'));
  assert.ok(script.includes('STOLARZ_RENDER_OK'));
});

test('render: buildBlenderScript wybiera importer wg rozszerzenia', () => {
  assert.ok(render.buildBlenderScript({ input: 'a.fbx', output: 'o.png' }).includes('import_scene.fbx'));
  assert.ok(render.buildBlenderScript({ input: 'a.obj', output: 'o.png' }).includes('import_scene.obj'));
  assert.ok(render.buildBlenderScript({ input: 'a.gltf', output: 'o.png' }).includes('import_scene.gltf'));
});

test('render: buildBlenderCommand buduje headless -b -P', () => {
  const cmd = render.buildBlenderCommand('blender', { scriptPath: 'C:/x/s.py' });
  assert.equal(cmd.bin, 'blender');
  assert.ok(cmd.args.includes('-b'));
  assert.ok(cmd.args.includes('--factory-startup'));
  assert.equal(cmd.args[cmd.args.indexOf('-P') + 1], 'C:/x/s.py');
});

test('render: resolveBlenderBin — jawny bin > BLENDER_PATH z env', () => {
  const prev = process.env.BLENDER_PATH;
  try {
    process.env.BLENDER_PATH = '/custom/blender';
    assert.equal(render.resolveBlenderBin('/explicit/blender'), '/explicit/blender');
    assert.equal(render.resolveBlenderBin(), '/custom/blender');
  } finally {
    if (prev === undefined) delete process.env.BLENDER_PATH; else process.env.BLENDER_PATH = prev;
  }
});

test('render: renderWithBlender zwraca czytelny błąd dla brakującego pliku', async () => {
  const r = await render.renderWithBlender({ input: 'C:/nie_istnieje.glb', output: 'o.png' });
  assert.equal(r.ok, false);
  assert.ok(/nie istnieje|istnieje/.test(r.message));
});

test('render: renderWithBlender zwraca czytelny błąd gdy brak Blendera', async () => {
  // nieistniejący bin → ENOENT
  const r = await render.renderWithBlender({ input: process.cwd() + '/package.json', output: 'o.png', blenderBin: '__nie_ma_takiego_blendera__' });
  assert.equal(r.ok, false);
  assert.ok(/Blender/.test(r.message));
});

test('render: post-process domyslny — AgX, DOF na celu, f/4, winieta', () => {
  const s = render.buildBlenderScript({ input: 'a.glb', output: 'o.png' });
  assert.ok(s.includes("scene.view_settings.view_transform = 'AgX'"));
  assert.ok(s.includes('cam_data.dof.use_dof = True'));
  assert.ok(s.includes('cam_data.dof.aperture_fstop = 4'));
  assert.ok(s.includes('cam_data.dof.focus_object = look_at'));
  assert.ok(s.includes('to_track_quat("-Z", "Y")'));
  assert.ok(s.includes('CompositorNodeEllipseMask'));
  assert.ok(!s.includes('add_aces'));
});

test('render: post-process ACES uzywa Standard + krzywej ACES w kompozytorze', () => {
  const s = render.buildBlenderScript({ input: 'a.glb', output: 'o.png', post: { tonemap: 'aces' } });
  assert.ok(s.includes("scene.view_settings.view_transform = 'Standard'"));
  assert.ok(s.includes('add_aces(tree, last)'));
  assert.ok(s.includes('2.51'));
});

test('render: post-process — DOF off, ekspozycja, kontrast, nasycenie, bez winiety', () => {
  const s = render.buildBlenderScript({ input: 'a.glb', output: 'o.png', post: { dof: { enabled: false, aperture: 8 }, tonemap: 'Filmic', exposure: 0.7, contrast: 0.3, saturation: 1.4, vignette: 0 } });
  assert.ok(s.includes("scene.view_settings.view_transform = 'Filmic'"));
  assert.ok(s.includes('cam_data.dof.use_dof = False'));
  assert.ok(s.includes('cam_data.dof.aperture_fstop = 8'));
  assert.ok(s.includes('CompositorNodeExposure'));
  assert.ok(s.includes('add_contrast(tree, last, 0.3)'));
  assert.ok(s.includes('n_hs.inputs["Saturation"].default_value = 1.4'));
  assert.ok(!s.includes('CompositorNodeEllipseMask'));
});

test('render: post-process neutralny nie tworzy kompozytora', () => {
  const s = render.buildBlenderScript({ input: 'a.glb', output: 'o.png', post: { dof: { enabled: false }, tonemap: 'Filmic', exposure: 0, contrast: 0, saturation: 1, vignette: 0 } });
  assert.ok(!s.includes('scene.use_nodes = True'));
  assert.ok(!s.includes('CompositorNodeRLayers'));
});

test('render: normalizePost — domyslne, klampowanie i focusDistance', () => {
  const d = render.normalizePost();
  assert.deepEqual(d, { dof: { enabled: true, aperture: 4 }, tonemap: 'AgX', exposure: 0, contrast: 0, saturation: 1, vignette: 0.2 });
  const n = render.normalizePost({ dof: { enabled: false, aperture: 999, focusDistance: 3 }, tonemap: 'aces', exposure: 99, contrast: -5, saturation: -2, vignette: 7 });
  assert.equal(n.tonemap, 'ACES');
  assert.equal(n.dof.enabled, false);
  assert.equal(n.dof.aperture, 64);
  assert.equal(n.dof.focusDistance, 3);
  assert.equal(n.exposure, 5);
  assert.equal(n.contrast, -1);
  assert.equal(n.saturation, 0);
  assert.equal(n.vignette, 1);
  const s = render.buildBlenderScript({ input: 'a.glb', output: 'o.png', post: { dof: { enabled: true, focusDistance: 3 } } });
  assert.ok(s.includes('cam_data.dof.focus_distance = 3'));
  assert.ok(!s.includes('cam_data.dof.focus_object = look_at'));
});

test('render: światła — słońce świeci z góry przez okno, wypełnienie w pokoju', () => {
  const s = render.buildBlenderScript({ input: 'a.glb', output: 'o.png' });
  const m = s.match(/sun\.rotation_euler = \(([^)]+)\)/);
  assert.ok(m, 'jest rotacja słońca');
  const [ex, , ez] = m[1].split(',').map(Number);
  // lampa SUN świeci wzdłuż lokalnego -Z po obrocie Eulera XYZ
  const dir = [-Math.sin(ex) * Math.sin(ez), Math.sin(ex) * Math.cos(ez), -Math.cos(ex)];
  assert.ok(dir[2] < -0.5, 'słońce świeci w dół: z=' + dir[2]);
  assert.ok(dir[1] < -0.3, 'słońce wpada od okna (+Y) do wnętrza: y=' + dir[1]);
  assert.ok(s.includes('sun.location = (1.5, 3.0, 2.8)'));
  assert.ok(s.includes('area.location = (0.0, 0.6, 2.4)'));
  assert.ok(s.includes('area.rotation_euler = (0.0, 0.0, 0.0)'));
  assert.ok(!s.includes('area.location = (0, 2.0, 1.8)'));
  const e = render.lightEulerForDirection(0, 0, -1);
  assert.ok(Math.abs(e[0]) < 1e-9);
});
