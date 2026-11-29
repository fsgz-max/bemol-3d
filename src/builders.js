// Примитивы-конструкторы. Координаты — по планировке 006-П-АР:
// x — с запада на восток 0..15,16 м, z — с севера на юг 0..6,5 м (терраса до 9,58), y — вверх.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const OX = 7.58, OZ = 3.25, H = 3.5;
export const W = (x, y, z) => new THREE.Vector3(x - OX, y, z - OZ);

export const ctx = { B: null };     // группа по умолчанию для новых объектов
export const colliders = [];        // стены и крупная мебель для «Прогулки» и камеры: {x1,x2,z1,z2,y1,y2}
export const addCollider = (x1, x2, z1, z2, y1 = 0, y2 = H) => colliders.push({ x1: Math.min(x1, x2), x2: Math.max(x1, x2), z1: Math.min(z1, z2), z2: Math.max(z1, z2), y1, y2 });

export function mesh(geo, m, x, y, z, parent = ctx.B, shadow = true) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o;
}
export const box = (w, h, d, m, x, y, z, p = ctx.B) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
export const boxE = (x1, x2, y1, y2, z1, z2, m, p = ctx.B) => box(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, p);
export const rbox = (w, h, d, r, m, x, y, z, p = ctx.B) => mesh(new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z, p);
export const cyl = (rt, rb, h, m, x, y, z, seg = 24, p = ctx.B) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, p);
export const sph = (r, m, x, y, z, p = ctx.B, ws = 16, hs = 10) => mesh(new THREE.SphereGeometry(r, ws, hs), m, x, y, z, p);
export function plane(w, h, m, x, y, z, ry = 0, rx = 0, p = ctx.B) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.receiveShadow = true; p.add(o); return o;
}
export function floor(x1, x2, z1, z2, m, y = 0.003, p = ctx.B) { return plane(x2 - x1, z2 - z1, m, (x1 + x2) / 2, y, (z1 + z2) / 2, 0, -Math.PI / 2, p); }
export function disc(r, m, x, z, y = 0.006, p = ctx.B) {
  const o = new THREE.Mesh(new THREE.CircleGeometry(r, 40), m); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.receiveShadow = true; p.add(o); return o;
}
// стена с материалами по граням: порядок +x,-x,+y,-y,+z,-z
export function wall(x1, x2, z1, z2, h, mats, y0 = 0, p = ctx.B) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1, h, z2 - z1), mats);
  o.position.set((x1 + x2) / 2, y0 + h / 2, (z1 + z2) / 2); o.castShadow = o.receiveShadow = true; p.add(o);
  addCollider(x1, x2, z1, z2, y0, y0 + h);
  return o;
}
export const faces = (def, { px, nx, pz, nz, py } = {}) => [px || def, nx || def, py || def, def, pz || def, nz || def];
