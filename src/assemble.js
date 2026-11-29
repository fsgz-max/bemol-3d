// Общая сборка сцены для браузера и для экспорта в Blender.
import { makeTextures } from './textures.js';
import { makeMaterials } from './materials.js';
import { buildModel } from './model.js';
import { colliders } from './builders.js';

export function assemble() {
  const T = makeTextures();
  const { M, G, pic, plain } = makeMaterials(T);
  for (const [k, m] of Object.entries(M)) m.name = k;
  for (const [k, m] of Object.entries(G)) m.name = 'glow_' + k;
  const model = buildModel({ M, G, pic, plain, T });
  // корни пакетов: всё неподвижное здание, переключаемые группы и парк отдельно
  const roots = [model.B, model.roofGroup, model.curtainOpen, model.curtainClosed, model.quietCafe, model.quietTrain, model.P];
  const isBaked = (root, mat) => root !== model.P && !mat.userData.noBake;
  return { T, M, G, model, roots, isBaked, colliders };
}
