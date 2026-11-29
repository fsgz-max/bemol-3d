// Загрузка CC0-ассетов в браузере: фото-текстуры (WebP) и модели (GLB).
// На GitHub Pages — отдельными файлами (параллельно, с кэшем), в автономном HTML — встроены (window.__ASSETS__).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import texMeta from '../assets/tex/meta.json' with { type: 'json' };
import modelMeta from '../assets/models/meta.json' with { type: 'json' };
import { normalizeModelMaterial } from './assets-shared.js';

export const assetUrl = (p) => (window.__ASSETS__ && window.__ASSETS__[p]) || ('assets/' + p);

// до трёх попыток: мобильный интернет иногда обрывает один из параллельных запросов
export async function retry(fn, n = 3) { for (let i = 0; ; i++) { try { return await fn(); } catch (e) { if (i >= n - 1) throw e; await new Promise(r => setTimeout(r, 500 * (i + 1))); } } }
function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => rej(new Error('не загрузилась текстура ' + src)); im.src = src; });
}
function downscale(img, size) {
  const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(img, 0, 0, size, size); return c;
}

export async function loadAssets({ mobile = false, onProgress } = {}) {
  const texIds = Object.keys(texMeta), modelIds = Object.keys(modelMeta);
  const total = texIds.length + modelIds.length; let done = 0;
  const tick = (what) => onProgress?.(++done / total, what);
  const images = {}, models = {};
  const loader = new GLTFLoader();
  await Promise.all([
    ...texIds.map(async id => { const im = await retry(() => loadImage(assetUrl(`tex/${id}.webp`))); images[id] = mobile && im.width > 512 ? downscale(im, 512) : im; tick(id); }),
    ...modelIds.map(async id => {
      const buf = await retry(async () => { const r = await fetch(assetUrl(`models/${id}.glb`)); if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); });
      const gltf = await loader.parseAsync(buf, '');
      const parts = []; gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(o => { if (o.isMesh) parts.push({ geometry: o.geometry, material: normalizeModelMaterial(o.material, id, modelMeta[id].materials) }); });
      models[id] = { parts, meta: modelMeta[id] }; tick(id);
    }),
  ]);
  return { images, models };
}
