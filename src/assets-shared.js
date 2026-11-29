// Общая для браузера и Node нормализация материалов моделей: одинаковые свойства → одинаковые пакеты и запекание.
export function normalizeModelMaterial(mat, id, mm) {
  const meta = (mm || []).find(m => m.name === mat.name);
  mat.userData = { albedoLin: meta ? meta.albedo : [.5, .5, .5], modelPart: true };
  if (meta && meta.alpha === 'MASK') mat.userData.alpha = { glb: `assets/models/${id}.glb`, mat: mat.name };
  return mat;
}
