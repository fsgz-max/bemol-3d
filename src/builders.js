// Примитивы-конструкторы. Координаты — по планировке 006-П-АР:
// x — с запада на восток 0..15,16 м, z — с севера на юг 0..6,5 м (терраса до 9,58), y — вверх.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const OX = 7.58, OZ = 3.25, H = 3.5;
export const W = (x, y, z) => new THREE.Vector3(x - OX, y, z - OZ);

export const ctx = { B: null, assets: null };  // группа по умолчанию; загруженные модели
export const colliders = [];  // стены и крупная мебель для «Прогулки» и камеры: {x1,x2,z1,z2,y1,y2,door?}
export const addCollider = (x1, x2, z1, z2, y1 = 0, y2 = H, extra) => { const c = { x1: Math.min(x1, x2), x2: Math.max(x1, x2), z1: Math.min(z1, z2), z2: Math.max(z1, z2), y1, y2, ...extra }; colliders.push(c); return c; };

export function mesh(geo, m, x, y, z, parent = ctx.B, shadow = true) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o;
}
export const box = (w, h, d, m, x, y, z, p = ctx.B) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
export const boxE = (x1, x2, y1, y2, z1, z2, m, p = ctx.B) => box(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, p);
export const rbox = (w, h, d, r, m, x, y, z, p = ctx.B, seg = 2) => mesh(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)), m, x, y, z, p);
export const cyl = (rt, rb, h, m, x, y, z, seg = 24, p = ctx.B) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, p);
export const sph = (r, m, x, y, z, p = ctx.B, ws = 16, hs = 10) => mesh(new THREE.SphereGeometry(r, ws, hs), m, x, y, z, p);
export const capsule = (r, len, m, x, y, z, p = ctx.B, rs = 8) => mesh(new THREE.CapsuleGeometry(r, len, 2, Math.min(rs, 8)), m, x, y, z, p);
export const lathe = (pts, m, x, y, z, seg = 32, p = ctx.B) => mesh(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg), m, x, y, z, p);
export const torus = (R, r, m, x, y, z, p = ctx.B, rs = 8, ts = 32) => mesh(new THREE.TorusGeometry(R, r, rs, ts), m, x, y, z, p);
export function plane(w, h, m, x, y, z, ry = 0, rx = 0, p = ctx.B) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.receiveShadow = true; p.add(o); return o;
}
export function floor(x1, x2, z1, z2, m, y = 0.003, p = ctx.B) { return plane(x2 - x1, z2 - z1, m, (x1 + x2) / 2, y, (z1 + z2) / 2, 0, -Math.PI / 2, p); }
export function disc(r, m, x, z, y = 0.006, p = ctx.B, seg = 40) {
  const o = new THREE.Mesh(new THREE.CircleGeometry(r, seg), m); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.receiveShadow = true; p.add(o); return o;
}
// стена с материалами по граням: порядок +x,-x,+y,-y,+z,-z
export function wall(x1, x2, z1, z2, h, mats, y0 = 0, p = ctx.B) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1, h, z2 - z1), mats);
  o.position.set((x1 + x2) / 2, y0 + h / 2, (z1 + z2) / 2); o.castShadow = o.receiveShadow = true; p.add(o);
  addCollider(x1, x2, z1, z2, y0, y0 + h);
  return o;
}
export const faces = (def, { px, nx, pz, nz, py } = {}) => [px || def, nx || def, py || def, def, pz || def, nz || def];

/** Гнутая панель (спинка стула, гнутая фанера): сектор кольца радиуса R, толщиной t, высотой h, раствором A.
 *  Середина дуги — в точке (0, 0, 0) локально, центр кривизны — в −z (к сидящему). */
export function arcSlab(R, t, h, A, m, x, y, z, p = ctx.B, seg = 12) {
  const s = new THREE.Shape(), a0 = -Math.PI / 2 - A / 2, a1 = -Math.PI / 2 + A / 2;
  s.absarc(0, 0, R + t, a0, a1, false); s.absarc(0, 0, R, a1, a0, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: seg });
  g.rotateX(-Math.PI / 2); g.translate(0, 0, -R - t / 2);
  return mesh(g, m, x, y, z, p);
}
/** Плиссированный абажур: усечённый конус со складками */
export function pleatedShade(rTop, rBot, h, m, x, y, z, p = ctx.B, n = 28) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, n * 2, 1, true), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const col = i % (n * 2 + 1), k = col % 2 ? 1.07 : 1;
    pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k);
  }
  g.computeVertexNormals();
  return mesh(g, m, x, y, z, p);
}
/** Модель из библиотеки ассетов (CC0), центр дна в (x, y, z). mats — замена материалов модели по имени на материалы проекта */
export function place(id, x, y, z, ry = 0, s = 1, p = ctx.B, mats = null) {
  const a = ctx.assets?.models?.[id]; if (!a) return null;
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); p.add(g);
  for (const part of a.parts) { const o = new THREE.Mesh(part.geometry, (mats && mats[part.material.name]) || part.material); o.castShadow = o.receiveShadow = true; g.add(o); }
  return g;
}

/** Гнутая трубка: ломаная с плавными загибами радиуса bend (каркасы стульев, поручни) */
export function bentTube(pts, r, m, p = ctx.B, { bend = .05, radial = 6 } = {}) {
  const V = pts.map(q => new THREE.Vector3(...q)), path = new THREE.CurvePath();
  let cur = V[0];
  for (let i = 1; i < V.length; i++) {
    if (i === V.length - 1) { path.add(new THREE.LineCurve3(cur.clone(), V[i].clone())); break; }
    const a = V[i - 1], b = V[i], c = V[i + 1];
    const k1 = Math.min(bend, a.distanceTo(b) / 2), k2 = Math.min(bend, b.distanceTo(c) / 2);
    const p1 = b.clone().add(a.clone().sub(b).setLength(k1)), p2 = b.clone().add(c.clone().sub(b).setLength(k2));
    if (cur.distanceTo(p1) > 1e-5) path.add(new THREE.LineCurve3(cur.clone(), p1));
    path.add(new THREE.QuadraticBezierCurve3(p1, b.clone(), p2)); cur = p2;
  }
  const len = path.getLength(), segs = Math.max(2, Math.ceil(len / .12) + (pts.length - 2) * 3);
  return mesh(new THREE.TubeGeometry(path, segs, r, radial, false), m, 0, 0, 0, p);
}

/** Мягкая подушка: скруглённый брусок, у краёв тоньше, в середине «надут». axis — ось толщины; bend — изгиб по ширине (радиус, к −z) */
export function pillowGeo(sx, sy, sz, { r = .03, puff = .35, seg = 3, axis = 'y', bend = 0 } = {}) {
  const g = new RoundedBoxGeometry(sx, sy, sz, seg, Math.min(r, sx / 2 - 1e-3, sy / 2 - 1e-3, sz / 2 - 1e-3)), pos = g.attributes.position;
  const half = { x: sx / 2, y: sy / 2, z: sz / 2 }, [a1, a2] = ['x', 'y', 'z'].filter(k => k !== axis);
  const get = { x: i => pos.getX(i), y: i => pos.getY(i), z: i => pos.getZ(i) }, set = { x: (i, v) => pos.setX(i, v), y: (i, v) => pos.setY(i, v), z: (i, v) => pos.setZ(i, v) };
  for (let i = 0; i < pos.count; i++) {
    const u = get[a1](i) / half[a1], v = get[a2](i) / half[a2], k = (1 - puff) + puff * (1 - u * u) * (1 - v * v);
    set[axis](i, get[axis](i) * k);
    if (bend) pos.setZ(i, pos.getZ(i) - pos.getX(i) * pos.getX(i) / (2 * bend));
  }
  return smoothNormals(g, 70);
}
export function pillow(w, h, d, m, x, y, z, p = ctx.B, o = {}) { return mesh(pillowGeo(w, h, d, o), m, x, y, z, p); }

/** Плоская фигура плана (точки [x, z]) → объём от y0 до y1 со скруглёнными кромками (сиденья, основания) */
export function slab(pts, y0, y1, m, p = ctx.B, { bevel = 0, segs = 3, holes = [] } = {}) {
  const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  holes.forEach(hp => s.holes.push(new THREE.Path(hp.map(([a, b]) => new THREE.Vector2(a, b)))));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-3, y1 - y0 - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: segs, curveSegments: 4 });
  g.rotateX(Math.PI / 2); g.translate(0, y1 - bevel, 0);
  if (bevel > 0) smoothNormals(g, 50);
  return mesh(g, m, 0, 0, 0, p);
}
/** Сгладить нормали по совпадающим вершинам (углы меньше maxDeg — плавные, остальные — острые кромки) */
export function smoothNormals(g, maxDeg = 60) {
  g.computeVertexNormals();
  const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count, lim = Math.cos(maxDeg * Math.PI / 180), groups = new Map();
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`; let a = groups.get(k); if (!a) groups.set(k, a = []); a.push(i); }
  const out = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), acc = new THREE.Vector3();
  for (const idx of groups.values()) for (const i of idx) {
    a.fromBufferAttribute(nor, i); acc.set(0, 0, 0);
    for (const j of idx) { b.fromBufferAttribute(nor, j); if (a.dot(b) >= lim) acc.add(b); }
    acc.normalize(); out[i * 3] = acc.x; out[i * 3 + 1] = acc.y; out[i * 3 + 2] = acc.z;
  }
  nor.array.set(out); nor.needsUpdate = true; return g;
}
/** Точки дуги в плане: центр (cx, cz), радиус r, углы a0 → a1 */
export const arcPts = (cx, cz, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
