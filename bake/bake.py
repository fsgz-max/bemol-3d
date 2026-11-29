# Запекание света павильона «Бемоль» в Blender (Cycles), без ручной работы.
# Запуск: blender -b --factory-startup -P bake/bake.py -- --samples-day 256 --samples-eve 512
# Вход:  bake/work/scene.gltf, lights.json, charts.json (их пишет tools/export-scene.mjs)
# Выход: bake/out/lightmap-day.webp, lightmap-eve.webp, lightmaps.json
import bpy, json, math, os, sys, time
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default):
    return type(default)(argv[argv.index(name) + 1]) if name in argv else default
SAMPLES_DAY = arg('--samples-day', 256)
SAMPLES_EVE = arg('--samples-eve', 512)
ONLY = arg('--only', '')          # 'day' или 'eve' — для быстрых проб
HERE = os.path.dirname(os.path.abspath(__file__))
WORK, OUT = os.path.join(HERE, 'work'), os.path.join(HERE, 'out')
os.makedirs(OUT, exist_ok=True)
lights = json.load(open(os.path.join(WORK, 'lights.json')))
charts = json.load(open(os.path.join(WORK, 'charts.json')))
SIZE = charts['size']
t0 = time.time()
def log(*a): print('[bake %5.1fs]' % (time.time() - t0), *a, flush=True)

# ---------- сцена ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(WORK, 'scene.gltf'))
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
for dev_type in ('METAL', 'OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
    try:
        prefs.compute_device_type = dev_type
        prefs.get_devices()
        if any(d.type == dev_type for d in prefs.devices):
            for d in prefs.devices: d.use = True
            scene.cycles.device = 'GPU'
            log('устройство', dev_type, [d.name for d in prefs.devices if d.use])
            break
    except TypeError:
        continue
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 3
scene.cycles.glossy_bounces = 1
scene.cycles.transparent_max_bounces = 4
scene.cycles.sample_clamp_indirect = 2.0

img = bpy.data.images.new('lightmap', SIZE, SIZE, alpha=False, float_buffer=True)
img.colorspace_settings.name = 'Non-Color'

objs = [o for o in scene.objects if o.type == 'MESH']
ROOT3D = os.path.dirname(HERE)
_alpha_cache = {}
def alpha_image(glb, mat_name):  # текстура листьев из GLB модели (там она с альфой)
    key = (glb, mat_name)
    if key in _alpha_cache: return _alpha_cache[key]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT3D, glb))
    img = None
    for m in bpy.data.materials:
        if m.name.startswith(mat_name) and m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == 'TEX_IMAGE' and n.image: img = n.image
    for o in set(bpy.data.objects) - before: bpy.data.objects.remove(o, do_unlink=True)
    _alpha_cache[key] = img; return img
bake_objs, glow_objs = [], []
for o in objs:
    p = lambda k, d=None: o.get(k, d)
    bake, occlude = bool(p('bake', False)), bool(p('occlude', True))
    if not occlude:
        for attr in ('visible_shadow', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_volume_scatter'):
            setattr(o, attr, False)
    if p('glass', False):
        o.hide_render = True
        continue
    me = o.data
    mat = me.materials[0] if me.materials else bpy.data.materials.new('m')
    base = list(mat.diffuse_color)[:3]
    try:
        # importer кладёт baseColorFactor в Principled; читаем оттуда
        bsdf_src = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        base = list(bsdf_src.inputs['Base Color'].default_value)[:3]
        rough = bsdf_src.inputs['Roughness'].default_value
        metal = bsdf_src.inputs['Metallic'].default_value
    except Exception:
        rough, metal = .8, 0.
    m = bpy.data.materials.new(o.name + '_bake')
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (*base, 1)
    bsdf.inputs['Roughness'].default_value = max(rough, .35)   # для лайтмапы важен диффуз, блики убираем
    bsdf.inputs['Metallic'].default_value = metal
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    if len(me.color_attributes):
        ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = me.color_attributes[0].name
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1
        mix.inputs['A'].default_value = (*base, 1)
        nt.links.new(ca.outputs['Color'], mix.inputs['B']); nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    if p('alphaGlb'):
        im = alpha_image(p('alphaGlb'), p('alphaMat'))
        ui = int(p('alphaUV', 1))
        if im is not None and len(me.uv_layers) > ui:
            me.uv_layers[ui].name = 'UVMat'
            at = nt.nodes.new('ShaderNodeTexImage'); at.image = im
            au = nt.nodes.new('ShaderNodeUVMap'); au.uv_map = 'UVMat'
            nt.links.new(au.outputs['UV'], at.inputs['Vector']); nt.links.new(at.outputs['Alpha'], bsdf.inputs['Alpha'])
    if p('emissive') is not None:
        e = list(p('emissive'))
        bsdf.inputs['Emission Color'].default_value = (*e, 1)
        try: m.emission_sampling = 'NONE'   # мелкие светящиеся меши не считаем источниками — их свет дают точечные лампы
        except Exception: pass
        glow_objs.append((o, bsdf, float(p('glowDay', .1)), float(p('glowEve', 1.))))
    if bake:
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img
        if len(me.uv_layers): me.uv_layers[0].name = 'UVMap'
        uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'UVMap'
        nt.links.new(uvn.outputs['UV'], tn.inputs['Vector'])
        nt.nodes.active = tn; tn.select = True
        bake_objs.append(o)
    me.materials.clear(); me.materials.append(m)
log('объектов', len(objs), 'запекаемых', len(bake_objs), 'светящихся', len(glow_objs))
# Blender запекает объекты по одному и каждый раз заново готовит сцену — склеиваем всё обычное в один объект.
# Варианты (стулья тренинга, закрытый занавес) остаются отдельно: у них выключены тени.
normal = [o for o in bake_objs if o.get('occlude', True)]
others = [o for o in bake_objs if not o.get('occlude', True)]
if len(normal) > 1:
    bpy.ops.object.select_all(action='DESELECT')
    for o in normal: o.select_set(True)
    bpy.context.view_layer.objects.active = normal[0]
    bpy.ops.object.join()
    normal = [bpy.context.view_layer.objects.active]
bake_objs = normal + others
log('после склейки объектов для запекания:', len(bake_objs))

# ---------- освещение ----------
def to_bl(v):  # план (x вправо, y вверх, z на юг) → Blender (x, -z, y)
    return Vector((v[0], -v[2], v[1]))
sun_data = bpy.data.lights.new('sun', 'SUN'); sun = bpy.data.objects.new('sun', sun_data); scene.collection.objects.link(sun)
d = to_bl(lights['sun']['dir']).normalized()
sun.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
sun_data.angle = math.radians(1.6)
points = []
for i, L in enumerate(lights['point']):
    ld = bpy.data.lights.new('p%d' % i, 'POINT'); ld.shadow_soft_size = .06; ld.color = L['color']
    lo = bpy.data.objects.new('p%d' % i, ld); lo.location = to_bl(L['pos']); scene.collection.objects.link(lo)
    points.append((ld, L))

world = bpy.data.worlds.new('sky'); scene.world = world; world.use_nodes = True
wn = world.node_tree; wn.nodes.clear()
wout = wn.nodes.new('ShaderNodeOutputWorld'); bg = wn.nodes.new('ShaderNodeBackground')
tc = wn.nodes.new('ShaderNodeTexCoord'); sep = wn.nodes.new('ShaderNodeSeparateXYZ')
mr = wn.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -1; mr.inputs['From Max'].default_value = 1
wmix = wn.nodes.new('ShaderNodeMix'); wmix.data_type = 'RGBA'
wn.links.new(tc.outputs['Generated'], sep.inputs['Vector']); wn.links.new(sep.outputs['Z'], mr.inputs['Value'])
wn.links.new(mr.outputs['Result'], wmix.inputs['Factor']); wn.links.new(wmix.outputs['Result'], bg.inputs['Color'])
wn.links.new(bg.outputs['Background'], wout.inputs['Surface'])

def setup(mode):
    s = lights['sun'][mode]; sun_data.color = s['color']; sun_data.energy = s['strength']
    k = lights['sky'][mode]
    wmix.inputs['A'].default_value = (*k['bottom'], 1); wmix.inputs['B'].default_value = (*k['top'], 1)
    bg.inputs['Strength'].default_value = k['strength'] / math.pi
    for ld, L in points:
        ld.energy = 4 * math.pi * (L[mode])   # кандела (three.js) → ватты Blender
    for o, bsdf, day, eve in glow_objs:
        bsdf.inputs['Emission Strength'].default_value = day if mode == 'day' else eve

# ---------- запекание; обработка — в post.py ----------
sys.path.insert(0, HERE)
import post
bpy.ops.object.select_all(action='DESELECT')
for o in bake_objs: o.select_set(True)
bpy.context.view_layer.objects.active = bake_objs[0]
for mode, samples in (('day', SAMPLES_DAY), ('eve', SAMPLES_EVE)):
    if ONLY and ONLY != mode: continue
    setup(mode)
    scene.cycles.samples = samples
    log('запекаю', mode, samples, 'сэмплов…')
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=charts['pad'], margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES')
    log('готово', mode)
    a = np.array(img.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)[..., :3]
    np.save(os.path.join(WORK, 'raw-%s.npy' % mode), a.astype(np.float16))
    post.process(mode, 1.4 if mode == 'eve' else 1.0)
    log('сохранено', mode)
log('всё')
