// Геометрия павильона «Бемоль» и парка. Порядок построения важен:
// от него зависит последовательность случайных чисел, а значит и запечённый свет.
import * as THREE from 'three';
import { rnd, pick } from './rng.js';
import { ctx, W, H, OX, OZ, mesh, box, boxE, rbox, cyl, sph, plane, floor, disc, wall, faces, addCollider } from './builders.js';

function dropBoxFace(geo, face) { // убрать грань BoxGeometry (0..5: +x,-x,+y,-y,+z,-z)
  const g = geo.groups[face], idx = Array.from(geo.index.array);
  idx.splice(g.start, g.count); geo.setIndex(idx); geo.clearGroups(); return geo;
}

export function buildModel({ M, G, pic, plain, T }) {
  const B = new THREE.Group(); B.position.set(-OX, 0, -OZ); B.name = 'building';
  const P = new THREE.Group(); P.position.set(-OX, 0, -OZ); P.name = 'park';
  const groups = {};
  const mkGroup = (name, parent = B) => { const g = new THREE.Group(); g.name = name; parent.add(g); groups[name] = g; return g; };
  const lights = [];           // точечные источники (запекаются в Blender; в запасном режиме — часть в реальном времени)
  const pl = (x, y, z, color, eve, dist = 7, tag = '') => lights.push({ pos: W(x, y, z), color, eve, day: eve * .08, dist, tag });

  /* ---------- парк ---------- */
  ctx.B = P;
  { const g = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), M.grass); g.rotation.x = -Math.PI / 2; g.position.set(OX, -.45, OZ); g.receiveShadow = true; P.add(g); }
  floor(-30, 45, 11.8, 14.6, M.pave, -.44);
  function tree(x, z, s = 1, m = M.tree1) {
    cyl(.12 * s, .18 * s, 2.2 * s, M.trunk, x, -.45 + 1.1 * s, z, 10);
    const n = 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) { const o = mesh(new THREE.IcosahedronGeometry((1 + rnd() * .6) * s, 1), m, x + (rnd() - .5) * 1.6 * s, -.45 + (2.6 + rnd() * 1.4) * s, z + (rnd() - .5) * 1.6 * s); o.rotation.set(rnd(), rnd(), rnd()); }
  }
  [[-5, -4, 1.3], [-7, 3, 1.1], [-9, -1, 1.4], [3, -5, 1.2], [9, -5.5, 1.4], [15, -4.5, 1.1], [21, -3, 1.3], [22, 4, 1.2], [21.5, 9.5, 1], [13, 18.5, 1.4], [24, 17, 1.1], [-14, 4, 1.5], [28, -8, 1.6], [-2, -12, 1.5], [14, -12, 1.6], [-20, 18, 1.4]]
    .forEach(([x, z, s], i) => tree(x, z, s, [M.tree1, M.tree2, M.tree3, M.tree1][i % 4]));
  const parkLamps = [[-6, 11.6], [2.5, 11.6], [12.5, 11.6], [22, 11.6]];
  parkLamps.forEach(([x, z]) => { cyl(.05, .07, 3.6, M.blackMetal, x, -.45 + 1.8, z, 10); sph(.18, G.lamp, x, 3.25, z); });

  /* ---------- цоколь и полы ---------- */
  ctx.B = B;
  { const o = boxE(-.2, 15.36, -.45, 0, -.2, 6.66, M.plinth); dropBoxFace(o.geometry, 2); }  // верх скрыт под полами
  { const o = boxE(0, 15.16, -.45, -.02, 6.66, 9.58, M.plinth); dropBoxFace(o.geometry, 2); } // верх скрыт под настилом
  floor(-.2, 0, 2.5, 6.66, M.plinth, 0);                                                    // открытая полоса цоколя у западного стекла
  floor(0, 15.16, 6.5, 9.58, M.deck, 0);
  floor(0, 5, 2.5, 6.5, M.park);          // тихое крыло
  floor(0, 4.8, 0, 2.5, M.carpet);        // кабинет
  floor(5, 10, 2.55, 6.5, M.terr);        // зал
  const entryMat = M.terrTile.clone(); entryMat.userData = { ...M.terrTile.userData };
  floor(10, 15.16, 3, 6.5, entryMat);     // вход
  M.terrTile.map.repeat.set(2, 1.4);
  floor(5, 8.85, 0, 2.55, M.darkTile);    // за баром
  floor(8.85, 12.93, 0, 3, M.darkTile);   // кухня
  floor(12.93, 15.16, 0, 3, M.terrTile);  // санузлы

  /* ---------- стены ---------- */
  wall(-.2, 5, -.2, 0, H, faces(M.larchOut, { pz: M.sage }));
  wall(5, 8.85, -.2, 0, H, faces(M.larchOut, { pz: M.sapPanel }));
  wall(8.85, 12.93, -.2, 0, H, faces(M.larchOut, { pz: M.white }));
  wall(12.93, 15.36, -.2, 0, H, faces(M.larchOut, { pz: M.white }));
  wall(15.16, 15.36, 0, 3, H, faces(M.larchOutV, { nx: M.white }));
  wall(15.16, 15.36, 3, 6.66, H, faces(M.larchOutV, { nx: M.graphite }));
  wall(-.2, 0, 0, 2.5, H, faces(M.larchOutV, { px: M.sage }));
  // перегородка кабинета: внизу сапели, выше рифлёное стекло
  wall(0, 3.9, 2.45, 2.55, 1.0, faces(M.sapPanelV));
  wall(0, 3.9, 2.47, 2.53, 2.3, faces(M.ribGlass), 1.0);
  boxE(0, 3.9, 3.3, 3.5, 2.45, 2.55, M.sapPanelV);
  boxE(3.9, 4.8, 2.2, 3.5, 2.45, 2.55, M.sapPanelV);
  boxE(3.95, 4.75, 0, 2.2, 2.47, 2.53, M.sap); addCollider(3.9, 4.8, 2.44, 2.56);
  box(.03, .18, .05, M.brass, 4.65, 1.05, 2.56);
  plane(.42, .13, G.busy, 4.35, 2.4, 2.556);
  wall(4.8, 5, 0, 2.5, H, faces(M.sapPanelV, { nx: M.sage }));
  wall(8.85, 8.97, 0, 3, H, faces(M.white, { nx: M.sapPanelV }));
  wall(8.85, 15.16, 2.94, 3.06, H, faces(M.white, { pz: M.sapPanel }));
  wall(12.87, 12.97, 0, 2.94, H, faces(M.white));
  wall(12.97, 15.16, 1.38, 1.48, H, faces(M.white));
  boxE(11.25, 12.05, 0, 2.2, 3.06, 3.075, M.sapPanelV);
  boxE(13.1, 13.85, 0, 2.2, 3.06, 3.075, M.sapPanelV);
  sph(.03, G.wc, 13.95, 1.7, 3.08, B, 8, 6);

  // остекление: юг (z=6,5) и запад (x=0, z 2,5..6,5)
  const glassGroup = mkGroup('glass');
  function glazing(x1, z1, x2, z2, step = 1.26) {
    const len = Math.hypot(x2 - x1, z2 - z1), ang = Math.atan2(z2 - z1, x2 - x1);
    const g = new THREE.Group(); g.position.set(x1, 0, z1); g.rotation.y = -ang; glassGroup.add(g);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(len, H - .1), M.glass); p.position.set(len / 2, (H - .1) / 2, 0); g.add(p);
    const n = Math.max(1, Math.round(len / step));
    for (let i = 0; i <= n; i++) box(.05, H - .1, .07, M.frame, len * i / n, (H - .1) / 2, 0, g);
    box(len, .07, .08, M.frame, len / 2, .035, 0, g); box(len, .06, .08, M.frame, len / 2, H - .13, 0, g); box(len, .03, .06, M.frame, len / 2, 2.5, 0, g);
    addCollider(x1 - .05, x2 + .05, z1 - .05, z2 + .05);
  }
  glazing(0, 6.5, 12.05, 6.5); glazing(12.95, 6.5, 15.16, 6.5); glazing(0, 2.5, 0, 6.5, 1.33);
  boxE(12.05, 12.95, 2.6, 3.4, 6.46, 6.54, M.frame);
  boxE(12.08, 12.92, 0, 2.6, 6.48, 6.52, M.glass);
  box(.03, .9, .04, M.brass, 12.85, 1.2, 6.56);
  [[0, 0], [5, 0], [10, 0], [15.16, 0], [0, 6.5], [5, 6.5], [10, 6.5], [15.16, 6.5], [0, 2.5]].forEach(([x, z]) => boxE(x - .08, x + .08, 0, H, z - .08, z + .08, M.frame));
  [0.6, 3.1, 5.6, 8.1, 10.6].forEach(x => boxE(x, x + 1.1, 3.1, 3.35, 6.36, 6.44, M.milk));

  /* ---------- крыша и потолок ---------- */
  const roofGroup = mkGroup('roof');
  {
    const s = new THREE.Shape(); const x0 = -.35, x1 = 15.51, z0 = -.35, z1 = 7.85, rN = .35, rS = 1.8;
    const Pt = (x, z) => [x, -z];
    s.moveTo(...Pt(x0 + rN, z0)); s.lineTo(...Pt(x1 - rN, z0)); s.quadraticCurveTo(...Pt(x1, z0), ...Pt(x1, z0 + rN)); s.lineTo(...Pt(x1, z1 - rS)); s.quadraticCurveTo(...Pt(x1, z1), ...Pt(x1 - rS, z1)); s.lineTo(...Pt(x0 + rS, z1)); s.quadraticCurveTo(...Pt(x0, z1), ...Pt(x0, z1 - rS)); s.lineTo(...Pt(x0, z0 + rN)); s.quadraticCurveTo(...Pt(x0, z0), ...Pt(x0 + rN, z0));
    const geo = new THREE.ExtrudeGeometry(s, { depth: .38, bevelEnabled: false, curveSegments: 12 });
    const r = new THREE.Mesh(geo, [M.roofTop, M.fascia]); r.rotation.x = -Math.PI / 2; r.position.y = H; r.castShadow = r.receiveShadow = true; roofGroup.add(r);
    for (let x = 1; x < 15; x += 1.6) cyl(.05, .05, .02, G.bulb, x, H - .01, 7.3, 12, roofGroup);
    const d = new THREE.Mesh(new THREE.CircleGeometry(.3, 40), M.black); d.position.set(12.5, H + .19, 7.86); roofGroup.add(d);
    const d2 = new THREE.Mesh(new THREE.CircleGeometry(.11, 30), M.red); d2.position.set(12.5, H + .19, 7.862); roofGroup.add(d2);
  }
  plane(15.16, 6.5, M.ceiling, 7.58, H - .06, 3.25, 0, Math.PI / 2, roofGroup);
  plane(2.6, .65, M.letters, 15.375, 2.3, 3.4, Math.PI / 2);

  /* ---------- бар (П2) ---------- */
  boxE(5, 8.85, 0, .9, 0, .6, M.sap); boxE(5, 8.85, .9, .94, 0, .62, M.quartz); addCollider(5, 8.85, 0, .62, 0, 1);
  rbox(.8, .48, .5, .05, M.steel, 6.6, 1.18, .3); box(.7, .06, .06, M.black, 6.6, 1.0, .56);
  cyl(.09, .11, .42, M.black, 7.35, 1.15, .3, 16); cyl(.09, .11, .42, M.black, 7.6, 1.15, .3, 16);
  for (let i = 0; i < 9; i++) box(.12, .2, .07, i % 3 == 2 ? M.amber : M.cream, 5.4 + i * .14, 1.4, .12);
  boxE(5.1, 6.4, 1.3, 1.33, 0, .28, M.sap);
  plane(3.85, .12, G.opal, 6.925, 2.2, .012);
  plane(1.7, .42, G.lightbox, 6.9, 2.75, .012);
  boxE(6.03, 7.77, 2.52, 2.98, 0, .02, M.brass);
  [5.55, 5.95, 7.85, 8.25].forEach(x => sph(.09, G.opal, x, 2.55, .08, B, 12, 8));
  plane(.5, .7, pic(T.posterLeaf, '#5a4a36'), 5.55, 1.75, .012); plane(.48, .68, pic(T.posterB, '#9a3a30'), 8.3, 1.75, .012);
  boxE(5.36, 8.85, 0, 1.06, 2.0, 2.55, [M.olive, M.olive, M.quartz, M.olive, M.olive, M.sap]);
  cyl(.275, .275, 1.06, M.oliveV, 5.36, .53, 2.275, 40);
  boxE(5.25, 8.9, 1.06, 1.1, 1.95, 2.62, M.quartz); cyl(.33, .33, .04, M.quartz, 5.36, 1.08, 2.285, 40);
  addCollider(5.03, 8.9, 1.95, 2.62, 0, 1.45);
  boxE(7.0, 8.1, 1.1, 1.45, 2.05, 2.5, M.glass); boxE(7.0, 8.1, 1.1, 1.12, 2.05, 2.5, M.sap);
  for (let i = 0; i < 6; i++) { const c = sph(.07, M.amber, 7.15 + i * .17, 1.17, 2.27, B, 12, 8); c.scale.set(1.4, .6, .8); }
  box(.3, .2, .25, M.black, 8.55, 1.2, 2.25);
  [[5.5, 2.2], [5.75, 2.32], [6.0, 2.2]].forEach(([x, z]) => cyl(.045, .035, .09, M.cream, x, 1.145, z, 14));
  // люстра-круассан над баром: ротанговый полумесяц ~1,7 м
  function croissantChandelier(x, z, y) {
    const g = new THREE.Group(); g.position.set(x, y, z); B.add(g);
    const n = 13, R = .62, span = 3.3;
    const Pc = t => { const a = t * span; return [Math.sin(a) * R * (1 - .12 * Math.abs(t)), -.22 * Math.pow(Math.abs(t) * 2, 2.2), Math.cos(a) * R - R * .35]; };
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1) - .5; const r = .27 * Math.pow(1 - Math.abs(t) * 1.75, .75) + .035;
      const [px, py, pz] = Pc(t), [qx, , qz] = Pc(t + .01); const ang = Math.atan2(qz - pz, qx - px);
      const o = sph(r, M.rattan, px, py, pz, g, 18, 12); o.scale.set(1.25, .78, 1); o.rotation.y = -ang;
      if (i > 0 && i < n - 1) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .013, 6, 24), M.darkWood); ring.position.set(px, py, pz); ring.rotation.y = -ang + Math.PI / 2; ring.scale.set(1, .78, 1); g.add(ring); }
    }
    [-.22, 0, .22].forEach(t => { const [px, py, pz] = Pc(t); cyl(.005, .005, H - y - py, M.black, px, py + (H - y - py) / 2, pz, 6, g); });
    [-.2, 0, .2].forEach(t => { const [px, py, pz] = Pc(t); sph(.075, G.bulb, px, py - .2, pz, g, 12, 8); pl(x + px, y + py - .3, z + pz, '#ffc98a', 9, 6, 'bar'); });
  }
  croissantChandelier(7.05, 2.25, 2.25);

  /* ---------- стеллаж-перегородка и занавес (ось 5) ---------- */
  {
    const x1 = 4.85, x2 = 5.25, z1 = 3.9, z2 = 6.35, h = 2.2;
    boxE(x1, x2, 0, .06, z1, z2, M.sap); boxE(x1, x2, h - .04, h, z1, z2, M.sap);
    [z1, z1 + .82, z1 + 1.64, z2 - .03].forEach(z => boxE(x1, x2, 0, h, z, z + .03, M.sap));
    const shelvesY = [.06, .5, .94, 1.38, 1.82]; shelvesY.forEach(y => boxE(x1, x2, y, y + .025, z1, z2, M.sap));
    const sleeve = ['#A3302A', '#EDE4D3', '#0E0C0A', '#C47A2C', '#3E4A35', '#D9A15B', '#2B4C5E', '#7A1F1A'];
    for (let s = 0; s < 4; s++) for (let c = 0; c < 3; c++) {
      const zc = z1 + .03 + c * .82; let z = zc + .02; const y0 = shelvesY[s] + .025; const books = (s + c) % 2;
      while (z < zc + .76) { const t = books ? .03 + rnd() * .03 : .012; const hh = books ? .24 + rnd() * .12 : .31; box(books ? .22 : .31, hh, t, plain(pick(sleeve), .7), (x1 + x2) / 2, y0 + hh / 2, z + t / 2); z += t + .004; if (rnd() < .06) z += .08; }
    }
    sph(.12, M.leaf, 5.05, 2.32, 4.3, B, 12, 8); sph(.1, M.leaf2, 5.05, 2.3, 5.9, B, 12, 8);
    plane(.3, .42, pic(T.posterLeaf, '#5a4a36'), 5.26, 1.15, 4.31, Math.PI / 2);
    addCollider(x1, x2, z1, z2, 0, h);
  }
  boxE(4.68, 4.72, 3.38, 3.42, 2.5, 6.45, M.brass);
  const curtainOpen = mkGroup('curtainOpen'), curtainClosed = mkGroup('curtainClosed');
  {
    const p = new THREE.Mesh(new THREE.BoxGeometry(.14, 3.32, .45), M.velvetOlive); p.position.set(4.7, 1.7, 2.82); p.castShadow = true; curtainOpen.add(p);
    const q = new THREE.Mesh(new THREE.BoxGeometry(.14, 3.32, .35), M.velvetOlive); q.position.set(4.7, 1.7, 6.28); q.castShadow = true; curtainOpen.add(q);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(3.95, 3.32), M.velvetOlive); c.rotation.y = Math.PI / 2; c.position.set(4.7, 1.7, 4.48); c.castShadow = true; curtainClosed.add(c);
  }
  curtainClosed.visible = false;

  /* ---------- разговорная зона ---------- */
  rbox(.8, .26, 2.25, .08, M.cognac, 5.75, .33, 5.12);
  rbox(.24, .55, 2.3, .1, M.cognac, 5.42, .68, 5.12);
  rbox(.8, .2, .26, .1, M.cognac, 5.75, .5, 6.28); rbox(.8, .2, .26, .1, M.cognac, 5.75, .5, 3.96);
  boxE(5.4, 6.1, 0, .2, 4.05, 6.2, M.black);
  addCollider(5.3, 6.15, 3.83, 6.41, 0, .95);
  [4.5, 5.15, 5.8].forEach((z, i) => { const c = rbox(.14, .36, .4, .07, i == 1 ? M.cream : M.milk, 5.62, .62, z); c.rotation.z = -.2; });
  disc(.85, M.rugLounge, 6.85, 5.05, .008);
  cyl(.3, .26, .4, M.amberGlass, 6.7, .2, 5.07, 32); cyl(.16, .14, .5, M.amberGlass, 7.15, .25, 4.55, 24);
  cyl(.035, .035, .08, G.candle, 6.7, .44, 5.07, 12);
  { const pouf = sph(.27, M.black, 7.44, .22, 5.48); pouf.scale.set(1, .8, 1); }
  function floorLamp(x, z, p = B) { cyl(.13, .15, .03, M.blackMetal, x, .015, z, 20, p); cyl(.012, .012, 1.45, M.brass, x, .74, z, 8, p); mesh(new THREE.CylinderGeometry(.16, .24, .3, 24, 1, true), G.pleat, x, 1.55, z, p); }
  function chair(x, z, cx, cz, { seat = M.cognac, frame = M.darkWood, h = .46, p = B, soft = false } = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(-(cx - x), -(cz - z)); p.add(g);
    if (soft) { rbox(.46, .1, .44, .03, seat, 0, h, 0, g); rbox(.46, .42, .08, .03, seat, 0, h + .25, .2, g); } else { box(.44, .05, .42, seat, 0, h, 0, g); box(.42, .32, .03, frame, 0, h + .26, .2, g); }
    for (const [a, b] of [[-.19, -.18], [.19, -.18], [-.19, .18], [.19, .18]]) cyl(.016, .016, h, frame, a, h / 2, b, 8, g);
    return g;
  }
  function roundTable(x, z, r, h, top, p = B, base = M.blackMetal) { cyl(r, r, .04, top, x, h - .02, z, 40, p); cyl(.035, .035, h - .04, base, x, (h - .04) / 2, z, 12, p); cyl(.2, .24, .03, base, x, .015, z, 24, p); }
  function plant(x, z, s = 1, p = B) { cyl(.17 * s, .13 * s, .42 * s, M.pot, x, .21 * s, z, 18, p); for (let i = 0; i < 6; i++) { const o = sph(.17 * s, i % 2 ? M.leaf : M.leaf2, x + (rnd() - .5) * .25 * s, (.55 + rnd() * .45) * s, z + (rnd() - .5) * .25 * s, p, 12, 8); o.scale.set(1, 1.5, .8); o.rotation.y = rnd() * 3; } }
  function stool(x, z, p = B) { cyl(.18, .18, .06, M.cognac, x, .76, z, 24, p); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + .6; const l = cyl(.012, .012, .76, M.blackMetal, x + Math.cos(a) * .12, .38, z + Math.sin(a) * .12, 6, p); l.rotation.z = Math.cos(a) * .08; l.rotation.x = -Math.sin(a) * .08; } cyl(.14, .14, .015, M.blackMetal, x, .28, z, 20, p); }
  function armchair(x, z, cx, cz) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(-(cx - x), -(cz - z)); B.add(g);
    rbox(.72, .36, .7, .08, M.caramel, 0, .28, 0, g); rbox(.72, .5, .18, .08, M.caramel, 0, .62, .27, g); rbox(.14, .3, .66, .06, M.caramel, -.33, .52, 0, g); rbox(.14, .3, .66, .06, M.caramel, .33, .52, 0, g);
    for (const [a, b] of [[-.3, -.28], [.3, -.28], [-.3, .28], [.3, .28]]) cyl(.02, .015, .1, M.brass, a, .05, b, 6, g);
  }
  floorLamp(5.5, 3.82);
  [[7.9, 4.3], [9.3, 4.3]].forEach(([x, z]) => { roundTable(x, z, .3, .75, M.verde); chair(x, z - .5, x, z); chair(x, z + .5, x, z); });
  plane(.18, .09, pic(T.talkCard, '#d8c8b4'), 9.3, .82, 4.3, 0, 0).rotation.set(-.3, 0, 0);
  { const t = plane(.18, .09, pic(T.talkCard, '#d8c8b4'), 9.3, .82, 4.3); t.rotation.set(0, Math.PI, 0); }
  // стойка у окна и табуреты
  boxE(7.9, 10.9, 1.0, 1.05, 6.0, 6.42, M.sap); boxE(7.95, 10.85, 0, 1.0, 6.32, 6.4, M.sap); addCollider(7.9, 10.9, 6.0, 6.42, 0, 1.05);
  [8.3, 8.9, 9.5, 10.1, 10.7].forEach(x => stool(x, 5.66));
  plant(7.6, 6.2, .9); plant(11.4, 6.15, 1);

  /* ---------- вход (П1) ---------- */
  boxE(10.1, 11.2, 0, .9, 3.16, 3.6, M.sap); addCollider(10.1, 11.2, 3.16, 3.6, 0, 1);
  [10.38, 10.92].forEach(x => { box(.4, .08, .34, M.black, x, .94, 3.38); cyl(.15, .15, .012, M.black, x, .985, 3.38, 32); cyl(.04, .04, .014, M.red, x, .99, 3.38, 16); });
  for (let i = 0; i < 14; i++) box(.012, .3, .3, plain(pick(['#A3302A', '#EDE4D3', '#0E0C0A', '#C47A2C', '#3E4A35'])), 10.2 + i * .065, .3, 3.38);
  plane(.5, .5, pic(T.friday, '#c99a5a'), 10.65, 1.7, 3.076);
  cyl(.35, .3, 1.0, M.sap, 13.6, .5, 4.2, 32); cyl(.37, .37, .04, M.quartz, 13.6, 1.02, 4.2, 32); addCollider(13.25, 13.95, 3.85, 4.55, 0, 1.1);
  cyl(.06, .06, .22, M.glass, 13.5, 1.15, 4.1, 14); box(.18, .08, .12, M.brass, 13.72, 1.08, 4.3);
  boxE(15.06, 15.16, 0, 2.2, 3.15, 4.65, M.oliveV);
  boxE(14.62, 15.16, .8, .88, 3.2, 4.6, M.terr);
  [3.6, 4.2].forEach(z => { cyl(.17, .15, .12, M.terrTile, 14.85, .94, z, 24); const mr = new THREE.Mesh(new THREE.CircleGeometry(.24, 32), M.steel); mr.rotation.y = -Math.PI / 2; mr.position.set(15.05, 1.55, z); B.add(mr); const rim = new THREE.Mesh(new THREE.TorusGeometry(.25, .015, 8, 32), M.brass); rim.rotation.y = Math.PI / 2; rim.position.set(15.045, 1.55, z); B.add(rim); });
  boxE(14.95, 15.16, 0, 2.2, 4.8, 6.4, M.sapPanelV); cyl(.015, .015, 1.5, M.brass, 14.8, 1.8, 5.6, 8).rotation.x = Math.PI / 2;
  addCollider(14.6, 15.16, 3.15, 6.4, 0, 2.2);
  [5.1, 5.4, 5.9].forEach((z, i) => boxE(14.68, 14.92, .95, 1.75, z - .12, z + .12, plain(['#2c2a2b', '#7A4A2A', '#3E4A35'][i], .9)));
  plane(.9, .7, plain('#1f1b18', 1), 12.5, .006, 6.05, 0, -Math.PI / 2);
  disc(.14, M.brass, 12.5, 6.05, .009);
  plant(14.6, 6.15, 1.1); plant(9.95, 3.4, .8);

  /* ---------- тихое крыло (П3) ---------- */
  // «читальня в стекле»: банкетка-волна обнимает стеклянный угол, центр свободен под ковром
  const QC = { x: 1.25, z: 5.35 };
  { const rugO = new THREE.Mesh(new THREE.CircleGeometry(1, 48), M.rugQuiet); rugO.rotation.x = -Math.PI / 2; rugO.scale.set(1.35, 1.0, 1); rugO.position.set(2.95, .008, 4.1); rugO.receiveShadow = true; B.add(rugO); }
  {
    const sY = .3, sH = .3, bTop = .86;
    rbox(.47, sH, 2.45, .06, M.cognac, .615, sY, 4.125); rbox(.18, bTop - .12, 2.45, .06, M.cognac, .29, (bTop + .12) / 2, 4.125); boxE(.4, .83, 0, .15, 2.92, 5.35, M.black);
    const N = 12, a0 = Math.PI, a1 = Math.PI / 2;
    for (let i = 0; i < N; i++) {
      const a = a0 + (a1 - a0) * (i + .5) / N, da = Math.abs(a1 - a0) / N;
      const seat = rbox(.47, sH, .635 * da * 1.12 + .02, .04, M.cognac, QC.x + Math.cos(a) * .635, sY, QC.z + Math.sin(a) * .635); seat.rotation.y = -a;
      const back = rbox(.18, bTop - .12, .96 * da * 1.1 + .02, .04, M.cognac, QC.x + Math.cos(a) * .96, (bTop + .12) / 2, QC.z + Math.sin(a) * .96); back.rotation.y = -a;
      const base = box(.4, .15, .6 * da, M.black, QC.x + Math.cos(a) * .63, .075, QC.z + Math.sin(a) * .63); base.rotation.y = -a;
    }
    rbox(1.5, sH, .47, .06, M.cognac, 2.0, sY, 5.985); rbox(1.5, bTop - .12, .18, .06, M.cognac, 2.0, (bTop + .12) / 2, 6.31); boxE(1.25, 2.73, 0, .15, 5.77, 6.2, M.black);
    rbox(.2, .55, .6, .08, M.cognac, 2.78, .42, 6.07);
    [[.42, 3.3], [.42, 4.4]].forEach(([x, z], i) => { const c = rbox(.12, .34, .4, .06, i ? M.milk : M.cream, x + .02, .62, z); c.rotation.z = .25; });
    const c3 = rbox(.4, .34, .12, .06, M.milk, 2.3, .62, 6.18); c3.rotation.x = -.25;
  }
  const quietCafe = mkGroup('quietCafe'), quietTrain = mkGroup('quietTrain');
  [[1.32, 3.35], [1.32, 4.5], [1.28, 5.42], [2.3, 5.45]].forEach(([x, z]) => roundTable(x, z, .3, .74, M.sap));
  chair(1.92, 3.35, 1.32, 3.35, { seat: M.cognac, p: quietCafe, soft: true });
  chair(1.92, 4.5, 1.32, 4.5, { seat: M.cognac, p: quietCafe, soft: true });
  chair(2.8, 5.05, 2.3, 5.45, { seat: M.cognac, p: quietCafe, soft: true });
  [[2.95, 3.9], [3.45, 4.4]].forEach(([x, z]) => { const p = sph(.26, M.caramel, x, .2, z, quietCafe); p.scale.set(1, .75, 1); });
  armchair(3.5, 5.95, 4.3, 5.3); armchair(4.2, 5.3, 3.5, 5.95);
  cyl(.2, .2, .03, M.brass, 4.05, .52, 5.98, 24); cyl(.015, .015, .5, M.brass, 4.05, .26, 5.98, 8);
  floorLamp(4.5, 6.2); plant(.35, 6.25, .9); plant(4.45, 4.3, .85);
  boxE(.35, 3.75, 0, .95, 2.58, 2.93, M.sap);
  for (let i = 0; i < 34; i++) { const x = .42 + i * .098; box(.035 + rnd() * .03, .26 + rnd() * .08, .24, plain(pick(['#EDE4D3', '#6E7A68', '#A0683F', '#2B4C5E', '#7A1F1A', '#C47A2C']), .8), x, .18 + .15, 2.76); box(.035 + rnd() * .03, .24 + rnd() * .08, .24, plain(pick(['#EDE4D3', '#3E4A35', '#A3302A', '#D9A15B']), .8), x + .02, .62, 2.76); }
  boxE(.35, 3.75, .46, .49, 2.58, 2.93, M.sap);
  [.7, 1.9, 3.2].forEach((x, i) => { const g = new THREE.Group(); g.position.y = .95; B.add(g); plant(x, 2.76, .55 + i % 2 * .15, g); });
  [[1.32, 3.35], [1.32, 4.5], [1.75, 5.45]].forEach(([x, z]) => { mesh(new THREE.CylinderGeometry(.13, .18, .22, 24, 1, true), G.pleat, x, 2.3, z); cyl(.005, .005, 1.1, M.black, x, 2.95, z, 6); pl(x, 2.15, z, '#ffd8a0', 3.5, 4, 'quiet'); });
  // тренинг: 10 стульев по кругу, экран над стеллажом, флипчарт
  {
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; chair(3.05 + Math.cos(a) * 1.05, 4.05 + Math.sin(a) * 1.05, 3.05, 4.05, { seat: M.caramel, p: quietTrain, soft: true }); }
    plane(2.0, 1.2, M.screen, 2.95, 2.0, 2.64, 0, 0, quietTrain);
    boxE(1.9, 4.0, 2.62, 2.68, 2.6, 2.68, M.black, quietTrain);
    boxE(4.05, 4.6, 1.0, 1.85, 3.3, 3.33, M.white, quietTrain);
    [4.1, 4.55].forEach(x => { const l = cyl(.012, .012, 1.85, M.blackMetal, x, .92, 3.35, 6, quietTrain); l.rotation.x = .08; });
  }
  quietTrain.visible = false;

  /* ---------- кабинет психолога (П4) ---------- */
  disc(1.0, M.rugCab, 1.55, 1.45, .008);
  boxE(.08, 2.88, 0, .65, 0, .36, M.sap);
  for (let i = 0; i < 16; i++) box(.04 + rnd() * .02, .22 + rnd() * .06, .2, plain(pick(['#EDE4D3', '#6E7A68', '#A0683F', '#2B4C5E'])), .3 + i * .09, .78, .18);
  plane(1.0, .7, pic(T.artCabinet, '#c9b79a'), 1.5, 1.75, .012); boxE(.97, 2.03, 1.36, 2.14, 0, .01, M.darkWood);
  for (let i = 0; i < 12; i++) boxE(0, .04, .1, 3.1, .4 + i * .1, .45 + i * .1, M.sap);
  armchair(.91, 1.31, 1.75, 1.85); armchair(2.25, 1.55, .9, 1.05);
  cyl(.22, .22, .03, M.caramel, 1.55, .55, 1.2, 30); cyl(.02, .02, .54, M.brass, 1.55, .27, 1.2, 8);
  cyl(.06, .06, .2, M.glass, 1.5, .66, 1.18, 14);
  floorLamp(.35, 2.0);
  boxE(3.0, 4.2, .72, .76, .9, 1.5, M.sap); boxE(3.05, 3.1, 0, .72, .95, 1.45, M.sap); boxE(4.1, 4.15, 0, .72, .95, 1.45, M.sap);
  chair(3.6, 1.85, 3.6, 1.2, { seat: M.caramel, soft: true });
  plant(4.5, .45, 1.2);
  { const c = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .03, 32), M.cream); c.rotation.z = Math.PI / 2; c.position.set(4.785, 2.0, 1.2); B.add(c); }
  box(.12, .08, .12, M.cream, 4.6, .04, 2.75);

  /* ---------- кухня (П5) и санузлы (П6) ---------- */
  boxE(9, 10.6, 0, .9, .05, .7, M.steel); cyl(.18, .18, .02, M.steel, 9.5, .91, .38, 20);
  boxE(10.7, 11.5, 0, .85, .05, .65, M.steel);
  boxE(11.6, 12.85, 0, 2.0, .05, .7, M.steel);
  boxE(9, 10.2, 0, .9, 2.2, 2.88, M.steel); boxE(10.4, 11.3, 0, 1.6, 2.2, 2.88, M.steel); boxE(10.3, 11.4, 2.6, 3.0, 2.1, 2.9, M.steel);
  boxE(11.6, 12.8, 0, 2.2, 2.4, 2.88, plain('#cfcfcb', .4, { metalness: .3 }));
  boxE(9, 12.85, 1.5, 1.58, .0, .02, M.olive);
  rbox(.4, .4, .55, .08, M.white, 15.05 - .25, .45, 2.6); boxE(14.85, 15.16, .0, .04, 1.6, 2.8, M.terr);
  boxE(13.1, 13.6, .82, .88, 1.6, 2.2, M.sap); cyl(.15, .13, .1, M.terrTile, 13.35, .93, 1.9, 24);
  rbox(.4, .4, .55, .08, M.white, 14.9, .4, .35); boxE(13.1, 13.5, .8, .86, .1, .6, M.white);

  /* ---------- терраса (П7) ---------- */
  [1.4, 3.9, 6.4, 8.9, 11.2].forEach(x => { const z = 8.0; roundTable(x, z, .4, .75, M.terrTile); for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; chair(x + Math.cos(a) * .66, z + Math.sin(a) * .66, x, z, { seat: M.cognac, frame: M.graphMetal }); } });
  const lavender = plain('#8a7fb0', .8);
  [[.4, 1.2], [3.2, 1.2], [6.0, 1.2], [8.8, 1.2], [11.4, 1.0]].forEach(([x, w]) => { boxE(x, x + w, 0, .6, 9.15, 9.55, M.pot); addCollider(x, x + w, 9.15, 9.55, 0, .9); for (let i = 0; i < 9; i++) { const o = mesh(new THREE.ConeGeometry(.06, .5 + rnd() * .3, 6), i % 3 ? M.leaf2 : lavender, x + .1 + rnd() * (w - .2), .85, 9.25 + rnd() * .2); o.rotation.z = (rnd() - .5) * .4; } });
  const poleXs = [.15, 5, 10, 13.0]; poleXs.forEach(x => cyl(.035, .04, 2.6, M.blackMetal, x, 1.3, 9.5, 8));
  for (let i = 0; i < poleXs.length - 1; i++) { const a = poleXs[i], b = poleXs[i + 1]; const n = Math.round((b - a) / .45); for (let k = 1; k < n; k++) { const t = k / n; sph(.04, G.garland, a + (b - a) * t, 2.55 - Math.sin(Math.PI * t) * .45, 9.5, B, 8, 6); } pl((a + b) / 2, 2.2, 9.5, '#ffc070', 4, 6, 'garland'); }
  [[2.6, 9.0], [10.1, 9.0]].forEach(([x, z]) => { cyl(.15, .18, .05, M.graphMetal, x, .025, z, 20); cyl(.03, .03, 2.1, M.graphMetal, x, 1.05, z, 8); cyl(.35, .08, .25, M.graphMetal, x, 2.2, z, 24); });
  cyl(.25, .2, .4, M.rattan, 12.2, .2, 6.95, 20); rbox(.36, .12, .3, .05, M.velvetOlive, 12.2, .43, 6.95);
  { const g = new THREE.Group(); g.position.set(13.4, 0, 8.9); g.rotation.y = -.5; B.add(g); const a = plane(.5, .75, pic(T.menuBoard, '#4a3a30'), 0, .42, .08, 0, 0, g); a.rotation.x = -.18; boxE(-.27, .27, 0, .8, -.02, .0, M.darkWood, g).rotation.x = .18; }
  {
    const r = new THREE.Mesh(new THREE.BoxGeometry(1.4, .06, 2.4), M.deck); r.position.set(14.35, -.24, 10.7); r.rotation.x = Math.atan2(.45, 2.4); r.receiveShadow = true; B.add(r);
    [13.62, 15.08].forEach(x => { boxE(x - .02, x + .02, .0, .9, 9.6, 9.64, M.blackMetal); const h = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 2.45, 8), M.blackMetal); h.rotation.x = Math.PI / 2 - Math.atan2(.45, 2.4); h.position.set(x, .6, 10.7); B.add(h); });
  }
  plant(15.6, 7.0, 1.6); plant(15.6, 9.2, 1.4);

  /* ---------- источники света (координаты для запекания и запасного режима) ---------- */
  pl(2.95, 2.6, 4.1, '#ffd8a0', 2.5, 6, 'quiet');
  pl(5.5, 1.5, 3.82, '#ffc98a', 3, 4, 'lounge');
  pl(6.9, 2.3, .6, '#ffe0b5', 5, 5, 'bar');
  pl(.4, 1.5, 2.0, '#ffc98a', 3, 4, 'cabinet');
  pl(1.6, 2.6, 1.3, '#ffd9aa', 2.2, 5, 'cabinet');
  pl(12.5, 2.8, 4.6, '#ffd9aa', 6, 6, 'entry');
  pl(10.8, 2.8, 4.8, '#ffd9aa', 4, 6, 'entry');
  pl(4.5, 1.5, 6.2, '#ffc98a', 3, 4, 'quiet');
  const parkLights = parkLamps.map(([x, z]) => ({ pos: W(x, 3.1, z), color: '#ffcf8f', eve: 7, day: 7 * .08, dist: 9, tag: 'park' }));

  /* ---------- шкала тишины (цветные полы зон) ---------- */
  const scaleGroup = mkGroup('scale'); scaleGroup.visible = false;
  return { B, P, groups, lights, parkLights, scaleGroup, roofGroup, quietCafe, quietTrain, curtainOpen, curtainClosed, glassGroup };
}
