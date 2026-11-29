# Обработка запечённых карт: подавление «светлячков» и шума внутри каждой карты развёртки,
# масштаб яркости, sRGB, WebP. Можно запускать отдельно, без повторного запекания:
#   blender -b --factory-startup -P bake/post.py -- day eve
import bpy, json, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
WORK, OUT = os.path.join(HERE, 'work'), os.path.join(HERE, 'out')
_ids = None

def ids_map():
    global _ids
    if _ids is None:
        charts = json.load(open(os.path.join(WORK, 'charts.json')))
        S = charts['size']; _ids = np.full((S, S), -1, dtype=np.int32)
        for i, (x, y, w, h) in enumerate(charts['rects']): _ids[y:y + h, x:x + w] = i
    return _ids

def chart_blur(a, radius, sigma, skip_center=False):
    ids = ids_map(); acc = np.zeros_like(a); wsum = np.zeros(a.shape[:2], dtype=np.float32)
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            if skip_center and dx == 0 and dy == 0: continue
            w = math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma))
            same = (np.roll(ids, (dy, dx), axis=(0, 1)) == ids).astype(np.float32) * w
            acc += np.roll(a, (dy, dx), axis=(0, 1)) * same[..., None]; wsum += same
    return acc / np.maximum(wsum, 1e-6)[..., None]

LUM = np.array([.2126, .7152, .0722], dtype=np.float32)
def denoise(a, strength=1.0):
    a = a.astype(np.float32)
    # 1) светлячки: пиксель заметно ярче соседей (без него самого) заменяем их средним; несколько проходов съедают пятна 2–3 px
    for it in range(4):
        mean = chart_blur(a, 2, 1.5, skip_center=True)
        L, M = (a * LUM).sum(-1), (mean * LUM).sum(-1)
        bad = L > 1.6 * M + 2e-3
        a[bad] = mean[bad]
    # 2) мягкое сглаживание внутри карты
    return chart_blur(a, 3, 1.4 * strength)

def srgb(x):
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(np.maximum(x, 0), 1 / 2.4) - 0.055)

def process(mode, strength=1.0):
    raw = np.load(os.path.join(WORK, 'raw-%s.npy' % mode)).astype(np.float32)
    S = raw.shape[0]; ids = ids_map()
    a = denoise(raw, strength)
    lum = (a * LUM).sum(-1)[ids >= 0]
    scale = float(np.percentile(lum, 99.6)) / 0.9 if lum.size else 1.0
    enc = srgb(np.clip(a / scale, 0, 1))
    img = bpy.data.images.new('lm_' + mode, S, S, alpha=False, float_buffer=False)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(np.concatenate([enc, np.ones((S, S, 1), np.float32)], -1).ravel())
    path = os.path.join(OUT, 'lightmap-%s.webp' % mode)
    img.filepath_raw = path; img.file_format = 'WEBP'
    try: img.save(filepath=path, quality=88)
    except TypeError: img.save()
    if S > 2048:  # облегчённая версия для телефонов
        img.scale(2048, 2048); pm = os.path.join(OUT, 'lightmap-%s-m.webp' % mode); img.filepath_raw = pm
        try: img.save(filepath=pm, quality=86)
        except TypeError: img.save()
    mp = os.path.join(OUT, 'lightmaps.json'); meta = json.load(open(mp)) if os.path.exists(mp) else {}
    meta['size'] = S; meta.setdefault(mode, {}); meta[mode]['scale'] = scale * math.pi
    json.dump(meta, open(mp, 'w'), indent=1)
    print('[post]', mode, 'scale', scale, '→', path, flush=True)

if __name__ == '__main__' and '--' in sys.argv:
    for m in sys.argv[sys.argv.index('--') + 1:]:
        process(m, 1.4 if m == 'eve' else 1.0)
