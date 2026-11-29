// Экспорт сцены для запекания света в Blender.
// 1) собирает ту же сцену, что и браузер (без canvas-текстур), 2) объединяет в пакеты,
// 3) раскладывает развёртку в атлас 2048², 4) пишет bake/work/scene.gltf + lights.json + charts.json
// и bake/out/uv1.bin + bake-meta.json (их сборка встраивает в страницу).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble } from '../src/assemble.js';
import { optimize } from '../src/optimize.js';
import { buildAtlas } from '../src/atlas.js';
import { OX, OZ } from '../src/builders.js';
import { loadModelsNode } from './glb-node.mjs';
import modelMeta from '../assets/models/meta.json' with { type: 'json' };

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const WORK = path.join(ROOT, 'bake/work'), OUT = path.join(ROOT, 'bake/out');
fs.mkdirSync(WORK, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
const ATLAS = Number(process.env.ATLAS || 3072);

const t0 = Date.now();
const S = assemble({ images: {}, models: loadModelsNode(ROOT, modelMeta) });
const batches = optimize(S.roots, S.isBaked, { charts: true });
const baked = batches.filter(b => b.baked);
baked.forEach(b => { const m = b.mesh.material; const model = !!m.userData.albedoLin && !!m.map && !m.userData.worldUV && b.mesh.geometry.attributes.uvc; b.lm = (m.userData.lm ?? 1) * (b.root.name === 'quietTrain' || b.root.name === 'roof' && m.name !== 'ceiling' ? .7 : 1) * (m.userData.modelPart ? .75 : 1); });
const atlas = buildAtlas(baked, { size: ATLAS, pad: ATLAS > 2048 ? 3 : 2 });
console.log(`пакетов: ${batches.length} (запекаемых ${baked.length}), карт: ${atlas.charts}, плотность ${atlas.density.toFixed(1)} тексел/м, заполнение ${(atlas.fill * 100).toFixed(0)}%`);

// uv1 → bin (Uint16, нормированные)
let total = 0; baked.forEach(b => total += b.mesh.geometry.attributes.position.count);
const uvBin = new Uint16Array(total * 2); let o = 0;
baked.forEach((b, i) => { const a = atlas.uv1[i]; for (let k = 0; k < a.length; k++) uvBin[o++] = Math.round(Math.min(1, Math.max(0, a[k])) * 65535); });
fs.writeFileSync(path.join(OUT, 'uv1.bin'), Buffer.from(uvBin.buffer));
fs.writeFileSync(path.join(OUT, 'bake-meta.json'), JSON.stringify({ size: ATLAS, density: atlas.density, batches: baked.map(b => ({ name: b.name, vertices: b.mesh.geometry.attributes.position.count })) }, null, 1));
fs.writeFileSync(path.join(WORK, 'charts.json'), JSON.stringify({ size: ATLAS, pad: atlas.pad, rects: atlas.rects }));

// ---------- glTF для Blender ----------
const bin = []; let binLen = 0; const bufferViews = [], accessors = [], meshes = [], nodes = [], materials = [];
function addView(typed, target) {
  const pad = (4 - (binLen % 4)) % 4; if (pad) { bin.push(Buffer.alloc(pad)); binLen += pad; }
  const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
  bufferViews.push({ buffer: 0, byteOffset: binLen, byteLength: buf.length, ...(target ? { target } : {}) });
  bin.push(buf); binLen += buf.length; return bufferViews.length - 1;
}
function addAccessor(typed, type, compType, count, minmax) {
  accessors.push({ bufferView: addView(typed, type === 'SCALAR' ? 34963 : 34962), componentType: compType, count, type, ...(minmax || {}) });
  return accessors.length - 1;
}
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const variantOf = (root) => root.name;
const uvIndex = new Map(baked.map((b, i) => [b, i]));

batches.forEach((b) => {
  const g = b.mesh.geometry, mat = b.mesh.material, ud = mat.userData || {};
  const P = g.attributes.position.array, n = g.attributes.position.count;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { min[j] = Math.min(min[j], P[i * 3 + j]); max[j] = Math.max(max[j], P[i * 3 + j]); }
  const attrs = { POSITION: addAccessor(new Float32Array(P), 'VEC3', 5126, n, { min, max }), NORMAL: addAccessor(new Float32Array(g.attributes.normal.array), 'VEC3', 5126, n) };
  if (b.baked) {
    const uv = atlas.uv1[uvIndex.get(b)], f = new Float32Array(uv.length);
    for (let i = 0; i < n; i++) { f[i * 2] = uv[i * 2]; f[i * 2 + 1] = 1 - uv[i * 2 + 1]; } // glTF: v сверху вниз
    attrs.TEXCOORD_0 = addAccessor(f, 'VEC2', 5126, n);
  }
  if (g.attributes.color) attrs.COLOR_0 = addAccessor(new Float32Array(g.attributes.color.array), 'VEC3', 5126, n);
  if (ud.alpha) { // листья с альфа-маской: материал-UV для текстуры прозрачности в Blender
    const uv = g.attributes.uv.array, f = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { f[i * 2] = uv[i * 2]; f[i * 2 + 1] = 1 - uv[i * 2 + 1]; }
    attrs[b.baked ? 'TEXCOORD_1' : 'TEXCOORD_0'] = addAccessor(f, 'VEC2', 5126, n);
  }
  const I = g.index.array; const idx = I instanceof Uint32Array ? new Uint32Array(I) : new Uint16Array(I);
  const indices = addAccessor(idx, 'SCALAR', I instanceof Uint32Array ? 5125 : 5123, I.length);
  const base = g.attributes.color ? [1, 1, 1] : ud.albedoLin ? ud.albedoLin : ud.albedo ? lin(ud.albedo) : [mat.color.r, mat.color.g, mat.color.b];
  materials.push({ name: mat.name || 'mat', pbrMetallicRoughness: { baseColorFactor: [...base, 1], metallicFactor: mat.metalness ?? 0, roughnessFactor: mat.roughness ?? 1 }, doubleSided: mat.side === THREE.DoubleSide });
  meshes.push({ name: b.name, primitives: [{ attributes: attrs, indices, material: materials.length - 1 }] });
  const variant = variantOf(b.root);
  const extras = {
    bake: b.baked, variant,
    occlude: !(ud.glass || ud.noOcclude || variant === 'quietTrain' || variant === 'curtainClosed'),
    glass: !!ud.glass,
  };
  if (ud.alpha) { extras.alphaGlb = ud.alpha.glb; extras.alphaMat = ud.alpha.mat; extras.alphaUV = b.baked ? 1 : 0; }
  if (ud.glow) { extras.emissive = [mat.emissive.r, mat.emissive.g, mat.emissive.b]; extras.glowDay = ud.glow.day; extras.glowEve = ud.glow.eve; }
  nodes.push({ name: b.name, mesh: meshes.length - 1, extras });
});
const gltf = {
  asset: { version: '2.0', generator: 'bemol-3d export' },
  scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials, accessors, bufferViews,
  buffers: [{ uri: 'scene.bin', byteLength: binLen }],
};
fs.writeFileSync(path.join(WORK, 'scene.bin'), Buffer.concat(bin));
fs.writeFileSync(path.join(WORK, 'scene.gltf'), JSON.stringify(gltf));

// ---------- источники света (в координатах плана) ----------
const plan = (v) => [v.x + OX, v.y, v.z + OZ];
fs.writeFileSync(path.join(WORK, 'lights.json'), JSON.stringify({
  point: [...S.model.lights, ...S.model.parkLights].map(l => ({ pos: plan(l.pos), color: lin(l.color), eve: l.eve, day: l.day, dist: l.dist, tag: l.tag })),
  sun: { dir: [14, -22, -16], day: { color: lin('#fff1dc'), strength: 2.6 }, eve: { color: lin('#8ea0d0'), strength: .12 } },
  sky: { day: { top: lin('#dfe9f2'), bottom: lin('#5b5040'), strength: 1.1 }, eve: { top: lin('#6f7fa8'), bottom: lin('#5b5040'), strength: .12 } },
}, null, 1));
console.log(`вершин в запекаемых пакетах: ${total}; экспорт за ${((Date.now() - t0) / 1000).toFixed(1)} с → bake/work, bake/out`);
