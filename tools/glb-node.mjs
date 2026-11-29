// Чтение моделей GLB в Node для экспорта сцены (без картинок): та же геометрия и порядок, что даёт GLTFLoader в браузере.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { normalizeModelMaterial } from '../src/assets-shared.js';

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function readGlb(file) {
  const b = fs.readFileSync(file); let o = 12; let json, bin;
  while (o < b.length) { const len = b.readUInt32LE(o), type = b.readUInt32LE(o + 4); const chunk = b.subarray(o + 8, o + 8 + len); if (type === 0x4E4F534A) json = JSON.parse(chunk.toString('utf8')); else if (type === 0x004E4942) bin = chunk; o += 8 + len; }
  return { json, bin };
}
function accessor(g, bin, i) {
  const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = COMP[a.componentType], n = SIZE[a.type];
  const off = (v.byteOffset || 0) + (a.byteOffset || 0), stride = v.byteStride || 0;
  if (stride && stride !== n * T.BYTES_PER_ELEMENT) throw new Error('interleaved не поддержан');
  const copy = Buffer.from(bin.subarray(off, off + a.count * n * T.BYTES_PER_ELEMENT));
  return new THREE.BufferAttribute(new T(copy.buffer, copy.byteOffset, a.count * n), n, !!a.normalized);
}

export function loadModelsNode(root, meta) {
  const models = {};
  for (const id of Object.keys(meta)) {
    const { json: g, bin } = readGlb(path.join(root, 'assets/models', id + '.glb'));
    const parts = [];
    const visit = (ni) => {
      const node = g.nodes[ni];
      if (node.mesh !== undefined) for (const p of g.meshes[node.mesh].primitives) {
        const geo = new THREE.BufferGeometry();
        const map = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', TEXCOORD_1: 'uv1' };
        for (const [k, name] of Object.entries(map)) if (p.attributes[k] !== undefined) geo.setAttribute(name, accessor(g, bin, p.attributes[k]));
        if (p.indices !== undefined) geo.setIndex(accessor(g, bin, p.indices));
        const gm = g.materials[p.material] || {}, pbr = gm.pbrMetallicRoughness || {};
        const f = pbr.baseColorFactor || [1, 1, 1, 1];
        const mat = new THREE.MeshStandardMaterial({ name: gm.name || '', color: new THREE.Color().setRGB(f[0], f[1], f[2], THREE.LinearSRGBColorSpace), roughness: pbr.roughnessFactor ?? 1, metalness: pbr.metallicFactor ?? 1, side: gm.doubleSided ? THREE.DoubleSide : THREE.FrontSide });
        if (pbr.baseColorTexture) mat.map = new THREE.Texture();
        if (gm.alphaMode === 'MASK') mat.alphaTest = gm.alphaCutoff ?? .5;
        if (gm.alphaMode === 'BLEND') { mat.transparent = true; mat.depthWrite = false; }
        mat.name = gm.name || '';
        parts.push({ geometry: geo, material: normalizeModelMaterial(mat, id, meta[id].materials) });
      }
      (node.children || []).forEach(visit);
    };
    (g.scenes[g.scene || 0].nodes).forEach(visit);
    models[id] = { parts, meta: meta[id] };
  }
  return models;
}
