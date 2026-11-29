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
/** Модель из библиотеки ассетов (CC0), центр дна в (x, y, z) */
export function place(id, x, y, z, ry = 0, s = 1, p = ctx.B) {
  const a = ctx.assets?.models?.[id]; if (!a) return null;
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); p.add(g);
  for (const part of a.parts) { const o = new THREE.Mesh(part.geometry, part.material); o.castShadow = o.receiveShadow = true; g.add(o); }
  return g;
}
