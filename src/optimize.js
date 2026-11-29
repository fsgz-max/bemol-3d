// Оптимизация сцены: вместо ~1350 отдельных объектов (≈2600 вызовов отрисовки на кадр)
// сливаем всё неподвижное в пакеты «группа × материал». Одинаковые материалы склеиваются,
// однотонные — в один материал с цветом в вершинах. Скрытые грани (низ предметов на полу) убираются.
// Результат детерминирован: Node (экспорт для запекания) и браузер получают одинаковые пакеты.
import * as THREE from 'three';

const q = (v) => Math.round(v * 1e4);

function isPlain(m) {
  return m.type === 'MeshStandardMaterial' && !m.map && !m.emissiveMap && m.emissive.getHex() === 0 &&
    !m.transparent && m.side === THREE.FrontSide && !m.userData.noBake && !m.userData.glow;
}
function matKey(m) {
  if (m.userData.glow) return 'id:' + m.uuid;
  const p = [m.type, m.color.getHexString(), m.map ? m.map.uuid : '', m.emissive ? m.emissive.getHexString() : '', m.emissiveIntensity,
    m.emissiveMap ? m.emissiveMap.uuid : '', m.roughness, m.metalness, m.transparent, m.opacity, m.side, m.depthWrite,
    m.sheen ?? '', m.sheenColor ? m.sheenColor.getHexString() : '', JSON.stringify(m.userData)];
  return p.join('|');
}

/**
 * @param {THREE.Object3D[]} roots  корни пакетов (здание, переключаемые группы, парк)
 * @param {(root:THREE.Object3D, mat:THREE.Material)=>boolean} isBaked  получает ли пакет запечённый свет
 * @param {{charts?:boolean}} opts  charts — посчитать карты развёртки (нужно только экспорту)
 */
export function optimize(roots, isBaked, opts = {}) {
  const rootSet = new Set(roots);
  const batches = new Map();
  const vcMats = new Map(); // общие материалы с цветом в вершинах
  const dedupe = new Map();
  const tmpN = new THREE.Matrix3(), v = new THREE.Vector3(), n = new THREE.Vector3();
  const rootInv = new Map();
  roots.forEach(r => { r.updateWorldMatrix(true, true); rootInv.set(r, new THREE.Matrix4().copy(r.matrixWorld).invert()); });

  const meshes = [];
  for (const r of roots) r.traverse(o => {
    if (!o.isMesh) return;
    let p = o.parent; while (p && !rootSet.has(p)) p = p.parent;
    if (p === r) meshes.push([o, r]); // объект принадлежит ближайшему корню
  });

  for (const [o, root] of meshes) {
    const geo = o.geometry;
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, uvc = geo.attributes.uv1 || uv;
    const wholeChart = !!geo.attributes.uv1; // модели: второй UV уже разложен Blender'ом без наложений — одна карта на экземпляр
    const nonIndexed = !geo.index;
    const idx = geo.index ? geo.index.array : null;
    const triCount = (idx ? idx.length : pos.count) / 3;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const groups = Array.isArray(o.material) && geo.groups.length ? geo.groups : [{ start: 0, count: triCount * 3, materialIndex: 0 }];
    const mat4 = new THREE.Matrix4().multiplyMatrices(rootInv.get(root), o.matrixWorld);
    tmpN.getNormalMatrix(mat4);
    // мировые (в системе корня) позиции и нормали один раз на меш
    const P = new Float32Array(pos.count * 3), N = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat4); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
      n.fromBufferAttribute(nor, i).applyMatrix3(tmpN).normalize(); N[i * 3] = n.x; N[i * 3 + 1] = n.y; N[i * 3 + 2] = n.z;
    }
    for (const g of groups) {
      let srcMat = mats[g.materialIndex ?? 0]; if (!srcMat) continue;
      const dk = matKey(srcMat); if (!dedupe.has(dk)) dedupe.set(dk, srcMat); srcMat = dedupe.get(dk);
      const baked = isBaked(root, srcMat);
      let mat = srcMat, vcol = null;
      if (isPlain(srcMat)) {
        const k = `vc|${srcMat.roughness}|${srcMat.metalness}`;
        if (!vcMats.has(k)) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: srcMat.roughness, metalness: srcMat.metalness }); m.name = `vc_r${srcMat.roughness}_m${srcMat.metalness}`; vcMats.set(k, m); }
        mat = vcMats.get(k); vcol = srcMat.color;
      }
      const key = `${root.name}|${mat.uuid}|${o.castShadow ? 1 : 0}|${baked ? 1 : 0}`;
      if (!batches.has(key)) batches.set(key, { root, material: mat, baked, castShadow: o.castShadow, parts: [], name: `${root.name}/${mat.name || mat.type}` });
      // треугольники группы, без скрытых граней на уровне пола
      const tris = [];
      const s = g.start / 3, e = Math.min(triCount, (g.start + g.count) / 3);
      for (let t = s; t < e; t++) {
        const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
        const ny = (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) / 3;
        const maxY = Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]);
        if (ny < -0.99 && maxY < 0.01) continue; // низ предмета, стоящего на полу/земле
        tris.push(a, b, c);
      }
      if (!tris.length) continue;
      const remap = new Int32Array(pos.count).fill(-1); const used = [];
      for (let i = 0; i < tris.length; i++) { const k = tris[i]; if (remap[k] < 0) { remap[k] = used.length; used.push(k); } tris[i] = remap[k]; }
      const vc = used.length;
      let part = { lm: srcMat.userData.lm ?? 1, whole: wholeChart, P: new Float32Array(vc * 3), N: new Float32Array(vc * 3), UV: new Float32Array(vc * 2), CUV: opts.charts ? new Float32Array(vc * 2) : null, C: vcol ? new Float32Array(vc * 3) : null, I: tris, nonIndexed };
      used.forEach((k, i) => {
        part.P.set(P.subarray(k * 3, k * 3 + 3), i * 3); part.N.set(N.subarray(k * 3, k * 3 + 3), i * 3);
        part.UV[i * 2] = uv ? uv.getX(k) : 0; part.UV[i * 2 + 1] = uv ? uv.getY(k) : 0;
        if (part.CUV) { part.CUV[i * 2] = uvc ? uvc.getX(k) : 0; part.CUV[i * 2 + 1] = uvc ? uvc.getY(k) : 0; }
        if (vcol) { part.C[i * 3] = vcol.r; part.C[i * 3 + 1] = vcol.g; part.C[i * 3 + 2] = vcol.b; }
      });
      if (srcMat.userData.worldUV) part = worldUV(part, srcMat.userData.worldUV, srcMat.userData.uvRot);
      batches.get(key).parts.push(part);
    }
  }

  // сборка пакетов
  const out = [];
  for (const b of batches.values()) {
    let vc = 0, ic = 0; b.parts.forEach(p => { vc += p.P.length / 3; ic += p.I.length; });
    const P = new Float32Array(vc * 3), N = new Float32Array(vc * 3), UV = new Float32Array(vc * 2), C = b.parts[0].C ? new Float32Array(vc * 3) : null, CUV = opts.charts ? new Float32Array(vc * 2) : null;
    const I = vc > 65535 ? new Uint32Array(ic) : new Uint16Array(ic);
    let vo = 0, io = 0; const partRanges = [];
    for (const p of b.parts) {
      const pv = p.P.length / 3;
      P.set(p.P, vo * 3); N.set(p.N, vo * 3); UV.set(p.UV, vo * 2); if (C) C.set(p.C, vo * 3); if (CUV) CUV.set(p.CUV, vo * 2);
      for (let i = 0; i < p.I.length; i++) I[io + i] = p.I[i] + vo;
      partRanges.push({ v0: vo, vc: pv, i0: io, ic: p.I.length, nonIndexed: p.nonIndexed, dups: p.DUP || null, whole: !!p.whole, lm: p.lm ?? 1 });
      vo += pv; io += p.I.length;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    if (C) geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
    if (CUV) geo.setAttribute('uvc', new THREE.BufferAttribute(CUV, 2));
    geo.setIndex(new THREE.BufferAttribute(I, 1));
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    const m = new THREE.Mesh(geo, b.material); m.name = b.name;
    m.castShadow = b.castShadow; m.receiveShadow = true;
    m.userData.baked = b.baked;
    out.push({ mesh: m, root: b.root, baked: b.baked, name: b.name, partRanges: opts.charts ? partRanges : null });
    b.parts = null;
  }
  // убрать исходные меши и пустые группы, добавить пакеты
  for (const [o] of meshes) o.removeFromParent();
  for (const r of roots) {
    const empty = []; r.traverse(o => { if (o !== r && !o.isMesh && o.type === 'Group' && !rootSet.has(o) && !hasContent(o)) empty.push(o); });
    empty.forEach(o => o.removeFromParent());
  }
  out.forEach(b => b.root.add(b.mesh));
  return out;
}
// Проекция фото-текстуры по мировым координатам: ось выбирается по нормали треугольника;
// где соседние треугольники проецируются по разным осям, вершина дублируется (без растяжек).
function worldUV(part, [tw, th], rot) {
  const { P, N, I } = part, vc = P.length / 3;
  const axisV = new Int8Array(vc).fill(-1), dup = new Map(), extra = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const e1x = P[b * 3] - P[a * 3], e1y = P[b * 3 + 1] - P[a * 3 + 1], e1z = P[b * 3 + 2] - P[a * 3 + 2];
    const e2x = P[c * 3] - P[a * 3], e2y = P[c * 3 + 1] - P[a * 3 + 1], e2z = P[c * 3 + 2] - P[a * 3 + 2];
    let nx = Math.abs(e1y * e2z - e1z * e2y), ny = Math.abs(e1z * e2x - e1x * e2z), nz = Math.abs(e1x * e2y - e1y * e2x);
    if (nx + ny + nz < 1e-12) { nx = Math.abs(N[a * 3]); ny = Math.abs(N[a * 3 + 1]); nz = Math.abs(N[a * 3 + 2]); }
    const ax = ny >= nx && ny >= nz ? 1 : nx >= nz ? 0 : 2;
    for (let k = 0; k < 3; k++) {
      const v = I[t + k];
      if (axisV[v] === -1) axisV[v] = ax;
      else if (axisV[v] !== ax) { const key = v * 3 + ax; if (!dup.has(key)) { dup.set(key, vc + extra.length); extra.push([v, ax]); } I[t + k] = dup.get(key); }
    }
  }
  const n = vc + extra.length, src = (i) => i < vc ? i : extra[i - vc][0], axis = (i) => i < vc ? axisV[i] : extra[i - vc][1];
  const out = { lm: part.lm, whole: part.whole, P: new Float32Array(n * 3), N: new Float32Array(n * 3), UV: new Float32Array(n * 2), CUV: part.CUV ? new Float32Array(n * 2) : null, C: part.C ? new Float32Array(n * 3) : null, I, nonIndexed: part.nonIndexed, DUP: extra.map(([s], i) => [vc + i, s]) };
  for (let i = 0; i < n; i++) {
    const s = src(i); out.P.set(P.subarray(s * 3, s * 3 + 3), i * 3); out.N.set(N.subarray(s * 3, s * 3 + 3), i * 3);
    if (out.CUV) out.CUV.set(part.CUV.subarray(s * 2, s * 2 + 2), i * 2); if (out.C) out.C.set(part.C.subarray(s * 3, s * 3 + 3), i * 3);
    const x = P[s * 3], y = P[s * 3 + 1], z = P[s * 3 + 2], a = axis(i) < 0 ? 1 : axis(i);
    let u = a === 0 ? z : x, w = a === 1 ? z : y;
    if (rot) [u, w] = [w, u];
    out.UV[i * 2] = u / tw; out.UV[i * 2 + 1] = w / th;
  }
  return out;
}
function hasContent(o) { let c = false; o.traverse(x => { if (x !== o && (x.isMesh || x.isCSS2DObject || x.isLight)) c = true; }); return c; }
