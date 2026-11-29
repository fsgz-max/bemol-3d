// Общая сборка сцены для браузера и для экспорта в Blender.
import { makeTextures } from './textures.js';
import { makeMaterials } from './materials.js';
import { buildModel } from './model.js';
import { colliders } from './builders.js';

/** @param assets {images, models} — фото-текстуры и модели (в Node — только модели) */
export function assemble(assets = { images: {}, models: {} }) {
  const T = makeTextures(assets.images);
  const { M, G, pic, plain } = makeMaterials(T);
  for (const [k, m] of Object.entries(M)) m.name = k;
  for (const [k, m] of Object.entries(G)) m.name = 'glow_' + k;
  const model = buildModel({ M, G, pic, plain, T, assets });
  // корни пакетов: неподвижное здание, переключаемые группы, двери (поворачиваются) и парк отдельно
  const roots = [model.B, model.roofGroup, model.curtainOpen, model.curtainClosed, model.quietCafe, model.quietTrain, ...model.doors.map(d => d.group), model.P];
  const isBaked = (root, mat) => root !== model.P && !mat.userData.noBake;
  return { T, M, G, model, roots, isBaked, colliders };
}
