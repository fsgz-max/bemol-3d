# Подготовка CC0-ассетов Poly Haven для сайта (запуск: blender -b --factory-startup -P tools/prep_assets.py -- <assets-src> <assets>)
#  • текстуры: цвет × затенение (AO) → WebP 1024², для тонируемых — в оттенки серого; средний цвет для запекания
#  • модели: упрощение до бюджета, развёртка под запечённый свет (второй UV), текстуры 512² WebP, GLB, превью
import bpy, bmesh, json, math, os, sys, glob
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
ONLY = set(argv[2].split(',')) if len(argv) > 2 else set()
os.makedirs(os.path.join(OUT, 'tex'), exist_ok=True); os.makedirs(os.path.join(OUT, 'models'), exist_ok=True)
PREV = os.path.join(os.path.dirname(OUT), 'assets-src', 'previews'); os.makedirs(PREV, exist_ok=True)

def srgb_to_lin(x): return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)

# ---------------- текстуры ----------------
TEX = {  # id: (gray — тонируется цветом материала, сила AO)
    'herringbone_parquet': (False, .8), 'sapele_veneer': (False, .5), 'japanese_cedar_planks': (False, .9),
    'wood_floor_deck': (False, .9), 'rectangular_paving': (False, .9), 'leafy_grass': (False, .7),
    'long_white_tiles': (True, 1.0), 'velour_velvet': (True, .8, 512),
    'beige_wall_001': (True, .6), 'poly_wool_herringbone': (True, .9, 512), 'large_grey_tiles': (True, 1.0),
    'rough_linen': (True, .8, 512), 'dark_wooden_planks': (False, .9),
}
def load_px(path):
    im = bpy.data.images.load(path); im.colorspace_settings.name = 'Non-Color'
    w, h = im.size; a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4); bpy.data.images.remove(im); return a

def save_webp(px, path, quality=82, alpha=False):
    h, w = px.shape[:2]
    im = bpy.data.images.new('o', w, h, alpha=alpha, float_buffer=False); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(px.astype(np.float32).ravel()); im.filepath_raw = path; im.file_format = 'WEBP'
    try: im.save(filepath=path, quality=quality)
    except TypeError: im.save()
    bpy.data.images.remove(im)

tex_meta = {}
mp = os.path.join(OUT, 'tex', 'meta.json')
if os.path.exists(mp): tex_meta = json.load(open(mp))
for tid, spec in TEX.items():
    gray, ao_k = spec[0], spec[1]; tsize = spec[2] if len(spec) > 2 else 1024
    if ONLY and not ONLY & {'tex', tid}: continue
    d = os.path.join(SRC, 'tex', tid); meta = json.load(open(os.path.join(d, 'meta.json')))
    c = load_px(os.path.join(d, 'diffuse.jpg'))
    if os.path.exists(os.path.join(d, 'ao.jpg')):
        ao = load_px(os.path.join(d, 'ao.jpg'))[..., :1]
        c[..., :3] *= (1 - ao_k) + ao_k * ao
    if gray:
        lum = (c[..., :3] * np.array([.2126, .7152, .0722], np.float32)).sum(-1, keepdims=True)
        lum = lum / max(1e-4, float(lum.mean())) * .78
        c[..., :3] = np.clip(lum, 0, 1)
    c[..., 3] = 1
    if c.shape[0] != tsize or c.shape[1] != tsize:  # к квадрату степени двойки средствами Blender
        h0, w0 = c.shape[:2]; tmp = bpy.data.images.new('r', w0, h0, alpha=True, float_buffer=True)
        tmp.pixels.foreach_set(c.astype(np.float32).ravel()); tmp.scale(tsize, tsize)
        c = np.array(tmp.pixels[:], np.float32).reshape(tsize, tsize, 4); bpy.data.images.remove(tmp)
    save_webp(c, os.path.join(OUT, 'tex', tid + '.webp'))
    mean = srgb_to_lin(c[..., :3]).reshape(-1, 3).mean(0).tolist()
    dims = meta.get('dims') or [1000, 1000]
    tex_meta[tid] = {'size': [dims[0] / 1000, dims[1] / 1000], 'mean': mean, 'gray': gray, 'source': meta['source'], 'license': 'CC0'}
    print('[tex]', tid, flush=True)
json.dump(tex_meta, open(mp, 'w'), indent=1)

# ---------------- модели ----------------
MODELS = {
    # id: {объект: доля после упрощения, '*': для остальных, 'drop': [материалы], 'tex': размер текстур}
    'potted_plant_01': {'potted_plant_01_leaves': .075, 'potted_plant_01_pebbles': .02, 'potted_plant_01_stem': .35, '*': .45},
    'potted_plant_02': {'potted_plant_02_leaves': .6, 'potted_plant_02_dirt': .015, '*': .45},
    'potted_plant_04': {'*': .5},
    'croissant': {'*': .6},
    'carrot_cake': {'*': .15},
    'wall_clock': {'*': 1, 'drop': ['wall_clock_glass']},
    'wicker_basket_01': {'*': .15},
    'bar_chair_round_01': {'*': .2},
    'ceramic_vase_01': {'*': .3},
    # кресла, подушки, фонарь, лампа, доска; 'nodes' — оставить только эти объекты, 'opaque' — материалы без прозрачности (заменяются на сайте)
    'modern_arm_chair_01': {'*': .45},
    'mid_century_lounge_chair': {'*': .6},
    'throw_pillows_01': {'*': .35, 'nodes': ['throw_pillows_01_pillow01']},
    'street_lamp_01': {'*': .12, 'street_lamp_01_glass': 1, 'opaque': ['street_lamp_01_glass']},
    'desk_lamp_arm_01': {'*': .14},
    'standing_chalkboard_01': {'*': .6},
}
mmeta_path = os.path.join(OUT, 'models', 'meta.json')
model_meta = json.load(open(mmeta_path)) if os.path.exists(mmeta_path) else {}

def render_preview(obj, path):
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'
    sc.render.resolution_x = sc.render.resolution_y = 360; sc.render.film_transparent = False
    cam_data = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cam_data); sc.collection.objects.link(cam); sc.camera = cam
    dims = obj.dimensions; r = max(dims) * 1.6
    cam.location = (r * .9, -r * 1.1, dims.z * .5 + r * .6)
    from mathutils import Vector
    d = Vector((0, 0, dims.z * .45)) - cam.location; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam_data.lens = 45
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)

for mid, cfg in MODELS.items():
    if ONLY and not ONLY & {'models', mid}: continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    src = glob.glob(os.path.join(SRC, 'models', mid, '*.gltf'))[0]
    src_alpha = {m.get('name'): m.get('alphaMode', 'OPAQUE') for m in json.load(open(src)).get('materials', [])}
    bpy.ops.import_scene.gltf(filepath=src)
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if cfg.get('nodes'):
        for o in [o for o in objs if o.name not in cfg['nodes']]: bpy.data.objects.remove(o, do_unlink=True)
        objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in [o for o in bpy.context.scene.objects if o.type != 'MESH']:
        for c in o.children: c.parent = None
    # убрать лишние материалы (стекло часов)
    for o in objs:
        drop = cfg.get('drop', [])
        if drop:
            bm = bmesh.new(); bm.from_mesh(o.data)
            idx = [i for i, m in enumerate(o.data.materials) if m and m.name in drop]
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in idx], context='FACES')
            bm.to_mesh(o.data); bm.free()
    # упрощение
    for o in objs:
        k = cfg.get(o.name, cfg.get('*', 1))
        if k < .999:
            m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = k; m.use_collapse_triangulate = True
            bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='dec')
    # склеить в один объект, перенести начало координат в центр дна
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objs) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; me = ob.data
    xs = [v.co for v in me.vertices]
    mn = [min(v[i] for v in xs) for i in range(3)]; mx = [max(v[i] for v in xs) for i in range(3)]
    off = ((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, mn[2])
    for v in me.vertices: v.co.x -= off[0]; v.co.y -= off[1]; v.co.z -= off[2]
    # второй UV: развёртка без наложений для запечённого света
    while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[-1])
    me.uv_layers[0].name = 'UVMap'
    lm = me.uv_layers.new(name='lm'); me.uv_layers.active = lm
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.01, area_weight=.0, scale_to_bounds=False)
    # плотная упаковка островов: иначе в квадрате 0..1 много пустоты, и модель занимает лишнее место в атласе запечённого света
    try: bpy.ops.uv.pack_islands(rotate=True, margin=.004, shape_method='CONCAVE')
    except TypeError: bpy.ops.uv.pack_islands(rotate=True, margin=.004)
    bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers.active = me.uv_layers['UVMap']
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    # материалы: только цвет (+ альфа), текстуры уменьшить
    mats = []
    for mat in me.materials:
        nt = mat.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        base_link = bsdf.inputs['Base Color'].links; img_node = base_link[0].from_node if base_link else None
        while img_node is not None and img_node.type != 'TEX_IMAGE':
            ins = [l.from_node for i in img_node.inputs for l in i.links]; img_node = ins[0] if ins else None
        rough = bsdf.inputs['Roughness'].default_value
        rl = bsdf.inputs['Roughness'].links
        if rl:
            rn = rl[0].from_node
            while rn is not None and rn.type != 'TEX_IMAGE':
                ins = [l.from_node for i in rn.inputs for l in i.links]; rn = ins[0] if ins else None
            if rn is not None and rn.image:
                rp = np.array(rn.image.pixels[:], np.float32).reshape(-1, 4); rough = float(rp[:, 1].mean())
        alpha_mode = 'MASK' if src_alpha.get(mat.name.split('.')[0], 'OPAQUE') != 'OPAQUE' and mat.name.split('.')[0] not in cfg.get('opaque', []) else 'OPAQUE'
        for l in list(bsdf.inputs['Alpha'].links): nt.links.remove(l)
        bsdf.inputs['Alpha'].default_value = 1.0
        size = cfg.get('tex', 512); mean = [.5, .5, .5]
        for n in list(nt.nodes):
            if n not in (bsdf, img_node) and n.type not in ('OUTPUT_MATERIAL', 'UVMAP', 'TEX_COORD', 'MAPPING', 'MATH'): nt.nodes.remove(n)
        if img_node and img_node.image:
            im = img_node.image
            if max(im.size) > size: im.scale(size, size)
            px = np.array(im.pixels[:], np.float32).reshape(-1, 4)
            w = px[:, 3:4] if alpha_mode == 'MASK' else np.ones_like(px[:, 3:4])
            mean = (srgb_to_lin(px[:, :3]) * w).sum(0) / max(1e-4, float(w.sum())); mean = mean.tolist()
            nt.links.new(img_node.outputs['Color'], bsdf.inputs['Base Color'])
            if alpha_mode == 'MASK':  # экспортёр распознаёт «альфа > 0,5» как MASK с порогом
                gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = .5
                nt.links.new(img_node.outputs['Alpha'], gt.inputs[0]); nt.links.new(gt.outputs[0], bsdf.inputs['Alpha'])
        bsdf.inputs['Roughness'].default_value = float(rough); bsdf.inputs['Metallic'].default_value = 0
        for k in ('Specular IOR Level',):
            if k in bsdf.inputs: bsdf.inputs[k].default_value = .5
        if 'IOR' in bsdf.inputs: bsdf.inputs['IOR'].default_value = 1.5
        try: mat.surface_render_method = 'DITHERED'
        except Exception: pass
        mats.append({'name': mat.name, 'alpha': alpha_mode, 'albedo': mean, 'roughness': float(rough)})
    me.calc_loop_triangles(); tris = len(me.loop_triangles)
    out = os.path.join(OUT, 'models', mid + '.glb')
    kw = dict(filepath=out, export_format='GLB', use_selection=True, export_texcoords=True, export_normals=True, export_tangents=False,
              export_materials='EXPORT', export_image_format='WEBP', export_apply=True, export_yup=True, export_extras=False,
              export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_morph=False)
    for extra in (('export_image_quality', 80), ('export_vertex_color', 'NONE'), ('export_colors', False)):
        try:
            bpy.ops.export_scene.gltf.get_rna_type().properties[extra[0]]; kw[extra[0]] = extra[1]
        except KeyError: pass
    bpy.ops.export_scene.gltf(**kw)
    d = ob.dimensions
    model_meta[mid] = {'tris': tris, 'size': [d.x, d.z, d.y], 'materials': mats, 'source': f'https://polyhaven.com/a/{mid}', 'license': 'CC0'}
    render_preview(ob, os.path.join(PREV, mid + '.png'))
    print('[model]', mid, 'tris', tris, 'kb', os.path.getsize(out) // 1024, flush=True)
json.dump(model_meta, open(mmeta_path, 'w'), indent=1)
print('[prep] done')
